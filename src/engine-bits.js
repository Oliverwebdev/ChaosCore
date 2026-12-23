// Teil der Engine (src/engine.js): Bits: Cheers, Bits-Menü, Topf, Herausforderung und Guthaben (pausierte, bezahlte Effekte).
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
import { TIME_SCALE, clean, sleep } from './util.js';
import { compile } from './steps.js';
import * as logger from './log.js';
import { BITS_MENU_TEMPLATES, menuAction, planCheer, rouletteText, templateTitle, unitPrice } from './bits-menu.js';
import { CHAT_TEXT, accessDeniedReason, amountText, chatLocale, coolKey, isGolden, isOverlayOnly, real, withOverrides } from './engine-shared.js';
import { bitsBlockText, bitsInput, bitsOffers, resolveBits } from './bits-select.js';
import { getProfile } from './games/index.js';

export class EngineBits {
  // ---------- Bits-Cheers ----------
  // Bits haben keinen eigenen Twitch-"Reward": jeder beliebige Cheer-Betrag ist möglich.
  // Wir lösen die höchste Bits-Stufe aus, die der Betrag erreicht (z. B. 750 Bits bei Stufen
  // 100/300/500/1000 -> Stufe 500). Bits sind nicht erstattbar (keine Twitch-API dafür), darum
  // gibt es anders als bei Kanalpunkten keinen setStatus/CANCELED-Aufruf.
  async onCheer(ev) {
    const bits = Number(ev.bits) || 0;
    if (bits <= 0) return;
    // Twitch stellt "mindestens einmal" zu: dieselbe Nachricht zählt nur einmal, auch über einen Neustart hinweg
    if (ev.messageId && this.db.seenMessage?.(`cheer:${ev.messageId}`)) return;
    if (this.bitsMenuOn()) return this.onCheerMenu(ev, bits);
    this.tallyBits(ev.is_anonymous ? 'Anonym' : clean(ev.user_name || ev.user_login, 40), bits);
    if (!this.bitsActions) return; // Bits-Belohnungen noch nicht geladen/aktiviert
    const picked = this.resolveCheer(bits, typeof ev.message === 'string' ? ev.message : ev.message?.text);
    // Unbekannter #Code bei einem Betrag unter der kleinsten Stufe: gewöhnliches Dankeschön mit Hashtag, kein Kauf
    const least = Math.min(...this.viewerBits().map((o) => o.cost));
    if (picked.blocked && !(picked.blocked === 'unknown_code' && bits < least)) return this.openCheer(ev, bits, picked);
    const { action } = picked;
    if (!action) return; // keine Stufe erreicht, z. B. 50 Bits bei Mindeststufe 100
    const cat = withOverrides(action, this.bitsActions.categories[action.category]);
    const userId = ev.is_anonymous ? null : (ev.user_id || null);
    const item = {
      userId, user: clean(ev.is_anonymous ? 'Anonym' : (ev.user_name || ev.user_login), 40) || 'Unbekannt',
      action, cat, queuedAt: Date.now(), test: null, bits,
    };
    const dbId = this.db.record({
      redemptionId: ev.messageId ? `bits_${ev.messageId}` : `bits_${userId || 'anon'}_${Date.now()}_${bits}`,
      userId: userId || 'anon', userName: item.user, rewardId: null,
      actionId: action.id, category: action.category, cost: bits,
    });
    if (dbId === null) return; // doppelt zugestellt
    item.dbId = dbId;
    item.creditId = this.db.creditAdd({ userId, userName: item.user, kind: 'tier', effectId: action.id, bits, redId: dbId });
    if (this.isBlocked(userId)) return this.reject(item, 'Zuschauer ist gesperrt', 'refunded', { manual: true, silent: true });
    this.yieldIdle();

    if (this.paused) return this.reject(item, 'ChaosCore ist gerade pausiert');
    if (!(await this.checkAccess(action, userId))) return this.reject(item, accessDeniedReason(action.access), 'refunded', { manual: true });
    if (userId && this.db.userCount(userId, action.category) >= cat.perUser) return this.reject(item, 'Limit pro Zuschauer erreicht', 'refunded', { manual: true });
    // Goldene Momente drücken keine Tasten - darum ohne Cooldown (sie sperren auch keine anderen Stufen).
    if (!isGolden(action) && Date.now() < (this.cool.get(coolKey(action)) || 0)) return this.reject(item, 'Cooldown läuft noch');

    // Goldene Momente laufen sofort und neben der Warteschlange (keine Tasten, kein Warten auf andere Effekte).
    if (isGolden(action)) {
      this.lastActivityAt = Date.now();
      logger.info(`${item.user} cheert ${bits} Bits -> "${action.title}" (goldener Moment).`);
      this.db.set(dbId, 'running', { started: Date.now() });
      this.goldenEffect(item);
      this.fx('alert', { user: item.user, title: action.title, dir: action.direction || null, flavor: action.flavor, sound: action.sound || null, color: cat.color, bits, fast: true });
      await this.finish(item);
      this.emitState();
      return;
    }

    // schnelle Spur für reine Overlay-Meldungen, siehe onRedemption().
    if (isOverlayOnly(action)) {
      this.db.set(dbId, 'queued');
      this.lastActivityAt = Date.now();
      logger.info(`${item.user} cheert ${bits} Bits -> "${action.title}" (schnelle Spur).`);
      this.emitState();
      this.runFast(item).catch((e) => logger.error(`Schnelle Spur fehlgeschlagen: ${e.stack || e.message}`));
      return;
    }

    if (this.queue.length >= this.cfg.engine.maxQueue) {
      const waitSec = this.cfg.engine.queueWaitSec || 0;
      if (!waitSec || !(await this.waitForQueueSlot(real(waitSec * 1000)))) {
        return this.reject(item, waitSec ? 'Warteschlange war zu lange voll' : 'Warteschlange ist voll');
      }
      if (this.closed) return;
      if (this.paused) return this.reject(item, 'ChaosCore ist gerade pausiert');
    }

    this.db.set(dbId, 'queued');
    this.queue.push(item);
    this.lastActivityAt = Date.now(); // echte Einlösung setzt den Auto-Lebendig-Ruhe-Timer zurück
    logger.info(`${item.user} cheert ${bits} Bits -> "${action.title}" (Queue: ${this.queue.length}).`);
    this.emitState();
    this.kick();
  }

