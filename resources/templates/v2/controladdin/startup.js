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
  // Every bridge call ends either handed over to BC or with a visible error; nothing is swallowed.
  function invoke(name, args) {
    var nav = window.Microsoft && window.Microsoft.Dynamics && window.Microsoft.Dynamics.NAV;
    if (!nav) { busy(false); ui.setStatus(status, 'error', 'Kein Business-Central-Host verfügbar.'); return false; }
    try { nav.InvokeExtensibilityMethod(name, args); }
    catch (error) { busy(false); ui.setStatus(status, 'error', 'Aufruf an Business Central fehlgeschlagen.'); return false; }
    return true;
  }
  function load() {
    var id = requests.next();
    busy(true);
    ui.setStatus(status, 'loading', 'Daten werden geladen …');
    // A call that never left must not leave a timer behind that overwrites the message later.
    if (!invoke('RequestData', [id, filters.context()])) requests.accept(id);
  }
  // Returns false when the user kept their input; callers then restore what the controls show.
  function guarded(action) {
    if (!ui.confirmDiscard(dirtyCheck)) return false;
    action();
    return true;
  }

  search.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      if (search.value.trim() === filters.get('search')) return;
      // Declined: the box shows the filter that is really applied, never one that was not.
      if (!guarded(function () { filters.set('search', search.value.trim()); load(); })) search.value = filters.get('search');
    }, 250);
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
  function pageHide() { if (window.ALAApp) window.ALAApp.destroy(); }
  window.addEventListener('pagehide', pageHide);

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
      guarded(function () { if (invoke('OpenRecord', [recordId, filters.context()])) return; lastOpen = 0; });
    });
    ui.renderPager(pager, data, function (page) { guarded(function () { filters.setPage(page); load(); }); });
    ui.setStatus(status, data.rows.length ? 'success' : 'empty', data.rows.length ? data.rows.length + ' von ' + data.total + ' Datensätzen' : 'Keine Datensätze für diesen Filter.');
  };
  window.SetError = function (requestId, message) {
    if (!requests.accept(requestId)) return;
    busy(false);
    ui.setStatus(status, 'error', String(message).slice(0, 300), load);
  };

  window.ALAApp = {
    // Views with editable input register here so that every navigation path protects it.
    setDirtyCheck: function (check) { dirtyCheck = check; },
    destroy: function () {
      clearTimeout(searchTimer);
      requests.dispose();
      if (observer) observer.disconnect();
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', pageHide);
      delete window.SetData;
      delete window.SetError;
      delete window.ALAApp;
    }
  };

  invoke('ControlReady', []);
  if (window.Microsoft) load();
}());
