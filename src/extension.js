'use strict';

const vscode = require('vscode');
const { getBlame, getLineHistory, getCommitText } = require('./git');
const { formatAnnotation, buildHoverMarkdown, formatDate, shortHash } = require('./format');

const COMMAND_TOGGLE = 'gitLens.toggleLineBlame';
const COMMAND_HISTORY = 'gitLens.showLineHistory';
const COMMAND_COMMIT = 'gitLens.showCommitDetails';

let decorationType;
let extensionUri;
let updateTimer;
let updateSequence = 0;
let enabled = true;

function config() {
  return vscode.workspace.getConfiguration('gitLens');
}


function isActiveEditor(editor) {
  const active = vscode.window.activeTextEditor;
  return Boolean(
    editor &&
      active &&
      editor.document.uri.toString() === active.document.uri.toString() &&
      editor.viewColumn === active.viewColumn
  );
}



function gitRefFromUri(uri) {
  if (!uri || uri.scheme !== 'git') return undefined;
  try {
    const query = JSON.parse(uri.query || '{}');
    return query.ref && query.ref !== '~' ? query.ref : undefined;
  } catch {
    return undefined;
  }
}

function currentLine(editor, activeLine) {
  if (!editor) return undefined;
  const uri = editor.document.uri;
  if (uri.scheme !== 'file' && uri.scheme !== 'git') return undefined;
  const line = activeLine ?? editor.selection.active.line;
  return {
    file: uri.fsPath,
    ref: gitRefFromUri(uri),
    line: line + 1
  };
}

function createDecorationType() {
  return vscode.window.createTextEditorDecorationType({
    rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    after: {
      margin: '0 0 0 2em',
      color: new vscode.ThemeColor('editorCodeLens.foreground'),
      fontStyle: 'italic'
    },
    gutterIconPath: extensionUri
      ? vscode.Uri.joinPath(extensionUri, 'media', 'git-lens.svg')
      : undefined,
    gutterIconSize: 'contain'
  });
}

function clearEditor(editor) {
  if (editor && decorationType) {
    editor.setDecorations(decorationType, []);
  }
}

function clearAllEditors() {
  for (const editor of vscode.window.visibleTextEditors) {
    clearEditor(editor);
  }
}

function scheduleUpdate(editor = vscode.window.activeTextEditor, immediate = false) {
  if (updateTimer) {
    clearTimeout(updateTimer);
    updateTimer = undefined;
  }
  const sequence = ++updateSequence;
  if (!enabled || !editor) {
    clearAllEditors();
    return;
  }
  const delay = immediate ? 0 : Math.max(0, Number(config().get('delay', 150)) || 0);
  updateTimer = setTimeout(() => {
    updateTimer = undefined;
    void updateEditor(editor, sequence);
  }, delay);
}

function makeDecoration(editor, target, result, formatOptions) {
  const text = formatAnnotation(result.blame, formatOptions);
  if (!text) return undefined;
  const hover = new vscode.MarkdownString(buildHoverMarkdown(result.blame, formatOptions));
  hover.isTrusted = false;
  const line = Math.min(target.line - 1, editor.document.lineCount - 1);
  const end = editor.document.lineAt(line).text.length;
  return {
    range: new vscode.Range(line, end, line, end),
    hoverMessage: hover,
    renderOptions: {
      after: {
        contentText: text,
        margin: '0 0 0 2em'
      }
    }
  };
}


async function updateEditor(editor, sequence) {
  if (sequence !== updateSequence || !enabled) return;
  if (!editor || !isActiveEditor(editor)) return;
  clearEditor(editor);

  const activeLine = editor.selection.active.line;
  const target = currentLine(editor, activeLine);
  if (!target || target.line < 1) return;

  const result = await getBlame(target.file, target.line, target.ref);
  if (sequence !== updateSequence || !enabled) return;
  if (!result || !isActiveEditor(editor)) {
    clearEditor(editor);
    return;
  }

  const formatOptions = {
    template: config().get('annotationTemplate'),
    dateStyle: config().get('dateStyle'),
    maxMessageLength: config().get('maxMessageLength')
  };
  const decoration = makeDecoration(editor, target, result, formatOptions);
  if (decoration) editor.setDecorations(decorationType, [decoration]);
}

