export interface Ticket { readonly id: string; readonly title: string; readonly body: string; readonly modules: readonly string[]; }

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
