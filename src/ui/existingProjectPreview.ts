import * as vscode from 'vscode';
import { ExistingProjectResult } from '../generation/applyExistingProject';
import { L } from '../core/locale';

/** Only used when the panel was closed while writing; otherwise the result is shown inside the panel. */
export async function presentExistingProjectResult(result: ExistingProjectResult): Promise<void> {
  if (result.status === 'cancelled') return;
  if (result.status !== 'applied') {
    void vscode.window.showErrorMessage(L(`AL Agentura: ${result.status === 'partial' ? 'Ergänzung teilweise fehlgeschlagen' : result.status === 'stale' ? 'Vorschau veraltet' : 'Ergänzung blockiert'}. `, `AL Agentura: ${result.status === 'partial' ? 'Completion partly failed' : result.status === 'stale' ? 'Preview outdated' : 'Completion blocked'}. `) +
      L(`${result.createdPaths.length} angelegt, ${result.skippedPaths.length} übersprungen. `, `${result.createdPaths.length} created, ${result.skippedPaths.length} skipped. `) +
      (result.failedPath ? L(`Gestoppt bei ${result.failedPath}. `, `Stopped at ${result.failedPath}. `) : '') + L(`${result.message ?? ''} Bereits angelegte Dateien bleiben erhalten.`, `${result.message ?? ''} Files already created are kept.`));
    return;
  }
  void vscode.window.showInformationMessage(L(`AL Agentura: ${result.createdPaths.length} Einträge angelegt, ${result.skippedPaths.length} übersprungen. `, `AL Agentura: ${result.createdPaths.length} entries created, ${result.skippedPaths.length} skipped. `) +
    L(`${result.openIssues.length} offene Prüfpunkte (siehe docs/GAPS.md und AGENT_INITIALIZATION.md). Bestehende Dateien unverändert.`, `${result.openIssues.length} open check points (see docs/GAPS.md and AGENT_INITIALIZATION.md). Existing files unchanged.`));
}
