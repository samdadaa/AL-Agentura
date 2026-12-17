import * as vscode from 'vscode';
import { ArchitectureSpec, parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { TestAppChoices } from '../core/completion';
import { safeName } from '../core/architecture/upgrade';
import { parseAppJson } from '../analysis/appJson';
import { NewProjectError } from '../core/newProject';
import { buildPreviewTree } from '../core/preview/tree';
import { TemplateValidationError } from '../core/templateValidation';
import { ClientEvent, Page } from '../core/ui/model';
import { blockedReasonForRun, initialSetup, newSpec, PlanView, ResultView, setupPage, setupReduce, SetupEnv, SetupState, testChoices } from '../core/ui/setup';
import { edit } from '../core/ui/specEdit';
import { applyExistingProject, ExistingProjectResult } from '../generation/applyExistingProject';
import { ExistingProjectPlan } from '../generation/existingProjectPlan';
import { prepareCompletion, wouldCreateTestApp } from '../generation/completeALProject';
import { Logger } from '../logging/logger';
import { BundledTemplates } from '../templates/bundled';
import { projectTemplates } from '../workspace/projectLanguage';
import { Cockpit, Flow, FlowContext } from '../ui/cockpit/panel';
import { presentExistingProjectResult } from '../ui/existingProjectPreview';
import { readProjectText } from '../workspace/readText';
import { readJsonSource } from '../workspace/newProject';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { clearDraft, DRAFT_KEY, readDraft, saveDraft } from './draft';
import { runCommand } from './runCommand';
import { L } from '../core/locale';

export const COMPLETE_PROJECT_COMMAND = 'alAgentura.completeProject';

/** A project completed before keeps its recorded choices; a second run only adds what is missing. */
async function recordedSpec(root: vscode.Uri): Promise<ArchitectureSpec | undefined> {
  const own = await readProjectText(root, SPEC_FILE);
  const text = own ?? await readProjectText(vscode.Uri.joinPath(root, '..'), SPEC_FILE);
  if (text === undefined) return undefined;
  const spec = parseSpec(text);
  const folder = root.path.split('/').filter(Boolean).at(-1);
  // A specification in the parent folder counts only when it names this folder as its app.
  return own !== undefined || spec.apps.some(app => app.path === folder) ? spec : undefined;
}

/**
 * The opened folder may be the project around the app, as after a completion with test app. Then the
 * specification names the app folder; without one, it has to be the only subfolder with an app.json.
 */
async function appFolder(root: vscode.Uri): Promise<vscode.Uri | undefined> {
  const hasApp = async (folder: vscode.Uri) => await readProjectText(folder, 'app.json', 1024 * 1024) !== undefined;
  if (await hasApp(root)) return root;
  const text = await readProjectText(root, SPEC_FILE);
  const recorded = text === undefined ? undefined : parseSpec(text).apps.find(app => app.role === 'app')?.path;
  if (recorded) {
    const folder = vscode.Uri.joinPath(root, ...recorded.split('/'));
    return await hasApp(folder) ? folder : undefined;
  }
  const found: vscode.Uri[] = [];
  for (const [name, type] of await vscode.workspace.fs.readDirectory(root)) {
    const folder = vscode.Uri.joinPath(root, name);
    if (type === vscode.FileType.Directory && !name.startsWith('.') && name !== 'node_modules' && await hasApp(folder)) found.push(folder);
  }
  return found.length === 1 ? found[0] : undefined;
}

/** Facts read from app.json, shown so the user sees what was recognised. Nothing is invented. */
function appFacts(appJson: string): { label: string; value: string }[] {
  const app = parseAppJson(appJson);
  const range = app.idRanges?.[0];
  return [
    { label: 'AL-App', value: app.name ?? L('unbekannt', 'unknown') }, { label: 'Publisher', value: app.publisher ?? L('unbekannt', 'unknown') },
    { label: 'Version', value: app.version ?? L('unbekannt', 'unknown') }, { label: 'Runtime', value: app.runtime ?? L('unbekannt', 'unknown') },
    { label: L('Objekt-ID-Bereich', 'Object ID range'), value: range ? `${range.from}–${range.to}` : L('nicht angegeben', 'not specified') }
  ];
}

interface SetupDeps {
  readonly root: vscode.Uri; readonly appJson: string; readonly bundle: BundledTemplates; readonly store: vscode.Memento; readonly logger: Logger;
  readonly recorded: ArchitectureSpec | undefined;
}

/**
 * "Projekt ergänzen" as a stepper. The decisions live in a pure reducer (core/ui/setup); this class only
 * adds what needs the machine: the project on disk, the plan, and the confirmed write.
 */
class SetupFlow implements Flow {
  private state: SetupState;
  private env: SetupEnv;
  private plan: ExistingProjectPlan | undefined;
  private working: string | undefined;
  private applying = false;
  private closed = false;
  private settle: (result: ExistingProjectResult | undefined) => void = () => undefined;
  readonly done = new Promise<ExistingProjectResult | undefined>(resolve => { this.settle = resolve; });
  private outcome: ExistingProjectResult | undefined;

  constructor(private readonly context: FlowContext, private readonly deps: SetupDeps, state: SetupState, env: SetupEnv) { this.state = state; this.env = env; }

  busy(): boolean { return this.applying; }

  render(): Page {
    const page = setupPage(this.state, this.env);
    return this.working ? { ...page, busy: this.working } : page;
  }

  /** Computes the preview for the current choices; any failure of the plan itself is shown as a blocked preview. */
  async computePlan(): Promise<void> {
    this.working = L('Vorschau wird berechnet …', 'Calculating preview …');
    this.context.refresh();
    try {
      const test: TestAppChoices | undefined = this.env.needsTestApp ? testChoices(this.state) : undefined;
      const spec = this.deps.recorded ?? this.state.spec;
      const plan = await prepareCompletion(this.deps.root, spec, this.deps.bundle, false, test);
      this.plan = plan;
      const tree = buildPreviewTree(plan);
      const blocked = tree.counts.conflict ? L('Konflikte im Plan: keine Änderungen möglich. Betroffene Pfade zuerst prüfen.', 'Conflicts in the plan: no changes possible. Check the affected paths first.') : undefined;
      const view: PlanView = { tree, openIssues: plan.openIssues, ...(blocked ? { blocked } : !tree.counts.create ? { info: L('Keine fehlenden Einträge: nichts anzulegen.', 'No missing entries: nothing to create.') } : {}) };
      this.env = { ...this.env, plan: view };
    } catch (error: unknown) {
      if (!(error instanceof NewProjectError || error instanceof TemplateValidationError)) throw error;
      this.plan = undefined;
      this.env = { ...this.env, plan: { tree: buildPreviewTree({ operations: [] }), openIssues: [], blocked: error.message } };
    } finally { this.working = undefined; this.context.refresh(); }
  }

  async onEvent(event: ClientEvent): Promise<void> {
    const before = this.state;
    const outcome = setupReduce(this.state, this.env, event);
    this.state = outcome.state;
    if (this.state.spec !== before.spec && !this.deps.recorded) {
      const needs = await wouldCreateTestApp(this.deps.root, this.state.spec);
      if (needs !== this.env.needsTestApp) this.env = { ...this.env, needsTestApp: needs };
    }
    // Changed choices make an earlier preview obsolete.
    if (this.state.spec !== before.spec || this.state.test !== before.test) { this.plan = undefined; if (this.env.plan) this.env = { ...this.env, plan: undefined }; }
    switch (outcome.effect) {
      case 'save-draft': if (this.state.mode === 'custom') await saveDraft(this.deps.store, this.state.spec); break;
      case 'enter-preview': if (!this.env.plan) await this.computePlan(); break;
      case 'close': this.context.close(); break;
      case 'restart': await this.restart(); break;
      case 'import-description': await this.importDescription(); break;
      case 'open-workspace': await this.openWorkspace(); break;
      case 'readiness': await vscode.commands.executeCommand('alAgentura.checkReadiness'); break;
      case 'apply': await this.apply(); break;
    }
  }

  private async restart(): Promise<void> {
    await clearDraft(this.deps.store);
    this.plan = undefined;
    this.state = initialSetup(newSpec(this.state.spec.name), this.deps.appJson, false, false);
    this.env = { ...this.env, plan: undefined, result: undefined };
  }

  private async importDescription(): Promise<void> {
    const source = (await vscode.window.showOpenDialog({ canSelectFiles: true, canSelectFolders: false, canSelectMany: false,
      title: L('Projektbeschreibung wählen', 'Choose project description'), filters: { Text: ['md', 'txt'] }, openLabel: L('Übernehmen', 'Apply') }))?.[0];
    if (!source) return;
    try {
      const changed = edit(this.state.spec, { description: (await readJsonSource(source, 32 * 1024)).slice(0, 8000) });
      this.state = { ...this.state, spec: changed.spec, ...(changed.error ? { error: changed.error } : {}) };
      await saveDraft(this.deps.store, this.state.spec);
    } catch (error: unknown) {
      if (!(error instanceof NewProjectError || error instanceof TypeError)) throw error;
      this.state = { ...this.state, error: L('Beschreibung muss eine kleine UTF-8-Textdatei sein.', 'The description must be a small UTF-8 text file.') };
    }
  }

  private async apply(): Promise<void> {
    const plan = this.plan;
    if (!plan || blockedReasonForRun(this.env)) return;
    this.applying = true;
    this.working = L('Fehlende Dateien werden angelegt …', 'Creating missing files …');
    this.context.refresh();
    let result: ExistingProjectResult;
    try {
      const test = this.env.needsTestApp ? testChoices(this.state) : undefined;
      const spec = this.deps.recorded ?? this.state.spec;
      // The plan that was shown is the one that is confirmed; a changed project makes this run stale instead of writing.
      result = await applyExistingProject(plan, true, () => prepareCompletion(this.deps.root, spec, this.deps.bundle, false, test));
    } finally { this.applying = false; this.working = undefined; }
    this.deps.logger.info(L(`AL-Projekt ergänzen: ${result.status}.`, `Complete AL project: ${result.status}.`));
    if (result.status === 'applied') await clearDraft(this.deps.store);
    const workspace = plan.operations.find(item => item.kind === 'file' && !item.relativePath.includes('/') && item.relativePath.endsWith('.code-workspace'));
    // The app lives in a subfolder of the project root: this window shows only the app, the workspace file shows everything.
    const needsWorkspace = result.status === 'applied' && plan.rootUri !== this.deps.root.toString() && workspace && result.createdPaths.includes(workspace.relativePath);
    const view: ResultView = { status: result.status, created: result.createdPaths.length, skipped: result.skippedPaths.length, openIssues: result.openIssues,
      ...(result.message ? { message: result.message } : {}), ...(result.failedPath ? { failedPath: result.failedPath } : {}), ...(needsWorkspace && workspace ? { workspaceFile: workspace.relativePath } : {}) };
    this.workspaceUri = needsWorkspace && workspace ? vscode.Uri.joinPath(vscode.Uri.parse(plan.rootUri), workspace.relativePath) : undefined;
    this.env = { ...this.env, result: view };
    this.state = { ...this.state, step: 'done' };
    this.outcome = result;
    this.settle(result);
    // The panel was closed while writing: the outcome must not get lost.
    if (this.closed) await presentExistingProjectResult(result);
  }

  private workspaceUri: vscode.Uri | undefined;
  private async openWorkspace(): Promise<void> {
    if (this.workspaceUri) await vscode.commands.executeCommand('vscode.openFolder', this.workspaceUri, false);
  }

  dispose(): void { this.closed = true; this.settle(this.outcome); }
}

export function registerCompleteProjectCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger, cockpit: Cockpit): vscode.Disposable {
  return vscode.commands.registerCommand(COMPLETE_PROJECT_COMMAND, async (): Promise<ExistingProjectResult | undefined> => {
    let flow: SetupFlow | undefined;
    await runCommand(logger, async () => {
      const opened = await resolveWorkspaceRoot();
      if (!opened) return;
      try {
        const root = await appFolder(opened);
        const appJson = root && await readProjectText(root, 'app.json', 1024 * 1024);
        if (!root || appJson === undefined) {
          void vscode.window.showWarningMessage(L('AL Agentura: Keine app.json gefunden. Zuerst das AL-Projekt anlegen (z. B. „AL: Go!“), seinen Ordner öffnen und „Projekt ergänzen“ erneut starten.', 'AL Agentura: No app.json found. Create the AL project first (e.g. "AL: Go!"), open its folder and start "Complete Project" again.'));
          return;
        }
        const recorded = await recordedSpec(root);
        const name = safeName(parseAppJson(appJson).name ?? root.path.split('/').filter(Boolean).at(-1) ?? L('Projekt', 'Project'));
        const draft = recorded ? undefined : readDraft(state.get(DRAFT_KEY), name, Date.now());
        const spec = recorded ?? draft ?? newSpec(name);
        const bundle = await projectTemplates(extensionUri, root);
        const needsTestApp = !recorded && await wouldCreateTestApp(root, spec);
        const env: SetupEnv = { folder: root.fsPath, appJson, facts: appFacts(appJson), recorded: recorded !== undefined, needsTestApp };
        const initial = initialSetup(spec, appJson, draft !== undefined, recorded !== undefined);
        flow = cockpit.open(context => new SetupFlow(context, { root, appJson, bundle, store: state, logger, recorded }, initial, env));
        // An already completed project starts at the preview, which has to be computed first.
        if (flow && recorded) await flow.computePlan();
      } catch (error: unknown) {
        if (!(error instanceof NewProjectError || error instanceof TemplateValidationError)) throw error;
        void vscode.window.showErrorMessage(L(`AL Agentura: Keine Dateien angelegt. ${error.message}`, `AL Agentura: No files created. ${error.message}`));
      }
    }, L('AL-Projekt ergänzen', 'Complete AL project'));
    // Resolves with the result once the files were written (or refused), or undefined when the panel was closed first.
    return flow?.done;
  });
}
