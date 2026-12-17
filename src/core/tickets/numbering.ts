export interface TicketNumber { readonly prefix: string; readonly number: number; readonly digits: string }
const ID = /^([A-Za-z][A-Za-z0-9]*)-(\d{1,12})$/;
export const PREFIX = /^[A-Za-z][A-Za-z0-9]{0,19}$/;

export function splitId(id: string): TicketNumber | undefined {
  const match = ID.exec(id);
  return match ? { prefix: match[1], number: Number(match[2]), digits: match[2] } : undefined;
}
/** AL-21, al-021 and AL-021 name the same ticket. */
export const idKey = (id: string): string => { const parts = splitId(id); return parts ? `${parts.prefix.toUpperCase()}-${parts.number}` : id.toUpperCase(); };

/** Explicit setting, then the project affix, then the series the file already uses, then "AL". */
export function resolvePrefix(setting: string | undefined, affix: string | undefined, ids: readonly string[]): string {
  if (setting && PREFIX.test(setting)) return setting;
  if (affix && PREFIX.test(affix)) return affix;
  return [...ids].reverse().map(splitId).find(Boolean)?.prefix ?? 'AL';
}

/** Highest number of this prefix plus one; gaps are not refilled. The width of the last number with leading zeros is kept. */
export function nextId(prefix: string, ids: readonly string[]): string {
  const own = ids.map(splitId).filter((item): item is TicketNumber => item !== undefined && item.prefix.toUpperCase() === prefix.toUpperCase());
  const highest = own.reduce<TicketNumber | undefined>((best, item) => (!best || item.number >= best.number ? item : best), undefined);
  const width = !highest ? 3 : highest.digits.startsWith('0') ? highest.digits.length : own.some(item => item.digits.startsWith('0')) ? highest.digits.length : 1;
  return `${highest?.prefix ?? prefix}-${String((highest?.number ?? 0) + 1).padStart(width, '0')}`;
}

/** A number from another system is taken as it is; only a bare number gets the project prefix. */
export function externalTicketId(input: string, prefix: string): { readonly id: string; readonly externalId: string } | undefined {
  const value = input.trim().replace(/^(?:AB)?#/i, '');
  if (/^\d{1,12}$/.test(value)) return { id: `${prefix}-${value}`, externalId: value };
  return ID.test(value) ? { id: value, externalId: value } : undefined;
}

export function duplicateIds(tickets: readonly { readonly id: string; readonly line: number }[]): { readonly id: string; readonly lines: readonly number[] }[] {
  const seen = new Map<string, { id: string; lines: number[] }>();
  for (const ticket of tickets) {
    const entry = seen.get(idKey(ticket.id));
    if (entry) entry.lines.push(ticket.line);
    else seen.set(idKey(ticket.id), { id: ticket.id, lines: [ticket.line] });
  }
  return [...seen.values()].filter(entry => entry.lines.length > 1);
}
