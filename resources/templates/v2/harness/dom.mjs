// Minimal DOM for UI behaviour tests without a browser or dependencies. It proves no BC compatibility.
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

class Element {
  constructor(document, tag) {
    Object.assign(this, { document, tagName: tag.toUpperCase(), children: [], parentNode: null, attributes: {}, listeners: {}, className: '', value: '', disabled: false, title: '', text: '' });
    const names = () => this.className.split(/\s+/).filter(Boolean);
    this.classList = {
      contains: name => names().includes(name),
      toggle: (name, force) => {
        const on = force === undefined ? !names().includes(name) : force;
        this.className = [...names().filter(item => item !== name), ...(on ? [name] : [])].join(' ');
        return on;
      }
    };
  }
  set textContent(value) { this.children.forEach(child => { child.parentNode = null; }); this.children = []; this.text = String(value); }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
  appendChild(node) { node.parentNode = this; this.children.push(node); return node; }
  removeChild(node) { this.children = this.children.filter(child => child !== node); node.parentNode = null; return node; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; }
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
  removeEventListener(type, handler) { this.listeners[type] = (this.listeners[type] || []).filter(item => item !== handler); }
  focus() { this.document.activeElement = this; }
  all() { return this.children.flatMap(child => [child, ...child.all()]); }
  find(match) { return this.all().filter(match); }
  contains(node) { for (let current = node; current; current = current.parentNode) if (current === this) return true; return false; }
  /** Like the selector in ui.js: enabled controls and elements with tabindex 0. */
  querySelectorAll() { return this.find(node => (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(node.tagName) && !node.disabled) || node.tabIndex === 0); }
  /** Dispatches with bubbling, like a browser. */
  fire(type, init = {}) {
    const event = { target: this, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...init };
    if (this.disabled && type === 'click') return event;
    for (let node = this; node && !event.stopped; node = node.parentNode) for (const handler of [...(node.listeners[type] || [])]) handler(event);
    return event;
  }
}

export const read = relative => fs.readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');

/** Runs the add-in scripts like BC does: resource scripts first, then the startup script. */
export function loadAddIn(base, { confirm = () => true, host = true } = {}) {
  const document = { activeElement: null };
  document.createElement = tag => new Element(document, tag);
  document.body = document.createElement('body');
  document.contains = node => document.body.contains(node);
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'controlAddIn';
  document.getElementById = id => (id === 'controlAddIn' ? root : null);
  const timers = new Map();
  let nextTimer = 1, time = 1000000;
  const calls = [], observers = [];
  const window = {
    document, confirm,
    listeners: {},
    addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); },
    removeEventListener(type, handler) { this.listeners[type] = (this.listeners[type] || []).filter(item => item !== handler); },
    matchMedia: () => ({ matches: false }),
    ResizeObserver: class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} disconnect() { this.disconnected = true; } }
  };
  if (host) window.Microsoft = { Dynamics: { NAV: { InvokeExtensibilityMethod: (name, args) => calls.push({ name, args }) } } };
  const context = vm.createContext({
    window, document, JSON, Object, Array, String, Number, Math, Error,
    Date: { now: () => time },
    setTimeout: (fn, ms) => { timers.set(nextTimer, { fn, at: time + (ms || 0) }); return nextTimer++; },
    clearTimeout: id => timers.delete(id)
  });
  // Browser semantics: properties of window are globals.
  const run = file => { vm.runInContext(read(`${base}/${file}`), context, { filename: file }); Object.assign(context, { ALA: window.ALA, ALAUI: window.ALAUI }); };
  run('core.js');
  run('ui.js');
  const start = () => run('startup.js');
  const advance = ms => {
    time += ms;
    for (const [id, timer] of [...timers]) if (timer.at <= time) { timers.delete(id); timer.fn(); }
  };
  return { window, document, root, calls, observers, start, advance, context };
}
