// Wer ist gerade im Chat? Nur für den Streamer im Dashboard (Community → Zuschauer), nie im Overlay.
//
// Quelle: Twitch "Get Chatters" (Recht moderator:read:chatters). Twitch zählt nur, wer mit dem Chat
// verbunden ist (nicht jeden, der zuschaut), und aktualisiert die Liste mit einigen Minuten Verzögerung.
// Angereichert wird in Paketen zu 100 Namen: Profil (users), Rollen (moderators, vips), Abo (subscriptions),
// Chatfarbe (chat/color). Seit wann jemand folgt, kommt erst beim Aufklappen (eine Abfrage pro Person).
// Dazu kommen ChaosCore-eigene Werte (Einlösungen, Chaos-Score, aktiv in diesem Stream).
//
// Sparsam: Alles nur im Speicher. Abgefragt wird nur, solange das Dashboard danach fragt, höchstens
// einmal pro Minute; Profile und Rollen bleiben 10 Minuten im Speicher. Fehlt ein Recht, bleibt nur das
// betroffene Feld leer (null = unbekannt), statt dass die ganze Liste ausfällt.
const LIST_TTL = 60 * 1000;
const INFO_TTL = 10 * 60 * 1000;
const MAX_PAGES = 5; // 5000 Namen reichen für jeden Kanal, der ChaosCore auf einem PC betreibt
const MAX_INFO = 6000;
const CHUNK = 100;

// Bekannte Chat-Bots: in der Liste ausgeblendet (umschaltbar), nie als "neu" gezählt
export const KNOWN_BOTS = new Set(['nightbot', 'streamelements', 'streamlabs', 'moobot', 'fossabot', 'wizebot', 'soundalerts', 'sery_bot', 'commanderroot',
  'pokemoncommunitygame', 'kofistreambot', 'botrixoficial', 'blerp', 'own3d', 'tangiabot', 'streamstickers', 'lumiastream', 'creatisbot', 'frostytoolsdotcom', 'buttsbot']);

const TIER = { 1000: 1, 2000: 2, 3000: 3 };
const qs = (key, ids) => ids.map((id) => `${key}=${encodeURIComponent(id)}`).join('&');

export class ViewersNow {
  // rt statt fester Objekte: Twitch-Verbindung und Datenbank können nach einer Neuanmeldung neu sein
  constructor({ rt, cfg, logger = console }) {
    Object.assign(this, { rt, cfg, logger });
    this.raw = [];
    this.total = 0;
    this.at = 0;
    this.info = new Map(); // user_id -> { at, created, img, type, mod, vip, sub, color }
    this.follow = new Map(); // user_id -> { at, since }
    this.busy = null;
    this.error = '';
  }

  get twitch() { return this.rt.twitch; }
  get db() { return this.rt.db; }
  get chatters() { return this.rt.chatters; }
  get me() { return this.cfg.twitch?.userId || ''; }
  scopeOk() { return !!this.twitch?.hasScope?.('moderator:read:chatters'); }

  async list({ force = false } = {}) {
    const tw = this.twitch;
    if (!tw || tw.status !== 'connected') return { ok: false, reason: 'offline' };
    if (!this.scopeOk()) return { ok: false, needScope: true };
    if (force || !this.at || Date.now() - this.at > LIST_TTL) {
      this.busy ??= this.refresh().finally(() => { this.busy = null; });
      await this.busy;
    }
    return this.snapshot();
  }

