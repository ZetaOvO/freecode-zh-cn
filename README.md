# FreeCode 客户端中文汉化包（外挂注入版）

适用于 Windows 解包版 Electron 结构的 **FreeCode 桌面客户端**（当前适配 `0.1.0-rc.2038`，安装目录默认 `%LOCALAPPDATA%\Programs\freecode`）。

> 不修改任何核心 JS 逻辑：只在 HTML 入口注入运行时汉化脚本 `zh-CN.js`，并备份后翻译 `desktop\main.cjs` 中的菜单标签文字。

## 特性

- **约 1300 条人工翻译词条**：覆盖通用按钮、登录/账号、侧边栏、对话与队列、右键菜单、文件/变更/终端/预览/子代理、设置中心、模型与服务商、权限、插件/技能/MCP、发布/流量/密钥、用量、空状态与常见报错。
- **自动保护关键区域**：跳过 `<code>`、`<pre>`、`<textarea>`、`<input>`、`.xterm` 终端、代码编辑器、可视化弹窗等，避免误翻你的代码、命令或聊天内容。
- **原生菜单汉化**：顶部 `FreeCode / 编辑 / 视图` 菜单及 `检查更新…`、`关闭窗口后继续在后台运行`、`退出`、`撤销 / 复制 / 粘贴…`、`放大 / 缩小 / 切换全屏` 等。
- **动态匹配**：使用 `MutationObserver` 自动翻译后加载的弹窗、菜单，兼容弯引号 `’` / 省略号 `…` 与直引号/三点的写法，并对常见动态文案（文件数、任务数、「预览：xxx」等）做了正则处理。
- **一键备份与还原**：原版 HTML 与 `main.cjs` 均自动备份，可随时恢复英文原版。
- **升级后可重装**：客户端自动更新覆盖文件后，重新运行 `apply-zh.ps1` 即可。

## 使用方法

在 PowerShell 中进入本项目目录：

```powershell
# 安装汉化
powershell -ExecutionPolicy Bypass -File .\apply-zh.ps1

# 恢复英文原版
powershell -ExecutionPolicy Bypass -File .\restore-en.ps1
```

执行完成后**完全退出（包括托盘/后台进程）并重新启动 FreeCode 客户端**即可生效。

可选参数：如果客户端不在默认路径，可指定安装目录：

```powershell
powershell -ExecutionPolicy Bypass -File .\apply-zh.ps1 -InstallDir "D:\Apps\freecode"
```

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `zh-CN.js` | 运行时汉化脚本与词典，注入到 `resources\app\dist\zh-CN.js` 并由各 HTML 入口加载 |
| `apply-zh.ps1` | 备份原版 HTML、复制 `zh-CN.js`、注入 `<script src="./zh-CN.js"></script>`，并调用菜单汉化 |
| `patch-main-menu.cjs` | 备份并汉化 `resources\app\desktop\main.cjs` 中的菜单标签 |
| `restore-en.ps1` | 从备份还原所有 HTML 与 `main.cjs`，并删除 `zh-CN.js` |

## 自定义与补充词条

编辑 `zh-CN.js` 中的 `EXACT` 对象，按 `"英文原文": "中文翻译"` 添加，然后重新运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\apply-zh.ps1
```

重启客户端即可看到新增翻译。

## 注意事项

- 本项目为个人学习/自用汉化脚本，与 FreeCode 官方无关；客户端更新后部分新文案可能尚未收录，欢迎补充。
- `apply-zh.ps1` 需要本机可用的 Node.js（用于执行 `patch-main-menu.cjs`）；若没有 Node，页面级汉化仍会应用，仅原生菜单部分跳过。
- 恢复英文原版时若客户端已自动升级（备份为旧版本文件），请优先重新安装/更新客户端以获取最新原版文件。