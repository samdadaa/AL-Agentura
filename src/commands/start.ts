import * as vscode from 'vscode';
import { Logger } from '../logging/logger';
import { runCommand } from './runCommand';

export const START_COMMAND = 'alAgentura.start';
const ENTRIES = [
  { label: 'AL-Projekt ergänzen (empfohlen)', command: 'alAgentura.completeProject', description: 'nach AL: Go!: Struktur, Regeln, Prüfungen' },
  { label: 'Standalone-Gerüst', command: 'alAgentura.createProject', description: 'ohne AL Language; noch nicht entwicklungsbereit' },
  { label: 'Readiness prüfen', command: 'alAgentura.checkReadiness', description: 'was fehlt bis zur Entwicklung?' },
  { label: 'Projekt analysieren', command: 'alAgentura.analyzeExistingProject', description: 'nur lesend' },
  { label: 'Projekt einrichten', command: 'alAgentura.setupCurrentProject', description: 'Basisdokumentation ergänzen' },
  { label: 'Projekt verbessern', command: 'alAgentura.improveProject', description: 'Fähigkeiten und Module nachrüsten' },
  { label: 'Architektur ansehen', command: 'alAgentura.previewArchitecture' },
  { label: 'Kontextpaket für ein Ticket', command: 'alAgentura.createContextPackage' },
  { label: 'Kontextstand prüfen', command: 'alAgentura.checkContextDrift' },
  { label: 'Quality Gates ausführen', command: 'alAgentura.runQualityGates' },
  { label: 'FinOps', command: 'alAgentura.finops' }
];

export function registerStartCommand(logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(START_COMMAND, () => runCommand(logger, async () => {
    const chosen = await vscode.window.showQuickPick(ENTRIES, { title: 'AL Agentura' });
    if (chosen) await vscode.commands.executeCommand(chosen.command);
  }, 'Start'));
}