async function toggleLineBlame() {
  const cfg = config();
  const inspected = cfg.inspect('enabled');
  const target =
    inspected?.workspaceValue !== undefined
      ? vscode.ConfigurationTarget.Workspace
      : vscode.ConfigurationTarget.Global;
  try {
    await cfg.update('enabled', !enabled, target);
  } catch (error) {
    void vscode.window.showErrorMessage(`Git Lens：切换失败。${error.message || error}`);
    return;
  }
  enabled = !enabled;
  updateSequence++;
  clearAllEditors();
  scheduleUpdate(vscode.window.activeTextEditor, true);
  void vscode.window.showInformationMessage(
    enabled ? 'Git Lens：已显示当前行 Git 记录。' : 'Git Lens：已关闭当前行 Git 记录。'
  );
}

async function showLineHistory() {
  const editor = vscode.window.activeTextEditor;
  const target = currentLine(editor);
  if (!target) {
    void vscode.window.showInformationMessage('Git Lens：请先打开一个 Git 仓库中的文件。');
    return;
  }

  const history = await getLineHistory(target.file, target.line, target.ref);
  if (!history || history.entries.length === 0) {
    void vscode.window.showInformationMessage('Git Lens：当前行没有可读取的提交历史。');
    return;
  }

  const dateStyle = config().get('dateStyle');
  const items = history.entries.map((entry) => {
    const date = Date.parse(entry.date);
    return {
      label: entry.subject || '(no commit message)',
      description: `${shortHash(entry.hash)} · ${entry.author} · ${
        Number.isFinite(date) ? formatDate(date / 1000, dateStyle) : entry.date
      }`,
      detail: entry.hash,
      entry
    };
  });

  const picked = await vscode.window.showQuickPick(items, {
    placeHolder: `第 ${target.line} 行的提交历史`,
    matchOnDescription: true,
    ignoreFocusOut: true
  });
  if (!picked) return;
  await openCommit(editor, picked.entry.hash);
}

async function showCommitDetails() {
  const editor = vscode.window.activeTextEditor;
  const target = currentLine(editor);
  if (!target) {
    void vscode.window.showInformationMessage('Git Lens：请先打开一个 Git 仓库中的文件。');
    return;
  }
  const result = await getBlame(target.file, target.line, target.ref);
  if (!result) {
    void vscode.window.showInformationMessage('Git Lens：当前行没有可读取的 Git 记录。');
    return;
  }
  if (result.blame.uncommitted) {
    void vscode.window.showInformationMessage('Git Lens：当前行有未提交修改，尚无提交详情。');
    return;
  }
  await openCommit(editor, result.blame.hash);
}

async function openCommit(editor, hash) {
  if (!editor) return;
  const file = editor.document.uri.fsPath;
  const result = await getCommitText(file, hash);
  if (!result) {
    void vscode.window.showErrorMessage('Git Lens：无法读取提交详情。');
    return;
  }
  const document = await vscode.workspace.openTextDocument({
    content: result.text,
    language: 'git-commit'
  });
  await vscode.window.showTextDocument(document, {
    preview: false,
    viewColumn: vscode.ViewColumn.Beside
  });
}





function activate(context) {
  extensionUri = context.extensionUri;
  decorationType = createDecorationType();
  enabled = config().get('enabled', true);

  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_TOGGLE, toggleLineBlame),
    vscode.commands.registerCommand(COMMAND_HISTORY, showLineHistory),
    vscode.commands.registerCommand(COMMAND_COMMIT, showCommitDetails),
    vscode.window.onDidChangeActiveTextEditor((editor) => scheduleUpdate(editor, true)),
    vscode.window.onDidChangeTextEditorSelection((event) => scheduleUpdate(event.textEditor)),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document === vscode.window.activeTextEditor?.document) {
        scheduleUpdate(vscode.window.activeTextEditor);
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('gitLens')) return;
      enabled = config().get('enabled', true);
      if (decorationType) decorationType.dispose();
      decorationType = createDecorationType();
      scheduleUpdate(vscode.window.activeTextEditor, true);
    }),
    {
      dispose() {
        if (updateTimer) clearTimeout(updateTimer);
        updateTimer = undefined;
        clearAllEditors();
        decorationType?.dispose();
        decorationType = undefined;
      }
    }
  );

  scheduleUpdate(vscode.window.activeTextEditor, true);
}

function deactivate() {
  if (updateTimer) clearTimeout(updateTimer);
  updateTimer = undefined;
  clearAllEditors();
  decorationType?.dispose();
  decorationType = undefined;
}

module.exports = {
  activate,
  deactivate
};
