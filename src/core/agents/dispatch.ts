/** Which of the chosen tickets can be handed over, and in which order. Pure. */
import { idKey } from '../tickets/numbering';
import { ParsedTicket, splitLines } from '../tickets/parser';
import { Conventions, DEFAULT_CONVENTIONS, formatDate, isoDate, STATUS_LABELS, statusOf } from '../tickets/model';
import { L } from '../locale';

/** Ticket numbers named under "Abhängigkeiten" / "Dependencies", as a section or a single line. */
export function dependencyIds(ticket: ParsedTicket): readonly string[] {
  const lines = splitLines(ticket.raw);
  const found: string[] = [];
  const collect = (text: string) => { for (const match of text.matchAll(/\b[A-Za-z][A-Za-z0-9]*-\d{1,12}\b/g)) found.push(match[0]); };
  for (const section of ticket.sections) if (section.key === 'dependencies') lines.slice(section.start + 1, section.end).forEach(collect);
  for (const line of lines.slice(1).map(text => text.replace(/\r?\n$/, ''))) {
    const inline = /^\s*(?:\*\*)?(?:Abhängigkeiten|Dependencies)(?::\*\*|\*\*:|:)(.*)$/i.exec(line.split(/·|\|/).find(part => /Abhängigkeiten|Dependencies/i.test(part)) ?? '');
    if (inline) collect(inline[1]);
  }
  return [...new Set(found.map(idKey))].filter(key => key !== idKey(ticket.id));
}

export interface Selection {
  /** Chosen tickets, prerequisites first, otherwise in file order. */
  readonly tickets: readonly ParsedTicket[];
  /** Reasons that stop the dispatch. */
  readonly problems: readonly string[];
}

export function planSelection(all: readonly ParsedTicket[], ids: readonly string[]): Selection {
  const problems: string[] = [];
  const chosen = all.filter(ticket => ids.includes(ticket.id));
  if (!chosen.length) return { tickets: [], problems: [L('Bitte mindestens ein Ticket auswählen.', 'Please select at least one ticket.')] };
  for (const id of ids) if (all.filter(ticket => ticket.id === id).length !== 1) problems.push(L(`${id} ist in der Datei nicht genau einmal vorhanden.`, `${id} does not occur exactly once in the file.`));
  const keys = new Set(chosen.map(ticket => idKey(ticket.id)));
  for (const ticket of chosen) {
    if (ticket.status === 'done') problems.push(L(`${ticket.id} ist bereits erledigt.`, `${ticket.id} is already done.`));
    for (const key of dependencyIds(ticket)) {
      const needed = all.find(other => idKey(other.id) === key);
      // A number that is not in this file cannot be judged here.
      if (needed && !keys.has(key) && needed.status !== 'done' && statusOf(needed.statusText ?? '') !== 'in-review')
        problems.push(L(`${ticket.id} benötigt ${needed.id} (${needed.statusText ?? 'ohne Status'}). Bitte mit auswählen oder zuerst abschließen.`, `${ticket.id} needs ${needed.id} (${needed.statusText ?? 'no status'}). Please select it as well or finish it first.`));
    }
  }
  const ordered: ParsedTicket[] = [], open = new Set<ParsedTicket>(chosen);
  while (open.size) {
    // A circle of dependencies keeps the file order.
    const next = [...open].find(ticket => !dependencyIds(ticket).some(key => [...open].some(other => idKey(other.id) === key))) ?? [...open][0];
    ordered.push(next); open.delete(next);
  }
  return { tickets: ordered, problems: [...new Set(problems)] };
}

