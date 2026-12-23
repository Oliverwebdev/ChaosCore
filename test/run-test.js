// Ende-zu-Ende-Test gegen einen simulierten Twitch. Aufruf: npm test
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import net from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startMock, VALID_CLIENT_ID } from './mock-twitch.js';
import { startObsMock } from './mock-obs.js';
import { startPzMock } from './mock-pz.js';
import { startUploadMock } from './mock-uploads.js';
// Die meisten Prüfungen laufen ohne eingebaute Twitch-Client-ID (eigene App, Schritt 2 der Einrichtung).
// Der Test "Eingebaute Twitch-App" setzt sie gezielt.
process.env.UCC_TWITCH_CLIENT_ID = '';
const { renderPage } = await import('../src/web-pages.js');
// Das Dashboard ist auf mehrere Dateien verteilt; geprüft wird die ausgelieferte Seite.
const dashboardSource = () => renderPage('dashboard.html');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ucc-test-'));
let passed = 0, failed = 0;
const failures = [];

// Nur ausgewählte Tests: UCC_TEST_GREP="Bits-Vorrang|Szenen" npm test. Die Tests teilen sich einen laufenden
// Server und bauen teils aufeinander auf - ein ausgewählter Test kann darum ohne seine Vorgänger scheitern.
// Gedacht zum Nachstellen einzelner Fehler (z. B. wackelige Zeittests), nicht als Ersatz für den vollen Lauf.
const GREP = process.env.UCC_TEST_GREP ? new RegExp(process.env.UCC_TEST_GREP) : null;
let skipped = 0;
// Fehlt ein Werkzeug (Playwright, ffmpeg, lupa), darf ein Test nicht als bestanden (✔) erscheinen:
// skip() markiert den ganzen Test als nicht gelaufen (↷), partly() einen nicht geprüften Teil (◐).
class SkipTest extends Error {}
const skip = (why) => { throw new SkipTest(why); };
let notRun = [];
let partial = [];
let parts = null;
const partly = (why) => { parts?.push(why); };
async function t(name, fn) {
  if (GREP && !GREP.test(name) && !/^(Erstes Setup|Start: Server läuft)/.test(name)) { skipped++; return; } // Einrichtung und Serverstart laufen immer
  parts = [];
  try {
    await fn(); passed++;
    if (parts.length) { partial.push(name); console.log(`  ◐ ${name}\n      nicht geprüft: ${parts.join('; ')}`); }
    else console.log(`  ✔ ${name}`);
  } catch (e) {
    if (e instanceof SkipTest) { notRun.push(name); console.log(`  ↷ ${name}\n      übersprungen: ${e.message}`); }
    else { failed++; failures.push(name); console.log(`  ✖ ${name}\n      ${e.message}`); }
  } finally { parts = null; }
}
const eq = (a, b, msg) => { if (a !== b) throw new Error(`${msg || 'ungleich'}: erwartet ${JSON.stringify(b)}, erhalten ${JSON.stringify(a)}`); };
const yes = (v, msg) => { if (!v) throw new Error(msg || 'erwartet true'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond, ms = 6000, what = 'Bedingung') {
  const end = Date.now() + ms;
  for (;;) {
    const v = await cond();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Zeitüberschreitung: ${what}`);
    await sleep(40);
  }
}

function mkEnv(name, mock, extra = {}) {
  const dir = path.join(tmp, name);
  const home = path.join(dir, 'home');
  fs.mkdirSync(home, { recursive: true });
  return {
    dir, home, data: path.join(dir, 'data'),
    env: { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: path.join(dir, 'data'), UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_POLL_SCALE: '0.01', UCC_BRIDGE: 'mock', ...extra },
  };
}

function run(script, args, env, input = '', timeout = 40000) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, script), ...args], { env, cwd: ROOT });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    const killer = setTimeout(() => p.kill(), timeout);
    p.on('exit', (code) => { clearTimeout(killer); resolve({ code, out }); });
    p.stdin.end(input);
  });
}

// Ein Lauf, der nicht bis zur Ergebniszeile kommt, ist KEIN bestandener Lauf. Dieser Wächter beendet einen hängenden Lauf mit eigenem Exit-Code 2 und einer
// eindeutigen Zeile, statt dass er still von außen abgebrochen wird. Ein normaler Lauf dauert
// rund 2 Minuten.
const WATCHDOG_MS = 8 * 60 * 1000;
setTimeout(() => {
  console.log(`\n✖ ABGEBROCHEN: Der Testlauf hat sich nach ${WATCHDOG_MS / 60000} Minuten nicht beendet (bis dahin ${passed} bestanden, ${failed} fehlgeschlagen). Das zählt als FEHLGESCHLAGEN.\n`);
  process.exit(2);
}, WATCHDOG_MS).unref();

console.log('\nCHAOSCORE: Test\n');
const mock = await startMock();
const A = mkEnv('a', mock);
const steam = path.join(A.home, '.steam', 'steam', 'steamapps', 'common', 'Counter-Strike Global Offensive', 'game', 'csgo', 'cfg');
fs.mkdirSync(steam, { recursive: true });

// =============== CS2-Verhalten als Referenz ===============
await t('CS2-Referenz unverändert - gesendete Schritte jeder mitgelieferten Aktion und die Bind-Datei', async () => {
  // Schlägt dieser Test fehl, hat ein Umbau geändert, was im Spiel ankommt. Ist das gewollt (z. B. nach
  // einem Live-Test), die Referenz bewusst neu erzeugen: node scripts/cs2-reference.mjs --write
  const { buildReference } = await import('../scripts/cs2-reference.mjs');
  const now = buildReference();
  const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'cs2-reference.json'), 'utf8'));
  eq(now.bindsVersion, ref.bindsVersion, 'BINDS_VERSION');
  eq(JSON.stringify(now.keys), JSON.stringify(ref.keys), 'Standard-Tastenbelegung CS2');
  eq(Object.keys(now.actions).sort().join(), Object.keys(ref.actions).sort().join(), 'Menge der mitgelieferten CS2-Aktionen');
  for (const [id, r] of Object.entries(ref.actions)) eq(JSON.stringify(now.actions[id]), JSON.stringify(r), `Aktion ${id}`);
  const a = now.bindsCfg, b = ref.bindsCfg;
  for (let i = 0; i < Math.max(a.length, b.length); i++) eq(a[i], b[i], `Bind-Datei Zeile ${i + 1}`);
  yes(Object.keys(ref.actions).length >= 40, 'Referenz deckt zu wenige Aktionen ab');
});

// =============== CS2-Ereignis-Adapter ===============
const evMod = await import('../src/games/adapters/cs2-events.js');
const { readRecording: readRec } = await import('../src/gsi-recorder.js');
const evStr = (e) => [e.type, e.type === 'match_start' ? e.map : null, e.type === 'kill' ? `${e.count} rk${e.roundKills}` : null, e.result,
  e.type === 'match_end' && e.own !== null ? `${e.own}:${e.opp}` : null, e.late ? 'late' : null,
  e.type === 'round_start' ? String(e.round) : null].filter((x) => x !== null && x !== undefined).join(' ');
const replayFile = (file, adapter = evMod.createCs2EventAdapter()) => {
  const ev = [];
  for (const { t, body } of readRec(fs.readFileSync(file, 'utf8'))) ev.push(...adapter.feed(body, t));
  return ev;
};
await t('jede GSI-Fixture mit Erwartung ergibt genau die erwarteten Ereignisse (neues Match, Warmup, Zuschauen, später Tod, Teamkill)', async () => {
  const dir = path.join(ROOT, 'test', 'fixtures', 'gsi');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.expect.json'));
  yes(files.length >= 1, 'keine Fixtures');
  for (const f of files) {
    const exp = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const ev = replayFile(path.join(dir, f.replace('.expect.json', '.jsonl')));
    eq(ev.map(evStr).join(' | '), exp.events.join(' | '), f);
    const sum = (type, fn = () => 1) => ev.filter((e) => e.type === type).reduce((a, e) => a + fn(e), 0);
    const totals = { kills: sum('kill', (e) => e.count), deaths: sum('death'), deathsLate: ev.filter((e) => e.type === 'death' && e.late).length,
      roundsWon: ev.filter((e) => e.type === 'round_end' && e.result === 'win').length, roundsLost: ev.filter((e) => e.type === 'round_end' && e.result === 'loss').length,
      matchesWon: ev.filter((e) => e.type === 'match_end' && e.result === 'win').length, matchesLost: ev.filter((e) => e.type === 'match_end' && e.result === 'loss').length };
    eq(JSON.stringify(totals), JSON.stringify(exp.totals), `${f}: Summen`);
  }
});
await t('Einstieg mitten im Match zählt alte Werte nicht; Modusfilter; Wiederherstellung zählt Ausfallzeit genau einmal', async () => {
  const ME = '7656', P = (kills, deaths, extra = {}) => ({ provider: { steamid: ME }, map: { name: 'de_inferno', mode: extra.mode || 'competitive', phase: 'live', round: extra.round ?? 5 },
    round: { phase: 'live' }, player: { steamid: ME, team: 'T', state: { health: extra.health ?? 100, round_kills: 0 }, match_stats: { kills, deaths } } });
  // Einstieg mitten im Match (ChaosCore startet während Runde 5 mit 12 Kills): nichts zählen, nur Ausgangswert.
  let a = evMod.createCs2EventAdapter();
  eq(a.feed(P(12, 7)).map(evStr).join(' | '), 'match_start de_inferno');
  eq(a.feed(P(13, 7)).map(evStr).join(' | '), 'kill 1 rk1', 'Kills der Runde werden zur Sicherheit selbst mitgezählt');
  // Wiederherstellung: Zustand sichern, "Absturz", neuer Adapter mit gesichertem Zustand.
  const saved = a.exportState();
  a = evMod.createCs2EventAdapter();
  a.importState(JSON.parse(JSON.stringify(saved)));
  // In der Ausfallzeit gab es 2 Kills und 1 Tod - genau einmal gezählt, kein neues match_start.
  eq(a.feed(P(15, 8, { round: 6 })).map(evStr).join(' | '), 'death late | kill 2 rk3');
  eq(a.feed(P(15, 8, { round: 6 })).length, 0, 'gleiches Paket darf nichts mehr zählen');
  // Modusfilter: Deathmatch ausgeschlossen -> keine Kills/Tode, kein match_start.
  a = evMod.createCs2EventAdapter({ countMode: (m) => m !== 'deathmatch' });
  eq(a.feed(P(0, 0, { mode: 'deathmatch' })).length, 0);
  eq(a.feed(P(5, 3, { mode: 'deathmatch', health: 0 })).length, 0, 'gefilterter Modus darf nichts zählen');
  // Nur Zuschauen (nie eigenes Paket): nichts zählen.
  a = evMod.createCs2EventAdapter();
  const spec = P(9, 9); spec.player.steamid = '999';
  eq(a.feed(spec).filter((e) => e.type === 'kill' || e.type === 'death').length, 0);
  eq(a.feed({ ...spec, player: { ...spec.player, match_stats: { kills: 20, deaths: 20 } } }).filter((e) => e.type === 'kill' || e.type === 'death').length, 0);
  // Hauptmenü (keine Karte): keine Ereignisse.
  eq(a.feed({ provider: { steamid: ME } }).length, 0);
});

// =============== Session Stats: Sitzung, Zuordnung, Speicherung ===============
const { SessionStats } = await import('../src/session-stats.js');
const { openDb: openStatsDb } = await import('../src/db.js');
const { DEFAULTS: CFG_DEFAULTS } = await import('../src/config.js');
const statsHarness = (file = path.join(tmp, `stats-${Math.random().toString(36).slice(2)}.db`), cfgOver = {}) => {
  let clock = 1_000_000;
  const scfg = { game: { profile: 'cs2' }, stats: { ...structuredClone(CFG_DEFAULTS.stats), ...cfgOver } };
  const db = openStatsDb(file);
  const fx = [];
  const s = new SessionStats({ cfg: scfg, db, now: () => clock });
  s.on('fx', (f) => fx.push(f));
  const ME = '7656';
  const gsi = (kills, deaths, { health = 100, mine = true, roundPhase = 'live', map = 'de_nuke', mode = 'competitive', round = 3, mapPhase = 'live' } = {}) =>
    s.onGsi({ provider: { steamid: ME }, map: { name: map, mode, phase: mapPhase, round }, round: { phase: roundPhase },
      player: { steamid: mine ? ME : '1', team: 'CT', state: { health, round_kills: 0 }, match_stats: { kills, deaths } } }, clock);
  return { s, db, fx, gsi, file, scfg, tick: (ms) => { clock += ms; }, get now() { return clock; } };
};
await t('ohne Sitzung wird nichts gezählt; Start mitten im Match zählt alte Werte nicht', async () => {
  const h = statsHarness();
  h.gsi(5, 2); h.tick(1000); h.gsi(6, 2); // keine Sitzung: Adapter läuft mit, nichts gezählt
  eq(h.s.totals().kills, 0);
  h.s.start('manual');
  h.tick(1000); h.gsi(6, 2);
  eq(JSON.stringify([h.s.totals().kills, h.s.totals().deaths]), '[0,0]', 'Start mitten im Match');
  h.tick(1000); h.gsi(7, 2);
  eq(h.s.totals().kills, 1);
  h.s.close(); h.db.close();
});
await t('Tod während/kurz nach Effekt = Chaos mit Zuschauer und Effekt, danach natürlich; mehrere Effekte; Kills trotz Chaos; Serie', async () => {
  const h = statsHarness();
  h.s.start('manual'); h.gsi(0, 0);
  // Effekt läuft, Tod -> Chaos (Zuschauer + Effekt)
  const e1 = h.s.effectStart({ userId: 'u1', user: 'Anna', actionId: 'wasd_invert', title: 'WASD invertiert' });
  h.tick(1000); h.gsi(1, 0); // Kill trotz Chaos
  h.tick(1000); h.gsi(1, 0, { health: 0 });
  h.tick(500); h.s.effectEnd(e1); h.gsi(1, 1, { health: 0 });
  let tl = h.s.deathTimeline();
  eq(tl.length, 1, 'genau ein Tod (Leben 0 und Zähler werden nicht doppelt gezählt)');
  eq(JSON.stringify([tl[0].cause, tl[0].viewer, tl[0].effect]), '["chaos","Anna","WASD invertiert"]');
  yes(h.fx.some((f) => f.type === 'stats_chaos_death' && f.user === 'Anna'), 'Overlay-Meldung Chaos-Tod');
  // Tod 4 s nach Effekt-Ende -> noch Chaos (Standard-Fenster 5 s)
  h.tick(5000); h.gsi(1, 1, { health: 100 });
  const e2 = h.s.effectStart({ userId: 'u2', user: 'Ben', actionId: 'mouse_invert', title: 'Maus invertiert' });
  h.tick(2000); h.s.effectEnd(e2); h.tick(4000); h.gsi(1, 2, { health: 0 });
  // Tod 6 s nach Effekt-Ende -> natürlich
  h.tick(5000); h.gsi(1, 2, { health: 100 });
  const e3 = h.s.effectStart({ userId: 'u3', user: 'Cleo', actionId: 'x', title: 'Knife Time' });
  h.tick(1000); h.s.effectEnd(e3); h.tick(6000); h.gsi(1, 3, { health: 0 });
  // Zwei Effekte nacheinander: der jüngere gewinnt
  h.tick(5000); h.gsi(1, 3, { health: 100 });
  const e4 = h.s.effectStart({ userId: 'u1', user: 'Anna', actionId: 'a', title: 'Feuerpause' }); h.tick(500); h.s.effectEnd(e4);
  const e5 = h.s.effectStart({ userId: 'u2', user: 'Ben', actionId: 'b', title: 'Kein Zoom' }); h.tick(500);
  h.gsi(1, 4, { health: 0 }); h.s.effectEnd(e5);
  tl = h.s.deathTimeline().reverse();
  eq(tl.map((d) => `${d.cause}:${d.viewer || '-'}`).join(' '), 'chaos:Anna chaos:Ben natural:- chaos:Ben');
  const t1 = h.s.totals();
  eq(JSON.stringify([t1.kills, t1.killsUnderChaos, t1.deaths, t1.deathsChaos, t1.deathsNatural]), '[1,1,4,3,1]');
  eq(JSON.stringify(h.s.torture()), JSON.stringify([{ name: 'Ben', n: 2 }, { name: 'Anna', n: 1 }]), 'Folter-Rangliste');
  // Kill-Serie: Meldung ab 3 Kills in EINER Runde (CS2 meldet round_kills; neue Runde setzt zurück)
  const rk = (k, n, round) => h.s.onGsi({ provider: { steamid: '7656' }, map: { name: 'de_nuke', mode: 'competitive', phase: 'live', round }, round: { phase: 'live' },
    player: { steamid: '7656', team: 'CT', state: { health: 100, round_kills: n }, match_stats: { kills: k, deaths: 4 } } }, h.now);
  h.tick(5000);
  h.s.onGsi({ provider: { steamid: '7656' }, map: { name: 'de_nuke', mode: 'competitive', phase: 'live', round: 3 }, round: { phase: 'freezetime' }, player: { steamid: '7656', team: 'CT', state: { health: 100, round_kills: 0 }, match_stats: { kills: 1, deaths: 4 } } }, h.now);
  rk(1, 0, 3); rk(2, 1, 3); rk(3, 2, 3); rk(4, 3, 3); rk(5, 4, 3);
  h.s.onGsi({ provider: { steamid: '7656' }, map: { name: 'de_nuke', mode: 'competitive', phase: 'live', round: 4 }, round: { phase: 'freezetime' }, player: { steamid: '7656', team: 'CT', state: { health: 100, round_kills: 0 }, match_stats: { kills: 5, deaths: 4 } } }, h.now);
  rk(6, 1, 4); rk(7, 2, 4);
  eq(h.fx.filter((f) => f.type === 'stats_streak').map((f) => f.streak).join(','), '3,4', 'nur Runde mit 3+ Kills');
  eq(h.s.totals().bestStreak, 4, 'meiste Kills in einer Runde');
  // System-Effekt (Auto-Lebendig): Chaos-Tod, aber nicht in der Folter-Rangliste
  const e6 = h.s.effectStart({ userId: null, user: 'ChaosCore', actionId: 's', title: 'Auto', system: true });
  h.gsi(7, 5, { health: 0, round: 4 }); h.s.effectEnd(e6);
  eq(h.s.totals().deathsChaos, 4); eq(h.s.torture().length, 2);
  h.s.close(); h.db.close();
});
await t('später Tod nach Zuschauer-Wechsel bekommt den Wechsel-Zeitpunkt; ohne Hinweis "natürlich, Zeitpunkt unsicher"', async () => {
  const h = statsHarness();
  h.s.start('manual'); h.gsi(0, 0);
  const e = h.s.effectStart({ userId: 'u1', user: 'Anna', actionId: 'a', title: 'WASD invertiert' });
  h.tick(1000); h.gsi(0, 0, { mine: false }); // GSI zeigt sofort den Mitspieler
  h.s.effectEnd(e); h.tick(30000);
  h.gsi(0, 1, { roundPhase: 'freezetime', round: 4 }); // nächste Runde: Zähler +1
  let tl = h.s.deathTimeline();
  eq(JSON.stringify([tl.length, tl[0].cause, tl[0].viewer, tl[0].detail]), '[1,"chaos","Anna","Zeitpunkt geschätzt"]');
  // Zähler steigt ohne jeden Hinweis (z. B. nach Neustart): natürlich, als unsicher markiert
  h.tick(60000); h.gsi(0, 2, { round: 5 });
  tl = h.s.deathTimeline();
  eq(JSON.stringify([tl[0].cause, tl[0].detail]), '["natural","Zeitpunkt unsicher"]');
  h.s.close(); h.db.close();
});
await t('Korrektur, Handzählung (+/-, nie unter 0), Fail-Sperre, Runden/Matches, CSV ohne Formel-Einschleusung', async () => {
  const h = statsHarness();
  eq(h.s.addFail('chat').reason, 'no_session', 'ohne Sitzung kein Fail');
  h.s.start('manual'); h.gsi(0, 0);
  const e = h.s.effectStart({ userId: 'u9', user: '=HYPERLINK("x")', actionId: 'a', title: '+Böse' });
  h.gsi(0, 1, { health: 0 }); h.s.effectEnd(e);
  const id = h.s.deathTimeline()[0].id;
  yes(h.s.correctDeath(id, 'natural').ok); eq(h.s.totals().deathsNatural, 1);
  yes(h.s.correctDeath(id, 'chaos').ok); eq(h.s.totals().deathsChaos, 1); eq(h.s.deathTimeline()[0].corrected, true);
  eq(h.s.correctDeath(99999, 'chaos').ok, false);
  yes(h.s.adjust('deaths', -1).ok); eq(h.s.totals().deaths, 0); eq(h.s.deathTimeline()[0].removed, true);
  eq(h.s.adjust('deaths', -1).reason, 'zero', 'nie unter 0');
  yes(h.s.adjust('kills', +1).ok); yes(h.s.adjust('roundsWon', 1).ok); yes(h.s.adjust('matchesLost', 1).ok);
  eq(h.s.adjust('kd', 1).reason, 'unknown_stat', 'berechnete Werte sind nicht von Hand zählbar');
  yes(h.s.addFail('chat', 'mod1').ok); eq(h.s.addFail('chat', 'mod2').reason, 'cooldown', 'zwei Mods gleichzeitig = ein Fail');
  h.tick(3500); yes(h.s.addFail('hotkey').ok); yes(h.s.addFail('dashboard').ok, 'Dashboard ohne Sperre');
  const t1 = h.s.totals();
  eq(JSON.stringify([t1.kills, t1.fails, t1.roundsWon, t1.matchesLost, t1.kd]), '[1,3,1,1,1]');
  const csv = h.s.csv(h.s.session.id);
  yes(csv.startsWith('zeit;typ;wert;ursache;zuschauer'), 'CSV-Kopf');
  yes(csv.includes(`"'=HYPERLINK(""x"")"`) && csv.includes("'+Böse"), 'fremde Texte dürfen keine Tabellen-Formel werden');
  eq(h.s.csv(424242), null);
  h.s.close(); h.db.close();
});
await t('Absturz-Wiederherstellung - Sitzung, Ausgangswerte und Effekte überleben, nichts doppelt gezählt; Ende ohne Aktivität = letzter Sicherungszeitpunkt', async () => {
  const h = statsHarness();
  h.s.start('stream'); h.gsi(10, 4); h.tick(1000); h.gsi(11, 4);
  const e = h.s.effectStart({ userId: 'u1', user: 'Anna', actionId: 'a', title: 'WASD invertiert' });
  h.s.saveState(true);
  const savedAt = h.now;
  // "Absturz": kein close(), neue Instanz auf derselben Datenbank.
  h.tick(2000);
  let clock = h.now;
  const db2 = openStatsDb(h.file);
  const s2 = new SessionStats({ cfg: h.scfg, db: db2, now: () => clock });
  eq(s2.session?.source, 'stream', 'Sitzung fortgesetzt');
  const feed = (k, d, health = 100) => s2.onGsi({ provider: { steamid: '7656' }, map: { name: 'de_nuke', mode: 'competitive', phase: 'live', round: 3 }, round: { phase: 'live' },
    player: { steamid: '7656', team: 'CT', state: { health, round_kills: 0 }, match_stats: { kills: k, deaths: d } } }, clock);
  feed(11, 4); eq(s2.totals().kills, 1, 'derselbe Stand zählt nicht nochmal');
  feed(11, 5, 0);
  const tl = s2.deathTimeline();
  eq(JSON.stringify([tl.length, tl[0].cause, tl[0].viewer]), '[1,"chaos","Anna"]', 'laufender Effekt überlebt den Neustart');
  s2.close(); db2.close();
  // Neustart am nächsten Tag ohne jede Aktivität, Stream offline -> Ende = letzter Sicherungszeitpunkt
  clock += 20 * 3600 * 1000;
  const db3 = openStatsDb(h.file);
  const s3 = new SessionStats({ cfg: h.scfg, db: db3, now: () => clock });
  const sid = s3.session.id;
  s3.setStreamLive(false);
  eq(s3.session, null, 'Stream offline beendet die Stream-Sitzung');
  const row = s3.history(1)[0];
  yes(row.id === sid && row.endedAt < savedAt + 10 * 60000, `Ende ${row.endedAt} statt Startzeit+20h`);
  s3.close(); db3.close(); h.db.close();
  void e;
});
await t('Stream online/offline steuert die Sitzung; von Hand gestartete Sitzung wird übernommen; autoStream aus = nur von Hand; ausgeschaltet = keine Sitzung', async () => {
  const h = statsHarness();
  h.s.setStreamLive(true); eq(h.s.session?.source, 'stream');
  h.s.setStreamLive(false); eq(h.s.session, null);
  h.s.start('manual'); h.s.setStreamLive(true); eq(h.s.session.source, 'stream', 'übernommen');
  h.s.setStreamLive(false); eq(h.s.session, null, 'endet mit dem Stream');
  h.scfg.stats.autoStream = false;
  h.s.setStreamLive(true); eq(h.s.session, null);
  h.s.start('manual'); h.s.setStreamLive(false); eq(h.s.session?.source, 'manual', 'ohne autoStream endet nur von Hand');
  h.s.stop('manual');
  h.scfg.stats.enabled = false; eq(h.s.start('manual'), null);
  eq(h.s.history(5).length, 3);
  h.s.close(); h.db.close();
});

// =============== Schritt-Sprache: zentrale Grenzen ===============
// Reine Funktionstests ohne Server: steps.js hat keine Abhängigkeiten und keinen Zustand.
const stepsMod = await import('../src/steps.js');
const stepErr = (steps, keys = {}) => stepsMod.validateAction({ effect: { steps } }, keys);

await t('überdimensionierte Schritte werden sofort und ohne Speicheranstieg abgelehnt', async () => {
  const heap0 = process.memoryUsage().heapUsed;
  const t0 = Date.now();
  // Vier Ebenen "repeat 200" wären 1,6 Mrd. Zeilen - ohne die Grenze hätte schon die dritte Ebene 8 Mio. Zeilen erzeugt.
  yes(/verschachtelbar/.test(stepErr(['repeat 200', 'repeat 200', 'repeat 200', 'repeat 200', 'wait 1', 'endrepeat', 'endrepeat', 'endrepeat', 'endrepeat']) || ''), 'tiefe Verschachtelung nicht abgelehnt');
  yes(/mehr als 2000 Schritte/.test(stepErr(['repeat 200', 'repeat 200', 'wait 1', 'endrepeat', 'endrepeat']) || ''), '40.000 aufgelöste Zeilen nicht abgelehnt');
  yes(/mehr als 2000 Schritte/.test(stepErr(['repeat 200', ...Array(11).fill('wait 1'), 'endrepeat']) || ''), '2.200 aufgelöste Zeilen nicht abgelehnt');
  yes(/Zu viele Schritte/.test(stepErr(Array(101).fill('wait 1')) || ''), '101 Quellzeilen nicht abgelehnt');
  yes(Date.now() - t0 < 500, 'Ablehnung hat zu lange gedauert');
  yes(process.memoryUsage().heapUsed - heap0 < 20e6, 'Ablehnung hat spürbar Speicher belegt');
  // Genau an der Grenze ist erlaubt: 200 x 10 = 2000 Zeilen.
  eq(stepErr(['repeat 200', ...Array(10).fill('wait 1'), 'endrepeat']), null, '2000 Zeilen müssen erlaubt sein');
  eq(stepErr(['repeat 2', 'repeat 3', 'wait 1', 'endrepeat', 'endrepeat']), null, 'zweifache Verschachtelung muss erlaubt sein');
});

await t('Zeiten, Zahlenbereiche und Aufbau der Schritte werden geprüft', async () => {
  yes(/0 bis 60000/.test(stepErr(['wait 99999999']) || ''), 'zu langes wait nicht abgelehnt');
  yes(/1 bis 60000/.test(stepErr(['hold w 60001']) || ''), 'zu langes hold nicht abgelehnt');
  yes(/ungültig/.test(stepErr(['wait abc']) || ''), 'wait ohne Zahl nicht abgelehnt');
  yes(/ungültig/.test(stepErr(['wait -5']) || ''), 'negatives wait nicht abgelehnt');
  yes(/ungültig/.test(stepErr(['mouse 5 5 0 10']) || ''), 'mouse mit 0 Teilschritten nicht abgelehnt');
  yes(/ungültig/.test(stepErr(['look 0 9999 25 12']) || ''), 'look mit absurdem Winkel nicht abgelehnt');
  yes(/maximal 120 s/.test(stepErr(['hold w 60000', 'hold w 60000', 'hold w 1']) || ''), 'Gesamtdauer über 120 s nicht abgelehnt');
  eq(stepErr(['hold w 60000', 'hold w 60000']), null, 'genau 120 s müssen erlaubt sein');
  yes(/ohne zugehöriges/.test(stepErr(['wait 1', 'endrepeat']) || ''), 'überzähliges endrepeat nicht abgelehnt');
  yes(/ohne abschließendes/.test(stepErr(['repeat 3', 'wait 1']) || ''), 'fehlendes endrepeat nicht abgelehnt');
  yes(/oncleanup press/.test(stepErr(['oncleanup hold x']) || ''), 'oncleanup mit anderem Befehl nicht abgelehnt');
  yes(/Textzeile/.test(stepErr([{ toString: () => 'wait 1' }]) || ''), 'Nicht-Text als Schritt nicht abgelehnt');
  yes(/Unbekannter Effekt-Befehl/.test(stepErr(['constructor x']) || ''), 'Objekt-Eigenschaft als Befehl nicht abgelehnt');
  yes(/nicht definiert/.test(stepErr(['press @toString']) || ''), 'geerbte Objekt-Eigenschaft als Taste nicht abgelehnt');
  // until_stop zählt nicht in die geschätzte Dauer - dafür gilt die harte Lauf-Obergrenze in der Engine.
  eq(stepsMod.compile(['press w 60', 'until_stop'], {}).est.untilStop, true);
  yes(Object.isFrozen(stepsMod.LIMITS), 'LIMITS muss eingefroren sein (nicht zur Laufzeit änderbar)');
});

await t('alle mitgelieferten Aktionen, Bits-Stufen und Presets bestehen die neuen Grenzen unverändert', async () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const cs2Keys = (await import('../src/games/index.js')).CS2_PROFILE.keyDefaults;
  const sets = [
    ['config/actions.default.json', read('config/actions.default.json').actions, cs2Keys],
    ['config/actions-bits.default.json', read('config/actions-bits.default.json').actions, cs2Keys],
  ];
  for (const f of fs.readdirSync(path.join(ROOT, 'config', 'presets'))) {
    const p = read(`config/presets/${f}`);
    sets.push([`config/presets/${f}`, p.actions.actions, { ...cs2Keys, ...p.keys }]);
  }
  let checked = 0;
  for (const [file, actions, keys] of sets) {
    for (const a of actions) {
      const err = stepsMod.validateAction(a, keys); // bewusst auch deaktivierte Aktionen
      eq(err, null, `${file}: Aktion "${a.id}" besteht die Prüfung nicht mehr`);
      checked++;
    }
  }
  yes(checked >= 30, `zu wenige Aktionen geprüft (${checked})`);
});

// =============== Tasten-Erlaubnisliste in drei Stufen ===============
const keysMod = await import('../src/keys.js');
await t('Tasten-Stufen normal/kritisch/gesperrt, Roh-Codes und Systemkombinationen', async () => {
  for (const k of ['w', 'W', '1', 'Space', 'Tab', 'LCtrl', 'Shift', 'F12', 'Numpad7', 'NumpadEnter', 'NumpadMult', 'LButton', 'WheelDown', 'XButton2']) eq(keysMod.classifyKey(k), 'normal', `"${k}"`);
  for (const k of ['Enter', 'Return', 'Escape', 'esc', 'Alt', 'LAlt', 'RAlt', 'Delete', 'Backspace', 'Home', 'PgDn']) eq(keysMod.classifyKey(k), 'critical', `"${k}"`);
  // Roh-Codes (vk/sc) würden jede Verbotsliste umgehen - eine Erlaubnisliste nicht.
  for (const k of ['LWin', 'RWin', 'AppsKey', 'PrintScreen', 'Sleep', 'Volume_Mute', 'Browser_Home', 'Launch_App1', 'vk5B', 'sc15B', 'F13', '12', 'toString', '__proto__']) eq(keysMod.classifyKey(k), 'blocked', `"${k}"`);
  // Ohne Freigabe: kritisch abgelehnt. Mit Freigabe der Gruppe: erlaubt, in jeder Schreibweise.
  yes(/kritische Taste/.test(stepErr(['press Enter']) || ''), 'Enter ohne Freigabe');
  eq(stepsMod.validateAction({ effect: { steps: ['press Return 60', 'hold RAlt 500'] } }, {}, { critical: ['Enter', 'Alt'] }), null, 'freigegebene kritische Tasten müssen gehen');
  yes(/kritische Taste/.test(stepsMod.validateAction({ effect: { steps: ['press Escape'] } }, {}, { critical: ['Enter'] }) || ''), 'Freigabe von Enter darf Escape nicht freigeben');
  // Gesperrt bleibt gesperrt, auch wenn alles freigegeben ist - an jeder Tasten-Position jedes Befehls.
  const all = { critical: keysMod.CRITICAL_KEY_NAMES };
  for (const st of [['press LWin'], ['hold RWin 100'], ['block w LWin'], ['release vk5B'], ['swap w LWin'], ['swap LWin w'], ['oncleanup press LWin'], ['press @x']]) {
    yes(/gesperrt oder unbekannt/.test(stepsMod.validateAction({ effect: { steps: st } }, { x: 'LWin' }, all) || ''), `nicht abgelehnt: ${st}`);
  }
  // Systemkombinationen: nie, auch wenn beide Tasten einzeln erlaubt/freigegeben sind.
  for (const st of [['press LAlt', 'press F4'], ['hold Alt 100', 'press Tab'], ['press @a', 'press @b'], ['hold LCtrl 100', 'press Esc'], ['block RAlt', 'press Space']]) {
    yes(/Systemkombination/.test(stepsMod.validateAction({ effect: { steps: st } }, { a: 'F4', b: 'RAlt' }, all) || ''), `Kombination nicht abgelehnt: ${st}`);
  }
  // Alt allein (freigegeben) und F4 allein bleiben nutzbar.
  eq(stepsMod.validateAction({ effect: { steps: ['hold LAlt 500'] } }, {}, all), null);
  eq(stepErr(['press F4']), null);
  // Import-Stufe: roh geschriebene kritische Taste nie, über "@name" nur die lokal freigegebene.
  const imp = { critical: ['Alt'], rawCritical: [] };
  yes(/kritische Taste/.test(stepsMod.validateAction({ effect: { steps: ['hold LAlt 500'] } }, {}, imp) || ''), 'rohe kritische Taste im Import');
  eq(stepsMod.validateAction({ effect: { steps: ['hold @walk 500'] } }, { walk: 'LAlt' }, imp), null, 'lokal freigegebene Belegung über @name');
});

await t('schon vorher belegte kritische Taste wird NICHT stillschweigend freigegeben - Belegung bleibt, Nachfrage steht aus, Antwort wirkt', async () => {
  const dir = path.join(tmp, 'keypolicy'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ keys: { walk: 'LAlt' } }));
  const script = path.join(tmp, 'keypolicy.mjs');
  // Ausgabe je Aufruf: Stand nach dem Laden; optionales Argument beantwortet die Nachfrage ("allow"/"decline").
  fs.writeFileSync(script, `import { loadConfig, loadActions, pendingCriticalKeys, applyCriticalKeys } from ${JSON.stringify(path.join(ROOT, 'src', 'config.js'))};
    const c = loadConfig();
    if (process.argv[2] === 'allow') applyCriticalKeys(c, ['Alt']);
    if (process.argv[2] === 'decline') applyCriticalKeys(c, [], ['Alt']);
    const a = loadActions('cs2').byId.get('shift_police');
    console.log(JSON.stringify({ input: c.input, walk: c.keys.walk, pending: pendingCriticalKeys(c), invalid: a.invalid || null, enabled: a.enabled, enabledInFile: a.enabledInFile }));`);
  const env = { ...process.env, UCC_DATA_DIR: dir, NO_COLOR: '1' };
  const call = async (arg, e = env) => JSON.parse((await run(path.relative(ROOT, script), arg ? [arg] : [], e)).out.trim().split('\n').pop());
  // Erster Start nach dem Update: nichts freigegeben, Belegung unverändert, Nachfrage steht aus,
  // die Aktion "Shift-Polizei" (hält @walk) ist deaktiviert und nennt den Grund.
  const first = await call();
  eq(JSON.stringify(first.input.criticalKeys), '[]', 'kritische Taste wurde stillschweigend freigegeben');
  eq(first.walk, 'LAlt', 'bestehende Belegung ging verloren');
  eq(JSON.stringify(first.pending), JSON.stringify([{ group: 'Alt', bindings: [{ name: 'walk', key: 'LAlt' }] }]), 'Nachfrage steht nicht (richtig) aus');
  yes(/kritische Taste \(Alt\) und nicht freigegeben/.test(first.invalid || '') && first.enabled === false && first.enabledInFile === true, `betroffene Aktion nicht deaktiviert/begründet: ${JSON.stringify(first)}`);
  // Ein zweiter Start ohne Antwort ändert nichts (keine Freigabe "nach einer Weile").
  eq(JSON.stringify((await call()).pending), JSON.stringify(first.pending));
  // Antwort "nein": Belegung bleibt, Nachfrage verschwindet, Aktion bleibt aus.
  const declined = await call('decline');
  eq(declined.walk, 'LAlt'); eq(declined.pending.length, 0, 'Nachfrage kommt nach "nein" wieder');
  eq(JSON.stringify(declined.input), JSON.stringify({ criticalKeys: [], criticalDeclined: ['Alt'] }));
  yes(declined.invalid && declined.enabled === false, 'Aktion müsste nach "nein" aus bleiben');
  eq((await call()).pending.length, 0, 'Nachfrage kommt nach Neustart wieder');
  // Antwort "ja" (auch nachträglich über die Einstellungen): freigegeben, Aktion wieder da.
  const allowed = await call('allow');
  eq(JSON.stringify(allowed.input), JSON.stringify({ criticalKeys: ['Alt'], criticalDeclined: [] }));
  yes(allowed.invalid === null && allowed.enabled === true, `Aktion nach Freigabe nicht wieder gültig: ${JSON.stringify(allowed)}`);
  // Frische Installation: nichts freigegeben, keine Nachfrage.
  const dir2 = path.join(tmp, 'keypolicy2'); fs.mkdirSync(dir2, { recursive: true });
  const fresh = await call(null, { ...env, UCC_DATA_DIR: dir2 });
  eq(JSON.stringify(fresh.input.criticalKeys), '[]'); eq(fresh.pending.length, 0);
});

// =============== Zentrale Aktionsprüfung ===============
const validateMod = await import('../src/validate.js');
await t('jede Aktion wird vollständig geprüft - Felder, Typen, requires, effect.dynamic, Stufen, Fluchrad', async () => {
  const cats = { small: { cooldownSec: 1, perUser: 1, chaos: 1, color: '#B026FF' } };
  const ok = { id: 'x1', title: 'Test', cost: 100, category: 'small', enabled: false, requires: ['live'], effect: { steps: ['press w 60'] } };
  const prob = (patch, strict = true) => validateMod.actionProblem({ ...structuredClone(ok), ...patch }, { categories: cats, keys: {}, policy: {}, strict });
  eq(prob({}), null, 'gültige Aktion abgelehnt');
  const cases = [
    [{ id: '../../etc' }, /gültige id/], [{ id: 5 }, /gültige id/], [{ title: '' }, /Titel/], [{ title: 'x'.repeat(46) }, /Titel/],
    [{ category: 'nope' }, /unbekannte Stufe/], [{ category: 'toString' }, /unbekannte Stufe/],
    [{ cost: 0 }, /Preis/], [{ cost: '100' }, /Preis/], [{ cost: 1.5 }, /Preis/], [{ access: 'admin' }, /Zugriffsregel/],
    [{ enabled: 'yes' }, /wahr oder falsch/], [{ prompt: 'x'.repeat(301) }, /höchstens 300/], [{ evil: 1 }, /unbekannte Feld "evil"/],
    [{ requires: ['root'] }, /unbekannte Bedingung "root"/], [{ requires: 'live' }, /kurze Liste/],
    [{ effect: [] }, /Objekt/], [{ effect: { dynamic: 'shell' } }, /unbekannte Sonderaktion "shell"/],
    [{ effect: { steps: ['wait 1'], dynamic: 'curse' } }, /nur eine Form/], [{ effect: { exec: 'calc.exe' } }, /unbekannte Feld "exec"/],
    [{ effect: { overlay: true, options: [], displayMs: 5000 } }, /1 bis 12 Texte/], [{ effect: { overlay: true, options: ['A'], displayMs: 999999 } }, /displayMs/],
    [{ effect: { options: ['A'] } }, /nur zusammen/], [{ effect: { steps: 'press w' } }, /Liste/],
    // deaktiviert (enabled: false ist der Ausgangswert) - Schritte werden trotzdem geprüft:
    [{ effect: { steps: ['press LWin'] } }, /gesperrt/], [{ effect: { steps: ['format c'] } }, /Unbekannter Effekt-Befehl/],
  ];
  for (const [patch, re] of cases) yes(re.test(prob(patch) || ''), `nicht abgelehnt: ${JSON.stringify(patch)} -> ${prob(patch)}`);
  // "__proto__" als eigenes Feld (so kommt es aus JSON.parse) zählt als unbekanntes Feld.
  yes(/unbekannte Feld "__proto__"/.test(validateMod.actionProblem(JSON.parse('{"id":"x1","title":"T","cost":1,"category":"small","__proto__":{"a":1}}'), { categories: cats, keys: {}, policy: {}, strict: true }) || ''), '__proto__ nicht abgelehnt');
  // Nachsichtig (lokale Datei): unbekannte Felder werden ignoriert, echte Fehler nicht.
  eq(prob({ evil: 1 }, false), null, 'lokale Datei: unbekanntes Feld sollte ignoriert werden');
  yes(/unbekannte Sonderaktion/.test(prob({ effect: { dynamic: 'shell' } }, false) || ''), 'lokale Datei: unbekanntes dynamic muss trotzdem auffallen');

  const file = (patch) => validateMod.actionsFileProblem({ schema: 3, categories: structuredClone(cats), actions: [structuredClone(ok)], ...patch }, { keys: {}, policy: {} });
  eq(file({}), null, 'gültige Datei abgelehnt');
  const fcases = [
    [{ extra: 1 }, /unbekannte Feld "extra"/], [{ categories: {} }, /1 bis 20 Stufen/], [{ categories: { small: { ...cats.small, color: 'red' } } }, /color/],
    [{ categories: { small: { ...cats.small, cooldownSec: -1 } } }, /cooldownSec/], [{ categories: { small: { ...cats.small, run: 'x' } } }, /unbekannte Feld "run"/],
    [{ actions: 'x' }, /Aktionen-Liste fehlt/], [{ actions: [ok, ok] }, /mehrfach/], [{ actions: Array.from({ length: 201 }, (_, i) => ({ ...ok, id: `a${i}` })) }, /Zu viele Aktionen/],
    [{ curse: { pool: ['ghost'] } }, /unbekannte Aktion "ghost"/], [{ curse: { pool: 'x1' } }, /Fluchrad/], [{ actions: [null] }, /kein Objekt/],
  ];
  for (const [patch, re] of fcases) yes(re.test(file(patch) || ''), `Datei nicht abgelehnt: ${JSON.stringify(patch).slice(0, 80)} -> ${file(patch)}`);
});

await t('alle mitgelieferten Aktionen-Dateien und Presets bestehen die STRENGE Prüfung (wie ein Import)', async () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const g = await import('../src/games/index.js');
  const cs2Keys = g.CS2_PROFILE.keyDefaults;
  const files = [
    ['config/actions.default.json', read('config/actions.default.json'), cs2Keys],
    ['config/actions-bits.default.json', read('config/actions-bits.default.json'), cs2Keys],
  ];
  for (const f of fs.readdirSync(path.join(ROOT, 'config', 'presets'))) { const p = read(`config/presets/${f}`); files.push([`config/presets/${f}`, p.actions, { ...cs2Keys, ...p.keys }]); }
  for (const [name, raw, keys] of files) eq(validateMod.actionsFileProblem(raw, { keys, policy: {} }), null, name);
  // Jede Bedingung und Sonderaktion, die mitgeliefert wird, ist in der bekannten Menge - und umgekehrt
  // gibt es keinen bekannten Eintrag, den niemand benutzt (sonst wäre die Liste zu weit).
  const all = files.flatMap(([, raw]) => raw.actions);
  for (const r of validateMod.KNOWN_REQUIRES) yes(all.some((a) => (a.requires || []).includes(r)), `requires "${r}" wird nirgends benutzt`);
  for (const d of validateMod.KNOWN_DYNAMIC) yes(all.some((a) => a.effect?.dynamic === d), `dynamic "${d}" wird nirgends benutzt`);
});

// =============== Einrichtungs-Assistent ===============
console.log('Einrichtungs-Assistent');
let wiz;
await t('Erstes Setup: Stream-Key/Müll abgelehnt, falsche ID erkannt, Login, CS2, 21 Belohnungen (inkl. "Clip das!")', async () => {
  // Erste Antwort ("j") ist die neue Zustimmung zur Eigenverantwortung -
  // ohne sie bricht der Assistent ab, bevor er überhaupt nach der Client-ID fragt.
  const answers = ['j', 'n', 'live_abcdef123456', 'zu-kurz', 'b'.repeat(30), VALID_CLIENT_ID, '1,2', '8', 'j', 'n', 'j', 'n'].join('\n') + '\n';
  wiz = await run('scripts/setup.js', [], A.env, answers);
  eq(wiz.code, 0, `Exit-Code (Ausgabe:\n${wiz.out.slice(-1500)})`);
  yes(/Zustimmung gespeichert/.test(wiz.out), 'Zustimmung zur Eigenverantwortung fehlt');
  yes(/STREAM-KEY/.test(wiz.out), 'Stream-Key wurde nicht erkannt');
  yes(/30 Zeichen/.test(wiz.out), 'Kurze ID wurde nicht abgelehnt');
  yes(/kennt diese Client-ID nicht/.test(wiz.out), 'Falsche ID wurde nicht von Twitch abgelehnt');
  yes(/Eingeloggt als testcaster/.test(wiz.out), 'Login fehlt');
  eq(mock.st.rewards.length, 21, 'Anzahl Belohnungen auf Twitch');
  const cfg = JSON.parse(fs.readFileSync(path.join(A.data, 'config.json'), 'utf8'));
  eq(cfg.twitch.clientId, VALID_CLIENT_ID); eq(cfg.twitch.userId, '123'); eq(cfg.game.cs2CfgDir, steam);
  // Verantwortung als Produktmerkmal: die Zustimmung landet mit echtem Zeitstempel in
  // der Config, nicht nur als "wurde angezeigt"-Haken ohne Beweis.
  yes(!!cfg.consent.riskAcknowledgedAt && !Number.isNaN(Date.parse(cfg.consent.riskAcknowledgedAt)), 'Zustimmungs-Zeitstempel fehlt oder ist ungültig');
  const map = JSON.parse(fs.readFileSync(path.join(A.data, 'rewards.json'), 'utf8'));
  eq(Object.keys(map).length, 21, 'rewards.json');
  eq(cfg.game.sensitivity, 1.2, 'Sensitivity wird gespeichert (Komma erlaubt)'); eq(cfg.keys.flash, '8', 'Blend-Taste wird gespeichert');
});
await t('Token-Datei ist privat (0600) und enthält Refresh-Token', async () => {
  const f = path.join(A.data, 'tokens.json');
  const tok = JSON.parse(fs.readFileSync(f, 'utf8'));
  yes(tok.refreshToken && tok.accessToken, 'Tokens fehlen');
  if (process.platform !== 'win32') eq((fs.statSync(f).mode & 0o777).toString(8), '600', 'Dateirechte');
});
await t('CS2-Dateien installiert (GSI, Binds, autoexec)', async () => {
  const gsi = fs.readFileSync(path.join(steam, 'gamestate_integration_chaoscore.cfg'), 'utf8');
  yes(!fs.existsSync(path.join(steam, 'gamestate_integration_unknown.cfg')), 'alte GSI-Datei liegt noch daneben (CS2 schickt dann doppelt)');
  yes(/"player_match_stats"\s+"1"/.test(gsi), 'player_match_stats fehlt (Session Stats)');
  yes(gsi.charCodeAt(0) !== 0xfeff, 'GSI-Datei beginnt mit einem BOM');
  const cfg = JSON.parse(fs.readFileSync(path.join(A.data, 'config.json'), 'utf8'));
  yes(gsi.includes(cfg.server.gsiToken), 'GSI-Token fehlt');
  yes(gsi.includes(`127.0.0.1:${cfg.server.port}/gsi`), 'GSI-URL falsch');
  yes(fs.existsSync(path.join(steam, 'chaoscore.cfg')), 'Binds fehlen');
  yes(/exec chaoscore/.test(fs.readFileSync(path.join(steam, 'autoexec.cfg'), 'utf8')), 'autoexec fehlt');
});
await t('Zweiter Lauf ist idempotent (keine doppelten Belohnungen), alte Aktionen optional', async () => {
  const r = await run('scripts/setup.js', [], A.env, ['n', 'n', '', '', 'j', 'j', 'n'].join('\n') + '\n');
  eq(r.code, 0, `Exit-Code (Ausgabe:\n${r.out.slice(-1200)})`);
  yes(/Bereits eingeloggt/.test(r.out), 'sollte vorhandenen Login erkennen');
  eq(mock.st.rewards.length, 21 + 3, 'Belohnungen inkl. alte Aktionen');
  eq(new Set(mock.st.rewards.map((x) => x.id)).size, 24, 'IDs eindeutig');
});
await t('Doctor: alles in Ordnung (Exit 0)', async () => {
  const r = await run('scripts/doctor.js', [], A.env);
  eq(r.code, 0, `Doctor-Ausgabe:\n${r.out}`);
  yes(/Belohnungen auf Twitch verbunden/.test(r.out), 'Belohnungs-Check fehlt');
});
await t('Doctor erkennt kaputten Effekt in actions.json', async () => {
  const f = path.join(A.data, 'actions.json');
  const orig = fs.readFileSync(f, 'utf8');
  const j = JSON.parse(orig);
  j.actions.find((a) => a.id === 'shift_police').effect.steps = ['hold shiftt rm -rf'];
  fs.writeFileSync(f, JSON.stringify(j));
  const r = await run('scripts/doctor.js', [], A.env);
  fs.writeFileSync(f, orig);
  eq(r.code, 1, 'Exit-Code'); yes(/Shift-Polizei.*ungültig/.test(r.out), 'Fehler nicht gemeldet');
});
await t('Kein Affiliate: Kanalpunkte-Belohnungen werden trotzdem ganz normal angelegt (Twitch-Regel seit Mai 2026', async () => {
  const m2 = await startMock({ broadcasterType: '' });
  const B = mkEnv('b', m2);
  const r = await run('scripts/setup.js', [], B.env, ['j', 'n', VALID_CLIENT_ID, '', '', '', 'n', 'j', 'n'].join('\n') + '\n');
  await m2.stop();
  eq(r.code, 0, `Exit-Code (Ausgabe:\n${r.out.slice(-1500)})`);
  yes(/kein Affiliate\/Partner nötig/.test(r.out), 'Hinweis "kein Affiliate/Partner nötig" fehlt');
  yes(!/Affiliate oder Partner\. Kanalpunkte-Belohnungen sind dann nicht verfügbar/.test(r.out), 'veraltete, falsche Affiliate-Warnung sollte nicht mehr erscheinen');
  yes(m2.st.rewards.length > 0, 'Belohnungen sollten trotz fehlendem Affiliate-Status angelegt worden sein');
});
await t('Zustimmung zur Eigenverantwortung abgelehnt: Assistent bricht ab, kein Start möglich', async () => {
  const m3 = await startMock();
  const C = mkEnv('c', m3);
  // Erste Antwort "n" lehnt die Zustimmung ab - alles danach wird nie gefragt, weil abgebrochen wird.
  const r = await run('scripts/setup.js', [], C.env, 'n\n');
  await m3.stop();
  eq(r.code, 1, `Exit-Code (Ausgabe:\n${r.out.slice(-1500)})`);
  yes(/Ohne diese Zustimmung kann ChaosCore nicht gestartet werden/.test(r.out), 'Abbruch-Meldung fehlt');
  const cfg = JSON.parse(fs.readFileSync(path.join(C.data, 'config.json'), 'utf8'));
  yes(!cfg.consent.riskAcknowledgedAt, 'Ohne Zustimmung darf kein Zeitstempel gespeichert werden');
});
await t('Server-Start: ohne Zustimmung bleibt es bei "Erst-Einrichtung nötig", trotz gültigem Twitch-Login', async () => {
  // Env B hat schon einen vollständigen, gültigen Twitch-Login (voriger Test) - Zustimmung aber
  // gezielt wieder entfernt, um zu beweisen, dass GENAU das (und nichts anderes) den Start blockiert.
  const bCfgFile = path.join(tmp, 'b', 'data', 'config.json');
  const bCfg = JSON.parse(fs.readFileSync(bCfgFile, 'utf8'));
  yes(!!bCfg.consent.riskAcknowledgedAt, 'Voraussetzung für diesen Test: Env b sollte eigentlich zugestimmt haben');
  const savedConsent = bCfg.consent;
  bCfg.consent = { riskAcknowledgedAt: null };
  bCfg.server.port = 20000 + Math.floor(Math.random() * 20000);
  fs.writeFileSync(bCfgFile, JSON.stringify(bCfg, null, 2));
  const m4 = await startMock({ broadcasterType: '' });
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')],
    { env: { ...mkEnv('b', m4).env, UCC_TIME_SCALE: '0.02', UCC_POLL_SCALE: '0.02' }, cwd: ROOT });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  try {
    await waitFor(() => /Erst-Einrichtung nötig|läuft\./.test(out), 8000, 'Server-Startmeldung');
    yes(/Erst-Einrichtung nötig: Die Zustimmung zur Eigenverantwortung fehlt noch/.test(out), `Server sollte ohne Zustimmung NICHT starten, Ausgabe: ${out}`);
    yes(!/ChaosCore läuft\./.test(out), 'Server hätte trotz fehlender Zustimmung nicht "läuft" melden dürfen');
  } finally {
    p.kill();
    await m4.stop();
    bCfg.consent = savedConsent; // Zustand für etwaige spätere Nutzung von Env b wiederherstellen
    fs.writeFileSync(bCfgFile, JSON.stringify(bCfg, null, 2));
  }
});

// =============== Laufender Server ===============
console.log('\nServer');
const cfgFile = path.join(A.data, 'config.json');
const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
cfg.server.port = 20000 + Math.floor(Math.random() * 20000);
fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2));
const actFile = path.join(A.data, 'actions.json');
const act = JSON.parse(fs.readFileSync(actFile, 'utf8'));
Object.assign(act.categories.small, { cooldownSec: 1, perUser: 2 });
Object.assign(act.categories.medium, { cooldownSec: 1 });
Object.assign(act.categories.strong, { cooldownSec: 1000, perUser: 5 });
for (const a of act.actions) {
  if (a.legacy) a.enabled = false;
  if (['weapon_tax', 'pistol_only', 'curse'].includes(a.id)) a.category = 'medium';
  if (a.id === 'route_change') a.category = 'strong';
}
fs.writeFileSync(actFile, JSON.stringify(act, null, 2));
// Abgelaufenes Token erzwingt einen Refresh beim Start; liegen gebliebene Einlösung soll erstattet werden
const tokFile = path.join(A.data, 'tokens.json');
const tok = JSON.parse(fs.readFileSync(tokFile, 'utf8')); tok.expiresAt = 0; fs.writeFileSync(tokFile, JSON.stringify(tok));
mock.st.stale[mock.rewardIdByTitle('Shift-Polizei')] = [{ id: 'stale1' }];

// Nachgestelltes GitHub (Releases-API + Downloads), damit die Update-Prüfung nie ins echte Netz geht.
const ghSetup = Buffer.from('MZ fake installer ' + 'x'.repeat(5000));
const ghSha = (await import('node:crypto')).createHash('sha256').update(ghSetup).digest('hex');
const gh = { releases: [], hits: 0, sums: null, sig: null };
// Nachgestelltes ffmpeg-Paket: kleines ZIP wie das echte (Ordner/bin/ffmpeg.exe + LICENSE). Die "exe" ist
// hier ein Shell-Skript, damit die Suche (ffmpeg -version) auch unter Linux klappt.
function makeZip(files) {
  const zl = zlib;
  const locals = []; const central = []; let off = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content); const comp = zl.deflateRawSync(data); const nm = Buffer.from(name); const crc = zl.crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, comp); central.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
const ffZip = makeZip([['ffmpeg-test_build/bin/ffmpeg.exe', '#!/bin/sh\necho "ffmpeg version test"\n'], ['ffmpeg-test_build/LICENSE', 'GPL test'], ['ffmpeg-test_build/doc/x.html', '<p>doc</p>']]);
const ffSha = (await import('node:crypto')).createHash('sha256').update(ffZip).digest('hex');
const ghServer = http.createServer((req, res) => {
  gh.hits++;
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/repos/Oliverwebdev/ChaosCore/releases') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(gh.releases)); }
  const tagM = u.pathname.match(/^\/repos\/Oliverwebdev\/ChaosCore\/releases\/tags\/(.+)$/);
  if (tagM) { const r = gh.releases.find((x) => x.tag_name === decodeURIComponent(tagM[1])); res.writeHead(r ? 200 : 404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r || {})); }
  if (u.pathname.endsWith('/SHA256SUMS.txt.sig')) { res.writeHead(gh.sig ? 200 : 404); return res.end(gh.sig || ''); }
  if (u.pathname.endsWith('/SHA256SUMS.txt')) { res.writeHead(200); return res.end(gh.sums ?? `${ghSha}  ChaosCore-1.1.0-Setup.exe\n`); }
  if (u.pathname.endsWith('-Setup.exe')) { res.writeHead(200, { 'Content-Length': ghSetup.length }); return res.end(ghSetup); }
  if (u.pathname === '/ffmpeg/good.zip') { res.writeHead(200, { 'Content-Length': ffZip.length }); return res.end(ffZip); }
  res.writeHead(404); res.end();
});
await new Promise((r) => ghServer.listen(0, '127.0.0.1', r));
const ghBase = `http://127.0.0.1:${ghServer.address().port}`;
const ghRelease = (tag, prerelease, sig = true) => ({ tag_name: tag, prerelease, draft: false, html_url: `https://github.com/Oliverwebdev/ChaosCore/releases/tag/${tag}`, body: `Notes ${tag}`,
  assets: [{ name: `ChaosCore-${tag.slice(1)}-Setup.exe`, size: ghSetup.length, browser_download_url: `${ghBase}/dl/${tag}/ChaosCore-${tag.slice(1)}-Setup.exe` },
    { name: 'SHA256SUMS.txt', size: 100, browser_download_url: `${ghBase}/dl/${tag}/SHA256SUMS.txt` },
    ...(sig ? [{ name: 'SHA256SUMS.txt.sig', size: 150, browser_download_url: `${ghBase}/dl/${tag}/SHA256SUMS.txt.sig` }] : [])] });

const upMock = await startUploadMock(); // Google/YouTube und TikTok nachgebaut
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')],
  { env: { ...A.env, UCC_TIME_SCALE: '0.02', UCC_POLL_SCALE: '0.02', UCC_UPLOAD_API: upMock.base, UCC_AI_API: upMock.base, UCC_GITHUB_API: ghBase, UCC_GITHUB_DOWNLOAD: ghBase, UCC_FFMPEG_PKG_URL: `${ghBase}/ffmpeg/good.zip`, UCC_FFMPEG_PKG_SHA256: ffSha }, cwd: ROOT });
let srvOut = '';
// Bricht der Lauf ab (z. B. Server weg), die letzten Server-Zeilen zeigen - sonst ist die Ursache unsichtbar.
process.on('exit', (code) => { if (code && !globalThis.__runDone) console.log(`\n--- Server-Ausgabe (Ende) ---\n${srvOut.split('\n').slice(-60).join('\n')}`); });
srv.stdout.on('data', (d) => { srvOut += d; });
srv.stderr.on('data', (d) => { srvOut += d; });
const base = `http://127.0.0.1:${cfg.server.port}`;
// Seite samt ihrer Skriptdateien (/page-js/...), so wie der Browser sie zusammen ausführt
const fullPage = async (f) => {
  const html = await (await fetch(`${base}/${f}`)).text();
  const js = await Promise.all([...html.matchAll(/<script src="(\/page-js\/[\w/.-]+)"><\/script>/g)].map(async (m) => (await fetch(`${base}${m[1]}`)).text()));
  return `${html}\n${js.join('\n')}`;
};
const H = { 'x-admin-token': cfg.server.adminToken, 'Content-Type': 'application/json' };
const api = async (p, body) => {
  const r = await fetch(`${base}/api/${p}`, { method: body === undefined ? 'GET' : 'POST', headers: H, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const setupApi = async (p, body) => {
  const r = await fetch(`${base}/setup/api/${p}`, { method: body === undefined ? 'GET' : 'POST', headers: H, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const st = async () => (await api('status')).json;
const rw = (title) => mock.rewardIdByTitle(title);
let seq = 0;
const redeem = (title, user, id = `r${++seq}`) => { mock.redeem({ id, rewardId: rw(title), user }); return id; };
const status = (id) => mock.st.redemptionStatus[id];
// Löst ein, und wiederholt, falls noch der Cooldown eines früheren Tests der Kategorie läuft (Zeitverhalten des Tests, kein Fehler).
const redeemFree = async (title, user) => {
  for (let i = 0; i < 20; i++) {
    const id = redeem(title, user);
    await sleep(500);
    if (status(id) !== 'CANCELED') return id;
    await sleep(1000);
  }
  throw new Error(`${title}: Cooldown läuft dauerhaft`);
};
const done = (id, s = 'FULFILLED') => waitFor(() => status(id) === s, 6000, `${id} -> ${s} (ist: ${status(id)})`);
const reasonOf = async (action) => (await st()).recent.find((r) => r.action_id === action && r.reason)?.reason;
const gsiPost = (phase, { health = 100, grenade = true, rifle = true, active = 'weapon_ak47', activity = 'playing' } = {}) => fetch(`${base}/gsi`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    provider: { steamid: '765' }, auth: { token: cfg.server.gsiToken }, map: { name: 'de_mirage', mode: 'casual' }, round: { phase },
    player: { steamid: '765', activity, state: { health }, weapons: {
      w0: { name: 'weapon_knife', type: 'Knife', state: active === 'weapon_knife' ? 'active' : 'holstered' },
      ...(rifle ? { w1: { name: 'weapon_ak47', type: 'Rifle', state: active === 'weapon_ak47' ? 'active' : 'holstered' } } : {}),
      w2: { name: 'weapon_glock', type: 'Pistol', state: active === 'weapon_glock' ? 'active' : 'holstered' },
      ...(grenade ? { w3: { name: 'weapon_flashbang', type: 'Grenade', state: active === 'weapon_flashbang' ? 'active' : 'holstered' } } : {}) } },
  }),
});

// SSE-Mitschnitt wie das Overlay
const events = [];
const ac = new AbortController();

await t('Start: Server läuft, Token wurde erneuert, EventSub abonniert', async () => {
  await waitFor(async () => { try { return (await fetch(`${base}/dashboard`)).ok; } catch { return false; } }, 10000, 'Server startet');
  await waitFor(() => mock.st.subscriptions >= 1, 8000, 'EventSub-Abo');
  yes(mock.st.refreshes >= 1, 'Refresh wurde nicht benutzt');
  eq(JSON.parse(fs.readFileSync(tokFile, 'utf8')).refreshToken, mock.st.refreshToken, 'neuer Refresh-Token gespeichert');
  (async () => {
    const res = await fetch(`${base}/events`, { signal: ac.signal });
    const dec = new TextDecoder(); let buf = '';
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i; while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (line.startsWith('data: ')) events.push(JSON.parse(line.slice(6))); }
    }
  })().catch(() => {});
  await waitFor(() => events.length >= 1, 3000, 'erster SSE-Zustand');
  // CSP ohne 'unsafe-inline' für Skripte: Seiten laden ihre Skripte als Dateien
  for (const pg of ['dashboard', 'overlay', 'setup']) {
    const r = await fetch(`${base}/${pg}`);
    const csp = r.headers.get('content-security-policy') || '';
    const html = await r.text();
    yes(/script-src 'self';/.test(csp) && !/<script>/.test(html) && html.includes(`/page-js/${pg}/0.js`), `${pg}: CSP ${csp}`);
    const js = await fetch(`${base}/page-js/${pg}/0.js`);
    yes(js.ok && /javascript/.test(js.headers.get('content-type')) && (await js.text()).length > 50, `${pg}: Skript ausgeliefert`);
  }
  eq((await fetch(`${base}/page-js/dashboard/9.js`)).status, 404, 'unbekanntes Seitenskript');

  eq(events[0].type, 'state');
});
// Die älteren Tests unten prüfen die klassischen Bits-Stufen - dafür das (standardmäßig aktive)
// Bits-Menü ausschalten. Das Bits-Menü hat weiter unten eigene Tests.
await api('bitsmenu', { enabled: false });
// ... und die alte Bits-Leiter (vor 2.0) einschalten, die neue aus: die älteren Tests rechnen mit 100/300/500/1000.
// Die neue Leiter (Goldener Kill & Co.) hat weiter unten eigene Tests.
const NEW_LADDER = ['bits_golden_kill', 'bits_round_name', 'bits_golden_frame', 'bits_round_curse', 'bits_boss_round', 'bits_parliament'];
const OLD_LADDER = ['bits_jump_spam', 'bits_ceasefire', 'bits_crosshair_big', 'bits_curse'];
for (const id of NEW_LADDER) await api('bits/action', { id, enabled: false });
for (const id of OLD_LADDER) await api('bits/action', { id, enabled: true });
await t('Setup-Fenster: /setup/api/consent setzt/bestätigt die Zustimmung mit Zeitstempel', async () => {
  const before = await setupApi('summary');
  yes(!!before.json.consent?.riskAcknowledgedAt, 'summary sollte die schon beim CLI-Setup gegebene Zustimmung zeigen');
  const r = await setupApi('consent', {});
  yes(r.json.ok && !!r.json.at && !Number.isNaN(Date.parse(r.json.at)), `consent-Antwort ungültig: ${JSON.stringify(r.json)}`);
  const after = await setupApi('summary');
  eq(after.json.consent.riskAcknowledgedAt, r.json.at, 'summary sollte den neuen Zeitstempel widerspiegeln');
});
await t('Setup-Fenster: vorhandene Twitch-Belohnung mit gleichem Titel wird übernommen statt doppelt angelegt', async () => {
  // Simuliert genau das: die Belohnung existiert auf Twitch noch von einem früheren Lauf, aber die
  // lokale Verknüpfung (rewards.json) ist weg - z. B. weil mit frischen lokalen Daten neu
  // eingerichtet wurde. Vorher lehnte Twitch das erneute Anlegen mit "Duplicate Reward" ab; jetzt
  // wird die vorhandene Belohnung per Titel automatisch wieder verknüpft.
  const rewardMapFile = path.join(A.data, 'rewards.json');
  const mapBefore = JSON.parse(fs.readFileSync(rewardMapFile, 'utf8'));
  const oldRid = Object.keys(mapBefore).find((rid) => mapBefore[rid] === 'shift_police');
  yes(oldRid, 'shift_police sollte schon mit Twitch verknüpft sein');
  delete mapBefore[oldRid];
  fs.writeFileSync(rewardMapFile, JSON.stringify(mapBefore));
  const before = mock.st.rewards.length;

  const r = await setupApi('rewards', {});
  yes(r.json.ok, `Abgleich fehlgeschlagen: ${JSON.stringify(r.json)}`);
  const row = r.json.results.find((x) => x.id === 'shift_police');
  eq(row?.state, 'übernommen', `shift_police sollte übernommen, nicht neu angelegt worden sein: ${JSON.stringify(row)}`);
  eq(mock.st.rewards.length, before, 'keine doppelte Belohnung sollte entstanden sein');

  const mapAfter = JSON.parse(fs.readFileSync(rewardMapFile, 'utf8'));
  eq(mapAfter[oldRid], 'shift_police', 'die alte Twitch-Belohnung sollte wieder verknüpft sein');
});
await t('Setup-Fenster: Belohnungen auf Twitch ohne zugehörige Aktion werden als solche gelistet und lassen sich löschen', async () => {
  const extra = await setupApi('rewards'); // GET - vorher: keine verwaisten Belohnungen
  eq(extra.json.unmatched.length, 0, 'vor dem Test sollte es keine verwaisten Belohnungen geben');
  // Eine Belohnung von Hand auf Twitch anlegen, die zu keiner ChaosCore-Aktion gehört.
  mock.st.rewards.push({ id: 'rwOrphan1', title: 'Von Hand angelegt', cost: 999, is_enabled: true });
  const withOrphan = await setupApi('rewards');
  yes(withOrphan.json.unmatched.some((r) => r.id === 'rwOrphan1' && r.title === 'Von Hand angelegt'), 'verwaiste Belohnung wurde nicht gelistet');
  const del = await setupApi('rewards/delete', { id: 'rwOrphan1' });
  yes(del.json.ok, `Löschen fehlgeschlagen: ${JSON.stringify(del.json)}`);
  yes(!mock.st.rewards.some((r) => r.id === 'rwOrphan1'), 'Belohnung wurde bei Twitch nicht gelöscht');
});
await t('Prüfungen (runChecks): kein Affiliate ist überhaupt kein Warn-/Fehlerzustand mehr (Twitch-Regel seit Mai 2026', async () => {
  // Eigener Prozess mit eigenen Daten nötig, da UCC_DATA_DIR in src/config.js beim ersten Import
  // fest einprogrammiert wird (wie bei den anderen Tests, die eine eigene Umgebung brauchen).
  const m5 = await startMock({ broadcasterType: '' });
  const E = mkEnv('e-affiliate-check', m5);
  const r = await run('scripts/setup.js', [], E.env, ['j', 'n', VALID_CLIENT_ID, '', '', '', 'n', 'j', 'n'].join('\n') + '\n');
  eq(r.code, 0, `Setup fehlgeschlagen: ${r.out.slice(-1500)}`);
  const script = path.join(tmp, 'affiliate-check.mjs');
  fs.writeFileSync(script, `import { runChecks } from ${JSON.stringify(path.join(ROOT, 'src', 'checks.js'))}; console.log(JSON.stringify(await runChecks('gui')));`);
  const out = await run(path.relative(ROOT, script), [], E.env);
  await m5.stop();
  eq(out.code, 0, `Check-Skript fehlgeschlagen: ${out.out.slice(-1500)}`);
  const res = JSON.parse(out.out.trim().split('\n').pop());
  const row = res.find((x) => /Affiliate/.test(x.label));
  yes(row, 'Channel-Status-Zeile fehlt');
  eq(row.level, 'ok', `Nicht-Affiliate sollte seit Twitchs Änderung (Mai 2026) überhaupt kein Warn-/Fehlerzustand mehr sein: ${JSON.stringify(row)}`);
});
await t('Liegen gebliebene Einlösung aus der Zwischenzeit wird erstattet', async () => { await done('stale1', 'CANCELED'); });
await t('Sicherheit: Admin-API, Host-Header, GSI-Token, keine Geheimnisse im Overlay-Stream', async () => {
  eq((await fetch(`${base}/api/status`)).status, 401);
  eq((await fetch(`${base}/api/status`, { headers: { 'x-admin-token': 'falsch' } })).status, 401);
  const code = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port: cfg.server.port, path: '/dashboard', headers: { Host: 'evil.example:80' } }, (r) => { r.resume(); resolve(r.statusCode); });
  });
  eq(code, 421, 'fremder Host');
  const bad = await fetch(`${base}/gsi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auth: { token: 'x' } }) });
  eq(bad.status, 403);
  const blob = JSON.stringify(events);
  for (const secret of [cfg.server.adminToken, cfg.server.gsiToken, mock.st.accessToken, mock.st.refreshToken]) yes(!blob.includes(secret), 'Geheimnis im Overlay-Stream');
});
await t('Einlösung wird ausgeführt und bei Twitch abgeschlossen (FULFILLED)', async () => {
  await done(redeem('Shift-Polizei', 'alice'));
  const s = await st();
  yes(s.recent.some((r) => r.action_id === 'shift_police' && r.status === 'done'), 'DB-Eintrag fehlt');
  yes(/Sende: hold Shift 5000/.test(srvOut), 'Effekt wurde nicht gesendet');
  yes(events.some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'alice'), 'Overlay-Alert fehlt');
  await waitFor(() => events.some((e) => e.type === 'state' && e.state.chaos > 0), 2000, 'Chaos-Level steigt');
});
await t('Fremde Belohnung wird ignoriert', async () => {
  mock.redeem({ id: 'x1', rewardId: 'fremd', user: 'alice' });
  await sleep(500); eq(status('x1'), undefined);
});
await t('Doppelt zugestellte Einlösung zählt nur einmal', async () => {
  const id = `r${++seq}`;
  mock.redeem({ id, rewardId: rw('Shift-Polizei'), user: 'alice' }); mock.redeem({ id, rewardId: rw('Shift-Polizei'), user: 'alice' });
  await done(id); await sleep(300);
  const n = (await st()).stats.find((x) => x.id === 'shift_police').n;
  eq(n, 2, 'Einlösungen in der DB');
});
await t('Zuschauer im Chat (nur Dashboard): Twitch-Liste mit Rollen, Abo, Farbe; Bots erkannt; ChaosCore-Werte; Folgen auf Klick; höchstens einmal pro Minute', async () => {
  mock.st.chatters.push({ user_id: 'u_alice', user_login: 'alice', user_name: 'alice' });
  mock.setRole('501', 'vip', true); mock.setRole('503', 'subscriber', true);
  try {
    const calls0 = mock.st.chatterCalls || 0;
    const r = (await api('viewers/now', {})).json;
    yes(r.ok && r.total === 5 && r.list.length === 5, JSON.stringify(r).slice(0, 300));
    const by = Object.fromEntries(r.list.map((v) => [v.login, v]));
    yes(by.testcaster.me && !by.testcaster.fresh && by.nightbot.bot && !by.nightbot.fresh, 'Streamer und Bot');
    yes(by.lena.vip === true && by.lena.mod === false && by.lena.color === '#FF7F50' && by.lena.created > 0 && by.lena.fresh, JSON.stringify(by.lena));
    yes(by.tom.sub && by.tom.sub.tier === 1 && !by.tom.sub.gift, JSON.stringify(by.tom));
    yes(!by.alice.fresh && by.alice.cc.count >= 1, `ChaosCore kennt alice: ${JSON.stringify(by.alice)}`);
    await api('viewers/now', {});
    eq(mock.st.chatterCalls, calls0 + 1, 'zweiter Aufruf kommt aus dem Speicher');
    await api('viewers/now', { force: true });
    eq(mock.st.chatterCalls, calls0 + 2, 'Aktualisieren fragt Twitch neu');
    const p = (await api('viewers/person', { id: '501' })).json;
    yes(p.ok && p.follows && p.follows.since > 0, JSON.stringify(p));
    eq((await api('viewers/person', { id: '503' })).json.follows, false, 'folgt nicht');
    eq((await api('viewers/person', { id: '../x' })).status, 400, 'nur Twitch-IDs');
  } finally {
    mock.st.chatters.pop();
    mock.setRole('501', 'vip', false); mock.setRole('503', 'subscriber', false);
  }
});
await t('Limit pro Zuschauer: dritte Einlösung wird erstattet (CANCELED)', async () => {
  const id = redeem('Shift-Polizei', 'alice'); await done(id, 'CANCELED');
  eq(await reasonOf('shift_police'), 'Limit pro Zuschauer erreicht');
});
await t('Cooldown: zweite starke Aktion direkt danach wird erstattet', async () => {
  await done(redeem('Routenwechsel', 'bob'));
  yes(events.some((e) => e.type === 'fx' && e.fx.type === 'route'), 'Route-Overlay fehlt');
  const id = redeem('Routenwechsel', 'carol'); await done(id, 'CANCELED');
  eq(await reasonOf('route_change'), 'Cooldown läuft noch');
});
await t('Zeitleiste je Einlösung: erledigt und erstattet lassen sich Schritt für Schritt nachvollziehen (Dashboard-API)', async () => {
  const rows = (await st()).recent;
  const steps = async (r) => (await api('redemption/timeline', { id: r.id })).json.events.map((e) => e.step);
  const ok = rows.find((r) => r.action_id === 'route_change' && r.status === 'done');
  const no = rows.find((r) => r.action_id === 'route_change' && r.status === 'refunded');
  yes(ok && no, 'beide Einlösungen im Verlauf');
  const a = await steps(ok);
  eq(a[0], 'received'); yes(a.includes('queued') && a.includes('running') && a.includes('done'), `Schritte: ${a}`);
  yes(a.indexOf('done') < a.lastIndexOf('twitch'), `Twitch-Bestätigung nach "done": ${a}`);
  const b = (await api('redemption/timeline', { id: no.id })).json;
  eq(b.source, 'twitch'); eq(b.events.at(-2).step, 'refunded'); eq(b.events.at(-2).detail, 'Cooldown läuft noch');
  eq(b.events.at(-1).step, 'twitch'); eq(b.events.at(-1).detail, 'CANCELED');
  eq((await api('redemption/timeline', { id: 999999 })).status, 404);
});
await t('Ohne CS2-Verbindung: Utility-Steuer wird erstattet statt blind zu feuern', async () => {
  await done(redeem('Utility-Steuer', 'dora'), 'CANCELED');
  eq(await reasonOf('utility_tax'), 'Braucht die CS2-Verbindung (GSI)');
});
await t('GSI: Aktion wartet im Freezetime und läuft erst, wenn die Runde live ist', async () => {
  yes((await gsiPost('freezetime')).ok, 'GSI akzeptiert');
  const id = redeem('Kein Zoom', 'erin');
  await sleep(600); eq(status(id), undefined, 'darf noch nicht laufen');
  yes((await st()).state.queue.length === 1, 'Queue-Länge');
  await gsiPost('live'); await done(id);
});
await t('GSI: Timeout im falschen Spielmoment erstattet die Punkte', async () => {
  await gsiPost('freezetime');
  const keep = setInterval(() => gsiPost('freezetime'), 1000);
  const id = redeem('ChaosCore entdeckt dich', 'finn');
  await done(id, 'CANCELED').finally(() => clearInterval(keep));
  eq(await reasonOf('unknown_sees'), 'Kein passender Spielmoment');
});
await t('Queue-Limit: vierte Einlösung wird sofort erstattet, die anderen laufen der Reihe nach', async () => {
  await gsiPost('freezetime');
  const a = redeem('Shift-Polizei', 'gina'), b = redeem('Feuerpause', 'hugo'), c = redeem('ChaosCore entdeckt dich', 'ivan');
  await waitFor(async () => (await st()).state.queue.length === 3, 3000, 'Queue = 3');
  const d = redeem('Knife Time', 'jule'); await done(d, 'CANCELED');
  eq(await reasonOf('knife_time'), 'Warteschlange ist voll');
  await gsiPost('live');
  for (const id of [a, b, c]) await done(id);
});
// Wechselt nach kurzer Zeit die aktive Waffe, wie es CS2 nach dem Tastendruck tun würde
const switchSoon = (weapon, ms = 150) => setTimeout(() => gsiPost('live', { active: weapon }), ms);
const mark = () => srvOut.length;
const since = (m) => srvOut.slice(m);

await t('Utility-Steuer: wählt die nächste Granate (Slot-Taste), prüft per GSI und wirft erst dann', async () => {
  await gsiPost('live'); const m = mark();
  switchSoon('weapon_flashbang');
  await done(await redeemFree('Utility-Steuer', 'kai'));
  yes(/press 4 ; wait 450/.test(since(m)), 'Slot-Taste (4) wurde nicht gedrückt');
  yes(/click 80 ; wait 700/.test(since(m)), 'Wurf fehlt');
  await gsiPost('live'); // zurück zur Hauptwaffe
});
await t('Utility-Steuer: klickt NIE, wenn keine Granate in der Hand ist (Punkte werden erstattet)', async () => {
  await gsiPost('live', { active: 'weapon_ak47' }); const m = mark();
  const id = await redeemFree('Utility-Steuer', 'kira');
  await done(id, 'CANCELED');
  eq(await reasonOf('utility_tax'), 'Granate konnte nicht gewählt werden');
  yes(!/click 80/.test(since(m)), 'Es wurde geklickt, obwohl keine Granate gewählt war');
  yes(/press 4 ; wait 450/.test(since(m)) && /press 8 ; wait 450/.test(since(m)) && /press Numpad8 ; wait 450/.test(since(m)), 'Weitere Versuche (Blend-Taste, Numpad8) fehlen');
});
await t('Utility-Steuer: zweiter Versuch über die Granaten-Taste klappt, wenn Slot-Taste nicht reicht', async () => {
  await gsiPost('live', { active: 'weapon_ak47' }); const m = mark();
  switchSoon('weapon_flashbang', 700); // erst nach dem ersten Versuch (Fenster 400 ms im Test)
  await done(await redeemFree('Utility-Steuer', 'kuno'));
  yes(/click 80/.test(since(m)), 'Wurf fehlt');
  await gsiPost('live');
});
await t('Eigene Flashbang: nutzt deine Blend-Taste (hier 8) und wirft automatisch', async () => {
  await gsiPost('live', { active: 'weapon_ak47' }); const m = mark();
  switchSoon('weapon_flashbang');
  await done(await redeemFree('Eigene Flashbang', 'lotta'));
  yes(/press 8 ; wait 450/.test(since(m)), 'Blend-Taste fehlt');
  yes(/click 80/.test(since(m)), 'Wurf fehlt');
  await gsiPost('live');
});
await t('Feuerpause: sperrt linke Maustaste (Programm UND im Spiel) und stellt sie wieder her', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Feuerpause', 'mona'));
  const o = since(m);
  yes(/oncleanup press NumpadMult ; press NumpadDiv ; release LButton ; block LButton ; wait 3000 ; unblock/.test(o), `Schritte falsch:\n${o.slice(-400)}`);
});
await t('Kein Zoom: sperrt rechte Maustaste (Programm UND im Spiel)', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Kein Zoom', 'nils'));
  yes(/oncleanup press NumpadAdd ; press NumpadSub ; release RButton ; block RButton ; wait 15000 ; unblock/.test(since(m)), 'Schritte falsch');
});
await t('ChaosCore entdeckt dich: schaut automatisch nach oben und wieder zurück', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('ChaosCore entdeckt dich', 'olga'));
  yes(/look 0 -55 25 12 ; wait 700 ; look 0 55 25 12/.test(since(m)), 'Blick-Bewegung fehlt');
});
await t('Bewegungssperre: lässt WASD los und sperrt es', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Bewegungssperre', 'paul'));
  yes(/release w a s d ; block w a s d ; wait 5000 ; unblock/.test(since(m)), 'Schritte falsch');
});
await t('WASD invertiert: tauscht Vor/Zurück und Links/Rechts', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('WASD invertiert', 'quentin'));
  yes(/swap w s ; swap s w ; swap a d ; swap d a ; wait 20000 ; unblock/.test(since(m)), 'Schritte falsch');
});
await t('Crosshair unsichtbar: aus und am Ende garantiert wieder an', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Crosshair unsichtbar', 'rosa'));
  yes(/oncleanup press Numpad2 ; press Numpad1 ; wait 20000/.test(since(m)), 'Schritte falsch');
});
await t('Sprung-Spam: presst die Sprung-Taste wiederholt', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Sprung-Spam', 'ina'));
  yes(/press Space 60 ; wait 110/.test(since(m)), 'Sprung-Tastenfolge fehlt');
});
await t('Scoreboard-Sicht: hält die Tab-Taste für die Dauer gedrückt', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Scoreboard-Sicht', 'jo'));
  yes(/hold Tab 4000/.test(since(m)), 'Scoreboard-Halten fehlt');
});
await t('Fadenkreuz riesig: vergrößert und stellt am Ende Größe UND Maus zurück', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Fadenkreuz riesig', 'uwe'));
  yes(/oncleanup press NumpadDot ; press Numpad0 ; wait 15000/.test(since(m)), 'Schritte falsch (muss @restoreExtra nutzen, nicht @xhOn)');
});
await t('Maus invertiert: invertiert vertikal und stellt am Ende Größe UND Maus zurück', async () => {
  await gsiPost('live'); const m = mark();
  await done(await redeemFree('Maus invertiert', 'tom'));
  yes(/oncleanup press NumpadDot ; press NumpadEnter ; wait 10000/.test(since(m)), 'Schritte falsch (muss @restoreExtra nutzen)');
});
await t('Kauf-Sperre: sperrt die Kauftaste befristet, auch außerhalb einer laufenden Runde', async () => {
  await gsiPost('freezetime'); const m = mark(); // "requires": [] -> läuft auch ohne "live"
  const id = await redeemFree('Kauf-Sperre', 'eva');
  await done(id);
  yes(/release b ; block b ; wait 25000 ; unblock/.test(since(m)), 'Schritte falsch');
});
await t('Waffensteuer läuft bis Rundenende und endet automatisch', async () => {
  await gsiPost('live');
  const id = await redeemFree('Waffensteuer', 'lea');
  await waitFor(async () => (await st()).state.current?.untilStop === true, 4000, 'Effekt aktiv');
  await sleep(300); eq(status(id), undefined, 'darf noch nicht fertig sein');
  await gsiPost('over'); await done(id);
});
await t('Not-Aus: stoppt Effekt, erstattet Queue, pausiert, danach Neustart möglich', async () => {
  await gsiPost('live');
  const a = await redeemFree('Pistol Only', 'max'); await waitFor(async () => (await st()).state.current?.untilStop, 4000, 'läuft');
  const b = redeem('Feuerpause', 'nina');
  yes((await api('panic', {})).json.ok, 'panic');
  await done(a, 'CANCELED'); await done(b, 'CANCELED');
  eq((await st()).state.paused, true, 'pausiert');
  const c = redeem('Feuerpause', 'otto'); await done(c, 'CANCELED');
  eq(await reasonOf('ceasefire'), 'ChaosCore ist gerade pausiert');
  await api('pause', { paused: false }); eq((await st()).state.paused, false);
  await gsiPost('live'); await done(redeem('Feuerpause', 'pia'));
});
await t('ChaosCore-Fluch: Schicksalsrad wählt eine Challenge und führt sie aus', async () => {
  await gsiPost('live', { active: 'weapon_flashbang' }); // Granate in der Hand, damit auch eine gezogene Utility-Challenge klappt
  const id = redeem('ChaosCore-Fluch', 'quin');
  await waitFor(() => events.some((e) => e.type === 'fx' && e.fx.type === 'wheel'), 4000, 'Rad');
  const w = events.filter((e) => e.type === 'fx' && e.fx.type === 'wheel').pop().fx;
  yes(w.options.includes(w.winner) && w.options.length >= 5, 'Rad-Daten');
  await gsiPost('over'); await sleep(100); await gsiPost('live', { active: 'weapon_flashbang' }); // beendet eine evtl. gewählte until_stop-Challenge
  await done(id, 'FULFILLED').catch(async () => { await gsiPost('over'); await done(id); });
});
await t('Aufräumen: nach hartem Abbruch werden Tasten im Spiel wiederhergestellt', async () => {
  const { cleanupLines } = await import('../src/bridge.js');
  const c = cleanupLines(['oncleanup press NumpadMult', 'press NumpadDiv', 'hold Shift 5000', 'oncleanup press NumpadAdd']);
  // Praxistest 15.11.: auch gerade getippte Tasten, Tausch-Ziele und die Maustaste werden losgelassen.
  eq(c.join(' ; '), 'up NumpadDiv ; up Shift ; press NumpadMult ; press NumpadAdd');
  const c2 = cleanupLines(['swap w s', 'click 80', 'press e', 'hold e 100']);
  eq(c2.join(' ; '), 'up s ; up LButton ; up e', 'Tausch-Ziel, Maustaste und doppelte Tasten');
});
await t('CS2-Binds: Maus-Sperre, Crosshair, Granaten und Wiederherstellung sind enthalten', async () => {
  const { bindsCfg, BINDS_VERSION, cs2KeyName } = await import('../src/cs2.js');
  const { DEFAULTS } = await import('../src/config.js');
  const x = bindsCfg({ crosshairAlpha: 180, crosshairSize: 5, crosshairBigSize: 80, mPitch: 0.022, restoreMouseBinds: true }, DEFAULTS.keys);
  // Praxistest 15.11.: CS2 kennt nur kp_0-kp_9/kp_divide/..., Granaten nur
  // über slot6-10, Fadenkreuz über "crosshair 0/1", cl_crosshair_length und cl_crosshaircolor_r/g/b.
  for (const need of ['bind kp_divide "-attack; unbind mouse1"', 'bind kp_multiply "bind mouse1 +attack"', 'bind kp_minus "-attack2; unbind mouse2"', 'bind kp_plus "bind mouse2 +attack2"',
    'bind kp_1 "crosshair 0"', 'bind kp_2 "crosshair 1"', 'bind kp_7 "slot6"', 'bind kp_8 "slot7"', 'bind kp_9 "slot8"', 'bind kp_4 "slot10"', 'bind kp_5 "slot9"',
    'bind kp_0 "cl_crosshair_length 80"', 'bind kp_enter "m_pitch -0.022"', 'bind kp_del "ucc_restore"', 'cl_crosshair_length 5; m_pitch 0.022; cl_crosshaircolor_r 50; cl_crosshaircolor_g 250; cl_crosshaircolor_b 50"', 'bind kp_6 "lastinv"',
    'cl_crosshaircolor_r 255; cl_crosshaircolor_g 0; cl_crosshaircolor_b 0', `ucc-binds-version: ${BINDS_VERSION}`]) yes(x.includes(need), `fehlt: ${need}`);
  yes(BINDS_VERSION >= 8, 'BINDS_VERSION muss mindestens 8 sein, damit bestehende Installationen die neuen Binds bekommen');
  // Diese Source-1-Namen und alten Befehle lehnt CS2 ab bzw. ignoriert sie - sie dürfen nicht mehr vorkommen.
  for (const bad of ['kp_home', 'kp_end', 'kp_ins', 'kp_uparrow', 'kp_downarrow', 'kp_leftarrow', 'kp_rightarrow', 'kp_pgup', 'kp_pgdn', 'kp_slash', 'use weapon_', 'cl_crosshairusealpha', 'cl_crosshairsize', 'cl_crosshaircolor ']) {
    yes(!x.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n').includes(bad), `veraltet/ungültig in CS2: ${bad}`);
  }
  yes(/alias ucc_restore ".*crosshair 1;.*cl_crosshair_length 5; m_pitch 0\.022; cl_crosshaircolor_r 50; cl_crosshaircolor_g 250; cl_crosshaircolor_b 50"/.test(x), 'Sicherheitsnetz stellt Fadenkreuz/Länge/Maus/Farbe nicht zurück');
  // Eigene Farbe: Wiederherstellung nutzt sie.
  const own = bindsCfg({ crosshairColor: [0, 255, 255] }, DEFAULTS.keys);
  yes(own.includes('cl_crosshaircolor_r 0; cl_crosshaircolor_g 255; cl_crosshaircolor_b 255"'), 'eigene Fadenkreuz-Farbe wird nicht wiederhergestellt');
  yes(!/\bF1[3-9]\b|\bF2[0-4]\b/i.test(x), 'F13-F24 darf nicht vorkommen (Source kennt sie nicht)');
  yes(/^ucc_restore$/m.test(x), 'Sicherheitsnetz fehlt');
  yes(!/^ucc_restore$/m.test(bindsCfg({ restoreMouseBinds: false }, DEFAULTS.keys)), 'Sicherheitsnetz sollte abschaltbar sein');
  eq(cs2KeyName('F20'), null, 'F20 ist nicht bindbar'); eq(cs2KeyName('Numpad0'), 'kp_0'); eq(cs2KeyName('NumpadDiv'), 'kp_divide'); eq(cs2KeyName('Q'), 'q');
  yes(!/^\s*cl_crosshairstyle/m.test(x) && !/ucc_restore "[^"]*cl_crosshairstyle/.test(x), 'ohne bekanntes Fadenkreuz darf ChaosCore keinen Stil setzen');
});

await t('Wiederherstellung: Not-Aus setzt alles zurück, regulär doppelt gesendet, überlebt einen Neustart; restoreExtra ruft ucc_restore', async () => {
  const { bindsCfg } = await import('../src/cs2.js');
  const { DEFAULTS } = await import('../src/config.js');
  const x = bindsCfg(DEFAULTS.game, DEFAULTS.keys);
  yes(x.includes('ucc-binds-version: 12'), 'Binds-Version 12');
  const dot = x.split('\n').find((l) => l.startsWith(`bind kp_del `));
  eq(dot, 'bind kp_del "ucc_restore"', 'Wiederherstellungs-Taste = komplettes Sicherheitsnetz');
  // Bridge in eigenem Prozess (eigener Datenordner), Simulation
  const dir = fs.mkdtempSync(path.join(tmp, 'restore-'));
  const script = `
    import { createBridge, restorePresses } from ${JSON.stringify(pathToFileURL(path.join(ROOT, 'src', 'bridge.js')).href)};
    import { DEFAULTS } from ${JSON.stringify(pathToFileURL(path.join(ROOT, 'src', 'config.js')).href)};
    import fs from 'node:fs'; import path from 'node:path';
    const cfg = structuredClone(DEFAULTS); const k = cfg.keys;
    const file = path.join(process.env.UCC_DATA_DIR, 'run', 'restore-pending.json');
    const out = {};
    const b = createBridge(cfg); b.setRestoreGate(() => true);
    const h = b.run(['oncleanup press ' + k.restoreExtra, 'press ' + k.mouseInv, 'wait 2000']);
    out.inflight = JSON.parse(fs.readFileSync(file, 'utf8')).inflight;
    await h.done; await new Promise((r) => setTimeout(r, 200));
    out.again = b.history.some((e) => e[0] === 'again' && e[1] === 'press ' + k.restoreExtra);
    out.fileGone = !fs.existsSync(file);
    b.restore(); out.restore = b.history.find((e) => e[0] === 'restore');
    out.expected = restorePresses(cfg);
    // "Absturz" mitten im Effekt: die Datei vom letzten Lauf bleibt liegen
    fs.writeFileSync(file, JSON.stringify({ pending: [], inflight: [['press ' + k.restoreExtra]] }));
    const b2 = createBridge(cfg); b2.setRestoreGate(() => true);
    out.recovered = b2.history.some((e) => e[0] === 'deferred' && e.includes('press ' + k.restoreExtra));
    out.fileGone2 = !fs.existsSync(file);
    // neue Runde nach einem Effekt mit Wiederherstellung: noch einmal senden
    b.roundStarted(); out.round = b.history.filter((e) => e[0] === 'again').length;
    console.log(JSON.stringify(out));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, UCC_DATA_DIR: dir, UCC_BRIDGE: 'mock', UCC_TIME_SCALE: '0.02' }, encoding: 'utf8' });
  const o = JSON.parse(r.stdout.trim().split('\n').pop() || '{}');
  yes(Array.isArray(o.inflight) && o.inflight[0]?.includes(`press ${DEFAULTS.keys.restoreExtra}`), `während des Effekts gemerkt: ${r.stderr}`);
  yes(o.again, 'nach regulärem Ende ein zweites Mal gesendet');
  yes(o.fileGone, 'danach nichts mehr offen');
  eq(JSON.stringify(o.restore?.slice(1)), JSON.stringify(o.expected), 'Not-Aus drückt alle Wiederherstellungs-Tasten');
  yes(o.expected.includes(`press ${DEFAULTS.keys.restoreExtra}`), 'inklusive Maus/Fadenkreuz (restoreExtra)');
  yes(o.recovered && o.fileGone2, 'offene Wiederherstellung nach Neustart nachgeholt');
  eq(o.round, 2, 'beim Rundenstart noch einmal');
});

await t('Highlight-Titel: Runde und Map stehen nie doppelt im Titel', async () => {
  const { TitleMaker } = await import('../src/highlight-titles.js');
  for (const locale of ['de', 'en']) for (const tone of ['frech', 'episch', 'trocken']) {
    let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const tm = new TitleMaker({ locale, tone, rand });
    for (let i = 0; i < 120; i++) {
      const round = 10 + i, map = ['de_inferno', 'de_mirage', 'de_nuke'][i % 3];
      const type = ['streak', 'chaos_death', 'clutch'][i % 3];
      const t = tm.make({ type, kills: 3 + (i % 3), round, map, user: 'Lena', effect: 'Maus-Drift', secs: 5 });
      const mapN = map.slice(3).replace(/^./, (c) => c.toUpperCase());
      yes((t.match(new RegExp(`\\b${round}\\b`, 'g')) || []).length <= 1, `Runde doppelt: ${t}`);
      yes(t.split(mapN).length - 1 <= 1, `Map doppelt: ${t}`);
    }
  }
});

await t('Fadenkreuz riesig: funktioniert mit jedem Fadenkreuz-Stil und stellt genau das eigene Fadenkreuz wieder her', async () => {
  const { bindsCfg, readUserCrosshair } = await import('../src/cs2.js');
  const { DEFAULTS } = await import('../src/config.js');
  const f = path.join(tmp, 'cs2_user_convars_0_slot0.vcfg');
  const vcfg = (style) => `"config"\n{\n\t"convars"\n\t{\n\t\t"cl_crosshairstyle"\t\t"${style}"\n\t\t"cl_crosshair_length"\t\t"6.5"\n\t\t"cl_crosshair_gap"\t\t"2"\n\t\t"cl_crosshaircolor_r"\t\t"0"\n\t\t"cl_crosshaircolor_g"\t\t"255"\n\t\t"cl_crosshaircolor_b"\t\t"200"\n\t\t"cl_crosshaircolor_a"\t\t"180"\n\t}\n}\n`;
  // kp_del ruft das Sicherheitsnetz "ucc_restore" (seit Binds 11) - geprüft wird, was darin steht.
  const binds = (xh) => {
    const lines = bindsCfg(DEFAULTS.game, DEFAULTS.keys, xh).split('\n');
    const b = Object.fromEntries(lines.filter((l) => /^bind kp_(0|del) /.test(l)).map((l) => [l.split(' ')[1], l.slice(l.indexOf('"'))]));
    eq(b.kp_del, '"ucc_restore"', 'kp_del ruft ucc_restore');
    const al = lines.find((l) => l.startsWith('alias ucc_restore '));
    b.kp_del = '"' + al.slice(al.indexOf('"') + 1).replace(/^bind mouse1 \+attack; bind mouse2 \+attack2; /, '').replace(/crosshair 1; cl_crosshaircolor_a \d+; /, '');
    return b;
  };
  for (const style of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    fs.writeFileSync(f, vcfg(style));
    const xh = readUserCrosshair(f);
    eq(JSON.stringify(xh), JSON.stringify({ style, length: 6.5, color: [0, 255, 200], alpha: 180 }), `Stil ${style} gelesen`);
    const b = binds(xh);
    const line = [0, 2, 4, 5, 7].includes(style);
    // riesig: Linien-Stile behalten ihren Stil, Kreis/Punkt/Quadrat werden kurz zum Kreuz (sonst sieht man keine Länge)
    eq(b.kp_0, line ? '"cl_crosshair_length 80"' : '"cl_crosshairstyle 4; cl_crosshair_length 80"', `riesig bei Stil ${style}`);
    // zurück: eigener Stil (falls umgeschaltet), eigene Länge und Farbe
    yes(b.kp_del.startsWith(line ? '"cl_crosshair_length 6.5;' : `"cl_crosshairstyle ${style}; cl_crosshair_length 6.5;`) && b.kp_del.includes('cl_crosshaircolor_r 0; cl_crosshaircolor_g 255; cl_crosshaircolor_b 200'), `zurück bei Stil ${style}: ${b.kp_del}`);
  }
  eq(readUserCrosshair(path.join(tmp, 'gibt-es-nicht.vcfg')), null, 'fehlende Datei: Ersatzwerte aus der Einstellung');
});
await t('Update: alte actions.json bekommt neue Effekte, eigene Preise und Schalter bleiben', async () => {
  const dir = path.join(tmp, 'migrate'); fs.mkdirSync(dir, { recursive: true });
  const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'actions.default.json'), 'utf8'));
  const old = structuredClone(def); delete old.schema;
  const find = (id) => old.actions.find((a) => a.id === id);
  find('ceasefire').effect = { steps: ['block LButton', 'wait 3000', 'unblock'] }; find('ceasefire').cost = 777; find('shift_police').enabled = false;
  Object.assign(find('movement_lock'), { enabled: false, legacy: true }); find('wasd_invert').customEffect = true; find('wasd_invert').effect = { steps: ['wait 1'] };
  old.curse.pool = ['shift_police'];
  old.schema = 3; old.actions = old.actions.filter((x) => x.id !== 'clip_that'); // Stand 2.0: ohne "Clip das!"
  fs.writeFileSync(path.join(dir, 'actions.json'), JSON.stringify(old));
  const script = path.join(tmp, 'migrate.mjs');
  fs.writeFileSync(script, `import { loadActions } from ${JSON.stringify(path.join(ROOT, 'src', 'config.js'))}; const a = loadActions(); console.log(JSON.stringify({ cease: a.byId.get('ceasefire'), shift: a.byId.get('shift_police').enabled, ml: a.byId.get('movement_lock'), wi: a.byId.get('wasd_invert').effect, pool: a.curse.pool, clip: a.byId.get('clip_that') }));`);
  const r = await run(path.relative(ROOT, script), [], { ...process.env, UCC_DATA_DIR: dir, NO_COLOR: '1' });
  const o = JSON.parse(r.out.trim().split('\n').pop());
  yes(o.clip && o.clip.effect.dynamic === 'clip' && o.clip.cost === 2000 && o.clip.cooldownSec === 120, `"Clip das!" kommt beim Update dazu: ${JSON.stringify(o.clip)}`);
  yes(o.cease.effect.steps.includes('press @fireOff'), 'neuer Effekt fehlt'); eq(o.cease.cost, 777, 'eigener Preis bleibt'); eq(o.shift, false, 'eigener Schalter bleibt');
  eq(o.ml.enabled, true, 'früher "alte" Aktion ist jetzt aktiv'); yes(!o.ml.legacy, 'legacy-Flag bleibt');
  eq(o.wi.steps[0], 'wait 1', 'customEffect bleibt unangetastet');
  yes(o.pool.includes('shift_police') && o.pool.includes('movement_lock'), 'Fluch-Pool ergänzt');
});
await t('Aktionstexte: neue Installation mit Locale "en" bekommt englische Titel/Texte, ohne "_en"-Reste in der gespeicherten Datei', async () => {
  const dir = path.join(tmp, 'i18n-fresh'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ server: { locale: 'en' } }));
  const script = path.join(tmp, 'i18n-fresh.mjs');
  fs.writeFileSync(script, `import { loadActions, loadBitsActions } from ${JSON.stringify(path.join(ROOT, 'src', 'config.js'))}; const a = loadActions('cs2'); const b = loadBitsActions(); console.log(JSON.stringify({ title: a.byId.get('unknown_sees').title, flavor: a.byId.get('unknown_sees').flavor, hasEnField: 'title_en' in a.byId.get('unknown_sees'), bitsTitle: b.byId.get('bits_ceasefire').title }));`);
  const r = await run(path.relative(ROOT, script), [], { ...process.env, UCC_DATA_DIR: dir, NO_COLOR: '1' });
  const o = JSON.parse(r.out.trim().split('\n').pop());
  eq(o.title, 'ChaosCore is watching', 'englischer Titel fehlt bei Locale "en"');
  eq(o.flavor, 'ChaosCore is watching you.', 'englischer Flavor-Text fehlt bei Locale "en"');
  yes(!o.hasEnField, '"_en"-Feld hätte in der gespeicherten data/actions.json nicht auftauchen dürfen');
  eq(o.bitsTitle, 'Bits Ceasefire', 'englischer Bits-Titel fehlt bei Locale "en"');
});
await t('Aktionstexte: Migration lokalisiert Prompt/Flavor, lässt einen eigenen Titel aber unberührt', async () => {
  const dir = path.join(tmp, 'i18n-migrate'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ server: { locale: 'en' } }));
  const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'actions.default.json'), 'utf8'));
  const old = structuredClone(def); delete old.schema;
  // Alte, deutsche Prompt/Flavor-Reste (vor dem "_en"-Feld) UND ein vom Streamer selbst
  // umbenannter Titel - genau der Fall, den eine Migration nicht überschreiben darf.
  const shift = old.actions.find((a) => a.id === 'shift_police');
  shift.title = 'Meine eigene Bezeichnung'; shift.prompt = 'Alter deutscher Text.'; shift.flavor = 'Alter Flavor.';
  delete shift.title_en; delete shift.prompt_en; delete shift.flavor_en;
  fs.writeFileSync(path.join(dir, 'actions.json'), JSON.stringify(old));
  const script = path.join(tmp, 'i18n-migrate.mjs');
  fs.writeFileSync(script, `import { loadActions } from ${JSON.stringify(path.join(ROOT, 'src', 'config.js'))}; const a = loadActions('cs2'); const s = a.byId.get('shift_police'); console.log(JSON.stringify({ title: s.title, prompt: s.prompt, flavor: s.flavor }));`);
  const r = await run(path.relative(ROOT, script), [], { ...process.env, UCC_DATA_DIR: dir, NO_COLOR: '1' });
  const o = JSON.parse(r.out.trim().split('\n').pop());
  eq(o.title, 'Meine eigene Bezeichnung', 'ein eigener Titel hätte bei der Migration nicht überschrieben werden dürfen');
  eq(o.prompt, 'Walk only for 5 seconds.', 'Prompt hätte bei Locale "en" auf Englisch migriert werden müssen');
  eq(o.flavor, '5 seconds of mandatory sneaking.', 'Flavor hätte bei Locale "en" auf Englisch migriert werden müssen');
});
await t('Overlay-Daten: Verlauf (wer hat zuletzt was ausgelöst) und Top-Einlöser nach Anzahl', async () => {
  const s = (await st()).state;
  yes(s.history.length >= 3, 'Verlauf zu kurz');
  const h = s.history[0];
  yes(h.user && h.title && h.color && h.ts > 0, 'Verlauf-Eintrag unvollständig');
  yes(s.history.every((x, i, a) => i === 0 || a[i - 1].ts >= x.ts), 'Verlauf nicht neueste zuerst');
  yes(s.hall.every((x, i, a) => i === 0 || a[i - 1].total >= x.total), 'Top-Liste nicht nach Einlösungen sortiert');
  eq(s.overlay.history, true); eq(s.overlay.top, true);
  yes(/class="panel" id="history"|id="history"/.test(fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8')), 'Verlauf-Panel fehlt im Overlay');
});
await t('Top-Einlöser "heute" und "Neuer Platz 1": Überholen löst die Meldung genau einmal aus', async () => {
  const s0 = (await st()).state;
  yes(Array.isArray(s0.hallToday) && s0.hallToday.length >= 2, 'Rangliste "heute" fehlt');
  yes(s0.hallToday.every((x, i, a) => i === 0 || a[i - 1].total >= x.total), 'Rangliste "heute" nicht sortiert');
  eq(s0.overlay.topMode, 'both');
  const lead = s0.hallToday[0];
  const n0 = events.filter((e) => e.type === 'fx' && e.fx.type === 'newleader').length;
  await gsiPost('live');
  for (const a of ['Feuerpause', 'Shift-Polizei', 'Kein Zoom', 'Knife Time', 'Bewegungssperre']) {
    const id = await redeemFree(a, 'zed'); await done(id);
    if ((await st()).state.hallToday[0].name === 'zed') break;
  }
  const s1 = (await st()).state;
  eq(s1.hallToday[0].name, 'zed', 'zed sollte jetzt vorne liegen');
  yes(s1.hallToday[0].total > lead.total, 'Zähler stimmt nicht');
  await waitFor(() => events.filter((e) => e.type === 'fx' && e.fx.type === 'newleader').length > n0, 3000, 'newleader-Event');
  const ev = events.filter((e) => e.type === 'fx' && e.fx.type === 'newleader').pop().fx;
  eq(ev.user, 'zed'); eq(ev.prev, lead.name); eq(ev.scope, 'today');
  const n1 = events.filter((e) => e.type === 'fx' && e.fx.type === 'newleader').length;
  const id = await redeemFree('Feuerpause', 'zed').catch(() => null); if (id) await done(id).catch(() => {});
  eq(events.filter((e) => e.type === 'fx' && e.fx.type === 'newleader').length, n1, 'darf nicht erneut auslösen, wenn der Spitzenreiter gleich bleibt');
});
await t('Overlay-Skript: Syntax in Ordnung und Heute/Gesamt-Wechsel vorhanden', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8');
  const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  new Function(js); // wirft bei Syntaxfehler
  yes(/hallToday/.test(js) && /newleader/.test(js) && /topRotateSec/.test(js), 'Funktionen fehlen');
  yes(/on-soft/.test(js) && /reduceFlash/.test(js), 'Reduzierte-Blitz-Effekte fehlt im Overlay-Skript');
});
await t('Dashboard-Skript: Syntax in Ordnung, alle Knöpfe haben einen Klick-Handler', async () => {
  const html = dashboardSource();
  // Seit dem Design-Umschalter gibt es im <head> ein winziges zweites
  // <script>, das das gespeicherte Theme so früh wie möglich setzt (gegen Aufblitzen im falschen
  // Design) - lastIndexOf statt indexOf, damit wirklich das große Haupt-Skript am Seitenende geprüft
  // wird, nicht das kurze Kopf-Skript.
  const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  new Function(js); // wirft bei Syntaxfehler
  // Jeder <button id="..."> im Markup muss im Skript auch wirklich verdrahtet sein (sonst wirkt er
  // im Dashboard wie ein funktionierendes Feature, tut aber nichts).
  const buttonIds = [...html.matchAll(/<button[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  for (const id of buttonIds) {
    yes(new RegExp(`\\$\\('${id}'\\)\\.(onclick|addEventListener)`).test(js), `Button #${id} hat keinen Klick-Handler`);
  }
  // die GSI-Status-Ampel darf nur erscheinen, wenn das aktive Profil
  // GSI überhaupt unterstützt (kein generischer Chip für jedes Spiel).
  const chipsBlock = js.slice(js.indexOf('const chips ='), js.indexOf("$('chips').replaceChildren"));
  yes(/if\s*\(\s*s\.game\s*&&\s*s\.game\.supportsGsi\s*\)/.test(chipsBlock), 'GSI-Chip ist nicht an s.game.supportsGsi gebunden');
  yes(/\$\('gameProfile'\)/.test(js), 'Profil-Dropdown (#gameProfile) wird im Skript nicht befüllt/synchronisiert');
  // die Onboarding-Karte existiert, zeigt die Feature-Übersicht
  // und prüft die Einrichtungs-Checkliste live über dieselbe /api/checks-Route wie "Systemcheck".
  yes(/<details class="card[^"]*" id="onboarding"/.test(html), 'Onboarding-Karte fehlt im Markup');
  yes(/id="onboardingFeatures"/.test(html) && /id="onboardingChecklist"/.test(html), 'Onboarding-Feature-Liste oder -Checkliste fehlt im Markup');
  yes(/onboardingFeatures.*api\('checks'\)/s.test(js) || /api\('checks'\)[\s\S]*onboardingChecklist/.test(js), 'Onboarding-Checkliste ruft /api/checks nicht ab');
});
await t('Setup-Skript: Syntax in Ordnung, jeder POST-Aufruf schickt einen Body (Methode sonst fälschlich GET)', async () => {
  // Bug aus dem ersten echten Test: api('consent') ohne zweites Argument wählte
  // in der api()-Hilfsfunktion GET statt POST (body === undefined -> 'GET'), der Server kennt aber
  // nur "POST consent" - Ergebnis: 404 "Unbekannt" direkt nach dem Setzen des Zustimmungs-Hakens.
  // Dieser Test prüft das systematisch für ALLE POST-only-Routen aus src/server.js, nicht nur für
  // consent, damit derselbe Fehler nicht an anderer Stelle erneut passieren kann.
  const html = fs.readFileSync(path.join(ROOT, 'web', 'setup.html'), 'utf8');
  const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  new Function(js); // wirft bei Syntaxfehler
  const serverJs = fs.readFileSync(path.join(ROOT, 'src', 'server.js'), 'utf8');
  const setupBlock = serverJs.slice(serverJs.indexOf("p.startsWith('/setup/api/')"), serverJs.indexOf('default: return json(res, 404'));
  const getRoutes = [...setupBlock.matchAll(/case 'GET ([a-z/-]+)':/g)].map((m) => m[1]);
  // Routen, die es NUR als POST gibt (z. B. "rewards" gibt es als GET *und* POST - ein Aufruf ohne
  // Body ist dort das legitime GET, deshalb hier ausgenommen; nur eindeutige POST-only-Routen
  // prüfen, sonst falscher Alarm).
  const postOnlyRoutes = [...setupBlock.matchAll(/case 'POST ([a-z/-]+)':/g)].map((m) => m[1]).filter((r) => !getRoutes.includes(r));
  yes(postOnlyRoutes.includes('consent'), 'Testdaten-Annahme falsch: "consent" sollte eine POST-only-Route sein');
  for (const route of postOnlyRoutes) {
    const calls = [...js.matchAll(new RegExp(`api\\('${route.replace(/\//g, '\\/')}'([^)]*)\\)`, 'g'))];
    yes(calls.length > 0, `Route "${route}" wird im Setup-Skript gar nicht aufgerufen`);
    for (const c of calls) yes(c[1].trim().startsWith(','), `api('${route}') ohne Body wäre fälschlich GET statt POST (genau der Fehler "Unbekannt")`);
  }
});
await t('Dashboard-Fenster: ohne Browser/Test-Modus passiert nichts, App-Suche stürzt nicht ab', async () => {
  const { openDashboard, findAppBrowser } = await import('../src/util.js');
  process.env.UCC_NO_OPEN = '1';
  eq(openDashboard('http://127.0.0.1:1/x', 'app', path.join(tmp, 'profile')), undefined);
  const p = findAppBrowser(); yes(p === null || typeof p === 'string');
});
await t('Daily Contract wird nach mehreren verschiedenen Zuschauern erfüllt', async () => {
  yes((await st()).state.contract.done, 'Contract-Status');
  yes(events.some((e) => e.type === 'fx' && e.fx.type === 'contract'), 'Contract-Event');
  yes((await st()).state.hall.length >= 3, 'Hall of Chaos');
});
await t('Dashboard-Schalter: ausgeschaltet = Belohnung auf Twitch gelöscht (offene Einlösungen erstattet), eingeschaltet = neu angelegt', async () => {
  const oldRid = rw('Shift-Polizei');
  mock.st.stale[oldRid] = [{ id: 'openShift1', user_id: '77', user_login: 'wartend', reward: { id: oldRid } }];
  const r = await api('action', { id: 'shift_police', enabled: false });
  yes(r.json.ok && !r.json.warning, `Antwort ${JSON.stringify(r.json)}`);
  yes(!mock.st.rewards.some((x) => x.id === oldRid) && mock.st.rewardDeletes.includes(oldRid), 'Belohnung auf Twitch gelöscht');
  eq(mock.st.redemptionStatus.openShift1, 'CANCELED', 'offene Einlösung vor dem Löschen erstattet');
  delete mock.st.stale[oldRid];
  await api('action', { id: 'shift_police', enabled: true });
  yes(rw('Shift-Polizei') && rw('Shift-Polizei') !== oldRid, 'beim Einschalten neu angelegt');
  await done(await redeemFree('Shift-Polizei', 'rolf')); // neue Belohnung löst aus (und läuft zu Ende)
});
await t('Dashboard: eigene Belohnung anlegen, umschalten und löschen (mit Twitch synchron)', async () => {
  const r1 = await api('action/add', { title: 'Mate-Roast', cost: 777, category: 'small', prompt: 'Ich roaste meinen Mate live.' });
  yes(r1.json.ok && !r1.json.warning, `Anlegen fehlgeschlagen: ${JSON.stringify(r1.json)}`);
  const id = r1.json.id;
  yes(/^custom_/.test(id), 'eigene ID erwartet');
  yes(mock.st.rewards.some((rw2) => rw2.title === 'Mate-Roast' && rw2.cost === 777), 'Belohnung wurde nicht bei Twitch angelegt');
  const s1 = await st();
  const a = s1.actions.find((x) => x.id === id);
  yes(a && a.custom && a.linked && a.enabled, 'neue Aktion fehlt/nicht verbunden im Status');
  // doppelter Titel wird abgelehnt
  const dup = await api('action/add', { title: 'Mate-Roast', cost: 10, category: 'small' });
  yes(!dup.json.ok && /Titel/.test(dup.json.error || ''), 'doppelter Titel hätte abgelehnt werden müssen');
  // löschen entfernt sie lokal und bei Twitch
  const del = await api('action/delete', { id });
  yes(del.json.ok && !del.json.warning, `Löschen fehlgeschlagen: ${JSON.stringify(del.json)}`);
  yes(!mock.st.rewards.some((rw2) => rw2.title === 'Mate-Roast'), 'Belohnung wurde bei Twitch nicht gelöscht');
  const s2 = await st();
  yes(!s2.actions.some((x) => x.id === id), 'gelöschte Aktion steht noch im Status');
  // mitgelieferte Aktionen lassen sich nicht löschen
  const protectedDel = await api('action/delete', { id: 'shift_police' });
  yes(!protectedDel.json.ok && /gelöscht/.test(protectedDel.json.error || ''), 'mitgelieferte Aktion hätte geschützt sein müssen');
  // Regressionstest für einen beim Testen der Warteschlange gefundenen Bug: eine abgelehnte Löschung
  // (geschützt) darf die Twitch-Belohnung NICHT trotzdem entfernen - sonst bleibt die Aktion lokal
  // bestehen, aber ohne zugehörige Belohnung auf Twitch ("verwaist").
  yes(mock.st.rewards.some((r) => r.title === 'Shift-Polizei'), 'eine abgelehnte, geschützte Löschung hätte die Twitch-Belohnung nicht entfernen dürfen');
});
await t('Dashboard: Preis einer mitgelieferten Aktion ändern (mit Twitch synchron)', async () => {
  const r = await api('action/update', { id: 'movement_lock', cost: 999 });
  yes(r.json.ok && !r.json.warning, `Preisänderung fehlgeschlagen: ${JSON.stringify(r.json)}`);
  yes(mock.st.rewardPatches.some((p) => p.id === rw('Bewegungssperre') && p.cost === 999), 'Twitch-Preisupdate fehlt');
  eq((await st()).actions.find((a) => a.id === 'movement_lock').cost, 999);
  const bad = await api('action/update', { id: 'movement_lock', cost: 0 });
  yes(!bad.json.ok, 'Preis 0 hätte abgelehnt werden müssen');
  await api('action/update', { id: 'movement_lock', cost: 350 }); // zurücksetzen
});
await t('Twitch-Abgleich: löscht alles von ChaosCore, legt die gewählten neu an, auch bei Doppelklick, Störung und fremden Belohnungen', async () => {
  // Ausgangslage: ein alter ChaosCore-Rest ohne Effekt, eine von Hand angelegte Belohnung (fremd, nicht löschbar)
  mock.st.rewards.push({ id: 'rwOld1', title: 'Alte Belohnung', cost: 100, is_enabled: true });
  mock.st.rewards.push({ id: 'rwHand1', title: 'Von Hand: Wasser trinken', cost: 50, is_enabled: true, foreign: true });
  mock.st.failCreate = 2; // zwei Twitch-Störungen beim Anlegen -> wiederholen
  const want = (await st()).actions.filter((a) => a.enabled).map((a) => a.title).sort();
  const rs = await Promise.all([api('sync', {}), api('sync', {}), api('sync', {})]); // dreifacher Klick
  yes(rs.every((x) => x.json.ok && x.json.report.ok), JSON.stringify(rs.map((x) => x.json.report)).slice(0, 600));
  const titles = mock.st.rewards.filter((x) => !x.foreign).map((x) => x.title).sort();
  eq(JSON.stringify(titles), JSON.stringify(want), 'auf Twitch genau die eingeschalteten Effekte, keine Doppelten, kein Rest');
  yes(mock.st.rewards.some((x) => x.id === 'rwHand1'), 'von Hand angelegte Belohnung bleibt');
  const rep = rs[2].json.report;
  yes(rep.foreign === 1 && rep.created.length === want.length && rep.missing.length === 0, JSON.stringify(rep).slice(0, 300));
  const js = (await st()).game.twitchSync;
  yes(!js.running && js.last?.ok && !js.pending, 'Dashboard: Abgleich fertig, Twitch stimmt');
  // Eine Belohnung löst nach dem Abgleich wie gewohnt aus
  await done(await redeemFree('Bewegungssperre', 'nachabgleich')); // Einlösung nach dem Abgleich läuft durch
  // Kein Platz: 45 fremde Belohnungen -> ChaosCore legt an, so viel geht, und meldet den Rest klar
  for (let i = 0; i < 45; i++) mock.st.rewards.push({ id: `rwHandX${i}`, title: `Fremd ${i}`, cost: 10, is_enabled: true, foreign: true });
  const full = (await api('sync', {})).json.report;
  yes(!full.ok && full.noRoom.length === want.length - 4 && full.created.length === 4, JSON.stringify(full).slice(0, 300));
  mock.st.rewards = mock.st.rewards.filter((x) => !String(x.id).startsWith('rwHandX') && x.id !== 'rwHand1');
  yes((await api('sync', {})).json.report.ok, 'wieder Platz: alles angelegt');
});
await t('Effekt zwischen Kanalpunkten und Bits verschieben (mit Twitch)', async () => {
  const rid = rw('Shift-Polizei');
  const r1 = (await api('action/move', { from: 'points', id: 'shift_police' })).json;
  yes(r1.ok && r1.to === 'bits' && r1.created && !r1.removed && !r1.warning, JSON.stringify(r1));
  let s1 = await st();
  yes(!s1.actions.find((a) => a.id === 'shift_police').enabled && s1.bitsActions.some((a) => a.id === r1.target && a.enabled && a.title === 'Shift-Polizei' && a.cost === r1.cost), 'aus bei Kanalpunkten, an bei Bits');
  yes(!mock.st.rewards.some((x) => x.id === rid), 'Twitch-Belohnung gelöscht');
  eq((await api('simulate', { kind: 'bits', bits: r1.cost, user: 'Verschieber', dry: true, ignoreCooldown: true })).json.title, 'Shift-Polizei', 'als Bits-Stufe auslösbar');
  await waitFor(async () => { const x = (await st()).state; return !x.current && !(x.queue || []).length; }, 15000, 'Trocken-Simulation fertig');
  await sleep(800); // Cooldown der Bits-Kategorie (15 s, im Test verkürzt) ablaufen lassen - sonst trifft er den nächsten Test
  // und zurück: der mitgelieferte Kanalpunkte-Effekt wird wieder eingeschaltet, die Bits-Kopie entfernt
  const r2 = (await api('action/move', { from: 'bits', id: r1.target })).json;
  yes(r2.ok && r2.to === 'points' && !r2.created && r2.removed && r2.target === 'shift_police', JSON.stringify(r2));
  s1 = await st();
  yes(s1.actions.find((a) => a.id === 'shift_police').enabled && !s1.bitsActions.some((a) => a.id === r1.target) && rw('Shift-Polizei'), 'wieder Kanalpunkte, Belohnung neu angelegt');
  eq((await api('action/move', { from: 'bits', id: 'bits_golden_kill' })).status, 400, 'Bits-Moment bleibt bei Bits');
});
await t('Preisstufe für kleine Kanäle: mitgelieferte Effekte günstiger (Kanalpunkte und Bits getrennt), Bits-Stufen bleiben eindeutig, Twitch neu abgeglichen, zurück auf normal', async () => {
  const defP = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'actions.default.json'), 'utf8')).actions;
  const defB = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'actions-bits.default.json'), 'utf8')).actions;
  eq((await api('prices', { points: 'cheap' })).status, 400, 'unbekannte Stufe');
  eq(JSON.stringify((await st()).game.prices), '{"points":"normal","bits":"normal"}');
  const r = await api('prices', { points: 'start', bits: 'start' });
  yes(r.json.ok && r.json.changed.points > 5 && r.json.changed.bits > 5, JSON.stringify(r.json).slice(0, 300));
  const s1 = await st();
  eq(JSON.stringify(s1.game.prices), '{"points":"start","bits":"start"}');
  const sp = s1.actions.find((a) => a.id === 'shift_police'), dp = defP.find((a) => a.id === 'shift_police');
  yes(sp.cost < dp.cost && sp.cost >= 10, `Kanalpunkte günstiger: ${dp.cost} -> ${sp.cost}`);
  const own = s1.bitsActions.filter((a) => !a.custom && a.enabled !== false && !a.hardcore && !a.effect?.dynamic && !a.special);
  const costs = own.map((a) => `${a.direction || '-'}:${a.cost}`);
  eq(costs.length, new Set(costs).size, 'Bits-Stufen eindeutig');
  const maxDef = Math.max(...defB.map((a) => a.cost)), maxNow = Math.max(...s1.bitsActions.filter((a) => !a.custom).map((a) => a.cost));
  yes(maxNow <= maxDef * 0.2, `teuerste Bits-Stufe deutlich günstiger: ${maxDef} -> ${maxNow}`);
  await waitFor(() => mock.st.rewards.some((x) => x.title === sp.title && x.cost === sp.cost), 8000, 'Twitch-Belohnung mit neuem Preis');
  const back = await api('prices', { points: 'normal', bits: 'normal' });
  yes(back.json.ok, JSON.stringify(back.json));
  const s2 = await st();
  eq(s2.actions.find((a) => a.id === 'shift_police').cost, dp.cost, 'wieder Katalogpreis');
  yes(s2.bitsActions.filter((a) => !a.custom).every((a) => a.cost === defB.find((d) => d.id === a.id)?.cost), 'Bits wieder Katalogpreise');
  await waitFor(() => mock.st.rewards.some((x) => x.title === sp.title && x.cost === dp.cost), 8000, 'Twitch wieder Normalpreis');
});
await t('Zugriffsregeln pro Aktion: nur die passende Rolle löst aus, andere werden mit klarem Grund erstattet', async () => {
  // Validierung: unbekannte Zugriffsregel wird abgelehnt, bei Kanalpunkten UND bei Bits.
  yes(!(await api('action/access', { id: 'movement_lock', access: 'admin' })).json.ok, 'unbekannte Zugriffsregel hätte abgelehnt werden müssen');
  yes(!(await api('bits/action/access', { id: 'bits_jump_spam', access: 'admin' })).json.ok, 'unbekannte Zugriffsregel (Bits) hätte abgelehnt werden müssen');

  // Kanalpunkte-Aktion auf "nur Moderatoren" einschränken.
  const set = await api('action/access', { id: 'movement_lock', access: 'moderator' });
  yes(set.json.ok, `Zugriffsregel speichern fehlgeschlagen: ${JSON.stringify(set.json)}`);
  eq((await st()).actions.find((a) => a.id === 'movement_lock').access, 'moderator', 'Zugriffsregel fehlt im Status');

  try {
    // Normaler Zuschauer ohne Mod-Rolle: Einlösung wird erstattet, mit eindeutigem Grund (nicht
    // "Aktion deaktiviert" oder einem der anderen bestehenden Gründe).
    const id1 = redeem('Bewegungssperre', 'normalo');
    await done(id1, 'CANCELED');
    eq(await reasonOf('movement_lock'), 'Nur für Moderatoren', 'falscher/kein Erstattungsgrund bei fehlender Rolle');

    // Rolle für einen ANDEREN Zuschauer VOR dessen erster Einlösung setzen (nicht denselben Nutzer
    // mittendrin umschalten): checkAccess() cacht eine Rollenabfrage pro Nutzer für mehrere Minuten
    // (ACCESS_CACHE_MS) - bei "normalo" wurde oben bereits "kein Moderator" eingetragen und bliebe
    // trotz Rollenänderung noch eine Weile stehen. Ein frischer Nutzer hat noch keinen Cache-Eintrag.
    mock.setRole('u_modtester', 'moderator', true);
    const id2 = redeem('Bewegungssperre', 'modtester');
    await done(id2, 'FULFILLED');

    // Ein Bits-Cheer eines NICHT-privilegierten Zuschauers auf eine "nur VIPs"-Bits-Stufe wird
    // ebenfalls abgelehnt (kein DB-Eintrag bei Bits, aber der Reject-Grund landet im Log).
    const bitsSet = await api('bits/action/access', { id: 'bits_jump_spam', access: 'vip' });
    yes(bitsSet.json.ok, `Zugriffsregel (Bits) speichern fehlgeschlagen: ${JSON.stringify(bitsSet.json)}`);
    const before = srvOut.length;
    mock.cheer({ bits: 100, user: 'keinvip' });
    await waitFor(() => srvOut.slice(before).includes('Nur für VIPs'), 6000, 'Bits-Cheer ohne VIP-Rolle wurde nicht mit dem richtigen Grund abgelehnt');
    // Auch hier ein frischer Nutzer statt desselben, aus demselben Cache-Grund wie oben.
    mock.setRole('u_vipspender', 'vip', true);
    // erst warten, bis die Bewegungssperre von modtester durch ist - sonst steht der Cheer in der Schlange
    await waitFor(async () => { const x = (await st()).state; return !x.current && !(x.queue || []).length; }, 20000, 'Bewegungssperre fertig');
    mock.cheer({ bits: 100, user: 'vipspender' });
    await waitFor(async () => (await st()).recent.find((x) => x.action_id === 'bits_jump_spam' && x.user_name === 'vipspender')?.status === 'done', 15000, 'bits_jump_spam (mit VIP-Rolle) -> done');
  } finally {
    mock.setRole('u_modtester', 'moderator', false);
    mock.setRole('u_vipspender', 'vip', false);
    await api('action/access', { id: 'movement_lock', access: 'everyone' });
    await api('bits/action/access', { id: 'bits_jump_spam', access: 'everyone' });
  }
});
await t('Warteschlangen-Politik: schnelle Spur für Overlay-Effekte, konfigurierbare Länge, Warten bei voller Schlange', async () => {
  await waitFor(async () => { const s = await st(); return s.state.queue.length === 0 && !s.state.current; }, 6000, 'Warteschlange/laufender Effekt vom vorherigen Test wurden nicht rechtzeitig leer/fertig');

  // Schnelle Spur: eine reine Overlay-Meldung ("Routenwechsel", kein Tastendruck) läuft parallel zu
  // einer gerade laufenden, echten Tasten-Aktion ("Crosshair unsichtbar", länger laufend) - fertig,
  // ohne auf deren Ende zu warten, und ohne die Haupt-Warteschlange zu belegen.
  const busyId = redeem('Crosshair unsichtbar', 'buylocker');
  await waitFor(async () => (await st()).state.current?.user === 'buylocker', 3000, 'Tasten-Aktion ist nicht rechtzeitig "current" geworden');
  const fastId = redeem('Routenwechsel', 'fastlaner');
  await done(fastId, 'FULFILLED');
  yes(status(busyId) !== 'FULFILLED', 'die echte Tasten-Aktion hätte an dieser Stelle noch nicht fertig sein dürfen (sonst beweist der Test die parallele Spur nicht)');
  await done(busyId, 'FULFILLED');

  try {
    // Hinweis zur Testumgebung: der Testaufbau setzt "Routenwechsel" (route_change) absichtlich auf
    // die Kategorie "strong" um (mit einer sehr langen Testkategorie-Cooldownzeit), um dessen EIGENEN
    // Cooldown an anderer Stelle gezielt zu testen - das gilt für den Rest des gesamten Testlaufs.
    // "Routenwechsel" oben läuft deshalb jetzt über die "strong"-Kategorie-Cooldown mit, die danach
    // erst abklingen muss, bevor andere "strong"-Aktionen (z. B. im Effekt-Baukasten-Test gleich
    // danach) wieder zuverlässig auslösen - siehe sleep im finally unten.
    // Validierung der Warteschlangen-Politik.
    yes(!(await api('queuepolicy', { maxQueue: 0, queueWaitSec: 0 })).json.ok, 'maxQueue=0 hätte abgelehnt werden müssen');
    yes(!(await api('queuepolicy', { maxQueue: 3, queueWaitSec: 999 })).json.ok, 'queueWaitSec=999 hätte abgelehnt werden müssen');

    // Konfigurierbare Länge + "sofort erstatten" (Standard): bei maxQueue=1 passen "current" plus
    // ein wartender Platz - der übernächste wird sofort mit einem klaren, eigenen Grund erstattet.
    let set = await api('queuepolicy', { maxQueue: 1, queueWaitSec: 0 });
    yes(set.json.ok, `Warteschlangen-Politik speichern fehlgeschlagen: ${JSON.stringify(set.json)}`);
    const busy2 = redeem('Shift-Polizei', 'busy2user');
    await waitFor(async () => (await st()).state.current?.user === 'busy2user', 3000, 'busy2 ist nicht rechtzeitig "current" geworden');
    const queued2 = redeem('ChaosCore entdeckt dich', 'queued2user');
    await waitFor(async () => (await st()).state.queue.length === 1, 3000, 'queued2 hätte die Warteschlange füllen müssen');
    const overflow2 = redeem('Feuerpause', 'overflow2user');
    await done(overflow2, 'CANCELED');
    eq(await reasonOf('ceasefire'), 'Warteschlange ist voll', 'falscher/kein Grund bei voller Warteschlange (sofort erstatten)');
    await done(queued2, 'FULFILLED');
    await done(busy2, 'FULFILLED');
    await sleep(2600); // "small"-Cooldown abklingen lassen, bevor unten erneut "small"-Aktionen verwendet werden

    // Warten bei voller Schlange, Wartezeit reicht: die aktuell laufende Aktion wird rechtzeitig
    // fertig, die wartende Einlösung kommt dadurch doch noch durch statt erstattet zu werden.
    set = await api('queuepolicy', { maxQueue: 1, queueWaitSec: 30 });
    yes(set.json.ok, `Warteschlangen-Politik (warten) speichern fehlgeschlagen: ${JSON.stringify(set.json)}`);
    const busy3 = redeem('Sprung-Spam', 'busy3user');
    await waitFor(async () => (await st()).state.current?.user === 'busy3user', 3000, 'busy3 ist nicht rechtzeitig "current" geworden');
    const queued3 = redeem('Ducken-Spam', 'queued3user');
    await waitFor(async () => (await st()).state.queue.length === 1, 3000, 'queued3 hätte die Warteschlange füllen müssen');
    const waitingId = redeem('ChaosCore entdeckt dich', 'waiting3user'); // trifft auf volle Schlange, wartet laut Politik
    await done(waitingId, 'FULFILLED');
    await done(queued3, 'FULFILLED');
    await done(busy3, 'FULFILLED');
    await sleep(2600);

    // Warten bei voller Schlange, Wartezeit reicht NICHT: ein ANDERER, eigener Erstattungsgrund als
    // beim sofortigen "voll"-Fall oben - der Zuschauer soll nicht denken, sein Klick sei einfach verschwunden.
    set = await api('queuepolicy', { maxQueue: 1, queueWaitSec: 1 }); // real(1000ms) in Tests ~20ms - viel zu kurz
    yes(set.json.ok, `Warteschlangen-Politik (kurz) speichern fehlgeschlagen: ${JSON.stringify(set.json)}`);
    const busy4 = redeem('Scoreboard-Sicht', 'busy4user');
    await waitFor(async () => (await st()).state.current?.user === 'busy4user', 3000, 'busy4 ist nicht rechtzeitig "current" geworden');
    const queued4 = redeem('Feuerpause', 'queued4user');
    await waitFor(async () => (await st()).state.queue.length === 1, 3000, 'queued4 hätte die Warteschlange füllen müssen');
    const tooLateId = redeem('Shift-Polizei', 'toolate4user');
    await done(tooLateId, 'CANCELED');
    eq(await reasonOf('shift_police'), 'Warteschlange war zu lange voll', 'falscher/kein Grund nach abgelaufener Wartezeit');
    await done(queued4, 'FULFILLED');
    await done(busy4, 'FULFILLED');
  } finally {
    await api('queuepolicy', { maxQueue: 3, queueWaitSec: 0 }); // Standard wiederherstellen
    await sleep(20500); // "strong"-Testkategorie-Cooldown (siehe Hinweis oben) sicher abklingen lassen
  }
});
await t('Dashboard: eigene Belohnung mit Effekt-Vorlage (echter Spiel-Effekt, kein Overlay-Dummy)', async () => {
  const r1 = await api('action/add', { title: 'Bewegungssperre VIP', cost: 1500, category: 'medium', templateId: 'movement_lock' });
  yes(r1.json.ok, `Anlegen mit Vorlage fehlgeschlagen: ${JSON.stringify(r1.json)}`);
  const s = await st();
  const a = s.actions.find((x) => x.id === r1.json.id);
  yes(a && a.linked, 'Vorlagen-Aktion fehlt/nicht verbunden');
  const id = redeem('Bewegungssperre VIP', 'nina');
  await done(id, 'FULFILLED'); // echter Effekt (wie Bewegungssperre) läuft statt nur Overlay-Meldung
  await api('action/delete', { id: r1.json.id });
});
await t('Dashboard: Effekt-Baukasten erzeugt für jeden Typ einen echten, lauffähigen Effekt', async () => {
  const cases = [
    { title: 'Sprung sperren (eigen)', mode: 'block', key: 'jump', ms: 2000, category: 'small' },
    { title: 'Ducken halten (eigen)', mode: 'hold', key: 'duck', ms: 2000, category: 'medium' },
    { title: 'Inspizieren-Spam (eigen)', mode: 'spam', key: 'inspect', ms: 1000, intervalMs: 150, category: 'strong' },
    { title: 'Links/Rechts tauschen (eigen)', mode: 'swap', key: 'left', key2: 'right', ms: 2000, category: 'medium' },
  ];
  // Verschiedene Stufen je Fall, nicht nur "small" — sonst würde dasselbe Test-Zuschauer-Limit
  // (hier in Tests auf 2 gesetzt) schon beim dritten Fall fälschlich alles weitere erstatten.
  for (const c of cases) {
    const r = await api('action/add', { title: c.title, cost: 123, category: c.category, builder: c });
    yes(r.json.ok && !r.json.warning, `Baukasten "${c.mode}" fehlgeschlagen: ${JSON.stringify(r.json)}`);
    const s = await st();
    const a = s.actions.find((x) => x.id === r.json.id);
    yes(a && a.linked, `Baukasten-Aktion "${c.mode}" fehlt/nicht verbunden`);
    const id = redeem(c.title, 'builderfan');
    await done(id, 'FULFILLED');
    await api('action/delete', { id: r.json.id });
  }
  // ungültige Baukasten-Eingaben werden abgelehnt, nicht stillschweigend als Overlay-Dummy gespeichert
  const badKey = await api('action/add', { title: 'Böse Taste', cost: 100, category: 'small', builder: { mode: 'block', key: 'xhOff', ms: 1000 } });
  yes(!badKey.json.ok, 'interne Bind-Taste hätte im Baukasten abgelehnt werden müssen');
  const badSwap = await api('action/add', { title: 'Böser Tausch', cost: 100, category: 'small', builder: { mode: 'swap', key: 'primary', key2: 'secondary', ms: 1000 } });
  yes(!badSwap.json.ok, 'Tauschen von Nicht-Bewegungstasten hätte abgelehnt werden müssen');
});
await t('Dashboard: freier Sequenz-Builder verkettet mehrere Bausteine, deckelt Anzahl/Gesamtdauer', async () => {
  const s0 = await st();
  yes(s0.builder.maxSteps >= 2, 'maxSteps sollte im Status stehen und mehr als einen Schritt erlauben');
  yes(s0.builder.maxTotalMs > 0, 'maxTotalMs sollte im Status stehen');

  // Eine echte Mehrschritt-Sequenz: Springen sperren, danach Ducken halten - läuft nacheinander ab.
  const seq = {
    title: 'Sprung dann Ducken (Sequenz)', cost: 150, category: 'medium',
    builder: { steps: [
      { mode: 'block', key: 'jump', ms: 1000 },
      { mode: 'hold', key: 'duck', ms: 1000 },
    ] },
  };
  const r = await api('action/add', seq);
  yes(r.json.ok && !r.json.warning, `Sequenz-Baukasten fehlgeschlagen: ${JSON.stringify(r.json)}`);
  const sAfter = await st();
  const a = sAfter.actions.find((x) => x.id === r.json.id);
  yes(a && a.linked, 'Sequenz-Aktion fehlt/nicht verbunden');
  const id = redeem(seq.title, 'sequenzfan');
  await done(id, 'FULFILLED');
  await api('action/delete', { id: r.json.id });

  // Bremse 1: zu viele Bausteine in einer Sequenz werden abgelehnt.
  const tooManySteps = Array.from({ length: 20 }, () => ({ mode: 'hold', key: 'use', ms: 500 }));
  const badCount = await api('action/add', { title: 'Zu viele Schritte', cost: 100, category: 'small', builder: { steps: tooManySteps } });
  yes(!badCount.json.ok, 'Eine Sequenz mit zu vielen Bausteinen hätte abgelehnt werden müssen');

  // Bremse 2: die Gesamtdauer über alle Bausteine hinweg ist gedeckelt, auch wenn jeder einzelne
  // Baustein für sich erlaubt wäre.
  const tooLong = Array.from({ length: 8 }, () => ({ mode: 'hold', key: 'use', ms: 60000 }));
  const badDuration = await api('action/add', { title: 'Zu lange Sequenz', cost: 100, category: 'small', builder: { steps: tooLong } });
  yes(!badDuration.json.ok, 'Eine Sequenz mit zu hoher Gesamtdauer hätte abgelehnt werden müssen');

  // Ein kaputter Baustein in der Sequenz (interne Bind-Taste) lässt die ganze Sequenz scheitern,
  // nicht nur den einen Schritt - kein halb gültiges Ergebnis wird gespeichert.
  const badStep = await api('action/add', { title: 'Kaputter Schritt in Sequenz', cost: 100, category: 'small', builder: { steps: [{ mode: 'hold', key: 'duck', ms: 500 }, { mode: 'block', key: 'xhOff', ms: 500 }] } });
  yes(!badStep.json.ok, 'Eine Sequenz mit einem ungültigen Baustein hätte abgelehnt werden müssen');
});
await t('Bits: Cheer löst die höchste passende Stufe aus (keine Mehrfachauslösung pro Cheer)', async () => {
  const before = (await st()).state.queue.length;
  mock.cheer({ bits: 50, user: 'kleinspender' }); // unter der niedrigsten Schwelle (100) -> nichts passiert
  await sleep(500);
  eq((await st()).state.queue.length, before, 'zu wenig Bits hätten nichts auslösen dürfen');
  mock.cheer({ bits: 250, user: 'mittelspender' }); // erreicht 100er-Stufe, nicht die 300er -> höchste passende (100) gewinnt
  await waitFor(async () => (await st()).recent.find((r) => r.action_id === 'bits_jump_spam' && r.user_name === 'mittelspender')?.status === 'done', 6000, 'bits_jump_spam -> done');
});
await t('Bits: eigene Stufe anlegen, Schwelle ändern, umschalten und löschen', async () => {
  const r1 = await api('bits/action/add', { title: 'Bits-VIP-Chaos', cost: 2000, templateId: 'bits_jump_spam' });
  yes(r1.json.ok, `Anlegen fehlgeschlagen: ${JSON.stringify(r1.json)}`);
  const id = r1.json.id;
  yes(/^bits_custom_/.test(id), 'eigene Bits-ID erwartet');
  let s = await st();
  yes(s.bitsActions.some((a) => a.id === id && a.cost === 2000 && a.enabled), 'neue Bits-Stufe fehlt im Status');
  // doppelter Titel wird abgelehnt
  const dup = await api('bits/action/add', { title: 'Bits-VIP-Chaos', cost: 10 });
  yes(!dup.json.ok && /Titel/.test(dup.json.error || ''), 'doppelter Titel hätte abgelehnt werden müssen');
  // Schwelle ändern
  const upd = await api('bits/action/update', { id, cost: 3000 });
  yes(upd.json.ok, `Schwellenänderung fehlgeschlagen: ${JSON.stringify(upd.json)}`);
  eq((await st()).bitsActions.find((a) => a.id === id).cost, 3000);
  // umschalten
  yes((await api('bits/action', { id, enabled: false })).json.ok);
  yes(!(await st()).bitsActions.find((a) => a.id === id).enabled, 'Stufe hätte deaktiviert sein müssen');
  // löschen
  const del = await api('bits/action/delete', { id });
  yes(del.json.ok, `Löschen fehlgeschlagen: ${JSON.stringify(del.json)}`);
  s = await st();
  yes(!s.bitsActions.some((a) => a.id === id), 'gelöschte Bits-Stufe steht noch im Status');
  // mitgelieferte Bits-Stufen lassen sich nicht löschen
  const protectedDel = await api('bits/action/delete', { id: 'bits_jump_spam' });
  yes(!protectedDel.json.ok && /gelöscht/.test(protectedDel.json.error || ''), 'mitgelieferte Bits-Stufe hätte geschützt sein müssen');
});
await t('Dashboard: Overlay-Einstellungen (Farbe, Verlauf/Top, Zähler) werden übernommen', async () => {
  const r = await api('overlay', { accent: '#00F0FF', sound: false, history: true, top: false, historyCount: 8, topCount: 3, topMode: 'today', topRotateSec: 20 });
  yes(r.json.ok, `Overlay-Speichern fehlgeschlagen: ${JSON.stringify(r.json)}`);
  const s = await st();
  eq(s.state.accent, '#00F0FF'); eq(s.state.sound, false);
  eq(s.state.overlay.history, true); eq(s.state.overlay.top, false);
  eq(s.state.overlay.historyCount, 8); eq(s.state.overlay.topCount, 3);
  eq(s.state.overlay.topMode, 'today'); eq(s.state.overlay.topRotateSec, 20);
  const bad = await api('overlay', { accent: 'not-a-color' });
  yes(!bad.json.ok, 'ungültige Farbe hätte abgelehnt werden müssen');
  // Reduzierte Blitz-Effekte (Fotosensibilität)
  yes((await api('overlay', { reduceFlash: true })).json.ok);
  eq((await st()).state.overlay.reduceFlash, true);
  await api('overlay', { accent: '#B026FF', sound: true, history: true, top: true, historyCount: 5, topCount: 5, topMode: 'both', topRotateSec: 12, reduceFlash: false }); // zurücksetzen
});
await t('Dashboard: Overlay-Layout (Drag & Drop) wird übernommen, validiert und zurückgesetzt', async () => {
  const r = await api('overlay/layout', { layout: { chaos: { x: 10, y: 20 }, queue: { x: 70.25, y: 5 } } });
  yes(r.json.ok, `Layout-Speichern fehlgeschlagen: ${JSON.stringify(r.json)}`);
  const s = await st();
  eq(s.state.overlay.layout.chaos.x, 10); eq(s.state.overlay.layout.chaos.y, 20);
  eq(s.state.overlay.layout.queue.x, 70.3); // auf eine Nachkommastelle gerundet
  yes(!s.state.overlay.layout.hall, 'nicht gesetztes Panel sollte fehlen (bleibt bei CSS-Standardposition)');
  const badPanel = await api('overlay/layout', { layout: { nope: { x: 1, y: 1 } } });
  yes(!badPanel.json.ok, 'unbekannte Panel-ID hätte abgelehnt werden müssen');
  const badRange = await api('overlay/layout', { layout: { chaos: { x: 200, y: 20 } } });
  yes(!badRange.json.ok, 'Position außerhalb 0-100 hätte abgelehnt werden müssen');

  // Größe (scale), getrennt von der Position oben, aber
  // in derselben layout-Struktur - optional, Standard 1 (unsichtbar/nicht gesetzt), 0.5-2.0.
  const withScale = await api('overlay/layout', { layout: { chaos: { x: 10, y: 20, scale: 1.456 }, queue: { x: 70, y: 5 } } });
  yes(withScale.json.ok, `Layout mit Größe speichern fehlgeschlagen: ${JSON.stringify(withScale.json)}`);
  const s2 = await st();
  eq(s2.state.overlay.layout.chaos.scale, 1.46, 'Größe wird nicht auf zwei Nachkommastellen gerundet'); // auf zwei Nachkommastellen gerundet
  yes(s2.state.overlay.layout.queue.scale === undefined, 'ohne angegebene Größe hätte kein scale-Feld gesetzt werden dürfen');
  const badScale = await api('overlay/layout', { layout: { chaos: { x: 10, y: 20, scale: 5 } } });
  yes(!badScale.json.ok, 'Größe außerhalb 0.5-2.0 hätte abgelehnt werden müssen');

  const reset = await api('overlay/layout', { layout: {} });
  yes(reset.json.ok, 'Zurücksetzen fehlgeschlagen');
  eq(Object.keys((await st()).state.overlay.layout).length, 0);
});
await t('Dashboard: Systemcheck-Knopf liefert echte Prüfungen', async () => {
  const r = await api('checks');
  yes(r.json.checks?.length > 0, 'keine Prüfungen zurückgegeben');
  yes(r.json.checks.every((c) => ['ok', 'warn', 'fail'].includes(c.level) && c.label), 'Prüfung ohne gültiges Format');
  yes(r.json.checks.some((c) => /Twitch-Login gültig/.test(c.label)), 'Twitch-Login-Check fehlt');
  yes(r.json.checks.some((c) => c.level === 'ok' && /Zustimmung zur Eigenverantwortung gegeben/.test(c.label)), 'Zustimmungs-Check fehlt im Systemcheck');
});
await t('Dashboard: Diagnose-Export enthält Systemstatus, aber keine Geheimnisse', async () => {
  const r = await api('diagnostics');
  yes(r.json.product?.version && r.json.system?.node && Array.isArray(r.json.checks), 'Diagnose-Grundgerüst fehlt');
  yes(typeof r.json.actions.total === 'number' && typeof r.json.actions.linked === 'number', 'Aktions-Zusammenfassung fehlt');
  const text = JSON.stringify(r.json);
  for (const secret of [cfg.server.adminToken, cfg.server.gsiToken, mock.st.accessToken, mock.st.refreshToken]) {
    yes(!text.includes(secret), `Geheimnis in der Diagnose-Datei: ${secret.slice(0, 4)}…`);
  }
});
await t('Fehlerbericht-Knopf: bündelt Freitext, Protokoll und aktive Konfiguration, ohne Geheimnisse', async () => {
  const r = await api('report', { note: 'Overlay blieb beim Routenwechsel kurz stehen.' });
  yes(r.json.product?.version && r.json.system?.node && Array.isArray(r.json.checks), 'Diagnose-Grundgerüst fehlt im Fehlerbericht');
  eq(r.json.note, 'Overlay blieb beim Routenwechsel kurz stehen.', 'Freitextfeld fehlt oder falsch im Fehlerbericht');
  yes(Array.isArray(r.json.recentLog) && r.json.recentLog.length > 0, 'Protokoll-Zeilen fehlen im Fehlerbericht');
  yes(r.json.config?.game && r.json.config?.keys && r.json.config?.engine, 'aktive Konfiguration fehlt im Fehlerbericht');
  yes(r.json.config.game.cs2CfgDir === undefined, 'maschinenspezifischer CS2-Ordnerpfad hätte nicht im Fehlerbericht stehen dürfen');
  eq(Object.keys(r.json.config.server || {}).sort().join(','), 'dashboardMode,locale', 'Server-Teil des Fehlerberichts sollte nur unkritische Einstellungen enthalten');
  const text = JSON.stringify(r.json);
  for (const secret of [cfg.server.adminToken, cfg.server.gsiToken, mock.st.accessToken, mock.st.refreshToken]) {
    yes(!text.includes(secret), `Geheimnis im Fehlerbericht: ${secret.slice(0, 4)}…`);
  }
  // Ohne Freitext bleibt note ein leerer String statt "undefined" im JSON.
  const r2 = await api('report', {});
  eq(r2.json.note, '', 'ohne Freitext sollte note ein leerer String sein');
});
await t('Absturzsicheres Loggen: ein unbehandelter Fehler landet trotzdem vollständig im Protokoll', async () => {
  // Eigene, frische Kopie von Umgebung A (schon vollständig eingerichtet - Zustimmung, Twitch-Login,
  // Belohnungen) statt eines neuen Einrichtungs-Assistenten, nur um server.js direkt mit dem
  // Test-Absturz-Schalter zu starten.
  const crashDir = path.join(tmp, 'crash');
  fs.cpSync(A.data, path.join(crashDir, 'data'), { recursive: true });
  const home = path.join(crashDir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const crashCfgFile = path.join(crashDir, 'data', 'config.json');
  const crashCfg = JSON.parse(fs.readFileSync(crashCfgFile, 'utf8'));
  crashCfg.server.port = 20000 + Math.floor(Math.random() * 20000); // eigener Port, Env A läuft parallel weiter
  fs.writeFileSync(crashCfgFile, JSON.stringify(crashCfg, null, 2));
  const env = { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: path.join(crashDir, 'data'), UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock', UCC_TEST_CRASH: '1' };
  const r = await run('src/server.js', [], env, '', 8000);
  yes(r.code !== 0, `Testabsturz hätte den Prozess beenden müssen (Exit-Code ${r.code}, Ausgabe:\n${r.out.slice(-800)})`);
  const log = fs.readFileSync(path.join(crashDir, 'data', 'ucc.log'), 'utf8');
  yes(/Unbehandelter Absturz: Error: Testabsturz \(UCC_TEST_CRASH\)/.test(log), `Absturz-Zeile fehlt im Protokoll:\n${log.slice(-500)}`);
});
await t('Update-Prüfung: Versionen mit Beta-Teil richtig vergleichen; installierte Version aus Build-Kennung', async () => {
  const { compareVersions, installedVersion, isPrerelease } = await import('../src/update-check.js');
  yes(compareVersions('1.2.0', '1.1.9') > 0); yes(compareVersions('v2.0.0', '1.9.9') > 0);
  eq(compareVersions('1.0.0', '1.0.0'), 0); yes(compareVersions('1.0.0', '1.0.1') < 0);
  yes(compareVersions('1.0.0', '1.0.0-beta.9') > 0, 'fertig > beta');
  yes(compareVersions('1.0.0-beta.2', '1.0.0-beta.1') > 0); yes(compareVersions('1.0.0-beta.10', '1.0.0-beta.9') > 0, 'Zahlen, nicht Text');
  yes(compareVersions('1.0.0-rc.1', '1.0.0-beta.3') > 0); yes(compareVersions('1.1.0-beta.1', '1.0.0') > 0);
  eq(installedVersion('1.0.0', { build: 'beta.1' }), '1.0.0-beta.1');
  eq(installedVersion('1.0.0', { build: 's12-20261116' }), '1.0.0', 'Test-Builds zählen nicht als Beta');
  eq(installedVersion('1.0.0', null), '1.0.0');
  yes(isPrerelease('1.0.0-beta.1') && !isPrerelease('1.0.0'));
});
await t('Update-Prüfung: richtiges Release je Kanal, nur mit Klick, außerhalb der installierten Windows-Version nur Link', async () => {
  gh.releases = [ghRelease('v9.0.0-beta.1', true), ghRelease('v9.1.0', false), ghRelease('v9.2.0-beta.1', true)];
  let r = (await api('update/channel', { channel: 'stable' })).json;
  eq(JSON.stringify([r.latest, r.newer, r.channel, r.installable]), '["9.1.0",true,"stable",true]');
  yes(!('setup' in r) && !('sums' in r), 'Download-Adressen gehen nicht ans Dashboard');
  r = (await api('update/channel', { channel: 'beta' })).json;
  eq(r.latest, '9.2.0-beta.1', 'Beta-Kanal bietet die neueste Vorabversion an');
  eq((await api('update/channel', { channel: 'nightly' })).status, 400);
  const hits = gh.hits;
  await api('update-check'); await api('update-check');
  eq(gh.hits, hits, 'innerhalb von 10 Minuten nicht nochmal bei GitHub gefragt');
  const inst = await api('update/install', {});
  eq(inst.status, 409, 'hier (kein installiertes Windows) wird nichts installiert');
  eq(inst.json.reason, 'not_windows');
  eq((await api('update/channel', { channel: 'auto' })).json.channelSetting, 'auto');
});
await t('Versionen: alle Releases (neueste zuerst, ohne Entwürfe), installierte markiert, ältere nur mit Bestätigung, gleiche nie', async () => {
  const cur = (await st()).version;
  gh.releases = [ghRelease('v1.0.0', false), ghRelease(`v${cur}`, false), ghRelease('v99.0.0-beta.1', true), { ...ghRelease('v99.1.0', false), draft: true }];
  const d = (await api('update/releases?force=1')).json;
  eq(JSON.stringify(d.list.map((r) => r.version)), JSON.stringify(['99.0.0-beta.1', cur, '1.0.0']), 'Reihenfolge, Entwurf fehlt');
  const [beta, same, old] = d.list;
  yes(beta.newer && beta.prerelease && same.same && old.older && old.notes === 'Notes v1.0.0' && !('setup' in old), JSON.stringify(d.list[0]));
  eq(d.canInstall, false, 'kein installiertes Windows im Test');
  eq((await api('update/install', { version: cur })).status, 409, 'gleiche Version');
  const o = await api('update/install', { version: '1.0.0' });
  yes(o.status === 409 && o.json.needsConfirm, 'ältere Version braucht Bestätigung');
  const o2 = await api('update/install', { version: '1.0.0', downgrade: true });
  yes(o2.status === 409 && o2.json.reason === 'not_windows', 'mit Bestätigung: hier trotzdem nichts installiert (kein Windows)');
  eq((await api('update/install', { version: '7.7.7' })).status, 404, 'unbekannte Version');
});
await t('Update-Download: Prüfsumme muss stimmen, nur Adressen aus dem eigenen Repo', async () => {
  const { downloadVerified, installInfo } = await import('../src/update-check.js');
  const dir = path.join(tmp, 'upd');
  const info = { setup: { name: 'ChaosCore-1.1.0-Setup.exe', url: `${ghBase}/dl/v1.1.0/ChaosCore-1.1.0-Setup.exe`, size: ghSetup.length }, sums: { url: `${ghBase}/dl/v1.1.0/SHA256SUMS.txt` } };
  process.env.UCC_GITHUB_DOWNLOAD = ghBase;
  gh.sums = null;
  const ok = await downloadVerified(info, 'Oliverwebdev/ChaosCore', { dir });
  eq(ok.sha256, ghSha); yes(fs.existsSync(ok.file));
  gh.sums = `${'0'.repeat(64)}  ChaosCore-1.1.0-Setup.exe\n`;
  let err = await downloadVerified(info, 'Oliverwebdev/ChaosCore', { dir: dir + '2' }).catch((e) => e.message);
  yes(/Prüfsumme stimmt nicht/.test(err), err);
  yes(!fs.existsSync(path.join(dir + '2', 'ChaosCore-1.1.0-Setup.exe')), 'falsche Datei bleibt nicht liegen');
  gh.sums = null;
  delete process.env.UCC_GITHUB_DOWNLOAD;
  err = await downloadVerified({ ...info, setup: { ...info.setup, url: 'https://evil.example/ChaosCore-1.1.0-Setup.exe' }, sums: { url: 'https://github.com/Oliverwebdev/ChaosCore/releases/download/v1.1.0/SHA256SUMS.txt' } }, 'Oliverwebdev/ChaosCore', { dir }).catch((e) => e.message);
  yes(/gehört nicht zu diesem Projekt/.test(err), err);
  err = await downloadVerified({ ...info, setup: { ...info.setup, url: 'https://github.com/someone/else/releases/download/v1/ChaosCore-1.1.0-Setup.exe' }, sums: { url: 'https://github.com/someone/else/releases/download/v1/SHA256SUMS.txt' } }, 'Oliverwebdev/ChaosCore', { dir }).catch((e) => e.message);
  yes(/gehört nicht zu diesem Projekt/.test(err), 'fremdes Repo auf github.com abgelehnt');
  // Installationsart erkennen
  const fake = path.join(tmp, 'inst'); fs.mkdirSync(path.join(fake, 'app'), { recursive: true });
  eq(installInfo(path.join(fake, 'app'), 'ChaosCore.exe', 'linux').reason, 'not_windows');
  eq(installInfo(path.join(fake, 'app'), 'ChaosCore.exe', 'win32').reason, 'not_installed');
  fs.writeFileSync(path.join(fake, 'ChaosCore.exe'), ''); fs.writeFileSync(path.join(fake, 'Uninstall.exe'), '');
  eq(installInfo(path.join(fake, 'app'), 'ChaosCore.exe', 'win32').canInstall, true);
  fs.writeFileSync(path.join(fake, 'portable.flag'), '');
  eq(installInfo(path.join(fake, 'app'), 'ChaosCore.exe', 'win32').reason, 'portable');
  const nsi = fs.readFileSync(path.join(ROOT, 'build', 'installer.nsi'), 'utf8');
  yes(/\$\{IfNot\} \$\{Silent\}\s+!insertmacro MUI_LANGDLL_DISPLAY/.test(nsi), 'stilles Update fragt nicht nach der Sprache');
  yes(/RMDir \/r "\$INSTDIR\\app"/.test(nsi), 'alte Programmdateien werden vor dem Update entfernt');
});
await t('Signierte Updates: nur mit passender Signatur installierbar, fremde Schlüssel und veränderte Prüfsummen werden abgelehnt', async () => {
  const nodeCrypto = await import('node:crypto');
  const { signSums, verifySums, parsePublicKey, publicKeyBase64 } = await import('../src/release-signature.js');
  const { downloadVerified, checkForUpdate } = await import('../src/update-check.js');
  const { readProduct } = await import('../src/product.js');
  const mine = nodeCrypto.generateKeyPairSync('ed25519');
  const other = nodeCrypto.generateKeyPairSync('ed25519');
  const pub = parsePublicKey(publicKeyBase64(mine.publicKey));
  yes(pub, 'öffentlicher Schlüssel lässt sich einlesen');
  yes(!parsePublicKey('kein schlüssel') && !parsePublicKey(nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'der', type: 'spki' }).toString('base64')), 'nur Ed25519 wird akzeptiert');
  const sums = Buffer.from(`${ghSha}  ChaosCore-1.1.0-Setup.exe\n`);
  const sig = signSums(sums, mine.privateKey);
  yes(verifySums(sums, sig, [pub]).ok, 'eigene Signatur gültig');
  yes(!verifySums(Buffer.from(sums.toString().replace(/^./, 'f')), sig, [pub]).ok, 'veränderte Prüfsummen fallen auf');
  yes(!verifySums(sums, signSums(sums, other.privateKey), [pub]).ok, 'fremder Schlüssel fällt auf');
  yes(!verifySums(sums, 'Unsinn', [pub]).ok, 'kaputte Signaturdatei fällt auf');
  // product.json: Schlüssel werden eingelesen, Unsinn ignoriert
  const pf = path.join(tmp, 'product-keys.json');
  fs.writeFileSync(pf, JSON.stringify({ name: 'ChaosCore', releaseKeys: [publicKeyBase64(mine.publicKey), 'Quatsch'] }));
  eq(readProduct(pf).releaseKeys.length, 1);
  eq(readProduct(path.join(tmp, 'gibts-nicht.json')).releaseKeys.length, 0);

  // Update-Prüfung: ohne .sig ist ein Release bei Pflicht-Signatur noch nicht installierbar
  gh.releases = [ghRelease('v9.3.0', false, false)];
  const apiBefore = process.env.UCC_GITHUB_API;
  process.env.UCC_GITHUB_API = ghBase;
  let r = await checkForUpdate('Oliverwebdev/ChaosCore', '1.0.0', { requireSignature: true });
  yes(r.newer && !r.installable && r.awaitingSignature, `ohne Signatur nicht installierbar: ${JSON.stringify(r)}`);
  gh.releases[0].assets.push({ name: 'SHA256SUMS.txt.sig', size: 150, browser_download_url: `${ghBase}/dl/v9.3.0/SHA256SUMS.txt.sig` });
  r = await checkForUpdate('Oliverwebdev/ChaosCore', '1.0.0', { requireSignature: true });
  yes(r.installable && r.signed && r.sig?.url, 'mit Signatur installierbar');
  eq((await checkForUpdate('Oliverwebdev/ChaosCore', '1.0.0', { requireSignature: false })).installable, true, 'ohne eingetragene Schlüssel wie bisher');
  if (apiBefore === undefined) delete process.env.UCC_GITHUB_API; else process.env.UCC_GITHUB_API = apiBefore;

  // Download: Signatur wird vor dem Installer geprüft
  process.env.UCC_GITHUB_DOWNLOAD = ghBase;
  const dir = path.join(tmp, 'upd-signed');
  const info = { setup: { name: 'ChaosCore-1.1.0-Setup.exe', url: `${ghBase}/dl/v1.1.0/ChaosCore-1.1.0-Setup.exe`, size: ghSetup.length }, sums: { url: `${ghBase}/dl/v1.1.0/SHA256SUMS.txt` }, sig: { url: `${ghBase}/dl/v1.1.0/SHA256SUMS.txt.sig` } };
  try {
    gh.sums = null; gh.sig = sig;
    eq((await downloadVerified(info, 'Oliverwebdev/ChaosCore', { dir, publicKeys: [pub] })).sha256, ghSha, 'gültig signiert -> geladen');
    gh.sig = signSums(sums, other.privateKey);
    let err = await downloadVerified(info, 'Oliverwebdev/ChaosCore', { dir: dir + '2', publicKeys: [pub] }).catch((e) => e.message);
    yes(/Signatur des Updates passt nicht/.test(err), err);
    yes(!fs.existsSync(path.join(dir + '2', 'ChaosCore-1.1.0-Setup.exe')), 'bei falscher Signatur wird der Installer gar nicht erst geladen');
    // Angreifer tauscht Installer UND Prüfsumme (z. B. mit gekapertem GitHub-Konto), hat aber den Schlüssel nicht
    gh.sig = sig; gh.sums = `${'a'.repeat(64)}  ChaosCore-1.1.0-Setup.exe\n`;
    err = await downloadVerified(info, 'Oliverwebdev/ChaosCore', { dir: dir + '3', publicKeys: [pub] }).catch((e) => e.message);
    yes(/Signatur des Updates passt nicht/.test(err), err);
    err = await downloadVerified({ ...info, sig: null }, 'Oliverwebdev/ChaosCore', { dir: dir + '4', publicKeys: [pub] }).catch((e) => e.message);
    yes(/nicht signiert/.test(err), err);
  } finally {
    gh.sums = null; gh.sig = null; gh.releases = [];
    delete process.env.UCC_GITHUB_DOWNLOAD;
  }
});
await t('Signier-Werkzeug: Schlüssel mit Passwort, prüft Release-Dateien vor dem Signieren, Signatur passt', async () => {
  const { verifySums, parsePublicKey } = await import('../src/release-signature.js');
  const keyFile = path.join(tmp, 'sign', 'release-key.pem');
  const env = { ...process.env, CHAOSCORE_KEY_PASSPHRASE: 'ein-langes-test-passwort', UCC_GITHUB_API: ghBase, NO_COLOR: '1' };
  let r = await run('scripts/release-sign.mjs', ['keygen', '--key', keyFile], env);
  eq(r.code, 0, r.out);
  yes(/BEGIN ENCRYPTED PRIVATE KEY/.test(fs.readFileSync(keyFile, 'utf8')), 'privater Schlüssel ist verschlüsselt gespeichert');
  const pubB64 = r.out.match(/"releaseKeys": \["([A-Za-z0-9+/=]+)"\]/)?.[1];
  yes(pubB64 && parsePublicKey(pubB64), 'öffentlicher Schlüssel wird ausgegeben');
  eq((await run('scripts/release-sign.mjs', ['keygen', '--key', keyFile], env)).code, 1, 'vorhandener Schlüssel wird nie überschrieben');
  eq((await run('scripts/release-sign.mjs', ['sign-file', path.join(tmp, 'gibts-nicht'), '--key', keyFile], { ...env, CHAOSCORE_KEY_PASSPHRASE: 'falsch' })).code, 1);

  gh.releases = [ghRelease('v1.1.0', false, false)];
  const out = path.join(tmp, 'sign', 'SHA256SUMS.txt.sig');
  try {
    r = await run('scripts/release-sign.mjs', ['sign', 'v1.1.0', '--key', keyFile, '--yes', '--out', out], env);
    eq(r.code, 0, r.out);
    const sums = Buffer.from(`${ghSha}  ChaosCore-1.1.0-Setup.exe\n`);
    yes(verifySums(sums, fs.readFileSync(out, 'utf8'), [parsePublicKey(pubB64)]).ok, 'erzeugte Signatur ist gültig');
    // Passt eine Prüfsumme nicht zur Datei im Release, wird nicht signiert
    gh.sums = `${'b'.repeat(64)}  ChaosCore-1.1.0-Setup.exe\n`;
    r = await run('scripts/release-sign.mjs', ['sign', 'v1.1.0', '--key', keyFile, '--yes', '--out', out + '2'], env);
    yes(r.code === 1 && /NICHT signieren/.test(r.out) && !fs.existsSync(out + '2'), r.out);
    // falsches Passwort
    gh.sums = null;
    r = await run('scripts/release-sign.mjs', ['sign', 'v1.1.0', '--key', keyFile, '--yes', '--out', out + '3'], { ...env, CHAOSCORE_KEY_PASSPHRASE: 'falsch-falsch-falsch' });
    yes(r.code === 1 && /Passwort falsch/.test(r.out), r.out);
    // Ein-Klick (Release-signieren.bat): sucht das neueste unsignierte Release, auch hinter einem signierten
    gh.releases = [ghRelease('v1.2.0', true, true), ghRelease('v1.1.0', false, false)];
    r = await run('scripts/release-sign.mjs', ['auto', '--key', keyFile, '--yes', '--out', out + '4'], env);
    yes(r.code === 0 && /Release v1\.1\.0/.test(r.out) && fs.existsSync(out + '4'), r.out);
    gh.releases = [ghRelease('v1.2.0', true, true)];
    r = await run('scripts/release-sign.mjs', ['auto', '--key', keyFile, '--yes', '--out', out + '5'], env);
    yes(r.code === 0 && /Nichts zu tun/.test(r.out) && !fs.existsSync(out + '5'), r.out);
    if (process.platform !== 'win32') yes((await run('scripts/release-sign.mjs', ['remember', '--key', keyFile], env)).code === 1, 'Passwort merken nur unter Windows');
    yes(/kein Passwort gemerkt/.test((await run('scripts/release-sign.mjs', ['forget', '--key', keyFile], env)).out), 'forget ohne gemerktes Passwort');
    const bat = fs.readFileSync(path.join(ROOT, 'scripts', 'Release-signieren.bat'), 'utf8');
    yes(/release-sign\.mjs auto --upload/.test(bat) && /\r\n/.test(bat), 'Ein-Klick-Datei ruft auto --upload auf (Windows-Zeilenenden)');
  } finally { gh.releases = []; gh.sums = null; }
  yes(/\*\.pem/.test(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')), 'Schlüsseldateien sind von Git ausgeschlossen');
});
await t('Lizenz-/Testversion-Modul: ohne Marker voll freigeschaltet, mit Marker zeitlich befristet erkannt', async () => {
  const markerFile = path.join(tmp, 'license-marker.json');
  process.env.UCC_TESTVERSION_FILE = markerFile; // vor dem allerersten Import setzen - der Pfad wird beim Laden des Moduls einmal gelesen
  const { getLicenseState, resetLicenseCache, isUnlocked } = await import('../src/license.js');

  // Ohne Marker-Datei: normale, volle Version.
  resetLicenseCache();
  let s = getLicenseState();
  yes(!s.testVersion && !s.expired, 'ohne Marker-Datei hätte es keine Testversion sein dürfen');
  yes(isUnlocked('irgendein-feature'), 'ohne Lizenz-Beschränkung sollte alles freigeschaltet sein');

  // Noch gültige Testversion.
  fs.writeFileSync(markerFile, JSON.stringify({ expiresAt: new Date(Date.now() + 3600_000).toISOString() }));
  resetLicenseCache();
  s = getLicenseState();
  yes(s.testVersion && !s.expired, 'eine noch gültige Testversion hätte nicht als abgelaufen gelten dürfen');

  // Abgelaufene Testversion.
  fs.writeFileSync(markerFile, JSON.stringify({ expiresAt: new Date(Date.now() - 3600_000).toISOString() }));
  resetLicenseCache();
  s = getLicenseState();
  yes(s.testVersion && s.expired, 'eine abgelaufene Testversion hätte als abgelaufen erkannt werden müssen');

  fs.rmSync(markerFile, { force: true });
});
await t('Testversion-Modus: eine abgelaufene Testversion verweigert den Start, ohne Daten anzufassen', async () => {
  const dir = path.join(tmp, 'license-expired');
  const home = path.join(dir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const markerFile = path.join(dir, 'testversion.json');
  fs.writeFileSync(markerFile, JSON.stringify({ expiresAt: new Date(Date.now() - 3600_000).toISOString() }));
  const dataDir = path.join(dir, 'data');
  const env = { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: dataDir, UCC_TESTVERSION_FILE: markerFile, UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock' };
  const r = await run('src/server.js', [], env, '', 8000);
  yes(r.code !== 0, `abgelaufene Testversion hätte den Start verweigern müssen (Exit-Code ${r.code})`);
  yes(/abgelaufen/.test(r.out), `klare Meldung über den Ablauf fehlt in der Ausgabe:\n${r.out.slice(-500)}`);
  yes(!fs.existsSync(dataDir), 'eine verweigerte abgelaufene Testversion hätte keine Daten anlegen dürfen');
});
await t('Testversion-Modus: eine noch gültige Testversion startet normal und zeigt das Wasserzeichen', async () => {
  const dir = path.join(tmp, 'license-valid');
  fs.cpSync(A.data, path.join(dir, 'data'), { recursive: true });
  const home = path.join(dir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const markerFile = path.join(dir, 'testversion.json');
  const expiresAt = new Date(Date.now() + 3600_000).toISOString();
  fs.writeFileSync(markerFile, JSON.stringify({ expiresAt }));
  const cfgFile2 = path.join(dir, 'data', 'config.json');
  const cfg2 = JSON.parse(fs.readFileSync(cfgFile2, 'utf8'));
  const port2 = 20000 + Math.floor(Math.random() * 20000);
  cfg2.server.port = port2;
  fs.writeFileSync(cfgFile2, JSON.stringify(cfg2, null, 2));
  const env = { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: path.join(dir, 'data'), UCC_TESTVERSION_FILE: markerFile, UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock' };
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')], { env, cwd: ROOT });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  try {
    await waitFor(() => /läuft\./.test(out), 10000, 'Server-Startmeldung (gültige Testversion)');
    const r = await fetch(`http://localhost:${port2}/api/status`, { headers: { 'x-admin-token': cfg2.server.adminToken } });
    const body = await r.json();
    yes(body.state?.license?.testVersion === true, `Status hätte die Testversion melden müssen: ${JSON.stringify(body.state?.license)}`);
    eq(body.state.license.expiresAt, expiresAt, 'Ablaufdatum im Status stimmt nicht mit dem Marker überein');
  } finally {
    p.kill();
  }
});
await t('Dashboard: Profil exportieren und auf anderem Stand wieder importieren', async () => {
  // Preis ändern, damit der Export danach einen erkennbaren Unterschied zur Vorlage hat
  await api('action/update', { id: 'ceasefire', cost: 777 });
  const exp = await api('profile/export', {});
  yes(exp.json.schema === 1 && exp.json.keys && exp.json.actions?.actions?.length > 0, 'Export-Grundgerüst fehlt');
  yes(!('twitch' in exp.json) && !JSON.stringify(exp.json).includes(cfg.server.adminToken), 'Export enthält Zugangsdaten');
  yes(exp.json.actions.actions.find((a) => a.id === 'ceasefire')?.cost === 777, 'geänderter Preis fehlt im Export');
  // Preis wieder ändern, dann den Export reimportieren — danach muss wieder 777 gelten
  await api('action/update', { id: 'ceasefire', cost: 150 });
  eq((await st()).actions.find((a) => a.id === 'ceasefire').cost, 150);
  const imp = await api('profile/import', exp.json);
  yes(imp.json.ok && imp.json.actionsImported, `Import fehlgeschlagen: ${JSON.stringify(imp.json)}`);
  eq((await st()).actions.find((a) => a.id === 'ceasefire').cost, 777);
  const badImport = await api('profile/import', { schema: 99 });
  yes(!badImport.json.ok, 'unbekanntes Profil-Format hätte abgelehnt werden müssen');
  await api('action/update', { id: 'ceasefire', cost: 150 }); // zurücksetzen
});
await t('Testlauf (trocken) aus dem Dashboard zeigt Overlay ohne Twitch-Aufruf', async () => {
  const before = Object.keys(mock.st.redemptionStatus).length;
  const n = events.length;
  yes((await api('test', { id: 'ceasefire', dry: true })).json.ok, 'test');
  await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.test), 4000, 'Test-Alert');
  await sleep(300); eq(Object.keys(mock.st.redemptionStatus).length, before, 'keine Twitch-Statusänderung');
});
await t('Verbindungsabbruch: Server verbindet neu und arbeitet weiter', async () => {
  const subs = mock.st.subscriptions;
  mock.dropSockets();
  // Kanalpunkte, Bits (channel.cheer) und seit Schritt 11 auch Chat (channel.chat.message) sind
  // drei eigene, getrennte EventSub-Abos, seit Schritt 12 (Session Stats) dazu stream.online und
  // stream.offline, seit dem Overlay-Umbau die drei Chat-Löschungen (Overlay-Chat) - eine Neuverbindung meldet also acht neue an.
  await waitFor(() => mock.st.subscriptions === subs + 8, 8000, 'Neuverbindung');
  await gsiPost('live');
  await done(redeem('Feuerpause', 'sven'));
});
await t('Preset-Metadaten (Name/Autor) landen im Export; eigener Overlay-Sound/-Bild wird hochgeladen, bedient, exportiert und wieder importiert', async () => {
  const expNamed = await api('profile/export', { name: 'Mein Chaos-Preset', author: 'Oliver' });
  eq(expNamed.json.preset?.name, 'Mein Chaos-Preset', 'Preset-Name fehlt im Export');
  eq(expNamed.json.preset?.author, 'Oliver', 'Preset-Autor fehlt im Export');
  const expUnnamed = await api('profile/export', {});
  yes(!expUnnamed.json.preset, 'ohne Name/Autor sollte kein preset-Feld entstehen');

  // Vorher: kein eigener Sound/Bild -> Status sagt das, die Auslieferungs-Route liefert 404.
  let s = await st();
  yes(!s.state.hasCustomSound && !s.state.overlay.customSound, 'vor dem Hochladen sollte kein Sound gesetzt sein');
  let r404 = await fetch(`${base}/overlay-asset/sound`);
  eq(r404.status, 404, 'ohne hochgeladenen Sound sollte die Route 404 liefern');

  // Falscher Dateityp / zu groß werden abgelehnt, ohne irgendetwas zu speichern.
  const badMime = await api('overlay/asset', { kind: 'sound', name: 'böse.exe', mime: 'application/octet-stream', dataBase64: Buffer.from('x').toString('base64') });
  yes(!badMime.json.ok, 'unerlaubter Dateityp hätte abgelehnt werden müssen');
  const tooBig = await api('overlay/asset', { kind: 'image', name: 'riesig.png', mime: 'image/png', dataBase64: Buffer.alloc(1000 * 1024, 1).toString('base64') });
  yes(!tooBig.json.ok, 'zu große Datei hätte abgelehnt werden müssen');

  // Seit wird auch der Inhalt geprüft (Dateisignatur passend zum Typ).
  const wrongContent = await api('overlay/asset', { kind: 'sound', name: 'kein-mp3.mp3', mime: 'audio/mpeg', dataBase64: Buffer.from('MZ-das-ist-kein-mp3').toString('base64') });
  yes(!wrongContent.json.ok && /passt nicht zum angegebenen Typ/.test(wrongContent.json.error || ''), 'Datei mit falschem Inhalt hätte abgelehnt werden müssen');
  // Echter Upload (klein, erfundener Rest - aber mit echter MP3-/PNG-Signatur am Anfang).
  const soundBytes = Buffer.concat([Buffer.from('ID3'), Buffer.from('-FAKE-MP3-BYTES-FOR-TEST')]);
  const up = await api('overlay/asset', { kind: 'sound', name: 'mein-sound.mp3', mime: 'audio/mpeg', dataBase64: soundBytes.toString('base64') });
  yes(up.json.ok && up.json.customSound?.name === 'mein-sound.mp3', `Sound-Upload fehlgeschlagen: ${JSON.stringify(up.json)}`);
  const imgBytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('FAKE-PNG-BYTES-FOR-TEST')]);
  const upImg = await api('overlay/asset', { kind: 'image', name: 'mein-logo.png', mime: 'image/png', dataBase64: imgBytes.toString('base64') });
  yes(upImg.json.ok, `Bild-Upload fehlgeschlagen: ${JSON.stringify(upImg.json)}`);

  s = await st();
  yes(s.state.hasCustomSound && s.state.hasCustomImage, 'Status sollte jetzt beide eigenen Dateien zeigen');
  yes(s.state.overlay.customSound?.name === 'mein-sound.mp3' && s.state.overlay.customImage?.name === 'mein-logo.png', 'Dashboard-Metadaten fehlen/falsch');

  const rSound = await fetch(`${base}/overlay-asset/sound`);
  eq(rSound.status, 200, 'Sound-Route sollte jetzt 200 liefern');
  eq(rSound.headers.get('content-type'), 'audio/mpeg', 'falscher Content-Type für den Sound');
  yes((await rSound.arrayBuffer()).byteLength === soundBytes.length, 'ausgelieferte Sound-Datei stimmt nicht mit dem Upload überein');

  // Export bettet die Datei als Base64 ein - genug, um sie auf einem anderen Rechner wiederherzustellen.
  const expWithAsset = await api('profile/export', {});
  yes(expWithAsset.json.overlay.customSound?.dataBase64 && expWithAsset.json.overlay.customImage?.dataBase64, 'eingebettete Base64-Dateien fehlen im Export');

  // Entfernen funktioniert und wird sofort ausgeliefert/im Status sichtbar.
  const rm = await api('overlay/asset/remove', { kind: 'sound' });
  yes(rm.json.ok, 'Entfernen fehlgeschlagen');
  s = await st();
  yes(!s.state.hasCustomSound && s.state.hasCustomImage, 'nach dem Entfernen des Sounds sollte nur noch das Bild gesetzt sein');

  // Reimport auf denselben Stand stellt den entfernten Sound aus der eingebetteten Datei wieder her.
  const imp = await api('profile/import', expWithAsset.json);
  yes(imp.json.ok, `Import mit eingebetteten Dateien fehlgeschlagen: ${JSON.stringify(imp.json)}`);
  s = await st();
  yes(s.state.hasCustomSound && s.state.overlay.customSound?.name === 'mein-sound.mp3', 'eingebetteter Sound wurde beim Import nicht wiederhergestellt');

  // Aufräumen für nachfolgende Tests.
  await api('overlay/asset/remove', { kind: 'sound' });
  await api('overlay/asset/remove', { kind: 'image' });
});
await t('One-Click-Presets: mitgeliefertes Preset wird gelistet und übernimmt Tasten/Aktionen über den normalen Import-Pfad', async () => {
  const list = await api('presets');
  yes(Array.isArray(list.json.presets) && list.json.presets.length > 0, 'es sollte mindestens ein mitgeliefertes Preset geben');
  const classic = list.json.presets.find((p) => p.id === 'cs2-klassisch');
  yes(classic && classic.name && classic.targetGame === 'cs2', 'Preset "cs2-klassisch" fehlt oder ist unvollständig');

  await api('action/update', { id: 'ceasefire', cost: 999 }); // vom Standard abweichen, damit die Übernahme erkennbar ist
  // Vorschau (erster Klick im Dashboard): nennt die Änderung, ändert aber nichts.
  const pv = await api('preset/preview', { id: 'cs2-klassisch' });
  yes(pv.json.ok && pv.json.report.actions.changed.some((x) => x.id === 'ceasefire' && x.what.includes('cost')), `Preset-Vorschau zeigt die Preisänderung nicht: ${JSON.stringify(pv.json).slice(0, 200)}`);
  eq((await st()).actions.find((a) => a.id === 'ceasefire').cost, 999, 'die Preset-Vorschau hat schon etwas geändert');
  yes(!(await api('preset/preview', { id: '../../etc/passwd' })).json.ok, 'Vorschau für ein unbekanntes Preset hätte abgelehnt werden müssen');
  const applied = await api('preset/apply', { id: 'cs2-klassisch' });
  yes(applied.json.ok, `Preset-Übernahme fehlgeschlagen: ${JSON.stringify(applied.json)}`);
  eq((await st()).actions.find((a) => a.id === 'ceasefire').cost, 150, 'Preset sollte den Standardpreis wiederherstellen');

  const unknown = await api('preset/apply', { id: 'nicht_vorhanden' });
  yes(!unknown.json.ok, 'unbekanntes Preset hätte abgelehnt werden müssen');
});
await t('Chaos-Overload: ChaosCore löst wirklich einen Spiel-Effekt aus, nicht nur eine Bildschirmmeldung', async () => {
  // Das Overlay verspricht beim Overload "ChaosCore übernimmt kurz die Kontrolle" — das muss auch
  // etwas im Spiel auslösen. "Waffensteuer" (strong, 22 Chaos) mehrfach auslösen,
  // bis Overload greift. Gezählt werden nur Auslösungen im Spiel (Ziel "game", hier mit
  // gespielter Tastatur); ein Trockentest bleibt folgenlos und füllt den Balken nie.
  // Wichtig: "ausgelöst" anhand des SSE-Streams (ab jetzt, Index n) prüfen, nicht am kumulierten
  // Server-Log — der könnte den Satz schon von früheren Tests im Lauf enthalten.
  const n = events.length;
  const overloaded = () => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'overload');
  await gsiPost('live'); // der Spielstand gilt nach 25 s ohne Meldung als veraltet
  await waitFor(async () => { const s = (await st()).state; return !s.current && !s.queue.length; }, 8000, 'Warteschlange leer');
  const chaosBefore = (await st()).state.chaos;
  await api('test', { id: 'weapon_tax', dry: true });
  await waitFor(async () => { const s = (await st()).state; return !s.current && !s.queue.length; }, 8000, 'Trockentest fertig');
  yes((await st()).state.chaos <= chaosBefore, 'Trockentest füllt das Community-Ziel nicht');
  // Schwelle 10 statt 100: ein echter Lauf (14) reicht. Mehrere dauern bis zum Rundenende, dazwischen klingt Chaos ab.
  const goalTo = (value) => api('goal', { name: 'Chaos Overload', basis: 'both', thresholds: [{ id: 'overload', name: 'Chaos Overload', value, actionId: null }] });
  try {
    yes((await goalTo(10)).json.ok, 'Schwelle gesetzt');
    for (let i = 0; i < 4 && !overloaded(); i++) {
      await gsiPost('live');
      const r = await api('simulate', { kind: 'points', id: 'weapon_tax', target: 'game', ignoreCooldown: true });
      yes(r.json.queued, JSON.stringify(r.json));
      await waitFor(async () => { const s = (await st()).state; return overloaded() || (!s.current && !s.queue.length); }, 10000, 'Waffensteuer fertig');
    }
  } finally { await goalTo(100); }
  yes(overloaded(), 'Chaos-Overload wurde nicht ausgelöst');
  await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore'), 6000, 'ChaosCore hat keinen echten Effekt ausgelöst');
  // ChaosCore-Effekte sind keine Zuschauer-Einlösung: kein DB-Eintrag, keine Twitch-Statusänderung.
  yes(!(await st()).recent.some((r) => r.user_name === 'ChaosCore'), 'ChaosCore-Effekt hätte keinen Einlösungs-Eintrag erzeugen dürfen');
});
await t('Community-Ziel: eigener Name/Grundlage/feste Schwellen-Aktion, Grundlage filtert Punkte/Bits getrennt', async () => {
  // Der vorherige Test (Chaos-Overload) treibt Chaos per Trockentests absichtlich über die Schwelle
  // und kann dabei mehrere Trockentests gleichzeitig in der Warteschlange haben: der Überlauf setzt
  // Chaos zwar bei GENAU einem von ihnen auf 0 zurück, ein noch laufender zweiter/dritter Trockentest
  // kann aber danach noch etwas Chaos nachliefern, ohne selbst die (immer noch Standard-)Schwelle von
  // 100 zu erreichen - das Chaos-Meter bleibt dann bei einem Rest >0 stehen, auch wenn die
  // Warteschlange längst wieder leer ist. Deshalb NICHT nur auf eine leere Warteschlange warten,
  // sondern auf state.chaos === 0 UNTER DER NOCH UNVERÄNDERTEN Standard-Schwelle (100) - das ist
  // dort gleichbedeutend mit "wirklich 0 Rest-Chaos", bevor unten die eigene, viel kleinere Schwelle
  // (8) gesetzt wird, die sonst von genau so einem Rest sofort falsch ausgelöst würde.
  await waitFor(async () => { const s = await st(); return s.state.queue.length === 0 && !s.state.current; }, 6000, 'Warteschlange/laufender Effekt vom vorherigen Test wurden nicht rechtzeitig leer/fertig');
  await waitFor(async () => (await st()).state.chaos === 0, 15000, 'Rest-Chaos vom vorherigen Test ist nicht rechtzeitig abgeklungen (siehe decay-Timer)');
  // Validierung: kaputte Eingaben werden abgelehnt, bevor überhaupt etwas gespeichert wird.
  yes(!(await api('goal', { name: 'X', basis: 'ungueltig', thresholds: [{ value: 10 }] })).json.ok, 'ungültige Grundlage hätte abgelehnt werden müssen');
  yes(!(await api('goal', { name: 'X', basis: 'both', thresholds: [] })).json.ok, 'leere Schwellenliste hätte abgelehnt werden müssen');
  yes(!(await api('goal', { name: 'X', basis: 'both', thresholds: [{ value: 10, actionId: 'gibt_es_nicht' }] })).json.ok, 'unbekannte Aktion hätte abgelehnt werden müssen');
  const tooMany = Array.from({ length: 6 }, (_, i) => ({ value: 10 + i }));
  yes(!(await api('goal', { name: 'X', basis: 'both', thresholds: tooMany })).json.ok, 'mehr als 5 Schwellen hätten abgelehnt werden müssen');

  // Teststabilität (untersucht 2026-11-13): dieser Test schlug in rund jedem fünften Lauf mit
  // "Zeitüberschreitung: bits_jump_spam -> done" fehl. Ursache: der vorherige Test (Chaos-Overload)
  // löst beim Überlauf eine ZUFÄLLIGE Aktion aus dem Pool aus. Ist das zufällig eine Bits-Stufe,
  // setzt deren Ende die Abklingzeit der Stufe "bits" (15 s x UCC_TIME_SCALE 0,02 = 300 ms) - ein
  // Cheer in genau diesem Fenster wird korrekt mit "Cooldown läuft noch" abgewiesen, und der Test
  // wartete vergeblich. Kein Programmfehler. Deshalb vor jedem Cheer warten, bis nichts mehr läuft
  // UND die Abklingzeit sicher vorbei ist.
  const settleBits = async () => {
    const idle = async () => { const s = await st(); return s.state.queue.length === 0 && !s.state.current; };
    for (let i = 0; i < 20; i++) {
      await waitFor(idle, 8000, 'vor dem Cheer läuft noch ein Effekt');
      await sleep(450); // länger als die skalierte Bits-Abklingzeit (300 ms)
      if (await idle()) return;
    }
    throw new Error('System kam vor dem Cheer nicht zur Ruhe');
  };
  // Ab hier wird das Community-Ziel absichtlich auf sehr kleine, leicht selbst-auslösende Schwellen
  // umgestellt - in einem try/finally, damit auch bei einem fehlschlagenden Assert unten GARANTIERT
  // auf den Standard zurückgesetzt wird. Ohne das würde ein hier liegen gebliebenes, kleines
  // Schwellen-Setup ALLE folgenden Tests verseuchen (jede weitere Einlösung dieser Kategorie würde
  // die Schwelle immer wieder treffen) - genau das ist beim ersten Entwurf dieses Tests passiert.
  try {
    // Grundlage "Nur Punkte": ein Bits-Cheer darf NICHT zum Fortschritt beitragen. Ein Trockentest mit
    // exakt der konfigurierten Chaos-Menge (8, Kategorie "small") erreicht die Schwelle beim ersten Mal
    // und löst deterministisch die fest hinterlegte Aktion aus (keine zufällige Wahl aus dem Pool).
    let r = await api('goal', { name: 'Nur Punkte', basis: 'points', thresholds: [{ name: 'Nur Punkte', value: 8, actionId: 'jump_spam' }] });
    yes(r.json.ok, `Community-Ziel speichern fehlgeschlagen: ${JSON.stringify(r.json)}`);
    eq((await st()).communityGoal.name, 'Nur Punkte', 'Community-Ziel-Name fehlt im Status');

    await settleBits();
    mock.cheer({ bits: 100, user: 'nurpunktetester' }); // löst bits_jump_spam aus (Chaos 10) - darf bei basis "points" nicht zählen
    await waitFor(async () => (await st()).recent.find((x) => x.action_id === 'bits_jump_spam' && x.user_name === 'nurpunktetester')?.status === 'done', 6000, 'bits_jump_spam -> done');
    eq((await st()).state.chaos, 0, 'Bits-Cheer hätte bei basis "points" nicht zum Community-Ziel beitragen dürfen');

    let n = events.length;
    const r2 = await api('simulate', { kind: 'points', id: 'jump_spam', target: 'game', ignoreCooldown: true });
    yes(r2.json.ok, `Trockentest fehlgeschlagen: ${JSON.stringify(r2.json)}`);
    await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'overload' && e.fx.name === 'Nur Punkte'), 6000, 'Community-Ziel "Nur Punkte" wurde nicht bei genau 8 Chaos erreicht');
    await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore' && e.fx.title === 'Sprung-Spam'), 6000, 'die fest konfigurierte Aktion "Sprung-Spam" wurde nicht ausgelöst');

    // Grundlage "Nur Bits": jetzt umgekehrt - ein Punkte-Trockentest darf nicht zählen, ein Bits-Cheer
    // mit exakt passender Chaos-Menge (10, Kategorie "bits") löst die feste Bits-Aktion deterministisch aus.
    r = await api('goal', { name: 'Nur Bits', basis: 'bits', thresholds: [{ name: 'Nur Bits', value: 10, actionId: 'bits_jump_spam' }] });
    yes(r.json.ok, `Community-Ziel speichern fehlgeschlagen: ${JSON.stringify(r.json)}`);

    const r3 = await api('simulate', { kind: 'points', id: 'jump_spam', target: 'game', ignoreCooldown: true });
    yes(r3.json.ok, `Trockentest fehlgeschlagen: ${JSON.stringify(r3.json)}`);
    await sleep(500);
    eq((await st()).state.chaos, 0, 'Punkte-Trockentest hätte bei basis "bits" nicht zum Community-Ziel beitragen dürfen');

    n = events.length;
    await settleBits();
    mock.cheer({ bits: 100, user: 'nurbitstester' });
    await waitFor(async () => (await st()).recent.find((x) => x.action_id === 'bits_jump_spam' && x.user_name === 'nurbitstester')?.status === 'done', 6000, 'bits_jump_spam -> done');
    await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'overload' && e.fx.name === 'Nur Bits'), 6000, 'Community-Ziel "Nur Bits" wurde nicht bei genau 10 Chaos erreicht');
    await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore' && e.fx.title === 'Bits-Sprung-Spam'), 6000, 'die fest konfigurierte Bits-Aktion wurde nicht ausgelöst');
  } finally {
    // Aufräumen: Standard-Community-Ziel wiederherstellen, damit spätere Tests (u. a. Season) sich
    // weiterhin auf das Standardverhalten verlassen können. Zusätzliche Wartezeit, damit der durch
    // die Trockentests oben gesetzte Cooldown der Kategorie "small" (siehe engine.js finish()) beim
    // folgenden Season-Test (Feuerpause, ebenfalls Kategorie "small") sicher abgelaufen ist.
    const restore = await api('goal', { name: 'Chaos Overload', basis: 'both', thresholds: [{ id: 'overload', name: 'Chaos Overload', value: 100, actionId: null }] });
    yes(restore.json.ok, `Zurücksetzen des Community-Ziels fehlgeschlagen: ${JSON.stringify(restore.json)}`);
    await sleep(2600);
  }
});
await t('Season: Chaos-Score wird über echte Einlösungen gezählt, "Season beenden" hält den Spitzenreiter fest und setzt zurück', async () => {
  // Trockentests (siehe Chaos-Overload-Test) zählen hier bewusst NICHT mit (finish() schließt
  // item.test/item.system aus) - nur echte Zuschauer-Einlösungen. Die laufende Season sammelt
  // über den gesamten Testlauf hinweg, darum verlässt sich dieser Test nicht auf eine bestimmte
  // Platzierung, sondern vergleicht den Spitzenreiter VOR dem Beenden mit dem zurückgegebenen Sieger.
  await done(redeem('Feuerpause', 'sven')); // sorgt für mindestens einen frischen Eintrag in dieser Season
  let s = await st();
  yes(s.state.season.chaosHall.length > 0, 'Season-Bestenliste sollte nicht leer sein');
  yes(s.state.season.lengthDays === 7, 'Season-Standardlaufzeit sollte 7 Tage sein');
  yes(s.state.season.endsAt > Date.now(), 'Season sollte noch nicht abgelaufen sein');
  const top = s.state.season.chaosHall[0];

  const end = await api('season/end', {});
  yes(end.json.ok, `Season beenden fehlgeschlagen: ${JSON.stringify(end.json)}`);
  eq(end.json.winner.name, top.name, 'Sieger der beendeten Season stimmt nicht mit dem vorherigen Spitzenreiter überein');
  eq(end.json.winner.chaos, top.chaos, 'Chaos-Score des Siegers stimmt nicht');

  s = await st();
  eq(s.state.season.chaosHall.length, 0, 'neue Season sollte ohne Teilnehmer starten');
  yes(s.state.season.lastWinner?.name === top.name && s.state.season.lastWinner?.chaos === top.chaos, 'letzter Season-Sieger fehlt/stimmt nicht');
  yes(s.state.season.endsAt > Date.now(), 'neue Season sollte wieder eine volle Laufzeit haben');
});
await t('Dashboard-Feld für Season-Dauer: Grenzen geprüft, wirkt sofort auf die laufende Season', async () => {
  yes(!(await api('season/config', { lengthDays: 0 })).json.ok, 'zu kurze Season-Dauer hätte abgelehnt werden müssen');
  yes(!(await api('season/config', { lengthDays: 91 })).json.ok, 'zu lange Season-Dauer hätte abgelehnt werden müssen');

  const before = (await st()).state.season;
  eq(before.lengthDays, 7, 'Voraussetzung für diesen Test: Season sollte noch bei der Standardlaufzeit sein');
  const r = await api('season/config', { lengthDays: 14 });
  yes(r.json.ok && r.json.season.lengthDays === 14, 'Season-Dauer hätte auf 14 Tage geändert werden müssen');

  const after = (await st()).state.season;
  eq(after.lengthDays, 14, 'neue Season-Dauer fehlt im Status');
  // Dieselbe laufende Season (startedAt unverändert), aber mit verschobenem Enddatum - nicht erst
  // nach dem nächsten Season-Wechsel wirksam (engine.js: refreshSeasonLength()).
  eq(after.startedAt, before.startedAt, 'die Änderung hätte keine neue Season starten dürfen');
  yes(after.endsAt > before.endsAt, 'das Enddatum der laufenden Season hätte sich sofort verlängern müssen');

  await api('season/config', { lengthDays: 7 }); // zurücksetzen für nachfolgende Tests/Erwartungen
});
await t('Chat-Befehle: eigene Befehle, Abklingzeit, Validierung', async () => {
  const { CHAT_STATS_TRIGGER } = await import('../src/config.js');
  // Validierung, bevor überhaupt etwas gespeichert wird.
  yes(!(await api('chat/command/add', { trigger: '', response: 'x' })).json.ok, 'leerer Trigger hätte abgelehnt werden müssen');
  yes(!(await api('chat/command/add', { trigger: '!a b', response: 'x' })).json.ok, 'Trigger mit Leerzeichen hätte abgelehnt werden müssen');
  yes(!(await api('chat/command/add', { trigger: CHAT_STATS_TRIGGER, response: 'x' })).json.ok, 'der reservierte Statistik-Befehl hätte nicht überschrieben werden dürfen');
  yes(!(await api('chat/command/add', { trigger: '!discord', response: '' })).json.ok, 'leere Antwort hätte abgelehnt werden müssen');

  const add = await api('chat/command/add', { trigger: '!Discord', response: 'https://discord.gg/beispiel' });
  yes(add.json.ok, `Befehl anlegen fehlgeschlagen: ${JSON.stringify(add.json)}`);
  eq(add.json.command.trigger, '!discord', 'Trigger hätte klein geschrieben gespeichert werden müssen');
  yes(!(await api('chat/command/add', { trigger: '!discord', response: 'anders' })).json.ok, 'doppelter Trigger (andere Schreibweise) hätte abgelehnt werden müssen');

  // Chat erst jetzt einschalten, alle Ankündigungen aus - dieser Test prüft nur den Befehl selbst.
  await api('chat/config', { enabled: true, announceEffect: false, announceSeasonEndingSoon: false, announceSeasonWinner: false, cooldownSec: 50 });

  const before = (mock.st.chatMessages || []).length;
  mock.chat({ text: '!discord', user: 'chatfan1' });
  await waitFor(() => (mock.st.chatMessages || []).length > before, 4000, 'Antwort auf !discord');
  eq(mock.st.chatMessages[mock.st.chatMessages.length - 1], 'https://discord.gg/beispiel', 'falsche Antwort auf !discord');

  // Abklingzeit: eine sofortige zweite Auslösung desselben Befehls bleibt stumm
  // (50s Abklingzeit * UCC_TIME_SCALE 0.02 = 1s im echten Testlauf).
  const afterFirst = mock.st.chatMessages.length;
  mock.chat({ text: '!discord', user: 'chatfan2' });
  await sleep(300);
  eq(mock.st.chatMessages.length, afterFirst, 'eine zu schnelle zweite Auslösung hätte durch die Abklingzeit unterdrückt werden müssen');

  // Ein deaktivierter Befehl antwortet gar nicht mehr, unabhängig von der Abklingzeit.
  await api('chat/command/toggle', { id: add.json.command.id, enabled: false });
  await sleep(1200);
  const beforeDisabled = mock.st.chatMessages.length;
  mock.chat({ text: '!discord', user: 'chatfan3' });
  await sleep(300);
  eq(mock.st.chatMessages.length, beforeDisabled, 'ein deaktivierter Befehl hätte nicht mehr antworten dürfen');

  await api('chat/command/remove', { id: add.json.command.id });
  yes(!(await st()).chat.commands.some((c) => c.id === add.json.command.id), 'Befehl hätte entfernt werden müssen');
  yes(!(await api('chat/command/remove', { id: add.json.command.id })).json.ok, 'erneutes Entfernen eines schon gelöschten Befehls hätte fehlschlagen müssen');

  await api('chat/config', { enabled: false }); // zurücksetzen für nachfolgende Tests
});
await t('Chat: ausgelöster Effekt wird angekündigt, eingebauter "!chaosstats"-Befehl nutzt echte Zuschauerdaten', async () => {
  const { CHAT_STATS_TRIGGER } = await import('../src/config.js');
  await api('chat/config', { enabled: true, announceEffect: true, announceSeasonEndingSoon: false, announceSeasonWinner: false, cooldownSec: 0 });

  const before = (mock.st.chatMessages || []).length;
  // Erneut versuchen, falls die Einlösung ausnahmsweise genau in ein kurzes EventSub-Reconnect-
  // Fenster fällt (siehe Schritt 7: Neuverbindung ist robust, aber eine einzelne Mock-Nachricht
  // während der Umschaltung kann verloren gehen) - kein Produktfehler, nur Test-Robustheit.
  for (let i = 0; i < 3; i++) {
    try { await done(redeem('Feuerpause', 'sven')); break; }
    catch (e) { if (i === 2) throw e; }
  }
  await waitFor(() => (mock.st.chatMessages || []).length > before, 4000, 'Ankündigung im Chat nach ausgelöstem Effekt');
  const lastEffect = mock.st.chatMessages[mock.st.chatMessages.length - 1];
  yes(lastEffect.includes('sven') && lastEffect.includes('Feuerpause'), `Ankündigung sollte Zuschauer und Aktion nennen: ${lastEffect}`);
  // eigener Ansage-Text mit Platzhaltern; unbekannte Ansage und zu lange Texte werden abgelehnt, leer = eingebaut
  eq((await api('chat/config', { texts: { quatsch: 'x' } })).status, 400, 'unbekannte Ansage');
  eq((await api('chat/config', { texts: { effect: 'x'.repeat(301) } })).status, 400, 'zu langer Text');
  yes((await api('chat/config', { texts: { effect: '>> {user} schickt {effect} <<\n' } })).json.chat.texts.effect === '>> {user} schickt {effect} <<', 'Text gespeichert, Zeilenumbruch entfernt');
  const beforeOwn = mock.st.chatMessages.length;
  for (let i = 0; i < 3; i++) {
    try { await done(redeem('Feuerpause', 'sven')); break; }
    catch (e) { if (i === 2) throw e; }
  }
  await waitFor(() => mock.st.chatMessages.length > beforeOwn, 4000, 'Ankündigung mit eigenem Text');
  eq(mock.st.chatMessages[mock.st.chatMessages.length - 1], '>> sven schickt Feuerpause <<');
  await api('chat/config', { texts: { effect: '' } });

  const beforeStats = mock.st.chatMessages.length;
  mock.chat({ text: CHAT_STATS_TRIGGER, user: 'sven' });
  await waitFor(() => mock.st.chatMessages.length > beforeStats, 4000, 'Antwort auf !chaosstats');
  const reply = mock.st.chatMessages[mock.st.chatMessages.length - 1];
  yes(reply.includes('@sven') && /\d+ Aktionen/.test(reply), `Statistik-Antwort unerwartet: ${reply}`);

  // Ein Zuschauer ohne jede bisherige (erfolgreiche) Einlösung bekommt die Leer-Antwort.
  const beforeNone = mock.st.chatMessages.length;
  mock.chat({ text: CHAT_STATS_TRIGGER, user: 'niemalsgesehen', userId: 'u_niemalsgesehen_schritt11' });
  await waitFor(() => mock.st.chatMessages.length > beforeNone, 4000, 'Antwort auf !chaosstats (unbekannter Zuschauer)');
  yes(mock.st.chatMessages[mock.st.chatMessages.length - 1].includes('Noch keine Aktion'), 'unbekannter Zuschauer hätte die Leer-Antwort bekommen sollen');

  await api('chat/config', { enabled: false }); // zurücksetzen für nachfolgende Tests
});
await t('Automatische Chatbefehle (!wie, !effekte, !effekt) und Moderatorbefehle (!cc): Antworten, Rechte, kein Not-Aus per Chat', async () => {
  await api('chat/config', { enabled: true, announceEffect: false, announceSeasonEndingSoon: false, announceSeasonWinner: false, cooldownSec: 0 });
  const said = async (text, opts = {}) => {
    const n = (mock.st.chatMessages || []).length;
    mock.chat({ text, user: opts.user || 'fragefan', mod: !!opts.mod });
    await waitFor(() => mock.st.chatMessages.length > n, 4000, `Antwort auf ${text}`);
    return mock.st.chatMessages.at(-1);
  };
  yes(/Kanalpunkte einlösen/.test(await said('!wie')), 'Erklärung');
  // mit öffentlicher Zuschauer-Seite hängt die Übersicht den Link an (jeder Befehl hat eine eigene Abklingzeit, darum nur einmal)
  await api('viewer-page/settings', { url: 'https://example.github.io/effekte.html' });
  const ov = await said('!effekte');
  await api('viewer-page/settings', { url: '' });
  yes(/Hilfe ab|Chaos ab/.test(ov) && ov.length <= 500, ov);
  yes(ov.endsWith('Alle: https://example.github.io/effekte.html'), `Link zur Zuschauer-Seite fehlt: ${ov}`);
  const s0 = await st();
  const one = s0.actions.find((a) => a.enabled && a.cost > 0);
  yes((await said(`!effekt ${one.title.slice(0, 6)}`)).includes(one.title), 'Effekt per Teilname gefunden');
  // Legenden: ohne Spielrunde (CS2) freundlicher Hinweis oder die eigene Geschichte, nie über 500 Zeichen
  const lg = await said('!legende @fragefan');
  yes(/Legenden beginnen|fragefan: (noch keine Geschichte|.*Hilfe)/i.test(lg) && lg.length <= 500, `!legende: ${lg}`);
  // Moderator pausiert, Zuschauer darf nicht
  const n0 = mock.st.chatMessages.length;
  mock.chat({ text: '!cc pause', user: 'zuschauer' });
  await sleep(400);
  yes(!(await st()).state.paused && mock.st.chatMessages.length === n0, 'Zuschauer kann nicht pausieren');
  yes(/Pausiert von/.test(await said('!cc pause', { user: 'modfan', mod: true })) && (await st()).state.paused, 'Moderator pausiert');
  yes((await st()).state.modLog[0].user === 'modfan', 'im Cockpit-Protokoll');
  yes(/Läuft wieder/.test(await said('!cc weiter', { user: 'modfan', mod: true })) && !(await st()).state.paused, 'Moderator setzt fort');
  yes(/nicht freigeschaltet/.test(await said('!cc erstatten jemand', { user: 'modfan', mod: true })), 'Erstatten nur auf Stufe erweitert');
  yes(/Läuft: .* · Warteschlange: \d+/.test(await said('!cc status', { user: 'modfan', mod: true })), 'Lagebild für Moderatoren');
  yes(/Befehle:/.test(await said('!cc notaus', { user: 'modfan', mod: true })) && !(await st()).state.paused, 'kein Not-Aus per Chat');
  await api('chat/config', { enabled: false });
  // Ohne Chat-Ansagen antworten die Befehle trotzdem (das Info-Banner wirbt mit ihnen)
  await sleep(300);
  yes(/Kanalpunkte einlösen/.test(await said('!wie')), '!wie antwortet auch ohne Chat-Ansagen');
  yes(/Pausiert von/.test(await said('!cc pause', { user: 'modfan', mod: true })), 'Moderator bekommt Bestätigung auch ohne Chat-Ansagen');
  await said('!cc weiter', { user: 'modfan', mod: true });
});
await t('Chat: Season-Ankündigungen ("bald zu Ende" / neuer Sieger) laufen automatisch mit', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const dir = path.join(tmp, 'chat-season');
  fs.cpSync(A.data, path.join(dir, 'data'), { recursive: true });
  const home = path.join(dir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const cfgFile3 = path.join(dir, 'data', 'config.json');
  const cfg3 = JSON.parse(fs.readFileSync(cfgFile3, 'utf8'));
  const port3 = 20000 + Math.floor(Math.random() * 20000);
  cfg3.server.port = port3;
  cfg3.chat = { ...cfg3.chat, enabled: true, announceSeasonEndingSoon: true, announceSeasonWinner: true, announceEffect: false };
  fs.writeFileSync(cfgFile3, JSON.stringify(cfg3, null, 2));

  // Die laufende Season künstlich kurz vor ihr Ende rücken: season.lengthDays erlaubt produktiv
  // keinen Wert unter einem Tag (config.js: applySeasonConfig) - ein direktes Zurückdatieren in
  // der (kopierten, isolierten) DB-Datei ist der einzige Weg, ihr Ende in Sekunden statt Tagen zu
  // erreichen, ohne dafür eigens einen produktiven Code-Pfad nur für Tests einzubauen.
  const sdb = new DatabaseSync(path.join(dir, 'data', 'ucc.db'));
  const lengthMs = cfg3.season.lengthDays * 86400000;
  sdb.prepare('UPDATE seasons SET started_at = ? WHERE ended_at IS NULL').run(Date.now() - (lengthMs - 1500));
  // Garantiert einen Sieger, unabhängig davon, ob die laufende Season in A zu diesem Zeitpunkt
  // schon eigene Teilnehmer hat (sonst bliebe die "neuer Sieger"-Ankündigung aus, siehe engine.js:
  // finishSeason() - bewusst keine Nachricht ohne echten Sieger).
  const seasonRow = sdb.prepare('SELECT id FROM seasons WHERE ended_at IS NULL').get();
  sdb.prepare('INSERT OR REPLACE INTO season_viewers (season_id, user_id, name, total, chaos, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
    .run(seasonRow.id, 'u_chattest_winner', 'chattestwinner', 1, 42, Date.now());
  sdb.close();

  const env = { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: path.join(dir, 'data'), UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock', UCC_TIME_SCALE: '0.02', UCC_POLL_SCALE: '0.02', UCC_SEASON_ENDING_SOON_MS: '10000' };
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')], { env, cwd: ROOT });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  try {
    await waitFor(() => /läuft\./.test(out), 10000, 'Server-Startmeldung (Season-Chat-Test)');
    await waitFor(() => (mock.st.chatMessages || []).some((m) => /endet bald/.test(m)), 8000, '"Season endet bald"-Ankündigung');
    await waitFor(() => (mock.st.chatMessages || []).some((m) => /Season beendet! Sieger/.test(m)), 8000, '"neuer Season-Sieger"-Ankündigung');
  } finally {
    p.kill();
  }
});
await t('Auto-Lebendig: löst nach Ruhezeit selbst eine Aktion aus der Whitelist aus, nie aus dem vollen Pool; echte Einlösung setzt den Timer zurück', async () => {
  // Validierung: kaputte Eingaben werden abgelehnt, bevor überhaupt etwas gespeichert wird.
  yes(!(await api('autoidle', { enabled: false, idleSec: 10, whitelist: [] })).json.ok, 'zu kurze Ruhezeit hätte abgelehnt werden müssen');
  yes(!(await api('autoidle', { enabled: false, idleSec: 300, whitelist: ['gibt_es_nicht'] })).json.ok, 'unbekannte Whitelist-Aktion hätte abgelehnt werden müssen');
  const tooMany = Array.from({ length: 21 }, (_, i) => `id${i}`);
  yes(!(await api('autoidle', { enabled: false, idleSec: 300, whitelist: tooMany })).json.ok, 'zu lange Whitelist hätte abgelehnt werden müssen');

  // Aktivieren mit kurzer Ruhezeit (30s - durch UCC_TIME_SCALE im Test auf einen Bruchteil einer
  // Sekunde verkürzt, siehe engine.js: real()) und genau einer Whitelist-Aktion.
  // Eigener Ausgangszustand: frischer Spielstand, und in finally ist die Automatik auf jeden Fall wieder aus -
  // sonst drückt sie nach einem Fehlschlag in alle folgenden Tests hinein (Befund A7, 23.12.).
  await gsiPost('live');
  try {
  const r = await api('autoidle', { enabled: true, idleSec: 30, whitelist: ['jump_spam'] });
  yes(r.json.ok, `Auto-Lebendig speichern fehlgeschlagen: ${JSON.stringify(r.json)}`);
  eq((await st()).autoIdle.enabled, true, 'Auto-Lebendig sollte als aktiviert im Status stehen');

  // Eine echte Einlösung setzt den Ruhe-Timer zurück - kurz danach darf noch NICHTS automatisch
  // passieren, auch nicht kurz vor Ablauf der (skalierten) Ruhezeit. Bewusst NICHT auf den Abschluss
  // der Einlösung warten (done()) - der Ruhe-Timer wird schon beim Einreihen zurückgesetzt, nicht
  // erst wenn die Aktion fertig gelaufen ist, und "Kein Zoom" läuft selbst schon einen Teil der
  // (skalierten) Ruhezeit lang.
  redeem('Kein Zoom', 'idletester'); // andere Kategorie (medium) als die Whitelist-Aktion (small) - kein Cooldown-Zusammenhang
  await sleep(80); // kurz warten, bis die Einlösung wirklich verarbeitet wurde
  let n = events.length;
  await sleep(250); // deutlich unter 30s * TIME_SCALE (600ms)
  yes(!events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore'), 'Auto-Lebendig hätte so kurz nach einer echten Einlösung noch nicht auslösen dürfen');

  // Jetzt lange genug ohne weitere Aktivität warten - ChaosCore muss jetzt selbst "Sprung-Spam" auslösen.
  await waitFor(() => events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore' && e.fx.title === 'Sprung-Spam'), 6000, 'Auto-Lebendig hat nach Ablauf der Ruhezeit nicht selbst ausgelöst');
  // Klar als ChaosCore gekennzeichnet, keine echte Zuschauer-Einlösung dahinter (kein DB-Eintrag).
  yes(!(await st()).recent.some((x) => x.user_name === 'ChaosCore'), 'Auto-Lebendig-Effekt hätte keinen Einlösungs-Eintrag erzeugen dürfen');

  // Praxistest 15.11.: läuft das Spiel nicht (GSI nicht live), löst Auto-Lebendig nie aus.
  await waitFor(async () => { const x = (await st()).state; return !x.current && x.queue.length === 0; }, 8000, 'Ruhe vor dem Nicht-live-Teil');
  await gsiPost('freezetime');
  n = events.length;
  await sleep(1500); // mehr als zwei skalierte Ruhezeiten
  yes(!events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore'), 'Auto-Lebendig hat ausgelöst, obwohl das Spiel nicht live war');
  await gsiPost('live');

  // Ausgeschaltet: trotz abgelaufener Ruhezeit passiert nichts automatisch.
  yes((await api('autoidle', { enabled: false, idleSec: 30, whitelist: ['jump_spam'] })).json.ok);
  n = events.length;
  await sleep(900);
  yes(!events.slice(n).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'ChaosCore'), 'bei ausgeschalteter Funktion hätte nichts automatisch auslösen dürfen');

  } finally {
    // Aufräumen: Standardwerte wiederherstellen, damit spätere Tests (Profil-Wechsel u. a.) unbeeinflusst bleiben.
    const restore = await api('autoidle', { enabled: false, idleSec: 300, whitelist: [] });
    yes(restore.json.ok, `Zurücksetzen von Auto-Lebendig fehlgeschlagen: ${JSON.stringify(restore.json)}`);
  }
});
await t('Import mit kritischer oder gesperrter Taste wird vollständig abgelehnt; Freigabe gilt nur lokal', async () => {
  const snapshot = async () => { const e = (await api('profile/export', {})).json; delete e.exportedAt; return JSON.stringify(e); };
  const before = await snapshot();
  const base = (await api('profile/export', {})).json;
  const tryImport = async (mutate) => { const d = structuredClone(base); mutate(d); return (await api('profile/import', d)).json; };
  const firstEnabled = (d) => d.actions.actions.find((a) => a.enabled && a.effect?.steps);
  let r = await tryImport((d) => { d.keys.jump = 'Enter'; });
  yes(!r.ok && /kritische Tasten dürfen nicht importiert werden/.test(r.error || ''), `kritische Taste in keys nicht abgelehnt: ${JSON.stringify(r)}`);
  r = await tryImport((d) => { d.keys.jump = 'LWin'; });
  yes(!r.ok && /gesperrt oder unbekannt/.test(r.error || ''), `gesperrte Taste in keys nicht abgelehnt: ${JSON.stringify(r)}`);
  r = await tryImport((d) => { d.keys.jump = { toString: 1 }; });
  yes(!r.ok, 'Nicht-Text als Taste nicht abgelehnt');
  r = await tryImport((d) => { firstEnabled(d).effect.steps = ['press Enter']; });
  yes(!r.ok && /kritische Taste/.test(r.error || ''), `rohe kritische Taste in Aktion nicht abgelehnt: ${JSON.stringify(r)}`);
  r = await tryImport((d) => { firstEnabled(d).effect.steps = ['press LWin', 'press r']; });
  yes(!r.ok && /gesperrt oder unbekannt/.test(r.error || ''), `Windows-Taste in Aktion nicht abgelehnt: ${JSON.stringify(r)}`);
  eq(await snapshot(), before, 'abgelehnte Importe haben Konfiguration oder Aktionen verändert');

  // Lokale Freigabe: nur bekannte Gruppen, wird gespeichert und im Status gemeldet.
  eq((await st()).input.criticalKeys.length, 0, 'Ausgangslage: nichts freigegeben');
  yes(!(await api('input/critical', { keys: ['LWin'] })).json.ok, 'Windows-Taste ließ sich freigeben');
  yes(!(await api('input/critical', { keys: 'Enter' })).json.ok, 'Nicht-Liste wurde angenommen');
  yes((await api('input/critical', { keys: ['Enter', 'Enter'] })).json.ok, 'Freigabe von Enter fehlgeschlagen');
  eq(JSON.stringify((await st()).input.criticalKeys), '["Enter"]');
  // Auch mit lokaler Freigabe: ein Import darf die Taste weder roh benutzen noch mitbringen ...
  r = await tryImport((d) => { firstEnabled(d).effect.steps = ['press Enter']; });
  yes(!r.ok, 'rohe kritische Taste im Import trotz lokaler Freigabe angenommen');
  r = await tryImport((d) => { d.keys.jump = 'Enter'; });
  yes(!r.ok, 'kritische Taste in importierten keys trotz lokaler Freigabe angenommen');
  // ... und er kann die Freigabe-Liste selbst nicht setzen.
  r = await tryImport((d) => { d.input = { criticalKeys: ['Alt', 'Escape'], criticalDeclined: [] }; });
  yes(r.ok, `Import mit zusätzlichem input-Feld sollte durchgehen (Feld wird ignoriert): ${JSON.stringify(r)}`);
  eq(JSON.stringify((await st()).input.criticalKeys), '["Enter"]', 'Import hat die Freigabe-Liste verändert');
  yes(!(await api('input/critical', { keys: [], declined: ['LWin'] })).json.ok, 'unbekannte Gruppe in "declined" wurde angenommen');
  eq((await st()).input.pending.length, 0, 'ohne kritische Taste in der Belegung darf keine Nachfrage ausstehen');
  yes((await api('input/critical', { keys: [] })).json.ok, 'Zurücknehmen fehlgeschlagen');
  eq((await st()).input.criticalKeys.length, 0);
});
await t('Import prüft auch deaktivierte Aktionen, requires und effect.dynamic - bei jedem Fehler bleibt alles unverändert', async () => {
  const snapshot = async () => { const e = (await api('profile/export', {})).json; delete e.exportedAt; return JSON.stringify(e); };
  const before = await snapshot();
  const base = (await api('profile/export', {})).json;
  const tryImport = async (mutate) => { const d = structuredClone(base); mutate(d); return (await api('profile/import', d)).json; };
  const off = (d) => { const a = d.actions.actions.find((x) => x.effect?.steps); a.enabled = false; return a; };
  const bad = [
    ['deaktivierte Aktion mit Windows-Taste', (d) => { off(d).effect.steps = ['press LWin']; }, /gesperrt oder unbekannt/],
    ['deaktivierte Aktion mit unbekanntem Befehl', (d) => { off(d).effect.steps = ['run calc']; }, /Unbekannter Effekt-Befehl/],
    ['unbekanntes effect.dynamic', (d) => { off(d).effect = { dynamic: 'shell' }; }, /unbekannte Sonderaktion/],
    ['unbekanntes requires', (d) => { off(d).requires = ['admin']; }, /unbekannte Bedingung/],
    ['unbekanntes Feld', (d) => { off(d).onload = 'x'; }, /unbekannte Feld "onload"/],
    ['doppelte id', (d) => { d.actions.actions.push(structuredClone(d.actions.actions[0])); }, /mehrfach/],
    ['Fluchrad auf unbekannte Aktion', (d) => { d.actions.curse = { pool: ['ghost'] }; }, /unbekannte Aktion "ghost"/],
    ['kaputte Stufe', (d) => { Object.values(d.actions.categories)[0].color = 'javascript:alert(1)'; }, /color/],
    ['Aktionen-Teil ohne Liste', (d) => { d.actions = { categories: d.actions.categories }; }, /Aktionen-Liste fehlt/],
    ['Aktionen-Teil ist Text', (d) => { d.actions = 'x'; }, /kein Objekt/],
  ];
  for (const [what, mutate, re] of bad) {
    const r = await tryImport(mutate);
    yes(!r.ok && re.test(r.error || ''), `${what}: nicht (richtig) abgelehnt -> ${JSON.stringify(r)}`);
  }
  eq(await snapshot(), before, 'ein abgelehnter Import hat Konfiguration oder Aktionen verändert');
  eq((await st()).actions.filter((a) => a.invalid).length, 0, 'nach abgelehnten Importen darf keine Aktion als ungültig gelten');
});
await t('ungültige lokale Aktion wird deaktiviert und mit Grund gemeldet, der Rest läuft weiter', async () => {
  const orig = fs.readFileSync(actFile, 'utf8');
  const j = JSON.parse(orig);
  const victim = j.actions.find((a) => a.id === 'jump_spam');
  victim.enabled = true; victim.effect = { steps: ['press LWin', 'press r'] };
  const sleeper = j.actions.find((a) => a.id === 'movement_lock');
  sleeper.enabled = false; sleeper.effect = { dynamic: 'shell' };
  fs.writeFileSync(actFile, JSON.stringify(j));
  try {
    await api('action/update', { id: 'ceasefire', cost: 150 }); // irgendeine Änderung -> Server lädt die Datei neu
    const s = await st();
    const v = s.actions.find((a) => a.id === 'jump_spam');
    yes(v.invalid && /gesperrt oder unbekannt/.test(v.invalid) && v.enabled === false, `ungültige Aktion nicht deaktiviert/begründet: ${JSON.stringify(v)}`);
    const sl = s.actions.find((a) => a.id === 'movement_lock');
    yes(sl.invalid && /unbekannte Sonderaktion/.test(sl.invalid), 'auch eine ausgeschaltete ungültige Aktion muss ihren Grund zeigen');
    yes(s.actions.filter((a) => !a.invalid && a.enabled).length > 5, 'die übrigen Aktionen müssen nutzbar bleiben');
    const on = (await api('action', { id: 'jump_spam', enabled: true })).json;
    yes(!on.ok && /ungültig und bleibt aus/.test(on.error || ''), `ungültige Aktion ließ sich einschalten: ${JSON.stringify(on)}`);
    // Selbst ein direkter Testlauf sendet die gesperrte Taste nicht an die Bridge.
    // Abwarten, bis der Testlauf wirklich abgewiesen UND die Warteschlange wieder leer ist - sonst
    // läuft er (mit seinem Vorlauf) in den nächsten Test hinein und stört dessen Ablauf.
    await api('test', { id: 'jump_spam', dry: false });
    await waitFor(() => /Effekt "jump_spam" fehlgeschlagen: Die Taste "LWin"/.test(srvOut), 15000, 'ungültiger Testlauf wird abgewiesen');
    await waitFor(async () => { const x = (await st()).state; return !x.current && x.queue.length === 0; }, 8000, 'Warteschlange wieder leer');
    yes(!/Sende: [^\n]*LWin/.test(srvOut), 'die gesperrte Taste wurde an die Bridge gesendet');
    // Die Datei selbst wurde nicht umgeschrieben (nur im Speicher deaktiviert).
    eq(JSON.parse(fs.readFileSync(actFile, 'utf8')).actions.find((a) => a.id === 'jump_spam').enabled, true, 'Datei wurde verändert');
  } finally {
    fs.writeFileSync(actFile, orig);
    await api('action/update', { id: 'ceasefire', cost: 150 });
  }
  eq((await st()).actions.filter((a) => a.invalid).length, 0, 'nach dem Zurücksetzen darf nichts mehr ungültig sein');
});
await t('Vorschau zeigt, was ein Import tun würde, und ändert nichts', async () => {
  const files = () => [cfgFile, actFile].map((f) => fs.readFileSync(f, 'utf8')).join('\n---\n');
  const before = files();
  const base = (await api('profile/export', {})).json;
  // Unverändertes eigenes Preset: nichts hinzugefügt/geändert/entfernt, aber die nie importierbaren
  // Felder werden ausdrücklich genannt.
  let p = (await api('profile/preview', { preset: base })).json;
  yes(p.ok, `Vorschau fehlgeschlagen: ${JSON.stringify(p).slice(0, 300)}`);
  eq(p.report.actions.added.length + p.report.actions.changed.length + p.report.actions.removed.length, 0, 'eigenes Preset sollte keine Unterschiede zeigen');
  eq(p.report.actions.unchanged, base.actions.actions.length);
  for (const f of ['game.requireFocus', 'game.windowExe', 'game.requireGameState', 'bridge.panicHotkey', 'engine.roundMaxSec', 'engine.holdTimeoutSec', 'engine.autoRefund']) {
    yes(p.report.notImported.includes(f), `"${f}" fehlt in der Liste "nicht übernommen": ${p.report.notImported}`);
  }
  eq(p.report.targetGame.id, 'cs2'); eq(p.report.targetGame.switches, false);
  // Verändertes Preset: hinzugefügt / geändert / entfernt, Tasten, Haltezeit, Medien, Overlay, Zustimmungs-Gruppen.
  const d = structuredClone(base);
  const removed = d.actions.actions.find((a) => a.id === 'scoreboard_block'); d.actions.actions = d.actions.actions.filter((a) => a !== removed);
  d.actions.curse.pool = d.actions.curse.pool.filter((id) => id !== 'scoreboard_block');
  d.actions.actions.find((a) => a.id === 'ceasefire').cost = 4321;
  d.actions.actions.push({ id: 'b4_neu', title: 'B4 Neu', cost: 10, category: 'small', enabled: true, requires: ['live'], effect: { steps: ['hold @duck 2500', 'press @jump 60'] } });
  d.keys.jump = 'j';
  d.overlay.accent = '#112233';
  d.overlay.customImage = { name: 'logo.png', mime: 'image/png', dataBase64: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2000, 7)]).toString('base64') };
  d.contract.distinctViewers = 77; d.engine.maxQueue = 9; d.game.sensitivity = 2.5;
  d.unbekannt = { x: 1 };
  p = (await api('profile/preview', { preset: d })).json;
  yes(p.ok, `Vorschau fehlgeschlagen: ${JSON.stringify(p).slice(0, 300)}`);
  const r = p.report;
  eq(r.actions.added.map((a) => a.id).join(), 'b4_neu');
  const added = r.actions.added[0];
  eq(added.keys.slice().sort().join(), ['LCtrl', 'j'].sort().join(), 'Tasten der neuen Aktion (inkl. der mitgebrachten Belegung) fehlen/falsch');
  eq(added.maxHoldMs, 2500, 'Haltezeit fehlt'); eq(added.seconds, 2.6, 'Dauer fehlt');
  yes(r.actions.changed.some((a) => a.id === 'ceasefire' && a.what.includes('cost')), 'geänderter Preis fehlt');
  eq(r.actions.removed.map((a) => a.id).join(), 'scoreboard_block');
  eq(JSON.stringify(r.keys.changed), JSON.stringify([{ name: 'jump', from: 'Space', to: 'j' }]));
  yes(r.overlay.changed.some((c) => c.field === 'accent' && c.to === '#112233'), 'Overlay-Änderung fehlt');
  eq(r.media.image?.action, 'added'); eq(r.media.image?.mime, 'image/png'); eq(r.media.image?.kb, 2);
  eq(r.optional.contract?.accepted, false); eq(r.optional.contract?.changes[0].to, 77);
  eq(r.optional.queue?.changes[0].to, 9); eq(r.optional.gameTuning?.changes[0].field, 'sensitivity');
  yes(r.notImported.includes('unbekannt'), 'unbekannter Abschnitt fehlt in "nicht übernommen"');
  // Fehlerhaftes Preset: die Vorschau sagt klar, dass es abgelehnt würde.
  d.actions.actions[0].effect = { dynamic: 'shell' };
  p = (await api('profile/preview', { preset: d })).json;
  yes(p.ok === false && /unbekannte Sonderaktion/.test(p.error || ''), `Vorschau meldet das fehlerhafte Preset nicht: ${JSON.stringify(p).slice(0, 200)}`);
  eq(files(), before, 'die Vorschau hat etwas verändert');
  yes(!fs.existsSync(path.join(A.data, 'uploads', 'overlay-image.png')), 'die Vorschau hat eine Mediendatei geschrieben');
});
await t('Dashboard importiert eine Datei nie ohne Vorschau', async () => {
  const html = dashboardSource();
  const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const onFile = js.slice(js.indexOf("$('profileImportFile').onchange"), js.indexOf("$('sync').onclick"));
  yes(/api\('profile\/preview'/.test(onFile), 'nach der Dateiauswahl wird keine Vorschau angefordert');
  yes(!/api\('profile\/import'/.test(onFile), 'nach der Dateiauswahl wird direkt importiert (ohne Vorschau/Bestätigung)');
  eq((js.match(/api\('profile\/import'/g) || []).length, 1, 'profile/import darf nur an einer Stelle aufgerufen werden');
  // Auch mitgelieferte Presets: erster Klick = Vorschau, Übernahme nur über den Bestätigen-Knopf.
  const oneClick = js.slice(js.indexOf('async function paintOneClick()'), js.indexOf('keine Presets verfügbar'));
  yes(oneClick.length > 100 && /api\('preset\/preview'/.test(oneClick), 'ein mitgeliefertes Preset fordert keine Vorschau an');
  yes(!/api\('preset\/apply'/.test(oneClick) && !/confirm\(/.test(oneClick), 'ein mitgeliefertes Preset wird ohne Vorschau übernommen');
  eq((js.match(/api\('preset\/apply'/g) || []).length, 1, 'preset/apply darf nur an einer Stelle aufgerufen werden');
  const confirm = js.slice(js.indexOf("$('importConfirm').onclick"), js.indexOf("$('profileImportFile').onchange"));
  yes(/api\('profile\/import', \{ preset: pendingImport\.data, accept \}\)/.test(confirm) && /api\('preset\/apply', \{ id: pendingImport\.presetId, accept \}\)/.test(confirm), 'Import/Preset-Übernahme laufen nicht über den Bestätigen-Knopf der Vorschau');
  yes(/importConfirm'\)\.style\.display = 'none'/.test(js), 'bei einem abgelehnten Preset muss der Übernehmen-Knopf verschwinden');
});
await t('Import übernimmt nur erlaubte Einstellungen; Contract/Warteschlange/Spielwerte nur nach Zustimmung', async () => {
  const diskCfg = () => JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const base = (await api('profile/export', {})).json;
  const c0 = diskCfg();
  const d = structuredClone(base);
  Object.assign(d.game, { requireFocus: false, windowExe: 'evil.exe', requireGameState: true, cs2CfgDir: 'C:/evil', restoreMouseBinds: false, sensitivity: 2.5 });
  Object.assign(d.engine, { roundMaxSec: 99999, holdTimeoutSec: 99999, autoRefund: false, maxQueue: 9, queueWaitSec: 30 });
  d.bridge = { panicHotkey: '^!x', ahkPath: 'C:/evil.exe' };
  d.overlay.brand = 'GEHACKT';
  d.contract.distinctViewers = 77;
  d.server = { port: 1, adminToken: 'x' }; d.twitch = { clientId: 'x' }; d.consent = { riskAcknowledgedAt: 'x' }; d.input = { criticalKeys: ['Alt'] };
  d.overlay.accent = '#445566';
  let r = (await api('profile/import', d)).json;
  yes(r.ok, `Import fehlgeschlagen: ${JSON.stringify(r)}`);
  let c = diskCfg();
  eq(c.overlay.accent, '#445566', 'erlaubte Overlay-Einstellung wurde nicht übernommen');
  for (const [what, a, b] of [
    ['game.requireFocus', c.game.requireFocus, c0.game.requireFocus], ['game.windowExe', c.game.windowExe, c0.game.windowExe],
    ['game.requireGameState', c.game.requireGameState, c0.game.requireGameState], ['game.cs2CfgDir', c.game.cs2CfgDir, c0.game.cs2CfgDir],
    ['game.restoreMouseBinds', c.game.restoreMouseBinds, c0.game.restoreMouseBinds], ['game.sensitivity', c.game.sensitivity, c0.game.sensitivity],
    ['engine', JSON.stringify(c.engine), JSON.stringify(c0.engine)], ['bridge', JSON.stringify(c.bridge), JSON.stringify(c0.bridge)],
    ['overlay.brand', c.overlay.brand, c0.overlay.brand], ['contract', JSON.stringify(c.contract), JSON.stringify(c0.contract)],
    ['server', JSON.stringify(c.server), JSON.stringify(c0.server)], ['twitch', JSON.stringify(c.twitch), JSON.stringify(c0.twitch)],
    ['consent', JSON.stringify(c.consent), JSON.stringify(c0.consent)], ['input', JSON.stringify(c.input), JSON.stringify(c0.input)],
  ]) eq(a, b, `${what} wurde durch den Import verändert`);
  // Mit ausdrücklicher Zustimmung nur für EINE Gruppe ändert sich genau diese.
  r = (await api('profile/import', { preset: d, accept: { contract: true } })).json;
  yes(r.ok, `Import mit Zustimmung fehlgeschlagen: ${JSON.stringify(r)}`);
  c = diskCfg();
  eq(c.contract.distinctViewers, 77, 'Contract-Ziel trotz Zustimmung nicht übernommen');
  eq(c.engine.maxQueue, c0.engine.maxQueue, 'Warteschlange ohne Zustimmung übernommen');
  eq(c.game.sensitivity, c0.game.sensitivity, 'Spielwerte ohne Zustimmung übernommen');
  r = (await api('profile/import', { preset: d, accept: { queue: true, gameTuning: true } })).json;
  c = diskCfg();
  eq(c.engine.maxQueue, 9); eq(c.engine.queueWaitSec, 30); eq(c.game.sensitivity, 2.5);
  eq(c.engine.roundMaxSec, c0.engine.roundMaxSec, 'Zeitlimit der Engine trotzdem übernommen'); eq(c.game.requireFocus, c0.game.requireFocus);
  // Zurück auf den Ausgangsstand (eigenes Preset mit allen Zustimmungen).
  r = (await api('profile/import', { preset: base, accept: { contract: true, queue: true, gameTuning: true } })).json;
  yes(r.ok, 'Zurücksetzen fehlgeschlagen');
  c = diskCfg();
  eq(JSON.stringify([c.contract, c.engine, c.game.sensitivity, c.overlay.accent]), JSON.stringify([c0.contract, c0.engine, c0.game.sensitivity, c0.overlay.accent]), 'Ausgangsstand nicht wiederhergestellt');
});
await t('fehlerhafter Import wird vollständig abgelehnt - keine Teilübernahme von Einstellungen, Medien oder Aktionen', async () => {
  const state = () => [cfgFile, actFile].map((f) => fs.readFileSync(f, 'utf8')).join('\n---\n') + '\n' + (fs.existsSync(path.join(A.data, 'uploads')) ? fs.readdirSync(path.join(A.data, 'uploads')).join() : '');
  const before = state();
  const base = (await api('profile/export', {})).json;
  const png = (extra = 100) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(extra, 7)]).toString('base64');
  // Jedes dieser Presets enthält ZUSÄTZLICH gültige Änderungen (Farbe, Bild, Taste, Preis) - nichts davon darf ankommen.
  const good = (d) => { d.overlay.accent = '#abcdef'; d.overlay.customImage = { name: 'ok.png', mime: 'image/png', dataBase64: png() }; d.keys.jump = 'k'; d.actions.actions.find((a) => a.id === 'ceasefire').cost = 999; };
  const bad = [
    ['kaputte Aktion ganz am Ende', (d) => { d.actions.actions.at(-1).effect = { steps: ['press LWin'] }; }, /gesperrt oder unbekannt/],
    ['Bild mit falschem Inhalt', (d) => { d.overlay.customImage = { name: 'x.png', mime: 'image/png', dataBase64: Buffer.from('MZ\x90\x00kein-bild').toString('base64') }; }, /passt nicht zum angegebenen Typ/],
    ['Bild mit unerlaubtem Typ', (d) => { d.overlay.customImage = { name: 'x.exe', mime: 'application/x-msdownload', dataBase64: png() }; }, /nicht erlaubt/],
    ['Bild mit SVG-Typ (Skript möglich)', (d) => { d.overlay.customImage = { name: 'x.svg', mime: 'image/svg+xml', dataBase64: png() }; }, /nicht erlaubt/],
    ['kaputtes Base64', (d) => { d.overlay.customImage = { name: 'x.png', mime: 'image/png', dataBase64: 'iVBOR$$$$w0KGgo=' }; }, /kein gültiges Base64/],
    ['zu großes Bild', (d) => { d.overlay.customImage = { name: 'x.png', mime: 'image/png', dataBase64: png(950 * 1024) }; }, /zu groß/],
    ['Sound als Liste', (d) => { d.overlay.customSound = ['x']; }, /unvollständig/],
    ['Farbe kein Hex-Code', (d) => { d.overlay.accent = 'red;background:url(x)'; }, /Hex-Code/],
    ['Layout mit unbekanntem Panel', (d) => { d.overlay.layout = { admin: { x: 1, y: 1 } }; }, /Unbekanntes Overlay-Panel/],
    ['Layout außerhalb des Bereichs', (d) => { d.overlay.layout = { chaos: { x: 5000, y: 1 } }; }, /zwischen 0 und 100/],
    ['topCount außerhalb', (d) => { d.overlay.topCount = 9999; }, /1 bis 15/],
    ['unbekanntes Spiel-Profil', (d) => { d.game.profile = '../../etc'; }, /unbekanntes Spiel-Profil/],
    ['Warteschlange unsinnig (auch ohne Zustimmung)', (d) => { d.engine.maxQueue = 99999; }, /maxQueue/],
    ['Contract-Ziel unsinnig (auch ohne Zustimmung)', (d) => { d.contract.distinctViewers = 'viele'; }, /Contract-Ziel/],
    ['Spielwert unsinnig (auch ohne Zustimmung)', (d) => { d.game.sensitivity = -5; }, /sensitivity/],
    ['Tastenname ungültig', (d) => { d.keys['a b;c'] = 'w'; }, /Tastenname/],
    ['Abschnitt overlay ist Text', (d) => { d.overlay = 'x'; }, /"overlay"/],
    ['Abschnitt keys ist Liste', (d) => { d.keys = ['w']; }, /"keys"/],
    ['falsche Schema-Version', (d) => { d.schema = 2; }, /keine gültige/],
  ];
  for (const [what, mutate, re] of bad) {
    const d = structuredClone(base); good(d); mutate(d);
    for (const body of [d, { preset: d, accept: { contract: true, queue: true, gameTuning: true } }]) {
      const r = (await api('profile/import', body)).json;
      yes(!r.ok && re.test(r.error || ''), `${what}: nicht (richtig) abgelehnt -> ${JSON.stringify(r).slice(0, 200)}`);
    }
    eq(state(), before, `${what}: der abgelehnte Import hat trotzdem etwas verändert`);
  }
  // Gegenprobe: dasselbe Preset OHNE den Fehler wird übernommen (die Prüfung lehnt nicht einfach alles ab).
  const ok = structuredClone(base); good(ok);
  yes((await api('profile/import', ok)).json.ok, 'gültiges Preset wurde abgelehnt');
  const c = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  eq(c.overlay.accent, '#abcdef'); eq(c.keys.jump, 'k'); eq(c.overlay.customImage?.name, 'ok.png');
  yes(fs.existsSync(path.join(A.data, 'uploads', 'overlay-image.png')), 'Bild wurde nicht geschrieben');
  // Aufräumen: Ausgangsstand wiederherstellen.
  await api('overlay/asset/remove', { kind: 'image' });
  yes((await api('profile/import', base)).json.ok, 'Zurücksetzen fehlgeschlagen');
  eq(JSON.parse(fs.readFileSync(cfgFile, 'utf8')).keys.jump, 'Space');
});
await t('Runner prüft den Fokus vor jeder Eingabe, lässt bei Verlust alles los und sendet nichts in fremde Fenster (statische Prüfung)', async () => {
  // AutoHotkey läuft nur unter Windows - hier wird der Quelltext geprüft, der echte Beweis ist ein
  // Test auf Windows.
  const src = fs.readFileSync(path.join(ROOT, 'ahk', 'runner.ahk'), 'utf8').replace(/\r/g, '');
  const code = src.split('\n').filter((l) => !/^\s*;/.test(l)).join('\n'); // ohne reine Kommentarzeilen
  const fns = {};
  for (const m of code.matchAll(/^(\w+)\([^\n]*\) \{\n([\s\S]*?)^\}$/gm)) fns[m[1]] = m[2];
  for (const need of ['Guard', 'FocusWatch', 'Down', 'Up', 'Tap', 'Rel', 'LClick', 'MouseUp', 'ReleaseAll', 'AbortFocus', 'Finish', 'MakeSwap']) yes(fns[need] !== undefined, `Funktion ${need} fehlt im Runner`);
  const pressing = /" down\}"|0x0002|0x0001/; // Taste runter, Maustaste runter, Mausbewegung
  // 1. Drückende/bewegende Eingaben gibt es nur in diesen Funktionen ...
  const main = code.slice(code.indexOf('for line in StrSplit('));
  yes(!pressing.test(main), 'die Hauptschleife sendet selbst eine drückende Eingabe (muss über Down/Tap/Rel/LClick laufen)');
  for (const [name, body] of Object.entries(fns)) {
    if (!pressing.test(body)) continue;
    yes(['Down', 'Rel', 'LClick', 'MakeSwap', 'Finish'].includes(name), `Funktion ${name} sendet eine drückende Eingabe, steht aber nicht auf der geprüften Liste`);
  }
  // 2. ... und dort steht direkt davor Guard() (Effekt-Eingaben) bzw. eine InGame()-Prüfung (Wiederherstellung).
  for (const name of ['Down', 'Rel', 'LClick', 'MakeSwap']) {
    const lines = fns[name].split('\n').map((l) => l.trim());
    const i = lines.findIndex((l) => pressing.test(l));
    yes(lines.slice(0, i).some((l) => l === 'Guard()'), `${name}: kein Guard() vor der Eingabe`);
  }
  // Nach "Taste runter" wird sofort noch einmal geprüft (Zeitfenster zwischen Prüfung und Eingabe).
  for (const name of ['Down', 'LClick', 'MakeSwap']) {
    const lines = fns[name].split('\n').map((l) => l.trim());
    const i = lines.findIndex((l) => pressing.test(l));
    eq(lines[i + 1], 'Guard()', `${name}: keine erneute Prüfung direkt nach "runter"`);
    yes(lines.slice(0, i).some((l) => /held\[\w+\] := true|mouseDown := true/.test(l)), `${name}: die Taste wird nicht VOR dem Senden als gehalten vermerkt (sonst ließe ein Abbruch sie nicht los)`);
  }
  {
    // Reguläres Ende: Wiederherstellungs-Tasten nur mit Fokusprüfung direkt davor.
    const lines = fns.Finish.split('\n').map((l) => l.trim());
    lines.forEach((l, i) => { if (pressing.test(l)) yes(lines.slice(Math.max(0, i - 4), i).some((x) => /InGame\(\)/.test(x)), 'Finish: Wiederherstellungs-Taste ohne Fokusprüfung direkt davor'); });
  }
  // 3. Guard bricht ab, statt nur "false" zu melden; Loslassen wird nie blockiert.
  yes(/if !InGame\(\)\n\s+AbortFocus\(\)/.test(fns.Guard), 'Guard() ruft bei Fokusverlust nicht AbortFocus() auf');
  yes(!/Guard\(\)/.test(fns.Up) && !/Guard\(\)/.test(fns.MouseUp) && !/Guard\(\)/.test(fns.ReleaseAll), 'Loslassen darf nicht an der Fokusprüfung hängen');
  // 4. Nach Fokusverlust: AUSSCHLIESSLICH loslassen. AbortFocus und
  //    alles, was es aufruft, enthält keine drückende Eingabe, kein Warten auf die Rückkehr und
  //    endet immer mit ExitApp 5 oder 6.
  const ab = fns.AbortFocus;
  for (const name of ['AbortFocus', 'ReleaseAll', 'Unblock', 'Up', 'MouseUp']) yes(!pressing.test(fns[name]), `${name} (läuft nach Fokusverlust) enthält eine drückende Eingabe`);
  const called = [...ab.matchAll(/\b([A-Z]\w+)\(/g)].map((m) => m[1]).filter((n) => fns[n] !== undefined);
  eq([...new Set(called)].sort().join(), 'ReleaseAll', 'AbortFocus ruft etwas anderes als ReleaseAll auf');
  yes(!/Sleep|while|loop|Send|DllCall|Tap\(|Down\(/.test(ab), 'AbortFocus wartet oder sendet selbst etwas');
  yes(/ReleaseAll\(\)\n\s+ExitApp cleanups\.Length \? 6 : 5\s*$/.test(ab), 'AbortFocus endet nicht direkt nach dem Loslassen mit ExitApp 5/6');
  yes(/Unblock\(\)/.test(fns.ReleaseAll) && /Up\(k\)/.test(fns.ReleaseAll) && /MouseUp\(\)/.test(fns.ReleaseAll), 'ReleaseAll gibt nicht Tasten, Maustaste und Sperren frei');
  yes(!/" down\}"/.test(fns.Up) && /" up\}"/.test(fns.Up) && /0x0004/.test(fns.MouseUp), 'Up/MouseUp senden nicht ausschließlich Loslassen');
  yes(!/waitFocus|RESTORE_WAIT/.test(code), 'der Runner wartet noch auf die Rückkehr des Spiels');
  // 5. Der Zeitgeber läuft, sobald Fokus verlangt ist, und die Sperren gelten nur im Spielfenster.
  yes(/if needFocus \{\n\s+HotIfWinActive "ahk_exe " exe\n\s+SetTimer FocusWatch, \d+\n\}/.test(code), 'FocusWatch/HotIfWinActive werden bei needFocus nicht eingerichtet');
  // 6. Die Bridge: ohne Fokusprüfung läuft NUR der reine Loslassen-Lauf ("up ..."); nichts wird
  //    für einen späteren Lauf vorgemerkt; bei ungeklärtem Zustand startet kein neuer Effekt.
  const bridge = fs.readFileSync(path.join(ROOT, 'src', 'bridge.js'), 'utf8');
  // Wiederherstellung wird nachgeholt. Ohne
  // Fokusprüfung starten deshalb genau zwei Läufe: der reine Loslassen-Lauf und der Wartelauf, der mit
  // "waitfocus" beginnt - der Runner sendet dann erst, wenn das Spiel vorn ist, und ab da mit Fokusprüfung.
  const noFocusCalls = [...bridge.matchAll(/runAhk\(([^,()]+?),[^()]*,\s*true\)/g)].map((m) => m[1].trim());
  eq(noFocusCalls.join(), "['waitfocus',ups", 'ohne Fokusprüfung dürfen nur der Loslassen- und der Wartelauf starten');
  yes(/runAhk\(\['waitfocus', \.\.\.lines\], PENDING_MAX_MS, true\)/.test(bridge), 'der Wartelauf beginnt nicht mit "waitfocus"');
  const wf = main.slice(main.indexOf('case "waitfocus":'));
  yes(/case "waitfocus":\n\s+while !InGame\(\) \{[\s\S]*?\}\n\s+Sleep \d+\n\s+needFocus := true\n\s+HotIfWinActive "ahk_exe " exe\n\s+SetTimer FocusWatch, 15/.test(wf), '"waitfocus" schaltet die Fokusprüfung nicht ein, nachdem das Spiel vorn ist');
  yes(!pressing.test(wf.slice(0, wf.indexOf('default:'))), '"waitfocus" sendet selbst eine Eingabe');
  yes(/const ups = c\.filter\(\(l\) => l\.startsWith\('up '\)\)/.test(bridge), 'der Loslassen-Lauf enthält nicht ausschließlich "up"-Zeilen');
  yes(/if \(inputUnclear\) \{\n\s+const reason/.test(bridge), 'run() lehnt bei ungeklärtem Eingabezustand nicht ab');
  // Der Runner-Befehl "up" sendet wirklich nur Loslassen.
  yes(/case "up":\n\s+Up\(p\[2\]\)/.test(main), 'Runner-Befehl "up" ruft nicht Up() auf');
});
await t('Fokusverlust mitten im Effekt - abgebrochen, protokolliert, nicht erstattet, Warteschlange bleibt konsistent', async () => {
  const marker = path.join(A.data, 'run', 'mock-focus-lost');
  const idle = async () => { const s = await st(); return s.state.queue.length === 0 && !s.state.current; };
  const count = (re) => (srvOut.match(re) || []).length;
  fs.mkdirSync(path.dirname(marker), { recursive: true });
  await gsiPost('live');
  await waitFor(idle, 8000, 'Ruhe vor dem Test');
  // 1. Effekt MIT Wiederherstellungs-Taste (Feuerpause) verliert den Fokus -> Runner-Code 6.
  const lostBefore = count(/Effekt abgebrochen: Das Spielfenster/g);
  fs.writeFileSync(marker, '6');
  const id1 = await redeemFree('Feuerpause', 'b5-a');
  await done(id1); // FULFILLED = beendet, NICHT erstattet (keine automatische Erstattung)
  await waitFor(() => count(/Effekt abgebrochen: Das Spielfenster/g) === lostBefore + 1, 4000, 'Abbruchgrund im Protokoll');
  yes(/hat während des Effekts den Fokus verloren\. Alle gehaltenen Tasten wurden losgelassen, es wurde keine weitere Taste gedrückt\. Der Spielzustand wird zurückgesetzt, sobald cs2\.exe wieder im Vordergrund ist \(press NumpadMult\)/.test(srvOut), 'Protokollzeile nennt Ursache und den nicht zurückgesetzten Spielzustand nicht');
  yes(!fs.existsSync(marker), 'der simulierte Fokusverlust wurde nicht verbraucht');
  await waitFor(idle, 8000, 'Warteschlange nach dem Abbruch leer');
  yes(!(await st()).state.paused, 'ein Fokusverlust darf das Programm nicht pausieren');
  // 2. In der Simulation wird nichts nachgeholt (das Nachholen gibt es nur mit echtem AutoHotkey, live
  //    in CS2 geprüft): der nächste Effekt sendet exakt seine normale Schrittfolge.
  const sendBefore = count(/Sende: /g);
  const id2 = await redeemFree('Feuerpause', 'b5-b');
  await done(id2);
  const sends = srvOut.split('\n').filter((l) => /Sende: /.test(l)).slice(sendBefore);
  yes(sends.length >= 1 && sends.every((l) => / Sende: oncleanup press NumpadMult ; press NumpadDiv ; release LButton ; block LButton ; wait 3000 ; unblock$/.test(l)), `nach dem Fokusverlust wurde etwas anderes gesendet als die normale Aktion: ${sends.join(' | ')}`);
  eq(count(/Hole ausstehende|nachgeholt/g), 0, 'es wurde eine Wiederherstellung nachgeholt');
  await waitFor(idle, 8000, 'Ruhe');
  // 3. Effekt OHNE Wiederherstellungs-Taste (Sprung-Spam) verliert den Fokus -> Runner-Code 5,
  //    kein Hinweis auf einen offenen Spielzustand.
  const warnBefore = count(/Der Spielzustand wird zurückgesetzt/g);
  fs.writeFileSync(marker, '5');
  const id3 = await redeemFree('Sprung-Spam', 'b5-c');
  await done(id3);
  await waitFor(() => count(/Effekt abgebrochen: Das Spielfenster/g) === lostBefore + 2, 4000, 'Protokoll für Code 5');
  eq(count(/Der Spielzustand wird zurückgesetzt/g), warnBefore, 'bei einem Effekt ohne Wiederherstellungs-Taste darf kein offener Spielzustand gemeldet werden');
  await waitFor(idle, 8000, 'Ruhe am Ende');
});
await t('Praxistest 15.11.: Menü/Chat/Konsole, Tod und Rundenende werden unterschieden; Menü stoppt mit Aufschub', async () => {
  const idle = async () => { const x = (await st()).state; return !x.current && x.queue.length === 0; };
  const start = async (user) => {
    await gsiPost('live');
    await waitFor(idle, 8000, 'Ruhe');
    await redeemFree('Pistol Only', user); // läuft bis Rundenende (until_stop)
    await waitFor(async () => (await st()).state.current?.untilStop, 8000, 'Pistol Only läuft');
    await sleep(100);
  };
  await start('menu-1');
  await gsiPost('live', { activity: 'menu' });
  await waitFor(() => /Effekt beendet \(Spieler im Menü, Chat oder in der Konsole\)/.test(srvOut), 4000, 'Grund "Menü" im Protokoll');
  await waitFor(idle, 8000, 'Effekt nach Menü beendet');
  await start('menu-2');
  await gsiPost('live', { health: 0 });
  await waitFor(() => /Effekt beendet \(Spieler gestorben\)/.test(srvOut), 4000, 'Grund "gestorben" im Protokoll');
  await waitFor(idle, 8000, 'Effekt nach Tod beendet');
  await start('menu-3');
  await gsiPost('over');
  await waitFor(() => /Effekt beendet \(Runde vorbei\)/.test(srvOut), 4000, 'Grund "Runde vorbei" im Protokoll');
  await waitFor(idle, 8000, 'Effekt nach Rundenende beendet');
  await gsiPost('live');
  // Engine gibt den Aufschub an die Bridge weiter (stop({ defer: true })), der Runner antwortet dann mit Code 7.
  const eng = fs.readFileSync(path.join(ROOT, 'src', 'engine.js'), 'utf8');
  yes(/this\.stopCurrent\('Spieler im Menü, Chat oder in der Konsole', \{ defer: true \}\)/.test(eng), 'Menü-Stopp ohne Aufschub');
  yes(/this\.current\.handle\.stop\(opts\)/.test(eng), 'stopCurrent reicht den Aufschub nicht an die Bridge weiter');
  const runner = fs.readFileSync(path.join(ROOT, 'ahk', 'runner.ahk'), 'utf8').replace(/\r/g, '');
  yes(/if Trim\(FileRead\(stopFile\)\) = "defer"\n\s+ExitApp 7/.test(runner), 'Runner kennt den Aufschub (Code 7) nicht');
});
await t('Praxistest 15.11.: "letzte Waffe" läuft über den eigenen Bind lastInv, nicht über die Taste des Streamers', async () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  const knife = (acts) => acts.find((a) => a.id === 'knife_time').effect.steps;
  for (const steps of [knife(read('config/actions.default.json').actions), knife(read('config/presets/cs2-klassisch.json').actions.actions)]) {
    eq(steps.at(-1), 'press @lastInv'); yes(steps.some((l) => /^block .*@last\b/.test(l)), '@last soll weiterhin gesperrt werden');
  }
  yes(/'press @lastInv'\]\)/.test(fs.readFileSync(path.join(ROOT, 'src', 'engine-specials.js'), 'utf8')), 'Granatenwurf drückt nicht @lastInv');
  const g = await import('../src/games/index.js');
  eq(g.CS2_PROFILE.keyDefaults.lastInv, 'Numpad6');
  // Kein zweiter interner Bind auf derselben Taste.
  const { BIND_KEYS } = await import('../src/cs2.js');
  const used = BIND_KEYS.map((k) => g.CS2_PROFILE.keyDefaults[k]);
  eq(new Set(used).size, used.length, `doppelt belegte interne Bind-Taste: ${used}`);
  eq((await st()).keys?.lastInv ?? JSON.parse(fs.readFileSync(cfgFile, 'utf8')).keys.lastInv, 'Numpad6', 'bestehende Installation bekommt lastInv nicht');
});
await t('Praxistest 15.11.: Login-Verlängerung erklärt "missing client secret" und verweist nicht auf npm', async () => {
  const { refreshFailMessage } = await import('../src/twitch.js');
  const secret = refreshFailMessage(400, { status: 400, message: 'missing client secret' });
  yes(/„Vertraulich"/.test(secret) && /„Öffentlich"/.test(secret) && /Einrichtungsfenster/.test(secret), `Meldung erklärt die Ursache nicht: ${secret}`);
  const other = refreshFailMessage(400, { status: 400, message: 'Invalid refresh token' });
  yes(/Einrichtungsfenster/.test(other) && !/npm/.test(other) && !/Vertraulich/.test(other), `allgemeine Meldung falsch: ${other}`);
  yes(!/npm run login/.test(fs.readFileSync(path.join(ROOT, 'src', 'twitch.js'), 'utf8').split('\n').filter((l) => /TwitchError\(/.test(l)).join('\n')), 'eine Fehlermeldung an Endnutzer nennt noch "npm run login"');
});
await t('Farbe zeitlich begrenzt mit Rücksetzen, Ducken 150 ms, kein neues Fenster nach Neustart', async () => {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  for (const acts of [read('config/actions.default.json').actions, read('config/presets/cs2-klassisch.json').actions.actions]) {
    eq(acts.find((a) => a.id === 'crosshair_color').effect.steps.join(' ; '), 'oncleanup press @restoreExtra ; press @xhColor ; wait 15000');
    yes(acts.find((a) => a.id === 'duck_spam').effect.steps.includes('press @duck 150'), 'Ducken-Spam drückt nicht 150 ms');
  }
  const srv = fs.readFileSync(path.join(ROOT, 'src', 'server.js'), 'utf8');
  yes(/const relaunched = process\.env\.UCC_RELAUNCHED === '1';[\s\S]{0,400}if \(!quiet && cfg\.server\.openDashboard && !relaunched\)/.test(srv), 'nach einem Neustart wird trotzdem ein neues Dashboard-Fenster geöffnet');
  yes(/location\.reload\(\)/.test(dashboardSource()), 'das Dashboard lädt sich nach "Neu starten" nicht selbst neu');
  // Ungültige eigene Farbe wird beim Laden abgelehnt (wie die anderen Spielwerte).
  const dir = path.join(tmp, 'xhcolor'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ game: { crosshairColor: [300, 0, 0] } }));
  const script = path.join(tmp, 'xhcolor.mjs');
  fs.writeFileSync(script, `import { loadConfig } from ${JSON.stringify(path.join(ROOT, 'src', 'config.js'))}; try { loadConfig(); console.log('ok'); } catch (e) { console.log('ERR ' + e.message); }`);
  const out = (await run(path.relative(ROOT, script), [], { ...process.env, UCC_DATA_DIR: dir, NO_COLOR: '1' })).out;
  yes(/ERR game\.crosshairColor/.test(out), `ungültige Farbe nicht abgelehnt: ${out}`);
});
await t('alte GSI-Datei wird beim Aktualisieren ersetzt, nicht doppelt', async () => {
  const { installCs2Files, cs2FilesInstalled, GSI_FILE, GSI_FILE_OLD } = await import('../src/cs2.js');
  const dir = path.join(tmp, 's1-cs2cfg'); fs.mkdirSync(dir, { recursive: true });
  installCs2Files(dir, 7788, 'tok', {}, { ...cfg.keys });
  fs.renameSync(path.join(dir, GSI_FILE), path.join(dir, GSI_FILE_OLD)); // Stand vor Schritt 12
  fs.writeFileSync(path.join(dir, GSI_FILE_OLD), fs.readFileSync(path.join(dir, GSI_FILE_OLD), 'utf8').replace(/\s*"player_match_stats"\s+"1"/, ''));
  let f = cs2FilesInstalled(dir);
  eq(f.gsi, true); eq(f.gsiCurrent, false, 'alte Datei darf nicht als aktuell gelten'); eq(f.current, false, 'ohne neue GSI-Datei muss aktualisiert werden');
  installCs2Files(dir, 7788, 'tok', {}, { ...cfg.keys });
  f = cs2FilesInstalled(dir);
  eq(f.gsiCurrent, true); eq(f.current, true);
  yes(!fs.existsSync(path.join(dir, GSI_FILE_OLD)), 'alte Datei liegt noch daneben');
});
await t('GSI-Aufzeichnung schreibt Pakete ohne Token und endet sauber', async () => {
  let r = (await api('gsi/record', { on: true })).json;
  yes(r.ok && r.recording.on, `Aufzeichnung startet nicht: ${JSON.stringify(r)}`);
  await gsiPost('live'); await gsiPost('over'); await gsiPost('live');
  await waitFor(async () => (await st()).gsiRecording.count >= 3, 4000, 'Pakete werden gezählt');
  r = (await api('gsi/record', { on: false })).json;
  eq(r.recording.on, false);
  const dir = path.join(A.data, 'gsi-recordings');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
  eq(files.length, 1, 'genau eine Aufzeichnung erwartet');
  const text = fs.readFileSync(path.join(dir, files[0]), 'utf8');
  yes(!text.includes(cfg.server.gsiToken) && !/"auth"/.test(text), 'das GSI-Token steht in der Aufzeichnung');
  const { readRecording } = await import('../src/gsi-recorder.js');
  const rec = readRecording(text);
  yes(rec.length >= 3 && rec.every((x) => typeof x.t === 'number' && x.body.provider), 'Aufzeichnung unvollständig');
  eq(rec.at(-1).body.round.phase, 'live');
  fs.rmSync(dir, { recursive: true, force: true });
});
await t('jede Angriffs-Datei unter test/fixtures/presets wird wie erwartet behandelt (Vorschau und Import), nichts ändert sich', async () => {
  // Dieselben Dateien, die man auf Windows von Hand im Dashboard importieren kann.
  const dir = path.join(ROOT, 'test', 'fixtures', 'presets');
  const expected = JSON.parse(fs.readFileSync(path.join(dir, 'ERWARTUNG.json'), 'utf8')).files;
  const onDisk = fs.readdirSync(dir).filter((f) => f !== 'ERWARTUNG.json').sort();
  eq(expected.map((e) => e.file).sort().join(), onDisk.join(), 'ERWARTUNG.json und die vorhandenen Dateien passen nicht zusammen');
  yes(expected.length >= 20, 'zu wenige Angriffs-Dateien');
  const raw = async (route, text) => (await fetch(`${base}/api/${route}`, { method: 'POST', headers: { 'x-admin-token': cfg.server.adminToken, 'Content-Type': 'application/json' }, body: text })).json();
  const state = () => [cfgFile, actFile].map((f) => fs.readFileSync(f, 'utf8')).join('\n---\n') + '\n' + (fs.existsSync(path.join(A.data, 'uploads')) ? fs.readdirSync(path.join(A.data, 'uploads')).join() : '');
  const restore = (await api('profile/export', {})).json;
  const before = state();
  for (const e of expected) {
    const text = fs.readFileSync(path.join(dir, e.file), 'utf8'); // roh, damit z. B. "__proto__" erhalten bleibt
    const pv = await raw('profile/preview', `{"preset":${text}}`);
    if (e.expect === 'reject') {
      yes(pv.ok === false && new RegExp(e.match).test(pv.error || ''), `${e.file}: Vorschau lehnt nicht (richtig) ab -> ${JSON.stringify(pv).slice(0, 200)}`);
      for (const body of [text, `{"preset":${text},"accept":{"contract":true,"queue":true,"gameTuning":true}}`]) {
        const im = await raw('profile/import', body);
        yes(!im.ok && new RegExp(e.match).test(im.error || ''), `${e.file}: Import lehnt nicht (richtig) ab -> ${JSON.stringify(im).slice(0, 200)}`);
      }
      eq(state(), before, `${e.file}: abgelehnt, aber etwas wurde verändert`);
    } else {
      // "Einstellungen kapern": gültig, aber keine der geschützten Einstellungen darf sich ändern.
      yes(pv.ok === true, `${e.file}: Vorschau hätte das Preset annehmen müssen -> ${JSON.stringify(pv).slice(0, 200)}`);
      for (const f of ['game.requireFocus', 'game.windowExe', 'game.requireGameState', 'bridge.panicHotkey', 'engine.roundMaxSec', 'engine.holdTimeoutSec', 'engine.autoRefund', 'overlay.brand', 'input', 'server']) {
        yes(pv.report.notImported.includes(f), `${e.file}: "${f}" steht nicht unter "nicht übernommen"`);
      }
      eq(state(), before, `${e.file}: schon die Vorschau hat etwas verändert`);
      const c0 = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      const im = await raw('profile/import', `{"preset":${text},"accept":{"contract":true,"queue":true,"gameTuning":true}}`);
      yes(im.ok, `${e.file}: Import fehlgeschlagen -> ${JSON.stringify(im).slice(0, 200)}`);
      const c1 = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      for (const pick of [(c) => c.game.requireFocus, (c) => c.game.windowExe, (c) => c.game.requireGameState, (c) => JSON.stringify(c.bridge), (c) => JSON.stringify(c.engine), (c) => JSON.stringify(c.input), (c) => JSON.stringify(c.server), (c) => c.overlay.brand]) {
        eq(pick(c1), pick(c0), `${e.file}: eine geschützte Einstellung wurde verändert`);
      }
      yes((await api('profile/import', { preset: restore, accept: { contract: true, queue: true, gameTuning: true } })).json.ok, 'Zurücksetzen nach dem angenommenen Preset fehlgeschlagen');
      eq(state(), before, 'Ausgangsstand nach dem angenommenen Preset nicht wiederhergestellt');
    }
  }
});
await t('kaputte und übergroße Anfragen bringen den Server nicht aus dem Tritt', async () => {
  const post = (route, text) => fetch(`${base}/api/${route}`, { method: 'POST', headers: { 'x-admin-token': cfg.server.adminToken, 'Content-Type': 'application/json' }, body: text });
  const state = () => [cfgFile, actFile].map((f) => fs.readFileSync(f, 'utf8')).join('\n---\n');
  const before = state();
  for (const route of ['profile/preview', 'profile/import']) {
    let r = await post(route, '{"schema":1,"actions":{"actions":[');
    eq(r.status, 400, `${route}: abgeschnittenes JSON`);
    r = await post(route, '['.repeat(200000) + ']'.repeat(200000)); // extrem tief verschachtelt
    yes(r.status === 400 || r.status === 200, `${route}: tief verschachteltes JSON -> ${r.status}`);
    if (r.status === 200) yes((await r.json()).ok !== true, `${route}: tief verschachteltes JSON wurde angenommen`);
    r = await post(route, 'null'); yes(r.status === 400 || (await r.json()).ok !== true, `${route}: null wurde angenommen`);
    r = await post(route, '"text"'); yes(r.status === 400 || (await r.json()).ok !== true, `${route}: Text wurde angenommen`);
    r = await post(route, '[1,2,3]'); yes(r.status === 400 || (await r.json()).ok !== true, `${route}: Liste wurde angenommen`);
    // Größer als die 4-MB-Grenze für Presets: wird abgewiesen, bevor der Inhalt überhaupt gelesen ist.
    let tooBig;
    try { tooBig = (await post(route, `{"schema":1,"x":"${'A'.repeat(5 * 1024 * 1024)}"}`)).status; } catch { tooBig = 'verbindung-geschlossen'; }
    yes(tooBig === 413 || tooBig === 'verbindung-geschlossen', `${route}: 5-MB-Anfrage -> ${tooBig}`);
  }
  eq(state(), before, 'eine kaputte Anfrage hat etwas verändert');
  yes((await st()).state !== undefined, 'der Server antwortet danach nicht mehr normal');
});
await t('Session Stats im Server: Stream online startet die Sitzung, Effekt-Tod zählt als Chaos mit Zuschauer, !fail nur für Mods, CSV, Stream offline beendet', async () => {
  const gsiStats = (kills, deaths, health = 100) => fetch(`${base}/gsi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    provider: { steamid: '765' }, auth: { token: cfg.server.gsiToken }, map: { name: 'de_mirage', mode: 'casual', phase: 'live', round: 2 }, round: { phase: 'live' },
    player: { steamid: '765', team: 'T', activity: 'playing', state: { health, round_kills: 0 }, match_stats: { kills, deaths },
      weapons: { w0: { name: 'weapon_knife', type: 'Knife', state: 'holstered' }, w1: { name: 'weapon_ak47', type: 'Rifle', state: 'active' } } } }) });
  yes(mock.st.streamSubscriptions >= 2, 'stream.online/offline abonniert');
  await gsiStats(3, 1);
  mock.stream(true);
  await waitFor(async () => (await st()).state.stats?.active, 5000, 'Sitzung startet mit dem Stream');
  const sx = await api('stats');
  eq(sx.json.state.session.source, 'stream');
  await gsiStats(3, 1); await gsiStats(4, 1);
  const nEv = events.length;
  const id = await redeemFree('WASD invertiert', 'Folterknecht');
  await waitFor(() => events.slice(nEv).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.title === 'WASD invertiert'), 5000, 'Effekt läuft');
  await gsiStats(4, 2, 0);
  await done(id).catch(() => {});
  await waitFor(async () => (await api('stats')).json.totals.deaths === 1, 4000, 'Tod gezählt');
  const s1 = (await api('stats')).json;
  eq(JSON.stringify([s1.totals.kills, s1.totals.deathsChaos, s1.timeline[0].viewer, s1.timeline[0].effect]), '[1,1,"Folterknecht","WASD invertiert"]');
  eq(s1.torture[0]?.name, 'Folterknecht');
  mock.chat({ text: '!fail', user: 'zuschauer' });
  mock.chat({ text: '!fail', user: 'modkatze', mod: true });
  await waitFor(async () => (await api('stats')).json.totals.fails === 1, 4000, 'Mod-Fail');
  await sleep(400); eq((await api('stats')).json.totals.fails, 1, 'normaler Zuschauer darf nicht');
  eq((await api('stats/adjust', { stat: 'kills', delta: 1 })).json.ok, true);
  eq((await api('stats/correct', { id: s1.timeline[0].id, cause: 'natural' })).json.ok, true);
  eq((await api('stats')).json.totals.deathsNatural, 1);
  const csvRes = await fetch(`${base}/api/stats/csv?id=${s1.sessionId}`, { headers: { 'x-admin-token': cfg.server.adminToken } });
  const csvText = await csvRes.text();
  yes(csvRes.ok && csvText.includes('modkatze') && csvText.includes(';fail;') && csvText.includes(';death;'), `CSV-Export (${csvRes.status}): ${csvText.slice(0, 300)}`);
  eq((await api('stats/config', { show: ['kills', 'nope'] })).status, 400, 'unbekannter Wert in show abgelehnt');
  eq((await api('stats/config', { show: ['deaths', 'kills', 'roundsWon'], chaosWindowSec: 8 })).json.stats.chaosWindowSec, 8);
  mock.stream(false);
  await waitFor(async () => !(await st()).state.stats?.active, 5000, 'Sitzung endet mit dem Stream');
  const hist = (await api('stats')).json.history;
  eq(hist[0].endReason, 'stream_offline');
  // Nach Ende: Fail ohne Sitzung wird abgelehnt, GSI zählt nichts
  eq((await api('stats/fail', {})).status, 409);
});
await t('Fail-Hotkey läuft im Not-Aus-Hilfsskript mit, meldet über die Standardausgabe; prüfbar, abschaltbar, nie gleich dem Not-Aus', async () => {
  const ahkSrc = fs.readFileSync(path.join(ROOT, 'ahk', 'panic.ahk'), 'utf8');
  yes(/Hotkey A_Args\[1\], \(\*\) => ExitApp\(42\)/.test(ahkSrc), 'Not-Aus unverändert');
  yes(/Names := \["", "fail", "pause", "skip"\]/.test(ahkSrc) && /A_Args\.Length >= i && A_Args\[i\] != ""/.test(ahkSrc) && /FileAppend\(word "`n", "\*"\)/.test(ahkSrc), 'Fail-Hotkey meldet "fail" auf stdout');
  const br = fs.readFileSync(path.join(ROOT, 'src', 'bridge.js'), 'utf8');
  yes(/cfg\.bridge\.panicHotkey, failKey, pauseKey, skipKey\]/.test(br) && /line === 'fail'\) onFail\?\.\(\)/.test(br), 'Server liest die Meldung');
  eq((await api('stats/config', { failHotkey: cfg.bridge.panicHotkey })).status, 400, 'gleich dem Not-Aus abgelehnt');
  eq((await api('stats/config', { failHotkey: 'Strg+F' })).status, 400, 'ungültig abgelehnt');
  eq((await api('stats/config', { failHotkey: '^!g' })).json.failHotkey, '^!g');
  eq((await api('stats/config', { failHotkey: '' })).json.failHotkey, '', 'leer = aus');
  eq((await api('stats/config', { failHotkey: '^!f' })).json.failHotkey, '^!f');
  eq((await st()).bridge.failHotkey, '^!f');
});
await t('Dashboard-Bereich und Overlay-Panel "Session Stats" - Texte de/en vollständig, Layout-Panel, Design-Auswahl, keine harten Blitze', async () => {
  const dash = dashboardSource();
  const ovl = fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8');
  const { stringsFor } = await import('../src/i18n.js');
  const flatJson = (f) => { const out = {}; const walk = (o, p) => { for (const [k, v] of Object.entries(o)) { if (v && typeof v === 'object') walk(v, p ? `${p}.${k}` : k); else out[p ? `${p}.${k}` : k] = v; } }; walk(JSON.parse(fs.readFileSync(path.join(ROOT, 'locale', f), 'utf8')), ''); return out; };
  const de = flatJson('de.json'), en = flatJson('en.json');
  const used = new Set([...`${dash}\n${ovl}`.matchAll(/['"]((?:dash|overlay)\.(?:st[A-Z]\w*|nav\.session|layoutStats))['"]/g)].map((m) => m[1]));
  yes(used.size > 60, `zu wenige Texte gefunden (${used.size})`);
  for (const k of used) { yes(de[k], `de fehlt: ${k}`); yes(en[k], `en fehlt: ${k}`); }
  eq(stringsFor('en')['dash.stTortureHeading'], 'Torture leaderboard');
  yes(/data-section="session"/.test(dash) && /data-nav="stats"/.test(dash), 'Bereich und Navigation');
  for (const src of [dash, ovl, fs.readFileSync(path.join(ROOT, 'src', 'config-overlay.js'), 'utf8')]) yes(/LAYOUT_(?:EDITOR_DEFAULTS|PANELS)[^\n]*stats/.test(src), 'Panel "stats" im Layout');
  // Blitzschutz: im Stats-Teil des Overlays keine Endlos-/Stufen-Animation, nur sanfte Übergänge.
  const statsCss = ovl.slice(ovl.indexOf('/* ---- Session Stats'), ovl.indexOf('#conn {'));
  yes(statsCss.length > 500 && !/animation\s*:/.test(statsCss) && /prefers-reduced-motion/.test(statsCss), 'Overlay-Stats ohne Blitz-Animation');
  // Einstellungen über die API
  eq((await api('stats/config', { overlayTheme: 'neon' })).status, 400);
  const r = await api('stats/config', { overlayTheme: 'light', overlay: { torture: false } });
  eq(JSON.stringify([r.json.stats.overlayTheme, r.json.stats.overlay]), '["light",{"bar":true,"split":true,"torture":false,"popups":true}]');
  eq((await api('overlay/layout', { layout: { stats: { x: 2, y: 45, scale: 1.2 } } })).status, 200, 'Layout nimmt das Stats-Panel an');
  const s1 = (await st()).state;
  eq(JSON.stringify([s1.stats.overlayTheme, s1.overlay.layout.stats]), '["light",{"x":2,"y":45,"scale":1.2}]');
  await api('stats/config', { overlayTheme: 'unknown', overlay: { torture: true } });
  await api('overlay/layout', { layout: {} });
});
await t('Overlay-Fenster einzeln ausschalten: gespeichert, im Zustand, im Overlay ausgeblendet, alter "Verlauf anzeigen"-Schalter landet in derselben Liste', async () => {
  eq((await api('overlay/hidden', { hidden: ['queue', 'nope'] })).status, 400, 'unbekanntes Fenster abgelehnt');
  eq((await api('overlay/hidden', { hidden: 'queue' })).status, 400, 'keine Liste abgelehnt');
  const r = await api('overlay/hidden', { hidden: ['stats', 'queue', 'queue'] });
  eq(JSON.stringify(r.json.hidden), '["queue","stats"]', 'Reihenfolge wie im Overlay, doppelt entfernt');
  eq(JSON.stringify((await st()).state.overlay.hidden), '["queue","stats"]');
  // alter Schalter (API bleibt kompatibel)
  await api('overlay', { accent: '#B026FF', sound: true, history: false, top: true, historyCount: 5, topCount: 5, topMode: 'both', topRotateSec: 12, reduceFlash: false });
  eq(JSON.stringify((await st()).state.overlay.hidden), '["queue","history","stats"]');
  await api('overlay', { accent: '#B026FF', sound: true, history: true, top: true, historyCount: 5, topCount: 5, topMode: 'both', topRotateSec: 12, reduceFlash: false });
  const ovl = fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8');
  for (const id of ['chaos', 'queue', 'history', 'hall', 'effect', 'season', 'stats']) yes(ovl.includes(`body.off-${id} #${id}`), `CSS für ${id}`);
  yes(/classList\.toggle\('off-' \+ id/.test(ovl), 'Overlay setzt die Klassen aus dem Zustand');
  eq((await api('overlay/hidden', { hidden: [] })).json.hidden.length, 0);
});
await t('Meine Layouts: speichern, umschalten, umbenennen, löschen, Prüfung, Obergrenze', async () => {
  eq((await api('overlay/saved')).json.list.length, 0, 'ab Werk leer');
  const ov0 = (await st()).state.overlay;
  const vis0 = (await api('overlay/describe')).json.windows.filter((w) => w.visible).map((w) => w.id);
  eq((await api('overlay/saved', { op: 'save', name: '  ' })).status, 400, 'ohne Namen abgelehnt');
  eq((await api('overlay/saved', { op: 'apply', name: 'Gibtsnicht' })).status, 400, 'unbekannt abgelehnt');
  eq((await api('overlay/saved', { op: 'boom', name: 'x' })).status, 400, 'unbekannte Aktion');
  await api('overlay/arrange', { layout: { chaos: { x: 10, y: 20, scale: 1.5 } }, visible: ['chaos', 'queue', 'banner'], options: { statsLayout: 'column' } });
  const a = await api('overlay/saved', { op: 'save', name: 'Horror<b>-Nacht' });
  eq(a.status, 200); eq(a.json.list[0].name, 'Horrorb-Nacht', 'Name ohne spitze Klammern'); eq(a.json.list[0].windows, 3, 'drei sichtbare Fenster');
  await api('overlay/arrange', { layout: {}, visible: ['chaos', 'queue', 'history', 'hall', 'effect', 'season', 'stats', 'bits'], options: { statsLayout: 'row' } });
  eq((await api('overlay/saved', { op: 'save', name: 'Standard' })).json.list.length, 2);
  const ap = await api('overlay/saved', { op: 'apply', name: 'horrorb-nacht' });
  eq(ap.status, 200, 'Name ohne Groß/klein');
  const ov = (await st()).state.overlay;
  yes(ov.layout.chaos?.x === 10 && ov.layout.chaos.scale === 1.5 && ov.statsLayout === 'column' && ov.optIn.includes('banner') && ov.hidden.includes('history'), `geladen: ${JSON.stringify({ l: ov.layout, h: ov.hidden, o: ov.optIn })}`);
  yes(ap.json.overlay?.windows?.some((w) => w.id === 'chaos' && w.position.custom), 'Antwort beschreibt das neue Overlay');
  eq((await api('overlay/saved', { op: 'rename', name: 'Standard', to: 'horrorb-nacht' })).status, 400, 'Umbenennen auf vorhandenen Namen abgelehnt');
  eq((await api('overlay/saved', { op: 'rename', name: 'Standard', to: 'Ruhig' })).json.list.map((x) => x.name).join(','), 'Horrorb-Nacht,Ruhig');
  await api('overlay/saved', { op: 'apply', name: 'Ruhig' });
  yes(!(await st()).state.overlay.layout.chaos && (await st()).state.overlay.statsLayout === 'row', 'zurückgeschaltet');
  for (let i = 0; i < 10; i++) await api('overlay/saved', { op: 'save', name: `L${i}` });
  eq((await api('overlay/saved', { op: 'save', name: 'Zuviel' })).status, 400, 'höchstens 12');
  eq((await api('overlay/saved', { op: 'save', name: 'L3' })).status, 200, 'gleicher Name überschreibt auch bei voller Liste');
  for (const x of (await api('overlay/saved')).json.list) await api('overlay/saved', { op: 'remove', name: x.name });
  eq((await api('overlay/saved')).json.list.length, 0, 'alle gelöscht');
  eq(JSON.parse(fs.readFileSync(cfgFile, 'utf8')).overlay.saved.length, 0, 'in config.json gespeichert');
  await api('overlay/arrange', { layout: ov0.layout, visible: vis0, options: { statsLayout: ov0.statsLayout } }); // Ausgangszustand für spätere Tests
});
await t('Overlay für OBS beschreiben und anordnen: Beschreibung, Vorlagen, Banner, Statistik als Spalte, Beispieldaten, kein Überlappen', async () => {
  const d = (await api('overlay/describe')).json;
  eq(JSON.stringify(d.canvas), '{"width":1920,"height":1080}');
  yes(d.windows.length === 12 && d.windows.find((w) => w.id === 'situation')?.optIn && d.windows.find((w) => w.id === 'hud').optIn && d.windows.find((w) => w.id === 'banner').optIn && d.windows.find((w) => w.id === 'banner').visible && !d.windows.find((w) => w.id === 'chatbox').visible && d.windows.find((w) => w.id === 'history').url.endsWith('/overlay?only=history'), JSON.stringify(d.windows.map((w) => [w.id, w.visible])));
  yes(d.hudZones.some((z) => z.id === 'radar') && d.presets.some((p) => p.id === 'banner-stats') && /arrange/.test(d.api.arrange), 'HUD-Zonen, Vorlagen, API-Hinweise');
  eq((await api('overlay/arrange', { preset: 'nope' })).status, 400, 'unbekannte Vorlage');
  eq((await api('overlay/arrange', { visible: ['chaos', 'nope'] })).status, 400, 'unbekanntes Fenster');
  eq((await api('overlay/arrange', { options: { statsLayout: 'diagonal' } })).status, 400, 'ungültige Option');
  eq(JSON.stringify((await st()).state.overlay.optIn), '["banner","hud"]', 'nach abgelehnten Anfragen unverändert (ab Werk Banner und HUD an)');
  const r = await api('overlay/arrange', { preset: 'banner-stats' });
  yes(r.json.ok && r.json.overlay.windows.find((w) => w.id === 'banner').visible && !r.json.overlay.windows.find((w) => w.id === 'season').visible && r.json.overlay.options.statsLayout === 'column', JSON.stringify(r.json.overlay?.options));
  const s1 = (await st()).state.overlay;
  yes(s1.optIn.includes('banner') && s1.hidden.includes('season') && s1.hidden.includes('hall') && Array.isArray(s1.menu) && s1.menu.length > 3 && s1.menu.every((m) => m.title && m.cost > 0), `Banner-Liste im Zustand: ${JSON.stringify(s1.menu?.slice(0, 2))}`);
  eq((await api('overlay/arrange', { options: { bannerMode: 'bits' } })).status, 200);
  yes((await st()).state.overlay.menu.every((m) => m.kind === 'bits'), 'nur Bits im Banner');
  // eigene Positionen + Verlauf mit 10 Einträgen
  eq((await api('overlay/arrange', { layout: { history: { x: 1.2, y: 30 }, stats: { x: 1.2, y: 45 } }, options: { historyCount: 10 } })).status, 200);
  yes((await api('overlay/demo', { on: true, minutes: 2 })).json.until > Date.now(), 'Beispieldaten an');
  let chromium;
  try { ({ chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright')); } catch { chromium = null; }
  const browser = chromium ? await chromium.launch().catch(() => null) : null;
  if (browser) {
    try {
      const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
      const errs = []; page.on('pageerror', (e) => errs.push(e.message));
      await page.goto(`${base}/overlay`);
      await page.waitForTimeout(1500);
      const m = await page.evaluate(() => {
        const r = (id) => { const el = document.getElementById(id); const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, show: getComputedStyle(el).display !== 'none' }; };
        return { demo: document.body.classList.contains('demo'), hist: document.querySelectorAll('#historyList li').length, h: r('history'), st: r('stats'), q: r('queue'), eff: r('effect'), banner: r('banner'), bannerItems: document.querySelectorAll('#bnSwap .bn-name').length, bannerDesc: document.querySelector('#bnSwap .bn-desc')?.textContent || '', vert: document.getElementById('stats').classList.contains('vert') };
      });
      yes(m.demo && m.hist === 10 && m.q.show && m.eff.show && m.banner.show && m.bannerItems === 1 && m.bannerDesc.length > 5 && m.vert, JSON.stringify(m));
      yes(m.st.top >= m.h.bottom, `Statistik rutscht unter den Verlauf: ${JSON.stringify([m.h, m.st])}`);
      const one = await browser.newPage({ viewport: { width: 600, height: 400 } });
      await one.goto(`${base}/overlay?only=queue&demo=1`);
      await one.waitForTimeout(1200);
      const o = await one.evaluate(() => ({ q: getComputedStyle(document.getElementById('queue')).display, qTop: document.getElementById('queue').getBoundingClientRect().top, chaos: getComputedStyle(document.getElementById('chaos')).display, hist: getComputedStyle(document.getElementById('history')).display }));
      yes(o.q !== 'none' && o.qTop < 20 && o.chaos === 'none' && o.hist === 'none', `?only=queue: ${JSON.stringify(o)}`);
      // Fenster einzeln einstellen: Banner als Karte (Beschreibung, Preis, Einlöseweg), dann Leiste, Verlauf kompakt mit 20 Einträgen
      eq((await api('overlay/window', { id: 'banner', set: { design: 'card', anim: 'slide' } })).status, 200);
      await page.waitForTimeout(700);
      let bn = await page.evaluate(() => ({ d: document.getElementById('banner').dataset.design, a: document.getElementById('banner').dataset.anim, n: document.querySelectorAll('#bnSwap .bn-name').length, k: document.querySelector('#bnSwap .bn-k')?.textContent || '', price: document.querySelector('#bnSwap .bn-price small')?.textContent || '' }));
      yes(bn.d === 'card' && bn.a === 'slide' && bn.n === 1 && /1\/\d+/.test(bn.k) && bn.price.length > 3, `Karte: ${JSON.stringify(bn)}`);
      eq((await api('overlay/window', { id: 'banner', set: { design: 'strip', speed: 5, headline: 'JETZT EINLÖSEN' } })).status, 200);
      await page.waitForTimeout(700);
      bn = await page.evaluate(() => ({ track: !!document.querySelector('#bnSwap .bn-track'), items: document.querySelectorAll('#bnSwap .bn-i').length, k: document.querySelector('#bnSwap .bn-k')?.textContent, cheer: [...document.querySelectorAll('#bnSwap .bn-i.bits em')].some((e) => /^Cheer\d+ \S+$/.test(e.textContent)) }));
      yes(bn.track && bn.items >= 6 && bn.k === 'JETZT EINLÖSEN' && bn.cheer, `Leiste: ${JSON.stringify(bn)}`);
      if (process.env.UCC_SHOTS) {
        fs.mkdirSync(process.env.UCC_SHOTS, { recursive: true });
        const bp = await browser.newPage({ viewport: { width: 1200, height: 160 }, deviceScaleFactor: 2 });
        await bp.goto(`${base}/overlay?only=banner&demo=1`);
        for (const [d, extra] of [['card', {}], ['strip', {}]]) {
          await api('overlay/window', { id: 'banner', set: { design: d, anim: 'fade', headline: '', ...extra } });
          await bp.waitForTimeout(900);
          await bp.screenshot({ path: path.join(process.env.UCC_SHOTS, `banner-${d}.png`) });
        }
        await bp.close();
        await api('overlay/window', { id: 'banner', set: { design: 'strip', headline: 'JETZT EINLÖSEN' } });
      }
      eq((await api('overlay/window', { id: 'history', set: { count: 20, compact: true, time: false } })).status, 200);
      await page.waitForTimeout(600);
      const hi = await page.evaluate(() => ({ n: document.querySelectorAll('#historyList li').length, c: document.getElementById('history').className }));
      yes(hi.n > 0 && hi.n <= 20 && /compact/.test(hi.c) && /no-time/.test(hi.c) && (hi.n <= 12 || /dense/.test(hi.c)), `Verlauf kompakt: ${JSON.stringify(hi)}`);
      // Spieler-HUD mit festen Zuständen: das Gefährlichste zuerst, höchstens 4 Lage-Chips, genaue Werte, Wund-Moment mit Figur
      const hudFx = await page.evaluate(() => {
        const H = window.__ucc.hud; const out = {};
        H.setData({ hp: 31, zombiesNear: 12, infected: true, moodles: { panic: 4, hungry: 1, wet: 2, pain: 3 }, stats: { panic: 100, pain: 70, wetness: 40 }, body: [{ p: 'ForeArm_R', w: 'b', bleed: true }], hands: { r: { name: 'Axt', cond: 20 } }, char: { name: 'Fix Ture' } });
        out.crit = { on: document.getElementById('hud').classList.contains('on'), chips: [...document.querySelectorAll('#hud .h-chip .ck')].map((e) => e.textContent), vals: [...document.querySelectorAll('#hud .h-chip .cv')].map((e) => e.textContent), more: document.querySelector('#hud .h-more')?.textContent || '', hp: document.querySelector('#hud .h-hp b')?.textContent };
        H.setData({ hp: 95, moodles: {}, body: [], char: { name: 'Ruhig' } });
        out.calm = { chips: document.querySelectorAll('#hud .h-chip').length, ok: !!document.querySelector('#hud .h-ok') };
        H.onEvent({ k: 'wound', part: 'UpperLeg_L', w: 'd' });
        out.moment = { fig: !!document.querySelector('#hudMoment .m-fig svg .bp.focus'), v: document.querySelector('#hudMoment .v')?.textContent };
        H.setData(null);
        return out;
      });
      yes(hudFx.crit.on && JSON.stringify(hudFx.crit.chips) === '["Infiziert","Blutet","Panik","Zombies"]' && hudFx.crit.more === '+2' && hudFx.crit.hp === '31' && hudFx.crit.vals.includes('100 %') && hudFx.crit.vals.includes('rechter Unterarm'), `HUD kritisch: ${JSON.stringify(hudFx.crit)}`);
      yes(hudFx.calm.chips === 0 && hudFx.calm.ok, `HUD ruhig: ${JSON.stringify(hudFx.calm)}`);
      yes(hudFx.moment.fig && hudFx.moment.v === 'linker Oberschenkel', `Wund-Moment: ${JSON.stringify(hudFx.moment)}`);
      eq(JSON.stringify(errs), '[]', 'keine Skriptfehler im Overlay');
    } finally { await browser.close(); }
  } else {
    partly('Browser-Teil, kein Playwright');
    // Dieselben Fenster-Einstellungen wie im Browser-Teil setzen, damit die Prüfung unten auch ohne
    // Playwright (z. B. in der CI) denselben Ausgangszustand hat.
    eq((await api('overlay/window', { id: 'banner', set: { design: 'card', anim: 'slide' } })).status, 200);
    eq((await api('overlay/window', { id: 'banner', set: { design: 'strip', speed: 5, headline: 'JETZT EINLÖSEN' } })).status, 200);
    eq((await api('overlay/window', { id: 'history', set: { count: 20, compact: true, time: false } })).status, 200);
  }
  // Prüfung der Fenster-Einstellungen
  eq((await api('overlay/window', { id: 'banner', set: { design: 'disco' } })).status, 400, 'unbekanntes Design');
  eq((await api('overlay/window', { id: 'banner', set: { design: 'neon' } })).status, 400, 'Schmuck-Designs gibt es nicht mehr');
  eq((await api('overlay/window', { id: 'banner', set: { anim: 'glitch' } })).status, 400, 'Glitch gibt es nicht mehr');
  eq((await api('overlay/window', { id: 'banner', set: { moment: 'ja' } })).status, 400, 'Moment nur an/aus');
  eq((await api('overlay/window', { id: 'banner', set: { headline: '<b>x</b>' } })).status, 400, 'Überschrift ohne HTML');
  eq((await api('overlay/window', { id: 'history', set: { count: 31 } })).status, 400, 'höchstens 30 Einträge');
  eq((await api('overlay/window', { id: 'pzStats', set: { scope: 'figure', show: ['gifts'] } })).status, 400, 'Figur kennt keine Geschenke');
  eq((await api('overlay/window', { id: 'pzStats', set: { show: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] } })).status, 400, 'höchstens 8');
  yes((await api('overlay/window', { id: 'pzStats', set: { scope: 'figure', show: ['walked', 'kills', 'bites'], fatal: false } })).json.settings.scope === 'figure', 'Figur-Werte');
  const ws = (await api('overlay/describe')).json.windowSettings;
  yes(ws.banner.design === 'strip' && ws.history.count === 20 && ws.pzStats.show.includes('walked') && JSON.stringify(ws.banner.choices.design) === '["card","strip"]' && ws.banner.moment === true, JSON.stringify(ws).slice(0, 200));
  eq((await api('overlay/arrange', { windows: { banner: { design: 'card' }, history: { count: 99 } } })).status, 400, 'arrange prüft alle Fenster vorher');
  eq((await api('overlay/describe')).json.windowSettings.banner.design, 'strip', 'nach Ablehnung unverändert');
  eq((await api('overlay/arrange', { windows: { banner: { design: 'card' }, history: { count: 5, compact: false, time: true } } })).status, 200);
  // OBS nicht verbunden: klare Absage statt Absturz
  const obsR = await api('obs/overlay-sources', { mode: 'split' });
  yes(obsR.status === 400 && /OBS/.test(obsR.json.error), JSON.stringify(obsR.json));
  await api('overlay/demo', { on: false });
  eq((await api('overlay/arrange', { preset: 'standard' })).status, 200);
  await api('overlay/arrange', { options: { historyCount: 5, bannerMode: 'both' } });
  const back = (await st()).state.overlay;
  yes(!back.optIn.length && !back.hidden.length && !Object.keys(back.layout).length && back.statsLayout === 'row' && !back.demo, JSON.stringify(back).slice(0, 300));
});
await t('Mini-Ansicht: einzelner Effekt lässt sich aus der Warteliste nehmen (Punkte zurück); Ansicht im selben Fenster statt Zusatzfenster', async () => {
  await gsiPost('freezetime'); // Runde läuft nicht -> der Effekt wartet in der Warteliste
  await sleep(300);
  const id = await redeemFree('WASD invertiert', 'Wartender');
  await waitFor(async () => (await st()).state.queue.some((q) => q.user === 'Wartender'), 4000, 'wartet in der Warteliste');
  const q = (await st()).state.queue.find((x) => x.user === 'Wartender');
  yes(Number.isInteger(q.qid) && q.qid > 0, 'Eintrag hat eine Nummer');
  eq((await api('queue/remove', { qid: q.qid })).status, 200);
  await done(id, 'CANCELED');
  eq((await st()).state.queue.some((x) => x.user === 'Wartender'), false);
  eq((await api('queue/remove', { qid: q.qid })).status, 404, 'zweites Mal: nicht mehr da');
  await gsiPost('live');
  const dash = dashboardSource();
  yes(!/window\.open\(/.test(dash), 'kein zweites Fenster mehr');
  yes(/id="miniView"/.test(dash) && /body\.mini \.shell \{ display: none/.test(dash), 'Mini-Ansicht im selben Fenster');
});
await t('Bits-Menü (Regeln): Stichwort, Preis und Abrechnung je Punkt, Blöcke bis zur Obergrenze, Topf, Mix ohne Zufall, ab Werk aus, Cheermotes zählen nicht', async () => {
  const { planCheer, findKeyword, normalizeBitsMenu, BITS_MENU_DEFAULT, menuAction, menuChatText, menuEntries, rouletteSeq } = await import('../src/bits-menu.js');
  eq(normalizeBitsMenu(BITS_MENU_DEFAULT).enabled, false, 'Bits-Menü ab Werk aus');
  const menu = normalizeBitsMenu({ ...BITS_MENU_DEFAULT, enabled: true });
  const P = (bits, msg, m = menu, r = Math.random) => planCheer(m, bits, msg, r);
  eq(JSON.stringify(P(300, 'Cheer300 maus bitte').blocks.map((b) => [b.key, b.unit, b.units, b.chosenBy])), '[["mouse","minute",3,"keyword"]]');
  eq(JSON.stringify(P(99, 'Cheer99 maus')), '{"blocks":[],"pot":99}', 'zu wenig: in den Topf statt verloren');
  eq(JSON.stringify(P(1250, 'WASD!!').blocks.map((b) => b.units)), '[5,5,2]', '12 Minuten = Blöcke 5+5+2');
  eq(findKeyword('Cheer100 Shift100', menuEntries(menu)), null, 'Cheermote "Shift100" ist kein Stichwort');
  eq(findKeyword('Cheer100 fadenkreuz', menuEntries(menu)), null, 'ausgeschalteter Effekt zählt nicht');
  eq(JSON.stringify(P(200, 'hallo')), '{"blocks":[],"pot":200}', 'ohne Stichwort: kein Zufall, nur Danke/Topf');
  eq(normalizeBitsMenu({ ...BITS_MENU_DEFAULT, noKeyword: 'random' }).noKeyword, 'none', 'alter Zufalls-Wert wird zu "none"');
  eq(P(200, 'hallo', { ...menu, noKeyword: 'wasd' }).blocks[0].key, 'wasd', 'fester Standard-Effekt ohne Stichwort');
  eq(P(500, 'maus', { ...menu, enabled: false }).blocks.length, 0);
  eq(P(300, 'Cheer300 topf').pot, 300, 'Topf-Stichwort');
  // Preis und Abrechnung je Punkt
  const m2 = normalizeBitsMenu({ ...BITS_MENU_DEFAULT, enabled: true, items: BITS_MENU_DEFAULT.items.map((x) => (x.id === 'mouse' ? { ...x, price: 250, unit: 'round' } : x.id === 'challenge' ? { ...x, enabled: true } : x)) });
  eq(JSON.stringify(P(600, 'maus', m2).blocks.map((b) => [b.unit, b.units])), '[["round",2]]', '600 Bits bei 250/Runde = 2 Runden');
  eq(JSON.stringify(P(1000, 'challenge', m2).blocks.map((b) => [b.unit, b.units])), '[["once",2]]');
  // eigene Effekte
  const m3 = normalizeBitsMenu({ ...BITS_MENU_DEFAULT, enabled: true, custom: [{ actionId: 'jump_spam', keyword: 'hops', price: 150 }] });
  eq(JSON.stringify(P(300, 'hops', m3).blocks.map((b) => [b.key, b.unit, b.units])), '[["act:jump_spam","once",2]]');
  // Mix: feste, vorher bekannte Reihenfolge - zweimal gleich
  eq(JSON.stringify(rouletteSeq(6)), JSON.stringify(rouletteSeq(6)));
  eq(JSON.stringify(rouletteSeq(5)), '["walk","mouse","wasd","crosshair","walk"]');
  // Prüfungen der Einstellungen
  for (const bad of [{ bitsPerMinute: 0 }, { maxMinutes: 60 }, { noKeyword: 'x' }, { items: [{ id: 'walk', keyword: 'maus' }, { id: 'mouse', keyword: 'maus' }] }, { items: [{ id: 'nope', keyword: 'x1' }] }, { items: [{ id: 'walk', keyword: 'zwei worte' }] },
    { pot: { keyword: 'maus' } }, { custom: [{ actionId: '../x', keyword: 'aa' }] }, { maxPerStream: -1 }]) {
    let threw = false; try { normalizeBitsMenu({ ...BITS_MENU_DEFAULT, ...bad }); } catch { threw = true; }
    yes(threw, `ungültig: ${JSON.stringify(bad)}`);
  }
  // Jede Vorlage ist mit der CS2-Belegung gültig - je Abschnitt, auch als Runde und jede Eskalationsstufe
  const { compile } = await import('../src/steps.js');
  for (const id of ['walk', 'mouse', 'wasd', 'crosshair', 'buylock', 'escalate', 'roulette']) for (const part of [0, 2, 4, 7]) compile(menuAction(id, 60000, 5, 'de', { part, seq: ['mouse', 'wasd', 'crosshair', 'walk', 'mouse'] }).effect.steps, cfg.keys);
  for (const id of ['mouse', 'wasd', 'crosshair', 'buylock']) yes(menuAction(id, 60000, 2, 'de', { unit: 'round' }).effect.steps.includes('until_stop'), `${id} als Runde`);
  yes(/maus \(Maus invertiert, 100 Bits\/Min\.\)/.test(menuChatText(menu, 'de')) && /Gemeinschaftstopf/.test(menuChatText(menu, 'de')), menuChatText(menu, 'de'));
});
await t('Bits-Menü im Server: Cheer mit Stichwort läuft in Abschnitten, Tod unterbricht und der Rest läuft in der nächsten Runde weiter, Chaos zählt pro Minute', async () => {
  eq((await api('bitsmenu', { enabled: true, items: [{ id: 'walk', keyword: 'maus' }] })).status, 400, 'doppeltes Stichwort abgelehnt');
  const r = await api('bitsmenu', { enabled: true, bitsPerMinute: 100, maxMinutes: 5 });
  eq(r.json.bitsMenu.enabled, true);
  eq((await st()).bitsMenu.templates.wasd.title, 'WASD invertiert');
  await gsiPost('live');
  const n0 = events.length;
  mock.cheer({ bits: 200, user: 'Bitsfan', message: 'Cheer200 wasd' });
  await waitFor(() => events.slice(n0).some((e) => e.type === 'fx' && e.fx.type === 'alert' && /WASD invertiert · 2 Min\./.test(e.fx.title)), 5000, 'erster Abschnitt startet');
  // Mitten im ersten Abschnitt sterben -> Rest bleibt gut
  await sleep(200);
  await gsiPost('live', { health: 0 });
  await waitFor(async () => (await st()).state.queue.some((q) => q.user === 'Bitsfan'), 5000, 'Rest wartet vorne in der Warteliste');
  await sleep(1500);
  eq((await st()).state.current, null, 'solange nicht gespielt wird, läuft nichts');
  await gsiPost('live');
  await waitFor(() => events.slice(n0).some((e) => e.type === 'fx' && e.fx.type === 'alert' && /WASD invertiert · noch /.test(e.fx.title)), 6000, 'Rest läuft in der nächsten Runde weiter');
  // Zwischen zwei Abschnitten ist der Eintrag kurz weder aktiv noch in der Warteliste - deshalb auf den Verlauf warten.
  await waitFor(async () => (await st()).recent.some((x) => x.user_name === 'Bitsfan' && x.status === 'done'), 15000, 'alles abgelaufen');
  const rec = (await st()).recent.filter((x) => x.user_name === 'Bitsfan');
  eq(rec.length, 1, 'ein Eintrag im Verlauf, nicht einer je Abschnitt');
  eq(rec[0].status, 'done');
  // Zu wenig Bits: nichts
  const n1 = events.length;
  mock.cheer({ bits: 50, user: 'Kleinfan', message: 'Cheer50 maus' });
  await sleep(800);
  eq(events.slice(n1).some((e) => e.type === 'fx' && e.fx.type === 'alert'), false);
  await api('bitsmenu', { enabled: false });
});
await t('Bits-Menü erweitert: Abrechnung nach Runden, eigene Effekte, Gemeinschaftstopf, Herausforderung, Obergrenze pro Stream', async () => {
  const g = (phase, { health = 100, kills = 0 } = {}) => fetch(`${base}/gsi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    provider: { steamid: '765' }, auth: { token: cfg.server.gsiToken }, map: { name: 'de_mirage', mode: 'casual' }, round: { phase },
    player: { steamid: '765', activity: 'playing', state: { health }, match_stats: { kills }, weapons: { w0: { name: 'weapon_glock', type: 'Pistol', state: 'active' } } } }) });
  const before = (await st()).bitsMenu;
  const items = before.items.map((x) => (x.id === 'mouse' ? { ...x, enabled: true, unit: 'round', price: 100 } : x.id === 'challenge' ? { ...x, enabled: true, price: 100 } : x));
  let r = await api('bitsmenu', { enabled: true, items, custom: [{ actionId: 'jump_spam', keyword: 'hops', price: 100 }], challenge: { kills: 2, minutes: 5, weapon: 'pistol' },
    pot: { enabled: true, goal: 50, keyword: 'topf', effect: 'walk', minutes: 1 }, noKeyword: 'none', maxPerStream: 0 });
  eq(r.status, 200, JSON.stringify(r.json));
  await api('bits/credit/settings', { autoResume: false });
  const n0 = events.length;
  const alerts = () => events.slice(n0).filter((e) => e.type === 'fx' && e.fx.type === 'alert').map((e) => e.fx.title);
  const doneFor = (u) => waitFor(async () => (await st()).recent.some((x) => x.user_name === u && x.status === 'done'), 15000, `${u} fertig`);
  // 1) Zwei Runden "Maus invertiert": jede Runde zählt eine Einheit
  await g('live');
  mock.cheer({ bits: 200, user: 'Rundenfan', message: 'Cheer200 maus' });
  await waitFor(() => alerts().some((t) => /Maus invertiert · Runde 1\/2/.test(t)), 5000, 'Runde 1');
  const stage = (await st()).state.bitsStage;
  yes(stage.current?.user === 'Rundenfan' && stage.current.left === 2 && stage.current.total === 2 && stage.top?.name, `Bits-Bühne: ${JSON.stringify(stage)}`);
  yes(events.slice(n0).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.bits === 200), 'Alert kennt den Betrag');
  await sleep(300); await g('over');
  await waitFor(async () => (await st()).state.queue.some((q) => q.user === 'Rundenfan'), 4000, 'zweite Runde wartet');
  await g('live');
  await waitFor(() => alerts().some((t) => /Runde 2\/2/.test(t)), 5000, 'Runde 2');
  await sleep(300); await g('over'); await g('live');
  await doneFor('Rundenfan');
  // 2) Eigener Effekt aus dem Baukasten im Menü
  await g('live');
  mock.cheer({ bits: 100, user: 'Hopsfan', message: 'Cheer100 hops' });
  await doneFor('Hopsfan');
  // 3) Gemeinschaftstopf: Stichwort + zu kleiner Cheer füllen ihn, voll -> Effekt für alle
  await g('live');
  mock.cheer({ bits: 30, user: 'Topf1', message: 'Cheer30 topf' });
  await waitFor(async () => (await st()).state.bitsPot?.have === 30, 3000, 'Topf 30');
  mock.cheer({ bits: 25, user: 'Topf2', message: 'Cheer25 hallo' });
  await waitFor(async () => (await st()).state.bitsPot?.have === 5, 3000, 'Topf voll und Rest bleibt');
  yes(events.slice(n0).some((e) => e.type === 'fx' && e.fx.type === 'pot_full' && e.fx.names.includes('Topf1')), 'Topf-voll-Auftritt mit Namen');
  await doneFor('Community');
  // 4) Herausforderung: 2 Pistolen-Kills
  await g('live'); // Spielzustand frisch halten (sonst gilt CS2 als nicht verbunden)
  mock.cheer({ bits: 100, user: 'Challenger', message: 'Cheer100 challenge' });
  await waitFor(async () => (await st()).state.challenge?.goal === 2, 5000, 'Herausforderung läuft');
  await g('live', { kills: 1 }); await sleep(150); await g('live', { kills: 2 });
  await waitFor(async () => (await st()).state.challenge?.result === 'won', 5000, 'geschafft');
  await doneFor('Challenger');
  // 5) Obergrenze pro Stream: der Rest geht in den Topf
  await api('bitsmenu', { maxPerStream: 1, pot: { enabled: true, goal: 10000, keyword: 'topf', effect: 'walk', minutes: 1 } });
  const potBefore = (await st()).state.bitsPot.have;
  mock.cheer({ bits: 300, user: 'Grenzfan', message: 'Cheer300 maus' });
  await waitFor(async () => (await st()).state.bitsPot.have === potBefore + 200, 4000, 'Überschuss (2 von 3 Runden) im Topf');
  yes((await st()).state.queue.some((q) => q.user === 'Grenzfan') || (await st()).state.current?.user === 'Grenzfan', 'eine Runde läuft');
  await api('clear', {});
  for (const c of (await st()).state.bitsCredit) await api('bits/credit/drop', { id: c.id });
  // Aufräumen
  await api('bitsmenu', { enabled: before.enabled, items: before.items, custom: [], maxPerStream: 0, noKeyword: 'none', pot: before.pot, challenge: before.challenge });
  await api('bits/credit/settings', { autoResume: true });
  await gsiPost('live');
});
await t('Bits-Code: unbekannt oder gesperrt löst nie etwas anderes aus, die Bits stehen als offener Fall, dieselbe Nachricht zählt einmal', async () => {
  const bmWas = (await st()).bitsMenu.enabled;
  const open = async (u) => ((await st()).state.bitsCredit || []).filter((c) => c.user === u && c.kind === 'open');
  const ran = (u) => events.some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === u);
  try {
    await gsiPost('live');
    await api('bitsmenu', { enabled: false });
    mock.cheer({ bits: 500, user: 'FalscherCode', message: 'Cheer500 #gibtsnicht', messageId: 'cheer-offen-1' });
    const c = (await waitFor(async () => (await open('FalscherCode')).length && open('FalscherCode'), 4000, 'offener Fall'))[0];
    yes(c.bits === 500 && c.auto === false, JSON.stringify(c));
    mock.cheer({ bits: 500, user: 'FalscherCode', message: 'Cheer500 #gibtsnicht', messageId: 'cheer-offen-1' });
    // Bits-Menü an, Obergrenze erreicht, kein Topf: der bezahlte Rest verfällt nicht
    await api('bitsmenu', { enabled: true, maxPerStream: 1, pot: { enabled: false } });
    mock.cheer({ bits: 300, user: 'UeberGrenze', message: 'Cheer300 wasd', messageId: 'cheer-offen-2' });
    await waitFor(async () => (await open('UeberGrenze')).length === 1, 4000, 'Rest als offener Fall');
    await sleep(300);
    eq((await open('FalscherCode')).length, 1, 'dieselbe Nachricht nur einmal');
    yes(!ran('FalscherCode'), 'kein anderer Effekt');
    for (const x of [...await open('FalscherCode'), ...await open('UeberGrenze')]) yes((await api('bits/credit/drop', { id: x.id })).status === 200, 'geklärt');
  } finally {
    await api('bitsmenu', { enabled: bmWas, maxPerStream: 0, pot: { enabled: true } });
    await waitFor(async () => { const s = (await st()).state; return !s.current && !s.queue.length; }, 20000, 'Ruhe');
  }
});
await t('Bits-Guthaben: nichts Bezahltes geht verloren - Pause, Not-Aus und Neustart werden gutgeschrieben, Fortsetzen von Hand und automatisch', async () => {
  const credits = async () => (await st()).state.bitsCredit || [];
  const mine = async (u) => (await credits()).filter((c) => c.user === u);
  await gsiPost('live');
  const bmWas = (await st()).bitsMenu.enabled;
  await api('bitsmenu', { enabled: true });
  eq((await api('bits/credit/settings', { autoResume: false })).json.bitsCredit.autoResume, false);
  // 1) Cheer während Pause -> Guthaben (läuft von selbst weiter, sobald erlaubt)
  await api('pause', { paused: true });
  mock.cheer({ bits: 200, user: 'Guthaben1', message: 'Cheer200 wasd' });
  const c1 = (await waitFor(async () => (await mine('Guthaben1')).length && mine('Guthaben1'), 4000, 'Guthaben angelegt'))[0];
  eq(JSON.stringify([c1.kind, c1.remainingMs, c1.auto]), '["menu",120000,true]');
  yes(/WASD/i.test(c1.title), `Titel: ${c1.title}`);
  await api('pause', { paused: false });
  await sleep(500);
  eq((await mine('Guthaben1')).length, 1, 'ohne automatisches Fortsetzen bleibt es liegen');
  // 2) von Hand einreihen -> läuft und verschwindet
  eq((await api('bits/credit/resume', { id: c1.id })).status, 200);
  eq((await api('bits/credit/resume', { id: c1.id })).status, 409, 'zweimal geht nicht');
  await waitFor(async () => !(await mine('Guthaben1')).length && (await st()).recent.some((x) => x.user_name === 'Guthaben1' && x.status === 'done'), 15000, 'Guthaben gelaufen');
  // 3) Not-Aus mitten im Effekt -> Restzeit wartet auf den Streamer
  mock.cheer({ bits: 100, user: 'Guthaben2', message: 'Cheer100 shift' });
  await waitFor(async () => (await st()).state.current?.user === 'Guthaben2', 6000, 'läuft');
  await sleep(200);
  await api('panic', {});
  const c2 = (await waitFor(async () => (await mine('Guthaben2')).length && mine('Guthaben2'), 4000, 'Not-Aus -> Guthaben'))[0];
  yes(!c2.auto && c2.remainingMs > 2000 && c2.remainingMs < 60000, `Restzeit nach Not-Aus: ${JSON.stringify(c2)}`);
  await api('pause', { paused: false });
  eq((await api('bits/credit/drop', { id: c2.id })).status, 200);
  eq((await api('bits/credit/drop', { id: c2.id })).status, 404);
  eq((await mine('Guthaben2')).length, 0);
  // 4) automatisch fortsetzen, sobald der Stream läuft
  await api('bits/credit/settings', { autoResume: true });
  await api('pause', { paused: true });
  mock.cheer({ bits: 100, user: 'Guthaben3', message: 'Cheer100 maus' });
  await waitFor(async () => (await mine('Guthaben3')).length, 4000, 'Guthaben 3');
  await api('pause', { paused: false });
  mock.stream(true);
  await waitFor(async () => (await st()).recent.some((x) => x.user_name === 'Guthaben3' && x.status === 'done'), 20000, 'automatisch fortgesetzt und gelaufen');
  eq((await mine('Guthaben3')).length, 0);
  mock.stream(false);
  await api('bitsmenu', { enabled: bmWas });
  // 5) Neustart/Absturz: was in der Warteliste stand, wird Guthaben
  const db = openStatsDb(path.join(tmp, 'credit.db'));
  const id = db.creditAdd({ userId: 'u1', userName: 'X', kind: 'menu', effectId: 'walk', minutes: 2, remainingMs: 90000 });
  eq(db.creditList().length, 0, 'in der Warteliste ist es noch kein Guthaben');
  eq(db.creditRecoverPending('Neustart'), 1);
  eq(JSON.stringify(db.creditList().map((c) => [c.id, c.remainingMs, c.state, c.auto])), JSON.stringify([[id, 90000, 'credit', true]]));
  db.close();
  const dash = dashboardSource();
  yes(/id="creditCard"/.test(dash) && /bits\/credit\/resume/.test(dash), 'Guthaben im Dashboard');
});
await t('Bits-Vorrang: Bits sind als Nächstes dran, Kanalpunkte-Schutz nach 2 Bits und nach zu langer Wartezeit', async () => {
  await gsiPost('live');
  const bmWas = (await st()).bitsMenu.enabled;
  await api('bitsmenu', { enabled: true });
  await api('bits/credit/settings', { autoResume: false });
  eq((await api('queuepolicy', { maxQueue: 10, queueWaitSec: 0, bitsPriority: { enabled: true, maxInRow: 2, maxWaitSec: 1800 } })).status, 200);
  eq((await api('queuepolicy', { bitsPriority: { maxInRow: 0 } })).status, 400, 'ungültige Anzahl abgelehnt');
  // Ein Kanalpunkte-Effekt läuft zuerst: setzt die Bits-Folge zurück.
  const p0 = await redeemFree('Feuerpause', 'VorrangP0');
  await done(p0, 'FULFILLED');
  await gsiPost('freezetime'); // keine laufende Runde: alles wartet
  await sleep(300);
  await redeemFree('WASD invertiert', 'VorrangP1');
  await redeemFree('Pistol Only', 'VorrangP2');
  for (const u of ['VorrangB1', 'VorrangB2', 'VorrangB3']) { mock.cheer({ bits: 100, user: u, message: 'Cheer100 shift' }); await sleep(150); }
  const order = async () => (await st()).state.queue.map((q) => q.user).filter((u) => u.startsWith('Vorrang'));
  await waitFor(async () => (await order()).length === 5, 6000, 'alle fünf in der Warteliste');
  eq((await order()).join(','), 'VorrangB1,VorrangB2,VorrangP1,VorrangB3,VorrangP2', 'Bits zuerst, nach 2 Bits ein Kanalpunkte-Effekt');
  yes((await st()).state.queue.filter((q) => q.user.startsWith('VorrangB')).every((q) => q.bits), 'Bits-Einträge sind markiert');
  // Zu lange gewartet (30 s x 0,02 = 0,6 s): Kanalpunkte rücken nach vorne
  await api('queuepolicy', { bitsPriority: { maxWaitSec: 30 } });
  await waitFor(async () => (await order()).join(',') === 'VorrangP1,VorrangP2,VorrangB1,VorrangB2,VorrangB3', 4000, 'überfällige Kanalpunkte zuerst');
  // Ausgeschaltet: wieder der Reihe nach wie eingegangen (bestehende Reihenfolge bleibt)
  await api('queuepolicy', { bitsPriority: { enabled: false, maxWaitSec: 180 } });
  await api('clear', {});
  await sleep(300);
  for (const c of (await st()).state.bitsCredit.filter((x) => x.user.startsWith('VorrangB'))) await api('bits/credit/drop', { id: c.id });
  await api('queuepolicy', { bitsPriority: { enabled: true } });
  await api('bitsmenu', { enabled: bmWas });
  await api('bits/credit/settings', { autoResume: true });
  await gsiPost('live');
  const ovl = fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8');
  yes(/bits-badge/.test(ovl), 'Overlay markiert Bits-Einträge');
});
await t('Szenen: Vorwarnung, Hauptteil, Nachwirkung und garantiertes Aufräumen; Abbruch in der Warnung erstattet; nur gültige Teile', async () => {
  await gsiPost('live');
  const upd = (id, scene) => api('action/update', { id, scene });
  // Prüfungen: unbekannter Teil, Sondereffekt, sich selbst, zu lange Warnung
  eq((await upd('duck_spam', { after: 'gibtsnicht' })).status, 400, 'unbekannter Teil');
  eq((await upd('duck_spam', { after: 'curse' })).status, 400, 'Sondereffekt als Teil');
  eq((await upd('duck_spam', { cleanup: 'duck_spam' })).status, 400, 'sich selbst');
  eq((await upd('duck_spam', { warnSec: 99 })).status, 400, 'Warnung über 30 s');
  eq((await upd('duck_spam', { warnSec: 3, warnText: 'Gleich wird geduckt!', after: 'jump_spam', afterDelaySec: 1, cleanup: 'scoreboard_block' })).status, 200);
  eq((await upd('jump_spam', { warnSec: 2 })).status, 400, 'Teil einer Szene kann selbst keine Szene werden');
  const info = (await st()).actions.find((a) => a.id === 'duck_spam');
  eq(JSON.stringify(info.scene), JSON.stringify({ warnSec: 3, warnText: 'Gleich wird geduckt!', after: 'jump_spam', afterDelaySec: 1, cleanup: 'scoreboard_block' }));
  yes(/Szene: 3 s Vorwarnung, Nachwirkung, Aufräumen/.test(info.describe), info.describe);

  // Ganzer Ablauf
  const from = events.length;
  const id = await redeemFree('Ducken-Spam', 'SzeneA');
  await done(id);
  const fx = events.slice(from).filter((e) => e.type === 'fx').map((e) => e.fx);
  const warn = fx.find((f) => f.type === 'scene_warn');
  yes(warn && warn.text === 'Gleich wird geduckt!' && warn.seconds === 3 && warn.user === 'SzeneA', 'Vorwarnung im Overlay');
  yes(fx.some((f) => f.type === 'scene_after' && f.part === 'Sprung-Spam'), 'Nachwirkung im Overlay');
  const row = (await st()).recent.find((r) => r.user_name === 'SzeneA' && r.action_id === 'duck_spam');
  const steps = (await api('redemption/timeline', { id: row.id })).json.events.map((e) => e.step);
  const order = ['scene_warn', 'running', 'scene_after', 'scene_cleanup', 'done'];
  yes(order.every((k) => steps.includes(k)), `Schritte: ${steps}`);
  yes(steps.indexOf('scene_warn') < steps.indexOf('scene_after') && steps.indexOf('scene_after') < steps.indexOf('scene_cleanup') && steps.indexOf('scene_cleanup') < steps.indexOf('done'), `Reihenfolge: ${steps}`);

  // Überspringen in der Vorwarnung: nichts läuft, Punkte zurück; das Aufräumen läuft trotzdem nicht (Hauptteil nie gestartet)
  eq((await upd('crosshair_hide', { warnSec: 30, cleanup: 'scoreboard_block' })).status, 200);
  const from2 = events.length;
  const id2 = await redeemFree('Crosshair unsichtbar', 'SzeneB');
  await waitFor(() => events.slice(from2).some((e) => e.type === 'fx' && e.fx.type === 'scene_warn' && e.fx.user === 'SzeneB'), 6000, 'Vorwarnung');
  await api('skip', {});
  await done(id2, 'CANCELED');
  eq(await reasonOf('crosshair_hide'), 'Szene in der Vorwarnung abgebrochen');

  // Gelöschter Teil: der Verweis fällt weg, die Szene bleibt
  const copy = (await api('action/copy', { id: 'scoreboard_block' })).json.id;
  yes(copy, 'Kopie angelegt');
  eq((await upd('crosshair_hide', { warnSec: 30, cleanup: copy })).status, 200);
  eq((await api('action/delete', { id: copy })).status, 200);
  eq(JSON.stringify((await st()).actions.find((a) => a.id === 'crosshair_hide').scene), JSON.stringify({ warnSec: 30 }));

  // Aufräumen
  for (const a of ['duck_spam', 'crosshair_hide']) eq((await upd(a, null)).status, 200);
  eq((await st()).actions.find((a) => a.id === 'duck_spam').scene, null);
});
await t('Spielmodus-Sperre: in Competitive laufen keine Effekte, Kanalpunkte zurück, Bits gutgeschrieben; Casual läuft normal', async () => {
  const gsiMode = (mode) => fetch(`${base}/gsi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    provider: { steamid: '765' }, auth: { token: cfg.server.gsiToken }, map: { name: 'de_mirage', mode }, round: { phase: 'live' },
    player: { steamid: '765', activity: 'playing', state: { health: 100 }, weapons: { w0: { name: 'weapon_knife', type: 'Knife', state: 'active' } } } }) });
  const s0 = await st();
  eq(JSON.stringify(s0.modeLock.blocked), '["competitive","scrimcomp2v2","premier"]', 'Standard: Competitive, Wingman, Premier gesperrt');
  yes(s0.modeLock.enabled && s0.modeLock.modes.includes('deathmatch'));
  eq((await api('modelock', { blocked: ['Comp etitive'] })).status, 400, 'Unsinn abgelehnt');
  await gsiMode('competitive');
  await waitFor(async () => (await st()).state.game.blockedMode === 'competitive', 3000, 'gesperrt erkannt');
  // Kanalpunkte: sofort erstattet mit klarem Grund (ein noch laufender Cooldown wird abgewartet)
  await waitFor(async () => {
    const id = redeem('Kein Zoom', 'ModusP');
    await done(id, 'CANCELED');
    return (await st()).recent.some((x) => x.user_name === 'ModusP' && /Spielmodus/.test(x.reason || ''));
  }, 30000, 'Kanalpunkte mit Grund Spielmodus erstattet');
  const bmWas = (await st()).bitsMenu.enabled;
  await api('bitsmenu', { enabled: true });
  mock.cheer({ bits: 100, user: 'ModusB', message: 'Cheer100 shift' });
  await waitFor(async () => (await st()).state.bitsCredit.some((c) => c.user === 'ModusB' && /Spielmodus/.test(c.reason)), 5000, 'Bits gutgeschrieben');
  // Sperre aus -> läuft in Competitive
  await api('modelock', { enabled: false });
  eq((await st()).state.game.blockedMode, null);
  await api('modelock', { enabled: true });
  await gsiMode('casual');
  await waitFor(async () => (await st()).state.game.blockedMode === null, 3000, 'Casual frei');
  const c = (await st()).state.bitsCredit.find((x) => x.user === 'ModusB');
  await api('bits/credit/resume', { id: c.id });
  await waitFor(async () => (await st()).recent.some((x) => x.user_name === 'ModusB' && x.status === 'done'), 15000, 'läuft in Casual');
  await api('bitsmenu', { enabled: bmWas });
  await gsiPost('live');
});
await t('Zuschauer: sperren (Kanalpunkte zurück, Bits als Guthaben) und Daten löschen', async () => {
  await gsiPost('live');
  // Einen Zuschauer bekannt machen
  const id1 = await redeemFree('Sprung-Spam', 'Sperrkandidat');
  await done(id1, 'FULFILLED');
  let r = (await api('viewers?q=sperrkand')).json;
  const v = r.viewers.find((x) => x.name === 'Sperrkandidat');
  yes(v && v.count >= 1 && !v.blocked, `Suche findet ihn: ${JSON.stringify(r)}`);
  eq((await api('viewers/block', { id: 'anon', blocked: true })).status, 400);
  eq((await api('viewers/block', { id: v.id, name: v.name, blocked: true })).status, 200);
  r = (await api('viewers?q=')).json;
  yes(r.blocked.some((x) => x.id === v.id) && r.viewers.find((x) => x.id === v.id)?.blocked, 'steht auf der Sperrliste');
  // Kanalpunkte: sofort zurück
  const id2 = redeem('Ducken-Spam', 'Sperrkandidat');
  await done(id2, 'CANCELED');
  yes((await st()).recent.some((x) => x.user_name === 'Sperrkandidat' && x.reason === 'Zuschauer ist gesperrt'), 'Grund gesperrt');
  // Bits: landen als Guthaben beim Streamer
  const bmWas = (await st()).bitsMenu.enabled;
  await api('bitsmenu', { enabled: true });
  mock.cheer({ bits: 100, user: 'Sperrkandidat', userId: v.id, message: 'Cheer100 shift' });
  await waitFor(async () => (await st()).state.bitsCredit.some((c) => c.user === 'Sperrkandidat' && !c.auto), 4000, 'Bits als Guthaben');
  await api('bitsmenu', { enabled: bmWas });
  // Daten löschen
  eq((await api('viewers/delete', { id: v.id })).status, 200);
  r = (await api('viewers?q=sperrkand')).json;
  eq(r.viewers.length, 0, 'nichts mehr gespeichert');
  yes(!(await st()).state.bitsCredit.some((c) => c.user === 'Sperrkandidat'), 'Guthaben weg');
  yes(!(await st()).recent.some((x) => x.user_name === 'Sperrkandidat'), 'Verlauf weg');
  await api('viewers/block', { id: v.id, blocked: false });
  eq((await api('viewers?q=')).json.blocked.length, 0);
});
await t('Twitch-Login verschlüsselt speichern: alte Datei wird umgestellt, fremde Datei gilt als abgemeldet', async () => {
  const dir = path.join(tmp, 'tokcrypt');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'tokens.json');
  fs.writeFileSync(f, JSON.stringify({ accessToken: 'GEHEIM_AT', refreshToken: 'GEHEIM_RT', expiresAt: 1 }));
  const code = "import('./src/config.js').then((m) => process.stdout.write(JSON.stringify(m.loadTokens())))";
  let r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', code], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, UCC_DATA_DIR: dir, UCC_TEST_TOKEN_CRYPT: '1' } });
  eq(JSON.parse(r.stdout).refreshToken, 'GEHEIM_RT', r.stderr);
  const text = fs.readFileSync(f, 'utf8');
  yes(/"protected"/.test(text) && !text.includes('GEHEIM'), 'Datei ist danach verschlüsselt');
  r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', code], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, UCC_DATA_DIR: dir, UCC_TEST_TOKEN_CRYPT: '1' } });
  eq(JSON.parse(r.stdout).accessToken, 'GEHEIM_AT', 'wieder lesbar');
  // Ohne den passenden Schlüssel (anderer PC / anderes Konto): kein Absturz, nur abgemeldet
  r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '-e', code], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, UCC_DATA_DIR: dir, UCC_TEST_TOKEN_CRYPT: '0' } });
  eq(r.stdout, 'null', r.stderr);
});
await t('Baukasten: neue Bausteine, zufällig einer, Wiederholen, bis Rundenende, Klartext, vorhandener Effekt mit Länge', async () => {
  const B = await import('../src/effect-builder.js');
  const { compile } = await import('../src/steps.js');
  const keys = cfg.keys;
  const ok = (spec, ctx = { profile: 'cs2' }) => { const r = B.buildEffect(spec, ctx); for (const l of r.effect.variants || [r.effect.steps]) compile(l, keys, { critical: cfg.input?.criticalKeys || [] }); return r; };
  for (const mode of ['fire', 'zoom', 'mouseinv', 'xhhide', 'xhbig']) {
    const r = ok({ blocks: [{ mode, ms: 4000 }] });
    yes(r.effect.steps.some((l) => l.startsWith('oncleanup')), `${mode}: räumt auch beim Abbruch auf`);
  }
  let r = ok({ blocks: [{ mode: 'block', key: 'jump', ms: 3000 }, { mode: 'xhhide', round: true }] });
  eq(r.effect.steps.at(-2), 'until_stop', 'bis Rundenende am Ende');
  let err = (() => { try { B.buildEffect({ blocks: [{ mode: 'xhhide', round: true }, { mode: 'block', key: 'jump' }] }, { profile: 'cs2' }); } catch (e) { return e.message; } })();
  yes(/letzten/.test(err || ''), `bis Rundenende nur am Ende: ${err}`);
  err = (() => { try { B.buildEffect({ blocks: [{ mode: 'hold', key: 'duck', round: true }] }, {}); } catch (e) { return e.message; } })();
  yes(/kann nicht bis Rundenende/.test(err || ''), err);
  r = ok({ blocks: [{ mode: 'block', key: 'jump', ms: 2000 }, { mode: 'hold', key: 'duck', ms: 2000 }], order: 'random' });
  eq(r.effect.variants.length, 2, 'zufällig einer = zwei Abläufe');
  r = ok({ blocks: [{ mode: 'block', key: 'jump', ms: 2000 }], repeat: 3 });
  eq(r.effect.steps[0], 'repeat 3');
  err = (() => { try { B.buildEffect({ blocks: [{ mode: 'block', key: 'jump', ms: 40000 }], repeat: 3 }, {}); } catch (e) { return e.message; } })();
  yes(/maximal 90 s/.test(err || ''), `Gesamtdauer begrenzt: ${err}`);
  // vorhandener Effekt, auf 50 % gekürzt
  const actions = new Map([['x', { id: 'x', title: 'Testeffekt', requires: ['live'], effect: { steps: ['release @jump', 'block @jump', 'wait 10000', 'unblock'] } }]]);
  r = ok({ blocks: [{ mode: 'original', from: 'x', scale: 0.5 }] }, { actions });
  yes(r.effect.steps.includes('wait 5000'), 'Länge halbiert');
  eq(B.describeSpec({ blocks: [{ mode: 'block', key: 'jump', ms: 3000 }, { mode: 'original', from: 'x', scale: 0.5 }], repeat: 2 }, { actions }), 'Springen ist 3 Sek. lang gesperrt, danach „Testeffekt“ (50 %) - das Ganze 2-mal.');
  eq(B.describeSpec({ blocks: [{ mode: 'xhhide', round: true }, { mode: 'mouseinv', ms: 5000 }], order: 'random' }, {}, 'en'), 'Randomly one of: no crosshair until the round ends or the mouse is inverted for 5 s.');
  yes(/gesperrt/.test(B.describeSteps(['release @jump', 'block @jump', 'wait 5000', 'unblock'])), 'mitgelieferte Abläufe in Klartext');
  // Fremde Felder im Bauplan werden verworfen (er wird gespeichert und wieder angezeigt)
  eq(JSON.stringify(B.normalizeSpec({ blocks: [{ mode: 'block', key: 'jump', ms: 1000, evil: '<script>' }] }).blocks[0]), '{"mode":"block","key":"jump","ms":1000}');
});
await t('Effekte bearbeiten: Name, Texte, Farbe, Cooldown, Ablauf; Kopie; Original wiederherstellen; Teilen und Importieren', async () => {
  const s0 = await st();
  const a0 = s0.actions.find((a) => a.id === 'jump_spam');
  yes(a0 && a0.describe && !a0.custom && !a0.builder, `Klartext für mitgelieferte Effekte: ${a0?.describe}`);
  // Vorschau
  let pv = (await api('builder/preview', { builder: { blocks: [{ mode: 'original', from: 'jump_spam', scale: 1 }, { mode: 'xhbig', ms: 4000 }] }, self: { id: 'jump_spam', kind: 'points' } })).json;
  yes(pv.ok && /Fadenkreuz/.test(pv.text) && pv.ms > 4000, JSON.stringify(pv));
  pv = (await api('builder/preview', { builder: { blocks: [{ mode: 'block', key: 'LWin' }] } })).json;
  yes(!pv.ok && /Taste/.test(pv.error), 'unbekannte Taste abgelehnt');
  // bearbeiten
  let r = await api('action/update', { id: 'jump_spam', title: 'Hüpfburg', prompt: 'Lass mich hüpfen', flavor: 'Hüpf, hüpf!', color: '#00FF88', cooldownSec: 7, onDeath: 'continue', phase: 'any',
    builder: { blocks: [{ mode: 'original', from: 'jump_spam', scale: 0.5 }, { mode: 'xhbig', ms: 3000 }] } });
  eq(r.status, 200, JSON.stringify(r.json));
  let a = (await st()).actions.find((x) => x.id === 'jump_spam');
  eq(JSON.stringify([a.title, a.prompt, a.flavor, a.color, a.cooldownSec, a.onDeath, a.phase]), '["Hüpfburg","Lass mich hüpfen","Hüpf, hüpf!","#00FF88",7,"continue","any"]');
  yes(a.builder?.blocks?.length === 2 && /Fadenkreuz/.test(a.describe), `Ablauf gespeichert: ${a.describe}`);
  // Nochmal speichern mit demselben Bauplan: der Ablauf wächst nicht (Selbstbezug nutzt das Original)
  const len1 = a.describe.length;
  await api('action/update', { id: 'jump_spam', builder: a.builder });
  eq((await st()).actions.find((x) => x.id === 'jump_spam').describe.length, len1, 'kein Wachsen bei Selbstbezug');
  yes(mock.st.rewards.find((x) => x.title === 'Hüpfburg' && x.background_color === '#00FF88' && x.global_cooldown_seconds === 7), 'Twitch-Belohnung mit umbenannt, Farbe und Cooldown');
  eq((await api('action/update', { id: 'jump_spam', title: 'x'.repeat(46) })).status, 400);
  eq((await api('action/update', { id: 'jump_spam', color: 'rot' })).status, 400, 'ungültige Farbe');
  // Kopie: aus, eindeutiger Name, gleicher Ablauf
  r = await api('action/copy', { id: 'jump_spam' });
  eq(r.status, 200);
  const copy = (await st()).actions.find((x) => x.id === r.json.id);
  yes(copy.custom && !copy.enabled && copy.title === 'Hüpfburg (Kopie)', JSON.stringify(copy));
  eq((await api('action/copy', { id: 'jump_spam' })).json.title, 'Hüpfburg (Kopie 2)');
  // Teilen + Importieren
  const ex = (await api('action/export', { kind: 'points', id: copy.id })).json.data;
  eq(ex.format, 'chaoscore-effect');
  let im = await api('action/import', { kind: 'points', data: ex });
  yes(im.status === 200 && !im.json.committed && /Fadenkreuz/.test(im.json.describe), JSON.stringify(im.json));
  im = await api('action/import', { kind: 'points', data: ex, commit: true });
  const imp = (await st()).actions.find((x) => x.id === im.json.id);
  yes(imp && !imp.enabled && imp.custom, 'importiert und zunächst aus');
  // Gefährliche Datei: rohe Windows-Taste, unbekanntes Feld, falsches Format
  const bad = structuredClone(ex); bad.action.effect = { steps: ['press LWin'] };
  yes(/nicht übernommen/.test((await api('action/import', { kind: 'points', data: bad })).json.error || ''), 'rohe kritische Taste abgelehnt');
  const bad2 = structuredClone(ex); bad2.action.access = 'everyone'; bad2.action.hack = 1;
  eq((await api('action/import', { kind: 'points', data: bad2 })).status, 400);
  eq((await api('action/import', { kind: 'bits', data: ex })).status, 400, 'falsche Art');
  // Original wiederherstellen
  eq((await api('action/restore', { id: copy.id })).status, 400, 'eigene Aktion hat kein Original');
  eq((await api('action/restore', { id: 'jump_spam' })).status, 200);
  a = (await st()).actions.find((x) => x.id === 'jump_spam');
  yes(a.title !== 'Hüpfburg' && !a.color && a.cooldownSec === null && !a.builder && a.phase === 'live' && a.onDeath === 'stop', JSON.stringify(a));
  // Erfolg: erste Einlösung eines eigenen Effekts
  await api('action', { id: copy.id, enabled: true });
  await gsiPost('live');
  const mid = await redeemFree('Hüpfburg (Kopie)', 'Erfolgsfan');
  await done(mid, 'FULFILLED');
  await waitFor(async () => (await st()).state.milestones.some((m) => m.id === copy.id && m.n === 1), 4000, 'Erfolg gemeldet');
  // Aufräumen
  for (const id of [copy.id, imp.id, ...(await st()).actions.filter((x) => /Hüpfburg \(Kopie/.test(x.title)).map((x) => x.id)]) await api('action/delete', { id });
  // Testlauf eines noch nicht gespeicherten Effekts
  eq((await api('builder/test', { builder: { blocks: [{ mode: 'block', key: 'jump', ms: 1000 }, { mode: 'hold', key: 'duck', ms: 1000 }], order: 'random' }, title: 'Probe' })).status, 200);
  await waitFor(async () => (await st()).recent.length >= 0 && !(await st()).state.queue.some((q) => q.title === 'Probe'), 8000, 'Testlauf durch');
  const dash = dashboardSource();
  yes(/id="fxDlg"/.test(dash) && /builder\/preview/.test(dash) && /action\/import/.test(dash), 'Editor im Dashboard');
});
await t('Highlight-Titel: 1.000 Momente ohne Doppel, je mindestens zwei echte Fakten, Anfänge wechseln', async () => {
  const { TitleMaker } = await import('../src/highlight-titles.js');
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const users = ['NeonNacho', 'Kekskruemel', 'Folterknecht', 'zed', 'sven', 'alice', 'bob', 'Hopsfan', 'Pixelpirat', 'Kaffeekatze', 'Schattenwolf', 'Lumi'];
  const effects = ['WASD invertiert', 'Maus invertiert', 'Nur Schleichen', 'Fadenkreuz riesig', 'Pistol Only', 'Messer-Zeit', 'Feuerpause', 'Chaos-Eskalation'];
  for (const [locale, tone] of [['de', 'frech'], ['de', 'episch'], ['de', 'trocken'], ['en', 'frech']]) {
    const tm = new TitleMaker({ locale, tone, rand });
    const seen = new Set(); let few = 0;
    const starts = new Map();
    for (let i = 0; i < 1000; i++) {
      const m = { type: pick(['chaos_death', 'chaos_death', 'clutch', 'bits_big', 'streak', 'challenge', 'pot']), user: pick(users), effect: pick(effects), secs: 1 + Math.floor(rand() * 50),
        kills: 2 + Math.floor(rand() * 4), bits: pick([500, 1000]), round: 1 + Math.floor(rand() * 24), map: 'de_mirage', goal: 3, minutes: 5, result: rand() < 0.5 ? 'won' : 'lost', streamTime: `1:${String(i % 60).padStart(2, '0')}:00` };
      const title = tm.make(m);
      yes(!seen.has(title.toLowerCase()), `doppelt: ${title}`);
      seen.add(title.toLowerCase());
      yes(title.length <= 140, 'höchstens 140 Zeichen (Twitch-Marker)');
      const facts = [m.user, m.effect, String(m.secs), String(m.kills), String(m.bits), String(m.round), 'Mirage', `${m.minutes} `, m.streamTime].filter((f) => title.toLowerCase().includes(f.toLowerCase()));
      if (facts.length < 2) few++;
      const st2 = title.toLowerCase().split(' ').slice(0, 2).join(' ');
      starts.set(st2, (starts.get(st2) || 0) + 1);
    }
    eq(few, 0, `${locale}/${tone}: jeder Titel hat mindestens zwei Fakten`);
    yes(Math.max(...starts.values()) < 100, `${locale}/${tone}: kein Anfang in mehr als 10 % der Titel`);
  }
});
await t('Highlight-Punkte 2.1: 3/4/5 Kills = 3/4/6, schnelle Kills +1, Auto-Fluch-Tode nur wenn eingeschaltet', async () => {
  const { score, Highlights, normalizeHighlights } = await import('../src/highlights.js');
  eq([3, 4, 5].map((kills) => score({ type: 'streak', kills })).join(), '3,4,6');
  eq([3, 4, 5].map((kills) => score({ type: 'streak', kills, fast: true })).join(), '4,5,7');
  eq(score({ type: 'chaos_death' }), 3); eq(score({ type: 'chaos_death', system: true }), 2);
  const cfgOff = { highlights: normalizeHighlights({}) };
  eq(cfgOff.highlights.autoCurse, false, 'Auto-Fluch zählt ab Werk nicht');
  const added = [];
  const h = new Highlights({ cfg: cfgOff, db: { highlightAdd() {}, highlightList: () => [] }, twitch: { hasScope: () => false }, gsi: { get: () => ({}) }, logger: { info() {}, warn() {} } });
  h.flushNow = () => { if (h.group) added.push(...h.group.moments); h.group = null; };
  h.add({ type: 'chaos_death', system: true, effect: 'Fluch' }); h.flushNow();
  eq(added.length, 0, 'aus: Auto-Fluch-Tod wird ignoriert');
  cfgOff.highlights = normalizeHighlights({ autoCurse: true });
  h.add({ type: 'chaos_death', system: true, effect: 'Fluch' }); h.flushNow();
  eq(added.length, 1, 'an: zählt');
  eq(added[0].score, 2);
  h.close?.();
});

await t('Clip-Automatik bereit? Prüfliste je Glied, beim Live-Gehen genau eine Warnung', async () => {
  const { Highlights, normalizeHighlights } = await import('../src/highlights.js');
  const { normalizeLocalClips } = await import('../src/local-clips.js');
  const warns = [];
  const obs = { status: 'error', replayActive: null };
  const cfgR = { highlights: normalizeHighlights({}), localClips: normalizeLocalClips({ enabled: false }) };
  const scopes = new Set(['clips:edit']);
  const h = new Highlights({ cfg: cfgR, db: { highlightAdd() {}, highlightList: () => [] }, twitch: { hasScope: (x) => scopes.has(x), getStream: async () => null }, gsi: { get: () => ({}) }, logger: { info() {}, warn: (m) => warns.push(m) }, localClips: { obs, ready: () => false } });
  let r = h.readiness();
  eq(r.problems.join(), 'scopes', 'Marker-Recht fehlt');
  eq(r.items.find((i) => i.id === 'local').ok, false, 'lokale Clips aus wird angezeigt (kein Pflicht-Glied)');
  scopes.add('channel:manage:broadcast');
  cfgR.localClips = normalizeLocalClips({ enabled: true });
  r = h.readiness();
  eq(r.problems.join(), 'obs', 'OBS zu: nur OBS fehlt, Puffer nicht prüfbar');
  eq(r.items.find((i) => i.id === 'replay').ok, null);
  await h.setLive(true);
  eq(warns.length, 1, 'genau eine Warnung beim Live-Gehen');
  yes(/OBS nicht verbunden/.test(warns[0]), warns[0]);
  eq(h.readiness().live, true);
  Object.assign(obs, { status: 'connected', replayActive: false });
  eq(h.readiness().problems.join(), 'replay', 'Puffer aus');
  obs.replayActive = true;
  h.extraReadiness = () => [{ id: 'upload_youtube', ok: false, need: true }];
  eq(h.readiness().problems.join(), 'upload_youtube', 'Uploads hängen sich an die Prüfliste');
  h.extraReadiness = null;
  eq(h.readiness().problems.length, 0, 'alles bereit');
  await h.setLive(false); await h.setLive(true);
  eq(warns.length, 1, 'alles bereit: keine Warnung');
  h.close?.();
  // Server: Prüfliste steckt im Zustand fürs Cockpit
  const c = (await st()).state.clips;
  yes(c && Array.isArray(c.items) && Array.isArray(c.problems), JSON.stringify(c));
});

await t('Highlights: Momente zusammenfassen, Punkte, Marker und Clip im laufenden Stream, Liste mit VOD-Zeit, Export, Stream-Infos', async () => {
  // Einheit: Zusammenfassen und Schwellen (ohne Server)
  const { Highlights, normalizeHighlights } = await import('../src/highlights.js');
  const hdb = openStatsDb(path.join(tmp, 'hl.db'));
  const calls = [];
  const fakeTw = { hasScope: () => true, getStream: async () => ({ started_at: new Date(Date.now() - 600000).toISOString() }), createMarker: async (d) => { calls.push(['marker', d]); return { id: 'm1' }; }, createClip: async () => { calls.push(['clip']); return { id: 'c1', edit_url: 'https://clips.twitch.tv/c1/edit' }; }, getClip: async () => ({ url: 'https://clips.twitch.tv/c1' }) };
  const hcfg = { highlights: normalizeHighlights({}) };
  const h = new Highlights({ cfg: hcfg, db: hdb, twitch: fakeTw, gsi: { get: () => ({ round: 7, map: 'de_inferno' }) }, logger: { info() {}, warn() {} }, clipDelayMs: 10 });
  await h.setLive(true);
  h.add({ type: 'raid', user: 'Raidfreund' }); // 2 Punkte - allein kein Marker
  await h.flushNow();
  eq(calls.length, 0, 'schwacher Moment: kein Marker');
  eq(hdb.highlightList().length, 1, 'aber in der Liste');
  h.add({ type: 'chaos_death', user: 'NeonNacho', effect: 'WASD invertiert', secs: 4 });
  h.add({ type: 'clutch', user: 'NeonNacho', effect: 'WASD invertiert', kills: 2 });
  h.add({ type: 'clutch', user: 'NeonNacho', effect: 'WASD invertiert', kills: 3 }); // ersetzt den 2er
  await h.flushNow();
  const last = hdb.highlightList()[0];
  eq(last.score, 6, 'Clutch 5 + 1 für den zweiten Moment');
  yes(/NeonNacho|WASD/.test(last.title) && last.offsetSec >= 590, `Titel mit Fakten und VOD-Zeit: ${last.title} @ ${last.offsetSec}`);
  eq(calls.filter((c) => c[0] === 'marker').length, 1, 'ein Marker für die zusammengefassten Momente');
  await sleep(400);
  eq(calls.filter((c) => c[0] === 'clip').length, 1, 'ab 4 Punkten ein Clip');
  // Abstand zwischen Markern: ein schwächerer Moment kurz danach bekommt keinen Marker
  h.add({ type: 'chaos_death', user: 'zed', effect: 'Feuerpause', secs: 9 });
  await h.flushNow();
  eq(calls.filter((c) => c[0] === 'marker').length, 1, 'kein zweiter Marker innerhalb von 2 Minuten bei schwächerem Moment');
  const csv = h.exportText('csv');
  yes(/^Datum;VOD;Punkte;Titel;Clip/.test(csv) && csv.split('\r\n').length === 4, csv);
  h.close(); hdb.close();

  // Server: Marker und Clip landen bei Twitch, Liste und Export im Dashboard
  mock.stream(true);
  await waitFor(async () => (await api('highlights')).json.live, 4000, 'Stream läuft');
  const before = (mock.st.markers || []).length;
  const bmWas = (await st()).bitsMenu.enabled;
  await api('bitsmenu', { enabled: true });
  await gsiPost('live');
  mock.cheer({ bits: 1000, user: 'Großzahler', message: 'Cheer1000 wasd' });
  await waitFor(() => (mock.st.markers || []).length > before, 6000, 'Marker bei Twitch');
  yes(/Großzahler/.test(mock.st.markers.at(-1)) && /1000/.test(mock.st.markers.at(-1)), mock.st.markers.at(-1));
  await waitFor(() => (mock.st.clips || 0) > 0, 4000, 'Clip bei Twitch');
  { const cr = mock.st.clipReqs.at(-1); yes(/Großzahler/.test(cr.title || '') && cr.duration === '30', `Twitch-Clip ohne Titel/Länge: ${JSON.stringify(cr)}`); }
  const hl = (await api('highlights')).json;
  yes(hl.scopes.markers && hl.scopes.clips && hl.list[0].vod && hl.list[0].title.includes('Großzahler'), JSON.stringify(hl.list[0]));
  const chk = (await api('highlights/check', {})).json;
  eq(JSON.stringify([chk.markers, chk.clips, chk.vods, chk.live]), '[true,true,true,true]');
  const ex = await fetch(`${base}/api/highlights/export?format=txt`, { headers: { 'x-admin-token': cfg.server.adminToken } });
  yes(ex.ok && (await ex.text()).includes('Großzahler'), 'Export');
  eq((await fetch(`${base}/api/highlights/export`)).status, 401, 'Export nur mit Token');
  eq((await api('highlights/settings', { tone: 'episch', minScore: 9 })).json.settings.minScore, 3, 'ungültige Punkte -> Standard');
  // Eigene Titel-Bausteine + Vorschau
  eq((await api('highlights/settings', { customTitles: [{ type: 'chaos_death', text: '{user} und {foo}' }] })).status, 400, 'unbekannter Platzhalter');
  const own = (await api('highlights/settings', { customTitles: [{ type: 'chaos_death', text: 'EIGEN: {user} killt mich mit {effect}' }, { type: 'chaos_death', text: 'EIGEN: {user} killt mich mit {effect}' }, { type: 'nix', text: 'weg' }] })).json.settings.customTitles;
  eq(own.length, 1, 'doppelt/ungültig gefiltert');
  let ownSeen = false;
  for (let i = 0; i < 8 && !ownSeen; i++) ownSeen = (await api('highlights/preview', {})).json.titles.some((x) => x.title.startsWith('EIGEN: Lena'));
  yes(ownSeen, 'eigener Baustein erscheint in der Vorschau');
  eq((await api('highlights/preview', { customTitles: [{ type: 'any', text: '{x}' }] })).status, 400);
  await api('highlights/settings', { customTitles: [] });
  // Stream-Infos
  eq((await api('stream/info')).json.channel.title, 'Testtitel');
  eq((await api('stream/categories?q=fort')).json.categories[0].name, 'Fortnite');
  eq((await api('stream/info', { title: 'Chaos heute!', gameId: '33214', tags: ['Deutsch', 'Chaos'] })).status, 200);
  eq(JSON.stringify([mock.st.channelTitle, mock.st.gameId, mock.st.tags]), '["Chaos heute!","33214",["Deutsch","Chaos"]]');
  eq((await api('stream/info', { tags: ['zwei worte'] })).status, 400);
  await api('clear', {});
  for (const c of (await st()).state.bitsCredit) await api('bits/credit/drop', { id: c.id });
  await api('bitsmenu', { enabled: bmWas });
  mock.stream(false);
});
await t('"Clip das!": offline Punkte zurück, live Clip + Highlight + Marker, danach Cooldown', async () => {
  await waitFor(async () => !(await api('highlights')).json.live, 4000, 'Stream offline');
  const off = redeem('Clip das!', 'clipfan');
  await done(off, 'CANCELED');
  yes(/offline/i.test(await reasonOf('clip_that')), 'Grund: Stream offline');
  mock.stream(true);
  await waitFor(async () => (await api('highlights')).json.live, 4000, 'Stream läuft');
  const clipsBefore = mock.st.clips || 0;
  const markersBefore = (mock.st.markers || []).length;
  const id = redeem('Clip das!', 'clipfan');
  await done(id, 'FULFILLED');
  await waitFor(() => (mock.st.clips || 0) > clipsBefore, 4000, 'Twitch-Clip');
  eq((mock.st.markers || []).length, markersBefore + 1, 'ein Marker');
  const row = (await api('highlights')).json.list.find((r) => r.type === 'viewer_clip');
  yes(row && row.score === 4 && row.users === 'clipfan', JSON.stringify(row));
  yes(events.some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'clipfan'), 'Overlay-Meldung');
  const again = redeem('Clip das!', 'clipfan2');
  await done(again, 'CANCELED');
  yes(/Cooldown/.test(await reasonOf('clip_that')), 'zweiter direkt danach: Cooldown');
  eq((await st()).state.queue.length, 0, 'läuft nicht über die Warteschlange');
  mock.stream(false);
});
await t('Raid, Follow, Abo, Hype Train: lösen nur eingeschaltet einen Effekt aus, mit Mindestwert, Cooldown und Follow nur einmal', async () => {
  const fxOf = (kind) => events.filter((e) => e.type === 'fx' && e.fx.type === 'event' && e.fx.kind === kind && e.fx.user !== 'TEST');
  const d0 = (await api('events')).json;
  yes(Object.values(d0.settings).every((c) => !c.enabled), 'Standard: alles aus');
  yes(d0.actionChoices.length > 0 && d0.scopes.follow && d0.scopes.hype, JSON.stringify(d0.scopes));
  mock.st.hypeV2Missing = true; // ältere Twitch-Version: ChaosCore fällt auf v1 zurück
  const actionId = d0.actionChoices[0].id;
  const r = (await api('events', { raid: { enabled: true, actionId, min: 10, cooldownSec: 600 }, follow: { enabled: true }, sub: { enabled: true, cooldownSec: 0 }, hype: { enabled: true, cooldownSec: 0 } })).json;
  eq(r.settings.raid.actionId, actionId);
  yes(r.subs.raid === true && r.subs.follow === true && r.subs.sub === true && r.subs.hype === true, JSON.stringify(r.subs));
  yes(mock.st.eventTypes.includes('channel.hype_train.begin@1') && mock.st.eventTypes.includes('channel.follow@2'), mock.st.eventTypes.join());
  const n0 = mock.st.eventTypes.length;
  await api('events', { raid: { enabled: true } });
  eq(mock.st.eventTypes.length, n0, 'nichts doppelt abonniert');
  eq((await api('events', { raid: { cooldownSec: -5, min: 'x' } })).json.settings.raid.cooldownSec, 600, 'ungültige Werte bleiben beim alten');
  // Raid zu klein -> nichts, groß genug -> Effekt + Highlight-Moment, zweiter Raid im Cooldown -> nichts
  mock.event('channel.raid', { from_broadcaster_user_id: 'r1', from_broadcaster_user_login: 'kleinraid', from_broadcaster_user_name: 'KleinRaid', viewers: 3 });
  await sleep(300);
  eq(fxOf('raid').length, 0, 'zu kleiner Raid');
  mock.event('channel.raid', { from_broadcaster_user_id: 'r2', from_broadcaster_user_login: 'grossraid', from_broadcaster_user_name: 'GrossRaid', viewers: 42 });
  await waitFor(() => fxOf('raid').length === 1, 3000, 'Raid-Effekt');
  const rf = fxOf('raid')[0].fx;
  yes(rf.user === 'GrossRaid' && rf.amount === 42 && rf.title, JSON.stringify(rf));
  mock.event('channel.raid', { from_broadcaster_user_id: 'r3', from_broadcaster_user_login: 'noch', from_broadcaster_user_name: 'Noch', viewers: 50 });
  await sleep(300);
  eq(fxOf('raid').length, 1, 'Raid-Cooldown');
  // Follow: derselbe Zuschauer nur einmal
  mock.event('channel.follow', { user_id: 'f1', user_login: 'fan', user_name: 'Fan' });
  await waitFor(() => fxOf('follow').length === 1, 3000, 'Follow-Effekt');
  await api('events', { follow: { cooldownSec: 0 } });
  mock.event('channel.follow', { user_id: 'f1', user_login: 'fan', user_name: 'Fan' });
  await sleep(300);
  eq(fxOf('follow').length, 1, 'Follow nur einmal pro Zuschauer');
  // Abo: einzelnes Geschenk-Abo zählt nicht doppelt, Geschenk-Paket zählt mit Anzahl
  mock.event('channel.subscribe', { user_id: 's1', user_login: 'beschenkt', user_name: 'Beschenkt', is_gift: true });
  await sleep(300);
  eq(fxOf('sub').length, 0, 'is_gift wird über subscription.gift gezählt');
  mock.event('channel.subscription.gift', { user_id: 'g1', user_login: 'gönner', user_name: 'Gönner', total: 5, is_anonymous: false });
  await waitFor(() => fxOf('sub').length === 1, 3000, 'Geschenk-Abos');
  yes(fxOf('sub')[0].fx.gift && fxOf('sub')[0].fx.amount === 5, JSON.stringify(fxOf('sub')[0].fx));
  mock.event('channel.hype_train.begin', { level: 2 });
  await waitFor(() => fxOf('hype').length === 1 && fxOf('hype')[0].fx.user === 'Hype Train', 3000, 'Hype Train');
  // Gleiches Level: nichts; neues Level: Effekt trotz Cooldown; Ende setzt zurück
  mock.event('channel.hype_train.progress', { level: 2 });
  await sleep(300);
  eq(fxOf('hype').length, 1, 'gleiches Level löst nicht aus');
  mock.event('channel.hype_train.progress', { level: 3 });
  await waitFor(() => fxOf('hype').length === 2 && fxOf('hype')[1].fx.levelUp === true, 3000, 'Level-Up');
  mock.event('channel.hype_train.end', { level: 3 });
  // Test-Knopf: nur Overlay + Trockenlauf
  eq((await api('events/test', { kind: 'raid' })).status, 200);
  eq((await api('events/test', { kind: 'nope' })).status, 400);
  await api('clear', {});
  await api('events', { raid: { enabled: false }, follow: { enabled: false }, sub: { enabled: false }, hype: { enabled: false } });
  mock.st.hypeV2Missing = false;
});

await t('OBS: Verbindung mit Passwort, falsches Passwort wird erkannt, Szenen und Quellen werden gelesen', async () => {
  const om = await startObsMock({ password: 'geheim', dir: path.join(tmp, 'obs-replays') });
  try {
    eq((await api('obs')).json.status, 'off', 'Standard: aus');
    await api('obs', { enabled: true, host: '127.0.0.1', port: om.port, password: 'falsch' });
    await waitFor(async () => (await api('obs')).json.status === 'auth_failed', 5000, 'falsches Passwort erkannt');
    await api('obs', { enabled: true, host: '127.0.0.1', port: om.port, password: 'geheim' });
    await waitFor(async () => (await api('obs')).json.status === 'connected', 5000, 'verbunden');
    const o = (await api('obs')).json;
    yes(o.replayActive === true && o.hasPassword && o.version === '31.0.0', JSON.stringify(o));
    eq(JSON.stringify(o.scenes.map((x) => x.name)), '["Spiel","Pause","Ende"]');
    eq(JSON.stringify(o.scenes[0].sources), '["Kamera","Chaos-Overlay"]');
    yes(!JSON.stringify(o).includes('geheim'), 'Passwort wird nie ausgegeben');
    const preset = JSON.stringify((await api('profile/export', {})).json || {});
    yes(!preset.includes('geheim') && !preset.includes('"system"'), 'nicht im Export');
    await api('obs', { enabled: false });
    await waitFor(async () => (await api('obs')).json.status === 'off', 3000, 'aus');
  } finally { om.close(); }
});

await t('Twitch: nach Netz-Aussetzer (abgewiesen oder ohne Begrüßung) verbindet EventSub von selbst neu und legt die Abos neu an', async () => {
  const subsBefore = mock.st.subscriptions;
  mock.st.refuseWs = true;
  mock.dropSockets();
  await waitFor(async () => (await st()).twitch.status !== 'connected', 5000, 'Abbruch erkannt');
  await sleep(1500);
  yes((await st()).twitch.status !== 'connected', 'ohne Netz nicht verbunden');
  mock.st.refuseWs = false; mock.st.silentWs = true; // Verbindung kommt zustande, Twitch begrüßt aber nicht
  await sleep(1500);
  yes((await st()).twitch.status !== 'connected', 'ohne Begrüßung nicht verbunden');
  mock.st.silentWs = false;
  mock.dropSockets();
  await waitFor(async () => (await st()).twitch.status === 'connected', 15000, 'wieder verbunden');
  yes(mock.st.subscriptions > subsBefore, 'Abos neu angelegt');
  await api('clear', {}); await api('pause', { paused: false });
  const id = redeem('Sprung-Spam', 'NachDemNetz');
  await waitFor(async () => !!(await st()).recent.find((r) => r.redemption_id === id || r.user_name === 'NachDemNetz'), 8000, 'Einlösung kommt wieder an');
  await api('clear', {});
});

await t('OBS: verbindet nach einem Abbruch und nach spätem OBS-Start von selbst wieder (abgelehnte Verbindung ohne "close")', async () => {
  let om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-replays-re') });
  const port = om.port;
  try {
    await api('obs', { enabled: true, host: '127.0.0.1', port, password: '' });
    await waitFor(async () => (await api('obs')).json.status === 'connected', 5000, 'verbunden');
    om.close(); // OBS wird beendet
    await waitFor(async () => (await api('obs')).json.status !== 'connected', 5000, 'Abbruch erkannt');
    await sleep(3000); // mehrere abgelehnte Versuche, solange OBS aus ist
    yes((await api('obs')).json.status !== 'connected', 'ohne OBS nicht verbunden');
    om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-replays-re'), port }); // OBS wieder da, gleicher Port
    await waitFor(async () => (await api('obs')).json.status === 'connected', 10000, 'wieder verbunden');
    // ChaosCore zuerst, OBS später: auf freiem Port einschalten, OBS kommt 2 s danach
    om.close();
    const free = await new Promise((r) => { const sv = net.createServer().listen(0, '127.0.0.1', () => { const p = sv.address().port; sv.close(() => r(p)); }); });
    await api('obs', { enabled: true, host: '127.0.0.1', port: free, password: '' });
    await sleep(2000);
    om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-replays-re'), port: free });
    await waitFor(async () => (await api('obs')).json.status === 'connected', 10000, 'verbunden, obwohl OBS später kam');
  } finally {
    await api('obs', { enabled: false });
    om.close();
  }
});

await t('System-Aktionen: nur freigeschaltet, mit Bestätigung, Szene/Quelle, Stream-Ende mit Countdown und Abbruch, Programm aus der eigenen Liste', async () => {
  const om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-replays2') });
  try {
    await api('obs', { enabled: true, host: '127.0.0.1', port: om.port, password: '' });
    await waitFor(async () => (await api('obs')).json.status === 'connected', 5000, 'verbunden');
    const sys0 = (await api('system')).json;
    yes(!sys0.settings.enabled && sys0.settings.confirm, 'Standard: aus, mit Bestätigung');
    const duck = sys0.actionChoices.find((a) => a.title === 'Ducken-Spam').id;
    eq((await api('system', { link: { actionId: duck, kind: 'scene' } })).status, 400, 'Szene fehlt');
    await api('system', { link: { actionId: duck, kind: 'scene', scene: 'Pause', cooldownSec: 0 } });
    // nicht freigeschaltet -> nichts
    await done(await redeemFree('Ducken-Spam', 'sysuser1'));
    await sleep(200);
    eq(om.st.current, 'Spiel', 'ohne Freischaltung passiert nichts');
    await api('system', { enabled: true });
    await done(await redeemFree('Ducken-Spam', 'sysuser2'));
    await waitFor(async () => !!(await st()).state.system?.pending, 3000, 'wartet auf Bestätigung');
    const pend = (await st()).state.system.pending;
    yes(pend.user === 'sysuser2' && /Pause/.test(pend.what), JSON.stringify(pend));
    eq(om.st.current, 'Spiel', 'vor dem Ja passiert nichts');
    eq((await api('system/answer', { id: pend.id, yes: true })).status, 200);
    eq(om.st.current, 'Pause', 'Szene gewechselt');
    // Quelle ausblenden ohne Bestätigung
    await api('system', { confirm: false, link: { actionId: duck, kind: 'source', scene: 'Spiel', source: 'Kamera', mode: 'off', cooldownSec: 0 } });
    await done(await redeemFree('Ducken-Spam', 'sysuser3'));
    await waitFor(() => om.st.items.Spiel[0].enabled === false, 3000, 'Kamera aus');
    // Stream beenden: Countdown, Abbruch
    await api('system', { link: { actionId: duck, kind: 'endStream', seconds: 30, cooldownSec: 0 } });
    await done(await redeemFree('Ducken-Spam', 'sysuser4'));
    await waitFor(async () => !!(await st()).state.system?.countdown, 3000, 'Countdown läuft');
    yes(events.some((e) => e.type === 'fx' && e.fx.type === 'sys_countdown'), 'Countdown im Overlay');
    eq((await api('system/abort', {})).json.aborted, true);
    await sleep(800);
    eq(om.st.streaming, true, 'abgebrochen - Stream läuft weiter');
    await api('system', { link: { actionId: duck, kind: 'endStream', seconds: 10, cooldownSec: 0 } });
    await done(await redeemFree('Ducken-Spam', 'sysuser5'));
    await waitFor(() => om.st.streaming === false, 4000, 'Stream beendet');
    // Programm: nur aus der eigenen Liste, Pfad muss existieren
    eq((await api('system', { program: { name: 'Gibtsnicht', target: path.join(tmp, 'nope.exe') } })).status, 400);
    eq((await api('system', { program: { name: 'Böse', target: 'calc.exe & del x' } })).status, 400);
    const marker = path.join(tmp, 'spiel-gestartet.txt');
    const win = process.platform === 'win32';
    const script = win ? process.execPath : path.join(tmp, 'spiel.sh'); // Windows: nur .exe/.lnk/.url erlaubt
    if (!win) fs.writeFileSync(script, `#!/bin/sh\necho ok > "${marker}"\n`, { mode: 0o755 });
    const sys1 = (await api('system', { program: { name: 'Testspiel', target: script } })).json.settings;
    const prog = sys1.programs.find((p) => p.name === 'Testspiel');
    yes(prog && prog.target === script, JSON.stringify(sys1.programs));
    if (!win) {
      eq((await api('system/start', { id: prog.id })).status, 200);
      await waitFor(() => fs.existsSync(marker), 3000, 'Programm gestartet');
    }
    await api('system', { link: { actionId: duck, kind: 'game', programId: prog.id } });
    eq((await api('system')).json.settings.links[duck].kind, 'game');
    await api('system', { removeProgram: prog.id });
    eq((await api('system')).json.settings.links[duck], undefined, 'Verknüpfung fällt mit dem Programm weg');
    // Not-Aus bricht ein laufendes Stream-Ende ab
    om.st.streaming = true;
    await api('system', { link: { actionId: duck, kind: 'endStream', seconds: 60, cooldownSec: 0 } });
    await done(await redeemFree('Ducken-Spam', 'sysuser6'));
    await waitFor(async () => !!(await st()).state.system?.countdown, 3000, 'Countdown läuft');
    await api('panic', {});
    await waitFor(async () => !(await st()).state.system?.countdown, 3000, 'Not-Aus bricht ab');
    await api('pause', { paused: false });
    eq(om.st.streaming, true);
  } finally {
    await api('system', { enabled: false, confirm: true, link: { actionId: (await api('system')).json.actionChoices.find((a) => a.title === 'Ducken-Spam').id, kind: 'none' } });
    await api('obs', { enabled: false });
    om.close();
  }
});

await t('Lokale Clips: OBS speichert den Puffer, Datei bekommt den Highlight-Titel und landet im Ordner des Streams', async () => {
  const { Obs } = await import('../src/obs.js');
  const { LocalClips, normalizeLocalClips, clipBaseName, streamFolderName } = await import('../src/local-clips.js');
  const { Highlights, normalizeHighlights } = await import('../src/highlights.js');
  const { openDb } = await import('../src/db.js');
  const om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-replays3') });
  const target = path.join(tmp, 'meine-clips');
  const lcfg = { obs: { enabled: true, host: '127.0.0.1', port: om.port }, highlights: normalizeHighlights({ minScore: 3 }), localClips: normalizeLocalClips({ enabled: true, minScore: 3, afterSec: 0, folder: target }) };
  const obs = new Obs(lcfg);
  const logs = [];
  const logger = { info: (m) => logs.push(m), warn: (m) => logs.push(m) };
  const hdb = openDb(path.join(tmp, 'lc.sqlite'));
  try {
    obs.start();
    await waitFor(() => obs.status === 'connected' && obs.replayActive === true, 4000, 'OBS verbunden');
    const lc = new LocalClips({ cfg: lcfg, obs, db: hdb, logger });
    const h = new Highlights({ cfg: lcfg, db: hdb, twitch: null, gsi: null, logger, localClips: lc, clipDelayMs: 0 });
    h.add({ type: 'chaos_death', user: 'Lena', effect: 'Maus-Drift', secs: 7 });
    h.flushNow();
    await waitFor(() => !!hdb.highlightList(5)[0]?.videoFile, 4000, 'Clip-Datei verknüpft');
    const row = hdb.highlightList(5)[0];
    yes(row.videoFile.startsWith(path.join(target, streamFolderName(row.ts))) && fs.existsSync(row.videoFile), row.videoFile);
    // Dateiname = Highlight-Titel (der Titel wird zufällig aus mehreren Vorlagen gewählt, nicht jede nennt den Namen)
    yes(path.basename(row.videoFile) === `${clipBaseName(row.title, row.ts)}.mkv`, row.videoFile);
    eq(fs.existsSync(om.st.saved[0]), false, 'aus dem OBS-Ordner verschoben');
    eq(clipBaseName('a/b:c*?"<>|  d.', 0).slice(9), 'abc d', 'nur erlaubte Zeichen');
    // Kleiner Moment: kein Clip; Puffer aus: Hinweis statt Fehler
    h.add({ type: 'raid', user: 'X', effect: 'Y' }); h.flushNow();
    om.st.replayActive = false; await obs.refreshReplay();
    h.add({ type: 'challenge', user: 'Z', result: 'won', kills: 3, goal: 3 }); h.flushNow();
    await sleep(300);
    eq(om.st.saved.length, 1, 'nur der eine starke Moment');
    yes(logs.some((m) => /Wiederholungspuffer in OBS ist aus/.test(m)), logs.join(' | '));
    h.close();
  } finally { obs.stop(); hdb.close(); om.close(); }
});

await t('Hochkant-Version: 1080x1920 mit Titel und Logo (nur wenn ffmpeg vorhanden ist)', async () => {
  const { LocalClips, normalizeLocalClips, findFfmpeg } = await import('../src/local-clips.js');
  const ff = findFfmpeg('');
  if (!ff) skip('kein ffmpeg');
  const dir = path.join(tmp, 'shorts');
  fs.mkdirSync(dir, { recursive: true });
  spawnSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30', '-t', '1', '-c:v', 'libx264', '-preset', 'ultrafast', path.join(dir, 'clip.mp4')]);
  spawnSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=100x50', '-frames:v', '1', path.join(dir, 'logo.png')]);
  const row = { id: 7, title: 'Test: 100% Chaos "zitiert" \\ mit Sonderzeichen', videoFile: path.join(dir, 'clip.mp4') };
  const db = { highlightList: () => [row], highlightSet: (id, p) => Object.assign(row, p) };
  const lc = new LocalClips({ cfg: { localClips: normalizeLocalClips({}) }, obs: null, db, logger: { info() {}, warn() {} }, logoFile: () => path.join(dir, 'logo.png') });
  const out = await lc.makeShort(7);
  eq(row.shortFile, out);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', out], { encoding: 'utf8' });
  if (probe.status === 0) eq(probe.stdout.trim(), '1080,1920');
  yes(!fs.readdirSync(dir).some((f) => f.startsWith('.chaoscore-title')), 'Hilfsdatei aufgeräumt');
  // Ausschnitt links und das ganze Bild ebenfalls möglich
  for (const crop of ['left', 'full']) {
    lc.cfg.localClips = normalizeLocalClips({ shortsCrop: crop });
    fs.rmSync(out);
    eq(await lc.makeShort(7), out, crop);
  }
});

await t('Ende zu Ende: Stream läuft, 4 schnelle Kills aus GSI -> Marker + Twitch-Clip + lokaler Clip (+ Hochkant, wenn ffmpeg da ist)', async () => {
  const { Obs } = await import('../src/obs.js');
  const { LocalClips, normalizeLocalClips, findFfmpeg } = await import('../src/local-clips.js');
  const { Highlights, normalizeHighlights } = await import('../src/highlights.js');
  const ff = findFfmpeg('');
  const src = path.join(tmp, 'e2e-src.mkv');
  if (ff) spawnSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30', '-t', '1', '-c:v', 'libx264', '-preset', 'ultrafast', src]);
  const om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-e2e'), videoSource: ff ? src : null });
  const ecfg = { obs: { enabled: true, host: '127.0.0.1', port: om.port }, game: { profile: 'cs2' }, stats: structuredClone(CFG_DEFAULTS.stats),
    highlights: normalizeHighlights({}), localClips: normalizeLocalClips({ enabled: true, afterSec: 0, folder: path.join(tmp, 'e2e-clips'), shorts: !!ff }) };
  const calls = [];
  const tw = { status: 'connected', hasScope: () => true, getStream: async () => ({ started_at: new Date().toISOString() }),
    createMarker: async (d) => { calls.push(['marker', d]); return { id: 'm1' }; }, createClip: async () => { calls.push(['clip']); return { id: 'c1' }; }, getClip: async () => null };
  const obs = new Obs(ecfg);
  const edb = openStatsDb(path.join(tmp, 'e2e.db'));
  const logger = { info() {}, warn() {} };
  let clock = 5_000_000;
  const stats = new SessionStats({ cfg: ecfg, db: edb, now: () => clock });
  try {
    obs.start();
    await waitFor(() => obs.status === 'connected' && obs.replayActive === true, 4000, 'OBS verbunden');
    const lc = new LocalClips({ cfg: ecfg, obs, db: edb, logger });
    const h = new Highlights({ cfg: ecfg, db: edb, twitch: tw, gsi: { get: () => ({ round: 1, map: 'de_ancient' }) }, logger, localClips: lc, clipDelayMs: 0 });
    stats.on('moment', (m) => h.add(m));
    await h.setLive(true);
    eq(h.readiness().problems.length, 0, 'Clip-Kette vollständig');
    stats.setStreamLive(true);
    if (!stats.session) stats.start('stream');
    for (const { t: dt, body } of readRec(fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'gsi', 'synthetic-four-kills.jsonl'), 'utf8'))) { clock = 5_000_000 + dt; stats.onGsi(body, clock); }
    await h.flushNow();
    const row = edb.highlightList(5)[0];
    yes(row && row.type === 'streak' && row.score === 5, `4 schnelle Kills = 5 Punkte: ${JSON.stringify(row)}`);
    eq(calls.filter((c) => c[0] === 'marker').length, 1, 'ein Marker');
    await waitFor(() => calls.some((c) => c[0] === 'clip'), 3000, 'Twitch-Clip');
    await waitFor(() => !!edb.highlightList(5)[0]?.videoFile, 5000, 'lokaler Clip');
    yes(fs.existsSync(edb.highlightList(5)[0].videoFile), 'Datei liegt im Ordner');
    if (ff) await waitFor(() => { const r = edb.highlightList(5)[0]; return !!r.shortFile && fs.existsSync(r.shortFile); }, 30000, 'Hochkant-Version');
    else partly('Hochkant-Version, kein ffmpeg');
    h.close();
  } finally { stats.close?.(); obs.stop(); edb.close(); om.close(); }
});

await t('Uploads: YouTube und TikTok verbinden (PKCE), auf Knopfdruck, automatisch sofort und nach Stream-Ende, Grenzen, Wiederholung, Trennen', async () => {
  const { findFfmpeg } = await import('../src/local-clips.js');
  const ff = findFfmpeg('');
  let u = (await api('uploads')).json;
  eq(JSON.stringify([u.settings.enabled, u.settings.when, u.settings.youtube.privacy, u.accounts.youtube.app, u.accounts.tiktok.app]), '[false,"manual","private","none","none"]', 'Standard: Modul aus, Knopfdruck, privat, ohne App-Daten');
  u = (await api('uploads', { enabled: true })).json;
  yes(u.settings.enabled === true, 'Zusatzmodul einschalten');
  eq((await api('uploads/login', { platform: 'youtube' })).status, 400, 'ohne App-Daten keine Anmeldung');
  eq((await api('uploads/app', { platform: 'tiktok', clientId: 'ttclientkey1' })).status, 400, 'TikTok braucht das Secret');
  await api('uploads/app', { platform: 'youtube', clientId: 'test-client.apps.googleusercontent.com', clientSecret: 'yt-secret' });
  await api('uploads/app', { platform: 'tiktok', clientId: 'ttclientkey1', clientSecret: 'tt-secret' });
  // YouTube: Loopback + PKCE (Base64url)
  let r = (await api('uploads/login', { platform: 'youtube' })).json;
  let a = await upMock.approve(r.url);
  eq(a.status, 200, a.text);
  yes(a.params.get('code_challenge_method') === 'S256' && /^[A-Za-z0-9_-]{43}$/.test(a.params.get('code_challenge')) && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(a.params.get('redirect_uri')) && a.params.get('access_type') === 'offline', r.url);
  // TikTok: Prüfsumme als Hex, Weiterleitung auf /callback/
  r = (await api('uploads/login', { platform: 'tiktok' })).json;
  a = await upMock.approve(r.url);
  eq(a.status, 200, a.text);
  yes(/^[0-9a-f]{64}$/.test(a.params.get('code_challenge')) && /\/callback\/$/.test(a.params.get('redirect_uri')) && a.params.get('scope') === 'user.info.basic,video.upload', r.url);
  u = (await api('uploads')).json;
  yes(u.accounts.youtube.connected && u.accounts.tiktok.connected && u.accounts.tiktok.account === 'UnknownGER', JSON.stringify(u.accounts));
  yes(!JSON.stringify(u).includes('yt-refresh') && !JSON.stringify(u).includes('tt-secret'), 'keine Tokens/Secrets im Dashboard');
  if (process.platform !== 'win32') eq(fs.statSync(path.join(A.data, 'upload-tokens.json')).mode & 0o777, 0o600, 'Token-Datei privat');
  // Ein zweiter Rückruf mit altem state wird abgelehnt
  eq((await fetch(a.params.get('redirect_uri') + '?code=x&state=alt').catch(() => ({ status: 0 }))).status !== 200, true, 'Loopback-Adresse ist danach zu');

  if (!ff) { partly('Upload-Teil, kein ffmpeg'); return; }
  const src = path.join(tmp, 'up-src.mkv');
  spawnSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30', '-t', '2', '-c:v', 'libx264', '-preset', 'ultrafast', src]);
  const om = await startObsMock({ password: '', dir: path.join(tmp, 'obs-up'), videoSource: src });
  const hlBefore = (await api('highlights')).json.list.length;
  const clip = async (user) => {
    const n = (await api('highlights')).json.list.filter((x) => x.videoFile).length;
    await redeemFree('Clip das!', user);
    await waitFor(async () => (await api('highlights')).json.list.filter((x) => x.videoFile).length > n, 8000, 'lokaler Clip');
    return (await api('highlights')).json.list.find((x) => x.videoFile);
  };
  const job = async (pred, ms = 20000) => { let j; await waitFor(async () => { j = (await api('uploads')).json.queue.find(pred); return !!j; }, ms, 'Upload'); return j; };
  try {
    await api('obs', { enabled: true, host: '127.0.0.1', port: om.port, password: '' });
    await waitFor(async () => (await api('obs')).json.status === 'connected', 5000, 'OBS verbunden');
    await api('localclips', { enabled: true, afterSec: 0, folder: path.join(tmp, 'up-clips'), shorts: false });
    mock.stream(true);
    await waitFor(async () => (await api('highlights')).json.live, 4000, 'Stream läuft');
    // 1) Auf Knopfdruck: Hochkant-Version entsteht beim Upload, YouTube privat mit #Shorts
    const row = await clip('upfan1');
    yes(!row.shortFile, 'Hochkant ist aus - noch keine Hochkant-Version');
    yes((await api('uploads/enqueue', { id: row.id, platform: 'youtube' })).json.ok);
    eq((await api('uploads/enqueue', { id: row.id, platform: 'youtube' })).status, 400, 'nicht doppelt');
    const yj = await job((j) => j.highlightId === row.id && j.platform === 'youtube' && j.status === 'done', 30000);
    eq(yj.url, 'https://youtube.com/shorts/vid1');
    const meta = upMock.st.yt[0].meta;
    yes(meta.status.privacyStatus === 'private' && meta.status.selfDeclaredMadeForKids === false && meta.snippet.title.endsWith('#Shorts #CS2') && meta.snippet.title.length <= 100, JSON.stringify(meta));
    yes(meta.snippet.description.includes('twitch.tv/') && upMock.st.yt[0].bytes === upMock.st.yt[0].size && upMock.st.yt[0].size > 1000, 'Beschreibung mit Twitch-Link, ganze Datei');
    yes(!!(await api('highlights')).json.list.find((x) => x.id === row.id).shortFile, 'Hochkant-Version wurde dafür erstellt');
    await api('uploads/enqueue', { id: row.id, platform: 'tiktok' });
    await job((j) => j.highlightId === row.id && j.platform === 'tiktok' && j.status === 'done', 30000);
    const tt = upMock.st.tt[0];
    yes(tt.info.source === 'FILE_UPLOAD' && tt.info.total_chunk_count === 1 && tt.ranges[0] === `bytes 0-${tt.info.video_size - 1}/${tt.info.video_size}`, JSON.stringify(tt));
    eq((await api('uploads')).json.accounts.tiktok.sent24h, 1, 'TikTok-Zähler 24 h');
    // 2) Netzfehler: neuer Versuch, dann fertig
    upMock.st.failNext = 1;
    const row2 = await clip('upfan2');
    await api('uploads/enqueue', { id: row2.id, platform: 'youtube' });
    const rj = await job((j) => j.highlightId === row2.id && j.status === 'done', 30000);
    yes(rj.attempts === 2, `zweiter Versuch: ${JSON.stringify(rj)}`);
    // 3) Automatisch sofort (ab 1 Punkt): Hochkant entsteht automatisch, beide Ziele
    await api('uploads', { when: 'immediate', minScore: 1, maxPerStream: 5 });
    const row3 = await clip('upfan3');
    await job((j) => j.highlightId === row3.id && j.platform === 'youtube' && j.auto && j.status === 'done', 30000);
    await job((j) => j.highlightId === row3.id && j.platform === 'tiktok' && j.auto && j.status === 'done', 30000);
    // 4) Nach Stream-Ende: wartet, startet erst nach dem Stream
    await api('uploads', { when: 'after_stream', tiktok: { auto: false } });
    const row4 = await clip('upfan4');
    const wj = await job((j) => j.highlightId === row4.id && j.platform === 'youtube');
    eq(wj.status, 'waiting', 'wartet bis Stream-Ende');
    eq((await api('uploads')).json.queue.filter((j) => j.highlightId === row4.id && j.platform === 'tiktok').length, 0, 'TikTok automatisch aus');
    mock.stream(false);
    await job((j) => j.highlightId === row4.id && j.status === 'done', 30000);
    // 5) TikTok-Grenze: keine Wiederholung, klarer Fehler
    upMock.st.ttPending = 5;
    await api('uploads/enqueue', { id: row4.id, platform: 'tiktok' });
    const lj = await job((j) => j.highlightId === row4.id && j.platform === 'tiktok' && j.status === 'error', 20000);
    yes(/Entwürfe/.test(lj.error) && lj.attempts === 1, JSON.stringify(lj));
    // 6) Prüfliste: automatische Uploads ohne Konto = fehlendes Glied; Trennen widerruft den Zugang
    await api('uploads/logout', { platform: 'youtube' });
    yes(upMock.st.revoked.includes('youtube'), 'bei Google widerrufen');
    yes(!(await api('uploads')).json.accounts.youtube.connected, 'getrennt');
    yes((await st()).state.clips.problems.includes('upload_youtube'), 'Prüfliste meldet das fehlende Konto');
    yes((await api('highlights')).json.list.length > hlBefore, 'Highlights angelegt');
  } finally {
    await api('uploads', { when: 'manual', minScore: 4, tiktok: { auto: true } });
    await api('localclips', { enabled: false });
    await api('obs', { enabled: false });
    mock.stream(false);
    om.close();
  }
});

await t('KI-Assistent: Gemini/OpenAI/Claude/Andere mit Schlüssel, Modellwahl, was die KI sieht, Sicherheit', async () => {
  let a = (await api('ai')).json;
  yes(!a.connected && a.providers.map((p) => p.id).join() === 'gemini,openai,anthropic,compatible' && a.settings.apply === 'suggest' && a.settings.analyze === 'auto', JSON.stringify(a));
  eq((await api('ai/sample', {})).status, 400, 'ohne KI kein Beispiel');
  let r = await api('ai/connect', { provider: 'gemini', key: 'kurz' });
  yes(r.status === 400 && /zu kurz/.test(r.json.error), r.json.error);
  r = await api('ai/connect', { provider: 'gemini', key: 'AIzaFalscherSchluessel_0000000000' });
  yes(r.status === 400 && /ungültig/.test(r.json.error), r.json.error);
  r = await api('ai/connect', { provider: 'gemini', key: ' ' + upMock.st.aiKey + ' ' });
  yes(r.json.ok && r.json.connected && r.json.model === 'gemini-3.5-flash-lite' && r.json.sees === 'video', JSON.stringify(r.json));
  eq(r.json.models.join(), 'gemini-3.8-flash,gemini-3.5-flash-lite', 'nur Modelle, die Text erzeugen');
  if (process.platform !== 'win32') eq(fs.statSync(path.join(A.data, 'ai-key.json')).mode & 0o777, 0o600, 'Schlüssel-Datei privat');
  yes(!JSON.stringify((await api('ai')).json).includes(upMock.st.aiKey) && !fs.readFileSync(path.join(A.data, 'config.json'), 'utf8').includes(upMock.st.aiKey), 'Schlüssel nie im Dashboard/in der Konfiguration');
  await api('ai', { tone: 'episch', lang: 'en', provider: 'openai', baseUrl: 'http://evil', sees: 'video', model: 'gemini-3.8-flash' });
  a = (await api('ai')).json;
  yes(a.settings.tone === 'episch' && a.settings.lang === 'en' && a.settings.provider === 'gemini' && a.model === 'gemini-3.8-flash', 'Anbieter nur über Verbinden, Modell frei wählbar');
  r = (await api('ai/sample', {})).json;
  yes(r.title === 'Vier auf einen Streich' && r.hashtags.join(' ') === '#CS2 #Ace #Clutch #Shorts' && r.used === 'text', JSON.stringify(r));
  yes(/Write in English\. Tone: epic/.test(upMock.st.aiPrompts.at(-1).prompt) && upMock.st.aiPrompts.at(-1).model === 'gemini-3.8-flash', 'Ton, Sprache, Modell');
  r = (await api('ai/stream', { title: 'alt', category: 'Counter-Strike', tags: ['CS2'] })).json;
  yes(r.title.startsWith('Chaos-Abend') && r.tags.join() === 'CS2,Deutsch,ChaosControl,Interaktiv', JSON.stringify(r));
  await api('ai', { tone: 'frech', lang: 'de', model: 'gemini-3.5-flash-lite' });

  // Clip analysieren: Gemini bekommt das Video (Vorschau), Vorschlag -> übernehmen -> zurück
  const { findFfmpeg } = await import('../src/local-clips.js');
  const ff = findFfmpeg('');
  const hl = () => api('highlights').then((x) => x.json.list);
  const row = (await hl()).find((x) => x.videoFile && fs.existsSync(x.videoFile));
  if (ff && row) {
    const before = row.title;
    r = (await api('ai/analyze', { id: row.id })).json;
    yes(r.ok && r.result.used === 'video' && upMock.st.aiPrompts.at(-1).video > 1000, `Video an Gemini: ${JSON.stringify(r.result)} ${upMock.st.aiPrompts.at(-1).video}`);
    yes(upMock.st.aiPrompts.at(-1).video < 15e6 && /<daten>[\s\S]*<\/daten>/.test(upMock.st.aiPrompts.at(-1).prompt), 'Vorschau klein, Daten markiert');
    let x = (await hl()).find((y) => y.id === row.id);
    yes(x.title === before && x.ai.title === 'Vier auf einen Streich' && !x.ai.applied, 'Vorschlag, Titel unverändert');
    await api('ai/apply', { id: row.id });
    x = (await hl()).find((y) => y.id === row.id);
    yes(x.title === 'Vier auf einen Streich' && x.ai.applied && x.ai.original === before, 'übernommen');
    await api('ai/dismiss', { id: row.id });
    x = (await hl()).find((y) => y.id === row.id);
    yes(x.title === before && !x.ai, 'alter Titel zurück');
    // Video abgelehnt -> Standbilder
    upMock.st.aiRejectVideo = true;
    r = (await api('ai/analyze', { id: row.id })).json;
    yes(r.result.used === 'images' && upMock.st.aiPrompts.at(-1).images === 4, JSON.stringify(r.result));
    upMock.st.aiRejectVideo = false;
    // Direkt eintragen
    await api('ai', { apply: 'auto' });
    await api('ai/dismiss', { id: row.id });
    r = (await api('ai/analyze', { id: row.id })).json;
    x = (await hl()).find((y) => y.id === row.id);
    yes(x.title === 'Vier auf einen Streich' && x.ai.applied, 'direkt eingetragen');
    await api('ai/dismiss', { id: row.id });
    await api('ai', { apply: 'suggest' });
  } else partly('Clip-Analyse, kein ffmpeg/Clip');

  // OpenAI: Standbilder, Modell aus der Liste, Schlüssel geprüft
  r = await api('ai/connect', { provider: 'openai', key: 'sk-falsch-000000000000000000' });
  yes(r.status === 400 && /ungültig/.test(r.json.error), r.json.error);
  r = (await api('ai/connect', { provider: 'openai', key: upMock.st.openaiKey })).json;
  yes(r.connected && r.model === 'gpt-5-mini' && r.sees === 'images' && r.models.join() === 'gpt-5-nano,gpt-5-mini', JSON.stringify(r));
  yes(upMock.st.aiPrompts.at(-1).maxTokens === 2000 && upMock.st.aiPrompts.at(-1).json === 'json_object', 'OpenAI-Aufruf');
  if (ff && row) { r = (await api('ai/analyze', { id: row.id })).json; yes(r.result.used === 'images' && upMock.st.aiPrompts.at(-1).images === 4, JSON.stringify(r.result)); await api('ai/dismiss', { id: row.id }); }
  // Anthropic (Antwort mit Text um das JSON herum)
  r = (await api('ai/connect', { provider: 'anthropic', key: upMock.st.anthropicKey })).json;
  yes(r.connected && r.model === 'claude-haiku-5-5' && r.sees === 'images', JSON.stringify(r));
  r = (await api('ai/sample', {})).json;
  eq(r.title, 'Vier auf einen Streich', 'Claude-Antwort gelesen');
  // Andere: Adresse prüfen (http nur lokal), Bilder-Fähigkeit wird ermittelt, Schlüssel optional
  r = await api('ai/connect', { provider: 'compatible', baseUrl: 'http://example.com/v1', model: 'llama-test' });
  yes(r.status === 400 && /http/.test(r.json.error), r.json.error);
  r = await api('ai/connect', { provider: 'compatible', baseUrl: `${upMock.base}/compat/v1` });
  yes(r.status === 400 && /Modellnamen/.test(r.json.error), r.json.error);
  r = (await api('ai/connect', { provider: 'compatible', baseUrl: `${upMock.base}/compat/v1`, model: 'llama-test' })).json;
  yes(r.connected && r.sees === 'text' && r.model === 'llama-test', `ohne Bilder: ${JSON.stringify(r)}`);
  upMock.st.compatVision = true;
  r = (await api('ai/connect', { provider: 'compatible', baseUrl: `${upMock.base}/compat/v1`, model: 'llama-test' })).json;
  eq(r.sees, 'images', 'mit Bildern');
  // Kontingent leer: klare Meldung
  upMock.st.aiFail = 429;
  r = await api('ai/sample', {});
  yes(r.status === 400 && /Kontingent/.test(r.json.error), r.json.error);
  upMock.st.aiFail = 0;

  // Uploads mit KI: TikTok-Text zum Kopieren
  await api('ai/connect', { provider: 'gemini', key: upMock.st.aiKey });
  const failed = (await api('uploads')).json.queue.find((j) => j.platform === 'tiktok' && j.status === 'error');
  if (failed) {
    upMock.st.ttPending = 0;
    await api('uploads/retry', { id: failed.id });
    let j;
    await waitFor(async () => { j = (await api('uploads')).json.queue.find((x) => x.id === failed.id); return j.status === 'done' || j.status === 'error'; }, 30000, 'TikTok-Upload');
    yes(j.status === 'done' && /^Vier auf einen Streich #CS2 #Ace/.test(j.caption || ''), JSON.stringify(j));
  }
  const { Uploads } = await import('../src/uploads.js');
  eq(Uploads.prototype.titleFor.call({ cfg: { uploads: { youtube: { hashtags: '#Shorts #CS2' } } } }, { platform: 'youtube', title: 'Vorlage', text: { title: 'Vier auf einen Streich', hashtags: ['#cs2', '#Ace', '#Clutch'] } }, 100), 'Vier auf einen Streich #Shorts #CS2 #Ace #Clutch');
  r = (await api('ai/remove', {})).json;
  yes(!r.connected && !r.settings.provider && !fs.existsSync(path.join(A.data, 'ai-key.json')), 'entfernt');
});

await t('KI-Assistent: neue Clips automatisch analysieren (Grenze pro Stream), Warteschlange, Rückfall auf Spieldaten', async () => {
  process.env.UCC_AI_API = `${upMock.base}`;
  const { Ai } = await import('../src/ai.js');
  const { normalizeAi } = await import('../src/ai-settings.js');
  const rows = new Map([1, 2, 3].map((id) => [id, { id, type: 'streak', title: `Runde ${id}`, users: '', score: 5, videoFile: null, shortFile: null, ai: null }]));
  const fdb = { highlightGet: (id) => rows.get(Number(id)) || null, highlightSet: (id, p) => { const r = rows.get(id); if (p.ai !== undefined) r.ai = p.ai ? JSON.parse(p.ai) : null; if (p.title) r.title = p.title; } };
  const cfgA = { ai: normalizeAi({ provider: 'gemini', sees: 'video', maxPerStream: 2 }), localClips: {} };
  const ai = new Ai({ cfg: cfgA, db: fdb, logger: { info() {}, warn() {} } });
  ai.key = upMock.st.aiKey;
  ai.setLive(true);
  const n0 = upMock.st.aiPrompts.length;
  for (const r of rows.values()) ai.onVideo(r);
  await waitFor(() => rows.get(2).ai, 10000, 'Analysen');
  await new Promise((r) => setTimeout(r, 200));
  eq(upMock.st.aiPrompts.length - n0, 2, 'höchstens 2 pro Stream');
  yes(rows.get(1).ai.used === 'text' && !rows.get(3).ai, 'ohne Video: Spieldaten; dritter übersprungen');
  cfgA.ai.analyze = 'manual';
  ai.setLive(true);
  ai.onVideo(rows.get(3));
  await new Promise((r) => setTimeout(r, 200));
  eq(rows.get(3).ai, null, 'manuell: keine automatische Analyse');
  const res = await ai.analyze(3);
  eq(res.title, 'Vier auf einen Streich', 'per Knopf');
  ai.close();
  delete process.env.UCC_AI_API;
});

await t('Englisch: Fehlermeldungen werden übersetzt, unbekannte bleiben stehen, jede Übersetzung passt zu ihren Platzhaltern', async () => {
  const { translateError } = await import('../src/i18n.js');
  eq(translateError('Warteschlange ist voll', 'en'), 'Queue is full');
  eq(translateError('Warteschlange ist voll', 'de'), 'Warteschlange ist voll');
  eq(translateError('Unbekanntes Spiel-Profil: "x". Erlaubt: cs2, fortnite.', 'en'), 'Unknown game profile: "x". Allowed: cs2, fortnite.');
  eq(translateError('Effekte sind im Spielmodus „premier“ aus', 'en'), 'Effects are off in game mode "premier"');
  eq(translateError('etwas ganz anderes', 'en'), 'etwas ganz anderes');
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'locale', 'errors-en.json'), 'utf8'));
  for (const { de, en } of list) {
    const ph = (x) => [...x.matchAll(/\{(\d)\}/g)].map((m) => m[1]).sort().join();
    eq(ph(en), ph(de), `Platzhalter: ${de}`);
    yes(!/[äöüß]/.test(en.replace(/\{\d\}/g, '')), `nicht übersetzt: ${en}`);
  }
});

await t('Bits-Leiter 2.0: Goldener Kill wartet auf den Kill, Rundentaufe auf die Runde, Rahmen sofort - alles ohne Zufall', async () => {
  await api('bitsmenu', { enabled: false });
  await api('clear', {}); await api('pause', { paused: false });
  for (const id of OLD_LADDER) await api('bits/action', { id, enabled: false });
  for (const id of NEW_LADDER) await api('bits/action', { id, enabled: true });
  const gsiK = ({ round, kills, phase = 'live' }) => fetch(`${base}/gsi`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    provider: { steamid: '765' }, auth: { token: cfg.server.gsiToken }, map: { name: 'de_inferno', mode: 'casual', round }, round: { phase },
    player: { steamid: '765', activity: 'playing', state: { health: 100 }, match_stats: { kills }, weapons: { w0: { name: 'weapon_knife', type: 'Knife', state: 'active' } } } }) });
  const fx = (n0, pred) => events.slice(n0).some((e) => e.type === 'fx' && pred(e.fx));
  try {
    await gsiK({ round: 3, kills: 5 });
    const n0 = events.length;
    mock.cheer({ bits: 100, user: 'Goldfan' });
    await waitFor(async () => (await st()).state.golden.pending.some((x) => x.kind === 'kill' && x.user === 'Goldfan'), 4000, 'Kill vorgemerkt');
    yes(!fx(n0, (f) => f.type === 'golden' && f.kind === 'kill'), 'noch kein goldener Kill vor dem Kill');
    await gsiK({ round: 3, kills: 6 });
    await waitFor(() => fx(n0, (f) => f.type === 'golden' && f.kind === 'kill' && f.user === 'Goldfan'), 4000, 'goldener Kill beim nächsten Kill');
    eq((await st()).state.golden.pending.length, 0, 'nichts mehr offen');
    // Rundentaufe: die laufende, noch ungetaufte Runde (GSI zählt ab 0 -> Runde 4) bekommt den Namen sofort
    mock.cheer({ bits: 150, user: 'Taufpate' });
    await waitFor(async () => (await st()).state.golden.round?.user === 'Taufpate', 4000, 'Runde getauft');
    eq((await st()).state.golden.round.round, 4);
    // eine zweite Taufe wartet auf die nächste Runde
    mock.cheer({ bits: 160, user: 'Zweiter' });
    await waitFor(async () => (await st()).state.golden.pending.some((x) => x.kind === 'round' && x.user === 'Zweiter'), 4000, 'zweite Taufe vorgemerkt');
    await gsiK({ round: 4, kills: 6 });
    await waitFor(async () => (await st()).state.golden.round?.user === 'Zweiter' && (await st()).state.golden.round.round === 5, 4000, 'nächste Runde getauft');
    // Goldener Rahmen läuft sofort
    mock.cheer({ bits: 200, user: 'Rahmenfan' });
    await waitFor(() => fx(n0, (f) => f.type === 'golden' && f.kind === 'frame' && f.user === 'Rahmenfan'), 4000, 'goldener Rahmen');
    await waitFor(async () => { const r = (await st()).recent; return ['Goldfan', 'Taufpate', 'Rahmenfan'].every((u) => r.find((x) => x.user_name === u)?.status === 'done'); }, 4000, 'als erledigt verbucht');
    yes(!fx(n0, (f) => f.type === 'wheel'), 'kein Glücksrad bei Bits');
  } finally {
    for (const id of NEW_LADDER) await api('bits/action', { id, enabled: false });
    for (const id of OLD_LADDER) await api('bits/action', { id, enabled: true });
  }
});

await t('Chaos-Parlament: der Chat stimmt ab, eine Stimme pro Zuschauer, der Gewinner läuft', async () => {
  await api('bits/action', { id: 'bits_parliament', enabled: true });
  await api('clear', {}); await api('pause', { paused: false });
  try {
    await gsiPost('live');
    const keep = setInterval(() => gsiPost('live'), 1000);
    const n0 = events.length;
    mock.cheer({ bits: 800, user: 'Parlamentsfan' });
    await waitFor(async () => !!(await st()).state.vote, 6000, 'Abstimmung offen');
    const titles = (await st()).state.vote.titles;
    eq(titles.length, 3, 'drei Vorschläge');
    mock.chat({ text: '2', user: 'w1', userId: 'w1' });
    mock.chat({ text: '!2', user: 'w2', userId: 'w2' });
    mock.chat({ text: '1', user: 'w3', userId: 'w3' });
    mock.chat({ text: '3', user: 'w3', userId: 'w3' }); // w3 ändert seine Stimme
    await waitFor(async () => JSON.stringify((await st()).state.vote?.counts) === '[0,2,1]', 4000, 'Stimmen gezählt');
    await waitFor(() => events.slice(n0).some((e) => e.type === 'fx' && e.fx.type === 'vote_end'), 12000, 'Ergebnis');
    const end = events.slice(n0).find((e) => e.type === 'fx' && e.fx.type === 'vote_end').fx;
    eq(end.winner, titles[1], 'meiste Stimmen gewinnen');
    clearInterval(keep);
  } finally {
    await api('clear', {});
    await api('bits/action', { id: 'bits_parliament', enabled: false });
  }
});

await t('Erst-Test in CS2: Schritte abhaken, Notiz bei Problem, zurücksetzen; Unbekanntes wird abgelehnt', async () => {
  const g = (await api('valvetest')).json;
  yes(g.steps.includes('offline_basic') && g.steps.includes('casual') && g.steps.indexOf('offline_basic') < g.steps.indexOf('casual'), 'Reihenfolge offline vor Casual');
  eq((await api('valvetest', { id: 'nope', result: 'ok' })).status, 400);
  eq((await api('valvetest', { id: 'casual', result: 'vielleicht' })).status, 400);
  await api('valvetest', { id: 'offline_basic', result: 'ok' });
  const r = (await api('valvetest', { id: 'offline_block', result: 'bad', note: 'Laufen\nhing danach' })).json;
  eq(r.results.offline_basic.result, 'ok');
  eq(r.results.offline_block.note, 'Laufen hing danach', 'Notiz ohne Steuerzeichen');
  eq(Object.keys((await api('valvetest', { id: 'offline_basic', result: null })).json.results).join(), 'offline_block', 'Haken entfernt');
  eq(JSON.stringify((await api('valvetest', { reset: true })).json.results), '{}');
});

await t('Eigene OBS-Overlays (Lokale Datei): /events erlaubt nur den OBS-Absender http://absolute', async () => {
  const head = async (origin) => {
    const ac = new AbortController();
    const r = await fetch(`${base}/events`, { headers: origin ? { Origin: origin } : {}, signal: ac.signal });
    const h = r.headers.get('access-control-allow-origin');
    ac.abort();
    return h;
  };
  eq(await head('http://absolute'), 'http://absolute', 'OBS-Datei darf mitlesen');
  eq(await head('null'), null, 'abgeschotteter Rahmen einer Webseite: nein');
  eq(await head('https://example.com'), null, 'fremde Webseite: nein');
  eq(await head(null), null, 'ohne Absender (eigenes Overlay) braucht keine Freigabe');
});

await t('ffmpeg auf Knopfdruck: geprüft laden, nur ffmpeg.exe + Lizenz entpacken, danach gefunden; Entfernen', async () => {
  const dir = path.join(A.data, 'tools', 'ffmpeg');
  fs.rmSync(dir, { recursive: true, force: true });
  eq((await api('localclips')).json.ffmpegInstall.installed, false);
  eq((await api('ffmpeg/install', {})).status, 200);
  await waitFor(async () => (await api('localclips')).json.ffmpegInstall.state === 'done', 8000, 'installiert');
  const d = (await api('localclips')).json;
  yes(d.ffmpeg === true && d.ffmpegInstall.installed, 'ffmpeg wird gefunden');
  eq(fs.readdirSync(dir).sort().join(), 'LICENSE.txt,QUELLE.txt,ffmpeg.exe', 'nur das Nötige, kein ZIP-Rest');
  yes(/SHA-256 des Pakets: [0-9a-f]{64}/.test(fs.readFileSync(path.join(dir, 'QUELLE.txt'), 'utf8')), 'Herkunft festgehalten');
  eq((await api('ffmpeg/install', { remove: true })).status, 200);
  yes(!fs.existsSync(dir), 'entfernt');
});

await t('Funktions-Inventar: kein Bedienelement des Dashboards geht beim Umbau verloren', async () => {
  const inv = JSON.parse(fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'dashboard-controls.json'), 'utf8'));
  const html = dashboardSource().replace(/<script>[\s\S]*?<\/script>/g, '');
  const missing = inv.controls.filter((id) => !inv.removed[id] && !new RegExp(`\\bid="${id}"`).test(html));
  eq(JSON.stringify(missing), '[]', 'fehlende Bedienelemente');
  for (const [id, why] of Object.entries(inv.removed)) yes(typeof why === 'string' && why.length > 10, `Begründung für entferntes ${id}`);
});

await t('Dashboard im echten Browser: alle Bereiche öffnen ohne Skriptfehler (aus Teil-Dateien zusammengesetzt)', async () => {
  let chromium;
  try { ({ chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright')); } catch { skip('kein Playwright'); }
  let browser;
  try { browser = await chromium.launch(); } catch { skip('kein Browser'); }
  try {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto(`${base}/dashboard#token=${cfg.server.adminToken}`);
    await page.waitForTimeout(1500);
    for (const nav of await page.$$eval('[data-nav]', (els) => els.map((e) => e.dataset.nav))) {
      await page.click(`[data-nav="${nav}"]`);
      await page.waitForTimeout(250);
    }
    // Szene im Effekt-Editor: Felder füllen, der Ablauf erscheint als Zeitleiste
    const duck = (await st()).actions.find((a) => a.id === 'duck_spam');
    await page.click('[data-nav="effects"]');
    await page.waitForTimeout(300);
    // den "Bearbeiten"-Knopf in der Zeile dieses Effekts finden (kleinster Vorfahr mit genau einem solchen Knopf)
    const opened = await page.evaluate((title) => {
      for (const b of document.querySelectorAll('button.primary')) {
        if (!/Bearbeiten|Edit/.test(b.textContent)) continue;
        let n = b.parentElement;
        while (n && n.querySelectorAll('button.primary').length === 1 && !n.textContent.includes(title)) n = n.parentElement;
        if (n && n.textContent.includes(title) && [...n.querySelectorAll('button.primary')].filter((x) => /Bearbeiten|Edit/.test(x.textContent)).length === 1) { b.click(); return true; }
      }
      return false;
    }, duck.title);
    yes(opened, 'Bearbeiten-Knopf gefunden');
    await page.waitForSelector('#fxDlg[open]', { timeout: 3000 });
    await page.evaluate(() => { document.getElementById('fxSceneBox').open = true; });
    await page.fill('#fxSceneWarn', '5');
    await page.selectOption('#fxSceneAfter', 'jump_spam');
    await page.fill('#fxSceneDelay', '2');
    await page.selectOption('#fxSceneCleanup', 'scoreboard_block');
    const line = await page.$$eval('#fxSceneLine li', (els) => els.map((e) => e.textContent));
    eq(line.length, 5, `Szenen-Zeitleiste: ${line}`);
    yes(/5 s/.test(line[0]) && line[1] === duck.title && /2 s/.test(line[2]) && /Sprung-Spam/.test(line[3]) && /Scoreboard/.test(line[4]), `Szenen-Zeitleiste: ${line}`);
    const parts = await page.$$eval('#fxSceneAfter option', (els) => els.map((e) => e.value));
    yes(!parts.includes('duck_spam') && !parts.includes('curse'), 'keine Selbst- oder Sondereffekt-Teile in der Auswahl');
    if (process.env.UCC_SHOTS) { fs.mkdirSync(process.env.UCC_SHOTS, { recursive: true }); await page.screenshot({ path: path.join(process.env.UCC_SHOTS, 'scene-editor.png'), fullPage: true }); }
    await page.click('#fxCancel');
    // Verlauf: Klick auf eine Einlösung zeigt ihre Zeitleiste
    await page.click('[data-nav="community"]');
    await page.waitForTimeout(300);
    await page.evaluate(() => { const r = document.querySelector('#recent tr.tl-click'); r.scrollIntoView(); r.click(); });
    await page.waitForSelector('#recent tr.tl-row ol.tl li, #recent tr.tl-row p', { timeout: 3000, state: 'attached' });
    yes(await page.$$eval('#recent tr.tl-row li', (els) => els.length) > 0, 'Zeitleiste mit Schritten');
    // Optional: Bildschirmfotos jedes Bereichs in drei Breiten (Design-Prüfung): UCC_SHOTS=<Ordner>
    if (process.env.UCC_SHOTS) {
      fs.mkdirSync(process.env.UCC_SHOTS, { recursive: true });
      for (const [w, h] of [[390, 844], [820, 1180], [1440, 900], [3440, 1440]]) {
        await page.setViewportSize({ width: w, height: h });
        for (const nav of await page.$$eval('[data-nav]', (els) => [...new Set(els.map((e) => e.dataset.nav))])) {
          const btn = await page.$(`[data-nav="${nav}"]`);
          if (await btn.isVisible()) await btn.click(); else await page.evaluate((n) => document.querySelector(`[data-nav="${n}"]`).click(), nav);
          await page.waitForTimeout(300);
          await page.screenshot({ path: path.join(process.env.UCC_SHOTS, `${w}-${nav}.png`), fullPage: true });
        }
      }
      await page.setViewportSize({ width: 1280, height: 800 });
    }
    // Optional: Bild für die README mit Beispieldaten (statt der Testdaten): UCC_README_SHOTS=<Ordner>
    if (process.env.UCC_README_SHOTS) {
      fs.mkdirSync(process.env.UCC_README_SHOTS, { recursive: true });
      const demo = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
      await demo.route('**/api/status', async (route) => {
        const r = await route.fetch();
        const s = await r.json();
        const now = Date.now();
        s.bridge = { ...s.bridge, kind: 'ahk', note: '' };
        s.notes = [];
        s.gsi = { ...s.gsi, connected: true };
        Object.assign(s.state, {
          paused: false, chaos: 72,
          current: { title: 'WASD invertiert', user: 'Lena', color: '#ff4d5e', flavor: 'Vorwärts ist jetzt rückwärts.', startedAt: now - 8000, endsAt: now + 12000 },
          queue: [{ title: 'Kauf-Sperre', user: 'Tom' }, { title: 'Maus invertiert', user: 'Mia' }],
          contract: { have: 3, target: 5, done: false },
          stats: { active: true, totals: { kills: 18, deaths: 11, deathsNatural: 8, deathsChaos: 3, kd: '1.64' } },
          bitsCredit: [], golden: { pending: [{ kind: 'kill', user: 'Kai' }], round: null },
        });
        await route.fulfill({ response: r, json: s });
      });
      await demo.route('**/api/highlights', async (route) => {
        const r = await route.fetch();
        const h = await r.json();
        const now = Date.now();
        h.list = [
          { id: 3, ts: now - 4 * 60e3, vod: '1:42:10', score: 8, type: 'chaos_death', title: 'Lena schickt Maus-Drift - 7 Sekunden später tot', status: 'clip' },
          { id: 2, ts: now - 21 * 60e3, vod: '1:25:03', score: 6, type: 'clutch', title: '3 Kills trotz WASD invertiert - Runde 14', status: 'marker' },
          { id: 1, ts: now - 50 * 60e3, vod: '0:56:40', score: 5, type: 'bits_big', title: 'Goldener Kill für Kai', status: 'marker' },
        ];
        await route.fulfill({ response: r, json: h });
      });
      await demo.goto(`${base}/dashboard#token=${cfg.server.adminToken}`);
      await demo.evaluate(() => { try { sessionStorage.setItem('ucc_section', 'live'); localStorage.setItem('ucc_theme', 'dark'); } catch { /* egal */ } });
      await demo.reload();
      await demo.waitForTimeout(2500);
      // Reste der Testumgebung ausblenden (Update-Hinweis vom Test-GitHub, Toast, Testkanal-Name)
      await demo.evaluate(() => {
        document.getElementById('updateBadge').style.display = 'none';
        document.getElementById('navUpdateTag').hidden = true;
        document.querySelectorAll('.toast').forEach((t) => t.remove());
        for (const c of document.querySelectorAll('#chips .chip')) c.innerHTML = c.innerHTML.replace('testcaster', 'Mr.Unknown_GER');
      });
      await demo.screenshot({ path: path.join(process.env.UCC_README_SHOTS, 'dashboard.png') });
      await demo.close();
    }
    await page.click('[data-nav="settings"]');
    await page.waitForTimeout(600);
    yes(await page.$eval('#evRows', (e) => e.children.length) === 4, 'Ereignis-Zeilen');
    // Unterreiter statt endloser Liste: Einstellungen, OBS und ChaosCore & PC
    const tabsOf = async (nav) => { await page.click(`[data-nav="${nav}"]`); await page.waitForTimeout(250); return page.$$eval('#subtabs .subtab', (bs) => bs.map((b) => b.dataset.tab).join()); };
    // Ansicht "Einfach" (Standard): nur die Alltags-Reiter, der Rest hinter "+N weitere"
    eq(await tabsOf('settings'), 'games,safety,look,', 'Einfach: Spiele, Sicherheit, Aussehen und der Knopf für mehr');
    yes(/Weitere Reiter/.test(await page.textContent('#moreTabs')), 'Knopf für die übrigen Reiter');
    await page.click('#moreTabs'); await page.waitForTimeout(150);
    yes((await page.$$('#subtabs .subtab')).length === 6 && await page.evaluate(() => localStorage.getItem('ucc_level')) !== 'pro', '„Weitere Reiter“ öffnet sie nur hier, die gespeicherte Ansicht bleibt „Einfach“');
    eq(await tabsOf('obs'), 'conn,', 'andere Bereiche bleiben einfach');
    await page.click('[data-nav="settings"]'); await page.click('#moreTabs'); await page.waitForTimeout(150);
    eq(await tabsOf('settings'), 'games,safety,look,', 'wieder weniger Reiter');
    eq((await page.$$('#subtabs .subtab small')).length, 0, 'keine Kartenzahlen an den Reitern');
    // Suche (Strg+K) findet auch Verborgenes und springt hin
    await page.keyboard.press('Control+k'); await page.waitForTimeout(100);
    yes(await page.isVisible('#searchInput'), 'Suche öffnet mit Strg+K');
    await page.keyboard.type('Cooldown in Sekunden'); await page.waitForTimeout(100);
    yes(/Automatik/.test(await page.textContent('#searchList li[aria-selected="true"]')), 'Treffer zeigt Bereich und Reiter');
    await page.keyboard.press('Enter'); await page.waitForTimeout(300);
    yes(!(await page.isVisible('#searchInput')) && await page.isVisible('#eventsCard') && (await page.getAttribute('#subtabs .subtab.on', 'data-tab')) === 'auto', 'Treffer öffnet den verborgenen Reiter');
    yes((await page.evaluate(() => window.__uccSearch('sicherung'))).some((h) => h.text === 'Sicherungen'), 'Suche findet Kartenüberschriften');
    await page.click('[data-level-btn="pro"]'); await page.waitForTimeout(150);
    yes(await page.evaluate(() => localStorage.getItem('ucc_level')) === 'pro' && (await page.getAttribute('[data-level-btn="pro"]', 'aria-pressed')) === 'true', 'Ansicht "Alles" gemerkt');
    eq(await tabsOf('settings'), 'games,auto,safety,areas,look', 'Einstellungen: Spiele, Automatik, Sicherheit, Bereiche, Aussehen');
    await page.click('#subtabs [data-tab="games"]'); await page.waitForTimeout(150);
    yes(await page.isVisible('#gamesCard') && !(await page.isVisible('#eventsCard')), 'nur der aktive Reiter ist sichtbar');
    await page.click('#subtabs [data-tab="auto"]'); await page.waitForTimeout(150);
    yes(await page.isVisible('#eventsCard') && !(await page.isVisible('#gamesCard')), 'Reiter wechseln');
    eq(await tabsOf('obs'), 'conn,clips,scenes', 'OBS-Reiter');
    yes(await page.isVisible('#obsCard') && await page.isVisible('#obsOverlayCard') && /\/overlay/.test(await page.inputValue('#overlayUrl')), 'OBS: Verbindung und Overlay-Quelle');
    eq(await tabsOf('system'), 'update,pc,backup,extra', 'ChaosCore & PC');
    yes(await page.isVisible('#relCard'), 'Versionen unter Aktualisierung');
    await page.click('[data-nav="live"]'); await page.waitForTimeout(150);
    await page.evaluate(() => window.__uccReveal('bkCard')); await page.waitForTimeout(300);
    yes(await page.isVisible('#bkCard') && (await page.getAttribute('#subtabs .subtab.on', 'data-tab')) === 'backup', 'Sprung zu einer Karte öffnet Bereich und Reiter');
    eq(JSON.stringify(errs), '[]');
  } finally { await browser.close(); }
});

await t('Aussehen der Overlay-Fenster: Regler werden geprüft und ins Overlay übernommen, reisen mit Presets; eigenes CSS bleibt lokal', async () => {
  for (const bad of [{ queue: { theme: 'neon' } }, { queue: { accent: 'rot' } }, { queue: { opacity: 150 } }, { queue: { shape: 'stern' } }, { queue: { radius: 99 } }, { nope: {} }, { stats: {} }]) {
    eq((await api('overlay/styles', { styles: bad })).status, 400, `abgelehnt: ${JSON.stringify(bad)}`);
  }
  eq((await api('overlay/styles', { customCss: '</style><script>alert(1)</script>' })).status, 400, 'keine HTML-Tags im CSS');
  eq((await api('overlay/styles', { customCss: 'x'.repeat(20001) })).status, 400, 'zu lang');
  const r = await api('overlay/styles', { styles: { queue: { theme: 'light', accent: '#00f0ff', opacity: 60, shape: 'round', radius: 16, border: false, glow: false } }, customCss: '#queue li { font-size: 20px; }' });
  eq(JSON.stringify(r.json.styles.queue), '{"theme":"light","accent":"#00f0ff","opacity":60,"shape":"round","radius":16,"border":false,"glow":false}');
  const s1 = (await st()).state.overlay;
  eq(s1.styles.queue.theme, 'light'); eq(s1.customCss, '#queue li { font-size: 20px; }');
  const exp = (await api('profile/export', {})).json;
  eq(exp.overlay.styles.queue.theme, 'light', 'Stile gehen mit ins Preset');
  yes(!('customCss' in exp.overlay), 'eigenes CSS geht nicht ins Preset');
  // Fremdes Preset mit CSS: CSS wird nicht übernommen, Stil schon
  const foreign = JSON.parse(JSON.stringify(exp));
  foreign.overlay.customCss = 'body { display: none; }';
  foreign.overlay.styles = { chaos: { theme: 'glass', opacity: 40 } };
  const prev = (await api('profile/preview', { preset: foreign })).json;
  yes(prev.report.notImported.includes('overlay.customCss'), 'CSS steht unter "nicht übernommen"');
  yes(prev.report.overlay.changed.some((c) => c.field === 'styles'), 'Stil-Änderung wird in der Vorschau gezeigt');
  await api('profile/import', foreign);
  const s2 = (await st()).state.overlay;
  eq(s2.customCss, '#queue li { font-size: 20px; }', 'lokales CSS unverändert');
  eq(s2.styles.chaos.theme, 'glass');
  const ovl = fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8');
  yes(/function applyStyles/.test(ovl) && /\.panel\.st-light/.test(ovl) && /id="customCss"/.test(ovl), 'Overlay setzt Stile und eigenes CSS um');
  await api('overlay/styles', { styles: {}, customCss: '' });
});
await t('Spiel-Profile: CS2 und Project Zomboid (2.2), unbekanntes Profil wird abgelehnt, alte Fortnite-Einstellung wird zu CS2', async () => {
  const before = await st();
  eq(before.game.profile, 'cs2');
  eq(JSON.stringify(before.game.profiles.map((p) => p.id)), '["cs2","pz"]');
  eq((await api('game/profile', { id: 'fortnite' })).status, 400, 'Fortnite gibt es nicht mehr');
  eq((await api('game/profile', { id: 'nicht_existent' })).status, 400);
});
await t('Profil-Selbsttest: prüft jede Aktion gegen die Tastenbelegung, meldet kaputte Tasten verständlich statt mit Absturz', async () => {
  const good = await api('game/selftest');
  yes(good.json.allOk, `Selbsttest sollte mit der mitgelieferten Belegung fehlerfrei sein: ${JSON.stringify(good.json)}`);
  yes(good.json.results.length > 0, 'Selbsttest hat keine Aktionen geprüft');
  yes(good.json.results.every((r) => r.ok && !r.error), 'Es dürfen hier noch keine Fehler gemeldet werden');
  yes(good.json.results.some((r) => r.id === 'shift_police'), 'shift_police sollte Teil des Selbsttests sein');

  // Eine Aktion absichtlich kaputt machen (Taste, die es in der Belegung nicht gibt) und
  // wieder prüfen: muss verständlich gemeldet werden, nicht mit einem rohen Absturz enden.
  const actionsPath = path.join(A.data, 'actions.json');
  const original = fs.readFileSync(actionsPath, 'utf8');
  try {
    const raw = JSON.parse(original);
    const broken = raw.actions.find((a) => a.id === 'shift_police');
    yes(!!broken, 'shift_police nicht in actions.json gefunden');
    broken.effect.steps = ['hold @diese_taste_gibt_es_nicht 5000'];
    fs.writeFileSync(actionsPath, JSON.stringify(raw, null, 2));

    const bad = await api('game/selftest');
    eq(bad.status, 200, 'Selbsttest darf bei einer kaputten Aktion nicht abstürzen');
    yes(!bad.json.allOk, 'Selbsttest sollte die kaputte Aktion jetzt melden');
    const r = bad.json.results.find((x) => x.id === 'shift_police');
    yes(r && r.ok === false && typeof r.error === 'string' && r.error.length > 0, `kaputte Aktion ohne verständlichen Fehlertext: ${JSON.stringify(r)}`);
    const others = bad.json.results.filter((x) => x.id !== 'shift_police');
    yes(others.every((x) => x.ok), 'unbeteiligte Aktionen sollten weiterhin fehlerfrei sein');
  } finally {
    fs.writeFileSync(actionsPath, original); // Belegung für nachfolgende Tests wiederherstellen
  }
});
await t('Abgelaufener Login (App "Vertraulich"): Start ins Dashboard, Hinweis auf den App-Typ, Schnell-Anmeldung ohne Neustart', async () => {
  const dir = path.join(tmp, 'relogin');
  fs.cpSync(A.data, path.join(dir, 'data'), { recursive: true });
  const home = path.join(dir, 'home');
  fs.mkdirSync(home, { recursive: true });
  const cfgFile2 = path.join(dir, 'data', 'config.json');
  const cfg2 = JSON.parse(fs.readFileSync(cfgFile2, 'utf8'));
  const port2 = 20000 + Math.floor(Math.random() * 20000);
  cfg2.server.port = port2;
  delete cfg2.twitch.clientType;
  fs.writeFileSync(cfgFile2, JSON.stringify(cfg2, null, 2));
  // Login nach 4 Stunden: Access-Token abgelaufen, Verlängern scheitert am fehlenden Client-Secret.
  const tokFile = path.join(dir, 'data', 'tokens.json');
  fs.writeFileSync(tokFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(tokFile, 'utf8')), expiresAt: Date.now() - 1000 }));
  mock.st.confidential = true;
  const env = { ...process.env, ...mock.env, HOME: home, UCC_DATA_DIR: path.join(dir, 'data'), UCC_NO_OPEN: '1', NO_COLOR: '1', UCC_BRIDGE: 'mock', UCC_POLL_SCALE: '0.01' };
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'src/server.js')], { env, cwd: ROOT });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  const H = { 'x-admin-token': cfg2.server.adminToken, 'Content-Type': 'application/json' };
  const b2 = `http://localhost:${port2}`;
  const status = async () => (await fetch(`${b2}/api/status`, { headers: H })).json();
  try {
    await waitFor(() => /läuft\./.test(out), 10000, 'Server-Startmeldung trotz abgelaufenem Login');
    const r = await fetch(`${b2}/`, { redirect: 'manual' });
    eq(r.headers.get('location'), '/dashboard', 'mit abgelaufenem Login muss der Start im Dashboard landen, nicht in der Einrichtung');
    const s1 = await waitFor(async () => { const s = await status(); return s.twitch.status === 'auth_failed' && s; }, 8000, 'Status auth_failed');
    eq(s1.twitch.clientType, 'confidential', 'App-Typ "Vertraulich" muss erkannt werden');
    eq(JSON.parse(fs.readFileSync(cfgFile2, 'utf8')).twitch.clientType, 'confidential', 'App-Typ wird gespeichert');
    const page = await (await fetch(`${b2}/dashboard`)).text();
    yes(/id="reloginBox"/.test(page) && /id="reloginBtn"/.test(page) && /id="confidentialBox"/.test(page), 'Schnell-Anmeldung/Hinweis fehlen im Dashboard');
    // Schnell-Anmeldung (Device-Code) aus dem Dashboard
    const st1 = await (await fetch(`${b2}/setup/api/login/start`, { method: 'POST', headers: H, body: '{}' })).json();
    eq(st1.state, 'waiting');
    yes(/^[A-Z0-9]+$/.test(st1.userCode), 'Code fehlt');
    const v = await waitFor(async () => { const x = await (await fetch(`${b2}/setup/api/login/status`, { headers: H })).json(); return x.state !== 'waiting' && x; }, 15000, 'Login abgeschlossen');
    eq(v.state, 'ok', `Login: ${JSON.stringify(v)}`);
    eq(v.clientType, 'confidential', 'auch die neue Anmeldung meldet den App-Typ');
    const rl = await fetch(`${b2}/api/twitch/reload`, { method: 'POST', headers: H, body: '{}' });
    eq(rl.status, 200);
    await waitFor(async () => (await status()).twitch.status === 'connected', 10000, 'nach der Schnell-Anmeldung ohne Neustart wieder mit Twitch verbunden');
    const sum = await (await fetch(`${b2}/setup/api/summary`, { headers: H })).json();
    eq(sum.twitch.clientType, 'confidential', 'Einrichtung kennt den App-Typ (Warnung in Schritt 3)');
  } finally {
    mock.st.confidential = false;
    p.kill();
  }
});
await t('Nur ein Fenster: Dashboard und Einrichtung schließen ältere Fenster, Einrichtung springt per #step', async () => {
  for (const f of ['dashboard', 'setup']) {
    const page = await fullPage(f);
    yes(/new BroadcastChannel\('chaoscore-window'\)/.test(page) && /window\.close\(\)/.test(page), `${f}: Einzelfenster-Logik fehlt`);
    yes(!/location\.href\s*=/.test(page), `${f}: Seitenwechsel sollen location.replace nutzen (sonst lässt sich das alte Fenster nicht schließen)`);
  }
  const setupPage = await fullPage('setup');
  yes(/get\('step'\)/.test(setupPage) && /id="okConfidential"/.test(setupPage), 'Einrichtung: #step oder App-Typ-Warnung fehlt');
  const { needsSecret } = await import('../src/twitch.js');
  yes(needsSecret({ status: 400, message: 'missing client secret' }) && !needsSecret({ status: 400, message: 'Invalid refresh token' }), 'Erkennung "Vertraulich"');
});
await t('KI baut Zomboid-Effekte nur aus Bausteinen: ungültiger Vorschlag wird korrigiert oder abgelehnt, Übernehmen prüft erneut', async () => {
  const wasAi = (await api('ai')).json.connected;
  if (!wasAi) yes((await api('ai/connect', { provider: 'gemini', key: upMock.st.aiKey })).json.ok, 'KI verbunden');
  try {
    eq((await api('pz/idea', { idea: 'x' })).status, 400, 'zu kurz');
    const r = (await api('pz/idea', { idea: 'Ein Zuschauer schenkt mir eine Pfanne' })).json;
    yes(r.ok && r.proposal.effect.game.cmd === 'give' && r.proposal.title === 'Pfanne vom Chat', JSON.stringify(r));
    const bad = structuredClone(r.proposal); bad.effect.game.args = { items: [['Base.Pan']], code: 'os.execute()' };
    eq((await api('pz/idea/apply', { proposal: bad })).status, 400, 'unbekannter Wert wird abgelehnt');
    const bad2 = structuredClone(r.proposal); bad2.effect.game.cmd = 'lua';
    eq((await api('pz/idea/apply', { proposal: bad2 })).status, 400, 'unbekannter Baustein wird abgelehnt');
    const ok = (await api('pz/idea/apply', { proposal: r.proposal })).json;
    yes(ok.ok && ok.id, JSON.stringify(ok));
    const saved = JSON.parse(fs.readFileSync(path.join(A.data, 'actions-pz.json'), 'utf8')).actions.find((a) => a.id === ok.id);
    yes(saved && saved.custom && saved.effect.game.cmd === 'give' && saved.effect.game.args.name === '{user}s Pfanne', JSON.stringify(saved));
  } finally { if (!wasAi) await api('ai/remove', {}); }
});

await t('Einrichtung: "Welche Spiele streamst du?" speichert die Auswahl, nur Zomboid überspringt die CS2-Dateien, Mod-Installation im Einrichtungsfenster', async () => {
  const s0 = (await setupApi('summary')).json;
  yes(s0.games && s0.games.profiles.some((p) => p.id === 'pz') && s0.pz && typeof s0.pz.installed === 'boolean', JSON.stringify(s0.games));
  const html = fs.readFileSync(path.join(ROOT, 'web', 'setup.html'), 'utf8');
  yes(html.includes('id="gameChoice"') && html.includes('id="s4pz"') && /if \(!streams\('cs2'\)\) \{ go\(5\); return; \}/.test(html), 'Einrichtung kennt die Spiele-Auswahl');
  eq((await setupApi('games', { games: [] })).status, 400, 'mindestens ein Spiel');
  let r = (await setupApi('games', { games: ['cs2', 'pz'] })).json;
  eq(JSON.stringify([r.games, r.active]), '[["cs2","pz"],"cs2"]');
  fs.mkdirSync(path.join(A.home, 'Zomboid'), { recursive: true });
  r = (await setupApi('pz/install', {})).json;
  yes(r.ok && r.pz.installed, JSON.stringify(r));
  r = (await setupApi('games', { games: ['cs2'] })).json;
  eq(JSON.stringify(r.games), '["cs2"]');
});

await t('CS2-Binds heißen chaoscore.cfg: alte unknown_chat_control.cfg wird ersetzt, eigene Zeile in autoexec umgestellt, andere Zeilen bleiben', async () => {
  const { installCs2Files, cs2FilesInstalled } = await import('../src/cs2.js');
  const d = fs.mkdtempSync(path.join(tmp, 'cs2mig-'));
  fs.writeFileSync(path.join(d, 'unknown_chat_control.cfg'), '// alt');
  fs.writeFileSync(path.join(d, 'autoexec.cfg'), 'fps_max 300\nexec unknown_chat_control\nbind f5 "say hi"\n');
  eq(cs2FilesInstalled(d).binds, true, 'alte Datei zählt als vorhanden (Auto-Update beim Start greift)');
  installCs2Files(d, 3001, 'tok', {}, (await import('../src/games/index.js')).CS2_PROFILE.keyDefaults);
  const auto = fs.readFileSync(path.join(d, 'autoexec.cfg'), 'utf8');
  yes(!fs.existsSync(path.join(d, 'unknown_chat_control.cfg')) && fs.existsSync(path.join(d, 'chaoscore.cfg')), 'Datei ersetzt');
  eq((auto.match(/exec chaoscore/g) || []).length, 1, auto);
  yes(!/unknown_chat_control/.test(auto) && /fps_max 300/.test(auto) && /bind f5 "say hi"/.test(auto), auto);
  installCs2Files(d, 3001, 'tok', {}, (await import('../src/games/index.js')).CS2_PROFILE.keyDefaults);
  eq((fs.readFileSync(path.join(d, 'autoexec.cfg'), 'utf8').match(/exec chaoscore/g) || []).length, 1, 'nicht doppelt');
  yes(cs2FilesInstalled(d).autoexec, 'autoexec erkannt');
});

await t('Effekt-Clips: vom Start bis zum Ende des Effekts, lokal und als Twitch-Clip passender Länge, nur bei großen Effekten (Standard)', async () => {
  const { Highlights, normalizeHighlights } = await import('../src/highlights.js');
  const { normalizeLocalClips } = await import('../src/local-clips.js');
  const hdb = openStatsDb(path.join(tmp, 'eff.db'));
  const clips = []; const saved = [];
  const fakeTw = { hasScope: () => true, getStream: async () => ({ started_at: new Date(Date.now() - 60000).toISOString() }), createMarker: async () => ({ id: 'm' }), createClip: async (o) => { clips.push(o); return { id: 'c', edit_url: 'e' }; }, getClip: async () => null };
  const cfgE = { highlights: normalizeHighlights({}), localClips: normalizeLocalClips({ enabled: true }) };
  eq(cfgE.localClips.effectClips, 'big', 'Standard: große Effekte');
  const fakeLocal = { ready: () => true, captureNow: (row) => { saved.push(row); return true; }, bufferSec: () => 30 };
  const warns = [];
  const h = new Highlights({ cfg: cfgE, db: hdb, twitch: fakeTw, gsi: { get: () => ({}) }, logger: { info() {}, warn: (m) => warns.push(m) }, clipDelayMs: 10, localClips: fakeLocal });
  await h.setLive(true);
  const t0 = Date.now() - 20000;
  eq(h.effectClip({ user: 'klein', title: 'Kaffee', cost: 250, startedAt: t0, endedAt: Date.now() }), null, 'kleiner Effekt: kein Clip');
  const row = h.effectClip({ user: 'bitsfan', title: 'Horde', bits: 1000, startedAt: t0, endedAt: Date.now() });
  yes(row && saved.length === 1 && /bitsfan: Horde \(1000 Bits\)/.test(row.title), JSON.stringify(row));
  await sleep(50);
  eq(clips.length, 1, 'Twitch-Clip');
  eq(clips[0].duration, 25, 'Länge = Effekt (20 s) + 5 s Vorlauf');
  h.effectClip({ user: 'lang', title: 'Letzte Chance', bits: 2500, startedAt: Date.now() - 70000, endedAt: Date.now() });
  await sleep(50);
  eq(clips.at(-1).duration, 60, 'Twitch höchstens 60 s');
  yes(warns.some((w) => /Wiederholungspuffer hält nur 30 s/.test(w)), 'Hinweis: Puffer zu kurz für langen Effekt');
  cfgE.localClips.effectClips = 'all';
  yes(h.effectClip({ user: 'klein', title: 'Kaffee', cost: 250, startedAt: t0, endedAt: Date.now() }), '"bei jedem Effekt"');
  cfgE.localClips.effectClips = 'off';
  eq(h.effectClip({ user: 'x', title: 'y', bits: 5000, startedAt: t0, endedAt: Date.now() }), null, 'aus');
  h.close(); hdb.close?.();
});

await t('Project-Zomboid-Mod (echtes Lua) gegen nachgebaute Spiel-Funktionen: Protokoll, kein Nachholen nach dem Laden, Budget, Gnadenregel, Pause', async () => {
  const py = spawnSync('python3', [path.join(ROOT, 'test', 'pz-mod-lua.py')], { encoding: 'utf8', timeout: 60000 });
  const out = `${py.stdout || ''}${py.stderr || ''}`;
  if (py.error || /PZ-LUA-SKIP/.test(out)) {
    // In der CI (GitHub setzt CI=true) oder mit UCC_REQUIRE_LUA=1 ist ein übersprungener Lua-Test ein Fehler:
    // die Zomboid-Mod ist ein Kernteil und darf nicht unbemerkt ungeprüft bleiben.
    if (process.env.CI === 'true' || process.env.UCC_REQUIRE_LUA === '1') throw new Error('Lua-Test der Zomboid-Mod nicht gelaufen: Python mit "lupa" fehlt (pip install lupa)');
    skip('Python mit "lupa" fehlt - pip install lupa');
  }
  yes(py.status === 0 && /PZ-LUA-OK/.test(out), out.slice(-1500));
  // Katalog: jede Zomboid-Aktion nutzt einen Baustein, den die Mod kennt
  const luaDir = path.join(ROOT, 'games', 'pz', 'mod', 'ChaosCore', '42', 'media', 'lua', 'server', 'ChaosCore');
  const lua = ['CCEffects.lua', 'CCMore.lua', 'CCWild.lua'].map((f) => fs.readFileSync(path.join(luaDir, f), 'utf8')).join('\n');
  const { PZ_BLOCKS } = await import('../src/games/pz-blocks.js');
  for (const b of Object.keys(PZ_BLOCKS)) yes(new RegExp(`B\\.${b} = function`).test(lua), `Baustein ${b} fehlt in der Mod`);
  const { withBalance } = await import('../src/games/pz-blocks.js');
  yes(!withBalance('zombies', { count: 2 }, 'hard').noMercy && withBalance('zombies', { count: 2 }, 'hard', { mercy: false }).noMercy === true && !withBalance('give', {}, 'hard', { mercy: false }).noMercy, 'Schonung aus nur für Chaos-Bausteine');
});

await t('Zuschauer simulieren (CS2): Kanalpunkte und Bits nach Betrag, Cooldown wie echt, Overlay-Verlauf, keine Statistik und kein Twitch', async () => {
  const before = await st();
  const statusCalls = Object.keys(mock.st.redemptionStatus).length;
  const hallBefore = JSON.stringify(before.state.hall);
  const act = before.actions.find((a) => a.enabled && a.id === 'ceasefire') || before.actions.find((a) => a.enabled && !a.special);
  eq((await api('simulate', { kind: 'points', id: 'gibtsnicht' })).status, 400, 'unbekannte Belohnung');
  const idle = () => waitFor(async () => { const x = (await st()).state; return !x.current && !x.queue.length; }, 15000, 'Simulation fertig');
  // Ohne Angabe nur die Vorschau: nichts läuft, nichts wird eingereiht
  const n0 = events.length;
  let r = (await api('simulate', { kind: 'points', id: act.id, user: 'SimFan', ignoreCooldown: true })).json;
  yes(r.ok && r.preview && !r.queued && r.target === 'preview' && r.title === act.title, JSON.stringify(r));
  await sleep(200);
  yes(!events.slice(n0).some((e) => e.type === 'fx' && e.fx.user === 'SimFan'), 'Vorschau erscheint nicht einmal im Overlay');
  eq((await api('simulate', { kind: 'points', id: act.id, target: 'simworld' })).status, 400, 'simulierte Welt gibt es hier nicht');
  // Eigene Abklingzeit (12 s im Test): unabhängig davon, was frühere Tests in der Gruppe ausgelöst haben
  yes((await api('action/update', { id: act.id, cooldownSec: 600 })).json.ok, 'eigene Abklingzeit');
  // Nur Overlay: zu sehen, aber folgenlos - kein Verlauf, keine Abklingzeit
  r = (await api('simulate', { kind: 'points', id: act.id, user: 'SimFan', dry: true, ignoreCooldown: true })).json;
  yes(r.ok && r.queued && r.op && r.title === act.title, JSON.stringify(r));
  await waitFor(() => events.slice(n0).some((e) => e.type === 'fx' && e.fx.type === 'alert' && e.fx.user === 'SimFan'), 8000, 'im Overlay gezeigt');
  await idle();
  const op = (await api('simulate/status', { op: r.op })).json;
  yes(op.state === 'done' && op.confirmed === false && op.target === 'overlay', JSON.stringify(op));
  yes(!(await st()).state.history.some((h) => h.user === 'SimFan'), 'kein Eintrag im Verlauf');
  r = (await api('simulate', { kind: 'points', id: act.id, user: 'SimFan', dry: true })).json;
  yes(r.queued, `die Probe hat keine Abklingzeit gesetzt: ${JSON.stringify(r)}`);
  await idle();
  // Im Spiel: wie ein echter Zuschauer, danach gilt der Cooldown
  r = (await api('simulate', { target: 'game', kind: 'points', id: act.id, user: 'SimFan', ignoreCooldown: true })).json;
  yes(r.queued, JSON.stringify(r));
  await waitFor(async () => (await st()).state.history.some((h) => h.user === 'SimFan' && h.title === act.title), 8000, 'Simulation im Overlay-Verlauf');
  r = (await api('simulate', { target: 'game', kind: 'points', id: act.id, user: 'SimFan' })).json;
  yes(r.ok && !r.queued && /Cooldown/.test(r.reason), `Cooldown wie bei echten Zuschauern: ${JSON.stringify(r)}`);
  await api('action/update', { id: act.id, cooldownSec: null });
  eq((await api('simulate', { kind: 'bits', bits: 50 })).status, 400, '50 Bits erreichen keine Stufe');
  const bm = (await st()).bitsMenu.enabled;
  if (bm) await api('bitsmenu', { enabled: false });
  r = (await api('simulate', { kind: 'bits', bits: 520, user: 'BitsSim', dry: true, ignoreCooldown: true })).json;
  const tiers = (await st()).bitsActions.filter((a) => a.enabled && a.cost <= 520);
  const want = tiers.reduce((b, a) => (a.cost > b.cost ? a : b));
  yes(r.ok && r.title === want.title && r.bits === 520, `höchste erreichte Stufe (${want.title}): ${JSON.stringify(r)}`);
  if (bm) await api('bitsmenu', { enabled: true });
  await sleep(1500);
  const after = await st();
  eq(JSON.stringify(after.state.hall), hallBefore, 'keine Statistik/Rangliste');
  eq(Object.keys(mock.st.redemptionStatus).length, statusCalls, 'kein Twitch-Einlösungsstatus');
  // Zomboid-Effekte zeigen im Dashboard, was im Spiel passiert (nicht mehr "nur Overlay")
  const { describeAction } = await import('../src/effect-builder.js');
  const pzAct = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'actions.pz.default.json'), 'utf8')).actions.find((a) => a.id === 'pz_behind');
  yes(/3 Zombies erscheinen hinter dir/.test(describeAction(pzAct, 'de')), describeAction(pzAct, 'de'));
});

await t('Spielwechsel CS2 <-> Project Zomboid: Belohnungen auf Twitch umgeschaltet, Bits pro Spiel, Mod-Befehle mit Spendernamen, Gnadenregel erstattet, Mod-Installation', async () => {
  const pzLua = path.join(A.home, 'Zomboid', 'Lua');
  const pzm = startPzMock(pzLua);
  const bmWas = (await st()).bitsMenu.enabled;
  try {
    await api('bitsmenu', { enabled: false });
    let r = (await api('games', { games: ['cs2', 'pz'] })).json;
    eq(JSON.stringify([r.games, r.profile]), '[["cs2","pz"],"cs2"]', 'Spiele-Liste');
    eq((await api('games', { games: ['nope'] })).status, 400, 'unbekanntes Spiel');
    const cs2On = mock.st.rewards.filter((x) => x.is_enabled !== false).map((x) => x.id);
    yes(cs2On.length > 3, 'CS2-Belohnungen vorhanden');
    // -> Project Zomboid
    r = (await api('game/profile', { id: 'pz' })).json;
    yes(r.changed && r.twitch.done && !r.twitch.errors.length, JSON.stringify(r).slice(0, 600));
    yes(r.twitch.deleted >= cs2On.length && r.twitch.report.ok, 'alle CS2-Belohnungen gelöscht');
    yes(cs2On.every((id) => !mock.st.rewards.some((x) => x.id === id)) && !rw('Shift-Polizei'), 'keine CS2-Reste auf Twitch');
    yes(rw('Verband vom Chat') && mock.st.rewards.find((x) => x.title === 'Verband vom Chat').is_enabled !== false, 'PZ-Belohnung angelegt und an');
    let s1 = await st();
    eq(JSON.stringify([s1.game.profile, s1.game.kind, s1.game.theme]), '["pz","mod","zomboid"]');
    yes(s1.bitsActions.some((a) => a.id === 'pz_bits_behind') && !s1.bitsActions.some((a) => a.id === 'bits_golden_kill'), 'Bits-Leiter des Spiels');
    // Hilfe und Chaos: ab Werk "Beides für alle" - Kanalpunkte (Kern-Effekte) und Bits helfen und schaden
    eq(s1.game.directionMode, 'all', 'Vorgabe');
    const dirOnly = (l) => l.filter((a) => a.direction && !a.custom); // mitgelieferte Effekte
    yes(dirOnly(s1.actions).length === 184 && dirOnly(s1.actions).every((a) => a.enabled === !!a.core) && dirOnly(s1.bitsActions).every((a) => a.enabled === !a.hardcore), 'ab Werk: Punkte Kern-Effekte beider Richtungen (Twitch-Grenze), Bits alles außer Hardcore');
    yes(rw('Besuch von hinten') && rw('Verband vom Chat'), 'Chaos- und Hilfe-Effekt als Belohnung angelegt');
    eq(dirOnly(s1.actions).filter((a) => a.enabled).length, 20, '20 Kern-Effekte ab Werk');
    let dr0 = (await api('pz/direction', { mode: 'points-help' })).json;
    yes(dr0.ok && !dr0.twitch.errors.length, JSON.stringify(dr0).slice(0, 400));
    s1 = await st();
    yes(dirOnly(s1.actions).every((a) => a.enabled === (a.direction === 'help' && a.core)) && dirOnly(s1.bitsActions).every((a) => a.enabled === (a.direction === 'harm' && !a.hardcore)), 'Punkte helfen, Bits schaden, Hardcore aus');
    yes(!mock.st.rewards.some((x) => x.title === 'Besuch von hinten'), 'Chaos-Effekt nicht mehr als Belohnung');
    eq((await api('pz/direction', { mode: 'quatsch' })).status, 400, 'unbekannte Vorgabe');
    let dr = (await api('pz/direction', { mode: 'points-harm' })).json;
    yes(dr.ok && dr.changed >= 36 && dr.twitch && !dr.twitch.errors.length, JSON.stringify(dr).slice(0, 400));
    s1 = await st();
    yes(dirOnly(s1.actions).every((a) => a.enabled === (a.direction === 'harm' && a.core)) && dirOnly(s1.bitsActions).every((a) => a.enabled === (a.direction === 'help')), 'umgekehrt');
    const twr = (t) => mock.st.rewards.find((x) => x.title === t);
    yes(twr('Besuch von hinten') && twr('Besuch von hinten').is_enabled !== false && !twr('Verband vom Chat'), 'Twitch folgt der Vorgabe (Hilfe gelöscht, Chaos angelegt)');
    eq(mock.st.rewards.length, (await st()).actions.filter((a) => a.enabled).length, 'auf Twitch genau die eingeschalteten Effekte');
    dr = (await api('pz/direction', { mode: 'all' })).json;
    yes(dr.ok && dirOnly((await st()).actions).every((a) => a.enabled === a.core) && dirOnly((await st()).bitsActions).every((a) => a.enabled === !a.hardcore), 'beides überall (Kanalpunkte: Kern-Effekte)');
    // gleiche Bits-Stufe: die Cheer-Nachricht entscheidet, sonst Chaos
    eq((await api('simulate', { kind: 'bits', bits: 300, user: 'BitsSim', dry: true, ignoreCooldown: true, message: 'Cheer300 hilfe!' })).json.title, 'Taschenlampe vom Chat');
    eq((await api('simulate', { kind: 'bits', bits: 300, user: 'BitsSim', dry: true, ignoreCooldown: true })).json.title, 'Stolperfalle');
    // Effektname in der Cheer-Nachricht wählt genau diese Stufe (wenn der Betrag reicht), auch unter dem Höchstbetrag
    eq((await api('simulate', { kind: 'bits', bits: 2000, user: 'BitsSim', dry: true, ignoreCooldown: true, message: 'Cheer2000 taschenlampe vom chat bitte' })).json.title, 'Taschenlampe vom Chat');
    const helpT = (await api('simulate', { kind: 'bits', bits: 2000, user: 'BitsSim', dry: true, ignoreCooldown: true, message: 'Cheer2000 hilfe' })).json.title;
    eq((await st()).bitsActions.find((a) => a.title === helpT)?.direction, 'help', `hilfe: höchste Hilfe-Stufe (${helpT})`);
    // einzeln umschalten -> "Eigene Auswahl"
    await api('action', { id: 'pz_axe', enabled: false });
    eq((await st()).game.directionMode, 'custom', 'Einzelschalter');
    await api('action', { id: 'pz_axe', enabled: true });
    await waitFor(async () => (await st()).game.link?.connected, 4000, 'Mod verbunden');
    const items = JSON.parse(fs.readFileSync(path.join(pzLua, 'chaoscore_items.json'), 'utf8')).items;
    yes(items.some((alts) => alts.includes('Base.Axe')), 'Gegenstandsliste für die Mod');
    // Einlösung -> Mod-Befehl mit Zuschauername, quittiert -> erledigt
    const id1 = await redeemFree('Verband vom Chat', 'Zuschauer123');
    await done(id1);
    const c1 = pzm.st.calls.find((c) => c.cmd === 'give');
    yes(c1 && c1.user === 'Zuschauer123' && c1.args.name === '{user}s Verband' && c1.args.items[0].includes('Base.Bandage'), JSON.stringify(c1));
    // Gnadenregel: Mod lehnt ab -> Punkte zurück, verständlicher Grund
    pzm.st.answer.zombies = { ok: false, err: 'mercy', msg: 'mercy: Leben zu niedrig' };
    const nz = pzm.st.calls.filter((c) => c.cmd === 'zombies').length;
    const id2 = redeem('Besuch von hinten', 'Zuschauer123'); // erste Einlösung dieser Stufe: kein Cooldown im Weg
    await done(id2, 'CANCELED');
    yes(pzm.st.calls.filter((c) => c.cmd === 'zombies').length === nz + 1, 'die Mod wurde gefragt (Ablehnung kam von ihr)');
    yes(/Gnadenregel/.test(await reasonOf('pz_behind') || ''), await reasonOf('pz_behind'));
    const c2 = pzm.st.calls.filter((c) => c.cmd === 'zombies').at(-1);
    eq(JSON.stringify([c2.args.count, c2.args.maxActive, c2.args.mercyHp]), '[3,25,35]', 'Balance "Ausgewogen" wird mitgeschickt');
    // Balance "sanft": weniger Zombies
    delete pzm.st.answer.zombies;
    eq((await api('pz', { balance: 'gentle' })).json.settings.balance, 'gentle');
    mock.cheer({ bits: 500, user: 'bitsfan', message: 'Cheer500' });
    await waitFor(() => pzm.st.calls.filter((c) => c.cmd === 'zombies').length >= 2, 6000, 'Bits-Stufe Unruhe');
    const c3 = pzm.st.calls.filter((c) => c.cmd === 'zombies').at(-1);
    eq(JSON.stringify([c3.user, c3.args.count, c3.args.maxActive]), '["bitsfan",2,12]', 'Bits: 4 x 0,6 = 2, Obergrenze sanft');
    await api('pz', { balance: 'balanced' });
    // Pause im Spiel: Effekt wartet statt verloren zu gehen
    pzm.st.paused = true;
    await sleep(300);
    const n0 = pzm.st.calls.length;
    const id3 = await redeemFree('Kaffee vom Chat', 'Zuschauer123');
    await sleep(800);
    eq(pzm.st.calls.length, n0, 'nichts ausgeführt, solange pausiert');
    pzm.st.paused = false;
    await done(id3);
    // Statistik: Hilfe, Geschenke, Kills aus dem Herzschlag, Tod durch Chaos (kurz nach den Bits von bitsfan)
    let ps = (await st()).game.pzStats.session;
    yes(ps.help >= 2 && ps.gifts >= 1 && ps.harm >= 1 && ps.helpers.some((h) => h.user === 'Zuschauer123') && ps.harmers.some((h) => h.user === 'bitsfan'), JSON.stringify(ps).slice(0, 500));
    pzm.st.kills += 3;
    await waitFor(async () => (await st()).game.pzStats.session.kills >= 3, 4000, 'Kills aus dem Herzschlag');
    // Mehr Statistik (Mod 1.3.0): Strecke, Schüsse, Bisse - Unterschiede je Figur, Stream und Season
    pzm.st.track = { walked: 100, shots: 0, bites: 0 };
    await sleep(1500);
    pzm.st.track = { walked: 1350, shots: 4, bites: 1 };
    await waitFor(async () => { const x = (await st()).game.pzStats; return x.tracking && x.session.track.walked === 1250 && x.figure.track.shots === 4 && x.season.track.bites === 1; }, 4000, 'Strecke, Schüsse, Bisse aus dem Herzschlag');
    const ne = events.length;
    pzm.st.alive = false;
    await waitFor(async () => (await st()).game.pzStats.session.chaosDeaths === 1, 4000, 'Tod durch Chaos');
    ps = (await st()).game.pzStats.session;
    eq(JSON.stringify([ps.deaths, ps.fatal[0]?.user]), '[1,"bitsfan"]', 'wer dich erwischt hat');
    const pzAll = (await st()).game.pzStats;
    yes(pzAll.lastFigure?.track.walked === 1250 && pzAll.lastFigure.by === 'bitsfan' && pzAll.lastFigure.kills >= 3 && pzAll.figure.track.walked === 0, 'Nachruf der Figur, neue Figur beginnt bei null');
    yes(events.slice(ne).some((e) => e.type === 'fx' && e.fx.type === 'pz_moment' && e.fx.user === 'bitsfan' && Number.isInteger(e.fx.afterSec) && e.fx.afterSec >= 0), 'Overlay-Meldung mit Abstand in Sekunden');
    const wd = (await api('world')).json;
    yes(wd.recent.some((e) => e.type === 'death' && e.user === 'bitsfan') && wd.recent.some((e) => e.type === 'effect' && e.user === 'Zuschauer123' && e.data.direction === 'help') && wd.people.length >= 2, JSON.stringify(wd).slice(0, 400));
    pzm.st.alive = true;
    await waitFor(async () => (await st()).game.link?.alive, 4000, 'Figur lebt wieder');
    yes((await st()).game.pzStats.season.chaosDeaths >= 1, 'Season zählt mit');
    // Simulation über die Mod: Zuschauername und Balance-Werte kommen an, Vorschau zeigt den Baustein
    const nzz = pzm.st.calls.filter((c) => c.cmd === 'zombies').length;
    let sr = (await api('simulate', { target: 'game', kind: 'points', id: 'pz_horde', user: 'SimFan', ignoreCooldown: true })).json;
    yes(sr.ok && sr.queued && sr.plan?.cmd === 'zombies' && sr.plan.args.count === 10 && sr.plan.args.form === 'two_sides' && sr.plan.args.maxActive === 25, JSON.stringify(sr));
    await waitFor(() => pzm.st.calls.filter((c) => c.cmd === 'zombies').length > nzz, 6000, 'Simulation erreicht die Mod');
    const cs = pzm.st.calls.filter((c) => c.cmd === 'zombies').at(-1);
    eq(JSON.stringify([cs.user, cs.args.count]), '["SimFan",10]');
    await waitFor(async () => (await st()).game.lastResult?.user === 'SimFan', 4000, 'Quittung der Mod im Dashboard');
    yes(!(await st()).game.pzStats.session.harmers.some((h) => h.user === 'SimFan'), 'Simulation zählt nicht in der Statistik');
    eq((await api('pz/stats/reset', { scope: 'session' })).json.stats.session.help, 0, 'Stream-Werte zurückgesetzt');
    yes((await st()).game.pzStats.season.help >= 2, 'Season bleibt');
    // Helfer gegen Chaos: zwei Gemeinschaftskonten, Kanalpunkte und Bits zählen gleich, Helfer schwächen Chaos ab
    eq((await api('factions', { softenCost: 0 })).status, 400, 'Preis 0 abgelehnt');
    let fa = (await api('factions', { enabled: true, softenCost: 2, reset: true })).json;
    eq(JSON.stringify(fa.state), '{"help":0,"chaos":0,"softened":0,"softenCost":2}');
    await done(await redeemFree('Verband vom Chat', 'Helfer1'));
    await done(await redeemFree('Kaffee vom Chat', 'Helfer2'));
    eq((await st()).state.factions.help, 2, 'zwei Hilfen gezählt');
    const nzF = pzm.st.calls.filter((c) => c.cmd === 'zombies').length;
    const fxF = events.length;
    const idF = await redeemFree('Besuch von hinten', 'Chaot1');
    await done(idF);
    const cF = pzm.st.calls.filter((c) => c.cmd === 'zombies');
    yes(cF.length > nzF, 'Chaos-Effekt lief');
    eq(cF.at(-1).args.count, 2, 'abgeschwächt: 3 Zombies x 0,6 = 2');
    fa = (await st()).state.factions;
    eq(JSON.stringify([fa.help, fa.chaos, fa.softened]), '[0,1,1]', 'Helfer-Punkte ausgegeben, Chaos gezählt');
    yes(events.slice(fxF).some((e) => e.type === 'fx' && e.fx.type === 'helpers_soften' && e.fx.title === 'Besuch von hinten'), 'Overlay-Meldung');
    yes(pzm.st.calls.some((c) => c.cmd === 'message' && /Helfer schwächen/.test(c.args.text || '')), 'Meldung im Spiel');
    const rowF = (await st()).recent.find((r) => r.user_name === 'Chaot1');
    yes((await api('redemption/timeline', { id: rowF.id })).json.events.some((e) => e.step === 'softened'), 'in der Zeitleiste');
    // ohne Helfer-Punkte: volle Stärke
    const idF2 = await redeemFree('Besuch von hinten', 'Chaot2');
    await done(idF2);
    eq(pzm.st.calls.filter((c) => c.cmd === 'zombies').at(-1).args.count, 3, 'ohne Helfer-Vorrat volle Stärke');
    eq((await st()).state.factions.chaos, 2);
    await api('factions', { enabled: false, reset: true });
    eq((await st()).state.factions, null, 'ausgeschaltet');
    // Überlebens-Chronik dieser Figur: im Dashboard, auf Knopfdruck im Spiel, per "!chronik" (mit Pause), nach jedem vollen Spieltag
    const chron = (await st()).game.pzStats.chronicle;
    yes(/♥ Helfer1 1, Helfer2 1/.test(chron) && /☠ Chaot1 1, Chaot2 1/.test(chron) && chron.length <= 80, chron);
    const msgs = () => pzm.st.calls.filter((c) => c.cmd === 'message' && /Chronik|Tag \d+ überlebt/.test(c.args.text || ''));
    const m0 = msgs().length;
    const cr = (await api('pz/chronicle', {})).json;
    eq(cr.text, chron);
    await waitFor(() => msgs().length === m0 + 1, 4000, 'Chronik im Spiel');
    mock.chat({ text: '!chronik', user: 'chronikfan' });
    await sleep(600);
    eq(msgs().length, m0 + 1, '"!chronik" direkt danach: Pause läuft noch');
    pzm.st.hours = 47;
    await sleep(1500);
    pzm.st.hours = 49;
    await waitFor(() => msgs().some((c) => /^Tag 2 überlebt · ♥ Helfer1/.test(c.args.text)), 5000, 'Tag 2 überlebt');
    pzm.st.hours = 5;
    // Spenderspur: der Versorgungsabwurf trägt den Namen des Zuschauers (Baustein-Feld "name", geprüft wie bei Geschenken)
    eq((await st()).actions.find((a) => a.id === 'pz_airdrop').game.args.name, '{user}s Vorräte');
    eq((await api('action/update', { id: 'pz_airdrop', game: { cmd: 'airdrop', args: { items: [['Base.Axe']], name: 'x'.repeat(61) } } })).status, 400, 'Name über 60 Zeichen');
    {
      const { PzStats } = await import('../src/games/pz-stats.js');
      const ps = new PzStats({ logger: { warn() {}, info() {} } });
      ps.session.help = 3; ps.season.help = 7; ps.figure.kills = 5;
      ps.reset('season');
      yes(ps.season.help === 0 && ps.session.help === 3 && ps.figure.kills === 5, 'Season-Reset lässt Stream und Figur stehen');
      ps.season.help = 2; ps.reset('all');
      yes(ps.season.help === 0 && ps.session.help === 0 && ps.figure.kills === 0, 'Alles zurückgesetzt');
    }
    sr = (await api('simulate', { kind: 'bits', bits: 5000, user: 'BitsSim', dry: true, ignoreCooldown: true })).json;
    yes(sr.ok && sr.title === 'Letzte Chance' && sr.plan.cmd === 'last_chance', JSON.stringify(sr));
    const nAll = pzm.st.calls.length;
    await sleep(2500);
    eq(pzm.st.calls.length, nAll, 'ohne Spiel: nichts an die Mod geschickt');
    yes((await st()).actions.find((a) => a.id === 'pz_behind').plan?.cmd === 'zombies', 'Vorschau-Daten im Dashboard');
    // Effekt-Editor für Zomboid: Baustein mit Werten bearbeiten, Grenzen geprüft, neuer Effekt, zurücksetzen
    let ea = (await st()).actions.find((a) => a.id === 'pz_behind');
    yes(ea.game?.cmd === 'zombies' && ea.game.args.count === 3 && (await st()).game.blocks?.zombies, 'Editor bekommt Baustein und Bausteinliste');
    eq((await api('action/update', { id: 'pz_behind', game: { cmd: 'zombies', args: { count: 99 } } })).status, 400, 'Wert außerhalb der Grenze');
    yes((await api('action/update', { id: 'pz_behind', game: { cmd: 'zombies', args: { count: 5, behind: true } }, durationMs: 4000, direction: 'harm' })).json.ok, 'Baustein geändert');
    ea = (await st()).actions.find((a) => a.id === 'pz_behind');
    yes(ea.game.args.count === 5 && ea.game.durationMs === 4000 && ea.customEffect && /5 Zombies/.test(ea.describe), JSON.stringify(ea).slice(0, 300));
    const nr = (await api('action/add', { title: 'Testgeschenk', cost: 111, category: 'help', game: { cmd: 'give', args: { items: [['Base.Axe']], name: '{user}s Axt' } }, direction: 'help' })).json;
    const na = (await st()).actions.find((a) => a.id === nr.id);
    yes(nr.ok && na?.game?.cmd === 'give' && na.direction === 'help', JSON.stringify(nr));
    await api('action/delete', { id: nr.id });
    yes((await api('action/restore', { id: 'pz_behind' })).json.ok && (await st()).actions.find((a) => a.id === 'pz_behind').game.args.count === 3, 'zurückgesetzt');
    // Baukasten: Kombi (nacheinander, Stärke), Bedingung, Zufalls-Pool, Schutzengel; Bits ohne Zufall
    const rej = (title, re) => events.some((e) => e.type === 'fx' && e.fx.type === 'rejected' && e.fx.title === title && re.test(e.fx.reason || ''));
    const cb = (await api('action/add', { title: 'Apokalypse', cost: 222, category: 'chaos', game: { cmd: 'time', args: { hour: 0 } }, direction: 'harm' })).json;
    yes(cb.ok, JSON.stringify(cb));
    eq((await api('action/update', { id: cb.id, modEffect: { pool: [{ game: { cmd: 'time', args: { hour: 0 } }, weight: 1 }] } })).status, 400, 'Pool braucht mindestens 2');
    yes((await api('action/update', { id: cb.id, modEffect: { combo: [{ game: { cmd: 'time', args: { hour: 0 } } }, { game: { cmd: 'weather', args: { kind: 'storm', hours: 2 } }, waitMs: 200 }, { game: { cmd: 'zombies', args: { count: 4 } }, waitMs: 200 }], strength: 'hard' } })).json.ok, 'Kombi gespeichert');
    let ca = (await st()).actions.find((a) => a.id === cb.id);
    yes(ca.plan?.cmd === 'combo' && ca.plan.steps.length === 3 && ca.plan.steps[2].args.count === 6 && /Nacheinander/.test(ca.describe), JSON.stringify(ca.plan).slice(0, 300));
    const n0c = pzm.st.calls.length;
    await api('simulate', { target: 'game', kind: 'points', id: cb.id, user: 'ComboFan', ignoreCooldown: true });
    await waitFor(() => pzm.st.calls.length >= n0c + 3, 8000, 'Kombi: drei Bausteine nacheinander');
    eq(JSON.stringify(pzm.st.calls.slice(n0c, n0c + 3).map((c) => c.cmd)), '["time","weather","zombies"]');
    // Klang je Effekt (Overlay) und Lautstärke
    yes((await api('action/update', { id: cb.id, sound: 'horde' })).json.ok && (await st()).actions.find((a) => a.id === cb.id).sound === 'horde', 'Klang gespeichert');
    yes((await api('action/update', { id: cb.id, sound: 'quatsch' })).json.ok && (await st()).actions.find((a) => a.id === cb.id).sound === null, 'unbekannter Klang = Standard');
    const ov0 = (await st()).state;
    yes((await api('overlay', { accent: ov0.accent, volume: 40 })).json && (await st()).state.volume === 40, 'Lautstärke gespeichert');
    await api('overlay', { accent: ov0.accent, volume: 100 });
    // Wenn-dann je Schritt: Spiel meldet 12 Uhr, draußen, 0 Zombies -> sonst-Zweig, Dann-Zweig, Schritt entfällt
    eq((await api('action/update', { id: cb.id, modEffect: { combo: [{ game: { cmd: 'message', args: { text: 'a' } }, if: { night: true } }, { game: { cmd: 'message', args: { text: 'b' } } }] } })).status, 400, 'erster Schritt ohne Wenn-dann');
    yes((await api('action/update', { id: cb.id, modEffect: { combo: [{ game: { cmd: 'message', args: { text: 'w1' } } }, { game: { cmd: 'message', args: { text: 'w2' } }, waitMs: 100, if: { night: true }, else: { game: { cmd: 'message', args: { text: 'w2else' } } } }, { game: { cmd: 'message', args: { text: 'w3' } }, if: { outside: true } }, { game: { cmd: 'zombies', args: { count: 2 } }, if: { minZombies: 5 } }] } })).json.ok, 'Wenn-dann gespeichert');
    ca = (await st()).actions.find((a) => a.id === cb.id);
    yes(/wenn nachts: .*sonst/.test(ca.describe) && ca.plan.steps[1].if?.night === true && ca.plan.steps[1].else?.cmd === 'message', ca.describe);
    const n0w = pzm.st.calls.length;
    await api('simulate', { target: 'game', kind: 'points', id: cb.id, user: 'WennFan', ignoreCooldown: true });
    await waitFor(() => pzm.st.calls.slice(n0w).some((c) => c.args?.text === 'w3'), 8000, 'Wenn-dann gelaufen');
    await sleep(400);
    eq(JSON.stringify(pzm.st.calls.slice(n0w).map((c) => c.args?.text || c.cmd)), '["w1","w2else","w3"]', 'sonst-Zweig, Dann-Zweig, Zombies-Schritt entfällt');
    yes((await api('action/update', { id: cb.id, modEffect: { game: { cmd: 'message', args: { text: 'x' } }, when: { night: true } } })).json.ok, 'Bedingung gespeichert');
    await api('simulate', { target: 'game', kind: 'points', id: cb.id, user: 'ComboFan', ignoreCooldown: true });
    await waitFor(() => rej('Apokalypse', /nur nachts/), 8000, 'Bedingung "nur nachts" (Spiel meldet 12 Uhr)');
    yes((await api('action/update', { id: cb.id, modEffect: { pool: [{ game: { cmd: 'message', args: { text: 'a' } }, weight: 50, label: 'Glück' }, { game: { cmd: 'message', args: { text: 'b' } }, weight: 50, label: 'Pech' }] } })).json.ok, 'Pool gespeichert');
    const ne1 = events.length;
    await api('simulate', { target: 'game', kind: 'points', id: cb.id, user: 'PoolFan', ignoreCooldown: true });
    await waitFor(() => events.slice(ne1).some((e) => e.type === 'fx' && e.fx.type === 'pool_pick' && ['Glück', 'Pech'].includes(e.fx.pick)), 8000, 'Pool zieht einen');
    eq((await api('bits/action/update', { id: 'pz_bits_bandage', modEffect: { pool: [{ game: { cmd: 'message', args: { text: 'a' } }, weight: 1 }, { game: { cmd: 'message', args: { text: 'b' } }, weight: 1 }] } })).status, 400, 'kein Zufall für Bits');
    yes((await api('action/update', { id: cb.id, direction: 'help', modEffect: { shield: { minutes: 5 } } })).json.ok, 'Schutzengel gespeichert');
    await api('simulate', { target: 'game', kind: 'points', id: cb.id, user: 'Engel', ignoreCooldown: true });
    await sleep(1200);
    await api('simulate', { target: 'game', kind: 'points', id: 'pz_behind', user: 'Fiesling', ignoreCooldown: true });
    await waitFor(() => rej('Besuch von hinten', /Schutzengel von Engel/), 8000, 'Schutzengel wehrt den nächsten Chaos-Effekt ab');
    await api('action/delete', { id: cb.id });
    // Hardcore: aus ab Werk; an -> Countdown, Streamer bricht einmal ab, danach läuft er (mit Freigabe an die Mod)
    await api('simulate', { target: 'game', kind: 'bits', id: 'pz_bits_death', user: 'Doom', ignoreCooldown: true });
    await waitFor(() => rej('Todesurteil', /ausgeschaltet/), 8000, 'Hardcore aus ab Werk');
    yes((await api('pz', { hardcore: { enabled: true, countdownSec: 5 } })).json.settings.hardcore.enabled, 'Hardcore eingeschaltet');
    const ne2 = events.length;
    await api('simulate', { target: 'game', kind: 'bits', id: 'pz_bits_death', user: 'Doom', ignoreCooldown: true });
    await waitFor(() => events.slice(ne2).some((e) => e.type === 'fx' && e.fx.type === 'hardcore_countdown' && e.fx.user === 'Doom'), 8000, 'Countdown im Overlay');
    eq((await api('pz/hardcore/abort', {})).status, 200, 'Abbruch');
    await waitFor(() => rej('Todesurteil', /abgebrochen/), 8000, 'Todesurteil abgebrochen');
    eq(pzm.st.calls.filter((c) => c.cmd === 'hardcore').length, 0, 'nichts ans Spiel geschickt');
    const ne3 = events.length;
    await api('simulate', { target: 'game', kind: 'bits', id: 'pz_bits_death', user: 'Doom', ignoreCooldown: true });
    await waitFor(() => events.slice(ne3).some((e) => e.type === 'fx' && e.fx.type === 'hardcore_countdown'), 8000, 'zweiter Countdown');
    eq((await api('pz/hardcore/abort', {})).status, 409, 'nur einmal pro Stream abbrechen');
    await waitFor(() => pzm.st.calls.some((c) => c.cmd === 'hardcore' && c.args.allow === true && c.args.kind === 'death'), 15000, 'Hardcore mit Freigabe an die Mod');
    await api('pz', { hardcore: { enabled: false } });
    // Lasttest: 5, 20 und 50 gleichzeitige Einlösungen, gemischt mit Bits, beim größten Schwung startet die Mod neu.
    // Prüft: jede Einlösung endet genau einmal (erledigt oder erstattet), erledigt heißt genau einmal im Spiel,
    // erstattet heißt nie im Spiel - nichts verloren, nichts doppelt.
    {
      const qp = (await st()).info.queueMax;
      await api('queuepolicy', { maxQueue: 50, queueWaitSec: 0 });
      const la = (await api('action/add', { title: 'Lastprobe', cost: 11, category: 'help', game: { cmd: 'message', args: { text: 'Last' } }, durationMs: 0, direction: 'help' })).json;
      yes(la.ok, JSON.stringify(la));
      await api('action/update', { id: la.id, cooldownSec: 0 });
      const lt = rw('Lastprobe');
      yes(lt, 'Belohnung für den Lasttest');
      for (const [round, n] of [[1, 5], [2, 20], [3, 50]]) {
        const ids = [];
        for (let i = 0; i < n; i++) { const id = `load${round}_${i}`; mock.redeem({ id, rewardId: lt, user: `Last${round}x${i}` }); ids.push(id); }
        for (let i = 0; i < Math.ceil(n / 10); i++) mock.cheer({ bits: 100, user: `Cheer${round}x${i}`, message: 'Cheer100' });
        if (round === 3) { await sleep(300); pzm.restart(11000); }
        const ran = (u) => pzm.st.calls.filter((c) => c.user === u).length;
        // Fällt die Mod mitten in einem Befehl aus, ist sein Ausgang unklar: Er steht als Klärungsfall im Dashboard,
        // höchstens einmal gelaufen. Der Streamer entscheidet, hier nach dem, was im Spiel wirklich ankam.
        const settled = async () => {
          for (const c of (await st()).reviews || []) {
            const i = ids.findIndex((_, k) => c.user === `Last${round}x${k}`);
            if (i < 0 || c.review !== 'unclear') continue;
            yes(round === 3 && ran(c.user) <= 1, `unklar nur beim Neustart der Mod: ${JSON.stringify(c)}`);
            eq((await api('redemption/review', { id: c.id, decision: ran(c.user) ? 'done' : 'refund' })).status, 200, 'Klärungsfall entschieden');
          }
          return ids.every((id) => ['FULFILLED', 'CANCELED'].includes(status(id)));
        };
        await waitFor(settled, 90000, `Runde ${round}: alle ${n} Einlösungen abgeschlossen`);
        const bad = ids.map((id, i) => ({ id, s: status(id), n: ran(`Last${round}x${i}`) })).filter((x) => (x.s === 'FULFILLED' ? x.n !== 1 : x.n !== 0));
        yes(!bad.length, `Runde ${round}: ${JSON.stringify(bad).slice(0, 400)}`);
        const fulfilled = ids.filter((id) => status(id) === 'FULFILLED').length;
        yes(round !== 1 || fulfilled === n, `Runde 1 ohne Störung: alle erledigt (${fulfilled}/${n})`);
        for (let i = 0; i < Math.ceil(n / 10); i++) yes(ran(`Cheer${round}x${i}`) <= 1, `Bits von Cheer${round}x${i} höchstens einmal im Spiel`);
      }
      await waitFor(async () => (await st()).game.link?.alive, 15000, 'Mod nach dem Neustart wieder da');
      await api('action/delete', { id: la.id });
      await api('queuepolicy', { maxQueue: qp, queueWaitSec: 0 });
    }
    // Twitch-Plätze: belegt / frei / dieses Spiel / andere Spiele
    const sl = (await api('twitch/slots')).json;
    yes(sl.connected && sl.limit === 50 && sl.used === mock.st.rewards.length && sl.free === 50 - sl.used && sl.thisGame >= 1 && sl.otherGames === 0 && sl.effects.points >= 60 && sl.used <= 50, JSON.stringify(sl).slice(0, 400));
    yes(sl.plan?.known && sl.plan.tiles.length >= 50 && sl.plan.used === sl.used && sl.plan.tiles.filter((t) => t.state === 'on').every((t) => t.wk && t.id) && !sl.rewards.some((r) => 'id' in r), `Platzplan: ${JSON.stringify(sl.plan).slice(0, 300)}`);
    // Lagebild: aus dem Herzschlag; kritisch -> Banner zeigt nur Hilfe; Einstellung ändern setzt zurück
    await waitFor(async () => (await st()).state.situation?.level === 'calm', 8000, 'Lagebild ruhig');
    const vis0 = (await api('overlay/describe')).json.windows.filter((w) => w.visible).map((w) => w.id);
    if (!vis0.includes('banner')) await api('overlay/arrange', { visible: [...vis0, 'banner'] }); // frühere Tests können das Banner ausgeschaltet haben
    yes((await api('ai', { texts: { enabled: true } })).json.settings?.texts?.enabled === true, 'KI-Texte eingeschaltet (ohne verbundene KI: Vorlage)');
    yes((await api('pz', { rescue: { enabled: true, need: 1, seconds: 60, cooldownMin: 5, actionId: 'pz_firstaid' } })).json.ok, 'Rettungsaufruf eingeschaltet');
    const hp0 = pzm.st.hp;
    const chat0 = mock.st.chatMessages?.length || 0;
    pzm.st.hp = 15;
    await waitFor(async () => (await st()).state.situation?.level === 'critical', 8000, 'Lagebild kritisch bei wenig Leben');
    await waitFor(async () => (await st()).state.rescue?.need === 1, 4000, 'Rettungsaufruf offen');
    await waitFor(async () => (await st()).state.situation?.line?.src === 'tpl', 4000, 'Lage-Satz aus der Vorlage');
    yes(/gefährlich/.test((await st()).state.situation.line.text), 'Vorlage passt zur Stufe');
    await api('ai', { texts: { enabled: false } });
    yes((mock.st.chatMessages || []).slice(chat0).some((m) => /Rettungsaufruf/.test(m)), 'Chatzeile zum Rettungsaufruf');
    const helpA = (await st()).actions.find((a) => a.enabled && a.linked && a.direction === 'help' && a.game?.cmd === 'stat');
    const nHeal0 = pzm.st.calls.filter((c) => c.cmd === 'heal').length;
    await done(await redeemFree(helpA.title, 'Retterin'));
    await waitFor(() => events.some((e) => e.type === 'fx' && e.fx.type === 'rescue_done' && e.fx.helpers?.includes('Retterin')), 15000, 'Rettung gelungen');
    await waitFor(() => pzm.st.calls.filter((c) => c.cmd === 'heal').length > nHeal0, 15000, 'Rettungs-Effekt lief im Spiel');
    yes(!(await st()).state.rescue, 'Aufruf beendet');
    const wl = (await api('world')).json;
    yes(wl.recent.some((e) => ['crisis', 'effect'].includes(e.type) && e.user === 'Retterin') && !wl.recent.some((e) => e.type === 'save' && e.user === 'Retterin'), 'Beitrag festgehalten, aber noch keine Rettung: Der Ausgang ist offen');
    await api('pz', { rescue: { enabled: false } });
    // Gegenstände mit Geschichte: Meldung der Mod -> Ereignis-Schicht, Overlay, Chat (nur einmal)
    pzm.st.stories = { n: 0, list: [] };
    await sleep(400);
    const chatI = mock.st.chatMessages?.length || 0;
    pzm.st.stories = { n: 1, list: [{ id: 1, k: 'fall', giver: 'Retterin', name: 'Retterins Axt', kills: 41 }] };
    await waitFor(() => events.some((e) => e.type === 'fx' && e.fx.type === 'item_story' && /fiel nach 41/.test(e.fx.text)), 6000, 'Gegenstand mit Geschichte im Overlay');
    await sleep(400);
    yes((mock.st.chatMessages || []).slice(chatI).filter((m) => /Retterins Axt fiel nach 41 Zombies/.test(m)).length === 1, 'genau eine Chatzeile');
    yes((await api('world')).json.items?.some((i) => i.giver === 'Retterin' && i.fallen && i.kills === 41), 'in der Ereignis-Schicht');
    delete pzm.st.stories;
    // Schwellen einstellbar: Meilensteine gehen als Wunsch an die Mod, Legenden-Titel, Lagebild-Stufen
    eq((await api('pz', { itemStories: { milestones: 'zehn' } })).status, 400, 'ungültige Meilensteine abgelehnt');
    yes((await api('pz', { itemStories: { milestones: '5, 15' } })).json.ok, 'Meilensteine gespeichert');
    await waitFor(() => JSON.stringify(JSON.parse(fs.readFileSync(path.join(pzLua, 'chaoscore_cmd.json'), 'utf8')).opts?.ms) === '[5,15]', 4000, 'Meilensteine an die Mod');
    await api('pz', { itemStories: { milestones: '10, 25, 50, 100, 250, 500, 1000' } });
    eq((await api('world/settings', { legends: { angel: -5 } })).status, 400, 'ungültige Legenden-Schwelle abgelehnt');
    yes((await api('world/settings', { legends: { lifesaver: 0, angel: 1 } })).json.legends.angel === 1, 'Legenden-Schwelle gespeichert');
    const wth = (await api('world')).json;
    yes(wth.thresholds?.lifesaver === 0 && !wth.legends.some((l) => l.titles.some((t) => t.id === 'lifesaver')) && wth.legends.some((l) => l.titles.some((t) => t.id === 'angel')), `Schwellen wirken: ${JSON.stringify(wth.legends).slice(0, 300)}`);
    await api('world/settings', { legends: { lifesaver: 3, angel: 25 } });
    eq((await api('pz', { situation: { tenseAt: 5, criticalAt: 3 } })).status, 400, 'kritisch muss über angespannt liegen');
    yes((await api('pz', { situation: { tenseAt: 1, criticalAt: 30 } })).json.ok, 'Lagebild-Schwellen gespeichert');
    await waitFor(async () => (await st()).state.situation?.level === 'tense', 8000, 'mit hoher Schwelle nur angespannt (Einstellung setzt das Lagebild zurück)');
    await api('pz', { situation: { tenseAt: 2, criticalAt: 5 } });
    await waitFor(async () => (await st()).state.situation?.level === 'critical', 8000, 'wieder kritisch');
    const sit = (await st()).state;
    yes(sit.situation.reasons[0]?.k === 'hp' && /Wenig Leben|Low health/.test(sit.situation.reasons[0].w), `kritisch: ${JSON.stringify(sit.situation).slice(0, 200)}`);
    yes((sit.overlay.menu || []).length > 0 && !(sit.overlay.menu || []).some((m) => m.dir === 'harm'), `Banner nur Hilfe: ${JSON.stringify(sit.overlay.optIn)} ${JSON.stringify((sit.overlay.menu || []).slice(0, 4))}`);
    eq((await api('pz', { situation: { chatCooldownSec: 5 } })).status, 400, 'Abstand der Chatzeile geprüft');
    pzm.st.hp = hp0;
    yes((await api('pz', { situation: { helpOnlyCritical: true } })).json.ok, 'Einstellung gespeichert');
    await waitFor(async () => (await st()).state.situation?.level === 'calm', 8000, 'nach Zurücksetzen wieder ruhig');
    yes((await st()).state.overlay.menu.some((m) => m.dir === 'harm'), 'Banner zeigt wieder Chaos');
    if (!vis0.includes('banner')) await api('overlay/arrange', { visible: vis0 });
    // Stream-Check: alle eingeschalteten Kanalpunkte-Effekte nacheinander im Spiel, mit Ergebnis je Effekt
    const nCalls0 = pzm.st.calls.length;
    const ck = (await api('pz/check', { kinds: ['points'] })).json;
    yes(ck.ok && ck.items.length >= 15 && ck.items[0].direction === 'help', JSON.stringify(ck).slice(0, 300));
    eq((await api('pz/check', {})).status, 409, 'läuft schon');
    await waitFor(async () => !(await st()).game.check.running, 150000, 'Stream-Check fertig');
    const ckItems = (await st()).game.check.items;
    yes(ckItems.every((i) => i.status === 'ok' || i.status === 'guard' || (i.status === 'skip' && i.testOnly)), JSON.stringify(ckItems.filter((i) => !['ok', 'guard'].includes(i.status) && !i.testOnly)).slice(0, 500));
    yes(ckItems.filter((i) => i.testOnly).every((i) => i.undo === false) && !pzm.st.calls.slice(nCalls0).some((c) => c.cmd === 'world_mod' || c.cmd === 'xp' || c.cmd === 'vehicle_mod'), `echter Spielstand: Nicht-Rücksetzbares nie geschickt: ${JSON.stringify(pzm.st.calls.slice(nCalls0).filter((c) => ['world_mod', 'xp', 'vehicle_mod'].includes(c.cmd))).slice(0, 400)}`);
    yes(pzm.st.calls.slice(-3).some((c) => c.cmd === 'stop'), 'am Ende aufgeräumt (Not-Aus-Baustein)');
    // Schutz: Figur unverwundbar während des Checks, Zombies zwischendurch weg, am Ende alles zurück
    const pc = pzm.st.calls.filter((c) => c.cmd === 'protect');
    yes(pc[0]?.args.on === true && pc[0].args.maxSec >= 300 && pc.filter((c) => c.args.clear === true).length >= 10 && pc.at(-1).args.on === false, JSON.stringify(pc.map((c) => c.args)).slice(0, 300));
    const lastCalls = pzm.st.calls.slice(-2).map((c) => c.cmd).join();
    eq(lastCalls, 'stop,protect', 'erst Not-Aus, dann aufräumen und Schutz aus');
    eq((await st()).game.check.protect, 'done', 'Dashboard: aufgeräumt');
    yes(!(await st()).game.pzStats.session.helpers.some((h) => h.user === 'Stream-Check'), 'Stream-Check zählt nicht in der Statistik');
    // Effekt-Tests: Teststand je Effekt bleibt gemerkt, von Hand markieren, Fehlerhafte pausieren, Testwelt
    const tt = (await api('pz/tests')).json;
    const okRow = tt.rows.find((r) => r.kind === 'points' && r.status === 'ok');
    yes(okRow && okRow.how === 'check' && !okRow.stale && tt.sum.ok >= 10 && tt.save === 'Mein Spielstand', JSON.stringify(tt.sum) + JSON.stringify(okRow));
    eq((await api('pz/check', { kinds: ['points'], only: 'open' })).status, 409, 'nichts offen nach vollem Check');
    yes((await api('pz/tests/mark', { kind: 'points', id: okRow.id, status: 'fail', note: 'Zombies kamen nicht' })).json.result.status === 'fail', 'von Hand: wirkt nicht');
    const ruled = mock.st.rewards.length;
    const rewOf = rw(okRow.title);
    const hd = (await api('pz/tests/hold', { on: true })).json;
    yes(hd.ok && hd.count === 1 && hd.sum.held === 1, JSON.stringify(hd).slice(0, 200));
    eq(mock.st.rewards.length, ruled, 'Pausieren löscht keine Belohnung');
    yes(!rewOf || mock.st.rewards.find((x) => x.id === rewOf)?.is_paused === true, 'Belohnung auf Twitch pausiert');
    if (rewOf) {
      const pid = redeem(okRow.title, 'Pausenzuschauer');
      await done(pid, 'CANCELED');
      yes(/pausiert \(Test/.test(await reasonOf(okRow.id) || ''), 'pausierter Effekt wird abgelehnt und erstattet');
    }
    yes((await api('pz/tests/hold', { on: false })).json.sum.held === 0, 'wieder freigegeben');
    yes(!rewOf || mock.st.rewards.find((x) => x.id === rewOf)?.is_paused === false, 'Belohnung auf Twitch wieder frei');
    yes((await api('pz/tests/mark', { kind: 'points', id: okRow.id, status: null })).json.result.status === 'untested', 'Teststand vergessen');
    // Testwelt: gemerkter Name muss zum geladenen Spielstand passen
    eq((await api('pz/tests/world', {})).json.testWorld, 'Mein Spielstand', 'Testwelt gemerkt');
    pzm.st.save = 'Andere Welt'; await sleep(1500);
    const wr = await api('pz/check', { kinds: ['points'], only: 'open', world: 'test' });
    yes(wr.status === 409 && /Testwelt/.test(wr.json.error), JSON.stringify(wr.json));
    pzm.st.save = undefined;
    await api('pz/tests/world', { clear: true });
    // Bibliothek und Aufstellungen: Landkarte, aktuelle Auswahl speichern, Vorschau, anwenden (mit Twitch)
    const lib = (await api('library')).json;
    yes(lib.sum.total >= 90 && lib.kinds.length === 7 && lib.cells.reduce((n, c) => n + c.total, 0) === lib.sum.total && lib.sum.pointsOn <= 50, JSON.stringify(lib.sum));
    const onRows = lib.rows.filter((r) => r.kind === 'points' && r.enabled);
    const sv = (await api('lineup/save', { from: 'current', name: 'Testabend' })).json;
    yes(sv.ok && sv.lineup.points.length === onRows.length, JSON.stringify(sv).slice(0, 200));
    eq((await api('lineup/save', { name: '' })).status, 400, 'Name fehlt');
    await api('action', { id: onRows[0].id, enabled: false });
    yes(!rw(onRows[0].title), 'ausgeschaltet = Belohnung weg');
    const pv = (await api('lineup/preview', { id: sv.lineup.id })).json;
    eq(pv.diff.points.on.join(), onRows[0].id, 'Vorschau zeigt den fehlenden Effekt');
    let ap = await api('lineup/apply', { id: sv.lineup.id });
    if (ap.status === 409) ap = await api('lineup/apply', { id: sv.lineup.id, force: true });
    yes(ap.json.ok && !ap.json.warnings.length && rw(onRows[0].title), JSON.stringify(ap.json).slice(0, 300));
    eq((await api('lineup/delete', { id: sv.lineup.id })).json.lineups.length, 0, 'Aufstellung gelöscht');
    // Regeln: Gruppe ändern (Twitch-Feld), Sammeländerung mit Vorschau, anwenden, rückgängig
    const ru = (await api('rules')).json;
    yes(ru.categories.help && ru.effects.length >= 90 && ru.effects.some((e) => e.from === 'group'), JSON.stringify(ru.categories));
    const helpOn = ru.effects.find((e) => e.category === 'help' && e.enabled && e.from === 'group');
    let rg = (await api('rules/group', { category: 'help', cooldownSec: 77, perUser: 3 })).json;
    yes(rg.ok && rg.categories.help.cooldownSec === 77, 'Gruppe geändert');
    const twHelp = mock.st.rewards.find((x) => x.id === rw(helpOn.title));
    yes(twHelp?.global_cooldown_seconds === 77 && twHelp.max_per_user_per_stream === 3, `Twitch-Felder: ${JSON.stringify(twHelp).slice(0, 200)}`);
    eq((await api('rules/group', { category: 'nope', cooldownSec: 1 })).status, 400, 'unbekannte Gruppe');
    const pvb = (await api('rules/bulk', { scope: { direction: 'help' }, change: { costFactor: 2 } })).json;
    yes(pvb.dry && pvb.changed >= 5 && pvb.rows.every((x) => x.after.cost >= x.before.cost), JSON.stringify(pvb).slice(0, 200));
    eq((await api('rules/bulk', { scope: {}, change: {} })).status, 400, 'keine Änderung');
    eq((await api('rules/bulk', { scope: {}, change: { costFactor: 9 } })).status, 400, 'Faktor begrenzt');
    const helpCost = (await st()).actions.find((a) => a.id === helpOn.id).cost;
    const apb = (await api('rules/bulk', { scope: { direction: 'help' }, change: { costFactor: 2 }, dry: false, label: 'Hilfe teurer' })).json;
    yes(apb.ok && !apb.warnings.length && (await st()).actions.find((a) => a.id === helpOn.id).cost > helpCost, 'Preise verdoppelt');
    yes(mock.st.rewards.find((x) => x.id === rw(helpOn.title))?.cost > helpCost, 'neuer Preis auf Twitch');
    let un = (await api('rules/undo', {})).json;
    yes(un.ok && un.undone === 'Hilfe teurer' && (await st()).actions.find((a) => a.id === helpOn.id).cost === helpCost, 'Preis zurück');
    un = (await api('rules/undo', {})).json;
    yes(un.ok && un.categories.help.cooldownSec === ru.categories.help.cooldownSec && un.categories.help.perUser === ru.categories.help.perUser, 'Gruppe zurück');
    eq((await api('rules/undo', {})).status, 409, 'nichts mehr rückgängig');
    // Fremde Belohnung übernehmen: eigener Effekt mit gleichem Namen und Preis, ausgeschaltet (kein doppelter Titel auf Twitch)
    mock.st.rewards.push({ id: 'rwAdopt', title: 'Hydrieren!', cost: 333, prompt: 'Trink was', is_enabled: true, foreign: true });
    const nRew = mock.st.rewards.length;
    const ad = (await api('rewards/adopt', { title: 'Hydrieren!', cost: 333, prompt: 'Trink was' })).json;
    const adA = (await st()).actions.find((a) => a.id === ad.id);
    yes(ad.ok && adA && !adA.enabled && adA.cost === 333 && adA.custom && !adA.invalid, JSON.stringify(adA).slice(0, 200));
    eq(mock.st.rewards.length, nRew, 'nichts auf Twitch angelegt');
    yes((await api('twitch/slots')).json.rewards.find((r) => r.title === 'Hydrieren!')?.adopted === true, 'als übernommen markiert');
    eq((await api('rewards/adopt', { title: 'Hydrieren!', cost: 333 })).status, 400, 'nicht doppelt');
    mock.st.rewards = mock.st.rewards.filter((r) => r.id !== 'rwAdopt');
    await api('action/delete', { id: ad.id });
    // Community-Ziel-Arten: Gemeinsam (verschiedene Zuschauer) mit Ehrung, Tauziehen mit Salve
    const goalBefore = (await st()).communityGoal;
    eq((await api('goal', { kind: 'quatsch' })).status, 400, 'unbekannte Ziel-Art');
    let gr = (await api('goal', { kind: 'together', thresholds: [{ id: 'z', name: 'Zusammen', value: 2, reward: 'honor' }] })).json;
    yes(gr.ok && gr.communityGoal.kind === 'together' && gr.communityGoal.thresholds[0].reward === 'honor', JSON.stringify(gr));
    const ng = events.length;
    const helpSim = (await st()).actions.find((a) => a.enabled && a.direction === 'help' && !a.special);
    await api('simulate', { target: 'game', kind: 'points', id: helpSim.id, user: 'Eins', ignoreCooldown: true });
    await api('simulate', { target: 'game', kind: 'points', id: helpSim.id, user: 'Eins', ignoreCooldown: true });
    await sleep(2500);
    yes(!events.slice(ng).some((e) => e.type === 'fx' && e.fx.type === 'overload'), 'ein Zuschauer allein reicht nicht');
    await api('simulate', { target: 'game', kind: 'points', id: helpSim.id, user: 'Zwei', ignoreCooldown: true });
    await waitFor(() => events.slice(ng).some((e) => e.type === 'fx' && e.fx.type === 'goal_honor' && e.fx.users.includes('Eins') && e.fx.users.includes('Zwei')), 10000, 'Gemeinsam erreicht, beide geehrt');
    yes(events.slice(ng).some((e) => e.type === 'fx' && e.fx.type === 'overload' && e.fx.kind === 'together'), 'Overlay: Ziel erreicht');
    gr = (await api('goal', { kind: 'tug', thresholds: [{ id: 't', name: 'Tauziehen', value: 1, reward: 'salvo' }] })).json;
    yes(gr.ok && (await st()).state.communityGoal.kind === 'tug', 'Tauziehen aktiv');
    const nt = events.length;
    await api('simulate', { target: 'game', kind: 'points', id: helpSim.id, user: 'Drei', ignoreCooldown: true });
    await waitFor(() => events.slice(nt).some((e) => e.type === 'fx' && e.fx.type === 'overload' && e.fx.side === 'help'), 10000, 'Helfer gewinnen');
    await waitFor(() => events.slice(nt).some((e) => e.type === 'fx' && e.fx.type === 'goal_salvo' && e.fx.direction === 'help' && e.fx.titles.length >= 1), 10000, 'Salve für die Helfer');
    await api('goal', { kind: 'chaos', name: goalBefore.name, basis: goalBefore.basis, thresholds: goalBefore.thresholds });
    await waitFor(async () => { const x = (await st()).state; return !x.queue.length && !x.current; }, 45000, 'Salve abgearbeitet');
    // Live-Cockpit: Bereit-Check aus dem Zustand, aktive Zuschauer aus dem Chat (nur Dashboard)
    mock.chat({ text: 'hallo zusammen', user: 'cockpitfan' });
    await waitFor(async () => (await api('cockpit')).json.chatters.list.some((c) => c.name === 'cockpitfan'), 6000, 'Zuschauer im Cockpit');
    const ck2 = (await api('cockpit')).json;
    yes(ck2.ready.find((r) => r.id === 'twitch')?.ok === true && ck2.ready.find((r) => r.id === 'game') && ck2.ready.find((r) => r.id === 'effects')?.ok === true, JSON.stringify(ck2.ready));
    yes((await st()).resources?.rssMb > 0 && 'stream' in (await st()).live, 'Ressourcen und Live-Status im Zustand');
    // Dashboard und Overlay mit Zomboid im echten Browser: keine Skriptfehler, Zomboid-Karten sichtbar, CS2-Karten weg
    let chromium = null;
    try { ({ chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright')); } catch { /* ohne Playwright */ }
    const browser = chromium ? await chromium.launch().catch(() => null) : null;
    if (browser) {
      try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const errs = [];
        page.on('pageerror', (e) => errs.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
        await page.goto(`${base}/dashboard#token=${cfg.server.adminToken}`);
        await page.waitForTimeout(1500);
        await page.click('[data-nav="stats"]'); await page.waitForTimeout(300);
        yes(await page.isVisible('#pzsCard') && !(await page.isVisible('#ssStartStop')), 'Statistik: Zomboid statt CS2');
        yes(/Helfer|Helpers/.test(await page.textContent('[data-section="session"]')), 'Helfer-Rangliste');
        await page.click('[data-nav="effects"]'); await page.waitForTimeout(300);
        yes((await page.$$('.fx-card .tag.dir')).length >= 5, 'Abzeichen Hilfe/Chaos');
        await page.click('#subtabs [data-tab="prep"]'); await page.waitForTimeout(150);
        yes(await page.isVisible('#dirCard') && await page.isVisible('#pzCheckCard') && !(await page.isVisible('#fxSearch')), 'Vorbereitung: Vorgabe und Stream-Check');
        await page.click('#subtabs [data-tab="list"]'); await page.waitForTimeout(150);
        // Ausgeschaltete Effekte liegen kompakt in einer zugeklappten Schublade, Suche klappt sie auf
        const nCards = (await page.$$('#actions .fx-card')).length, nMini = (await page.$$('#actions .fx-mini')).length;
        const nDr = (await page.$$('#actions .fx-drawer')).length, openDr = await page.$$eval('#actions .fx-drawer', (ds) => ds.filter((d) => d.open).length);
        yes(nCards + nMini >= 60 && nMini >= 30 && nDr === 2 && !openDr, `Schublade zu: ${nCards} Karten, ${nMini} kompakt, ${nDr} Schubladen, ${openDr} offen`);
        await page.fill('#fxSearch', 'nebel'); await page.waitForTimeout(150);
        yes(await page.isVisible('#actions .fx-mini[data-title*="nebel"]'), 'Suche öffnet die Schublade');
        await page.fill('#fxSearch', ''); await page.waitForTimeout(150);
        yes(!(await page.$$eval('#actions .fx-drawer', (ds) => ds.some((d) => d.open))), 'ohne Suche wieder zu');
        await page.click('#actions .fx-drawer.harm > summary'); await page.waitForTimeout(150);
        yes(await page.isVisible('#actions .fx-drawer.harm .fx-mini'), 'Schublade per Klick auf');
        // Wirkungsarten: Leiste mit "an/gesamt", Filter wirkt zusätzlich und klappt die Schubladen auf
        yes(await page.isVisible('#fxKinds') && (await page.$$('#fxKinds [data-k]')).length >= 4 && /\d+\/\d+/.test(await page.textContent('#fxKinds')), 'Leiste der Wirkungsarten');
        await page.click('#fxKinds [data-k="heal"]'); await page.waitForTimeout(150);
        const wkShown = await page.$$eval('#actions .fx-card, #actions .fx-mini', (cs) => cs.filter((c) => !c.hidden && c.offsetParent).map((c) => c.dataset.wk));
        yes(wkShown.length >= 1 && wkShown.every((k) => k === 'heal'), `nur Heilung: ${wkShown.join(',')}`);
        await page.click('#fxKinds [data-k="all"]'); await page.waitForTimeout(150);
        // Editor: Kombi mit Wenn-dann und Zeitleiste (nur Anzeige, wird nicht gespeichert)
        await page.click('#actions .fx-card .fx-c-tools button.primary'); await page.waitForSelector('#fxDlg[open]', { timeout: 3000 });
        await page.selectOption('#fxGForm', 'combo'); await page.waitForTimeout(100);
        const ifSel = page.locator('#fxGSteps .fx-block').nth(1).locator('.fx-if select').first();
        await ifSel.selectOption('minZombies'); await page.waitForTimeout(100);
        await page.locator('#fxGSteps .fx-block').nth(1).locator('.fx-if select').nth(1).selectOption('heal'); await page.waitForTimeout(100);
        yes(/^0 s: .* → 0 s: .*\(.*5.*\)/.test(await page.textContent('#fxGSentence')) && (await page.$$('#fxGSteps .fx-if')).length === 1, `Zeitleiste: ${await page.textContent('#fxGSentence')}`);
        await page.click('#fxCancel'); await page.waitForTimeout(100);
        await page.click('#subtabs [data-tab="prep"]'); await page.waitForTimeout(150);
        await page.waitForFunction(() => document.querySelectorAll('#slotGrid .slot').length >= 50, null, { timeout: 5000 });
        yes((await page.$$('#slotGrid button.slot[class*="wk-"]')).length >= 1 && /\d+/.test(await page.textContent('#slotCatalog')), 'Platzplan mit 50 Feldern und Katalog');
        await page.click('#slotCatalog [class*="wk-zombies"]'); await page.waitForTimeout(400);
        yes(await page.isVisible('#fxKinds [data-k="zombies"].on') && await page.isVisible('#fxFilter [data-f="off"].on'), 'Katalog springt in die Effektliste');
        await page.click('#fxKinds [data-k="all"]'); await page.click('#fxFilter [data-f="all"]'); await page.waitForTimeout(150);
        await page.click('[data-nav="stats"]'); await page.waitForTimeout(300);
        yes(!(await page.isVisible('#pzlCard')) && await page.isVisible('#subtabs [data-tab="figure"]'), 'Unterreiter: Figur liegt in eigenem Reiter');
        await page.click('#subtabs [data-tab="figure"]'); await page.waitForTimeout(150);
        yes(await page.isVisible('#pzlCard') && !(await page.isVisible('#pzsCard')) && /Gebissen|Bitten/.test(await page.textContent('#pzlCard')) && /Letzte Figur|Last character/.test(await page.textContent('#pzlObit')), 'Figur-Statistik mit Nachruf');
        const fr = (await api('pz/stats/reset', { scope: 'figure' })).json.stats;
        yes(fr.lastFigure === null && Object.values(fr.figure.track).every((v) => v === 0) && fr.season.help >= 2 && fr.season.track.walked === 1250, `Figur zurückgesetzt, Season bleibt: ${JSON.stringify(fr.figure)}`);
        await page.click('[data-nav="effects"]'); await page.waitForTimeout(300);
        await page.click('[data-nav="overlay"]'); await page.waitForTimeout(300);
        yes(/Zomboid/.test(await page.textContent('#layoutCanvas')), 'Bühne mit Zomboid-Anzeigen');
        // Meine Layouts im Studio: speichern über das Namensfeld, Liste zeigt das Spiel, löschen
        await page.fill('#svName', 'Browser-Test'); await page.click('#svSave'); await page.waitForTimeout(300);
        yes(/Browser-Test · Zomboid/.test(await page.textContent('#svList')) && /gespeichert|saved/.test(await page.textContent('#arMsg')), `Layout gespeichert: ${await page.textContent('#svList')}`);
        await page.click('#svApply'); await page.waitForTimeout(300);
        yes(/geladen|loaded/.test(await page.textContent('#arMsg')), 'Layout geladen');
        page.once('dialog', (d) => d.accept()); await page.click('#svDel'); await page.waitForTimeout(300);
        yes(!/Browser-Test/.test(await page.textContent('#svList')) && (await api('overlay/saved')).json.list.length === 0, 'Layout gelöscht');
        if (process.env.UCC_SHOTS) {
          for (const [w, h] of [[390, 844], [1440, 900]]) {
            await page.setViewportSize({ width: w, height: h });
            for (const nav of ['live', 'effects', 'stats', 'overlay', 'bits']) {
              await page.evaluate((n) => document.querySelector(`[data-nav="${n}"]`).click(), nav);
              await page.waitForTimeout(300);
              await page.screenshot({ path: path.join(process.env.UCC_SHOTS, `pz-${w}-${nav}.png`), fullPage: true });
            }
          }
          // Design "Zomboid"
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.evaluate(() => { try { localStorage.setItem('ucc_theme', 'zomboid'); } catch { /* egal */ } });
          await page.reload(); await page.waitForTimeout(1500);
          for (const nav of ['effects', 'bits', 'stats']) {
            await page.evaluate((n) => document.querySelector(`[data-nav="${n}"]`).click(), nav);
            await page.waitForTimeout(400);
            await page.screenshot({ path: path.join(process.env.UCC_SHOTS, `pz-theme-${nav}.png`), fullPage: true });
          }
          await page.evaluate(() => { try { localStorage.removeItem('ucc_theme'); } catch { /* egal */ } });
          const ov = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
          await ov.goto(`${base}/overlay`); await ov.waitForTimeout(1500);
          await ov.screenshot({ path: path.join(process.env.UCC_SHOTS, 'pz-overlay.png') });
        }
        // Lagebild-Fenster im Overlay (eingeschaltet): Stufe und Gründe aus dem Herzschlag
        {
          const vis = (await api('overlay/describe')).json.windows.filter((w) => w.visible).map((w) => w.id);
          await api('overlay/arrange', { visible: [...new Set([...vis, 'situation'])] });
          const ov2 = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
          ov2.on('pageerror', (e) => errs.push('overlay: ' + e.message));
          await ov2.goto(`${base}/overlay`);
          await ov2.waitForFunction(() => document.getElementById('situation')?.classList.contains('on'), null, { timeout: 8000 }).catch(() => {});
          yes(await ov2.isVisible('#situation') && /Lage|Situation/.test(await ov2.textContent('#sitLvl')), `Lagebild im Overlay: ${await ov2.textContent('#situation')}`);
          if (process.env.UCC_SHOTS) await ov2.screenshot({ path: path.join(process.env.UCC_SHOTS, 'pz-overlay-situation.png') });
          await ov2.close();
          await api('overlay/arrange', { visible: vis });
        }
        // Bild für die README: Zomboid-Design, Effekte (Testreste ausgeblendet)
        if (process.env.UCC_README_SHOTS) {
          const demo = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
          await demo.goto(`${base}/dashboard#token=${cfg.server.adminToken}`);
          await demo.evaluate(() => { try { sessionStorage.setItem('ucc_section', 'effects'); sessionStorage.setItem('ucc_tabs', '{"effects":"list"}'); localStorage.setItem('ucc_theme', 'zomboid'); } catch { /* egal */ } });
          await demo.reload(); await demo.waitForTimeout(2500);
          await demo.evaluate(() => { document.querySelector('[data-nav="effects"]').click(); document.querySelector('#subtabs [data-tab="list"]')?.click(); });
          await demo.waitForTimeout(800);
          await demo.evaluate(() => {
            document.getElementById('updateBadge').style.display = 'none';
            document.getElementById('navUpdateTag').hidden = true;
            document.querySelectorAll('.toast').forEach((t) => t.remove());
            for (const c of document.querySelectorAll('#chips .chip')) c.innerHTML = c.innerHTML.replace('testcaster', 'Mr.Unknown_GER');
            document.querySelectorAll('#actions .fx-card[data-custom="1"], #actions .fx-mini[data-custom="1"]').forEach((c) => c.remove());
            window.scrollTo(0, 0);
          });
          await demo.screenshot({ path: path.join(process.env.UCC_README_SHOTS, 'zomboid.png') });
          await demo.evaluate(() => { try { localStorage.removeItem('ucc_theme'); } catch { /* egal */ } });
          await demo.close();
        }
        eq(JSON.stringify(errs), '[]', 'Skriptfehler mit Zomboid');
      } finally { await browser.close(); }
    }
    // Diagnose zeigt die Mod
    const hz = (await api('health')).json.items.find((x) => x.id === 'game');
    eq(JSON.stringify([hz.level, hz.key]), '["ok","modOk"]', JSON.stringify(hz));
    // Spielwerte (HUD): ChaosCore bestellt sie bei der Mod, neue Ereignisse gehen einzeln ans Overlay
    let hz2 = await waitFor(async () => (await api('hud')).json.hud, 6000, 'Spielwerte aus der Mod');
    yes(hz2.char.name === 'Mock Mann' && hz2.stats.hunger === 30 && !hz2.ev && !(await api('hud')).json.sim, JSON.stringify(hz2));
    eq(JSON.parse(fs.readFileSync(path.join(pzLua, 'chaoscore_cmd.json'), 'utf8')).opts.hud, true, 'Wunsch an die Mod');
    eq((await api('features', { set: { quatsch: true } })).status, 400, 'unbekannter Bereich');
    yes((await api('features', { set: { hud: false } })).json.features.hud === false, 'HUD aus');
    await waitFor(async () => !(await api('hud')).json.hud, 4000, 'HUD abbestellt');
    eq(JSON.parse(fs.readFileSync(path.join(pzLua, 'chaoscore_cmd.json'), 'utf8')).opts.hud, false, 'Abbestellung an die Mod');
    await api('features', { set: { hud: true } });
    // Auto-Pause: Figur tot -> Belohnungen auf Twitch pausiert, wieder bereit -> freigegeben
    eq((await api('autopause', { graceSec: 1 })).json.graceSec, 5, 'Mindestwartezeit');
    const ownRw = () => mock.st.rewards.filter((x) => !x.foreign && x.title === 'Verband vom Chat');
    pzm.st.alive = false;
    await waitFor(() => ownRw().every((x) => x.is_paused === true), 12000, 'Belohnungen pausiert, solange die Figur tot ist');
    yes(/tot/.test((await st()).state.autoPause.reason || ''), JSON.stringify((await st()).state.autoPause));
    pzm.st.alive = true;
    await waitFor(() => ownRw().every((x) => x.is_paused === false), 12000, 'Belohnungen wieder frei');
    yes(!(await st()).state.autoPause.paused, 'Zustand frei');
    await api('features', { set: { autoPause: false } }); // nicht in die folgenden Simulator-Prüfungen hineinfunken
    // Simulator: ersetzt das Spiel, echte Einlösungen werden erstattet, Tests laufen
    let sm = (await api('sim', { on: true })).json;
    yes(sm.ok && sm.on, JSON.stringify(sm));
    hz2 = await waitFor(async () => { const j = (await api('hud')).json; return j.sim && j.hud; }, 4000, 'Simulator-Spielwerte');
    yes(hz2.char.name === 'Kate Ito' && hz2.sim, JSON.stringify(hz2).slice(0, 300));
    s1 = await st();
    yes(s1.state.sim === true && s1.game.link.sim === true && s1.game.link.connected, 'Simulator im Zustand sichtbar');
    const simAct = s1.actions.find((a) => a.title === 'Verband vom Chat');
    const simRid = redeem(simAct.title, 'EchterFan');
    await waitFor(() => mock.st.redemptionStatus[simRid] === 'CANCELED', 8000, 'echte Einlösung im Simulator erstattet');
    const simBefore = (await api('sim')).json.calls.length;
    r = (await api('simulate', { target: 'simworld', kind: 'points', id: simAct.id, user: 'SimTester', ignoreCooldown: true })).json;
    yes(r.ok && r.queued, JSON.stringify(r));
    await waitFor(async () => (await api('sim')).json.calls.length > simBefore, 8000, 'Probe-Einlösung lief im Simulator');
    sm = (await api('sim', { on: false })).json;
    yes(sm.ok && !sm.on && !(await st()).state.sim, 'Simulator aus');
    await api('features', { set: { autoPause: true } }); await api('autopause', { graceSec: 30 });
    // Mod installieren (nur lokal)
    const ins = (await api('pz/install', {})).json;
    yes(ins.ok && ins.mod.installed && ins.mod.version === '1.7.1' && fs.existsSync(path.join(A.home, 'Zomboid', 'mods', 'ChaosCore', '42', 'media', 'lua', 'server', 'ChaosCore', 'CCBridge.lua')) && fs.existsSync(path.join(A.home, 'Zomboid', 'mods', 'ChaosCore', 'common')), JSON.stringify(ins).slice(0, 400));
    eq((await api('pz/test', {})).status, 200, 'Verbindungstest');
    // <- zurück zu CS2
    r = (await api('game/profile', { id: 'cs2' })).json;
    yes(r.changed && r.twitch.done && !r.twitch.errors.length, JSON.stringify(r).slice(0, 600));
    yes(!mock.st.rewards.some((x) => x.title === 'Besuch von hinten' || x.title === 'Verband vom Chat'), 'keine Zomboid-Reste auf Twitch');
    yes(rw('Shift-Polizei') && mock.st.rewards.length === (await st()).actions.filter((a) => a.enabled).length, 'CS2-Belohnungen wieder da');
    s1 = await st();
    yes(s1.game.profile === 'cs2' && !s1.game.link && s1.bitsActions.some((a) => a.id === 'bits_golden_kill'), 'CS2 aktiv, Mod-Verbindung zu');
    eq((await api('pz/test', {})).status, 409, 'Test nur bei aktivem Zomboid');
  } finally {
    pzm.stop();
    if ((await st()).game.profile !== 'cs2') await api('game/profile', { id: 'cs2' });
    await api('games', { games: ['cs2'] });
    await api('bitsmenu', { enabled: bmWas });
  }
});

await t('Absturzsicheres Speichern: keine halben Dateien, kaputte config.json wird aus der Sicherungskopie geholt, Zugangsdaten-Klartext wird erkannt', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'atomic-'));
  const r = await run('test/unit-atomic.mjs', [], { ...process.env, UCC_DATA_DIR: path.join(dir, 'data'), NO_COLOR: '1' });
  yes(r.out.includes('ATOMIC-OK'), r.out.slice(-1500));
});

await t('Datenbank-Migrationen: alte Datenbanken werden genau einmal nachgerüstet, neuere abgelehnt, Löschen und Season-Wechsel sind atomar', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'db-'));
  const r = await run('test/unit-db.mjs', [], { ...process.env, UCC_DATA_DIR: path.join(dir, 'data'), NO_COLOR: '1' });
  yes(r.out.includes('DB-OK'), r.out.slice(-1500));
});

await t('Warteliste: Pause hält auch einen wartenden Effekt an, „Queue leeren“ erstattet auch den ersten wartenden Eintrag', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'queue-'));
  const r = await run('test/unit-queue.mjs', [], { ...process.env, UCC_DATA_DIR: path.join(dir, 'data'), NO_COLOR: '1' });
  yes(r.out.includes('QUEUE-OK'), r.out.slice(-1500));
});

await t('Überlebens-Chronik: Kopf, beide Seiten, höchstens 80 Zeichen, keine Steuerzeichen', async () => {
  const r = await run('test/unit-chronicle.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('CHRONICLE-OK'), r.out.slice(-1500));
});

await t('Risikoklassen je Effekt; Stream-Check im echten Spielstand lässt Nicht-Rücksetzbares aus', async () => {
  const r = await run('test/unit-risk.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('RISK-OK'), r.out.slice(-1500));
});

await t('Lagebild: Stufen, Gründe, fail-closed bei fehlenden Werten, Hysterese, Verlauf, Chatzeile ab Werk aus', async () => {
  const r = await run('test/unit-situation.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('SITUATION-OK'), r.out.slice(-1500));
});

await t('Rettungsaufruf: ab Werk aus, Abklingzeit, Zählen, Erfolg und Ablauf', async () => {
  const r = await run('test/unit-rescue.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('RESCUE-OK'), r.out.slice(-1500));
});

await t('Gegenstände mit Geschichte: Meldungen, Texte, Ereignis-Schicht, keine doppelten Meldungen', async () => {
  const r = await run('test/unit-item-stories.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('ITEMSTORIES-OK'), r.out.slice(-1500));
});

await t('KI-Texte (experimentell): ab Werk aus, Prüfung jeder Zeile, 3 s Zeitlimit mit Vorlage', async () => {
  const r = await run('test/unit-ai-texts.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('AITEXTS-OK'), r.out.slice(-1500));
});

await t('Baukasten 2.0: Wenn-dann je Schritt (Prüfung, fail-closed, Klartext, Risiko des sonst-Zweigs)', async () => {
  const r = await run('test/unit-builder.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('BUILDER-OK'), r.out.slice(-1500));
});

await t('Mod-Installation mit Rückweg: gesperrte Dateien lassen die alte Mod unverändert', async () => {
  const r = await run('test/unit-mod-install.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('MODINSTALL-OK'), r.out.slice(-1500));
});

await t('Ereignis-Schicht: feste Arten, bereinigte Felder, Zuschauer-Geschichte, keine Simulationen', async () => {
  const r = await run('test/unit-world.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('WORLD-OK'), r.out.slice(-1500));
});

await t('Szenen-Prüfung: Form, Grenzen, Verweise nur auf vorhandene Aktionen, keine Verschachtelung, keine Sondereffekte', async () => {
  const r = await run('test/unit-scenes.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('SCENE-OK'), r.out.slice(-1500));
});

await t('Overlay-Umbau (Einheiten): Chatbefehle mit Seiten unter 500 Zeichen, Moderatorrechte ohne Not-Aus, Bereichs-Schalter, HUD-Ebenen, Simulator', async () => {
  const r = await run('test/unit-live.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('LIVE-OK'), r.out.slice(-1500));
});

await t('Overlay-Konzept 2 (Einheiten): Banner-Beschreibung, alte Designs umgestellt, Passt-gerade als Zuschauer-Code', async () => {
  const r = await run('test/unit-overlay.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('OVERLAY-OK'), r.out.slice(-1500));
});

await t('Eingebaute Twitch-App: voreingestellt, Anmelden ohne eigene App, Wechsel nur mit Zustimmung (alte Belohnungen gelöscht, fremde bleiben)', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'twapp-'));
  const r = await run('test/unit-twitch-app.mjs', [], { ...process.env, UCC_DATA_DIR: path.join(dir, 'data'), HOME: dir, NO_COLOR: '1' });
  yes(r.out.includes('TWITCH-APP-OK'), r.out.slice(-1500));
  const html = fs.readFileSync(path.join(ROOT, 'web', 'setup.html'), 'utf8');
  yes(['id="s2builtin"', 'id="useBuiltin"', 'id="s2own"', 'id="cidMove"', "code === 'rewards_owned'"].every((x) => html.includes(x)), 'Einrichtung: Auswahl der Twitch-App fehlt');
});

await t('Einrichtung im Browser mit eingebauter Twitch-App: Schritt 1 (Spiel, Zustimmung) nie übersprungen, Start klappt', async () => {
  const r = await run('test/e2e-setup.mjs', [], { ...process.env, NO_COLOR: '1' }, '', 90000);
  if (r.out.includes('SETUP-E2E-SKIP')) skip('kein Playwright/Browser');
  yes(r.out.includes('SETUP-E2E-OK'), r.out.slice(-1500));
});

await t('Moment-Wertung und Rückblick: Chat-Reaktion je Effekt, Rückblick mit Vorschlägen, Dashboard-API', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'rv-'));
  const r = await run('test/unit-review.mjs', [], { ...process.env, UCC_DATA_DIR: path.join(dir, 'data'), NO_COLOR: '1' });
  yes(r.out.includes('REVIEW-OK'), r.out.slice(-1500));
  const rv = (await api('review', {})).json;
  yes(Array.isArray(rv.sessions) && rv.sessions.length > 0 && rv.review?.totals && Array.isArray(rv.review.suggestions), JSON.stringify(rv).slice(0, 300));
  eq((await api('review', { session: 999999 })).json.review, null, 'unbekannte Sitzung');
  const html = fs.readFileSync(path.join(ROOT, 'web', 'dashboard.html'), 'utf8');
  yes(['id="reviewCard"', 'id="rvBody"', 'id="rvSession"'].every((x) => html.includes(x)), 'Rückblick-Karte fehlt');
});

await t('README-Prüfung: Release stoppt, solange die Texte eine ältere Version beschreiben', async () => {
  const r = await run('test/unit-readme-check.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('README-CHECK-OK'), r.out.slice(-1500));
});

await t('Stream-Rezepte: Vorschau, Anwenden über die geprüften Setter, ein Schritt zurück, eigene Rezepte', async () => {
  const r = await run('test/unit-recipes.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('RECIPES-OK'), r.out.slice(-1500));
  const st = (await api('recipes')).json;
  const pick = st.game === 'pz' ? 'cozy' : 'focus', other = st.game === 'pz' ? 'focus' : 'night';
  const rec = st.recipes.find((x) => x.id === pick);
  yes(rec && st.recipes.every((x) => x.game === st.game), JSON.stringify(st).slice(0, 300));
  const before = st.current;
  const pv = (await api('recipes/preview', { id: pick })).json;
  yes(Array.isArray(pv.changes), JSON.stringify(pv));
  const ap = (await api('recipes/apply', { id: pick })).json;
  yes(ap.ok && ap.current.maxQueue === rec.set.maxQueue && ap.current.goalKind === rec.set.goalKind && ap.current.autoIdle === rec.set.autoIdle && ap.active === pick, JSON.stringify(ap).slice(0, 400));
  yes(ap.undo?.name, 'Zurück-Schritt fehlt');
  eq((await api('recipes/save', { name: 'Kopie' })).status, 400, 'genau wie ein vorhandenes Rezept');
  const un = (await api('recipes/undo', {})).json;
  yes(un.ok && JSON.stringify(un.current) === JSON.stringify(before) && !un.undo, JSON.stringify(un).slice(0, 400));
  eq((await api('recipes/undo', {})).status, 409, 'nur ein Schritt zurück');
  eq((await api('recipes/apply', { id: other })).status, 404, 'Rezept eines anderen Spiels');
  await api('queuepolicy', { maxQueue: 7 }); // kein mitgeliefertes Rezept hat 7 Plätze
  const sv = (await api('recipes/save', { name: 'Mein Abend' })).json;
  yes(sv.ok && sv.recipes.some((x) => x.name === 'Mein Abend' && !x.builtin), JSON.stringify(sv).slice(0, 300));
  eq((await api('recipes/save', { name: 'mein abend' })).status, 400, 'doppelter Name');
  yes((await api('recipes/delete', { id: sv.id })).json.ok, 'löschen');
  await api('queuepolicy', { maxQueue: before.maxQueue });
  const html = fs.readFileSync(path.join(ROOT, 'web', 'dashboard.html'), 'utf8');
  yes(['id="recipeCard"', 'id="rcList"', 'id="rcUndo"', 'dashboard/recipes.js'].every((x) => html.includes(x)), 'Rezept-Karte fehlt');
});

await t('Zuschauer-Seite: Export als eine Datei, Panel-Text, nur https-Link, Link bei !effekte', async () => {
  const r = await run('test/unit-viewer-page.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('VIEWER-PAGE-OK'), r.out.slice(-1500));
  const v = (await api('viewer-page')).json;
  yes(v.html?.startsWith('<!DOCTYPE html>') && typeof v.panel === 'string' && v.counts && v.settings.url === '', JSON.stringify(v).slice(0, 300));
  eq((await api('viewer-page/settings', { url: 'http://unsicher.de' })).status, 400, 'nur https');
  const s1 = (await api('viewer-page/settings', { url: 'https://example.github.io/effekte.html', names: true })).json;
  yes(s1.ok && s1.settings.url === 'https://example.github.io/effekte.html' && s1.panel.includes('https://example.github.io/effekte.html'), JSON.stringify(s1.settings));
  const s2 = (await api('viewer-page/settings', { url: '', names: false })).json;
  yes(s2.ok && s2.settings.url === '' && !s2.panel.includes('https://'), 'Link entfernt');
  const html = fs.readFileSync(path.join(ROOT, 'web', 'dashboard.html'), 'utf8');
  yes(['id="viewerPageCard"', 'id="vpFrame"', 'sandbox="allow-scripts"', 'dashboard/viewer-page.js'].every((x) => html.includes(x)), 'Karte fehlt');
});

await t('Leistung: Overlays melden ihre Werte (nur vom eigenen Rechner), Anzeige im Status, Sparmodus-Hinweis', async () => {
  const r = await run('test/unit-overlay-perf.mjs', [], { ...process.env, NO_COLOR: '1' });
  yes(r.out.includes('OVERLAY-PERF-OK'), r.out.slice(-1500));
  const send = (body, origin) => fetch(`${base}/overlay-perf`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) });
  eq((await send({ id: 'e2e', fps: 60, longMs: 0, nodes: 10 }, 'https://boese.example')).status, 403, 'fremde Webseite');
  eq((await send({ id: 'e2e', fps: 'viel', longMs: 0, nodes: 10 }, base)).status, 400, 'ungültige Werte');
  eq((await send({ id: 'e2e', fps: 12, longMs: 900, nodes: 10 }, base)).status, 204, 'eigene Seite');
  const o = (await st()).resources.overlayPerf.find((x) => x.id === 'e2e');
  yes(o && o.verdict === 'heavy' && o.fps === 12, JSON.stringify(o));
  const html = fs.readFileSync(path.join(ROOT, 'web', 'dashboard.html'), 'utf8');
  yes(['id="perfCard"', 'id="perfBody"', 'dashboard/perf.js'].every((x) => html.includes(x)), 'Leistungs-Karte fehlt');
  const ov = fs.readFileSync(path.join(ROOT, 'web', 'overlay.html'), 'utf8');
  yes(ov.includes("fetch('/overlay-perf'") && ov.includes('window.self !== window.top'), 'Overlay misst sich nicht oder auch in der Vorschau');
});

await t('Sicherungen: ohne Zugangsdaten, mit Datenbank, Wiederherstellen beim Start, höchstens 10, Dashboard-API', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'bk-'));
  const r = await run('test/unit-backups.mjs', [], { ...process.env, UCC_DATA_DIR: path.join(dir, 'data'), NO_COLOR: '1' });
  yes(r.out.includes('BACKUPS-OK'), r.out.slice(-1500));
  const l = (await api('backups')).json;
  yes(Array.isArray(l.list) && l.keep === 10, JSON.stringify(l).slice(0, 300));
  yes(l.list.some((b) => b.reason === 'start'), 'tägliche Sicherung beim Start fehlt');
  const c = (await api('backups/create', { note: 'Test' })).json;
  yes(c.ok && c.backup.files.includes('config.json') && c.backup.files.includes('ucc.db') && !c.backup.files.includes('tokens.json'), JSON.stringify(c.backup));
  eq((await api('backups/restore', { id: '../x', restart: false })).status, 400, 'ungültige Id');
  const rs = (await api('backups/restore', { id: c.backup.id, restart: false })).json;
  yes(rs.ok && rs.from === c.backup.id && !rs.restarting, JSON.stringify(rs));
  yes((await api('backups')).json.pending?.from === c.backup.id, 'vorgemerkt');
  await api('backups/cancel', {});
  yes(!(await api('backups')).json.pending, 'abgebrochen');
});

await t('Hotkeys: Pause und Überspringen mit Standard, ändern, löschen, keine Doppelten, Not-Aus nie leer; AutoHotkey-Skript kennt alle', async () => {
  const s0 = (await api('status')).json.bridge;
  eq(JSON.stringify([s0.panicHotkey, s0.pauseHotkey, s0.skipHotkey]), '["^!End","^!Home","^!PgDn"]', 'Standard-Hotkeys');
  let r = (await api('hotkeys', { pauseHotkey: '^!p' })).json;
  eq(r.hotkeys.pauseHotkey, '^!p');
  eq((await api('hotkeys', { skipHotkey: '^!p' })).status, 400, 'doppelt');
  eq((await api('hotkeys', { panicHotkey: '' })).status, 400, 'Not-Aus leer');
  eq((await api('hotkeys', { skipHotkey: 'Strg+X' })).status, 400, 'ungültig');
  r = (await api('hotkeys', { skipHotkey: '' })).json;
  eq(r.hotkeys.skipHotkey, '', 'aus');
  eq((await api('stats/config', { failHotkey: '^!p' })).status, 400, 'Fail darf nicht Pause sein');
  r = (await api('hotkeys', { pauseHotkey: '^!Home', skipHotkey: '^!PgDn' })).json;
  eq(JSON.stringify([r.hotkeys.pauseHotkey, r.hotkeys.skipHotkey]), '["^!Home","^!PgDn"]');
  const ahkSrc = fs.readFileSync(path.join(ROOT, 'ahk', 'panic.ahk'), 'utf8');
  yes(ahkSrc.includes('"pause"') && ahkSrc.includes('"skip"') && ahkSrc.includes('ExitApp(42)'), 'panic.ahk');
  const br = fs.readFileSync(path.join(ROOT, 'src', 'bridge.js'), 'utf8');
  yes(/line === 'pause'\) more\.onPause/.test(br) && /line === 'skip'\) more\.onSkip/.test(br), 'Bridge leitet pause/skip weiter');
});

await t('Diagnosezentrum: Ampel pro Dienst, schlimmster Zustand oben, Texte de/en vollständig, API', async () => {
  const { healthReport } = await import('../src/health.js');
  const now = Date.now();
  const base = { twitch: { status: 'connected', login: 'x' }, gsi: { connected: true }, game: { name: 'CS2', supportsGsi: true }, bridge: { kind: 'ahk' }, overlayClients: 1,
    obs: { enabled: false }, ai: {}, uploads: { enabled: false }, backups: [{ created: now - 3600e3 }], freeBytes: 50 * 1024 ** 3, log: [] };
  let h = healthReport(base, now);
  eq(h.overall, 'ok', JSON.stringify(h.items.filter((x) => x.level !== 'ok' && x.level !== 'off')));
  eq(h.items.find((x) => x.id === 'uploads').level, 'off', 'Uploads aus = kein Problem');
  h = healthReport({ ...base, twitch: { status: 'auth_failed' }, freeBytes: 3 * 1024 ** 3, backups: [], overlayClients: 0,
    log: [`${new Date(now - 60e3).toISOString()} ERROR kaputt`] }, now);
  eq(h.overall, 'fail');
  const lv = Object.fromEntries(h.items.map((x) => [x.id, x.level]));
  eq(JSON.stringify([lv.twitch, lv.disk, lv.backups, lv.overlay, lv.log]), '["fail","warn","warn","warn","warn"]');
  yes(h.items.find((x) => x.id === 'twitch').fix === 'settings' && /Twitch/.test(h.items.find((x) => x.id === 'twitch').text), 'Beheben-Ziel und Klartext');
  h = healthReport({ ...base, secrets: { available: true, plain: ['KI-Schlüssel'] } }, now);
  yes(h.items.find((x) => x.id === 'secrets')?.level === 'warn' && /KI-Schlüssel/.test(h.items.find((x) => x.id === 'secrets').text), 'Klartext-Rückfall sichtbar');
  eq(healthReport({ ...base, secrets: { available: false, plain: [] } }, now).items.find((x) => x.id === 'secrets').level, 'off', 'ohne Windows kein Problem');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'health.js'), 'utf8');
  const keys = [...src.matchAll(/add\('\w+', [^,]+, (?:[^,]*\? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean);
  yes(keys.length >= 28, `zu wenige Schlüssel gefunden: ${keys.length}`);
  for (const f of ['de.json', 'en.json']) { const hz = JSON.parse(fs.readFileSync(path.join(ROOT, 'locale', f), 'utf8')).dash.hz; for (const k of keys) yes(hz[k], `${f}: dash.hz.${k} fehlt`); }
  const r = (await api('health')).json;
  yes(['ok', 'warn', 'fail'].includes(r.overall) && r.items.length === 11 && r.items.every((x) => x.id && x.level && x.text), JSON.stringify(r).slice(0, 400));
  eq(r.items.find((x) => x.id === 'bridge').level, 'warn', 'Testlauf: Tasten-Effekte simuliert');
});

await t('Log enthält keine Geheimnisse', async () => {
  const log = fs.readFileSync(path.join(A.data, 'ucc.log'), 'utf8') + srvOut;
  for (const secret of [cfg.server.adminToken, cfg.server.gsiToken, mock.st.accessToken, mock.st.refreshToken, 'AT1', 'RT1', 'yt-refresh', 'tt-refresh', 'tt-secret', 'yt-secret', 'AIzaTestKey_1234567890abcdef']) yes(!log.includes(secret), `Geheimnis im Log/Terminal: ${secret.slice(0, 4)}…`);
});

await t('Beenden: Der Dashboard-Knopf existiert und fährt das Programm sauber herunter', async () => {
  const page = await (await fetch(`${base}/dashboard`)).text();
  yes(/id="quit"/.test(page) && /id="restart"/.test(page), 'Knöpfe fehlen im Dashboard');
  const exited = new Promise((resolve) => srv.once('exit', (code) => resolve(code)));
  yes((await api('quit', {})).json.ok, 'quit');
  const code = await Promise.race([exited, sleep(6000).then(() => 'timeout')]);
  yes(code !== 'timeout', 'Programm läuft nach "Beenden" weiter');
});

ac.abort();
srv.kill('SIGINT');
await sleep(500);
srv.kill();
// Teststabilität (untersucht 2026-11-13): vereinzelt beendete sich der Lauf nach dem letzten
// bestandenen Test nicht - mock.stop() wartet auf das Schließen aller Verbindungen zum simulierten
// Twitch, und eine noch offene Verbindung hielt den Lauf dann bis zum äußeren Abbruch fest, OHNE
// dass je eine Ergebniszeile erschien. Aufräumen darf das Ergebnis nicht verschlucken: höchstens
// 3 s warten, dann weiter.
upMock.close().catch(() => {});
const mockStopped = await Promise.race([mock.stop().then(() => true), sleep(3000).then(() => false)]);
if (!mockStopped) console.log('  (Hinweis: der simulierte Twitch-Server hat sich nicht innerhalb von 3 s geschlossen - Aufräumen übersprungen)');
fs.rmSync(tmp, { recursive: true, force: true });
globalThis.__runDone = true;
const full = passed - partial.length;
console.log(`\n${failed ? '✖' : notRun.length || partial.length ? '◐' : '✔'} ${full} bestanden, ${failed} fehlgeschlagen`
  + `${partial.length ? `, ${partial.length} nur teilweise geprüft` : ''}${notRun.length ? `, ${notRun.length} nicht gelaufen (Werkzeug fehlt)` : ''}`
  + `${skipped ? `, ${skipped} abgewählt (UCC_TEST_GREP)` : ''}${failed ? `: ${failures.join(' | ')}` : ''}`);
if (notRun.length) console.log(`  Nicht gelaufen: ${notRun.join(' | ')}`);
if (partial.length) console.log(`  Nur teilweise: ${partial.join(' | ')}`);
console.log('');
if (failed) console.log(srvOut.split('\n').slice(-40).join('\n'));
process.exit(failed ? 1 : 0);
