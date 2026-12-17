// State and bridge contract without DOM access, so it can be tested with Node.
(function (root) {
  'use strict';
  var VERSION = 1;
  var TIMEOUT_MS = 30000;
  function createFilters(initial) {
    var defaults = Object.assign({}, initial);
    var values = Object.assign({}, initial);
    var page = 1;
    return {
      set: function (key, value) { if (value === '' || value == null) delete values[key]; else values[key] = String(value).slice(0, 100); page = 1; },
      reset: function () { values = Object.assign({}, defaults); page = 1; },
      get: function (key) { return values[key] || ''; },
      setPage: function (value) { page = Math.max(1, Math.floor(value) || 1); },
      page: function () { return page; },
      // Lists, counts and drilldowns must all use this one context.
      context: function () {
        var sorted = {};
        Object.keys(values).sort().forEach(function (key) { sorted[key] = values[key]; });
        return JSON.stringify({ version: VERSION, page: page, filters: sorted });
      }
    };
  }
  // One request at a time counts; late answers and timeouts never overwrite newer state.
  function createRequests(onTimeout, timers) {
    var clock = timers || { set: function (fn, ms) { return setTimeout(fn, ms); }, clear: function (handle) { clearTimeout(handle); } };
    var latest = 0, open = false, handle;
    function stop() { if (handle !== undefined) clock.clear(handle); handle = undefined; }
    return {
      next: function () {
        latest += 1; open = true; stop();
        var id = latest;
        if (onTimeout) handle = clock.set(function () { if (id === latest && open) { open = false; onTimeout(id); } }, TIMEOUT_MS);
        return id;
      },
      isCurrent: function (id) { return id === latest; },
      accept: function (id) { if (id !== latest || !open) return false; open = false; stop(); return true; },
      pending: function () { return open; },
      dispose: function () { open = false; latest += 1; stop(); }
    };
  }
  function isText(value) { return typeof value === 'string' || typeof value === 'number'; }
  function parsePayload(json) {
    var data = JSON.parse(json);
    var valid = data && data.version === VERSION && Array.isArray(data.columns) && Array.isArray(data.rows) &&
      Number.isInteger(data.total) && data.total >= 0 && Number.isInteger(data.page) && data.page >= 1 &&
      Number.isInteger(data.pageSize) && data.pageSize >= 1 && data.rows.length <= data.pageSize && data.total >= data.rows.length &&
      data.columns.every(isText) && data.rows.every(function (row) {
        return row && typeof row.id === 'string' && Array.isArray(row.cells) && row.cells.length === data.columns.length && row.cells.every(isText);
      });
    if (!valid) throw new Error('The response does not match the bridge contract.');
    return data;
  }
  var api = { version: VERSION, timeoutMs: TIMEOUT_MS, createFilters: createFilters, createRequests: createRequests, parsePayload: parsePayload };
  root.ALA = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof window !== 'undefined' ? window : globalThis));
