// Regression: the development knowledge of V1.0.4 must stay available in every generated profile.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { standardSpec, modularSpec } = require('../out/core/architecture/presets');
const { validateSpec } = require('../out/core/architecture/spec');
const { relevantGuidelines } = require('../out/core/guidelines');
const { fixture, draft } = require('./generated.cjs');

const profiles = () => ({
  standard: standardSpec('P'), modular: modularSpec('P', ['Sales', 'Finance']), flat: fixture('small'), hybrid: fixture('billing'),
  addin: fixture('addin'), harness: fixture('harness'), multiapp: fixture('multiapp')
});
const content = plan => plan.operations.filter(o => o.kind === 'file');

/** Each entry is a rule group of the V1 templates; all terms must be findable in the generated project. */
const V1_KNOWLEDGE = {
  workflow: ['ausdrücklich', 'Zur Prüfung', 'Erledigt', 'Akzeptanzkriterien'],
  safety: ['stillschweigend ersetzen, verschieben', 'Commits', 'Produktiv', 'Secrets', 'erfunden'],
  structure: ['ein Objekt je Datei', '30 Zeichen', 'idRanges', '.Codeunit.al', 'PageExt'],
  style: ['2 Leerzeichen', 'PascalCase', 'XML-Komm', 'begin'],
  performance: ['SetRange', 'SetFilter', 'FindSet', 'SetLoadFields', 'CalcFields', 'Schleifen', 'Sperr', 'Transaktion'],
  events: ['Subscriber', 'IsHandled', 'IntegrationEvent'],
  errors: ['TryFunction', 'Commit', 'Validate', 'Telemetrie'],
  security: ['Berechtigungssätze', 'DataClassification', 'IsolatedStorage', 'Mandant', 'Sandbox'],
  testing: ['Subtype = Test', 'Library Assert', 'GIVEN', 'Storno', 'Berechtigung'],
  sources: ['vibe-coding-rules/', 'al-code-style', 'al-naming-conventions', 'al-performance', 'al-error-handling', 'al-events', 'al-testing']
};

test('Every profile ships the full AL standard, project conventions, security and an agent start file', () => {
  for (const [name, spec] of Object.entries(profiles())) {
    const files = content(draft(spec));
    const all = files.map(o => o.content).join('\n');
    for (const [group, terms] of Object.entries(V1_KNOWLEDGE)) for (const term of terms) assert.ok(all.includes(term), `${name}: ${group} „${term}“`);
    for (const file of ['AGENTS.md', 'docs/AGENT_START.md', 'docs/CONVENTIONS.md', 'docs/SECURITY.md', 'docs/engineering/AL_STANDARD.md']) assert.ok(files.some(o => o.relativePath === file), `${name} ${file}`);
    assert.match(files.find(o => o.relativePath === 'AGENTS.md').content, /Pflichtlektüre[\s\S]*AL_STANDARD\.md/);
  }
});

test('Standard and modular are presets of the same engine without unneeded object folders', () => {
  for (const spec of [standardSpec('P'), modularSpec('P', ['Sales'])]) {
    const folders = draft(spec).operations.filter(o => o.kind === 'directory').map(o => o.relativePath);
    for (const unwanted of ['XmlPorts', 'Queries', 'Profiles', 'Interfaces']) assert.ok(!folders.some(f => f.endsWith(unwanted)), unwanted);
  }
});

