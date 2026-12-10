// Dashboard - Overlay: Anordnung per Drag & Drop, Aussehen der Fenster.
// Wird beim Ausliefern in dashboard.html eingesetzt (siehe src/web-pages.js): alle Teile laufen
// zusammen in EINEM Skript, in dieser Reihenfolge.
// ---------- Overlay-Layout (Drag & Drop) ----------
// Standard-Anordnung (2.0): lässt die CS2-Anzeigen frei. Gleiche Werte wie DEFAULT_LAYOUT in web/overlay.html.
const LAYOUT_EDITOR_DEFAULTS = { chaos: { x: 1.2, y: 39 }, history: { x: 1.2, y: 48 }, stats: { x: 1.2, y: 70 }, queue: { x: 82.3, y: 21 }, season: { x: 82.3, y: 44 }, hall: { x: 82.3, y: 66 }, effect: { x: 23, y: 86 }, bits: { x: 56, y: 86 }, banner: { x: 21.9, y: 92.4 }, hud: { x: 1.2, y: 6 }, chatbox: { x: 60, y: 6 }, situation: { x: 40, y: 2 } };
const layoutLabels = () => ({
  chaos: tr('dash.layoutChaos', 'Chaos-Meter'),
  queue: tr('dash.layoutQueue', 'Warteschlange'),
  history: tr('dash.layoutHistory', 'Verlauf'),
  hall: tr('dash.layoutHall', 'Top & Contract'),
  effect: tr('dash.layoutEffect', 'Aktiver Effekt'),
  season: tr('dash.layoutSeason', 'Season-Ranking'),
  stats: tr('dash.layoutStats', 'Session Stats'),
  bits: tr('dash.layoutBits', 'Bits-Bühne'),
  banner: tr('dash.layoutBanner', 'Effekt-Banner'),
  hud: tr('dash.layoutHud', 'Spieler-HUD'),
  chatbox: tr('dash.layoutChat', 'Chat'),
  situation: tr('dash.layoutSituation', 'Lagebild'),
});
// Fenster mit eigenem Aussehen (Session Stats wird unter Statistik gestaltet)
const STYLE_PANELS = ['chaos', 'queue', 'history', 'hall', 'effect', 'season', 'bits'];
let layoutData = null;
let hiddenPanels = [];
// Opt-in-Fenster mit eigenem Bereichs-Schalter: Sichtbarkeit läuft über /api/features (Daten + Fenster zusammen)
const FEATURE_PANELS = { hud: 'hud', chatbox: 'chatOverlay' };
async function saveHidden(changed) {
  try {
    if (FEATURE_PANELS[changed]) await api('features', { set: { [FEATURE_PANELS[changed]]: !hiddenPanels.includes(changed) } });
    else await api('overlay/arrange', { visible: Object.keys(LAYOUT_EDITOR_DEFAULTS).filter((id) => !hiddenPanels.includes(id)) });
    $('layoutMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.');
  } catch (e) { $('layoutMsg').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); }
}
// Bausteine ohne Platz im Bild: gelten für alle Fenster oder sind Einblendungen
const STU_EXTRA = () => [
  ['all', tr('dash.stuAll', 'Alle Fenster: Stil, Farbe, Sound'), tr('dash.stuAllDesc', 'Gilt für das ganze Overlay.')],
  ['info', tr('dash.stuInfo', 'Info-Banner „Wer spielt hier?“'), tr('dash.infoIntro', 'Erklärt neuen Zuschauern, dass sie mitspielen.')],
  ['vstyle', tr('dash.vsHeading', 'Zuschauer gestalten mit'), tr('dash.vsIntro', 'Zuschauer ändern Stil und Farbe per Chatbefehl.')],
];
const isExtra = (id) => STU_EXTRA().some(([k]) => k === id);
function paintVisibility() {
  const labels = layoutLabels();
  const warnIds = new Set(layoutWarnings().map((w) => w[0]));
  const g = document.documentElement.dataset.game || 'cs2';
  const ids = Object.keys(LAYOUT_EDITOR_DEFAULTS).filter((id) => (id !== 'hud' && id !== 'situation') || g === 'pz');
  $('layoutVisible').replaceChildren(...ids.map((id) => {
    const on = !hiddenPanels.includes(id);
    const cb = el('input', { type: 'checkbox', 'aria-label': tr('dash.selVisible', 'Im Stream sichtbar') + ': ' + labels[id] }); cb.checked = on;
    cb.onclick = (e) => e.stopPropagation();
    cb.onchange = () => {
      hiddenPanels = cb.checked ? hiddenPanels.filter((x) => x !== id) : [...hiddenPanels, id];
      paintVisibility(); paintLayoutEditor(); saveHidden(id);
    };
    const row = el('div', { class: 'stu-item' + (on ? '' : ' off') + (id === layoutSel ? ' sel' : ''), 'data-id': id, role: 'option', tabindex: '0', 'aria-selected': String(id === layoutSel) },
      el('label', { class: 'switch mini' }, cb, el('span', {})), el('span', { class: 'n' }, labels[id]), warnIds.has(id) && on ? el('span', { class: 'dot', title: tr('dash.stuDot', 'Hinweis') }) : '');
    row.onclick = () => selectPanel(id);
    row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectPanel(id); } };
    return row;
  }));
  $('stuExtra').replaceChildren(...STU_EXTRA().map(([id, label]) => {
    const row = el('div', { class: 'stu-item' + (id === layoutSel ? ' sel' : ''), 'data-id': id, role: 'option', tabindex: '0', 'aria-selected': String(id === layoutSel) }, el('span', { class: 'n' }, label));
    row.onclick = () => selectPanel(id);
    row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectPanel(id); } };
    return row;
  }));
}
// Ungefähre Größe jedes Fensters im echten Overlay (Pixel bei 1920 x 1080) - damit die Bühne zeigt, wie viel
// Platz ein Fenster einnimmt, und ob es eine CS2-Anzeige verdeckt.
const PANEL_SIZE = { chaos: [300, 72], queue: [300, 220], history: [300, 190], hall: [300, 170], effect: [420, 110], season: [300, 200], stats: [380, 150], bits: [420, 120], banner: [1080, 80], hud: [300, 230], chatbox: [360, 200], situation: [300, 90] };
const PANEL_DESC = {
  chaos: ['dash.descChaos', 'Füllt sich mit jedem Effekt. Bei 100 % gibt es den Chaos-Overload für alle.'],
  queue: ['dash.descQueue', 'Die nächsten Effekte in der Reihenfolge, in der sie laufen. Bits sind golden markiert.'],
  history: ['dash.descHistory', 'Die letzten Effekte mit Namen - so sieht jeder, dass sein Beitrag angekommen ist.'],
  hall: ['dash.descHall', 'Wer am meisten Chaos gestiftet hat, dazu der Daily Contract. Wechselt zwischen heute und gesamt.'],
  effect: ['dash.descEffect', 'Zeigt groß, welcher Effekt gerade läuft, wer ihn ausgelöst hat und wie lange er noch dauert.'],
  season: ['dash.descSeason', 'Die Bestenliste der laufenden Season über mehrere Streams.'],
  stats: ['dash.descStats', 'Kills, Tode und wer dich mit einem Effekt erledigt hat - live aus CS2.'],
  bits: ['dash.descBits', 'Erscheint nur, wenn jemand Bits gibt: Premium-Moment, Topf, Mutprobe - in Gold.'],
  banner: ['dash.descBanner', 'Zeigt, was Zuschauer gerade einlösen können: Name, Preis und was der Effekt tut. Als Karte oder als Leiste.'],
  hud: ['dash.descHud', 'Live-Werte der Figur aus Project Zomboid: Leben, Waffe, Zustände, Wunden, Infektion. Was wann erscheint, stellst du unter „Spieler-HUD“ ein.'],
  situation: ['dash.descSituation', 'Wie brenzlig es für die Figur gerade ist, mit bis zu drei Gründen. Nur Project Zomboid. Die Regeln stehen unter Live → Lagebild.'],
  chatbox: ['dash.descChat', 'Die letzten Chatnachrichten im Bild. Befehle und Bots ausgeblendet, gelöschte Nachrichten verschwinden auch hier. Einschalten unter Einstellungen → Bereiche.'],
};
// CS2-Anzeigen (Prozent der Bildfläche) bei Standard-HUD in 16:9
const CS2_ZONES = [
  ['radar', 'dash.zRadar', 'Radar', 0.8, 1.5, 15, 27], ['money', 'dash.zMoney', 'Geld', 0.8, 31, 10, 6], ['round', 'dash.zRound', 'Rundenzeit & Punkte', 41, 0.8, 18, 6.5],
  ['kill', 'dash.zKill', 'Killfeed', 76, 2, 23, 16], ['hp', 'dash.zHp', 'Leben & Rüstung', 0.8, 88, 20, 10.5], ['ammo', 'dash.zAmmo', 'Munition', 80, 88, 19, 10.5],
];
// Project Zomboid (Build 42, Standard-HUD, ungefähr): Seitenleiste links, Uhr und Stimmungs-Symbole rechts,
// Schnellleiste unten. Mit Viewpoint (Ego-Sicht) bleibt die Bildmitte frei.
const PZ_ZONES = [
  ['side', 'dash.zPzSide', 'Seitenleiste', 0, 12, 2.4, 40], ['clock', 'dash.zPzClock', 'Uhr & Temperatur', 85, 0.6, 14.4, 8],
  ['moodles', 'dash.zPzMoodles', 'Stimmungs-Symbole', 97.6, 10, 2.4, 44], ['hotbar', 'dash.zPzHotbar', 'Schnellleiste', 33, 91, 34, 8.5],
  ['center', 'dash.zPzCenter', 'Bildmitte (Viewpoint)', 40, 36, 20, 28],
];
// Zomboid: linke Spalte neben der Seitenleiste, rechte vor den Stimmungs-Symbolen, Effekt, Bits und Banner über der Schnellleiste (gleich wie im Overlay)
const PZ_LAYOUT_DEFAULTS = { ...LAYOUT_EDITOR_DEFAULTS, hud: { x: 3.2, y: 2 }, chaos: { x: 3.2, y: 26 }, history: { x: 3.2, y: 35 }, stats: { x: 3.2, y: 56 }, queue: { x: 81.5, y: 12 }, season: { x: 81.5, y: 35 }, hall: { x: 81.5, y: 56 }, effect: { x: 24, y: 70 }, bits: { x: 56, y: 70 }, banner: { x: 21.9, y: 83 }, chatbox: { x: 60, y: 2 }, situation: { x: 81.5, y: 2 } };
const layoutDefault = (id) => (document.documentElement.dataset.game === 'pz' ? PZ_LAYOUT_DEFAULTS : LAYOUT_EDITOR_DEFAULTS)[id];
const hudZones = () => (document.documentElement.dataset.game === 'pz' ? PZ_ZONES : CS2_ZONES);
let layoutSel = 'effect';
const panelRect = (id) => {
  const pos = layoutData[id] || layoutDefault(id);
  const k = pos.scale || 1;
  const [w, h] = PANEL_SIZE[id];
  return { x: pos.x, y: pos.y, w: (w * k) / 19.2, h: (h * k) / 10.8, k };
};
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
function layoutWarnings() {
  const labels = layoutLabels();
  const out = [];
  for (const id of Object.keys(LAYOUT_EDITOR_DEFAULTS)) {
    if (hiddenPanels.includes(id)) continue;
    const r = panelRect(id);
    for (const [zid, key, fb, x, y, w, h] of hudZones()) {
      if (overlap(r, { x, y, w, h }) > Math.min(r.w * r.h, w * h) * 0.15) out.push([id, zid, tr('dash.warnCovers', '„{panel}“ liegt über der Spiel-Anzeige „{zone}“').replace('{panel}', labels[id]).replace('{zone}', tr(key, fb))]);
    }
    if (r.x + r.w > 100.5 || r.y + r.h > 100.5) out.push([id, 'edge', tr('dash.warnEdge', '„{panel}“ ragt über den Bildrand').replace('{panel}', labels[id])]);
    const px = stuFont[id];
    if (px && px * r.k < 11) out.push([id, 'small', tr('dash.warnSmall', '„{panel}“: Schrift ist bei 720p kaum lesbar (unter 7 px)').replace('{panel}', labels[id])]);
  }
  return out;
}
// Schriftgröße je Fenster (Median der sichtbaren Texte in px bei 1080p), gemessen in der Vorschau
let stuFont = {};
function measureFonts() {
  const doc = $('stuFrame')?.contentDocument;
  if (!doc?.body) return;
  const next = {};
  for (const id of Object.keys(LAYOUT_EDITOR_DEFAULTS)) {
    const box = doc.getElementById(id);
    if (!box || box.getBoundingClientRect().height < 4) continue;
    const sizes = [];
    for (const n of box.querySelectorAll('*')) {
      if (![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
      const r = n.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      sizes.push(parseFloat(doc.defaultView.getComputedStyle(n).fontSize) || 0);
    }
    if (sizes.length) { sizes.sort((a, b) => a - b); next[id] = sizes[Math.floor(sizes.length / 2)]; }
  }
  if (JSON.stringify(next) !== JSON.stringify(stuFont)) { stuFont = next; paintLayoutWarn(layoutWarnings()); paintVisibility(); }
}
function paintLayoutWarn(warns) {
  $('layoutWarn').replaceChildren(...warns.map(([id, , text]) => {
    const b = el('button', { type: 'button', class: 'ghostBtn' }, tr('dash.warnShow', 'Zeigen'));
    b.onclick = () => selectPanel(id);
    return el('div', { class: 'explain', style: 'border-color:var(--warn-line);background:var(--warn-soft)' },
      el('span', { class: 'ei', style: 'background:var(--gold-soft);color:var(--warn)' }, '!'),
      el('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, el('div', { style: 'flex:1;min-width:180px' }, el('b', {}, text),
        el('small', {}, tr('dash.warnHint2', 'Ein Stück verschieben oder größer stellen. Die gestrichelten Flächen sind Anzeigen des Spiels.'))), b));
  }));
}
let inspTab = 'set';
function mountInspector(id) {
  const set = $('inspSet'), pool = $('inspPool');
  for (const c of [...set.querySelectorAll(':scope > .card[data-for]')]) if (c.dataset.for !== id) pool.appendChild(c);
  for (const c of [...pool.querySelectorAll(':scope > .card[data-for]')]) if (c.dataset.for === id) set.appendChild(c);
  const g = document.body.dataset.game || 'cs2';
  const shown = [...set.querySelectorAll(':scope > .card[data-for]')].filter((c) => !c.dataset.only || c.dataset.only === g);
  $('inspNone').hidden = shown.length > 0;
  for (const f of set.querySelectorAll('.ow-preview iframe')) if (!f.getAttribute('src')) f.src = f.dataset.src;
  return shown.length > 0;
}
function paintInspTabs(extra, hasSet) {
  const tabs = document.querySelectorAll('#selCard [data-itab]');
  if (extra) inspTab = 'set';
  else if (!paintInspTabs.user) inspTab = hasSet ? 'set' : 'look';
  for (const b of tabs) { b.classList.toggle('on', b.dataset.itab === inspTab); b.setAttribute('aria-selected', String(b.dataset.itab === inspTab)); b.hidden = extra && b.dataset.itab === 'look'; }
  if (tabs[0]) tabs[0].parentElement.hidden = extra;
  $('inspSet').hidden = inspTab !== 'set';
  $('inspLook').hidden = inspTab !== 'look';
}
for (const b of document.querySelectorAll('#selCard [data-itab]')) b.onclick = () => { inspTab = b.dataset.itab; paintInspTabs.user = true; paintSelected(); };
function paintSelected() {
  const id = layoutSel;
  const extra = isExtra(id);
  const hasSet = mountInspector(id);
  paintInspTabs(extra, hasSet);
  $('selVisible').closest('label').hidden = extra;
  if (extra) {
    const [, label, desc] = STU_EXTRA().find(([k]) => k === id);
    $('selName').textContent = label; $('selDesc').textContent = desc;
    return;
  }
  const labels = layoutLabels();
  const r = panelRect(id);
  $('selName').textContent = labels[id];
  $('selDesc').textContent = tr(...PANEL_DESC[id]);
  $('selVisible').checked = !hiddenPanels.includes(id);
  $('selScale').value = String(r.k); $('selScaleV').textContent = `${Math.round(r.k * 100)} %`;
  $('selPos').textContent = tr('dash.selPos', 'Position {x}, {y} · Größe {w} × {h} px').replace('{x}', Math.round(r.x * 19.2)).replace('{y}', Math.round(r.y * 10.8)).replace('{w}', Math.round(r.w * 19.2)).replace('{h}', Math.round(r.h * 10.8));
  const styled = STYLE_PANELS.includes(id);
  $('selStyleBox').hidden = !styled;
  $('selStatsNote').hidden = styled || id !== 'stats';
  if (styled && $('stPanel').value !== id) { $('stPanel').value = id; paintStyleForm(); }
}
function selectPanel(id) {
  if (id !== layoutSel) paintInspTabs.user = false;
  layoutSel = id;
  paintLayoutEditor(); paintVisibility();
  if (window.matchMedia('(max-width: 1180px)').matches) $('selCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function saveLayout() {
  $('layoutMsg').textContent = tr('dash.layoutSaving', 'Speichere …');
  try { await api('overlay/layout', { layout: layoutData }); $('layoutMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.'); }
  catch (e) { $('layoutMsg').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); }
}
function makeDraggable(box, id, canvas) {
  box.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    box.setPointerCapture(ev.pointerId);
    const rect0 = canvas.getBoundingClientRect();
    const start = panelRect(id);
    const gx = ev.clientX, gy = ev.clientY;
    let moved = false;
    const move = (e2) => {
      const dx = ((e2.clientX - gx) / rect0.width) * 100, dy = ((e2.clientY - gy) / rect0.height) * 100;
      if (!moved && Math.abs(e2.clientX - gx) + Math.abs(e2.clientY - gy) < 4) return;
      moved = true;
      box.classList.add('drag');
      const x = Math.max(0, Math.min(100 - start.w, start.x + dx)), y = Math.max(0, Math.min(100 - start.h, start.y + dy));
      box.style.left = x + '%'; box.style.top = y + '%';
      layoutData[id] = { ...(layoutData[id] || {}), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
      paintLayoutWarn(layoutWarnings());
    };
    const up = () => {
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.classList.remove('drag');
      if (layoutSel !== id) paintInspTabs.user = false;
      layoutSel = id;
      if (moved) saveLayout();
      paintLayoutEditor(); paintVisibility();
    };
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
  });
  // Tastatur: Pfeiltasten verschieben in kleinen Schritten (mit Umschalt größer)
  box.addEventListener('keydown', (ev) => {
    const step = ev.shiftKey ? 5 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); layoutSel = id; paintLayoutEditor(); return; }
    if (!d) return;
    ev.preventDefault();
    const r = panelRect(id);
    layoutData[id] = { ...(layoutData[id] || {}), x: Math.max(0, Math.min(100 - r.w, r.x + d[0])), y: Math.max(0, Math.min(100 - r.h, r.y + d[1])) };
    layoutSel = id; paintLayoutEditor(); $('layoutCanvas').querySelector(`[data-panel="${id}"]`)?.focus();
    clearTimeout(makeDraggable.t); makeDraggable.t = setTimeout(saveLayout, 400);
  });
}
function paintLayoutEditor() {
  const canvas = $('layoutCanvas');
  const labels = layoutLabels();
  const warns = layoutWarnings();
  const warnIds = new Set(warns.map((w) => w[0]));
  const nodes = hudZones().map(([, key, fb, x, y, w, h]) => el('div', { class: 'zone', style: `left:${x}%;top:${y}%;width:${w}%;height:${h}%` }, tr(key, fb)));
  const g = document.documentElement.dataset.game || 'cs2';
  for (const id of Object.keys(LAYOUT_EDITOR_DEFAULTS)) {
    if ((id === 'hud' || id === 'situation') && g !== 'pz') continue;
    const r = panelRect(id);
    const off = hiddenPanels.includes(id);
    const box = el('div', { class: 'win' + (id === layoutSel ? ' sel' : '') + (off ? ' off' : '') + (warnIds.has(id) ? ' warn' : '') + (id === 'bits' ? ' gold' : ''),
      tabindex: '0', role: 'button', 'data-panel': id, 'aria-pressed': String(id === layoutSel),
      'aria-label': `${labels[id]}${off ? ' - ' + tr('dash.layoutHiddenBox', 'Ausgeblendet') : ''}`,
      style: `left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%` },
    el('div', { class: 't' }, labels[id]));
    makeDraggable(box, id, canvas);
    nodes.push(box);
  }
  // Welches Spiel die gestrichelten Flächen meinen (unten links, unauffällig)
  nodes.unshift(el('div', { class: 'stage-game' }, document.documentElement.dataset.game === 'pz' ? 'Project Zomboid' : 'Counter-Strike 2'));
  canvas.replaceChildren(...nodes);
  paintLayoutWarn(warns);
  paintSelected();
}
$('selVisible').onchange = () => {
  const id = layoutSel;
  hiddenPanels = $('selVisible').checked ? hiddenPanels.filter((x) => x !== id) : [...hiddenPanels, id];
  paintVisibility(); paintLayoutEditor(); saveHidden();
};
$('selScale').oninput = () => {
  const id = layoutSel;
  layoutData[id] = { ...(layoutData[id] || layoutDefault(id)), scale: Number($('selScale').value) };
  paintLayoutEditor();
  clearTimeout(paintSelected.t); paintSelected.t = setTimeout(saveLayout, 400);
};
$('overlayCopy').onclick = () => navigator.clipboard?.writeText($('overlayUrl').value).then(() => { $('overlayCopy').textContent = '✓'; setTimeout(() => { $('overlayCopy').textContent = tr('dash.copyUrl', 'Kopieren'); }, 1400); }).catch(() => $('overlayUrl').select());
// ---------- Aussehen der Fenster ----------
const STYLE_DEFAULT = { theme: 'unknown', accent: '', opacity: 82, shape: 'cut', radius: 12, border: true, glow: true };
let styleData = {}; let stylePainted = false; let styleTimer = null;
const curStyle = () => ({ ...STYLE_DEFAULT, ...(styleData[$('stPanel').value] || {}) });
function paintStyleForm() {
  const st = curStyle();
  $('stTheme').value = st.theme; $('stAccentDefault').checked = !st.accent; $('stAccent').value = st.accent || '#B026FF'; $('stAccent').disabled = !st.accent;
  $('stOpacity').value = st.opacity; $('stOpacityV').textContent = st.opacity + ' %';
  $('stShape').value = st.shape; $('stRadius').value = st.radius; $('stRadiusV').textContent = st.radius + ' px'; $('stRadius').disabled = st.shape !== 'round';
  $('stBorder').checked = st.border; $('stGlow').checked = st.glow;
  paintStylePreview(st);
}
function paintStylePreview(st) {
  const p = $('stPreview');
  p.className = 'sp-panel' + (st.theme !== 'unknown' ? ' st-' + st.theme : '') + (st.shape === 'round' ? ' st-round' : '') + (st.border ? '' : ' st-noborder') + (st.glow ? '' : ' st-noglow');
  p.style.setProperty('--p-a', String(st.opacity / 100)); p.style.setProperty('--p-r', st.radius + 'px');
  if (st.accent) p.style.setProperty('--accent', st.accent); else p.style.removeProperty('--accent');
  $('stPreviewLbl').textContent = (layoutLabels()[$('stPanel').value] || '').toUpperCase();
}
function readStyleForm() {
  return { theme: $('stTheme').value, accent: $('stAccentDefault').checked ? '' : $('stAccent').value, opacity: Number($('stOpacity').value),
    shape: $('stShape').value, radius: Number($('stRadius').value), border: $('stBorder').checked, glow: $('stGlow').checked };
}
async function saveStyles() {
  try { const r = await api('overlay/styles', { styles: styleData }); styleData = r.styles; $('stMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.'); }
  catch (e) { $('stMsg').textContent = e.message; }
}
function onStyleInput() {
  styleData[$('stPanel').value] = readStyleForm();
  paintStyleForm();
  clearTimeout(styleTimer); styleTimer = setTimeout(saveStyles, 400);
}
function paintStyles(ov) {
  if (stylePainted) return;
  stylePainted = true;
  styleData = JSON.parse(JSON.stringify(ov.styles || {}));
  const labels = layoutLabels();
  $('stPanel').replaceChildren(...STYLE_PANELS.map((id) => el('option', { value: id }, labels[id])));
  $('customCss').value = ov.customCss || '';
  paintStyleForm();
}
$('stPanel').onchange = () => { layoutSel = $('stPanel').value; paintLayoutEditor(); };
for (const id of ['stTheme', 'stAccent', 'stOpacity', 'stShape', 'stRadius', 'stBorder', 'stGlow', 'stAccentDefault']) $(id).addEventListener(id === 'stOpacity' || id === 'stRadius' || id === 'stAccent' ? 'input' : 'change', onStyleInput);
$('stAll').onclick = () => { const st = readStyleForm(); for (const id of STYLE_PANELS) styleData[id] = { ...st }; saveStyles(); };
$('stReset').onclick = () => { delete styleData[$('stPanel').value]; paintStyleForm(); saveStyles(); };
$('customCssSave').onclick = async () => {
  try { await api('overlay/styles', { customCss: $('customCss').value }); $('customCssMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.'); }
  catch (e) { $('customCssMsg').textContent = e.message; }
};
$('layoutReset').onclick = async () => {
  layoutData = {};
  paintLayoutEditor();
  await saveLayout();
};
// ---------- Vorlagen, Optionen, Beispieldaten, OBS-Quellen ----------
function paintArrange(ov) {
  $('arStats').value = ov.statsLayout || 'row';
  $('arStack').checked = ov.autoStack !== false;
  const on = (ov.demo || 0) > Date.now();
  $('arDemo').textContent = on ? tr('dash.arDemoOff2', 'Beispieldaten in OBS ausblenden') : tr('dash.arDemoOn2', 'Beispieldaten in OBS zeigen (10 Min.)');
  $('arDemo').dataset.on = on ? '1' : '';
}
async function arrange(body, msg, path = 'overlay/arrange') {
  try {
    const r = await api(path, body);
    const ov = r.overlay;
    layoutData = Object.fromEntries(ov.windows.filter((w) => w.position.custom).map((w) => [w.id, { x: w.position.x, y: w.position.y, ...(w.position.scale !== 1 ? { scale: w.position.scale } : {}) }]));
    hiddenPanels = ov.windows.filter((w) => !w.visible).map((w) => w.id);
    paintLayoutEditor(); paintVisibility();
    $('arMsg').textContent = msg || tr('dash.layoutSaved', 'Gespeichert.');
  } catch (e) { $('arMsg').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); }
}
$('arPresetApply').onclick = () => {
  if (!confirm(tr('dash.arPresetConfirm', 'Vorlage übernehmen? Deine bisherigen Positionen und sichtbaren Fenster werden ersetzt.'))) return;
  arrange({ preset: $('arPreset').value }, tr('dash.arPresetDone', 'Vorlage übernommen - in OBS sofort zu sehen.'));
};
// Meine Layouts: aktuelles Bild unter Namen speichern, umschalten, löschen
let svData = [];
function paintSaved(list) {
  svData = list || [];
  const cur = $('svList').value;
  $('svList').replaceChildren(...(svData.length ? svData.map((x) => el('option', { value: x.name }, `${x.name}${x.game ? ` · ${x.game === 'pz' ? 'Zomboid' : 'CS2'}` : ''}`))
    : [el('option', { value: '' }, tr('dash.svNone', '– noch keins –'))]));
  if (svData.some((x) => x.name === cur)) $('svList').value = cur;
  $('svApply').disabled = $('svDel').disabled = !svData.length;
}
async function loadSaved() { try { paintSaved((await api('overlay/saved')).list); } catch { /* ältere Version */ } }
async function savedOp(op, name) {
  try { const r = await api('overlay/saved', { op, name }); paintSaved(r.list); return r; }
  catch (e) { $('arMsg').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); return null; }
}
$('svSave').onclick = async () => {
  const name = $('svName').value.trim();
  if (!name) { $('svName').focus(); $('arMsg').textContent = tr('dash.svNeedName', 'Bitte einen Namen eingeben.'); return; }
  if (svData.some((x) => x.name.toLowerCase() === name.toLowerCase()) && !confirm(tr('dash.svOverwrite', 'Layout „{name}“ überschreiben?').replace('{name}', name))) return;
  if (await savedOp('save', name)) { $('svList').value = name; $('svName').value = ''; $('arMsg').textContent = tr('dash.svSaved', 'Layout „{name}“ gespeichert.').replace('{name}', name); }
};
$('svApply').onclick = () => { const name = $('svList').value; if (name) arrange({ op: 'apply', name }, tr('dash.svApplied', 'Layout „{name}“ geladen - in OBS sofort zu sehen.').replace('{name}', name), 'overlay/saved'); };
$('svDel').onclick = async () => {
  const name = $('svList').value;
  if (name && confirm(tr('dash.svDelQ', 'Layout „{name}“ löschen? Das aktuelle Overlay bleibt, wie es ist.').replace('{name}', name)) && await savedOp('remove', name)) $('arMsg').textContent = tr('dash.svDeleted', 'Gelöscht.');
};
setTimeout(loadSaved, 1200);
$('arStats').onchange = () => arrange({ options: { statsLayout: $('arStats').value } });
$('arStack').onchange = () => arrange({ options: { autoStack: $('arStack').checked } });
$('arDemo').onclick = async () => {
  try { await api('overlay/demo', { on: !$('arDemo').dataset.on, minutes: 10 }); } catch (e) { $('arMsg').textContent = e.message; }
};
async function obsSources(mode) {
  const q = mode === 'single' ? tr('dash.arObsSingleQ', 'In der aktuellen OBS-Szene eine Browser-Quelle „ChaosCore Overlay“ (1920 × 1080) anlegen oder aktualisieren?')
    : tr('dash.arObsSplitQ', 'In der aktuellen OBS-Szene für jedes sichtbare Fenster eine eigene Browser-Quelle („ChaosCore …“) anlegen oder aktualisieren? Andere Quellen bleiben unberührt.');
  if (!confirm(q)) return;
  $('arMsg').textContent = tr('dash.arObsWorking', 'Spreche mit OBS …');
  try {
    const r = await api('obs/overlay-sources', { mode });
    $('arMsg').textContent = tr('dash.arObsDone', 'OBS-Szene „{scene}“: {c} angelegt, {u} aktualisiert.').replace('{scene}', r.scene).replace('{c}', r.created.length).replace('{u}', r.updated.length);
  } catch (e) { $('arMsg').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); }
}
$('arObsSingle').onclick = () => obsSources('single');
$('arObsSplit').onclick = () => obsSources('split');
let profilesPainted = false;
// Texte und Spiel (Zomboid-Anzeigen) kommen evtl. erst nach dem ersten Zeichnen: dann neu zeichnen
document.addEventListener('i18n-ready', () => { if (layoutData) { paintLayoutEditor(); paintVisibility(); } });

