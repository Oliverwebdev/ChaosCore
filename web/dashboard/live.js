// Dashboard - Bereich "Live" (ChaosCore 2): großer Effekt-Ring mit Restzeit, "Braucht dich" (was gerade
// eine Handlung von dir braucht), Zahlen dieser Session und die letzten Highlights.
// Wird bei jedem Statusabruf aus paint() (status.js) aufgerufen.
const LV_RING = 2 * Math.PI * 74;
let lvCurrent = null;
let lvHlAsked = false;
let lvLocalHidden = false; // "Lokale Clips sind aus" für diese Sitzung ausgeblendet

function lvTick() {
  const c = lvCurrent;
  const ring = $('lvRing');
  if (!ring) return;
  ring.style.opacity = c ? '1' : '0';
  if (!c) { ring.style.strokeDashoffset = String(LV_RING); $('lvLeft').textContent = '–'; $('lvLeftLbl').textContent = ''; return; }
  if (c.untilStop || !c.endsAt) {
    ring.style.strokeDashoffset = '0';
    $('lvLeft').textContent = '∞';
    $('lvLeftLbl').textContent = tr('dash.lvUntilRound', 'bis Rundenende');
    return;
  }
  const total = Math.max(1, c.endsAt - c.startedAt);
  const left = Math.max(0, c.endsAt - Date.now());
  ring.style.strokeDashoffset = String(LV_RING * (1 - left / total));
  $('lvLeft').textContent = String(Math.ceil(left / 1000));
  $('lvLeftLbl').textContent = tr('dash.lvSeconds', 'Sekunden');
}
setInterval(lvTick, 500);

function lvGo(area) { showSection(area); window.scrollTo({ top: 0, behavior: 'smooth' }); }

