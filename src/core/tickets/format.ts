import { L } from '../locale';
/** How a ticket has to be written so that AL Agentura recognises it; told to people and coding agents. */

/** Stands at the top of a newly created ticket file. No line may look like a heading or a checkbox. */
export const fileHint = (): string => [
  '<!--',
  L('Format für neue Tickets (nur so erkennt AL Agentura ein Ticket):', 'Format for new tickets (only then does AL Agentura recognise a ticket):'),
  L('- Überschrift mit genau zwei Rauten und eindeutiger Nummer: "## AL-012 — Titel" (nicht mit drei Rauten).', '- Heading with exactly two hash marks and a unique number: "## AL-012 — Title" (not with three).'),
  L('- Darunter je eine Zeile: Status, Priorität, Erstellt am, Zuletzt geändert (jeweils "**Name:** Wert").', '- Below it one line each: Status, Priority, Created, Last updated (each "**Name:** value").'),
  L('- Abschnitte mit drei Rauten: Ausgangssituation, Anforderungen, Akzeptanzkriterien, Abhängigkeiten, Tests, Abnahme.', '- Sections with three hash marks: Context, Requirements, Acceptance Criteria, Dependencies, Tests, Approval.'),
  L('- Die nächste freie Nummer verwenden; vorhandene Nummern nie neu vergeben.', '- Use the next free number; never reassign existing numbers.'),
  '-->'
].join('\n');

export const FORMAT_BLOCK_START = '<!-- al-agentura:block ticket-format -->';
const heading = (): string => L('## Neue Tickets schreiben', '## Writing new tickets');

export const formatSection = (): string => [
  heading(),
  L('Tickets stehen in der `TODO.md` (oder `TODO*.md`) des betroffenen Projektordners; im Monorepo hat jedes Projekt seine eigene Datei. AL Agentura erkennt nur diese Form:', 'Tickets are in the `TODO.md` (or `TODO*.md`) of the affected project folder; in a monorepo every project has its own file. AL Agentura only recognises this form:'),
  '',
  '```markdown',
  L('## AL-012 — Kurzer Titel', '## AL-012 — Short title'),
  '**Status:** Open  ',
  L('**Priorität:** Normal  ', '**Priority:** Normal  '),
  L('**Erstellt am:** 31.01.2027  ', '**Created:** 2027-01-31  '),
  L('**Zuletzt geändert:** 31.01.2027', '**Last updated:** 2027-01-31'),
  '',
  L('### Ausgangssituation', '### Context'),
  L('Freier Text.', 'Free text.'),
  '',
  L('### Anforderungen', '### Requirements'),
  L('- [ ] Eine prüfbare Anforderung je Zeile', '- [ ] One verifiable requirement per line'),
  '',
  L('### Akzeptanzkriterien', '### Acceptance Criteria'),
  L('- [ ] Woran man erkennt, dass es fertig ist', '- [ ] How to tell that it is done'),
  '',
  '---',
  '```',
  '',
  L('- Die Überschrift hat genau zwei Rauten und eine Nummer (`Präfix-Zahl`). `###` ist nur für Abschnitte innerhalb eines Tickets.', '- The heading has exactly two hash marks and a number (`Prefix-Number`). `###` is only for sections within a ticket.'),
  L('- Nummer: höchste vorhandene Nummer der Datei plus eins, mit dem dort verwendeten Präfix; nie neu vergeben.', '- Number: highest existing number of the file plus one, with the prefix used there; never reassign.'),
  L('- Status: Open, In Progress, Blocked, In Review, Done. Priorität: Critical, High, Normal, Low. Verwendet die Datei schon deutsche Werte, diese beibehalten.', '- Status: Open, In Progress, Blocked, In Review, Done. Priority: Critical, High, Normal, Low. If the file already uses German values, keep them.'),
  L('- Bei jeder Änderung `Zuletzt geändert` anpassen. Weitere Abschnitte: Abhängigkeiten, Tests, Abnahme.', '- Update `Last updated` with every change. Further sections: Dependencies, Tests, Approval.'),
  L('- Neue Tickets am Ende anfügen. Vorhandene Einträge in anderer Form nur auf Auftrag umschreiben.', '- Append new tickets at the end. Rewrite existing entries of another form only on request.')
].join('\n');

export const formatBlock = () => [FORMAT_BLOCK_START, formatSection(), '<!-- /al-agentura:block -->', ''].join('\n');
export const hasTicketFormat = (text: string) => text.includes(FORMAT_BLOCK_START) || text.split(/\r?\n/).some(line => line === '## Neue Tickets schreiben' || line === '## Writing new tickets');

/** The instructions appended to existing instructions; what was there stays exactly as it was. */
export function appendFormat(existing: string): string {
  if (hasTicketFormat(existing)) return existing;
  const eol = /\r\n/.test(existing) ? '\r\n' : '\n';
  const block = formatBlock().replace(/\n/g, eol);
  if (!existing.replace(/^\uFEFF/, '').trim()) return `${existing}${L('# Arbeitsregeln', '# Working rules')}${eol}${eol}${block}`;
  return `${existing}${existing.endsWith('\n') ? '' : eol}${eol}${block}`;
}
