// Reproduzierbarer Zufallstest der Warteschlange: zufällige Reihenfolge von Einlösungen, Cheers, Doppelzustellung,
// Pause, Not-Aus, Twitch-Ausfall, voller Warteschlange, fehlenden und späten Quittungen, Abstürzen und Neustarts.
// Startwert und Ereignisfolge stehen im Fehlerfall in der Ausgabe.
//   UCC_SEED=123 node test/unit-queue-random.mjs     genau einen Lauf wiederholen
//   UCC_RUNS=200 node test/unit-queue-random.mjs     mehr Läufe
import assert from 'node:assert/strict';
import { ACTIONS, until, wait, world } from './engine-harness.mjs';

const fixed = process.env.UCC_SEED ? Number(process.env.UCC_SEED) : null;
const first = fixed ?? (Date.now() % 1e9);
const RUNS = fixed != null ? 1 : Number(process.env.UCC_RUNS) || 12;
const rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const FINAL = ['done', 'refunded', 'failed'];

async function run(seed) {
  const rnd = rng(seed);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const log = [];
  const note = (...x) => log.push(x.join(' '));
  const w = world({ maxQueue: 4 });
  const known = [], cheers = [], late = [];
  w.game.mode = () => {
    const x = rnd();
    return x < 0.7 ? 'ok' : x < 0.8 ? 'fail' : x < 0.9 ? 'silent-ran' : 'silent-lost';
  };
  const orig = w.game.run.bind(w.game);
  w.game.run = async (cmd, args, user, o) => {
    const before = w.game.runs.length;
    const r = await orig(cmd, args, user, o);
    if (r.err === 'timeout') { const ran = w.game.runs.length > before; late.push({ cmd, ok: ran, err: ran ? null : 'no_space', meta: o.meta }); note('  keine Quittung für', cmd, o.meta.redId, ran ? '(lief)' : '(kam nie an)'); }
    return r;
  };
  try {
    await w.start();
    let n = 0;
    for (let i = 0; i < 45; i++) {
      const x = rnd();
      if (x < 0.34) { const id = `r${++n}`, a = pick(ACTIONS).id; known.push([id, a]); note('Einlösung', id, a); await w.redeem(id, a, `z${n % 3}`); }
      else if (x < 0.5) { const id = `m${++n}`, a = pick(ACTIONS).id; cheers.push([id, a]); note('Cheer', id, a); await w.cheer(id, a, 100, `b${n % 3}`); }
      else if (x < 0.57 && known.length) { const [id, a] = pick(known); note('doppelt', id); await w.redeem(id, a); }
      else if (x < 0.62 && cheers.length) { const [id, a] = pick(cheers); note('doppelt', id); await w.cheer(id, a); }
      else if (x < 0.68) { const p = !w.engine.paused; note(p ? 'Pause' : 'Weiter'); w.engine.setPaused(p); }
      else if (x < 0.71) { note('Not-Aus'); await w.engine.panic(); w.engine.setPaused(false); }
      else if (x < 0.77) { w.twitch.down = !w.twitch.down; note('Twitch', w.twitch.down ? 'weg' : 'da'); }
      else if (x < 0.82) { w.game.state.connected = !w.game.state.connected; note('Spiel', w.game.state.connected ? 'da' : 'weg'); }
      else if (x < 0.88 && late.length) { const l = late.splice(Math.floor(rnd() * late.length), 1)[0]; note('späte Quittung', l.meta.redId, l.ok); await w.engine.lateReceipt(l); }
      else if (x < 0.92 && w.engine.reviews.length) { const r = pick(w.engine.reviews), d = pick(['done', 'refund']); note('Streamer klärt', r.id, d); await w.engine.resolveReview(r.id, d); }
      else if (x < 0.95 && w.engine.credits.length) { const c = pick(w.engine.credits); note('Guthaben einreihen', c.id); w.engine.resumeCredit(c.id); }
      else if (x < 0.98) { note('Absturz und Neustart'); w.crash(); await w.start(); }
      await wait(Math.floor(rnd() * 25));
    }
    note('Ende: alles wieder verbunden');
    w.game.state.connected = true; w.twitch.down = false; w.engine.setPaused(false);
    await w.idle(); await wait(20);
    w.crash(); await w.start(); // Neustart am Schluss: auch Reste der letzten Sekunde brauchen einen Verbleib
    w.engine.statusNext?.clear(); await w.engine.retryStatus();

    const rows = w.db.raw.prepare('SELECT * FROM redemptions').all();
    assert.equal(new Set(rows.map((r) => r.redemption_id)).size, rows.length, 'jede Einlösung steht einmal da');
    let score = 0;
    const credits = w.db.creditList();
    for (const r of rows) {
      const id = Number(r.id), who = `Einlösung ${id} (${r.redemption_id}, ${r.action_id})`;
      assert.ok(FINAL.includes(r.status), `${who}: Verbleib offen (${r.status})`);
      const main = w.game.runs.filter((x) => x.redId === id);
      const mainCmd = ACTIONS.find((a) => a.id === r.action_id).effect.game?.cmd || 'zombies';
      assert.ok(main.filter((x) => x.cmd === mainCmd).length <= (r.action_id === 'szene' ? 1 : 1), `${who}: Hauptteil lief mehrfach`);
      if (r.reward_id) {
        const settled = w.twitch.log.filter((l) => l.id === r.redemption_id);
        assert.ok(settled.length <= 1, `${who}: höchstens ein Abschluss bei Twitch`);
        if (r.review === 'unclear') assert.equal(settled.length, 0, `${who}: unklar bleibt bei Twitch offen`);
        else {
          assert.equal(settled.length, 1, `${who}: Abschluss fehlt`);
          assert.equal(settled[0].status, r.status === 'done' ? 'FULFILLED' : 'CANCELED', `${who}: Twitch passt zum Verbleib`);
          assert.equal(r.twitch_state, 'ok', `${who}: Twitch-Stand`);
        }
      } else {
        const own = credits.filter((c) => c.redId === id);
        assert.ok(own.length <= 1, `${who}: ein Guthaben`);
        if (r.status === 'done') assert.equal(own.length, 0, `${who}: Guthaben UND volle Erfüllung`);
        const moved = w.db.raw.prepare("SELECT 1 FROM redemption_events WHERE red_id = ? AND step = 'credit_resumed'").get(id);
        if (r.status !== 'done' && r.review !== 'contradiction' && !moved) assert.equal(own.length, 1, `${who}: bezahlte Bits ohne Verbleib`);
      }
      if (r.review === 'unclear') assert.ok(w.engine.reviews.some((x) => x.id === id), `${who}: Klärungsfall sichtbar`);
      if (r.status === 'done') score += 10;
    }
    const total = Number(w.db.raw.prepare('SELECT SUM(chaos) c FROM viewers').get().c || 0);
    assert.equal(total, score, 'jede erledigte Einlösung zählt genau einmal');
    // Kein bezahlter Cheer verschwindet spurlos
    for (const [id] of cheers) assert.ok(rows.some((r) => r.redemption_id === `bits_${id}`), `Cheer ${id} fehlt`);
    const c = { runs: w.game.runs.length, rows: rows.length, unclear: rows.filter((r) => r.review === 'unclear').length };
    w.crash();
    return c;
  } catch (e) {
    process.stdout.write(`\nStartwert ${seed}\nEreignisfolge:\n${log.map((l) => `  ${l}`).join('\n')}\n`);
    throw e;
  }
}

const sum = { runs: 0, rows: 0, unclear: 0 };
const quiet = console.log;
void until;
for (let i = 0; i < RUNS; i++) { const r = await run(first + i); for (const k of Object.keys(sum)) sum[k] += r[k]; }
quiet(`Startwerte ${first} bis ${first + RUNS - 1}: ${sum.rows} Einlösungen, ${sum.runs} Spielbefehle, ${sum.unclear} offene Klärungsfälle`);
quiet('QUEUE-RANDOM-OK');
process.exit(0);
