# Changelog

All notable changes to ChaosCore. Versions follow [semantic versioning](https://semver.org);
beta builds carry a suffix such as `-beta.1`. German guides: [`docs/HANDBUCH.md`](docs/HANDBUCH.md).

## Unreleased

Zomboid mod 1.7.1 (reinstall the mod from the app after updating).

### Fixed
- Pause now also holds an effect that is already waiting for its game moment (for example the next live round);
  it starts only after resuming, and the pause does not count against its waiting time.
- "Clear queue" refunds every waiting effect, including the first one when nothing is running. Before, that effect
  stayed in the queue and could even run after a game switch.
- Ring of fire: burnt-out tiles are relit every 0.2 s instead of once per second, so the circle no longer
  disappears briefly.
- Test run: tests that could not run because a tool is missing (Playwright, ffmpeg, Python with lupa) are shown as
  skipped (↷) or partly checked (◐) instead of passed (✔).
- German scene warning text says "Sek." instead of the English "s".
- **Bits:** every published input (viewer page, overlay, chat, simulator) hits exactly the promised effect. Tiers with a
  shared price show a short code (`Cheer100 #code`). An unknown or blocked code never triggers something else; the Bits
  stay visible as an open case. Bits above the per-stream cap no longer lapse when the pot is off.
- **Redemptions:** the outcome in the game and the confirmation on Twitch are tracked separately. A missing Twitch
  answer only repeats the status message, never the game action. Late receipts are matched to their redemption, unclear
  outcomes ask the streamer ("Needs you"), partial success is explained in one sentence.
- **Rescue:** one free help is enough by default, a call only starts when help can really be redeemed, and a due rescue
  runs before Bits. It ends with the character. A crisis counts once per person, and only when survived.
- **Simulator:** the default is a preview without any consequence. "Overlay only", "simulated world" and "real game" are
  explicit choices; accepted, sent and confirmed are shown per test.
- **Auto-alive** works in Project Zomboid without a CS2 signal, says why it waits, and gives way to viewers.
- **Review:** uses play time, never suggests a price because of missing chat data, separates a full queue and shared
  cooldowns from real demand, and rates overlapping effects as one scene.
- Release workflow stops before building while README.md or README.de.md still describe an older version.

### Upgrade notes
- The database moves to schema 5. A copy of the old one stays as `ucc.db.schema4.bak`; version 2.7.0 refuses the new
  database, so rename the copy back if you return to it. Prices, layouts, credits and the chronicle are kept.
- API: `POST /api/simulate` without `target` is now a preview. Use `target: "game"` to run in the game.

## 2.7.0 (beta)

Published as a test release with Zomboid mod 1.7.0. Tested against the Lua stand-in and mocked Twitch only; in-game acceptance:
`docs/dev/INGAME-TESTPLAN.md`, section 12. The new effects are off for channel points (50 Twitch slots) and on for
Bits (random effects are channel points only).

### The crazy effect library (49 new effects)
- New mod blocks: **ring of fire** (survive a circle of fire for 30 s to 10 min, optionally shrinking or with zombies
  coming through the flames; outdoors only, never next to buildings, the inside is kept safe, everything goes out
  at the end and on emergency stop), **dare** (kill X zombies in time / no hits / no running, with a reward or a
  penalty), **warp** (jump to a free spot, emergency exit to a spot without zombies, rewind after X seconds) and
  **item rain**.
- New kinds: invisibility cloak, invincible, borrowed weapon (frying pan, spoon, plunger; your own weapon comes
  back), butterfingers, elephant steps, piñata zombies, slow-motion and turbo zombies (speed restored from the
  sandbox setting), strike (knock all down), fireworks (draws zombies away), sea of glass, car alarm, pit stop.
- Crazy combos and gambles: Doomsday, Deal with the devil, Chaos roulette, Lucky bag, Trial by fate, Fake exit,
  Zombie disco, Fire and ice, Phoenix and more.
- Library: new kind "Dares" for ring-of-fire and dare effects.
- Stream check ends every timed effect it started and puts the character back after a jump.

## 2.6.0 (beta)

Published as a test release with Zomboid mod 1.6.0: everything here is tested against the Lua stand-in, the
simulator and mocked Twitch only, not yet in the real game. Existing installs keep their settings; the new effects
are off for channel points (50 Twitch slots) and on for Bits. In-game acceptance: `docs/dev/INGAME-TESTPLAN.md`,
sections 10 and 11.

### Safety of the real save
- Stream check on an existing save skips effects it cannot undo (environment, vehicle damage, dropped clothes,
  haircut, XP, zombie outfits); each effect carries a risk class shown in the library and editor.
- Fake bite never cures a real infection; the mercy rule fails closed when health or nearby zombies cannot be read.
- Heat and cold share one timer; recovery after a crash never refunds an effect the game already confirmed;
  mod install moves the old folder aside and rolls back if Windows locks files.
- Honest death stat ("death after a chaos effect", gap in seconds); the heartbeat reports game events that could
  not be registered.

### Technology
- Version guard (game build reported by the mod), event layer (`world_events`), game contract for mod games,
  CSP without inline scripts, load test with a mod restart, `UCC_TEST_GREP` for single tests.

### Overview and builder
- Effect kinds (heal, gifts, zombies, body, world, show) as filter chips; a kind can be set per effect.
- Slot plan for the 50 Twitch slots: which effect, which game, what is free.
- Rotation mixes the kinds.
- Builder 2.0: from step 2 a combo step can have "if … then … else …" (fail-closed), shown as a timeline.

### The world remembers
- Situation view: calm, tense or critical from fixed rules, 15 s hysteresis, never "calm" with missing values;
  in a critical moment the effect banner shows help only; optional overlay window and chat line.
- Viewer legends (lifesaver, nemesis, regular, guardian, troublemaker, patron) with `!legend`.
- Rescue call (off by default): when it turns critical, viewers have a countdown to redeem help; success queues a
  rescue effect.
- Items with a story: dedicated items count the zombies they kill; milestones and breaking show in the overlay
  and chat and are kept in the event layer.
- Sound per effect (built-in tones) and an overlay volume slider.
- Experimental, off by default: AI phrases the situation line from facts only, with validation and a 3 s
  fallback to the template.

### More effects and adjustable thresholds
- 17 new effects, ideas from the public effect list of the Chaos Mod (MIT): batteries, crisps, dog food,
  sledgehammer, barricade kit, fill her up, rescue pack, good morning; wobbly legs, insanity, no gloves, no
  watch, engine trouble, drunk, car trouble, night blackout, they are all coming. Channel points: off by default
  (50 Twitch slots); Bits: on. New mod kinds: refuel, engine damage, drop gloves, drop watch.
- 23 more effects after going through the full Chaos Mod effect list (454 effects, MIT): screwdriver, saw,
  box of nails, hot dogs, six-pack, two bottles of water, painkillers, fishing kit, stone age kit, katana, the
  spoon, military backpack, Molotov cocktails, ammo, medical supply drop, military supply drop, morning
  workout, full and happy; gloom, dry mouth, no hat, long day, night hunt. Same defaults (points off, Bits on).
  New mod kind: drop hat. Taking off worn items now also tries the ItemBodyLocation constants of newer builds.
- Thresholds you can set: legend titles (0 = title off), item story milestones (sent to the mod), situation
  levels (tense/critical points); rescue call settings as before.

### Studio and tooling
- My layouts: save the current overlay look under a name, switch, rename, delete (up to 12).
- `scripts/Release-signieren.bat`: one click finds the newest unsigned release, checks, signs, uploads and
  verifies the signature; after the first correct passphrase it offers to remember it with Windows DPAPI
  (`Release-signieren.bat vergessen` deletes it; also `remember` / `forget`).

## 2.5.0 (beta)

Published as a test release: everything below is tested against a simulated game and mocked Twitch, not yet in
the real game. The Zomboid mod stays at 1.5.0; existing installs keep their settings.

Overlay rework, part 2 (after feedback on 2.4.0). Tested against the simulator and mocked Twitch only.

### Changed
- **Overlay tab is now a studio:** blocks on the left, the real overlay with sample data on a 16:9 stage, all
  settings of the selected block next to it. OBS setup, low-power mode and custom CSS moved to "OBS & technical".
  Duplicate controls (visibility, look, phone preview) exist only once now.
- **Effect banner shows what an effect does:** the description comes from the reward's Twitch description
  (the same text viewers see on Twitch), with an automatic description as fallback. Price, Cheer amount and
  running cooldowns are shown. Two designs remain (card, strip); neon, arcade, glitch and typewriter are gone,
  old settings are converted. Optional "moment" card: when an effect would help right now, the banner says so
  for a few seconds (help effects only by default).
- **Player HUD: X-ray instead of copy.** It shows what the game hides: exact values, the body part of every
  wound, infection and weapon condition. At most four situation chips, the most dangerous first. New wounds get
  a large figure with the body part; the survival file shows a health curve.
- **Simulator** tells a consistent story (wounds cost health, open wounds bleed, bandages stop bleeding) and can
  jump to scenes (calm, fight, bitten, critical, bandaged) from the dashboard.
- Project Zomboid default layout no longer covers the game's own interface; "daily goal" wording in Zomboid.
- The library warns about effects without a description or with a very long one.

### Added
- **Community → Viewers → In chat right now** (dashboard only, never in the overlay): who is connected to chat,
  with role, subscription, chat colour, account age, follow date on click and what the person triggered in
  ChaosCore. Needs the new Twitch permission `moderator:read:chatters`: log in again once.

Further work after the review from all perspectives. Tested against mocked Twitch and the simulator only;
the acceptance checklist is section 8 of `docs/dev/INGAME-TESTPLAN.md`.

### Added
- **Built-in Twitch app:** ChaosCore ships its own public client ID, so setup no longer needs a Twitch developer
  app. Switching from an own app asks first and removes only the rewards the old app created.
- **Simple and full view** in the dashboard: "Simple" shows the everyday tabs of each area, "+N more" the rest.
  **Search** across all settings (Ctrl+K) jumps to the right tab.
- **Post-stream review** (Stats → Review): duration, effects, viewers, refunds, the strongest moments and
  suggestions for prices and selection, each with its reason and a button. Nothing changes on its own.
- **Moment rating:** the chat messages in the minute after an effect, compared with the usual chat before it.
  Only counts are stored, no texts; bots and `!commands` don't count; no chat data means no rating.
- **Stream recipes** (Live): set balance, mercy rule, helpers, goal kind, queue length and auto-alive for an
  evening in one click, with a preview, own recipes and one step back. Prices, effect selection and hardcore are
  never changed. A backup is made first (at most every 6 hours).
- **Viewer page** (Community → Viewer page): all active effects with price and description as one HTML file to
  put online (ChaosCore itself is not reachable from outside), a Twitch panel text, and `!effekte` appends the
  public link. Viewer names only when turned on.
- **Performance** (ChaosCore & PC): ChaosCore's own CPU and memory, and every OBS overlay measures itself (frames
  per second, time blocking the browser). A heavy overlay gets a status dot and a "low-power mode" button.
