-- ChaosCore: kleines JSON für den Datei-Austausch mit dem ChaosCore-Programm.
-- Bewusst einfach (Lua 5.1 / Kahlua): keine Byte-Operationen, Texte werden 1:1 übernommen
-- (ChaosCore schreibt UTF-8 ohne \u-Escapes, nur Steuerzeichen werden escaped).
CCJson = CCJson or {}
local J = CCJson

local escapes = { ['"'] = '\\"', ['\\'] = '\\\\', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }

local function encodeString(s)
    s = string.gsub(s, '[%c"\\]', function(c)
        return escapes[c] or ''
    end)
    return '"' .. s .. '"'
end

local function isArray(t)
    local n = 0
    for k, _ in pairs(t) do
        if type(k) ~= "number" then return false end
        n = n + 1
    end
    for i = 1, n do if t[i] == nil then return false end end
    return true, n
end

function J.encode(v)
    local tv = type(v)
    if v == nil then return "null" end
    if tv == "boolean" then return v and "true" or "false" end
    if tv == "number" then
        if v ~= v or v == math.huge or v == -math.huge then return "null" end
        if v == math.floor(v) and v > -1e15 and v < 1e15 then return string.format("%d", v) end
        return string.format("%.4f", v)
    end
    if tv == "string" then return encodeString(v) end
    if tv == "table" then
        local arr, n = isArray(v)
        local out = {}
        if arr and n > 0 then
            for i = 1, n do out[#out + 1] = J.encode(v[i]) end
            return "[" .. table.concat(out, ",") .. "]"
        end
        if arr then return "[]" end
        for k, x in pairs(v) do out[#out + 1] = encodeString(tostring(k)) .. ":" .. J.encode(x) end
        return "{" .. table.concat(out, ",") .. "}"
    end
    return "null"
end

-- Decoder (rekursiv absteigend). Liefert value oder nil, Fehlertext.
local decodeValue

local function skip(s, i)
    local _, e = string.find(s, "^[ \n\r\t]*", i)
    return e + 1
end

local function decodeString(s, i)
    -- i zeigt auf das öffnende "
    local out = {}
    local j = i + 1
    while true do
        local a, b = string.find(s, '["\\]', j)
        if not a then return nil, "Text ohne Ende" end
        out[#out + 1] = string.sub(s, j, a - 1)
        local c = string.sub(s, a, a)
        if c == '"' then return table.concat(out), b + 1 end
        local n = string.sub(s, a + 1, a + 1)
        if n == "n" then out[#out + 1] = "\n"
        elseif n == "r" then out[#out + 1] = "\r"
        elseif n == "t" then out[#out + 1] = "\t"
        elseif n == "b" or n == "f" then out[#out + 1] = " "
        elseif n == "u" then
            local hex = string.sub(s, a + 2, a + 5)
            local cp = tonumber(hex, 16)
            if cp and cp < 128 then out[#out + 1] = string.char(cp) else out[#out + 1] = "?" end
            a = a + 4
        else out[#out + 1] = n end -- \" \\ \/
        j = a + 2
    end
end

local function decodeNumber(s, i)
    local _, e = string.find(s, "^-?%d+%.?%d*[eE]?[-+]?%d*", i)
    if not e then return nil, "Zahl erwartet" end
    local n = tonumber(string.sub(s, i, e))
    if n == nil then return nil, "Zahl ungültig" end
    return n, e + 1
end

decodeValue = function(s, i, depth)
    if depth > 20 then return nil, "zu tief verschachtelt" end
    i = skip(s, i)
    local c = string.sub(s, i, i)
    if c == "{" then
        local t = {}
        i = skip(s, i + 1)
        if string.sub(s, i, i) == "}" then return t, i + 1 end
        while true do
            if string.sub(s, i, i) ~= '"' then return nil, "Schlüssel erwartet" end
            local k, ni = decodeString(s, i)
            if k == nil then return nil, ni end
            i = skip(s, ni)
            if string.sub(s, i, i) ~= ":" then return nil, ": erwartet" end
            local v, vi = decodeValue(s, i + 1, depth + 1)
            if vi == nil or type(vi) == "string" then return nil, vi end
            t[k] = v
            i = skip(s, vi)
            local d = string.sub(s, i, i)
            if d == "}" then return t, i + 1 end
            if d ~= "," then return nil, ", erwartet" end
            i = skip(s, i + 1)
        end
    elseif c == "[" then
        local t, n = {}, 0
        i = skip(s, i + 1)
        if string.sub(s, i, i) == "]" then return t, i + 1 end
        while true do
            local v, vi = decodeValue(s, i, depth + 1)
            if vi == nil or type(vi) == "string" then return nil, vi end
            n = n + 1
            t[n] = v -- Position bleibt auch bei null erhalten
            i = skip(s, vi)
            local d = string.sub(s, i, i)
            if d == "]" then return t, i + 1 end
            if d ~= "," then return nil, ", erwartet" end
            i = i + 1
        end
    elseif c == '"' then
        return decodeString(s, i)
    elseif c == "t" and string.sub(s, i, i + 3) == "true" then return true, i + 4
    elseif c == "f" and string.sub(s, i, i + 4) == "false" then return false, i + 5
    elseif c == "n" and string.sub(s, i, i + 3) == "null" then return nil, i + 4
    else
        return decodeNumber(s, i)
    end
end

function J.decode(s)
    if type(s) ~= "string" or s == "" then return nil, "leer" end
    local ok, v, i = pcall(decodeValue, s, 1, 0)
    if not ok then return nil, tostring(v) end
    if i == nil or type(i) == "string" then return nil, i end
    return v
end

return J
