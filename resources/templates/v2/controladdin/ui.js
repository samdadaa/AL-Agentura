// Framework-free building blocks: theme, focus mode, dialog, status, list and pager.
(function (root) {
  'use strict';
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }
  function button(label, onClick, className) {
    var node = el('button', className || 'ala-button', label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }
  function setStatus(region, state, message, retry) {
    region.textContent = '';
    region.setAttribute('data-state', state);
    if (message) region.appendChild(el('span', '', message));
    if (state === 'error' && retry) region.appendChild(button('Erneut versuchen', retry));
  }
  // Every way of leaving unsaved input asks first.
  // A failing dirty check counts as dirty: unsure means ask, never discard silently.
  function confirmDiscard(isDirty) {
    var dirty = false;
    if (isDirty) { try { dirty = Boolean(isDirty()); } catch (error) { dirty = true; } }
    return !dirty || root.confirm('Ungespeicherte Änderungen verwerfen?');
  }
  // options: title, body, isDirty, onSubmit, onClose. X, Escape and outside click behave identically.
  function openDialog(host, options) {
    var opener = document.activeElement;
    var backdrop = el('div', 'ala-backdrop');
    var dialog = el('div', 'ala-dialog');
    var open = true, submitting = false;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', options.title);
    function close(force) {
      if (!open) return false;
      // While a submit is running the outcome is still unknown; only its own success may close.
      if (submitting && force !== true) return false;
      if (!force && !confirmDiscard(options.isDirty)) return false;
      open = false;
      if (backdrop.parentNode === host) host.removeChild(backdrop);
      if (opener && opener.focus && document.contains(opener)) opener.focus();
      if (options.onClose) options.onClose();
      return true;
    }
    var closeButton = button('✕', function () { close(); }, 'ala-button ala-close');
    closeButton.setAttribute('aria-label', 'Schließen');
    dialog.appendChild(closeButton);
    dialog.appendChild(el('h2', '', options.title));
    dialog.appendChild(options.body);
    var submit;
    if (options.onSubmit) {
      submit = button(options.submitLabel || 'Speichern', function () {
        if (submitting) return;
        submitting = true;
        submit.disabled = true;
        var answered = false;
        function finish(success) {
          // Only the first answer counts; answers after closing change nothing.
          if (answered || !open) return;
          answered = true;
          submitting = false;
          submit.disabled = false;
          if (success) close(true);
        }
        // The handler reports the outcome; until then no second submit is possible.
        try { options.onSubmit(finish); } catch (error) { finish(false); }
      });
      dialog.appendChild(submit);
    }
    backdrop.appendChild(dialog);
    backdrop.addEventListener('mousedown', function (event) { if (event.target === backdrop) close(); });
    backdrop.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.stopPropagation(); close(); return; }
      if (event.key !== 'Tab') return;
      var focusable = dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]');
      if (!focusable.length) { event.preventDefault(); return; }
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    host.appendChild(backdrop);
    closeButton.focus();
    return { close: close };
  }
  function toggleFocusMode(shell, toggle, force) {
    var active = force === undefined ? !shell.classList.contains('ala-focus') : force;
    shell.classList.toggle('ala-focus', active);
    toggle.textContent = active ? 'Fokusmodus verlassen' : 'Fokusmodus';
    toggle.setAttribute('aria-pressed', String(active));
  }
  function toggleTheme(shell) {
    var dark = shell.getAttribute('data-theme') !== 'dark';
    shell.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
  function renderTable(target, data, onOpen) {
    target.textContent = '';
    if (!data.rows.length) return;
    var table = el('table', 'ala-table');
    var head = el('tr');
    data.columns.forEach(function (column) { head.appendChild(el('th', '', column)); });
    table.appendChild(el('thead')).appendChild(head);
    var body = table.appendChild(el('tbody'));
    data.rows.forEach(function (row) {
      var tr = body.appendChild(el('tr'));
      tr.tabIndex = 0;
      row.cells.forEach(function (cell) {
        var td = tr.appendChild(el('td', '', cell));
        td.title = String(cell);
      });
      tr.addEventListener('click', function () { onOpen(row.id); });
      tr.addEventListener('keydown', function (event) { if (event.key === 'Enter') onOpen(row.id); });
    });
    target.appendChild(table);
  }
  function renderPager(target, data, onPage) {
    target.textContent = '';
    if (data.total <= data.pageSize) return;
    var pages = Math.ceil(data.total / data.pageSize);
    var back = button('Zurück', function () { onPage(data.page - 1); });
    var next = button('Weiter', function () { onPage(data.page + 1); });
    back.disabled = data.page <= 1;
    next.disabled = data.page >= pages;
    target.appendChild(back);
    target.appendChild(el('span', '', 'Seite ' + data.page + ' von ' + pages));
    target.appendChild(next);
  }
  root.ALAUI = { el: el, button: button, setStatus: setStatus, confirmDiscard: confirmDiscard, openDialog: openDialog,
    toggleFocusMode: toggleFocusMode, toggleTheme: toggleTheme, renderTable: renderTable, renderPager: renderPager };
}(window));
