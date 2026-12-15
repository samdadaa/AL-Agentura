import { array, fail, fields, object, parseJsonData, string } from '../templateValidation';

export const TOKEN_FIELDS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'] as const;
type TokenField = typeof TOKEN_FIELDS[number];
const PRICE_FOR: Record<TokenField, 'inputPerMillion' | 'outputPerMillion' | 'cacheReadPerMillion' | 'cacheWritePerMillion'> = {
  inputTokens: 'inputPerMillion', outputTokens: 'outputPerMillion', cacheReadTokens: 'cacheReadPerMillion', cacheWriteTokens: 'cacheWritePerMillion'
};
export interface UsageRecord {
  readonly id: string; readonly provider: string; readonly model: string; readonly from: string; readonly to: string;
  readonly source: string; readonly kind: 'actual' | 'estimate'; readonly billing: 'usage' | 'subscription' | 'unknown';
  readonly inputTokens?: number; readonly outputTokens?: number; readonly cacheReadTokens?: number; readonly cacheWriteTokens?: number;
  readonly billedAmount?: number; readonly currency?: string;
}
export interface Price {
  readonly provider: string; readonly model: string; readonly currency: string; readonly asOf: string;
  readonly inputPerMillion?: number; readonly outputPerMillion?: number; readonly cacheReadPerMillion?: number; readonly cacheWritePerMillion?: number;
}

const amount = (value: unknown, label: string, integer = false): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (integer && !Number.isSafeInteger(value))) fail('input', `${label}: nichtnegative Zahl erwartet.`);
  return value;
};
const label = (value: unknown, name: string) => {
  const result = string(value, name).trim();
  if (!result || result.length > 200 || /[\x00-\x1f]/.test(result)) fail('input', `${name} fehlt oder ist ungültig.`);
  return result;
};
const date = (value: unknown, name: string) => {
  const result = label(value, name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) fail('input', `${name}: Datum als JJJJ-MM-TT.`);
  return result;
};
const currencyCode = (value: unknown) => {
  const result = label(value, 'currency');
  if (!/^[A-Z]{3}$/.test(result)) fail('input', 'Währung als ISO-Code, z. B. EUR.');
  return result;
};
function envelope(text: string, format: string, allowed: readonly string[]): Record<string, unknown> {
  if (text.length > 5 * 1024 * 1024) fail('input', 'Datei zu groß.');
  const data = object(parseJsonData(text.replace(/^﻿/, ''), format), format);
  fields(data, ['format', 'version', ...allowed], format);
  if (data.format !== format || data.version !== 1) fail('version', `Erwartet Format ${format}, Version 1.`);
  return data;
}

/** Versioned adapter "al-agentura-usage" v1. Missing values stay missing. */
export function parseUsage(text: string): readonly UsageRecord[] {
  const data = envelope(text, 'al-agentura-usage', ['source', 'records']);
  const source = label(data.source, 'source');
  return array(data.records, 'records').map(value => {
    const row = object(value, 'record');
    fields(row, ['id', 'provider', 'model', 'from', 'to', 'kind', 'billing', ...TOKEN_FIELDS, 'billedAmount', 'currency'], 'record');
    if (row.kind !== 'actual' && row.kind !== 'estimate') fail('input', 'kind: actual oder estimate.');
    const billing = row.billing ?? 'unknown';
    if (billing !== 'usage' && billing !== 'subscription' && billing !== 'unknown') fail('input', 'billing: usage, subscription oder unknown.');
    if ((row.billedAmount === undefined) !== (row.currency === undefined)) fail('input', 'billedAmount und currency gehören zusammen.');
    const record: Record<string, unknown> = { id: label(row.id, 'id'), provider: label(row.provider, 'provider'), model: label(row.model, 'model'),
      from: date(row.from, 'from'), to: date(row.to, 'to'), source, kind: row.kind, billing };
    for (const field of TOKEN_FIELDS) if (row[field] !== undefined && row[field] !== null) record[field] = amount(row[field], field, true);
    if (row.billedAmount !== undefined) { record.billedAmount = amount(row.billedAmount, 'billedAmount'); record.currency = currencyCode(row.currency); }
    return record as unknown as UsageRecord;
  });
}

