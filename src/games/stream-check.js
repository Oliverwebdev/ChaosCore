// Stream-Check: vor dem Stream alle eingeschalteten Effekte nacheinander im Spiel auslösen und zeigen,
// ob jeder wirklich wirkt. Läuft als Simulation (keine Statistik, kein Twitch), wartet aber auf die
// Quittung der Mod. Ergebnis je Effekt:
//   ok      lief im Spiel (mit dem, was die Mod gemeldet hat)
//   guard   eine Schutzregel hat ihn bewusst verhindert (Gnadenregel, Obergrenze, Cooldown, Bedingung) - kein Fehler
//   fail    Problem: Gegenstand fehlt, Mod zu alt, keine Antwort, Fehler im Spiel
// Hardcore-Effekte werden nie mitgeprüft.
// Schutz (Mod ab 1.3.1, Baustein "protect"): Während des Checks ist die Figur unverwundbar; Zombies aus einem
// Prüfschritt verschwinden nach kurzer Zeit wieder, und am Ende räumt die Mod alles weg, was der Check
// geschickt hat (Zombies, Geschenke, Abwurf, Fahrzeug, Feuer) und setzt Werte, Uhrzeit und Leben zurück.
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { modSupports } from './pz-blocks.js';
import { effectRisk } from './pz-effects.js';
import { TIME_SCALE } from '../util.js';

const USER = 'Stream-Check';
// Gespeicherter Teststand je Effekt (überlebt Neustarts). Ändert sich der Effekt, gilt er wieder als ungetestet.
const RESULTS_KEY = 'effectTests';
const HELD_KEY = 'effectTestsHeld';
const WORLD_KEY = 'effectTestsWorld';
const STATUSES = new Set(['ok', 'guard', 'fail']);
export const testKey = (kind, id) => `${kind === 'bits' ? 'bits' : 'points'}:${id}`;
export const effectSig = (a) => createHash('sha1').update(JSON.stringify(a?.effect || null)).digest('hex').slice(0, 12);
const GUARD_ERRS = new Set(['mercy', 'budget', 'busy']);
const GUARD_TEXT = /Gnadenregel|Obergrenze|Cooldown|Bedingung|abgewehrt|nicht möglich|pausiert/i;

export class StreamCheck extends EventEmitter {
  constructor({ engine, logger = console, stepTimeoutMs = 75000, db = null, twitch = null }) {
    super();
    Object.assign(this, { engine, logger, stepTimeoutMs, db, twitch });
    this.results = db?.kvGet?.(RESULTS_KEY, {}) || {};
    this.held = new Set(db?.kvGet?.(HELD_KEY, []) || []);
    this.testWorld = db?.kvGet?.(WORLD_KEY, null) || null;
    engine.held = this.held; // die Engine lehnt pausierte Effekte ab (Kanalpunkte erstattet, Bits-Stufen übersprungen)
    engine.checkRunning = () => this.state.running; // währenddessen keine automatischen Effekte (Community-Ziel, Inaktivität)
    this.state = { running: false, items: [], startedAt: null, finishedAt: null, protect: null };
    this.showMs = 2500 * TIME_SCALE; // so lange bleiben Zombies eines Prüfschritts sichtbar, bevor sie verschwinden
  }

  // Liste der zu prüfenden Effekte: eingeschaltete Kanalpunkte zuerst Hilfe, dann Chaos; danach Bits.
  // only: 'all' | 'open' (ungetestet, geändert oder fehlerhaft) | 'failed' | Liste von Schlüsseln "points:id"
  plan(kinds = ['points', 'bits'], only = 'all') {
    const e = this.engine;
    const want = (a, kind) => {
      if (only === 'all' || !only) return true;
      const k = testKey(kind, a.id), r = this.resultFor(kind, a);
      if (Array.isArray(only)) return only.includes(k);
      if (only === 'failed') return r.status === 'fail';
      return r.status === 'untested' || r.status === 'fail' || r.stale;
    };
    const pick = (list, kind) => (list || []).filter((a) => a.enabled && !a.hardcore && !a.invalid && a.effect && (a.effect.game || a.effect.combo || a.effect.pool || a.effect.shield) && want(a, kind))
      .sort((a, b) => (a.direction === 'help' ? 0 : 1) - (b.direction === 'help' ? 0 : 1) || a.cost - b.cost)
      .map((a) => ({ id: a.id, kind, title: a.title, direction: a.direction || null, cost: a.cost, status: 'wait', detail: '', ...effectRisk(a.effect) }));
    return [...(kinds.includes('points') ? pick(e.actions?.list, 'points') : []), ...(kinds.includes('bits') ? pick(e.bitsActions?.list, 'bits') : [])];
  }

