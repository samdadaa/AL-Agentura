import { recommendFeatures } from '../architecture/recommend';
import { modularSpec, standardSpec } from '../architecture/presets';
import { ArchitectureSpec, FEATURE_LABELS, FEATURES, Feature, ModuleSpec, OBJECT_TYPES } from '../architecture/spec';
import { proposeTestApp, validateTestApp } from '../completion';
import { PreviewTree } from '../preview/tree';
import { Action, Block, ClientEvent, Option, Page, Step } from './model';
import { addModules, commaList, edit, emptySpec, lineList, moveModuleUp, removeModule, setModuleLayout, updateModule, withFeatures } from './specEdit';
import { L } from '../locale';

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

const MODE_LABEL: Record<Mode, string> = { standard: 'Standard', modular: 'Modular', custom: L('Angepasst', 'Custom') };
const LAYOUT_LABEL: Record<ModuleSpec['layout'], string> = { flat: L('Flach', 'Flat'), 'by-object-type': L('Nach Objekttyp', 'By object type'), custom: L('Eigene Unterordner', 'Own subfolders') };
const STEP_TITLE: Record<SetupStep, string> = { mode: L('Projektart', 'Project type'), modules: L('Module', 'Modules'), types: L('Objekttypen', 'Object types'), features: L('Fähigkeiten', 'Capabilities'), intake: L('Projektaufnahme', 'Project intake'), testapp: 'Test-App', preview: L('Vorschau', 'Preview'), run: L('Ausführen', 'Run'), done: L('Ergebnis', 'Result') };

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
  if (!choices.publisher) problems.publisher = L('Publisher eingeben.', 'Enter a publisher.');
  else if (choices.publisher.length > 100) problems.publisher = L('Höchstens 100 Zeichen.', 'At most 100 characters.');
  if (!/^\d+$/.test(state.test.idFrom.trim()) || choices.idFrom <= 0) problems.idFrom = L('Positive Objekt-ID eingeben.', 'Enter a positive object ID.');
  if (!/^\d+$/.test(state.test.idTo.trim()) || choices.idTo <= 0) problems.idTo = L('Positive Objekt-ID eingeben.', 'Enter a positive object ID.');
  if (!problems.publisher && !problems.idFrom && !problems.idTo) {
    const range = validateTestApp(choices, env.appJson);
    if (range) problems.range = range;
  }
  return problems;
}
const testValid = (state: SetupState, env: SetupEnv) => Object.keys(testProblems(state, env)).length === 0;

/** Can the user leave this step forwards? Returns the reason when not. */
export function blockedReason(state: SetupState, env: SetupEnv): string | undefined {
  if (state.step === 'mode' && !state.mode) return L('Zuerst eine Projektart wählen.', 'Choose a project type first.');
  if (state.step === 'testapp' && !testValid(state, env)) return L('Angaben zur Test-App vervollständigen.', 'Complete the details of the test app.');
  if (state.step === 'preview' && (!env.plan || env.plan.blocked)) return env.plan?.blocked ?? L('Die Vorschau wird noch berechnet.', 'The preview is still being calculated.');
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
  if (!env.plan) return L('Die Vorschau wird noch berechnet.', 'The preview is still being calculated.');
  if (env.plan.blocked) return env.plan.blocked;
  return env.plan.tree.counts.create === 0 ? L('Keine fehlenden Einträge: nichts anzulegen.', 'No missing entries: nothing to create.') : undefined;
}

/* ---------- pages ---------- */
const options = (items: readonly { id: string; label: string; hint?: string; badge?: string; tone?: Option['tone'] }[], selected: readonly string[]): Option[] =>
  items.map(item => ({ ...item, selected: selected.includes(item.id) }));

