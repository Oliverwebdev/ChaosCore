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
      : tr('dash.chkDone', '{ok} wirken · {guard} von Schutzregeln verhindert · {fail} Probleme').replace('{ok}', n('ok')).replace('{guard}', n('guard')).replace('{fail}', n('fail'))
        + (items.some((i) => i.testOnly) ? ' · ' + tr('dash.chkTestOnly', '{n} nur in der Testwelt prüfbar').replace('{n}', items.filter((i) => i.testOnly).length) : '');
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
  testsAfterCheck(!!c.running);
}

async function loadSlots() {
  $('slotsMsg').textContent = tr('dash.checking', 'Prüfe …');
  try {
    const r = await api('twitch/slots');
    paintPlan(r.plan);
    if (!r.connected) { $('slotsMsg').textContent = (r.error || tr('dash.slotsOffline', 'Twitch nicht verbunden – Plätze unbekannt.')) + ' ' + tr('dash.planOffline', 'Der Platzplan zeigt deshalb nur deine eingeschalteten Effekte.'); return; }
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
      el('td', { class: 'muted' }, { game: tr('dash.slotsOwnGame', 'dieses Spiel'), other: tr('dash.slotsOwnOther', 'anderes Spiel'), foreign: tr('dash.slotsOwnForeign', 'ohne Zuordnung'), outside: tr('dash.slotsOwnOutside', 'nicht von ChaosCore') }[x.owner]),
      el('td', {}, x.owner === 'outside' ? (x.adopted ? el('span', { class: 'muted' }, tr('dash.slotsAdopted', 'übernommen')) : el('button', { type: 'button', class: 'ghostBtn mini', title: tr('dash.slotsAdoptTip', 'Legt einen ChaosCore-Effekt mit gleichem Namen und Preis an (ausgeschaltet).'), onclick: () => adoptReward(x) }, tr('dash.slotsAdopt', 'Übernehmen'))) : ''))));
    $('slotsMsg').textContent = r.free <= 5 ? tr('dash.slotsTight2', 'Fast voll: „Belohnungen mit Twitch abgleichen“ räumt alles von ChaosCore auf; von Hand angelegte Belohnungen im Twitch-Dashboard löschen oder weniger Effekte einschalten.')
      : tr('dash.slotsInfo', 'Eingeschaltet: {p} von {pt} Kanalpunkte-Effekten, {b} von {bt} Bits-Stufen.').replace('{p}', r.effects.pointsOn).replace('{pt}', r.effects.points).replace('{b}', r.effects.bitsOn).replace('{bt}', r.effects.bits);
  } catch (e) { $('slotsMsg').textContent = e.message; }
}

// ---- Platzplan: 50 Felder, je Feld ein Twitch-Platz; darunter der Katalog (was gerade keinen Platz belegt) ----
const PLAN_STATE = { on: ['dash.planOn', 'an'], off: ['dash.planOff', 'auf Twitch, aus'], wait: ['dash.planWait', 'eingeschaltet, noch nicht auf Twitch'], other: ['dash.slotsOwnOther', 'anderes Spiel'], foreign: ['dash.slotsOwnForeign', 'ohne Zuordnung'], outside: ['dash.slotsOwnOutside', 'nicht von ChaosCore'], free: ['dash.planFree', 'frei'] };
function paintPlan(p) {
  if (!p) return;
  const open = (t) => { const a = (lastStatus?.actions || []).find((x) => x.id === t.id); if (a) fx.open('points', a); };
  $('slotGrid').replaceChildren(...p.tiles.map((t, i) => {
    const st = tr(...PLAN_STATE[t.state] || ['', t.state]);
    const label = t.state === 'free' ? `${i + 1}: ${st}` : `${i + 1}: ${t.title || ''}${t.cost ? ` (${t.cost})` : ''} · ${t.wk ? tr('dash.wk_' + t.wk, t.wk) + ' · ' : ''}${st}${t.over ? ' · ' + tr('dash.planOver', 'passt nicht mehr') : ''}`;
    const cls = `slot s-${t.state}${t.wk ? ` wk-${t.wk}` : ''}${t.over ? ' over' : ''}${t.dir ? ` dir-${t.dir}` : ''}`;
    return t.id ? el('button', { type: 'button', class: cls, role: 'listitem', title: label, 'aria-label': label, onclick: () => open(t) }, t.over ? '!' : '')
      : el('span', { class: cls, role: 'listitem', title: label, 'aria-label': label });
  }));
  const kinds = Object.entries(p.catalog).filter(([, c]) => c.all);
  $('slotCatalog').replaceChildren(
    el('div', { class: p.over ? 'warn' : 'muted' }, p.over
      ? tr('dash.planOverMsg', '{n} eingeschaltete Effekte passen nicht mehr auf Twitch. Schalte so viele aus oder lösche fremde Belohnungen.').replace('{n}', p.over)
      : tr('dash.planSum', '{used} von {limit} Plätzen belegt, {free} frei.').replace('{used}', p.used).replace('{limit}', p.limit).replace('{free}', p.free)),
    kinds.length ? el('div', { class: 'chips' }, el('span', { class: 'muted' }, tr('dash.planCatalog', 'Nicht auf Twitch (aus):')),
      ...kinds.map(([k, c]) => el('button', { type: 'button', class: `opt wk-${k}`, title: tr('dash.planCatalogHint', 'In der Effektliste zeigen'), onclick: () => showKindInList(k) }, `${tr('dash.wk_' + k, k)} ${c.off}`))) : '');
}

