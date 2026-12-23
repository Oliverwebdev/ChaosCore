// Project Zomboid: Verbindung zur ChaosCore-Mod über Dateien im Lua-Ordner des Spiels
// (Benutzerordner\Zomboid\Lua). Gegenstück: games/pz/mod/ChaosCore/42/media/lua/server/ChaosCore/CCBridge.lua.
//
//   wir schreiben  chaoscore_cmd.json    {"v":1,"session","opts":{hud},"list":[{seq,t,cmd,args,user}]}  (die letzten 20)
//                  chaoscore_items.json  Gegenstände des Katalogs (die Mod meldet fehlende)
//   wir lesen      chaoscore_res.json    Quittungen {session,seq,ok,err,msg,info}
//                  chaoscore_status.json Herzschlag (jede Sekunde)
//
// Jede ChaosCore-Sitzung hat eine eigene Kennung; die Mod führt jede seq höchstens einmal aus und nichts,
// was älter als 60 s ist. Bleibt die Quittung aus (Spiel zu, Mod aus), gilt der Effekt als nicht ausgeführt.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compatState } from '../pz-compat.js';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

const KEEP = 20;
const ACK_MAX_MS = 60000;   // so lange auf die Quittung warten, solange das Spiel lebt (Herzschlag frisch)
const ACK_DEAD_MS = 10000;  // fehlt der Herzschlag so lange, gilt der Befehl als nicht ausgeführt
const LATE_KEEP_MS = 300000; // verspätete Quittungen noch 5 min zuordnen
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
  // pendingFile: offene Befehle auf der Festplatte - nach einem Absturz von ChaosCore lässt sich so klären,
  // ob ein Effekt noch im Spiel lief (Einlösung erledigen) oder nicht (erstatten).
  constructor({ cfg, logger = console, pollMs = 250, idleMs = 1000, pendingFile = null }) {
    super();
    Object.assign(this, { cfg, logger, pollMs, idleMs, pendingFile });
    this.session = crypto.randomBytes(6).toString('hex');
    this.seq = 0;
    this.list = [];
    this.pending = new Map();
    this.late = new Map();
    this.last = null;
    this.lastBeatAt = 0;
    this.timer = null;
    this.opts = { hud: false }; // Wünsche an die Mod: hud = Spielwerte (CCHud) im Herzschlag mitschicken
    this.hud = null;       // letzter Spielwerte-Block (nur bei opts.hud und lebender Figur)
    this.hudEvN = null;    // letzte gesehene Ereignis-Nummer der Mod (je Mod-Start "boot")
    this.storyN = null;    // dasselbe für "Gegenstände mit Geschichte" (unabhängig vom hud-Wunsch)
    this.recovered = {}; // redemptionId -> true (lief im Spiel) | false (abgelehnt) aus der letzten Sitzung
    this.loadPrevious();
  }

  // Offene Befehle der letzten ChaosCore-Sitzung gegen die Quittungsdatei abgleichen
  loadPrevious() {
    if (!this.pendingFile) return;
    const prev = readJson(this.pendingFile);
    if (!prev?.session || !Array.isArray(prev.list) || !prev.list.length) return;
    const res = readJson(this.file('chaoscore_res.json'));
    for (const p of prev.list) {
      const r = (res?.results || []).find((x) => x.session === prev.session && x.seq === p.seq);
      // Nur der Hauptteil sagt, ob die Einlösung lief (Nachwirkung, Aufräumen, weitere Schritte nicht)
      if (r && p.meta?.redemptionId && (p.meta.part || 'main') === 'main' && !p.meta.step) this.recovered[p.meta.redemptionId] = !!r.ok;
      if (r) this.logger.info?.(`Project Zomboid: "${p.meta?.title || p.cmd}" für ${p.meta?.user || '?'} aus der letzten Sitzung ${r.ok ? 'lief im Spiel' : `wurde abgelehnt (${r.err})`}.`);
    }
    this.savePending();
  }

  savePending() {
    if (!this.pendingFile) return;
    const list = [...this.pending.entries()].map(([seq, p]) => ({ seq, cmd: p.cmd, meta: p.meta }));
    try { fs.mkdirSync(path.dirname(this.pendingFile), { recursive: true }); fs.writeFileSync(this.pendingFile, JSON.stringify({ session: this.session, list })); } catch { /* egal */ }
  }

  get dirs() { return pzDirs(this.cfg); }
  file(name) { return path.join(this.dirs.lua, name); }

  start() {
    if (this.timer) return;
    try { fs.mkdirSync(this.dirs.lua, { recursive: true }); } catch { /* Spiel nie gestartet: kommt später */ }
    this.flush(); // eigene, leere Liste: alte Kommandos einer früheren Sitzung sind damit weg
    this.schedule();
  }

  // Sparsam: im Leerlauf 1x pro Sekunde auf den Herzschlag schauen, mit wartendem Befehl 4x
  schedule() {
    if (this.closed) return;
    const ms = this.pending.size ? this.pollMs : this.idleMs;
    this.timer = setTimeout(() => { this.timer = null; try { this.tick(); } finally { this.schedule(); } }, ms);
    this.timer.unref?.();
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer); this.timer = null;
    for (const [, p] of this.pending) p.resolve({ ok: false, err: 'closed' });
    this.pending.clear();
  }

  flush() {
    try { writeAtomic(this.file('chaoscore_cmd.json'), JSON.stringify({ v: 1, session: this.session, opts: this.opts, list: this.list })); return true; }
    catch (e) { this.logger.warn?.(`Project Zomboid: Befehl nicht geschrieben (${e.message})`); return false; }
  }

  tick() {
    const st = readJson(this.file('chaoscore_status.json'));
    const now = Date.now();
    if (st) {
      const fresh = !this.last || st.t !== this.last.t;
      this.last = st;
      if (fresh) { this.lastBeatAt = now; this.emit('beat', st); this.takeHud(st); this.takeStories(st); } // Statistik (Zähler der Mod)
    }
    if (!this.pending.size && !this.late.size) return;
    const res = readJson(this.file('chaoscore_res.json'));
    let changed = false;
    for (const r of res?.results || []) {
      if (r.session !== this.session) continue;
      const out = { ok: !!r.ok, err: r.err || null, msg: r.msg || '', info: r.info || null };
      const p = this.pending.get(r.seq);
      if (p) { this.pending.delete(r.seq); changed = true; p.resolve(out); continue; }
      const l = this.late.get(r.seq);
      if (l) { this.late.delete(r.seq); this.emit('late', { ...l, ...out }); } // kam doch noch an: nachträglich melden
    }
    // Zeitüberschreitung: nur, wenn das Spiel nicht mehr antwortet (Herzschlag fehlt) oder nach 60 s
    for (const [seq, p] of this.pending) {
      const age = now - p.at;
      const dead = now - Math.max(this.lastBeatAt, p.at) > ACK_DEAD_MS;
      if (age > p.timeoutMs || dead) {
        this.pending.delete(seq); changed = true;
        this.late.set(seq, { seq, cmd: p.cmd, meta: p.meta, at: p.at });
        p.resolve({ ok: false, err: 'timeout', msg: dead ? 'Das Spiel antwortet nicht' : 'Das Spiel hat nicht rechtzeitig bestätigt' });
      }
    }
    for (const [seq, l] of this.late) if (now - l.at > LATE_KEEP_MS) this.late.delete(seq);
    if (changed) this.savePending();
  }

  // Spielwerte an- oder abbestellen (die Mod liest den Wunsch mit der Befehlsdatei)
  // ms = Meilensteine für Gegenstände mit Geschichte (Kills, ab denen die Mod meldet)
  setOpts(o = {}) {
    const hud = !!o.hud;
    const ms = Array.isArray(o.ms) ? o.ms.filter((n) => Number.isInteger(n) && n > 0).slice(0, 12) : this.opts.ms;
    if (hud === this.opts.hud && JSON.stringify(ms) === JSON.stringify(this.opts.ms)) return;
    this.opts = { ...this.opts, hud, ...(ms ? { ms } : {}) };
    if (!hud) this.hud = null;
    this.flush();
  }

  // Spielwerte aus dem Herzschlag übernehmen; neue Ereignisse einzeln melden (nichts doppelt, nichts verpasst)
  takeHud(st) {
    const h = st && st.alive && st.hud && typeof st.hud === 'object' ? st.hud : null;
    if (!h) { if (this.hud) { this.hud = null; this.emit('hud', null); } return; }
    const evs = Array.isArray(h.ev) ? h.ev : [];
    const key = `${h.boot || st.boot}`;
    if (!this.hudEvN || this.hudEvN.boot !== key) this.hudEvN = { boot: key, n: Number(h.evN) || 0 }; // nach (Neu-)Start: alte Ereignisse nicht nachholen
    else {
      for (const e of evs) if (Number(e.id) > this.hudEvN.n) this.emit('hudEvent', e);
      this.hudEvN.n = Math.max(this.hudEvN.n, Number(h.evN) || 0);
    }
    const { ev, evN, boot, ...rest } = h;
    this.hud = { ...rest, hp: st.hp, zombiesNear: st.zombiesNear, hours: st.hours, kills: st.kills, track: st.track, at: Date.now() }; // Leben und Zombies im selben Takt wie der Rest
    this.emit('hud', this.hud);
  }

  // Gegenstände mit Geschichte: neue Meldungen der Mod einzeln weitergeben (nach Mod-Neustart nichts nachholen)
  takeStories(st) {
    const s = st && st.stories && typeof st.stories === 'object' ? st.stories : null;
    if (!s) return;
    const key = `${st.boot}`, n = Number(s.n) || 0;
    if (!this.storyN || this.storyN.boot !== key) { this.storyN = { boot: key, n }; return; }
    for (const e of Array.isArray(s.list) ? s.list : []) if (Number(e?.id) > this.storyN.n) this.emit('story', e);
    this.storyN.n = Math.max(this.storyN.n, n);
  }

  // Zustand für Engine, Dashboard und Diagnose
  status() {
    const s = this.last;
    const connected = !!(s && Date.now() / 1000 - Number(s.t || 0) < STALE_SEC);
    return {
      connected, mod: s?.mod || null, inGame: connected && !!s.inGame, alive: connected && !!s.alive, paused: connected && !!s.paused,
      hp: connected ? s.hp : null, zombiesNear: connected ? s.zombiesNear : null, hpOk: connected && s.hpOk !== false, nearOk: connected && s.nearOk !== false, hour: connected ? s.hour ?? null : null, outside: connected ? s.outside ?? null : null,
      blocks: Array.isArray(s?.blocks) ? s.blocks : null, hours: connected && s.alive ? s.hours ?? null : null, kills: connected && s.alive ? s.kills ?? null : null, missing: s?.missing || [], active: connected ? s.active || [] : [],
      save: connected && typeof s.save === 'string' ? s.save.slice(0, 120) : null, protect: connected && s.protect === true,
      gameVersion: typeof s?.gameVersion === 'string' ? s.gameVersion.slice(0, 20) : null, compat: compatState(s?.gameVersion),
    };
  }

  // Einen Baustein ausführen. Ergebnis: { ok, err, msg, info }. err: mercy | budget | item | busy | stale | timeout | no_player | ...
  // meta: { redemptionId, user, title } - für die Klärung nach einem Absturz
  run(cmd, args = {}, user = '', { timeoutMs = ACK_MAX_MS, meta = null } = {}) {
    const seq = ++this.seq;
    this.list.push({ seq, t: Date.now() / 1000, cmd: String(cmd), args, user: cleanText(user) });
    if (this.list.length > KEEP) this.list = this.list.slice(-KEEP);
    return new Promise((resolve) => {
      this.pending.set(seq, { resolve, at: Date.now(), timeoutMs, cmd: String(cmd), meta });
      if (!this.flush()) { this.pending.delete(seq); resolve({ ok: false, err: 'write', msg: 'Befehl konnte nicht geschrieben werden' }); return; }
      this.savePending();
      if (this.timer && this.pollMs < this.idleMs) { clearTimeout(this.timer); this.schedule(); } // sofort schneller schauen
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
// Ablauf mit Rückweg: neue Fassung neben das Ziel kopieren, alte Fassung zur Seite umbenennen, neue einsetzen,
// erst dann die alte löschen. Scheitert ein Schritt (Windows sperrt Dateien, solange Zomboid läuft), bleibt die
// alte Mod unverändert an ihrem Platz.
const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES']);
export function installMod(cfg, root, { fsx = fs } = {}) {
  const { base, mods } = pzDirs(cfg);
  if (!fsx.existsSync(base)) throw new Error(`Project-Zomboid-Ordner nicht gefunden (${base}). Starte das Spiel einmal oder trage den Ordner ein.`);
  const target = path.join(mods, MOD_ID);
  const tmp = `${target}.new`, old = `${target}.old`;
  const hint = (e) => (LOCKED.has(e.code) ? ' Project Zomboid bitte vorher schließen – Windows sperrt die Mod-Dateien, solange das Spiel läuft.' : '');
  fsx.rmSync(tmp, { recursive: true, force: true });
  fsx.rmSync(old, { recursive: true, force: true });
  try { copyDir(bundledModDir(root), tmp); } catch (e) {
    fsx.rmSync(tmp, { recursive: true, force: true });
    throw new Error(`Mod konnte nicht kopiert werden: ${e.message}.${hint(e)}`);
  }
  const had = fsx.existsSync(target);
  if (had) {
    try { fsx.renameSync(target, old); } catch (e) {
      fsx.rmSync(tmp, { recursive: true, force: true });
      throw new Error(`Die installierte Mod ließ sich nicht ersetzen (${e.code || e.message}); sie bleibt unverändert.${hint(e)}`);
    }
  }
  try { fsx.renameSync(tmp, target); } catch (e) {
    if (had) { try { fsx.renameSync(old, target); } catch { /* bleibt als .old liegen; nächster Versuch räumt auf */ } }
    fsx.rmSync(tmp, { recursive: true, force: true });
    throw new Error(`Die neue Mod ließ sich nicht einsetzen (${e.code || e.message}); die alte ist wiederhergestellt.${hint(e)}`);
  }
  fsx.rmSync(old, { recursive: true, force: true });
  return modState(cfg, root);
}
