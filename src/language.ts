/** Imported first by the extension, so that texts built while the other modules load already use the VS Code language. */
import * as vscode from 'vscode';
import { setLanguage } from './core/locale';

const display: string | undefined = vscode.env?.language;
if (display) setLanguage(display.toLowerCase().startsWith('de') ? 'de' : 'en');
