import * as vscode from 'vscode';
import { IndexedProject, indexProject } from '../analysis/indexProject';
import { assessProject } from '../core/assessment';
import { AL_EXTENSION_ID } from '../core/completion';
import { SPEC_FILE } from '../core/architecture/spec';
import { applyDocumentUpdates } from '../generation/updateDocuments';
import { showReport } from '../ui/reportView';
import { offerUpdates } from './context';
import { documentUpdates } from './drift';
import { runDoctor } from './qualityGates';
import { ADAPTERS, Adapter } from '../core/context/handoff';
import { observedSpec, planUpgrade, safeName, UpgradeDraft } from '../core/architecture/upgrade';
import { ArchitectureSpec, Feature, FEATURE_LABELS, FEATURES } from '../core/architecture/spec';
import { TemplateValidationError } from '../core/templateValidation';
import { applyExistingProject, ExistingProjectResult } from '../generation/applyExistingProject';
import { ExistingProjectPlan } from '../generation/existingProjectPlan';
import { Logger } from '../logging/logger';
import { BundledTemplates, loadBundledTemplates } from '../templates/bundled';
import { confirmExistingProject, presentExistingProjectResult } from '../ui/existingProjectPreview';
import { compareSuggestions } from '../ui/suggestions';
import { readProjectText } from '../workspace/readText';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { acquireSetupLock, SETUP_BUSY } from './lock';
import { runCommand } from './runCommand';

export const IMPROVE_PROJECT_COMMAND = 'alAgentura.improveProject';
type UpgradePlan = ExistingProjectPlan & { readonly suggestions: UpgradeDraft['suggestions'] };

