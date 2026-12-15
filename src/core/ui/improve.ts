import { Finding } from '../assessment';
import { FEATURE_LABELS, FEATURES, Feature } from '../architecture/spec';
import { Adapter } from '../context/handoff';
import { commaList } from './specEdit';
import { Action, Block, ClientEvent, Page, Step } from './model';
import { PlanView, ResultView } from './setup';

export type ImproveStep = 'findings' | 'select' | 'preview' | 'run' | 'done';
export interface ImproveState {
  readonly step: ImproveStep;
  readonly features: readonly Feature[];
  readonly adapters: readonly Adapter['id'][];
  /** Comma separated names of new modules (optional). */
  readonly modules: string;
}
export interface ImproveEnv {
  readonly folder: string;
  readonly findings: readonly Finding[];
  /** Features the project already records. */
  readonly present: readonly Feature[];
  readonly adapterChoices: readonly { readonly id: Adapter['id']; readonly label: string; readonly note: string }[];
  readonly plan?: PlanView;
  readonly result?: ResultView;
  /** Existing files that differ from the proposal (paths only; the host keeps the content). */
  readonly suggestions: readonly string[];
  /** The specification itself has a proposed change the user may apply. */
  readonly specProposal: 'none' | 'offered' | 'applied';
}
export type ImproveEffect = 'close' | 'enter-preview' | 'apply' | 'update-spec' | 'readiness';
export interface ImproveOutcome { readonly state: ImproveState; readonly effect?: ImproveEffect }

const STEPS: readonly ImproveStep[] = ['findings', 'select', 'preview', 'run'];
const TITLE: Record<ImproveStep, string> = { findings: 'Befund', select: 'Auswahl', preview: 'Vorschau', run: 'Ausführen', done: 'Ergebnis' };
const REMEDY = { improve: 'hier ergänzen', drift: 'Kontextstand prüfen', readiness: 'Bereitschaft prüfen', manual: 'selbst entscheiden' } as const;

export const initialImprove = (present: readonly Feature[]): ImproveState => ({ step: 'findings', features: present, adapters: [], modules: '' });

export function improveBlockedReason(state: ImproveState, env: ImproveEnv): string | undefined {
  if (state.step === 'preview' && (!env.plan || env.plan.blocked)) return env.plan?.blocked ?? 'Die Vorschau wird noch berechnet.';
  return undefined;
}
export function improveRunReason(env: ImproveEnv): string | undefined {
  if (!env.plan) return 'Die Vorschau wird noch berechnet.';
  if (env.plan.blocked) return env.plan.blocked;
  return env.plan.tree.counts.create === 0 ? 'Keine fehlenden Einträge: nichts anzulegen.' : undefined;
}

export function improveReduce(state: ImproveState, env: ImproveEnv, event: ClientEvent): ImproveOutcome {
  const index = STEPS.indexOf(state.step);
  if (event.type === 'step') {
    const target = STEPS.indexOf(event.id as ImproveStep);
    return target >= 0 && target < index ? { state: { ...state, step: event.id as ImproveStep } } : { state };
  }
  if (event.type === 'set') {
    if (event.id === 'features') return { state: { ...state, features: FEATURES.filter(feature => (event.value as readonly string[]).includes(feature)) } };
    if (event.id === 'adapters') return { state: { ...state, adapters: env.adapterChoices.map(item => item.id).filter(id => (event.value as readonly string[]).includes(id)) } };
    if (event.id === 'modules') return { state: { ...state, modules: typeof event.value === 'string' ? event.value : '' } };
    return { state };
  }
  switch (event.id) {
    case 'close': return { state, effect: 'close' };
    case 'update-spec': return { state, effect: 'update-spec' };
    case 'readiness': return { state, effect: 'readiness' };
    case 'apply': return state.step === 'run' && !improveRunReason(env) ? { state, effect: 'apply' } : { state };
    case 'back':
      if (state.step === 'done') return { state: { ...state, step: 'run' }, effect: 'enter-preview' };
      return index > 0 ? { state: { ...state, step: STEPS[index - 1] } } : { state };
    case 'next': {
      if (improveBlockedReason(state, env)) return { state };
      const next = STEPS[index + 1];
      return next ? { state: { ...state, step: next }, effect: next === 'preview' || next === 'run' ? 'enter-preview' : undefined } : { state };
    }
    default: return { state };
  }
}

