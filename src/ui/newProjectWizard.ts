import * as vscode from 'vscode';
import { parseModuleList, validateProjectName } from '../core/newProject';
import { TemplateValidationError } from '../core/templateValidation';

export interface NewProjectSelection {
  /** Every profile is a preselection of the same architecture engine. */
  readonly architecture: 'standard' | 'modular' | 'custom' | 'import';
  readonly parent: vscode.Uri;
  readonly options: { readonly name: string; readonly modules: readonly string[] };
}
function validation(action: () => void): string | undefined {
  try { action(); return undefined; }
  catch (error: unknown) { return error instanceof TemplateValidationError ? error.message : 'Ungültige Eingabe.'; }
}

export async function newProjectWizard(): Promise<NewProjectSelection | undefined> {
  const parent = (await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false,
    title: 'Neues AL-Projekt: übergeordneten Ordner auswählen', openLabel: 'Übergeordneten Ordner wählen' }))?.[0];
  if (!parent) return undefined;
  const name = await vscode.window.showInputBox({ title: 'Neues AL-Projekt: Name', prompt: 'Ein neuer Unterordner mit diesem Namen wird vorbereitet.',
    validateInput: value => validation(() => validateProjectName(value)) });
  if (name === undefined) return undefined;
  validateProjectName(name);
  const chosen = await vscode.window.showQuickPick([
    { label: 'Standard', description: 'Objektordner Tables, Pages, Codeunits, PermissionSets – anpassbar', profile: 'standard' as const },
    { label: 'Modular', description: 'Fachliche Module mit eigenen Objektordnern – anpassbar', profile: 'modular' as const },
    { label: 'Angepasste Architektur', description: 'Beschreibung, Module, Fähigkeiten und Ordner frei festlegen', profile: 'architecture' as const },
    { label: 'Spezifikation importieren', description: 'Geprüftes al-agentura.json (z. B. von einem Agent vorbereitet)', profile: 'import' as const }
  ], { title: 'Neues AL-Projekt: Profil', placeHolder: 'Strukturprofil wählen' });
  if (!chosen) return undefined;
  const architecture = chosen.profile === 'architecture' ? 'custom' as const : chosen.profile;
  if (architecture !== 'modular') return { parent, architecture, options: { name, modules: [] } };
  const text = await vscode.window.showInputBox({ title: 'Neues AL-Projekt: Module', prompt: 'Kommagetrennt, z. B. Sales, Purchasing; leer ist erlaubt.',
    validateInput: value => validation(() => { parseModuleList(value); }) });
  if (text === undefined) return undefined;
  return { parent, architecture, options: { name, modules: parseModuleList(text) } };
}
