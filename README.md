# Hóquei Manager

An offline management game for Android about rink hockey (hóquei em patins, hockey patines, hockey su pista, rink hockey). Season 2026/27, with FC Porto as the suggested club.

[![Moments from the trailer: a goal in 2D, tactics, the live league table](docs/trailer.webp)](docs/trailer-en.mp4)

**Watch the trailer (49 seconds, with sound): [in English](docs/trailer-en.mp4) or [em português](docs/trailer-pt.mp4).** It shows the real game, but the club, player and competition names in it are invented.

- Five playable divisions: Portugal (Campeonato Placard and the two zones of the II Divisão), Spain (OK Liga), Italy (Serie A1) and France (N1 Élite), with 81 clubs and their squads.
- The real 2026/27 league fixtures and Champions League draw.
- Play-offs for the title in best-of-three and best-of-five series in Portugal, Spain and Italy, national cups, super cups, promotion and relegation.
- WSE Champions League, WSE Cup, WSE Trophy and Continental Cup.
- A match engine for the sport itself: two halves of 25 minutes, five a side with rolling substitutions, a 45-second attack, blue cards and power plays, direct free hits at the 10th team foul and every fifth after it, penalties, time-outs, an extra skater for the goalkeeper in the last minutes, extra time and shoot-outs.
- Watch a match in full 2D, as highlights with commentary in between, or as commentary alone. Scorers, cards and injuries stay on screen. Live scores, tactics changes and team talks.
- Choose a captain and a vice-captain for each team.
- Every player has a shirt number, the real one where it is known. Change the numbers before the season starts, or swap two players' numbers.
- Settings for the match view, a speed for each part of a match, half-time, the 2D rink, the text size and more. They belong to the phone, not to a career.
- Drag players to swap them on the tactics rink, also during a match.
- B teams and an under-19 side. Run them yourself or leave them to an assistant.
- Transfers, contracts, scouting, staff, training, academy, arena, ticket prices, finances and a board that can sack you.
- In Portuguese (Portugal) and English. Switch at any time, also in the middle of a career.
- Three careers, saved automatically on the phone. Each can be saved to a backup file, to keep it safe or to open it on another phone.
- No internet, no ads, no permissions.

National teams are not in the game.

## Install it

Download the APK from the [latest release](https://github.com/joelvdc/HP-manager/releases/latest), or add `https://github.com/joelvdc/HP-manager` to [Obtainium](https://github.com/ImranR98/Obtainium) to get updates too.

## Release a new version

Raise `versionCode` and `versionName` in `android/app/build.gradle`, update `RELEASE_NOTES.md` and push. `.github/workflows/release.yml` tests, builds and publishes it, signed with the key in the repository secret `SIGNING_KEYSTORE`.

## Build it

You need Node 20+, a JDK 17+ and the Android SDK (platform 36).

```sh
npm install
npm run build                      # writes the game page into the Android project and dist/
cd android && ./gradlew assembleRelease
```

The APK is `android/app/build/outputs/apk/release/app-release.apk`, signed with your local debug key. Android only installs an update over the old version if both were signed with the same key, so keep `~/.android/debug.keystore` or set up your own key.

To try the game without a phone, open `dist/index.html` in a browser.

## Change the squads

Clubs and players are plain text in `data/`. See [data/README.md](data/README.md). Run `npm run build` afterwards. Changes apply to new careers only.

## Code

| Path | What it does |
| --- | --- |
| `src/engine/match.js` | Match engine, one pass, dribble or shot at a time |
| `src/engine/world.js` | Calendar, leagues, cups, play-offs, season change |
| `src/engine/tactics.js` | Formations, line-ups |
| `src/engine/numbers.js` | Shirt numbers |
| `src/engine/market.js` | Transfers, contracts, arena, academy |
| `src/engine/staff.js` | Staff, scouting, monthly training report |
| `src/ui/matchview.js` | Acts out each touch of the ball in 2D; cannot change a result |
| `src/ui/story.js` | Picks the highlights and writes the commentary |
| `src/ui/i18n.js` | Translates every text as it is shown; the engine and the saves stay in English |
| `src/ui/store.js` | The three saved careers and their backup files |
| `src/ui/settings.js` | All settings with their choices; none can change a result |
| `src/ui/pt.js` | The Portuguese texts and commentary |
| `src/ui/` | Screens |
| `android/` | Android app that hosts the game page |
| `test/` | `npm test` |
| `tools/sim/` | `season.mjs` (whole seasons) and `calib.mjs` (single matches) to check balance |

## What is real and what is not

- **Real**: clubs, squads, head coaches, some assistants, the league fixtures of 2026/27 and the Champions League matches, taken as plain facts from the public pages of [hoqueipatins.pt](https://www.hoqueipatins.pt/) in December 2026. Some birth dates come from [Wikidata](https://www.wikidata.org/) (CC0). The rules follow the World Skate rulebook and the [Portuguese federation's regulations](https://fpp.pt/wp-content/uploads/2025_RGHP.pdf).
- **Estimated**: every rating, value, wage and budget, most ages, some positions, and part of the arena sizes and club colours. The dates of the cups, super cups and play-offs are estimates where none had been published.
- **Invented**: under-19 squads, the other staff, the two English squads, the squads of clubs that come up from below, and everything from 2027/28 on.
- **Simplified**: qualification for the WSE Cup and Trophy, the national cup formats, the survival play-off in Italy, the promotion tie in the II Divisão, and suspensions for collected blue cards.

Everything starts on 1 September 2026, and results are played by the game, so they will differ from the real season.

The game uses the Barlow font, copyright 2017 [The Barlow Project Authors](https://github.com/jpt/barlow), under the SIL Open Font License 1.1. The full text is in the game, under "About the game" on the start screen.

Club, player and competition names belong to their owners. The project is not connected with any club or federation, has no licence for the names and is meant for personal use.
