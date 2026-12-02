// Wertekatalog: jeder Wert, den ChaosCore zählt und im Overlay zeigen kann - genau einmal beschrieben.
// Die Statistik-Karten im Overlay, das Fenster-Studio im Dashboard und die Helfer-Schnittstelle
// (GET /api/stats/catalog) lesen alle aus dieser einen Liste. Ein neuer Wert = ein Eintrag hier.
//
// Felder je Wert:
//   id      eindeutige Kennung ("pz.walked")
//   game    'pz' | 'cs2' | 'all'  (Karten gehören zu einem Spiel; 'all' passt überall)
//   group   Gruppe für die Auswahl im Dashboard
//   scopes  Zeiträume, in denen es den Wert gibt: now (jetzt), figure (diese Figur), session (dieser Stream),
//           season, all (gesamt)
//   format  wie das Overlay ihn zeigt: int, dec1, km, pct, temp, clock, timer, hours, ratio, rank, progress, text
//   de, en  Name; shortDe/shortEn = kurze Beschriftung für schmale Karten
//   since   ab welcher Mod-Version (Zomboid)
//   get(src, scope)  liest den Wert aus den Quellen; undefined = gibt es gerade nicht

const pzB = (src, scope) => (scope === 'figure' ? src.pz?.figure : src.pz?.[scope]);
const pzTrack = (k) => (src, scope) => pzB(src, scope)?.track?.[k];
const pzNum = (k) => (src, scope) => pzB(src, scope)?.[k];
const pzDer = (k) => (src, scope) => src.pz?.derived?.[scope]?.[k] ?? undefined;
const pzStat = (k) => (src) => src.pz?.now?.stats?.[k];
const rank = (list) => (Array.isArray(list) ? list.slice(0, 5).map((r) => ({ name: r.user || r.name, n: r.n ?? r.total ?? r.chaos ?? 0 })) : undefined);
const FSS = ['figure', 'session', 'season'];
const SS = ['session', 'season'];

const V = (id, game, group, scopes, format, de, en, get, extra = {}) => ({ id, game, group, scopes, format, de, en, get, ...extra });

export const STAT_GROUPS = {
  time: ['Zeit', 'Time'], travel: ['Unterwegs', 'Travel'], fight: ['Kampf', 'Combat'], body: ['Körper', 'Body'],
  state: ['Zustand jetzt', 'Condition now'], world: ['Welt jetzt', 'World now'], progress: ['Fortschritt', 'Progress'],
  chat: ['Chat spielt mit', 'Chat plays along'], stream: ['Stream', 'Stream'], bits: ['Bits', 'Bits'], cs2: ['CS2', 'CS2'],
};

