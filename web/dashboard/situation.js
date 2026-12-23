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
    $('sitTense').value = c.tenseAt || 2; $('sitCrit').value = c.criticalAt || 5;
  }
  const rc = s.game?.rescueCfg || {};
  if (!document.activeElement?.closest?.('.sit-opts')) {
    $('rcOn').checked = !!rc.enabled; $('rcNeed').value = rc.need ?? 1; $('rcBits').checked = !!rc.bitsFirst; $('rcSec').value = rc.seconds ?? 60; $('rcCool').value = rc.cooldownMin ?? 20;
    const helps = (s.actions || []).filter((a) => a.direction === 'help' && a.mod);
    const want = JSON.stringify(helps.map((a) => [a.id, a.title]));
    if ($('rcAction').dataset.sig !== want) { $('rcAction').dataset.sig = want; $('rcAction').replaceChildren(...helps.map((a) => el('option', { value: a.id }, a.title))); }
    $('rcAction').value = rc.actionId || '';
  }
  const r = s.state?.rescue;
  const info = s.state?.rescueInfo || {};
  $('sitRescue').hidden = !r && info.waiting !== 'no_help';
  if (!r && info.waiting === 'no_help') $('sitRescue').textContent = tr('dash.rescueNoHelp', 'Kein Rettungsaufruf: Gerade ist keine Kanalpunkte-Hilfe verfügbar (aus, pausiert oder in Abklingzeit).');
  const CR = { survived: ['dash.crSurvived', 'überlebt'], died: ['dash.crDied', 'Figur gestorben'], open: ['dash.crOpen', 'Ausgang offen'] };
  const BO = { arrived: ['dash.crBonusOk', 'Rettung angekommen'], failed: ['dash.crBonusFail', 'Rettung nicht angekommen'], expired: ['dash.crBonusLate', 'Rettung verfallen'], resolved: ['dash.crBonusNo', 'Rettung war nicht mehr nötig'] };
  const l = info.last;
  $('sitCrisis').hidden = !l;
  if (l) $('sitCrisis').textContent = [`${tr('dash.crLast', 'Letzte Krise')} ${fmtTime(l.at)}: ${tr(...(CR[l.outcome] || CR.open))}`, l.helpers.length ? `${tr('dash.crHelp', 'geholfen haben')} ${l.helpers.join(', ')}` : '', l.bonus ? tr(...(BO[l.bonus] || BO.failed)) : ''].filter(Boolean).join(' · ');
  if (r) $('sitRescue').textContent = tr('dash.rescueRunning', 'Rettungsaufruf läuft: {got}/{need} Hilfe · noch {s} s').replace('{got}', r.got).replace('{need}', r.need).replace('{s}', Math.max(0, Math.ceil((r.until - Date.now()) / 1000)));
  const sig = JSON.stringify([v, c.enabled, c.tenseAt, c.criticalAt]);
  if (sig === sitSig) return;
  sitSig = sig;
  const lvl = v?.level || '';
  $('sitCard').dataset.level = lvl;
  $('sitLevel').textContent = c.enabled === false ? tr('dash.sitOff', 'aus')
    : !v ? tr('dash.sitNoGame', 'kein Spiel') : lvl ? tr(...SIT_TXT[lvl]) : tr('dash.sitUnknown', 'unklar');
  $('sitLevel').className = `sit-pill ${lvl || 'unknown'}`;
  $('sitReasons').textContent = !v ? '' : v.line ? `${v.line.text} (${v.line.src === 'ai' ? tr('dash.sitLineAi', 'KI, experimentell') : tr('dash.sitLineTpl', 'Vorlage')}) · ${v.reasons.map((r) => r.w).join(' · ')}` : v.reasons.length ? v.reasons.map((r) => r.w).join(' · ')
    : lvl === 'calm' ? tr('dash.sitNothing', 'Nichts Auffälliges.') : v.partial ? tr('dash.sitPartial', 'Einige Werte aus dem Spiel fehlen gerade.') : '';
  $('sitHist').replaceChildren(...(v?.history || []).map((h) => el('i', { class: h || 'none', title: h ? tr(...(SIT_TXT[h] || ['', h])) : '' })));
  $('sitWhyList').replaceChildren(...(v?.all || []).map((r) => el('li', {}, `${r.w} `, el('span', { class: 'muted' }, `+${r.p}`))),
    v ? el('li', { class: 'muted' }, tr('dash.sitScore', 'Summe {n} · ab {t} angespannt, ab {c} kritisch').replace('{n}', v.score || 0).replace('{t}', c.tenseAt || 2).replace('{c}', c.criticalAt || 5)) : '');
}
const sitSave = async (patch) => {
  try { await api('pz', { situation: patch }); $('sitMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.'); sitSig = ''; refresh(); }
  catch (e) { $('sitMsg').textContent = e.message; }
};
const rcSave = async (patch) => {
  try { await api('pz', { rescue: patch }); $('sitMsg').textContent = tr('dash.layoutSaved', 'Gespeichert.'); refresh(); }
  catch (e) { $('sitMsg').textContent = e.message; }
};
$('rcOn').onchange = () => rcSave({ enabled: $('rcOn').checked });
$('rcNeed').onchange = () => rcSave({ need: Number($('rcNeed').value) });
$('rcBits').onchange = () => rcSave({ bitsFirst: $('rcBits').checked });
$('rcSec').onchange = () => rcSave({ seconds: Number($('rcSec').value) });
$('rcCool').onchange = () => rcSave({ cooldownMin: Number($('rcCool').value) });
$('rcAction').onchange = () => rcSave({ actionId: $('rcAction').value });
$('sitOn').onchange = () => sitSave({ enabled: $('sitOn').checked });
$('sitHelpOnly').onchange = () => sitSave({ helpOnlyCritical: $('sitHelpOnly').checked });
$('sitChat').onchange = () => sitSave({ chat: $('sitChat').checked });
$('sitTense').onchange = () => sitSave({ tenseAt: Number($('sitTense').value) });
$('sitCrit').onchange = () => sitSave({ criticalAt: Number($('sitCrit').value) });
