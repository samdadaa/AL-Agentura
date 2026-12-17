// Runs in its own process (node --test), so switching the language here does not affect other files.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { diskVscode, withVscode } = require('./helpers/diskVscode.cjs');

const repo = path.resolve(__dirname, '..');
const out = name => path.join(repo, 'out', name);
const GERMAN = /[äöüÄÖÜß„“]|\b(und|oder|nicht|der|die|das|den|ist|mit|für|von|kein|keine|Datei|Dateien|Projekt|Ordner|wird|zur|auf|nur|offen|Pflicht|Modul|Prüfung|Regeln)\b/;
function assertEnglish(where, text) {
  const line = String(text).split('\n').find(value => GERMAN.test(value));
  assert.equal(line, undefined, `${where}: ${line}`);
}
const strings = value => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);
/** A fresh copy of the compiled extension that sees VS Code in the given display language. */
function load(language, modules, folders = [repo]) {
  const stub = diskVscode(folders);
  stub.vscode.env.language = language;
  const [, ...loaded] = withVscode(stub.vscode, [out('language.js'), out('core/locale.js'), ...modules.map(out)]);
  return { stub, locale: loaded[0], modules: loaded.slice(1) };
}

test('The VS Code display language decides: German for every German locale, English for all others', () => {
  for (const [vscode, expected] of [['de', 'de'], ['de-CH', 'de'], ['en', 'en'], ['fr', 'en'], ['pt-br', 'en']]) assert.equal(load(vscode, []).locale.language(), expected, vscode);
});

test('Projects generated in English contain no German wording', async () => {
  const { stub, modules: [bundled, spec, draft, existing] } = load('en',
    ['templates/bundled.js', 'core/architecture/spec.js', 'core/architecture/draft.js', 'core/existingDocumentationTemplates.js']);
  assert.ok(existing);
  const templates = await bundled.loadBundledTemplates(stub.uri(repo));
  for (const [name, content] of Object.entries(templates.agentDocs)) assertEnglish(name, content);
  for (const name of fs.readdirSync(path.join(__dirname, 'fixtures/specs'))) {
    const parsed = spec.parseSpec(fs.readFileSync(path.join(__dirname, 'fixtures/specs', name), 'utf8'));
    const plan = draft.createArchitectureDraft(parsed, templates.architecture, templates.gitignore);
    // The runner carries both languages and only switches its default.
    for (const operation of plan.operations) {
      if (operation.relativePath === 'harness/run.mjs') assert.match(operation.content, /const DEFAULT_LANGUAGE = 'en';/);
      else if (operation.content) assertEnglish(`${name} ${operation.relativePath}`, operation.content);
    }
  }
});

test('Overview and setup pages are English, and German again for German VS Code', () => {
  const pages = language => {
    const { modules: [home, setup] } = load(language, ['core/ui/home.js', 'core/ui/setup.js']);
    const env = { folder: '/p', appJson: '{}', facts: [], recorded: false, needsTestApp: true };
    return [home.homePage({ folder: true, appJson: true, recorded: true, trusted: true, al: false, project: 'x' }),
      ...['mode', 'modules', 'types', 'features', 'intake', 'testapp', 'preview', 'run', 'done']
        .map(step => setup.setupPage({ ...setup.initialSetup(setup.newSpec('x'), '{}', true, false), step }, env))];
  };
  for (const page of pages('en')) assertEnglish(page.id, strings(page).join('\n'));
  assert.match(strings(pages('de')).join('\n'), /Projekt ergänzen/);
});

test('A German project stays usable in English: package rules, ticket format and ticket values are recognised', () => {
  const { modules: [conflicts, format, parser] } = load('en', ['core/context/conflicts.js', 'core/tickets/format.js', 'core/tickets/parser.js']);
  assert.ok(conflicts.allowsPackage('## Liegt ein Kontextpaket vor\n') && conflicts.allowsPackage('## If there is a context package\n'));
  assert.ok(format.hasTicketFormat('## Neue Tickets schreiben\n') && format.hasTicketFormat('## Writing new tickets\n'));
  assert.equal(parser.detectConventions('# Tickets\n').language, 'en', 'an empty file follows VS Code');
  assert.equal(parser.detectConventions('## AL-001 — A\n**Status:** Offen\n\n### Anforderungen\n- [ ] x\n').language, 'de', 'an existing file keeps its own');
});

test('The context package for an English ticket is English and finds the standard objects', async () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al i18n ')));
  const files = { 'app.json': JSON.stringify({ id: '11111111-0000-0000-0000-000000000000', name: 'App', publisher: 'P', version: '1.0.0.0', application: '28.0.0.0' }),
    'AGENTS.md': 'Shared rules', 'TODO.md': '# Tickets\n\n## T-001 — Field on the customer card\n**Status:** Open\n\n- [ ] Add a field to the customer card\n' };
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(root, file), text);
  const { stub, modules: [context] } = load('en', ['commands/context.js'], [root]);
  const data = new Map();
  const state = { get: key => data.get(key), update: async (key, value) => { data.set(key, value); } };
  const result = await context.agentPackage(stub.uri(repo), stub.uri(root), 'TODO.md', ['T-001'], state, []);
  assertEnglish('package', result.text.split(root).join(''));
  assert.match(result.text, /Customer/);
});

test('Manifest texts exist in both languages for every placeholder', () => {
  const manifest = fs.readFileSync(path.join(repo, 'package.json'), 'utf8');
  const keys = [...manifest.matchAll(/"%([\w.]+)%"/g)].map(match => match[1]).sort();
  for (const file of ['package.nls.json', 'package.nls.de.json']) assert.deepEqual(Object.keys(require(path.join(repo, file))).sort(), keys, file);
});
