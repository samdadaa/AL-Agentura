import { language } from '../locale';
/** Internal ticket model. It only exists in memory: the Markdown ticket file stays the single source of truth. */
export const TICKET_SCHEMA_VERSION = 1;
export const STATUSES = ['open', 'in-progress', 'blocked', 'in-review', 'done'] as const;
export const PRIORITIES = ['critical', 'high', 'normal', 'low'] as const;
export const NUMBERING_MODES = ['local', 'external'] as const;
export type Status = typeof STATUSES[number];
export type Priority = typeof PRIORITIES[number];
export type NumberingMode = typeof NUMBERING_MODES[number];

export interface ChecklistItem { readonly text: string; readonly completed: boolean }
export interface TicketData {
  readonly schemaVersion: 1;
  readonly id: string;
  readonly numberingMode: NumberingMode;
  readonly externalId: string | null;
  readonly title: string;
  readonly status: Status;
  readonly priority: Priority;
  /** ISO dates (yyyy-mm-dd); the file shows them in the project's format. */
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly context: string;
  readonly requirements: readonly ChecklistItem[];
  readonly acceptanceCriteria: readonly ChecklistItem[];
  readonly dependencies: string;
  readonly tests: readonly ChecklistItem[];
  readonly approval: readonly ChecklistItem[];
}

/** The vocabulary of one ticket file. What the file already uses wins over the defaults. */
export interface Conventions {
  readonly language: 'de' | 'en';
  readonly status: 'de' | 'en';
  readonly priority: 'de' | 'en' | 'p';
  readonly date: 'de' | 'iso';
  readonly separator: '—' | '–' | '-' | ':';
}
/** A file without tickets yet is started in the VS Code language; an existing file keeps its own. */
export const DEFAULT_CONVENTIONS: Conventions = {
  get language() { return language(); },
  status: 'en', priority: 'en',
  get date() { return language() === 'en' ? 'iso' as const : 'de' as const; },
  separator: '—'
};

export const STATUS_LABELS: Readonly<Record<'de' | 'en', Readonly<Record<Status, string>>>> = {
  en: { open: 'Open', 'in-progress': 'In Progress', blocked: 'Blocked', 'in-review': 'In Review', done: 'Done' },
  de: { open: 'Offen', 'in-progress': 'In Arbeit', blocked: 'Blockiert', 'in-review': 'Zur Prüfung', done: 'Erledigt' }
};
export const PRIORITY_LABELS: Readonly<Record<'de' | 'en' | 'p', Readonly<Record<Priority, string>>>> = {
  en: { critical: 'Critical', high: 'High', normal: 'Normal', low: 'Low' },
  de: { critical: 'Kritisch', high: 'Hoch', normal: 'Mittel', low: 'Niedrig' },
  p: { critical: 'P0', high: 'P1', normal: 'P2', low: 'P3' }
};

const find = <T extends string>(tables: readonly Readonly<Record<T, string>>[], value: string): T | undefined => {
  const wanted = value.trim().toLowerCase();
  for (const table of tables) for (const key of Object.keys(table) as T[]) if (table[key].toLowerCase() === wanted) return key;
  return undefined;
};
export const statusOf = (value: string): Status | undefined => find([STATUS_LABELS.en, STATUS_LABELS.de], value);
export const priorityOf = (value: string): Priority | undefined => find([PRIORITY_LABELS.en, PRIORITY_LABELS.de, PRIORITY_LABELS.p], value)
  ?? (value.trim().toLowerCase() === 'normal' ? 'normal' : undefined);

export function isoDate(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
export const formatDate = (iso: string, style: Conventions['date']) => (style === 'iso' ? iso : iso.split('-').reverse().join('.'));

/** A date as written in a ticket file (ISO or German), as ISO; anything else is no date. */
export function parseDate(text: string | undefined): string | undefined {
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(text ?? ''), de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)/.exec(text ?? '');
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : de ? [de[3], de[2], de[1]] : [];
  if (!year || !month || !day || Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31) return undefined;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}
