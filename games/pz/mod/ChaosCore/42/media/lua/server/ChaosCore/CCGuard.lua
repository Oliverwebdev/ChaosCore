-- ChaosCore-Leibwächter (ab Mod 1.5.0): ein nackter Zombie, der für einen Zuschauer an deiner Seite kämpft.
-- Das Spiel kennt keine Begleiter und keinen Kampf Zombie gegen Zombie - beides steuert hier ein gemeinsames
-- "Gehirn" für alle Leibwächter. Sparsam gebaut:
--   * jedes Bild nur das Nötigste (Ziel des Leibwächters löschen, damit er dich nie angreift),
--   * zweimal pro Sekunde ein Durchlauf für ALLE: einmal die Umgebung ansehen, Aufgaben verteilen, handeln,
--   * Laufwege nur neu setzen, wenn sich das Ziel spürbar bewegt hat.
-- Die Leibwächter stehen im Spielstand (ModData), nicht am Zombie: fehlt einer nach dem Laden oder ist er weit
-- weg, entsteht er neu neben dir - mit Name, HP, Restzeit und Auftrag. Der Not-Aus lässt sie in Ruhe.
if isClient() then return end
require "ChaosCore/CCBridge"
require "ChaosCore/CCEffects"

local C = ChaosCore
local B = C.blocks
local num, str = C.num, C.str

local MAX_GUARDS = 6
local THINK = 0.5          -- Sekunden je Gehirn-Durchlauf
local LEASH = 35           -- weiter weg als 35 Felder: neu neben dir
local ORDERS = { follow = true, guard = true, wait = true, patrol = true, hold = true, hunt = true }

local G = { zeds = {}, mem = {}, events = {}, seq = 0, nextThink = 0 }
C.guard = G

local function store()
    local md = ModData.getOrCreate("ChaosCoreGuards")
    md.list = md.list or {}
    md.nextId = md.nextId or 1
    return md
