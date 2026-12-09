// Dashboard - Sicherungen: Liste, "Jetzt sichern", Wiederherstellen (mit Neustart). Logik: src/backups.js.
const BK_REASONS = {
  manual: ['dash.bkWhyManual', 'von dir angelegt'], start: ['dash.bkWhyStart', 'täglich beim Start'], migrate: ['dash.bkWhyMigrate', 'vor dem Umbau der Einstellungen'], update: ['dash.bkWhyUpdate', 'vor einem Update'],
  import: ['dash.bkWhyImport', 'vor einem Import'], preset: ['dash.bkWhyPreset', 'vor einem Preset'], game: ['dash.bkWhyGame', 'vor einem Spielwechsel'],
  restore: ['dash.bkWhyRestore', 'vor dem Wiederherstellen'], recipe: ['dash.bkWhyRecipe', 'vor einem Stream-Rezept'],
};
const bkSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

async function loadBackups() {
  let d;
  try { d = await api('backups'); } catch { return; }
  const pend = $('bkPending');
  pend.hidden = !d.pending;
  if (d.pending) pend.replaceChildren(el('span', { class: 'ei' }, 'i'), el('div', {}, tr('dash.bkPending', 'Eine Wiederherstellung ist vorgemerkt und wird beim nächsten Start ausgeführt.'), ' ',
    el('button', { type: 'button', class: 'ghostBtn', onclick: async () => { await api('backups/cancel', {}); loadBackups(); } }, tr('dash.bkCancel', 'Abbrechen'))));
  const rows = d.list.map((b) => {
    const when = new Date(b.created).toLocaleString(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const why = BK_REASONS[b.reason] ? tr(...BK_REASONS[b.reason]) : b.reason;
    const btn = el('button', { type: 'button', class: 'ghostBtn' }, tr('dash.bkRestore', 'Wiederherstellen'));
    btn.onclick = async () => {
      if (!confirm(tr('dash.bkConfirm', 'Stand vom {when} wiederherstellen? Dein jetziger Stand wird vorher gesichert. ChaosCore startet dafür neu.').replace('{when}', when))) return;
      btn.disabled = true;
      try { await api('backups/restore', { id: b.id }); $('bkMsg').textContent = tr('dash.bkRestarting', 'Wird wiederhergestellt – ChaosCore startet neu …'); } catch (e) { btn.disabled = false; $('bkMsg').textContent = e.message; }
    };
    return el('div', { class: 'bk-row' }, el('div', {}, el('b', {}, when), el('div', { class: 'muted', style: 'font-size:12px' }, `${why}${b.note ? ` · ${b.note}` : ''} · ${bkSize(b.size)}`)), btn);
  });
  $('bkList').replaceChildren(...(rows.length ? rows : [el('div', { class: 'muted' }, tr('dash.bkNone', 'Noch keine Sicherung vorhanden.'))]));
}
$('bkNow').onclick = async () => {
  $('bkNow').disabled = true;
  try { await api('backups/create', {}); $('bkMsg').textContent = tr('dash.bkDone', 'Gesichert.'); loadBackups(); } catch (e) { $('bkMsg').textContent = e.message; }
  $('bkNow').disabled = false;
};
document.querySelector('[data-nav="system"]').addEventListener('click', loadBackups);
loadBackups();
