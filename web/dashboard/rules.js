// Dashboard - Regeln: Gruppen (Cooldown, Limit) und Sammeländerung mit Vorschau/Rückgängig. Daten: GET /api/rules.
let rulesData = null;
const RB_CAT = { help: 'Hilfe', light: 'Leichtes Chaos', chaos: 'Chaos', small: 'klein', medium: 'mittel', strong: 'stark' };
const catName = (id) => tr(`dash.cat.${id}`, RB_CAT[id] || id);
const RB_WK = [['heal', 'Heilung'], ['trial', 'Mutproben'], ['gifts', 'Geschenke'], ['zombies', 'Zombies'], ['body', 'Körper'], ['world', 'Welt'], ['show', 'Show']];
const RB_TIER = [['s', 'klein'], ['m', 'mittel'], ['l', 'groß'], ['xl', 'riesig']];

async function loadRules() {
  try { rulesData = await api('rules'); paintRules(); } catch (e) { $('rulesMsg').textContent = e.message; }
}
function paintRules() {
  const d = rulesData;
  if (!d) return;
  const cats = Object.entries(d.categories || {});
  $('rulesGroups').replaceChildren(...cats.map(([id, c]) => {
    const inherit = d.effects.filter((e) => e.category === id && e.from === 'group').length, total = d.effects.filter((e) => e.category === id).length;
    const cd = el('input', { type: 'number', min: '0', max: '86400', class: 'ss-input', value: String(c.cooldownSec ?? 0), style: 'width:90px' });
    const pu = el('input', { type: 'number', min: '1', max: '1000', class: 'ss-input', value: String(c.perUser ?? 1), style: 'width:80px' });
    return el('tr', {},
      el('td', {}, el('i', { class: 'dot', style: `background:${c.color || '#888'}` }), ' ', catName(id)),
      el('td', {}, cd), el('td', {}, pu), el('td', { class: 'muted' }, `${inherit}/${total}`),
      el('td', {}, el('button', { type: 'button', class: 'mini', onclick: () => saveGroup(id, cd.value, pu.value) }, tr('dash.save', 'Speichern'))));
  }));
  const sel = $('rbScope'), cur = sel.value;
  const opt = (v, t) => el('option', { value: v }, t);
  sel.replaceChildren(opt('all', tr('dash.rbAll', 'Alle')), opt('direction:help', tr('dash.rbHelp', 'Alle Hilfe-Effekte')), opt('direction:harm', tr('dash.rbHarm', 'Alle Chaos-Effekte')),
    ...cats.map(([id]) => opt(`category:${id}`, tr('dash.rbGroup', 'Gruppe: {g}').replace('{g}', catName(id)))),
    ...(document.body.dataset.game === 'pz' ? [...RB_WK.map(([k, l]) => opt(`wk:${k}`, tr('dash.rbWk', 'Wirkung: {w}').replace('{w}', tr(`dash.libKind.${k}`, l)))), ...RB_TIER.map(([k, l]) => opt(`tier:${k}`, tr('dash.rbTier', 'Preis: {t}').replace('{t}', tr(`dash.libTier.${k}`, l))))] : []));
  if (cur) sel.value = cur;
  $('rbUndo').disabled = !d.undo?.length;
  $('rbUndo').title = d.undo?.[0] ? tr('dash.rbUndoWhat', 'Macht rückgängig: {l}').replace('{l}', d.undo[0].label) : '';
}
async function saveGroup(id, cooldownSec, perUser) {
  try {
    const r = await api('rules/group', { category: id, cooldownSec: Number(cooldownSec), perUser: Number(perUser) });
    rulesData = r; paintRules();
    showToast(r.warnings?.length ? r.warnings.join(' · ') : tr('dash.rulesSaved', 'Gespeichert und auf Twitch übernommen.'));
  } catch (e) { banner(e.message, true); }
}
function rbBody(dry) {
  const [k, v] = ($('rbScope').value || 'all').split(':');
  const scope = { onlyEnabled: $('rbOnlyOn').checked, ...(k !== 'all' ? { [k]: v } : {}) };
  const change = {};
  if ($('rbCost').value) change.costFactor = Number($('rbCost').value);
  if ($('rbCool').value) change.cooldownSec = $('rbCool').value === 'group' ? null : Number($('rbCool').value);
  const label = `${$('rbScope').selectedOptions[0]?.textContent || ''}: ${[$('rbCost').value && $('rbCost').selectedOptions[0].textContent, $('rbCool').value && $('rbCool').selectedOptions[0].textContent].filter(Boolean).join(', ')}`;
  return { scope, change, dry, label };
}
$('rbPreview').onclick = async () => {
  try {
    const r = await api('rules/bulk', rbBody(true));
    const box = $('rbResult'); box.hidden = false;
    const ch = r.rows.filter((x) => x.changed);
    const fmt = (s) => `${s.cost} · ${s.effCooldown}s${s.cooldownSec == null ? '' : '*'}`;
    box.replaceChildren(
      el('b', {}, tr('dash.rbChanges', '{n} von {m} Effekten ändern sich').replace('{n}', ch.length).replace('{m}', r.rows.length)),
      ...ch.slice(0, 40).map((x) => el('div', {}, `${x.title}: ${fmt(x.before)} → `, el('b', {}, fmt(x.after)))),
      ch.length > 40 ? el('div', { class: 'muted' }, `… +${ch.length - 40}`) : '',
      el('div', { class: 'muted', style: 'font-size:12px' }, tr('dash.rbStar', '* = eigener Cooldown des Effekts, sonst von der Gruppe')),
      ch.length ? el('div', { class: 'row2', style: 'gap:6px;margin-top:6px' },
        el('button', { type: 'button', class: 'primary', onclick: rbApply }, tr('dash.rbApply', 'Anwenden')),
        el('button', { type: 'button', class: 'ghostBtn', onclick: () => { box.hidden = true; } }, tr('dash.cancel', 'Abbrechen'))) : '');
  } catch (e) { banner(e.message, true); }
};
async function rbApply() {
  $('rulesMsg').textContent = tr('dash.rbApplying', 'Wende an und gleiche mit Twitch ab …');
  try {
    const r = await api('rules/bulk', rbBody(false));
    rulesData = r; paintRules();
    $('rbResult').hidden = true;
    $('rulesMsg').textContent = tr('dash.rbDone', '{n} Effekte geändert.').replace('{n}', r.changed) + (r.warnings?.length ? ' ⚠ ' + r.warnings.join(' · ') : '');
  } catch (e) { $('rulesMsg').textContent = e.message; }
  refresh();
}
$('rbUndo').onclick = async () => {
  try {
    const r = await api('rules/undo', {});
    rulesData = r; paintRules();
    $('rulesMsg').textContent = tr('dash.rbUndone', 'Rückgängig: {l}').replace('{l}', r.undone);
  } catch (e) { banner(e.message, true); }
  refresh();
};
$('subtabs')?.addEventListener('click', (e) => { if (e.target.closest('[data-tab="rules"]')) setTimeout(loadRules, 30); });
document.querySelector('[data-nav="effects"]')?.addEventListener('click', () => setTimeout(() => { if ($('rulesCard').classList.contains('tab-on')) loadRules(); }, 60));
