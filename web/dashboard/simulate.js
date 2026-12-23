// Dashboard - Zuschauer simulieren: Kanalpunkte-Belohnung oder Bits-Betrag, durch die echte Ablaufkette
// (src/engine.js: simulate). Zeigt vorher, was im Spiel passieren würde (bei Mod-Spielen mit Balance-Werten).
let simData = null;
const simCards = () => [...document.querySelectorAll('.sim-card')];
const simPlanText = (a) => {
  if (!a) return '';
  let t = a.describe || '';
  if (a.plan) t += ` → ${tr('dash.simSends', 'an das Spiel geht')}: ${a.plan.label} ${JSON.stringify(a.plan.args)}`;
  return t;
};
// Bits: dieselbe Auswahl wie bei der Ausführung - der Server entscheidet (POST /api/bits/preview), hier wird nur angezeigt
let simAsk = 0;
async function simBitsPreview(card) {
  const pre = card.querySelector('.sim-preview');
  const bits = Number(card.querySelector('.sim-amount').value) || 0;
  const n = ++simAsk;
  card.dataset.ask = n;
  let r;
  try { r = await api('bits/preview', { bits, message: card.querySelector('.sim-msg').value }); } catch (e) { r = { reason: e.message, blocked: 'error' }; }
  if (card.dataset.kind !== 'bits' || Number(card.dataset.ask) !== n) return; // inzwischen weitergetippt
  const mode = r.mode === 'menu' ? tr('dash.simModeMenu', 'Bits-Menü (Stichwort)') : tr('dash.simModeLadder', 'Bits-Leiter');
  card.dataset.pick = r.blocked ? '' : r.id || ''; simTarget(card);
  let t;
  if (r.blocked) t = tr('dash.simBlocked', '{why}. Es liefe kein anderer Effekt, die Bits würden als offener Fall notiert.').replace('{why}', r.reason);
  else if (r.pot && !r.id) t = tr('dash.simPot', '{n} Bits gehen in den Gemeinschaftstopf.').replace('{n}', r.pot);
  else if (!r.id) t = r.mode === 'menu' ? tr('dash.simNoKeyword', 'Kein Stichwort aus dem Bits-Menü – es passiert nichts.') : tr('dash.simNoTier', 'Dieser Betrag erreicht keine eingeschaltete Bits-Stufe.');
  else t = `${r.title} (${r.cost} Bits) · ${tr('dash.simExact', 'Genaue Eingabe:')} ${r.input} · ${simPlanText(r)}`;
  pre.textContent = `${mode}: ${t}`;
}
function simPaint(card) {
  const kind = card.dataset.kind;
  for (const b of card.querySelectorAll('.sim-kind .opt')) b.classList.toggle('on', b.dataset.k === kind);
  const sel = card.querySelector('.sim-action');
  const amount = card.querySelector('.sim-amount');
  const msgIn = card.querySelector('.sim-msg');
  sel.hidden = kind !== 'points'; amount.hidden = kind !== 'bits'; msgIn.hidden = kind !== 'bits';
  if (kind === 'bits') return void simBitsPreview(card);
  const a = (simData?.actions || []).find((x) => x.id === sel.value);
  const pre = card.querySelector('.sim-preview');
  pre.textContent = simPlanText(a); simTarget(card);
}
// Wo die Probe läuft: ab Werk nur die Vorschau. Das echte Spiel muss jedes Mal bewusst gewählt werden.
const SIM_GO = { preview: ['dash.simGoPreview', 'Vorschau zeigen'], overlay: ['dash.simGoOverlay', 'Im Overlay zeigen'], simworld: ['dash.simGoWorld', 'In der simulierten Welt ausführen'], game: ['dash.simGoGame', 'Im Spiel ausführen'] };
const simRisk = (card) => {
  const list = card.dataset.kind === 'bits' ? simData?.bitsActions : simData?.actions;
  const id = card.dataset.kind === 'bits' ? card.dataset.pick : card.querySelector('.sim-action').value;
  return (list || []).find((a) => a.id === id)?.risk || null;
};
function simTarget(card) {
  const t = card.querySelector('.sim-target').value, box = card.querySelector('.sim-effect'), risk = simRisk(card);
  const go = card.querySelector('.sim-go');
  delete go.dataset.sure;
  go.textContent = tr(...SIM_GO[t]);
  go.classList.toggle('danger', t === 'game');
  box.className = 'sim-effect' + (t === 'game' ? ' warn' : ' muted');
  box.textContent = {
    preview: tr('dash.simWPreview', 'Zeigt nur, was liefe. Nichts wird ausgelöst.'),
    overlay: tr('dash.simWOverlay', 'Erscheint im Overlay, auch in OBS. Das Spiel bleibt unberührt.'),
    simworld: tr('dash.simWWorld', 'Läuft im Overlay und im Simulator. Dein echter Spielstand bleibt unberührt.'),
    game: tr('dash.simWGame', 'Wirkt sofort in deinem laufenden Spiel, wie bei einem echten Zuschauer.')
      + (risk === 'critical' ? ' ' + tr('dash.simWCritical', 'Dieser Effekt kann deine Figur töten.') : risk === 'lasting' ? ' ' + tr('dash.simWLasting', 'Dieser Effekt ändert deinen Spielstand dauerhaft.') : ''),
  }[t];
}
let simGame = null;
function simLoad(s) {
  simData = s;
  // Spielwechsel oder Simulator an/aus: jede Auswahl fällt auf die Vorschau zurück
  const game = `${s.game?.profile}|${!!s.state?.sim}`;
  if (simGame !== null && simGame !== game) for (const card of simCards()) card.querySelector('.sim-target').value = 'preview';
  simGame = game;
  for (const card of simCards()) {
    const world = card.querySelector('.sim-target option[value="simworld"]'), real = card.querySelector('.sim-target option[value="game"]');
    world.hidden = s.game?.profile !== 'pz'; world.disabled = !s.state?.sim; real.disabled = !!s.state?.sim;
    world.textContent = tr('dash.simTWorld', 'Simulierte Welt') + (s.state?.sim ? '' : ` (${tr('dash.simTWorldOff', 'Simulator ist aus')})`);
    if (!card.querySelector('.sim-go').dataset.sure) simTarget(card);
  }
  // Letzte Quittung der Spiel-Mod: was im Spiel wirklich passiert ist (zum Vergleich mit der Vorschau)
  const lr = s.game?.lastResult;
  for (const box of document.querySelectorAll('.sim-confirm')) {
    box.hidden = !lr;
    if (lr) box.textContent = tr('dash.simConfirm', 'Zuletzt vom Spiel bestätigt (irgendein Effekt): „{title}“ für {user} – {info}').replace('{title}', lr.title).replace('{user}', lr.user).replace('{info}', JSON.stringify(lr.info));
  }
  for (const card of simCards()) {
    const sel = card.querySelector('.sim-action');
    const sig = JSON.stringify(s.actions.map((a) => [a.id, a.enabled, a.title, a.cost]));
    if (sel.dataset.sig !== sig) {
      const keep = sel.value;
      sel.dataset.sig = sig;
      sel.replaceChildren(...s.actions.filter((a) => a.enabled).map((a) => el('option', { value: a.id }, `${a.title} (${a.cost})`)));
      if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
    }
    // Bits-Vorschau nur neu fragen, wenn sich an der Auswahl etwas geändert hat (sonst bei jedem Zustand eine Anfrage)
    const psig = JSON.stringify([(s.bitsActions || []).map((a) => [a.id, a.enabled, a.held, a.input, a.title]), s.bitsMenu, s.game?.directionMode, s.game?.profile]);
    if (card.dataset.kind === 'bits' && card.dataset.psig === psig) continue;
    card.dataset.psig = psig;
    if (document.activeElement?.closest?.('.sim-card') !== card) simPaint(card);
  }
}
for (const card of simCards()) {
  card.querySelectorAll('.sim-kind .opt').forEach((b) => { b.onclick = () => { card.dataset.kind = b.dataset.k; simPaint(card); }; });
  card.querySelector('.sim-action').onchange = () => simPaint(card);
  card.querySelector('.sim-amount').oninput = () => simPaint(card);
  card.querySelector('.sim-msg').oninput = () => simPaint(card);
  card.querySelector('.sim-target').onchange = () => { simTarget(card); card.querySelector('.sim-out').textContent = ''; };
  card.querySelector('.sim-go').onclick = async () => {
    const out = card.querySelector('.sim-out');
    const go = card.querySelector('.sim-go');
    const kind = card.dataset.kind;
    const target = card.querySelector('.sim-target').value;
    // Riskanter Effekt im echten Spiel: zweiter Klick nötig (kein Dialog, der den Stream-PC blockiert)
    if (target === 'game' && ['critical', 'lasting'].includes(simRisk(card)) && !go.dataset.sure) {
      go.dataset.sure = '1'; go.textContent = tr('dash.simSure', 'Wirklich im Spiel ausführen?');
      setTimeout(() => { if (go.dataset.sure) simTarget(card); }, 6000);
      return;
    }
    go.disabled = true;
    try {
      const r = await api('simulate', {
        kind, id: card.querySelector('.sim-action').value, bits: Number(card.querySelector('.sim-amount').value) || 0,
        user: card.querySelector('.sim-user').value, message: kind === 'bits' ? card.querySelector('.sim-msg').value : '', target, ignoreCooldown: card.querySelector('.sim-nocool').checked,
      });
      if (r.preview) {
        out.textContent = r.wouldReject ? tr('dash.simPvReject', 'Vorschau: „{title}“ würde gerade abgelehnt: {reason}.').replace('{title}', r.title).replace('{reason}', r.wouldReject)
          : r.waits ? tr('dash.simPvWait', 'Vorschau: „{title}“ würde warten, bis das Spiel bereit ist.').replace('{title}', r.title)
            : tr('dash.simPvOk', 'Vorschau: „{title}“ würde laufen. Nichts wurde ausgelöst.').replace('{title}', r.title);
      } else if (r.op) simFollow(card, r.op);
      else out.textContent = r.reason || '';
    } catch (e) { out.textContent = e.message; }
    simTarget(card);
    go.disabled = false;
  };
}
// Verfolgt genau diese Auslösung (Vorgangsnummer), nicht die letzte Quittung irgendeines Effekts
function simOpText(o) {
  const t = (k, d) => tr(k, d).replace('{title}', o.title).replace('{n}', o.position || 1).replace('{reason}', o.reason || '');
  if (o.state === 'rejected') return t('dash.opRejected', '„{title}“: nicht ausgeführt ({reason})');
  if (o.state === 'queued') return t('dash.opQueued', '„{title}“: Angenommen · Platz {n}');
  if (o.target === 'overlay') return o.state === 'done' ? t('dash.opShown', '„{title}“: Im Overlay gezeigt') : t('dash.opShowing', '„{title}“: Läuft im Overlay');
  if (o.confirmed) return o.target === 'simworld' ? t('dash.opConfirmedSim', '„{title}“: Bestätigt (simulierte Welt)') : t('dash.opConfirmed', '„{title}“: Bestätigt');
  if (o.state === 'done') return t('dash.opSentOnly', '„{title}“: An das Spiel gesendet (dieses Spiel schickt keine Bestätigung)');
  if (o.state === 'sent') return t('dash.opSent', '„{title}“: An das Spiel gesendet');
  return t('dash.opRunning', '„{title}“: Startet');
}
async function simFollow(card, op) {
  const out = card.querySelector('.sim-out');
  card.dataset.op = op;
  for (let i = 0; i < 600 && card.dataset.op === op; i++) {
    let o;
    try { o = await api('simulate/status', { op }); } catch (e) { out.textContent = e.message; return; }
    if (card.dataset.op !== op) return; // inzwischen neu ausgelöst
    out.textContent = simOpText(o); out.dataset.state = o.state;
    if (['done', 'rejected', 'unclear'].includes(o.state)) return;
    await new Promise((r) => setTimeout(r, i < 20 ? 300 : 1000));
  }
}
