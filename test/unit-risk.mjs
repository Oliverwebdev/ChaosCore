// Risikoklassen je Effekt und Stream-Check im echten Spielstand (lässt Nicht-Rücksetzbares aus).
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
const { effectRisk, blockRisk, RISK_TABLES, isPressureStep } = await import('../src/games/pz-effects.js');
const { PZ_BLOCKS } = await import('../src/games/pz-blocks.js');
const { StreamCheck } = await import('../src/games/stream-check.js');

const g = (cmd, args = {}) => ({ game: { cmd, args } });
assert.deepEqual(effectRisk(g('heal')), { risk: 'harmless', undo: true });
assert.deepEqual(effectRisk(g('weather', { kind: 'fog' })), { risk: 'expires', undo: true });
assert.deepEqual(effectRisk(g('world_mod', { kind: 'campfire' })), { risk: 'lasting', undo: false });
assert.deepEqual(effectRisk(g('player_mod', { kind: 'haircut' })), { risk: 'lasting', undo: false });
assert.deepEqual(effectRisk(g('player_mod', { kind: 'no_sprint' })), { risk: 'expires', undo: true });
assert.deepEqual(effectRisk(g('xp', { perk: 'Aiming', amount: 10 })), { risk: 'lasting', undo: false });
assert.deepEqual(effectRisk(g('zombies', { count: 3 })), { risk: 'critical', undo: true });
assert.deepEqual(effectRisk(g('mishap', { kind: 'blunt' })), { risk: 'lasting', undo: true }); // Waffenzustand setzt der Schutz zurück
assert.deepEqual(effectRisk({ shield: { minutes: 5 } }), { risk: 'harmless', undo: true });
// Kombi: das Schlimmste zählt, ein nicht rücksetzbarer Teil macht den ganzen Effekt "nur Testwelt"
assert.deepEqual(effectRisk({ combo: [g('message', { text: 'x' }), g('vehicle_mod', { kind: 'keys' }), g('zombies')] }), { risk: 'critical', undo: false });
// Jeder Baustein hat eine bewusste Klasse (kein stiller Rückfall)
for (const cmd of Object.keys(PZ_BLOCKS)) assert.ok(RISK_TABLES.block[cmd], `Risikoklasse fehlt: ${cmd}`);
for (const [cmd, kinds] of Object.entries(RISK_TABLES.kind)) for (const k of Object.keys(kinds)) assert.ok(PZ_BLOCKS[cmd].args.kind.includes(k), `${cmd}.${k} gibt es nicht`);
assert.equal(blockRisk({ cmd: 'hardcore', args: { kind: 'death' } }).risk, 'critical');
// "Tod nach Chaos-Effekt" zählt nur echten Druck
assert.equal(isPressureStep({ cmd: 'zombies', args: {} }), true);
assert.equal(isPressureStep({ cmd: 'noise', args: {} }), true);
assert.equal(isPressureStep({ cmd: 'world_mod', args: { kind: 'alarm' } }), true);
assert.equal(isPressureStep({ cmd: 'player_mod', args: { kind: 'drop_pants' } }), false);
assert.equal(isPressureStep({ cmd: 'world_mod', args: { kind: 'lights_off' } }), false);
assert.equal(isPressureStep({ cmd: 'stat', args: {} }), false);
// ab Mod 1.7.0: Feuerring kritisch, Feuerwerk rücksetzbar (lockt nur weg), Scherben bleiben, Mutprobe kann Lärm machen
assert.deepEqual(effectRisk(g('fire_ring', { radius: 6 })), { risk: 'critical', undo: true });
assert.deepEqual(effectRisk(g('world_mod', { kind: 'fireworks' })), { risk: 'expires', undo: true });
assert.deepEqual(effectRisk(g('world_mod', { kind: 'glass' })), { risk: 'lasting', undo: false });
assert.deepEqual(effectRisk(g('player_mod', { kind: 'invisible' })), { risk: 'harmless', undo: true });
assert.deepEqual(effectRisk(g('zombie_mod', { kind: 'sprint' })), { risk: 'critical', undo: true });
assert.deepEqual(effectRisk(g('item_rain', { items: [['Base.Pan']] })), { risk: 'harmless', undo: true });
assert.equal(isPressureStep({ cmd: 'challenge', args: { kind: 'kills' } }), true);
assert.equal(isPressureStep({ cmd: 'warp', args: { kind: 'hop' } }), true);
assert.equal(isPressureStep({ cmd: 'warp', args: { kind: 'rewind' } }), false);
assert.equal(isPressureStep({ cmd: 'player_mod', args: { kind: 'stomp' } }), true);
// Mod-Spiegel: NO_UNDO in der Lua-Datei passt zu pz-effects.js
{
  const fs = await import('node:fs');
  const lua = fs.readFileSync(new URL('../games/pz/mod/ChaosCore/42/media/lua/server/ChaosCore/CCEffects.lua', import.meta.url), 'utf8');
  for (const [cmd, v] of Object.entries(RISK_TABLES.noUndo)) {
    if (v === true) assert.match(lua, new RegExp(`NO_UNDO = \\{[^]*?${cmd} = true`), `Lua NO_UNDO ${cmd}`);
    else for (const k of Object.keys(v)) assert.match(lua, new RegExp(`${cmd} = \\{[^}]*${k} = true`), `Lua NO_UNDO ${cmd}.${k}`);
  }
}

