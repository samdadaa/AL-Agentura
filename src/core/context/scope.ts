/** Which parts of a project belong to the chosen AL app. Pure. */
import { ProjectIndex } from '../intelligence/index';

const inside = (file: string, folder: string) => file === folder || file.startsWith(`${folder}/`);
const deepest = (path: string, folders: readonly string[]) => folders.filter(folder => folder && inside(path, folder)).sort((a, b) => b.length - a.length)[0];

/** The app folder that holds the ticket file, else the one holding the opened folder. */
export function appFolderOf(apps: ProjectIndex['apps'], ticketFile: string, chosen: string): string {
  const folders = apps.map(app => app.path);
  return deepest(ticketFile.slice(0, Math.max(0, ticketFile.lastIndexOf('/'))), folders) ?? deepest(chosen, folders) ?? '';
}

/** The app, what it depends on inside the project, and the apps that depend on it directly (its tests). */
export function relatedApps(apps: ProjectIndex['apps'], folder: string): readonly string[] {
  const own = apps.find(app => app.path === folder);
  if (!own) return [];
  const ids = (app: ProjectIndex['apps'][number]) => (app.metadata?.dependencies ?? []).map(item => item.id?.toLowerCase()).filter(Boolean) as string[];
  const found = new Set([own]);
  for (const app of found) for (const id of ids(app)) {
    const used = apps.find(other => other.metadata?.id?.toLowerCase() === id);
    if (used) found.add(used);
  }
  const id = own.metadata?.id?.toLowerCase();
  for (const app of apps) if (id && ids(app).includes(id)) found.add(app);
  return [...found].map(app => app.path);
}

/** Leaves out other apps of the same repository. Without a chosen app nothing is narrowed. */
export function scopeIndex(index: ProjectIndex, folder: string): ProjectIndex {
  const keep = folder ? relatedApps(index.apps, folder) : [];
  if (!keep.length || keep.length === index.apps.length) return index;
  const others = index.apps.map(app => app.path).filter(path => !keep.includes(path) && path);
  const mine = (file: string) => !others.some(other => inside(file, other) && !keep.some(path => inside(file, path) && path.length > other.length));
  return {
    ...index, apps: index.apps.filter(app => keep.includes(app.path)), objects: index.objects.filter(object => mine(object.file)),
    addIns: index.addIns.filter(addIn => mine(addIn.file)),
    modules: index.modules.map(module => ({ ...module, files: module.files.filter(mine) })).filter(module => module.files.length || mine(module.path)),
    tests: index.tests.filter(mine), harness: index.harness.filter(mine), documentation: index.documentation.filter(mine),
    issues: index.issues.filter(issue => !issue.path || mine(issue.path))
  };
}
