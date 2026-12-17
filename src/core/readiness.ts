import { L } from './locale';
/** Turns the facts of `harness/run.mjs --doctor` into stages with a next action. A file alone never counts as ready. */

export interface DoctorFacts {
  readonly contractVersion: 1;
  readonly project: boolean;
  readonly tools: { readonly extension?: string; readonly extensionVersion?: string; readonly alc: boolean; readonly dotnet: boolean; readonly dotnetRequired?: number; readonly analyzers: readonly string[] };
  readonly apps: readonly { readonly path: string; readonly appJson: 'ok' | 'missing' | 'invalid' | 'incomplete'; readonly missingSymbols: readonly string[]; readonly launch: 'configured' | 'placeholder' | 'missing' }[];
  readonly templates: readonly string[];
  readonly harness: boolean;
  readonly build: 'verified' | 'stale' | 'failed' | 'none';
  readonly sandbox: 'configured' | 'unconfigured' | 'none';
}

export type Stage = 'no-project' | 'al-missing' | 'config-pending' | 'connection-pending' | 'symbols-missing' | 'tools-missing' | 'compile-ready' | 'build-verified' | 'sandbox-ready';
export type ReadinessAction = 'create-project' | 'install-al' | 'complete-config' | 'open-launch' | 'download-symbols' | 'run-gates' | 'improve';
export interface Check { readonly title: string; readonly state: 'ok' | 'open' | 'unknown'; readonly detail: string; }
export interface Readiness {
  readonly stage: Stage;
  readonly title: string;
  readonly checks: readonly Check[];
  readonly actions: readonly { readonly id: ReadinessAction; readonly label: string }[];
}

export const STAGE_TITLES: Record<Stage, string> = {
  'no-project': L('Kein AL-Projekt erkannt', 'No AL project recognised'), 'al-missing': L('AL Language fehlt', 'AL Language missing'), 'config-pending': L('Scaffold erstellt – AL-Konfiguration ausstehend', 'Scaffold created – AL configuration pending'),
  'connection-pending': L('BC-Verbindung ausstehend', 'BC connection pending'), 'symbols-missing': L('Symbole fehlen', 'Symbols missing'), 'tools-missing': L('Compiler oder .NET fehlt', 'Compiler or .NET missing'),
  'compile-ready': L('Kompilierung bereit (Build noch nicht verifiziert)', 'Ready to compile (build not yet verified)'), 'build-verified': L('Build erfolgreich verifiziert', 'Build verified successfully'), 'sandbox-ready': L('Sandbox-/Testbereit (Konfiguration; Verbindung nicht geprüft)', 'Ready for sandbox/test (configuration; connection not checked)')
};

export function parseDoctor(text: string): DoctorFacts {
  const data = JSON.parse(text) as DoctorFacts;
  if (data?.contractVersion !== 1 || !Array.isArray(data.apps) || !data.tools) throw new Error(L('Unerwartete Runner-Ausgabe.', 'Unexpected runner output.'));
  return data;
}

