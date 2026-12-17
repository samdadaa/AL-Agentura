import { L } from '../locale';
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface ShellOptions {
  readonly cspSource: string; readonly scriptUri: string; readonly styleUri: string;
  readonly nonce: string; readonly session: string; readonly title: string;
}

/**
 * The only HTML the interface ever has: a shell that loads the bundled client. Page data never goes into it;
 * it arrives later as messages. Scripts need the nonce, styles and images only the extension's own resources.
 */
export function renderShell(options: ShellOptions): string {
  if (!/^[A-Za-z0-9]{16,}$/.test(options.nonce) || !/^[A-Za-z0-9]{16,}$/.test(options.session)) throw new Error(L('Ungültiger Sitzungswert.', 'Invalid session value.'));
  const csp = `default-src 'none'; style-src ${options.cspSource}; script-src 'nonce-${options.nonce}'; img-src ${options.cspSource} data:; font-src ${options.cspSource};`;
  return L(`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(options.title)}</title>
<link rel="stylesheet" href="${escapeHtml(options.styleUri)}">
</head><body data-session="${options.session}"><div id="app"><p class="busy" role="status">AL Agentura wird geladen …</p></div>
<script nonce="${options.nonce}" src="${escapeHtml(options.scriptUri)}"></script></body></html>`, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(options.title)}</title>
<link rel="stylesheet" href="${escapeHtml(options.styleUri)}">
</head><body data-session="${options.session}"><div id="app"><p class="busy" role="status">AL Agentura is loading …</p></div>
<script nonce="${options.nonce}" src="${escapeHtml(options.scriptUri)}"></script></body></html>`);
}
