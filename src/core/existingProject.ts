import { stableEntries } from './volatileEntries';
import { renderExistingDocument } from './existingDocumentationTemplates';
import { renderAgentDocs } from './agentDocs';
import { renderModuleDocumentation } from './moduleDocumentation';
import { planALStructure } from './structurePlan';
import { ProjectContext } from './projectModels';
import { GenerationPlan } from './templateModels';
import { fail, pathKey, unique, validateRelativePath } from './templateValidation';
import type { BundledTemplates } from '../templates/bundled';
import { guidelineFiles } from './architecture/generate';
import { L } from './locale';

export interface ExistingProjectOptions {
  readonly structure: 'preserve' | 'standard' | 'modular' | 'bc-agent';
  readonly modules: readonly string[];
  readonly selectedModules: readonly string[];
}
export type ExistingOperation = Omit<GenerationPlan['operations'][number], 'targetUri'>;
export interface ExistingProjectDraft {
  readonly profileId: string;
  readonly manifests: GenerationPlan['manifests'];
  readonly operations: readonly ExistingOperation[];
  readonly snapshot: string;
  readonly options: ExistingProjectOptions;
  readonly openIssues: readonly string[];
}
const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

export type DesiredEntries = ReadonlyMap<string, { readonly kind: 'file' | 'directory'; readonly content?: string }>;

/** Shared additive classification: create only what is missing, never merge or replace. */
export function classifyDesired(desired: DesiredEntries, context: ProjectContext): ExistingOperation[] {
  const entries = new Map(context.existingEntries.map(entry => [pathKey(entry.relativePath), entry]));
  const operations: ExistingOperation[] = [...desired].map(([relativePath, item]) => {
    const base = { entryId: relativePath, relativePath, ...item };
    const parts = relativePath.split('/');
    for (let index = 1; index < parts.length; index++) {
      const parent = parts.slice(0, index).join('/');
      const existing = entries.get(pathKey(parent));
      if (existing && (existing.kind !== 'directory' || existing.relativePath !== parent || !existing.childrenKnown))
        return { ...base, action: 'conflict', reason: L('Elternpfad ist Datei, Symlink, unvollständig gelesen oder kollidiert in der Schreibweise.', 'The parent path is a file, a symlink, not fully read or collides in spelling.') };
    }
    const existing = entries.get(pathKey(relativePath));
    if (existing) return { ...base, action: existing.kind === item.kind && existing.relativePath === relativePath ? 'skip' : 'conflict',
      reason: existing.kind === item.kind && existing.relativePath === relativePath ? L('Vorhanden; Inhalt bleibt unverändert (kein Merge/Überschreiben).', 'Present; content stays unchanged (no merge/overwrite).') :
        L('Bestand kollidiert mit Zielart, Schreibweise oder Symlink.', 'Existing entry collides with target type, spelling or symlink.') };
    if (item.kind === 'file' && item.content === undefined) fail('input', L('Neue Datei ohne Vorlageninhalt.', 'New file without template content.'));
    return { ...base, action: 'create', reason: L('Fehlt; wird ausschließlich neu angelegt.', 'Missing; only created new.') };
  });
  const order = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
  return operations.sort((a, b) => a.relativePath.split('/').length - b.relativePath.split('/').length ||
    (a.kind === b.kind ? 0 : a.kind === 'directory' ? -1 : 1) || order(a.relativePath, b.relativePath));
}

