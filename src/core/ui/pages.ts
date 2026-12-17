import { ContextPackage, describeContext } from '../context/package';
import { DocumentUpdate } from '../context/update';
import { Ticket } from '../context/ticket';
import { GateReport, GateResult, GateStatus, sortedResults } from '../quality/report';
import { Readiness, Stage } from '../readiness';
import { Action, Block, Cell, Page, Step, Tone } from './model';

/* ---------- Readiness ---------- */
const STAGE_TONE: Record<Stage, Tone> = {
  'no-project': 'warn', 'al-missing': 'warn', 'config-pending': 'warn', 'connection-pending': 'warn', 'symbols-missing': 'warn', 'tools-missing': 'warn',
  'compile-ready': 'info', 'build-verified': 'ok', 'sandbox-ready': 'ok'
};
const CHECK_TONE: Record<string, Tone> = { ok: 'ok', open: 'warn', unknown: 'muted' };
const CHECK_WORD: Record<string, string> = { ok: 'erfüllt', open: 'offen', unknown: 'unbekannt' };

export function readinessPage(readiness: Readiness, folder: string): Page {
  const actions: Action[] = readiness.actions.map((action, index) => ({ id: action.id, label: action.label, ...(index === 0 ? { kind: 'primary' as const } : {}) }));
  actions.push({ id: 'recheck', label: 'Erneut prüfen', icon: 'refresh' });
  return {
    id: 'readiness', title: 'Bereitschaft', subtitle: `Ordner: ${folder}`, icon: 'check',
    blocks: [
      { kind: 'callout', tone: STAGE_TONE[readiness.stage], title: readiness.title, text: 'Stand der Entwicklungsbereitschaft. Rechnerische Prüfung der Dateien; eine BC-Verbindung wird nicht aufgebaut.' },
      { kind: 'table', columns: ['Prüfpunkt', 'Stand', 'Befund'], rows: readiness.checks.map(check => [check.title, { text: CHECK_WORD[check.state], tone: CHECK_TONE[check.state] }, check.detail]) }
    ],
    actions
  };
}

/* ---------- Quality Gates ---------- */
const GATE_TONE: Record<GateStatus, Tone> = { pass: 'ok', fail: 'error', blocked: 'warn', skipped: 'muted', cancelled: 'muted', not_applicable: 'muted' };
const GATE_WORD: Record<GateStatus, string> = { pass: 'bestanden', fail: 'fehlgeschlagen', blocked: 'blockiert', skipped: 'übersprungen', cancelled: 'abgebrochen', not_applicable: 'nicht anwendbar' };
const KINDS: Record<string, string> = { text: 'Textprüfung', symbols: 'Symbole', compiler: 'Compiler', analyzer: 'Analyzer', test: 'Tests', command: 'Befehl', manual: 'manuell' };

export function gatesConfirmPage(folder: string, commands: readonly string[], note?: string): Page {
  return {
    id: 'gates', title: 'Quality Gates', subtitle: 'Prüfungen des Projekts ausführen', icon: 'shield',
    blocks: [
      { kind: 'callout', tone: 'warn', title: 'Programme aus dem Projekt werden ausgeführt', text: 'Nur ausführen, wenn Sie diesem Projekt vertrauen. Die Prüfungen laufen mit den Rechten dieses VS Code.' },
      ...(note ? [{ kind: 'callout' as const, tone: 'info' as const, title: 'Hinweis', text: note }] : []),
      { kind: 'facts', rows: [{ label: 'Ordner', value: folder }] },
      commands.length ? { kind: 'code', title: 'Befehle aus harness/harness.config.json', text: commands.join('\n') } : { kind: 'text', text: 'Das Projekt definiert keine eigenen Befehle; es laufen nur die eingebauten Prüfungen.', tone: 'muted' }
    ],
    actions: [
      { id: 'run', label: 'Ausführen', kind: 'primary', icon: 'play' },
      { id: 'run-evidence', label: 'Ausführen und Nachweis speichern', icon: 'file' },
      { id: 'close', label: 'Abbrechen' }
    ]
  };
}

