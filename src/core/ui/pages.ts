import { ContextPackage, describeContext } from '../context/package';
import { DocumentUpdate } from '../context/update';
import { Ticket } from '../context/ticket';
import { GateReport, GateResult, GateStatus, sortedResults } from '../quality/report';
import { Readiness, Stage } from '../readiness';
import { Action, Block, Cell, Page, Step, Tone } from './model';
import { L } from '../locale';

/* ---------- Readiness ---------- */
const STAGE_TONE: Record<Stage, Tone> = {
  'no-project': 'warn', 'al-missing': 'warn', 'config-pending': 'warn', 'connection-pending': 'warn', 'symbols-missing': 'warn', 'tools-missing': 'warn',
  'compile-ready': 'info', 'build-verified': 'ok', 'sandbox-ready': 'ok'
};
const CHECK_TONE: Record<string, Tone> = { ok: 'ok', open: 'warn', unknown: 'muted' };
const CHECK_WORD: Record<string, string> = { ok: L('erfüllt', 'fulfilled'), open: L('offen', 'open'), unknown: L('unbekannt', 'unknown') };

export function readinessPage(readiness: Readiness, folder: string): Page {
  const actions: Action[] = readiness.actions.map((action, index) => ({ id: action.id, label: action.label, ...(index === 0 ? { kind: 'primary' as const } : {}) }));
  actions.push({ id: 'recheck', label: L('Erneut prüfen', 'Check again'), icon: 'refresh' });
  return {
    id: 'readiness', title: L('Bereitschaft', 'Readiness'), subtitle: L(`Ordner: ${folder}`, `Folder: ${folder}`), icon: 'check',
    blocks: [
      { kind: 'callout', tone: STAGE_TONE[readiness.stage], title: readiness.title, text: L('Stand der Entwicklungsbereitschaft. Rechnerische Prüfung der Dateien; eine BC-Verbindung wird nicht aufgebaut.', 'State of development readiness. A computed check of the files; no BC connection is established.') },
      { kind: 'table', columns: [L('Prüfpunkt', 'Check point'), L('Stand', 'State'), L('Befund', 'Finding')], rows: readiness.checks.map(check => [check.title, { text: CHECK_WORD[check.state], tone: CHECK_TONE[check.state] }, check.detail]) }
    ],
    actions
  };
}

/* ---------- Quality Gates ---------- */
const GATE_TONE: Record<GateStatus, Tone> = { pass: 'ok', fail: 'error', blocked: 'warn', skipped: 'muted', cancelled: 'muted', not_applicable: 'muted' };
const GATE_WORD: Record<GateStatus, string> = { pass: L('bestanden', 'passed'), fail: L('fehlgeschlagen', 'failed'), blocked: L('blockiert', 'blocked'), skipped: L('übersprungen', 'skipped'), cancelled: L('abgebrochen', 'cancelled'), not_applicable: L('nicht anwendbar', 'not applicable') };
const KINDS: Record<string, string> = { text: L('Textprüfung', 'Text check'), symbols: L('Symbole', 'Symbols'), compiler: 'Compiler', analyzer: 'Analyzer', test: 'Tests', command: L('Befehl', 'Command'), manual: L('manuell', 'manual') };

export function gatesConfirmPage(folder: string, commands: readonly string[], note?: string): Page {
  return {
    id: 'gates', title: 'Quality Gates', subtitle: L('Prüfungen des Projekts ausführen', 'Run the checks of the project'), icon: 'shield',
    blocks: [
      { kind: 'callout', tone: 'warn', title: L('Programme aus dem Projekt werden ausgeführt', 'Programs from the project are executed'), text: L('Nur ausführen, wenn Sie diesem Projekt vertrauen. Die Prüfungen laufen mit den Rechten dieses VS Code.', 'Run only if you trust this project. The checks run with the rights of this VS Code.') },
      ...(note ? [{ kind: 'callout' as const, tone: 'info' as const, title: L('Hinweis', 'Note'), text: note }] : []),
      { kind: 'facts', rows: [{ label: L('Ordner', 'Folder'), value: folder }] },
      commands.length ? { kind: 'code', title: L('Befehle aus harness/harness.config.json', 'Commands from harness/harness.config.json'), text: commands.join('\n') } : { kind: 'text', text: L('Das Projekt definiert keine eigenen Befehle; es laufen nur die eingebauten Prüfungen.', 'The project defines no own commands; only the built-in checks run.'), tone: 'muted' }
    ],
    actions: [
      { id: 'run', label: L('Ausführen', 'Run'), kind: 'primary', icon: 'play' },
      { id: 'run-evidence', label: L('Ausführen und Nachweis speichern', 'Run and save evidence'), icon: 'file' },
      { id: 'close', label: L('Abbrechen', 'Cancel') }
    ]
  };
}