function modeBlocks(state: SetupState, env: SetupEnv): Block[] {
  return [
    ...(state.restored ? [{ kind: 'callout' as const, tone: 'info' as const, title: L('Letzter Entwurf geladen', 'Last draft loaded'), text: L('Ihre Eingaben aus einer unterbrochenen Sitzung sind wiederhergestellt. „Neu beginnen“ verwirft sie.', 'Your inputs from an interrupted session have been restored. "Start over" discards them.') }] : []),
    { kind: 'facts', rows: env.facts.map(fact => ({ label: fact.label, value: fact.value })) },
    { kind: 'choice', id: 'mode', label: L('Wie soll das Projekt aufgebaut werden?', 'How should the project be structured?'), help: L('Bestehende Dateien bleiben unverändert. Geschrieben wird erst im letzten Schritt.', 'Existing files stay unchanged. Writing happens only in the last step.'), options: [
      { id: 'standard', label: 'Standard', hint: L('Objektordner Tables, Pages, Codeunits, PermissionSets', 'Object folders Tables, Pages, Codeunits, PermissionSets'), selected: state.mode === 'standard' },
      { id: 'modular', label: 'Modular', hint: L('Fachliche Module als Ordner', 'Business modules as folders'), selected: state.mode === 'modular' },
      { id: 'custom', label: L('Angepasst', 'Custom'), hint: L('Module, Objekttypen, Fähigkeiten und Projektaufnahme selbst wählen', 'Choose modules, object types, capabilities and project intake yourself'), selected: state.mode === 'custom' }] }
  ];
}

function moduleBlocks(state: SetupState): Block[] {
  const { spec } = state;
  return [
    { kind: 'text', text: L('Module sind fachliche Bereiche mit eigenem Ordner. Die Liste darf leer bleiben.', 'Modules are business areas with their own folder. The list may stay empty.'), tone: 'muted' },
    { kind: 'field', id: 'modules.new', label: L('Neue Module', 'New modules'), placeholder: 'Billing, Metering, Payments, Shared', help: L('Kommagetrennt. „Module hinzufügen“ oder „Weiter“ übernimmt sie.', 'Comma-separated. "Add modules" or "Continue" takes them over.'), value: state.moduleDraft },
    ...(spec.modules.length ? spec.modules.map((module, position): Block => {
      const others = spec.modules.filter(item => item.id !== module.id);
      return { kind: 'group', title: module.name, summary: LAYOUT_LABEL[module.layout], blocks: [
        { kind: 'field', id: `module:${module.id}:responsibility`, label: L('Verantwortung', 'Responsibility'), placeholder: L('Wofür ist das Modul zuständig? (optional)', 'What is the module responsible for? (optional)'), value: module.responsibility ?? '' },
        { kind: 'choice', id: `module:${module.id}:layout`, label: L('Ordnerstruktur im Modul', 'Folder structure in the module'), options: (Object.keys(LAYOUT_LABEL) as ModuleSpec['layout'][]).map(layout => ({ id: layout, label: LAYOUT_LABEL[layout], selected: module.layout === layout })) },
        ...(module.layout === 'by-object-type' ? [{ kind: 'multi' as const, id: `module:${module.id}:types`, label: L('Objekttyp-Ordner', 'Object type folders'), options: options(OBJECT_TYPES.map(type => ({ id: type, label: type })), module.objectTypes) }] : []),
        ...(module.layout === 'custom' ? [{ kind: 'field' as const, id: `module:${module.id}:folders`, label: L('Unterordner', 'Subfolders'), placeholder: 'Import, Export/Files', help: 'Kommagetrennt.', value: module.folders.join(', ') }] : []),
        ...(others.length ? [{ kind: 'multi' as const, id: `module:${module.id}:depends`, label: L('Hängt ab von', 'Depends on'), options: options(others.map(item => ({ id: item.id, label: item.name })), module.dependsOn) }] : []),
        { kind: 'cards', cards: [...(position > 0 ? [{ id: `module.up:${module.id}`, icon: 'list' as const, title: L('Nach oben', 'Move up'), text: L('Reihenfolge ändern', 'Change order') }] : []),
          { id: `module.remove:${module.id}`, icon: 'warning', title: L('Entfernen', 'Remove'), text: L(`„${module.name}“ aus der Liste nehmen`, `Remove "${module.name}" from the list`) }] }
      ] };
    }) : [{ kind: 'text', text: L('Noch keine Module.', 'No modules yet.'), tone: 'muted' } as Block])
  ];
}