/** Prices are always user supplied with date and currency; none are built in. */
export function parsePrices(text: string): readonly Price[] {
  const data = envelope(text, 'al-agentura-prices', ['asOf', 'currency', 'models']);
  const asOf = date(data.asOf, 'asOf'), currency = currencyCode(data.currency);
  return array(data.models, 'models').map(value => {
    const row = object(value, 'model');
    fields(row, ['provider', 'model', ...Object.values(PRICE_FOR)], 'model');
    const price: Record<string, unknown> = { provider: label(row.provider, 'provider'), model: label(row.model, 'model'), currency, asOf };
    for (const field of Object.values(PRICE_FOR)) if (row[field] !== undefined) price[field] = amount(row[field], field);
    return price as unknown as Price;
  });
}

const recordKey = (record: UsageRecord) => `${record.source}\0${record.id}`;
export function mergeUsage(existing: readonly UsageRecord[], added: readonly UsageRecord[]): { records: readonly UsageRecord[]; duplicates: number; conflicts: number } {
  const map = new Map(existing.map(record => [recordKey(record), record]));
  let duplicates = 0, conflicts = 0;
  for (const record of added) {
    const known = map.get(recordKey(record));
    if (!known) map.set(recordKey(record), record);
    else if (JSON.stringify(known) === JSON.stringify(record)) duplicates++;
    else conflicts++;
  }
  return { records: [...map.values()], duplicates, conflicts };
}

export interface UsageRow {
  readonly provider: string; readonly model: string; readonly kind: 'actual' | 'estimate'; readonly records: number;
  /** undefined = no record carried the value; unknown counts records without it. */
  readonly tokens: Readonly<Record<TokenField, { readonly known?: number; readonly unknown: number }>>;
  readonly billed: Readonly<Record<string, number>>;
  readonly computed: Readonly<Record<string, number>>;
  readonly notPriced: number;
  readonly subscription: number;
}

export function summarizeUsage(records: readonly UsageRecord[], prices: readonly Price[]): readonly UsageRow[] {
  const groups = new Map<string, UsageRecord[]>();
  for (const record of records) {
    const key = `${record.provider}\0${record.model}\0${record.kind}`;
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.keys()].sort().map(key => {
    const group = groups.get(key)!, first = group[0];
    const tokens = Object.fromEntries(TOKEN_FIELDS.map(field => {
      const values = group.map(record => record[field]).filter((value): value is number => value !== undefined);
      return [field, { ...(values.length ? { known: values.reduce((a, b) => a + b, 0) } : {}), unknown: group.length - values.length }];
    })) as UsageRow['tokens'];
    const billed: Record<string, number> = {}, computed: Record<string, number> = {};
    let notPriced = 0, subscription = 0;
    // Latest price per currency that was valid when the period ended.
    for (const record of group) {
      if (record.billedAmount !== undefined) billed[record.currency!] = (billed[record.currency!] ?? 0) + record.billedAmount;
      if (record.billing === 'subscription') { subscription++; continue; }
      const price = prices.filter(item => item.provider === record.provider && item.model === record.model && item.asOf <= record.to)
        .sort((a, b) => (a.asOf < b.asOf ? 1 : -1))[0];
      const used = TOKEN_FIELDS.filter(field => record[field] !== undefined);
      if (!price || record.inputTokens === undefined || record.outputTokens === undefined || used.some(field => record[field]! > 0 && price[PRICE_FOR[field]] === undefined)) { notPriced++; continue; }
      computed[price.currency] = (computed[price.currency] ?? 0) + used.reduce((sum, field) => sum + record[field]! * (price[PRICE_FOR[field]] ?? 0) / 1e6, 0);
    }
    return { provider: first.provider, model: first.model, kind: first.kind, records: group.length, tokens, billed, computed, notPriced, subscription };
  });
}
