import { recommendFeatures } from '../architecture/recommend';
import { modularSpec, standardSpec } from '../architecture/presets';
import { ArchitectureSpec, FEATURE_LABELS, FEATURES, Feature, ModuleSpec, OBJECT_TYPES } from '../architecture/spec';
import { proposeTestApp, validateTestApp } from '../completion';
import { PreviewTree } from '../preview/tree';
import { Action, Block, ClientEvent, Option, Page, Step } from './model';
import { addModules, commaList, edit, emptySpec, lineList, moveModuleUp, removeModule, setModuleLayout, updateModule, withFeatures } from './specEdit';

export type Mode = 'standard' | 'modular' | 'custom';
export type SetupStep = 'mode' | 'modules' | 'types' | 'features' | 'intake' | 'testapp' | 'preview' | 'run' | 'done';

export interface SetupState {
  readonly step: SetupStep;
  readonly mode?: Mode;
  readonly spec: ArchitectureSpec;
  /** Text of the "new modules" field that was not added yet. */
  readonly moduleDraft: string;
  readonly test: { readonly publisher: string; readonly idFrom: string; readonly idTo: string };
  /** The specification came from an unfinished earlier session. */
  readonly restored: boolean;
  /** Message of the last rejected change; cleared by the next accepted one. */
  readonly error?: string;
}

export interface PlanView { readonly tree: PreviewTree; readonly openIssues: readonly string[]; readonly blocked?: string; readonly info?: string }
export interface ResultView {
  readonly status: 'applied' | 'partial' | 'stale' | 'blocked' | 'cancelled'; readonly created: number; readonly skipped: number;
  readonly openIssues: readonly string[]; readonly message?: string; readonly failedPath?: string; readonly workspaceFile?: string;
}
/** What the host knows and the pure code cannot: the project on disk and the plan computed from it. */
export interface SetupEnv {
  readonly folder: string;
  readonly appJson: string;
  readonly facts: readonly { readonly label: string; readonly value: string }[];
  readonly recorded: boolean;
  readonly needsTestApp: boolean;
  readonly plan?: PlanView;
  readonly result?: ResultView;
}

/** The host runs these after the reducer; the reducer itself changes nothing outside its state. */
export type Effect = 'close' | 'apply' | 'import-description' | 'open-workspace' | 'readiness' | 'enter-preview' | 'restart' | 'save-draft';
export interface Outcome { readonly state: SetupState; readonly effect?: Effect }

const MODE_LABEL: Record<Mode, string> = { standard: 'Standard', modular: 'Modular', custom: 'Angepasst' };
const LAYOUT_LABEL: Record<ModuleSpec['layout'], string> = { flat: 'Flach', 'by-object-type': 'Nach Objekttyp', custom: 'Eigene Unterordner' };
const STEP_TITLE: Record<SetupStep, string> = { mode: 'Projektart', modules: 'Module', types: 'Objekttypen', features: 'Fähigkeiten', intake: 'Projektaufnahme', testapp: 'Test-App', preview: 'Vorschau', run: 'Ausführen', done: 'Ergebnis' };

export function initialSetup(spec: ArchitectureSpec, appJson: string, restored: boolean, recorded: boolean): SetupState {
  const proposal = proposeTestApp(appJson);
  return { step: recorded ? 'preview' : 'mode', ...(restored ? { mode: 'custom' as const } : {}), spec, moduleDraft: '', restored,
    test: { publisher: proposal?.publisher ?? '', idFrom: String(proposal?.idFrom ?? ''), idTo: String(proposal?.idTo ?? '') } };
}
export const newSpec = (name: string): ArchitectureSpec => emptySpec(name);

/** The steps of this run; they follow from the chosen project type and from what needs a test app. */
export function stepsFor(state: SetupState, env: SetupEnv): readonly SetupStep[] {
  if (env.recorded) return ['preview', 'run'];
  const steps: SetupStep[] = ['mode'];
  if (state.mode === 'modular' || state.mode === 'custom') steps.push('modules');
  if (state.mode === 'custom') steps.push('types', 'features', 'intake');
  if (env.needsTestApp) steps.push('testapp');
  steps.push('preview', 'run');
  return steps;
}