/* ---------- pages ---------- */
function findingBlocks(env: ImproveEnv): Block[] {
  return env.findings.length
    ? [{ kind: 'callout', tone: 'warn', title: `${env.findings.length} offene Punkte erkannt`, text: 'Der Befund beruht auf Dateien und Struktur des Projekts. Er erfindet keine Fachlichkeit.' },
      { kind: 'table', columns: ['Befund', 'Grund', 'Behebung'], rows: env.findings.map(item => [item.title, item.reason, REMEDY[item.remedy]]) }]
    : [{ kind: 'callout', tone: 'ok', title: 'Keine offenen Punkte erkannt', text: 'Sie können trotzdem Fähigkeiten, Agent-Adapter oder Module ergänzen.' }];
}

function selectBlocks(state: ImproveState, env: ImproveEnv): Block[] {
  const reason = (feature: Feature) => env.findings.filter(item => item.feature === feature).map(item => item.reason).join(' ') || undefined;
  return [
    { kind: 'text', text: 'Es werden nur fehlende Dateien ergänzt. Nichts wird verschoben, umbenannt oder überschrieben.', tone: 'muted' },
    { kind: 'multi', id: 'features', label: 'Fähigkeiten', help: 'Vorhandene sind angehakt. Empfohlene sind markiert.',
      options: FEATURES.map(feature => ({ id: feature, label: FEATURE_LABELS[feature], selected: state.features.includes(feature),
        ...(reason(feature) ? { badge: 'empfohlen', tone: 'info' as const, hint: reason(feature) } : env.present.includes(feature) ? { badge: 'vorhanden', tone: 'muted' as const } : {}) })) },
    { kind: 'multi', id: 'adapters', label: 'Agent-Adapter (optional)', options: env.adapterChoices.map(item => ({ id: item.id, label: item.label, hint: item.note, selected: state.adapters.includes(item.id) })) },
    { kind: 'field', id: 'modules', label: 'Neue Module (optional)', placeholder: 'Billing, Metering', help: 'Kommagetrennt; leer lässt die Modulliste unverändert.', value: state.modules }
  ];
}

function previewBlocks(env: ImproveEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: 'Die Vorschau wird berechnet …', tone: 'muted' }];
  return [
    ...(plan.blocked ? [{ kind: 'callout' as const, tone: 'error' as const, title: 'Keine Änderungen möglich', text: plan.blocked }] : plan.info ? [{ kind: 'callout' as const, tone: 'info' as const, text: plan.info }] : []),
    { kind: 'facts', rows: [{ label: 'Ziel', value: env.folder }] },
    { kind: 'tree', tree: plan.tree },
    ...(plan.openIssues.length ? [{ kind: 'group' as const, title: 'Offene Punkte', summary: String(plan.openIssues.length), blocks: [{ kind: 'list' as const, items: plan.openIssues }] }] : [])
  ];
}

function runBlocks(state: ImproveState, env: ImproveEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: 'Die Vorschau wird berechnet …', tone: 'muted' }];
  const counts = plan.tree.counts, reason = improveRunReason(env);
  const names = commaList(state.modules);
  return [
    ...(reason ? [{ kind: 'callout' as const, tone: counts.conflict ? 'error' as const : 'info' as const, title: 'Nichts auszuführen', text: reason }] : []),
    { kind: 'facts', rows: [{ label: 'Ziel', value: env.folder }, { label: 'Fähigkeiten', value: state.features.map(feature => FEATURE_LABELS[feature]).join(', ') || 'keine' },
      { label: 'Agent-Adapter', value: state.adapters.join(', ') || 'keine' }, { label: 'Neue Module', value: names.join(', ') || 'keine' },
      { label: 'Neu angelegt', value: String(counts.create), tone: counts.create ? 'ok' : 'muted' }, { label: 'Konflikte', value: String(counts.conflict), tone: counts.conflict ? 'error' : 'muted' }] },
    { kind: 'callout', tone: 'info', title: 'Was passiert', text: 'Nur fehlende Dateien werden angelegt. Weicht eine vorhandene Datei vom Vorschlag ab, bleibt sie unverändert; Sie können sie danach vergleichen.' }
  ];
}

