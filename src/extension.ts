import * as vscode from 'vscode';
import { registerContextCommand, registerDriftCommand } from './commands/context';
import { watchDrift } from './commands/drift';
import { registerCompleteProjectCommand } from './commands/completeProject';
import { registerImproveProjectCommand } from './commands/improveProject';
import { registerQualityGatesCommand } from './commands/qualityGates';
import { registerReadinessCommand } from './commands/readiness';
import { registerStartCommand } from './commands/start';
import { createLogger } from './logging/logger';
import { registerSuggestionProvider } from './ui/suggestions';

export function activate(context: vscode.ExtensionContext): void {
  const logger = createLogger();
  context.subscriptions.push(
    logger,
    registerCompleteProjectCommand(context.extensionUri, context.globalState, logger),
    registerStartCommand(logger),
    registerImproveProjectCommand(context.extensionUri, logger),
    registerContextCommand(context.extensionUri, context.workspaceState, logger),
    registerDriftCommand(context.extensionUri, context.workspaceState, logger),
    watchDrift(context.extensionUri),
    registerQualityGatesCommand(context.extensionUri, logger),
    registerReadinessCommand(context.extensionUri, logger),
    registerSuggestionProvider()
  );
  logger.info('Erweiterung aktiviert.');
}
