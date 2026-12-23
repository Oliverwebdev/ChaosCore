// Dashboard - Updates, Onboarding.
// Wird beim Ausliefern in dashboard.html eingesetzt (siehe src/web-pages.js): alle Teile laufen
// zusammen in EINEM Skript, in dieser Reihenfolge.
// ---------- Updates ----------
let updateInfo = null;
function paintUpdate(u) {
  updateInfo = u;
  const info = $('updateInfo'), box = $('updateBox');
  if (u.channelSetting) $('updateChannel').value = u.channelSetting;
  box.style.display = 'none'; $('updateBadge').style.display = 'none'; if ($('navUpdateTag')) $('navUpdateTag').hidden = true;
  if (!u.configured) { info.textContent = tr('dash.updateNone', 'Keine automatische Update-Prüfung eingerichtet.'); return; }
  if (u.error) { info.textContent = tr('dash.updateCheckFail', 'Update-Prüfung nicht möglich: {err}').replace('{err}', u.error); return; }
  if (!u.newer) { info.textContent = tr('dash.updateCurrent', 'Du hast die aktuelle Version ({current}).').replace('{current}', u.current); return; }
  info.textContent = tr('dash.updateNewer2', 'Neue Version verfügbar: {latest} (du hast {current}).').replace('{latest}', u.latest).replace('{current}', u.current);
  $('updateBadge').textContent = '⬆ ' + tr('dash.updateBadge', 'Update {v}').replace('{v}', u.latest);
  $('updateBadge').style.display = '';
  if ($('navUpdateTag')) $('navUpdateTag').hidden = false;
  box.style.display = '';
  $('updateNotes').textContent = u.notes || '';
  $('updateNotesBox').style.display = u.notes ? '' : 'none';
  const btn = $('updateInstall');
  if (u.canInstall && u.installable) {
    btn.style.display = '';
    $('updateMsg').textContent = tr('dash.updateHow', 'Lädt den Installer von GitHub, prüft ihn und installiert ihn. ChaosCore startet danach neu - deine Einstellungen bleiben erhalten.')
      + (u.signatureCheck ? ' ' + tr('dash.updateSigned', 'Installiert wird nur, was der Entwickler signiert hat.') : '');
  } else if (u.canInstall && u.awaitingSignature) {
    btn.style.display = 'none';
    $('updateMsg').textContent = tr('dash.updateAwaitSig', 'Die neue Version wird gerade noch signiert. Schau in ein paar Minuten nochmal vorbei.');
  } else {
    btn.style.display = 'none';
    const why = u.installBlocked === 'portable' ? tr('dash.updatePortable', 'In der portablen Version bitte die neue ZIP selbst herunterladen:')
      : tr('dash.updateManual', 'Hier geht das Aktualisieren nur von Hand:');
    $('updateMsg').replaceChildren(why + ' ', el('a', { href: u.url, target: '_blank', rel: 'noopener', style: 'color:var(--cyan)' }, tr('dash.updateLoadNow', 'jetzt laden')));
  }
}
async function loadUpdate(force) {
  try { paintUpdate(await api('update-check' + (force ? '?force=1' : ''))); }
  catch (e) { $('updateInfo').textContent = tr('dash.updateFailed', 'Update-Prüfung fehlgeschlagen: {msg}').replace('{msg}', e.message); }
}
loadUpdate(false);
$('updateBadge').onclick = () => reveal('updateInfo');
$('updateChannel').onchange = async () => {
  try { paintUpdate(await api('update/channel', { channel: $('updateChannel').value })); }
  catch (e) { $('updateMsg').textContent = e.message; }
};
// Installieren: neueste Version (body {}) oder eine bestimmte aus "Versionen" ({ version, downgrade }).
// Fortschritt immer in der Versions-Karte oben (Balken + Text).
async function installVersion(body, btn) {
  btn.disabled = true;
  try { await api('update/install', body); }
  catch (e) { btn.disabled = false; $('updateMsg').textContent = e.message; $('updateBox').style.display = ''; return; }
  $('updateBox').style.display = '';
  $('updateInstall').style.display = 'none';
  $('updateMeter').style.display = '';
  const verOf = (st) => `${st.version}|${st.build?.build || ''}`;
  let from = null;
  try { from = verOf(await api('status')); } catch { /* egal */ }
  const poll = async () => {
    let j = null;
    try { j = await api('update/status'); } catch { /* ChaosCore startet gerade neu */ }
    if (j?.phase === 'error') { btn.disabled = false; $('updateMsg').textContent = tr('dash.updateError', 'Update fehlgeschlagen: {msg}').replace('{msg}', j.error); return; }
    if (j?.phase === 'downloading') {
      const pct = j.total ? Math.round((j.bytes / j.total) * 100) : 0;
      $('updateMeterBar').style.width = pct + '%';
      $('updateMsg').textContent = tr('dash.updateDownloading', 'Lade herunter … {pct} %').replace('{pct}', pct);
    } else {
      $('updateMeterBar').style.width = '100%';
      $('updateMsg').textContent = tr('dash.updateInstalling', 'Installiere … ChaosCore startet gleich neu, dieses Fenster lädt sich danach selbst neu.');
      // Neue Version läuft, sobald die Prüfung eine andere Version meldet
      try { const st = await api('status'); if (from && verOf(st) !== from) { location.reload(); return; } } catch { /* noch nicht wieder da */ }
    }
    setTimeout(poll, 1500);
  };
  poll();
}
$('updateInstall').onclick = () => installVersion({}, $('updateInstall'));

