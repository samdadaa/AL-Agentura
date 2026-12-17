import { AgentInfo, agentOption, sendLabel, usableAgents } from '../agents/model';
import { ViewSection } from '../tickets/view';
import { NumberingMode, Priority, PRIORITIES, PRIORITY_LABELS, Status, STATUSES, STATUS_LABELS } from '../tickets/model';
import { Action, Block, Option, Page, Row, Tone, RowCell } from './model';
import { Finding } from '../tickets/integrity';
import { L, language } from '../locale';

const LIMIT = 60000;
const PRIORITY_TONE: Partial<Record<Priority, Tone>> = { critical: 'error', high: 'warn' };
const STATUS_TONE: Record<Status, Tone> = { open: 'muted', 'in-progress': 'info', blocked: 'error', 'in-review': 'warn', done: 'ok' };

export interface Notice { readonly tone: Tone; readonly title: string; readonly text: string; /** Ticket that can be opened from the notice. */ readonly ticket?: string }
export interface Scope {
  readonly projects: readonly { readonly id: string; readonly label: string }[]; readonly project: string;
  /** Folders below the opened one that hold, or can hold, a ticket file; '' is the opened folder itself. */
  readonly folders: readonly { readonly id: string; readonly label: string }[]; readonly folder: string;
  /** Ticket files of the chosen folder, as paths relative to the opened one. */
  readonly files: readonly string[]; readonly file: string;
}
export interface TicketRow {
  /** Stable for this rendering: line and ticket number. */
  readonly key: string; readonly id: string; readonly title: string;
  readonly status?: Status; readonly statusText?: string; readonly priority?: Priority; readonly priorityText?: string;
  readonly progress?: { readonly done: number; readonly total: number };
  /** ISO dates; absent when the file names none. */
  readonly created?: string; readonly updated?: string;
  /** Short note of an earlier hand-over, e.g. "an Codex 14:05". */
  readonly dispatched?: string;
}

/** Handing tickets to an agent; absent in places that do not offer it. */
export interface Send {
  readonly agents: readonly AgentInfo[]; readonly agent?: AgentInfo;
  readonly selected: readonly string[];
  /** The same tickets were handed over a moment ago; a second click has to say so. */
  readonly again?: boolean;
}

function sendParts(send: Send | undefined, count: number): { blocks: Block[]; actions: Action[] } {
  if (!send) return { blocks: [], actions: [] };
  const usable = usableAgents(send.agents);
  if (!send.agent) {
    const why = send.agents.find(agent => agent.problem);
    return { blocks: [], actions: count ? [{ id: 'send', label: 'Send to Agent', disabled: true,
      reason: why ? `${why.label}: ${why.problem}` : L('Kein unterstützter Agent installiert (Codex, GitHub Copilot oder Claude Code).', 'No supported agent installed (Codex, GitHub Copilot or Claude Code).') }] : [] };
  }
  if (!count) return { blocks: [], actions: [] };
  const label = sendLabel(send.agent);
  return {
    blocks: usable.length > 1 ? [choice('agent', 'Agent', usable.map(agent => ({ id: agent.id, label: agentOption(agent) })), send.agent.id)] : [],
    actions: [{ id: send.again ? 'send-again' : 'send', label: send.again ? L(`Erneut: ${label}`, `Again: ${label}`) : `${label}${count > 1 ? ` (${count})` : ''}`, kind: 'primary' }]
  };
}

export interface DateFilter { readonly createdFrom: string; readonly createdTo: string; readonly updatedFrom: string; readonly updatedTo: string }
export const NO_DATES: DateFilter = { createdFrom: '', createdTo: '', updatedFrom: '', updatedTo: '' };

const choice = (id: string, label: string, options: readonly Option[], value: string, extra: Partial<Extract<Block, { kind: 'choice' }>> = {}): Block =>
  ({ kind: 'choice', compact: true, id, label, options: options.map(option => ({ ...option, selected: option.id === value })), ...extra });
const none: Block = { kind: 'text', text: '' };
/** Always one block, so that the blocks below keep their place (and the focus) when a notice appears. */
const noticeBlock = (notice: Notice | undefined): Block => !notice ? none : { kind: 'callout', tone: notice.tone, title: notice.title, text: notice.text,
  ...(notice.ticket ? { action: { id: `show:${notice.ticket}`, label: L('Öffnen', 'Open') } } : {}) };
