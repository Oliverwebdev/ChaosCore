// Diagnosezentrum: eine Ampel pro Dienst, verständlich formuliert, mit einem Hinweis, wo man es behebt.
// Reine Funktion über den Zustand, den der Server ohnehin kennt - prüft nichts selbst übers Netz.
//
// level: ok | warn | fail | off   (off = absichtlich ausgeschaltet, kein Problem)
// fix:   Bereich im Dashboard (data-nav), in dem man das Problem löst
import fs from 'node:fs';

const DAY = 24 * 3600 * 1000;

export function freeBytes(dir) {
  try { const s = fs.statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return null; }
}

export function healthReport(s, now = Date.now()) {
  const out = [];
  // key: Text-Schlüssel fürs Dashboard (dash.hz.<key>), vars: Platzhalter {name}; text: deutscher Klartext.
  const add = (id, level, key, text, fix = null, vars = {}) => out.push({ id, level, key, vars, text: text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)), fix });

  // Twitch
  const tw = s.twitch?.status;
  if (tw === 'connected') add('twitch', 'ok', 'twOk', 'Verbunden als {login}', null, { login: s.twitch.login || '?' });
  else if (tw === 'reconnecting') add('twitch', 'warn', 'twRe', 'Verbindung wird wiederhergestellt …');
  else if (tw === 'auth_failed') add('twitch', 'fail', 'twAuth', 'Anmeldung abgelaufen – bitte neu bei Twitch anmelden', 'settings');
  else add('twitch', 'fail', 'twOff', 'Nicht verbunden', 'settings');

  // Spiel
  const gname = s.game?.name || 'Spiel';
  if (s.game?.kind === 'mod') {
    const l = s.game.link;
    if (!l?.connected) add('game', 'warn', 'modOff', '{game}: Die ChaosCore-Mod meldet sich nicht – Spiel starten und die Mod im Spielstand aktivieren (nur Einzelspieler, nicht auf Mehrspieler-Servern)', 'effects', { game: gname });
    else if (l.paused) add('game', 'ok', 'modPaused', '{game}: verbunden, Spiel pausiert – Effekte warten', null, { game: gname });
    else if (!l.alive) add('game', 'warn', 'modDead', '{game}: verbunden, aber keine lebende Spielfigur', 'effects', { game: gname });
    else if (l.compat?.level === 'unsupported') add('game', 'fail', 'modVersionBad', '{game} {v}: Die ChaosCore-Mod ist für Build 42 gebaut – Effekte werden abgelehnt', 'effects', { game: gname, v: l.compat.version })
    else if (l.compat?.level === 'untested') add('game', 'warn', 'modVersionNew', '{game} {v}: Diese Spielversion ist noch nicht mit ChaosCore geprüft – Stream-Check in der Testwelt empfohlen', 'effects', { game: gname, v: l.compat.version })
    else if (l.missing?.length) add('game', 'warn', 'modMissing', '{game}: verbunden, {n} Gegenstand/Gegenstände fehlen in dieser Spielversion', 'effects', { game: gname, n: l.missing.length });
    else add('game', 'ok', 'modOk', '{game}: Mod verbunden, Figur lebt', null, { game: gname });
  } else if (s.game?.supportsGsi === false) add('game', 'off', 'gameNoGsi', '{game}: ohne Spielzustand', null, { game: gname });
  else if (s.gsi?.connected) add('game', 'ok', s.gsi.live ? 'gameLive' : 'gameOk', s.gsi.live ? '{game} meldet sich (in einer Runde)' : '{game} meldet sich', null, { game: gname });
  else add('game', 'warn', 'gameOff', '{game} meldet sich nicht – läuft es? Effekte warten, bis es sich meldet', 'effects', { game: gname });

  // Tasten-Effekte
  if (s.bridge?.kind === 'ahk') add('bridge', 'ok', 'ahkOk', 'AutoHotkey bereit (Tasten-Effekte und Hotkeys)');
  else if (s.bridge?.kind === 'mock') add('bridge', 'warn', 'ahkMock', 'Testmodus: Tasten-Effekte werden nur simuliert');
  else add('bridge', 'fail', 'ahkOff', 'AutoHotkey fehlt – Tasten-Effekte und Hotkeys gehen nicht', 'settings');

  // Overlay
  if (s.overlayClients > 0) add('overlay', 'ok', 'ovOk', 'Overlay ist geöffnet ({n}×)', null, { n: s.overlayClients });
  else add('overlay', 'warn', 'ovOff', 'Kein Overlay verbunden – ist die Browserquelle in OBS aktiv?', 'overlay');

  // OBS (optional)
  const obs = s.obs?.status;
  if (!s.obs?.enabled) add('obs', 'off', 'obsDis', 'OBS-Verbindung aus (nur für lokale Clips nötig)');
  else if (obs === 'connected') add('obs', 'ok', 'obsOk', 'OBS verbunden');
  else if (obs === 'auth_failed') add('obs', 'fail', 'obsAuth', 'OBS lehnt das Passwort ab', 'obs');
  else add('obs', 'warn', 'obsOff', 'OBS nicht erreichbar – läuft OBS mit eingeschaltetem WebSocket?', 'obs');

  // KI (optional)
  if (!s.ai?.provider) add('ai', 'off', 'aiDis', 'KI nicht eingerichtet (optional)');
  else if (s.ai.connected) add('ai', 'ok', 'aiOk', 'KI bereit ({p})', null, { p: s.ai.provider });
  else add('ai', 'warn', 'aiOff', 'KI eingerichtet, aber nicht erreichbar', 'highlights');

  // Uploads (Zusatzmodul)
  if (!s.uploads?.enabled) add('uploads', 'off', 'upDis', 'Uploads aus (Zusatzmodul)');
  else {
    const con = ['youtube', 'tiktok'].filter((p) => s.uploads.accounts?.[p]?.connected);
    const err = (s.uploads.queue || []).filter((j) => j.status === 'error').length;
    if (err) add('uploads', 'warn', 'upErr', '{n} Upload(s) fehlgeschlagen', 'highlights', { n: err });
    else if (con.length) add('uploads', 'ok', 'upOk', 'Verbunden: {list}', null, { list: con.map((p) => (p === 'youtube' ? 'YouTube' : 'TikTok')).join(', ') });
    else add('uploads', 'warn', 'upNone', 'Uploads an, aber kein Konto verbunden', 'highlights');
  }

  // Sicherungen
  const last = s.backups?.[0];
  if (!last) add('backups', 'warn', 'bkNone', 'Noch keine Sicherung', 'system');
  else if (now - last.created > 7 * DAY) add('backups', 'warn', 'bkOld', 'Letzte Sicherung ist {days} Tage alt', 'system', { days: Math.floor((now - last.created) / DAY) });
  else add('backups', 'ok', 'bkOk', '{n} Sicherung(en) vorhanden', null, { n: s.backups.length });

  // Speicherplatz (Clips brauchen Platz)
  if (s.freeBytes == null) add('disk', 'off', 'diskUnk', 'Freier Speicher unbekannt');
  else {
    const gb = s.freeBytes / 1024 ** 3;
    add('disk', gb < 1 ? 'fail' : gb < 5 ? 'warn' : 'ok', gb < 5 ? 'diskLow' : 'diskOk', gb < 5 ? '{gb} GB frei – Clips brauchen Platz' : '{gb} GB frei', gb < 5 ? 'obs' : null, { gb: gb.toFixed(gb < 10 ? 1 : 0) });
  }

  // Zugangsdaten: unter Windows verschlüsselt (DPAPI); klappt das nicht, speichert ChaosCore sie als Notweg im
  // Klartext. Das soll man sehen, nicht nur im Protokoll lesen.
  if (s.secrets?.available === false) add('secrets', 'off', 'secOff', 'Zugangsdaten: Verschlüsselung gibt es nur unter Windows');
  else if (s.secrets?.plain?.length) add('secrets', 'warn', 'secPlain', 'Unverschlüsselt gespeichert: {list} – einmal neu eintragen, dann wird verschlüsselt', 'system', { list: s.secrets.plain.join(', ') });
  else if (s.secrets) add('secrets', 'ok', 'secOk', 'Zugangsdaten verschlüsselt gespeichert');

  // Fehler im Protokoll (letzte 15 Minuten)
  const errs = (s.log || []).filter((l) => / ERROR /.test(l) && now - Date.parse(l.slice(0, 24)) < 15 * 60 * 1000).length;
  if (errs) add('log', 'warn', 'logErr', '{n} Fehler im Protokoll in den letzten 15 Minuten – Details im Fehlerbericht', null, { n: errs });
  else add('log', 'ok', 'logOk', 'Keine neuen Fehler im Protokoll');

  const order = { fail: 0, warn: 1, ok: 2, off: 3 };
  const worst = out.reduce((w, x) => (order[x.level] < order[w] ? x.level : w), 'ok');
  return { overall: worst, items: out, at: now };
}
