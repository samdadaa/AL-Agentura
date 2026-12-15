import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { PreviewDocument, renderPreviewHtml } from '../core/preview/html';

/**
 * Temporary confirmation view held purely in memory. Resolves exactly once:
 * true only for a matching confirm message; closing the panel means cancel.
 */
export function showPlanPreview(document: PreviewDocument): Promise<boolean> {
  const session = randomBytes(16).toString('hex');
  const panel = vscode.window.createWebviewPanel('alAgentura.preview', document.title, vscode.ViewColumn.Active,
    { enableScripts: true, localResourceRoots: [], retainContextWhenHidden: true });
  return new Promise<boolean>(resolve => {
    let settled = false;
    const subscriptions: vscode.Disposable[] = [];
    const finish = (approved: boolean, close: boolean) => {
      if (settled) return;
      settled = true;
      for (const subscription of subscriptions) subscription.dispose();
      if (close) panel.dispose();
      resolve(approved);
    };
    subscriptions.push(panel.onDidDispose(() => finish(false, false)));
    subscriptions.push(panel.webview.onDidReceiveMessage((message: unknown) => {
      if (typeof message !== 'object' || message === null) return;
      const { type, session: received } = message as { type?: unknown; session?: unknown };
      if (received !== session) return;
      if (type === 'cancel') finish(false, true);
      else if (type === 'confirm' && document.confirmLabel && !document.blocked) finish(true, true);
    }));
    panel.webview.html = renderPreviewHtml(document, randomBytes(16).toString('hex'), session);
  });
}
