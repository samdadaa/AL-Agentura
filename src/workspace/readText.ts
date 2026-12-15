import * as vscode from 'vscode';

/** Bounded read of a regular project file; anything else counts as not available. */
export async function readProjectText(root: vscode.Uri, path: string, maxBytes = 256 * 1024): Promise<string | undefined> {
  try {
    const parts = path.split('/');
    // A linked parent folder could lead outside the project.
    for (let index = 1; index < parts.length; index++) {
      const parent = await vscode.workspace.fs.stat(vscode.Uri.joinPath(root, ...parts.slice(0, index)));
      if (parent.type !== vscode.FileType.Directory) return undefined;
    }
    const uri = vscode.Uri.joinPath(root, ...parts);
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.type !== vscode.FileType.File || stat.size > maxBytes) return undefined;
    return new TextDecoder('utf-8', { fatal: true }).decode(await vscode.workspace.fs.readFile(uri));
  } catch { return undefined; }
}
