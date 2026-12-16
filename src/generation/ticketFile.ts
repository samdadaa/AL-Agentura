import * as vscode from 'vscode';

export const MAX_TICKET_FILE_BYTES = 4 * 1024 * 1024;
/** A message that can be shown as it is: it names the file relative to the project and no content. */
export class TicketFileError extends Error {}

export interface TicketFile { readonly uri: vscode.Uri; readonly exists: boolean; readonly text: string }

const notFound = (error: unknown) => (error as { code?: string } | undefined)?.code === 'FileNotFound';

/** Strict UTF-8 that keeps a byte order mark, so that writing the text restores the original bytes. */
export async function readTicketFile(root: vscode.Uri, path: string): Promise<TicketFile> {
  const parts = path.split('/');
  const uri = vscode.Uri.joinPath(root, ...parts);
  for (let index = 1; index <= parts.length; index++) {
    let stat: vscode.FileStat;
    try { stat = await vscode.workspace.fs.stat(vscode.Uri.joinPath(root, ...parts.slice(0, index))); }
    catch (error: unknown) { if (notFound(error)) return { uri, exists: false, text: '' }; throw new TicketFileError(`${path} kann nicht gelesen werden.`); }
    if (stat.type & vscode.FileType.SymbolicLink) throw new TicketFileError(`${path} ist eine Verknüpfung und wird nicht beschrieben.`);
    if (stat.type !== (index === parts.length ? vscode.FileType.File : vscode.FileType.Directory)) throw new TicketFileError(`${path} ist keine reguläre Datei.`);
    if (index === parts.length && stat.size > MAX_TICKET_FILE_BYTES) throw new TicketFileError(`${path} ist größer als 4 MiB.`);
  }
  let bytes: Uint8Array;
  try { bytes = await vscode.workspace.fs.readFile(uri); }
  catch { throw new TicketFileError(`${path} kann nicht gelesen werden.`); }
  try { return { uri, exists: true, text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) }; }
  catch { throw new TicketFileError(`${path} ist nicht in UTF-8 gespeichert.`); }
}

function assertNoUnsavedChanges(uri: vscode.Uri, path: string): void {
  const wanted = uri.toString().toLowerCase();
  if (vscode.workspace.textDocuments.some(document => document.isDirty && document.uri.toString().toLowerCase() === wanted))
    throw new TicketFileError(`${path} hat ungespeicherte Änderungen im Editor. Bitte speichern (oder verwerfen) und erneut versuchen.`);
}

const queues = new Map<string, Promise<unknown>>();
/** Writers of one file in this window run one after another. */
function locked<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(work, work);
  const tail = run.then(() => undefined, () => undefined);
  queues.set(key, tail);
  void tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
  return run;
}

/**
 * Reads the file as it is now, lets the caller derive the new content and writes it.
 * If another program changed the file in between, the content is derived again from the new state.
 */
export function updateTicketFile<T>(root: vscode.Uri, path: string, derive: (text: string) => { readonly text: string; readonly result: T }): Promise<T> {
  return locked(vscode.Uri.joinPath(root, ...path.split('/')).toString(), async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const before = await readTicketFile(root, path);
      assertNoUnsavedChanges(before.uri, path);
      const next = derive(before.text);
      if (before.exists && next.text === before.text) return next.result;
      const current = await readTicketFile(root, path);
      if (current.exists !== before.exists || current.text !== before.text) continue;
      assertNoUnsavedChanges(before.uri, path);
      try { await vscode.workspace.fs.writeFile(before.uri, new TextEncoder().encode(next.text)); }
      catch { throw new TicketFileError(`${path} konnte nicht geschrieben werden (Schreibschutz oder fehlende Berechtigung?).`); }
      return next.result;
    }
    throw new TicketFileError(`${path} wird gerade laufend von anderer Stelle geändert. Bitte erneut versuchen.`);
  });
}
