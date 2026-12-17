import { L } from '../core/locale';
/** One setup-type flow at a time across commands; release is idempotent. */
let held = false;
export function acquireSetupLock(): (() => void) | undefined {
  if (held) return undefined;
  held = true;
  let released = false;
  return () => { if (!released) { released = true; held = false; } };
}
export const SETUP_BUSY = L('AL Agentura: Ein Setup ist bereits geöffnet. Bitte zuerst diesen Ablauf abschließen.', 'AL Agentura: A setup is already open. Please finish that one first.');
