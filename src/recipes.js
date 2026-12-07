// Stream-Rezepte: die Stimmung eines Abends mit einem Klick einstellen.
// Ein Rezept setzt nur wenige, bewusst gewählte Stellschrauben, die zusammen bestimmen, wie sich ein Stream
// anfühlt - und nur über die schon geprüften Setter (config-settings.js). Nie verändert ein Rezept:
//   Preise (sonst würden sich Faktoren beim Wechseln aufschaukeln), welche Effekte an sind (Bibliothek und
//   Richtungs-Vorgabe bauen die Twitch-Belohnungen neu auf), Hardcore (nur von Hand) und Sicherheitsregeln.
// Vor dem Anwenden: Sicherung + Merkzettel "vorher" (ein Schritt zurück).

export const LEVERS = {
  // Feld: für welche Spiele, wie man ihn liest, erlaubte Werte
  balance: { games: ['pz'], read: (c) => c.pz?.balance, ok: (v) => ['gentle', 'balanced', 'hard'].includes(v) },
  mercy: { games: ['pz'], read: (c) => c.pz?.mercy !== false, ok: (v) => typeof v === 'boolean' },
  factions: { games: ['pz'], read: (c) => !!c.factions?.enabled, ok: (v) => typeof v === 'boolean' },
  goalKind: { games: ['pz', 'cs2'], read: (c) => c.communityGoal?.kind || 'chaos', ok: (v) => ['chaos', 'together', 'sprint', 'tug'].includes(v) },
  goalWindowMin: { games: ['pz', 'cs2'], read: (c) => c.communityGoal?.windowMin || 10, ok: (v) => Number.isInteger(v) && v >= 1 && v <= 120 },
  maxQueue: { games: ['pz', 'cs2'], read: (c) => c.engine?.maxQueue ?? 3, ok: (v) => Number.isInteger(v) && v >= 1 && v <= 10 },
  autoIdle: { games: ['pz', 'cs2'], read: (c) => !!c.autoIdle?.enabled, ok: (v) => typeof v === 'boolean' },
};

// Mitgelieferte Rezepte. Bewusst wenige - jedes steht für einen klar anderen Abend.
// Gnadenregel bleibt in allen mitgelieferten an; ausschalten geht nur von Hand (oder im eigenen Rezept).
export const BUILTIN = [
  { id: 'cozy', game: 'pz', set: { balance: 'gentle', mercy: true, factions: true, goalKind: 'together', maxQueue: 2, autoIdle: false },
    de: ['Gemütlicher Überlebensabend', 'Sanfte Balance, Helfer gegen Chaos an, das Ziel füllt sich mit jedem neuen Mitspieler. Für Erzähl-Streams und neue Zuschauer.'],
    en: ['Cozy survival evening', 'Gentle balance, helpers against chaos on, the goal fills with every new participant. For story streams and new viewers.'] },
  { id: 'tug', game: 'pz', set: { balance: 'balanced', mercy: true, factions: true, goalKind: 'tug', maxQueue: 3, autoIdle: true },
    de: ['Helfer gegen Chaos', 'Der Chat spielt in zwei Lagern: Wer zuerst sein Ziel erreicht, gewinnt. Auto-Lebendig hält ruhige Phasen in Bewegung.'],
    en: ['Helpers vs. chaos', 'The chat plays in two camps: whoever reaches their goal first wins. Auto-alive keeps quiet phases moving.'] },
  { id: 'night', game: 'pz', set: { balance: 'hard', mercy: true, factions: false, goalKind: 'chaos', maxQueue: 4, autoIdle: true },
    de: ['Chaos-Nacht', 'Harte Balance, längere Warteschlange, jedes Chaos zählt fürs Ziel. Die Gnadenregel bleibt an: Bei wenig Leben oder vielen Zombies wird Chaos ausgesetzt.'],
    en: ['Chaos night', 'Hard balance, longer queue, every chaos counts toward the goal. The mercy rule stays on: with low health or many zombies, chaos is held back.'] },
  { id: 'short', game: 'pz', set: { balance: 'balanced', mercy: true, goalKind: 'sprint', goalWindowMin: 15, maxQueue: 3, autoIdle: true },
    de: ['Kurzer Stream mit Endspurt', 'Das Ziel muss in 15 Minuten erreicht werden, dann beginnt es von vorn. Gut für Streams unter zwei Stunden.'],
    en: ['Short stream with a sprint', 'The goal has to be reached within 15 minutes, then it starts over. Good for streams under two hours.'] },
  { id: 'casual', game: 'cs2', set: { goalKind: 'chaos', maxQueue: 3, autoIdle: true },
    de: ['Lockerer Casual-Abend', 'Jedes Chaos zählt fürs Ziel, Auto-Lebendig hält ruhige Runden in Bewegung.'],
    en: ['Relaxed casual evening', 'Every chaos counts toward the goal, auto-alive keeps quiet rounds moving.'] },
  { id: 'focus', game: 'cs2', set: { goalKind: 'together', maxQueue: 1, autoIdle: false },
    de: ['Konzentriert spielen', 'Höchstens ein Effekt wartet, kein Auto-Lebendig. Das Ziel zählt Mitspieler statt Chaos.'],
    en: ['Focused play', 'At most one effect waits, no auto-alive. The goal counts participants instead of chaos.'] },
  { id: 'party', game: 'cs2', set: { goalKind: 'sprint', goalWindowMin: 10, maxQueue: 5, autoIdle: true },
    de: ['Party mit dem Chat', 'Lange Warteschlange, 10-Minuten-Endspurt fürs Ziel. Für Deathmatch und Spaßrunden.'],
    en: ['Party with the chat', 'Long queue, 10-minute sprint for the goal. For deathmatch and fun rounds.'] },
];

