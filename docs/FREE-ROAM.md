# Free roam and the hangar

The owner's wish: fly anywhere in one world, low beside the tall buildings, and race to wherever a city is being hit. In jets that truly differ.

## The idea
1. **One world, no loading.** All five regions, free from the first second. `Roam` (`src/game/roam.js`) takes the campaign's place: the same tools (swarms, bombers, clocks, city health), no script.
2. **Slipstream.** A ring of light stands at the edge of every city. Fly through, or hold the burner over open water: the jet rides a corridor at 2 to 3 km/s with speed lines, 15 to 25 seconds to the next city. Never an empty minute.
3. **Low is where the points are.** Low pass, near miss, street canyon, under the bridge, between two towers: each has a name, a score, a chain and fills the Nova drive. One ring race per city past its landmarks, with a best time; every ring can be had with a thumb (`roam.test.mjs thumbs`). Six bridges can be flown under with a thumb too: a ring of light in the gap says when (`duck.js`).
4. **Defend the world.** A director starts attacks at real places. Radio alarm, HUD marker, a red column of light and smoke seen from 40 km, a clock, and a world map (M). While it runs the place burns and the city's health falls.
5. **Attacks**, in the order they are met: drone swarm, bombers, launcher nest, Mantas, hive, serpent, Wraith squadron, rail gun ship, siphon, and mixes. Mantas and the serpent circle over the place and set it alight until the player is close (`Stage` in `manta.js` and `Serpent` take a `home`); then they fight ahead of the jet and lead whoever strays back to the place. If the clock beats the player they fly off (`leave()`, `u.away`). Harder each time; from the fifth on sometimes two at once, so the player must choose.
6. **The end**: two cities lost ends the run. Summary, rank, money, best run to beat.
7. **Hangar.** Six jets in `src/game/jets.js`, one plain record each: flight numbers laid over `SPECS.sb3d` in `flight.js`, structure, gun, missiles, blaster, sensors, one trait that changes how it is flown. Five tracks of three levels, bought with money from free roam, the arcade and the campaign.
   **Paint** (`src/game/paints.js`): ten paints, bought once for every jet or earned in the arcade. `models.paint(jet, paint)` lays one over the baked skin: pattern and colours are worked out in the shader from where a point sits on the jet, so seams and rivets stay, a pattern runs on across flaps, and nothing is downloaded. One program for all of them. See them all with `test/models.html?m=sb3d&paint=tiger`. Saved: `hangar.paints` (owned), `hangar.on` (what each jet wears).
8. The bars in the hangar are measured, not invented: `tools/jetcard.mjs` flies each jet and the test compares.
9. Only the chosen jet and its cockpit are loaded in flight. New models together stay under 6 MB.
10. The campaign flies the SB-3D exactly as today unless the player picks another jet.

## How to change things
- **Weather**: a dry sky gets a shower of about 20 seconds every three to six minutes (`Roam.skies`). A new sky is one record in `weather.js` and one line in `SKIES` (`roam.js`).
- **A new place**: one line in `SITES` (`places.js`): id, name, x, z, height, and what suits it (`g` launchers, `w` a ship close by, `n` a siphon).
- **A new bridge**: one line in `BRIDGES` (`places.js`): its two ends and `top`, the highest a jet may be when it crosses to count as under it. It needs about 35 m of air below the deck and free water before and behind; the Bolte Bridge in Melbourne has neither, so it only counts as a sight. Then run `roam.test.mjs bridges` and `approach`.
- **A new race**: rings about 900 m apart, and no turn a jet at 300 m/s cannot fly: run `roam.test.mjs thumbs`. Straight on behind a ring there must be free air for a good second: a tower right behind it makes the rescue take the stick away in the middle of the race.
- **A new attack**: one record in `ATTACKS` (`attacks.js`) with `start`, `step` (true when beaten) and `stop`, and `model` if its body is fetched only in flight. It must respect `e.str` and `e.left`: the player may have left and come back.
- **Balance**: seconds per attack `secs`, the last blow `blow`; growth with the attack number is in `Roam.open`, `Roam.run`, `Roam.beaten`. An attack may ask for `more` seconds late in a run (three shielded aces take a good pilot two to three minutes). A steady bot lasts 20 to 25 minutes, 11 or 12 attacks. After any change to enemies run `roam.test.mjs late`.
- **A jet's numbers**: `jets.js`, then `node tools/jetcard.mjs write`, or the test says that its card lies.
- **A jet's body**: `tools/blender/aircraft/fleet.py` (shape) and `fleet_paint.py` (colours); its cockpit `pits.py`. All ten files together stay under 6 MB.
- **Checks**: `node test/game/roam.test.mjs` (a minute, four processes), `node test/roam-page.cjs out` (the real page, about a minute each half).

## What is saved
Money, jets, levels, chosen jet; points for rank; best defence; the running defence after every attack (Free roam, "Go on with the last defence"); best ring times; sights flown past.
