/** The versioned AL rule library shipped with the extension and copied into every AL project. */
export const GUIDELINE_VERSION = '1.1';
export const GUIDELINE_IDS = ['AL_STANDARD.md', 'al/CODE_STYLE.md', 'al/ARCHITECTURE.md', 'al/PERFORMANCE.md', 'al/EVENTS.md', 'al/ERROR_HANDLING.md',
  'al/TESTING.md', 'al/SECURITY.md', 'al/DATA_UPGRADE.md', 'al/UI_TEXT.md', 'al/ANALYZERS.md', 'al/INTEGRATION.md'] as const;
export const guidelinePath = (id: string) => `docs/engineering/${id}`;
export const AL_STANDARD_PATH = guidelinePath('AL_STANDARD.md');

/** Words that make a topic relevant for a ticket. Style and architecture apply to every AL change. */
const TOPICS: readonly (readonly [string, RegExp])[] = [
  ['al/PERFORMANCE.md', /performance|langsam|schnell|große? (daten|mengen)|massen|schleife|loop|findset|calcfields|setloadfields|datenbank|abfrage|query|report|liste|filter|import|export/i],
  ['al/EVENTS.md', /event|subscriber|publisher|ishandled|erweiter|standard(prozess|code)|buch|posting|trigger/i],
  ['al/ERROR_HANDLING.md', /fehler|error|exception|commit|transaktion|rollback|tryfunction|validier|prüfung|job ?queue|import|buch/i],
  ['al/TESTING.md', /\btests?\b|testing|abnahme|akzeptanz|regression/i],
  ['al/SECURITY.md', /berechtig|permission|sicherheit|security|mandant|datenschutz|secret|token|passwort|authent|api|import|http/i],
  ['al/DATA_UPGRADE.md', /buch|posting|ledger|posten|upgrade|migration|obsolete|tabelle|table|datenmodell|feld|stornier|rundung/i],
  ['al/UI_TEXT.md', /seite|page|oberfläche|\bui\b|caption|tooltip|übersetz|translation|label|sprache|aktion|dialog/i],
  ['al/ANALYZERS.md', /analy[sz]er|cop\b|codecop|appsource|pte|release|veröffentlich/i],
  ['al/INTEGRATION.md', /\bapi\b|schnittstelle|integration|webhook|http|odata|soap|rest\b|import|export/i]
];

export function relevantGuidelines(ticketText: string): readonly string[] {
  const topics = TOPICS.filter(([, pattern]) => pattern.test(ticketText)).map(([id]) => id);
  return [...new Set(['al/CODE_STYLE.md', 'al/ARCHITECTURE.md', ...topics])].map(guidelinePath);
}
