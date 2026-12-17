import * as vscode from 'vscode';
import { IndexedProject, indexProject } from '../analysis/indexProject';
import { moduleDocPath } from '../core/architecture/documents';
import { inputFingerprint } from '../core/context/drift';
import { Gate } from '../core/quality/gates';
import { dependencyIds } from '../core/agents/dispatch';
import { idKey } from '../core/tickets/numbering';
import { parseTicketFile } from '../core/tickets/parser';
import { findProjectScope, ProjectScope } from '../analysis/projectScope';
import { appFolderOf, scopeIndex } from '../core/context/scope';
import { AL_STANDARD_PATH } from '../core/guidelines';
import { relatedFiles } from '../analysis/relatedFiles';
import { AppSymbols, missingSymbols, prerequisiteGaps } from '../core/context/gaps';
import { isDocumentationOnly } from '../core/context/intent';
import { ticketFindings } from '../core/tickets/integrity';
import { confirmStandardObjects, warmSymbols } from '../analysis/standardObjects';
import { entryObjects } from '../core/context/relevance';
import { dependencyNames, standardObjects, subjectText } from '../core/context/focus';
import { DocumentUpdate } from '../core/context/update';
import { applyDocumentUpdates, UPDATE_LOG } from '../generation/updateDocuments';
import { documentUpdates } from './drift';
import { handoffPrompt } from '../core/context/handoff';
import { buildContextPackage, ContextPackage, STANDARD_PATH } from '../core/context/package';
import { createHash } from 'node:crypto';
import { combineTickets, parseTickets, Ticket, ticketLabel } from '../core/context/ticket';
import { GUIDELINE_IDS, guidelinePath } from '../core/guidelines';
import { Logger } from '../logging/logger';
import { BundledTemplates, loadBundledTemplates } from '../templates/bundled';
import { projectTemplates } from '../workspace/projectLanguage';
import { Cockpit, Flow, FlowContext } from '../ui/cockpit/panel';
import { ClientEvent, Page } from '../core/ui/model';
import { contextModulesPage, contextResultPage, contextTicketsPage, driftPage, writable } from '../core/ui/pages';
import { openSuggestion } from '../ui/suggestions';
import { readProjectText } from '../workspace/readText';
import { activeTicketFile } from '../workspace/ticketProject';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { runCommand } from './runCommand';
import { L } from '../core/locale';

export const CONTEXT_COMMAND = 'alAgentura.createContextPackage';
export const DRIFT_COMMAND = 'alAgentura.checkContextDrift';
const STATE = 'alAgentura.context.v1';
type Packages = Record<string, { readonly ticket: string; readonly ticketIds?: readonly string[]; readonly modules: readonly string[]; readonly fingerprint: string; readonly file?: string }>;
/** One stable key per chosen set of tickets. */
const setKey = (ids: readonly string[]) => (ids.length === 1 ? ids[0] : `set-${createHash('sha256').update(ids.join('\n')).digest('hex').slice(0, 10)}`);

const DOCUMENTS = ['AGENTS.md', STANDARD_PATH, 'docs/engineering/CONTROLADDIN_BRIDGE.md', 'docs/CONVENTIONS.md', 'docs/QUALITY.md',
  'docs/PROJECT.md', 'docs/INTERFACES.md', 'docs/ARCHITECTURE.md', 'docs/SECURITY.md', ...GUIDELINE_IDS.map(guidelinePath)];

/** Rules that every level between the project root and the app adds, and documents an app has of its own. */
const LEVEL_RULES = ['AGENTS.md', 'docs/CONVENTIONS.md', AL_STANDARD_PATH];
const LEVEL_DOCUMENTS = ['docs/PROJECT.md', 'docs/ARCHITECTURE.md', 'docs/INTERFACES.md'];

interface Scoped {
  readonly root: vscode.Uri; readonly scope: ProjectScope; readonly project: IndexedProject; readonly appFolder: string;
  readonly documents: Record<string, string>; readonly inherited: { required: string[]; optional: string[] };
}