// ---- Effekt-Tests: Teststand je Effekt, von Hand markieren, Fehlerhafte pausieren, Testwelt ----
const segVal = (id, attr) => $(id).querySelector('button.on')?.dataset[attr];
const segInit = (id, onPick) => $(id).addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  onPick?.(b);
});
let tests = null;
const TEST_ICON = { ok: '✔', guard: '⚠', fail: '✖', untested: '·' };
async function loadTests() {
  try { tests = await api('pz/tests'); paintTests(); } catch (e) { $('testsMsg').textContent = e.message; }
}
function paintWorld() {
  const tw = tests?.testWorld, save = tests?.save, test = segVal('chkWorld', 'world') === 'test';
  $('chkWorldBtns').hidden = !test;
  $('chkWorldForget').hidden = !tw;
  $('chkWorldInfo').textContent = test
    ? (tw ? tr('dash.chkWorldIs', 'Testwelt: „{w}“.').replace('{w}', tw) + (save && save !== tw ? ' ' + tr('dash.chkWorldOther', 'Geladen ist gerade „{s}“ – bitte die Testwelt laden.').replace('{s}', save) : '')
      : tr('dash.chkWorldNone', 'Noch keine Testwelt gemerkt. Neue Welt in Project Zomboid anlegen (z. B. „ChaosCore-Test“), laden und hier merken – oder einfach starten, dann merkt ChaosCore die geladene Welt.'))
    : tr('dash.chkWorldExplain', 'Dein echter Spielstand: Die Figur ist geschützt, Lärm und Hubschrauber locken keine echten Zombies an, und am Ende wird alles zurückgesetzt (Werte, Wunden, Uhrzeit, Wetter, Waffenzustand, Batterien, Geschenke, Zombies, Fahrzeuge, Feuer). Effekte, die den Spielstand dauerhaft ändern (Umgebung, Fahrzeugschäden, Kleidung ablegen, Frisur, Erfahrung), lässt der Check hier aus – die prüft nur die Testwelt.');
}
const RISK_TXT = { harmless: ['dash.riskHarmless', 'harmlos'], expires: ['dash.riskExpires', 'läuft aus'], lasting: ['dash.riskLasting', 'bleibt im Spiel'], critical: ['dash.riskCritical', 'kritisch'] };
function riskLabel(k) { const t = RISK_TXT[k]; return t ? tr(t[0], t[1]) : ''; }
function riskHint(r) {
  return r.undo === false ? tr('dash.riskNoUndo', 'Ändert den Spielstand dauerhaft – der Stream-Check prüft ihn nur in der Testwelt.')
    : r.risk === 'critical' ? tr('dash.riskCriticalHint', 'Kann die Figur ernsthaft gefährden (Zombies, Schaden, Feuer). Die Gnadenregel bremst ihn.') : '';
}
function paintTests() {
  if (!tests) return;
  paintWorld();
  const sm = tests.sum || {};
  $('testsSum').textContent = tr('dash.testsSum', '· {ok} wirken · {fail} Fehler · {open} offen · {held} pausiert').replace('{ok}', sm.ok || 0).replace('{fail}', sm.fail || 0).replace('{open}', sm.open || 0).replace('{held}', sm.held || 0);
  const q = $('testsFilter').value.trim().toLowerCase(), show = segVal('testsShow', 'show');
  const rows = (tests.rows || []).filter((r) => (!q || r.title.toLowerCase().includes(q))
    && (show === 'all' || (show === 'open' && (r.status === 'untested' || r.stale)) || (show === 'fail' && r.status === 'fail') || (show === 'held' && r.held)));
  const when = (t) => (t ? new Date(t).toLocaleString(undefined, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
  const how = { manual: tr('dash.testsHowManual', 'von Hand'), check: tr('dash.testsHowCheck', 'Check im Spielstand'), 'check-test': tr('dash.testsHowTest', 'Check in der Testwelt') };
  const btn = (label, title, fn) => el('button', { type: 'button', class: 'ghostBtn mini', title, onclick: fn }, label);
  $('testsList').replaceChildren(...rows.slice(0, 400).map((r) => el('li', { class: `chk-${r.stale ? 'wait' : r.status === 'untested' ? 'wait' : r.status}${r.held ? ' held' : ''}` },
    el('span', { class: 'chk-ico' }, r.stale ? '↻' : TEST_ICON[r.status] || '?'),
    el('div', {},
      el('b', {}, r.title), r.risk ? el('span', { class: `risk risk-${r.risk}`, title: riskHint(r) }, riskLabel(r.risk)) : '', el('span', { class: 'muted' }, ` · ${r.kind === 'bits' ? `${r.cost} Bits` : `${r.cost} ${tr('dash.thPoints', 'Punkte')}`}${r.enabled ? '' : ' · ' + tr('dash.off', 'aus')}${r.held ? ' · ⏸ ' + tr('dash.testsHeld', 'pausiert') : ''}`),
      el('small', {}, r.status === 'untested' ? tr('dash.testsUntested', 'noch nicht geprüft') : `${r.stale ? tr('dash.testsStale', 'geändert seit dem Test') + ' · ' : ''}${how[r.how] || ''} ${when(r.at)}${r.detail && r.detail !== '{}' ? ' · ' + r.detail : ''}`),
      el('span', { class: 'tests-acts' },
        btn('✔', tr('dash.testsMarkOk', 'Im Spiel gesehen: wirkt'), () => markTest(r, 'ok')),
        btn('✖', tr('dash.testsMarkFail', 'Im Spiel gesehen: wirkt nicht'), () => markTest(r, 'fail')),
        r.status !== 'untested' ? btn('↺', tr('dash.testsMarkReset', 'Teststand vergessen'), () => markTest(r, null)) : '',
        btn(r.held ? '▶' : '⏸', r.held ? tr('dash.testsRelease', 'Wieder freigeben') : tr('dash.testsHold', 'Pausieren'), () => holdTests([r.key], !r.held)))))));
  $('testsMsg').textContent = rows.length > 400 ? tr('dash.testsMore', 'Nur die ersten 400 – Suche benutzen.') : '';
}
async function markTest(r, status) {
  try { await api('pz/tests/mark', { kind: r.kind, id: r.id, status }); await loadTests(); } catch (e) { banner(e.message, true); }
}
async function holdTests(keys, on) {
  try {
    tests = { ...tests, ...(await api('pz/tests/hold', { keys, on })) };
    paintTests();
    showToast(on ? tr('dash.testsHeldToast', 'Pausiert.') : tr('dash.testsReleasedToast', 'Wieder freigegeben.'));
  } catch (e) { banner(e.message, true); }
}
segInit('chkWorld', () => paintWorld());
segInit('chkOnly');
segInit('testsShow', () => paintTests());
$('testsFilter').oninput = () => paintTests();
$('testsBox').addEventListener('toggle', () => { if ($('testsBox').open) loadTests(); });
$('testsHoldFailed').onclick = () => holdTests([], true);
$('testsReleaseAll').onclick = () => holdTests([], false);
$('chkWorldRemember').onclick = async () => { try { await api('pz/tests/world', {}); await loadTests(); } catch (e) { banner(e.message, true); } };
$('chkWorldForget').onclick = async () => { try { await api('pz/tests/world', { clear: true }); await loadTests(); } catch (e) { banner(e.message, true); } };
let chkWasRunning = false, testsTried = false;
function testsAfterCheck(running) {
  if (chkWasRunning && !running) loadTests();
  chkWasRunning = running;
  if (!testsTried && document.body.dataset.section === 'effects') { testsTried = true; loadTests(); }
}

async function adoptReward(x) {
  if (!confirm(tr('dash.slotsAdoptQ', '„{t}“ übernehmen? Twitch lässt fremde Belohnungen nur von dem Programm ändern, das sie angelegt hat. ChaosCore legt deshalb einen eigenen Effekt mit gleichem Namen und Preis an – ausgeschaltet. Lösche danach das Original im Twitch-Dashboard und schalte den neuen Effekt ein; seine Wirkung stellst du unter Effekte ein.').replace('{t}', x.title))) return;
  try { await api('rewards/adopt', { title: x.title, cost: x.cost, prompt: x.prompt }); showToast(tr('dash.slotsAdoptDone', 'Übernommen – jetzt das Original auf Twitch löschen.')); loadSlots(); refresh(); } catch (e) { banner(e.message, true); }
}

$('chkStart').onclick = async () => {
  const kinds = [$('chkPoints').checked && 'points', $('chkBits').checked && 'bits'].filter(Boolean);
  if (!kinds.length) return;
  const world = segVal('chkWorld', 'world') || 'existing', only = segVal('chkOnly', 'only') || 'open';
  if (!confirm(world === 'test' ? tr('dash.chkConfirmTest', 'Effekte jetzt in deiner Testwelt auslösen? Es erscheinen echte Zombies, die Figur ist geschützt.')
    : tr('dash.chkConfirm2', 'Effekte jetzt in deinem bestehenden Spielstand auslösen? Die Figur ist geschützt, und am Ende setzt ChaosCore alles zurück. Ganz ohne Risiko ist nur eine eigene Testwelt.'))) return;
  try { await api('pz/check', { kinds, only, world }); } catch (e) { banner(e.message, true); }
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
