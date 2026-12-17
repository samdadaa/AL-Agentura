/** How a ticket has to be written so that AL Agentura recognises it; told to people and coding agents. */

/** Stands at the top of a newly created ticket file. No line may look like a heading or a checkbox. */
export const FILE_HINT = [
  '<!--',
  'Format für neue Tickets (nur so erkennt AL Agentura ein Ticket):',
  '- Überschrift mit genau zwei Rauten und eindeutiger Nummer: "## AL-012 — Titel" (nicht mit drei Rauten).',
  '- Darunter je eine Zeile: Status, Priorität, Erstellt am, Zuletzt geändert (jeweils "**Name:** Wert").',
  '- Abschnitte mit drei Rauten: Ausgangssituation, Anforderungen, Akzeptanzkriterien, Abhängigkeiten, Tests, Abnahme.',
  '- Die nächste freie Nummer verwenden; vorhandene Nummern nie neu vergeben.',
  '-->'
].join('\n');

export const FORMAT_BLOCK_START = '<!-- al-agentura:block ticket-format -->';
const HEADING = '## Neue Tickets schreiben';

export const FORMAT_SECTION = [
  HEADING,
  'Tickets stehen in der `TODO.md` (oder `TODO*.md`) des betroffenen Projektordners; im Monorepo hat jedes Projekt seine eigene Datei. AL Agentura erkennt nur diese Form:',
  '',
  '```markdown',
  '## AL-012 — Kurzer Titel',
  '**Status:** Open  ',
  '**Priorität:** Normal  ',
  '**Erstellt am:** 31.01.2027  ',
  '**Zuletzt geändert:** 31.01.2027',
  '',
  '### Ausgangssituation',
  'Freier Text.',
  '',
  '### Anforderungen',
  '- [ ] Eine prüfbare Anforderung je Zeile',
  '',
  '### Akzeptanzkriterien',
  '- [ ] Woran man erkennt, dass es fertig ist',
  '',
  '---',
  '```',
  '',
  '- Die Überschrift hat genau zwei Rauten und eine Nummer (`Präfix-Zahl`). `###` ist nur für Abschnitte innerhalb eines Tickets.',
  '- Nummer: höchste vorhandene Nummer der Datei plus eins, mit dem dort verwendeten Präfix; nie neu vergeben.',
  '- Status: Open, In Progress, Blocked, In Review, Done. Priorität: Critical, High, Normal, Low. Verwendet die Datei schon deutsche Werte, diese beibehalten.',
  '- Bei jeder Änderung `Zuletzt geändert` anpassen. Weitere Abschnitte: Abhängigkeiten, Tests, Abnahme.',
  '- Neue Tickets am Ende anfügen. Vorhandene Einträge in anderer Form nur auf Auftrag umschreiben.'
].join('\n');

export const formatBlock = () => [FORMAT_BLOCK_START, FORMAT_SECTION, '<!-- /al-agentura:block -->', ''].join('\n');
export const hasTicketFormat = (text: string) => text.includes(FORMAT_BLOCK_START) || text.split(/\r?\n/).includes(HEADING);

/** The instructions appended to existing instructions; what was there stays exactly as it was. */
export function appendFormat(existing: string): string {
  if (hasTicketFormat(existing)) return existing;
  const eol = /\r\n/.test(existing) ? '\r\n' : '\n';
  const block = formatBlock().replace(/\n/g, eol);
  if (!existing.replace(/^\uFEFF/, '').trim()) return `${existing}# Arbeitsregeln${eol}${eol}${block}`;
  return `${existing}${existing.endsWith('\n') ? '' : eol}${eol}${block}`;
}
