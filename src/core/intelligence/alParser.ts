import { L } from '../locale';
/** Best-effort header parser. Reports what the text shows; no semantics. */
export interface AlObject {
  readonly type: string;
  readonly id?: number;
  readonly name: string;
  readonly extends?: string;
  readonly line: number;
}
export interface AlAddIn { readonly resources: readonly string[]; readonly name: string; readonly line: number; }
export interface AlParseResult {
  readonly objects: readonly AlObject[];
  readonly addIns: readonly AlAddIn[];
  readonly uncertainties: readonly string[];
}

const TYPES = ['table', 'tableextension', 'page', 'pageextension', 'pagecustomization', 'codeunit', 'report', 'reportextension', 'query', 'xmlport',
  'enum', 'enumextension', 'interface', 'permissionset', 'permissionsetextension', 'profile', 'controladdin', 'entitlement', 'dotnet'];
const NAME = '("[^"\\n]*"|[A-Za-z_]\\w*)';
const HEADER = new RegExp(`^[ \\t]*(${TYPES.join('|')})\\b(?:[ \\t]+(\\d+))?(?:[ \\t]+${NAME})?(?:\\s+(?:extends|customizes)\\s+${NAME})?`, 'gim');
const unquote = (value: string) => value.replace(/^"|"$/g, '');

/** Blank comments and string contents but keep line numbers and quoted identifiers. */
export function neutralize(source: string): { code: string; unterminated: boolean } {
  let unterminated = false;
  const code = source.replace(/"[^"\n]*"|'(?:[^'\n]|'')*'|\/\/[^\n]*|\/\*[\s\S]*?(\*\/|$)/g, (match, end) => {
    if (match.startsWith('"')) return match;
    if (match.startsWith("'")) return "''";
    if (match.startsWith('/*') && end !== '*/') unterminated = true;
    return match.replace(/[^\n]/g, ' ');
  });
  return { code, unterminated };
}

export function parseAl(source: string): AlParseResult {
  const { code, unterminated } = neutralize(source.replace(/^﻿/, ''));
  const uncertainties: string[] = [];
  if (unterminated) uncertainties.push(L('Nicht geschlossener Blockkommentar.', 'Unclosed block comment.'));
  const bare = code.replace(/"[^"\n]*"/g, '""');
  if (bare.split('{').length !== bare.split('}').length) uncertainties.push(L('Klammern sind unausgeglichen; Datei möglicherweise unvollständig.', 'Brackets are unbalanced; the file may be incomplete.'));
  if (/^[ \t]*#(if|else|endif)\b/im.test(code)) uncertainties.push(L('Präprozessorzweige nicht ausgewertet.', 'Preprocessor branches not evaluated.'));
  const objects: AlObject[] = [], addIns: AlAddIn[] = [];
  // `page "X" = X,` inside a permission list names an object, it does not declare one.
  const headers = [...code.matchAll(HEADER)].filter(match => (match[2] !== undefined || match[3] !== undefined) &&
    !/^[ \t]*=/.test(code.slice(match.index + match[0].length)));
  for (const match of headers) {
    const type = match[1].toLowerCase(), line = code.slice(0, match.index).split('\n').length;
    if (!match[3]) { uncertainties.push(L(`Zeile ${line}: ${type} ohne lesbaren Namen.`, `Line ${line}: ${type} without a readable name.`)); continue; }
    const name = unquote(match[3]);
    objects.push({ type, name, line, ...(match[2] !== undefined ? { id: Number(match[2]) } : {}), ...(match[4] ? { extends: unquote(match[4]) } : {}) });
    if (type === 'controladdin') {
      // Resource paths are string literals, so read them from the original text of this object.
      const rest = source.split('\n').slice(line - 1).join('\n');
      const resources = [...rest.matchAll(/^[ \t]*(?:Scripts|StartupScript|StyleSheets|RecreateScript|RefreshScript|Images)\s*=\s*([^;]+);/gim)]
        .flatMap(item => [...item[1].matchAll(/'((?:[^']|'')*)'/g)].map(path => path[1].replace(/''/g, "'")));
      addIns.push({ name, line, resources });
    }
  }
  if (!headers.length && code.trim()) uncertainties.push(L('Kein AL-Objektkopf erkannt.', 'No AL object header recognised.'));
  return { objects, addIns, uncertainties };
}
