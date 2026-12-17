import * as vscode from 'vscode';
import { AL_EXTENSION_ID } from '../core/completion';
import { evaluateReadiness, Readiness } from '../core/readiness';
import { Logger } from '../logging/logger';
import { readinessPage } from '../core/ui/pages';
import { Cockpit } from '../ui/cockpit/panel';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { QUALITY_GATES_COMMAND, runDoctor } from './qualityGates';
import { runCommand } from './runCommand';
import { L } from '../core/locale';

export const READINESS_COMMAND = 'alAgentura.checkReadiness';

/** Installed and activated; installation only after an explicit click. */
async function ensureALLanguage(): Promise<boolean> {
  let extension = vscode.extensions.getExtension(AL_EXTENSION_ID);
  if (!extension) {
    const choice = await vscode.window.showWarningMessage(L('AL Agentura: Die Erweiterung „AL Language“ (Microsoft) ist nicht installiert.', 'AL Agentura: The "AL Language" extension (Microsoft) is not installed.'), {
      modal: true, detail: L('Sie wird für Symbole, Kompilierung und Debugging benötigt.', 'It is needed for symbols, compiling and debugging.') }, L('AL Language installieren', 'Install AL Language'));
    if (!choice) return false;
    await vscode.commands.executeCommand('workbench.extensions.installExtension', AL_EXTENSION_ID);
    extension = vscode.extensions.getExtension(AL_EXTENSION_ID);
    if (!extension) { void vscode.window.showInformationMessage(L('AL Agentura: Nach der Installation das Fenster neu laden.', 'AL Agentura: Reload the window after the installation.')); return false; }
  }
  try { if (!extension.isActive) await extension.activate(); }
  catch { void vscode.window.showErrorMessage(L('AL Agentura: AL Language ließ sich nicht aktivieren. Ausgabe der Erweiterung prüfen.', 'AL Agentura: AL Language could not be activated. Check the output of the extension.')); return false; }
  return true;
}

export function registerReadinessCommand(extensionUri: vscode.Uri, logger: Logger, cockpit: Cockpit): vscode.Disposable {
  return vscode.commands.registerCommand(READINESS_COMMAND, async (): Promise<Readiness | undefined> => {
    let readiness: Readiness | undefined;
    await runCommand(logger, async () => {
      const root = await resolveWorkspaceRoot();
      if (!root) return;
      if (root.scheme !== 'file') { void vscode.window.showWarningMessage(L('AL Agentura: Die Readiness-Prüfung benötigt einen lokalen oder Remote-Ordner mit Dateizugriff.', 'AL Agentura: The readiness check needs a local or remote folder with file access.')); return; }
      const check = async () => evaluateReadiness(await runDoctor(extensionUri, root.fsPath), Boolean(vscode.extensions.getExtension(AL_EXTENSION_ID)));
      readiness = await check();
      let shown = readiness;
      logger.info(`Readiness: ${readiness.stage}.`);
      // The result is shown; the command does not wait for what the user does next.
      cockpit.open(() => ({
        render: () => readinessPage(shown, root.fsPath),
        onEvent: async event => {
          if (event.type !== 'action') return;
          if (event.id === 'recheck') shown = await check();
          else await act(root, event.id);
        }
      }));
    }, 'Readiness');
    return readiness;
  });
}

async function act(root: vscode.Uri, id: string): Promise<void> {
  if (id === 'open-launch') {
    const files = await vscode.workspace.findFiles(new vscode.RelativePattern(root, '{.vscode,*/.vscode}/launch.json'), undefined, 5);
    if (files.length) await vscode.window.showTextDocument(files[0]);
    else void vscode.window.showInformationMessage(L('AL Agentura: Keine launch.json vorhanden. „AL: Go!“ oder die AL-Debugkonfiguration legt sie an.', 'AL Agentura: No launch.json yet. "AL: Go!" or the AL debug configuration creates it.'));
  } else if (id === 'download-symbols') {
    // Microsoft's command talks to the environment from launch.json and asks for sign-in itself.
    if (await ensureALLanguage()) await vscode.commands.executeCommand('al.downloadSymbols');
  } else if (id === 'install-al') await ensureALLanguage();
  else if (id === 'create-project') void vscode.window.showInformationMessage(L('AL Agentura: AL-Projekt anlegen (z. B. „AL: Go!“), Ordner öffnen, dann „Projekt ergänzen“ in der AL-Agentura-Übersicht.', 'AL Agentura: Create the AL project (e.g. "AL: Go!"), open the folder, then "Complete Project" in the AL Agentura overview.'));
  else if (id === 'run-gates') await vscode.commands.executeCommand(QUALITY_GATES_COMMAND);
  else if (id === 'improve') await vscode.commands.executeCommand('alAgentura.improveProject');
  else void vscode.window.showInformationMessage(L('AL Agentura: app.json mit „AL: Go!“ oder von Hand vervollständigen; vorhandene Dateien bleiben unverändert.', 'AL Agentura: Complete app.json with "AL: Go!" or by hand; existing files stay unchanged.'));
}
