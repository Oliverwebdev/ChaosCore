// Überlebens-Chronik einer Zomboid-Figur: wer geholfen und wer geschadet hat - als eine Zeile, die im Spiel
// über der Figur erscheint (Baustein "message", höchstens 80 Zeichen). Die Zahlen sammelt pz-stats.js je Figur;
// mit dem Tod der Figur beginnt eine neue Chronik (die alte bleibt als Nachruf im Dashboard).
const MAX = 80;
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16); // kurz genug, dass beide Seiten in eine Zeile passen

function ranked(users, field) {
  return Object.entries(users || {})
    .filter(([, u]) => Number(u?.[field]) > 0)
    .sort((a, b) => b[1][field] - a[1][field] || a[0].localeCompare(b[0]))
    .map(([name, u]) => `${cleanName(name)} ${u[field]}`);
}

// figure: { hours, users: { name: { help, harm } } }. days: gesetzt, wenn ein voller Spieltag geschafft ist.
export function chronicleText(figure, { locale = 'de', days = null } = {}) {
  const en = locale === 'en';
  const hours = Math.floor(Number(figure?.hours) || 0);
  const head = days ? (en ? `Day ${days} survived` : `Tag ${days} überlebt`) : (en ? `Chronicle · ${hours} h` : `Chronik · ${hours} Std.`);
  const help = ranked(figure?.users, 'help');
  const harm = ranked(figure?.users, 'harm');
  if (!help.length && !harm.length) return `${head} · ${en ? 'no help, no chaos yet' : 'noch ohne Hilfe und Chaos'}`.slice(0, MAX);
  // Namen nacheinander aufnehmen, solange die Zeile passt - abwechselnd, damit beide Seiten vorkommen
  const parts = { help: [], harm: [] };
  const line = () => [head, parts.help.length ? `♥ ${parts.help.join(', ')}` : '', parts.harm.length ? `☠ ${parts.harm.join(', ')}` : ''].filter(Boolean).join(' · ');
  const full = { help: false, harm: false };
  for (let i = 0; i < Math.max(help.length, harm.length); i++) {
    for (const [k, list] of [['help', help], ['harm', harm]]) {
      if (!list[i] || full[k]) continue;
      parts[k].push(list[i]);
      if (line().length > MAX) { parts[k].pop(); full[k] = true; } // diese Seite ist voll, die andere darf weiter
    }
  }
  return line().slice(0, MAX);
}
