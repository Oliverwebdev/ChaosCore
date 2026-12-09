@echo off
rem ChaosCore-Release mit einem Doppelklick signieren (nur auf dem eigenen PC, nie bei GitHub).
rem Sucht das neueste unsignierte Release, prueft alle Dateien gegen die Pruefsummen, fragt nach,
rem signiert, laedt die Signatur mit der GitHub-CLI hoch und prueft sie danach im Release nach.
rem Passwort fuer dieses Windows-Konto merken (freiwillig): node scripts\release-sign.mjs remember
chcp 65001 >nul
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte von https://nodejs.org installieren ^(Version 22 oder neuer^).
  pause
  exit /b 1
)
node scripts\release-sign.mjs auto --upload %*
echo.
pause
