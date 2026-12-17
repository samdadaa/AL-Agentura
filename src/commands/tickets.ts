import * as vscode from 'vscode';
import { Agents } from '../agents/adapters';
import { planSelection, workingRules } from '../core/agents/dispatch';
import { AgentInfo, defaultAgent, DispatchError } from '../core/agents/model';
import { ClientEvent, Page } from '../core/ui/model';
import { DateFilter, emptyForm, FieldErrors, FormValues, NO_DATES, Notice, Scope, ticketDetailPage, ticketFormatPage, ticketFormPage, ticketListPage, TicketRow, Send } from '../core/ui/tickets';
import { GENERATED_MARKER, contentHash } from '../core/architecture/generate';
import { appendFormat, formatBlock, hasTicketFormat } from '../core/tickets/format';
import { editTicket, locateTicket, removeTickets, replaceTicket, TicketChanges, tickTicket } from '../core/tickets/edit';
import { Field, FIELDS, FieldValues, rebase, Rebase, ticketInputs } from '../core/tickets/merge';
import { oneLine, parseItems } from '../core/tickets/input';
import { appendTicket, renderTicket } from '../core/tickets/markdown';
import { isoDate, parseDate, NumberingMode, Priority, PRIORITIES, Status, STATUSES, TicketData, Conventions } from '../core/tickets/model';
import { duplicateIds, externalTicketId, idKey, nextId, resolvePrefix } from '../core/tickets/numbering';
import { detectConventions, fenced, ParsedTicket, parseTicketFile, SECTION_ORDER, SectionKey, splitLines } from '../core/tickets/parser';
import { ticketSections } from '../core/tickets/view';
import { assertTicket } from '../core/tickets/schema';
import { approvalDefaults, ProjectFacts, testDefaults } from '../core/tickets/templates';
import { readTicketFile, TicketFileError, updateTicketFile } from '../generation/ticketFile';
import { Logger } from '../logging/logger';
import { Cockpit, Flow, FlowContext } from '../ui/cockpit/panel';
import { resolveWorkspaceRoot, validateRootUri } from '../workspace/resolveWorkspace';
import { chosenTicketFile, DEFAULT_TICKET_FILE, defaultTicketFile, findTicketLocations, folderOf, numberingMode, prefixSetting, rememberMode, rememberTicketFile, TicketLocations, ticketProjectFacts } from '../workspace/ticketProject';
import { readProjectText } from '../workspace/readText';
import { agentPackage } from './context';
import { isFinished } from '../core/context/status';
import { asksForUi, isDocumentationOnly, isTicketMaintenance } from '../core/context/intent';
import { ticketFindings } from '../core/tickets/integrity';
import { warmSymbols } from '../analysis/standardObjects';
import { runCommand } from './runCommand';
import { L, Language, language, withLanguage } from '../core/locale';
import { readProjectLanguage } from '../workspace/projectLanguage';

export const NEW_TICKET_COMMAND = 'alAgentura.newTicket';
export const TICKETS_COMMAND = 'alAgentura.manageTickets';

/** Input that was not saved yet survives leaving the flow, per project and file, for this window. */
const drafts = new Map<string, FormValues>();

/** `original` is the ticket the form was last filled from, `before` what it held then. */
interface Editing { readonly original: ParsedTicket; readonly before: FieldValues; readonly fields: readonly Field[]; readonly conflicts: readonly Field[] }
const editDrafts = new Map<string, { readonly editing: Editing; readonly values: FormValues }>();

const FIELD_NAMES: Readonly<Record<Field, string>> = { title: L('Titel', 'Title'), status: 'Status', priority: L('Priorität', 'Priority'), context: L('Ausgangssituation', 'Context'),
  requirements: L('Anforderungen', 'Requirements'), acceptance: L('Akzeptanzkriterien', 'Acceptance criteria'), dependencies: L('Abhängigkeiten', 'Dependencies'), tests: 'Tests', approval: L('Abnahme', 'Approval') };
/** The last agent that accepted tickets, and when which ticket was handed over. */
const LAST_AGENT = 'alAgentura.agents.last', SENT = 'alAgentura.agents.sent';
const RESEND_GUARD = 10 * 60 * 1000;
type Sent = Record<string, { readonly agent: string; readonly at: number }>;

/**
 * The AL extension offers these to Copilot through its running language server. Codex and Claude Code do
 * not receive them. `lm.tools` is newer than the oldest supported VS Code.
 */
function agentAlTools(agent: AgentInfo): string[] {
  if (agent.id !== 'copilot') return [];
  const tools = (vscode.lm as unknown as { readonly tools?: readonly { readonly name: string }[] } | undefined)?.tools ?? [];
  return ['al_symbolsearch', 'al_symbolrelations'].filter(name => tools.some(tool => tool.name === name));
}
/** Tickets being handed over right now, across panels of this window. */
const sending = new Set<string>();

export interface Dispatch { readonly extensionUri: vscode.Uri; readonly agents: Agents }

const fieldValues = (values: FormValues): FieldValues => Object.fromEntries(FIELDS.map(field => [field, values[field] ?? ''])) as FieldValues;
class ConflictError extends Error { constructor(readonly merged: Rebase, readonly current: ParsedTicket) { super(L('Konflikt', 'Conflict')); } }

