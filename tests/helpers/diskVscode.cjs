/** A read-only `vscode` on the real file system: enough for indexing and building context packages. */
const fs = require('node:fs');
const nodePath = require('node:path');
const Module = require('node:module');

/** As in VS Code: `uri.path` uses forward slashes and starts with one, also for Windows drive paths. */
const uriPath = native => { const slashed = native.replace(/\\/g, '/'); return slashed.startsWith('/') ? slashed : `/${slashed}`; };
const fsPath = path => (/^\/[A-Za-z]:/.test(path) ? path.slice(1) : path);

function diskVscode(folders) {
  const uri = native => { const path = uriPath(native); return { scheme: 'file', path, fsPath: fsPath(path), query: '', fragment: '', toString: () => `file://${path}`, with: change => uri(change.path ?? path) }; };
  const clipboard = [];
  const type = stat => (stat.isSymbolicLink() ? 64 : stat.isDirectory() ? 2 : 1);
  const missing = () => { const error = new Error('not found'); error.code = 'FileNotFound'; return error; };
  const real = target => { try { return fs.lstatSync(target.fsPath); } catch { throw missing(); } };
  class FileSystemError extends Error { }
  const vscode = {
    Uri: { file: uri, joinPath: (base, ...parts) => uri(nodePath.posix.join(base.path, ...parts)) },
    FileType: { File: 1, Directory: 2, SymbolicLink: 64 }, FileSystemError, CancellationError: class extends Error { },
    ProgressLocation: { Notification: 15 }, Position: class { },
    workspace: {
      workspaceFolders: folders.map((path, index) => ({ uri: uri(path), name: nodePath.basename(path), index })),
      getConfiguration: () => ({ get: () => undefined }),
      fs: {
        stat: async target => { const stat = real(target); return { type: type(stat), size: stat.size, mtime: stat.mtimeMs }; },
        readFile: async target => { real(target); return fs.readFileSync(target.fsPath); },
        readDirectory: async target => { real(target); return fs.readdirSync(target.fsPath, { withFileTypes: true }).map(item => [item.name, item.isSymbolicLink() ? 64 : item.isDirectory() ? 2 : 1]); }
      }
    },
    window: {
      withProgress: (_options, task) => task({ report() { } }, { isCancellationRequested: false }),
      showWarningMessage: async () => undefined, showWorkspaceFolderPick: async () => vscode.window.picked, picked: undefined
    },
    extensions: { getExtension: () => undefined },
    commands: { registerCommand: (id, run) => { vscode.commands.registered[id] = run; return { dispose() { } }; }, registered: {}, executeCommand: async () => undefined },
    env: { clipboard: { writeText: async text => { clipboard.push(text); } } }
  };
  return { vscode, uri, clipboard };
}

/** Loads compiled modules against this stub. */
function withVscode(vscode, ids) {
  const load = Module._load;
  for (const key of Object.keys(require.cache)) if (key.includes(`${nodePath.sep}out${nodePath.sep}`)) delete require.cache[key];
  Module._load = (request, ...rest) => (request === 'vscode' ? vscode : load(request, ...rest));
  try { return ids.map(id => require(id)); } finally { Module._load = load; }
}

module.exports = { diskVscode, withVscode, uriPath };
