import * as vscode from 'vscode';

const SCHEME = 'al-agentura-suggestion';
const contents = new Map<string, string>();

/** Read-only virtual documents: comparing never creates a file or a dirty editor. */
export function registerSuggestionProvider(): vscode.Disposable {
  return vscode.workspace.registerTextDocumentContentProvider(SCHEME, { provideTextDocumentContent: uri => contents.get(uri.path) ?? '' });
}

export async function compareSuggestions(root: vscode.Uri, suggestions: readonly { path: string; content: string }[]): Promise<void> {
  for (;;) {
    const picked = await vscode.window.showQuickPick(suggestions.map(item => ({ label: item.path, item })),
      { title: 'Vorschläge für vorhandene Dateien (nur Vergleich)', placeHolder: 'Datei wählen; Escape beendet. Es wird nichts überschrieben.' });
    if (!picked) return;
    contents.set(`/${picked.item.path}`, picked.item.content);
    await vscode.commands.executeCommand('vscode.diff', vscode.Uri.joinPath(root, ...picked.item.path.split('/')),
      vscode.Uri.from({ scheme: SCHEME, path: `/${picked.item.path}` }), `${picked.item.path}: vorhanden ↔ Vorschlag`);
  }
}
