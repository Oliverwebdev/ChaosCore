#Requires AutoHotkey v2.0
#SingleInstance Force
#NoTrayIcon
; Not-Aus: Hotkey beendet dieses Skript mit Code 42, der Server erkennt das.
Hotkey A_Args[1], (*) => ExitApp(42)
; Weitere optionale Hotkeys melden sich über die Standardausgabe, das Skript läuft dabei weiter:
;   2 = "fail"  (Session Stats: Fail zählen)
;   3 = "pause" (Pausieren / Weiter)
;   4 = "skip"  (aktuellen Effekt beenden)
Report(word) {
    FileAppend(word "`n", "*")
}
Names := ["", "fail", "pause", "skip"]
Loop 3 {
    i := A_Index + 1
    if (A_Args.Length >= i && A_Args[i] != "") {
        word := Names[i]
        Hotkey A_Args[i], ((w, *) => Report(w)).Bind(word)
    }
}
Persistent
