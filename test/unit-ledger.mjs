// Verbleib jeder Einlösung (src/engine-ledger.js): doppelte Zustellung, Pause, Twitch-Ausfall, fehlende und
// späte Quittung, Teilerfolg, Not-Aus und Neustart. Echte Engine und Datenbank, gespieltes Spiel und Twitch.
import assert from 'node:assert/strict';
import { until, wait, world } from './engine-harness.mjs';

const tw = (w, id) => w.twitch.state.get(id).status;

// 1) Dieselbe Nachricht zweimal, auch nach einem Neustart: höchstens eine Ausführung und eine Wertung
{
  const w = world(); await w.start();
  await w.redeem('r1', 'horde'); await w.redeem('r1', 'horde');
  await w.cheer('m1', 'horde'); await w.cheer('m1', 'horde');
  await w.idle();
  assert.equal(w.game.runs.length, 2, 'je einmal');
  w.crash(); await w.start();
  await w.redeem('r1', 'horde'); await w.cheer('m1', 'horde');
  await w.idle(); await wait(30);
  assert.equal(w.game.runs.length, 2, 'nach dem Neustart nicht noch einmal');
  assert.equal(w.score('zoe'), 10); assert.equal(w.score('bob'), 10);
  assert.equal(tw(w, 'r1'), 'FULFILLED');
  w.crash();
}

// 2) Pause: wartende Einlösung behält ihren Platz, eine neue Punkteaktion wird abgelehnt
{
  const w = world(); await w.start();
  w.game.state.paused = true; // Spiel wartet
  await w.redeem('p1', 'horde');
  w.engine.setPaused(true); w.game.state.paused = false;
  await w.redeem('p2', 'regen');
  await wait(60);
  assert.equal(w.row('p1').status, 'queued'); assert.equal(tw(w, 'p1'), 'UNFULFILLED');
  assert.equal(w.row('p2').status, 'refunded'); assert.equal(tw(w, 'p2'), 'CANCELED');
  assert.equal(w.game.runs.length, 0);
  w.engine.setPaused(false); await w.idle();
  assert.deepEqual(w.game.runs.map((r) => r.title), ['HORDE']);
  w.crash();
}

// 3) Im Spiel gelungen, Twitch antwortet nicht: nur die Statusmeldung wird wiederholt - auch nach einem Neustart
{
  const w = world(); await w.start();
  w.twitch.down = true;
  await w.redeem('t1', 'horde'); await w.idle();
  let r = w.row('t1');
  assert.deepEqual([r.status, r.game, r.twitchWant, r.twitch], ['done', 'ok', 'FULFILLED', 'retry'], 'Spiel und Twitch getrennt');
  w.crash(); await w.start({ recover: false });
  assert.equal(w.row('t1').twitch, 'retry');
  w.twitch.down = false;
  await w.engine.retryStatus();
  r = w.row('t1');
  assert.deepEqual([r.twitch, tw(w, 't1')], ['ok', 'FULFILLED']);
  assert.equal(w.game.count(r.id), 1, 'nie erneut ausgeführt');
  assert.equal(w.score('zoe'), 10);
  w.crash();
}

// 4) Quittung nach der Zeitüberschreitung: erst Klärungsfall, dann mit der ursprünglichen Einlösung verbunden
{
  const w = world(); await w.start();
  w.game.mode = () => 'silent-ran';
  await w.redeem('l1', 'horde'); await w.idle();
  let r = w.row('l1');
  assert.deepEqual([r.review, r.game, tw(w, 'l1')], ['unclear', 'unknown', 'UNFULFILLED'], 'nichts geraten, nichts erstattet');
  assert.equal(w.engine.reviews.length, 1);
  assert.equal(w.score('zoe'), 0);
  await w.engine.lateReceipt({ cmd: 'zombies', ok: true, meta: w.game.sent[0].meta });
  await w.engine.lateReceipt({ cmd: 'zombies', ok: true, meta: w.game.sent[0].meta });
  r = w.row('l1');
  assert.deepEqual([r.status, r.game, r.review, tw(w, 'l1')], ['done', 'ok', 'settled', 'FULFILLED']);
  assert.equal(w.score('zoe'), 10, 'genau eine Wertung');
  assert.equal(w.game.runs.length, 1, 'kein zweiter Start');
  // Der Streamer hat schon erstattet, dann meldet sich das Spiel: Widerspruch bleibt sichtbar
  await w.redeem('l2', 'horde'); await w.idle();
  const l2 = w.row('l2');
  assert.ok(await w.engine.resolveReview(l2.id, 'quatsch'), 'nur zwei Antworten erlaubt');
  assert.equal(await w.engine.resolveReview(l2.id, 'refund'), null);
  assert.equal(tw(w, 'l2'), 'CANCELED');
  assert.ok(await w.engine.resolveReview(l2.id, 'done'), 'nur einmal entscheiden');
  await w.engine.lateReceipt({ cmd: 'zombies', ok: true, meta: w.game.sent.at(-1).meta });
  assert.equal(w.row('l2').review, 'contradiction');
  assert.equal(tw(w, 'l2'), 'CANCELED');
  assert.equal(w.game.runs.length, 2);
  assert.equal(await w.engine.resolveReview(l2.id, 'seen'), null);
  assert.equal(w.engine.reviews.length, 0);
  // Bits: das Guthaben bleibt bis zur Klärung und verschwindet, sobald der Effekt nachweislich lief
  await w.cheer('lb', 'horde'); await w.idle();
  const lb = w.row('bits_lb');
  assert.equal(lb.review, 'unclear');
  assert.equal(w.engine.credits.length, 1); assert.equal(w.engine.credits[0].auto, false, 'läuft nicht von selbst weiter');
  await w.engine.lateReceipt({ cmd: 'zombies', ok: true, meta: w.game.sent.at(-1).meta });
  assert.equal(w.engine.credits.length, 0, 'Guthaben und volle Erfüllung schließen sich aus');
  assert.equal(w.score('bob'), 10);
  w.crash();
}

