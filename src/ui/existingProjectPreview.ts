import * as vscode from 'vscode';
import { ExistingProjectResult } from '../generation/applyExistingProject';

/** Only used when the panel was closed while writing; otherwise the result is shown inside the panel. */
export async function presentExistingProjectResult(result: ExistingProjectResult): Promise<void> {
  if (result.status === 'cancelled') return;
  if (result.status !== 'applied') {
    void vscode.window.showErrorMessage(`AL Agentura: ${result.status === 'partial' ? 'Ergänzung teilweise fehlgeschlagen' : result.status === 'stale' ? 'Vorschau veraltet' : 'Ergänzung blockiert'}. ` +
      `${result.createdPaths.length} angelegt, ${result.skippedPaths.length} übersprungen. ` +
      (result.failedPath ? `Gestoppt bei ${result.failedPath}. ` : '') + `${result.message ?? ''} Bereits angelegte Dateien bleiben erhalten.`);
    return;
  }
  void vscode.window.showInformationMessage(`AL Agentura: ${result.createdPaths.length} Einträge angelegt, ${result.skippedPaths.length} übersprungen. ` +
    `${result.openIssues.length} offene Prüfpunkte (siehe docs/GAPS.md und AGENT_INITIALIZATION.md). Bestehende Dateien unverändert.`);
}
