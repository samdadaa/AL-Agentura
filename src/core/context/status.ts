/** What the agent is asked to do follows from the ticket's status. Pure. */
import { Status, statusOf } from '../tickets/model';
import { META } from '../tickets/parser';
import { L } from '../locale';

export function ticketStatus(body: string): Status | undefined {
  for (const line of body.split(/\r?\n/)) {
    const text = META.status.exec(line)?.[2]?.trim();
    if (text) return statusOf(text);
  }
  return undefined;
}

export const isFinished = (status: Status | undefined) => status === 'in-review' || status === 'done';

const TASK: Readonly<Record<Status, string>> = {
  'open': L('Prüfe zuerst den Bestand und setze die Anforderungen um.', 'First check what exists and implement the requirements.'),
  'in-progress': L('Prüfe zuerst den Bestand und setze die offenen Anforderungen fort; Erledigtes nicht neu bauen.', 'First check what exists and continue the open requirements; do not rebuild what is done.'),
  'blocked': L('Blockiert: zuerst die Blockade prüfen. Nur fortfahren, wenn sie nachweislich aufgelöst ist, sonst den Befund dokumentieren.', 'Blocked: check the blocker first. Continue only if it is demonstrably resolved, otherwise document the finding.'),
  'in-review': L('Zur Prüfung: Umsetzung und vorhandene Nachweise gezielt prüfen, nicht erneut implementieren; Abweichungen benennen.', 'In review: check the implementation and existing evidence specifically, do not implement again; name deviations.'),
  'done': L('Erledigt: ohne ausdrücklichen Auftrag nichts erneut implementieren oder ändern.', 'Done: without an explicit request implement or change nothing again.')
};

export function mission(tickets: readonly { readonly id: string; readonly status?: Status }[], harness: boolean): string {
  const statuses = tickets.map(ticket => ticket.status ?? 'open');
  const many = tickets.length > 1;
  const scope = many ? L(`Bearbeite ausschließlich diese ${tickets.length} Tickets, in dieser Reihenfolge und selbstständig ohne Zwischenabnahmen: ${tickets.map(ticket => ticket.id).join(', ')}.`, `Work exclusively on these ${tickets.length} tickets, in this order and on your own without interim acceptance: ${tickets.map(ticket => ticket.id).join(', ')}.`)
    : L(`Bearbeite ausschließlich Ticket ${tickets[0].id}.`, `Work exclusively on ticket ${tickets[0].id}.`);
  const tasks = [...new Set(statuses)].map(status => (new Set(statuses).size > 1
    ? `${tickets.filter((_, index) => statuses[index] === status).map(ticket => ticket.id).join(', ')}: ${TASK[status]}` : TASK[status]));
  const work = statuses.some(status => !isFinished(status));
  const closing = work ? [L(`${harness ? 'Führe die Pflichtgates aus, dokumentiere' : 'Dokumentiere'} die Nachweise${many ? ' je Ticket' : ''} und halte bei Scope-Konflikten an.`, `${harness ? 'Run the required gates, document' : 'Document'} the evidence${many ? ' per ticket' : ''} and stop on scope conflicts.`)] : [];
  return [scope, ...tasks, ...closing].join(' ');
}
