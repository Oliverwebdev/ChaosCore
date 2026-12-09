// Dashboard - Spiele: Umschalten mit einem Klick (Bestätigung), "Deine Spiele", Project-Zomboid-Einrichtung.
let gmLast = null;
const PZ_BAL = { gentle: ['dash.pzGentle', 'Sanft'], balanced: ['dash.pzBalanced', 'Ausgewogen'], hard: ['dash.pzHard', 'Hart'] };

async function switchGameUi(id) {
  const g = gmLast;
  const name = g?.profiles.find((p) => p.id === id)?.name || id;
  if (g && id === g.profile) return;
  const twitchSync = $('gmTwitch').checked;
  if (!twitchSync) {
    if (!confirm(tr('dash.gmConfirmLocal', 'Nur in ChaosCore auf {game} wechseln? Deine Twitch-Belohnungen bleiben unverändert (Testmodus).').replaceAll('{game}', name))) { $('gameProfile').value = g?.profile || ''; return; }
  } else if (!confirm(tr('dash.gmConfirm', 'Auf {game} wechseln? Wartende Effekte werden erstattet, die Kanalpunkte-Belohnungen des bisherigen Spiels auf Twitch ausgeschaltet und die von {game} eingeschaltet.').replaceAll('{game}', name))) { $('gameProfile').value = g?.profile || ''; return; }
  $('gameProfile').disabled = true;
  try {
    const r = await api('game/profile', { id, twitch: twitchSync });
    let text = tr('dash.gmSwitched', 'Jetzt aktiv: {game}.').replace('{game}', name);
    if (r.twitch?.done) text += ' ' + tr('dash.gmTwitchDone', 'Twitch: {off} Belohnungen aus, {on} an.').replace('{off}', r.twitch.disabled).replace('{on}', r.twitch.synced.filter((x) => x.state !== 'übersprungen' && x.state !== 'fehler').length);
    if (!twitchSync) text += ' ' + tr('dash.gmLocalOnly', 'Twitch-Belohnungen unverändert.');
    else if (r.twitch?.errors?.length) banner(tr('dash.gmTwitchErr', 'Twitch-Belohnungen nicht vollständig umgestellt: {msg}').replace('{msg}', r.twitch.errors.join(' · ')), true);
    if (r.twitch?.limit) banner(tr('dash.gmLimit', 'Achtung: {n} von {max} möglichen Belohnungen auf deinem Kanal (Twitch-Grenze, auch ausgeschaltete zählen).').replace('{n}', r.twitch.limit.total).replace('{max}', r.twitch.limit.max), true);
    showToast(text);
  } catch (e) { banner(tr('dash.profileSwitchFail', 'Profil nicht gewechselt: {msg}').replace('{msg}', e.message), true); }
  $('gameProfile').disabled = false;
  refresh();
}

function paintGames(g) {
  gmLast = g;
  if (!document.activeElement?.closest?.('#dirCard')) paintDirection(g);
  const list = $('gmList');
  const sig = JSON.stringify([g.games, g.profile]);
  if (list.dataset.sig !== sig) {
    list.dataset.sig = sig;
    list.replaceChildren(...g.profiles.map((p) => {
      const cb = el('input', { type: 'checkbox', value: p.id });
      cb.checked = g.games.includes(p.id);
      cb.onchange = async () => {
        const games = [...list.querySelectorAll('input:checked')].map((x) => x.value);
        try {
          const r = await api('games', { games });
          $('gmMsg').textContent = r.switched ? tr('dash.gmAutoSwitched', 'Gespeichert – aktiv ist jetzt {game}.').replace('{game}', g.profiles.find((x) => x.id === r.profile)?.name || r.profile) : tr('dash.queueSaved', 'Gespeichert.');
        } catch (e) { cb.checked = !cb.checked; $('gmMsg').textContent = e.message; }
        refresh();
      };
      const active = p.id === g.profile ? el('span', { class: 'tag' }, tr('dash.gmActive', 'aktiv')) : null;
      return el('label', { class: 'gm-item' }, cb, el('span', {}, p.name), active);
    }));
  }
  $('pzCard').hidden = !g.games.includes('pz');
  if (!$('pzCard').hidden) loadPz();
}

