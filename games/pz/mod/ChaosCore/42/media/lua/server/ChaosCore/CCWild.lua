-- ChaosCore-Bausteine ab Mod 1.7.0: Feuerring, Mutprobe, Versetzen, Gegenstandsregen.
-- Eigene Erfindungen (Feuerring, Mutprobe) und Ideen nach der "Chaos Mod" von clixff (MIT-Lizenz: Teleport,
-- Zurückspulen, Regen aus Gegenständen), hier neu geschrieben für unsere Regeln: jeder Wert begrenzt, alles zeitlich
-- Begrenzte endet von selbst und beim Not-Aus, nichts tötet die Figur direkt, Feuer nie an Gebäuden.
if isClient() then return end
require "ChaosCore/CCBridge"
require "ChaosCore/CCEffects"
require "ChaosCore/CCMore"

local C = ChaosCore
local B = C.blocks
local num, str = C.num, C.str

local function say(p, a, good, fallback)
    local t = a.text and str(a.text, 80) or fallback
    if t then C.say(p, t, good) end
end
local function sqAt(x, y, z) return getCell():getGridSquare(x, y, z) end
local function floor(v) return math.floor(v) end

---------------------------------------------------------------- Hilfen: Feuer
local function burning(sq)
    local objs = sq:getObjects()
    for i = 0, objs:size() - 1 do if instanceof(objs:get(i), "IsoFire") then return true end end
    return false
end
-- Feuer nie an Häusern: kein Gebäude im Abstand d um das Feld (Brand der Basis ließe sich nicht zurücknehmen)
local function nearBuilding(x, y, z, d)
    for dx = -d, d do
        for dy = -d, d do
            local s = sqAt(x + dx, y + dy, z)
            if s and s:getBuilding() then return true end
        end
    end
    return false
