// Dashboard - Spiele: Umschalten mit einem Klick (Bestätigung), "Deine Spiele", Project-Zomboid-Einrichtung.
let gmLast = null;
const PZ_BAL = { gentle: ['dash.pzGentle', 'Sanft'], balanced: ['dash.pzBalanced', 'Ausgewogen'], hard: ['dash.pzHard', 'Hart'] };

async function switchGameUi(id) {
  const g = gmLast;
  const name = g?.profiles.find((p) => p.id === id)?.name || id;
  if (g && id === g.profile) return;
  if (!confirm(tr('dash.gmConfirm', 'Auf {game} wechseln? Wartende Effekte werden erstattet, die Kanalpunkte-Belohnungen des bisherigen Spiels auf Twitch ausgeschaltet und die von {game} eingeschaltet.').replaceAll('{game}', name))) { $('gameProfile').value = g?.profile || ''; return; }
  $('gameProfile').disabled = true;
  try {
    const r = await api('game/profile', { id });
    let text = tr('dash.gmSwitched', 'Jetzt aktiv: {game}.').replace('{game}', name);
    if (r.twitch?.done) text += ' ' + tr('dash.gmTwitchDone', 'Twitch: {off} Belohnungen aus, {on} an.').replace('{off}', r.twitch.disabled).replace('{on}', r.twitch.synced.filter((x) => x.state !== 'übersprungen' && x.state !== 'fehler').length);
    if (r.twitch?.errors?.length) banner(tr('dash.gmTwitchErr', 'Twitch-Belohnungen nicht vollständig umgestellt: {msg}').replace('{msg}', r.twitch.errors.join(' · ')), true);
    if (r.twitch?.limit) banner(tr('dash.gmLimit', 'Achtung: {n} von {max} möglichen Belohnungen auf deinem Kanal (Twitch-Grenze, auch ausgeschaltete zählen).').replace('{n}', r.twitch.limit.total).replace('{max}', r.twitch.limit.max), true);
    showToast(text);
  } catch (e) { banner(tr('dash.profileSwitchFail', 'Profil nicht gewechselt: {msg}').replace('{msg}', e.message), true); }
  $('gameProfile').disabled = false;
  refresh();
}

function paintGames(g) {
  gmLast = g;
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
$('pzBalance').onchange = async () => { try { await api('pz', { balance: $('pzBalance').value }); $('pzMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); } catch (e) { $('pzMsg').textContent = e.message; } };
$('pzDir').onchange = async () => { try { await api('pz', { pzDir: $('pzDir').value.trim() }); $('pzMsg').textContent = tr('dash.queueSaved', 'Gespeichert.'); loadPz(); } catch (e) { $('pzMsg').textContent = e.message; } };
