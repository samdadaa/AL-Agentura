import { ExistingDocumentationTemplates, renderExistingDocument } from './existingDocumentationTemplates';
import { normalizeModules } from './alStructure';
import { ProjectContext } from './projectModels';
import { pathKey, validateRelativePath } from './templateValidation';
import { L } from './locale';

export interface ModuleCandidate {
  readonly name: string;
  readonly relativePath: string;
  readonly sources: readonly ('directory-structure' | 'al-file-paths')[];
  readonly alFiles: readonly string[];
}
const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
const md = (value: string): string => value.replace(/[\\`*_{}\[\]<>|]/g, '\\$&');

/** Structural candidates only; neither a folder name nor a filename proves business semantics. */
export function detectModuleCandidates(context: ProjectContext): readonly ModuleCandidate[] {
  const paths = new Map<string, Set<'directory-structure' | 'al-file-paths'>>();
  const objectTypes = new Set(context.objectFolders.map(folder => pathKey(folder.objectType)));
  const add = (path: string, source: 'directory-structure' | 'al-file-paths') => {
    validateRelativePath(path);
    const sources = paths.get(path) ?? new Set();
    sources.add(source); paths.set(path, sources);
  };
  for (const folder of context.objectFolders) {
    const parent = folder.relativePath.split('/').slice(0, -1).join('/');
    if (parent && !['src', 'app'].includes(pathKey(parent))) add(parent, 'directory-structure');
  }
  for (const file of context.alFiles) {
    validateRelativePath(file);
    const parts = file.split('/');
    if (parts.length < 2) continue;
    const container = ['src', 'app'].includes(pathKey(parts[0]));
    const module = parts[container ? 1 : 0];
    if (!module || (container && parts.length < 3) || objectTypes.has(pathKey(module))) continue;
    add(container ? `${parts[0]}/${module}` : module, 'al-file-paths');
  }
  // Assign each file to its closest observed ancestor, without scanning every
  // module against every other module (large Business Central repositories).
  const filesByModule = new Map<string, string[]>();
  for (const file of context.alFiles) {
    const parts = file.split('/').slice(0, -1);
    while (parts.length) {
      const parent = parts.join('/');
      if (paths.has(parent)) {
        const files = filesByModule.get(parent) ?? [];
        files.push(file); filesByModule.set(parent, files); break;
      }
      parts.pop();
    }
  }
  return [...paths.keys()].sort(compare).map(relativePath => ({
    name: relativePath.split('/').at(-1)!, relativePath,
    sources: [...paths.get(relativePath)!].sort(compare), alFiles: (filesByModule.get(relativePath) ?? []).sort(compare)
  }));
}

export function moduleDocumentPath(module: ModuleCandidate): string {
  const path = `docs/modules/details/${module.relativePath}.md`;
  validateRelativePath(path);
  return path;
}

export function renderModuleDocumentation(context: ProjectContext, selectedPaths: readonly string[], templates: ExistingDocumentationTemplates): readonly { path: string; content: string }[] {
  const candidates = detectModuleCandidates(context);
  const selected = new Set(selectedPaths);
  if (selected.size !== selectedPaths.length || selectedPaths.some(path => !candidates.some(module => module.relativePath === path)))
    throw new Error(L('Modulauswahl enthält unbekannte oder doppelte Kandidaten.', 'The module selection contains unknown or duplicate candidates.'));
  const rows = candidates.map(module => `| ${md(module.name)} | ${md(module.relativePath)} | ${module.sources.join(', ')} | ${module.alFiles.length} | ` +
    (selected.has(module.relativePath) ? L(`[Gerüst](${moduleDocumentPath(module).slice('docs/modules/'.length).split('/').map(encodeURIComponent).join('/')}) — fachlich zu prüfen`, `[Outline](${moduleDocumentPath(module).slice('docs/modules/'.length).split('/').map(encodeURIComponent).join('/')}) — business content to be checked`) : L('Kandidat; kein Modulgerüst ausgewählt', 'Candidate; no module outline selected')) + ' |').join('\n');
  const index = renderExistingDocument(templates, 'index', { MODULE_ROWS: rows || L('Keine Modulkandidaten erkannt. Keine künstlichen Module angelegt.', 'No module candidates recognised. No artificial modules created.'), TOTAL_AL_FILES: String(context.alFiles.length) });
  const gaps = renderExistingDocument(templates, 'gaps', { APP_JSON_STATUS: context.appJsonStatus,
    ISSUES: context.issues.map(issue => `- ${md(issue.relativePath || '.')}: ${md(issue.message)}`).join('\n') });
  const discovery = renderExistingDocument(templates, 'discovery', { DISCOVERY_ENTRIES: candidates.flatMap(module => [
    `## ${md(module.relativePath)}`, L(`Quelle: ${module.sources.join(', ')}`, `Source: ${module.sources.join(', ')}`), '',
    ...(module.alFiles.length ? module.alFiles.map(file => `- ${md(file)}`) : [L('Keine direkt zugeordneten AL-Dateien; untergeordnete Kandidaten separat prüfen.', 'No directly assigned AL files; check subordinate candidates separately.')]), ''
  ]).join('\n') || L('Keine Modulkandidaten erkannt.', 'No module candidates recognised.') });
  return [{ path: 'docs/modules/INDEX.md', content: index }, { path: 'docs/modules/DISCOVERY.md', content: discovery }, { path: 'docs/GAPS.md', content: gaps },
    { path: 'AGENT_INITIALIZATION.md', content: renderExistingDocument(templates, 'initialization') },
    ...candidates.filter(module => selected.has(module.relativePath)).map(module => ({ path: moduleDocumentPath(module),
      content: renderExistingDocument(templates, 'module', { MODULE_NAME: md(module.name), MODULE_PATH: md(module.relativePath),
        MODULE_SOURCES: module.sources.join(', '), MODULE_FILES: module.alFiles.length ? module.alFiles.map(file =>
          L(`- ${md(file)} — Objekttyp, ID und Verantwortung im Code prüfen.`, `- ${md(file)} — check object type, ID and responsibility in the code.`)).join('\n') : module.sources.includes('al-file-paths') ? L('Keine direkt zugeordneten AL-Dateien; untergeordnete Kandidaten separat prüfen.', 'No directly assigned AL files; check subordinate candidates separately.') : L('Keine AL-Dateien erkannt; nur Ordnerstruktur belegt.', 'No AL files recognised; only the folder structure is proven.') })
    }))];
}