// Stream-Check: im bestehenden Spielstand werden nicht rücksetzbare Effekte nicht geschickt
const calls = [];
const engine = new EventEmitter();
const list = [
  { id: 'a', title: 'Heilung', enabled: true, cost: 10, direction: 'help', effect: g('heal') },
  { id: 'b', title: 'Lagerfeuer', enabled: true, cost: 20, direction: 'harm', effect: g('world_mod', { kind: 'campfire' }) },
];
engine.actions = { list, byId: new Map(list.map((a) => [a.id, a])) };
engine.bitsActions = { list: [], byId: new Map() };
engine.gameLink = {
  status: () => ({ save: 'Echt', mod: '1.5.0', blocks: [...Object.keys(PZ_BLOCKS), 'protect'] }),
  run: async (cmd, args) => { calls.push({ cmd, args }); return { ok: true, info: {} }; },
};
engine.simulate = async ({ actionId }) => {
  const a = engine.actions.byId.get(actionId);
  calls.push({ cmd: a.effect.game.cmd, args: a.effect.game.args });
  setImmediate(() => engine.emit('game_result', { sim: true, user: 'Stream-Check', action: { title: a.title }, ok: true, info: {} }));
  return { queued: true };
};
const sc = new StreamCheck({ engine, logger: { info() {}, warn() {}, error() {} }, stepTimeoutMs: 2000 });
sc.showMs = 1;
const st = sc.start({ kinds: ['points'], world: 'existing' });
const camp = st.items.find((i) => i.id === 'b');
assert.equal(camp.status, 'skip'); assert.equal(camp.testOnly, true); assert.match(camp.detail, /Testwelt/);
await new Promise((r) => { const t = setInterval(() => { if (!sc.state.running) { clearInterval(t); r(); } }, 10); });
assert.equal(calls.find((c) => c.cmd === 'protect' && c.args.on === true).args.strict, true, 'Mod-Rückhalt: strict');
assert.equal(sc.state.items.find((i) => i.id === 'b').status, 'skip');
assert.equal(sc.results['points:b'], undefined, 'ausgelassen heißt nicht geprüft');
assert.equal(sc.results['points:a'].status, 'ok');
assert.ok(!calls.some((c) => c.cmd === 'world_mod'), 'Lagerfeuer nie geschickt');
// nur Nicht-Rücksetzbares gewählt -> klare Meldung
assert.throws(() => sc.start({ kinds: ['points'], only: ['points:b'], world: 'existing' }), /Testwelt/);
// Mod-Diagnose: fehlende Spielereignisse -> betroffene Zähler "nicht verfügbar"
const { trackUnavailable } = await import('../src/games/pz-stats.js');
assert.deepEqual(trackUnavailable(['LevelPerk', 'OnWeaponSwing']).sort(), ['levels', 'shots', 'swings']);
assert.deepEqual(trackUnavailable({}), []);
// Versionswächter
const { compatState, versionBlocks, cmpVersion, PZ_COMPAT } = await import('../src/games/pz-compat.js');
assert.equal(cmpVersion('42.21.0', '42.3.9'), 1);
assert.equal(compatState('42.21.0').level, 'ok');
assert.equal(compatState('42.99.1').level, 'untested');
assert.equal(compatState('41.78.16').level, 'unsupported');
assert.equal(compatState(null).level, 'unknown');
assert.match(versionBlocks('zombies', '41.78.16'), /Build 42/);
assert.equal(versionBlocks('zombies', '42.21.0'), null);
assert.equal(versionBlocks('zombies', undefined), null, 'ältere Mod ohne Meldung: nichts sperren');
PZ_COMPAT.disable.push({ from: '42.30.0', blocks: ['weather'] });
assert.match(versionBlocks('weather', '42.31.0'), /abgeschaltet/);
assert.equal(versionBlocks('weather', '42.21.0'), null);
PZ_COMPAT.disable.pop();
// Spiel-Vertrag: jedes Profil erfüllt ihn, ein unvollständiges wird erkannt
const { PROFILES, checkProfile } = await import('../src/games/index.js');
for (const p of Object.values(PROFILES)) assert.equal(checkProfile(p), null, p.id);
assert.match(checkProfile({ id: 'x', name: 'X', kind: 'mod', supportsGsi: false, theme: 'default', keyDefaults: {}, extraKeyCheck() {} }), /effects\.isOwn.*compat/);
console.log('RISK-OK');
