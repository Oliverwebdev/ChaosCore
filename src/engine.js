// Herzstück: Einlösungen prüfen, in die Queue legen, ausführen, abschließen oder erstatten.
import { EventEmitter } from 'node:events';
import { TIME_SCALE, clean, pick, sleep } from './util.js';
import { LIMITS, compile } from './steps.js';
import * as logger from './log.js';
import { getLicenseState } from './license.js';
import { CHAT_STATS_TRIGGER } from './config.js';
import { hasGameEffect } from './validate.js';
import { PZ_BLOCKS, PZ_REASONS, modSupports, withBalance } from './games/pz-blocks.js';
import { versionBlocks } from './games/pz-compat.js';
import { applyStrength, isModEffect, pickPool, whenProblem, stepIfMet, describeStepIf } from './games/pz-effects.js';
import { getProfile } from './games/index.js';
import { CHUNK_MS, menuAction, menuChatText, planCheer, templateTitle } from './bits-menu.js';
import { ACCESS_CACHE_MS, CHAT_TEXT, FAIL_TRIGGER, GOLDEN, VOTE_RE, accessDeniedReason, chatLocale, chatText, coolKey, isBitsItem, isDry, isGolden, noTrace, isOverlayOnly, real, withOverrides } from './engine-shared.js';
import { bitsBlockText } from './bits-select.js';
import { EngineBits } from './engine-bits.js';
import { EngineGoals } from './engine-goals.js';
import { EngineSpecials } from './engine-specials.js';
import { EngineScenes } from './engine-scenes.js';
import { EngineFactions } from './engine-factions.js';
import { EngineLedger } from './engine-ledger.js';
import { EngineTrack } from './engine-track.js';
import { EngineIdle } from './engine-idle.js';
import { EngineCommands } from './engine-commands.js';
import { featureOn } from './features.js';
import { bannerDesc, fitsNow } from './showcase.js';

export { pickBitsTier } from './engine-shared.js';

export const SIM_TARGETS = ['preview', 'overlay', 'simworld', 'game'];

export class Engine extends EventEmitter {
  constructor({ cfg, twitch, bridge, gsi, db, actions, rewardMap, bitsActions }) {
    super();
    Object.assign(this, { cfg, twitch, bridge, gsi, db, actions, rewardMap, bitsActions });
    this.queue = [];
    this.qidSeq = 0;
    this.bitsStreak = 0; // Bits-Effekte direkt hintereinander (für den Kanalpunkte-Schutz)
    this.current = null;
    this.paused = false;
    this.closed = false;
    this.looping = false;
    this.cool = new Map();
    this.chaos = 0;
    this.goalIdx = 0; // welche Community-Ziel-Schwelle als nächstes dran ist
    this.lastActivityAt = Date.now(); // letzte ECHTE Einlösung/Cheer, für "Auto-Lebendig"
    this.accessCache = new Map(); // userId -> { moderator, vip, subscriber, fetchedAt }
    this.chatCooldowns = new Map(); // Trigger-Wort -> Zeitpunkt der letzten Antwort
    this._seasonEndingSoonAnnouncedFor = null; // season.startedAt, für den schon gewarnt wurde
    this.hall = db.hall(5);
    this.hallToday = db.hallToday(5);
    this.history = this.loadHistory();
    this.contractHave = db.distinctViewers();
    this.season = this.computeSeason();
    this._pending = false;
    // Bits-Guthaben: was beim letzten Beenden/Absturz noch in der Warteliste stand, wird gutgeschrieben.
    // Dazu bekommt jede offene Einlösung der letzten Sitzung genau einen Verbleib (engine-ledger.js).
    this.reviews = [];
    this.recoverLedger();
    this.credits = db.creditList?.() || [];

    // Goldene Momente, die noch auf ihren Kill/ihre Runde warten - bezahlt, darum über Neustarts hinweg gemerkt.
    this.golden = (db.kvGet?.('golden_pending', []) || []).filter((g) => g && (g.kind === 'kill' || g.kind === 'round'));
    this.roundName = null; // { round, map, user }
    this.vote = null; // Chaos-Parlament: { options: [ids], titles, votes: Map(userId -> index), until }
    this._goldenPrev = { kills: null, round: null, map: null };
    // Neue Runde (Kaufphase): Wiederherstellung nach Effekten der letzten Runde noch einmal senden.
    gsi.on('change', (now, prev) => { if (now.phase === 'freezetime' && prev?.phase !== 'freezetime') this.bridge.roundStarted?.(); });
    gsi.on('change', (now) => { try { this.onGoldenGsi(now); } catch (e) { logger.error(`Goldener Moment: ${e.message}`); } });
    gsi.on('change', (now, prev) => {
      if (!(this.current?.handle && now.connected && prev.live && !now.live)) return;
      // Fix 2026-11-15: vorher hieß jeder dieser Fälle "Runde vorbei". Ist der Spieler nur im Menü,
      // Chat oder in der Konsole, würden Wiederherstellungs-Tasten dort als Text verpuffen (Fadenkreuz
      // bliebe z. B. unsichtbar) - deshalb aufschieben, bis wieder gespielt wird.
      const inMenu = now.roundLive && now.alive && now.activity && now.activity !== 'playing';
      if (inMenu) this.stopCurrent('Spieler im Menü, Chat oder in der Konsole', { defer: true });
      else if (now.roundLive && !now.alive) {
        // Regel im Baukasten: "bei Tod weiterlaufen" (z. B. Fadenkreuz bleibt beim Zuschauen riesig).
        if (this.current.item?.action?.onDeath !== 'continue') this.stopCurrent('Spieler gestorben');
      } else this.stopCurrent('Runde vorbei');
    });
    // Aufgeschobene Wiederherstellungen erst senden, wenn der Spieler wirklich spielt.
    this.bridge.setRestoreGate?.(() => { const g = this.gsi.get(); return !g.connected || !g.activity || g.activity === 'playing'; });
    this.decay = setInterval(() => {
      if (this.chaos > 0) { this.chaos = Math.max(0, this.chaos - 1); this.emitState(); }
    }, real(6000));
    this.decay.unref();
    this.seasonTick = setInterval(() => this.checkSeasonExpiry(), real(60000));
    this.seasonTick.unref();
    this.idleTick = setInterval(() => this.checkAutoIdle(), real(5000));
    this.idleTick.unref();
    this.creditTick = setInterval(() => this.checkCreditResume(), real(15000));
    this.creditTick.unref();
    this.statusTick = setInterval(() => { this.retryStatus().catch((e) => logger.warn(`Twitch-Status nachholen: ${e.message}`)); }, real(5000)); // nur Statusmeldungen, nie Effekte
    this.statusTick.unref();
    this.refreshReviews();
  }

  setActions(actions) { this.actions = actions; this.emitState(); }
  setRewardMap(map) { this.rewardMap = map; }
  // Spiele mit eigener Mod (Project Zomboid): Verbindung für Spielzustand und Effekte (null bei CS2)
  setGameLink(link) {
    this.gameLink = link || null;
    if (link?.recovered && Object.keys(link.recovered).length) this.applyRecovered(link).catch((e) => logger.warn(`Quittungen der letzten Sitzung: ${e.message}`));
    this.emitState();
  }
  // Effekt-Banner im Overlay: einlösbare Effekte mit Preis, Beschreibung und Abklingzeit (nur wenn das Banner an ist - spart Daten)
  // desc: Twitch-Prompt (das Feld „Beschreibung“), sonst die automatische Beschreibung aus den Effekt-Daten.
  // cool: bis wann die Abklingzeit läuft (ms), das Overlay zählt selbst herunter.
  bannerMenu() {
    const ov = this.cfg.overlay;
    if (!(ov.optIn || []).includes('banner') || (ov.hidden || []).includes('banner')) return null;
    const mode = ov.bannerMode || 'both';
    // "Passt gerade" (showcase.js): nur mit Schaufenster-Bereich und Spielwerten; passende Effekte zuerst
    const hud = featureOn(this.cfg, 'showcase') ? this.gameLink?.hud : null;
    const link = hud ? this.gameLink.status() : null;
    const loc = this.cfg.server.locale;
    const now = Date.now();
    const row = (a, kind) => {
      const fit = hud ? fitsNow(a, hud, link, loc) : null;
      const desc = bannerDesc(a, loc);
      const flavor = String((loc === 'en' && a.flavor_en) || a.flavor || '').slice(0, 60);
      const cool = this.cool.get(a.coolKey || coolKey(a)) || 0;
      return { ...(a.input ? { input: a.input } : {}), title: a.title, cost: a.cost, kind, dir: a.direction || null, ...(fit ? { fit: fit.w, fitK: fit.k } : {}), ...(desc ? { desc } : {}), ...(flavor ? { flavor } : {}), ...(cool > now ? { cool } : {}) };
    };
    const points = mode === 'bits' ? [] : (this.actions?.list || []).filter((a) => a.enabled !== false && a.cost > 0 && !a.system && !this.held?.has(`points:${a.id}`)).map((a) => row(a, 'points'));
    const bits = mode === 'points' ? [] : this.viewerBits().map((a) => row(a, 'bits'));
    const byFit = (x, y) => (!!y.fit - !!x.fit) || x.cost - y.cost;
    // Lagebild kritisch: nur Hilfe zeigen (lädt nicht zum Draufhauen ein). Einlösen bleibt möglich, die Gnadenregel greift weiter.
    const helpOnly = this.situationState()?.level === 'critical' && this.cfg.pz?.situation?.helpOnlyCritical !== false;
    const keep = (x) => !helpOnly || x.dir !== 'harm';
    return [...points.filter(keep).sort(byFit), ...bits.filter(keep).sort(byFit)].slice(0, 120);
  }

  // Lagebild für Dashboard und Overlay: nur mit frischem Herzschlag und lebender Figur (sonst nichts statt alter Werte)
  situationState() {
    if (!this.situation || this.cfg.pz?.situation?.enabled === false || !this.gameLink) return null;
    const ls = this.gameLink.status?.() || {};
    if (!ls.connected || !ls.alive) return null;
    return { ...this.situation.view(this.cfg.server.locale), helpOnly: this.cfg.pz?.situation?.helpOnlyCritical !== false };
  }

  // Signatur der "Passt gerade"-Markierungen: ändert sie sich, bekommt das Overlay den neuen Zustand
  fitSignature() {
    const m = this.bannerMenu();
    return m ? m.filter((x) => x.fit).map((x) => `${x.title}:${x.fitK}`).join('|') : '';
  }
  setOverlayDemo(on, minutes = 10) { this.overlayDemoUntil = on ? Date.now() + Math.min(30, Math.max(1, minutes)) * 60000 : 0; this.emitState(); return this.overlayDemoUntil; }

