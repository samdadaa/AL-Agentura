/** Which optional documents carry something an agent cannot get elsewhere. */
import { contentHash, GENERATED_MARKER } from '../architecture/generate';
import { ArchitectureSpec } from '../architecture/spec';

const PLACEHOLDER = /_Offen|_Open|_Keine Beschreibung|_No description|_Verantwortung offen|_Responsibility open|\|\s*(offen|open)\s*\|/i;

/**
 * A generated document that nobody has edited and that still consists of open placeholders is left out.
 * As soon as a person changes it, or the specification holds real statements, it is named again.
 */
export function carriesNothing(path: string, content: string, spec?: ArchitectureSpec): boolean {
  const normalized = content.replace(/\r\n/g, '\n');
  const marker = GENERATED_MARKER.exec(normalized);
  if (!marker || contentHash(normalized.slice(marker[0].length)) !== marker[1]) return false;
  // The quality document repeats the gate list of the harness.
  if (path === 'docs/QUALITY.md') return true;
  const stated = !!spec && !!(spec.goal || spec.description || spec.processes.length || spec.interfaces.length || spec.decisions.length);
  return !stated && PLACEHOLDER.test(normalized);
}
