import { ArchitectureSpec } from '../architecture/spec';
import { L } from '../locale';

/** Matches the contract of resources/templates/v2/harness/run.mjs (version 1). */
export interface Gate {
  readonly id: string;
  readonly title: string;
  readonly type: 'builtin' | 'command' | 'manual';
  readonly required: boolean;
  readonly scope: string;
  readonly check?: string;
  readonly command?: readonly string[] | null;
  /** What a pass proves; 'text' checks never prove that AL compiles. */
  readonly kind?: 'symbols' | 'compiler' | 'analyzer' | 'test';
  readonly dependsOn?: readonly string[];
  readonly requiresPaths?: readonly string[];
  readonly timeoutSeconds?: number;
  readonly sandbox?: { readonly type: string; readonly name: string };
  readonly hint?: string;
  /** Without this a gate always applies. With `--since` the runner skips it when no changed file matches. */
  readonly appliesTo?: { readonly paths: string; readonly content?: string };
}
export interface HarnessConfig { readonly schemaVersion: 1; readonly allowedExecutables: readonly string[]; readonly gates: readonly Gate[]; }

const builtin = (id: string, title: string, scope: string, required = true): Gate => ({ id, title, type: 'builtin', check: id, required, scope });
const manual = (id: string, title: string, rules: string): Gate => ({ id, title, type: 'manual', required: true, scope: 'ControlAddIn',
  hint: L(`Nach ${rules} prüfen und in harness/evidence/manual.json mit Fingerprint festhalten.`, `Check against ${rules} and record in harness/evidence/manual.json with fingerprint.`), appliesTo: id === 'bc-permissions' ? RIGHTS_CHANGE : UI_CHANGE });

const UI_CHANGE = { paths: '^(?!(.*/)?docs/).*(\\.(js|mjs|ts|css|html?|svg|png|jpe?g|gif|woff2?|ttf)$|controladdin|bridge|(^|/)ui/)', content: '\\b(controladdin|usercontrol)\\b' };
const RIGHTS_CHANGE = { paths: `${UI_CHANGE.paths}|permission|entitlement|(^|/)app\\.json$`, content: '\\b(controladdin|usercontrol|permissionset|permissions)\\b' };
/** Everything except plain documentation: resources, layouts and settings can all break a build. */
const CODE_CHANGE = { paths: '^(?!(.*\\.(md|markdown)|(.*/)?docs/.*\\.(png|jpe?g|gif|svg|pdf|drawio)|(.*/)?LICENSE)$)' };

