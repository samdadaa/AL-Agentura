import { createHash } from 'node:crypto';
import { generateLaunchJson } from '../alConfiguration';
import { GUIDELINE_IDS, guidelinePath } from '../guidelines';
import { gatesFor } from '../quality/gates';
import { agentDocuments } from './documents';
import { appJsonFiles, ArchitectureLayout, joinPath, mainApp, PlannedFile, specDirectories } from './planner';
import { ArchitectureSpec, serializeSpec, SPEC_FILE } from './spec';
import { L, language, Language, withLanguage } from '../locale';
import { markRunner } from '../quality/harnessUpdate';

export interface ArchitectureTemplates {
  readonly version: string;
  readonly files: Readonly<Record<string, string>>;
  /** Language these templates were loaded in; documents are generated in it. */
  readonly language?: Language;
}
export const TEMPLATE_FILES = ['controladdin/CONTROLADDIN_STANDARD.md', 'controladdin/BRIDGE.md', 'controladdin/addin.al', 'controladdin/addin-small.al',
  'controladdin/core.js', 'controladdin/ui.js', 'controladdin/startup.js', 'controladdin/startup-small.js', 'controladdin/workspace.css',
  'controladdin/page.al', 'controladdin/handler.al', 'controladdin/permissionset.al',
  'harness/run.mjs', 'harness/README.md', 'harness/core.test.mjs', 'harness/dom.mjs', 'harness/ui.test.mjs', 'harness/css.test.mjs', 'harness/quality.yml',
  ...GUIDELINE_IDS.map(id => `al-guidelines/${id}`)] as const;
/** Templates with German wording have an English copy under resources/templates/en; code-only files are shared. */
const ENGLISH = new Set(['controladdin/CONTROLADDIN_STANDARD.md', 'controladdin/BRIDGE.md', 'controladdin/core.js', 'controladdin/ui.js', 'controladdin/startup.js',
  'harness/README.md', 'harness/ui.test.mjs', 'harness/quality.yml']);
/** Guidelines are shipped outside the v2 folder. */
export const templateSegments = (id: string, spoken: Language = language()) => [
  ...(spoken === 'en' && (id.startsWith('al-guidelines/') || ENGLISH.has(id)) ? ['en'] : []),
  ...(id.startsWith('al-guidelines/') ? id : `v2/${id}`).split('/')];

const speaking = <T>(templates: ArchitectureTemplates, run: () => T): T => withLanguage(templates.language ?? language(), run);

export function guidelineFiles(templates: ArchitectureTemplates): readonly PlannedFile[] {
  return speaking(templates, () => GUIDELINE_IDS.map(id => ({ path: guidelinePath(id), content: marked(render(templates, `al-guidelines/${id}`)) })));
}

/** Analyzer profile per distribution; PerTenant and AppSource are mutually exclusive. */
export function analyzerSettings(distribution: ArchitectureSpec['distribution']): string {
  return JSON.stringify({ 'al.enableCodeAnalysis': true, 'al.codeAnalyzers': ['${CodeCop}', '${UICop}',
    ...(distribution === 'pte' ? ['${PerTenantExtensionCop}'] : distribution === 'appsource' ? ['${AppSourceCop}'] : [])] }, null, 2) + '\n';
}

export const GENERATED_MARKER = /^<!-- al-agentura:generated hash=([0-9a-f]{16}) -->\n/;
export const contentHash = (text: string) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
/** Records what was generated so later edits by the user stay detectable. */
export const marked = (body: string) => `<!-- al-agentura:generated hash=${contentHash(body)} -->\n${body}`;