export function testChoices(state: SetupState): { publisher: string; idFrom: number; idTo: number } {
  return { publisher: state.test.publisher.trim(), idFrom: Number(state.test.idFrom), idTo: Number(state.test.idTo) };
}
/** Problems of the test app fields, per field and overall. */
export function testProblems(state: SetupState, env: SetupEnv): { publisher?: string; idFrom?: string; idTo?: string; range?: string } {
  const problems: { publisher?: string; idFrom?: string; idTo?: string; range?: string } = {};
  const choices = testChoices(state);
  if (!choices.publisher) problems.publisher = 'Publisher eingeben.';
  else if (choices.publisher.length > 100) problems.publisher = 'Höchstens 100 Zeichen.';
  if (!/^\d+$/.test(state.test.idFrom.trim()) || choices.idFrom <= 0) problems.idFrom = 'Positive Objekt-ID eingeben.';
  if (!/^\d+$/.test(state.test.idTo.trim()) || choices.idTo <= 0) problems.idTo = 'Positive Objekt-ID eingeben.';
  if (!problems.publisher && !problems.idFrom && !problems.idTo) {
    const range = validateTestApp(choices, env.appJson);
    if (range) problems.range = range;
  }
  return problems;
}
const testValid = (state: SetupState, env: SetupEnv) => Object.keys(testProblems(state, env)).length === 0;

/** Can the user leave this step forwards? Returns the reason when not. */
export function blockedReason(state: SetupState, env: SetupEnv): string | undefined {
  if (state.step === 'mode' && !state.mode) return 'Zuerst eine Projektart wählen.';
  if (state.step === 'testapp' && !testValid(state, env)) return 'Angaben zur Test-App vervollständigen.';
  if (state.step === 'preview' && (!env.plan || env.plan.blocked)) return env.plan?.blocked ?? 'Die Vorschau wird noch berechnet.';
  return undefined;
}

const MODULE_FIELD = /^module:([^:]+):(responsibility|layout|types|folders|depends)$/;
const MODULE_CARD = /^module\.(up|remove):(.+)$/;

function withSpec(state: SetupState, change: { spec: ArchitectureSpec; error?: string }): Outcome {
  const { error, ...rest } = state;
  return { state: { ...rest, spec: change.spec, ...(change.error ? { error: change.error } : {}) }, effect: 'save-draft' };
}

function pickMode(state: SetupState, mode: Mode): SetupState {
  if (state.mode === mode) return state;
  const name = state.spec.name;
  const spec = mode === 'standard' ? standardSpec(name) : mode === 'modular' ? modularSpec(name, []) : emptySpec(name);
  return { ...state, mode, spec, moduleDraft: '', restored: false };
}

