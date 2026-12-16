import * as vscode from 'vscode';
import { parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { NumberingMode } from '../core/tickets/model';
import { ProjectFacts } from '../core/tickets/templates';
import { validateRelativePath } from '../core/templateValidation';
import { readProjectText } from './readText';

export const DEFAULT_TICKET_FILE = 'TODO.md';
const FILE_KEY = 'alAgentura.tickets.file:', MODE_KEY = 'alAgentura.tickets.numbering:';

/** A ticket file is a Markdown file inside the project; anything else falls back to TODO.md. */
export function safeTicketPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/\.md$/i.test(value)) return undefined;
  try { validateRelativePath(value); } catch { return undefined; }
  return value.split('/')[0].toLowerCase() === '.git' ? undefined : value;
}
const setting = <T>(root: vscode.Uri, key: string) => vscode.workspace.getConfiguration('alAgentura', root).get<T>(`tickets.${key}`);

export const rememberTicketFile = (root: vscode.Uri, state: vscode.Memento, file: string) => state.update(FILE_KEY + root.toString(), file);

export function numberingMode(root: vscode.Uri, state: vscode.Memento): NumberingMode {
  const value = state.get<string>(MODE_KEY + root.toString()) ?? setting<string>(root, 'numbering');
  return value === 'external' ? 'external' : 'local';
}
export const rememberMode = (root: vscode.Uri, state: vscode.Memento, mode: NumberingMode) => state.update(MODE_KEY + root.toString(), mode);
export const prefixSetting = (root: vscode.Uri) => setting<string>(root, 'prefix')?.trim() || undefined;

export const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
export const isTicketFileName = (name: string) => /^todo[^/]*\.md$/i.test(name);
const SKIPPED_FOLDERS = /^(\..*|node_modules|out|dist|bin|obj)$/i;
const MAX_DEPTH = 8, MAX_FOLDERS = 4000;

export interface TicketLocations {
  /** Every TODO*.md below the opened folder, nearest first. */
  readonly files: readonly string[];
  /** Folders with an app.json: projects that may get their first ticket file. */
  readonly apps: readonly string[];
}

/** A monorepo keeps one list per project; dependencies, build output and links are not searched. */
export async function findTicketLocations(root: vscode.Uri): Promise<TicketLocations> {
  const files: string[] = [], apps: string[] = [], queue = [''];
  for (let index = 0; index < queue.length && index < MAX_FOLDERS; index++) {
    const folder = queue[index];
    let entries: [string, vscode.FileType][];
    try { entries = await vscode.workspace.fs.readDirectory(folder ? vscode.Uri.joinPath(root, ...folder.split('/')) : root); }
    catch { continue; /* an unreadable folder is left out */ }
    for (const [name, type] of entries.sort((a, b) => a[0].localeCompare(b[0]))) {
      const path = folder ? `${folder}/${name}` : name;
      // Exact types only: a symbolic link carries an extra bit and is not followed.
      if (type === vscode.FileType.Directory) { if (!SKIPPED_FOLDERS.test(name) && path.split('/').length <= MAX_DEPTH) queue.push(path); }
      else if (type === vscode.FileType.File && isTicketFileName(name) && safeTicketPath(path)) files.push(path);
      else if (type === vscode.FileType.File && name === 'app.json') apps.push(folder);
    }
  }
  const rank = (path: string) => `${String(path.split('/').length).padStart(2, '0')}/${folderOf(path)}/${/(^|\/)todo\.md$/i.test(path) ? 0 : 1}/${path}`;
  return { files: files.sort((a, b) => rank(a).localeCompare(rank(b))), apps };
}

/** The chosen or configured file, without searching. */
export const chosenTicketFile = (root: vscode.Uri, state?: vscode.Memento) =>
  safeTicketPath(state?.get(FILE_KEY + root.toString())) ?? safeTicketPath(setting(root, 'file'));
export const defaultTicketFile = (files: readonly string[]) => files.includes(DEFAULT_TICKET_FILE) ? DEFAULT_TICKET_FILE : files[0] ?? DEFAULT_TICKET_FILE;

export async function activeTicketFile(root: vscode.Uri, state?: vscode.Memento): Promise<string> {
  return chosenTicketFile(root, state) ?? defaultTicketFile((await findTicketLocations(root)).files);
}

/** What the project itself says about prefix and test lists; the project folder first, unknown stays false. */
export async function ticketProjectFacts(root: vscode.Uri, folder = ''): Promise<ProjectFacts & { readonly affix?: string }> {
  const source = await readProjectText(root, SPEC_FILE);
  let spec;
  try { spec = source === undefined ? undefined : parseSpec(source); } catch { /* a broken spec is reported elsewhere */ }
  let al = source !== undefined;
  const inFolder = folder ? [`${folder}/app.json`, `${folder}/app/app.json`] : [];
  for (const path of [...inFolder, 'app.json', 'app/app.json']) al ||= await readProjectText(root, path, 1024 * 1024) !== undefined;
  return {
    al, testApp: spec?.features.includes('test-app') ?? false, controlAddIn: spec?.features.includes('controladdin') ?? false,
    harness: await readProjectText(root, 'harness/run.mjs', 1024 * 1024) !== undefined, ...(spec?.affix ? { affix: spec.affix } : {})
  };
}
