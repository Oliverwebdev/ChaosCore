-- ChaosCore-Statistik: zählt mit, was die Figur im Spiel erlebt (Strecke, Schüsse, Treffer, Wunden,
-- Erfahrung, Schlaf). Die Zähler laufen seit dem Start der Mod und gehen im Herzschlag als "track" an
-- ChaosCore, das die Unterschiede für Figur, Stream und Season rechnet. Jede Abfrage ist pcall-geschützt:
-- Was es in einer Spielversion nicht gibt, bleibt 0 - der Herzschlag läuft immer weiter.
-- Wunden, die ChaosCore selbst zufügt (Kratzer-Effekt, Scheinbiss, Hardcore), zählen nicht mit.
if isClient() then return end
require "ChaosCore/CCBridge"

local C = ChaosCore

C.track = C.track or {
    walked = 0, driven = 0,             -- Felder (1 Feld ≈ 1 m)
    shots = 0, swings = 0, hits = 0,    -- Schüsse, Nahkampf-Schläge, Treffer an Zombies
    scratches = 0, cuts = 0, bites = 0, bullets = 0, fractures = 0, burns = 0,
    hpLost = 0, xp = 0, levels = 0, slept = 0, -- slept in Spielstunden (x10, ganzzahlig)
}
local T = C.track

local MAX_STEP = 40 -- weiter als 40 Felder in einer Sekunde = Teleport/Laden, zählt nicht
local WOUNDS = { { "scratches", "scratched" }, { "cuts", "isCut" }, { "bites", "bitten" }, { "bullets", "haveBullet" },
    { "fractures", function(bp) return bp:getFractureTime() > 0 end }, { "burns", function(bp) return bp:getBurnTime() > 0 end } }

local last = { x = nil, y = nil, hp = nil, wounds = {}, worldH = nil, at = 0, woundAt = 0 }

-- ChaosCore-Effekte melden ihre eigenen Wunden hier an (nächste Runde der Wundprüfung zählt sie nicht)
function C.ownWound() last.skipWounds = true; C.ownWoundAt = C.now() end

local function is(p, x) return p ~= nil and x ~= nil and p == x end

local function sample(now)
    local p = C.player()
    if not p then last.x, last.hp = nil, nil; last.wounds = {}; return end
    -- Strecke zu Fuß / im Fahrzeug
    pcall(function()
        local x, y = p:getX(), p:getY()
        if last.x then
            local dx, dy = x - last.x, y - last.y
            local d = math.sqrt(dx * dx + dy * dy)
            if d > 0.05 and d < MAX_STEP then
                if p:getVehicle() then T.driven = T.driven + d else T.walked = T.walked + d end
            end
        end
        last.x, last.y = x, y
    end)
    -- Schaden eingesteckt (Rückgang der Gesundheit)
    local hp = C.health(p)
    if last.hp and hp < last.hp then T.hpLost = T.hpLost + (last.hp - hp) end
    last.hp = hp
    -- Schlaf (Spielstunden)
    pcall(function()
        local wh = getGameTime():getWorldAgeHours()
        if last.worldH and p:isAsleep() and wh > last.worldH and wh - last.worldH < 24 then
            T.slept = T.slept + (wh - last.worldH)
        end
        last.worldH = wh
    end)
    -- Neue Wunden: nur alle 3 s alle Körperteile ansehen
    if now < last.woundAt then return end
    last.woundAt = now + 3
    local skip = last.skipWounds; last.skipWounds = false
    pcall(function()
        local parts = p:getBodyDamage():getBodyParts()
        for i = 0, parts:size() - 1 do
            local bp = parts:get(i)
            local prev = last.wounds[i] or {}
            local cur = {}
            for _, w in ipairs(WOUNDS) do
                local ok, v = pcall(function() if type(w[2]) == "function" then return w[2](bp) end return bp[w[2]](bp) end)
                cur[w[1]] = ok and v == true
                if cur[w[1]] and not prev[w[1]] and last.seen and not skip then T[w[1]] = T[w[1]] + 1 end
            end
            last.wounds[i] = cur
        end
        last.seen = true
    end)
end

