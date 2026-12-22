// Zuschauer-Seite (viewer-page.js), ohne Server.
import assert from 'node:assert/strict';
const { VIEWER_PAGE_DEFAULT, buildViewerPage, normalizeViewerPage, panelText, viewerData } = await import('../src/viewer-page.js');

// Einstellungen: nur https, keine Zugangsdaten, nichts auf dem eigenen PC
assert.deepEqual(normalizeViewerPage(undefined), { ...VIEWER_PAGE_DEFAULT });
assert.equal(normalizeViewerPage({ url: ' https://x.github.io/effekte.html ' }).url, 'https://x.github.io/effekte.html');
assert.throws(() => normalizeViewerPage({ url: 'http://x.de' }), /https/);
assert.throws(() => normalizeViewerPage({ url: 'https://a:b@x.de' }), /Zugangsdaten/);
assert.throws(() => normalizeViewerPage({ url: 'https://127.0.0.1:7788/' }), /PC/);
assert.throws(() => normalizeViewerPage({ url: 'javascript:alert(1)' }), /https/);
assert.deepEqual(normalizeViewerPage({ moments: false, names: 'ja' }), { url: '', moments: false, names: false });

const actions = [
  { id: 'heal', title: 'Verband', cost: 300, enabled: true, direction: 'help', category: 'small', prompt: 'Heilt eine Wunde.' },
  { id: 'horde', title: 'Horde <b>', cost: 1000, enabled: true, direction: 'harm', category: 'big', cooldownSec: 600 },
  { id: 'off', title: 'Aus', cost: 500, enabled: false, direction: 'harm' },
  { id: 'hc', title: 'Hardcore', cost: 9000, enabled: true, direction: 'harm', hardcore: true },
];
const bits = [{ id: 'b1', title: 'Airdrop', cost: 500, enabled: true }];
const d = viewerData({ actions, bitsActions: bits, categories: { small: { cooldownSec: 120 } }, menu: { enabled: true, bitsPerMinute: 100, items: [{ id: 'mouse', keyword: 'maus', enabled: true }, { id: 'wasd', keyword: 'wasd', enabled: false }] }, menuTitles: { mouse: 'Maus invertiert' },
  moments: [{ title: 'Horde', user: null }], describe: (a) => `auto ${a.id}` });
assert.deepEqual(d.help, [{ title: 'Verband', cost: 300, desc: 'Heilt eine Wunde.', cooldownMin: 2 }], 'Abklingzeit der Gruppe');
assert.deepEqual(d.harm, [{ title: 'Horde <b>', cost: 1000, desc: 'auto horde', cooldownMin: 10 }], 'aus und Hardcore fehlen, Beschreibung als Ersatz');
assert.deepEqual(d.menu.items.map((i) => [i.title, i.input]), [['Maus invertiert', 'Cheer100 maus']]);
assert.equal(d.bits.length, 0, 'Bits-Menü an: die Leiter gilt nicht und steht nicht auf der Seite');
// ohne Richtungen (CS2): eine gemeinsame Liste
const cs = viewerData({ actions: [{ id: 'a', title: 'A', cost: 200, enabled: true }, { id: 'b', title: 'B', cost: 50, enabled: true }] });
assert.deepEqual(cs.all.map((a) => a.title), ['B', 'A']); assert.equal(cs.help.length, 0);
assert.ok(buildViewerPage(cs, {}).includes('<h2>Effekte <span>2</span>') && !buildViewerPage(cs, {}).includes('Hilfe'));
assert.ok(panelText(cs, {}).includes('**Effekte**: 2 Effekte ab 50 Punkten'));
assert.equal(viewerData({ menu: { enabled: false, items: [{ id: 'x', keyword: 'x', enabled: true }] } }).menu, null);

const html = buildViewerPage(d, { channel: 'kai"<x>', game: 'Project Zomboid', accent: 'red;}</style><script>', generatedAt: Date.UTC(2026, 11, 7, 18) });
assert.ok(html.startsWith('<!DOCTYPE html>'));
assert.ok(html.includes('Horde &lt;b&gt;') && !html.includes('Horde <b>'), 'Titel maskiert');
assert.ok(html.includes('kai&quot;&lt;x&gt;') && !html.includes('kai"<x>'), 'Kanalname maskiert');
assert.ok(html.includes('--a:#8b5cf6') && !html.includes('red;}'), 'unsichere Farbe ersetzt');
assert.equal((html.match(/<script>/g) || []).length, 1, 'nur das eigene Such-Skript');
assert.ok(html.includes('Cheer100 maus') && html.includes('Momente aus dem letzten Stream') && !html.includes('von null'));
assert.ok(!html.includes('Chatbefehle'), 'Chatbefehle nur mit eingeschalteten Chat-Antworten');
assert.ok(buildViewerPage(d, { chatCommands: true }).includes('!effekte'));
assert.ok(buildViewerPage(viewerData({}), {}).includes('Gerade sind keine Effekte aktiv.'));
assert.ok(buildViewerPage(d, { locale: 'en' }).includes('Play along'));

const p = panelText(d, { url: 'https://x.github.io/e.html' });
assert.ok(p.length <= 1000 && p.includes('**Hilfe**: 1 Effekt ab 300 Punkten') && p.includes('https://x.github.io/e.html') && p.includes('!effekte'), p);
assert.ok(!panelText(d, {}).includes('Alle Effekte'), 'ohne Link kein Link-Satz');
console.log('VIEWER-PAGE-OK');