/** The project the chosen folder and ticket file belong to, narrowed to the chosen app. */
async function gather(bundle: BundledTemplates, opened: vscode.Uri, file: string, token?: vscode.CancellationToken): Promise<Scoped> {
  const scope = await findProjectScope(opened, file);
  const root = scope.projectRoot;
  const whole = await indexProject(root, bundle, token);
  const appFolder = appFolderOf(whole.index.apps, scope.ticketFile, scope.chosen);
  const project = { ...whole, index: scopeIndex(whole.index, appFolder) };
  const documents: Record<string, string> = {};
  const inherited = { required: [] as string[], optional: [] as string[] };
  const add = async (key: string, uri: vscode.Uri, path: string, list?: string[]) => {
    const text = await readProjectText(uri, path);
    if (text === undefined) return;
    documents[key] = text;
    list?.push(key);
  };
  for (const item of scope.inherited) await add(item.path, item.uri.with({ path: item.uri.path.slice(0, -'/AGENTS.md'.length) }), 'AGENTS.md', inherited.required);
  for (const path of [...DOCUMENTS, ...(project.spec?.modules.map(moduleDocPath) ?? [])]) await add(path, root, path);
  const parts = appFolder ? appFolder.split('/') : [];
  for (let depth = 1; depth <= parts.length; depth++) {
    const level = parts.slice(0, depth).join('/');
    for (const path of LEVEL_RULES) await add(`${level}/${path}`, root, `${level}/${path}`, inherited.required);
    for (const path of LEVEL_DOCUMENTS) await add(`${level}/${path}`, root, `${level}/${path}`, inherited.optional);
  }
  return { root, scope, project, appFolder, documents, inherited };
}

/** Inputs whose change makes a package for these modules outdated. */
function fingerprintFor(project: IndexedProject, documents: Record<string, string>, ticketBody: string, modules: readonly string[]): string {
  const names = new Set(modules.flatMap(key => project.spec?.modules.filter(module => module.id === key || module.name === key).map(module => module.name) ?? [key]));
  const files = project.index.modules.filter(module => !names.size || names.has(module.name)).flatMap(module => module.files);
  const objects = project.index.objects.filter(object => !names.size || files.includes(object.file)).map(object => `${object.file}:${object.type}:${object.id}:${object.name}`);
  return inputFingerprint({ ...documents, ticket: ticketBody, spec: JSON.stringify(project.spec ?? null), apps: JSON.stringify(project.index.apps),
    files: files.sort().join('\n'), objects: objects.sort().join('\n') });
}

async function load(extensionUri: vscode.Uri): Promise<{ root: vscode.Uri; bundle: BundledTemplates; project: IndexedProject } | undefined> {
  const root = await resolveWorkspaceRoot();
  if (!root) return undefined;
  const bundle = await projectTemplates(extensionUri, root);
  const project = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: L('AL Agentura: Projekt wird gelesen', 'AL Agentura: Reading the project'), cancellable: true },
    (_progress, token) => indexProject(root, bundle, token));
  return { root, bundle, project };
}


interface ContextEnv {
  readonly root: vscode.Uri; readonly bundle: BundledTemplates; readonly project: IndexedProject; readonly tickets: readonly Ticket[]; readonly file: string; readonly state: vscode.Memento; readonly logger: Logger;
  readonly available: readonly { id: string; label: string }[];
}

/** The AL app folders of the project and what makes their symbols differ: location and dependencies. */
function appsOf(root: vscode.Uri, project: IndexedProject): { apps: vscode.Uri[]; key: string } {
  return { apps: project.index.apps.map(app => (app.path ? vscode.Uri.joinPath(root, ...app.path.split('/')) : root)),
    key: `${root.toString()} ${JSON.stringify(project.index.apps)}` };
}

/** Status of the tickets named as dependencies, without their text. */
async function prerequisitesOf(root: vscode.Uri, file: string, ticket: Ticket): Promise<{ id: string; title: string; status?: string }[]> {
  const all = parseTicketFile(await readProjectText(root, file, 4 * 1024 * 1024) ?? '');
  const chosen = ticket.ids ?? [ticket.id];
  const needed = new Set(all.filter(item => chosen.includes(item.id)).flatMap(dependencyIds));
  return all.filter(item => needed.has(idKey(item.id)) && !chosen.includes(item.id))
    .map(item => ({ id: item.id, title: item.title, ...(item.statusText ? { status: item.statusText } : {}) }));
}