- CS2: note on Valve's automation rule (since August 2024) next to the game mode lock.

### Changed
- Installer warning (unsigned) explained in the README, including how to check the checksum with `certutil`.

### Fixed
- Flaky test "game switch … real redemption in the simulator is refunded": the Twitch mock now sends keepalives.

Fixes and defaults after the review from ten user perspectives. Tested against mocked Twitch and the simulator
only; the acceptance checklist is section 9 of `docs/dev/INGAME-TESTPLAN.md`.

### Fixed
- **Setup with the built-in Twitch app skipped step 1:** a new user landed directly at the login, without game
  choice and consent, got CS2 rewards and could not start at the end. Step 1 can no longer be skipped. A browser
  test walks through the setup of a new user.
- Chat commands (`!wie`, `!effekte`, `!effekt`) and moderator confirmations (`!cc …`) stayed silent while chat
  announcements were off. They now always answer; the switch only controls announcements.
- The permission text in setup listed the wrong permissions. Setup now offers **standard** (rewards, Bits, chat)
  or **extended** permissions (also clips, follows, moderation) and says which one is active.
- The player HUD no longer appears in the CS2 overlay (it only has data in Project Zomboid).
- The CPU warning fired on every start: the first minute no longer counts, and the status dot needs 30 seconds of
  load in a row.

