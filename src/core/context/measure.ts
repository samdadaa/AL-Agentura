import { L } from '../locale';
export interface Measurement {
  readonly files: number; readonly bytes: number; readonly characters: number;
  /** Explicitly an estimate; undefined when no heuristic was requested. */
  readonly tokens?: { readonly value: number; readonly method: string };
}
export const TOKEN_HEURISTIC = L('Schätzung: Zeichen/4 (kein Tokenizer, kein Messwert)', 'Estimate: characters/4 (no tokenizer, not a measurement)');

export function measure(texts: readonly string[], estimate = true): Measurement {
  const bytes = texts.reduce((sum, text) => sum + new TextEncoder().encode(text).length, 0);
  // Count code points so emoji and other astral characters are one character.
  const characters = texts.reduce((sum, text) => sum + [...text].length, 0);
  return { files: texts.length, bytes, characters, ...(estimate ? { tokens: { value: Math.ceil(characters / 4), method: TOKEN_HEURISTIC } } : {}) };
}
export const describeMeasurement = (value: Measurement) =>
  L(`${value.files} Dateien, ${value.bytes} Bytes, ${value.characters} Zeichen, Tokens: ${value.tokens ? `≈ ${value.tokens.value} (${value.tokens.method})` : 'unbekannt'}`, `${value.files} files, ${value.bytes} bytes, ${value.characters} characters, tokens: ${value.tokens ? `≈ ${value.tokens.value} (${value.tokens.method})` : 'unknown'}`);