function doneBlocks(env: ImproveEnv): Block[] {
  const result = env.result;
  if (!result) return [];
  const ok = result.status === 'applied';
  const title = { applied: 'Ergänzung abgeschlossen', partial: 'Ergänzung teilweise fehlgeschlagen', stale: 'Vorschau war veraltet', blocked: 'Ergänzung blockiert', cancelled: 'Abgebrochen' }[result.status];
  return [
    { kind: 'callout', tone: ok ? 'ok' : 'error', title, text: `${result.created} angelegt, ${result.skipped} übersprungen.${result.failedPath ? ` Gestoppt bei ${result.failedPath}.` : ''}${result.message ? ` ${result.message}` : ''} Bereits angelegte Dateien bleiben erhalten.` },
    ...(ok && env.specProposal === 'offered' ? [{ kind: 'callout' as const, tone: 'info' as const, title: 'al-agentura.json aktualisieren?', text: 'Die Spezifikation hält fest, was das Projekt ist. Sie kann auf die neuen Fähigkeiten und Module gebracht werden; nur diese Datei wird ersetzt. Danach wählen Sie die betroffenen Dokumente einzeln aus.' }] : []),
    ...(ok && env.specProposal === 'applied' ? [{ kind: 'callout' as const, tone: 'ok' as const, text: 'al-agentura.json ist aktualisiert. Der Kontextstand zeigt, welche Dokumente nachziehen.' }] : []),
    ...(env.suggestions.length ? [{ kind: 'cards' as const, cards: env.suggestions.map(path => ({ id: `compare:${path}`, icon: 'open' as const, title: `Vergleichen: ${path}`, text: 'Vorhandene Datei weicht vom Vorschlag ab. Nichts wird überschrieben.' })) }] : []),
    ...(result.openIssues.length ? [{ kind: 'group' as const, title: 'Offene Prüfpunkte', summary: String(result.openIssues.length), blocks: [{ kind: 'list' as const, items: result.openIssues }] }] : [])
  ];
}

export function improvePage(state: ImproveState, env: ImproveEnv): Page {
  const active = state.step === 'done' ? STEPS.length : STEPS.indexOf(state.step);
  const steps: Step[] = STEPS.map((id, position) => ({ id, title: TITLE[id], state: position < active ? 'done' : position === active ? 'current' : 'todo' }));
  const title = 'Projekt verbessern';
  if (state.step === 'done') {
    const failed = env.result && env.result.status !== 'applied';
    return { id: 'improve-done', title, subtitle: TITLE.done, icon: 'tools', steps, blocks: doneBlocks(env), actions: [
      ...(env.specProposal === 'offered' ? [{ id: 'update-spec', label: 'al-agentura.json aktualisieren', kind: 'primary' as const }] : []),
      ...(failed ? [{ id: 'back', label: 'Zurück zur Vorschau', kind: 'primary' as const }] : []), { id: 'close', label: 'Schließen' }] };
  }
  const content = { findings: () => findingBlocks(env), select: () => selectBlocks(state, env), preview: () => previewBlocks(env), run: () => runBlocks(state, env) }[state.step]();
  const reason = state.step === 'run' ? improveRunReason(env) : improveBlockedReason(state, env);
  const actions: Action[] = [
    state.step === 'run' ? { id: 'apply', label: 'Fehlende Dateien anlegen', kind: 'primary', icon: 'play', ...(reason ? { disabled: true, reason } : {}) }
      : { id: 'next', label: state.step === 'findings' ? 'Weiter zur Auswahl' : state.step === 'preview' ? 'Weiter zum Ausführen' : 'Weiter', kind: 'primary', ...(reason ? { disabled: true, reason } : {}) },
    ...(state.step === 'findings' ? [] : [{ id: 'back', label: 'Zurück' }]), { id: 'close', label: 'Abbrechen' }
  ];
  return { id: `improve-${state.step}`, title, subtitle: `Schritt ${STEPS.indexOf(state.step) + 1} von ${STEPS.length}: ${TITLE[state.step]}`, icon: 'tools', steps, blocks: content, actions };
}
