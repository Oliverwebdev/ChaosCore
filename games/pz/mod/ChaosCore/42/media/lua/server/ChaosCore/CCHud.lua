-- ChaosCore-Spielwerte für HUD, Schaufenster, Tests und Spielziele.
-- Liest Zustände, Moodles, Wunden, Infektion, Hände, Beladung, Wetter und Uhrzeit der eigenen Figur und
-- legt sie als Block "hud" in den Herzschlag. Nur wenn ChaosCore ihn anfordert (opts.hud in der Befehlsdatei),
-- sonst kostet er nichts.
--
-- Sparsam gestaffelt: Zustände und Hände jede Sekunde, Wunden und Beladung alle 3 s, Wetter und Figur alle 10 s.
-- Jede Abfrage läuft über C.call (pcall): fehlt eine Funktion in einer Spielversion, bleibt das Feld leer und
-- der Herzschlag läuft weiter.
--
-- Ereignisse (neue Wunde, Moodle steigt, Infektion, wenig Leben) landen in einem Ringpuffer mit fortlaufender
-- Nummer; ChaosCore merkt sich die letzte gesehene Nummer und verpasst so keins, auch wenn es kurz hängt.
if isClient() then return end
require "ChaosCore/CCBridge"

local C = ChaosCore

-- Sicherer Methodenaufruf: nil, wenn es die Methode nicht gibt oder sie scheitert
local function call(obj, name, ...)
    if obj == nil then return nil end
    local okF, f = pcall(function() return obj[name] end)
    if not okF or type(f) ~= "function" then return nil end
    local ok, r = pcall(f, obj, ...)
    if ok then return r end
    return nil
end
C.call = call

local function num(v) if type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge then return v end return nil end
local function r1(v) v = num(v); if not v then return nil end return math.floor(v * 10 + 0.5) / 10 end
local function pct(v) v = num(v); if not v then return nil end if v < 0 then v = 0 elseif v > 100 then v = 100 end return math.floor(v + 0.5) end

-- 24 Zustände (B42 CharacterStat). Ergebnis 0..100 (Anteil am Bereich), TEMPERATURE in Grad Celsius.
local STATS = { "ANGER", "BOREDOM", "DISCOMFORT", "ENDURANCE", "FATIGUE", "FITNESS", "FOOD_SICKNESS", "HUNGER", "IDLENESS",
    "INTOXICATION", "MORALE", "NICOTINE_WITHDRAWAL", "PAIN", "PANIC", "POISON", "SANITY", "SICKNESS", "STRESS", "THIRST",
    "UNHAPPINESS", "WETNESS", "ZOMBIE_FEVER", "ZOMBIE_INFECTION" }
local function readStats(p)
    local out = {}
    local st = call(p, "getStats")
    if not st or type(CharacterStat) ~= "table" and type(CharacterStat) ~= "userdata" then return out end
    for _, n in ipairs(STATS) do
        local okK, key = pcall(function() return CharacterStat[n] end)
        if okK and key ~= nil then
            local v = num(call(st, "get", key))
            if v then
                local lo = num(call(key, "getMinimumValue")) or 0
                local hi = num(call(key, "getMaximumValue")) or ((v > 1.0001) and 100 or 1)
                if hi > lo then out[string.lower(n)] = pct((v - lo) / (hi - lo) * 100) end
            end
        end
    end
    local okT, kt = pcall(function() return CharacterStat.TEMPERATURE end)
    if okT and kt ~= nil then out.temperature = r1(call(st, "get", kt)) end
    return out
end

-- 26 Moodles (B42 MoodleType, Moodles:getMoodleLevel(MoodleType)). Nur Stufen > 0.
local MOODLES = { "ENDURANCE", "TIRED", "HUNGRY", "PANIC", "SICK", "BORED", "UNHAPPY", "BLEEDING", "WET", "HAS_A_COLD", "ANGRY",
    "STRESS", "THIRST", "INJURED", "PAIN", "HEAVY_LOAD", "DRUNK", "DEAD", "ZOMBIE", "HYPERTHERMIA", "HYPOTHERMIA", "WINDCHILL",
    "CANT_SPRINT", "UNCOMFORTABLE", "NOXIOUS_SMELL", "FOOD_EATEN" }
