// Nachgebaute ChaosCore-Mod für Project Zomboid (gleiches Datei-Protokoll wie CCBridge.lua), für run-test.js.
// Die echte Lua-Mod prüft test/pz-mod-lua.py gegen nachgebaute Spiel-Funktionen.
import fs from 'node:fs';
import path from 'node:path';

export function startPzMock(luaDir, { pollMs = 30 } = {}) {
  fs.mkdirSync(luaDir, { recursive: true });
  const st = { running: true, paused: false, alive: true, hp: 90, hours: 5, kills: 10, ccDown: 0, lcSurvived: 0, lcFailed: 0, boot: 'mock', primed: true, calls: [], answer: {}, lastSeq: {}, results: [], missing: [] };
  const f = (n) => path.join(luaDir, n);
  const read = (n) => { try { return JSON.parse(fs.readFileSync(f(n), 'utf8')); } catch { return null; } };
  const write = (n, v) => { fs.writeFileSync(`${f(n)}.m`, JSON.stringify(v)); fs.renameSync(`${f(n)}.m`, f(n)); };
  const timer = setInterval(() => {
    if (!st.running) return;
    const cmdDoc = read('chaoscore_cmd.json');
    const hud = cmdDoc?.opts?.hud && st.alive ? { v: 1, boot: st.boot, ev: st.hudEv || [], evN: (st.hudEv || []).length, stats: { hunger: 30, panic: 0 }, moodles: { hungry: 1 }, body: st.body || [], infected: !!st.infected, hands: { r: { name: 'Axt', cond: 80 } }, load: { w: 10, max: 15 }, char: { name: 'Mock Mann' } } : null;
    write('chaoscore_status.json', { v: 1, mod: '1.7.0', ...(hud ? { hud } : {}), boot: st.boot, t: Date.now() / 1000, inGame: true, alive: st.alive, paused: st.paused, hp: st.hp, zombiesNear: 0, lastSeq: st.lastSeq, missing: st.missing, active: [], hours: st.alive ? st.hours : 0, hour: st.hour ?? 12, outside: true, save: st.save || 'Mein Spielstand', protect: false, kills: st.alive ? st.kills : 0, ...(st.stories ? { stories: st.stories } : {}), ccDown: st.ccDown, lcSurvived: st.lcSurvived, lcFailed: st.lcFailed, ...(st.track ? { track: st.track } : {}) });
    if (st.paused) return;
    const doc = cmdDoc;
    if (!doc?.list) return;
    // wie CCBridge.lua nach dem Laden: was schon in der Datei steht, wird nicht nachgeholt
    if (!st.primed) { st.primed = true; st.lastSeq[doc.session] = Math.max(st.lastSeq[doc.session] || 0, ...doc.list.map((c) => c.seq)); return; }
    let changed = false;
    for (const c of doc.list) {
      if (c.seq <= (st.lastSeq[doc.session] || 0)) continue;
      st.lastSeq[doc.session] = c.seq;
      st.calls.push(c);
      const ans = typeof st.answer[c.cmd] === 'function' ? st.answer[c.cmd](c) : st.answer[c.cmd];
      st.results.push({ session: doc.session, seq: c.seq, ...(ans || { ok: true, info: {} }) });
      changed = true;
    }
    if (changed) write('chaoscore_res.json', { v: 1, boot: 'mock', results: st.results.slice(-30) });
  }, pollMs);
  // Spiel/Mod startet neu: kein Herzschlag für ms, danach neue Boot-Kennung, Zähler im Speicher leer
  const restart = (ms) => { st.running = false; setTimeout(() => { st.boot = `mock-${Date.now()}`; st.lastSeq = {}; st.results = []; st.primed = false; st.running = true; }, ms); };
  return { st, restart, stop() { clearInterval(timer); st.running = false; } };
}
