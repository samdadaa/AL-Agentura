import { ChecklistItem } from './model';

const BULLET = /^(?:[-*+•‣◦▪●]|[–—]|\d{1,3}[.)])(?:\s+|$)/;
const BOX = /^(?:\[([ xX✓✔]?)\]|([☐☑☒]))\s*/;

/** One non-empty line is one item. Pasted bullets, numbers and checkboxes are removed, the wording stays. */
export function parseItems(input: string, keepState = false): ChecklistItem[] {
  return input.split(/\r\n|\r|\n|\u2028/).flatMap(line => {
    let text = line.replace(/[\t\u00a0]+/g, ' ').trim(), completed = false;
    for (;;) {
      const bullet = BULLET.exec(text), box = BOX.exec(text);
      if (bullet) text = text.slice(bullet[0].length);
      else if (box) { completed ||= /[xX✓✔]/.test(box[1] ?? '') || box[2] === '☑' || box[2] === '☒'; text = text.slice(box[0].length); }
      else break;
      text = text.trimStart();
    }
    text = text.replace(/ {2,}/g, ' ').trim();
    return text ? [{ text, completed: keepState && completed }] : [];
  });
}
/** The editable form of a checklist: a done item keeps its mark, so editing never loses the state. */
export const itemsToInput = (items: readonly ChecklistItem[]) => items.map(item => (item.completed ? `[x] ${item.text}` : item.text)).join('\n');

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
/** Lines that would read as structure: headings up to the ticket's own section level, and rules. */
const STRUCTURE = /^( {0,3})(#{1,3}(?=\s|$)|={1,}\s*$|-{2,}\s*$|\*{3,}\s*$|_{3,}\s*$)/;

/** Free text stays as written, except that it cannot start a new section or ticket. */
export function safeBlock(input: string): string {
  const lines = input.replace(/\r\n?|\u2028/g, '\n').split('\n').map(line => line.replace(/\s+$/, ''));
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  let fence = '';
  const out = lines.map(line => {
    const mark = FENCE.exec(line)?.[1];
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = '';
      return /^#{1,3}(\s|$)/.test(line) ? ` ${line}` : line;
    }
    if (mark) { fence = mark; return line; }
    return line.replace(STRUCTURE, '$1\\$2');
  });
  if (fence) out.push(fence);
  return out.join('\n');
}
export const unescapeBlock = (text: string) => text.replace(/^( {0,3})\\(?=#{1,3}(\s|$)|=+\s*$|-{2,}\s*$|\*{3,}\s*$|_{3,}\s*$)/gm, '$1');
export const oneLine = (value: string) => value.replace(/[\s\u2028]+/g, ' ').trim();