export function gatesRunningPage(folder: string): Page {
  return { id: 'gates', title: 'Quality Gates', subtitle: folder, icon: 'shield', blocks: [], actions: [], busy: L('Quality Gates laufen … Abbrechen über die Fortschrittsanzeige unten rechts.', 'Quality gates are running … Cancel via the progress notification at the bottom right.') };
}

export function gatesResultPage(report: GateReport): Page {
  const results = sortedResults(report);
  const count = (status: GateStatus) => results.filter(item => item.status === status).length;
  const chips: Cell[] = (['pass', 'fail', 'blocked', 'skipped', 'cancelled', 'not_applicable'] as const).filter(status => count(status) > 0).map(status => ({ text: `${count(status)} ${GATE_WORD[status]}`, tone: GATE_TONE[status] }));
  const withFile = results.map((result, index) => ({ result, index })).filter(item => item.result.file && item.result.status !== 'pass');
  const note = (result: GateResult) => [result.reason, result.status === 'pass' ? undefined : result.next].filter(Boolean).join(' · ');
  const missing = report.notExecutedRequired?.length ? report.notExecutedRequired : undefined;
  const blocks: Block[] = [
    { kind: 'callout', tone: report.status === 'pass' ? 'ok' : report.status === 'fail' ? 'error' : 'warn',
      title: { pass: L('Alle ausgeführten Pflichtprüfungen bestanden', 'All executed required checks passed'), fail: L('Mindestens eine Prüfung ist fehlgeschlagen', 'At least one check failed'), blocked: L('Prüfungen sind blockiert', 'Checks are blocked'), cancelled: L('Abgebrochen', 'Cancelled') }[report.status],
      text: L(`Stand ${report.date}. Bestanden bedeutet nur: die ausgeführten Prüfungen haben nichts gefunden.`, `As of ${report.date}. Passed only means: the executed checks found nothing.`) },
    { kind: 'chips', chips },
    ...(missing ? [{ kind: 'callout' as const, tone: 'warn' as const, title: L(`${missing.length} Pflichtprüfungen nicht ausgeführt`, `${missing.length} required checks not executed`), text: missing.join(', ') }] : []),
    { kind: 'table', columns: [L('Stand', 'State'), L('Prüfung', 'Check'), L('Art', 'Type'), L('Pflicht', 'Required'), L('Hinweis', 'Note')], rows: results.map(result => [{ text: GATE_WORD[result.status], tone: GATE_TONE[result.status] },
      result.id, result.kind ? KINDS[result.kind] ?? result.kind : '–', result.required ? L('Pflicht', 'Required') : 'optional', note(result)]) },
    ...(withFile.length ? [{ kind: 'cards' as const, cards: withFile.map(item => ({ id: `open:${item.index}`, icon: 'open' as const, title: L(`Öffnen: ${item.result.file}`, `Open: ${item.result.file}`), text: item.result.id })) }] : [])
  ];
  return { id: 'gates-result', title: L('Quality Gates: Ergebnis', 'Quality gates: result'), icon: 'shield', blocks, actions: [{ id: 'again', label: L('Erneut ausführen', 'Run again'), icon: 'refresh', kind: 'primary' }, { id: 'close', label: L('Schließen', 'Close') }] };
}

/* ---------- Kontextpaket ---------- */
const CONTEXT_STEPS = [['tickets', 'Tickets'], ['modules', L('Module', 'Modules')], ['result', L('Paket', 'Package')]] as const;
const contextSteps = (current: typeof CONTEXT_STEPS[number][0]): Step[] => CONTEXT_STEPS.map(([id, title], index) =>
  ({ id, title, state: id === current ? 'current' : index < CONTEXT_STEPS.findIndex(item => item[0] === current) ? 'done' : 'todo' }));

export function contextTicketsPage(tickets: readonly Ticket[], selected: readonly string[], file = 'TODO.md'): Page {
  return {
    id: 'context-tickets', title: L('Kontextpaket', 'Context package'), subtitle: L('Schritt 1 von 3: Welche Tickets soll der Agent bearbeiten?', 'Step 1 of 3: Which tickets should the agent work on?'), icon: 'package', steps: contextSteps('tickets'),
    blocks: [
      { kind: 'text', text: L('Das Paket enthält nur die gewählten Tickets und den dazu passenden Projektkontext. Auch viele Tickets lassen sich mit einem Klick wählen.', 'The package contains only the chosen tickets and the matching project context. Many tickets can also be chosen with one click.'), tone: 'muted' },
      { kind: 'multi', id: 'tickets', label: L(`Tickets aus ${file} (${tickets.length})`, `Tickets from ${file} (${tickets.length})`), selectAll: L('Alle Tickets auswählen', 'Select all tickets'),
        options: tickets.map(ticket => ({ id: ticket.id, label: ticket.id, hint: ticket.title, selected: selected.includes(ticket.id) })) }
    ],
    actions: [{ id: 'next', label: L(`Weiter${selected.length ? ` (${selected.length} gewählt)` : ''}`, `Continue${selected.length ? ` (${selected.length} selected)` : ''}`), kind: 'primary', disabled: !selected.length, ...(selected.length ? {} : { reason: L('Mindestens ein Ticket wählen.', 'Select at least one ticket.') }) }, { id: 'close', label: L('Abbrechen', 'Cancel') }]
  };
}

