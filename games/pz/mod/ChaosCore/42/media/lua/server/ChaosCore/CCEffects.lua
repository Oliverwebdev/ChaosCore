-- ChaosCore-Bausteine: die einzigen Dinge, die Zuschauer im Spiel auslösen können. Jeder Effekt im
-- Programm ist eine Kombination daraus (auch die, die die KI vorschlägt) - es läuft nie fremder Code.
-- Alle Werte kommen begrenzt an und werden hier noch einmal begrenzt. Nichts tötet direkt, nichts infiziert.
if isClient() then return end
require "ChaosCore/CCBridge"

local C = ChaosCore
local B = C.blocks

local function num(v, d, lo, hi)
    local n = tonumber(v)
    if n == nil then n = d end
    if n < lo then n = lo end
    if n > hi then n = hi end
    return n
end

local function str(v, max)
    if type(v) ~= "string" then return "" end
    v = string.gsub(v, "%c", "")
    if string.len(v) > max then v = string.sub(v, 1, max) end
    return v
end

local function say(p, text, good)
    pcall(function()
        if good == true then HaloTextHelper.addGoodText(p, text)
        elseif good == false then HaloTextHelper.addBadText(p, text)
        else HaloTextHelper.addText(p, text) end
    end)
end
C.say = say

-- Gegenstand: erster vorhandener Typ aus der Liste (Spielversionen benennen manches um)
function C.findItem(types)
    if type(types) == "string" then types = { types } end
    for _, t in ipairs(types or {}) do
        local ok, script = pcall(function() return getScriptManager():FindItem(t) end)
        if ok and script then return script:getFullName() end
    end
    return nil
end

-- Gnadenregel: kein neuer Druck, wenn es ohnehin eng ist (Werte kommen aus ChaosCore, Balance-Modell).
-- Aus, wenn der Streamer die Schonung abgeschaltet hat (noMercy) oder der Stream-Check läuft (Figur geschützt).
local function noMercy(a) return (a and a.noMercy == true) or C.protect ~= nil end
C.noMercy = noMercy
local function mercy(p, a)
    if noMercy(a) then return end
    -- Sicher schließen: Was nicht lesbar ist, gilt als eng (kein neuer Druck), mit eigenem Grund.
    local hp, okHp = C.health(p)
    if not okHp then error("mercy: Leben nicht lesbar", 0) end
    if hp < num(a.mercyHp, 35, 5, 95) then error("mercy: Leben zu niedrig", 0) end
    local near, okNear = C.zombiesNear(p, 15)
    if not okNear then error("mercy: Zombies nicht zählbar", 0) end
    if near >= num(a.mercyNear, 12, 1, 200) then error("mercy: schon genug Zombies in der Nähe", 0) end
end
-- Zombies direkt daneben (für Stolpern, Einschlafen): nicht zählbar gilt als "ja"
local function zombiesClose(p, radius)
    local n, ok = C.zombiesNear(p, radius)
    return (not ok) or n > 0
end

