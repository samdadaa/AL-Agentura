import * as vscode from 'vscode';
import { registerAnalyzeExistingProjectCommand } from './commands/analyzeExistingProject';
import { registerArchitecturePreviewCommand } from './commands/architecturePreview';
import { registerContextCommand, registerDriftCommand } from './commands/context';
import { watchDrift } from './commands/drift';
import { registerCreateProjectCommand } from './commands/createProject';
import { registerCompleteProjectCommand } from './commands/completeProject';
import { registerFinOpsCommand } from './commands/finops';
import { registerImproveProjectCommand } from './commands/improveProject';
import { registerOpenProjectCommand } from './commands/openProject';
import { registerQualityGatesCommand } from './commands/qualityGates';
import { registerReadinessCommand } from './commands/readiness';
import { registerSetupCurrentProjectCommand } from './commands/setupCurrentProject';
import { registerStartCommand } from './commands/start';
import { createLogger } from './logging/logger';
import { registerSuggestionProvider } from './ui/suggestions';

export function activate(context: vscode.ExtensionContext): void {
  const logger = createLogger();
  context.subscriptions.push(
    logger,
    registerCreateProjectCommand(context.extensionUri, logger, context.globalState),
    registerCompleteProjectCommand(context.extensionUri, context.globalState, logger),
    registerAnalyzeExistingProjectCommand(context.extensionUri, logger),
    registerSetupCurrentProjectCommand(context.extensionUri, logger),
    registerOpenProjectCommand(logger),
    registerStartCommand(logger),
    registerImproveProjectCommand(context.extensionUri, logger),
    registerArchitecturePreviewCommand(context.extensionUri, logger),
    registerContextCommand(context.extensionUri, context.workspaceState, logger),
    registerDriftCommand(context.extensionUri, context.workspaceState, logger),
    watchDrift(context.extensionUri),
    registerQualityGatesCommand(context.extensionUri, logger),
    registerReadinessCommand(context.extensionUri, logger),
    registerFinOpsCommand(context.globalState, logger),
    registerSuggestionProvider()
  );
  logger.info('Erweiterung aktiviert.');
}
