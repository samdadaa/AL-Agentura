import { contentHash, GENERATED_MARKER } from '../architecture/generate';
import { PlannedFile } from '../architecture/planner';

export type DocumentState = 'current' | 'stale' | 'edited' | 'missing' | 'unmanaged';
export interface DocumentDrift { readonly path: string; readonly state: DocumentState; }

/**
 * Compares documentation on disk with what the current spec would generate.
 * Edited or unmanaged files are never proposed for replacement.
 */
export function detectDrift(expected: readonly PlannedFile[], actual: Readonly<Record<string, string | undefined>>): readonly DocumentDrift[] {
  return expected.filter(file => file.path.endsWith('.md')).map(file => {
    const found = actual[file.path];
    if (found === undefined) return { path: file.path, state: 'missing' as const };
    const normalized = found.replace(/\r\n/g, '\n');
    const marker = GENERATED_MARKER.exec(normalized);
    if (!marker) return { path: file.path, state: 'unmanaged' as const };
    if (contentHash(normalized.slice(marker[0].length)) !== marker[1]) return { path: file.path, state: 'edited' as const };
    return { path: file.path, state: normalized === file.content ? 'current' as const : 'stale' as const };
  });
}

/** Changes of these inputs make a previously built context package outdated. */
export function inputFingerprint(inputs: Readonly<Record<string, string>>): string {
  return contentHash(Object.keys(inputs).sort().map(key => `${key}\0${inputs[key]}`).join('\0'));
}
