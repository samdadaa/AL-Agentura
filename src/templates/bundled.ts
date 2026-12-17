import * as vscode from 'vscode';
import { EXISTING_DOCUMENT_TOKENS, ExistingDocumentationTemplates, loadExistingDocumentationTemplates } from '../core/existingDocumentationTemplates';
import { ProfileCatalog, TemplateManifest } from '../core/templateModels';
import { resolveProfile } from '../core/profileValidation';
import { loadManifest, loadProfileCatalog } from './catalog';
import { ArchitectureTemplates, TEMPLATE_FILES, templateSegments } from '../core/architecture/generate';
import { L, language, Language } from '../core/locale';

export interface BundledTemplates {
  readonly catalog: ProfileCatalog;
  readonly manifests: readonly TemplateManifest[];
  readonly gitignore: string;
  readonly existingDocs: ExistingDocumentationTemplates;
  readonly agentDocs: Readonly<Record<string, string>>;
  readonly architecture: ArchitectureTemplates;
}

export async function loadBundledTemplates(extensionUri: vscode.Uri, spoken: Language = language()): Promise<BundledTemplates> {
  const root = vscode.Uri.joinPath(extensionUri, 'resources', 'templates');
  async function read(...segments: string[]): Promise<string> {
    return new TextDecoder('utf-8', { fatal: true }).decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(root, ...segments)));
  }
  // Wording comes in two languages, manifests and the gitignore are the same for both.
  const localized = spoken === 'en' ? ['en'] : [];
  const catalog = loadProfileCatalog(await read('profiles.json'));
  const ids = [...new Set(catalog.profiles.flatMap(profile => profile.manifestIds))];
  const manifests: TemplateManifest[] = [];
  for (const id of ids) {
    const manifest = loadManifest(await read(id, 'manifest.json'));
    if (manifest.id !== id) throw new Error(L('Ausgeliefertes Manifest stimmt nicht mit Katalog überein.', 'The shipped manifest does not match the catalogue.'));
    manifests.push(manifest);
  }
  for (const profile of catalog.profiles) resolveProfile(profile.id, catalog, manifests);
  const templatePaths = [
    'AGENTS.md', 'TODO.md', 'GETTING_STARTED.md', 'README.md',
    'docs/PROJECT.md', 'docs/ARCHITECTURE.md', 'docs/CONVENTIONS.md',
    'docs/SECURITY.md', 'docs/TESTS.md', 'docs/modules/INDEX.md'
  ];
  const agentDocs: Record<string, string> = {};
  for (const path of templatePaths) {
    const content = await read(...localized, 'agent-docs', ...path.split('/'));
    if (!content.trim() || /\{\{(?!PROJECT_NAME\}\})[^{}]+\}\}/.test(content)) {
      throw new Error(L(`Unvollständige Agenten-Vorlage: ${path}`, `Incomplete agent template: ${path}`));
    }
    agentDocs[path] = content;
  }
  const existingContents: Record<string, string> = {};
  for (const id of Object.keys(EXISTING_DOCUMENT_TOKENS)) existingContents[id] = await read(...localized, 'existing-project', `${id}.md`);
  const existingDocs = loadExistingDocumentationTemplates(await read(...localized, 'existing-project', 'version.json'), existingContents);
  const files: Record<string, string> = {};
  for (const id of TEMPLATE_FILES) files[id] = await read(...templateSegments(id, spoken));
  return { catalog, manifests, gitignore: await read('al.gitignore'), agentDocs, existingDocs, architecture: { version: '1.0', files, language: spoken } };
}
