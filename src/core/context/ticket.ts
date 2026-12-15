export interface Ticket {
  readonly id: string; readonly title: string; readonly body: string; readonly modules: readonly string[];
  /** Set when several tickets were chosen together; `id` is then a short label. */
  readonly ids?: readonly string[];
}

/** A short label for a chosen set: one id, or the first and last of several. */
export function ticketLabel(ids: readonly string[]): string {
  return ids.length <= 1 ? (ids[0] ?? '') : `${ids.length} Tickets (${ids[0]} … ${ids[ids.length - 1]})`;
}

/** Several explicitly chosen tickets become one package, in the order of the file. */
export function combineTickets(tickets: readonly Ticket[]): Ticket {
  if (tickets.length === 1) return tickets[0];
  const ids = tickets.map(ticket => ticket.id);
  return { id: ticketLabel(ids), ids, title: `${tickets.length} Tickets`,
    body: tickets.map(ticket => `### ${ticket.id}: ${ticket.title}\n\n${ticket.body}`).join('\n\n'),
    modules: [...new Set(tickets.flatMap(ticket => ticket.modules))] };
}

/** Each level-2 heading is one ticket. Only an explicitly chosen one is ever packaged. */
export function parseTickets(markdown: string): readonly Ticket[] {
  const sections = markdown.replace(/\r\n/g, '\n').split(/^## /m).slice(1);
  return sections.map((section, index) => {
    const [heading = '', ...rest] = section.split('\n');
    const match = /^([A-Za-z][A-Za-z0-9]*-\d+)\s*(?:[—–:-]\s*)?(.*)$/.exec(heading.trim());
    const body = rest.join('\n').trim();
    const modules = [...body.matchAll(/^Modul(?:e)?:\s*(.+)$/gim)].flatMap(item => item[1].split(',').map(value => value.trim()).filter(value => value && value !== '–'));
    return { id: match?.[1] ?? `#${index + 1}`, title: (match?.[2] ?? heading).trim(), body, modules };
  });
}
