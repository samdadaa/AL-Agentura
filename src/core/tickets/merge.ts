import { itemsToInput, parseItems } from './input';
import { ParsedTicket, SECTION_ORDER, sectionInput } from './parser';

export const FIELDS = ['title', 'status', 'priority', ...SECTION_ORDER] as const;
export type Field = typeof FIELDS[number];
export type FieldValues = Readonly<Record<Field, string>>;
/** What the form holds of one ticket, and which of it can be written back without loss. */
export interface TicketInputs { readonly values: FieldValues; readonly fields: readonly Field[] }

export function ticketInputs(ticket: ParsedTicket): TicketInputs {
  const sections = SECTION_ORDER.map(key => [key, sectionInput(ticket, key)] as const);
  return {
    values: { title: ticket.title, status: ticket.status ?? '', priority: ticket.priority ?? '',
      ...Object.fromEntries(sections.map(([key, value]) => [key, value ?? ''])) } as FieldValues,
    fields: ['title', 'status', 'priority', ...sections.filter(([, value]) => value !== undefined).map(([key]) => key)]
  };
}

const CHECKLISTS: readonly Field[] = ['requirements', 'acceptance', 'tests', 'approval'];

/** Somebody else only ticked boxes: those marks can be taken over into the edited list. */
function mergeMarks(base: string, mine: string, theirs: string): string | undefined {
  const before = parseItems(base, true), after = parseItems(theirs, true), edited = parseItems(mine, true);
  if (before.length !== after.length || before.some((item, index) => item.text !== after[index].text)) return undefined;
  for (const [index, item] of after.entries()) {
    if (item.completed === before[index].completed) continue;
    // Same text may occur more than once; its position among equals identifies it.
    const nth = before.slice(0, index).filter(other => other.text === item.text).length;
    const target = edited.map((other, position) => ({ other, position })).filter(entry => entry.other.text === item.text)[nth];
    if (!target) return undefined;
    edited[target.position] = { text: item.text, completed: item.completed };
  }
  return itemsToInput(edited);
}

export interface Rebase {
  readonly values: FieldValues; readonly before: FieldValues; readonly fields: readonly Field[];
  /** Changed here and there, differently. */
  readonly conflicts: readonly Field[];
  /** Fields whose shown value was replaced by what the file says now. */
  readonly taken: readonly Field[];
}

/**
 * Three-way merge per field: `before` is what the form was filled with, `values` what it shows now and
 * `current` what the file says. Untouched fields follow the file, own changes stay.
 */
export function rebase(before: FieldValues, values: FieldValues, fields: readonly Field[], current: TicketInputs): Rebase {
  const next = { ...values }, base = { ...before };
  const conflicts: Field[] = [], taken: Field[] = [];
  for (const field of FIELDS) {
    const theirs = current.values[field], mine = values[field] !== before[field], editable = current.fields.includes(field);
    if (!mine) {
      if (values[field] !== theirs) { next[field] = theirs; taken.push(field); }
      base[field] = theirs;
      continue;
    }
    if (!editable) { conflicts.push(field); continue; }
    if (theirs === before[field] || theirs === values[field]) { base[field] = theirs; continue; }
    const merged = CHECKLISTS.includes(field) ? mergeMarks(before[field], values[field], theirs) : undefined;
    if (merged === undefined) { conflicts.push(field); continue; }
    next[field] = merged; base[field] = theirs; taken.push(field);
  }
  return { values: next, before: base, conflicts, taken,
    fields: FIELDS.filter(field => current.fields.includes(field) || (conflicts.includes(field) && fields.includes(field))) };
}