test('Project intake is carried into the context; missing facts stay open', () => {
  const spec = validateSpec({ schemaVersion: 1, name: 'P', goal: 'Zählerstände abrechnen', processes: ['Import → Prüfung → Rechnung'], interfaces: ['SFTP Eingang'],
    decisions: ['Buchung nur über Standard'], standards: ['Kommentare auf Englisch'], distribution: 'pte', affix: 'ACM',
    layout: 'modular', modules: [{ name: 'Billing', responsibility: 'Rechnungslauf' }, { name: 'Open' }] });
  const files = Object.fromEntries(content(draft(spec)).map(o => [o.relativePath, o.content]));
  assert.match(files['docs/PROJECT.md'], /Zählerstände[\s\S]*Import → Prüfung[\s\S]*SFTP/);
  assert.match(files['docs/CONVENTIONS.md'], /`ACM`[\s\S]*Kommentare auf Englisch[\s\S]*PerTenantExtensionCop/);
  assert.match(files['docs/ARCHITECTURE.md'], /Rechnungslauf[\s\S]*Buchung nur über Standard/);
  assert.match(files['docs/modules/open.md'], /Offen – fachlich/);
  assert.deepEqual(JSON.parse(files['.vscode/settings.json'])['al.codeAnalyzers'], ['${CodeCop}', '${UICop}', '${PerTenantExtensionCop}']);
  const empty = Object.fromEntries(content(draft(standardSpec('P'))).map(o => [o.relativePath, o.content]));
  assert.match(empty['docs/PROJECT.md'], /Offen: Welches Problem/);
  for (const bad of [{ affix: 'x' }, { distribution: 'saas' }]) assert.throws(() => validateSpec({ schemaVersion: 1, name: 'P', ...bad }));
});

test('Ticket wording selects the matching topics', () => {
  const topics = text => relevantGuidelines(text).map(p => path.basename(p, '.md'));
  assert.ok(topics('Import ist langsam bei großen Datenmengen').includes('PERFORMANCE'));
  assert.ok(topics('Beim Buchen Event Subscriber ergänzen').includes('EVENTS'));
  assert.ok(topics('API Endpunkt mit Token').includes('SECURITY'));
  assert.ok(topics('Caption auf der Seite').includes('UI_TEXT'));
  assert.ok(!topics('Caption auf der Seite').includes('PERFORMANCE'));
  assert.ok(fs.existsSync(path.join(__dirname, '../resources/templates/al-guidelines/AL_STANDARD.md')));
});

test('Setup of an existing project adds the same AL standard and keeps existing files', () => {
  const { planExistingProject } = require('../out/core/existingProject');
  const { loadManifest } = require('../out/templates/catalog');
  const { loadExistingDocumentationTemplates } = require('../out/core/existingDocumentationTemplates');
  const { templates, gitignore } = require('./generated.cjs');
  const base = path.resolve(__dirname, '../resources/templates');
  const read = file => fs.readFileSync(path.join(base, file), 'utf8');
  const agentDocs = Object.fromEntries(['AGENTS.md', 'TODO.md', 'GETTING_STARTED.md', 'README.md', 'docs/PROJECT.md', 'docs/ARCHITECTURE.md', 'docs/CONVENTIONS.md', 'docs/SECURITY.md', 'docs/TESTS.md', 'docs/modules/INDEX.md'].map(p => [p, read(`agent-docs/${p}`)]));
  const existingDocs = loadExistingDocumentationTemplates(read('existing-project/version.json'),
    Object.fromEntries(['discovery', 'gaps', 'getting-started', 'index', 'initialization', 'module', 'project'].map(id => [id, read(`existing-project/${id}.md`)])));
  const bundle = { manifests: [loadManifest(read('al-standard/manifest.json'))], gitignore, agentDocs, existingDocs, architecture: templates };
  const context = { rootUri: 'file:///p', state: 'existing', appJsonStatus: 'missing', existingEntries: [], alFiles: [], objectFolders: [], detectedModules: [], issues: [], scanComplete: true };
  const plan = planExistingProject(context, bundle, { structure: 'preserve', modules: [], selectedModules: [] });
  const files = Object.fromEntries(plan.operations.map(o => [o.relativePath, o.content]));
  assert.ok(files['docs/engineering/AL_STANDARD.md'] && files['docs/engineering/al/PERFORMANCE.md']);
  assert.match(files['AGENTS.md'], /AL_STANDARD\.md/);
});

