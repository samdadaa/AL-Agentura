import { randomUUID } from 'node:crypto';
import { ALConfiguration, validateALConfiguration } from '../alConfiguration';
import { validateProjectName } from '../newProject';
import { array, boolean, fail, fields, id, object, parseJsonData, pathKey, string, unique, validatePathSegment, validateRelativePath } from '../templateValidation';
import { L, labels, Language } from '../locale';

export const SPEC_VERSION = 1;
export const DISTRIBUTIONS = ['pte', 'appsource', 'open'] as const;
export type Distribution = typeof DISTRIBUTIONS[number];
export const SPEC_FILE = 'al-agentura.json';
export const FEATURES = ['controladdin', 'api', 'reports', 'translations', 'background', 'test-app', 'ui-tests', 'harness', 'test-data', 'ci'] as const;
export type Feature = typeof FEATURES[number];
export const FEATURE_LABELS: Readonly<Record<Feature, string>> = labels<Feature>({
  'controladdin': ['ControlAddIn (JS/CSS/Assets)', 'ControlAddIn (JS/CSS/Assets)'], 'api': ['API / Integration', 'API / Integration'],
  'reports': ['Reports / RDLC', 'Reports / RDLC'], 'translations': ['Übersetzungen', 'Translations'], 'background': ['Hintergrundprozesse', 'Background processes'],
  'test-app': ['Separate Test-App', 'Separate test app'], 'ui-tests': ['UI-Tests', 'UI-Tests'], 'harness': ['Harness und Quality Gates', 'Harness and quality gates'],
  'test-data': ['Testdatenstrategie', 'Test data strategy'], 'ci': ['CI-Beispiel', 'CI-Beispiel']
});
export const OBJECT_TYPES = ['Tables', 'TableExtensions', 'Pages', 'PageExtensions', 'Codeunits', 'Reports', 'ReportExtensions', 'Queries', 'XmlPorts',
  'Enums', 'EnumExtensions', 'Interfaces', 'PermissionSets', 'Profiles'] as const;
export const GLOBAL_LAYOUTS = ['flat', 'by-object-type', 'modular', 'hybrid'] as const;
export type GlobalLayout = typeof GLOBAL_LAYOUTS[number];
export const MODULE_LAYOUTS = ['flat', 'by-object-type', 'custom'] as const;
export type ModuleLayout = typeof MODULE_LAYOUTS[number];

export interface ModuleSpec {
  readonly id: string; readonly name: string; readonly app: string; readonly layout: ModuleLayout;
  readonly objectTypes: readonly string[]; readonly folders: readonly string[]; readonly dependsOn: readonly string[];
  readonly responsibility?: string;
}
export interface AppSpec {
  readonly id: string; readonly name: string;
  /** '' = project root; only allowed for a single app. */
  readonly path: string; readonly role: 'app' | 'test'; readonly dependsOn: readonly string[];
  /** Present only when the user supplied real AL configuration; app.json is generated from it. */
  readonly al?: ALConfiguration & { readonly appId: string };
}
export interface ArchitectureSpec {
  readonly schemaVersion: 1; readonly name: string; readonly description: string; readonly layout: GlobalLayout;
  readonly objectTypes: readonly string[]; readonly modules: readonly ModuleSpec[]; readonly apps: readonly AppSpec[];
  readonly features: readonly Feature[];
  /** Features the user took over from a recommendation; the rest were chosen directly. */
  readonly recommended: readonly Feature[];
  readonly folders: readonly string[];
  readonly controlAddIn: { readonly interactive: boolean };
  readonly unknowns: readonly string[];
  /** Project intake; empty means open, never guessed. */
  readonly goal: string;
  readonly processes: readonly string[];
  readonly interfaces: readonly string[];
  readonly decisions: readonly string[];
  readonly standards: readonly string[];
  readonly distribution: Distribution;
  /** Object prefix/suffix; '' = not decided. */
  readonly affix: string;
  readonly testLibraries: boolean;
  /** Language of the generated documents; recorded for new projects, otherwise read from the project files. */
  readonly language?: Language;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_TEXT = 8000, MAX_SPEC_BYTES = 256 * 1024;

export function slug(name: string): string {
  const value = name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  return /^[a-z]/.test(value) ? value : `m-${value || 'x'}`;
}

function text(value: unknown, label: string, max = MAX_TEXT): string {
  const result = string(value, label);
  if (result.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(result)) fail('input', L(`${label}: zu lang oder unzulässige Steuerzeichen.`, `${label}: too long or contains control characters.`));
  return result;
}
function list<T>(value: unknown, label: string, max: number, item: (entry: unknown) => T): T[] {
  if (value === undefined) return [];
  const values = array(value, label);
  if (values.length > max) fail('input', L(`${label}: höchstens ${max} Einträge.`, `${label}: at most ${max} entries.`));
  return values.map(item);
}
function choice<T extends string>(value: unknown, allowed: readonly T[], label: string, fallback?: T): T {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!allowed.includes(value as T)) fail('schema', L(`${label}: erlaubt sind ${allowed.join(', ')}.`, `${label}: allowed are ${allowed.join(', ')}.`));
  return value as T;
}
function folderPath(value: unknown): string {
  const path = string(value, L('Ordnerpfad', 'Folder path'));
  validateRelativePath(path);
  if (path.split('/').length > 8) fail('path', L('Ordner höchstens acht Ebenen tief.', 'Folders at most eight levels deep.'));
  if (pathKey(path.split('/')[0]) === '.git') fail('path', L('.git ist kein Projektordner.', '.git is not a project folder.'));
  return path;
}
function objectType(value: unknown): string {
  const found = OBJECT_TYPES.find(type => pathKey(type) === pathKey(string(value, L('Objekttyp', 'Object type'))));
  if (!found) fail('input', L(`Unbekannter Objekttyp; erlaubt: ${OBJECT_TYPES.join(', ')}.`, `Unknown object type; allowed: ${OBJECT_TYPES.join(', ')}.`));
  return found;
}
const distinct = (values: readonly string[]) => [...new Set(values)];

