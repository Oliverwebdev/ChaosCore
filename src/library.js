// Effekt-Bibliothek und Aufstellungen: viele Effekte (bis ~400) übersichtlich halten, ohne Dauerscrollen.
//   Landkarte    Wirkungsart × Preisstufe; eine Zelle öffnet höchstens ein paar Dutzend Effekte.
//   Aufstellung  benannte Auswahl der eingeschalteten Effekte (Kanalpunkte und Bits), gespeichert in der DB.
//                Optional mit Rotation: feste Effekte + aus einem Vorrat je Stream wechselnde (z. B. 40 + 10).
//   Tauschvorschlag  selten eingelöste eingeschaltete Effekte gegen lange nicht gezeigte aus derselben Zelle.
// Gewechselt wird nur vor dem Stream: Während des Livestreams lehnt die Route das Anwenden ab.
import { gameSteps, effectRisk } from './games/pz-effects.js';

export const TWITCH_LIMIT = 50;
export const MAX_LINEUPS = 30;

// Wirkungsart aus den Bausteinen des Effekts (der erste Baustein entscheidet, Hilfe-Bausteine haben Vorrang)
export const KINDS = [
  ['heal', 'Heilung', 'Healing', ['heal', 'surgery']],
  ['trial', 'Mutproben', 'Dares', ['fire_ring', 'challenge']], // ab Mod 1.7.0: überleben oder schaffen
  ['gifts', 'Geschenke', 'Gifts', ['give', 'airdrop', 'item_rain', 'vehicle', 'vehicle_mod']],
  ['zombies', 'Zombies', 'Zombies', ['zombies', 'zombie_mod', 'noise', 'helicopter', 'last_chance']],
  ['body', 'Körper', 'Body', ['stat', 'sickness', 'injury', 'player_mod', 'mishap']],
  ['world', 'Welt', 'World', ['weather', 'time', 'fire', 'world_mod', 'warp']],
  ['show', 'Show', 'Show', ['message', 'xp']],
];
const BLOCK_KIND_IDS = new Set(KINDS.map((k) => k[0]));
const BLOCK_KIND = Object.fromEntries(KINDS.flatMap(([id, , , blocks]) => blocks.map((b) => [b, id])));

export const TIERS = [
  ['s', 'klein', 'small', 300],
  ['m', 'mittel', 'medium', 800],
  ['l', 'groß', 'large', 2000],
  ['xl', 'riesig', 'huge', Infinity],
];
// Bits liegen in einer anderen Größenordnung (100 Bits ≈ 1 €)
const BITS_TIERS = [100, 500, 2000, Infinity];

export function effectKind(action) {
  if (action?.group && BLOCK_KIND_IDS.has(action.group)) return action.group; // von Hand eingeordnet
  return autoKind(action);
}
// Automatische Einordnung aus den Bausteinen (ohne Handeinordnung)
export function autoKind(action) {
  const eff = action?.effect || {};
  if (eff.shield) return 'heal';
  const steps = gameSteps(eff);
  for (const s of steps) if (BLOCK_KIND[s.game?.cmd] === 'heal') return 'heal';
  for (const s of steps) { const k = BLOCK_KIND[s.game?.cmd]; if (k) return k; }
  return 'show';
}

export function priceTier(cost, kind = 'points') {
  const lim = kind === 'bits' ? BITS_TIERS : TIERS.map((t) => t[3]);
  const i = lim.findIndex((max) => cost <= max);
  return TIERS[i < 0 ? TIERS.length - 1 : i][0];
}

