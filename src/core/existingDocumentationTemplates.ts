import { fields, object, parseJsonData, schemaVersion, tokens, unique, fail } from './templateValidation';
import { L } from './locale';

export const EXISTING_DOCUMENT_TOKENS = {
  module: ['MODULE_NAME', 'MODULE_PATH', 'MODULE_SOURCES', 'MODULE_FILES'],
  index: ['MODULE_ROWS', 'TOTAL_AL_FILES'], discovery: ['DISCOVERY_ENTRIES'],
  gaps: ['APP_JSON_STATUS', 'ISSUES'], initialization: [], project: ['OBSERVED_APP_JSON'], 'getting-started': []
} as const;
export type ExistingDocumentId = keyof typeof EXISTING_DOCUMENT_TOKENS;
export interface ExistingDocumentationTemplates {
  readonly version: '1.0.0';
  readonly contents: Readonly<Record<ExistingDocumentId, string>>;
}

export function loadExistingDocumentationTemplates(versionText: string, contents: Readonly<Record<string, string>>): ExistingDocumentationTemplates {
  const version = object(parseJsonData(versionText, L('Bestandsdokumentation-Version', 'Existing documentation version')), L('Bestandsdokumentation-Version', 'Existing documentation version'));
  fields(version, ['schemaVersion', 'version'], L('Bestandsdokumentation-Version', 'Existing documentation version'));
  schemaVersion(version.schemaVersion);
  if (version.version !== '1.0.0') fail('version', L('Nicht unterstützte Bestandsdokumentation-Version.', 'Unsupported version of the existing-project documentation.'));
  const ids = Object.keys(EXISTING_DOCUMENT_TOKENS) as ExistingDocumentId[];
  if (Object.keys(contents).length !== ids.length || ids.some(id => !Object.hasOwn(contents, id))) fail('schema', L('Bestandsdokumentation unvollständig.', 'Existing-project documentation incomplete.'));
  for (const id of ids) {
    const source = contents[id];
    if (typeof source !== 'string' || !source.trim()) fail('schema', L('Leere Bestandsdokumentation.', 'Empty existing documentation.'));
    const found = [...new Set(tokens(source))];
    const required: readonly string[] = EXISTING_DOCUMENT_TOKENS[id];
    if (found.length !== required.length || found.some(token => !required.includes(token))) fail('token', L('Unbekannter oder fehlender Platzhalter in Bestandsdokumentation.', 'Unknown or missing placeholder in existing-project documentation.'));
  }
  return { version: '1.0.0', contents: contents as Readonly<Record<ExistingDocumentId, string>> };
}

/** A single literal substitution pass: workspace metadata cannot introduce executable templates. */
export function renderExistingDocument(templates: ExistingDocumentationTemplates, id: ExistingDocumentId, values: Readonly<Record<string, string>> = {}): string {
  const required: readonly string[] = EXISTING_DOCUMENT_TOKENS[id];
  unique(Object.keys(values), L('Dokumentvariablen', 'Document variables'));
  if (Object.keys(values).length !== required.length || required.some(token => typeof values[token] !== 'string')) fail('token', L('Dokumentvariablen unvollständig.', 'Document variables incomplete.'));
  return templates.contents[id].replace(/\{\{([A-Z_]+)\}\}/g, (_, token: string) => values[token]);
}
