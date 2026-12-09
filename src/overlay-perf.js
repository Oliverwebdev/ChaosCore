// Leistung der Overlays in OBS: Jede Overlay-Seite misst sich selbst (Bilder pro Sekunde, Zeit in langen
// Aufgaben, Anzahl der Elemente) und meldet das einmal pro Minute. ChaosCore kann OBS nicht von außen messen,
// die Seite selbst schon. Nur im Speicher, nur Zahlen. Die Meldung braucht kein Passwort (OBS hat keins),
// darum: nur vom eigenen Rechner (Absender-Prüfung im Server), strenge Prüfung der Werte, Rate-Limit,
// höchstens 12 Overlays, alte Meldungen verfallen.

export const STALE_MS = 180_000;
const MIN_GAP_MS = 5_000;
const MAX_IDS = 12;
// Ab hier gilt ein Overlay als schwer: viel Zeit in langen Aufgaben (blockiert den Browser in OBS)
// oder deutlich weniger Bilder pro Sekunde, als OBS mindestens zeigt.
export const HEAVY_LONG_MS = 300; // pro Minute
export const LOW_FPS = 20;

const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 10) / 10 : null; };

export function normalizeReport(b) {
  if (!b || typeof b !== 'object') return null;
  const id = String(b.id ?? 'all').trim().slice(0, 40).replace(/[^a-z0-9,_-]/gi, '') || 'all';
  const fps = num(b.fps, 0, 240), longMs = num(b.longMs, 0, 60_000), nodes = num(b.nodes, 0, 200_000);
  if (fps === null || longMs === null || nodes === null) return null;
  return { id, fps, longMs, nodes: Math.round(nodes), lite: b.lite === true };
}

export function verdict(r) {
  if (r.longMs >= HEAVY_LONG_MS) return 'heavy';
  if (r.fps > 0 && r.fps < LOW_FPS) return 'slow';
  return 'ok';
}

export class OverlayPerf {
  constructor({ now = () => Date.now() } = {}) { this.now = now; this.map = new Map(); }

  // false = abgelehnt (ungültig, zu oft oder zu viele Overlays)
  report(body) {
    const r = normalizeReport(body);
    if (!r) return false;
    const t = this.now();
    this.prune(t);
    const prev = this.map.get(r.id);
    if (prev && t - prev.at < MIN_GAP_MS) return false;
    if (!prev && this.map.size >= MAX_IDS) return false;
    this.map.set(r.id, { ...r, at: t });
    return true;
  }

  prune(t = this.now()) { for (const [k, v] of this.map) if (t - v.at > STALE_MS) this.map.delete(k); }

  list() {
    this.prune();
    return [...this.map.values()].map((r) => ({ ...r, verdict: verdict(r) })).sort((a, b) => a.id.localeCompare(b.id));
  }
}
