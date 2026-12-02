-- ChaosCore: Zuschauernamen über Leibwächtern (und später über geschickten Zombies).
-- Liest nur die Markierung am Zombie (ModData ccName, gesetzt von CCGuard.lua) und zeichnet den Namen
-- über den Kopf. Nur sichtbare, nahe Zombies; jeder Fehler bleibt still - das Spiel läuft immer weiter.
local NAME_RANGE = 25
local list = {}
local nextScan = 0

local function scan(p)
    list = {}
    local zl = getCell():getZombieList()
    local px, py = p:getX(), p:getY()
    for i = 0, zl:size() - 1 do
        local z = zl:get(i)
        if z and not z:isDead() then
            local md = z:getModData()
            if md.ccName then
                local dx, dy = z:getX() - px, z:getY() - py
                if dx * dx + dy * dy <= NAME_RANGE * NAME_RANGE then list[#list + 1] = z end
            end
        end
    end
end

local function draw()
    local p = getSpecificPlayer(0)
    if not p then return end
    local now = getTimestampMs()
    if now >= nextScan then nextScan = now + 500; pcall(scan, p) end
    if #list == 0 then return end
    local zoom = 1
    pcall(function() zoom = getCore():getZoom(0) end)
    local tm = getTextManager()
    for _, z in ipairs(list) do
        pcall(function()
            if z:isDead() then return end
            local sx = isoToScreenX(0, z:getX(), z:getY(), z:getZ())
            local sy = isoToScreenY(0, z:getX(), z:getY(), z:getZ()) - 135 / zoom
            tm:DrawStringCentre(UIFont.Small, sx, sy, tostring(z:getModData().ccName), 0.62, 0.95, 0.62, 1)
        end)
    end
end

if Events.OnPreUIDraw then Events.OnPreUIDraw.Add(draw) end
