// Project Zomboid: Baukasten über einzelne Bausteine hinaus.
//   effect.game     ein Baustein (wie bisher)
//   effect.combo    2-5 Bausteine nacheinander [{ game, waitMs }] - z. B. Mitternacht -> Gewitter -> Horde
//   effect.pool     2-8 Bausteine, einer wird gezogen [{ game, weight, label }] - nur Kanalpunkte (Bits wählen nie zufällig)
//   effect.shield   Schutzengel { minutes }: der nächste Chaos-Effekt prallt ab (läuft nur in ChaosCore)
//   effect.strength 'gentle' | 'normal' | 'hard': ein Regler für alle Werte
//   effect.when     Bedingungen { night, day, outside, inside, minHp }: sonst Erstattung mit Grund
import crypto from 'node:crypto';
import { PZ_BLOCKS, gameEffectProblem, describeGameEffect } from './pz-blocks.js';

export const STRENGTHS = { gentle: 0.6, normal: 1, hard: 1.5 };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Werte, die mit der Stärke wachsen (Anzahl, Dauer, Ausmaß) - immer in den Grenzen des Bausteins
const SCALED = ['count', 'delta', 'delta2', 'radius', 'volume', 'strength', 'seconds', 'hours', 'perWave', 'waves', 'amount', 'health'];
export function applyStrength(cmd, args, strength = 'normal') {
  const k = STRENGTHS[strength] ?? 1;
  if (k === 1) return { ...args };
  const rules = PZ_BLOCKS[cmd]?.args || {};
  const out = { ...args };
  for (const f of SCALED) {
    const r = rules[f];
    if (typeof out[f] !== 'number' || !Array.isArray(r) || typeof r[0] !== 'number') continue;
    let v = out[f] * k;
    if (Number.isInteger(args[f])) v = Math.round(v);
    out[f] = Math.min(r[1], Math.max(r[0], v));
  }
  return out;
}

// Alle Spiel-Bausteine eines Effekts (für Prüfung, Gegenstandsliste, Versionsabgleich)
export function gameSteps(eff) {
  if (!eff) return [];
  if (eff.game) return [{ game: eff.game }];
  if (Array.isArray(eff.combo)) return eff.combo;
  if (Array.isArray(eff.pool)) return eff.pool;
  return [];
}
export const isModEffect = (eff) => !!(eff && (eff.game || eff.combo || eff.pool || eff.shield));

export function modEffectProblem(eff, { kind = 'points' } = {}) {
  const forms = ['game', 'combo', 'pool', 'shield'].filter((f) => eff[f] !== undefined);
  if (forms.length !== 1) return 'ein Effekt braucht genau eine Form: game, combo, pool oder shield';
  if (eff.strength !== undefined && !STRENGTHS[eff.strength]) return '"effect.strength" muss gentle, normal oder hard sein';
  if (eff.when !== undefined) {
    if (!isObj(eff.when)) return '"effect.when" muss ein Objekt sein';
    for (const [k, v] of Object.entries(eff.when)) {
      if (['night', 'day', 'outside', 'inside'].includes(k)) { if (typeof v !== 'boolean') return `"when.${k}" muss wahr oder falsch sein`; }
      else if (k === 'minHp') { if (typeof v !== 'number' || v < 0 || v > 100) return '"when.minHp" muss zwischen 0 und 100 liegen'; }
      else return `unbekannte Bedingung "${k}"`;
    }
  }
  if (eff.durationMs !== undefined && (!Number.isInteger(eff.durationMs) || eff.durationMs < 0 || eff.durationMs > 600000)) return '"effect.durationMs" muss zwischen 0 und 600000 liegen';
  if (eff.shield !== undefined) {
    if (!isObj(eff.shield) || typeof eff.shield.minutes !== 'number' || eff.shield.minutes < 1 || eff.shield.minutes > 30) return '"shield.minutes" muss zwischen 1 und 30 liegen';
    return null;
  }
  if (eff.game) {
    if (PZ_BLOCKS[eff.game.cmd]?.hardcore && kind !== 'bits') return 'Hardcore gibt es nur für Bits';
    return gameEffectProblem({ game: eff.game });
  }
  const list = eff.combo ?? eff.pool;
  const name = eff.combo ? 'combo' : 'pool';
  if (!Array.isArray(list) || list.length < 2 || list.length > (eff.combo ? 5 : 8)) return `"${name}" braucht 2 bis ${eff.combo ? 5 : 8} Bausteine`;
  if (eff.pool && kind === 'bits') return 'Zufall gibt es nicht für Bits (Bits wählen nie zufällig)';
  for (const [i, st] of list.entries()) {
    if (!isObj(st) || !isObj(st.game)) return `"${name}[${i}]" braucht "game"`;
    if (PZ_BLOCKS[st.game.cmd]?.hardcore) return 'Hardcore gibt es nur als einzelner Baustein';
    const p = gameEffectProblem({ game: st.game });
    if (p) return `${name}[${i}]: ${p}`;
    if (eff.combo && st.waitMs !== undefined && (!Number.isInteger(st.waitMs) || st.waitMs < 0 || st.waitMs > 120000)) return `"combo[${i}].waitMs" muss zwischen 0 und 120000 liegen`;
    if (eff.pool && (typeof st.weight !== 'number' || st.weight <= 0 || st.weight > 100)) return `"pool[${i}].weight" muss zwischen 1 und 100 liegen`;
    if (st.label !== undefined && (typeof st.label !== 'string' || st.label.length > 40)) return `"${name}[${i}].label" höchstens 40 Zeichen`;
  }
  return null;
}

