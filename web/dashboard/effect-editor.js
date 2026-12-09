// Dashboard - Effekt-Editor (Baukasten).
// Wird beim Ausliefern in dashboard.html eingesetzt (siehe src/web-pages.js): alle Teile laufen
// zusammen in EINEM Skript, in dieser Reihenfolge.
// ---------- Effekt-Editor (Baukasten) ----------
// Ein Fenster für alles: neuen Effekt bauen, vorhandenen bearbeiten, mitgelieferte ansehen.
// Der Satz unter dem Ablauf erklärt in Klartext, was passiert - so lernt man beim Bauen.
const fx = (() => {
  let S = null; // letzter Status
  let st = null; // { kind, a, blocks, dirty, special }
  let previewTimer = null;
  const isEn = () => document.documentElement.lang === 'en';
  const modeDef = (id) => (S?.builder?.modes || []).find((m) => m.id === id);
  const modeLabel = (m) => (isEn() ? (m.label_en || m.label) : m.label);
  const msg = (t, bad) => { $('fxMsg').textContent = t || ''; $('fxMsg').style.color = bad ? 'var(--bad)' : ''; };
  const keyOptions = (sel) => {
    const keySet = new Set(S.builder.keys);
    const groups = KEY_GROUPS.map((g) => el('optgroup', { label: tr(g.label, g.fallback) },
      ...g.keys.filter((k) => keySet.has(k)).map((k) => el('option', { value: k }, keyLabel(k)))));
    sel.replaceChildren(...groups);
  };
  const newBlock = (mode) => {
    const b = { mode };
    if (modeDef(mode)?.needsKey) b.key = mode === 'swap' ? 'forward' : 'jump';
    if (mode === 'swap') b.key2 = 'back';
    if (mode === 'spam') { b.key = 'jump'; b.intervalMs = 150; }
    if (mode === 'original') { b.from = S.builder.sources[0]?.id; b.scale = 1; }
    b.ms = mode === 'pause' ? 2000 : 5000;
    return b;
  };
  function changed() { st.dirty = true; paintBlocks(); schedulePreview(); }
  function paintBlocks() {
    const list = st.blocks;
    $('fxBlocks').replaceChildren(...list.map((b, i) => {
      const m = modeDef(b.mode) || { label: b.mode };
      const last = i === list.length - 1;
      const up = el('button', { type: 'button', title: tr('dash.fxUp', 'nach oben'), disabled: i === 0 ? '' : null }, '↑');
      up.onclick = () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; changed(); };
      const down = el('button', { type: 'button', title: tr('dash.fxDown', 'nach unten'), disabled: last ? '' : null }, '↓');
      down.onclick = () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; changed(); };
      const rm = el('button', { type: 'button', title: tr('dash.fxRemove', 'Baustein entfernen') }, '✕');
      rm.onclick = () => { list.splice(i, 1); changed(); };
      const fields = [];
      if (m.needsKey) {
        const k = el('select', { class: 'ss-input', 'aria-label': tr('dash.key', 'Taste') }); keyOptions(k); k.value = b.key;
        k.onchange = () => { b.key = k.value; changed(); };
        fields.push(el('div', {}, el('label', { class: 'muted' }, b.mode === 'swap' ? tr('dash.fxKeyA', 'Taste A') : tr('dash.key', 'Taste')), k));
      }
      if (b.mode === 'swap') {
        const k2 = el('select', { class: 'ss-input', 'aria-label': tr('dash.fxKeyB', 'Taste B') }); keyOptions(k2); k2.value = b.key2;
        k2.onchange = () => { b.key2 = k2.value; changed(); };
        fields.push(el('div', {}, el('label', { class: 'muted' }, tr('dash.fxKeyB', 'Taste B')), k2));
      }
      if (b.mode === 'original') {
        const src = el('select', { class: 'ss-input' }, ...S.builder.sources.map((x) => el('option', { value: x.id }, x.title)));
        src.value = b.from; src.onchange = () => { b.from = src.value; changed(); };
        const sc = el('input', { class: 'ss-input', type: 'number', min: '25', max: '300', step: '25', value: String(Math.round((b.scale || 1) * 100)) });
        sc.onchange = () => { b.scale = Math.min(3, Math.max(0.25, Number(sc.value) / 100 || 1)); changed(); };
        fields.push(el('div', {}, el('label', { class: 'muted' }, tr('dash.fxSource', 'Effekt')), src), el('div', {}, el('label', { class: 'muted' }, tr('dash.fxScale', 'Länge in %')), sc));
      } else {
        if (!b.round) {
          const ms = el('input', { class: 'ss-input', type: 'number', min: '0.5', max: '60', step: '0.5', value: String((b.ms ?? 5000) / 1000) });
          ms.onchange = () => { b.ms = Math.round(Math.min(60, Math.max(0.5, Number(ms.value) || 5)) * 1000); changed(); };
          fields.push(el('div', {}, el('label', { class: 'muted' }, tr('dash.duration', 'Dauer (Sek.)')), ms));
        }
        if (b.mode === 'spam') {
          const iv = el('input', { class: 'ss-input', type: 'number', min: '80', max: '2000', step: '10', value: String(b.intervalMs ?? 150) });
          iv.onchange = () => { b.intervalMs = Number(iv.value) || 150; changed(); };
          fields.push(el('div', {}, el('label', { class: 'muted' }, tr('dash.interval', 'Abstand (ms)')), iv));
        }
        if (m.canRound && last && $('fxOrder').value === 'all') {
          const rc = el('input', { type: 'checkbox' }); rc.checked = !!b.round;
          rc.onchange = () => { b.round = rc.checked; changed(); };
          fields.push(el('div', { style: 'display:flex;align-items:flex-end' }, el('label', { style: 'display:flex;gap:6px;align-items:center' }, rc, tr('dash.fxRound', 'bis Rundenende'))));
        } else if (b.round) b.round = false;
      }
      return el('div', { class: 'fx-block' },
        el('div', { class: 'fx-block-top' }, el('span', { class: 'muted' }, `${i + 1}.`), el('b', {}, modeLabel(m)), up, down, rm),
        fields.length ? el('div', { class: 'fx-row' }, ...fields) : el('div', { class: 'muted' }, m.desc || ''));
    }));
    const max = S.builder.maxSteps || 8;
    [...$('fxPalette').children].forEach((btn) => { btn.disabled = list.length >= max; });
    $('fxRepeatWrap').style.display = $('fxOrder').value === 'all' ? '' : 'none';
  }
  const specOf = () => ({ blocks: st.blocks, order: $('fxOrder').value, repeat: Number($('fxRepeat').value) || 1 });
  const selfRef = () => (st.a ? { id: st.a.id, kind: st.kind } : null);
  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      if (st.special) return;
      if (!st.blocks.length) { $('fxSentence').textContent = tr('dash.fxEmpty', 'Noch kein Baustein - ohne Ablauf gibt es nur eine Einblendung im Overlay.'); $('fxSentence').classList.remove('bad'); return; }
      try {
        const r = await api('builder/preview', { builder: specOf(), self: selfRef() });
        $('fxSentence').classList.toggle('bad', !r.ok);
        if (!r.ok) { $('fxSentence').textContent = r.error; return; }
        const dur = r.untilStop ? tr('dash.fxUntilRound', 'bis Rundenende') : tr('dash.fxDur', 'Dauer etwa {s} s').replace('{s}', Math.round(r.ms / 100) / 10);
        $('fxSentence').textContent = `${r.text} (${dur})`;
      } catch (e) { $('fxSentence').textContent = e.message; }
    }, 250);
  }
  // ---- Mod-Spiele (Project Zomboid): Baukasten ----
  // Form: ein Baustein, Kombi (nacheinander), Zufall (einer wird gezogen, nur Kanalpunkte) oder Schutzengel.
  // Dazu Stärke (ein Regler für alle Werte) und Bedingungen (nachts, draußen, Leben).
  const G_LABELS = {
    items: ['dash.fxGItems', 'Gegenstände (z. B. Base.Axe; mehrere mit Komma, Alternativen mit |)'], count: ['dash.fxGCount', 'Anzahl'],
    name: ['dash.fxGName', 'Name am Gegenstand ({user} = Zuschauer)'], text: ['dash.fxGText', 'Text an der Spielfigur'], stat: ['dash.fxGStat', 'Wert'],
    delta: ['dash.fxGDelta', 'Änderung (-1 bis 1 = Anteil des Bereichs)'], stat2: ['dash.fxGStat2', 'zweiter Wert (optional)'], delta2: ['dash.fxGDelta2', 'Änderung zweiter Wert'],
    good: ['dash.fxGGood', 'als gute Nachricht (grün)'], health: ['dash.fxGHealth', 'Gesundheit +'],
    radius: ['dash.fxGRadius', 'Umkreis (Felder)'], volume: ['dash.fxGVolume', 'Lautstärke'], away: ['dash.fxGAway', 'Lärm entfernt von dir (Felder, 0 = bei dir)'], sound: ['dash.fxGSound', 'Sound im Spiel (Namen, erster bekannter läuft)'],
    minDist: ['dash.fxGMin', 'Abstand min. (Felder)'], maxDist: ['dash.fxGMax', 'Abstand max. (Felder)'], form: ['dash.fxGFormZ', 'Wo'],
    outfit: ['dash.fxGOutfit', 'Kleidung (Outfit, leer = gemischt)'], behind: ['dash.fxGBehind', 'hinter dir erscheinen'], hunt: ['dash.fxGHunt', 'kommen direkt auf dich zu'],
    crawler: ['dash.fxGCrawler', 'Kriecher'], sitting: ['dash.fxGSitting', 'sitzend'],
    waves: ['dash.fxGWaves', 'Wellen'], perWave: ['dash.fxGPerWave', 'Zombies je Welle'], waveSec: ['dash.fxGWaveSec', 'Sekunden zwischen Wellen'],
    hour: ['dash.fxGHour', 'Uhrzeit (0–23,9)'], kind: ['dash.fxGKind', 'Art'], hours: ['dash.fxGHours', 'Dauer (Spielstunden)'], strength: ['dash.fxGStrength', 'Stärke'],
    temp: ['dash.fxGTemp', 'Temperatur (°C)'], seconds: ['dash.fxGSeconds', 'Dauer (Sekunden)'], keep: ['dash.fxGKeep', 'Zustand bleibt (Anteil)'],
    perk: ['dash.fxGPerk', 'Fähigkeit'], amount: ['dash.fxGAmount', 'Erfahrung'], dist: ['dash.fxGDist', 'Entfernung (Felder)'], life: ['dash.fxGLife', 'Brenndauer'],
    cars: ['dash.fxGCars', 'Fahrzeuge (z. B. Base.CarNormal)'], fuel: ['dash.fxGFuel', 'Tank (0–1)'],
  };
  const OPTIONAL_ENUM = new Set(['stat2', 'form']);
  const itemsText = (v) => (Array.isArray(v) ? v.map((alts) => (Array.isArray(alts) ? alts.join('|') : alts)).join(', ') : '');
  // wie itemDisplay (src/games/pz-blocks.js): bekannte Gegenstände mit Namen, sonst aus der Schreibweise abgeleitet
  const itemsReadable = (v) => (Array.isArray(v) ? v.map((alts) => {
    const key = String((Array.isArray(alts) ? alts[0] : alts) || '').replace(/^Base\./, '');
    const known = S.game.itemNames?.[key];
    return known ? known[document.documentElement.lang === 'en' ? 1 : 0] : key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  }).join(', ') : '');
  const itemsParse = (t) => String(t || '').split(',').map((x) => x.split('|').map((y) => y.trim()).filter(Boolean)).filter((x) => x.length);
  const namesParse = (t) => String(t || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 4);
  // Wertefelder eines Bausteins in einen Container zeichnen
  function argFields(game, onChange) {
    const spec = S.game.blocks[game.cmd] || { args: {} };
    return Object.entries(spec.args).map(([k, rule]) => {
      const lbl = el('label', { class: 'muted' }, tr(...(G_LABELS[k] || ['', k])));
      let inp;
      if (Array.isArray(rule) && typeof rule[0] === 'number') {
        inp = el('input', { class: 'ss-input', type: 'number', min: String(rule[0]), max: String(rule[1]), step: rule[1] <= 1 ? '0.05' : '1', value: game.args[k] ?? '' });
        inp.onchange = () => { if (inp.value === '') delete game.args[k]; else game.args[k] = Math.min(rule[1], Math.max(rule[0], Number(inp.value))); onChange(); };
      } else if (Array.isArray(rule)) {
        const opt = OPTIONAL_ENUM.has(k);
        inp = el('select', { class: 'ss-input' }, ...(opt ? [el('option', { value: '' }, '–')] : []), ...rule.map((v) => el('option', { value: v }, v)));
        inp.value = game.args[k] ?? (opt ? '' : rule[0]);
        if (!opt) game.args[k] = inp.value;
        inp.onchange = () => { if (inp.value) game.args[k] = inp.value; else delete game.args[k]; onChange(); };
      } else if (rule === 'bool') {
        inp = el('input', { type: 'checkbox' }); inp.checked = game.args[k] ?? (k === 'behind' || k === 'hunt');
        inp.onchange = () => { game.args[k] = inp.checked; onChange(); };
        return el('div', { style: 'display:flex;align-items:flex-end' }, el('label', { style: 'display:flex;gap:6px;align-items:center' }, inp, lbl.textContent));
      } else if (rule === 'items') {
        inp = el('input', { class: 'ss-input', maxlength: '300', value: itemsText(game.args[k]), placeholder: 'Base.Axe, Base.Bandage' });
        inp.onchange = () => { game.args[k] = itemsParse(inp.value); onChange(); };
      } else if (rule === 'lines') {
        // Texte, einer pro Zeile (z. B. Tipps oder Rufe der Figur)
        inp = el('textarea', { class: 'ss-input', rows: '3', maxlength: '1000', placeholder: tr('dash.fxLinesHint', 'Ein Text pro Zeile') });
        inp.value = (game.args[k] || []).join('\n');
        inp.onchange = () => { const v = inp.value.split('\n').map((t) => t.trim().slice(0, 80)).filter(Boolean).slice(0, 12); if (v.length) game.args[k] = v; else delete game.args[k]; onChange(); };
      } else if (rule === 'names') {
        inp = el('input', { class: 'ss-input', maxlength: '170', value: (game.args[k] || []).join(', '), placeholder: 'breakdoor, CarAlarm' });
        inp.onchange = () => { const v = namesParse(inp.value); if (v.length) game.args[k] = v; else delete game.args[k]; onChange(); };
      } else {
        inp = el('input', { class: 'ss-input', maxlength: String(rule.slice(4)), value: game.args[k] ?? '' });
        inp.onchange = () => { if (inp.value.trim()) game.args[k] = inp.value.trim(); else delete game.args[k]; onChange(); };
      }
      return el('div', {}, lbl, inp);
    });
  }
  const blockSelect = (cmd, onPick) => {
    const sel = el('select', { class: 'ss-input' }, ...Object.entries(S.game.blocks).filter(([, b]) => !b.hardcore || st.kind === 'bits').map(([id, b]) => el('option', { value: id }, b.label)));
    sel.value = cmd; sel.onchange = () => onPick(sel.value); return sel;
  };
  // Wenn-dann je Schritt (ab Schritt 2): eine Bedingung, geprüft wenn der Schritt dran ist; sonst ein anderer Baustein oder nichts
  const IF_KINDS = [['', 'dash.ifNone', 'immer'], ['night', 'dash.ifNight', 'wenn es Nacht ist'], ['day', 'dash.ifDay', 'wenn es Tag ist'], ['outside', 'dash.ifOutside', 'wenn die Figur draußen ist'], ['inside', 'dash.ifInside', 'wenn die Figur drinnen ist'],
    ['minHp', 'dash.ifMinHp', 'wenn Leben mindestens …'], ['maxHp', 'dash.ifMaxHp', 'wenn Leben höchstens …'], ['minZombies', 'dash.ifMinZ', 'wenn mindestens … Zombies nah'], ['maxZombies', 'dash.ifMaxZ', 'wenn höchstens … Zombies nah']];
  const IF_DEF = { minHp: 50, maxHp: 30, minZombies: 5, maxZombies: 3 };
  function ifBox(stp) {
    const key = Object.keys(stp.if || {})[0] || '';
    const kind = el('select', { class: 'ss-input' }, ...IF_KINDS.map(([v, k, d]) => el('option', { value: v }, tr(k, d))));
    kind.value = key;
    const num = el('input', { class: 'ss-input', type: 'number', min: '0', max: key.endsWith('Zombies') ? '500' : '100', step: '1', style: 'width:80px', value: String(stp.if?.[key] ?? IF_DEF[key] ?? '') });
    num.hidden = !(key in IF_DEF);
    kind.onchange = () => {
      const v = kind.value;
      if (!v) { delete stp.if; delete stp.else; } else stp.if = { [v]: v in IF_DEF ? IF_DEF[v] : true };
      st.dirty = true; paintGame();
    };
    num.onchange = () => { const max = key.endsWith('Zombies') ? 500 : 100; stp.if = { [key]: Math.min(max, Math.max(0, Math.round(Number(num.value) || 0))) }; gChanged(); };
    const parts = [el('div', { class: 'fx-if-row' }, el('label', { class: 'muted' }, tr('dash.ifLabel', 'Wenn-dann')), kind, num)];
    if (key) {
      const elseSel = el('select', { class: 'ss-input' }, el('option', { value: '' }, tr('dash.ifElseNone', 'sonst: Schritt fällt aus')),
        ...Object.entries(S.game.blocks).filter(([, b]) => !b.hardcore).map(([id, b]) => el('option', { value: id }, tr('dash.ifElsePrefix', 'sonst:') + ' ' + b.label)));
      elseSel.value = stp.else?.game?.cmd || '';
      elseSel.onchange = () => { if (elseSel.value) stp.else = { game: { cmd: elseSel.value, args: {} } }; else delete stp.else; st.dirty = true; paintGame(); };
      parts.push(el('div', { class: 'fx-if-row' }, elseSel));
      if (stp.else) parts.push(el('div', { class: 'fx-row' }, ...argFields(stp.else.game, gChanged)));
      parts.push(el('small', { class: 'muted' }, tr('dash.ifHint', 'Geprüft, wenn der Schritt dran ist. Fehlt ein Wert (Mod getrennt, Wert nicht lesbar), gilt „nicht erfüllt“.')));
    }
    return el('div', { class: 'fx-if' }, ...parts);
  }
  function paintGame() {
    const m = st.mod;
    $('fxGForm').value = m.form;
    $('fxGStrength').value = m.strength || 'normal';
    $('fxGPoolOpt').disabled = st.kind === 'bits'; // Bits wählen nie zufällig
    $('fxGSingle').hidden = m.form !== 'single';
    $('fxGStepsBox').hidden = m.form !== 'combo' && m.form !== 'pool';
    $('fxGShield').hidden = m.form !== 'shield';
    if (m.form === 'single') {
      const g = m.steps[0].game;
      $('fxGCmd').replaceChildren(...Array.from(blockSelect(g.cmd, () => {}).children));
      $('fxGCmd').value = g.cmd;
      $('fxGArgs').replaceChildren(...argFields(g, gChanged));
    } else if (m.form !== 'shield') {
      $('fxGSteps').replaceChildren(...m.steps.map((stp, i) => {
        const rm = el('button', { type: 'button', title: tr('dash.fxRemove', 'Baustein entfernen') }, '✕');
        rm.onclick = () => { if (m.steps.length > 2) { m.steps.splice(i, 1); st.dirty = true; paintGame(); } };
        const extra = m.form === 'combo'
          ? (() => { const w = el('input', { class: 'ss-input', type: 'number', min: '0', max: '120', step: '1', value: String(Math.round((stp.waitMs || 0) / 1000)) }); w.onchange = () => { stp.waitMs = Math.min(120, Math.max(0, Number(w.value) || 0)) * 1000; gChanged(); }; return el('div', {}, el('label', { class: 'muted' }, tr('dash.fxGWait', 'Warten davor (Sek.)')), w); })()
          : (() => { const w = el('input', { class: 'ss-input', type: 'number', min: '1', max: '100', step: '1', value: String(stp.weight || 10) }); stp.weight = stp.weight || 10; w.onchange = () => { stp.weight = Math.min(100, Math.max(1, Number(w.value) || 10)); gChanged(); }; return el('div', {}, el('label', { class: 'muted' }, tr('dash.fxGWeight', 'Gewicht')), w); })();
        const label = el('input', { class: 'ss-input', maxlength: '40', value: stp.label || '', placeholder: tr('dash.fxGLabel', 'Name (optional)') });
        label.onchange = () => { if (label.value.trim()) stp.label = label.value.trim(); else delete stp.label; gChanged(); };
        const sel = blockSelect(stp.game.cmd, (cmd) => { stp.game = { cmd, args: {} }; st.dirty = true; paintGame(); });
        return el('div', { class: 'fx-block' },
          el('div', { class: 'fx-block-top' }, el('span', { class: 'muted' }, `${i + 1}.`), sel, rm),
          el('div', { class: 'fx-row' }, el('div', {}, el('label', { class: 'muted' }, tr('dash.fxGLabelL', 'Name')), label), extra, ...argFields(stp.game, gChanged)),
          m.form === 'combo' && i > 0 ? ifBox(stp) : '');
      }));
      $('fxGAddStep').disabled = m.steps.length >= (m.form === 'combo' ? 5 : 8);
    } else {
      $('fxGShieldMin').value = String(m.shieldMin || 5);
    }
    const w = m.when || {};
    $('fxGWNight').checked = !!w.night; $('fxGWDay').checked = !!w.day; $('fxGWOut').checked = !!w.outside; $('fxGWIn').checked = !!w.inside;
    $('fxGWHp').value = w.minHp ?? '';
    gChanged(false);
  }
  // Risikoklasse wie in src/games/pz-effects.js (effectRisk): das Schlimmste aller Bausteine zählt
  function paintRisk(m) {
    const t = S.game.risk, box = $('fxGRisk'), row = $('fxGRiskRow');
    if (!box) return;
    if (!t || m.form === 'shield' || !m.steps.length) { row.hidden = true; return; }
    const order = ['harmless', 'expires', 'lasting', 'critical'];
    let worst = 0, undo = true;
    for (const x of m.steps.flatMap((y) => (y.else ? [y, y.else] : [y]))) {
      const cmd = x.game?.cmd, kind = x.game?.args?.kind, nu = t.noUndo[cmd];
      worst = Math.max(worst, order.indexOf(t.kind[cmd]?.[kind] || t.block[cmd] || 'expires'));
      if (nu === true || (nu && nu[kind])) undo = false;
    }
    const r = { risk: order[worst], undo };
    row.hidden = false;
    box.className = `risk risk-${r.risk}`;
    box.textContent = riskLabel(r.risk);
    box.title = riskHint(r);
  }
  // Zeitleiste einer Kombi: wann welcher Schritt dran ist (Wartezeiten addiert), mit Wenn-dann
  function timeline(steps) {
    let t = 0;
    const name = (g) => S.game.blocks[g.cmd]?.label || g.cmd;
    const ifText = (c) => { const k = Object.keys(c || {})[0]; const d = IF_KINDS.find((x) => x[0] === k); return d ? tr(d[1], d[2]).replace('…', String(c[k])) : ''; };
    return steps.map((x, i) => {
      if (i > 0) t += Math.round((x.waitMs || 0) / 1000);
      const main = `${x.label || name(x.game)}`;
      const cond = i > 0 && x.if ? ` (${ifText(x.if)}${x.else ? `, ${tr('dash.ifElsePrefix', 'sonst:')} ${name(x.else.game)}` : ''})` : '';
      return `${t} s: ${main}${cond}`;
    }).join(' → ');
  }
  function gChanged(mark = true) {
    if (mark) st.dirty = true;
    const m = st.mod;
    paintRisk(m);
    if (m.form !== 'single') { $('fxGSentence').textContent = m.form === 'shield' ? tr('dash.fxGsShield', 'Der nächste Chaos-Effekt in {m} Min. prallt ab.').replace('{m}', m.shieldMin || 5) : m.form === 'combo' ? timeline(m.steps) : m.steps.map((x, i) => `${i + 1}. ${x.label || S.game.blocks[x.game.cmd]?.label || x.game.cmd}`).join(' | '); return; }
    // Klartext wie auf der Effekt-Karte (lokal, ohne Balance-Werte)
    const g = m.steps[0].game, a = g.args;
    const sentence = {
      give: () => tr('dash.fxGsGive', 'Schenkt {n}× {items}.').replace('{n}', a.count || 1).replace('{items}', itemsReadable(a.items) || '…'),
      stat: () => tr('dash.fxGsStat', '{stat} ändert sich um {p} (Skala 0–100).').replace('{stat}', a.stat || '…').replace('{p}', Math.round((a.delta || 0) * 100)),
      heal: () => tr('dash.fxGsHeal', 'Stoppt Blutungen, etwas Gesundheit, weniger Schmerz. Heilt keine Infektion.'),
      injury: () => tr('dash.fxGsInjury', 'Leichter Kratzer an Arm oder Bein, nie infiziert.'),
      noise: () => tr('dash.fxGsNoise', 'Lauter Lärm (Umkreis {r} Felder) lockt Zombies an.').replace('{r}', a.radius || 25),
      zombies: () => tr('dash.fxGsZombies', '{n} Zombies erscheinen {where}, {a}–{b} Felder entfernt.').replace('{n}', a.count || 3).replace('{where}', a.behind === false ? tr('dash.fxGsAround', 'um dich herum') : tr('dash.fxGsBehind', 'hinter dir')).replace('{a}', a.minDist || 14).replace('{b}', a.maxDist || 22),
      message: () => tr('dash.fxGsMessage', 'Zeigt „{t}“ an deiner Spielfigur.').replace('{t}', a.text || '…'),
      last_chance: () => tr('dash.fxGsLc', 'Panik, dann {w} Wellen à {p} Zombies alle {s} s.').replace('{w}', a.waves || 3).replace('{p}', a.perWave || 4).replace('{s}', a.waveSec || 20),
      time: () => tr('dash.fxGsTime', 'Die Uhr springt auf {h} Uhr.').replace('{h}', a.hour ?? 0),
    }[g.cmd];
    $('fxGSentence').textContent = sentence ? sentence() : (S.game.blocks[g.cmd]?.label || '');
  }
  function openGame(a) {
    const blocks = S.game.blocks;
    const md = a?.mod || {};
    const m = { strength: md.strength || 'normal', when: md.when ? { ...md.when } : {}, durationMs: md.durationMs ?? a?.game?.durationMs ?? 3000 };
    if (md.combo) Object.assign(m, { form: 'combo', steps: structuredClone(md.combo) });
    else if (md.pool) Object.assign(m, { form: 'pool', steps: structuredClone(md.pool) });
    else if (md.shield) Object.assign(m, { form: 'shield', steps: [], shieldMin: md.shield.minutes });
    else Object.assign(m, { form: 'single', steps: [{ game: structuredClone(a?.game ? { cmd: a.game.cmd, args: a.game.args } : { cmd: 'message', args: { text: '' } }) }] });
    st.mod = m;
    $('fxGDur').value = String(Math.round(m.durationMs / 1000));
    const first = m.steps[0]?.game?.cmd;
    $('fxGDir').value = a?.direction || (first && blocks[first]?.pressure ? 'harm' : 'help');
    $('fxGGroup').value = a?.groupSet || '';
    // "automatisch" zeigt, wohin der Effekt ohne Handeinordnung fällt (nur bei gespeicherten Effekten bekannt)
    const autoWk = a && !a.groupSet ? a.wk : null;
    $('fxGGroupAuto').textContent = tr('dash.wkAutoOpt', 'automatisch') + (autoWk ? ` (${tr('dash.wk_' + autoWk, autoWk)})` : '');
    paintGame();
  }
  $('fxGCmd').onchange = () => {
    const cmd = $('fxGCmd').value;
    st.mod.steps = [{ game: { cmd, args: {} } }];
    $('fxGDir').value = S.game.blocks[cmd]?.pressure || S.game.blocks[cmd]?.hardcore ? 'harm' : 'help';
    st.dirty = true; paintGame();
  };
  $('fxGForm').onchange = () => {
    const f = $('fxGForm').value;
    const m = st.mod;
    const base = m.steps[0]?.game ? m.steps : [{ game: { cmd: 'message', args: { text: '' } } }];
    if (f === 'single') m.steps = [base[0]];
    else if (f === 'combo' || f === 'pool') { m.steps = base.length >= 2 ? base : [base[0], { game: { cmd: 'message', args: { text: '' } } }]; }
    if (f === 'shield') $('fxGDir').value = 'help';
    m.form = f; st.dirty = true; paintGame();
  };
  $('fxGAddStep').onclick = () => { st.mod.steps.push({ game: { cmd: 'message', args: { text: '' } } }); st.dirty = true; paintGame(); };
  $('fxGStrength').onchange = () => { st.mod.strength = $('fxGStrength').value; st.dirty = true; };
  $('fxGShieldMin').onchange = () => { st.mod.shieldMin = Math.min(30, Math.max(1, Number($('fxGShieldMin').value) || 5)); gChanged(); };
  for (const [id, key] of [['fxGWNight', 'night'], ['fxGWDay', 'day'], ['fxGWOut', 'outside'], ['fxGWIn', 'inside']]) $(id).onchange = () => { if ($(id).checked) st.mod.when[key] = true; else delete st.mod.when[key]; st.dirty = true; };
  $('fxGWHp').onchange = () => { const v = $('fxGWHp').value; if (v === '') delete st.mod.when.minHp; else st.mod.when.minHp = Math.min(100, Math.max(0, Number(v) || 0)); st.dirty = true; };
  $('fxGDur').onchange = () => { st.mod.durationMs = Math.min(600, Math.max(0, Number($('fxGDur').value) || 0)) * 1000; st.dirty = true; };
  $('fxGDir').onchange = () => { st.dirty = true; };
  const cleanArgs = (args) => { const o = {}; for (const [k, v] of Object.entries(args || {})) if (v !== '' && v !== undefined && !(Array.isArray(v) && !v.length)) o[k] = v; return o; };
  // Was an den Server geht: modEffect (Baukasten) + Richtung
  const gamePayload = () => {
    const m = st.mod;
    const e = { strength: m.strength, durationMs: m.durationMs ?? 3000 };
    if (Object.keys(m.when || {}).length) e.when = m.when;
    if (m.form === 'single') e.game = { cmd: m.steps[0].game.cmd, args: cleanArgs(m.steps[0].game.args) };
    else if (m.form === 'shield') e.shield = { minutes: m.shieldMin || 5 };
    else e[m.form] = m.steps.map((x, i) => ({ game: { cmd: x.game.cmd, args: cleanArgs(x.game.args) }, ...(x.label ? { label: x.label } : {}), ...(m.form === 'combo' && x.waitMs ? { waitMs: x.waitMs } : {}), ...(m.form === 'combo' && i > 0 && x.if ? { if: x.if, ...(x.else ? { else: { game: { cmd: x.else.game.cmd, args: cleanArgs(x.else.game.args) } } } : {}) } : {}), ...(m.form === 'pool' ? { weight: x.weight || 10 } : {}) }));
    return { modEffect: e, direction: $('fxGDir').value };
  };

  function open(kind, a) {
    if (!S) return;
    st = { kind, a: a || null, dirty: !a, special: !!a?.special, blocks: [], mod: null };
    const bits = kind === 'bits';
    $('fxHead').textContent = a ? tr('dash.fxEditTitle', 'Effekt bearbeiten') + ` – ${a.title}` : (bits ? tr('dash.fxNewBits', '+ Neue Bits-Stufe').replace('+ ', '') : tr('dash.fxNew', '+ Neuer Effekt').replace('+ ', ''));
    $('fxCostLabel').textContent = bits ? tr('dash.thBits', 'Bits') : tr('dash.thPoints', 'Punkte');
    $('fxCatWrap').style.display = bits ? 'none' : '';
    $('fxCat').replaceChildren(...(S.categories || []).map((c) => el('option', { value: c }, tierLabel(c))));
    $('fxAccess').replaceChildren(...Object.entries(ACCESS_LABELS).map(([v, k]) => el('option', { value: v }, tr(k, v))));
    $('fxName').value = a?.title || ''; $('fxCost').value = a?.cost || (bits ? 500 : 500);
    $('fxCat').value = a?.category || ((S.categories || []).includes('medium') ? 'medium' : (S.categories || [])[0]);
    $('fxPrompt').value = a?.prompt || ''; $('fxFlavor').value = a?.flavor || '';
    $('fxPhase').value = a?.phase || 'live'; $('fxDeath').value = a?.onDeath || 'stop';
    $('fxSound').value = a?.sound || '';
    $('fxColorOn').checked = !!a?.color; $('fxColor').value = a?.color || '#B026FF';
    $('fxCooldown').value = a?.cooldownSec ?? ''; $('fxAccess').value = a?.access || 'everyone';
    const modGame = !!S.game?.blocks && !st.special && (!a || a.game || a.mod);
    $('fxSpecial').hidden = !st.special; $('fxFlowBox').hidden = st.special || modGame; $('fxGameBox').hidden = !modGame;
    // CS2-Regeln (Runde, Tod) gibt es bei Mod-Spielen nicht
    for (const id of ['fxPhase', 'fxDeath']) $(id).parentElement.hidden = modGame;
    if (st.special) $('fxSpecial').textContent = tr('dash.fxSpecial', 'Sondereffekt mit fester Logik: {text} Den Ablauf kannst du hier nicht ändern - Name, Texte, Preis und Regeln schon.').replace('{text}', a.describe + ' ');
    const spec = a?.builder;
    if (spec) { st.blocks = structuredClone(spec.blocks || []); $('fxOrder').value = spec.order || 'all'; $('fxRepeat').value = spec.repeat || 1; }
    else if (a && !st.special && S.builder.sources.some((x) => x.id === a.id)) { st.blocks = [{ mode: 'original', from: a.id, scale: 1 }]; $('fxOrder').value = 'all'; $('fxRepeat').value = 1; }
    else { st.blocks = a ? [] : [newBlock('block')]; $('fxOrder').value = 'all'; $('fxRepeat').value = 1; }
    $('fxRestore').style.display = a && !a.custom ? '' : 'none';
    $('fxShare').style.display = a ? '' : 'none';
    $('fxPalette').replaceChildren(...S.builder.modes.map((m) => {
      const btn = el('button', { type: 'button', title: m.desc }, '+ ' + modeLabel(m));
      btn.onclick = () => { if (st.blocks.length < (S.builder.maxSteps || 8)) { st.blocks.push(newBlock(m.id)); changed(); } };
      return btn;
    }));
    msg('');
    openScene(kind, a);
    if (modGame) openGame(a);
    else { paintBlocks(); schedulePreview(); }
    $('fxDlg').showModal();
    $('fxName').focus();
  }
  // Szene: Teile sind andere Effekte derselben Liste (keine Szenen, keine Sondereffekte mit eigener Logik)
  const SCENE_BLOCKED = ['curse', 'parliament', 'goldenKill', 'roundName', 'goldenFrame', 'clip'];
  function openScene(kind, a) {
    const list = (kind === 'bits' ? S.bitsActions : S.actions) || [];
    const parts = list.filter((x) => x.id !== a?.id && !x.scene && !x.invalid && !(x.special && SCENE_BLOCKED.includes(x.dynamic)));
    const opts = (sel) => [el('option', { value: '' }, tr('dash.fxSceneNone', '– keine –')), ...parts.map((x) => el('option', { value: x.id }, x.title))].map((o) => { if (o.value === (sel || '')) o.selected = true; return o; });
    const sc = a?.scene || {};
    $('fxSceneWarn').value = sc.warnSec || ''; $('fxSceneText').value = sc.warnText || '';
    $('fxSceneAfter').replaceChildren(...opts(sc.after)); $('fxSceneDelay').value = sc.afterDelaySec || '';
    $('fxSceneCleanup').replaceChildren(...opts(sc.cleanup));
    $('fxSceneBox').hidden = !!st.special;
    $('fxSceneBox').open = !!a?.scene;
    paintScene();
  }
  function sceneValue() {
    const warnSec = Number($('fxSceneWarn').value) || 0, after = $('fxSceneAfter').value, cleanup = $('fxSceneCleanup').value;
    if (!warnSec && !after && !cleanup) return null;
    return { warnSec, warnText: $('fxSceneText').value.trim(), after, afterDelaySec: after ? Number($('fxSceneDelay').value) || 0 : 0, cleanup };
  }
  // Der Ablauf als Zeitleiste: was in welcher Reihenfolge passiert
  function paintScene() {
    const sc = sceneValue();
    const name = $('fxName').value.trim() || tr('dash.fxSceneMain', 'Effekt');
    const title = (id) => $(id).selectedOptions[0]?.textContent || '';
    const steps = [];
    if (sc?.warnSec) steps.push(['warn', tr('dash.fxSceneLWarn', '⚠ Warnung, {s} s Countdown').replace('{s}', sc.warnSec)]);
    steps.push(['main', name]);
    if (sc?.after) { if (sc.afterDelaySec) steps.push(['wait', tr('dash.fxSceneLWait', '{s} s Pause').replace('{s}', sc.afterDelaySec)]); steps.push(['after', tr('dash.fxSceneLAfter', 'Nachwirkung: {name}').replace('{name}', title('fxSceneAfter'))]); }
    if (sc?.cleanup) steps.push(['cleanup', tr('dash.fxSceneLCleanup', 'Aufräumen: {name}').replace('{name}', title('fxSceneCleanup'))]);
    $('fxSceneLine').replaceChildren(...(sc ? steps : []).map(([k, t]) => el('li', { class: 'scene-' + k }, t)));
  }
  for (const id of ['fxSceneWarn', 'fxSceneText', 'fxSceneAfter', 'fxSceneDelay', 'fxSceneCleanup']) { $(id).addEventListener('input', paintScene); $(id).addEventListener('change', paintScene); }

  async function save() {
    const bits = st.kind === 'bits';
    const base = bits ? 'bits/action' : 'action';
    const title = $('fxName').value.trim(), cost = Number($('fxCost').value);
    if (!title || !cost) { msg(tr('dash.fillTitleCost', 'Name und Preis ausfüllen.'), true); return; }
    const extra = { prompt: $('fxPrompt').value.trim(), flavor: $('fxFlavor').value.trim(), phase: $('fxPhase').value, onDeath: $('fxDeath').value,
      color: $('fxColorOn').checked ? $('fxColor').value : '', sound: $('fxSound').value, cooldownSec: $('fxCooldown').value === '' ? null : Number($('fxCooldown').value), access: $('fxAccess').value };
    if (!st.special) extra.scene = sceneValue();
    const builder = !st.special && !st.mod && st.dirty && st.blocks.length ? specOf() : undefined;
    const game = st.mod ? gamePayload() : null;
    if (game) { delete extra.phase; delete extra.onDeath; extra.group = $('fxGGroup').value; } // group '' = automatisch // CS2-Regeln, bei Mod-Spielen ohne Bedeutung
    $('fxSave').disabled = true; msg(tr('dash.fxSaving', 'Speichere …'));
    try {
      let id = st.a?.id, warning = null;
      if (!id) {
        // Mod-Spiele: zuerst als harmlose Nachricht anlegen (aus), dann den Baukasten-Effekt setzen
        const r = await api(`${base}/add`, { title, cost, category: bits ? undefined : $('fxCat').value, prompt: extra.prompt, builder, ...(game ? { game: { cmd: 'message', args: { text: title.slice(0, 80) } }, direction: game.direction } : {}) });
        id = r.id; warning = r.warning;
        await api(`${base}/update`, { id, ...extra, ...(game || {}) });
      } else {
        const r = await api(`${base}/update`, { id, title, cost, ...(bits ? {} : { category: $('fxCat').value }), ...extra, ...(builder ? { builder } : {}), ...(game && st.dirty ? game : {}) });
        warning = r.warning;
      }
      if (warning) banner(warning, true);
      $('fxDlg').close(); lastKey = ''; lastBitsKey = ''; refresh();
    } catch (e) { msg(e.message, true); }
    $('fxSave').disabled = false;
  }
  async function share() {
    try {
      const r = await api('action/export', { kind: st.kind, id: st.a.id });
      const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' });
      const a = el('a', { href: URL.createObjectURL(blob), download: `${st.a.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'effekt'}.chaoscore-effect.json` });
      document.body.append(a); a.click(); a.remove();
      msg(tr('dash.fxShared', 'Datei gespeichert - andere können sie bei sich mit „Effekt importieren“ laden.'));
    } catch (e) { msg(e.message, true); }
  }
  let importKind = 'points';
  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { banner(tr('dash.fxImportBad', 'Die Datei ist keine gültige Effekt-Datei.'), true); return; }
    try {
      const pre = await api('action/import', { kind: importKind, data });
      if (!confirm(tr('dash.fxImportConfirm', '„{title}“ übernehmen?\n\n{describe}\n\nDer Effekt wird zuerst ausgeschaltet angelegt, damit du ihn in Ruhe prüfen kannst.').replace('{title}', pre.title).replace('{describe}', pre.describe))) return;
      await api('action/import', { kind: importKind, data, commit: true });
      lastKey = ''; lastBitsKey = ''; await refresh();
      const list = importKind === 'bits' ? S.bitsActions : S.actions;
      const a = list?.find((x) => x.title === pre.title);
      if (a) open(importKind, a);
    } catch (e) { banner(e.message, true); }
  }
  $('fxClose').onclick = () => $('fxDlg').close();
  $('fxCancel').onclick = () => $('fxDlg').close();
  $('fxSave').onclick = save;
  $('fxShare').onclick = share;
  $('fxOrder').onchange = () => changed();
  $('fxRepeat').onchange = () => changed();
  $('fxTest').onclick = async () => {
    if (st.mod && (st.dirty || !st.a)) { msg(tr('dash.fxGSaveFirst', 'Erst speichern, dann testen (Simulation unter Effekte → Zuschauer simulieren).'), true); return; }
    if (st.special || (!st.dirty && st.a)) { if (st.a) { await test(st.a.id, true); msg(tr('dash.fxTested', 'Läuft trocken - schau ins Overlay.')); } return; }
    try { await api('builder/test', { builder: specOf(), self: selfRef(), title: $('fxName').value.trim() || 'Test', dry: true }); msg(tr('dash.fxTested', 'Läuft trocken - schau ins Overlay.')); }
    catch (e) { msg(e.message, true); }
  };
  $('fxRestore').onclick = async () => {
    if (!confirm(tr('dash.fxRestoreConfirm', '„{title}“ auf den Auslieferungszustand zurücksetzen? Name, Texte, Stufe und Ablauf kommen zurück, Preis und An/Aus bleiben.').replace('{title}', st.a.title))) return;
    try { await api(`${st.kind === 'bits' ? 'bits/action' : 'action'}/restore`, { id: st.a.id }); $('fxDlg').close(); lastKey = ''; lastBitsKey = ''; refresh(); }
    catch (e) { msg(e.message, true); }
  };
  $('fxNew').onclick = () => open('points', null);
  $('fxNewBits').onclick = () => open('bits', null);
  $('fxImport').onclick = () => { importKind = 'points'; $('fxImportFile').click(); };
  $('fxImportBits').onclick = () => { importKind = 'bits'; $('fxImportFile').click(); };
  $('fxImportFile').onchange = () => { const f = $('fxImportFile').files[0]; $('fxImportFile').value = ''; if (f) importFile(f); };
  return {
    setStatus(s) { S = s; },
    open,
    copy: async (kind, a) => {
      try { const r = await api(`${kind === 'bits' ? 'bits/action' : 'action'}/copy`, { id: a.id }); lastKey = ''; lastBitsKey = ''; await refresh(); const c = (kind === 'bits' ? S.bitsActions : S.actions).find((x) => x.id === r.id); if (c) open(kind, c); }
      catch (e) { banner(e.message, true); }
    },
    // Zwischen Kanalpunkten und Bits verschieben (Preis wird vorgeschlagen und lässt sich danach ändern)
    move: async (kind, a) => {
      const to = kind === 'bits' ? tr('dash.thPoints', 'Kanalpunkte') : 'Bits';
      if (!confirm(tr('dash.fxMoveConfirm', '„{t}“ zu {to} verschieben? Auf dieser Seite wird er ausgeschaltet (eigene Effekte: entfernt), auf der anderen eingeschaltet.').replace('{t}', a.title).replace('{to}', to))) return;
      try {
        const r = await api('action/move', { from: kind, id: a.id });
        banner(tr('dash.fxMoved', '„{t}“ ist jetzt bei {to} ({c} {u}). Preis anpassen: auf der Karte.').replace('{t}', r.title).replace('{to}', to).replace('{c}', r.cost).replace('{u}', r.to === 'bits' ? 'Bits' : tr('dash.ptsShort', 'P.')) + (r.warning ? ` ${r.warning}` : ''), !!r.warning);
        lastKey = ''; lastBitsKey = '';
        await refresh();
      } catch (e) { banner(e.message, true); }
    },
    importAs: (kind) => { importKind = kind; $('fxImportFile').click(); },
  };
})();
