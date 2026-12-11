// Project Zomboid: die erlaubten Bausteine (Gegenstück zu CCEffects.lua) und das Balance-Modell.
// Ein Zomboid-Effekt ist genau ein Baustein mit Werten: { game: { cmd, args }, durationMs }.
// Nur was hier steht, kann ausgelöst werden - auch die KI baut nur daraus.

// Grenzen je Baustein (die Mod begrenzt noch einmal selbst)
const STATS = ['HUNGER', 'THIRST', 'FATIGUE', 'PANIC', 'STRESS', 'BOREDOM', 'UNHAPPINESS', 'PAIN', 'ENDURANCE', 'WETNESS',
  'INTOXICATION', 'SICKNESS', 'FOOD_SICKNESS', 'ANGER', 'DISCOMFORT', 'NICOTINE_WITHDRAWAL'];
export const PZ_PERKS = ['Woodwork', 'Aiming', 'Reloading', 'Axe', 'Blunt', 'SmallBlunt', 'LongBlade', 'ShortBlade', 'Spear', 'Maintenance', 'Cooking',
  'Farming', 'Doctor', 'Electricity', 'MetalWelding', 'Mechanics', 'Tailoring', 'Fishing', 'Trapping', 'PlantScavenging', 'Sprinting', 'Lightfoot', 'Nimble', 'Sneak', 'Fitness', 'Strength'];
// since: ab welcher Mod-Version es den Baustein gibt (ältere Mod -> Effekt wird sichtbar abgeschaltet)
export const PZ_BLOCKS = {
  give: { label: 'Gegenstand schenken', args: { items: 'items', count: [1, 10], name: 'text60', text: 'text80' } },
  stat: { label: 'Wert ändern (Hunger, Müdigkeit, Panik …)', args: { stat: STATS, delta: [-1, 1], stat2: STATS, delta2: [-1, 1], text: 'text80', good: 'bool' } },
  heal: { label: 'Erste Hilfe', args: { health: [0, 40], text: 'text80' } },
  injury: { label: 'Leichter Kratzer', args: { text: 'text80' }, pressure: true },
  noise: { label: 'Lärm (lockt Zombies an)', args: { radius: [5, 60], volume: [10, 100], away: [0, 60], sound: 'names', text: 'text80' }, pressure: true },
  zombies: { label: 'Zombies', args: { count: [1, 30], minDist: [6, 40], maxDist: [8, 50], form: ['behind', 'around', 'two_sides', 'building'], outfit: 'text40', behind: 'bool', hunt: 'bool', crawler: 'bool', sitting: 'bool', sprinter: 'bool', sound: 'names', text: 'text80' }, pressure: true },
  message: { label: 'Nachricht im Spiel', args: { text: 'text80', good: 'bool' } },
  last_chance: { label: 'Letzte Chance (Wellen statt Sofort-Tod)', args: { waves: [1, 6], perWave: [1, 12], waveSec: [8, 60], text: 'text80' }, pressure: true },
  time: { label: 'Uhrzeit', args: { hour: [0, 23.9], text: 'text80', good: 'bool' }, since: '1.2.0' },
  weather: { label: 'Wetter', args: { kind: ['storm', 'blizzard', 'tropical', 'rain', 'clear', 'lightning', 'fog', 'heat', 'cold'], hours: [0.5, 24], strength: [0.1, 1], temp: [-30, 45], seconds: [30, 1800], text: 'text80', good: 'bool' }, since: '1.2.0' },
  sickness: { label: 'Krankheit (Erkältung, Niesen, Fake-Biss, Heilung)', args: { kind: ['cold', 'sneeze', 'fake_bite', 'cure'], strength: [10, 100], seconds: [30, 900], text: 'text80' }, pressure: true, since: '1.2.0' },
  helicopter: { label: 'Hubschrauber', args: { text: 'text80' }, pressure: true, since: '1.2.0' },
  mishap: { label: 'Missgeschick', args: { kind: ['drop', 'trip', 'battery', 'blunt', 'sleep', 'shout'], keep: [0.1, 0.9], text: 'text80' }, pressure: true, since: '1.2.0' },
  surgery: { label: 'Feldchirurg', args: { health: [0, 40], text: 'text80' }, since: '1.2.0' },
  xp: { label: 'Lehrstunde (Erfahrung)', args: { perk: PZ_PERKS, amount: [5, 500], text: 'text80' }, since: '1.2.0' },
  fire: { label: 'Feuer in sicherem Abstand', args: { dist: [8, 25], life: [60, 1000], text: 'text80' }, pressure: true, since: '1.2.0' },
  vehicle: { label: 'Fahrzeug in der Nähe', args: { cars: 'items', fuel: [0, 1], text: 'text80' }, since: '1.2.0' },
  airdrop: { label: 'Versorgungsabwurf', args: { items: 'items', dist: [3, 20], sound: 'names', name: 'text60', text: 'text80' }, since: '1.2.0' }, // name: Spenderspur ("{user}s Vorräte", ab Mod 1.4.1)
  hardcore: { label: 'Hardcore: echter Biss oder Tod', args: { kind: ['bite', 'death'], text: 'text80' }, hardcore: true, since: '1.2.0' },
  // ab Mod 1.4.0 (Ideen teils nach der Chaos Mod von clixff, MIT): Zombies, Figur, Umgebung, Fahrzeug
  // pinata, slowmo, knockdown, sprint ab Mod 1.7.0
  zombie_mod: { label: 'Zombies beeinflussen', args: { kind: ['freeze', 'flee', 'one_hp', 'drop_food', 'outfit', 'smell', 'hivemind', 'hydra', 'rain', 'pinata', 'slowmo', 'knockdown', 'sprint'], seconds: [5, 600], radius: [5, 60], max: [1, 30], count: [1, 15], look: ['Police', 'skeleton', 'naked', 'Clown', 'Fireman', 'Doctor'], items: 'items', text: 'text80' }, pressure: true, since: '1.4.0' },
  // invisible, invincible, weapon_swap, butterfingers, stomp ab Mod 1.7.0
  player_mod: { label: 'Die Figur', args: { kind: ['endurance', 'knockback', 'repair', 'bandage_all', 'haircut', 'tips', 'mirror', 'move_or_bleed', 'shout_loop', 'cough', 'no_sprint', 'sneak', 'drop_shoes', 'drop_pants', 'drop_gloves', 'drop_watch', 'drop_hat', 'invisible', 'invincible', 'weapon_swap', 'butterfingers', 'stomp'], seconds: [5, 600], damage: [0.5, 4], every: [2, 20], lines: 'lines', items: 'items', name: 'text60', text: 'text80' }, pressure: true, since: '1.4.0' },
  // fireworks, glass ab Mod 1.7.0
  world_mod: { label: 'Umgebung', args: { kind: ['unlock_doors', 'campfire', 'tvs', 'windows_break', 'open_doors', 'lights_off', 'alarm', 'fireworks', 'glass'], radius: [3, 25], max: [1, 30], sound: 'names', text: 'text80' }, pressure: true, since: '1.4.0' },
  // refuel, engine ab Mod 1.6.0; repair, alarm ab Mod 1.7.0
  vehicle_mod: { label: 'Fahrzeug', args: { kind: ['keys', 'flat_tire', 'empty_tank', 'refuel', 'engine', 'repair', 'alarm'], fuel: [0.2, 1], damage: [5, 35], text: 'text80' }, pressure: true, since: '1.4.0' },
  // ab Mod 1.7.0: eigene Erfindungen (Feuerring, Mutprobe) und Ideen nach der Chaos Mod (Versetzen, Gegenstandsregen)
  fire_ring: { label: 'Feuerring (überleben)', args: { radius: [4, 12], seconds: [30, 600], shrink: 'bool', minRadius: [3, 8], zombies: [0, 20], text: 'text80' }, pressure: true, since: '1.7.0' },
  challenge: { label: 'Mutprobe (Ziel in der Zeit)', args: { kind: ['kills', 'pacifist', 'quiet'], goal: [1, 50], seconds: [15, 300], items: 'items', name: 'text60', rewardHeal: [0, 30], penalty: ['none', 'noise', 'panic'], text: 'text80' }, pressure: true, since: '1.7.0' },
  warp: { label: 'Versetzen (Sprung, Zurückspulen)', args: { kind: ['hop', 'rewind'], minDist: [5, 30], maxDist: [6, 40], seconds: [5, 120], escape: 'bool', text: 'text80' }, pressure: true, since: '1.7.0' },
  item_rain: { label: 'Gegenstandsregen', args: { items: 'items', count: [1, 30], radius: [2, 10], seconds: [2, 60], name: 'text60', sound: 'names', text: 'text80' }, since: '1.7.0' },
};