export function setupReduce(state: SetupState, env: SetupEnv, event: ClientEvent): Outcome {
  const { error: _cleared, ...clean } = state;
  const base: SetupState = clean;
  const steps = stepsFor(base, env);
  const index = steps.indexOf(base.step);
  if (event.type === 'step') {
    const target = steps.indexOf(event.id as SetupStep);
    // Going back is always possible; going forward only through "Weiter", which checks the step.
    return target >= 0 && target < index ? { state: { ...base, step: event.id as SetupStep } } : { state };
  }
  if (event.type === 'action') return action(base, env, event.id, steps, index);
  const id = event.id, value = event.value;
  const text = typeof value === 'string' ? value : '';
  const list = Array.isArray(value) ? value as readonly string[] : [];
  if (id === 'mode') return { state: pickMode(base, value as Mode), effect: 'save-draft' };
  if (id === 'modules.new') return { state: { ...base, moduleDraft: text } };
  const field = MODULE_FIELD.exec(id);
  if (field) {
    const [, key, kind] = field;
    if (kind === 'responsibility') return withSpec(base, updateModule(base.spec, key, { responsibility: text.trim() || undefined }));
    if (kind === 'layout') return withSpec(base, setModuleLayout(base.spec, key, text as ModuleSpec['layout']));
    if (kind === 'types') return withSpec(base, updateModule(base.spec, key, { objectTypes: list }));
    if (kind === 'folders') return withSpec(base, updateModule(base.spec, key, { folders: commaList(text) }));
    return withSpec(base, updateModule(base.spec, key, { dependsOn: list }));
  }
  if (id === 'types') return withSpec(base, edit(base.spec, { objectTypes: list }));
  if (id === 'folders') return withSpec(base, edit(base.spec, { folders: commaList(text) }));
  if (id === 'description') {
    const changed = edit(base.spec, { description: text });
    // Recommendations depend on the description; the chosen features stay as they are.
    return withSpec(base, changed.error ? changed : edit(changed.spec, withFeatures(changed.spec, changed.spec.features)));
  }
  if (id === 'features') return withSpec(base, edit(base.spec, withFeatures(base.spec, FEATURES.filter(feature => list.includes(feature)))));
  if (id === 'addin') return withSpec(base, edit(base.spec, { controlAddIn: { interactive: text === 'interactive' } }));
  if (id === 'goal') return withSpec(base, edit(base.spec, { goal: text.trim() }));
  if (id === 'affix') return withSpec(base, edit(base.spec, { affix: text.trim() }));
  if (id === 'distribution') return withSpec(base, edit(base.spec, { distribution: text as ArchitectureSpec['distribution'] }));
  if (id === 'processes' || id === 'interfaces' || id === 'decisions' || id === 'standards') return withSpec(base, edit(base.spec, { [id]: lineList(text) }));
  if (id === 'test.publisher') return { state: { ...base, test: { ...base.test, publisher: text } } };
  if (id === 'test.from') return { state: { ...base, test: { ...base.test, idFrom: text } } };
  if (id === 'test.to') return { state: { ...base, test: { ...base.test, idTo: text } } };
  return { state };
}

function action(state: SetupState, env: SetupEnv, id: string, steps: readonly SetupStep[], index: number): Outcome {
  if (id === 'close') return { state, effect: 'close' };
  if (id === 'restart' || id === 'discard-draft') return { state, effect: 'restart' };
  if (id === 'import-description') return { state, effect: 'import-description' };
  if (id === 'open-workspace') return { state, effect: 'open-workspace' };
  if (id === 'readiness') return { state, effect: 'readiness' };
  if (id === 'modules.add') {
    const names = commaList(state.moduleDraft);
    return names.length ? { ...withSpec({ ...state, moduleDraft: '' }, addModules(state.spec, names)) } : { state };
  }
  const card = MODULE_CARD.exec(id);
  if (card) return withSpec(state, card[1] === 'up' ? moveModuleUp(state.spec, card[2]) : removeModule(state.spec, card[2]));
  if (id === 'back') {
    if (state.step === 'done') return { state: { ...state, step: 'run' }, effect: 'enter-preview' };
    return index > 0 ? { state: { ...state, step: steps[index - 1] } } : { state };
  }
  if (id === 'apply') return state.step === 'run' && !blockedReasonForRun(env) ? { state, effect: 'apply' } : { state };
  if (id === 'next') {
    if (blockedReason(state, env)) return { state };
    // Module names typed but not added yet are added now, so nothing is lost silently.
    let current = state;
    let effect: Effect | undefined;
    if (state.step === 'modules' && commaList(state.moduleDraft).length) {
      const added = addModules(state.spec, commaList(state.moduleDraft));
      current = { ...state, spec: added.spec, moduleDraft: '', ...(added.error ? { error: added.error } : {}) };
      if (added.error) return { state: current };
      effect = 'save-draft';
    }
    const next = steps[index + 1];
    if (!next) return { state: current };
    return { state: { ...current, step: next }, effect: next === 'preview' || next === 'run' ? 'enter-preview' : effect };
  }
  return { state };
}

export function blockedReasonForRun(env: SetupEnv): string | undefined {
  if (!env.plan) return 'Die Vorschau wird noch berechnet.';
  if (env.plan.blocked) return env.plan.blocked;
  return env.plan.tree.counts.create === 0 ? 'Keine fehlenden Einträge: nichts anzulegen.' : undefined;
}

/* ---------- pages ---------- */
const options = (items: readonly { id: string; label: string; hint?: string; badge?: string; tone?: Option['tone'] }[], selected: readonly string[]): Option[] =>
  items.map(item => ({ ...item, selected: selected.includes(item.id) }));

