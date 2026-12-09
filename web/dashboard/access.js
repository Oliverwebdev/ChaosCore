// Zugang für andere Programme (ChaosCore & PC) und Sprache (Einstellungen → Aussehen).
// Der Admin-Schlüssel steckt sonst nur unsichtbar in der Adresse des App-Fensters. Hier lässt er sich zeigen,
// kopieren (für ein OBS-Dock oder ein Stream-Deck-Plugin) und erneuern, wenn er einmal zu sehen war.
(() => {
  const url = $('accessUrl');
  if (!url) return;
  const dockUrl = () => `${location.origin}/dashboard#token=${encodeURIComponent(token)}`;
  let shown = false;
  const paint = () => { url.value = shown ? dockUrl() : '••••••••'; $('accessShow').textContent = shown ? tr('dash.accessHide', 'Verbergen') : tr('dash.accessShow', 'Anzeigen'); };
  const copy = (text) => navigator.clipboard?.writeText(text)
    .then(() => { $('accessMsg').textContent = tr('dash.accessCopied', 'Kopiert. Nicht im Stream einfügen.'); })
    .catch(() => { shown = true; paint(); url.select(); $('accessMsg').textContent = tr('dash.accessCopyFail', 'Kopieren ging nicht – die Adresse ist markiert, Strg+C kopiert sie.'); });
  $('accessShow').onclick = () => { shown = !shown; paint(); };
  $('accessCopy').onclick = () => copy(dockUrl());
  $('accessKey').onclick = () => copy(token);
  $('accessRotate').onclick = async () => {
    if (!confirm(tr('dash.accessRotateConfirm', 'Neuen Schlüssel erzeugen? OBS-Docks, Stream-Deck-Plugins und Skripte mit dem alten Schlüssel haben sofort keinen Zugriff mehr und brauchen die neue Adresse.'))) return;
    try {
      const r = await api('admin-token/rotate', {});
      token = r.token;
      try { sessionStorage.setItem('ucc_token', token); } catch { /* Speicher gesperrt */ }
      paint();
      $('accessMsg').textContent = tr('dash.accessRotated', 'Neuer Schlüssel aktiv. Trag die neue Adresse in OBS bzw. im Stream-Deck-Plugin ein.');
    } catch (e) { $('accessMsg').textContent = e.message; }
  };
  document.addEventListener('i18n-ready', paint);
  paint();

  // Sprache: speichern und die Seite neu laden, damit alle Texte (auch die per Skript gezeichneten) wechseln
  const sel = $('langSel');
  if (!sel) return;
  const syncLang = () => { sel.value = document.documentElement.lang === 'en' ? 'en' : 'de'; };
  document.addEventListener('i18n-ready', syncLang);
  syncLang();
  sel.onchange = async () => {
    try { await api('locale', { locale: sel.value }); location.reload(); }
    catch (e) { $('langMsg').textContent = e.message; syncLang(); }
  };
})();
