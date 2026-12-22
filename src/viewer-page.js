// Zuschauer-Seite: "Was kann ich hier tun?" als EINE eigenständige HTML-Datei.
// ChaosCore läuft auf dem PC des Streamers (127.0.0.1) - Zuschauer erreichen ihn nicht, und ein Tunnel ins
// Heimnetz wäre ein Sicherheitsrisiko. Deshalb ein statischer Export: Der Streamer lädt die Datei herunter und
// legt sie irgendwo öffentlich ab (z. B. GitHub Pages, eigene Website); der Link kommt ins Twitch-Panel und an
// !effekte. Die Seite enthält nur, was Zuschauer auf Twitch ohnehin sehen (Titel, Preis, Beschreibung),
// Zuschauernamen nur, wenn der Streamer es ausdrücklich einschaltet. Kein Skript lädt etwas nach.
import { effectGroups } from './chat-commands.js';
import { bitsOffers } from './bits-select.js';

export const VIEWER_PAGE_DEFAULT = Object.freeze({ url: '', moments: true, names: false });

export function normalizeViewerPage(v) {
  const o = v && typeof v === 'object' ? v : {};
  let url = String(o.url ?? '').trim();
  if (url) {
    let u;
    try { u = new URL(url); } catch { throw new Error('Bitte eine vollständige Adresse angeben, z. B. https://name.github.io/effekte.html'); }
    if (u.protocol !== 'https:') throw new Error('Die Adresse muss mit https:// beginnen.');
    if (u.username || u.password) throw new Error('Die Adresse darf keine Zugangsdaten enthalten.');
    if (['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) throw new Error('Eine Adresse auf deinem PC können Zuschauer nicht öffnen.');
    url = u.href.slice(0, 300);
  }
  return { url, moments: o.moments !== false, names: o.names === true };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, en) => Number(n || 0).toLocaleString(en ? 'en-US' : 'de-DE');

const T = {
  de: {
    title: (ch) => (ch ? `Mitspielen bei ${ch}` : 'Mitspielen im Stream'), lead: (g) => `Hier greifst du direkt ins Spiel ein: Löse Kanalpunkte ein oder cheere Bits, und der Effekt passiert sofort in ${g}.`,
    all: 'Effekte', allD: 'Löse sie mit Kanalpunkten aus.', help: 'Hilfe', helpD: 'Damit hilfst du beim Überleben.', harm: 'Chaos', harmD: 'Damit machst du es schwerer.', bits: 'Bits', bitsD: 'Schreib die Zeile genau so in den Chat. Der Kurzcode hinter # wählt den Effekt.',
    menu: 'Bits-Menü', menuD: (x) => `Schreib das Stichwort in deine Cheer-Nachricht, z. B. „${x}“. Mehr Bits heißt länger.`,
    unit: { minute: 'pro Minute', round: 'pro Runde', once: 'einmalig' }, points: 'Punkte', cool: (m) => `danach ${m} min Pause`, cmds: 'Chatbefehle', moments: 'Momente aus dem letzten Stream', by: (u) => `von ${u}`,
    search: 'Effekt suchen …', none: 'Gerade sind keine Effekte aktiv.', stand: (d) => `Stand: ${d}. Was gerade verfügbar ist und welche Abklingzeiten laufen, siehst du direkt auf Twitch.`, made: 'Gemacht mit ChaosCore',
    cmdHow: 'Kurz erklärt, wie man mitspielt', cmdList: 'Liste der Effekte im Chat', cmdOne: 'Details zu einem Effekt',
  },
  en: {
    title: (ch) => (ch ? `Play along with ${ch}` : 'Play along with the stream'), lead: (g) => `You step right into the game here: redeem channel points or cheer Bits and the effect happens right away in ${g}.`,
    all: 'Effects', allD: 'Redeem them with channel points.', help: 'Help', helpD: 'These help to survive.', harm: 'Chaos', harmD: 'These make it harder.', bits: 'Bits', bitsD: 'Type the line into chat exactly like this. The short code after # picks the effect.',
    menu: 'Bits menu', menuD: (x) => `Put the keyword in your cheer message, e.g. "${x}". More Bits last longer.`,
    unit: { minute: 'per minute', round: 'per round', once: 'once' }, points: 'points', cool: (m) => `then ${m} min cooldown`, cmds: 'Chat commands', moments: 'Moments from the last stream', by: (u) => `by ${u}`,
    search: 'Search effects …', none: 'No effects are active right now.', stand: (d) => `As of ${d}. What is available right now and which cooldowns are running, you see directly on Twitch.`, made: 'Made with ChaosCore',
    cmdHow: 'Short explanation of how to play along', cmdList: 'List of effects in chat', cmdOne: 'Details about one effect',
  },
};

// Daten für Seite und Panel-Text (rein aus den Listen, ohne Zugriff auf Dateien)
// menu: cfg.bitsMenu (normalisiert) + Vorlagen-Titel; commands: { how, effects, effect } (Befehlsnamen)
export function viewerData({ actions = [], bitsActions = [], menu = null, menuTitles = {}, commands = {}, moments = [], locale = 'de', describe = null, categories = {}, held = null, bits = null }) {
  const en = locale === 'en';
  // Bits kommen aus derselben Regel wie die Ausführung (bits-select.js); bits: schon fertig von der Engine (viewerBits)
  const byId = new Map([...actions, ...bitsActions].map((a) => [a.id, a]));
  const offers = bits || bitsOffers({ list: bitsActions, held, menu, actionsById: byId, menuTitle: (id) => menuTitles[id] || id }).map((o) => ({ ...(o.action || {}), ...o, enabled: true }));
  const g = effectGroups(actions.filter((a) => !held?.has(`points:${a.id}`)), offers.filter((o) => !o.menu));
  const desc = (a) => String((en ? a.prompt_en || a.prompt : a.prompt) || describe?.(a) || '').slice(0, 200);
  const cool = (a) => Number(a.cooldownSec ?? categories?.[a.category]?.cooldownSec ?? 0); // eigener Wert vor dem der Gruppe (engine-shared.js)
  const item = (a) => ({ title: a.title, cost: a.cost, ...(a.input ? { input: a.input } : {}), desc: desc(a), cooldownMin: cool(a) >= 60 ? Math.round(cool(a) / 60) : 0 });
  const menuItems = offers.filter((o) => o.menu).map((o) => ({ keyword: o.keyword, title: o.title, cost: o.cost, unit: o.unit, input: o.input }));
  // Spiele ohne Hilfe/Chaos-Richtung (CS2): eine gemeinsame Liste statt einer falschen "Hilfe"-Gruppe
  const neutral = !actions.some((a) => a.direction);
  return {
    all: neutral ? [...g.help, ...g.harm].sort((a, b) => a.cost - b.cost).map(item) : [],
    help: neutral ? [] : g.help.map(item), harm: neutral ? [] : g.harm.map(item), bits: g.bits.map(item),
    menu: menuItems.length ? { items: menuItems } : null,
    commands: { how: commands.how || (en ? '!how' : '!wie'), effects: commands.effects || (en ? '!effects' : '!effekte'), effect: commands.effect || (en ? '!effect' : '!effekt') },
    moments,
  };
}

export function buildViewerPage(data, { channel = '', game = 'Project Zomboid', locale = 'de', accent = '#8b5cf6', generatedAt = Date.now(), chatCommands = false } = {}) {
  const en = locale === 'en';
  const t = T[en ? 'en' : 'de'];
  const color = /^#[0-9a-f]{3,8}$/i.test(accent) ? accent : '#8b5cf6';
  const card = (a, unit) => `<li class="fx" data-q="${esc(`${a.title} ${a.desc}`.toLowerCase())}"><div class="top"><b>${esc(a.title)}</b><span class="price">${fmt(a.cost, en)} ${esc(unit)}</span></div>${a.input ? `<p class="say"><code>${esc(a.input)}</code></p>` : ''}${a.desc ? `<p>${esc(a.desc)}</p>` : ''}${a.cooldownMin ? `<small>${esc(t.cool(a.cooldownMin))}</small>` : ''}</li>`;
  const section = (id, title, sub, list, unit) => (list.length ? `<section id="${id}"><h2>${esc(title)} <span>${list.length}</span></h2><p class="sub">${esc(sub)}</p><ul class="grid">${list.map((a) => card(a, unit)).join('')}</ul></section>` : '');
  const date = new Date(generatedAt).toLocaleString(en ? 'en-GB' : 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const parts = [
    section('effects', t.all, t.allD, data.all || [], t.points),
    section('help', t.help, t.helpD, data.help, t.points),
    section('chaos', t.harm, t.harmD, data.harm, t.points),
    section('bits', t.bits, t.bitsD, data.bits, 'Bits'),
  ];
  if (data.menu) parts.push(`<section id="menu"><h2>${esc(t.menu)}</h2><p class="sub">${esc(t.menuD(data.menu.items[0].input))}</p><ul class="kw">${data.menu.items.map((i) => `<li><code>${esc(i.input)}</code> ${esc(i.title)} · ${esc(t.unit[i.unit] || '')}</li>`).join('')}</ul></section>`);
  if (chatCommands) parts.push(`<section id="cmds"><h2>${esc(t.cmds)}</h2><ul class="kw"><li><code>${esc(data.commands.how)}</code> ${esc(t.cmdHow)}</li><li><code>${esc(data.commands.effects)}</code> ${esc(t.cmdList)}</li><li><code>${esc(data.commands.effect)} Name</code> ${esc(t.cmdOne)}</li></ul></section>`);
  if (data.moments?.length) parts.push(`<section id="moments"><h2>${esc(t.moments)}</h2><ol class="mo">${data.moments.map((m) => `<li><b>${esc(m.title)}</b>${m.user ? ` <span>${esc(t.by(m.user))}</span>` : ''}</li>`).join('')}</ol></section>`);
  const empty = !data.all?.length && !data.help.length && !data.harm.length && !data.bits.length && !data.menu;
  return `<!DOCTYPE html>
<html lang="${en ? 'en' : 'de'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title(channel))}</title>
<style>
:root{--a:${color};--bg:#0e1016;--p:#171a23;--l:#2a2f3d;--t:#e9ebf2;--m:#9aa1b3}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1000px;margin:0 auto;padding:28px 18px 48px}
h1{margin:0 0 6px;font-size:28px}h1::before{content:"";display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--a);margin-right:10px;vertical-align:middle}
.lead{color:var(--m);margin:0 0 18px;max-width:680px}
input{width:100%;max-width:360px;padding:10px 12px;border-radius:10px;border:1px solid var(--l);background:var(--p);color:var(--t);font:inherit;margin-bottom:8px}
h2{font-size:19px;margin:28px 0 2px}h2 span{color:var(--m);font-weight:500;font-size:14px}.sub{color:var(--m);margin:0 0 12px}
ul,ol{padding:0;margin:0}.grid{list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}
.fx{background:var(--p);border:1px solid var(--l);border-radius:12px;padding:12px 14px}.fx p{margin:6px 0 0;color:var(--m);font-size:14px}.fx small{color:var(--m)}.fx .say{color:var(--t)}.fx code{word-break:break-all;user-select:all}
.top{display:flex;gap:10px;justify-content:space-between;align-items:baseline}.price{white-space:nowrap;color:var(--a);font-weight:700}
#chaos .price{color:#ff6b7a}.kw{list-style:none;display:grid;gap:6px}code{background:var(--p);border:1px solid var(--l);border-radius:6px;padding:1px 7px;color:var(--a)}
.mo{padding-left:20px}.mo span{color:var(--m)}footer{margin-top:36px;color:var(--m);font-size:13px}
@media (prefers-color-scheme:light){:root{--bg:#f6f7fb;--p:#fff;--l:#dde1ea;--t:#141824;--m:#596173}}
</style></head><body><main>
<h1>${esc(t.title(channel))}</h1>
<p class="lead">${esc(t.lead(game))}</p>
${empty ? `<p>${esc(t.none)}</p>` : `<input type="search" id="q" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}">`}
${parts.join('\n')}
<footer>${esc(t.stand(date))} · ${esc(t.made)}</footer>
</main>
<script>
(function(){var q=document.getElementById('q');if(!q)return;q.addEventListener('input',function(){var v=q.value.toLowerCase().trim();document.querySelectorAll('.fx').forEach(function(e){e.hidden=!!v&&e.getAttribute('data-q').indexOf(v)<0;});});})();
</script>
</body></html>
`;
}

// Text für ein Twitch-Panel (höchstens 1000 Zeichen, Twitch zeigt einfaches Markdown)
export function panelText(data, { game = 'Project Zomboid', url = '', locale = 'de' } = {}) {
  const en = locale === 'en';
  const lines = [en ? `**Play along!** Redeem channel points or cheer Bits and the effect happens right away in ${game}.` : `**Spiel mit!** Löse Kanalpunkte ein oder cheere Bits, und der Effekt passiert sofort in ${game}.`, ''];
  const from = (l, unit) => `${fmt(l[0].cost, en)} ${unit}`;
  const fx = (n) => (en ? (n === 1 ? 'effect from' : 'effects from') : (n === 1 ? 'Effekt ab' : 'Effekte ab'));
  const tiers = (n) => (en ? (n === 1 ? 'tier from' : 'tiers from') : (n === 1 ? 'Stufe ab' : 'Stufen ab'));
  if (data.all?.length) lines.push(`- **${en ? 'Effects' : 'Effekte'}**: ${data.all.length} ${fx(data.all.length)} ${from(data.all, en ? 'points' : 'Punkten')}`);
  if (data.help.length) lines.push(`- **${en ? 'Help' : 'Hilfe'}**: ${data.help.length} ${fx(data.help.length)} ${from(data.help, en ? 'points' : 'Punkten')}`);
  if (data.harm.length) lines.push(`- **Chaos**: ${data.harm.length} ${fx(data.harm.length)} ${from(data.harm, en ? 'points' : 'Punkten')}`);
  if (data.bits.length) lines.push(`- **Bits**: ${data.bits.length} ${tiers(data.bits.length)} ${from(data.bits, 'Bits')}, ${en ? 'e.g.' : 'z. B.'} ${data.bits[0].input}`);
  if (data.menu) lines.push(`- **${en ? 'Bits menu' : 'Bits-Menü'}**: ${data.menu.items.map((i) => i.input).join(', ')}`);
  lines.push('', `${en ? 'In chat' : 'Im Chat'}: ${data.commands.effects}`);
  if (url) lines.push('', `${en ? 'All effects with descriptions' : 'Alle Effekte mit Beschreibung'}: ${url}`);
  return lines.join('\n').slice(0, 1000);
}
