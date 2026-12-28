#!/usr/bin/env node
"use strict";

// FreeCode 汉化补丁 — 注入 / 还原脚本。
// 兼容两种客户端布局：
//   - resources/app.asar（0.1.0-rc.2043 起的新版客户端；重建归档并同步 freecode.exe 内嵌的完整性校验值）
//   - resources/app（旧版解包目录）
// 归档与备份逻辑在 client-store.cjs，本文件只负责“注入什么、注入到哪里”。
//
// 用法：
//   node patch-zh.cjs [安装目录]
//   node patch-zh.cjs --restore [安装目录]

const fs = require("fs");
const path = require("path");
const { openStore } = require("./client-store.cjs");

const args = process.argv.slice(2);
const restore = args.includes("--restore");
const installDir = args.find(a => !a.startsWith("--")) || path.join(process.env.LOCALAPPDATA || "", "Programs", "freecode");
const zhFile = path.join(__dirname, "zh-CN.js");

const HTML_TARGETS = ["index.html", "local.html", "cloud.html", "profile-menu.html", "rail-overlay.html", "permission-helper.html"];
const TAG = '<script src="./zh-CN.js"></script>';
const BS = String.fromCharCode(92);
const U2026 = BS + "u2026"; // 压缩版 main.cjs 中的“…”写成字面量 \u2026

