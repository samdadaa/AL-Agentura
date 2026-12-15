import * as vscode from 'vscode';
import { randomUUID } from 'node:crypto';
import { recommendFeatures } from '../core/architecture/recommend';
import { ArchitectureSpec, Feature, FEATURE_LABELS, FEATURES, ModuleSpec, OBJECT_TYPES, slug, validateSpec } from '../core/architecture/spec';
import { TemplateValidationError } from '../core/templateValidation';
import { NewProjectError } from '../core/newProject';
import { askAlConfiguration } from './alPrompts';
import { readJsonSource } from '../workspace/newProject';

export function emptySpec(name: string): ArchitectureSpec { return validateSpec({ schemaVersion: 1, name }); }

/** Layout follows from what was chosen, so the label can never contradict the folders. */
function derive(spec: ArchitectureSpec): ArchitectureSpec {
  const layout = spec.modules.length ? (spec.objectTypes.length ? 'hybrid' : 'modular') : (spec.objectTypes.length ? 'by-object-type' : 'flat');
  return { ...spec, layout };
}

async function apply(current: ArchitectureSpec, change: Partial<ArchitectureSpec>): Promise<ArchitectureSpec> {
  try { return validateSpec(derive({ ...current, ...change })); }
  catch (error: unknown) {
    if (!(error instanceof TemplateValidationError || error instanceof NewProjectError)) throw error;
    await vscode.window.showErrorMessage(`AL Agentura: ${error.message}`);
    return current;
  }
}

/** Feature changes also add or remove the test app so both never disagree. */
function withFeatures(spec: ArchitectureSpec, features: readonly Feature[]): Partial<ArchitectureSpec> {
  const chosen = features.includes('ci') && !features.includes('harness') ? [...features, 'harness' as const] : features;
  let apps = spec.apps;
  if (!chosen.includes('test-app')) {
    apps = apps.filter(app => app.role !== 'test');
    if (apps.length === 1) apps = [{ ...apps[0], path: '' }];
  }
  return { features: chosen, apps, recommended: recommendFeatures(spec.description).map(item => item.feature).filter(item => chosen.includes(item)) };
}

async function pickFeatures(spec: ArchitectureSpec): Promise<ArchitectureSpec | undefined> {
  const recommendations = new Map(recommendFeatures(spec.description).map(item => [item.feature, item.reason]));
  const preselected = spec.features.length ? spec.features : [...recommendations.keys()];
  const picked = await vscode.window.showQuickPick(FEATURES.map(feature => ({
    label: FEATURE_LABELS[feature], feature, picked: preselected.includes(feature),
    ...(recommendations.has(feature) ? { description: 'Vorschlag', detail: recommendations.get(feature) } : {})
  })), { title: 'Architektur: Fähigkeiten', placeHolder: 'Nur Gewähltes wird erzeugt; Vorschläge sind abwählbar', canPickMany: true, ignoreFocusOut: true });
  return picked ? apply(spec, withFeatures(spec, picked.map(item => item.feature))) : undefined;
}

const commaList = (value: string) => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))];

async function pickTypes(title: string, selected: readonly string[]): Promise<readonly string[] | undefined> {
  const picked = await vscode.window.showQuickPick(OBJECT_TYPES.map(type => ({ label: type, picked: selected.includes(type) })),
    { title, canPickMany: true, placeHolder: 'Keine Auswahl = flach, AL-Dateien liegen direkt im Ordner', ignoreFocusOut: true });
  return picked?.map(item => item.label);
}

