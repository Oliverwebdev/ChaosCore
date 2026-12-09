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

// Bibliothek: Wirkungsart, Preisstufe, Landkarte, Aufstellung mit Rotation, Vorschau, Tauschvorschlag
const L = await import('../src/library.js');
const fx = (cmd) => ({ game: { cmd, args: {} } });
assert.equal(L.effectKind({ effect: fx('zombies') }), 'zombies');
assert.equal(L.effectKind({ effect: { combo: [{ game: { cmd: 'weather' } }, { game: { cmd: 'heal' } }] } }), 'heal', 'Heilung hat Vorrang');
assert.equal(L.effectKind({ effect: { shield: {} } }), 'heal');
assert.equal(L.priceTier(300), 's'); assert.equal(L.priceTier(301), 'm'); assert.equal(L.priceTier(5000), 'xl'); assert.equal(L.priceTier(500, 'bits'), 'm');
const lib = Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, title: `E${i}`, cost: 100 + i * 60, enabled: i < 30, direction: i % 2 ? 'harm' : 'help', effect: fx(['zombies', 'give', 'stat', 'weather'][i % 4]) }));
const mp = L.libraryMap(lib, [{ id: 'b', title: 'B', cost: 600, enabled: true, effect: fx('zombies') }, { id: 'hc', title: 'HC', cost: 1, hardcore: true, effect: fx('hardcore') }]);
assert.equal(mp.sum.total, 61, 'Hardcore nicht in der Bibliothek'); assert.equal(mp.sum.pointsOn, 30); assert.equal(mp.sum.bitsOn, 1);
assert.equal(mp.cells.reduce((s, c) => s + c.total, 0), 61);
assert.throws(() => L.normalizeLineup({ name: '' }), /Name/);
assert.throws(() => L.normalizeLineup({ name: 'x', points: lib.map((a) => a.id) }), /Twitch erlaubt 50/);
const lu1 = L.normalizeLineup({ name: 'Abend\u0007', points: lib.slice(0, 40).map((a) => a.id), pool: lib.slice(35, 60).map((a) => a.id), rotate: 10, bits: ['b', 'nope', '../x'] });
assert.equal(lu1.name, 'Abend'); assert.equal(lu1.pool.length, 20, 'Vorrat ohne feste'); assert.equal(lu1.rotate, 10); assert.deepEqual(lu1.bits, ['b', 'nope']);
const rp1 = L.pickRotation(lu1, () => 0.3);
assert.equal(rp1.length, 10); assert.ok(rp1.every((id) => lu1.pool.includes(id)));
const rp2 = L.pickRotation({ ...lu1, lastPicked: rp1 }, () => 0.3);
assert.ok(rp2.every((id) => !rp1.includes(id)), 'Rotation wechselt wirklich');
const ld = L.lineupDiff(lu1, lib, [{ id: 'b', enabled: false, effect: fx('zombies') }], rp1);
assert.equal(ld.points.on.length, 10 + rp1.length); assert.equal(ld.points.off.length, 0); assert.deepEqual(ld.bits.on, ['b']); assert.deepEqual(ld.bits.missing, ['nope']);
const sw = L.swapSuggestions(lib, { e0: 9, e1: 0 });
assert.ok(sw.length >= 1 && sw.length <= 5 && sw[0].out.id !== 'e0' && sw.every((x) => !lib.find((a) => a.id === x.in.id).enabled));
// Wirkungsart von Hand und automatisch
assert.equal(L.effectKind({ group: 'show', effect: fx('zombies') }), 'show', 'Handeinordnung gewinnt');
assert.equal(L.effectKind({ group: 'quatsch', effect: fx('zombies') }), 'zombies', 'unbekannte Handeinordnung wird ignoriert');
assert.equal(L.autoKind({ group: 'show', effect: fx('zombies') }), 'zombies');
// Mischung halten: reihum je Wirkungsart, ohne kindOf wie bisher
const kindOf = (id) => L.effectKind(lib.find((a) => a.id === id));
const mixLu = L.normalizeLineup({ name: 'Mix', points: [], pool: lib.slice(0, 20).map((a) => a.id), rotate: 4 });
assert.equal(mixLu.mix, true, 'ab Werk an');
const mixed = L.pickRotation(mixLu, () => 0.3, kindOf);
assert.equal(new Set(mixed.map(kindOf)).size, 4, 'vier Wechselplätze = vier Wirkungsarten');
assert.equal(L.normalizeLineup({ name: 'x', mix: false }).mix, false);
assert.equal(L.pickRotation({ ...mixLu, mix: false }, () => 0.3, kindOf).length, 4);
// Platzplan: 50 Felder, belegt/frei/zu viel, Katalog je Wirkungsart
const pl0 = L.slotPlan({ actions: lib });
assert.equal(pl0.tiles.length, 50); assert.equal(pl0.used, 30); assert.equal(pl0.free, 20); assert.equal(pl0.known, false);
assert.ok(pl0.tiles.slice(0, 30).every((t) => t.state === 'on' && t.wk), 'eingeschaltete zuerst, mit Wirkungsart');
assert.equal(pl0.catalog.zombies.all, 15); assert.equal(pl0.catalog.zombies.off, 7);
const many = lib.map((a, i) => ({ ...a, enabled: i < 48 }));
const pl1 = L.slotPlan({ actions: many, rewards: [{ id: 'r1', title: 'E0', cost: 1, on: true, owner: 'game' }, { id: 'x1', title: 'Fremd', cost: 5, on: true, owner: 'outside' }, { id: 'x2', title: 'Alt', cost: 5, on: false, owner: 'other' }, { id: 'x3', title: 'Rest', cost: 5, on: false, owner: 'foreign' }], rewardMap: { r1: 'e0' } });
assert.equal(pl1.known, true); assert.equal(pl1.used, 51); assert.equal(pl1.over, 1);
assert.equal(pl1.tiles.length, 51, 'zu viele bleiben sichtbar'); assert.equal(pl1.tiles.filter((t) => t.over).length, 1);
assert.equal(pl1.tiles[0].id, 'e0'); assert.equal(pl1.tiles[0].state, 'on');
assert.equal(pl1.tiles.filter((t) => t.state === 'wait').length, 47, 'eingeschaltet, aber noch nicht auf Twitch');
console.log('LIBRARY-OK');
console.log('LIVE-OK');