// Landkarte: Zellen mit Anzahl (gesamt/an) und den Effekten (gekürzt)
export function libraryMap(points = [], bits = [], { locale = 'de', usage = {} } = {}) {
  const en = locale === 'en';
  const rows = [];
  const add = (list, kind) => {
    for (const a of list) {
      if (!a.effect || a.hardcore) continue;
      rows.push({
        key: `${kind}:${a.id}`, id: a.id, kind, title: a.title, cost: a.cost, enabled: !!a.enabled, direction: a.direction || null,
        prompt: a.prompt || '', wk: effectKind(a), tier: priceTier(a.cost, kind), invalid: !!a.invalid, custom: !!a.custom, used: usage[a.id] || 0, ...effectRisk(a.effect),
      });
    }
  };
  add(points, 'points'); add(bits, 'bits');
  const cells = {};
  for (const r of rows) {
    const c = (cells[`${r.wk}|${r.tier}`] ||= { wk: r.wk, tier: r.tier, total: 0, on: 0, help: 0, harm: 0 });
    c.total++; if (r.enabled) c.on++; if (r.direction === 'help') c.help++; if (r.direction === 'harm') c.harm++;
  }
  return {
    kinds: KINDS.map(([id, de, enl]) => ({ id, label: en ? enl : de })),
    tiers: TIERS.map(([id, de, enl, max], i) => ({ id, label: en ? enl : de, max: Number.isFinite(max) ? max : null, bitsMax: Number.isFinite(BITS_TIERS[i]) ? BITS_TIERS[i] : null })),
    cells: Object.values(cells),
    rows,
    sum: { total: rows.length, pointsOn: rows.filter((r) => r.kind === 'points' && r.enabled).length, bitsOn: rows.filter((r) => r.kind === 'bits' && r.enabled).length, limit: TWITCH_LIMIT },
  };
}

// ---------- Aufstellungen ----------
const cleanId = (v) => (typeof v === 'string' && /^[\w.-]{1,80}$/.test(v) ? v : null);
const idList = (v, max = 400) => (Array.isArray(v) ? [...new Set(v.map(cleanId).filter(Boolean))].slice(0, max) : []);