  // Das Bits-Menü drückt CS2-Tasten: bei Spielen mit eigener Mod gilt immer die Bits-Leiter
  bitsMenuOn() { return !!this.cfg.bitsMenu?.enabled && getProfile(this.cfg.game?.profile)?.kind !== 'mod'; }

  // Dieselbe Auswahl für echte Cheers, Simulation und Vorschau (bits-select.js)
  resolveCheer(bits, message = '') { return resolveBits(this.bitsActions?.list || [], bits, message, { mode: this.cfg.pz?.directionMode, held: this.held }); }

  // Was Zuschauer mit Bits gerade auslösen können, mit der genauen Eingabe - für Banner, Chat und Zuschauer-Seite
  viewerBits() {
    const loc = chatLocale(this.cfg);
    return bitsOffers({ list: this.bitsActions?.list || [], held: this.held, menu: this.bitsMenuOn() ? this.cfg.bitsMenu : null, actionsById: this.allActionsById(), menuTitle: (id) => templateTitle(id, loc) })
      .map((o) => ({ ...(o.action || {}), id: o.id, title: o.title, cost: o.cost, input: o.input, enabled: true, menu: !!o.menu, unit: o.unit || null, keyword: o.keyword || null, coolKey: o.menu ? `bm:${o.id}` : coolKey(o.action) }));
  }

