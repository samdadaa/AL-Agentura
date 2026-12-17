import { TemplateManifest } from './templateModels';
import { validateManifest } from './manifestValidation';
import { array, fail, pathKey, string, validatePathSegment } from './templateValidation';
import { L } from './locale';

export interface StructureOptions {
  readonly profile: 'standard' | 'modular';
  readonly modules?: readonly string[];
  /** Subset of the selected manifest's declared AL object types. */
  readonly objectTypes?: readonly string[];
}

export function objectTypesFromManifest(value: TemplateManifest): readonly string[] {
  const manifest = validateManifest(value);
  const modular = manifest.id === 'al-modular';
  if (!modular && manifest.id !== 'al-standard') fail('schema', L('Strukturprofil muss al-standard oder al-modular sein.', 'The structure profile must be al-standard or al-modular.'));
  return manifest.entries.map(entry => {
    const prefix = modular ? 'src/{{MODULES}}/' : 'src/';
    if (entry.kind !== 'directory' || !entry.target.startsWith(prefix) || entry.optional !== undefined || entry.condition ||
        (modular ? entry.repeatFor !== 'MODULES' : entry.repeatFor !== undefined)) {
      fail('schema', L('Strukturprofil darf nur deklarierte Objektordner enthalten.', 'The structure profile may only contain declared object folders.'));
    }
    const type = entry.target.slice(prefix.length);
    validatePathSegment(type);
    return type;
  });
}

/** Keep the first explicit spelling; never trim, rename or repair a module. */
export function normalizeModules(names: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  return array(names, L('Modul-/Objekttypnamen', 'Module/object type names')).map(value => string(value, L('Modul-/Objekttypname', 'Module/object type name'))).filter(name => {
    validatePathSegment(name);
    const key = pathKey(name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