// 菜单 / 托盘标签翻译对照：[英文原版, 中文, 风格]
// legacy = 旧版未压缩 main.cjs；minified = 0.1.0-rc.2043+ 压缩版 main.cjs
const MENU_PAIRS = [
  // ---------- legacy ----------
  ["label: 'Check for Updates…'", "label: '检查更新…'", "legacy"],
  ["label: 'Keep running when the window closes'", "label: '关闭窗口后继续在后台运行'", "legacy"],
  ["const viewMenu = { label: 'View', submenu: [", "const viewMenu = { label: '视图', submenu: [", "legacy"],
  ["{ role: 'reload' }, { role: 'forceReload' }, { role: 'toggleDevTools' },", "{ role: 'reload', label: '重新加载' }, { role: 'forceReload', label: '强制重新加载' }, { role: 'toggleDevTools', label: '切换开发者工具' },", "legacy"],
  ["label: 'Actual Size'", "label: '实际大小'", "legacy"],
  ["label: 'Zoom In'", "label: '放大'", "legacy"],
  ["label: 'Zoom Out'", "label: '缩小'", "legacy"],
  ["{ role: 'togglefullscreen' },", "{ role: 'togglefullscreen', label: '切换全屏' },", "legacy"],
  ["process.platform === 'win32' ? 'Exit' : 'Quit'", "process.platform === 'win32' ? '退出' : '退出'", "legacy"],
  ["{ label: 'Freecode', submenu: freecodeItems() },", "{ label: 'FreeCode', submenu: freecodeItems() },", "legacy"],
  ["{ ...editMenu, label: 'Edit' },", "{ ...editMenu, label: '编辑' },", "legacy"],
  ["{ label: 'Undo', accelerator: 'CommandOrControl+Z'", "{ label: '撤销', accelerator: 'CommandOrControl+Z'", "legacy"],
  ["{ label: 'Redo', accelerator:", "{ label: '重做', accelerator:", "legacy"],
  ["{ label: 'Cut', accelerator:", "{ label: '剪切', accelerator:", "legacy"],
  ["{ label: 'Copy', accelerator: 'CommandOrControl+C'", "{ label: '复制', accelerator: 'CommandOrControl+C'", "legacy"],
  ["{ label: 'Paste', accelerator: 'CommandOrControl+V'", "{ label: '粘贴', accelerator: 'CommandOrControl+V'", "legacy"],
  ["{ label: 'Delete', click: command(target, contents => contents.delete()) }", "{ label: '删除', click: command(target, contents => contents.delete()) }", "legacy"],
  ["{ label: 'Select All', accelerator:", "{ label: '全选', accelerator:", "legacy"],
  ["{ label: 'Reload', accelerator: 'CommandOrControl+R'", "{ label: '重新加载', accelerator: 'CommandOrControl+R'", "legacy"],
  ["{ label: 'Force Reload', accelerator:", "{ label: '强制重新加载', accelerator:", "legacy"],
  ["{ label: 'Toggle Developer Tools', accelerator:", "{ label: '切换开发者工具', accelerator:", "legacy"],
  ["{ label: 'freecode', submenu: [updateItem, { role: 'quit', label: 'Quit freecode' }] },", "{ label: 'FreeCode', submenu: [updateItem, { role: 'quit', label: '退出 FreeCode' }] },", "legacy"],
  // ---------- minified ----------
  ['label:"Check for Updates' + U2026 + '"', 'label:"检查更新' + U2026 + '"', "minified"],
  ['label:"Keep running when the window closes"', 'label:"关闭窗口后继续在后台运行"', "minified"],
  ['{label:"View",submenu:[{role:"reload"},{role:"forceReload"},{role:"toggleDevTools"},', '{label:"视图",submenu:[{role:"reload",label:"重新加载"},{role:"forceReload",label:"强制重新加载"},{role:"toggleDevTools",label:"切换开发者工具"},', "minified"],
  ['{label:"Actual Size",accelerator:"CommandOrControl+0"', '{label:"实际大小",accelerator:"CommandOrControl+0"', "minified"],
  ['{label:"Zoom In",accelerator:"CommandOrControl+="', '{label:"放大",accelerator:"CommandOrControl+="', "minified"],
  ['{label:"Zoom Out",accelerator:"CommandOrControl+-"', '{label:"缩小",accelerator:"CommandOrControl+-"', "minified"],
  ['{role:"togglefullscreen"}]', '{role:"togglefullscreen",label:"切换全屏"}]', "minified"],
  ['process.platform==="win32"?"Exit":"Quit"', 'process.platform==="win32"?"退出":"退出"', "minified"],
  ['{label:"Freecode",submenu:e()}', '{label:"FreeCode",submenu:e()}', "minified"],
  ['{...Vn,label:"Edit"}', '{...Vn,label:"编辑"}', "minified"],
  ['{label:"Undo",accelerator:"CommandOrControl+Z"', '{label:"撤销",accelerator:"CommandOrControl+Z"', "minified"],
  ['{label:"Redo",accelerator:process.platform==="win32"', '{label:"重做",accelerator:process.platform==="win32"', "minified"],
  ['{label:"Cut",accelerator:"CommandOrControl+X"', '{label:"剪切",accelerator:"CommandOrControl+X"', "minified"],
  ['{label:"Copy",accelerator:"CommandOrControl+C"', '{label:"复制",accelerator:"CommandOrControl+C"', "minified"],
  ['{label:"Paste",accelerator:"CommandOrControl+V"', '{label:"粘贴",accelerator:"CommandOrControl+V"', "minified"],
  ['{label:"Delete",click:', '{label:"删除",click:', "minified"],
  ['{label:"Select All",accelerator:"CommandOrControl+A"', '{label:"全选",accelerator:"CommandOrControl+A"', "minified"],
  ['{label:"Reload",accelerator:"CommandOrControl+R"', '{label:"重新加载",accelerator:"CommandOrControl+R"', "minified"],
  ['{label:"Force Reload",accelerator:"Shift+CommandOrControl+R"', '{label:"强制重新加载",accelerator:"Shift+CommandOrControl+R"', "minified"],
  ['{label:"Toggle Developer Tools",accelerator:"Control+Shift+I"', '{label:"切换开发者工具",accelerator:"Control+Shift+I"', "minified"],
  ['{label:"freecode",submenu:[Mn,{role:"quit",label:"Quit freecode"}]}', '{label:"FreeCode",submenu:[Mn,{role:"quit",label:"退出 FreeCode"}]}', "minified"],
  ['{label:"Open Freecode",click:me}', '{label:"打开 FreeCode",click:me}', "minified"],
  ['{label:"Quit Freecode",click:()=>O.quit()}', '{label:"退出 FreeCode",click:()=>O.quit()}', "minified"]
];

function fail(message) {
  console.error("[freecode-zh-cn] " + message);
  process.exit(1);
}

