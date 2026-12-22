// Teil der Engine (src/engine.js): automatische Chatbefehle und Moderatorbefehle.
//   !wie, !effekte [gruppe] [seite], !effekt <Name>  - Antworten im Chat (immer, solange der Bereich an ist)
//   !figur, !akte                                     - Karte im Overlay (geht auch ohne Chat-Antworten)
//   !cc pause|weiter|banner|reset|moment|status       - Moderatoren (Stufe "standard")
//   !cc erstatten <name>|sperren <name>|entsperren <name> - Moderatoren (Stufe "erweitert")
// Den Not-Aus gibt es nie per Chat: der bleibt beim Streamer. Jede Mod-Aktion landet im Protokoll und im Cockpit.
// Die Methoden werden in Engine.prototype eingemischt und laufen mit derselben Instanz (this).
import * as logger from './log.js';
import { legendText } from './world-events.js';
import { chatLocale, coolKey } from './engine-shared.js';
import { featureOn } from './features.js';
import { AUTO_COMMANDS, MAX, effectGroups, effectText, effectsText, findEffect, howText, matchCommand, modAllowed, parseModCommand } from './chat-commands.js';
import { getProfile } from './games/index.js';
import { setViewerBlocked } from './config.js';
import { VIEWER_STYLE_OPTIONS } from './overlay-extras.js';

const isModEv = (ev, cfg) => {
  const b = (ev.badges || []).map((x) => x.set_id);
  return b.includes('moderator') || b.includes('broadcaster') || String(ev.chatter_user_id) === String(cfg.twitch?.userId);
};

export class EngineCommands {
  // Namen der automatischen Befehle in der aktuellen Sprache (für Hinweise in Antworten)
  commandNames() {
    const loc = chatLocale(this.cfg);
    const c = this.cfg.commands || {};
    return Object.fromEntries(Object.entries(AUTO_COMMANDS).map(([k, d]) => [k, c.names?.[k] || d[loc === 'en' ? 'en' : 'de']]));
  }

  // Effekte für Chat-Antworten: nur, was gerade wirklich geht, Bits mit der genauen Eingabe (viewerBits)
  viewerGroups() { return effectGroups((this.actions?.list || []).filter((a) => !this.held?.has(`points:${a.id}`)), this.viewerBits()); }

  // true = Nachricht wurde als automatischer Befehl oder Mod-Befehl behandelt
  handleAutoCommand(ev, text) {
    const parts = text.split(/\s+/);
    const trigger = parts[0].toLowerCase();
    const user = ev.chatter_user_name || ev.chatter_user_login || '';
    if (trigger === '!cc') return this.handleModCommand(ev, text, user);
    if (['!look', '!farbe', '!color'].includes(trigger)) return this.handleViewerStyle(ev, trigger, parts.slice(1), user);
    if (!featureOn(this.cfg, 'autoCommands')) return false;
    const kind = matchCommand(this.cfg.commands, trigger);
    if (!kind) return false;
    const loc = chatLocale(this.cfg);
    const cdOk = () => this.autoCooldownOk(kind);
    if (kind === 'figure' || kind === 'file') {
      // Overlay-Karte: braucht Zomboid-Spielwerte; Abklingzeit gilt für alle zusammen (keine Kartenflut)
      if (!this.gameLink || !featureOn(this.cfg, 'hud') || this.cfg.overlay?.hud?.cards === false) return true;
      if (cdOk()) this.fx('hud_card', { kind: kind === 'figure' ? 'figure' : 'file', user });
      return true;
    }
    // Antworten hängen nur am Bereich „Automatische Chatbefehle“, nicht an den Chat-Ansagen (cfg.chat.enabled):
    // Das Info-Banner wirbt mit diesen Befehlen, also müssen sie ab Werk antworten.
    if (!cdOk()) return true;
    const names = this.commandNames();
    if (kind === 'legend') {
      // Ohne Namen: die eigene Legende; mit Namen (auch @name): die eines anderen
      const who = String(parts[1] || user).replace(/^@/, '').slice(0, 40);
      this.replyChat(this.world ? legendText(this.world.legend(who), loc).slice(0, MAX) : (loc === 'en' ? 'Legends start with the first game session.' : 'Legenden beginnen mit der ersten Spielrunde.'));
      return true;
    }
    if (kind === 'how') this.replyChat(howText(loc, { game: getProfile(this.cfg.game.profile).name, names }));
    else if (kind === 'effects') {
      const text = effectsText(this.viewerGroups(), parts.slice(1), loc, names);
      const url = parts.length < 2 ? this.cfg.viewerPage?.url : ''; // Übersicht: Link zur Zuschauer-Seite anhängen
      this.replyChat(url ? `${text} · ${loc === 'en' ? 'All' : 'Alle'}: ${url}`.slice(0, MAX) : text);
    }
    else if (kind === 'effect') {
      const g = this.viewerGroups();
      const q = parts.slice(1).join(' ');
      const pts = findEffect([...g.help, ...g.harm], q);
      const bits = pts ? null : findEffect(g.bits, q);
      const a = pts || bits;
      if (!q) this.replyChat(loc === 'en' ? `Which one? Example: ${names.effect} ${g.help[0]?.title || 'name'}` : `Welcher? Beispiel: ${names.effect} ${g.help[0]?.title || 'Name'}`);
      else if (!a) this.replyChat(loc === 'en' ? `No effect called "${q.slice(0, 40)}". List: ${names.effects}` : `Keinen Effekt „${q.slice(0, 40)}“ gefunden. Liste: ${names.effects}`);
      else this.replyChat(effectText(a, { loc, bits: !!bits, coolLeftMs: Math.max(0, (this.cool.get(a.coolKey || coolKey(a)) || 0) - Date.now()) }));
    }
    return true;
  }

