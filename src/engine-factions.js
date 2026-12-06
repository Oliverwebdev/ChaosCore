// Teil der Engine (src/engine.js): Helfer gegen Chaos - zwei Gemeinschaftskonten pro Stream.
// Jeder gelaufene Effekt mit Richtung ('help' / 'harm') zählt einen Punkt für seine Seite; Kanalpunkte und
// Bits zählen gleich. Haben die Helfer genug gesammelt (cfg.factions.softenCost), schwächen sie den nächsten
// Chaos-Effekt eine Stufe ab und geben die Punkte aus. Abschwächen geht nur bei Spielen mit Mod (die Stärke
// der Bausteine ist dort einstellbar); Tasten-Effekte (CS2) lassen sich nicht sicher abschwächen - dort
// laufen nur die Konten. Hardcore wird nie abgeschwächt: dafür wurde ausdrücklich bezahlt.
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
import * as logger from './log.js';
import { gameSteps, isModEffect } from './games/pz-effects.js';
import { PZ_BLOCKS, modSupports } from './games/pz-blocks.js';
import { chatLocale } from './engine-shared.js';

const SOFTER = { hard: 'normal', normal: 'gentle', gentle: 'gentle' };

export class EngineFactions {
  // Stand dieses Streams (eine DB-Sitzung = ein Stream); nach einem Neustart im selben Stream geht nichts verloren.
  factionState() {
    const session = this.db.session();
    if (this.factions?.session !== session) {
      const saved = this.db.kvGet('factions', null);
      this.factions = saved?.session === session ? saved : { session, help: 0, chaos: 0, softened: 0 };
    }
    return this.factions;
  }

  factionSave() { this.db.kvSet('factions', this.factions); }

  factionsPublic() {
    const f = this.cfg.factions;
    if (!f?.enabled) return null;
    const s = this.factionState();
    return { help: s.help, chaos: s.chaos, softened: s.softened, softenCost: f.softenCost };
  }

  // Nach einem gelaufenen Effekt: Punkt für seine Seite. Tests, Simulationen und ChaosCore-eigene Effekte zählen nicht.
  factionCount(item) {
    if (!this.cfg.factions?.enabled || item.test || item.sim || item.system) return;
    const dir = item.action?.direction;
    if (dir !== 'help' && dir !== 'harm') return;
    if (item.bitsMenu?.part > 0) return; // mehrteiliger Bits-Kauf zählt einmal
    const s = this.factionState();
    if (dir === 'help') s.help++; else s.chaos++;
    this.factionSave();
  }

  // Vor einem Chaos-Effekt: schwächen die Helfer ihn ab? Setzt item.softened (Stärke eine Stufe niedriger).
  factionSoften(item) {
    const f = this.cfg.factions;
    const { action } = item;
    if (!f?.enabled || item.test || item.sim || item.system || action?.direction !== 'harm') return false;
    if (!isModEffect(action.effect) || action.effect.shield) return false;
    if (gameSteps(action.effect).some((s) => PZ_BLOCKS[s.game?.cmd]?.hardcore)) return false;
    const s = this.factionState();
    if (s.help < f.softenCost) return false;
    s.help -= f.softenCost;
    s.softened++;
    this.factionSave();
    item.softened = true;
    const loc = chatLocale(this.cfg);
    const text = loc === 'en' ? `The helpers soften "${action.title}"` : `Die Helfer schwächen „${action.title}“ ab`;
    logger.info(`${text} (${f.softenCost} Helfer-Punkte).`);
    this.db.event(item.dbId, 'softened', `${f.softenCost}`);
    this.fx('helpers_soften', { user: item.user, title: action.title, cost: f.softenCost });
    this.sendChat(`🛡️ ${text}!`);
    const st = this.gameLink?.status?.() || {};
    if (this.gameLink && st.connected && modSupports('message', { blocks: st.blocks, version: st.mod })) {
      this.gameLink.run('message', { text: text.slice(0, 80), good: true }, item.user, { timeoutMs: 5000 }).catch(() => {});
    }
    return true;
  }

  // Stärke eines Bausteins für diesen Lauf (abgeschwächt, wenn die Helfer eingegriffen haben)
  effStrength(item, eff) {
    const base = eff.strength || 'normal';
    return item.softened ? SOFTER[base] || 'gentle' : base;
  }

  resetFactions() {
    this.factions = { session: this.db.session(), help: 0, chaos: 0, softened: 0 };
    this.factionSave();
  }
}
