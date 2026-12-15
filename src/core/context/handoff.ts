export interface Adapter { readonly id: 'claude' | 'copilot'; readonly label: string; readonly path: string; readonly content: string; readonly note: string; }

/** Thin pointers to the shared AGENTS.md; no duplicated rule sets. */
export const ADAPTERS: readonly Adapter[] = [
  { id: 'claude', label: 'Claude Code (CLAUDE.md)', path: 'CLAUDE.md', content: '@AGENTS.md\n',
    note: 'Nutzt die Import-Schreibweise von CLAUDE.md; mit Ihrer Version nicht geprüft.' },
  { id: 'copilot', label: 'GitHub Copilot (.github/copilot-instructions.md)', path: '.github/copilot-instructions.md',
    content: 'Lies und befolge `AGENTS.md` im Repository-Stamm. Bearbeite nur das ausdrücklich ausgewählte Ticket.\n',
    note: 'Dateikonvention von Copilot; Wirkung in Ihrer Umgebung nicht geprüft.' }
];
// Codex reads AGENTS.md directly, so it needs no additional file.

export function handoffPrompt(ticketId: string): string {
  return `Lies AGENTS.md und bearbeite ausschließlich Ticket ${ticketId} aus TODO.md. Prüfe zuerst den Bestand, ändere nur, was das Ticket verlangt, ` +
    'führe die passenden Gates aus, dokumentiere die Nachweise im Ticket und halte bei Scope-Konflikten an und frage nach.';
}