async function editModule(spec: ArchitectureSpec, id: string): Promise<ArchitectureSpec> {
  for (;;) {
    const module = spec.modules.find(item => item.id === id);
    if (!module) return spec;
    const action = await vscode.window.showQuickPick([
      { label: 'Layout', id: 'layout', description: module.layout },
      { label: 'Verantwortung', id: 'responsibility', description: module.responsibility ?? 'offen' },
      { label: 'Objekttyp-Ordner', id: 'types', description: module.objectTypes.join(', ') || '–' },
      { label: 'Freie Unterordner', id: 'folders', description: module.folders.join(', ') || '–' },
      { label: 'Abhängigkeiten', id: 'depends', description: module.dependsOn.join(', ') || '–' },
      { label: 'Nach oben', id: 'up' }, { label: 'Entfernen', id: 'remove' }, { label: '← Zurück', id: 'back' }
    ], { title: `Modul ${module.name}`, ignoreFocusOut: true });
    if (!action || action.id === 'back') return spec;
    const update = (change: Partial<ModuleSpec>) => apply(spec, { modules: spec.modules.map(item => (item.id === id ? { ...item, ...change } : item)) });
    if (action.id === 'responsibility') {
      const value = await vscode.window.showInputBox({ title: `Verantwortung von ${module.name}`, value: module.responsibility ?? '', ignoreFocusOut: true });
      if (value !== undefined) spec = await update({ responsibility: value.trim() || undefined });
    } else if (action.id === 'layout') {
      const layout = await vscode.window.showQuickPick([
        { label: 'Flach', layout: 'flat' as const }, { label: 'Nach Objekttyp', layout: 'by-object-type' as const }, { label: 'Eigene Unterordner', layout: 'custom' as const }
      ], { title: `Layout für ${module.name}`, ignoreFocusOut: true });
      if (layout) spec = await update({ layout: layout.layout, objectTypes: layout.layout === 'by-object-type' ? module.objectTypes : [], folders: layout.layout === 'custom' ? module.folders : [] });
    } else if (action.id === 'types') {
      const types = await pickTypes(`Objekttypen für ${module.name}`, module.objectTypes);
      if (types) spec = await update({ layout: types.length ? 'by-object-type' : 'flat', objectTypes: types, folders: [] });
    } else if (action.id === 'folders') {
      const value = await vscode.window.showInputBox({ title: `Unterordner für ${module.name}`, prompt: 'Kommagetrennt, z. B. Import, Export/Files', value: module.folders.join(', '), ignoreFocusOut: true });
      if (value !== undefined) { const folders = commaList(value); spec = await update({ layout: folders.length ? 'custom' : 'flat', folders, objectTypes: [] }); }
    } else if (action.id === 'depends') {
      const others = spec.modules.filter(item => item.id !== id);
      const picked = await vscode.window.showQuickPick(others.map(item => ({ label: item.name, id: item.id, picked: module.dependsOn.includes(item.id) })),
        { title: `${module.name} hängt ab von`, canPickMany: true, ignoreFocusOut: true });
      if (picked) spec = await update({ dependsOn: picked.map(item => item.id) });
    } else if (action.id === 'up') {
      const modules = [...spec.modules], index = modules.indexOf(module);
      if (index > 0) { modules.splice(index, 1); modules.splice(index - 1, 0, module); spec = await apply(spec, { modules }); }
    } else {
      return apply(spec, { modules: spec.modules.filter(item => item.id !== id).map(item => ({ ...item, dependsOn: item.dependsOn.filter(key => key !== id) })) });
    }
  }
}

async function editModules(spec: ArchitectureSpec): Promise<ArchitectureSpec> {
  for (;;) {
    const action = await vscode.window.showQuickPick([
      ...spec.modules.map(module => ({ label: module.name, id: module.id, description: module.layout })),
      { label: '+ Module hinzufügen', id: '+', description: '' }, { label: '← Zurück', id: '<', description: '' }
    ], { title: 'Architektur: Module', ignoreFocusOut: true });
    if (!action || action.id === '<') return spec;
    if (action.id !== '+') { spec = await editModule(spec, action.id); continue; }
    const value = await vscode.window.showInputBox({ title: 'Neue Module', prompt: 'Kommagetrennt, z. B. Billing, Metering, Payments, Shared', ignoreFocusOut: true });
    if (value === undefined) continue;
    const added = commaList(value).filter(name => !spec.modules.some(module => module.name.toLowerCase() === name.toLowerCase()))
      .map(name => ({ id: slug(name), name, app: spec.apps[0].id, layout: 'flat' as const, objectTypes: [], folders: [], dependsOn: [] }));
    spec = await apply(spec, { modules: [...spec.modules, ...added] });
  }
}

const semicolonList = (value: string) => [...new Set(value.split(';').map(item => item.trim()).filter(Boolean))];
const LISTS = [['processes', 'Wichtige Prozesse'], ['interfaces', 'Schnittstellen'], ['decisions', 'Architekturentscheidungen'], ['standards', 'Entwicklungsstandards']] as const;

