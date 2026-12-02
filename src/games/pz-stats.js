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
// Mehr Statistik aus der Mod (ab 1.3.0, Herzschlag "track"): Zähler seit Mod-Start, wir rechnen Unterschiede.
// Strecken in Metern, slept in Spielstunden. Wunden ohne die, die ChaosCore selbst zufügt.
export const TRACK = ['walked', 'driven', 'shots', 'swings', 'hits', 'scratches', 'cuts', 'bites', 'bullets', 'fractures', 'burns', 'hpLost', 'xp', 'levels', 'slept'];
const blankTrack = () => Object.fromEntries(TRACK.map((k) => [k, 0]));
const blankFigure = () => ({ since: Date.now(), kills: 0, hours: 0, track: blankTrack() });

const blank = () => ({
  since: Date.now(), help: 0, harm: 0, gifts: 0, zombiesSent: 0, zombiesDown: 0, kills: 0,
  mercy: 0, lcSurvived: 0, lcFailed: 0, deaths: 0, chaosDeaths: 0, bestHours: 0, users: {}, track: blankTrack(),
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
    this.figure = blankFigure(); // die aktuelle Spielfigur (beginnt nach jedem Tod neu)
    this.lastFigure = null;      // Nachruf der letzten Figur
    if (file) {
      try {
        const j = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (j && typeof j === 'object' && j.users) {
          const { figure, lastFigure, ...season } = j;
          this.season = { ...blank(), ...season, track: { ...blankTrack(), ...(season.track || {}) } };
          if (figure && typeof figure === 'object') this.figure = { ...blankFigure(), ...figure, track: { ...blankTrack(), ...(figure.track || {}) } };
          if (lastFigure && typeof lastFigure === 'object') this.lastFigure = lastFigure;
        }
      } catch { /* neu */ }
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
    if (st.now && typeof st.now === 'object') this.onNow(st.now, st);
    const p = this.prev;
    this.prev = st;
    if (st.alive) { this.hours = Number(st.hours) || 0; this.figure.hours = this.hours; }
    this.both((b) => { if (this.hours > b.bestHours) b.bestHours = this.hours; });
    if (!p || p.boot !== st.boot) return; // erster Herzschlag oder Mod neu gestartet: Zähler beginnen neu
    const d = (k) => Math.max(0, (Number(st[k]) || 0) - (Number(p[k]) || 0));
    let dirty = false;
    // Kills: nur solange dieselbe Figur lebt (nach dem Tod beginnt der Zähler der neuen Figur bei 0)
    if (p.alive && st.alive && d('kills')) { const n = d('kills'); this.both((b) => { b.kills += n; }); this.figure.kills += n; dirty = true; }
    // Mehr Statistik (Mod 1.3.0): Strecke, Schüsse, Treffer, Wunden, Erfahrung, Schlaf
    if (st.track && p.track && typeof st.track === 'object' && typeof p.track === 'object') {
      for (const k of TRACK) {
        const n = Math.max(0, (Number(st.track[k]) || 0) - (Number(p.track[k]) || 0));
        if (!n) continue;
        const add = (t) => { t[k] = Math.round(((t[k] || 0) + n) * 10) / 10; };
        this.both((b) => add(b.track)); add(this.figure.track);
        dirty = true;
      }
    }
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
      // Nachruf der Figur, dann beginnt die nächste bei null
      this.lastFigure = { ...this.figure, hours: Number(p.hours) || this.figure.hours, diedAt: Date.now(), by: chaos ? chaos.user : '' };
      this.figure = blankFigure();
      dirty = true;
    }
    if (dirty) this.changed();
  }

  // Was gerade ist (Mod 1.5.0): Spieluhr, Zustand, Wetter. Das Tempo der Spielzeit (Spielstunden pro echter
  // Sekunde) messen wir selbst aus zwei Herzschlägen - so stimmt es auch beim Vorspulen (Schlafen) und in Pausen,
  // und das Overlay kann Uhr und Timer sekündlich weiterlaufen lassen, ohne zu ruckeln.
  onNow(n, st) {
    const t = Date.now();
    const world = Number(n.world);
    const num = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : null);
    if (Number.isFinite(world)) {
      const p = this.nowPrev;
      if (st.paused) this.rate = 0;
      else if (p && world >= p.world && t - p.t >= 500) {
        const r = (world - p.world) / ((t - p.t) / 1000);
        this.rate = this.rate ? this.rate * 0.6 + r * 0.4 : r;
      }
      this.nowPrev = { world, t };
    }
    const c = n.clock && typeof n.clock === 'object' ? n.clock : null;
    const stats = {};
    for (const k of ['hunger', 'thirst', 'fatigue', 'endurance', 'panic', 'stress']) { const v = num(n.stats?.[k], 0, 1); if (v !== null) stats[k] = v; }
    const bodyTemp = num(n.stats?.bodyTemp, 20, 45);
    if (bodyTemp !== null) stats.bodyTemp = bodyTemp;
    const w = n.weather && typeof n.weather === 'object' ? { temp: num(n.weather.temp, -60, 60), rain: num(n.weather.rain, 0, 1), fog: num(n.weather.fog, 0, 1), snow: num(n.weather.snow, 0, 1) } : null;
    const dayLen = num(n.dayLen, 1, 2000);
    this.now = {
      at: t, world: Number.isFinite(world) ? world : null, rate: this.rate ?? (dayLen ? 24 / (dayLen * 60) : null),
      clock: c ? { y: num(c.y, 1900, 3000), mo: num(c.mo, 1, 12), d: num(c.d, 1, 31), h: num(c.h, 0, 23), mi: num(c.mi, 0, 59) } : null,
      dayLen, stats, weather: w, fromStart: num(n.fromStart, 0, 1e7),
      zombiesNear: num(st.zombiesNear, 0, 10000), hp: num(st.hp, 0, 100), outside: st.outside === true, paused: st.paused === true,
    };
    // Werte wie Hunger ändern sich langsam: höchstens alle 3 Sekunden neu an Dashboard und Overlay
    if (t - (this.nowEmitAt || 0) >= 3000) { this.nowEmitAt = t; this.emit('change'); }
  }

  // Abgeleitete Werte je Bereich (Stream, Season, Figur): Strecke gesamt, Trefferquote, Kills pro Spielstunde
  derived(b, hours) {
    const tr = b.track || {};
    const attacks = (tr.shots || 0) + (tr.swings || 0);
    return {
      distance: Math.round(((tr.walked || 0) + (tr.driven || 0)) / 100) / 10, // km
      accuracy: attacks ? Math.round(((tr.hits || 0) / attacks) * 100) : null, // %
      killsPerHour: hours > 0 ? Math.round(((b.kills || 0) / hours) * 10) / 10 : null,
    };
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
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify({ ...this.season, figure: this.figure, lastFigure: this.lastFigure }));
      fs.renameSync(`${this.file}.tmp`, this.file);
    } catch (e) { this.logger.warn?.(`Zomboid-Statistik nicht gespeichert: ${e.message}`); }
  }

  // Zurücksetzen nach Belieben: session = dieser Stream, season = ganze Season, figure = Werte der aktuellen
  // Figur (Strecke, Wunden, Kills …) samt Nachruf, all = alles. Jeder Bereich nur für sich; die Zähler der Mod
  // laufen weiter, gezählt wird ab jetzt.
  reset(scope = 'session') {
    const all = scope === 'all';
    if (all || scope === 'season') this.season = blank();
    if (all || scope === 'figure') { this.figure = blankFigure(); this.lastFigure = null; }
    if (all || scope === 'session') { this.session = blank(); this.lastHarm = null; this.lastChance = null; }
    if (all || scope !== 'session') this.save();
    this.emit('change');
  }

  view(b) {
    const { users, ...nums } = b;
    return { ...nums, helpers: ranking(b, 'help'), harmers: ranking(b, 'harm'), gifters: ranking(b, 'gifts'), zombieSenders: ranking(b, 'zombies'), fatal: ranking(b, 'fatal') };
  }

  publicState() {
    const dayLen = this.now?.dayLen || null;
    return {
      hours: this.hours, session: this.view(this.session), season: this.view(this.season), figure: this.figure, lastFigure: this.lastFigure, tracking: !!this.prev?.track,
      now: this.now ? { ...this.now, survivedRealMin: dayLen ? Math.round((this.hours / 24) * dayLen) : null } : null,
      derived: { figure: this.derived(this.figure, this.hours), session: this.derived(this.session, null), season: this.derived(this.season, null) },
    };
  }

  close() { if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; this.save(); } }
}
