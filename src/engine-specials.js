// Teil der Engine (src/engine.js): Besondere Effekte: Granaten-Wurf, Zuschauer-Clip, goldener Kill, Parlament (Abstimmung) und Fluch.
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
import { pick, sleep } from './util.js';
import { grenadeBindKey, grenadeKey } from './cs2.js';
import * as logger from './log.js';
import { hasGameEffect } from './validate.js';
import { CHAT_TEXT, PARLIAMENT_DEFAULT, chatLocale, isDry, noTrace, real } from './engine-shared.js';

export class EngineSpecials {
  // Granate sicher auswählen und erst dann werfen. Es wird nie mit einer falschen Waffe geklickt.
  //  utility: die nächste Granate im Inventar (Slot-Taste, danach die einzelnen Granaten-Tasten)
  //  flash:   die Blendgranate (deine Taste, Standard 7, danach unser eigener Bind)
  async runThrow(kind, item) {
    const g = this.gsi.get();
    const keys = this.cfg.keys;
    const verify = g.connected && !isDry(item);
    if (g.connected && !g.grenades.length) return { ok: false, reason: 'Keine Granate im Inventar' };
    if (g.connected && kind === 'flash' && !g.grenades.includes('weapon_flashbang')) return { ok: false, reason: 'Keine Blendgranate im Inventar' };
    const want = kind === 'flash' ? 'weapon_flashbang' : null;
    const tries = kind === 'flash'
      ? [keys.flash, grenadeBindKey('weapon_flashbang', keys)]
      : [keys.grenades, ...(g.connected ? g.grenades.flatMap((n) => [grenadeKey(n, keys), grenadeBindKey(n, keys)]) : [grenadeBindKey('weapon_flashbang', keys)])];
    let holding = !verify;
    for (const key of [...new Set(tries.filter(Boolean))]) {
      const sel = await this.runSteps(item, [`press ${key}`, 'wait 450']);
      if (!sel.ok || this.current?.aborted) return sel.ok ? { ok: true } : sel;
      if (!verify) { holding = true; break; }
      if (await this.waitHolding(want, 900)) { holding = true; break; }
    }
    if (!holding) return { ok: false, reason: 'Granate konnte nicht gewählt werden' };
    if (this.current?.aborted) return { ok: true };
    // GSI meldet die Granate schon als "aktiv", während CS2 sie noch aus dem Inventar zieht
    // (Equip-Animation). Ein Klick in dieser Phase wird vom Spiel verschluckt - kurz warten,
    // bis die Granate wirklich wurfbereit ist, bevor geklickt wird.
    const settle = await this.runSteps(item, ['wait 300']);
    if (!settle.ok || this.current?.aborted) return settle.ok ? { ok: true } : settle;
    return this.runSteps(item, ['click 80', 'wait 700', 'press @lastInv']);
  }

  // ---------- "Clip das!" (Kanalpunkte) ----------
  // this.viewerClip setzt server.js (Highlights). Geht kein Clip, gibt es die Punkte automatisch zurück.
  async runViewerClip(item) {
    const loc = chatLocale(this.cfg);
    this.lastActivityAt = Date.now();
    let r;
    try { r = this.viewerClip ? await this.viewerClip(item.user) : { ok: false, reason: 'Clips sind gerade nicht möglich' }; }
    catch (e) { r = { ok: false, reason: e.message }; }
    if (!r.ok) {
      this.sendChat(CHAT_TEXT.clipRefund[loc](item.user, r.reason));
      return this.reject(item, `Kein Clip möglich: ${r.reason}`);
    }
    if (item.dbId) this.db.set(item.dbId, 'running', { started: Date.now() });
    this.fx('alert', { user: item.user, title: item.action.title, flavor: r.title, color: item.cat.color, fast: true });
    this.sendChat(CHAT_TEXT.clipDone[loc](item.user));
    await this.finish(item);
    this.emitState();
  }

  // ---------- Goldene Bits-Momente (2.0) ----------
  saveGolden() { try { this.db.kvSet?.('golden_pending', this.golden); } catch (e) { logger.warn(`Goldene Momente nicht gespeichert: ${e.message}`); } }

  goldenEffect(item) {
    const kind = item.action.effect.dynamic;
    const loc = chatLocale(this.cfg);
    const user = item.user;
    const test = !!item.test || !!item.sim; // Probe: nur zeigen, nichts merken
    if (kind === 'goldenFrame') { this.fx('golden', { kind: 'frame', user, ms: test ? 10000 : 60000, test }); return; }
    if (test) { this.fx('golden', { kind: kind === 'goldenKill' ? 'kill' : 'round', user, round: this.gsi.get().round || 1, test }); return; }
    if (kind === 'goldenKill') {
      this.golden.push({ kind: 'kill', user, at: Date.now() });
      this.saveGolden();
      this.fx('golden', { kind: 'kill_pending', user });
      this.sendChat(CHAT_TEXT.goldenKillPending[loc](user));
      return;
    }
    // Rundentaufe: läuft gerade eine noch ungetaufte Runde, gilt sie für diese - sonst für die nächste.
    const g = this.gsi.get();
    if (g.connected && g.roundLive && g.round != null && this.roundName?.round !== g.round && !this.golden.some((x) => x.kind === 'round')) {
      this.nameRound(user, g);
    } else {
      this.golden.push({ kind: 'round', user, at: Date.now() });
      this.saveGolden();
      this.fx('golden', { kind: 'round_pending', user });
      this.sendChat(CHAT_TEXT.roundPending[loc](user));
    }
  }

  nameRound(user, g) {
    this.roundName = { round: g.round, map: g.map || null, user };
    this.fx('golden', { kind: 'round', user, round: g.round });
    this.sendChat(CHAT_TEXT.roundNamed[chatLocale(this.cfg)](user, g.round));
    this.emitState();
  }

