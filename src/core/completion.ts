/**
 * Rules for adding AL Agentura to an AL project the user created (for example with AL: Go!).
 * The extension starts no Microsoft command and waits for none.
 */
import { createHash } from 'node:crypto';
import { parseAppJson } from '../analysis/appJson';
import { safeName } from './architecture/upgrade';
import { ArchitectureSpec, validateSpec } from './architecture/spec';
import { L } from './locale';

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
  return { appPath: '', testApp: false, notes: [L('Test-App nicht angelegt: Eine Test-App muss in einem eigenen Ordner NEBEN der App liegen, nie darin (sonst kompiliert der Compiler sie in die App). Dafür ein Elternverzeichnis <Projekt> mit der App in <Projekt>/<Projekt> und der Test-App in <Projekt>/<Projekt>Test anlegen.', 'Test app not created: a test app must lie in its own folder NEXT TO the app, never inside it (otherwise the compiler compiles it into the app). Create a parent folder <Project> with the app in <Project>/<Project> and the test app in <Project>/<Project>Test.')] };
}

/** The preview is rebuilt before writing, so the test app's ID must not change between builds. */
function derivedId(appId: string): string {
  const hex = createHash('sha256').update(`al-agentura:test:${appId.toLowerCase()}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Values the user confirms for the test app, the only app.json this extension writes. */
export interface TestAppChoices { readonly publisher: string; readonly idFrom: number; readonly idTo: number; }

/** The proposal continues behind the app range with the same width; the user may change it. */
export function proposeTestApp(appJson: string): TestAppChoices | undefined {
  const metadata = parseAppJson(appJson);
  const range = metadata.idRanges?.[0];
  if (!metadata.publisher || !range) return undefined;
  return { publisher: metadata.publisher, idFrom: range.to + 1, idTo: range.to + (range.to - range.from) + 1 };
}

/** Message for an invalid choice; undefined when it is usable. */
export function validateTestApp(choices: { readonly publisher: string; readonly idFrom: number; readonly idTo: number }, appJson: string): string | undefined {
  if (!choices.publisher.trim()) return L('Publisher eingeben.', 'Enter a publisher.');
  if (choices.publisher.trim().length > 100 || /[\u0000-\u001f]/.test(choices.publisher)) return L('Publisher: höchstens 100 Zeichen, keine Steuerzeichen.', 'Publisher: at most 100 characters, no control characters.');
  if (!Number.isInteger(choices.idFrom) || !Number.isInteger(choices.idTo)) return L('ID-Bereich: ganze Zahlen angeben.', 'ID range: enter whole numbers.');
  if (choices.idFrom < 1 || choices.idTo > 2147483647) return L('ID-Bereich: Werte zwischen 1 und 2147483647.', 'ID range: values between 1 and 2147483647.');
  if (choices.idFrom > choices.idTo) return L('ID-Bereich: „von“ darf nicht größer als „bis“ sein.', 'ID range: "from" must not be greater than "to".');
  const range = parseAppJson(appJson).idRanges?.[0];
  if (range && choices.idFrom <= range.to && choices.idTo >= range.from) return L(`ID-Bereich überschneidet sich mit dem der App (${range.from}–${range.to}).`, `The ID range overlaps with that of the app (${range.from}–${range.to}).`);
  return undefined;
}

/** Takes every technical value from Microsoft's app.json; nothing is asked twice or invented. */
export function completionSpec(wanted: ArchitectureSpec, appJson: string, place: Placement, choices?: TestAppChoices): ArchitectureSpec {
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
    ...(al ? { al: { ...al, appId: derivedId(al.appId!), appName: `${name} Test`, publisher: choices?.publisher.trim() ?? al.publisher,
      idFrom: choices?.idFrom ?? al.idTo + 1, idTo: choices?.idTo ?? al.idTo + (al.idTo - al.idFrom) + 1 } } : {}) }] : [];
  const features = wanted.features.filter(feature => place.testApp || feature !== 'test-app');
  const unknowns = [...wanted.unknowns, ...(al ? [] : [L('app.json enthält nicht alle Angaben; IDs und Runtime prüfen.', 'app.json does not contain all information; check IDs and runtime.')])];
  return validateSpec(JSON.parse(JSON.stringify({ ...wanted, name, features, recommended: wanted.recommended.filter(feature => features.includes(feature)),
    unknowns, apps: [main, ...test], modules: wanted.modules.map(module => ({ ...module, app: 'app' })) })));
}
