# AFTERFLIGHT

**The world is your battlefield.** Play it now: https://azmainalfi22.github.io/afterflight/

Fly the SB-3D through one connected world and save four real cities: Sydney, Melbourne, San Francisco and New York. Then climb to the edge of space and stop Obsidian.

Free, in a browser with WebGL 2, on a computer or a phone. Nothing to install.

## What you can do

- **Campaign**: five missions in three chapters and the flights between them, one story from first light over Sydney to the edge of space. World Defense: Sydney and Melbourne. Air Dominance: San Francisco and New York. Final Frontier: Obsidian.
- **Arcade**: tap, fly, shoot, one more go. Waves that never end and get harder, a boss every fifth (one of them a serpent as long as a street) and after it a bonus round of show flying, giant Mantas that sow patterns of glowing pearls to shoot or slip between, music that gets faster with you, three jets and one score to beat. Every few waves you pick one of three upgrades, and two that belong together merge into something bigger, such as a gun whose bolts find their own way. The daily flight is the same for everybody and has one rule that is different every day (boss rush, giants, one jet for triple points …), a link sends a friend your score to beat over the very same waves, on a phone the score also goes into a story as an upright picture, and small orders pay credits for the hangar.
- **Free roam**: the whole world is open. Fly low between the towers, under the bridges and through the ring races in peace, or defend four cities against attacks that break out anywhere. A ring of light carries you from one city to the next in about 25 seconds.
- **Hangar**: six aircraft that really fly differently, from a small dogfighter to a slow gun with wings. What you earn buys jets, better parts and paint; three paints can only be earned in the arcade.
- **Enemies that work together**: one comes from the front while another cuts in from the side. Whoever gets past you hops over and comes down in front again, so the fight stays in view. They bait you, break off when they burn, and learn how you fly.
- **Three levels of difficulty**: easy, normal and hard, in the settings and on the arcade page. Whatever flies ahead of you shoots back: slowly on easy, almost without a pause on hard. Harder pays more points in the arcade.

## Links

- Play: https://azmainalfi22.github.io/afterflight/
- The original game this grew out of, Space Blaster 3D: https://azmainalfi22.github.io/afterflight/classic/

## Controls

| Action | Keyboard and mouse |
|---|---|
| Steer | Mouse, or arrow keys |
| Roll | A, D |
| Rudder | Z, X |
| Faster, slower | W, S |
| Afterburner, brake | Shift, B |
| Gun | Left mouse, or Space |
| Nova blaster | Right mouse, or F (hold to charge) |
| Missile | Middle mouse, or E |
| Nova drive | Q |
| Call for help | G |
| Dodge | C |
| Next target | T |
| Change view | V |
| Look around | R |
| World map (free roam) | M, or G |
| Next filter | O |
| Pause | P, or Esc |

Every key can be changed in the settings. A gamepad works too.

### How to win a fight

- **Red enemies first.** Drones circle until a few of them turn red and dive on the city. Stop all of them and the city recovers a little.
- **Dodge at the last moment.** A ring closes round your jet before something hits. Dodge just before it shuts: everything goes past you and your next shots do double damage.
- **Hold Blaster on the big ones,** and let go when their weak spot glows.
- **Keep a combo going.** The longer it lasts, the harder your guns hit.
- Every mission has **three stars** to win. The briefing says what for.

### On a phone

A flight lies sideways by itself, even when the phone's rotation is locked: hold the phone sideways and fly. The button on the title page does the same for the menus. The left thumb steers: a little push for a little turn, let go and the jet flies level. Push towards an enemy and the jet turns onto it, stays with it and minds its speed. Hold *Gun* when an enemy is in your sights: whoever never fires back is soon shot down. In the settings, *Steering sensitivity* says how fast the jet turns, and *Buttons in flight: Only what I need* leaves Dodge, Missile and Target and shows the others when they are useful.

