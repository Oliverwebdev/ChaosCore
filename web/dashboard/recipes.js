// Stream-Rezepte (Live → "Wie soll der Stream heute werden?"): Rezept wählen → Vorschau, was sich ändert →
// Anwenden. Eigene Rezepte = aktueller Stand unter einem Namen. Ein Schritt zurück ("Zurück zu vorher").
// Daten: /api/recipes (src/routes/recipes.js). Preise und Effekt-Auswahl ändert ein Rezept nie.
(() => {
  const list = $('rcList'), prev = $('rcPreview'), msg = $('rcMsg');
  if (!list || !prev) return;
  const KEY = {
    balance: ['dash.recipe.k.balance', 'Balance'], mercy: ['dash.recipe.k.mercy', 'Gnadenregel'], factions: ['dash.recipe.k.factions', 'Helfer gegen Chaos'],
    goalKind: ['dash.recipe.k.goalKind', 'Community-Ziel'], goalWindowMin: ['dash.recipe.k.goalWindowMin', 'Endspurt-Zeit'],
    maxQueue: ['dash.recipe.k.maxQueue', 'Warteschlange'], autoIdle: ['dash.recipe.k.autoIdle', 'Auto-Lebendig'],
  };
  const VAL = {
    balance: { gentle: ['dash.pzGentle', 'Sanft'], balanced: ['dash.pzBalanced', 'Ausgewogen'], hard: ['dash.pzHard', 'Hart'] },
    goalKind: { chaos: ['dash.recipe.g.chaos', 'Chaos sammeln'], together: ['dash.recipe.g.together', 'Gemeinsam (Mitspieler zählen)'], sprint: ['dash.recipe.g.sprint', 'Endspurt'], tug: ['dash.recipe.g.tug', 'Tauziehen Hilfe gegen Chaos'] },
  };
  const val = (k, v) => {
    if (typeof v === 'boolean') return v ? tr('dash.recipe.on', 'an') : tr('dash.recipe.off', 'aus');
    if (VAL[k]?.[v]) return tr(...VAL[k][v]);
    if (k === 'goalWindowMin') return tr('dash.recipe.min', '{n} min').replace('{n}', v);
    if (k === 'maxQueue') return tr('dash.recipe.slots', '{n} Plätze').replace('{n}', v);
    return String(v ?? '–');
  };
  const line = (c) => el('li', {}, el('b', {}, tr(...(KEY[c.key] || [c.key, c.key])) + ': '), val(c.key, c.from), ' → ', el('b', {}, val(c.key, c.to)));
  let data = null;

  const paint = () => {
    if (!data) return;
    $('rcExplain').textContent = data.game === 'pz' ? tr('dash.recipe.explain', 'Ein Stream-Rezept stellt Balance, Helfer, Community-Ziel, Warteschlange und Auto-Lebendig passend zum Abend ein. Preise und die Auswahl der Effekte bleiben, wie sie sind.')
      : tr('dash.recipe.explainCs2', 'Ein Stream-Rezept stellt Community-Ziel, Warteschlange und Auto-Lebendig passend zum Abend ein. Preise und die Auswahl der Effekte bleiben, wie sie sind.');
    list.replaceChildren(...data.recipes.map((r) => {
      const active = data.active === r.id;
      const tile = el('div', { class: 'rc-tile' + (active ? ' on' : '') + (r.builtin ? '' : ' own') },
        el('button', { type: 'button', class: 'rc-pick', 'aria-pressed': String(active), onclick: () => preview(r) },
          el('b', {}, r.name), active ? el('span', { class: 'rc-badge' }, tr('dash.recipe.active', 'aktiv')) : null,
          el('span', { class: 'muted' }, r.desc || Object.entries(r.set).map(([k, v]) => `${tr(...(KEY[k] || [k, k]))}: ${val(k, v)}`).join(' · '))),
        r.builtin ? null : el('button', { type: 'button', class: 'rc-del', title: tr('dash.recipe.del', 'Rezept löschen'), 'aria-label': tr('dash.recipe.del', 'Rezept löschen'), onclick: () => del(r) }, '×'));
      return tile;
    }));
    $('rcUndo').hidden = !data.undo;
    if (data.undo) $('rcUndo').textContent = tr('dash.recipe.undo', 'Zurück zu vor „{name}“').replace('{name}', data.undo.name);
  };

  async function load() {
    try { data = await api('recipes'); paint(); } catch (e) { msg.textContent = e.message; }
  }

  async function preview(r) {
    msg.textContent = '';
    let p;
    try { p = await api('recipes/preview', { id: r.id }); } catch (e) { msg.textContent = e.message; return; }
    prev.hidden = false;
    const kids = [el('h3', {}, r.name)];
    if (!p.changes.length) kids.push(el('p', { class: 'muted' }, tr('dash.recipe.same', 'Alles ist schon so eingestellt.')));
    else kids.push(el('p', { class: 'muted' }, tr('dash.recipe.willChange', 'Das ändert sich:')), el('ul', { class: 'rc-changes' }, ...p.changes.map(line)));
    for (const n of p.notes || []) kids.push(el('p', { class: 'rc-note' }, n));
    const row = el('div', { class: 'rc-act' });
    if (p.changes.length) row.append(el('button', { type: 'button', class: 'primary', onclick: async (ev) => {
      ev.target.disabled = true;
      try { data = await api('recipes/apply', { id: r.id }); paint(); prev.hidden = true; msg.textContent = tr('dash.recipe.done', '„{name}“ ist eingestellt.').replace('{name}', r.name); }
      catch (e) { msg.textContent = e.message; ev.target.disabled = false; }
    } }, tr('dash.recipe.apply', 'Anwenden')));
    row.append(el('button', { type: 'button', class: 'ghostBtn', onclick: () => { prev.hidden = true; } }, tr('dash.recipe.cancel', 'Abbrechen')));
    kids.push(row);
    prev.replaceChildren(...kids);
  }

  async function del(r) {
    try { data = await api('recipes/delete', { id: r.id }); paint(); msg.textContent = tr('dash.recipe.deleted', 'Gelöscht.'); } catch (e) { msg.textContent = e.message; }
  }

  $('rcSave').addEventListener('click', async () => {
    const name = $('rcName').value.trim();
    if (!name) { msg.textContent = tr('dash.recipe.needName', 'Bitte einen Namen eingeben.'); $('rcName').focus(); return; }
    try { data = await api('recipes/save', { name }); $('rcName').value = ''; paint(); msg.textContent = tr('dash.recipe.saved', 'Gespeichert. Das Rezept steht jetzt oben.'); }
    catch (e) { msg.textContent = e.message; }
  });
  $('rcUndo').addEventListener('click', async () => {
    try { data = await api('recipes/undo', {}); paint(); prev.hidden = true; msg.textContent = tr('dash.recipe.undone', 'Wieder wie vorher.'); }
    catch (e) { msg.textContent = e.message; }
  });

  document.addEventListener('i18n-ready', paint);
  load();
  window.__uccRecipes = { load, get: () => data };
})();