export const STATS = [
  // ---------- Zomboid: Zeit ----------
  V('pz.clock', 'pz', 'time', ['now'], 'clock', 'Spieluhr', 'Game clock', (s) => (s.pz?.now?.clock ? { clock: s.pz.now.clock, world: s.pz.now.world, rate: s.pz.now.rate, at: s.pz.now.at } : undefined), { since: '1.5.0', live: true }),
  V('pz.day', 'pz', 'time', ['now'], 'int', 'Tag', 'Day', (s) => (s.pz?.now?.world != null ? Math.floor(s.pz.now.world / 24) + 1 : undefined), { since: '1.5.0' }),
  V('pz.survived', 'pz', 'time', ['figure'], 'timer', 'Überlebt', 'Survived', (s) => (s.pz ? { hours: s.pz.hours, rate: s.pz.now?.rate ?? 0, at: s.pz.now?.at ?? Date.now() } : undefined), { live: true }),
  V('pz.survivedReal', 'pz', 'time', ['figure'], 'minutes', 'Überlebt (echte Zeit)', 'Survived (real time)', (s) => s.pz?.now?.survivedRealMin ?? undefined, { since: '1.5.0' }),
  V('pz.bestHours', 'pz', 'time', SS, 'hours', 'Längstes Überleben', 'Longest survival', pzNum('bestHours')),
  V('pz.deaths', 'pz', 'time', SS, 'int', 'Tode', 'Deaths', pzNum('deaths')),
  // ---------- Unterwegs ----------
  V('pz.walked', 'pz', 'travel', FSS, 'km', 'km zu Fuß', 'km on foot', (s, sc) => (pzTrack('walked')(s, sc) ?? undefined)),
  V('pz.driven', 'pz', 'travel', FSS, 'km', 'km gefahren', 'km driven', (s, sc) => (pzTrack('driven')(s, sc) ?? undefined)),
  V('pz.distance', 'pz', 'travel', FSS, 'kmDirect', 'Strecke gesamt', 'Total distance', pzDer('distance')),
  V('pz.fromStart', 'pz', 'travel', ['now'], 'm', 'Luftlinie zum Start', 'Straight line to start', (s) => s.pz?.now?.fromStart ?? undefined, { since: '1.5.0' }),
  // ---------- Kampf ----------
  V('pz.kills', 'pz', 'fight', FSS, 'int', 'Kills', 'Kills', pzNum('kills')),
  V('pz.killsPerHour', 'pz', 'fight', FSS, 'dec1', 'Kills pro Spielstunde', 'Kills per game hour', pzDer('killsPerHour')),
  V('pz.swings', 'pz', 'fight', FSS, 'int', 'Schläge', 'Swings', pzTrack('swings')),
  V('pz.shots', 'pz', 'fight', FSS, 'int', 'Schüsse', 'Shots', pzTrack('shots')),
  V('pz.hits', 'pz', 'fight', FSS, 'int', 'Treffer', 'Hits', pzTrack('hits')),
  V('pz.accuracy', 'pz', 'fight', FSS, 'pct', 'Trefferquote', 'Hit rate', pzDer('accuracy')),
  V('pz.zombiesNear', 'pz', 'fight', ['now'], 'int', 'Zombies in der Nähe', 'Zombies nearby', (s) => s.pz?.now?.zombiesNear ?? undefined),
  // ---------- Körper ----------
  V('pz.health', 'pz', 'body', ['now'], 'pct', 'Gesundheit', 'Health', (s) => s.pz?.now?.hp ?? undefined),
  V('pz.scratches', 'pz', 'body', FSS, 'int', 'Kratzer', 'Scratches', pzTrack('scratches')),
  V('pz.cuts', 'pz', 'body', FSS, 'int', 'Schnitte', 'Cuts', pzTrack('cuts')),
  V('pz.bites', 'pz', 'body', FSS, 'int', 'Bisse', 'Bites', pzTrack('bites')),
  V('pz.bullets', 'pz', 'body', FSS, 'int', 'Kugeln abbekommen', 'Bullet wounds', pzTrack('bullets')),
  V('pz.fractures', 'pz', 'body', FSS, 'int', 'Brüche', 'Fractures', pzTrack('fractures')),
  V('pz.burns', 'pz', 'body', FSS, 'int', 'Verbrennungen', 'Burns', pzTrack('burns')),
  V('pz.hpLost', 'pz', 'body', FSS, 'int', 'Schaden eingesteckt', 'Damage taken', pzTrack('hpLost')),
  // ---------- Zustand jetzt ----------
  V('pz.hunger', 'pz', 'state', ['now'], 'pct01', 'Hunger', 'Hunger', pzStat('hunger'), { since: '1.5.0' }),
  V('pz.thirst', 'pz', 'state', ['now'], 'pct01', 'Durst', 'Thirst', pzStat('thirst'), { since: '1.5.0' }),
  V('pz.fatigue', 'pz', 'state', ['now'], 'pct01', 'Müdigkeit', 'Tiredness', pzStat('fatigue'), { since: '1.5.0' }),
  V('pz.endurance', 'pz', 'state', ['now'], 'pct01', 'Ausdauer', 'Endurance', pzStat('endurance'), { since: '1.5.0' }),
  V('pz.panic', 'pz', 'state', ['now'], 'pct01', 'Panik', 'Panic', pzStat('panic'), { since: '1.5.0' }),
  V('pz.stress', 'pz', 'state', ['now'], 'pct01', 'Stress', 'Stress', pzStat('stress'), { since: '1.5.0' }),
  V('pz.bodyTemp', 'pz', 'state', ['now'], 'temp', 'Körpertemperatur', 'Body temperature', pzStat('bodyTemp'), { since: '1.5.0' }),
  // ---------- Welt jetzt ----------
  V('pz.outsideTemp', 'pz', 'world', ['now'], 'temp', 'Außentemperatur', 'Outside temperature', (s) => s.pz?.now?.weather?.temp ?? undefined, { since: '1.5.0' }),
  V('pz.weather', 'pz', 'world', ['now'], 'weather', 'Wetter', 'Weather', (s) => s.pz?.now?.weather ?? undefined, { since: '1.5.0' }),
  V('pz.outside', 'pz', 'world', ['now'], 'place', 'Drinnen/draußen', 'Indoors/outdoors', (s) => (s.pz?.now ? s.pz.now.outside : undefined)),
  // ---------- Fortschritt ----------
  V('pz.xp', 'pz', 'progress', FSS, 'int', 'Erfahrung', 'Experience', pzTrack('xp')),
  V('pz.levels', 'pz', 'progress', FSS, 'int', 'Stufen aufgestiegen', 'Levels gained', pzTrack('levels')),
  V('pz.slept', 'pz', 'progress', FSS, 'hours', 'Geschlafen', 'Slept', pzTrack('slept')),
  // ---------- Chat spielt mit (Zomboid) ----------
  V('pz.help', 'pz', 'chat', SS, 'int', 'Hilfe vom Chat', 'Help from chat', pzNum('help')),
  V('pz.harm', 'pz', 'chat', SS, 'int', 'Chaos vom Chat', 'Chaos from chat', pzNum('harm')),
  V('pz.sent', 'pz', 'chat', SS, 'int', 'Zombies geschickt', 'Zombies sent', pzNum('zombiesSent')),
  V('pz.down', 'pz', 'chat', SS, 'int', 'Geschickte erledigt', 'Sent zombies down', pzNum('zombiesDown')),
  V('pz.gifts', 'pz', 'chat', SS, 'int', 'Geschenke', 'Gifts', pzNum('gifts')),
  V('pz.lastChance', 'pz', 'chat', SS, 'ratio', 'Letzte Chance überlebt', 'Last chance survived', (s, sc) => { const b = pzB(s, sc); return b && Number.isFinite(b.lcSurvived) ? { a: b.lcSurvived, b: b.lcSurvived + (b.lcFailed || 0) } : undefined; }),
  V('pz.mercy', 'pz', 'chat', SS, 'int', 'Geschont', 'Spared', pzNum('mercy')),
  V('pz.chaosDeaths', 'pz', 'chat', SS, 'int', 'Chaos-Tode', 'Chaos deaths', pzNum('chaosDeaths')),
  V('pz.topHelpers', 'pz', 'chat', SS, 'rank', 'Top-Helfer', 'Top helpers', (s, sc) => rank(pzB(s, sc)?.helpers)),
  V('pz.topHarmers', 'pz', 'chat', SS, 'rank', 'Top-Chaosstifter', 'Top troublemakers', (s, sc) => rank(pzB(s, sc)?.harmers)),
  V('pz.fatal', 'pz', 'chat', SS, 'rank', 'Hat dich erwischt', 'Got you', (s, sc) => rank(pzB(s, sc)?.fatal)),
  // ---------- CS2 ----------
  V('cs2.kills', 'cs2', 'cs2', ['session'], 'int', 'Kills', 'Kills', (s) => s.cs2?.totals?.kills),
  V('cs2.deaths', 'cs2', 'cs2', ['session'], 'int', 'Tode', 'Deaths', (s) => s.cs2?.totals?.deaths),
  V('cs2.kd', 'cs2', 'cs2', ['session'], 'dec2', 'K/D', 'K/D', (s) => s.cs2?.totals?.kd),
  V('cs2.deathsChaos', 'cs2', 'cs2', ['session'], 'int', 'Chaos-Tode', 'Chaos deaths', (s) => s.cs2?.totals?.deathsChaos),
  V('cs2.deathsNatural', 'cs2', 'cs2', ['session'], 'int', 'Normale Tode', 'Normal deaths', (s) => s.cs2?.totals?.deathsNatural),
  V('cs2.killsUnderChaos', 'cs2', 'cs2', ['session'], 'int', 'Kills unter Chaos', 'Kills under chaos', (s) => s.cs2?.totals?.killsUnderChaos),
  V('cs2.fails', 'cs2', 'cs2', ['session'], 'int', 'Fails', 'Fails', (s) => s.cs2?.totals?.fails),
  V('cs2.rounds', 'cs2', 'cs2', ['session'], 'ratio', 'Runden gewonnen', 'Rounds won', (s) => (s.cs2?.totals ? { a: s.cs2.totals.roundsWon, b: s.cs2.totals.roundsWon + s.cs2.totals.roundsLost } : undefined)),
  V('cs2.matches', 'cs2', 'cs2', ['session'], 'ratio', 'Matches gewonnen', 'Matches won', (s) => (s.cs2?.totals ? { a: s.cs2.totals.matchesWon, b: s.cs2.totals.matchesWon + s.cs2.totals.matchesLost } : undefined)),
  V('cs2.bestStreak', 'cs2', 'cs2', ['session'], 'int', 'Beste Serie', 'Best streak', (s) => s.cs2?.totals?.bestStreak),
  V('cs2.torture', 'cs2', 'cs2', ['session'], 'rank', 'Folterknecht', 'Tormentor', (s) => rank(s.cs2?.torture)),
  // ---------- Stream (alle Spiele) ----------
  V('stream.redemptions', 'all', 'stream', ['session'], 'int', 'Einlösungen', 'Redemptions', (s) => s.stream?.redemptions),
  V('stream.players', 'all', 'stream', ['session'], 'int', 'Mitspieler', 'Players', (s) => s.stream?.players),
  V('stream.favorite', 'all', 'stream', ['session'], 'text', 'Lieblings-Effekt', 'Favourite effect', (s) => s.stream?.favorite || undefined),
  V('stream.topToday', 'all', 'stream', ['session'], 'rank', 'Top-Einlöser', 'Top redeemers', (s) => rank(s.hallToday)),
  V('stream.topAll', 'all', 'stream', ['all'], 'rank', 'Top-Einlöser gesamt', 'Top redeemers all time', (s) => rank(s.hall)),
  V('stream.seasonTop', 'all', 'stream', ['season'], 'rank', 'Season-Spitze', 'Season leaders', (s) => rank(s.seasonHall)),
  V('stream.contract', 'all', 'stream', ['session'], 'progress', 'Daily Contract', 'Daily contract', (s) => (s.contract ? { a: s.contract.done, b: s.contract.goal } : undefined)),
  V('bits.today', 'all', 'bits', ['session'], 'int', 'Bits im Stream', 'Bits this stream', (s) => s.stream?.bits),
  V('bits.pot', 'all', 'bits', ['session'], 'progress', 'Bits-Topf', 'Bits pot', (s) => (s.bitsPot ? { a: s.bitsPot.bits, b: s.bitsPot.goal } : undefined)),
];