/** The harness nearest to the app, at most up to the project root. */
async function harnessOf(root: vscode.Uri, appFolder: string): Promise<{ harness?: { gates: readonly Gate[]; adaptive: boolean; baseline: boolean; folder: string } }> {
  const parts = appFolder ? appFolder.split('/') : [];
  for (let depth = parts.length; depth >= 0; depth--) {
    const folder = parts.slice(0, depth).join('/'), at = (path: string) => (folder ? `${folder}/${path}` : path);
    const config = await readProjectText(root, at('harness/harness.config.json'), 1024 * 1024);
    if (config === undefined) continue;
    const runner = await readProjectText(root, at('harness/run.mjs'), 1024 * 1024);
    try {
      const gates = (JSON.parse(config) as { gates?: unknown }).gates;
      if (runner === undefined || !Array.isArray(gates) || !gates.every(gate => typeof (gate as Gate)?.id === 'string')) return {};
      return { harness: { gates: gates as Gate[], adaptive: runner.includes("option('--since')") && (gates as Gate[]).some(gate => gate.appliesTo), folder, baseline: runner.includes("'--since-baseline'") } };
    } catch { return {}; }
  }
  return {};
}

/** Symbol search covers the whole window; other AL projects there must not answer for this app. */
async function ambiguousSymbols(apps: readonly vscode.Uri[]): Promise<boolean> {
  const own = new Set(apps.map(uri => uri.toString().replace(/\/$/, '')));
  const version = async (folder: vscode.Uri) => {
    try { return String((JSON.parse(await readProjectText(folder, 'app.json', 1024 * 1024) ?? '') as { application?: unknown }).application ?? ''); }
    catch { return undefined; }
  };
  const others: (string | undefined)[] = [];
  for (const folder of vscode.workspace.workspaceFolders ?? [])
    if (!own.has(folder.uri.toString().replace(/\/$/, '')) && await readProjectText(folder.uri, 'app.json', 1024 * 1024) !== undefined) others.push(await version(folder.uri));
  if (!others.length) return false;
  for (const app of apps) {
    const mine = await version(app);
    let symbols: [string, vscode.FileType][] = [];
    try { symbols = await vscode.workspace.fs.readDirectory(vscode.Uri.joinPath(app, '.alpackages')); } catch { /* none */ }
    if (others.every(other => other === mine) && symbols.some(([name]) => /base application/i.test(name))) return false;
  }
  return true;
}

/** Symbol packages each app of the project lacks; read only inside the project. */
async function symbolGaps(root: vscode.Uri, project: IndexedProject): Promise<string[]> {
  const found: AppSymbols[] = [], own: string[] = [];
  for (const app of project.index.apps) {
    const folder = app.path ? vscode.Uri.joinPath(root, ...app.path.split('/')) : root;
    let manifest: AppSymbols['manifest'] & { readonly id?: unknown };
    try { manifest = JSON.parse((await readProjectText(folder, 'app.json', 1024 * 1024) ?? '').replace(/^\uFEFF/, '')) as typeof manifest; }
    catch { continue; }
    if (typeof manifest.id === 'string') own.push(manifest.id);
    let packages: string[] = [];
    try { packages = (await vscode.workspace.fs.readDirectory(vscode.Uri.joinPath(folder, '.alpackages'))).map(([name]) => name); } catch { /* none */ }
    found.push({ folder: app.path, manifest, packages });
  }
  return [...new Set(found.flatMap(app => missingSymbols(app, own).map(name => (found.length > 1 ? `${app.folder || '.'}: ${name}` : name))))];
}

