import { AgentInfo, agentOption, sendLabel, usableAgents } from '../agents/model';
import { ViewSection } from '../tickets/view';
import { NumberingMode, Priority, PRIORITIES, PRIORITY_LABELS, Status, STATUSES, STATUS_LABELS } from '../tickets/model';
import { Action, Block, Option, Page, Row, Tone } from './model';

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
      reason: why ? `${why.label}: ${why.problem}` : 'Kein unterstützter Agent installiert (Codex, GitHub Copilot oder Claude Code).' }] : [] };
  }
  if (!count) return { blocks: [], actions: [] };
  const label = sendLabel(send.agent);
  return {
    blocks: usable.length > 1 ? [choice('agent', 'Agent', usable.map(agent => ({ id: agent.id, label: agentOption(agent) })), send.agent.id)] : [],
    actions: [{ id: send.again ? 'send-again' : 'send', label: send.again ? `Erneut: ${label}` : `${label}${count > 1 ? ` (${count})` : ''}`, kind: 'primary' }]
  };
}

export interface DateFilter { readonly createdFrom: string; readonly createdTo: string; readonly updatedFrom: string; readonly updatedTo: string }
export const NO_DATES: DateFilter = { createdFrom: '', createdTo: '', updatedFrom: '', updatedTo: '' };

const choice = (id: string, label: string, options: readonly Option[], value: string, extra: Partial<Extract<Block, { kind: 'choice' }>> = {}): Block =>
  ({ kind: 'choice', compact: true, id, label, options: options.map(option => ({ ...option, selected: option.id === value })), ...extra });
const none: Block = { kind: 'text', text: '' };
/** Always one block, so that the blocks below keep their place (and the focus) when a notice appears. */
const noticeBlock = (notice: Notice | undefined): Block => !notice ? none : notice.ticket
  ? { kind: 'items', items: [{ title: notice.title, meta: notice.text, actions: [{ id: `show:${notice.ticket}`, label: 'Öffnen' }] }] }
  : { kind: 'callout', tone: notice.tone, title: notice.title, text: notice.text };
function scopeBlocks(scope: Scope): Block[] {
  return [
    ...(scope.projects.length > 1 ? [choice('project', 'Projekt', scope.projects, scope.project)] : []),
    ...(scope.folders.length > 1 ? [choice('folder', 'Ordner', scope.folders, scope.folder)] : []),
    ...(scope.files.length > 1 ? [choice('file', 'Ticketdatei', scope.files.map(file => ({ id: file, label: file.slice(file.lastIndexOf('/') + 1) })), scope.file)] : [])
  ];
}

