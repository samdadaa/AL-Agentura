import { TemplateEntry, TemplateInputs, TemplateManifest, TemplateValue, TemplateVariable } from './templateModels';
import { array, boolean, fail, fields, id, object, pathKey, schemaVersion, string, tokens, unique, validatePathSegment, validateRelativePath, variableName } from './templateValidation';
import { L } from './locale';

function validateValue(variable: TemplateVariable, value: unknown): TemplateValue {
  switch (variable.type) {
    case 'boolean': return boolean(value, variable.name);
    case 'pathSegments': {
      const values = array(value, variable.name).map(item => string(item, variable.name));
      values.forEach(validatePathSegment);
      unique(values.map(pathKey), L('Pfadvariablen', 'Path variables'));
      return values;
    }
    case 'pathSegment': {
      const result = string(value, variable.name);
      validatePathSegment(result);
      return result;
    }
    case 'text': {
      const result = string(value, variable.name);
      if (/[\x00-\x1f\x7f-\x9f]/u.test(result)) fail('input', L('Textvariablen dürfen keine Steuerzeichen enthalten.', 'Text variables must not contain control characters.'));
      if (variable.required && !result.trim()) fail('input', L('Erforderliche Textvariable darf nicht leer sein.', 'A required text variable must not be empty.'));
      // Variable values are literals and must not introduce unresolved tokens.
      if (result.includes('{{') || result.includes('}}')) fail('token', L('Variablenwerte dürfen keine Platzhalter enthalten.', 'Variable values must not contain placeholders.'));
      return result;
    }
  }
}

function parseVariable(value: unknown): TemplateVariable {
  const data = object(value, 'Variable');
  fields(data, ['name', 'type', 'required', 'default'], 'Variable');
  const name = variableName(data.name);
  const required = boolean(data.required, 'required');
  const type = data.type;
  if (type !== 'boolean' && type !== 'text' && type !== 'pathSegment' && type !== 'pathSegments') {
    fail('schema', L('Unbekannter Variablentyp.', 'Unknown variable type.'));
  }
  const base = { name, type, required } as TemplateVariable;
  if (!Object.hasOwn(data, 'default')) return base;
  const defaultValue = validateValue(base, data.default);
  // validateValue establishes the matching discriminated default type.
  return { ...base, default: defaultValue } as TemplateVariable;
}

function validateTokens(text: string, variables: ReadonlyMap<string, TemplateVariable>, entry: TemplateEntry, path: boolean): void {
  for (const name of tokens(text)) {
    const variable = variables.get(name);
    if (!variable) fail('token', L('Unbekannter Platzhalter im Template.', 'Unknown placeholder in template.'));
    if (path && variable.type !== 'pathSegment' && variable.type !== 'pathSegments') {
      fail('token', L('Zielpfade erlauben nur Pfadvariablen.', 'Target paths only allow path variables.'));
    }
    if (variable.type === 'pathSegments' && entry.repeatFor !== name) {
      fail('token', L('Listenplatzhalter benötigen repeatFor mit derselben Variable.', 'List placeholders need repeatFor with the same variable.'));
    }
  }
}

function parseEntry(value: unknown, variables: ReadonlyMap<string, TemplateVariable>): TemplateEntry {
  const data = object(value, L('Eintrag', 'Entry'));
  const kind = data.kind;
  if (kind !== 'directory' && kind !== 'file') fail('schema', L('Eintrag: kind muss file oder directory sein.', 'Entry: kind must be file or directory.'));
  fields(data, ['id', 'kind', 'target', 'optional', 'condition', 'repeatFor', ...(kind === 'file' ? ['fileType', 'content'] : [])], L('Eintrag', 'Entry'));
  const base = { id: id(data.id, L('Eintrag-ID', 'Entry ID')), target: string(data.target, L('Zielpfad', 'Target path')),
    ...(Object.hasOwn(data, 'optional') ? { optional: boolean(data.optional, 'optional') } : {}),
    ...(Object.hasOwn(data, 'repeatFor') ? { repeatFor: variableName(data.repeatFor) } : {}) };
  let condition: TemplateEntry['condition'];
  if (Object.hasOwn(data, 'condition')) {
    const item = object(data.condition, L('Bedingung', 'Condition'));
    fields(item, ['variable', 'equals'], L('Bedingung', 'Condition'));
    condition = { variable: variableName(item.variable), equals: boolean(item.equals, 'equals') };
    if (variables.get(condition.variable)?.type !== 'boolean') fail('schema', L('Bedingungen benötigen eine deklarierte Boolean-Variable.', 'Conditions need a declared Boolean variable.'));
  }
  let entry: TemplateEntry;
  if (kind === 'file') {
    const fileType = data.fileType;
    if (fileType !== 'text' && fileType !== 'markdown' && fileType !== 'json' && fileType !== 'al') {
      fail('schema', L('Unbekannter Dateityp.', 'Unknown file type.'));
    }
    entry = { ...base, kind, fileType, content: string(data.content, L('Dateiinhalt', 'File content')), ...(condition ? { condition } : {}) };
    validateTokens(entry.content, variables, entry, false);
  } else {
    entry = { ...base, kind, ...(condition ? { condition } : {}) };
  }
  if (entry.repeatFor && variables.get(entry.repeatFor)?.type !== 'pathSegments') {
    fail('schema', L('repeatFor benötigt eine deklarierte pathSegments-Variable.', 'repeatFor needs a declared pathSegments variable.'));
  }
  validateTokens(entry.target, variables, entry, true);
  // Tokens always stand for a single path segment; substitution checks static parts now.
  validateRelativePath(entry.target.replace(/\{\{([A-Za-z][A-Za-z0-9_]{0,63})\}\}/g, 'TOKEN'));
  if (entry.repeatFor && !tokens(entry.target).includes(entry.repeatFor)) {
    fail('token', L('repeatFor muss im Zielpfad verwendet werden.', 'repeatFor must be used in the target path.'));
  }
  return entry;
}

