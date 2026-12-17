import { Finding } from '../assessment';
import { FEATURE_LABELS, FEATURES, Feature } from '../architecture/spec';
import { Adapter } from '../context/handoff';
import { commaList } from './specEdit';
import { Action, Block, ClientEvent, Page, Step } from './model';
import { PlanView, ResultView } from './setup';
import { L } from '../locale';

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
const TITLE: Record<ImproveStep, string> = { findings: L('Befund', 'Finding'), select: L('Auswahl', 'Selection'), preview: L('Vorschau', 'Preview'), run: L('Ausführen', 'Run'), done: L('Ergebnis', 'Result') };
const REMEDY = { improve: L('hier ergänzen', 'add here'), drift: L('Kontextstand prüfen', 'Check context state'), readiness: L('Bereitschaft prüfen', 'Check readiness'), manual: L('selbst entscheiden', 'decide yourself') } as const;

export const initialImprove = (present: readonly Feature[]): ImproveState => ({ step: 'findings', features: present, adapters: [], modules: '' });

export function improveBlockedReason(state: ImproveState, env: ImproveEnv): string | undefined {
  if (state.step === 'preview' && (!env.plan || env.plan.blocked)) return env.plan?.blocked ?? L('Die Vorschau wird noch berechnet.', 'The preview is still being calculated.');
  return undefined;
}
export function improveRunReason(env: ImproveEnv): string | undefined {
  if (!env.plan) return L('Die Vorschau wird noch berechnet.', 'The preview is still being calculated.');
  if (env.plan.blocked) return env.plan.blocked;
  return env.plan.tree.counts.create === 0 ? L('Keine fehlenden Einträge: nichts anzulegen.', 'No missing entries: nothing to create.') : undefined;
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
    ? [{ kind: 'callout', tone: 'warn', title: L(`${env.findings.length} offene Punkte erkannt`, `${env.findings.length} open points recognised`), text: L('Der Befund beruht auf Dateien und Struktur des Projekts. Er erfindet keine Fachlichkeit.', 'The finding is based on files and structure of the project. It invents no business logic.') },
      { kind: 'table', columns: [L('Befund', 'Finding'), L('Grund', 'Reason'), L('Behebung', 'Fix')], rows: env.findings.map(item => [item.title, item.reason, REMEDY[item.remedy]]) }]
    : [{ kind: 'callout', tone: 'ok', title: L('Keine offenen Punkte erkannt', 'No open points recognised'), text: L('Sie können trotzdem Fähigkeiten, Agent-Adapter oder Module ergänzen.', 'You can still add capabilities, agent adapters or modules.') }];
}

function selectBlocks(state: ImproveState, env: ImproveEnv): Block[] {
  const reason = (feature: Feature) => env.findings.filter(item => item.feature === feature).map(item => item.reason).join(' ') || undefined;
  return [
    { kind: 'text', text: L('Es werden nur fehlende Dateien ergänzt. Nichts wird verschoben, umbenannt oder überschrieben.', 'Only missing files are added. Nothing is moved, renamed or overwritten.'), tone: 'muted' },
    { kind: 'multi', id: 'features', label: L('Fähigkeiten', 'Capabilities'), help: L('Vorhandene sind angehakt. Empfohlene sind markiert.', 'Existing ones are ticked. Recommended ones are marked.'),
      options: FEATURES.map(feature => ({ id: feature, label: FEATURE_LABELS[feature], selected: state.features.includes(feature),
        ...(reason(feature) ? { badge: 'empfohlen', tone: 'info' as const, hint: reason(feature) } : env.present.includes(feature) ? { badge: L('vorhanden', 'present'), tone: 'muted' as const } : {}) })) },
    { kind: 'multi', id: 'adapters', label: L('Agent-Adapter (optional)', 'Agent adapters (optional)'), options: env.adapterChoices.map(item => ({ id: item.id, label: item.label, hint: item.note, selected: state.adapters.includes(item.id) })) },
    { kind: 'field', id: 'modules', label: L('Neue Module (optional)', 'New modules (optional)'), placeholder: 'Billing, Metering', help: L('Kommagetrennt; leer lässt die Modulliste unverändert.', 'Comma-separated; empty leaves the module list unchanged.'), value: state.modules }
  ];
}