function scopeBlocks(scope: Scope): Block[] {
  return [
    ...(scope.projects.length > 1 ? [choice('project', L('Projekt', 'Project'), scope.projects, scope.project)] : []),
    ...(scope.folders.length > 1 ? [choice('folder', L('Ordner', 'Folder'), scope.folders, scope.folder)] : []),
    ...(scope.files.length > 1 ? [choice('file', L('Ticketdatei', 'Ticket file'), scope.files.map(file => ({ id: file, label: file.slice(file.lastIndexOf('/') + 1) })), scope.file)] : [])
  ];
}

export interface ListData {
  readonly scope: Scope; readonly tickets: readonly TicketRow[]; readonly search: string; readonly statusFilter: string; readonly priorityFilter: string;
  readonly duplicates: readonly string[]; readonly notice?: Notice; readonly problem?: string;
  /** A code fence is not closed: tickets below it may be hidden and nothing is written. */
  readonly unclosed?: boolean;
  /** Contradictions the file shows; reported, never repaired. */
  readonly findings?: readonly Finding[];
  readonly dates?: DateFilter;
  /** The instructions for agents do not name the ticket format yet. */
  readonly offerFormat?: boolean;
  readonly send?: Send;
}

/** An active date filter hides tickets without that date. */
const within = (date: string | undefined, from: string, to: string) => (!from && !to) || (date !== undefined && (!from || date >= from) && (!to || date <= to));

export function filterTickets(tickets: readonly TicketRow[], search: string, status: string, priority: string, dates: DateFilter = NO_DATES): readonly TicketRow[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return tickets.filter(ticket => words.every(word => `${ticket.id} ${ticket.title}`.toLowerCase().includes(word)) &&
    (!status || ticket.status === status) && (!priority || ticket.priority === priority) &&
    within(ticket.created, dates.createdFrom, dates.createdTo) && within(ticket.updated, dates.updatedFrom, dates.updatedTo));
}

const COLUMNS = ['Ticket', 'Status', L('Priorität', 'Priority'), L('Fortschritt', 'Progress'), L('Erstellt am', 'Created'), L('Bearbeitet am', 'Updated')];
const shownDate = (iso: string | undefined) => (iso ? iso.split('-').reverse().join('.') : '–');
/** The status is changed right in its column; a spelling the extension does not know stays selectable as it is. */
function statusCell(ticket: TicketRow, locked: boolean): RowCell {
  const text = ticket.statusText ?? '–';
  const tone = ticket.status ? STATUS_TONE[ticket.status] : ticket.statusText ? 'muted' as const : undefined;
  if (locked) return { text, ...(tone ? { tone } : {}) };
  const options: Option[] = [...(ticket.status ? [] : [{ id: '', label: text }]), ...STATUSES.map(id => ({ id, label: STATUS_LABELS[language()][id] }))];
  return { text, ...(tone ? { tone } : {}), choice: { id: `rowStatus:${ticket.key}`, label: `Status ${ticket.id}`,
    options: options.map(option => ({ ...option, selected: option.id === (ticket.status ?? '') })) } };
}
function listRow(ticket: TicketRow, send: Send | undefined, locked: boolean): Row {
  const percent = ticket.progress ? Math.floor(ticket.progress.done / ticket.progress.total * 100) : undefined;
  const priorityTone = ticket.priority ? PRIORITY_TONE[ticket.priority] : undefined;
  return { open: `view:${ticket.key}`, title: `${ticket.id} · ${ticket.title}${ticket.dispatched ? ` · ${ticket.dispatched}` : ''}`,
    ...(send ? { pick: { id: `pick:${send.selected.includes(ticket.id) ? 0 : 1}:${ticket.id}`, checked: send.selected.includes(ticket.id), } } : {}), cells: [
    statusCell(ticket, locked),
    { text: ticket.priorityText ?? '–', ...(priorityTone ? { tone: priorityTone } : {}) },
    percent === undefined ? { text: '–' } : { text: `${percent} %`, progress: percent },
    { text: shownDate(ticket.created) }, { text: shownDate(ticket.updated) }
  ] };
}

