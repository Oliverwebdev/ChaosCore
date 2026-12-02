// Belohnungen auf Twitch anlegen/aktualisieren (nur solche, die dieses Programm selbst erstellt hat).
//
// Alle Schreibzugriffe auf Twitch-Belohnungen laufen über exclusive(): nie zwei gleichzeitig. Sonst legen ein
// schneller Doppelklick oder ein Effekt-Schalter während eines Abgleichs Belohnungen doppelt an.
// Der große Abgleich (rebuildRewards) baut sauber neu auf: alle Belohnungen, die ChaosCore angelegt hat (auch
// die anderer Spiele und alte Reste), löschen - offene Einlösungen vorher erstatten -, dann genau die
// eingeschalteten Effekte des aktiven Spiels neu anlegen und am Ende nachprüfen. Belohnungen, die nicht von
// ChaosCore stammen, kann und darf ChaosCore nicht löschen; sie werden nur gezählt (50er-Grenze).
import { loadRewardMap, saveRewardMap, allLinkedRewardIds, clearAllRewardMaps } from './config.js';
import { TIME_SCALE } from './util.js';

export const TWITCH_REWARD_LIMIT = 50;

let chain = Promise.resolve();
export function exclusive(fn) {
  const p = chain.then(fn, fn);
  chain = p.catch(() => {});
  return p;
}

// Netzfehler und Twitch-Störungen (5xx) zweimal wiederholen; 401/429 behandelt twitch.helix() selbst.
async function retry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const temporary = !e.status || e.status >= 500;
      if (!temporary || i >= 2) throw e;
      await new Promise((r) => { const t = setTimeout(r, (i + 1) * 1000 * TIME_SCALE); t.unref?.(); });
    }
  }
}

export function rewardBody(action, cat) {
  return {
    title: action.title,
    cost: action.cost,
    prompt: String(action.prompt || '').slice(0, 200),
    is_enabled: !!action.enabled,
    background_color: action.color || cat.color,
    is_user_input_required: false,
    // Muss false sein, sonst kann das Programm Einlösungen nicht erstatten/abschließen.
    should_redemptions_skip_request_queue: false,
    is_global_cooldown_enabled: (action.cooldownSec ?? cat.cooldownSec) > 0,
    global_cooldown_seconds: action.cooldownSec ?? cat.cooldownSec,
    is_max_per_user_per_stream_enabled: true,
    max_per_user_per_stream: cat.perUser,
  };
}

// Mode-neutral formuliert (kein "npm run ..."): dieser Text erscheint sowohl im Terminal-Assistenten
// als auch im Einrichtungsfenster/Dashboard der fertigen exe - dort gibt es kein Terminal.
export function explain(e) {
  const m = String(e.message || e);
  // Seit Mai 2026 öffnet Twitch Kanalpunkte (und Bits) für ALLE Kanäle, nicht erst ab
  // Affiliate/Partner - diese Fehlermeldung sollte daher kaum noch vorkommen. Falls sie es doch
  // tut (z. B. Rollout noch nicht überall angekommen, Region, o.ä.), ehrlich als Twitch-seitige
  // Ausnahme benennen statt als erwarteten Normalfall.
  if (/affiliate|partner/i.test(m)) return 'Twitch meldet hierzu eine Einschränkung zu Affiliate/Partner - eigentlich unüblich, da Kanalpunkte seit Mai 2026 für jeden Kanal freigegeben sind. Versuch es in ein paar Minuten erneut.';
  // Sollte dank der automatischen Verknüpfung in syncRewards() (per Titel) kaum noch auftreten -
  // nur noch, wenn zwei Aktionen denselben Titel tragen oder die Belohnung schon einer anderen
  // Aktion zugeordnet ist.
  if (/duplicate/i.test(m)) return 'Es gibt schon eine Belohnung mit diesem Titel auf Twitch, die einer anderen Aktion zugeordnet ist. Benenne eine der beiden um und versuch es nochmal.';
  if (/too many|maximum/i.test(m)) return 'Twitch erlaubt maximal 50 Belohnungen pro Kanal. Lösche nicht benötigte.';
  if (e.status === 403 || e.status === 401) return `Keine Berechtigung (${m}). Bitte erneut bei Twitch anmelden.`;
  return m;
}