function acyclic(items: readonly { id: string; dependsOn: readonly string[] }[], label: string): void {
  const byId = new Map(items.map(item => [item.id, item]));
  const state = new Map<string, 'open' | 'done'>();
  const visit = (key: string) => {
    if (state.get(key) === 'done') return;
    if (state.get(key) === 'open') fail('input', L(`${label}: zyklische Abhängigkeit bei ${key}.`, `${label}: circular dependency at ${key}.`));
    state.set(key, 'open');
    for (const next of byId.get(key)!.dependsOn) {
      if (!byId.has(next)) fail('input', L(`${label}: unbekannte Abhängigkeit ${next}.`, `${label}: unknown dependency ${next}.`));
      visit(next);
    }
    state.set(key, 'done');
  };
  items.forEach(item => visit(item.id));
}

function parseAl(value: unknown, appName: string, uuid: () => string): AppSpec['al'] {
  const data = object(value, 'al');
  fields(data, ['appId', 'appName', 'publisher', 'version', 'runtime', 'idFrom', 'idTo', 'application', 'platform', 'target'], 'al');
  const al = {
    appName: data.appName === undefined ? appName : string(data.appName, 'appName'),
    publisher: string(data.publisher, 'publisher'), version: string(data.version, 'version'), runtime: string(data.runtime, 'runtime'),
    idFrom: data.idFrom as number, idTo: data.idTo as number,
    ...(data.application !== undefined ? { application: string(data.application, 'application') } : {}),
    ...(data.platform !== undefined ? { platform: string(data.platform, 'platform') } : {}),
    ...(data.target !== undefined ? { target: data.target as 'Cloud' | 'OnPrem' } : {})
  };
  validateALConfiguration(al);
  const appId = data.appId === undefined ? uuid() : string(data.appId, 'appId');
  if (!UUID.test(appId)) fail('input', L('appId ist keine UUID.', 'appId is not a UUID.'));
  return { ...al, appId };
}

