/** What a ticket actually wants changed, as far as its own words say it. Pure and deterministic. */

const ITEM = /^\s*(?:[-*]\s+(?:\[[ xX]\]\s+)?)?/;
/** Clauses that rule something out change no code of that kind. */
const EXCLUDED = /^(keine?[rnms]?|nicht|no|do not|don't|never|without|ohne)\b|\b(nicht (ver)?ändern|unverändert (lassen|bleiben)|bleib\w* unverändert|must not change|stays? unchanged|remains? unchanged)\b/i;
const DESCRIBING = /^(dokumentiere|document |describe )|\b(dokumentieren|documented)\.?$/i;
/** Headings whose whole list is ruled out. */
const OUT_OF_SCOPE = /^#{2,}\s*(nicht[- ]?ziele|abgrenzung|nicht im (umfang|scope)|out of scope|non[- ]?goals)\b/i;
/** A line may both ask for something and rule something out. */
const CLAUSE = /(?<=[.;!?])\s+|,\s*(?=(?:ohne|without)\b)/i;

function split(subject: string): { readonly wanted: string; readonly excluded: readonly string[] } {
  const wanted: string[] = [], excluded: string[] = [];
  let outside = false;
  for (const line of subject.split('\n')) {
    if (/^#{1,6}\s/.test(line)) outside = OUT_OF_SCOPE.test(line);
    const kept: string[] = [];
    for (const clause of line.replace(ITEM, '').trim().split(CLAUSE)) {
      if (!clause) continue;
      if (outside || EXCLUDED.test(clause)) excluded.push(clause);
      else if (!DESCRIBING.test(clause)) kept.push(clause);
    }
    if (kept.length || !line.trim()) wanted.push(kept.join(' '));
  }
  return { wanted: wanted.join('\n'), excluded };
}

/** The subject without excluded and purely describing clauses; topics and UI are chosen from this. */
export const changeText = (subject: string): string => split(subject).wanted;

const ONLY_DOCS = /\b(ausschließlich|nur)\b[^.\n]{0,30}\b(dokumentation\w*|doku\w*)|\b(only|exclusively)\b[^.\n]{0,30}\bdocumentation\b|\bdocumentation\b[^.\n]{0,15}\bonly\b/i;
const BUILDING = /\b(implementieren|implement|codeunit|erstellen|create)\b/i;

export function isDocumentationOnly(title: string, subject: string): boolean {
  return ONLY_DOCS.test(subject) || (/dokumentation|documentation|readme/i.test(title) && !BUILDING.test(subject));
}

const ONLY_TICKET = /\b(ausschließlich|nur|only|solely|exclusively)\b[^.\n]{0,60}(\bticket[- ]?(workflow|abschnitt|pflege|verwaltung|status|management|section|maintenance)\w*|\b(eigenen|own) (ticket)?[- ]?(abschnitt|section))/i;
const TICKET_PART = /\bticket[- ]?(abschnitt|section|status)\w*/i;

/**
 * The work is done inside the ticket file alone: either the ticket says so, or it rules out source code as
 * well as documentation and configuration and speaks of its own section.
 */
export function isTicketMaintenance(title: string, subject: string): boolean {
  const { wanted, excluded } = split(subject);
  if (BUILDING.test(wanted)) return false;
  const out = excluded.join('\n');
  return ONLY_TICKET.test(`${title}\n${wanted}`) ||
    (TICKET_PART.test(wanted) && /quellcode|source code|\bcode\b/i.test(out) && /dokumentation|documentation|konfiguration|configuration/i.test(out));
}

/** Parts of a user interface that a ticket can name, and rule out one by one. */
const PARTS: readonly RegExp[] = [/javascript|\bjs\b/i, /\bcss\b|theme|styling/i, /bridge/i, /\bui\b|\bux\b|oberfläche|user interface/i];
/** Names of a feature that lives in the interface but is as often changed only in its AL code. */
const FEATURE = /dashboard|cockpit|control ?add-?in|dialog|drill-?down|diagramm/i;

const excludedParts = (excluded: readonly string[]): readonly RegExp[] => PARTS.filter(part => excluded.some(clause => part.test(clause)));

/** The ticket rules out changes to interface code. */
export const excludesUi = (subject: string): boolean => excludedParts(split(subject).excluded).length > 0;

/**
 * "Filter" alone is a matter of APIs and reports as much as of a user interface, so it is no sign. Once a
 * part of the interface is ruled out, naming the feature is no sign either: only another part that is
 * asked for counts.
 */
export function asksForUi(title: string, subject: string): boolean {
  if (isDocumentationOnly(title, subject) || isTicketMaintenance(title, subject)) return false;
  const { wanted, excluded } = split(subject);
  const out = excludedParts(excluded), text = `${title}\n${wanted}`;
  return PARTS.some(part => !out.includes(part) && part.test(wanted)) || (!out.length && FEATURE.test(text));
}