const addInPrefix = (spec: ArchitectureSpec, length: number) => [spec.affix, mainApp(spec).name.replace(/["']/g, '')].filter(Boolean).join(' ').slice(0, length).trim();
export function addInName(spec: ArchitectureSpec): string { return `${addInPrefix(spec, 20)} Workspace`; }
/** AL names are limited to 30 characters, permission sets to 20. */
export function addInObjects(spec: ArchitectureSpec) {
  return { control: addInName(spec), page: `${addInPrefix(spec, 25)} Page`, handler: `${addInPrefix(spec, 26)} Mgt`, set: `${addInPrefix(spec, 17)} UI` };
}
export const addInBase = 'src/ControlAddIn';

/** AA0247: objects belong in a namespace (runtime 12+). Taken from app.json values, e.g. DefaultPublisher.App. */
function inNamespace(app: ArchitectureSpec['apps'][number], source: string): string {
  const clean = (value: string) => value.replace(/[^\p{L}\p{N}]/gu, '');
  const publisher = app.al ? clean(app.al.publisher) : '', name = app.al ? clean(app.al.appName) : '';
  if (!app.al || Number.parseFloat(app.al.runtime) < 12 || !publisher || !name) return source;
  return `namespace ${publisher}.${name};\n\n${source}`;
}

function render(templates: ArchitectureTemplates, id: string, values: Readonly<Record<string, string>> = {}): string {
  const source = templates.files[id];
  if (!source) throw new Error(L(`Vorlage fehlt: ${id}`, `Template missing: ${id}`));
  // The runner carries both languages; a project keeps the one it was set up in.
  const localized = id === 'harness/run.mjs' ? source.replace("const DEFAULT_LANGUAGE = 'de';", `const DEFAULT_LANGUAGE = '${language()}';`) : source;
  return localized.replace(/\{\{([A-Z_]+)\}\}/g, (match, name: string) => {
    if (!Object.hasOwn(values, name)) throw new Error(L(`Unbekannter Platzhalter ${match} in ${id}`, `Unknown placeholder ${match} in ${id}`));
    return values[name];
  });
}

/** Spec → folders and files. One authoritative source for structure, docs, gates and app.json. */
export function composeArchitecture(spec: ArchitectureSpec, templates: ArchitectureTemplates, gitignore: string): ArchitectureLayout {
  return speaking(templates, () => compose(spec, templates, gitignore));
}

function compose(spec: ArchitectureSpec, templates: ArchitectureTemplates, gitignore: string): ArchitectureLayout {
  const files: PlannedFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });
  const has = (feature: ArchitectureSpec['features'][number]) => spec.features.includes(feature);
  const main = mainApp(spec);

  add(SPEC_FILE, serializeSpec(spec));
  add('.gitignore', has('harness') ? L(`${gitignore.replace(/\n?$/, '\n')}\n# Harness-Nachweise und Build-Ausgabe\nharness/evidence/\n.output/\n`, `${gitignore.replace(/\n?$/, '\n')}\n# Harness evidence and build output\nharness/evidence/\n.output/\n`) : gitignore);
  files.push(...appJsonFiles(spec));
  files.push(...guidelineFiles(templates));
  for (const app of spec.apps) {
    add(joinPath(app.path, '.vscode/settings.json'), analyzerSettings(spec.distribution));
    if (app.al) add(joinPath(app.path, '.vscode/launch.json'), generateLaunchJson());
    // AppSourceCop checks affixes only when told which ones are registered.
    if (spec.distribution === 'appsource' && spec.affix && app.role === 'app') add(joinPath(app.path, 'AppSourceCop.json'), JSON.stringify({ mandatoryAffixes: [spec.affix] }, null, 2) + '\n');
  }
  for (const doc of agentDocuments(spec)) add(doc.path, doc.path.endsWith('.md') && doc.path !== 'TODO.md' ? marked(doc.content) : doc.content);

  if (has('controladdin')) {
    const name = addInName(spec), small = !spec.controlAddIn.interactive;
    const base = joinPath(main.path, addInBase);
    add(joinPath(base, `${name.replace(/[^\p{L}\p{N}]/gu, '')}.ControlAddIn.al`), inNamespace(main, render(templates, small ? 'controladdin/addin-small.al' : 'controladdin/addin.al', { ADDIN_NAME: name, BASE: addInBase })));
    add(joinPath(base, 'Scripts/startup.js'), render(templates, small ? 'controladdin/startup-small.js' : 'controladdin/startup.js'));
    if (!small) {
      add(joinPath(base, 'Scripts/core.js'), render(templates, 'controladdin/core.js'));
      add(joinPath(base, 'Scripts/ui.js'), render(templates, 'controladdin/ui.js'));
      // Without an ID range the AL host objects stay inert templates; IDs are never guessed.
      const names = addInObjects(spec), id = main.al ? String(main.al.idFrom) : '<OBJEKT_ID>', suffix = main.al ? '' : '.template';
      const values = { ID: id, PAGE_NAME: names.page, HANDLER_NAME: names.handler, SET_NAME: names.set, ADDIN_NAME: names.control, CAPTION: names.control };
      const file = (name: string, type: string) => joinPath(base, `${name.replace(/[^\p{L}\p{N}]/gu, '')}.${type}.al${suffix}`);
      add(file(names.page, 'Page'), inNamespace(main, render(templates, 'controladdin/page.al', values)));
      add(file(names.handler, 'Codeunit'), inNamespace(main, render(templates, 'controladdin/handler.al', values)));
      add(file(names.set, 'PermissionSet'), inNamespace(main, render(templates, 'controladdin/permissionset.al', values)));
    }
    add(joinPath(base, 'Styles/workspace.css'), render(templates, 'controladdin/workspace.css'));
    add('docs/engineering/CONTROLADDIN_STANDARD.md', render(templates, 'controladdin/CONTROLADDIN_STANDARD.md'));
    if (!small) add('docs/engineering/CONTROLADDIN_BRIDGE.md', render(templates, 'controladdin/BRIDGE.md', { ADDIN_NAME: name }));
  }

  const testApp = spec.apps.find(app => app.role === 'test');
  if (testApp?.al) {
    // AA0215: the file name follows the object name, which carries the affix.
    const name = [spec.affix, 'Runner Smoke Test'].filter(Boolean).join(' ');
    add(joinPath(testApp.path, `src/${name.replace(/ /g, '')}.Codeunit.al`), inNamespace(testApp, [
      `codeunit ${testApp.al.idFrom} "${name}"`, '{',
      '    // Smoke test only: proves that the test runner executes. It verifies no business behaviour.',
      '    Subtype = Test;', '', '    [Test]', '    procedure RunnerExecutesTests()', '    var', '        Counter: Integer;', '    begin',
      '        Counter += 1;', '        if Counter <> 1 then', "            Error('Test runner smoke check failed.');", '    end;', '}', ''].join('\n')));
  }

  if (has('harness')) {
    add('harness/run.mjs', markRunner(render(templates, 'harness/run.mjs')));
    add('harness/harness.config.json', JSON.stringify(gatesFor(spec), null, 2) + '\n');
    add('harness/README.md', marked(render(templates, 'harness/README.md')));
    if (has('ui-tests') && has('controladdin') && spec.controlAddIn.interactive) {
      const resources = `../../${joinPath(main.path, addInBase)}`;
      add('harness/ui/core.test.mjs', render(templates, 'harness/core.test.mjs', { CORE_PATH: `${resources}/Scripts/core.js` }));
      add('harness/ui/dom.mjs', render(templates, 'harness/dom.mjs'));
      add('harness/ui/ui.test.mjs', render(templates, 'harness/ui.test.mjs', { SCRIPTS: `${resources}/Scripts` }));
      add('harness/ui/css.test.mjs', render(templates, 'harness/css.test.mjs', { STYLES: `${resources}/Styles` }));
    }
    if (has('ci')) add('.github/workflows/quality.yml', render(templates, 'harness/quality.yml'));
  }

  const directories = [...specDirectories(spec)];
  if (has('translations')) directories.push(joinPath(main.path, 'Translations'));
  if (testApp) directories.push(joinPath(testApp.path, 'src'));
  return { directories: [...new Set(directories)], files };
}
