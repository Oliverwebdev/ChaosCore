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

-- Gnadenregel: kein neuer Druck, wenn es ohnehin eng ist (Werte kommen aus ChaosCore, Balance-Modell)
local function mercy(p, a)
    local hp = C.health(p)
    if hp < num(a.mercyHp, 35, 5, 95) then error("mercy: Leben zu niedrig", 0) end
    if C.zombiesNear(p, 15) >= num(a.mercyNear, 12, 1, 200) then error("mercy: schon genug Zombies in der Nähe", 0) end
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
                end
                pcall(function() sendAddItemToContainer(inv, item) end)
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
    UNHAPPINESS = true, PAIN = true, ENDURANCE = true, WETNESS = true }
B.stat = function(a, ctx)
    local name = str(a.stat, 20)
    if not STAT_OK[name] then error("error: Wert nicht erlaubt", 0) end
    local st = CharacterStat[name]
    local stats = ctx.player:getStats()
    local lo, hi = st:getMinimumValue(), st:getMaximumValue()
    local v = stats:get(st) + num(a.delta, 0, -1, 1) * (hi - lo)
    if v < lo then v = lo end
    if v > hi then v = hi end
    stats:set(st, v)
    if a.text then say(ctx.player, str(a.text, 80), a.good) end
    return { stat = name, value = v }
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
    bp:setScratched(true, true) -- zweiter Wert: ohne Infektion
    if a.text then say(p, str(a.text, 80), false) end
    return { part = part }
end

---------------------------------------------------------------- noise: Lärm lockt Zombies an
B.noise = function(a, ctx)
    local p = ctx.player
    mercy(p, a)
    local r = math.floor(num(a.radius, 25, 5, 60))
    addSound(p, math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ()), r, math.floor(num(a.volume, 60, 10, 100)))
    if a.text then say(p, str(a.text, 80), false) end
    return { radius = r }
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
        if behind and (fx ~= 0 or fy ~= 0) then ang = base + math.pi + (C.rnd(121) - 60) * math.pi / 180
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

function C.spawnGroup(p, count, a)
    local x, y, z = spawnSpot(p, math.floor(num(a.minDist, 14, 6, 40)), math.floor(num(a.maxDist, 22, 8, 50)), a.behind ~= false)
    if not x then return 0 end
    local outfit = nil
    if type(a.outfit) == "string" and a.outfit ~= "" then outfit = str(a.outfit, 40) end
    local list = addZombiesInOutfit(x, y, z, count, outfit, 50)
    local n = 0
    if list then
        for i = 0, list:size() - 1 do
            local zed = list:get(i)
            C.spawned[#C.spawned + 1] = zed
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
    local n = C.spawnGroup(p, math.min(want, room), a)
    if n == 0 then error("busy: kein freier Platz für Zombies gefunden", 0) end
    if a.text then say(p, str(a.text, 80), false) end
    return { spawned = n }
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

---------------------------------------------------------------- stop: Not-Aus aus ChaosCore
-- Kein Zuschauer-Baustein (steht nicht im Katalog): beendet laufende Wellen. Erschienene Zombies bleiben.
B.stop = function(a, ctx)
    local stopped = {}
    for name, _ in pairs(C.ticks) do stopped[#stopped + 1] = name end
    C.ticks = {}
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