  autoCooldownOk(kind) {
    const now = Date.now();
    const key = `auto:${kind === 'file' ? 'figure' : kind}`;
    const ms = (this.cfg.commands?.cooldownSec ?? 20) * 1000 * (Number(process.env.UCC_POLL_SCALE) || 1);
    if (now - (this.chatCooldowns.get(key) || 0) < ms) return false;
    this.chatCooldowns.set(key, now);
    return true;
  }

  // ---------- Zuschauer gestalten mit ----------
  // !look ruhig|zomboid, !farbe 1-5: nur vorbereitete Optionen, gilt holdMin Minuten, gemeinsame Abklingzeit.
  viewerStyleState() {
    const v = this.vstyle;
    if (!v || Date.now() > v.until) return null;
    return v;
  }

  handleViewerStyle(ev, trigger, args, user) {
    if (!featureOn(this.cfg, 'viewerStyle')) return false; // abgeschaltet: wie ein normaler (eigener) Befehl behandeln
    const loc = chatLocale(this.cfg);
    const vs = this.cfg.overlay?.viewerStyle || { holdMin: 5, cooldownSec: 60 };
    const w = String(args[0] || '').toLowerCase();
    let patch = null;
    if (trigger === '!look') {
      const look = { ruhig: 'calm', calm: 'calm', zomboid: 'zomboid', spiel: 'zomboid', game: 'zomboid' }[w];
      if (look) patch = { look };
    } else {
      const i = Math.round(Number(w));
      if (i >= 1 && i <= VIEWER_STYLE_OPTIONS.accent.length) patch = { accent: VIEWER_STYLE_OPTIONS.accent[i - 1] };
    }
    if (!patch) {
      if (this.autoCooldownOk('vstyle-help')) this.replyChat(loc === 'en' ? '🎨 Choose: !look calm or !look zomboid · !color 1-5' : '🎨 Zur Wahl: !look ruhig oder !look zomboid · !farbe 1-5');
      return true;
    }
    const now = Date.now();
    const ms = vs.cooldownSec * 1000 * (Number(process.env.UCC_POLL_SCALE) || 1);
    if (now - (this.vstyleAt || 0) < ms) return true; // gemeinsame Abklingzeit: kein Flackern
    this.vstyleAt = now;
    const cur = this.viewerStyleState() || {};
    this.vstyle = { ...cur, ...patch, by: user, until: now + vs.holdMin * 60000 };
    this.emitState();
    this.fx('vstyle', { by: user, ...patch });
    return true;
  }

