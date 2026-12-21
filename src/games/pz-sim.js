// Simulator für Project Zomboid: spielt einen erfundenen Spielverlauf ab, ohne dass das Spiel läuft.
// Gleiche Schnittstelle wie PzLink (status, run, setOpts, Ereignisse beat/hud/hudEvent), darum laufen
// Effekte, Overlay, HUD, Statistik und Tests damit genauso wie mit dem echten Spiel.
//
// Wozu: Streamer richten Overlay und Effekte ein, ohne das Spiel zu starten; Entwickler prüfen jede Änderung
// automatisch. Alles, was hier passiert, ist erfunden und wird im Dashboard und im Overlay als "Simulator"
// gekennzeichnet. Der Simulator schreibt keine Dateien ins Spiel und führt nie etwas im echten Spiel aus.
import { EventEmitter } from 'node:events';
import { PZ_BLOCKS } from './pz-blocks.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const BOOT = () => `sim-${Date.now().toString(36)}`;

// Ablauf in Sekunden (wiederholt sich): erzählt eine kleine Geschichte, die jede Anzeige einmal auslöst
// Stimmig: Wunden kosten Leben, offene Wunden bluten (Leben sinkt jede Sekunde), ein Verband stoppt die Blutung,
// danach heilt Leben langsam. Ein Biss infiziert. Nach "reset" beginnt eine neue Figur.
export const SIM_STORY = [
  { at: 4, k: 'zombies', n: 6, say: 'Zombies tauchen auf' },
  { at: 12, k: 'wound', part: 'Hand_L', w: 's', hp: 6, say: 'Kratzer an der linken Hand' },
  { at: 18, k: 'moodle', id: 'panic', lvl: 3, say: 'Panik' },
  { at: 26, k: 'kill', n: 4 },
  { at: 30, k: 'bandage', part: 'Hand_L', say: 'Verband an der Hand' },
  { at: 32, k: 'calm' },
  { at: 40, k: 'weather', rain: 70, storm: true, say: 'Gewitter' },
  { at: 48, k: 'zombies', n: 9, say: 'Eine Horde im Regen' },
  { at: 52, k: 'wound', part: 'ForeArm_R', w: 'b', hp: 18, infect: true, say: 'Biss am rechten Unterarm' },
  { at: 54, k: 'moodle', id: 'panic', lvl: 4 },
  { at: 58, k: 'wound', part: 'UpperLeg_L', w: 'd', hp: 20, say: 'Tiefe Wunde am Oberschenkel' },
  { at: 70, k: 'bandage', part: 'ForeArm_R', say: 'Verband am Arm' },
  { at: 72, k: 'bandage', part: 'UpperLeg_L' },
  { at: 76, k: 'kill', n: 15 },
  { at: 80, k: 'calm' },
  { at: 90, k: 'weather', rain: 0, storm: false },
  { at: 100, k: 'reset', say: 'Neue Figur' },
];
// Szenen zum Ausprobieren (Knopf im Dashboard, Tests): springt an eine Stelle der Geschichte
export const SIM_SCENES = { calm: 1, scratch: 13, fight: 20, storm: 49, bitten: 53, critical: 66, bandaged: 81 };
const LOOP = 110;

function freshState() {
  return {
    hp: 92, zombiesNear: 0, kills: 37, hours: 51.5, hour: 14.0, outside: true,
    stats: { hunger: 22, thirst: 18, fatigue: 30, endurance: 95, panic: 0, stress: 10, boredom: 8, unhappiness: 5, pain: 0, wetness: 0, sickness: 0, intoxication: 0, discomfort: 5, food_sickness: 0, anger: 0, zombie_infection: 0, zombie_fever: 0, temperature: 37 },
    moodles: { hungry: 1 },
    body: [],
    infected: false, fake: false,
    hands: { r: { name: 'Feuerwehraxt', type: 'Base.Axe', cond: 74 } },
    load: { w: 11.4, max: 15 },
    char: { name: 'Kate Ito', prof: 'Feuerwehrfrau' },
    climate: { air: 16.5, rain: 0, snow: 0, fog: 0, wind: 8, storm: false, season: 'Autumn', light: 80 },
    state: { sleep: false, car: false, sneak: false, aim: false },
    track: { walked: 4210, driven: 920, shots: 14, swings: 380, hits: 290, scratches: 3, cuts: 1, bites: 0, bullets: 0, fractures: 0, burns: 0, hpLost: 160, xp: 1800, levels: 9, slept: 14 },
  };
}

