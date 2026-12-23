# ChaosCore FAQ

<sub>[Deutsch](FAQ.de.md) · back to the [README](../README.md)</sub>

- [General](#general)
- [Setup and requirements](#setup-and-requirements)
- [Twitch, channel points and Bits](#twitch-channel-points-and-bits)
- [Project Zomboid](#project-zomboid)
- [Counter-Strike 2](#counter-strike-2)
- [Privacy and safety](#privacy-and-safety)
- [Troubleshooting](#troubleshooting)
- [Development](#development)

## General

**What is ChaosCore?**
A free Windows app that lets your Twitch viewers trigger effects in the game you are streaming, with channel
points or Bits. It runs on your own PC, talks to Twitch directly and shows everything in an OBS overlay and a
dashboard. Today it supports Project Zomboid (Build 42, single player) and Counter-Strike 2.

**What does it cost?**
Nothing. ChaosCore is free software under the GPL-3.0. There is no subscription, no revenue share and no account
with us. Bits your viewers spend go to you through Twitch as usual.

**How is it different from other chat-interaction tools?**
ChaosCore is built around three ideas: every effect is its own Twitch reward (no voting, no random wheel unless you
want one), viewers leave a mark that lasts (legends, items with a story, the survival chronicle), and everything
runs locally with no service in between. It supports fewer games than large commercial tools and goes deeper in
each one instead.

**Is it finished?**
It is a beta. CS2 and the Zomboid effects have been tested in the real game, single features are still being
checked. The honest, per-version status is in [TEST_STATUS](dev/TEST_STATUS.md) (German); known bugs are listed
there too. The way to a stable 3.0 is described in the same file.

**Which languages?**
The app (setup, dashboard, overlay, chat messages) is available in German and English. The detailed guides in
`docs/` are in German; this FAQ, the README, the [effect catalog](EFFECTS.md) and the changelog are in English too.

## Setup and requirements

**What do I need?**
Windows 10 or 11, a Twitch account and OBS (or any streaming software with a browser source). Node.js and
AutoHotkey are bundled with the installer; you don't need admin rights.

**How long does setup take?**
About five minutes. The setup window asks which games you stream, logs you in to Twitch with a code, installs
the CS2 config files or the Zomboid mod and creates your rewards. Every step is checked.

**How do I add the overlay to OBS?**
Add a browser source with `http://127.0.0.1:7788/overlay` at 1920 × 1080, or let the dashboard create the sources
for you (OBS area, needs the OBS WebSocket connection).

**Can I run it on a second PC?**
ChaosCore is built for a single PC: it listens on `127.0.0.1` only, and for CS2 it has to send input to the game
window on the same machine. The dashboard can run as an OBS dock or in a separate window on a second monitor.

**Where are my settings stored? How do I uninstall?**
Settings, statistics and logs are in `%APPDATA%\ChaosCore`, the program in `%LOCALAPPDATA%\Programs\ChaosCore`.
Uninstall through Windows Settings → Apps; the uninstaller asks whether to delete your settings and Twitch login
too. ChaosCore's rewards on Twitch can be removed beforehand with one button in the dashboard.

**Why does Windows SmartScreen warn me?**
The installer has no paid code-signing certificate yet. Every release ships `SHA256SUMS.txt` so you can check the
file; see the README and [SECURITY.md](../SECURITY.md).

**How do updates work?**
The dashboard checks GitHub releases, downloads the update, verifies its checksum and the developer's signature
and installs it. You can also switch to any other version there.

## Twitch, channel points and Bits

**Do I need to be Affiliate or Partner?**
No. Since May 2026 Twitch allows channel points and Bits for every channel
([Twitch blog](https://blog.twitch.tv/en/2026/05/13/monetization-for-all/)).

**Do I need my own Twitch developer app?**
No. ChaosCore ships its own public Twitch app; you just confirm the login with a code. Advanced users can still use
their own app.

**Which Twitch permissions does it ask for?**
You choose at login. *Standard*: manage and read channel point redemptions, read Bits, read and write chat.
*Extended* adds stream markers and clips, stream title, sub/VIP/mod rules, follows and hype trains and the list of
viewers in chat. ChaosCore never needs your stream key.

**Twitch allows only 50 rewards. How do 184 effects fit?**
Only a selection is on at a time: by default 20 core effects for channel points. The slot plan shows which slots
are used, saved line-ups switch between selections, and rotation can change part of the line-up each stream. Bits
are not rewards, so the whole Bits ladder can be on; viewers pick an effect by naming it in their cheer
(`Cheer3000 #helicopter`).

**What happens if an effect cannot run?**
It is refunded automatically, with a reason in the redemption history. That covers a paused game, a full queue, a
cooldown, a game switch or a Twitch outage. Bits cannot be refunded by Twitch, so ChaosCore keeps them as credit for
the viewer.

**Can I change prices and texts?**
Yes, every price, text, cooldown and per-viewer limit. Price levels from *growing channel* to *large channel* adjust
all prices at once, separately for channel points and Bits.

## Project Zomboid

**Which version is supported?**
Build 42, single player. Multiplayer servers are not supported. The mod reports the game build; if it is newer than
the last tested build, the dashboard shows a warning, and everything keeps running.

**Do I need the Steam Workshop?**
No. ChaosCore installs its small mod into your `Zomboid\mods` folder; you enable it in the game's mod menu and in
your save. It is never uploaded anywhere.

**Can a viewer kill my character?**
Not unless you allow it. Outside Hardcore nothing kills and nothing truly infects. A mercy rule holds back chaos at
low health (and when health cannot be read), a zombie budget caps spawns. Hardcore (real infected bite, death
sentence) is off by default, Bits only, at a minimum price you set, with a countdown and a cancel button.

**Will it break my save?**
The stream check runs every enabled effect on a real save only if the effect can be undone, and restores weapon
condition, batteries, items, weather and stats afterwards. Effects with lasting traces run only in a separate test
world. Commands run at most once, never replay after loading a save and wait while the game is paused.

**Which effects are there?**
184 channel point effects, 181 Bits tiers and 2 Hardcore tiers, all listed in the [effect catalog](EFFECTS.md).
You can build your own in the builder without code.

## Counter-Strike 2

**How do effects reach CS2?**
As simulated keyboard and mouse input through AutoHotkey, only into the focused CS2 window. The game state comes
from Valve's official Game State Integration (read-only). There is no memory access and no file in the game is
patched apart from the GSI and bind config files ChaosCore installs.

**Is it safe regarding anti-cheat?**
ChaosCore behaves like a macro. Whether an anti-cheat reacts to that can change at any time and is outside
ChaosCore's control. Valve's rules on automation (since August 2024) are shown next to the game mode lock. Use only
effects without an in-game advantage, prefer casual modes and check the current rules yourself. ChaosCore asks you
to confirm this on first start.

**A key or my crosshair is stuck after an abort.**
Type `ucc_restore` in the CS2 console. If CS2 runs as administrator, ChaosCore has to run as administrator as well.

## Privacy and safety

**What leaves my PC?**
Only what a feature needs: Twitch (login, rewards, chat, EventSub), GitHub (update check) and, only if you set them
up, YouTube, TikTok or an AI provider. There is no telemetry, and the error report is never sent automatically.

**Can chat run commands on my PC?**
No. Viewers choose from the effects you set up. Chat text is never executed. Moderators get a fixed set of `!cc` commands (status, pause, resume …; refunds and
blocking viewers only at the extended level), and the emergency stop is never available through chat.

**How are my tokens stored?**
In your data folder, protected with Windows DPAPI so only your Windows account on this PC can read them.

**How do I stop everything immediately?**
The emergency stop in the dashboard or `Ctrl+Alt+End`. It pauses ChaosCore, stops the running effect, refunds
everything waiting and, in Zomboid, also ends waves, rings of fire and the weather.

## Troubleshooting

**Zomboid doesn't react.**
Is the mod installed and enabled in the save, and is the game running (not in the pause menu)? ChaosCore & PC →
Program & PC → System check shows the reason and a "Fix" button.

**Rewards don't show up on Twitch.**
Check the login in the system check, then sync the rewards with Twitch again from the dashboard. Twitch counts rewards created by other apps
towards the 50-slot limit too.

**How do I report a bug?**
Use the [bug report template](https://github.com/Oliverwebdev/ChaosCore/issues/new/choose) and attach the file from
the dashboard's "Create error report" button. It contains log and settings without secrets.

## Development

**How is it built?**
A small Node.js server (≥ 22.13) without npm dependencies, using the built-in `node:sqlite`. Dashboard and overlay
are plain HTML/JS. The Zomboid side is a Lua mod. See [ARCHITECTURE](dev/ARCHITECTURE.md) (German) and
[CONTRIBUTING](../CONTRIBUTING.md).

**How is it tested?**
`npm test` runs a full self-test against a simulated Twitch, OBS and Zomboid mod; the real Lua mod runs against
stand-ins for the game's functions. CI runs on Linux and Windows. In-game acceptance follows the
[in-game test plan](dev/INGAME-TESTPLAN.md).

**Can I add a game?**
The architecture document describes the contract a new game has to fulfil. Please open an issue first; until 3.0
the project is in a feature freeze and focuses on stability.
