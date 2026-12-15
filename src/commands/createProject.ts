import * as vscode from 'vscode';
import { NewProjectError } from '../core/newProject';
import { TemplateValidationError } from '../core/templateValidation';
import { createNewProject, NewProjectResult } from '../generation/createNewProject';
import { Logger } from '../logging/logger';
import { loadBundledTemplates } from '../templates/bundled';
import { confirmNewProject } from '../ui/newProjectPreview';
import { presentNewProjectResult } from '../ui/newProjectResult';
import { newProjectWizard, NewProjectSelection } from '../ui/newProjectWizard';
import { modularSpec, standardSpec } from '../core/architecture/presets';
import { editArchitecture, emptySpec } from '../ui/architectureWizard';
import { parseSpec, validateSpec } from '../core/architecture/spec';
import { NewProjectPlan, prepareArchitectureProject, readJsonSource } from '../workspace/newProject';
import { runCommand } from './runCommand';
import { acquireSetupLock, SETUP_BUSY } from './lock';
import { clearDraft, offerDraft, saveDraft } from './draft';

export const CREATE_PROJECT_COMMAND = 'alAgentura.createProject';
const PROFILE_LABELS = { standard: 'Standard', modular: 'Modular', custom: 'Angepasst', import: 'Spezifikation' } as const;

export function registerCreateProjectCommand(extensionUri: vscode.Uri, logger: Logger, state?: vscode.Memento): vscode.Disposable {
  return vscode.commands.registerCommand(CREATE_PROJECT_COMMAND, async (): Promise<NewProjectResult | undefined> => {
    const release = acquireSetupLock();
    if (!release) { await vscode.window.showInformationMessage(SETUP_BUSY); return undefined; }
    let result: NewProjectResult | undefined;
    try {
      await runCommand(logger, async () => {
        const selection = await newProjectWizard();
        if (!selection) { logger.info('Neuprojekt-Wizard abgebrochen; keine Änderungen vorgenommen.'); return; }
        result = await createFromArchitecture(extensionUri, selection, logger, state);
      });
      return result;
    } finally { release(); }
  });
}

async function createFromArchitecture(extensionUri: vscode.Uri, selection: NewProjectSelection, logger: Logger,
  state?: vscode.Memento): Promise<NewProjectResult | undefined> {
  const bundle = await loadBundledTemplates(extensionUri);
  const name = selection.options.name;
  let spec = selection.architecture === 'standard' ? standardSpec(name) : selection.architecture === 'modular' ? modularSpec(name, selection.options.modules) : emptySpec(name);
  let firstRun = selection.architecture === 'custom';
  // Quick profiles go straight to the preview; "Zurück" opens the same hub as every other profile.
  let preview = selection.architecture === 'standard' || selection.architecture === 'modular';
  if (selection.architecture === 'import') {
    const source = (await vscode.window.showOpenDialog({ canSelectFiles: true, canSelectFolders: false, canSelectMany: false,
      title: 'Architektur-Spezifikation auswählen', filters: { JSON: ['json'] }, openLabel: 'Spezifikation prüfen' }))?.[0];
    if (!source) return undefined;
    try {
      const imported = parseSpec(await readJsonSource(source, 256 * 1024));
      // The name typed in this wizard is authoritative for the new folder.
      spec = validateSpec({ ...imported, name, apps: imported.apps.map(app => (app.name === imported.name ? { ...app, name } : app)) });
      firstRun = false;
    } catch (error: unknown) {
      if (!(error instanceof NewProjectError || error instanceof TemplateValidationError)) throw error;
      await vscode.window.showErrorMessage(`AL Agentura: Spezifikation abgelehnt, nichts angelegt. ${error.message}`);
      return undefined;
    }
  }
  if (selection.architecture === 'custom' && state) {
    const draft = await offerDraft(state, name);
    if (!draft) return undefined;
    if (draft.spec) { spec = draft.spec; firstRun = false; }
  }
  // Quick profiles hold nothing worth resuming.
  const save = state && selection.architecture === 'custom' ? (value: typeof spec) => saveDraft(state, value) : undefined;
  for (;;) {
    if (!preview) {
      const edited = await editArchitecture(spec, firstRun, save ? { save } : {});
      if (!edited) { logger.info('Architektur-Wizard abgebrochen; keine Änderungen vorgenommen.'); return undefined; }
      spec = edited;
      firstRun = false;
    }
    preview = false;
    let plan: NewProjectPlan;
    try { plan = await prepareArchitectureProject(selection.parent, spec, bundle); }
    catch (error: unknown) {
      if (!(error instanceof NewProjectError || error instanceof TemplateValidationError)) throw error;
      await vscode.window.showErrorMessage(`AL Agentura: Keine Projektdateien erstellt. ${error.message}`);
      continue;
    }
    // "Zurück" in the preview returns to the hub with all inputs.
    if (!await confirmNewProject(plan, `${PROFILE_LABELS[selection.architecture]} (${spec.layout})`)) continue;
    const result = await createNewProject(plan, true);
    if (result.status === 'created' && save) await clearDraft(state!);
    logger.info(result.status === 'created' ? 'Projektarchitektur angelegt.' : 'Projektarchitektur nicht vollständig angelegt; Ergebnis prüfen.');
    try { await presentNewProjectResult(result); }
    catch { logger.error('Ergebnisansicht fehlgeschlagen; Projektstatus aus der Anlage bleibt maßgeblich.'); }
    return result;
  }
}
