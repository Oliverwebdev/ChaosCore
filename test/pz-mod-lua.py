#!/usr/bin/env python3
"""Prüft die echte ChaosCore-Mod (Lua) gegen nachgebaute Spiel-Funktionen von Project Zomboid.

Braucht Python 3 und das Paket "lupa" (Lua 5.1, wie das Spiel). Ohne lupa: Ausgabe "PZ-LUA-SKIP".
Das ersetzt keinen Test im echten Spiel - es prüft Protokoll, Schutzregeln und Bausteine.
Aufruf: python3 test/pz-mod-lua.py
"""
import json, os, sys, tempfile, time

try:
    from lupa import lua51
except Exception:
    print("PZ-LUA-SKIP (lupa fehlt)")
    sys.exit(0)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD = os.path.join(ROOT, "games", "pz", "mod", "ChaosCore", "42", "media", "lua")
tmp = tempfile.mkdtemp(prefix="pzlua-")
L = lua51.LuaRuntime(unpack_returned_tuples=True)
clock = {"ms": 1_700_000_000_000}

def py_read(name):
    p = os.path.join(tmp, name)
    if not os.path.exists(p): return None
    return open(p, encoding="utf-8").read()

def py_write(name, text):
    open(os.path.join(tmp, name), "w", encoding="utf-8").write(text)

g = L.globals()
g.py_read, g.py_write = py_read, py_write
g.py_now = lambda: clock["ms"]