function modeBlocks(state: SetupState, env: SetupEnv): Block[] {
  return [
    ...(state.restored ? [{ kind: 'callout' as const, tone: 'info' as const, title: 'Letzter Entwurf geladen', text: 'Ihre Eingaben aus einer unterbrochenen Sitzung sind wiederhergestellt. „Neu beginnen“ verwirft sie.' }] : []),
    { kind: 'facts', rows: env.facts.map(fact => ({ label: fact.label, value: fact.value })) },
    { kind: 'choice', id: 'mode', label: 'Wie soll das Projekt aufgebaut werden?', help: 'Bestehende Dateien bleiben unverändert. Geschrieben wird erst im letzten Schritt.', options: [
      { id: 'standard', label: 'Standard', hint: 'Objektordner Tables, Pages, Codeunits, PermissionSets', selected: state.mode === 'standard' },
      { id: 'modular', label: 'Modular', hint: 'Fachliche Module als Ordner', selected: state.mode === 'modular' },
      { id: 'custom', label: 'Angepasst', hint: 'Module, Objekttypen, Fähigkeiten und Projektaufnahme selbst wählen', selected: state.mode === 'custom' }] }
  ];
}

function moduleBlocks(state: SetupState): Block[] {
  const { spec } = state;
  return [
    { kind: 'text', text: 'Module sind fachliche Bereiche mit eigenem Ordner. Die Liste darf leer bleiben.', tone: 'muted' },
    { kind: 'field', id: 'modules.new', label: 'Neue Module', placeholder: 'Billing, Metering, Payments, Shared', help: 'Kommagetrennt. „Module hinzufügen“ oder „Weiter“ übernimmt sie.', value: state.moduleDraft },
    ...(spec.modules.length ? spec.modules.map((module, position): Block => {
      const others = spec.modules.filter(item => item.id !== module.id);
      return { kind: 'group', title: module.name, summary: LAYOUT_LABEL[module.layout], blocks: [
        { kind: 'field', id: `module:${module.id}:responsibility`, label: 'Verantwortung', placeholder: 'Wofür ist das Modul zuständig? (optional)', value: module.responsibility ?? '' },
        { kind: 'choice', id: `module:${module.id}:layout`, label: 'Ordnerstruktur im Modul', options: (Object.keys(LAYOUT_LABEL) as ModuleSpec['layout'][]).map(layout => ({ id: layout, label: LAYOUT_LABEL[layout], selected: module.layout === layout })) },
        ...(module.layout === 'by-object-type' ? [{ kind: 'multi' as const, id: `module:${module.id}:types`, label: 'Objekttyp-Ordner', options: options(OBJECT_TYPES.map(type => ({ id: type, label: type })), module.objectTypes) }] : []),
        ...(module.layout === 'custom' ? [{ kind: 'field' as const, id: `module:${module.id}:folders`, label: 'Unterordner', placeholder: 'Import, Export/Files', help: 'Kommagetrennt.', value: module.folders.join(', ') }] : []),
        ...(others.length ? [{ kind: 'multi' as const, id: `module:${module.id}:depends`, label: 'Hängt ab von', options: options(others.map(item => ({ id: item.id, label: item.name })), module.dependsOn) }] : []),
        { kind: 'cards', cards: [...(position > 0 ? [{ id: `module.up:${module.id}`, icon: 'list' as const, title: 'Nach oben', text: 'Reihenfolge ändern' }] : []),
          { id: `module.remove:${module.id}`, icon: 'warning', title: 'Entfernen', text: `„${module.name}“ aus der Liste nehmen` }] }
      ] };
    }) : [{ kind: 'text', text: 'Noch keine Module.', tone: 'muted' } as Block])
  ];
}

function typeBlocks(state: SetupState): Block[] {
  return [
    { kind: 'multi', id: 'types', label: 'Gemeinsame Objekttyp-Ordner unter src', help: 'Keine Auswahl bedeutet: AL-Dateien liegen flach im Ordner.', selectAll: 'Alle Objekttypen',
      options: options(OBJECT_TYPES.map(type => ({ id: type, label: type })), state.spec.objectTypes) },
    { kind: 'field', id: 'folders', label: 'Freie Ordner', placeholder: 'tools, docs/decisions', help: 'Kommagetrennt, relativ zum Projekt.', value: state.spec.folders.join(', ') }
  ];
}

