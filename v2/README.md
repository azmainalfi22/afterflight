# Space Blaster 3D, version 2

Fly the SB-3D through one connected world and save four real cities: Sydney, Melbourne, San Francisco and New York. Then climb to the edge of space and stop Obsidian.

Runs in a desktop browser with WebGL 2. Nothing to install.

## What you can do

- **Campaign**: nine missions in one flight around the world, from drones over Sydney Harbour to the core of Obsidian.
- **Free roam**: fly anywhere, low between the towers if you dare. Cities come under attack at real places. Get there in time or lose them.
- **Hangar**: six jets with their own speed, strength, weapons and handling, and upgrades you buy with what you earn.
- **Three levels of enemy**: easy, normal and hard, in the settings.

- Play: https://azmainalfi22.github.io/space-blaster-3d/v2/
- The original game: https://azmainalfi22.github.io/space-blaster-3d/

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
| Flares | C |
| Next target | T |
| Change view | V |
| Look around | R |
| Photo mode | O |
| Pause | P, or Esc |

Gamepad and touch work too. Every key can be changed in the settings.

## How it is made

- [Three.js](https://threejs.org) with hand-written WebGL 2 shaders: a physically based sky, volumetric clouds, an ocean with real wave spectra, eroded mountains, and light that reaches all of them.
- The cities come from real street maps and real ground heights, baked into small files and unpacked while you fly. There is no loading screen between cities.
- Aircraft, cockpit and landmarks are modelled in Blender by scripts in `tools/blender`.
- Flight uses real aerodynamics: lift, drag, stall, thin air, and the g the pilot feels.
- All sound and music is made in the browser while you play.
- No build step. The page works from any folder on any static web server.

## Run it on your own computer

```
cd v2
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Tests

```
node test/game/flight.test.mjs
node test/play.cjs out '[["a","?fly=0",[["skip",60,"bot"],["shot","a"]]]]' 640 360 low
```

The second one starts the real page and lets a simple test pilot fly the first mission.

`test/game` also has `campaign`, `controls`, `dogfight`, `weapons`, `roam` and `chaos` tests that run the same way, and small tools that measure a fight instead of checking it: `duel.mjs`, `fights.mjs`, `feel.mjs`, `crashes.mjs` and `crashlog.mjs`. The first line of each says how to use it.

## Credits

Map data © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap. Elevation: Terrain Tiles, AWS. Coastlines on the globe: Natural Earth.
