import { PreviewTree } from './tree';

export interface PreviewDocument {
  readonly title: string;
  readonly target: string;
  readonly mode: string;
  readonly warnings: readonly string[];
  readonly openIssues: readonly string[];
  readonly tree: PreviewTree;
  /** Absent for read-only views (no confirm button). */
  readonly confirmLabel?: string;
  /** Explains why confirmation is disabled. */
  readonly blocked?: string;
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

/** JSON inside <script type="application/json">: nothing may close the element. */
export function embedJson(value: unknown): string {
  // Line/paragraph separators are written as escapes so the source stays plain ASCII there.
  return JSON.stringify(value).replace(/</g, '\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');
}

/**
 * Client script. Only DOM text nodes are used for plan data; children are built
 * on first expansion so large plans stay responsive. It can only confirm/cancel.
 */
export const PREVIEW_SCRIPT = `
(function () {
  var api = acquireVsCodeApi();
  var data = JSON.parse(document.getElementById('data').textContent);
  var tree = document.getElementById('tree');
  var done = false;
  var autoOpen = 0;
  var labels = { create: 'Neu', present: 'Vorhanden', skip: 'Übersprungen', conflict: 'Konflikt', implicit: 'Übergeordnet' };
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function hidden(node) { return node.name === '.gitkeep' && !document.getElementById('keep').checked && node.status !== 'conflict'; }
  function hasConflict(node) { return node.status === 'conflict' || node.children.some(hasConflict); }
  function item(node, depth) {
    var li = el('li');
    var folder = node.kind === 'directory';
    var expandable = folder ? node.children.some(function (c) { return !hidden(c); }) : !!(node.reason || node.content !== undefined);
    var row = el('div', 'row ' + node.status);
    row.setAttribute('role', 'treeitem');
    row.setAttribute('tabindex', '-1');
    row.setAttribute('aria-level', String(depth));
    var twisty = el('span', 'twisty', expandable ? '▸' : '');
    twisty.setAttribute('aria-hidden', 'true');
    row.appendChild(twisty);
    row.appendChild(el('span', 'icon ' + (folder ? 'folder' : 'file')));
    row.appendChild(el('span', 'name', node.name));
    row.appendChild(el('span', 'badge', labels[node.status]));
    li.appendChild(row);
    var body = null;
    function setOpen(open) {
      if (!expandable) return;
      if (open && !body) {
        if (folder) {
          body = el('ul');
          body.setAttribute('role', 'group');
          node.children.forEach(function (child) { if (!hidden(child)) body.appendChild(item(child, depth + 1)); });
        } else {
          body = el('div', 'detail');
          if (node.reason) body.appendChild(el('div', 'reason', node.reason));
          if (node.content !== undefined) body.appendChild(el('pre', '', node.content + (node.truncated ? '\\n… (gekürzte Anzeige)' : '')));
        }
        li.appendChild(body);
      }
      if (body) body.hidden = !open;
      row.setAttribute('aria-expanded', String(open));
      twisty.textContent = open ? '▾' : '▸';
    }
    row.setOpen = setOpen;
    row.addEventListener('click', function () { focus(row); setOpen(row.getAttribute('aria-expanded') !== 'true'); });
    if (expandable) row.setAttribute('aria-expanded', 'false');
    if (folder && (hasConflict(node) || (depth < 3 && autoOpen + node.children.length <= 200))) { autoOpen += node.children.length; setOpen(true); }
    return li;
  }
  function rows() {
    return Array.prototype.filter.call(tree.querySelectorAll('.row'), function (row) { return row.offsetParent !== null; });
  }
  function focus(row) {
    Array.prototype.forEach.call(tree.querySelectorAll('.row[tabindex="0"]'), function (other) { other.setAttribute('tabindex', '-1'); });
    row.setAttribute('tabindex', '0');
    row.focus();
  }
  function render() {
    tree.textContent = '';
    autoOpen = 0;
    data.nodes.forEach(function (node) { if (!hidden(node)) tree.appendChild(item(node, 1)); });
    var first = tree.querySelector('.row');
    if (first) first.setAttribute('tabindex', '0');
  }
  tree.addEventListener('keydown', function (event) {
    var all = rows(), current = document.activeElement, index = all.indexOf(current);
    if (index < 0) return;
    var next = null;
    if (event.key === 'ArrowDown') next = all[index + 1];
    else if (event.key === 'ArrowUp') next = all[index - 1];
    else if (event.key === 'Home') next = all[0];
    else if (event.key === 'End') next = all[all.length - 1];
    else if (event.key === 'ArrowRight') { if (current.getAttribute('aria-expanded') === 'false') current.setOpen(true); else next = all[index + 1]; }
    else if (event.key === 'ArrowLeft') {
      if (current.getAttribute('aria-expanded') === 'true') current.setOpen(false);
      else { var parent = current.parentNode.parentNode.parentNode; if (parent && parent.firstChild && parent.firstChild !== current && parent.tagName === 'LI') next = parent.firstChild; }
    } else if (event.key === 'Enter' || event.key === ' ') current.setOpen(current.getAttribute('aria-expanded') !== 'true');
    else return;
    event.preventDefault();
    if (next) focus(next);
  });
  function send(type) {
    if (done) return;
    done = true;
    Array.prototype.forEach.call(document.querySelectorAll('button'), function (b) { b.disabled = true; });
    api.postMessage({ type: type, session: data.session });
  }
  var confirm = document.getElementById('confirm');
  if (confirm) confirm.addEventListener('click', function () { send('confirm'); });
  document.getElementById('cancel').addEventListener('click', function () { send('cancel'); });
  document.getElementById('keep').addEventListener('change', render);
  render();
}());
`;

const STYLE = `
body{font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);background:var(--vscode-editor-background);margin:0;padding:0 20px 80px}
h1{font-size:1.4em;font-weight:600}
dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px}dt{color:var(--vscode-descriptionForeground)}dd{margin:0;overflow-wrap:anywhere}
.notice{color:var(--vscode-editorWarning-foreground)}.blocked{color:var(--vscode-errorForeground);font-weight:600}
ul{list-style:none;margin:0;padding-left:18px;border-left:1px solid var(--vscode-tree-indentGuidesStroke,var(--vscode-panel-border))}
#tree{border:0;padding:0}
.row{display:flex;align-items:center;gap:6px;padding:2px 4px;cursor:pointer;white-space:nowrap}
.row:hover{background:var(--vscode-list-hoverBackground)}
.row:focus{outline:1px solid var(--vscode-focusBorder);outline-offset:-1px}
.twisty{width:12px;flex:none}
.icon{width:14px;height:11px;flex:none;border:1px solid currentColor;border-radius:2px;position:relative;opacity:.75}
.icon.folder::before{content:"";position:absolute;top:-4px;left:-1px;width:6px;height:3px;border:1px solid currentColor;border-bottom:0}
.icon.file{width:10px;height:13px;margin:0 2px}
.badge{margin-left:8px;font-size:.85em;color:var(--vscode-descriptionForeground)}
.create>.badge{color:var(--vscode-gitDecoration-addedResourceForeground)}
.conflict>.badge,.conflict>.name{color:var(--vscode-errorForeground)}
.detail{margin:2px 0 6px 32px}.reason{color:var(--vscode-descriptionForeground)}
pre{max-height:260px;overflow:auto;padding:8px;background:var(--vscode-textCodeBlock-background);font-family:var(--vscode-editor-font-family)}
.actions{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:12px 20px;background:var(--vscode-editor-background);border-top:1px solid var(--vscode-panel-border)}
button{font:inherit;border:1px solid var(--vscode-button-border,transparent);padding:6px 16px;cursor:pointer;color:var(--vscode-button-foreground);background:var(--vscode-button-background)}
button.secondary{color:var(--vscode-button-secondaryForeground);background:var(--vscode-button-secondaryBackground)}
button:disabled{opacity:.5;cursor:default}button:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px}
`;

export function renderPreviewHtml(document: PreviewDocument, nonce: string, session: string): string {
  if (!/^[A-Za-z0-9]+$/.test(nonce)) throw new Error('Ungültige Nonce.');
  const c = document.tree.counts;
  const list = (title: string, items: readonly string[], className = '') => items.length
    ? `<h2>${escapeHtml(title)}</h2><ul class="${className}">${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';
  const facts: [string, string][] = [['Ziel', document.target], ['Architektur', document.mode],
    ['Umfang', `${c.directories} Ordner, ${c.files} Dateien`],
    ['Status', `${c.create} neu, ${c.present} vorhanden, ${c.skip} übersprungen, ${c.conflict} Konflikte`]];
  return `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(document.title)}</title><style nonce="${nonce}">${STYLE}</style></head>
<body>
<h1>${escapeHtml(document.title)}</h1>
<dl>${facts.map(([term, value]) => `<dt>${term}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>
${document.blocked ? `<p class="blocked" role="alert">${escapeHtml(document.blocked)}</p>` : ''}
${list('Warnungen', document.warnings, 'notice')}
<p><label><input type="checkbox" id="keep"> .gitkeep-Platzhalter anzeigen (Zähler enthalten sie immer)</label></p>
<ul id="tree" role="tree" aria-label="Geplante Projektstruktur"></ul>
${list('Offene Punkte', document.openIssues)}
<div class="actions">
${document.confirmLabel ? `<button id="confirm"${document.blocked ? ' disabled' : ''}>${escapeHtml(document.confirmLabel)}</button>` : ''}
<button id="cancel" class="secondary">${document.confirmLabel ? 'Zurück / Abbrechen' : 'Schließen'}</button>
</div>
<script type="application/json" id="data">${embedJson({ session, nodes: document.tree.nodes })}</script>
<script nonce="${nonce}">${PREVIEW_SCRIPT}</script>
</body></html>`;
}
