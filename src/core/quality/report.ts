import { L } from '../locale';
export type GateStatus = 'pass' | 'fail' | 'blocked' | 'skipped' | 'cancelled' | 'not_applicable';
export interface GateResult {
  readonly id: string; readonly title: string; readonly required: boolean; readonly status: GateStatus; readonly kind?: string;
  readonly excluded?: boolean; readonly reason: string; readonly file?: string; readonly next?: string; readonly log?: string; readonly durationMs: number;
}
export interface GateReport {
  readonly status: 'pass' | 'fail' | 'blocked' | 'cancelled';
  readonly fingerprint: string; readonly date: string; readonly notExecutedRequired?: readonly string[]; readonly results: readonly GateResult[];
}

export function parseGateReport(text: string): GateReport {
  const data = JSON.parse(text) as GateReport & { contractVersion?: number };
  const statuses = ['pass', 'fail', 'blocked', 'skipped', 'cancelled', 'not_applicable'];
  if (data?.contractVersion !== 1 || !statuses.includes(data.status) || !Array.isArray(data.results) ||
      data.results.some(r => typeof r?.id !== 'string' || !statuses.includes(r.status))) throw new Error(L('Unerwartete Runner-Ausgabe.', 'Unexpected runner output.'));
  return data;
}

const ORDER: Record<GateStatus, number> = { fail: 0, blocked: 1, cancelled: 2, pass: 3, skipped: 4, not_applicable: 5 };
/** Problems first; one row per gate. */
export function sortedResults(report: GateReport): readonly GateResult[] {
  return [...report.results].sort((a, b) => ORDER[a.status] - ORDER[b.status] || Number(b.required) - Number(a.required));
}
