import { Feature, FEATURE_LABELS } from './spec';
import { L } from '../locale';

export interface Recommendation { readonly feature: Feature; readonly reason: string; }

// Plain keyword rules; they suggest, they do not understand the description.
const RULES: readonly (readonly [Feature, RegExp])[] = [
  ['controladdin', /control ?add-?ins?|javascript|\bjs\b|dashboard|cockpit|workspace|drag.?and.?drop/i],
  ['api', /\bapi\b|schnittstelle|integration|webservice|web service|odata/i],
  ['reports', /report|rdlc|beleg(druck|layout)|drucklayout|auswertung/i],
  ['translations', /übersetz|uebersetz|translation|mehrsprach|xliff/i],
  ['background', /job ?queue|aufgabenwarteschlange|hintergrund|background|nachtlauf/i],
  ['test-app', /test-?app|automatisierte tests|test ?codeunit/i],
  ['harness', /harness|quality gate|qualitätsprüfung|ci\/cd/i],
  ['test-data', /testdaten|test data|szenarien/i]
];

export function recommendFeatures(description: string): readonly Recommendation[] {
  return RULES.flatMap(([feature, pattern]) => {
    const match = pattern.exec(description);
    return match ? [{ feature, reason: L(`Beschreibung enthält „${match[0]}“ (${FEATURE_LABELS[feature]}). Bitte prüfen; keine inhaltliche Analyse.`, `The description contains "${match[0]}" (${FEATURE_LABELS[feature]}). Please check; no analysis of the content.`) }] : [];
  });
}
