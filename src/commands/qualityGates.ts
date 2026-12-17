import * as vscode from 'vscode';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { AL_EXTENSION_ID } from '../core/completion';
import { GateReport, parseGateReport, sortedResults } from '../core/quality/report';
import { ClientEvent, Page } from '../core/ui/model';
import { gatesConfirmPage, gatesResultPage, gatesRunningPage } from '../core/ui/pages';
import { Cockpit, Flow, FlowContext } from '../ui/cockpit/panel';
import { DoctorFacts, parseDoctor } from '../core/readiness';
import { validateRelativePath } from '../core/templateValidation';
import { Logger } from '../logging/logger';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { runCommand } from './runCommand';
import { L, language } from '../core/locale';

export const QUALITY_GATES_COMMAND = 'alAgentura.runQualityGates';

/** Points the runner at the AL Language installation this window uses. */
function runnerEnvironment(): NodeJS.ProcessEnv {
  const extension = vscode.extensions.getExtension(AL_EXTENSION_ID);
  return { ...process.env, ELECTRON_RUN_AS_NODE: '1', AL_AGENTURA_LANG: language(), ...(extension ? { AL_EXTENSION_PATH: extension.extensionPath } : {}) };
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
    child.on('close', () => { try { resolve(parseDoctor(output)); } catch { reject(new Error(errors.trim() || L('Prüfung ohne Ergebnis.', 'Check without a result.'))); } });
  });
}

interface GateConfig { readonly commands: readonly string[]; readonly hash: string }

/** The confirmation names the exact commands from the project; the hash makes the run fail if the file changed after that. */
async function readGateConfig(root: vscode.Uri): Promise<GateConfig | undefined> {
  try {
    const bytes = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root, 'harness', 'harness.config.json'));
    const config = JSON.parse(new TextDecoder().decode(bytes)) as { gates?: { id: string; command?: string[] | null }[] };
    return { hash: createHash('sha256').update(bytes).digest('hex'), commands: (config.gates ?? []).filter(gate => gate.command?.length).map(gate => `${gate.id}: ${gate.command!.join(' ')}`) };
  } catch { return undefined; }
}

let active: GatesFlow | undefined;

class GatesFlow implements Flow {
  private phase: 'confirm' | 'running' | 'result' = 'confirm';
  private report: GateReport | undefined;
  private note: string | undefined;
  private settle: (report: GateReport | undefined) => void = () => undefined;
  readonly done = new Promise<GateReport | undefined>(resolve => { this.settle = resolve; });
  constructor(private readonly context: FlowContext, private readonly extensionUri: vscode.Uri, private readonly root: vscode.Uri, private readonly logger: Logger, private config: GateConfig) {}

  get running(): boolean { return this.phase === 'running'; }
  busy(): boolean { return this.running; }

  render(): Page {
    if (this.phase === 'running') return gatesRunningPage(this.root.fsPath);
    if (this.phase === 'result' && this.report) return gatesResultPage(this.report);
    return gatesConfirmPage(this.root.fsPath, this.config.commands, this.note);
  }

  async onEvent(event: ClientEvent): Promise<void> {
    if (event.type !== 'action') return;
    if (event.id === 'close') { this.context.close(); return; }
    if (event.id === 'again') {
      const fresh = await readGateConfig(this.root);
      if (fresh) this.config = fresh;
      this.phase = 'confirm'; this.note = undefined;
      return;
    }
    if (event.id.startsWith('open:')) { await this.open(Number(event.id.slice(5))); return; }
    if (event.id !== 'run' && event.id !== 'run-evidence') return;
    this.phase = 'running'; this.context.refresh();
    try {
      const report = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AL Agentura: Quality Gates', cancellable: true },
        (_progress, token) => runBundledGates(this.extensionUri, this.root.fsPath, ['--expect-config', this.config.hash, ...(event.id === 'run' ? [] : ['--evidence'])], token));
      this.logger.info(L(`Quality Gates beendet: ${report.status}.`, `Quality gates finished: ${report.status}.`));
      this.report = report; this.phase = 'result'; this.settle(report);
    } catch (error: unknown) {
      this.phase = 'confirm';
      if (error instanceof vscode.CancellationError) { this.note = L('Die Ausführung wurde abgebrochen.', 'The run was cancelled.'); return; }
      throw error;
    }
  }

  private async open(index: number): Promise<void> {
    const file = this.report ? sortedGateFile(this.report, index) : undefined;
    if (!file) return;
    try {
      validateRelativePath(file);
      await vscode.window.showTextDocument(vscode.Uri.joinPath(this.root, ...file.split('/')), { preview: true });
    } catch { void vscode.window.showWarningMessage(L(`AL Agentura: ${file} konnte nicht geöffnet werden.`, `AL Agentura: ${file} could not be opened.`)); }
  }

  dispose(): void { if (active === this) active = undefined; this.settle(undefined); }
}

const sortedGateFile = (report: GateReport, index: number) => sortedResults(report)[index]?.file;

export function registerQualityGatesCommand(extensionUri: vscode.Uri, logger: Logger, cockpit: Cockpit): vscode.Disposable {
  return vscode.commands.registerCommand(QUALITY_GATES_COMMAND, async (): Promise<GateReport | undefined> => {
    if (active?.running) { void vscode.window.showInformationMessage(L('AL Agentura: Quality Gates laufen bereits.', 'AL Agentura: quality gates are already running.')); return undefined; }
    let flow: GatesFlow | undefined;
    await runCommand(logger, async () => {
      if (!vscode.workspace.isTrusted) {
        void vscode.window.showWarningMessage(L('AL Agentura: Quality Gates führen Programme aus und sind im eingeschränkten Modus gesperrt.', 'AL Agentura: Quality gates run programs and are blocked in Restricted Mode.'));
        return;
      }
      const root = await resolveWorkspaceRoot();
      if (!root) return;
      if (root.scheme !== 'file') { void vscode.window.showWarningMessage(L('AL Agentura: Gates benötigen einen lokalen Ordner.', 'AL Agentura: Gates need a local folder.')); return; }
      const config = await readGateConfig(root);
      if (!config) {
        void vscode.window.showWarningMessage(L('AL Agentura: Keine lesbare harness/harness.config.json. Über „Projekt verbessern“ die Fähigkeit Harness ergänzen.', 'AL Agentura: No readable harness/harness.config.json. Add the Harness capability via "Improve Project".'));
        return;
      }
      flow = cockpit.open(context => new GatesFlow(context, extensionUri, root, logger, config));
      active = flow;
    }, 'Quality Gates');
    // Resolves with the report once a run finished, or undefined when the panel was closed first.
    return flow?.done;
  });
}
