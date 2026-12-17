/** What a ticket asks for, with the noise removed. Pure and deterministic. */
import { approvalDefaults, testDefaults } from '../tickets/templates';
import { IndexedObject } from '../intelligence/index';

const ALL = { al: true, testApp: true, controlAddIn: true, harness: true };
/** The standard checklist lines every ticket gets. They say nothing about its subject. */
const BOILERPLATE = new Set((['de', 'en'] as const).flatMap(language =>
  [...testDefaults(ALL, language), ...testDefaults({ ...ALL, al: false }, language), ...approvalDefaults(true, language)]));
const ITEM = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/;

/** Headings under which a ticket records what happened earlier; that is not what it asks for. */
const HISTORY = /^(#{2,})\s*(umsetzung\s*(und|&)\s*(prüf)?nachweis|umsetzung\s*(\(|:|$)|prüfnachweis|prüfprotokoll|nachweise?\b|verlauf|historie|history|evidence|implementation (notes|log|evidence)|bekannte (fehler|befunde|einschränkungen)|befunde?\b)/i;

export const isHistoryHeading = (line: string) => HISTORY.test(line);

function withoutHistory(body: string): string[] {
  let level = 0;
  return body.replace(/\r\n/g, '\n').split('\n').filter(line => {
    const heading = /^(#{1,6})\s/.exec(line);
    if (heading && level && heading[1].length <= level) level = 0;
    const history = HISTORY.exec(line);
    if (history && !level) level = history[1].length;
    return !level;
  });
}

const DEPENDENCIES = /^#{2,}\s*(Abhängigkeiten|Dependencies)\b/i;
/** What the ticket names under its dependencies heading, without ticket numbers. */
export function dependencyNames(body: string): readonly string[] {
  let on = false;
  const found: string[] = [];
  for (const line of withoutHistory(body)) {
    if (/^#{1,6}\s/.test(line)) { on = DEPENDENCIES.test(line); continue; }
    if (!on || /^\s*-{3,}\s*$/.test(line)) continue;
    for (const part of line.replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/, '').split(/[,;]/)) {
      const name = part.trim().replace(/\.$/, '');
      if (name.length > 1 && name.length <= 60 && !/^([A-Za-z]+-\d+\b.*|keine|none|–|-)$/i.test(name)) found.push(name);
    }
  }
  return [...new Set(found)].slice(0, 8);
}

/** Text used to choose topics and entry points: the requirements, without history, standard checklists and dates. */
export function subjectText(title: string, body: string): string {
  const lines = withoutHistory(body).filter(line => {
    const item = ITEM.exec(line);
    if (item) return !BOILERPLATE.has(item[2].trim());
    return !/^\s*(#{2,}\s*(Tests|Abnahme|Approval)\b|\*\*(Status|Priorität|Priority|Erstellt am|Zuletzt geändert|Created|Updated):\*\*)/i.test(line);
  });
  return `${title}\n${lines.join('\n')}`;
}

/**
 * The ticket as the agent needs it: every open line word for word, what is ticked named once per
 * section, dates and separators left out.
 */
export function compactTicket(body: string): string {
  const out: string[] = [];
  let done: string[] = [];
  let heading = '';
  const flush = () => {
    if (!done.length) return;
    while ((out.at(-1) ?? 'x').trim() === '') out.pop();
    const stale = /tests?/i.test(heading) ? ' (damaliger Stand; nach Änderungen erneut ausführen)' : '';
    out.push(`Laut Ticket erledigt${stale}: ${done.map(text => text.replace(/\.$/, '')).join('; ')}.`, '');
    done = [];
  };
  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    if (/^\s*(\*\*)?(Erstellt am|Zuletzt geändert|Created|Updated)(\*\*)?\s*:/i.test(line) || /^\s*-{3,}\s*$/.test(line)) continue;
    const item = ITEM.exec(line);
    if (item && item[1] !== ' ') { done.push(item[2].trim()); continue; }
    if (/^#{2,}\s/.test(line)) { flush(); heading = line; }
    if (HISTORY.test(line)) { out.push(`${line} – früherer Stand, kein zusätzlicher Auftrag`); continue; }
    if (line.trim() === '' && (out.at(-1) ?? '').trim() === '') continue;
    out.push(line);
  }
  flush();
  return out.join('\n').trim();
}

/** German business terms and the Base Application objects they usually mean. Names are not looked up. */
const GLOSSARY: readonly (readonly [RegExp, readonly string[]])[] = [
  [/artikelkarte/i, ['Item Card']],
  [/artikel(?!posten)/i, ['Item']],
  [/artikelposten/i, ['Item Ledger Entry']],
  [/verkaufsbeleg|verkaufsauftr|verkaufszeile|verkaufsrechnung/i, ['Sales Header', 'Sales Line']],
  [/verkaufsauftr/i, ['Sales Order']],
  [/einkaufsbeleg|einkaufsbestell|einkaufszeile|bestellung/i, ['Purchase Header', 'Purchase Line']],
  [/debitor|kunden(karte|stamm)|\bkunde\b/i, ['Customer', 'Customer Card']],
  [/kreditor|lieferant/i, ['Vendor', 'Vendor Card']],
  [/sachkont/i, ['G/L Account']],
  [/buch\.?-?blatt|fibu.?buchblatt/i, ['Gen. Journal Line']],
  [/lagerort/i, ['Location']],
  [/bankkont/i, ['Bank Account']],
  [/anlage(n)?(karte|buch)/i, ['Fixed Asset']]
];

export function standardObjects(text: string): readonly string[] {
  return [...new Set(GLOSSARY.flatMap(([pattern, names]) => (pattern.test(text) ? names : [])))];
}

/** Things to clear up before coding, derived from the ticket and the files. */
export function openContradictions(body: string, objects: readonly IndexedObject[], complete: boolean): readonly string[] {
  const found: string[] = [];
  const status = /^\s*(?:\*\*)?Status(?::\*\*|\*\*:|:)\s*(Blocked|Blockiert)\b/im.exec(body);
  if (status) found.push(`Das Ticket steht auf „${status[1]}“; der Grund ist vor der Umsetzung zu klären.`);
  const ticked = withoutHistory(body).map(line => ITEM.exec(line)).filter(item => item && item[1] !== ' ' && !BOILERPLATE.has(item[2].trim())).map(item => item![2]);
  const names = standardObjects(ticked.join('\n'));
  if (complete && names.length && !objects.some(object => object.extends && names.includes(object.extends)))
    found.push(`Laut Ticket ist bereits etwas zu ${names.join(', ')} umgesetzt; eine Table- oder Page-Extension dazu gibt es hier nicht. Das kann auch anders gelöst sein (Codeunit, Event, ControlAddIn, andere App): Bestand prüfen, bevor darauf aufgebaut wird.`);
  return found;
}