// Kann die installierte Mod diesen Baustein? (Mod meldet ihre Bausteine im Herzschlag; ältere Mods nur ihre Version)
export function modSupports(cmd, mod = {}) {
  if (Array.isArray(mod.blocks)) return mod.blocks.includes(cmd);
  const since = PZ_BLOCKS[cmd]?.since;
  if (!since || !mod.version) return true;
  const v = (x) => String(x).split('.').map(Number);
  const [a, b] = [v(mod.version), v(since)];
  for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); }
  return true;
}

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
    } else if (rule === 'names') {
      if (!Array.isArray(v) || !v.length || v.length > 4 || v.some((t) => typeof t !== 'string' || !/^[A-Za-z0-9_]{1,40}$/.test(t))) return `"${k}": 1 bis 4 Sound-Namen aus Buchstaben, Ziffern und _`;
    } else if (rule === 'lines') {
      if (!Array.isArray(v) || !v.length || v.length > 12 || v.some((t) => typeof t !== 'string' || !t.trim() || t.length > 80)) return `"${k}": 1 bis 12 Texte mit je höchstens 80 Zeichen`;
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
  if (g.cmd === 'stat' && (args.stat2 !== undefined) !== (args.delta2 !== undefined)) return 'zweiter Wert braucht "stat2" und "delta2"';
  if (g.cmd === 'player_mod' && args.kind === 'tips' && !args.lines) return 'Tipps brauchen "lines"';
  for (const need of [['weather', 'kind'], ['sickness', 'kind'], ['mishap', 'kind'], ['xp', 'perk'], ['hardcore', 'kind'], ['time', 'hour'], ['airdrop', 'items'], ['zombie_mod', 'kind'], ['player_mod', 'kind'], ['world_mod', 'kind'], ['vehicle_mod', 'kind'], ['challenge', 'kind'], ['warp', 'kind'], ['item_rain', 'items']]) {
    if (g.cmd === need[0] && args[need[1]] === undefined) return `Baustein "${need[0]}" braucht "${need[1]}"`;
  }
  if (eff.durationMs !== undefined && (!Number.isInteger(eff.durationMs) || eff.durationMs < 0 || eff.durationMs > 600000)) return '"effect.durationMs" muss zwischen 0 und 600000 liegen';
  return null;
}

