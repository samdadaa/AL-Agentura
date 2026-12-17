import { itemsToInput, unescapeBlock } from './input';
import { ChecklistItem, Conventions, DEFAULT_CONVENTIONS, Priority, PRIORITY_LABELS, priorityOf, Status, STATUS_LABELS, statusOf } from './model';

export const SECTION_ORDER = ['context', 'requirements', 'acceptance', 'dependencies', 'tests', 'approval'] as const;
export type SectionKey = typeof SECTION_ORDER[number];
export const SECTION_TITLES: Readonly<Record<'de' | 'en', Readonly<Record<SectionKey, string>>>> = {
  de: { context: 'Ausgangssituation', requirements: 'Anforderungen', acceptance: 'Akzeptanzkriterien', dependencies: 'Abhängigkeiten', tests: 'Tests', approval: 'Abnahme' },
  en: { context: 'Context', requirements: 'Requirements', acceptance: 'Acceptance Criteria', dependencies: 'Dependencies', tests: 'Tests', approval: 'Approval' }
};
const SECTION_NAMES: Readonly<Record<string, SectionKey>> = {
  ausgangssituation: 'context', ausgangslage: 'context', context: 'context',
  anforderungen: 'requirements', requirements: 'requirements', einzelaufgaben: 'requirements', 'konkrete todos': 'requirements',
  akzeptanzkriterien: 'acceptance', 'acceptance criteria': 'acceptance', 'abhängigkeiten': 'dependencies', dependencies: 'dependencies',
  tests: 'tests', abnahme: 'approval', approval: 'approval'
};
export const CHECKLIST_SECTIONS: readonly SectionKey[] = ['requirements', 'acceptance', 'tests', 'approval'];

/** Lines including their terminators, so that joining them restores the file byte for byte. */
export const splitLines = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const bare = (line: string) => line.replace(/\r?\n$/, '').replace(/^\uFEFF/, '');