/** Optional intake. Anything left empty is written as an open point, never guessed. */
async function editIntake(spec: ArchitectureSpec): Promise<ArchitectureSpec> {
  for (;;) {
    const action = await vscode.window.showQuickPick([
      { label: 'Fachliches Ziel', id: 'goal', description: spec.goal || 'noch leer' },
      ...LISTS.map(([id, label]) => ({ label, id, description: spec[id].join('; ') || 'noch leer' })),
      { label: 'Verteilung', id: 'distribution', description: { pte: 'PTE', appsource: 'AppSource', open: 'noch leer' }[spec.distribution] },
      { label: 'Objekt-Prefix/Suffix', id: 'affix', description: spec.affix || 'noch leer' },
      { label: 'Beschreibung aus Datei übernehmen', id: 'file', description: '.md oder .txt' },
      { label: '← Fertig, zurück zur Übersicht', id: 'back', description: 'leere Punkte werden als „offen“ in die Dokumentation geschrieben' }
    ], { title: 'Projektaufnahme: Was soll der Agent über das Projekt wissen?', placeHolder: 'Punkt wählen und ausfüllen. Alles ist optional; Enter auf „Fertig“ genügt.', ignoreFocusOut: true });
    if (!action || action.id === 'back') return spec;
    const list = LISTS.find(([id]) => id === action.id);
    if (list) {
      const value = await vscode.window.showInputBox({ title: list[1], prompt: 'Mehrere Einträge mit Semikolon trennen', value: spec[list[0]].join('; '), ignoreFocusOut: true });
      if (value !== undefined) spec = await apply(spec, { [list[0]]: semicolonList(value) });
    } else if (action.id === 'goal') {
      const value = await vscode.window.showInputBox({ title: 'Fachliches Ziel', prompt: 'Welches Problem löst die App, für wen?', value: spec.goal, ignoreFocusOut: true });
      if (value !== undefined) spec = await apply(spec, { goal: value.trim() });
    } else if (action.id === 'distribution') {
      const picked = await vscode.window.showQuickPick([
        { label: 'PTE', description: 'Kundenerweiterung, IDs 50000–99999', value: 'pte' as const },
        { label: 'AppSource', description: 'zugewiesener ID-Bereich, registriertes Prefix', value: 'appsource' as const },
        { label: 'Noch offen', description: '', value: 'open' as const }
      ], { title: 'Verteilung', ignoreFocusOut: true });
      if (picked) spec = await apply(spec, { distribution: picked.value });
    } else if (action.id === 'affix') {
      const value = await vscode.window.showInputBox({ title: 'Objekt-Prefix/Suffix', prompt: '3–10 Zeichen; leer = offen', value: spec.affix, ignoreFocusOut: true });
      if (value !== undefined) spec = await apply(spec, { affix: value.trim() });
    } else {
      const source = (await vscode.window.showOpenDialog({ canSelectFiles: true, canSelectFolders: false, canSelectMany: false,
        title: 'Projektbeschreibung wählen', filters: { Text: ['md', 'txt'] }, openLabel: 'Übernehmen' }))?.[0];
      if (!source) continue;
      try { spec = await apply(spec, { description: (await readJsonSource(source, 32 * 1024)).slice(0, 8000) }); }
      catch (error: unknown) {
        if (!(error instanceof NewProjectError || error instanceof TypeError)) throw error;
        await vscode.window.showErrorMessage('AL Agentura: Beschreibung muss eine kleine UTF-8-Textdatei sein.');
      }
    }
  }
}

async function editAlConfiguration(spec: ArchitectureSpec): Promise<ArchitectureSpec> {
  let apps = spec.apps;
  for (const [index, app] of spec.apps.entries()) {
    const configuration = await askAlConfiguration(app.name, { from: String(70000 + index * 100), to: String(70099 + index * 100) });
    if (!configuration) return spec;
    apps = apps.map(item => (item.id === app.id ? { ...item, al: { ...configuration, appId: app.al?.appId ?? randomUUID() } } : item));
  }
  return apply(spec, { apps });
}

