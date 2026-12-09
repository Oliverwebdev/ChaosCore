// Leistung (ChaosCore & PC → Programm & PC): eigener Prozess und die Overlays in OBS, mit Sparmodus-Knopf.
// Daten kommen mit dem Status (resources: resources.js, overlayPerf: overlay-perf.js) - kein eigener Abruf.
(() => {
  const body = $('perfBody');
  if (!body) return;
  const num = (v) => String(v).replace('.', document.documentElement.lang === 'en' ? '.' : ',');
  const name = (id) => (id === 'all' ? tr('dash.perf.whole', 'Ganzes Overlay') : tr('dash.perf.only', 'Nur: {ids}').replace('{ids}', id.split(',').join(', ')));
  const VERDICT = { ok: ['dash.perf.ok', 'läuft leicht'], heavy: ['dash.perf.heavy', 'blockiert den Browser oft'], slow: ['dash.perf.slow', 'wenige Bilder pro Sekunde'] };
  let lastKey = '';

  window.__uccPerf = (r, lite) => {
    if (!r) return;
    const ov = r.overlayPerf || [];
    const key = JSON.stringify([r.cpuPct, r.rssMb, r.peakCpu, r.overlays, ov, lite]);
    if (key === lastKey) return; // nur neu zeichnen, wenn sich etwas geändert hat
    lastKey = key;
    const kids = [el('div', { class: 'perf-tiles' },
      el('div', { class: 'rv-tile' }, el('b', {}, `${num(r.cpuPct)} %`), el('span', {}, tr('dash.perf.cpu', 'CPU (ganzer PC)')), el('small', { class: 'muted' }, tr('dash.perf.peak', 'Spitze {n} %').replace('{n}', num(r.peakCpu)))),
      el('div', { class: 'rv-tile' }, el('b', {}, `${r.rssMb} MB`), el('span', {}, tr('dash.perf.mem', 'Arbeitsspeicher'))),
      el('div', { class: 'rv-tile' }, el('b', {}, String(r.overlays)), el('span', {}, tr('dash.perf.conn', 'Overlays verbunden'))))];
    if (r.level === 'warn') kids.push(el('p', { class: 'rc-note' }, tr('dash.perf.warn', 'ChaosCore braucht gerade mehr als üblich. Bleibt das so, hilft ein Neustart, und ein Fehlerbericht hilft uns, die Ursache zu finden.')));
    if (!ov.length) kids.push(el('p', { class: 'muted' }, r.overlays ? tr('dash.perf.wait', 'Die Overlays melden ihre Werte nach etwa 20 Sekunden.') : tr('dash.perf.none', 'Gerade ist kein Overlay in OBS geöffnet.')));
    else {
      kids.push(el('table', { class: 'perf-tab' },
        el('thead', {}, el('tr', {}, ...[['dash.perf.src', 'Quelle'], ['dash.perf.fps', 'Bilder/s'], ['dash.perf.long', 'Blockiert (ms/min)'], ['dash.perf.nodes', 'Elemente'], ['dash.perf.state', 'Einschätzung']].map((h) => el('th', {}, tr(...h))))),
        el('tbody', {}, ...ov.map((o) => el('tr', { class: 'perf-' + o.verdict },
          el('td', {}, name(o.id), o.lite ? el('small', { class: 'muted' }, ' · ' + tr('dash.perf.lite', 'Sparmodus')) : null),
          el('td', {}, num(o.fps)), el('td', {}, String(Math.round(o.longMs))), el('td', {}, String(o.nodes)),
          el('td', {}, tr(...(VERDICT[o.verdict] || VERDICT.ok))))))));
      if (ov.some((o) => o.verdict !== 'ok') && !lite) {
        const msg = el('span', { class: 'muted' });
        const btn = el('button', { type: 'button', class: 'primary', onclick: async () => {
          btn.disabled = true;
          try { await api('pz', { overlayLite: true }); msg.textContent = tr('dash.perf.liteOn', 'Sparmodus ist an. Die neuen Werte kommen in etwa einer Minute.'); }
          catch (e) { msg.textContent = e.message; btn.disabled = false; }
        } }, tr('dash.perf.liteBtn', 'Sparmodus einschalten'));
        kids.push(el('div', { class: 'rc-act', style: 'margin-top:8px;align-items:center' }, btn, msg));
      }
    }
    body.replaceChildren(...kids);
  };
})();