export function ticketListPage(data: ListData): Page {
  const dates = data.dates ?? NO_DATES;
  const shown = filterTickets(data.tickets, data.search, data.statusFilter, data.priorityFilter, dates);
  const rows = [...shown].reverse().map(ticket => listRow(ticket, data.send, Boolean(data.unclosed || data.problem)));
  const selected = data.send?.selected ?? [];
  // A finished ticket can be chosen for deleting, but is not handed to an agent again.
  const open = selected.filter(id => data.tickets.some(ticket => ticket.id === id && ticket.status !== 'done'));
  const send = sendParts(data.send, open.length);
  const remove: Action[] = selected.length && !data.unclosed ? [{ id: 'delete', label: L(`Löschen (${selected.length})`, `Delete (${selected.length})`) }] : [];
  const all = [{ id: '', label: L('Alle', 'All') }];
  const date = (id: keyof DateFilter, label: string): Block => ({ kind: 'field', input: 'date', compact: true, id, label, value: dates[id] });
  const filtered = Boolean(data.search || data.statusFilter || data.priorityFilter || Object.values(dates).some(Boolean));
  const undated = data.tickets.filter(ticket => ((dates.createdFrom || dates.createdTo) && !ticket.created) || ((dates.updatedFrom || dates.updatedTo) && !ticket.updated)).length;
  return {
    id: 'tickets', title: 'Ticket Management', subtitle: L(`${data.scope.file} · ${filtered ? `${rows.length} von ` : ''}${data.tickets.length} Ticket(s)`, `${data.scope.file} · ${filtered ? `${rows.length} of ` : ''}${data.tickets.length} ticket(s)`), icon: 'list', stickyActions: true, scrollLast: true,
    blocks: [
      noticeBlock(data.notice),
      data.problem ? { kind: 'callout', tone: 'error', title: L('Ticketdatei nicht lesbar', 'Ticket file not readable'), text: data.problem } : none,
      data.duplicates.length ? { kind: 'callout', tone: 'error', title: L('Doppelte Ticketnummern', 'Duplicate ticket numbers'),
        text: L(`${data.duplicates.join('; ')}. Bitte in der Datei von Hand auflösen (z. B. nach einem Git-Merge); AL Agentura nummeriert nichts um.`, `${data.duplicates.join('; ')}. Please resolve this by hand in the file (e.g. after a Git merge); AL Agentura renumbers nothing.`) } : none,
      data.unclosed ? unclosedBlock : none,
      findingsBlock(data.findings, true),
      ...scopeBlocks(data.scope),
      { kind: 'field', id: 'search', label: L('Suche', 'Search'), value: data.search, placeholder: L('Nummer oder Titel', 'Number or title'), live: true },
      choice('statusFilter', 'Status', [...all, ...STATUSES.map(id => ({ id, label: STATUS_LABELS[language()][id] }))], data.statusFilter),
      choice('priorityFilter', L('Priorität', 'Priority'), [...all, ...PRIORITIES.map(id => ({ id, label: PRIORITY_LABELS[language()][id] }))], data.priorityFilter),
      date('createdFrom', L('Erstellt von', 'Created from')), date('createdTo', L('Erstellt bis', 'Created until')), date('updatedFrom', L('Bearbeitet von', 'Updated from')), date('updatedTo', L('Bearbeitet bis', 'Updated until')),
      undated ? { kind: 'text', tone: 'muted', text: L(`${undated} Ticket(s) ohne Datumsangabe sind durch den Datumsfilter ausgeblendet.`, `${undated} ticket(s) without a date are hidden by the date filter.`) } : none,
      ...send.blocks,
      rows.length ? { kind: 'rows', columns: COLUMNS, rows } : { kind: 'text', tone: 'muted', text: data.tickets.length ? L('Kein Ticket passt zu Suche und Filter.', 'No ticket matches search and filters.') : L('Noch keine Tickets in dieser Datei.', 'No tickets in this file yet.') }
    ],
    actions: [...send.actions, ...remove, { id: 'new', label: 'New Ticket', ...(send.actions.length ? {} : { kind: 'primary' as const }) }, { id: 'open-file', label: L('Datei öffnen', 'Open file'), icon: 'open' }, { id: 'refresh', label: L('Aktualisieren', 'Refresh'), icon: 'refresh' },
      ...(filtered ? [{ id: 'clear-filters', label: L('Filter zurücksetzen', 'Reset filters') }] : []),
      ...(data.offerFormat ? [{ id: 'agent-format', label: L('Ticketformat für Agenten', 'Ticket format for agents'), icon: 'info' as const }] : [])]
  };
}

export interface FormatData {
  readonly block: string; readonly exists: boolean; readonly notice?: Notice;
  /** AL Agentura generated the file and it is unchanged: it is updated by the drift check instead. */
  readonly generated: boolean;
}