  async refresh() {
    const out = [];
    let after = '', total = 0;
    try {
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const d = await this.twitch.helix('GET', `/chat/chatters?broadcaster_id=${this.me}&moderator_id=${this.me}&first=1000${after ? `&after=${encodeURIComponent(after)}` : ''}`);
        for (const c of d.data || []) out.push({ id: String(c.user_id), login: String(c.user_login || ''), name: String(c.user_name || c.user_login || '') });
        total = Number(d.total) || out.length;
        after = d.pagination?.cursor || '';
        if (!after) break;
      }
      this.error = '';
    } catch (e) {
      this.error = e.message;
      this.logger.warn?.(`Zuschauer im Chat: Twitch-Abfrage fehlgeschlagen (${e.message}).`);
      if (!this.at) throw e;
      return; // alte Liste behalten
    }
    this.raw = out;
    this.total = total;
    this.at = Date.now();
    await this.enrich(out.map((c) => c.id));
  }

  // Profile, Rollen, Abo und Chatfarbe für alle, deren Angaben fehlen oder älter als 10 Minuten sind
  async enrich(ids) {
    const now = Date.now();
    const need = ids.filter((id) => !(now - (this.info.get(id)?.at || 0) < INFO_TTL));
    for (let i = 0; i < need.length; i += CHUNK) {
      const part = need.slice(i, i + CHUNK);
      const row = Object.fromEntries(part.map((id) => [id, { at: now, created: null, img: '', type: '', mod: null, vip: null, sub: null, color: '' }]));
      const call = async (path, fn) => { try { fn((await this.twitch.helix('GET', path)).data || []); return true; } catch { return false; } };
      await call(`/users?${qs('id', part)}`, (list) => { for (const u of list) if (row[u.id]) Object.assign(row[u.id], { created: Date.parse(u.created_at) || null, img: u.profile_image_url || '', type: u.broadcaster_type || '' }); });
      if (await call(`/moderation/moderators?broadcaster_id=${this.me}&first=100&${qs('user_id', part)}`, (list) => { for (const m of list) if (row[m.user_id]) row[m.user_id].mod = true; })) for (const id of part) row[id].mod ??= false;
      if (await call(`/channels/vips?broadcaster_id=${this.me}&first=100&${qs('user_id', part)}`, (list) => { for (const v of list) if (row[v.user_id]) row[v.user_id].vip = true; })) for (const id of part) row[id].vip ??= false;
      if (await call(`/subscriptions?broadcaster_id=${this.me}&first=100&${qs('user_id', part)}`, (list) => {
        for (const s of list) if (row[s.user_id]) row[s.user_id].sub = { tier: TIER[s.tier] || 1, gift: !!s.is_gift, gifter: s.is_gift ? String(s.gifter_name || '') : '' };
      })) for (const id of part) row[id].sub ??= false;
      await call(`/chat/color?${qs('user_id', part)}`, (list) => { for (const c of list) if (row[c.user_id]) row[c.user_id].color = /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : ''; });
      for (const [id, v] of Object.entries(row)) { this.info.delete(id); this.info.set(id, v); }
    }
    while (this.info.size > MAX_INFO) this.info.delete(this.info.keys().next().value);
  }

  snapshot() {
    const blocked = new Set((this.cfg.viewers?.blocked || []).map((v) => v.id));
    const act = new Map((this.chatters?.list({ limit: 1000 }).list || []).map((c) => [c.id, c]));
    const now = Date.now();
    const list = this.raw.map((c) => {
      const i = this.info.get(c.id) || {};
      const a = act.get(c.id);
      const st = this.db?.viewerStats?.(c.id) || { total: 0, chaos: 0 };
      const bot = KNOWN_BOTS.has(c.login.toLowerCase());
      return {
        id: c.id, login: c.login, name: c.name, color: i.color || '', img: i.img || '', created: i.created ?? null, partner: i.type || '',
        mod: i.mod ?? null, vip: i.vip ?? null, sub: i.sub ?? null, me: c.id === this.me, bot, blocked: blocked.has(c.id),
        active: a ? { msgs: a.msgs, redeems: a.redeems, bits: a.bits, last: a.last, first: a.first } : null,
        cc: { count: st.total, chaos: st.chaos }, // total = Anzahl ausgelöster Effekte
        fresh: !bot && c.id !== this.me && !st.total && !st.chaos,
        recent: !!(a && now - a.last < 10 * 60 * 1000),
      };
    });
    return { ok: true, at: this.at, total: this.total, shown: list.length, error: this.error, list };
  }

  // Details beim Aufklappen: seit wann jemand folgt (eine Abfrage, 10 Minuten gemerkt) und ChaosCore-Werte
  async person(id) {
    id = String(id || '');
    if (!/^\d{1,20}$/.test(id)) throw new Error('Unbekannter Zuschauer.');
    let f = this.follow.get(id);
    if (!f || Date.now() - f.at > INFO_TTL) {
      f = { at: Date.now(), since: null, known: false };
      if (this.twitch?.hasScope?.('moderator:read:followers')) {
        try {
          const d = await this.twitch.helix('GET', `/channels/followers?broadcaster_id=${this.me}&user_id=${id}`);
          f.since = d.data?.[0]?.followed_at ? Date.parse(d.data[0].followed_at) : null;
          f.known = true;
        } catch { /* unbekannt lassen */ }
      }
      this.follow.set(id, f);
      if (this.follow.size > MAX_INFO) this.follow.delete(this.follow.keys().next().value);
    }
    const fav = this.db?.favoriteAction?.(id) || null;
    const action = fav ? (this.cfg.actions || []).find((a) => a.id === fav) : null;
    return { ok: true, id, follows: f.known ? (f.since ? { since: f.since } : false) : null, favorite: action ? action.title : fav, spent: this.db?.totalSpent?.(id) || 0 };
  }
}
