  // ---------- Spieler-HUD: Spielwerte aus der Mod (CCHud.lua) ----------
  // Ebenen je Feld (state.overlay.hud.fields): always = immer, need = nur wenn wichtig, off = nie.
  // Momente (neue Wunde, Infektion, wenig Leben) kommen als fx "pz_event", Karten (!figur, !akte) als fx "hud_card".
  // Nur Anzeige: Alles hier ist gelesen, nichts davon steuert das Spiel.
  const HUD = (() => {
    const MOOD = {
      hungry: ['Hunger', 'Hungry'], thirst: ['Durst', 'Thirst'], tired: ['Müde', 'Tired'], endurance: ['Erschöpft', 'Exhausted'], panic: ['Panik', 'Panic'],
      stress: ['Stress', 'Stress'], bored: ['Langeweile', 'Bored'], unhappy: ['Traurig', 'Unhappy'], bleeding: ['Blutung', 'Bleeding'], wet: ['Nass', 'Wet'],
      has_a_cold: ['Erkältet', 'Cold'], angry: ['Wütend', 'Angry'], injured: ['Verletzt', 'Injured'], pain: ['Schmerz', 'Pain'], heavy_load: ['Schwer beladen', 'Heavy load'],
      drunk: ['Betrunken', 'Drunk'], zombie: ['Infiziert', 'Infected'], hyperthermia: ['Überhitzt', 'Hyperthermia'], hypothermia: ['Unterkühlt', 'Hypothermia'],
      windchill: ['Windkälte', 'Wind chill'], cant_sprint: ['Kann nicht sprinten', 'Can’t sprint'], uncomfortable: ['Unwohl', 'Uncomfortable'], noxious_smell: ['Gestank', 'Noxious smell'],
      sick: ['Übelkeit', 'Sick'], food_eaten: ['Satt', 'Well fed'], dead: ['Tot', 'Dead'],
    };
    const GOOD = new Set(['food_eaten']);
    const PART = {
      Hand_L: ['linke Hand', 'left hand'], Hand_R: ['rechte Hand', 'right hand'], ForeArm_L: ['linker Unterarm', 'left forearm'], ForeArm_R: ['rechter Unterarm', 'right forearm'],
      UpperArm_L: ['linker Oberarm', 'left upper arm'], UpperArm_R: ['rechter Oberarm', 'right upper arm'], Torso_Upper: ['Brust', 'chest'], Torso_Lower: ['Bauch', 'belly'],
      Head: ['Kopf', 'head'], Neck: ['Hals', 'neck'], Groin: ['Leiste', 'groin'], UpperLeg_L: ['linker Oberschenkel', 'left thigh'], UpperLeg_R: ['rechter Oberschenkel', 'right thigh'],
      LowerLeg_L: ['linker Unterschenkel', 'left shin'], LowerLeg_R: ['rechter Unterschenkel', 'right shin'], Foot_L: ['linker Fuß', 'left foot'], Foot_R: ['rechter Fuß', 'right foot'],
    };
    const WOUND = { s: ['Kratzer', 'scratch', 1], c: ['Schnitt', 'cut', 1], d: ['tiefe Wunde', 'deep wound', 2], b: ['Biss', 'bite', 3], k: ['Kugel', 'bullet', 2], g: ['Glas', 'glass', 2], f: ['Bruch', 'fracture', 0], u: ['Verbrennung', 'burn', 2] };
    // Körperfigur von vorn: rechte Körperseite der Figur ist links im Bild
    const SHAPES = [['Head', 'ellipse', 'cx="50" cy="18" rx="11" ry="13"'], ['Neck', 'rect', 'x="45" y="30" width="10" height="7"'], ['Torso_Upper', 'rect', 'x="33" y="37" width="34" height="30" rx="4"'],
      ['Torso_Lower', 'rect', 'x="35" y="67" width="30" height="22"'], ['Groin', 'rect', 'x="37" y="89" width="26" height="12"'], ['UpperArm_R', 'rect', 'x="21" y="38" width="11" height="30" rx="4"'],
      ['UpperArm_L', 'rect', 'x="68" y="38" width="11" height="30" rx="4"'], ['ForeArm_R', 'rect', 'x="17" y="69" width="11" height="28" rx="4"'], ['ForeArm_L', 'rect', 'x="72" y="69" width="11" height="28" rx="4"'],
      ['Hand_R', 'rect', 'x="14" y="98" width="12" height="13" rx="4"'], ['Hand_L', 'rect', 'x="74" y="98" width="12" height="13" rx="4"'], ['UpperLeg_R', 'rect', 'x="37" y="101" width="12" height="44" rx="4"'],
      ['UpperLeg_L', 'rect', 'x="51" y="101" width="12" height="44" rx="4"'], ['LowerLeg_R', 'rect', 'x="38" y="146" width="11" height="46" rx="4"'], ['LowerLeg_L', 'rect', 'x="51" y="146" width="11" height="46" rx="4"'],
      ['Foot_R', 'rect', 'x="34" y="193" width="15" height="9" rx="3"'], ['Foot_L', 'rect', 'x="51" y="193" width="15" height="9" rx="3"']];
    const en = () => (document.documentElement.lang || 'de').startsWith('en');
    const L = (pair) => (Array.isArray(pair) ? pair[en() ? 1 : 0] : pair);
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let data = null, sim = false, cfg = null, momentTimer = null, cardTimer = null, demoOn = false;
    const DEMO = { stats: { hunger: 40 }, moodles: { hungry: 2, panic: 3, wet: 2 }, infected: false, hands: { r: { name: 'Feuerwehraxt', cond: 74 } }, load: { w: 14.2, max: 15 },
      body: [{ p: 'ForeArm_R', w: 'b', bleed: true }, { p: 'Hand_L', w: 's', band: true }, { p: 'LowerLeg_L', w: 'f' }], char: { name: 'Kate Ito', prof: 'Feuerwehrfrau' },
      climate: { air: 9, rain: 70, storm: true }, time: { hour: 21, min: 40, day: 9, month: 7 } };

    function severity(w) { let s = -1; for (const ch of w || '') s = Math.max(s, WOUND[ch]?.[2] ?? 0); return s; }
    function figureSvg(body) {
      const by = Object.fromEntries((body || []).map((b) => [b.p, b]));
      return '<svg viewBox="0 0 100 205" aria-hidden="true">' + SHAPES.map(([p, tag, attr]) => {
        const b = by[p]; const cls = ['bp'];
        if (b) { const s = severity(b.w); if (b.w?.includes('f') && s <= 0) cls.push('wf'); else if (s >= 1) cls.push('w' + Math.min(3, s)); if (b.band) cls.push('band'); }
        return `<${tag} class="${cls.join(' ')}" ${attr}/>`;
      }).join('') + '</svg>';
    }
    function woundList(body) {
      return (body || []).filter((b) => b.w || b.bleed).slice(0, 6).map((b) => {
        const ws = [...(b.w || '')].map((ch) => L(WOUND[ch]) || ch).join(', ');
        const extra = [b.bleed ? (en() ? 'bleeding' : 'blutet') : '', b.band ? (en() ? 'bandaged' : 'verbunden') : '', b.inf ? (en() ? 'infected wound' : 'Wunde entzündet') : ''].filter(Boolean).join(' · ');
        return `<div><b>${esc(L(PART[b.p]) || b.p)}</b>: ${esc(ws || '–')}${extra ? ` <span style="color:var(--dim)">(${esc(extra)})</span>` : ''}</div>`;
      }).join('');
    }
    const bar = (k, v, c) => `<div class="h-row"><span class="h-k mono">${esc(k)}</span><span class="h-bar" style="--c:${c}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span><span class="h-v">${Math.round(v)}</span></div>`;
    const row = (k, v) => `<div class="h-row"><span class="h-k mono">${esc(k)}</span><span>${v}</span></div>`;

    function render() {
      const box = document.getElementById('hud');
      const st = window.__uccState;
      const on = !!(cfg && data && st?.features?.hud !== false);
      box.classList.toggle('on', on);
      if (!on) return;
      const f = cfg.fields, d = data, need = cfg.needLevel;
      const show = (k, important) => f[k] === 'always' || (f[k] === 'need' && important);
      const parts = [];
      const hp = st?.game?.link?.hp ?? 100;
      if (show('hp', hp < 60)) parts.push(bar(en() ? 'Health' : 'Leben', hp, hp < 25 ? '#B3261E' : hp < 60 ? '#d9a400' : '#4F8A3C'));
      const h = d.hands || {};
      const it = h.r || h.l;
      if (it && show('hands', true)) parts.push(row(en() ? 'Hand' : 'Hand', `${esc(it.name)}${h.both ? ' (2H)' : ''}${it.cond != null ? ` · ${it.cond}%` : ''}${it.ammo != null ? ` · ${it.ammo}/${it.maxAmmo ?? '?'}` : ''}`));
      const days = st?.game?.link?.hours != null ? Math.floor(st.game.link.hours / 24) : null;
      if (days != null && show('days', true)) parts.push(row(en() ? 'Survived' : 'Überlebt', `${days} ${en() ? (days === 1 ? 'day' : 'days') : (days === 1 ? 'Tag' : 'Tage')}`));
      if (show('kills', true) && st?.game?.link?.kills != null) parts.push(row('Kills', st.game.link.kills));
      const zn = st?.game?.link?.zombiesNear ?? 0;
      if (show('zombies', zn >= cfg.zombiesNeed)) parts.push(row(en() ? 'Zombies' : 'Zombies', `<b>${zn}</b> ${en() ? 'nearby' : 'in der Nähe'}`));
      const ld = d.load || {};
      if (ld.max && show('load', (d.moodles || {}).heavy_load >= 1 || ld.w > ld.max)) parts.push(bar(en() ? 'Load' : 'Last', (ld.w / ld.max) * 100, ld.w > ld.max ? '#B3261E' : '#7a8b9c'));
      const c = d.climate || {};
      if (show('weather', c.storm || c.rain >= 50 || c.snow >= 30 || (d.moodles || {}).hypothermia >= 2 || (d.moodles || {}).hyperthermia >= 2)) {
        parts.push(row(en() ? 'Weather' : 'Wetter', `${c.air != null ? c.air + ' °C' : ''}${c.storm ? (en() ? ' · thunderstorm' : ' · Gewitter') : c.rain ? (en() ? ' · rain' : ' · Regen') : ''}${c.snow ? (en() ? ' · snow' : ' · Schnee') : ''}${c.fog >= 40 ? (en() ? ' · fog' : ' · Nebel') : ''}`));
      }
      const tm = d.time || {};
      if (show('clock', true) && tm.hour != null) parts.push(row(en() ? 'Time' : 'Uhrzeit', `${String(tm.hour).padStart(2, '0')}:${String(tm.min ?? 0).padStart(2, '0')} · ${tm.day}.${tm.month}.`));
      const moods = Object.entries(d.moodles || {}).filter(([id, lvl]) => MOOD[id] && id !== 'zombie' && id !== 'dead' && (f.moodles === 'always' ? lvl >= 1 : lvl >= need)).sort((a, b) => b[1] - a[1]);
      if (f.moodles !== 'off' && moods.length) parts.push(`<div class="h-moods">${moods.slice(0, 8).map(([id, lvl]) => `<span class="h-mood ${GOOD.has(id) ? 'good' : lvl >= 3 ? 'bad' : ''}">${esc(L(MOOD[id]))}<b>${'●'.repeat(lvl)}</b></span>`).join('')}</div>`);
      if (f.infection !== 'off' && (d.infected || d.fake)) parts.push(`<div class="h-inf${d.infected ? '' : ' fake'}">${d.infected ? (en() ? 'Infected with the zombie virus' : 'Mit dem Zombie-Virus infiziert') : (en() ? 'Fake bite (harmless)' : 'Scheinbiss (harmlos)')}</div>`);
      const hurt = (d.body || []).filter((b) => b.w || b.bleed);
      if (show('wounds', hurt.length > 0) && hurt.length) parts.push(`<div class="h-wounds">${cfg.figure ? figureSvg(d.body) : ''}<div class="h-wl">${woundList(d.body)}</div></div>`);
      box.innerHTML = (sim ? `<span class="h-sim mono">${en() ? 'Simulator' : 'Simulator'}</span>` : '') + (parts.join('') || `<div class="h-row" style="color:var(--dim)">${en() ? 'All good.' : 'Alles in Ordnung.'}</div>`);
    }

    function moment(k, v, bad) {
      if (!cfg?.moments) return;
      const el = document.getElementById('hudMoment');
      el.innerHTML = `<div class="k mono">${esc(k)}</div><div class="v">${esc(v)}</div>`;
      el.classList.toggle('bad', !!bad);
      el.classList.add('show');
      clearTimeout(momentTimer); momentTimer = setTimeout(() => el.classList.remove('show'), (cfg.momentSec || 6) * 1000);
    }

    function onEvent(e) {
      if (!e || window.__uccState?.features?.hud === false) return;
      if (e.k === 'wound' && cfg?.fields.wounds !== 'off') {
        if (e.cc) return; // eigene ChaosCore-Wunde (Kratzer-Effekt, Scheinbiss): das Effekt-Banner zeigt sie schon
        moment(L(WOUND[e.w]) || e.w, L(PART[e.part]) || e.part, e.w === 'b');
      } else if (e.k === 'infected' && cfg?.fields.infection !== 'off') moment(en() ? 'Zombie virus' : 'Zombie-Virus', en() ? 'Infected' : 'Infiziert', true);
      else if (e.k === 'lowhp') moment(en() ? 'Health' : 'Leben', (en() ? 'critical · ' : 'kritisch · ') + e.hp, true);
      else if (e.k === 'moodle' && e.lvl >= 3 && cfg?.fields.moodles !== 'off' && MOOD[e.id]) moment(en() ? 'Condition' : 'Zustand', L(MOOD[e.id]), !GOOD.has(e.id));
    }

    function card(kind, user) {
      if (!cfg?.cards) return;
      const st = window.__uccState || {};
      const d = data || {};
      const fig = st.pz?.figure || {};
      const tr2 = fig.track || {};
      const el = document.getElementById('hudCard');
      const cell = (k, v) => `<div><span>${esc(k)}</span><b>${esc(v ?? '–')}</b></div>`;
      const days = st.game?.link?.hours != null ? (st.game.link.hours / 24).toFixed(1) : '–';
      if (kind === 'figure') {
        const moods = Object.entries(d.moodles || {}).filter(([id]) => MOOD[id]).map(([id, l]) => `${L(MOOD[id])} ${l}`).join(', ');
        el.innerHTML = `<h3>${esc(d.char?.name || (en() ? 'Character' : 'Figur'))}</h3><div class="sub">${esc(d.char?.prof || '')}</div>`
          + `<div class="grid">${cell(en() ? 'Health' : 'Leben', st.game?.link?.hp)}${cell(en() ? 'Days' : 'Tage', days)}${cell('Kills', st.game?.link?.kills)}${cell(en() ? 'Load' : 'Last', d.load?.max ? `${d.load.w}/${d.load.max}` : null)}</div>`
          + (moods ? `<div class="by">${esc(moods)}</div>` : '')
          + ((d.body || []).some((b) => b.w) ? `<div class="h-wounds" style="display:flex;gap:10px;margin-top:8px">${figureSvg(d.body)}<div class="h-wl">${woundList(d.body)}</div></div>` : '');
      } else {
        const km = (m) => (m != null ? (m / 1000).toFixed(1) + ' km' : '–');
        el.innerHTML = `<h3>${en() ? 'Survival file' : 'Überlebensakte'}</h3><div class="sub">${esc(d.char?.name || '')}</div>`
          + `<div class="grid">${cell(en() ? 'Days' : 'Tage', days)}${cell('Kills', st.game?.link?.kills)}${cell(en() ? 'Walked' : 'Gelaufen', km(tr2.walked))}${cell(en() ? 'Driven' : 'Gefahren', km(tr2.driven))}`
          + `${cell(en() ? 'Swings' : 'Schläge', tr2.swings)}${cell(en() ? 'Shots' : 'Schüsse', tr2.shots)}${cell(en() ? 'Hits' : 'Treffer', tr2.hits)}${cell(en() ? 'Bites' : 'Bisse', tr2.bites)}`
          + `${cell(en() ? 'Scratches' : 'Kratzer', tr2.scratches)}${cell(en() ? 'Slept' : 'Geschlafen', tr2.slept != null ? tr2.slept + ' h' : null)}</div>`;
      }
      if (user) el.innerHTML += `<div class="by">${en() ? 'requested by' : 'angefragt von'} ${esc(user)}</div>`;
      el.classList.add('show');
      clearTimeout(cardTimer); cardTimer = setTimeout(() => el.classList.remove('show'), (cfg.cardSec || 12) * 1000);
    }

    return {
      setState(s) {
        cfg = s?.overlay?.hud || null;
        const look = cfg?.look && cfg.look !== 'auto' ? cfg.look : '';
        if (look) document.body.dataset.look = look; else delete document.body.dataset.look;
        render();
      },
      setData(h) { data = h; demoOn = false; sim = !!h?.sim || !!window.__uccState?.sim; render(); },
      // Beispieldaten zum Anordnen (Overlay-Demo): nur solange keine echten Werte da sind
      demo(on) {
        if (on && !data) { data = DEMO; demoOn = true; render(); } else if (!on && demoOn) { data = null; demoOn = false; render(); }
      },
      onEvent, card, figureSvg,
      get data() { return data; },
    };
  })();
