import { classifyDesired, DesiredEntries, ExistingProjectDraft } from '../existingProject';
import { ADAPTERS, Adapter } from '../context/handoff';
import { ProjectIndex } from '../intelligence/index';
import { ProjectContext } from '../projectModels';
import { stableEntries } from '../volatileEntries';
import { pathKey, validateRelativePath } from '../templateValidation';
import { addInBase, ArchitectureTemplates, composeArchitecture, GENERATED_MARKER, marked } from './generate';
import { joinPath, mainApp, moduleFolder } from './planner';
import { ArchitectureSpec, Feature, FEATURE_LABELS, slug, SPEC_FILE, validateSpec } from './spec';
import { L, language, withLanguage } from '../locale';

export interface Upgrade {
  readonly features: readonly Feature[];
  readonly modules: readonly string[];
  readonly adapters: readonly Adapter['id'][];
  /** A ControlAddIn already exists: add rules, never a second starter. */
  readonly hasAddIn?: boolean;
}
export interface UpgradeDraft extends ExistingProjectDraft {
  /** Generated content that differs from an existing file; offered for comparison only. */
  readonly suggestions: readonly { readonly path: string; readonly content: string }[];
}

/** Drop list lines that point to a file and re-mark generated documents. */
function withoutLink(content: string, name: string): string {
  if (!content.includes(name)) return content;
  const body = content.replace(GENERATED_MARKER, '').split('\n').filter(line => !line.includes(`](`) || !line.includes(name)).join('\n');
  return GENERATED_MARKER.test(content) ? marked(body) : body;
}

/** Spec of a project that has none: only observed facts; structure stays untouched. */
export function observedSpec(name: string, index: ProjectIndex): ArchitectureSpec {
  const apps = index.apps.length > 1 && index.apps.every(app => app.path)
    ? index.apps.map(app => ({ id: slug(app.path), name: safeName(app.metadata?.name ?? app.path), path: app.path, role: /test/i.test(app.path) ? 'test' as const : 'app' as const }))
    : [];
  return validateSpec({ schemaVersion: 1, name: safeName(name), ...(apps.length ? { apps } : {}),
    ...(index.addIns.length ? { features: ['controladdin'] } : {}),
    unknowns: [L('Aus Bestand abgeleitet: Fachlogik, Modulgrenzen und Abhängigkeiten sind offen.', 'Derived from the existing project: business logic, module boundaries and dependencies are open.')] });
}
export function safeName(value: string): string {
  const cleaned = value.normalize('NFC').replace(/[^\p{L}\p{N}\p{M} ._-]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 64).replace(/[. ]+$/, '');
  return cleaned || L('Projekt', 'Project');
}

/** Adds capabilities and modules; removals are reported, never executed. */
export function deltaSpec(current: ArchitectureSpec, upgrade: Upgrade): { spec: ArchitectureSpec; removed: readonly Feature[] } {
  const features = [...new Set([...current.features, ...upgrade.features])];
  if (features.includes('ci') && !features.includes('harness')) features.push('harness');
  const names = new Set(current.modules.map(module => pathKey(module.name)));
  const modules = [...current.modules, ...upgrade.modules.filter(name => !names.has(pathKey(name)))
    .map(name => ({ id: slug(name), name, app: current.apps[0].id, layout: 'flat' as const, objectTypes: [], folders: [], dependsOn: [] }))];
  // Existing app folders are facts; a new test app gets its own folder without moving anything.
  let apps = current.apps;
  if (features.includes('test-app') && !apps.some(app => app.role === 'test')) {
    apps = [...apps, { id: 'test', name: `${current.name} Test`, path: 'test', role: 'test', dependsOn: [apps[0].id] }];
  }
  const layout = modules.length ? (current.objectTypes.length ? 'hybrid' : 'modular') : current.layout;
  // validateSpec refuses nested apps; a root app plus test folder is handled as one app for documents.
  const nested = apps.length > 1 && apps.some(app => !app.path);
  const spec = validateSpec({ ...current, layout, modules, apps: nested ? current.apps : apps, features: nested ? features.filter(f => f !== 'test-app') : features });
  return { spec, removed: current.features.filter(feature => !upgrade.features.includes(feature)) };
}