function typeBlocks(state: SetupState): Block[] {
  return [
    { kind: 'multi', id: 'types', label: L('Gemeinsame Objekttyp-Ordner unter src', 'Shared object type folders under src'), help: L('Keine Auswahl bedeutet: AL-Dateien liegen flach im Ordner.', 'No selection means: AL files lie flat in the folder.'), selectAll: L('Alle Objekttypen', 'All object types'),
      options: options(OBJECT_TYPES.map(type => ({ id: type, label: type })), state.spec.objectTypes) },
    { kind: 'field', id: 'folders', label: L('Freie Ordner', 'Free folders'), placeholder: 'tools, docs/decisions', help: L('Kommagetrennt, relativ zum Projekt.', 'Comma-separated, relative to the project.'), value: state.spec.folders.join(', ') }
  ];
}

function featureBlocks(state: SetupState): Block[] {
  const reasons = new Map(recommendFeatures(state.spec.description).map(item => [item.feature, item.reason]));
  return [
    { kind: 'field', id: 'description', label: L('Projektbeschreibung (optional)', 'Project description (optional)'), rows: 3, value: state.spec.description, help: L('Dient als Dokumentation und für einfache Stichwort-Vorschläge.', 'Serves as documentation and for simple keyword suggestions.'), placeholder: L('Was soll die App fachlich tun?', 'What should the app do in business terms?') },
    { kind: 'multi', id: 'features', label: L('Fähigkeiten', 'Capabilities'), help: L('Nur Gewähltes wird erzeugt. Vorschläge sind abwählbar.', 'Only what is selected is generated. Suggestions can be deselected.'),
      options: FEATURES.map(feature => ({ id: feature, label: FEATURE_LABELS[feature], selected: state.spec.features.includes(feature),
        ...(reasons.has(feature) ? { badge: L('Vorschlag', 'Proposal'), tone: 'info' as const, hint: reasons.get(feature) } : {}) })) },
    ...(state.spec.features.includes('controladdin') ? [{ kind: 'choice' as const, id: 'addin', label: L('Art des ControlAddIns', 'Kind of ControlAddIn'), options: [
      { id: 'interactive', label: L('Interaktiver Workspace', 'Interactive workspace'), selected: state.spec.controlAddIn.interactive }, { id: 'small', label: L('Kleines eingebettetes Element', 'Small embedded element'), selected: !state.spec.controlAddIn.interactive }] }] : [])
  ];
}

function intakeBlocks(state: SetupState): Block[] {
  const { spec } = state;
  return [
    { kind: 'text', text: L('Alles ist optional. Leere Punkte werden als „offen“ in die Dokumentation geschrieben, nie erfunden.', 'Everything is optional. Empty points are written as "open" into the documentation, never invented.'), tone: 'muted' },
    { kind: 'field', id: 'goal', label: L('Fachliches Ziel', 'Business goal'), rows: 2, value: spec.goal, placeholder: L('Welches Problem löst die App, für wen?', 'Which problem does the app solve, and for whom?') },
    { kind: 'field', id: 'processes', label: L('Wichtige Prozesse', 'Important processes'), rows: 3, value: spec.processes.join('\n'), help: L('Ein Eintrag je Zeile.', 'One entry per line.') },
    { kind: 'field', id: 'interfaces', label: L('Schnittstellen', 'Interfaces'), rows: 3, value: spec.interfaces.join('\n'), help: L('Ein Eintrag je Zeile.', 'One entry per line.') },
    { kind: 'field', id: 'decisions', label: L('Architekturentscheidungen', 'Architecture decisions'), rows: 3, value: spec.decisions.join('\n'), help: L('Ein Eintrag je Zeile.', 'One entry per line.') },
    { kind: 'field', id: 'standards', label: L('Entwicklungsstandards', 'Development standards'), rows: 3, value: spec.standards.join('\n'), help: L('Ein Eintrag je Zeile.', 'One entry per line.') },
    { kind: 'choice', id: 'distribution', label: L('Verteilung', 'Distribution'), options: [
      { id: 'pte', label: 'PTE', hint: L('Kundenerweiterung, IDs 50000–99999', 'Per-tenant extension, IDs 50000–99999'), selected: spec.distribution === 'pte' },
      { id: 'appsource', label: 'AppSource', hint: L('Zugewiesener ID-Bereich, registriertes Prefix', 'Assigned ID range, registered prefix'), selected: spec.distribution === 'appsource' },
      { id: 'open', label: L('Noch offen', 'Still open'), selected: spec.distribution === 'open' }] },
    { kind: 'field', id: 'affix', label: L('Objekt-Prefix/Suffix', 'Object prefix/suffix'), placeholder: L('3–10 Zeichen, leer = offen', '3–10 characters, empty = open'), value: spec.affix }
  ];
}