/** Explicitly requested new module scaffolds; never claim already implemented AL code. */
export function renderNewModuleDocumentation(modules: readonly string[], templates: ExistingDocumentationTemplates): readonly { path: string; content: string }[] {
  const names = normalizeModules(modules);
  const rows = names.map(name => L(`| ${md(name)} | src/${md(name)} | Gewähltes Modulgerüst | Zu prüfen | [Gerüst](details/src/${encodeURIComponent(name)}.md) — fachlich zu prüfen |`, `| ${md(name)} | src/${md(name)} | Chosen module outline | To be checked | [Outline](details/src/${encodeURIComponent(name)}.md) — business content to be checked |`)).join('\n');
  return [{ path: 'docs/modules/INDEX.md', content: renderExistingDocument(templates, 'index', {
    MODULE_ROWS: rows || L('Keine Module ausgewählt.', 'No modules selected.'), TOTAL_AL_FILES: L('Zu prüfen (Modulgerüst, keine Dateianalyse)', 'To be checked (module outline, no file analysis)')
  }) }, ...names.map(name => ({
    path: moduleDocumentPath({ name, relativePath: `src/${name}`, sources: [], alFiles: [] }),
    content: renderExistingDocument(templates, 'module', { MODULE_NAME: md(name), MODULE_PATH: md(`src/${name}`),
      MODULE_SOURCES: L('Ausdrücklich gewähltes Modulgerüst bei Projekterstellung; keine fachliche Analyse.', 'Module outline explicitly chosen at project creation; no business analysis.'),
      MODULE_FILES: L('Zu prüfen; dieses Gerüst enthält keine Aussage über vorhandene AL-Dateien.', 'To be checked; this outline says nothing about existing AL files.') })
  }))];
}