export function syncRewards(twitch, actions) { return exclusive(() => syncRewardsNow(twitch, actions)); }
async function syncRewardsNow(twitch, actions) {
  const existing = await twitch.listRewards();
  const byId = new Map(existing.map((r) => [r.id, r]));
  const reverse = new Map(Object.entries(loadRewardMap()).map(([rid, aid]) => [aid, rid]));
  // Belohnungen auf dem Kanal, die noch KEINER Aktion zugeordnet sind - z. B. von einem früheren
  // Lauf mit inzwischen gelöschten lokalen Daten, oder von Hand mit demselben Namen angelegt.
  // Vorher per Titel (ohne Groß-/Kleinschreibung) abgleichen und VERKNÜPFEN statt blind neu
  // anzulegen, sonst lehnt Twitch das mit "Duplicate Reward" ab (siehe explain() unten) - genau
  // das passierte beim ersten echten Test.
  const linkedIds = new Set([...reverse.values(), ...allLinkedRewardIds()]); // auch die anderer Spiele
  const byTitle = new Map();
  for (const r of existing) { if (!linkedIds.has(r.id) && !byTitle.has(r.title.toLowerCase())) byTitle.set(r.title.toLowerCase(), r); }
  const map = {};
  const out = [];
  for (const a of actions.list) {
    const body = rewardBody(a, actions.categories[a.category]);
    const rid = reverse.get(a.id);
    const adopt = !rid && byTitle.get(a.title.toLowerCase());
    try {
      if (rid && byId.has(rid)) {
        await twitch.updateReward(rid, body);
        map[rid] = a.id;
        out.push({ id: a.id, title: a.title, cost: a.cost, state: a.enabled ? 'aktualisiert' : 'deaktiviert' });
      } else if (adopt && a.enabled) {
        await twitch.updateReward(adopt.id, body);
        map[adopt.id] = a.id;
        byTitle.delete(a.title.toLowerCase()); // nicht zweimal verknüpfen
        out.push({ id: a.id, title: a.title, cost: a.cost, state: 'übernommen' });
      } else if (a.enabled) {
        const r = await twitch.createReward(body);
        map[r.id] = a.id;
        out.push({ id: a.id, title: a.title, cost: a.cost, state: 'angelegt' });
      } else {
        out.push({ id: a.id, title: a.title, cost: a.cost, state: 'übersprungen' });
      }
    } catch (e) {
      if (rid && byId.has(rid)) map[rid] = a.id; // Verknüpfung nie wegen eines Fehlers verlieren
      out.push({ id: a.id, title: a.title, cost: a.cost, state: 'fehler', message: explain(e) });
      if (/affiliate|partner/i.test(String(e.message))) break; // sinnlos weiterzumachen
    }
  }
  saveRewardMap(map);
  return out;
}

// Belohnungen auf dem Kanal, die zu KEINER aktuellen Aktion gehören (weder verknüpft noch per
// Titel passend) - fürs Setup-Fenster/Dashboard, damit sichtbar ist, was sonst noch auf Twitch
// liegt. Rein informativ, wird von syncRewards() nicht angefasst.
export async function listUnmatchedRewards(twitch, actions) {
  const existing = await twitch.listRewards();
  const linkedIds = allLinkedRewardIds();
  const titles = new Set(actions.list.map((a) => a.title.toLowerCase()));
  return existing
    .filter((r) => !linkedIds.has(r.id) && !titles.has(r.title.toLowerCase()))
    .map((r) => ({ id: r.id, title: r.title, cost: r.cost, enabled: r.is_enabled !== false }));
}

// Offene Einlösungen einer Belohnung erstatten (vor dem Löschen - sonst verfallen die Punkte der Zuschauer)
async function refundOpen(twitch, rid) {
  let n = 0;
  let open = [];
  try { open = await retry(() => twitch.listRedemptions(rid)); } catch { return 0; }
  for (const x of open) { try { await retry(() => twitch.setRedemption(x.id, rid, 'CANCELED')); n++; } catch { /* weiter */ } }
  return n;
}
async function deleteOne(twitch, rid) {
  await refundOpen(twitch, rid);
  try { await retry(() => twitch.deleteReward(rid)); } catch (e) { if (e.status !== 404) throw e; }
}

// Einzelne Aktion (Dashboard-Schalter): eingeschaltet = anlegen bzw. aktualisieren, ausgeschaltet = löschen.
// So liegen auf Twitch nur die gewählten Effekte und belegen keine Plätze der 50er-Grenze.
export function syncOne(twitch, actions, actionId) {
  return exclusive(async () => {
    const a = actions.byId.get(actionId);
    if (!a) throw new Error('Unbekannte Aktion');
    const map = loadRewardMap();
    const rid = Object.keys(map).find((k) => map[k] === actionId);
    const body = rewardBody(a, actions.categories[a.category]);
    if (!a.enabled) {
      if (rid) { await deleteOne(twitch, rid); delete map[rid]; saveRewardMap(map); }
      return;
    }
    if (rid) {
      try { await retry(() => twitch.updateReward(rid, body)); return; } catch (e) { if (e.status !== 404) throw e; delete map[rid]; }
    }
    const r = await retry(() => twitch.createReward(body));
    map[r.id] = actionId;
    saveRewardMap(map);
  });
}