/** Reject file ancestors as well as case-insensitive target collisions. */
function validateTargets(entries: readonly { target: string; kind: 'file' | 'directory' }[]): void {
  const targets = new Map<string, 'file' | 'directory'>();
  for (const entry of entries) {
    const key = pathKey(entry.target);
    if (targets.has(key)) fail('duplicate', L('Doppelter Zielpfad; auch Groß-/Kleinschreibung wird berücksichtigt.', 'Duplicate target path; upper/lower case is considered too.'));
    targets.set(key, entry.kind);
  }
  for (const key of targets.keys()) {
    const parts = key.split('/');
    for (let i = 1; i < parts.length; i++) {
      if (targets.get(parts.slice(0, i).join('/')) === 'file') fail('duplicate', L('Eine Datei darf kein übergeordnetes Verzeichnis eines anderen Ziels sein.', 'A file must not be a parent directory of another target.'));
    }
  }
}

export function validateManifest(value: unknown): TemplateManifest {
  const data = object(value, 'Manifest');
  schemaVersion(data.schemaVersion);
  fields(data, ['schemaVersion', 'id', 'version', 'variables', 'entries'], 'Manifest');
  const manifestId = id(data.id, 'Manifest-ID');
  const version = string(data.version, 'Manifestversion');
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) fail('version', L('Manifestversion muss MAJOR.MINOR.PATCH ohne führende Nullen sein.', 'Manifest version must be MAJOR.MINOR.PATCH without leading zeros.'));
  const variables = array(data.variables, L('Variablen', 'Variables')).map(parseVariable);
  unique(variables.map(variable => variable.name), L('Variablennamen', 'Variable names'));
  const byName = new Map(variables.map(variable => [variable.name, variable]));
  const entries = array(data.entries, L('Einträge', 'Entries')).map(entry => parseEntry(entry, byName));
  unique(entries.map(entry => entry.id), L('Eintrag-IDs', 'Entry IDs'));
  validateTargets(entries);
  return { schemaVersion: 1, id: manifestId, version, variables, entries };
}

/** Also checks fully substituted targets, even for optional/conditional entries. No writing. */
export function validateTemplateInputs(manifest: TemplateManifest, input: unknown): TemplateInputs {
  // Revalidate callers' data instead of trusting a TypeScript annotation at runtime.
  const safe = validateManifest(manifest);
  const data = object(input, L('Eingaben', 'Inputs'));
  const names = safe.variables.map(variable => variable.name);
  if (Object.keys(data).some(key => !names.includes(key))) fail('input', L('Unbekannte Eingabevariable.', 'Unknown input variable.'));
  const result: Record<string, TemplateValue> = Object.create(null) as Record<string, TemplateValue>;
  for (const variable of safe.variables) {
    const value: unknown = Object.hasOwn(data, variable.name) ? data[variable.name] : variable.default;
    if (value === undefined) {
      const referenced = safe.entries.some(entry => tokens(entry.target).includes(variable.name) ||
        (entry.kind === 'file' && tokens(entry.content).includes(variable.name)) || entry.condition?.variable === variable.name);
      if (variable.required || referenced) fail('input', L(`Variable ${variable.name}: Wert oder Default fehlt.`, `Variable ${variable.name}: value or default missing.`));
    } else {
      result[variable.name] = validateValue(variable, value);
    }
  }
  const targets: { target: string; kind: 'file' | 'directory' }[] = [];
  for (const entry of safe.entries) {
    const repetitions = entry.repeatFor ? result[entry.repeatFor] as readonly string[] : [''];
    for (const item of repetitions) {
      const target = entry.target.replace(/\{\{([A-Za-z][A-Za-z0-9_]{0,63})\}\}/g, (_match, name: string) => {
        const value = name === entry.repeatFor ? item : result[name];
        if (typeof value !== 'string') fail('input', L('Zielpfad benötigt eine Pfadvariable.', 'The target path needs a path variable.'));
        return value;
      });
      validateRelativePath(target);
      targets.push({ target, kind: entry.kind });
    }
  }
  validateTargets(targets);
  return result;
}