  status() { return { ...this.state, items: this.state.items.map((i) => ({ ...i })), testWorld: this.testWorld, held: this.held.size }; }

  // ---------- Teststand je Effekt ----------
  resultFor(kind, action) {
    const r = this.results[testKey(kind, action.id)];
    if (!r) return { status: 'untested', stale: false, held: this.held.has(testKey(kind, action.id)) };
    return { ...r, stale: r.sig !== effectSig(action), held: this.held.has(testKey(kind, action.id)) };
  }

  // Übersicht für das Dashboard: alle Effekte (an und aus) mit Teststand
  overview() {
    const e = this.engine, rows = [];
    const add = (list, kind) => { for (const a of list || []) if (a.effect && !a.hardcore) rows.push({ key: testKey(kind, a.id), id: a.id, kind, title: a.title, enabled: !!a.enabled, direction: a.direction || null, cost: a.cost, ...effectRisk(a.effect), ...this.resultFor(kind, a) }); };
    add(e.actions?.list, 'points'); add(e.bitsActions?.list, 'bits');
    const count = (f) => rows.filter(f).length;
    return { rows, testWorld: this.testWorld, sum: { ok: count((r) => r.status === 'ok' && !r.stale), guard: count((r) => r.status === 'guard' && !r.stale), fail: count((r) => r.status === 'fail'), open: count((r) => r.status === 'untested' || r.stale), held: this.held.size } };
  }

  record(kind, action, status, detail = '', how = 'check') {
    const k = testKey(kind, action.id);
    if (status === null) delete this.results[k];
    else this.results[k] = { status, detail: String(detail || '').slice(0, 200), at: Date.now(), sig: effectSig(action), how };
    this.db?.kvSet?.(RESULTS_KEY, this.results);
  }

  findAction(kind, id) { return (kind === 'bits' ? this.engine.bitsActions : this.engine.actions)?.byId?.get(String(id)) || null; }

  // Von Hand markieren ("im Spiel gesehen: geht" / "geht nicht") oder zurücksetzen (status null)
  mark(kind, id, status, note = '') {
    const a = this.findAction(kind, id);
    if (!a) throw new Error('Unbekannter Effekt');
    if (status !== null && status !== 'ok' && status !== 'fail') throw new Error('Status muss ok, fail oder leer sein');
    this.record(kind, a, status, note || (status === 'ok' ? 'von Hand: wirkt' : status === 'fail' ? 'von Hand: wirkt nicht' : ''), 'manual');
    this.emit('change');
    return this.resultFor(kind, a);
  }

  // Fehlerhafte Effekte pausieren: ChaosCore lehnt sie ab, und Kanalpunkte-Belohnungen werden auf Twitch pausiert
  // (Zuschauer sehen sie, können sie aber nicht einlösen). keys leer = alle mit Status "fail".
  async hold(keys, on = true, rewardIdsFor = () => []) {
    const list = keys?.length ? keys : Object.entries(this.results).filter(([, r]) => r.status === 'fail').map(([k]) => k);
    let twitch = 0;
    for (const k of list) {
      if (on) this.held.add(k); else this.held.delete(k);
      if (k.startsWith('points:') && this.twitch?.updateReward) {
        for (const rid of rewardIdsFor(k.slice(7))) {
          try { await this.twitch.updateReward(rid, { is_paused: on }); twitch++; } catch (e) { if (e.status !== 404) this.logger.warn?.(`Effekt-Test: Belohnung ${rid}: ${e.message}`); }
        }
      }
    }
    this.db?.kvSet?.(HELD_KEY, [...this.held]);
    this.logger.info?.(`Effekt-Tests: ${list.length} Effekte ${on ? 'pausiert' : 'wieder freigegeben'} (${twitch} auf Twitch).`);
    this.emit('change');
    return { count: list.length, twitch };
  }

