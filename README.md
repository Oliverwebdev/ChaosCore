<p align="center">
  <img src="docs/images/banner.png" alt="ChaosCore – Your Twitch chat plays your game" width="100%">
</p>

<!-- download:start (updated automatically by the release workflow) -->
<p align="center">
  <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.7.0-beta.1/ChaosCore-2.7.0-beta.1-Setup.exe"><img src="docs/images/download-windows.png" alt="Download ChaosCore for Windows" width="440"></a>
  <br>
  <sub><b>v2.7.0-beta.1</b> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.7.0-beta.1/ChaosCore-2.7.0-beta.1-Setup.exe">Setup.exe</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.7.0-beta.1/ChaosCore-2.7.0-beta.1-portable.zip">portable ZIP (no install)</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases">all versions</a></sub>
</p>
<!-- download:end -->

<p align="center">
  <a href="https://github.com/Oliverwebdev/ChaosCore/releases"><img alt="Download" src="https://img.shields.io/github/v/release/Oliverwebdev/ChaosCore?include_prereleases&label=download&color=B026FF&style=for-the-badge"></a>
  <a href="https://github.com/Oliverwebdev/ChaosCore/actions/workflows/tests.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/Oliverwebdev/ChaosCore/tests.yml?branch=main&label=tests&style=for-the-badge"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-00f0ff?style=for-the-badge">
  <img alt="Games: CS2 and Project Zomboid" src="https://img.shields.io/badge/games-CS2%20%7C%20Project%20Zomboid-c9b26b?style=for-the-badge">
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-5cff9a?style=for-the-badge"></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.de.md">Deutsch</a>
  <br>
  <a href="docs/EFFECTS.md">All effects</a> · <a href="docs/FAQ.md">FAQ</a> · <a href="docs/README.md">Documentation</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="SUPPORT.md">Get help</a>
</p>

---

**ChaosCore turns your viewers into the most unpredictable teammate you've ever had.**
They spend Twitch **Channel Points** or **Bits**, and something happens in your game, *live*.

- In **Counter-Strike 2** your WASD flips, your crosshair grows to the size of a wall, your knife is the
  only thing you're allowed to hold. When you die because of it, ChaosCore remembers **who did it**.
- In **Project Zomboid** chat decides whether you survive: one viewer drops a bandage with their name on it,
  the next sends three zombies up behind you, fog rolls in, a helicopter circles overhead, and suddenly you're
  standing in a ring of fire you have to survive for 60 seconds.

And the world remembers: who saved you, which axe has killed 200 zombies, who keeps throwing you into chaos.

Runs entirely on your PC. No cloud, no account with us, no stream key, no memory hacking.

<p align="center">
  <img src="docs/images/demo.gif" alt="Animated demo: viewers trigger help and chaos in Project Zomboid, the overlay shows alerts, the player HUD with wounds, a Bits moment, a critical situation and the rescue" width="100%">
  <br><sub>What it looks like on stream: Lena sends a bandage, Tom three zombies from behind, Mia cheers 3,000 Bits for a helicopter, things turn critical, and Kai sends the field surgeon. Recorded with the built-in simulator and sample data; the background is a mock-up, not game footage.</sub>
</p>

## Contents

