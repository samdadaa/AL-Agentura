import * as vscode from 'vscode';
import { composeArchitecture, guidelineFiles } from '../core/architecture/generate';
import { parseSpec, SPEC_FILE } from '../core/architecture/spec';
import { AL_STANDARD_PATH } from '../core/guidelines';
import { DocumentUpdate, planDocumentUpdates } from '../core/context/update';
import { BundledTemplates, loadBundledTemplates } from '../templates/bundled';
import { readProjectText } from '../workspace/readText';
import { L } from '../core/locale';

/** Desired documentation of this project; only the rule files when there is no specification. */
export async function documentUpdates(root: vscode.Uri, bundle: BundledTemplates): Promise<readonly DocumentUpdate[] | undefined> {
  const specText = await readProjectText(root, SPEC_FILE);
  let expected = guidelineFiles(bundle.architecture);
  if (specText !== undefined) {
    try { expected = composeArchitecture(parseSpec(specText), bundle.architecture, bundle.gitignore).files.filter(file => file.path.endsWith('.md')); }
    catch { return undefined; }
  } else if (await readProjectText(root, 'AGENTS.md') === undefined && await readProjectText(root, AL_STANDARD_PATH) === undefined) return undefined;
  const actual: Record<string, string | undefined> = {};
  for (const path of new Set([...expected.map(file => file.path), 'AGENTS.md', AL_STANDARD_PATH])) actual[path] = await readProjectText(root, path);
  return planDocumentUpdates(expected, actual);
}

const DEBOUNCE = 3000;

/**
 * Background check limited to generated documentation: no index, no file of its own,
 * only a status bar hint that opens the full check.
 */
export function watchDrift(extensionUri: vscode.Uri): vscode.Disposable {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
  item.command = 'alAgentura.checkContextDrift';
  let timer: ReturnType<typeof setTimeout> | undefined, bundle: Promise<BundledTemplates> | undefined;
  const check = async () => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const enabled = vscode.workspace.getConfiguration('alAgentura').get<boolean>('context.watchDrift') !== false;
    // Without an Agentura project nothing is read beyond these two probes.
    if (!enabled || folders.length !== 1 || (await readProjectText(folders[0].uri, SPEC_FILE) === undefined &&
      await readProjectText(folders[0].uri, AL_STANDARD_PATH) === undefined)) { item.hide(); return; }
    const updates = await documentUpdates(folders[0].uri, await (bundle ||= loadBundledTemplates(extensionUri)));
    const open = updates?.filter(update => update.state === 'stale' || update.action === 'append' || update.state === 'missing').length ?? 0;
    if (!open) { item.hide(); return; }
    item.text = L(`$(warning) AL-Kontext: ${open} veraltet`, `$(warning) AL context: ${open} outdated`);
    item.tooltip = L('Erzeugte Agent-Dokumentation passt nicht mehr zum Projektstand. Klicken zum Prüfen.', 'Generated agent documentation no longer matches the project. Click to check.');
    item.show();
  };
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { void check().catch(() => item.hide()); }, DEBOUNCE);
  };
  const watcher = vscode.workspace.createFileSystemWatcher('**/{al-agentura.json,AGENTS.md,docs/**/*.md}');
  const subscriptions = [watcher.onDidCreate(schedule), watcher.onDidChange(schedule), watcher.onDidDelete(schedule)];
  schedule();
  return { dispose() { if (timer) clearTimeout(timer); subscriptions.forEach(entry => entry.dispose()); watcher.dispose(); item.dispose(); } };
}