// Zieht einen Baustein aus dem Pool (gewichtet, kryptografischer Zufall)
export function pickPool(pool) {
  const total = pool.reduce((s, p) => s + p.weight, 0);
  let r = (crypto.randomInt(0, 1_000_000) / 1_000_000) * total;
  for (const p of pool) { if ((r -= p.weight) < 0) return p; }
  return pool[pool.length - 1];
}

// Bedingung gegen den Herzschlag der Mod: null = passt, sonst Grund
export function whenProblem(when, st, locale = 'de') {
  if (!when) return null;
  const en = locale === 'en';
  const night = st?.hour != null && st.hour >= 0 ? (st.hour >= 21 || st.hour < 6) : null;
  if (when.night && night === false) return en ? 'only at night' : 'nur nachts';
  if (when.day && night === true) return en ? 'only during the day' : 'nur tagsüber';
  if (when.outside && st?.outside === false) return en ? 'only outdoors' : 'nur draußen';
  if (when.inside && st?.outside === true) return en ? 'only indoors' : 'nur drinnen';
  if (typeof when.minHp === 'number' && typeof st?.hp === 'number' && st.hp < when.minHp) return en ? `only with health above ${when.minHp}` : `nur mit Leben über ${when.minHp}`;
  return null;
}

export function describeModEffect(eff, locale = 'de') {
  const en = locale === 'en';
  const str = eff.strength && eff.strength !== 'normal' ? (en ? ` Strength: ${eff.strength === 'hard' ? 'hard' : 'gentle'}.` : ` Stärke: ${eff.strength === 'hard' ? 'heftig' : 'sanft'}.`) : '';
  const w = eff.when ? Object.entries(eff.when).filter(([, v]) => v !== false).map(([k, v]) => ({ night: en ? 'at night' : 'nachts', day: en ? 'during the day' : 'tagsüber', outside: en ? 'outdoors' : 'draußen', inside: en ? 'indoors' : 'drinnen', minHp: en ? `health ≥ ${v}` : `Leben ≥ ${v}` }[k])).join(', ') : '';
  const cond = w ? (en ? ` Only ${w}.` : ` Nur ${w}.`) : '';
  if (eff.shield) return (en ? `Guardian angel: the next chaos effect within ${eff.shield.minutes} min bounces off.` : `Schutzengel: Der nächste Chaos-Effekt in ${eff.shield.minutes} Min. prallt ab.`) + cond;
  if (eff.game) return describeGameEffect(eff, locale) + str + cond;
  if (eff.combo) return (en ? 'In a row: ' : 'Nacheinander: ') + eff.combo.map((c) => c.label || describeGameEffect(c, locale).replace(/\.$/, '')).join(' → ') + '.' + str + cond;
  if (eff.pool) {
    const total = eff.pool.reduce((s, p) => s + p.weight, 0);
    return (en ? 'One of: ' : 'Eins davon: ') + eff.pool.map((p) => `${p.label || PZ_BLOCKS[p.game.cmd]?.label || p.game.cmd} (${Math.round((p.weight / total) * 100)} %)`).join(', ') + '.' + str + cond;
  }
  return '';
}

// Hardcore-Einstellungen (Streamer schaltet bewusst ein)
export const HARDCORE_DEFAULT = { enabled: false, minBits: 5000, countdownSec: 15, abortPerStream: 1 };
export function normalizeHardcore(h) {
  const v = isObj(h) ? h : {};
  const n = (x, d, lo, hi) => { const k = Math.round(Number(x ?? d)); return k >= lo && k <= hi ? k : d; };
  return { enabled: v.enabled === true, minBits: n(v.minBits, 5000, 1000, 1000000), countdownSec: n(v.countdownSec, 15, 5, 120), abortPerStream: n(v.abortPerStream, 1, 0, 5) };
}

