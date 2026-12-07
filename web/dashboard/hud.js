// ---------- Overlay → Spieler-HUD, Effekte → Simulator, Einstellungen → Bereiche ----------
// Fragt nur ab, solange eine der Karten sichtbar ist (spart Leistung auf dem Streaming-PC).
const HUD_MODES = [['always', 'dash.hudAlways', 'Immer'], ['need', 'dash.hudNeedMode', 'Bei Bedarf'], ['off', 'dash.hudOff', 'Nie']];
let hudCfgSig = '';

async function hudSave(set, okText) {
  try { await api('hud/config', { set }); $('hudMsg').textContent = okText || tr('dash.queueSaved', 'Gespeichert.'); hudCfgSig = ''; }
  catch (e) { $('hudMsg').textContent = e.message; }
}

function paintHudConfig(d) {
  const sig = JSON.stringify([d.config, d.on, d.fields?.length]);
  if (sig === hudCfgSig) return;
  hudCfgSig = sig;
  const c = d.config || {};
  $('hudShow').checked = d.on !== false;
  $('hudNeed').value = String(c.needLevel || 2);
  $('hudZombies').value = String(c.zombiesNeed || 5);
  if (document.activeElement !== $('stuLook')) $('stuLook').value = c.look || 'auto';
  $('hudMomentSec').value = String(c.momentSec || 6);
  $('hudMoments').checked = c.moments !== false;
  $('hudCards').checked = c.cards !== false;
  $('hudFigure').checked = c.figure !== false;
  $('hudFields').replaceChildren(...(d.fields || []).map((f) => {
    const cur = c.fields?.[f.id] || f.def;
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': f.label }, ...HUD_MODES.map(([m, key, label]) => {
      const b = el('button', { type: 'button', class: m === cur ? 'on' : '', 'aria-pressed': String(m === cur) }, tr(key, label));
      b.onclick = () => hudSave({ fields: { [f.id]: m } });
      return b;
    }));
    return el('div', { class: 'row2', style: 'align-items:center;margin:6px 0' }, el('span', {}, f.label), seg);
  }));
}

function paintHudLive(d) {
  const h = d.hud;
  if (!h) { $('hudLive').textContent = tr('dash.hudNoData', 'Noch keine Werte: Spiel starten (Mod 1.5.0) oder unter Effekte → Ausprobieren den Simulator einschalten.'); return; }
  const moods = Object.entries(h.moodles || {}).map(([k, v]) => `${k} ${v}`).join(', ') || '–';
  const wounds = (h.body || []).filter((b) => b.w).map((b) => `${b.p}: ${b.w}`).join(', ') || '–';
  $('hudLive').textContent = `${d.sim ? tr('dash.simTag', 'Simulator') + ' · ' : ''}${h.char?.name || ''} · ${tr('dash.hudMoods', 'Zustände')}: ${moods} · ${tr('dash.hudWounds', 'Wunden')}: ${wounds}${h.infected ? ' · ' + tr('dash.hudInfected', 'INFIZIERT') : ''}`;
}

function paintSim(s) {
  $('simToggle').textContent = s.on ? tr('dash.simStop', 'Simulator beenden') : tr('dash.simStart', 'Simulator starten');
  $('simToggle').classList.toggle('primary', !s.on);
  $('simReset').disabled = !s.on; $('simPause').disabled = !s.on;
  $('simCalls').textContent = s.on && s.calls.length ? tr('dash.simCalls', 'Zuletzt im Simulator: {list}').replace('{list}', s.calls.map((c) => `${c.cmd} (${c.user || '–'})`).join(', ')) : '';
}

const hudVisible = () => $('hudCard')?.offsetParent !== null || $('pzSimCard')?.offsetParent !== null;
async function hudPoll() {
  if (document.hidden || !hudVisible()) return;
  try {
    const d = await api('hud');
    paintHudConfig(d); paintHudLive(d);
    if ($('pzSimCard')?.offsetParent !== null) paintSim(await api('sim'));
  } catch { /* nächster Versuch */ }
}
setInterval(hudPoll, 2000);

