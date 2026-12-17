import * as vscode from 'vscode';
import { IndexedProject, indexProject } from '../analysis/indexProject';
import { assessProject } from '../core/assessment';
import { AL_EXTENSION_ID } from '../core/completion';
import { SPEC_FILE } from '../core/architecture/spec';
import { applyDocumentUpdates } from '../generation/updateDocuments';
import { openDrift } from './context';
import { documentUpdates } from './drift';
import { runDoctor } from './qualityGates';
import { ADAPTERS, Adapter } from '../core/context/handoff';
import { observedSpec, planUpgrade, safeName, UpgradeDraft } from '../core/architecture/upgrade';
import { ArchitectureSpec, Feature } from '../core/architecture/spec';
import { TemplateValidationError } from '../core/templateValidation';
import { applyExistingProject, ExistingProjectResult } from '../generation/applyExistingProject';
import { ExistingProjectPlan } from '../generation/existingProjectPlan';
import { Logger } from '../logging/logger';
import { BundledTemplates } from '../templates/bundled';
import { projectTemplates } from '../workspace/projectLanguage';
import { presentExistingProjectResult } from '../ui/existingProjectPreview';
import { Cockpit, Flow, FlowContext } from '../ui/cockpit/panel';
import { openSuggestion } from '../ui/suggestions';
import { buildPreviewTree } from '../core/preview/tree';
import { ClientEvent, Page } from '../core/ui/model';
import { improvePage, improveReduce, ImproveEnv, ImproveState, initialImprove } from '../core/ui/improve';
import { PlanView, ResultView } from '../core/ui/setup';
import { commaList } from '../core/ui/specEdit';
import { readProjectText } from '../workspace/readText';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { runCommand } from './runCommand';
import { L } from '../core/locale';

export const IMPROVE_PROJECT_COMMAND = 'alAgentura.improveProject';
type UpgradePlan = ExistingProjectPlan & { readonly suggestions: UpgradeDraft['suggestions'] };

export async function prepareUpgrade(root: vscode.Uri, bundle: BundledTemplates, features: readonly Feature[], modules: readonly string[],
  adapters: readonly Adapter['id'][]): Promise<UpgradePlan> {
  const project = await indexProject(root, bundle);
  if (!project.context.scanComplete) throw new TemplateValidationError('input', L('Analyse unvollständig; keine Ergänzung.', 'Analysis incomplete; nothing added.'));
  const spec = project.spec ?? { ...observedSpec(project.context.appJson?.name ?? root.path.split('/').filter(Boolean).at(-1) ?? L('Projekt', 'Project'), project.index), language: bundle.architecture.language };
  const existing: Record<string, string> = {};
  const upgrade = { features, modules, adapters, hasAddIn: project.index.addIns.length > 0 };
  // Read exactly the existing files a plan could touch, to offer honest comparisons.
  const probe = planUpgrade(project.context, spec, upgrade, bundle.architecture, bundle.gitignore, existing);
  for (const operation of probe.operations) {
    if (operation.action !== 'skip' || operation.kind !== 'file') continue;
    const text = await readProjectText(root, operation.relativePath);
    if (text !== undefined) existing[operation.relativePath] = text;
  }
  const draft = planUpgrade(project.context, spec, upgrade, bundle.architecture, bundle.gitignore, existing);
  return { ...draft, rootUri: root.toString(), operations: draft.operations.map(item => ({ ...item,
    targetUri: vscode.Uri.joinPath(root, ...item.relativePath.split('/')).toString() })) };
}

async function assess(extensionUri: vscode.Uri, root: vscode.Uri, bundle: BundledTemplates, project: IndexedProject, spec: ArchitectureSpec) {
  const documents = await documentUpdates(root, bundle);
  // Without a local folder or a working runner the tool and symbol findings are simply left out.
  const doctor = root.scheme === 'file' ? await runDoctor(extensionUri, root.fsPath).catch(() => undefined) : undefined;
  const files = project.context.existingEntries.filter(entry => entry.kind === 'file').map(entry => entry.relativePath);
  return assessProject({ spec, index: project.index, files, alInstalled: Boolean(vscode.extensions.getExtension(AL_EXTENSION_ID)),
    ...(documents ? { documents } : {}), ...(doctor ? { doctor } : {}) });
}

