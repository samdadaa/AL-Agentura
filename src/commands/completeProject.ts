import * as vscode from 'vscode';
import { modularSpec, standardSpec } from '../core/architecture/presets';
import { ArchitectureSpec, parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { proposeTestApp, TestAppChoices, validateTestApp } from '../core/completion';
import { safeName } from '../core/architecture/upgrade';
import { parseAppJson } from '../analysis/appJson';
import { NewProjectError, parseModuleList } from '../core/newProject';
import { TemplateValidationError } from '../core/templateValidation';
import { applyExistingProject, ExistingProjectResult } from '../generation/applyExistingProject';
import { prepareCompletion, wouldCreateTestApp } from '../generation/completeALProject';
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

/** Publisher and ID range of the test app are never taken silently: shown, proposed and editable. */
async function askTestApp(appJson: string): Promise<TestAppChoices | undefined | 'cancel'> {
  const proposal = proposeTestApp(appJson);
  if (!proposal) return undefined;
  const range = parseAppJson(appJson).idRanges?.[0];
  const publisher = await vscode.window.showInputBox({ title: 'Test-App: Publisher', value: proposal.publisher, ignoreFocusOut: true,
    prompt: `Publisher der Test-App (die App nutzt „${proposal.publisher}“). Bei „Default Publisher“ vor der Veröffentlichung einen echten Publisher setzen.`,
    validateInput: value => value.trim() ? (value.trim().length > 100 ? 'Höchstens 100 Zeichen.' : undefined) : 'Publisher eingeben.' });
  if (publisher === undefined) return 'cancel';
  const from = await vscode.window.showInputBox({ title: 'Test-App: Objekt-ID von', value: String(proposal.idFrom), ignoreFocusOut: true,
    prompt: `Vorschlag hinter dem Bereich der App (${range?.from}–${range?.to}); anpassbar.`,
    validateInput: value => validateTestApp({ publisher, idFrom: Number(value), idTo: Number(value) }, appJson) });
  if (from === undefined) return 'cancel';
  const to = await vscode.window.showInputBox({ title: 'Test-App: Objekt-ID bis', value: String(Math.max(proposal.idTo, Number(from))), ignoreFocusOut: true,
    validateInput: value => validateTestApp({ publisher, idFrom: Number(from), idTo: Number(value) }, appJson) });
  return to === undefined ? 'cancel' : { publisher: publisher.trim(), idFrom: Number(from), idTo: Number(to) };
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
          let test: TestAppChoices | undefined;
          if (!recorded && await wouldCreateTestApp(root, spec)) {
            const asked = await askTestApp(appJson);
            if (asked === 'cancel') return;
            test = asked;
          }
          const refresh = () => prepareCompletion(root, spec, bundle, false, test);
          const plan = await refresh();
          const approved = await confirmExistingProject(plan);
          result = await applyExistingProject(plan, approved, refresh);
          logger.info(`AL-Projekt ergänzen: ${result.status}.`);
          if (result.status !== 'applied') { await presentExistingProjectResult(result); return; }
          await clearDraft(state);
          const next = 'Weiter: Symbole laden, „AL Agent: Check Readiness“, dann docs/AGENT_START.md.';
          const workspaceFile = plan.operations.find(item => item.kind === 'file' && !item.relativePath.includes('/') && item.relativePath.endsWith('.code-workspace'));
          // The app lives in a subfolder of the project root: this window only shows the app, the project files are one level up.
          if (plan.rootUri !== root.toString() && workspaceFile && result.createdPaths.includes(workspaceFile.relativePath)) {
            const open = 'Arbeitsbereich öffnen';
            const answer = await vscode.window.showInformationMessage(
              `AL Agentura: ${result.createdPaths.length} Einträge angelegt. Dieses Fenster zeigt nur den App-Ordner. App, Test-App und Projektdateien (docs, harness, AGENTS.md) sind im Arbeitsbereich „${workspaceFile.relativePath}“ zusammen sichtbar. ${next}`, open);
            if (answer === open) await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.joinPath(vscode.Uri.parse(plan.rootUri), workspaceFile.relativePath), false);
          } else void vscode.window.showInformationMessage(`AL Agentura: ${result.createdPaths.length} Einträge angelegt. ${next}`);
        } catch (error: unknown) {
          if (!(error instanceof NewProjectError || error instanceof TemplateValidationError)) throw error;
          void vscode.window.showErrorMessage(`AL Agentura: Keine Dateien angelegt. ${error.message}`);
        }
      }, 'AL-Projekt ergänzen');
      return result;
    } finally { release(); }
  });
}
