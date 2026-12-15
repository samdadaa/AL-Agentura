import * as vscode from 'vscode';
import { NewProjectPlan } from '../workspace/newProject';
import { PreviewDocument } from '../core/preview/html';
import { buildPreviewTree } from '../core/preview/tree';
import { showPlanPreview } from './planPreview';

export function newProjectPreviewText(plan: NewProjectPlan): string {
  return [
    'AL Agentura — Neuprojekt-Vorschau', `Ziel: ${plan.rootUri}`, `Profil: ${plan.profileId}`,
    'Nur neuer Zielordner; vorhandene Ziele werden abgewiesen.',
    plan.hasAppJson ? 'app.json: übernommen oder anhand ausdrücklich eingegebener AL-Parameter generiert; BC-/Runtime-Kompatibilität ist separat zu prüfen.' :
      'app.json fehlt: nur Workspace-/Strukturvorbereitung, noch keine kompilierbare AL-App.',
    'Kein automatischer Aufruf von AL: Go!, keine Zugangsdaten; optionale launch.json enthält nur Sandbox-Platzhalter.', '',
    ...plan.operations.map(operation => `NEU ${operation.kind === 'directory' ? 'Ordner' : 'Datei'} ${operation.relativePath}`), '',
    'Abbrechen oder Schließen der Bestätigung legt keine Projektdateien an.'
  ].join('\n');
}

export function newProjectPreviewDocument(plan: NewProjectPlan, mode = plan.profileId): PreviewDocument {
  return {
    title: `AL Agentura: ${plan.name}`, target: plan.rootUri, mode,
    warnings: [plan.hasAppJson ? 'app.json wird übernommen bzw. generiert; BC-/Runtime-Kompatibilität separat prüfen.' :
      'app.json fehlt: nur Workspace-/Strukturvorbereitung, noch keine kompilierbare AL-App.'],
    openIssues: ['Kein automatischer Aufruf von AL: Go!, keine Zugangsdaten.'],
    tree: buildPreviewTree(plan), confirmLabel: 'Projekt anlegen'
  };
}

export function confirmNewProject(plan: NewProjectPlan, mode?: string): Promise<boolean> {
  return showPlanPreview(newProjectPreviewDocument(plan, mode));
}