export const STAT_BY_ID = new Map(STATS.map((v) => [v.id, v]));

const SCOPE_NAMES = { now: ['jetzt', 'now'], figure: ['diese Figur', 'this character'], session: ['dieser Stream', 'this stream'], season: ['Season', 'season'], all: ['gesamt', 'all time'] };
export const scopeName = (scope, locale) => (SCOPE_NAMES[scope] || [scope, scope])[locale === 'en' ? 1 : 0];

const verOk = (have, need) => {
  if (!need) return true;
  if (!have) return false;
  const a = String(have).split('.').map(Number), b = String(need).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); }
  return true;
};

// Wert lesen; nie werfen (eine kaputte Quelle darf keine Karte kaputt machen)
export function statValue(id, scope, src) {
  const v = STAT_BY_ID.get(id);
  if (!v || !v.scopes.includes(scope)) return undefined;
  try { return v.get(src, scope); } catch { return undefined; }
}

// Warum gibt es einen Wert gerade nicht? null = verfügbar.
export function statUnavailable(v, { game, modVersion, src }) {
  if (v.game !== 'all' && v.game !== game) return v.game === 'pz' ? 'onlyPz' : 'onlyCs2';
  if (v.game === 'pz' && v.since && !verOk(modVersion, v.since)) return 'needsMod';
  if (v.game === 'pz' && !src.pz) return 'noData';
  if (v.game === 'cs2' && !src.cs2?.active) return 'noSession';
  return null;
}

