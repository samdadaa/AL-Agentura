import * as vscode from 'vscode';
import { modularSpec, standardSpec } from '../core/architecture/presets';
import { ArchitectureSpec, parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { safeName } from '../core/architecture/upgrade';
import { parseAppJson } from '../analysis/appJson';
import { NewProjectError, parseModuleList } from '../core/newProject';
import { TemplateValidationError } from '../core/templateValidation';
import { applyExistingProject, ExistingProjectResult } from '../generation/applyExistingProject';
import { prepareCompletion } from '../generation/completeALProject';
import { Logger } from '../logging/logger';
import { loadBundledTemplates } from '../templates/bundled';
import { editArchitecture, emptySpec } from '../ui/architectureWizard';
import { confirmExistingProject, presentExistingProjectResult } from '../ui/existingProjectPreview';
import { readProjectText } from '../workspace/readText';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { clearDraft, offerDraft, saveDraft } from './draft';
import { acquireSetupLock, SETUP_BUSY } from './lock';
import { runCommand } from './runCommand';

export const COMPLETE_PROJECT_COMMAND = 'alAgentura.completeProject';

async function chooseSpec(state: vscode.Memento, name: string): Promise<ArchitectureSpec | undefined> {
  const profile = await vscode.window.showQuickPick([
    { label: 'Standard', id: 'standard' as const, description: 'Objektordner Tables, Pages, Codeunits, PermissionSets' },
    { label: 'Modular', id: 'modular' as const, description: 'Fachliche Module' },
    { label: 'Angepasste Architektur', id: 'custom' as const, description: 'Module, Fähigkeiten, Projektaufnahme, Ordner' }
  ], { title: `AL Agentura für „${name}“: Profil`, ignoreFocusOut: true });
  if (!profile) return undefined;
  if (profile.id === 'standard') return standardSpec(name);
  if (profile.id === 'modular') {
    const text = await vscode.window.showInputBox({ title: 'Module', prompt: 'Kommagetrennt; leer ist erlaubt.', ignoreFocusOut: true,
      validateInput: value => { try { parseModuleList(value); return undefined; } catch { return 'Gültige Modulnamen kommagetrennt angeben.'; } } });
    return text === undefined ? undefined : modularSpec(name, parseModuleList(text));
  }
  // Choices stored by the removed AL: Go! hand-over (development builds of 2.0) become a draft.
  const old = state.get<{ spec?: ArchitectureSpec }>('alAgentura.pendingALProject.v1')?.spec;
  if (old) { await saveDraft(state, old); await state.update('alAgentura.pendingALProject.v1', undefined); }
  const draft = await offerDraft(state, name);
  if (!draft) return undefined;
  // Technical values come from app.json, so the hub does not ask for them.
  return editArchitecture(draft.spec ?? emptySpec(name), !draft.spec, { existing: true, save: value => saveDraft(state, value) });
}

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

export function registerCompleteProjectCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(COMPLETE_PROJECT_COMMAND, async (): Promise<ExistingProjectResult | undefined> => {
    const release = acquireSetupLock();
    if (!release) { void vscode.window.showInformationMessage(SETUP_BUSY); return undefined; }
    let result: ExistingProjectResult | undefined;
    try {
      await runCommand(logger, async () => {
        const root = await resolveWorkspaceRoot();
        if (!root) return;
        const appJson = await readProjectText(root, 'app.json', 1024 * 1024);
        if (appJson === undefined) {
          void vscode.window.showWarningMessage('AL Agentura: Keine app.json gefunden. Zuerst das AL-Projekt anlegen (z. B. „AL: Go!“), seinen Ordner öffnen und den Befehl erneut ausführen.');
          return;
        }
        try {
          const recorded = await recordedSpec(root);
          const spec = recorded ?? await chooseSpec(state, safeName(parseAppJson(appJson).name ?? root.path.split('/').filter(Boolean).at(-1) ?? 'Projekt'));
          if (!spec) return;
          const bundle = await loadBundledTemplates(extensionUri);
          const refresh = () => prepareCompletion(root, spec, bundle);
          const plan = await refresh();
          const approved = await confirmExistingProject(plan);
          result = await applyExistingProject(plan, approved, refresh);
          logger.info(`AL-Projekt ergänzen: ${result.status}.`);
          if (result.status !== 'applied') { await presentExistingProjectResult(result); return; }
          await clearDraft(state);
          void vscode.window.showInformationMessage(`AL Agentura: ${result.createdPaths.length} Einträge angelegt. Weiter: Symbole laden, „AL Agent: Check Readiness“, dann docs/AGENT_START.md.`);
        } catch (error: unknown) {
          if (!(error instanceof NewProjectError || error instanceof TemplateValidationError)) throw error;
          void vscode.window.showErrorMessage(`AL Agentura: Keine Dateien angelegt. ${error.message}`);
        }
      }, 'AL-Projekt ergänzen');
      return result;
    } finally { release(); }
  });
}
