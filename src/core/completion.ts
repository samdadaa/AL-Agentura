/**
 * Rules for adding AL Agentura to an AL project the user created (for example with AL: Go!).
 * The extension starts no Microsoft command and waits for none.
 */
import { createHash } from 'node:crypto';
import { parseAppJson } from '../analysis/appJson';
import { safeName } from './architecture/upgrade';
import { ArchitectureSpec, validateSpec } from './architecture/spec';

export const AL_EXTENSION_ID = 'ms-dynamics-smb.al';

export interface Placement {
  /** Relative path of the Microsoft app inside the project root; '' = it is the root. */
  readonly appPath: string;
  readonly testApp: boolean;
  readonly notes: readonly string[];
}

/** A test app must not live inside the app folder; it needs a parent that holds nothing else. */
export function placement(spec: ArchitectureSpec, folderName: string, parentHoldsOnlyApp: boolean): Placement {
  if (!spec.features.includes('test-app')) return { appPath: '', testApp: false, notes: [] };
  if (parentHoldsOnlyApp) return { appPath: folderName, testApp: true, notes: [] };
  return { appPath: '', testApp: false, notes: ['Test-App nicht angelegt: Eine Test-App muss in einem eigenen Ordner NEBEN der App liegen, nie darin (sonst kompiliert der Compiler sie in die App). Dafür ein Elternverzeichnis <Projekt> mit der App in <Projekt>/<Projekt> und der Test-App in <Projekt>/<Projekt>Test anlegen.'] };
}

/** The preview is rebuilt before writing, so the test app's ID must not change between builds. */
function derivedId(appId: string): string {
  const hex = createHash('sha256').update(`al-agentura:test:${appId.toLowerCase()}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Takes every technical value from Microsoft's app.json; nothing is asked twice or invented. */
export function completionSpec(wanted: ArchitectureSpec, appJson: string, place: Placement): ArchitectureSpec {
  const metadata = parseAppJson(appJson);
  const raw = JSON.parse(appJson.replace(/^﻿/, '')) as Record<string, unknown>;
  const range = metadata.idRanges?.[0];
  const name = safeName(metadata.name ?? wanted.name);
  const known = metadata.id && metadata.publisher && metadata.version && metadata.runtime && range;
  const al = known ? { appId: metadata.id, appName: metadata.name, publisher: metadata.publisher, version: metadata.version, runtime: metadata.runtime,
    idFrom: range.from, idTo: range.to,
    ...(typeof raw.application === 'string' ? { application: raw.application } : {}),
    ...(typeof raw.platform === 'string' ? { platform: raw.platform } : {}),
    ...(raw.target === 'Cloud' || raw.target === 'OnPrem' ? { target: raw.target } : {}) } : undefined;
  const main = { id: 'app', name, path: place.appPath, role: 'app' as const, ...(al ? { al } : {}) };
  const test = place.testApp ? [{ id: 'test', name: `${name} Test`, path: 'Test', role: 'test' as const, dependsOn: ['app'],
    // The test range continues behind the app range; both are shown in the preview.
    ...(al ? { al: { ...al, appId: derivedId(al.appId!), appName: `${name} Test`, idFrom: al.idTo + 1, idTo: al.idTo + (al.idTo - al.idFrom) + 1 } } : {}) }] : [];
  const features = wanted.features.filter(feature => place.testApp || feature !== 'test-app');
  const unknowns = [...wanted.unknowns, ...(al ? [] : ['app.json enthält nicht alle Angaben; IDs und Runtime prüfen.'])];
  return validateSpec(JSON.parse(JSON.stringify({ ...wanted, name, features, recommended: wanted.recommended.filter(feature => features.includes(feature)),
    unknowns, apps: [main, ...test], modules: wanted.modules.map(module => ({ ...module, app: 'app' })) })));
}
