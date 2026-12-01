'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { parseBlame, parseLineHistory } = require('./format');

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 10 * 1024 * 1024;

async function execGit(args, cwd) {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_PAGER: 'cat',
      GIT_OPTIONAL_LOCKS: '0'
    }
  });
  return stdout;
}

function canonicalPath(value) {
  try {
    return fs.realpathSync.native(value);
  } catch {
    try {
      return fs.realpathSync(value);
    } catch {
      return value;
    }
  }
}

async function getRepoRoot(file) {
  try {
    const output = await execGit(['rev-parse', '--show-toplevel'], path.dirname(file));
    const root = output.trim();
    return root ? canonicalPath(root) : undefined;
  } catch {
    return undefined;
  }
}

function safeRelative(root, file) {
  const relative = path.relative(canonicalPath(root), canonicalPath(file)).split(path.sep).join('/');
  if (!relative || relative.startsWith('../') || path.isAbsolute(relative)) {
    return undefined;
  }
  return relative.startsWith('-') ? `./${relative}` : relative;
}

function safeGitRef(ref) {
  return typeof ref === 'string' && /^[A-Za-z0-9][A-Za-z0-9._~^/-]*$/.test(ref) ? ref : undefined;
}

async function getBlame(file, line, ref) {
  const root = await getRepoRoot(file);
  if (!root) return undefined;
  const relative = safeRelative(root, file);
  if (!relative) return undefined;
  try {
    const revision = safeGitRef(ref);
    const args = ['blame'];
    if (revision) args.push(revision);
    args.push('--line-porcelain', '-L', `${line},${line}`, '--', relative);
    const output = await execGit(args, root);
    const blame = parseBlame(output);
    return blame ? { root, relative, blame } : undefined;
  } catch {
    return undefined;
  }
}

async function getLineHistory(file, line, ref) {
  const root = await getRepoRoot(file);
  if (!root) return undefined;
  const relative = safeRelative(root, file);
  if (!relative) return undefined;
  try {
    const revision = safeGitRef(ref);
    const args = ['log', '-L', `${line},${line}:${relative}`];
    if (revision) args.push(revision);
    args.push('--no-patch', '--max-count=30', '--format=%H%x09%an%x09%ae%x09%aI%x09%s');
    const output = await execGit(args, root);
    return { root, relative, entries: parseLineHistory(output) };
  } catch {
    return undefined;
  }
}

async function getCommitText(file, hash) {
  if (!/^[0-9a-f]{7,40}$/.test(String(hash || ''))) return undefined;
  const root = await getRepoRoot(file);
  if (!root) return undefined;
  try {
    const output = await execGit(
      ['show', '--no-ext-diff', '--no-color', '--format=fuller', '--stat', '--patch', hash],
      root
    );
    return { root, text: output };
  } catch {
    return undefined;
  }
}

module.exports = {
  execGit,
  getRepoRoot,
  getBlame,
  getLineHistory,
  getCommitText,
  safeRelative,
  safeGitRef
};
