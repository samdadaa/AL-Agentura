import { L } from './locale';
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
  ['al/CODE_STYLE.md', /benennung|namenskonvention|naming|code.?style/i, /neues? objekt|new object|umbenenn|renam|extension|erweiterung/i, L('beim Anlegen oder Umbenennen von Objekten', 'when creating or renaming objects')],
  ['al/ARCHITECTURE.md', /architektur|architecture|refactor|umstruktur|restructur|neues modul|new module/i, /neues? objekt|new object|modul|abhängigkeit|dependenc/i, L('bei neuen Modulen, Schnittstellen oder Abhängigkeiten', 'for new modules, interfaces or dependencies')],
  ['al/PERFORMANCE.md', /performance|langsam|slow|schneller|faster|große? (daten|mengen)|large (data|volume)|massen|bulk/i, /schleife|loop|findset|calcfields|setloadfields|abfrage|query|report|liste|filter/i, L('bei Schleifen, Abfragen oder großen Datenmengen', 'for loops, queries or large data volumes')],
  ['al/EVENTS.md', /event|subscriber|publisher|ishandled|trigger|standard.?(prozess|process|code)|buch|posting|post(ed)? |übernehm|übernahme|take over|transfer|beleg|document/i, /erweiter|extend/i, L('sobald Events oder Subscriber angefasst werden', 'as soon as events or subscribers are touched')],
  ['al/ERROR_HANDLING.md', /commit|transaktion|rollback|tryfunction|job ?queue|buch|posting/i, /fehler|error|exception|validier|validat|prüfung|check|import/i, L('bei Validierungen, Fehlerbehandlung oder Commit', 'for validations, error handling or Commit')],
  ['al/TESTING.md', /\btests?\b|testing|regression/i, /abnahme|akzeptanz|acceptance/i, L('beim Schreiben von Tests', 'when writing tests')],
  ['al/SECURITY.md', /berechtig|permission|sicherheit|security|mandant|tenant|datenschutz|privacy|data protection|secret|token|passwort|password|authent|\bapi\b|http/i, /import|rolle|role|extern/i, L('bei Rechten, Rollen oder externen Daten', 'for permissions, roles or external data')],
  ['al/DATA_UPGRADE.md', /buch|posting|ledger|posten|upgrade|migration|obsolete|stornier|revers|rundung|rounding/i, /tabelle|table|datenmodell|data model|feld|field|beleg|document/i, L('bei Änderungen an vorhandenen Feldern, Datentypen, Schlüsseln oder gebuchten Daten', 'for changes to existing fields, data types, keys or posted data')],
  ['al/UI_TEXT.md', /caption|tooltip|übersetz|translat|sprache|language/i, /seite|page|karte|\bcard\b|oberfläche|user interface|\bui\b|label|aktion|action|dialog|feld|field/i, L('bei neuen sichtbaren Texten', 'for new visible texts')],
  ['al/ANALYZERS.md', /analy[sz]er|cop\b|codecop|appsource|release|veröffentlich/i, undefined, L('bei Analyzer-Meldungen', 'for analyzer messages')],
  ['al/INTEGRATION.md', /\bapi\b|schnittstelle|interface|integration|webhook|http|odata|soap|rest\b/i, /import|export/i, L('bei Import, Export oder Schnittstellen', 'for import, export or interfaces')]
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
