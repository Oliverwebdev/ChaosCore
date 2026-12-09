// Dashboard - Diagnosezentrum: Ampel pro Dienst (Server: src/health.js), mit Sprung zum passenden Bereich.
const HZ_ICON = { ok: '●', warn: '▲', fail: '✖', off: '○' };
const HZ_NAMES = { twitch: 'Twitch', game: ['dash.hzGame', 'Spiel'], bridge: 'AutoHotkey', overlay: 'Overlay', obs: 'OBS', ai: ['dash.hzAi', 'KI'], uploads: 'Uploads', backups: ['dash.bkHeading', 'Sicherungen'], disk: ['dash.hzDisk', 'Speicher'], log: ['dash.hzLog', 'Protokoll'], secrets: ['dash.hzSecrets', 'Zugangsdaten'] };
const hzName = (id) => (Array.isArray(HZ_NAMES[id]) ? tr(...HZ_NAMES[id]) : HZ_NAMES[id] || id);
let hzTimer = null;
async function loadHealth() {
  let h;
  try { h = await api('health'); } catch { return; }
  const sum = $('hzSummary');
  sum.hidden = false;
  sum.dataset.level = h.overall;
  sum.textContent = h.overall === 'ok' ? tr('dash.hzAllOk', 'Alles läuft.') : h.overall === 'warn' ? tr('dash.hzSomeWarn', 'Läuft – mit Hinweisen.') : tr('dash.hzSomeFail', 'Etwas funktioniert nicht – siehe rot markierte Zeilen.');
  $('hzList').replaceChildren(...h.items.map((x) => {
    let text = tr(`dash.hz.${x.key}`, x.text);
    for (const [k, v] of Object.entries(x.vars || {})) text = text.replace(`{${k}}`, v);
    const row = el('div', { class: `hz-row hz-${x.level}` }, el('span', { class: 'hz-ico', 'aria-hidden': 'true' }, HZ_ICON[x.level] || '·'), el('b', {}, hzName(x.id)), el('span', { class: 'hz-text' }, text));
    if (x.fix && x.level !== 'ok') row.append(el('button', { type: 'button', class: 'ghostBtn hz-fix', onclick: () => (x.fix.startsWith('#') ? reveal(x.fix.slice(1)) : document.querySelector(`[data-nav="${x.fix}"]`)?.click()) }, tr('dash.hzFix', 'Beheben')));
    return row;
  }));
}
document.querySelector('[data-nav="system"]').addEventListener('click', () => {
  loadHealth();
  clearInterval(hzTimer);
  hzTimer = setInterval(() => { if (document.body.dataset.section === 'system') loadHealth(); else { clearInterval(hzTimer); hzTimer = null; } }, 5000);
});
