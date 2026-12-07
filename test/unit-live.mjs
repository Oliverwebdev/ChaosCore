// Neue Bausteine des Overlay-Umbaus: Chatbefehle, Moderatorrechte, Bereichs-Schalter, HUD-Einstellungen, Simulator.
import assert from 'node:assert/strict';
const C = await import('../src/chat-commands.js');
const { normalizeFeatures, FEATURES } = await import('../src/features.js');
const { normalizeHud, applyHud } = await import('../src/hud-config.js');
const { PzSim } = await import('../src/games/pz-sim.js');

// Befehle erkennen: deutsch, englisch, eigener Name, abgeschaltet
const cc = C.normalizeCommands({ names: { how: '!hilfe', effect: '!cc' }, enabled: { file: false } });
assert.equal(C.matchCommand(cc, '!hilfe'), 'how');
assert.equal(C.matchCommand(cc, '!wie'), null, 'eigener Name ersetzt den Standard');
assert.equal(C.matchCommand(cc, '!effect'), 'effect', '!cc als Name verboten');
assert.equal(C.matchCommand(cc, '!akte'), null, 'abgeschaltet');
assert.equal(C.matchCommand(C.normalizeCommands({}), '!effects'), 'effects');
assert.equal(C.normalizeCommands({ cooldownSec: 1 }).cooldownSec, 5);

// Effektliste: Gruppen, Seiten, nie über 500 Zeichen
const pts = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, title: `Effekt Nummer ${i}`, cost: 100 + i * 50, direction: i % 2 ? 'harm' : 'help', enabled: true }));
const bits = [{ id: 'b1', title: 'Horde', cost: 500, enabled: true }, { id: 'b2', title: 'Aus', cost: 100, enabled: false }];
const g = C.effectGroups([...pts, { id: 'h', title: 'Hardcore', cost: 1, hardcore: true }], bits);
assert.equal(g.help.length + g.harm.length, 40); assert.equal(g.bits.length, 1);
const over = C.effectsText(g, [], 'de');
assert.match(over, /Hilfe ab 100 \(20\)/); assert.match(over, /Bits ab 500 Bits \(1\)/);
const p1 = C.effectsText(g, ['chaos'], 'de');
assert.ok(p1.length <= 500 && /^Chaos \(1\/\d\)/.test(p1) && /weiter: !effekte chaos 2/.test(p1), p1);
const last = C.effectsText(g, ['chaos', '99'], 'de');
assert.ok(!/weiter/.test(last) && last.length <= 500);
assert.match(C.effectsText(g, ['help'], 'en'), /^Help \(1\//);
// Einzelner Effekt: Teilname, Umlaute egal, Abklingzeit
const found = C.findEffect([{ title: 'Schluck Wasser', cost: 150 }, { title: 'Kleine Horde', cost: 1500, prompt: '8 Zombies hinter dir.' }], 'horde');
assert.equal(found.title, 'Kleine Horde');
assert.equal(C.effectText(found, { loc: 'de', coolLeftMs: 133000 }), 'Kleine Horde, 1.500 Punkte: 8 Zombies hinter dir. Gerade in Abklingzeit, noch 2:13.');
assert.match(C.howText('en'), /channel points/);

// Moderatoren: Not-Aus gibt es nicht, erweiterte Befehle nur auf Stufe "extended"
assert.equal(C.parseModCommand('!cc pause').action, 'pause');
assert.equal(C.parseModCommand('!cc notaus').action, null);
assert.equal(C.parseModCommand('hallo'), null);
assert.deepEqual(C.parseModCommand('!cc erstatten @Lena').args, ['@Lena']);
assert.ok(C.modAllowed('standard', 'pause') && !C.modAllowed('standard', 'refund') && C.modAllowed('extended', 'refund') && !C.modAllowed('off', 'pause'));

// Bereichs-Schalter: Standard für fehlende, unbekannte weg
const f = normalizeFeatures({ hud: false, quatsch: true });
assert.equal(f.hud, false); assert.equal(f.quatsch, undefined); assert.equal(Object.keys(f).length, Object.keys(FEATURES).length);

// HUD: Ebenen je Feld, Grenzen, ungültige Werte abgelehnt
const h = normalizeHud({ fields: { hp: 'off', nope: 'always', wounds: 'xx' }, needLevel: 9, look: 'neon' });
assert.equal(h.fields.hp, 'off'); assert.equal(h.fields.wounds, 'need'); assert.equal(h.fields.nope, undefined); assert.equal(h.needLevel, 4); assert.equal(h.look, 'auto');
assert.throws(() => applyHud(h, { fields: { hp: 'sometimes' } }), /always/);
assert.throws(() => applyHud(h, { look: 'neon' }), /Look/);
assert.equal(applyHud(h, { fields: { clock: 'always' } }).fields.hp, 'off', 'Teiländerung behält den Rest');

// Simulator: Geschichte erzeugt Ereignisse, Effekte wirken, Statistik bleibt markiert
const sim = new PzSim({ stepMs: 1000 });
const evs = []; const beats = [];
sim.on('hudEvent', (e) => evs.push(e)); sim.on('beat', (b) => beats.push(b));
sim.setOpts({ hud: true });
for (let i = 0; i < 70; i++) sim.step();
const kinds = new Set(evs.map((e) => e.k));
assert.ok(kinds.has('wound') && kinds.has('moodle') && kinds.has('infected') && kinds.has('lowhp'), [...kinds].join());
assert.ok(beats.every((b) => b.sim === true), 'jeder Herzschlag als Simulator markiert');
assert.ok(sim.hud && sim.hud.char.name && sim.hud.sim);
const z0 = sim.status().zombiesNear;
assert.equal((await sim.run('zombies', { count: 4 })).ok, true);
assert.equal(sim.status().zombiesNear, z0 + 4);
assert.equal((await sim.run('nope', {})).err, 'unknown_block');
sim.setOpts({ hud: false }); sim.step();
assert.equal(sim.hud, null); assert.equal(beats.at(-1).hud, undefined);
sim.close();
console.log('LIVE-OK');
