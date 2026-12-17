// Ticket management in the real host: files, editor state, watcher and the panel as the client drives it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const driver = require('./cockpit-driver.cjs');

exports.run = async function () {
  const dir = path.join(fs.realpathSync(os.tmpdir()), `al-tickets-${randomUUID()}`);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'app.json'), '{"name":"Ticket fixture","runtime":"13.0"}');
  const root = vscode.Uri.file(dir);
  const file = name => path.join(dir, name);
  const read = (name = 'TODO.md') => fs.readFileSync(file(name), 'utf8');
  const dialog = vscode.window.showOpenDialog;
  vscode.window.showOpenDialog = async () => [root];
  const cockpit = driver.install();
  const has = text => page => JSON.stringify(page).includes(text);
  const field = (page, id) => {
    const walk = blocks => blocks.flatMap(block => [block, ...(block.kind === 'group' ? walk(block.blocks) : [])]);
    return walk(page.blocks).find(block => block.id === id);
  };
  const fill = async values => { for (const [id, value] of Object.entries(values)) await cockpit.set(id, value); };
  try {
    await vscode.commands.executeCommand('alAgentura.newTicket');
    await cockpit.waitId('ticket-new');
    // Required fields: nothing is written, the message sits at the field.
    await cockpit.act('save');
    assert.ok(field(cockpit.page, 'title').error && field(cockpit.page, 'requirements').error);
    assert.equal(fs.existsSync(file('TODO.md')), false);

    // Only title and requirements, in a project without a ticket file.
    await fill({ title: 'Erstes Ticket', requirements: 'a\n\n- b\n* [x] c' });
    await cockpit.act('save');
    await cockpit.waitFor(has('AL-001 created'), 'AL-001');
    assert.match(read(), /^# Tickets\n\n<!--\n[\s\S]*?-->\n\n## AL-001 — Erstes Ticket\n\*\*Status:\*\* Open/);
    assert.match(read(), /- \[ \] a\n- \[ \] b\n- \[ \] c\n/);
    assert.equal(field(cockpit.page, 'title').value, '', 'form is ready for the next ticket');
    assert.equal(vscode.window.visibleTextEditors.some(editor => editor.document.uri.fsPath === file('TODO.md')), false, 'file is not opened by itself');

    // Directly the next one, with all optional fields.
    const before = read();
    await fill({ title: 'Zweites', requirements: 'r', context: 'Weil.\n\nDarum.', acceptance: 'ok', dependencies: 'AL-001', priority: 'high' });
    assert.ok(field(cockpit.page, 'priority'));
    await cockpit.act('save');
    await cockpit.waitFor(has('AL-002 created'), 'AL-002');
    assert.ok(read().startsWith(before));
    for (const part of ['**Priority:** High', '### Context', '### Acceptance Criteria', '### Dependencies', 'All acceptance criteria met.']) assert.ok(read().includes(part), part);

    // External numbers, duplicates.
    await cockpit.set('mode', 'external');
    await fill({ externalId: '4821', title: 'Extern', requirements: 'r' });
    await cockpit.act('save');
    await cockpit.waitFor(has('AL-4821 created'), 'AL-4821');
    await fill({ externalId: 'AL-4821', title: 'Doppelt', requirements: 'r' });
    const unchanged = read();
    await cockpit.act('save');
    await cockpit.waitFor(has('already exists'), 'duplicate');
    assert.equal(read(), unchanged);
    assert.equal(field(cockpit.page, 'title').value, 'Doppelt', 'input survives the failure');
    await cockpit.set('externalId', '4822');

    // Unsaved editor changes: nothing is written, nothing is lost.
    const uri = vscode.Uri.joinPath(root, 'TODO.md');
    const document = await vscode.workspace.openTextDocument(uri);
    const edit = new vscode.WorkspaceEdit();
    edit.insert(uri, new vscode.Position(0, 0), 'ungespeichert\n');
    await vscode.workspace.applyEdit(edit);
    await cockpit.act('save');
    await cockpit.waitFor(has('unsaved changes'), 'dirty');
    assert.equal(read(), unchanged);
    assert.ok(document.isDirty && document.getText().startsWith('ungespeichert'));
    await vscode.window.showTextDocument(document);
    await vscode.commands.executeCommand('workbench.action.files.revert');
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

    // Write protection: no success message, input stays.
    if (process.platform !== 'win32' && process.getuid?.() !== 0) {
      fs.chmodSync(file('TODO.md'), 0o444);
      await cockpit.act('save');
      await cockpit.waitFor(has('could not be written'), 'read-only');
      assert.equal(read(), unchanged);
      assert.equal(field(cockpit.page, 'title').value, 'Doppelt');
      fs.chmodSync(file('TODO.md'), 0o644);
    }

    // A second file, chosen in the panel.
    fs.writeFileSync(file('TODO2.md'), '# V2\r\n\r\n## V2-007 — Alt\r\n\r\n**Status:** Offen\r\n');
    await cockpit.act('list');
    await cockpit.act('refresh');
    await cockpit.set('file', 'TODO2.md');
    await cockpit.act('new');
    await cockpit.set('mode', 'local');
    await fill({ title: 'Neu in V2', requirements: 'r' });
    await cockpit.act('save');
    await cockpit.waitFor(has('V2-008 created'), 'V2-008');
    assert.match(read('TODO2.md'), /## V2-008 — Neu in V2\r\n\*\*Status:\*\* Offen/);
    assert.equal(read(), unchanged);

    // Changes by an agent appear by themselves; merged duplicates are reported.
    await cockpit.act('list');
    await cockpit.set('file', 'TODO.md');
    await cockpit.waitFor(page => page.id === 'tickets' && has('AL-4821')(page), 'list');
    fs.writeFileSync(file('TODO.md'), read().replace('- [ ] a', '- [x] a') + '\n## AL-002 — aus Merge\n');
    const listed = await cockpit.waitFor(has('Duplicate ticket numbers'), 'watcher');
    const rows = listed.blocks.find(block => block.kind === 'rows').rows;
    assert.equal(rows.find(row => row.title.startsWith('AL-001')).cells[2].progress, 33);

    // Project validation reports the conflict too.
    const { indexProject } = require('../../out/analysis/indexProject');
    const { loadBundledTemplates } = require('../../out/templates/bundled');
    const project = await indexProject(root, await loadBundledTemplates(extensionUri()));
    assert.ok(project.index.issues.some(issue => /AL-002 (ist mehrfach vergeben|is used more than once)/.test(issue.message)));

    // One click shows the whole ticket; status, priority and boxes are saved at once.
    const view = title => cockpit.page.blocks.find(block => block.kind === 'rows').rows.find(row => row.title.startsWith(title)).open;
    const all = blocks => blocks.flatMap(block => [block, ...(block.kind === 'group' ? all(block.blocks) : [])]);
    const boxes = page => all(page.blocks).filter(block => block.kind === 'checks').flatMap(block => block.items);
    const box = label => boxes(cockpit.page).find(item => item.label === label);
    await cockpit.act(view('AL-001'));
    await cockpit.waitId('ticket-detail');
    let beforeEdit = read();
    await cockpit.act(box('b').id);
    await cockpit.waitFor(page => page.id === 'ticket-detail' && boxes(page).some(item => item.label === 'b' && item.checked), 'ticked');
    assert.ok(read().includes('- [x] a\n- [x] b\n- [ ] c\n'));
    await cockpit.set('setStatus', 'in-progress');
    await cockpit.set('setPriority', 'critical');
    await cockpit.waitFor(has('2 of 3'), 'progress');
    assert.ok(read().includes('**Status:** In Progress') && /\*\*(Priorität|Priority):\*\* Critical/.test(read()));
    assert.equal(read().slice(read().indexOf('## AL-002')), beforeEdit.slice(beforeEdit.indexOf('## AL-002')), 'other tickets untouched');

    // The open detail view follows an agent.
    fs.writeFileSync(file('TODO.md'), read().replace('- [ ] c', '- [x] c').replace('**Status:** In Progress', '**Status:** Blocked'));
    await cockpit.waitFor(page => page.id === 'ticket-detail' && boxes(page).find(item => item.label === 'c')?.checked, 'agent tick');
    assert.equal(field(cockpit.page, 'setStatus').options.find(option => option.selected).id, 'blocked');

    // An open form follows too, and keeps what was typed.
    await cockpit.act('edit');
    await cockpit.waitId('ticket-edit');
    assert.equal(field(cockpit.page, 'requirements').value, '[x] a\n[x] b\n[x] c');
    await cockpit.set('title', 'Mein Titel');
    fs.writeFileSync(file('TODO.md'), read().replace('- [x] c', '- [ ] c'));
    await cockpit.waitFor(has('changed outside'), 'followed');
    assert.equal(field(cockpit.page, 'title').value, 'Mein Titel');
    assert.equal(field(cockpit.page, 'requirements').value, '[x] a\n[x] b\nc');

    // Leaving and returning keeps the input.
    await cockpit.act('list');
    await cockpit.act(view('AL-001'));
    await cockpit.act('edit');
    await cockpit.waitFor(has('restored'), 'edit draft');
    assert.equal(field(cockpit.page, 'title').value, 'Mein Titel');

    // Both change the same thing: nothing is overwritten until the user says so.
    fs.writeFileSync(file('TODO.md'), read().replace('Erstes Ticket', 'Titel vom Agenten'));
    await cockpit.waitFor(has('Conflict'), 'conflict');
    assert.ok(has('Titel vom Agenten')(cockpit.page));
    const agent = read();
    await cockpit.act('save');
    await cockpit.waitFor(has('Conflict'), 'still conflict');
    assert.equal(read(), agent);
    await cockpit.act('overwrite');
    await cockpit.waitFor(has('AL-001 saved'), 'own version');
    assert.ok(read().includes('## AL-001 — Mein Titel') && read().includes('**Status:** Blocked'));

    // Discarding takes the file's version and leaves the draft for new tickets alone.
    await cockpit.act('edit');
    await cockpit.set('title', 'verwerfen');
    await cockpit.act('reload');
    await cockpit.waitFor(page => page.id === 'ticket-edit' && field(page, 'title').value === 'Mein Titel', 'reloaded');
    await cockpit.act('list');
    await cockpit.act('new');
    assert.equal(field(cockpit.page, 'title').value, 'Doppelt', 'the draft for a new ticket is untouched');
    await cockpit.act('list');

    // New tickets of an agent appear; search and filters stay; a removed ticket leaves the detail view.
    await cockpit.set('search', 'agent');
    fs.writeFileSync(file('TODO.md'), `${read()}\n## AL-9000 — vom Agenten angelegt\n**Status:** Open\n\n### Anforderungen\n- [ ] q\n`);
    await cockpit.waitFor(has('AL-9000'), 'new by agent');
    assert.equal(field(cockpit.page, 'search').value, 'agent');
    await cockpit.act(view('AL-9000'));
    fs.writeFileSync(file('TODO.md'), read().slice(0, read().indexOf('## AL-9000')));
    await cockpit.waitFor(has('is no longer in'), 'removed');

    // A half-written code block: warned, and nothing is written into the file.
    fs.writeFileSync(file('TODO.md'), `${read()}\n\`\`\`\n`);
    await cockpit.waitFor(has('Unclosed code block'), 'unclosed');
    await cockpit.set('search', '');
    await cockpit.act(view('AL-001'));
    const broken = read();
    await cockpit.set('setStatus', 'done');
    await cockpit.waitFor(has('unclosed code block'), 'refused');
    assert.equal(read(), broken);
    assert.ok(boxes(cockpit.page).every(item => item.disabled));
    fs.writeFileSync(file('TODO.md'), broken.replace(/\n```\n$/, ''));

    // Writers in one window run one after another; a foreign change during a write is taken into account.
    const { updateTicketFile } = require('../../out/generation/ticketFile');
    fs.writeFileSync(file('PAR.md'), 'start\n');
    await Promise.all(Array.from({ length: 8 }, (_, n) => updateTicketFile(root, 'PAR.md', text => ({ text: `${text}${n}\n`, result: n }))));
    assert.equal(read('PAR.md'), 'start\n0\n1\n2\n3\n4\n5\n6\n7\n');
    let calls = 0;
    await updateTicketFile(root, 'PAR.md', text => {
      if (!calls++) fs.writeFileSync(file('PAR.md'), 'fremd\n');
      return { text: `${text}eigen\n`, result: 0 };
    });
    assert.equal(read('PAR.md'), 'fremd\neigen\n');
    fs.writeFileSync(file('outside.txt'), 'x');
    if (process.platform !== 'win32') {
      fs.symlinkSync(file('outside.txt'), file('LINK.md'));
      await assert.rejects(updateTicketFile(root, 'LINK.md', () => ({ text: 'y', result: 0 })), /is a link/);
      assert.equal(read('outside.txt'), 'x');
    }
    // Monorepo: every project has its own list; dependencies are not searched, the folder is chosen in the panel.
    for (const folder of ['apps/sales', 'apps/stock/app', 'apps/new', 'node_modules/dep']) fs.mkdirSync(file(folder), { recursive: true });
    fs.writeFileSync(file('apps/sales/TODO.md'), '# Sales\n\n## SAL-001 — Verkauf\n**Status:** Open\n**Priorität:** High\n**Erstellt am:** 10.11.2026\n\n## SAL-002 — Später\n**Erstellt am:** 2026-12-01\n**Zuletzt geändert:** 02.12.2026\n\n### 3 Sonstiges\nfrei\n');
    fs.writeFileSync(file('apps/stock/TODO.md'), '# Stock\n\n### STK-001 — altes Format\n');
    for (const app of ['apps/stock/app/app.json', 'apps/new/app.json']) fs.writeFileSync(file(app), '{}');
    fs.writeFileSync(file('node_modules/dep/TODO.md'), '## X-001 — fremd\n');
    await cockpit.act('list');
    await cockpit.act('refresh');
    const folders = () => field(cockpit.page, 'folder').options.map(option => option.id);
    assert.deepEqual(folders(), ['', 'apps/new', 'apps/sales', 'apps/stock']);
    await cockpit.set('folder', 'apps/sales');
    const table = () => cockpit.page.blocks.find(block => block.kind === 'rows')?.rows ?? [];
    assert.deepEqual(table().map(row => row.title), ['SAL-002 · Später', 'SAL-001 · Verkauf']);
    assert.deepEqual(table()[1].cells.map(cell => cell.text), ['Open', 'High', '–', '10.11.2026', '–']);
    await cockpit.set('createdFrom', '2026-11-15');
    assert.deepEqual(table().map(row => row.title), ['SAL-002 · Später']);
    await cockpit.set('createdFrom', '');
    await cockpit.set('updatedTo', '2026-12-31');
    assert.equal(table().length, 1);
    await cockpit.act('clear-filters');
    assert.equal(table().length, 2);
    await cockpit.act(view('SAL-002'));
    assert.ok(cockpit.page.blocks.some(block => block.kind === 'group' && block.accent && block.title === '3 Sonstiges'));
    await cockpit.act('list');

    // The status is changed in its column; deleting needs the confirmation and removes only the chosen ticket.
    const row = title => table().find(item => item.title.startsWith(title));
    await cockpit.set(row('SAL-001').cells[0].choice.id, 'blocked');
    await cockpit.waitFor(() => row('SAL-001').cells[0].text === 'Blocked', 'status in the row');
    assert.ok(read('apps/sales/TODO.md').includes('**Status:** Blocked'));
    const warn = vscode.window.showWarningMessage;
    try {
      const asked = [];
      let answer;
      vscode.window.showWarningMessage = async (message, options, ...items) => { asked.push(`${message} ${options.detail}`); return answer && items[0]; };
      await cockpit.act(row('SAL-002').pick.id);
      const before = read('apps/sales/TODO.md');
      await cockpit.act('delete');
      assert.equal(read('apps/sales/TODO.md'), before, 'nothing without confirmation');
      answer = true;
      await cockpit.act('delete');
      await cockpit.waitFor(has('SAL-002 deleted'), 'deleted');
      assert.equal(read('apps/sales/TODO.md'), before.slice(0, before.indexOf('## SAL-002')));
      assert.ok(asked.length === 2 && asked[1].includes('SAL-002 · Später'));
      assert.deepEqual(table().map(item => item.title), ['SAL-001 · Verkauf']);
    } finally { vscode.window.showWarningMessage = warn; }
    await cockpit.set('folder', 'apps/new');
    await cockpit.act('new');
    await fill({ title: 'Erstes im Projekt', requirements: 'r' });
    await cockpit.act('save');
    await cockpit.waitFor(has('AL-001 created'), 'subfolder');
    assert.ok(read('apps/new/TODO.md').includes('<!--') && read('apps/new/TODO.md').includes('## AL-001 — Erstes im Projekt'));
    // A list that appears later is offered without a refresh.
    await cockpit.act('list');
    fs.mkdirSync(file('apps/late'));
    fs.writeFileSync(file('apps/late/TODO.md'), '## L-001 — neu\n');
    await cockpit.waitFor(page => field(page, 'folder').options.some(option => option.id === 'apps/late'), 'new list');

    // Agent instructions: shown first, appended on request, never replacing anything.
    fs.writeFileSync(file('AGENTS.md'), '# Eigene Regeln\n');
    await cockpit.act('refresh');
    await cockpit.act('agent-format');
    await cockpit.waitId('ticket-format');
    assert.equal(read('AGENTS.md'), '# Eigene Regeln\n');
    await cockpit.act('format-append');
    await cockpit.waitFor(has('Ticket format added'), 'format');
    assert.ok(read('AGENTS.md').startsWith('# Eigene Regeln\n\n<!-- al-agentura:block ticket-format -->'));
    assert.ok(!cockpit.page.actions.some(action => action.id === 'agent-format'));

    console.log('V2-084: ticket management passed (create, number, edit, conflicts, dirty editor, read-only, watcher, second file).');
  } finally {
    cockpit.close();
    cockpit.restore();
    vscode.window.showOpenDialog = dialog;
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    fs.rmSync(dir, { recursive: true, force: true });
  }

  function extensionUri() { return vscode.extensions.getExtension(`${require('../../package.json').publisher}.al-agentura`).extensionUri; }
};
