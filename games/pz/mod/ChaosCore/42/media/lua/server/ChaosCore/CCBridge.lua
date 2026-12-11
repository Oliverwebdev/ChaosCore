-- ChaosCore-Brücke: Datei-Austausch mit dem ChaosCore-Programm (läuft auf demselben PC).
-- Alle Dateien liegen im Lua-Ordner von Project Zomboid (Benutzerordner\Zomboid\Lua) - der einzige
-- Ordner, in den Spiel-Lua lesen und schreiben darf. Kein Netzwerk, kein Port.
--
--   chaoscore_cmd.json     ChaosCore -> Spiel: {"v":1,"session":"...","opts":{"hud":true},"list":[{"seq":n,"t":unixSek,"cmd":"...","args":{...},"user":"..."}]}
--   chaoscore_res.json     Spiel -> ChaosCore: {"v":1,"boot":"...","results":[{"session","seq","ok","err","info"}]}
--   chaoscore_status.json  Spiel -> ChaosCore (Herzschlag, jede Sekunde): Version, im Spiel?, Pause?, Leben, Zombies in der Nähe
--
-- Jeder Befehl läuft höchstens einmal (seq steigt je Sitzung) und nur, wenn er frisch ist (< 60 s) -
-- ein altes Kommando aus einer früheren Sitzung oder ein neu geladener Spielstand löst nichts aus.
-- Während das Spiel pausiert ist, wird nichts ausgeführt (ChaosCore wartet).
if isClient() then return end -- Einzelspieler-Host / Server

require "ChaosCore/CCJson"

ChaosCore = ChaosCore or {}
local C = ChaosCore
local J = CCJson
C.version = "1.7.0"
C.handlers = C.handlers or {}
C.blocks = C.blocks or {}   -- Bausteine: name -> function(args, ctx) -> info (Fehler per error())
C.ticks = C.ticks or {}     -- laufende, zeitlich gestaffelte Effekte: name -> function(now) -> true = fertig

local CMD_FILE, RES_FILE, STATUS_FILE = "chaoscore_cmd.json", "chaoscore_res.json", "chaoscore_status.json"
local POLL_SEC, STATUS_SEC, STALE_SEC, KEEP_RESULTS = 0.25, 1.0, 60, 30

function C.now() return getTimestampMs() / 1000 end
local function rnd(n) return ZombRand(n) end -- math.random fehlt im Einzelspieler-Lua
C.rnd = rnd

C.boot = C.boot or (string.format("%d", math.floor(C.now())) .. "-" .. tostring(rnd(1000000)))
C.lastSeq = C.lastSeq or {}  -- session -> höchste ausgeführte seq
C.results = C.results or {}
C.missing = C.missing or {}