// ---------- Studio-Bühne: echtes Overlay (Beispieldaten nur in der Vorschau) in 1920 x 1080, passend verkleinert ----------
let stuView = 'full';
function stuFit() {
  const f = $('stuFrame'), w = $('stuStage')?.clientWidth || 0;
  if (f && w) f.style.transform = `scale(${w / 1920})`;
}
function stuLoad() {
  const f = $('stuFrame');
  if (!f || f.getAttribute('src') || !f.offsetParent) return;
  f.src = '/overlay?demo=1&studio=1';
  f.onload = () => { stuFit(); setTimeout(measureFonts, 1500); };
}
const stuRo = new ResizeObserver(stuFit);
if ($('stuStage')) stuRo.observe($('stuStage'));
setInterval(() => { if ($('stuFrame')?.offsetParent) { stuLoad(); measureFonts(); } }, 4000);
$('subtabs')?.addEventListener('click', () => setTimeout(stuLoad, 50));
document.addEventListener('click', (e) => { if (e.target.closest('.navbtn[data-nav="overlay"]')) setTimeout(stuLoad, 80); });
for (const b of document.querySelectorAll('.seg-view [data-view]')) b.onclick = () => {
  stuView = b.dataset.view;
  for (const x of document.querySelectorAll('.seg-view [data-view]')) x.classList.toggle('on', x === b);
  $('stuWrap').classList.toggle('phone', stuView === 'phone');
  requestAnimationFrame(stuFit);
};