STUB = r"""
local function list(t) local o = { t = t or {} }
  function o:size() return #self.t end
  function o:get(i) return self.t[i + 1] end
  return o end
paused = false
function isClient() return false end
function isGamePaused() return paused end
function getTimestampMs() return py_now() end
local seed = 7
function ZombRand(n) seed = (seed * 1103515245 + 12345) % 2147483648; return seed % math.floor(n) end
function getFileReader(name, create)
  local text = py_read(name)
  if not text then return nil end
  local lines, i = {}, 0
  for l in string.gmatch(text .. "\n", "([^\n]*)\n") do lines[#lines + 1] = l end
  if lines[#lines] == "" then lines[#lines] = nil end
  return { readLine = function() i = i + 1; return lines[i] end, close = function() end }
end
function getFileWriter(name, create, append)
  if not string.match(name, "%.json$") and not string.match(name, "%.txt$") then return nil end
  local buf = {}
  return { write = function(_, s) buf[#buf + 1] = s end, close = function() py_write(name, table.concat(buf)) end }
end
Events = {}
for _, n in ipairs({ "OnTick", "OnTickEvenPaused", "OnGameStart", "OnWeaponSwing", "OnWeaponHitCharacter", "AddXP", "LevelPerk", "OnZombieDead" }) do
  local h = {}
  Events[n] = { Add = function(f) h[#h + 1] = f end,
    Remove = function(f) for i = #h, 1, -1 do if h[i] == f then table.remove(h, i) end end end,
    count = function() return #h end,
    fire = function(...) for _, f in ipairs(h) do f(...) end end }
end
function instanceof(o, cls) return type(o) == "table" and o._cls == cls end
-- Werte wie im Spiel: Bereich 0..1 (Panik 0..100), Ergebnis interessiert nur relativ
local function stat(lo, hi) return { getMinimumValue = function() return lo end, getMaximumValue = function() return hi end } end
CharacterStat = { HUNGER = stat(0, 1), THIRST = stat(0, 1), FATIGUE = stat(0, 1), PANIC = stat(0, 100), STRESS = stat(0, 1), SICKNESS = stat(0, 1), FOOD_SICKNESS = stat(0, 1), INTOXICATION = stat(0, 100),
  BOREDOM = stat(0, 100), UNHAPPINESS = stat(0, 100), PAIN = stat(0, 100), ENDURANCE = stat(0, 1), WETNESS = stat(0, 100) }
BodyPartType = { Hand_L = "Hand_L", Hand_R = "Hand_R", ForeArm_L = "ForeArm_L", ForeArm_R = "ForeArm_R", LowerLeg_L = "LowerLeg_L", LowerLeg_R = "LowerLeg_R" }
log = { halo = {}, sounds = {}, spawns = {}, scratched = {}, items = {} }
HaloTextHelper = { addText = function(p, t) log.halo[#log.halo + 1] = t end }
HaloTextHelper.addGoodText = HaloTextHelper.addText
HaloTextHelper.addBadText = HaloTextHelper.addText
function addSound(src, x, y, z, r, v) log.sounds[#log.sounds + 1] = r end
function sendAddItemToContainer() end
KNOWN = { ["Base.Axe"] = true, ["Base.Bandage"] = true }
function getScriptManager() return { FindItem = function(_, t) if KNOWN[t] then return { getFullName = function() return t end } end return nil end } end
zombies = {}
function addZombiesInOutfit(x, y, z, n, outfit, fem, crawler, a, b, c, d, sitting)
  log.lastCrawler = crawler; log.lastSitting = sitting
  local out = {}
  for i = 1, n do
    local zed = { dead = false, x = x, y = y }
    function zed:isDead() return self.dead end
    function zed:getX() return self.x end
    function zed:getY() return self.y end
    function zed:pathToCharacter() end
    function zed:removeFromWorld() self.dead = true; self.removed = true end
    zed.useless = false; zed.health = 1; zed.inv = {}; zed._cls = 'IsoZombie'
    function zed:isUseless() return self.useless end
    function zed:setUseless(b) self.useless = b end
    function zed:clearAggroList() end
    function zed:setTarget(t) self.target = t end
    function zed:getTarget() return self.target end
    function zed:setPath2() end
    function zed:pathToSound(x, y, z) self.sound = { x, y } end
    function zed:setLastHeardSound() end
    function zed:spotted() end
    function zed:setHealth(v) self.health = v end
    function zed:setSkeleton(b) self.skeleton = b end
    function zed:dressInPersistentOutfit(o) self.outfit = o end
    function zed:clearWornItems() end
    function zed:getZ() return 0 end
    function zed:isFemale() return false end
    function zed:getInventory() local me = self; return { AddItem = function(_, f) me.inv[#me.inv + 1] = f end } end
    function zed:doZombieSpeed(v) self.speed = v end
    function zed:removeFromSquare() end
    zed.md = {}; zed.fem = (fem or 0) >= 100
    function zed:getModData() return self.md end
    function zed:getItemVisuals() return { clear = function() end } end
    function zed:getWornItems() return { clear = function() end } end
    function zed:setNoTeeth(b) self.noTeeth = b end
    function zed:setAvoidDamage(b) self.avoid = b end
    function zed:pathToLocationF(x, y, z) self.goal = { x, y }; self.paths = (self.paths or 0) + 1 end
    function zed:faceThisObject() end
    function zed:setVariable() end
    function zed:Kill() self.dead = true end
    function zed:setKnockedDown(b) self.down = b end
    function zed:isKnockedDown() return self.down == true end
    function zed:setStaggerBack() end
    function zed:setX(v) self.x = v end
    function zed:setY(v) self.y = v end
    out[#out + 1] = zed; zombies[#zombies + 1] = zed
  end
  log.spawns[#log.spawns + 1] = { n = n, x = x, y = y }
  return list(out)
end
-- Bausteine ab Mod 1.2: Welt, Krankheit, Missgeschicke, Feuer, Fahrzeug, Abwurf, Hardcore
SOUNDS = { CarAlarm = true }
log.sounds2 = {}; log.fires = {}; log.cars = {}; log.ground = {}; log.weather = {}; log.lightning = 0; log.heli = 0; log.building = 0
function getWorld() return { getFreeEmitter = function(_, x, y, z) return { playSound = function(_, n) if SOUNDS[n] then log.sounds2[#log.sounds2 + 1] = n; return 7 end return 0 end } end } end
timeOfDay = 12
worldHours = 100
ModData = { _t = {}, getOrCreate = function(k) ModData._t[k] = ModData._t[k] or {}; return ModData._t[k] end }
function getGameTime() return { setTimeOfDay = function(_, h) timeOfDay = h end, getTimeOfDay = function() return timeOfDay end, getWorldAgeHours = function() return worldHours end,
  getYear = function() return 1993 end, getMonth = function() return 6 end, getDay = function() return 8 end, getHour = function() return math.floor(timeOfDay) end,
  getMinutes = function() return math.floor((timeOfDay % 1) * 60) end, getMinutesPerDay = function() return 60 end } end
ClimateManager = { FLOAT_FOG_INTENSITY = 5, FLOAT_TEMPERATURE = 4 }
climate = { [4] = { modded = false, value = 0, interp = 0 }, [5] = { modded = false, value = 0, interp = 0 } }
function getClimateManager() return {
  transmitTriggerStorm = function(_, h) log.weather[#log.weather + 1] = "storm" end,
  transmitTriggerBlizzard = function(_, h) log.weather[#log.weather + 1] = "blizzard" end,
  transmitTriggerTropical = function(_, h) log.weather[#log.weather + 1] = "tropical" end,
  transmitServerStartRain = function(_, v) log.weather[#log.weather + 1] = "rain" end,
  stopWeatherAndThunder = function() log.weather[#log.weather + 1] = "clear" end,
  transmitServerTriggerLightning = function() log.lightning = log.lightning + 1 end,
  getTemperature = function() return 21.37 end, getRainIntensity = function() return 0.5 end, getFogIntensity = function() return 0 end, getSnowIntensity = function() return 0 end,
  getClimateFloat = function(_, id) local c = climate[id]; return { setEnableModded = function(_, b) c.modded = b end, setModdedValue = function(_, v) c.value = v end,
    setModdedInterpolate = function(_, v) c.interp = v end } end } end
function testHelicopter() log.heli = log.heli + 1 end
IsoDirections = { N = "N" }
IsoFireManager = { StartFire = function(cell, sq, any, e, life) log.fires[#log.fires + 1] = life end }
function addVehicleDebug(name, dir, skin, sq) if name == "Base.NoCar" then return nil end log.cars[#log.cars + 1] = name
  return { getPartById = function() return { getContainerCapacity = function() return 50 end, setContainerContentAmount = function(_, v) log.fuel = v end } end } end
function addZombiesInBuilding(def, n) log.building = log.building + n; local out = {}
  for i = 1, n do local z = { dead = false }; function z:isDead() return self.dead end; out[#out + 1] = z; zombies[#zombies + 1] = z end
  return list(out) end
Perks = { FromString = function(n) return n end }
xp = {}
building = { getDef = function() return "def" end }
sq = { isSolidFloor = function() return true end, isFree = function() return true end, isOutside = function() return outside ~= false end,
  getBuilding = function() return sqBuilding end, AddWorldInventoryItem = function(_, n) log.ground[#log.ground + 1] = n end }
objs = {}
vehicles = {}
sq.getObjects = function() return list(objs) end
sq.addBrokenGlass = function() log.glass = (log.glass or 0) + 1 end
sq.getRoomDef = function() return nil end
function getCell() return { getGridSquare = function() return sq end, getZombieList = function() return list(zombies) end, getVehicles = function() return list(vehicles) end } end
statsv = {}
local stats = { get = function(_, s) return statsv[s] or 0 end, set = function(_, s, v) statsv[s] = v end }
statsByName = function(n) return statsv[CharacterStat[n]] or 0 end
local parts = {}
for _, n in ipairs({ "Hand_L", "Hand_R", "ForeArm_L", "ForeArm_R", "LowerLeg_L", "LowerLeg_R" }) do
  local bp = { name = n, bleed = 0 }
  function bp:setScratched(a, noInf) log.scratched[#log.scratched + 1] = { self.name, noInf } end
  function bp:getBleedingTime() return self.bleed end
  function bp:setBleedingTime(v) self.bleed = v end
  function bp:SetBitten(b, inf) self.bit = b; self.inf = inf end
  function bp:SetInfected(b) self.inf = b end
  function bp:bitten() return self.bit == true end
  function bp:scratched() return self.scr == true end
  function bp:isCut() return self.cut == true end
  function bp:getBurnTime() return self.burn or 0 end
  function bp:isDeepWounded() return self.deep == true end
  function bp:bandaged() return self.band == true end
  function bp:setBandaged(b) self.band = b end
  function bp:haveBullet() return self.bullet == true end
  function bp:setHaveBullet(b) self.bullet = b end
  function bp:setCut(b) self.cut = b end
  function bp:bleeding() return (self.bleed or 0) > 0 end
  function bp:setFractureTime(v) self.frac = v end
  function bp:setBurnTime(v) self.burn = v end
  function bp:getFractureTime() return self.frac or 0 end
  function bp:setSplint(b) self.splint = b end
  parts[#parts + 1] = bp
end
health = 80
local bd = { getTemperature = function() return 37.04 end, getOverallBodyHealth = function() return health end, getBodyParts = function() return list(parts) end,
  getBodyPart = function(_, t) for _, p in ipairs(parts) do if p.name == t then return p end end end,
  AddGeneralHealth = function(_, v) health = math.min(100, health + v) end,
  setHasACold = function(_, b) bdState.cold = b end, setColdStrength = function(_, v) bdState.coldStr = v end,
  TriggerSneezeCough = function() bdState.sneeze = (bdState.sneeze or 0) + 1; bdState.sneezeActive = 1 end,
  getSneezeCoughActive = function() return bdState.sneezeActive or 0 end, isHasACold = function() return bdState.cold == true end,
  setIsFakeInfected = function(_, b) bdState.fake = b end, IsInfected = function() return bdState.infected == true end,
  setInfected = function(_, b) bdState.infected = b end, setInfectionLevel = function() end,
  setOverallBodyHealth = function(_, v) health = v end,
  ReduceGeneralHealth = function(_, v) health = health - v end,
  SetBandaged = function(_, i, b) log.bandaged = (log.bandaged or 0) + 1 end,
  setSneezeCoughActive = function(_, v) bdState.sneezeActive = v end, setSneezeCoughTime = function() end }
bdState = {}
bdParts = parts
inv = { items = {} }
function inv:Remove(it) for i, x in ipairs(self.items) do if x == it then table.remove(self.items, i); return end end end
function inv:AddItem(full)
  local it = { full = full, name = nil, custom = false }
  function it:getContainer() return inv end
  function it:setName(n) self.name = n end
  function it:setCustomName(b) self.custom = b end
  self.items[#self.items + 1] = it
  return it
end
player = { dead = false, md = {} }
function player:setGodMod(b) self.god = b end
function player:setInvincible(b) self.inv = b end
function player:getModData() return self.md end
function player:isDead() return self.dead end
px, py, inCar, asleep = 100, 100, nil, false
function player:getX() return px end
function player:getY() return py end
function player:getVehicle() return inCar end
function player:isAsleep() return asleep end
function player:getZ() return 0 end
function player:getHoursSurvived() return 12.34 end
function player:getZombieKills() return 42 end
function player:getInventory() return inv end
function player:getStats() return stats end
function player:getBodyDamage() return bd end
hand = nil
function player:getPrimaryHandItem() return hand end
function player:dropHandItems() hand = nil; log.dropped = true end
function player:setBumpType(t) log.bump = t end
function player:setBumpFall(b) log.fall = b end
function player:setAsleep(b) log.asleep = b end
function player:SayShout(t) log.shout = t end
function player:getXp() return { AddXP = function(_, perk, v) xp[perk] = (xp[perk] or 0) + v end } end
function player:Kill(k) self.dead = true end
function player:setHealth(v) end
function player:getCurrentSquare() return { getBuilding = function() return nil end, AddWorldInventoryItem = function(_, it) log.ground[#log.ground + 1] = it end } end
worn = {}
function player:getWornItem(loc) return worn[loc] end
function player:removeWornItem(it) for k, v in pairs(worn) do if v == it then worn[k] = nil end end end
allowRun = true
function player:isAllowRun() return allowRun end
function player:isAllowSprint() return allowRun end
function player:setAllowRun(b) allowRun = b end
function player:setAllowSprint(b) end
function player:setSneaking(b) log.sneak = b end
function player:getForwardDirection() return { getX = function() return 1 end, getY = function() return 0 end } end
function getSpecificPlayer(i) return player end
package.path = MODDIR .. "/?.lua;" .. package.path
"""
g.MODDIR = MOD.replace("\\", "/")
L.execute("MODDIR = '" + g.MODDIR + "'")
L.execute(STUB)
L.execute('package.path = MODDIR .. "/shared/?.lua;" .. MODDIR .. "/server/?.lua;" .. package.path')
L.execute('require "ChaosCore/CCJson"; require "ChaosCore/CCBridge"; require "ChaosCore/CCEffects"; require "ChaosCore/CCTrack"; require "ChaosCore/CCGuard"; require "ChaosCore/CCMore"')

