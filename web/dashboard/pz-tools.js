// Dashboard - Werkzeuge für Project Zomboid: Stream-Check (alle Effekte im Spiel prüfen), Twitch-Plätze
// (50er-Grenze) und Hardcore (Einstellungen, Countdown abbrechen). Wird aus paint() aufgerufen.
const CHK_ICON = { wait: '·', run: '…', ok: '✔', guard: '⚠', fail: '✖', skip: '–' };
let slotsLoaded = false;

function pzToolsPaint(s) {
  if (!$('pzCheckCard')) return;
  const g = s.game || {};
  // ---- Stream-Check ----
  const c = g.check || { running: false, items: [] };
  $('chkStart').hidden = !!c.running; $('chkCancel').hidden = !c.running;
  $('chkStart').disabled = !g.link?.connected;
  $('chkStart').title = g.link?.connected ? '' : tr('dash.chkNeedGame', 'Erst Project Zomboid mit Spielstand starten.');
  const items = c.items || [];
  const n = (st) => items.filter((i) => i.status === st).length;
  $('chkSum').textContent = !items.length ? ''
    : c.running ? tr('dash.chkRunning', 'Läuft: {d} von {n} geprüft …').replace('{d}', items.length - n('wait') - n('run')).replace('{n}', items.length)
      : tr('dash.chkDone', '{ok} wirken · {guard} von Schutzregeln verhindert · {fail} Probleme').replace('{ok}', n('ok')).replace('{guard}', n('guard')).replace('{fail}', n('fail'));
  $('chkSum').className = 'chk-sum' + (!c.running && items.length ? (n('fail') ? ' bad' : ' good') : '');
  const pr = c.protect, cl = c.cleanup || {};
  $('chkProtect').hidden = !pr;
  $('chkProtect').textContent = pr === 'on' ? tr('dash.chkProtectOn', '🛡 Figur geschützt – sie kann während des Checks nicht sterben.')
    : pr === 'unavailable' ? tr('dash.chkProtectNo', '⚠ Ohne Schutz: Die installierte Mod ist zu alt.')
      : pr === 'done' ? tr('dash.chkProtectDone', 'Aufgeräumt: {z} Zombies, {i} Gegenstände, {c} Fahrzeuge entfernt, Werte zurückgesetzt.').replace('{z}', cl.zombies || 0).replace('{i}', cl.items || 0).replace('{c}', cl.cars || 0)
        : tr('dash.chkProtectFail', 'Aufräumen hat nicht geantwortet – der Schutz endet in der Mod nach ein paar Minuten von selbst.');
  const sig = JSON.stringify(items.map((i) => [i.id, i.status, i.detail]));
  if ($('chkList').dataset.sig !== sig) {
    $('chkList').dataset.sig = sig;
    const detail = (i) => (!i.detail || i.detail === '{}' ? (i.status === 'ok' ? tr('dash.chkOk', 'wirkt im Spiel') : '') : i.detail);
    $('chkList').replaceChildren(...items.map((i) => el('li', { class: `chk-${i.status}` },
      el('span', { class: 'chk-ico' }, CHK_ICON[i.status] || '?'),
      el('div', {}, el('b', {}, i.title), el('span', { class: 'muted' }, ` · ${i.kind === 'bits' ? `${i.cost} Bits` : `${i.cost} ${tr('dash.thPoints', 'Punkte')}`}${i.direction ? ` · ${i.direction === 'help' ? '♥' : '☠'}` : ''}`),
        detail(i) ? el('small', {}, detail(i)) : ''))));
  }
  if (document.activeElement !== $('ovLite')) $('ovLite').checked = !!g.overlayLite;
  // ---- Hardcore ----
  const hc = g.hardcore;
  if (hc && document.activeElement?.closest?.('#hcCard') == null) {
    $('hcEnabled').checked = !!hc.enabled; $('hcMin').value = hc.minBits; $('hcCountdown').value = hc.countdownSec; $('hcAborts').value = hc.abortPerStream;
  }
  const live = g.hardcoreLive;
  $('hcLive').hidden = !live;
  if (live) {
    $('hcLiveText').textContent = tr('dash.hcLiveText', 'Hardcore-Countdown läuft: „{title}“ von {user}').replace('{title}', s.state.current?.title || '?').replace('{user}', s.state.current?.user || '?');
    $('hcLiveLeft').textContent = tr('dash.hcLeft', 'noch {n}× Abbrechen in diesem Stream').replace('{n}', live.abortsLeft);
    $('hcAbort').disabled = !live.abortsLeft;
  }
  if (!slotsLoaded && document.body.dataset.section === 'effects') { slotsLoaded = true; loadSlots(); }
}

