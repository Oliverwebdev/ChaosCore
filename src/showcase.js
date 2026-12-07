// Effekt-Schaufenster: "Passt gerade" - welcher Effekt hilft (oder passt als Chaos) zur aktuellen Lage der Figur.
// Reine Ableitung aus Baustein + Spielwerten (HUD) - nichts wird ausgelöst. Ergebnis: kurzer Grund oder null.
const STAT_MOODLE = { HUNGER: 'hungry', THIRST: 'thirst', FATIGUE: 'tired', PANIC: 'panic', STRESS: 'stress', BOREDOM: 'bored', UNHAPPINESS: 'unhappy', PAIN: 'pain', WETNESS: 'wet', ENDURANCE: 'endurance', NICOTINE_WITHDRAWAL: null };
const STAT_WORD = { HUNGER: ['Hunger', 'Hungry'], THIRST: ['Durst', 'Thirsty'], FATIGUE: ['Müde', 'Tired'], PANIC: ['Panik', 'Panic'], STRESS: ['Stress', 'Stress'], BOREDOM: ['Langeweile', 'Bored'],
  UNHAPPINESS: ['Traurig', 'Unhappy'], PAIN: ['Schmerz', 'Pain'], WETNESS: ['Nass', 'Wet'], ENDURANCE: ['Erschöpft', 'Exhausted'], NICOTINE_WITHDRAWAL: ['Entzug', 'Withdrawal'] };
const W = (pair, loc) => pair[loc === 'en' ? 1 : 0];

export function fitsNow(action, hud, link, loc = 'de') {
  const g = action?.effect?.game;
  if (!g || !link?.connected || !link.alive) return null;
  const m = hud?.moodles || {};
  const st = hud?.stats || {};
  const a = g.args || {};
  const hp = link.hp ?? 100;
  const bleeding = (hud?.body || []).some((b) => b.bleed && !b.band);
  switch (g.cmd) {
    case 'heal': case 'surgery': return hp < 60 ? W(['Wenig Leben', 'Low health'], loc) : null;
    case 'stat': {
      for (const [k, d] of [[a.stat, a.delta], [a.stat2, a.delta2]]) {
        if (!k || !(Number(d) < 0 || (k === 'ENDURANCE' && Number(d) > 0))) continue;
        const mood = STAT_MOODLE[k];
        const lvl = mood ? m[mood] || 0 : 0;
        const val = st[String(k).toLowerCase()];
        if (lvl >= 2 || (k !== 'ENDURANCE' && val >= 50) || (k === 'ENDURANCE' && val != null && val <= 40)) return W(STAT_WORD[k] || [k, k], loc);
      }
      return null;
    }
    case 'give': {
      const items = (a.items || []).flat().map(String);
      if (bleeding && items.some((i) => /Bandage|Bandaid|RippedSheets|Disinfectant/i.test(i))) return W(['Blutung', 'Bleeding'], loc);
      if ((m.hungry || 0) >= 2 && items.some((i) => /Tinned|Canned|Beans|Soup|Chips|Crisps|Bread|Apple/i.test(i))) return W(['Hunger', 'Hungry'], loc);
      if ((m.thirst || 0) >= 2 && items.some((i) => /Water|Pop|Juice/i.test(i))) return W(['Durst', 'Thirsty'], loc);
      return null;
    }
    case 'sickness': return a.kind === 'cure' && (m.has_a_cold || 0) >= 1 ? W(['Erkältet', 'Has a cold'], loc) : null;
    case 'zombies': case 'last_chance': return (link.zombiesNear ?? 0) === 0 && hp >= 80 ? W(['Zu ruhig hier', 'Too quiet'], loc) : null;
    default: return null;
  }
}