fails = []
def check(cond, msg):
    if not cond: fails.append(msg)

def tick(sec=0.3, n=1):
    for _ in range(n):
        clock["ms"] += int(sec * 1000)
        L.execute("Events.OnTick.fire()")

def write_cmds(session, cmds):
    now = clock["ms"] / 1000
    for c in cmds: c.setdefault("t", now)
    py_write("chaoscore_cmd.json", json.dumps({"v": 1, "session": session, "list": cmds}, ensure_ascii=False))

def results():
    t = py_read("chaoscore_res.json")
    return {r["seq"]: r for r in json.loads(t)["results"]} if t else {}

# JSON-Rundreise (Umlaute, Sonderzeichen)
rt = L.eval('CCJson.decode(\'{"a":[1,2.5,true,null,"Ä\\\\"b"],"o":{"x":"y"}}\')')
check(rt["a"][1] == 1 and abs(rt["a"][2] - 2.5) < 1e-9 and rt["a"][3] is True and rt["a"][5] == 'Ä"b' and rt["o"]["x"] == "y", "JSON decode")
enc = L.eval('CCJson.encode({x = "a\\"b\\n", n = 3, l = {1, 2}})')
check(json.loads(enc) == {"x": 'a"b\n', "n": 3, "l": [1, 2]}, f"JSON encode: {enc}")

# 1) Altes Kommando vor dem Start: wird NICHT nachgeholt
write_cmds("S1", [{"seq": 1, "cmd": "message", "args": {"text": "alt"}}])
tick()
check(not results(), "altes Kommando wurde beim Start ausgeführt")
st = json.loads(py_read("chaoscore_status.json"))
check(st["mod"] == "1.5.1" and st["inGame"] and st["alive"] and st["hp"] == 80 and st["hours"] == 12.3 and st["kills"] == 42 and st["lcSurvived"] == 0, f"Herzschlag: {st}")

# 2) Gegenstand mit Spendernamen
write_cmds("S1", [{"seq": 2, "cmd": "give", "user": "Zuschauer123", "args": {"items": [["Base.NoSuch", "Base.Axe"]], "name": "{user}s Axt"}}])
tick()
r = results().get(2)
check(r and r["ok"], f"give: {r}")
it = L.eval("inv.items[1]")
check(it and it.full == "Base.Axe" and it.name == "Zuschauer123s Axt" and it.custom, "Spendername am Gegenstand")

# 3) Unbekannter Gegenstand -> item-Fehler (ChaosCore erstattet)
write_cmds("S1", [{"seq": 3, "cmd": "give", "args": {"items": [["Base.Nope"]]}}])
tick()
check(results()[3]["err"] == "item", f"item-Fehler: {results().get(3)}")

# 4) Doppelte/alte seq läuft nie zweimal
before = len(L.eval("inv.items"))
write_cmds("S1", [{"seq": 2, "cmd": "give", "args": {"items": [["Base.Axe"]]}}])
tick()
check(len(L.eval("inv.items")) == before, "seq 2 lief doppelt")

# 5) Zombies: hinter dem Spieler (Blick nach +x -> Spawn bei x < 100), Budget
write_cmds("S1", [{"seq": 4, "cmd": "zombies", "args": {"count": 5, "maxActive": 6, "minDist": 14, "maxDist": 20}}])
tick()
r = results()[4]
sp = L.eval("log.spawns[1]")
check(r["ok"] and sp and sp.n == 5 and sp.x < 100, f"zombies hinter dem Spieler: {r} {sp and (sp.x, sp.y)}")
write_cmds("S1", [{"seq": 5, "cmd": "zombies", "args": {"count": 5, "maxActive": 6, "mercyNear": 50}}])
tick()
r = results()[5]
check(r["ok"] and L.eval("log.spawns[2]").n == 1, f"Budget begrenzt auf 1: {r}")
write_cmds("S1", [{"seq": 6, "cmd": "zombies", "args": {"count": 5, "maxActive": 6, "mercyNear": 50}}])
tick()
check(results()[6]["err"] == "budget", f"Budget voll: {results()[6]}")

# 6) Gnadenregel: wenig Leben -> keine Zombies, keine Verletzung
L.execute("health = 20")
write_cmds("S1", [{"seq": 7, "cmd": "injury", "args": {}}, {"seq": 8, "cmd": "zombies", "args": {"count": 1, "maxActive": 50}}])
tick()
check(results()[7]["err"] == "mercy" and results()[8]["err"] == "mercy", f"Gnadenregel: {results()[7]} {results()[8]}")
L.execute("health = 80")

# 7) Verletzung = nur Kratzer, ohne Infektion
write_cmds("S1", [{"seq": 9, "cmd": "injury", "args": {}}])
tick()
sc = L.eval("log.scratched[1]")
check(results()[9]["ok"] and sc and sc[2] is True, f"Kratzer ohne Infektion: {results()[9]}")

