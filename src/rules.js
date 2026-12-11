// Regeln in drei Ebenen, damit niemand 50 Effekte einzeln einstellen muss:
//   Alle    Sammeländerung über eine Auswahl (alle, Hilfe/Chaos, Gruppe, Wirkung, Preisstufe) mit Vorschau und Rückgängig
//   Gruppe  Werte der Stufe (Cooldown, Limit pro Zuschauer) - gelten für jeden Effekt ohne eigenen Wert
//   Effekt  eigener Cooldown überschreibt die Gruppe (vorhanden: action.cooldownSec)
// Cooldown und Limit sind echte Twitch-Felder der Belohnung (rewards.js rewardBody) - die Zuschauer sehen sie dort.
import { effectKind, priceTier } from './library.js';

export const MAX_UNDO = 5;

export function normalizeScope(raw = {}) {
  const pick = (v, ok) => (ok.includes(v) ? v : null);
  return {
    direction: pick(raw.direction, ['help', 'harm']),
    category: typeof raw.category === 'string' && /^[\w-]{1,40}$/.test(raw.category) ? raw.category : null,
    wk: pick(raw.wk, ['heal', 'trial', 'gifts', 'zombies', 'body', 'world', 'show']),
    tier: pick(raw.tier, ['s', 'm', 'l', 'xl']),
    onlyEnabled: raw.onlyEnabled !== false,
    ids: Array.isArray(raw.ids) ? raw.ids.filter((x) => typeof x === 'string' && /^[\w.-]{1,80}$/.test(x)).slice(0, 400) : null,
  };
}

export function normalizeChange(raw = {}) {
  const out = {};
  if (raw.costFactor !== undefined && raw.costFactor !== null && raw.costFactor !== '') {
    const f = Number(raw.costFactor);
    if (!(f >= 0.25 && f <= 4)) throw new Error('Preis-Faktor muss zwischen 0,25 und 4 liegen');
    out.costFactor = f;
  }
  if (raw.cooldownSec !== undefined && raw.cooldownSec !== '') {
    if (raw.cooldownSec === null || raw.cooldownSec === 'group') out.cooldownSec = null;
    else { const v = Math.round(Number(raw.cooldownSec)); if (!(v >= 0 && v <= 86400)) throw new Error('Cooldown muss zwischen 0 und 86400 Sekunden liegen'); out.cooldownSec = v; }
  }
  if (!Object.keys(out).length) throw new Error('Keine Änderung angegeben');
  return out;
}

// Runden wie ein Mensch: kleine Preise auf 10, mittlere auf 50, große auf 100
export const roundCost = (v) => { const step = v < 300 ? 10 : v < 2000 ? 50 : 100; return Math.max(1, Math.round(v / step) * step); };

export function selectActions(list = [], scope) {
  return list.filter((a) => a.effect && !a.hardcore
    && (!scope.onlyEnabled || a.enabled)
    && (!scope.direction || a.direction === scope.direction)
    && (!scope.category || a.category === scope.category)
    && (!scope.wk || effectKind(a) === scope.wk)
    && (!scope.tier || priceTier(a.cost) === scope.tier)
    && (!scope.ids || scope.ids.includes(a.id)));
}

// Vorschau: je Effekt vorher/nachher (effektiver Cooldown mit Herkunft)
export function previewBulk(list, categories, scope, change) {
  const rows = selectActions(list, scope).map((a) => {
    const cat = categories?.[a.category] || {};
    const before = { cost: a.cost, cooldownSec: a.cooldownSec ?? null, effCooldown: a.cooldownSec ?? cat.cooldownSec ?? 0 };
    const after = { ...before };
    if (change.costFactor) after.cost = roundCost(a.cost * change.costFactor);
    if (change.cooldownSec !== undefined) { after.cooldownSec = change.cooldownSec; after.effCooldown = change.cooldownSec ?? cat.cooldownSec ?? 0; }
    const changed = after.cost !== before.cost || after.cooldownSec !== before.cooldownSec;
    return { id: a.id, title: a.title, enabled: !!a.enabled, before, after, changed };
  });
  return { rows, changed: rows.filter((r) => r.changed).length };
}

// Wer bestimmt den Cooldown dieses Effekts? (für die Anzeige der Vererbung)
export function effectiveRules(list = [], categories = {}) {
  return list.filter((a) => a.effect && !a.hardcore).map((a) => {
    const cat = categories[a.category] || {};
    return { id: a.id, title: a.title, enabled: !!a.enabled, category: a.category, cost: a.cost, cooldownSec: a.cooldownSec ?? cat.cooldownSec ?? 0, from: a.cooldownSec != null ? 'effect' : 'group', perUser: cat.perUser ?? null };
  });
}
