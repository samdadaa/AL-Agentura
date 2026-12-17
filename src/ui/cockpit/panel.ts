import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { ClientEvent, Page } from '../../core/ui/model';
import { parseClientMessage } from '../../core/ui/protocol';
import { renderShell } from '../../core/ui/shell';
import { Logger } from '../../logging/logger';
import { L } from '../../core/locale';

export const COCKPIT_VIEW_TYPE = 'alAgentura.cockpit';

/** What a running flow may ask of the interface that shows it. */
export interface FlowContext {
  /** Show the flow's current page again (after a change or during long work). */
  refresh(): void;
  /** Close the panel. */
  close(): void;
}
/**
 * A flow owns its state and turns the existing domain logic into pages. The host only renders pages and
 * hands over events that were validated against the page on screen.
 */
export interface Flow {
  render(): Page;
  onEvent(event: ClientEvent): void | Promise<void>;
  /** True while the flow writes or runs something; it is then not replaced by another flow. */
  busy?(): boolean;
  /** Called once when the flow is replaced or the panel is closed. */
  dispose?(): void;
}

const token = () => randomBytes(16).toString('hex');

/** Resolves the shell for a webview the host owns, then posts pages to it. Used by the panel and the sidebar. */
export function loadShell(webview: vscode.Webview, extensionUri: vscode.Uri, session: string, title: string): void {
  const dir = vscode.Uri.joinPath(extensionUri, 'resources', 'webview');
  webview.html = renderShell({ cspSource: webview.cspSource, scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(dir, 'cockpit.js')).toString(),
    styleUri: webview.asWebviewUri(vscode.Uri.joinPath(dir, 'cockpit.css')).toString(), nonce: token(), session, title });
}
export const webviewOptions = (extensionUri: vscode.Uri): vscode.WebviewOptions =>
  ({ enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'resources', 'webview')] });

/**
 * One workspace panel in the editor area. A new flow replaces the previous one; nothing is written to disk
 * and no temporary file or untitled document exists.
 */
export class Cockpit implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private flow: Flow | undefined;
  private page: Page | undefined;
  private session = '';
  private queue: Promise<void> = Promise.resolve();
  private readonly listeners: vscode.Disposable[] = [];

  constructor(private readonly extensionUri: vscode.Uri, private readonly logger: Logger) {}

  /**
   * Opens the flow, replacing the previous one. Returns it so a command can wait for its outcome,
   * or undefined when the previous flow is still writing or running something.
   */
  open<T extends Flow>(create: (context: FlowContext) => T): T | undefined {
    if (this.flow?.busy?.()) {
      void vscode.window.showInformationMessage(L('AL Agentura: Eine Aktion läuft noch. Bitte warten, bis sie beendet ist.', 'AL Agentura: an action is still running. Please wait until it has finished.'));
      return undefined;
    }
    this.flow?.dispose?.();
    const context: FlowContext = { refresh: () => this.render(), close: () => this.panel?.dispose() };
    const flow = create(context);
    this.flow = flow;
    this.ensurePanel();
    this.render();
    this.panel?.reveal(undefined, false);
    return flow;
  }

  private ensurePanel(): void {
    if (this.panel) return;
    this.session = token();
    const panel = vscode.window.createWebviewPanel(COCKPIT_VIEW_TYPE, 'AL Agentura', { viewColumn: vscode.ViewColumn.Active, preserveFocus: false },
      { ...webviewOptions(this.extensionUri), retainContextWhenHidden: true });
    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'resources', 'icons', 'agentura-color.svg');
    this.panel = panel;
    loadShell(panel.webview, this.extensionUri, this.session, 'AL Agentura');
    this.listeners.push(panel.webview.onDidReceiveMessage((raw: unknown) => this.receive(raw)));
    panel.onDidDispose(() => {
      this.listeners.splice(0).forEach(item => item.dispose());
      const flow = this.flow;
      this.panel = undefined; this.flow = undefined; this.page = undefined;
      flow?.dispose?.();
    });
  }

  private receive(raw: unknown): void {
    const message = raw as { type?: unknown; session?: unknown } | null;
    if (message?.type === 'ready' && message.session === this.session) { this.post(); return; }
    const flow = this.flow, page = this.page;
    if (!flow || !page) return;
    const event = parseClientMessage(raw, page, this.session);
    if (!event) return;
    // Events run one after another; a slow action cannot be overtaken by a later click.
    this.queue = this.queue.then(async () => {
      if (this.flow !== flow) return;
      try { await flow.onEvent(event); }
      catch (error: unknown) {
        // The text of an exception may hold paths or secrets; it stays out of the interface and the log.
        if (!(error instanceof vscode.CancellationError)) {
          this.logger.error(L('Aktion in der AL-Agentura-Oberfläche fehlgeschlagen.', 'An action in the AL Agentura user interface failed.'));
          void vscode.window.showErrorMessage(L('AL Agentura: Die Aktion konnte nicht ausgeführt werden. Bitte erneut versuchen.', 'AL Agentura: the action could not be executed. Please try again.'));
        }
      }
      if (this.flow === flow) this.render();
    });
  }

  /** Shows a flow again after it finished loading; ignored when another flow replaced it. */
  refresh(flow: Flow): void { if (this.flow === flow) this.render(); }

  private render(): void {
    if (!this.flow || !this.panel) return;
    this.page = this.flow.render();
    this.panel.title = `AL Agentura: ${this.page.title}`;
    this.post();
  }
  private post(): void { if (this.panel && this.page) void this.panel.webview.postMessage({ type: 'page', page: this.page }); }

  /** The page on screen; used by tests and by flows that need to know whether anything is shown. */
  get current(): Page | undefined { return this.page; }
  get visible(): boolean { return this.panel !== undefined; }

  dispose(): void { this.panel?.dispose(); }
}