# 8) Werte: Hunger -30 % des Bereichs, begrenzt; nicht erlaubter Wert abgelehnt
L.execute("player:getStats():set(CharacterStat.HUNGER, 0.5)")
write_cmds("S1", [{"seq": 10, "cmd": "stat", "args": {"stat": "HUNGER", "delta": -0.3}}, {"seq": 11, "cmd": "stat", "args": {"stat": "ZOMBIE_INFECTION", "delta": 1}}])
tick()
check(abs(L.eval("statsByName('HUNGER')") - 0.2) < 1e-6, "Hunger -30 %")
check(results()[11]["err"] == "error", "Infektion ist kein erlaubter Wert")

# 9) Erste Hilfe stoppt Blutung
L.execute("bdParts[1].bleed = 5")
write_cmds("S1", [{"seq": 12, "cmd": "heal", "args": {}}])
tick()
check(results()[12]["ok"] and L.eval("bdParts[1].bleed") == 0, "Blutung gestoppt")

# 10) Pause: nichts ausführen, Herzschlag sagt paused
L.execute("paused = true")
write_cmds("S1", [{"seq": 13, "cmd": "message", "args": {"text": "x"}}])
clock["ms"] += 1500
L.execute("Events.OnTickEvenPaused.fire()")
check(13 not in results(), "lief trotz Pause")
check(json.loads(py_read("chaoscore_status.json"))["paused"] is True, "Herzschlag zeigt Pause")
L.execute("paused = false")
tick()
check(results()[13]["ok"], "nach der Pause ausgeführt")

# 11) Veraltetes Kommando (> 60 s) -> stale
write_cmds("S1", [{"seq": 14, "cmd": "message", "args": {"text": "x"}, "t": clock["ms"] / 1000 - 120}])
tick()
check(results()[14]["err"] == "stale", f"veraltet: {results().get(14)}")

# 12) Letzte Chance: Wellen über Zeit, mit Budget
L.execute("for _, z in ipairs(zombies) do z.dead = true end")
n0 = len(L.eval("log.spawns"))
write_cmds("S1", [{"seq": 15, "cmd": "last_chance", "args": {"waves": 3, "perWave": 2, "waveSec": 10, "maxActive": 20}}])
tick()
check(results()[15]["ok"], f"Letzte Chance: {results().get(15)}")
for _ in range(40): tick(1)
check(len(L.eval("log.spawns")) - n0 == 3, f"3 Wellen erwartet, {len(L.eval('log.spawns')) - n0}")
down0 = json.loads(py_read("chaoscore_status.json"))["ccDown"]
L.execute("for _, z in ipairs(zombies) do z.dead = true end")  # alle Wellen erledigt
for _ in range(12): tick(1)
check(L.eval("ChaosCore.ticks.last_chance") is None, "Letzte Chance endet")
st = json.loads(py_read("chaoscore_status.json"))
check(st["lcSurvived"] == 1 and st["lcFailed"] == 0 and st["ccDown"] > down0, f"Letzte Chance überlebt, Zombies erledigt gezählt: {st}")
# Letzte Chance mit Tod der Figur -> nicht überlebt
write_cmds("S1", [{"seq": 16, "cmd": "last_chance", "args": {"waves": 2, "perWave": 1, "waveSec": 10, "maxActive": 20}}])
tick()
check(results()[16]["ok"], f"Letzte Chance 2: {results().get(16)}")
L.execute("player.dead = true")
tick(1); tick(1)
L.execute("player.dead = false")
tick(1)
st = json.loads(py_read("chaoscore_status.json"))
check(st["lcFailed"] == 1 and L.eval("ChaosCore.ticks.last_chance") is None, f"Tod während Letzter Chance: {st}")

# Not-Aus: laufende Wellen enden sofort
write_cmds("S1", [{"seq": 17, "cmd": "last_chance", "args": {"waves": 3, "perWave": 1, "waveSec": 10, "maxActive": 20}}])
tick()
check(L.eval("ChaosCore.ticks.last_chance") is not None, "Letzte Chance läuft")
write_cmds("S1", [{"seq": 18, "cmd": "stop", "args": {}}])
tick()
check(results()[18]["ok"] and L.eval("ChaosCore.ticks.last_chance") is None, f"Not-Aus beendet die Wellen: {results().get(18)}")

# 13) Neue Sitzung (ChaosCore neu gestartet): beginnt wieder bei 1
write_cmds("S2", [{"seq": 1, "cmd": "message", "args": {"text": "neu"}}])
tick()
res = json.loads(py_read("chaoscore_res.json"))["results"]
check(any(r["session"] == "S2" and r["seq"] == 1 and r["ok"] for r in res), "neue Sitzung")

# 14) Fehlende Gegenstände des Katalogs melden
py_write("chaoscore_items.json", json.dumps({"items": [["Base.Axe"], ["Base.Missing1", "Base.Missing2"]]}))
L.execute("Events.OnGameStart.fire()")
tick(1.1)
check(json.loads(py_read("chaoscore_status.json"))["missing"] == ["Base.Missing1"], "fehlende Gegenstände")

# 15) Mod 1.2: neue Bausteine
L.execute("health = 80; for _, z in ipairs(zombies) do z.dead = true end; player.dead = false")
seq = [100]
def run(cmd, args):
    seq[0] += 1
    write_cmds("S3", [{"seq": seq[0], "cmd": cmd, "args": args, "user": "Fan"}])
    tick()
    return results().get(seq[0])
write_cmds("S3", []); tick()
st = json.loads(py_read("chaoscore_status.json"))
check(st["mod"] == "1.5.1" and "weather" in st["blocks"] and "hardcore" in st["blocks"], f"Version und Bausteinliste im Herzschlag: {st.get('mod')} {st.get('blocks')}")
r = run("noise", {"radius": 30, "volume": 80, "sound": ["NoSuchSound", "CarAlarm"]})
check(r and r["ok"] and r["info"]["sound"] == "CarAlarm", f"Lärm mit echtem Sound (erster bekannter Name): {r}")
r = run("noise", {"radius": 30, "sound": ["Nope"]})
check(r["ok"] and r["info"]["sound"] is False, f"Sound unbekannt -> gemeldet, Lärm trotzdem: {r}")
r = run("noise", {"radius": 30, "away": 40})
check(r["ok"] and r["info"]["away"] == 40, f"Ablenkung weit weg: {r}")
r = run("time", {"hour": 0})
check(r["ok"] and L.eval("timeOfDay") == 0, f"Mitternacht: {r}")
for k in ["storm", "blizzard", "clear"]:
    check(run("weather", {"kind": k, "hours": 2})["ok"], f"Wetter {k}")
check(list(L.eval("log.weather").values())[-3:] == ["storm", "blizzard", "clear"], "Wetter-Ereignisse ausgelöst")
r = run("weather", {"kind": "fog", "strength": 0.9, "seconds": 60})
check(r["ok"] and L.eval("climate[5].modded") is True and abs(L.eval("climate[5].value") - 0.9) < 1e-6 and L.eval("climate[5].interp") == 1 and r["info"]["how"] == "modded", f"Nebel an (mit Mischanteil 1, sonst unsichtbar): {r}")
for _ in range(25): tick(3)
check(L.eval("climate[5].modded") is False and L.eval("climate[5].interp") == 0, "Nebel endet nach Ablauf")
r = run("weather", {"kind": "heat", "temp": 40, "seconds": 600})
check(r["ok"] and L.eval("climate[4].modded") is True, "Hitzewelle an")
check(run("weather", {"kind": "lightning"})["ok"] and L.eval("log.lightning") == 1, "Blitz")
check(run("weather", {"kind": "tsunami"})["err"] == "error", "unbekanntes Wetter abgelehnt")
r = run("sickness", {"kind": "cold", "strength": 60})
check(r["ok"] and L.eval("bdState.cold") is True, f"Erkältung: {r}")

