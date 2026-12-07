// Wer ist gerade im Chat aktiv? Für das Live-Cockpit (nur im Dashboard, nie im Overlay).
// Ohne zusätzliche Twitch-Rechte: gezählt wird, wer schreibt, einlöst oder Bits gibt. Nur im Speicher,
// höchstens 300 Namen, nach 60 Minuten Ruhe fällt man heraus.
const KEEP_MS = 60 * 60 * 1000;
const MAX = 300;

export class Chatters {
  constructor() { this.map = new Map(); }

  touch(id, name, kind, badges = []) {
    if (!id && !name) return;
    const key = String(id || name).slice(0, 40);
    const now = Date.now();
    const c = this.map.get(key) || { id: key, name: String(name || '').slice(0, 40), first: now, msgs: 0, redeems: 0, bits: 0, badges: [] };
    c.last = now;
    if (name) c.name = String(name).slice(0, 40);
    if (kind === 'msg') c.msgs++;
    else if (kind === 'redeem') c.redeems++;
    else if (kind === 'bits') c.bits += 1;
    if (badges.length) c.badges = badges.slice(0, 4);
    this.map.delete(key); this.map.set(key, c); // zuletzt aktiv ans Ende
    if (this.map.size > MAX) this.map.delete(this.map.keys().next().value);
  }

  list({ limit = 60 } = {}) {
    const cut = Date.now() - KEEP_MS;
    for (const [k, c] of this.map) { if (c.last < cut) this.map.delete(k); else break; }
    const all = [...this.map.values()].reverse();
    return { count: all.length, newCount: all.filter((c) => c.first > Date.now() - 10 * 60 * 1000 && c.msgs <= 2).length, list: all.slice(0, limit) };
  }
}
