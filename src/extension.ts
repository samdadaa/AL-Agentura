import './language';
import * as vscode from 'vscode';
import { Agents } from './agents/adapters';
import { registerContextCommand, registerDriftCommand } from './commands/context';
import { watchDrift } from './commands/drift';
import { registerCompleteProjectCommand } from './commands/completeProject';
import { registerImproveProjectCommand } from './commands/improveProject';
import { registerQualityGatesCommand } from './commands/qualityGates';
import { registerReadinessCommand } from './commands/readiness';
import { registerStartCommand } from './commands/start';
import { registerTicketCommands } from './commands/tickets';
import { createLogger } from './logging/logger';
import { Cockpit } from './ui/cockpit/panel';
import { HOME_VIEW, HomeView } from './ui/cockpit/sidebar';
import { registerSuggestionProvider } from './ui/suggestions';
import { L } from './core/locale';

export function activate(context: vscode.ExtensionContext): void {
  const logger = createLogger();
  const cockpit = new Cockpit(context.extensionUri, logger);
  const home = new HomeView(context.extensionUri, logger);
  const agents = new Agents();
  context.subscriptions.push(
    logger, cockpit, home,
    vscode.window.registerWebviewViewProvider(HOME_VIEW, home),
    registerCompleteProjectCommand(context.extensionUri, context.globalState, logger, cockpit),
    registerStartCommand(logger),
    registerImproveProjectCommand(context.extensionUri, context.workspaceState, logger, cockpit),
    registerContextCommand(context.extensionUri, context.workspaceState, logger, cockpit),
    registerDriftCommand(context.extensionUri, context.workspaceState, logger, cockpit),
    watchDrift(context.extensionUri),
    registerQualityGatesCommand(context.extensionUri, logger, cockpit),
    registerReadinessCommand(context.extensionUri, logger, cockpit),
    registerSuggestionProvider(),
    agents,
    ...registerTicketCommands(context.workspaceState, logger, cockpit, { extensionUri: context.extensionUri, agents })
  );
  logger.info(L('Erweiterung aktiviert.', 'Extension activated.'));
}