/** The one way a package is made, for the manual flow and for handing tickets to an agent. */
async function makePackage(scoped: Scoped, opened: vscode.Uri, ticket: Ticket, modules: readonly string[], state: vscode.Memento,
  reference: { readonly loaded: readonly string[] }): Promise<ContextPackage> {
  const { root, scope, project, appFolder, documents, inherited } = scoped;
  const budget = vscode.workspace.getConfiguration('alAgentura', opened).get<number>('context.budgetCharacters');
  const subject = subjectText(ticket.title, ticket.body);
  const entries = entryObjects(subject, project.index.objects);
  const { apps, key } = appsOf(root, project);
  const symbols = async () => (await ambiguousSymbols(apps)
    ? { objects: [], unavailable: L('im Fenster sind weitere AL-Projekte offen; die Symbole lassen sich nicht sicher zuordnen', 'other AL projects are open in this window; the symbols cannot be assigned reliably') }
    : confirmStandardObjects(apps, key, standardObjects(subject), dependencyNames(ticket.body)));
  const [related, confirmed] = await Promise.all([relatedFiles(root, entries), symbols()]);
  const files = new Set([...project.index.objects.map(object => object.file), ...project.index.modules.flatMap(module => module.files), ...project.index.tests]);
  const ids = ticket.ids ?? [ticket.id];
  // The whole file is judged, so that evidence under a neighbouring ticket is noticed.
  const written = parseTicketFile(await readProjectText(root, scope.ticketFile, 4 * 1024 * 1024) ?? '');
  const clarify = ticketFindings(written).filter(finding => ids.includes(finding.id)).map(finding => finding.text);
  const sections = { file: scope.ticketFile, places: written.filter(item => ids.includes(item.id)).map(item => ({ id: item.id, from: item.line + 1,
    to: item.line + item.raw.replace(/\s+$/, '').split('\n').length })) };
  const gaps = prerequisiteGaps({ documentationOnly: isDocumentationOnly(ticket.title, subject), subject, symbols: await symbolGaps(root, project), hasTests: project.index.tests.length > 0 });
  const value = buildContextPackage({ ticket, clarify, gaps, sections, modules, documents, index: project.index, related: related.filter(item => files.has(item.file)),
    confirmed: confirmed.objects, ...(confirmed.unavailable ? { unconfirmedBecause: confirmed.unavailable } : {}), ...(budget ? { budget } : {}),
    ...(project.spec ? { spec: project.spec } : {}), reference, inherited,
    ...(scope.chosen ? { base: { name: root.path.split('/').filter(Boolean).at(-1) ?? '', chosen: scope.chosen } } : {}),
    prerequisites: await prerequisitesOf(root, scope.ticketFile, ticket), ...await harnessOf(root, appFolder) });
  const packages = state.get<Packages>(STATE) ?? {};
  await state.update(STATE, { ...packages, [`${opened.toString()}#${setKey(ids)}`]: { ticket: ticketLabel(ids), ticketIds: ids, modules,
    file: scope.ticketFile.slice(scope.chosen ? scope.chosen.length + 1 : 0), fingerprint: fingerprintFor(project, documents, ticket.body, modules) } });
  return value;
}

/** The package for chosen tickets without the panel steps: the modules are those the tickets name. */
export async function agentPackage(extensionUri: vscode.Uri, opened: vscode.Uri, file: string, ids: readonly string[], state: vscode.Memento,
  loaded: readonly string[]): Promise<(ContextPackage & { readonly ticketFile: string }) | undefined> {
  const text = await readProjectText(opened, file, 4 * 1024 * 1024);
  const all = parseTickets(text ?? '');
  const tickets = ids.flatMap(id => all.filter(ticket => ticket.id === id));
  if (tickets.length !== ids.length) return undefined;
  const scoped = await gather(await loadBundledTemplates(extensionUri), opened, file);
  const ticket = combineTickets(tickets);
  const known = scoped.project.spec?.modules.map(module => ({ id: module.id, label: module.name })) ?? scoped.project.index.modules.map(module => ({ id: module.name, label: module.name }));
  const modules = known.filter(item => ticket.modules.some(value => value === item.id || value === item.label)).map(item => item.id);
  // What the agent reads by itself lies in the opened folder.
  const own = loaded.map(path => (scoped.scope.chosen ? `${scoped.scope.chosen}/${path}` : path));
  return { ...await makePackage(scoped, opened, ticket, modules, state, { loaded: own }), ticketFile: scoped.scope.ticketFile };
}

/** Tickets, modules, package: three small steps in the panel instead of a chain of pickers. */
class ContextFlow implements Flow {
  private step: 'tickets' | 'modules' | 'result' = 'tickets';
  private selected: string[] = [];
  private modules: string[] = [];
  private value: ContextPackage | undefined;
  private ids: readonly string[] = [];
  private copied: 'package' | 'prompt' | undefined;
  constructor(private readonly context: FlowContext, private readonly env: ContextEnv) {}

  private chosen(): Ticket[] { return this.env.tickets.filter(ticket => this.selected.includes(ticket.id)); }
  private label(): string { return ticketLabel(this.chosen().map(ticket => ticket.id)); }