/** Selected capabilities decide which gates exist; nothing is configured as passing by default. */
export function gatesFor(spec: ArchitectureSpec): HarnessConfig {
  const gates: Gate[] = [
    builtin('spec', L('Spec/Struktur-Integrität', 'Spec/structure integrity'), L('Projekt', 'Project')),
    builtin('app-json', 'app.json', 'AL'),
    builtin('al-ids', L('Objekt-IDs', 'Object IDs'), 'AL'),
    builtin('dependencies', L('Abhängigkeiten', 'Dependencies'), 'AL'),
    builtin('separation', L('Trennung App/Test', 'Separation of app/test'), 'AL'),
    builtin('nested-app', L('Keine verschachtelten Apps', 'No nested apps'), 'AL'),
    builtin('naming', L('Namensregeln und Affix', 'Naming rules and affix'), 'AL'),
    builtin('guidelines', L('AL-Regeln vorhanden', 'AL rules present'), L('Projekt', 'Project')),
    builtin('references', L('Verweise und Ressourcen', 'References and resources'), L('Projekt', 'Project')),
    builtin('secrets', L('Secrets und .env', 'Secrets and .env'), L('Projekt', 'Project'))
  ];
  const interactive = spec.controlAddIn.interactive;
  const addIn = spec.features.includes('controladdin');
  if (spec.apps.some(app => app.al)) gates.push({ ...builtin('symbols', L('Symbolpakete', 'Symbol packages'), 'AL'), kind: 'symbols', appliesTo: CODE_CHANGE });
  // Test apps need the built app as a symbol package, so they come last.
  const ordered = [...spec.apps].sort((a, b) => Number(a.role === 'test') - Number(b.role === 'test'));
  const builds: string[] = [];
  for (const app of ordered) {
    const root = app.path || '.';
    const at = (file: string) => (app.path ? `${app.path}/${file}` : file);
    const test = app.role === 'test';
    const caches = [at('.alpackages'), ...(app.dependsOn?.length ? ['.output/build'] : [])].join(',');
    const compile = (folder: string) => ['dotnet', '${al:alc}', `/project:${root}`, `/packagecachepath:${caches}`, `/out:.output/${folder}/${app.id}.app`];
    const dependsOn = (app.dependsOn ?? []).map(id => `al-build-${id}`);
    const common = { type: 'command' as const, required: true, appliesTo: CODE_CHANGE, scope: `App ${app.id}`, requiresPaths: [at('app.json'), at('.alpackages')], timeoutSeconds: 900,
      hint: L('AL Language installieren und Symbole laden; „AL Agent: Check Readiness“ zeigt, was fehlt.', 'Install AL Language and download symbols; "AL Agent: Check Readiness" shows what is missing.') };
    gates.push({ ...common, id: `al-build-${app.id}`, title: `AL-Build ${app.name}`, kind: 'compiler', command: compile('build'), ...(dependsOn.length ? { dependsOn } : {}) });
    const cops = ['CodeCop', 'UICop', ...(test ? [] : spec.distribution === 'pte' ? ['PerTenantExtensionCop'] : spec.distribution === 'appsource' ? ['AppSourceCop'] : [])];
    gates.push({ ...common, id: `al-analyzers-${app.id}`, title: `AL-Analyzer ${app.name}`, kind: 'analyzer',
      command: [...compile('analysis'), `/analyzer:\${al:analyzers:${cops.join(',')}}`], dependsOn: [`al-build-${app.id}`] });
    builds.push(`al-build-${app.id}`);
  }
  if (spec.features.includes('test-app')) {
    gates.push({ id: 'al-tests', title: L('AL-Tests in Sandbox', 'AL tests in a sandbox'), type: 'command', kind: 'test', required: true, appliesTo: CODE_CHANGE, scope: 'Test-App', command: null,
      ...(builds.length ? { dependsOn: builds } : {}), sandbox: { type: 'Sandbox', name: 'YOUR_SANDBOX_NAME' }, timeoutSeconds: 1800,
      hint: L('Verifizierte Sandbox benennen und einen nachgewiesenen Testbefehl eintragen. Keine automatische Publikation.', 'Name a verified sandbox and enter a proven test command. No automatic publishing.') });
  }
  if (addIn) {
    gates.push({ ...builtin('js-syntax', 'JavaScript-Syntax', 'ControlAddIn'), timeoutSeconds: 120, appliesTo: UI_CHANGE }, { ...builtin('bridge', 'AL-JS-Bridge-Vertrag', 'ControlAddIn'), appliesTo: UI_CHANGE });
    if (spec.features.includes('ui-tests') && interactive) {
      gates.push({ id: 'ui-mock', title: L('UI-, Bridge- und CSS-Tests (Mock)', 'UI, bridge and CSS tests (mock)'), type: 'command', required: true, scope: 'ControlAddIn', appliesTo: UI_CHANGE,
        command: ['node', '--test', 'harness/ui/core.test.mjs', 'harness/ui/ui.test.mjs', 'harness/ui/css.test.mjs'], timeoutSeconds: 300 });
    }
    gates.push(manual('ui-theme', L('Theme und Kontrast', 'Theme and contrast'), 'CA-02'), manual('bc-bridge-lifecycle', L('Bridge-Lifecycle im BC-Client', 'Bridge lifecycle in the BC client'), 'CA-10'),
      manual('bc-permissions', L('Berechtigungsgrenzen', 'Permission boundaries'), 'CA-09'));
    if (interactive) {
      gates.push(manual('ui-focus-resize', L('Fokusmodus und Resize', 'Focus mode and resize'), 'CA-03'), manual('ui-navigation', L('Navigation und Scroll', 'Navigation and scroll'), 'CA-04'),
        manual('ui-filter-drilldown', L('Filter und Drilldown', 'Filter and drilldown'), 'CA-05'), manual('ui-dialogs', L('Dialog-Schutz', 'Dialog protection'), 'CA-06'),
        manual('ui-states', L('Loading/Empty/Error und Tooltips', 'Loading/empty/error and tooltips'), 'CA-07'), manual('ui-performance', L('Performance mit Testdaten', 'Performance with test data'), 'CA-08'));
    }
  } else if (spec.features.includes('ui-tests')) {
    gates.push({ id: 'ui-manual', title: L('AL-Seiten prüfen', 'Check AL pages'), type: 'manual', required: true, scope: 'UI', hint: L('Seitenabläufe im BC-Client prüfen.', 'Check page flows in the BC client.') });
  }
  return { schemaVersion: 1, allowedExecutables: ['node', 'dotnet'], gates };
}
