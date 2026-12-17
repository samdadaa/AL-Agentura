import { changeText } from './intent';
import { standardObjects } from './focus';
/** Which objects a ticket is about. Text matching only; deterministic and pure. */
import { IndexedObject } from '../intelligence/index';
import { L } from '../locale';

export const MAX_RELEVANT = 15;
/** Entry points named per ticket; the rest is found from them. */
export const MAX_ENTRIES = 6;
/** A file that uses entry objects, and which ones. */
export interface RelatedFile { readonly file: string; readonly uses: readonly string[] }
/** A word that occurs in more than this share of all objects (a prefix such as "SW") says nothing. */
const COMMON = 0.2;

/** "SWFASetupPage.al" and "SW FA Setup" become the same words. */
function words(text: string): string[] {
  return text.replace(/([a-zäöü0-9])([A-ZÄÖÜ])/g, '$1 $2').replace(/([A-ZÄÖÜ]+)([A-ZÄÖÜ][a-zäöü])/g, '$1 $2')
    .toLowerCase().split(/[^a-z0-9äöüß]+/).filter(word => word.length >= 3);
}

export function relevantObjects(text: string, objects: readonly IndexedObject[], limit = MAX_RELEVANT): readonly IndexedObject[] {
  const lower = text.toLowerCase().replace(/\\/g, '/');
  const wanted = new Set(words(text));
  // Folders and files the ticket names as a path.
  const named = [...lower.matchAll(/[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)+\/?/g)].map(match => match[0].replace(/[./]+$/, ''));
  const parts = objects.map(object => ({ object, own: new Set(words(`${object.name} ${object.file.slice(object.file.lastIndexOf('/') + 1).split('.')[0]}`)) }));
  const frequency = new Map<string, number>();
  for (const part of parts) for (const word of part.own) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  const rare = (word: string) => (frequency.get(word) ?? 0) <= Math.max(3, objects.length * COMMON);
  return parts.map(({ object, own }) => {
    const file = object.file.toLowerCase();
    let score = 0;
    if (lower.includes(file)) score += 100;
    else if (named.some(path => `/${file}`.includes(`/${path}/`))) score += 20;
    if (object.name.length >= 6 && lower.includes(object.name.toLowerCase())) score += 50;
    if (object.extends && object.extends.length >= 4 && new RegExp(`\\b${object.extends.toLowerCase().replace(/[^a-z0-9 ]/g, '.')}\\b`).test(lower)) score += 30;
    if (object.id !== undefined && new RegExp(`\\b${object.type}\\s+${object.id}\\b`).test(lower)) score += 50;
    const hits = [...own].filter(word => wanted.has(word) && rare(word));
    // Rare words count more; one common domain word alone ranks low but is still a lead.
    score += hits.reduce((sum, word) => sum + 1 + 3 / (frequency.get(word) ?? 1), 0);
    return { object, score };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || (a.object.file < b.object.file ? -1 : 1))
    .slice(0, limit).map(item => item.object);
}

const PERMISSIONS = /berechtig|permission|entitlement/i;
/**
 * Where to start for a ticket: excluded and purely describing lines do not count, permission sets only when
 * rights are asked for, and and only the best matches are named.
 */
export function entryObjects(subject: string, objects: readonly IndexedObject[], limit = MAX_ENTRIES): readonly IndexedObject[] {
  const text = changeText(subject);
  const wanted = PERMISSIONS.test(text) ? objects : objects.filter(object => !/^permissionset/i.test(object.type));
  return relevantObjects(`${text}\n${standardObjects(text).join('\n')}`, wanted, limit);
}

/** Where code lives, as a starting point when the ticket names nothing: folders with their file counts. */
export function folderMap(files: readonly string[], limit = 15): readonly string[] {
  const count = new Map<string, number>();
  for (const file of files) {
    const parts = file.split('/').slice(0, -1);
    const folder = parts.slice(0, 3).join('/') || '.';
    count.set(folder, (count.get(folder) ?? 0) + 1);
  }
  const sorted = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const rest = sorted.length - limit;
  return [...sorted.slice(0, limit).map(([folder, size]) => `${folder}/ (${size})`), ...(rest > 0 ? [L(`${rest} weitere Ordner`, `${rest} more folders`)] : [])];
}
