/** The language of everything AL Agentura shows and generates. Pure; the extension sets it once from VS Code. */
export type Language = 'de' | 'en';

let current: Language = 'de';

export function setLanguage(value: Language): void { current = value; }
export const language = (): Language => current;
/** German and English wording of one text, side by side where it is used. */
export const L = (de: string, en: string): string => (current === 'en' ? en : de);
/** Runs synchronous generation in another language, for documents of a project that keeps its own. */
export function withLanguage<T>(value: Language, run: () => T): T {
  const before = current;
  current = value;
  try { return run(); } finally { current = before; }
}
/** A label table that follows the language at the time of reading instead of the time of loading. */
export function labels<K extends string>(pairs: Readonly<Record<K, readonly [string, string]>>): Readonly<Record<K, string>> {
  const table = {} as Record<K, string>;
  for (const key of Object.keys(pairs) as K[]) Object.defineProperty(table, key, { enumerable: true, get: () => L(pairs[key][0], pairs[key][1]) });
  return table;
}
