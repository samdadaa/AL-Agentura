import * as vscode from 'vscode';
import { DocumentUpdate } from '../core/context/update';
import { validateRelativePath } from '../core/templateValidation';
import { statIfPresent } from '../workspace/newProject';
import { readProjectText } from '../workspace/readText';

export const UPDATE_LOG = 'docs/al-agentura/UPDATES.md';
export interface UpdateResult { readonly written: readonly string[]; readonly skipped: readonly { path: string; reason: string }[]; }

/** Every parent must be a real directory inside the root; missing ones are created. */
async function safeTarget(root: vscode.Uri, path: string): Promise<vscode.Uri | undefined> {
  validateRelativePath(path);
  const parts = path.split('/');
  for (let index = 1; index < parts.length; index++) {
    const folder = vscode.Uri.joinPath(root, ...parts.slice(0, index));
    const stat = await statIfPresent(folder);
    if (!stat) await vscode.workspace.fs.createDirectory(folder);
    else if (stat.type !== vscode.FileType.Directory) return undefined;
  }
  const target = vscode.Uri.joinPath(root, ...parts);
  const stat = await statIfPresent(target);
  return stat && stat.type !== vscode.FileType.File ? undefined : target;
}

/** Writes only confirmed updates whose target still has the previewed content, and records them. */
export async function applyDocumentUpdates(root: vscode.Uri, confirmed: readonly DocumentUpdate[], date: string): Promise<UpdateResult> {
  if (root.scheme !== 'file') return { written: [], skipped: confirmed.map(item => ({ path: item.path, reason: 'Schreiben nur in lokalen Ordnern.' })) };
  const written: string[] = [], lines: string[] = [], skipped: { path: string; reason: string }[] = [];
  const names = { replace: 'aktualisiert', create: 'angelegt', append: 'Abschnitt ergänzt' } as Record<string, string>;
  for (const item of confirmed) {
    if (!(item.action in names) || item.after === undefined) { skipped.push({ path: item.path, reason: 'Nicht automatisch anwendbar.' }); continue; }
    try {
      const target = await safeTarget(root, item.path);
      if (!target) { skipped.push({ path: item.path, reason: 'Ziel oder Elternordner ist ein Link oder kein passender Eintrag.' }); continue; }
      const current = await readProjectText(root, item.path);
      const unchanged = item.before === undefined ? !await statIfPresent(target) : current === item.before;
      if (!unchanged) { skipped.push({ path: item.path, reason: 'Seit der Vorschau geändert.' }); continue; }
      await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(item.after));
      written.push(item.path);
      lines.push(`- ${names[item.action]}: \`${item.path}\``);
    } catch { skipped.push({ path: item.path, reason: 'Schreiben fehlgeschlagen.' }); }
  }
  if (lines.length) {
    try {
      const target = await safeTarget(root, UPDATE_LOG);
      const before = await readProjectText(root, UPDATE_LOG);
      if (target && (before !== undefined || !await statIfPresent(target))) {
        await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(`${before ?? '# Aktualisierungen durch AL Agentura\n'}\n## ${date}\n${lines.join('\n')}\n`));
      } else skipped.push({ path: UPDATE_LOG, reason: 'Protokoll nicht schreibbar.' });
    } catch { skipped.push({ path: UPDATE_LOG, reason: 'Protokoll nicht schreibbar.' }); }
  }
  return { written, skipped };
}