  isHeld(kind, id) { return this.held.has(testKey(kind, id)); }

  // Die aktuelle Welt als Testwelt merken (Name des Spielstands aus dem Herzschlag)
  setTestWorld(name) {
    this.testWorld = name ? String(name).slice(0, 120) : null;
    this.db?.kvSet?.(WORLD_KEY, this.testWorld);
    this.emit('change');
    return this.testWorld;
  }

  cancel() { if (this.state.running) this.cancelled = true; return this.status(); }

  // world: 'test' (eigene Testwelt, gemerkt per Name) oder 'existing' (bestehender Spielstand, nur mit Schutz)
  start({ kinds, only = 'all', world = 'existing' } = {}) {
    if (this.state.running) throw new Error('Der Stream-Check läuft schon.');
    const link = this.engine.gameLink;
    if (!link) throw new Error('Die Spiel-Mod ist nicht verbunden – Project Zomboid starten und einen Spielstand laden.');
    if (link.sim) throw new Error('Der Simulator läuft – für den Voll-Check erst den Simulator ausschalten und Project Zomboid starten.');
    const st = link.status?.() || {};
    const save = st.save || null;
    if (world === 'test') {
      if (!this.testWorld && save) this.setTestWorld(save);
      else if (this.testWorld && save && save !== this.testWorld) throw new Error(`Geladen ist „${save}“, deine Testwelt heißt „${this.testWorld}“. Testwelt laden oder „Bestehender Spielstand“ wählen.`);
    } else if (!modSupports('protect', { blocks: st.blocks, version: st.mod })) {
      throw new Error('Für einen bestehenden Spielstand braucht der Check den Schutz der Mod – Mod im Dashboard neu installieren (Project Zomboid → „Neu installieren“) oder eine Testwelt nehmen.');
    }
    const items = this.plan(kinds, only);
    // Im echten Spielstand nur, was der Schutz am Ende zurücksetzen kann. Der Rest (Umgebung, Fahrzeug,
    // Kleidung ablegen, Frisur, Erfahrung …) bleibt in der Liste, läuft aber nur in der Testwelt.
    if (world !== 'test') for (const it of items) if (!it.undo) { it.status = 'skip'; it.testOnly = true; it.detail = 'nur in der Testwelt prüfbar'; }
    if (items.length && items.every((i) => i.testOnly)) throw new Error('Alle gewählten Effekte ändern den Spielstand dauerhaft – sie lassen sich nur in einer Testwelt prüfen.');
    if (!items.length) throw new Error(only === 'all' ? 'Kein eingeschalteter Effekt zum Prüfen.' : 'Nichts offen – alle eingeschalteten Effekte sind schon geprüft.');
    this.world = world; this.save = save;
    this.cancelled = false;
    this.state = { running: true, items, startedAt: Date.now(), finishedAt: null, protect: null, world, save };
    this.run().catch((e) => this.logger.error?.(`Stream-Check abgebrochen: ${e.message}`));
    return this.status();
  }

  // Schutz der Figur in der Mod (ältere Mods kennen ihn nicht: dann ohne Schutz, mit Hinweis)
  async protect(args) {
    const link = this.engine.gameLink;
    if (!link) return null;
    const st = link.status?.() || {};
    if (!modSupports('protect', { blocks: st.blocks, version: st.mod })) return null;
    try { const r = await link.run('protect', args, '', { timeoutMs: 15000 }); return r.ok ? (r.info || {}) : null; } catch { return null; }
  }