test('Context packages of different ticket kinds carry the mandatory AL rules, even over budget', () => {
  const { buildContextPackage } = require('../out/core/context/package');
  const spec = fixture('billing');
  const documents = Object.fromEntries(content(draft(spec)).filter(o => o.relativePath.endsWith('.md')).map(o => [o.relativePath, o.content]));
  const index = { apps: [], objects: [{ type: 'codeunit', id: 50100, name: 'Billing Run', file: 'src/Billing/Codeunits/BillingRun.Codeunit.al', app: '', line: 1, method: 'al-header' }],
    addIns: [], modules: [{ name: 'Billing', path: 'src/Billing', files: [] }], tests: [], harness: [], documentation: [], issues: [], complete: true };
  const pack = body => buildContextPackage({ ticket: { id: 'T-1', title: 'x', body, modules: [] }, modules: ['billing'], documents, index, spec, budget: 500 });
  const slow = pack('Rechnungslauf ist bei großen Datenmengen langsam');
  for (const file of ['AGENTS.md', 'docs/CONVENTIONS.md', 'docs/engineering/AL_STANDARD.md', 'docs/engineering/al/PERFORMANCE.md']) assert.ok(slow.included.includes(file), file);
  assert.ok(!slow.included.includes('docs/engineering/al/UI_TEXT.md'));
  assert.ok(slow.warnings.some(w => /Budget/.test(w)));
  assert.match(slow.text, /SetLoadFields[\s\S]*Billing Run/);
  const api = pack('Neuer API Endpunkt mit Token');
  assert.ok(api.included.includes('docs/engineering/al/INTEGRATION.md') && api.included.includes('docs/engineering/al/SECURITY.md'));
});

test('Generated agent rules: a commissioned ticket covers tests, fixes and documentation without interim approvals', () => {
  const agents = draft(standardSpec('P')).operations.find(o => o.relativePath === 'AGENTS.md').content;
  assert.match(agents, /autorisiert die vollständige Umsetzung einschließlich Tests, Fehlerkorrekturen und Dokumentation/);
  assert.match(agents, /ohne auf Zwischenabnahmen zu warten/);
  assert.doesNotMatch(agents, /Erst nach Zustimmung|Nur das ausdrücklich genannte Ticket/);
  const start = draft(standardSpec('P')).operations.find(o => o.relativePath === 'docs/AGENT_START.md').content;
  assert.doesNotMatch(start, /Zustimmung/);
});

test('AL guidelines: only compiler or platform enforced rules are tagged [P]; references name the real file', () => {
  const root = path.resolve(__dirname, '../resources/templates/al-guidelines');
  const text = id => fs.readFileSync(path.join(root, id), 'utf8');
  for (const [file, id] of [['AL_STANDARD.md', 'K-07'], ['al/ARCHITECTURE.md', 'AR-03'], ['al/CODE_STYLE.md', 'CS-04'], ['al/CODE_STYLE.md', 'NM-06'],
    ['al/UI_TEXT.md', 'UI-03'], ['al/SECURITY.md', 'SC-01'], ['al/SECURITY.md', 'SC-03'], ['al/SECURITY.md', 'SC-05']]) assert.match(text(file), new RegExp(`\\*\\*${id} \\[E\\]\\*\\*`), id);
  for (const [file, id] of [['AL_STANDARD.md', 'K-03'], ['al/EVENTS.md', 'EV-06'], ['al/CODE_STYLE.md', 'NM-01']]) assert.match(text(file), new RegExp(`\\*\\*${id} \\[P\\]\\*\\*`), id);
  const files = draft(standardSpec('P')).operations.map(o => o.relativePath);
  const security = draft(standardSpec('P')).operations.find(o => o.relativePath === 'docs/SECURITY.md').content;
  assert.match(security, /\.vscode\/launch\.json/);
  assert.ok(files.includes('docs/engineering/al/ANALYZERS.md'));
});
