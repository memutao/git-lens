'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('does not add sidebar views or authentication', () => {
  assert.equal(manifest.contributes.views, undefined);
  assert.equal(manifest.contributes.viewsContainers, undefined);
  assert.equal(manifest.contributes.authentication, undefined);
});

test('has the expected commands and settings', () => {
  const commands = manifest.contributes.commands.map((item) => item.command);
  assert.deepEqual(commands, [
    'gitLens.toggleLineBlame',
    'gitLens.showLineHistory',
    'gitLens.showCommitDetails'
  ]);
  for (const key of ['enabled', 'annotationTemplate', 'dateStyle', 'maxMessageLength', 'delay']) {
    assert.ok(manifest.contributes.configuration.properties[`gitLens.${key}`]);
  }
});