function eolOf(text) {
  return text.includes(String.fromCharCode(13) + String.fromCharCode(10)) ? String.fromCharCode(13, 10) : String.fromCharCode(10);
}

function countOccurrences(text, needle) {
  let count = 0;
  let idx = text.indexOf(needle);
  while (idx >= 0) {
    count += 1;
    idx = text.indexOf(needle, idx + needle.length);
  }
  return count;
}

// 在最后一个 </body> 之前插入 <script src="./zh-CN.js"></script>（独占一行）。
function injectTag(text, label) {
  if (text.includes('src="./zh-CN.js"')) return { text, changed: false };
  const close = text.lastIndexOf("</body>");
  if (close < 0 || countOccurrences(text, "</body>") !== 1) {
    throw new Error(label + " 中未找到唯一的 </body>，无法注入汉化脚本，已停止（未修改任何文件）。");
  }
  const eol = eolOf(text);
  const lineStart = text.lastIndexOf(String.fromCharCode(10), close) + 1;
  const prefix = text.slice(lineStart, close);
  const block = "    " + TAG + eol;
  const next = prefix.trim() === ""
    ? text.slice(0, lineStart) + block + text.slice(lineStart)
    : text.slice(0, close) + block + text.slice(close);
  return { text: next, changed: true };
}

// 删除独占一行的汉化脚本标签；若标签与其他内容同行则只删标签本身。
function removeTag(text) {
  if (!text.includes(TAG)) return { text, changed: false };
  const lines = text.split(String.fromCharCode(10));
  const kept = [];
  let changed = false;
  for (const line of lines) {
    const bare = line.endsWith(String.fromCharCode(13)) ? line.slice(0, -1) : line;
    if (bare.trim() === TAG) { changed = true; continue; }
    kept.push(line);
  }
  let out = kept.join(String.fromCharCode(10));
  if (out.includes(TAG)) { out = out.split(TAG).join(""); changed = true; }
  return { text: out, changed };
}

// 正向：英文 -> 中文；反向：中文 -> 英文。只统计真正命中的风格。
function applyMenu(text, forward) {
  const stats = {};
  for (const [from, to, style] of MENU_PAIRS) {
    const src = forward ? from : to;
    const dst = forward ? to : from;
    const st = stats[style] || (stats[style] = { applied: 0, already: 0, missing: 0 });
    const dstCount = countOccurrences(text, dst);
    const srcCount = countOccurrences(text, src);
    if (srcCount > 0) {
      text = text.split(src).join(dst);
      st.applied += srcCount;
    } else if (dstCount > 0) {
      st.already += 1;
    } else {
      st.missing += 1;
    }
  }
  return { text, stats };
}

function describeMenu(stats, forward) {
  const parts = [];
  for (const style of Object.keys(stats)) {
    const st = stats[style];
    const name = style === "legacy" ? "旧版" : "压缩版";
    if (!st.applied && !st.already) continue;
    if (forward) parts.push(name + "已汉化 " + st.applied + " 处" + (st.already ? "（另有 " + st.already + " 处原先已汉化）" : ""));
    else parts.push(name + "已还原 " + st.applied + " 处" + (st.already ? "（另有 " + st.already + " 处原本就是英文）" : ""));
  }
  if (!parts.length) return forward ? "未匹配到任何菜单标签（菜单可能保持英文）" : "未发现已汉化的菜单标签";
  return parts.join("；");
}

function cleanupLegacy(store) {
  if (store.mode !== "dir") return;
  for (const rel of ["dist/.zh-backup", "desktop/.zh-backup"]) {
    const dir = path.join(store.appDir, ...rel.split("/"));
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  }
}