// ---------- Versionen: alle Releases, gezielt wechseln (auch zurück) ----------
async function loadReleases(force = false) {
  const box = $('relList');
  box.replaceChildren(el('div', { class: 'muted' }, tr('dash.checkingVersion', 'Prüfe …')));
  let d;
  try { d = await api(`update/releases${force ? '?force=1' : ''}`); } catch (e) { box.replaceChildren(el('div', { class: 'muted' }, e.message)); return; }
  if (!d.configured) { box.replaceChildren(el('div', { class: 'muted' }, tr('dash.updateNone', 'Keine automatische Update-Prüfung eingerichtet.'))); return; }
  if (d.error && !d.list.length) { box.replaceChildren(el('div', { class: 'muted' }, tr('dash.updateCheckFail', 'Update-Prüfung nicht möglich: {err}').replace('{err}', d.error))); return; }
  if (!d.list.length) { box.replaceChildren(el('div', { class: 'muted' }, tr('dash.relNone', 'Auf GitHub gibt es noch keine veröffentlichte Version.'))); return; }
  $('relBlocked').hidden = d.canInstall;
  if (!d.canInstall) $('relBlocked').textContent = d.installBlocked === 'portable' ? tr('dash.relPortable', 'Portable Version: Versionen bitte selbst als ZIP von GitHub laden (Link bei jeder Version).') : tr('dash.relNotInstalled', 'Wechseln geht nur in der installierten Windows-Version. Hier siehst du die Versionen und ihre Änderungen.');
  box.replaceChildren(...d.list.map((r) => {
    const when = r.published ? new Date(r.published).toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'medium' }) : '';
    const tags = [r.same ? el('span', { class: 'tag on' }, tr('dash.relInstalled', 'installiert')) : null, r.prerelease ? el('span', { class: 'tag' }, 'Beta') : null, r.newer ? el('span', { class: 'tag' }, tr('dash.relNewer', 'neuer')) : null].filter(Boolean);
    const btn = el('button', { type: 'button', class: r.newer ? 'primary' : 'ghostBtn' }, r.newer ? tr('dash.relInstall', 'Installieren') : tr('dash.relBack', 'Zurück auf diese Version'));
    btn.hidden = r.same || !d.canInstall || !r.installable;
    btn.onclick = () => {
      if (r.older && !confirm(tr('dash.relConfirmOld', 'Auf die ältere Version {v} wechseln? Vorher wird automatisch gesichert. Ältere Versionen kennen neuere Einstellungen evtl. nicht – unter „Sicherungen“ kommst du zurück.').replace('{v}', r.version))) return;
      if (r.newer && !confirm(tr('dash.relConfirmNew', 'Version {v} installieren? ChaosCore startet danach neu.').replace('{v}', r.version))) return;
      installVersion({ version: r.version, downgrade: !!r.older }, btn);
    };
    const notes = r.notes ? el('details', {}, el('summary', { class: 'muted' }, tr('dash.updateNotes', 'Was ist neu?')), el('pre', { class: 'rel-notes' }, r.notes)) : null;
    return el('div', { class: 'rel-row' + (r.same ? ' current' : '') },
      el('div', { class: 'rel-head' }, el('b', {}, r.version), ...tags, el('span', { class: 'muted' }, when), el('span', { class: 'grow' }), btn, el('a', { href: r.url, target: '_blank', rel: 'noopener', class: 'muted' }, 'GitHub')),
      notes);
  }));
}
$('relReload').onclick = () => loadReleases(true);
document.querySelector('[data-nav="system"]').addEventListener('click', () => { if (!$('relList').dataset.loaded) { $('relList').dataset.loaded = '1'; loadReleases(); } });

