// Rundlauf: jede veröffentlichte Bits-Anweisung (Zuschauer-Seite, Overlay, Chat, Dashboard, Bits-Menü) muss beim
// Einlösen genau die versprochene ID ergeben. Verglichen werden IDs, nicht Titel. Läuft in eigenem Datenordner.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
process.env.UCC_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-bits-'));
const { loadConfig, loadActions, loadBitsActions } = await import('../src/config.js');
const { resolveBits, bitsInput, bitsOffers, bitsCodes } = await import('../src/bits-select.js');
const { normalizeBitsMenu, planCheer, menuChatText } = await import('../src/bits-menu.js');
const { Engine } = await import('../src/engine.js');
const { buildViewerPage, panelText, viewerData } = await import('../src/viewer-page.js');
const { effectText, effectsText } = await import('../src/chat-commands.js');
const plain = (s) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'); // HTML-Maskierung zurück

const CHEER = /Cheer(\d+)((?: #[\w-]+)|(?: [a-z0-9äöüß]+))/g;
const overlaySrc = fs.readFileSync(new URL('../web/overlay.html', import.meta.url), 'utf8');
// Die echten Zeichenfunktionen des Overlays, ohne Browser
const grab = (name) => { const i = overlaySrc.indexOf(`function ${name}(`); assert.ok(i > 0, name); const end = overlaySrc.indexOf('\n  }', i); return overlaySrc.slice(i, end + 4); };
const ov = vm.createContext({ tr: (k, d) => d });
vm.runInContext(`${/const bnEsc = .*\n/.exec(overlaySrc)[0]}const bnCoolLeft = () => 0; const bnDirHtml = () => '';\n${grab('bnPriceHtml')}\n${grab('bnStripItem')}\nthis.price = bnPriceHtml; this.strip = bnStripItem;`, ov);

function engineFor(locale, profile, list, { held = null, menu = null } = {}) {
  const cfg = loadConfig();
  cfg.server.locale = locale; cfg.game.profile = profile;
  if (menu) cfg.bitsMenu = menu;
  cfg.overlay.optIn = ['banner']; cfg.overlay.bannerMode = 'bits';
  const pts = loadActions(profile);
  const e = Object.create(Engine.prototype);
  Object.assign(e, { cfg, actions: pts, bitsActions: { list, byId: new Map(list.map((a) => [a.id, a])), categories: {} }, held, cool: new Map(), gameLink: null });
  return e;
}

function roundTrip(e, what) {
  const offers = e.viewerBits();
  assert.ok(offers.length, what);
  const hit = (input, id, where) => {
    const m = /Cheer(\d+)/.exec(input);
    const r = e.resolveCheer(Number(m[1]), input);
    assert.equal(r.action?.id, id, `${what} · ${where}: "${input}"`);
  };
  for (const o of offers) hit(o.input, o.id, 'Angebot');
  const byInput = new Map(offers.map((o) => [o.input, o.id]));
  assert.equal(byInput.size, offers.length, `${what}: jede Eingabe gibt es nur einmal`);
  // Zuschauer-Seite: der wirklich gerenderte Text
  const html = buildViewerPage(viewerData({ actions: e.actions.list, bits: offers, held: e.held }), { locale: e.cfg.server.locale });
  const cards = [...html.matchAll(/<b>([^<]*)<\/b><span class="price">[^<]*Bits<\/span><\/div><p class="say"><code>([^<]+)<\/code>/g)];
  assert.equal(cards.length, offers.filter((o) => !o.hardcore).length, `${what}: jede Bits-Karte nennt ihre Eingabe`);
  for (const [, title, input] of cards) {
    const id = byInput.get(plain(input));
    hit(plain(input), id, 'Zuschauer-Seite');
    assert.equal(e.bitsActions.byId.get(id).title, plain(title), 'Karte und Effekt gehören zusammen');
  }
  for (const [input] of panelText(viewerData({ bits: offers }), {}).matchAll(CHEER)) hit(input, byInput.get(input), 'Panel');
  // Overlay-Banner: Karte und Leiste
  for (const row of e.bannerMenu()) {
    const id = byInput.get(row.input);
    for (const out of [ov.price(row), ov.strip(row)]) {
      const shown = /Cheer[^<]+/.exec(out)[0];
      hit(shown, id, 'Overlay');
      assert.equal(row.title, e.bitsActions.byId.get(id).title);
    }
  }
  // Chat: !effekt <Name> und alle Seiten von !effekte bits
  const g = e.viewerGroups();
  for (const a of g.bits) hit(/Cheer\d+ #[\w-]+/.exec(effectText(a, { loc: e.cfg.server.locale, bits: true }))[0], a.id, '!effekt');
  const seen = new Set();
  for (let p = 1; p < 60; p++) {
    const text = effectsText(g, ['bits', String(p)], e.cfg.server.locale);
    for (const [input] of text.matchAll(CHEER)) { hit(input, byInput.get(input), '!effekte'); seen.add(input); }
    if (!/weiter|more/.test(text)) break;
  }
  assert.equal(seen.size, g.bits.length, `${what}: !effekte bits nennt alle`);
}

let checked = 0;
for (const locale of ['de', 'en']) for (const profile of ['pz', 'cs2']) {
  fs.writeFileSync(path.join(process.env.UCC_DATA_DIR, 'config.json'), JSON.stringify({ game: { profile }, server: { locale } }));
  loadConfig();
  const list = loadBitsActions().list;
  const on = list.filter((a) => a.enabled);
  if (!on.length) continue;
  const name = `${locale}/${profile}`;
  roundTrip(engineFor(locale, profile, list), name);
  // Der bisherige Weg "Cheer + Titel" gilt weiter, auch für kurze Titel wie "Saw"
  for (const a of on.filter((x) => !x.hardcore)) assert.equal(resolveBits(list, a.cost, `Cheer${a.cost} ${a.title}`).action?.title, a.title, `${name}: Titel ${a.title}`);
  // Richtungswechsel ändert ausdrückliche Eingaben nie
  for (const mode of ['all', 'points-help', 'points-harm', 'custom']) for (const a of on) assert.equal(resolveBits(list, a.cost, bitsInput(a, list), { mode }).action?.id, a.id);
  // Umbenannt, neuer Preis, alle gleich teuer, eigener Effekt mit gleichem Namen: Code bleibt, Rundlauf hält
  const codes = bitsCodes(list);
  const changed = list.map((a, i) => ({ ...a, title: i % 2 ? `Mein Effekt ${i}` : a.title, cost: 250 }));
  changed.push({ ...on[0], id: 'custom_1a2b3c4d5e', custom: true, title: on[0].title, cost: 250 });
  for (const a of list) assert.equal(bitsCodes(changed).get(a.id), codes.get(a.id), 'Kurzcode hängt nur an der ID');
  roundTrip(engineFor(locale, profile, changed), `${name} geändert`);
  // Aus und pausiert: verschwindet aus jeder Anzeige; ausdrücklich genannt läuft nichts anderes
  const off = list.map((a) => (a.id === on[0].id ? { ...a, enabled: false } : a));
  const held = new Set([`bits:${on[1].id}`]);
  const e = engineFor(locale, profile, off, { held });
  roundTrip(e, `${name} aus/pausiert`);
  assert.ok(!e.viewerBits().some((o) => o.id === on[0].id || o.id === on[1].id));
  for (const [a, why] of [[on[0], 'off'], [on[1], 'held']]) {
    for (const msg of [bitsInput(a, list), `Cheer9000 ${a.title}`]) {
      const r = e.resolveCheer(9000, msg);
      assert.deepEqual([r.action, r.blocked, r.wanted?.id], [null, why, a.id], msg);
    }
  }
  assert.deepEqual([e.resolveCheer(9000, 'Cheer9000 #gibtsnicht').action, e.resolveCheer(9000, 'Cheer9000 #gibtsnicht').blocked], [null, 'unknown_code']);
  const dear = [...on].sort((a, b) => b.cost - a.cost)[0];
  assert.equal(e.resolveCheer(dear.cost - 1, `Cheer${dear.cost - 1} #${codes.get(dear.id)}`).blocked, 'cost');
  // Laufende Rettung (kritische Lage): das Banner zeigt nur Hilfe, und jede gezeigte Eingabe gilt weiter
  if (profile === 'pz') {
    const crit = engineFor(locale, profile, list);
    crit.situationState = () => ({ level: 'critical' });
    crit.rescue = { view: () => ({ need: 1, got: 0, until: Date.now() + 60000, helpers: [] }) };
    const rows = crit.bannerMenu();
    assert.ok(rows.length && rows.every((r) => r.dir === 'help'));
    for (const r of rows) assert.equal(crit.resolveCheer(r.cost, ov.price(r).match(/Cheer[^<]+/)[0]).action.title, r.title);
    const harm = on.find((a) => a.direction === 'harm');
    assert.equal(crit.resolveCheer(harm.cost, bitsInput(harm, list)).action.id, harm.id, 'das Banner filtert nur die Anzeige');
  }
  // Vorschau = Ausführung, ohne Datenbank (e.db fehlt: jeder Schreibzugriff würde werfen)
  for (const a of on.slice(5, 60)) { const p = e.previewCheer(a.cost, bitsInput(a, list)); assert.deepEqual([p.id, p.blocked, p.mode], [a.id, null, 'ladder']); }
  assert.match(e.previewCheer(9000, bitsInput(on[0], list)).reason, locale === 'en' ? /switched off/ : /ausgeschaltet/);
  checked += on.length;
}
assert.ok(checked > 300);

// Kurzer Titel nur als ganze Nachricht: "saw" mitten im Satz löst nicht die Säge aus
const saw = [{ id: 'bits_saw', title: 'Saw', cost: 100, enabled: true, direction: 'help' }, { id: 'bits_x', title: 'Hunger', cost: 100, enabled: true, direction: 'harm' }];
assert.equal(resolveBits(saw, 100, 'Cheer100 Saw').action.id, 'bits_saw');
assert.equal(resolveBits(saw, 100, 'Cheer100 i saw you').action.id, 'bits_x');

// Bits-Menü (CS2): Stichwort, eigener Preis, Runden, eigener Effekt, Stichwort mit Ziffer
fs.writeFileSync(path.join(process.env.UCC_DATA_DIR, 'config.json'), JSON.stringify({ game: { profile: 'cs2' }, server: { locale: 'de' } }));
loadConfig();
const list = loadBitsActions().list;
const custom = loadActions('cs2').list.find((a) => a.effect?.steps?.length);
const menu = normalizeBitsMenu({ enabled: true, bitsPerMinute: 130, noKeyword: 'walk', pot: { enabled: false }, custom: [{ actionId: custom.id, keyword: 'maus2', price: 777 }],
  items: [{ id: 'walk', keyword: 'shift', enabled: true }, { id: 'mouse', keyword: 'maus', enabled: true, price: 450, unit: 'round' }, { id: 'wasd', keyword: 'wasd', enabled: false }] });
const me = engineFor('de', 'cs2', list, { menu });
const offers = me.viewerBits();
assert.ok(offers.length >= 3 && offers.every((o) => o.menu), 'Menü an: keine Leiter-Stufen beworben');
const plans = (text) => { const m = /Cheer(\d+)/.exec(text); return planCheer(menu, Number(m[1]), text, Math.random, me.allActionsById()); };
for (const o of offers) assert.equal(plans(o.input).blocks[0]?.key, o.id, o.input);
const page = buildViewerPage(viewerData({ actions: me.actions.list, bits: offers }), {});
const shown = [...page.matchAll(/<li><code>(Cheer[^<]+)<\/code>/g)].map((m) => m[1]);
assert.deepEqual(shown, offers.map((o) => o.input), 'Zuschauer-Seite zeigt die Menü-Preise');
assert.ok(!page.includes('id="bits"'), 'keine Leiter neben dem Menü');
assert.deepEqual(me.bannerMenu().map((r) => /Cheer[^<]+/.exec(ov.price(r))[0]).sort(), [...shown].sort());
const example = /"(Cheer[^"]+)"/.exec(menuChatText(menu, 'de', me.allActionsById()))[1];
assert.equal(plans(example).blocks[0].key, offers[0].id, '!bits-Beispiel');
assert.deepEqual([plans('Cheer500 wasd').blocks.length, plans('Cheer500 wasd').blocked], [0, 'off'], 'ausgeschaltetes Stichwort: nicht der Standard-Punkt');
assert.equal(plans('Cheer100 maus').blocked, 'cost');
assert.equal(me.previewCheer(777, 'Cheer777 maus2').id, `act:${custom.id}`);
// Zomboid ignoriert das CS2-Menü vollständig: Anzeige und Ausführung bleiben die Leiter
assert.equal(engineFor('de', 'pz', list, { menu }).bitsMenuOn(), false);
assert.ok(bitsOffers({ list, menu: null }).every((o) => o.input.includes('#')));
fs.rmSync(process.env.UCC_DATA_DIR, { recursive: true, force: true });
console.log('BITS-SELECT-OK');
