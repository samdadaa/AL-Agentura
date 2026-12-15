// Drives the AL Agentura cockpit in host tests: the real extension code renders into a recording panel
// and the test answers with the same messages the browser client would send.
const vscode = require('vscode');
const VIEW_TYPE = 'alAgentura.cockpit';

function install() {
  const original = vscode.window.createWebviewPanel;
  const state = { pages: [], panels: 0, htmls: [], receive: () => {}, session: '', closed: false, dispose: () => {} };
  vscode.window.createWebviewPanel = (viewType, title, ...rest) => {
    if (viewType !== VIEW_TYPE) return original.call(vscode.window, viewType, title, ...rest);
    state.panels++;
    state.closed = false;
    let disposed = () => {};
    const panel = {
      viewType, title,
      webview: {
        options: {}, cspSource: 'vscode-resource:',
        asWebviewUri: uri => ({ toString: () => `vscode-resource:${uri.path}` }),
        set html(value) { state.htmls.push(value); state.session = value.match(/data-session="([A-Za-z0-9]+)"/)?.[1] ?? ''; },
        postMessage: async message => { if (message?.type === 'page') state.pages.push(message.page); return true; },
        onDidReceiveMessage(listener) { state.receive = listener; return { dispose() { state.receive = () => {}; } }; }
      },
      onDidDispose(listener) { disposed = listener; return { dispose() { disposed = () => {}; } }; },
      reveal() {},
      dispose() { if (state.closed) return; state.closed = true; disposed(); }
    };
    state.dispose = () => panel.dispose();
    return panel;
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const api = {
    state,
    get page() { return state.pages.at(-1); },
    restore: () => { vscode.window.createWebviewPanel = original; },
    /** Waits until the page on screen satisfies the predicate (and is not busy). */
    async waitFor(predicate, label = 'Seite', timeout = 30000) {
      const start = Date.now();
      for (;;) {
        const page = state.pages.at(-1);
        if (page && !page.busy && predicate(page)) return page;
        if (Date.now() - start > timeout) throw new Error(`Zeitüberschreitung: ${label}; zuletzt: ${page ? `${page.id} ${JSON.stringify(page.blocks).slice(0, 300)}` : 'keine Seite'}`);
        await sleep(25);
      }
    },
    waitId: (id, timeout) => api.waitFor(page => page.id === id, id, timeout),
    send: message => state.receive({ session: state.session, ...message }),
    async set(id, value) { const seen = state.pages.length; api.send({ type: 'set', id, value }); await api.waitFor(() => state.pages.length > seen, `Eingabe ${id}`); },
    /** Sends an action and waits for the host to answer with a new page. */
    async act(id) { const seen = state.pages.length; api.send({ type: 'action', id }); await api.waitFor(() => state.pages.length > seen, `Antwort auf ${id}`); },
    async step(id) { const seen = state.pages.length; api.send({ type: 'step', id }); await api.waitFor(() => state.pages.length > seen, `Schritt ${id}`); },
    text: () => JSON.stringify(state.pages.at(-1)),
    /** Closes the panel; pages of the closed panel are forgotten so later waits only see the next flow. */
    close() { state.dispose(); state.pages.length = 0; }
  };
  return api;
}
module.exports = { install };
