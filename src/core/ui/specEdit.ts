import { recommendFeatures } from '../architecture/recommend';
import { ArchitectureSpec, Feature, ModuleSpec, slug, validateSpec } from '../architecture/spec';
import { NewProjectError } from '../newProject';
import { TemplateValidationError } from '../templateValidation';

export function emptySpec(name: string): ArchitectureSpec { return validateSpec({ schemaVersion: 1, name }); }

/** Layout follows from what was chosen, so the label can never contradict the folders. */
export function derive(spec: ArchitectureSpec): ArchitectureSpec {
  const layout = spec.modules.length ? (spec.objectTypes.length ? 'hybrid' : 'modular') : (spec.objectTypes.length ? 'by-object-type' : 'flat');
  return { ...spec, layout };
}

export interface Edited { readonly spec: ArchitectureSpec; readonly error?: string }

/** Applies a change and validates the result; an invalid change keeps the old specification and says why. */
export function edit(current: ArchitectureSpec, change: Partial<ArchitectureSpec>): Edited {
  try { return { spec: validateSpec(derive({ ...current, ...change })) }; }
  catch (error: unknown) {
    if (!(error instanceof TemplateValidationError || error instanceof NewProjectError)) throw error;
    return { spec: current, error: error.message };
  }
}

/** Feature changes also add or remove the test app so both never disagree. */
export function withFeatures(spec: ArchitectureSpec, features: readonly Feature[]): Partial<ArchitectureSpec> {
  const chosen = features.includes('ci') && !features.includes('harness') ? [...features, 'harness' as const] : features;
  let apps = spec.apps;
  if (!chosen.includes('test-app')) {
    apps = apps.filter(app => app.role !== 'test');
    if (apps.length === 1) apps = [{ ...apps[0], path: '' }];
  }
  return { features: chosen, apps, recommended: recommendFeatures(spec.description).map(item => item.feature).filter(item => chosen.includes(item)) };
}

export const commaList = (value: string): string[] => [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))];
/** Several lines or semicolons both separate entries, so a textarea works naturally. */
export const lineList = (value: string): string[] => [...new Set(value.split(/[;\n]/).map(item => item.trim()).filter(Boolean))];

export function addModules(spec: ArchitectureSpec, names: readonly string[]): Edited {
  const added: ModuleSpec[] = names.filter(name => !spec.modules.some(module => module.name.toLowerCase() === name.toLowerCase()))
    .map(name => ({ id: slug(name), name, app: spec.apps[0].id, layout: 'flat' as const, objectTypes: [], folders: [], dependsOn: [] }));
  return edit(spec, { modules: [...spec.modules, ...added] });
}

export function updateModule(spec: ArchitectureSpec, id: string, change: Partial<ModuleSpec>): Edited {
  return edit(spec, { modules: spec.modules.map(item => (item.id === id ? { ...item, ...change } : item)) });
}

export function removeModule(spec: ArchitectureSpec, id: string): Edited {
  return edit(spec, { modules: spec.modules.filter(item => item.id !== id).map(item => ({ ...item, dependsOn: item.dependsOn.filter(key => key !== id) })) });
}

export function moveModuleUp(spec: ArchitectureSpec, id: string): Edited {
  const modules = [...spec.modules], index = modules.findIndex(item => item.id === id);
  if (index <= 0) return { spec };
  const [module] = modules.splice(index, 1);
  modules.splice(index - 1, 0, module);
  return edit(spec, { modules });
}

/** Layout of one module from the choices of the module card. */
export function setModuleLayout(spec: ArchitectureSpec, id: string, layout: ModuleSpec['layout']): Edited {
  const module = spec.modules.find(item => item.id === id);
  if (!module) return { spec };
  return updateModule(spec, id, { layout, objectTypes: layout === 'by-object-type' ? module.objectTypes : [], folders: layout === 'custom' ? module.folders : [] });
}