async function loadSlots() {
  $('slotsMsg').textContent = tr('dash.checking', 'Prüfe …');
  try {
    const r = await api('twitch/slots');
    if (!r.connected) { $('slotsMsg').textContent = r.error || tr('dash.slotsOffline', 'Twitch nicht verbunden – Plätze unbekannt.'); return; }
    const seg = (cls, n, label) => (n > 0 ? el('i', { class: cls, style: `flex:${n}`, title: `${label}: ${n}` }) : '');
    const thisOff = r.thisGame - r.thisGameOn;
    $('slotsBar').replaceChildren(seg('on', r.thisGameOn, 'an'), seg('off', thisOff, 'aus'), seg('other', r.otherGames, 'andere Spiele'), seg('foreign', r.foreign, 'ohne Zuordnung'), seg('outside', r.outside || 0, 'nicht von ChaosCore'), seg('free', r.free, 'frei'));
    const dot = (cls, t) => el('span', {}, el('b', { class: `dot ${cls}` }), t);
    $('slotsLegend').replaceChildren(
      dot('on', tr('dash.slotsOn', '{n} dieses Spiel, an').replace('{n}', r.thisGameOn)),
      dot('off', tr('dash.slotsOff', '{n} dieses Spiel, aus').replace('{n}', thisOff)),
      dot('other', tr('dash.slotsOther', '{n} andere Spiele (aus)').replace('{n}', r.otherGames)),
      dot('foreign', tr('dash.slotsForeign', '{n} ohne Zuordnung').replace('{n}', r.foreign)),
      r.outside ? dot('outside', tr('dash.slotsOutside', '{n} nicht von ChaosCore (von Hand angelegt)').replace('{n}', r.outside)) : '',
      dot('free', tr('dash.slotsFree', '{n} frei von {max}').replace('{n}', r.free).replace('{max}', r.limit)));
    $('slotsList').replaceChildren(...r.rewards.map((x) => el('tr', { class: `slot-${x.owner}` },
      el('td', {}, x.title), el('td', { class: 'mono', style: 'text-align:right' }, String(x.cost)),
      el('td', {}, x.on ? tr('dash.on', 'an') : tr('dash.off', 'aus')),
      el('td', { class: 'muted' }, { game: tr('dash.slotsOwnGame', 'dieses Spiel'), other: tr('dash.slotsOwnOther', 'anderes Spiel'), foreign: tr('dash.slotsOwnForeign', 'ohne Zuordnung'), outside: tr('dash.slotsOwnOutside', 'nicht von ChaosCore') }[x.owner]))));
    $('slotsMsg').textContent = r.free <= 5 ? tr('dash.slotsTight2', 'Fast voll: „Belohnungen mit Twitch abgleichen“ räumt alles von ChaosCore auf; von Hand angelegte Belohnungen im Twitch-Dashboard löschen oder weniger Effekte einschalten.')
      : tr('dash.slotsInfo', 'Eingeschaltet: {p} von {pt} Kanalpunkte-Effekten, {b} von {bt} Bits-Stufen.').replace('{p}', r.effects.pointsOn).replace('{pt}', r.effects.points).replace('{b}', r.effects.bitsOn).replace('{bt}', r.effects.bits);
  } catch (e) { $('slotsMsg').textContent = e.message; }
}