function featureBlocks(state: SetupState): Block[] {
  const reasons = new Map(recommendFeatures(state.spec.description).map(item => [item.feature, item.reason]));
  return [
    { kind: 'field', id: 'description', label: 'Projektbeschreibung (optional)', rows: 3, value: state.spec.description, help: 'Dient als Dokumentation und für einfache Stichwort-Vorschläge.', placeholder: 'Was soll die App fachlich tun?' },
    { kind: 'multi', id: 'features', label: 'Fähigkeiten', help: 'Nur Gewähltes wird erzeugt. Vorschläge sind abwählbar.',
      options: FEATURES.map(feature => ({ id: feature, label: FEATURE_LABELS[feature], selected: state.spec.features.includes(feature),
        ...(reasons.has(feature) ? { badge: 'Vorschlag', tone: 'info' as const, hint: reasons.get(feature) } : {}) })) },
    ...(state.spec.features.includes('controladdin') ? [{ kind: 'choice' as const, id: 'addin', label: 'Art des ControlAddIns', options: [
      { id: 'interactive', label: 'Interaktiver Workspace', selected: state.spec.controlAddIn.interactive }, { id: 'small', label: 'Kleines eingebettetes Element', selected: !state.spec.controlAddIn.interactive }] }] : [])
  ];
}

function intakeBlocks(state: SetupState): Block[] {
  const { spec } = state;
  return [
    { kind: 'text', text: 'Alles ist optional. Leere Punkte werden als „offen“ in die Dokumentation geschrieben, nie erfunden.', tone: 'muted' },
    { kind: 'field', id: 'goal', label: 'Fachliches Ziel', rows: 2, value: spec.goal, placeholder: 'Welches Problem löst die App, für wen?' },
    { kind: 'field', id: 'processes', label: 'Wichtige Prozesse', rows: 3, value: spec.processes.join('\n'), help: 'Ein Eintrag je Zeile.' },
    { kind: 'field', id: 'interfaces', label: 'Schnittstellen', rows: 3, value: spec.interfaces.join('\n'), help: 'Ein Eintrag je Zeile.' },
    { kind: 'field', id: 'decisions', label: 'Architekturentscheidungen', rows: 3, value: spec.decisions.join('\n'), help: 'Ein Eintrag je Zeile.' },
    { kind: 'field', id: 'standards', label: 'Entwicklungsstandards', rows: 3, value: spec.standards.join('\n'), help: 'Ein Eintrag je Zeile.' },
    { kind: 'choice', id: 'distribution', label: 'Verteilung', options: [
      { id: 'pte', label: 'PTE', hint: 'Kundenerweiterung, IDs 50000–99999', selected: spec.distribution === 'pte' },
      { id: 'appsource', label: 'AppSource', hint: 'Zugewiesener ID-Bereich, registriertes Prefix', selected: spec.distribution === 'appsource' },
      { id: 'open', label: 'Noch offen', selected: spec.distribution === 'open' }] },
    { kind: 'field', id: 'affix', label: 'Objekt-Prefix/Suffix', placeholder: '3–10 Zeichen, leer = offen', value: spec.affix }
  ];
}

function testBlocks(state: SetupState, env: SetupEnv): Block[] {
  const problems = testProblems(state, env);
  return [
    { kind: 'callout', tone: 'info', title: 'Die Test-App wird neben der App angelegt', text: 'Sie ist eine eigene AL-App und darf nicht im Ordner der Haupt-App liegen. Publisher und ID-Bereich werden nie still übernommen: prüfen Sie den Vorschlag.' },
    { kind: 'facts', rows: env.facts },
    { kind: 'field', id: 'test.publisher', label: 'Publisher der Test-App', value: state.test.publisher, ...(problems.publisher ? { error: problems.publisher } : {}), help: 'Bei „Default Publisher“ vor der Veröffentlichung einen echten Publisher setzen.' },
    { kind: 'field', id: 'test.from', label: 'Objekt-ID von', value: state.test.idFrom, ...(problems.idFrom ? { error: problems.idFrom } : {}), help: 'Vorschlag hinter dem Bereich der App; anpassbar.' },
    { kind: 'field', id: 'test.to', label: 'Objekt-ID bis', value: state.test.idTo, ...(problems.idTo ? { error: problems.idTo } : {}) },
    ...(problems.range ? [{ kind: 'callout' as const, tone: 'error' as const, title: 'ID-Bereich', text: problems.range }] : [])
  ];
}