export function contextModulesPage(options: readonly { id: string; label: string }[], selected: readonly string[], ticketLabel: string): Page {
  return {
    id: 'context-modules', title: L('Kontextpaket', 'Context package'), subtitle: L(`Schritt 2 von 3: Betroffene Module für ${ticketLabel}`, `Step 2 of 3: Affected modules for ${ticketLabel}`), icon: 'package', steps: contextSteps('modules'),
    blocks: options.length
      ? [{ kind: 'multi', id: 'modules', label: L('Betroffene Module', 'Affected modules'), help: L('Vorgewählt sind die Module, die in den Tickets genannt werden.', 'The modules named in the tickets are preselected.'), selectAll: L('Alle Module', 'All modules'), options: options.map(option => ({ id: option.id, label: option.label, selected: selected.includes(option.id) })) }]
      : [{ kind: 'text', text: L('Es wurden keine Module erkannt. Das Paket enthält den allgemeinen Projektkontext.', 'No modules were recognised. The package contains the general project context.'), tone: 'muted' }],
    actions: [{ id: 'create', label: L('Paket erzeugen', 'Generate package'), kind: 'primary', icon: 'package' }, { id: 'back', label: L('Zurück', 'Back') }]
  };
}

export function contextResultPage(value: ContextPackage, ticketLabel: string, copied?: 'package' | 'prompt'): Page {
  const lists: Block[] = [
    { kind: 'list', title: L('Enthalten', 'Included'), items: value.included.length ? value.included : ['–'] },
    ...(value.omitted.length ? [{ kind: 'list' as const, title: L('Ausgelassen', 'Omitted'), items: value.omitted.map(item => ({ text: `${item.path}: ${item.reason}`, tone: 'warn' as const })) }] : []),
    ...(value.missing.length ? [{ kind: 'list' as const, title: L('Fehlend', 'Missing'), items: value.missing.map(text => ({ text, tone: 'warn' as const })) }] : []),
    ...(value.warnings.length ? [{ kind: 'list' as const, title: L('Warnungen', 'Warnings'), items: value.warnings.map(text => ({ text, tone: 'warn' as const })) }] : [])
  ];
  return {
    id: 'context-result', title: L('Kontextpaket', 'Context package'), subtitle: L(`Schritt 3 von 3: ${ticketLabel}`, `Step 3 of 3: ${ticketLabel}`), icon: 'package', steps: contextSteps('result'),
    blocks: [
      ...(copied ? [{ kind: 'callout' as const, tone: 'ok' as const, title: L('In die Zwischenablage kopiert', 'Copied to the clipboard'), text: copied === 'package' ? L('Das vollständige Paket ist kopiert. Fügen Sie es Ihrem Agenten ein.', 'The complete package is copied. Paste it into your agent.') : L('Der kurze Prompt ist kopiert. Der Agent liest die Projektdateien selbst.', 'The short prompt is copied. The agent reads the project files itself.') }] : []),
      { kind: 'list', title: L('Umfang', 'Size'), items: describeContext(value) },
      { kind: 'group', title: L('Inhalt des Pakets', 'Content of the package'), summary: L(`${value.included.length} Quellen`, `${value.included.length} sources`), blocks: lists },
      { kind: 'group', title: L('Paket ansehen', 'View package'), summary: 'Text', blocks: [{ kind: 'code', text: value.text }] }
    ],
    actions: [
      { id: 'copy-prompt', label: L('Kurzen Agent-Prompt kopieren', 'Copy short agent prompt'), kind: 'primary', icon: 'copy' },
      { id: 'copy-package', label: L('Vollständiges Paket kopieren', 'Copy complete package'), icon: 'copy' },
      { id: 'restart', label: L('Neues Paket', 'New package') }, { id: 'close', label: L('Schließen', 'Close') }
    ]
  };
}

