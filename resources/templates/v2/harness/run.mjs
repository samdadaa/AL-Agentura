#!/usr/bin/env node
// AL Agentura quality gate runner (contract version 1). No dependencies.
// Usage: node harness/run.mjs [--root DIR] [--gate ID]... [--static|--build|--automated] [--since COMMIT] [--baseline TICKET [--fresh]] [--since-baseline TICKET] [--list] [--json] [--evidence] [--status] [--doctor]
// Exit: 0 all required gates pass, 1 a gate failed, 2 required gate blocked/skipped, 3 cancelled, 4 configuration error.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONTRACT_VERSION = 1;
// Messages: the language the project was set up in; the extension passes its own via AL_AGENTURA_LANG.
const DEFAULT_LANGUAGE = 'de';
const L = (de, en) => ((process.env.AL_AGENTURA_LANG || DEFAULT_LANGUAGE) === 'en' ? en : de);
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
  value = value.replace(/(bearer\s+)[A-Za-z0-9._~+/=-]+/gi, L('$1[entfernt]', '$1[removed]'))
    .replace(/((?:password|passwd|pwd|secret|token|api[-_]?key|client[-_]?secret)["']?\s*[:=]\s*["']?)[^\s"',;]+/gi, L('$1[entfernt]', '$1[removed]'))
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, L('[Schlüssel entfernt]', '[key removed]'));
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
      if (path.isAbsolute(folder) || folder.split(/[\\/]/).includes('..')) throw new Error(L('App-Pfad verlässt das Projekt.', 'App path leaves the project.'));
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
    if (!fs.existsSync(path.join(root, 'al-agentura.json'))) return blocked(L('al-agentura.json fehlt.', 'al-agentura.json is missing.'), L('Spezifikation mit AL Agentura erzeugen.', 'Generate the specification with AL Agentura.'));
    const spec = JSON.parse(read(root, 'al-agentura.json'));
    if (spec.schemaVersion !== 1) return failed(L('Unbekannte Spec-Version.', 'Unknown spec version.'), 'al-agentura.json', L('Passende AL-Agentura-Version verwenden.', 'Use a matching AL Agentura version.'));
    for (const module of spec.modules || []) {
      const app = (spec.apps || []).find(a => a.id === module.app);
      const folder = [app && app.path, 'src', module.name].filter(Boolean).join('/');
      if (!fs.existsSync(path.join(root, folder))) return failed(L(`Modulordner fehlt: ${folder}`, `Module folder missing: ${folder}`), 'al-agentura.json', L('Ordner anlegen oder Spec anpassen.', 'Create the folder or adapt the spec.'));
    }
    return passed(L('Spezifikation und Modulordner stimmen überein.', 'Specification and module folders match.'));
  },
  'app-json'(root) {
    const ids = new Set();
    for (const app of apps(root)) {
      const file = app ? `${app}/app.json` : 'app.json';
      if (!fs.existsSync(path.join(root, file))) return blocked(L(`${file} fehlt.`, `${file} is missing.`), L('AL-Konfiguration erstellen (z. B. AL: Go!).', 'Create the AL configuration (e.g. AL: Go!).'));
      let data;
      try { data = JSON.parse(read(root, file)); } catch { return failed(L('Ungültiges JSON.', 'Invalid JSON.'), file, L('JSON korrigieren.', 'Fix the JSON.')); }
      for (const key of ['id', 'name', 'publisher', 'version']) if (typeof data[key] !== 'string' || !data[key]) return failed(L(`Feld ${key} fehlt.`, `Field ${key} is missing.`), file, L('Feld ergänzen.', 'Add the field.'));
      if (!/^\d+\.\d+\.\d+\.\d+$/.test(data.version)) return failed(L('Version muss vier Zahlen haben (1.0.0.0).', 'The version needs four numbers (1.0.0.0).'), file, L('version korrigieren.', 'Fix version.'));
      if (data.runtime !== undefined && !/^\d+\.\d+$/.test(String(data.runtime))) return failed(L('Ungültige runtime.', 'Invalid runtime.'), file, L('runtime wie 15.0 angeben.', 'Give runtime like 15.0.'));
      if (ids.has(data.id.toLowerCase())) return failed(L('App-ID doppelt vergeben.', 'App ID assigned twice.'), file, L('Eigene GUID verwenden.', 'Use a GUID of its own.'));
      ids.add(data.id.toLowerCase());
    }
    return passed(L('app.json vollständig.', 'app.json complete.'));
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
          if (seen.has(key)) return failed(L(`Doppelte Objekt-ID ${key} (auch ${seen.get(key)}).`, `Duplicate object ID ${key} (also ${seen.get(key)}).`), file, L('Freie ID vergeben.', 'Assign a free ID.'));
          seen.set(key, file);
          const id = Number(match[2]);
          if (ranges.length && !ranges.some(r => id >= r.from && id <= r.to)) return failed(L(`ID ${key} außerhalb von idRanges.`, `ID ${key} outside idRanges.`), file, L('ID oder Bereich anpassen.', 'Adapt the ID or the range.'));
        }
      }
    }
    return passed(L('Keine doppelten oder bereichsfremden Objekt-IDs gefunden (Textprüfung).', 'No duplicate or out-of-range object IDs found (text check).'));
  },
  dependencies(root) {
    const all = apps(root).map(folder => ({ folder, data: appJson(root, folder) })).filter(app => app.data);
    if (!all.length) return blocked(L('Keine app.json vorhanden.', 'No app.json present.'), L('AL-Konfiguration erstellen.', 'Create the AL configuration.'));
    for (const app of all) {
      const file = app.folder ? `${app.folder}/app.json` : 'app.json';
      for (const dependency of app.data.dependencies || []) {
        const id = String(dependency.id || dependency.appId || '').toLowerCase();
        if (!id || !dependency.name || !dependency.publisher || !dependency.version) return failed(L('Abhängigkeit unvollständig (id, name, publisher, version).', 'Dependency incomplete (id, name, publisher, version).'), file, L('Abhängigkeit ergänzen.', 'Complete the dependency.'));
        const own = all.find(other => String(other.data.id || '').toLowerCase() === id);
        if (own && (own.data.name !== dependency.name || own.data.version !== dependency.version)) return failed(L(`Abhängigkeit zu ${own.data.name} passt nicht zu deren app.json.`, `The dependency on ${own.data.name} does not match its app.json.`), file, L('Name und Version angleichen.', 'Align name and version.'));
      }
    }
    return passed(L('Abhängigkeiten vollständig und zwischen Projekt-Apps stimmig.', 'Dependencies complete and consistent between project apps.'));
  },
  separation(root) {
    const spec = fs.existsSync(path.join(root, 'al-agentura.json')) ? JSON.parse(read(root, 'al-agentura.json')) : {};
    const all = apps(root), tests = (spec.apps || []).filter(app => app.role === 'test').map(app => String(app.path || ''));
    const testIds = new Set(tests.map(folder => String(appJson(root, folder)?.id || '').toLowerCase()).filter(Boolean));
    for (const app of all.filter(folder => !tests.includes(folder))) {
      const file = app ? `${app}/app.json` : 'app.json';
      for (const dependency of appJson(root, app)?.dependencies || []) {
        if (testIds.has(String(dependency.id || dependency.appId || '').toLowerCase()) || TEST_LIBRARIES.has(String(dependency.name || '').toLowerCase())) return failed(L(`Produktiv-App hängt von Testpaket ${dependency.name} ab.`, `The production app depends on the test package ${dependency.name}.`), file, L('Abhängigkeit in die Test-App verschieben.', 'Move the dependency into the test app.'));
      }
      for (const source of walk(root).filter(f => /\.al$/i.test(f) && inApp(f, app, all))) {
        if (/\bSubtype\s*=\s*(Test|TestRunner)\b/i.test(stripAl(read(root, source)))) return failed(L('Testcode in der Produktiv-App.', 'Test code in the production app.'), source, L('In die Test-App verschieben.', 'Move it into the test app.'));
      }
    }
    return passed(L('Kein Testcode und keine Testpakete in der Produktiv-App.', 'No test code and no test packages in the production app.'));
  },
  'nested-app'(root) {
    const own = new Set(apps(root).map(folder => folder.replace(/\\/g, '/')));
    const nested = walk(root).filter(f => /(^|\/)app\.json$/i.test(f)).map(f => f.replace(/\/?app\.json$/i, ''))
      .filter(folder => folder && !own.has(folder) && [...own].some(app => !app || folder.startsWith(`${app}/`)));
    if (nested.length) return failed(L(`App „${nested[0]}“ liegt innerhalb einer anderen App; der Compiler übernimmt deren Quelltext in die Haupt-App.`, `App "${nested[0]}" lies inside another app; the compiler pulls its source into the main app.`), `${nested[0]}/app.json`, L('Den Ordner neben die Haupt-App verschieben (gemeinsamer Elternordner) und in VS Code als Multi-Root-Workspace öffnen.', 'Move the folder next to the main app (common parent folder) and open it in VS Code as a multi-root workspace.'));
    return passed(L('Keine verschachtelten Apps.', 'No nested apps.'));
  },
  naming(root) {
    const specFile = path.join(root, 'al-agentura.json');
    const affix = fs.existsSync(specFile) ? String(JSON.parse(read(root, 'al-agentura.json')).affix || '') : '';
    for (const file of walk(root).filter(f => /\.al$/i.test(f))) {
      for (const match of stripAl(read(root, file)).matchAll(OBJECT)) {
        const name = match[2].replace(/"/g, ''), limit = /^permissionset$/i.test(match[1]) ? 20 : 30;
        if (name.length > limit) return failed(L(`Objektname „${name}“ ist länger als ${limit} Zeichen.`, `Object name "${name}" is longer than ${limit} characters.`), file, L('Namen kürzen.', 'Shorten the name.'));
        if (affix && !name.toLowerCase().includes(affix.toLowerCase())) return failed(L(`Objektname „${name}“ ohne Affix ${affix}.`, `Object name "${name}" without affix ${affix}.`), file, L('Affix ergänzen.', 'Add the affix.'));
      }
    }
    return passed(affix ? L(`Namenslängen und Affix ${affix} geprüft (Textprüfung).`, `Name lengths and affix ${affix} checked (text check).`) : L('Namenslängen geprüft (Textprüfung); kein Affix festgelegt.', 'Name lengths checked (text check); no affix defined.'));
  },
  guidelines(root) {
    const standard = 'docs/engineering/AL_STANDARD.md';
    if (!fs.existsSync(path.join(root, standard))) return failed(L('AL-Entwicklungsregeln fehlen.', 'AL development rules are missing.'), standard, L('Über „AL Agent: Improve Project“ ergänzen.', 'Add them via "AL Agent: Improve Project".'));
    if (!fs.existsSync(path.join(root, 'AGENTS.md')) || !read(root, 'AGENTS.md').includes('AL_STANDARD.md')) return failed(L('AGENTS.md verweist nicht auf die AL-Regeln.', 'AGENTS.md does not refer to the AL rules.'), 'AGENTS.md', L(`Verweis auf ${standard} ergänzen.`, `Add a reference to ${standard}.`));
    return passed(L('AL-Regeln vorhanden und aus AGENTS.md erreichbar (keine inhaltliche Code-Prüfung).', 'AL rules present and reachable from AGENTS.md (no check of code content).'));
  },
  symbols(root) {
    const missing = apps(root).flatMap(app => missingSymbols(root, app).map(name => `${app || '.'}: ${name}`));
    return missing.length ? blocked(L(`Symbole fehlen: ${missing.join(', ')}`, `Symbols missing: ${missing.join(', ')}`), L('„AL: Download symbols“ je App ausführen.', 'Run "AL: Download symbols" for each app.')) : passed(L('Benötigte Symbolpakete liegen in .alpackages (Versionen prüft der Compiler).', 'Required symbol packages are in .alpackages (versions are checked by the compiler).'));
  },
  references(root) {
    for (const file of walk(root).filter(f => /\.md$/i.test(f))) {
      const text = read(root, file).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
      for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = match[1].split('#')[0];
        if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
        let decoded;
        try { decoded = decodeURIComponent(target); } catch { decoded = target; }
        if (!fs.existsSync(path.resolve(root, path.dirname(file), decoded))) return failed(L(`Verweis ohne Ziel: ${target}`, `Reference without target: ${target}`), file, L('Verweis oder Datei korrigieren.', 'Fix the reference or the file.'));
      }
    }
    for (const addIn of addIns(root)) {
      if (addIn.external) return failed(L('Externe Ressource im ControlAddIn.', 'External resource in the ControlAddIn.'), addIn.file, L('Ressource lokal bündeln.', 'Bundle the resource locally.'));
      for (const resource of addIn.resources) if (!fs.existsSync(path.join(root, addIn.app, resource))) return failed(L(`Ressource fehlt: ${resource}`, `Resource missing: ${resource}`), addIn.file, L('Pfad korrigieren.', 'Fix the path.'));
    }
    return passed(L('Markdown-Verweise und ControlAddIn-Ressourcen vorhanden.', 'Markdown references and ControlAddIn resources present.'));
  },
  bridge(root) {
    const found = addIns(root);
    if (!found.length) return blocked(L('Kein ControlAddIn-Objekt gefunden.', 'No ControlAddIn object found.'), L('ControlAddIn anlegen oder Gate entfernen.', 'Create a ControlAddIn or remove the gate.'));
    for (const addIn of found) {
      const scripts = addIn.scripts.map(s => path.join(addIn.app, s)).filter(s => fs.existsSync(path.join(root, s))).map(s => read(root, s)).join('\n')
        .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/[^\n]*/gm, '');
      for (const name of addIn.procedures) {
        if (!new RegExp(`(window\\.${name}\\s*=|function\\s+${name}\\s*\\()`).test(scripts)) return failed(L(`AL-Prozedur ${name} hat keine JS-Funktion.`, `AL procedure ${name} has no JS function.`), addIn.file, L(`window.${name} implementieren.`, `Implement window.${name}.`));
      }
      const invoked = new Set([...scripts.matchAll(/(?:InvokeExtensibilityMethod|invoke)\s*\(\s*['"](\w+)['"]/g)].map(m => m[1]));
      for (const name of addIn.events) if (!invoked.has(name)) return failed(L(`AL-Event ${name} wird in JS nie ausgelöst.`, `AL event ${name} is never raised in JS.`), addIn.file, L('Aufruf ergänzen oder Event entfernen.', 'Add the call or remove the event.'));
      for (const name of invoked) if (!addIn.events.includes(name)) return failed(L(`JS ruft nicht deklariertes Event ${name} auf.`, `JS calls the undeclared event ${name}.`), addIn.file, L('Event in AL deklarieren.', 'Declare the event in AL.'));
    }
    return passed(L('Events und Prozeduren stimmen statisch überein (kein BC-Nachweis).', 'Events and procedures match statically (no BC evidence).'));
  },
  async 'js-syntax'(root, gate, context) {
    const files = walk(root).filter(f => /\.(js|mjs)$/i.test(f));
    if (!files.length) return blocked(L('Keine JavaScript-Dateien.', 'No JavaScript files.'), L('Gate entfernen oder Skripte anlegen.', 'Remove the gate or create scripts.'));
    for (const file of files) {
      const result = await execute([process.execPath, '--check', file], root, gate.timeoutSeconds, context);
      if (result.status !== 'pass') return { ...result, file, next: L('Syntaxfehler korrigieren.', 'Fix the syntax error.') };
    }
    return passed(L(`${files.length} Dateien ohne Syntaxfehler.`, `${files.length} files without syntax errors.`));
  },
  secrets(root) {
    for (const file of walk(root)) {
      if (/(^|\/)\.env(\.|$)/.test(file) && !/\.example$/.test(file)) return failed(L('.env-Datei im Projekt.', '.env file in the project.'), file, L('Entfernen und ignorieren.', 'Remove and ignore it.'));
      if (!/\.(al|js|mjs|json|md|yml|yaml|xml|txt|ps1|sh|config)$/i.test(file)) continue;
      if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|(?:password|client[-_]?secret|api[-_]?key|access[-_]?token)["']?\s*[:=]\s*["'][^"'$<{\s]{8,}["']/i.test(read(root, file))) {
        return failed(L('Mögliches Geheimnis (Wert wird nicht ausgegeben).', 'Possible secret (value is not printed).'), file, L('Entfernen und Zugang erneuern.', 'Remove it and renew the access.'));
      }
    }
    return passed(L('Keine der geprüften Muster gefunden (keine Garantie).', 'None of the checked patterns found (no guarantee).'));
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
    child.on('error', error => done(error.code === 'ENOENT' ? blocked(L(`Werkzeug nicht gefunden: ${command[0]}`, `Tool not found: ${command[0]}`), L('Werkzeug installieren oder Gate konfigurieren.', 'Install the tool or configure the gate.')) : failed(L(`Start fehlgeschlagen: ${error.code}`, `Start failed: ${error.code}`))));
    child.on('close', code => {
      if (reason === 'cancel') done({ status: 'cancelled', reason: L('Abgebrochen.', 'Cancelled.') });
      else if (reason === 'timeout') done(failed(L(`Zeitlimit ${timeoutSeconds || 600}s überschritten.`, `Time limit of ${timeoutSeconds || 600}s exceeded.`), undefined, L('Ursache prüfen oder Limit anpassen.', 'Check the cause or adjust the limit.')));
      else done(code === 0 ? { ...passed(L('Exitcode 0.', 'Exit code 0.')), exitCode: 0 } : { ...failed(L(`Exitcode ${code}.`, `Exit code ${code}.`), undefined, L('Ausgabe prüfen.', 'Check the output.')), exitCode: code });
    });
    if (context.signal.aborted) onCancel();
  });
}

/** A compiler exit code alone does not show whether the analyzers ran or what they reported. */
export function analyzerOutcome(output) {
  if (/\bAD0001\b|analyzer[^\n]*(could not be (found|loaded)|cannot be (found|loaded))/i.test(output)) return { status: 'blocked', reason: L('Analyzer konnte nicht geladen werden.', 'An analyzer could not be loaded.'), next: L('AL Language aktualisieren oder neu installieren.', 'Update or reinstall AL Language.') };
  const warnings = (output.match(/\bwarning [A-Z]{2,3}\d{3,4}\b/g) || []).length;
  return { warnings };
}

async function runGate(root, config, gate, context) {
  for (const id of gate.dependsOn || []) {
    const before = context.results.find(r => r.id === id);
    if (before && ['fail', 'blocked', 'cancelled'].includes(before.status)) return blocked(L(`Vorgänger nicht bestanden: ${id}`, `Predecessor not passed: ${id}`), L('Zuerst den Vorgänger beheben.', 'Fix the predecessor first.'));
  }
  for (const required of gate.requiresPaths || []) if (!fs.existsSync(path.join(root, required))) return blocked(L(`Voraussetzung fehlt: ${required}`, `Prerequisite missing: ${required}`), gate.hint || L('Voraussetzung schaffen.', 'Provide the prerequisite.'));
  if (gate.type === 'manual') {
    const file = 'harness/evidence/manual.json';
    const entry = fs.existsSync(path.join(root, file)) ? JSON.parse(read(root, file))[gate.id] : undefined;
    if (!entry || !['pass', 'fail'].includes(entry.status)) return blocked(L('Manueller Nachweis fehlt.', 'Manual evidence is missing.'), gate.hint || L(`Ergebnis in ${file} festhalten.`, `Record the result in ${file}.`));
    if (entry.fingerprint !== context.fingerprint) return blocked(L('Manueller Nachweis ist veraltet (Inhalt geändert).', 'Manual evidence is outdated (content changed).'), L('Erneut prüfen.', 'Check again.'));
    return { status: entry.status, reason: L(`Manuell ${entry.date || ''} ${entry.note || ''}`, `Manual ${entry.date || ''} ${entry.note || ''}`).trim() };
  }
  if (gate.sandbox) {
    const environment = gate.sandbox;
    if (environment.type === 'Production') return failed(L('Produktive Umgebung ist für Testläufe gesperrt.', 'Production environments are blocked for test runs.'), 'harness/harness.config.json', L('Sandbox konfigurieren.', 'Configure a sandbox.'));
    if (environment.type !== 'Sandbox' || !environment.name || /YOUR_|^prod/i.test(environment.name)) return blocked(L('Keine verifizierte Sandbox konfiguriert.', 'No verified sandbox configured.'), L('sandbox.type = "Sandbox" und Namen eintragen.', 'Set sandbox.type = "Sandbox" and a name.'));
  }
  if (gate.type === 'builtin') {
    if (!Object.hasOwn(CHECKS, gate.check)) return blocked(L(`Unbekannte Prüfung: ${gate.check}`, `Unknown check: ${gate.check}`), L('Runner aktualisieren.', 'Update the runner.'));
    return CHECKS[gate.check](root, gate, context);
  }
  if (!Array.isArray(gate.command) || !gate.command.length) return blocked(L('Kein Befehl konfiguriert.', 'No command configured.'), gate.hint || L('command in harness/harness.config.json eintragen.', 'Enter command in harness/harness.config.json.'));
  const missing = [];
  let tools;
  const found = () => (tools ||= detectTools(root));
  const command = gate.command.map(part => String(part)
    .replace(/\$\{env:([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, name) => process.env[name] ?? (missing.push(L(`Umgebungsvariable ${name}`, `Environment variable ${name}`)), m))
    .replace(/\$\{al:alc\}/g, m => found().alc ?? (missing.push(L('AL-Compiler (Erweiterung „AL Language“)', 'AL compiler ("AL Language" extension)')), m))
    .replace(/\$\{al:analyzers:([A-Za-z,]+)\}/g, (m, names) => names.split(',').map(name => found().analyzers[name] ?? (missing.push(`Analyzer ${name}`), m)).join(',')));
  if (missing.length) return blocked(L(`Voraussetzung fehlt: ${[...new Set(missing)].join(', ')}`, `Prerequisite missing: ${[...new Set(missing)].join(', ')}`), gate.hint || L('Voraussetzung schaffen.', 'Provide the prerequisite.'));
  // The executable is literal: it must come from the allow list, never from the environment or project.
  if (!(config.allowedExecutables || []).includes(gate.command[0])) return blocked(L(`Programm nicht erlaubt: ${gate.command[0]}`, `Program not allowed: ${gate.command[0]}`), L('allowedExecutables bewusst ergänzen.', 'Extend allowedExecutables deliberately.'));
  let tool = command[0] === 'node' ? process.execPath : command[0];
  if (command[0] === 'dotnet' && gate.command.includes('${al:alc}')) {
    if (!found().dotnet) return blocked(L(`.NET ${found().dotnetRequired || ''} nicht gefunden.`, `.NET ${found().dotnetRequired || ''} not found.`).replace('  ', ' '), L('Passende .NET-Laufzeit installieren oder DOTNET_PATH setzen.', 'Install a matching .NET runtime or set DOTNET_PATH.'));
    tool = found().dotnet;
  }
  const result = await execute([tool, ...command.slice(1)], root, gate.timeoutSeconds, { signal: context.signal, ...(gate.kind === 'analyzer' ? { analyze: analyzerOutcome } : {}) });
  if (gate.kind === 'analyzer' && result.status === 'pass') result.reason = L(`Analyzer ausgeführt, ${result.warnings} Warnungen.`, `Analyzers executed, ${result.warnings} warnings.`);
  const version = command[0] === 'node' ? process.version : tools?.extensionVersion && `AL Language ${tools.extensionVersion}`;
  return { ...result, tool: gate.command[0], ...(version ? { toolVersion: version } : {}) };
}

export const configHash = root => createHash('sha256').update(fs.readFileSync(path.join(root, 'harness/harness.config.json'))).digest('hex');
/** Refuse to write through links that lead outside the project. */
function evidenceFile(root, name = 'latest.json') {
  const directory = path.join(root, 'harness/evidence');
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, name);
  if (fs.realpathSync(directory) !== directory || (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink())) throw new Error(L('Nachweisziel ist ein Symlink.', 'The evidence target is a symlink.'));
  return file;
}

export function loadConfig(root, file = 'harness/harness.config.json') {
  const config = JSON.parse(read(root, file));
  if (config.schemaVersion !== CONTRACT_VERSION) throw new Error(L('Unbekannte Konfigurationsversion.', 'Unknown configuration version.'));
  if (!Array.isArray(config.gates) || !config.gates.length) throw new Error(L('Keine Gates definiert.', 'No gates defined.'));
  const ids = new Set();
  for (const gate of config.gates) {
    if (!/^[a-z0-9-]+$/.test(gate.id) || ids.has(gate.id) || !['builtin', 'command', 'manual'].includes(gate.type) || typeof gate.required !== 'boolean') throw new Error(L(`Ungültiges Gate: ${gate.id}`, `Invalid gate: ${gate.id}`));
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

const BASELINES = 20, BASELINE_DAYS = 14, KEPT_LIMIT = 4 * 1024 * 1024;
const digest = (root, file) => createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex');
const projectFiles = root => walk(root).filter(file => !file.startsWith('harness/evidence/'));
function baselineName(id) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(id || '')) throw new Error(L('Ausgangsstand: Ticketnummer angeben (z. B. --baseline AL-012).', 'Baseline: give the ticket number (e.g. --baseline AL-012).'));
  return `baseline-${id}.json`;
}
/** Files that differ from the last commit; undefined without Git. */
function uncommitted(root) {
  const head = spawnSync('git', ['-C', root, 'rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' });
  const files = head.status === 0 ? changedFiles(root, 'HEAD') : undefined;
  return files ? { head: head.stdout.trim(), files } : undefined;
}

/**
 * The state right before the work on a ticket, as content hashes: what was already changed then is not the
 * ticket's change. No commit, no index; old and surplus baselines are removed. An existing one is kept, so
 * that a second call during the work cannot hide what was done so far.
 */
export function writeBaseline(root, id, { fresh = false, now = new Date() } = {}) {
  const file = evidenceFile(root, baselineName(id)), directory = path.dirname(file);
  const others = fs.readdirSync(directory).filter(name => /^baseline-.+\.json$/.test(name) && name !== path.basename(file))
    .map(name => ({ name, time: fs.lstatSync(path.join(directory, name)).mtimeMs })).sort((a, b) => b.time - a.time);
  others.forEach((other, position) => { if (position >= BASELINES - 1 || now.getTime() - other.time > BASELINE_DAYS * 86400000) fs.rmSync(path.join(directory, other.name), { force: true }); });
  if (!fresh && fs.existsSync(file)) {
    const stored = readBaseline(root, id);
    if (stored && now.getTime() - Date.parse(stored.created) <= BASELINE_DAYS * 86400000) return { ...stored, kept: true };
  }
  const git = uncommitted(root);
  const files = Object.fromEntries(projectFiles(root).map(name => [name, digest(root, name)]));
  // Old AL content is needed to see what a change removed. Git has it for unchanged files; the others are kept here.
  const contents = {};
  let size = 0;
  for (const name of Object.keys(files).filter(name => /\.al$/i.test(name) && (!git || git.files.includes(name)))) {
    const text = read(root, name);
    if (size + text.length > KEPT_LIMIT) break;
    contents[name] = text;
    size += text.length;
  }
  const baseline = { id, created: now.toISOString(), ...(git ? { head: git.head, preexisting: git.files } : {}), files, contents };
  fs.writeFileSync(file, JSON.stringify(baseline) + '\n');
  return baseline;
}

export function readBaseline(root, id) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(root, 'harness/evidence', baselineName(id)), 'utf8'));
    return value && value.id === id && value.files && typeof value.files === 'object' ? value : undefined;
  } catch { return undefined; }
}