  // Ausdrücklich genannter Effekt geht nicht (unbekannter Code, aus, pausiert, zu wenig Bits): nichts anderes auslösen.
  // Die Bits sind bezahlt - der Cheer bleibt als offener Fall im Dashboard, bis der Streamer ihn zuordnet oder verwirft.
  openCheer(ev, bits, picked) {
    const loc = chatLocale(this.cfg);
    const userId = ev.is_anonymous ? null : (ev.user_id || null);
    const user = clean(ev.is_anonymous ? 'Anonym' : (ev.user_name || ev.user_login), 40) || 'Unbekannt';
    const reason = bitsBlockText(picked, bits, loc);
    const effectId = picked.wanted?.id || '';
    const dbId = this.db.record({
      redemptionId: ev.messageId ? `bits_${ev.messageId}` : `bits_${userId || 'anon'}_${Date.now()}_${bits}`,
      userId: userId || 'anon', userName: user, rewardId: null, actionId: effectId || 'bits_open', category: 'bits', cost: bits,
    });
    if (dbId === null) return; // doppelt zugestellt
    const id = this.db.creditAdd({ userId, userName: user, kind: 'open', effectId, bits, state: 'credit', auto: false, reason, redId: dbId });
    this.db.set(dbId, 'refunded', { reason, finished: Date.now() });
    logger.warn(`${user} cheert ${bits} Bits: ${reason}. Offener Fall im Dashboard (Bits → Guthaben), kein anderer Effekt ausgelöst.`);
    this.fx('rejected', { user, title: picked.wanted?.title || `${bits} Bits`, reason, bits: true });
    if (this.cfg.bitsCredit?.announce !== false && !ev.is_anonymous && !this.isBlocked(userId)) this.sendChat(CHAT_TEXT.openCheer[loc](user, bits, reason));
    this.refreshCredits();
    return id;
  }

  menuWanted(e) {
    return { id: '', title: e.kind === 'action' ? (this.allActionsById().get(e.id)?.title || e.id) : templateTitle(e.id, chatLocale(this.cfg)), cost: e.price };
  }

  // Vorschau eines Cheers: gleiche Auswahl wie bei der Ausführung, löst nichts aus und schreibt nichts.
  // { mode: 'menu'|'ladder', id, title, cost, input, by, blocked, reason, plan }
  previewCheer(bits, message = '') {
    const n = Math.floor(Number(bits)) || 0;
    const loc = this.cfg.server?.locale === 'en' ? 'en' : 'de';
    const offer = (id) => this.viewerBits().find((o) => o.id === id);
    if (this.bitsMenuOn()) {
      const plan = planCheer(this.cfg.bitsMenu, n, message, Math.random, this.allActionsById());
      const b = plan.blocks[0];
      const w = b ? null : plan.wanted && this.menuWanted(plan.wanted);
      return { mode: 'menu', id: b?.key || null, title: b ? this.creditTitle({ kind: 'menu', effectId: b.key }) : w?.title || null, cost: b ? unitPrice(this.cfg.bitsMenu, b.kind === 'action' ? this.cfg.bitsMenu.custom.find((c) => c.actionId === b.id) : this.cfg.bitsMenu.items.find((i) => i.id === b.id)) : null,
        input: b ? offer(b.key)?.input || null : null, by: b?.chosenBy || null, blocked: plan.blocked || null, reason: plan.blocked ? bitsBlockText({ blocked: plan.blocked, wanted: w }, n, loc) : null,
        units: plan.blocks.reduce((s, x) => s + x.units, 0), unit: b?.unit || null, pot: plan.pot || 0, plan: null };
    }
    const r = this.resolveCheer(n, message);
    const a = r.action || r.wanted;
    return { mode: 'ladder', id: a?.id || null, title: a?.title || null, cost: a?.cost ?? null, input: a ? bitsInput(a, this.bitsActions.list) : null, by: a ? r.by : null,
      blocked: r.blocked, reason: r.blocked ? bitsBlockText(r, n, loc) : null, pot: 0, plan: r.action ? this.planFor(r.action) : null };
  }

  // Bits-Menü: Stichwort wählt den Effekt, die Menge die Dauer (bits-menu.js). Bits lassen sich
  // nicht erstatten - darum keine Cooldown- und Limit-Sperren: wer bezahlt, bekommt seine Zeit,
  // notfalls etwas später. Mehr als maxMinutes am Stück wird zu weiteren Blöcken in der Warteliste.
  allActionsById() {
    return new Map([...(this.actions?.list || []), ...(this.bitsActions?.list || [])].map((a) => [a.id, a]));
  }

  // Bits-Einheiten in diesem Stream (für die Obergrenze pro Stream).
  streamUnits() {
    const s = this.db.session();
    if (this.bmStream?.session !== s) this.bmStream = { session: s, units: 0 };
    return this.bmStream;
  }

