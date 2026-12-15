import * as vscode from 'vscode';
import { ArchitectureSpec, validateSpec } from '../core/architecture/spec';

/** Inputs of the architecture hub survive Escape, a failed preview or a window reload. */
export const DRAFT_KEY = 'alAgentura.architectureDraft.v1';
const MAX_AGE = 7 * 24 * 3600_000;

export const saveDraft = (state: vscode.Memento, spec: ArchitectureSpec) => state.update(DRAFT_KEY, { savedAt: Date.now(), spec });
export const clearDraft = (state: vscode.Memento) => state.update(DRAFT_KEY, undefined);

/** Stored data is validated again; the project name entered now wins. */
export function readDraft(value: unknown, name: string, now: number): ArchitectureSpec | undefined {
  const data = value as { savedAt?: unknown; spec?: unknown } | undefined;
  if (typeof data?.savedAt !== 'number' || now - data.savedAt > MAX_AGE) return undefined;
  try {
    const spec = validateSpec(data.spec);
    return validateSpec({ ...spec, name, apps: spec.apps.map(app => (app.name === spec.name ? { ...app, name } : app)) });
  } catch { return undefined; }
}