// ---------- Risikoklasse: was ein Effekt im Spielstand anrichten kann ----------
// risk:   harmless (hilft oder zeigt nur etwas), expires (wirkt eine Weile, dann vorbei),
//         lasting (ändert den Spielstand dauerhaft), critical (kann die Figur ernsthaft gefährden)
// undo:   false = der Stream-Check kann es in einem bestehenden Spielstand nicht zurücknehmen
//         (er lässt den Effekt dort aus: "nur in der Testwelt prüfbar")
export const RISKS = ['harmless', 'expires', 'lasting', 'critical'];
export const RISK_LABEL = {
  de: { harmless: 'harmlos', expires: 'läuft aus', lasting: 'bleibt im Spiel', critical: 'kritisch' },
  en: { harmless: 'harmless', expires: 'wears off', lasting: 'stays in the game', critical: 'critical' },
};
const KIND_RISK = {
  player_mod: { endurance: 'harmless', repair: 'harmless', bandage_all: 'harmless', tips: 'harmless', haircut: 'lasting', drop_shoes: 'lasting', drop_pants: 'lasting', mirror: 'critical', move_or_bleed: 'critical' },
  zombie_mod: { freeze: 'harmless', flee: 'harmless', one_hp: 'harmless', drop_food: 'harmless', outfit: 'lasting', hydra: 'critical', rain: 'critical', smell: 'critical', hivemind: 'critical' },
  mishap: { blunt: 'lasting', battery: 'lasting' },
  sickness: { cure: 'harmless' },
};
const BLOCK_RISK = {
  give: 'harmless', airdrop: 'harmless', vehicle: 'harmless', heal: 'harmless', surgery: 'harmless', message: 'harmless',
  stat: 'expires', injury: 'expires', noise: 'expires', weather: 'expires', sickness: 'expires', mishap: 'expires', player_mod: 'expires', zombie_mod: 'expires',
  time: 'lasting', xp: 'lasting', world_mod: 'lasting', vehicle_mod: 'lasting',
  zombies: 'critical', last_chance: 'critical', helicopter: 'critical', fire: 'critical', hardcore: 'critical',
};
// Was der Schutz des Stream-Checks am Ende nicht zurücksetzt (Mod: protectOff)
const NO_UNDO = { xp: true, world_mod: true, vehicle_mod: true, player_mod: { haircut: true, drop_shoes: true, drop_pants: true }, zombie_mod: { outfit: true } };

// Für den Effekt-Editor im Dashboard (rechnet dieselbe Klasse im Browser)
export const RISK_TABLES = { kind: KIND_RISK, block: BLOCK_RISK, noUndo: NO_UNDO };

export function blockRisk(game) {
  const cmd = game?.cmd, kind = game?.args?.kind;
  const risk = KIND_RISK[cmd]?.[kind] || BLOCK_RISK[cmd] || 'expires';
  const nu = NO_UNDO[cmd];
  return { risk, undo: !(nu === true || (nu && nu[kind])) };
}

// Für einen ganzen Effekt (Kombi und Zufallstopf: das Schlimmste zählt)
export function effectRisk(eff) {
  if (!eff) return { risk: 'harmless', undo: true };
  if (eff.shield) return { risk: 'harmless', undo: true };
  const steps = gameSteps(eff).map((s) => blockRisk(s.game));
  if (!steps.length) return { risk: 'harmless', undo: true };
  return { risk: RISKS[Math.max(...steps.map((s) => RISKS.indexOf(s.risk)))], undo: steps.every((s) => s.undo) };
}

// Druck-Effekt im Sinne von "Tod nach Chaos-Effekt": was die Figur wirklich in Gefahr bringen kann
// (Zombies, Anlocken, Feuer, Schaden, Hardcore). "Hose fallen lassen" oder eine Frisur zählen nicht.
const LURES = { noise: true, helicopter: true, world_mod: { alarm: true, windows_break: true, tvs: true }, mishap: { shout: true }, player_mod: { shout_loop: true, cough: true } };
export function isPressureStep(game) {
  if (!game?.cmd) return false;
  if (blockRisk(game).risk === 'critical') return true;
  const l = LURES[game.cmd];
  return l === true || !!(l && l[game.args?.kind]);
}
