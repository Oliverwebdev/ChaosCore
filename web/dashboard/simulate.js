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
  pre.textContent = simPlanText(a);
}
function simLoad(s) {
  simData = s;
  // Letzte Quittung der Spiel-Mod: was im Spiel wirklich passiert ist (zum Vergleich mit der Vorschau)
  const lr = s.game?.lastResult;
  for (const box of document.querySelectorAll('.sim-confirm')) {
    box.hidden = !lr;
    if (lr) box.textContent = tr('dash.simConfirm', 'Letzte Bestätigung aus dem Spiel: „{title}“ für {user} – {info}').replace('{title}', lr.title).replace('{user}', lr.user).replace('{info}', JSON.stringify(lr.info));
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
  card.querySelector('.sim-go').onclick = async () => {
    const out = card.querySelector('.sim-out');
    const go = card.querySelector('.sim-go');
    const kind = card.dataset.kind;
    go.disabled = true;
    try {
      const r = await api('simulate', {
        kind, id: card.querySelector('.sim-action').value, bits: Number(card.querySelector('.sim-amount').value) || 0,
        user: card.querySelector('.sim-user').value, message: kind === 'bits' ? card.querySelector('.sim-msg').value : '', dry: card.querySelector('.sim-dry').checked, ignoreCooldown: card.querySelector('.sim-nocool').checked,
      });
      out.textContent = r.queued
        ? tr('dash.simQueued', '„{title}“ läuft – Platz {n} in der Warteschlange. Ergebnis siehst du im Overlay und im Protokoll.').replace('{title}', r.title).replace('{n}', r.position || 1)
        : tr('dash.simRejected', '„{title}“ abgelehnt: {reason} (so sähe es auch ein Zuschauer).').replace('{title}', r.title).replace('{reason}', r.reason);
    } catch (e) { out.textContent = e.message; }
    go.disabled = false;
  };
}
