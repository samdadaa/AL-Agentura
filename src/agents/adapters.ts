import * as vscode from 'vscode';
import { codexComment } from '../core/agents/dispatch';
import { AgentId, AgentInfo, AGENT_EXTENSIONS, detectAgents, DispatchError, DispatchResult } from '../core/agents/model';
import { L } from '../core/locale';

export interface DispatchRequest {
  readonly prompt: string;
  readonly root: vscode.Uri;
  /** Ticket file and zero-based line of the first ticket; Codex names both in its thread. */
  readonly file: vscode.Uri;
  readonly line: number;
}

const START_TIMEOUT = 4000;

/** Each sender uses only the agent's own interface and never touches an existing session. */
const SENDERS: Record<AgentId, (request: DispatchRequest) => Promise<DispatchResult>> = {
  async codex(request) {
    if (request.root.scheme !== 'file') throw new DispatchError(L('Codex benötigt einen Ordner im Dateisystem.', 'Codex needs a folder in the file system.'));
    await vscode.commands.executeCommand('chatgpt.implementTodo',
      { fileName: request.file.fsPath, cwd: request.root.fsPath, line: request.line + 1, comment: codexComment(request.prompt) });
    return { state: 'sent', message: L('An einen neuen Codex-Thread übergeben. Codex meldet keinen Start zurück; bitte den Verlauf in Codex verfolgen.', 'Handed to a new Codex thread. Codex does not report a start back; please follow the history in Codex.') };
  },
  async copilot(request) {
    if (!(await vscode.lm.selectChatModels({ vendor: 'copilot' })).length)
      throw new DispatchError(L('GitHub Copilot ist nicht angemeldet oder bietet kein Modell an.', 'GitHub Copilot is not signed in or offers no model.'));
    await vscode.commands.executeCommand('workbench.action.chat.newChat');
    // Resolves with the result of the response, or with nothing when no request was made.
    const response = vscode.commands.executeCommand('workbench.action.chat.open', { query: request.prompt, mode: 'agent', blockOnResponse: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const outcome = await Promise.race([response.then(value => (value === undefined ? 'none' : 'answered')),
      new Promise<string>(resolve => { timer = setTimeout(() => resolve('running'), START_TIMEOUT); })]);
    if (timer) clearTimeout(timer);
    if (outcome === 'none') throw new DispatchError(L('VS Code hat den Prompt nicht abgesendet. Bitte den Chat prüfen.', 'VS Code did not send the prompt. Please check the chat.'));
    return { state: 'started', message: L('In einem neuen Copilot-Chat abgesendet.', 'Sent in a new Copilot chat.') };
  },
  async claude(request) {
    // Without a session id Claude Code opens a new tab; the text is placed in its input.
    await vscode.commands.executeCommand('claude-vscode.primaryEditor.open', undefined, request.prompt);
    return { state: 'prepared', message: L('Neuer Claude-Code-Tab mit vorausgefülltem Prompt. Bitte dort prüfen und mit Enter absenden.', 'New Claude Code tab with a pre-filled prompt. Please review it there and send it with Enter.') };
  }
};

/** Detection runs on first use, is cheap and cached until extensions or the relevant setting change. */
export class Agents implements vscode.Disposable {
  private cache: Promise<readonly AgentInfo[]> | undefined;
  private listeners: vscode.Disposable[] = [];
  private readonly subscribers = new Set<() => void>();

  onDidChange(subscriber: () => void): vscode.Disposable {
    this.subscribers.add(subscriber);
    return { dispose: () => { this.subscribers.delete(subscriber); } };
  }

  private watch(): void {
    if (this.listeners.length) return;
    const reset = () => { this.cache = undefined; this.subscribers.forEach(subscriber => subscriber()); };
    this.listeners = [vscode.extensions.onDidChange(reset),
      vscode.workspace.onDidChangeConfiguration(event => { if (event.affectsConfiguration('chat.disableAIFeatures')) reset(); })];
  }

  list(): Promise<readonly AgentInfo[]> {
    this.watch();
    this.cache ??= Promise.resolve(vscode.commands.getCommands(true)).then(commands => detectAgents({
      commands: new Set(commands), vscodeVersion: vscode.version,
      extensions: new Map(AGENT_EXTENSIONS.flatMap(id => {
        const found = vscode.extensions.getExtension(id);
        return found ? [[id, String((found.packageJSON as { version?: unknown }).version ?? '?')] as const] : [];
      })),
      chatDisabled: vscode.workspace.getConfiguration('chat').get<boolean>('disableAIFeatures') === true
    }));
    return this.cache;
  }

  async send(id: AgentId, request: DispatchRequest): Promise<DispatchResult> {
    if (!vscode.workspace.isTrusted) throw new DispatchError(L('Im eingeschränkten Modus wird nichts an Agenten übergeben.', 'Restricted Mode: nothing is handed to agents.'));
    const agent = (await this.list()).find(item => item.id === id);
    if (!agent) throw new DispatchError(L('Dieser Agent ist nicht mehr installiert.', 'This agent is no longer installed.'));
    if (agent.problem) throw new DispatchError(agent.problem);
    try { return await SENDERS[id](request); }
    catch (error: unknown) {
      if (error instanceof DispatchError) throw error;
      this.cache = undefined;
      // The text of a foreign error may repeat the prompt; only the agent is named.
      throw new DispatchError(L(`${agent.label} (Version ${agent.version}) hat die Übergabe nicht angenommen.`, `${agent.label} (version ${agent.version}) did not accept the hand-over.`));
    }
  }

  dispose(): void { this.listeners.forEach(item => item.dispose()); this.listeners = []; this.subscribers.clear(); }
}
