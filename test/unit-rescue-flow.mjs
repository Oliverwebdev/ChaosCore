// Rettung und Krisen im Zusammenspiel mit der echten Engine: Platz vor Bits, Bindung an die Figur, Wertung erst nach
// nachgewiesenem Überleben. Uhr und Spiel sind gespielt.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { until, wait, world } from './engine-harness.mjs';
const { RescueFlow } = await import('../src/rescue-flow.js');
const { CrisisTracker, FigureWatch } = await import('../src/crisis.js');

// ---------- Krisen: reine Regeln ----------
{
  let t = 0;
  const c = new CrisisTracker({ now: () => t });
  const ends = []; c.on('end', (e) => ends.push(e));
  const beat = (o = {}, ms = 1000) => { t += ms; c.beat({ connected: true, inGame: true, alive: true, paused: false, critical: true, figure: 'a', ...o }); };
  beat(); assert.ok(c.current);
  c.contribute({ user: 'Lena', title: 'Verband', figure: 'a' }); c.contribute({ user: 'lena', title: 'Tee', figure: 'a' }); c.contribute({ user: 'Tom', title: 'Verband', figure: 'a' });
  for (let i = 0; i < 20; i++) beat({ critical: false });
  assert.equal(ends.length, 0, '20 s reichen nicht: 30 s aktive Spielzeit nötig');
  for (let i = 0; i < 30; i++) beat({ critical: false, paused: true });
  assert.equal(ends.length, 0, 'Pause ist keine Spielzeit');
  for (let i = 0; i < 11; i++) beat({ critical: false });
  assert.deepEqual([ends[0].outcome, ends[0].people.map((p) => p.user)], ['survived', ['Lena', 'Tom']], 'je Person einmal');
  beat(); c.contribute({ user: 'Lena', figure: 'a' });
  for (let i = 0; i < 40; i++) beat({ critical: i % 10 === 0 });
  assert.equal(ends.length, 1, 'Lage nie 15 s stabil');
  beat({ alive: false, figure: 'b' });
  assert.equal(ends[1].outcome, 'died');
  beat({ figure: 'b' }); assert.equal(c.current.people.size, 0, 'neue Figur, neue Krise ohne alte Beiträge');
  beat({ figure: 'b', critical: false }, 15000);
  assert.deepEqual([ends[2].outcome, ends[2].why], ['open', 'link'], 'Datenlücke lässt den Ausgang offen');
}
{
  const w = new FigureWatch();
  const st = (o) => ({ connected: true, inGame: true, alive: true, save: 'welt', hours: 5, ...o });
  const a = w.update(st());
  assert.equal(w.update(st({ hours: 6 })), a);
  assert.equal(w.update({ connected: false }), a, 'ohne Daten nichts behaupten');
  assert.equal(w.update(st({ hours: 6 })), a, 'kurzer Aussetzer: dieselbe Figur');
  const b = w.update(st({ alive: false })); assert.notEqual(b, a);
  assert.equal(w.update(st({ hours: 0 })), b, 'nach dem Tod genau eine neue Figur');
  assert.notEqual(w.update(st({ save: 'andere' })), b);
}

// ---------- Ablauf mit Engine ----------
const setup = async (rescue = {}) => {
  const w = world({ configure: (c) => { c.pz.rescue = { enabled: true, seconds: 60, need: 3, cooldownMin: 20, actionId: 'verband', bitsFirst: false, ...rescue }; } });
  await w.start();
  Object.assign(w.game.state, { inGame: true, save: 'welt', hours: 5 });
  const sit = Object.assign(new EventEmitter(), { level: 'calm', last: { known: true, partial: false, score: 0, reasons: [] }, view: () => ({ level: sit.level }) });
  w.engine.situation = sit;
  const events = [], chat = [], saves = [];
  w.engine.on('fx', (f) => { if (/^rescue/.test(f.type)) events.push(f.type); });
  w.engine.replyChat = (x) => chat.push(x);
  w.flow = new RescueFlow({ engine: w.engine, cfg: w.cfg, link: () => w.game, situation: sit, world: () => ({ record: (t, d) => saves.push([t, d]) }), logger: { info() {} } });
  w.critical = (on) => { sit.level = on ? 'critical' : 'calm'; sit.last = { known: true, partial: false, score: on ? 9 : 0, reasons: [] }; w.flow.beat(); };
  return Object.assign(w, { events, chat, saves, sit });
};

