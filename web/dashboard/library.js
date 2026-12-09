// Dashboard - Bibliothek (Zomboid): Landkarte Wirkung × Preis, Zelle öffnet ihre Effekte (an/aus, Vorrat),
// Aufstellungen speichern/ansehen/anwenden (mit Rotation), Tauschvorschlag. Daten: GET /api/library.
let libData = null, libOpen = null;
const libPool = new Set(JSON.parse(localStorage.getItem('ucc_libpool') || '[]'));
const saveLibPool = () => localStorage.setItem('ucc_libpool', JSON.stringify([...libPool]));

async function loadLibrary() {
  try { libData = await api('library'); paintLibrary(); } catch (e) { $('libMsg').textContent = e.message; }
}

function paintLibrary() {
  const d = libData;
  if (!d) return;
  const sm = d.sum;
  $('libSum').textContent = tr('dash.libSum', '{total} Effekte · Kanalpunkte an: {on} von {limit} Plätzen · Bits-Stufen an: {bits}')
    .replace('{total}', sm.total).replace('{on}', sm.pointsOn).replace('{limit}', sm.limit).replace('{bits}', sm.bitsOn);
  $('libSum').classList.toggle('bad', sm.pointsOn > sm.limit);
  const cell = (wk, tier) => d.cells.find((c) => c.wk === wk && c.tier === tier);
  const head = [el('div', { class: 'lib-h' }, ''), ...d.tiers.map((t) => el('div', { class: 'lib-h' }, t.label, el('small', {}, t.max ? `≤ ${t.max}` : `> ${d.tiers.at(-2).max}`)))];
  const body = d.kinds.flatMap((k) => [el('div', { class: 'lib-h lib-row' }, k.label), ...d.tiers.map((t) => {
    const c = cell(k.id, t.id);
    if (!c) return el('div', { class: 'lib-cell empty' }, '–');
    const open = libOpen === `${k.id}|${t.id}`;
    return el('button', { type: 'button', class: `lib-cell${open ? ' open' : ''}${c.on ? ' has-on' : ''}`, title: `${k.label} · ${t.label}`, onclick: () => { libOpen = open ? null : `${k.id}|${t.id}`; paintLibrary(); } },
      el('b', {}, String(c.on)), el('span', {}, ` / ${c.total}`),
      el('small', {}, `${c.help ? `♥${c.help}` : ''}${c.help && c.harm ? ' ' : ''}${c.harm ? `☠${c.harm}` : ''}`));
  })]);
  $('libMap').style.gridTemplateColumns = `auto repeat(${d.tiers.length}, 1fr)`;
  $('libMap').replaceChildren(...head, ...body);
  // geöffnete Zelle
  $('libCell').hidden = !libOpen;
  if (libOpen) {
    const [wk, tier] = libOpen.split('|');
    const rows = d.rows.filter((r) => r.wk === wk && r.tier === tier).sort((a, b) => (b.enabled - a.enabled) || a.cost - b.cost);
    $('libCellTitle').textContent = `${d.kinds.find((k) => k.id === wk)?.label} · ${d.tiers.find((t) => t.id === tier)?.label} (${rows.length})`;
    $('libList').replaceChildren(...rows.slice(0, 60).map((r) => el('li', { class: r.enabled ? 'chk-ok' : 'chk-wait' },
      el('span', { class: 'chk-ico' }, r.direction === 'help' ? '♥' : r.direction === 'harm' ? '☠' : '·'),
      el('div', {},
        el('b', {}, r.title), r.risk ? el('span', { class: `risk risk-${r.risk}`, title: riskHint(r) }, riskLabel(r.risk)) : '', el('span', { class: 'muted' }, ` · ${r.kind === 'bits' ? `${r.cost} Bits` : `${r.cost} ${tr('dash.thPoints', 'Punkte')}`}${r.used ? ` · ${r.used}×` : ''}${r.invalid ? ' · ⚠' : ''}`),
        r.prompt ? el('small', {}, r.prompt) : el('small', { class: 'lib-nodesc' }, tr('dash.libNoDesc', '⚠ Ohne Beschreibung: Zuschauer sehen im Effekt-Banner nur die automatische Kurzbeschreibung. Im Effekt-Editor ergänzen.')),
        r.prompt && r.prompt.split(/(?<=[.!?])\s/)[0].length > 90 ? el('small', { class: 'lib-nodesc' }, tr('dash.libLongDesc', '⚠ Erster Satz länger als 90 Zeichen: im Effekt-Banner wird er gekürzt.')) : '',
        el('span', { class: 'tests-acts' },
          el('label', { class: 'switch', title: tr('dash.libToggle', 'An/aus') }, el('input', { type: 'checkbox', checked: r.enabled, disabled: r.invalid && !r.enabled, onchange: (e) => libToggle(r, e.target.checked) }), el('span', {})),
          r.kind === 'points' ? el('button', { type: 'button', class: `ghostBtn mini${libPool.has(r.id) ? ' on' : ''}`, title: tr('dash.libPool', 'Für den wechselnden Vorrat merken'), onclick: () => { if (libPool.has(r.id)) libPool.delete(r.id); else libPool.add(r.id); saveLibPool(); paintLibrary(); } }, libPool.has(r.id) ? '↻ ✓' : '↻') : '')))));
  }
  // Aufstellungen
  $('luPoolInfo').textContent = libPool.size ? tr('dash.luPoolInfo', 'Vorrat: {n} markierte Effekte (für wechselnde Plätze).').replace('{n}', libPool.size) : tr('dash.luPoolNone', 'Kein Vorrat markiert: Die Aufstellung speichert genau die eingeschalteten Effekte.');
  $('luList').replaceChildren(...(d.lineups || []).map((lu) => el('li', {},
    el('span', { class: 'chk-ico' }, '☰'),
    el('div', {},
      el('b', {}, lu.name),
      el('span', { class: 'muted' }, ` · ${lu.points.length} ${tr('dash.luFixed', 'fest')}${lu.rotate ? ` + ${lu.rotate} ${tr('dash.luRotating', 'wechselnd aus')} ${lu.pool.length}` : ''} · ${lu.bits.length} Bits`),
      lu.appliedAt ? el('small', {}, tr('dash.luApplied', 'zuletzt angewendet: {t}').replace('{t}', new Date(lu.appliedAt).toLocaleString())) : '',
      el('span', { class: 'tests-acts' },
        el('button', { type: 'button', class: 'mini', onclick: () => luPreview(lu) }, tr('dash.luPreview', 'Ansehen & anwenden')),
        el('button', { type: 'button', class: 'ghostBtn mini', onclick: () => luDelete(lu) }, tr('dash.delete', 'Löschen')))))));
  // Tauschvorschlag
  $('libSwap').replaceChildren(...(d.swap || []).map((s) => el('li', {},
    el('span', { class: 'chk-ico' }, '⇄'),
    el('div', {},
      el('span', {}, el('b', {}, s.out.title), ` (${s.out.used}×) → `, el('b', {}, s.in.title), ` · ${s.in.cost}`),
      el('small', {}, s.why),
      el('span', { class: 'tests-acts' }, el('button', { type: 'button', class: 'mini', onclick: () => libSwapDo(s) }, tr('dash.libSwapDo', 'Tauschen')))))));
  if (!(d.swap || []).length) $('libSwap').replaceChildren(el('li', { class: 'muted' }, tr('dash.libSwapNone', 'Gerade kein sinnvoller Tausch.')));
}

