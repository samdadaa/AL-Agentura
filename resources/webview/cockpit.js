/* AL Agentura interface client. Renders a page model sent by the extension host.
   Only text nodes are created from model data (no innerHTML); every input is sent back as a
   small message that the host validates against the page it is showing. */
(function () {
  'use strict';
  var vscode = acquireVsCodeApi();
  var app = document.getElementById('app');
  var session = document.body.getAttribute('data-session') || '';
  var page = null;
  var treeOpen = {};
  var groupOpen = {};
  var timers = {};

  var PATHS = {
    project: 'M2 3.5h12v9H2z M2 6.5h12 M5 9.5h3', check: 'M3 8.5l3 3 7-7', tools: 'M10.5 2.5a3 3 0 0 0-2.7 4.1L2.5 11.9l1.6 1.6 5.3-5.3a3 3 0 0 0 4.1-2.7l-1.8 1.8-1.6-.4-.4-1.6z',
    package: 'M8 1.5l6 3v7l-6 3-6-3v-7z M2 4.5l6 3 6-3 M8 7.5v7', refresh: 'M13 8a5 5 0 1 1-1.5-3.5 M13 2.5v3h-3',
    shield: 'M8 1.5l5.5 2v4c0 3.2-2.3 5.6-5.5 7-3.2-1.4-5.5-3.8-5.5-7v-4z M5.5 8l2 2 3.5-3.5', folder: 'M1.5 4h4.5l1.5 1.5h7v7.5h-13z',
    file: 'M3.5 1.5h6l3 3v10h-9z M9.5 1.5v3h3', warning: 'M8 2l6.5 11.5h-13z M8 6.5v3.5 M8 12v.01', play: 'M4.5 2.5l8 5.5-8 5.5z',
    info: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M8 7v4.5 M8 4.8v.01', list: 'M5 4h9 M5 8h9 M5 12h9 M2 4v.01 M2 8v.01 M2 12v.01',
    copy: 'M5.5 5.5h8v8h-8z M2.5 10.5v-8h8', open: 'M9 2.5h4.5V7 M13.5 2.5L7 9 M12 9.5v4h-9v-9h4'
  };
  // The extension writes the VS Code language into the page.
  var german = !document.documentElement || document.documentElement.lang !== 'en';
  var L = function (de, en) { return german ? de : en; };
  var STATUS = { create: L('Neu', 'New'), present: L('Vorhanden', 'Present'), skip: L('Übersprungen', 'Skipped'), conflict: L('Konflikt', 'Conflict'), implicit: L('Übergeordnet', 'Parent') };
  var TONE_MARK = { ok: '✔', warn: '!', error: '✖', info: 'i', muted: '' };

  function el(tag, className, children, attrs) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (attrs) for (var key in attrs) if (attrs[key] !== undefined && attrs[key] !== null && attrs[key] !== false) node.setAttribute(key, attrs[key] === true ? '' : String(attrs[key]));
    [].concat(children === undefined ? [] : children).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }
  var LOGO_RIBBON = 'M190 912 L468 388 C500 340 560 322 612 338 C660 352 690 380 712 420 L895 775 C905 792 915 800 930 800 L1118 800 C1130 800 1135 810 1128 820 L1090 893 C1078 910 1062 916 1040 916 L882 916 C850 916 828 900 812 870 L612 460 C600 442 588 436 575 436 C560 436 548 446 538 466 L312 903 C305 914 296 920 284 920 L200 920 C188 920 184 918 190 912 Z';
  /** The product logo keeps its own colours; every other icon follows the theme text colour. */
  function logo() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '160 120 1000 1000'); svg.setAttribute('class', 'icon logo'); svg.setAttribute('aria-hidden', 'true');
    function add(tag, attrs) { var n = document.createElementNS(ns, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); svg.appendChild(n); }
    add('path', { d: LOGO_RIBBON, fill: '#08bfae', stroke: 'none' });
    add('path', { d: 'M575 598V700 M520 790L460 835 M630 790L690 835', fill: 'none', stroke: '#b5ec1a', 'stroke-width': '18' });
    [[575, 757, 67], [575, 558, 40], [432, 853, 38], [718, 853, 38]].forEach(function (c) { add('circle', { cx: c[0], cy: c[1], r: c[2], fill: '#b5ec1a', stroke: 'none' }); });
    return svg;
  }
  function icon(name) {
    if (name === 'logo') return logo();
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', PATHS[name] || 'M8 7.5v1');
    svg.appendChild(path);
    return svg;
  }
  function tone(value) { return value ? ' t-' + value : ''; }
  function cell(value) { return typeof value === 'string' ? { text: value } : value; }

  /* ---------- blocks ---------- */
  function optionRow(type, name, option, data) {
    var input = el('input', '', null, { type: type, name: name, value: option.id, disabled: option.disabled });
    input.checked = !!option.selected;
    input.setAttribute(data, name);
    return el('label', 'opt' + (option.selected ? ' selected' : '') + (option.disabled ? ' disabled' : ''), [
      input, el('span', 'opt-body', [el('strong', '', option.label), option.hint ? el('span', 'hint', option.hint) : null]),
      option.badge ? el('span', 'badge' + tone(option.tone), option.badge) : null
    ], { 'data-key': 'o:' + name + ':' + option.id });
  }
  function group(block) {
    var key = 'g:' + block.title;
    var openState = groupOpen[key] === undefined ? !block.collapsed : groupOpen[key];
    var details = el('details', 'card', [
      el('summary', '', [el('span', 'card-title', block.title), block.summary ? el('span', 'summary', block.summary) : null]),
      el('div', 'card-body', block.blocks.map(renderBlock))
    ], { 'data-key': key, open: openState });
    if (block.accent) details.className += ' accent';
    return details;
  }
  function tree(block) {
    var counts = block.tree.counts;
    var chips = [['create', counts.create], ['present', counts.present], ['skip', counts.skip], ['conflict', counts.conflict]].filter(function (pair) { return pair[1] > 0; })
      .map(function (pair) { return el('li', 'chip' + (pair[0] === 'conflict' ? ' t-error' : pair[0] === 'create' ? ' t-ok' : ' t-muted'), pair[1] + ' ' + STATUS[pair[0]]); });
    var list = el('ul', 'tree', null, { role: 'tree', 'aria-label': L('Projektstruktur', 'Project structure') });
    function hasConflict(node) { return node.status === 'conflict' || node.children.some(hasConflict); }
    function add(parent, node, depth) {
      if (node.name === '.gitkeep' && node.status !== 'conflict') return;
      var folder = node.kind === 'directory';
      var visible = node.children.filter(function (child) { return child.name !== '.gitkeep' || child.status === 'conflict'; });
      var expandable = folder ? visible.length > 0 : !!(node.reason || node.content !== undefined);
      var open = treeOpen[node.id] !== undefined ? treeOpen[node.id] : (folder && (depth < 2 || hasConflict(node)));
      var row = el('button', 'row s-' + node.status + ' d' + Math.min(depth, 10), [
        el('span', 'twisty', expandable ? (open ? '▾' : '▸') : ''), icon(folder ? 'folder' : 'file'), el('span', 'name', node.name),
        el('span', 'badge' + (node.status === 'conflict' ? ' t-error' : node.status === 'create' ? ' t-ok' : ' t-muted'), STATUS[node.status])
      ], { type: 'button', 'data-tree': node.id, 'data-open': open ? '1' : '0', 'aria-expanded': expandable ? String(open) : undefined, 'data-key': 'n:' + node.id });
      var item = el('li', '', [row], { role: 'treeitem', 'data-key': 'i:' + node.id });
      if (open && expandable) {
        if (folder) { var inner = el('ul', 'tree', null, { role: 'group' }); visible.forEach(function (child) { add(inner, child, depth + 1); }); item.appendChild(inner); }
        else item.appendChild(el('div', 'detail', [node.reason ? el('p', 'hint', node.reason) : null, node.content !== undefined ? el('pre', '', node.content + (node.truncated ? '\n…' : '')) : null]));
      }
      parent.appendChild(item);
    }
    block.tree.nodes.forEach(function (node) { add(list, node, 0); });
    return el('div', 'tree-wrap', [el('ul', 'chips', chips), list]);
  }
  function renderBlock(block) {
    switch (block.kind) {
      case 'text': return el('p', 'text' + tone(block.tone) + (block.preserve ? ' preserve' : ''), block.text);
      case 'checks': return el('ul', 'checks', block.items.map(function (item) {
        var box = el('input', '', null, { type: 'checkbox', 'data-action': item.id, disabled: item.disabled });
        box.checked = item.checked;
        return el('li', 'd' + (item.depth || 0), el('label', 'check' + (item.checked ? ' done' : ''), [box, el('span', '', item.label)]), { 'data-key': 'x:' + item.id.slice(8) });
      }));
      case 'callout': return el('div', 'callout' + tone(block.tone), [block.title ? el('strong', '', (TONE_MARK[block.tone] ? TONE_MARK[block.tone] + ' ' : '') + block.title) : null, el('p', '', block.text),
        block.action ? el('button', 'btn small', block.action.label, { type: 'button', 'data-action': block.action.id }) : null], { role: block.tone === 'error' ? 'alert' : block.tone === 'ok' ? 'status' : 'note' });
      case 'chips': return el('ul', 'chips', block.chips.map(function (chip, index) { return el('li', 'chip' + tone(chip.tone), chip.text, { 'data-key': 'c:' + index }); }));
      case 'choice': if (block.compact) {
        var select = el('select', '', block.options.map(function (option) { var node = el('option', '', option.label, { value: option.id, disabled: option.disabled }); node.selected = !!option.selected; return node; }),
          { 'data-choice': block.id, 'aria-label': block.label });
        var chosen = block.options.filter(function (option) { return option.selected; })[0];
        if (chosen) select.setAttribute('data-value', chosen.id);
        return el('label', 'field compact', [el('span', 'label', block.label), select, block.help ? el('span', 'help', block.help) : null,
          block.error ? el('span', 'error', '✖ ' + block.error, { role: 'alert' }) : null], { 'data-key': 's:' + block.id });
      }
      return el('fieldset', 'set', [el('legend', '', block.label), block.help ? el('p', 'help', block.help) : null,
        el('div', 'opts', block.options.map(function (option) { return optionRow('radio', block.id, option, 'data-choice'); }))]);
      case 'multi': {
        var enabled = block.options.filter(function (option) { return !option.disabled; });
        var all = enabled.length > 0 && enabled.every(function (option) { return option.selected; });
        var rows = block.options.map(function (option) { return optionRow('checkbox', block.id, option, 'data-multi'); });
        if (block.selectAll) {
          var box = el('input', '', null, { type: 'checkbox', 'data-all': block.id }); box.checked = all;
          rows.unshift(el('label', 'opt all' + (all ? ' selected' : ''), [box, el('span', 'opt-body', [el('strong', '', block.selectAll)])], { 'data-key': 'all:' + block.id }));
        }
        return el('fieldset', 'set', [el('legend', '', block.label), block.help ? el('p', 'help', block.help) : null, el('div', 'opts', rows, { 'data-group': block.id })]);
      }
      case 'field': {
        var multiline = block.rows && block.rows > 1;
        var input = el(multiline ? 'textarea' : 'input', '', null, { 'data-field': block.id, rows: multiline ? block.rows : undefined, type: multiline ? undefined : block.input === 'date' ? 'date' : 'text',
          placeholder: block.placeholder, 'aria-invalid': block.error ? 'true' : undefined, 'aria-label': block.label, 'aria-required': block.required ? 'true' : undefined,
          maxlength: block.maxLength, 'data-live': block.live, 'data-rev': block.revision });
        input.value = block.value;
        return el('label', 'field' + (block.compact ? ' compact' : '') + (block.error ? ' invalid' : ''), [el('span', 'label', block.required ? block.label + ' *' : block.label), input, block.help ? el('span', 'help', block.help) : null,
          block.error ? el('span', 'error', '✖ ' + block.error, { role: 'alert' }) : null], { 'data-key': 'f:' + block.id });
      }
      case 'facts': return el('dl', 'facts', block.rows.map(function (row, index) { return el('div', 'fact' + tone(row.tone), [el('dt', '', row.label), el('dd', '', (TONE_MARK[row.tone] ? TONE_MARK[row.tone] + ' ' : '') + row.value)], { 'data-key': 'r:' + index }); }));
      case 'table': return el('div', 'table-wrap', [el('table', '', [el('thead', '', el('tr', '', block.columns.map(function (c) { return el('th', '', c); }))),
        el('tbody', '', block.rows.map(function (row) { return el('tr', '', row.map(function (value) { var c = cell(value); return el('td', tone(c.tone).trim(), (TONE_MARK[c.tone] ? TONE_MARK[c.tone] + ' ' : '') + c.text); })); }))])]);
      case 'list': return el('div', 'list', [block.title ? el('h3', '', block.title) : null, el('ul', '', block.items.map(function (item) { var c = cell(item); return el('li', tone(c.tone).trim(), c.text); }))]);
      case 'tree': return tree(block);
      case 'code': return el('div', 'code', [block.title ? el('h3', '', block.title) : null, el('pre', '', block.text, { tabindex: '0' })]);
      case 'group': return group(block);
      case 'items': return el('ul', 'items', block.items.map(function (item) {
        var bar = null;
        if (item.progress !== undefined) { bar = el('progress', '', null, { max: 100, value: item.progress, 'aria-label': L('Fortschritt', 'Progress') }); }
        var text = [el('strong', '', item.title), item.meta ? el('span', 'hint', item.meta) : null];
        return el('li', 'item' + (item.open ? ' clickable' : ''), [
          item.open ? el('button', 'item-main', text, { type: 'button', 'data-action': item.open }) : el('div', 'item-main', text),
          el('div', 'item-side', [bar, item.progress !== undefined ? el('span', 'hint', item.progress + ' %') : null, item.badge ? el('span', 'badge' + tone(item.tone), item.badge) : null].concat(
            item.actions.map(function (action) { return el('button', 'btn small', action.label, { type: 'button', 'data-action': action.id, 'aria-label': action.label + ': ' + item.title }); })))
        ], { 'data-key': 'it:' + item.title });
      }));
      case 'rows': return el('div', 'tlist', [
        el('div', 'tlist-head', block.columns.map(function (column) { return el('span', '', column); }), { 'aria-hidden': 'true' }),
        el('ul', '', block.rows.map(function (row) {
          var cells = row.cells.map(function (value, index) {
            var label = el('span', 'cell-label', block.columns[index + 1] + ': ');
            if (value.choice) {
              var select = el('select', 'tlist-choice' + tone(value.tone), value.choice.options.map(function (option) { var node = el('option', '', option.label, { value: option.id }); node.selected = !!option.selected; return node; }),
                { 'data-choice': value.choice.id, 'aria-label': value.choice.label });
              var chosen = value.choice.options.filter(function (option) { return option.selected; })[0];
              if (chosen) select.setAttribute('data-value', chosen.id);
              return el('span', 'tlist-cell', [label, select]);
            }
            return el('span', 'tlist-cell', [label,
              value.progress !== undefined ? el('progress', '', null, { max: 100, value: value.progress, 'aria-hidden': 'true' }) : null,
              el('span', value.tone ? 'badge' + tone(value.tone) : '', value.text)]);
          });
          // A drop-down cannot sit inside a button: the title is the button, the rest of the row opens on a mouse click.
          var main = el('div', 'tlist-row', [el('button', 'tlist-title', row.title, { type: 'button', 'data-action': row.open })].concat(cells), { 'data-action': row.open });
          var box = null;
          if (row.pick) {
            box = el('input', 'tlist-pick', null, { type: 'checkbox', 'data-pick': row.pick.id, disabled: row.pick.disabled, 'aria-label': L('Ticket auswählen: ', 'Select ticket: ') + row.title });
            box.checked = row.pick.checked;
          }
          return el('li', box ? 'pickable' : '', [box, main], { 'data-key': 'rw:' + row.open });
        }))
      ]);
      case 'cards': return el('div', 'cards', block.cards.map(function (card) {
        return el('button', 'card-btn' + tone(card.tone) + (card.primary ? ' primary' : ''), [icon(card.icon),
          el('span', 'card-text', [el('strong', '', card.title), el('span', 'hint', card.disabled && card.reason ? card.reason : card.text)]), card.badge ? el('span', 'badge' + tone(card.tone), card.badge) : null],
        { type: 'button', 'data-action': card.id, disabled: card.disabled, 'data-key': 'k:' + card.id });
      }));
      default: return el('p', 'text t-muted', '');
    }
  }

  /* ---------- page ---------- */
  function render(model) {
    var steps = null;
    if (model.steps && model.steps.length) {
      steps = el('nav', 'steps', el('ol', '', model.steps.map(function (step, index) {
        var button = el('button', 'step', [el('span', 'num', step.state === 'done' ? '✔' : String(index + 1)),
          el('span', 'step-text', [el('strong', '', step.title), step.summary ? el('span', 'hint', step.summary) : null])],
        { type: 'button', 'data-step': step.id, 'aria-current': step.state === 'current' ? 'step' : undefined });
        return el('li', 's-' + step.state, button, { 'data-key': 'st:' + step.id });
      })), { 'aria-label': L('Schritte', 'Steps') });
    }
    var fixed = model.scrollLast && model.blocks.length ? model.blocks.slice(0, -1) : model.blocks;
    var scrolled = model.scrollLast && model.blocks.length ? model.blocks.slice(-1) : [];
    var main = el('main', 'main' + (scrolled.length ? ' fill' : ''), [el('header', 'head', [model.icon ? icon(model.icon) : null, el('div', '', [el('h1', '', model.title), model.subtitle ? el('p', 'sub', model.subtitle) : null])]),
      el('div', 'blocks', fixed.map(renderBlock)),
      scrolled.length ? el('div', 'blocks scroll', scrolled.map(renderBlock), { 'data-key': 'scroll' }) : null,
      model.actions.length ? el('div', 'actions' + (model.stickyActions ? ' sticky' : ''), model.actions.map(function (action) {
        return el('button', 'btn' + (action.kind === 'primary' ? ' primary' : ''), [action.icon ? icon(action.icon) : null, action.label],
          { type: 'button', 'data-action': action.id, disabled: action.disabled, title: action.disabled && action.reason ? action.reason : undefined, 'data-key': 'a:' + action.id });
      }).concat(model.actions.some(function (a) { return a.disabled && a.reason; }) ? [el('p', 'reason', model.actions.filter(function (a) { return a.disabled && a.reason; })[0].reason)] : [])) : null,
      model.busy ? el('p', 'busy', model.busy, { role: 'status' }) : null], { 'aria-busy': model.busy ? 'true' : undefined });
    return el('div', 'shell' + (steps ? ' with-steps' : '') + (model.busy ? ' is-busy' : ''), [steps, main]);
  }

  /* ---------- in-place patching: keeps focus, caret, scroll and pending clicks ---------- */
  function same(a, b) {
    return a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || a.getAttribute('data-key') === b.getAttribute('data-key'));
  }
  function morph(parent, next) {
    var kids = [].slice.call(next.childNodes);
    kids.forEach(function (item, index) {
      var current = parent.childNodes[index];
      if (!current) parent.appendChild(item);
      else if (same(current, item)) sync(current, item);
      else parent.replaceChild(item, current);
    });
    while (parent.childNodes.length > kids.length) parent.removeChild(parent.lastChild);
  }
  function sync(from, to) {
    var replaceValue = from.nodeType === 1 && from.getAttribute('data-rev') !== to.getAttribute('data-rev');
    if (from.nodeType !== 1) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return; }
    var keep = {};
    [].slice.call(to.attributes).forEach(function (attr) { keep[attr.name] = true; if (from.getAttribute(attr.name) !== attr.value) from.setAttribute(attr.name, attr.value); });
    // "style" holds the grown height of a text area; only the client sets it.
    [].slice.call(from.attributes).forEach(function (attr) { if (!keep[attr.name] && attr.name !== 'style') from.removeAttribute(attr.name); });
    var name = from.nodeName;
    if (name === 'INPUT' && (from.type === 'checkbox' || from.type === 'radio')) from.checked = to.checked;
    else if ((name === 'INPUT' || name === 'TEXTAREA') && (replaceValue || from !== document.activeElement) && from.value !== to.value) from.value = to.value;
    if (name === 'svg' || name === 'path' || name === 'TEXTAREA') return;
    morph(from, to);
    if (name === 'SELECT' && from.getAttribute('data-value') !== null) from.value = from.getAttribute('data-value');
  }
  function grow(area) {
    area.style.height = 'auto';
    area.style.height = (area.scrollHeight + 2) + 'px';
  }
  function growAll() { [].slice.call(app.querySelectorAll('textarea')).forEach(function (area) { if (area.offsetParent) grow(area); }); }
  /** The message at the top of a page, e.g. "SGD-010 erstellt". */
  function notice(model) {
    var found = model ? model.blocks.filter(function (block) { return block.kind === 'callout'; })[0] : null;
    return found ? found.title + '\n' + found.text : '';
  }
  function show(model) {
    // Another page starts at the top; so does a form that just reports a result, which would else stay out of sight.
    var toTop = !page || page.id !== model.id || (/^ticket-(new|edit)$/.test(model.id) && notice(model) !== '' && notice(model) !== notice(page));
    page = model;
    document.title = model.title;
    var next = el('div', '', [render(model)], { id: 'app' });
    morph(app, next);
    growAll();
    if (!toTop) return;
    window.scrollTo(0, 0);
    var list = app.querySelector('.scroll');
    if (list) list.scrollTop = 0;
  }

  /* ---------- input ---------- */
  function send(message) {
    // Text pasted from office programs carries control characters; a vertical tab or page break means a new line there.
    if (typeof message.value === 'string') message.value = message.value.replace(/[\x0b\x0c]/g, '\n').replace(/[\x00-\x08\x0e-\x1f]/g, '');
    message.session = session;
    vscode.postMessage(message);
  }
  function closest(node, selector) { while (node && node !== app) { if (node.matches && node.matches(selector)) return node; node = node.parentNode; } return null; }
  app.addEventListener('click', function (event) {
    var treeButton = closest(event.target, '[data-tree]');
    if (treeButton) { var id = treeButton.getAttribute('data-tree'); treeOpen[id] = treeButton.getAttribute('data-open') !== '1'; if (page) show(page); return; }
    var pick = closest(event.target, '[data-pick]');
    if (pick) { send({ type: 'action', id: pick.getAttribute('data-pick') }); return; }
    if (closest(event.target, 'select')) return;
    var action = closest(event.target, '[data-action]');
    if (action && !action.disabled) { send({ type: 'action', id: action.getAttribute('data-action') }); return; }
    var step = closest(event.target, '[data-step]');
    if (step) send({ type: 'step', id: step.getAttribute('data-step') });
  });
  app.addEventListener('change', function (event) {
    var target = event.target;
    if (target.hasAttribute('data-choice')) { send({ type: 'set', id: target.getAttribute('data-choice'), value: target.value }); return; }
    if (target.hasAttribute('data-field')) { send({ type: 'set', id: target.getAttribute('data-field'), value: target.value }); return; }
    var groupId = target.getAttribute('data-multi') || target.getAttribute('data-all');
    if (!groupId) return;
    var boxes = [].slice.call(app.querySelectorAll('input[data-multi]')).filter(function (box) { return box.getAttribute('data-multi') === groupId && !box.disabled; });
    var values = target.hasAttribute('data-all') ? (target.checked ? boxes.map(function (box) { return box.value; }) : [])
      : boxes.filter(function (box) { return box.checked; }).map(function (box) { return box.value; });
    send({ type: 'set', id: groupId, value: values });
  });
  app.addEventListener('input', function (event) {
    var target = event.target;
    if (target.tagName === 'TEXTAREA') grow(target);
    if (!target.hasAttribute('data-live')) return;
    var id = target.getAttribute('data-field');
    clearTimeout(timers[id]);
    timers[id] = setTimeout(function () { send({ type: 'set', id: id, value: target.value }); }, 250);
  });
  app.addEventListener('keydown', function (event) {
    // Ctrl/Cmd+Enter runs the primary action with what is typed right now.
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      var primary = app.querySelector('.actions .btn.primary');
      if (!primary || primary.disabled) return;
      event.preventDefault();
      var field = event.target.getAttribute && event.target.getAttribute('data-field');
      if (field) { clearTimeout(timers[field]); send({ type: 'set', id: field, value: event.target.value }); }
      send({ type: 'action', id: primary.getAttribute('data-action') });
      return;
    }
    if (event.key === 'Enter' && event.target.tagName === 'INPUT' && event.target.hasAttribute('data-field')) { event.preventDefault(); event.target.blur(); }
  });
  app.addEventListener('toggle', function (event) {
    var key = event.target.getAttribute && event.target.getAttribute('data-key');
    if (key && key.indexOf('g:') === 0) { groupOpen[key] = event.target.open; if (event.target.open) growAll(); }
  }, true);
  window.addEventListener('resize', growAll);
  window.addEventListener('message', function (event) {
    var message = event.data;
    if (message && message.type === 'page' && message.page) show(message.page);
  });
  send({ type: 'ready' });
})();
