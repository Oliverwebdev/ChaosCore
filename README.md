<p align="center">
  <img src="docs/images/banner.png" alt="ChaosCore – Your Twitch chat plays your game" width="100%">
</p>

<!-- download:start (updated automatically by the release workflow) -->
<p align="center">
  <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.6.0-beta.1/ChaosCore-2.6.0-beta.1-Setup.exe"><img src="docs/images/download-windows.png" alt="Download ChaosCore for Windows" width="440"></a>
  <br>
  <sub><b>v2.6.0-beta.1</b> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.6.0-beta.1/ChaosCore-2.6.0-beta.1-Setup.exe">Setup.exe</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases/download/v2.6.0-beta.1/ChaosCore-2.6.0-beta.1-portable.zip">portable ZIP (no install)</a> · <a href="https://github.com/Oliverwebdev/ChaosCore/releases">all versions</a></sub>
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
</p>

---

**ChaosCore turns your viewers into the most unpredictable teammate you've ever had.**
They spend Twitch **Channel Points** or **Bits**, and something happens in your game — *live*.

- In **Counter-Strike 2** your WASD flips, your crosshair grows to the size of a wall, your knife is the
  only thing you're allowed to hold — and when you die because of it, ChaosCore remembers **who did it**.
- In **Project Zomboid** chat decides whether you survive: one viewer drops a bandage with their name
  on it, the next sends three zombies up behind you, fog rolls in, a helicopter circles overhead.

Runs entirely on your PC. No cloud, no account with us, no stream key, no memory hacking.

<p align="center">
  <img src="docs/images/overlay.png" alt="ChaosCore OBS overlay in CS2: effect banner, queue, recent effects, chaos meter, season ranking, Bits moment and session stats" width="100%">
  <br><sub>The OBS overlay in CS2: effect banner with what viewers can redeem right now, queue, recent effects, chaos meter, season ranking, Bits moment and live session stats (example data).</sub>
</p>

## Why I built this

I stream as [Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger). Channel points usually end up
as a sound or a line in chat — fun for a second, then forgotten. I wanted my viewers to actually
*reach into the game*: flip my controls, take my rifle away, save my character with a first aid kit
or bury it under a horde. And I wanted it to matter afterwards — the viewer who got me gets the credit
(and the bragging rights). That's ChaosCore: built for my own stream first, made so any streamer can
set it up in a few minutes.

## Download

No Git, no commands — just click the big download button at the top.

1. Download the `Setup.exe` and double-click it. No admin rights, nothing else to install —
   Node.js and AutoHotkey are bundled.
2. The setup window guides you through everything in about five minutes: which games you stream, Twitch login (no Twitch app of your own
   needed; standard or extended permissions), game files or the Zomboid mod, rewards. Every step is checked and explained.
3. In OBS add a **Browser Source**: `http://127.0.0.1:7788/overlay`, 1920 × 1080. Done.

Prefer no installer? Grab the `portable.zip`, unzip it and start the `.exe`.