### Changed
- **New installs start with sensible defaults:** effect banner and player HUD are on; Project Zomboid starts with
  "both for everyone" (20 core effects for channel points, help and chaos; all Bits tiers). Existing installs keep
  their settings.
- **Bits in Project Zomboid:** naming an effect in the cheer message picks exactly that effect if the amount
  covers it (`Cheer500 Helicopter`); "help"/"chaos" picks the direction; otherwise the highest tier as before.
  `!effekt <name>` explains how to cheer for it.
- CS2: the Valve note and the first-test checklist no longer recommend official Casual servers. ChaosCore cannot
  tell official and community servers apart (CS2 only reports the mode); the safe path is offline, own or
  community servers.
- Effect texts use readable item names ("tin of beans" instead of `TinnedBeans`) and "scale 0–100" instead of
  "% of the range".
- Effect pickers (raid, follow, automation) are grouped by channel points/Bits and help/chaos.
- With two games the game picker sits in the top bar instead of taking two extra rows.
- Search also finds overlay studio windows and their settings (player HUD, banner, chat), language and chat replies.
- Overlay sample data shows help vs. chaos, survival and helpers instead of zeros.
- Outdated texts: game switch (rewards are deleted, not turned off), setup step 5, Settings → Look, the
  `start.bat` window title, the dashboard handbook section.

