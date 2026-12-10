// Registry der Spiel-Profile.
//
// Ein Spiel-Profil beschreibt, WAS ein Spiel ausmacht, nicht WIE Tasten gedrückt werden - die
// Tasten-/Maussimulation selbst (src/steps.js) ist bereits generisch und bleibt es. Ein Profil
// legt nur fest:
//   - id/name: Anzeige und gespeicherter Wert in cfg.game.profile
//   - supportsGsi: hat dieses Spiel eine eigene Spielzustand-Schnittstelle (wie CS2's GSI)?
//     Ohne GSI läuft die Engine automatisch im "blinden" Modus weiter (siehe engine.js: evaluate()) -
//     das ist kein Sonderfall, der hier zusätzlich programmiert werden müsste.
//   - keyDefaults: Vorlage für cfg.keys, wenn dieses Profil zum ersten Mal aktiv wird (siehe
//     applyGameProfile() in config.js) - ergänzt nur fehlende Tasten, überschreibt nie eine
//     schon vom Streamer angepasste.
//   - extraKeyCheck(keys): zusätzliche, profil-eigene Regeln (z. B. CS2s Nummernblock-Zwang für
//     die internen Binds) - optional, Standard: keine zusätzliche Regel.
//
// Ein neues Spiel hinzuzufügen heißt: eine weitere Datei in diesem Ordner nach demselben Muster,
// plus (falls das Spiel eigene Effekte braucht) eine eigene config/actions.<id>.default.json -
// keine neue Engine-Logik. Das ist das Ziel aus Schritt 1.
import { BIND_KEYS, cs2KeyName } from '../cs2.js';
import { modEffectProblem, isModEffect, effectRisk, describeModEffect } from './pz-effects.js';
import { compatState } from './pz-compat.js';

// ---------- Spiel-Vertrag ----------
// Jedes Profil erfüllt denselben Vertrag (geprüft von checkProfile, Test: unit-risk.mjs). Pflicht:
//   id, name, kind ('keys' = Tasten-Effekte über steps.js, 'mod' = eigene Mod mit Datei-Brücke),
//   supportsGsi, theme, keyDefaults, extraKeyCheck(keys)
// Für kind 'mod' zusätzlich die Effekt-Schnittstelle (der Kern kennt kein Spiel beim Namen):
//   effects.isOwn(effect)       gehört dieser Effekt diesem Spiel (Form game/combo/pool/shield)?
//   effects.problem(effect, {kind})  verständlicher Fehlertext oder null
//   effects.risk(effect)        { risk: harmless|expires|lasting|critical, undo }
//   effects.describe(effect, locale)  Klartext für Zuschauer und Dashboard
//   compat(gameVersion)         Versionswächter: { level: ok|untested|unsupported|unknown, blocked }
// Spieldateien liegen unter games/<id>/ (z. B. games/pz/mod), Code unter src/games/<id>-*.js.
// Ein neues Mod-Spiel = neues Profil + eigene Bausteine/Brücke nach diesem Vertrag, keine Engine-Änderung.
export const PROFILE_REQUIRED = ['id', 'name', 'kind', 'supportsGsi', 'theme', 'keyDefaults', 'extraKeyCheck'];
export const MOD_EFFECT_API = ['isOwn', 'problem', 'risk', 'describe'];
export function checkProfile(p) {
  const miss = PROFILE_REQUIRED.filter((k) => p?.[k] === undefined);
  if (!['keys', 'mod'].includes(p?.kind)) miss.push('kind (keys|mod)');
  if (p?.kind === 'mod') {
    for (const k of MOD_EFFECT_API) if (typeof p.effects?.[k] !== 'function') miss.push(`effects.${k}`);
    if (typeof p.compat !== 'function') miss.push('compat');
  }
  return miss.length ? `Profil "${p?.id || '?'}" erfüllt den Spiel-Vertrag nicht: ${miss.join(', ')}` : null;
}