/** New, changed and deleted files since the baseline. */
export function changedSince(root, baseline) {
  const current = new Set(projectFiles(root));
  return [...new Set([...Object.keys(baseline.files), ...current])].filter(file => !current.has(file) || !Object.hasOwn(baseline.files, file) || digest(root, file) !== baseline.files[file]).sort();
}

/** The file as it was at `since`: removing a permission or a usercontrol is a change of that kind, too. */
function before(root, since, file) {
  if (typeof since === 'object') {
    if (!Object.hasOwn(since.files, file)) return ''; // new since then
    if (Object.hasOwn(since.contents, file)) return since.contents[file];
    const shown = spawnSync('git', ['-C', root, 'show', `${since.head}:./${file}`], { maxBuffer: 16 * 1024 * 1024 });
    if (!since.head || shown.status !== 0 || createHash('sha256').update(shown.stdout).digest('hex') !== since.files[file]) throw new Error(L(`Alter Stand nicht lesbar: ${file}`, `Old version not readable: ${file}`));
    return shown.stdout.toString('utf8');
  }
  const git = args => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (!since || git(['cat-file', '-e', `${since}:./${file}`]).status !== 0) return ''; // new since then
  const shown = git(['show', `${since}:./${file}`]);
  if (shown.status !== 0) throw new Error(L(`Alter Stand nicht lesbar: ${file}`, `Old version not readable: ${file}`));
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
export async function run(root, { gates = [], automated = false, scope = automated ? 'automated' : 'all', since, sinceBaseline, signal = new AbortController().signal } = {}) {
  const config = loadConfig(root);
  for (const id of gates) if (!config.gates.some(g => g.id === id)) throw new Error(L(`Unbekanntes Gate: ${id}`, `Unknown gate: ${id}`));
  const results = [];
  const context = { signal, results, fingerprint: fingerprint(root) };
  // A missing baseline makes the changes unknown, so every gate applies.
  const baseline = sinceBaseline === undefined ? undefined : readBaseline(root, sinceBaseline);
  const changed = sinceBaseline === undefined ? changedFiles(root, since) : baseline && changedSince(root, baseline);
  const from = baseline ?? since;
  const label = sinceBaseline === undefined ? since : L(`dem Ausgangsstand ${sinceBaseline}`, `the baseline ${sinceBaseline}`);
  // What a run does not judge keeps its last known result; it is neither fixed nor forgotten.
  let previous = [];
  try { previous = JSON.parse(fs.readFileSync(path.join(root, 'harness/evidence/latest.json'), 'utf8')).results ?? []; } catch { /* none */ }
  for (const gate of config.gates) {
    const base = { id: gate.id, title: gate.title || gate.id, kind: kindOf(gate), scope: gate.scope || L('Projekt', 'Project'), required: gate.required };
    if (signal.aborted) { results.push({ ...base, status: 'cancelled', reason: L('Abgebrochen.', 'Cancelled.'), durationMs: 0 }); continue; }
    if (!applies(root, gate, changed, from)) {
      const known = previous.find(item => item.id === gate.id);
      const last = ['fail', 'blocked'].includes(known?.status) ? known.status : known?.lastKnown;
      results.push({ ...base, status: 'not_applicable', ...(last ? { lastKnown: last } : {}), reason: L(`Keine passende Änderung seit ${label} (${changed.length} geänderte Dateien).`, `No matching change since ${label} (${changed.length} changed files).`), durationMs: 0 });
      continue;
    }
    const outside = gate.type === 'manual' ? scope !== 'all' && L('Manuelle Prüfung; separat nachzuweisen.', 'Manual check; to be proven separately.')
      : SCOPES[scope] && !SCOPES[scope].includes(kindOf(gate)) && L(`Nicht Teil des Laufs „${scope}“; damit nicht nachgewiesen.`, `Not part of the "${scope}" run; therefore not proven.`);
    if (outside) { results.push({ ...base, excluded: true, status: 'skipped', reason: outside, durationMs: 0 }); continue; }
    if (gates.length && !gates.includes(gate.id)) { results.push({ ...base, status: 'skipped', reason: L('Nicht ausgewählt.', 'Not selected.'), durationMs: 0 }); continue; }
    const start = Date.now();
    let result;
    try { result = await runGate(root, config, gate, context); }
    catch (error) { result = failed(redact(L(`Prüfung nicht auswertbar: ${error.message}`, `Check cannot be evaluated: ${error.message}`), root), undefined, L('Datei- und Konfigurationsinhalt prüfen.', 'Check the file and configuration content.')); }
    results.push({ ...base, ...result, durationMs: Date.now() - start });
  }
  const revision = fingerprint(root);
  return { contractVersion: CONTRACT_VERSION, date: new Date().toISOString(), node: process.version, platform: process.platform,
    fingerprint: context.fingerprint, stale: revision !== context.fingerprint, status: overall(results) === 'pass' && revision !== context.fingerprint ? 'blocked' : overall(results), scope,
    ...(since && sinceBaseline === undefined ? { since, changesKnown: changed !== undefined } : {}),
    ...(sinceBaseline === undefined ? {} : { baseline: sinceBaseline, changesKnown: changed !== undefined, ...(baseline ? {
      baselineCreated: baseline.created, changed: changed.slice(0, 200),
      // Changed before the work started: untouched since, or changed again and then not attributable line by line.
      preexisting: (baseline.preexisting ?? []).filter(file => !changed.includes(file)).slice(0, 200),
      overlapping: (baseline.preexisting ?? []).filter(file => changed.includes(file)).slice(0, 200) } : {}) }),
    notExecutedRequired: results.filter(r => r.required && r.status === 'skipped').map(r => r.id), results };
}

async function main(argv) {
  const option = name => argv.flatMap((value, index) => (value === name ? [argv[index + 1]] : []));
  const root = fs.realpathSync(option('--root')[0] || process.cwd());
  if (argv.includes('--doctor')) { console.log(JSON.stringify(doctor(root), null, argv.includes('--json') ? 0 : 2)); return 0; }
  if (argv.includes('--list')) { for (const g of loadConfig(root).gates) console.log(`${g.id}\t${g.required ? L('Pflicht', 'required') : 'optional'}\t${g.type}`); return 0; }
  if (argv.includes('--baseline')) {
    const stored = writeBaseline(root, option('--baseline')[0], { fresh: argv.includes('--fresh') });
    console.log(stored.kept ? L(`Ausgangsstand ${stored.id} vom ${stored.created} bleibt erhalten (neu nur mit --fresh).`, `Baseline ${stored.id} of ${stored.created} is kept (replace only with --fresh).`)
      : L(`Ausgangsstand ${stored.id} festgehalten: ${Object.keys(stored.files).length} Dateien${stored.preexisting ? `, davon ${stored.preexisting.length} schon vorher geändert` : '; ohne Git ist früher Geändertes nicht benennbar'}.`, `Baseline ${stored.id} recorded: ${Object.keys(stored.files).length} files${stored.preexisting ? `, ${stored.preexisting.length} of them already changed before` : '; without Git earlier changes cannot be named'}.`));
    return 0;
  }
  const evidence = path.join(root, 'harness/evidence/latest.json');
  if (argv.includes('--status')) {
    if (!fs.existsSync(evidence)) { console.log(L('Kein Nachweis vorhanden.', 'No evidence present.')); return 2; }
    const stored = JSON.parse(fs.readFileSync(evidence, 'utf8'));
    const stale = stored.fingerprint !== fingerprint(root);
    console.log(stale ? L('Nachweis veraltet: Inhalt wurde geändert.', 'Evidence outdated: content has changed.') : L(`Letzter Stand: ${stored.status} (${stored.date})`, `Last state: ${stored.status} (${stored.date})`));
    return stale ? 2 : exitCode(stored.status);
  }
  if (option('--expect-config').length && option('--expect-config')[0] !== configHash(root)) throw new Error(L('Konfiguration wurde nach der Bestätigung geändert.', 'The configuration was changed after confirmation.'));
  const abort = new AbortController();
  for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => abort.abort());
  const scope = argv.includes('--static') ? 'static' : argv.includes('--build') ? 'build' : argv.includes('--automated') ? 'automated' : 'all';
  const report = await run(root, { gates: option('--gate'), scope, since: option('--since')[0], ...(argv.includes('--since-baseline') ? { sinceBaseline: option('--since-baseline')[0] ?? '' } : {}), signal: abort.signal });
  if (argv.includes('--evidence')) fs.writeFileSync(evidenceFile(root), JSON.stringify(report, null, 2) + '\n');
  if (argv.includes('--json')) console.log(JSON.stringify(report));
  else {
    for (const r of report.results) console.log(`${r.status.toUpperCase().padEnd(9)} ${r.id} [${r.required ? L('Pflicht', 'required') : 'optional'}]: ${r.reason}${r.file ? ` [${r.file}]` : ''}${r.status !== 'pass' && r.next ? ` → ${r.next}` : ''}`);
    console.log(L(`\nGesamt: ${report.status}; Fingerprint ${report.fingerprint.slice(0, 12)}`, `\nOverall: ${report.status}; fingerprint ${report.fingerprint.slice(0, 12)}`));
    if (report.changesKnown === false) console.log(L(`Änderungen seit „${report.since ?? report.baseline}“ nicht ermittelbar; alle Prüfungen gelten als anwendbar.`, `Changes since "${report.since ?? report.baseline}" cannot be determined; all checks count as applicable.`));
    if (report.changed) console.log(L(`Seit dem Ausgangsstand ${report.baseline}: ${report.changed.length} Dateien geändert. Schon vorher geändert und unberührt: ${report.preexisting.length}.${report.overlapping.length ? ` Vorher und jetzt geändert (Zuordnung nur je Datei): ${report.overlapping.join(', ')}.` : ''} Die Prüfungen selbst beurteilen immer das ganze Projekt.`, `Since the baseline ${report.baseline}: ${report.changed.length} files changed. Changed before and untouched: ${report.preexisting.length}.${report.overlapping.length ? ` Changed before and now (attributed per file only): ${report.overlapping.join(', ')}.` : ''} The checks themselves always judge the whole project.`));
    const open = report.results.filter(r => r.lastKnown).map(r => `${r.id} (${r.lastKnown})`);
    if (open.length) console.log(L(`In diesem Lauf nicht beurteilt, zuletzt nicht bestanden: ${open.join(', ')}.`, `Not judged in this run, last not passed: ${open.join(', ')}.`));
    if (report.notExecutedRequired.length) console.log(L(`Nicht ausgeführte Pflichtprüfungen (${report.notExecutedRequired.length}): ${report.notExecutedRequired.join(', ')}. Das Ergebnis gilt nur für die ausgeführten Prüfungen.`, `Required checks not executed (${report.notExecutedRequired.length}): ${report.notExecutedRequired.join(', ')}. The result applies only to the executed checks.`));
  }
  return exitCode(report.status);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, error => { console.error(L(`Konfigurationsfehler: ${error.message}`, `Configuration error: ${error.message}`)); process.exitCode = 4; });
}
