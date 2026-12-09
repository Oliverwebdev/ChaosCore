// Gegenstände mit Geschichte: Gegenstände mit Widmung ("Lenas Axt") zählen in der Mod, wie viele Zombies mit
// ihnen fielen (CCTrack.lua). Die Mod meldet Meilensteine (10, 25, 50, ...) und das Zerbrechen einmalig im
// Herzschlag ("stories"); hier werden daraus feste Texte für Overlay, Chat und Dashboard. Keine freie Eingabe:
// Name und Spender kommen aus der eigenen Widmung, gekürzt und ohne Steuerzeichen.
export const ITEM_STORIES_DEFAULTS = { enabled: true, chat: true };
export function normalizeItemStories(raw = {}, base = ITEM_STORIES_DEFAULTS) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return { enabled: r.enabled !== undefined ? r.enabled !== false : base.enabled !== false, chat: r.chat !== undefined ? r.chat !== false : base.chat !== false };
}
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);

export function normalizeStory(e) {
  if (!e || typeof e !== 'object') return null;
  const k = e.k === 'fall' ? 'fall' : e.k === 'kills' ? 'kills' : null;
  const giver = clean(e.giver, 25);
  if (!k || !giver) return null;
  const kills = Math.max(0, Math.min(1e6, Math.floor(Number(e.kills) || 0)));
  return { id: Number(e.id) || 0, k, giver, name: clean(e.name, 60), kills };
}

export function itemStoryText(s, loc = 'de') {
  const en = loc === 'en';
  const name = s.name || (en ? `The gift from ${s.giver}` : `Das Geschenk von ${s.giver}`);
  if (s.k === 'fall') {
    if (!s.kills) return en ? `🪦 ${name} broke before its first zombie.` : `🪦 ${name} zerbrach vor dem ersten Zombie.`;
    return en ? `🪦 ${name} broke after ${s.kills} zombies. Thanks, ${s.giver}.` : `🪦 ${name} fiel nach ${s.kills} Zombies. Danke, ${s.giver}.`;
  }
  return en ? `⚔ ${name}: ${s.kills} zombies down – a gift from ${s.giver}.` : `⚔ ${name}: ${s.kills} Zombies erledigt – ein Geschenk von ${s.giver}.`;
}
