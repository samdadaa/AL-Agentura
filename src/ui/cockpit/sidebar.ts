import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { AL_EXTENSION_ID } from '../../core/completion';
import { SPEC_FILE } from '../../core/architecture/spec';
import { HOME_COMMANDS, HomeStatus, homePage } from '../../core/ui/home';
import { Page } from '../../core/ui/model';
import { parseClientMessage } from '../../core/ui/protocol';
import { Logger } from '../../logging/logger';
import { readProjectText } from '../../workspace/readText';
import { loadShell, webviewOptions } from './panel';
import { L } from '../../core/locale';

export const HOME_VIEW = 'alAgentura.home';

/** Looks only at the first folder and, for the app, one level below; nothing is indexed or prompted. */
export async function homeStatus(): Promise<HomeStatus> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const base = { trusted: vscode.workspace.isTrusted, alInstalled: Boolean(vscode.extensions.getExtension(AL_EXTENSION_ID)) };
  if (!folders.length) return { ...base, folder: false, structure: false };
  const root = folders[0].uri;
  let appName: string | undefined;
  for (const candidate of [root, ...(await subfolders(root))]) {
    const text = await readProjectText(candidate, 'app.json', 1024 * 1024);
    if (text === undefined) continue;
    try { const name = (JSON.parse(text.replace(/^﻿/, '')) as { name?: unknown }).name; appName = typeof name === 'string' && name ? name : 'app.json'; } catch { appName = 'app.json'; }
    break;
  }
  const structure = await readProjectText(root, SPEC_FILE) !== undefined || await readProjectText(vscode.Uri.joinPath(root, '..'), SPEC_FILE) !== undefined;
  return { ...base, folder: true, structure, ...(appName ? { project: appName } : {}) };
}

async function subfolders(root: vscode.Uri): Promise<vscode.Uri[]> {
  try {
    const entries = await vscode.workspace.fs.readDirectory(root);
    return entries.filter(([name, type]) => type === vscode.FileType.Directory && !name.startsWith('.') && name !== 'node_modules').slice(0, 20).map(([name]) => vscode.Uri.joinPath(root, name));
  } catch { return []; }
}

/** The sidebar "Übersicht": status and one card per task. Cards only start the existing commands. */
export class HomeView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private page: Page | undefined;
  private readonly session = randomBytes(16).toString('hex');
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly subscriptions: vscode.Disposable[] = [];

  constructor(private readonly extensionUri: vscode.Uri, private readonly logger: Logger) {
    const watcher = vscode.workspace.createFileSystemWatcher('**/{app.json,al-agentura.json}');
    this.subscriptions.push(watcher, watcher.onDidCreate(() => this.schedule()), watcher.onDidChange(() => this.schedule()), watcher.onDidDelete(() => this.schedule()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.schedule()), vscode.workspace.onDidGrantWorkspaceTrust(() => this.schedule()),
      vscode.extensions.onDidChange(() => this.schedule()));
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = webviewOptions(this.extensionUri);
    loadShell(view.webview, this.extensionUri, this.session, 'AL Agentura');
    view.webview.onDidReceiveMessage((raw: unknown) => this.receive(raw));
    view.onDidDispose(() => { this.view = undefined; });
    view.onDidChangeVisibility(() => { if (view.visible) void this.refresh(); });
  }

  private receive(raw: unknown): void {
    const message = raw as { type?: unknown; session?: unknown } | null;
    if (message?.type === 'ready' && message.session === this.session) { void this.refresh(); return; }
    if (!this.page) return;
    const event = parseClientMessage(raw, this.page, this.session);
    const command = event?.type === 'action' ? HOME_COMMANDS[event.id] : undefined;
    if (command) void Promise.resolve(vscode.commands.executeCommand(command)).then(undefined, () => this.logger.error(L('Befehl aus der Übersicht fehlgeschlagen.', 'A command from the overview failed.')));
  }

  /** Debounced: file events arrive in bursts. */
  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.refresh(); }, 400);
  }

  async refresh(): Promise<void> {
    if (!this.view) return;
    try { this.page = homePage(await homeStatus()); await this.view.webview.postMessage({ type: 'page', page: this.page }); }
    catch { this.logger.error(L('Übersicht konnte nicht aktualisiert werden.', 'The overview could not be updated.')); }
  }

  get current(): Page | undefined { return this.page; }
  dispose(): void { if (this.timer) clearTimeout(this.timer); this.subscriptions.forEach(item => item.dispose()); }
}
