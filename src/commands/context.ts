import * as vscode from 'vscode';
import { IndexedProject, indexProject } from '../analysis/indexProject';
import { moduleDocPath } from '../core/architecture/documents';
import { inputFingerprint } from '../core/context/drift';
import { DocumentUpdate } from '../core/context/update';
import { applyDocumentUpdates, UPDATE_LOG } from '../generation/updateDocuments';
import { documentUpdates } from './drift';
import { handoffPrompt } from '../core/context/handoff';
import { buildContextPackage, describeContext, STANDARD_PATH } from '../core/context/package';
import { createHash } from 'node:crypto';
import { combineTickets, parseTickets, Ticket, ticketLabel } from '../core/context/ticket';
import { GUIDELINE_IDS, guidelinePath } from '../core/guidelines';
import { Logger } from '../logging/logger';
import { BundledTemplates, loadBundledTemplates } from '../templates/bundled';
import { showReport } from '../ui/reportView';
import { compareSuggestions } from '../ui/suggestions';
import { readProjectText } from '../workspace/readText';
import { resolveWorkspaceRoot } from '../workspace/resolveWorkspace';
import { runCommand } from './runCommand';

export const CONTEXT_COMMAND = 'alAgentura.createContextPackage';
export const DRIFT_COMMAND = 'alAgentura.checkContextDrift';
const STATE = 'alAgentura.context.v1';
type Packages = Record<string, { readonly ticket: string; readonly ticketIds?: readonly string[]; readonly modules: readonly string[]; readonly fingerprint: string }>;
/** One stable key per chosen set of tickets. */
const setKey = (ids: readonly string[]) => (ids.length === 1 ? ids[0] : `set-${createHash('sha256').update(ids.join('\n')).digest('hex').slice(0, 10)}`);

const DOCUMENTS = ['AGENTS.md', STANDARD_PATH, 'docs/engineering/CONTROLADDIN_BRIDGE.md', 'docs/CONVENTIONS.md', 'docs/QUALITY.md',
  'docs/PROJECT.md', 'docs/INTERFACES.md', 'docs/ARCHITECTURE.md', 'docs/SECURITY.md', ...GUIDELINE_IDS.map(guidelinePath)];

async function readDocuments(root: vscode.Uri, project: IndexedProject): Promise<Record<string, string>> {
  const documents: Record<string, string> = {};
  for (const path of [...DOCUMENTS, ...(project.spec?.modules.map(moduleDocPath) ?? [])]) {
    const text = await readProjectText(root, path);
    if (text !== undefined) documents[path] = text;
  }
  return documents;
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
  const bundle = await loadBundledTemplates(extensionUri);
  const project = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AL Agentura: Projekt wird gelesen', cancellable: true },
    (_progress, token) => indexProject(root, bundle, token));
  return { root, bundle, project };
}

export function registerContextCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(CONTEXT_COMMAND, () => runCommand(logger, async () => {
    const loaded = await load(extensionUri);
    if (!loaded) return;
    const { root, project } = loaded;
    const tickets = parseTickets(await readProjectText(root, 'TODO.md', 1024 * 1024) ?? '');
    if (!tickets.length) { void vscode.window.showWarningMessage('AL Agentura: Keine Tickets (## Überschriften) in TODO.md.'); return; }
    const chosenTickets = await vscode.window.showQuickPick(tickets.map(ticket => ({ label: ticket.id, description: ticket.title, ticket })),
      { title: 'Kontextpaket: ein oder mehrere Tickets wählen', canPickMany: true, ignoreFocusOut: true,
        placeHolder: 'Alle auf einmal: Kontrollkästchen oben links. Nur die gewählten Tickets kommen ins Paket.' });
    if (!chosenTickets?.length) return;
    const ticket: Ticket = combineTickets(chosenTickets.map(item => item.ticket));
    const ids = ticket.ids ?? [ticket.id];
    const chosen = { ticket };
    const available = project.spec?.modules.map(module => ({ label: module.name, key: module.id }))
      ?? project.index.modules.map(module => ({ label: module.name, key: module.name }));
    const picked = available.length ? await vscode.window.showQuickPick(
      available.map(item => ({ ...item, picked: chosen.ticket.modules.some(value => value === item.key || value === item.label) })),
      { title: 'Kontextpaket: betroffene Module', canPickMany: true, ignoreFocusOut: true }) : [];
    if (!picked) return;
    const modules = picked.map(item => item.key);
    const documents = await readDocuments(root, project);
    const budget = vscode.workspace.getConfiguration('alAgentura', root).get<number>('context.budgetCharacters');
    const value = buildContextPackage({ ticket: chosen.ticket, modules, documents, index: project.index, ...(budget ? { budget } : {}), ...(project.spec ? { spec: project.spec } : {}) });
    const packages = state.get<Packages>(STATE) ?? {};
    await state.update(STATE, { ...packages, [`${root.toString()}#${setKey(ids)}`]: { ticket: ticketLabel(ids), ticketIds: ids, modules, fingerprint: fingerprintFor(project, documents, chosen.ticket.body, modules) } });
    showReport('context', `Kontext ${ticket.id}`, [
      { heading: 'Umfang', items: describeContext(value) },
      { heading: 'Enthalten', items: value.included },
      ...(value.omitted.length ? [{ heading: 'Ausgelassen', items: value.omitted.map(item => `${item.path}: ${item.reason}`) }] : []),
      ...(value.missing.length ? [{ heading: 'Fehlend', items: value.missing }] : []),
      ...(value.warnings.length ? [{ heading: 'Warnungen', items: value.warnings }] : []),
      { heading: 'Paket', text: value.text }
    ]);
    const action = await vscode.window.showQuickPick([{ label: 'Kontextpaket kopieren', id: 'package' }, { label: 'Kurzen Agent-Prompt kopieren', id: 'prompt' }],
      { title: 'Kontext übergeben', placeHolder: 'Escape: nur ansehen' });
    if (action) await vscode.env.clipboard.writeText(action.id === 'package' ? value.text : handoffPrompt(ids));
  }, 'Kontextpaket'));
}

