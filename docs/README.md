# ChaosCore documentation · Dokumentation

Start with the [README](../README.md) ([Deutsch](../README.de.md)) for what ChaosCore is and how to install it.

## For streamers · Für Streamer

| Document | Language | What's inside |
|---|---|---|
| [FAQ](FAQ.md) · [Häufige Fragen](FAQ.de.md) | EN · DE | Costs, requirements, Twitch limits, safety, privacy, troubleshooting |
| [Effect catalog](EFFECTS.md) · [Effektkatalog](EFFEKTE.md) | EN · DE | Every built-in effect with price, help or chaos, default and stream-check class |
| [ANLEITUNG](ANLEITUNG.md) | DE | Quick start: setup, OBS, first stream |
| [HANDBUCH](HANDBUCH.md) | DE | Every area, setting and feature of the dashboard |
| [ZOMBOID](ZOMBOID.md) | DE | Project Zomboid: mod, balance, effects, stream check, Hardcore, statistics |
| [OBS-LAYOUT](OBS-LAYOUT.md) | DE | Building the overlay layout through the local interface |
| [UPLOADS-EINRICHTEN](UPLOADS-EINRICHTEN.md) | DE | Uploading clips to YouTube Shorts and TikTok |
| [CHANGELOG](../CHANGELOG.md) | EN | Every change per version |

## For contributors · Für Mitwirkende

| Document | Language | What's inside |
|---|---|---|
| [CONTRIBUTING](../CONTRIBUTING.md) | EN · DE | How to build, test and send changes |
| [ARCHITECTURE](dev/ARCHITECTURE.md) | DE | Modules, the life of a redemption, the game contract, safety rules |
| [DECISIONS_AND_NOTES](dev/DECISIONS_AND_NOTES.md) | DE | Why things are the way they are |
| [TEST_STATUS](dev/TEST_STATUS.md) | DE | In-game acceptance per version, known bugs, the way to 3.0 |
| [INGAME-TESTPLAN](dev/INGAME-TESTPLAN.md) | DE | Checklist for testing in the real games |
| [SECURITY](../SECURITY.md) · [SUPPORT](../SUPPORT.md) · [CODE_OF_CONDUCT](../CODE_OF_CONDUCT.md) | EN | Reporting vulnerabilities, getting help, community rules |

The effect catalog is generated from `config/actions*.default.json` with `npm run docs:effects`; a unit test fails
when it is out of date.

The demo GIF at the top of the README (`docs/images/demo.gif`) is recorded with `node scripts/readme-demo.mjs` against the
Twitch mock and the Zomboid simulator (needs Playwright and ffmpeg).