  // ---------- Moderatoren ----------
  handleModCommand(ev, text, user) {
    if (!featureOn(this.cfg, 'modCommands') || !isModEv(ev, this.cfg)) return true; // Zuschauer: still ignorieren
    const level = this.cfg.commands?.mods?.level || 'standard';
    const cmd = parseModCommand(text);
    const loc = chatLocale(this.cfg);
    const say = (de, en) => this.replyChat(`🛠️ ${loc === 'en' ? en : de}`);
    if (!cmd?.action) { say('Befehle: !cc status, pause, weiter, banner, reset, moment' + (level === 'extended' ? ', erstatten Name, sperren Name, entsperren Name' : ''), 'Commands: !cc status, pause, resume, banner, reset, moment' + (level === 'extended' ? ', refund name, block name, unblock name' : '')); return true; }
    if (!modAllowed(level, cmd.action)) { say('Das ist für Moderatoren nicht freigeschaltet.', 'That is not enabled for moderators.'); return true; }
    const note = (what) => { logger.info(`Moderator ${user}: ${what}`); this.modLog = [{ at: Date.now(), user, what }, ...(this.modLog || [])].slice(0, 30); this.emitState(); };
    const target = String(cmd.args[0] || '').replace(/^@/, '').toLowerCase();
    switch (cmd.action) {
      case 'pause': this.setPaused(true); note('pausiert'); say(`Pausiert von ${user}.`, `Paused by ${user}.`); break;
      case 'resume': this.setPaused(false); note('fortgesetzt'); say(`Läuft wieder (${user}).`, `Running again (${user}).`); break;
      case 'banner': this.fx('info_banner', { by: user }); note('Info-Banner eingeblendet'); break;
      case 'reset': this.vstyle = null; this.fx('overlay_reset', { by: user }); note('Overlay zurückgesetzt'); say('Overlay zurückgesetzt.', 'Overlay reset.'); break;
      case 'moment': this.viewerClip?.(user); note('Moment markiert'); break;
      case 'status': {
        // Lagebild für Moderatoren, die das Dashboard nicht sehen: was läuft, was wartet, pausiert?
        const c = this.current;
        const left = c?.endsAt ? Math.max(0, Math.round((c.endsAt - Date.now()) / 1000)) : null;
        const run = c ? `${c.title} (${c.user || '?'}${left != null ? `, ${left} s` : ''})` : null;
        const waiting = this.queue.filter((it) => !it.system && it !== c?.item).length;
        say(`${this.paused ? 'PAUSIERT · ' : ''}Läuft: ${run || 'nichts'} · Warteschlange: ${waiting}`, `${this.paused ? 'PAUSED · ' : ''}Running: ${run || 'nothing'} · Queue: ${waiting}`);
        break;
      }
      case 'refund': {
        if (!target) { say('Wen? Beispiel: !cc erstatten Name', 'Who? Example: !cc refund name'); break; }
        const from = this.current ? 0 : 1;
        const hit = this.queue.slice(from).filter((it) => !it.system && String(it.user || '').toLowerCase() === target);
        this.queue = this.queue.filter((it, i) => i < from || !hit.includes(it));
        for (const it of hit) this.reject(it, `von Moderator ${user} erstattet`, 'refunded', { manual: true }).catch((e) => logger.warn(`Erstatten fehlgeschlagen: ${e.message}`));
        note(`${hit.length} Einlösung(en) von ${target} erstattet`);
        say(hit.length ? `${hit.length} wartende Einlösung(en) von ${target} erstattet.` : `Von ${target} wartet nichts.`, hit.length ? `Refunded ${hit.length} waiting redemption(s) from ${target}.` : `Nothing waiting from ${target}.`);
        this.emitState();
        break;
      }
      case 'block': case 'unblock': {
        if (!target) { say('Wen? Beispiel: !cc sperren Name', 'Who? Example: !cc block name'); break; }
        const id = this.db.searchViewers(target).find((v) => String(v.name || '').toLowerCase() === target)?.id;
        if (!id) { say(`${target} hat noch nichts eingelöst, ich kenne die ID nicht.`, `${target} has not redeemed anything yet, unknown ID.`); break; }
        try { setViewerBlocked(this.cfg, { id, name: target, blocked: cmd.action === 'block' }); this.refreshViewerCaches?.(); } catch (e) { say(e.message, e.message); break; }
        note(`${target} ${cmd.action === 'block' ? 'gesperrt' : 'entsperrt'}`);
        say(cmd.action === 'block' ? `${target} kann vorerst keine Effekte mehr auslösen.` : `${target} ist wieder frei.`, cmd.action === 'block' ? `${target} can no longer trigger effects for now.` : `${target} is unblocked.`);
        break;
      }
      default: break;
    }
    return true;
  }
}
