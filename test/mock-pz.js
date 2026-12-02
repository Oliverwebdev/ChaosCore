// Nachgebaute ChaosCore-Mod für Project Zomboid (gleiches Datei-Protokoll wie CCBridge.lua), für run-test.js.
// Die echte Lua-Mod prüft test/pz-mod-lua.py gegen nachgebaute Spiel-Funktionen.
import fs from 'node:fs';
import path from 'node:path';

export function startPzMock(luaDir, { pollMs = 30 } = {}) {
  fs.mkdirSync(luaDir, { recursive: true });
  const st = { running: true, paused: false, alive: true, hp: 90, hours: 5, kills: 10, ccDown: 0, lcSurvived: 0, lcFailed: 0, boot: 'mock', calls: [], answer: {}, lastSeq: {}, results: [], missing: [] };
  const f = (n) => path.join(luaDir, n);
  const read = (n) => { try { return JSON.parse(fs.readFileSync(f(n), 'utf8')); } catch { return null; } };
  const write = (n, v) => { fs.writeFileSync(`${f(n)}.m`, JSON.stringify(v)); fs.renameSync(`${f(n)}.m`, f(n)); };
  const timer = setInterval(() => {
    if (!st.running) return;
    write('chaoscore_status.json', { v: 1, mod: '1.5.0', boot: st.boot, t: Date.now() / 1000, inGame: true, alive: st.alive, paused: st.paused, hp: st.hp, zombiesNear: 0, lastSeq: st.lastSeq, missing: st.missing, active: [], hours: st.alive ? st.hours : 0, hour: st.hour ?? 12, outside: true, kills: st.alive ? st.kills : 0, ccDown: st.ccDown, lcSurvived: st.lcSurvived, lcFailed: st.lcFailed, ...(st.track ? { track: st.track } : {}), ...(st.guards ? { guards: { list: st.guards, events: [], seq: 0 } } : {}), ...(st.now ? { now: { ...st.now, world: st.now.world + (Date.now() - st.now.t0) / 1000 * 0.4 } } : {}) });
    if (st.paused) return;
    const doc = read('chaoscore_cmd.json');
    if (!doc?.list) return;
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
  return { st, stop() { clearInterval(timer); st.running = false; } };
}