| Button | What it does |
| --- | --- |
| Gun | Fires at once. The ring shows how hot it is: too hot, it fires slower |
| Dodge | Rolls out of the way. It lights up when something is about to hit |
| Missile | Lights up red when it will find its way. New ones come by themselves |
| Target | Turns you to the enemy, press again for the next one |
| Boost | Afterburner |
| Blaster | Hold to charge, let go to fire |
| Nova, Help | Appear when they are ready |
| Map | Free roam only: which city is under attack, and the way there |

How strongly the jet answers (Steering sensitivity), the help and a gun that fires by itself (off at first) are in Settings, Flying. If it does not run well, turn on Show the speed in Settings, Picture: that line says what the phone manages.

## How it is made

- [Three.js](https://threejs.org) with hand-written WebGL 2 shaders: a physically based sky, volumetric clouds, an ocean with real wave spectra, eroded mountains, and light that reaches all of them.
- The cities come from real street maps and real ground heights, baked into small files and unpacked while you fly. There is no loading screen between cities.
- Aircraft, cockpit and landmarks are modelled in Blender by scripts in `tools/blender`.
- Weather passes by: a storm pours for some seconds, water runs back over the canopy, lightning lights the clouds from inside, then the sky opens again. At night the wet streets and rivers mirror the city.
- Flight uses real aerodynamics: lift, drag, stall, thin air, and the g the pilot feels.
- All sound and music is made in the browser while you play. The music follows how fierce the fight is.
- No build step. The page works from any folder on any static web server.
- The game keeps its files on the device. After the first start it needs almost no download, and it can be installed like an app: Install the game, on the title page. On an iPhone that is Share, then Add to Home Screen, and it takes away the browser's bars. An installed game also flies without a connection.
- Auto detail times the real picture while the loading page is up, goes down until it fits and up as long as there is room, and tries again after five days. What a phone has to spare after that goes into a finer picture, up to every dot of its screen. In flight a phone that gets warm gives back dots first, then a level. `Lightest` is made for older phones and laptops.

## Run it on your own computer

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

Before a commit that changes any file of the game, run `node tools/page.mjs`. It writes the list of files (`files.json`) that tells a device what has changed. Without it, players who have the game keep the old file.

## Tests

```
node test/game/flight.test.mjs
node test/game/roam.test.mjs
node test/roam-page.cjs out
node test/keep.cjs
node test/turn.cjs
node test/ways.cjs
node tools/page.mjs check
node test/play.cjs out '[["a","?fly=0",[["skip",60,"bot"],["shot","a"]]]]' 640 360 low
```

The first two check the flying and free roam without a browser. `roam-page.cjs` checks free roam and the hangar in the real page, `keep.cjs` what stays on the device: a second visit, one without a connection, a new version, half of a new version, and `turn.cjs` the sideways mode as an iPhone, an Android phone and a browser inside another app do it. The last one starts the real page and lets a simple test pilot fly the first mission. `ways.cjs` opens every page on six screen sizes and checks that its way out can be seen, tapped and leads somewhere.

`test/game` also has `campaign`, `controls`, `dogfight`, `weapons` and `chaos` tests that run the same way, and small tools that measure a fight instead of checking it: `duel.mjs`, `idle.mjs` (how long somebody lives who never fires), `fights.mjs`, `feel.mjs`, `listen.mjs`, `crashes.mjs` and `crashlog.mjs`. The first line of each says how to use it.

## Credits

Map data © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap. Elevation: Terrain Tiles, AWS. Coastlines on the globe: Natural Earth.

Visits and which kind of flight is played are counted with [GoatCounter](https://www.goatcounter.com): no cookies, no names, nothing about who somebody is.

Code by others: three.js and meshoptimizer (MIT licence), earcut (ISC licence). Type: B612 and B612 Mono (SIL Open Font License 1.1). Their licences are next to the files in `vendor/` and `assets/fonts/`.

The enlarging step for phones follows the method of AMD FidelityFX Super Resolution 1 (MIT licence), written anew for this game.