function paintLive(s) {
  if (!$('lvHero')) return;
  const st = s.state;
  const c = st.current;
  lvCurrent = c || null;
  $('lvHero').style.setProperty('--fx', c?.color || 'var(--accent)');
  if (c) {
    $('lvState').textContent = c.test ? tr('dash.testRun', 'Testlauf') : tr('dash.lvRunning', 'Läuft gerade');
    $('lvTitle').textContent = c.title;
    $('lvWho').textContent = c.test ? '' : tr('dash.lvBy', 'eingelöst von {user}').replace('{user}', c.user);
    $('lvFlavor').textContent = c.flavor || '';
  } else {
    $('lvState').textContent = st.paused ? tr('dash.paused', 'Pausiert') : tr('dash.lvIdle', 'Kein Effekt aktiv');
    $('lvTitle').textContent = st.paused ? tr('dash.lvPausedTitle', 'ChaosCore ist pausiert') : tr('dash.lvIdleTitle', 'Gerade läuft nichts');
    $('lvWho').textContent = st.paused ? tr('dash.lvPausedText', 'Die Warteschlange bleibt stehen. Neue Punkteaktionen werden abgelehnt, Bits bleiben als Guthaben.')
      : st.queue.length ? tr('dash.lvQueued', '{n} warten - der nächste Effekt startet gleich.').replace('{n}', st.queue.length)
        : tr('dash.lvIdleText', 'Deine Zuschauer können jederzeit einlösen.');
    $('lvFlavor').textContent = '';
  }
  // Drei verschiedene Fragen, drei Begriffe: läuft ein Effekt? ist das Spiel verbunden? sind alle Pflichtprüfungen erfüllt?
  const rd = s.ready || { ok: false, game: false, open: [] };
  $('lvFacts').replaceChildren(
    el('span', { class: 'chip ' + (rd.game ? 'ok' : 'bad') }, el('i'), rd.game ? tr('dash.factGame', 'Spiel verbunden') : tr('dash.factGameNo', 'Spiel nicht bereit')),
    el('span', { class: 'chip ' + (rd.ok ? 'ok' : 'warn'), title: rd.open.join(' · ') }, el('i'), rd.ok ? tr('dash.factStream', 'Stream bereit') : tr('dash.factStreamNo', 'Stream nicht bereit: {n}').replace('{n}', rd.open.join(', '))));
  if (typeof paintOnboarding === 'function') paintOnboarding(s);
  $('lvPauseHelp').hidden = !st.paused;
  $('lvSkip').disabled = !c;
  $('lvPause').textContent = st.paused ? tr('dash.resume', 'Fortsetzen') : tr('dash.pause', 'Pausieren');
  lvTick();

  // ---- Braucht dich: nur, was eine Handlung braucht - jeweils mit dem Knopf dafür ----
  const items = [];
  const item = (title, text, label, fn) => {
    const b = el('button', { type: 'button' }, label);
    b.onclick = fn;
    items.push(el('div', { class: 'ib' }, el('div', {}, el('b', {}, title), el('small', {}, text)), el('div', { class: 'acts' }, b)));
  };
  if (s.twitch.status === 'auth_failed') item(tr('dash.reloginTitle', 'Twitch-Login abgelaufen'), tr('dash.lvReloginText', 'Ohne Anmeldung kommen keine Einlösungen an.'), tr('dash.reloginBtn', 'Jetzt neu anmelden'), () => $('reloginBtn').click());
  const credits = st.bitsCredit || [];
  if (credits.length) item(tr('dash.lvCreditTitle', 'Bezahltes Chaos wartet'), tr('dash.lvCreditText', '{n}× Bits-Guthaben ist noch offen - einreihen oder verwerfen.').replace('{n}', credits.length), tr('dash.lvOpenBits', 'Ansehen'), () => reveal('creditList'));
  // Klärungsfälle: Ausgang im Spiel unbekannt (keine Quittung, Absturz) oder später widerlegt
  for (const r of (s.reviews || []).slice(0, 5)) {
    const decide = (decision) => () => api('redemption/review', { id: r.id, decision }).then(refresh).catch((e) => banner(e.message, true));
    if (r.review === 'contradiction') { item(tr('dash.rvContraTitle', '„{title}“ von {user}: lief doch noch').replace('{title}', r.title).replace('{user}', r.user), tr('dash.rvContraText', 'Die Bestätigung aus dem Spiel kam erst nach dem Abschluss ({status}). Es wird nichts erneut ausgeführt.').replace('{status}', stWord(r.status)), tr('dash.rvSeen', 'Verstanden'), decide('seen')); continue; }
    item(tr('dash.rvTitle', 'Lief „{title}“ von {user}?').replace('{title}', r.title).replace('{user}', r.user), r.bits ? tr('dash.rvTextBits', 'Das Spiel hat nicht bestätigt. „Lief nicht“ lässt die Bits als Guthaben stehen.') : tr('dash.rvText', 'Das Spiel hat nicht bestätigt. Bei Twitch ist die Einlösung noch offen.'), tr('dash.rvDone', 'Lief'), decide('done'));
    const no = el('button', { type: 'button' }, r.bits ? tr('dash.rvNotBits', 'Lief nicht') : tr('dash.rvNot', 'Lief nicht, Punkte zurück'));
    no.onclick = decide('refund');
    items[items.length - 1].querySelector('.acts').append(no);
  }
  const pz = s.game?.profile === 'pz';
  const lk = s.game?.link;
  if (pz && lk && !lk.connected) item(tr('dash.lvPzTitle', 'Project Zomboid meldet sich nicht'), tr('dash.lvPzText', 'Effekte warten, bis das Spiel mit der ChaosCore-Mod läuft. Mod installiert und im Spielstand aktiviert? ChaosCore läuft nur im Einzelspieler – auf einem Mehrspieler-Server (auch selbst gehostet) meldet sich die Mod nie.'), tr('dash.lvPzBtn', 'Mod prüfen'), () => reveal('gamesCard'));
  else if (pz && lk?.connected && !lk.alive) item(tr('dash.lvPzDeadTitle', 'Keine Spielfigur'), tr('dash.lvPzDeadText', 'Im Hauptmenü oder Figur tot: Effekte warten, bis du wieder spielst.'), tr('dash.pause', 'Pausieren'), () => $('pause').click());
  if (s.game?.supportsGsi && !s.gsi.connected) item(tr('dash.lvGsiTitle', 'CS2 meldet sich nicht'), tr('dash.lvGsiText', 'Ohne Spielzustand zählen keine Kills und Tode, und Effekte warten nicht auf die Runde. Starte CS2 - oder richte die Verbindung in der Einrichtung ein.'), tr('dash.openSetup', '⚙ Einrichtung'), () => $('openSetup').click());
  if (!s.actions.some((a) => a.enabled && a.linked)) item(tr('dash.lvNoRewardTitle', 'Keine Belohnung auf Twitch'), tr('dash.lvNoRewardText', 'Zuschauer sehen noch nichts zum Einlösen.'), tr('dash.lvSync', 'Abgleichen'), () => lvGo('effects'));
  if (st.game?.blockedMode) item(tr('dash.lvBlockedTitle', 'Effekte pausieren im Spielmodus'), tr('dash.lvBlockedText', '„{mode}“ ist gesperrt - Kanalpunkte gehen zurück.').replace('{mode}', modeName(st.game.blockedMode)), tr('dash.lvSettings', 'Einstellungen'), () => reveal('mlModes'));
  // Clip-Automatik: jedes fehlende Glied der Kette mit dem Knopf dafür; im laufenden Stream hervorgehoben.
  const ck = st.clips;
  if (ck) {
    const urgent = ck.live;
    const before = items.length;
    const toHl = (id) => () => reveal(id);
    const has = (id) => ck.problems.includes(id);
    if (has('scopes')) item(tr('dash.lvCkScopesTitle', 'Twitch-Rechte für Clips fehlen'), tr('dash.lvCkScopesText', 'Ohne die Rechte entstehen keine Marker und Twitch-Clips.'), tr('dash.reloginBtn', 'Jetzt neu anmelden'), toHl('hlSetup'));
    if (has('obs')) item(tr('dash.lvCkObsTitle', 'OBS nicht verbunden'), urgent ? tr('dash.lvCkObsLive', 'Im Stream: lokale Clips pausieren, bis OBS wieder da ist.') : tr('dash.lvCkObsText', 'Lokale Clips brauchen die OBS-Verbindung.'), tr('dash.lvCkObsBtn', 'OBS einrichten'), toHl('obsCard'));
    if (has('replay')) item(tr('dash.lvCkReplayTitle', 'Wiederholungspuffer läuft nicht'), tr('dash.lvCkReplayText', 'OBS speichert ohne Puffer keine Videos.'), tr('dash.lcStartBuffer', 'Puffer starten'), () => api('obs/replay/start', {}).catch((e) => banner(e.message, true)));
    if (has('ffmpeg')) item(tr('dash.lvCkFfTitle', 'ffmpeg fehlt'), tr('dash.lvCkFfText', 'Ohne ffmpeg entstehen keine Hochkant-Versionen.'), tr('dash.ffInstallShort', 'ffmpeg installieren'), toHl('lcCard'));
    for (const id of ck.problems.filter((x) => x.startsWith('upload_'))) item(tr('dash.lvCkUpTitle', '{p} nicht verbunden').replace('{p}', id === 'upload_youtube' ? 'YouTube' : 'TikTok'), tr('dash.lvCkUpText', 'Uploads warten, bis du das Konto verbindest.'), tr('dash.lvCkUpBtn', 'Verbinden'), toHl('upCard'));
    // Lokale Clips aus: nur im Stream erwähnen (dann gibt es keine Videodateien für Shorts/Uploads).
    const localOff = ck.items.find((i) => i.id === 'local' && i.ok === false);
    if (urgent && localOff && !lvLocalHidden) {
      item(tr('dash.lvCkLocalTitle', 'Lokale Clips sind aus'), tr('dash.lvCkLocalText', 'Es entstehen nur Twitch-Clips - keine Videodateien für Shorts und Uploads.'), tr('dash.lvCkLocalBtn', 'Einschalten'), toHl('lcEnabled'));
      const hide = el('button', { type: 'button', class: 'ghostBtn' }, tr('dash.lvCkHide', 'Für heute ausblenden'));
      hide.onclick = () => { lvLocalHidden = true; paintLive(s); };
      items[items.length - 1].querySelector('.acts').append(hide);
    }
    for (const n of items.slice(before)) n.classList.toggle('urgent', urgent);
  }
  $('lvInbox').dataset.empty =tr('dash.lvInboxEmpty', 'Alles erledigt - gerade wartet nichts auf dich.');
  $('lvInbox').replaceChildren(...items);
  $('lvInboxCount').textContent = String(items.length);
  $('lvInboxCount').classList.toggle('zero', !items.length);

  // ---- Zahlen dieser Session ----
  const t = s.state.stats?.totals;
  const live = s.state.stats?.active;
  const tile = (lbl, n, d, cls = '') => el('div', { class: 'tile ' + cls }, el('div', { class: 'lbl' }, lbl), el('div', { class: 'n' }, n), el('div', { class: 'd' }, d));
  const v = (x) => (live && t ? String(x) : '–');
  const ct = st.contract;
  if (pz) {
    // Zomboid: Lage der Figur und wer heute hilft oder Chaos macht
    const ps = s.game.pzStats?.session;
    const n = (x) => (x == null ? '–' : String(x));
    $('lvTiles').replaceChildren(
      tile(tr('dash.lvPzHp', 'Leben'), lk?.connected && lk.alive ? `${lk.hp}` : '–', lk?.connected ? (lk.paused ? tr('dash.paused', 'Pausiert') : tr('dash.lvPzLinked', 'Mod verbunden')) : tr('dash.lvPzOff', 'Spiel nicht verbunden')),
      tile(tr('dash.lvPzNear', 'Zombies nah'), lk?.connected && lk.alive ? n(lk.zombiesNear) : '–', tr('dash.lvPzNearD', 'im Umkreis von 20 Feldern'), (lk?.zombiesNear || 0) >= 12 ? 'chaos' : ''),
      tile(tr('dash.lvPzHours', 'Überlebt'), lk?.hours != null ? `${Math.floor(lk.hours / 24)} T ${Math.floor(lk.hours % 24)} h` : '–', tr('dash.lvPzHoursD', 'Spielzeit dieser Figur')),
      tile(tr('dash.lvPzHelp', '♥ Hilfe'), n(ps?.help), tr('dash.lvPzHelpD', '{n} Geschenke').replace('{n}', ps?.gifts ?? 0), 'help'),
      tile(tr('dash.lvPzHarm', '☠ Chaos'), n(ps?.harm), tr('dash.lvPzHarmD', '{n} Zombies geschickt').replace('{n}', ps?.zombiesSent ?? 0), 'chaos'));
  } else $('lvTiles').replaceChildren(
    tile(tr('dash.lvKills', 'Kills'), v(t?.kills), live ? tr('dash.lvKd', 'K/D {kd}').replace('{kd}', t.kd) : tr('dash.lvNoSession', 'keine Session aktiv')),
    tile(tr('dash.lvDeaths', 'Tode'), v(t?.deaths), live ? tr('dash.lvNatural', '{n} ganz ohne Chaos').replace('{n}', t.deathsNatural) : ''),
    tile(tr('dash.lvChaosDeaths', 'Chaos-Tode'), v(t?.deathsChaos), tr('dash.lvChaosDeathsD', 'durch einen Effekt'), 'chaos'),
    tile(tr('dash.lvMeter', 'Chaos-Meter'), `${Math.round(Math.min(100, st.chaos))} %`, tr('dash.lvMeterD', 'Community-Ziel')),
    tile(document.body.dataset.game === 'pz' ? tr('dash.lvDayGoal', 'Tagesziel') : tr('dash.lvContract', 'Daily Contract'), `${Math.min(ct.have, ct.target)}/${ct.target}`, ct.done ? tr('dash.lvContractDone', 'geschafft ✔') : tr('dash.lvContractD', 'verschiedene Zuschauer heute')));

  if (!lvHlAsked && document.body.dataset.section === 'live') { lvHlAsked = true; loadHighlights(false); }
}

function paintLiveHl() {
  if (!$('lvHl')) return;
  const rows = (hlData?.list || []).slice(0, 3);
  if (!rows.length) { $('lvHl').replaceChildren(el('div', { class: 'muted' }, tr('dash.hlNone', 'Noch keine Highlights - sie entstehen automatisch im Stream.'))); return; }
  $('lvHl').replaceChildren(...rows.map((r) => {
    const flames = el('span', { class: 'flame', 'aria-label': `${r.score} P.` }, ...Array.from({ length: 5 }, (_, i) => el('i', { class: i < Math.ceil(r.score / 2) ? '' : 'off' })));
    return el('div', {}, el('div', { class: 'hl-meta mono' }, r.vod || fmtTime(r.ts), ' ', flames), el('b', {}, r.title));
  }));
}

$('lvSkip').onclick = () => $('skip').click();
$('lvPause').onclick = () => $('pause').click();
$('lvAllHl').onclick = () => lvGo('highlights');