  setBitsActions(bitsActions) { this.bitsActions = bitsActions; this.emitState(); }

  // ---------- Zustand für Overlay und Dashboard ----------
  publicState() {
    const g = this.gsi.get();
    const c = this.current;
    const t = this.cfg.contract.distinctViewers;
    return {
      brand: this.cfg.overlay.brand, accent: this.cfg.overlay.accent, sound: this.cfg.overlay.sound, gameTheme: getProfile(this.cfg.game.profile).theme || 'default',
      // das Overlay lädt /overlay-asset/sound bzw. /overlay-asset/image nur, wenn
      // hier true steht - sonst bliebe bei jedem Statuswechsel ein unnötiger 404-Request übrig.
      hasCustomSound: !!this.cfg.overlay.customSound, volume: this.cfg.overlay.volume ?? 100, hasCustomImage: !!this.cfg.overlay.customImage,
      paused: this.paused, chaos: this.goalPercent(),
      // Name/Grundlage des Community-Ziels fürs Overlay/Dashboard -
      // ohne eigenen Namen zeigt das Overlay weiter seinen bisherigen Standardtext.
      communityGoal: { name: this.cfg.communityGoal?.name || null, basis: this.cfg.communityGoal?.basis || 'both', ...this.goalPublic() },
      // fürs Dashboard - an/aus, Ruhezeit, Whitelist (Overlay braucht das nicht).
      factions: this.factionsPublic(),
      autoIdle: { enabled: !!this.cfg.autoIdle?.enabled, idleSec: this.cfg.autoIdle?.idleSec ?? 300, whitelist: this.cfg.autoIdle?.whitelist || [], ...this.idleState() },
      current: c && {
        title: c.title, user: c.user, color: c.color, flavor: c.flavor,
        startedAt: c.startedAt, endsAt: c.endsAt, untilStop: !!c.untilStop, test: !!c.item.test,
      },
      queue: this.queue.map((i) => ({ qid: (i.qid ??= ++this.qidSeq), title: i.action.title, user: i.user, color: i.cat.color, system: !!i.system, test: !!i.test, bits: isBitsItem(i) })),
      contract: { target: t, have: this.contractHave, done: this.contractHave >= t },
      hall: this.hall,
      hallToday: this.hallToday,
      history: this.history,
      situation: this.situationState(),
      rescue: this.rescue?.view() || null,
      rescueInfo: this.gameLink ? this.rescueInfo?.() || null : null,
      overlay: { history: !!this.cfg.overlay.history, top: !!this.cfg.overlay.top, historyCount: this.cfg.overlay.historyCount, topCount: this.cfg.overlay.topCount, topMode: this.cfg.overlay.topMode, topRotateSec: this.cfg.overlay.topRotateSec, reduceFlash: !!this.cfg.overlay.reduceFlash, layout: this.cfg.overlay.layout || {}, hidden: this.cfg.overlay.hidden || [], optIn: this.cfg.overlay.optIn || [], statsLayout: this.cfg.overlay.statsLayout || 'row', bannerMode: this.cfg.overlay.bannerMode || 'both', autoStack: this.cfg.overlay.autoStack !== false, demo: this.overlayDemoUntil > Date.now() ? this.overlayDemoUntil : 0, menu: this.bannerMenu(), historyOpts: this.cfg.overlay.historyOpts || {}, pzStats: this.cfg.overlay.pzStats || null, banner: this.cfg.overlay.banner || {}, styles: this.cfg.overlay.styles || {}, customCss: this.cfg.overlay.customCss || '', hud: this.cfg.overlay.hud || null, info: this.cfg.overlay.info || null, chatBox: this.cfg.overlay.chatBox || null, vstyle: this.viewerStyleState?.() || null, customSound: this.cfg.overlay.customSound ? { name: this.cfg.overlay.customSound.name } : null, customImage: this.cfg.overlay.customImage ? { name: this.cfg.overlay.customImage.name } : null },
      game: { connected: g.connected, live: g.live, mode: g.mode, map: g.map, blockedMode: this.blockedMode() },
      modLog: (this.modLog || []).slice(0, 10),
      features: this.cfg.features || {}, sim: !!this.gameLink?.sim,
      bitsCredit: this.credits.map((c) => ({ ...c, title: this.creditTitle(c) })),
      milestones: this.milestones || [],
      bitsPot: this.bitsMenuOn() && this.cfg.bitsMenu.pot?.enabled ? { have: this.pot.bits, goal: this.cfg.bitsMenu.pot.goal, top: Object.entries(this.pot.top).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, bits]) => ({ name, bits })) } : null,
      challenge: this.challenge || null,
      golden: { pending: this.golden.map((g) => ({ kind: g.kind, user: g.user })), round: this.roundName },
      vote: this.vote ? { titles: this.vote.titles, counts: this.voteCounts(), until: this.vote.until } : null,
      bitsStage: this.bitsStage(),
      ...(this.extraState?.() || {}), // OBS/System-Aktionen (server.js)
      season: this.season,
      stats: this.stats ? this.stats.publicState() : null,
      // Wasserzeichen in Dashboard UND Overlay, solange eine (noch nicht
      // abgelaufene - eine abgelaufene verweigert bereits den Start, siehe server.js) Testversion
      // läuft - "nicht für den Live-Einsatz bestimmt" muss sichtbar sein, nicht nur dem Streamer
      // selbst im Dashboard bekannt.
      license: getLicenseState(),
    };
  }

  // Season: längerer Zeitraum (Standard 7 Tage, cfg.season.lengthDays) für ein sichtbares,
  // regelmäßig zurückgesetztes Chaos-Score-Ranking - unabhängig von "Heute" (einzelner Stream)
  // und "Gesamt" (ewige Bestenliste). Gibt allen Zuschauern immer wieder einen fairen Neustart.
  // Wird wie this.hall/this.hallToday zwischengespeichert (nicht live in publicState() aus der DB
  // gelesen) - emitState()s Timeout kann sonst noch nach engine.close()/db.close() feuern und an
  // einem bereits finalisierten Prepared Statement abstürzen.
  computeSeason() {
    const info = this.db.seasonInfo();
    const lengthMs = Math.max(1, this.cfg.season.lengthDays) * 86400000;
    return {
      chaosHall: this.db.seasonHall(5),
      startedAt: info.startedAt,
      endsAt: info.startedAt + lengthMs,
      lengthDays: this.cfg.season.lengthDays,
      lastWinner: this.db.lastSeasonWinner(),
    };
  }

  // Beendet die laufende Season von Hand (Dashboard-Button) oder automatisch, wenn die Laufzeit
  // abgelaufen ist (siehe checkSeasonExpiry). Meldet den Sieger per fx, ähnlich dem Daily Contract.
  finishSeason() {
    const winner = this.db.endSeason();
    this.season = this.computeSeason();
    logger.info(winner ? `Season beendet. Sieger: ${winner.name} (${winner.chaos} Chaos).` : 'Season beendet (niemand hat teilgenommen).');
    this.fx('season_end', winner ? { winner: winner.name, chaos: winner.chaos } : {});
    // "neuer Season-Sieger" im Chat - nur wenn es wirklich einen Sieger
    // gab (niemand teilgenommen -> keine Nachricht, die nur verwirren würde).
    if (winner && this.cfg.chat?.announceSeasonWinner) this.sendChat(chatText(this.cfg, 'seasonWinner', winner.name, winner.chaos));
    this.emitState();
    return winner;
  }

  // Für eine Dashboard-Änderung der Season-Dauer: this.season ist
  // zwischengespeichert (siehe computeSeason()-Kommentar oben) - ohne diesen Aufruf würde das
  // Dashboard nach einer Längenänderung weiter das alte, jetzt falsche endsAt zeigen, bis die
  // Season irgendwann regulär endet.
  refreshSeasonLength() { this.season = this.computeSeason(); }

  // "Season endet in Kürze" - einmal pro Season, sobald weniger als
  // SEASON_ENDING_SOON_MS übrig sind. UCC_SEASON_ENDING_SOON_MS überschreibt die Schwelle nur für
  // Tests (season.lengthDays erlaubt produktiv keinen Wert unter einem Tag, siehe
  // config.js: applySeasonConfig - ohne diesen Haken müsste ein Test tagelang warten).
  checkSeasonExpiry() {
    const lengthMs = Math.max(1, this.cfg.season.lengthDays) * 86400000;
    const remainMs = this.season.startedAt + lengthMs - Date.now();
    if (remainMs <= 0) { this.finishSeason(); return; }
    const endingSoonMs = Number(process.env.UCC_SEASON_ENDING_SOON_MS) || 3600000;
    if (this.cfg.chat?.announceSeasonEndingSoon && remainMs <= endingSoonMs && this._seasonEndingSoonAnnouncedFor !== this.season.startedAt) {
      this._seasonEndingSoonAnnouncedFor = this.season.startedAt;
      this.sendChat(chatText(this.cfg, 'seasonEndingSoon'));
    }
  }

  // Darf die zugesagte Rettung noch laufen? null = ja, sonst 'expired' | 'figure' | 'resolved'
  staleRescue(item) {
    if (Date.now() > item.expiresAt) return 'expired';
    if (item.figure != null && this.figureKey && this.figureKey() !== item.figure) return 'figure';
    if (this.situation?.last?.known && ['calm', 'tense'].includes(this.situation.level)) return 'resolved';
    return null;
  }

  // Rettungsaufruf gelungen (rescue.js): der gewählte Hilfe-Effekt läuft als Gemeinschaftsaktion.
  // Fehlt er (gelöscht, kein Spiel-Effekt, kein Hilfe-Effekt), hilft ein einfacher Erste-Hilfe-Baustein.
  // figure + expiresAt: gilt nur für die Figur dieser Krise und nicht beliebig lange (staleRescue)
  queueRescue(actionId, helpers = [], { figure = null, expiresAt = Date.now() + 120000 } = {}) {
    const all = [...(this.actions?.list || []), ...(this.bitsActions?.list || [])];
    let action = all.find((a) => a.id === actionId && hasGameEffect(a) && a.direction === 'help' && !a.hardcore && !a.invalid);
    if (!action) action = { id: '__rescue', title: this.cfg.server.locale === 'en' ? 'Rescue' : 'Rettung', direction: 'help', category: 'help', effect: { game: { cmd: 'heal', args: {} }, durationMs: 3000 } };
    const cat = withOverrides(action, this.actions?.categories?.[action.category] || this.bitsActions?.categories?.[action.category] || Object.values(this.actions?.categories || {})[0]);
    if (!cat) return false;
    const user = helpers.slice(0, 3).join(', ') || 'Community';
    this.queue.unshift({ user, action, cat, queuedAt: Date.now(), test: null, system: true, rescue: true, helpers, figure, expiresAt }); // Platz: arrange()
    logger.info(`Rettungsaufruf gelungen: "${action.title}" für ${user}.`);
    this.emitState();
    this.kick();
    return true;
  }

  // Zugriffsregel pro Aktion prüfen (getrennt von "requires", das den
  // Spielzustand prüft). "everyone" (Standard) braucht keine Twitch-Abfrage. Ein anonymer Cheer
  // (userId null) kann keine Rolle nachweisen und erfüllt darum nie eine engere Regel. Rollendaten
  // werden pro Zuschauer zwischengespeichert (ACCESS_CACHE_MS), nicht live pro Einlösung abgefragt.
  async checkAccess(action, userId) {
    if (!action.access || action.access === 'everyone') return true;
    if (!userId) return false;
    let entry = this.accessCache.get(userId);
    if (!entry || Date.now() - entry.fetchedAt > real(ACCESS_CACHE_MS)) {
      entry = { fetchedAt: Date.now(), moderator: false, vip: false, subscriber: false };
      try {
        const [moderator, vip, subscriber] = await Promise.all([
          this.twitch.isModerator(userId), this.twitch.isVip(userId), this.twitch.isSubscriber(userId),
        ]);
        Object.assign(entry, { moderator, vip, subscriber });
      } catch (e) {
        logger.warn(`Rollenabfrage für Zugriffsregel fehlgeschlagen (${userId}): ${e.message}`);
      }
      this.accessCache.set(userId, entry);
    }
    return !!entry[action.access];
  }

  emitState() {
    if (this._pending) return;
    this._pending = true;
    setTimeout(() => { this._pending = false; if (!this.closed) this.emit('state'); }, 30).unref(); // nach dem Beenden ist die DB zu
  }

  fx(type, data = {}) { this.emit('fx', { type, ...data }); }

  announceChaosDeath(user, title) {
    if (this.cfg.stats?.announceChaosDeath && user && title) this.sendChat(chatText(this.cfg, 'chaosDeath', user, title));
  }

  // ---------- Chat ----------
  // Ein Fehlschlag beim Senden (z. B. Scope fehlt, Twitch kurz nicht erreichbar) darf nie den
  // laufenden Betrieb stören - deshalb hier bewusst gefangen statt durchgereicht, wie schon beim
  // Status-Update einer Einlösung an Twitch.
  // always: Antwort auf einen Befehl (!wie, !cc …) - kommt auch ohne eingeschaltete Chat-Ansagen.
  sendChat(text, always = false) {
    if (!always && !this.cfg.chat?.enabled) return;
    this.twitch.sendChatMessage(text).catch((e) => logger.warn(`Chat-Nachricht konnte nicht gesendet werden: ${e.message}`));
  }

  replyChat(text) { this.sendChat(text, true); }

  // Eingebaute Bremse: Mindest-Abklingzeit zwischen zwei Antworten auf
  // DENSELBEN Befehl (statisch oder der eingebaute Statistik-Befehl), damit viele gleichzeitige
  // Auslösungen den Chat nicht mit identischen Antworten zuspammen.
  chatCooldownOk(trigger) {
    const now = Date.now();
    const last = this.chatCooldowns.get(trigger) || 0;
    if (now - last < real((this.cfg.chat?.cooldownSec || 0) * 1000)) return false;
    this.chatCooldowns.set(trigger, now);
    return true;
  }

  // Zuschauer-Statistik aus ChaosCore-eigenen Daten - Daten, die kein
  // anderer Chatbot kennen kann, das ist der eigentliche Alleinstellungs-Teil dieser Funktion.
  statsReply(userId, userName) {
    const loc = chatLocale(this.cfg);
    const { total, chaos } = this.db.viewerStats(userId);
    if (!total) return CHAT_TEXT.statsNone[loc](userName);
    const favId = this.db.favoriteAction(userId);
    const fav = favId && (this.actions.byId.get(favId)?.title || this.bitsActions?.byId?.get(favId)?.title);
    return CHAT_TEXT.stats[loc](userName, total, chaos, fav || null);
  }

  // Eigene, statische Befehle: Text-Trigger -> fester Text, ohne Logik/Variablen/Moderationsrechte
  // (bewusste Abgrenzung zu Nightbot & Co.). Nur das erste Wort
  // der Nachricht zählt als Trigger (ein Befehl mitten im Satz soll nicht versehentlich feuern).
  onChatMessage(ev) {
    const text = String(ev.message?.text || '').trim();
    if (!text) return;
    // Chaos-Parlament: eine Stimme pro Zuschauer, die letzte zählt. Braucht nur das Chat-Abo, keine Chat-Antworten.
    const vm = this.vote && Date.now() < this.vote.until && VOTE_RE.exec(text);
    if (vm) {
      const i = Number(vm[1]) - 1;
      if (i < this.vote.options.length) { this.vote.votes.set(String(ev.chatter_user_id || ev.chatter_user_login || text), i); this.emitState(); }
      return;
    }
    // Automatische Befehle (!wie, !effekte, !effekt, !figur, !akte) und Moderatorbefehle (!cc …), engine-commands.js
    if (text.startsWith('!') && this.handleAutoCommand(ev, text)) return;
    // "!fail" zählt einen Fail - nur Moderatoren und der Streamer selbst.
    // Funktioniert auch, wenn die Chat-Antworten aus sind (Lesen braucht nur das Chat-Abo).
    if (this.stats && this.cfg.stats?.failCommand && text.toLowerCase().split(/\s+/, 1)[0] === FAIL_TRIGGER) {
      const badges = (ev.badges || []).map((b) => b.set_id);
      const allowed = badges.includes('moderator') || badges.includes('broadcaster') || String(ev.chatter_user_id) === String(this.cfg.twitch?.userId);
      if (!allowed) return;
      const r = this.stats.addFail('chat', ev.chatter_user_name || ev.chatter_user_login || null);
      if (r.ok && this.cfg.chat?.enabled) this.sendChat(CHAT_TEXT.failCounted[chatLocale(this.cfg)](this.stats.totals().fails));
      return;
    }
    // "!chronik": die Überlebens-Chronik erscheint im Spiel (Zomboid); mit Chat-Antworten auch im Chat
    if (['!chronik', '!chronicle'].includes(text.toLowerCase().split(/\s+/, 1)[0]) && this.gameLink) {
      const r = this.showChronicle({ by: ev.chatter_user_name || ev.chatter_user_login || '' });
      if (r.ok && this.cfg.chat?.enabled) this.sendChat(`📜 ${r.text}`);
      return;
    }
    if (!this.cfg.chat?.enabled) return;
    const userName = ev.chatter_user_name || ev.chatter_user_login || 'jemand';
    const userId = ev.chatter_user_id;
    const trigger = text.toLowerCase().split(/\s+/, 1)[0];
    if (trigger === CHAT_STATS_TRIGGER) {
      if (this.chatCooldownOk(trigger)) this.sendChat(this.statsReply(userId, userName));
      return;
    }
    if (trigger === '!bits' && this.bitsMenuOn()) {
      if (this.chatCooldownOk(trigger)) this.sendChat(menuChatText(this.cfg.bitsMenu, chatLocale(this.cfg), this.allActionsById()));
      return;
    }
    const cmd = this.cfg.chat.commands.find((c) => c.enabled && c.trigger === trigger);
    if (cmd && this.chatCooldownOk(trigger)) this.sendChat(cmd.response);
  }

  // ---------- Einlösungen ----------
  async onRedemption(ev) {
    if (ev.status && ev.status !== 'unfulfilled') return;
    const actionId = this.rewardMap[ev.reward?.id];
    const action = actionId && this.actions.byId.get(actionId);
    if (!action) {
      logger.info(`Einlösung "${ev.reward?.title}" gehört nicht zu diesem Programm und wird ignoriert.`);
      return;
    }
    const cat = withOverrides(action, this.actions.categories[action.category]);
    const item = {
      redemptionId: ev.id, rewardId: ev.reward.id, userId: ev.user_id,
      user: clean(ev.user_name || ev.user_login, 40) || 'Unbekannt',
      action, cat, queuedAt: Date.now(), test: null,
    };
    const dbId = this.db.record({
      redemptionId: ev.id, userId: item.userId, userName: item.user, rewardId: item.rewardId,
      actionId: action.id, category: action.category, cost: Number(ev.reward.cost) || action.cost,
    });
    if (dbId === null) return; // doppelt zugestellt
    item.dbId = dbId;

    if (this.isBlocked(item.userId)) return this.reject(item, 'Zuschauer ist gesperrt');
    this.yieldIdle();
    if (!action.enabled) return this.reject(item, 'Aktion ist deaktiviert');
    if (this.held?.has(`points:${action.id}`)) return this.reject(item, 'Effekt ist pausiert (Test fehlgeschlagen)');
    if (this.paused) return this.reject(item, 'ChaosCore ist gerade pausiert');
    if (!(await this.checkAccess(action, item.userId))) return this.reject(item, accessDeniedReason(action.access));
    if (this.db.userCount(item.userId, action.category) >= cat.perUser) return this.reject(item, 'Limit pro Zuschauer erreicht');
    if (Date.now() < (this.cool.get(coolKey(action)) || 0)) return this.reject(item, 'Cooldown läuft noch');

    // "Clip das!": läuft sofort neben der Warteschlange, ohne Tasten.
    if (action.effect?.dynamic === 'clip') return this.runViewerClip(item);

    // schnelle Spur für reine Overlay-Meldungen - braucht keine
    // Warteschlangen-Länge, blockiert nichts und wartet auf nichts.
    if (isOverlayOnly(action)) {
      this.db.set(dbId, 'queued');
      this.lastActivityAt = Date.now();
      logger.info(`${item.user} löst "${action.title}" aus (schnelle Spur).`);
      this.emitState();
      this.runFast(item).catch((e) => logger.error(`Schnelle Spur fehlgeschlagen: ${e.stack || e.message}`));
      return;
    }

    if (this.queue.length >= this.cfg.engine.maxQueue) {
      const waitSec = this.cfg.engine.queueWaitSec || 0;
      if (!waitSec || !(await this.waitForQueueSlot(real(waitSec * 1000)))) {
        return this.reject(item, waitSec ? 'Warteschlange war zu lange voll' : 'Warteschlange ist voll');
      }
      // Während des Wartens auf einen Platz kann pausiert oder beendet worden sein
      if (this.closed) return;
      if (this.paused) return this.reject(item, 'ChaosCore ist gerade pausiert');
    }

    this.db.set(dbId, 'queued');
    this.queue.push(item);
    this.lastActivityAt = Date.now(); // echte Einlösung setzt den Auto-Lebendig-Ruhe-Timer zurück
    logger.info(`${item.user} löst "${action.title}" aus (Queue: ${this.queue.length}).`);
    this.emitState();
    this.kick();
  }

  // Testlauf eines noch nicht gespeicherten Effekts aus dem Editor (schon geprüft, siehe server.js).
  enqueueTestAction(action, { dry = true } = {}) {
    if (this.queue.length >= this.cfg.engine.maxQueue) throw new Error('Warteschlange ist voll');
    const cat = this.actions.categories[action.category] || Object.values(this.actions.categories)[0];
    this.queue.push({ user: 'TEST', action: { ...action, enabled: true }, cat, queuedAt: Date.now(), test: { dry } });
    this.emitState();
    this.kick();
  }

  // Testlauf aus dem Dashboard. dry = nur Overlay, keine Tasten. Sucht in Kanalpunkte- UND Bits-Aktionen.
  enqueueTest(actionId, { dry = true } = {}) {
    let action = this.actions.byId.get(actionId);
    let cat = action && this.actions.categories[action.category];
    if (!action && this.bitsActions) {
      action = this.bitsActions.byId.get(actionId);
      cat = action && this.bitsActions.categories[action.category];
    }
    if (!action) throw new Error('Unbekannte Aktion');
    if (this.queue.length >= this.cfg.engine.maxQueue) throw new Error('Warteschlange ist voll');
    this.queue.push({ user: 'TEST', action, cat, queuedAt: Date.now(), test: { dry } });
    this.emitState();
    this.kick();
  }

  // ---------- Simulation (Dashboard) ----------
  // Ein ausgedachter Zuschauer löst eine Kanalpunkte-Belohnung aus oder cheert Bits - mit denselben Regeln
  // wie echt: Bits-Leiter nach Betrag, Cooldown, Warteschlange, Spielzustand, Overlay mit Namen, Ablehnung mit
  // Grund, Effekt-Clip. Nicht dabei: Statistik/Saison, Bits-Guthaben, Twitch-Einlösungsstatus, Chat-Meldungen,
  // Zugriffsregeln (Sub/VIP). dry: ohne Spiel - der Effekt wird nur angezeigt, nichts im Spiel ausgelöst.
  // check: Stream-Check - nach der Quittung nicht die volle Effektdauer abwarten
  // target - was die Probe berühren darf. Ohne Angabe nur die Vorschau:
  //   preview   zeigt, was liefe; löst nichts aus und reiht nichts ein
  //   overlay   läuft im Overlay, ohne Spiel und ohne Spuren (noTrace)
  //   simworld  läuft zusätzlich in der simulierten Welt (pz-sim.js); nur, solange der Simulator an ist
  //   game      läuft im echten Spiel, wie bei einem Zuschauer (Abklingzeit, Community-Ziel) - nie bei Twitch
  async simulate({ kind = 'points', actionId = '', bits = 0, user = '', target = 'preview', ignoreCooldown = false, message = '', check = false } = {}) {
    if (!SIM_TARGETS.includes(target)) throw new Error('Unbekanntes Ziel für den Testlauf');
    const dry = target === 'preview' || target === 'overlay';
    if (target === 'simworld' && !this.gameLink?.sim) throw new Error('Die simulierte Welt läuft nicht. Starte zuerst den Simulator.');
    if (target === 'game' && this.gameLink?.sim) throw new Error('Der Simulator läuft, das echte Spiel ist nicht verbunden.');
    const name = clean(user, 40) || 'Testzuschauer';
    let action, cat, menuItem = null;
    if (kind === 'bits' && !actionId && this.bitsMenuOn()) {
      // Bits-Menü an: auch die Simulation läuft über das Menü, wie ein echter Cheer
      bits = Math.floor(Number(bits));
      if (!(bits > 0) || bits > 1000000) throw new Error('Bitte einen Bits-Betrag angeben');
      const plan = planCheer(this.cfg.bitsMenu, bits, message, Math.random, this.allActionsById());
      const b = plan.blocks[0];
      if (plan.blocked) throw new Error(bitsBlockText({ blocked: plan.blocked, wanted: this.menuWanted(plan.wanted) }, bits, this.cfg.server?.locale));
      if (!b) throw new Error(plan.pot ? `${bits} Bits gehen in den Gemeinschaftstopf` : 'Kein Stichwort aus dem Bits-Menü');
      menuItem = this.makeMenuItem({ userId: null, user: name, key: b.key, units: b.units, unit: b.unit, seq: b.seq, bits });
      ({ action, cat } = menuItem);
    } else if (kind === 'bits' && actionId) {
      action = this.bitsActions?.byId.get(String(actionId));
      if (!action) throw new Error('Unbekannte Bits-Stufe');
      bits = action.cost;
      cat = withOverrides(action, this.bitsActions.categories[action.category]);
    } else if (kind === 'bits') {
      bits = Math.floor(Number(bits));
      if (!(bits > 0) || bits > 1000000) throw new Error('Bitte einen Bits-Betrag angeben');
      const list = (this.bitsActions?.list || []).filter((a) => a.enabled && !this.held?.has(`bits:${a.id}`));
      const picked = this.resolveCheer(bits, message);
      if (picked.blocked) throw new Error(bitsBlockText(picked, bits, this.cfg.server?.locale));
      action = picked.action;
      if (!action) throw new Error(list.length ? `${bits} Bits erreichen keine Stufe (kleinste: ${Math.min(...list.map((a) => a.cost))} Bits)` : 'Keine Bits-Stufe eingeschaltet');
      cat = withOverrides(action, this.bitsActions.categories[action.category]);
    } else {
      action = this.actions?.byId.get(String(actionId));
      if (!action) throw new Error('Unbekannte Belohnung');
      if (!action.enabled) throw new Error(`"${action.title}" ist ausgeschaltet`);
      cat = withOverrides(action, this.actions.categories[action.category]);
      bits = 0;
    }
    if (action.effect?.dynamic === 'clip') throw new Error('"Clip das!" lässt sich nicht simulieren (braucht einen echten Twitch-Clip)');
    const item = { userId: null, user: name, action, cat, queuedAt: Date.now(), test: null, sim: true, simDry: dry, target, bits, check: !!check, ...(menuItem ? { bitsMenu: menuItem.bitsMenu } : {}) };
    const cools = !ignoreCooldown && !isGolden(action) && Date.now() < (this.cool.get(coolKey(action)) || 0);
    const out = { title: action.title, actionId: action.id, bits, target, plan: this.planFor(action) };
    if (target === 'preview') {
      const ready = this.evaluate(action);
      const now = this.paused ? 'ChaosCore ist gerade pausiert' : cools ? 'Cooldown läuft noch' : this.queue.length >= this.cfg.engine.maxQueue ? 'Warteschlange ist voll' : null;
      return { ...out, queued: false, preview: true, wouldReject: now, waits: !now && ready !== 'ok' };
    }
    const op = this.trackStart(item, { title: action.title, user: name, target });
    out.op = op.id;
    logger.info(`Simulation${dry ? ' (nur Overlay)' : target === 'simworld' ? ' (simulierte Welt)' : ''}: ${name} ${bits ? `cheert ${bits} Bits ->` : 'löst'} "${action.title}"${bits ? '' : ' aus'}.`);
    const no = async (reason) => { await this.reject(item, reason); this.emitState(); return { ...out, queued: false, reason }; };
    if (this.paused) return no('ChaosCore ist gerade pausiert');
    if (cools) return no('Cooldown läuft noch');
    if (target === 'game') this.lastActivityAt = Date.now();
    if (isGolden(action)) {
      this.goldenEffect(item);
      this.fx('alert', { user: item.user, title: action.title, dir: action.direction || null, flavor: action.flavor, sound: action.sound || null, color: cat.color, bits, fast: true, sim: true });
      await this.finish(item);
      this.emitState();
      return { ...out, queued: true, position: 0 };
    }
    if (isOverlayOnly(action)) {
      this.emitState();
      this.runFast(item).catch((e) => logger.error(`Schnelle Spur fehlgeschlagen: ${e.stack || e.message}`));
      return { ...out, queued: true, position: 0 };
    }
    if (this.queue.length >= this.cfg.engine.maxQueue) return no('Warteschlange ist voll');
    this.queue.push(item);
    this.emitState();
    this.kick();
    return { ...out, queued: true, position: this.queue.length };
  }

  // Was ein Effekt im Spiel tun würde (für Vorschau und Simulation). Bei Mod-Spielen der Baustein mit
  // den Werten, die nach dem Balance-Modell wirklich an die Mod gehen.
  // Vorschau: was an die Mod ginge (mit Stärke und Balance). Kombi: alle Schritte, Pool: alle Möglichkeiten.
  planFor(action) {
    const eff = action.effect || {};
    const one = (g) => ({ cmd: g.cmd, label: PZ_BLOCKS[g.cmd]?.label || g.cmd, args: withBalance(g.cmd, applyStrength(g.cmd, g.args || {}, eff.strength), this.cfg.pz?.balance, { mercy: this.cfg.pz?.mercy !== false }) });
    if (eff.game) return { ...one(eff.game), durationMs: eff.durationMs ?? 3000 };
    if (eff.combo) return { cmd: 'combo', label: eff.combo.map((c) => c.label || PZ_BLOCKS[c.game.cmd]?.label).join(' → '), args: {}, steps: eff.combo.map((c) => ({ ...one(c.game), ...(c.if ? { if: c.if, else: c.else ? one(c.else.game) : null } : {}) })), durationMs: eff.durationMs ?? 3000 };
    if (eff.pool) return { cmd: 'pool', label: eff.pool.map((c) => c.label || PZ_BLOCKS[c.game.cmd]?.label).join(' | '), args: {}, steps: eff.pool.map((c) => one(c.game)), durationMs: eff.durationMs ?? 3000 };
    if (eff.shield) return { cmd: 'shield', label: 'Schutzengel', args: { minutes: eff.shield.minutes }, durationMs: eff.durationMs ?? 3000 };
    return null;
  }

  // Hardcore: Streamer bricht ein laufendes Todesurteil / einen echten Biss ab (begrenzt pro Stream)
  abortHardcore() {
    const hc = this.hardcoreCountdown;
    if (!hc) return { ok: false, error: 'Gerade läuft kein Hardcore-Countdown.' };
    const max = this.cfg.pz?.hardcore?.abortPerStream ?? 1;
    if ((this.hardcoreAborts || 0) >= max) return { ok: false, error: max ? `Abbruch schon ${max}× in diesem Stream genutzt.` : 'Abbrechen ist ausgeschaltet.' };
    this.hardcoreAborts = (this.hardcoreAborts || 0) + 1;
    hc.aborted = true;
    return { ok: true, left: max - this.hardcoreAborts };
  }
  resetStreamLimits() { this.hardcoreAborts = 0; }

  async reject(item, reason, status = 'refunded', { manual = false, silent = false } = {}) {
    logger.warn(`${item.user}: "${item.action.title}" nicht ausgeführt (${reason}).`);
    this.track(item, 'rejected', { reason });
    if (item.dbId) this.db.set(item.dbId, status, { reason, finished: Date.now() });
    if (item.dbId && item.gameSent) this.db.game?.(item.dbId, 'failed', reason);
    if (item.creditId) this.keepCredit(item, reason, manual, silent);
    if (!item.test && !item.system) { // system: von ChaosCore selbst ausgelöst (Chaos-Overload), keine Twitch-Einlösung dahinter
      if (this.cfg.engine.autoRefund && !item.bits && !item.bitsMenu && !item.sim) await this.setStatus(item, 'CANCELED');
      this.fx('rejected', { user: item.user, title: item.action.title, reason, bits: isBitsItem(item) });
    }
  }

  // Letzte erledigte Einlösungen (auch nach einem Neustart), neueste zuerst
  loadHistory() {
    return this.db.recentDone(10).map((r) => {
      const a = this.actions.byId.get(r.actionId);
      return a ? { user: r.user, title: a.title, color: this.actions.categories[a.category]?.color, ts: r.ts } : null;
    }).filter(Boolean);
  }

  // ---------- Prüfung des Spielzustands ----------
  // Spielmodus gesperrt (z. B. Competitive mit fremden Mitspielern)? Gibt den Modus zurück oder null.
  blockedMode() {
    const lock = this.cfg.modeLock;
    const mode = this.gsi.get().mode;
    return lock?.enabled && mode && lock.blocked.includes(mode) ? mode : null;
  }

  evaluate(action) {
    if (this.gameLink) {
      // Mod-Spiel: bereit, wenn die Mod sich meldet, die Figur lebt und das Spiel nicht pausiert ist
      const s = this.gameLink.status();
      return s.connected && s.alive && !s.paused ? 'ok' : 'wait';
    }
    const req = action.requires || ['live'];
    const g = this.gsi.get();
    if (this.blockedMode()) return 'blocked';
    if (!g.connected) {
      if (this.cfg.game.requireGameState) return 'wait';
      if (req.some((r) => ['grenade', 'primary', 'flash'].includes(r))) return 'needs_gsi';
      return 'ok';
    }
    if (req.includes('live') && !g.live) return 'wait';
    if (req.includes('primary') && !g.primary) return 'wait';
    if (req.includes('grenade') && !g.grenades.length) return 'wait';
    if (req.includes('flash') && !g.grenades.includes('weapon_flashbang')) return 'wait';
    return 'ok';
  }

  // ---------- Warteschlange ----------
  kick() {
    // Neue Einträge sofort einsortieren (Bits-Vorrang), nicht erst beim nächsten Durchlauf der Warteliste:
    // sonst zeigen Dashboard und Overlay kurz eine Reihenfolge, die so nie laufen wird.
    this.arrange();
    this.loop().catch((e) => {
      logger.error(`Queue-Fehler: ${e.stack || e.message}`);
      // Nicht stehen bleiben: nach einem unerwarteten Fehler läuft die Warteliste weiter.
      if (!this.closed) setTimeout(() => this.kick(), 1000).unref?.();
    });
  }

  async loop() {
    if (this.looping) return;
    this.looping = true;
    try {
      while (this.queue.length && !this.closed) {
        if (this.paused) { await sleep(300); continue; }
        this.arrange();
        const item = this.queue[0];
        const ready = await this.waitReady(item);
        if (ready === 'removed') continue;
        this.queue.shift();
        const stale = item.rescue ? this.staleRescue(item) : null;
        if (stale) {
          logger.info(`Rettung „${item.action.title}“ entfällt (${{ expired: 'zu lange gewartet', figure: 'gehört zu einer anderen Figur', resolved: 'die Lage hat sich schon gelöst' }[stale]}).`);
          this.emit('rescue_dropped', { reason: stale, item });
          this.emitState();
          continue;
        }
        if (ready !== 'ok') {
          await this.reject(item, ready === 'needs_gsi' ? 'Braucht die CS2-Verbindung (GSI)' : ready === 'blocked' ? `Effekte sind im Spielmodus „${this.blockedMode() || ''}“ aus` : 'Kein passender Spielmoment', 'refunded');
          this.emitState();
          continue;
        }
        const changed = this.changedReason(item);
        if (changed) { await this.reject(item, changed, 'refunded', { manual: true }); this.emitState(); continue; }
        await this.execute(item);
      }
    } finally { this.looping = false; }
  }

  // Kurz vor der Ausführung noch einmal prüfen: Hat sich seit der Einlösung etwas geändert, läuft der Effekt nicht
  // (und nie ein anderer dafür). Der Grund steht im Verlauf; Punkte gehen zurück, Bits bleiben als Guthaben.
  changedReason(item) {
    if (item.system || item.test || item.sim || item.bitsMenu) return null;
    const bits = isBitsItem(item);
    const list = bits ? this.bitsActions : this.actions;
    if (!list?.byId) return null;
    const a = list.byId.get(item.action.id);
    if (!a) return 'Effekt gehört nicht mehr zum aktiven Spiel oder wurde gelöscht';
    if (!a.enabled) return 'Effekt wurde seit der Einlösung ausgeschaltet';
    if (this.held?.has(`${bits ? 'bits' : 'points'}:${a.id}`)) return 'Effekt wurde seit der Einlösung pausiert';
    return null;
  }

  async waitReady(item) {
    // Bits-Menü: bezahlte Zeit wartet bis zu 10 Minuten auf die nächste laufende Runde.
    let deadline = Date.now() + real(item.bitsMenu ? 600000 : this.cfg.engine.holdTimeoutSec * 1000);
    for (;;) {
      this.arrange();
      if (this.queue[0] !== item || this.closed) return 'removed';
      if (item.rescue && this.staleRescue(item)) return 'stale';
      // Pause gilt auch für einen Effekt, der schon auf seinen Spielmoment wartet: Er startet erst
      // nach dem Fortsetzen. Die Pause zählt nicht gegen seine Wartezeit (sonst Erstattung nur wegen der Pause).
      if (this.paused) { const t = Date.now(); await sleep(300); deadline += Date.now() - t; continue; }
      let r = item.test || item.simDry ? 'ok' : this.evaluate(item.action);
      if (r === 'ok' && item.bitsMenu && Date.now() < (this.cool.get(`bm:${item.bitsMenu.key}`) || 0)) r = 'wait'; // Cooldown des Menüpunkts
      if (r === 'ok' || r === 'needs_gsi' || r === 'blocked') return r;
      if (Date.now() > deadline) return 'timeout';
      await sleep(500);
    }
  }

  // statt bei voller Warteschlange sofort zu erstatten, optional bis zu
  // "ms" auf einen freien Platz warten (Streamer-Einstellung, Standard 0 = altes Verhalten).
  async waitForQueueSlot(ms) {
    const deadline = Date.now() + ms;
    while (this.queue.length >= this.cfg.engine.maxQueue) {
      if (this.closed) return false;
      if (Date.now() > deadline) return false;
      await sleep(500);
    }
    return true;
  }

  // die "schnelle Spur" für reine Overlay-Meldungen ohne Tastendruck -
  // läuft unabhängig von this.queue/this.current, wartet also nie auf einen laufenden echten
  // Spiel-Effekt und blockiert ihn auch nicht. Darf deshalb NICHT this.current verwenden (das
  // würde einen parallel laufenden echten Effekt mitten in seiner Tasten-Ausführung überschreiben).
  async runFast(item) {
    const { action, cat } = item;
    const eff = action.effect || {};
    item.startedAt = Date.now();
    if (item.dbId) this.db.set(item.dbId, 'running', { started: item.startedAt });
    try {
      if (eff.overlay) {
        const choice = pick(eff.options);
        this.fx('route', { options: eff.options, pick: choice, ms: eff.displayMs });
        this.emitState();
        await sleep(eff.displayMs);
      } else {
        this.fx('alert', { user: item.user, title: action.title, dir: action.direction || null, flavor: action.flavor, sound: action.sound || null, color: cat.color, test: !!item.test, sim: !!item.sim, fast: true });
        this.emitState();
      }
    } catch (e) {
      logger.error(`Schnelle Spur "${action.id}" fehlgeschlagen: ${e.message}`);
      await this.reject(item, e.message || 'Effekt fehlgeschlagen', 'failed');
      return;
    }
    if (this.closed) return; // Verbleib klärt der nächste Start
    await this.finish(item);
    this.fx('effect_end', {});
    this.emitState();
  }

  // ---------- Ausführung ----------
  async execute(item) {
    const bm = item.bitsMenu;
    if (bm) {
      const locale = chatLocale(this.cfg);
      bm.unit ??= 'minute'; bm.key ??= bm.id; bm.kind ??= 'template';
      if (bm.kind === 'action') {
        const src = this.allActionsById().get(bm.id);
        if (!src) { await this.reject(item, 'Der Effekt aus dem Bits-Menü gibt es nicht mehr', 'failed', { manual: true }); this.emitState(); return; }
        item.action = { ...src, title: bm.minutes > 1 ? `${src.title} · ${bm.part + 1}/${bm.minutes}` : src.title, flavor: src.flavor || (locale === 'en' ? 'bought with Bits' : 'mit Bits gekauft') };
      } else if (bm.unit === 'minute') {
        // Abschnitt von höchstens einer Minute; der Rest kommt danach wieder vorne in die Warteliste.
        bm.chunkMs = Math.min(bm.remainingMs, CHUNK_MS);
        const a = menuAction(bm.id, bm.chunkMs, bm.minutes, locale, { part: bm.part, seq: bm.seq });
        if (bm.seq) a.title = `${a.title}: ${templateTitle(bm.seq[bm.part] || bm.seq.at(-1), locale)}`;
        const left = Math.ceil(bm.remainingMs / 1000);
        a.title = bm.part === 0 ? `${a.title} · ${bm.minutes} ${locale === 'en' ? 'min' : 'Min.'}`
          : `${a.title} · ${locale === 'en' ? 'still' : 'noch'} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        item.action = a;
      } else {
        const a = menuAction(bm.id, CHUNK_MS, bm.minutes, locale, { unit: bm.unit, part: bm.part, seq: bm.seq });
        if (bm.minutes > 1) a.title = `${a.title} · ${bm.unit === 'round' ? (locale === 'en' ? 'round' : 'Runde') : ''} ${bm.part + 1}/${bm.minutes}`.replace('  ', ' ');
        item.action = a;
      }
    }
    const { action, cat } = item;
    const now = Date.now();
    this.current = { item, title: action.title, user: item.user, color: cat.color, flavor: action.flavor, startedAt: now, endsAt: null, untilStop: false, handle: null };
    item.startedAt ??= now;
    if (item.dbId) this.db.set(item.dbId, 'running', { started: now });
    // Bits bekommen einen größeren Auftritt - der Betrag nur beim ersten Abschnitt eines Kaufs.
    this.fx('alert', { user: item.user, title: action.title, dir: action.direction || null, flavor: action.flavor, sound: action.sound || null, color: cat.color, test: !!item.test, sim: !!item.sim,
      bits: isBitsItem(item) ? (bm?.part > 0 ? -1 : (item.bits || 0)) : 0, community: item.user === 'Community' && !item.userId });
    // System-Aktionen (Experte) hängen an echten Auslösungen durch Zuschauer - nicht an Tests oder
    // ChaosCore-eigenen Effekten, und bei mehrteiligen Bits-Käufen nur am ersten Abschnitt.
    this.track(item, 'running');
    if (!item.test && !item.system && !noTrace(item) && !(bm?.part > 0)) this.emit('started', { actionId: bm ? bm.id : action.id, user: item.user, title: action.title });
    this.emitState();
    if (!(bm?.part > 0)) this.factionSoften(item); // Helfer gegen Chaos: Chaos-Effekt eine Stufe sanfter
    if (item.test && !item.test.dry) { // echter Test: Zeit zum Wechseln ins Spiel
      this.fx('countdown', { seconds: 5 });
      await sleep(5000);
    }

    // Session Stats: Effekte mit echten Spiel-Eingaben merken, damit ein Tod währenddessen (oder kurz
    // danach) dem Zuschauer zugeordnet werden kann. Dashboard-Tests (trocken oder echt) zählen nicht - nur echte Auslösungen.
    const statFx = this.stats && !item.test && !item.sim
      ? this.stats.effectStart({ userId: item.userId, user: item.user, actionId: action.id, title: action.title, system: !!item.system }) : null;
    let res;
    const runStart = Date.now();
    // Bits-Menü nach Minuten: Rest laufend sichern - nach einem Absturz wird nur die nicht gelaufene Zeit gutgeschrieben
    const keepRest = bm?.unit === 'minute' && item.creditId ? setInterval(() => {
      if (!this.closed && item.creditId) this.db.creditRemaining(item.creditId, Math.max(0, bm.remainingMs - Math.min(bm.chunkMs, (Date.now() - runStart) / TIME_SCALE)));
    }, real(5000)) : null;
    try { res = bm?.id === 'challenge' && bm.kind === 'template' ? await this.runChallenge(item) : await this.runAction(item, action); }
    catch (e) { logger.error(`Effekt "${action.id}" fehlgeschlagen: ${e.message}`); res = { ok: false, reason: e.message }; }
    finally { clearInterval(keepRest); }
    if (this.closed) return; // Programm wird beendet: der Verbleib wird beim nächsten Start geklärt (engine-ledger.js)
    if (statFx) this.stats.effectEnd(statFx);
    const wasPanic = this.current?.panicked;
    const stopReason = this.current?.stopReason || null;
    this.current = null;

    if (bm && bm.unit !== 'minute') {
      // Runden / einmalig: eine Einheit ist verbraucht, wenn der Effekt regulär zu Ende lief
      // (Runde vorbei oder Tod zählt als gespielte Runde). Unterbrochen (Menü, Fokus) = nochmal.
      const counted = res.ok && !wasPanic && (stopReason === null || stopReason === 'Runde vorbei' || stopReason === 'Spieler gestorben');
      if (counted) bm.remaining--;
      if (wasPanic || !res.ok || stopReason === 'Übersprungen') {
        if (stopReason === 'Übersprungen' && !wasPanic && res.ok && bm.remaining > 0) { await this.reject(item, 'Vom Streamer übersprungen', 'refunded', { manual: true }); this.fx('effect_end', {}); this.emitState(); await sleep(1200); return; }
      } else if (bm.remaining > 0) {
        bm.part++;
        if (item.creditId) this.db.creditRemaining(item.creditId, bm.remaining);
        item.gameSent = item.gameOk = false; if (item.dbId) this.db.game?.(item.dbId, null); // nächste Einheit: eigener Ausgang
        this.queue.unshift(item);
        this.fx('effect_end', {});
        this.emitState();
        await sleep(1200);
        return;
      }
    } else if (bm && (wasPanic || !res.ok || stopReason === 'Übersprungen')) {
      // Abgebrochen: gelaufene Zeit abziehen, der Rest wird unten als Guthaben gespeichert.
      bm.remainingMs = Math.max(0, bm.remainingMs - Math.min(bm.chunkMs, (Date.now() - runStart) / TIME_SCALE));
      if (stopReason === 'Übersprungen' && !wasPanic && res.ok) {
        if (bm.remainingMs >= 2000) { await this.reject(item, 'Vom Streamer übersprungen', 'refunded', { manual: true }); this.fx('effect_end', {}); this.emitState(); await sleep(1200); return; }
      }
    } else if (bm) {
      // Unterbrochen (Tod, Rundenende, Menü): nur die tatsächlich gelaufene Zeit abziehen.
      const used = stopReason ? Math.min(bm.chunkMs, (Date.now() - runStart) / TIME_SCALE) : bm.chunkMs;
      bm.remainingMs = Math.max(0, bm.remainingMs - used);
      bm.part++;
      if (bm.remainingMs >= 2000) {
        if (item.creditId) this.db.creditRemaining(item.creditId, bm.remainingMs);
        this.queue.unshift(item);
        logger.info(`Bits-Menü: ${item.user} hat noch ${Math.round(bm.remainingMs / 1000)} s "${action.title}" gut.`);
        this.fx('effect_end', {});
        this.emitState();
        await sleep(1200);
        return;
      }
    }

    // Not-Aus nach der Quittung: Der Effekt ist im Spiel angekommen, also erledigt (nicht zusätzlich erstattet)
    if (wasPanic && item.gameOk && !bm) { this.db.event(item.dbId, 'panic', 'nach der Bestätigung'); await this.finish(item); }
    else if (res.unclear && !item.test && !item.sim && !item.system) await this.holdUnclear(item, res.reason);
    else if (wasPanic) await this.reject(item, 'Not-Aus ausgelöst', 'failed', { manual: true });
    else if (!res.ok) await this.reject(item, res.reason || 'Effekt fehlgeschlagen', 'failed');
    else {
      await this.finish(item);
      // für automatische Effekt-Clips (highlights.js: effectClip)
      if (!item.test && !item.system) this.emit('effect_done', { quiet: noTrace(item), user: item.user, title: action.title, bits: isBitsItem(item) ? (item.bits || 0) : 0, cost: action.cost || 0, startedAt: runStart, endedAt: Date.now() });
    }
    if (noTrace(item)) { /* Probe zählt nicht für die Reihenfolge */ } else if (isBitsItem(item)) this.bitsStreak++;
    else if (!item.system && !item.test) this.bitsStreak = 0;
    this.fx('effect_end', {});
    this.emitState();
    await sleep(1200); // kurze Atempause zwischen Effekten
  }

  async finish(item) {
    const { action, cat } = item;
    this.track(item, 'done');
    if (noTrace(item)) return; // folgenlos: keine Abklingzeit, kein Community-Ziel, kein Verlauf
    if (!isGolden(action) && !item.rescue && !item.auto) this.cool.set(coolKey(action), Date.now() + real(cat.cooldownSec * 1000));
    const bmItem = item.bitsMenu && [...this.cfg.bitsMenu.items, ...this.cfg.bitsMenu.custom.map((c) => ({ ...c, id: `act:${c.actionId}` }))].find((x) => x.id === item.bitsMenu.key);
    if (bmItem?.cooldownSec) this.cool.set(`bm:${item.bitsMenu.key}`, Date.now() + real(bmItem.cooldownSec * 1000));
    // system-Effekte (ChaosCore-Overload, Auto-Lebendig) zählen
    // bewusst NICHT fürs Community-Ziel: sonst könnte eine fest konfigurierte Schwellen-Aktion, deren
    // eigene Kategorie-Chaos-Menge die Schwelle selbst schon erreicht/überschreitet, sich durch ihre
    // eigene Auslösung immer wieder selbst neu auslösen (Endlosschleife). Proben ohne Spiel zählen nie
    // (oben): sonst könnte ein erreichtes Ziel aus einem Trockentest einen echten Effekt im Spiel starten.
    const weight = item.bitsMenu ? item.bitsMenu.minutes : 1; // Bits-Menü: jede gekaufte Minute zählt
    if (!item.system && action.effect?.dynamic !== 'clip') this.goalContribute(item, cat.chaos * weight, !!item.bits || !!item.bitsMenu);
    if (item.test || item.system) return; // system: ChaosCore-Effekt, keine Einlösung/Zuschauer zum Verbuchen
    if (item.sim) { // Simulation: im Overlay wie echt, aber keine Statistik, kein Twitch, kein Chat
      this.history.unshift({ user: item.user, title: action.title, color: cat.color, ts: Date.now() });
      this.history.length = Math.min(this.history.length, 10);
      return;
    }
    if (item.creditId) { this.db.creditDelete(item.creditId); item.creditId = null; this.refreshCredits(); }
    if (item.gameSent) this.db.game?.(item.dbId, item.missed?.length ? 'partial' : 'ok', this.partialText(item));
    this.db.set(item.dbId, 'done', { finished: Date.now() });
    // Moment-Wertung (moments.js): wie stark reagiert der Chat in der Minute ab dem Effekt?
    this.moments?.track({ redId: item.dbId, sessionId: this.db.session(), actionId: action.id, startTs: item.startedAt });
    this.factionCount(item);
    this.checkMilestone(action);
    if (item.userId) { // anonyme Cheers und der Gemeinschaftstopf haben keinen Zuschauer
      this.db.addViewer(item.userId, item.user, cat.chaos * weight);
      this.db.addSeasonViewer(item.userId, item.user, cat.chaos * weight);
    }
    this.season = this.computeSeason();
    const before = { today: this.hallToday[0]?.name, all: this.hall[0]?.name };
    this.hall = this.db.hall(5);
    this.hallToday = this.db.hallToday(5);
    this.announceLeader(before);
    // "ChaosCore meldet sich selbst im Chat" bei eigenen Ereignissen -
    // nur für echte, von einem Zuschauer ausgelöste Effekte (die obige Prüfung auf item.test/
    // item.system hat test/system-Fälle schon vorher verlassen), nicht für Dashboard-Testläufe.
    if (this.cfg.chat?.announceEffect) this.sendChat(chatText(this.cfg, 'effect', item.user, action.title));
    this.history.unshift({ user: item.user, title: action.title, color: cat.color, ts: Date.now() });
    this.history.length = Math.min(this.history.length, 10);
    if (!item.bits && !item.bitsMenu) await this.setStatus(item, 'FULFILLED');
    if (this.closed) return;
    this.contractHave = this.db.distinctViewers();
    const key = `contract_${this.db.session()}`;
    if (this.contractHave >= this.cfg.contract.distinctViewers && !this.db.kvGet(key)) {
      this.db.kvSet(key, true);
      this.fx('contract', { have: this.contractHave });
      logger.info('Daily Contract abgeschlossen.');
    }
  }

  async runAction(item, action) {
    const eff = action.effect || {};
    if (eff.dynamic === 'curse') return this.runCurse(item);
    if (eff.dynamic === 'parliament') return this.runParliament(item);
    if (GOLDEN.has(eff.dynamic)) { this.goldenEffect(item); this.current.endsAt = Date.now() + real(3000); this.emitState(); await sleep(3000); return { ok: true }; }
    // Szene (Vorwarnung, Nachwirkung, Aufräumen) - nicht bei Bits-Menü-Abschnitten, die sonst jede Minute neu warnen würden
    if (action.scene && !item.bitsMenu) return this.runScene(item, action);
    return this.runBody(item, action);
  }

  // part: 'main' (zählt einmal), 'after' (Nachwirkung), 'cleanup' (Aufräumen) - Szenen-Teile werden getrennt protokolliert
  async runBody(item, action, part = 'main') {
    const eff = action.effect || {};
    if (isModEffect(eff)) return this.runGame(item, eff, action, part);
    if (eff.overlay) {
      const choice = pick(eff.options);
      this.current.endsAt = Date.now() + real(eff.displayMs);
      this.fx('route', { options: eff.options, pick: choice, ms: eff.displayMs });
      this.emitState();
      await sleep(eff.displayMs);
      return { ok: true };
    }
    let steps = eff.variants ? pick(eff.variants) : eff.steps; // "zufällig einer": bei jeder Einlösung neu gewählt
    if (eff.dynamic === 'utility' || eff.dynamic === 'flash') return this.runThrow(eff.dynamic, item);
    if (!steps || !steps.length) { this.emitState(); return { ok: true }; } // reine Overlay-Meldung ohne Spiel-Effekt (z. B. eigene Belohnung)
    return this.runSteps(item, steps);
  }

  // Baustein über die Spiel-Mod ausführen. Danach bleibt der Effekt durationMs lang "aktiv" (Overlay,
  // Abstand zum nächsten Effekt, Effekt-Clip). Abgelehnt (Gnadenregel, Budget, Gegenstand fehlt, keine
  // Antwort) = nicht ausgeführt: Punkte zurück bzw. Bits als Guthaben, wie bei jedem anderen Fehlschlag.
  // Teilerfolg in einem Satz: was ankam und was ausfiel (Kombi-Schritte, Nachwirkung, Aufräumen)
  partialText(item) {
    if (!item.missed?.length) return null;
    const en = this.cfg.server.locale === 'en';
    return `${(item.arrived || [item.action.title]).join(', ')} ${en ? 'arrived' : 'angekommen'}, ${item.missed.join(', ')} ${en ? 'did not' : 'ausgefallen'}`;
  }

  async runGame(item, eff, action = item.action, part = 'main') {
    if (!this.gameLink && !isDry(item)) return { ok: false, reason: 'Die Spiel-Mod ist nicht verbunden' };
    // Simulator: nur Tests und Probe-Einlösungen laufen dort - echte Zuschauer bekommen Punkte/Bits zurück
    if (this.gameLink?.sim && !item.test && !item.sim && !isDry(item)) return { ok: false, reason: 'Simulator läuft – das echte Spiel ist nicht verbunden' };
    const cur = this.current;
    let stop = false;
    cur.handle = { stop: () => { stop = true; }, hardStop: () => { stop = true; } };
    const gameName = getProfile(this.cfg.game.profile).name;
    const harm = item.action.direction === 'harm' && part === 'main'; // Schutzengel prüft nur den Hauptteil
    // Schutzengel: läuft nur in ChaosCore - der nächste Chaos-Effekt im Zeitfenster prallt ab
    if (eff.shield && noTrace(item)) this.fx('shield', { user: item.user, minutes: eff.shield.minutes });
    else if (eff.shield) {
      this.shield = { user: item.user, until: Date.now() + eff.shield.minutes * 60000 };
      this.fx('shield', { user: item.user, minutes: eff.shield.minutes });
      logger.info(`Schutzengel von ${item.user} für ${eff.shield.minutes} Min.`);
    } else if (harm && !item.test && !noTrace(item) && this.shield && Date.now() < this.shield.until) {
      const by = this.shield.user;
      this.shield = null;
      this.fx('shield_block', { user: item.user, by, title: item.action.title });
      return { ok: false, reason: `abgewehrt – Schutzengel von ${by}` };
    }
    // Zwischen Einreihen und Start kann die Welt gewechselt haben: ein Test für die simulierte Welt trifft nie das echte Spiel und umgekehrt
    if (item.target === 'simworld' && !this.gameLink?.sim) return { ok: false, reason: 'Die simulierte Welt läuft nicht mehr' };
    const st = this.gameLink?.status?.() || {};
    if (!eff.shield && !isDry(item)) {
      const why = whenProblem(eff.when, st, this.cfg.server.locale);
      if (why) return { ok: false, reason: `Bedingung: ${why}` };
    }
    // Schritte: ein Baustein, eine Kombi (nacheinander) oder ein gezogener aus dem Pool
    let steps = [];
    if (eff.game) steps = [{ game: eff.game }];
    else if (eff.combo) steps = eff.combo;
    else if (eff.pool) { const p = pickPool(eff.pool); steps = [p]; item.poolPick = p.label || PZ_BLOCKS[p.game.cmd]?.label; this.fx('pool_pick', { user: item.user, title: item.action.title, pick: item.poolPick }); }
    for (const [i, stp] of steps.entries()) {
      if (stop || cur.aborted) break;
      let g = stp.game;
      if (i > 0 && stp.waitMs) { const until = Date.now() + real(stp.waitMs); while (Date.now() < until && !stop && !cur.aborted) await sleep(100); if (stop || cur.aborted) break; }
      // Wenn-dann (ab Schritt 2): mit dem Zustand von jetzt, nicht dem beim Einlösen. Trocken: immer der Dann-Zweig.
      if (stp.if && !isDry(item)) {
        const m = stepIfMet(stp.if, this.gameLink?.status?.() || {});
        if (!m.ok) {
          const why = `${describeStepIf(stp.if, this.cfg.server.locale)}${m.unknown ? ' (Wert unbekannt)' : ''}`;
          if (!stp.else) { this.db.event(item.dbId, 'game_skipped', `${g.cmd} (${i + 1}/${steps.length}): nicht ${why}`); logger.info(`${item.action.title}, Schritt ${i + 1} entfällt: nicht ${why}`); continue; }
          logger.info(`${item.action.title}, Schritt ${i + 1}: nicht ${why} – stattdessen ${PZ_BLOCKS[stp.else.game.cmd]?.label || stp.else.game.cmd}`);
          g = stp.else.game;
        }
      }
      let args = withBalance(g.cmd, applyStrength(g.cmd, g.args || {}, this.effStrength(item, eff)), this.cfg.pz?.balance, { mercy: this.cfg.pz?.mercy !== false });
      if (PZ_BLOCKS[g.cmd]?.hardcore) {
        const hc = this.cfg.pz?.hardcore || {};
        if (!hc.enabled) return { ok: false, reason: 'Hardcore ist ausgeschaltet' };
        if (!isBitsItem(item) && !item.test) return { ok: false, reason: 'Hardcore gibt es nur für Bits' };
        if (!item.test && (item.bits || item.paidBits || 0) < hc.minBits) return { ok: false, reason: `Hardcore erst ab ${hc.minBits} Bits` };
        // Countdown im Overlay - der Streamer kann (begrenzt) abbrechen
        const secs = isDry(item) ? 2 : (hc.countdownSec || 15);
        const c = { aborted: false };
        this.hardcoreCountdown = c;
        this.fx('hardcore_countdown', { user: item.user, title: item.action.title, seconds: secs });
        cur.endsAt = Date.now() + real(secs * 1000); this.emitState();
        const until = Date.now() + real(secs * 1000);
        while (Date.now() < until && !c.aborted && !cur.aborted) await sleep(100);
        this.hardcoreCountdown = null;
        if (c.aborted || cur.aborted) { this.fx('hardcore_aborted', { user: item.user, title: item.action.title }); return { ok: false, reason: 'vom Streamer abgebrochen' }; }
        args = { ...args, allow: true };
      }
      if (isDry(item)) { logger.info(`Trocken - an ${gameName} ginge: ${PZ_BLOCKS[g.cmd]?.label || g.cmd} ${JSON.stringify(args)}`); continue; }
      const vBlock = versionBlocks(g.cmd, st.gameVersion);
      if (vBlock) {
        if (i === 0) return { ok: false, reason: vBlock };
        logger.warn(`${item.action.title}, Schritt ${i + 1}: ${vBlock}`); (item.missed ||= []).push(stp.label || PZ_BLOCKS[g.cmd]?.label || g.cmd); continue;
      }
      if (!modSupports(g.cmd, { blocks: st.blocks, version: st.mod })) {
        const why = 'Die installierte Mod kann diesen Baustein noch nicht – im Dashboard „Neu installieren“';
        if (i === 0) return { ok: false, reason: why };
        logger.warn(`${item.action.title}, Schritt ${i + 1}: ${why}`); (item.missed ||= []).push(stp.label || PZ_BLOCKS[g.cmd]?.label || g.cmd); continue;
      }
      this.gameSent(item);
      const label = stp.label || PZ_BLOCKS[g.cmd]?.label || g.cmd;
      const r = await this.gameLink.run(g.cmd, args, item.user, { meta: { redemptionId: item.redemptionId || this.db.ledger?.(item.dbId)?.redemptionId, redId: item.dbId || null, user: item.user, title: item.action.title, part, step: i } });
      this.db.event(item.dbId, r.ok ? 'game_ok' : 'game_failed', `${g.cmd}${steps.length > 1 ? ` (${i + 1}/${steps.length})` : ''}${r.ok ? (r.info && Object.keys(r.info).length ? ` ${JSON.stringify(r.info)}` : '') : `: ${r.err || r.msg || '?'}`}`);
      // für die Statistik (Simulationen zählen dort nicht)
      this.emit('game_result', { user: item.user, action, main: item.action, part, redId: item.dbId || null, step: g, stepIndex: i, system: !!item.system, rescue: item.rescue ? { figure: item.figure } : null, ok: r.ok, err: r.err || null, info: r.info || {}, sim: !!item.sim, test: !!item.test, bits: isBitsItem(item) ? (item.bits || 0) : 0 });
      if (!r.ok) {
        const reason = PZ_REASONS[r.err] || r.msg || 'Effekt fehlgeschlagen';
        if (i > 0) (item.missed ||= []).push(label);
        // Keine Antwort heißt nicht "nicht gelaufen": der Hauptteil wird dann ein Klärungsfall statt einer Erstattung
        if (i === 0) return { ok: false, reason: r.err === 'timeout' ? 'Das Spiel hat nicht bestätigt – Ausgang unklar' : reason, unclear: r.err === 'timeout' };
        logger.warn(`${item.action.title}, Schritt ${i + 1} abgelehnt: ${reason}`); continue;
      }
      item.gameOk = true;
      if (part === 'main') this.track(item, 'confirmed', { info: r.info || {} });
      (item.arrived ||= []).push(label);
      if (part === 'main' && item.dbId) this.db.game?.(item.dbId, 'ok');
      // Quittung der Mod mit dem, was wirklich passiert ist (z. B. gespawnte Zombies, Gegenstände, neuer Wert) -
      // im Protokoll nachprüfbar gegen die Vorschau ("an das Spiel geht").
      logger.info(`${gameName} bestätigt "${item.action.title}"${steps.length > 1 ? ` (Schritt ${i + 1})` : ''} für ${item.user}: ${JSON.stringify(r.info || {})}`);
      this.lastGameResult = { title: item.action.title, user: item.user, info: r.info || {}, at: Date.now() };
    }
    const ms = Math.min(eff.durationMs ?? 3000, isDry(item) ? 1500 : item.check ? 800 : 600000);
    cur.endsAt = Date.now() + real(ms);
    this.emitState();
    const until = Date.now() + real(ms);
    while (Date.now() < until && !stop && !cur.aborted) await sleep(Math.min(200, Math.max(10, (until - Date.now()) / TIME_SCALE)));
    return { ok: true };
  }

  // Wartet, bis die gewünschte Granate wirklich in der Hand ist (laut GSI). name=null: irgendeine Granate.
  async waitHolding(name, ms) {
    const until = Date.now() + Math.max(real(ms), 400);
    while (Date.now() < until) {
      if (this.current?.aborted) return false;
      const g = this.gsi.get();
      if (g.activeType === 'Grenade' && (!name || g.activeName === name)) return true;
      await new Promise((r) => setTimeout(r, 40));
    }
    return false;
  }

  async runSteps(item, steps) {
    // compile() ist derselbe Weg wie bei der Validierung (steps.js) - inklusive aller Grenzen.
    const { lines, est } = compile(steps, this.cfg.keys, { critical: this.cfg.input?.criticalKeys || [] });
    logger.info(`Sende: ${lines.join(' ; ')}`);
    const cur = this.current;
    const roundMs = this.cfg.engine.roundMaxSec * 1000;
    cur.untilStop = est.untilStop;
    cur.endsAt = est.untilStop ? null : Date.now() + real(est.ms);
    this.emitState();

    let handle;
    if (isDry(item)) {
      let stop;
      const stopped = new Promise((r) => { stop = r; });
      const ms = est.untilStop ? 6000 : est.ms;
      handle = { stop, hardStop: stop, done: Promise.race([sleep(ms), stopped]).then(() => ({ ok: true })) };
    } else {
      // Harte, zentrale Obergrenze für einen Lauf (steps.js: LIMITS.maxRunMs) - greift auch dann,
      // wenn engine.roundMaxSec lokal sehr hoch eingestellt wurde. Mit den Standardwerten (125 s
      // Rundenlänge) ändert sich nichts.
      this.gameSent(item);
      handle = this.bridge.run(lines, Math.min(est.untilStop ? roundMs + 2000 : est.ms + 4000, LIMITS.maxRunMs));
    }
    cur.handle = handle;
    const guard = est.untilStop ? setTimeout(() => handle.stop(), real(Math.min(roundMs, LIMITS.maxRunMs - 2000))) : null;
    try { return await handle.done; } finally { clearTimeout(guard); }
  }

  stopCurrent(reason, opts = {}) {
    if (!this.current?.handle) return;
    this.current.aborted = true;
    this.current.stopReason = reason;
    logger.info(`Effekt beendet (${reason}).`);
    this.current.handle.stop(opts);
  }

  // Not-Aus: alles stoppen, Queue erstatten, pausieren
  async panic(reason = 'Not-Aus') {
    logger.warn(`${reason}!`);
    this.paused = true;
    this.vote = null; // laufende Abstimmung endet sofort
    const waiting = this.queue.splice(0, this.queue.length);
    if (this.current) {
      this.current.panicked = true;
      this.current.aborted = true;
      this.current.handle?.hardStop?.();
    }
    this.bridge.panicAll();
    this.bridge.restore?.();
    // Mod-Spiele: laufende Wellen (Letzte Chance) im Spiel beenden - bereits erschienene Zombies bleiben
    if (this.gameLink) this.gameLink.run('stop', {}, '', { timeoutMs: 3000 }).then((r) => { if (r.ok) logger.info(`Not-Aus im Spiel: ${JSON.stringify(r.info || {})}`); });
    for (const it of waiting) await this.reject(it, reason, 'refunded', { manual: true });
    this.fx('panic', {});
    this.emitState();
  }

  async clearQueue() {
    // Alles, was noch wartet. Der laufende Effekt steht schon nicht mehr in der Warteliste (loop()
    // nimmt ihn vor execute() heraus); wartet loop() gerade in waitReady() auf queue[0], merkt es
    // dort, dass der Eintrag weg ist ('removed'), und führt ihn nicht aus.
    const waiting = this.queue.splice(0, this.queue.length);
    for (const it of waiting) await this.reject(it, 'Queue geleert', 'refunded', { manual: true });
    this.emitState();
  }

  setPaused(p) {
    this.paused = !!p;
    logger.info(p ? 'ChaosCore pausiert.' : 'ChaosCore läuft wieder.');
    this.emitState();
    if (!p) this.kick();
  }

  skipCurrent() { this.stopCurrent('Übersprungen'); }

  // Einen wartenden Effekt aus der Warteliste nehmen (Mini-Ansicht/Dashboard). Der Zuschauer
  // bekommt seine Punkte zurück wie beim Leeren der Warteliste.
  async removeQueued(qid) {
    const i = this.queue.findIndex((it) => it.qid === Number(qid));
    if (i < 0) return false;
    const [it] = this.queue.splice(i, 1);
    await this.reject(it, 'Vom Streamer aus der Warteliste genommen', 'refunded', { manual: true });
    this.emitState();
    return true;
  }

  // Nach dem Löschen eines Zuschauers: alle zwischengespeicherten Listen neu lesen.
  refreshViewerCaches() {
    this.hall = this.db.hall(5);
    this.hallToday = this.db.hallToday(5);
    this.history = this.loadHistory();
    this.season = this.computeSeason();
    this.contractHave = this.db.distinctViewers();
    this.credits = this.db.creditList();
    this.stats?.changed();
    this.emitState();
  }

  // ---------- Bits-Vorrang ----------
  // Bringt die Warteliste in die Reihenfolge, in der sie laufen wird - so zeigen Overlay und
  // Mini-Ansicht ehrlich, wer als Nächstes dran ist. Fortsetzungen eines laufenden Bits-Effekts
  // bleiben vorne. Danach: Bits vor Kanalpunkten, außer der Kanalpunkte-Schutz greift.
  arrange() {
    // Eine gültige Rettung steht vor allem anderen, auch vor Bits und der Fortsetzung eines Bits-Kaufs (außer der Streamer will es anders)
    const first = this.cfg.pz?.rescue?.bitsFirst ? [] : this.queue.filter((i) => i.rescue);
    if (first.length && first.some((it, i) => this.queue[i] !== it)) { const others = this.queue.filter((i) => !i.rescue); this.queue.splice(0, this.queue.length, ...first, ...others); this.emitState(); }
    const p = this.cfg.bitsPriority;
    if (!p?.enabled || this.queue.length < 2) return;
    const rest = this.queue.slice(first.length);
    const out = [...first];
    while (rest.length && rest[0].bitsMenu?.part > 0) out.push(rest.shift()); // Fortsetzung läuft weiter
    let streak = this.bitsStreak;
    const now = Date.now();
    while (rest.length) {
      const pts = rest.findIndex((i) => !isBitsItem(i));
      const bit = rest.findIndex((i) => isBitsItem(i));
      const overdue = rest.findIndex((i) => !isBitsItem(i) && now - i.queuedAt >= real(p.maxWaitSec * 1000));
      let idx;
      if (bit < 0) idx = 0;
      else if (pts < 0) idx = bit;
      else if (overdue >= 0) idx = overdue;
      else if (streak >= p.maxInRow) idx = pts;
      else idx = bit;
      const [it] = rest.splice(idx, 1);
      streak = isBitsItem(it) ? streak + 1 : (it.system || it.test ? streak : 0);
      out.push(it);
    }
    if (out.some((it, i) => it !== this.queue[i])) { this.queue.splice(0, this.queue.length, ...out); this.emitState(); }
  }

  // ---------- Bits-Guthaben ----------
  refreshCredits() { if (!this.closed) { this.credits = this.db.creditList(); this.emitState(); } }

  close() {
    this.moments?.close();
    this.closed = true;
    clearInterval(this.creditTick);
    clearInterval(this.decay);
    clearInterval(this.seasonTick);
    clearInterval(this.idleTick);
    clearInterval(this.statusTick);
  }
}

// Methodengruppen aus eigenen Dateien (Getter wie "pot" bleiben Getter).
for (const part of [EngineBits, EngineGoals, EngineSpecials, EngineScenes, EngineFactions, EngineCommands, EngineLedger, EngineTrack, EngineIdle]) {
  for (const [key, desc] of Object.entries(Object.getOwnPropertyDescriptors(part.prototype))) {
    if (key !== 'constructor') Object.defineProperty(Engine.prototype, key, desc);
  }
}