export function planUpgrade(context: ProjectContext, current: ArchitectureSpec, upgrade: Upgrade, templates: ArchitectureTemplates,
  gitignore: string, existingContent: Readonly<Record<string, string>>): UpgradeDraft {
  const { spec, removed } = deltaSpec(current, upgrade);
  const layout = composeArchitecture(spec, templates, gitignore);
  const openIssues: string[] = [];
  if (upgrade.features.includes('test-app') && !spec.features.includes('test-app'))
    openIssues.push(L('Test-App: Die App liegt im Projektstamm; eine verschachtelte Test-App wird nicht angelegt. Struktur bewusst festlegen.', 'Test app: the app lies in the project root; no nested test app is created. Decide the structure deliberately.'));
  const desired = new Map<string, { kind: 'file' | 'directory'; content?: string }>();
  const addFile = (path: string, content: string) => {
    validateRelativePath(path);
    const parts = path.split('/');
    for (let index = 1; index < parts.length; index++) desired.set(parts.slice(0, index).join('/'), { kind: 'directory' });
    desired.set(path, { kind: 'file', content });
  };
  const starter = `${joinPath(mainApp(spec).path, addInBase)}/`;
  for (const file of layout.files) {
    // Never create or touch app.json; AL sources are delivered as inert templates.
    if (/(^|\/)app\.json$/i.test(file.path)) continue;
    if (upgrade.hasAddIn && (file.path.startsWith(starter) || file.path.startsWith('harness/ui/') || file.path === 'docs/engineering/CONTROLADDIN_BRIDGE.md')) continue;
    if (/\.al$/i.test(file.path)) {
      addFile(`${file.path}.template`, file.content);
      openIssues.push(L(`${file.path}.template: nach Prüfung in eine .al-Datei umbenennen (IDs und Pfade prüfen).`, `${file.path}.template: after review rename to a .al file (check IDs and paths).`));
      continue;
    }
    let content = file.content;
    if (upgrade.hasAddIn && file.path === 'harness/harness.config.json') {
      const config = JSON.parse(content) as { gates: { id: string }[] };
      content = JSON.stringify({ ...config, gates: config.gates.filter(gate => gate.id !== 'ui-mock') }, null, 2) + '\n';
    }
    // Generated documents must not link to files this upgrade deliberately leaves out.
    if (upgrade.hasAddIn && file.path.endsWith('.md')) content = withoutLink(content, 'CONTROLADDIN_BRIDGE.md');
    addFile(file.path, content);
  }
  // Folders for explicitly requested new modules, so spec and tree agree.
  for (const module of spec.modules) {
    if (current.modules.some(item => item.id === module.id)) continue;
    addFile(`${moduleFolder(spec, module)}/.gitkeep`, '');
  }
  withLanguage(templates.language ?? language(), () => { for (const adapter of ADAPTERS) if (upgrade.adapters.includes(adapter.id)) addFile(adapter.path, adapter.content); });
  const agents = existingContent['AGENTS.md'];
  if (agents !== undefined && spec.features.includes('controladdin') && !agents.includes('CONTROLADDIN_STANDARD')) {
    withLanguage(templates.language ?? language(), () => addFile('docs/al-agentura/AGENTS_ERGAENZUNG.md', marked(L('# Ergänzung für AGENTS.md\n\nBitte in die vorhandene AGENTS.md übernehmen:\n\n', '# Addition for AGENTS.md\n\nPlease add to the existing AGENTS.md:\n\n') +
      L('> Vor UI- oder Bridge-Arbeiten ist `docs/engineering/CONTROLADDIN_STANDARD.md` verpflichtend zu lesen.\n', '> Reading `docs/engineering/CONTROLADDIN_STANDARD.md` is required before UI or bridge work.\n'))));
    openIssues.push(L('Vorhandene AGENTS.md bleibt unverändert; Verweis auf den ControlAddIn-Standard selbst übernehmen.', 'The existing AGENTS.md stays unchanged; add the reference to the ControlAddIn standard yourself.'));
  }
  // A module folder that already has content needs no placeholder.
  for (const [path] of desired) {
    if (!path.endsWith('/.gitkeep')) continue;
    const folder = `${pathKey(path.slice(0, -'/.gitkeep'.length))}/`;
    if (context.existingEntries.some(entry => pathKey(entry.relativePath).startsWith(folder))) desired.delete(path);
  }
  const operations = classifyDesired(desired as DesiredEntries, context);
  const suggestions = operations.filter(item => item.action === 'skip' && item.kind === 'file' && existingContent[item.relativePath] !== undefined &&
    item.content !== undefined && existingContent[item.relativePath] !== item.content).map(item => ({ path: item.relativePath, content: item.content! }));
  if (suggestions.some(item => item.path === '.gitignore') && spec.features.includes('harness')) openIssues.push(L('.gitignore: harness/evidence/ selbst ergänzen.', '.gitignore: add harness/evidence/ yourself.'));
  if (suggestions.some(item => item.path === SPEC_FILE)) openIssues.push(L(`${SPEC_FILE} bleibt unverändert; neue Fähigkeiten über den Vergleich übernehmen.`, `${SPEC_FILE} stays unchanged; take over new capabilities via the comparison.`));
  if (suggestions.some(item => item.path === 'harness/run.mjs')) openIssues.push(L('Neuere Harness-Fassung: über „Kontextstand prüfen“ aktualisieren.', 'Newer harness version: update it via "Check Context Drift".'));
  for (const feature of removed) openIssues.push(L(`Abgewählt: ${FEATURE_LABELS[feature]} – vorhandene Dateien werden nicht gelöscht.`, `Deselected: ${FEATURE_LABELS[feature]} – existing files are not deleted.`));
  return {
    profileId: 'upgrade', manifests: [{ id: 'architecture', version: templates.version }], operations, suggestions,
    snapshot: JSON.stringify({ entries: stableEntries(context.existingEntries), contents: existingContent }),
    options: { structure: 'preserve', modules: [], selectedModules: [] },
    openIssues: [...context.issues.map(issue => issue.message), ...openIssues, L('Vorhandene Dateien werden nicht zusammengeführt oder überschrieben.', 'Existing files are not merged or overwritten.')]
  };
}