---------------------------------------------------------------- give: Gegenstände (mit Spendernamen)
-- args: items = { {"Base.Axe", "Base.WoodAxe"}, ... } (je Eintrag Alternativen), count, name ("{user}s Axt")
B.give = function(a, ctx)
    local p = ctx.player
    local inv = p:getInventory()
    local list = type(a.items) == "table" and a.items or {}
    local count = math.floor(num(a.count, 1, 1, 10))
    local given = {}
    for _, alts in ipairs(list) do
        local full = C.findItem(alts)
        if not full then error("item: Gegenstand gibt es in dieser Spielversion nicht", 0) end
        for _ = 1, count do
            local item = inv:AddItem(full)
            if item then
                local label = str(a.name, 60)
                if label ~= "" then
                    label = string.gsub(label, "{user}", function() return str(ctx.user, 25) end)
                    pcall(function() item:setName(label); item:setCustomName(true) end)
                    if C.tagGift then C.tagGift(item, str(ctx.user, 25), label) end
                end
                pcall(function() sendAddItemToContainer(inv, item) end)
                if C.protect then C.protect.items[#C.protect.items + 1] = item end
                given[#given + 1] = full
            end
        end
    end
    if #given == 0 then error("item: nichts hinzugefügt", 0) end
    if a.text then say(p, str(a.text, 80), true) end
    return { given = given }
end

---------------------------------------------------------------- stat: Hunger, Durst, Müdigkeit, Panik ...
-- args: stat = "HUNGER", delta = -0.3 (Anteil des Wertebereichs, -1..1)
local STAT_OK = { HUNGER = true, THIRST = true, FATIGUE = true, PANIC = true, STRESS = true, BOREDOM = true,
    UNHAPPINESS = true, PAIN = true, ENDURANCE = true, WETNESS = true, INTOXICATION = true, SICKNESS = true, FOOD_SICKNESS = true,
    ANGER = true, DISCOMFORT = true, NICOTINE_WITHDRAWAL = true }
-- Krankheitswerte nie bis zur gefährlichen Stufe (Gnade auch ohne Gnadenregel)
local STAT_CAP = { SICKNESS = 0.4, FOOD_SICKNESS = 0.4 }
local function setStat(stats, name, delta)
    local st = CharacterStat[name]
    local lo, hi = st:getMinimumValue(), st:getMaximumValue()
    local v = stats:get(st) + num(delta, 0, -1, 1) * (hi - lo)
    local top = STAT_CAP[name] and (lo + (hi - lo) * STAT_CAP[name]) or hi
    if v < lo then v = lo end
    if v > top then v = math.max(top, math.min(stats:get(st), hi)) end
    stats:set(st, v)
    return v
end
B.stat = function(a, ctx)
    local name = str(a.stat, 20)
    if not STAT_OK[name] then error("error: Wert nicht erlaubt", 0) end
    local name2 = a.stat2 and str(a.stat2, 20) or nil
    if name2 and not STAT_OK[name2] then error("error: Wert nicht erlaubt", 0) end
    local stats = ctx.player:getStats()
    local v = setStat(stats, name, a.delta)
    local info = { stat = name, value = v }
    if name2 then info.stat2 = name2; info.value2 = setStat(stats, name2, a.delta2) end
    if a.text then say(ctx.player, str(a.text, 80), a.good) end
    return info
end

---------------------------------------------------------------- heal: Erste Hilfe
-- Blutungen stoppen, Kratzer reinigen, etwas Gesundheit und weniger Schmerz. Heilt KEINE Infektion.
B.heal = function(a, ctx)
    local p = ctx.player
    local bd = p:getBodyDamage()
    local parts = bd:getBodyParts()
    local fixed = 0
    for i = 0, parts:size() - 1 do
        local bp = parts:get(i)
        pcall(function()
            if bp:getBleedingTime() > 0 then bp:setBleedingTime(0); fixed = fixed + 1 end
        end)
    end
    pcall(function() bd:AddGeneralHealth(num(a.health, 15, 0, 40)) end)
    pcall(function()
        local st = CharacterStat.PAIN
        local s = p:getStats()
        local lo = st:getMinimumValue()
        s:set(st, lo + (s:get(st) - lo) * 0.5)
    end)
    say(p, str(a.text or "Erste Hilfe", 80), true)
    return { stopped = fixed }
end

---------------------------------------------------------------- injury: leichte Verletzung (nur Kratzer)
local LIMBS = { "Hand_L", "Hand_R", "ForeArm_L", "ForeArm_R", "LowerLeg_L", "LowerLeg_R" }
B.injury = function(a, ctx)
    local p = ctx.player
    mercy(p, a)
    local part = LIMBS[C.rnd(#LIMBS) + 1]
    local bp = p:getBodyDamage():getBodyPart(BodyPartType[part])
    if C.ownWound then C.ownWound() end -- eigene Wunde: zählt nicht in der Statistik
    bp:setScratched(true, true) -- zweiter Wert: ohne Infektion
    if a.text then say(p, str(a.text, 80), false) end
    return { part = part }
end

---------------------------------------------------------------- Sounds
-- Spielversionen benennen Sounds unterschiedlich: der erste Name, den das Spiel abspielt, gewinnt.
-- Die Quittung meldet, welcher lief (oder keiner) - so zeigt der Stream-Check, ob man etwas hört.
function C.playSoundAt(x, y, z, names)
    if type(names) == "string" then names = { names } end
    for _, n in ipairs(type(names) == "table" and names or {}) do
        n = str(n, 40)
        local ok, id = pcall(function() return getWorld():getFreeEmitter(x, y, z):playSound(n) end)
        if ok and id and id ~= 0 then return n end
    end
    return nil
end

-- Punkt in Abstand d um (x, y), zufällige Richtung
local function around(x, y, d)
    local ang = C.rnd(360) * math.pi / 180
    return math.floor(x + math.cos(ang) * d), math.floor(y + math.sin(ang) * d)
end

---------------------------------------------------------------- noise: Lärm lockt Zombies an
-- away > 0: der Lärm entsteht so viele Felder entfernt (Ablenkung: Zombies ziehen von dir weg)
B.noise = function(a, ctx)
    local p = ctx.player
    local away = math.floor(num(a.away, 0, 0, 60))
    if away == 0 then mercy(p, a) end
    local r = math.floor(num(a.radius, 25, 5, 60))
    local x, y, z = math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ())
    if away > 0 then x, y = around(x, y, away) end
    -- Während des Stream-Checks wird kein echter Lärm gemacht: angelockte Zombies aus der Umgebung
    -- ließen sich danach nicht mehr zurückschicken. Geprüft wird alles andere (Text, Geräusch).
    if C.protect then C.protect.lured = (C.protect.lured or 0) + 1 else addSound(p, x, y, z, r, math.floor(num(a.volume, 60, 10, 100))) end
    local played = nil
    if a.sound then played = C.playSoundAt(x, y, z, a.sound) end
    if a.text then say(p, str(a.text, 80), away > 0) end
    return { radius = r, away = away, sound = played or false }
end

---------------------------------------------------------------- zombies: Gruppe außer Sicht
-- Sie erscheinen bevorzugt HINTER dem Spieler (Ego-Perspektive) in dist Kacheln Abstand, nie direkt daneben.
local function spawnSpot(p, minD, maxD, behind)
    local px, py, pz = p:getX(), p:getY(), math.floor(p:getZ())
    local fx, fy = 0, 0
    pcall(function() local f = p:getForwardDirection(); fx, fy = f:getX(), f:getY() end)
    local base = math.atan2(fy, fx)
    for _ = 1, 16 do
        local ang
        if behind == "ahead" and (fx ~= 0 or fy ~= 0) then ang = base + (C.rnd(121) - 60) * math.pi / 180
        elseif behind and (fx ~= 0 or fy ~= 0) then ang = base + math.pi + (C.rnd(121) - 60) * math.pi / 180
        else ang = C.rnd(360) * math.pi / 180 end
        local d = minD + C.rnd(math.max(1, maxD - minD + 1))
        local x, y = math.floor(px + math.cos(ang) * d), math.floor(py + math.sin(ang) * d)
        local sq = getCell():getGridSquare(x, y, pz)
        if sq and sq:isSolidFloor() and sq:isFree(false) then return x, y, pz end
    end
    return nil
end
C.spawnSpot = spawnSpot

C.spawned = C.spawned or {}
C.counts = C.counts or { ccDown = 0, lcSurvived = 0, lcFailed = 0 } -- für die Statistik (Herzschlag)
local function aliveSpawned()
    local n, keep = 0, {}
    for _, z in ipairs(C.spawned) do
        local ok, dead = pcall(function() return z:isDead() end)
        if ok and not dead then n = n + 1; keep[#keep + 1] = z
        elseif ok then C.counts.ccDown = C.counts.ccDown + 1 end -- von ChaosCore geschickt und erledigt
    end
    C.spawned = keep
    return n
end
C.aliveSpawned = aliveSpawned
-- Jeder von ChaosCore geschickte Zombie; läuft gerade ein Stream-Check, merkt sich der Schutz ihn zum Aufräumen
function C.addSpawned(zed)
    C.spawned[#C.spawned + 1] = zed
    if C.protect then C.protect.zeds[#C.protect.zeds + 1] = zed end
end

function C.spawnGroup(p, count, a, side)
    local dir = side or (a.behind ~= false)
    local x, y, z = spawnSpot(p, math.floor(num(a.minDist, 14, 6, 40)), math.floor(num(a.maxDist, 22, 8, 50)), dir)
    if not x then return 0 end
    local outfit = nil
    if type(a.outfit) == "string" and a.outfit ~= "" then outfit = str(a.outfit, 40) end
    local list
    if a.crawler == true or a.sitting == true then
        list = addZombiesInOutfit(x, y, z, count, outfit, 50, a.crawler == true, false, false, false, false, a.sitting == true, 1.0)
    else
        list = addZombiesInOutfit(x, y, z, count, outfit, 50)
    end
    local n = 0
    if list then
        for i = 0, list:size() - 1 do
            local zed = list:get(i)
            C.addSpawned(zed)
            n = n + 1
            if a.hunt ~= false then pcall(function() zed:pathToCharacter(p) end) end
        end
    end
    return n
end

B.zombies = function(a, ctx)
    local p = ctx.player
    mercy(p, a)
    local want = math.floor(num(a.count, 3, 1, 30))
    local room = math.floor(num(a.maxActive, 20, 1, 120)) - aliveSpawned()
    if room <= 0 then error("budget: Zombie-Budget erreicht", 0) end
    local count = math.min(want, room)
    local form = str(a.form, 12)
    local n = 0
    if form == "two_sides" then
        local half = math.floor(count / 2)
        n = C.spawnGroup(p, count - half, a, true) + (half > 0 and C.spawnGroup(p, half, a, "ahead") or 0)
    elseif form == "around" then
        n = C.spawnGroup(p, count, a, false)
    elseif form == "building" then
        n = C.spawnInBuilding(p, count, a)
    else
        n = C.spawnGroup(p, count, a)
    end
    if n == 0 then error("busy: kein freier Platz für Zombies gefunden", 0) end
    if a.text then say(p, str(a.text, 80), false) end
    return { spawned = n, form = form ~= "" and form or "behind" }
end

-- Zombies im nächsten Gebäude (nicht in dem, in dem du stehst), 8-30 Felder entfernt
function C.spawnInBuilding(p, count, a)
    local own = nil
    pcall(function() own = p:getCurrentSquare():getBuilding() end)
    local px, py, pz = math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ())
    for _ = 1, 40 do
        local x, y = around(px, py, 8 + C.rnd(23))
        local sq = getCell():getGridSquare(x, y, pz)
        local b = sq and sq:getBuilding()
        if b and b ~= own then
            local outfit = nil
            if type(a.outfit) == "string" and a.outfit ~= "" then outfit = str(a.outfit, 40) end
            local list = addZombiesInBuilding(b:getDef(), count, outfit, nil, 50)
            local n = 0
            if list then for i = 0, list:size() - 1 do C.addSpawned(list:get(i)); n = n + 1 end end
            if n > 0 and a.sound then C.playSoundAt(x, y, pz, a.sound) end
            return n
        end
    end
    return 0
end

---------------------------------------------------------------- message: Text am Spieler
B.message = function(a, ctx)
    say(ctx.player, str(a.text, 80), a.good)
    return {}
end

---------------------------------------------------------------- last_chance: "Letzte Chance"
-- Statt Sofort-Tod: Panik hoch, dann in Wellen (alle waveSec Sekunden) kleine Gruppen aus wechselnden
-- Richtungen - mit Budget und Gnadenregel pro Welle. Wer gut spielt, überlebt.
B.last_chance = function(a, ctx)
    local p = ctx.player
    mercy(p, a)
    if C.ticks.last_chance then error("busy: Letzte Chance läuft schon", 0) end
    local waves = math.floor(num(a.waves, 3, 1, 6))
    local per = math.floor(num(a.perWave, 4, 1, 12))
    local every = num(a.waveSec, 20, 8, 60)
    local maxActive = math.floor(num(a.maxActive, 20, 1, 120))
    pcall(function()
        local st = CharacterStat.PANIC
        local s = p:getStats()
        s:set(st, st:getMaximumValue() * 0.8)
    end)
    say(p, str(a.text or "LETZTE CHANCE", 80), false)
    local done, nextAt = 0, C.now()
    C.ticks.last_chance = function(now)
        local pl = C.player()
        if not pl then C.counts.lcFailed = C.counts.lcFailed + 1; return true end -- Figur tot: nicht überlebt
        if now < nextAt then return false end
        if done >= waves then
            -- letzte Welle war vor "every" Sekunden: Figur lebt noch und die Zombies dieser Runde sind weg -> überlebt
            if aliveSpawned() == 0 or now >= nextAt + every * 2 then
                C.counts.lcSurvived = C.counts.lcSurvived + 1
                say(pl, "Letzte Chance überlebt!", true)
                return true
            end
            return false
        end
        nextAt = now + every
        done = done + 1
        local ok = pcall(mercy, pl, a)
        local room = maxActive - aliveSpawned()
        if ok and room > 0 then C.spawnGroup(pl, math.min(per, room), { minDist = 12, maxDist = 20, behind = (done % 2 == 1) }) end
        return false
    end
    return { waves = waves, perWave = per }
end


C.cleanup = C.cleanup or {}  -- name -> function: setzt zeitlich begrenzte Effekte zurück (Ende oder Not-Aus)

-- Zeitlich begrenzter Effekt: nach sec Sekunden (Spiel läuft) undo() ausführen
-- Läuft gerade ein Stream-Check, merkt sich der Schutz jeden so gestarteten Effekt und beendet ihn am Ende (ab 1.7.0)
function C.trackTimer(name)
    if C.protect then C.protect.timers = C.protect.timers or {}; C.protect.timers[name] = true end
end
local function timed(name, sec, undo)
    if C.cleanup[name] then pcall(C.cleanup[name]) end
    C.trackTimer(name)
    local untilT = C.now() + sec
    C.cleanup[name] = undo
    C.ticks[name] = function(now)
        if now < untilT then return false end
        if C.cleanup[name] then pcall(C.cleanup[name]); C.cleanup[name] = nil end
        return true
    end
end
C.timed = timed
-- für weitere Baustein-Dateien (CCMore.lua)
C.num = num; C.str = str; C.mercy = mercy; C.around = around; C.setStat = setStat

---------------------------------------------------------------- time: Uhrzeit
B.time = function(a, ctx)
    local h = num(a.hour, 0, 0, 23.9)
    getGameTime():setTimeOfDay(h)
    if a.text then say(ctx.player, str(a.text, 80), a.good) end
    return { hour = h }
end

---------------------------------------------------------------- weather: Wetter (eingebaute Ereignisse, zeitlich begrenzte Werte)
local WEATHER = { storm = true, blizzard = true, tropical = true, rain = true, clear = true, lightning = true, fog = true, heat = true, cold = true }
B.weather = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 12)
    if not WEATHER[kind] then error("error: unbekanntes Wetter", 0) end
    local cm = getClimateManager()
    local hours = num(a.hours, 2, 0.5, 24)
    if C.protect and (kind == "storm" or kind == "blizzard" or kind == "tropical" or kind == "rain") then C.protect.weather = true end
    if kind == "storm" then cm:transmitTriggerStorm(hours)
    elseif kind == "blizzard" then cm:transmitTriggerBlizzard(hours)
    elseif kind == "tropical" then cm:transmitTriggerTropical(hours)
    elseif kind == "rain" then cm:transmitServerStartRain(num(a.strength, 0.7, 0.1, 1))
    elseif kind == "clear" then cm:stopWeatherAndThunder()
    elseif kind == "lightning" then
        local x, y = around(math.floor(p:getX()), math.floor(p:getY()), 6 + C.rnd(10))
        cm:transmitServerTriggerLightning(x, y, false, true, true)
    else
        local id = kind == "fog" and ClimateManager.FLOAT_FOG_INTENSITY or ClimateManager.FLOAT_TEMPERATURE
        local val
        if kind == "fog" then val = num(a.strength, 0.8, 0.1, 1)
        elseif kind == "heat" then val = num(a.temp, 38, 25, 45)
        else val = num(a.temp, -15, -30, 5) end
        local f = cm:getClimateFloat(id)
        -- Hitze und Kälte stellen denselben Temperaturwert, darum ein gemeinsamer Timer. Ein laufender Effekt
        -- wird VOR dem Setzen beendet; sonst schaltet sein Aufräumen den neuen Wert gleich wieder ab.
        local tname = kind == "fog" and "weather_fog" or "weather_temp"
        if C.cleanup[tname] then pcall(C.cleanup[tname]); C.cleanup[tname] = nil end
        -- Ein "modded" Wert wirkt erst mit Mischanteil 1 (ab Werk 0 = keine Wirkung). Fehlt das in einer
        -- Spielversion, nehmen wir den Admin-Wert (wie das Klima-Menü im Debug-Modus).
        local how = "modded"
        f:setEnableModded(true)
        f:setModdedValue(val)
        if not pcall(function() f:setModdedInterpolate(1.0) end) then
            how = "admin"
            pcall(function() f:setEnableModded(false); f:setEnableAdmin(true); f:setAdminValue(val) end)
        end
        timed(tname, num(a.seconds, 300, 30, 1800), function()
            pcall(function() f:setModdedInterpolate(0) end)
            pcall(function() f:setEnableModded(false) end)
            pcall(function() f:setEnableAdmin(false) end)
        end)
        if a.text then say(p, str(a.text, 80), a.good) end
        return { kind = kind, value = val, how = how }
    end
    if a.text then say(p, str(a.text, 80), a.good) end
    return { kind = kind }
end

-- Nies-Zustand beenden (Niesanfall vorbei, Heilung, oder hängengebliebenes Niesen aus einem alten Spielstand)
function C.stopSneeze()
    local pl = C.player()
    if not pl then return end
    local bd = pl:getBodyDamage()
    pcall(function() bd:setSneezeCoughActive(0) end)
    pcall(function() bd:setSneezeCoughTime(0) end)
end
-- Wächter (jede Sekunde aus dem Herzschlag): niest die Figur ohne Erkältung länger als 6 Sekunden und
-- läuft gerade kein Niesanfall, ist das Niesen hängengeblieben -> beenden.
local stuckSneeze = 0
function C.sneezeGuard(p)
    local ok, active = pcall(function()
        local bd = p:getBodyDamage()
        return not bd:isHasACold() and bd:getSneezeCoughActive() > 0
    end)
    if ok and active and not C.ticks["sneeze"] then stuckSneeze = stuckSneeze + 1 else stuckSneeze = 0 end
    if stuckSneeze >= 6 then stuckSneeze = 0; C.stopSneeze(); return true end
    return false
end

---------------------------------------------------------------- sickness: Erkältung, Niesen, Fake-Biss, Heilung
B.sickness = function(a, ctx)
    local p = ctx.player
    local bd = p:getBodyDamage()
    local kind = str(a.kind, 12)
    if kind == "cure" then
        bd:setHasACold(false)
        bd:setColdStrength(0)
        C.stopSneeze()
        pcall(function() bd:setIsFakeInfected(false) end)
        say(p, str(a.text or "Wieder gesund", 80), true)
        return { kind = kind }
    end
    mercy(p, a)
    local info = { kind = kind }
    if kind == "cold" then
        bd:setHasACold(true)
        bd:setColdStrength(num(a.strength, 50, 10, 100))
    elseif kind == "sneeze" then
        -- Ohne Erkältung setzt das Spiel den Nies-Zustand nie zurück: die Figur würde endlos niesen.
        -- Darum nach ein paar Sekunden selbst beenden.
        bd:TriggerSneezeCough()
        timed("sneeze", 4, function() C.stopSneeze() end)
    elseif kind == "fake_bite" then
        -- Bisswunde OHNE Infektion + Infektions-Angst (Moodle). Nach Ablauf: Entwarnung.
        -- Ist die Figur schon echt infiziert, bleibt die Infektion genau so: kein Zurücksetzen (das wäre
        -- eine Heilung), kein Schein-Zustand und keine falsche Entwarnung. Nur ein noch heiler Körperteil wird gewählt,
        -- damit die Wunde nie eine echte Bisswunde überschreibt.
        local wasInfected = bd:IsInfected() == true
        local start, part, bp = C.rnd(#LIMBS), nil, nil
        for i = 0, #LIMBS - 1 do
            local name = LIMBS[(start + i) % #LIMBS + 1]
            local cand = bd:getBodyPart(BodyPartType[name])
            local ok, bitten = pcall(function() return cand:bitten() end)
            if cand and not (ok and bitten) then part, bp = name, cand; break end
        end
        if not bp then error("busy: kein freier Körperteil", 0) end
        if C.ownWound then C.ownWound() end -- eigene Wunde: zählt nicht in der Statistik
        if wasInfected then
            bp:SetBitten(true, true) -- an einer schon infizierten Figur ändert das nichts an der Infektion
            info.alreadyInfected = true
        else
            bp:SetBitten(true, false)
            pcall(function() bp:SetInfected(false) end)
            if bd:IsInfected() then bd:setInfected(false) end -- Sicherung: der Schein-Biss selbst infiziert nie
            bd:setIsFakeInfected(true)
            timed("fake_bite", num(a.seconds, 240, 30, 900), function()
                pcall(function() bd:setIsFakeInfected(false) end)
                local pl = C.player()
                if pl then say(pl, "Nur ein Kratzer - Glück gehabt!", true) end
            end)
        end
        info.part = part
        info.infected = bd:IsInfected() == true
    else
        error("error: unbekannte Krankheit", 0)
    end
    if a.text then say(p, str(a.text, 80), false) end
    return info
end

---------------------------------------------------------------- helicopter: das Hubschrauber-Ereignis
B.helicopter = function(a, ctx)
    mercy(ctx.player, a)
    if C.protect then -- im Stream-Check nur prüfen, ob es das Ereignis gibt (es lockt sonst die halbe Karte an)
        if type(testHelicopter) ~= "function" then error("error: Hubschrauber-Ereignis fehlt in dieser Spielversion", 0) end
        return { checked = true }
    end
    testHelicopter()
    if a.text then say(ctx.player, str(a.text, 80), false) end
    return {}
end

---------------------------------------------------------------- mishap: kleine Missgeschicke
local MISHAP = { drop = true, trip = true, battery = true, blunt = true, sleep = true, shout = true }
B.mishap = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 12)
    if not MISHAP[kind] then error("error: unbekanntes Missgeschick", 0) end
    local info = { kind = kind }
    if kind == "drop" then
        local held = p:getPrimaryHandItem()
        if not held then error("busy: nichts in der Hand", 0) end
        if C.protect then C.protect.dropped[#C.protect.dropped + 1] = held end
        p:dropHandItems()
    elseif kind == "trip" then
        mercy(p, a)
        if not noMercy(a) and zombiesClose(p, 4) then error("mercy: Zombies direkt daneben", 0) end
        p:setBumpType("stagger")
        p:setBumpFall(true)
    elseif kind == "battery" then
        local n = 0
        local items = p:getInventory():getItems()
        for i = 0, items:size() - 1 do
            local it = items:get(i)
            local ok, isLight = pcall(function() return it:isTorchCone() end)
            if ok and isLight then
                if C.protect then pcall(function() C.protect.restore[#C.protect.restore + 1] = { item = it, uses = it:getCurrentUsesFloat() } end) end
                pcall(function() it:setCurrentUsesFloat(0) end); n = n + 1
            end
        end
        if n == 0 then error("busy: keine Taschenlampe dabei", 0) end
        info.lights = n
    elseif kind == "blunt" then
        local w = p:getPrimaryHandItem()
        if not w then error("busy: nichts in der Hand", 0) end
        if C.protect then C.protect.restore[#C.protect.restore + 1] = { item = w, cond = w:getCondition() } end
        w:setCondition(math.max(1, math.floor(w:getCondition() * num(a.keep, 0.5, 0.1, 0.9))))
        info.condition = w:getCondition()
    elseif kind == "sleep" then
        mercy(p, a)
        if not noMercy(a) and zombiesClose(p, 20) then error("mercy: Zombies in der Nähe", 0) end
        p:setAsleep(true)
        if C.protect then C.protect.slept = true end
    elseif kind == "shout" then
        mercy(p, a)
        pcall(function() p:SayShout(str(a.text or "HIER BIN ICH!", 80)) end)
        if C.protect then return info end
        addSound(p, math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ()), 30, 80)
        return info
    end
    if a.text then say(p, str(a.text, 80), false) end
    return info
end

---------------------------------------------------------------- surgery: Feldchirurg
-- Verbindet alle Wunden, schient Brüche, entfernt Kugeln, stoppt Blutungen. Heilt keine Infektion.
B.surgery = function(a, ctx)
    local p = ctx.player
    local bd = p:getBodyDamage()
    local parts = bd:getBodyParts()
    local done = { bandaged = 0, splinted = 0, bullets = 0 }
    for i = 0, parts:size() - 1 do
        local bp = parts:get(i)
        pcall(function()
            if bp:getBleedingTime() > 0 then bp:setBleedingTime(0) end
            if bp:haveBullet() then bp:setHaveBullet(false, 0); done.bullets = done.bullets + 1 end
            if bp:getFractureTime() > 0 then bp:setSplint(true, 0.8); done.splinted = done.splinted + 1 end
            if (bp:scratched() or bp:isDeepWounded() or bp:bitten() or bp:isCut()) and not bp:bandaged() then
                bp:setBandaged(true, 10); done.bandaged = done.bandaged + 1
            end
        end)
    end
    pcall(function() bd:AddGeneralHealth(num(a.health, 10, 0, 40)) end)
    say(p, str(a.text or "Feldchirurg", 80), true)
    return done
end

---------------------------------------------------------------- xp: Lehrstunde
local PERKS = { Woodwork = true, Aiming = true, Reloading = true, Axe = true, Blunt = true, SmallBlunt = true, LongBlade = true, ShortBlade = true,
    Spear = true, Maintenance = true, Cooking = true, Farming = true, Doctor = true, Electricity = true, MetalWelding = true, Mechanics = true,
    Tailoring = true, Fishing = true, Trapping = true, PlantScavenging = true, Sprinting = true, Lightfoot = true, Nimble = true, Sneak = true, Fitness = true, Strength = true }
B.xp = function(a, ctx)
    local perk = str(a.perk, 20)
    if not PERKS[perk] then error("error: unbekannte Fähigkeit", 0) end
    local amount = num(a.amount, 50, 5, 500)
    ctx.player:getXp():AddXP(Perks.FromString(perk), amount)
    say(ctx.player, str(a.text or ("Lehrstunde: " .. perk), 80), true)
    return { perk = perk, amount = amount }
end

---------------------------------------------------------------- fire: Feuer in sicherem Abstand (draußen, nie in einem Gebäude)
B.fire = function(a, ctx)
    local p = ctx.player
    mercy(p, a)
    local pz = math.floor(p:getZ())
    for _ = 1, 30 do
        local x, y = around(math.floor(p:getX()), math.floor(p:getY()), math.floor(num(a.dist, 12, 8, 25)))
        local sq = getCell():getGridSquare(x, y, pz)
        if sq and sq:isOutside() and not sq:getBuilding() and sq:isSolidFloor() then
            IsoFireManager.StartFire(getCell(), sq, true, 100, C.protect and 60 or math.floor(num(a.life, 300, 60, 1000)))
            if C.protect then C.protect.fires[#C.protect.fires + 1] = sq end
            if a.text then say(p, str(a.text, 80), false) end
            return { x = x, y = y }
        end
    end
    error("busy: kein sicherer Ort für ein Feuer", 0)
end

---------------------------------------------------------------- vehicle: Fluchtwagen in der Nähe
B.vehicle = function(a, ctx)
    local p = ctx.player
    local pz = math.floor(p:getZ())
    local list = type(a.cars) == "table" and a.cars or { "Base.CarNormal" }
    for _ = 1, 30 do
        local x, y = around(math.floor(p:getX()), math.floor(p:getY()), 4 + C.rnd(5))
        local sq = getCell():getGridSquare(x, y, pz)
        if sq and sq:isOutside() and sq:isFree(false) and sq:isSolidFloor() then
            local name = str(list[C.rnd(#list) + 1], 60)
            local car = addVehicleDebug(name, IsoDirections.N, nil, sq)
            if not car then error("item: Fahrzeug gibt es in dieser Spielversion nicht", 0) end
            if C.protect then C.protect.cars[#C.protect.cars + 1] = car end
            pcall(function()
                local tank = car:getPartById("GasTank")
                if tank then tank:setContainerContentAmount(tank:getContainerCapacity() * num(a.fuel, 0.3, 0, 1)) end
            end)
            if a.text then say(p, str(a.text, 80), true) end
            return { vehicle = name }
        end
    end
    error("busy: kein freier Platz für ein Fahrzeug", 0)
end

---------------------------------------------------------------- airdrop: Versorgungsabwurf - Gegenstände liegen ein Stück entfernt
-- name (ab 1.4.1): Spenderspur - die Gegenstände tragen den Namen des Zuschauers ("{user}s Vorräte")
B.airdrop = function(a, ctx)
    local p = ctx.player
    local pz = math.floor(p:getZ())
    local list = type(a.items) == "table" and a.items or {}
    for _ = 1, 30 do
        local x, y = around(math.floor(p:getX()), math.floor(p:getY()), math.floor(num(a.dist, 7, 3, 20)))
        local sq = getCell():getGridSquare(x, y, pz)
        if sq and sq:isFree(false) and sq:isSolidFloor() then
            local placed = {}
            local label = str(a.name, 60)
            if label ~= "" then label = string.gsub(label, "{user}", function() return str(ctx.user, 25) end) end
            local named = 0
            for _, alts in ipairs(list) do
                local full = C.findItem(alts)
                if full then
                    local it = sq:AddWorldInventoryItem(full, 0.5, 0.5, 0)
                    if it and label ~= "" and pcall(function() it:setName(label); it:setCustomName(true) end) then
                        named = named + 1
                        if C.tagGift then C.tagGift(it, str(ctx.user, 25), label) end
                    end
                    if C.protect and it then C.protect.world[#C.protect.world + 1] = { sq = sq, item = it } end
                    placed[#placed + 1] = full
                end
            end
            if #placed == 0 then error("item: keiner der Gegenstände existiert", 0) end
            if a.sound then C.playSoundAt(x, y, pz, a.sound) end
            say(p, str(a.text or "Versorgungsabwurf in der Nähe!", 80), true)
            return { placed = placed, x = x, y = y, named = named }
        end
    end
    error("busy: kein freier Platz für den Abwurf", 0)
end

---------------------------------------------------------------- hardcore: echter Biss oder Tod - NUR wenn ChaosCore es ausdrücklich freigibt
-- ChaosCore schickt allow=true nur, wenn der Streamer die Hardcore-Stufe eingeschaltet hat.
B.hardcore = function(a, ctx)
    if a.allow ~= true then error("error: Hardcore ist nicht freigegeben", 0) end
    local p = ctx.player
    local kind = str(a.kind, 12)
    if kind == "bite" then
        local part = LIMBS[C.rnd(#LIMBS) + 1]
        if C.ownWound then C.ownWound() end -- eigene Wunde: zählt nicht in der Statistik
        p:getBodyDamage():getBodyPart(BodyPartType[part]):SetBitten(true, true)
        say(p, str(a.text or "GEBISSEN", 80), false)
        return { kind = kind, part = part }
    elseif kind == "death" then
        say(p, str(a.text or "TODESURTEIL", 80), false)
        pcall(function() p:Kill(p) end)
        if not p:isDead() then pcall(function() p:setHealth(0) end) end
        return { kind = kind, dead = p:isDead() == true }
    end
    error("error: unbekannte Hardcore-Art", 0)
end

---------------------------------------------------------------- protect: Schutz während des Stream-Checks
-- Kein Zuschauer-Baustein (steht nicht im Katalog, nur ChaosCore schickt ihn).
--   on=true:    Figur unverwundbar, Zustand merken; alles, was ChaosCore ab jetzt schickt, wird vorgemerkt.
--   clear=true: vorgemerkte Zombies entfernen (zwischen den Prüfschritten, damit keine Horde wächst).
--   on=false:   alles Vorgemerkte entfernen (Zombies, Geschenke, Abwurf, Fahrzeug, Feuer), Werte, Uhrzeit und
--               Leben zurück, neue Wunden heilen, Schutz aus. Eine echte Infektion von vorher bleibt.
-- Sicherung: Der Schutz endet nach maxSec von selbst, auch wenn ChaosCore abstürzt; beim Laden eines
-- Spielstands, in dem er noch aktiv war, wird er ausgeschaltet.
local PROTECT_STATS = { "HUNGER", "THIRST", "FATIGUE", "ENDURANCE", "PANIC", "STRESS", "BOREDOM", "UNHAPPINESS",
    "ANGER", "DISCOMFORT", "SICKNESS", "FOOD_SICKNESS", "INTOXICATION", "PAIN", "NICOTINE_WITHDRAWAL", "WETNESS" }
local WOUND_FLAGS = {
    { get = function(bp) return bp:scratched() end, clear = function(bp) bp:setScratched(false, true) end },
    { get = function(bp) return bp:isCut() end, clear = function(bp) bp:setCut(false) end },
    { get = function(bp) return bp:bleeding() end, clear = function(bp) bp:setBleedingTime(0) end },
    { get = function(bp) return bp:haveBullet() end, clear = function(bp) bp:setHaveBullet(false, 0) end },
    { get = function(bp) return bp:getFractureTime() > 0 end, clear = function(bp) bp:setFractureTime(0) end },
    { get = function(bp) return bp:getBurnTime() > 0 end, clear = function(bp) bp:setBurnTime(0) end },
    { get = function(bp) return bp:bitten() end, clear = function(bp) bp:SetBitten(false) end },
}
-- Was protectOff nicht zurücksetzen kann (Spiegel zu NO_UNDO in src/games/pz-effects.js)
local NO_UNDO = { xp = true, vehicle_mod = true,
    world_mod = { unlock_doors = true, campfire = true, tvs = true, windows_break = true, open_doors = true, lights_off = true, alarm = true, glass = true },
    player_mod = { haircut = true, drop_shoes = true, drop_pants = true, drop_gloves = true, drop_watch = true, drop_hat = true }, zombie_mod = { outfit = true } }
C.noUndo = function(cmd, args)
    local n = NO_UNDO[cmd]
    if n == true then return true end
    return type(n) == "table" and n[tostring(args and args.kind or "")] == true
end
local function setGod(p, on)
    pcall(function() p:setGodMod(on) end)
    pcall(function() p:setInvincible(on) end)
    pcall(function() p:getModData().ChaosCoreProtect = on or nil end)
end
local function clearZeds(pr)
    local n = 0
    for _, z in ipairs(pr.zeds) do
        local ok = pcall(function() if not z:isDead() then z:removeFromWorld(); z:removeFromSquare(); n = n + 1 end end)
        if not ok then pcall(function() z:setHealth(0) end) end
    end
    pr.zeds = {}
    return n
end
local function protectOff(p)
    local pr = C.protect
    if not pr then return {} end
    C.protect = nil
    C.ticks.protect = nil
    -- zeitlich begrenzte Effekte aus dem Check beenden (Feuerring, Tarnkappe, Zurückspulen ...), bevor aufgeräumt wird
    local ended = 0
    for name, _ in pairs(pr.timers or {}) do
        if C.cleanup[name] then pcall(C.cleanup[name]); C.cleanup[name] = nil end
        if C.ticks[name] then C.ticks[name] = nil; ended = ended + 1 end
    end
    local info = { zombies = clearZeds(pr), items = 0, cars = 0, fires = 0, ended = ended }
    -- versetzt (Sprung): zurück an den Platz vom Anfang des Checks
    if pr.pos and C.moveTo then pcall(C.moveTo, p, pr.pos.x, pr.pos.y, pr.pos.z); info.moved = true end
    pcall(function() p:getStats():set(CharacterStat.PANIC, 0) end)
    for _, it in ipairs(pr.items) do
        if pcall(function() local c = it:getContainer(); if c then c:Remove(it) end end) then info.items = info.items + 1 end
    end
    for _, w in ipairs(pr.world) do pcall(function() w.sq:removeWorldObject(w.item:getWorldItem()) end) end
    for _, car in ipairs(pr.cars) do if pcall(function() car:permanentlyRemove() end) then info.cars = info.cars + 1 end end
    for _, sq in ipairs(pr.fires) do if pcall(function() sq:stopFire() end) then info.fires = info.fires + 1 end end
    -- Ausrüstung wie vorher: Waffenzustand, Batterien, fallengelassene Gegenstände wieder in die Hand
    info.restored = 0
    for _, r in ipairs(pr.restore or {}) do
        local ok = pcall(function()
            if r.cond then r.item:setCondition(r.cond) end
            if r.uses then r.item:setCurrentUsesFloat(r.uses) end
        end)
        if ok then info.restored = info.restored + 1 end
    end
    for _, it in ipairs(pr.dropped or {}) do
        pcall(function()
            local wi = it:getWorldItem()
            if wi then
                local sq = wi:getSquare()
                if sq then sq:transmitRemoveItemFromSquare(wi) end
                pcall(function() wi:removeFromWorld() end)
                it:setWorldItem(nil)
                p:getInventory():AddItem(it)
            end
            if p:getInventory():contains(it) and not p:getPrimaryHandItem() then p:setPrimaryHandItem(it) end
            info.restored = info.restored + 1
        end)
    end
    for _, w in ipairs(pr.worn or {}) do
        pcall(function()
            local it, wi = w.item, w.item:getWorldItem()
            if wi then
                local sq = wi:getSquare()
                if sq then sq:transmitRemoveItemFromSquare(wi) end
                pcall(function() wi:removeFromWorld() end)
                it:setWorldItem(nil)
            end
            if not p:getInventory():contains(it) then p:getInventory():AddItem(it) end
            p:setWornItem(w.loc, it)
            pcall(function() p:resetModelNextFrame() end)
            info.restored = info.restored + 1
        end)
    end
    if pr.slept then pcall(function() p:setAsleep(false) end) end
    if pr.weather then pcall(function() getClimateManager():stopWeatherAndThunder() end); info.weather = true end
    info.lured = pr.lured or 0
    -- neue Wunden heilen (nur die, die es vorher nicht gab; eine echte Infektion von vorher bleibt)
    pcall(function()
        local parts = p:getBodyDamage():getBodyParts()
        for i = 0, parts:size() - 1 do
            local bp, before = parts:get(i), pr.wounds[i] or {}
            for k, w in ipairs(WOUND_FLAGS) do
                local ok, now = pcall(w.get, bp)
                if ok and now and not before[k] then pcall(w.clear, bp) end
            end
        end
        if not pr.infected then
            pcall(function() p:getBodyDamage():setInfected(false); p:getBodyDamage():setInfectionLevel(0) end)
            pcall(function() p:getBodyDamage():setIsFakeInfected(false) end)
        end
    end)
    -- Werte, Uhrzeit, Leben wie vorher
    local stats = p:getStats()
    for name, v in pairs(pr.stats) do pcall(function() stats:set(CharacterStat[name], v) end) end
    if pr.hour then pcall(function() getGameTime():setTimeOfDay(pr.hour) end) end
    if pr.healthOk ~= false then pcall(function() p:getBodyDamage():setOverallBodyHealth(pr.health) end) end
    setGod(p, false)
    say(p, "Stream-Check fertig", true)
    return info
end

B.protect = function(a, ctx)
    local p = ctx.player
    if a.on == true then
        if C.protect then clearZeds(C.protect) else
            local pr = { zeds = {}, items = {}, world = {}, cars = {}, fires = {}, stats = {}, wounds = {}, restore = {}, dropped = {} }
            local stats = p:getStats()
            for _, name in ipairs(PROTECT_STATS) do
                pcall(function() if CharacterStat[name] then pr.stats[name] = stats:get(CharacterStat[name]) end end)
            end
            pr.health, pr.healthOk = C.health(p)
            pcall(function() pr.hour = getGameTime():getTimeOfDay() end)
            pcall(function() pr.infected = p:getBodyDamage():IsInfected() == true end)
            pcall(function()
                local parts = p:getBodyDamage():getBodyParts()
                for i = 0, parts:size() - 1 do
                    local bp, w = parts:get(i), {}
                    for k, f in ipairs(WOUND_FLAGS) do local ok, v = pcall(f.get, bp); w[k] = ok and v == true end
                    pr.wounds[i] = w
                end
            end)
            C.protect = pr
        end
        C.protect.strict = a.strict == true
        setGod(p, true)
        local untilAt = C.now() + num(a.maxSec, 900, 60, 3600)
        C.ticks.protect = function(now) if now >= untilAt then local pl = C.player(); if pl then protectOff(pl) end; return true end end
        say(p, "Stream-Check: Figur ist geschützt", true)
        return { on = true, god = true }
    end
    if a.clear == true then
        local n = C.protect and clearZeds(C.protect) or 0
        if C.protect then setGod(p, true) end
        return { cleared = n }
    end
    return protectOff(p)
end
Events.OnGameStart.Add(function()
    local p = C.player()
    if p and p:getModData().ChaosCoreProtect then setGod(p, false) end
end)

---------------------------------------------------------------- stop: Not-Aus aus ChaosCore
-- Kein Zuschauer-Baustein (steht nicht im Katalog): beendet laufende Wellen. Erschienene Zombies bleiben.
B.stop = function(a, ctx)
    local stopped = {}
    local keep = C.ticks.protect -- der Stream-Check-Schutz bleibt, bis ChaosCore ihn beendet (oder er abläuft)
    for name, _ in pairs(C.ticks) do if name ~= "protect" then stopped[#stopped + 1] = name end end
    C.ticks = { protect = keep }
    for name, fn in pairs(C.cleanup) do pcall(fn); C.cleanup[name] = nil end
    if #stopped > 0 then say(ctx.player, "Not-Aus", true) end
    return { stopped = stopped }
end

---------------------------------------------------------------- Prüfung beim Start: welche Gegenstände fehlen?
-- ChaosCore schreibt die Gegenstandsliste seines Katalogs nach chaoscore_items.json; fehlende melden wir im Herzschlag.
local function checkItems()
    local text = C.readFile("chaoscore_items.json")
    local doc = text and CCJson.decode(text)
    local missing = {}
    if type(doc) == "table" and type(doc.items) == "table" then
        for _, alts in ipairs(doc.items) do
            if not C.findItem(alts) then missing[#missing + 1] = type(alts) == "table" and tostring(alts[1]) or tostring(alts) end
        end
    end
    C.missing = missing
end
Events.OnGameStart.Add(function() pcall(checkItems) end)
C.checkItems = checkItems
