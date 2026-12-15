import { ArchitectureSpec, slug, validateSpec } from './spec';

/** Standard and Modular are preselections of the one engine, editable before anything is written. */
export function standardSpec(name: string): ArchitectureSpec {
  return validateSpec({ schemaVersion: 1, name, layout: 'by-object-type', objectTypes: ['Tables', 'Pages', 'Codeunits', 'PermissionSets'] });
}

export function modularSpec(name: string, modules: readonly string[]): ArchitectureSpec {
  if (!modules.length) return validateSpec({ schemaVersion: 1, name, layout: 'modular' });
  return validateSpec({ schemaVersion: 1, name, layout: 'modular', modules: modules.map(module => ({
    id: slug(module), name: module, layout: 'by-object-type', objectTypes: ['Tables', 'Pages', 'Codeunits'] })) });
}
