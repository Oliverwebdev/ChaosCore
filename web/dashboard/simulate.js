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
// wie pickBitsTier (src/engine-shared.js): Effektname in der Nachricht, sonst höchste Stufe der gewünschten Richtung
const simNorm = (x) => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b[a-z]+\d+\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
function simTier(bits, message = '') {
  const list = (simData?.bitsActions || []).filter((a) => a.enabled && a.cost <= bits);
  if (!list.length) return null;
  const msg = simNorm(message);
  let named = null, len = 0;
  for (const a of list) {
    const t = simNorm(a.title);
    if (t.length < 4 || !` ${msg} `.includes(` ${t} `)) continue;
    if (t.length > len || (t.length === len && a.cost > named.cost)) { named = a; len = t.length; }
  }
  if (named) return named;
  const want = /\b(hilfe|help|hilf|heal|rette?|rettung)\b/.test(msg) ? 'help' : /\b(chaos|harm|schaden|zombies?)\b/.test(msg) ? 'harm' : (simData?.game?.directionMode === 'points-harm' ? 'help' : 'harm');
  const fits = list.filter((a) => !a.direction || a.direction === want);
  const pool = fits.length ? fits : list;
  const top = Math.max(...pool.map((a) => a.cost));
  const at = pool.filter((a) => a.cost === top);
  return at.find((a) => a.direction === want) || at[0];
}
function simPaint(card) {
  const kind = card.dataset.kind;
  for (const b of card.querySelectorAll('.sim-kind .opt')) b.classList.toggle('on', b.dataset.k === kind);
  const sel = card.querySelector('.sim-action');
  const amount = card.querySelector('.sim-amount');
  const msgIn = card.querySelector('.sim-msg');
  sel.hidden = kind !== 'points'; amount.hidden = kind !== 'bits'; msgIn.hidden = kind !== 'bits';
  let a = null;
  if (kind === 'points') a = (simData?.actions || []).find((x) => x.id === sel.value);
  else a = simTier(Number(amount.value) || 0, msgIn.value);
  const pre = card.querySelector('.sim-preview');
  if (kind === 'bits' && !a) pre.textContent = tr('dash.simNoTier', 'Dieser Betrag erreicht keine eingeschaltete Bits-Stufe.');
  else pre.textContent = a ? `${kind === 'bits' ? `${tr('dash.simTier', 'Stufe')}: ${a.title} (${a.cost} Bits) · ` : ''}${simPlanText(a)}` : '';
  if (kind === 'bits' && simData?.bitsMenu?.enabled) pre.textContent += ' ' + tr('dash.simMenuNote', '(Das Bits-Menü ist an – die Simulation nutzt trotzdem die Bits-Leiter.)');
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
    const sig = JSON.stringify(s.actions.map((a) => [a.id, a.enabled, a.title]));
    if (sel.dataset.sig !== sig) {
      const keep = sel.value;
      sel.dataset.sig = sig;
      sel.replaceChildren(...s.actions.filter((a) => a.enabled).map((a) => el('option', { value: a.id }, `${a.title} (${a.cost})`)));
      if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
    }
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
