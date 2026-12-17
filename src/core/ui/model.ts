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

/** One compact row with its own actions, e.g. a ticket. */
export interface Item {
  readonly title: string; readonly meta?: string; readonly tone?: Tone; readonly badge?: string;
  /** 0–100; omitted when there is nothing to measure. */
  readonly progress?: number;
  readonly actions: readonly { readonly id: string; readonly label: string }[];
  /** A click on the row itself. */
  readonly open?: string;
}

export interface Row { readonly open: string; readonly title: string; /** Checkbox in front of the row; the id names the state a click asks for. */ readonly pick?: { readonly id: string; readonly checked: boolean; readonly disabled?: boolean }; readonly cells: readonly RowCell[] }
/** A cell with `choice` is a drop-down that acts at once. */
export type RowCell = Cell & { readonly progress?: number; readonly choice?: { readonly id: string; readonly label: string; readonly options: readonly Option[] } };

export type Block =
  | { readonly kind: 'text'; readonly text: string; readonly tone?: Tone; /** Keeps line breaks. */ readonly preserve?: boolean }
  /** Checkboxes that act at once; each id already says which state a click asks for. */
  | { readonly kind: 'checks'; readonly items: readonly { readonly id: string; readonly label: string; readonly checked: boolean; readonly depth?: number; readonly disabled?: boolean }[] }
  | { readonly kind: 'callout'; readonly tone: Tone; readonly title?: string; readonly text: string; readonly action?: { readonly id: string; readonly label: string } }
  | { readonly kind: 'chips'; readonly chips: readonly Cell[] }
  | { readonly kind: 'choice'; readonly id: string; readonly label: string; readonly help?: string; readonly options: readonly Option[];
    /** A drop-down instead of option cards. */ readonly compact?: boolean; readonly error?: string }
  | { readonly kind: 'multi'; readonly id: string; readonly label: string; readonly help?: string; readonly options: readonly Option[]; readonly selectAll?: string }
  | { readonly kind: 'field'; readonly id: string; readonly label: string; readonly help?: string; readonly value: string; readonly placeholder?: string; readonly rows?: number; readonly error?: string;
    /** Sent while typing, not only on leaving the field. */ readonly live?: boolean; readonly maxLength?: number; readonly required?: boolean;
    /** A new number replaces what is typed, even in the focused field. */ readonly revision?: number;
    /** A calendar field; the value is empty or YYYY-MM-DD. */ readonly input?: 'date'; readonly compact?: boolean }
  | { readonly kind: 'facts'; readonly rows: readonly { readonly label: string; readonly value: string; readonly tone?: Tone }[] }
  | { readonly kind: 'table'; readonly columns: readonly string[]; readonly rows: readonly (readonly (string | Cell)[])[] }
  | { readonly kind: 'list'; readonly title?: string; readonly items: readonly (string | Cell)[] }
  | { readonly kind: 'tree'; readonly tree: PreviewTree }
  | { readonly kind: 'code'; readonly title?: string; readonly text: string }
  | { readonly kind: 'group'; readonly title: string; readonly summary?: string; readonly blocks: readonly Block[]; readonly collapsed?: boolean; /** Coloured title: a new section starts here. */ readonly accent?: boolean }
  | { readonly kind: 'items'; readonly items: readonly Item[] }
  /** A list with columns; the first column is the title, a click on a row opens it. */
  | { readonly kind: 'rows'; readonly columns: readonly string[]; readonly rows: readonly Row[] }
  | { readonly kind: 'cards'; readonly cards: readonly ActionCard[] };

export interface Action {
  readonly id: string; readonly label: string; readonly kind?: 'primary' | 'secondary'; readonly icon?: Icon;
  readonly disabled?: boolean; readonly reason?: string;
}
export interface Step { readonly id: string; readonly title: string; readonly summary?: string; readonly state: 'done' | 'current' | 'todo' }

export interface Page {
  readonly id: string; readonly title: string; readonly subtitle?: string; readonly icon?: Icon;
  readonly steps?: readonly Step[]; readonly blocks: readonly Block[]; readonly actions: readonly Action[];
  /** Keeps the actions reachable while the page scrolls. */
  readonly stickyActions?: boolean;
  /** The page fills the window: everything stays in place and only the last block scrolls. */
  readonly scrollLast?: boolean;
  /** While set, the client shows it as progress text and ignores input. */
  readonly busy?: string;
}

/** Everything the client may send. */
export type ClientEvent =
  | { readonly type: 'set'; readonly id: string; readonly value: string | readonly string[] }
  | { readonly type: 'action'; readonly id: string }
  | { readonly type: 'step'; readonly id: string };

export const cellText = (cell: string | Cell) => (typeof cell === 'string' ? cell : cell.text);
