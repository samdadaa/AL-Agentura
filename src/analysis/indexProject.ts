import * as vscode from 'vscode';
import { ArchitectureSpec, parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { moduleFolder } from '../core/architecture/planner';
import { objectTypesFromManifest } from '../core/alStructure';
import { buildProjectIndex, ProjectIndex } from '../core/intelligence/index';
import { duplicateIds } from '../core/tickets/numbering';
import { parseTicketFile } from '../core/tickets/parser';
import { readProjectText } from '../workspace/readText';
import { chosenTicketFile, isTicketFileName } from '../workspace/ticketProject';
import { detectModuleCandidates } from '../core/moduleDocumentation';
import { ProjectContext } from '../core/projectModels';
import { BundledTemplates } from '../templates/bundled';
import { parseAppJson } from './appJson';
import { inspectProject } from './inspectProject';
import { L } from '../core/locale';

export interface IndexLimits { readonly maxEntries?: number; readonly maxFileBytes?: number; readonly maxTotalBytes?: number; }
export interface IndexedProject {
  readonly index: ProjectIndex;
  readonly context: ProjectContext;
  readonly spec?: ArchitectureSpec;
}

/** Read-only. Only AL sources, app.json and the spec are opened; symlinks are never followed. */
export async function indexProject(root: vscode.Uri, bundle: BundledTemplates, token?: vscode.CancellationToken, limits: IndexLimits = {}): Promise<IndexedProject> {
  const manifest = bundle.manifests.find(item => item.id === 'al-standard');
  if (!manifest) throw new Error(L('Standardmanifest fehlt.', 'Default manifest is missing.'));
  const context = await inspectProject(root, { objectTypes: objectTypesFromManifest(manifest), ...(token ? { token } : {}), ...(limits.maxEntries ? { maxEntries: limits.maxEntries } : {}) });
  const maxFile = limits.maxFileBytes ?? 1024 * 1024, maxTotal = limits.maxTotalBytes ?? 20 * 1024 * 1024;
  const files = context.existingEntries.filter(entry => entry.kind === 'file').map(entry => entry.relativePath);
  const issues: { path: string; message: string }[] = context.issues.map(issue => ({ path: issue.relativePath, message: issue.message }));
  let total = 0, complete = context.scanComplete;
  async function read(path: string): Promise<string | undefined> {
    if (token?.isCancellationRequested) throw new vscode.CancellationError();
    try {
      const uri = vscode.Uri.joinPath(root, ...path.split('/'));
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.type !== vscode.FileType.File || stat.size > maxFile || total + stat.size > maxTotal) {
        complete = false; issues.push({ path, message: L('Nicht gelesen: Größenlimit oder kein regulärer Dateieintrag.', 'Not read: size limit or not a regular file.') }); return undefined;
      }
      total += stat.size;
      return new TextDecoder('utf-8', { fatal: true }).decode(await vscode.workspace.fs.readFile(uri));
    } catch { complete = false; issues.push({ path, message: L('Nicht als UTF-8 lesbar.', 'Not readable as UTF-8.') }); return undefined; }
  }
  const alSources: { path: string; text: string }[] = [];
  for (const path of context.alFiles) {
    const text = await read(path);
    if (text !== undefined) alSources.push({ path, text });
  }
  const apps: { path: string; source?: string; metadata?: ReturnType<typeof parseAppJson> }[] = [];
  for (const path of files.filter(file => file === 'app.json' || file.endsWith('/app.json'))) {
    const text = await read(path);
    let metadata;
    try { metadata = text === undefined ? undefined : parseAppJson(text); }
    catch { issues.push({ path, message: L('app.json ist ungültig.', 'app.json is invalid.') }); }
    apps.push({ path: path.slice(0, -'app.json'.length).replace(/\/$/, ''), ...(metadata ? { metadata } : {}) });
  }
  let spec: ArchitectureSpec | undefined;
  if (files.includes(SPEC_FILE)) {
    const text = await read(SPEC_FILE);
    if (text !== undefined) {
      try { spec = parseSpec(text); }
      catch (error: unknown) { issues.push({ path: SPEC_FILE, message: L(`Spezifikation nicht verwendbar: ${(error as Error).message}`, `Specification not usable: ${(error as Error).message}`) }); }
    }
  }
  // Two branches can each create the same ticket number; after the merge somebody has to decide.
  const ticketFiles = new Set(files.filter(path => isTicketFileName(path.slice(path.lastIndexOf('/') + 1))));
  const chosen = chosenTicketFile(root);
  if (chosen) ticketFiles.add(chosen);
  for (const ticketFile of ticketFiles)
    for (const item of duplicateIds(parseTicketFile(await readProjectText(root, ticketFile, 4 * 1024 * 1024) ?? '')))
      issues.push({ path: ticketFile, message: L(`Ticketnummer ${item.id} ist mehrfach vergeben (Zeilen ${item.lines.map(line => line + 1).join(', ')}).`, `Ticket number ${item.id} is used more than once (lines ${item.lines.map(line => line + 1).join(', ')}).`) });
  const modules = spec ? spec.modules.map(module => ({ name: module.name, path: moduleFolder(spec!, module) }))
    : detectModuleCandidates(context).map(module => ({ name: module.name, path: module.relativePath }));
  if (spec) for (const app of spec.apps) if (!apps.some(item => item.path === app.path)) apps.push({ path: app.path, source: SPEC_FILE });
  // With the apps in subfolders (app plus test app) a missing app.json at the project root is normal.
  const rootNote = L('AL-Dateien erkannt, aber keine app.json im gewählten Root gefunden.', 'AL files found, but no app.json in the chosen root.');
  const relevant = apps.some(app => app.path !== '') ? issues.filter(issue => issue.message !== rootNote) : issues;
  return { index: buildProjectIndex({ files, alSources, apps, modules, complete, issues: relevant }), context, ...(spec ? { spec } : {}) };
}