// die statische Feature-Übersicht steht fest, die
// Einrichtungs-Checkliste darunter wird einmal beim Öffnen live geprüft (dieselbe Prüfung wie
// "Systemcheck", aber hier nur die offenen Punkte, einladend statt technisch formuliert).
const ONBOARDING_FEATURES = [
  ['onboardingFeatAction', 'Eigener Aktions-Builder: neue Effekte ganz ohne Code zusammenklicken.'],
  ['onboardingFeatPreset', 'Presets teilen oder sichern: Tasten, Aktionen, Overlay-Look als eine Datei.'],
  ['onboardingFeatAccess', 'Zugriffsregeln pro Aktion: z. B. „nur Abonnenten/VIPs/Moderatoren“.'],
  ['onboardingFeatGoal', 'Community-Ziel: ein gemeinsamer Fortschrittsbalken für deinen Chat.'],
  ['onboardingFeatSeason', 'Season & Chaos-Score: eine laufende Bestenliste über mehrere Streams.'],
  ['onboardingFeatQueue', 'Warteschlangen-Politik: wie viele Effekte gleichzeitig warten dürfen.'],
  ['onboardingFeatStats', 'Session Stats: Kills, Tode und wer dich mit einem Effekt erledigt hat.'],
];
const paintFeatures = () => $('onboardingFeatures').replaceChildren(...ONBOARDING_FEATURES.map(([k, fallback]) => el('li', {}, tr('dash.' + k, fallback))));
paintFeatures();
document.addEventListener('i18n-ready', () => { paintFeatures(); ssLastKey = ''; refreshStats(); if (bmData) paintBmItems(); });
// „Stream bereit“ ist überall dieselbe Pflichtprüfung (Server: streamReady) und ändert sich ohne Neuladen
let onboardingSetup = null;
function paintOnboarding(s) {
  if (s?.ready) paintOnboarding.ready = s.ready;
  if (!onboardingSetup || !paintOnboarding.ready) return;
  const open = [...onboardingSetup, ...paintOnboarding.ready.open];
  $('onboardingChecklist').textContent = open.length ? tr('dash.onboardingMissing', 'Noch offen: {items}').replace('{items}', open.join(' · ')) : tr('dash.onboardingOk', 'Alles bereit.');
}
(async () => {
  try {
    const r = await api('checks');
    onboardingSetup = r.checks.filter((c) => c.level === 'fail').map((c) => c.label); // Einrichtung: nur, was wirklich fehlt
    paintOnboarding();
  } catch (e) { $('onboardingChecklist').textContent = tr('dash.syncFail', 'Fehler: {msg}').replace('{msg}', e.message); }
})();
