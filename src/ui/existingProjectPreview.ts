import * as vscode from 'vscode';
import { ExistingProjectPlan } from '../generation/existingProjectPlan';
import { ExistingProjectResult } from '../generation/applyExistingProject';
import { PreviewDocument } from '../core/preview/html';
import { buildPreviewTree } from '../core/preview/tree';
import { showPlanPreview } from './planPreview';

export function existingProjectPreviewText(plan: ExistingProjectPlan): string {
  const sections = [
    { label: 'Neu', items: plan.operations.filter(item => item.action === 'create') },
    { label: 'Vorhanden', items: plan.operations.filter(item => item.action === 'skip' && item.kind === 'directory') },
    { label: 'Konflikt', items: plan.operations.filter(item => item.action === 'conflict') },
    { label: 'Überspringen', items: plan.operations.filter(item => item.action === 'skip' && item.kind === 'file') }
  ];
  return `AL Agentura — Bestandsprojekt ergänzen\nZiel: ${plan.rootUri}\nProfil: ${plan.profileId}\n\n` + sections.map(section =>
    `${section.label} (${section.items.length})\n` + section.items.map(item =>
      `${item.relativePath}\n  Ziel: ${item.targetUri}\n  Aktion: ${item.action} — ${item.reason}` +
      (item.action === 'create' && item.content !== undefined ? `\n  Inhalt:\n${item.content.split('\n').map(line => '    ' + line).join('\n')}` : '')).join('\n\n')).join('\n\n') +
    '\n\nOffene Punkte\n' + plan.openIssues.map(issue => '- ' + issue).join('\n') +
    '\n\nBestehende Inhalte bleiben unverändert. Bei Konflikten erfolgt keine Anlage.\n';
}

export function existingProjectPreviewDocument(plan: ExistingProjectPlan): PreviewDocument {
  const tree = buildPreviewTree(plan);
  const blocked = tree.counts.conflict ? 'Konflikte im Plan: keine Änderungen möglich. Betroffene Pfade zuerst prüfen.' :
    !tree.counts.create ? 'Keine fehlenden Einträge: nichts anzulegen.' : undefined;
  return {
    title: 'AL Agentura: Bestandsprojekt ergänzen', target: plan.rootUri, mode: plan.profileId,
    warnings: ['Bestehende Inhalte bleiben unverändert.'], openIssues: plan.openIssues,
    tree, confirmLabel: 'Fehlende Dateien anlegen', ...(blocked ? { blocked } : {})
  };
}

/** A blocked plan is still shown; its confirm button is disabled. */
export function confirmExistingProject(plan: ExistingProjectPlan): Promise<boolean> {
  return showPlanPreview(existingProjectPreviewDocument(plan));
}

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
