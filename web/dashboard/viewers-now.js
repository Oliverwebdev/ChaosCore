// ---------- Community → Zuschauer: wer gerade im Chat ist (nur Dashboard, nie im Overlay) ----------
// Fragt nur, solange die Karte sichtbar ist; der Server fragt Twitch höchstens einmal pro Minute.
const CN_FILTERS = [
  ['all', 'dash.cnAll', 'Alle'],
  ['fresh', 'dash.cnFresh', 'Noch nie etwas ausgelöst'],
  ['team', 'dash.cnTeam', 'Mods & VIPs'],
  ['subs', 'dash.cnSubs', 'Abonnenten'],
  ['active', 'dash.cnActive', 'Schreibt gerade'],
  ['quiet', 'dash.cnQuiet', 'Still dabei'],
];
const CN_MAX_ROWS = 200;
let cnData = null, cnFilter = 'all', cnSel = '', cnBusy = false, cnAt = 0;

const cnVisible = () => $('chatNowCard')?.offsetParent !== null;
const cnMatch = (v, f) => (f === 'fresh' ? v.fresh : f === 'team' ? v.mod || v.vip : f === 'subs' ? !!v.sub : f === 'active' ? v.recent : f === 'quiet' ? !v.active && !v.bot && !v.me : true);
const cnAgo = (ts) => {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  return m < 1 ? tr('dash.cnNow', 'gerade eben') : m < 60 ? tr('dash.cnMinAgo', 'vor {n} Min.').replace('{n}', m) : tr('dash.cnHAgo', 'vor {n} Std.').replace('{n}', Math.round(m / 60));
};
const cnDate = (ts) => new Date(ts).toLocaleDateString(uiLocale(), { month: 'short', year: 'numeric' });

function cnTags(v) {
  const t = [];
  if (v.me) t.push(el('span', { class: 'cn-tag' }, tr('dash.cnMe', 'Du')));
  if (v.mod) t.push(el('span', { class: 'cn-tag mod' }, 'Mod'));
  if (v.vip) t.push(el('span', { class: 'cn-tag vip' }, 'VIP'));
  if (v.sub) t.push(el('span', { class: 'cn-tag sub' }, `Sub ${v.sub.tier}${v.sub.gift ? ' 🎁' : ''}`));
  if (v.bot) t.push(el('span', { class: 'cn-tag' }, 'Bot'));
  if (v.blocked) t.push(el('span', { class: 'cn-tag bad' }, tr('dash.cnBlocked', 'gesperrt')));
  if (v.created && Date.now() - v.created < 30 * 86400000) t.push(el('span', { class: 'cn-tag bad', title: tr('dash.cnYoungHint', 'Twitch-Konto jünger als 30 Tage') }, tr('dash.cnYoung', 'neues Konto')));
  if (v.fresh) t.push(el('span', { class: 'cn-tag new' }, tr('dash.cnNew', 'neu bei ChaosCore')));
  return t;
}

function cnSide(v) {
  if (v.active?.last && Date.now() - v.active.last < 10 * 60000) return tr('dash.cnWrote', 'schrieb {t}').replace('{t}', cnAgo(v.active.last));
  if (v.cc.chaos) return tr('dash.cnChaos', '{n} Chaos').replace('{n}', v.cc.chaos);
  return '';
}

// Wichtige zuerst: wer gerade schreibt, dann Team, Abonnenten, dann alphabetisch
function cnSorted(list) {
  const w = (v) => (v.me ? 0 : v.recent ? 1 : v.mod || v.vip ? 2 : v.sub ? 3 : 4);
  return [...list].sort((a, b) => w(a) - w(b) || (b.active?.last || 0) - (a.active?.last || 0) || a.name.localeCompare(b.name));
}

function paintChatNow() {
  const d = cnData;
  if (!d) return;
  $('cnScope').hidden = !d.needScope;
  if (!d.ok) {
    $('cnSum').textContent = d.needScope ? '' : tr('dash.cnOffline', 'Twitch ist nicht verbunden.');
    $('cnList').replaceChildren(); $('cnFilters').replaceChildren(); $('cnDetail').replaceChildren();
    return;
  }
  const bots = $('cnBots').checked;
  const q = $('cnSearch').value.trim().toLowerCase();
  const base = d.list.filter((v) => bots || !v.bot);
  $('cnSum').textContent = tr('dash.cnSum', '{n} im Chat').replace('{n}', d.total) + (d.at ? ` · ${tr('dash.cnAsOf', 'Stand')} ${fmtTime(d.at)}` : '') + (d.error ? ` · ${d.error}` : '');
  $('cnFilters').replaceChildren(...CN_FILTERS.map(([k, key, fb]) => {
    const n = base.filter((v) => cnMatch(v, k)).length;
    const b = el('button', { type: 'button', class: k === cnFilter ? 'on' : '', 'aria-pressed': String(k === cnFilter) }, tr(key, fb), el('b', {}, String(n)));
    b.onclick = () => { cnFilter = k; paintChatNow(); };
    return b;
  }));
  const rows = cnSorted(base.filter((v) => cnMatch(v, cnFilter) && (!q || v.name.toLowerCase().includes(q) || v.login.includes(q))));
  const shown = rows.slice(0, CN_MAX_ROWS).map((v) => {
    const r = el('div', { class: 'cn-row' + (v.id === cnSel ? ' sel' : ''), role: 'option', tabindex: '0', 'aria-selected': String(v.id === cnSel), style: v.color ? `--c:${v.color}` : '' },
      el('span', { class: 'dot' }), el('span', { class: 'nm' }, el('b', {}, v.name), v.login.toLowerCase() !== v.name.toLowerCase() ? el('small', {}, v.login) : '', ...cnTags(v)), el('span', { class: 'side' }, cnSide(v)));
    r.onclick = () => cnOpen(v.id);
    r.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cnOpen(v.id); } };
    return r;
  });
  if (rows.length > CN_MAX_ROWS) shown.push(el('div', { class: 'cn-more' }, tr('dash.cnMore', '+ {n} weitere. Suche nutzt alle Namen.').replace('{n}', rows.length - CN_MAX_ROWS)));
  if (!rows.length) shown.push(el('div', { class: 'cn-more' }, tr('dash.cnEmpty', 'Niemand in dieser Auswahl.')));
  $('cnList').replaceChildren(...shown);
  if (!cnSel) $('cnDetail').replaceChildren(el('div', { class: 'muted' }, tr('dash.cnPick', 'Einen Namen anklicken: Konto, Folgen, Abo, Rolle und was die Person bei ChaosCore schon ausgelöst hat.')));
}

