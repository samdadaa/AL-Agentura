import * as vscode from 'vscode';
import { parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { readProjectText } from '../workspace/readText';

/** Files that only a project root has in common for all its apps. */
const SHARED = [SPEC_FILE, 'harness/harness.config.json', 'docs/engineering/AL_STANDARD.md', 'docs/CONVENTIONS.md'];
const MAX_UP = 4;

export interface ProjectScope {
  /** Folder that the shared rules, documents and the harness are relative to. */
  readonly projectRoot: vscode.Uri;
  /** The opened or picked folder, relative to the project root ('' when they are the same). */
  readonly chosen: string;
  /** The ticket file, relative to the project root. */
  readonly ticketFile: string;
  /** AGENTS.md above the project root that still applies, with its path as seen from there. */
  readonly inherited: readonly { readonly path: string; readonly uri: vscode.Uri }[];
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try { await vscode.workspace.fs.stat(uri); return true; } catch { return false; }
}

/**
 * Looks above the chosen folder only as far as something declares that it belongs together: the Git
 * repository around it, an opened workspace folder, or an al-agentura.json that lists the folder as an app.
 * Siblings are never read.
 */
export async function findProjectScope(root: vscode.Uri, file: string): Promise<ProjectScope> {
  const base = root.path.replace(/\/$/, '').split('/');
  const above = (steps: number) => root.with({ path: base.slice(0, base.length - steps).join('/') || '/' });
  const open = new Set((vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri.toString().replace(/\/$/, '')));
  const levels = Math.min(MAX_UP, base.length - 2);
  let repository = -1;
  for (let steps = 0; steps <= levels && repository < 0; steps++) if (await exists(vscode.Uri.joinPath(above(steps), '.git'))) repository = steps;
  let project = 0, closed = false;
  const reachable: number[] = [];
  for (let steps = 1; steps <= levels; steps++) {
    const folder = above(steps), relative = base.slice(base.length - steps).join('/');
    let apps: readonly { readonly path: string }[] | undefined;
    const spec = await readProjectText(folder, SPEC_FILE);
    try { apps = spec === undefined ? undefined : parseSpec(spec).apps; } catch { apps = []; }
    const declares = !!apps?.some(app => app.path === relative || relative.startsWith(`${app.path}/`) || app.path.startsWith(`${relative}/`));
    const allowed = declares || steps <= repository || open.has(folder.toString().replace(/\/$/, ''));
    if (!allowed) continue;
    reachable.push(steps);
    // A specification that does not list the folder describes something else.
    if (apps && !declares) closed = true;
    if (closed) continue;
    if (declares) { project = steps; closed = true; continue; }
    for (const path of SHARED) if (await exists(vscode.Uri.joinPath(folder, ...path.split('/')))) { project = steps; break; }
  }
  const chosen = project ? base.slice(base.length - project).join('/') : '';
  const inherited: { path: string; uri: vscode.Uri }[] = [];
  for (const steps of reachable.filter(value => value > project).reverse()) {
    const uri = vscode.Uri.joinPath(above(steps), 'AGENTS.md');
    if (await exists(uri)) inherited.push({ path: `${'../'.repeat(steps - project)}AGENTS.md`, uri });
  }
  return { projectRoot: project ? above(project) : root, chosen, ticketFile: chosen ? `${chosen}/${file}` : file, inherited };
}