$('chkStart').onclick = async () => {
  const kinds = [$('chkPoints').checked && 'points', $('chkBits').checked && 'bits'].filter(Boolean);
  if (!kinds.length) return;
  if (!confirm(tr('dash.chkConfirm', 'Alle eingeschalteten Effekte jetzt im Spiel auslösen? Am besten in einem Test-Spielstand – es erscheinen echte Zombies.'))) return;
  try { await api('pz/check', { kinds }); } catch (e) { banner(e.message, true); }
  refresh();
};
$('chkCancel').onclick = async () => { try { await api('pz/check/cancel', {}); } catch (e) { banner(e.message, true); } refresh(); };
$('slotsReload').onclick = () => loadSlots();
$('ovLite').onchange = async () => { try { await api('pz', { overlayLite: $('ovLite').checked }); showToast(tr('dash.layoutSaved', 'Gespeichert.')); } catch (e) { banner(e.message, true); } };
$('hcSave').onclick = async () => {
  const enabled = $('hcEnabled').checked;
  if (enabled && !confirm(tr('dash.hcConfirm', 'Hardcore erlauben? Zuschauer können deine Figur dann mit Bits wirklich beißen lassen oder töten. Ich möchte das.'))) { $('hcEnabled').checked = false; return; }
  try {
    await api('pz', { hardcore: { enabled, minBits: Number($('hcMin').value), countdownSec: Number($('hcCountdown').value), abortPerStream: Number($('hcAborts').value) } });
    $('hcMsg').textContent = enabled ? tr('dash.hcOn', 'Hardcore ist erlaubt. Schalte die Hardcore-Stufen unter Bits ein.') : tr('dash.hcOff', 'Hardcore ist aus.');
  } catch (e) { $('hcMsg').textContent = e.message; }
  refresh();
};
$('hcAbort').onclick = async () => { try { await api('pz/hardcore/abort', {}); showToast(tr('dash.hcAborted', 'Abgebrochen – die Bits bleiben als Guthaben.')); } catch (e) { banner(e.message, true); } refresh(); };

// ---------- Leibwächter (Test): rufen, Befehle geben, Zustand aus dem Herzschlag der Mod ----------
const GD_TASK = { guard: ['dash.gdTGuard', 'Wache'], follow: ['dash.gdTFollow', 'folgt'], wait: ['dash.gdTWait', 'wartet'], patrol: ['dash.gdTPatrol', 'Patrouille'], hold: ['dash.gdTHold', 'hält Stellung'], hunt: ['dash.gdTHunt', 'jagt'], fight: ['dash.gdTFight', 'kämpft'], cover: ['dash.gdTCover', 'deckt deinen Rücken'], screen: ['dash.gdTScreen', 'stellt sich dazwischen'], night: ['dash.gdTNight', 'Nachtwache'], retreat: ['dash.gdTRetreat', 'zieht sich zurück'], lure: ['dash.gdTLure', 'lenkt die Horde ab'], car: ['dash.gdTCar', 'fährt mit'] };
const gdHours = (h) => (h >= 24 ? `${Math.floor(h / 24)} T ${Math.round(h % 24)} h` : `${h} h`);
let gdSig = '';
function guardsPaint(s) {
  const list = s.game?.link?.guards || [];
  const sig = JSON.stringify(list);
  if (sig === gdSig) return;
  gdSig = sig;
  const box = $('gdList');
  if (!list.length) { box.textContent = tr('dash.gdNone', 'Kein Leibwächter aktiv.'); return; }
  box.replaceChildren(...list.map((g) => {
    const row = document.createElement('div'); row.className = 'gd-row';
    const n = document.createElement('b'); n.textContent = g.name;
    const hp = document.createElement('div'); hp.className = 'gd-hp'; hp.title = `${g.hp}/${g.maxHp} HP`;
    const bar = document.createElement('i'); bar.style.width = Math.max(0, Math.min(100, (g.hp / Math.max(1, g.maxHp)) * 100)) + '%'; hp.appendChild(bar);
    const t = GD_TASK[g.task] || [null, g.task];
    const task = document.createElement('span'); task.textContent = (t[0] ? tr(t[0], t[1]) : t[1]) + (g.kills ? ` · ${g.kills} ✝` : '');
    const left = document.createElement('span'); left.className = 'muted'; left.textContent = tr('dash.gdLeft', 'noch {t}').replace('{t}', gdHours(g.left));
    row.append(n, hp, task, left); return row;
  }));
}
async function gdSend(body, okText) {
  $('gdMsg').textContent = tr('dash.gdWorking', 'Sende ans Spiel …');
  try { const r = await api('pz/guard', body); $('gdMsg').textContent = okText(r); } catch (e) { $('gdMsg').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); }
}
$('gdSpawn').onclick = () => gdSend({ spawn: true, name: 'Test' }, (r) => tr('dash.gdSpawned', '{name} ist da.').replace('{name}', r.info?.name || 'Test'));
for (const b of document.querySelectorAll('#guardCard [data-order]')) {
  b.onclick = () => {
    if (b.dataset.order === 'dismiss' && !confirm(tr('dash.gdDismissQ', 'Alle Leibwächter entlassen? Sie fallen sofort um.'))) return;
    gdSend({ order: b.dataset.order, ...(b.dataset.order === 'wait' ? { hours: 1 } : {}) }, () => tr('dash.gdOrdered', 'Befehl gegeben.'));
  };
}