interface ImproveDeps {
  readonly root: vscode.Uri; readonly bundle: BundledTemplates; readonly state: vscode.Memento; readonly logger: Logger; readonly cockpit: Cockpit;
}

/**
 * "Projekt verbessern" as a stepper: finding → selection → preview → run → follow-ups. Decisions live in the
 * pure reducer (core/ui/improve); this class computes the plan, writes only after the confirmed run and offers
 * the follow-up actions (compare, update specification) as inline buttons.
 */
class ImproveFlow implements Flow {
  private state: ImproveState;
  private env: ImproveEnv;
  private plan: UpgradePlan | undefined;
  private working: string | undefined;
  private applying = false;
  private closed = false;
  private outcome: ExistingProjectResult | undefined;
  private specContent: string | undefined;
  private settle: (result: ExistingProjectResult | undefined) => void = () => undefined;
  readonly done = new Promise<ExistingProjectResult | undefined>(resolve => { this.settle = resolve; });

  constructor(private readonly context: FlowContext, private readonly deps: ImproveDeps, current: ArchitectureSpec, findings: ImproveEnv['findings']) {
    this.state = initialImprove(current.features);
    this.env = { folder: deps.root.fsPath, findings, present: current.features, adapterChoices: ADAPTERS.map(item => ({ id: item.id, label: item.label, note: item.note })),
      suggestions: [], specProposal: 'none' };
  }

  busy(): boolean { return this.applying; }
  render(): Page { const page = improvePage(this.state, this.env); return this.working ? { ...page, busy: this.working } : page; }

  private async computePlan(): Promise<void> {
    this.working = L('Vorschau wird berechnet …', 'Calculating preview …');
    this.context.refresh();
    try {
      const plan = await prepareUpgrade(this.deps.root, this.deps.bundle, this.state.features, commaList(this.state.modules), this.state.adapters);
      this.plan = plan;
      const tree = buildPreviewTree(plan);
      const blocked = tree.counts.conflict ? L('Konflikte im Plan: keine Änderungen möglich. Betroffene Pfade zuerst prüfen.', 'Conflicts in the plan: no changes possible. Check the affected paths first.') : undefined;
      const view: PlanView = { tree, openIssues: plan.openIssues, ...(blocked ? { blocked } : !tree.counts.create ? { info: L('Keine fehlenden Einträge: nichts anzulegen.', 'No missing entries: nothing to create.') } : {}) };
      this.env = { ...this.env, plan: view };
    } catch (error: unknown) {
      if (!(error instanceof TemplateValidationError)) throw error;
      this.plan = undefined;
      this.env = { ...this.env, plan: { tree: buildPreviewTree({ operations: [] }), openIssues: [], blocked: error.message } };
    } finally { this.working = undefined; this.context.refresh(); }
  }

  async onEvent(event: ClientEvent): Promise<void> {
    if (event.type === 'action' && event.id.startsWith('compare:')) {
      const path = event.id.slice('compare:'.length);
      const suggestion = this.plan?.suggestions.find(item => item.path === path);
      if (suggestion) await openSuggestion(this.deps.root, suggestion.path, suggestion.content);
      return;
    }
    const before = this.state;
    const outcome = improveReduce(this.state, this.env, event);
    this.state = outcome.state;
    // Changed choices make an earlier preview obsolete.
    if (this.state.features !== before.features || this.state.adapters !== before.adapters || this.state.modules !== before.modules) { this.plan = undefined; this.env = { ...this.env, plan: undefined }; }
    switch (outcome.effect) {
      case 'enter-preview': if (!this.env.plan) await this.computePlan(); break;
      case 'close': this.context.close(); break;
      case 'readiness': await vscode.commands.executeCommand('alAgentura.checkReadiness'); break;
      case 'apply': await this.apply(); break;
      case 'update-spec': await this.updateSpec(); break;
    }
  }

