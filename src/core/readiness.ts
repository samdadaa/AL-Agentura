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
  'no-project': 'Kein AL-Projekt erkannt', 'al-missing': 'AL Language fehlt', 'config-pending': 'Scaffold erstellt – AL-Konfiguration ausstehend',
  'connection-pending': 'BC-Verbindung ausstehend', 'symbols-missing': 'Symbole fehlen', 'tools-missing': 'Compiler oder .NET fehlt',
  'compile-ready': 'Kompilierung bereit (Build noch nicht verifiziert)', 'build-verified': 'Build erfolgreich verifiziert', 'sandbox-ready': 'Sandbox-/Testbereit (Konfiguration; Verbindung nicht geprüft)'
};

export function parseDoctor(text: string): DoctorFacts {
  const data = JSON.parse(text) as DoctorFacts;
  if (data?.contractVersion !== 1 || !Array.isArray(data.apps) || !data.tools) throw new Error('Unerwartete Runner-Ausgabe.');
  return data;
}

export function evaluateReadiness(facts: DoctorFacts, alInstalled: boolean): Readiness {
  const at = (path: string) => (path || 'Projektordner');
  const configOpen = facts.apps.filter(app => app.appJson !== 'ok');
  const missing = facts.apps.flatMap(app => app.missingSymbols.map(name => `${at(app.path)}: ${name}`));
  const connected = facts.apps.some(app => app.launch === 'configured');
  const toolsOk = facts.tools.alc && facts.tools.dotnet;
  const checks: Check[] = [
    { title: 'Projektgerüst', state: facts.project ? 'ok' : 'open', detail: facts.project ? 'vorhanden' : 'keine al-agentura.json und keine app.json' },
    { title: 'AL Language', state: alInstalled ? 'ok' : 'open', detail: alInstalled ? facts.tools.extensionVersion ?? 'installiert' : 'nicht installiert' },
    { title: 'AL-Konfiguration', state: configOpen.length ? 'open' : 'ok', detail: configOpen.length ? configOpen.map(app => `${at(app.path)}: app.json ${app.appJson === 'missing' ? 'fehlt' : app.appJson === 'invalid' ? 'ist ungültig' : 'ist unvollständig'}`).join('; ') : 'app.json vollständig' },
    { title: 'BC-Verbindung', state: connected ? 'ok' : 'open', detail: connected ? 'launch.json ausgefüllt (Verbindung nicht geprüft)' : 'launch.json fehlt oder enthält Platzhalter' },
    { title: 'Symbole', state: configOpen.length ? 'unknown' : missing.length ? 'open' : 'ok', detail: missing.length ? missing.join(', ') : configOpen.length ? 'erst nach der AL-Konfiguration prüfbar' : 'vorhanden (Versionen prüft der Compiler)' },
    { title: 'Compiler und .NET', state: toolsOk ? 'ok' : 'open', detail: !facts.tools.alc ? 'alc nicht gefunden' : !facts.tools.dotnet ? `.NET ${facts.tools.dotnetRequired ?? ''} nicht gefunden`.replace('  ', ' ') : `gefunden; Analyzer: ${facts.tools.analyzers.join(', ') || 'keine'}` },
    { title: 'Build', state: facts.build === 'verified' ? 'ok' : 'open', detail: { verified: 'Nachweis aktuell', stale: 'Nachweis veraltet (Inhalt geändert)', failed: 'letzter Build fehlgeschlagen', none: facts.harness ? 'noch kein Nachweis' : 'kein Harness, daher kein Nachweis möglich' }[facts.build] },
    { title: 'Sandbox/Tests', state: facts.sandbox === 'configured' ? 'ok' : 'open', detail: facts.sandbox === 'configured' ? 'Testbefehl und Sandbox konfiguriert' : 'kein Testlauf in einer Sandbox konfiguriert' },
    ...(facts.templates.length ? [{ title: 'AL-Vorlagen', state: 'open' as const, detail: `${facts.templates.length} Datei(en) .al.template ohne Objekt-ID` }] : [])
  ];
  const stage: Stage = !facts.project ? 'no-project' : !alInstalled ? 'al-missing' : configOpen.length ? 'config-pending'
    : missing.length ? (connected ? 'symbols-missing' : 'connection-pending') : !toolsOk ? 'tools-missing'
    : facts.build !== 'verified' ? 'compile-ready' : facts.sandbox === 'configured' && connected ? 'sandbox-ready' : 'build-verified';
  const action = (id: ReadinessAction, label: string) => ({ id, label });
  const gates = action('run-gates', 'Quality Gates ausführen');
  const actions = {
    'no-project': [action('create-project', 'So legen Sie ein AL-Projekt an')],
    'al-missing': [action('install-al', 'AL Language installieren')],
    'config-pending': [action('complete-config', 'AL-Konfiguration herstellen')],
    'connection-pending': [action('open-launch', 'launch.json öffnen'), action('download-symbols', 'AL: Download symbols')],
    'symbols-missing': [action('download-symbols', 'AL: Download symbols')],
    'tools-missing': [action('install-al', 'AL Language prüfen')],
    'compile-ready': facts.harness ? [gates] : [action('improve', 'Harness ergänzen')],
    'build-verified': [action('open-launch', 'launch.json öffnen'), ...(facts.harness ? [gates] : [])],
    'sandbox-ready': [gates]
  }[stage];
  return { stage, title: STAGE_TITLES[stage], checks, actions };
}
