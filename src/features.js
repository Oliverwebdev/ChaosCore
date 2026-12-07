// Schalter je neuem Bereich: Jeder größere Teil lässt sich einzeln abschalten, ohne den Rest zu verlieren.
// Fehlt ein Schalter in einer alten config.json, gilt der Standard. Unbekannte Schalter werden verworfen.
export const FEATURES = {
  hud: { def: true, label: 'Spieler-HUD (Spielwerte aus der Mod)', labelEn: 'Player HUD (live game values)' },
  showcase: { def: true, label: 'Effekt-Schaufenster im Overlay', labelEn: 'Effect showcase in the overlay' },
  infoBanner: { def: true, label: 'Info-Banner „Wer spielt hier eigentlich?“', labelEn: 'Info banner "Who is playing here?"' },
  chatOverlay: { def: false, label: 'Twitch-Chat im Overlay', labelEn: 'Twitch chat in the overlay' },
  viewerStyle: { def: false, label: 'Zuschauer gestalten das Overlay mit', labelEn: 'Viewers co-design the overlay' },
  autoCommands: { def: true, label: 'Automatische Chatbefehle (!wie, !effekte, !effekt)', labelEn: 'Automatic chat commands' },
  modCommands: { def: true, label: 'Befehle für Moderatoren (!cc …)', labelEn: 'Moderator commands (!cc …)' },
  autoPause: { def: true, label: 'Belohnungen pausieren, wenn das Spiel weg ist', labelEn: 'Pause rewards while the game is away' },
  effectTests: { def: true, label: 'Effekt-Tests und Voll-Check', labelEn: 'Effect tests and full check' },
};

export const FEATURES_DEFAULT = Object.fromEntries(Object.entries(FEATURES).map(([k, v]) => [k, v.def]));

export function normalizeFeatures(f) {
  const src = f && typeof f === 'object' && !Array.isArray(f) ? f : {};
  return Object.fromEntries(Object.keys(FEATURES).map((k) => [k, typeof src[k] === 'boolean' ? src[k] : FEATURES[k].def]));
}

export const featureOn = (cfg, id) => (cfg?.features ? cfg.features[id] !== false : FEATURES[id]?.def !== false);

// Auto-Pause (auto-pause.js): Wartezeit, bevor ChaosCore die Belohnungen pausiert
export const AUTO_PAUSE_DEFAULT = { graceSec: 30 };
export function normalizeAutoPause(a) {
  const n = Math.round(Number(a?.graceSec));
  return { graceSec: Number.isFinite(n) ? Math.min(600, Math.max(5, n)) : AUTO_PAUSE_DEFAULT.graceSec };
}
