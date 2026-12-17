/** What the symbols of the Microsoft AL extension say about a Base Application object. Pure. */
export interface StandardObject {
  readonly name: string;
  readonly kind: 'table' | 'page' | 'codeunit';
}
/** A name to look up; `from` is the wording of the ticket when it named it itself. */
export interface Wanted { readonly name: string; readonly kinds: readonly StandardObject['kind'][]; readonly from?: string }
export interface ConfirmedObject extends StandardObject {
  /** Signatures of publishers that connect this object with another one the ticket names. */
  readonly events: readonly string[];
  readonly from?: string;
}
export interface Confirmation {
  readonly objects: readonly ConfirmedObject[];
  /** Why guessed objects could not be checked. */
  readonly unavailable?: string;
}

export const BASE_APPLICATION = '437dbf0e-84ff-417a-965d-ed2bb9650972';
const PAGES = new Set(['Item Card', 'Customer Card', 'Vendor Card', 'Sales Order']);
export const standardObject = (name: string): Wanted => ({ name, kinds: [PAGES.has(name) ? 'page' : 'table'] });
/** A dependency of the ticket as a symbol to look up: a trailing "Codeunit", "Table" or "Page" says the kind. */
export function namedObject(from: string): Wanted {
  const match = /^(.*?)\s+(codeunit|table|page)$/i.exec(from);
  return match ? { name: match[1], kinds: [match[2].toLowerCase() as StandardObject['kind']], from } : { name: from, kinds: ['table', 'codeunit', 'page'], from };
}
/** "Dimension Management" is the object DimensionManagement; "Sales Line Archive" is not Sales Line. */
export const plain = (name: string) => name.replace(/[\s\-_.]/g, '').toLowerCase();

export interface SymbolHit { readonly id: string; readonly name: string; readonly kind: string; readonly signature: string }
/** The answer of `al_symbolsearch`. Anything unexpected is `undefined`, never a guess. */
export function symbolHits(answer: string): readonly SymbolHit[] | undefined {
  try {
    const value = JSON.parse(answer) as { success?: unknown; result?: { symbols?: unknown } };
    const symbols = value?.success === true ? value.result?.symbols : undefined;
    if (!Array.isArray(symbols)) return undefined;
    const text = (item: unknown) => typeof item === 'string';
    return symbols.every(item => { const hit = item as SymbolHit | null; return !!hit && text(hit.id) && text(hit.name) && text(hit.kind); })
      ? (symbols as SymbolHit[]).map(item => ({ id: item.id, name: item.name, kind: item.kind, signature: typeof item.signature === 'string' ? item.signature : '' }))
      : undefined;
  } catch { return undefined; }
}

/** Exactly this object of the Base Application, not a namesake of another app. */
export const isBaseObject = (hit: SymbolHit, wanted: Wanted): boolean => plain(hit.name) === plain(wanted.name) &&
  wanted.kinds.some(kind => kind === hit.kind.toLowerCase()) && hit.id.includes(`:${BASE_APPLICATION}:`);

/**
 * Only the obvious links: values of another named object being assigned, copied or transferred here.
 * Publishers are recognised by the AL naming convention (`local procedure On…`); anything less specific
 * is left for the agent to look up, so that hundreds of events are not listed.
 */
export function linkingEvents(found: readonly SymbolHit[], others: readonly string[], limit = 3): readonly string[] {
  const rank = (name: string) => Math.max(0, ...others.map(other => {
    const key = other.replace(/[^A-Za-z]/g, '');
    if (new RegExp(`^OnAfter(Assign${key}Values|CopyFrom${key})$`, 'i').test(name)) return 2;
    // A short suffix only (…UOM): longer names describe a special case, not the link itself.
    return new RegExp(`^OnAfter(Assign|Copy|Transfer(From)?)${key}[A-Za-z]{0,3}$`, 'i').test(name) ? 1 : 0;
  }));
  const signatures = found.filter(hit => /^local procedure On/.test(hit.signature))
    .map(hit => ({ name: hit.name, value: rank(hit.name), signature: hit.signature.replace(/^local procedure /, '') }))
    .filter(entry => entry.value > 0).sort((a, b) => b.value - a.value || a.name.length - b.name.length);
  return [...new Set(signatures.map(entry => entry.signature))].slice(0, limit);
}
