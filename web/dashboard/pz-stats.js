// Dashboard - Statistik für Project Zomboid: Hilfe gegen Chaos, Geschenke, Zombies, Überleben,
// Helfer und Chaosstifter. Umschaltbar zwischen diesem Stream und der Season. Wird aus paint() aufgerufen.
let pzsScope = 'session';

function pzsPaint(s) {
  if (!$('pzsTiles')) return;
  const all = s.game?.pzStats;
  if (!all) return;
  const b = all[pzsScope];
  $('pzlReset').onclick = async () => {
  const q = { figure: tr('dash.pzlResetFigureQ', 'Werte dieser Figur zurücksetzen (Strecke, Wunden, Kills, Nachruf)? Stream und Season bleiben.'), session: tr('dash.pzsResetQ', 'Werte dieses Streams zurücksetzen? Die Season bleibt.'), season: tr('dash.pzsResetSeasonQ', 'Ganze Season zurücksetzen? Alle Ranglisten beginnen bei null.') }[pzlScope];
  if (!confirm(q)) return;
  try { await api('pz/stats/reset', { scope: pzlScope }); showToast(tr('dash.pzsResetDone', 'Zurückgesetzt.')); } catch (e) { banner(e.message, true); }
  refresh();
};
$('pzlResetAll').onclick = async () => {
  if (!confirm(tr('dash.pzlResetAllQ', 'Die ganze Zomboid-Statistik zurücksetzen – Figur, dieser Stream und Season? Das lässt sich nicht rückgängig machen.'))) return;
  try { await api('pz/stats/reset', { scope: 'all' }); showToast(tr('dash.pzsResetDone', 'Zurückgesetzt.')); } catch (e) { banner(e.message, true); }
  refresh();
};
for (const x of document.querySelectorAll('#pzsScope [data-scope]')) x.classList.toggle('on', x.dataset.scope === pzsScope);
  const since = new Date(b.since).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE', { dateStyle: 'short', timeStyle: 'short' });
  $('pzsInfo').textContent = tr('dash.pzsSince', 'Seit {t}').replace('{t}', since);
  const tile = (lbl, n, d, cls = '') => el('div', { class: 'tile ' + cls }, el('div', { class: 'lbl' }, lbl), el('div', { class: 'n' }, String(n)), el('div', { class: 'd' }, d));
  const h = (x) => `${Math.floor(x / 24)} T ${Math.floor(x % 24)} h`;
  $('pzsTiles').replaceChildren(
    tile(tr('dash.pzsGifts', 'Geschenke'), b.gifts, tr('dash.pzsGiftsD', 'Gegenstände mit Zuschauernamen'), 'help'),
    tile(tr('dash.pzsSent', 'Zombies geschickt'), b.zombiesSent, tr('dash.pzsSentD', '{n} davon erledigt').replace('{n}', b.zombiesDown), 'chaos'),
    tile(tr('dash.pzsKills', 'Kills'), b.kills, tr('dash.pzsKillsD', 'alle Zombies, die du erledigt hast')),
    tile(tr('dash.pzsLc', 'Letzte Chance'), `${b.lcSurvived}/${b.lcSurvived + b.lcFailed}`, tr('dash.pzsLcD', 'überlebt')),
    tile(tr('dash.pzsDeaths', 'Tode'), b.deaths, tr('dash.pzsDeathsD', '{n} durch Chaos').replace('{n}', b.chaosDeaths), b.chaosDeaths ? 'chaos' : ''),
    tile(tr('dash.pzsBest', 'Längstes Überleben'), h(b.bestHours), tr('dash.pzsBestD', 'jetzt: {t}').replace('{t}', h(all.hours || 0))),
    tile(tr('dash.pzsMercy', 'Geschont'), b.mercy, tr('dash.pzsMercyD', 'Chaos abgelehnt (Gnadenregel), Punkte zurück')));
  // Hilfe gegen Chaos
  const tot = b.help + b.harm;
  $('pzsBar').style.setProperty('--help', tot ? `${(b.help / tot) * 100}%` : '50%');
  $('pzsHelpTxt').textContent = tr('dash.pzsHelpN', '♥ {n} Hilfe').replace('{n}', b.help);
  $('pzsHarmTxt').textContent = tr('dash.pzsHarmN', '☠ {n} Chaos').replace('{n}', b.harm);
  $('pzsVerdict').textContent = !tot ? tr('dash.pzsNone', 'Noch keine Effekte - sobald Zuschauer einlösen, steht hier, wer gewinnt.')
    : b.help > b.harm ? tr('dash.pzsChatHelps', 'Der Chat hält dich am Leben.') : b.harm > b.help ? tr('dash.pzsChatHarms', 'Der Chat will dich fallen sehen.') : tr('dash.pzsEven', 'Gleichstand zwischen Hilfe und Chaos.');
  // Ranglisten
  const list = (id, rows, unit) => $(id).replaceChildren(...(rows.length ? rows.map((r, i) => el('tr', {}, el('td', { class: 'mono' }, `${i + 1}.`), el('td', {}, r.user), el('td', { class: 'mono', style: 'text-align:right' }, `${r.n} ${unit}`)))
    : [el('tr', {}, el('td', { class: 'muted' }, tr('dash.pzsEmpty', 'Noch niemand')))]));
  list('pzsHelpers', b.helpers, '♥');
  list('pzsHarmers', b.harmers, '☠');
  list('pzsGifters', b.gifters, tr('dash.pzsUnitGifts', 'Geschenke'));
  list('pzsZombies', b.zombieSenders, tr('dash.pzsUnitZombies', 'Zombies'));
  list('pzsFatal', b.fatal, '✝');
  pzlPaint(all, h, tile);
}

