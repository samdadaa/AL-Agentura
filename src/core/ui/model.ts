import { PreviewTree } from '../preview/tree';

/**
 * Page model of the AL Agentura interface. The host builds it from the existing domain logic,
 * a static client renders it. It is plain data: nothing in it is HTML, and the client only ever
 * creates text nodes from it.
 */
export type Tone = 'ok' | 'warn' | 'error' | 'info' | 'muted';
/** Fixed set of drawn symbols; unknown names render as a neutral dot. */
export const ICONS = ['project', 'check', 'tools', 'package', 'refresh', 'shield', 'logo', 'folder', 'file', 'warning', 'play', 'info', 'list', 'copy', 'open'] as const;
export type Icon = typeof ICONS[number];

export interface Option {
  readonly id: string; readonly label: string; readonly hint?: string; readonly badge?: string; readonly tone?: Tone;
  readonly selected?: boolean; readonly disabled?: boolean;
}
export interface Cell { readonly text: string; readonly tone?: Tone }
export interface ActionCard {
  readonly id: string; readonly icon: Icon; readonly title: string; readonly text: string; readonly badge?: string; readonly tone?: Tone;
  readonly primary?: boolean; readonly disabled?: boolean; readonly reason?: string;
}

export type Block =
  | { readonly kind: 'text'; readonly text: string; readonly tone?: Tone }
  | { readonly kind: 'callout'; readonly tone: Tone; readonly title?: string; readonly text: string }
  | { readonly kind: 'chips'; readonly chips: readonly Cell[] }
  | { readonly kind: 'choice'; readonly id: string; readonly label: string; readonly help?: string; readonly options: readonly Option[] }
  | { readonly kind: 'multi'; readonly id: string; readonly label: string; readonly help?: string; readonly options: readonly Option[]; readonly selectAll?: string }
  | { readonly kind: 'field'; readonly id: string; readonly label: string; readonly help?: string; readonly value: string; readonly placeholder?: string; readonly rows?: number; readonly error?: string }
  | { readonly kind: 'facts'; readonly rows: readonly { readonly label: string; readonly value: string; readonly tone?: Tone }[] }
  | { readonly kind: 'table'; readonly columns: readonly string[]; readonly rows: readonly (readonly (string | Cell)[])[] }
  | { readonly kind: 'list'; readonly title?: string; readonly items: readonly (string | Cell)[] }
  | { readonly kind: 'tree'; readonly tree: PreviewTree }
  | { readonly kind: 'code'; readonly title?: string; readonly text: string }
  | { readonly kind: 'group'; readonly title: string; readonly summary?: string; readonly blocks: readonly Block[] }
  | { readonly kind: 'cards'; readonly cards: readonly ActionCard[] };

export interface Action {
  readonly id: string; readonly label: string; readonly kind?: 'primary' | 'secondary'; readonly icon?: Icon;
  readonly disabled?: boolean; readonly reason?: string;
}
export interface Step { readonly id: string; readonly title: string; readonly summary?: string; readonly state: 'done' | 'current' | 'todo' }

export interface Page {
  readonly id: string; readonly title: string; readonly subtitle?: string; readonly icon?: Icon;
  readonly steps?: readonly Step[]; readonly blocks: readonly Block[]; readonly actions: readonly Action[];
  /** While set, the client shows it as progress text and ignores input. */
  readonly busy?: string;
}

/** Everything the client may send. */
export type ClientEvent =
  | { readonly type: 'set'; readonly id: string; readonly value: string | readonly string[] }
  | { readonly type: 'action'; readonly id: string }
  | { readonly type: 'step'; readonly id: string };

export const cellText = (cell: string | Cell) => (typeof cell === 'string' ? cell : cell.text);