local function readMoodles(p)
    local out = {}
    local m = call(p, "getMoodles")
    if not m or MoodleType == nil then return out end
    for _, n in ipairs(MOODLES) do
        local okK, key = pcall(function() return MoodleType[n] end)
        if okK and key ~= nil then
            local lvl = num(call(m, "getMoodleLevel", key))
            if lvl and lvl > 0 then out[string.lower(n)] = lvl end
        end
    end
    return out
end

-- Wunden je Körperteil (nur betroffene Teile). Kürzel: s Kratzer, c Schnitt, d tiefe Wunde, b Biss, k Kugel,
-- g Glas, f Bruch, u Verbrennung.
local WOUNDS = {
    { "s", function(bp) return call(bp, "scratched") == true end },
    { "c", function(bp) return call(bp, "isCut") == true end },
    { "d", function(bp) return call(bp, "deepWounded") == true or call(bp, "isDeepWounded") == true end },
    { "b", function(bp) return call(bp, "bitten") == true end },
    { "k", function(bp) return call(bp, "haveBullet") == true end },
    { "g", function(bp) return call(bp, "haveGlass") == true end },
    { "f", function(bp) return (num(call(bp, "getFractureTime")) or 0) > 0 end },
    { "u", function(bp) return (num(call(bp, "getBurnTime")) or 0) > 0 or call(bp, "isBurnt") == true end },
}
local function partName(bp, i)
    local t = call(bp, "getType")
    if t ~= nil then return tostring(t) end
    return bp.name or ("Part" .. i)
end
local function readBody(p)
    local out = {}
    local bd = call(p, "getBodyDamage")
    local parts = call(bd, "getBodyParts")
    local n = num(call(parts, "size")) or 0
    for i = 0, n - 1 do
        local bp = call(parts, "get", i)
        if bp ~= nil then
            local w = ""
            for _, x in ipairs(WOUNDS) do if x[2](bp) then w = w .. x[1] end end
            local bleed = call(bp, "bleeding") == true
            local band = call(bp, "bandaged") == true
            local inf = num(call(bp, "getWoundInfectionLevel")) or 0
            local hp = num(call(bp, "getHealth"))
            if w ~= "" or bleed or band or inf > 0 or (hp and hp < 100) then
                out[#out + 1] = {
                    p = partName(bp, i), w = w, hp = hp and math.floor(hp) or nil,
                    bleed = bleed or nil, band = band or nil, dirty = (band and call(bp, "isBandageDirty") == true) or nil,
                    splint = call(bp, "isSplint") == true or nil, stitch = call(bp, "stitched") == true or nil,
                    inf = inf > 0 and r1(inf) or nil,
                }
            end
        end
    end
    return out
end

local function itemDoc(it)
    if it == nil then return nil end
    local d = { name = call(it, "getDisplayName") or call(it, "getName") or "?", type = call(it, "getFullType") }
    local cond, max = num(call(it, "getCondition")), num(call(it, "getConditionMax"))
    if cond and max and max > 0 then d.cond = pct(cond / max * 100) end
    if call(it, "isRanged") == true then
        d.ammo = num(call(it, "getCurrentAmmoCount")); d.maxAmmo = num(call(it, "getMaxAmmo"))
    end
    return d
end

local function readFast(p, bd)
    local doc = { stats = readStats(p), moodles = readMoodles(p) }
    doc.infected = call(bd, "IsInfected") == true
    doc.fake = call(bd, "IsFakeInfected") == true
    local prim, sec = call(p, "getPrimaryHandItem"), call(p, "getSecondaryHandItem")
    doc.hands = { r = itemDoc(prim), l = (sec ~= nil and sec ~= prim) and itemDoc(sec) or nil, both = (prim ~= nil and sec == prim) or nil }
    doc.state = {
        sleep = call(p, "isAsleep") == true, car = call(p, "getVehicle") ~= nil,
        sneak = call(p, "isSneaking") == true, aim = call(p, "isAiming") == true,
    }
    return doc
end

local function readMid(p)
    local doc = { body = readBody(p) }
    doc.load = { w = r1(call(p, "getInventoryWeight")), max = r1(call(p, "getMaxWeight")) }
    return doc
end