function testBlocks(state: SetupState, env: SetupEnv): Block[] {
  const problems = testProblems(state, env);
  return [
    { kind: 'callout', tone: 'info', title: L('Die Test-App wird neben der App angelegt', 'The test app is created next to the app'), text: L('Sie ist eine eigene AL-App und darf nicht im Ordner der Haupt-App liegen. Publisher und ID-Bereich werden nie still übernommen: prüfen Sie den Vorschlag.', 'It is an AL app of its own and must not lie in the folder of the main app. Publisher and ID range are never taken over silently: check the proposal.') },
    { kind: 'facts', rows: env.facts },
    { kind: 'field', id: 'test.publisher', label: L('Publisher der Test-App', 'Publisher of the test app'), value: state.test.publisher, ...(problems.publisher ? { error: problems.publisher } : {}), help: L('Bei „Default Publisher“ vor der Veröffentlichung einen echten Publisher setzen.', 'With "Default Publisher" set a real publisher before publishing.') },
    { kind: 'field', id: 'test.from', label: L('Objekt-ID von', 'Object ID from'), value: state.test.idFrom, ...(problems.idFrom ? { error: problems.idFrom } : {}), help: L('Vorschlag hinter dem Bereich der App; anpassbar.', 'Proposal behind the range of the app; adjustable.') },
    { kind: 'field', id: 'test.to', label: L('Objekt-ID bis', 'Object ID to'), value: state.test.idTo, ...(problems.idTo ? { error: problems.idTo } : {}) },
    ...(problems.range ? [{ kind: 'callout' as const, tone: 'error' as const, title: 'ID-Bereich', text: problems.range }] : [])
  ];
}

function previewBlocks(state: SetupState, env: SetupEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: L('Die Vorschau wird berechnet …', 'The preview is being calculated …'), tone: 'muted' }];
  const typeLabel = state.mode ? MODE_LABEL[state.mode] : L('Bereits ergänzt', 'Already completed');
  return [
    ...(env.recorded ? [{ kind: 'callout' as const, tone: 'info' as const, title: L('Dieses Projekt wurde bereits ergänzt', 'This project has already been completed'), text: L('Es gelten die gespeicherten Entscheidungen aus al-agentura.json. Ein weiterer Lauf legt nur an, was fehlt.', 'The stored decisions from al-agentura.json apply. Another run only creates what is missing.') }] : []),
    ...(plan.blocked ? [{ kind: 'callout' as const, tone: 'error' as const, title: L('Keine Änderungen möglich', 'No changes possible'), text: plan.blocked }] : plan.info ? [{ kind: 'callout' as const, tone: 'info' as const, text: plan.info }] : []),
    { kind: 'facts', rows: [{ label: L('Ziel', 'Target'), value: env.folder }, { label: L('Projektart', 'Project type'), value: typeLabel }] },
    { kind: 'tree', tree: plan.tree },
    ...(plan.openIssues.length ? [{ kind: 'group' as const, title: L('Offene Punkte', 'Open points'), summary: String(plan.openIssues.length), blocks: [{ kind: 'list' as const, items: plan.openIssues }] }] : [])
  ];
}