export function normalizeLineup(raw = {}) {
  const name = String(raw.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
  if (!name) throw new Error('Name fehlt');
  const points = idList(raw.points), bits = idList(raw.bits);
  const pool = idList(raw.pool).filter((id) => !points.includes(id));
  const rotate = Math.max(0, Math.min(pool.length, Math.floor(Number(raw.rotate) || 0), TWITCH_LIMIT));
  if (points.length + rotate > TWITCH_LIMIT) throw new Error(`Zu viele Kanalpunkte-Effekte: ${points.length} fest + ${rotate} wechselnd, Twitch erlaubt ${TWITCH_LIMIT}.`);
  return {
    id: cleanId(raw.id) || `lu_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name, points, bits, pool, rotate, mix: raw.mix !== false, lastPicked: idList(raw.lastPicked, TWITCH_LIMIT), at: Number(raw.at) || Date.now(),
  };
}

// Rotation: aus dem Vorrat "rotate" Effekte ziehen; die vom letzten Mal kommen zuletzt dran (wechselt wirklich)
// Mischung halten (lu.mix, ab Werk an): reihum je Wirkungsart ziehen, damit nicht zufällig nur Zombies wechseln.
// kindOf(id) liefert die Wirkungsart; ohne kindOf wird nicht gemischt.
export function pickRotation(lu, rnd = Math.random, kindOf = null) {
  if (!lu.rotate || !lu.pool.length) return [];
  const last = new Set(lu.lastPicked || []);
  const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fresh = shuffle(lu.pool.filter((id) => !last.has(id))), old = shuffle(lu.pool.filter((id) => last.has(id)));
  const order = [...fresh, ...old];
  if (lu.mix === false || !kindOf) return order.slice(0, lu.rotate);
  const buckets = new Map();
  for (const id of order) { const k = kindOf(id) || 'other'; if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(id); }
  const out = [];
  while (out.length < lu.rotate) {
    let took = false;
    for (const b of buckets.values()) { if (b.length && out.length < lu.rotate) { out.push(b.shift()); took = true; } }
    if (!took) break;
  }
  return out;
}

// ---------- Platzplan: die 50 Twitch-Plätze als Kacheln ----------
// rewards: Liste von Twitch (oder null, wenn nicht verbunden) mit { id, title, cost, on, owner }; rewardMap: rewardId -> actionId.
// Kachel-Zustände: on (dieses Spiel, an), wait (eingeschaltet, noch nicht auf Twitch), other/foreign/outside (belegt, nicht dieses Spiel),
// free (frei), over (eingeschaltet, passt aber nicht mehr hinein). Ohne Twitch-Verbindung: nur Effekte + frei/over.
export function slotPlan({ actions = [], rewards = null, rewardMap = {}, limit = TWITCH_LIMIT } = {}) {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const info = (a) => (a ? { id: a.id, title: a.title, cost: a.cost, wk: a.effect ? effectKind(a) : null, dir: a.direction || null } : {});
  const tiles = [];
  const onTwitch = new Set();
  if (rewards) {
    for (const r of rewards) {
      const a = r.owner === 'game' ? byId.get(rewardMap[r.id]) : null;
      if (a) onTwitch.add(a.id);
      tiles.push({ state: r.owner === 'game' ? (r.on ? 'on' : 'off') : r.owner, title: r.title, cost: r.cost, ...info(a), ...(a ? {} : { title: r.title, cost: r.cost }) });
    }
  }
  for (const a of actions) if (a.enabled && !onTwitch.has(a.id)) tiles.push({ state: rewards ? 'wait' : 'on', ...info(a) });
  // Belegte zuerst (dieses Spiel nach Wirkungsart), dann der Rest; ab Platz 51 passt nichts mehr
  const rank = { on: 0, off: 1, wait: 2, other: 3, foreign: 4, outside: 5 };
  const wkRank = (t) => (t.wk ? KINDS.findIndex((k) => k[0] === t.wk) : 9);
  tiles.sort((x, y) => (rank[x.state] - rank[y.state]) || (wkRank(x) - wkRank(y)) || ((x.cost || 0) - (y.cost || 0)));
  const used = tiles.length;
  for (let i = limit; i < tiles.length; i++) tiles[i] = { ...tiles[i], over: true };
  while (tiles.length < limit) tiles.push({ state: 'free' });
  // Katalog: Kanalpunkte-Effekte, die gerade keinen Platz belegen, je Wirkungsart
  const catalog = Object.fromEntries(KINDS.map((k) => [k[0], { off: 0, all: 0 }]));
  for (const a of actions) {
    if (!a.effect) continue;
    const c = catalog[effectKind(a)]; if (!c) continue;
    c.all++; if (!a.enabled) c.off++;
  }
  return { limit, used, over: Math.max(0, used - limit), free: Math.max(0, limit - used), known: !!rewards, tiles, catalog };
}

// Was sich beim Anwenden ändert (Vorschau): je Art die einzuschaltenden und auszuschaltenden Effekte
export function lineupDiff(lu, points = [], bits = [], picked = []) {
  const want = { points: new Set([...lu.points, ...picked]), bits: new Set(lu.bits) };
  const diff = (list, kind) => {
    const known = list.filter((a) => a.effect && !a.hardcore);
    return {
      on: known.filter((a) => !a.enabled && want[kind].has(a.id) && !a.invalid).map((a) => a.id),
      off: known.filter((a) => a.enabled && !want[kind].has(a.id)).map((a) => a.id),
      missing: [...want[kind]].filter((id) => !known.some((a) => a.id === id)),
    };
  };
  return { points: diff(points, 'points'), bits: diff(bits, 'bits'), picked };
}

// Tauschvorschlag: selten genutzte eingeschaltete Kanalpunkte-Effekte gegen ausgeschaltete aus derselben Zelle
export function swapSuggestions(points = [], usage = {}, { max = 5 } = {}) {
  const on = points.filter((a) => a.enabled && a.effect && !a.hardcore);
  const off = points.filter((a) => !a.enabled && a.effect && !a.hardcore && !a.invalid);
  if (!on.length || !off.length) return [];
  const cell = (a) => `${effectKind(a)}|${priceTier(a.cost)}|${a.direction || ''}`;
  const out = [], taken = new Set();
  for (const a of [...on].sort((x, y) => (usage[x.id] || 0) - (usage[y.id] || 0))) {
    if (out.length >= max) break;
    const alt = off.find((b) => !taken.has(b.id) && cell(b) === cell(a)) || off.find((b) => !taken.has(b.id) && effectKind(b) === effectKind(a) && (b.direction || '') === (a.direction || ''));
    if (!alt) continue;
    taken.add(alt.id);
    out.push({ out: { id: a.id, title: a.title, used: usage[a.id] || 0 }, in: { id: alt.id, title: alt.title, cost: alt.cost }, why: cell(alt) === cell(a) ? 'gleiche Art und Preisstufe' : 'gleiche Art' });
  }
  return out;
}