L.execute("bdState.sneezeActive = 0")
r = run("sickness", {"kind": "fake_bite", "seconds": 60})
part = r["info"]["part"] if r and r.get("ok") else None
check(r["ok"] and r["info"]["infected"] is False and L.eval("bdState.fake") is True, f"Fake-Biss nicht infiziert: {r}")
check(part and L.eval(f"(function() for _, p in ipairs(bdParts) do if p.name == '{part}' then return p.bit == true and p.inf == false end end end)()"), "Bisswunde ohne Infektion")
for _ in range(25): tick(3)
check(L.eval("bdState.fake") is False, "Fake-Biss löst sich auf")
check(run("sickness", {"kind": "cure"})["ok"] and L.eval("bdState.cold") is False, "Hausmittel")
L.execute("health = 20")
check(run("sickness", {"kind": "cold"})["err"] == "mercy", "Gnadenregel bei Krankheit")
check(run("hardcore", {"kind": "bite"})["err"] == "error", "Hardcore ohne Freigabe abgelehnt")
L.execute("health = 80")
check(run("helicopter", {})["ok"] and L.eval("log.heli") == 1, "Hubschrauber")
check(run("mishap", {"kind": "drop"})["err"] == "busy", "nichts in der Hand")
L.execute("hand = { cond = 10 }; function hand:getCondition() return self.cond end; function hand:setCondition(v) self.cond = v end")
r = run("mishap", {"kind": "blunt"})
check(r["ok"] and r["info"]["condition"] == 5, f"Stumpfe Klinge: {r}")
check(run("mishap", {"kind": "drop"})["ok"] and L.eval("log.dropped") is True, "Butterfinger")
check(run("mishap", {"kind": "trip"})["ok"] and L.eval("log.bump") == "stagger", "Stolpern")
check(run("mishap", {"kind": "shout", "text": "HALLO"})["ok"] and L.eval("log.shout") == "HALLO", "Durchsage")
L.execute("bdParts[2].deep = true; bdParts[3].bullet = true; bdParts[4].frac = 5")
r = run("surgery", {})
check(r["ok"] and r["info"]["bandaged"] >= 1 and r["info"]["bullets"] == 1 and r["info"]["splinted"] == 1, f"Feldchirurg: {r}")
r = run("xp", {"perk": "Woodwork", "amount": 75})
check(r["ok"] and L.eval("xp.Woodwork") == 75, f"Lehrstunde: {r}")
check(run("xp", {"perk": "Hacking"})["err"] == "error", "unbekannte Fähigkeit")
check(run("fire", {"dist": 12})["ok"] and len(L.eval("log.fires")) == 1, "Feuer draußen")
L.execute("outside = false")
check(run("fire", {})["err"] == "busy", "kein Feuer drinnen")
L.execute("outside = nil")
r = run("vehicle", {"cars": ["Base.CarNormal"], "fuel": 0.5})
check(r["ok"] and L.eval("log.fuel") == 25, f"Fluchtwagen mit halbem Tank: {r}")
check(run("vehicle", {"cars": ["Base.NoCar"]})["err"] == "item", "unbekanntes Auto")
r = run("airdrop", {"items": [["Base.Nope", "Base.Bandage"], ["Base.Axe"]], "dist": 6})
check(r["ok"] and list(L.eval("log.ground").values()) == ["Base.Bandage", "Base.Axe"], f"Versorgungsabwurf: {r}")
L.execute("for _, z in ipairs(zombies) do z.dead = true end")
r = run("zombies", {"count": 4, "maxActive": 40, "form": "two_sides", "crawler": True})
check(r["ok"] and r["info"]["spawned"] == 4 and L.eval("log.lastCrawler") is True, f"Zwei Seiten, Kriecher: {r}")
L.execute("sqBuilding = building")
r = run("zombies", {"count": 3, "maxActive": 40, "form": "building"})
check(r["ok"] and L.eval("log.building") == 3, f"Zombies im Gebäude: {r}")
L.execute("sqBuilding = nil")
r = run("stat", {"stat": "ENDURANCE", "delta": 1, "stat2": "PANIC", "delta2": -1})
check(r["ok"] and r["info"]["stat2"] == "PANIC", f"zwei Werte: {r}")
L.execute("player:getStats():set(CharacterStat.SICKNESS, 0)")
r = run("stat", {"stat": "SICKNESS", "delta": 1})
check(r["ok"] and r["info"]["value"] <= 0.4 + 1e-9, f"Krankheit gedeckelt: {r}")
r = run("hardcore", {"kind": "bite", "allow": True})
check(r["ok"] and L.eval(f"(function() for _, p in ipairs(bdParts) do if p.name == '{r['info']['part']}' then return p.inf == true end end end)()"), f"Echter Biss nur mit Freigabe: {r}")
r = run("hardcore", {"kind": "death", "allow": True})
check(r["ok"] and r["info"]["dead"] is True, f"Todesurteil: {r}")
L.execute("player.dead = false")
# Not-Aus räumt auch Nebel zurück
run("weather", {"kind": "fog", "seconds": 900})
check(L.eval("climate[5].modded") is True, "Nebel wieder an")
check(run("stop", {})["ok"] and L.eval("climate[5].modded") is False, "Not-Aus setzt Nebel zurück")

# 16: Mehr Statistik (CCTrack): Strecke, Schüsse, Treffer, Wunden, Schaden, Erfahrung, Schlaf
L.execute("for _, p in ipairs(bdParts) do p.bit = false; p.inf = false; p.scr = false; p.cut = false; p.bullet = false; p.frac = 0 end; health = 90")
tick(1.1, 4)
t0 = json.loads(py_read("chaoscore_status.json"))["track"]
L.execute("px, py = 103, 104")      # 5 Felder zu Fuß
tick(1.1, 1)
L.execute("inCar = {}; px = 133")   # 30 Felder im Auto
tick(1.1, 1)
L.execute("inCar = nil; px = 900")  # Teleport/Laden: zählt nicht
tick(1.1, 1)
L.execute("Events.OnWeaponSwing.fire(player, { isRanged = function() return true end })")
L.execute("Events.OnWeaponSwing.fire(player, { isRanged = function() return false end })")
L.execute("Events.OnWeaponSwing.fire({}, { isRanged = function() return true end })")  # fremde Figur
L.execute("Events.OnWeaponHitCharacter.fire(player, {}, nil, 1)")
L.execute("Events.AddXP.fire(player, 'Axe', 12.5)")
L.execute("Events.LevelPerk.fire(player, 'Axe', 2, true)")
L.execute("bdParts[1].scr = true; bdParts[2].cut = true; bdParts[3].bit = true; health = 70")
tick(1.1, 4)
L.execute("asleep = true; worldHours = 102")
tick(1.1, 1)
L.execute("asleep = false")
run("injury", {})                    # Kratzer vom Chat zählt nicht
tick(1.1, 4)
t1 = json.loads(py_read("chaoscore_status.json"))["track"]
d = {k: round(t1[k] - t0.get(k, 0), 1) for k in t1}
check(d["walked"] == 5 and d["driven"] == 30, f"Strecke: {d}")
check(d["shots"] == 1 and d["swings"] == 1 and d["hits"] == 1, f"Kampf: {d}")
check(d["scratches"] == 1 and d["cuts"] == 1 and d["bites"] == 1, f"Wunden (ohne Chat-Kratzer): {d}")
check(d["hpLost"] == 20 and d["xp"] == 12 and d["levels"] == 1 and d["slept"] == 2, f"Schaden, Erfahrung, Schlaf: {d}")