function runBlocks(state: SetupState, env: SetupEnv): Block[] {
  const plan = env.plan;
  if (!plan) return [{ kind: 'text', text: L('Die Vorschau wird berechnet …', 'The preview is being calculated …'), tone: 'muted' }];
  const counts = plan.tree.counts;
  const reason = blockedReasonForRun(env);
  return [
    ...(reason ? [{ kind: 'callout' as const, tone: counts.conflict ? 'error' as const : 'info' as const, title: L('Nichts auszuführen', 'Nothing to run'), text: reason }] : []),
    { kind: 'facts', rows: [
      { label: L('Ziel', 'Target'), value: env.folder }, { label: L('Projektart', 'Project type'), value: state.mode ? MODE_LABEL[state.mode] : L('Bereits ergänzt', 'Already completed') },
      { label: L('Neu angelegt', 'Newly created'), value: String(counts.create), tone: counts.create ? 'ok' : 'muted' },
      { label: L('Bereits vorhanden', 'Already present'), value: String(counts.present + counts.skip) }, { label: L('Konflikte', 'Conflicts'), value: String(counts.conflict), tone: counts.conflict ? 'error' : 'muted' }] },
    { kind: 'callout', tone: 'info', title: L('Was passiert', 'What happens'), text: L('Es werden nur fehlende Dateien und Ordner angelegt. Vorhandene Dateien werden nicht verändert, verschoben oder überschrieben. Ist die Vorschau veraltet, bricht die Ausführung ab.', 'Only missing files and folders are created. Existing files are not changed, moved or overwritten. If the preview is outdated, execution stops.') }
  ];
}

function doneBlocks(env: SetupEnv): Block[] {
  const result = env.result;
  if (!result) return [];
  const ok = result.status === 'applied';
  const title = { applied: L('Ergänzung abgeschlossen', 'Completion finished'), partial: L('Ergänzung teilweise fehlgeschlagen', 'Completion partly failed'), stale: L('Vorschau war veraltet', 'Preview was outdated'), blocked: L('Ergänzung blockiert', 'Completion blocked'), cancelled: L('Abgebrochen', 'Cancelled') }[result.status];
  return [
    { kind: 'callout', tone: ok ? 'ok' : 'error', title, text: L(`${result.created} angelegt, ${result.skipped} übersprungen.${result.failedPath ? ` Gestoppt bei ${result.failedPath}.` : ''}${result.message ? ` ${result.message}` : ''} Bereits angelegte Dateien bleiben erhalten.`, `${result.created} created, ${result.skipped} skipped.${result.failedPath ? ` Stopped at ${result.failedPath}.` : ''}${result.message ? ` ${result.message}` : ''} Files already created are kept.`) },
    ...(ok ? [{ kind: 'list' as const, title: L('Nächste Schritte', 'Next steps'), items: [
      L('Symbole laden („AL: Download Symbols“) und „Bereitschaft prüfen“.', 'Download symbols ("AL: Download Symbols") and run "Check readiness".'),
      L('Ein konkretes Ticket in TODO.md schreiben und mit „Kontextpaket“ an Ihren Agenten übergeben.', 'Write one concrete ticket in TODO.md and hand it to your agent with "Context package".'),
      L('docs/AGENT_START.md enthält den Kopierprompt für den Agenten.', 'docs/AGENT_START.md contains the copy prompt for the agent.')] }] : []),
    ...(result.openIssues.length ? [{ kind: 'group' as const, title: L('Offene Prüfpunkte', 'Open check points'), summary: String(result.openIssues.length), blocks: [{ kind: 'list' as const, items: result.openIssues }] }] : [])
  ];
}

