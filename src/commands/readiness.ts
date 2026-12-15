import * as vscode from 'vscode';
import { AL_EXTENSION_ID } from '../core/completion';
import { evaluateReadiness, Readiness } from '../core/readiness';
import { Logger } from '../logging/logger';
import { showReport } from '../ui/reportView';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { QUALITY_GATES_COMMAND, runDoctor } from './qualityGates';
import { runCommand } from './runCommand';

export const READINESS_COMMAND = 'alAgentura.checkReadiness';

/** Installed and activated; installation only after an explicit click. */
async function ensureALLanguage(): Promise<boolean> {
  let extension = vscode.extensions.getExtension(AL_EXTENSION_ID);
  if (!extension) {
    const choice = await vscode.window.showWarningMessage('AL Agentura: Die Erweiterung „AL Language“ (Microsoft) ist nicht installiert.', {
      modal: true, detail: 'Sie wird für Symbole, Kompilierung und Debugging benötigt.' }, 'AL Language installieren');
    if (!choice) return false;
    await vscode.commands.executeCommand('workbench.extensions.installExtension', AL_EXTENSION_ID);
    extension = vscode.extensions.getExtension(AL_EXTENSION_ID);
    if (!extension) { void vscode.window.showInformationMessage('AL Agentura: Nach der Installation das Fenster neu laden.'); return false; }
  }
  try { if (!extension.isActive) await extension.activate(); }
  catch { void vscode.window.showErrorMessage('AL Agentura: AL Language ließ sich nicht aktivieren. Ausgabe der Erweiterung prüfen.'); return false; }
  return true;
}

export function registerReadinessCommand(extensionUri: vscode.Uri, logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(READINESS_COMMAND, async (): Promise<Readiness | undefined> => {
    let readiness: Readiness | undefined;
    await runCommand(logger, async () => {
      const root = await resolveWorkspaceRoot();
      if (!root) return;
      if (root.scheme !== 'file') { void vscode.window.showWarningMessage('AL Agentura: Die Readiness-Prüfung benötigt einen lokalen oder Remote-Ordner mit Dateizugriff.'); return; }
      const facts = await runDoctor(extensionUri, root.fsPath);
      readiness = evaluateReadiness(facts, Boolean(vscode.extensions.getExtension(AL_EXTENSION_ID)));
      const marks = { ok: '✔', open: '✖', unknown: '?' };
      showReport('readiness', 'AL Agentura: Readiness', [
        { heading: 'Stand', items: [readiness.title, `Ordner: ${root.fsPath}`] },
        { heading: 'Prüfpunkte', columns: ['', 'Punkt', 'Befund'], rows: readiness.checks.map(check => [marks[check.state], check.title, check.detail]) }
      ]);
      logger.info(`Readiness: ${readiness.stage}.`);
      const current = readiness;
      // Not awaited: the command result must not depend on the user picking an action.
      void offer(root, current).catch(() => undefined);
    }, 'Readiness');
    return readiness;
  });
}

async function offer(root: vscode.Uri, readiness: Readiness): Promise<void> {
  const chosen = await vscode.window.showQuickPick(readiness.actions.map(action => ({ label: action.label, id: action.id })),
    { title: `Readiness: ${readiness.title}`, placeHolder: 'Nächsten Schritt wählen; Escape: nur ansehen' });
  if (!chosen) return;
  if (chosen.id === 'open-launch') {
    const files = await vscode.workspace.findFiles(new vscode.RelativePattern(root, '{.vscode,*/.vscode}/launch.json'), undefined, 5);
    if (files.length) await vscode.window.showTextDocument(files[0]);
    else void vscode.window.showInformationMessage('AL Agentura: Keine launch.json vorhanden. „AL: Go!“ oder die AL-Debugkonfiguration legt sie an.');
  } else if (chosen.id === 'download-symbols') {
    // Microsoft's command talks to the environment from launch.json and asks for sign-in itself.
    if (await ensureALLanguage()) await vscode.commands.executeCommand('al.downloadSymbols');
  } else if (chosen.id === 'install-al') await ensureALLanguage();
  else if (chosen.id === 'create-project') void vscode.window.showInformationMessage('AL Agentura: AL-Projekt anlegen (z. B. „AL: Go!“), Ordner öffnen, dann „AL Agent: Complete AL Project“.');
  else if (chosen.id === 'run-gates') await vscode.commands.executeCommand(QUALITY_GATES_COMMAND);
  else if (chosen.id === 'improve') await vscode.commands.executeCommand('alAgentura.improveProject');
  else void vscode.window.showInformationMessage('AL Agentura: app.json mit „AL: Go!“ oder von Hand vervollständigen; vorhandene Dateien bleiben unverändert.');
}