async function addApp(spec: ArchitectureSpec): Promise<ArchitectureSpec> {
  const name = await vscode.window.showInputBox({ title: 'Weitere App', prompt: 'Name; sie erhält einen eigenen Ordner neben der Haupt-App', ignoreFocusOut: true });
  if (!name?.trim()) return spec;
  const id = slug(name);
  return apply(spec, { apps: [...spec.apps.map(app => (app.path ? app : { ...app, path: 'app' })), { id, name: name.trim(), path: id, role: 'app', dependsOn: [] }] });
}

/**
 * Hub instead of a one-way chain: every step can be reopened and keeps its input.
 * Returns the spec to preview, or undefined when the user leaves the hub.
 */
export async function editArchitecture(initial: ArchitectureSpec, firstRun: boolean,
  options: { readonly existing?: boolean; readonly save?: (spec: ArchitectureSpec) => unknown } = {}): Promise<ArchitectureSpec | undefined> {
  let spec = initial;
  if (firstRun) {
    const description = await vscode.window.showInputBox({ title: 'Architektur: Projektbeschreibung', prompt: 'Fachlich kurz beschreiben (optional). Dient als Dokumentation und für einfache Stichwort-Vorschläge.', ignoreFocusOut: true });
    if (description === undefined) return undefined;
    spec = await apply(spec, { description });
    const chosen = await pickFeatures(spec);
    if (!chosen) return undefined;
    spec = chosen;
  }
  for (;;) {
    await options.save?.(spec);
    const action = await vscode.window.showQuickPick([
      { label: '$(check) Vorschau anzeigen', id: 'preview', description: `Struktur: ${spec.layout}` },
      { label: 'Projektaufnahme', id: 'intake', description: spec.goal || 'Ziel, Prozesse, Schnittstellen, Entscheidungen (optional)' },
      { label: 'Module', id: 'modules', description: spec.modules.map(module => module.name).join(', ') || 'keine' },
      { label: 'Gemeinsame Objekttyp-Ordner', id: 'types', description: spec.objectTypes.join(', ') || 'keine (flach)' },
      { label: 'Fähigkeiten', id: 'features', description: spec.features.map(feature => FEATURE_LABELS[feature]).join(', ') || 'keine' },
      { label: 'ControlAddIn-Art', id: 'addin', description: spec.controlAddIn.interactive ? 'interaktiver Workspace' : 'kleines eingebettetes Element' },
      { label: 'Freie Ordner', id: 'folders', description: spec.folders.join(', ') || 'keine' },
      { label: 'Weitere App', id: 'app', description: spec.apps.map(app => app.name).join(', ') },
      { label: 'AL-Konfiguration (app.json)', id: 'al', description: spec.apps.every(app => app.al) ? 'erfasst' : 'offen' },
      { label: 'Beschreibung', id: 'description' }
    ].filter(item => (item.id !== 'addin' || spec.features.includes('controladdin')) && !(options.existing && (item.id === 'app' || item.id === 'al'))),
    { title: `Architektur: ${spec.name}`, placeHolder: 'Anpassen oder Vorschau anzeigen; Escape bricht ohne Änderungen ab', ignoreFocusOut: true });
    if (!action) return undefined;
    if (action.id === 'preview') return spec;
    if (action.id === 'intake') spec = await editIntake(spec);
    else if (action.id === 'modules') spec = await editModules(spec);
    else if (action.id === 'types') { const types = await pickTypes('Gemeinsame Objekttyp-Ordner unter src', spec.objectTypes); if (types) spec = await apply(spec, { objectTypes: types }); }
    else if (action.id === 'features') spec = await pickFeatures(spec) ?? spec;
    else if (action.id === 'addin') spec = await apply(spec, { controlAddIn: { interactive: !spec.controlAddIn.interactive } });
    else if (action.id === 'folders') {
      const value = await vscode.window.showInputBox({ title: 'Freie Ordner', prompt: 'Kommagetrennt, relativ zum Projekt, z. B. tools, docs/decisions', value: spec.folders.join(', '), ignoreFocusOut: true });
      if (value !== undefined) spec = await apply(spec, { folders: commaList(value) });
    } else if (action.id === 'app') spec = await addApp(spec);
    else if (action.id === 'al') spec = await editAlConfiguration(spec);
    else {
      const description = await vscode.window.showInputBox({ title: 'Projektbeschreibung', value: spec.description, ignoreFocusOut: true });
      if (description !== undefined) spec = await apply(spec, { description });
    }
  }
}
