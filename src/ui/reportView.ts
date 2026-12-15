import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { renderReportHtml, ReportSection } from '../core/preview/report';

/** One reusable read-only panel per kind; nothing is written or left dirty. */
const panels = new Map<string, vscode.WebviewPanel>();
export function showReport(kind: string, title: string, sections: readonly ReportSection[]): void {
  let panel = panels.get(kind);
  if (!panel) {
    panel = vscode.window.createWebviewPanel(`alAgentura.${kind}`, title, { viewColumn: vscode.ViewColumn.Active, preserveFocus: true }, { enableScripts: false, localResourceRoots: [] });
    panels.set(kind, panel);
    panel.onDidDispose(() => panels.delete(kind));
  }
  panel.title = title;
  panel.webview.html = renderReportHtml(title, sections, randomBytes(16).toString('hex'));
  panel.reveal(undefined, true);
}
