/** Contradictions a ticket file shows by itself. Reported only; nothing is changed. Pure. */
import { fenced, ParsedTicket, splitLines } from './parser';
import { statusOf } from './model';
import { L } from '../locale';

export type FindingKind = 'evidence' | 'criteria' | 'done-open' | 'unproven';
export interface Finding {
  readonly id: string;
  readonly kind: FindingKind;
  /** False: something was not found, which does not prove that it is wrong. */
  readonly confirmed: boolean;
  readonly text: string;
}

interface Read { readonly evidence: number; readonly open: Record<'requirements' | 'acceptance' | 'approval', number>; readonly ticked: Record<string, string[]> }

function read(ticket: ParsedTicket): Read {
  const lines = splitLines(ticket.raw).map(line => line.replace(/\r?\n$/, ''));
  const { inside } = fenced(splitLines(ticket.raw));
  const open = { requirements: 0, acceptance: 0, approval: 0 };
  const ticked: Record<string, string[]> = {};
  let evidence = 0, section = '';
  lines.forEach((line, index) => {
    if (inside[index]) return;
    const heading = /^###\s+(.*)$/.exec(line)?.[1];
    if (heading !== undefined) {
      if (/^(prüf)?nachweise?\b|^evidence\b|^umsetzung (und|&) (prüf)?nachweis/i.test(heading)) evidence++;
      section = /^(anforderungen|requirements)/i.test(heading) ? 'requirements' : /^(akzeptanzkriterien|acceptance)/i.test(heading) ? 'acceptance'
        : /^(abnahme|approval)/i.test(heading) ? 'approval' : /^tests?\b/i.test(heading) ? 'tests' : '';
      return;
    }
    const item = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line);
    if (!item || !section) return;
    if (item[1] !== ' ') (ticked[section] ??= []).push(item[2].trim());
    else if (section in open) open[section as keyof typeof open]++;
  });
  return { evidence, open, ticked };
}

const ALL_CRITERIA = /alle akzeptanzkriterien erfüllt|all acceptance criteria (are )?met/i;
const COMPILED = /kompiliert|compiles|compiled/i;

export function ticketFindings(tickets: readonly ParsedTicket[]): Finding[] {
  const found: Finding[] = [];
  const reads = tickets.map(read);
  tickets.forEach((ticket, index) => {
    const { evidence, open, ticked } = reads[index];
    const id = ticket.id;
    const status = ticket.statusText ? statusOf(ticket.statusText) : undefined;
    const add = (kind: FindingKind, confirmed: boolean, text: string) => found.push({ id, kind, confirmed, text });
    if (evidence > 1) {
      const previous = index > 0 && !reads[index - 1].evidence && ['in-review', 'done'].includes(statusOf(tickets[index - 1].statusText ?? '') ?? '') ? tickets[index - 1].id : undefined;
      add('evidence', false, L(`${id} hat ${evidence} Nachweisabschnitte${previous ? `, ${previous} keinen` : ''}: Nachweise können zu einem anderen Ticket gehören.`, `${id} has ${evidence} evidence sections${previous ? `, ${previous} none` : ''}: evidence may belong to another ticket.`));
    }
    if (open.acceptance && (ticked.approval ?? []).some(text => ALL_CRITERIA.test(text)))
      add('criteria', true, L(`${id}: „Alle Akzeptanzkriterien erfüllt“ ist angehakt, aber ${open.acceptance} Kriterien sind offen.`, `${id}: "All acceptance criteria met" is ticked, but ${open.acceptance} criteria are open.`));
    if (status === 'done' && open.acceptance + open.approval)
      add('done-open', true, L(`${id} ist erledigt, aber ${open.acceptance + open.approval} Akzeptanz- oder Abnahmepunkte sind offen.`, `${id} is done, but ${open.acceptance + open.approval} acceptance or approval items are open.`));
    if (!evidence && (ticked.tests ?? []).some(text => COMPILED.test(text)))
      add('unproven', false, L(`${id}: Kompilierung ist angehakt, ein Nachweisabschnitt fehlt.`, `${id}: compilation is ticked, an evidence section is missing.`));
    if (!evidence && (status === 'open' || status === 'blocked') && ticked.requirements?.length)
      add('unproven', false, L(`${id}: abgehakt, aber ohne Nachweis: ${ticked.requirements.join(' ').slice(0, 200)} Nicht bestätigt – Bestand prüfen.`, `${id}: ticked without evidence: ${ticked.requirements.join(' ').slice(0, 200)} Not confirmed – check what exists.`));
  });
  return found;
}