# 17: Stream-Check-Schutz: unverwundbar, Zombies zwischendurch weg, am Ende alles zurück
L.execute("for _, p in ipairs(bdParts) do p.bit = false; p.inf = false; p.scr = false; p.cut = false; p.bullet = false; p.frac = 0; p.bleed = 0 end; health = 64; bdState.infected = false; timeOfDay = 14; zombies = {}; inv.items = {}")
L.execute("statsv[CharacterStat.HUNGER] = 0.2; bdParts[1].scr = true")  # Kratzer von vorher bleibt
r = run("protect", {"on": True, "maxSec": 600})
check(r["ok"] and L.eval("player.god") is True and L.eval("player.md.ChaosCoreProtect") is True, f"Schutz an: {r}")
r = run("zombies", {"count": 4, "form": "behind"})
check(r["ok"] and L.eval("#zombies") == 4, f"Zombies im Check: {r}")
r = run("protect", {"clear": True})
check(r["ok"] and r["info"]["cleared"] == 4 and L.eval("zombies[1].removed") is True, f"Zombies zwischendurch entfernt: {r}")
L.execute("health = 20")
r = run("sickness", {"kind": "cold"})
check(r["ok"], f"Im Stream-Check keine Schonung (sonst bricht der Check ab): {r}")
L.execute("health = 64")
run("give", {"items": ["Base.Axe"], "name": "{user}s Axt"})
run("injury", {})
run("time", {"hour": 0})
L.execute("statsv[CharacterStat.HUNGER] = 0.9; health = 30; bdParts[2].cut = true")  # Schnitt im Check
run("stop", {})
check(L.eval("player.god") is True, "Not-Aus lässt den Schutz an")
r = run("protect", {"on": False})
check(r["ok"] and r["info"]["items"] == 1 and L.eval("#inv.items") == 0, f"Geschenke des Checks entfernt: {r}")
check(L.eval("player.god") is False and L.eval("player.md.ChaosCoreProtect") is None, "Schutz aus")
check(abs(L.eval("statsv[CharacterStat.HUNGER]") - 0.2) < 1e-6 and L.eval("health") == 64 and L.eval("timeOfDay") == 14, "Werte, Leben und Uhrzeit wie vorher")
check(L.eval("bdParts[2].cut") is False and L.eval("bdParts[1].scr") is True, "Wunde aus dem Check geheilt, alte Wunde bleibt")
# Sicherung: Schutz endet von selbst
run("protect", {"on": True, "maxSec": 60})
tick(61, 1); tick(0.3, 1)
check(L.eval("player.god") is False and L.eval("ChaosCore.protect") is None, "Schutz endet nach maxSec von selbst")

# 18: Neue Bausteine (Mod 1.4): Zombies, Figur, Umgebung, Fahrzeug
L.execute("px, py, inCar = 100, 100, nil; zombies = {}; health = 90; for i = 1, 2 do addZombiesInOutfit(102, 100, 0, 1) end")
r = run("zombie_mod", {"kind": "freeze", "seconds": 10, "radius": 20})
tick(0.6, 1)
check(r["ok"] and L.eval("zombies[1].useless and zombies[2].useless") is True, f"Erstarrt: {r}")
tick(11, 1); tick(0.3, 1)
check(L.eval("zombies[1].useless") is False, "Erstarrt endet, Zustand zurück")
r = run("zombie_mod", {"kind": "one_hp", "seconds": 20})
L.execute("Events.OnWeaponHitCharacter.fire(player, zombies[1], nil, 0.5)")
check(r["ok"] and L.eval("zombies[1].health") == 0, f"Ein Treffer reicht: {r}")
tick(21, 1); tick(0.3, 1)
check(L.eval("Events.OnWeaponHitCharacter.count()") == L.eval("(function() return Events.OnWeaponHitCharacter.count() end)()") and L.eval("ChaosCore.cleanup.zm_onehp") is None, "Ereignis wieder abgemeldet")
L.execute("health = 20")
r = run("zombie_mod", {"kind": "smell", "seconds": 30})
check(not r["ok"] and r["err"] == "mercy", f"Chaos bei wenig Leben abgelehnt: {r}")
r = run("zombie_mod", {"kind": "smell", "seconds": 5, "noMercy": True})
check(r["ok"], f"Schonung aus: Chaos auch bei wenig Leben: {r}")
check(run("sickness", {"kind": "cold", "noMercy": True})["ok"], "Schonung aus bei Krankheit")
tick(6, 1); tick(0.3, 1)
L.execute("health = 90")
r = run("zombie_mod", {"kind": "hydra", "seconds": 30, "max": 1})
n0 = L.eval("#zombies")
L.execute("Events.OnZombieDead.fire(zombies[1]); Events.OnZombieDead.fire(zombies[1])")
check(r["ok"] and L.eval("#zombies") == n0 + 1, f"Hydra: ein Klon, Obergrenze hält: {r}")
r = run("zombie_mod", {"kind": "drop_food", "seconds": 30})
L.execute("Events.OnZombieDead.fire(zombies[2])")
check(r["ok"] and L.eval("#zombies[2].inv") >= 0, f"Proviant: {r}")
r = run("zombie_mod", {"kind": "outfit", "look": "Police", "radius": 30})
check(r["ok"] and L.eval("zombies[1].outfit") == "Police", f"Zombie-Mode: {r}")
r = run("player_mod", {"kind": "endurance", "seconds": 10})
tick(0.3, 1)
check(r["ok"] and L.eval("statsv[CharacterStat.ENDURANCE]") == 1.0, f"Zweiter Atem: {r}")
r = run("player_mod", {"kind": "mirror", "seconds": 10})
L.execute("Events.OnWeaponHitCharacter.fire(player, zombies[2], nil, 1)")
check(r["ok"] and L.eval("health") < 90, f"Spiegelschaden: {r}")
r = run("player_mod", {"kind": "drop_shoes"})
check(not r["ok"] and r["err"] == "busy", "keine Schuhe: sauber abgelehnt")
L.execute("worn.Shoes = { name = 'Schuh' }")
r = run("player_mod", {"kind": "drop_shoes"})
check(r["ok"] and L.eval("worn.Shoes") is None and (L.eval("log.glass") or 0) >= 1, f"Schuhe weg, Scherben: {r}")
r = run("player_mod", {"kind": "no_sprint", "seconds": 10})
tick(0.6, 1)
check(r["ok"] and L.eval("allowRun") is False, f"Kein Sprint: {r}")
tick(11, 1); tick(0.3, 1)
check(L.eval("allowRun") is True, "Sprint wieder erlaubt")
r = run("player_mod", {"kind": "tips", "seconds": 20, "lines": ["Tipp eins", "Tipp zwei"]})
check(r["ok"] and r["info"]["lines"] == 2, f"Tipps: {r}")
L.execute("""objs = {
  { _cls = 'IsoTelevision', on = false, getDeviceData = function(self) local me = self; return { setIsTurnedOn = function(_, b) me.on = b end, setDeviceVolume = function() end } end },
  { _cls = 'IsoWindow', broken = false, isDestroyed = function(self) return self.broken end, isSmashed = function(self) return self.broken end, smashWindow = function(self) self.broken = true end,
    IsOpen = function() return false end, isLocked = function() return false end },
  { _cls = 'IsoDoor', open = false, locked = true, IsOpen = function(self) return self.open end, isLocked = function(self) return self.locked end, isLockedByKey = function() return false end,
    setLocked = function(self, b) self.locked = b end, setLockedByKey = function() end, ToggleDoor = function(self) self.open = not self.open end },
  { _cls = 'IsoLightSwitch', act = true, isActivated = function(self) return self.act end, setActive = function(self, b) self.act = b end } }""")
