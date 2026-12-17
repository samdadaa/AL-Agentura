// Agent hand-over in the real host. The Codex extension is stood in by a command of the same name;
// the real interface is checked by hand (docs/modules/AgentDispatch.md).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const vscode = require('vscode');
const driver = require('./cockpit-driver.cjs');

exports.run = async function () {
  const dir = path.join(fs.realpathSync(os.tmpdir()), `al-dispatch-${randomUUID()}`);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'app.json'), '{"name":"Dispatch fixture","runtime":"13.0"}');
  const todo = '# Tickets\n\n## AL-001 — Basis\n**Status:** Open\n\n### Anforderungen\n- [ ] eins\n\n## AL-002 — Aufbau\n**Status:** Open\n\n### Anforderungen\n- [ ] zwei\n\n### Abhängigkeiten\nAL-001\n';
  fs.writeFileSync(path.join(dir, 'TODO.md'), todo);
  const dialog = vscode.window.showOpenDialog, getExtension = vscode.extensions.getExtension;
  vscode.window.showOpenDialog = async () => [vscode.Uri.file(dir)];
  vscode.extensions.getExtension = id => id === 'openai.chatgpt' ? { id, packageJSON: { version: '0.0.0-test' } } : getExtension.call(vscode.extensions, id);
  const calls = [];
  let fail = false;
  const command = vscode.commands.registerCommand('chatgpt.implementTodo', async argument => {
    if (fail) throw new Error(`foreign ${argument.comment}`);
    calls.push(argument);
  });
  // Detection is cached; a change of this setting makes it run again.
  const chat = () => vscode.workspace.getConfiguration('chat');
  const reset = async () => { await chat().update('disableAIFeatures', true, vscode.ConfigurationTarget.Global); await chat().update('disableAIFeatures', undefined, vscode.ConfigurationTarget.Global); };
  const cockpit = driver.install();
  const has = text => page => JSON.stringify(page).includes(text);
  const action = id => cockpit.page.actions.find(item => item.id === id);
  const rows = () => cockpit.page.blocks.find(block => block.kind === 'rows').rows;
  const pick = title => rows().find(row => row.title.startsWith(title)).pick.id;
  try {
    await vscode.commands.executeCommand('alAgentura.manageTickets');
    await cockpit.waitId('tickets');
    await reset();
    await cockpit.act('refresh');

    // A prerequisite that is neither done nor selected stops the hand-over.
    await cockpit.act(pick('AL-002'));
    await cockpit.waitFor(() => /Codex/.test(action('send')?.label ?? ''), 'send button');
    await cockpit.act('send');
    await cockpit.waitFor(has('Nicht übergeben'), 'dependency');
    assert.equal(calls.length, 0);

    // A foreign error is named without repeating the prompt.
    await cockpit.act(pick('AL-001'));
    fail = true;
    await cockpit.act('send');
    await cockpit.waitFor(has('nicht angenommen'), 'failure');
    assert.ok(!has('foreign')(cockpit.page) && !has('Kontextpaket\\n')(cockpit.page));
    fail = false;

    // One package for both, in dependency order, sent once even on a double click.
    const seen = cockpit.state.pages.length;
    cockpit.send({ type: 'action', id: 'send' });
    cockpit.send({ type: 'action', id: 'send' });
    await cockpit.waitFor(has('AL-001, AL-002 → Codex'), 'sent');
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.ok(cockpit.state.pages.length > seen);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].comment.indexOf('### AL-001: Basis') > 0 && calls[0].comment.indexOf('### AL-001: Basis') < calls[0].comment.indexOf('### AL-002: Aufbau'));
    assert.equal(calls[0].fileName, path.join(dir, 'TODO.md'));
    assert.equal(fs.readFileSync(path.join(dir, 'TODO.md'), 'utf8'), todo, 'the hand-over changes no status');
    assert.ok(rows().every(row => row.title.includes('an Codex')));

    // Sending the same ticket again needs a second, explicit click.
    await cockpit.act(pick('AL-001'));
    await cockpit.act('send');
    await cockpit.waitFor(has('Gerade erst übergeben'), 'guard');
    assert.equal(calls.length, 1);
    await cockpit.act('send-again');
    await cockpit.waitFor(has('AL-001 → Codex'), 'again');
    assert.equal(calls.length, 2);

    console.log('AD: agent hand-over passed (dependencies, failure, double click, resend guard, unchanged ticket file).');
  } finally {
    command.dispose();
    vscode.extensions.getExtension = getExtension;
    vscode.window.showOpenDialog = dialog;
    await reset();
    cockpit.close();
    cockpit.restore();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