-- ---------- Gegenstände mit Geschichte ----------
-- Gegenstände mit Widmung ("{user}s Axt") tragen den Spender in ModData (C.tagGift, aus give/airdrop).
-- Die Mod zählt die Zombies, die damit fallen, und meldet Meilensteine und das Zerbrechen einmalig
-- im Herzschlag (stories). ChaosCore macht daraus Chronik-Zeilen ("Lenas Axt fiel nach 41 Zombies").
C.stories = C.stories or { n = 0, list = {} }
local STORY_KEEP = 10
local MILESTONES = { [10] = true, [25] = true, [50] = true, [100] = true, [250] = true, [500] = true, [1000] = true }
local function story(k, md)
    local S = C.stories
    S.n = S.n + 1
    S.list[#S.list + 1] = { id = S.n, k = k, name = tostring(md.ccName or ""), giver = tostring(md.ccGiver or ""), kills = tonumber(md.ccKills) or 0 }
    while #S.list > STORY_KEEP do table.remove(S.list, 1) end
end
function C.storyDoc() return { n = C.stories.n, list = C.stories.list } end

function C.tagGift(item, user, label)
    if not item or not user or user == "" then return false end
    return pcall(function()
        local md = item:getModData()
        md.ccGiver = string.sub(tostring(user), 1, 25)
        md.ccName = string.sub(tostring(label or ""), 1, 60)
        md.ccKills = md.ccKills or 0
    end)
end

local function giftOf(item)
    if not item then return nil end
    local ok, md = pcall(function() return item:getModData() end)
    if ok and type(md) == "table" and md.ccGiver then return md end
    return nil
end

local function isBroken(item)
    local ok, v = pcall(function() return item:isBroken() == true or item:getCondition() <= 0 end)
    return ok and v
end

-- Zerbrochen? Nur den Gegenstand in der Hand und den zuletzt benutzten prüfen (billig, alle 3 s)
local function checkFall(p)
    local cur = nil
    pcall(function() cur = p:getPrimaryHandItem() end)
    if giftOf(cur) then last.gift = cur end
    local it = last.gift
    local md = giftOf(it)
    if md and not md.ccFallen and isBroken(it) then
        md.ccFallen = true
        story("fall", md)
        last.gift = nil
    end
end

local function onZombieDead(zombie)
    local p = C.player()
    if not p or not zombie then return end
    local ok, by = pcall(function() return zombie:getAttackedBy() end)
    if not ok or not is(by, p) then return end -- nicht lesbar = nicht zählen
    local w = nil
    pcall(function() w = p:getPrimaryHandItem() end)
    local md = giftOf(w)
    if not md or md.ccFallen then return end
    md.ccKills = (tonumber(md.ccKills) or 0) + 1
    last.gift = w
    local ms = (C.opts and C.opts.ms and next(C.opts.ms)) and C.opts.ms or MILESTONES -- von ChaosCore eingestellt, sonst Standard
    if ms[md.ccKills] then story("kills", md) end
end

local function onTick()
    local now = C.now()
    if now < last.at then return end
    last.at = now + 1
    if isGamePaused() == true then return end
    pcall(sample, now)
    if now >= (last.fallAt or 0) then
        last.fallAt = now + 3
        local p = C.player()
        if p then pcall(checkFall, p) end
    end
end

local function onSwing(who, weapon)
    if not is(who, C.player()) then return end
    local ranged = false
    pcall(function() ranged = weapon ~= nil and weapon:isRanged() == true end)
    if ranged then T.shots = T.shots + 1 else T.swings = T.swings + 1 end
end

local function onHit(who, target, weapon, damage)
    if is(who, C.player()) then T.hits = T.hits + 1 end
end

local function onXp(who, perk, amount)
    if is(who, C.player()) then T.xp = T.xp + (tonumber(amount) or 0) end
end

local function onLevel(who, perk, level, up)
    if is(who, C.player()) and up ~= false then T.levels = T.levels + 1 end
end

-- Für den Herzschlag: ganze Zahlen, Strecke in Metern
function C.trackDoc()
    return {
        walked = math.floor(T.walked), driven = math.floor(T.driven),
        shots = T.shots, swings = T.swings, hits = T.hits,
        scratches = T.scratches, cuts = T.cuts, bites = T.bites, bullets = T.bullets, fractures = T.fractures, burns = T.burns,
        hpLost = math.floor(T.hpLost), xp = math.floor(T.xp), levels = T.levels, slept = math.floor(T.slept * 10) / 10,
    }
end

C.trackHandlers = C.trackHandlers or {}
for ev, fn in pairs(C.trackHandlers) do if Events[ev] then Events[ev].Remove(fn) end end
C.trackHandlers = { OnTick = onTick, OnWeaponSwing = onSwing, OnWeaponHitCharacter = onHit, AddXP = onXp, LevelPerk = onLevel, OnZombieDead = onZombieDead }
-- Welche Spielereignisse sich anmelden ließen: fehlt eins in einer Spielversion, meldet der Herzschlag es
-- (trackMissing), und das Dashboard zeigt "nicht verfügbar" statt stiller Nullen.
C.trackMissing = {}
for ev, fn in pairs(C.trackHandlers) do
    local ok = Events[ev] ~= nil and pcall(Events[ev].Add, fn)
    if not ok then C.trackMissing[#C.trackMissing + 1] = ev end
end
table.sort(C.trackMissing)