/* ---------- Kontextstand ---------- */
export interface DriftData {
  readonly updates: readonly DocumentUpdate[] | undefined;
  readonly packages: readonly string[];
  readonly unlisted: readonly string[];
  readonly issues: readonly string[];
  /** Paths selected for update. */
  readonly selected: readonly string[];
  readonly message?: string;
}
const DOC_STATE: Record<string, { text: string; tone: Tone }> = {
  replace: { text: L('veraltet, aktualisierbar', 'outdated, can be updated'), tone: 'warn' }, create: { text: L('fehlt', 'missing'), tone: 'warn' }, append: { text: L('Verweis auf AL-Regeln fehlt', 'Reference to AL rules missing'), tone: 'warn' },
  conflict: { text: L('manuell bearbeitet (Konflikt)', 'edited by hand (conflict)'), tone: 'error' }, keep: { text: L('aktuell', 'up to date'), tone: 'ok' }
};
const ACTION_WORD: Record<string, string> = { replace: L('aktualisieren', 'update'), create: L('neu anlegen', 'create'), append: L('Abschnitt anhängen', 'Append section') };
/** Updates the interface can write: everything except conflicts and files that stay. */
export const writable = (item: DocumentUpdate) => ['replace', 'create', 'append'].includes(item.action);

export function driftPage(data: DriftData): Page {
  const possible = (data.updates ?? []).filter(writable);
  // Conflicts are only compared; opt-in updates are compared before they are chosen.
  const compared = (data.updates ?? []).filter(item => item.action === 'conflict' || (item.optIn && item.action === 'replace'));
  const chosen = data.selected.filter(path => possible.some(item => item.path === path));
  const blocks: Block[] = [
    ...(data.message ? [{ kind: 'callout' as const, tone: 'ok' as const, title: L('Erledigt', 'Done'), text: data.message }] : []),
    data.updates
      ? { kind: 'table', columns: [L('Datei', 'File'), L('Stand', 'State'), L('Grund', 'Reason')], rows: data.updates.map(item => [item.path, item.action === 'keep' && item.state === 'unmanaged' ? { text: L('eigene Datei (geschützt)', 'own file (protected)'), tone: 'muted' as const } : DOC_STATE[item.action], item.reason]) }
      : { kind: 'callout', tone: 'info', text: L('Keine lesbare al-agentura.json und keine AGENTS.md: kein Soll-Vergleich möglich.', 'No readable al-agentura.json and no AGENTS.md: no target comparison possible.') },
    { kind: 'list', title: L('Kontextpakete', 'Context packages'), items: data.packages.length ? data.packages.map(text => ({ text, tone: text.endsWith(L(': aktuell', ': up to date')) ? 'ok' as const : 'warn' as const })) : [L('Noch keine Pakete erzeugt.', 'No packages generated yet.')] },
    ...(data.unlisted.length ? [{ kind: 'list' as const, title: L('Module im Code, aber nicht in al-agentura.json', 'Modules in the code but not in al-agentura.json'), items: data.unlisted }] : []),
    ...(data.issues.length ? [{ kind: 'list' as const, title: L('Hinweise aus der Analyse', 'Hints from the analysis'), items: data.issues }] : []),
    ...(possible.length ? [{ kind: 'multi' as const, id: 'updates', label: L('Dokumentation aktualisieren', 'Update documentation'), help: L('Nur markierte Dateien werden geändert. Manuell bearbeitete Dateien werden nie überschrieben.', 'Only selected files are changed. Files edited by hand are never overwritten.'),
      selectAll: L('Alle markieren', 'Select all'), options: possible.map(item => ({ id: item.path, label: item.path, hint: item.reason, badge: ACTION_WORD[item.action], selected: chosen.includes(item.path) })) }] : []),
    ...(compared.length ? [{ kind: 'cards' as const, cards: compared.map(item => ({ id: `compare:${item.path}`, icon: 'open' as const, title: L(`Vergleichen: ${item.path}`, `Compare: ${item.path}`), text: L('Vorhandene Datei neben dem Vorschlag ansehen (nichts wird überschrieben).', 'View the existing file next to the proposal (nothing is overwritten).') })) }] : [])
  ];
  return {
    id: 'drift', title: L('Kontextstand', 'Context state'), subtitle: L('Ist die erzeugte Agent-Dokumentation noch aktuell?', 'Is the generated agent documentation still up to date?'), icon: 'refresh', blocks,
    actions: [
      ...(possible.length ? [{ id: 'update', label: L(`Markierte aktualisieren (${chosen.length})`, `Update selected (${chosen.length})`), kind: 'primary' as const, disabled: !chosen.length, ...(chosen.length ? {} : { reason: L('Mindestens eine Datei markieren.', 'Select at least one file.') }) }] : []),
      { id: 'recheck', label: L('Erneut prüfen', 'Check again'), icon: 'refresh' }, { id: 'close', label: L('Schließen', 'Close') }
    ]
  };
}
