#!/usr/bin/env node
// AL Agentura quality gate runner (contract version 1). No dependencies.
// Usage: node harness/run.mjs [--root DIR] [--gate ID]... [--static|--build|--automated] [--since COMMIT] [--list] [--json] [--evidence] [--status] [--doctor]
// Exit: 0 all required gates pass, 1 a gate failed, 2 required gate blocked/skipped, 3 cancelled, 4 configuration error.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONTRACT_VERSION = 1;
const SKIP = new Set(['.git', 'node_modules', '.alpackages', '.alcache', '.snapshots', '.output']);
const LOG_LIMIT = 4000, TEXT_LIMIT = 1024 * 1024;

export function walk(root, relative = '', found = []) {
  for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const child = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) { if (!SKIP.has(entry.name) && child !== 'harness/evidence') walk(root, child, found); }
    else if (entry.isFile() && !/\.app$|\.g\.xlf$/i.test(entry.name)) found.push(child);
  }
  return found;
}
const read = (root, file) => {
  const full = path.join(root, file);
  return fs.statSync(full).size > TEXT_LIMIT ? '' : fs.readFileSync(full, 'utf8').replace(/^﻿/, '');
};
export function fingerprint(root) {
  const hash = createHash('sha256');
  for (const file of walk(root)) hash.update(file).update('\0').update(fs.readFileSync(path.join(root, file))).update('\0');
  return hash.digest('hex');
}
export function redact(text, root) {
  let value = String(text).split(root).join('.').split(os.homedir()).join('~');
  value = value.replace(/(bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[entfernt]')
    .replace(/((?:password|passwd|pwd|secret|token|api[-_]?key|client[-_]?secret)["']?\s*[:=]\s*["']?)[^\s"',;]+/gi, '$1[entfernt]')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[Schlüssel entfernt]');
  return value.length > LOG_LIMIT ? '…' + value.slice(-LOG_LIMIT) : value;
}
/** Remove AL comments; keep or blank string literals. */
export function stripAl(source, keepStrings = false) {
  return source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^'\n]|'')*'/g, m => (m.startsWith("'") ? (keepStrings ? m : "''") : ' '));
}

function apps(root) {
  const specFile = path.join(root, 'al-agentura.json');
  if (fs.existsSync(specFile)) {
    const spec = JSON.parse(read(root, 'al-agentura.json'));
    if (Array.isArray(spec.apps) && spec.apps.length) return spec.apps.map(app => {
      const folder = String(app.path || '');
      if (path.isAbsolute(folder) || folder.split(/[\\/]/).includes('..')) throw new Error('App-Pfad verlässt das Projekt.');
      return folder;
    });
  }
  return [''];
}
/** App folders in build order: test apps last. */
function appJson(root, app) {
  const file = app ? `${app}/app.json` : 'app.json';
  if (!fs.existsSync(path.join(root, file))) return undefined;
  try { return JSON.parse(read(root, file)); } catch { return null; }
}
const TEST_LIBRARIES = new Set(['library assert', 'any', 'test runner', 'library variable storage', 'tests-testlibraries']);
/** Symbol packages the compiler needs that are neither present nor built by this project. */
export function missingSymbols(root, app) {
  const data = appJson(root, app);
  if (!data) return [];
  const own = new Set(apps(root).map(other => String(appJson(root, other)?.id || '').toLowerCase()).filter(Boolean));
  const folder = path.join(root, app, '.alpackages');
  const present = fs.existsSync(folder) ? fs.readdirSync(folder).filter(name => /\.app$/i.test(name)).map(name => name.toLowerCase()) : [];
  const wanted = [...(data.platform ? [['Microsoft', 'System']] : []), ...(data.application ? [['Microsoft', 'Application']] : []),
    ...(data.dependencies || []).filter(d => !own.has(String(d.id || d.appId || '').toLowerCase())).map(d => [d.publisher, d.name])];
  if (!wanted.length && !present.length) return ['Microsoft System'];
  return wanted.filter(([publisher, name]) => {
    const prefix = `${publisher}_${name}_`.toLowerCase();
    return !present.some(file => file.startsWith(prefix) && /^\d/.test(file.slice(prefix.length)));
  }).map(([publisher, name]) => `${publisher} ${name}`);
}
const OBJECT = /^\s*(table|tableextension|page|pageextension|pagecustomization|codeunit|report|reportextension|query|xmlport|enum|enumextension|permissionset|permissionsetextension|interface|controladdin|profile|entitlement)\s+(?:\d+\s+)?("[^"\n]+"|[A-Za-z_]\w*)/gim;

const inApp = (file, app, all) => (app ? file.startsWith(app + '/') : !all.some(other => other && file.startsWith(other + '/')));
const failed = (reason, file, next) => ({ status: 'fail', reason, ...(file ? { file } : {}), next });
const passed = reason => ({ status: 'pass', reason });
const blocked = (reason, next) => ({ status: 'blocked', reason, next });

function addIns(root) {
  const files = walk(root);
  return files.filter(f => /\.al$/i.test(f)).flatMap(file => {
    const source = stripAl(read(root, file), true);
    const head = /^\s*controladdin\s+("[^"]+"|\w+)/im.exec(source);
    if (!head) return [];
    const app = apps(root).filter(a => a && file.startsWith(a + '/'))[0] || '';
    const names = keyword => [...source.matchAll(new RegExp(`^\\s*${keyword}\\s+(\\w+)\\s*\\(`, 'gim'))].map(m => m[1]);
    const paths = property => [...source.matchAll(new RegExp(`^\\s*${property}\\s*=\\s*([^;]+);`, 'gim'))]
      .flatMap(m => [...m[1].matchAll(/'((?:[^']|'')*)'/g)].map(x => x[1]))
      .filter(value => !/^https?:/i.test(value));
    const scripts = [...paths('Scripts'), ...paths('StartupScript')];
    return [{ file, app, name: head[1].replace(/"/g, ''), events: names('event'), procedures: names('procedure'), scripts,
      resources: [...scripts, ...paths('StyleSheets'), ...paths('RecreateScript'), ...paths('RefreshScript'), ...paths('Images')],
      external: /^\s*(?:Scripts|StyleSheets|StartupScript)\s*=[^;]*'https?:/im.test(source) }];
  });
}

export const CHECKS = {
  spec(root) {
    if (!fs.existsSync(path.join(root, 'al-agentura.json'))) return blocked('al-agentura.json fehlt.', 'Spezifikation mit AL Agentura erzeugen.');
    const spec = JSON.parse(read(root, 'al-agentura.json'));
    if (spec.schemaVersion !== 1) return failed('Unbekannte Spec-Version.', 'al-agentura.json', 'Passende AL-Agentura-Version verwenden.');
    for (const module of spec.modules || []) {
      const app = (spec.apps || []).find(a => a.id === module.app);
      const folder = [app && app.path, 'src', module.name].filter(Boolean).join('/');
      if (!fs.existsSync(path.join(root, folder))) return failed(`Modulordner fehlt: ${folder}`, 'al-agentura.json', 'Ordner anlegen oder Spec anpassen.');
    }
    return passed('Spezifikation und Modulordner stimmen überein.');
  },
  'app-json'(root) {
    const ids = new Set();
    for (const app of apps(root)) {
      const file = app ? `${app}/app.json` : 'app.json';
      if (!fs.existsSync(path.join(root, file))) return blocked(`${file} fehlt.`, 'AL-Konfiguration erstellen (z. B. AL: Go!).');
      let data;
      try { data = JSON.parse(read(root, file)); } catch { return failed('Ungültiges JSON.', file, 'JSON korrigieren.'); }
      for (const key of ['id', 'name', 'publisher', 'version']) if (typeof data[key] !== 'string' || !data[key]) return failed(`Feld ${key} fehlt.`, file, 'Feld ergänzen.');
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(data.version)) return failed('Version muss vier Zahlen haben (1.0.0.0).', file, 'version korrigieren.');
      if (data.runtime !== undefined && !/^\d+\.\d+$/.test(String(data.runtime))) return failed('Ungültige runtime.', file, 'runtime wie 15.0 angeben.');
      if (ids.has(data.id.toLowerCase())) return failed('App-ID doppelt vergeben.', file, 'Eigene GUID verwenden.');
      ids.add(data.id.toLowerCase());
    }
    return passed('app.json vollständig.');
  },
  'al-ids'(root) {
    const all = apps(root), files = walk(root).filter(f => /\.al$/i.test(f));
    for (const app of all) {
      const config = path.join(root, app, 'app.json');
      let ranges = [];
      if (fs.existsSync(config)) { try { const data = JSON.parse(read(root, path.join(app, 'app.json'))); ranges = data.idRanges || (data.idRange ? [data.idRange] : []); } catch { /* app-json reports it */ } }
      const seen = new Map();
      for (const file of files.filter(f => inApp(f, app, all))) {
        for (const match of stripAl(read(root, file)).matchAll(/^\s*(table|tableextension|page|pageextension|codeunit|report|reportextension|query|xmlport|enum|enumextension|permissionset|permissionsetextension)\s+(\d+)/gim)) {
          const key = `${match[1].toLowerCase()} ${match[2]}`;
          if (seen.has(key)) return failed(`Doppelte Objekt-ID ${key} (auch ${seen.get(key)}).`, file, 'Freie ID vergeben.');
          seen.set(key, file);
          const id = Number(match[2]);
          if (ranges.length && !ranges.some(r => id >= r.from && id <= r.to)) return failed(`ID ${key} außerhalb von idRanges.`, file, 'ID oder Bereich anpassen.');
        }
      }
    }
    return passed('Keine doppelten oder bereichsfremden Objekt-IDs gefunden (Textprüfung).');
  },
  dependencies(root) {
    const all = apps(root).map(folder => ({ folder, data: appJson(root, folder) })).filter(app => app.data);
    if (!all.length) return blocked('Keine app.json vorhanden.', 'AL-Konfiguration erstellen.');
    for (const app of all) {
      const file = app.folder ? `${app.folder}/app.json` : 'app.json';
      for (const dependency of app.data.dependencies || []) {
        const id = String(dependency.id || dependency.appId || '').toLowerCase();
        if (!id || !dependency.name || !dependency.publisher || !dependency.version) return failed('Abhängigkeit unvollständig (id, name, publisher, version).', file, 'Abhängigkeit ergänzen.');
        const own = all.find(other => String(other.data.id || '').toLowerCase() === id);
        if (own && (own.data.name !== dependency.name || own.data.version !== dependency.version)) return failed(`Abhängigkeit zu ${own.data.name} passt nicht zu deren app.json.`, file, 'Name und Version angleichen.');
      }
    }
    return passed('Abhängigkeiten vollständig und zwischen Projekt-Apps stimmig.');
  },
  separation(root) {
    const spec = fs.existsSync(path.join(root, 'al-agentura.json')) ? JSON.parse(read(root, 'al-agentura.json')) : {};
    const all = apps(root), tests = (spec.apps || []).filter(app => app.role === 'test').map(app => String(app.path || ''));
    const testIds = new Set(tests.map(folder => String(appJson(root, folder)?.id || '').toLowerCase()).filter(Boolean));
    for (const app of all.filter(folder => !tests.includes(folder))) {
      const file = app ? `${app}/app.json` : 'app.json';
      for (const dependency of appJson(root, app)?.dependencies || []) {
        if (testIds.has(String(dependency.id || dependency.appId || '').toLowerCase()) || TEST_LIBRARIES.has(String(dependency.name || '').toLowerCase())) return failed(`Produktiv-App hängt von Testpaket ${dependency.name} ab.`, file, 'Abhängigkeit in die Test-App verschieben.');
      }
      for (const source of walk(root).filter(f => /\.al$/i.test(f) && inApp(f, app, all))) {
        if (/\bSubtype\s*=\s*(Test|TestRunner)\b/i.test(stripAl(read(root, source)))) return failed('Testcode in der Produktiv-App.', source, 'In die Test-App verschieben.');
      }
    }
    return passed('Kein Testcode und keine Testpakete in der Produktiv-App.');
  },
  'nested-app'(root) {
    const own = new Set(apps(root).map(folder => folder.replace(/\\/g, '/')));
    const nested = walk(root).filter(f => /(^|\/)app\.json$/i.test(f)).map(f => f.replace(/\/?app\.json$/i, ''))
      .filter(folder => folder && !own.has(folder) && [...own].some(app => !app || folder.startsWith(`${app}/`)));
    if (nested.length) return failed(`App „${nested[0]}“ liegt innerhalb einer anderen App; der Compiler übernimmt deren Quelltext in die Haupt-App.`, `${nested[0]}/app.json`, 'Den Ordner neben die Haupt-App verschieben (gemeinsamer Elternordner) und in VS Code als Multi-Root-Workspace öffnen.');
    return passed('Keine verschachtelten Apps.');
  },
  naming(root) {
    const specFile = path.join(root, 'al-agentura.json');
    const affix = fs.existsSync(specFile) ? String(JSON.parse(read(root, 'al-agentura.json')).affix || '') : '';
    for (const file of walk(root).filter(f => /\.al$/i.test(f))) {
      for (const match of stripAl(read(root, file)).matchAll(OBJECT)) {
        const name = match[2].replace(/"/g, ''), limit = /^permissionset$/i.test(match[1]) ? 20 : 30;
        if (name.length > limit) return failed(`Objektname „${name}“ ist länger als ${limit} Zeichen.`, file, 'Namen kürzen.');
        if (affix && !name.toLowerCase().includes(affix.toLowerCase())) return failed(`Objektname „${name}“ ohne Affix ${affix}.`, file, 'Affix ergänzen.');
      }
    }
    return passed(affix ? `Namenslängen und Affix ${affix} geprüft (Textprüfung).` : 'Namenslängen geprüft (Textprüfung); kein Affix festgelegt.');
  },
  guidelines(root) {
    const standard = 'docs/engineering/AL_STANDARD.md';
    if (!fs.existsSync(path.join(root, standard))) return failed('AL-Entwicklungsregeln fehlen.', standard, 'Über „AL Agent: Improve Project“ ergänzen.');
    if (!fs.existsSync(path.join(root, 'AGENTS.md')) || !read(root, 'AGENTS.md').includes('AL_STANDARD.md')) return failed('AGENTS.md verweist nicht auf die AL-Regeln.', 'AGENTS.md', `Verweis auf ${standard} ergänzen.`);
    return passed('AL-Regeln vorhanden und aus AGENTS.md erreichbar (keine inhaltliche Code-Prüfung).');
  },
  symbols(root) {
    const missing = apps(root).flatMap(app => missingSymbols(root, app).map(name => `${app || '.'}: ${name}`));
    return missing.length ? blocked(`Symbole fehlen: ${missing.join(', ')}`, '„AL: Download symbols“ je App ausführen.') : passed('Benötigte Symbolpakete liegen in .alpackages (Versionen prüft der Compiler).');
  },
  references(root) {
    for (const file of walk(root).filter(f => /\.md$/i.test(f))) {
      const text = read(root, file).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
      for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = match[1].split('#')[0];
        if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
        let decoded;
        try { decoded = decodeURIComponent(target); } catch { decoded = target; }
        if (!fs.existsSync(path.resolve(root, path.dirname(file), decoded))) return failed(`Verweis ohne Ziel: ${target}`, file, 'Verweis oder Datei korrigieren.');
      }
    }
    for (const addIn of addIns(root)) {
      if (addIn.external) return failed('Externe Ressource im ControlAddIn.', addIn.file, 'Ressource lokal bündeln.');
      for (const resource of addIn.resources) if (!fs.existsSync(path.join(root, addIn.app, resource))) return failed(`Ressource fehlt: ${resource}`, addIn.file, 'Pfad korrigieren.');
    }
    return passed('Markdown-Verweise und ControlAddIn-Ressourcen vorhanden.');
  },
  bridge(root) {
    const found = addIns(root);
    if (!found.length) return blocked('Kein ControlAddIn-Objekt gefunden.', 'ControlAddIn anlegen oder Gate entfernen.');
    for (const addIn of found) {
      const scripts = addIn.scripts.map(s => path.join(addIn.app, s)).filter(s => fs.existsSync(path.join(root, s))).map(s => read(root, s)).join('\n')
        .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/[^\n]*/gm, '');
      for (const name of addIn.procedures) {
        if (!new RegExp(`(window\\.${name}\\s*=|function\\s+${name}\\s*\\()`).test(scripts)) return failed(`AL-Prozedur ${name} hat keine JS-Funktion.`, addIn.file, `window.${name} implementieren.`);
      }
      const invoked = new Set([...scripts.matchAll(/(?:InvokeExtensibilityMethod|invoke)\s*\(\s*['"](\w+)['"]/g)].map(m => m[1]));
      for (const name of addIn.events) if (!invoked.has(name)) return failed(`AL-Event ${name} wird in JS nie ausgelöst.`, addIn.file, 'Aufruf ergänzen oder Event entfernen.');
      for (const name of invoked) if (!addIn.events.includes(name)) return failed(`JS ruft nicht deklariertes Event ${name} auf.`, addIn.file, 'Event in AL deklarieren.');
    }
    return passed('Events und Prozeduren stimmen statisch überein (kein BC-Nachweis).');
  },
  async 'js-syntax'(root, gate, context) {
    const files = walk(root).filter(f => /\.(js|mjs)$/i.test(f));
    if (!files.length) return blocked('Keine JavaScript-Dateien.', 'Gate entfernen oder Skripte anlegen.');
    for (const file of files) {
      const result = await execute([process.execPath, '--check', file], root, gate.timeoutSeconds, context);
      if (result.status !== 'pass') return { ...result, file, next: 'Syntaxfehler korrigieren.' };
    }
    return passed(`${files.length} Dateien ohne Syntaxfehler.`);
  },
  secrets(root) {
    for (const file of walk(root)) {
      if (/(^|\/)\.env(\.|$)/.test(file) && !/\.example$/.test(file)) return failed('.env-Datei im Projekt.', file, 'Entfernen und ignorieren.');
      if (!/\.(al|js|mjs|json|md|yml|yaml|xml|txt|ps1|sh|config)$/i.test(file)) continue;
      if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|(?:password|client[-_]?secret|api[-_]?key|access[-_]?token)["']?\s*[:=]\s*["'][^"'$<{\s]{8,}["']/i.test(read(root, file))) {
        return failed('Mögliches Geheimnis (Wert wird nicht ausgegeben).', file, 'Entfernen und Zugang erneuern.');
      }
    }
    return passed('Keine der geprüften Muster gefunden (keine Garantie).');
  }
};

const directories = folder => { try { return fs.readdirSync(folder); } catch { return []; } };
const newest = (a, b) => a.localeCompare(b, 'en', { numeric: true });
/**
 * Finds the AL Language tools without user-specific settings. Project files never influence the result.
 * Overrides: AL_EXTENSION_PATH, ALC_DLL, DOTNET_PATH.
 */
export function detectTools(root, env = process.env, home = os.homedir()) {
  let extension = env.AL_EXTENSION_PATH;
  if (!extension) {
    extension = ['.vscode', '.vscode-server', '.vscode-insiders'].flatMap(base => directories(path.join(home, base, 'extensions'))
      .filter(name => /^ms-dynamics-smb\.al-\d/.test(name)).map(name => ({ name, full: path.join(home, base, 'extensions', name) })))
      .sort((a, b) => newest(a.name, b.name)).pop()?.full;
  }
  const bin = extension ? path.join(extension, 'bin') : undefined;
  const alc = [env.ALC_DLL, bin && path.join(bin, 'alc.dll')].find(file => file && fs.existsSync(file));
  const analyzers = {};
  const analyzerFolder = alc ? path.dirname(alc) : bin;
  for (const name of ['CodeCop', 'UICop', 'AppSourceCop', 'PerTenantExtensionCop']) {
    const file = analyzerFolder && [path.join(analyzerFolder, `Microsoft.Dynamics.Nav.${name}.dll`), path.join(analyzerFolder, 'Analyzers', `Microsoft.Dynamics.Nav.${name}.dll`)].find(f => fs.existsSync(f));
    if (file) analyzers[name] = file;
  }
  let major = 0;
  if (alc) {
    try {
      const options = JSON.parse(fs.readFileSync(alc.replace(/\.dll$/i, '.runtimeconfig.json'), 'utf8')).runtimeOptions;
      major = parseInt((options.framework || options.frameworks?.[0])?.version, 10) || 0;
    } catch { /* unknown requirement: any .NET is accepted */ }
  }
  const exe = process.platform === 'win32' ? 'dotnet.exe' : 'dotnet';
  const storage = ['Library/Application Support/Code/User', '.config/Code/User', 'AppData/Roaming/Code/User', '.vscode-server/data/User']
    .map(folder => path.join(home, folder, 'globalStorage/ms-dotnettools.vscode-dotnet-runtime/.dotnet'));
  const inside = file => root && (file + path.sep).startsWith(path.resolve(root) + path.sep);
  const candidates = [env.DOTNET_PATH, env.DOTNET_ROOT && path.join(env.DOTNET_ROOT, exe),
    ...String(env.PATH || '').split(path.delimiter).filter(entry => path.isAbsolute(entry)).map(entry => path.join(entry, exe)),
    `/usr/local/share/dotnet/${exe}`, env.ProgramFiles && path.join(env.ProgramFiles, 'dotnet', exe),
    ...storage.flatMap(folder => directories(folder).sort(newest).reverse().map(version => path.join(folder, version, exe)))];
  const dotnet = candidates.find(file => {
    if (!file || !fs.existsSync(file) || inside(file)) return false;
    if (!major) return true;
    return directories(path.join(path.dirname(fs.realpathSync(file)), 'shared', 'Microsoft.NETCore.App')).some(version => parseInt(version, 10) === major);
  });
  return { extension, extensionVersion: extension ? /al-([\d.]+)$/.exec(extension)?.[1] : undefined, alc, dotnet, dotnetRequired: major || undefined, analyzers };
}

/** Facts for the readiness check. Reads only; starts no program. */
export function doctor(root, env, home) {
  const tools = detectTools(root, env, home);
  const appFacts = apps(root).map(app => {
    const data = appJson(root, app);
    let launch = 'missing';
    const file = app ? `${app}/.vscode/launch.json` : '.vscode/launch.json';
    if (fs.existsSync(path.join(root, file))) {
      const text = read(root, file);
      launch = /YOUR_/.test(text) ? 'placeholder' : /"type"\s*:\s*"al"/.test(text) ? 'configured' : 'missing';
    }
    const complete = data && ['id', 'name', 'publisher', 'version'].every(key => typeof data[key] === 'string' && data[key]) && (data.idRanges || data.idRange) && data.runtime;
    return { path: app, appJson: data === undefined ? 'missing' : data === null ? 'invalid' : complete ? 'ok' : 'incomplete', missingSymbols: missingSymbols(root, app), launch };
  });
  const sources = walk(root);
  let build = 'none', sandbox = 'none', config;
  try { config = loadConfig(root); } catch { /* no harness */ }
  if (config) {
    const gate = config.gates.find(g => g.sandbox);
    if (gate) sandbox = gate.sandbox.type === 'Sandbox' && gate.sandbox.name && !/YOUR_|^prod/i.test(gate.sandbox.name) && gate.command?.length ? 'configured' : 'unconfigured';
    const evidence = path.join(root, 'harness/evidence/latest.json');
    const required = config.gates.filter(g => g.kind === 'compiler').map(g => g.id);
    if (required.length && fs.existsSync(evidence)) {
      try {
        const stored = JSON.parse(fs.readFileSync(evidence, 'utf8'));
        const results = required.map(id => stored.results.find(r => r.id === id)?.status);
        build = stored.fingerprint !== fingerprint(root) ? 'stale' : results.every(status => status === 'pass') ? 'verified' : results.includes('fail') ? 'failed' : 'none';
      } catch { build = 'none'; }
    }
  }
  return { contractVersion: CONTRACT_VERSION, project: fs.existsSync(path.join(root, 'al-agentura.json')) || appFacts.some(a => a.appJson !== 'missing'),
    tools: { extension: tools.extension ? redact(tools.extension, root) : undefined, extensionVersion: tools.extensionVersion, alc: Boolean(tools.alc), dotnet: Boolean(tools.dotnet), dotnetRequired: tools.dotnetRequired, analyzers: Object.keys(tools.analyzers) },
    apps: appFacts, templates: sources.filter(f => /\.al\.template$/i.test(f)), harness: Boolean(config), build, sandbox };
}

export function execute(command, root, timeoutSeconds, context) {
  return new Promise(resolve => {
    let log = '', full = '', ended = false, reason;
    const windows = process.platform === 'win32';
    const child = spawn(command[0], command.slice(1), { cwd: root, shell: false, detached: !windows, stdio: ['ignore', 'pipe', 'pipe'] });
    const kill = () => {
      try { if (windows) spawn('taskkill', ['/pid', String(child.pid), '/t', '/f']); else process.kill(-child.pid, 'SIGKILL'); }
      catch { /* already gone */ }
    };
    const timer = setTimeout(() => { reason = 'timeout'; kill(); }, (timeoutSeconds || 600) * 1000);
    const onCancel = () => { reason = 'cancel'; kill(); };
    context.signal.addEventListener('abort', onCancel, { once: true });
    const collect = data => { log = (log + data).slice(-LOG_LIMIT * 2); if (full.length < TEXT_LIMIT * 4) full += data; };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const done = result => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      context.signal.removeEventListener('abort', onCancel);
      resolve({ ...result, ...(context.analyze ? context.analyze(full) : {}), log: redact(log, root) });
    };
    child.on('error', error => done(error.code === 'ENOENT' ? blocked(`Werkzeug nicht gefunden: ${command[0]}`, 'Werkzeug installieren oder Gate konfigurieren.') : failed(`Start fehlgeschlagen: ${error.code}`)));
    child.on('close', code => {
      if (reason === 'cancel') done({ status: 'cancelled', reason: 'Abgebrochen.' });
      else if (reason === 'timeout') done(failed(`Zeitlimit ${timeoutSeconds || 600}s überschritten.`, undefined, 'Ursache prüfen oder Limit anpassen.'));
      else done(code === 0 ? { ...passed('Exitcode 0.'), exitCode: 0 } : { ...failed(`Exitcode ${code}.`, undefined, 'Ausgabe prüfen.'), exitCode: code });
    });
    if (context.signal.aborted) onCancel();
  });
}

/** A compiler exit code alone does not show whether the analyzers ran or what they reported. */
export function analyzerOutcome(output) {
  if (/\bAD0001\b|analyzer[^\n]*(could not be (found|loaded)|cannot be (found|loaded))/i.test(output)) return { status: 'blocked', reason: 'Analyzer konnte nicht geladen werden.', next: 'AL Language aktualisieren oder neu installieren.' };
  const warnings = (output.match(/\bwarning [A-Z]{2,3}\d{3,4}\b/g) || []).length;
  return { warnings };
}

async function runGate(root, config, gate, context) {
  for (const id of gate.dependsOn || []) {
    const before = context.results.find(r => r.id === id);
    if (before && ['fail', 'blocked', 'cancelled'].includes(before.status)) return blocked(`Vorgänger nicht bestanden: ${id}`, 'Zuerst den Vorgänger beheben.');
  }
  for (const required of gate.requiresPaths || []) if (!fs.existsSync(path.join(root, required))) return blocked(`Voraussetzung fehlt: ${required}`, gate.hint || 'Voraussetzung schaffen.');
  if (gate.type === 'manual') {
    const file = 'harness/evidence/manual.json';
    const entry = fs.existsSync(path.join(root, file)) ? JSON.parse(read(root, file))[gate.id] : undefined;
    if (!entry || !['pass', 'fail'].includes(entry.status)) return blocked('Manueller Nachweis fehlt.', gate.hint || `Ergebnis in ${file} festhalten.`);
    if (entry.fingerprint !== context.fingerprint) return blocked('Manueller Nachweis ist veraltet (Inhalt geändert).', 'Erneut prüfen.');
    return { status: entry.status, reason: `Manuell ${entry.date || ''} ${entry.note || ''}`.trim() };
  }
  if (gate.sandbox) {
    const environment = gate.sandbox;
    if (environment.type === 'Production') return failed('Produktive Umgebung ist für Testläufe gesperrt.', 'harness/harness.config.json', 'Sandbox konfigurieren.');
    if (environment.type !== 'Sandbox' || !environment.name || /YOUR_|^prod/i.test(environment.name)) return blocked('Keine verifizierte Sandbox konfiguriert.', 'sandbox.type = "Sandbox" und Namen eintragen.');
  }
  if (gate.type === 'builtin') {
    if (!Object.hasOwn(CHECKS, gate.check)) return blocked(`Unbekannte Prüfung: ${gate.check}`, 'Runner aktualisieren.');
    return CHECKS[gate.check](root, gate, context);
  }
  if (!Array.isArray(gate.command) || !gate.command.length) return blocked('Kein Befehl konfiguriert.', gate.hint || 'command in harness/harness.config.json eintragen.');
  const missing = [];
  let tools;
  const found = () => (tools ||= detectTools(root));
  const command = gate.command.map(part => String(part)
    .replace(/\$\{env:([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, name) => process.env[name] ?? (missing.push(`Umgebungsvariable ${name}`), m))
    .replace(/\$\{al:alc\}/g, m => found().alc ?? (missing.push('AL-Compiler (Erweiterung „AL Language“)'), m))
    .replace(/\$\{al:analyzers:([A-Za-z,]+)\}/g, (m, names) => names.split(',').map(name => found().analyzers[name] ?? (missing.push(`Analyzer ${name}`), m)).join(',')));
  if (missing.length) return blocked(`Voraussetzung fehlt: ${[...new Set(missing)].join(', ')}`, gate.hint || 'Voraussetzung schaffen.');
  // The executable is literal: it must come from the allow list, never from the environment or project.
  if (!(config.allowedExecutables || []).includes(gate.command[0])) return blocked(`Programm nicht erlaubt: ${gate.command[0]}`, 'allowedExecutables bewusst ergänzen.');
  let tool = command[0] === 'node' ? process.execPath : command[0];
  if (command[0] === 'dotnet' && gate.command.includes('${al:alc}')) {
    if (!found().dotnet) return blocked(`.NET ${found().dotnetRequired || ''} nicht gefunden.`.replace('  ', ' '), 'Passende .NET-Laufzeit installieren oder DOTNET_PATH setzen.');
    tool = found().dotnet;
  }
  const result = await execute([tool, ...command.slice(1)], root, gate.timeoutSeconds, { signal: context.signal, ...(gate.kind === 'analyzer' ? { analyze: analyzerOutcome } : {}) });
  if (gate.kind === 'analyzer' && result.status === 'pass') result.reason = `Analyzer ausgeführt, ${result.warnings} Warnungen.`;
  const version = command[0] === 'node' ? process.version : tools?.extensionVersion && `AL Language ${tools.extensionVersion}`;
  return { ...result, tool: gate.command[0], ...(version ? { toolVersion: version } : {}) };
}

export const configHash = root => createHash('sha256').update(fs.readFileSync(path.join(root, 'harness/harness.config.json'))).digest('hex');
/** Refuse to write through links that lead outside the project. */
function evidenceFile(root) {
  const directory = path.join(root, 'harness/evidence');
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, 'latest.json');
  if (fs.realpathSync(directory) !== directory || (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink())) throw new Error('Nachweisziel ist ein Symlink.');
  return file;
}

export function loadConfig(root, file = 'harness/harness.config.json') {
  const config = JSON.parse(read(root, file));
  if (config.schemaVersion !== CONTRACT_VERSION) throw new Error('Unbekannte Konfigurationsversion.');
  if (!Array.isArray(config.gates) || !config.gates.length) throw new Error('Keine Gates definiert.');
  const ids = new Set();
  for (const gate of config.gates) {
    if (!/^[a-z0-9-]+$/.test(gate.id) || ids.has(gate.id) || !['builtin', 'command', 'manual'].includes(gate.type) || typeof gate.required !== 'boolean') throw new Error(`Ungültiges Gate: ${gate.id}`);
    ids.add(gate.id);
  }
  return config;
}

/** Files changed since a commit, including uncommitted and new ones. Undefined: unknown, so every gate applies. */
export function changedFiles(root, since) {
  if (!since || !/^[\w][\w./~^-]*$/.test(since)) return undefined;
  const git = args => spawnSync('git', ['-C', root, '-c', 'core.quotepath=false', ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const diff = git(['diff', '--name-only', '--no-renames', '--relative', since, '--']), added = git(['ls-files', '--others', '--exclude-standard']);
  if (diff.status !== 0 || added.status !== 0) return undefined;
  return [...new Set(`${diff.stdout}\n${added.stdout}`.split('\n').filter(file => file && !file.startsWith('harness/evidence/')))];
}

/** The file as it was at `since`: removing a permission or a usercontrol is a change of that kind, too. */
function before(root, since, file) {
  const git = args => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (!since || git(['cat-file', '-e', `${since}:./${file}`]).status !== 0) return ''; // new since then
  const shown = git(['show', `${since}:./${file}`]);
  if (shown.status !== 0) throw new Error(`Alter Stand nicht lesbar: ${file}`);
  return shown.stdout;
}

/** Only a gate that states its own rule can become not applicable; every doubt keeps it applicable. */
export function applies(root, gate, changed, since) {
  if (!gate.appliesTo || !changed?.length || changed.some(file => file === 'harness/harness.config.json' || file === 'harness/run.mjs')) return true;
  try {
    const paths = new RegExp(gate.appliesTo.paths, 'i'), content = gate.appliesTo.content && new RegExp(gate.appliesTo.content, 'i');
    return changed.some(file => {
      if (paths.test(file)) return true;
      if (!content || !/\.al$/i.test(file)) return false;
      // A deleted or unreadable AL file cannot be judged.
      try {
        if (content.test(stripAl(read(root, file))) || fs.statSync(path.join(root, file)).size > TEXT_LIMIT) return true;
        return content.test(stripAl(before(root, since, file)));
      } catch { return true; }
    });
  } catch { return true; }
}

export function overall(results) {
  // A required gate outside the chosen scope keeps its required flag; it just is not part of this run's verdict.
  const required = results.filter(r => r.required && !r.excluded && r.status !== 'not_applicable');
  if (results.some(r => r.status === 'cancelled')) return 'cancelled';
  if (results.some(r => r.status === 'fail' && r.required)) return 'fail';
  return required.length && required.every(r => r.status === 'pass') ? 'pass' : 'blocked';
}
export const exitCode = status => ({ pass: 0, fail: 1, blocked: 2, cancelled: 3 })[status];

export const kindOf = gate => gate.kind || (gate.type === 'builtin' ? 'text' : gate.type);
const SCOPES = { static: ['text', 'command'], build: ['text', 'command', 'symbols', 'compiler', 'analyzer'] };
/**
 * scope 'automated': manual gates stay listed as open but do not count (CI).
 * scope 'build' adds nothing that needs a sandbox; 'static' needs no AL tools at all.
 */
export async function run(root, { gates = [], automated = false, scope = automated ? 'automated' : 'all', since, signal = new AbortController().signal } = {}) {
  const config = loadConfig(root);
  for (const id of gates) if (!config.gates.some(g => g.id === id)) throw new Error(`Unbekanntes Gate: ${id}`);
  const results = [];
  const context = { signal, results, fingerprint: fingerprint(root) };
  const changed = changedFiles(root, since);
  for (const gate of config.gates) {
    const base = { id: gate.id, title: gate.title || gate.id, kind: kindOf(gate), scope: gate.scope || 'Projekt', required: gate.required };
    if (signal.aborted) { results.push({ ...base, status: 'cancelled', reason: 'Abgebrochen.', durationMs: 0 }); continue; }
    if (!applies(root, gate, changed, since)) {
      results.push({ ...base, status: 'not_applicable', reason: `Keine passende Änderung seit ${since} (${changed.length} geänderte Dateien).`, durationMs: 0 });
      continue;
    }
    const outside = gate.type === 'manual' ? scope !== 'all' && 'Manuelle Prüfung; separat nachzuweisen.'
      : SCOPES[scope] && !SCOPES[scope].includes(kindOf(gate)) && `Nicht Teil des Laufs „${scope}“; damit nicht nachgewiesen.`;
    if (outside) { results.push({ ...base, excluded: true, status: 'skipped', reason: outside, durationMs: 0 }); continue; }
    if (gates.length && !gates.includes(gate.id)) { results.push({ ...base, status: 'skipped', reason: 'Nicht ausgewählt.', durationMs: 0 }); continue; }
    const start = Date.now();
    let result;
    try { result = await runGate(root, config, gate, context); }
    catch (error) { result = failed(redact(`Prüfung nicht auswertbar: ${error.message}`, root), undefined, 'Datei- und Konfigurationsinhalt prüfen.'); }
    results.push({ ...base, ...result, durationMs: Date.now() - start });
  }
  const revision = fingerprint(root);
  return { contractVersion: CONTRACT_VERSION, date: new Date().toISOString(), node: process.version, platform: process.platform,
    fingerprint: context.fingerprint, stale: revision !== context.fingerprint, status: overall(results) === 'pass' && revision !== context.fingerprint ? 'blocked' : overall(results), scope,
    ...(since ? { since, changesKnown: changed !== undefined } : {}),
    notExecutedRequired: results.filter(r => r.required && r.status === 'skipped').map(r => r.id), results };
}

async function main(argv) {
  const option = name => argv.flatMap((value, index) => (value === name ? [argv[index + 1]] : []));
  const root = fs.realpathSync(option('--root')[0] || process.cwd());
  if (argv.includes('--doctor')) { console.log(JSON.stringify(doctor(root), null, argv.includes('--json') ? 0 : 2)); return 0; }
  if (argv.includes('--list')) { for (const g of loadConfig(root).gates) console.log(`${g.id}\t${g.required ? 'Pflicht' : 'optional'}\t${g.type}`); return 0; }
  const evidence = path.join(root, 'harness/evidence/latest.json');
  if (argv.includes('--status')) {
    if (!fs.existsSync(evidence)) { console.log('Kein Nachweis vorhanden.'); return 2; }
    const stored = JSON.parse(fs.readFileSync(evidence, 'utf8'));
    const stale = stored.fingerprint !== fingerprint(root);
    console.log(stale ? 'Nachweis veraltet: Inhalt wurde geändert.' : `Letzter Stand: ${stored.status} (${stored.date})`);
    return stale ? 2 : exitCode(stored.status);
  }
  if (option('--expect-config').length && option('--expect-config')[0] !== configHash(root)) throw new Error('Konfiguration wurde nach der Bestätigung geändert.');
  const abort = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => abort.abort());
  const scope = argv.includes('--static') ? 'static' : argv.includes('--build') ? 'build' : argv.includes('--automated') ? 'automated' : 'all';
  const report = await run(root, { gates: option('--gate'), scope, since: option('--since')[0], signal: abort.signal });
  if (argv.includes('--evidence')) fs.writeFileSync(evidenceFile(root), JSON.stringify(report, null, 2) + '\n');
  if (argv.includes('--json')) console.log(JSON.stringify(report));
  else {
    for (const r of report.results) console.log(`${r.status.toUpperCase().padEnd(9)} ${r.id} [${r.required ? 'Pflicht' : 'optional'}]: ${r.reason}${r.file ? ` [${r.file}]` : ''}${r.status !== 'pass' && r.next ? ` → ${r.next}` : ''}`);
    console.log(`\nGesamt: ${report.status}; Fingerprint ${report.fingerprint.slice(0, 12)}`);
    if (report.changesKnown === false) console.log(`Änderungen seit „${report.since}“ nicht ermittelbar; alle Prüfungen gelten als anwendbar.`);
    if (report.notExecutedRequired.length) console.log(`Nicht ausgeführte Pflichtprüfungen (${report.notExecutedRequired.length}): ${report.notExecutedRequired.join(', ')}. Das Ergebnis gilt nur für die ausgeführten Prüfungen.`);
  }
  return exitCode(report.status);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => { console.error(`Konfigurationsfehler: ${error.message}`); process.exitCode = 4; });
}