class TicketFlow implements Flow {
  private view: 'list' | 'detail' | 'form' | 'format';
  private installed: readonly AgentInfo[] = [];
  private readonly agentsChanged: vscode.Disposable;
  private agentChoice = '';
  /** Ticket numbers of the open file chosen for an agent. */
  private picked: string[] = [];
  private confirmAgain = false;
  private selected: { id: string; line: number } | undefined;
  /** The ticket as the detail page shows it; a change of status or priority is checked against it. */
  private shown: ParsedTicket | undefined;
  private root: vscode.Uri;
  private file = '';
  private locations: TicketLocations = { files: [], apps: [] };
  private dates: DateFilter = NO_DATES;
  /** AGENTS.md of the opened folder; undefined when there is none or it cannot be read. */
  private agents: string | undefined;
  /** The language the project is written in; new tickets and rules follow it, not the VS Code language. */
  private spoken: Language = language();
  private listTimer: ReturnType<typeof setTimeout> | undefined;
  private text = '';
  private tickets: readonly ParsedTicket[] = [];
  private facts: ProjectFacts & { readonly affix?: string } = { al: false, testApp: false, controlAddIn: false, harness: false };
  private values: FormValues = emptyForm();
  private editing: Editing | undefined;
  private errors: FieldErrors = {};
  private submitted = false;
  private revision = 0;
  /** Per field: a value taken over from the file also replaces what a focused field displays. */
  private readonly revisions: Partial<Record<Field, number>> = {};
  private notice: Notice | undefined;
  private problem: string | undefined;
  private search = '';
  private statusFilter = '';
  private priorityFilter = '';
  private writing = false;
  private removing = false;
  private watcher: vscode.Disposable | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor(private readonly context: FlowContext, private readonly state: vscode.Memento, private readonly logger: Logger,
    start: 'list' | 'form', root: vscode.Uri, private readonly dispatch: Dispatch) {
    this.view = start;
    this.root = root;
    this.agentsChanged = dispatch.agents.onDidChange(() => { void this.findAgents(); });
  }

  private async findAgents(): Promise<void> {
    this.installed = await this.dispatch.agents.list();
    if (!this.disposed) this.context.refresh();
  }

  busy(): boolean { return this.writing; }
  dispose(): void { this.disposed = true; this.keepDraft(); if (this.timer) clearTimeout(this.timer); if (this.listTimer) clearTimeout(this.listTimer); this.watcher?.dispose(); this.agentsChanged.dispose(); }

  private draftKey(): string { return `${this.root.toString()}#${this.file}`; }
  private editKey(id: string): string { return `${this.draftKey()}#${id}`; }
  private dirtyEdit(): boolean { return this.editing !== undefined && FIELDS.some(field => this.values[field] !== this.editing!.before[field]); }
  private keepDraft(): void {
    if (!this.file) return;
    if (this.editing) {
      const key = this.editKey(this.editing.original.id);
      if (this.dirtyEdit()) editDrafts.set(key, { editing: this.editing, values: this.values });
      else editDrafts.delete(key);
      return;
    }
    const empty = emptyForm();
    if ((Object.keys(this.values) as (keyof FormValues)[]).some(key => this.values[key] !== empty[key])) drafts.set(this.draftKey(), this.values);
    else drafts.delete(this.draftKey());
  }

  /** Reads project, file list and tickets again. */
  async load(): Promise<void> {
    this.locations = await findTicketLocations(this.root);
    // Without a choice the shown file stays; it does not change because another one appears.
    const file = chosenTicketFile(this.root, this.state) ?? (this.locations.files.includes(this.file) ? this.file : defaultTicketFile(this.locations.files));
    const switched = file !== this.file;
    this.file = file;
    if (switched) { this.picked = []; this.confirmAgain = false; }
    this.facts = await ticketProjectFacts(this.root, folderOf(file));
    this.installed = await this.dispatch.agents.list();
    this.agents = await readProjectText(this.root, 'AGENTS.md', 1024 * 1024);
    this.spoken = await readProjectLanguage(this.root);
    await this.read();
    if (switched) {
      if (!this.editing) { this.values = drafts.get(this.draftKey()) ?? emptyForm(); this.revision++; }
      this.watch();
    }
  }

  private async read(): Promise<void> {
    try {
      this.text = (await readTicketFile(this.root, this.file)).text;
      this.tickets = parseTicketFile(this.text);
      this.problem = undefined;
    } catch (error: unknown) {
      this.text = ''; this.tickets = [];
      this.problem = error instanceof TicketFileError ? error.message : L('Die Datei kann nicht gelesen werden.', 'The file cannot be read.');
    }
  }

