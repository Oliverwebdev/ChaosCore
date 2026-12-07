// ---------- Overlay → Info & Chat, Community → Befehle, die ChaosCore mitbringt ----------
let extrasLoaded = false;
async function loadExtras() {
  let d;
  try { d = await api('overlay/extras'); } catch { return; }
  const i = d.info, c = d.chatBox, v = d.viewerStyle;
  $('infoMode').value = i.mode; $('infoEvery').value = i.everyMin; $('infoShow').value = i.showSec; $('infoHeadline').value = i.headline; $('infoRaid').checked = i.onRaid;
  $('cbMax').value = c.max; $('cbFade').value = c.fadeSec; $('cbCmds').checked = c.hideCommands; $('cbBots').value = c.hideBots.join(', ');
  $('vsHold').value = v.holdMin; $('vsCool').value = v.cooldownSec;
  try { const f = await api('features'); $('cbOn').checked = !!f.features.chatOverlay; $('vsOn').checked = !!f.features.viewerStyle; } catch { /* egal */ }
  extrasLoaded = true;
}
const extrasSave = (body, msg) => api('overlay/extras', body).then(() => { $(msg).textContent = tr('dash.queueSaved', 'Gespeichert.'); }).catch((e) => { $(msg).textContent = e.message; });
$('infoSave').onclick = () => extrasSave({ info: { mode: $('infoMode').value, everyMin: Number($('infoEvery').value), showSec: Number($('infoShow').value), headline: $('infoHeadline').value, onRaid: $('infoRaid').checked } }, 'infoMsg');
$('infoNow').onclick = () => extrasSave({ showInfo: true }, 'infoMsg');
$('cbOn').onchange = () => api('features', { set: { chatOverlay: $('cbOn').checked } }).then(() => { $('cbMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); }).catch((e) => { $('cbMsg').textContent = e.message; });
$('cbSave').onclick = () => extrasSave({ chatBox: { max: Number($('cbMax').value), fadeSec: Number($('cbFade').value), hideCommands: $('cbCmds').checked, hideBots: $('cbBots').value.split(',').map((x) => x.trim()).filter(Boolean) } }, 'cbMsg');
$('vsOn').onchange = () => api('features', { set: { viewerStyle: $('vsOn').checked } }).then(() => { $('vsMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); }).catch((e) => { $('vsMsg').textContent = e.message; });
$('vsSave').onclick = () => extrasSave({ viewerStyle: { holdMin: Number($('vsHold').value), cooldownSec: Number($('vsCool').value) } }, 'vsMsg');
$('vsReset').onclick = () => extrasSave({ resetStyle: true }, 'vsMsg');

async function loadAutoCmds() {
  let d;
  try { d = await api('commands'); } catch { return; }
  const en = document.documentElement.lang === 'en';
  $('acList').replaceChildren(...d.list.map((c) => {
    const on = el('input', { type: 'checkbox', 'data-id': c.id }); on.checked = d.commands.enabled[c.id] !== false;
    const name = el('input', { class: 'ss-input', 'data-id': c.id, value: d.commands.names[c.id] || '', placeholder: en ? c.en : c.de, style: 'max-width:160px', 'aria-label': c.label });
    return el('div', { class: 'row2', style: 'align-items:center;margin:4px 0' }, el('span', {}, el('b', {}, en ? c.en : c.de), ' · ', c.label), el('div', { style: 'display:flex;gap:8px;align-items:center' }, name, el('label', { class: 'switch' }, on, el('span'))));
  }));
  $('acCool').value = d.commands.cooldownSec;
  $('acMods').value = d.commands.mods.level;
  $('acModLog').textContent = d.modLog.length ? tr('dash.acModLog', 'Zuletzt von Moderatoren: {list}').replace('{list}', d.modLog.slice(0, 5).map((x) => `${x.user}: ${x.what}`).join(' · ')) : '';
}
$('acSave').onclick = async () => {
  const enabled = {}, names = {};
  for (const cb of document.querySelectorAll('#acList input[type=checkbox]')) enabled[cb.dataset.id] = cb.checked;
  for (const inp of document.querySelectorAll('#acList input.ss-input')) if (inp.value.trim()) names[inp.dataset.id] = inp.value.trim().toLowerCase();
  try { await api('commands', { set: { enabled, names, cooldownSec: Number($('acCool').value), mods: { level: $('acMods').value } } }); $('acMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); loadAutoCmds(); }
  catch (e) { $('acMsg').textContent = e.message; }
};
document.querySelector('[data-nav="overlay"]')?.addEventListener('click', () => { if (!extrasLoaded) loadExtras(); });
document.querySelector('[data-nav="community"]')?.addEventListener('click', () => setTimeout(loadAutoCmds, 50));
loadExtras(); loadAutoCmds();