async function cnOpen(id) {
  cnSel = id;
  paintChatNow();
  const v = cnData?.list.find((x) => x.id === id);
  if (!v) return;
  const box = $('cnDetail');
  const dl = el('dl');
  const add = (k, val) => { if (val !== '' && val != null) dl.append(el('dt', {}, k), el('dd', {}, val)); };
  const paint = (p) => {
    dl.replaceChildren();
    add(tr('dash.cnAccount', 'Twitch-Konto'), v.created ? tr('dash.cnSince', 'seit {d}').replace('{d}', cnDate(v.created)) : '–');
    add(tr('dash.cnFollow', 'Folgt'), !p ? '…' : p.follows === null ? tr('dash.cnUnknown', 'unbekannt') : p.follows ? tr('dash.cnSince', 'seit {d}').replace('{d}', cnDate(p.follows.since)) : tr('dash.cnNo', 'nein'));
    add(tr('dash.cnSub', 'Abo'), v.sub === null ? tr('dash.cnUnknown', 'unbekannt') : v.sub ? `${tr('dash.cnTier', 'Stufe {n}').replace('{n}', v.sub.tier)}${v.sub.gift ? ` · ${tr('dash.cnGift', 'geschenkt von {u}').replace('{u}', v.sub.gifter || '?')}` : ''}` : tr('dash.cnNo', 'nein'));
    add(tr('dash.cnRole', 'Rolle'), [v.me ? tr('dash.cnMe', 'Du') : '', v.mod ? 'Mod' : '', v.vip ? 'VIP' : '', v.partner ? v.partner : ''].filter(Boolean).join(', ') || '–');
    add(tr('dash.cnStream', 'In diesem Stream'), v.active ? tr('dash.cnActivity', '{m} Nachrichten · {r} Einlösungen · {b}× Bits').replace('{m}', v.active.msgs).replace('{r}', v.active.redeems).replace('{b}', v.active.bits) : tr('dash.cnSilent', 'noch still'));
    add('ChaosCore', v.fresh ? tr('dash.cnNever', 'hat noch nie etwas ausgelöst') : tr('dash.cnCc2', '{n} Effekte · {p} Kanalpunkte · {c} Chaos').replace('{n}', v.cc.count).replace('{p}', p ? p.spent.toLocaleString(uiLocale()) : '…').replace('{c}', v.cc.chaos));
    if (p?.favorite) add(tr('dash.cnFav', 'Lieblingseffekt'), p.favorite);
  };
  const blk = el('button', { type: 'button', class: 'ghostBtn' }, v.blocked ? tr('dash.viewerUnblock', 'Entsperren') : tr('dash.viewerBlock', 'Sperren'));
  blk.onclick = () => api('viewers/block', { id: v.id, name: v.name, blocked: !v.blocked }).then(() => { v.blocked = !v.blocked; $('cnMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); cnOpen(v.id); }).catch((e) => { $('cnMsg').textContent = e.message; });
  const chan = lastStatus?.twitch?.login;
  const card = chan && !v.me ? el('a', { href: `https://www.twitch.tv/popout/${encodeURIComponent(chan)}/viewercard/${encodeURIComponent(v.login)}`, target: '_blank', rel: 'noopener', class: 'cn-link' }, tr('dash.cnCard', 'Twitch-Karte öffnen')) : '';
  paint(null);
  box.replaceChildren(el('h3', { style: v.color ? `color:${v.color}` : '' }, v.name), el('div', {}, ...cnTags(v)), dl, el('div', {}, v.me ? '' : blk, card),
    el('small', { class: 'muted', style: 'display:block;margin-top:10px' }, tr('dash.cnBlockHint', 'Sperren gilt nur für ChaosCore: keine Effekte mehr, Kanalpunkte gehen zurück.')));
  try { const p = await api('viewers/person', { id }); if (cnSel === id) paint(p); } catch (e) { if (cnSel === id) $('cnMsg').textContent = e.message; }
}

async function chatNowPoll(force = false) {
  if (cnBusy || document.hidden || !cnVisible()) { if (!cnVisible()) cnAt = 0; return; }
  cnBusy = true;
  try { cnData = await api('viewers/now', { force }); cnAt = Date.now(); $('cnMsg').textContent = ''; paintChatNow(); }
  catch (e) { $('cnMsg').textContent = e.message; }
  finally { cnBusy = false; }
}
// Alle 3 s nur nachsehen, ob die Karte offen ist; abgefragt wird beim Öffnen und dann einmal pro Minute
setInterval(() => { if (Date.now() - cnAt > 60000) chatNowPoll(); }, 3000);
$('cnRefresh').onclick = () => chatNowPoll(true);
$('cnBots').onchange = paintChatNow;
$('cnSearch').oninput = paintChatNow;
$('cnRelogin').onclick = () => $('reloginBtn').click();