end
local function hoursNow() return getGameTime():getWorldAgeHours() end
local function event(kind, g, extra)
    G.seq = G.seq + 1
    local e = { seq = G.seq, kind = kind, name = g and g.name or "", id = g and g.id or 0 }
    if extra then for k, v in pairs(extra) do e[k] = v end end
    G.events[#G.events + 1] = e
    while #G.events > 20 do table.remove(G.events, 1) end
end
local function d2(ax, ay, bx, by) local dx, dy = ax - bx, ay - by; return dx * dx + dy * dy end
local function isGuardZed(z)
    local ok, id = pcall(function() return z:getModData().ccGuard end)
    return ok and id ~= nil
end
C.isGuardZed = isGuardZed

-- Nackt, Geschlecht aus dem Eintrag, Name für die Anzeige über dem Kopf (Client-Datei CCNames.lua)
local function dress(z, g)
    pcall(function() z:getItemVisuals():clear() end)
    pcall(function() z:getWornItems():clear() end)
    pcall(function() z:getInventory():clear() end)
    pcall(function() z:resetModelNextFrame() end)
    pcall(function() z:resetModel() end)
    local md = z:getModData()
    md.ccGuard = g.id; md.ccName = g.name; md.ccOwner = g.owner
    pcall(function() z:setNoTeeth(true) end)       -- kein Biss, keine Infektion
    pcall(function() z:setAvoidDamage(true) end)   -- seine HP führt ChaosCore selbst
    pcall(function() z:setTarget(nil) end)
end

local function spawnFor(g, p)
    local x, y, z = C.spawnSpot(p, 2, 4, true)
    if not x then x, y, z = math.floor(p:getX()), math.floor(p:getY()), math.floor(p:getZ()) end
    local list = addZombiesInOutfit(x, y, z, 1, nil, g.female and 100 or 0)
    if not list or list:size() == 0 then return nil end
    local zed = list:get(0)
    dress(zed, g)
    G.zeds[g.id] = zed
    G.mem[g.id] = { lastX = zed:getX(), lastY = zed:getY(), still = 0, goalX = nil, goalY = nil, nextHit = 0, ang = 0 }
    return zed
end

local function zedOf(g)
    local zed = G.zeds[g.id]
    if zed then
        local ok, dead = pcall(function() return zed:isDead() end)
        if ok and not dead then return zed end
        G.zeds[g.id] = nil
    end
    return nil
end

local function collapse(g, why)
    local zed = zedOf(g)
    if zed then pcall(function() zed:setAvoidDamage(false) end); pcall(function() zed:Kill(nil) end); pcall(function() zed:setHealth(0) end) end
    G.zeds[g.id] = nil; G.mem[g.id] = nil
    local md = store()
    for i, x in ipairs(md.list) do if x.id == g.id then table.remove(md.list, i) break end end
    event(why, g, { kills = g.kills, served = math.floor((hoursNow() - g.born) * 10) / 10 })
end

local function moveTo(zed, m, x, y, z)
    -- nur neu losschicken, wenn sich das Ziel um mehr als 1,5 Felder verschoben hat (spart Wegsuche)
    if m.goalX and d2(m.goalX, m.goalY, x, y) < 2.25 and m.still < 3 then return end
    m.goalX, m.goalY = x, y
    pcall(function() zed:setUseless(false) end)
    pcall(function() zed:pathToLocationF(x, y, z) end)
end
local function stay(zed, m)
    m.goalX, m.goalY = nil, nil
    pcall(function() zed:setUseless(true) end)
end

-- Platz in der Formation: Halbkreis hinter dir, mehrere verteilt
local function slot(p, idx, count, dist)
    local fx, fy = 0, -1
    pcall(function() local f = p:getForwardDirection(); fx, fy = f:getX(), f:getY() end)
    local base = math.atan2(fy, fx) + math.pi
    local spread = count > 1 and (math.pi * 0.9) / (count - 1) or 0
    local ang = base - (math.pi * 0.45) + spread * (idx - 1)
    if count == 1 then ang = base end
    return p:getX() + math.cos(ang) * dist, p:getY() + math.sin(ang) * dist
end

-- Angriff: inszeniert, weil Zombies sich gegenseitig nicht angreifen
local function strike(zed, g, target, now, m)
    if now < m.nextHit then return end
    m.nextHit = now + 1.2
    pcall(function() zed:faceThisObject(target) end)
    pcall(function() zed:setVariable("bAttack", true) end)
    local power = g.power or "normal"
    local kill = power == "strong" or (power == "normal" and (target:getModData().ccHit or 0) >= 1)
    if kill then
        pcall(function() target:Kill(zed) end)
        pcall(function() target:setHealth(0) end)
        g.kills = (g.kills or 0) + 1
        event("kill", g, { kills = g.kills })
    else
        target:getModData().ccHit = (target:getModData().ccHit or 0) + 1
        pcall(function() target:setKnockedDown(true) end)
        pcall(function() target:setStaggerBack(true) end)
    end
end

-- Ein Durchlauf des gemeinsamen Gehirns
local function think(now)
    local p = C.player()
    if not p then return end
    local ok, dead = pcall(function() return p:isDead() end)
    if ok and dead then return end
    local md = store()
    local list = md.list
    if #list == 0 then return end
    local h = hoursNow()
    local px, py, pz = p:getX(), p:getY(), math.floor(p:getZ())
    local hpLow = C.health(p) < 25

    -- 1. Ablauf und Leben
    for i = #list, 1, -1 do
        local g = list[i]
        if h >= g.untilH then collapse(g, "expired")
        elseif g.hp <= 0 then collapse(g, "fallen") end
    end
    if #list == 0 then return end

    -- 2. Wahrnehmen: einmal für alle
    local reach = 4
    for _, g in ipairs(list) do reach = math.max(reach, (g.order and g.order.r) or g.radius or 8) end
    reach = reach + 6
    local threats = {}
    local zl = getCell():getZombieList()
    for i = 0, zl:size() - 1 do
        local z = zl:get(i)
        if z and not z:isDead() and not isGuardZed(z) then
            local dp = d2(z:getX(), z:getY(), px, py)
            if dp <= reach * reach then threats[#threats + 1] = { z = z, dp = dp, x = z:getX(), y = z:getY(), by = 0 } end
        end
    end
    table.sort(threats, function(a, b) return a.dp < b.dp end)

    -- 3. Jeden Leibwächter sicherstellen (fehlend oder zu weit weg: neu neben dir)
    local active = {}
    for idx, g in ipairs(list) do
        local zed = zedOf(g)
        local o = g.order or { kind = "guard" }
        if o.untilH and h >= o.untilH then g.order = { kind = g.stance or "guard" }; o = g.order; event("order_end", g) end
        local stayPut = o.kind == "wait" or o.kind == "hold"
        if zed and not stayPut and d2(zed:getX(), zed:getY(), px, py) > LEASH * LEASH then
            pcall(function() zed:removeFromWorld() end); pcall(function() zed:removeFromSquare() end)
            G.zeds[g.id] = nil; zed = nil
        end
        if not zed then zed = spawnFor(g, p) end
        if zed then active[#active + 1] = { g = g, zed = zed, m = G.mem[g.id], o = o, idx = idx } end
    end

    -- 4. Aufgaben verteilen: wer kämpft gegen wen (höchstens einer je Bedrohung, Hilfe bei Übermacht)
    for _, a in ipairs(active) do
        local o, zed = a.o, a.zed
        local cx, cy, r = px, py, (o.r or a.g.radius or 8)
        if o.kind == "hold" or o.kind == "wait" then cx, cy = o.x or zed:getX(), o.y or zed:getY(); r = o.kind == "wait" and 2 or (o.r or 6) end
        if o.kind == "hunt" then r = o.r or 15 end
        if hpLow then cx, cy, r = px, py, 5 end
        local best, bestD = nil, nil
        for _, t in ipairs(threats) do
            local inArea = d2(t.x, t.y, cx, cy) <= r * r
            if inArea and t.by == 0 then
                local dd = d2(t.x, t.y, zed:getX(), zed:getY())
                if not bestD or dd < bestD then best, bestD = t, dd end
            end
        end
        if best then best.by = best.by + 1; a.target = best end
    end
    -- gegenseitige Hilfe: wer frei ist, hilft dem, der gegen 2+ steht oder unter 30 % HP ist
    for _, a in ipairs(active) do
        if not a.target and a.o.kind ~= "wait" then
            for _, b in ipairs(active) do
                if b ~= a and b.target then
                    local near = 0
                    for _, t in ipairs(threats) do if d2(t.x, t.y, b.zed:getX(), b.zed:getY()) <= 4 then near = near + 1 end end
                    if near >= 2 or b.g.hp < b.g.maxHp * 0.3 then
                        for _, t in ipairs(threats) do
                            if t ~= b.target and d2(t.x, t.y, b.zed:getX(), b.zed:getY()) <= 9 then a.target = t; t.by = t.by + 1; event("assist", a.g, { helps = b.g.name }); break end
                        end
                    end
                end
                if a.target then break end
            end
        end
    end

    -- 5. Handeln
    local followers = 0
    for _, a in ipairs(active) do if not a.target and (a.o.kind == "guard" or a.o.kind == "follow") then followers = followers + 1 end end
    local slotN = 0
    for _, a in ipairs(active) do
        local g, zed, m, o = a.g, a.zed, a.m, a.o
        pcall(function() zed:setTarget(nil) end)
        -- Schaden: Feinde direkt daneben, die nicht am Boden liegen
        local hits = 0
        for _, t in ipairs(threats) do
            if d2(t.x, t.y, zed:getX(), zed:getY()) <= 1.44 then
                local down = false
                pcall(function() down = t.z:isKnockedDown() end)
                if not down then hits = hits + 1 end
            end
        end
        if hits > 0 then g.hp = math.max(0, g.hp - hits * (g.dmg or 3)) end
        -- feststecken? dann neu losschicken bzw. umsetzen
        local moved = d2(m.lastX, m.lastY, zed:getX(), zed:getY()) > 0.04
        m.still = moved and 0 or (m.still + THINK)
        m.lastX, m.lastY = zed:getX(), zed:getY()
        if a.target then
            local t = a.target
            if d2(t.x, t.y, zed:getX(), zed:getY()) <= 1.69 then stay(zed, m); strike(zed, g, t.z, now, m)
            else moveTo(zed, m, t.x, t.y, pz) end
        elseif o.kind == "wait" or o.kind == "hold" then
            if not o.x then o.x, o.y = zed:getX(), zed:getY() end
            if d2(o.x, o.y, zed:getX(), zed:getY()) > 2.25 then moveTo(zed, m, o.x, o.y, pz) else stay(zed, m) end
        elseif o.kind == "patrol" then
            local r = o.r or 8
            local gx, gy = px + math.cos(m.ang) * r, py + math.sin(m.ang) * r
            if d2(gx, gy, zed:getX(), zed:getY()) <= 4 or m.still > 4 then m.ang = m.ang + math.pi / 4; gx, gy = px + math.cos(m.ang) * r, py + math.sin(m.ang) * r end
            moveTo(zed, m, gx, gy, pz)
        else -- guard, follow, hunt ohne Ziel: Formation
            slotN = slotN + 1
            local sx, sy = slot(p, slotN, math.max(1, followers), o.kind == "follow" and 2.5 or 2)
            if d2(sx, sy, zed:getX(), zed:getY()) > 2.25 then moveTo(zed, m, sx, sy, pz) else stay(zed, m) end
        end
        if m.still > 12 and m.goalX then -- 12 s festgesteckt: neben das Ziel setzen
            pcall(function() zed:setX(m.goalX); zed:setY(m.goalY) end); m.still = 0
        end
        g.task = a.target and "fight" or o.kind
    end
end

-- Jedes Bild: Leibwächter dürfen niemanden verfolgen (sonst greifen sie dich an)
local function onTick()
    if isGamePaused() == true then return end
    for id, zed in pairs(G.zeds) do pcall(function() zed:setTarget(nil) end) end
    local now = C.now()
    if now >= G.nextThink then
        G.nextThink = now + THINK
        local ok, err = pcall(think, now)
        if not ok then print("[ChaosCore] Leibwächter: " .. tostring(err)) end
    end
end

---------------------------------------------------------------- Bausteine
-- guard: neuer Leibwächter für den Zuschauer (ctx.user)
B.guard = function(a, ctx)
    local p = ctx.player
    local md = store()
    local max = math.floor(num(a.max, 3, 1, MAX_GUARDS))
    if #md.list >= max then error("busy: schon " .. #md.list .. " Leibwächter (Obergrenze " .. max .. ")", 0) end
    local name = str(ctx.user ~= "" and ctx.user or a.name or "Chat", 25)
    local per, own = math.floor(num(a.perUser, 1, 1, 3)), 0
    for _, g in ipairs(md.list) do if g.owner == name then own = own + 1 end end
    if own >= per then error("busy: " .. name .. " hat schon " .. own .. " Leibwächter", 0) end
    local hp = math.floor(num(a.hp, 100, 20, 500))
    local stance = (a.stance == "follow" or a.stance == "patrol") and a.stance or "guard"
    local g = {
        id = md.nextId, name = name, owner = name, hp = hp, maxHp = hp,
        born = hoursNow(), untilH = hoursNow() + num(a.hours, 72, 6, 168),
        female = (a.female == true) or (a.female == nil and C.rnd(2) == 1),
        power = (a.power == "soft" or a.power == "strong") and a.power or "normal",
        radius = math.floor(num(a.radius, 8, 3, 20)), dmg = num(a.damage, 3, 1, 20),
        stance = stance, order = { kind = stance }, kills = 0,
    }
    md.nextId = md.nextId + 1
    md.list[#md.list + 1] = g
    if not spawnFor(g, p) then table.remove(md.list); error("busy: kein Platz für den Leibwächter", 0) end
    event("spawned", g, { hp = hp, hours = math.floor(g.untilH - g.born) })
    if a.text then C.say(p, string.gsub(str(a.text, 80), "{user}", function() return name end), true) end
    return { id = g.id, name = name, hp = hp, hours = math.floor(g.untilH - g.born), female = g.female }
end

-- guard_cmd: Befehl an einen, die eigenen oder alle Leibwächter
B.guard_cmd = function(a, ctx)
    local md = store()
    local order = str(a.order, 12)
    local who = str(a.target or "", 25)
    local by = str(ctx.user ~= "" and ctx.user or "", 25)
    local hit = {}
    for _, g in ipairs(md.list) do
        local match = (who == "all") or (who ~= "" and string.lower(g.name) == string.lower(who)) or (who == "" and g.owner == by)
        if match then hit[#hit + 1] = g end
    end
    if #hit == 0 then error("busy: kein passender Leibwächter", 0) end
    local h = hoursNow()
    for _, g in ipairs(hit) do
        if order == "back" then g.order = { kind = "follow", untilH = h + 0.25 }
        elseif order == "dismiss" then collapse(g, "dismissed")
        elseif order == "heal" then g.hp = math.min(g.maxHp, g.hp + math.floor(num(a.amount, 50, 1, 500)))
        elseif order == "extend" then g.untilH = g.untilH + num(a.hours, 24, 1, 168)
        elseif ORDERS[order] then
            local o = { kind = order, r = a.radius and math.floor(num(a.radius, 8, 3, 25)) or nil }
            if a.hours then o.untilH = h + num(a.hours, 1, 0.25, 24) end
            local zed = zedOf(g)
            if (order == "wait" or order == "hold") and zed then o.x, o.y = zed:getX(), zed:getY() end
            g.order = o
            local m = G.mem[g.id]; if m then m.goalX = nil end
        elseif order ~= "status" then error("error: unbekannter Befehl " .. order, 0) end
        if order ~= "status" and order ~= "dismiss" then event("order", g, { order = order }) end
    end
    return { count = #hit, order = order, guards = C.guardDoc().list }
end

-- Für den Herzschlag: Zustand aller Leibwächter + letzte Ereignisse
function C.guardDoc()
    local md = store()
    local h = hoursNow()
    local out = {}
    for _, g in ipairs(md.list) do
        out[#out + 1] = { id = g.id, name = g.name, hp = math.floor(g.hp), maxHp = g.maxHp, task = g.task or (g.order and g.order.kind) or "guard",
            left = math.max(0, math.floor((g.untilH - h) * 10) / 10), kills = g.kills or 0, female = g.female == true,
            orderLeft = g.order and g.order.untilH and math.max(0, math.floor((g.order.untilH - h) * 10) / 10) or nil }
    end
    return { list = out, events = G.events, seq = G.seq }
end

Events.OnGameStart.Add(function() G.zeds = {}; G.mem = {} end)
C.guardHandlers = C.guardHandlers or {}
for ev, fn in pairs(C.guardHandlers) do if Events[ev] then Events[ev].Remove(fn) end end
C.guardHandlers = { OnTick = onTick }
for ev, fn in pairs(C.guardHandlers) do if Events[ev] then Events[ev].Add(fn) end end
