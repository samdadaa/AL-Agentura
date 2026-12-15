// Drives the preview webview in host tests: the real extension code renders into a recording panel.
const vscode = require('vscode');
const previews = [];
function install(decide) {
  const original = vscode.window.createWebviewPanel;
  vscode.window.createWebviewPanel = (viewType, title) => {
    let receive = () => {}, disposed = () => {}, closed = false;
    const panel = {
      viewType, title,
      webview: {
        set html(value) {
          this._html = value;
          // Read-only report panels carry no session data and need no decision.
          if (!value.includes('id="data"')) return;
          const data = JSON.parse(value.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1]);
          const preview = { title, html: value, data, blocked: /id="confirm" disabled/.test(value), closed: () => closed,
            post: message => receive(message), dispose: () => panel.dispose() };
          previews.push(preview);
          Promise.resolve().then(async () => {
            const choice = await decide(preview);
            if (choice === 'confirm' || choice === 'cancel') receive({ type: choice, session: data.session });
            if (!closed) panel.dispose();
          });
        },
        get html() { return this._html; },
        onDidReceiveMessage(listener) { receive = listener; return { dispose: () => { receive = () => {}; } }; }
      },
      onDidDispose(listener) { disposed = listener; return { dispose: () => { disposed = () => {}; } }; },
      reveal() {},
      dispose() { if (closed) return; closed = true; disposed(); }
    };
    return panel;
  };
  return () => { vscode.window.createWebviewPanel = original; };
}
module.exports = { install, previews };
