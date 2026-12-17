import * as vscode from 'vscode';
import { L } from '../core/locale';

const SCHEME = 'al-agentura-suggestion';
const contents = new Map<string, string>();

/** Read-only virtual documents: comparing never creates a file or a dirty editor. */
export function registerSuggestionProvider(): vscode.Disposable {
  return vscode.workspace.registerTextDocumentContentProvider(SCHEME, { provideTextDocumentContent: uri => contents.get(uri.path) ?? '' });
}

/** Opens one read-only comparison; the proposal lives in a virtual document and nothing is written. */
export async function openSuggestion(root: vscode.Uri, path: string, content: string): Promise<void> {
  contents.set(`/${path}`, content);
  await vscode.commands.executeCommand('vscode.diff', vscode.Uri.joinPath(root, ...path.split('/')),
    vscode.Uri.from({ scheme: SCHEME, path: `/${path}` }), L(`${path}: vorhanden ↔ Vorschlag`, `${path}: existing ↔ proposal`));
}
