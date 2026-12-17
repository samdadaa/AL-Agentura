import * as vscode from 'vscode';
import { DocumentUpdate } from '../core/context/update';
import { validateRelativePath } from '../core/templateValidation';
import { statIfPresent } from '../workspace/newProject';
import { readProjectText } from '../workspace/readText';
import { L } from '../core/locale';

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
  if (root.scheme !== 'file') return { written: [], skipped: confirmed.map(item => ({ path: item.path, reason: L('Schreiben nur in lokalen Ordnern.', 'Writing only in local folders.') })) };
  const written: string[] = [], lines: string[] = [], skipped: { path: string; reason: string }[] = [];
  const names = { replace: L('aktualisiert', 'updated'), create: L('angelegt', 'created'), append: L('Abschnitt ergänzt', 'Section added') } as Record<string, string>;
  for (const item of confirmed) {
    if (!(item.action in names) || item.after === undefined) { skipped.push({ path: item.path, reason: L('Nicht automatisch anwendbar.', 'Cannot be applied automatically.') }); continue; }
    try {
      const target = await safeTarget(root, item.path);
      if (!target) { skipped.push({ path: item.path, reason: L('Ziel oder Elternordner ist ein Link oder kein passender Eintrag.', 'The target or a parent folder is a link or not a matching entry.') }); continue; }
      const current = await readProjectText(root, item.path);
      const unchanged = item.before === undefined ? !await statIfPresent(target) : current === item.before;
      if (!unchanged) { skipped.push({ path: item.path, reason: L('Seit der Vorschau geändert.', 'Changed since the preview.') }); continue; }
      await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(item.after));
      written.push(item.path);
      lines.push(`- ${names[item.action]}: \`${item.path}\``);
    } catch { skipped.push({ path: item.path, reason: L('Schreiben fehlgeschlagen.', 'Writing failed.') }); }
  }
  if (lines.length) {
    try {
      const target = await safeTarget(root, UPDATE_LOG);
      const before = await readProjectText(root, UPDATE_LOG);
      if (target && (before !== undefined || !await statIfPresent(target))) {
        await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(L(`${before ?? '# Aktualisierungen durch AL Agentura\n'}\n## ${date}\n${lines.join('\n')}\n`, `${before ?? '# Updates by AL Agentura\n'}\n## ${date}\n${lines.join('\n')}\n`)));
      } else skipped.push({ path: UPDATE_LOG, reason: L('Protokoll nicht schreibbar.', 'Log cannot be written.') });
    } catch { skipped.push({ path: UPDATE_LOG, reason: L('Protokoll nicht schreibbar.', 'Log cannot be written.') }); }
  }
  return { written, skipped };
}
