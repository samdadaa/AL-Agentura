import * as vscode from 'vscode';
import { Logger } from '../logging/logger';
import { runCommand } from './runCommand';

export const START_COMMAND = 'alAgentura.start';

/** The start point is the AL Agentura side bar: it shows status, next step and every action as a card. */
export function registerStartCommand(logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(START_COMMAND, () => runCommand(logger, async () => {
    await vscode.commands.executeCommand('workbench.view.extension.alAgentura');
  }, 'Start'));
}
