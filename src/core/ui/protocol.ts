import { Block, ClientEvent, Page } from './model';

export const MAX_FIELD = 8000;

/** Messages from the webview are data, never trusted: every id and value must exist on the page that is shown right now. */
export function walk(blocks: readonly Block[], visit: (block: Block) => void): void {
  for (const block of blocks) { visit(block); if (block.kind === 'group') walk(block.blocks, visit); }
}

/**
 * Validates one raw client message against the current page and the session token.
 * Returns the typed event or undefined; nothing else crosses into the host logic.
 */
export function parseClientMessage(raw: unknown, page: Page, session: string): ClientEvent | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const message = raw as Record<string, unknown>;
  if (message.session !== session || page.busy) return undefined;
  const id = message.id;
  if (typeof id !== 'string' || id.length === 0 || id.length > 120) return undefined;
  if (message.type === 'step') return page.steps?.some(step => step.id === id) ? { type: 'step', id } : undefined;
  if (message.type === 'action') {
    if (page.actions.some(action => action.id === id && !action.disabled)) return { type: 'action', id };
    let found = false;
    walk(page.blocks, block => { if (block.kind === 'cards' && block.cards.some(card => card.id === id && !card.disabled)) found = true; });
    walk(page.blocks, block => {
      if (block.kind === 'items' && block.items.some(item => item.open === id || item.actions.some(action => action.id === id))) found = true;
      if (block.kind === 'rows' && block.rows.some(row => row.open === id || (row.pick?.id === id && !row.pick.disabled))) found = true;
      if (block.kind === 'checks' && block.items.some(item => item.id === id && !item.disabled)) found = true;
      if (block.kind === 'callout' && block.action?.id === id) found = true;
    });
    return found ? { type: 'action', id } : undefined;
  }
  if (message.type !== 'set') return undefined;
  let target: Block | undefined;
  walk(page.blocks, block => { if ((block.kind === 'choice' || block.kind === 'multi' || block.kind === 'field') && block.id === id) target = block; });
  const value = message.value;
  if (!target) {
    let options: readonly { readonly id: string }[] | undefined;
    walk(page.blocks, block => { if (block.kind === 'rows') for (const row of block.rows) for (const cell of row.cells) if (cell.choice?.id === id) options = cell.choice.options; });
    return typeof value === 'string' && options?.some(option => option.id === value) ? { type: 'set', id, value } : undefined;
  }
  if (target?.kind === 'field') {
    if (target.input === 'date') return typeof value === 'string' && /^(\d{4}-\d{2}-\d{2})?$/.test(value) ? { type: 'set', id, value } : undefined;
    // eslint-disable-next-line no-control-regex
    return typeof value === 'string' && value.length <= (target.maxLength ?? MAX_FIELD) && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value) ? { type: 'set', id, value } : undefined;
  }
  if (target?.kind === 'choice') {
    return typeof value === 'string' && target.options.some(option => option.id === value && !option.disabled) ? { type: 'set', id, value } : undefined;
  }
  if (target?.kind === 'multi') {
    if (!Array.isArray(value) || value.length > target.options.length || new Set(value).size !== value.length) return undefined;
    const allowed = new Set(target.options.filter(option => !option.disabled).map(option => option.id));
    return value.every(item => typeof item === 'string' && allowed.has(item)) ? { type: 'set', id, value: value as string[] } : undefined;
  }
  return undefined;
}