function previewBlocks(env: ImproveEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: L('Die Vorschau wird berechnet …', 'The preview is being calculated …'), tone: 'muted' }];
  return [
    ...(plan.blocked ? [{ kind: 'callout' as const, tone: 'error' as const, title: L('Keine Änderungen möglich', 'No changes possible'), text: plan.blocked }] : plan.info ? [{ kind: 'callout' as const, tone: 'info' as const, text: plan.info }] : []),
    { kind: 'facts', rows: [{ label: L('Ziel', 'Target'), value: env.folder }] },
    { kind: 'tree', tree: plan.tree },
    ...(plan.openIssues.length ? [{ kind: 'group' as const, title: L('Offene Punkte', 'Open points'), summary: String(plan.openIssues.length), blocks: [{ kind: 'list' as const, items: plan.openIssues }] }] : [])
  ];
}

function runBlocks(state: ImproveState, env: ImproveEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: L('Die Vorschau wird berechnet …', 'The preview is being calculated …'), tone: 'muted' }];
  const counts = plan.tree.counts, reason = improveRunReason(env);
  const names = commaList(state.modules);
  return [
    ...(reason ? [{ kind: 'callout' as const, tone: counts.conflict ? 'error' as const : 'info' as const, title: L('Nichts auszuführen', 'Nothing to run'), text: reason }] : []),
    { kind: 'facts', rows: [{ label: L('Ziel', 'Target'), value: env.folder }, { label: L('Fähigkeiten', 'Capabilities'), value: state.features.map(feature => FEATURE_LABELS[feature]).join(', ') || L('keine', 'none') },
      { label: L('Agent-Adapter', 'Agent adapters'), value: state.adapters.join(', ') || L('keine', 'none') }, { label: L('Neue Module', 'New modules'), value: names.join(', ') || L('keine', 'none') },
      { label: L('Neu angelegt', 'Newly created'), value: String(counts.create), tone: counts.create ? 'ok' : 'muted' }, { label: L('Konflikte', 'Conflicts'), value: String(counts.conflict), tone: counts.conflict ? 'error' : 'muted' }] },
    { kind: 'callout', tone: 'info', title: L('Was passiert', 'What happens'), text: L('Nur fehlende Dateien werden angelegt. Weicht eine vorhandene Datei vom Vorschlag ab, bleibt sie unverändert; Sie können sie danach vergleichen.', 'Only missing files are created. If an existing file differs from the proposal, it stays unchanged; you can compare it afterwards.') }
  ];
}

