"use strict";

// FreeCode patch store: reads and writes client files whether they live in the
// unpacked resources/app tree (older clients) or inside resources/app.asar
// (client 0.1.0-rc.2043+, which also validates the ASAR header hash embedded
// in freecode.exe). Shared by patch-time helpers (HUD and localisation pack).

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const BLOCK_SIZE = 4 * 1024 * 1024;
const BACKUP_NAME = "fc-patch-backup";
const EXE_NAME = "freecode.exe";

const sha256 = buf => crypto.createHash("sha256").update(buf).digest("hex");

function fileIntegrity(buf) {
  const blocks = [];
  for (let off = 0; off < buf.length; off += BLOCK_SIZE) blocks.push(sha256(buf.subarray(off, off + BLOCK_SIZE)));
  return { algorithm: "SHA256", hash: sha256(buf), blockSize: BLOCK_SIZE, blocks };
}

function parseAsar(buf) {
  if (buf.length < 16 || buf.readUInt32LE(0) !== 4) throw new Error("不是有效的 asar 文件");
  const headerSize = buf.readUInt32LE(4);
  const jsonLength = buf.readUInt32LE(12);
  if (jsonLength <= 0 || 16 + jsonLength > buf.length || 8 + headerSize + 8 > buf.length + 8) throw new Error("asar 头长度异常");
  const header = JSON.parse(buf.subarray(16, 16 + jsonLength).toString("utf8"));
  if (!header || typeof header.files !== "object") throw new Error("asar 头缺少 files");
  return { header, base: 8 + headerSize, headerJsonLength: jsonLength };
}

// Re-creates the asar header pickles around the JSON header and appends the data chunks.
function serializeAsar(header, chunks) {
  const json = Buffer.from(JSON.stringify(header), "utf8");
  const aligned = Math.ceil(json.length / 4) * 4;
  const head = Buffer.alloc(16 + aligned);
  head.writeUInt32LE(4, 0);
  head.writeUInt32LE(8 + aligned, 4);
  head.writeUInt32LE(4 + aligned, 8);
  head.writeUInt32LE(json.length, 12);
  json.copy(head, 16);
  return { buffer: Buffer.concat([head, ...chunks]), headerJson: json };
}

const splitRel = rel => String(rel).replace(/\\/g, "/").split("/").filter(Boolean);

function getEntry(header, rel) {
  let node = header;
  for (const part of splitRel(rel)) {
    if (!node || !node.files || !Object.prototype.hasOwnProperty.call(node.files, part)) return null;
    node = node.files[part];
  }
  return node;
}

// The exe embeds [{"file":"resources\\app.asar","alg":"SHA256","value":"<hex>"}].
// Returns { index, hex } for the 64 hex characters of that value.
function findExeIntegrity(exeBuf) {
  const marker = Buffer.from('"file":"resources\\\\app.asar"', "latin1");
  const at = exeBuf.indexOf(marker);
  if (at < 0) return null;
  if (exeBuf.indexOf(marker, at + 1) >= 0) throw new Error("freecode.exe 中有多处 app.asar 完整性记录，无法安全修改");
  const key = Buffer.from('"value":"', "latin1");
  const keyAt = exeBuf.indexOf(key, at + marker.length);
  if (keyAt < 0 || keyAt - at > 160) return null;
  const start = keyAt + key.length;
  const hex = exeBuf.subarray(start, start + 64).toString("latin1");
  if (!/^[0-9a-f]{64}$/.test(hex)) return null;
  return { index: start, hex };
}