/** Nothing is written without picking the files and confirming the dialog. */
export async function offerUpdates(root: vscode.Uri, possible: readonly DocumentUpdate[], logger: Logger): Promise<void> {
  const names = { replace: 'aktualisieren', create: 'neu anlegen', append: 'Abschnitt anhängen' } as Record<string, string>;
  const picked = await vscode.window.showQuickPick(possible.map(update => ({ label: update.path, description: names[update.action],
    picked: update.action !== 'create', update })), { title: 'Dokumentation aktualisieren', canPickMany: true, ignoreFocusOut: true,
    placeHolder: 'Auswahl übernehmen; Escape ändert nichts' });
  if (!picked?.length) return;
  const confirmed = await vscode.window.showWarningMessage(`AL Agentura: ${picked.length} Datei(en) jetzt ändern?`, { modal: true,
    detail: picked.map(item => `${item.description}: ${item.label}`).join('\n') }, 'Ändern');
  if (confirmed !== 'Ändern') return;
  const result = await applyDocumentUpdates(root, picked.map(item => item.update), new Date().toISOString());
  logger.info(`Dokumentation: ${result.written.length} geändert, ${result.skipped.length} übersprungen.`);
  void vscode.window.showInformationMessage(`AL Agentura: ${result.written.length} Datei(en) geändert${result.written.length ? `, protokolliert in ${UPDATE_LOG}` : ''}.` +
    (result.skipped.length ? ` Übersprungen: ${result.skipped.map(item => `${item.path} (${item.reason})`).join(', ')}` : ''));
}

export function registerDriftCommand(extensionUri: vscode.Uri, state: vscode.Memento, logger: Logger): vscode.Disposable {
  return vscode.commands.registerCommand(DRIFT_COMMAND, () => runCommand(logger, async () => {
    const loaded = await load(extensionUri);
    if (!loaded) return;
    const { root, bundle, project } = loaded;
    const documents = await readDocuments(root, project);
    const tickets = parseTickets(await readProjectText(root, 'TODO.md', 1024 * 1024) ?? '');
    const outdated = Object.entries(state.get<Packages>(STATE) ?? {}).filter(([key]) => key.startsWith(`${root.toString()}#`)).map(([, value]) => {
      const found = (value.ticketIds ?? [value.ticket]).map(id => tickets.find(item => item.id === id));
      const body = found.length === 1 ? found[0]?.body : combineTickets(found.filter((item): item is Ticket => item !== undefined)).body;
      return found.some(item => !item) || fingerprintFor(project, documents, body ?? '', value.modules) !== value.fingerprint
        ? `${value.ticket}: veraltet – neu erzeugen` : `${value.ticket}: aktuell`;
    });
    const updates = await documentUpdates(root, bundle);
    const unlisted = project.spec ? project.index.modules.filter(module => !project.spec!.modules.some(known => known.name === module.name)).map(module => module.name) : [];
    const labels = { replace: 'veraltet – aktualisierbar', create: 'fehlt', append: 'Verweis auf AL-Regeln fehlt', conflict: 'manuell bearbeitet (Konflikt)', keep: 'bleibt' };
    showReport('drift', 'AL Agentura: Kontextstand', [
      { heading: 'Dokumentation', ...(updates ? { columns: ['Datei', 'Stand', 'Grund'], rows: updates.map(item => [item.path, item.action === 'keep' ? item.state === 'unmanaged' ? 'eigene Datei (geschützt)' : 'aktuell' : labels[item.action], item.reason]) }
        : { items: ['Keine lesbare al-agentura.json und keine AGENTS.md: kein Soll-Vergleich.'] }) },
      { heading: 'Kontextpakete', items: outdated.length ? outdated : ['Noch keine Pakete erzeugt.'] },
      ...(unlisted.length ? [{ heading: 'Module im Code, aber nicht in al-agentura.json', items: unlisted }] : []),
      ...(project.index.issues.length ? [{ heading: 'Hinweise aus der Analyse', items: project.index.issues.map(issue => `${issue.path || '.'}: ${issue.message}`) }] : [])
    ]);
    const conflicts = (updates ?? []).filter(item => item.action === 'conflict');
    const possible = (updates ?? []).filter(item => ['replace', 'create', 'append'].includes(item.action));
    if (possible.length) await offerUpdates(root, possible, logger);
    if (conflicts.length) await compareSuggestions(root, conflicts.map(item => ({ path: item.path, content: item.after! })));
  }, 'Kontextprüfung'));
}