local function readFile(name)
    local ok, r = pcall(getFileReader, name, false)
    if not ok or not r then return nil end
    local t, l = {}, r:readLine()
    while l do t[#t + 1] = l; l = r:readLine() end
    r:close()
    return table.concat(t, "\n")
end

local function writeFile(name, text)
    local ok, w = pcall(getFileWriter, name, true, false)
    if not ok or not w then return false end
    w:write(text)
    w:close()
    return true
end
C.readFile, C.writeFile = readFile, writeFile

function C.player()
    local p = getSpecificPlayer(0)
    if p and not p:isDead() then return p end
    return nil
end

-- Zombies im Umkreis (für Gnadenregel und Herzschlag). Zweiter Rückgabewert: false = nicht lesbar
-- (die Gnadenregel schließt dann, statt mit 0 Zombies durchzulassen).
function C.zombiesNear(p, radius)
    local n = 0
    local ok = pcall(function()
        local list = getCell():getZombieList()
        local px, py = p:getX(), p:getY()
        for i = 0, list:size() - 1 do
            local z = list:get(i)
            if z and not z:isDead() then
                local dx, dy = z:getX() - px, z:getY() - py
                if dx * dx + dy * dy <= radius * radius then n = n + 1 end
            end
        end
    end)
    if ok then return n, true end
    return 0, false
end

-- Leben 0-100. Zweiter Rückgabewert: false = nicht lesbar (dann 100 nur als Anzeige-Wert, nie für Sicherheit).
function C.health(p)
    local ok, v = pcall(function() return p:getBodyDamage():getOverallBodyHealth() end)
    if ok and type(v) == "number" and v == v then return v, true end
    return 100, false
end

-- Zombies in der Nähe für den Herzschlag: nur alle 3 s neu zählen (große Horden kosten sonst Leistung)
local nearAt, nearVal, nearOk = 0, 0, true
function C.nearCached(p)
    local now = C.now()
    if now >= nearAt then nearAt = now + 3; nearVal, nearOk = C.zombiesNear(p, 20) end
    return nearVal, nearOk
end

local function writeStatus()
    local p = getSpecificPlayer(0)
    local alive = p ~= nil and not p:isDead()
    local doc = {
        v = 1, mod = C.version, boot = C.boot, t = C.now(),
        inGame = p ~= nil, alive = alive, paused = isGamePaused() == true,
        hp = alive and math.floor(C.health(p)) or 0,
        zombiesNear = alive and C.nearCached(p) or 0,
        -- false = Wert war nicht lesbar (Anzeige-Ersatz); ChaosCore zeigt dann keine Lage und keine Empfehlung
        hpOk = (function() if not alive then return nil end; local _, ok = C.health(p); return ok == true end)(),
        nearOk = (function() if not alive then return nil end; local _, ok = C.nearCached(p); return ok == true end)(),
        lastSeq = C.lastSeq, missing = C.missing, active = {},
        -- Spielversion für den Versionswächter in ChaosCore (z. B. "42.21.0"); nil, wenn nicht lesbar
        gameVersion = C.gameVersion or (function()
            local ok, v = pcall(function() return tostring(getCore():getGameVersion()) end)
            if not ok or not v then ok, v = pcall(function() return tostring(getCore():getVersion()) end) end
            if ok and v and v ~= "nil" then C.gameVersion = string.sub(v, 1, 20) end
            return C.gameVersion
        end)(),
        -- Statistik: Zähler seit Spielstart der Mod (ChaosCore rechnet die Unterschiede)
        hours = alive and math.floor(p:getHoursSurvived() * 10) / 10 or 0,
        hour = (function() local ok, v = pcall(function() return math.floor(getGameTime():getTimeOfDay() * 10) / 10 end); return ok and v or -1 end)(),
        outside = alive and (function() local ok, v = pcall(function() return p:getCurrentSquare():isOutside() end); return ok and v == true end)() or false,
        kills = alive and p:getZombieKills() or 0,
        save = C.saveName or (function() -- Name des Spielstands (Stream-Check: Testwelt oder bestehende Welt)
            local ok, v = pcall(function() return getWorld():getWorld() end)
            if ok and v then C.saveName = tostring(v) end
            return C.saveName
        end)(), protect = C.protect ~= nil,
        ccDown = C.counts and C.counts.ccDown or 0, lcSurvived = C.counts and C.counts.lcSurvived or 0, lcFailed = C.counts and C.counts.lcFailed or 0,
    }
    if C.statusExtras and alive then -- Zusatzblöcke (z. B. hud aus CCHud), nur bei lebender Figur
        for _, fn in pairs(C.statusExtras) do pcall(fn, doc, p) end
    end
    if C.trackDoc then local ok, t = pcall(C.trackDoc); if ok then doc.track = t end end -- mehr Statistik (CCTrack)
    if C.storyDoc then local ok, t = pcall(C.storyDoc); if ok then doc.stories = t end end -- Gegenstände mit Geschichte (CCTrack)
    if C.trackMissing then doc.trackMissing = C.trackMissing end -- Ereignisse, die diese Spielversion nicht kennt
    if C.sneezeGuard and alive then pcall(C.sneezeGuard, p) end -- hängengebliebenes Niesen beenden (CCEffects)
    for name, _ in pairs(C.ticks) do doc.active[#doc.active + 1] = name end
    doc.blocks = {} -- welche Bausteine diese Mod-Version kann (ChaosCore schaltet fehlende sichtbar ab)
    for name, _ in pairs(C.blocks) do doc.blocks[#doc.blocks + 1] = name end
    writeFile(STATUS_FILE, J.encode(doc))
end

local function addResult(r)
    C.results[#C.results + 1] = r
    while #C.results > KEEP_RESULTS do table.remove(C.results, 1) end
end

local function run(cmd)
    local fn = C.blocks[cmd.cmd]
    if not fn then return { ok = false, err = "unknown_block" } end
    local p = C.player()
    if not p then return { ok = false, err = "no_player" } end
    -- Stream-Check im echten Spielstand: was der Schutz nicht zurücksetzen kann, läuft nicht (Rückhalt zu ChaosCore)
    local args = type(cmd.args) == "table" and cmd.args or {}
    if C.protect and C.protect.strict and C.noUndo and C.noUndo(cmd.cmd, args) then
        return { ok = false, err = "busy", msg = "busy: nur in der Testwelt prüfbar" }
    end
    local ok, info = pcall(fn, type(cmd.args) == "table" and cmd.args or {}, { player = p, user = tostring(cmd.user or ""), seq = cmd.seq })
    if ok then return { ok = true, info = info } end
    -- Bausteine melden erwartbare Ablehnungen als "code: Text" (z. B. error("mercy: ...", 0))
    local msg = tostring(info)
    local code = string.match(msg, "^(%a+):%s") or "error"
    if code ~= "mercy" and code ~= "budget" and code ~= "item" and code ~= "busy" then code = "error" end
    return { ok = false, err = code, msg = msg }
end

local function poll()
    local text = readFile(CMD_FILE)
    if not text then C.primed = true; return false end
    local doc = J.decode(text)
    if type(doc) ~= "table" or type(doc.list) ~= "table" or type(doc.session) ~= "string" then return false end
    local session = doc.session
    -- Wünsche von ChaosCore (z. B. opts.hud = Spielwerte mitschicken); nur bekannte Schalter, nur true/false
    local o = type(doc.opts) == "table" and doc.opts or {}
    -- ms: Meilensteine für Gegenstände mit Geschichte (nur ganze Zahlen > 0, höchstens 12)
    local ms = nil
    if type(o.ms) == "table" then
        ms = {}
        for i, n in ipairs(o.ms) do
            if i > 12 then break end
            if type(n) == "number" and n >= 1 and n == math.floor(n) then ms[n] = true end
        end
    end
    C.opts = { hud = o.hud == true, ms = ms }
    -- Erster Blick nach dem Laden (Spielstand neu geladen, Mod neu gestartet): was schon in der Datei
    -- steht, ist von vorher und wird NICHT nachgeholt. ChaosCore bekommt dafür keine Quittung und erstattet.
    if not C.primed then
        C.primed = true
        local top = C.lastSeq[session] or 0
        for _, cmd in ipairs(doc.list) do top = math.max(top, tonumber(cmd.seq) or 0) end
        C.lastSeq[session] = top
        return false
    end
    local last = C.lastSeq[session] or 0
    local changed = false
    local now = C.now()
    for _, cmd in ipairs(doc.list) do
        local seq = tonumber(cmd.seq) or 0
        if seq > last then
            last = seq
            C.lastSeq[session] = seq
            local r
            if now - (tonumber(cmd.t) or 0) > STALE_SEC then r = { ok = false, err = "stale" }
            else r = run(cmd) end
            r.session, r.seq = session, seq
            addResult(r)
            changed = true
        end
    end
    if changed then writeFile(RES_FILE, J.encode({ v = 1, boot = C.boot, results = C.results })) end
    return changed
end
C.poll = poll

local nextPoll, nextStatus = 0, 0
local function onTick()
    local now = C.now()
    local paused = isGamePaused() == true
    if not paused then
        for name, fn in pairs(C.ticks) do
            local ok, done = pcall(fn, now)
            if not ok or done then C.ticks[name] = nil end
        end
        if now >= nextPoll then
            nextPoll = now + POLL_SEC
            if poll() then writeStatus(); nextStatus = now + STATUS_SEC end
        end
    end
    if now >= nextStatus then nextStatus = now + STATUS_SEC; writeStatus() end
end

for ev, fn in pairs(C.handlers) do if Events[ev] then Events[ev].Remove(fn) end end
C.handlers = { OnTick = onTick, OnTickEvenPaused = onTick }
for ev, fn in pairs(C.handlers) do if Events[ev] then Events[ev].Add(fn) end end
print("[ChaosCore] Brücke " .. C.version .. " bereit")