local function readSlow(p)
    local doc = {}
    local desc = call(p, "getDescriptor")
    local name = ((call(desc, "getForename") or "") .. " " .. (call(desc, "getSurname") or "")):gsub("^%s+", ""):gsub("%s+$", "")
    local prof = call(desc, "getCharacterProfession") or call(desc, "getProfession")
    doc.char = { name = name, prof = prof ~= nil and (call(prof, "getName") or tostring(prof)) or nil }
    local cm = getClimateManager and getClimateManager() or nil
    if cm then
        doc.climate = {
            air = r1(call(cm, "getAirTemperatureForCharacter", p)) or r1(call(cm, "getTemperature")),
            rain = pct((num(call(cm, "getRainIntensity")) or 0) * 100), snow = pct((num(call(cm, "getSnowIntensity")) or 0) * 100),
            fog = pct((num(call(cm, "getFogIntensity")) or 0) * 100), wind = r1(call(cm, "getWindspeedKph")),
            storm = call(cm, "getIsThunderStorming") == true, season = call(cm, "getSeasonName"),
            light = pct((num(call(cm, "getDayLightStrength")) or 0) * 100),
        }
    end
    local gt = getGameTime and getGameTime() or nil
    if gt then
        doc.time = { day = (num(call(gt, "getDay")) or 0) + 1, month = (num(call(gt, "getMonth")) or 0) + 1, year = num(call(gt, "getYear")),
            hour = num(call(gt, "getHour")), min = num(call(gt, "getMinutes")) }
    end
    return doc
end

-- ---------- Ereignisse ----------
C.hudEv = C.hudEv or { n = 0, list = {} }
local EV_KEEP = 20
local function event(k, data)
    local E = C.hudEv
    E.n = E.n + 1
    data = data or {}
    data.id, data.k, data.t = E.n, k, math.floor(C.now())
    E.list[#E.list + 1] = data
    while #E.list > EV_KEEP do table.remove(E.list, 1) end
end
C.hudEvent = event

local seen = { wounds = nil, moodles = nil, infected = nil, lowhp = false }
local function diff(fast, mid, hp)
    -- Wunden: nur neue Kürzel je Teil. Eigene ChaosCore-Wunden (C.ownWoundAt) werden markiert.
    if mid then
        local cur = {}
        for _, b in ipairs(mid.body) do cur[b.p] = b.w end
        if seen.wounds then
            local own = C.ownWoundAt and C.now() - C.ownWoundAt < 5 or nil
            for part, w in pairs(cur) do
                local before = seen.wounds[part] or ""
                for i = 1, #w do
                    local ch = string.sub(w, i, i)
                    if not string.find(before, ch, 1, true) then event("wound", { part = part, w = ch, cc = own }) end
                end
            end
        end
        seen.wounds = cur
    end
    if fast then
        if seen.moodles then
            for id, lvl in pairs(fast.moodles) do
                if lvl > (seen.moodles[id] or 0) and lvl >= 2 then event("moodle", { id = id, lvl = lvl }) end
            end
        end
        seen.moodles = fast.moodles
        if seen.infected == false and fast.infected then event("infected", {}) end
        seen.infected = fast.infected
    end
    local low = hp < 25
    if low and not seen.lowhp then event("lowhp", { hp = math.floor(hp) }) end
    seen.lowhp = low
end

-- ---------- Takt ----------
local cache = { fast = nil, mid = nil, slow = nil, fastAt = 0, midAt = 0, slowAt = 0 }
function C.hudReset() cache.fastAt, cache.midAt, cache.slowAt = 0, 0, 0; seen.wounds, seen.moodles, seen.infected = nil, nil, nil end

function C.hudDoc(p)
    local now = C.now()
    local bd = call(p, "getBodyDamage")
    local fast, mid
    if now >= cache.fastAt then cache.fastAt = now + 0.9; fast = readFast(p, bd); cache.fast = fast end
    if now >= cache.midAt then cache.midAt = now + 2.9; mid = readMid(p); cache.mid = mid end
    if now >= cache.slowAt then cache.slowAt = now + 9.9; cache.slow = readSlow(p) end
    diff(fast, mid, C.health(p))
    local doc = { v = 1, boot = C.boot, ev = C.hudEv.list, evN = C.hudEv.n }
    for _, part in ipairs({ cache.fast, cache.mid, cache.slow }) do
        if part then for k, v in pairs(part) do doc[k] = v end end
    end
    return doc
end

-- Herzschlag-Ergänzung: CCBridge ruft C.statusExtra(doc, p) für jede Zeile (falls vorhanden)
C.statusExtras = C.statusExtras or {}
C.statusExtras.hud = function(doc, p)
    if not (C.opts and C.opts.hud) or not p then return end
    local ok, h = pcall(C.hudDoc, p)
    if ok then doc.hud = h else doc.hudErr = tostring(h) end
end