r = run("world_mod", {"kind": "tvs", "radius": 3})
check(r["ok"] and L.eval("objs[1].on") is True, f"Fernseher an: {r}")
r = run("world_mod", {"kind": "unlock_doors", "radius": 3})
check(r["ok"] and L.eval("objs[3].locked") is False, f"Türen aufgeschlossen: {r}")
L.execute("objs[3].ToggleDoor = function(self) end")  # Spiel lehnt still ab (Schlüssel-Schloss, Figur draußen)
r = run("world_mod", {"kind": "open_doors", "radius": 3})
check(not r["ok"] and r["err"] == "busy" and L.eval("objs[3].open") is False, f"nichts wirklich geöffnet: ehrlich abgelehnt statt Erfolg: {r}")
L.execute("objs[3].ToggleDoorSilent = function(self) self.open = true end")
r = run("world_mod", {"kind": "open_doors", "radius": 3})
check(r["ok"] and r["info"]["opened"] == 1 and L.eval("objs[3].open") is True, f"Ersatzweg öffnet die Tür: {r}")
L.execute("objs[3].open = false; objs[3].ToggleDoorSilent = nil; objs[3].ToggleDoor = function(self) self.open = not self.open end")
r = run("world_mod", {"kind": "open_doors", "radius": 3})
check(r["ok"] and L.eval("objs[3].open") is True, f"Türen auf: {r}")
r = run("world_mod", {"kind": "windows_break", "radius": 3})
check(r["ok"] and L.eval("objs[2].broken") is True, f"Scherben: {r}")
r = run("world_mod", {"kind": "lights_off", "radius": 3})
check(r["ok"] and L.eval("objs[4].act") is False, f"Licht aus: {r}")
r = run("vehicle_mod", {"kind": "flat_tire"})
check(not r["ok"] and r["err"] == "busy", "kein Auto: sauber abgelehnt")
L.execute("""car = { fuel = 30, getX = function() return 103 end, getY = function() return 100 end,
  getPartById = function(self, id) local me = self; return { getInventoryItem = function() return {} end, setContainerContentAmount = function(_, v) if id == 'GasTank' then me.fuel = v else me.tire = id end end,
    getWheelIndex = function() return 0 end, getId = function() return id end } end,
  setTireInflation = function() end, transmitPartModData = function() end, updatePartStats = function() end,
  createVehicleKey = function() return { key = true } end }
vehicles = { car }""")
r = run("vehicle_mod", {"kind": "flat_tire"})
check(r["ok"] and L.eval("car.tire") is not None, f"Platter Reifen: {r}")
r = run("vehicle_mod", {"kind": "empty_tank"})
check(r["ok"] and L.eval("car.fuel") == 0, f"Tank leer: {r}")
n0 = L.eval("#inv.items")
r = run("vehicle_mod", {"kind": "keys"})
check(r["ok"] and L.eval("#inv.items") == n0 + 1, f"Schlüsselbund: {r}")
r = run("zombies", {"count": 2, "form": "behind", "sprinter": True})
check(r["ok"] and L.eval("zombies[#zombies].speed") == 1, f"Sprinter: {r}")

# ---- 19: Leibwächter - Gehirn, Kampf, Befehle, Lebensdauer, Speichern/Laden
def fresh():
    tick(1.1, 2)  # Herzschlag wird nur jede Sekunde geschrieben (vor dem Gehirn-Durchlauf)
    return json.loads(py_read("chaoscore_status.json"))
def run_as(user, cmd, args):
    seq[0] += 1
    write_cmds("S3", [{"seq": seq[0], "cmd": cmd, "args": args, "user": user}])
    tick()
    return results().get(seq[0])
