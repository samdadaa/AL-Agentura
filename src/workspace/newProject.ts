import * as vscode from 'vscode';
import { parseAppJson } from '../analysis/appJson';
import { createNewProjectDraft, NewProjectDraft, NewProjectError, NewProjectOptions, validateProjectName } from '../core/newProject';
import { createArchitectureDraft } from '../core/architecture/draft';
import { ArchitectureSpec } from '../core/architecture/spec';
import { GenerationPlan } from '../core/templateModels';
import { pathKey, unique, validateRelativePath } from '../core/templateValidation';
import { BundledTemplates } from '../templates/bundled';
import { validateRootUri } from './resolveWorkspace';
import { L } from '../core/locale';

export interface NewProjectPlan extends GenerationPlan {
  readonly parentUri: string;
  readonly name: string;
  readonly workspaceUri: string;
  readonly hasAppJson: boolean;
}

export async function statIfPresent(uri: vscode.Uri): Promise<vscode.FileStat | undefined> {
  try { return await vscode.workspace.fs.stat(uri); }
  catch (error: unknown) {
    if (error instanceof vscode.FileSystemError && error.code === 'FileNotFound') return undefined;
    throw new NewProjectError(L('Dateisystemstatus konnte nicht sicher gelesen werden; Berechtigungen und Provider prüfen.', 'The file system state could not be read safely; check permissions and provider.'));
  }
}

/** Check every provider-reported ancestor instead of following an unseen parent link. */
export async function assertDirectoryChain(uri: vscode.Uri): Promise<void> {
  validateRootUri(uri);
  const parts = uri.path.split('/').filter(Boolean);
  const drive = parts[0] && /^[A-Za-z]:$/.test(parts[0]) ? parts.shift() : undefined;
  let current = uri.with({ path: drive ? `/${drive}/` : '/' });
  const chain = [current];
  for (const part of parts) { current = vscode.Uri.joinPath(current, part); chain.push(current); }
  for (const item of chain) {
    const stat = await statIfPresent(item);
    if (!stat || !(stat.type & vscode.FileType.Directory) || (stat.type & vscode.FileType.SymbolicLink)) {
      throw new NewProjectError(L('Ziel und Eltern müssen vorhandene Verzeichnisse ohne gemeldete Symlinks sein.', 'Target and parents must be existing directories without reported symlinks.'));
    }
  }
}

export async function assertMissingChild(parent: vscode.Uri, name: string): Promise<void> {
  const children = await vscode.workspace.fs.readDirectory(parent);
  if (children.some(([child]) => pathKey(child) === pathKey(name)) || await statIfPresent(vscode.Uri.joinPath(parent, name))) {
    throw new NewProjectError(L('Das Ziel existiert bereits oder kollidiert in der Schreibweise. Bitte einen neuen Namen wählen; nichts wird ersetzt.', 'The target already exists or collides in spelling. Please choose a new name; nothing is replaced.'));
  }
}

export function validateNewProjectPlan(plan: NewProjectPlan): void {
  validateProjectName(plan.name);
  const parent = vscode.Uri.parse(plan.parentUri, true);
  validateRootUri(parent);
  const root = vscode.Uri.joinPath(parent, plan.name);
  if (root.toString() !== plan.rootUri || vscode.Uri.joinPath(root, `${plan.name}.code-workspace`).toString() !== plan.workspaceUri) {
    throw new NewProjectError(L('Neuprojektplan enthält abweichende Ziel-URIs.', 'The new project plan contains differing target URIs.'));
  }
  unique(plan.operations.map(operation => pathKey(operation.relativePath)), L('Neuprojektziele', 'New project targets'));
  for (const operation of plan.operations) {
    validateRelativePath(operation.relativePath);
    if (operation.action !== 'create' || !['file', 'directory'].includes(operation.kind) ||
        (operation.kind === 'file' && typeof operation.content !== 'string') ||
        operation.targetUri !== vscode.Uri.joinPath(root, ...operation.relativePath.split('/')).toString()) {
      throw new NewProjectError(L('Neuprojektplan enthält eine ungültige Operation.', 'The new project plan contains an invalid operation.'));
    }
  }
}