  /** Changes by agents, Git or the editor show up without any action. */
  private watch(): void {
    this.watcher?.dispose();
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(this.root, this.file));
    const others = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(this.root, '**/[Tt][Oo][Dd][Oo]*.md'), false, true, false);
    const changed = () => {
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => { void this.synchronise(); }, 300);
    };
    const listed = () => {
      if (this.listTimer) clearTimeout(this.listTimer);
      this.listTimer = setTimeout(() => { void this.rescan(); }, 500);
    };
    const listeners = [watcher.onDidCreate(changed), watcher.onDidChange(changed), watcher.onDidDelete(changed), others.onDidCreate(listed), others.onDidDelete(listed)];
    this.watcher = { dispose: () => { listeners.forEach(item => item.dispose()); watcher.dispose(); others.dispose(); } };
  }

  /** A ticket file of another project appeared or vanished. */
  private async rescan(): Promise<void> {
    if (this.disposed || this.writing) return;
    const found = await findTicketLocations(this.root);
    if (this.disposed || JSON.stringify(found) === JSON.stringify(this.locations)) return;
    this.locations = found;
    this.context.refresh();
  }

  /** Only reads; writing never starts here, so there is no loop with our own changes. */
  private async synchronise(): Promise<void> {
    if (this.disposed || this.writing) return;
    const text = this.text, problem = this.problem;
    await this.read();
    if (this.disposed || (text === this.text && problem === this.problem)) return;
    this.follow();
    this.context.refresh();
  }

  /** An open form takes over what changed in the file, without ever dropping own input. */
  private follow(): void {
    const editing = this.editing;
    if (!editing || this.problem) return;
    let current: ParsedTicket;
    try { current = locateTicket(this.text, editing.original); }
    catch (error: unknown) { this.notice = { tone: 'error', title: L('Datei geändert', 'File changed'), text: L(`${(error as Error).message} Ihre Eingaben bleiben im Formular.`, `${(error as Error).message} Your input stays in the form.`) }; return; }
    if (current.raw === editing.original.raw) return;
    this.apply(rebase(editing.before, fieldValues(this.values), editing.fields, ticketInputs(current)), current);
  }

  private apply(merged: Rebase, current: ParsedTicket): void {
    for (const field of merged.taken) this.revisions[field] = (this.revisions[field] ?? 0) + 1;
    this.values = { ...this.values, ...merged.values };
    this.editing = { original: current, before: merged.before, fields: merged.fields, conflicts: merged.conflicts };
    if (merged.conflicts.length) this.conflictNotice();
    else this.notice = { tone: 'info', title: L(`${current.id} wurde außerhalb geändert`, `${current.id} was changed outside`), text: L('Das Formular ist auf dem neuen Stand; Ihre Eingaben sind erhalten.', 'The form shows the new state; your input is kept.') };
  }

  /** Names both sides, so that nothing has to be overwritten blindly. */
  private conflictNotice(): void {
    const { original, conflicts } = this.editing!;
    const theirs = ticketInputs(original).values;
    this.notice = { tone: 'error', title: L('Konflikt: gleichzeitig geändert', 'Conflict: changed at the same time'), text: [
      L(`${conflicts.map(field => FIELD_NAMES[field]).join(', ')} wurde auch in der Datei geändert. Ihre Eingaben bleiben erhalten; es wurde nichts überschrieben.`, `${conflicts.map(field => FIELD_NAMES[field]).join(', ')} was also changed in the file. Your input is kept; nothing was overwritten.`),
      ...conflicts.map(field => L(`\n${FIELD_NAMES[field]} in der Datei:\n${(theirs[field] || '(leer oder nur in der Datei darstellbar)').slice(0, 2000)}`, `\n${FIELD_NAMES[field]} in the file:\n${(theirs[field] || '(empty or only representable in the file)').slice(0, 2000)}`))
    ].join('\n') };
  }

  private scope(): Scope {
    const workspace = vscode.workspace.workspaceFolders ?? [];
    const { files, apps } = this.locations, folder = folderOf(this.file);
    const listed = new Set(files.map(folderOf));
    // A project folder without a list is offered too, unless a list further up (below the root) already covers it.
    const covered = (app: string) => app.split('/').some((_part, index, parts) => listed.has(parts.slice(0, index + 1).join('/')));
    const folders = [...new Set([...listed, ...apps.filter(app => app === '' ? !files.length : !covered(app)), folder])].sort();
    return {
      projects: workspace.map(item => ({ id: item.uri.toString(), label: item.name })), project: this.root.toString(),
      folders: folders.map(id => ({ id, label: L(`${id || '(Projektstamm)'}${listed.has(id) ? '' : ' (noch keine Datei)'}`, `${id || '(project root)'}${listed.has(id) ? '' : ' (no file yet)'}`) })), folder,
      files: [...new Set([...files.filter(file => folderOf(file) === folder), this.file])].sort(), file: this.file
    };
  }
  private ids(): string[] { return this.tickets.map(ticket => ticket.id); }
  private prefix(): string { return resolvePrefix(prefixSetting(this.root), this.facts.affix, this.ids()); }
  private mode(): NumberingMode { return numberingMode(this.root, this.state); }
  private sent(id: string): { readonly agent: string; readonly at: number } | undefined {
    return this.state.get<Sent>(SENT)?.[this.editKey(id)];
  }
  private agent(): AgentInfo | undefined { return defaultAgent(this.installed, this.agentChoice, this.state.get<string>(LAST_AGENT)); }
  private send(selected: readonly string[]): Send {
    const agent = this.agent();
    return { agents: this.installed, ...(agent ? { agent } : {}), selected, ...(this.confirmAgain ? { again: true } : {}) };
  }
  private note(id: string): string | undefined {
    const sent = this.sent(id), label = this.installed.find(agent => agent.id === sent?.agent)?.label;
    if (!sent || !label) return undefined;
    return L(`an ${label} ${new Date(sent.at).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`, `to ${label} ${new Date(sent.at).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`);
  }

  private row(ticket: ParsedTicket): TicketRow {
    const dispatched = this.note(ticket.id);
    return {
      ...(dispatched ? { dispatched } : {}),
      key: `${ticket.line}:${ticket.id}`, id: ticket.id, title: ticket.title || L('(ohne Titel)', '(no title)'),
      ...(ticket.status ? { status: ticket.status } : {}), ...(ticket.statusText ? { statusText: ticket.statusText } : {}),
      ...(ticket.priority ? { priority: ticket.priority } : {}), ...(ticket.priorityText ? { priorityText: ticket.priorityText } : {}),
      ...(ticket.progress ? { progress: ticket.progress } : {}),
      ...(parseDate(ticket.createdText) ? { created: parseDate(ticket.createdText)! } : {}), ...(parseDate(ticket.updatedText) ? { updated: parseDate(ticket.updatedText)! } : {})
    };
  }
  private unclosed(): boolean { return fenced(splitLines(this.text)).open; }

  /** What the ticket file does itself; where it says nothing, the project language decides. */
  private conventions(text = this.text): Conventions { return withLanguage(this.spoken, () => detectConventions(text)); }

  private lists(): { tests: string[]; approval: string[] } {
    const { language: written } = this.conventions();
    // Only the checks that fit what is typed; a user interface check needs a ticket about the user interface.
    const title = this.values.title, text = `${title}\n${this.values.requirements}\n${this.values.context}`;
    const documentationOnly = isDocumentationOnly(title, text);
    const ticketOnly = isTicketMaintenance(title, text);
    const facts = { ...this.facts, documentationOnly, ticketOnly, controlAddIn: this.facts.controlAddIn && asksForUi(title, text) };
    return { tests: testDefaults(facts, written), approval: approvalDefaults(parseItems(this.values.acceptance).length > 0, written, ticketOnly) };
  }

  /** The ticket as it would be created right now; used by the preview and by saving. */
  private draft(id: string, externalId: string | null): TicketData {
    const today = isoDate(new Date()), values = this.values, lists = this.lists();
    return {
      schemaVersion: 1, id, numberingMode: this.mode(), externalId, title: oneLine(values.title), status: 'open',
      priority: PRIORITIES.includes(values.priority as Priority) ? values.priority as Priority : 'normal', createdAt: today, updatedAt: today,
      context: values.context, requirements: parseItems(values.requirements), acceptanceCriteria: parseItems(values.acceptance), dependencies: values.dependencies,
      tests: parseItems(values.tests ?? lists.tests.join('\n')), approval: parseItems(values.approval ?? lists.approval.join('\n'))
    };
  }

  private changes(merged: Pick<Rebase, 'values' | 'before' | 'fields'>): TicketChanges {
    const { values, before, fields } = merged;
    const sections: Partial<Record<SectionKey, string>> = {};
    for (const key of SECTION_ORDER) if (fields.includes(key) && values[key] !== before[key]) sections[key] = values[key];
    return {
      title: values.title, sections,
      ...(values.status !== before.status ? { status: values.status as Status } : {}),
      ...(values.priority !== before.priority ? { priority: values.priority as Priority } : {})
    };
  }

  private preview(): string {
    const conventions = this.conventions();
    if (this.editing) return editTicket(this.editing.original, this.changes({ ...this.editing, values: fieldValues(this.values) }), isoDate(new Date()), conventions);
    const external = this.mode() === 'external' ? externalTicketId(this.values.externalId, this.prefix()) : undefined;
    const id = this.mode() === 'local' ? nextId(this.prefix(), this.ids()) : external?.id ?? `${this.prefix()}-…`;
    const draft = this.draft(id, external?.externalId ?? null);
    return renderTicket({ ...draft, title: draft.title || '…' }, conventions).trimEnd();
  }

  private validate(): FieldErrors {
    const errors: FieldErrors = {};
    if (!oneLine(this.values.title)) errors.title = L('Bitte einen Titel eingeben.', 'Please enter a title.');
    const needsRequirements = this.editing ? this.editing.fields.includes('requirements') && this.editing.before.requirements !== '' : true;
    if (needsRequirements && !parseItems(this.values.requirements).length) errors.requirements = L('Mindestens eine Anforderung eingeben.', 'Enter at least one requirement.');
    if (!this.editing && this.mode() === 'external' && !externalTicketId(this.values.externalId, this.prefix()))
      errors.externalId = L('Nur eine Nummer (z. B. 4821) oder eine vollständige Ticketnummer (z. B. AL-4821).', 'Only a number (e.g. 4821) or a complete ticket number (e.g. AL-4821).');
    return errors;
  }

  render(): Page {
    if (!this.file) return { id: 'ticket-loading', title: this.view === 'form' ? 'New Ticket' : 'Ticket Management', icon: 'list', blocks: [], actions: [], busy: L('Tickets werden gelesen …', 'Reading tickets …') };
    if (this.view === 'detail') {
      this.shown = this.selected ? this.find(this.selected.id, this.selected.line) : undefined;
      if (this.shown) return ticketDetailPage({
        send: this.send([this.shown.id]), ticket: this.row(this.shown), file: this.file, sections: ticketSections(this.shown), unclosed: this.unclosed(), findings: ticketFindings(this.tickets).filter(item => item.id === this.shown!.id),
        ...(this.shown.createdText ? { createdText: this.shown.createdText } : {}), ...(this.notice ? { notice: this.notice } : {})
      });
      this.view = 'list';
      this.notice = { tone: 'warn', title: L('Ticket nicht mehr vorhanden', 'Ticket no longer exists'), text: L(`${this.selected?.id ?? 'Es'} steht nicht mehr in ${this.file}.`, `${this.selected?.id ?? 'It'} is no longer in ${this.file}.`) };
    }
    if (this.view === 'format') {
      const marker = GENERATED_MARKER.exec((this.agents ?? '').replace(/\r\n/g, '\n'));
      return ticketFormatPage({ block: withLanguage(this.spoken, formatBlock), exists: this.agents !== undefined, ...(this.notice ? { notice: this.notice } : {}),
        generated: marker !== null && contentHash(this.agents!.replace(/\r\n/g, '\n').slice(marker[0].length)) === marker[1] });
    }
    if (this.view === 'list') {
      // Numbers that vanished or were finished meanwhile are no longer chosen.
      this.picked = this.picked.filter(id => this.tickets.some(ticket => ticket.id === id));
      return ticketListPage({
        send: this.send(this.picked),
        dates: this.dates, offerFormat: this.agents === undefined || !hasTicketFormat(this.agents),
        unclosed: this.unclosed(), findings: ticketFindings(this.tickets), scope: this.scope(), tickets: this.tickets.map(ticket => this.row(ticket)), search: this.search, statusFilter: this.statusFilter, priorityFilter: this.priorityFilter,
        duplicates: duplicateIds(this.tickets).map(item => L(`${item.id} (Zeilen ${item.lines.map(line => line + 1).join(', ')})`, `${item.id} (lines ${item.lines.map(line => line + 1).join(', ')})`)),
        ...(this.notice ? { notice: this.notice } : {}), ...(this.problem ? { problem: this.problem } : {})
      });
    }
    // Errors follow the input once a save was attempted; before that only a touched and emptied required field complains.
    this.errors = this.submitted ? this.validate() : this.errors;
    const notice = this.notice ?? (this.problem ? { tone: 'error' as const, title: L('Ticketdatei nicht lesbar', 'Ticket file not readable'), text: this.problem } : undefined);
    const edit = this.editing;
    const page = ticketFormPage({
      scope: this.scope(), values: this.values, errors: this.errors, revision: this.revision, mode: this.mode(), prefix: this.prefix(),
      nextId: nextId(this.prefix(), this.ids()), defaults: this.lists(), preview: this.preview(), ...(notice ? { notice } : {}),
      ...(edit ? { edit: { id: edit.original.id, fields: edit.fields, conflict: edit.conflicts.length > 0, ...(edit.original.statusText ? { statusText: edit.original.statusText } : {}),
        ...(edit.original.priorityText ? { priorityText: edit.original.priorityText } : {}) } } : {})
    });
    return { ...page, blocks: this.withRevisions(page.blocks) };
  }

  private withRevisions(blocks: Page['blocks']): Page['blocks'] {
    return blocks.map(block => block.kind === 'group' ? { ...block, blocks: this.withRevisions(block.blocks) }
      : block.kind === 'field' ? { ...block, revision: this.revision * 1000 + (this.revisions[block.id as Field] ?? 0) } : block);
  }

  private set(id: string, value: string): void {
    if (id === 'search') { this.search = value; return; }
    if (id === 'statusFilter') { this.statusFilter = value; return; }
    if (id === 'priorityFilter') { this.priorityFilter = value; return; }
    if (id === 'agent') { this.agentChoice = value; this.confirmAgain = false; return; }
    if (id in NO_DATES) { this.dates = { ...this.dates, [id]: value }; return; }
    if (this.values[id as keyof FormValues] === value) return;
    // An untouched standard list keeps following the input.
    if ((id === 'tests' || id === 'approval') && !this.editing && this.values[id] === undefined && value === this.lists()[id].join('\n')) return;
    this.values = { ...this.values, [id]: value };
    if (this.editing?.conflicts.length) this.conflictNotice(); else this.notice = undefined;
    if (!this.submitted && (id === 'title' || id === 'requirements' || id === 'externalId')) {
      const message = this.validate()[id];
      const rest = { ...this.errors };
      delete rest[id];
      this.errors = value.trim() || !message ? rest : { ...rest, [id]: message };
    }
  }

  private resetForm(values: FormValues = emptyForm()): void {
    this.values = values; this.errors = {}; this.submitted = false; this.revision++;
  }

  async onEvent(event: ClientEvent): Promise<void> {
    if (event.type === 'set') {
      const value = event.value as string;
      if (event.id === 'mode') await rememberMode(this.root, this.state, value === 'external' ? 'external' : 'local');
      else if (event.id === 'file') await this.choose(value);
      else if (event.id === 'folder') {
        const inside = this.locations.files.filter(file => folderOf(file) === value);
        await this.choose(inside.length ? defaultTicketFile(inside.map(file => file.slice(value ? value.length + 1 : 0))) : DEFAULT_TICKET_FILE, value);
      }
      else if (event.id.startsWith('rowStatus:')) await this.setRowStatus(event.id.slice('rowStatus:'.length), value);
      else if (event.id === 'setStatus' || event.id === 'setPriority') await this.setMeta(event.id === 'setStatus' ? 'status' : 'priority', value);
      else if (event.id === 'project') {
        const folder = vscode.workspace.workspaceFolders?.find(item => item.uri.toString() === value);
        if (folder) { this.keepDraft(); this.editing = undefined; validateRootUri(folder.uri); this.root = folder.uri; this.file = ''; this.notice = undefined; await this.load(); }
      } else this.set(event.id, value);
      return;
    }
    if (event.type !== 'action') return;
    const [action, ...rest] = event.id.split(':');
    if (action === 'pick') {
      this.picked = rest[0] === '1' ? [...new Set([...this.picked, rest[1]])] : this.picked.filter(id => id !== rest[1]);
      this.confirmAgain = false; this.notice = undefined;
      return;
    }
    if (action === 'send' || action === 'send-again') {
      const open = this.picked.filter(id => this.tickets.some(ticket => ticket.id === id && ticket.status !== 'done'));
      await this.handOver(this.view === 'detail' && this.shown ? [this.shown.id] : open, action === 'send-again');
      return;
    }
    this.confirmAgain = false;
    if (action === 'save') await (this.editing ? this.saveEdit(false) : this.create());
    else if (action === 'overwrite') await this.saveEdit(true);
    else if (action === 'delete') await this.removePicked();
    else if (action === 'new') { this.keepDraft(); this.view = 'form'; this.notice = undefined; if (this.editing) { this.editing = undefined; this.resetForm(drafts.get(this.draftKey())); } }
    else if (action === 'list') { this.leaveForm(); this.view = 'list'; this.notice = undefined; await this.read(); }
    else if (action === 'refresh') { this.notice = undefined; await this.load(); }
    else if (action === 'clear-filters') { this.search = ''; this.statusFilter = ''; this.priorityFilter = ''; this.dates = NO_DATES; }
    else if (action === 'agent-format') { this.view = 'format'; this.notice = undefined; this.agents = await readProjectText(this.root, 'AGENTS.md', 1024 * 1024); }
    else if (action === 'format-copy') { await vscode.env.clipboard.writeText(withLanguage(this.spoken, formatBlock)); this.notice = { tone: 'ok', title: L('Kopiert', 'Copied'), text: L('Der Abschnitt liegt in der Zwischenablage.', 'The section is on the clipboard.') }; }
    else if (action === 'format-append') await this.addFormat();
    else if (action === 'view') { await this.read(); this.selected = { id: rest[1], line: Number(rest[0]) }; this.notice = undefined; this.view = 'detail'; }
    else if (action === 'check') await this.tick(`${rest[1]}:${rest[2]}`, rest[0] === '1');
    else if (action === 'edit' && this.shown) await this.startEdit(this.shown);
    else if (action === 'reload' && this.editing) { const original = this.editing.original; editDrafts.delete(this.editKey(original.id)); this.editing = undefined; this.resetForm(drafts.get(this.draftKey())); await this.startEdit(original); }
    else if (action === 'open-ticket' && this.selected) await this.open(this.selected.id, this.selected.line);
    else if (action === 'show') await this.open(rest[0]);
    else if (action === 'open-file') await this.open();
  }

  private async choose(name: string, folder = ''): Promise<void> {
    this.keepDraft();
    this.editing = undefined;
    await rememberTicketFile(this.root, this.state, folder ? `${folder}/${name}` : name);
    this.notice = undefined;
    await this.load();
  }

  private async addFormat(): Promise<void> {
    this.writing = true;
    try {
      await updateTicketFile(this.root, 'AGENTS.md', text => ({ text: withLanguage(this.spoken, () => appendFormat(text)), result: undefined }));
      this.logger.info(L('Ticketformat in AGENTS.md ergänzt.', 'Ticket format added to AGENTS.md.'));
      this.view = 'list';
      this.notice = { tone: 'ok', title: L('Ticketformat hinterlegt', 'Ticket format added'), text: L('AGENTS.md nennt jetzt, wie neue Tickets geschrieben werden.', 'AGENTS.md now says how new tickets are written.') };
    } catch (error: unknown) { this.fail(error); }
    finally { this.writing = false; }
    this.agents = await readProjectText(this.root, 'AGENTS.md', 1024 * 1024);
  }

  /** Package and hand-over. The ticket file is only read; the status stays as it is. */
  private async handOver(ids: readonly string[], again: boolean): Promise<void> {
    const agent = this.agent();
    // The second click of a double click arrives after the hand-over; its notice stays.
    if (!agent || !ids.length) return;
    this.notice = undefined; this.confirmAgain = false;
    await this.read();
    const selection = planSelection(this.tickets, ids);
    const problems = [...selection.problems, ...(this.problem ? [this.problem] : []), ...(this.unclosed() ? [L('Die Datei hat einen nicht geschlossenen Codeblock.', 'The file has an unclosed code block.')] : [])];
    if (problems.length) { this.notice = { tone: 'error', title: L('Nicht übergeben', 'Not handed over'), text: problems.join('\n') }; return; }
    const recent = selection.tickets.filter(ticket => Date.now() - (this.sent(ticket.id)?.at ?? 0) < RESEND_GUARD).map(ticket => ticket.id);
    if (recent.length && !again) {
      this.confirmAgain = true;
      this.notice = { tone: 'warn', title: L('Gerade erst übergeben', 'Just handed over'), text: L(`${recent.join(', ')} wurde in den letzten 10 Minuten an einen Agenten übergeben. Ein zweiter Lauf arbeitet parallel an denselben Dateien.`, `${recent.join(', ')} was handed to an agent within the last 10 minutes. A second run works on the same files in parallel.`) };
      return;
    }
    const keys = selection.tickets.map(ticket => this.editKey(ticket.id));
    if (keys.some(key => sending.has(key))) { this.notice = { tone: 'info', title: L('Übergabe läuft bereits', 'Hand-over already running'), text: ids.join(', ') }; return; }
    keys.forEach(key => sending.add(key));
    this.writing = true;
    try {
      const chosen = selection.tickets.map(ticket => ticket.id);
      const loaded = await this.loadedInstructions(agent);
      const made = await agentPackage(this.dispatch.extensionUri, this.root, this.file, chosen, this.state, loaded);
      if (!made) throw new DispatchError(L('Das Kontextpaket konnte nicht erstellt werden: Die Ticketauswahl hat sich geändert.', 'The context package could not be created: the ticket selection has changed.'));
      const prompt = `${made.text}\n${workingRules(chosen.length > 1, made.ticketFile, made.ticketOnly ? [] : agentAlTools(agent), { tickets: selection.tickets, loaded, conventions: this.conventions(),
        finished: selection.tickets.every(ticket => isFinished(ticket.status)) })}`;
      const result = await this.dispatch.agents.send(agent.id, { prompt, root: this.root,
        file: vscode.Uri.joinPath(this.root, ...this.file.split('/')), line: selection.tickets[0].line });
      const now = Date.now();
      await this.state.update(SENT, { ...this.state.get<Sent>(SENT), ...Object.fromEntries(keys.map(key => [key, { agent: agent.id, at: now }])) });
      await this.state.update(LAST_AGENT, agent.id);
      this.picked = [];
      this.logger.info(L(`${chosen.length} Ticket(s) an ${agent.label} übergeben (${result.state}, ${prompt.length} Zeichen).`, `${chosen.length} ticket(s) handed to ${agent.label} (${result.state}, ${prompt.length} characters).`));
      this.notice = { tone: result.state === 'prepared' ? 'warn' : 'ok', title: `${chosen.join(', ')} → ${agent.label}`,
        text: L(`${result.message}${made.warnings.filter(item => item.startsWith('AGENTS.md verlangt')).map(item => ` ${item}`).join('')} Prompt: ${prompt.length} Zeichen, geschätzt ${Math.ceil(prompt.length / 4)} Eingabe-Token (ohne das, was der Agent nachlädt).`, `${result.message}${made.warnings.filter(item => item.startsWith('AGENTS.md requires')).map(item => ` ${item}`).join('')} Prompt: ${prompt.length} characters, about ${Math.ceil(prompt.length / 4)} input tokens (without what the agent loads later).`) };
    } catch (error: unknown) {
      this.logger.error(L(`Übergabe an ${agent.label} fehlgeschlagen.`, `Hand-over to ${agent.label} failed.`));
      this.notice = { tone: 'error', title: L('Nicht übergeben', 'Not handed over'), text: error instanceof DispatchError ? error.message : L('Unerwarteter Fehler beim Erstellen des Kontextpakets.', 'Unexpected error while creating the context package.') };
    } finally {
      keys.forEach(key => sending.delete(key));
      this.writing = false;
    }
  }

  /** Instructions the agent reads by itself are not repeated in the prompt. */
  private async loadedInstructions(agent: AgentInfo): Promise<string[]> {
    if (await readProjectText(this.root, 'AGENTS.md') === undefined) return [];
    if (agent.id === 'codex') return ['AGENTS.md'];
    if (agent.id === 'copilot') return vscode.workspace.getConfiguration('chat', this.root).get<boolean>('useAgentsMdFile') === false ? [] : ['AGENTS.md'];
    return /^@AGENTS\.md\s*$/m.test(await readProjectText(this.root, 'CLAUDE.md') ?? '') ? ['AGENTS.md'] : [];
  }

  /** Leaving the form keeps what was typed, for new and for edited tickets. */
  private leaveForm(): void {
    this.keepDraft();
    if (this.editing) { this.editing = undefined; this.resetForm(drafts.get(this.draftKey())); }
  }

  private async tick(key: string, checked: boolean): Promise<void> {
    const shown = this.shown;
    if (!shown) return;
    await this.change(shown, (current, text) => tickTicket(current, key, checked, isoDate(new Date()), this.conventions(text)));
  }

  /** The status column of the overview; `key` is "line:id" of the row. */
  private async setRowStatus(key: string, value: string): Promise<void> {
    const [line, id] = key.split(':');
    const shown = this.find(id, Number(line));
    if (shown) await this.setMeta('status', value, shown);
  }

  /** Removes the chosen tickets from the file, only after an explicit confirmation that names them. */
  private async removePicked(): Promise<void> {
    const chosen = this.tickets.filter(ticket => this.picked.includes(ticket.id));
    if (!chosen.length || this.removing) return;
    this.removing = true;
    this.notice = undefined;
    const root = this.root, file = this.file;
    try {
      const names = chosen.map(ticket => `${ticket.id} · ${ticket.title}`);
      const listed = names.length > 15 ? [...names.slice(0, 15), L(`… und ${names.length - 15} weitere`, `… and ${names.length - 15} more`)] : names;
      const confirm = L('Löschen', 'Delete');
      const answer = await vscode.window.showWarningMessage(chosen.length > 1 ? L(`${chosen.length} Tickets aus ${file} löschen?`, `Delete ${chosen.length} tickets from ${file}?`) : L(`${chosen[0].id} aus ${file} löschen?`, `Delete ${chosen[0].id} from ${file}?`),
        { modal: true, detail: `${listed.join('\n')}\n\n${L('Der gesamte Inhalt wird aus der Datei entfernt. Frei werdende Nummern am Ende der Reihe können neu vergeben werden.', 'The whole content is removed from the file. Numbers that become free at the end of the series can be assigned again.')}` }, confirm);
      if (answer !== confirm) return;
      this.writing = true;
      await updateTicketFile(root, file, text => ({ text: removeTickets(text, chosen), result: undefined }));
      const ids = chosen.map(ticket => ticket.id);
      const sent = { ...this.state.get<Sent>(SENT) };
      for (const id of ids) { const key = `${root.toString()}#${file}#${id}`; delete sent[key]; editDrafts.delete(key); }
      await this.state.update(SENT, sent);
      this.picked = this.picked.filter(id => !ids.includes(id));
      this.logger.info(L(`Tickets gelöscht: ${ids.join(', ')}.`, `Tickets deleted: ${ids.join(', ')}.`));
      this.notice = { tone: 'ok', title: ids.length > 1 ? L(`${ids.length} Tickets gelöscht`, `${ids.length} tickets deleted`) : L(`${ids[0]} gelöscht`, `${ids[0]} deleted`), text: L(`${ids.join(', ')} aus ${file} entfernt.`, `${ids.join(', ')} removed from ${file}.`) };
    } catch (error: unknown) {
      this.logger.error(L('Tickets konnten nicht gelöscht werden.', 'The tickets could not be deleted.'));
      this.notice = { tone: 'error', title: L('Nicht gelöscht', 'Not deleted'), text: error instanceof Error && error.name !== 'TypeError' && !('code' in error) ? error.message : L('Unerwarteter Fehler beim Löschen.', 'Unexpected error while deleting.') };
    } finally { this.writing = false; this.removing = false; }
    await this.read();
  }

  private async setMeta(field: 'status' | 'priority', value: string, shown = this.shown): Promise<void> {
    if (!shown || !value) return;
    const written = `${field}Text` as const;
    await this.change(shown, (current, text) => {
      if (current[written] !== shown[written]) throw new TicketFileError(L(`${FIELD_NAMES[field]} von ${shown.id} wurde inzwischen auf „${current[written] ?? '–'}“ geändert.`, `${FIELD_NAMES[field]} of ${shown.id} has meanwhile been changed to "${current[written] ?? '–'}".`));
      return editTicket(current, { [field]: value }, isoDate(new Date()), this.conventions(text));
    });
  }

  /** One direct change from the detail view, applied to the ticket as it is in the file now. */
  private async change(shown: ParsedTicket, next: (current: ParsedTicket, file: string) => string): Promise<void> {
    this.notice = undefined;
    this.writing = true;
    try {
      await updateTicketFile(this.root, this.file, text => ({ text: replaceTicket(text, shown, current => next(current, text)), result: undefined }));
      this.logger.info(L(`Ticket ${shown.id} geändert.`, `Ticket ${shown.id} changed.`));
    } catch (error: unknown) { this.fail(error); }
    finally { this.writing = false; }
    await this.read();
  }

  private find(id: string, line?: number): ParsedTicket | undefined {
    const matches = this.tickets.filter(ticket => ticket.id === id);
    return matches.find(ticket => ticket.line === line) ?? matches[0];
  }

  /** Opens the file only on request, at the ticket's heading. */
  private async open(id?: string, line?: number): Promise<void> {
    await this.read();
    const ticket = id ? this.find(id, line) : undefined;
    const file = await readTicketFile(this.root, this.file);
    if (!file.exists) { this.notice = { tone: 'warn', title: L('Keine Datei', 'No file'), text: L(`${this.file} wird mit dem ersten Ticket angelegt.`, `${this.file} is created with the first ticket.`) }; return; }
    const position = new vscode.Position(ticket?.line ?? 0, 0);
    await vscode.window.showTextDocument(file.uri, { selection: new vscode.Range(position, position), preview: true });
  }

  private async startEdit(ticket: ParsedTicket): Promise<void> {
    await this.read();
    const original = this.find(ticket.id, ticket.line);
    if (!original) { this.notice = { tone: 'error', title: L('Nicht gefunden', 'Not found'), text: L(`${ticket.id} ist nicht mehr in ${this.file}.`, `${ticket.id} is no longer in ${this.file}.`) }; this.view = 'list'; return; }
    this.keepDraft();
    this.view = 'form'; this.notice = undefined;
    const kept = editDrafts.get(this.editKey(original.id));
    if (kept) {
      this.resetForm(kept.values);
      this.editing = kept.editing;
      this.notice = { tone: 'info', title: L('Nicht gespeicherte Eingaben wiederhergestellt', 'Unsaved inputs restored'), text: L('„Verwerfen und neu laden“ zeigt den Stand der Datei.', '"Discard and reload" shows the state of the file.') };
      this.follow();
      return;
    }
    const inputs = ticketInputs(original);
    this.editing = { original, before: inputs.values, fields: inputs.fields, conflicts: [] };
    this.resetForm({ ...emptyForm(), ...inputs.values });
  }

  private fail(error: unknown): void {
    // Only own messages are shown; others could carry paths or content.
    const text = error instanceof TicketFileError || (error instanceof Error && error.name === 'Error' && !('code' in error)) ? error.message : L('Unerwarteter Fehler beim Speichern.', 'Unexpected error while saving.');
    this.logger.error(L('Ticket konnte nicht gespeichert werden.', 'The ticket could not be saved.'));
    this.notice = { tone: 'error', title: L('Nicht gespeichert', 'Not saved'), text: L(`${text} Ihre Eingaben bleiben erhalten.`, `${text} Your inputs are kept.`) };
  }

  private async create(): Promise<void> {
    // A second click on the already emptied form does nothing.
    if (!this.values.title && !this.values.requirements && this.notice?.ticket) return;
    this.submitted = true;
    this.errors = this.validate();
    this.notice = undefined;
    if (Object.keys(this.errors).length) return;
    this.writing = true;
    try {
      const mode = this.mode();
      // The number is determined from the file as it is at the moment of writing.
      const id = await updateTicketFile(this.root, this.file, text => {
        const ids = parseTicketFile(text).map(ticket => ticket.id);
        const prefix = resolvePrefix(prefixSetting(this.root), this.facts.affix, ids);
        const external = mode === 'external' ? externalTicketId(this.values.externalId, prefix) : undefined;
        const number = external?.id ?? nextId(prefix, ids);
        if (ids.some(other => idKey(other) === idKey(number))) throw new TicketFileError(L(`${number} existiert bereits in ${this.file}.`, `${number} already exists in ${this.file}.`));
        this.text = text;
        const ticket = assertTicket(this.draft(number, external?.externalId ?? null));
        return { text: withLanguage(this.spoken, () => appendTicket(text, renderTicket(ticket, this.conventions(text)))), result: number };
      });
      this.logger.info(L(`Ticket ${id} angelegt.`, `Ticket ${id} created.`));
      drafts.delete(this.draftKey());
      this.resetForm();
      this.notice = { tone: 'ok', title: L(`${id} erstellt`, `${id} created`), text: L(`Am Ende von ${this.file} gespeichert.`, `Saved at the end of ${this.file}.`), ticket: id };
    } catch (error: unknown) { this.fail(error); }
    finally { this.writing = false; }
    await this.read();
    this.locations = await findTicketLocations(this.root);
  }

  private async saveEdit(overwrite: boolean): Promise<void> {
    let editing = this.editing!;
    this.submitted = true;
    this.errors = this.validate();
    this.notice = undefined;
    if (Object.keys(this.errors).length) return;
    // Overwriting is explicit and only concerns the fields that were named as conflicting.
    if (overwrite) {
      const theirs = ticketInputs(editing.original).values;
      editing = { ...editing, conflicts: [], before: { ...editing.before, ...Object.fromEntries(editing.conflicts.map(field => [field, theirs[field]])) } };
      this.editing = editing;
    }
    this.writing = true;
    const id = editing.original.id;
    try {
      const changed = await updateTicketFile(this.root, this.file, text => {
        const next = replaceTicket(text, editing.original, current => {
          const merged = rebase(editing.before, fieldValues(this.values), editing.fields, ticketInputs(current));
          if (merged.conflicts.length) throw new ConflictError(merged, current);
          return editTicket(current, this.changes(merged), isoDate(new Date()), this.conventions(text));
        });
        return { text: next, result: next !== text };
      });
      editDrafts.delete(this.editKey(id));
      this.selected = { id, line: editing.original.line };
      this.editing = undefined;
      this.resetForm(drafts.get(this.draftKey()));
      this.view = 'detail';
      this.notice = changed ? { tone: 'ok', title: L(`${id} gespeichert`, `${id} saved`), text: this.file } : { tone: 'info', title: L('Keine Änderung', 'No change'), text: L(`${id} ist unverändert.`, `${id} is unchanged.`) };
    } catch (error: unknown) {
      if (error instanceof ConflictError) this.apply(error.merged, error.current);
      else this.fail(error);
    }
    finally { this.writing = false; }
    await this.read();
  }
}

