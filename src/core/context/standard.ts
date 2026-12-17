/** What the symbols of the running AL language service say about a Base Application object. Pure. */
export interface StandardObject {
  readonly name: string;
  readonly kind: 'table' | 'page';
  readonly id: number;
}
export interface ConfirmedObject extends StandardObject {
  /** Signatures of publishers that connect this object with another one the ticket names. */
  readonly events: readonly string[];
}

/** Object numbers of the Base Application. A wrong one fails the header check and confirms nothing. */
const IDS: Readonly<Record<string, readonly [StandardObject['kind'], number]>> = {
  'Item': ['table', 27], 'Item Card': ['page', 30], 'Item Ledger Entry': ['table', 32], 'Sales Header': ['table', 36], 'Sales Line': ['table', 37],
  'Sales Order': ['page', 42], 'Purchase Header': ['table', 38], 'Purchase Line': ['table', 39], 'Customer': ['table', 18], 'Customer Card': ['page', 21],
  'Vendor': ['table', 23], 'Vendor Card': ['page', 26], 'G/L Account': ['table', 15], 'Gen. Journal Line': ['table', 81], 'Location': ['table', 14],
  'Bank Account': ['table', 270], 'Fixed Asset': ['table', 5600]
};
export const standardObject = (name: string): StandardObject | undefined => (IDS[name] ? { name, kind: IDS[name][0], id: IDS[name][1] } : undefined);

/** The first object header must be exactly the expected kind, number and name. */
export function headerMatches(source: string, object: StandardObject): boolean {
  const header = /^[ \t]*(table|page)[ \t]+(\d+)[ \t]+("[^"\r\n]+"|\w+)/im.exec(source);
  return !!header && header[1].toLowerCase() === object.kind && Number(header[2]) === object.id && header[3].replace(/"/g, '') === object.name;
}

export interface Publisher { readonly name: string; readonly signature: string }
export function publishers(source: string): readonly Publisher[] {
  const pattern = /\[(?:Integration|Business)Event[^\]]*\]\s*(?:\[[^\]]*\]\s*)*(?:(?:local|internal|protected)\s+)?procedure\s+(\w+)\s*\(([^)]*)\)/gi;
  return [...source.matchAll(pattern)].map(match => ({ name: match[1], signature: `${match[1]}(${match[2].replace(/\s+/g, ' ').trim()})` }));
}

/**
 * Only the obvious links: values of another named object being assigned, copied or transferred here.
 * Anything less specific is left for the agent to look up, so that hundreds of events are not listed.
 */
export function linkingEvents(found: readonly Publisher[], others: readonly string[], limit = 3): readonly string[] {
  const rank = (name: string) => Math.max(0, ...others.map(other => {
    const key = other.replace(/[^A-Za-z]/g, '');
    if (new RegExp(`^OnAfter(Assign${key}Values|CopyFrom${key})$`, 'i').test(name)) return 2;
    // A short suffix only (…UOM): longer names describe a special case, not the link itself.
    return new RegExp(`^OnAfter(Assign|Copy|Transfer(From)?)${key}[A-Za-z]{0,3}$`, 'i').test(name) ? 1 : 0;
  }));
  return found.map(item => ({ item, value: rank(item.name) })).filter(entry => entry.value > 0)
    .sort((a, b) => b.value - a.value || a.item.name.length - b.item.name.length).slice(0, limit).map(entry => entry.item.signature);
}
