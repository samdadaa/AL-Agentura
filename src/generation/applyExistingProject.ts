import * as vscode from 'vscode';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { NewProjectError } from '../core/newProject';
import { pathKey, unique, validateRelativePath } from '../core/templateValidation';
import { assertDirectoryChain, assertMissingChild } from '../workspace/newProject';
import { validateRootUri } from '../workspace/resolveWorkspace';
import { ExistingProjectPlan } from './existingProjectPlan';
import type { NewProjectFiles } from './createNewProject';
import { L } from '../core/locale';

export interface ExistingProjectResult {
  readonly status: 'applied' | 'cancelled' | 'blocked' | 'stale' | 'partial';
  readonly createdPaths: readonly string[];
  readonly skippedPaths: readonly string[];
  readonly openIssues: readonly string[];
  readonly failedPath?: string;
  readonly message?: string;
  readonly stagingCleanupFailed?: boolean;
}
const applying = new Set<string>();

export function validateExistingProjectPlan(plan: ExistingProjectPlan): void {
  const root = vscode.Uri.parse(plan.rootUri, true);
  validateRootUri(root);
  unique(plan.operations.map(item => pathKey(item.relativePath)), L('Planziele', 'Plan targets'));
  for (const item of plan.operations) {
    validateRelativePath(item.relativePath);
    if (!['create', 'skip', 'conflict'].includes(item.action) || !['file', 'directory'].includes(item.kind) ||
        item.targetUri !== vscode.Uri.joinPath(root, ...item.relativePath.split('/')).toString() ||
        (item.action === 'create' && item.kind === 'file' && (typeof item.content !== 'string' ||
          (!plan.newProject && /\.al$/i.test(item.relativePath)) || ['app.json', '.vscode/launch.json'].includes(pathKey(item.relativePath)))))
      throw new NewProjectError(L('Ungültiger Bestandsplan; keine AL- oder Konfigurationsdateien erzeugen.', 'Invalid plan for the existing project; no AL or configuration files are generated.'));
  }
}

/** Confirmation is explicit; refresh must rebuild from the live project and the same bundled data. */
export async function applyExistingProject(plan: ExistingProjectPlan, approved: boolean,
  refresh: () => Promise<ExistingProjectPlan>, files: NewProjectFiles = vscode.workspace.fs): Promise<ExistingProjectResult> {
  const createdPaths: string[] = [], skippedPaths = plan.operations.filter(item => item.action === 'skip').map(item => item.relativePath);
  const base = { createdPaths, skippedPaths, openIssues: plan.openIssues };
  if (approved !== true) return { ...base, status: 'cancelled' };
  const key = pathKey(plan.rootUri);
  if (applying.has(key)) return { ...base, status: 'blocked', message: L('Für dieses Projekt läuft bereits eine Ergänzung.', 'A completion is already running for this project.') };
  applying.add(key);
  let staging: vscode.Uri | undefined, failedPath = '.';
  let cleanupFailed = false;
  let result: ExistingProjectResult;
  try {
    validateExistingProjectPlan(plan);
    const root = vscode.Uri.parse(plan.rootUri, true);
    if (root.scheme !== 'file' || root.authority || vscode.workspace.fs.isWritableFileSystem(root.scheme) === false)
      throw new NewProjectError(L('Sicheres Schreiben ist auf native lokale file-Ziele begrenzt; Analyse und Vorschau unterstützen weitere Provider.', 'Safe writing is limited to native local file targets; analysis and preview support further providers.'));
    await assertDirectoryChain(root);
    // No target writes or scratch allocation before the complete refreshed comparison.
    const current = await refresh();
    validateExistingProjectPlan(current);
    if (JSON.stringify(current) !== JSON.stringify(plan)) return { ...base, status: 'stale',
      message: L('Projektbestand oder Plan hat sich seit der Vorschau geändert. Vorschau erneut öffnen und prüfen.', 'The project or the plan has changed since the preview. Open the preview again and check.') };
    if (plan.operations.some(item => item.action === 'conflict')) return { ...base, status: 'blocked', message: L('Konflikte im Plan; keine Dateien angelegt.', 'Conflicts in the plan; no files created.') };
    const creates = plan.operations.filter(item => item.action === 'create');
    if (creates.length) staging = vscode.Uri.file(await mkdtemp(join(tmpdir(), 'al-agentura-existing-')));
    for (const [index, item] of creates.entries()) {
      failedPath = item.relativePath;
      const target = vscode.Uri.parse(item.targetUri, true);
      const parent = vscode.Uri.joinPath(target, '..');
      await assertDirectoryChain(parent);
      await assertMissingChild(parent, item.relativePath.split('/').at(-1)!);
      if (item.kind === 'directory') {
        await files.createDirectory(target);
        createdPaths.push(item.relativePath);
        await assertDirectoryChain(target);
      } else {
        const source = vscode.Uri.joinPath(staging!, String(index));
        const bytes = new TextEncoder().encode(item.content!);
        await files.writeFile(source, bytes);
        // Native same-provider copy is required: VS Code's cross-provider fallback is unsafe.
        await files.copy(source, target, { overwrite: false });
        createdPaths.push(item.relativePath);
        const info = await files.stat(target);
        if (info.type !== vscode.FileType.File) throw new NewProjectError(L('Neue Datei wurde durch einen anderen Eintrag ersetzt.', 'A new file was replaced by another entry.'));
        const actual = await files.readFile(target);
        if (actual.length !== bytes.length || actual.some((value, offset) => value !== bytes[offset]))
          throw new NewProjectError(L('Neue Datei wurde nicht vollständig geschrieben oder zwischenzeitlich verändert.', 'A new file was not written completely or was changed in the meantime.'));
      }
    }
    result = { ...base, status: 'applied' };
  } catch (error: unknown) {
    result = { ...base, status: createdPaths.length ? 'partial' : 'blocked', failedPath,
      message: error instanceof NewProjectError ? error.message : L('Dateizugriff oder erneute Analyse fehlgeschlagen; Bestand und Berechtigungen prüfen.', 'File access or renewed analysis failed; check the project and permissions.') };
  } finally {
    if (staging) {
      try { await files.delete(staging, { recursive: true, useTrash: false }); }
      catch { cleanupFailed = true; }
    }
    applying.delete(key);
  }
  return cleanupFailed ? { ...result, status: createdPaths.length ? 'partial' : 'blocked', stagingCleanupFailed: true,
    message: L(`${result.message ?? ''} Temporäre Extension-Dateien konnten nicht bereinigt werden.`, `${result.message ?? ''} Temporary extension files could not be cleaned up.`).trim() } : result;
}