// Werte, die ChaosCore beim Ausführen ergänzt (Balance). Zombie-Anzahlen werden skaliert.
// mercy false = Gnadenregel aus (Einstellung „Schonung“): die Mod schont dann nicht bei wenig Leben oder vielen
// Zombies in der Nähe. Die Zombie-Obergrenze bleibt (Leistung).
export function withBalance(cmd, args, balanceId = 'balanced', { mercy = true } = {}) {
  const b = PZ_BALANCE[balanceId] || PZ_BALANCE.balanced;
  const out = { ...args };
  if (PZ_BLOCKS[cmd]?.pressure) Object.assign(out, { maxActive: b.maxActive, mercyHp: b.mercyHp, mercyNear: b.mercyNear });
  if (PZ_BLOCKS[cmd]?.pressure && mercy === false) out.noMercy = true;
  if (cmd === 'zombies' && out.count) out.count = Math.max(1, Math.min(30, Math.round(out.count * b.scale)));
  if (cmd === 'last_chance' && out.perWave) out.perWave = Math.max(1, Math.min(12, Math.round(out.perWave * b.scale)));
  return out;
}

// Alle Gegenstände, die die Aktionen brauchen (für die Prüfung in der Mod)
export function itemsOfActions(...lists) {
  const out = [];
  for (const l of lists) for (const a of l || []) {
    const e = a.effect || {};
    const games = e.game ? [e.game] : [...(e.combo || []).flatMap((s) => (s.else?.game ? [s, s.else] : [s])), ...(e.pool || [])].map((s) => s.game);
    for (const g of games) {
      if (g?.cmd === 'give' || g?.cmd === 'airdrop') for (const alts of g.args?.items || []) out.push(Array.isArray(alts) ? alts : [alts]);
    }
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
const STAT_DE = { HUNGER: 'Hunger', THIRST: 'Durst', FATIGUE: 'Müdigkeit', PANIC: 'Panik', STRESS: 'Stress', BOREDOM: 'Langeweile', UNHAPPINESS: 'Traurigkeit', PAIN: 'Schmerz', ENDURANCE: 'Ausdauer', WETNESS: 'Nässe',
  INTOXICATION: 'Rausch', SICKNESS: 'Krankheit', FOOD_SICKNESS: 'Übelkeit', ANGER: 'Wut', DISCOMFORT: 'Unbehagen', NICOTINE_WITHDRAWAL: 'Nikotin-Entzug' };
const STAT_EN = { HUNGER: 'hunger', THIRST: 'thirst', FATIGUE: 'fatigue', PANIC: 'panic', STRESS: 'stress', BOREDOM: 'boredom', UNHAPPINESS: 'unhappiness', PAIN: 'pain', ENDURANCE: 'endurance', WETNESS: 'wetness',
  INTOXICATION: 'intoxication', SICKNESS: 'sickness', FOOD_SICKNESS: 'nausea', ANGER: 'anger', DISCOMFORT: 'discomfort', NICOTINE_WITHDRAWAL: 'nicotine withdrawal' };
const hh = (h) => { const x = Number(h) || 0; return `${String(Math.floor(x)).padStart(2, '0')}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`; };
const WEATHER_DE = { storm: (a) => `Gewitter für ${a.hours || 2} Spielstunden.`, blizzard: (a) => `Blizzard für ${a.hours || 2} Spielstunden, es wird eiskalt.`, tropical: (a) => `Tropensturm für ${a.hours || 2} Spielstunden.`,
  rain: () => 'Es beginnt zu regnen.', clear: () => 'Sturm, Regen und Nebel enden.', lightning: () => 'Ein Blitz schlägt in der Nähe ein.',
  fog: (a) => `Dichter Nebel für ${Math.round((a.seconds || 300) / 60)} Minuten.`, heat: (a) => `${a.temp ?? 38} °C für ${Math.round((a.seconds || 300) / 60)} Minuten.`, cold: (a) => `${a.temp ?? -15} °C für ${Math.round((a.seconds || 300) / 60)} Minuten.` };
const WEATHER_EN = { storm: (a) => `A thunderstorm for ${a.hours || 2} game hours.`, blizzard: (a) => `A blizzard for ${a.hours || 2} game hours, freezing cold.`, tropical: (a) => `A tropical storm for ${a.hours || 2} game hours.`,
  rain: () => 'It starts to rain.', clear: () => 'Storm, rain and fog end.', lightning: () => 'Lightning strikes nearby.',
  fog: (a) => `Thick fog for ${Math.round((a.seconds || 300) / 60)} minutes.`, heat: (a) => `${a.temp ?? 38} °C for ${Math.round((a.seconds || 300) / 60)} minutes.`, cold: (a) => `${a.temp ?? -15} °C for ${Math.round((a.seconds || 300) / 60)} minutes.` };
const SICK_DE = { cold: () => 'Erkältung mit Niesen und Husten (Gnadenregel).', sneeze: () => 'Die Figur niest sofort – laut.', cure: () => 'Erkältung und Infektionsangst verschwinden.',
  fake_bite: (a) => `Bisswunde OHNE Infektion und Infektionsangst; nach ${Math.round((a.seconds || 240) / 60)} Minuten Entwarnung.` };
const SICK_EN = { cold: () => 'A cold with sneezing and coughing (mercy rule).', sneeze: () => 'The character sneezes right now – loudly.', cure: () => 'Cold and infection fear go away.',
  fake_bite: (a) => `A bite wound WITHOUT infection plus infection fear; all clear after ${Math.round((a.seconds || 240) / 60)} minutes.` };
const MISHAP_DE = { drop: () => 'Die Waffe fällt aus der Hand.', trip: () => 'Die Figur stolpert (nicht mit Zombies direkt daneben).', battery: () => 'Taschenlampen sind leer.',
  blunt: (a) => `Die Waffe in der Hand verliert ${Math.round((1 - (a.keep ?? 0.5)) * 100)} % ihres Zustands.`, sleep: () => 'Die Figur schläft kurz ein (nur ohne Zombies in 20 Feldern).', shout: (a) => `Die Figur ruft „${a.text || 'HIER BIN ICH!'}“ – laut.` };
const MISHAP_EN = { drop: () => 'The weapon drops from the hand.', trip: () => 'The character stumbles (not with zombies right next to it).', battery: () => 'Flashlights are dead.',
  blunt: (a) => `The weapon in hand loses ${Math.round((1 - (a.keep ?? 0.5)) * 100)} % of its condition.`, sleep: () => 'The character dozes off (only without zombies within 20 tiles).', shout: (a) => `The character shouts “${a.text || 'OVER HERE!'}” – loudly.` };
const sec = (a, d) => { const s = a.seconds || d; return s >= 120 && s % 60 === 0 ? `${s / 60} Min.` : `${s} s`; };
const secEn = (a, d) => { const s = a.seconds || d; return s >= 120 && s % 60 === 0 ? `${s / 60} min` : `${s} s`; };
const ZM_DE = { freeze: (a) => `${sec(a, 30)} lang stehen alle Zombies im Umkreis von ${a.radius || 30} Feldern still.`, flee: (a) => `Zombies im Umkreis von ${a.radius || 30} Feldern drehen ab und laufen weg.`,
  one_hp: (a) => `${sec(a, 30)} lang fällt jeder Zombie nach einem Treffer.`, drop_food: (a) => `${sec(a, 30)} lang lassen erledigte Zombies Essen fallen.`,
  outfit: (a) => ({ skeleton: 'Zombies in der Nähe werden zu Skeletten.', naked: 'Zombies in der Nähe stehen ohne Kleidung da.' }[a.look] || `Zombies in der Nähe tragen ${a.look || 'Police'}-Kleidung.`),
  smell: (a) => `${sec(a, 30)} lang kommen alle Zombies im Umkreis von ${a.radius || 30} Feldern gezielt auf dich zu (Gnadenregel).`,
  hivemind: (a) => `${sec(a, 30)} lang: Sieht dich ein Zombie, wissen es alle im Umkreis von ${a.radius || 30} Feldern (Gnadenregel).`,
  hydra: (a) => `${sec(a, 30)} lang kommt jeder erledigte Zombie als Klon zurück, höchstens ${a.max || 12} (Gnadenregel).`,
  rain: (a) => `${a.count || 8} Zombies tauchen über ${sec(a, 30)} nach und nach um dich herum auf (Gnadenregel).`,
  pinata: (a) => `${sec(a, 30)} lang lassen erledigte Zombies etwas fallen${a.items ? ` (${a.items.map((x) => itemName(x, 'de')).join(', ')})` : ''}.`,
  slowmo: (a) => `${sec(a, 30)} lang schlurfen Zombies im Umkreis von ${a.radius || 30} Feldern langsam.`,
  knockdown: (a) => `Alle Zombies im Umkreis von ${a.radius || 30} Feldern fallen um.`,
  sprint: (a) => `${sec(a, 30)} lang rennen Zombies im Umkreis von ${a.radius || 30} Feldern (Gnadenregel).` };
const ZM_EN = { freeze: (a) => `For ${secEn(a, 30)} every zombie within ${a.radius || 30} tiles stands still.`, flee: (a) => `Zombies within ${a.radius || 30} tiles turn and walk away.`,
  one_hp: (a) => `For ${secEn(a, 30)} every zombie drops after one hit.`, drop_food: (a) => `For ${secEn(a, 30)} killed zombies drop food.`,
  outfit: (a) => ({ skeleton: 'Zombies nearby turn into skeletons.', naked: 'Zombies nearby lose their clothes.' }[a.look] || `Zombies nearby wear ${a.look || 'Police'} outfits.`),
  smell: (a) => `For ${secEn(a, 30)} every zombie within ${a.radius || 30} tiles heads straight for you (mercy rule).`,
  hivemind: (a) => `For ${secEn(a, 30)}: if one zombie sees you, all within ${a.radius || 30} tiles know (mercy rule).`,
  hydra: (a) => `For ${secEn(a, 30)} every killed zombie comes back as a clone, at most ${a.max || 12} (mercy rule).`,
  rain: (a) => `${a.count || 8} zombies show up around you over ${secEn(a, 30)} (mercy rule).`,
  pinata: (a) => `For ${secEn(a, 30)} killed zombies drop something${a.items ? ` (${a.items.map((x) => itemName(x, 'en')).join(', ')})` : ''}.`,
  slowmo: (a) => `For ${secEn(a, 30)} zombies within ${a.radius || 30} tiles shamble slowly.`,
  knockdown: (a) => `Every zombie within ${a.radius || 30} tiles falls over.`,
  sprint: (a) => `For ${secEn(a, 30)} zombies within ${a.radius || 30} tiles sprint (mercy rule).` };
const PM_DE = { endurance: (a) => `${sec(a, 30)} lang unendliche Ausdauer.`, knockback: (a) => `${sec(a, 30)} lang werfen deine Treffer Zombies um.`, repair: () => 'Alle Waffen im Inventar werden repariert.',
  bandage_all: () => 'Jede Wunde wird verbunden.', haircut: () => 'Die Figur bekommt eine neue Frisur.', tips: (a) => `${sec(a, 30)} lang gibt die Figur Tipps vom Chat von sich.`,
  mirror: (a) => `${sec(a, 30)} lang trifft jeder deiner Treffer auch dich (Gnadenregel).`, move_or_bleed: (a) => `${sec(a, 20)} lang kostet Stillstehen Leben (Gnadenregel).`,
  shout_loop: (a) => `${sec(a, 30)} lang ruft die Figur immer wieder laut (lockt Zombies).`, cough: (a) => `${sec(a, 30)} lang Hustenanfälle (lockt Zombies).`,
  no_sprint: (a) => `${sec(a, 30)} lang kein Rennen und kein Springen.`, sneak: (a) => `${sec(a, 30)} lang Zwangs-Schleichen.`,
  drop_shoes: () => 'Die Schuhe liegen auf dem Boden, daneben Glasscherben.', drop_pants: () => 'Die Hose liegt auf dem Boden.',
  drop_gloves: () => 'Die Handschuhe liegen auf dem Boden.', drop_watch: () => 'Die Uhr liegt auf dem Boden.', drop_hat: () => 'Mütze oder Helm liegt auf dem Boden.',
  invisible: (a) => `${sec(a, 30)} lang sehen Zombies die Figur nicht (Tarnkappe).`, invincible: (a) => `${sec(a, 20)} lang ist die Figur unverwundbar.`,
  weapon_swap: (a) => `${sec(a, 30)} lang nur mit ${a.items ? itemName(a.items[0], 'de') : 'Bratpfanne'} in der Hand, danach ist die eigene Waffe zurück (Gnadenregel).`,
  butterfingers: (a) => `${sec(a, 30)} lang rutscht die Waffe immer wieder aus der Hand (Gnadenregel).`, stomp: (a) => `${sec(a, 30)} lang ist jeder Schritt laut (lockt Zombies, Gnadenregel).` };
const PM_EN = { endurance: (a) => `Infinite endurance for ${secEn(a, 30)}.`, knockback: (a) => `For ${secEn(a, 30)} your hits knock zombies down.`, repair: () => 'Every weapon in the inventory is repaired.',
  bandage_all: () => 'Every wound gets bandaged.', haircut: () => 'The character gets a new haircut.', tips: (a) => `For ${secEn(a, 30)} the character shares tips from chat.`,
  mirror: (a) => `For ${secEn(a, 30)} each of your hits hurts you too (mercy rule).`, move_or_bleed: (a) => `For ${secEn(a, 20)} standing still costs health (mercy rule).`,
  shout_loop: (a) => `For ${secEn(a, 30)} the character keeps shouting (draws zombies).`, cough: (a) => `Coughing fits for ${secEn(a, 30)} (draws zombies).`,
  no_sprint: (a) => `No running or jumping for ${secEn(a, 30)}.`, sneak: (a) => `Forced sneaking for ${secEn(a, 30)}.`,
  drop_shoes: () => 'The shoes lie on the floor, broken glass next to them.', drop_pants: () => 'The pants lie on the floor.',
  drop_gloves: () => 'The gloves lie on the floor.', drop_watch: () => 'The watch lies on the floor.', drop_hat: () => 'The hat or helmet lies on the floor.',
  invisible: (a) => `For ${secEn(a, 30)} zombies cannot see the character (invisibility cloak).`, invincible: (a) => `The character is invincible for ${secEn(a, 20)}.`,
  weapon_swap: (a) => `For ${secEn(a, 30)} only a ${a.items ? itemName(a.items[0], 'en') : 'frying pan'} in hand, then your own weapon is back (mercy rule).`,
  butterfingers: (a) => `For ${secEn(a, 30)} the weapon keeps slipping out of your hand (mercy rule).`, stomp: (a) => `For ${secEn(a, 30)} every step is loud (draws zombies, mercy rule).` };
const WM_DE = { unlock_doors: (a) => `Türen im Umkreis von ${a.radius || 15} Feldern sind aufgeschlossen.`, campfire: () => 'Ein brennendes Lagerfeuer neben dir (nur draußen).',
  tvs: (a) => `Fernseher und Radios im Umkreis von ${a.radius || 15} Feldern gehen laut an.`, windows_break: (a) => `Fenster im Umkreis von ${a.radius || 15} Feldern zerbrechen – laut.`,
  open_doors: (a) => `Türen und Fenster im Umkreis von ${a.radius || 15} Feldern gehen auf.`, lights_off: (a) => `Lampen im Umkreis von ${a.radius || 15} Feldern gehen aus.`, alarm: () => 'Die Alarmanlage des nächsten Hauses geht los.',
  fireworks: (a) => `${a.max || 6} Raketen knallen ${a.radius || 20} Felder entfernt und locken Zombies von dir weg.`, glass: (a) => `Bis zu ${a.max || 8} Felder um dich liegen voller Glasscherben (Gnadenregel).` };
const WM_EN = { unlock_doors: (a) => `Doors within ${a.radius || 15} tiles are unlocked.`, campfire: () => 'A burning campfire next to you (outdoors only).',
  tvs: (a) => `TVs and radios within ${a.radius || 15} tiles turn on loudly.`, windows_break: (a) => `Windows within ${a.radius || 15} tiles shatter – loudly.`,
  open_doors: (a) => `Doors and windows within ${a.radius || 15} tiles swing open.`, lights_off: (a) => `Lights within ${a.radius || 15} tiles go out.`, alarm: () => 'The nearest house alarm goes off.',
  fireworks: (a) => `${a.max || 6} rockets bang ${a.radius || 20} tiles away and draw zombies away from you.`, glass: (a) => `Up to ${a.max || 8} tiles around you are covered in broken glass (mercy rule).` };
const VM_DE = { keys: () => 'Schlüssel für bis zu 3 Autos in der Nähe.', flat_tire: () => 'Ein Reifen deines Autos (oder des nächsten) ist platt.', empty_tank: () => 'Der Tank deines Autos (oder des nächsten) ist leer.',
  refuel: (a) => `Der Tank deines Autos (oder des nächsten) wird zu ${Math.round((a.fuel ?? 1) * 100)} % gefüllt.`, engine: (a) => `Der Motor deines Autos (oder des nächsten) verliert ${a.damage || 35} Punkte Zustand (nie unter 10).`,
  repair: () => 'Boxenstopp: Alle Teile deines Autos (oder des nächsten) sind wieder heil.', alarm: () => 'Die Alarmanlage deines Autos (oder des nächsten) geht los (Gnadenregel).' };
const VM_EN = { keys: () => 'Keys for up to 3 cars nearby.', flat_tire: () => 'A tire of your car (or the nearest) is flat.', empty_tank: () => 'The tank of your car (or the nearest) is empty.',
  refuel: (a) => `The tank of your car (or the nearest) is filled to ${Math.round((a.fuel ?? 1) * 100)} %.`, engine: (a) => `The engine of your car (or the nearest) loses ${a.damage || 35} condition points (never below 10).`,
  repair: () => 'Pit stop: every part of your car (or the nearest) is fixed.', alarm: () => 'The alarm of your car (or the nearest) goes off (mercy rule).' };
// Lesbare Namen für Gegenstände in Effekt-Texten (Chat, Dashboard, Zuschauer-Seite) statt Spiel-IDs wie "TinnedBeans".
// Unbekannte IDs werden aus der Schreibweise abgeleitet ("BaseballBat_Nails" -> "Baseball Bat Nails").
export const ITEM_NAMES = {
  Bandage: ['Verband', 'bandage'], Bandaid: ['Pflaster', 'adhesive bandage'], TinnedBeans: ['Dose Bohnen', 'tin of beans'],
  TinnedSoup: ['Dose Suppe', 'tin of soup'], CannedCorn: ['Dose Mais', 'can of corn'], HandTorch: ['Taschenlampe', 'flashlight'],
  Torch: ['Taschenlampe', 'flashlight'], Flashlight: ['Taschenlampe', 'flashlight'], BaseballBat: ['Baseballschläger', 'baseball bat'],
  BaseballBat_Nails: ['Nagel-Baseballschläger', 'nailed baseball bat'], PetrolCan: ['Benzinkanister', 'gas can'], JerryCan: ['Benzinkanister', 'jerry can'],
  Bag_BigHikingBag: ['großer Wanderrucksack', 'big hiking bag'], Bag_NormalHikingBag: ['Wanderrucksack', 'hiking bag'], Bag_Schoolbag: ['Schulrucksack', 'school bag'],
  Hammer: ['Hammer', 'hammer'], Saw: ['Säge', 'saw'], NailsBox: ['Schachtel Nägel', 'box of nails'], Nails: ['Nägel', 'nails'],
  Axe: ['Axt', 'axe'], WoodAxe: ['Holzfälleraxt', 'wood axe'], WaterBottleFull: ['Flasche Wasser', 'bottle of water'], WaterBottle: ['Wasserflasche', 'water bottle'],
  Pills: ['Schmerztabletten', 'painkillers'], PillsBeta: ['Betablocker', 'beta blockers'],
  Battery: ['Batterie', 'battery'], Crisps: ['Tüte Chips', 'bag of crisps'], Crisps2: ['Tüte Chips', 'bag of crisps'], Sledgehammer: ['Vorschlaghammer', 'sledgehammer'],
  Plank: ['Brett', 'plank'], Dogfood: ['Dose Hundefutter', 'can of dog food'],
  Screwdriver: ['Schraubenzieher', 'screwdriver'], GardenSaw: ['Gartensäge', 'garden saw'], HotdogPack: ['Packung Hotdogs', 'pack of hot dogs'],
  BeerCanPack: ['Sixpack Bier', 'six-pack of beer'], FishingRod: ['Angel', 'fishing rod'], Maggots: ['Maden', 'maggots'], SpearCrafted: ['Speer', 'spear'],
  Stone2: ['Stein', 'stone'], RippedSheets: ['Stoffstreifen', 'ripped sheets'], Katana: ['Katana', 'katana'], Spoon: ['Löffel', 'spoon'],
  Bag_ALICEpack: ['Militärrucksack', 'military backpack'], Molotov: ['Molotow-Cocktail', 'Molotov cocktail'], Lighter: ['Feuerzeug', 'lighter'],
  Bullets9mmBox: ['Schachtel 9-mm-Patronen', 'box of 9 mm rounds'], ShotgunShellsBox: ['Schachtel Schrot', 'box of shotgun shells'],
  FirstAidKit: ['Erste-Hilfe-Set', 'first aid kit'], Antibiotics: ['Antibiotika', 'antibiotics'], Splint: ['Schiene', 'splint'],
  PillsVitamins: ['Vitamine', 'vitamins'], AlcoholWipes: ['Alkoholtücher', 'alcohol wipes'], Vest_BulletArmy: ['Schutzweste', 'armored vest'],
  Shoes_ArmyBoots: ['Armeestiefel', 'army boots'], CannedPotato2: ['Dose Kartoffeln', 'can of potatoes'],
  Pan: ['Bratpfanne', 'frying pan'], RollingPin: ['Nudelholz', 'rolling pin'], ToiletPaper: ['Klopapier', 'toilet paper'], Money: ['Geldbündel', 'money'],
  Chocolate: ['Schokolade', 'chocolate'], Apple: ['Apfel', 'apple'], Banana: ['Banane', 'banana'], Pop: ['Limo', 'soda'], Plunger: ['Pümpel', 'plunger'],
};
export function itemDisplay(id, locale = 'de') {
  const key = String(id || '').replace(/^Base\./, '');
  const known = ITEM_NAMES[key];
  if (known) return known[locale === 'en' ? 1 : 0];
  return key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
}
const itemName = (alts, locale) => itemDisplay(Array.isArray(alts) ? alts[0] : alts, locale);
export function describeGameEffect(eff, locale = 'de') {
  const en = locale === 'en';
  const g = eff?.game || {};
  const a = g.args || {};
  const named = a.name ? (en ? ` named "${a.name.replace('{user}', '<viewer>')}"` : ` mit Namen „${a.name.replace('{user}', '<Zuschauer>')}“`) : '';
  switch (g.cmd) {
    case 'give': return en ? `Gives ${a.count || 1}× ${(a.items || []).map((x) => itemName(x, locale)).join(', ')}${named}.` : `Schenkt ${a.count || 1}× ${(a.items || []).map((x) => itemName(x, locale)).join(', ')}${named}.`;
    case 'stat': {
      const one = (st, d) => { const pct = Math.round(Math.abs(d || 0) * 100); const up = (d || 0) > 0; return en ? `${up ? 'raises' : 'lowers'} ${STAT_EN[st] || st} by ${pct}` : `${STAT_DE[st] || st} ${up ? 'steigt' : 'sinkt'} um ${pct}`; };
      const t = one(a.stat, a.delta) + (a.stat2 ? (en ? ', ' : ', ') + one(a.stat2, a.delta2) : '');
      return (en ? t.charAt(0).toUpperCase() + t.slice(1) : t) + (en ? ' (scale 0–100).' : ' (Skala 0–100).');
    }
    case 'heal': return en ? 'Stops bleeding, a little health, less pain. Does not cure infection.' : 'Stoppt Blutungen, etwas Gesundheit, weniger Schmerz. Heilt keine Infektion.';
    case 'injury': return en ? 'A light scratch on an arm or leg, never infected. Not when health is low (mercy rule).' : 'Leichter Kratzer an Arm oder Bein, nie infiziert. Nicht bei wenig Leben (Gnadenregel).';
    case 'noise': return a.away
      ? (en ? `A loud noise ${a.away} tiles away draws zombies away from you.` : `Lauter Lärm ${a.away} Felder entfernt lockt Zombies von dir weg.`)
      : (en ? `A loud noise (radius ${a.radius || 25}) draws zombies${a.sound ? ', with sound' : ''}.` : `Lauter Lärm (Umkreis ${a.radius || 25} Felder) lockt Zombies an${a.sound ? ', mit Geräusch' : ''}.`);
    case 'zombies': {
      const kind = a.crawler ? (en ? 'crawling ' : 'kriechende ') : a.sitting ? (en ? 'sitting ' : 'sitzende ') : a.sprinter ? (en ? 'sprinting ' : 'rennende ') : '';
      const where = { around: en ? 'around you' : 'um dich herum', two_sides: en ? 'from two sides' : 'von zwei Seiten', building: en ? 'in the next building' : 'im nächsten Gebäude' }[a.form]
        || (a.behind === false ? (en ? 'around you' : 'um dich herum') : (en ? 'behind you' : 'hinter dir'));
      const dist = a.form === 'building' ? '' : `, ${a.minDist || 14}–${a.maxDist || 22} ${en ? 'tiles away' : 'Felder entfernt'}`;
      return en ? `${a.count || 3} ${kind}zombies appear ${where}${dist} (scaled by balance, capped, mercy rule).` : `${a.count || 3} ${kind}Zombies erscheinen ${where}${dist} (nach Balance skaliert, mit Obergrenze und Gnadenregel).`;
    }
    case 'message': return en ? 'Shows a message on your character.' : 'Zeigt eine Nachricht an deiner Spielfigur.';
    case 'last_chance': return en ? `Instead of instant death: panic, then ${a.waves || 3} waves of ${a.perWave || 4} zombies every ${a.waveSec || 20} s from changing directions.` : `Statt Sofort-Tod: Panik, dann ${a.waves || 3} Wellen à ${a.perWave || 4} Zombies alle ${a.waveSec || 20} s aus wechselnden Richtungen.`;
    case 'time': return en ? `The clock jumps to ${hh(a.hour)}.` : `Die Uhr springt auf ${hh(a.hour)} Uhr.`;
    case 'weather': return (en ? WEATHER_EN : WEATHER_DE)[a.kind]?.(a) || (en ? 'Changes the weather.' : 'Ändert das Wetter.');
    case 'sickness': return (en ? SICK_EN : SICK_DE)[a.kind]?.(a) || '';
    case 'helicopter': return en ? 'The helicopter event flies over you and drags zombies along.' : 'Das Hubschrauber-Ereignis fliegt über dich und zieht Zombies hinter sich her.';
    case 'mishap': return (en ? MISHAP_EN : MISHAP_DE)[a.kind]?.(a) || '';
    case 'surgery': return en ? 'Bandages every wound, splints fractures, removes bullets, stops bleeding. Does not cure infection.' : 'Verbindet alle Wunden, schient Brüche, entfernt Kugeln, stoppt Blutungen. Heilt keine Infektion.';
    case 'xp': return en ? `${a.amount || 50} experience in ${a.perk}.` : `${a.amount || 50} Erfahrung in ${a.perk}.`;
    case 'fire': return en ? `A fire ${a.dist || 12} tiles away, outdoors, never on you or in a building.` : `Feuer ${a.dist || 12} Felder entfernt, draußen, nie an dir oder in einem Gebäude.`;
    case 'vehicle': return en ? `A car (${(a.cars || []).map((x) => itemName(x, locale)).join(' / ')}) with ${Math.round((a.fuel ?? 0.3) * 100)} % fuel appears nearby.` : `Ein Auto (${(a.cars || []).map((x) => itemName(x, locale)).join(' / ')}) mit ${Math.round((a.fuel ?? 0.3) * 100)} % Tank steht in der Nähe.`;
    case 'airdrop': return en ? `${(a.items || []).length} items land ${a.dist || 7} tiles away.` : `${(a.items || []).length} Gegenstände landen ${a.dist || 7} Felder entfernt.`;
    case 'zombie_mod': return (en ? ZM_EN : ZM_DE)[a.kind]?.(a) || '';
    case 'player_mod': return (en ? PM_EN : PM_DE)[a.kind]?.(a) || '';
    case 'world_mod': return (en ? WM_EN : WM_DE)[a.kind]?.(a) || '';
    case 'vehicle_mod': return (en ? VM_EN : VM_DE)[a.kind]?.(a) || '';
    case 'fire_ring': {
      const s = a.seconds || 120;
      const t = s >= 120 && s % 60 === 0 ? (en ? `${s / 60} min` : `${s / 60} Min.`) : `${s} s`;
      const shrink = a.shrink ? (en ? `, shrinking to ${a.minRadius || 3}` : `, schrumpft bis ${a.minRadius || 3}`) : '';
      const z = a.zombies ? (en ? ` ${a.zombies} zombies come from outside through the flames.` : ` ${a.zombies} Zombies kommen von außen durchs Feuer.`) : '';
      return en ? `A ring of fire (radius ${a.radius || 6}${shrink}) around you for ${t}. Survive! Outdoors only, never near buildings, inside stays safe (mercy rule).${z}`
        : `Ein Feuerring (Radius ${a.radius || 6}${shrink}) um dich für ${t}${t.endsWith('.') ? '' : '.'} Überleben! Nur draußen, nie an Gebäuden, innen bleibt es sicher (Gnadenregel).${z}`;
    }
    case 'challenge': {
      const s = a.seconds || 60;
      const goal = { kills: en ? `kill ${a.goal || 5} zombies in ${s} s` : `${a.goal || 5} Zombies in ${s} s erledigen`, pacifist: en ? `no hits for ${s} s` : `${s} s lang keinen Schlag`, quiet: en ? `no running for ${s} s` : `${s} s lang nicht rennen` }[a.kind] || '';
      const prize = [...(a.items || []).map((x) => itemName(x, locale)), ...(a.rewardHeal ? [en ? `+${a.rewardHeal} health` : `+${a.rewardHeal} Gesundheit`] : [])].join(', ');
      const pen = { noise: en ? 'a loud noise draws zombies (mercy rule)' : 'Lärm lockt Zombies an (Gnadenregel)', panic: en ? 'panic' : 'Panik', none: en ? 'nothing' : 'nichts' }[a.penalty || 'noise'];
      return en ? `Dare: ${goal}. Success: ${prize || 'glory'}. Failure: ${pen}.` : `Mutprobe: ${goal}. Geschafft: ${prize || 'Ruhm'}. Nicht geschafft: ${pen}.`;
    }
    case 'warp': return a.kind === 'rewind'
      ? (en ? `Remembers this spot; after ${a.seconds || 30} s the character is pulled back to it (not in a car).` : `Merkt sich diesen Platz; nach ${a.seconds || 30} s wird die Figur dorthin zurückgezogen (nicht im Auto).`)
      : a.escape
        ? (en ? `Emergency exit: the character jumps ${a.minDist || 6}–${a.maxDist || 15} tiles to a spot without zombies.` : `Notausgang: Die Figur springt ${a.minDist || 6}–${a.maxDist || 15} Felder weit an einen Platz ohne Zombies.`)
        : (en ? `The character jumps ${a.minDist || 6}–${a.maxDist || 15} tiles to a free spot (same floor, never into a locked house, mercy rule).` : `Die Figur springt ${a.minDist || 6}–${a.maxDist || 15} Felder weit an einen freien Platz (gleiche Etage, nie in ein fremdes Haus, Gnadenregel).`);
    case 'item_rain': return en ? `${a.count || 10} items (${(a.items || []).map((x) => itemName(x, locale)).join(', ')}) rain down around you${named}.` : `${a.count || 10} Gegenstände (${(a.items || []).map((x) => itemName(x, locale)).join(', ')}) regnen um dich herum${named}.`;
    case 'hardcore': return a.kind === 'death' ? (en ? 'HARDCORE: the character dies instantly (only if you allowed hardcore).' : 'HARDCORE: Die Figur stirbt sofort (nur, wenn du Hardcore erlaubt hast).') : (en ? 'HARDCORE: a real, infected bite (only if you allowed hardcore).' : 'HARDCORE: ein echter, infizierter Biss (nur, wenn du Hardcore erlaubt hast).');
    default: return en ? 'Game effect via the ChaosCore mod.' : 'Spiel-Effekt über die ChaosCore-Mod.';
  }
}
