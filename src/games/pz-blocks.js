// Project Zomboid: die erlaubten Bausteine (Gegenstück zu CCEffects.lua) und das Balance-Modell.
// Ein Zomboid-Effekt ist genau ein Baustein mit Werten: { game: { cmd, args }, durationMs }.
// Nur was hier steht, kann ausgelöst werden - auch die KI baut nur daraus.

// Grenzen je Baustein (die Mod begrenzt noch einmal selbst)
export const PZ_BLOCKS = {
  give: { label: 'Gegenstand schenken', args: { items: 'items', count: [1, 10], name: 'text60', text: 'text80' } },
  stat: { label: 'Wert ändern (Hunger, Müdigkeit, Panik …)', args: { stat: ['HUNGER', 'THIRST', 'FATIGUE', 'PANIC', 'STRESS', 'BOREDOM', 'UNHAPPINESS', 'PAIN', 'ENDURANCE', 'WETNESS'], delta: [-1, 1], text: 'text80', good: 'bool' } },
  heal: { label: 'Erste Hilfe', args: { health: [0, 40], text: 'text80' } },
  injury: { label: 'Leichter Kratzer', args: { text: 'text80' }, pressure: true },
  noise: { label: 'Lärm (lockt Zombies an)', args: { radius: [5, 60], volume: [10, 100], text: 'text80' }, pressure: true },
  zombies: { label: 'Zombies hinter dir', args: { count: [1, 30], minDist: [6, 40], maxDist: [8, 50], outfit: 'text40', behind: 'bool', hunt: 'bool', text: 'text80' }, pressure: true },
  message: { label: 'Nachricht im Spiel', args: { text: 'text80', good: 'bool' } },
  last_chance: { label: 'Letzte Chance (Wellen statt Sofort-Tod)', args: { waves: [1, 6], perWave: [1, 12], waveSec: [8, 60], text: 'text80' }, pressure: true },
};

// Balance: Obergrenzen, die ChaosCore jedem Druck-Baustein mitgibt.
//   maxActive: höchstens so viele von ChaosCore erzeugte Zombies gleichzeitig am Leben
//   mercyHp:   unter diesem Leben (0-100) kein neuer Druck (Gnadenregel)
//   mercyNear: ab so vielen Zombies im Umkreis von 15 Kacheln kein neuer Druck
//   scale:     Faktor auf die Zombie-Anzahl
export const PZ_BALANCE = {
  gentle: { maxActive: 12, mercyHp: 50, mercyNear: 8, scale: 0.6 },
  balanced: { maxActive: 25, mercyHp: 35, mercyNear: 12, scale: 1 },
  hard: { maxActive: 45, mercyHp: 20, mercyNear: 20, scale: 1.4 },
};

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Prüft einen Zomboid-Effekt. Gibt einen verständlichen Fehlertext oder null zurück.
export function gameEffectProblem(eff) {
  const g = eff.game;
  if (!isObj(g)) return '"effect.game" muss ein Objekt mit cmd und args sein';
  const block = PZ_BLOCKS[g.cmd];
  if (!block) return `unbekannter Baustein "${g.cmd}" (erlaubt: ${Object.keys(PZ_BLOCKS).join(', ')})`;
  const args = g.args === undefined ? {} : g.args;
  if (!isObj(args)) return '"effect.game.args" muss ein Objekt sein';
  if (JSON.stringify(args).length > 2000) return '"effect.game.args" ist zu groß';
  for (const [k, v] of Object.entries(args)) {
    const rule = block.args[k];
    if (rule === undefined) return `Baustein "${g.cmd}" kennt den Wert "${k}" nicht`;
    if (Array.isArray(rule) && typeof rule[0] === 'number') {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < rule[0] || v > rule[1]) return `"${k}" muss zwischen ${rule[0]} und ${rule[1]} liegen`;
    } else if (Array.isArray(rule)) {
      if (!rule.includes(v)) return `"${k}" muss einer dieser Werte sein: ${rule.join(', ')}`;
    } else if (rule === 'bool') {
      if (typeof v !== 'boolean') return `"${k}" muss wahr oder falsch sein`;
    } else if (rule.startsWith('text')) {
      if (typeof v !== 'string' || v.length > Number(rule.slice(4))) return `"${k}" muss ein Text mit höchstens ${rule.slice(4)} Zeichen sein`;
    } else if (rule === 'items') {
      if (!Array.isArray(v) || !v.length || v.length > 5) return '"items" braucht 1 bis 5 Einträge';
      for (const alts of v) {
        const list = Array.isArray(alts) ? alts : [alts];
        if (!list.length || list.length > 6 || list.some((t) => typeof t !== 'string' || !/^[A-Za-z0-9_]{1,30}\.[A-Za-z0-9_]{1,60}$/.test(t))) return '"items": jeder Eintrag ist ein Gegenstand wie "Base.Axe" (oder eine Liste von Alternativen)';
      }
    }
  }
  if (g.cmd === 'give' && !args.items) return 'Baustein "give" braucht "items"';
  if (g.cmd === 'stat' && (!args.stat || args.delta === undefined)) return 'Baustein "stat" braucht "stat" und "delta"';
  if (eff.durationMs !== undefined && (!Number.isInteger(eff.durationMs) || eff.durationMs < 0 || eff.durationMs > 600000)) return '"effect.durationMs" muss zwischen 0 und 600000 liegen';
  return null;
}