end
local function ringTiles(cx, cy, r)
    local out, seen = {}, {}
    local steps = math.max(24, floor(2 * math.pi * r * 2))
    for i = 0, steps - 1 do
        local ang = i * 2 * math.pi / steps
        local x, y = floor(cx + math.cos(ang) * r + 0.5), floor(cy + math.sin(ang) * r + 0.5)
        local k = x .. ":" .. y
        if not seen[k] then seen[k] = true; out[#out + 1] = { x = x, y = y, k = k } end
    end
    return out
end

---------------------------------------------------------------- fire_ring: Feuerring - überlebe die Zeit
-- Ein Kreis aus Feuer um die Figur (draußen, nie an Gebäuden). Innen bleibt es sicher: Feuer, das nach innen
-- (oder über den Ring hinaus) springt, wird jede Sekunde gelöscht. Optional schrumpft der Ring bis minRadius,
-- und Zombies kommen von außen (sie müssen durchs Feuer). Am Ende geht jedes Feuer des Rings aus.
C.counts.ringSurvived = C.counts.ringSurvived or 0
B.fire_ring = function(a, ctx)
    local p = ctx.player
    C.mercy(p, a)
    if C.ticks.fire_ring then error("busy: Feuerring läuft schon", 0) end
    if p:getVehicle() then error("busy: nicht im Auto", 0) end
    local here = p:getCurrentSquare()
    if not here or not here:isOutside() or here:getBuilding() then error("busy: nur draußen", 0) end
    local r = floor(num(a.radius, 6, 4, 12))
    local minR = math.min(r, floor(num(a.minRadius, 3, 3, 8)))
    local sec = num(a.seconds, 120, 30, 600)
    local shrink = a.shrink == true and minR < r
    local cx, cy, cz = floor(p:getX()), floor(p:getY()), floor(p:getZ())
    local lit, cur = {}, 0 -- k -> Feld; aktueller Radius

    -- Welche Felder des Rings dürfen brennen?
    local function allowed(rad)
        local ok, all = {}, ringTiles(cx, cy, rad)
        for _, t in ipairs(all) do
            local sq = sqAt(t.x, t.y, cz)
            if sq and sq:isOutside() and not sq:getBuilding() and sq:isSolidFloor() and not nearBuilding(t.x, t.y, cz, 2) then
                t.sq = sq; ok[#ok + 1] = t
            end
        end
        return ok, #all
    end
    local first, total = allowed(r)
    if #first < total * 0.6 then error("busy: zu nah an Gebäuden für einen Feuerring", 0) end

    local function ignite(t)
        lit[t.k] = t.sq
        if not burning(t.sq) then
            IsoFireManager.StartFire(getCell(), t.sq, true, 100, C.protect and 60 or 400)
            if C.protect then C.protect.fires[#C.protect.fires + 1] = t.sq end
        end
    end
    local function build(rad, tiles)
        local want = {}
        for _, t in ipairs(tiles or allowed(rad)) do want[t.k] = t end
        for k, sq in pairs(lit) do if not want[k] then pcall(function() sq:stopFire() end); lit[k] = nil end end
        for _, t in pairs(want) do pcall(ignite, t) end
        cur = rad
    end
    -- Feuer, das nicht zum Ring gehört (übergesprungen, brennende Zombies), im Umkreis löschen
    local function contain(rad)
        local box = rad + 3
        for x = cx - box, cx + box do
            for y = cy - box, cy + box do
                local sq = sqAt(x, y, cz)
                if sq and not lit[x .. ":" .. y] and burning(sq) then pcall(function() sq:stopFire() end) end
            end
        end
    end

    build(r, first)
    local n = 0
    if (tonumber(a.zombies) or 0) > 0 then
        local room = floor(num(a.maxActive, 20, 1, 120)) - C.aliveSpawned()
        local want = math.min(floor(num(a.zombies, 0, 0, 20)), room)
        if want > 0 then n = C.spawnGroup(p, want, { minDist = math.min(40, r + 6), maxDist = math.min(50, r + 12), behind = false }) end
    end
    say(p, a, false, "Überlebe den Feuerring!")
    local startT, endT, lastAnnounce, nextFull = C.now(), C.now() + sec, C.now(), 0
    -- Erloschene Ringfelder alle 0,2 s neu entzünden: Feuer im Spiel brennt nur eine Weile und geht dann aus.
    -- Mit nur einer Prüfung pro Sekunde fehlte ein Feld bis zu 1 s lang (sichtbares Flackern im Stream).
    -- Schrumpfen, Löschen übergesprungener Feuer und Ansagen bleiben bei einmal pro Sekunde (größerer Suchbereich).
    C.every("fire_ring", sec, 0.2, function(pl, now)
        if now >= nextFull then
            nextFull = now + 1
            local rad = r
            if shrink then rad = math.max(minR, r - floor((r - minR) * (now - startT) / sec + 0.0001)) end
            if rad ~= cur then build(rad); C.say(pl, "Der Ring wird enger!", false) end
            contain(cur)
            if now - lastAnnounce >= 30 and endT - now > 5 then lastAnnounce = now; C.say(pl, "Noch " .. floor(endT - now) .. " s", false) end
        end
        for _, sq in pairs(lit) do if not burning(sq) then pcall(function() IsoFireManager.StartFire(getCell(), sq, true, 100, C.protect and 60 or 400) end) end end
    end, function()
        for _, sq in pairs(lit) do pcall(function() sq:stopFire() end) end
        pcall(contain, math.max(cur, r))
        lit = {}
        local pl = C.player()
        if C.now() >= endT - 1.5 and pl and not pl:isDead() then
            C.counts.ringSurvived = C.counts.ringSurvived + 1
            C.say(pl, "Feuerring überlebt!", true)
        end
    end)
    return { radius = r, minRadius = shrink and minR or r, seconds = sec, tiles = #first, zombies = n }
end

---------------------------------------------------------------- warp: Versetzen
-- hop:    Sprung an einen freien Platz minDist-maxDist Felder entfernt, gleiche Etage; drinnen nur im selben
--         Gebäude, draußen nur draußen (nie in ein verschlossenes Haus). escape=true: Hilfe, ohne Gnadenregel,
--         Ziel ohne Zombies im Umkreis von 6 Feldern.
-- rewind: Platz merken, nach seconds Sekunden zurück dorthin (Not-Aus bricht ab, im Auto fällt es aus).
function C.moveTo(p, x, y, z)
    local fx, fy = x + 0.5, y + 0.5
    p:setX(fx); p:setY(fy); p:setZ(z)
    pcall(function() p:setLx(fx); p:setLy(fy); p:setLz(z) end)
    pcall(function() local s = sqAt(x, y, z); if s then p:setCurrent(s) end end)
end
local function zombiesAt(x, y, r)
    local n = 0
    local list = getCell():getZombieList()
    for i = 0, list:size() - 1 do
        local z = list:get(i)
        if z and not z:isDead() then
            local dx, dy = z:getX() - x, z:getY() - y
            if dx * dx + dy * dy <= r * r then n = n + 1 end
        end
    end
    return n
end
local function rememberPos(p)
    if C.protect and not C.protect.pos then C.protect.pos = { x = floor(p:getX()), y = floor(p:getY()), z = floor(p:getZ()) } end
end
B.warp = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 12)
    if kind ~= "hop" and kind ~= "rewind" then error("error: unbekannte Art " .. kind, 0) end
    if p:getVehicle() then error("busy: nicht im Auto", 0) end
    local escape = a.escape == true and kind == "hop"
    if not escape then C.mercy(p, a) end
    local px, py, pz = floor(p:getX()), floor(p:getY()), floor(p:getZ())
    if kind == "rewind" then
        local sec = num(a.seconds, 30, 5, 120)
        local endT = C.now() + sec
        rememberPos(p)
        C.timed("warp_rewind", sec, function()
            if C.now() < endT - 0.5 then return end -- Not-Aus: nicht zurückziehen
            local pl = C.player()
            if not pl or pl:isDead() then return end
            if pl:getVehicle() then C.say(pl, "Zurückspulen fällt aus (im Auto)", true); return end
            C.moveTo(pl, px, py, pz)
            C.say(pl, "Zurückgespult!", false)
        end)
        say(p, a, false, "In " .. floor(sec) .. " s geht es hierher zurück")
        return { kind = kind, seconds = sec }
    end
    local here = p:getCurrentSquare()
    local inside = here and (not here:isOutside() or here:getBuilding() ~= nil)
    local own = here and here:getBuilding()
    local minD = floor(num(a.minDist, 6, 5, 30))
    local maxD = math.max(minD, floor(num(a.maxDist, 15, 6, 40)))
    for _ = 1, 60 do
        local x, y = C.around(px, py, minD + C.rnd(maxD - minD + 1))
        local sq = sqAt(x, y, pz)
        if sq and sq:isSolidFloor() and sq:isFree(false) then
            local b = sq:getBuilding()
            local fits
            if inside then fits = own ~= nil and b == own else fits = sq:isOutside() and b == nil end
            if fits and (not escape or zombiesAt(x, y, 6) == 0) then
                rememberPos(p)
                C.moveTo(p, x, y, pz)
                say(p, a, escape and true or false, escape and "Weg hier!" or "Huch?!")
                return { kind = kind, x = x, y = y, escape = escape }
            end
        end
    end
    error("busy: kein freier Platz zum Versetzen", 0)
end

---------------------------------------------------------------- item_rain: Gegenstände regnen um die Figur herum
B.item_rain = function(a, ctx)
    local p = ctx.player
    if C.ticks.item_rain then error("busy: es regnet schon Gegenstände", 0) end
    local fulls = {}
    for _, alts in ipairs(type(a.items) == "table" and a.items or {}) do
        local full = C.findItem(alts)
        if full then fulls[#fulls + 1] = full end
    end
    if #fulls == 0 then error("item: keiner der Gegenstände existiert", 0) end
    local count = floor(num(a.count, 10, 1, 30))
    local r = floor(num(a.radius, 5, 2, 10))
    local sec = num(a.seconds, 8, 2, 60)
    local label = str(a.name, 60)
    if label ~= "" then label = string.gsub(label, "{user}", function() return str(ctx.user, 25) end) end
    local user = str(ctx.user, 25)
    local made = 0
    local function drop(pl)
        if made >= count then return end
        local pz = floor(pl:getZ())
        for _ = 1, 10 do
            local x, y = C.around(floor(pl:getX()), floor(pl:getY()), 1 + C.rnd(r))
            local sq = sqAt(x, y, pz)
            if sq and sq:isSolidFloor() and sq:isFree(false) then
                local full = fulls[C.rnd(#fulls) + 1]
                local it = sq:AddWorldInventoryItem(full, C.rnd(10) / 10, C.rnd(10) / 10, 0)
                if it and label ~= "" and pcall(function() it:setName(label); it:setCustomName(true) end) and C.tagGift then C.tagGift(it, user, label) end
                if C.protect and it then C.protect.world[#C.protect.world + 1] = { sq = sq, item = it } end
                made = made + 1
                if a.sound and made == 1 then C.playSoundAt(x, y, pz, a.sound) end
                return
            end
        end
    end
    drop(p)
    C.every("item_rain", sec + 1, math.max(0.2, sec / count), drop)
    say(p, a, true)
    return { count = count, kinds = #fulls, seconds = sec }
end

---------------------------------------------------------------- challenge: Mutprobe - Ziel in der Zeit
-- kills:    goal Zombies erledigen, bevor die Zeit um ist
-- pacifist: die ganze Zeit keinen Treffer setzen
-- quiet:    die ganze Zeit nicht rennen und nicht sprinten
-- Geschafft: Belohnung (Gegenstände mit Spendernamen, etwas Gesundheit). Nicht geschafft: Strafe
-- (Lärm lockt Zombies - mit Gnadenregel zum Zeitpunkt der Strafe -, oder Panik, oder nichts).
C.counts.chWon = C.counts.chWon or 0
C.counts.chLost = C.counts.chLost or 0
local CH = { kills = true, pacifist = true, quiet = true }
local PENALTY = { none = true, noise = true, panic = true }
B.challenge = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 12)
    if not CH[kind] then error("error: unbekannte Mutprobe " .. kind, 0) end
    if C.ticks.challenge then error("busy: eine Mutprobe läuft schon", 0) end
    local penalty = str(a.penalty or "noise", 8)
    if not PENALTY[penalty] then error("error: unbekannte Strafe", 0) end
    local sec = num(a.seconds, 60, 15, 300)
    local goal = floor(num(a.goal, 5, 1, 50))
    local evs = { "OnZombieDead", "OnWeaponHitCharacter" }
    for _, e in ipairs(evs) do if not Events[e] then error("error: diese Spielversion kennt das Ereignis " .. e .. " nicht", 0) end end
    local kills, failed = 0, false
    local onDead = function(z)
        local ok, by = pcall(function() return z:getAttackedBy() end)
        if ok and by ~= nil and by == C.player() then kills = kills + 1 end
    end
    local onHit = function(att, target)
        if kind == "pacifist" and att ~= nil and att == C.player() then failed = true end
    end
    Events.OnZombieDead.Add(onDead)
    Events.OnWeaponHitCharacter.Add(onHit)
    local function unhook()
        Events.OnZombieDead.Remove(onDead)
        Events.OnWeaponHitCharacter.Remove(onHit)
    end
    local function win(pl)
        C.counts.chWon = C.counts.chWon + 1
        local given = 0
        if type(a.items) == "table" and #a.items > 0 then
            local ok = pcall(B.give, { items = a.items, name = a.name, count = 1 }, { player = pl, user = ctx.user })
            if ok then given = #a.items end
        end
        local heal = num(a.rewardHeal, 0, 0, 30)
        if heal > 0 then pcall(function() pl:getBodyDamage():AddGeneralHealth(heal) end) end
        C.say(pl, given > 0 and "Mutprobe geschafft! Belohnung im Inventar" or "Mutprobe geschafft!", true)
    end
    local function lose(pl)
        C.counts.chLost = C.counts.chLost + 1
        if penalty == "noise" then
            local ok = pcall(C.mercy, pl, a)
            if ok and not C.protect then addSound(pl, floor(pl:getX()), floor(pl:getY()), floor(pl:getZ()), 40, 100)
            elseif C.protect then C.protect.lured = (C.protect.lured or 0) + 1 end
            C.say(pl, ok and "Nicht geschafft! Das hat jeder gehört ..." or "Nicht geschafft! (Gnade: keine Strafe)", false)
        elseif penalty == "panic" then
            pcall(function() C.setStat(pl:getStats(), "PANIC", 0.5) end)
            C.say(pl, "Nicht geschafft!", false)
        else
            C.say(pl, "Nicht geschafft!", false)
        end
    end
    C.trackTimer("challenge")
    local endT, nextInfo = C.now() + sec, C.now() + 15
    C.cleanup.challenge = unhook
    C.ticks.challenge = function(now)
        local pl = C.player()
        if not pl or pl:isDead() then unhook(); C.cleanup.challenge = nil; return true end
        if kind == "quiet" then
            local ok, loud = pcall(function() return pl:isRunning() or pl:isSprinting() end)
            if ok and loud then failed = true end
        end
        local done, won = false, false
        if failed then done = true
        elseif kind == "kills" and kills >= goal then done, won = true, true
        elseif now >= endT then done, won = true, kind ~= "kills" end
        if done then
            unhook(); C.cleanup.challenge = nil
            if won then win(pl) else lose(pl) end
            return true
        end
        if now >= nextInfo then
            nextInfo = now + 15
            local left = floor(endT - now)
            C.say(pl, kind == "kills" and ("Noch " .. (goal - kills) .. " Zombies, " .. left .. " s") or ("Durchhalten: noch " .. left .. " s"), false)
        end
        return false
    end
    local intro = { kills = goal .. " Zombies in " .. floor(sec) .. " s!", pacifist = floor(sec) .. " s keinen Schlag!", quiet = floor(sec) .. " s nicht rennen!" }
    say(p, a, false, "Mutprobe: " .. intro[kind])
    return { kind = kind, seconds = sec, goal = kind == "kills" and goal or nil, penalty = penalty }
end

---------------------------------------------------------------- Laden eines Spielstands: hängengebliebene Zustände lösen
-- Wurde mitten in Tarnkappe oder Unverwundbar gespeichert, endet der Zustand beim Laden (der Timer lief ja nicht mit).
Events.OnGameStart.Add(function()
    local p = C.player()
    if not p then return end
    local md = p:getModData()
    if md.ChaosCoreGhost then pcall(function() p:setGhostMode(false) end); md.ChaosCoreGhost = nil end
    if md.ChaosCoreGod and not md.ChaosCoreProtect then
        pcall(function() p:setGodMod(false) end); pcall(function() p:setInvincible(false) end)
        md.ChaosCoreGod = nil
    end
end)