  // Ein Bits-Menü-Eintrag als Warteschlangen-Element (auch für Guthaben und den Gemeinschaftstopf).
  makeMenuItem({ userId, user, key, units, unit, seq = null, bits = 0 }) {
    const kind = key.startsWith('act:') ? 'action' : 'template';
    const id = kind === 'action' ? key.slice(4) : key;
    const cat = this.bitsActions?.categories?.bits || { cooldownSec: 0, perUser: 1000, chaos: 10, color: '#F4B400' };
    const bm = { key, id, kind, unit, minutes: units, part: 0, seq };
    if (unit === 'minute') bm.remainingMs = units * 60000; else bm.remaining = units;
    const title = kind === 'action' ? (this.allActionsById().get(id)?.title || id) : templateTitle(id, chatLocale(this.cfg));
    return { userId, user, action: { id: `bitsmenu_${id}`, title, flavor: '', category: 'bits', requires: ['live'], effect: {} }, cat, queuedAt: Date.now(), test: null, bits, bitsMenu: bm };
  }

  async onCheerMenu(ev, bits) {
    const menu = this.cfg.bitsMenu;
    const userId = ev.is_anonymous ? null : (ev.user_id || null);
    const user = clean(ev.is_anonymous ? 'Anonym' : (ev.user_name || ev.user_login), 40) || 'Unbekannt';
    const actionsById = this.allActionsById();
    const plan = planCheer(menu, bits, typeof ev.message === 'string' ? ev.message : ev.message?.text, Math.random, actionsById);
    this.tallyBits(user, bits);
    if (plan.pot) { this.addToPot(plan.pot, user); return; }
    if (plan.blocked) return this.openCheer(ev, bits, { blocked: plan.blocked, wanted: this.menuWanted(plan.wanted) });
    if (!plan.blocks.length) { logger.info(`${user} cheert ${bits} Bits - kein Bits-Menü-Effekt (zu wenig Bits oder kein Stichwort).`); return; }
    const locale = chatLocale(this.cfg);
    // Prüfen, ob der Effekt mit der aktuellen Tastenbelegung überhaupt geht (anderes Spiel-Profil).
    const first = plan.blocks[0];
    try {
      if (first.kind === 'template' && !BITS_MENU_TEMPLATES[first.id].challenge) compile(menuAction(first.id, 1000, 1, locale, { unit: first.unit, seq: first.seq }).effect.steps, this.cfg.keys, { critical: this.cfg.input?.criticalKeys || [] });
      if (first.kind === 'action' && !actionsById.get(first.id)) throw new Error('Effekt existiert nicht mehr');
    } catch (e) { logger.error(`Bits-Menü-Effekt "${first.key}" geht nicht: ${e.message}`); return this.openCheer(ev, bits, { blocked: 'broken', wanted: this.menuWanted({ kind: first.kind, id: first.id, price: bits }) }); }
    const cap = menu.maxPerStream > 0 ? this.streamUnits() : null;
    let over = 0; // Bits über der Obergrenze ohne Topf: bezahlt, darum ein offener Fall statt still verfallen
    for (const [i, block] of plan.blocks.entries()) {
      let units = block.units;
      if (cap) {
        const free = Math.max(0, menu.maxPerStream - cap.units);
        if (free < units) {
          // Obergrenze pro Stream erreicht: der Rest geht in den Gemeinschaftstopf statt verloren.
          const price = Math.max(1, Math.floor(bits / plan.blocks.reduce((n, b) => n + b.units, 0)));
          if (menu.pot.enabled) this.addToPot((units - free) * price, user);
          else over += (units - free) * price;
          logger.info(`Bits-Menü: Obergrenze pro Stream erreicht (${menu.maxPerStream}) - ${units - free} Einheit(en) von ${user} ${menu.pot.enabled ? 'gehen in den Gemeinschaftstopf' : 'stehen als offener Fall im Dashboard'}.`);
          units = free;
        }
        cap.units += units;
      }
      if (units < 1) continue;
      const item = this.makeMenuItem({ userId, user, key: block.key, units, unit: block.unit, seq: block.seq, bits: i === 0 ? bits : 0 });
      const dbId = this.db.record({
        redemptionId: ev.messageId ? `bits_${ev.messageId}_${i}` : `bits_${userId || 'anon'}_${Date.now()}_${bits}_${i}`, userId: userId || 'anon', userName: user, rewardId: null,
        actionId: item.action.id, category: 'bits', cost: i === 0 ? bits : 0,
      });
      if (dbId === null) return;
      item.dbId = dbId;
      item.creditId = this.db.creditAdd({ userId, userName: user, kind: 'menu', effectId: block.key, minutes: units, unit: block.unit,
        remainingMs: block.unit === 'minute' ? units * 60000 : units, bits: i === 0 ? bits : 0, redId: dbId });
      if (this.isBlocked(userId)) { await this.reject(item, 'Zuschauer ist gesperrt', 'refunded', { manual: true, silent: true }); continue; }
      if (this.paused) { await this.reject(item, 'ChaosCore ist gerade pausiert'); continue; }
      this.yieldIdle();
      this.db.set(dbId, 'queued');
      this.queue.push(item);
      if (block.seq) this.sendChat(locale === 'en' ? `🎰 ${user}'s chaos roulette: ${rouletteText(block.seq, locale)}` : `🎰 Chaos-Roulette von ${user}: ${rouletteText(block.seq, locale)}`);
      logger.info(`${user} cheert ${bits} Bits -> Bits-Menü "${item.action.title}" (${units} ${block.unit})${block.chosenBy === 'random' ? ' (zufällig, kein Stichwort)' : ''}.`);
    }
    if (over) this.openCheer({ ...ev, messageId: ev.messageId ? `${ev.messageId}_rest` : null }, Math.min(over, bits), { blocked: 'cap' });
    this.lastActivityAt = Date.now();
    this.emitState();
    this.kick();
  }

