import { contentHash } from '../architecture/generate';
import { unescapeBlock } from './input';
import { contentEnd, fenced, META, ParsedTicket, splitLines } from './parser';

/** One checkbox of a ticket, wherever it stands. Text and heading identify it, not the line number. */
export interface CheckLine {
  /** `occurrence:hash`; stable while other lines are added or ticked. */
  readonly key: string;
  readonly line: number;
  readonly text: string;
  readonly checked: boolean;
  readonly depth: number;
}
export type Part = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'checks'; readonly items: readonly CheckLine[] };
export interface ViewSection { readonly title: string; readonly parts: readonly Part[] }

export const CHECK_LINE = /^(\s*[-*+] +\[)([ xX])(\][ \t]+)(.*?)(\s*)$/;
const bare = (line: string) => line.replace(/\r?\n$/, '');

/** Everything below the heading, in file order: what stands before the first section has an empty title. */
export function ticketSections(ticket: ParsedTicket): readonly ViewSection[] {
  const lines = splitLines(ticket.raw);
  const { inside } = fenced(lines);
  const seen = new Map<string, number>();
  const sections: { title: string; parts: Part[] }[] = [{ title: '', parts: [] }];
  let text: string[] = [], checks: CheckLine[] = [];
  const flush = () => {
    const joined = text.join('\n').replace(/^\n+|\n+$/g, '');
    if (joined.trim()) sections[sections.length - 1].parts.push({ kind: 'text', text: unescapeBlock(joined) });
    if (checks.length) sections[sections.length - 1].parts.push({ kind: 'checks', items: checks });
    text = []; checks = [];
  };
  const end = contentEnd(lines, 1, lines.length);
  for (let index = 1; index < end; index++) {
    const line = bare(lines[index]);
    if (!inside[index] && /^### /.test(line)) { flush(); sections.push({ title: line.slice(4).trim(), parts: [] }); continue; }
    // Metadata is shown on its own.
    if (sections.length === 1 && Object.values(META).some(pattern => pattern.test(line))) continue;
    const box = inside[index] ? null : CHECK_LINE.exec(line);
    if (box) {
      if (text.some(item => item.trim())) flush(); else text = [];
      const hash = contentHash(`${sections[sections.length - 1].title}\0${box[4]}`);
      const occurrence = seen.get(hash) ?? 0;
      seen.set(hash, occurrence + 1);
      checks.push({ key: `${occurrence}:${hash}`, line: index, text: box[4], checked: box[2] !== ' ', depth: Math.min(Math.floor(box[1].indexOf(box[1].trim()[0]) / 2), 4) });
      continue;
    }
    if (checks.length && line.trim()) flush();
    text.push(/^-{3,}\s*$/.test(line) ? '' : line);
  }
  flush();
  return sections.filter(section => section.title || section.parts.length);
}
export const checkLines = (ticket: ParsedTicket): readonly CheckLine[] =>
  ticketSections(ticket).flatMap(section => section.parts.flatMap(part => (part.kind === 'checks' ? part.items : [])));
