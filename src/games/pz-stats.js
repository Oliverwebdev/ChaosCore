// Project Zomboid: Statistik für Stream und Season - wer hilft, wer schadet, was geschenkt wurde,
// wie viele Zombies kamen und erledigt wurden, wie lange die Figur überlebt.
//
// Quellen: (1) Quittungen der Mod für jeden Effekt (engine 'game_result'), (2) der Herzschlag der Mod
// (Zähler seit Spielstart der Mod: kills, ccDown, lcSurvived, lcFailed - wir rechnen Unterschiede).
// Simulationen zählen nie. Die Season liegt in data/pz-stats.json, die Sitzung nur im Speicher.
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';

const CHAOS_DEATH_MS = 90000; // Tod bis 90 s nach einem Chaos-Effekt = "Tod durch Chaos"
const TOP = 10;

const blank = () => ({
  since: Date.now(), help: 0, harm: 0, gifts: 0, zombiesSent: 0, zombiesDown: 0, kills: 0,
  mercy: 0, lcSurvived: 0, lcFailed: 0, deaths: 0, chaosDeaths: 0, bestHours: 0, users: {},
});

function addUser(bucket, user, field, n = 1) {
  if (!user) return;
  const u = bucket.users[user] || (bucket.users[user] = { help: 0, harm: 0, gifts: 0, zombies: 0, fatal: 0, saved: 0 });
  u[field] = (u[field] || 0) + n;
}

function ranking(bucket, field) {
  return Object.entries(bucket.users).filter(([, u]) => u[field] > 0)
    .sort((a, b) => b[1][field] - a[1][field] || a[0].localeCompare(b[0])).slice(0, TOP)
    .map(([user, u]) => ({ user, n: u[field] }));
}

export class PzStats extends EventEmitter {
  constructor({ file = null, logger = console } = {}) {
    super();
    this.file = file;
    this.logger = logger;
    this.season = blank();
    this.session = blank();
    this.prev = null;          // letzter Herzschlag
    this.hours = 0;            // aktuelle Überlebenszeit der Figur (Spielstunden)
    this.lastHarm = null;      // { user, title, at } - für "Tod durch Chaos"
    this.lastChance = null;    // { user, at } - wer die Letzte Chance geschickt hat
    this.saveTimer = null;
    if (file) {
      try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (j && typeof j === 'object' && j.users) this.season = { ...blank(), ...j }; } catch { /* neu */ }
    }
  }

  both(fn) { fn(this.session); fn(this.season); }

  // Quittung eines Effekts. r: { user, action, ok, err, info, sim }
  onEffect(r) {
    if (!r || r.sim || r.dry || r.test) return;
    const a = r.action || {};
    const cmd = r.step?.cmd || a.effect?.game?.cmd;
    if (!cmd) return;
    const dir = a.direction || (['zombies', 'noise', 'injury', 'last_chance'].includes(cmd) ? 'harm' : 'help');
    if (!r.ok) {
      // abgelehnt (Gnadenregel): der Streamer wurde geschont - zählt nicht als Chaos
      if (r.err === 'mercy') this.both((b) => { b.mercy++; });
      this.changed();
      return;
    }
    const info = r.info || {};
    this.both((b) => {
      b[dir]++;
      addUser(b, r.user, dir);
      if (cmd === 'give') { const n = Array.isArray(info.given) ? info.given.length : 1; b.gifts += n; addUser(b, r.user, 'gifts', n); }
      if (cmd === 'heal') addUser(b, r.user, 'saved');
      if (cmd === 'zombies') { const n = Number(info.spawned) || 0; b.zombiesSent += n; addUser(b, r.user, 'zombies', n); }
      if (cmd === 'last_chance') { const n = (Number(info.waves) || 0) * (Number(info.perWave) || 0); b.zombiesSent += n; addUser(b, r.user, 'zombies', n); }
    });
    if (dir === 'harm') this.lastHarm = { user: r.user, title: a.title, at: Date.now() };
    if (cmd === 'last_chance') this.lastChance = { user: r.user, at: Date.now() };
    this.changed();
  }

  // Herzschlag der Mod (jede Sekunde)
  onBeat(st) {
    if (!st || typeof st !== 'object') return;
    const p = this.prev;
    this.prev = st;
    if (st.alive) this.hours = Number(st.hours) || 0;
    this.both((b) => { if (this.hours > b.bestHours) b.bestHours = this.hours; });
    if (!p || p.boot !== st.boot) return; // erster Herzschlag oder Mod neu gestartet: Zähler beginnen neu
    const d = (k) => Math.max(0, (Number(st[k]) || 0) - (Number(p[k]) || 0));
    let dirty = false;
    // Kills: nur solange dieselbe Figur lebt (nach dem Tod beginnt der Zähler der neuen Figur bei 0)
    if (p.alive && st.alive && d('kills')) { const n = d('kills'); this.both((b) => { b.kills += n; }); dirty = true; }
    if (d('ccDown')) { const n = d('ccDown'); this.both((b) => { b.zombiesDown += n; }); dirty = true; }
    if (d('lcSurvived')) {
      this.both((b) => { b.lcSurvived += d('lcSurvived'); });
      this.emit('moment', { type: 'pz_last_chance', user: this.lastChance?.user || '', effect: 'Letzte Chance', hours: this.hours });
      dirty = true;
    }
    if (d('lcFailed')) { this.both((b) => { b.lcFailed += d('lcFailed'); }); dirty = true; }
    if (p.inGame && p.alive && st.inGame && !st.alive) {
      const chaos = this.lastHarm && Date.now() - this.lastHarm.at < CHAOS_DEATH_MS ? this.lastHarm : null;
      this.both((b) => { b.deaths++; if (chaos) { b.chaosDeaths++; addUser(b, chaos.user, 'fatal'); } });
      if (chaos) this.emit('moment', { type: 'pz_chaos_death', user: chaos.user, effect: chaos.title, hours: Number(p.hours) || this.hours });
      dirty = true;
    }
    if (dirty) this.changed();
  }

  changed() {
    this.emit('change');
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => { this.saveTimer = null; this.save(); }, 1000);
    this.saveTimer.unref?.();
  }

  save() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.season));
      fs.renameSync(`${this.file}.tmp`, this.file);
    } catch (e) { this.logger.warn?.(`Zomboid-Statistik nicht gespeichert: ${e.message}`); }
  }

  reset(scope = 'session') {
    if (scope === 'season') { this.season = blank(); this.save(); }
    this.session = blank();
    this.lastHarm = null; this.lastChance = null;
    this.emit('change');
  }

  view(b) {
    const { users, ...nums } = b;
    return { ...nums, helpers: ranking(b, 'help'), harmers: ranking(b, 'harm'), gifters: ranking(b, 'gifts'), zombieSenders: ranking(b, 'zombies'), fatal: ranking(b, 'fatal') };
  }

  publicState() {
    return { hours: this.hours, session: this.view(this.session), season: this.view(this.season) };
  }

  close() { if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; this.save(); } }
}
