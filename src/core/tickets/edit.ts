import { oneLine, parseItems, safeBlock } from './input';
import { checklist } from './markdown';
import { Conventions, formatDate, Priority, PRIORITY_LABELS, Status, STATUS_LABELS } from './model';
import { CHECKLIST_SECTIONS, contentEnd, fenced, META, ParsedTicket, parseTicketFile, SECTION_ORDER, SECTION_TITLES, SectionKey, sectionInput, sectionsOf, splitLines } from './parser';
import { checkLines } from './view';
import { L } from '../locale';

export interface TicketChanges {
  readonly title?: string;
  readonly status?: Status;
  readonly priority?: Priority;
  /** Form text per section; '' removes the section. */
  readonly sections?: Readonly<Partial<Record<SectionKey, string>>>;
}

/** Replaces one metadata value in place, or adds the line below the other metadata. */
function writeMeta(lines: string[], eol: string, pattern: RegExp, label: string, value: string): void {
  const headEnd = sectionsOf(lines)[0]?.start ?? contentEnd(lines, 1, lines.length);
  let at = 1;
  for (let index = 1; index < headEnd; index++) {
    if (pattern.test(lines[index])) { lines[index] = lines[index].replace(pattern, (_all, before: string, _old: string, after: string) => `${before}${value}${after}`); return; }
    if (Object.values(META).some(meta => meta.test(lines[index]))) at = index + 1;
  }
  if (!/\n$/.test(lines[at - 1])) lines[at - 1] += eol;
  lines.splice(at, 0, `**${label}:** ${value}  ${eol}`);
}

/** Sets one checkbox. Already in that state: nothing changes, so a repeated click is harmless. */
export function tickTicket(ticket: ParsedTicket, key: string, checked: boolean, today: string, conventions: Conventions): string {
  const found = checkLines(ticket).find(item => item.key === key);
  if (!found) throw new Error(L(`Dieser Punkt von ${ticket.id} wurde inzwischen geändert oder entfernt.`, `This item of ${ticket.id} has been changed or removed in the meantime.`));
  if (found.checked === checked) return ticket.raw;
  const lines = splitLines(ticket.raw);
  const eol = /\r\n/.test(ticket.raw) ? '\r\n' : '\n';
  lines[found.line] = lines[found.line].replace(/\[[ xX]\]/, checked ? '[x]' : '[ ]');
  writeMeta(lines, eol, META.updated, conventions.language === 'de' ? L('Zuletzt geändert', 'Last updated') : 'Last updated', formatDate(today, conventions.date));
  return lines.join('');
}

function sectionBody(key: SectionKey, value: string): string {
  return CHECKLIST_SECTIONS.includes(key) ? checklist(parseItems(value, true)) : safeBlock(value);
}

/**
 * Rewrites only what differs from the ticket as it is. Unknown sections, extra lines and layout stay.
 * Returns the unchanged text (and so no new change date) when nothing differs.
 */
