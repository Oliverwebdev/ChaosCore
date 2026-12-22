// Dashboard - Status zeichnen (paint) und Effekt-Listen.
// Wird beim Ausliefern in dashboard.html eingesetzt (siehe src/web-pages.js): alle Teile laufen
// zusammen in EINEM Skript, in dieser Reihenfolge.
function paint(s) {
  lastStatus = s;
  $('brand').textContent = s.state.brand;
  if (!versionPainted && s.version) { versionPainted = true; $('versionInfo').textContent = `${s.state.brand} ${s.version}` + (s.build ? ` · Build ${s.build.build} (${s.build.commit.slice(0, 7)})` : ''); }
  fx.setStatus(s);
  pricesPaint(s);
  owPaint(s.state?.overlay);
  if (overlayLoaded && s.state.overlay) { const on = (s.state.overlay.demo || 0) > Date.now(); if (!!$('arDemo').dataset.on !== on) paintArrange(s.state.overlay); }
  if (!overlayLoaded && s.state.overlay) {
    overlayLoaded = true;
    const ov = s.state.overlay;
    $('ovAccent').value = s.state.accent || '#B026FF';
    $('ovSound').checked = !!s.state.sound;
    if (document.activeElement !== $('ovVolume')) $('ovVolume').value = String(s.state.volume ?? 100);
    $('ovTop').checked = !!ov.top;
    $('ovReduceFlash').checked = !!ov.reduceFlash;
    $('ovTopCount').value = ov.topCount;
    $('ovTopMode').value = ov.topMode;
    $('ovTopRotateSec').value = ov.topRotateSec;
    layoutData = { ...(ov.layout || {}) };
    hiddenPanels = [...(ov.hidden || []), ...(['banner', 'hud', 'chatbox', 'situation'].filter((id) => !(ov.optIn || []).includes(id)))];
    paintArrange(ov);
    paintStyles(ov);
    paintLayoutEditor();
    paintVisibility();
    paintOverlayAssets(ov);
    paintOneClick();
  }
  if (!goalLoaded && s.communityGoal) {
    goalLoaded = true;
    goalActionPool = [
      ...(s.actions || []).map((a) => ({ id: a.id, label: a.title })),
      ...(s.bitsActions || []).map((a) => ({ id: a.id, label: a.title + ' (Bits)' })),
    ];
    $('goalName').value = s.communityGoal.name || '';
    $('goalBasis').value = s.communityGoal.basis || 'both';
    $('goalKind').value = s.communityGoal.kind || 'chaos';
    $('goalWindow').value = s.communityGoal.windowMin || 10;
    paintGoalKind();
    goalThresholdsData = (s.communityGoal.thresholds || []).map((t) => ({ ...t }));
    paintGoalThresholds();
  }
  if (s.factions) {
    if (!facLoaded) { facLoaded = true; $('facEnabled').checked = !!s.factions.enabled; $('facCost').value = s.factions.softenCost ?? 3; }
    const f = s.state?.factions;
    $('facNow').textContent = f ? tr('dash.facNow', 'Dieser Stream: Helfer {help} · Chaos {chaos} · abgeschwächt {soft}×').replace('{help}', f.help).replace('{chaos}', f.chaos).replace('{soft}', f.softened) : '';
  }
  if (!idleLoaded && s.autoIdle) {
    idleLoaded = true;
    idleActionPool = [
      ...(s.actions || []).map((a) => ({ id: a.id, label: a.title, enabled: a.enabled })),
      ...(s.bitsActions || []).map((a) => ({ id: a.id, label: a.title + ' (Bits)', enabled: a.enabled })),
    ];
    $('idleEnabled').checked = !!s.autoIdle.enabled;
    $('idleSec').value = s.autoIdle.idleSec ?? 300;
    idleWhitelistData = [...(s.autoIdle.whitelist || [])];
    // Rückmeldung aus dem Praxistest: Standard ist "zufällig aus allen aktivierten Aktionen", damit niemand
    // erst eine lange Liste abhaken muss. Wurde schon einmal bewusst eine eigene (kleinere)
    // Auswahl gespeichert, bleibt die als "Eigene Auswahl" erhalten statt sie zu überschreiben.
    const enabledIds = idleActionPool.filter((a) => a.enabled !== false).map((a) => a.id).sort();
    const isDefaultSet = !idleWhitelistData.length || (JSON.stringify([...idleWhitelistData].sort()) === JSON.stringify(enabledIds));
    $('idleModeAuto').checked = isDefaultSet;
    $('idleModeManual').checked = !isDefaultSet;
    paintIdleWhitelist();
    syncIdleManualVisibility();
  }
  if (s.gsiRecording) {
    gsiRecOn = !!s.gsiRecording.on;
    $('gsiRecBtn').textContent = gsiRecOn ? tr('dash.gsiRecStop', 'Aufzeichnung beenden') : tr('dash.gsiRecStart', 'Aufzeichnung starten');
    $('gsiRecMsg').textContent = gsiRecOn ? tr('dash.gsiRecRunning', 'Läuft: {n} Pakete in {file}').replace('{n}', s.gsiRecording.count).replace('{file}', s.gsiRecording.file) : '';
  }
  if (s.input) {
    critReleased = s.input.criticalKeys || [];
    const pending = s.input.pending || [];
    const key = JSON.stringify(pending);
    if (key !== lastCritPending) {
      lastCritPending = key;
      $('critPrompt').style.display = pending.length ? '' : 'none';
      $('critPromptList').replaceChildren(...pending.map((p) => el('li', {}, el('strong', {}, p.group), ' – ' + p.bindings.map((b) => `${keyLabel(b.name)} (${b.key})`).join(', '))));
      $('critPrompt').dataset.groups = JSON.stringify(pending.map((p) => p.group));
    }
  }
  if (!critLoaded && s.input) {
    critLoaded = true;
    const on = new Set(s.input.criticalKeys || []);
    $('critList').replaceChildren(...(s.input.criticalChoices || []).map((k) =>
      el('label', {}, el('input', { type: 'checkbox', value: k, ...(on.has(k) ? { checked: '' } : {}) }), ' ' + k)));
  }
  if (!queueLoaded && s.queuePolicy) {
    queueLoaded = true;
    $('queueMax').value = s.queuePolicy.maxQueue ?? 3;
    $('queueWaitSec').value = s.queuePolicy.queueWaitSec ?? 0;
    const bp = s.queuePolicy.bitsPriority || {};
    $('bpEnabled').checked = bp.enabled !== false; $('bpRow').value = bp.maxInRow ?? 2; $('bpWait').value = bp.maxWaitSec ?? 180;
  }
  if (!chatLoaded && s.chat) {
    chatLoaded = true;
    $('chatEnabled').checked = !!s.chat.enabled;
    $('chatCooldownSec').value = s.chat.cooldownSec ?? 10;
    $('chatAnnounceEffect').checked = !!s.chat.announceEffect;
    $('chatAnnounceSeasonEndingSoon').checked = !!s.chat.announceSeasonEndingSoon;
    $('chatAnnounceSeasonWinner').checked = !!s.chat.announceSeasonWinner;
    window.__uccChatTexts?.(s.chat.texts || {});
  }
  // Die Befehlsliste selbst wird (anders als die Schalter oben) bei JEDER Statusaktualisierung
  // neu gemalt, nicht nur einmal - sie wird ja außerhalb dieser Karte sofort bei jeder
  // Änderung gespeichert, das Dashboard soll also auch eine Änderung aus einer anderen
  // geöffneten Dashboard-Instanz zeitnah übernehmen.
  if (s.chat && JSON.stringify(s.chat.commands) !== JSON.stringify(chatCommandsPainted)) {
    chatCommandsPainted = s.chat.commands;
    paintChatCommands(s.chat.commands);
  }
  const tw = { connected: ['ok', tr('dash.twConnected', 'Twitch verbunden')], connecting: ['warn', tr('dash.twConnecting', 'Twitch verbindet…')], reconnecting: ['warn', tr('dash.twReconnecting', 'Twitch verbindet neu…')], auth_failed: ['bad', tr('dash.twAuthFailed', 'Twitch-Login ungültig')], offline: ['bad', tr('dash.twOffline', 'Twitch offline')] }[s.twitch.status] || ['warn', s.twitch.status];
  const g = s.gsi;
  // Statusleiste: nur drei Dinge dauerhaft (Twitch, live, Spiel). Alles andere erscheint nur als roter Punkt,
  // wenn etwas nicht stimmt - mit der Erklärung im Tooltip und als Liste beim Klick.
  const chips = [chip(tw[0], tw[1] + (s.twitch.login ? ' · ' + s.twitch.login : ''))];
  chips.push(chip(s.live?.stream ? 'live' : '', s.live?.stream ? tr('dash.chipLive', 'Live') : tr('dash.chipOffline', 'Nicht live')));
  const link = s.game?.link;
  if (s.game && s.game.supportsGsi) {
    chips.push(g.connected ? chip(g.live ? 'ok' : 'warn', g.live ? tr('dash.cs2RoundLive', 'CS2: Runde läuft') : tr('dash.cs2ConnectedPhase', 'CS2 verbunden ({phase})').replace('{phase}', g.phase || tr('dash.cs2Pause', 'Pause'))) : chip('warn', tr('dash.cs2NotConnected', 'CS2 nicht verbunden (GSI)')));
  } else if (s.game?.kind === 'mod') {
    chips.push(link?.sim ? chip('warn', tr('dash.chipSim', 'Simulator')) : link?.connected ? chip(link.alive ? 'ok' : 'warn', link.alive ? tr('dash.chipGameOk', 'Spiel verbunden') : tr('dash.chipGameMenu', 'Spiel: kein Spielstand')) : chip('bad', tr('dash.chipGameOff', 'Spiel nicht verbunden')));
  }
  const probs = [];
  if (s.state.paused) probs.push(tr('dash.paused', 'Pausiert'));
  if (!s.game?.kind || s.game.kind !== 'mod') { if (s.bridge.kind !== 'ahk') probs.push(tr('dash.effectsSim', 'Effekte: Simulation')); }
  if (s.state.autoPause?.paused) probs.push(tr('dash.probAutoPause', 'Auto-Pause: Belohnungen pausiert ({r})').replace('{r}', s.state.autoPause.reason || ''));
  if (s.game?.check?.held) probs.push(tr('dash.probHeld', '{n} Effekte nach Test pausiert').replace('{n}', s.game.check.held));
  window.__uccPerf?.(s.resources, s.state?.lite);
  if ((s.resources?.overlayPerf || []).some((o) => o.verdict !== 'ok' && !o.lite)) probs.push(tr('dash.probOverlay', 'Ein Overlay in OBS läuft schwer: Sparmodus hilft'));
  if (s.resources?.level === 'warn') probs.push(tr('dash.probRes', 'ChaosCore braucht viel: {c} % CPU, {m} MB').replace('{c}', s.resources.cpuPct).replace('{m}', s.resources.rssMb));
  if (probs.length) {
    const dot = el('button', { type: 'button', class: 'chip bad probdot', title: probs.join('\n'), 'aria-label': probs.join(', '), onclick: () => banner(probs.join(' · '), true) }, el('i'), String(probs.length));
    chips.push(dot);
  }
  $('chips').replaceChildren(...chips);

  if (s.game) {
    // Spiel-Umschalter oben: nur die Spiele, die du streamst (Einstellungen → Deine Spiele), ab zwei Spielen sichtbar
    const sig = JSON.stringify(s.game.games || []);
    if (profilesPainted !== sig && Array.isArray(s.game.profiles)) {
      profilesPainted = sig;
      const mine = s.game.profiles.filter((p) => (s.game.games || [s.game.profile]).includes(p.id));
      $('gameProfile').replaceChildren(...mine.map((p) => el('option', { value: p.id }, p.name)));
      $('gameProfile').hidden = mine.length < 2;
    }
    if ($('gameProfile').value !== s.game.profile) $('gameProfile').value = s.game.profile;
    if (document.body.dataset.game && document.body.dataset.game !== s.game.profile) window.__uccRecipes?.load(); // Rezepte gelten je Spiel
    document.body.dataset.game = s.game.profile;
    if (window.__I18N_GAME__ !== undefined && window.__I18N_GAME__ !== s.game.profile) { window.__I18N_GAME__ = s.game.profile; window.reloadI18n?.(); } // Begriffe des Spiels
    if (typeof paintGames === 'function') paintGames(s.game);
    if (typeof simLoad === 'function') simLoad(s);
    if (typeof pzsPaint === 'function') pzsPaint(s);
    if (typeof pzToolsPaint === 'function') pzToolsPaint(s);
    if (typeof situationPaint === 'function') situationPaint(s);
    if (typeof paintItemStories === 'function') paintItemStories(s);
  }
  if (typeof twitchSyncPaint === 'function') twitchSyncPaint(s);
  if (typeof paintObsWhy === 'function') paintObsWhy(s);

  const notes = [];
  if (s.state.game?.blockedMode) notes.push(tr('dash.mlBlockedNote', 'Effekte pausieren: Spielmodus „{mode}“ ist gesperrt (Einstellungen → Spielmodi).').replace('{mode}', modeName(s.state.game.blockedMode)));
  paintModeLock(s);
  paintSysBox(s.state);
  $('reloginBox').hidden = s.twitch.status !== 'auth_failed';
  $('confidentialBox').hidden = s.twitch.clientType !== 'confidential';
  if (s.bridge.note) notes.push(s.bridge.note);
  if (!s.actions.some((a) => a.enabled && a.linked)) notes.push(tr('dash.noRewardLinkedNote', 'Keine Belohnung ist mit Twitch verbunden. Klicke „Belohnungen mit Twitch abgleichen“ oder oben auf „⚙ Einrichtung“.'));
  // Testversion-Wasserzeichen auch im Dashboard, nicht nur im Overlay -
  // Man soll jederzeit sehen, dass das hier eine befristete Testversion ist.
  if (s.state.license?.testVersion) notes.push(tr('dash.testVersionNote', 'Testversion — nicht für den Live-Einsatz bestimmt (läuft bis {date}).').replace('{date}', new Date(s.state.license.expiresAt).toLocaleDateString(uiLocale())));
  banner(notes.join(' '), false);

  paintMini(s);
  paintLive(s);
  if (vtData && !!s.gsi?.connected !== paintValveTest.gsi) { paintValveTest.gsi = !!s.gsi?.connected; paintValveTest(s); }
  paintBitsMenu(s.bitsMenu);
  paintCredit(s);
  $('potState').textContent = s.state.bitsPot ? tr('dash.potState', 'Im Topf: {have} von {goal} Bits').replace('{have}', s.state.bitsPot.have).replace('{goal}', s.state.bitsPot.goal) : '';
  paintMilestones(s.state.milestones || []);
  $('pause').textContent = s.state.paused ? tr('dash.resume', 'Fortsetzen') : tr('dash.pause', 'Pausieren');
  $('pause').dataset.paused = s.state.paused ? '1' : '';
  $('hotkeyInfo').textContent = s.bridge.kind === 'ahk'
    ? [[tr('dash.panic', 'Not-Aus'), s.bridge.panicHotkey], [tr('dash.pause', 'Pausieren'), s.bridge.pauseHotkey], [tr('dash.hkSkipShort', 'Beenden'), s.bridge.skipHotkey]].filter(([, k]) => k).map(([n, k]) => `${n}: ${hkHuman(k)}`).join(' · ')
    : tr('dash.hotkeyNone', 'Der Hotkey ist nur mit AutoHotkey aktiv.');
  if (typeof paintHotkeys === 'function') paintHotkeys(s.bridge);

  const c = s.state.current;
  $('now').replaceChildren(c ? el('div', {}, el('b', {}, c.title), el('span', { class: 'muted' }, (c.test ? tr('dash.testRun', 'Testlauf') : tr('dash.byUser', 'von {user}').replace('{user}', c.user)) + (c.untilStop ? tr('dash.untilRoundEnd', ' · bis Rundenende') : ''))) : el('span', { class: 'muted' }, tr('dash.nothingActive', 'Nichts aktiv.')));
  $('queue').replaceChildren(...(s.state.queue.length ? s.state.queue.map((q, i) => el('div', {}, `${i + 1}. ${q.title} `, el('span', { class: 'muted' }, q.user))) : [tr('dash.queueEmpty', 'leer')]));
  // Zomboid: Seitenleiste zeigt Hilfe gegen Chaos dieses Streams statt Chaos-Level
  const pzb = s.game?.profile === 'pz' ? s.game.pzStats?.session : null;
  const pzt = pzb ? pzb.help + pzb.harm : 0;
  $('chaos').style.width = pzb ? (pzt ? (pzb.help / pzt) * 100 : 50) + '%' : Math.min(100, s.state.chaos) + '%';
  $('chaos').parentElement.classList.toggle('duel', !!pzb);
  const ct = s.state.contract;
  $('contract').textContent = (document.body.dataset.game === 'pz' ? tr('dash.dayGoal', 'Tagesziel: {have}/{target} Zuschauer') : tr('dash.contract', 'Daily Contract: {have}/{target} Zuschauer')).replace('{have}', Math.min(ct.have, ct.target)).replace('{target}', ct.target) + (ct.done ? ' ✔' : '');

  const season = s.state.season;
  if (season) {
    const daysLeft = Math.max(0, Math.ceil((season.endsAt - Date.now()) / 86400000));
    $('seasonInfo').textContent = tr('dash.seasonLengthDays', 'Läuft {days} Tage · noch {left} Tag(e)').replace('{days}', season.lengthDays).replace('{left}', daysLeft);
    if (!seasonLengthLoaded) { seasonLengthLoaded = true; $('seasonLengthDays').value = season.lengthDays; }
    $('seasonHall').replaceChildren(...(season.chaosHall.length
      ? season.chaosHall.map((r, i) => el('tr', {}, el('td', {}, `${i + 1}. ${r.name}`), el('td', { class: 'num' }, `${r.chaos}`)))
      : [el('tr', {}, el('td', { class: 'muted' }, tr('dash.seasonEmpty', 'Noch keine Teilnahme in dieser Season.')))]));
    $('seasonWinner').textContent = season.lastWinner
      ? tr('dash.seasonLastWinner', 'Letzte Season: {name} ({chaos} Chaos-Score)').replace('{name}', season.lastWinner.name).replace('{chaos}', season.lastWinner.chaos)
      : '';
  }

  const stat = new Map(s.stats.map((x) => [x.id, x]));
  const tbody = $('actions');
  const key = JSON.stringify([s.actions, s.stats]);
  if (!tbody.dataset.busy && key !== lastKey) {
    lastKey = key;
    // Spiele mit Richtung (Zomboid): wie die Eigenschaften bei der Figurenerstellung - erst Hilfe, dann Chaos
    const withDir = s.actions.some((a) => a.direction);
    const ordered = withDir ? [...s.actions].sort((x, y) => (x.direction === 'harm') - (y.direction === 'harm') || x.cost - y.cost) : s.actions;
    // Spiele mit vielen Effekten (Zomboid): eingeschaltete als Karten, ausgeschaltete kompakt in einer Schublade
    const drawer = withDir;
    const cards = ordered.map((a) => {
      const st = stat.get(a.id) || { n: 0, done: 0, refunded: 0 };
      if (drawer && !a.enabled) return miniFx(a, tbody);
      const sw = el('label', { class: 'switch' }, el('input', { type: 'checkbox', 'aria-label': a.title + ' ' + tr('dash.active', 'aktiv') }), el('span'));
      const cb = sw.querySelector('input'); cb.checked = a.enabled;
      cb.addEventListener('change', async () => {
        tbody.dataset.busy = '1';
        try { const r = await api('action', { id: a.id, enabled: cb.checked }); if (r.warning) banner(r.warning, true); }
        catch (e) { banner(tr('dash.toggleFail', 'Konnte nicht umschalten: {msg}').replace('{msg}', e.message), true); cb.checked = !cb.checked; }
        delete tbody.dataset.busy; refresh();
      });
      const tags = [a.direction ? dirTag(a.direction) : null, a.direction && a.category === 'help' ? null : el('span', { class: 'tag ' + a.category }, tierLabel(a.category)), // Hilfe braucht keine zweite Marke
        a.core ? el('span', { class: 'tag core', title: tr('dash.coreHint', 'Kern-Effekt: Die Vorgaben schalten ihn für Kanalpunkte ein (Twitch erlaubt 50 Belohnungen).') }, tr('dash.coreTag', 'Kern')) : null].filter(Boolean);
      // Stärke-Regler direkt auf der Karte (Baukasten-Effekte)
      if (a.mod && !a.mod.shield) {
        const sel = el('select', { class: 'ss-input str-sel', 'aria-label': tr('dash.fxGStrength', 'Stärke') },
          el('option', { value: 'gentle' }, tr('dash.strGentle', 'sanft')), el('option', { value: 'normal' }, tr('dash.strNormal', 'normal')), el('option', { value: 'hard' }, tr('dash.strHard', 'heftig')));
        sel.value = a.mod.strength || 'normal';
        sel.addEventListener('focus', () => { tbody.dataset.busy = '1'; });
        sel.addEventListener('change', async () => {
          const e = { ...(a.game ? { game: { cmd: a.game.cmd, args: a.game.args } } : {}), ...(a.mod.combo ? { combo: a.mod.combo } : {}), ...(a.mod.pool ? { pool: a.mod.pool } : {}),
            ...(a.mod.when ? { when: a.mod.when } : {}), strength: sel.value, durationMs: a.mod.durationMs };
          try { await api('action/update', { id: a.id, modEffect: e }); } catch (err) { banner(err.message, true); }
          delete tbody.dataset.busy; refresh();
        });
        tags.push(sel);
      }
      if (a.legacy) tags.push(el('span', { class: 'tag' }, tr('dash.legacyTag', 'alt')));
      if (a.custom) tags.push(el('span', { class: 'tag' }, tr('dash.customTag', 'eigener')));
      if (a.enabled && !a.linked) tags.push(el('span', { class: 'tag warn' }, tr('dash.notLinkedTag', 'nicht verbunden')));
      const costInput = el('input', { type: 'number', class: 'ss-input', min: '1', max: '1000000', value: String(a.cost), 'aria-label': a.title + ' ' + tr('dash.thPoints', 'Punkte') });
      costInput.addEventListener('focus', () => { tbody.dataset.busy = '1'; });
      costInput.addEventListener('blur', () => { if (Number(costInput.value) === a.cost) delete tbody.dataset.busy; });
      costInput.addEventListener('change', async () => {
        const v = Number(costInput.value);
        if (!v || v === a.cost) { costInput.value = String(a.cost); return; }
        tbody.dataset.busy = '1'; costInput.disabled = true;
        try { const r = await api('action/update', { id: a.id, cost: v }); if (r.warning) banner(r.warning, true); }
        catch (e) { banner(tr('dash.priceFail', 'Preis nicht geändert: {msg}').replace('{msg}', e.message), true); costInput.value = String(a.cost); }
        costInput.disabled = false; delete tbody.dataset.busy; refresh();
      });
      const tools = [
        el('button', { type: 'button', onclick: () => test(a.id, true) }, tr('dash.dry', 'Trocken')),
        el('button', { type: 'button', onclick: () => { if (confirm(tr('dash.realConfirm', 'Echt senden? Wechsle in den nächsten 5 Sekunden ins Spiel.'))) test(a.id, false); } }, tr('dash.real', 'Echt')),
        el('span', { class: 'grow' }),
        el('button', { type: 'button', class: 'primary', onclick: () => fx.open('points', a) }, tr('dash.fxEdit', 'Bearbeiten')),
        el('button', { type: 'button', title: tr('dash.fxCopyHint', 'Als neuen eigenen Effekt kopieren'), onclick: () => fx.copy('points', a) }, tr('dash.fxCopy', 'Kopie')),
        a.effect?.dynamic === 'clip' ? '' : el('button', { type: 'button', title: tr('dash.fxToBitsHint', 'Diesen Effekt zu den Bits verschieben'), onclick: () => fx.move('points', a) }, tr('dash.fxToBits', '→ Bits')),
      ];
      if (a.custom) tools.push(el('button', { type: 'button', class: 'danger', 'aria-label': a.title + ' ' + tr('dash.deleteAria', 'löschen'), onclick: async () => {
        if (!confirm(tr('dash.deleteConfirm', '"{title}" wirklich löschen? Wird auch bei Twitch entfernt.').replace('{title}', a.title))) return;
        tbody.dataset.busy = '1';
        try { const r = await api('action/delete', { id: a.id }); if (r.warning) banner(r.warning, true); }
        catch (e) { banner(tr('dash.deleteFail', 'Konnte nicht löschen: {msg}').replace('{msg}', e.message), true); }
        delete tbody.dataset.busy; refresh();
      } }, '✕'));
      // Galerie-Karte: oben an/aus und Stufe, dann Name und was der Effekt tut (als Satz), unten Auslöser und Werkzeuge
      const card = el('article', { class: 'fx-card' + (a.enabled ? '' : ' off') + (a.direction ? ` dir-${a.direction}` : ''), 'data-title': a.title.toLowerCase(), 'data-on': a.enabled ? '1' : '0', 'data-custom': a.custom ? '1' : '0', 'data-dir': a.direction || '', 'data-wk': a.wk || '' },
        el('div', { class: 'fx-c-top' }, sw, ...tags, a.wk ? wkTag(a) : ''),
        el('h3', { class: 'fx-c-title' }, a.title),
        el('p', { class: 'fx-c-desc' }, a.describe || ''), ...invalidNote(a),
        el('div', { class: 'fx-c-trig' }, el('label', { class: 'fx-c-cost' }, costInput, el('span', {}, tr('dash.thPoints', 'Punkte'))), accessSelect(a, 'action/access', tbody, refresh).firstChild || el('span')),
        el('div', { class: 'fx-c-stats' }, tr('dash.fxStats', '{n}× eingelöst · {done} erledigt · {ref} erstattet').replace('{n}', st.n).replace('{done}', st.done).replace('{ref}', st.refunded)),
        el('div', { class: 'fx-c-tools' }, ...tools));
      return card;
    });
    if (withDir) {
      const head = (dir, on, all) => el('div', { class: `fx-group ${dir}` }, dir === 'help' ? tr('dash.grpHelp', '♥ Hilfe') : tr('dash.grpHarm', '☠ Chaos'),
        el('small', {}, (dir === 'help' ? tr('dash.grpHelpD', 'Der Chat hält dich am Leben') : tr('dash.grpHarmD', 'Der Chat macht dir das Leben schwer'))
          + ' · ' + tr('dash.grpCount', '{on} von {all} eingeschaltet').replace('{on}', on).replace('{all}', all)));
      const out = [];
      for (const dir of ['help', 'harm']) {
        const idx = ordered.map((a, i) => [a, i]).filter(([a]) => (dir === 'help' ? a.direction !== 'harm' : a.direction === 'harm'));
        if (!idx.length) continue;
        const on = idx.filter(([a]) => a.enabled).map(([, i]) => cards[i]);
        const off = idx.filter(([a]) => !a.enabled).map(([, i]) => cards[i]);
        out.push(head(dir, on.length, idx.length), ...on);
        if (!on.length) out.push(el('p', { class: 'fx-none muted', 'data-dir': dir }, tr('dash.grpNone', 'Keiner eingeschaltet – unten aufklappen und einschalten.')));
        if (off.length) out.push(fxDrawer(dir, off, off.length));
      }
      cards.splice(0, cards.length, ...out);
    }
    tbody.replaceChildren(...cards);
    paintKinds(s.actions);
    applyFxFilter();
  }

  const bitsTbody = $('bitsActions');
  const bitsKey = JSON.stringify(s.bitsActions || []);
  if (s.bitsActions && !bitsTbody.dataset.busy && bitsKey !== lastBitsKey) {
    lastBitsKey = bitsKey;
    const bDir = s.bitsActions.some((a) => a.direction);
    const grp = (a) => (a.hardcore ? 2 : a.direction === 'harm' ? 1 : a.direction === 'help' ? 0 : 0);
    const bOrdered = [...s.bitsActions].sort((x, y) => (bDir ? grp(x) - grp(y) : 0) || x.cost - y.cost);
    const rungs = bOrdered.map((a) => {
      const sw = el('label', { class: 'switch' }, el('input', { type: 'checkbox', 'aria-label': a.title + ' ' + tr('dash.active', 'aktiv') }), el('span'));
      const cb = sw.querySelector('input'); cb.checked = a.enabled;
      cb.addEventListener('change', async () => {
        bitsTbody.dataset.busy = '1';
        try { await api('bits/action', { id: a.id, enabled: cb.checked }); }
        catch (e) { banner(tr('dash.toggleFail', 'Konnte nicht umschalten: {msg}').replace('{msg}', e.message), true); cb.checked = !cb.checked; }
        delete bitsTbody.dataset.busy; refresh();
      });
      const costInput = el('input', { type: 'number', class: 'ss-input', min: '1', max: '1000000', value: String(a.cost), 'aria-label': a.title + ' ' + tr('dash.thBits', 'Bits') });
      costInput.addEventListener('focus', () => { bitsTbody.dataset.busy = '1'; });
      costInput.addEventListener('blur', () => { if (Number(costInput.value) === a.cost) delete bitsTbody.dataset.busy; });
      costInput.addEventListener('change', async () => {
        const v = Number(costInput.value);
        if (!v || v === a.cost) { costInput.value = String(a.cost); return; }
        bitsTbody.dataset.busy = '1'; costInput.disabled = true;
        try { await api('bits/action/update', { id: a.id, cost: v }); }
        catch (e) { banner(tr('dash.thresholdFail', 'Schwelle nicht geändert: {msg}').replace('{msg}', e.message), true); costInput.value = String(a.cost); }
        costInput.disabled = false; delete bitsTbody.dataset.busy; refresh();
      });
      const tests = el('td', {},
        el('button', { onclick: () => test(a.id, true) }, tr('dash.dry', 'Trocken')), ' ',
        el('button', { onclick: () => { if (confirm(tr('dash.realConfirm', 'Echt senden? Wechsle in den nächsten 5 Sekunden ins Spiel.'))) test(a.id, false); } }, tr('dash.real', 'Echt')));
      const del = el('td', {}, a.custom ? el('button', { class: 'danger', 'aria-label': a.title + ' ' + tr('dash.deleteAria', 'löschen'), onclick: async () => {
        if (!confirm(tr('dash.deleteConfirmBits', '"{title}" wirklich löschen?').replace('{title}', a.title))) return;
        bitsTbody.dataset.busy = '1';
        try { await api('bits/action/delete', { id: a.id }); }
        catch (e) { banner(tr('dash.deleteFail', 'Konnte nicht löschen: {msg}').replace('{msg}', e.message), true); }
        delete bitsTbody.dataset.busy; refresh();
      } }, tr('dash.deleteBtn', 'Löschen')) : '');
      const tools = el('td', {}, el('div', { class: 'row-tools' },
        el('button', { type: 'button', onclick: () => fx.open('bits', a) }, tr('dash.fxEdit', 'Bearbeiten')),
        el('button', { type: 'button', onclick: () => fx.copy('bits', a) }, tr('dash.fxCopy', 'Kopie')),
        a.hardcore || a.effect?.dynamic ? '' : el('button', { type: 'button', title: tr('dash.fxToPointsHint', 'Diesen Effekt zu den Kanalpunkten verschieben'), onclick: () => fx.move('bits', a) }, tr('dash.fxToPoints', '→ Kanalpunkte')), ...del.childNodes));
      // Sprosse der Bits-Leiter: links der Preis, in der Mitte was passiert, rechts Schalter und Werkzeuge
      return el('div', { class: 'rung' + (a.enabled ? '' : ' off') + (a.direction ? ` dir-${a.direction}` : ''), 'data-grp': String(grp(a)) },
        el('label', { class: 'rung-cost' }, el('span', { class: 'gem', 'aria-hidden': 'true' }, '◆'), costInput, el('small', {}, tr('dash.thBits', 'Bits'))),
        el('div', { class: 'rung-main' }, el('b', {}, a.title, a.direction ? ' ' : '', a.direction ? dirTag(a.direction) : ''), el('small', {}, a.describe || ''), el('small', { class: 'rung-say' }, tr('dash.bitsSay', 'Zuschauer schreiben:'), ' ', el('code', {}, a.input || `Cheer${a.cost}`), a.held ? ` · ${tr('dash.bitsHeld', 'gerade pausiert')}` : ''), ...invalidNote(a)),
        el('div', { class: 'rung-tools' }, sw, accessSelect(a, 'bits/action/access', bitsTbody, refresh).firstChild || el('span'), ...tests.childNodes, ...tools.firstChild.childNodes));
    });
    if (bDir) {
      // Gruppen wie bei den Effekten: Hilfe, Chaos, Hardcore
      const heads = [['help', tr('dash.grpHelp', '♥ Hilfe'), tr('dash.grpHelpD', 'Der Chat hält dich am Leben')], ['harm', tr('dash.grpHarm', '☠ Chaos'), tr('dash.grpHarmD', 'Der Chat macht dir das Leben schwer')],
        ['harm', tr('dash.grpHardcore', '☠☠ Hardcore'), tr('dash.grpHardcoreD', 'nur mit deinem Ja unter Effekte → Hardcore')]];
      const out = [];
      for (let gI = 0; gI <= 2; gI++) {
        const idx = bOrdered.map((a, i) => [a, i]).filter(([a]) => grp(a) === gI);
        if (!idx.length) continue;
        const on = idx.filter(([a]) => a.enabled).map(([, i]) => rungs[i]);
        const off = idx.filter(([a]) => !a.enabled).map(([, i]) => rungs[i]);
        out.push(el('div', { class: `fx-group ${heads[gI][0]}`, 'data-grp': String(gI) }, heads[gI][1], el('small', {}, heads[gI][2] + ' · ' + tr('dash.grpCount', '{on} von {all} eingeschaltet').replace('{on}', on.length).replace('{all}', idx.length))), ...on);
        if (off.length) { const d = fxDrawer(`bits-${gI}`, off, off.length, heads[gI][0]); d.dataset.grp = String(gI); out.push(d); }
      }
      // Richtung wählen statt durch alle Stufen zu scrollen
      const bar = el('div', { class: 'opts bits-dir', role: 'group' }, ...[['all', tr('dash.fxFAll', 'Alle')], ['0', tr('dash.grpHelp', '♥ Hilfe')], ['1', tr('dash.grpHarm', '☠ Chaos')], ['2', tr('dash.grpHardcore', '☠☠ Hardcore')]]
        .filter(([k]) => k === 'all' || bOrdered.some((a) => String(grp(a)) === k))
        .map(([k, label]) => el('button', { type: 'button', class: 'opt' + (bitsDir === k ? ' on' : ''), 'data-g': k, onclick: () => { bitsDir = k; applyBitsDir(); } }, label)));
      rungs.splice(0, rungs.length, bar, ...out);
    }
    bitsTbody.classList.toggle('many', bDir);
    bitsTbody.replaceChildren(...rungs);
    applyBitsDir();
  }

  recentRows = s.recent;
  renderRecent();
  $('wait').textContent = s.avgWaitMs ? tr('dash.avgWait', 'Ø Wartezeit in der Queue (14 Tage): {s} s').replace('{s}', (s.avgWaitMs / 1000).toFixed(1)) : '';
  const log = $('log'); const atEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
  log.textContent = s.log.join('\n'); if (atEnd) log.scrollTop = log.scrollHeight;
}