/** Shows what would be added to the instructions for agents, before anything is written. */
export function ticketFormatPage(data: FormatData): Page {
  return {
    id: 'ticket-format', title: L('Ticketformat für Agenten', 'Ticket format for agents'), icon: 'info', stickyActions: true, subtitle: L('AGENTS.md im geöffneten Ordner', 'AGENTS.md in the opened folder'),
    blocks: [
      noticeBlock(data.notice),
      { kind: 'text', text: data.generated
        ? L('Diese AGENTS.md wurde von AL Agentura erzeugt und ist unverändert. Über „AL Agent: Kontextstand prüfen“ wird sie samt Ticketformat aktualisiert.', 'This AGENTS.md was generated by AL Agentura and is unchanged. "AL Agent: Check Context Drift" updates it including the ticket format.')
        : L(`Damit Coding Agents neue Tickets so schreiben, dass sie erkannt werden, ${data.exists ? 'wird dieser Abschnitt an die AGENTS.md angehängt. Vorhandener Inhalt bleibt unverändert' : 'wird eine AGENTS.md mit diesem Abschnitt angelegt'}.`, `So that coding agents write new tickets in a way that is recognised, ${data.exists ? 'this section is appended to AGENTS.md. Existing content stays unchanged' : 'an AGENTS.md with this section is created'}.`) },
      { kind: 'code', text: data.block }
    ],
    actions: [...(data.generated ? [] : [{ id: 'format-append', label: data.exists ? L('An AGENTS.md anhängen', 'Append to AGENTS.md') : L('AGENTS.md anlegen', 'Create AGENTS.md'), kind: 'primary' as const }]),
      { id: 'format-copy', label: L('Text kopieren', 'Copy text'), icon: 'copy' }, { id: 'list', label: L('Zur Übersicht', 'Back to overview') }]
  };
}

/** In the overview one short box: finished tickets with open items are named together, the rest line by line. */
function findingsBlock(findings: readonly Finding[] | undefined, overview: boolean): Block {
  if (!findings?.length) return none;
  const done = overview ? findings.filter(item => item.kind === 'done-open').map(item => item.id) : [];
  const rest = findings.filter(item => !overview || item.kind !== 'done-open').map(item => item.text);
  const lines = [...(done.length ? [L(`Erledigt, aber Akzeptanz- oder Abnahmepunkte offen: ${done.join(', ')}.`, `Done, but acceptance or approval items are open: ${done.join(', ')}.`)] : []),
    ...(overview && rest.length > 3 ? [...rest.slice(0, 3), L(`… und ${rest.length - 3} weitere (im Ticket sichtbar).`, `… and ${rest.length - 3} more (shown in the ticket).`)] : rest)];
  return { kind: 'callout', tone: 'warn', title: L('Auffälligkeiten im Ticketstand', 'Inconsistencies in the tickets'), text: lines.join('\n') };
}

const unclosedBlock: Block = { kind: 'callout', tone: 'warn', title: L('Nicht geschlossener Codeblock', 'Unclosed code block'),
  text: L('Nachfolgende Tickets können fehlen. Bis der Block geschlossen ist, schreibt AL Agentura nicht in diese Datei.', 'Following tickets may be missing. Until the block is closed, AL Agentura does not write to this file.') };

export interface DetailData {
  readonly ticket: TicketRow; readonly file: string; readonly sections: readonly ViewSection[]; readonly notice?: Notice; readonly unclosed?: boolean;
  /** Metadata as written in the file. */
  readonly createdText?: string;
  readonly send?: Send;
  readonly findings?: readonly Finding[];
}

