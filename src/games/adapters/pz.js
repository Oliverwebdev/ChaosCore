// Project Zomboid: Verbindung zur ChaosCore-Mod über Dateien im Lua-Ordner des Spiels
// (Benutzerordner\Zomboid\Lua). Gegenstück: games/pz/mod/ChaosCore/42/media/lua/server/ChaosCore/CCBridge.lua.
//
//   wir schreiben  chaoscore_cmd.json    {"v":1,"session","list":[{seq,t,cmd,args,user}]}  (die letzten 20)
//                  chaoscore_items.json  Gegenstände des Katalogs (die Mod meldet fehlende)
//   wir lesen      chaoscore_res.json    Quittungen {session,seq,ok,err,msg,info}
//                  chaoscore_status.json Herzschlag (jede Sekunde)
//
// Jede ChaosCore-Sitzung hat eine eigene Kennung; die Mod führt jede seq höchstens einmal aus und nichts,
// was älter als 60 s ist. Bleibt die Quittung aus (Spiel zu, Mod aus), gilt der Effekt als nicht ausgeführt.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const KEEP = 20;
const SLEEP = new Int32Array(new SharedArrayBuffer(4));
const STALE_SEC = 4; // Herzschlag älter -> nicht verbunden
export const MOD_ID = 'ChaosCore';

export function pzDirs(cfg) {
  const own = cfg?.pz?.pzDir || process.env.UCC_PZ_DIR || '';
  const base = own ? path.resolve(own) : path.join(os.homedir(), 'Zomboid');
  return { base, lua: path.join(base, 'Lua'), mods: path.join(base, 'mods') };
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// Schreiben über eine Zwischendatei + Umbenennen: die Mod liest nie eine halbe Datei. Unter Windows kann
// das Umbenennen kurz scheitern, solange das Spiel die Datei gerade liest - dann kurz erneut versuchen.
function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) {
      if (i >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { try { fs.rmSync(tmp, { force: true }); } catch { /* egal */ } throw e; }
      Atomics.wait(SLEEP, 0, 0, 15); // 15 ms warten, ohne die CPU zu belasten
    }
  }
}

// Texte für die Mod: keine Steuerzeichen, begrenzt (Zuschauernamen landen auf Gegenständen).
export function cleanText(v, max = 25) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

export class PzLink extends EventEmitter {
  constructor({ cfg, logger = console, pollMs = 250 }) {
    super();
    Object.assign(this, { cfg, logger, pollMs });
    this.session = crypto.randomBytes(6).toString('hex');
    this.seq = 0;
    this.list = [];
    this.pending = new Map();
    this.last = null;
    this.timer = null;
  }

  get dirs() { return pzDirs(this.cfg); }
  file(name) { return path.join(this.dirs.lua, name); }

  start() {
    if (this.timer) return;
    try { fs.mkdirSync(this.dirs.lua, { recursive: true }); } catch { /* Spiel nie gestartet: kommt später */ }
    this.flush(); // eigene, leere Liste: alte Kommandos einer früheren Sitzung sind damit weg
    this.timer = setInterval(() => this.tick(), this.pollMs);
    this.timer.unref?.();
  }

  close() {
    clearInterval(this.timer); this.timer = null;
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.resolve({ ok: false, err: 'closed' }); }
    this.pending.clear();
  }

  flush() {
    try { writeAtomic(this.file('chaoscore_cmd.json'), JSON.stringify({ v: 1, session: this.session, list: this.list })); return true; }
    catch (e) { this.logger.warn?.(`Project Zomboid: Befehl nicht geschrieben (${e.message})`); return false; }
  }

  tick() {
    const st = readJson(this.file('chaoscore_status.json'));
    if (st) {
      const fresh = !this.last || st.t !== this.last.t;
      this.last = st;
      if (fresh) this.emit('beat', st); // Statistik (Zähler der Mod)
    }
    if (!this.pending.size) return;
    const res = readJson(this.file('chaoscore_res.json'));
    for (const r of res?.results || []) {
      if (r.session !== this.session) continue;
      const p = this.pending.get(r.seq);
      if (!p) continue;
      clearTimeout(p.timer);
      this.pending.delete(r.seq);
      p.resolve({ ok: !!r.ok, err: r.err || null, msg: r.msg || '', info: r.info || null });
    }
  }

  // Zustand für Engine, Dashboard und Diagnose
  status() {
    const s = this.last;
    const connected = !!(s && Date.now() / 1000 - Number(s.t || 0) < STALE_SEC);
    return {
      connected, mod: s?.mod || null, inGame: connected && !!s.inGame, alive: connected && !!s.alive, paused: connected && !!s.paused,
      hp: connected ? s.hp : null, zombiesNear: connected ? s.zombiesNear : null, hours: connected && s.alive ? s.hours ?? null : null, kills: connected && s.alive ? s.kills ?? null : null, missing: s?.missing || [], active: connected ? s.active || [] : [],
    };
  }

  // Einen Baustein ausführen. Ergebnis: { ok, err, msg, info }. err: mercy | budget | item | busy | stale | timeout | no_player | ...
  run(cmd, args = {}, user = '', { timeoutMs = 8000 } = {}) {
    const seq = ++this.seq;
    this.list.push({ seq, t: Date.now() / 1000, cmd: String(cmd), args, user: cleanText(user) });
    if (this.list.length > KEEP) this.list = this.list.slice(-KEEP);
    return new Promise((resolve) => {
      const timer = setTimeout(() => { this.pending.delete(seq); resolve({ ok: false, err: 'timeout', msg: 'Das Spiel hat nicht geantwortet' }); }, timeoutMs);
      timer.unref?.();
      this.pending.set(seq, { resolve, timer });
      if (!this.flush()) { clearTimeout(timer); this.pending.delete(seq); resolve({ ok: false, err: 'write', msg: 'Befehl konnte nicht geschrieben werden' }); }
    });
  }

  // Gegenstände des Katalogs an die Mod melden (sie prüft beim Spielstart, welche es gibt)
  writeItems(items) {
    try { writeAtomic(this.file('chaoscore_items.json'), JSON.stringify({ v: 1, items })); } catch { /* Spiel nie gestartet */ }
  }
}

// ---------- Mod installieren (nur lokal, kein Workshop) ----------
export function bundledModDir(root) { return path.join(root, 'games', 'pz', 'mod', MOD_ID); }

export function modVersion(dir) {
  try { return /^modversion=(.+)$/m.exec(fs.readFileSync(path.join(dir, '42', 'mod.info'), 'utf8'))?.[1].trim() || null; } catch { return null; }
}

export function modState(cfg, root) {
  const target = path.join(pzDirs(cfg).mods, MOD_ID);
  const have = modVersion(target);
  const ship = modVersion(bundledModDir(root));
  return { installed: !!have, version: have, bundled: ship, outdated: !!have && have !== ship, path: target, zomboidFound: fs.existsSync(pzDirs(cfg).base) };
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

// Kopiert die mitgelieferte Mod nach Zomboid\mods\ChaosCore. Ersetzt nur diesen einen Ordner.
export function installMod(cfg, root) {
  const { base, mods } = pzDirs(cfg);
  if (!fs.existsSync(base)) throw new Error(`Project-Zomboid-Ordner nicht gefunden (${base}). Starte das Spiel einmal oder trage den Ordner ein.`);
  const target = path.join(mods, MOD_ID);
  const tmp = `${target}.new`;
  fs.rmSync(tmp, { recursive: true, force: true });
  copyDir(bundledModDir(root), tmp);
  fs.rmSync(target, { recursive: true, force: true });
  fs.renameSync(tmp, target);
  return modState(cfg, root);
}