export interface ListData {
  readonly scope: Scope; readonly tickets: readonly TicketRow[]; readonly search: string; readonly statusFilter: string; readonly priorityFilter: string;
  readonly duplicates: readonly string[]; readonly notice?: Notice; readonly problem?: string;
  /** A code fence is not closed: tickets below it may be hidden and nothing is written. */
  readonly unclosed?: boolean;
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

const COLUMNS = ['Ticket', 'Status', 'Priorität', 'Fortschritt', 'Erstellt am', 'Bearbeitet am'];
const shownDate = (iso: string | undefined) => (iso ? iso.split('-').reverse().join('.') : '–');
function listRow(ticket: TicketRow, send?: Send): Row {
  const percent = ticket.progress ? Math.floor(ticket.progress.done / ticket.progress.total * 100) : undefined;
  const priorityTone = ticket.priority ? PRIORITY_TONE[ticket.priority] : undefined;
  return { open: `view:${ticket.key}`, title: `${ticket.id} · ${ticket.title}${ticket.dispatched ? ` · ${ticket.dispatched}` : ''}`,
    ...(send ? { pick: { id: `pick:${send.selected.includes(ticket.id) ? 0 : 1}:${ticket.id}`, checked: send.selected.includes(ticket.id), disabled: ticket.status === 'done' } } : {}), cells: [
    ticket.statusText ? { text: ticket.statusText, tone: ticket.status ? STATUS_TONE[ticket.status] : 'muted' } : { text: '–' },
    { text: ticket.priorityText ?? '–', ...(priorityTone ? { tone: priorityTone } : {}) },
    percent === undefined ? { text: '–' } : { text: `${percent} %`, progress: percent },
    { text: shownDate(ticket.created) }, { text: shownDate(ticket.updated) }
  ] };
}

export function ticketListPage(data: ListData): Page {
  const dates = data.dates ?? NO_DATES;
  const shown = filterTickets(data.tickets, data.search, data.statusFilter, data.priorityFilter, dates);
  const rows = [...shown].reverse().map(ticket => listRow(ticket, data.send));
  const send = sendParts(data.send, data.send?.selected.length ?? 0);
  const all = [{ id: '', label: 'Alle' }];
  const date = (id: keyof DateFilter, label: string): Block => ({ kind: 'field', input: 'date', compact: true, id, label, value: dates[id] });
  const filtered = Boolean(data.search || data.statusFilter || data.priorityFilter || Object.values(dates).some(Boolean));
  const undated = data.tickets.filter(ticket => ((dates.createdFrom || dates.createdTo) && !ticket.created) || ((dates.updatedFrom || dates.updatedTo) && !ticket.updated)).length;
  return {
    id: 'tickets', title: 'Ticket Management', subtitle: `${data.scope.file} · ${filtered ? `${rows.length} von ` : ''}${data.tickets.length} Ticket(s)`, icon: 'list', stickyActions: true,
    blocks: [
      noticeBlock(data.notice),
      data.problem ? { kind: 'callout', tone: 'error', title: 'Ticketdatei nicht lesbar', text: data.problem } : none,
      data.duplicates.length ? { kind: 'callout', tone: 'error', title: 'Doppelte Ticketnummern',
        text: `${data.duplicates.join('; ')}. Bitte in der Datei von Hand auflösen (z. B. nach einem Git-Merge); AL Agentura nummeriert nichts um.` } : none,
      data.unclosed ? unclosedBlock : none,
      ...scopeBlocks(data.scope),
      { kind: 'field', id: 'search', label: 'Suche', value: data.search, placeholder: 'Nummer oder Titel', live: true },
      choice('statusFilter', 'Status', [...all, ...STATUSES.map(id => ({ id, label: STATUS_LABELS.en[id] }))], data.statusFilter),
      choice('priorityFilter', 'Priorität', [...all, ...PRIORITIES.map(id => ({ id, label: PRIORITY_LABELS.en[id] }))], data.priorityFilter),
      date('createdFrom', 'Erstellt von'), date('createdTo', 'Erstellt bis'), date('updatedFrom', 'Bearbeitet von'), date('updatedTo', 'Bearbeitet bis'),
      undated ? { kind: 'text', tone: 'muted', text: `${undated} Ticket(s) ohne Datumsangabe sind durch den Datumsfilter ausgeblendet.` } : none,
      ...send.blocks,
      rows.length ? { kind: 'rows', columns: COLUMNS, rows } : { kind: 'text', tone: 'muted', text: data.tickets.length ? 'Kein Ticket passt zu Suche und Filter.' : 'Noch keine Tickets in dieser Datei.' }
    ],
    actions: [...send.actions, { id: 'new', label: 'New Ticket', ...(send.actions.length ? {} : { kind: 'primary' as const }) }, { id: 'open-file', label: 'Datei öffnen', icon: 'open' }, { id: 'refresh', label: 'Aktualisieren', icon: 'refresh' },
      ...(filtered ? [{ id: 'clear-filters', label: 'Filter zurücksetzen' }] : []),
      ...(data.offerFormat ? [{ id: 'agent-format', label: 'Ticketformat für Agenten', icon: 'info' as const }] : [])]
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
    id: 'ticket-format', title: 'Ticketformat für Agenten', icon: 'info', stickyActions: true, subtitle: 'AGENTS.md im geöffneten Ordner',
    blocks: [
      noticeBlock(data.notice),
      { kind: 'text', text: data.generated
        ? 'Diese AGENTS.md wurde von AL Agentura erzeugt und ist unverändert. Über „AL Agent: Kontextstand prüfen“ wird sie samt Ticketformat aktualisiert.'
        : `Damit Coding Agents neue Tickets so schreiben, dass sie erkannt werden, ${data.exists ? 'wird dieser Abschnitt an die AGENTS.md angehängt. Vorhandener Inhalt bleibt unverändert' : 'wird eine AGENTS.md mit diesem Abschnitt angelegt'}.` },
      { kind: 'code', text: data.block }
    ],
    actions: [...(data.generated ? [] : [{ id: 'format-append', label: data.exists ? 'An AGENTS.md anhängen' : 'AGENTS.md anlegen', kind: 'primary' as const }]),
      { id: 'format-copy', label: 'Text kopieren', icon: 'copy' }, { id: 'list', label: 'Zur Übersicht' }]
  };
}

const unclosedBlock: Block = { kind: 'callout', tone: 'warn', title: 'Nicht geschlossener Codeblock',
  text: 'Nachfolgende Tickets können fehlen. Bis der Block geschlossen ist, schreibt AL Agentura nicht in diese Datei.' };

export interface DetailData {
  readonly ticket: TicketRow; readonly file: string; readonly sections: readonly ViewSection[]; readonly notice?: Notice; readonly unclosed?: boolean;
  /** Metadata as written in the file. */
  readonly createdText?: string;
  readonly send?: Send;
}

/** Everything of one ticket, in file order. Status, priority and checkboxes are saved at once. */
export function ticketDetailPage(data: DetailData): Page {
  const { ticket } = data;
  const keep = (value: string | undefined, text: string | undefined) => (value ? [] : [{ id: '', label: text ? `Unverändert (${text})` : 'Nicht angegeben' }]);
  const sections: Block[] = data.sections.map(section => {
    const blocks: Block[] = section.parts.map(part => part.kind === 'text' ? { kind: 'text' as const, text: part.text, preserve: true } : {
      kind: 'checks' as const, items: part.items.map(item => ({ id: `check:${item.checked ? 0 : 1}:${item.key}`, label: item.text, checked: item.checked, depth: item.depth,
        ...(data.unclosed ? { disabled: true } : {}) }))
    });
    return { kind: 'group' as const, accent: true, title: section.title || 'Angaben', blocks };
  });
  const send = sendParts(ticket.status === 'done' ? undefined : data.send, 1);
  return {
    id: 'ticket-detail', title: `${ticket.id} · ${ticket.title}`, icon: 'file', stickyActions: true,
    subtitle: [data.file, data.createdText ? `erstellt ${data.createdText}` : '',
      ticket.progress ? `${ticket.progress.done} von ${ticket.progress.total} Anforderungen (${Math.floor(ticket.progress.done / ticket.progress.total * 100)} %)` : ''].filter(Boolean).join(' · '),
    blocks: [
      noticeBlock(data.notice),
      data.unclosed ? unclosedBlock : none,
      choice('setStatus', 'Status', [...keep(ticket.status, ticket.statusText), ...STATUSES.map(id => ({ id, label: STATUS_LABELS.en[id] }))], ticket.status ?? ''),
      choice('setPriority', 'Priorität', [...keep(ticket.priority, ticket.priorityText), ...PRIORITIES.map(id => ({ id, label: PRIORITY_LABELS.en[id] }))], ticket.priority ?? ''),
      ...send.blocks,
      ...(sections.length ? sections : [{ kind: 'text' as const, tone: 'muted' as const, text: 'Dieses Ticket hat keinen weiteren Inhalt.' }])
    ],
    actions: [...send.actions, { id: 'edit', label: 'Bearbeiten', ...(send.actions.length ? {} : { kind: 'primary' as const }) }, { id: 'open-ticket', label: 'In Datei öffnen', icon: 'open' }, { id: 'list', label: 'Zur Übersicht' }]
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
    if (edit && !edit.fields.includes(id)) return { kind: 'text', tone: 'muted', text: `${label}: dieser Abschnitt hat eine eigene Form und wird direkt in der Datei bearbeitet.` };
    return { kind: 'field', id, label, value: String(values[id] ?? ''), live: true, revision: data.revision, maxLength: rows > 1 ? LIMIT : 200, ...(rows > 1 ? { rows } : {}),
      ...(errors[id as keyof FieldErrors] ? { error: errors[id as keyof FieldErrors]! } : {}), ...extra };
  };
  const keep = (text: string | undefined) => ({ id: '', label: text ? `Unverändert (${text})` : 'Nicht angegeben' });
  const priority = choice('priority', 'Priorität', [...(edit && !values.priority ? [keep(edit.priorityText)] : []), ...PRIORITIES.map(id => ({ id, label: PRIORITY_LABELS.en[id] }))], values.priority);
  const lists = (id: 'tests' | 'approval', label: string): Block => {
    if (edit) return field(id, label, 4, { help: '„[x] “ markiert erledigte Punkte.' });
    const value = values[id] ?? data.defaults[id].join('\n');
    return { kind: 'field', id, label, rows: 4, value, live: true, revision: data.revision, maxLength: LIMIT, help: 'Eine Zeile je Punkt. Nicht Zutreffendes als „Nicht anwendbar: Grund“ kennzeichnen.' };
  };
  const actions: Action[] = [{ id: 'save', label: edit ? 'Änderungen speichern' : 'Create Ticket', kind: 'primary' }, { id: 'list', label: 'Zur Übersicht' },
    ...(edit?.conflict ? [{ id: 'overwrite', label: 'Meine Angaben speichern' }] : []),
    ...(edit ? [{ id: 'reload', label: edit.conflict ? 'Fassung der Datei übernehmen' : 'Verwerfen und neu laden', icon: 'refresh' as const }] : [])];
  return {
    id: edit ? 'ticket-edit' : 'ticket-new', title: edit ? `${edit.id} bearbeiten` : 'New Ticket', icon: 'file', stickyActions: true,
    subtitle: edit ? data.scope.file : `${data.scope.file} · ${data.mode === 'local' ? `nächste Nummer: ${data.nextId}` : `Nummer aus externem System (Präfix ${data.prefix})`}`,
    blocks: [
      noticeBlock(data.notice),
      ...(edit ? [] : [...scopeBlocks(data.scope),
        choice('mode', 'Nummerierung', [{ id: 'local', label: 'Local / Automatic' }, { id: 'external', label: 'External / Manual' }], data.mode),
        data.mode === 'external' ? field('externalId', 'Externe ID', 1, { required: true, placeholder: `z. B. 4821 → ${data.prefix}-4821` }) : none]),
      field('title', 'Titel', 1, { required: true }),
      field('requirements', 'Anforderungen', 4, { required: !edit, help: edit ? 'Eine je Zeile; „[x] “ markiert erledigte.' : 'Eine je Zeile. Strg/Cmd+Enter erstellt das Ticket.' }),
      ...(edit ? [choice('status', 'Status', [...(!values.status ? [keep(edit.statusText)] : []), ...STATUSES.map(id => ({ id, label: STATUS_LABELS.en[id] }))], values.status)] : []),
      priority,
      { kind: 'group', title: 'Optionale Angaben', summary: 'Ausgangssituation, Akzeptanzkriterien, Abhängigkeiten', collapsed: !edit, blocks: [
        field('context', 'Ausgangssituation', 3), field('acceptance', 'Akzeptanzkriterien', 3, { help: 'Eine je Zeile.' }), field('dependencies', 'Abhängigkeiten', 2)] },
      { kind: 'group', title: 'Tests und Abnahme', summary: edit ? 'bearbeiten' : 'werden automatisch ergänzt', collapsed: true, blocks: [lists('tests', 'Tests'), lists('approval', 'Abnahme')] },
      { kind: 'group', title: 'Markdown-Vorschau', collapsed: true, blocks: [{ kind: 'code', text: data.preview }] }
    ],
    actions
  };
}