/** Everything of one ticket, in file order. Status, priority and checkboxes are saved at once. */
export function ticketDetailPage(data: DetailData): Page {
  const { ticket } = data;
  const keep = (value: string | undefined, text: string | undefined) => (value ? [] : [{ id: '', label: text ? L(`Unverändert (${text})`, `Unchanged (${text})`) : L('Nicht angegeben', 'Not specified') }]);
  const sections: Block[] = data.sections.map(section => {
    const blocks: Block[] = section.parts.map(part => part.kind === 'text' ? { kind: 'text' as const, text: part.text, preserve: true } : {
      kind: 'checks' as const, items: part.items.map(item => ({ id: `check:${item.checked ? 0 : 1}:${item.key}`, label: item.text, checked: item.checked, depth: item.depth,
        ...(data.unclosed ? { disabled: true } : {}) }))
    });
    return { kind: 'group' as const, accent: true, title: section.title || L('Angaben', 'Details'), blocks };
  });
  const send = sendParts(ticket.status === 'done' ? undefined : data.send, 1);
  return {
    id: 'ticket-detail', title: `${ticket.id} · ${ticket.title}`, icon: 'file', stickyActions: true,
    subtitle: [data.file, data.createdText ? L(`erstellt ${data.createdText}`, `created ${data.createdText}`) : '',
      ticket.progress ? L(`${ticket.progress.done} von ${ticket.progress.total} Anforderungen (${Math.floor(ticket.progress.done / ticket.progress.total * 100)} %)`, `${ticket.progress.done} of ${ticket.progress.total} requirements (${Math.floor(ticket.progress.done / ticket.progress.total * 100)} %)`) : ''].filter(Boolean).join(' · '),
    blocks: [
      noticeBlock(data.notice),
      data.unclosed ? unclosedBlock : none,
      findingsBlock(data.findings, false),
      choice('setStatus', 'Status', [...keep(ticket.status, ticket.statusText), ...STATUSES.map(id => ({ id, label: STATUS_LABELS[language()][id] }))], ticket.status ?? ''),
      choice('setPriority', L('Priorität', 'Priority'), [...keep(ticket.priority, ticket.priorityText), ...PRIORITIES.map(id => ({ id, label: PRIORITY_LABELS[language()][id] }))], ticket.priority ?? ''),
      ...send.blocks,
      ...(sections.length ? sections : [{ kind: 'text' as const, tone: 'muted' as const, text: L('Dieses Ticket hat keinen weiteren Inhalt.', 'This ticket has no further content.') }])
    ],
    actions: [...send.actions, { id: 'edit', label: L('Bearbeiten', 'Edit'), ...(send.actions.length ? {} : { kind: 'primary' as const }) }, { id: 'open-ticket', label: L('In Datei öffnen', 'Open in file'), icon: 'open' }, { id: 'list', label: L('Zur Übersicht', 'Back to overview') }]
  };
}

/** What the user typed. `tests`/`approval` stay undefined while the standard list applies. */
export interface FormValues {
  readonly title: string; readonly requirements: string; readonly context: string; readonly acceptance: string; readonly dependencies: string;
  readonly externalId: string; readonly status: string; readonly priority: string;
  readonly tests?: string; readonly approval?: string;
}
export const emptyForm = (): FormValues => ({ title: '', requirements: '', context: '', acceptance: '', dependencies: '', externalId: '', status: 'open', priority: 'normal' });

export type FieldErrors = Partial<Record<'title' | 'requirements' | 'externalId', string>>;

export interface FormData {
  readonly scope: Scope; readonly values: FormValues; readonly errors: FieldErrors; readonly revision: number; readonly notice?: Notice;
  readonly mode: NumberingMode; readonly nextId: string; readonly prefix: string;
  /** Standard lists for the current input. */
  readonly defaults: { readonly tests: readonly string[]; readonly approval: readonly string[] };
  readonly preview: string;
  /** Set when an existing ticket is edited; fields that are not listed stay untouched. */
  readonly edit?: { readonly id: string; readonly fields: readonly string[]; readonly statusText?: string; readonly priorityText?: string;
    /** Changed here and in the file: the user decides. */ readonly conflict?: boolean };
}

