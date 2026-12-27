const fs = require("fs");
const path = require("path");

const installDir = process.argv[2] || path.join(process.env.LOCALAPPDATA || "", "Programs", "freecode");
const desktopDir = path.join(installDir, "resources", "app", "desktop");
const mainFile = path.join(desktopDir, "main.cjs");
const backupDir = path.join(desktopDir, ".zh-backup");
const backupFile = path.join(backupDir, "main.cjs");

if (!fs.existsSync(mainFile)) {
  console.error("未找到 main.cjs: " + mainFile);
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });
if (!fs.existsSync(backupFile)) {
  fs.copyFileSync(mainFile, backupFile);
}

let s = fs.readFileSync(mainFile, "utf8");
const before = s;

const replacements = [
  ["label: 'Check for Updates…'", "label: '检查更新…'"],
  ["label: 'Keep running when the window closes'", "label: '关闭窗口后继续在后台运行'"],
  ["const viewMenu = { label: 'View', submenu: [", "const viewMenu = { label: '视图', submenu: ["],
  ["{ role: 'reload' }, { role: 'forceReload' }, { role: 'toggleDevTools' },", "{ role: 'reload', label: '重新加载' }, { role: 'forceReload', label: '强制重新加载' }, { role: 'toggleDevTools', label: '切换开发者工具' },"],
  ["label: 'Actual Size'", "label: '实际大小'"],
  ["label: 'Zoom In'", "label: '放大'"],
  ["label: 'Zoom Out'", "label: '缩小'"],
  ["{ role: 'togglefullscreen' },", "{ role: 'togglefullscreen', label: '切换全屏' },"],
  ["process.platform === 'win32' ? 'Exit' : 'Quit'", "process.platform === 'win32' ? '退出' : '退出'"],
  ["{ label: 'Freecode', submenu: freecodeItems() },", "{ label: 'FreeCode', submenu: freecodeItems() },"],
  ["{ ...editMenu, label: 'Edit' },", "{ ...editMenu, label: '编辑' },"],
  ["{ label: 'Undo', accelerator: 'CommandOrControl+Z'", "{ label: '撤销', accelerator: 'CommandOrControl+Z'"],
  ["{ label: 'Redo', accelerator:", "{ label: '重做', accelerator:"],
  ["{ label: 'Cut', accelerator:", "{ label: '剪切', accelerator:"],
  ["{ label: 'Copy', accelerator: 'CommandOrControl+C'", "{ label: '复制', accelerator: 'CommandOrControl+C'"],
  ["{ label: 'Paste', accelerator: 'CommandOrControl+V'", "{ label: '粘贴', accelerator: 'CommandOrControl+V'"],
  ["{ label: 'Delete', click: command(target, contents => contents.delete()) }", "{ label: '删除', click: command(target, contents => contents.delete()) }"],
  ["{ label: 'Select All', accelerator:", "{ label: '全选', accelerator:"],
  ["{ label: 'Reload', accelerator: 'CommandOrControl+R'", "{ label: '重新加载', accelerator: 'CommandOrControl+R'"],
  ["{ label: 'Force Reload', accelerator:", "{ label: '强制重新加载', accelerator:"],
  ["{ label: 'Toggle Developer Tools', accelerator:", "{ label: '切换开发者工具', accelerator:"],
  ["{ label: 'freecode', submenu: [updateItem, { role: 'quit', label: 'Quit freecode' }] },", "{ label: 'FreeCode', submenu: [updateItem, { role: 'quit', label: '退出 FreeCode' }] },"]
];

let applied = 0;
for (const [from, to] of replacements) {
  if (s.includes(to)) continue;
  if (s.includes(from)) {
    s = s.split(from).join(to);
    applied++;
  }
}

if (s !== before) {
  fs.writeFileSync(mainFile, s, "utf8");
}
console.log("main.cjs menu patched, replacements=" + applied + ", changed=" + (s !== before));