-- ChaosCore-Bausteine ab Mod 1.4.0: Zombies beeinflussen, Figur, Umgebung, Fahrzeug.
-- Ideen teils nach der "Chaos Mod" von clixff (MIT-Lizenz), hier neu geschrieben für unsere Regeln:
-- jeder Wert begrenzt, alles zeitlich Begrenzte endet von selbst (und beim Not-Aus), nichts tötet die Figur,
-- nichts löscht Gegenstände dauerhaft. Fehler kommen wie in CCEffects als "art: Text" zurück.
if isClient() then return end
require "ChaosCore/CCBridge"
require "ChaosCore/CCEffects"

local C = ChaosCore
local B = C.blocks
local num, str = C.num, C.str

local function say(p, a, good)
    if a.text then C.say(p, str(a.text, 80), good) end
end

-- Alle Zombies (lebend) im Umkreis r um die Figur
local function forZombies(p, r, fn)
    local n = 0
    local px, py = p:getX(), p:getY()
    local list = getCell():getZombieList()
    for i = 0, list:size() - 1 do
        local z = list:get(i)
        if z and not z:isDead() then
            local dx, dy = z:getX() - px, z:getY() - py
            if dx * dx + dy * dy <= r * r and pcall(fn, z) then n = n + 1 end
        end
    end
    return n
end
C.forZombies = forZombies

-- Alle Objekte auf den Feldern im Umkreis r (gleiche Etage)
local function forObjects(p, r, fn)
    local cx, cy, cz = math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ())
    for x = cx - r, cx + r do
        for y = cy - r, cy + r do
            local sq = getCell():getGridSquare(x, y, cz)
            if sq then
                local objs = sq:getObjects()
                for i = objs:size() - 1, 0, -1 do pcall(fn, objs:get(i), sq) end
            end
        end
    end
end

-- Zeitlich begrenzt mit Takt: fn(p, now) alle interval Sekunden, undo() am Ende oder beim Not-Aus
local function every(name, sec, interval, fn, undo)
    if C.cleanup[name] then pcall(C.cleanup[name]); C.cleanup[name] = nil end
    C.trackTimer(name)
    local untilT = C.now() + sec
    local nextT = 0
    C.cleanup[name] = undo or function() end
    C.ticks[name] = function(now)
        if now >= untilT then
            if C.cleanup[name] then pcall(C.cleanup[name]); C.cleanup[name] = nil end
            return true
        end
        if now >= nextT then
            nextT = now + interval
            local p = C.player()
            if p then fn(p, now) end
        end
        return false
    end
end

-- Zeitlich begrenzt an einem Spiel-Ereignis hängen
local function hook(name, sec, ev, fn)
    if not Events[ev] then error("error: diese Spielversion kennt das Ereignis " .. ev .. " nicht", 0) end
    if C.cleanup[name] then pcall(C.cleanup[name]); C.cleanup[name] = nil end
    Events[ev].Add(fn)
    every(name, sec, 3600, function() end, function() Events[ev].Remove(fn) end)
end

C.every = every; C.hook = hook; C.forObjects = forObjects

local function isPlayer(x) return x ~= nil and x == C.player() end
local function isZombie(x) return x ~= nil and instanceof(x, "IsoZombie") end

---------------------------------------------------------------- zombie_mod: Zombies in der Nähe beeinflussen
-- Zombie-Tempo laut Spieleinstellung (1 Sprinter, 2 schnelle Schlurfer, 3 Schlurfer; 4 = gemischt -> 2)
function C.sandboxSpeed()
    local ok, v = pcall(function() return SandboxVars.ZombieLore.Speed end)
    v = ok and tonumber(v) or 2
    if v ~= 1 and v ~= 2 and v ~= 3 then v = 2 end
    return v
