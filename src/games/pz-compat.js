// Versionswächter für Project Zomboid: Die Mod meldet die Spielversion im Herzschlag (gameVersion, z. B. "42.21.0").
// ChaosCore vergleicht sie mit dem, wofür die Mod gebaut und geprüft ist:
//   ok           Build 42 im geprüften Bereich
//   untested     Build 42, aber neuer als der zuletzt geprüfte Stand: alles läuft, das Dashboard warnt
//   unsupported  anderer Haupt-Build (z. B. 41): Effekte werden abgelehnt, statt halb zu laufen
//   unknown      ältere Mod ohne Versionsmeldung: nur ein Hinweis
// DISABLE: Bausteine, die ab einer bestimmten Spielversion nachweislich kaputt sind, werden dort abgeschaltet
// (Liste füllt sich aus Ingame-Tests; leer heißt: nichts bekannt).
export const PZ_COMPAT = {
  major: 42,
  testedFrom: '42.13.0', // ab hier läuft die Mod laut Testplan (Build 42 unstable seit Dezember 2024)
  testedUpTo: '42.22.0', // neuester Stand, gegen den die Lua-Namen geprüft wurden
  disable: [], // { from: '42.23.0', to?: '42.24.9', blocks: ['weather'], why: '...' }
};

const parts = (v) => String(v || '').replace(/^[^\d]*/, '').split(/[.\s-]/).slice(0, 3).map((x) => Number.parseInt(x, 10) || 0);
export function cmpVersion(a, b) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1;
  return 0;
}
export const validVersion = (v) => typeof v === 'string' && /^\d{2}\.\d{1,3}(\.\d{1,3})?/.test(v.trim());

export function compatState(gameVersion, compat = PZ_COMPAT) {
  if (!validVersion(gameVersion)) return { level: 'unknown', version: null, blocked: [] };
  const v = gameVersion.trim().slice(0, 20);
  if (parts(v)[0] !== compat.major) return { level: 'unsupported', version: v, blocked: ['*'] };
  const blocked = [...new Set(compat.disable.filter((d) => cmpVersion(v, d.from) >= 0 && (!d.to || cmpVersion(v, d.to) <= 0)).flatMap((d) => d.blocks))];
  const level = cmpVersion(v, compat.testedUpTo) > 0 ? 'untested' : cmpVersion(v, compat.testedFrom) < 0 ? 'untested' : 'ok';
  return { level, version: v, blocked };
}

// Darf dieser Baustein in dieser Spielversion laufen? Gibt null oder einen verständlichen Grund zurück.
export function versionBlocks(cmd, gameVersion) {
  const st = compatState(gameVersion);
  if (st.blocked.includes('*')) return `Diese Spielversion (${st.version}) unterstützt die ChaosCore-Mod nicht – sie ist für Build ${PZ_COMPAT.major} gebaut`;
  if (st.blocked.includes(cmd)) return `In Project Zomboid ${st.version} ist dieser Baustein abgeschaltet (bekannter Fehler in dieser Spielversion)`;
  return null;
}