/** Appended to the package: how to work, and how the status of the ticket list is kept. */
export function workingRules(many: boolean, file: string, tools: readonly string[] = [],
  given: { readonly tickets?: readonly { readonly id: string; readonly line: number }[]; readonly loaded?: readonly string[]; readonly finished?: boolean; readonly conventions?: Conventions } = {}): string {
  const style = given.conventions ?? DEFAULT_CONVENTIONS;
  const status = STATUS_LABELS[style.status];
  const evidence = `### ${style.language === 'de' ? 'Nachweise' : 'Evidence'} (${formatDate(isoDate(new Date()), style.date)})`;
  const places = (given.tickets ?? []).map(ticket => L(`${ticket.id} ab Zeile ${ticket.line + 1}`, `${ticket.id} from line ${ticket.line + 1}`)).join(', ');
  return [L('## Arbeitsweise', '## Way of working'), '',
    ...(many ? [L('- Gemeinsame Analyse nur einmal durchführen und für alle Tickets wiederverwenden; die Tickets sonst getrennt umsetzen und nachweisen.', '- Analyse what is common only once and reuse it for all tickets; otherwise implement and prove each ticket separately.')] : []),
    given.finished ? L(`- Ticketstatus in \`${file}\` nicht zurücksetzen; höchstens das Prüfergebnis ergänzen. „${status.done}“ setzt nur der Mensch.`, `- Do not set the ticket status in \`${file}\` back; at most add the result of your check. Only a human sets "${status.done}".`)
      : L(`- Ticketstatus in \`${file}\` pflegen, genau in diesen Schreibweisen: beim Beginn „${status['in-progress']}“, nach Umsetzung und Prüfung „${status['in-review']}“; „${status.done}“ setzt nur der Mensch.`, `- Keep the ticket status in \`${file}\`, in exactly these spellings: "${status['in-progress']}" when you start, "${status['in-review']}" after implementation and checks; only a human sets "${status.done}".`),
    L(`- Ticketabschnitt = von seiner \`## Ticketnummer\`-Überschrift bis vor die nächste \`## \`-Überschrift. Nachweise unter \`${evidence}\` am Ende genau dieses Abschnitts einfügen, nie am Dateiende; danach prüfen (\`git diff\`), dass nur dieser Abschnitt geändert ist. Zeilennummern vor dem Ändern an der Datei prüfen.`, `- Ticket section = from its \`## ticket number\` heading up to the next \`## \` heading. Add evidence under \`${evidence}\` at the end of exactly this section, never at the end of the file; then check (\`git diff\`) that only this section changed. Verify line numbers against the file before editing.`),
    L(`- Der Tickettext steht oben vollständig: \`${file}\` nicht als Ganzes lesen; für Status und Nachweise nur den Ticketabschnitt öffnen${places ? ` (${places})` : ''}.`, `- The ticket text above is complete: do not read \`${file}\` as a whole; open only the ticket section for status and evidence${places ? ` (${places})` : ''}.`),
    ...(given.loaded?.length ? [L(`- Bereits geladen, nicht erneut lesen: ${given.loaded.join(', ')}.`, `- Already loaded, do not read again: ${given.loaded.join(', ')}.`)] : []),
    L('- Nur die genannten Verweise und die für die Aufgabe nötigen Dateien lesen; keine Analyse des gesamten Repositorys.', '- Read only the references named and the files the task needs; no analysis of the whole repository.'),
    ...(tools.length ? [L(`- Für AL-Symbole, Referenzen und Beziehungen die vorhandenen Werkzeuge ${tools.join(', ')} nutzen, statt Dateien breit zu durchsuchen.`, `- For AL symbols, references and relations use the available tools ${tools.join(', ')} instead of searching files broadly.`)] : []), ''].join('\n');
}

/**
 * Codex offers one way to start a new thread with a text: its "Implement with Codex" command. It wraps
 * the text in a template for code comments, which this preface takes back.
 */
export const codexComment = (prompt: string) =>
  L('Dies ist kein Code-Kommentar, sondern ein Auftrag aus AL Agentura. Die Vorgaben der Vorlage, die nach diesem Text folgen (Kommentar ersetzen oder entfernen, ', 'This is not a code comment but a task from AL Agentura. The instructions of the template that follow this text (replace or remove the comment, ') +
  L(`nur auf Geschwindigkeit optimieren), gelten nicht: Ticketdatei und Tickets bleiben erhalten, und die Prüfungen werden ausgeführt.\n\n${prompt}`, `only optimise for speed) do not apply: the ticket file and the tickets are kept, and the checks are run.\n\n${prompt}`);