export function ticketFormPage(data: FormData): Page {
  const { values, errors, edit } = data;
  const field = (id: keyof FormValues, label: string, rows: number, extra: Partial<Extract<Block, { kind: 'field' }>> = {}): Block => {
    if (edit && !edit.fields.includes(id)) return { kind: 'text', tone: 'muted', text: L(`${label}: dieser Abschnitt hat eine eigene Form und wird direkt in der Datei bearbeitet.`, `${label}: this section has its own form and is edited directly in the file.`) };
    return { kind: 'field', id, label, value: String(values[id] ?? ''), live: true, revision: data.revision, maxLength: rows > 1 ? LIMIT : 200, ...(rows > 1 ? { rows } : {}),
      ...(errors[id as keyof FieldErrors] ? { error: errors[id as keyof FieldErrors]! } : {}), ...extra };
  };
  const keep = (text: string | undefined) => ({ id: '', label: text ? L(`Unverändert (${text})`, `Unchanged (${text})`) : L('Nicht angegeben', 'Not specified') });
  const priority = choice('priority', L('Priorität', 'Priority'), [...(edit && !values.priority ? [keep(edit.priorityText)] : []), ...PRIORITIES.map(id => ({ id, label: PRIORITY_LABELS[language()][id] }))], values.priority);
  const lists = (id: 'tests' | 'approval', label: string): Block => {
    if (edit) return field(id, label, 4, { help: L('„[x] “ markiert erledigte Punkte.', '"[x] " marks completed items.') });
    const value = values[id] ?? data.defaults[id].join('\n');
    return { kind: 'field', id, label, rows: 4, value, live: true, revision: data.revision, maxLength: LIMIT, help: L('Eine Zeile je Punkt. Nicht Zutreffendes als „Nicht anwendbar: Grund“ kennzeichnen.', 'One line per item. Mark what does not apply as "Not applicable: reason".') };
  };
  const actions: Action[] = [{ id: 'save', label: edit ? L('Änderungen speichern', 'Save changes') : 'Create Ticket', kind: 'primary' }, { id: 'list', label: L('Zur Übersicht', 'Back to overview') },
    ...(edit?.conflict ? [{ id: 'overwrite', label: L('Meine Angaben speichern', 'Save my details') }] : []),
    ...(edit ? [{ id: 'reload', label: edit.conflict ? L('Fassung der Datei übernehmen', 'Take over the version of the file') : L('Verwerfen und neu laden', 'Discard and reload'), icon: 'refresh' as const }] : [])];
  return {
    id: edit ? 'ticket-edit' : 'ticket-new', title: edit ? L(`${edit.id} bearbeiten`, `Edit ${edit.id}`) : 'New Ticket', icon: 'file', stickyActions: true,
    subtitle: edit ? data.scope.file : L(`${data.scope.file} · ${data.mode === 'local' ? `nächste Nummer: ${data.nextId}` : `Nummer aus externem System (Präfix ${data.prefix})`}`, `${data.scope.file} · ${data.mode === 'local' ? `next number: ${data.nextId}` : `number from external system (prefix ${data.prefix})`}`),
    blocks: [
      noticeBlock(data.notice),
      ...(edit ? [] : [...scopeBlocks(data.scope),
        choice('mode', L('Nummerierung', 'Numbering'), [{ id: 'local', label: 'Local / Automatic' }, { id: 'external', label: 'External / Manual' }], data.mode),
        data.mode === 'external' ? field('externalId', L('Externe ID', 'External ID'), 1, { required: true, placeholder: `z. B. 4821 → ${data.prefix}-4821` }) : none]),
      field('title', L('Titel', 'Title'), 1, { required: true }),
      field('requirements', L('Anforderungen', 'Requirements'), 4, { required: !edit, help: edit ? L('Eine je Zeile; „[x] “ markiert erledigte.', 'One per line; "[x] " marks completed ones.') : L('Eine je Zeile. Strg/Cmd+Enter erstellt das Ticket.', 'One per line. Ctrl/Cmd+Enter creates the ticket.') }),
      ...(edit ? [choice('status', 'Status', [...(!values.status ? [keep(edit.statusText)] : []), ...STATUSES.map(id => ({ id, label: STATUS_LABELS[language()][id] }))], values.status)] : []),
      priority,
      { kind: 'group', title: L('Optionale Angaben', 'Optional details'), summary: L('Ausgangssituation, Akzeptanzkriterien, Abhängigkeiten', 'Context, acceptance criteria, dependencies'), collapsed: !edit, blocks: [
        field('context', L('Ausgangssituation', 'Context'), 3), field('acceptance', L('Akzeptanzkriterien', 'Acceptance criteria'), 3, { help: L('Eine je Zeile.', 'One per line.') }), field('dependencies', L('Abhängigkeiten', 'Dependencies'), 2)] },
      { kind: 'group', title: L('Tests und Abnahme', 'Tests and approval'), summary: edit ? 'bearbeiten' : L('werden automatisch ergänzt', 'are added automatically'), collapsed: true, blocks: [lists('tests', 'Tests'), lists('approval', L('Abnahme', 'Approval'))] },
      { kind: 'group', title: L('Markdown-Vorschau', 'Markdown preview'), collapsed: true, blocks: [{ kind: 'code', text: data.preview }] }
    ],
    actions
  };
}