export function gatesRunningPage(folder: string): Page {
  return { id: 'gates', title: 'Quality Gates', subtitle: folder, icon: 'shield', blocks: [], actions: [], busy: 'Quality Gates laufen … Abbrechen über die Fortschrittsanzeige unten rechts.' };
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
      title: { pass: 'Alle ausgeführten Pflichtprüfungen bestanden', fail: 'Mindestens eine Prüfung ist fehlgeschlagen', blocked: 'Prüfungen sind blockiert', cancelled: 'Abgebrochen' }[report.status],
      text: `Stand ${report.date}. Bestanden bedeutet nur: die ausgeführten Prüfungen haben nichts gefunden.` },
    { kind: 'chips', chips },
    ...(missing ? [{ kind: 'callout' as const, tone: 'warn' as const, title: `${missing.length} Pflichtprüfungen nicht ausgeführt`, text: missing.join(', ') }] : []),
    { kind: 'table', columns: ['Stand', 'Prüfung', 'Art', 'Pflicht', 'Hinweis'], rows: results.map(result => [{ text: GATE_WORD[result.status], tone: GATE_TONE[result.status] },
      result.id, result.kind ? KINDS[result.kind] ?? result.kind : '–', result.required ? 'Pflicht' : 'optional', note(result)]) },
    ...(withFile.length ? [{ kind: 'cards' as const, cards: withFile.map(item => ({ id: `open:${item.index}`, icon: 'open' as const, title: `Öffnen: ${item.result.file}`, text: item.result.id })) }] : [])
  ];
  return { id: 'gates-result', title: 'Quality Gates: Ergebnis', icon: 'shield', blocks, actions: [{ id: 'again', label: 'Erneut ausführen', icon: 'refresh', kind: 'primary' }, { id: 'close', label: 'Schließen' }] };
}

/* ---------- Kontextpaket ---------- */
const CONTEXT_STEPS = [['tickets', 'Tickets'], ['modules', 'Module'], ['result', 'Paket']] as const;
const contextSteps = (current: typeof CONTEXT_STEPS[number][0]): Step[] => CONTEXT_STEPS.map(([id, title], index) =>
  ({ id, title, state: id === current ? 'current' : index < CONTEXT_STEPS.findIndex(item => item[0] === current) ? 'done' : 'todo' }));

export function contextTicketsPage(tickets: readonly Ticket[], selected: readonly string[], file = 'TODO.md'): Page {
  return {
    id: 'context-tickets', title: 'Kontextpaket', subtitle: 'Schritt 1 von 3: Welche Tickets soll der Agent bearbeiten?', icon: 'package', steps: contextSteps('tickets'),
    blocks: [
      { kind: 'text', text: 'Das Paket enthält nur die gewählten Tickets und den dazu passenden Projektkontext. Auch viele Tickets lassen sich mit einem Klick wählen.', tone: 'muted' },
      { kind: 'multi', id: 'tickets', label: `Tickets aus ${file} (${tickets.length})`, selectAll: 'Alle Tickets auswählen',
        options: tickets.map(ticket => ({ id: ticket.id, label: ticket.id, hint: ticket.title, selected: selected.includes(ticket.id) })) }
    ],
    actions: [{ id: 'next', label: `Weiter${selected.length ? ` (${selected.length} gewählt)` : ''}`, kind: 'primary', disabled: !selected.length, ...(selected.length ? {} : { reason: 'Mindestens ein Ticket wählen.' }) }, { id: 'close', label: 'Abbrechen' }]
  };
}

export function contextModulesPage(options: readonly { id: string; label: string }[], selected: readonly string[], ticketLabel: string): Page {
  return {
    id: 'context-modules', title: 'Kontextpaket', subtitle: `Schritt 2 von 3: Betroffene Module für ${ticketLabel}`, icon: 'package', steps: contextSteps('modules'),
    blocks: options.length
      ? [{ kind: 'multi', id: 'modules', label: 'Betroffene Module', help: 'Vorgewählt sind die Module, die in den Tickets genannt werden.', selectAll: 'Alle Module', options: options.map(option => ({ id: option.id, label: option.label, selected: selected.includes(option.id) })) }]
      : [{ kind: 'text', text: 'Es wurden keine Module erkannt. Das Paket enthält den allgemeinen Projektkontext.', tone: 'muted' }],
    actions: [{ id: 'create', label: 'Paket erzeugen', kind: 'primary', icon: 'package' }, { id: 'back', label: 'Zurück' }]
  };
}

