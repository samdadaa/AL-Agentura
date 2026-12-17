import { NewProjectDraft, validateProjectName } from '../newProject';
import { pathKey, unique } from '../templateValidation';
import { ArchitectureTemplates, composeArchitecture } from './generate';
import { orderEntries } from './planner';
import { ArchitectureSpec } from './spec';
import { L } from '../locale';

/** App folders are their own roots; hiding them in the project root avoids showing everything twice. */
export function workspaceContent(spec: ArchitectureSpec, folders: readonly { readonly name?: string; readonly path: string }[]): string {
  const hidden = spec.apps.length > 1 ? Object.fromEntries(spec.apps.map(app => [app.path, true])) : undefined;
  return JSON.stringify({ folders, ...(hidden ? { settings: { 'files.exclude': hidden } } : {}), extensions: { recommendations: ['ms-dynamics-smb.al'] } }, null, 2) + '\n';
}

/** Same draft shape as the V1 quick profiles, so preview and writer are shared. */
export function createArchitectureDraft(spec: ArchitectureSpec, templates: ArchitectureTemplates, gitignore: string): NewProjectDraft {
  validateProjectName(spec.name);
  const layout = composeArchitecture(spec, templates, gitignore);
  const workspaceFile = `${spec.name}.code-workspace`;
  const folders = spec.apps.length > 1
    ? [...spec.apps.map(app => ({ name: app.name, path: app.path })), { name: L(`${spec.name} (Projekt)`, `${spec.name} (project)`), path: '.' }]
    : [{ path: '.' }];
  const entries = orderEntries({ directories: layout.directories, files: [...layout.files, { path: workspaceFile, content: workspaceContent(spec, folders) }] });
  unique(entries.map(entry => pathKey(entry.path)), L('Architekturziele', 'Architecture targets'));
  return {
    rootUri: '', name: spec.name, workspaceFile, profileId: `architecture-${spec.layout}`,
    manifests: [{ id: 'architecture', version: templates.version }],
    operations: entries.map(entry => ({ entryId: entry.path, relativePath: entry.path, kind: entry.kind, action: 'create' as const,
      reason: L('Aus der Architektur-Spezifikation abgeleitet.', 'Derived from the architecture specification.'), ...(entry.content !== undefined ? { content: entry.content } : {}) }))
  };
}