function rmrf(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function runStateDir() {
  return path.join(os.tmpdir(), "freecode-patches");
}

class Store {
  constructor(installDir) {
    this.installDir = path.resolve(installDir);
    this.resourcesDir = path.join(this.installDir, "resources");
    this.appDir = path.join(this.resourcesDir, "app");
    this.asarFile = path.join(this.resourcesDir, "app.asar");
    this.exeFile = path.join(this.installDir, EXE_NAME);
    this.backupDir = path.join(this.resourcesDir, BACKUP_NAME);
    this.ops = new Map();

    if (fs.existsSync(this.asarFile)) {
      this.mode = "asar";
      this.orig = fs.readFileSync(this.asarFile);
      const parsed = parseAsar(this.orig);
      this.origHeader = parsed.header;
      this.base = parsed.base;
    } else if (fs.existsSync(path.join(this.appDir, "desktop", "main.cjs"))) {
      this.mode = "dir";
    } else {
      throw new Error("未找到 FreeCode 客户端文件（resources/app.asar 或 resources/app/desktop/main.cjs）：" + this.resourcesDir + "。请用 -InstallDir 指定实际的安装目录。");
    }

    let pkg = {};
    try { pkg = JSON.parse(this.read("package.json") || "{}"); } catch {}
    this.version = String(pkg.version || "unknown");
    this.buildNumber = String(pkg.updateBuild === undefined || pkg.updateBuild === null ? "" : pkg.updateBuild);
  }

  original(rel) {
    if (this.mode === "dir") {
      const file = path.join(this.appDir, ...splitRel(rel));
      return fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, "utf8") : null;
    }
    const entry = getEntry(this.origHeader, rel);
    if (!entry || entry.files || entry.unpacked || entry.link !== undefined || entry.offset === undefined) return null;
    const off = this.base + Number(entry.offset);
    return this.orig.subarray(off, off + entry.size).toString("utf8");
  }

  read(rel) {
    if (this.ops.has(rel)) {
      const value = this.ops.get(rel);
      return value === null ? null : value.toString("utf8");
    }
    return this.original(rel);
  }

  exists(rel) {
    if (this.ops.has(rel)) return this.ops.get(rel) !== null;
    if (this.mode === "dir") return fs.existsSync(path.join(this.appDir, ...splitRel(rel)));
    const entry = getEntry(this.origHeader, rel);
    return !!entry && !entry.files;
  }

  write(rel, content) {
    this.ops.set(rel, Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8"));
  }

  remove(rel) {
    this.ops.set(rel, null);
  }

  // Operations whose result really differs from the files on disk.
  pending() {
    const changes = [];
    for (const [rel, value] of this.ops) {
      const before = this.original(rel);
      if (value === null) {
        if (before !== null || (this.mode === "asar" && getEntry(this.origHeader, rel))) changes.push({ rel, value: null });
      } else if (before === null || before !== value.toString("utf8")) {
        changes.push({ rel, value });
      }
    }
    return changes;
  }

  // ---- backup (pristine copy of the current client version) ----

  backupMeta() {
    try { return JSON.parse(fs.readFileSync(path.join(this.backupDir, "meta.json"), "utf8")); } catch { return null; }
  }

  backupMatches() {
    const meta = this.backupMeta();
    if (!meta || meta.mode !== this.mode || meta.version !== this.version || meta.build !== this.buildNumber) return false;
    if (this.mode === "asar") return fs.existsSync(path.join(this.backupDir, "app.asar"));
    return fs.existsSync(path.join(this.backupDir, "app"));
  }

  clearBackup() {
    rmrf(this.backupDir);
  }

  ensureBackup() {
    if (this.backupMatches()) return false;
    rmrf(this.backupDir);
    fs.mkdirSync(this.backupDir, { recursive: true });
    const meta = { mode: this.mode, version: this.version, build: this.buildNumber, createdAt: new Date().toISOString() };
    if (this.mode === "asar") {
      const exeInfo = fs.existsSync(this.exeFile) ? findExeIntegrity(fs.readFileSync(this.exeFile)) : null;
      if (!exeInfo) throw new Error("freecode.exe 中没有找到内嵌的 app.asar 完整性记录，当前客户端版本可能改变了打包方式，已停止。");
      meta.integrity = exeInfo.hex;
      fs.writeFileSync(path.join(this.backupDir, "app.asar"), this.orig);
    } else if (fs.existsSync(this.appDir)) {
      fs.cpSync(this.appDir, path.join(this.backupDir, "app"), { recursive: true, filter: src => !src.includes(BACKUP_NAME) });
    }
    fs.writeFileSync(path.join(this.backupDir, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
    return true;
  }

  // Restores the pristine backup when it belongs to the installed version. Returns false when no usable backup exists.
  restoreBackup() {
    if (!this.backupMatches()) return false;
    const meta = this.backupMeta();
    if (this.mode === "asar") {
      const backupAsar = fs.readFileSync(path.join(this.backupDir, "app.asar"));
      let fd;
      try { fd = fs.openSync(this.exeFile, "r+"); } catch (error) {
        throw new Error("无法写入 " + this.exeFile + "：FreeCode 客户端可能仍在运行（或没有写入权限）。请先完全退出 FreeCode（包括托盘图标和后台进程）后再运行本脚本。(" + (error.code || error.message) + ")");
      }
      try {
        const exeBuf = fs.readFileSync(this.exeFile);
        const info = findExeIntegrity(exeBuf);
        if (!info) throw new Error("freecode.exe 中没有找到内嵌的 app.asar 完整性记录");
        const originalHex = Buffer.from(meta.integrity, "latin1");
        const currentHex = Buffer.from(info.hex, "latin1");
        const tmp = this.asarFile + ".restore-" + process.pid;
        fs.writeFileSync(tmp, backupAsar);
        const old = Buffer.from(currentHex);
        if (!currentHex.equals(originalHex)) fs.writeSync(fd, originalHex, 0, 64, info.index);
        try {
          fs.renameSync(tmp, this.asarFile);
        } catch (error) {
          if (!currentHex.equals(originalHex)) fs.writeSync(fd, old, 0, 64, info.index);
          try { fs.unlinkSync(tmp); } catch {}
          throw error;
        }
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
    } else {
      const src = path.join(this.backupDir, "app");
      fs.cpSync(src, this.appDir, { recursive: true, force: true });
    }
    rmrf(this.backupDir);
    return true;
  }

  // ---- commit ----

  // options.backup === false skips creating a backup of the files being changed (used when undoing a patch, where the current files are not pristine).
  commit(options) {
    const changes = this.pending();
    if (!changes.length) return { changed: [], mode: this.mode };
    const backup = !options || options.backup !== false;
    if (this.mode === "dir") return this.commitDir(changes, backup);
    return this.commitAsar(changes, backup);
  }

  commitDir(changes, backup) {
    if (backup !== false) this.ensureBackup();
    const backupApp = path.join(this.backupDir, "app");
    for (const { rel, value } of changes) {
      const file = path.join(this.appDir, ...splitRel(rel));
      if (value === null) {
        if (fs.existsSync(file)) fs.unlinkSync(file);
        continue;
      }
      const backupFile = path.join(backupApp, ...splitRel(rel));
      if (backup !== false && fs.existsSync(file) && !fs.existsSync(backupFile)) {
        fs.mkdirSync(path.dirname(backupFile), { recursive: true });
        fs.copyFileSync(file, backupFile);
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, value);
    }
    return { changed: changes.map(c => c.rel), mode: this.mode };
  }

  commitAsar(changes, backup) {
    if (!fs.existsSync(this.exeFile)) throw new Error("未找到 " + this.exeFile + "，无法更新内嵌的完整性校验值，已停止。");
    const exeBuf = fs.readFileSync(this.exeFile);
    const exeInfo = findExeIntegrity(exeBuf);
    if (!exeInfo) throw new Error("freecode.exe 中没有找到内嵌的 app.asar 完整性记录，当前客户端版本可能改变了打包方式，已停止（未修改任何文件）。");

    const built = this.buildAsar();
    const newHex = sha256(built.headerJson);
    const oldHex = exeInfo.hex;

    // The running client keeps freecode.exe locked for writing, so this check fails cleanly before anything is touched.
    let fd;
    try { fd = fs.openSync(this.exeFile, "r+"); } catch (error) {
      throw new Error("无法写入 " + this.exeFile + "：FreeCode 客户端可能仍在运行（或没有写入权限）。请先完全退出 FreeCode（包括托盘图标和后台进程）后再运行本脚本。(" + (error.code || error.message) + ")");
    }
    try {
      if (backup !== false) this.ensureBackup();
      const tmp = this.asarFile + ".tmp-" + process.pid;
      fs.writeFileSync(tmp, built.buffer);
      let wroteExe = false;
      try {
        if (newHex !== oldHex) {
          fs.writeSync(fd, Buffer.from(newHex, "latin1"), 0, 64, exeInfo.index);
          wroteExe = true;
        }
        fs.fsyncSync(fd);
        fs.renameSync(tmp, this.asarFile);
      } catch (error) {
        if (wroteExe) { try { fs.writeSync(fd, Buffer.from(oldHex, "latin1"), 0, 64, exeInfo.index); fs.fsyncSync(fd); } catch {} }
        try { fs.unlinkSync(tmp); } catch {}
        throw new Error("写入客户端文件失败：" + (error.code || error.message) + "。请完全退出 FreeCode 后重试。");
      }
    } finally {
      fs.closeSync(fd);
    }
    return { changed: changes.map(c => c.rel), mode: this.mode, integrity: newHex };
  }

  buildAsar() {
    const header = JSON.parse(JSON.stringify(this.origHeader));
    const newData = new Map();
    for (const [rel, value] of this.ops) {
      const parts = splitRel(rel);
      if (!parts.length) continue;
      if (value === null) {
        let node = header;
        for (let i = 0; i < parts.length - 1 && node; i++) node = node.files ? node.files[parts[i]] : null;
        if (node && node.files) delete node.files[parts[parts.length - 1]];
        continue;
      }
      let node = header;
      for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        if (!node.files[part]) node.files[part] = { files: {} };
        node = node.files[part];
        if (!node.files) throw new Error("路径冲突，无法写入：" + rel);
      }
      node.files[parts[parts.length - 1]] = { pending: true };
      newData.set(rel, value);
    }

    const chunks = [];
    let offset = 0;
    const emit = (node, prefix) => {
      for (const key of Object.keys(node.files)) {
        const entry = node.files[key];
        const rel = prefix ? prefix + "/" + key : key;
        if (entry.files) {
          emit(entry, rel);
          if (Object.keys(entry.files).length === 0 && !entry.unpacked) delete node.files[key];
          continue;
        }
        if (entry.unpacked || entry.link !== undefined) continue;
        let data;
        if (newData.has(rel)) {
          data = newData.get(rel);
        } else {
          const orig = getEntry(this.origHeader, rel);
          if (!orig || orig.offset === undefined) throw new Error("内部错误：找不到原文件 " + rel);
          const start = this.base + Number(orig.offset);
          data = this.orig.subarray(start, start + orig.size);
        }
        node.files[key] = { size: data.length, offset: String(offset), integrity: fileIntegrity(data) };
        chunks.push(data);
        offset += data.length;
      }
    };
    emit(header, "");
    return serializeAsar(header, chunks);
  }
}

function openStore(installDir) {
  return new Store(installDir || path.join(process.env.LOCALAPPDATA || "", "Programs", "freecode"));
}

module.exports = { openStore, Store, fileIntegrity, parseAsar, findExeIntegrity, runStateDir, sha256, BACKUP_NAME, EXE_NAME };
