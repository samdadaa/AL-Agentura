// Wires the generic shell to the bridge. Business content and rules belong to AL.
(function () {
  'use strict';
  // Re-initialisation must not leave a second shell, timers or handlers behind.
  if (window.ALAApp) window.ALAApp.destroy();
  var host = document.getElementById('controlAddIn') || document.body;
  host.textContent = '';
  var ui = window.ALAUI;
  var filters = window.ALA.createFilters({});
  var dirtyCheck, searchTimer, observer, lastOpen = 0;
  var shell = ui.el('div', 'ala-shell');
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) shell.setAttribute('data-theme', 'dark');
  var nav = shell.appendChild(ui.el('nav', 'ala-nav'));
  var search = ui.el('input', 'ala-search');
  search.type = 'search';
  search.maxLength = 100;
  search.setAttribute('aria-label', 'Suchen');
  search.placeholder = 'Suchen';
  var status = ui.el('div', 'ala-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  var content = ui.el('main', 'ala-content');
  var pager = ui.el('div', 'ala-pager');
  var refresh;

  var requests = window.ALA.createRequests(function () {
    busy(false);
    ui.setStatus(status, 'error', 'Keine Antwort von Business Central.', load);
  });
  function busy(active) {
    if (refresh) refresh.disabled = active;
    content.setAttribute('aria-busy', String(active));
  }
  function invoke(name, args) {
    var nav = window.Microsoft && window.Microsoft.Dynamics && window.Microsoft.Dynamics.NAV;
    if (!nav) { busy(false); ui.setStatus(status, 'error', 'Kein Business-Central-Host verfügbar.'); return false; }
    nav.InvokeExtensibilityMethod(name, args);
    return true;
  }
  function load() {
    var id = requests.next();
    busy(true);
    ui.setStatus(status, 'loading', 'Daten werden geladen …');
    invoke('RequestData', [id, filters.context()]);
  }
  function guarded(action) {
    if (ui.confirmDiscard(dirtyCheck)) action();
  }

  search.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { guarded(function () { filters.set('search', search.value); load(); }); }, 250);
  });
  nav.appendChild(search);
  refresh = nav.appendChild(ui.button('Aktualisieren', function () { if (!requests.pending()) guarded(load); }));
  nav.appendChild(ui.button('Filter zurücksetzen', function () { guarded(function () { filters.reset(); search.value = ''; load(); }); }));
  var focus = ui.button('Fokusmodus', function () { ui.toggleFocusMode(shell, focus); });
  focus.setAttribute('aria-pressed', 'false');
  nav.appendChild(focus);
  nav.appendChild(ui.button('Hell/Dunkel', function () { ui.toggleTheme(shell); }));
  shell.appendChild(status);
  shell.appendChild(content);
  shell.appendChild(pager);
  shell.addEventListener('keydown', function (event) { if (event.key === 'Escape' && shell.classList.contains('ala-focus')) ui.toggleFocusMode(shell, focus, false); });
  host.appendChild(shell);

  if (window.ResizeObserver) {
    observer = new window.ResizeObserver(function (entries) { shell.classList.toggle('ala-narrow', entries[0].contentRect.width < 480); });
    observer.observe(shell);
  }
  function beforeUnload(event) { if (dirtyCheck && dirtyCheck()) { event.preventDefault(); event.returnValue = ''; } }
  window.addEventListener('beforeunload', beforeUnload);

  window.SetData = function (requestId, payload) {
    if (!requests.accept(requestId)) return;
    busy(false);
    var data;
    try { data = window.ALA.parsePayload(payload); }
    catch (error) { ui.setStatus(status, 'error', error.message, load); return; }
    ui.renderTable(content, data, function (recordId) {
      // A double click must not open the record twice.
      var now = Date.now();
      if (now - lastOpen < 800) return;
      lastOpen = now;
      guarded(function () { invoke('OpenRecord', [recordId, filters.context()]); });
    });
    ui.renderPager(pager, data, function (page) { guarded(function () { filters.setPage(page); load(); }); });
    ui.setStatus(status, data.rows.length ? 'success' : 'empty', data.rows.length ? data.rows.length + ' von ' + data.total + ' Datensätzen' : 'Keine Datensätze für diesen Filter.');
  };
  window.SetError = function (requestId, message) {
    if (!requests.accept(requestId)) return;
    busy(false);
    ui.setStatus(status, 'error', String(message), load);
  };

  window.ALAApp = {
    // Views with editable input register here so that every navigation path protects it.
    setDirtyCheck: function (check) { dirtyCheck = check; },
    destroy: function () {
      clearTimeout(searchTimer);
      requests.dispose();
      if (observer) observer.disconnect();
      window.removeEventListener('beforeunload', beforeUnload);
      delete window.SetData;
      delete window.SetError;
      delete window.ALAApp;
    }
  };

  invoke('ControlReady', []);
  if (window.Microsoft) load();
}());