### Added
- **Language switch** (Settings → Look): German or English for dashboard, overlay and chat replies.
- **Access for other programs** (ChaosCore & PC): show and copy the dashboard address for an OBS dock or the
  admin key for Stream Deck plugins and scripts, and create a new key if it was ever visible.
- **Own texts for chat announcements** (effect triggered, death by an effect, season ending, season winner) with
  placeholders.
- `!cc status` for moderators: paused or not, what is running, queue length.
- Hint in the app that ChaosCore works in Project Zomboid single player only.


Overlay and usability rework, Zomboid mod 1.5.0. Published as a test release: everything below is tested against a simulated game and mocked Twitch, not yet in the real game. Every new
area can be turned off on its own under Settings → Areas. The first start creates a backup "before the settings
rework" that is never pruned.

### Added
- **Live game values (Project Zomboid, mod 1.5.0):** the mod reports health, moodles, wounds per body part,
  infection, hands, load, weather and time in staggered intervals, only while the player HUD is on.
- **Simulator:** an invented game run (zombies, wounds, panic, storm, infection) to set up overlay, HUD and
  effects without the game. Real redemptions are refunded while it runs.
- **Player HUD in the overlay** (calm and Zomboid look): little permanent, more on demand; moments on new
  wounds or infection; character card (`!figur`) and survival file (`!akte`).
- **Effect showcase:** the effect banner marks effects that fit right now ("Fits now: low health").
- **Info banner** "Who is playing here?", **chat in the overlay** (deleted messages vanish too), viewers can
  restyle the overlay within prepared options (`!look`, `!farbe`).
- **Built-in chat commands** `!wie`, `!effekte`, `!effekt <name>` and **moderator commands** `!cc` in two levels;
  the emergency stop is never available via chat.
- **Auto-pause:** channel point rewards are paused on Twitch while the game is not ready and released again.
- **Effect tests:** the stream check remembers a result per effect (also across restarts, "changed" after an
  edit), effects can be marked by hand, failed ones paused (Twitch reward paused, ChaosCore refuses them).
  The check runs in a remembered test world or in an existing save; the existing save now also gets weapon
  condition, batteries, dropped items, sleep and weather back, and noise/helicopter no longer attract real
  zombies during the check.
- **Library:** all effects on a map (kind × price), saved line-ups with rotation (fixed + rotating pool) and a
  swap suggestion for rarely used effects.
- **Rules:** group values (cooldown, per viewer limit) for all effects of a group, bulk changes of price or
  cooldown with preview and undo; values go to the Twitch reward fields.
- **Adopt foreign rewards:** a reward created by hand becomes a ChaosCore effect (created turned off).
- **Live cockpit:** ready-for-stream check, who is active in chat (dashboard only), a large cockpit view for a
  second monitor, stream info moved here. The top bar shows only Twitch, live and game; everything else as a
  red dot when there is a problem. ChaosCore measures its own CPU and memory use.
- **Community goal kinds:** together (different viewers), sprint (effects within a time window), tug of war
  (help vs. chaos); rewards effect, salvo (3 effects) or shout-out.
- **OBS tab** explains what the connection is for.

### Changed
- Design buttons moved from the top bar to Settings → Look.

## 2.3.0 (beta)

Reliability groundwork and moments instead of single effects. First published release since 2.0.0, so it
also brings everything from 2.1.0 and 2.2.0 below. The new Zomboid features (scenes, helpers vs. chaos,
chronicle, donor traces) are tested against a simulated game, not yet in the real game.

### Added
- **Donor traces (Project Zomboid):** the supply drop now carries the viewer's name like gifts already did
  ("Anna's supplies"), via the block's `name` field (mod 1.4.1).
- **Survival chronicle (Project Zomboid):** ChaosCore remembers per character who helped and who caused chaos.
  One line ("Day 2 survived · ♥ Anna 3, Ben 2 · ☠ Kai 2") appears above the character inside the game after
  every full in-game day, on a dashboard button, or when a viewer types `!chronik` (once per minute). A new
  character starts a new chronicle.
- **Helpers vs. chaos** (off by default, Community → goal): two community accounts per stream. Every help
  effect that ran counts one point for the helpers, every chaos effect one for chaos; channel points and Bits
  count the same. Once the helpers have saved enough points, they soften the next chaos effect by one level
  (games with a mod such as Project Zomboid; never Hardcore), shown in overlay, chat and inside the game.
