import * as vscode from 'vscode';
import { inspectProject } from '../analysis/inspectProject';
import { objectTypesFromManifest } from '../core/alStructure';
import { createArchitectureDraft, workspaceContent } from '../core/architecture/draft';
import { ArchitectureSpec } from '../core/architecture/spec';
import { classifyDesired } from '../core/existingProject';
import { completionSpec, placement, TestAppChoices } from '../core/completion';
import { stableEntries } from '../core/volatileEntries';
import { NewProjectError } from '../core/newProject';
import { BundledTemplates } from '../templates/bundled';
import { readProjectText } from '../workspace/readText';
import { ExistingProjectPlan } from './existingProjectPlan';
import { L } from '../core/locale';

/** True when the folder's parent holds nothing but this folder (hidden entries aside). */
async function parentHoldsOnly(appRoot: vscode.Uri): Promise<boolean> {
  const parent = vscode.Uri.joinPath(appRoot, '..');
  const name = appRoot.path.split('/').filter(Boolean).at(-1);
  const entries = await vscode.workspace.fs.readDirectory(parent);
  return entries.every(([child]) => child === name || child.startsWith('.'));
}

/** An earlier run already placed this app below its parent; the decision must not flip afterwards. */
async function completedBefore(appRoot: vscode.Uri, folderName: string): Promise<boolean> {
  const text = await readProjectText(vscode.Uri.joinPath(appRoot, '..'), 'al-agentura.json');
  try { return (JSON.parse(text ?? '{}') as { apps?: { path?: unknown }[] }).apps?.some(app => app.path === folderName) === true; }
  catch { return false; }
}

/** True when this run would create a test app beside the app; only then publisher and ID range are asked. */
export async function wouldCreateTestApp(appRoot: vscode.Uri, wanted: ArchitectureSpec): Promise<boolean> {
  if (!wanted.features.includes('test-app')) return false;
  const folderName = appRoot.path.split('/').filter(Boolean).at(-1) ?? 'App';
  return await completedBefore(appRoot, folderName) ? false : parentHoldsOnly(appRoot);
}

/** Additive plan around an existing AL project; its app.json and launch.json stay the only ones. */
export async function prepareCompletion(appRoot: vscode.Uri, wanted: ArchitectureSpec, bundle: BundledTemplates, nested = false, test?: TestAppChoices): Promise<ExistingProjectPlan> {
  const appJson = await readProjectText(appRoot, 'app.json', 1024 * 1024);
  if (appJson === undefined) throw new NewProjectError(L('In diesem Ordner liegt keine lesbare app.json.', 'There is no readable app.json in this folder.'));
  const folderName = appRoot.path.split('/').filter(Boolean).at(-1) ?? 'App';
  const place = placement(wanted, folderName, wanted.features.includes('test-app') &&
    (nested || await completedBefore(appRoot, folderName) || await parentHoldsOnly(appRoot)));
  const root = place.appPath ? vscode.Uri.joinPath(appRoot, '..') : appRoot;
  // A new specification records the language of the documents; an existing file is never rewritten.
  const spec = completionSpec({ ...wanted, language: wanted.language ?? bundle.architecture.language }, appJson, place, test);
  const manifest = bundle.manifests.find(item => item.id === 'al-standard');
  if (!manifest) throw new NewProjectError(L('Standardmanifest fehlt.', 'Default manifest is missing.'));
  const context = await inspectProject(root, { objectTypes: objectTypesFromManifest(manifest) });
  if (!context.scanComplete) throw new NewProjectError(L('Analyse unvollständig; nichts wird ergänzt.', 'Analysis incomplete; nothing is added.'));
  const draft = createArchitectureDraft(spec, bundle.architecture, bundle.gitignore);
  const desired = new Map<string, { kind: 'file' | 'directory'; content?: string }>();
  for (const operation of draft.operations) {
    // The AL extension owns launch.json of the app.
    if (/(^|\/)\.vscode\/launch\.json$/.test(operation.relativePath) && !operation.relativePath.startsWith('Test/')) continue;
    desired.set(operation.relativePath, { kind: operation.kind, ...(operation.content !== undefined ? { content: operation.content } : {}) });
  }
  // With the app as project root the workspace must not list it twice.
  if (!place.testApp) desired.set(draft.workspaceFile, { kind: 'file', content: workspaceContent(spec, [{ path: '.' }]) });
  // With own AL code, starter objects could collide with its IDs: deliver them as inert templates.
  const known = new Set([...desired.keys()].map(path => path.toLowerCase()));
  const ownCode = context.alFiles.some(file => !known.has(file.toLowerCase()) && !/(^|\/)HelloWorld\.al$/i.test(file));
  const present = new Set(context.existingEntries.map(entry => entry.relativePath.toLowerCase()));
  if (ownCode) {
    for (const [path, entry] of [...desired]) {
      if (!/\.al$/i.test(path) || present.has(path.toLowerCase())) continue;
      desired.delete(path);
      desired.set(`${path}.template`, entry);
    }
  }
  const operations = classifyDesired(desired, context);
  return {
    profileId: `al-project-${spec.layout}`, manifests: draft.manifests, rootUri: root.toString(),
    operations: operations.map(item => ({ ...item, targetUri: vscode.Uri.joinPath(root, ...item.relativePath.split('/')).toString() })),
    snapshot: JSON.stringify({ appJson, entries: stableEntries(context.existingEntries) }),
    options: { structure: 'preserve', modules: [], selectedModules: [] },
    // A project without own code yet may receive the starter AL sources.
    newProject: !ownCode,
    openIssues: [...place.notes, L('app.json und launch.json bleiben unverändert.', 'app.json and launch.json stay unchanged.'),
      ...(ownCode ? [L('Eigener AL-Code erkannt: Starter liegen als .al.template bei; IDs prüfen und dann umbenennen.', 'Own AL code recognised: starters are included as .al.template; check IDs and then rename.')] : []),
      L('Vorhandene AL-Dateien (z. B. HelloWorld.al) bleiben erhalten.', 'Existing AL files (e.g. HelloWorld.al) are kept.'),
      L('Symbole laden und „AL Agent: Check Readiness“ ausführen.', 'Download symbols and run "AL Agent: Check Readiness".')]
  };
}
