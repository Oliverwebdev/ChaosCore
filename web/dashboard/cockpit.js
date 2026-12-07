// Dashboard - Live-Cockpit: Bereit-Check vor dem Stream, wer gerade im Chat aktiv ist, und eine große
// Cockpit-Ansicht für einen zweiten Monitor (nur der Live-Bereich, große Schrift). Daten: GET /api/cockpit.
let cockpitTimer = null;
const READY_GO = (go) => {
  if (!go) return;
  const [area, tab] = go.split(':');
  if (tab) { try { const t = JSON.parse(sessionStorage.getItem('ucc_tabs') || '{}'); t[area] = tab; sessionStorage.setItem('ucc_tabs', JSON.stringify(t)); activeTab[area] = tab; } catch { /* egal */ } }
  document.querySelector(`[data-nav="${area}"]`)?.click();
};
async function loadCockpit() {
  if (document.body.dataset.section && document.body.dataset.section !== 'live') return;
  let d;
  try { d = await api('cockpit'); } catch { return; }
  $('readyList').replaceChildren(...d.ready.map((r) => el('li', { class: r.ok === true ? 'ok' : r.ok === false ? 'bad' : 'info' },
    el('span', { class: 'ready-ico' }, r.ok === true ? '✔' : r.ok === false ? '✖' : 'ℹ'),
    r.go && r.ok !== true ? el('button', { type: 'button', class: 'linkBtn', onclick: () => READY_GO(r.go) }, r.text) : el('span', {}, r.text))));
  const c = d.chatters;
  $('chattersSum').textContent = tr('dash.chattersSum', '{n} aktiv · {new} neu in den letzten 10 Minuten').replace('{n}', c.count).replace('{new}', c.newCount);
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? tr('dash.justNow', 'gerade') : `${m} min`; };
  $('chattersList').replaceChildren(...(c.list.length ? c.list.map((x) => el('li', {},
    el('b', {}, x.name), x.badges?.includes('moderator') ? ' 🛡' : x.badges?.includes('vip') ? ' 💎' : x.badges?.includes('subscriber') ? ' ★' : '',
    el('span', { class: 'muted' }, ` · ${x.msgs}✉${x.redeems ? ` · ${x.redeems}⚡` : ''}${x.bits ? ` · ${x.bits}◆` : ''} · ${ago(x.last)}`),
    x.first > Date.now() - 10 * 60000 && x.msgs <= 2 ? el('span', { class: 'tag' }, tr('dash.chattersNew', 'neu')) : '')) : [el('li', { class: 'muted' }, tr('dash.chattersNone', 'Noch niemand aktiv.'))]));
}
function setCockpit(on) {
  document.body.classList.toggle('cockpit', on);
  try { localStorage.setItem('ucc_cockpit', on ? '1' : ''); } catch { /* egal */ }
  $('cockpitToggle').textContent = on ? tr('dash.cockpitOff', 'Normale Ansicht') : tr('dash.cockpitOn', 'Cockpit-Ansicht (zweiter Monitor)');
  if (on) document.querySelector('[data-nav="live"]')?.click();
}
$('cockpitToggle').onclick = () => setCockpit(!document.body.classList.contains('cockpit'));
try { if (localStorage.getItem('ucc_cockpit') === '1') setCockpit(true); } catch { /* egal */ }
// alle 15 s, nur solange der Live-Bereich sichtbar ist (spart Ressourcen)
cockpitTimer = setInterval(() => { if (!document.hidden) loadCockpit(); }, 15000);
document.querySelector('[data-nav="live"]')?.addEventListener('click', () => setTimeout(loadCockpit, 50));
setTimeout(loadCockpit, 800);

// OBS-Reiter: was die Verbindung bringt, mit dem aktuellen Stand je Punkt
function paintObsWhy(s) {
  if (!$('obsWhyList')) return;
  const o = s.state?.obs || {}, on = o.status === 'connected';
  const rows = [
    [true, tr('dash.obsWhyOverlay', 'Overlay: als Browserquelle einfügen (Overlay → Anordnung → Adresse kopieren) – geht auch ohne Verbindung.')],
    [on && o.replayActive, tr('dash.obsWhyClips', 'Lokale Clips: Starke Momente speichert OBS aus dem Wiederholungspuffer – auch wenn Twitch-Clips scheitern.') + (on && !o.replayActive ? ' ' + tr('dash.obsWhyReplayOff', '(Wiederholungspuffer in OBS ist aus)') : '')],
    [on, tr('dash.obsWhyVertical', 'Hochkant-Videos für Shorts/TikTok aus diesen Clips.')],
    [on, tr('dash.obsWhyScenes', 'Szenen & Programme: bei Ereignissen Szenen wechseln oder Quellen zeigen (Reiter „Szenen & Programme“).')],
    [on, tr('dash.obsWhySystem', 'System-Aktionen: z. B. Stream-Ende mit Rückfrage.')],
  ];
  const sig = JSON.stringify([on, o.replayActive]);
  if ($('obsWhyList').dataset.sig === sig) return;
  $('obsWhyList').dataset.sig = sig;
  $('obsWhyList').replaceChildren(...rows.map(([ok, t]) => el('li', { class: ok ? 'ok' : 'info' }, el('span', { class: 'ready-ico' }, ok ? '✔' : '○'), el('span', {}, t))));
}
