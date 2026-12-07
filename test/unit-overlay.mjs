// Overlay-Konzept 2: Effekt-Banner (Beschreibung, alte Designs umstellen, "Passt gerade" als Code für Zuschauer-Sätze).
import assert from 'node:assert/strict';
const W = await import('../src/overlay-windows.js');
const S = await import('../src/showcase.js');

// Alte Banner-Einstellungen (bis 2.4) werden beim Laden umgestellt, ohne die übrigen Werte zu verlieren
const ov = { banner: { design: 'neon', anim: 'glitch', highlight: true, hold: 12, sort: 'title', show: 'periodic', everyMin: 7 } };
W.loadWindowOpts(ov);
assert.deepEqual([ov.banner.design, ov.banner.anim, ov.banner.hold, ov.banner.sort, ov.banner.show, ov.banner.everyMin, ov.banner.moment, 'highlight' in ov.banner], ['card', 'fade', 12, 'title', 'periodic', 7, true, false]);
const tick = { banner: { design: 'ticker', anim: 'slide' } }; W.loadWindowOpts(tick);
assert.deepEqual([tick.banner.design, tick.banner.anim], ['strip', 'slide']);
assert.throws(() => W.normalizeBanner({ design: 'arcade' }), /Design/);
assert.throws(() => W.normalizeBanner({ preset: 'neon' }), /Unbekannte Banner-Einstellung/);
assert.equal(W.normalizeBanner({ momentChaos: true }).momentChaos, true);

// Beschreibung: erster Satz des Prompts, gekürzt; ohne Prompt die automatische Beschreibung
assert.equal(S.firstSentence('Zwei Verbände mit deinem Namen. Danach mehr.'), 'Zwei Verbände mit deinem Namen.');
assert.equal(S.firstSentence('Kurz. Aber dann geht es noch weiter'), 'Kurz. Aber dann geht es noch weiter', 'zu kurzer erster Satz: ganzer Text');
const long = S.firstSentence('Ein sehr langer Text '.repeat(10));
assert.ok(long.length <= 90 && long.endsWith('…'), long);
assert.equal(S.bannerDesc({ prompt: 'Der Durst sinkt deutlich.', prompt_en: 'Thirst drops a lot.' }, 'en'), 'Thirst drops a lot.');
const auto = S.bannerDesc({ title: 'x', effect: { game: { cmd: 'zombies', args: { n: 3, where: 'behind' } } } }, 'de');
assert.match(auto, /3 Zombies/);

// "Passt gerade": Code + Wort, damit das Overlay einen Satz für Zuschauer bauen kann
const link = { connected: true, alive: true, hp: 90, zombiesNear: 0 };
const bandage = { effect: { game: { cmd: 'give', args: { items: ['Base.Bandage'] } } } };
assert.deepEqual(S.fitsNow(bandage, { body: [{ p: 'ForeArm_R', bleed: true }] }, link, 'de'), { k: 'bleeding', w: 'Blutung' });
assert.equal(S.fitsNow(bandage, { body: [{ p: 'ForeArm_R', bleed: true, band: true }] }, link, 'de'), null, 'verbunden: passt nicht');
assert.deepEqual(S.fitsNow({ effect: { game: { cmd: 'heal' } } }, {}, { ...link, hp: 40 }, 'en'), { k: 'lowhp', w: 'Low health' });
assert.deepEqual(S.fitsNow({ effect: { game: { cmd: 'stat', args: { stat: 'PANIC', delta: -50 } } } }, { moodles: { panic: 3 } }, link, 'de'), { k: 'stat:panic', w: 'Panik' });
assert.equal(S.fitsNow(bandage, {}, { ...link, connected: false }, 'de'), null, 'ohne Spiel nie');
console.log('OVERLAY-OK');
