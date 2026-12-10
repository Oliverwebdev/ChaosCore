// Konfiguration, Pfade und Dateizugriff. Keine externen Abhängigkeiten.
import { AUTO_PAUSE_DEFAULT, FEATURES_DEFAULT, normalizeAutoPause, normalizeFeatures } from './features.js';
import { normalizeHud } from './hud-config.js';
import { normalizeChatBox, normalizeInfo, normalizeViewerStyle } from './overlay-extras.js';
import { COMMANDS_DEFAULT, normalizeCommands } from './chat-commands.js';
import { loadWindowOpts } from './overlay-windows.js';
import { BITS_MENU_DEFAULT, normalizeBitsMenu } from './bits-menu.js';
import { VIEWER_PAGE_DEFAULT, normalizeViewerPage } from './viewer-page.js';
import { SITUATION_DEFAULTS, normalizeSituation } from './situation.js';
import { RESCUE_DEFAULTS, normalizeRescue } from './rescue.js';
import { ITEM_STORIES_DEFAULTS, normalizeItemStories } from './item-stories.js';
import { LEGEND_DEFAULTS, normalizeLegendThresholds } from './world-events.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { product } from './product.js';
import { isKnownProfile, profileIds } from './games/index.js';
import { CRITICAL_KEY_NAMES } from './keys.js';
import { cryptoAvailable, protect, unprotect } from './secret-store.js';
import { writeJsonAtomic, readJsonWithRecovery } from './atomic-file.js';
import { HIGHLIGHT_DEFAULT, normalizeHighlights } from './highlights.js';
import { STREAM_EVENTS_DEFAULT, normalizeStreamEvents, EVENT_SCOPES } from './stream-events.js';
import { OBS_DEFAULT, normalizeObs, SYSTEM_DEFAULT, normalizeSystem } from './system-config.js';
import { LOCAL_CLIPS_DEFAULT, normalizeLocalClips } from './local-clips.js';
import { UPLOADS_DEFAULT, normalizeUploads } from './upload-settings.js';
import { AI_DEFAULT, normalizeAi } from './ai-settings.js';
import { HARDCORE_DEFAULT, normalizeHardcore } from './games/pz-effects.js';
import { DIRECTION_MODES } from './config-actions.js';
import { OPT_IN_PANELS, normalizeHidden, normalizeStyles, normalizeSavedLayouts } from './config-overlay.js';
import { FACTIONS_DEFAULT, normalizeBitsPriority, normalizeFactions, normalizeGames, normalizeModeLock, normalizeStats, validateKeys } from './config-settings.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.UCC_DATA_DIR ? path.resolve(process.env.UCC_DATA_DIR) : path.join(ROOT, 'data');
const CONFIG_FILE = path.join(DATA, 'config.json');
const TOKEN_FILE = path.join(DATA, 'tokens.json');
// Pro Spiel eigene Dateien für Bits-Aktionen und die Belohnungs-Zuordnung. CS2 behält die bisherigen
// Namen (bestehende Installationen bleiben unverändert), weitere Spiele bekommen "-<spiel>" angehängt.
// Maßgeblich ist das aktive Spiel (cfg.game.profile), gemerkt bei jedem Laden/Speichern der Einstellungen.
let ACTIVE_PROFILE = 'cs2';
export const safeId = (id) => (/^[a-z0-9]{1,20}$/.test(String(id)) ? String(id) : 'cs2');
export const activeProfile = () => ACTIVE_PROFILE;
const rewardFile = (p = ACTIVE_PROFILE) => path.join(DATA, safeId(p) === 'cs2' ? 'rewards.json' : `rewards-${safeId(p)}.json`);
export const bitsFile = (p = ACTIVE_PROFILE) => path.join(DATA, safeId(p) === 'cs2' ? 'actions-bits.json' : `actions-bits-${safeId(p)}.json`);
// Hotkeys (nur mit AutoHotkey): Not-Aus, Pause, Überspringen, Fail. Format wie AutoHotkey (^ = Strg,
// ! = Alt, + = Umschalt, # = Windows), z. B. ^!End. Not-Aus darf nicht leer sein, alle verschieden.
export const HOTKEY_RE = /^[\^!+#]*[A-Za-z0-9]+$/;
export const HOTKEY_FIELDS = ['panicHotkey', 'pauseHotkey', 'skipHotkey', 'failHotkey'];
export const HOTKEY_LABEL = { panicHotkey: 'Not-Aus', pauseHotkey: 'Pause', skipHotkey: 'Überspringen', failHotkey: 'Fail' };
export const bitsDefaultFile = (p = ACTIVE_PROFILE) => path.join(ROOT, 'config', safeId(p) === 'cs2' ? 'actions-bits.default.json' : `actions-bits.${safeId(p)}.default.json`);
export const UPLOADS_DIR = path.join(DATA, 'uploads');

// eigene Overlay-Sounds/-Bilder. Die Datei selbst liegt in data/uploads/
// (nicht in config.json - das würde die Konfiguration unnötig aufblähen), cfg.overlay trägt nur die
// Metadaten (Name, Mime-Typ, Dateiname). Nur beim Export/Import (siehe exportProfile/importProfile
// unten) wird die Datei zusätzlich als Base64 eingebettet, damit ein Preset als EINE Datei geteilt
// werden kann.
export const OVERLAY_ASSET_MAX_BYTES = 900 * 1024; // knapp unter 1 MB roh, bewusst klein gehalten
export const OVERLAY_ASSET_MIME = {
  sound: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm'],
  image: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
};
export const OVERLAY_ASSET_EXT = {
  'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'weba',
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
};

// Aktionen-Dateien sind pro Spiel-Profil getrennt. "cs2" behält
// bewusst exakt die alten Dateinamen, damit ein bestehender Nutzer beim Update nichts verliert
// oder migrieren muss. Ein neues Profil bekommt eigene Dateien nach demselben Muster.
export function actionsFile(profileId = 'cs2') {
  return path.join(DATA, profileId === 'cs2' ? 'actions.json' : `actions-${profileId}.json`);
}
export function actionsDefaultFile(profileId = 'cs2') {
  return path.join(ROOT, 'config', profileId === 'cs2' ? 'actions.default.json' : `actions.${profileId}.default.json`);
}

// bits:read wird für Cheer-EventSub gebraucht (Bits-Belohnungen). Bestehende Logins müssen sich
// einmal neu einloggen ("npm run login"), damit der Scope dazukommt.
// SCOPES bleibt die STRENGE Mindestanforderung zum Starten (readiness() in server.js, Doctor/Setup-
// Abschluss) - unverändert, damit ein bestehender Login nach einem Update weiterläuft, ohne sich
// neu einloggen zu müssen. Zugriffsregeln (Abo/VIP/Mod) brauchen drei zusätzliche, rein lesende Scopes - die sind bewusst NICHT Teil von SCOPES,
// sondern nur von LOGIN_SCOPES (bei einem Login/"npm run login" mit angefragt): ohne sie startet
// ChaosCore ganz normal weiter, nur Aktionen mit einer solchen Zugriffsregel würden dann nie
// zutreffen (checkAccess() in engine.js schlägt fehl -> sicherer Standard: ablehnen statt erlauben).
export const SCOPES = 'channel:read:redemptions channel:manage:redemptions bits:read';
export const ACCESS_SCOPES = 'moderation:read channel:read:vips channel:read:subscriptions';
// Chat lesen (Befehle erkennen) und selbst schreiben (Ankündigungen,
// Befehls-Antworten). Genauso wie ACCESS_SCOPES bewusst NICHT Teil von SCOPES - ein bestehender
// Login funktioniert nach einem Update ohne erneutes Einloggen weiter, nur die Chat-Funktion
// selbst bleibt dann inaktiv (cfg.chat.enabled hat ohnehin keine Wirkung ohne diese Scopes, siehe
// engine.js: onChatMessage/announce* - ein fehlender Scope führt zu einer weichen Warnung beim
// Abonnieren, siehe twitch.js: subscribe(), statt den Start zu blockieren).
export const CHAT_SCOPES = 'user:read:chat user:write:chat';
// Highlights (Stream-Marker, Clips) und Stream-Infos (Titel, Kategorie, Tags) aus ChaosCore heraus.
// Wie Chat: fehlt der Scope bei einem älteren Login, bleibt nur diese Funktion aus (Hinweis im Dashboard).
export const HIGHLIGHT_SCOPES = 'channel:manage:broadcast clips:edit';
export { EVENT_SCOPES };
// Community → Zuschauer: wer gerade im Chat ist (nur Dashboard). Fehlt es bei einem älteren Login,
// zeigt der Reiter einen Knopf zum Neu-Anmelden, alles andere läuft weiter.
export const VIEWER_SCOPES = 'moderator:read:chatters';
export const LOGIN_SCOPES = `${SCOPES} ${ACCESS_SCOPES} ${CHAT_SCOPES} ${HIGHLIGHT_SCOPES} ${EVENT_SCOPES} ${VIEWER_SCOPES}`;
// Zwei Stufen bei der Anmeldung (Einrichtung, Schritt 3):
//   standard  = Kanalpunkte, Bits, Chat lesen und schreiben (Effekte, !wie, !effekte, Moderatorbefehle)
//   extended  = alles (dazu Clips/Marker, Stream-Titel, Abo/VIP/Mod-Regeln, Follow/Hype Train, Chatliste)
// Ältere Logins ohne gespeicherte Stufe galten als "alles" und bleiben dabei.
export const STANDARD_SCOPES = `${SCOPES} ${CHAT_SCOPES}`;
export const SCOPE_LEVELS = ['standard', 'extended'];
export const scopesFor = (level) => (level === 'standard' ? STANDARD_SCOPES : LOGIN_SCOPES);
// Eingebaute Bremse: Obergrenze gleichzeitig aktiver, selbst angelegter
// Chat-Befehle - verhindert eine endlos wachsende Liste, die den Chat bei vielen Auslösungen
// zuspammen könnte. Der eingebaute Statistik-Befehl zählt NICHT dazu (fest im Code, kein Eintrag
// in cfg.chat.commands).
export const CHAT_MAX_COMMANDS = 30;
// Fest eingebauter Statistik-Befehl
// - bewusst NICHT lokalisiert/umbenennbar, damit er in jeder Sprache gleich funktioniert und nie
// mit einem eigenen Befehl kollidieren kann (siehe addChatCommand: diese Kennung ist reserviert).
export const CHAT_STATS_TRIGGER = '!chaosstats';

export const DEFAULTS = {
  version: 1,
  twitch: { clientId: product.twitchClientId, userId: '', login: '' }, // eine in product.json fest eingebaute ID überspringt den Client-ID-Schritt
  server: { host: '127.0.0.1', port: 7788, gsiToken: '', adminToken: '', openDashboard: true, dashboardMode: 'app', locale: 'de', localeSet: false }, // 'app' = eigenes schlankes Fenster, 'browser' = normaler Browser. locale: 'de'/'en' (einmalig aus dem Installer übernommen, siehe locale.txt); localeSet merkt, ob das schon passiert ist, damit ein späterer manueller Wechsel nicht wieder überschrieben wird.
  game: {
    profile: 'cs2',            // Spiel-Profil (siehe src/games/index.js) - "cs2" ist der bisherige, unveränderte Standard
    games: ['cs2'],            // Spiele, die du streamst (Einrichtung/Dashboard zeigen nur diese); profile ist immer eines davon
    requireGameState: false, requireFocus: true, cs2CfgDir: '', windowExe: 'cs2.exe',
    sensitivity: 1.0,          // deine CS2-Mausempfindlichkeit (Konsole: sensitivity). Wichtig für "ChaosCore entdeckt dich".
    crosshairAlpha: 255,       // Crosshair-Deckkraft, auf die nach "Crosshair unsichtbar" zurückgestellt wird
    crosshairSize: 5,          // Ersatzwert für deine Linienlänge (cl_crosshair_length), falls ChaosCore dein Fadenkreuz nicht aus CS2 lesen kann
    crosshairBigSize: 80,      // Größe für "Fadenkreuz riesig"
    mPitch: 0.022,             // deine normale vertikale Mausempfindlichkeit (Konsole: m_pitch), auf die nach "Maus invertieren" zurückgestellt wird
    // Deine normale Fadenkreuz-Farbe (Konsole: cl_crosshaircolor_r / _g / _b), auf die nach
    // "Zufällige Crosshair-Farbe" zurückgestellt wird.
    // Standard = CS2-Standardfarbe Grün.
    crosshairColor: [50, 250, 50],
    restoreMouseBinds: true,   // Sicherheitsnetz: bindet Maustasten beim Laden der cfg auf Standard (mouse1/mouse2) zurück
  },
  // failHotkey: Session Stats; pauseHotkey: Pausieren/Weiter; skipHotkey: aktuellen Effekt beenden. Leer = aus.
  bridge: { type: 'auto', ahkPath: '', panicHotkey: '^!End', failHotkey: '^!f', pauseHotkey: '^!Home', skipHotkey: '^!PgDn' },
  // Deine Tasten in CS2 (AutoHotkey-Namen). Anpassen, falls du sie umgebaut hast.
  keys: {
    primary: '1', secondary: '2', knife: '3', grenades: '4', c4: '5',
    last: 'q', walk: 'Shift', use: 'e', drop: 'g', duck: 'LCtrl', inspect: 'f',
    flash: '7',                              // deine Taste für die Blendgranate
    forward: 'w', left: 'a', back: 's', right: 'd',
    jump: 'Space', scoreboard: 'Tab', buy: 'b', // Standard-CS2-Tasten für Springen, Scoreboard und Kaufmenü
    // Interne Binds (Nummernblock, weil Source/CS2 F13-F24 nicht kennt). Nur ändern, wenn du sie selbst belegt hast.
    gHe: 'Numpad7', gFlash: 'Numpad8', gSmoke: 'Numpad9', gMolly: 'Numpad4', gDecoy: 'Numpad5',
    xhOff: 'Numpad1', xhOn: 'Numpad2', xhColor: 'Numpad3',
    fireOff: 'NumpadDiv', fireOn: 'NumpadMult', zoomOff: 'NumpadSub', zoomOn: 'NumpadAdd',
    // Fadenkreuz riesig, Maus invertieren und deren gemeinsame Wiederherstellung (nur eine Aktion läuft je gleichzeitig)
    xhBig: 'Numpad0', mouseInv: 'NumpadEnter', restoreExtra: 'NumpadDot',
    // Eigener Bind für 'letzte Waffe' (lastinv) - unabhängig davon, was der Streamer auf Q gelegt hat.
    lastInv: 'Numpad6',
  },
  // queueWaitSec: 0 (Standard, bisheriges Verhalten) = bei voller
  // Warteschlange sofort erstatten; >0 = bis zu so viele Sekunden auf einen freien Platz warten,
  // bevor erstattet wird. Ein bestehender Nutzer merkt beim Update nichts (Standard = altes Verhalten).
  engine: { maxQueue: 3, holdTimeoutSec: 180, roundMaxSec: 125, autoRefund: true, queueWaitSec: 0 },
  contract: { distinctViewers: 2 },
  overlay: { sound: true, brand: product.brand, accent: product.accent, history: true, top: true, historyCount: 5, topCount: 5, topMode: 'both', topRotateSec: 12, reduceFlash: false, layout: {}, hidden: [], optIn: ['banner', 'hud'], statsLayout: 'row', bannerMode: 'both', autoStack: true, styles: {}, customCss: '', customSound: null, customImage: null }, // layout: { panelId: { x, y } } in Prozent (0-100), per Drag & Drop im Dashboard gesetzt. Fehlt ein Panel hier, bleibt es bei seiner festen Standardposition im Overlay-CSS. customSound/customImage: { name, mime, filename } oder null - die Datei selbst liegt in data/uploads/, siehe setOverlayAsset().
  pz: { balance: 'balanced', mercy: true, pzDir: '', directionMode: 'all', hardcore: { ...HARDCORE_DEFAULT }, overlayLite: false, situation: { ...SITUATION_DEFAULTS }, rescue: { ...RESCUE_DEFAULTS }, itemStories: { ...ITEM_STORIES_DEFAULTS } }, // Project Zomboid: Balance-Modell (gentle | balanced | hard), eigener Zomboid-Ordner (leer = Benutzerordner\Zomboid)
  season: { lengthDays: 7 }, // Zeitraum für das Season-Chaos-Score-Ranking (Alleinstellungsmerkmal ggü. Crowd Control); läuft automatisch ab, im Dashboard auch jederzeit von Hand eine neue Season starten.
  // das bisher fest "Chaos Overload" genannte Ziel bei 100% ist jetzt ein
  // frei benennbares, aus mehreren Schwellen bestehendes "Community-Ziel" - die Standard-Einstellung
  // hier entspricht exakt dem bisherigen, immer schon vorhandenen Verhalten (eine Schwelle bei 100,
  // zufälliger Effekt aus dem Pool, zählt Punkte UND Bits zusammen), damit ein bestehender Nutzer
  // beim Update ohne jede Änderung weiterläuft. basis: 'points' | 'bits' | 'both'. Jede Schwelle:
  // { id, name, value, actionId } - actionId: null heißt "zufälliger Effekt aus dem aktivierten Pool"
  // (wie bisher), sonst eine feste, vom Streamer gewählte Aktions-ID (Kanalpunkte- oder Bits-Pool).
  communityGoal: { name: 'Chaos Overload', basis: 'both', thresholds: [{ id: 'overload', name: 'Chaos Overload', value: 100, actionId: null }] },
  // Verantwortung als Produktmerkmal, nicht nur Text im Kleingedruckten:
  // riskAcknowledgedAt wird einmalig beim Setup gesetzt (kein Start ohne diese Zustimmung, siehe
  // readiness() in server.js) - gilt einheitlich für jedes Spiel-Profil, auch zukünftige.
  consent: { riskAcknowledgedAt: null },
  // kritische Tasten (Enter, Escape, Alt, ... -
  // siehe src/keys.js) dürfen in lokalen Aktionen erst verwendet werden, nachdem sie hier
  // ausdrücklich freigegeben wurden. Wird NIE aus einem Preset importiert.
  // KEINE stillschweigende Freigabe beim Update. Wer schon vorher
  // selbst eine kritische Taste belegt hatte, behält die Belegung, wird aber im Dashboard gefragt
  // (siehe pendingCriticalKeys). criticalDeclined: Gruppen, zu denen der Nutzer "nein" gesagt hat -
  // nur damit die Nachfrage nicht bei jedem Start wiederkommt.
  input: { criticalKeys: [], criticalDeclined: [] },
  // "Auto-Lebendig" - wenn eine einstellbare Zeit lang niemand etwas
  // ausgelöst hat, darf ChaosCore optional selbst eine harmlose Aktion aus einer eigens dafür
  // gewählten Whitelist auslösen (nie aus dem vollen Aktions-Pool). Standardmäßig AUS und mit
  // leerer Whitelist, damit ein bestehender Nutzer beim Update ohne jede Verhaltensänderung
  // weiterläuft. idleSec: Sekunden ohne echte Einlösung, bis ausgelöst wird.
  autoIdle: { enabled: false, idleSec: 300, whitelist: [] },
  // Helfer gegen Chaos (siehe config-settings.js: normalizeFactions) - ab Werk aus
  factions: { enabled: false, softenCost: 3 },
  // Zuschauer-Seite (viewer-page.js): öffentliche Adresse der exportierten Seite, Momente/Namen zeigen
  viewerPage: { ...VIEWER_PAGE_DEFAULT },
  legends: { ...LEGEND_DEFAULTS }, // Schwellen der Zuschauer-Legenden (0 = Titel aus)
  // ChaosCore meldet sich selbst im Chat (ausgelöster Effekt, Season
  // endet in Kürze, neuer Season-Sieger) und beantwortet eigene, statische Befehle - bewusst KEIN
  // Nachbau von Nightbot/StreamElements (keine Moderation, keine Verlosungen). Standardmäßig AUS
  // (braucht ohnehin die optionalen CHAT_SCOPES, siehe oben), damit ein bestehender Nutzer beim
  // Update ohne Verhaltensänderung weiterläuft. commands: [{ id, trigger, response, enabled }].
  chat: { enabled: false, announceEffect: true, announceSeasonEndingSoon: true, announceSeasonWinner: true, cooldownSec: 10, commands: [] },
  // Bits-Menü (bits-menu.js): 100 Bits = 1 Minute, Stichwort in der Cheer-Nachricht wählt den Effekt.
  bitsMenu: structuredClone(BITS_MENU_DEFAULT),
  // Bits-Guthaben: nicht gelaufene Bits-Zeit läuft automatisch weiter (autoResume) und der Zuschauer
  // bekommt im Chat Bescheid (announce, nur wenn die Chat-Funktion an ist).
  bitsCredit: { autoResume: true, announce: true },
  // Bits-Vorrang: Bits-Effekte laufen vor wartenden Kanalpunkte-Effekten. Kanalpunkte-Schutz: nach
  // maxInRow Bits-Effekten hintereinander ist ein Kanalpunkte-Effekt dran, und keiner wartet länger
  // als maxWaitSec.
  bitsPriority: { enabled: true, maxInRow: 2, maxWaitSec: 180 },
  // Spielmodus-Sperre (CS2, über den Spielzustand): in diesen Modi laufen keine Effekte, weil dort
  // fremde Mitspieler mitverlieren würden. Kanalpunkte werden erstattet, Bits gutgeschrieben.
  modeLock: { enabled: true, blocked: ['competitive', 'scrimcomp2v2', 'premier'] },
  // Gesperrte Zuschauer: lösen keine Effekte aus (Kanalpunkte zurück, Bits als Guthaben zur Entscheidung).
  viewers: { blocked: [] },
  highlights: structuredClone(HIGHLIGHT_DEFAULT),
  // Raid/Follow/Sub/Hype Train als Auslöser (stream-events.js), Standard: alles aus.
  events: structuredClone(STREAM_EVENTS_DEFAULT),
  // OBS-WebSocket (lokale Clips, System-Aktionen). Passwort liegt getrennt in data/obs-secret.json.
  obs: structuredClone(OBS_DEFAULT),
  // Lokale Clips über den OBS-Wiederholungspuffer (local-clips.js)
  localClips: structuredClone(LOCAL_CLIPS_DEFAULT),
  uploads: structuredClone(UPLOADS_DEFAULT),
  ai: structuredClone(AI_DEFAULT),
  // System-Aktionen (Experte, system-actions.js): nie in Presets/Exporten
  system: structuredClone(SYSTEM_DEFAULT),
  // Updates: 'auto' = Vorabversionen nur anbieten, wenn schon eine Vorabversion installiert ist.
  updates: { channel: 'auto' },
  // Schalter je Bereich (features.js): jeder neue Teil einzeln abschaltbar
  features: { ...FEATURES_DEFAULT },
  // Automatische Chatbefehle und Moderatorbefehle (chat-commands.js)
  commands: structuredClone(COMMANDS_DEFAULT),
  // Belohnungen pausieren, solange das Spiel nicht bereit ist (auto-pause.js)
  autoPause: { ...AUTO_PAUSE_DEFAULT },
  // Session Stats. autoStream: Sitzung startet/endet mit dem Stream.
  // chaosWindowSec: so lange nach Effekt-Ende zählt ein Tod noch als "durch Chaos". excludeModes:
  // Spielmodi (CS2: map.mode, z. B. "deathmatch"), die nicht gezählt werden - Warmup zählt nie.
  // show: welche Werte Dashboard-Kacheln und Overlay-Leiste zeigen (Reihenfolge = Anzeige).
  // failCommand: "!fail" im Chat (nur Mods/Streamer). announceChaosDeath: Chat-Meldung bei Chaos-Tod
  // (nur wenn der Chat eingeschaltet ist).
  stats: { enabled: true, autoStream: true, chaosWindowSec: 5, streakMin: 3, excludeModes: [],
    show: ['kills', 'deaths', 'kd', 'fails', 'deathsChaos'], failCommand: true, failCooldownSec: 3, announceChaosDeath: true,
    // Overlay-Teil (Panel "stats" im Layout-Editor): Design und
    // welche Elemente sichtbar sind.
    overlayTheme: 'unknown', overlay: { bar: true, split: true, torture: true, popups: true } },
};

function merge(base, extra) {
  for (const [k, v] of Object.entries(extra || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') merge(base[k], v);
    else base[k] = v;
  }
  return base;
}

export function ensureData() {
  fs.mkdirSync(DATA, { recursive: true });
}

let PRE_UX_CONFIG = false;
export const preUxConfig = () => PRE_UX_CONFIG;

export function configExists() {
  return fs.existsSync(CONFIG_FILE);
}

export function loadConfig() {
  ensureData();
  let user = {};
  try {
    user = readJsonWithRecovery(CONFIG_FILE, {}, noteRecovery).value;
  } catch (e) {
    throw new Error(`data/config.json ist kaputt: ${e.message}`);
  }
  // Erster Start nach dem Overlay-/UX-Umbau (Bereichs-Schalter fehlen noch): server.js legt eine Sicherung an
  if (user && Object.keys(user).length && user.features === undefined) PRE_UX_CONFIG = true;
  const cfg = merge(structuredClone(DEFAULTS), user);
  ACTIVE_PROFILE = safeId(cfg.game?.profile);
  let dirty = false;
  for (const k of ['gsiToken', 'adminToken']) {
    if (!cfg.server[k]) { cfg.server[k] = crypto.randomBytes(16).toString('hex'); dirty = true; }
  }
  validatePortable(cfg);
  if (!Number.isInteger(cfg.server.port) || cfg.server.port < 1024 || cfg.server.port > 65535) throw new Error('server.port muss zwischen 1024 und 65535 liegen.');
  if (!/^[A-Za-z0-9.:-]{1,64}$/.test(cfg.server.host)) throw new Error('server.host ist ungültig.');
  try { cfg.overlay.hidden = normalizeHidden(cfg.overlay.hidden); } catch { cfg.overlay.hidden = []; }
  cfg.overlay.optIn = Array.isArray(cfg.overlay.optIn) ? cfg.overlay.optIn.filter((id) => OPT_IN_PANELS.includes(id)) : [];
  if (!['row', 'column'].includes(cfg.overlay.statsLayout)) cfg.overlay.statsLayout = 'row';
  if (!['both', 'points', 'bits'].includes(cfg.overlay.bannerMode)) cfg.overlay.bannerMode = 'both';
  if (typeof cfg.overlay.autoStack !== 'boolean') cfg.overlay.autoStack = true;
  loadWindowOpts(cfg.overlay); // Verlauf, Zomboid-Statistik, Effekt-Banner (overlay-windows.js)
  if (!['auto', 'stable', 'beta'].includes(cfg.updates?.channel)) cfg.updates = { channel: 'auto' };
  cfg.bitsCredit = { autoResume: cfg.bitsCredit?.autoResume !== false, announce: cfg.bitsCredit?.announce !== false };
  try { cfg.bitsPriority = normalizeBitsPriority(cfg.bitsPriority); } catch { cfg.bitsPriority = structuredClone(DEFAULTS.bitsPriority); }
  try { cfg.modeLock = normalizeModeLock(cfg.modeLock); } catch { cfg.modeLock = structuredClone(DEFAULTS.modeLock); }
  try { cfg.factions = normalizeFactions(cfg.factions); } catch { cfg.factions = { ...FACTIONS_DEFAULT }; }
  try { cfg.viewerPage = normalizeViewerPage(cfg.viewerPage); } catch { cfg.viewerPage = { ...VIEWER_PAGE_DEFAULT }; }
  cfg.legends = normalizeLegendThresholds(cfg.legends);
  cfg.highlights = normalizeHighlights(cfg.highlights);
  cfg.events = normalizeStreamEvents(cfg.events);
  // 2.0: Fortnite-Profil entfernt - frühere Fortnite-Einstellung wird wieder CS2.
  if (cfg.game?.profile && !isKnownProfile(cfg.game.profile)) { cfg.game.profile = 'cs2'; dirty = true; }
  cfg.obs = normalizeObs(cfg.obs);
  cfg.localClips = normalizeLocalClips(cfg.localClips);
  cfg.uploads = normalizeUploads(cfg.uploads);
  cfg.ai = normalizeAi(cfg.ai);
  cfg.system = normalizeSystem(cfg.system, { profiles: profileIds() });
  cfg.viewers = { blocked: (Array.isArray(cfg.viewers?.blocked) ? cfg.viewers.blocked : [])
    .filter((v) => v && typeof v.id === 'string' && v.id.length <= 64).slice(0, 500).map((v) => ({ id: v.id, name: String(v.name || '').slice(0, 40) })) };
  try { cfg.overlay.styles = normalizeStyles(cfg.overlay.styles); } catch { cfg.overlay.styles = {}; }
  if (typeof cfg.overlay.customCss !== 'string') cfg.overlay.customCss = '';
  cfg.overlay.saved = normalizeSavedLayouts(cfg.overlay.saved); // Meine Layouts
  try { cfg.bitsMenu = normalizeBitsMenu(cfg.bitsMenu); } catch (e) { console.warn(`Bits-Menü ungültig, Standard wird benutzt: ${e.message}`); cfg.bitsMenu = normalizeBitsMenu(BITS_MENU_DEFAULT); }
  // Früher gab es nur den Schalter "Verlauf anzeigen" - der lebt jetzt als ausgeblendetes Fenster weiter.
  if (cfg.overlay.history === false) { cfg.overlay.hidden = normalizeHidden([...cfg.overlay.hidden, 'history']); cfg.overlay.history = true; }
  try { cfg.stats = normalizeStats(cfg.stats); } catch (e) { console.warn(`stats-Einstellungen ungültig, Standard wird benutzt: ${e.message}`); cfg.stats = structuredClone(DEFAULTS.stats); }
  cfg.features = normalizeFeatures(cfg.features);
  cfg.commands = normalizeCommands(cfg.commands);
  cfg.autoPause = normalizeAutoPause(cfg.autoPause);
  cfg.overlay.hud = normalizeHud(cfg.overlay.hud);
  cfg.overlay.info = normalizeInfo(cfg.overlay.info);
  cfg.overlay.chatBox = normalizeChatBox(cfg.overlay.chatBox);
  cfg.overlay.viewerStyle = normalizeViewerStyle(cfg.overlay.viewerStyle);
  if (!['de', 'en'].includes(cfg.server.locale)) cfg.server.locale = 'de'; // unbekannter Wert -> sicherer Standard statt Absturz
  if (dirty) saveConfig(cfg);
  return cfg;
}

// Prüft den Teil von cfg, der auch Teil eines exportierten/importierten Profils ist
// (Tasten, Spiel-Einstellungen, Overlay, Not-Aus-Hotkey) — ohne Server/Host/Port (maschinenspezifisch).
// Wirft bei einem ungültigen Wert; verändert cfg sonst in-place auf die normalisierten Werte.
export function validatePortable(cfg) {
  if (!isKnownProfile(cfg.game.profile)) throw new Error(`game.profile ist unbekannt: "${cfg.game.profile}". Erlaubt: ${profileIds().join(', ')}.`);
  cfg.game.games = normalizeGames(cfg.game.games, cfg.game.profile);
  if (!['gentle', 'balanced', 'hard'].includes(cfg.pz?.balance)) cfg.pz = { ...(cfg.pz || {}), balance: 'balanced' };
  if (typeof cfg.pz.pzDir !== 'string') cfg.pz.pzDir = '';
  if (!DIRECTION_MODES.includes(cfg.pz.directionMode)) cfg.pz.directionMode = 'all';
  cfg.pz.hardcore = normalizeHardcore(cfg.pz.hardcore);
  cfg.pz.overlayLite = cfg.pz.overlayLite === true;
  try { cfg.pz.situation = normalizeSituation(cfg.pz.situation || {}); } catch { cfg.pz.situation = { ...SITUATION_DEFAULTS }; }
  try { cfg.pz.rescue = normalizeRescue(cfg.pz.rescue || {}); } catch { cfg.pz.rescue = { ...RESCUE_DEFAULTS }; }
  cfg.pz.itemStories = normalizeItemStories(cfg.pz.itemStories);
  validateKeys(cfg.keys, cfg.game.profile);
  if (!['both', 'today', 'all'].includes(cfg.overlay.topMode)) throw new Error('overlay.topMode muss "both", "today" oder "all" sein.');
  cfg.overlay.topRotateSec = Math.min(120, Math.max(4, Number(cfg.overlay.topRotateSec) || 12));
  const sens = Number(cfg.game.sensitivity);
  if (!(sens > 0 && sens <= 30)) throw new Error('game.sensitivity muss eine Zahl zwischen 0.01 und 30 sein (deine CS2-Mausempfindlichkeit).');
  cfg.game.sensitivity = sens;
  const alpha = Number(cfg.game.crosshairAlpha);
  if (!Number.isInteger(alpha) || alpha < 1 || alpha > 255) throw new Error('game.crosshairAlpha muss zwischen 1 und 255 liegen.');
  const xhSize = Number(cfg.game.crosshairSize);
  if (!(xhSize >= 1 && xhSize <= 50)) throw new Error('game.crosshairSize muss zwischen 1 und 50 liegen.');
  cfg.game.crosshairSize = xhSize;
  const xhBigSize = Number(cfg.game.crosshairBigSize);
  if (!(xhBigSize >= 1 && xhBigSize <= 200)) throw new Error('game.crosshairBigSize muss zwischen 1 und 200 liegen.');
  cfg.game.crosshairBigSize = xhBigSize;
  const mPitch = Number(cfg.game.mPitch);
  if (!(mPitch > 0 && mPitch <= 1)) throw new Error('game.mPitch muss größer als 0 und höchstens 1 sein (CS2-Standard: 0.022).');
  cfg.game.mPitch = mPitch;
  const xc = cfg.game.crosshairColor;
  if (!Array.isArray(xc) || xc.length !== 3 || xc.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) {
    throw new Error('game.crosshairColor muss drei ganze Zahlen von 0 bis 255 sein (Rot, Grün, Blau), z. B. [50, 250, 50].');
  }
  if (!/^[A-Za-z0-9_.-]{1,40}$/.test(cfg.game.windowExe)) throw new Error('game.windowExe ist ungültig.');
  if (!Array.isArray(cfg.input?.criticalKeys) || cfg.input.criticalKeys.some((k) => !CRITICAL_KEY_NAMES.includes(k))) {
    throw new Error(`input.criticalKeys darf nur diese Tasten enthalten: ${CRITICAL_KEY_NAMES.join(', ')}.`);
  }
  cfg.input.criticalKeys = [...new Set(cfg.input.criticalKeys)];
  if (!Array.isArray(cfg.input.criticalDeclined)) cfg.input.criticalDeclined = [];
  cfg.input.criticalDeclined = [...new Set(cfg.input.criticalDeclined.filter((k) => CRITICAL_KEY_NAMES.includes(k) && !cfg.input.criticalKeys.includes(k)))];
  if (!/^[\^!+#]*[A-Za-z0-9]+$/.test(cfg.bridge.panicHotkey)) throw new Error('bridge.panicHotkey ist ungültig (z. B. ^!End).');
  if (cfg.bridge.failHotkey === undefined || cfg.bridge.failHotkey === null) cfg.bridge.failHotkey = '';
  if (cfg.bridge.failHotkey !== '' && !/^[\^!+#]*[A-Za-z0-9]+$/.test(cfg.bridge.failHotkey)) throw new Error('bridge.failHotkey ist ungültig (z. B. ^!f, leer = aus).');
  if (cfg.bridge.failHotkey && cfg.bridge.failHotkey.toLowerCase() === cfg.bridge.panicHotkey.toLowerCase()) throw new Error('Fail-Hotkey und Not-Aus-Hotkey dürfen nicht gleich sein.');
  for (const k of ['pauseHotkey', 'skipHotkey']) {
    // Ungültig oder doppelt: still ausschalten statt den Start zu verweigern (neue, optionale Tasten).
    const v = typeof cfg.bridge[k] === 'string' ? cfg.bridge[k].trim() : '';
    cfg.bridge[k] = HOTKEY_RE.test(v) ? v : '';
  }
  { const seen = new Set(); for (const k of HOTKEY_FIELDS) { const v = (cfg.bridge[k] || '').toLowerCase(); if (!v) continue; if (seen.has(v) && k !== 'panicHotkey') cfg.bridge[k] = ''; seen.add(v); } }
  const seasonDays = Math.round(Number(cfg.season?.lengthDays));
  if (!(seasonDays >= 1 && seasonDays <= 90)) throw new Error('season.lengthDays muss zwischen 1 und 90 liegen.');
  cfg.season.lengthDays = seasonDays;
  const idleSec = Math.round(Number(cfg.autoIdle?.idleSec));
  if (!(idleSec >= 30 && idleSec <= 3600)) throw new Error('autoIdle.idleSec muss zwischen 30 und 3600 liegen.');
  cfg.autoIdle.idleSec = idleSec;
  // Warteschlangen-Politik.
  const maxQueue = Math.round(Number(cfg.engine?.maxQueue));
  if (!(maxQueue >= 1 && maxQueue <= 50)) throw new Error('engine.maxQueue muss zwischen 1 und 50 liegen.');
  cfg.engine.maxQueue = maxQueue;
  const queueWaitSec = Math.round(Number(cfg.engine?.queueWaitSec));
  if (!(queueWaitSec >= 0 && queueWaitSec <= 120)) throw new Error('engine.queueWaitSec muss zwischen 0 und 120 liegen.');
  cfg.engine.queueWaitSec = queueWaitSec;
}

export function saveConfig(cfg) {
  ensureData();
  ACTIVE_PROFILE = safeId(cfg.game?.profile);
  writeJsonAtomic(CONFIG_FILE, cfg);
}

// Verantwortung als Produktmerkmal: die eine, generelle Zustimmung,
// mit Zeitstempel protokolliert statt nur angezeigt und vergessen - einmalig beim Setup, deckt
// jedes Spiel gleich ab ("ChaosCore führt jede Aktion zuverlässig aus, eine Anti-Cheat-Reaktion
// kann nicht ausgeschlossen werden") - ohne das kein Start, siehe readiness() in server.js.
export function acknowledgeRisk(cfg) {
  cfg.consent.riskAcknowledgedAt = new Date().toISOString();
  saveConfig(cfg);
  return cfg.consent.riskAcknowledgedAt;
}

export function readJson(file, fallback) {
  try {
    return readJsonWithRecovery(file, fallback, noteRecovery).value;
  } catch (e) {
    throw new Error(`${path.basename(file)} ist kaputt: ${e.message}`);
  }
}

// Dateien, die beim Lesen unlesbar waren und aus ihrer Sicherungskopie (.bak) wiederhergestellt wurden.
// Die Diagnose zeigt sie an, damit der Streamer weiß, dass die letzte Änderung eventuell fehlt.
export const recoveredFiles = [];
function noteRecovery(file, brokenFile) {
  if (recoveredFiles.some((r) => r.file === path.basename(file))) return;
  recoveredFiles.push({ file: path.basename(file), brokenFile: path.basename(brokenFile || ''), at: new Date().toISOString() });
  console.warn(`${path.basename(file)} war unlesbar und wurde aus der letzten Sicherungskopie wiederhergestellt (kaputte Datei: ${path.basename(brokenFile || '-')}).`);
}

function writePrivate(file, obj) {
  ensureData();
  writeJsonAtomic(file, obj, { mode: 0o600, backup: false });
  try { fs.chmodSync(file, 0o600); } catch { /* Windows */ }
}

// Twitch-Login: unter Windows verschlüsselt (secret-store.js). Eine alte, unverschlüsselte Datei wird
// beim ersten Lesen gleich umgestellt. Lässt sich eine Datei nicht entschlüsseln (z. B. auf einen
// anderen PC kopiert), gilt der Login als abgelaufen - das Dashboard bietet dann die Neu-Anmeldung.
export function loadTokens() {
  const raw = readJson(TOKEN_FILE, null);
  if (!raw) return null;
  if (typeof raw.protected === 'string') {
    try { return JSON.parse(unprotect(raw.protected)); }
    catch (e) { console.warn(`Twitch-Login konnte nicht entschlüsselt werden (${e.message}) - bitte neu anmelden.`); return null; }
  }
  if (cryptoAvailable()) { try { saveTokens(raw); } catch { /* bleibt vorerst unverschlüsselt */ } }
  return raw;
}
export function saveTokens(t) {
  if (cryptoAvailable()) {
    try { return writePrivate(TOKEN_FILE, { protected: protect(JSON.stringify(t)), v: 1 }); }
    catch (e) { console.warn(`Twitch-Login konnte nicht verschlüsselt werden (${e.message}) - wird ohne Verschlüsselung gespeichert.`); }
  }
  return writePrivate(TOKEN_FILE, t);
}
export const tokensProtected = () => typeof readJson(TOKEN_FILE, null)?.protected === 'string';
// p: Spiel (Standard: das aktive). Beim Spielwechsel braucht der Server auch die Zuordnung des vorigen Spiels.
export const loadRewardMap = (p) => readJson(rewardFile(p), {});
export const saveRewardMap = (m, p) => writePrivate(rewardFile(p), m);
// Nach dem großen Twitch-Abgleich (alle ChaosCore-Belohnungen gelöscht): Zuordnungen aller Spiele leeren.
export function clearAllRewardMaps() {
  let names = [];
  try { names = fs.readdirSync(DATA).filter((n) => /^rewards(-[a-z0-9]{1,20})?\.json$/.test(n)); } catch { return; }
  for (const n of names) { try { writePrivate(path.join(DATA, n), {}); } catch { /* weiter */ } }
}
// Belohnungs-Ids, die IRGENDEINEM Spiel gehören (für den Titel-Abgleich: nie die Belohnung eines
// anderen Spiels übernehmen).
export function allLinkedRewardIds() {
  const ids = new Set();
  let names = [];
  try { names = fs.readdirSync(DATA).filter((n) => /^rewards(-[a-z0-9]{1,20})?\.json$/.test(n)); } catch { return ids; }
  for (const n of names) { try { for (const k of Object.keys(readJson(path.join(DATA, n), {}))) ids.add(k); } catch { /* kaputt: ignorieren */ } }
  return ids;
}

export * from './config-overlay.js';
export * from './config-settings.js';
export * from './config-actions.js';
export * from './config-profile.js';
