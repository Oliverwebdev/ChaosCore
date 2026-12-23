// Rückblick nach dem Stream (Statistik → Rückblick): Zahlen, stärkste Momente, Vorschläge mit Knopf.
// Daten: POST /api/review (stream-review.js). Ein Vorschlag ändert erst etwas, wenn man "Übernehmen" klickt.
(() => {
  const body = $('rvBody'), pick = $('rvSession');
  if (!body || !pick) return;
  const fmtDate = (ms) => new Date(ms).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const LIFT_TXT = { hot: ['dash.review.hot', 'Chat explodiert'], good: ['dash.review.good', 'starke Reaktion'], ok: ['dash.review.ok', 'normal'], quiet: ['dash.review.quiet', 'ruhig'] };
  const loc = () => (document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE');
  // base < 1/min: vorher war der Chat still, ein Faktor wäre dann nur die Anzahl - also "+N Nachrichten" zeigen
  const liftChip = (lift, label, base, msgs) => (lift == null ? el('span', { class: 'muted' }, '–')
    : base != null && base < 1 ? el('span', { class: 'rv-lift rv-' + label, title: tr('dash.review.fromQuiet', 'Vorher war es still im Chat') }, `+${msgs}`)
      : el('span', { class: 'rv-lift rv-' + label, title: tr(...LIFT_TXT[label]) }, `${lift.toLocaleString(loc())}×`));
  const tile = (n, label, sub) => el('div', { class: 'rv-tile' }, el('b', {}, String(n)), el('span', {}, label), sub ? el('small', { class: 'muted' }, sub) : null);
  let loaded = null;

  async function load(session) {
    let d;
    try { d = await api('review', session ? { session } : {}); }
    catch (e) { body.replaceChildren(el('span', { class: 'muted' }, e.message)); return; }
    loaded = d;
    pick.replaceChildren(...(d.sessions || []).map((s, i) => el('option', { value: String(s.id) },
      `${fmtDate(s.startedAt)} · ${tr('dash.review.nRed', '{n} Einlösungen').replace('{n}', s.n)}${i === 0 && d.current ? ' · ' + tr('dash.review.running', 'läuft') : ''}`)));
    if (d.review?.session?.id) pick.value = String(d.review.session.id);
    pick.hidden = !(d.sessions || []).length;
    render(d.review);
  }

  function render(r) {
    if (!r) { body.replaceChildren(el('p', { class: 'muted' }, tr('dash.review.empty', 'Noch kein Stream mit Einlösungen. Nach dem ersten Stream steht hier, was gut lief und was sich ändern sollte.'))); return; }
    const t = r.totals, pz = document.body.dataset.game === 'pz';
    const tiles = el('div', { class: 'rv-tiles' },
      tile(r.session.minutes >= 60 ? `${Math.floor(r.session.minutes / 60)} h ${r.session.minutes % 60} min` : `${r.session.minutes} min`, r.session.active ? tr('dash.review.durActive', 'Spielzeit') : tr('dash.review.dur', 'Dauer'), r.observed ? tr('dash.review.observed', 'Chat gemessen bei {m} von {n} Effekten').replace('{m}', r.observed.measured).replace('{n}', r.observed.done) : null),
      tile(t.done, tr('dash.review.done', 'Effekte gelaufen'), t.received ? tr('dash.review.of', 'von {n} Einlösungen').replace('{n}', t.received) : null),
      tile(t.viewers, tr('dash.review.viewers', 'Zuschauer beteiligt')),
      tile(t.refunded + t.failed, tr('dash.review.back', 'erstattet oder fehlgeschlagen')),
      pz ? tile(`${t.help} : ${t.harm}`, tr('dash.review.helpHarm', 'Hilfe : Chaos')) : tile(t.points.toLocaleString(loc()), tr('dash.review.points', 'Kanalpunkte ausgegeben')));
    const parts = [tiles];
    // Stärkste Momente
    parts.push(el('h3', { class: 'rv-h' }, tr('dash.review.topH', 'Die stärksten Momente')));
    if (r.top.length) parts.push(el('ol', { class: 'rv-top' }, ...r.top.map((m) => el('li', {},
      liftChip(m.lift, m.lift >= 4 ? 'hot' : m.lift >= 2 ? 'good' : m.lift >= 1 ? 'ok' : 'quiet', m.base, m.msgs), ' ',
      el('b', {}, m.title), m.scene ? el('span', { class: 'muted' }, ' ' + tr('dash.review.scene', '(gemeinsame Szene)')) : null, ' ', el('span', { class: 'muted' }, tr('dash.review.by', 'von {user}').replace('{user}', m.user || '?') + ' · ' + new Date(m.at).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' }) + ' · ' + tr('dash.review.msgs', '{n} Chat-Nachrichten').replace('{n}', m.msgs))))));
    else parts.push(el('p', { class: 'muted' }, r.hasMoments ? tr('dash.review.noTop', 'Keine gemessenen Momente in diesem Stream.') : tr('dash.review.noChat', 'Für diesen Stream gibt es keine Chat-Messung. Sie läuft, sobald ChaosCore den Chat lesen darf (Twitch-Anmeldung mit Chat-Rechten).')));
    if (r.partials?.length) parts.push(el('h3', { class: 'rv-h' }, tr('dash.review.partH', 'Nur zum Teil angekommen')), el('ul', { class: 'rv-part' }, ...r.partials.map((p) => el('li', {}, el('b', {}, p.title), ' · ', p.note || '–'))));
    // Vorschläge
    parts.push(el('h3', { class: 'rv-h' }, tr('dash.review.sugH', 'Vorschläge für den nächsten Stream')));
    if (!r.suggestions.length) parts.push(el('p', { class: 'muted' }, r.early ? tr('dash.review.early', 'Für Vorschläge zu Preisen und Auswahl ist der Stream noch zu kurz (ab 45 Minuten oder mit einem früheren Stream zum Vergleich).') : r.hasMoments ? tr('dash.review.noSug', 'Aus den Zahlen dieses Streams ergibt sich keine Änderung.') : tr('dash.review.noSugBlind', 'Aus den Einlösungen ergibt sich keine Änderung. Wie der Chat reagiert hat, wurde nicht gemessen.')));
    else parts.push(el('ul', { class: 'rv-sug' }, ...r.suggestions.map((s) => {
      const msg = el('span', { class: 'muted rv-msg' });
      let btn = null;
      if ((s.type === 'raise' || s.type === 'lower') && s.to) {
        btn = el('button', { type: 'button', class: 'ghostBtn', onclick: async () => {
          btn.disabled = true;
          try { const x = await api('action/update', { id: s.id, cost: s.to }); msg.textContent = x.warning || tr('dash.review.applied', 'Übernommen: jetzt {cost}.').replace('{cost}', s.to); }
          catch (e) { msg.textContent = e.message; btn.disabled = false; }
        } }, tr('dash.review.apply', 'Auf {cost} setzen').replace('{cost}', s.to));
      } else if (s.type === 'unused' && $('libCard') && document.body.dataset.game === 'pz') {
        btn = el('button', { type: 'button', class: 'ghostBtn', onclick: () => reveal('libCard') }, tr('dash.review.toLib', 'Zur Bibliothek'));
      } else if (s.type === 'queue') {
        btn = el('button', { type: 'button', class: 'ghostBtn', onclick: () => reveal('queueMax') }, tr('dash.review.toQueue', 'Zur Warteschlange'));
      } else if (s.type === 'fix') {
        btn = el('button', { type: 'button', class: 'ghostBtn', onclick: () => reveal(pzCheckTarget()) }, tr('dash.review.test', 'Zum Testen'));
      }
      return el('li', { class: 'rv-' + s.type }, el('b', {}, s.title), el('span', {}, s.text), btn ? el('div', { class: 'rv-act' }, btn, msg) : null);
    })));
    // Effekte im Überblick
    if (r.effects.length) {
      parts.push(el('details', { class: 'rv-more' }, el('summary', {}, tr('dash.review.allH', 'Alle Effekte dieses Streams ({n})').replace('{n}', r.effects.length)),
        el('table', { class: 'rv-table' },
          el('thead', {}, el('tr', {}, el('th', {}, tr('dash.review.colFx', 'Effekt')), el('th', {}, tr('dash.review.colDone', 'gelaufen')), el('th', {}, tr('dash.review.colBack', 'erstattet')), el('th', {}, tr('dash.review.colChat', 'Chat')))),
          el('tbody', {}, ...r.effects.map((e) => el('tr', {}, el('td', {}, e.title), el('td', {}, String(e.done)), el('td', {}, String(e.refunded + e.failed)), el('td', {}, liftChip(e.lift, e.label))))))));
    }
    if (r.refundReasons.length) {
      parts.push(el('details', { class: 'rv-more' }, el('summary', {}, tr('dash.review.whyH', 'Warum erstattet?')),
        el('ul', {}, ...r.refundReasons.map((x) => el('li', {}, `${x.n}× ${x.reason}`, x.demand ? el('span', { class: 'muted' }, ' · ' + tr('dash.review.demand', 'mehr Nachfrage als erlaubt')) : x.own ? el('span', { class: 'muted' }, ' · ' + tr('dash.review.own', 'von dir ausgelöst')) : null)))));
    }
    if (r.topViewers.length) {
      parts.push(el('details', { class: 'rv-more' }, el('summary', {}, tr('dash.review.viewH', 'Wer war dabei?')),
        el('ul', {}, ...r.topViewers.map((v) => el('li', {}, el('b', {}, v.name || '?'), ` · ${v.n}×`, pz && (v.help || v.harm) ? el('span', { class: 'muted' }, ` · ♥ ${v.help} · ☠ ${v.harm}`) : null)))));
    }
    body.replaceChildren(...parts);
  }
  // Ziel für "Zum Testen": Stream-Check bei Zomboid, sonst die Probe-Karte
  const pzCheckTarget = () => $('pzCheckCard') && document.body.dataset.game === 'pz' ? 'pzCheckCard' : ($('simCard') ? 'simCard' : 'actions');

  pick.addEventListener('change', () => load(Number(pick.value)));
  $('rvReload').addEventListener('click', () => load(Number(pick.value) || 0));
  // Laden, sobald der Reiter sichtbar wird (nicht bei jedem Dashboard-Start)
  new MutationObserver(() => { if ($('reviewCard').classList.contains('tab-on') && !loaded) load(); }).observe($('reviewCard'), { attributes: true, attributeFilter: ['class'] });
  window.__uccReview = () => loaded; // für den Browser-Test
})();