/** Marks the lines inside fenced code, where nothing is a heading or a checkbox of the ticket. */
export function fenced(lines: readonly string[]): { readonly inside: readonly boolean[]; readonly open: boolean } {
  let fence = '';
  const inside = lines.map(line => {
    const text = bare(line), mark = /^ {0,3}(`{3,}|~{3,})/.exec(text)?.[1];
    if (fence) { if (mark && mark[0] === fence[0] && mark.length >= fence.length && text.trim() === mark) fence = ''; return true; }
    if (mark) { fence = mark; return true; }
    return false;
  });
  return { inside, open: fence !== '' };
}

export interface Section { readonly key: SectionKey | undefined; /** Heading line, relative to the ticket. */ readonly start: number; readonly end: number }
export interface ParsedTicket {
  readonly id: string; readonly title: string; readonly separator: string;
  /** Zero-based line of the heading in the file. */
  readonly line: number;
  readonly raw: string;
  readonly statusText?: string; readonly status?: Status;
  readonly priorityText?: string; readonly priority?: Priority;
  readonly createdText?: string;
  readonly updatedText?: string;
  readonly sections: readonly Section[];
  /** Absent when the ticket has no requirement checkboxes: then no percentage is shown. */
  readonly progress?: { readonly done: number; readonly total: number };
}

const HEADING = /^## +([A-Za-z][A-Za-z0-9]*-\d{1,12})(?![A-Za-z0-9-])\s*(?:([—–:-])\s*)?(.*?)\s*$/;
export const metaPattern = (names: string) => new RegExp(`((?:\\*\\*)?(?:${names})(?::\\*\\*|\\*\\*:|:)[ \\t]*)([^·|\\r\\n]*?)([ \\t]*(?:[·|]|\\r?\\n?$))`, 'i');
export const META = { status: metaPattern('Status'), priority: metaPattern('Priorität|Priority'), created: metaPattern('Erstellt am|Created'), updated: metaPattern('Zuletzt geändert|Geändert am|Last updated') };

/** Where the body of a section ends; separator lines and blank lines after it belong to the file layout. */
export function contentEnd(lines: readonly string[], start: number, end: number): number {
  let stop = end;
  while (stop > start && /^(?:\s*|-{3,}\s*|\*{3,}\s*)$/.test(bare(lines[stop - 1]))) stop--;
  return stop;
}
export function sectionsOf(lines: readonly string[]): Section[] {
  const { inside } = fenced(lines);
  const starts = lines.flatMap((line, index) => (index && !inside[index] && /^### /.test(line) ? [index] : []));
  return starts.map((start, index) => {
    const name = bare(lines[start]).slice(4).replace(/^\d+(?:\.\d+)*\.?\s+/, '').replace(/:$/, '').trim().toLowerCase();
    return { key: SECTION_NAMES[name], start, end: starts[index + 1] ?? lines.length };
  });
}

function parseSection(lines: readonly string[], line: number, match: RegExpExecArray): ParsedTicket {
  const sections = sectionsOf(lines);
  const { inside } = fenced(lines);
  const head = lines.slice(1, sections[0]?.start ?? lines.length).filter((_line, index) => !inside[index + 1]);
  const meta = (pattern: RegExp) => { for (const text of head) { const found = pattern.exec(text); if (found && found[2].trim()) return found[2].trim(); } return undefined; };
  const boxes = sections.filter(section => section.key === 'requirements').flatMap(section =>
    lines.slice(section.start + 1, section.end).flatMap((text, index) => (inside[section.start + 1 + index] ? [] : /^\s*[-*+] +\[([ xX])\]/.exec(text)?.[1] ?? [])));
  const statusText = meta(META.status), priorityText = meta(META.priority), createdText = meta(META.created), updatedText = meta(META.updated);
  const status = statusText ? statusOf(statusText) : undefined, priority = priorityText ? priorityOf(priorityText) : undefined;
  return {
    id: match[1], separator: match[2] ?? '', title: match[3], line, raw: lines.join(''), sections,
    ...(statusText ? { statusText } : {}), ...(status ? { status } : {}), ...(priorityText ? { priorityText } : {}), ...(priority ? { priority } : {}),
    ...(createdText ? { createdText } : {}), ...(updatedText ? { updatedText } : {}),
    ...(boxes.length ? { progress: { done: boxes.filter(mark => mark !== ' ').length, total: boxes.length } } : {})
  };
}

/** Every "## ID …" section is a ticket; other level-2 sections are left alone. */
export function parseTicketFile(text: string): readonly ParsedTicket[] {
  const lines = splitLines(text);
  const { inside } = fenced(lines);
  const boundaries = lines.flatMap((line, index) => (!inside[index] && /^\uFEFF?#{1,2} /.test(line) ? [index] : []));
  return boundaries.flatMap((start, index) => {
    const match = HEADING.exec(bare(lines[start]));
    return match ? [parseSection(lines.slice(start, boundaries[index + 1] ?? lines.length), start, match)] : [];
  });
}

/** The language the section headings of the tickets are written in; undefined when they do not say. */
export function writtenLanguage(text: string): 'de' | 'en' | undefined {
  const headings = parseTicketFile(text).flatMap(ticket => splitLines(ticket.raw).filter(line => /^### /.test(line)).map(line => bare(line).slice(4).trim()));
  const english = headings.some(name => ['Requirements', 'Acceptance Criteria', 'Context', 'Dependencies'].includes(name));
  const german = headings.some(name => ['Anforderungen', 'Akzeptanzkriterien', 'Ausgangssituation', 'Abhängigkeiten'].includes(name));
  return english === german ? undefined : english ? 'en' : 'de';
}

export function detectConventions(text: string): Conventions {
  const tickets = parseTicketFile(text);
  const last = <T>(values: readonly (T | undefined)[]) => [...values].reverse().find((value): value is T => value !== undefined);
  // A mixed file keeps what most tickets use; on a tie the newest one decides.
  const usual = <T>(values: readonly (T | undefined)[]) => {
    const known = values.filter((value): value is T => value !== undefined);
    const count = (value: T) => known.filter(other => other === value).length;
    return [...known].reverse().reduce<T | undefined>((best, value) => (best === undefined || count(value) > count(best) ? value : best), undefined);
  };
  const labelOf = <S extends string>(value: string | undefined, tables: Readonly<Record<S, Readonly<Record<string, string>>>>, styles: readonly S[]) =>
    value === undefined ? undefined : styles.find(style => Object.values(tables[style]).some(label => label.toLowerCase() === value.toLowerCase()));
  const separator = last(tickets.map(ticket => ticket.separator || undefined));
  const dates = usual(tickets.map(ticket => (ticket.createdText === undefined ? undefined : /^\d{4}-\d{2}-\d{2}$/.test(ticket.createdText) ? 'iso' as const : 'de' as const)));
  const spoken = writtenLanguage(text);
  // "Normal" is shared by nobody else, so it counts as the English table it belongs to.
  return {
    language: spoken ?? DEFAULT_CONVENTIONS.language,
    status: usual(tickets.map(ticket => labelOf(ticket.statusText, STATUS_LABELS, ['en', 'de'] as const))) ?? DEFAULT_CONVENTIONS.status,
    priority: usual(tickets.map(ticket => labelOf(ticket.priorityText, PRIORITY_LABELS, ['en', 'de', 'p'] as const))) ?? DEFAULT_CONVENTIONS.priority,
    date: dates ?? (spoken === 'de' ? 'de' : DEFAULT_CONVENTIONS.date),
    separator: (separator as Conventions['separator'] | undefined) ?? DEFAULT_CONVENTIONS.separator
  };
}

/** What the form can show of one section, or undefined when it cannot rewrite it without losing something. */
export function sectionInput(ticket: ParsedTicket, key: SectionKey): string | undefined {
  const found = ticket.sections.filter(section => section.key === key);
  if (!found.length) return '';
  if (found.length > 1) return undefined;
  const lines = splitLines(ticket.raw);
  const body = lines.slice(found[0].start + 1, contentEnd(lines, found[0].start + 1, found[0].end)).map(bare);
  while (body.length && !body[0].trim()) body.shift();
  if (!CHECKLIST_SECTIONS.includes(key)) return unescapeBlock(body.join('\n'));
  const items: ChecklistItem[] = [];
  for (const line of body) {
    if (!line.trim()) continue;
    const match = /^[-*+] +\[([ xX])\][ \t]+(.+?)\s*$/.exec(line);
    if (!match) return undefined;
    items.push({ text: match[2], completed: match[1] !== ' ' });
  }
  return itemsToInput(items);
}