/** The folder of the active editor, else the first one; other projects can be chosen in the panel. */
function ticketRoot(): vscode.Uri | undefined {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const active = vscode.window.activeTextEditor?.document.uri;
  const root = (active ? vscode.workspace.getWorkspaceFolder(active) : undefined)?.uri ?? folders[0]?.uri;
  if (root) validateRootUri(root);
  return root;
}

export function registerTicketCommands(state: vscode.Memento, logger: Logger, cockpit: Cockpit, dispatch: Dispatch): vscode.Disposable[] {
  const open = (start: 'list' | 'form') => () => runCommand(logger, async () => {
    // Without an open folder the same folder choice as in the other commands applies.
    const root = ticketRoot() ?? await resolveWorkspaceRoot();
    if (!root) return;
    const flow = cockpit.open(context => new TicketFlow(context, state, logger, start, root, dispatch));
    if (!flow) return;
    // Indexing symbols takes a while the first time; it starts while the tickets are being chosen.
    warmSymbols((vscode.workspace.workspaceFolders ?? []).map(folder => folder.uri), 'warm');
    await flow.load();
    cockpit.refresh(flow);
  }, 'Tickets');
  return [vscode.commands.registerCommand(NEW_TICKET_COMMAND, open('form')), vscode.commands.registerCommand(TICKETS_COMMAND, open('list'))];
}