export const MAX_OWN = 12;

export const gameOf = (cfg) => (cfg.game?.profile === 'pz' ? 'pz' : 'cs2');

// Aktueller Stand der Stellschrauben für ein Spiel
export function readLevers(cfg, game = gameOf(cfg)) {
  const out = {};
  for (const [k, l] of Object.entries(LEVERS)) if (l.games.includes(game)) out[k] = l.read(cfg);
  if (out.goalKind !== 'sprint') delete out.goalWindowMin; // spielt nur beim Endspurt eine Rolle
  return out;
}

// Werte prüfen; unbekannte Felder, falsche Werte und Felder anderer Spiele fliegen raus (Fehler statt stiller Annahme)
export function cleanSet(set, game) {
  if (!set || typeof set !== 'object') throw new Error('Rezept ohne Einstellungen.');
  const out = {};
  for (const [k, v] of Object.entries(set)) {
    const l = LEVERS[k];
    if (!l) throw new Error(`Unbekannte Einstellung "${k}".`);
    if (!l.games.includes(game)) continue;
    if (!l.ok(v)) throw new Error(`Ungültiger Wert für "${k}".`);
    out[k] = v;
  }
  if (out.goalKind && out.goalKind !== 'sprint') delete out.goalWindowMin;
  if (!Object.keys(out).length) throw new Error('Rezept ohne Einstellungen für dieses Spiel.');
  return out;
}

// Was würde sich ändern? [{ key, from, to }]
export function recipeChanges(cfg, set, game = gameOf(cfg)) {
  const now = readLevers(cfg, game);
  if (set.goalKind === 'sprint' && now.goalWindowMin === undefined) now.goalWindowMin = LEVERS.goalWindowMin.read(cfg);
  return Object.entries(set).filter(([k, v]) => now[k] !== v).map(([key, to]) => ({ key, from: now[key], to }));
}

// Die Änderungen auf die Setter verteilen (nur, was sich ändert)
export function leverPatches(changes) {
  const v = Object.fromEntries(changes.map((c) => [c.key, c.to]));
  const p = {};
  if ('balance' in v || 'mercy' in v) p.pz = { ...('balance' in v ? { balance: v.balance } : {}), ...('mercy' in v ? { mercy: v.mercy } : {}) };
  if ('factions' in v) p.factions = { enabled: v.factions };
  if ('goalKind' in v || 'goalWindowMin' in v) p.goal = { ...('goalKind' in v ? { kind: v.goalKind } : {}), ...('goalWindowMin' in v ? { windowMin: v.goalWindowMin } : {}) };
  if ('maxQueue' in v) p.queue = { maxQueue: v.maxQueue };
  if ('autoIdle' in v) p.autoIdle = { enabled: v.autoIdle };
  return p;
}

// Welches Rezept passt gerade genau? (für "aktiv"-Markierung; null = eigene Mischung)
export function matchingRecipe(cfg, list, game = gameOf(cfg)) {
  for (const r of list) {
    if (r.game !== game) continue;
    try { if (!recipeChanges(cfg, cleanSet(r.set, game), game).length) return r.id; } catch { /* kaputtes Rezept passt nie */ }
  }
  return null;
}

export function localizedBuiltin(game, locale = 'de') {
  return BUILTIN.filter((r) => r.game === game).map((r) => ({ id: r.id, game: r.game, builtin: true, set: r.set, name: (r[locale] || r.de)[0], desc: (r[locale] || r.de)[1] }));
}

// Eigenes Rezept aus dem aktuellen Stand
export function ownFromCurrent(cfg, name, now = Date.now()) {
  const n = String(name || '').trim().slice(0, 40);
  if (!n) throw new Error('Bitte einen Namen für das Rezept angeben.');
  const game = gameOf(cfg);
  return { id: `own-${now.toString(36)}`, game, name: n, set: readLevers(cfg, game), createdAt: now };
}