export function contextResultPage(value: ContextPackage, ticketLabel: string, copied?: 'package' | 'prompt'): Page {
  const lists: Block[] = [
    { kind: 'list', title: 'Enthalten', items: value.included.length ? value.included : ['–'] },
    ...(value.omitted.length ? [{ kind: 'list' as const, title: 'Ausgelassen', items: value.omitted.map(item => ({ text: `${item.path}: ${item.reason}`, tone: 'warn' as const })) }] : []),
    ...(value.missing.length ? [{ kind: 'list' as const, title: 'Fehlend', items: value.missing.map(text => ({ text, tone: 'warn' as const })) }] : []),
    ...(value.warnings.length ? [{ kind: 'list' as const, title: 'Warnungen', items: value.warnings.map(text => ({ text, tone: 'warn' as const })) }] : [])
  ];
  return {
    id: 'context-result', title: 'Kontextpaket', subtitle: `Schritt 3 von 3: ${ticketLabel}`, icon: 'package', steps: contextSteps('result'),
    blocks: [
      ...(copied ? [{ kind: 'callout' as const, tone: 'ok' as const, title: 'In die Zwischenablage kopiert', text: copied === 'package' ? 'Das vollständige Paket ist kopiert. Fügen Sie es Ihrem Agenten ein.' : 'Der kurze Prompt ist kopiert. Der Agent liest die Projektdateien selbst.' }] : []),
      { kind: 'list', title: 'Umfang', items: describeContext(value) },
      { kind: 'group', title: 'Inhalt des Pakets', summary: `${value.included.length} Quellen`, blocks: lists },
      { kind: 'group', title: 'Paket ansehen', summary: 'Text', blocks: [{ kind: 'code', text: value.text }] }
    ],
    actions: [
      { id: 'copy-prompt', label: 'Kurzen Agent-Prompt kopieren', kind: 'primary', icon: 'copy' },
      { id: 'copy-package', label: 'Vollständiges Paket kopieren', icon: 'copy' },
      { id: 'restart', label: 'Neues Paket' }, { id: 'close', label: 'Schließen' }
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
  replace: { text: 'veraltet, aktualisierbar', tone: 'warn' }, create: { text: 'fehlt', tone: 'warn' }, append: { text: 'Verweis auf AL-Regeln fehlt', tone: 'warn' },
  conflict: { text: 'manuell bearbeitet (Konflikt)', tone: 'error' }, keep: { text: 'aktuell', tone: 'ok' }
};
const ACTION_WORD: Record<string, string> = { replace: 'aktualisieren', create: 'neu anlegen', append: 'Abschnitt anhängen' };
/** Updates the interface can write: everything except conflicts and files that stay. */
export const writable = (item: DocumentUpdate) => ['replace', 'create', 'append'].includes(item.action);

export function driftPage(data: DriftData): Page {
  const possible = (data.updates ?? []).filter(writable);
  const conflicts = (data.updates ?? []).filter(item => item.action === 'conflict');
  const chosen = data.selected.filter(path => possible.some(item => item.path === path));
  const blocks: Block[] = [
    ...(data.message ? [{ kind: 'callout' as const, tone: 'ok' as const, title: 'Erledigt', text: data.message }] : []),
    data.updates
      ? { kind: 'table', columns: ['Datei', 'Stand', 'Grund'], rows: data.updates.map(item => [item.path, item.action === 'keep' && item.state === 'unmanaged' ? { text: 'eigene Datei (geschützt)', tone: 'muted' as const } : DOC_STATE[item.action], item.reason]) }
      : { kind: 'callout', tone: 'info', text: 'Keine lesbare al-agentura.json und keine AGENTS.md: kein Soll-Vergleich möglich.' },
    { kind: 'list', title: 'Kontextpakete', items: data.packages.length ? data.packages.map(text => ({ text, tone: text.endsWith('aktuell') ? 'ok' as const : 'warn' as const })) : ['Noch keine Pakete erzeugt.'] },
    ...(data.unlisted.length ? [{ kind: 'list' as const, title: 'Module im Code, aber nicht in al-agentura.json', items: data.unlisted }] : []),
    ...(data.issues.length ? [{ kind: 'list' as const, title: 'Hinweise aus der Analyse', items: data.issues }] : []),
    ...(possible.length ? [{ kind: 'multi' as const, id: 'updates', label: 'Dokumentation aktualisieren', help: 'Nur markierte Dateien werden geändert. Manuell bearbeitete Dateien werden nie überschrieben.',
      selectAll: 'Alle markieren', options: possible.map(item => ({ id: item.path, label: item.path, hint: item.reason, badge: ACTION_WORD[item.action], selected: chosen.includes(item.path) })) }] : []),
    ...(conflicts.length ? [{ kind: 'cards' as const, cards: conflicts.map(item => ({ id: `compare:${item.path}`, icon: 'open' as const, title: `Vergleichen: ${item.path}`, text: 'Vorhandene Datei neben dem Vorschlag ansehen (nichts wird überschrieben).' })) }] : [])
  ];
  return {
    id: 'drift', title: 'Kontextstand', subtitle: 'Ist die erzeugte Agent-Dokumentation noch aktuell?', icon: 'refresh', blocks,
    actions: [
      ...(possible.length ? [{ id: 'update', label: `Markierte aktualisieren (${chosen.length})`, kind: 'primary' as const, disabled: !chosen.length, ...(chosen.length ? {} : { reason: 'Mindestens eine Datei markieren.' }) }] : []),
      { id: 'recheck', label: 'Erneut prüfen', icon: 'refresh' }, { id: 'close', label: 'Schließen' }
    ]
  };
}