- **Scenes:** any effect can become a moment with a sequence: a warning with countdown (overlay, chat and,
  in Project Zomboid, a message inside the game), the effect, an optional aftermath after a pause, and a
  cleanup that always runs (also after a skip, a death or an error, but not after the panic button).
  Skipping during the warning refunds the viewer. Aftermath and cleanup are other effects from the same
  list, picked in the effect editor, which shows the sequence as a timeline. Scenes cannot be nested and
  special effects with their own logic (curse wheel, vote, clip, golden moments) cannot be parts.
- **Timeline per redemption:** in "History & log", click a redemption to see every step with its time:
  received (channel points, Bits, community pot or Bits credit), queued, running, what the game mod
  confirmed or rejected, done or refunded with the reason, and whether Twitch accepted the status change.
  Kept for 30 days; deleting a viewer's data removes it too.

### Fixed
- **Settings survive a crash while saving:** config, effect and Bits files are written to a temporary file
  and swapped in, so a crash, power cut or killed process can no longer leave a half-written file behind.
- **ChaosCore starts even if a settings file is broken:** the last good copy (`<file>.bak`) is restored
  automatically, the broken file is kept as `<file>.broken-<time>` and the diagnosis shows a warning.
- **No silent plain-text credentials:** OBS password, AI key and upload accounts share one storage path.
  If Windows encryption fails, the error is logged and the diagnosis lists every unencrypted credential.
- **Database updates are versioned:** schema changes run once, in order, inside a transaction
  (`PRAGMA user_version`); a database from a newer ChaosCore is refused with a clear message.
  Deleting a viewer's data and ending a season are now all-or-nothing.

- **Zomboid mod 1.4.1:** "Sneezing fit" no longer makes the character sneeze forever (without a cold the game
  never ends the sneeze; it now stops after a few seconds, and a sneeze stuck in an old save is ended
  automatically). "Doors open" only counts doors and windows that really opened: the game silently refused
  doors with a key lock, so the effect reported success while nothing happened.

### Development
- The Lua test of the Zomboid mod is mandatory in CI (a missing `lupa` fails the run instead of skipping).
- `npm run lint`: ESLint for real error sources only, as a separate CI job; four unused imports removed.
- Test duration documented consistently (about 5 minutes).
- `server.js`, `config.js` and `engine.js` are split into topic modules (`src/routes/`, `src/config-*.js`,
  `src/engine-*.js`); behaviour is unchanged and every existing import keeps working.

## 2.2.0 (not released separately, included in 2.3.0)

ChaosCore becomes multi-game: Project Zomboid joins CS2, switching is one click.

### New
- **Your games:** setup asks which games you stream (one or several); the dashboard only shows those.
  Each game has its own channel point rewards and Bits tiers.
- **One-click game switch:** backs up, refunds the queue, removes the old game's ChaosCore rewards on Twitch
  and creates the new game's. Never touches rewards of other tools. Warns near Twitch's 50-reward limit.
- **Project Zomboid (Build 42, single player):** a small local mod installed by ChaosCore (no Workshop),
  talking through files in the game's Lua folder with acknowledgements; no replay after reloading a save,
  effects wait while the game is paused. Vetted building blocks only: items with the donor's name, stats
  (hunger, fatigue, panic …), first aid, a scratch without infection, noise, zombies behind the player,
  and **Last Chance** waves instead of instant death. Zombie budget and mercy rule; balance gentle /
  balanced / hard. Channel point catalog and a fixed Bits ladder. Guide: [`docs/ZOMBOID.md`](docs/ZOMBOID.md).
- **AI effect builder:** describe an idea, the AI builds a Zomboid effect from the vetted blocks
  (no code), you see it before saving.
- **Zomboid overlay look** while Zomboid is active.
- **Effect clips:** a local clip from just before an effect until its end; for big effects also a Twitch
  clip of matching length. Default: Bits and rewards from 1000 points.
- **Backups:** daily and before update, import, preset and game switch; last 10 kept; restore from the
  dashboard. Logins are never included.
- **Hotkeys** for pause/resume and ending the current effect, set by pressing the keys.
- **Diagnostics center:** one status light per service with a button to the place to fix it.
- **Zomboid: help and chaos.** Every Zomboid effect helps or harms and exists for channel points and Bits.
  Presets: points help / Bits harm (default), the reverse, or both everywhere; then switch single effects.
  Same Bits amount for two effects: the cheer message decides ("help"/"chaos").
- **Zomboid stats:** help vs chaos, gifts, zombies sent and taken down, kills, Last Chance survived, deaths
  by chaos, longest survival; helpers, troublemakers and more, per stream and season (mod 1.1.0).
- **Zomboid dashboard and overlay:** live tiles (health, zombies near, survival), Zomboid wording,
  "help vs chaos" bar, helper/troublemaker rankings, Zomboid HUD areas on the overlay stage, highlights
  "Last Chance survived" and "death by chaos".