  private async apply(): Promise<void> {
    const plan = this.plan;
    if (!plan) return;
    this.applying = true;
    this.working = L('Fehlende Dateien werden angelegt …', 'Creating missing files …');
    this.context.refresh();
    let result: ExistingProjectResult;
    try {
      const { root, bundle } = this.deps;
      // The plan that was shown is the one that is confirmed; a changed project makes this run stale instead of writing.
      result = await applyExistingProject(plan, true, () => prepareUpgrade(root, bundle, this.state.features, commaList(this.state.modules), this.state.adapters));
    } finally { this.applying = false; this.working = undefined; }
    this.deps.logger.info(L(`Projekt verbessern: ${result.status}.`, `Improve project: ${result.status}.`));
    const view: ResultView = { status: result.status, created: result.createdPaths.length, skipped: result.skippedPaths.length, openIssues: result.openIssues,
      ...(result.message ? { message: result.message } : {}), ...(result.failedPath ? { failedPath: result.failedPath } : {}) };
    const spec = plan.suggestions.find(item => item.path === SPEC_FILE);
    this.specContent = result.status === 'applied' && spec && (await readProjectText(this.deps.root, SPEC_FILE)) !== undefined ? spec.content : undefined;
    this.env = { ...this.env, result: view, plan: undefined, suggestions: plan.suggestions.filter(item => item.path !== SPEC_FILE).map(item => item.path),
      specProposal: this.specContent ? 'offered' : 'none' };
    this.state = { ...this.state, step: 'done' };
    this.outcome = result;
    this.settle(result);
    if (this.closed) await presentExistingProjectResult(result);
  }

  /** The specification records what the project is; it changes only on request, then the documents follow. */
  private async updateSpec(): Promise<void> {
    const { root, bundle, logger } = this.deps;
    const content = this.specContent;
    if (!content) return;
    const before = await readProjectText(root, SPEC_FILE);
    if (before === undefined) return;
    const result = await applyDocumentUpdates(root, [{ path: SPEC_FILE, state: 'stale', action: 'replace', reason: L('Neue Fähigkeiten oder Module.', 'New capabilities or modules.'), before, after: content }], new Date().toISOString());
    if (!result.written.length) return;
    this.specContent = undefined;
    this.env = { ...this.env, specProposal: 'applied' };
    this.context.refresh();
    const project = await indexProject(root, bundle);
    // The documents that follow the specification are chosen one by one on the context-check page.
    await openDrift(this.deps.cockpit, { root, bundle, project, state: this.deps.state, logger }, L(`${SPEC_FILE} ist aktualisiert. Wählen Sie, welche Dokumente nachziehen.`, `${SPEC_FILE} is updated. Choose which documents should follow.`));
  }

  dispose(): void { this.closed = true; this.settle(this.outcome); }
}

export function registerImproveProjectCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger, cockpit: Cockpit): vscode.Disposable {
  return vscode.commands.registerCommand(IMPROVE_PROJECT_COMMAND, async (): Promise<ExistingProjectResult | undefined> => {
    let flow: ImproveFlow | undefined;
    await runCommand(logger, async () => {
      const root = await resolveWorkspaceRoot();
      if (!root) return;
      const bundle = await projectTemplates(extensionUri, root);
      const project = await indexProject(root, bundle);
      let current: ArchitectureSpec;
      try { current = project.spec ?? observedSpec(safeName(project.context.appJson?.name ?? L('Projekt', 'Project')), project.index); }
      catch (error: unknown) {
        if (!(error instanceof TemplateValidationError)) throw error;
        void vscode.window.showWarningMessage(L(`AL Agentura: Bestand nicht eindeutig abbildbar; nichts angelegt. ${error.message}`, `AL Agentura: The existing project cannot be mapped unambiguously; nothing created. ${error.message}`));
        return;
      }
      const findings = await assess(extensionUri, root, bundle, project, current);
      flow = cockpit.open(context => new ImproveFlow(context, { root, bundle, state, logger, cockpit }, current, findings));
    }, L('Projekt verbessern', 'Improve project'));
    return flow?.done;
  });
}