  render(): Page {
    if (this.step === 'tickets') return contextTicketsPage(this.env.tickets, this.selected, this.env.file);
    if (this.step === 'modules') return contextModulesPage(this.env.available, this.modules, this.label());
    return contextResultPage(this.value!, this.label(), this.copied);
  }

  private preselect(): void {
    const wanted = combineTickets(this.chosen()).modules;
    this.modules = this.env.available.filter(item => wanted.some(value => value === item.id || value === item.label)).map(item => item.id);
  }

  async onEvent(event: ClientEvent): Promise<void> {
    if (event.type === 'set') {
      if (event.id === 'tickets') this.selected = this.env.tickets.map(ticket => ticket.id).filter(id => (event.value as readonly string[]).includes(id));
      else if (event.id === 'modules') this.modules = [...event.value as readonly string[]];
      return;
    }
    const id = event.id;
    if (event.type === 'step') {
      if (id === 'tickets') this.step = 'tickets';
      else if (id === 'modules' && this.selected.length) { if (this.step === 'tickets') this.preselect(); this.step = 'modules'; }
      else if (id === 'result' && this.value) this.step = 'result';
      return;
    }
    if (id === 'close') { this.context.close(); return; }
    if (id === 'next' && this.selected.length) { this.preselect(); this.step = 'modules'; }
    else if (id === 'back') this.step = 'tickets';
    else if (id === 'restart') { this.value = undefined; this.copied = undefined; this.step = 'tickets'; }
    else if (id === 'create') await this.create();
    else if (id === 'copy-package' || id === 'copy-prompt') {
      await vscode.env.clipboard.writeText(id === 'copy-package' ? this.value!.text : handoffPrompt(this.ids, this.env.file, combineTickets(this.chosen()).body));
      this.copied = id === 'copy-package' ? 'package' : 'prompt';
    }
  }

  private async create(): Promise<void> {
    const { root, bundle, state, file } = this.env;
    const ticket = combineTickets(this.chosen());
    this.ids = ticket.ids ?? [ticket.id];
    // The agent works in the project, so documents are named rather than copied into the text.
    this.value = await makePackage(await gather(bundle, root, file), root, ticket, this.modules, state, { loaded: [] });
    this.copied = undefined;
    this.step = 'result';
  }
}

export function registerContextCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger, cockpit: Cockpit): vscode.Disposable {
  return vscode.commands.registerCommand(CONTEXT_COMMAND, () => runCommand(logger, async () => {
    // Which folder, and with it which ticket list, is the user's choice; shared rules are found from there.
    const root = await resolveWorkspaceRoot();
    if (!root) return;
    const bundle = await loadBundledTemplates(extensionUri);
    const file = await activeTicketFile(root, state);
    const tickets = parseTickets(await readProjectText(root, file, 4 * 1024 * 1024) ?? '');
    if (!tickets.length) { void vscode.window.showWarningMessage(L(`AL Agentura: Keine Tickets (## Überschriften) in ${file}.`, `AL Agentura: No tickets (## headings) in ${file}.`)); return; }
    const { root: projectRoot, project } = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: L('AL Agentura: Projekt wird gelesen', 'AL Agentura: Reading the project'), cancellable: true },
      (_progress, token) => gather(bundle, root, file, token));
    const available = project.spec?.modules.map(module => ({ label: module.name, id: module.id })) ?? project.index.modules.map(module => ({ label: module.name, id: module.name }));
    const { apps, key } = appsOf(projectRoot, project);
    warmSymbols(apps, key);
    cockpit.open(context => new ContextFlow(context, { root, bundle, project, tickets, file, state, logger, available }));
  }, L('Kontextpaket', 'Context package')));
}

/** Drift view: the check, the selection of documents to refresh, and read-only comparisons. */
class DriftFlow implements Flow {
  private data: Parameters<typeof driftPage>[0] | undefined;
  private updates: readonly DocumentUpdate[] = [];
  constructor(private readonly context: FlowContext, private readonly env: { root: vscode.Uri; bundle: BundledTemplates; project: IndexedProject; state: vscode.Memento; logger: Logger }) {}

