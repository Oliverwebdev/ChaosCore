// Dashboard - Hotkeys (Not-Aus, Pause, Überspringen, Fail) per Tastendruck festlegen.
// Gespeichert wird im AutoHotkey-Format (^ Strg, ! Alt, + Umschalt, # Windows), z. B. ^!End.
const HK_KEYS = { Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn', Insert: 'Ins', Delete: 'Del', Pause: 'Pause', ScrollLock: 'ScrollLock' };
const HK_HUMAN = { Home: 'Pos1', End: 'Ende', PgUp: 'Bild↑', PgDn: 'Bild↓', Ins: 'Einfg', Del: 'Entf' };
function hkHuman(k) {
  if (!k) return '';
  const m = /^([\^!+#]*)(.+)$/.exec(k);
  const en = document.documentElement.lang === 'en';
  const parts = [];
  for (const c of m[1]) parts.push(c === '^' ? (en ? 'Ctrl' : 'Strg') : c === '!' ? 'Alt' : c === '+' ? (en ? 'Shift' : 'Umschalt') : 'Win');
  parts.push(en ? ({ PgUp: 'PgUp', PgDn: 'PgDn' }[m[2]] || m[2]) : (HK_HUMAN[m[2]] || m[2].toUpperCase()));
  return parts.join('+');
}
// Taste aus einem keydown-Ereignis -> AutoHotkey-Name (oder null, wenn nur eine Zusatztaste gedrückt ist)
function hkFromEvent(e) {
  let key = HK_KEYS[e.key] || (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.key) ? e.key : null);
  if (!key && /^Key[A-Z]$/.test(e.code)) key = e.code.slice(3).toLowerCase();
  if (!key && /^Digit[0-9]$/.test(e.code)) key = e.code.slice(5);
  if (!key && /^Numpad[0-9]$/.test(e.code)) key = e.code;
  if (!key) return null;
  return (e.ctrlKey ? '^' : '') + (e.altKey ? '!' : '') + (e.shiftKey ? '+' : '') + (e.metaKey ? '#' : '') + key;
}
let hkFocus = false;
function paintHotkeys(b) {
  if (!b || hkFocus) return;
  for (const inp of document.querySelectorAll('.hk-in')) { inp.value = hkHuman(b[inp.dataset.field] || '') || tr('dash.hkOff', 'aus'); inp.dataset.value = b[inp.dataset.field] || ''; }
  if (b.kind !== 'ahk') $('hkMsg').textContent = tr('dash.hotkeyNone', 'Der Hotkey ist nur mit AutoHotkey aktiv.');
}
for (const inp of document.querySelectorAll('.hk-in')) {
  inp.addEventListener('focus', () => { hkFocus = true; inp.value = tr('dash.hkPress', 'Tasten drücken …'); });
  inp.addEventListener('blur', () => { hkFocus = false; inp.value = hkHuman(inp.dataset.value) || tr('dash.hkOff', 'aus'); });
  inp.addEventListener('keydown', async (e) => {
    if (e.key === 'Tab') return;
    e.preventDefault();
    let v;
    if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.altKey) v = '';
    else if (e.key === 'Escape') { inp.blur(); return; }
    else { v = hkFromEvent(e); if (!v) return; }
    try {
      const r = await api('hotkeys', { [inp.dataset.field]: v });
      inp.dataset.value = r.hotkeys[inp.dataset.field];
      $('hkMsg').textContent = tr('dash.hkSaved', 'Gespeichert: {key}').replace('{key}', hkHuman(inp.dataset.value) || tr('dash.hkOff', 'aus'));
      inp.blur();
    } catch (err) { $('hkMsg').textContent = err.message; }
  });
}