// "Was deine Figur erlebt": Strecke, Kampf, Wunden, Fortschritt (Mod 1.3.0 zählt mit)
let pzlScope = 'figure';
function pzlPaint(all, h, tile) {
  if (!$('pzlGroups')) return;
  for (const x of document.querySelectorAll('#pzlScope [data-scope]')) x.classList.toggle('on', x.dataset.scope === pzlScope);
  const fig = all.figure || { track: {}, kills: 0, hours: 0 };
  const b = pzlScope === 'figure' ? fig : all[pzlScope];
  const t = b?.track || {};
  const n = (k) => Number(t[k]) || 0;
  // Zähler, deren Spielereignis die Mod in dieser Spielversion nicht anmelden konnte: "–" statt einer stillen 0
  const off = new Set(all.unavailable || []);
  const de = document.documentElement.lang !== 'en';
  const num = (x, d = 0) => x.toLocaleString(de ? 'de-DE' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
  const dist = (m) => (m < 1000 ? `${num(m)} m` : `${num(m / 1000, 1)} km`);
  const tries = n('shots') + n('swings');
  const kills = pzlScope === 'figure' ? fig.kills : b.kills;
  const wounds = n('scratches') + n('cuts') + n('bites') + n('bullets') + n('fractures') + n('burns');
  const v = (k, shown) => (off.has(k) ? '–' : shown);
  const group = (title, ...tiles) => el('div', { class: 'pzl-group' }, el('h3', {}, title), el('div', { class: 'tiles' }, ...tiles));
  $('pzlGroups').replaceChildren(
    group(tr('dash.pzlMove', 'Unterwegs'),
      tile(tr('dash.pzlWalked', 'Zu Fuß'), v('walked', dist(n('walked'))), tr('dash.pzlWalkedD', 'gelaufen, geschlichen, gerannt')),
      tile(tr('dash.pzlDriven', 'Gefahren'), v('driven', dist(n('driven'))), tr('dash.pzlDrivenD', 'im Fahrzeug')),
      tile(tr('dash.pzlSlept', 'Geschlafen'), v('slept', `${num(n('slept'), 1)} h`), tr('dash.pzlSleptD', 'Spielstunden')),
      tile(tr('dash.pzlAlive', 'Überlebt'), h(pzlScope === 'figure' ? fig.hours || 0 : b.bestHours || 0), pzlScope === 'figure' ? tr('dash.pzlAliveD', 'diese Figur') : tr('dash.pzsBest', 'Längstes Überleben'))),
    group(tr('dash.pzlFight', 'Kampf'),
      tile(tr('dash.pzsKills', 'Kills'), kills || 0, tr('dash.pzlKillsD', 'Zombies erledigt')),
      tile(tr('dash.pzlShots', 'Schüsse'), v('shots', n('shots')), tr('dash.pzlShotsD', 'mit Schusswaffen')),
      tile(tr('dash.pzlSwings', 'Schläge'), v('swings', n('swings')), tr('dash.pzlSwingsD', 'Nahkampf, Schieben')),
      tile(tr('dash.pzlHits', 'Treffer'), v('hits', n('hits')), tries ? tr('dash.pzlHitsD', '{p} % Trefferquote').replace('{p}', num((n('hits') / tries) * 100)) : '–')),
    group(tr('dash.pzlWounds', 'Wunden'),
      tile(tr('dash.pzlScratches', 'Gekratzt'), v('scratches', n('scratches')), '', n('scratches') ? 'chaos' : ''),
      tile(tr('dash.pzlCuts', 'Schnittwunden'), v('cuts', n('cuts')), '', n('cuts') ? 'chaos' : ''),
      tile(tr('dash.pzlBites', 'Gebissen'), v('bites', n('bites')), tr('dash.pzlBitesD', 'echte Bisse'), n('bites') ? 'chaos' : ''),
      tile(tr('dash.pzlBullets', 'Angeschossen'), v('bullets', n('bullets')), '', n('bullets') ? 'chaos' : ''),
      tile(tr('dash.pzlFractures', 'Knochenbrüche'), v('fractures', n('fractures')), '', n('fractures') ? 'chaos' : ''),
      tile(tr('dash.pzlBurns', 'Verbrennungen'), v('burns', n('burns')), '', n('burns') ? 'chaos' : ''),
      tile(tr('dash.pzlHp', 'Schaden eingesteckt'), v('hpLost', num(n('hpLost'))), tr('dash.pzlHpD', 'Lebenspunkte'))),
    group(tr('dash.pzlProgress', 'Fortschritt'),
      tile(tr('dash.pzlXp', 'Erfahrung'), v('xp', num(n('xp'))), tr('dash.pzlXpD', 'Punkte in allen Fähigkeiten'), 'help'),
      tile(tr('dash.pzlLevels', 'Stufen'), v('levels', n('levels')), tr('dash.pzlLevelsD', 'Fähigkeiten aufgestiegen'), 'help')));
  $('pzlInfo').textContent = !all.tracking ? tr('dash.pzlNeedMod', 'Diese Werte zählt die Mod ab Version 1.3.0 – unter Einstellungen → Project Zomboid „Neu installieren“.')
    : tr('dash.pzlInfo', 'Zählt nur, was im Spiel passiert – Wunden, die der Chat schickt, zählen nicht mit. {w} Wunden insgesamt.').replace('{w}', wounds)
      + (all.trackMissing?.length ? ' ' + tr('dash.pzlMissing', '„–“ = nicht verfügbar: Diese Spielversion kennt die Ereignisse {ev} nicht.').replace('{ev}', all.trackMissing.join(', ')) : '');
  $('pzlChronText').textContent = all.chronicle ? `📜 ${all.chronicle}` : '';
  const lf = all.lastFigure;
  $('pzlObit').hidden = !lf;
  if (lf) {
    const lt = lf.track || {};
    $('pzlObit').replaceChildren(el('b', {}, tr('dash.pzlObit', '✝ Letzte Figur')), ' ',
      tr('dash.pzlObitText', 'überlebte {h}, lief {d}, erledigte {k} Zombies, wurde {b}× gebissen.')
        .replace('{h}', h(lf.hours || 0)).replace('{d}', dist(Number(lt.walked) || 0)).replace('{k}', lf.kills || 0).replace('{b}', Number(lt.bites) || 0),
      lf.by ? ' ' + tr('dash.pzlObitBy', 'Erwischt hat sie {user}.').replace('{user}', lf.by) : '');
  }
}
$('pzlChronShow').onclick = async () => {
  try { const r = await api('pz/chronicle', {}); showToast(tr('dash.pzlChronShown', 'Im Spiel gezeigt: {text}').replace('{text}', r.text)); } catch (e) { banner(e.message, true); }
};
for (const x of document.querySelectorAll('#pzlScope [data-scope]')) x.addEventListener('click', () => { pzlScope = x.dataset.scope; refresh(); });

for (const x of document.querySelectorAll('#pzsScope [data-scope]')) x.addEventListener('click', () => { pzsScope = x.dataset.scope; refresh(); });
$('pzsReset').onclick = async () => {
  const season = pzsScope === 'season';
  if (!confirm(season ? tr('dash.pzsResetSeasonQ', 'Ganze Season zurücksetzen? Alle Ranglisten beginnen bei null.') : tr('dash.pzsResetQ', 'Werte dieses Streams zurücksetzen? Die Season bleibt.'))) return;
  try { await api('pz/stats/reset', { scope: pzsScope }); showToast(tr('dash.pzsResetDone', 'Zurückgesetzt.')); } catch (e) { banner(e.message, true); }
  refresh();
};
