# Git Lens

一个轻量的本地 Git 行记录工具，只做三件事：

- 当前行行尾显示 Git 作者、日期和提交标题
- 悬停查看完整提交信息
- 查看当前行的提交历史与提交详情

没有侧边栏按钮、没有登录、没有账号、没有网络请求，也不包含遥测。

## 使用

打开一个 Git 仓库中的文件，把光标移动到目标行，行尾会出现注释；鼠标悬停可查看完整信息。Diff 编辑器的 modified/右侧当前行支持注释，注释显示在行内容右侧；长行时左侧 gutter 图标仍可作为入口。支持工作区 Diff，也支持 `git:` 历史版本 Diff（如两个提交之间）。Diff 中两侧各自保留自己的 blame：点左侧会更新左侧并保留右侧已有的注释；点右侧同理，左右互不清除。

Diff 中当前行左侧还会显示一个 Git gutter 图标，悬停可查看完整提交信息。

命令面板：

```text
Git Lens: 开启 / 关闭当前行 Git 记录
Git Lens: 显示当前行历史
Git Lens: 查看当前行提交详情
```

后两项也在编辑器右键菜单中。Diff 编辑器中当前活动文件（modified 侧）也可以使用这些命令和行首注释。

## 配置

```text
gitLens.enabled              是否显示当前行注释，默认 true
gitLens.annotationTemplate   注释模板，默认 {author} · {date} · {message}
gitLens.dateStyle            relative / absolute / iso，默认 relative
gitLens.maxMessageLength     提交标题最大长度，默认 50
gitLens.delay                光标移动后的查询延迟，默认 150ms
```

模板变量：`{author}`、`{email}`、`{date}`、`{message}`、`{hash}`。

## 依赖

需要本机安装 `git`，当前文件位于 Git 工作树中。

## 开发

```bash
cd /Users/mutao/local_project/git_lens
npm test
npm run check
npm run package
```

## 设计取舍

- 只对当前行查询 `git blame`，不会扫描整个文件
- Diff 编辑器只标注 modified/右侧活动编辑器；original 侧不单独查询
- 对 `git:` 历史 Diff 会从 URI 的 `ref` 读取对应提交，并在该 revision 上执行 blame
- Diff 中注释显示在行尾右侧，并配合 gutter 图标，长行/窄面板下可悬停 gutter 查看
- 光标移动做 150ms 防抖，避免频繁启动 git 进程
- 行历史按需执行 `git log -L`，不会常驻后台
- 不注册侧边栏视图，因此不会在活动栏新增按钮
- 不调用 VS Code 认证 API，不需要 GitHub 登录

## License

MIT