async function test(id, dry) { try { await api('test', { id, dry }); } catch (e) { banner(tr('dash.testFail', 'Test nicht möglich: {msg}').replace('{msg}', e.message), true); } }
$('panic').onclick = () => api('panic', {}).catch((e) => banner(e.message, true));

// Bits-Leiter nach Richtung filtern (nur Anzeige)
let bitsDir = 'all';
function applyBitsDir() {
  const box = $('bitsActions');
  for (const b of box.querySelectorAll('.bits-dir .opt')) b.classList.toggle('on', b.dataset.g === bitsDir);
  for (const c of box.children) if (c.dataset.grp !== undefined) c.hidden = bitsDir !== 'all' && c.dataset.grp !== bitsDir;
}

// ---- Schublade für ausgeschaltete Effekte (Spiele mit vielen Effekten) ----
// Merkt sich, welche Schubladen offen sind (nur in der Anzeige), damit ein Neuzeichnen sie nicht schließt.
const drawerOpen = new Set();
function fxDrawer(key, items, n, dirCls) {
  const dir = dirCls || key;
  const label = key.startsWith('bits-') ? tr('dash.drawerBits', '{n} weitere Stufen – ausgeschaltet') : dir === 'help' ? tr('dash.drawerHelp', '{n} weitere Hilfe-Effekte – ausgeschaltet') : tr('dash.drawerHarm', '{n} weitere Chaos-Effekte – ausgeschaltet');
  const d = el('details', { class: `fx-drawer ${dir}`, 'data-key': key },
    el('summary', {}, el('span', { class: 'fx-drawer-n' }, label.replace('{n}', n)), el('small', {}, tr('dash.drawerHint', 'aufklappen zum Einschalten'))),
    el('div', { class: 'fx-drawer-list' }, ...items));
  if (drawerOpen.has(key)) d.open = true;
  d.addEventListener('toggle', () => { if (d.dataset.forced) return; if (d.open) drawerOpen.add(key); else drawerOpen.delete(key); });
  return d;
}

