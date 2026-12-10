@echo off
rem ChaosCore-Release mit einem Doppelklick signieren (nur auf dem eigenen PC, nie bei GitHub).
rem Sucht das neueste unsignierte Release, prueft alle Dateien gegen die Pruefsummen, fragt nach,
rem signiert, laedt die Signatur mit der GitHub-CLI hoch und prueft sie danach im Release nach.
rem Beim ersten Mal wird angeboten, das Passwort fuer dieses Windows-Konto zu merken (DPAPI).
rem Gemerktes Passwort loeschen: Release-signieren.bat vergessen
chcp 65001 >nul
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte von https://nodejs.org installieren ^(Version 22 oder neuer^).
  pause
  exit /b 1
)
if /i "%~1"=="vergessen" (
  node scripts\release-sign.mjs forget
  echo.
  pause
  exit /b 0
)
where gh >nul 2>nul
if errorlevel 1 echo Hinweis: GitHub-CLI ^(gh^) nicht gefunden - die Signatur muss dann von Hand hochgeladen werden ^(https://cli.github.com^).
node scripts\release-sign.mjs auto --upload --offer-remember %*
echo.
pause