export function setupPage(state: SetupState, env: SetupEnv): Page {
  const steps = stepsFor(state, env);
  const active = state.step === 'done' ? steps.length : steps.indexOf(state.step);
  const stepper: Step[] = steps.map((id, position) => ({ id, title: STEP_TITLE[id], state: position < active ? 'done' : position === active ? 'current' : 'todo',
    summary: summary(id, state, env) }));
  const title = L('AL-Projekt ergänzen', 'Complete AL project');
  if (state.step === 'done') {
    const result = env.result;
    const failed = result && result.status !== 'applied';
    return { id: 'setup-done', title, subtitle: STEP_TITLE.done, icon: 'project', steps: stepper, blocks: doneBlocks(env), actions: [
      ...(result?.workspaceFile ? [{ id: 'open-workspace', label: L('Arbeitsbereich öffnen', 'Open workspace'), kind: 'primary' as const, icon: 'open' as const }] : []),
      ...(failed ? [{ id: 'back', label: L('Zurück zur Vorschau', 'Back to preview'), kind: 'primary' as const }] : [{ id: 'readiness', label: L('Bereitschaft prüfen', 'Check readiness'), ...(result?.workspaceFile ? {} : { kind: 'primary' as const }), icon: 'check' as const }]),
      { id: 'close', label: L('Schließen', 'Close') }] };
  }
  const blocks = { mode: modeBlocks, modules: moduleBlocks, types: typeBlocks, features: featureBlocks, intake: intakeBlocks, testapp: testBlocks, preview: previewBlocks, run: runBlocks } as const;
  const content = (blocks[state.step as keyof typeof blocks] as (s: SetupState, e: SetupEnv) => Block[])(state, env);
  const reason = state.step === 'run' ? blockedReasonForRun(env) : blockedReason(state, env);
  const last = state.step === 'run';
  const first = steps.indexOf(state.step) === 0;
  const actions: Action[] = [
    ...(last ? [{ id: 'apply', label: L('Fehlende Dateien anlegen', 'Create missing files'), kind: 'primary' as const, icon: 'play' as const, ...(reason ? { disabled: true, reason } : {}) }]
      : [{ id: 'next', label: state.step === 'preview' ? L('Weiter zum Ausführen', 'Continue to run') : L('Weiter', 'Continue'), kind: 'primary' as const, ...(reason ? { disabled: true, reason } : {}) }]),
    ...(first ? [] : [{ id: 'back', label: L('Zurück', 'Back') }]),
    ...(state.step === 'modules' ? [{ id: 'modules.add', label: L('Module hinzufügen', 'Add modules'), icon: 'list' as const, ...(commaList(state.moduleDraft).length ? {} : { disabled: true, reason: L('Namen im Feld „Neue Module“ eingeben.', 'Enter names in the "New modules" field.') }) }] : []),
    ...(state.step === 'intake' ? [{ id: 'import-description', label: L('Beschreibung aus Datei übernehmen', 'Take description from file'), icon: 'file' as const }] : []),
    ...(state.restored && state.step === 'mode' ? [{ id: 'discard-draft', label: L('Neu beginnen', 'Start over') }] : []),
    { id: 'close', label: L('Abbrechen', 'Cancel') }
  ];
  return { id: `setup-${state.step}`, title, subtitle: L(`Schritt ${steps.indexOf(state.step) + 1} von ${steps.length}: ${STEP_TITLE[state.step]}`, `Step ${steps.indexOf(state.step) + 1} of ${steps.length}: ${STEP_TITLE[state.step]}`), icon: 'project', steps: stepper,
    blocks: [...(state.error ? [{ kind: 'callout' as const, tone: 'error' as const, title: L('Änderung nicht übernommen', 'Change not applied'), text: state.error }] : []), ...content], actions };
}

function summary(id: SetupStep, state: SetupState, env: SetupEnv): string | undefined {
  switch (id) {
    case 'mode': return state.mode ? MODE_LABEL[state.mode] : L('offen', 'open');
    case 'modules': return state.spec.modules.length ? L(`${state.spec.modules.length} Module`, `${state.spec.modules.length} modules`) : L('keine', 'none');
    case 'types': return state.spec.objectTypes.length ? L(`${state.spec.objectTypes.length} Typen`, `${state.spec.objectTypes.length} types`) : 'flach';
    case 'features': return state.spec.features.length ? L(`${state.spec.features.length} gewählt`, `${state.spec.features.length} selected`) : L('keine', 'none');
    case 'intake': return state.spec.goal ? L('Ziel erfasst', 'Goal recorded') : 'optional';
    case 'testapp': return state.test.publisher.trim() || L('offen', 'open');
    case 'preview': return env.plan ? L(`${env.plan.tree.counts.create} neu`, `${env.plan.tree.counts.create} new`) : undefined;
    default: return undefined;
  }
}