export async function preflightNewProject(plan: NewProjectPlan): Promise<void> {
  validateNewProjectPlan(plan);
  const parent = vscode.Uri.parse(plan.parentUri, true);
  if (parent.scheme !== 'file' || parent.authority) {
    throw new NewProjectError(L('Sichere Neuanlage unterstützt derzeit nur lokale file-Ziele. Remote-/Virtual-Projekte können weiterhin analysiert und geplant werden.', 'Safe creation currently supports only local file targets. Remote/virtual projects can still be analysed and planned.'));
  }
  if (vscode.workspace.fs.isWritableFileSystem(parent.scheme) === false) throw new NewProjectError(L('Gewählter Provider ist schreibgeschützt.', 'The chosen provider is read-only.'));
  await assertDirectoryChain(parent);
  await assertMissingChild(parent, plan.name);
}

/** Spec import: same link and size guards as other user-selected JSON sources. */
export async function readJsonSource(uri: vscode.Uri, maxBytes: number): Promise<string> {
  validateRootUri(uri);
  await assertDirectoryChain(vscode.Uri.joinPath(uri, '..'));
  const stat = await statIfPresent(uri);
  if (!stat || !(stat.type & vscode.FileType.File) || (stat.type & vscode.FileType.SymbolicLink) || stat.size > maxBytes) {
    throw new NewProjectError(L('Quelle muss eine lesbare, kleine Datei ohne gemeldeten Symlink sein.', 'The source must be a readable, small file without a reported symlink.'));
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(await vscode.workspace.fs.readFile(uri));
}

export async function readAppJsonSource(uri: vscode.Uri): Promise<string> {
  validateRootUri(uri);
  await assertDirectoryChain(vscode.Uri.joinPath(uri, '..'));
  const stat = await statIfPresent(uri);
  if (!stat || !(stat.type & vscode.FileType.File) || (stat.type & vscode.FileType.SymbolicLink) || stat.size > 1024 * 1024) {
    throw new NewProjectError(L('app.json-Quelle muss eine lesbare Datei ohne gemeldeten Symlink mit höchstens 1 MiB sein.', 'The app.json source must be a readable file without a reported symlink of at most 1 MiB.'));
  }
  const bytes = await vscode.workspace.fs.readFile(uri);
  if (bytes.length > 1024 * 1024) throw new NewProjectError(L('app.json-Quelle überschreitet 1 MiB.', 'The app.json source exceeds 1 MiB.'));
  // Preserve a UTF-8 BOM in the copied content; parser handles it explicitly.
  const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const metadata = parseAppJson(content);
  if (!metadata.name && !metadata.id && !metadata.runtime) throw new NewProjectError(L('Die Quelle enthält keine identifizierenden AL-Metadaten.', 'The source contains no identifying AL metadata.'));
  return content;
}

async function materialize(parent: vscode.Uri, draft: NewProjectDraft, hasAppJson: boolean): Promise<NewProjectPlan> {
  const root = vscode.Uri.joinPath(parent, draft.name);
  const plan: NewProjectPlan = { ...draft, parentUri: parent.toString(), rootUri: root.toString(),
    workspaceUri: vscode.Uri.joinPath(root, draft.workspaceFile).toString(), hasAppJson,
    operations: draft.operations.map(operation => ({ ...operation, targetUri: vscode.Uri.joinPath(root, ...operation.relativePath.split('/')).toString() })) };
  await preflightNewProject(plan);
  return plan;
}

export async function prepareNewProject(parent: vscode.Uri, options: NewProjectOptions, bundle: BundledTemplates, guide: string): Promise<NewProjectPlan> {
  validateRootUri(parent);
  const manifest = bundle.manifests.find(item => item.id === `al-${options.profile}`);
  if (!manifest) throw new NewProjectError(L('Das gewählte Strukturprofil fehlt.', 'The chosen structure profile is missing.'));
  const draft = createNewProjectDraft(options, manifest, bundle.gitignore, guide, bundle.agentDocs, bundle.existingDocs);
  return materialize(parent, draft, options.appJsonContent !== undefined || options.alConfiguration !== undefined);
}

/** Free architecture from a validated spec; same plan type and writer as the quick profiles. */
export async function prepareArchitectureProject(parent: vscode.Uri, spec: ArchitectureSpec, bundle: BundledTemplates): Promise<NewProjectPlan> {
  validateRootUri(parent);
  return materialize(parent, createArchitectureDraft(spec, bundle.architecture, bundle.gitignore), spec.apps.every(app => app.al !== undefined));
}

export async function openProjectWorkspace(workspaceUri: string): Promise<void> {
  await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.parse(workspaceUri, true), true);
}
