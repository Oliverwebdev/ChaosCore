// Suche über das ganze Dashboard (Strg+K oder Knopf oben): findet Karten, Überschriften, Felder und
// Schalter in allen Bereichen und Reitern - auch in Reitern, die in der Ansicht "Einfach" verborgen sind.
// Ein Treffer öffnet Bereich und Reiter (reveal) und hebt die Stelle kurz hervor. Rein im Browser,
// der Index wird bei jedem Öffnen neu gebaut (Texte können sich durch Sprache oder Spiel ändern).
(() => {
  const box = $('searchBox'), input = $('searchInput'), list = $('searchList');
  if (!box || !input || !list) return;
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/\s+/g, ' ').trim();
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const areaName = (a) => tr(`dash.area.${a}.t`, AREAS[a]?.[0] || a);
  const tabName = (a, k) => { const d = (TABS[a] || []).find(([x]) => x === k); return d ? tr(`dash.tab.${a}.${k}`, d[1]) : ''; };
  let index = [], hits = [], sel = 0, lastFocus = null;

  function build() {
    const out = [], seen = new Set();
    for (const sec of sections) {
      const area = sec.dataset.area;
      for (const card of sec.querySelectorAll(':scope > .card')) {
        if (!cardShown(card)) continue; // Karte des anderen Spiels oder abgeschalteter Bereich
        const head = card.querySelector('h2') || card.querySelector('h3');
        const title = clean(head?.textContent);
        const where = [areaName(area), card.dataset.tab ? tabName(area, card.dataset.tab) : ''].filter(Boolean).join(' › ');
        const add = (el, text, kind) => {
          text = clean(text);
          if (!text || text.length < 3 || text.length > 140) return;
          const key = area + '|' + text;
          if (seen.has(key)) return;
          seen.add(key);
          out.push({ el, card, text, title, where, kind, n: norm(text + ' ' + title) });
        };
        if (title) add(head, title, 'card');
        for (const el of card.querySelectorAll('h2, h3, h4, label, summary, legend, .f, button.primary')) {
          if (el.closest('[hidden]') && el.closest('[hidden]') !== card) continue;
          add(el, el.textContent, 'item');
        }
      }
    }
    // Bereiche selbst
    for (const b of navButtons) out.push({ nav: b.dataset.nav, text: areaName(b.dataset.nav), where: tr('dash.search.area', 'Bereich'), kind: 'area', n: norm(areaName(b.dataset.nav) + ' ' + (AREAS[b.dataset.nav]?.[1] || '')) });
    return out;
  }

  function score(e, words) {
    let s = 0;
    for (const w of words) {
      const i = e.n.indexOf(w);
      if (i < 0) return -1;
      s += i === 0 ? 3 : (e.n[i - 1] === ' ' ? 2 : 1);
    }
    return s + (e.kind === 'area' ? 2 : e.kind === 'card' ? 1 : 0);
  }

  function render() {
    const words = norm(input.value).split(' ').filter(Boolean);
    hits = words.length ? index.map((e) => [score(e, words), e]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, e]) => e) : [];
    sel = Math.min(sel, Math.max(0, hits.length - 1));
    list.replaceChildren(...hits.map((e, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option'); li.id = 'srch' + i;
      li.setAttribute('aria-selected', String(i === sel));
      const b = document.createElement('b'); b.textContent = e.text;
      const sm = document.createElement('small'); sm.textContent = e.where + (e.kind === 'item' && e.title && e.title !== e.text ? ' › ' + e.title : '');
      li.append(b, sm);
      li.onmousedown = (ev) => { ev.preventDefault(); go(e); };
      return li;
    }));
    input.setAttribute('aria-activedescendant', hits.length ? 'srch' + sel : '');
    $('searchEmpty').hidden = !words.length || hits.length > 0;
  }

  function go(e) {
    close();
    if (e.nav) { document.querySelector(`.navbtn[data-nav="${e.nav}"]`)?.click(); return; }
    const target = e.el && e.el.isConnected ? e.el : e.card;
    reveal(target);
    const card = e.card;
    setTimeout(() => { card.classList.add('found'); setTimeout(() => card.classList.remove('found'), 1600); }, 60);
  }

  function open() {
    lastFocus = document.activeElement;
    index = build();
    box.hidden = false;
    input.value = ''; sel = 0; render();
    input.focus();
  }
  function close() { box.hidden = true; if (lastFocus?.focus) try { lastFocus.focus(); } catch { /* egal */ } }

  $('searchBtn').addEventListener('click', open);
  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); sel = Math.min(hits.length - 1, sel + 1); render(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel = Math.max(0, sel - 1); render(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); if (hits[sel]) go(hits[sel]); }
    else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
  });
  box.addEventListener('mousedown', (ev) => { if (ev.target === box) close(); });
  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === 'k' || ev.key === 'K')) { ev.preventDefault(); if (box.hidden) open(); else close(); }
  });
  window.__uccSearch = (q) => { index = build(); input.value = q; render(); return hits.map((e) => ({ text: e.text, where: e.where })); }; // für den Browser-Test
})();
