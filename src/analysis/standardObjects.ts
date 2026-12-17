import * as vscode from 'vscode';
import { ConfirmedObject, headerMatches, linkingEvents, Publisher, publishers, standardObject, StandardObject } from '../core/context/standard';

const TIME_LIMIT = 5000, KEEP = 30 * 60 * 1000, MAX_OBJECTS = 6;
/** Kept in memory only: publisher signatures (no source text) of at most the known objects per project folder. */
const known = new Map<string, { readonly at: number; readonly result: Promise<readonly Publisher[] | undefined> }>();

function read(folder: string, object: StandardObject): Promise<readonly Publisher[] | undefined> {
  const key = `${folder}|${object.kind}|${object.id}`;
  const cached = known.get(key);
  if (cached && Date.now() - cached.at < KEEP) return cached.result;
  const kind = object.kind === 'table' ? 'Table' : 'Page';
  // The AL extension's own read-only view of a dependency object; nothing is written to the project.
  const uri = vscode.Uri.from({ scheme: 'al-preview', authority: 'allang', path: `/${folder}/${kind}/${object.id}/${object.name.replace(/\//g, '_')}.dal` });
  const result = Promise.resolve(vscode.workspace.openTextDocument(uri)).then(document => {
    const text = document.getText();
    return headerMatches(text, object) ? publishers(text) : undefined;
  }).catch(() => { known.delete(key); return undefined; });
  known.set(key, { at: Date.now(), result });
  return result;
}

/**
 * Confirms guessed Base Application objects against the symbols of the running AL language service. The
 * first look at a large object can take long: what is not ready in time stays unconfirmed, keeps loading
 * and is there at the next hand-over.
 */
export async function confirmStandardObjects(folders: readonly string[], names: readonly string[]): Promise<readonly ConfirmedObject[]> {
  if (!vscode.extensions.getExtension('ms-dynamics-smb.al')?.isActive || !folders.length) return [];
  const wanted = names.map(standardObject).filter((item): item is StandardObject => item !== undefined).slice(0, MAX_OBJECTS);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<'late'>(resolve => { timer = setTimeout(() => resolve('late'), TIME_LIMIT); });
  const found = await Promise.all(wanted.map(async object => {
    for (const folder of folders) {
      const result = await Promise.race([read(folder, object), limit]);
      if (result === 'late') return undefined;
      if (result) return { ...object, events: linkingEvents(result, names.filter(name => name !== object.name)) };
    }
    return undefined;
  }));
  clearTimeout(timer);
  return found.filter((item): item is ConfirmedObject & { events: readonly string[] } => item !== undefined);
}
