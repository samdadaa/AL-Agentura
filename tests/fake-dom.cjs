// Minimal DOM for the preview client script; only what the script uses.
const vm = require('node:vm');
function makeElement(tag) {
  const el = {
    tagName: tag.toUpperCase(), children: [], attributes: {}, listeners: {}, className: '', hidden: false,
    disabled: false, checked: false, parentNode: null, _text: '',
    get textContent() { return this._text + this.children.map(c => c.textContent).join(''); },
    set textContent(value) { this._text = String(value); this.children = []; },
    get firstChild() { return this.children[0] ?? null; },
    get offsetParent() { for (let n = this; n; n = n.parentNode) if (n.hidden) return null; return this.parentNode; },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name] ?? null; },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    dispatch(type, event = {}) { for (const fn of this.listeners[type] ?? []) fn({ preventDefault() {}, ...event }); },
    focus() { el.ownerDocument.activeElement = el; },
    all() { return this.children.flatMap(c => [c, ...c.all()]); },
    querySelectorAll(selector) {
      return this.all().filter(n => {
        if (selector === 'button') return n.tagName === 'BUTTON';
        const tab = selector.includes('[tabindex="0"]');
        return n.className.split(' ').includes('row') && (!tab || n.attributes.tabindex === '0');
      });
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  };
  return el;
}
function runPreview(html) {
  const data = html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1];
  const script = html.match(/<script nonce="[A-Za-z0-9]+">([\s\S]*?)<\/script>/)[1];
  const posted = [];
  const byId = {};
  const document = {
    activeElement: null,
    createElement(tag) { const el = makeElement(tag); el.ownerDocument = document; return el; },
    getElementById(id) { return byId[id] ?? null; },
    querySelectorAll(selector) { return selector === 'button' ? [byId.confirm, byId.cancel].filter(Boolean) : []; }
  };
  const add = (id, tag) => { byId[id] = document.createElement(tag); return byId[id]; };
  add('data', 'script').textContent = data;
  add('tree', 'ul'); add('keep', 'input'); add('cancel', 'button');
  if (html.includes('id="confirm"')) add('confirm', 'button').disabled = /id="confirm" disabled/.test(html);
  vm.runInNewContext(script, { document, Array, JSON, String, acquireVsCodeApi: () => ({ postMessage: m => posted.push(m) }) });
  return { byId, posted, document, rows: () => byId.tree.querySelectorAll('.row').filter(r => r.offsetParent !== null),
    names: () => byId.tree.querySelectorAll('.row').filter(r => r.offsetParent !== null).map(r => r.children[2].textContent) };
}
module.exports = { runPreview };