let pzBusy = false;
async function loadPz() {
  if (pzBusy) return;
  pzBusy = true;
  try {
    const d = await api('pz');
    if (document.activeElement !== $('pzBalance')) $('pzBalance').value = d.settings.balance;
    $('pzMercy').checked = d.settings.mercy !== false;
    if (document.activeElement !== $('pzDir')) $('pzDir').value = d.settings.pzDir || '';
    const m = d.mod;
    $('pzModState').textContent = !m.zomboidFound ? tr('dash.pzNoGame', 'Zomboid-Ordner nicht gefunden – Spiel einmal starten oder Ordner unten eintragen.')
      : !m.installed ? tr('dash.pzNotInstalled', 'noch nicht installiert')
        : m.outdated ? tr('dash.pzOutdated', 'Version {have} – neu installieren für {ship}').replace('{have}', m.version).replace('{ship}', m.bundled)
          : tr('dash.pzInstalled', 'installiert ({v}) ✔').replace('{v}', m.version);
    $('pzInstall').textContent = m.installed && !m.outdated ? tr('dash.pzReinstall', 'Neu installieren') : tr('dash.pzInstall', 'Mod installieren');
    const l = d.link;
    $('pzLink').textContent = !d.active ? tr('dash.pzInactive', 'Project Zomboid ist gerade nicht das aktive Spiel.')
      : !l?.connected ? tr('dash.pzWaiting', 'Warte auf die Mod … (Spielstand mit aktivierter Mod laden)')
        : l.paused ? tr('dash.pzPaused', 'Verbunden – Spiel pausiert')
          : tr('dash.pzConnected', 'Verbunden ✔ · Leben {hp} %').replace('{hp}', l.hp ?? '?');
    if (l?.connected && l.gameVersion) {
      const c = l.compat?.level;
      $('pzLink').textContent += ' · ' + (c === 'untested' ? tr('dash.pzVerNew', 'Spiel {v} (noch nicht geprüft)') : c === 'unsupported' ? tr('dash.pzVerBad', 'Spiel {v} (nicht unterstützt)') : tr('dash.pzVer', 'Spiel {v}')).replace('{v}', l.gameVersion);
    }
    $('pzTest').disabled = !d.active;
  } catch { /* nächster Versuch */ }
  pzBusy = false;
}
$('pzInstall').onclick = async () => {
  $('pzInstall').disabled = true;
  try { await api('pz/install', {}); $('pzMsg').textContent = tr('dash.pzInstalledNow', 'Mod installiert. Jetzt im Spiel unter „Mods“ aktivieren.'); } catch (e) { $('pzMsg').textContent = e.message; }
  $('pzInstall').disabled = false;
  loadPz();
};
$('pzTest').onclick = async () => {
  $('pzTest').disabled = true;
  try { await api('pz/test', {}); $('pzMsg').textContent = tr('dash.pzTestOk', 'Im Spiel sollte jetzt „ChaosCore ist verbunden“ erscheinen.'); } catch (e) { $('pzMsg').textContent = e.message; }
  $('pzTest').disabled = false;
};
$('pzMercy').onchange = async () => {
  if (!$('pzMercy').checked && !confirm(tr('dash.pzMercyOffQ', 'Schonung ausschalten? Chaos-Effekte kommen dann auch bei wenig Leben und vielen Zombies – die Figur kann dadurch sterben.'))) { $('pzMercy').checked = true; return; }
  try { await api('pz', { mercy: $('pzMercy').checked }); $('pzMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); } catch (e) { $('pzMsg').textContent = e.message; }
};
$('pzBalance').onchange = async () => { try { await api('pz', { balance: $('pzBalance').value }); $('pzMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); } catch (e) { $('pzMsg').textContent = e.message; } };
$('pzDir').onchange = async () => { try { await api('pz', { pzDir: $('pzDir').value.trim() }); $('pzMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); loadPz(); } catch (e) { $('pzMsg').textContent = e.message; } };

// KI: Idee -> Effekt aus Bausteinen (Vorschau, dann Übernehmen)
let pzProposal = null;
$('pzIdeaGo').onclick = async () => {
  const out = $('pzIdeaOut');
  $('pzIdeaGo').disabled = true; out.hidden = false; out.replaceChildren(tr('dash.aiWorking', 'KI denkt nach …'));
  try {
    const r = await api('pz/idea', { idea: $('pzIdea').value });
    pzProposal = r.proposal;
    const p = r.proposal;
    const args = Object.entries(p.effect.game.args || {}).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x[0] : x)).join(', ') : v}`).join(' · ');
    const take = el('button', { type: 'button', class: 'primary' }, tr('dash.oneClickApply', 'Übernehmen'));
    const drop = el('button', { type: 'button', class: 'ghostBtn' }, tr('dash.creditDrop', 'Verwerfen'));
    take.onclick = async () => {
      take.disabled = true;
      try { const a = await api('pz/idea/apply', { proposal: pzProposal }); out.replaceChildren(tr('dash.pzIdeaSaved', 'Gespeichert – der Effekt steht jetzt bei den Zomboid-Belohnungen.') + (a.warning ? ` (${a.warning})` : '')); $('pzIdea').value = ''; }
      catch (e) { take.disabled = false; out.append(el('div', { class: 'muted' }, e.message)); }
    };
    drop.onclick = () => { pzProposal = null; out.hidden = true; };
    out.replaceChildren(
      el('b', {}, `${p.title} · ${tr('dash.hlPoints', '{n} Punkte').replace('{n}', p.cost)}`),
      el('div', {}, p.prompt),
      el('div', { class: 'muted', style: 'font-size:12px;margin-top:4px' }, `${r.blockLabel}${args ? ` – ${args}` : ''}`),
      p.note ? el('div', { class: 'muted', style: 'font-size:12px' }, p.note) : '',
      el('div', { style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' }, take, drop));
  } catch (e) { out.replaceChildren(e.message); }
  $('pzIdeaGo').disabled = false;
};

// Hilfe und Chaos: Vorgabe wählen (Kanalpunkte/Bits passend an/aus, Twitch-Abgleich)
function paintDirection(g) {
  const mode = g?.directionMode || 'all';
  for (const r of document.querySelectorAll('input[name="dirMode"]')) r.checked = r.value === mode;
}
for (const r of document.querySelectorAll('input[name="dirMode"]')) {
  r.addEventListener('change', async () => {
    if (r.value === 'custom') { $('dirMsg').textContent = tr('dash.dirCustomHint', 'Schalte die Effekte unten einzeln an oder aus.'); return; }
    if (!confirm(tr('dash.dirConfirm', 'Vorgabe übernehmen? Kanalpunkte- und Bits-Effekte werden passend an- und ausgeschaltet, bei Twitch entsprechend die Belohnungen.'))) { paintDirection(gmLast); return; }
    for (const x of document.querySelectorAll('input[name="dirMode"]')) x.disabled = true; // kein zweiter Klick während des Abgleichs
    $('dirMsg').textContent = tr('dash.dirWorking', 'Stelle um und gleiche mit Twitch ab …');
    try {
      const x = await api('pz/direction', { mode: r.value });
      $('dirMsg').textContent = tr('dash.dirDone', 'Übernommen – {n} Effekte umgeschaltet.').replace('{n}', x.changed);
    } catch (e) { $('dirMsg').textContent = e.message; paintDirection(gmLast); }
    for (const x of document.querySelectorAll('input[name="dirMode"]')) x.disabled = false;
    refresh();
  });
}