- **Zomboid effect editor:** edit or create effects as one vetted building block with checked values.
- **Zomboid catalog 3 and mod 1.2:** 25 help and 35 chaos effects for channel points and Bits, no duplicates.
  New blocks: time of day, weather (storm, blizzard, fog, heat, cold, lightning, clear), sickness (cold, sneeze,
  fake bite without infection, cure), helicopter, mishaps, field surgeon, skill lesson, fire at a safe distance,
  getaway car, supply drop, zombies from two sides / in a building / crawling / sitting, noise with real sound.
- **Builder:** combos (blocks in a row), random pools (channel points only), guardian angel, strength slider,
  conditions (night, outdoors, minimum health). Presets enable core effects only (Twitch's 50-reward limit).
- **Stream check:** triggers every enabled effect in the game in turn and lists what worked.
- **Twitch slots:** used / free / this game / other games out of 50.
- **Hardcore (opt-in):** real bite and death sentence, Bits only, minimum price, countdown, streamer can cancel.
- **Zomboid statistics, more detail (mod 1.3.0):** distance on foot and by car, shots, swings, hits and hit
  rate, scratches, lacerations, bites, gunshot wounds, fractures, burns, damage taken, XP, level-ups and sleep,
  per character, stream and season; an obituary for the last character. Wounds sent by chat don't count.
- **Stream check protects the character (mod 1.3.1):** invulnerable during the check, zombies of each step
  disappear after 2.5 s, and at the end everything the check sent is removed and stats, time of day and health
  are restored. Ends by itself if ChaosCore crashes.
- **Fixed (mod 1.3.1):** fog, heat wave and cold snap had no visible effect – the game only applies such a
  weather value with full blend weight, which is now set (fallback: admin value).
- **Dashboard sub-tabs:** every area is split into tabs instead of one long list (e.g. Settings: Games ·
  Automation · Safety). New areas **OBS** (connection, overlay source, clips & recording, scenes & programs)
  and **ChaosCore & PC** (updates, program & PC, backups & presets, advanced). "Fix" buttons and links jump
  straight to the right tab.
- **Tidier effect list:** only switched-on effects show as cards; switched-off ones sit in a collapsed drawer
  per direction (compact rows, search and filters open it). Same for the Bits ladder.
- **Reliability:** waits for the mod's acknowledgement while the game is alive (up to 60 s), late acks are logged,
  open commands are resolved after a ChaosCore crash, effects the installed mod cannot run are refused clearly.
- **Zomboid look** for the dashboard, effects grouped like character traits; overlay lite mode for weaker PCs.
- **Versions:** Settings → Versions lists all releases and installs any of them, also an older one
  (with confirmation and a backup first).

- **Zomboid: 35 new effects (mod 1.4.0)** in four new blocks – zombies (freeze, flee, one-hit, snack zombies,
  hivemind, "they smell you", zombie hydra, zombie rain, skeleton/police party, sprinters), the character
  (second wind, brute force, repair, bandage all, chat tips, mirror damage, move or bleed, shouting, coughing,
  no sprint, forced sneak, shoes/pants off, haircut), surroundings (unlock doors, campfire, TVs on, windows
  break, doors open, lights out, house alarm) and vehicles (keys, flat tire, empty tank). Game texts in
  German and English. Some ideas come from the MIT-licensed Chaos Mod for Project Zomboid by clixff.
- **Overlay for OBS:** windows no longer overlap (a growing history pushes the next window down – before,
  only about three history entries were visible), new **effect banner** with every redeemable effect and its
  price, stats as a row or a column, ready-made templates, **sample data** so every window can be arranged,
  single windows as their own source (`/overlay?only=history`), and one click to create the browser sources in
  OBS. Also available as a local API for helpers and scripts: [`docs/OBS-LAYOUT.md`](docs/OBS-LAYOUT.md).
- **Overlay → Windows tab:** set up each window on its own with a live preview. Effect banner with six designs
  (pages, ticker, spotlight, neon signs, arcade, subtle), six transitions (fade, slide, flip, pop, typewriter,
  glitch), six one-click templates, order, price limit, help/chaos filter, own headline, "tip" for the cheapest
  effect and a schedule ("slide in every 4 minutes for 40 seconds"). History up to 30 entries with compact,
  fading and time options. Zomboid stats window: pick up to 8 values from this stream, the season or the current
  character (km, kills, bites …). Also via the local API (`/api/overlay/window`).
- **Zomboid stats can be reset at will:** the character view (distance, wounds, kills, obituary), this stream,
  the season, or everything at once – each only resets itself.
- **Prices for your channel:** a price level for built-in effects, separately for channel points and Bits –
  growing channel (points × 0.2, Bits × 0.1), small, normal, big. A 5000-Bits effect becomes 500 Bits for a
  channel that is just starting. Own effects stay; Twitch is synced afterwards.
- **Zomboid: mercy rule can be turned off** for a harder run (the zombie cap stays). During the stream check it
  is always off – the character is protected there – so every effect gets tested instead of being skipped.
- **Move effects between Bits and channel points** with one click ("→ Bits" / "→ Channel points"),
  with a suggested price.
- **Twitch sync rebuilds from scratch:** removes every ChaosCore reward on Twitch (open redemptions are
  refunded), then creates the selected ones and checks the result. Rewards of other tools are left alone and
  counted against the 50-reward limit. All reward changes run one after another; if Twitch is offline the
  sync is done as soon as it reconnects. Progress and a short report in the dashboard.

### Changed
- The product name is ChaosCore everywhere. The CS2 binds file is now `chaoscore.cfg`; the old file is
  removed and ChaosCore's own `autoexec.cfg` line is switched over (other lines untouched).
- YouTube/TikTok uploads are an optional add-on module, off by default. Clips are always saved locally.
- Twitch clips get the highlight title and a 30 s length.
- Routes for AI, uploads, backups, hotkeys, health and games moved out of `server.js` into `src/routes/`.

### Known limits
- Project Zomboid has not been tested in the real game yet (tested against a stubbed game API, Build 42.21).
- Multiplayer servers are not supported for Project Zomboid.

## 2.1.0 (not released separately, included in 2.3.0)

Clips that actually happen, and a way to get them onto YouTube and TikTok.

### New
- **Uploads to YouTube Shorts and TikTok:** connect each account once from the dashboard
  (Highlights → Uploads). The sign-in runs in your browser and returns to a short-lived address on
  your PC (OAuth loopback with PKCE); tokens are stored encrypted (Windows: DPAPI). Only the vertical
  version is uploaded. Default: **only on click** (↑ YouTube / ↑ TikTok in the highlight list);
  optionally automatic **after the stream** or **right away**, with a minimum score and a limit per
  stream. YouTube uploads default to **private** with `#Shorts #CS2` in the title and a link to your
  Twitch channel; TikTok uploads arrive as a **draft** in the TikTok app (max. 5 per 24 h, shown in
  the dashboard). Upload list with status, cancel and retry; network errors retry twice. Users only
  click *Connect YouTube* / *Connect TikTok*; app credentials ship with the build (developers can
  enter their own under Settings → System). Setup guide for the apps:
  [`docs/UPLOADS-EINRICHTEN.md`](docs/UPLOADS-EINRICHTEN.md) (German).
- **AI assistant (optional, any provider with a key):** Google Gemini (free tier, watches the clip
  video), OpenAI, Anthropic Claude (see stills) or any OpenAI-compatible service (OpenRouter, Groq,
  Mistral, LM Studio, Ollama; ChaosCore checks itself whether it can see images). Three clicks:
  choose AI, paste key, done; models are fetched from the provider. The AI analyzes new clips
  (automatically with a limit per stream, or per button) and writes title, hashtags, description and
  a short summary — shown as a suggestion (*Use it* / *Discard*, old title can be restored) or filled
  in directly. Uploads use the result; TikTok drafts get a caption to copy. *✨ AI suggestion* for the
  stream title and tags. Falls back from video to stills to game data, and to the built-in templates
  if the AI is unavailable. Key stored encrypted, plain http only for local AIs, viewer names are
  passed as data, answers are cleaned and shortened.
- **"Clip that!" channel point reward:** viewers trigger a clip for 2000 points (2 min cooldown,
  counts toward the clip limit per stream). Twitch clip, marker, highlight and local video; points
  are refunded when no clip is possible.
- **Clip readiness checklist** in the live cockpit (*Needs you*): Twitch permissions, OBS
  connection, replay buffer, ffmpeg, connected upload accounts — each with its button. Going live
  with a missing link highlights it and writes one warning to the log; losing OBS during a stream
  shows up there too.

### Changed
- **Highlight points:** 3 kills in a round = 3, 4 kills = 4, ace = 6, quick kills (last three within
  5 s) +1. Deaths from the auto curse no longer count unless switched on. The dashboard says in one
  sentence which moments create a marker, a Twitch clip or a video with your thresholds.
- **Vertical version:** at most 59 seconds (Shorts limit), ffmpeg runs at low priority, optionally
  rendered after the stream; waits up to 10 s for OBS to release the file.
- **Restore safety net:** the shared restore key now runs the complete `ucc_restore` alias (mouse
  buttons, crosshair, style, length, color, mouse direction); a restore that was cut off by a crash is
  sent again in the next freeze time; no second restore while another effect is running
  (binds version 11).
- Highlight titles never repeat the round or map.

### Fixed
- OBS and Twitch reconnect by themselves after a refused connection (Node fires only `error`, no
  `close`) and after a connection that never says hello. While OBS stays away the log notes it at
  most every 5 minutes.

## 2.0.0 (beta)

ChaosCore 2 focuses entirely on CS2 and gets a new look from the dashboard to the overlay.

### New
- **Dashboard rebuilt for every screen size:** eight areas (Live, Effects, Highlights, Stats,
  Community, Overlay, Bits, Settings), a live panel with queue, chaos level and emergency stop that
  stays visible everywhere, and layouts from a 420 px OBS dock up to 3440 px ultrawide. Designs:
  Dark (default), Unknown (neon) and Light. Local fonts only, still fully offline.
- **Live cockpit:** ring with the time left of the running effect, a *Needs you* inbox (expired
  login, CS2 not reporting, open Bits credit, …) with the matching button, session tiles and the
  latest highlights.
- **Effects gallery:** search and filters; every effect says in one sentence what it does; price
  and access on the card; the editor opens as a side panel with a *Trigger* section.
- **Overlay stage:** the overlay over a CS2 view with the HUD marked (radar, money, round timer,
  kill feed, health, ammo), overlap warnings, a profile card per window (visibility, size,
  position, style), drag or arrow keys. New default positions keep the CS2 HUD free.
- **Highlights:** timeline of the last stream, rules as sentences, clip limit per stream, replay
  buffer length set in OBS from ChaosCore, crop (center/left/right/full) and logo for the vertical
  Shorts version.
- **One-click ffmpeg:** pinned ffmpeg 9.0.2 (gyan.dev build via GitHub), downloaded only on click,
  verified against a SHA-256 checksum; only `ffmpeg.exe` and its license are unpacked into
  `data/tools/ffmpeg`. Removable from the dashboard.
- **Bits ladder (optional, no randomness):** Golden Kill (100), Round Naming (150), Golden Frame
  (200), Round Curse: Pistol Only (300), Boss Round (500), Chaos Parliament (800, chat votes).
  Golden moments run next to the queue and survive a restart.
- **First test in CS2:** checklist from offline bots to official Casual with *works/problem* and a
  note per step; results can be copied for bug reports.
- **Your own OBS overlays:** `/events` allows the OBS local-file origin `http://absolute`; regular
  websites and the `null` origin stay blocked.
- **Settings asked as questions**, Bits tiers shown as a ladder, hype train levels for stream
  events.

### Changed
- **Huge Crosshair works with every crosshair style.** ChaosCore reads your crosshair (style,
  length, color, alpha) from CS2's user convars, read only, and restores exactly that. Circle, dot
  and square styles briefly switch to a cross. The binds no longer force `cl_crosshairstyle 4`.
  They are rewritten when your crosshair changes (binds version 10).
- Bits never pick at random anymore: the Bits menu without a keyword runs nothing or a fixed item;
  the old Bits curse picks deterministically without the wheel; *Challenge* became *Dare*
  (no bet).
- Bits are off by default on new installs. Older Bits tiers stay available as "old" and are
  switched off on upgrade because the new ladder uses the same prices.
- Localized tiers, access levels and times; dashboard paint errors are logged instead of being
  shown as a connection problem.

### Removed
- The Fortnite profile. Configurations that used it move to CS2 automatically.

## 1.2.0 (not released separately, included in 2.0.0)
- Effect editor with building blocks, copy, restore, export/import of single effects.
- Bits expansion: menu per minute or round, community pot, dares, Bits credit that never gets lost.
- Highlights: stream markers, Twitch clips, varied titles, local clips through the OBS replay buffer,
  vertical version for Shorts.
- Raid, follow, sub and Hype Train can trigger effects.
- OBS connection and optional system actions (scene, source, end stream with countdown, start a
  program), asking first by default.
- Signed updates.

## 1.1.0 (beta)
- One-click updates from GitHub releases, verified with SHA-256 checksums; later releases are also signed.
- Bits menu: a keyword in the cheer picks the effect, 100 Bits = 1 minute.
- Mini view in the same window, overlay windows can be switched on/off and styled individually.
- Twitch login stays alive; an expired login opens the dashboard with a re-login button.

## 1.0.0-beta.1
- First public release: CS2 profile with 23 effects, channel points and Bits tiers, OBS overlay,
  dashboard, presets, seasons, community goal and Session Stats.