// 5) Hauptteil gelungen, Nachwirkung oder zweiter Schritt scheitert: Teilerfolg, Hauptwertung einmal
{
  const w = world(); await w.start();
  w.game.mode = (cmd) => (cmd === 'noise' ? 'fail' : 'ok');
  await w.redeem('s1', 'szene'); await w.idle();
  const r = w.row('s1');
  assert.deepEqual([r.status, r.game, tw(w, 's1')], ['done', 'partial', 'FULFILLED']);
  assert.match(r.note, /SIRENE ausgefallen/);
  assert.equal(w.score('zoe'), 10);
  assert.deepEqual(w.results.map((x) => [x.part, x.ok]), [['main', true], ['after', false], ['cleanup', true]], 'Teile getrennt protokolliert');
  await w.redeem('k1', 'kombi', 'kim'); await w.idle();
  assert.equal(w.row('k1').game, 'partial'); assert.equal(w.score('kim'), 10);
  // Der Hauptteil scheitert: Punkte zurück, keine Wertung
  w.game.mode = () => 'fail';
  await w.redeem('s2', 'horde', 'ute'); await w.idle();
  assert.deepEqual([w.row('s2').status, w.row('s2').game, tw(w, 's2'), w.score('ute')], ['failed', 'failed', 'CANCELED', 0]);
  w.crash();
}

// 6) Not-Aus während einer Szene: keine weiteren regulären Schritte; der bestätigte Hauptteil bleibt gelaufen
{
  const w = world(); await w.start();
  w.game.mode = () => 'hang';
  await w.redeem('n1', 'szene'); await w.redeem('n2', 'horde');
  await until(() => w.game.hanging.length, 'Hauptteil läuft');
  await w.engine.panic();
  w.game.hanging.shift()({ ok: true, info: {} });
  await w.idle(); await wait(30);
  assert.deepEqual(w.game.runs.map((r) => r.cmd), ['zombies'], 'keine Nachwirkung, kein Aufräumbefehl nach dem Not-Aus');
  assert.deepEqual([w.row('n1').status, tw(w, 'n1')], ['done', 'FULFILLED']);
  assert.deepEqual([w.row('n2').status, tw(w, 'n2')], ['refunded', 'CANCELED']);
  assert.equal(w.engine.paused, true);
  w.crash();
}

// 7) Absturz: gesendet ohne Quittung = Klärungsfall, bestätigt = erledigt, wartend = erstattet. Nichts läuft erneut.
{
  const w = world(); await w.start();
  await w.redeem('c0', 'horde'); await w.idle();
  w.game.mode = () => 'hang';
  await w.redeem('c1', 'horde'); await w.redeem('c2', 'regen'); await w.cheer('cb', 'horde');
  await until(() => w.game.hanging.length, 'c1 oder Bits läuft');
  const running = w.game.sent.at(-1).meta.redId;
  w.crash();
  const before = w.game.runs.length;
  w.game.mode = () => 'ok';
  await w.start();
  for (const id of ['c1', 'c2']) {
    const r = w.row(id);
    if (r.id === running) assert.deepEqual([r.review, tw(w, id)], ['unclear', 'UNFULFILLED']);
    else assert.deepEqual([r.status, tw(w, id)], ['refunded', 'CANCELED']);
  }
  assert.equal(w.game.runs.length, before, 'ein Neustart führt keinen Befehl erneut aus');
  assert.equal(w.engine.credits.length, 1, 'bezahlte Bits bleiben sichtbar');
  // Die Mod kennt die Quittung der letzten Sitzung noch: Klärungsfall löst sich von selbst
  const row = w.db.ledger(running);
  w.game.recovered = { [row.redemptionId]: true };
  w.engine.setGameLink(w.game);
  await until(() => w.db.ledger(running).review === 'settled', 'geklärt');
  assert.equal(w.db.ledger(running).status, 'done');
  w.crash();
}

// 8) Wirkung bestätigt, Absturz vor der Meldung an Twitch
{
  const w = world(); await w.start();
  await w.redeem('d1', 'horde');
  await until(() => w.row('d1').game === 'ok', 'Quittung');
  assert.equal(w.row('d1').status, 'running', 'noch nicht abgeschlossen');
  w.crash(); await w.start();
  assert.deepEqual([w.row('d1').status, tw(w, 'd1'), w.game.runs.length], ['done', 'FULFILLED', 1]);
  assert.equal(w.score('zoe'), 10, 'die Wertung wird genau einmal nachgetragen');
  w.crash(); await w.start();
  assert.equal(w.score('zoe'), 10);
  w.crash();
}
console.log('LEDGER-OK');
process.exit(0);