  // Kill gezählt (eigener Spieler, gleiche Karte, Zähler gestiegen) bzw. neue Runde begonnen.
  onGoldenGsi(now) {
    const p = this._goldenPrev;
    this._goldenPrev = { kills: now.kills ?? null, round: now.round ?? null, map: now.map ?? null };
    if (!now.connected || !now.mine) return;
    if (now.kills != null && p.kills != null && now.map === p.map && now.kills > p.kills) {
      const i = this.golden.findIndex((x) => x.kind === 'kill');
      if (i >= 0) {
        const [gk] = this.golden.splice(i, 1);
        this.saveGolden();
        this.fx('golden', { kind: 'kill', user: gk.user });
        this.sendChat(CHAT_TEXT.goldenKill[chatLocale(this.cfg)](gk.user));
        this.emit('golden', { kind: 'kill', user: gk.user });
        this.emitState();
      }
    }
    const newRound = now.round != null && (now.round !== p.round || now.map !== p.map);
    if (newRound) {
      const i = this.golden.findIndex((x) => x.kind === 'round');
      if (i >= 0) { const [gr] = this.golden.splice(i, 1); this.saveGolden(); this.nameRound(gr.user, now); }
      else if (this.roundName && (this.roundName.round !== now.round || this.roundName.map !== now.map)) { this.roundName = null; this.emitState(); }
    }
  }

  voteCounts() {
    if (!this.vote) return [];
    const c = this.vote.options.map(() => 0);
    for (const i of this.vote.votes.values()) c[i]++;
    return c;
  }

  // Chaos-Parlament: der Chat stimmt ab, der Gewinner läuft. Gleichstand = der erste Vorschlag - kein Zufall.
  async runParliament(item) {
    const ids = (this.cfg.bitsGolden?.parliament || PARLIAMENT_DEFAULT);
    const opts = ids.map((id) => this.actions.byId.get(id)).filter((a) => a && a.enabled && hasGameEffect(a)).slice(0, 3);
    if (!opts.length) return { ok: false, reason: 'Keine Effekte für das Parlament eingeschaltet' };
    const ms = item.test || noTrace(item) ? 8000 : 30000;
    const say = (t) => { if (!item.test && !item.sim) this.sendChat(t); };
    const titles = opts.map((a) => a.title);
    this.vote = { options: opts.map((a) => a.id), titles, votes: new Map(), until: Date.now() + real(ms) };
    this.current.endsAt = this.vote.until;
    this.fx('vote', { user: item.user, titles, ms });
    say(CHAT_TEXT.voteOpen[chatLocale(this.cfg)](titles, Math.round(ms / 1000)));
    this.emitState();
    await sleep(ms);
    if (!this.vote || this.current?.aborted) { this.vote = null; this.emitState(); return { ok: true }; } // Not-Aus/Abbruch während der Abstimmung
    const counts = this.voteCounts();
    const w = counts.indexOf(Math.max(...counts));
    this.vote = null;
    const win = opts[w];
    this.fx('vote_end', { titles, counts, winner: win.title });
    say(CHAT_TEXT.voteResult[chatLocale(this.cfg)](win.title, counts[w]));
    Object.assign(this.current, { title: `${item.action.title}: ${win.title}`, flavor: win.flavor });
    this.emitState();
    await sleep(1500);
    return this.runBody(item, win);
  }

  async runCurse(item) {
    const pool = (this.actions.curse.pool || []).map((id) => this.actions.byId.get(id)).filter((a) => a && a.enabled);
    const eligible = pool.filter((a) => item.test || isDry(item) || this.evaluate(a) === 'ok');
    if (!eligible.length) return { ok: false, reason: 'Keine passende Challenge verfügbar' };
    // Bits: kein Zufall (Twitch-Regeln) - immer die erste passende Challenge, ohne Glücksrad.
    const paid = !!(item.bits || item.bitsMenu || item.action?.category === 'bits');
    const win = paid ? eligible[0] : pick(eligible);
    if (!paid) {
      this.fx('wheel', { options: pool.map((a) => a.title), winner: win.title, ms: 5200 });
      await sleep(5600);
    }
    Object.assign(this.current, { title: `Fluch: ${win.title}`, flavor: win.flavor });
    this.fx('alert', { user: item.user, title: win.title, flavor: win.flavor, color: item.cat.color, sub: true });
    this.emitState();
    return this.runBody(item, win);
  }

  // Überlebens-Chronik im Spiel (Zomboid): eine Zeile über der Figur - wer geholfen, wer geschadet hat.
  // Anlässe: voller Spieltag geschafft (force), Knopf im Dashboard (force), "!chronik" im Chat (60 s Pause).
  showChronicle({ by = '', days = null, force = false } = {}) {
    const loc = chatLocale(this.cfg);
    if (!this.gameLink || !this.chronicleText) return { ok: false, reason: loc === 'en' ? 'The game mod is not connected' : 'Die Spiel-Mod ist nicht verbunden' };
    const st = this.gameLink.status?.() || {};
    if (!st.connected || !st.alive) return { ok: false, reason: loc === 'en' ? 'No living character in the game' : 'Keine lebende Figur im Spiel' };
    if (!force && Date.now() < (this.chronicleAt || 0)) return { ok: false, reason: 'cooldown' };
    this.chronicleAt = Date.now() + real(60000);
    const text = this.chronicleText({ days });
    this.gameLink.run('message', { text, good: true }, by || 'ChaosCore', { timeoutMs: 5000 }).catch(() => {});
    logger.info(`Chronik im Spiel: ${text}`);
    return { ok: true, text };
  }
}