export function evaluateReadiness(facts: DoctorFacts, alInstalled: boolean): Readiness {
  const at = (path: string) => (path || L('Projektordner', 'Project folder'));
  const configOpen = facts.apps.filter(app => app.appJson !== 'ok');
  const missing = facts.apps.flatMap(app => app.missingSymbols.map(name => `${at(app.path)}: ${name}`));
  const connected = facts.apps.some(app => app.launch === 'configured');
  const toolsOk = facts.tools.alc && facts.tools.dotnet;
  const checks: Check[] = [
    { title: L('Projektgerüst', 'Project outline'), state: facts.project ? 'ok' : 'open', detail: facts.project ? L('vorhanden', 'present') : L('keine al-agentura.json und keine app.json', 'no al-agentura.json and no app.json') },
    { title: 'AL Language', state: alInstalled ? 'ok' : 'open', detail: alInstalled ? facts.tools.extensionVersion ?? 'installiert' : L('nicht installiert', 'not installed') },
    { title: 'AL-Konfiguration', state: configOpen.length ? 'open' : 'ok', detail: configOpen.length ? configOpen.map(app => L(`${at(app.path)}: app.json ${app.appJson === 'missing' ? 'fehlt' : app.appJson === 'invalid' ? 'ist ungültig' : 'ist unvollständig'}`, `${at(app.path)}: app.json ${app.appJson === 'missing' ? 'is missing' : app.appJson === 'invalid' ? 'is invalid' : 'is incomplete'}`)).join('; ') : L('app.json vollständig', 'app.json complete') },
    { title: L('BC-Verbindung', 'BC connection'), state: connected ? 'ok' : 'open', detail: connected ? L('launch.json ausgefüllt (Verbindung nicht geprüft)', 'launch.json filled in (connection not checked)') : L('launch.json fehlt oder enthält Platzhalter', 'launch.json is missing or contains placeholders') },
    { title: L('Symbole', 'Symbols'), state: configOpen.length ? 'unknown' : missing.length ? 'open' : 'ok', detail: missing.length ? missing.join(', ') : configOpen.length ? L('erst nach der AL-Konfiguration prüfbar', 'can only be checked after the AL configuration') : L('vorhanden (Versionen prüft der Compiler)', 'present (versions are checked by the compiler)') },
    { title: L('Compiler und .NET', 'Compiler and .NET'), state: toolsOk ? 'ok' : 'open', detail: !facts.tools.alc ? L('alc nicht gefunden', 'alc not found') : !facts.tools.dotnet ? L(`.NET ${facts.tools.dotnetRequired ?? ''} nicht gefunden`, `.NET ${facts.tools.dotnetRequired ?? ''} not found`).replace('  ', ' ') : L(`gefunden; Analyzer: ${facts.tools.analyzers.join(', ') || 'keine'}`, `found; analyzers: ${facts.tools.analyzers.join(', ') || 'none'}`) },
    { title: 'Build', state: facts.build === 'verified' ? 'ok' : 'open', detail: { verified: L('Nachweis aktuell', 'Evidence up to date'), stale: L('Nachweis veraltet (Inhalt geändert)', 'Evidence outdated (content changed)'), failed: L('letzter Build fehlgeschlagen', 'last build failed'), none: facts.harness ? L('noch kein Nachweis', 'no evidence yet') : L('kein Harness, daher kein Nachweis möglich', 'no harness, so no evidence possible') }[facts.build] },
    { title: 'Sandbox/Tests', state: facts.sandbox === 'configured' ? 'ok' : 'open', detail: facts.sandbox === 'configured' ? L('Testbefehl und Sandbox konfiguriert', 'Test command and sandbox configured') : L('kein Testlauf in einer Sandbox konfiguriert', 'no test run in a sandbox configured') },
    ...(facts.templates.length ? [{ title: 'AL-Vorlagen', state: 'open' as const, detail: L(`${facts.templates.length} Datei(en) .al.template ohne Objekt-ID`, `${facts.templates.length} .al.template file(s) without object ID`) }] : [])
  ];
  const stage: Stage = !facts.project ? 'no-project' : !alInstalled ? 'al-missing' : configOpen.length ? 'config-pending'
    : missing.length ? (connected ? 'symbols-missing' : 'connection-pending') : !toolsOk ? 'tools-missing'
    : facts.build !== 'verified' ? 'compile-ready' : facts.sandbox === 'configured' && connected ? 'sandbox-ready' : 'build-verified';
  const action = (id: ReadinessAction, label: string) => ({ id, label });
  const gates = action('run-gates', L('Quality Gates ausführen', 'Run quality gates'));
  const actions = {
    'no-project': [action('create-project', L('So legen Sie ein AL-Projekt an', 'How to create an AL project'))],
    'al-missing': [action('install-al', L('AL Language installieren', 'Install AL Language'))],
    'config-pending': [action('complete-config', L('AL-Konfiguration herstellen', 'Set up the AL configuration'))],
    'connection-pending': [action('open-launch', L('launch.json öffnen', 'Open launch.json')), action('download-symbols', 'AL: Download symbols')],
    'symbols-missing': [action('download-symbols', 'AL: Download symbols')],
    'tools-missing': [action('install-al', L('AL Language prüfen', 'Check AL Language'))],
    'compile-ready': facts.harness ? [gates] : [action('improve', L('Harness ergänzen', 'Add harness'))],
    'build-verified': [action('open-launch', L('launch.json öffnen', 'Open launch.json')), ...(facts.harness ? [gates] : [])],
    'sandbox-ready': [gates]
  }[stage];
  return { stage, title: STAGE_TITLES[stage], checks, actions };
}
