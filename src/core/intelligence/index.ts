import { ALAppMetadata } from '../projectModels';
import { AlObject, parseAl } from './alParser';
import { L } from '../locale';

export interface IndexSource { readonly path: string; readonly text: string; }
export interface IndexInput {
  readonly files: readonly string[];
  readonly alSources: readonly IndexSource[];
  readonly apps: readonly { readonly path: string; readonly metadata?: ALAppMetadata; readonly source?: string }[];
  /** Module roots from a spec or from structural detection. */
  readonly modules: readonly { readonly name: string; readonly path: string }[];
  readonly complete: boolean;
  readonly issues?: readonly { readonly path: string; readonly message: string }[];
}
export interface IndexedObject extends AlObject { readonly file: string; readonly app: string; readonly method: 'al-header'; }
export interface ProjectIndex {
  readonly apps: readonly { readonly path: string; readonly source: string; readonly metadata?: ALAppMetadata }[];
  readonly objects: readonly IndexedObject[];
  readonly addIns: readonly { readonly name: string; readonly file: string; readonly line: number; readonly resources: readonly { readonly path: string; readonly exists: boolean }[] }[];
  readonly modules: readonly { readonly name: string; readonly path: string; readonly files: readonly string[] }[];
  readonly tests: readonly string[];
  readonly harness: readonly string[];
  readonly documentation: readonly string[];
  readonly issues: readonly { readonly path: string; readonly message: string }[];
  readonly complete: boolean;
}

/** Longest app folder containing the file; '' is the project root. */
function owner(file: string, apps: readonly { path: string }[]): string {
  return apps.map(app => app.path).filter(path => path && file.startsWith(`${path}/`)).sort((a, b) => b.length - a.length)[0] ?? '';
}

export function buildProjectIndex(input: IndexInput): ProjectIndex {
  const objects: IndexedObject[] = [], issues = [...(input.issues ?? [])];
  const addIns: ProjectIndex['addIns'][number][] = [];
  const files = new Set(input.files);
  const testApps = new Set<string>();
  for (const source of [...input.alSources].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const parsed = parseAl(source.text), app = owner(source.path, input.apps);
    parsed.uncertainties.forEach(message => issues.push({ path: source.path, message }));
    for (const object of parsed.objects) objects.push({ ...object, file: source.path, app, method: 'al-header' });
    for (const addIn of parsed.addIns) {
      addIns.push({ name: addIn.name, file: source.path, line: addIn.line,
        resources: addIn.resources.map(path => ({ path, exists: files.has(app ? `${app}/${path}` : path) })) });
    }
    if (/^[ \t]*Subtype\s*=\s*(Test|TestRunner)\s*;/im.test(source.text)) testApps.add(source.path);
  }
  const seen = new Map<string, string>();
  const names = new Map<string, string>();
  for (const object of objects) {
    const nameKey = `${object.app}|${object.type}|${object.name.toLowerCase()}`;
    if (names.has(nameKey)) issues.push({ path: object.file, message: L(`Doppelter Name für ${object.type} „${object.name}“ (auch ${names.get(nameKey)}).`, `Duplicate name for ${object.type} "${object.name}" (also ${names.get(nameKey)}).`) });
    names.set(nameKey, object.file);
    if (object.id === undefined) continue;
    const key = `${object.app}|${object.type}|${object.id}`;
    if (seen.has(key)) issues.push({ path: object.file, message: L(`Doppelte ID ${object.id} für ${object.type} (auch ${seen.get(key)}).`, `Duplicate ID ${object.id} for ${object.type} (also ${seen.get(key)}).`) });
    seen.set(key, object.file);
  }
  return {
    apps: input.apps.map(app => ({ path: app.path, source: app.source ?? (app.path ? `${app.path}/app.json` : 'app.json'), ...(app.metadata ? { metadata: app.metadata } : {}) })),
    objects, addIns,
    modules: input.modules.map(module => ({ ...module, files: input.files.filter(file => file.startsWith(`${module.path}/`) && !file.endsWith('/.gitkeep')) })),
    tests: input.files.filter(file => testApps.has(file) || /(^|\/)tests?\//i.test(file) && !file.endsWith('/.gitkeep')),
    harness: input.files.filter(file => file.startsWith('harness/') && !file.startsWith('harness/evidence/')),
    documentation: input.files.filter(file => /\.md$/i.test(file)),
    issues, complete: input.complete
  };
}
