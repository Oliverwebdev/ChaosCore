  // ---------- Info-Banner, Chat im Overlay, Zuschauer-Stil (web/overlay/extras.css) ----------
  const EXTRAS = (() => {
    const en = () => (document.documentElement.lang || 'de').startsWith('en');
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let cfg = null, st = null, hideTimer = null, cycle = null, cycleSig = '';
    const chat = [];

    function infoHtml() {
      const s = st || {};
      const i = cfg || {};
      const game = { zomboid: 'Project Zomboid' }[s.gameTheme] || (en() ? 'this game' : 'dieses Spiel');
      const head = i.headline || (en() ? `Who is actually playing ${game} here? You are.` : `Wer spielt hier eigentlich ${game}? Ihr.`);
      const sub = en() ? 'Channel points and Bits trigger effects in the game, right away. Help or chaos, you decide.' : 'Kanalpunkte und Bits lösen Effekte im Spiel aus, sofort. Hilfe oder Chaos, ihr entscheidet.';
      const h = s.history?.[0];
      const ago = h?.ts ? Math.max(0, Math.round((Date.now() - h.ts) / 60000)) : null;
      const last = i.lastAction !== false && h ? `<div class="i-last">${en() ? 'Last real move' : 'Letzter echter Eingriff'}: <b>${esc(h.user)}</b> · ${esc(h.title)}${ago != null ? ` · ${ago ? (en() ? `${ago} min ago` : `vor ${ago} Min.`) : (en() ? 'just now' : 'gerade eben')}` : ''}</div>` : '';
      const cmds = i.commands !== false ? (en() ? '<div class="i-cmd mono"><b>!how</b><b>!effects</b><b>!effect name</b></div>' : '<div class="i-cmd mono"><b>!wie</b><b>!effekte</b><b>!effekt Name</b></div>') : '';
      // Hilfe gegen Chaos: Zomboid-Sitzung, sonst die Helfer-Konten
      const pz = s.pz?.session;
      const help = pz?.help ?? s.factions?.help ?? 0, harm = pz?.harm ?? s.factions?.chaos ?? 0;
      const tot = help + harm;
      const bal = i.balance !== false ? `<div class="i-bal"><div class="lbl"><span>${en() ? 'Help' : 'Hilfe'} ${help}</span><span>${harm} Chaos</span></div><div class="bar"><i style="width:${tot ? Math.round((help / tot) * 100) : 50}%"></i></div><div class="lbl"><span>${en() ? 'this stream' : 'dieser Stream'}</span></div></div>` : '';
      return `<div style="flex:1"><div class="i-head">${esc(head)}</div><div class="i-sub">${esc(sub)}</div>${last}${cmds}</div>${bal}`;
    }

    function showInfo(sec) {
      const box = document.getElementById('info');
      if (!box || st?.features?.infoBanner === false) return;
      box.innerHTML = infoHtml();
      box.classList.add('show');
      clearTimeout(hideTimer);
      if (sec > 0) hideTimer = setTimeout(() => box.classList.remove('show'), sec * 1000);
    }

    function schedule() {
      const sig = JSON.stringify([cfg?.mode, cfg?.everyMin, cfg?.showSec, st?.features?.infoBanner]);
      if (sig === cycleSig) { if (cfg?.mode === 'always' && document.getElementById('info').classList.contains('show')) document.getElementById('info').innerHTML = infoHtml(); return; }
      cycleSig = sig;
      clearInterval(cycle); cycle = null;
      const box = document.getElementById('info');
      if (!cfg || st?.features?.infoBanner === false) { box.classList.remove('show'); return; }
      if (cfg.mode === 'always') showInfo(0);
      else { box.classList.remove('show'); if (cfg.mode === 'interval') cycle = setInterval(() => showInfo(cfg.showSec), cfg.everyMin * 60000); }
    }

    function paintChat() {
      const box = document.getElementById('chatbox');
      const on = st?.features?.chatOverlay === true;
      box.classList.toggle('on', on && chat.length > 0);
      if (!on) { box.textContent = ''; return; }
      box.innerHTML = chat.map((m) => `<div class="c-msg${m.out ? ' out' : ''}" data-id="${esc(m.id)}"><b style="color:${m.color || 'var(--accent)'}">${esc(m.user)}</b>${esc(m.text)}</div>`).join('');
    }

    return {
      setState(s) {
        st = s; cfg = s?.overlay?.info || null;
        schedule();
        // Zuschauer-Stil (zeitbegrenzt): überschreibt Look und Akzentfarbe, bis er abläuft oder zurückgesetzt wird
        const v = s?.overlay?.vstyle;
        if (v && v.until > Date.now()) { if (v.look) document.body.dataset.look = v.look; if (v.accent) document.documentElement.style.setProperty('--accent', v.accent); }
        paintChat();
      },
      info: showInfo,
      chat(m) {
        const box = st?.overlay?.chatBox || { max: 6, fadeSec: 45 };
        chat.push({ ...m, at: Date.now() });
        while (chat.length > box.max) chat.shift();
        if (box.fadeSec > 0) setTimeout(() => { const x = chat.find((c) => c.id === m.id); if (x) { x.out = true; paintChat(); setTimeout(() => { const i = chat.indexOf(x); if (i >= 0) chat.splice(i, 1); paintChat(); }, 700); } }, box.fadeSec * 1000);
        paintChat();
      },
      chatDelete({ id, uid }) { for (let i = chat.length - 1; i >= 0; i--) if ((id && chat[i].id === id) || (uid && chat[i].uid === uid)) chat.splice(i, 1); paintChat(); },
      chatClear() { chat.length = 0; paintChat(); },
    };
  })();