// Belohnung von Twitch löschen (Dashboard: eigene Aktion entfernen). Still, falls nie verknüpft.
export function deleteRewardFor(twitch, actionId) {
  return exclusive(async () => {
    const map = loadRewardMap();
    const rid = Object.keys(map).find((k) => map[k] === actionId);
    if (!rid) return;
    await deleteOne(twitch, rid);
    delete map[rid];
    saveRewardMap(map);
  });
}

// Der große Abgleich: alles von ChaosCore auf Twitch löschen, dann die eingeschalteten Effekte neu anlegen.
// onProgress({ phase: 'delete'|'create'|'verify', done, total }) für die Fortschrittsanzeige.
export function rebuildRewards(twitch, actions, opts = {}) { return exclusive(() => rebuildNow(twitch, actions, opts)); }
async function rebuildNow(twitch, actions, { onProgress = () => {} } = {}) {
  const report = { ok: false, deleted: 0, refunded: 0, created: [], failed: [], noRoom: [], errors: [], foreign: 0, missing: [], extra: [] };
  const own = await retry(() => twitch.listRewards());
  try { const all = await retry(() => twitch.listAllRewards()); report.foreign = Math.max(0, all.length - own.length); } catch { /* nicht schlimm */ }
  // 1) Löschen (alle Spiele, alte Reste)
  let left = 0;
  for (const [i, r] of own.entries()) {
    onProgress({ phase: 'delete', done: i, total: own.length });
    try { report.refunded += await refundOpen(twitch, r.id); await retry(() => twitch.deleteReward(r.id)); report.deleted++; }
    catch (e) { if (e.status === 404) report.deleted++; else { left++; report.errors.push(`${r.title}: ${explain(e)}`); } }
  }
  clearAllRewardMaps();
  // 2) Anlegen: nur so viele, wie Platz ist (fremde Belohnungen und nicht löschbare Reste zählen mit)
  const want = actions.list.filter((a) => a.enabled);
  const room = Math.max(0, TWITCH_REWARD_LIMIT - report.foreign - left);
  const map = {};
  for (const [i, a] of want.entries()) {
    onProgress({ phase: 'create', done: i, total: want.length });
    if (Object.keys(map).length >= room) { report.noRoom.push(a.title); continue; }
    try {
      const r = await retry(() => twitch.createReward(rewardBody(a, actions.categories[a.category])));
      map[r.id] = a.id;
      report.created.push(a.title);
    } catch (e) { report.failed.push({ title: a.title, message: explain(e) }); }
  }
  saveRewardMap(map);
  // 3) Nachkontrolle: hat Twitch genau den gewünschten Stand?
  onProgress({ phase: 'verify', done: 0, total: 1 });
  try {
    const after = await retry(() => twitch.listRewards());
    const ids = new Set(after.map((r) => r.id));
    report.missing = Object.entries(map).filter(([rid]) => !ids.has(rid)).map(([, aid]) => actions.byId.get(aid)?.title || aid);
    report.extra = after.filter((r) => !map[r.id]).map((r) => r.title);
  } catch (e) { report.errors.push(`Nachkontrolle: ${explain(e)}`); }
  report.ok = !report.failed.length && !report.noRoom.length && !report.missing.length && !report.errors.length;
  return report;
}

// Spielwechsel: alle Belohnungen eines (vorigen) Spiels auf Twitch ausschalten. Sie bleiben angelegt
// und verknüpft - beim Zurückwechseln schaltet syncRewards() die eingeschalteten wieder an.
export function disableGameRewards(twitch, profileId) { return exclusive(() => disableNow(twitch, profileId)); }
async function disableNow(twitch, profileId) {
  const map = loadRewardMap(profileId);
  const existing = new Map((await twitch.listRewards()).map((r) => [r.id, r]));
  let n = 0;
  const errors = [];
  for (const rid of Object.keys(map)) {
    const r = existing.get(rid);
    if (!r || r.is_enabled === false) continue;
    try { await twitch.updateReward(rid, { is_enabled: false }); n++; } catch (e) { errors.push(`${r.title}: ${explain(e)}`); }
  }
  return { disabled: n, errors, total: existing.size };
}