async function libToggle(r, on) {
  try {
    const res = await api(r.kind === 'bits' ? 'bits/action' : 'action', { id: r.id, enabled: on });
    if (res.warning) banner(res.warning, true);
  } catch (e) { banner(e.message, true); }
  await loadLibrary(); refresh();
}
async function libSwapDo(s) {
  try { await api('action', { id: s.out.id, enabled: false }); await api('action', { id: s.in.id, enabled: true }); showToast(tr('dash.libSwapped', 'Getauscht.')); } catch (e) { banner(e.message, true); }
  await loadLibrary(); refresh();
}
async function luDelete(lu) {
  if (!confirm(tr('dash.luDeleteQ', 'Aufstellung „{n}“ löschen?').replace('{n}', lu.name))) return;
  try { await api('lineup/delete', { id: lu.id }); await loadLibrary(); } catch (e) { banner(e.message, true); }
}
async function luPreview(lu) {
  try {
    const r = await api('lineup/preview', { id: lu.id });
    const byId = new Map((libData?.rows || []).map((x) => [x.key, x.title]));
    const names = (kind, ids) => ids.map((id) => byId.get(`${kind}:${id}`) || id).join(', ');
    const dd = r.diff, box = $('luPreview');
    box.hidden = false;
    box.replaceChildren(
      el('b', {}, tr('dash.luPreviewHead', 'Vorschau: {n}').replace('{n}', lu.name)),
      el('div', {}, `＋ ${dd.points.on.length}: ${names('points', dd.points.on) || '–'}`),
      el('div', {}, `－ ${dd.points.off.length}: ${names('points', dd.points.off) || '–'}`),
      dd.bits.on.length || dd.bits.off.length ? el('div', {}, `Bits ＋${dd.bits.on.length} －${dd.bits.off.length}`) : '',
      dd.picked.length ? el('div', { class: 'muted' }, tr('dash.luPicked', 'Diesmal aus der Rotation: {l}').replace('{l}', names('points', dd.picked))) : '',
      dd.points.missing.length ? el('div', { class: 'muted' }, tr('dash.luMissing', '{n} Effekte gibt es nicht mehr – werden übersprungen.').replace('{n}', dd.points.missing.length)) : '',
      el('div', { class: 'row2', style: 'gap:6px;margin-top:6px' },
        el('button', { type: 'button', class: 'primary', onclick: () => luApply(lu, dd.picked) }, tr('dash.luApply', 'Anwenden')),
        el('button', { type: 'button', class: 'ghostBtn', onclick: () => { box.hidden = true; } }, tr('dash.cancel', 'Abbrechen'))));
  } catch (e) { banner(e.message, true); }
}
async function luApply(lu, picked) {
  $('libMsg').textContent = tr('dash.luApplying', 'Wende an und gleiche mit Twitch ab …');
  try {
    const r = await api('lineup/apply', { id: lu.id, picked });
    $('libMsg').textContent = tr('dash.luDone', '„{n}“ ist aktiv.').replace('{n}', lu.name) + (r.warnings?.length ? ' ⚠ ' + r.warnings.join(' · ') : '');
    $('luPreview').hidden = true;
  } catch (e) { $('libMsg').textContent = e.message; }
  await loadLibrary(); refresh();
}
$('luSave').onclick = async () => {
  const name = $('luName').value.trim();
  if (!name) { $('luName').focus(); return; }
  const same = (libData?.lineups || []).find((l) => l.name.toLowerCase() === name.toLowerCase());
  try {
    await api('lineup/save', { from: 'current', name, id: same?.id, pool: [...libPool], rotate: Number($('luRotate').value) || 0, mix: $('luMix').checked });
    showToast(tr('dash.luSaved', 'Aufstellung gespeichert.'));
    $('luName').value = '';
    await loadLibrary();
  } catch (e) { banner(e.message, true); }
};
$('libCellClose').onclick = () => { libOpen = null; paintLibrary(); };
document.querySelector('[data-nav="effects"]')?.addEventListener('click', () => setTimeout(() => { if ($('libCard').classList.contains('tab-on')) loadLibrary(); }, 60));
$('subtabs')?.addEventListener('click', (e) => { if (e.target.closest('[data-tab="library"]')) setTimeout(loadLibrary, 30); });
