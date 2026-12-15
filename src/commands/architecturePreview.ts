import * as vscode from 'vscode';
import { createArchitectureDraft } from '../core/architecture/draft';
import { parseSpec } from '../core/architecture/spec';
import { NewProjectError } from '../core/newProject';
import { buildPreviewTree } from '../core/preview/tree';
import { TemplateValidationError } from '../core/templateValidation';
import { Logger } from '../logging/logger';
import { loadBundledTemplates } from '../templates/bundled';
import { showPlanPreview } from '../ui/planPreview';
import { readJsonSource } from '../workspace/newProject';
import { runCommand } from './runCommand';

export const PREVIEW_ARCHITECTURE_COMMAND = 'alAgentura.previewArchitecture';

/** Read-only look at what a specification would generate. */
export function registerArchitecturePreviewCommand(extensionUri: vscode.Uri, logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(PREVIEW_ARCHITECTURE_COMMAND, () => runCommand(logger, async () => {
    const source = (await vscode.window.showOpenDialog({ canSelectMany: false, filters: { JSON: ['json'] }, title: 'Architektur-Spezifikation ansehen' }))?.[0];
    if (!source) return;
    try {
      const spec = parseSpec(await readJsonSource(source, 256 * 1024));
      const bundle = await loadBundledTemplates(extensionUri);
      const draft = createArchitectureDraft(spec, bundle.architecture, bundle.gitignore);
      const operations = draft.operations.map(operation => ({ ...operation, targetUri: '' }));
      await showPlanPreview({ title: `Architektur: ${spec.name}`, target: 'Noch kein Ziel gewählt', mode: spec.layout,
        warnings: [], openIssues: spec.unknowns, tree: buildPreviewTree({ operations }) });
    } catch (error: unknown) {
      if (!(error instanceof TemplateValidationError || error instanceof NewProjectError)) throw error;
      void vscode.window.showErrorMessage(`AL Agentura: Spezifikation abgelehnt. ${error.message}`);
    }
  }, 'Architekturvorschau'));
}
