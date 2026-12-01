'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseBlame,
  parseLineHistory,
  formatAnnotation,
  buildHoverMarkdown,
  formatDate,
  truncate,
  shortHash
} = require('../src/format');

const blameText = `1cc3618b353a91043413011eedacf78f3c354971 1 1 1
author memutao
author-mail <hrbust_mutao@foxmail.com>
author-time 1794647365
author-tz +0800
summary feat: JetBrains Type 0.4.0
filename README.md
\t# JetBrains Type
`;

test('parseBlame extracts commit fields', () => {
  const blame = parseBlame(blameText);
  assert.equal(blame.hash, '1cc3618b353a91043413011eedacf78f3c354971');
  assert.equal(blame.author, 'memutao');
  assert.equal(blame.email, 'hrbust_mutao@foxmail.com');
  assert.equal(blame.timestamp, 1794647365);
  assert.equal(blame.summary, 'feat: JetBrains Type 0.4.0');
  assert.equal(blame.uncommitted, false);
});

test('parseBlame recognizes uncommitted lines', () => {
  const zero = '0'.repeat(40);
  const blame = parseBlame(`${zero} 1 1 1\nauthor Not Committed Yet\nsummary \nfilename a.txt\n\tx\n`);
  assert.equal(blame.uncommitted, true);
  assert.equal(shortHash(blame.hash), '未提交');
});

test('formatAnnotation fills tokens and truncates messages', () => {
  const blame = parseBlame(blameText);
  const text = formatAnnotation(blame, {
    template: '{author} · {date} · {message}',
    dateStyle: 'iso',
    maxMessageLength: 16
  });
  assert.match(text, /^memutao · 2026-/);
  assert.equal(text.endsWith('feat: JetBrains…'), true);
});

test('buildHoverMarkdown includes commit details', () => {
  const blame = parseBlame(blameText);
  const hover = buildHoverMarkdown(blame, { dateStyle: 'iso' });
  assert.match(hover, /memutao/);
  assert.match(hover, /foxmail/);
  assert.match(hover, /1cc3618b/);
  assert.match(hover, /JetBrains Type 0/);
});

test('parseLineHistory parses tab-separated commits', () => {
  const output = [
    '1cc3618b353a91043413011eedacf78f3c354971\tmemutao\thrbust_mutao@foxmail.com\t2026-11-14T17:09:25+08:00\tfeat: JetBrains Type 0.4.0',
    'not-a-commit'
  ].join('\n');
  const entries = parseLineHistory(output);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].hash, '1cc3618b353a91043413011eedacf78f3c354971');
  assert.equal(entries[0].subject, 'feat: JetBrains Type 0.4.0');
});

test('Git refs reject option-like values', () => {
  const { safeGitRef } = require('../src/git');
  assert.equal(safeGitRef('HEAD~1'), 'HEAD~1');
  assert.equal(safeGitRef('--no-patch'), undefined);
  assert.equal(safeGitRef(''), undefined);
});

test('date and truncation helpers are deterministic', () => {
  const now = Date.UTC(2026, 0, 1, 0, 0, 0);
  assert.equal(formatDate(now / 1000 - 120, 'relative', now), '2 分钟前');
  assert.equal(formatDate(0, 'relative', now), '');
  assert.equal(truncate('one two three', 6), 'one t…');
});
