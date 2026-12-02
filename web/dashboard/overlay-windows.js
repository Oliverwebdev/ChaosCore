// ---------- Overlay-Studio → Inhalt: was jedes Fenster zeigt ----------
// Jede Änderung geht sofort an /api/overlay/window; die Vorschau im Steckbrief zeigt das echte Overlay mit
// Beispieldaten (nur in der Vorschau, OBS bleibt unberührt).
const OW_PRESETS = [
  ['news', 'dash.owPNews', 'Nachrichtenband'], ['spotlight', 'dash.owPSpot', 'Spotlight'], ['neon', 'dash.owPNeon', 'Neon-Werbung'],
  ['arcade', 'dash.owPArcade', 'Arcade'], ['shop', 'dash.owPShop', 'Schaufenster'], ['quiet', 'dash.owPQuiet', 'Dezent'],
];
const OW_PZ_KEYS = [
  ['hours', 'dash.owKHours', 'Überlebt', 'sSf'], ['help', 'dash.owKHelp', 'Hilfe', 'sS'], ['harm', 'dash.owKHarm', 'Chaos', 'sS'],
  ['sent', 'dash.owKSent', 'Zombies geschickt', 'sS'], ['down', 'dash.owKDown', 'Zombies erledigt', 'sS'], ['gifts', 'dash.owKGifts', 'Geschenke', 'sS'],
  ['lc', 'dash.owKLc', 'Letzte Chance', 'sS'], ['kills', 'dash.owKKills', 'Kills', 'sSf'], ['deaths', 'dash.owKDeaths', 'Tode', 'sS'],
  ['chaosDeaths', 'dash.owKChaosDeaths', 'Chaos-Tode', 'sS'], ['mercy', 'dash.owKMercy', 'Geschont', 'sS'], ['walked', 'dash.owKWalked', 'km zu Fuß', 'sSf'],
  ['driven', 'dash.owKDriven', 'km gefahren', 'sSf'], ['shots', 'dash.owKShots', 'Schüsse', 'sSf'], ['hits', 'dash.owKHits', 'Treffer', 'sSf'],
  ['scratches', 'dash.owKScratches', 'Kratzer', 'sSf'], ['bites', 'dash.owKBites', 'Bisse', 'sSf'], ['hpLost', 'dash.owKHpLost', 'Schaden eingesteckt', 'sSf'],
  ['slept', 'dash.owKSlept', 'Stunden geschlafen', 'sSf'], ['xp', 'dash.owKXp', 'Erfahrung', 'sSf'],
];
const owScopeCode = { session: 's', season: 'S', figure: 'f' };
let owCur = null, owSig = '';

for (const [id, key, label] of OW_PRESETS) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.preset = id; b.textContent = tr(key, label);
  b.onclick = () => owSet('banner', { preset: id }, 'owBannerMsg', tr('dash.owPresetDone', 'Vorlage „{name}“ übernommen.').replace('{name}', b.textContent));
  $('owPresets').appendChild(b);
}
for (const [k, key, label] of OW_PZ_KEYS) {
  const l = document.createElement('label'); l.dataset.k = k;
  const c = document.createElement('input'); c.type = 'checkbox'; c.value = k;
  c.onchange = () => {
    const show = [...document.querySelectorAll('#owSKeys input:checked')].map((x) => x.value);
    if (show.length > 8) { c.checked = false; $('owStatsMsg').textContent = tr('dash.owMax8', 'Höchstens 8 Werte.'); return; }
    if (!show.length) { c.checked = true; return; }
    owSet('pzStats', { show }, 'owStatsMsg');
  };
  const sp = document.createElement('span'); sp.textContent = tr(key, label);
  l.append(c, sp); $('owSKeys').appendChild(l);
}

async function owSet(id, set, msgId, okText) {
  try {
    await api('overlay/window', { id, set });
    setTimeout(() => { if (inspMode === 'win') fitPreview(layoutSel); }, 700);
    $(msgId).textContent = okText || tr('dash.layoutSaved', 'Gespeichert.');
  } catch (e) { $(msgId).textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); owSig = ''; }
}
// Regler: erst nach kurzer Pause speichern
const owTimers = {};
const owLater = (k, fn) => { clearTimeout(owTimers[k]); owTimers[k] = setTimeout(fn, 350); };

