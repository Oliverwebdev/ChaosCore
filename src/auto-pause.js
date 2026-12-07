// Auto-Pause: Kanalpunkt-Belohnungen auf Twitch pausieren, solange das Spiel nicht bereit ist
// (Mod nicht verbunden, Figur tot, Simulator läuft). Dann können Zuschauer gar nicht erst einlösen, und nichts
// sammelt sich in der Warteschlange, was später überraschend losgeht. Sobald das Spiel wieder bereit ist,
// gibt ChaosCore die Belohnungen frei.
//
// Nur ChaosCore-eigene Belohnungen (Zuordnung in der Reward-Map), nur eingeschaltete, nur bei Spielen mit Mod.
// Eine Wartezeit (graceSec) verhindert Hin und Her bei kurzen Aussetzern (Laden, Menü, Neustart der Mod).
// Der Zustand "von uns pausiert" liegt in der Datenbank: Stürzt ChaosCore ab, gibt der nächste Start frei.
import { EventEmitter } from 'node:events';
import { featureOn } from './features.js';
import { getProfile } from './games/index.js';
import { loadRewardMap } from './config.js';
import { exclusive } from './rewards.js';


export class AutoPause extends EventEmitter {
  constructor({ cfg, rt, logger = console, tickMs = 1000 }) {
    super();
    Object.assign(this, { cfg, rt, logger, tickMs });
    this.paused = !!rt.db?.kvGet?.('autoPause', false); // von uns pausiert (überlebt Neustarts)
    this.badSince = null;
    this.goodSince = null;
    this.busy = false;
    this.reason = null;
    this.timer = setInterval(() => this.tick().catch((e) => this.logger.warn?.(`Auto-Pause: ${e.message}`)), tickMs);
    this.timer.unref?.();
  }

  close() { clearInterval(this.timer); }

  // Warum ist das Spiel gerade nicht bereit? null = bereit
  why() {
    const link = this.rt.gameLink;
    if (!link) return 'Spiel nicht verbunden';
    if (link.sim) return 'Simulator läuft';
    const s = link.status();
    if (!s.connected) return 'Spiel nicht verbunden';
    if (!s.inGame) return 'kein Spielstand geladen';
    if (!s.alive) return 'Figur ist tot';
    return null;
  }

  publicState() { return { on: this.active(), paused: this.paused, reason: this.reason, graceSec: this.cfg.autoPause?.graceSec ?? 30 }; }

  active() { return featureOn(this.cfg, 'autoPause') && getProfile(this.cfg.game.profile).kind === 'mod'; }

  async tick() {
    if (this.busy || this.rt.twitch?.status !== 'connected') return;
    const now = Date.now();
    // Bereich aus oder kein Mod-Spiel: falls wir pausiert hatten, wieder freigeben
    if (!this.active()) { if (this.paused) await this.apply(false, 'Auto-Pause ausgeschaltet'); return; }
    const why = this.why();
    const grace = (this.cfg.autoPause?.graceSec ?? 30) * 1000;
    if (why) {
      this.goodSince = null;
      this.badSince ??= now;
      if (!this.paused && now - this.badSince >= grace) await this.apply(true, why);
      else if (this.paused) this.reason = why;
    } else {
      this.badSince = null;
      this.goodSince ??= now;
      if (this.paused && now - this.goodSince >= Math.min(grace, 5000)) await this.apply(false, 'Spiel wieder bereit');
    }
  }

  async apply(pause, why) {
    this.busy = true;
    try {
      const map = loadRewardMap();
      const enabled = new Set((this.rt.actions?.list || []).filter((a) => a.enabled).map((a) => a.id));
      // Effekte, die nach einem fehlgeschlagenen Test pausiert sind, bleiben pausiert
      const held = this.rt.engine?.held;
      const ids = Object.entries(map).filter(([, aid]) => enabled.has(aid) && !(pause === false && held?.has(`points:${aid}`))).map(([rid]) => rid);
      let n = 0;
      await exclusive(async () => {
        for (const rid of ids) {
          try { await this.rt.twitch.updateReward(rid, { is_paused: pause }); n++; } catch (e) { if (e.status !== 404) this.logger.warn?.(`Auto-Pause: Belohnung ${rid}: ${e.message}`); }
        }
      });
      this.paused = pause;
      this.reason = pause ? why : null;
      this.rt.db?.kvSet?.('autoPause', pause);
      this.logger.info?.(pause ? `Auto-Pause: ${n} Belohnungen auf Twitch pausiert (${why}).` : `Auto-Pause: ${n} Belohnungen wieder freigegeben (${why}).`);
      this.emit('change', this.publicState());
    } finally { this.busy = false; }
  }
}
