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
for _, n in ipairs({ "OnTick", "OnTickEvenPaused", "OnGameStart" }) do
  local h = {}
  Events[n] = { Add = function(f) h[#h + 1] = f end, Remove = function(f) end, fire = function() for _, f in ipairs(h) do f() end end }
end
-- Werte wie im Spiel: Bereich 0..1 (Panik 0..100), Ergebnis interessiert nur relativ
local function stat(lo, hi) return { getMinimumValue = function() return lo end, getMaximumValue = function() return hi end } end
CharacterStat = { HUNGER = stat(0, 1), THIRST = stat(0, 1), FATIGUE = stat(0, 1), PANIC = stat(0, 100), STRESS = stat(0, 1),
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
function addZombiesInOutfit(x, y, z, n, outfit, fem)
  local out = {}
  for i = 1, n do
    local zed = { dead = false, x = x, y = y }
    function zed:isDead() return self.dead end
    function zed:getX() return self.x end
    function zed:getY() return self.y end
    function zed:pathToCharacter() end
    out[#out + 1] = zed; zombies[#zombies + 1] = zed
  end
  log.spawns[#log.spawns + 1] = { n = n, x = x, y = y }
  return list(out)
end
local sq = { isSolidFloor = function() return true end, isFree = function() return true end }
function getCell() return { getGridSquare = function() return sq end, getZombieList = function() return list(zombies) end } end
local statsv = {}
local stats = { get = function(_, s) return statsv[s] or 0 end, set = function(_, s, v) statsv[s] = v end }
statsByName = function(n) return statsv[CharacterStat[n]] or 0 end
local parts = {}
for _, n in ipairs({ "Hand_L", "Hand_R", "ForeArm_L", "ForeArm_R", "LowerLeg_L", "LowerLeg_R" }) do
  local bp = { name = n, bleed = 0 }
  function bp:setScratched(a, noInf) log.scratched[#log.scratched + 1] = { self.name, noInf } end
  function bp:getBleedingTime() return self.bleed end
  function bp:setBleedingTime(v) self.bleed = v end
  parts[#parts + 1] = bp
end
health = 80
local bd = { getOverallBodyHealth = function() return health end, getBodyParts = function() return list(parts) end,
  getBodyPart = function(_, t) for _, p in ipairs(parts) do if p.name == t then return p end end end,
  AddGeneralHealth = function(_, v) health = math.min(100, health + v) end }
bdParts = parts
inv = { items = {} }
function inv:AddItem(full)
  local it = { full = full, name = nil, custom = false }
  function it:setName(n) self.name = n end
  function it:setCustomName(b) self.custom = b end
  self.items[#self.items + 1] = it
  return it
end
player = { dead = false }
function player:isDead() return self.dead end
function player:getX() return 100 end
function player:getY() return 100 end
function player:getZ() return 0 end
function player:getHoursSurvived() return 12.34 end
function player:getZombieKills() return 42 end
function player:getInventory() return inv end
function player:getStats() return stats end
function player:getBodyDamage() return bd end
function player:getForwardDirection() return { getX = function() return 1 end, getY = function() return 0 end } end
function getSpecificPlayer(i) return player end
package.path = MODDIR .. "/?.lua;" .. package.path
"""
g.MODDIR = MOD.replace("\\", "/")
L.execute("MODDIR = '" + g.MODDIR + "'")
L.execute(STUB)
L.execute('package.path = MODDIR .. "/shared/?.lua;" .. MODDIR .. "/server/?.lua;" .. package.path')
L.execute('require "ChaosCore/CCJson"; require "ChaosCore/CCBridge"; require "ChaosCore/CCEffects"')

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
check(st["mod"] == "1.1.0" and st["inGame"] and st["alive"] and st["hp"] == 80 and st["hours"] == 12.3 and st["kills"] == 42 and st["lcSurvived"] == 0, f"Herzschlag: {st}")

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

if fails:
    print("PZ-LUA-FAIL")
    for f in fails: print("  -", f)
    sys.exit(1)
print("PZ-LUA-OK")