export class PzSim extends EventEmitter {
  constructor({ logger = console, stepMs = 1000, speed = 1, mod = '1.7.1' } = {}) {
    super();
    Object.assign(this, { logger, stepMs, speed, mod });
    this.sim = true;
    this.recovered = {};
    this.opts = { hud: false };
    this.hud = null;
    this.calls = [];
    this.timer = null;
    this.reset();
  }

  reset() {
    this.boot = BOOT();
    this.s = freshState();
    this.sec = 0;
    this.evN = 0;
    this.ev = [];
    this.paused = false;
    this.alive = true;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.step(), Math.max(20, this.stepMs / this.speed));
    this.timer.unref?.();
    this.step();
  }

  close() { clearInterval(this.timer); this.timer = null; this.closed = true; }
  writeItems() { /* der Simulator kennt jeden Gegenstand */ }
  setOpts(o = {}) { this.opts = { ...this.opts, hud: !!o.hud }; if (!this.opts.hud) this.hud = null; }
  setPaused(p) { this.paused = !!p; }

  // Szene vorspulen: Geschichte von vorn bis zur Stelle abspielen, ohne Momente auszulösen (nur der Zustand zählt)
  scene(name) {
    const to = SIM_SCENES[name];
    if (to == null) throw new Error(`Unbekannte Szene: ${name}`);
    const opts = this.opts;
    this.opts = { ...opts, hud: false };
    const kills = this.s.kills;
    this.s = freshState(); this.s.kills = kills; this.sec = 0; this.ev = [];
    const wasPaused = this.paused; this.paused = false;
    const timer = this.timer; this.timer = null;
    const emit = this.emit; this.emit = () => false;
    try { for (let i = 0; i < to; i += 1) this.step(); } finally { this.emit = emit; this.timer = timer; this.paused = wasPaused; this.opts = opts; }
    this.step();
    return { scene: name, sec: this.sec };
  }

  event(k, data = {}) {
    this.evN += 1;
    this.ev.push({ id: this.evN, k, t: Math.floor(Date.now() / 1000), ...data });
    if (this.ev.length > 20) this.ev.shift();
    if (this.opts.hud) this.emit('hudEvent', this.ev[this.ev.length - 1]);
  }

  wound(part, w, extra = {}) {
    let b = this.s.body.find((x) => x.p === part);
    if (!b) { b = { p: part, w: '', hp: 100 }; this.s.body.push(b); }
    if (!b.w.includes(w)) { b.w += w; this.event('wound', { part, w, ...(extra.cc ? { cc: true } : {}) }); }
    b.bleed = true; b.hp = Math.min(b.hp, w === 'b' ? 55 : 80);
    const key = { s: 'scratches', c: 'cuts', b: 'bites', k: 'bullets', f: 'fractures', u: 'burns' }[w];
    if (key && !extra.cc) this.s.track[key] += 1;
  }

  moodle(id, lvl) {
    const before = this.s.moodles[id] || 0;
    if (lvl > 0) this.s.moodles[id] = lvl; else delete this.s.moodles[id];
    if (lvl > before && lvl >= 2) this.event('moodle', { id, lvl });
  }

  // Schmerz und "Verletzt" folgen aus den Wunden und dem Leben, nicht aus der Geschichte
  painFromWounds() {
    const s = this.s;
    const open = s.body.filter((b) => b.w && !b.band).length, all = s.body.filter((b) => b.w).length;
    const pain = Math.min(4, open * 2 + (all - open));
    this.moodle('pain', pain); s.stats.pain = pain * 22;
    this.moodle('bleeding', Math.min(4, s.body.filter((b) => b.bleed).length));
    this.moodle('injured', s.hp < 30 ? 3 : s.hp < 60 ? 2 : s.hp < 85 ? 1 : 0);
  }

  setHp(hp) {
    const was = this.s.hp;
    this.s.hp = clamp(hp, 0, 100);
    if (this.s.hp < was) this.s.track.hpLost += was - this.s.hp;
    if (this.s.hp < 25 && was >= 25) this.event('lowhp', { hp: Math.round(this.s.hp) });
  }

  story(e) {
    const s = this.s;
    switch (e.k) {
      case 'zombies': s.zombiesNear += e.n; break;
      case 'wound': this.wound(e.part, e.w); if (e.hp) this.setHp(s.hp - e.hp); this.painFromWounds(); if (e.infect && !s.infected) { s.infected = true; s.stats.zombie_infection = 5; this.event('infected', {}); } break;
      case 'moodle': this.moodle(e.id, e.lvl); s.stats[e.id] = e.lvl * 25; break;
      case 'kill': s.kills += e.n; s.zombiesNear = Math.max(0, s.zombiesNear - e.n); s.track.swings += e.n * 3; s.track.hits += e.n * 2; break;
      case 'calm': this.moodle('panic', 0); s.stats.panic = 0; s.zombiesNear = 0; break;
      case 'weather': Object.assign(s.climate, { rain: e.rain, storm: e.storm }); s.stats.wetness = e.rain ? 40 : 0; this.moodle('wet', e.rain ? 2 : 0); break;
      case 'hp': this.setHp(e.hp); break;
      case 'bandage': { const b = s.body.find((x) => x.p === e.part); if (b) { b.band = true; b.bleed = false; } this.painFromWounds(); break; }
      case 'reset': { const keep = s.kills; this.s = freshState(); this.s.kills = keep; break; }
      default: break;
    }
  }

  step() {
    if (this.closed) return;
    if (!this.paused && this.alive) {
      this.sec += 1;
      const s = this.s;
      // langsame Verläufe: Hunger, Durst, Müdigkeit steigen, Uhr läuft (1 s = 1 Spielminute)
      s.stats.hunger = clamp(s.stats.hunger + 0.2, 0, 100);
      s.stats.thirst = clamp(s.stats.thirst + 0.25, 0, 100);
      s.stats.fatigue = clamp(s.stats.fatigue + 0.1, 0, 100);
      if (s.stats.hunger >= 25) this.moodle('hungry', s.stats.hunger >= 50 ? 2 : 1);
      if (s.stats.thirst >= 25) this.moodle('thirst', s.stats.thirst >= 50 ? 2 : 1);
      // Blutung kostet Leben, ohne offene Wunde heilt es langsam
      const bleeding = s.body.filter((b) => b.bleed).length;
      if (bleeding) this.setHp(s.hp - 0.7 * bleeding);
      else if (s.hp < 90) s.hp = Math.min(90, s.hp + 0.4);
      if (this.sec % 5 === 0) this.painFromWounds();
      s.hour = Math.round(((s.hour + 1 / 60) % 24) * 10) / 10;
      s.hours = Math.round((s.hours + 1 / 60) * 100) / 100;
      s.track.walked += s.state.car ? 0 : 1;
      const t = this.sec % LOOP;
      for (const e of SIM_STORY) if (e.at === t) this.story(e);
    }
    const beat = this.beatDoc();
    this.last = beat;
    this.emit('beat', beat);
    if (this.opts.hud && this.alive) { const { ev, evN, boot, ...rest } = beat.hud; void ev; void evN; void boot; this.hud = { ...rest, hp: beat.hp, zombiesNear: beat.zombiesNear, hours: beat.hours, kills: beat.kills, track: beat.track, at: Date.now(), sim: true }; this.emit('hud', this.hud); }
  }

  beatDoc() {
    const s = this.s;
    const doc = {
      v: 1, mod: this.mod, boot: this.boot, t: Date.now() / 1000, sim: true, inGame: true, alive: this.alive, paused: this.paused,
      hp: this.alive ? Math.floor(s.hp) : 0, zombiesNear: s.zombiesNear, lastSeq: {}, missing: [], active: [],
      hours: this.alive ? Math.floor(s.hours * 10) / 10 : 0, hour: s.hour, outside: s.outside, kills: s.kills,
      ccDown: 0, lcSurvived: 0, lcFailed: 0, track: { ...s.track, walked: Math.floor(s.track.walked) }, blocks: Object.keys(PZ_BLOCKS),
    };
    if (this.opts.hud && this.alive) {
      const st = {}; for (const [k, v] of Object.entries(s.stats)) st[k] = k === 'temperature' ? v : Math.round(v);
      doc.hud = {
        v: 1, boot: this.boot, ev: this.ev.slice(), evN: this.evN, stats: st, moodles: { ...s.moodles }, body: s.body.map((b) => ({ ...b })),
        infected: s.infected, fake: s.fake, hands: s.hands, load: s.load, char: s.char, climate: s.climate, state: s.state,
        time: { day: 9, month: 7, year: 1993, hour: Math.floor(s.hour), min: Math.round((s.hour % 1) * 60) },
      };
    }
    return doc;
  }

  status() {
    const s = this.s;
    return {
      connected: true, sim: true, mod: this.mod, inGame: true, alive: this.alive, paused: this.paused, hp: Math.floor(s.hp), zombiesNear: s.zombiesNear,
      hour: s.hour, outside: s.outside, blocks: Object.keys(PZ_BLOCKS), hours: this.alive ? s.hours : null, kills: this.alive ? s.kills : null, missing: [], active: [], save: 'Simulator', protect: false,
    };
  }

  // Effekt "ausführen": plausible Wirkung im erfundenen Spiel, Quittung nach kurzer Zeit
  run(cmd, args = {}, user = '', { timeoutMs = 60000 } = {}) {
    this.calls.push({ cmd, args, user, at: Date.now() });
    if (this.calls.length > 200) this.calls.shift();
    return new Promise((resolve) => {
      const done = (r) => setTimeout(() => resolve(r), Math.min(300, timeoutMs));
      if (!PZ_BLOCKS[cmd] && !['stop', 'protect', 'snapshot', 'restore', 'cleanup'].includes(cmd)) return done({ ok: false, err: 'unknown_block', msg: `unbekannter Baustein ${cmd}` });
      if (!this.alive) return done({ ok: false, err: 'no_player' });
      const s = this.s;
      const a = args || {};
      switch (cmd) {
        case 'zombies': s.zombiesNear += clamp(Number(a.count) || 1, 1, 30); break;
        case 'heal': case 'surgery': this.setHp(s.hp + (Number(a.health) || 20)); break;
        case 'injury': this.wound('Hand_R', 's', { cc: true }); break;
        case 'stat': for (const [k, d] of [[a.stat, a.delta], [a.stat2, a.delta2]]) { if (k && d != null) { const key = String(k).toLowerCase(); if (key in s.stats) s.stats[key] = clamp(s.stats[key] + Number(d) * 100, 0, 100); } } break;
        case 'weather': Object.assign(s.climate, a.kind === 'clear' ? { rain: 0, storm: false, fog: 0 } : a.kind === 'fog' ? { fog: 80 } : { rain: 80, storm: ['storm', 'lightning'].includes(a.kind) }); break;
        case 'time': s.hour = clamp(Number(a.hour) || 0, 0, 23.9); break;
        case 'sickness': if (a.kind === 'fake_bite') { s.fake = true; this.wound('ForeArm_L', 'b', { cc: true }); } else if (a.kind === 'cure') { s.fake = false; this.moodle('has_a_cold', 0); } else this.moodle('has_a_cold', 2); break;
        default: break;
      }
      return done({ ok: true, info: { sim: true } });
    });
  }
}
