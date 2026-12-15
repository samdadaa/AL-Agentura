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

/** undefined = start over or nothing stored; cancelling the question also starts nothing. */
export async function offerDraft(state: vscode.Memento, name: string): Promise<{ spec?: ArchitectureSpec } | undefined> {
  const stored = state.get<{ spec?: { name?: string } }>(DRAFT_KEY);
  const spec = readDraft(stored, name, Date.now());
  if (!spec) return {};
  const choice = await vscode.window.showQuickPick([
    { label: 'Letzten Entwurf fortsetzen', description: `Eingaben zu „${stored?.spec?.name ?? name}“`, resume: true },
    { label: 'Neu beginnen', resume: false }
  ], { title: 'Architektur: nicht abgeschlossener Entwurf', ignoreFocusOut: true });
  if (!choice) return undefined;
  return choice.resume ? { spec } : {};
}