export function editTicket(ticket: ParsedTicket, changes: TicketChanges, today: string, conventions: Conventions): string {
  const eol = /\r\n/.test(ticket.raw) ? '\r\n' : '\n';
  const lines = splitLines(ticket.raw);
  let changed = false;
  const de = conventions.language === 'de';

  const setMeta = (pattern: RegExp, label: string, value: string) => writeMeta(lines, eol, pattern, label, value);

  // An untouched title stays byte for byte, whatever its spacing.
  const title = changes.title === undefined || changes.title === ticket.title ? undefined : oneLine(changes.title);
  if (title !== undefined && title !== ticket.title) {
    lines[0] = `## ${ticket.id} ${ticket.separator || conventions.separator} ${title}${/\n$/.test(lines[0]) ? eol : ''}`;
    changed = true;
  }
  if (changes.status && changes.status !== ticket.status) { setMeta(META.status, 'Status', STATUS_LABELS[conventions.status][changes.status]); changed = true; }
  if (changes.priority && changes.priority !== ticket.priority) { setMeta(META.priority, de ? L('Priorität', 'Priority') : 'Priority', PRIORITY_LABELS[conventions.priority][changes.priority]); changed = true; }

  for (const key of SECTION_ORDER) {
    const value = changes.sections?.[key];
    const before = sectionInput(ticket, key);
    if (value === undefined || before === undefined) continue;
    const body = sectionBody(key, value);
    if (body === sectionBody(key, before)) continue;
    changed = true;
    const sections = sectionsOf(lines);
    const found = sections.find(section => section.key === key);
    const block = splitLines(body ? `${body.replace(/\n/g, eol)}${eol}` : '');
    if (found) {
      const stop = contentEnd(lines, found.start + 1, found.end);
      // A removed section takes the blank line after it along.
      if (body) lines.splice(found.start + 1, stop - found.start - 1, ...block);
      else lines.splice(found.start, (stop < found.end && !lines[stop].trim() ? stop + 1 : stop) - found.start);
    } else if (body) {
      const later = sections.find(section => section.key && SECTION_ORDER.indexOf(section.key) > SECTION_ORDER.indexOf(key));
      const at = later ? later.start : contentEnd(lines, 1, lines.length);
      if (!/\n$/.test(lines[at - 1])) lines[at - 1] += eol;
      const heading = `### ${SECTION_TITLES[conventions.language][key]}${eol}`;
      lines.splice(at, 0, ...(lines[at - 1].trim() ? [eol] : []), heading, ...block, ...(later ? [eol] : []));
    }
  }
  if (!changed) return ticket.raw;
  setMeta(META.updated, de ? L('Zuletzt geändert', 'Last updated') : 'Last updated', formatDate(today, conventions.date));
  return lines.join('');
}

/**
 * Replaces exactly this ticket, as it is in the file now. `next` decides what may be taken over when the
 * ticket was changed since it was shown.
 */
export function replaceTicket(file: string, original: ParsedTicket, next: (current: ParsedTicket) => string): string {
  const current = locateTicket(file, original);
  const lines = splitLines(file);
  lines.splice(current.line, splitLines(current.raw).length, next(current));
  return lines.join('');
}

/**
 * Removes exactly these tickets. Each one must still read as it did when its removal was confirmed.
 * A closing rule or blank lines belong to the ticket above and go with it; other level-2 sections stay.
 */
export function removeTickets(file: string, originals: readonly ParsedTicket[]): string {
  const found = originals.map(original => {
    const current = locateTicket(file, original);
    if (parseTicketFile(file).filter(ticket => ticket.id === original.id).length > 1) throw new Error(L(`${original.id} ist mehrfach vergeben. Bitte die Datei von Hand bereinigen.`, `${original.id} is assigned more than once. Please clean up the file by hand.`));
    if (current.raw !== original.raw) throw new Error(L(`${original.id} wurde inzwischen geändert. Es wurde nichts gelöscht.`, `${original.id} has been changed in the meantime. Nothing was deleted.`));
    return current;
  });
  const lines = splitLines(file);
  for (const ticket of [...found].sort((a, b) => b.line - a.line)) lines.splice(ticket.line, splitLines(ticket.raw).length);
  return lines.join('');
}

export function locateTicket(file: string, original: ParsedTicket): ParsedTicket {
  if (fenced(splitLines(file)).open) throw new Error(L('Die Ticketdatei enthält einen nicht geschlossenen Codeblock. Bitte zuerst den Block schließen.', 'The ticket file contains an unclosed code block. Please close the block first.'));
  const matches = parseTicketFile(file).filter(ticket => ticket.id === original.id);
  const current = matches.find(ticket => ticket.raw === original.raw) ?? (matches.length === 1 ? matches[0] : undefined);
  if (!current) throw new Error(matches.length ? L(`${original.id} ist mehrfach vergeben. Bitte die Datei von Hand bereinigen.`, `${original.id} is assigned more than once. Please clean up the file by hand.`) : L(`${original.id} ist nicht mehr in der Datei.`, `${original.id} is no longer in the file.`));
  return current;
}
