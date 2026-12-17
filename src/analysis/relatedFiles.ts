import * as vscode from 'vscode';
import { IndexedObject } from '../core/intelligence/index';
import { RelatedFile } from '../core/context/relevance';

const MAX_OBJECTS = 8, MAX_FILES = 20, TIME_LIMIT = 4000;

/**
 * Who uses the entry objects, asked from the AL language server that is already running. It covers
 * callers, variables of the type and event subscribers. Without an active AL extension, or when the
 * server is not ready in time, the package simply goes without.
 */
export async function relatedFiles(root: vscode.Uri, objects: readonly IndexedObject[]): Promise<readonly RelatedFile[]> {
  if (!vscode.extensions.getExtension('ms-dynamics-smb.al')?.isActive) return [];
  const prefix = `${root.path.replace(/\/$/, '')}/`;
  const found = new Map<string, Set<string>>();
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>(resolve => { timer = setTimeout(resolve, TIME_LIMIT); });
  const query = async () => {
    for (const object of objects.slice(0, MAX_OBJECTS)) {
      if (Date.now() - started >= TIME_LIMIT) return;
      try {
        const uri = vscode.Uri.joinPath(root, ...object.file.split('/'));
        const line = (await vscode.workspace.openTextDocument(uri)).lineAt(object.line - 1).text;
        const column = line.indexOf(object.name);
        if (column < 0) continue;
        const places = await vscode.commands.executeCommand<vscode.Location[]>('vscode.executeReferenceProvider', uri, new vscode.Position(object.line - 1, column + 1));
        for (const place of places ?? []) {
          if (place.uri.scheme !== root.scheme || !place.uri.path.startsWith(prefix)) continue;
          const file = place.uri.path.slice(prefix.length);
          if (file === object.file) continue;
          found.set(file, (found.get(file) ?? new Set()).add(object.name));
        }
      } catch { /* one unreadable file or failing provider must not stop the hand-over */ }
    }
  };
  await Promise.race([query(), limit]);
  clearTimeout(timer);
  return [...found].map(([file, uses]) => ({ file, uses: [...uses].sort() }))
    .sort((a, b) => b.uses.length - a.uses.length || (a.file < b.file ? -1 : 1)).slice(0, MAX_FILES);
}
