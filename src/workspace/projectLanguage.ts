import * as vscode from 'vscode';
import { SPEC_FILE } from '../core/architecture/spec';
import { Language, language } from '../core/locale';
import { projectLanguage } from '../core/projectLanguage';
import { BundledTemplates, loadBundledTemplates } from '../templates/bundled';
import { readProjectText } from './readText';

/** Language of the project's documents; the VS Code language only for a project that shows none. */
export async function readProjectLanguage(root: vscode.Uri): Promise<Language> {
  const [spec, tickets, agents] = await Promise.all([readProjectText(root, SPEC_FILE), readProjectText(root, 'TODO.md', 4 * 1024 * 1024), readProjectText(root, 'AGENTS.md')]);
  return projectLanguage({ ...(spec === undefined ? {} : { spec }), ...(tickets === undefined ? {} : { tickets }), ...(agents === undefined ? {} : { agents }) }) ?? language();
}

/** Templates for writing into this project. */
export async function projectTemplates(extensionUri: vscode.Uri, root: vscode.Uri): Promise<BundledTemplates> {
  return loadBundledTemplates(extensionUri, await readProjectLanguage(root));
}