/** Data in, validated and normalized data out; never executes anything. Idempotent. */
export function validateSpec(value: unknown, uuid: () => string = randomUUID): ArchitectureSpec {
  const data = object(value, L('Spezifikation', 'Specification'));
  if (data.schemaVersion !== SPEC_VERSION) fail('version', L(`Nicht unterstützte Spec-Version; erwartet ${SPEC_VERSION}. Neuere Versionen werden nicht geraten.`, `Unsupported spec version; expected ${SPEC_VERSION}. Newer versions are not guessed.`));
  fields(data, ['schemaVersion', 'name', 'description', 'layout', 'objectTypes', 'modules', 'apps', 'features', 'recommended', 'folders', 'controlAddIn', 'unknowns',
    'goal', 'processes', 'interfaces', 'decisions', 'standards', 'distribution', 'affix', 'testLibraries', 'language'], L('Spezifikation', 'Specification'));
  const name = string(data.name, 'name');
  validateProjectName(name);
  const layout = choice(data.layout, GLOBAL_LAYOUTS, 'layout', 'flat');
  const features = distinct(list(data.features, 'features', FEATURES.length, v => choice(v, FEATURES, 'features'))) as Feature[];
  const recommended = distinct(list(data.recommended, 'recommended', FEATURES.length, v => choice(v, FEATURES, 'recommended'))) as Feature[];
  if (recommended.some(feature => !features.includes(feature))) fail('input', L('recommended darf nur gewählte Fähigkeiten enthalten.', 'recommended may only contain selected capabilities.'));
  if (features.includes('ci') && !features.includes('harness')) fail('input', L('CI-Beispiel benötigt die Fähigkeit harness.', 'The CI example needs the harness capability.'));

  let apps: AppSpec[] = list(data.apps, 'apps', 10, entry => {
    const app = object(entry, 'App');
    fields(app, ['id', 'name', 'path', 'role', 'dependsOn', 'al'], 'App');
    const appName = string(app.name, 'App-Name');
    validateProjectName(appName);
    const path = app.path === undefined || app.path === '' ? '' : folderPath(app.path);
    return { id: id(app.id, 'App-ID'), name: appName, path, role: choice(app.role, ['app', 'test'] as const, 'role', 'app'),
      dependsOn: distinct(list(app.dependsOn, 'dependsOn', 10, v => id(v, L('App-Abhängigkeit', 'App dependency')))),
      ...(app.al !== undefined ? { al: parseAl(app.al, appName, uuid) } : {}) };
  });
  if (!apps.length) apps = [{ id: 'app', name, path: '', role: 'app', dependsOn: [] }];
  if (features.includes('test-app') && !apps.some(app => app.role === 'test')) {
    // A test app must never live inside the production app folder.
    apps = apps.map(app => app.path === '' ? { ...app, path: 'app' } : app);
    const main = apps.find(app => app.role === 'app');
    if (!main) fail('input', L('Test-App benötigt eine Produktiv-App.', 'A test app needs a production app.'));
    apps.push({ id: 'test', name: `${name} Test`.slice(0, 128), path: 'test', role: 'test', dependsOn: [main.id] });
  }
  if (apps.some(app => app.role === 'test') && !features.includes('test-app')) features.push('test-app');
  unique(apps.map(app => app.id), 'App-IDs');
  unique(apps.map(app => pathKey(app.name)), L('App-Namen', 'App names'));
  unique(apps.map(app => pathKey(app.path)), L('App-Pfade', 'App paths'));
  unique(apps.flatMap(app => app.al ? [app.al.appId.toLowerCase()] : []), 'App-GUIDs');
  if (apps.length > 1) {
    for (const app of apps) {
      if (!app.path) fail('input', L('Multi-App: jede App braucht einen eigenen Ordner.', 'Multi-app: every app needs its own folder.'));
      if (apps.some(other => other !== app && pathKey(app.path).startsWith(`${pathKey(other.path)}/`))) fail('input', L('App-Ordner dürfen nicht verschachtelt sein.', 'App folders must not be nested.'));
    }
  }
  acyclic(apps, 'Apps');

  const modules: ModuleSpec[] = list(data.modules, 'modules', 50, entry => {
    const module = object(entry, L('Modul', 'Module'));
    fields(module, ['id', 'name', 'app', 'layout', 'objectTypes', 'folders', 'dependsOn', 'responsibility'], L('Modul', 'Module'));
    const moduleName = string(module.name, L('Modulname', 'Module name'));
    validatePathSegment(moduleName);
    if (moduleName.length > 64) fail('input', L('Modulname höchstens 64 Zeichen.', 'Module name at most 64 characters.'));
    const moduleLayout = choice(module.layout, MODULE_LAYOUTS, L('Modul-Layout', 'Module layout'), 'flat');
    const types = distinct(list(module.objectTypes, 'objectTypes', 30, objectType));
    const folders = distinct(list(module.folders, 'folders', 50, folderPath));
    if (moduleLayout !== 'by-object-type' && types.length) fail('input', L(`Modul ${moduleName}: objectTypes nur mit Layout by-object-type.`, `Module ${moduleName}: objectTypes only with layout by-object-type.`));
    if (moduleLayout !== 'custom' && folders.length) fail('input', L(`Modul ${moduleName}: folders nur mit Layout custom.`, `Module ${moduleName}: folders only with layout custom.`));
    const app = module.app === undefined ? apps[0].id : id(module.app, L('Modul-App', 'Module app'));
    if (!apps.some(candidate => candidate.id === app)) fail('input', L(`Modul ${moduleName}: unbekannte App ${app}.`, `Module ${moduleName}: unknown app ${app}.`));
    return { id: module.id === undefined ? slug(moduleName) : id(module.id, L('Modul-ID', 'Module ID')), name: moduleName, app, layout: moduleLayout,
      objectTypes: types, folders, dependsOn: distinct(list(module.dependsOn, 'dependsOn', 50, v => id(v, L('Modul-Abhängigkeit', 'Module dependency')))),
      ...(module.responsibility !== undefined && module.responsibility !== '' ? { responsibility: text(module.responsibility, 'responsibility', 1000) } : {}) };
  });
  unique(modules.map(module => module.id), L('Modul-IDs', 'Module IDs'));
  unique(modules.map(module => `${module.app}/${pathKey(module.name)}`), L('Modulnamen je App', 'Module names per app'));
  acyclic(modules, L('Module', 'Modules'));
  const types = distinct(list(data.objectTypes, 'objectTypes', 30, objectType));
  if (types.length && (layout === 'flat' || layout === 'modular')) fail('input', L(`Globale objectTypes nur mit Layout by-object-type oder hybrid.`, `Global objectTypes only with layout by-object-type or hybrid.`));
  if (modules.length && (layout === 'flat' || layout === 'by-object-type')) fail('input', L('Module nur mit Layout modular oder hybrid.', 'Modules only with layout modular or hybrid.'));

  let interactive = true;
  if (data.controlAddIn !== undefined) {
    const addIn = object(data.controlAddIn, 'controlAddIn');
    fields(addIn, ['interactive'], 'controlAddIn');
    interactive = boolean(addIn.interactive, 'interactive');
  }
  const affix = data.affix === undefined ? '' : text(data.affix, 'affix', 10);
  if (affix && !/^[A-Za-z][A-Za-z0-9]{2,9}$/.test(affix)) fail('input', L('affix: 3–10 Buchstaben/Ziffern, Beginn mit Buchstabe.', 'affix: 3–10 letters/digits, starting with a letter.'));
  const statements = (value: unknown, label: string) => distinct(list(value, label, 50, v => text(v, label, 500).replace(/\s+/g, ' ').trim())).filter(Boolean);
  return {
    schemaVersion: SPEC_VERSION, name, description: text(data.description ?? '', 'description').replace(/\r\n?/g, '\n'), layout,
    objectTypes: types, modules, apps, features: FEATURES.filter(feature => features.includes(feature)),
    recommended: FEATURES.filter(feature => recommended.includes(feature)),
    folders: distinct(list(data.folders, 'folders', 200, folderPath)), controlAddIn: { interactive },
    unknowns: list(data.unknowns, 'unknowns', 100, v => text(v, 'unknowns', 500)),
    goal: text(data.goal ?? '', 'goal', 2000).replace(/\r\n?/g, '\n'),
    processes: statements(data.processes, 'processes'), interfaces: statements(data.interfaces, 'interfaces'),
    decisions: statements(data.decisions, 'decisions'), standards: statements(data.standards, 'standards'),
    distribution: choice(data.distribution, DISTRIBUTIONS, 'distribution', 'open'), affix,
    testLibraries: data.testLibraries === undefined ? true : boolean(data.testLibraries, 'testLibraries'),
    ...(data.language === undefined ? {} : { language: choice(data.language, ['de', 'en'] as const, 'language', 'de') })
  };
}

export function parseSpec(source: string, uuid?: () => string): ArchitectureSpec {
  if (Buffer.byteLength(source) > MAX_SPEC_BYTES) fail('input', L('Spezifikation überschreitet 256 KiB.', 'The specification exceeds 256 KiB.'));
  return validateSpec(parseJsonData(source.replace(/^﻿/, ''), L('Spezifikation', 'Specification')), uuid);
}

/** Stable serialization; normalized specs round-trip byte-identically. */
export function serializeSpec(spec: ArchitectureSpec): string {
  return JSON.stringify(spec, null, 2) + '\n';
}