> **Early access:** ChaosCore is in active development (current: **2.7 beta**). CS2 has been tested live in
> CS2 and OBS on Windows. For Project Zomboid the real mod code runs in automated tests against a simulated game;
> the in-game acceptance on Windows is tracked in [TEST_STATUS](docs/dev/TEST_STATUS.md). The newest features
> (situation view, viewer legends, rescue call, items with a story, overlay studio, player HUD, effect tests, post-stream review) are tested against a simulated game and a simulated Twitch so far.
> Expect rough edges — [bug reports](https://github.com/Oliverwebdev/ChaosCore/issues/new/choose) are very
> welcome. Windows SmartScreen may warn because the installer isn't code-signed yet (see below).

<details>
<summary><b>Windows says "Windows protected your PC"?</b></summary>

That happens with programs that have no paid code-signing certificate and few downloads so far. It
doesn't mean anything is wrong with the file. Click **More info**, then **Run anyway**.

To be sure: every release contains `SHA256SUMS.txt` with the checksums of all files, signed by the
developer (`SHA256SUMS.txt.sig`). In a command prompt, `certutil -hashfile ChaosCore-…-Setup.exe SHA256`
shows your file's checksum; it must match the line in `SHA256SUMS.txt`. Updates from the dashboard are
checked by ChaosCore itself, checksum and signature. Details in [SECURITY.md](SECURITY.md).
</details>

## Games

| | Counter-Strike 2 | Project Zomboid (Build 42, single player) |
|---|---|---|
| **How effects reach the game** | Simulated keyboard/mouse input via AutoHotkey, only into the focused game window | A small local mod installed by ChaosCore (no Workshop) that runs vetted building blocks |
| **Reading the game** | Valve's official Game State Integration | The mod's heartbeat: health, nearby zombies, time survived, kills … |
| **Effects** | 23 ready-made effects (WASD inverted, Knife Time, Huge Crosshair, Buy Lock …) | 184 channel point effects and 181 Bits tiers (plus 2 opt-in Hardcore) — every effect either **♥ helps** or **☠ causes chaos** |
| **Statistics** | Session stats with deaths *by chaos* and a torture leaderboard | Help vs. chaos, helpers and troublemakers, what your character went through, an obituary per character |

You pick your games once; each has its own channel point rewards and Bits tiers. Switching is one click —
ChaosCore removes the old game's rewards on Twitch and creates the new game's.

## Project Zomboid

<p align="center">
  <img src="docs/images/zomboid.png" alt="ChaosCore dashboard in the Zomboid design: effects shown like character traits, help in green, chaos in red" width="100%">
  <br><sub>The dashboard in the Zomboid design: effects look like traits from character creation (example data).</sub>
</p>

- **Help or chaos.** Gifts with the viewer's name (*"Lena's Axe"*), water, coffee, first aid, a field surgeon,
  a supply drop or an escape car — or hunger, sneezing fits, noise, zombies from behind, fog, a thunderstorm,
  a helicopter, fire, a fake bite and the **Last Chance** waves. One choice decides the default:
  *both for everyone* (or channel points help and Bits hurt, or the other way round). Cheerers pick an
  exact effect by naming it in their message (*Cheer500 Helicopter*).
- **Built for Twitch's limits.** Twitch allows 50 rewards per channel, so presets switch on 20 **core**
  effects for channel points; the **Twitch slots** card shows what's used and what's free.
- **Over 180 effects** (mod 1.7.0), including our own inventions such as *Ring of Fire* (survive the circle of fire) and *Dares*, many inspired by the MIT-licensed Chaos Mod: *Hivemind*, *Zombie Hydra*,
  *Zombie Rain*, sprinters, mirror damage, *Move or Bleed*, house alarm, flat tire — and on the helpful side
  *Freeze!*, *Second Wind*, a key ring or a campfire.
- **Effect builder without code.** Single blocks, **combos** (noise, then zombies 10 s later), **random pools**
  for channel points, a **guardian angel** that deflects the next chaos effect, strength gentle/normal/hard and
  conditions (only at night, only outside, minimum health).
- **Scenes instead of single effects.** Any effect can become a short scene: a warning in the overlay,
  a chat line, a message in the game, the effect itself and an aftermath, all with fixed time limits.
- **Helpers vs. chaos.** Optional: viewers who help collect points as a team, and with enough points the next
  chaos effect hits one level softer. Off by default.
- **Survival chronicle.** After every in-game day (or with `!chronik` in chat) your character sums up who
  helped and who caused trouble, right in the game.
- **Donor traces.** Supply drops can carry the viewer's name (*"Lena's supplies"*), so the gift stays in the world.
- **Stream check.** One button triggers every enabled effect in the game in turn and shows whether each one
  really worked — before you go live. Your character can't die during the check and is restored afterwards.
- **Effect tests that stick.** The stream check remembers a result per effect (also after a restart, and an
  edited effect counts as open again). Mark effects by hand, pause failed ones (still visible on Twitch, not
  redeemable), run the check in a remembered test world or in your real save — afterwards weapon condition,
  batteries, dropped items, weather and stats are back as before.
- **Player HUD (mod 1.5.0).** Live values of your character in the overlay — health, weapon, moodles, wounds per
  body part, infection — in a calm or a Zomboid look. Little permanent, more on demand; viewers call up a
  character card (`!figur`) and a survival file (`!akte`).
- **Simulator.** An invented game run (zombies, wounds, storm, infection) to set up overlay, HUD and effects
  without starting the game.
- **Hardcore — opt-in only.** A real infected bite or a death sentence, Bits only, with a minimum price (5,000 Bits by default),
  a countdown in the overlay and a cancel button for you. Off by default.
- **Safe by default.** Mercy rule at low health (can be switched off for a harder run), a zombie budget, nothing kills or truly infects outside
  Hardcore. Effects wait while the game is paused and never replay after reloading a save.
- **Statistics.** Distance walked and driven, shots, hits and hit rate, scratches, bites, fractures, XP,
  sleep — per character, stream and season, plus an obituary when your character dies. Reset any of them whenever you like.

Full guide (German): [`docs/ZOMBOID.md`](docs/ZOMBOID.md).

## What it does

| | |
|---|---|
| **Channel Points *and* Bits** | Usable on every channel since Twitch [opened monetization to everyone](https://blog.twitch.tv/en/2026/05/13/monetization-for-all/) in May 2026 — no Affiliate needed. |
| **Bits without randomness** | Viewers always get exactly what the tier says. CS2: *Golden Kill*, *Round Naming*, *Boss Round*, *Chaos Parliament*, optional Bits menu (`Cheer300 wasd` = 3 minutes). Zomboid: a ladder from 100 to 5,000 Bits, plus opt-in Hardcore. |
| **Prices for your channel** | A price level for channel points and Bits separately — from *growing channel* (a 5,000-Bits effect becomes 500) to *big channel*. Move any effect between channel points and Bits with one click. |
| **Clean Twitch sync** | One button removes every ChaosCore reward on Twitch (open redemptions refunded) and recreates exactly the ones you selected — no leftovers from another game, always room. |
| **No-code effect builder** | Edit, copy, test and share any effect, including the built-in ones; an optional AI turns an idea into an effect from vetted blocks. |
| **Redemption history** | Every redemption shows its full path: received, queued, sent to the game, confirmed or failed, refunded — so you can see exactly why something didn't happen. |
| **Try before you stream** | "Simulate a viewer" triggers rewards and Bits like the real thing without touching Twitch or your stats; CS2 has a first-test checklist, Zomboid a one-click stream check. |
| **Highlights & clips** | Strong moments become stream markers, Twitch clips and local OBS clips — including a vertical version with your logo (ffmpeg installs with one click). Optional uploads to YouTube Shorts and TikTok, optional AI for titles and hashtags. |
| **Raid, follow, sub, Hype Train** | Can trigger an effect on their own — as a welcome or a thank-you. |
| **OBS** | Its own area: connection, overlay source, clips and recording, and system actions (switch scenes, toggle sources, end the stream after a countdown, launch a game) — only once unlocked, optionally with your OK. The dashboard also runs as an OBS dock; the address and the key for Stream Deck plugins and scripts are under *ChaosCore & PC*. |
| **OBS overlay** | Alerts, queue, history (up to 30), chaos meter or *help vs. chaos*, community goal, stats of your choice, Bits moments, Hardcore countdown, and an **effect banner** (card or strip) that shows what each effect does, using the same text viewers see on Twitch. Arrange everything in the **overlay studio** on a stage that marks the game's HUD, with templates and sample data; windows never overlap; create the OBS sources with one click. A local API lets a helper (e.g. an AI assistant on your PC) build the layout — see [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md). |
| **A dashboard that fits any screen** | Ten areas with tabs, a *Simple* view with only the everyday tabs, search across all settings (Ctrl+K) and a live panel with the emergency stop — from a narrow OBS dock to an ultrawide monitor. Four designs: Dark, Unknown, Light and Zomboid. |
| **Updates, backups, diagnostics** | Signed one-click updates (switch to any version), automatic backups, a system check with one status light per service and a "fix" button that jumps to the right place. |
| **Library, line-ups and rules** | All effects on one map (kind × price), saved line-ups with rotation (e.g. 40 fixed + 10 rotating) and swap suggestions; cooldowns and limits per group, bulk changes with preview and undo — no setting 50 effects one by one. Rewards made by hand can be adopted. |
| **Live cockpit** | A ready-for-stream check, who is active in chat (dashboard only), a large cockpit view for a second monitor, stream info, and a slim top bar (Twitch, live, game — everything else only as a red dot when something is wrong). |
| **Overlay for newcomers** | Info banner *"Who is playing here?"*, chat in the overlay, effects that fit right now in the effect banner, and viewers may restyle the overlay within prepared options. |
| **Post-stream review** | Which effects really moved the chat (messages in the minute after, compared with the usual chat), what was wanted and refunded, what never ran — with reasoned suggestions for prices and selection that only a click applies. |
| **Stream recipes** | How should tonight feel? One click sets balance, helpers, goal kind, queue and auto-lively mode, with a preview, your own recipes and one step back. |
| **Viewer page** | All active effects with price and description as one file to upload, plus a ready Twitch panel text; `!effekte` mentions the link. |
| **Chat commands** | `!wie`, `!effekte`, `!effekt <name>` built in; moderators get `!cc` commands in two levels (pause, resume, status …) — the emergency stop never works from chat. Chat announcements can use your own texts. Auto-pause pauses your rewards on Twitch while the game isn't ready. |
| **Community features** | Community goal (chaos, together, sprint or tug of war, with salvo or shout-out rewards), seasons, daily contract, auto-lively mode, chat commands, shareable presets with a preview before import. |
| **German & English** | Setup, dashboard, overlay and chat messages, switchable in the dashboard. |

<p align="center">
  <img src="docs/images/dashboard.png" alt="The ChaosCore dashboard: live area with the running effect, queue, session numbers and the emergency stop" width="100%">
  <br><sub>The dashboard while Project Zomboid runs in the simulator: running effect with time left, queue, session numbers and the live panel with the emergency stop.</sub>
</p>

## Built to be safe on stream

- **Fixed effect list.** Viewers pick from what *you* configured — never console commands or code from chat.
- **CS2: input only goes to the game.** Focus is checked before every single input. Alt-tab mid-effect
  and it stops immediately and releases every key.
- **Zomboid: only vetted building blocks.** Every value is clamped in ChaosCore and again in the mod;
  mercy rule and zombie budget; Hardcore stays off until you enable it.
- **Panic button** in the dashboard and as hotkey `Ctrl+Alt+End` — also stops running waves and resets
  weather in Zomboid.
- **Queue, cooldowns and per-viewer limits.** Effects that can't run are refunded automatically, with a reason.
- **Hardened preset import.** Foreign presets can't use dangerous keys, can't touch focus checks or the
  panic hotkey, and a faulty file is rejected as a whole.
- **Local only.** The server listens on `127.0.0.1`, tokens stay in your data folder, and the
  diagnostic report is never sent anywhere automatically.

> **Your responsibility:** In CS2, ChaosCore simulates keyboard and mouse input like a macro. Whether a
> game's anti-cheat reacts to that can change at any time and is outside of ChaosCore's control.
> Use it at your own risk, only use effects that give no in-game advantage, and check the current
> rules of the game and of Twitch. ChaosCore asks you to confirm this once on first start.

## How it works

```mermaid
flowchart LR
  V[Viewer] -- Channel Points / Bits --> T[Twitch EventSub]
  T --> E[ChaosCore engine<br/>queue · limits · refunds]
  E -- simulated input --> CS[CS2]
  CS -- Game State Integration --> E
  E -- command file --> M[Zomboid mod]
  M -- acknowledgement + heartbeat --> E
  E --> O[OBS overlay]
  E --> D[Dashboard]
```

ChaosCore is a small local Node.js server. It listens to Twitch EventSub and serves the dashboard and
overlay to your browser and OBS. For **CS2** it sends effects through AutoHotkey into the game window and
reads the game state via Valve's official Game State Integration (no memory access). For **Project Zomboid**
it talks to its own mod through files in the game's Lua folder: every command is acknowledged, runs at most
once and waits while the game is paused.

## Building from source

Requires Node.js ≥ 22.13 (uses the built-in `node:sqlite`; no npm dependencies).

```bash
git clone https://github.com/Oliverwebdev/ChaosCore.git
cd ChaosCore
npm run setup     # guided setup in the terminal
npm start         # start the server
npm test          # full self-test against a simulated Twitch, OBS and Zomboid mod (~5 min; includes the Lua mod test if lupa is installed)
python3 test/pz-mod-lua.py   # only the real Zomboid mod (Lua 5.1) against stubbed game functions (needs pip install lupa)
npm i --no-save eslint@9 @eslint/js@9 globals@17 && npm run lint   # code check (ESLint is fetched only for this)
```

The Windows installer is built on Linux/WSL with `npm run build:win`
(needs `gcc-mingw-w64-x86-64-win32`, `nsis`, `zip`, `unzip`, `python3-pil`).

Guides (German): quick start in [`docs/ANLEITUNG.md`](docs/ANLEITUNG.md), every feature and setting in
[`docs/HANDBUCH.md`](docs/HANDBUCH.md), Project Zomboid in [`docs/ZOMBOID.md`](docs/ZOMBOID.md).

## Status & roadmap

- [x] 1.x: CS2 effects, Bits tiers, overlay, dashboard, presets, seasons, session stats, effect editor, highlights, OBS & system actions, signed updates
- [x] 2.0: new dashboard for every screen size, overlay stage with HUD zones, Bits ladder without randomness, first-test checklist
- [x] 2.1: uploads to YouTube Shorts & TikTok, "Clip that!" reward, AI assistant, clip readiness checklist
- [x] 2.2: several games, **Project Zomboid** (mod, 95 effects, help & chaos, effect builder, protected stream check, Hardcore, statistics), price levels for small channels, clean Twitch sync, effect banner and OBS layout API, effect clips, backups, diagnostics, dashboard tabs with OBS and *ChaosCore & PC* areas
- [x] 2.3 (beta, first release since 2.0, includes 2.1 and 2.2): reliability work (refunds, Twitch outages, mod restarts), redemption history, Zomboid scenes, helpers vs. chaos, survival chronicle, donor traces
- [x] 2.4 (beta, test release, mod 1.5.0): player HUD and simulator, effect tests per effect, library with line-ups and rotation, rules with undo, live cockpit, info banner and chat in the overlay, chat and moderator commands, auto-pause, new community goal kinds — tested against a simulated game, the in-game test is still open
- [x] 2.5 (beta, test release, mod 1.5.0): overlay studio, effect banner with descriptions, built-in Twitch app, simple view and search, post-stream review, stream recipes, viewer page, performance view, language switch, Bits effects picked by name, better defaults for new installs — tested against simulated Twitch and game, the in-game test is still open
- [x] 2.6 (beta, test release, mod 1.6.0): safer stream check on your real save (risk class per effect), situation view (calm, tense, critical), viewer legends, rescue call, items with a story, sound per effect, effect kinds and slot plan, builder with "if … then … else", my layouts, one-click signing, 40 new Zomboid effects — tested against the Lua stand-in, simulated game and mocked Twitch, the in-game test is still open
- [x] 2.7 (beta, test release, mod 1.7.0): crazy effect library with 49 new effects — ring of fire (survive the circle of fire), dares, teleport and rewind, invisibility, turbo zombies, item rain, a new "Dares" shelf — tested against the Lua stand-in and mocked Twitch, the in-game test is still open
- [ ] More games
- [ ] Code-signed installer

All changes: [`CHANGELOG.md`](CHANGELOG.md). Follow the progress in [Releases](https://github.com/Oliverwebdev/ChaosCore/releases).

## Contributing

Ideas, bug reports and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Found a security issue? Please read [SECURITY.md](SECURITY.md) first.

## License

ChaosCore is free software under the [GNU General Public License v3.0](LICENSE) or later.
Bundled third-party software (Node.js, AutoHotkey) keeps its own licenses — see
[THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md).

Made by [WebDevOli](https://github.com/Oliverwebdev) · live on Twitch as
[Mr.Unknown_GER](https://twitch.tv/mr_unknown_ger).

<sub>ChaosCore is not affiliated with Twitch, Valve or The Indie Stone. Twitch is a trademark of Twitch
Interactive, Inc. Counter-Strike and CS2 are trademarks of Valve Corporation. Project Zomboid is a trademark
of The Indie Stone.</sub>
