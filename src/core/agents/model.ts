import { L } from '../locale';
/** What an installed agent extension can do, derived only from what VS Code lists about it. Pure; nothing is activated. */
export type AgentId = 'codex' | 'copilot' | 'claude';
/** 'auto' starts a new session by itself; 'prefill' only fills the input and the user sends. */
export type AgentLevel = 'auto' | 'prefill';

export interface AgentInfo {
  readonly id: AgentId; readonly label: string; readonly level: AgentLevel;
  /** A complete run was observed with a real installation (see docs/modules/AgentDispatch.md). */
  readonly verified: boolean;
  readonly version: string;
  /** Set when the agent is installed but cannot be used right now. */
  readonly problem?: string;
}

export interface HostFacts {
  /** All registered commands. */
  readonly commands: ReadonlySet<string>;
  /** Installed (and enabled) extensions: lower-case id to version. */
  readonly extensions: ReadonlyMap<string, string>;
  readonly vscodeVersion: string;
  /** The user switched the chat features of VS Code off. */
  readonly chatDisabled: boolean;
}

interface Definition {
  readonly id: AgentId; readonly label: string; readonly extension: string; readonly level: AgentLevel;
  readonly verified: boolean; readonly commands: readonly string[];
  readonly problem?: (facts: HostFacts) => string | undefined;
}

const atLeast = (version: string, major: number, minor: number) => {
  const [a = 0, b = 0] = version.split('.').map(Number);
  return a > major || (a === major && b >= minor);
};

/** A further agent is one entry here and one sender in src/agents/adapters.ts. */
const DEFINITIONS: readonly Definition[] = [
  { id: 'codex', label: 'Codex', extension: 'openai.chatgpt', level: 'auto', verified: true, commands: ['chatgpt.implementTodo'] },
  { id: 'copilot', label: 'GitHub Copilot', extension: 'github.copilot-chat', level: 'auto', verified: true,
    commands: ['workbench.action.chat.newChat', 'workbench.action.chat.open'],
    problem: facts => facts.chatDisabled ? L('Die Chat-Funktionen sind in VS Code abgeschaltet.', 'The chat features are switched off in VS Code.')
      : atLeast(facts.vscodeVersion, 1, 102) ? undefined : L('Benötigt VS Code 1.102 oder neuer.', 'Requires VS Code 1.102 or newer.') },
  { id: 'claude', label: 'Claude Code', extension: 'anthropic.claude-code', level: 'prefill', verified: true, commands: ['claude-vscode.primaryEditor.open'] }
];

/** Installed agents in order of preference; a missing interface is named instead of hiding the agent. */
export function detectAgents(facts: HostFacts): readonly AgentInfo[] {
  return DEFINITIONS.flatMap(definition => {
    const version = facts.extensions.get(definition.extension);
    if (version === undefined) return [];
    const problem = definition.commands.every(command => facts.commands.has(command))
      ? definition.problem?.(facts)
      : L(`Version ${version} bietet die benötigte Schnittstelle nicht.`, `Version ${version} does not offer the required interface.`);
    return [{ id: definition.id, label: definition.label, level: definition.level, verified: definition.verified, version, ...(problem ? { problem } : {}) }];
  });
}

export const AGENT_EXTENSIONS: readonly string[] = DEFINITIONS.map(definition => definition.extension);

export const usableAgents = (agents: readonly AgentInfo[]) => agents.filter(agent => !agent.problem);

/**
 * The agent the button names. The last successfully used one is kept; otherwise the first that
 * starts by itself. An agent that only fills the input is never chosen over one that starts.
 */
export function defaultAgent(agents: readonly AgentInfo[], chosen?: string, last?: string): AgentInfo | undefined {
  const usable = usableAgents(agents);
  return usable.find(agent => agent.id === chosen) ?? usable.find(agent => agent.id === last) ?? usable.find(agent => agent.level === 'auto') ?? usable[0];
}

export const agentOption = (agent: AgentInfo) => L(`${agent.label}${agent.level === 'prefill' ? ' (nur vorausfüllen)' : agent.verified ? '' : ' (noch nicht erprobt)'}`, `${agent.label}${agent.level === 'prefill' ? ' (pre-fill only)' : agent.verified ? '' : ' (not yet proven)'}`);
export const sendLabel = (agent: AgentInfo) => agent.level === 'prefill' ? L(`In ${agent.label} vorbereiten`, `Prepare in ${agent.label}`) : `Send to Agent · ${agent.label}`;

export interface DispatchResult {
  /** 'sent': handed over, the agent does not confirm; 'started': VS Code accepted the request; 'prepared': the user still sends. */
  readonly state: 'started' | 'sent' | 'prepared';
  readonly message: string;
}
/** A message for the user; it holds no prompt content. */
export class DispatchError extends Error {}