export async function prepareUpgrade(root: vscode.Uri, bundle: BundledTemplates, features: readonly Feature[], modules: readonly string[],
  adapters: readonly Adapter['id'][]): Promise<UpgradePlan> {
  const project = await indexProject(root, bundle);
  if (!project.context.scanComplete) throw new TemplateValidationError('input', 'Analyse unvollständig; keine Ergänzung.');
  const spec = project.spec ?? observedSpec(project.context.appJson?.name ?? root.path.split('/').filter(Boolean).at(-1) ?? 'Projekt', project.index);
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

const REMEDIES = { improve: 'hier ergänzen', drift: 'Check Context Drift', readiness: 'Check Readiness', manual: 'selbst entscheiden' } as const;

async function assess(extensionUri: vscode.Uri, root: vscode.Uri, bundle: BundledTemplates, project: IndexedProject, spec: ArchitectureSpec) {
  const documents = await documentUpdates(root, bundle);
  // Without a local folder or a working runner the tool and symbol findings are simply left out.
  const doctor = root.scheme === 'file' ? await runDoctor(extensionUri, root.fsPath).catch(() => undefined) : undefined;
  const files = project.context.existingEntries.filter(entry => entry.kind === 'file').map(entry => entry.relativePath);
  return assessProject({ spec, index: project.index, files, alInstalled: Boolean(vscode.extensions.getExtension(AL_EXTENSION_ID)),
    ...(documents ? { documents } : {}), ...(doctor ? { doctor } : {}) });
}

/** The specification records what the project is; it changes only on request, then the documents follow. */
async function offerSpecUpdate(root: vscode.Uri, bundle: BundledTemplates, content: string, logger: Logger): Promise<void> {
  const before = await readProjectText(root, SPEC_FILE);
  if (before === undefined) return;
  const choice = await vscode.window.showWarningMessage(`AL Agentura: ${SPEC_FILE} auf die neuen Fähigkeiten und Module aktualisieren?`, { modal: true,
    detail: 'Nur diese Datei wird ersetzt. Danach werden die betroffenen Dokumente einzeln zur Auswahl angeboten.' }, 'Aktualisieren');
  if (choice !== 'Aktualisieren') return;
  const result = await applyDocumentUpdates(root, [{ path: SPEC_FILE, state: 'stale', action: 'replace', reason: 'Neue Fähigkeiten oder Module.', before, after: content }], new Date().toISOString());
  if (!result.written.length) return;
  const possible = (await documentUpdates(root, bundle))?.filter(item => ['replace', 'create', 'append'].includes(item.action)) ?? [];
  if (possible.length) await offerUpdates(root, possible, logger);
}

export function registerImproveProjectCommand(extensionUri: vscode.Uri, logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(IMPROVE_PROJECT_COMMAND, async (): Promise<ExistingProjectResult | undefined> => {
    const release = acquireSetupLock();
    if (!release) { void vscode.window.showInformationMessage(SETUP_BUSY); return undefined; }
    let result: ExistingProjectResult | undefined;
    try {
      await runCommand(logger, async () => {
        const root = await resolveWorkspaceRoot();
        if (!root) return;
        const bundle = await loadBundledTemplates(extensionUri);
        const project = await indexProject(root, bundle);
        let current: ArchitectureSpec;
        try { current = project.spec ?? observedSpec(safeName(project.context.appJson?.name ?? 'Projekt'), project.index); }
        catch (error: unknown) {
          if (!(error instanceof TemplateValidationError)) throw error;
          void vscode.window.showWarningMessage(`AL Agentura: Bestand nicht eindeutig abbildbar; nichts angelegt. ${error.message}`);
          return;
        }
        const findings = await assess(extensionUri, root, bundle, project, current);
        showReport('assessment', 'AL Agentura: Befund', [{ heading: findings.length ? 'Offene Punkte' : 'Keine offenen Punkte erkannt',
          ...(findings.length ? { columns: ['Befund', 'Grund', 'Behebung'], rows: findings.map(item => [item.title, item.reason, REMEDIES[item.remedy]]) } : { items: [] }) }]);
        const reasonFor = (feature: Feature) => findings.filter(item => item.feature === feature).map(item => item.reason).join(' ') || undefined;
        const picked = await vscode.window.showQuickPick([
          ...FEATURES.map(feature => ({ label: FEATURE_LABELS[feature], feature, adapter: undefined, picked: current.features.includes(feature),
            description: reasonFor(feature) ? 'empfohlen' : current.features.includes(feature) ? 'vorhanden' : undefined, detail: reasonFor(feature) })),
          ...ADAPTERS.map(adapter => ({ label: `Agent-Adapter: ${adapter.label}`, feature: undefined, adapter: adapter.id, picked: false, description: adapter.note }))
        ], { title: 'Projekt verbessern: Fähigkeiten', placeHolder: 'Es werden nur fehlende Dateien ergänzt; nichts wird verschoben', canPickMany: true, ignoreFocusOut: true });
        if (!picked) return;
        const input = await vscode.window.showInputBox({ title: 'Projekt verbessern: neue Module (optional)', prompt: 'Kommagetrennt; leer lässt die Modulliste unverändert', ignoreFocusOut: true });
        if (input === undefined) return;
        const modules = input.split(',').map(value => value.trim()).filter(Boolean);
        const features = picked.flatMap(item => item.feature ? [item.feature] : []);
        const adapters = picked.flatMap(item => item.adapter ? [item.adapter] : []);
        try {
          const refresh = () => prepareUpgrade(root, bundle, features, modules, adapters);
          const plan = await refresh();
          const approved = await confirmExistingProject(plan);
          result = await applyExistingProject(plan, approved, refresh);
          await presentExistingProjectResult(result);
          const specChange = plan.suggestions.find(item => item.path === SPEC_FILE);
          if (result.status === 'applied' && specChange) await offerSpecUpdate(root, bundle, specChange.content, logger);
          if (plan.suggestions.length) {
            const choice = await vscode.window.showInformationMessage(`AL Agentura: ${plan.suggestions.length} vorhandene Dateien weichen vom Vorschlag ab.`, 'Vergleichen');
            if (choice === 'Vergleichen') await compareSuggestions(root, plan.suggestions);
          }
        } catch (error: unknown) {
          if (!(error instanceof TemplateValidationError)) throw error;
          void vscode.window.showWarningMessage(`AL Agentura: Keine Dateien angelegt. ${error.message}`);
        }
      }, 'Projekt verbessern');
      return result;
    } finally { release(); }
  });
}
