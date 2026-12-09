// Overlay-Einstellungen: Fenster, Layout, Aussehen, Vorlagen und eigene Sounds/Bilder.
// Aus config.js ausgelagert; config.js reicht alles weiter, Aufrufer importieren wie bisher aus config.js.

import { writeFileAtomic } from './atomic-file.js';
import { HISTORY_MAX, applyWindowOpts, loadWindowOpts } from './overlay-windows.js';
import fs from 'node:fs';
import path from 'node:path';
import { OVERLAY_ASSET_EXT, OVERLAY_ASSET_MAX_BYTES, OVERLAY_ASSET_MIME, UPLOADS_DIR, saveConfig } from './config.js';

// Overlay-Einstellungen aus dem Dashboard übernehmen (Farbe, Verlauf/Top an/aus, Anzahl, Modus, Sound).
// Ändert cfg direkt (dieselbe Referenz, die Engine/Server halten) und speichert.
export function applyOverlayConfig(cfg, patch) {
  const accent = String(patch.accent ?? cfg.overlay.accent);
  if (!/^#[0-9a-f]{6}$/i.test(accent)) throw new Error('Farbe muss ein Hex-Code sein, z. B. #B026FF.');
  const topMode = String(patch.topMode ?? cfg.overlay.topMode);
  if (!['both', 'today', 'all'].includes(topMode)) throw new Error('Top-Modus muss "both", "today" oder "all" sein.');
  const topRotateSec = Math.min(120, Math.max(4, Number(patch.topRotateSec ?? cfg.overlay.topRotateSec) || 12));
  const historyCount = Math.min(HISTORY_MAX, Math.max(1, Math.round(Number(patch.historyCount ?? cfg.overlay.historyCount) || 5)));
  const volume = Math.min(100, Math.max(0, Math.round(Number(patch.volume ?? cfg.overlay.volume ?? 100))));
  if (!Number.isFinite(volume)) throw new Error('Lautstärke muss zwischen 0 und 100 liegen.');
  const topCount = Math.min(15, Math.max(1, Math.round(Number(patch.topCount ?? cfg.overlay.topCount) || 5)));
  Object.assign(cfg.overlay, {
    accent,
    sound: patch.sound !== undefined ? !!patch.sound : cfg.overlay.sound,
    history: true, // Sichtbarkeit des Verlaufs steuert jetzt overlay.hidden
    top: patch.top !== undefined ? !!patch.top : cfg.overlay.top,
    reduceFlash: patch.reduceFlash !== undefined ? !!patch.reduceFlash : cfg.overlay.reduceFlash,
    historyCount, topCount, topMode, topRotateSec, volume,
  });
  if (patch.history !== undefined) {
    const h = new Set(cfg.overlay.hidden || []);
    if (patch.history) h.delete('history'); else h.add('history');
    cfg.overlay.hidden = normalizeHidden([...h]);
  }
  saveConfig(cfg);
  return cfg.overlay;
}

// Welche Overlay-Panels per Drag & Drop im Dashboard verschiebbar sind. Transiente Effekte
// (Alert, Rad, Toast) sind absichtlich nicht verschiebbar — die sind zentriert/eventgesteuert,
// kein feststehendes Panel.
export const LAYOUT_PANELS = ['chaos', 'queue', 'history', 'hall', 'effect', 'season', 'stats', 'bits'];
// Fenster, die erst eingeschaltet werden müssen (bestehende Overlays ändern sich nicht von selbst)
export const OPT_IN_PANELS = ['banner', 'hud', 'chatbox', 'situation'];
export const ALL_PANELS = [...LAYOUT_PANELS, ...OPT_IN_PANELS];

// Layout-Positionen (Drag & Drop im Dashboard) übernehmen. layout: { panelId: { x, y, scale } },
// x/y in Prozent (0-100) der 1920x1080-Overlay-Fläche, oben-links verankert. scale ist optional, 0.5-2.0, Standard 1 -
// bewusst vom Positions-Feature getrennt gehalten, aber in
// derselben Struktur, weil beides zusammen im Layout-Editor bedient wird. Ein Panel, das hier
// fehlt, bleibt bei seiner festen CSS-Standardposition/-größe in overlay.html — nichts bricht für
// Leute, die nie etwas verschieben/skalieren. Ersetzt das gesamte Layout-Objekt (nicht nur
// einzelne Panels), weil das Dashboard immer den vollständigen aktuellen Stand mitschickt.
export function applyOverlayLayout(cfg, layout) {
  cfg.overlay.layout = normalizeLayout(layout);
  saveConfig(cfg);
  return cfg.overlay.layout;
}

// Aussehen einzelner Overlay-Fenster. Feste Regler statt freiem Code, damit geteilte Presets das
// Overlay nicht beliebig verändern können. Eigenes CSS gibt es zusätzlich, aber nur lokal (wird
// weder exportiert noch importiert).
export const STYLE_PANELS = ['chaos', 'queue', 'history', 'hall', 'effect', 'season', 'bits'];
export function normalizeStyles(styles) {
  if (styles === null || styles === undefined) return {};
  if (typeof styles !== 'object' || Array.isArray(styles)) throw new Error('styles muss ein Objekt sein.');
  const out = {};
  for (const [id, st] of Object.entries(styles)) {
    if (!STYLE_PANELS.includes(id)) throw new Error(`Unbekanntes Overlay-Fenster für Stil: ${String(id).slice(0, 30)}`);
    if (!st || typeof st !== 'object') throw new Error(`Stil für "${id}" ist ungültig.`);
    const theme = st.theme ?? 'unknown';
    if (!['unknown', 'dark', 'light', 'glass'].includes(theme)) throw new Error(`Design für "${id}" muss unknown, dark, light oder glass sein.`);
    const accent = st.accent ?? '';
    if (accent !== '' && !/^#[0-9a-f]{6}$/i.test(accent)) throw new Error(`Akzentfarbe für "${id}" muss ein Hex-Code sein.`);
    const opacity = Math.round(Number(st.opacity ?? 82));
    if (!(opacity >= 0 && opacity <= 100)) throw new Error(`Deckkraft für "${id}" muss zwischen 0 und 100 liegen.`);
    const shape = st.shape ?? 'cut';
    if (!['cut', 'round'].includes(shape)) throw new Error(`Form für "${id}" muss cut oder round sein.`);
    const radius = Math.round(Number(st.radius ?? 12));
    if (!(radius >= 0 && radius <= 28)) throw new Error(`Rundung für "${id}" muss zwischen 0 und 28 liegen.`);
    out[id] = { theme, accent, opacity, shape, radius, border: st.border !== false, glow: st.glow !== false };
  }
  return out;
}
export function applyOverlayStyles(cfg, { styles, customCss } = {}) {
  if (styles !== undefined) cfg.overlay.styles = normalizeStyles(styles);
  if (customCss !== undefined) {
    const css = String(customCss ?? '');
    if (css.length > 20000) throw new Error('Eigenes CSS ist zu lang (höchstens 20.000 Zeichen).');
    if (/<\/?\s*style|<\s*script/i.test(css)) throw new Error('Eigenes CSS darf keine HTML-Tags enthalten.');
    cfg.overlay.customCss = css;
  }
  saveConfig(cfg);
  return { styles: cfg.overlay.styles, customCss: cfg.overlay.customCss };
}

// Overlay-Fenster komplett ausblenden: Liste der Panel-IDs, die im Overlay nicht erscheinen.
export function normalizeHidden(hidden) {
  if (hidden === null || hidden === undefined) return [];
  if (!Array.isArray(hidden)) throw new Error('hidden muss eine Liste von Overlay-Fenstern sein.');
  for (const id of hidden) if (!ALL_PANELS.includes(id)) throw new Error(`Unbekanntes Overlay-Fenster: ${String(id).slice(0, 30)}`);
  return ALL_PANELS.filter((id) => hidden.includes(id));
}
// Overlay in einem Schritt anordnen (Dashboard-Vorlagen, KI-Helfer, docs/OBS-LAYOUT.md):
// preset = fertige Vorlage, layout = Positionen (ersetzt das ganze Layout), visible = sichtbare Fenster,
// options = historyCount, topCount, statsLayout (row|column), bannerMode (both|points|bits), autoStack.
// Alles wird zuerst geprüft und erst dann übernommen.
export function applyOverlayArrange(cfg, { preset, layout, visible, options, windows } = {}, presetData = null) {
  const ov = cfg.overlay;
  // windows: { history: {...}, pzStats: {...}, banner: {...} } - erst an einer Kopie prüfen
  let win = null;
  if (windows !== undefined) {
    if (!windows || typeof windows !== 'object' || Array.isArray(windows)) throw new Error('windows muss ein Objekt sein.');
    win = structuredClone({ historyOpts: ov.historyOpts, pzStats: ov.pzStats, banner: ov.banner, historyCount: ov.historyCount });
    for (const [id, patch] of Object.entries(windows)) applyWindowOpts(win, id, patch);
  }
  let nextLayout = ov.layout || {}, nextHidden = ov.hidden || [], nextOptIn = ov.optIn || [];
  const opts = { ...(presetData?.options || {}), ...(options || {}) };
  const lay = layout !== undefined ? layout : presetData ? presetData.layout : undefined;
  const vis = visible !== undefined ? visible : presetData ? presetData.visible : undefined;
  if (preset !== undefined && !presetData) throw new Error('Unbekannte Vorlage.');
  if (lay !== undefined) nextLayout = normalizeLayout(lay);
  if (vis !== undefined) {
    if (!Array.isArray(vis)) throw new Error('visible muss eine Liste von Overlay-Fenstern sein.');
    for (const id of vis) if (!ALL_PANELS.includes(id)) throw new Error(`Unbekanntes Overlay-Fenster: ${String(id).slice(0, 30)}`);
    nextHidden = LAYOUT_PANELS.filter((id) => !vis.includes(id));
    nextOptIn = OPT_IN_PANELS.filter((id) => vis.includes(id));
  }
  const next = {};
  if (opts.historyCount !== undefined) { const n = Math.round(Number(opts.historyCount)); if (!(n >= 1 && n <= HISTORY_MAX)) throw new Error(`historyCount muss zwischen 1 und ${HISTORY_MAX} liegen.`); next.historyCount = n; }
  if (opts.topCount !== undefined) { const n = Math.round(Number(opts.topCount)); if (!(n >= 1 && n <= 15)) throw new Error('topCount muss zwischen 1 und 15 liegen.'); next.topCount = n; }
  if (opts.statsLayout !== undefined) { if (!['row', 'column'].includes(opts.statsLayout)) throw new Error('statsLayout muss row oder column sein.'); next.statsLayout = opts.statsLayout; }
  if (opts.bannerMode !== undefined) { if (!['both', 'points', 'bits'].includes(opts.bannerMode)) throw new Error('bannerMode muss both, points oder bits sein.'); next.bannerMode = opts.bannerMode; }
  if (opts.autoStack !== undefined) next.autoStack = !!opts.autoStack;
  Object.assign(ov, win || {}, next, { layout: nextLayout, hidden: nextHidden, optIn: nextOptIn });
  saveConfig(cfg);
  return ov;
}

export function applyOverlayHidden(cfg, hidden) {
  cfg.overlay.hidden = normalizeHidden(hidden);
  saveConfig(cfg);
  return cfg.overlay.hidden;
}

// Reine Prüfung/Normalisierung eines Layout-Objekts (ohne zu speichern) - gemeinsam für das
// Dashboard (applyOverlayLayout) und den Preset-Import.
export function normalizeLayout(layout) {
  if (layout === null || layout === undefined) return {};
  if (typeof layout !== 'object' || Array.isArray(layout)) throw new Error('layout muss ein Objekt sein.');
  const next = {};
  for (const [id, pos] of Object.entries(layout)) {
    if (!ALL_PANELS.includes(id)) throw new Error(`Unbekanntes Overlay-Panel: ${String(id).slice(0, 30)}`);
    const x = Number(pos?.x), y = Number(pos?.y);
    if (!(x >= 0 && x <= 100) || !(y >= 0 && y <= 100)) throw new Error(`Position für "${id}" muss x/y zwischen 0 und 100 sein.`);
    const entry = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    if (pos?.scale !== undefined && pos?.scale !== null) {
      const scale = Number(pos.scale);
      if (!(scale >= 0.5 && scale <= 2)) throw new Error(`Größe für "${id}" muss zwischen 0.5 und 2.0 liegen.`);
      entry.scale = Math.round(scale * 100) / 100;
    }
    next[id] = entry;
  }
  return next;
}

// ---------- Eigene Overlay-Sounds/-Bilder ----------
export function overlayAssetFile(filename) {
  return path.join(UPLOADS_DIR, filename);
}

// Base64-Eingabe prüfen (Mime erlaubt? Größe im Rahmen?) und als Datei in data/uploads/ ablegen.
// Wirft bei ungültiger Eingabe, OHNE vorher etwas zu schreiben. kind: 'sound' oder 'image'.
// Dateisignaturen ("magic bytes") der erlaubten Typen. ("importierte Medien
// müssen validiert werden"): der angegebene Mime-Typ allein ist nur eine Behauptung der Datei, die
// hochgeladen oder importiert wird - hier wird geprüft, dass der Inhalt wirklich so anfängt.
const at = (buf, off, str) => buf.length >= off + str.length && buf.subarray(off, off + str.length).toString('latin1') === str;
const OVERLAY_ASSET_SIGNATURE = {
  'image/png': (b) => at(b, 0, '\x89PNG\r\n\x1a\n'),
  'image/jpeg': (b) => at(b, 0, '\xff\xd8\xff'),
  'image/gif': (b) => at(b, 0, 'GIF87a') || at(b, 0, 'GIF89a'),
  'image/webp': (b) => at(b, 0, 'RIFF') && at(b, 8, 'WEBP'),
  'audio/wav': (b) => at(b, 0, 'RIFF') && at(b, 8, 'WAVE'),
  'audio/ogg': (b) => at(b, 0, 'OggS'),
  'audio/webm': (b) => at(b, 0, '\x1a\x45\xdf\xa3'),
  // MP3: entweder ein ID3-Kopf oder direkt ein MPEG-Audio-Frame (Sync 0xFF 0xE0-0xFF).
  'audio/mpeg': (b) => at(b, 0, 'ID3') || (b.length >= 2 && b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
};

// Prüft eine Sound-/Bild-Datei vollständig, OHNE etwas zu schreiben: Art, Mime-Typ, Base64,
// Größe, Dateisignatur. Gemeinsam für den Upload im Dashboard und für eingebettete Dateien in
// einem importierten Preset. Gibt { meta, buf } zurück oder wirft mit verständlichem Grund.
export function checkOverlayAsset(kind, { name, mime, dataBase64 }) {
  const what = kind === 'sound' ? 'Sound' : 'Bild';
  if (!['sound', 'image'].includes(kind)) throw new Error(`Unbekannte Art "${kind}".`);
  const ext = Object.hasOwn(OVERLAY_ASSET_EXT, mime) ? OVERLAY_ASSET_EXT[mime] : null;
  if (typeof mime !== 'string' || !OVERLAY_ASSET_MIME[kind].includes(mime) || !ext) {
    throw new Error(`Dateityp "${String(mime).slice(0, 60)}" ist für ${kind === 'sound' ? 'eigene Sounds' : 'eigene Bilder'} nicht erlaubt.`);
  }
  if (typeof dataBase64 !== 'string' || !dataBase64) throw new Error(`${what}-Datei ist leer.`);
  // Größe schon am Text prüfen, bevor überhaupt dekodiert wird.
  if (dataBase64.length > Math.ceil(OVERLAY_ASSET_MAX_BYTES / 3) * 4 + 4) throw new Error(`${what}-Datei ist zu groß (max. ${Math.round(OVERLAY_ASSET_MAX_BYTES / 1024)} KB).`);
  // Buffer.from(..., 'base64') wirft nie, sondern überspringt ungültige Zeichen stillschweigend.
  if (dataBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(dataBase64)) throw new Error(`${what}-Datei ist kein gültiges Base64.`);
  const buf = Buffer.from(dataBase64, 'base64');
  if (!buf.length) throw new Error(`${what}-Datei ist leer.`);
  if (buf.length > OVERLAY_ASSET_MAX_BYTES) throw new Error(`${what}-Datei ist zu groß (max. ${Math.round(OVERLAY_ASSET_MAX_BYTES / 1024)} KB).`);
  if (!OVERLAY_ASSET_SIGNATURE[mime](buf)) throw new Error(`Der Inhalt der ${what}-Datei passt nicht zum angegebenen Typ "${mime}".`);
  const cleanName = String(name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) || `eigener-${kind}`;
  return { meta: { name: cleanName, mime, filename: `overlay-${kind}.${ext}` }, buf };
}

export function setOverlayAsset(cfg, kind, { name, mime, dataBase64 }) {
  const { meta, buf } = checkOverlayAsset(kind, { name, mime, dataBase64 });
  const { filename } = meta;
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  // alte Datei dieser Art ggf. mit anderer Endung entfernen, bevor die neue geschrieben wird
  const prev = cfg.overlay[kind === 'sound' ? 'customSound' : 'customImage'];
  if (prev?.filename && prev.filename !== filename) { try { fs.unlinkSync(overlayAssetFile(prev.filename)); } catch { /* war schon weg */ } }
  writeFileAtomic(overlayAssetFile(filename), buf);
  cfg.overlay[kind === 'sound' ? 'customSound' : 'customImage'] = meta;
  saveConfig(cfg);
  return meta;
}

export function removeOverlayAsset(cfg, kind) {
  if (!['sound', 'image'].includes(kind)) throw new Error(`Unbekannte Art "${kind}".`);
  const key = kind === 'sound' ? 'customSound' : 'customImage';
  const prev = cfg.overlay[key];
  if (prev?.filename) { try { fs.unlinkSync(overlayAssetFile(prev.filename)); } catch { /* war schon weg */ } }
  cfg.overlay[key] = null;
  saveConfig(cfg);
}

// Datei zu Metadaten lesen, für die Auslieferung ans Overlay (GET /overlay-asset/<kind>).
export function readOverlayAsset(meta) {
  if (!meta?.filename) return null;
  try { return fs.readFileSync(overlayAssetFile(meta.filename)); } catch { return null; }
}

// ---------- Eigene, benannte Layouts ("Meine Layouts") ----------
// Ein Layout ist ein Schnappschuss von allem, was das Overlay-Bild ausmacht: Positionen, sichtbare Fenster,
// Aussehen und Fenster-Einstellungen. Speichern, umschalten, löschen - nie eigenes CSS und keine Dateien.
// Beim Laden wird jedes Feld wie eine neue Eingabe geprüft; kaputte Einträge fallen still heraus.
export const SAVED_MAX = 12;
const SAVED_KEYS = ['layout', 'hidden', 'optIn', 'styles', 'historyOpts', 'pzStats', 'banner', 'historyCount', 'topCount', 'statsLayout', 'bannerMode', 'autoStack'];
const savedName = (n) => {
  const s = String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40);
  if (!s) throw new Error('Bitte einen Namen für das Layout angeben.');
  return s;
};
// Prüft einen Schnappschuss und gibt eine saubere Kopie zurück (wirft bei ungültigen Werten)
function cleanSnapshot(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Layout ist ungültig.');
  const w = { historyOpts: raw.historyOpts, pzStats: raw.pzStats, banner: raw.banner, historyCount: raw.historyCount };
  loadWindowOpts(w);
  const topCount = Math.round(Number(raw.topCount));
  return {
    layout: normalizeLayout(raw.layout), hidden: normalizeHidden(raw.hidden),
    optIn: Array.isArray(raw.optIn) ? OPT_IN_PANELS.filter((id) => raw.optIn.includes(id)) : [],
    styles: normalizeStyles(raw.styles), ...w,
    topCount: topCount >= 1 && topCount <= 15 ? topCount : 5,
    statsLayout: ['row', 'column'].includes(raw.statsLayout) ? raw.statsLayout : 'row',
    bannerMode: ['both', 'points', 'bits'].includes(raw.bannerMode) ? raw.bannerMode : 'both',
    autoStack: raw.autoStack !== false,
  };
}
export function normalizeSavedLayouts(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const e of list) {
    try {
      const name = savedName(e?.name);
      if (out.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
      out.push({ name, game: ['pz', 'cs2'].includes(e.game) ? e.game : null, at: Number(e.at) || 0, ...cleanSnapshot(e) });
    } catch { /* kaputter Eintrag fällt heraus */ }
    if (out.length >= SAVED_MAX) break;
  }
  return out;
}
export const savedLayoutList = (ov) => (ov.saved || []).map((s) => ({ name: s.name, game: s.game, at: s.at, windows: ALL_PANELS.filter((id) => (LAYOUT_PANELS.includes(id) ? !s.hidden.includes(id) : s.optIn.includes(id))).length }));

// op: save (aktuelles Bild unter Namen; gleicher Name = überschreiben), apply, remove, rename (to)
export function applySavedLayout(cfg, { op, name, to } = {}) {
  const ov = cfg.overlay;
  const list = [...(ov.saved || [])];
  const nm = savedName(name);
  const i = list.findIndex((s) => s.name.toLowerCase() === nm.toLowerCase());
  if (op === 'save') {
    const snap = cleanSnapshot(Object.fromEntries(SAVED_KEYS.map((k) => [k, structuredClone(ov[k])])));
    const entry = { name: nm, game: cfg.game?.profile === 'pz' ? 'pz' : 'cs2', at: Date.now(), ...snap };
    if (i >= 0) list[i] = entry;
    else { if (list.length >= SAVED_MAX) throw new Error(`Höchstens ${SAVED_MAX} eigene Layouts. Lösche zuerst eins.`); list.push(entry); }
  } else {
    if (i < 0) throw new Error(`Kein Layout „${nm}“ gespeichert.`);
    if (op === 'apply') Object.assign(ov, cleanSnapshot(list[i])); // nimmt nur die bekannten Felder
    else if (op === 'remove') list.splice(i, 1);
    else if (op === 'rename') {
      const nn = savedName(to);
      if (list.some((s, j) => j !== i && s.name.toLowerCase() === nn.toLowerCase())) throw new Error(`Es gibt schon ein Layout „${nn}“.`);
      list[i] = { ...list[i], name: nn };
    } else throw new Error('Unbekannte Aktion für eigene Layouts.');
  }
  ov.saved = list;
  saveConfig(cfg);
  return savedLayoutList(ov);
}
