import * as vscode from 'vscode';
import { Logger } from '../logging/logger';
import { L } from '../core/locale';

export async function runCommand(logger: Logger, action: () => Promise<void>, label = 'Setup Project'): Promise<void> {
  try {
    await action();
  } catch (error: unknown) {
    if (error instanceof vscode.CancellationError) {
      logger.info(L('Befehl abgebrochen; keine Änderungen vorgenommen.', 'Command cancelled; nothing was changed.'));
      return;
    }
    // Deliberately omit exception text: it may contain paths or credentials.
    logger.error(L(`${label} konnte nicht ausgeführt werden.`, `${label} could not be run.`));
    await vscode.window.showErrorMessage(
      L(`AL Agentura: ${label} konnte nicht ausgeführt werden. `, `AL Agentura: ${label} could not be run. `) +
      L('Bitte erneut versuchen. Bei Wiederholung den Fehler mit den Schritten zur Reproduktion melden.', 'Please try again. If it happens again, report the error with the steps to reproduce it.')
    );
  }
}
