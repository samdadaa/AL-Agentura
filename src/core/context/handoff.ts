import { mission, ticketStatus } from './status';
import { L } from '../locale';
export interface Adapter { readonly id: 'claude' | 'copilot'; readonly label: string; readonly path: string; readonly content: string; readonly note: string; }

/** Thin pointers to the shared AGENTS.md; no duplicated rule sets. */
export const ADAPTERS: readonly Adapter[] = [
  { id: 'claude', label: 'Claude Code (CLAUDE.md)', path: 'CLAUDE.md', content: '@AGENTS.md\n',
    get note() { return L('Nutzt die Import-Schreibweise von CLAUDE.md; mit Ihrer Version nicht geprüft.', 'Uses the import syntax of CLAUDE.md; not verified with your version.'); } },
  { id: 'copilot', label: 'GitHub Copilot (.github/copilot-instructions.md)', path: '.github/copilot-instructions.md',
    get content() { return L('Lies und befolge `AGENTS.md` im Repository-Stamm. Bearbeite nur das ausdrücklich ausgewählte Ticket.\n', 'Read and follow `AGENTS.md` in the repository root. Work only on the explicitly selected ticket.\n'); },
    get note() { return L('Dateikonvention von Copilot; Wirkung in Ihrer Umgebung nicht geprüft.', 'File convention of Copilot; effect in your environment not verified.'); } }
];
// Codex reads AGENTS.md directly, so it needs no additional file.

export function handoffPrompt(ticketIds: string | readonly string[], file = 'TODO.md', body = ''): string {
  const ids = typeof ticketIds === 'string' ? [ticketIds] : ticketIds;
  const blocks = ids.length > 1 ? body.split(/^(?=### [A-Za-z][A-Za-z0-9]*-\d+: )/m).filter(Boolean) : [body];
  const tickets = ids.map((id, index) => { const status = ticketStatus(blocks[index] ?? ''); return { id, ...(status ? { status } : {}) }; });
  // Only a status that changes the job replaces the ordinary wording.
  if (tickets.some(ticket => ticket.status && ticket.status !== 'open'))
    return L(`Lies AGENTS.md. Tickets stehen in ${file}. ${mission(tickets, true)} Ändere nur, was das Ticket verlangt.`, `Read AGENTS.md. The tickets are in ${file}. ${mission(tickets, true)} Change only what the ticket asks for.`);
  if (ids.length > 1) {
    const list = ids.length <= 8 ? ids.join(', ') : L(`${ids[0]} bis ${ids[ids.length - 1]}, ${ids.length} Stück`, `${ids[0]} to ${ids[ids.length - 1]}, ${ids.length} tickets`);
    return L(`Lies AGENTS.md und bearbeite ausschließlich diese Tickets aus ${file}, in der Reihenfolge der Datei und selbstständig ohne Zwischenabnahmen: ${list}. `, `Read AGENTS.md and work exclusively on these tickets from ${file}, in the order of the file and on your own without interim acceptance: ${list}. `) +
      L('Prüfe je Ticket zuerst den Bestand, ändere nur, was das Ticket verlangt, führe die passenden Gates aus, dokumentiere die Nachweise im jeweiligen Ticket und halte bei Scope-Konflikten an und frage nach.', 'For each ticket first check what exists, change only what the ticket asks for, run the matching gates, document the evidence in the ticket, and on scope conflicts stop and ask.');
  }
  return L(`Lies AGENTS.md und bearbeite ausschließlich Ticket ${ids[0]} aus ${file}. Prüfe zuerst den Bestand, ändere nur, was das Ticket verlangt, `, `Read AGENTS.md and work exclusively on ticket ${ids[0]} from ${file}. First check what exists, change only what the ticket asks for, `) +
    L('führe die passenden Gates aus, dokumentiere die Nachweise im Ticket und halte bei Scope-Konflikten an und frage nach.', 'run the matching gates, document the evidence in the ticket, and on scope conflicts stop and ask.');
}