function applyZh(store) {
  if (!fs.existsSync(zhFile)) fail("未找到汉化脚本：" + zhFile);
  store.write("dist/zh-CN.js", fs.readFileSync(zhFile, "utf8"));

  let injected = 0;
  let skipped = 0;
  const absent = [];
  for (const name of HTML_TARGETS) {
    const rel = "dist/" + name;
    const text = store.read(rel);
    if (text === null) { absent.push(name); continue; }
    let res;
    try { res = injectTag(text, rel); } catch (error) { fail(error.message); }
    if (res.changed) { store.write(rel, res.text); injected += 1; console.log("[注入] " + rel); }
    else skipped += 1;
  }
  if (absent.length) console.log("[提示] 客户端中不存在以下页面，已跳过：" + absent.join(", "));

  const mainText = store.read("desktop/main.cjs");
  if (mainText === null) fail("客户端中未找到 desktop/main.cjs，可能 FreeCode 版本结构已变化，已停止（未修改任何文件）。");
  const menu = applyMenu(mainText, true);
  if (menu.text !== mainText) store.write("desktop/main.cjs", menu.text);
  console.log("[菜单] " + describeMenu(menu.stats, true));

  let result;
  try { result = store.commit(); } catch (error) { fail(error.message); }
  cleanupLegacy(store);

  if (!result.changed.length) {
    console.log("[完成] 已是最新，无需改动客户端文件。");
    return;
  }
  console.log("[完成] 写入了 " + result.changed.length + " 个文件（HTML 新注入 " + injected + " 个，已是最新 " + skipped + " 个）" +
    (store.mode === "asar" ? "；app.asar 已重建，freecode.exe 内的完整性校验值已同步" : ""));
  console.log("        请完全退出并重新启动 FreeCode 客户端。");
  console.log("        如需恢复英文原版，请运行 restore-en.ps1。");
}

function restoreZh(store) {
  let restored = false;
  try { restored = store.restoreBackup(); } catch (error) { fail(error.message); }
  if (restored) {
    console.log("[还原] 已按备份整体还原客户端文件" + (store.mode === "asar" ? "（app.asar 与 freecode.exe 完整性校验值）" : ""));
    if (store.mode === "dir") {
      const zh = path.join(store.appDir, "dist", "zh-CN.js");
      if (fs.existsSync(zh)) { fs.unlinkSync(zh); console.log("[删除] dist/zh-CN.js"); }
    }
    cleanupLegacy(store);
    console.log("        已恢复为原版英文界面，请重启 FreeCode 客户端生效。");
    console.log("        提示：如果之前还安装了 freecode-usage-hud，请重新运行它的 apply-hud.ps1。");
    return;
  }

  console.log("[提示] 未找到与当前客户端版本匹配的备份，将逐项反向还原。");
  store.clearBackup(); // 旧版本留下的备份不可用于当前客户端，清掉以免以后被误当成原始文件
  for (const name of HTML_TARGETS) {
    const rel = "dist/" + name;
    const text = store.read(rel);
    if (text === null) continue;
    const res = removeTag(text);
    if (res.changed) { store.write(rel, res.text); console.log("[还原] " + rel); }
  }
  if (store.exists("dist/zh-CN.js")) { store.remove("dist/zh-CN.js"); console.log("[删除] dist/zh-CN.js"); }

  const mainText = store.read("desktop/main.cjs");
  if (mainText !== null) {
    const menu = applyMenu(mainText, false);
    if (menu.text !== mainText) { store.write("desktop/main.cjs", menu.text); console.log("[还原] desktop/main.cjs 菜单标签：" + describeMenu(menu.stats, false)); }
    else console.log("[还原] desktop/main.cjs：" + describeMenu(menu.stats, false));
  }

  let result;
  try { result = store.commit({ backup: false }); } catch (error) { fail(error.message); }
  cleanupLegacy(store);
  if (!result.changed.length) console.log("[还原] 未发现汉化注入，无需处理。");
  else console.log("[还原] 完成：清理 " + result.changed.length + " 个文件" + (store.mode === "asar" ? "（app.asar 已重建，freecode.exe 内的完整性校验值已同步）" : "") + "。请重启 FreeCode 客户端生效。");
}

function main() {
  let store;
  try { store = openStore(installDir); } catch (error) { fail(error.message); }
  const layout = store.mode === "asar" ? "resources/app.asar" : "resources/app";
  console.log("[freecode-zh-cn] 客户端 " + store.version + "（build " + store.buildNumber + "），布局：" + layout);
  if (restore) restoreZh(store);
  else applyZh(store);
}

if (require.main === module) main();
module.exports = { MENU_PAIRS, applyMenu, injectTag, removeTag };
