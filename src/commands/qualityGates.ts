import * as vscode from 'vscode';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { AL_EXTENSION_ID } from '../core/completion';
import { GateReport, parseGateReport, sortedResults } from '../core/quality/report';
import { DoctorFacts, parseDoctor } from '../core/readiness';
import { validateRelativePath } from '../core/templateValidation';
import { Logger } from '../logging/logger';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { runCommand } from './runCommand';

export const QUALITY_GATES_COMMAND = 'alAgentura.runQualityGates';

/** Points the runner at the AL Language installation this window uses. */
function runnerEnvironment(): NodeJS.ProcessEnv {
  const extension = vscode.extensions.getExtension(AL_EXTENSION_ID);
  return { ...process.env, ELECTRON_RUN_AS_NODE: '1', ...(extension ? { AL_EXTENSION_PATH: extension.extensionPath } : {}) };
}

/** Runs the runner shipped with the extension, never the copy inside the workspace. */
export function runBundledGates(extensionUri: vscode.Uri, root: string, args: readonly string[], token: vscode.CancellationToken): Promise<GateReport> {
  const runner = vscode.Uri.joinPath(extensionUri, 'resources', 'templates', 'v2', 'harness', 'run.mjs').fsPath;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner, '--root', root, '--json', ...args], { shell: false, env: runnerEnvironment() });
    let output = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.resume();
    const cancel = token.onCancellationRequested(() => {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/t', '/f']);
      else child.kill('SIGTERM');
    });
    child.on('error', error => { cancel.dispose(); reject(error); });
    child.on('close', () => {
      cancel.dispose();
      if (token.isCancellationRequested && !output) { reject(new vscode.CancellationError()); return; }
      try { resolve(parseGateReport(output)); } catch (error) { reject(error); }
    });
  });
}

/** The bundled runner only reads files in this mode; nothing from the project is executed. */
export function runDoctor(extensionUri: vscode.Uri, root: string): Promise<DoctorFacts> {
  const runner = vscode.Uri.joinPath(extensionUri, 'resources', 'templates', 'v2', 'harness', 'run.mjs').fsPath;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [runner, '--root', root, '--doctor', '--json'], { shell: false, env: runnerEnvironment() });
    let output = '', errors = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { errors += data; });
    child.on('error', reject);
    child.on('close', () => { try { resolve(parseDoctor(output)); } catch { reject(new Error(errors.trim() || 'Prüfung ohne Ergebnis.')); } });
  });
}

export function registerQualityGatesCommand(extensionUri: vscode.Uri, logger: Logger): vscode.Disposable {
  let running = false;
  return vscode.commands.registerCommand(QUALITY_GATES_COMMAND, async (): Promise<GateReport | undefined> => {
    if (running) { void vscode.window.showInformationMessage('AL Agentura: Quality Gates laufen bereits.'); return undefined; }
    running = true;
    let report: GateReport | undefined;
    try {
      await runCommand(logger, async () => {
        if (!vscode.workspace.isTrusted) {
          void vscode.window.showWarningMessage('AL Agentura: Quality Gates führen Programme aus und sind im eingeschränkten Modus gesperrt.');
          return;
        }
        const root = await resolveWorkspaceRoot();
        if (!root) return;
        if (root.scheme !== 'file') { void vscode.window.showWarningMessage('AL Agentura: Gates benötigen einen lokalen Ordner.'); return; }
        let config: { allowedExecutables?: string[]; gates?: { id: string; command?: string[] | null }[] };
        let configHash: string;
        try {
          const bytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root, 'harness', 'harness.config.json'));
          configHash = createHash('sha256').update(bytes).digest('hex');
          config = JSON.parse(new TextDecoder().decode(bytes));
        }
        catch {
          void vscode.window.showWarningMessage('AL Agentura: Keine lesbare harness/harness.config.json. Über „AL Agent: Improve Project“ die Fähigkeit Harness ergänzen.');
          return;
        }
        const commands = (config.gates ?? []).filter(gate => gate.command?.length).map(gate => `${gate.id}: ${gate.command!.join(' ')}`);
        const choice = await vscode.window.showWarningMessage('AL Agentura: Quality Gates jetzt ausführen?', {
          modal: true, detail: `Ordner: ${root.fsPath}\n\nBefehle aus dem Projekt:\n${commands.join('\n') || '(nur eingebaute Prüfungen)'}\n\nNur bestätigen, wenn Sie diesem Projekt vertrauen.`
        }, 'Ausführen', 'Ausführen und Nachweis speichern');
        if (!choice) return;
        report = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AL Agentura: Quality Gates', cancellable: true },
          (_progress, token) => runBundledGates(extensionUri, root.fsPath,
            ['--expect-config', configHash, ...(choice === 'Ausführen' ? [] : ['--evidence'])], token));
        logger.info(`Quality Gates beendet: ${report.status}.`);
        const current = report;
        // Not awaited: the command result must not depend on the user closing the list.
        void showResults(root, current);
      }, 'Quality Gates');
      return report;
    } finally { running = false; }
  });
}

const KINDS: Record<string, string> = { text: 'Textprüfung', symbols: 'Symbole', compiler: 'Compiler', analyzer: 'Analyzer', test: 'Tests', command: 'Befehl', manual: 'manuell' };

async function showResults(root: vscode.Uri, report: GateReport): Promise<void> {
  const icon = { pass: '$(pass)', fail: '$(error)', blocked: '$(warning)', cancelled: '$(circle-slash)', skipped: '$(dash)' };
  const picked = await vscode.window.showQuickPick(sortedResults(report).map(result => ({
    label: `${icon[result.status]} ${result.id}`, description: `${result.status} · ${result.required ? 'Pflicht' : 'optional'}${result.kind ? ` · ${KINDS[result.kind] ?? result.kind}` : ''}`,
    detail: [result.reason, result.file, result.status === 'pass' ? undefined : result.next].filter(Boolean).join(' · '), result
  })), { title: `Quality Gates: ${report.status}${report.notExecutedRequired?.length ? ` (${report.notExecutedRequired.length} Pflichtprüfungen nicht ausgeführt)` : ''}`, placeHolder: 'Eintrag mit Datei wählen, um sie zu öffnen' });
  const file = picked?.result.file;
  if (!file) return;
  try {
    validateRelativePath(file);
    await vscode.window.showTextDocument(vscode.Uri.joinPath(root, ...file.split('/')), { preview: true });
  } catch { void vscode.window.showWarningMessage(`AL Agentura: ${file} konnte nicht geöffnet werden.`); }
}