// Ziel 3 bei gemeinsamer Abklingzeit: der Aufruf startet mit erreichbarem Ziel, eine Kanalpunkte-Hilfe genügt
{
  const w = await setup();
  w.engine.actions.categories.test.cooldownSec = 120;
  w.critical(true);
  assert.equal(w.flow.call.view().need, 1);
  await w.redeem('h1', 'verband', 'lena');
  await until(() => w.events.includes('rescue_done'), 'Rettung zugesagt');
  await w.idle();
  assert.equal(w.game.runs.length, 2, 'Hilfe und Rettung');
  assert.equal(w.flow.crisis.view().bonus, 'arrived');
  assert.equal(w.saves.filter(([t]) => t === 'save').length, 0, 'noch keine Rettung gewertet');
  assert.ok(w.steps('h1').includes('crisis'), 'Beitrag steht an der Einlösung');
  w.engine.actions.categories.test.cooldownSec = 0;
  w.crash();
}

// Keine Hilfe verfügbar: kein Aufruf, dafür der Grund; sobald eine da ist, startet er
{
  const w = await setup();
  w.engine.held = new Set(['points:verband']);
  w.critical(true);
  assert.equal(w.flow.call.view(), null); assert.equal(w.engine.publicState().rescueInfo.waiting, 'no_help');
  w.engine.held = null; w.flow.beat();
  assert.ok(w.flow.call.view());
  w.crash();
}

// Rettung und Bits gleichzeitig: nach dem laufenden Teil kommt zuerst die Rettung - auch ohne Bits-Vorrang-Einstellung
for (const bitsFirst of [false, true]) {
  const w = await setup({ need: 1, bitsFirst });
  w.cfg.bitsPriority.enabled = bitsFirst;
  w.critical(true);
  await w.redeem('h1', 'verband', 'lena');
  await w.cheer('b1', 'horde'); await w.cheer('b2', 'horde'); await w.redeem('p1', 'regen');
  await until(() => w.engine.queue.some((i) => i.rescue) || w.game.runs.length > 3, 'Rettung eingereiht');
  await w.idle();
  const order = w.game.runs.map((r) => r.cmd);
  const resc = order.lastIndexOf('heal');
  if (bitsFirst) assert.ok(order.indexOf('zombies') < resc, `bewusste Wahl: Bits zuerst (${order})`);
  else assert.equal(resc, 1, `Rettung direkt nach der laufenden Hilfe (${order})`);
  assert.equal(order.filter((c) => c === 'heal').length, 2, 'die Rettung läuft genau einmal');
  w.crash();
}

// Figur stirbt, bevor die Rettung dran ist: sie trifft nie die nächste Figur
{
  const w = await setup({ need: 1 });
  w.critical(true);
  w.game.mode = () => 'hang';
  await w.redeem('h1', 'verband', 'lena');
  await until(() => w.game.hanging.length, 'Hilfe läuft');
  w.game.state.paused = true;
  w.game.hanging.shift()({ ok: true, info: {} });
  await until(() => w.engine.queue.some((i) => i.rescue), 'Rettung wartet');
  w.game.state.alive = false; w.flow.beat();
  Object.assign(w.game.state, { alive: true, paused: false, hours: 0 }); w.flow.beat();
  w.critical(true);
  await w.idle(); await wait(20);
  assert.equal(w.game.runs.length, 1, 'die alte Rettung läuft nicht für die neue Figur');
  assert.ok(w.saves.some(([t, d]) => t === 'crisis' && d.outcome === 'died'));
  assert.equal(w.saves.filter(([t]) => t === 'save').length, 0);
  w.crash();
}

// Lage hat sich schon gelöst: keine Rettung mehr, dafür die Ansage
{
  const w = await setup({ need: 1 });
  w.critical(true);
  w.sit.level = 'tense';
  await w.redeem('h1', 'verband', 'lena');
  await w.idle();
  assert.equal(w.game.runs.length, 1);
  assert.ok(w.chat.some((x) => /bereits geschafft/.test(x)), w.chat.join('|'));
  w.crash();
}

// Not-Aus und Verbindungsverlust beenden den Aufruf, der Ausgang der Krise bleibt offen
for (const how of ['panic', 'link']) {
  const w = await setup();
  w.critical(true); assert.ok(w.flow.call.view());
  if (how === 'panic') await w.engine.panic(); else { w.game.state.connected = false; w.flow.tick(); }
  assert.equal(w.flow.call.view(), null);
  assert.equal(w.flow.crisis.last.outcome, 'open');
  w.crash();
}
console.log('RESCUE-FLOW-OK');
process.exit(0);
