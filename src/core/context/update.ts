/** Which documents may be updated, and how. User content is never replaced. */
import { AL_STANDARD_PATH } from '../guidelines';
import { PlannedFile } from '../architecture/planner';
import { detectDrift, DocumentState } from './drift';
import { L, Language, language, withLanguage } from '../locale';

export type UpdateAction = 'replace' | 'create' | 'append' | 'conflict' | 'keep';
export interface DocumentUpdate {
  readonly path: string;
  readonly state: DocumentState;
  readonly action: UpdateAction;
  readonly reason: string;
  /** Never preselected: the user picks it after comparing. */
  readonly optIn?: boolean;
  /** Content the preview was based on; undefined = the file did not exist. */
  readonly before?: string;
  /** Content to write (replace, create, append) or the proposal to compare (conflict). */
  readonly after?: string;
}

export const BLOCK_START = '<!-- al-agentura:block al-standard -->';
export const agentBlock = () => [BLOCK_START, L('## AL-Entwicklungsregeln (ergänzt von AL Agentura)', '## AL development rules (added by AL Agentura)'),
  L(`Vor jeder Änderung an AL-Code \`${AL_STANDARD_PATH}\` und die dort für das Thema genannten Dateien lesen.`, `Before every change to AL code read \`${AL_STANDARD_PATH}\` and the files it names for the topic.`),
  L('Regeln weiter oben in dieser Datei behalten Vorrang; Widersprüche im Ticket benennen.', 'Rules further up in this file keep priority; name contradictions in the ticket.'), '<!-- /al-agentura:block -->', ''].join('\n');

export function planDocumentUpdates(expected: readonly PlannedFile[], actual: Readonly<Record<string, string | undefined>>, spoken: Language = language()): readonly DocumentUpdate[] {
  const wanted = new Map(expected.map(file => [file.path, file.content]));
  const updates: DocumentUpdate[] = detectDrift(expected, actual).map(({ path, state }) => {
    const before = actual[path], after = wanted.get(path)!;
    const base = { path, state, ...(before !== undefined ? { before } : {}) };
    switch (state) {
      case 'stale': return { ...base, action: 'replace', after, reason: L('Erzeugt, seitdem unverändert; der Projektstand hat sich geändert.', 'Generated and unchanged since; the project has changed.') };
      case 'missing': return { ...base, action: 'create', after, reason: L('Fehlt.', 'Missing.') };
      case 'edited': return before === after ? { ...base, action: 'keep', reason: L('Aktuell.', 'Up to date.') }
        : { ...base, action: 'conflict', after, reason: L('Von Hand geändert: nur vergleichen und selbst übernehmen.', 'Edited by hand: compare only and take over yourself.') };
      case 'unmanaged': return { ...base, action: 'keep', reason: L('Eigene Datei; bleibt unverändert.', 'Own file; stays unchanged.') };
      default: return { ...base, action: 'keep', reason: L('Aktuell.', 'Up to date.') };
    }
  });
  // A hand-written AGENTS.md keeps its content; only a clearly delimited pointer to the rules is offered.
  const agents = actual['AGENTS.md'];
  const standard = actual[AL_STANDARD_PATH] !== undefined || wanted.has(AL_STANDARD_PATH);
  if (standard && agents !== undefined && !agents.includes('AL_STANDARD.md') && !agents.includes(BLOCK_START)) {
    const replaced = updates.find(item => item.path === 'AGENTS.md' && item.action === 'replace');
    if (!replaced) {
      const block: DocumentUpdate = { path: 'AGENTS.md', state: 'unmanaged', action: 'append', before: agents,
        after: `${agents}${agents.endsWith('\n') ? '' : '\n'}\n${withLanguage(spoken, agentBlock)}`, reason: L('Verweist nicht auf die AL-Regeln; ein markierter Abschnitt wird angehängt.', 'Does not refer to the AL rules; a marked section is appended.') };
      return [...updates.filter(item => item.path !== 'AGENTS.md'), block];
    }
  }
  return updates;
}