function previewBlocks(state: SetupState, env: SetupEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: 'Die Vorschau wird berechnet …', tone: 'muted' }];
  const typeLabel = state.mode ? MODE_LABEL[state.mode] : 'Bereits ergänzt';
  return [
    ...(env.recorded ? [{ kind: 'callout' as const, tone: 'info' as const, title: 'Dieses Projekt wurde bereits ergänzt', text: 'Es gelten die gespeicherten Entscheidungen aus al-agentura.json. Ein weiterer Lauf legt nur an, was fehlt.' }] : []),
    ...(plan.blocked ? [{ kind: 'callout' as const, tone: 'error' as const, title: 'Keine Änderungen möglich', text: plan.blocked }] : plan.info ? [{ kind: 'callout' as const, tone: 'info' as const, text: plan.info }] : []),
    { kind: 'facts', rows: [{ label: 'Ziel', value: env.folder }, { label: 'Projektart', value: typeLabel }] },
    { kind: 'tree', tree: plan.tree },
    ...(plan.openIssues.length ? [{ kind: 'group' as const, title: 'Offene Punkte', summary: String(plan.openIssues.length), blocks: [{ kind: 'list' as const, items: plan.openIssues }] }] : [])
  ];
}

function runBlocks(state: SetupState, env: SetupEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: 'Die Vorschau wird berechnet …', tone: 'muted' }];
  const counts = plan.tree.counts;
  const reason = blockedReasonForRun(env);
  return [
    ...(reason ? [{ kind: 'callout' as const, tone: counts.conflict ? 'error' as const : 'info' as const, title: 'Nichts auszuführen', text: reason }] : []),
    { kind: 'facts', rows: [
      { label: 'Ziel', value: env.folder }, { label: 'Projektart', value: state.mode ? MODE_LABEL[state.mode] : 'Bereits ergänzt' },
      { label: 'Neu angelegt', value: String(counts.create), tone: counts.create ? 'ok' : 'muted' },
      { label: 'Bereits vorhanden', value: String(counts.present + counts.skip) }, { label: 'Konflikte', value: String(counts.conflict), tone: counts.conflict ? 'error' : 'muted' }] },
    { kind: 'callout', tone: 'info', title: 'Was passiert', text: 'Es werden nur fehlende Dateien und Ordner angelegt. Vorhandene Dateien werden nicht verändert, verschoben oder überschrieben. Ist die Vorschau veraltet, bricht die Ausführung ab.' }
  ];
}

function doneBlocks(env: SetupEnv): Block[] {
  const result = env.result;
  if (!result) return [];
  const ok = result.status === 'applied';
  const title = { applied: 'Ergänzung abgeschlossen', partial: 'Ergänzung teilweise fehlgeschlagen', stale: 'Vorschau war veraltet', blocked: 'Ergänzung blockiert', cancelled: 'Abgebrochen' }[result.status];
  return [
    { kind: 'callout', tone: ok ? 'ok' : 'error', title, text: `${result.created} angelegt, ${result.skipped} übersprungen.${result.failedPath ? ` Gestoppt bei ${result.failedPath}.` : ''}${result.message ? ` ${result.message}` : ''} Bereits angelegte Dateien bleiben erhalten.` },
    ...(ok ? [{ kind: 'list' as const, title: 'Nächste Schritte', items: [
      'Symbole laden („AL: Download Symbols“) und „Bereitschaft prüfen“.',
      'Ein konkretes Ticket in TODO.md schreiben und mit „Kontextpaket“ an Ihren Agenten übergeben.',
      'docs/AGENT_START.md enthält den Kopierprompt für den Agenten.'] }] : []),
    ...(result.openIssues.length ? [{ kind: 'group' as const, title: 'Offene Prüfpunkte', summary: String(result.openIssues.length), blocks: [{ kind: 'list' as const, items: result.openIssues }] }] : [])
  ];
}

