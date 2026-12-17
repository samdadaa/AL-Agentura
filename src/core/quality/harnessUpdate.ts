/**
 * Which generated harness files of an existing project may be updated. Pure. A file is replaced only when
 * it is provably as generated; project configuration is only ever extended, never replaced.
 */
import { createHash } from 'node:crypto';
import { PlannedFile } from '../architecture/planner';
import { DocumentUpdate } from '../context/update';
import { L } from '../locale';
import { Gate } from './gates';

export const HARNESS_CONFIG = 'harness/harness.config.json';
const RUNNER = 'harness/run.mjs', README = 'harness/README.md';

/**
 * Runner and README as earlier versions shipped them, before generated harness files carried a marker
 * (SHA-256, line ends as LF, runner language set to German).
 */
const SHIPPED: Readonly<Record<string, readonly string[]>> = {
  [RUNNER]: ['5a1998ba1077979ba98207592517609a1b0217696d4b947aa5e0d9db47102248', 'eaba3ff028cd1b0fb1a37ed4b01211825b406fc7ec3cb01675a1f544a63acc65',
    'e5ffa2331282b2123109a81deeb66326727cf4dcf1d6666d7bd4223d76e14171', 'a363c81417e460a0809a1af32f6c7403738430880f942fd0a25b3d4493a51cb7',
    '2235a0fef258161d69d77006bf9934c3995a28f344210278c2455957ca4593fa'],
  [README]: ['f41083864ec418c3364bae885e52c2f22a926061f6c02ddb40bc5cba44bfea82', '7231c53ef792daed419e05e36470f6d6bfe3d26f43e0d16d453bd627a0e76750',
    '9ee2e9c6867e7bb4ca5be7a5f9a9aca2d434a55ffa45dd4562a77953599a5fed', '26013c677226814a728e19c98d6b82279f965127e6ea5dd414eb12aa986d7df9',
    '8c4cd3b5b595b5a1045a65050cf13ecefe3f4931a4bcc22c35b476667fa03e7c']
};

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const lf = (text: string) => text.replace(/\r\n/g, '\n');
const RUNNER_MARKER = /^\/\/ al-agentura:generated hash=([0-9a-f]{16})\n/m;
const DOC_MARKER = /^<!-- al-agentura:generated hash=([0-9a-f]{16}) -->\n/;

/** Records what was generated; the runner keeps its shebang in the first line. */
export function markRunner(source: string): string {
  const body = lf(source), end = body.indexOf('\n') + 1;
  return `${body.slice(0, end)}// al-agentura:generated hash=${sha(body).slice(0, 16)}\n${body.slice(end)}`;
}

function untouched(path: string, text: string): boolean {
  const body = lf(text), marker = (path === RUNNER ? RUNNER_MARKER : DOC_MARKER).exec(body);
  if (marker) return sha(body.replace(marker[0], '')).slice(0, 16) === marker[1];
  return SHIPPED[path]?.includes(sha(body.replace(/const DEFAULT_LANGUAGE = '(de|en)';/, "const DEFAULT_LANGUAGE = 'de';"))) ?? false;
}

/** A gate apart from its wording and its applicability rule, in any key order. */
function substance(gate: Gate): string {
  const rest = Object.entries(gate).filter(([key]) => !['title', 'hint', 'appliesTo'].includes(key));
  return JSON.stringify(rest.sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Gates still as generated that lack a rule the current version gives them. Gates the project changed,
 * added or removed stay exactly as they are.
 */
export function extendConfig(actual: string, expected: string): { readonly content: string; readonly gates: readonly string[] } | undefined {
  try {
    const config = JSON.parse(actual.replace(/^\uFEFF/, '')) as { gates: Gate[] };
    const generated = new Map((JSON.parse(expected) as { gates: Gate[] }).gates.map(gate => [gate.id, gate]));
    const extended: string[] = [];
    const gates = config.gates.map(gate => {
      const current = generated.get(gate.id);
      if (!current?.appliesTo || 'appliesTo' in gate || substance(gate) !== substance(current)) return gate;
      extended.push(gate.id);
      return { ...gate, appliesTo: current.appliesTo };
    });
    return extended.length ? { content: JSON.stringify({ ...config, gates }, null, 2) + '\n', gates: extended } : undefined;
  } catch { return undefined; }
}

/** Nothing for a project without harness. Every entry has to be chosen by hand. */
export function planHarnessUpdates(expected: readonly PlannedFile[], actual: Readonly<Record<string, string | undefined>>): readonly DocumentUpdate[] {
  const config = actual[HARNESS_CONFIG];
  if (config === undefined) return [];
  const wanted = new Map(expected.map(file => [file.path, file.content]));
  const updates: DocumentUpdate[] = [];
  for (const path of [RUNNER, README]) {
    const after = wanted.get(path), before = actual[path];
    if (after === undefined) continue;
    if (before === undefined) updates.push({ path, state: 'missing', action: 'create', after, optIn: true, reason: L('Fehlt.', 'Missing.') });
    else if (lf(before) === lf(after)) updates.push({ path, state: 'current', action: 'keep', before, reason: L('Aktuell.', 'Up to date.') });
    else if (untouched(path, before)) updates.push({ path, state: 'stale', action: 'replace', before, after, optIn: true,
      reason: L('Harness-Datei unverändert wie erzeugt; eine neuere Fassung liegt vor.', 'Harness file unchanged as generated; a newer version is available.') });
    else updates.push({ path, state: 'edited', action: 'conflict', before, after, reason: L('Von Hand geändert: nur vergleichen und selbst übernehmen.', 'Edited by hand: compare only and take over yourself.') });
  }
  const extended = wanted.has(HARNESS_CONFIG) ? extendConfig(config, wanted.get(HARNESS_CONFIG)!) : undefined;
  if (extended) updates.push({ path: HARNESS_CONFIG, state: 'stale', action: 'replace', before: config, after: extended.content, optIn: true,
    reason: L(`Ergänzt nur die Anwendbarkeitsregel (appliesTo) für: ${extended.gates.join(', ')}. Eigene Gates, Befehle und Tests bleiben. Nicht markieren, wenn die Regel bewusst entfernt wurde.`,
      `Adds only the applicability rule (appliesTo) for: ${extended.gates.join(', ')}. Own gates, commands and tests stay. Do not select it if the rule was removed on purpose.`) });
  return updates;
}
