import { mission, ticketStatus } from './status';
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

export function handoffPrompt(ticketIds: string | readonly string[], file = 'TODO.md', body = ''): string {
  const ids = typeof ticketIds === 'string' ? [ticketIds] : ticketIds;
  const blocks = ids.length > 1 ? body.split(/^(?=### [A-Za-z][A-Za-z0-9]*-\d+: )/m).filter(Boolean) : [body];
  const tickets = ids.map((id, index) => { const status = ticketStatus(blocks[index] ?? ''); return { id, ...(status ? { status } : {}) }; });
  // Only a status that changes the job replaces the ordinary wording.
  if (tickets.some(ticket => ticket.status && ticket.status !== 'open'))
    return `Lies AGENTS.md. Tickets stehen in ${file}. ${mission(tickets, true)} Ändere nur, was das Ticket verlangt.`;
  if (ids.length > 1) {
    const list = ids.length <= 8 ? ids.join(', ') : `${ids[0]} bis ${ids[ids.length - 1]}, ${ids.length} Stück`;
    return `Lies AGENTS.md und bearbeite ausschließlich diese Tickets aus ${file}, in der Reihenfolge der Datei und selbstständig ohne Zwischenabnahmen: ${list}. ` +
      'Prüfe je Ticket zuerst den Bestand, ändere nur, was das Ticket verlangt, führe die passenden Gates aus, dokumentiere die Nachweise im jeweiligen Ticket und halte bei Scope-Konflikten an und frage nach.';
  }
  return `Lies AGENTS.md und bearbeite ausschließlich Ticket ${ids[0]} aus ${file}. Prüfe zuerst den Bestand, ändere nur, was das Ticket verlangt, ` +
    'führe die passenden Gates aus, dokumentiere die Nachweise im Ticket und halte bei Scope-Konflikten an und frage nach.';
}
