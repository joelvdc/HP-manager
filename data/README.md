# Game data (season 2026/27)

Plain text files. Edit them, then run `npm run build`.

| File | One line per | Fields |
| --- | --- | --- |
| `clubs.txt` | club, under `== division` | name, code, arena, places, two colours, strength, country code if it differs from the division's |
| `squads.txt` | player, under `# CLUB CODE` | name, position, rating, year of birth (`~` = estimated), country, shirt number if known (each number once per club) |
| `staff.txt` | coach or assistant | club code, `hc` (head coach) or `as` (assistant), name |
| `nations.txt` | country | code, name, which pool its invented names come from |
| `fixtures-2026-27.json` | match | date, matchday, home, away |

* Positions: `GK` goalkeeper, `DF` defender, `MF` midfielder, `FW` forward.
* Divisions: `pt`, `pt2`, `es`, `it`, `fr`, and `eu` for other clubs that play in Europe. Clubs under `== pool` play below the lowest division and get an invented squad when they come up.
* A club whose code is another club's code plus `B` is that club's B team.

## Sources

Clubs, squads, shirt numbers, head coaches and fixtures are facts from the public pages of [hoqueipatins.pt](https://www.hoqueipatins.pt/), read once in December 2026. No text, pictures or tables were copied. Some birth dates come from [Wikidata](https://www.wikidata.org/) (CC0).

Ratings are this game's own. They start from the club's strength and use goals scored, appearances and results. Of 1,196 players, 1,075 have an estimated year of birth, marked `~`.