// Banner
$('owMode').onchange = () => owSet('banner', { mode: $('owMode').value }, 'owBannerMsg');
for (const [el, key] of [['owDesign', 'design'], ['owAnim', 'anim'], ['owSort', 'sort'], ['owDir', 'dir'], ['owShow', 'show']]) $(el).onchange = () => owSet('banner', { [key]: $(el).value }, 'owBannerMsg');
for (const [el, key] of [['owHold', 'hold'], ['owSpeed', 'speed']]) $(el).oninput = () => { $(el + 'V').textContent = $(el).value; owLater(el, () => owSet('banner', { [key]: Number($(el).value) }, 'owBannerMsg')); };
for (const [el, key] of [['owMax', 'maxCost'], ['owEvery', 'everyMin'], ['owShowSec', 'showSec']]) $(el).onchange = () => owSet('banner', { [key]: Number($(el).value) }, 'owBannerMsg');
$('owHeadline').onchange = () => owSet('banner', { headline: $('owHeadline').value }, 'owBannerMsg');
$('owHighlight').onchange = () => owSet('banner', { highlight: $('owHighlight').checked }, 'owBannerMsg');
// Verlauf
$('owHCount').oninput = () => { $('owHCountV').textContent = $('owHCount').value; owLater('hc', () => owSet('history', { count: Number($('owHCount').value) }, 'owHistMsg')); };
for (const [el, key] of [['owHTime', 'time'], ['owHEffect', 'effect'], ['owHCompact', 'compact'], ['owHFade', 'fade'], ['owHNewest', 'newest']]) $(el).onchange = () => owSet('history', { [key]: $(el).checked }, 'owHistMsg');
// Zomboid-Statistik
$('owSScope').onchange = () => owSet('pzStats', { scope: $('owSScope').value }, 'owStatsMsg');
$('owSFatal').onchange = () => owSet('pzStats', { fatal: $('owSFatal').checked }, 'owStatsMsg');
// Statistik als Zeile oder Spalte (CS2 und Zomboid)
$('arStats').onchange = () => owSet('stats', { layout: $('arStats').value }, 'owStatsMsg');
// Übrige Fenster: Schalter und Regler, die in cfg.overlay.win landen
const OW_WIN = [
  ['wcPct', 'chaos', 'pct'], ['wcLabel', 'chaos', 'label'], ['wqMax', 'queue', 'max'], ['wqWho', 'queue', 'who'],
  ['weBar', 'effect', 'bar'], ['weWho', 'effect', 'who'], ['wsCount', 'season', 'count'], ['wsLeft', 'season', 'left'],
  ['wbPot', 'bits', 'pot'], ['wbTop', 'bits', 'top'], ['whContract', 'hall', 'contract'], ['ovTop', 'hall', 'top'],
  ['ovTopCount', 'hall', 'topCount'], ['ovTopMode', 'hall', 'topMode'], ['ovTopRotateSec', 'hall', 'topRotateSec'],
];
for (const [elId, win, key] of OW_WIN) {
  const x = $(elId);
  const val = () => (x.type === 'checkbox' ? x.checked : x.tagName === 'SELECT' ? x.value : Number(x.value));
  if (x.type === 'range') x.oninput = () => { $(elId + 'V').textContent = x.value; owLater(elId, () => owSet(win, { [key]: val() }, 'owWinMsg')); };
  else x.onchange = () => owSet(win, { [key]: val() }, 'owWinMsg');
}

function owPaint(ov) {
  if (!ov || !ov.banner) return;
  // Vorschau erst laden, wenn das Studio offen ist
  if (typeof layoutData !== 'undefined' && layoutData && inspMode === 'win' && !$('stuPrev').getAttribute('src')) paintPreview(layoutSel);
  const sig = JSON.stringify([ov.banner, ov.historyOpts, ov.historyCount, ov.pzStats, ov.bannerMode, ov.win, ov.statsLayout, ov.top, ov.topCount, ov.topMode, ov.topRotateSec]);
  if (sig === owSig) return;
  owSig = sig; owCur = ov;
  const focus = document.activeElement;
  const set = (id, v) => { if (focus !== $(id)) { if ($(id).type === 'checkbox') $(id).checked = !!v; else $(id).value = v; } };
  const b = ov.banner;
  set('owDesign', b.design); set('owAnim', b.anim); set('owSort', b.sort); set('owDir', b.dir); set('owShow', b.show);
  set('owHold', b.hold); $('owHoldV').textContent = b.hold; set('owSpeed', b.speed); $('owSpeedV').textContent = b.speed;
  set('owMax', b.maxCost); set('owEvery', b.everyMin); set('owShowSec', b.showSec); set('owHeadline', b.headline); set('owHighlight', b.highlight);
  set('owMode', ov.bannerMode || 'both');
  for (const el of document.querySelectorAll('.ow-per')) el.hidden = b.show !== 'periodic';
  $('owSpeed').closest('div').hidden = b.design !== 'ticker';
  $('owHold').closest('div').hidden = b.design === 'ticker';
  const h = ov.historyOpts || {};
  set('owHCount', ov.historyCount); $('owHCountV').textContent = ov.historyCount;
  set('owHTime', h.time !== false); set('owHEffect', h.effect !== false); set('owHCompact', !!h.compact); set('owHFade', h.fade !== false); set('owHNewest', h.newest !== false);
  set('arStats', ov.statsLayout || 'row');
  const w = ov.win || {};
  for (const [elId, win, key] of OW_WIN) {
    const v = win === 'hall' && key !== 'contract' ? ov[key] : w[win]?.[key];
    if (v === undefined) continue;
    set(elId, v);
    if ($(elId).type === 'range') $(elId + 'V').textContent = v;
  }
  const p = ov.pzStats;
  if (p) {
    set('owSScope', p.scope); set('owSFatal', p.fatal !== false);
    const code = owScopeCode[p.scope] || 's';
    for (const l of document.querySelectorAll('#owSKeys label')) {
      const k = OW_PZ_KEYS.find((x) => x[0] === l.dataset.k);
      const ok = k[3].includes(code);
      l.classList.toggle('na', !ok);
      l.title = ok ? '' : tr('dash.owNotInScope', 'Gibt es in dieser Ansicht nicht');
      l.querySelector('input').checked = p.show.includes(l.dataset.k);
    }
  }
}