// Werte, die ChaosCore beim Ausführen ergänzt (Balance). Zombie-Anzahlen werden skaliert.
export function withBalance(cmd, args, balanceId = 'balanced') {
  const b = PZ_BALANCE[balanceId] || PZ_BALANCE.balanced;
  const out = { ...args };
  if (PZ_BLOCKS[cmd]?.pressure) Object.assign(out, { maxActive: b.maxActive, mercyHp: b.mercyHp, mercyNear: b.mercyNear });
  if (cmd === 'zombies' && out.count) out.count = Math.max(1, Math.min(30, Math.round(out.count * b.scale)));
  if (cmd === 'last_chance' && out.perWave) out.perWave = Math.max(1, Math.min(12, Math.round(out.perWave * b.scale)));
  return out;
}

// Alle Gegenstände, die die Aktionen brauchen (für die Prüfung in der Mod)
export function itemsOfActions(...lists) {
  const out = [];
  for (const l of lists) for (const a of l || []) {
    const g = a.effect?.game;
    if (g?.cmd === 'give') for (const alts of g.args?.items || []) out.push(Array.isArray(alts) ? alts : [alts]);
  }
  return out;
}

// Verständliche Gründe für abgelehnte Bausteine (Overlay, Protokoll; Punkte/Bits gehen zurück)
export const PZ_REASONS = {
  mercy: 'Gnadenregel: gerade ist es schon eng genug',
  budget: 'Zombie-Obergrenze erreicht',
  item: 'Diesen Gegenstand gibt es in deiner Spielversion nicht',
  busy: 'Gerade nicht möglich',
  stale: 'Zu spät angekommen',
  timeout: 'Project Zomboid hat nicht geantwortet',
  no_player: 'Keine Spielfigur aktiv',
  unknown_block: 'Die Mod kennt diesen Baustein nicht – Mod aktualisieren',
};

// Klartext für Dashboard und Vorschau: was der Effekt im Spiel tut (ohne Balance-Werte).
const STAT_DE = { HUNGER: 'Hunger', THIRST: 'Durst', FATIGUE: 'Müdigkeit', PANIC: 'Panik', STRESS: 'Stress', BOREDOM: 'Langeweile', UNHAPPINESS: 'Traurigkeit', PAIN: 'Schmerz', ENDURANCE: 'Ausdauer', WETNESS: 'Nässe' };
const STAT_EN = { HUNGER: 'hunger', THIRST: 'thirst', FATIGUE: 'fatigue', PANIC: 'panic', STRESS: 'stress', BOREDOM: 'boredom', UNHAPPINESS: 'unhappiness', PAIN: 'pain', ENDURANCE: 'endurance', WETNESS: 'wetness' };
const itemName = (alts) => String((Array.isArray(alts) ? alts[0] : alts) || '').replace(/^Base\./, '');
export function describeGameEffect(eff, locale = 'de') {
  const en = locale === 'en';
  const g = eff?.game || {};
  const a = g.args || {};
  const named = a.name ? (en ? ` named "${a.name.replace('{user}', '<viewer>')}"` : ` mit Namen „${a.name.replace('{user}', '<Zuschauer>')}“`) : '';
  switch (g.cmd) {
    case 'give': return en ? `Gives ${a.count || 1}× ${(a.items || []).map(itemName).join(', ')}${named}.` : `Schenkt ${a.count || 1}× ${(a.items || []).map(itemName).join(', ')}${named}.`;
    case 'stat': { const pct = Math.round(Math.abs(a.delta || 0) * 100); const up = (a.delta || 0) > 0; return en ? `${up ? 'Raises' : 'Lowers'} ${STAT_EN[a.stat] || a.stat} by ${pct} % of its range.` : `${STAT_DE[a.stat] || a.stat} ${up ? 'steigt' : 'sinkt'} um ${pct} % des Bereichs.`; }
    case 'heal': return en ? 'Stops bleeding, a little health, less pain. Does not cure infection.' : 'Stoppt Blutungen, etwas Gesundheit, weniger Schmerz. Heilt keine Infektion.';
    case 'injury': return en ? 'A light scratch on an arm or leg, never infected. Not when health is low (mercy rule).' : 'Leichter Kratzer an Arm oder Bein, nie infiziert. Nicht bei wenig Leben (Gnadenregel).';
    case 'noise': return en ? `A loud noise (radius ${a.radius || 25}) draws zombies.` : `Lauter Lärm (Umkreis ${a.radius || 25} Felder) lockt Zombies an.`;
    case 'zombies': return en ? `${a.count || 3} zombies appear behind you, ${a.minDist || 14}–${a.maxDist || 22} tiles away (scaled by balance, capped, mercy rule).` : `${a.count || 3} Zombies erscheinen hinter dir, ${a.minDist || 14}–${a.maxDist || 22} Felder entfernt (nach Balance skaliert, mit Obergrenze und Gnadenregel).`;
    case 'message': return en ? 'Shows a message on your character.' : 'Zeigt eine Nachricht an deiner Spielfigur.';
    case 'last_chance': return en ? `Instead of instant death: panic, then ${a.waves || 3} waves of ${a.perWave || 4} zombies every ${a.waveSec || 20} s from changing directions.` : `Statt Sofort-Tod: Panik, dann ${a.waves || 3} Wellen à ${a.perWave || 4} Zombies alle ${a.waveSec || 20} s aus wechselnden Richtungen.`;
    default: return en ? 'Game effect via the ChaosCore mod.' : 'Spiel-Effekt über die ChaosCore-Mod.';
  }
}