end
local FOOD = { { "Base.TinnedBeans" }, { "Base.Crisps" }, { "Base.Apple" }, { "Base.CannedCornedBeef", "Base.TinnedSoup" }, { "Base.Chocolate" } }
B.zombie_mod = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 20)
    local r = math.floor(num(a.radius, 30, 5, 60))
    local sec = num(a.seconds, 30, 5, 600)
    if kind == "freeze" then -- Hilfe: Zombies stehen still
        local was = {}
        every("zm_freeze", sec, 0.5, function(pl)
            forZombies(pl, r, function(z)
                if was[z] == nil then was[z] = z:isUseless() == true end
                z:clearAggroList(); z:setTarget(nil)
                pcall(function() z:getPathFindBehavior2():cancel(); z:setPath2(nil) end)
                z:setUseless(true)
            end)
        end, function()
            for z, w in pairs(was) do pcall(function() if not z:isDead() then z:setUseless(w) end end) end
        end)
        say(p, a, true)
        return { kind = kind, seconds = sec, radius = r }
    elseif kind == "flee" then -- Hilfe: Zombies drehen ab und laufen weg
        local px, py, pz = p:getX(), p:getY(), math.floor(p:getZ())
        local was = {}
        local n = forZombies(p, r, function(z)
            local dx, dy = z:getX() - px, z:getY() - py
            local len = math.max(0.1, math.sqrt(dx * dx + dy * dy))
            local tx, ty = math.floor(px + dx / len * 35), math.floor(py + dy / len * 35)
            was[z] = z:isUseless() == true
            z:clearAggroList(); z:setTarget(nil)
            z:pathToSound(tx, ty, pz)
            z:setUseless(true)
        end)
        every("zm_flee", num(a.seconds, 12, 5, 60), 3600, function() end, function()
            for z, w in pairs(was) do pcall(function() if not z:isDead() then z:setUseless(w) end end) end
        end)
        say(p, a, true)
        return { kind = kind, zombies = n }
    elseif kind == "one_hp" then -- Hilfe: ein Treffer reicht
        hook("zm_onehp", sec, "OnWeaponHitCharacter", function(att, target)
            if isPlayer(att) and isZombie(target) then pcall(function() target:setHealth(0) end) end
        end)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "drop_food" then -- Hilfe: erledigte Zombies lassen Essen fallen
        hook("zm_food", sec, "OnZombieDead", function(z)
            local full = C.findItem(FOOD[C.rnd(#FOOD) + 1])
            if full then pcall(function() z:getInventory():AddItem(full) end) end
        end)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "pinata" then -- ab 1.7.0, Hilfe: erledigte Zombies lassen einen Gegenstand aus der Liste fallen
        local list = (type(a.items) == "table" and #a.items > 0) and a.items or FOOD
        hook("zm_pinata", sec, "OnZombieDead", function(z)
            local full = C.findItem(list[C.rnd(#list) + 1])
            if full then pcall(function() z:getInventory():AddItem(full) end) end
        end)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "slowmo" then -- ab 1.7.0, Hilfe: Zombies im Umkreis schlurfen langsam, danach wieder Tempo laut Spieleinstellung
        local seen = {}
        every("zm_speed", sec, 1, function(pl)
            forZombies(pl, r, function(z) if not seen[z] then seen[z] = true; z:doZombieSpeed(3) end end)
        end, function()
            local v = C.sandboxSpeed()
            for z, _ in pairs(seen) do pcall(function() if not z:isDead() then z:doZombieSpeed(v) end end) end
        end)
        say(p, a, true)
        return { kind = kind, seconds = sec, radius = r }
    elseif kind == "knockdown" then -- ab 1.7.0, Hilfe: alle Zombies im Umkreis fallen um ("Strike!")
        local n = forZombies(p, r, function(z)
            z:setKnockedDown(true)
            pcall(function() z:setStaggerBack(true) end)
        end)
        say(p, a, true)
        return { kind = kind, zombies = n }
    elseif kind == "outfit" then -- Spaß: Polizei, Skelette, nackt
        local look = str(a.look, 20)
        local n = forZombies(p, r, function(z)
            if look == "skeleton" then z:setSkeleton(true)
            elseif look == "naked" then
                local ok = pcall(function() z:dressInPersistentOutfit("Naked") end)
                if not ok then z:clearWornItems() end
            else z:dressInPersistentOutfit(look ~= "" and look or "Police") end
            pcall(function() z:resetModelNextFrame() end)
        end)
        say(p, a, true)
        return { kind = kind, look = look, zombies = n }
    end
    -- ab hier Chaos: Gnadenregel gilt
    C.mercy(p, a)
    if kind == "smell" then -- alle im Umkreis kommen gezielt
        every("zm_smell", sec, 5, function(pl)
            forZombies(pl, r, function(z)
                if z:getTarget() ~= pl then z:setTarget(pl); z:pathToCharacter(pl); pcall(function() z:spotted(pl, true) end) end
            end)
        end)
        addSound(p, math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ()), r, 100)
        say(p, a, false)
        return { kind = kind, seconds = sec, radius = r }
    elseif kind == "hivemind" then -- sieht einer dich, wissen es alle
        every("zm_hive", sec, 1, function(pl)
            local seen = false
            forZombies(pl, r, function(z) if z:getTarget() == pl then seen = true end end)
            if seen then
                local x, y, z0 = math.floor(pl:getX()), math.floor(pl:getY()), math.floor(pl:getZ())
                forZombies(pl, r, function(z) if z:getTarget() ~= pl then z:pathToSound(x, y, z0); z:setLastHeardSound(x, y, z0) end end)
            end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec, radius = r }
    elseif kind == "hydra" then -- jeder erledigte Zombie kommt als Klon zurück (unter der Obergrenze)
        local cap = math.floor(num(a.max, 12, 1, 30))
        local made = 0
        hook("zm_hydra", sec, "OnZombieDead", function(z)
            if made >= cap then return end
            local x, y = C.around(math.floor(z:getX()), math.floor(z:getY()), 2 + C.rnd(3))
            local list = addZombiesInOutfit(x, y, math.floor(z:getZ()), 1, nil, z:isFemale() and 100 or 0)
            if list and list:size() > 0 then
                made = made + 1
                local zed = list:get(0)
                C.addSpawned(zed)
                local pl = C.player()
                if pl then pcall(function() zed:pathToCharacter(pl) end) end
            end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec, max = cap }
    elseif kind == "sprint" then -- ab 1.7.0: Zombies im Umkreis rennen eine Weile, danach Tempo laut Spieleinstellung
        local seen = {}
        every("zm_speed", sec, 1, function(pl)
            forZombies(pl, r, function(z) if not seen[z] then seen[z] = true; z:doZombieSpeed(1) end end)
        end, function()
            local v = C.sandboxSpeed()
            for z, _ in pairs(seen) do pcall(function() if not z:isDead() then z:doZombieSpeed(v) end end) end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec, radius = r }
    elseif kind == "rain" then -- Zombies tauchen nach und nach rund um dich auf
        local total = math.floor(num(a.count, 8, 1, 15))
        local made = 0
        every("zm_rain", sec, math.max(0.5, sec / total), function(pl)
            if made >= total then return end
            local x, y, z0 = C.spawnSpot(pl, 6, 18, false)
            if not x then return end
            local list = addZombiesInOutfit(x, y, z0, 1, nil, 50)
            if list and list:size() > 0 then
                made = made + 1
                local zed = list:get(0)
                C.addSpawned(zed)
                pcall(function() zed:pathToCharacter(pl) end)
            end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec, count = total }
    end
    error("error: unbekannte Art " .. kind, 0)
end

---------------------------------------------------------------- player_mod: die Figur
-- Neuere Builds (42.x) erwarten ItemBodyLocation-Konstanten statt Texten ("LeftWrist" -> LEFT_WRIST, "FullHat" -> FULLHAT);
-- erst die Konstante, dann der Text versuchen, damit es auf beiden Ständen geht.
local function wornKeys(loc)
    local keys = {}
    local ok, enum = pcall(function() return ItemBodyLocation end)
    if ok and type(enum) == "table" then
        local snake = string.upper((string.gsub(loc, "(%l)(%u)", "%1_%2")))
        for _, n in ipairs({ snake, string.upper(loc) }) do
            local v = nil
            pcall(function() v = enum[n] end)
            if v ~= nil then keys[#keys + 1] = v end
        end
    end
    keys[#keys + 1] = loc
    return keys
end

local function dropWorn(p, locations)
    for _, name in ipairs(locations) do
        local item, loc = nil, nil
        for _, key in ipairs(wornKeys(name)) do
            pcall(function() item = p:getWornItem(key) end)
            if item then loc = key; break end
        end
        if item then
            p:removeWornItem(item)
            p:getInventory():Remove(item)
            p:getCurrentSquare():AddWorldInventoryItem(item, 0.5, 0.5, 0)
            pcall(function() p:resetModelNextFrame() end)
            -- im Stream-Check vormerken: am Ende zieht die Figur das Stück wieder an
            if C.protect then C.protect.worn = C.protect.worn or {}; C.protect.worn[#C.protect.worn + 1] = { item = item, loc = loc } end
            return name
        end
    end
    return nil
end

B.player_mod = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 20)
    local sec = num(a.seconds, 30, 5, 600)
    if kind == "endurance" then -- Hilfe: unendliche Ausdauer
        every("pm_endurance", sec, 0.25, function(pl) pl:getStats():set(CharacterStat.ENDURANCE, 1.0) end)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "knockback" then -- Hilfe: Treffer werfen Zombies um
        hook("pm_knock", sec, "OnWeaponHitCharacter", function(att, target)
            if isPlayer(att) and isZombie(target) then
                pcall(function() target:setKnockedDown(true) end)
                pcall(function() target:setStaggerBack(true) end)
            end
        end)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "repair" then -- Hilfe: Waffen reparieren (Hand, Rucksäcke)
        local n = 0
        local function fix(items)
            for i = 0, items:size() - 1 do
                local it = items:get(i)
                pcall(function()
                    if it:IsWeapon() and it:getCondition() < it:getConditionMax() then it:setConditionNoSound(it:getConditionMax()); n = n + 1 end
                end)
                pcall(function() if it:getInventory() then fix(it:getInventory():getItems()) end end)
            end
        end
        fix(p:getInventory():getItems())
        say(p, a, true)
        return { kind = kind, repaired = n }
    elseif kind == "bandage_all" then -- Hilfe: jede Wunde verbinden
        local bd, n = p:getBodyDamage(), 0
        local parts = bd:getBodyParts()
        for i = 0, parts:size() - 1 do
            local bp = parts:get(i)
            pcall(function()
                if bp:HasInjury() and not bp:bandaged() then bd:SetBandaged(bp:getIndex(), true, 10, false, "Base.Bandage"); n = n + 1 end
            end)
        end
        say(p, a, true)
        return { kind = kind, bandaged = n }
    elseif kind == "invisible" then -- ab 1.7.0, Hilfe: Zombies sehen die Figur nicht (Tarnkappe)
        if not p.setGhostMode then error("error: Tarnkappe gibt es in dieser Spielversion nicht", 0) end
        pcall(function() p:getModData().ChaosCoreGhost = true end)
        forZombies(p, 40, function(z) if z:getTarget() == p then z:setTarget(nil); z:clearAggroList() end end)
        every("pm_ghost", sec, 1, function(pl) pl:setGhostMode(true) end, function()
            local pl = C.player()
            if pl then pcall(function() pl:setGhostMode(false); pl:getModData().ChaosCoreGhost = nil end) end
        end)
        p:setGhostMode(true)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "invincible" then -- ab 1.7.0, Hilfe: kurz unverwundbar (der Stream-Check-Schutz bleibt unberührt)
        pcall(function() p:getModData().ChaosCoreGod = true end)
        every("pm_god", sec, 1, function(pl) pcall(function() pl:setGodMod(true) end); pcall(function() pl:setInvincible(true) end) end, function()
            local pl = C.player()
            if not pl then return end
            pcall(function() pl:getModData().ChaosCoreGod = nil end)
            if C.protect then return end -- Schutz läuft: der schaltet am Ende selbst ab
            pcall(function() pl:setGodMod(false) end); pcall(function() pl:setInvincible(false) end)
        end)
        pcall(function() p:setGodMod(true) end); pcall(function() p:setInvincible(true) end)
        say(p, a, true)
        return { kind = kind, seconds = sec }
    elseif kind == "haircut" then -- Spaß: neue Frisur
        local hv = p:getHumanVisual()
        pcall(function() local l = getAllHairStyles(p:isFemale()); if l:size() > 1 then hv:setHairModel(l:get(C.rnd(l:size()))) end end)
        pcall(function() if not p:isFemale() then local l = getAllBeardStyles(); if l:size() > 1 then hv:setBeardModel(l:get(C.rnd(l:size()))) end end end)
        pcall(function() p:resetModel() end)
        say(p, a, true)
        return { kind = kind }
    elseif kind == "tips" then -- Spaß: die Figur sagt Tipps (Texte kommen aus ChaosCore, schon übersetzt)
        local lines = {}
        if type(a.lines) == "table" then for _, l in ipairs(a.lines) do if #lines < 12 then lines[#lines + 1] = str(l, 80) end end end
        if #lines == 0 then error("error: keine Tipps", 0) end
        local i = 0
        every("pm_tips", sec, 6, function(pl) i = i % #lines + 1; C.say(pl, lines[i], true) end)
        return { kind = kind, seconds = sec, lines = #lines }
    end
    -- ab hier Chaos: Gnadenregel gilt
    C.mercy(p, a)
    if kind == "mirror" then -- jeder Treffer trifft auch dich
        hook("pm_mirror", sec, "OnWeaponHitCharacter", function(att, target, weapon, damage)
            if isPlayer(att) and isZombie(target) and (function() local h, ok = C.health(att); return ok and h > 25 end)() then
                att:getBodyDamage():ReduceGeneralHealth(math.max(1, math.min(6, (tonumber(damage) or 1) * 5)))
            end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec }
    elseif kind == "move_or_bleed" then -- Stillstehen kostet Leben
        local dmg = num(a.damage, 1.5, 0.5, 4)
        local lx, ly = p:getX(), p:getY()
        every("pm_move", sec, 1, function(pl)
            local dx, dy = pl:getX() - lx, pl:getY() - ly
            lx, ly = pl:getX(), pl:getY()
            if dx * dx + dy * dy < 0.09 and (function() local h, ok = C.health(pl); return ok and h > 20 end)() then pl:getBodyDamage():ReduceGeneralHealth(dmg) end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec, damage = dmg }
    elseif kind == "shout_loop" then -- ruft immer wieder laut
        local lines = {}
        if type(a.lines) == "table" then for _, l in ipairs(a.lines) do if #lines < 12 then lines[#lines + 1] = str(l, 60) end end end
        if #lines == 0 then lines = { "HEY!" } end
        local i = 0
        every("pm_shout", sec, num(a.every, 4, 2, 20), function(pl)
            i = i % #lines + 1
            pcall(function() pl:SayShout(lines[i]) end)
            addSound(pl, math.floor(pl:getX()), math.floor(pl:getY()), math.floor(pl:getZ()), 25, 60)
        end)
        return { kind = kind, seconds = sec }
    elseif kind == "cough" then -- Hustenanfall
        every("pm_cough", sec, 3, function(pl) pcall(function() pl:getBodyDamage():TriggerSneezeCough() end) end, function()
            local pl = C.player()
            if pl then pcall(function() pl:getBodyDamage():setSneezeCoughActive(0); pl:getBodyDamage():setSneezeCoughTime(0) end) end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec }
    elseif kind == "no_sprint" then -- kein Rennen, kein Springen
        local run, sprint = true, true
        pcall(function() run = p:isAllowRun(); sprint = p:isAllowSprint() end)
        every("pm_nosprint", sec, 0.5, function(pl) pcall(function() pl:setAllowRun(false); pl:setAllowSprint(false) end) end, function()
            local pl = C.player()
            if pl then pcall(function() pl:setAllowRun(run); pl:setAllowSprint(sprint) end) end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec }
    elseif kind == "sneak" then -- Zwangs-Schleichen
        every("pm_sneak", sec, 0.1, function(pl) if not pl:getVehicle() then pcall(function() pl:setSneaking(true) end) end end, function()
            local pl = C.player()
            if pl then pcall(function() pl:setSneaking(false) end) end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec }
    elseif kind == "weapon_swap" then -- ab 1.7.0: eine Weile nur mit Leihwaffe (Bratpfanne ...), danach zurück
        local alts = (type(a.items) == "table" and a.items[1]) or { "Base.Pan" }
        local full = C.findItem(alts)
        if not full then error("item: Leihwaffe gibt es in dieser Spielversion nicht", 0) end
        local inv = p:getInventory()
        local orig = p:getPrimaryHandItem()
        local temp = inv:AddItem(full)
        if not temp then error("item: Leihwaffe nicht hinzugefügt", 0) end
        pcall(function() temp:setName(str(a.name or "Leihwaffe", 60)); temp:setCustomName(true) end)
        pcall(function() sendAddItemToContainer(inv, temp) end)
        if C.protect then C.protect.items[#C.protect.items + 1] = temp end
        pcall(function() if p:getSecondaryHandItem() == orig then p:setSecondaryHandItem(nil) end end)
        p:setPrimaryHandItem(temp)
        every("pm_swap", sec, 3600, function() end, function()
            local pl = C.player()
            if not pl then return end
            pcall(function() if pl:getPrimaryHandItem() == temp then pl:setPrimaryHandItem(nil) end end)
            -- Leihwaffe weg (auch aus einer Tasche); liegt sie auf dem Boden, bleibt sie dort liegen
            local okC, c = pcall(function() return temp:getContainer() end)
            if okC and c then pcall(function() c:Remove(temp) end) else pcall(function() pl:getInventory():Remove(temp) end) end
            pcall(function()
                if orig and pl:getInventory():contains(orig) and not pl:getPrimaryHandItem() then
                    pl:setPrimaryHandItem(orig)
                    if orig:isTwoHandWeapon() then pl:setSecondaryHandItem(orig) end
                end
            end)
            C.say(pl, "Die eigene Waffe ist zurück", true)
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec, weapon = full }
    elseif kind == "butterfingers" then -- ab 1.7.0: die Waffe rutscht immer wieder aus der Hand
        local n = 0
        every("pm_butter", sec, num(a.every, 8, 2, 20), function(pl)
            local held = pl:getPrimaryHandItem()
            if held and C.rnd(3) == 0 then
                if C.protect then C.protect.dropped[#C.protect.dropped + 1] = held end
                pl:dropHandItems(); n = n + 1
                C.say(pl, "Rutschig!", false)
            end
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec }
    elseif kind == "stomp" then -- ab 1.7.0: jeder Schritt ist laut (lockt Zombies)
        local lx, ly = p:getX(), p:getY()
        every("pm_stomp", sec, 2, function(pl)
            local dx, dy = pl:getX() - lx, pl:getY() - ly
            lx, ly = pl:getX(), pl:getY()
            if dx * dx + dy * dy < 0.09 then return end
            if C.protect then C.protect.lured = (C.protect.lured or 0) + 1; return end
            addSound(pl, math.floor(pl:getX()), math.floor(pl:getY()), math.floor(pl:getZ()), 14, 50)
        end)
        say(p, a, false)
        return { kind = kind, seconds = sec }
    elseif kind == "drop_shoes" then -- Schuhe auf den Boden, Scherben daneben
        local loc = dropWorn(p, { "Shoes" })
        if not loc then error("busy: die Figur trägt keine Schuhe", 0) end
        local n = 0
        for _ = 1, 4 do
            local x, y = C.around(math.floor(p:getX()), math.floor(p:getY()), 1 + C.rnd(2))
            local sq = getCell():getGridSquare(x, y, math.floor(p:getZ()))
            if sq and pcall(function() sq:addBrokenGlass() end) then n = n + 1 end
        end
        say(p, a, false)
        return { kind = kind, glass = n }
    elseif kind == "drop_pants" then -- Hose auf den Boden
        local loc = dropWorn(p, { "Pants", "PantsExtra", "ShortPants", "Legs1" })
        if not loc then error("busy: die Figur trägt keine Hose", 0) end
        say(p, a, false)
        return { kind = kind, location = loc }
    elseif kind == "drop_gloves" then -- ab 1.6.0: Handschuhe auf den Boden (Chaos Mod: Remove Player Gloves)
        local loc = dropWorn(p, { "Hands", "HandsLeft", "HandsRight" })
        if not loc then error("busy: die Figur trägt keine Handschuhe", 0) end
        say(p, a, false)
        return { kind = kind, location = loc }
    elseif kind == "drop_watch" then -- ab 1.6.0: Uhr auf den Boden (Chaos Mod: Remove Player's Watch)
        local loc = dropWorn(p, { "LeftWrist", "RightWrist", "Wrist" })
        if not loc then error("busy: die Figur trägt keine Uhr", 0) end
        say(p, a, false)
        return { kind = kind, location = loc }
    elseif kind == "drop_hat" then -- ab 1.6.0: Mütze/Helm auf den Boden (Chaos Mod: Remove Player's Hat)
        local loc = dropWorn(p, { "Hat", "FullHat" })
        if not loc then error("busy: die Figur trägt nichts auf dem Kopf", 0) end
        say(p, a, false)
        return { kind = kind, location = loc }
    end
    error("error: unbekannte Art " .. kind, 0)
end

---------------------------------------------------------------- world_mod: Umgebung
B.world_mod = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 20)
    local r = math.floor(num(a.radius, 15, 3, 25))
    if kind == "unlock_doors" then -- Hilfe
        local n = 0
        forObjects(p, r, function(o)
            if instanceof(o, "IsoDoor") or (instanceof(o, "IsoThumpable") and o:isDoor()) then
                if o:isLocked() or o:isLockedByKey() then o:setLocked(false); o:setLockedByKey(false); n = n + 1 end
            end
        end)
        say(p, a, true)
        return { kind = kind, doors = n }
    elseif kind == "campfire" then -- Spaß: Lagerfeuer neben dir
        for _ = 1, 12 do
            local x, y = C.around(math.floor(p:getX()), math.floor(p:getY()), 2 + C.rnd(3))
            local sq = getCell():getGridSquare(x, y, math.floor(p:getZ()))
            if sq and sq:isFree(false) and sq:isSolidFloor() and not sq:getBuilding() then
                local fire = SCampfireSystem and SCampfireSystem.instance and SCampfireSystem.instance:addCampfire(sq)
                if not fire then error("error: Lagerfeuer gibt es in dieser Spielversion nicht", 0) end
                pcall(function() fire:addFuel(500); fire:lightFire(); fire:syncSprite(); fire:syncIsoObject() end)
                say(p, a, true)
                return { kind = kind, x = x, y = y }
            end
        end
        error("busy: kein freier Platz für ein Lagerfeuer (nur draußen)", 0)
    end
    if kind == "fireworks" then -- ab 1.7.0: Feuerwerk weit weg - Blitze und Knall locken Zombies von dir weg
        local count = math.floor(num(a.max, 6, 1, 15))
        local d = math.floor(num(a.radius, 20, 3, 25))
        local done = 0
        local cx, cy = math.floor(p:getX()), math.floor(p:getY())
        local x0, y0 = C.around(cx, cy, d)
        every("wm_fireworks", count * 1.5 + 1, 1.5, function(pl)
            if done >= count then return end
            done = done + 1
            local x, y = x0 + C.rnd(7) - 3, y0 + C.rnd(7) - 3
            local z = math.floor(pl:getZ())
            pcall(function() getClimateManager():transmitServerTriggerLightning(x, y, false, true, false) end)
            C.playSoundAt(x, y, z, a.sound or { "Thunder", "thunder", "ExplosionSmall" })
            if C.protect then C.protect.lured = (C.protect.lured or 0) + 1 else addSound(nil, x, y, z, 30, 80) end
        end)
        say(p, a, true)
        return { kind = kind, rockets = count, x = x0, y = y0 }
    end
    -- ab hier Chaos (laut, öffnet die Basis): Gnadenregel gilt
    C.mercy(p, a)
    local max = math.floor(num(a.max, 8, 1, 30))
    if kind == "glass" then -- ab 1.7.0: Glasscherben auf freien Feldern um dich (nicht unter dir)
        local n, pz = 0, math.floor(p:getZ())
        for _ = 1, max * 4 do
            if n >= max then break end
            local x, y = C.around(math.floor(p:getX()), math.floor(p:getY()), 1 + C.rnd(r))
            local sq = getCell():getGridSquare(x, y, pz)
            if sq and sq ~= p:getCurrentSquare() and sq:isSolidFloor() and pcall(function() sq:addBrokenGlass() end) then n = n + 1 end
        end
        if n == 0 then error("busy: kein Platz für Scherben", 0) end
        say(p, a, false)
        return { kind = kind, tiles = n }
    end
    if kind == "tvs" then -- Fernseher und Radios laut an
        local n = 0
        forObjects(p, r, function(o)
            if n < max and (instanceof(o, "IsoTelevision") or instanceof(o, "IsoRadio")) then
                local d = o:getDeviceData()
                if d then d:setIsTurnedOn(true); pcall(function() d:setDeviceVolume(1.0) end); n = n + 1 end
            end
        end)
        if n == 0 then error("busy: kein Fernseher oder Radio in der Nähe", 0) end
        say(p, a, false)
        return { kind = kind, devices = n }
    elseif kind == "windows_break" then
        local n = 0
        forObjects(p, r, function(o)
            if n < max and instanceof(o, "IsoWindow") and not o:isDestroyed() and not o:isSmashed() then o:smashWindow(); n = n + 1 end
        end)
        if n == 0 then error("busy: kein Fenster in der Nähe", 0) end
        addSound(p, math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ()), 30, 80)
        say(p, a, false)
        return { kind = kind, windows = n }
    elseif kind == "open_doors" then
        -- Nur zählen, was danach wirklich offen ist: das Spiel lehnt das Öffnen still ab, z. B. bei Türen mit
        -- Schlüssel-Schloss, wenn die Figur draußen steht. Abgeschlossenes bleibt zu (dafür gibt es "Türen auf").
        local n = 0
        local function isOpen(o) local ok, v = pcall(function() return o:IsOpen() end); return ok and v == true end
        forObjects(p, r, function(o)
            if n >= max or isOpen(o) then return end
            local door = instanceof(o, "IsoDoor") or (instanceof(o, "IsoThumpable") and o:isDoor())
            if door then
                if o:isLocked() or (o.isLockedByKey and o:isLockedByKey()) or (o.isBarricaded and o:isBarricaded()) then return end
                pcall(function() o:ToggleDoor(p) end)
                if not isOpen(o) and o.ToggleDoorSilent then pcall(function() o:ToggleDoorSilent() end) end
            elseif instanceof(o, "IsoWindow") then
                if o:isLocked() or o:isDestroyed() or (o.isPermaLocked and o:isPermaLocked()) or (o.isBarricaded and o:isBarricaded()) then return end
                pcall(function() o:ToggleWindow(p) end)
            else
                return
            end
            if isOpen(o) then n = n + 1 end
        end)
        if n == 0 then error("busy: keine unverschlossene Tür und kein Fenster in der Nähe", 0) end
        say(p, a, false)
        return { kind = kind, opened = n }
    elseif kind == "lights_off" then
        local n = 0
        forObjects(p, r, function(o)
            if instanceof(o, "IsoLightSwitch") and o:isActivated() then o:setActive(false); n = n + 1 end
        end)
        if n == 0 then error("busy: kein Licht an in der Nähe", 0) end
        say(p, a, false)
        return { kind = kind, lights = n }
    elseif kind == "alarm" then -- Alarmanlage des nächsten Hauses
        local fired = false
        forObjects(p, r, function(o, sq)
            if fired then return end
            local rd = sq:getRoomDef()
            if rd then
                pcall(function() rd:getBuilding():setAlarmed(true) end)
                pcall(function() AmbientStreamManager.getInstance():doAlarm(rd); fired = true end)
                if not fired then pcall(function() getAmbientStreamManager():doAlarm(rd); fired = true end) end
            end
        end)
        if not fired then
            local x, y, z = math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ())
            addSound(p, x, y, z, 60, 100)
            fired = C.playSoundAt(x, y, z, a.sound or { "burglar2", "Alarm", "CarAlarm" }) ~= nil
        end
        say(p, a, false)
        return { kind = kind, alarm = fired }
    end
    error("error: unbekannte Art " .. kind, 0)
end

---------------------------------------------------------------- vehicle_mod: Auto, in dem die Figur sitzt (sonst das nächste)
local function nearVehicle(p, r)
    local v = p:getVehicle()
    if v then return v end
    local best, bd = nil, r * r
    local list = getCell():getVehicles()
    for i = 0, list:size() - 1 do
        local c = list:get(i)
        local dx, dy = c:getX() - p:getX(), c:getY() - p:getY()
        if dx * dx + dy * dy < bd then best, bd = c, dx * dx + dy * dy end
    end
    return best
end

B.vehicle_mod = function(a, ctx)
    local p = ctx.player
    local kind = str(a.kind, 20)
    if kind == "keys" then -- Hilfe: Schlüssel für Autos in der Nähe
        local n = 0
        local list = getCell():getVehicles()
        for i = 0, list:size() - 1 do
            local c = list:get(i)
            local dx, dy = c:getX() - p:getX(), c:getY() - p:getY()
            if n < 3 and dx * dx + dy * dy < 400 then
                pcall(function() local k = c:createVehicleKey(); if k then p:getInventory():AddItem(k); n = n + 1 end end)
            end
        end
        if n == 0 then error("busy: kein Auto in der Nähe", 0) end
        say(p, a, true)
        return { kind = kind, keys = n }
    end
    local v = nearVehicle(p, 15)
    if not v then error("busy: kein Auto in der Nähe", 0) end
    if kind == "repair" then -- ab 1.7.0, Hilfe: Boxenstopp - alle Teile wieder heil
        local how = "repair"
        if not pcall(function() v:repair() end) then
            how = "parts"
            for i = 0, v:getPartCount() - 1 do pcall(function() local pt = v:getPartByIndex(i); pt:setCondition(100); v:transmitPartModData(pt) end) end
        end
        pcall(function() v:updatePartStats() end)
        say(p, a, true)
        return { kind = kind, how = how }
    elseif kind == "alarm" then -- ab 1.7.0: die Alarmanlage des Autos geht los (lockt Zombies, Gnadenregel)
        C.mercy(p, a)
        local x, y, z = math.floor(v:getX()), math.floor(v:getY()), math.floor(v:getZ())
        local fired = pcall(function() v:setAlarmed(true); v:triggerAlarm() end)
        if not fired then fired = C.playSoundAt(x, y, z, { "VehicleAlarm", "CarAlarm" }) ~= nil end
        if C.protect then C.protect.lured = (C.protect.lured or 0) + 1 else addSound(v, x, y, z, 50, 100) end
        say(p, a, false)
        return { kind = kind, alarm = fired }
    end
    if kind == "flat_tire" then
        local wheels = { "TireFrontLeft", "TireFrontRight", "TireRearLeft", "TireRearRight" }
        local part = v:getPartById(wheels[C.rnd(4) + 1])
        if not part or not part:getInventoryItem() then error("busy: das Auto hat dort keinen Reifen", 0) end
        part:setContainerContentAmount(0)
        pcall(function() v:setTireInflation(part:getWheelIndex(), 0) end)
        pcall(function() v:transmitPartModData(part); v:updatePartStats() end)
        say(p, a, false)
        return { kind = kind, tire = part:getId() }
    elseif kind == "empty_tank" then
        local tank = v:getPartById("GasTank")
        if not tank then error("busy: das Auto hat keinen Tank", 0) end
        tank:setContainerContentAmount(0)
        pcall(function() v:updatePartStats() end)
        say(p, a, false)
        return { kind = kind }
    elseif kind == "refuel" then -- ab 1.6.0, Hilfe: Tank zur Hälfte bis ganz füllen (nie über die Größe)
        local tank = v:getPartById("GasTank")
        if not tank then error("busy: das Auto hat keinen Tank", 0) end
        local cap = tonumber(tank:getContainerCapacity()) or 0
        if cap <= 0 then error("busy: das Auto hat keinen Tank", 0) end
        local share = num(a.fuel, 1, 0.2, 1)
        tank:setContainerContentAmount(cap * share)
        pcall(function() v:transmitPartModData(tank); v:updatePartStats() end)
        say(p, a, true)
        return { kind = kind, fuel = math.floor(cap * share) }
    elseif kind == "engine" then -- ab 1.6.0: Motorschaden, höchstens 35 Punkte, nie unter 10 (Auto bleibt fahrbar)
        local eng = v:getPartById("Engine")
        if not eng then error("busy: das Auto hat keinen Motor", 0) end
        local cond = tonumber(eng:getCondition()) or 0
        if cond <= 10 then error("busy: der Motor ist schon kaputt", 0) end
        local new = math.max(10, cond - math.floor(num(a.damage, 35, 5, 35)))
        eng:setCondition(new)
        pcall(function() v:transmitPartModData(eng); v:updatePartStats() end)
        say(p, a, false)
        return { kind = kind, engine = new }
    end
    error("error: unbekannte Art " .. kind, 0)
end

---------------------------------------------------------------- zombies: Sprinter (Ergänzung zum Baustein in CCEffects)
-- ChaosCore schickt sprinter=true; die neu geschickten Zombies rennen.
local spawnGroup = C.spawnGroup
function C.spawnGroup(p, count, a, side)
    local before = #C.spawned
    local n = spawnGroup(p, count, a, side)
    if a.sprinter == true then
        for i = before + 1, #C.spawned do pcall(function() C.spawned[i]:doZombieSpeed(1) end) end
    end
    return n
end