const REASONS = {
  onlyPz: ['nur Project Zomboid', 'Project Zomboid only'], onlyCs2: ['nur CS2', 'CS2 only'],
  needsMod: ['braucht Mod {v}', 'needs mod {v}'], noData: ['noch keine Daten aus dem Spiel', 'no game data yet'],
  noSession: ['erst mit laufender Sitzung', 'only with a running session'],
};

// Für Dashboard und Helfer: der ganze Katalog mit aktuellem Wert je Zeitraum und Grund, falls nicht verfügbar
export function describeCatalog(src, { game, modVersion, locale = 'de' } = {}) {
  const en = locale === 'en';
  return {
    game, groups: Object.fromEntries(Object.entries(STAT_GROUPS).map(([k, n]) => [k, n[en ? 1 : 0]])),
    values: STATS.filter((v) => v.game === 'all' || v.game === game).map((v) => {
      const why = statUnavailable(v, { game, modVersion, src });
      return {
        id: v.id, group: v.group, name: en ? v.en : v.de, format: v.format, live: !!v.live,
        scopes: v.scopes.map((sc) => ({ id: sc, name: scopeName(sc, locale), value: why ? null : statValue(v.id, sc, src) ?? null })),
        available: !why, reason: why ? (REASONS[why][en ? 1 : 0]).replace('{v}', v.since || '') : null,
      };
    }),
  };
}