export const CS2_PROFILE = {
  id: 'cs2',
  name: 'Counter-Strike 2',
  supportsGsi: true,
  // Entspricht den bisherigen DEFAULTS.keys aus config.js - unverändert, damit ein bestehender
  // Nutzer beim Update exakt dieselben Tasten behält.
  keyDefaults: {
    primary: '1', secondary: '2', knife: '3', grenades: '4', c4: '5',
    last: 'q', walk: 'Shift', use: 'e', drop: 'g', duck: 'LCtrl', inspect: 'f',
    flash: '7',
    forward: 'w', left: 'a', back: 's', right: 'd',
    jump: 'Space', scoreboard: 'Tab', buy: 'b',
    gHe: 'Numpad7', gFlash: 'Numpad8', gSmoke: 'Numpad9', gMolly: 'Numpad4', gDecoy: 'Numpad5',
    xhOff: 'Numpad1', xhOn: 'Numpad2', xhColor: 'Numpad3',
    fireOff: 'NumpadDiv', fireOn: 'NumpadMult', zoomOff: 'NumpadSub', zoomOn: 'NumpadAdd',
    xhBig: 'Numpad0', mouseInv: 'NumpadEnter', restoreExtra: 'NumpadDot',
    lastInv: 'Numpad6',
  },
  // CS2 braucht für die internen Binds (gHe, xhOff, fireOff, ...) echte CS2-Bind-Namen - die
  // Source-Engine kennt z. B. kein F13-F24, deshalb der Nummernblock-Zwang (siehe cs2.js).
  extraKeyCheck(keys) {
    for (const n of BIND_KEYS) {
      if (keys[n] && !cs2KeyName(keys[n])) {
        throw new Error(`Taste "${keys[n]}" (${n}) kann in CS2 nicht gebunden werden. Erlaubt: Nummernblock (Numpad0-9, NumpadDiv, NumpadMult, NumpadSub, NumpadAdd), Buchstaben, Ziffern, F1-F12. Die Source-Engine kennt F13-F24 nicht.`);
      }
    }
  },
};

// Project Zomboid (Build 42, Einzelspieler): keine Tasten-Effekte, sondern eine eigene, lokale Mod
// (games/pz/mod, Verbindung: adapters/pz.js, Bausteine: pz-blocks.js). kind 'mod' heißt: Effekte laufen
// über die Mod, der Spielzustand kommt aus ihrem Herzschlag statt aus GSI.
export const PZ_PROFILE = {
  id: 'pz',
  name: 'Project Zomboid',
  kind: 'mod',
  supportsGsi: false,
  theme: 'zomboid',
  keyDefaults: {},
  extraKeyCheck() {}, // keine Tasten-Effekte
  effects: { isOwn: isModEffect, problem: modEffectProblem, risk: effectRisk, describe: describeModEffect },
  compat: compatState,
};
CS2_PROFILE.kind = 'keys';
CS2_PROFILE.theme = 'default';

export const PROFILES = { cs2: CS2_PROFILE, pz: PZ_PROFILE };

export function profileIds() {
  return Object.keys(PROFILES);
}

export function getProfile(id) {
  return PROFILES[id] || CS2_PROFILE;
}

export function isKnownProfile(id) {
  return Object.prototype.hasOwnProperty.call(PROFILES, id);
}

// Effekt-Schnittstellen aller Mod-Spiele (für Prüfungen, die nicht wissen sollen, welches Spiel es ist)
export const modEffectApis = () => Object.values(PROFILES).filter((p) => p.kind === 'mod').map((p) => p.effects);
export const isAnyModEffect = (eff) => modEffectApis().some((e) => e.isOwn(eff));
export function anyModEffectProblem(eff, opts) {
  const api = modEffectApis().find((e) => e.isOwn(eff));
  return api ? api.problem(eff, opts) : 'unbekannte Effekt-Form';
}