  // Bits pro Zuschauer in diesem Stream (für "Top-Cheerer" im Overlay).
  tallyBits(user, bits) {
    const s = this.db.session();
    if (this.bitsTally?.session !== s) this.bitsTally = { session: s, by: {} };
    if (user && user !== 'Anonym') this.bitsTally.by[user] = (this.bitsTally.by[user] || 0) + bits;
  }

  // Was die Bits-Bühne im Overlay zeigt: der laufende bezahlte Effekt mit Restzeit über ALLE
  // Abschnitte hinweg, und der Top-Cheerer des Streams.
  bitsStage() {
    const c = this.current;
    let current = null;
    const bm = c?.item?.bitsMenu;
    if (bm && c.item.user && !c.item.test) {
      const title = bm.kind === 'action' ? (this.allActionsById().get(bm.id)?.title || bm.id) : templateTitle(bm.id, chatLocale(this.cfg));
      current = { user: c.item.user, title, unit: bm.unit || 'minute', community: c.item.user === 'Community' && !c.item.userId };
      if ((bm.unit || 'minute') === 'minute') {
        const chunkLeft = c.endsAt ? Math.max(0, c.endsAt - Date.now()) : (bm.chunkMs || 0);
        current.leftMs = Math.max(0, bm.remainingMs - (bm.chunkMs || 0)) + chunkLeft / TIME_SCALE;
        current.totalMs = (bm.minutes || 1) * 60000;
        current.endsAt = Date.now() + current.leftMs * TIME_SCALE;
      } else { current.left = bm.remaining; current.total = bm.minutes; }
    }
    const by = this.bitsTally?.session === this.db.session() ? this.bitsTally.by : {};
    const topEntry = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return { current, top: topEntry ? { name: topEntry[0], bits: topEntry[1] } : null };
  }

  // ---------- Gemeinschaftstopf ----------
  get pot() {
    if (!this._pot) this._pot = this.db.kvGet('bits_pot') || { bits: 0, top: {} };
    return this._pot;
  }

