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
    const DEMO = { hp: 48, zombiesNear: 7, stats: { hunger: 46, panic: 72, wetness: 55, pain: 40 }, moodles: { hungry: 2, panic: 3, wet: 2, pain: 2 }, infected: true, hands: { r: { name: 'Feuerwehraxt', cond: 74 } }, load: { w: 14.2, max: 15 },
      body: [{ p: 'ForeArm_R', w: 'b', bleed: true }, { p: 'Hand_L', w: 's', band: true }, { p: 'LowerLeg_L', w: 'f' }], char: { name: 'Kate Ito', prof: 'Feuerwehrfrau' },
      climate: { air: 9, rain: 70, storm: true }, time: { hour: 21, min: 40, day: 9, month: 7 } };

    function severity(w) { let s = -1; for (const ch of w || '') s = Math.max(s, WOUND[ch]?.[2] ?? 0); return s; }
    function figureSvg(body, focus) {
      const by = Object.fromEntries((body || []).map((b) => [b.p, b]));
      return '<svg viewBox="0 0 100 205" aria-hidden="true">' + SHAPES.map(([p, tag, attr]) => {
        const b = by[p]; const cls = ['bp'];
        if (p === focus) cls.push('focus');
        if (b) { const s = severity(b.w); if (b.w?.includes('f') && s <= 0) cls.push('wf'); else if (s >= 1) cls.push('w' + Math.min(3, s)); if (b.band) cls.push('band'); if (b.bleed && !b.band) cls.push('bleed'); }
        return `<${tag} class="${cls.join(' ')}" ${attr}/>`;
      }).join('') + '</svg>';
    }
    function woundList(body, max = 3) {
      return (body || []).filter((b) => b.w || b.bleed).sort((x, y) => severity(y.w) + (y.bleed && !y.band ? 2 : 0) - severity(x.w) - (x.bleed && !x.band ? 2 : 0)).slice(0, max).map((b) => {
        const ws = [...(b.w || '')].map((ch) => L(WOUND[ch]) || ch).join(', ');
        const extra = [b.bleed && !b.band ? (en() ? 'bleeding' : 'blutet') : '', b.band ? (en() ? 'bandaged' : 'verbunden') : '', b.inf ? (en() ? 'infected wound' : 'Wunde entzündet') : ''].filter(Boolean).join(' · ');
        return `<div><b>${esc(L(PART[b.p]) || b.p)}</b>: ${esc(ws || '–')}${extra ? ` <span style="color:var(--dim)">(${esc(extra)})</span>` : ''}</div>`;
      }).join('');
    }
    // Röntgenblick statt Kopie: das Spiel zeigt Moodles schon selbst. Das HUD zeigt, was das Spiel verbirgt
    // (genaue Werte, Körperstelle, Infektion, Waffenzustand) und sortiert nach Gefahr statt nach Liste.
    // Moodle -> zugehöriger Wert in stats (0-100), damit der Chip die echte Zahl zeigt
    const STAT_OF = { hungry: 'hunger', thirst: 'thirst', tired: 'fatigue', panic: 'panic', stress: 'stress', bored: 'boredom', unhappy: 'unhappiness', pain: 'pain', wet: 'wetness', sick: 'sickness', drunk: 'intoxication', uncomfortable: 'discomfort', angry: 'anger' };
    const segs = (lvl) => `<i class="seg">${[1, 2, 3, 4].map((n) => `<b class="${n <= lvl ? 'on' : ''}"></b>`).join('')}</i>`;
    const hpColor = (hp) => (hp < 25 ? '#d8322a' : hp < 60 ? '#d9a400' : '#5d9c47');
    const partName = (p) => L(PART[p]) || p;
    const pad2 = (n) => String(n ?? 0).padStart(2, '0');
    const hpOf = (d, st) => (d?.hp != null ? d.hp : st?.game?.link?.hp ?? 100);
    const zombiesOf = (d, st) => (d?.zombiesNear != null ? d.zombiesNear : st?.game?.link?.zombiesNear ?? 0);

    // Lage-Chips: jeder mit Gefahr (score), Stufe 0-4 und einer Röntgen-Zeile mit dem genauen Wert
    function chips(d, st, f, need, mode) {
      const out = [];
      const want = (k, important) => f[k] === 'always' || (f[k] === 'need' && important);
      if (f.infection !== 'off' && d.infected) out.push({ score: 100, lvl: 4, bad: true, k: en() ? 'Infected' : 'Infiziert', v: en() ? 'zombie virus' : 'Zombie-Virus' });
      else if (f.infection !== 'off' && d.fake) out.push({ score: 30, lvl: 1, warn: true, k: en() ? 'Fake bite' : 'Scheinbiss', v: en() ? 'harmless' : 'harmlos' });
      const bleeding = (d.body || []).filter((b) => b.bleed && !b.band);
      if (f.wounds !== 'off' && bleeding.length) out.push({ score: 90, lvl: Math.min(4, 1 + bleeding.length), bad: true, k: en() ? 'Bleeding' : 'Blutet', v: bleeding.slice(0, 2).map((b) => partName(b.p)).join(', ') });
      const m = d.moodles || {}, stats = d.stats || {};
      if (f.moodles !== 'off') for (const [id, lvl] of Object.entries(m)) {
        if (!MOOD[id] || id === 'zombie' || id === 'dead' || id === 'bleeding' || id === 'heavy_load') continue;
        if (mode !== 'all' && f.moodles !== 'always' && lvl < need) continue;
        const sv = STAT_OF[id] && stats[STAT_OF[id]] != null ? `${Math.round(stats[STAT_OF[id]])} %` : (id === 'hypothermia' || id === 'hyperthermia') && stats.temperature != null ? `${Number(stats.temperature).toFixed(1)} °C` : id === 'endurance' && stats.endurance != null ? `${Math.round(stats.endurance)} %` : '';
        out.push({ score: GOOD.has(id) ? 1 : lvl * 15 + (id === 'panic' || id === 'pain' ? 4 : 0), lvl, bad: !GOOD.has(id) && lvl >= 3, good: GOOD.has(id), k: L(MOOD[id]), v: sv });
      }
      const zn = zombiesOf(d, st);
      if (want('zombies', zn >= cfg.zombiesNeed) && zn > 0) out.push({ score: 35 + Math.min(40, zn * 2), lvl: zn >= 40 ? 4 : zn >= 20 ? 3 : zn >= 10 ? 2 : 1, bad: zn >= 20, k: 'Zombies', v: en() ? `${zn} nearby` : `${zn} in der Nähe` });
      const ld = d.load || {};
      if (ld.max && want('load', m.heavy_load >= 1 || ld.w > ld.max)) { const over = ld.w > ld.max; out.push({ score: over ? 50 : 10, lvl: Math.min(4, m.heavy_load || (over ? 2 : 0)), bad: over, k: over ? (en() ? 'Overloaded' : 'Überladen') : (en() ? 'Load' : 'Last'), v: `${Number(ld.w).toFixed(1)} / ${ld.max}` }); }
      const c = d.climate || {};
      if (want('weather', c.storm || c.rain >= 50 || c.snow >= 30 || m.hypothermia >= 2 || m.hyperthermia >= 2)) {
        const w = [c.storm ? (en() ? 'thunderstorm' : 'Gewitter') : c.rain >= 20 ? (en() ? 'rain' : 'Regen') : '', c.snow >= 20 ? (en() ? 'snow' : 'Schnee') : '', c.fog >= 40 ? (en() ? 'fog' : 'Nebel') : ''].filter(Boolean).join(', ');
        out.push({ score: c.storm ? 25 : 15, lvl: c.storm ? 2 : 1, k: en() ? 'Weather' : 'Wetter', v: `${c.air != null ? Math.round(c.air) + ' °C' : ''}${w ? ' · ' + w : ''}` });
      }
      return out.sort((x, y) => y.score - x.score);
    }
    const chipHtml = (c) => `<span class="h-chip${c.bad ? ' bad' : c.warn ? ' warn' : c.good ? ' good' : ''}"><span class="ck">${esc(c.k)}</span>${c.lvl ? segs(c.lvl) : ''}${c.v ? `<span class="cv">${esc(c.v)}</span>` : ''}</span>`;

    function render() {
      const box = document.getElementById('hud');
      const st = window.__uccState;
      const on = !!(cfg && data && st?.features?.hud !== false);
      box.classList.toggle('on', on);
      if (!on) return;
      const f = cfg.fields, d = data, need = cfg.needLevel;
      const show = (k, important) => f[k] === 'always' || (f[k] === 'need' && important);
      const hp = hpOf(d, st);
      // Kopfzeile: wer, wann, wie lange, Leben als Zahl (immer klein, das Spiel zeigt Leben nur versteckt)
      const tm = d.time || {};
      const hours = d.hours ?? st?.game?.link?.hours;
      const kills = d.kills ?? st?.game?.link?.kills;
      const days = hours != null ? Math.floor(hours / 24) : null;
      const meta = [show('days', true) && days != null ? (en() ? `day ${days + 1}` : `Tag ${days + 1}`) : '', show('clock', true) && tm.hour != null ? `${pad2(tm.hour)}:${pad2(tm.min)}` : '', show('kills', true) && kills != null ? `${kills} Kills` : ''].filter(Boolean).join(' · ');
      const head = `<div class="h-head"><div class="h-who"><b>${esc(d.char?.name || (en() ? 'Survivor' : 'Überlebende/r'))}</b>${meta ? `<span class="mono">${esc(meta)}</span>` : ''}</div>`
        + (show('hp', hp < 60) ? `<div class="h-hp" style="--c:${hpColor(hp)}"><span class="mono">${en() ? 'HEALTH' : 'LEBEN'}</span><b>${Math.round(hp)}</b><i><em style="width:${Math.max(0, Math.min(100, hp))}%"></em></i></div>` : '') + '</div>';
      const parts = [head];
      const list = chips(d, st, f, need);
      const max = 4;
      if (list.length) parts.push(`<div class="h-chips">${list.slice(0, max).map(chipHtml).join('')}${list.length > max ? `<span class="h-more mono">+${list.length - max}</span>` : ''}</div>`);
      const h = d.hands || {};
      const it = h.r || h.l;
      if (it && show('hands', it.cond != null && it.cond < 30)) {
        const cond = it.cond != null ? `<i class="h-cond" style="--c:${it.cond < 30 ? '#d8322a' : it.cond < 60 ? '#d9a400' : '#8fa0b0'}"><em style="width:${it.cond}%"></em></i><span class="mono">${it.cond}%</span>` : '';
        parts.push(`<div class="h-hand"><span class="mono h-k">${en() ? 'HAND' : 'HAND'}</span><span class="h-it">${esc(it.name)}${h.both ? ' (2H)' : ''}</span>${cond}${it.ammo != null ? `<span class="mono">${it.ammo}/${it.maxAmmo ?? '?'}</span>` : ''}</div>`);
      }
      const hurt = (d.body || []).filter((b) => b.w || b.bleed);
      if (show('wounds', hurt.length > 0) && hurt.length) parts.push(`<div class="h-wounds">${cfg.figure ? figureSvg(d.body) : ''}<div class="h-wl">${woundList(d.body)}</div></div>`);
      if (parts.length === 1) parts.push(`<div class="h-ok">${en() ? 'All good. Nothing urgent.' : 'Alles ruhig. Nichts Dringendes.'}</div>`);
      box.innerHTML = (sim ? `<span class="h-sim mono">${en() ? 'SIMULATOR' : 'SIMULATOR'}</span>` : '') + parts.join('');
      if (data && !demoOn) remember(hp);
    }

    // Lebenskurve für !akte: ein Punkt je Minute, höchstens 3 Stunden, nur im Speicher des Overlays
    const curve = [];
    function remember(hp) {
      const now = Date.now();
      const last = curve[curve.length - 1];
      if (last && now - last.t < 60000) { last.hp = Math.min(last.hp, hp); return; }
      curve.push({ t: now, hp }); if (curve.length > 180) curve.shift();
    }
    function curveSvg(pts) {
      if (pts.length < 2) return '';
      const w = 320, h = 54, n = pts.length - 1;
      const xy = pts.map((p, i) => `${((i / n) * w).toFixed(1)},${(h - (p.hp / 100) * h).toFixed(1)}`).join(' ');
      return `<svg class="h-curve" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="${w}" y1="${h * 0.75}" y2="${h * 0.75}"/><polyline points="${xy}"/></svg>`;
    }

    // Moment: kurze große Einblendung. Bei einer Wunde mit großer Figur und Körperstelle, damit Zuschauer
    // sofort sehen, was passiert ist und wo.
    function moment(k, v, bad, opts = {}) {
      if (!cfg?.moments) return;
      const el = document.getElementById('hudMoment');
      const fig = opts.part && cfg.figure ? `<div class="m-fig">${figureSvg([...(data?.body || []).filter((b) => b.p !== opts.part), { p: opts.part, w: opts.w || 'b', bleed: true }], opts.part)}</div>` : '';
      el.innerHTML = `${fig}<div class="m-txt"><div class="k mono">${esc(k)}</div><div class="v">${esc(v)}</div>${opts.why ? `<div class="why">${esc(opts.why)}</div>` : ''}</div>`;
      el.classList.toggle('bad', !!bad);
      el.classList.toggle('has-fig', !!fig);
      el.classList.add('show');
      clearTimeout(momentTimer); momentTimer = setTimeout(() => el.classList.remove('show'), (cfg.momentSec || 6) * 1000);
    }

    function onEvent(e) {
      if (!e || window.__uccState?.features?.hud === false) return;
      const st = window.__uccState;
      if (e.k === 'wound' && cfg?.fields.wounds !== 'off') {
        if (e.cc) return; // eigene ChaosCore-Wunde (Kratzer-Effekt, Scheinbiss): das Effekt-Banner zeigt sie schon
        const zn = zombiesOf(data, st);
        const why = zn > 0 ? (en() ? `${zn} zombies nearby` : `${zn} Zombies in der Nähe`) : '';
        moment(L(WOUND[e.w]) || e.w, partName(e.part), e.w === 'b' || e.w === 'd', { part: e.part, w: e.w, why });
      } else if (e.k === 'infected' && cfg?.fields.infection !== 'off') moment(en() ? 'Zombie virus' : 'Zombie-Virus', en() ? 'Infected' : 'Infiziert', true, { why: en() ? 'no cure in this game' : 'dagegen gibt es kein Mittel' });
      else if (e.k === 'lowhp') moment(en() ? 'Health' : 'Leben', (en() ? 'critical · ' : 'kritisch · ') + Math.round(Number(e.hp) || 0), true);
      else if (e.k === 'moodle' && e.lvl >= 3 && cfg?.fields.moodles !== 'off' && MOOD[e.id]) moment(en() ? 'Condition' : 'Zustand', L(MOOD[e.id]), !GOOD.has(e.id));
    }

    function card(kind, user) {
      if (!cfg?.cards) return;
      const st = window.__uccState || {};
      const d = data || {};
      const fig = st.pz?.figure || {};
      const tr2 = (!sim && fig.track) || d.track || fig.track || {};
      const hpNow = hpOf(d, st), kills = d.kills ?? st.game?.link?.kills, hours = d.hours ?? st.game?.link?.hours;
      const el = document.getElementById('hudCard');
      const cell = (k, v) => `<div><span>${esc(k)}</span><b>${esc(v ?? '–')}</b></div>`;
      const days = hours != null ? (hours / 24).toFixed(1) : '–';
      if (kind === 'figure') {
        const moods = Object.entries(d.moodles || {}).filter(([id]) => MOOD[id]).map(([id, l]) => `${L(MOOD[id])} ${l}`).join(', ');
        el.innerHTML = `<h3>${esc(d.char?.name || (en() ? 'Character' : 'Figur'))}</h3><div class="sub">${esc(d.char?.prof || '')}</div>`
          + `<div class="grid">${cell(en() ? 'Health' : 'Leben', Math.round(hpNow))}${cell(en() ? 'Days' : 'Tage', days)}${cell('Kills', kills)}${cell(en() ? 'Load' : 'Last', d.load?.max ? `${d.load.w}/${d.load.max}` : null)}</div>`
          + (moods ? `<div class="by">${esc(moods)}</div>` : '')
          + ((d.body || []).some((b) => b.w) ? `<div class="h-wounds" style="display:flex;gap:10px;margin-top:8px">${figureSvg(d.body)}<div class="h-wl">${woundList(d.body, 6)}</div></div>` : '');
      } else {
        const km = (m) => (m != null ? (m / 1000).toFixed(1) + ' km' : '–');
        el.innerHTML = `<h3>${en() ? 'Survival file' : 'Überlebensakte'}</h3><div class="sub">${esc(d.char?.name || '')}</div>`
          + `<div class="grid">${cell(en() ? 'Days' : 'Tage', days)}${cell('Kills', kills)}${cell(en() ? 'Walked' : 'Gelaufen', km(tr2.walked))}${cell(en() ? 'Driven' : 'Gefahren', km(tr2.driven))}`
          + `${cell(en() ? 'Swings' : 'Schläge', tr2.swings)}${cell(en() ? 'Shots' : 'Schüsse', tr2.shots)}${cell(en() ? 'Hits' : 'Treffer', tr2.hits)}${cell(en() ? 'Bites' : 'Bisse', tr2.bites)}`
          + `${cell(en() ? 'Scratches' : 'Kratzer', tr2.scratches)}${cell(en() ? 'Slept' : 'Geschlafen', tr2.slept != null ? tr2.slept + ' h' : null)}</div>`
          + (curve.length > 1 ? `<div class="sub" style="margin:10px 0 2px">${en() ? 'Health, last' : 'Leben, letzte'} ${Math.max(1, Math.round((Date.now() - curve[0].t) / 60000))} ${en() ? 'min' : 'Min.'}</div>${curveSvg(curve)}` : '');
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
