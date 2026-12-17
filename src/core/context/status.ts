/** What the agent is asked to do follows from the ticket's status. Pure. */
import { Status, statusOf } from '../tickets/model';
import { META } from '../tickets/parser';

export function ticketStatus(body: string): Status | undefined {
  for (const line of body.split(/\r?\n/)) {
    const text = META.status.exec(line)?.[2]?.trim();
    if (text) return statusOf(text);
  }
  return undefined;
}

export const isFinished = (status: Status | undefined) => status === 'in-review' || status === 'done';

const TASK: Readonly<Record<Status, string>> = {
  'open': 'Prüfe zuerst den Bestand und setze die Anforderungen um.',
  'in-progress': 'Prüfe zuerst den Bestand und setze die offenen Anforderungen fort; Erledigtes nicht neu bauen.',
  'blocked': 'Blockiert: zuerst die Blockade prüfen. Nur fortfahren, wenn sie nachweislich aufgelöst ist, sonst den Befund dokumentieren.',
  'in-review': 'Zur Prüfung: Umsetzung und vorhandene Nachweise gezielt prüfen, nicht erneut implementieren; Abweichungen benennen.',
  'done': 'Erledigt: ohne ausdrücklichen Auftrag nichts erneut implementieren oder ändern.'
};

export function mission(tickets: readonly { readonly id: string; readonly status?: Status }[], harness: boolean): string {
  const statuses = tickets.map(ticket => ticket.status ?? 'open');
  const many = tickets.length > 1;
  const scope = many ? `Bearbeite ausschließlich diese ${tickets.length} Tickets, in dieser Reihenfolge und selbstständig ohne Zwischenabnahmen: ${tickets.map(ticket => ticket.id).join(', ')}.`
    : `Bearbeite ausschließlich Ticket ${tickets[0].id}.`;
  const tasks = [...new Set(statuses)].map(status => (new Set(statuses).size > 1
    ? `${tickets.filter((_, index) => statuses[index] === status).map(ticket => ticket.id).join(', ')}: ${TASK[status]}` : TASK[status]));
  const work = statuses.some(status => !isFinished(status));
  const closing = work ? [`${harness ? 'Führe die Pflichtgates aus, dokumentiere' : 'Dokumentiere'} die Nachweise${many ? ' je Ticket' : ''} und halte bei Scope-Konflikten an.`] : [];
  return [scope, ...tasks, ...closing].join(' ');
}