[At a glance](#at-a-glance) ·
[Download & setup](#download--setup) ·
[Test status](#test-status) ·
[Project Zomboid](#project-zomboid) ·
[Counter-Strike 2](#counter-strike-2) ·
[Overlay & OBS](#overlay--obs) ·
[Twitch, channel points & Bits](#twitch-channel-points--bits) ·
[Dashboard & stream routine](#dashboard--stream-routine) ·
[Community](#community) ·
[Safe on stream](#safe-on-stream) ·
[How it works](#how-it-works) ·
[Documentation](#documentation) ·
[Build it yourself](#build-it-yourself) ·
[Versions & roadmap](#versions--roadmap)

## At a glance

| | |
|---|---|
| **Two games** | Project Zomboid (Build 42, single player) through its own small mod, Counter-Strike 2 through simulated input and Valve's Game State Integration. |
| **Over 200 effects** | 184 channel point effects and 181 Bits tiers for Zomboid (plus 2 opt-in Hardcore tiers), 23 effects and 10 Bits moments for CS2. Every Zomboid effect either **♥ helps** or **☠ causes chaos**. All of them in the [effect catalog](docs/EFFECTS.md). |
| **Channel points *and* Bits** | For every channel, since Twitch opened [monetization for all](https://blog.twitch.tv/en/2026/05/13/monetization-for-all/) in May 2026. Bits always get exactly what the tier says, no randomness. |
| **Effects without code** | A builder with combos, conditions, "if … then … else" and random pools, optionally with AI help from vetted blocks. |
| **Overlay studio** | Arrange the effect banner, player HUD, situation view, chat, info banner, community goal and more on a 16:9 stage, with sample data and saved layouts. |
| **The world remembers** | Viewer legends, items with a story, a rescue call in critical moments, a survival chronicle, donor traces. |
| **Checked before you go live** | The stream check triggers every effect once in the game and restores everything afterwards; "simulate viewers" tests without Twitch. |
| **Safe by default** | A fixed effect list instead of chat commands, focus checks, mercy rule, zombie budget, emergency stop hotkey, everything local. |

## Download & setup

No Git, no commands: just click the big download button at the top.

1. Download the `Setup.exe` and double-click it. No admin rights, nothing else to install, Node.js and
   AutoHotkey are bundled.
2. The setup guides you through everything in about five minutes: which games you stream, Twitch login (the
   built-in Twitch app is enough; standard or extended permissions), game files or the Zomboid mod, rewards.
   Every step is checked and explained.
3. In OBS add a **Browser Source**: `http://127.0.0.1:7788/overlay`, 1920 × 1080. Or let the dashboard create
   the sources for you under OBS.

Prefer no installer? Grab the `portable.zip`, unzip it and start the `.exe`. Updates, and switching to any
other version, are one click in the dashboard later (ChaosCore & PC → Update).

<details>
<summary><b>Windows says "Windows protected your PC"?</b></summary>

That happens with programs that have no paid code-signing certificate and few downloads so far. It
doesn't mean anything is wrong with the file. Click **More info**, then **Run anyway**.

To be sure: every release contains `SHA256SUMS.txt` with the checksums of all files. In a command prompt,
`certutil -hashfile ChaosCore-…-Setup.exe SHA256` shows your file's checksum; it must match the line in
`SHA256SUMS.txt`. Once the developer has signed a release, it also carries `SHA256SUMS.txt.sig`. Updates from
the dashboard are checked by ChaosCore itself, checksum and signature. Details in [SECURITY.md](SECURITY.md).
</details>

## Test status

ChaosCore is in **early access**, currently **2.7 beta** (Zomboid mod 1.7.0; `main` already carries mod 1.7.1 with
fixes and the [reliability work for 3.0](#whats-already-in-main-for-30), which is not in the download yet). Every
release stays a pre-release until all conditions for 3.0 are met. Honestly broken down:

| Area | How it is tested | In the real game |
|---|---|---|
| CS2: all effects and chat commands | Automated tests and live in CS2 and OBS on Windows | ✅ passed (2.7) |
| Project Zomboid: all effects, stream check and test tools | The real Lua mod in automated tests against stand-ins for the game's functions, plus the real game (Build 42) | ✅ working (2.7); open: teleport shows a Lua message, the ring-of-fire fix in mod 1.7.1 still needs confirming |
| Overlay studio, player HUD, post-stream review, situation view, legends, rescue call | Against a simulated game and a mocked Twitch | ⏳ not yet accepted point by point along the test plan |
| Reliability work for 3.0 (on `main`, not released) | Over 200 automated tests including browser and Lua, plus a randomized queue test, all against stand-ins | ⏳ in-game test plan, section 13 |
| Installer, update, uninstall | Build automated, handling by hand | ⏳ a real run on Windows is pending |
| Real services (YouTube, TikTok, AI providers) | Against mocks | ⏳ open |

Status per version, known bugs and the way to 3.0 are in [TEST_STATUS](docs/dev/TEST_STATUS.md) (German), the test
steps in the [in-game test plan](docs/dev/INGAME-TESTPLAN.md). Found a bug?
[Bug reports](https://github.com/Oliverwebdev/ChaosCore/issues/new/choose) are very welcome.

## Project Zomboid

<p align="center">
  <img src="docs/images/zomboid.png" alt="ChaosCore dashboard in the Zomboid design: effects shown like character traits, help in green, chaos in red" width="100%">
  <br><sub>The dashboard in the Zomboid design: effects look like traits from character creation (example data).</sub>
</p>

For **Build 42, single player**. ChaosCore presses no keys here: a small local mod (no Workshop) runs only vetted
building blocks and exchanges files with ChaosCore in the game's Lua folder. No network port, every command runs
at most once, and effects wait while the game is paused.

### Effects: help or chaos

- **Help:** gifts with the viewer's name (*"Lena's Axe"*), water, coffee, first aid, a field surgeon, a supply
  drop, an escape car, a key ring, a campfire, *Freeze!*, *Second Wind*.
- **Chaos:** hunger, sneezing fits, noise, zombies from behind, fog, a thunderstorm, a helicopter, fire, a fake
  bite, sprinters, *Zombie Hydra*, *Hivemind*, *Move or Bleed* and the **Last Chance** waves.
- **The crazy library (mod 1.7.0):** *Ring of Fire* (survive the circle of fire, optionally shrinking or with
  zombies coming through the flames), **dares** (kill X zombies in time, no hits, no running, with a reward or a
  penalty), warp, emergency exit and rewind, item rain, invisibility cloak, invincible, borrowed weapon (frying pan,
  spoon, plunger), slow-motion and turbo zombies, fireworks, sea of glass and gambles such as *Deal with the devil*
  or *Chaos roulette*.
- **Effect kinds** (heal, gifts, zombies, body, world, show, dares) as filters in the library. Many ideas are
  inspired by the MIT-licensed Chaos Mod.
- **One choice decides** who may do what: *both for everyone* by default, or channel points help and Bits hurt,
  or the other way round. Cheerers pick an exact effect by adding its short code or name (*Cheer3000 #helicopter*).
- **Built for Twitch's limits:** Twitch allows 50 rewards per channel. By default 20 **core** effects are on for
  channel points, and the **slot plan** shows what's used and free. Bits have no such limit.

### The world remembers

- **Situation view:** calm, tense or critical, computed from fixed rules. In a critical moment the effect banner
  only shows help; optionally as an overlay window and a chat line.
- **Rescue call** (off by default): when things turn critical, a countdown gives chat the chance to save you.
- **Viewer legends:** lifesaver, nemesis, regular, guardian, troublemaker, patron, shown with `!legend`.
- **Items with a story:** gifted weapons count their kills; milestones and breaking show in the overlay and chat.
- **Survival chronicle** after every in-game day or with `!chronicle`, **donor traces** on supply drops
  (*"Lena's supplies"*) and an **obituary** when your character dies.

### Build, test, play

- **Effect builder without code:** blocks, **combos** (noise, then zombies 10 s later), "if … then … else" from
  step 2, **random pools**, a **guardian angel** that deflects the next chaos effect, strength gentle/normal/hard
  and conditions (only at night, only outside, minimum health).
- **Scenes instead of single effects:** a warning in the overlay, a chat line, a message in the game, the effect
  and an aftermath, all with fixed time limits. Plus a sound per effect.
- **Stream check:** one button triggers every enabled effect in the game in turn and shows whether each one worked.
  Your character can't die during the check. On a real save it skips effects that can't be undone (every effect
  has a risk class) and afterwards restores weapon condition, batteries, items, weather and stats. Results per
  effect are kept; failed effects can be paused.
- **Player HUD:** shows what the game hides: exact values, the body part of every wound, infection, weapon
  condition. Calm or Zomboid look; viewers call up a character card (`!figure`) and a survival file (`!file`).
- **Simulator:** an invented, consistent game run with scenes (calm, fight, bitten, critical) to set up overlay,
  HUD and effects without starting the game.
- **Hardcore, opt-in only:** a real infected bite or a death sentence, Bits only, with a minimum price
  (5,000 Bits by default), a countdown in the overlay and a cancel button. Off by default.
- **Statistics:** distance walked and driven, shots, hit rate, scratches, bites, fractures, XP, sleep, help vs.
  chaos, per character, stream and season. Honestly counted ("death after a chaos effect" with the gap in
  seconds), each one resettable.

Full guide (German): [`docs/ZOMBOID.md`](docs/ZOMBOID.md).

## Counter-Strike 2

<p align="center">
  <img src="docs/images/overlay.png" alt="ChaosCore OBS overlay in CS2: effect banner, queue, recent effects, chaos meter, season ranking, Bits moment and session stats" width="100%">
  <br><sub>The OBS overlay in CS2: effect banner with what viewers can redeem right now, queue, recent effects, chaos meter, season ranking, Bits moment and live session stats (example data).</sub>
</p>

- **23 effects:** inverted WASD, inverted mouse, *Knife Time*, pistols only, huge or hidden crosshair, buy lock,
  movement lock, a flash on yourself, crouch and jump spam, *ChaosCore's Curse* and more, plus "Clip that!" as a reward.
- **Bits moments without randomness:** *Golden Kill*, *Round Naming*, *Golden Frame*, *Boss Round*,
  *Chaos Parliament* and more; optionally the Bits menu (`Cheer300 wasd` = 3 minutes).
- **Reading the game** through Valve's official Game State Integration: deaths *by chaos*, a torture leaderboard,
  session stats. No memory access.
- **Input only goes into the game:** focus is checked before every input; on Alt-Tab the effect stops at once.
  Game modes can be locked, with a note on Valve's automation rule.
- **First-test checklist** to see every effect once before your first stream.

You pick your games once; each has its own rewards and Bits tiers. Switching is one click: ChaosCore refunds
what's waiting, removes the old game's rewards on Twitch and creates the new ones.

## Overlay & OBS

- **Overlay studio:** blocks on the left, the real overlay with sample data on a 16:9 stage that marks the game's
  HUD in the middle, settings on the right. Windows never overlap. Templates, **my layouts** (up to 12 saved
  looks) and two styles: calm or Zomboid.
- **Effect banner:** shows what viewers can redeem right now, with price, cooldown and the same description as on
  Twitch, as a card or a strip. "Fits right now" highlights effects that would help at this moment.
- **More windows:** alerts, queue, history, chaos meter or *help vs. chaos*, community goal, a statistic of your
  choice, Bits moments, Hardcore countdown, player HUD, situation view, Twitch chat and an info banner
  *"Who's playing here?"*. Viewers may restyle the overlay within limits you set.
- **Light on resources:** every overlay measures itself (frames per second, load); a heavy overlay gets a hint and
  a low-power button.
- **OBS area:** WebSocket connection, overlay sources in one click, clips & recording and system actions (switch
  scene, toggle a source, end the stream after a countdown), only when unlocked and optionally with your OK. The
  dashboard also runs as an OBS dock.
- **Highlights & clips:** big moments become stream markers, Twitch clips and local OBS clips, also vertical with
  your logo. Optional upload to YouTube Shorts and TikTok and AI for titles and hashtags.
- A helper (e.g. an AI assistant on your PC) can build the layout through a local interface:
  [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md).

## Twitch, channel points & Bits

- **Built-in Twitch app:** no developer app of your own needed. Choose standard or extended permissions (e.g. for
  the viewer list) when you log in.
- **Prices for your channel:** a price level for channel points and Bits separately, from *growing channel* (a
  5,000-Bits effect becomes 500) to *large channel*. Move any effect between channel points and Bits in one click.
- **Clean Twitch sync:** one button removes all ChaosCore rewards (open redemptions are refunded) and creates
  exactly the chosen ones. Rewards you created by hand can be taken over.
- **Library, line-ups and rules:** all effects on one map (impact × price), saved line-ups with rotation (e.g.
  40 fixed + 10 rotating), cooldown and limit per group, bulk changes with preview and undo.
- **Every redemption's history:** received, queued, sent to the game, confirmed or failed, refunded. You see
  exactly why something didn't happen.
- **Auto-pause** pauses your rewards on Twitch while the game isn't ready.
- **Raid, follow, sub, hype train** can trigger an effect of their own.

## Dashboard & stream routine

<p align="center">
  <img src="docs/images/dashboard.png" alt="The ChaosCore dashboard: live area with the running effect, queue, session numbers and emergency stop" width="100%">
  <br><sub>The dashboard while Project Zomboid runs in the simulator: running effect with time left, queue, session numbers and the live panel with the emergency stop.</sub>
</p>

- **For every screen:** ten areas with sub-tabs, from a narrow OBS dock to ultrawide. The *simple* view shows only
  the everyday tabs, **Ctrl+K** searches all settings. Four designs (Dark, Unknown, Light, Zomboid), English or German.
- **Live cockpit:** ready check before the stream, "Needs you" with exactly the things that need an action now,
  a large view for a second monitor, a mini view and a slim status bar.
- **Stream recipes:** how should tonight feel? One click sets balance, helpers, goal kind, queue and auto-alive,
  with a preview and one step back. Prices and Hardcore are never touched.
- **Post-stream review:** which effects really moved chat (messages in the minute after against the usual chat,
  counts only, no texts), what was refunded, what never ran, with reasoned suggestions that only apply on a click.
- **Try before you stream:** "simulate viewers" triggers rewards and Bits like the real thing without touching
  Twitch or your statistics.
- **Updates, backups, diagnostics:** signed updates in one click (also to any other version), automatic backups,
  a system check with a traffic light per service and a "Fix" button, hotkeys.

## Community

- **Community goal** in four kinds (chaos, together, sprint, tug of war) with a salvo or an honour, **seasons**
  with a leaderboard, daily contract, auto-alive.
- **Helpers vs. chaos** (off by default): viewers who help collect points; with enough points the next chaos
  effect hits one level softer.
- **Viewer page:** all active effects with price and description as one file to upload, plus a ready Twitch panel
  text. `!effects` links to it.
- **Who's in chat right now:** role, sub, follow and what the person triggered in ChaosCore, in the dashboard
  only, never in the overlay.
- **Chat commands:** `!how`, `!effects`, `!effect <name>`, `!legend`, `!figure`, `!file`, `!chronicle` (German
  names work too). Moderators get `!cc` commands in two levels (pause, resume, status …); the emergency stop is
  never available through chat.
- **Shareable presets** with a preview before import.

## Safe on stream

- **Fixed effect list.** Viewers choose from what *you* set up, never console commands or code from chat.
- **CS2: input only goes into the game.** Focus check before every input; on Alt-Tab the effect stops and
  releases every key.
- **Zomboid: only vetted blocks.** Every value is limited in ChaosCore and again in the mod. Mercy rule at low
  health (also applies when values can't be read), zombie budget; outside Hardcore nothing kills and nothing truly
  infects. Nothing replays after loading a save, and after a crash nothing is refunded that the game already
  confirmed.
- **Version guard:** the mod reports the game build; if it's newer than the last tested one, the dashboard warns.
  Installing the mod keeps the old folder aside and rolls back if Windows locks files.
- **Emergency stop** in the dashboard and as the hotkey `Ctrl+Alt+End`; in Zomboid it also stops waves, rings of
  fire and the weather.
- **Queue, cooldowns and per-viewer limits.** Anything that can't run is refunded automatically, with a reason.
- **Safe preset import.** Foreign presets can't use dangerous keys or touch the focus check or the emergency stop;
  a broken file is rejected as a whole.
- **Local only.** The server listens on `127.0.0.1`, secrets are kept protected with Windows DPAPI in your data
  folder, and the error report is never sent automatically.

> **Your responsibility:** In CS2, ChaosCore simulates keyboard and mouse input like a macro. Whether an
> anti-cheat reacts to that can change at any time and is outside ChaosCore's control. Use at your own risk,
> only effects without in-game advantage, and check the current rules of the game and of Twitch. ChaosCore
> asks you to confirm this once on first start.

## How it works

```mermaid
flowchart LR
  V[Viewers] -- Channel Points / Bits --> T[Twitch EventSub]
  T --> E[ChaosCore<br/>queue · limits · refunds]
  E -- simulated input --> CS[CS2]
  CS -- Game State Integration --> E
  E -- command file --> M[Zomboid mod]
  M -- ack + heartbeat --> E
  E --> O[OBS overlay]
  E --> D[Dashboard]
```

ChaosCore is a small local Node.js server without npm dependencies. It listens to Twitch EventSub and serves
the dashboard and overlay to your browser and OBS. For **CS2** it sends effects into the game window through
AutoHotkey and reads the game state through Valve's Game State Integration. For **Project Zomboid** it talks to
its mod through files in the game's Lua folder: every command is acknowledged, runs at most once and waits while
the game is paused. The mod's heartbeat delivers health, wounds, nearby zombies and more for the HUD, situation
view and statistics. More in [`docs/dev/ARCHITECTURE.md`](docs/dev/ARCHITECTURE.md).

## Documentation

The FAQ and the effect catalog are in English; the detailed guides are in German.

| Document | Content |
|---|---|
| [`docs/FAQ.md`](docs/FAQ.md) | Costs, requirements, Twitch limits, safety, privacy |
| [`docs/EFFECTS.md`](docs/EFFECTS.md) | Every built-in effect with price, type and default |
| [`docs/ANLEITUNG.md`](docs/ANLEITUNG.md) | Quick start (German) |
| [`docs/HANDBUCH.md`](docs/HANDBUCH.md) | All features and settings |
| [`docs/ZOMBOID.md`](docs/ZOMBOID.md) | Project Zomboid: mod, effects, stream check, Hardcore |
| [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md) | Overlay layout through the local interface |
| [`docs/UPLOADS-EINRICHTEN.md`](docs/UPLOADS-EINRICHTEN.md) | Uploads to YouTube Shorts and TikTok |
| [`CHANGELOG.md`](CHANGELOG.md) | All changes per version (English) |
| [`docs/README.md`](docs/README.md) | Index of all documents, also for contributors |
| [`SUPPORT.md`](SUPPORT.md) · [`SECURITY.md`](SECURITY.md) | Getting help, reporting vulnerabilities |

## Build it yourself

Needs Node.js ≥ 22.13 (uses the built-in `node:sqlite`; no npm dependencies).

```bash
git clone https://github.com/Oliverwebdev/ChaosCore.git
cd ChaosCore
npm run setup     # guided setup in the terminal
npm start         # start the server
pip install lupa  # once, for the Lua test of the mod
npm test          # self-test against simulated Twitch, OBS and the Zomboid mod (~5 min)
UCC_TEST_GREP="Stream-Check" npm test   # only matching tests
python3 test/pz-mod-lua.py               # only the real Zomboid mod (Lua 5.1) against stand-in game functions
npm i --no-save eslint@9 @eslint/js@9 globals@17 && npm run lint   # lint (ESLint is fetched just for this)
```

The Windows installer is built on Linux/WSL with `npm run build:win`
(needs `gcc-mingw-w64-x86-64-win32`, `nsis`, `zip`, `unzip`, `python3-pil`).

## Versions & roadmap

| Version | Focus |
|---|---|
| 1.x | CS2 effects, Bits tiers, overlay, dashboard, presets, seasons, effect editor, highlights, signed updates |
| 2.0 – 2.2 | Dashboard for every screen size, Bits without randomness, uploads and AI assistant, multiple games and **Project Zomboid** |
| 2.3 beta | Reliability (refunds, Twitch outages, mod restarts), every redemption's history, scenes, helpers vs. chaos, chronicle |
| 2.4 beta | Player HUD, simulator, effect tests, library with rotation, live cockpit, chat in the overlay, moderator commands |
| 2.5 beta | Overlay studio, banner with description, built-in Twitch app, simple view, post-stream review, stream recipes, viewer page |
| 2.6 beta | Save-game safety, situation view, legends, rescue call, items with a story, builder 2.0, my layouts, 40 new effects |
| **2.7 beta** | Crazy effect library: ring of fire, dares, warp, item rain, 49 new effects |

### What's already in `main` for 3.0

Not in the 2.7 download yet, and not yet confirmed in the real game:

- **Bits hit exactly what is shown.** Tiers that share a price carry a short code (`Cheer100 #code`). An unknown or
  blocked code never triggers something else; the Bits stay visible as an open case.
- **Every redemption has a traceable outcome.** The result in the game and the confirmation on Twitch are tracked
  separately. After a restart no game command runs twice, and unclear cases show up under "Needs you".
- **Rescues work with free help.** One free help is enough by default, and a due rescue runs before Bits.
- **Trying things out is harmless.** "Simulate viewers" only shows a preview by default. Overlay, simulated world and
  real game are explicit choices.
- **Auto-alive and the review understand Zomboid.** No CS2 signal needed, the reason for waiting is shown, and missing
  chat data no longer leads to price suggestions.

**Next: 3.0, the first version without the beta label.** Until then there is a feature freeze: no new effects, no
new game. 3.0 is done when the known bugs are fixed and confirmed in the game, a randomized queue test shows that
every paid redemption ends exactly once (done, refunded or credit), and install, update and uninstall have been
checked for real on Windows. 3.0 also brings moderator controls within limits and English as a fully checked second language.
Later: more games. All changes in [`CHANGELOG.md`](CHANGELOG.md), downloads under
[Releases](https://github.com/Oliverwebdev/ChaosCore/releases).

## Why I built this

I stream as [Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger). Channel points usually end up as a sound or a line
in chat, fun for a second, then forgotten. I wanted my viewers to actually *reach into the game*: flip my
controls, take my rifle away, save my character with a first aid kit or bury it under a horde. And I wanted it to
matter afterwards. That's ChaosCore: built for my own stream first, made so any streamer can set it up in a few
minutes.

## Contributing

Ideas, bug reports and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
Found a security issue? Please read [SECURITY.md](SECURITY.md) first.

## License

ChaosCore is free software under the [GNU General Public License v3.0](LICENSE) or later.
Bundled software (Node.js, AutoHotkey) keeps its own licenses, see
[THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

Made by [WebDevOli](https://github.com/Oliverwebdev) · live on Twitch as
[Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger).

<sub>ChaosCore is not affiliated with Twitch, Valve or The Indie Stone. Twitch is a trademark of Twitch
Interactive, Inc. Counter-Strike and CS2 are trademarks of Valve Corporation. Project Zomboid is a trademark
of The Indie Stone.</sub>
