// Dashboard - Lagebild (Zomboid): Stufe, Gründe, kleine Verlaufsleiste der letzten 60 s, "Warum?" mit allen Punkten
// und den drei Schaltern. Die Bewertung selbst macht der Server (src/situation.js); hier wird nur gezeichnet.
const SIT_TXT = { calm: ['dash.sitCalm', 'ruhig'], tense: ['dash.sitTense', 'angespannt'], critical: ['dash.sitCritical', 'kritisch'] };
let sitSig = '';
function situationPaint(s) {
  if (!$('sitCard')) return;
  const v = s.state?.situation || null;
  const c = s.game?.situationCfg || {};
  if (!document.activeElement?.closest?.('.sit-opts')) {
    $('sitOn').checked = c.enabled !== false; $('sitHelpOnly').checked = c.helpOnlyCritical !== false; $('sitChat').checked = !!c.chat;
  }
  const sig = JSON.stringify([v, c.enabled]);
  if (sig === sitSig) return;
  sitSig = sig;
  const lvl = v?.level || '';
  $('sitCard').dataset.level = lvl;
  $('sitLevel').textContent = c.enabled === false ? tr('dash.sitOff', 'aus')
    : !v ? tr('dash.sitNoGame', 'kein Spiel') : lvl ? tr(...SIT_TXT[lvl]) : tr('dash.sitUnknown', 'unklar');
  $('sitLevel').className = `sit-pill ${lvl || 'unknown'}`;
  $('sitReasons').textContent = !v ? '' : v.reasons.length ? v.reasons.map((r) => r.w).join(' · ')
    : lvl === 'calm' ? tr('dash.sitNothing', 'Nichts Auffälliges.') : v.partial ? tr('dash.sitPartial', 'Einige Werte aus dem Spiel fehlen gerade.') : '';
  $('sitHist').replaceChildren(...(v?.history || []).map((h) => el('i', { class: h || 'none', title: h ? tr(...(SIT_TXT[h] || ['', h])) : '' })));
  $('sitWhyList').replaceChildren(...(v?.all || []).map((r) => el('li', {}, `${r.w} `, el('span', { class: 'muted' }, `+${r.p}`))),
    v ? el('li', { class: 'muted' }, tr('dash.sitScore', 'Summe {n} · ab 2 angespannt, ab 5 kritisch').replace('{n}', v.score || 0)) : '');
}
const sitSave = async (patch) => {
  try { await api('pz', { situation: patch }); $('sitMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.'); sitSig = ''; refresh(); }
  catch (e) { $('sitMsg').textContent = e.message; }
};
$('sitOn').onchange = () => sitSave({ enabled: $('sitOn').checked });
$('sitHelpOnly').onchange = () => sitSave({ helpOnlyCritical: $('sitHelpOnly').checked });
$('sitChat').onchange = () => sitSave({ chat: $('sitChat').checked });