  addToPot(bits, user) {
    const cfg = this.cfg.bitsMenu.pot;
    if (!cfg?.enabled || !(bits > 0)) return;
    const pot = this.pot;
    pot.bits += bits;
    pot.top[user] = (pot.top[user] || 0) + bits;
    logger.info(`Gemeinschaftstopf: ${user} gibt ${bits} Bits dazu (${pot.bits}/${cfg.goal}).`);
    this.fx('pot', { user, bits, have: pot.bits, goal: cfg.goal });
    while (pot.bits >= cfg.goal) {
      pot.bits -= cfg.goal;
      const names = Object.entries(pot.top).sort((a, b) => b[1] - a[1]).map(([n]) => n);
      pot.top = {};
      const loc = chatLocale(this.cfg);
      const item = this.makeMenuItem({ userId: null, user: 'Community', key: cfg.effect, units: cfg.minutes, unit: 'minute' });
      item.dbId = this.db.record({ redemptionId: `pot_${Date.now()}_${Math.random()}`, userId: 'anon', userName: 'Community', rewardId: null, actionId: item.action.id, category: 'bits', cost: 0 });
      this.db.set(item.dbId, 'queued');
      item.creditId = this.db.creditAdd({ userId: null, userName: 'Community', kind: 'menu', effectId: cfg.effect, minutes: cfg.minutes, unit: 'minute', remainingMs: cfg.minutes * 60000, redId: item.dbId });
      this.queue.push(item);
      const who = names.slice(0, 5).join(', ');
      this.sendChat(loc === 'en' ? `🎉 Community pot is full! Thanks ${who} - ${cfg.minutes} min ${templateTitle(cfg.effect, loc)}!` : `🎉 Der Gemeinschaftstopf ist voll! Danke ${who} - ${cfg.minutes} Min. ${templateTitle(cfg.effect, loc)}!`);
      this.fx('pot_full', { names: names.slice(0, 5), effect: templateTitle(cfg.effect, loc), minutes: cfg.minutes });
      logger.info(`Gemeinschaftstopf voll: ${cfg.minutes} Min. "${templateTitle(cfg.effect, loc)}" (Danke ${who}).`);
      this.kick();
    }
    this.db.kvSet('bits_pot', pot);
    this.emitState();
  }

  // ---------- Herausforderung (Bits-Menü) ----------
  // Der Streamer bekommt eine Aufgabe mit Zeitlimit, z. B. "3 Kills in 5 Minuten" - gezählt über den
  // Spielzustand (CS2). Kein Tasten-Effekt; läuft über Runden hinweg weiter.
  async runChallenge(item) {
    const c = this.cfg.bitsMenu.challenge;
    const loc = chatLocale(this.cfg);
    const say = (t) => { if (!item.test && !item.sim) this.sendChat(t); };
    const g0 = this.gsi.get();
    if (!g0.connected) return { ok: false, reason: 'Braucht die CS2-Verbindung (GSI)' };
    const endsAt = Date.now() + real(c.minutes * 60000);
    const ch = { user: item.user, goal: c.kills, have: 0, weapon: c.weapon, endsAt, startedAt: Date.now(), result: null };
    this.challenge = ch;
    this.current.endsAt = endsAt;
    // Überspringen beendet die Herausforderung; Tod und Rundenende nicht.
    this.current.handle = { stop: () => { if (this.current?.stopReason !== 'Übersprungen') { this.current.aborted = false; this.current.stopReason = null; } }, hardStop: () => {} };
    const want = { pistol: 'Pistol', knife: 'Knife' }[c.weapon] || null;
    let lastKills = g0.kills ?? 0;
    const onChange = (now, prev) => {
      if (now.kills === null || now.kills === undefined) return;
      if (now.kills > lastKills) {
        const n = now.kills - lastKills;
        if (!want || (prev.activeType || now.activeType) === want) { ch.have = Math.min(ch.goal, ch.have + n); this.fx('challenge', { ...ch }); this.emitState(); }
      }
      lastKills = now.kills;
    };
    this.gsi.on('change', onChange);
    this.fx('challenge', { ...ch });
    say(loc === 'en' ? `🎯 Dare from ${item.user}: ${c.kills} kills in ${c.minutes} min${want ? ` (${c.weapon} only)` : ''} - go!` : `🎯 Mutprobe von ${item.user}: ${c.kills} Kills in ${c.minutes} Min.${want ? ` (nur ${c.weapon === 'pistol' ? 'Pistole' : 'Messer'})` : ''} - los!`);
    try {
      while (Date.now() < endsAt && ch.have < ch.goal) {
        if (this.current?.aborted || this.closed) break;
        await sleep(250);
      }
    } finally { this.gsi.off('change', onChange); }
    const aborted = this.current?.aborted;
    ch.result = ch.have >= ch.goal ? 'won' : 'lost';
    if (!aborted) {
      this.fx('challenge', { ...ch });
      say(ch.result === 'won'
        ? (loc === 'en' ? `💪 Dare passed: ${ch.have}/${ch.goal} kills!` : `💪 Mutprobe bestanden: ${ch.have}/${ch.goal} Kills!`)
        : (loc === 'en' ? `😅 Dare not passed (${ch.have}/${ch.goal}) - thanks for the challenge, ${item.user}!` : `😅 Mutprobe nicht bestanden (${ch.have}/${ch.goal}) - danke für die Aufgabe, ${item.user}!`));
      if (!item.test && !item.sim) this.emit('moment', { type: 'challenge', user: item.user, result: ch.result, have: ch.have, goal: ch.goal, minutes: c.minutes, weapon: c.weapon, ms: Date.now() - ch.startedAt });
      logger.info(`Mutprobe von ${item.user}: ${ch.result === 'won' ? 'bestanden' : 'nicht bestanden'} (${ch.have}/${ch.goal}).`);
    }
    setTimeout(() => { if (this.challenge === ch) { this.challenge = null; this.emitState(); } }, real(8000)).unref?.();
    return { ok: true };
  }

