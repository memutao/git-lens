'use strict';

function normalizeWhitespace(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(value, maxLength) {
  const text = normalizeWhitespace(value);
  const limit = Math.max(1, Number(maxLength) || 50);
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, Math.max(1, limit - 1))}…`;
}

function isUncommitted(hash) {
  return /^0+$/.test(String(hash || ''));
}

function shortHash(hash) {
  const value = String(hash || '');
  return isUncommitted(value) ? '未提交' : value.slice(0, 8);
}

function relativeTime(timestamp, now = Date.now()) {
  const seconds = Math.max(0, Math.floor(now / 1000) - Number(timestamp));
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return '刚刚';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks} 周前`;
  const months = Math.floor(days / 30);
  if (days < 365) return `${months} 个月前`;
  return `${Math.floor(days / 365)} 年前`;
}

function formatDate(timestamp, style = 'relative', now = Date.now()) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return '';
  if (style === 'iso') {
    return new Date(value * 1000).toISOString();
  }
  if (style === 'absolute') {
    return new Date(value * 1000).toLocaleString('zh-CN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  }
  return relativeTime(value, now);
}

function escapeMarkdown(value) {
  return String(value ?? '').replace(/([\\`*_{}[\]()#+!|>])/g, '\\$1');
}

function formatAnnotation(blame, options = {}) {
  if (!blame) return '';
  if (isUncommitted(blame.hash)) {
    return '未提交更改';
  }
  const template = options.template || '{author} · {date} · {message}';
  const values = {
    author: normalizeWhitespace(blame.author) || '(unknown)',
    email: normalizeWhitespace(blame.email),
    date: formatDate(blame.timestamp, options.dateStyle),
    message: truncate(blame.summary, options.maxMessageLength),
    hash: shortHash(blame.hash)
  };
  return template.replace(/\{(author|email|date|message|hash)\}/g, (_, key) => values[key]);
}

function buildHoverMarkdown(blame, options = {}) {
  if (!blame) return '';
  if (isUncommitted(blame.hash)) {
    return '**未提交更改**\n\n该行在工作区中被修改，尚未提交。';
  }
  const author = escapeMarkdown(blame.author || '(unknown)');
  const email = escapeMarkdown(blame.email);
  const subject = escapeMarkdown(blame.summary || '(no commit message)');
  const date = formatDate(blame.timestamp, options.dateStyle);
  const hash = shortHash(blame.hash);
  return [
    `**${author}**${email ? ` \`<${email}>\`` : ''}`,
    `${escapeMarkdown(date)} · \`${hash}\``,
    '',
    subject
  ].join('\n');
}

function parseBlame(output) {
  const lines = String(output || '').split(/\r?\n/);
  if (lines.length === 0) return null;
  const first = /^([0-9a-f]{40}) \d+ \d+(?: \d+)?$/.exec(lines[0]);
  if (!first) return null;
  const fields = { hash: first[1] };
  for (const line of lines.slice(1)) {
    if (line.startsWith('\t')) break;
    const space = line.indexOf(' ');
    if (space < 0) continue;
    fields[line.slice(0, space)] = line.slice(space + 1);
  }
  const hash = fields.hash;
  return {
    hash,
    author: fields.author || '',
    email: String(fields['author-mail'] || '').replace(/^<|>$/g, ''),
    timestamp: Number(fields['author-time']) || 0,
    summary: fields.summary || '',
    uncommitted: isUncommitted(hash)
  };
}

function parseLineHistory(output) {
  const entries = [];
  for (const line of String(output || '').split(/\r?\n/)) {
    const parts = line.split('\t');
    if (parts.length < 5) continue;
    const [hash, author, email, date, ...subjectParts] = parts;
    if (!/^[0-9a-f]{40}$/.test(hash)) continue;
    entries.push({
      hash,
      author,
      email,
      date,
      subject: subjectParts.join('\t')
    });
  }
  return entries;
}

module.exports = {
  normalizeWhitespace,
  truncate,
  isUncommitted,
  shortHash,
  relativeTime,
  formatDate,
  formatAnnotation,
  buildHoverMarkdown,
  escapeMarkdown,
  parseBlame,
  parseLineHistory
};