// Kompakte Zeile für einen ausgeschalteten Effekt: Schalter, Name, Preis, Satz, Bearbeiten
function miniFx(a, tbody) {
  const sw = el('label', { class: 'switch' }, el('input', { type: 'checkbox', 'aria-label': a.title + ' ' + tr('dash.active', 'aktiv') }), el('span'));
  const cb = sw.querySelector('input'); cb.checked = false;
  cb.addEventListener('change', async () => {
    tbody.dataset.busy = '1';
    try { const r = await api('action', { id: a.id, enabled: cb.checked }); if (r.warning) banner(r.warning, true); }
    catch (e) { banner(tr('dash.toggleFail', 'Konnte nicht umschalten: {msg}').replace('{msg}', e.message), true); cb.checked = !cb.checked; }
    delete tbody.dataset.busy; refresh();
  });
  return el('div', { class: 'fx-mini' + (a.direction ? ` dir-${a.direction}` : ''), 'data-title': a.title.toLowerCase(), 'data-on': '0', 'data-custom': a.custom ? '1' : '0', 'data-dir': a.direction || '', 'data-wk': a.wk || '', title: a.describe || '' },
    sw,
    el('div', { class: 'fx-mini-main' }, el('b', {}, a.title, a.core ? el('span', { class: 'tag core' }, tr('dash.coreTag', 'Kern')) : ''), el('small', {}, a.describe || '')),
    el('span', { class: 'fx-mini-cost mono' }, `${a.cost} ${tr('dash.ptsShort', 'P.')}`),
    el('div', { class: 'fx-mini-btns' }, el('button', { type: 'button', onclick: () => fx.open('points', a) }, tr('dash.fxEdit', 'Bearbeiten')),
      a.effect?.dynamic === 'clip' ? '' : el('button', { type: 'button', title: tr('dash.fxToBitsHint', 'Diesen Effekt zu den Bits verschieben'), onclick: () => fx.move('points', a) }, tr('dash.fxToBits', '→ Bits'))));
}

