// Neue Overlay-Bausteine neben dem HUD: Info-Banner „Wer spielt hier eigentlich?“, Chat im Overlay und
// Zuschauer gestalten mit (feste Auswahl, zeitbegrenzt, sperrbar). Nur Einstellungen und Prüfung.

// Info-Banner: erklärt neuen Zuschauern, dass sie mitspielen. Zeigt Hilfe gegen Chaos, den letzten echten
// Eingriff und die Befehle. mode: interval (alle everyMin Minuten für showSec Sekunden), always, manual (nur
// per Knopf, !cc banner oder Raid).
export const INFO_DEFAULT = { mode: 'interval', everyMin: 10, showSec: 20, headline: '', onRaid: true, balance: true, lastAction: true, commands: true };
const MODES = ['interval', 'always', 'manual'];
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);

export function normalizeInfo(i) {
  const s = i && typeof i === 'object' && !Array.isArray(i) ? i : {};
  return {
    mode: MODES.includes(s.mode) ? s.mode : INFO_DEFAULT.mode,
    everyMin: int(s.everyMin, 2, 120, INFO_DEFAULT.everyMin),
    showSec: int(s.showSec, 5, 120, INFO_DEFAULT.showSec),
    headline: clean(s.headline, 80),
    onRaid: s.onRaid !== false, balance: s.balance !== false, lastAction: s.lastAction !== false, commands: s.commands !== false,
  };
}

// Chat im Overlay: die letzten Nachrichten, mit Ausblenden nach fadeSec. Befehle (!…) und bekannte Bots
// lassen sich ausblenden. Gelöschte Nachrichten und gebannte Zuschauer verschwinden auch im Overlay.
export const CHATBOX_DEFAULT = { max: 6, fadeSec: 45, hideCommands: true, hideBots: ['nightbot', 'streamelements', 'moobot', 'streamlabs', 'fossabot'] };
export function normalizeChatBox(c) {
  const s = c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  const bots = Array.isArray(s.hideBots) ? s.hideBots : CHATBOX_DEFAULT.hideBots;
  return {
    max: int(s.max, 1, 15, CHATBOX_DEFAULT.max),
    fadeSec: int(s.fadeSec, 0, 600, CHATBOX_DEFAULT.fadeSec),
    hideCommands: s.hideCommands !== false,
    hideBots: [...new Set(bots.map((b) => String(b).toLowerCase().replace(/[^a-z0-9_]/g, '')).filter(Boolean))].slice(0, 30),
  };
}

// Zuschauer gestalten mit: nur vorbereitete Optionen. look = Stil des Overlays, hud = HUD-Seite, banner = Info-Banner.
// Jede Wahl gilt holdMin Minuten, danach zurück zum Standard; der Streamer (und Moderatoren per !cc reset) setzen sofort zurück.
export const VIEWER_STYLE_OPTIONS = {
  look: ['calm', 'zomboid'],
  accent: ['#B026FF', '#4F8A3C', '#B3261E', '#C9A227', '#2E86DE'],
};
export const VIEWER_STYLE_DEFAULT = { holdMin: 5, cooldownSec: 60, voteSec: 45 };
export function normalizeViewerStyle(v) {
  const s = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return { holdMin: int(s.holdMin, 1, 60, 5), cooldownSec: int(s.cooldownSec, 10, 3600, 60), voteSec: int(s.voteSec, 15, 300, 45) };
}

// Chatnachricht fürs Overlay aufbereiten: null = nicht zeigen
export function chatForOverlay(ev, box, blocked = []) {
  const text = clean(ev?.message?.text, 220);
  const login = String(ev?.chatter_user_login || '').toLowerCase();
  if (!text || !login) return null;
  if (box.hideCommands && text.startsWith('!')) return null;
  if (box.hideBots.includes(login)) return null;
  if (blocked.some((b) => b.id === ev.chatter_user_id)) return null;
  const color = /^#[0-9a-f]{6}$/i.test(ev.color || '') ? ev.color : null;
  return { id: String(ev.message_id || '').slice(0, 64), uid: String(ev.chatter_user_id || '').slice(0, 64), user: clean(ev.chatter_user_name || login, 40), color, text };
}