  creditTitle(c) {
    if (c.kind === 'open') return this.bitsActions?.byId?.get(c.effectId)?.title || (chatLocale(this.cfg) === 'en' ? 'Open case' : 'Offener Fall');
    if (c.kind === 'menu') return c.effectId.startsWith('act:') ? (this.allActionsById().get(c.effectId.slice(4))?.title || c.effectId.slice(4)) : templateTitle(c.effectId, chatLocale(this.cfg));
    return this.bitsActions?.byId?.get(c.effectId)?.title || c.effectId;
  }

  // Ein Bits-Effekt lief nicht (ganz): Restzeit als Guthaben behalten statt verlieren.
  // manual: vom Streamer ausgelöst (Not-Aus, Leeren, Entfernen, Überspringen) oder ein Grund, der sich
  // nicht von selbst erledigt (Zugriff, Limit) - dann entscheidet der Streamer im Dashboard.
  keepCredit(item, reason, manual, silent = false) {
    const id = item.creditId;
    item.creditId = null;
    const bm = item.bitsMenu;
    const unit = bm?.unit || 'minute';
    const remaining = bm ? (unit === 'minute' ? bm.remainingMs : bm.remaining) : 0;
    if (bm && (unit === 'minute' ? remaining < 2000 : remaining < 1)) { this.db.creditDelete(id); this.refreshCredits(); return; }
    this.db.creditToCredit(id, { remainingMs: remaining, auto: !manual, reason });
    this.refreshCredits();
    const loc = chatLocale(this.cfg);
    const title = bm ? this.creditTitle({ kind: 'menu', effectId: bm.key || bm.id }) : item.action.title;
    const what = bm ? `${amountText(unit, remaining, loc)} „${title}“` : `„${title}“`;
    logger.info(`Bits-Guthaben: ${item.user} behält ${what} (${reason}${manual ? ', wartet auf Freigabe im Dashboard' : ', läuft automatisch weiter'}).`);
    if (!silent && this.cfg.bitsCredit?.announce !== false && item.user && item.user !== 'Anonym') this.sendChat(CHAT_TEXT.credit[loc](item.user, what));
  }

