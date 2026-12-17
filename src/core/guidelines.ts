/** The versioned AL rule library shipped with the extension and copied into every AL project. */
export const GUIDELINE_VERSION = '1.1';
export const GUIDELINE_IDS = ['AL_STANDARD.md', 'al/CODE_STYLE.md', 'al/ARCHITECTURE.md', 'al/PERFORMANCE.md', 'al/EVENTS.md', 'al/ERROR_HANDLING.md',
  'al/TESTING.md', 'al/SECURITY.md', 'al/DATA_UPGRADE.md', 'al/UI_TEXT.md', 'al/ANALYZERS.md', 'al/INTEGRATION.md'] as const;
export const guidelinePath = (id: string) => `docs/engineering/${id}`;
export const AL_STANDARD_PATH = guidelinePath('AL_STANDARD.md');

/**
 * Per topic: words that make it mandatory, words that only make it a candidate, and when to open a candidate.
 * A new field or page must not drag in posting, upgrade or performance rules.
 */
const TOPICS: readonly (readonly [string, RegExp, RegExp | undefined, string])[] = [
  ['al/CODE_STYLE.md', /benennung|namenskonvention|code.?style/i, /neues? objekt|umbenenn|extension|erweiterung/i, 'beim Anlegen oder Umbenennen von Objekten'],
  ['al/ARCHITECTURE.md', /architektur|refactor|umstruktur|neues modul/i, /neues? objekt|modul|abhängigkeit/i, 'bei neuen Modulen, Schnittstellen oder Abhängigkeiten'],
  ['al/PERFORMANCE.md', /performance|langsam|schneller|große? (daten|mengen)|massen/i, /schleife|loop|findset|calcfields|setloadfields|abfrage|query|report|liste|filter/i, 'bei Schleifen, Abfragen oder großen Datenmengen'],
  ['al/EVENTS.md', /event|subscriber|publisher|ishandled|trigger|standard(prozess|code)|buch|posting|übernehm|übernahme|beleg/i, /erweiter/i, 'sobald Events oder Subscriber angefasst werden'],
  ['al/ERROR_HANDLING.md', /commit|transaktion|rollback|tryfunction|job ?queue|buch|posting/i, /fehler|error|exception|validier|prüfung|import/i, 'bei Validierungen, Fehlerbehandlung oder Commit'],
  ['al/TESTING.md', /\btests?\b|testing|regression/i, /abnahme|akzeptanz/i, 'beim Schreiben von Tests'],
  ['al/SECURITY.md', /berechtig|permission|sicherheit|security|mandant|datenschutz|secret|token|passwort|authent|\bapi\b|http/i, /import|rolle|extern/i, 'bei Rechten, Rollen oder externen Daten'],
  ['al/DATA_UPGRADE.md', /buch|posting|ledger|posten|upgrade|migration|obsolete|stornier|rundung/i, /tabelle|table|datenmodell|feld|beleg/i, 'bei Änderungen an vorhandenen Feldern, Datentypen, Schlüsseln oder gebuchten Daten'],
  ['al/UI_TEXT.md', /caption|tooltip|übersetz|translation|sprache/i, /seite|page|karte|oberfläche|\bui\b|label|aktion|dialog|feld/i, 'bei neuen sichtbaren Texten'],
  ['al/ANALYZERS.md', /analy[sz]er|cop\b|codecop|appsource|release|veröffentlich/i, undefined, 'bei Analyzer-Meldungen'],
  ['al/INTEGRATION.md', /\bapi\b|schnittstelle|integration|webhook|http|odata|soap|rest\b/i, /import|export/i, 'bei Import, Export oder Schnittstellen']
];

export interface TopicChoice { readonly required: readonly string[]; readonly optional: readonly { readonly path: string; readonly when: string }[] }

export function guidelineSelection(ticketText: string): TopicChoice {
  return {
    required: TOPICS.filter(([, strong]) => strong.test(ticketText)).map(([id]) => guidelinePath(id)),
    optional: TOPICS.filter(([, strong, weak]) => !strong.test(ticketText) && weak?.test(ticketText)).map(([id, , , when]) => ({ path: guidelinePath(id), when }))
  };
}

/** The topics a ticket makes mandatory. */
export function relevantGuidelines(ticketText: string): readonly string[] {
  return guidelineSelection(ticketText).required;
}