// ---- Effekt-Galerie: Suche und Filter (rein in der Anzeige, nichts wird gespeichert) ----
let fxFilter = 'all';
// Richtung eines Effekts (Spiel-Pakete): hilft dem Streamer oder macht Chaos
const dirTag = (d) => el('span', { class: `tag dir ${d}` }, d === 'help' ? tr('dash.dirHelp', '♥ Hilfe') : tr('dash.dirHarm', '☠ Chaos'));
// ---- Wirkungsarten (Spiele mit Mod): automatisch aus den Bausteinen, von Hand im Editor änderbar ----
// Leiste "Art: Heilung 3/12 …" filtert zusätzlich zum Filter oben (beides muss passen).
const WK = ['heal', 'trial', 'gifts', 'zombies', 'body', 'world', 'show'];
const WK_ICON = { heal: '✚', trial: '🔥', gifts: '🎁', zombies: '🧟', body: '♟', world: '☁', show: '★' };
const wkLabel = (k) => tr('dash.wk_' + k, { heal: 'Heilung', trial: 'Mutproben', gifts: 'Geschenke', zombies: 'Zombies', body: 'Körper', world: 'Welt', show: 'Show' }[k] || k);
const wkTag = (a) => el('span', { class: `tag wk wk-${a.wk}`, title: a.groupSet ? tr('dash.wkManual', 'von Hand eingeordnet') : tr('dash.wkAuto', 'automatisch eingeordnet') }, `${WK_ICON[a.wk] || ''} ${wkLabel(a.wk)}`);
let fxKind = 'all';
function paintKinds(actions) {
  const box = $('fxKinds');
  const list = (actions || []).filter((a) => a.wk);
  box.hidden = !list.length;
  if (!list.length) { fxKind = 'all'; return; }
  const count = Object.fromEntries(WK.map((k) => [k, { on: 0, all: 0 }]));
  for (const a of list) { const c = count[a.wk]; if (!c) continue; c.all++; if (a.enabled) c.on++; }
  if (fxKind !== 'all' && !count[fxKind]?.all) fxKind = 'all';
  const chip = (k, label, title) => el('button', { type: 'button', class: 'opt' + (k !== 'all' ? ` wk-${k}` : '') + (fxKind === k ? ' on' : ''), 'data-k': k, 'aria-pressed': String(fxKind === k), title: title || '',
    onclick: () => { fxKind = k; for (const x of box.querySelectorAll('[data-k]')) { x.classList.toggle('on', x.dataset.k === k); x.setAttribute('aria-pressed', String(x.dataset.k === k)); } applyFxFilter(); } }, label);
  box.replaceChildren(el('span', { class: 'muted' }, tr('dash.wkHead', 'Art:')), chip('all', tr('dash.fxFAll', 'Alle')),
    ...WK.filter((k) => count[k].all).map((k) => chip(k, `${WK_ICON[k]} ${wkLabel(k)} ${count[k].on}/${count[k].all}`,
      tr('dash.wkCount', '{on} von {all} eingeschaltet').replace('{on}', count[k].on).replace('{all}', count[k].all))));
}
// Vom Platzplan aus: Effektliste mit dieser Wirkungsart und den ausgeschalteten Effekten zeigen
function showKindInList(k) {
  fxKind = k;
  const offBtn = $('fxFilter').querySelector('[data-f="off"]');
  if (offBtn) offBtn.click(); else applyFxFilter();
  paintKinds(lastStatus?.actions);
  window.__uccReveal?.('fxKinds');
}
function applyFxFilter() {
  const q = $('fxSearch').value.trim().toLowerCase();
  let shown = 0;
  const match = (c) => (!q || c.dataset.title.includes(q)) && (fxKind === 'all' || c.dataset.wk === fxKind) && (fxFilter === 'all' || (fxFilter === 'on' && c.dataset.on === '1') || (fxFilter === 'off' && c.dataset.on === '0') || (fxFilter === 'custom' && c.dataset.custom === '1') || (fxFilter === 'help' && c.dataset.dir === 'help') || (fxFilter === 'harm' && c.dataset.dir === 'harm'));
  const dirHidden = (cl) => (fxFilter === 'help' && cl.contains('harm')) || (fxFilter === 'harm' && cl.contains('help'));
  for (const c of $('actions').children) {
    if (c.classList.contains('fx-group')) { c.hidden = !!q || fxFilter === 'custom' || dirHidden(c.classList); continue; }
    if (c.classList.contains('fx-none')) { c.hidden = !!q || fxFilter !== 'all' && fxFilter !== c.dataset.dir; continue; }
    if (c.classList.contains('fx-drawer')) {
      // Schublade: aufklappen, wenn gesucht oder nach "Aus"/"Eigene" gefiltert wird; leer = ausblenden
      let n = 0;
      for (const m of c.querySelectorAll('.fx-mini')) { const ok = match(m); m.hidden = !ok; if (ok) n++; }
      c.hidden = !n;
      const force = !!q || fxFilter === 'off' || fxFilter === 'custom' || fxKind !== 'all';
      c.dataset.forced = '1';
      c.open = force ? true : drawerOpen.has(c.dataset.key);
      setTimeout(() => { delete c.dataset.forced; }, 0);
      shown += n;
      continue;
    }
    const ok = match(c);
    c.hidden = !ok; if (ok) shown++;
  }
  $('actions').dataset.empty = shown ? '' : tr('dash.fxNoMatch', 'Kein Effekt passt zur Suche.');
}
$('fxSearch').oninput = applyFxFilter;
for (const b of $('fxFilter').querySelectorAll('[data-f]')) b.onclick = () => {
  fxFilter = b.dataset.f;
  for (const x of $('fxFilter').querySelectorAll('[data-f]')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
  applyFxFilter();
};

// Verlauf: ein Klick auf eine Einlösung zeigt ihre Zeitleiste (Twitch -> Warteschlange -> Spiel -> Ende/Erstattung).
// Die Tabelle wird bei jedem Status neu gebaut - darum merkt sich tlOpen, welche Zeile offen ist.
let recentRows = [];
let tlOpen = null;
let tlData = null;
function tlLabel(step) { return tr('dash.tl.' + step, step); }
function tlRow() {
  const evs = tlData?.events || [];
  const t0 = evs[0]?.ts || tlData?.ts || 0;
  const src = tlData ? tr('dash.tl.src_' + tlData.source, tlData.source) : '';
  const body = evs.length
    ? el('ol', { class: 'tl' }, ...evs.map((e) => el('li', { class: 'st-' + e.step.replace(/_ok$/, '') },
      el('b', {}, tlLabel(e.step)), ' ', el('span', { class: 'muted' }, `+${((e.ts - t0) / 1000).toFixed(1)} s`), e.detail ? ` · ${e.detail}` : '')))
    : el('p', { class: 'muted' }, tr('dash.tl.none', 'Keine Schritte gespeichert.'));
  return el('tr', { class: 'tl-row' }, el('td', { colspan: '5' }, el('small', { class: 'muted' }, `${tr('dash.tl.title', 'Zeitleiste')} #${tlOpen} · ${src}`), body));
}
// Ein Status, zwei Fragen: Was geschah im Spiel, und weiß Twitch davon?
const stWord = (st) => tr('dash.st.' + st, st);
function recentStatus(r) {
  const more = [];
  if (r.review === 'unclear' || r.game === 'unknown') more.push(tr('dash.stGameUnknown', 'Spiel: unklar'));
  else if (r.game === 'partial') more.push(tr('dash.stGamePartial', 'Spiel: teilweise'));
  else if (r.game === 'ok') more.push(tr('dash.stGameOk', 'Spiel: angekommen'));
  if (r.twitch === 'retry') more.push(tr('dash.stTwRetry', 'Twitch: wird nachgemeldet'));
  else if (r.twitch === 'failed') more.push(tr('dash.stTwFailed', 'Twitch: nicht bestätigt'));
  else if (r.twitch === 'ok') more.push(r.twitchWant === 'CANCELED' ? tr('dash.stTwRefund', 'Twitch: Punkte zurück') : tr('dash.stTwOk', 'Twitch: erledigt'));
  return el('td', { class: 'st-' + r.status, title: r.status }, stWord(r.status), more.length ? el('small', { class: 'muted', style: 'display:block' }, more.join(' · ')) : '');
}
function renderRecent() {
  const rows = [];
  for (const r of recentRows) {
    rows.push(el('tr', { class: 'tl-click' + (tlOpen === r.id ? ' open' : ''), title: tr('dash.tl.hint', 'Zeile anklicken: alle Schritte dieser Einlösung'), onclick: () => toggleTimeline(r.id) },
      el('td', {}, fmtTime(r.ts)), el('td', {}, r.user_name || ''), el('td', {}, r.action_id), recentStatus(r), el('td', { class: 'muted' }, [r.note !== r.reason ? r.note : '', r.reason].filter(Boolean).join(' · '))));
    if (tlOpen === r.id && tlData) rows.push(tlRow());
  }
  $('recent').replaceChildren(...rows);
}
async function toggleTimeline(id) {
  if (!id) return;
  if (tlOpen === id) { tlOpen = null; tlData = null; renderRecent(); return; }
  tlOpen = id; tlData = null;
  try { tlData = await api('redemption/timeline', { id }); } catch (e) { tlData = { events: [], source: '', error: e.message }; }
  renderRecent();
}