  async run() {
    this.logger.info?.(`Stream-Check: ${this.state.items.length} Effekte werden nacheinander im Spiel ausgelöst.`);
    // Grob geschätzte Dauer als Sicherung für den Schutz (endet in der Mod von selbst, falls ChaosCore abstürzt)
    const maxSec = Math.min(3600, Math.max(300, this.state.items.filter((i) => !i.testOnly).length * 30 + 120));
    const on = await this.protect({ on: true, maxSec, strict: this.world !== 'test' });
    this.state.protect = on ? 'on' : 'unavailable';
    if (!on) this.logger.warn?.('Stream-Check ohne Schutz: Die installierte Mod kennt ihn noch nicht (Dashboard → Project Zomboid → „Neu installieren“).');
    this.emit('change');
    for (const it of this.state.items) {
      if (it.testOnly) continue;
      if (this.cancelled) { it.status = 'skip'; it.detail = 'abgebrochen'; continue; }
      it.status = 'run'; this.emit('change');
      const res = await this.one(it);
      Object.assign(it, res);
      const a = this.findAction(it.kind, it.id);
      if (a && STATUSES.has(res.status)) this.record(it.kind, a, res.status, res.detail, this.world === 'test' ? 'check-test' : 'check');
      this.emit('change');
      // Zombies des Schritts kurz zeigen, dann weg - so wächst keine Horde und die Obergrenze blockiert nichts
      if (on && !this.cancelled) { await new Promise((r) => { const t = setTimeout(r, this.showMs); t.unref?.(); }); await this.protect({ clear: true }); }
    }
    // Zeitlich begrenzte Effekte (Nebel, Hitze, Wellen) zurücksetzen, dann aufräumen und Schutz aus
    try { await this.engine.gameLink?.run('stop', {}, '', { timeoutMs: 5000 }); } catch { /* egal */ }
    if (on) {
      const off = await this.protect({ on: false });
      this.state.protect = off ? 'done' : 'failed';
      this.state.cleanup = off || null;
      if (off) this.logger.info?.(`Stream-Check aufgeräumt: ${off.zombies || 0} Zombies, ${off.items || 0} Gegenstände, ${off.cars || 0} Fahrzeuge entfernt; Werte zurückgesetzt.`);
      else this.logger.warn?.('Stream-Check: Aufräumen hat nicht geantwortet – der Schutz endet in der Mod von selbst.');
    }
    this.state.running = false;
    this.state.finishedAt = Date.now();
    const n = (s) => this.state.items.filter((i) => i.status === s).length;
    this.logger.info?.(`Stream-Check fertig: ${n('ok')} wirken, ${n('guard')} von Schutzregeln verhindert, ${n('fail')} Probleme${this.state.items.some((i) => i.testOnly) ? `, ${this.state.items.filter((i) => i.testOnly).length} nur in der Testwelt prüfbar` : ''}.`);
    this.emit('change');
  }

  one(it) {
    const e = this.engine;
    return new Promise((resolve) => {
      let done = false;
      const finish = (r) => {
        if (done) return; done = true;
        clearTimeout(timer); e.off('game_result', onGame); e.off('fx', onFx); e.off('effect_done', onDone);
        resolve(r);
      };
      const mine = (user, title) => user === USER && title === it.title;
      const onGame = (r) => {
        if (!r.sim || !mine(r.user, r.action?.title)) return;
        if (r.ok) finish({ status: 'ok', detail: JSON.stringify(r.info || {}).slice(0, 200) });
        else finish({ status: GUARD_ERRS.has(r.err) ? 'guard' : 'fail', detail: r.err || 'Fehler' });
      };
      const onFx = (f) => {
        if (f.type !== 'rejected' || !mine(f.user, f.title)) return;
        finish({ status: GUARD_TEXT.test(f.reason || '') ? 'guard' : 'fail', detail: f.reason || '' });
      };
      const onDone = (d) => { if (mine(d.user, d.title)) finish({ status: 'ok', detail: 'ausgeführt' }); };
      const timer = setTimeout(() => finish({ status: 'fail', detail: 'keine Rückmeldung' }), this.stepTimeoutMs);
      timer.unref?.();
      e.on('game_result', onGame); e.on('fx', onFx); e.on('effect_done', onDone);
      e.simulate({ kind: it.kind, actionId: it.id, user: USER, target: e.gameLink?.sim ? 'simworld' : 'game', ignoreCooldown: true, check: true })
        .then((r) => { if (!r.queued) finish({ status: GUARD_TEXT.test(r.reason || '') ? 'guard' : 'fail', detail: r.reason || '' }); })
        .catch((err) => finish({ status: 'fail', detail: err.message }));
    });
  }
}
