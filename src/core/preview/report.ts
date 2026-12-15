import { escapeHtml } from './html';

export interface ReportSection {
  readonly heading: string;
  readonly columns?: readonly string[];
  readonly rows?: readonly (readonly string[])[];
  readonly items?: readonly string[];
  readonly text?: string;
}

/** Static, script-free view for read-only results. */
export function renderReportHtml(title: string, sections: readonly ReportSection[], nonce: string): string {
  if (!/^[A-Za-z0-9]+$/.test(nonce)) throw new Error('Ungültige Nonce.');
  const cell = (tag: string, value: string) => `<${tag}>${escapeHtml(value)}</${tag}>`;
  const body = sections.map(section => [
    `<h2>${escapeHtml(section.heading)}</h2>`,
    section.columns ? `<table><thead><tr>${section.columns.map(v => cell('th', v)).join('')}</tr></thead><tbody>${(section.rows ?? []).map(row => `<tr>${row.map(v => cell('td', v)).join('')}</tr>`).join('')}</tbody></table>` : '',
    section.items ? `<ul>${section.items.map(v => cell('li', v)).join('')}</ul>` : '',
    section.text !== undefined ? `<pre tabindex="0">${escapeHtml(section.text)}</pre>` : ''
  ].join('')).join('\n');
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}';">
<title>${escapeHtml(title)}</title><style nonce="${nonce}">
body{font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-editor-background);padding:0 20px 20px}
h1{font-size:1.4em;font-weight:600}h2{font-size:1.1em;font-weight:600}
table{border-collapse:collapse}th,td{text-align:left;padding:4px 16px 4px 0;border-bottom:1px solid var(--vscode-panel-border);vertical-align:top;overflow-wrap:anywhere}
th{color:var(--vscode-descriptionForeground);font-weight:600}
pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:8px;background:var(--vscode-textCodeBlock-background);font-family:var(--vscode-editor-font-family)}
</style></head><body><h1>${escapeHtml(title)}</h1>${body}</body></html>`;
}
