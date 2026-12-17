import { randomUUID } from 'node:crypto';
import { NewProjectError } from './newProject';
import { L } from './locale';
export interface ALConfiguration {
  readonly publisher: string; readonly appName: string; readonly version: string; readonly runtime: string; readonly idFrom: number; readonly idTo: number;
  /** Minimum Business Central application/platform version and deployment target; written only when known. */
  readonly application?: string; readonly platform?: string; readonly target?: 'Cloud' | 'OnPrem';
}
/** Runtime major n belongs to BC major n + 11 (runtime 11 = BC23). Only a proposal the user confirms. */
export function proposedApplication(runtime: string): string {
  const major = Number(runtime.split('.')[0]);
  return major >= 4 ? `${major + 11}.0.0.0` : '';
}
const versionPattern = /^\d+\.\d+\.\d+\.\d+$/;
const runtimePattern = /^\d+\.\d+$/;
export function validateALConfiguration(c: ALConfiguration): void {
  for (const [key, value] of [['publisher', c.publisher], ['name', c.appName]] as const) if (!value.trim() || value.length > 120 || /[\x00-\x1f\x7f]/.test(value)) throw new NewProjectError(L(`app.json: ${key} ungültig.`, `app.json: ${key} invalid.`));
  if (!versionPattern.test(c.version)) throw new NewProjectError(L('app.json: Version muss vier numerische Teile haben.', 'app.json: version needs four numeric parts.'));
  if (!runtimePattern.test(c.runtime)) throw new NewProjectError(L('app.json: Runtime muss Major.Minor sein.', 'app.json: runtime must be Major.Minor.'));
  for (const value of [c.application, c.platform]) if (value !== undefined && !versionPattern.test(value)) throw new NewProjectError(L('app.json: application/platform müssen vier numerische Teile haben.', 'app.json: application/platform must have four numeric parts.'));
  if (c.target !== undefined && c.target !== 'Cloud' && c.target !== 'OnPrem') throw new NewProjectError(L('app.json: target muss Cloud oder OnPrem sein.', 'app.json: target must be Cloud or OnPrem.'));
  if (!Number.isSafeInteger(c.idFrom) || !Number.isSafeInteger(c.idTo) || c.idFrom < 1 || c.idTo > 2147483647 || c.idTo < c.idFrom) throw new NewProjectError(L('app.json: ID-Bereich ungültig.', 'app.json: invalid ID range.'));
}
export function generateALAppJson(c: ALConfiguration, uuid: () => string = randomUUID): string {
  validateALConfiguration(c);
  const id = uuid();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) throw new NewProjectError(L('App-ID ist keine UUID.', 'The app ID is not a UUID.'));
  return JSON.stringify({ id, name: c.appName.trim(), publisher: c.publisher.trim(), version: c.version, runtime: c.runtime, ...(c.application ? { application: c.application, platform: c.platform ?? '1.0.0.0' } : {}), ...(c.target ? { target: c.target } : {}), idRanges: [{ from: c.idFrom, to: c.idTo }], dependencies: [], features: ['NoImplicitWith', 'TranslationFile'] }, null, 2) + '\n';
}
export function validateExistingALAppJson(content: string): readonly string[] {
  let parsed: unknown;
  try { parsed = JSON.parse(content.replace(/^\uFEFF/, '')); } catch { return [L('Ungültiges JSON.', 'Invalid JSON.')]; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [L('app.json muss ein Objekt sein.', 'app.json must be an object.')];
  const a = parsed as Record<string, unknown>; const errors: string[] = [];
  for (const key of ['id', 'name', 'publisher', 'version']) if (typeof a[key] !== 'string' || !(a[key] as string).trim()) errors.push(L(`Pflichtfeld ${key} fehlt.`, `Required field ${key} is missing.`));
  if (typeof a.id === 'string' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a.id)) errors.push(L('App-ID ist keine UUID.', 'The app ID is not a UUID.'));
  if (typeof a.version === 'string' && !versionPattern.test(a.version)) errors.push(L('Version hat nicht vier Teile.', 'The version does not have four parts.'));
  if (a.runtime !== undefined && (typeof a.runtime !== 'string' || !runtimePattern.test(a.runtime))) errors.push(L('Runtime hat nicht Major.Minor-Format.', 'Runtime is not in Major.Minor format.'));
  if (a.idRanges !== undefined && (!Array.isArray(a.idRanges) || !a.idRanges.length || a.idRanges.some(r => !r || !Number.isSafeInteger(r.from) || !Number.isSafeInteger(r.to) || r.from < 1 || r.to < r.from || r.to > 2147483647))) errors.push(L('Ungültige idRanges.', 'Invalid idRanges.'));
  if (a.dependencies !== undefined && !Array.isArray(a.dependencies)) errors.push(L('dependencies muss Array sein.', 'dependencies must be an array.'));
  return errors;
}
export function generateLaunchJson(): string {
  return JSON.stringify({ version: '0.2.0', configurations: [{ name: 'Business Central Sandbox (configure environment)', type: 'al', request: 'launch', environmentType: 'Sandbox', environmentName: 'YOUR_SANDBOX_NAME', startupObjectId: 22, startupObjectType: 'Page', breakOnError: 'All', launchBrowser: true }] }, null, 2) + '\n';
}
