import { FILE_HINT } from './format';
import { safeBlock } from './input';
import { ChecklistItem, Conventions, formatDate, PRIORITY_LABELS, STATUS_LABELS, TicketData } from './model';
import { fenced, SECTION_TITLES, SectionKey, splitLines } from './parser';
import { L } from '../locale';

export const checklist = (items: readonly ChecklistItem[]) => items.map(item => `- [${item.completed ? 'x' : ' '}] ${item.text}`).join('\n');

/** The one generator for preview and file. Sections without content do not appear. */
export function renderTicket(ticket: TicketData, conventions: Conventions): string {
  const de = conventions.language === 'de';
  const meta = [
    `**Status:** ${STATUS_LABELS[conventions.status][ticket.status]}`,
    `**${de ? 'Priorität' : 'Priority'}:** ${PRIORITY_LABELS[conventions.priority][ticket.priority]}`,
    `**${de ? 'Erstellt am' : 'Created'}:** ${formatDate(ticket.createdAt, conventions.date)}`,
    `**${de ? 'Zuletzt geändert' : 'Last updated'}:** ${formatDate(ticket.updatedAt, conventions.date)}`
  ].join('  \n');
  const bodies: Record<SectionKey, string> = {
    context: safeBlock(ticket.context), requirements: checklist(ticket.requirements), acceptance: checklist(ticket.acceptanceCriteria),
    dependencies: safeBlock(ticket.dependencies), tests: checklist(ticket.tests), approval: checklist(ticket.approval)
  };
  const sections = (Object.keys(bodies) as SectionKey[]).filter(key => bodies[key]).map(key => `### ${SECTION_TITLES[conventions.language][key]}\n${bodies[key]}`);
  return [`## ${ticket.id} ${conventions.separator} ${ticket.title}\n${meta}`, ...sections, '---'].join('\n\n') + '\n';
}

/** Adds the ticket at the end. Everything that was there stays exactly as it was. */
export function appendTicket(existing: string, block: string): string {
  const lines = splitLines(existing);
  if (fenced(lines).open) throw new Error(L('Die Ticketdatei endet in einem nicht geschlossenen Codeblock. Bitte zuerst den Block schließen.', 'The ticket file ends in an unclosed code block. Please close the block first.'));
  const eol = /\r\n/.test(existing) ? '\r\n' : '\n';
  const added = block.replace(/\n/g, eol);
  const content = existing.replace(/^\uFEFF/, '');
  if (!content.trim()) return `${existing}${content ? eol : `# Tickets${eol}${eol}${FILE_HINT.replace(/\n/g, eol)}${eol}${eol}`}${added}`;
  const gap = existing.endsWith(`${eol}${eol}`) ? '' : existing.endsWith('\n') ? eol : `${eol}${eol}`;
  const last = [...lines].reverse().find(line => line.trim())!.trim();
  return `${existing}${gap}${/^-{3,}$/.test(last) ? '' : `---${eol}${eol}`}${added}`;
}
