// Warteliste: Pause und „Queue leeren“ greifen auch für einen Effekt, der gerade auf seinen
// Spielmoment wartet (waitReady). Ohne echte Engine-Abhängigkeiten: nur die Warteschlangen-Methoden.
import assert from 'node:assert/strict';
const { Engine } = await import('../src/engine.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function fakeEngine() {
  const e = Object.create(Engine.prototype);
  Object.assign(e, {
    cfg: { engine: { holdTimeoutSec: 60 }, bitsPriority: { enabled: false } },
    queue: [], current: null, paused: false, closed: false, looping: false, cool: new Map(),
    gameReady: 'wait', executed: [], rejected: [],
  });
  e.evaluate = () => e.gameReady;
  e.execute = async (item) => { e.executed.push(item.qid); };
  e.reject = async (item, reason, status) => { e.rejected.push({ qid: item.qid, reason, status }); };
  e.emitState = () => {};
  return e;
}
const item = (qid) => ({ qid, user: 'u', action: { id: 'a', title: 'A' } });

// 1) Pause, während der Effekt wartet: Er startet nicht, sobald das Spiel bereit ist, sondern erst nach dem Fortsetzen.
{
  const e = fakeEngine();
  e.queue.push(item(1));
  const run = e.loop();
  await wait(100);
  e.paused = true;
  e.gameReady = 'ok';
  await wait(1500);
  assert.deepEqual(e.executed, [], 'pausiert: wartender Effekt darf nicht starten');
  assert.deepEqual(e.rejected, [], 'pausiert: wartender Effekt darf nicht erstattet werden');
  e.paused = false;
  await run;
  assert.deepEqual(e.executed, [1], 'nach dem Fortsetzen läuft er');
}

// 2) Pause zählt nicht gegen die Wartezeit: kein Erstatten wegen „Kein passender Spielmoment“ nur durch die Pause.
{
  const e = fakeEngine();
  e.cfg.engine.holdTimeoutSec = 1;
  e.queue.push(item(1));
  e.paused = true;
  const run = e.loop();
  await wait(1800);
  e.paused = false;
  e.gameReady = 'ok';
  await run;
  assert.deepEqual(e.rejected, []);
  assert.deepEqual(e.executed, [1]);
}

// 3) „Queue leeren“ ohne laufenden Effekt: auch der erste, gerade wartende Eintrag wird erstattet und läuft nie.
{
  const e = fakeEngine();
  e.queue.push(item(1), item(2), item(3));
  const run = e.loop();
  await wait(100);
  await e.clearQueue();
  assert.equal(e.queue.length, 0);
  assert.deepEqual(e.rejected.map((r) => r.qid), [1, 2, 3]);
  assert.ok(e.rejected.every((r) => r.status === 'refunded'));
  e.gameReady = 'ok';
  await run;
  assert.deepEqual(e.executed, [], 'geleerter Eintrag darf nicht mehr starten');
}

// 4) „Queue leeren“ während ein Effekt läuft: der laufende bleibt, alle wartenden werden erstattet (genau einmal).
{
  const e = fakeEngine();
  e.current = { item: item(0) };
  e.queue.push(item(1), item(2));
  await e.clearQueue();
  assert.deepEqual(e.rejected.map((r) => r.qid), [1, 2]);
  assert.equal(e.queue.length, 0);
}
console.log('QUEUE-OK');