$('hudShow').onchange = async () => { try { await api('features', { set: { hud: $('hudShow').checked } }); hudCfgSig = ''; } catch (e) { $('hudMsg').textContent = e.message; } };
$('hudNeed').onchange = () => hudSave({ needLevel: Number($('hudNeed').value) });
$('hudZombies').onchange = () => hudSave({ zombiesNeed: Number($('hudZombies').value) });
$('stuLook').onchange = () => hudSave({ look: $('stuLook').value }, tr('dash.layoutSaved', 'Gespeichert.'));
$('hudMomentSec').onchange = () => hudSave({ momentSec: Number($('hudMomentSec').value) });
$('hudMoments').onchange = () => hudSave({ moments: $('hudMoments').checked });
$('hudCards').onchange = () => hudSave({ cards: $('hudCards').checked });
$('hudFigure').onchange = () => hudSave({ figure: $('hudFigure').checked });
$('hudCardFigure').onclick = () => api('hud/card', { kind: 'figure' }).then(() => { $('hudMsg').textContent = tr('dash.hudCardShown', 'Im Overlay eingeblendet.'); }).catch((e) => { $('hudMsg').textContent = e.message; });
$('hudCardFile').onclick = () => api('hud/card', { kind: 'file' }).then(() => { $('hudMsg').textContent = tr('dash.hudCardShown', 'Im Overlay eingeblendet.'); }).catch((e) => { $('hudMsg').textContent = e.message; });
// Handy-Vorschau: das echte Overlay, so klein wie auf einem Telefon (390 px breit) - zeigt, was dort noch lesbar ist
$('hudPhone').onclick = () => {
  const f = $('hudPhoneFrame');
  f.hidden = !f.hidden;
  if (!f.hidden) { f.src = '/overlay?preview=1'; f.onload = () => { try { const d = f.contentDocument; d.documentElement.style.zoom = String(390 / 1920); d.body.style.width = '1920px'; d.body.style.height = '1080px'; } catch { /* egal */ } }; }
  else f.src = 'about:blank';
};

$('simToggle').onclick = async () => {
  try { const on = $('simToggle').textContent === tr('dash.simStart', 'Simulator starten'); paintSim(await api('sim', { on })); $('simMsg').textContent = on ? tr('dash.simOnMsg', 'Läuft. Echte Einlösungen werden erstattet.') : ''; refresh(); }
  catch (e) { $('simMsg').textContent = e.message; }
};
$('simReset').onclick = () => api('sim', { on: true, reset: true }).then(paintSim).catch((e) => { $('simMsg').textContent = e.message; });
let simPaused = false;
$('simPause').onclick = () => { simPaused = !simPaused; $('simPause').textContent = simPaused ? tr('dash.simResume', 'Weiter') : tr('dash.simPause', 'Anhalten'); api('sim', { on: true, paused: simPaused }).then(paintSim).catch((e) => { $('simMsg').textContent = e.message; }); };

// Bereiche an und aus
async function paintAreaSwitches() {
  let d;
  try { d = await api('features'); } catch { return; }
  $('featList').replaceChildren(...d.list.map((f) => {
    const cb = el('input', { type: 'checkbox' }); cb.checked = d.features[f.id] !== false;
    cb.onchange = async () => { try { await api('features', { set: { [f.id]: cb.checked } }); $('featMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); } catch (e) { $('featMsg').textContent = e.message; cb.checked = !cb.checked; } };
    return el('div', { class: 'row2', style: 'align-items:center' }, el('span', {}, f.label), el('label', { class: 'switch' }, cb, el('span')));
  }));
}
document.querySelector('[data-nav="settings"]')?.addEventListener('click', () => setTimeout(paintAreaSwitches, 50));
paintAreaSwitches();
