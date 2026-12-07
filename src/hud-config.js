// Spieler-HUD im Overlay: welches Feld wann zu sehen ist. Drei Ebenen je Feld:
//   always = immer sichtbar, need = nur wenn es gerade wichtig ist (Schwelle), off = nie.
// Dazu "Moment"-Einblendungen (neue Wunde, Infektion, wenig Leben) und Karten auf Abruf (!figur, !akte).
export const HUD_FIELDS = {
  hp: { def: 'always', label: 'Leben', labelEn: 'Health' },
  hands: { def: 'always', label: 'In der Hand (Waffe, Zustand, Munition)', labelEn: 'In hand (weapon, condition, ammo)' },
  days: { def: 'always', label: 'Überlebt (Tage)', labelEn: 'Survived (days)' },
  infection: { def: 'need', label: 'Zombie-Infektion (sobald vorhanden)', labelEn: 'Zombie infection (as soon as present)' },
  wounds: { def: 'need', label: 'Wunden mit Körperstelle', labelEn: 'Wounds with body part' },
  moodles: { def: 'need', label: 'Zustände (Hunger, Panik, Müdigkeit …)', labelEn: 'Moodles (hunger, panic, fatigue …)' },
  zombies: { def: 'need', label: 'Zombies in der Nähe', labelEn: 'Zombies nearby' },
  load: { def: 'need', label: 'Beladung', labelEn: 'Carry weight' },
  weather: { def: 'off', label: 'Wetter und Temperatur', labelEn: 'Weather and temperature' },
  clock: { def: 'off', label: 'Uhrzeit im Spiel', labelEn: 'In-game time' },
  kills: { def: 'off', label: 'Getötete Zombies', labelEn: 'Zombie kills' },
};
const MODES = ['always', 'need', 'off'];
export const HUD_LOOKS = ['auto', 'calm', 'zomboid'];

export const HUD_DEFAULT = {
  fields: Object.fromEntries(Object.entries(HUD_FIELDS).map(([k, v]) => [k, v.def])),
  needLevel: 2,       // ab welcher Moodle-Stufe (1-4) ein Zustand "bei Bedarf" erscheint
  zombiesNeed: 5,     // ab so vielen Zombies im Umkreis
  moments: true,      // kurze Einblendung bei neuer Wunde, Infektion, wenig Leben
  momentSec: 6,
  cards: true,        // !figur und !akte im Chat blenden die Karten ein
  cardSec: 12,
  figure: true,       // Körperfigur bei Wunden
  look: 'auto',       // auto = wie das Spiel, calm = ruhig und gut lesbar, zomboid = spielnah
};

const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export function normalizeHud(h) {
  const s = h && typeof h === 'object' && !Array.isArray(h) ? h : {};
  const f = s.fields && typeof s.fields === 'object' ? s.fields : {};
  return {
    fields: Object.fromEntries(Object.keys(HUD_FIELDS).map((k) => [k, MODES.includes(f[k]) ? f[k] : HUD_FIELDS[k].def])),
    needLevel: int(s.needLevel, 1, 4, HUD_DEFAULT.needLevel),
    zombiesNeed: int(s.zombiesNeed, 1, 100, HUD_DEFAULT.zombiesNeed),
    moments: s.moments !== false,
    momentSec: int(s.momentSec, 2, 30, HUD_DEFAULT.momentSec),
    cards: s.cards !== false,
    cardSec: int(s.cardSec, 4, 60, HUD_DEFAULT.cardSec),
    figure: s.figure !== false,
    look: HUD_LOOKS.includes(s.look) ? s.look : 'auto',
  };
}

// Änderung aus dem Dashboard prüfen (wirft bei ungültigen Werten statt still zu korrigieren)
export function applyHud(cur, patch = {}) {
  if (patch.fields) for (const [k, v] of Object.entries(patch.fields)) {
    if (!HUD_FIELDS[k]) throw new Error(`Unbekanntes HUD-Feld: ${k}`);
    if (!MODES.includes(v)) throw new Error(`Ebene muss always, need oder off sein (${k})`);
  }
  if (patch.look !== undefined && !HUD_LOOKS.includes(patch.look)) throw new Error('Look muss auto, calm oder zomboid sein');
  return normalizeHud({ ...cur, ...patch, fields: { ...(cur?.fields || {}), ...(patch.fields || {}) } });
}
