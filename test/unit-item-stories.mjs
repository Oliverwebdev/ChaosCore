// Gegenstände mit Geschichte: Meldungen der Mod prüfen, Texte, Ereignis-Schicht, PzLink gibt jede Meldung genau einmal weiter.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
const { normalizeStory, itemStoryText, normalizeItemStories, normalizeMilestones, ITEM_STORIES_DEFAULTS } = await import('../src/item-stories.js');
const { WorldEvents } = await import('../src/world-events.js');
const { PzLink } = await import('../src/games/adapters/pz.js');

assert.deepEqual(ITEM_STORIES_DEFAULTS, { enabled: true, chat: true, milestones: [10, 25, 50, 100, 250, 500, 1000] });
assert.deepEqual(normalizeItemStories({ chat: false }).chat, false);
assert.deepEqual(normalizeItemStories({ enabled: false }, { enabled: true, chat: false }), { enabled: false, chat: false, milestones: [10, 25, 50, 100, 250, 500, 1000] });
// Meilensteine einstellbar: Text oder Liste, sortiert, ohne Doppelte; beim Speichern streng
assert.deepEqual(normalizeMilestones('50, 5 ;5 20'), [5, 20, 50]);
assert.deepEqual(normalizeItemStories({ milestones: [3, 1] }, undefined, true).milestones, [1, 3]);
assert.throws(() => normalizeItemStories({ milestones: 'zehn' }, undefined, true), /ganze Zahlen/);
assert.throws(() => normalizeItemStories({ milestones: '' }, undefined, true), /Mindestens/);
assert.throws(() => normalizeMilestones(Array.from({ length: 13 }, (_, i) => i + 1), true), /Höchstens 12/);
assert.deepEqual(normalizeMilestones('kaputt'), [10, 25, 50, 100, 250, 500, 1000], 'beim Laden still auf Standard');
assert.equal(normalizeStory(null), null);
assert.equal(normalizeStory({ k: 'boom', giver: 'Lena' }), null, 'unbekannte Art');
assert.equal(normalizeStory({ k: 'kills', giver: '' }), null, 'ohne Spender keine Geschichte');
const s = normalizeStory({ id: 3, k: 'fall', giver: 'Lena\u0007', name: 'Lenas Axt', kills: '41.7' });
assert.deepEqual(s, { id: 3, k: 'fall', giver: 'Lena', name: 'Lenas Axt', kills: 41 });
assert.equal(itemStoryText(s), '🪦 Lenas Axt fiel nach 41 Zombies. Danke, Lena.');
assert.match(itemStoryText(s, 'en'), /broke after 41 zombies/);
assert.match(itemStoryText({ k: 'kills', giver: 'Max', name: '', kills: 10 }), /^⚔ Das Geschenk von Max: 10 Zombies erledigt/);
assert.match(itemStoryText({ k: 'fall', giver: 'Max', name: 'Brett', kills: 0 }), /vor dem ersten Zombie/);
for (const x of [s, { k: 'kills', giver: 'Max', name: 'X'.repeat(60), kills: 1000 }]) assert.ok(itemStoryText(x).length <= 200);

// Ereignis-Schicht: je Gegenstand der neueste Stand
const db = new DatabaseSync(':memory:');
const w = new WorldEvents(db);
w.record('item', { user: 'Lena', k: 'kills', name: 'Lenas Axt', kills: 10 });
w.record('item', { user: 'Max', k: 'kills', name: 'Maxs Brett', kills: 25 });
w.record('item', { user: 'Lena', k: 'fall', name: 'Lenas Axt', kills: 41 });
const items = w.items();
assert.equal(items.length, 2);
assert.deepEqual(items.map((i) => [i.giver, i.kills, i.fallen]), [['Lena', 41, true], ['Max', 25, false]]);

// PzLink: nach dem ersten Herzschlag nichts nachholen, danach jede neue Meldung genau einmal, neuer Mod-Start = neu zählen
const link = Object.assign(new EventEmitter(), { storyN: null });
const got = [];
link.on('story', (e) => got.push(e.id));
const take = (boot, n, ids) => PzLink.prototype.takeStories.call(link, { boot, stories: { n, list: ids.map((id) => ({ id, k: 'kills', giver: 'L' })) } });
take('a', 2, [1, 2]);
assert.deepEqual(got, [], 'alte Meldungen nach Start nicht nachholen');
take('a', 3, [1, 2, 3]); take('a', 3, [1, 2, 3]);
assert.deepEqual(got, [3]);
take('b', 1, [1]); take('b', 2, [1, 2]);
assert.deepEqual(got, [3, 2]);
PzLink.prototype.takeStories.call(link, { boot: 'b' }); // ältere Mod ohne stories
console.log('ITEMSTORIES-OK');
