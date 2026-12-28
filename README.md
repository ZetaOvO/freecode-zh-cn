# FreeCode 客户端中文汉化包（外挂注入版）

适用于 Windows 版 **FreeCode 桌面客户端**（当前适配 `0.1.0-rc.2043` 的 `resources\app.asar` 打包结构，以及更早的 `resources\app` 解包结构；安装目录默认 `%LOCALAPPDATA%\Programs\freecode`）。

> 不修改任何核心 JS 逻辑：只在 HTML 入口注入运行时汉化脚本 `zh-CN.js`，并翻译 `desktop\main.cjs` 中的菜单 / 托盘标签文字。新版客户端把页面与主进程脚本打包在 `resources\app.asar` 中，且 `freecode.exe` 内嵌了该归档头部 JSON 的 SHA-256 完整性校验值；补丁在重建归档时会同步把 `freecode.exe` 中的校验值替换为新文件头的哈希。首次修改前会把原始文件备份到 `resources\fc-patch-backup\`。

## 特性

- **约 1300 条人工翻译词条**：覆盖通用按钮、登录/账号、侧边栏、对话与队列、右键菜单、文件/变更/终端/预览/子代理、设置中心、模型与服务商、权限、插件/技能/MCP、发布/流量/密钥、用量、空状态与常见报错。
- **自动保护关键区域**：跳过 `<code>`、`<pre>`、`<textarea>`、`<input>`、`.xterm` 终端、代码编辑器、可视化弹窗等，避免误翻你的代码、命令或聊天内容。
- **原生菜单汉化**：应用菜单与托盘 / 右键弹出菜单中的 `检查更新…`、`关闭窗口后继续在后台运行`、`退出`、`撤销 / 重做 / 剪切 / 复制 / 粘贴 / 删除 / 全选`、`重新加载 / 强制重新加载 / 切换开发者工具`、`放大 / 缩小 / 实际大小 / 切换全屏`、`打开 FreeCode / 退出 FreeCode` 等标签。
- **动态匹配**：使用 `MutationObserver` 自动翻译后加载的弹窗、菜单，兼容弯引号 `’` / 省略号 `…` 与直引号/三点的写法，并对常见动态文案（文件数、任务数、「预览：xxx」等）做了正则处理。
- **一键备份与还原**：首次修改前自动备份原始客户端文件（新版备份 `app.asar` 与 `meta.json`，旧版备份 `resources\app\` 目录），可随时恢复英文原版。
- **升级后可重装**：客户端自动更新会整体替换 `app.asar` 与 `freecode.exe`，重新运行 `apply-zh.ps1` 即可再次汉化。

## 使用方法

在 PowerShell 中进入本项目目录：

```powershell
# 安装汉化
powershell -ExecutionPolicy Bypass -File .\apply-zh.ps1

# 恢复英文原版
powershell -ExecutionPolicy Bypass -File .\restore-en.ps1
```

**运行前请完全退出 FreeCode（包括托盘图标和后台进程）**：新版客户端运行时会锁定 `freecode.exe`，脚本会提示“无法写入 freecode.exe …”并干净退出，不会改动任何文件。执行完成后重新启动 FreeCode 客户端即可生效。脚本可重复运行，已汉化时不会改动客户端文件。

可选参数：如果客户端不在默认路径，可指定安装目录：

```powershell
powershell -ExecutionPolicy Bypass -File .\apply-zh.ps1 -InstallDir "D:\Apps\freecode"
powershell -ExecutionPolicy Bypass -File .\restore-en.ps1 -InstallDir "D:\Apps\freecode"
```

## 与 FreeCode Usage HUD 一起使用

- 推荐顺序：**先运行本仓库的 `apply-zh.ps1`，再运行 `freecode-usage-hud` 的 `apply-hud.ps1`**。两者都要求先完全退出客户端，并共用 `resources\fc-patch-backup\` 中的原始备份。
- `apply-zh.ps1` 可重复运行，不会移除 HUD 注入块与 `dist\hud\` 下的 HUD 脚本。
- `restore-en.ps1` 会按备份把客户端整体还原为原始版本，HUD 注入也会一并移除；还原英文后如仍需要 HUD，重新运行一次 `apply-hud.ps1` 即可。如果备份与当前客户端版本 / build 不匹配（例如备份生成后客户端又更新过），则退化为逐项反向还原：移除 HTML 中的脚本标签与 `zh-CN.js`、还原菜单标签，并同样重建归档、同步校验值。

## 文件说明

| 文件 | 说明 |
| --- | --- |
| `zh-CN.js` | 运行时汉化脚本与词典，注入到 `dist\zh-CN.js` 并由各 HTML 入口加载 |
| `apply-zh.ps1` | 调用 `patch-zh.cjs`：写入 `zh-CN.js`、在 6 个 HTML 入口注入 `<script src="./zh-CN.js"></script>` 并汉化菜单 / 托盘标签 |
| `restore-en.ps1` | 调用 `patch-zh.cjs --restore`：优先从备份整体还原，否则逐项反向还原 |
| `patch-zh.cjs` | 汉化注入 / 还原主脚本：支持 `--restore` 与安装目录参数；同时识别压缩版（`0.1.0-rc.2043+`）与旧版可读版 `main.cjs` 的菜单写法 |
| `client-store.cjs` | 客户端读写层：识别 `resources\app.asar` / `resources\app` 两种布局，重建归档、同步 `freecode.exe` 完整性校验值、维护原始备份 |

## 自定义与补充词条

编辑 `zh-CN.js` 中的 `EXACT` 对象，按 `"英文原文": "中文翻译"` 添加，然后重新运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\apply-zh.ps1
```

重启客户端即可看到新增翻译。

## 注意事项

- 本项目为个人学习/自用汉化脚本，与 FreeCode 官方无关；客户端更新后部分新文案可能尚未收录，欢迎补充。
- `apply-zh.ps1` 与 `restore-en.ps1` 需要本机可用的 Node.js（补丁逻辑在 `patch-zh.cjs` 中）；找不到 `node` 时脚本会直接报错停止。
- 新版客户端把 `desktop/main.cjs` 压缩成了一行，窗口左上角 `FreeCode / 编辑 / 视图` 三个标题栏按钮的文字由客户端页面自身绘制（被拆成带下划线的字母片段），不在 `main.cjs` 的菜单模板内，`zh-CN.js` 无法稳定翻译这几个按钮本身；点击后弹出的菜单、托盘菜单与右键菜单均已汉化。
- 客户端自动更新后，旧备份会因版本号 / build 不匹配而失效：下次运行 `apply-zh.ps1` 时会自动丢弃旧备份并重新备份当前版本；如需恢复英文，在没有匹配备份时会走逐项反向还原。