  // Guthaben wieder in die Warteliste stellen. Gibt eine Fehlermeldung zurück oder null.
  // effectId: nur bei offenen Fällen (kind 'open') - welchen Effekt der Streamer dafür laufen lässt
  resumeCredit(id, effectId = null) { // gibt einen Fehlertext zurück oder null
    const c = this.db.creditGet(Number(id));
    if (!c || c.state !== 'credit') return 'Dieses Guthaben gibt es nicht (mehr).';
    if (this.queue.length >= this.cfg.engine.maxQueue) return 'Die Warteliste ist voll.';
    const loc = chatLocale(this.cfg);
    let action, cat, bitsMenu = null;
    if (c.kind === 'open' || (c.kind === 'tier' && effectId)) { // auch ein Guthaben, dessen Stufe inzwischen aus ist, lässt sich umwidmen
      const a = this.bitsActions?.byId?.get(String(effectId || c.effectId || ''));
      if (!a) return 'Bitte einen Effekt für diesen Cheer auswählen.';
      if (a.cost > c.bits) return `„${a.title}“ kostet ${a.cost} Bits, bezahlt sind ${c.bits}.`;
      c.effectId = a.id;
    }
    if (c.kind === 'menu') {
      const made = this.makeMenuItem({ userId: c.userId, user: c.user, key: c.effectId, units: c.minutes || 1, unit: c.unit || 'minute' });
      try {
        if (made.bitsMenu.kind === 'action' && !this.allActionsById().get(made.bitsMenu.id)) throw new Error('Effekt existiert nicht mehr');
        if (made.bitsMenu.kind === 'template' && !BITS_MENU_TEMPLATES[made.bitsMenu.id]) throw new Error('Unbekannter Bits-Menü-Effekt');
        if (made.bitsMenu.kind === 'template' && !BITS_MENU_TEMPLATES[made.bitsMenu.id].challenge) compile(menuAction(made.bitsMenu.id, 1000, 1, loc, { unit: c.unit || 'minute' }).effect.steps, this.cfg.keys, { critical: this.cfg.input?.criticalKeys || [] });
      } catch (e) { return `Der Effekt geht mit der aktuellen Tastenbelegung nicht: ${e.message}`; }
      ({ action, cat } = made);
      bitsMenu = made.bitsMenu;
      if ((c.unit || 'minute') === 'minute') bitsMenu.remainingMs = c.remainingMs; else bitsMenu.remaining = c.remainingMs;
      bitsMenu.part = 1;
    } else {
      action = this.bitsActions?.byId?.get(c.effectId);
      if (!action || !action.enabled) return 'Diese Bits-Stufe gibt es nicht mehr oder sie ist ausgeschaltet.';
      cat = withOverrides(action, this.bitsActions.categories[action.category]);
    }
    const item = { userId: c.userId, user: c.user || 'Unbekannt', action, cat, queuedAt: Date.now(), test: null, bits: 0, paidBits: c.bits, bitsMenu, creditId: c.id };
    item.dbId = this.db.record({ redemptionId: `credit_${c.id}_${Date.now()}`, userId: c.userId || 'anon', userName: item.user, rewardId: null,
      actionId: action.id, category: c.kind === 'menu' ? 'bits' : action.category, cost: 0 });
    this.db.set(item.dbId, 'queued');
    // Das Guthaben gehört jetzt zu dieser neuen Einlösung; ein offener Klärungsfall der alten ist damit entschieden
    if (c.redId) { this.db.event(c.redId, 'credit_resumed', `#${item.dbId}`); if (this.db.ledger(c.redId)?.review === 'unclear') this.db.review(c.redId, 'settled'); }
    this.db.creditLink(c.id, item.dbId);
    this.db.creditToPending(c.id);
    this.refreshReviews();
    this.queue.push(item);
    logger.info(`Bits-Guthaben: ${item.user} - "${this.creditTitle(c)}" wieder in der Warteliste.`);
    this.refreshCredits();
    this.kick();
    return null;
  }

  dropCredit(id) {
    const c = this.db.creditGet(Number(id));
    if (!c || c.state !== 'credit') return false;
    this.db.creditDelete(c.id);
    if (c.redId) { this.db.event(c.redId, 'credit_dropped'); if (this.db.ledger(c.redId)?.review === 'unclear') this.db.review(c.redId, 'settled'); this.refreshReviews(); }
    logger.info(`Bits-Guthaben von ${c.user} ("${this.creditTitle(c)}") vom Streamer verworfen.`);
    this.refreshCredits();
    return true;
  }

  // Automatisch weiter: nur, wenn nichts dagegen spricht - nicht pausiert, Stream läuft (soweit
  // bekannt), kein anderer Bits-Effekt wartet schon, Guthaben ist mindestens eine Minute alt.
  checkCreditResume() {
    if (this.closed || this.paused || this.cfg.bitsCredit?.autoResume === false) return;
    if (this.stats && this.stats.streamLive === false && !process.env.UCC_CREDIT_IGNORE_LIVE) return;
    if (this.queue.some((i) => i.creditId) || this.current?.item?.creditId) return;
    if (this.blockedMode()) return;
    const due = this.credits.find((c) => c.auto && Date.now() - c.updatedAt >= real(60000));
    if (due) this.resumeCredit(due.id);
  }
}