/** Pure deterministic additive plan. Existing contents never need normalization or merging. */
export function planExistingProject(context: ProjectContext, bundle: BundledTemplates, options: ExistingProjectOptions): ExistingProjectDraft {
  if (!context.scanComplete || ['invalid', 'unknown'].includes(context.appJsonStatus))
    fail('input', L('Vollständige Analyse und eine lesbare app.json (sofern vorhanden) erforderlich.', 'A complete analysis and a readable app.json (if present) are required.'));
  if (!['preserve', 'standard', 'modular', 'bc-agent'].includes(options.structure)) fail('input', L('Unbekanntes Ergänzungsprofil.', 'Unknown completion profile.'));
  if (options.structure !== 'modular' && options.modules.length) fail('input', L('Module für neue Ordner sind nur im Modularprofil erlaubt.', 'Modules for new folders are only allowed in the modular profile.'));
  const manifest = bundle.manifests.find(item => item.id === `al-${options.structure === 'modular' ? 'modular' : 'standard'}`);
  if (!manifest) fail('input', L('Profilmanifest fehlt.', 'Profile manifest is missing.'));
  unique(context.existingEntries.map(entry => pathKey(entry.relativePath)), L('Bestandspfade', 'Existing paths'));
  context.existingEntries.forEach(entry => validateRelativePath(entry.relativePath));
  const desired = new Map<string, { kind: 'file' | 'directory'; content?: string }>();
  const desiredKeys = new Set<string>();
  const add = (path: string, kind: 'file' | 'directory', content?: string) => {
    validateRelativePath(path);
    const parts = path.split('/');
    for (let index = 1; index < parts.length; index++) {
      const parent = parts.slice(0, index).join('/');
      if (desired.get(parent)?.kind === 'file') fail('path', L('Datei als geplanter Elternpfad.', 'File as a planned parent path.'));
      desired.set(parent, { kind: 'directory' });
      desiredKeys.add(pathKey(parent));
    }
    if (desired.has(path) && desired.get(path)?.kind !== kind) fail('path', L('Widersprüchliche Zielarten.', 'Contradicting target types.'));
    desired.set(path, { kind, ...(content !== undefined ? { content } : {}) });
    desiredKeys.add(pathKey(path));
  };
  if (options.structure === 'standard' || options.structure === 'modular') {
    for (const item of planALStructure(context, manifest, { profile: options.structure, modules: options.modules }, bundle.gitignore).operations) {
      // A skipped file has no template payload; it must remain skipped even if deleted later.
      add(item.relativePath, item.kind, item.content);
    }
  } else if (options.structure !== 'bc-agent') add('.gitignore', 'file', bundle.gitignore);
  const name = context.appJson?.name ?? L('Zu prüfen', 'To be checked');
  for (const doc of renderAgentDocs(bundle.agentDocs, name)) add(doc.path, 'file', doc.content +
    (doc.path === 'GETTING_STARTED.md' ? renderExistingDocument(bundle.existingDocs, 'getting-started') : ''));
  for (const doc of guidelineFiles(bundle.architecture)) add(doc.path, 'file', doc.content);
  for (const doc of renderModuleDocumentation(context, [...options.selectedModules].sort(compare), bundle.existingDocs)) add(doc.path, 'file', doc.content);
  add('docs/PROJECT.md', 'file', renderExistingDocument(bundle.existingDocs, 'project', { OBSERVED_APP_JSON: JSON.stringify(context.appJson ?? {}, null, 2) }));
  // Surface protected AL/configuration/Markdown files too; no .al file is ever created here.
  for (const entry of context.existingEntries) {
    if (entry.kind === 'file' && !desiredKeys.has(pathKey(entry.relativePath)) &&
        (/\.(?:al|md)$/i.test(entry.relativePath) || entry.relativePath === 'app.json' || entry.relativePath.startsWith('.vscode/')))
      add(entry.relativePath, 'file');
  }
  unique([...desired.keys()].map(pathKey), L('Planziele', 'Plan targets'));
  const operations = classifyDesired(desired, context);
  return { profileId: options.structure, manifests: [{ id: manifest.id, version: manifest.version }, { id: 'existing-documentation', version: bundle.existingDocs.version }], operations,
    snapshot: JSON.stringify({ appJsonStatus: context.appJsonStatus, appJson: context.appJson,
      entries: stableEntries(context.existingEntries).sort((a, b) => compare(a.relativePath, b.relativePath)) }),
    options: { ...options, modules: [...options.modules], selectedModules: [...options.selectedModules].sort(compare) },
    openIssues: [...context.issues.map(issue => issue.message), ...(context.appJsonStatus === 'missing' ? [L('app.json fehlt; AL-Konfiguration bleibt offen.', 'app.json is missing; the AL configuration stays open.')] : []),
      L('Fachliche Modulgrenzen, Abhängigkeiten und Tests sind durch einen externen Agenten zu prüfen.', 'Business module boundaries, dependencies and tests are to be checked by an external agent.'),
      L('Vorhandene Dokumente werden bewahrt; neue Erkenntnisse nicht automatisch in diese Dateien gemischt.', 'Existing documents are preserved; new findings are not mixed into these files automatically.')] };
}
