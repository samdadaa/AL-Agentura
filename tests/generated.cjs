// Writes composed architectures into temporary folders, exactly as planned.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseSpec } = require('../out/core/architecture/spec');
const { createArchitectureDraft } = require('../out/core/architecture/draft');
const { TEMPLATE_FILES, templateSegments } = require('../out/core/architecture/generate');

const resources = path.resolve(__dirname, '../resources/templates');
const templates = { version: '1.0', files: Object.fromEntries(TEMPLATE_FILES.map(id => [id, fs.readFileSync(path.join(resources, ...templateSegments(id)), 'utf8')])) };
const gitignore = fs.readFileSync(path.join(resources, 'al.gitignore'), 'utf8');
const specText = name => fs.readFileSync(path.join(__dirname, 'fixtures/specs', name + '.json'), 'utf8');
const fixture = name => parseSpec(specText(name));
const draft = spec => createArchitectureDraft(spec, templates, gitignore);
function write(plan) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'al v2 ')));
  for (const operation of plan.operations) {
    const target = path.join(root, operation.relativePath);
    if (operation.kind === 'directory') fs.mkdirSync(target);
    else fs.writeFileSync(target, operation.content, { flag: 'wx' });
  }
  return root;
}
module.exports = { templates, gitignore, specText, fixture, draft, write };