  async load(message?: string): Promise<void> {
    const { root, bundle, project, state } = this.env;
    const active = await activeTicketFile(root, state);
    const saved = Object.entries(state.get<Packages>(STATE) ?? {}).filter(([key]) => key.startsWith(`${root.toString()}#`)).map(([, value]) => value);
    const packages: string[] = [];
    for (const value of saved) {
      const file = value.file ?? active;
      const scoped = await gather(bundle, root, file);
      const tickets = parseTickets(await readProjectText(root, file, 4 * 1024 * 1024) ?? '');
      const found = (value.ticketIds ?? [value.ticket]).map(id => tickets.find(item => item.id === id));
      const body = found.length === 1 ? found[0]?.body : combineTickets(found.filter((item): item is Ticket => item !== undefined)).body;
      packages.push(found.some(item => !item) || fingerprintFor(scoped.project, scoped.documents, body ?? '', value.modules) !== value.fingerprint
        ? L(`${value.ticket}: veraltet – neu erzeugen`, `${value.ticket}: outdated – generate again`) : L(`${value.ticket}: aktuell`, `${value.ticket}: up to date`));
    }
    const updates = await documentUpdates(root, bundle);
    this.updates = updates ?? [];
    const unlisted = project.spec ? project.index.modules.filter(module => !project.spec!.modules.some(known => known.name === module.name)).map(module => module.name) : [];
    this.data = { updates, packages, unlisted, issues: project.index.issues.map(issue => `${issue.path || '.'}: ${issue.message}`),
      selected: this.updates.filter(item => writable(item) && item.action !== 'create' && !item.optIn).map(item => item.path), ...(message ? { message } : {}) };
  }

  render(): Page {
    return this.data ? driftPage(this.data) : { id: 'drift', title: L('Kontextstand', 'Context state'), icon: 'refresh', blocks: [], actions: [], busy: L('Dokumentation wird geprüft …', 'Checking documentation …') };
  }

  /** Loads and shows the result; the panel is already open with a progress text. */
  async show(message?: string): Promise<void> { await this.load(message); this.context.refresh(); }

  async onEvent(event: ClientEvent): Promise<void> {
    if (event.type === 'set' && event.id === 'updates') { this.data = { ...this.data!, selected: [...event.value as readonly string[]] }; return; }
    if (event.type !== 'action') return;
    if (event.id === 'close') { this.context.close(); return; }
    if (event.id === 'recheck') { await this.load(); return; }
    if (event.id.startsWith('compare:')) {
      const found = this.updates.find(item => (item.action === 'conflict' || item.optIn) && `compare:${item.path}` === event.id);
      if (found?.after !== undefined) await openSuggestion(this.env.root, found.path, found.after);
      return;
    }
    if (event.id === 'update') {
      const picked = this.updates.filter(item => writable(item) && this.data!.selected.includes(item.path));
      if (!picked.length) return;
      const result = await applyDocumentUpdates(this.env.root, picked, new Date().toISOString());
      this.env.logger.info(L(`Dokumentation: ${result.written.length} geändert, ${result.skipped.length} übersprungen.`, `Documentation: ${result.written.length} changed, ${result.skipped.length} skipped.`));
      await this.load(L(`${result.written.length} Datei(en) geändert${result.written.length ? `, protokolliert in ${UPDATE_LOG}` : ''}.`, `${result.written.length} file(s) changed${result.written.length ? `, logged in ${UPDATE_LOG}` : ''}.`) +
        (result.skipped.length ? L(` Übersprungen: ${result.skipped.map(item => `${item.path} (${item.reason})`).join(', ')}`, ` Skipped: ${result.skipped.map(item => `${item.path} (${item.reason})`).join(', ')}`) : ''));
    }
  }
}

export function registerDriftCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger, cockpit: Cockpit): vscode.Disposable {
  return vscode.commands.registerCommand(DRIFT_COMMAND, () => runCommand(logger, async () => {
    const loaded = await load(extensionUri);
    if (!loaded) return;
    await openDrift(cockpit, { ...loaded, state, logger });
  }, L('Kontextprüfung', 'Context check')));
}

/** Shared with "Projekt verbessern": after the specification changed, the documents follow here. */
export async function openDrift(cockpit: Cockpit, env: { root: vscode.Uri; bundle: BundledTemplates; project: IndexedProject; state: vscode.Memento; logger: Logger }, message?: string): Promise<void> {
  const flow = cockpit.open(context => new DriftFlow(context, env));
  await flow?.show(message);
}