function doneBlocks(env: ImproveEnv): Block[] {
  const result = env.result;
  if (!result) return [];
  const ok = result.status === 'applied';
  const title = { applied: L('Ergänzung abgeschlossen', 'Completion finished'), partial: L('Ergänzung teilweise fehlgeschlagen', 'Completion partly failed'), stale: L('Vorschau war veraltet', 'Preview was outdated'), blocked: L('Ergänzung blockiert', 'Completion blocked'), cancelled: L('Abgebrochen', 'Cancelled') }[result.status];
  return [
    { kind: 'callout', tone: ok ? 'ok' : 'error', title, text: L(`${result.created} angelegt, ${result.skipped} übersprungen.${result.failedPath ? ` Gestoppt bei ${result.failedPath}.` : ''}${result.message ? ` ${result.message}` : ''} Bereits angelegte Dateien bleiben erhalten.`, `${result.created} created, ${result.skipped} skipped.${result.failedPath ? ` Stopped at ${result.failedPath}.` : ''}${result.message ? ` ${result.message}` : ''} Files already created are kept.`) },
    ...(ok && env.specProposal === 'offered' ? [{ kind: 'callout' as const, tone: 'info' as const, title: L('al-agentura.json aktualisieren?', 'Update al-agentura.json?'), text: L('Die Spezifikation hält fest, was das Projekt ist. Sie kann auf die neuen Fähigkeiten und Module gebracht werden; nur diese Datei wird ersetzt. Danach wählen Sie die betroffenen Dokumente einzeln aus.', 'The specification records what the project is. It can be brought to the new capabilities and modules; only this file is replaced. Then you select the affected documents one by one.') }] : []),
    ...(ok && env.specProposal === 'applied' ? [{ kind: 'callout' as const, tone: 'ok' as const, text: L('al-agentura.json ist aktualisiert. Der Kontextstand zeigt, welche Dokumente nachziehen.', 'al-agentura.json is updated. The context state shows which documents follow.') }] : []),
    ...(env.suggestions.length ? [{ kind: 'cards' as const, cards: env.suggestions.map(path => ({ id: `compare:${path}`, icon: 'open' as const, title: L(`Vergleichen: ${path}`, `Compare: ${path}`), text: L('Vorhandene Datei weicht vom Vorschlag ab. Nichts wird überschrieben.', 'The existing file differs from the proposal. Nothing is overwritten.') })) }] : []),
    ...(result.openIssues.length ? [{ kind: 'group' as const, title: L('Offene Prüfpunkte', 'Open check points'), summary: String(result.openIssues.length), blocks: [{ kind: 'list' as const, items: result.openIssues }] }] : [])
  ];
}

export function improvePage(state: ImproveState, env: ImproveEnv): Page {
  const active = state.step === 'done' ? STEPS.length : STEPS.indexOf(state.step);
  const steps: Step[] = STEPS.map((id, position) => ({ id, title: TITLE[id], state: position < active ? 'done' : position === active ? 'current' : 'todo' }));
  const title = L('Projekt verbessern', 'Improve project');
  if (state.step === 'done') {
    const failed = env.result && env.result.status !== 'applied';
    return { id: 'improve-done', title, subtitle: TITLE.done, icon: 'tools', steps, blocks: doneBlocks(env), actions: [
      ...(env.specProposal === 'offered' ? [{ id: 'update-spec', label: L('al-agentura.json aktualisieren', 'Update al-agentura.json'), kind: 'primary' as const }] : []),
      ...(failed ? [{ id: 'back', label: L('Zurück zur Vorschau', 'Back to preview'), kind: 'primary' as const }] : []), { id: 'close', label: L('Schließen', 'Close') }] };
  }
  const content = { findings: () => findingBlocks(env), select: () => selectBlocks(state, env), preview: () => previewBlocks(env), run: () => runBlocks(state, env) }[state.step]();
  const reason = state.step === 'run' ? improveRunReason(env) : improveBlockedReason(state, env);
  const actions: Action[] = [
    state.step === 'run' ? { id: 'apply', label: L('Fehlende Dateien anlegen', 'Create missing files'), kind: 'primary', icon: 'play', ...(reason ? { disabled: true, reason } : {}) }
      : { id: 'next', label: state.step === 'findings' ? L('Weiter zur Auswahl', 'Continue to selection') : state.step === 'preview' ? L('Weiter zum Ausführen', 'Continue to run') : L('Weiter', 'Continue'), kind: 'primary', ...(reason ? { disabled: true, reason } : {}) },
    ...(state.step === 'findings' ? [] : [{ id: 'back', label: L('Zurück', 'Back') }]), { id: 'close', label: L('Abbrechen', 'Cancel') }
  ];
  return { id: `improve-${state.step}`, title, subtitle: L(`Schritt ${STEPS.indexOf(state.step) + 1} von ${STEPS.length}: ${TITLE[state.step]}`, `Step ${STEPS.indexOf(state.step) + 1} of ${STEPS.length}: ${TITLE[state.step]}`), icon: 'tools', steps, blocks: content, actions };
}
