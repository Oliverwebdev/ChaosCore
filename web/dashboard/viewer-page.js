// Zuschauer-Seite (Community → Zuschauer-Seite): Vorschau im Rahmen, Datei herunterladen, Panel-Text kopieren,
// öffentliche Adresse für !effekte. Daten: /api/viewer-page (src/routes/viewer-page.js).
(() => {
  const frame = $('vpFrame'), msg = $('vpMsg');
  if (!frame || !msg) return;
  let data = null;

  const paint = () => {
    if (!data) return;
    frame.srcdoc = data.html; // sandbox ohne same-origin: die Seite kommt nicht an das Dashboard heran
    $('vpPanel').value = data.panel;
    if (document.activeElement !== $('vpUrl')) $('vpUrl').value = data.settings.url || '';
    $('vpMoments').checked = data.settings.moments;
    $('vpNames').checked = data.settings.names;
    $('vpNames').disabled = !data.settings.moments;
    const c = data.counts;
    $('vpCounts').textContent = (c.all ? tr('dash.vp.countsAll', '{all} Effekte · {bits} Bits-Stufen · {menu} im Bits-Menü · {moments} Momente') : tr('dash.vp.counts', '{help} Hilfe · {harm} Chaos · {bits} Bits-Stufen · {menu} im Bits-Menü · {moments} Momente'))
      .replace('{all}', c.all).replace('{help}', c.help).replace('{harm}', c.harm).replace('{bits}', c.bits).replace('{menu}', c.menu).replace('{moments}', c.moments);
  };
  async function load() {
    try { data = await api('viewer-page'); paint(); } catch (e) { msg.textContent = e.message; }
  }
  async function save(patch, okText) {
    try { data = await api('viewer-page/settings', patch); paint(); msg.textContent = okText; } catch (e) { msg.textContent = e.message; }
  }
  const blobUrl = () => URL.createObjectURL(new Blob([data.html], { type: 'text/html;charset=utf-8' }));

  $('vpDownload').addEventListener('click', async () => {
    await load();
    if (!data) return;
    const a = el('a', { href: blobUrl(), download: 'effekte.html' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    msg.textContent = tr('dash.vp.downloaded', 'Heruntergeladen. Lade die Datei nach jeder größeren Änderung an den Effekten neu hoch.');
  });
  $('vpOpen').addEventListener('click', () => { if (data) window.open(blobUrl(), '_blank', 'noopener'); });
  $('vpSave').addEventListener('click', () => save({ url: $('vpUrl').value.trim() }, $('vpUrl').value.trim()
    ? tr('dash.vp.urlSaved', 'Gespeichert. !effekte nennt jetzt diesen Link.') : tr('dash.vp.urlCleared', 'Link entfernt.')));
  $('vpMoments').addEventListener('change', () => save({ moments: $('vpMoments').checked }, tr('dash.queueSaved', 'Gespeichert.')));
  $('vpNames').addEventListener('change', () => save({ names: $('vpNames').checked }, tr('dash.queueSaved', 'Gespeichert.')));
  $('vpCopy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('vpPanel').value); msg.textContent = tr('dash.vp.copied', 'Kopiert. Auf Twitch: Kanal → Über → Panels bearbeiten.'); }
    catch { $('vpPanel').select(); msg.textContent = tr('dash.vp.copyManual', 'Text ist markiert, kopiere ihn mit Strg+C.'); }
  });

  // laden, sobald der Reiter sichtbar wird (wie der Rückblick)
  const card = $('viewerPageCard');
  let wasOn = false;
  new MutationObserver(() => { const on = card.classList.contains('tab-on'); if (on && !wasOn) load(); wasOn = on; }).observe(card, { attributes: true, attributeFilter: ['class'] });
  window.__uccViewerPage = { load, get: () => data };
})();
