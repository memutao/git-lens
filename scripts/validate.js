#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const failures = [];

function check(value, message) {
  if (!value) failures.push(message);
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

check(manifest.name === 'git-lens', 'package name must be git-lens.');
check(manifest.displayName === 'Git Lens', 'displayName must be Git Lens.');
check(manifest.publisher === 'mutao', 'publisher must be mutao.');
check(manifest.private === true, 'package must remain private.');
check(manifest.license === 'MIT', 'license must be MIT.');
check(manifest.main === './src/extension.js', 'main must be ./src/extension.js.');
check(exists('src/extension.js'), 'src/extension.js is missing.');
check(exists('README.md'), 'README.md is missing.');
check(exists('LICENSE'), 'LICENSE is missing.');
check(exists('.vscodeignore'), '.vscodeignore is missing.');
check(exists('media/git-lens.svg'), 'media/git-lens.svg is missing.');

const commands = new Set((manifest.contributes?.commands || []).map((item) => item.command));
for (const id of ['gitLens.toggleLineBlame', 'gitLens.showLineHistory', 'gitLens.showCommitDetails']) {
  check(commands.has(id), `command is missing: ${id}`);
}

const properties = manifest.contributes?.configuration?.properties || {};
for (const key of [
  'gitLens.enabled',
  'gitLens.annotationTemplate',
  'gitLens.dateStyle',
  'gitLens.maxMessageLength',
  'gitLens.delay'
]) {
  check(Boolean(properties[key]), `configuration is missing: ${key}`);
}

check(
  !manifest.contributes?.views && !manifest.contributes?.viewsContainers,
  'extension must not contribute sidebar views or view containers.'
);
check(
  !manifest.contributes?.authentication,
  'extension must not contribute authentication providers.'
);
check(
  Array.isArray(manifest.activationEvents) &&
    manifest.activationEvents.includes('onStartupFinished'),
  'extension must activate on startup to update the active line annotation.'
);

const source = fs.readFileSync(path.join(root, 'src/extension.js'), 'utf8');
check(!/vscode\.authentication/.test(source), 'extension must not use vscode.authentication.');
check(!/createWebviewPanel/.test(source), 'extension must not create a webview.');
check(!/https?:\/\//.test(source), 'extension must not make network requests.');

if (failures.length > 0) {
  console.error('Validation failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Validation passed.');
console.log(`- ${commands.size} commands`);
console.log(`- ${Object.keys(properties).length} configuration keys`);
console.log('- no sidebar views, authentication, webview, or network calls');