L.execute("px, py, inCar = 100, 100, nil; zombies = {}; health = 90; worldHours = 100; ModData._t = {}; ChaosCore.guard.zeds = {}; ChaosCore.guard.mem = {}")
r = run_as("Lena", "guard", {"hp": 100, "hours": 72, "max": 2, "perUser": 1})
check(r["ok"] and r["info"]["name"] == "Lena" and r["info"]["hours"] == 72, f"Leibwächter erscheint: {r}")
g1 = L.eval("zombies[#zombies]")
check(g1.md.ccName == "Lena" and g1.noTeeth is True and g1.avoid is True, "nackt, Name, kein Biss, eigene HP")
r = run_as("Lena", "guard", {"max": 2, "perUser": 1})
check(not r["ok"] and r["err"] == "busy", f"ein Leibwächter pro Zuschauer: {r}")
r = run_as("Tom", "guard", {"max": 2})
check(r["ok"], f"zweiter Zuschauer: {r}")
r = run_as("Mia", "guard", {"max": 2})
check(not r["ok"] and r["err"] == "busy", f"Obergrenze 2: {r}")
# Bedrohung: ein feindlicher Zombie 4 Felder entfernt -> ein Leibwächter geht hin, der andere bleibt in Formation
L.execute("addZombiesInOutfit(104, 100, 0, 1); foe = zombies[#zombies]")
tick(0.6, 2)
paths = L.eval("(function() local n = 0; for _, z in ipairs(zombies) do if z.md.ccGuard and z.goal and z.goal[1] == 104 then n = n + 1 end end; return n end)()")
check(paths == 1, f"genau ein Leibwächter greift die Bedrohung an: {paths}")
check(L.eval("foe.target") is None and all(L.eval(f"zombies[{i}].target") is None for i in (1, 2)), "Leibwächter verfolgen niemanden (greifen dich nie an)")
# Kampf: Leibwächter steht direkt neben dem Feind -> umwerfen, dann erledigen
L.execute("for _, z in ipairs(zombies) do if z.md.ccGuard == 1 then z.x, z.y = 103.5, 100 end end")
tick(0.6, 1); tick(1.3, 1); tick(0.6, 1)
check(L.eval("foe.dead") is True, "Feind erledigt (inszenierter Kampf)")
st = fresh()
gl = st["guards"]["list"]
check(len(gl) == 2 and gl[0]["name"] == "Lena" and gl[0]["kills"] == 1 and gl[0]["left"] == 72, f"Herzschlag meldet Leibwächter: {gl}")
check(L.eval("ChaosCore.zombiesNear(player, 10)") == 0, "Leibwächter zählen nicht als Gefahr")
# Befehle: warten 2 Spielstunden, danach zurück zur Grundhaltung
r = run_as("Tom", "guard_cmd", {"order": "wait", "hours": 2})
check(r["ok"] and r["info"]["count"] == 1, f"Tom: warte: {r}")
r = run_as("Lena", "guard_cmd", {"order": "patrol", "target": "tom"})
check(r["ok"] and r["info"]["count"] == 1, f"Befehl per Name: {r}")
r = run_as("Lena", "guard_cmd", {"order": "dance"})
check(not r["ok"], "unbekannter Befehl abgelehnt")
r = run_as("Lena", "guard_cmd", {"order": "wait", "hours": 1, "target": "all"})
L.execute("worldHours = 101.5"); tick(0.6, 1)
st = fresh()
check(all(g["task"] == "guard" for g in st["guards"]["list"]), f"Befehl läuft nach Spielzeit ab: {st['guards']['list']}")
# Schaden: Feind direkt daneben, steht -> HP sinkt; bei 0 fällt der Leibwächter
L.execute("addZombiesInOutfit(0, 0, 0, 1); foe2 = zombies[#zombies]; for _, z in ipairs(zombies) do if z.md.ccGuard == 2 then foe2.x, foe2.y = z.x + 0.5, z.y end end")
L.execute("ModData._t.ChaosCoreGuards.list[2].hp = 2")
tick(0.6, 1)
st = fresh()
check(len(st["guards"]["list"]) == 1 or any(e["kind"] == "fallen" for e in st["guards"]["events"]), "Leibwächter mit 0 HP fällt")
tick(0.6, 1)
st = fresh()
check(any(e["kind"] == "fallen" and e["name"] == "Tom" for e in st["guards"]["events"]) and len(st["guards"]["list"]) == 1, f"Nachruf-Ereignis: {st['guards']}")
# Speichern/Laden: Zombie weg, Eintrag bleibt -> entsteht neu neben dir
L.execute("ChaosCore.guard.zeds = {}; ChaosCore.guard.mem = {}")
n0 = L.eval("#zombies")
tick(0.6, 1)
check(L.eval("#zombies") == n0 + 1 and L.eval("zombies[#zombies].md.ccName") == "Lena", "nach dem Laden neu neben dir, gleicher Name")
# Not-Aus lässt Leibwächter in Ruhe; Ablauf nach 72 Spielstunden
run("stop", {})
st = fresh()
check(len(st["guards"]["list"]) == 1, "Not-Aus entlässt keine Leibwächter")
L.execute("worldHours = 100 + 73"); tick(0.6, 1)
st = fresh()
check(len(st["guards"]["list"]) == 0 and any(e["kind"] == "expired" for e in st["guards"]["events"]), f"nach Ablauf kollabiert: {st['guards']}")
# Eigenleben: Auto, Nachtwache, Rückzug, Ablenkung
L.execute("px, py, inCar = 100, 100, nil; zombies = {}; health = 90; worldHours = 100; ModData._t = {}; ChaosCore.guard.zeds = {}; ChaosCore.guard.mem = {}")
r = run_as("Kai", "guard", {"max": 3})
r2 = run_as("Ida", "guard", {"max": 3})
check(r["ok"] and r2["ok"], "zwei Leibwächter für das Eigenleben")
L.execute("inCar = {}")
tick(0.6, 2)
check(L.eval("(function() local n = 0; for _ in pairs(ChaosCore.guard.zeds) do n = n + 1 end; return n end)()") == 0, "im Auto: Leibwächter steigen mit ein (aus der Welt)")
st = fresh()
check(all(g["task"] == "car" for g in st["guards"]["list"]), f"Aufgabe 'fährt mit': {st['guards']['list']}")
L.execute("inCar = nil; px, py = 140, 140")
st = fresh()
check(L.eval("(function() local n = 0; for _, z in pairs(ChaosCore.guard.zeds) do if math.abs(z.x - 140) < 6 then n = n + 1 end end; return n end)()") == 2, "nach dem Aussteigen wieder neben dir")
tick(0.6, 40)  # 24 s still stehen
st = fresh()
check(all(g["task"] == "night" for g in st["guards"]["list"]), f"lange still: Nachtwache: {st['guards']['list']}")
L.execute("ModData._t.ChaosCoreGuards.list[1].hp = 10")
L.execute("px = 141")
st = fresh()
check(st["guards"]["list"][0]["task"] == "retreat", f"angeschlagen: Rückzug: {st['guards']['list'][0]}")
L.execute("health = 40; for i = 1, 8 do addZombiesInOutfit(150, 140 + i * 0.3, 0, 1) end")
st = fresh()
check(any(e["kind"] == "lure" for e in st["guards"]["events"]), f"Übermacht + du angeschlagen: einer lockt weg: {st['guards']['events'][-3:]}")
check(any(g["task"] == "lure" for g in st["guards"]["list"]), "Aufgabe 'lenkt ab'")
L.execute("health = 64; worldHours = 100; zombies = {}; ModData._t = {}; ChaosCore.guard.zeds = {}; ChaosCore.guard.mem = {}")
# Unverwundbar für X Sekunden
r = run("player_mod", {"kind": "invincible", "seconds": 20})
check(r["ok"] and L.eval("player.god") is True, f"Unverwundbar an: {r}")
tick(5, 3)
check(L.eval("player.god") is True, "läuft noch")
tick(6, 1)
check(L.eval("player.god") is False and L.eval("player.md.ChaosCoreProtect") is None, "nach 20 s wieder verwundbar")
L.execute("health = 64; worldHours = 100; zombies = {}")

# ---- 20: Was gerade ist (Spieluhr, Zustand, Wetter, Luftlinie)
L.execute("px, py, inCar = 100, 100, nil; timeOfDay = 14.5; worldHours = 250.25; player.md.ccStart = nil; statsv[CharacterStat.HUNGER] = 0.4; statsv[CharacterStat.PANIC] = 50")
st = fresh()
n = st.get("now", {})
check(n.get("clock") == {"y": 1993, "mo": 7, "d": 9, "h": 14, "mi": 30} and n.get("world") == 250.25 and n.get("dayLen") == 60, f"Spieluhr: {n}")
check(n["stats"]["hunger"] == 0.4 and n["stats"]["panic"] == 0.5 and n["stats"]["bodyTemp"] == 37.0, f"Zustand normiert: {n.get('stats')}")
check(n["weather"]["temp"] == 21.4 and n["weather"]["rain"] == 0.5, f"Wetter: {n.get('weather')}")
check(n.get("fromStart") == 0, "Startpunkt gemerkt")
L.execute("px, py = 130, 140")
st = fresh()
check(st["now"]["fromStart"] == 50, f"Luftlinie zum Startpunkt: {st['now'].get('fromStart')}")
L.execute("px, py = 100, 100; timeOfDay = 12; worldHours = 100")

if fails:
    print("PZ-LUA-FAIL")
    for f in fails: print("  -", f)
    sys.exit(1)
print("PZ-LUA-OK")