export function setupPage(state: SetupState, env: SetupEnv): Page {
  const steps = stepsFor(state, env);
  const active = state.step === 'done' ? steps.length : steps.indexOf(state.step);
  const stepper: Step[] = steps.map((id, position) => ({ id, title: STEP_TITLE[id], state: position < active ? 'done' : position === active ? 'current' : 'todo',
    summary: summary(id, state, env) }));
  const title = 'AL-Projekt ergänzen';
  if (state.step === 'done') {
    const result = env.result;
    const failed = result && result.status !== 'applied';
    return { id: 'setup-done', title, subtitle: STEP_TITLE.done, icon: 'project', steps: stepper, blocks: doneBlocks(env), actions: [
      ...(result?.workspaceFile ? [{ id: 'open-workspace', label: 'Arbeitsbereich öffnen', kind: 'primary' as const, icon: 'open' as const }] : []),
      ...(failed ? [{ id: 'back', label: 'Zurück zur Vorschau', kind: 'primary' as const }] : [{ id: 'readiness', label: 'Bereitschaft prüfen', ...(result?.workspaceFile ? {} : { kind: 'primary' as const }), icon: 'check' as const }]),
      { id: 'close', label: 'Schließen' }] };
  }
  const blocks = { mode: modeBlocks, modules: moduleBlocks, types: typeBlocks, features: featureBlocks, intake: intakeBlocks, testapp: testBlocks, preview: previewBlocks, run: runBlocks } as const;
  const content = (blocks[state.step as keyof typeof blocks] as (s: SetupState, e: SetupEnv) => Block[])(state, env);
  const reason = state.step === 'run' ? blockedReasonForRun(env) : blockedReason(state, env);
  const last = state.step === 'run';
  const first = steps.indexOf(state.step) === 0;
  const actions: Action[] = [
    ...(last ? [{ id: 'apply', label: 'Fehlende Dateien anlegen', kind: 'primary' as const, icon: 'play' as const, ...(reason ? { disabled: true, reason } : {}) }]
      : [{ id: 'next', label: state.step === 'preview' ? 'Weiter zum Ausführen' : 'Weiter', kind: 'primary' as const, ...(reason ? { disabled: true, reason } : {}) }]),
    ...(first ? [] : [{ id: 'back', label: 'Zurück' }]),
    ...(state.step === 'modules' ? [{ id: 'modules.add', label: 'Module hinzufügen', icon: 'list' as const, ...(commaList(state.moduleDraft).length ? {} : { disabled: true, reason: 'Namen im Feld „Neue Module“ eingeben.' }) }] : []),
    ...(state.step === 'intake' ? [{ id: 'import-description', label: 'Beschreibung aus Datei übernehmen', icon: 'file' as const }] : []),
    ...(state.restored && state.step === 'mode' ? [{ id: 'discard-draft', label: 'Neu beginnen' }] : []),
    { id: 'close', label: 'Abbrechen' }
  ];
  return { id: `setup-${state.step}`, title, subtitle: `Schritt ${steps.indexOf(state.step) + 1} von ${steps.length}: ${STEP_TITLE[state.step]}`, icon: 'project', steps: stepper,
    blocks: [...(state.error ? [{ kind: 'callout' as const, tone: 'error' as const, title: 'Änderung nicht übernommen', text: state.error }] : []), ...content], actions };
}

function summary(id: SetupStep, state: SetupState, env: SetupEnv): string | undefined {
  switch (id) {
    case 'mode': return state.mode ? MODE_LABEL[state.mode] : 'offen';
    case 'modules': return state.spec.modules.length ? `${state.spec.modules.length} Module` : 'keine';
    case 'types': return state.spec.objectTypes.length ? `${state.spec.objectTypes.length} Typen` : 'flach';
    case 'features': return state.spec.features.length ? `${state.spec.features.length} gewählt` : 'keine';
    case 'intake': return state.spec.goal ? 'Ziel erfasst' : 'optional';
    case 'testapp': return state.test.publisher.trim() || 'offen';
    case 'preview': return env.plan ? `${env.plan.tree.counts.create} neu` : undefined;
    default: return undefined;
  }
}
