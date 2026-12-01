// Dashboard - Statistik für Project Zomboid: Hilfe gegen Chaos, Geschenke, Zombies, Überleben,
// Helfer und Chaosstifter. Umschaltbar zwischen diesem Stream und der Season. Wird aus paint() aufgerufen.
let pzsScope = 'session';

function pzsPaint(s) {
  if (!$('pzsTiles')) return;
  const all = s.game?.pzStats;
  if (!all) return;
  const b = all[pzsScope];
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
}

for (const x of document.querySelectorAll('#pzsScope [data-scope]')) x.addEventListener('click', () => { pzsScope = x.dataset.scope; refresh(); });
$('pzsReset').onclick = async () => {
  const season = pzsScope === 'season';
  if (!confirm(season ? tr('dash.pzsResetSeasonQ', 'Ganze Season zurücksetzen? Alle Ranglisten beginnen bei null.') : tr('dash.pzsResetQ', 'Werte dieses Streams zurücksetzen? Die Season bleibt.'))) return;
  try { await api('pz/stats/reset', { scope: pzsScope }); showToast(tr('dash.pzsResetDone', 'Zurückgesetzt.')); } catch (e) { banner(e.message, true); }
  refresh();
};
