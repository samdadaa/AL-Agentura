import { generateALAppJson } from '../alConfiguration';
import { fail, pathKey, validateRelativePath } from '../templateValidation';
import { AppSpec, ArchitectureSpec, ModuleSpec } from './spec';
import { L } from '../locale';

export interface PlannedFile { readonly path: string; readonly content: string; }
export interface ArchitectureLayout {
  /** Folders the user wants to exist even without content; empty leaves get .gitkeep. */
  readonly directories: readonly string[];
  readonly files: readonly PlannedFile[];
}
export interface PlanEntry { readonly path: string; readonly kind: 'file' | 'directory'; readonly content?: string; }

export const joinPath = (...parts: string[]) => parts.filter(Boolean).join('/');

export function moduleFolder(spec: ArchitectureSpec, module: ModuleSpec): string {
  return joinPath(spec.apps.find(app => app.id === module.app)!.path, 'src', module.name);
}

export function mainApp(spec: ArchitectureSpec): AppSpec {
  return spec.apps.find(app => app.role === 'app') ?? spec.apps[0];
}

/** Folders derived only from the spec: no object-type folders nobody selected. */
export function specDirectories(spec: ArchitectureSpec): readonly string[] {
  const directories: string[] = [];
  for (const app of spec.apps) {
    const source = joinPath(app.path, 'src');
    directories.push(source);
    if (app === mainApp(spec)) directories.push(...spec.objectTypes.map(type => joinPath(source, type)));
  }
  for (const module of spec.modules) {
    const root = moduleFolder(spec, module);
    directories.push(root, ...module.objectTypes.map(type => joinPath(root, type)), ...module.folders.map(folder => joinPath(root, folder)));
  }
  directories.push(...spec.folders);
  return directories;
}

export function appJsonFiles(spec: ArchitectureSpec): readonly PlannedFile[] {
  return spec.apps.flatMap(app => {
    if (!app.al) return [];
    const data = JSON.parse(generateALAppJson(app.al, () => app.al!.appId)) as { dependencies: unknown[] };
    data.dependencies = app.dependsOn.map(key => {
      const other = spec.apps.find(candidate => candidate.id === key)!;
      // A dependency without known identity cannot be written; it stays an open point.
      return other.al ? { id: other.al.appId, name: other.al.appName, publisher: other.al.publisher, version: other.al.version } : undefined;
    }).filter(Boolean);
    // Microsoft test libraries (IDs from microsoft/BCApps); only with a known target version.
    if (app.role === 'test' && spec.testLibraries && app.al.application) {
      const version = app.al.application;
      data.dependencies.push({ id: 'dd0be2ea-f733-4d65-bb34-a28f4624fb14', name: 'Library Assert', publisher: 'Microsoft', version },
        { id: 'e7320ebb-08b3-4406-b1ec-b4927d3e280b', name: 'Any', publisher: 'Microsoft', version });
    }
    return [{ path: joinPath(app.path, 'app.json'), content: JSON.stringify(data, null, 2) + '\n' }];
  });
}

/** Deterministic: parents first (directories), then files; rejects any collision. */
export function orderEntries(layout: ArchitectureLayout): readonly PlanEntry[] {
  const directories = new Map<string, string>();
  const files = new Map<string, PlannedFile>();
  const addDirectory = (path: string) => {
    validateRelativePath(path);
    const parts = path.split('/');
    for (let index = 1; index <= parts.length; index++) {
      const value = parts.slice(0, index).join('/');
      const existing = directories.get(pathKey(value));
      if (existing === undefined) directories.set(pathKey(value), value);
      else if (existing !== value) fail('path', L(`Pfade unterscheiden sich nur in der Schreibweise: ${existing} / ${value}.`, `Paths differ only in spelling: ${existing} / ${value}.`));
    }
  };
  layout.directories.forEach(addDirectory);
  for (const file of layout.files) {
    validateRelativePath(file.path);
    if (files.has(pathKey(file.path))) fail('duplicate', L(`Doppelte Zieldatei: ${file.path}.`, `Duplicate target file: ${file.path}.`));
    files.set(pathKey(file.path), file);
    const parent = file.path.split('/').slice(0, -1).join('/');
    if (parent) addDirectory(parent);
  }
  for (const key of files.keys()) if (directories.has(key)) fail('path', L(`Datei und Ordner mit gleichem Pfad: ${files.get(key)!.path}.`, `File and folder with the same path: ${files.get(key)!.path}.`));
  const all = [...directories.values()];
  for (const directory of layout.directories) {
    const prefix = `${pathKey(directory)}/`;
    if (all.some(other => pathKey(other).startsWith(prefix)) || [...files.keys()].some(key => key.startsWith(prefix))) continue;
    const keep = `${directory}/.gitkeep`;
    files.set(pathKey(keep), { path: keep, content: '' });
  }
  const order = (a: string, b: string) => a.split('/').length - b.split('/').length || (a < b ? -1 : a > b ? 1 : 0);
  return [...all.sort(order).map(path => ({ path, kind: 'directory' as const })),
    ...[...files.values()].sort((a, b) => order(a.path, b.path)).map(file => ({ path: file.path, kind: 'file' as const, content: file.content }))];
}
