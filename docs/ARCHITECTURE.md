# AFTERFLIGHT: how the parts fit

**Read `docs/SAVE-THE-WORLD.md` too: it sets the story, the stakes and the blaster, and wins where the two disagree.**

Plain ES modules, no build step. `three` comes from `vendor/three.min.js` through the import map
(it also exports `GLTFLoader` and `mergeGeometries`). Everything must run from a static folder at any sub-path,
so use relative URLs (`new URL('../../assets/x', import.meta.url)`).

## Conventions

- Metres, seconds, radians. `+x` east, `+y` up, `+z` south. Sea level is `y = 0`.
- Aircraft and missile models: nose along `-Z`, up `+Y`, right wing `+X`, origin at the centre of mass, real size.
- Radiance is physical-ish: the sun is about 20 units, a lit white wall about 6. Emissive glows: 5 to 60 for lamps and plumes, up to 400 for a flash. Exposure is automatic.
- `U` (`src/engine/gpu.js`) holds uniforms shared by every shader: `uTime, uSunDir, uCamPos, uSunE, uNight` (0 day .. 1 night) and more. Own shaders spread `...U` into their uniforms.
- No allocation in per-frame code: reuse vectors, pool objects, one draw call per effect type. `dt` is clamped to 0.05.

## World

One ocean, five regions, each a 40,960 m square. All flights between cities cross the Spine, the mountain islands in the middle.

| region | centre x, z | time and weather |
|---|---|---|
| `spine` | 0, 0 | in between |
| `sydney` | -44000, 0 | dawn |
| `melbourne` | 0, 44000 | thunderstorm, rain in spells |
| `sanfrancisco` | 44000, 0 | golden hour, fog on the bay |
| `newyork` | 0, -44000 | night, wet streets |

`src/world/world.js`, class `World`:
- `world.regions[name] = { x, z }`, `world.place(name, lx, lz) -> {x, z}` (local city metres to world)
- `world.landmark(name) -> Vector3` world position of a landmark (`opera`, `goldengate`, `empire`, ...)
- `world.ground(x, z)` height of land or water surface (never below 0); `world.roof(x, z)` same but including buildings
- `world.hit(a, b, out) -> null | 'ground' | 'water' | 'building'` first solid thing on the segment, point in `out`
- `world.travel(from, to)` streams the next region in; `world.setMood(a, b, t)` blends the light and air of two moods (names in `src/game/weather.js`)

## Engine (`src/engine/engine.js`)

- `engine.scene` opaque things. Use `MeshStandardMaterial`/`MeshPhysicalMaterial`: sun, shadow near the player and sky reflections are already set up. Haze and clouds are added afterwards.
- `engine.fx` transparent things (smoke, plumes, tracers). Drawn after the clouds, depth-tested. Linear HDR output, no fog of your own.
- `engine.overlay` the cockpit. Has its own depth range (0.05 to 60 m). Its origin is the camera position, axes are world axes.
- `engine.camera`, `engine.render(dt, focusVector3)`, `engine.look` grading, `engine.pFinal.u.uFxP` = (aberration, hurt 0..1, blackout 0..1, motion blur), `engine.shake`.
- `engine.soft` uniforms for soft particles: `{ uDepth, uNF, uRes }`.

### Weather

Rain is a moment, never a state. A mood in `src/game/weather.js` says what is possible in a place (`rain`, `wet`, `dark` cloud bases, `deck` how closed the sky is); `World.weather` lets a spell of about 20 seconds come over, then it moves off for about a minute, the clouds open and what is left hangs as curtains far away.

- `world.shower(k, seconds)` sends one spell over a sky that is dry by itself. A campaign phase asks for one with `rain: k`; free roam does it every three to six minutes (`Roam.skies`). Everything fades in and out, nothing switches.
- Where: Melbourne is the storm and clears after the win (mood `after`), a `squall` crosses the fjord, New York is wet from rain that has just stopped and gets one drizzle at the siphon's heart, "Sun and showers" can be chosen in free roam. Sydney and San Francisco are dry.
- It only rains under thick cloud, and a spell brings its own: `uCell` is a rain cloud that grows on the player's way, goes along for a while and is left behind, so a short shower never misses. `rainAt` exists twice with the same sums: in the shader of `clouds.js` for the curtains and the rainbow, and on the CPU (`clouds.rainAt`) for drops, canopy and sound around the player. Change both.
- The canopy (`canopy` in the last pass of `engine.js`): beads run away from where the air comes from, dry in about six seconds, and stay out of the middle, where the sight is. The composite pass leaves alpha 0 for the world outside and the cockpit writes 1, so water never lies on the frame.
- Wet ground writes how wet it is into the alpha of the scene picture (1 dry, 0 puddle, 1.5 a river at night); the composite pass turns that into mirror images by following the ray through the picture (`q.mirror` steps per quality; 0 or missing turns mirrors, river lights and the glow of the night air off). Costs nothing while `uWet` is 0.
- Lightning: `fx.lightning` (a bolt) and `fx.sheet` (a glow deep in a far cloud). `uBolt` lights the whole world for that instant. One soft rise and fall, dimmer when it strikes close by; "Flashes: Softer" and reduced motion turn it down further.
- Light of explosions, bolts and flares: aircraft and ships get the eight strongest lights (`fx.litBy`), the cockpit gets their sum as one light that rises fast and fades softly (`Lights.cabin`). `clouds.sunAt` dims the sun on the jet while it flies in the shadow of a cloud, `townAt` lights it from below over a city at night.

## Loading

- `index.html` shows the loading page before any script runs; `Menu` takes the same markup over. `main.js` `loader(title, parts)` moves its needle by weight, `steady()` draws behind it until frames come evenly, then the page fades.
- The title needs only Sydney, the Spine, the light and the effects. Everything else comes behind it (`ahead()`), or when a flight asks: `game.need(leg | 'roam', onProgress)` waits for exactly the models that leg shows (`NEED` in `game.js`). Code that opens from the title must not take a model for granted: `await M.loadModels(tell, [name])`.
- Nothing may hold the page still for long: `engine.build(models)` shaders, `engine.upload(textures)`, `engine.debut()` the first picture of a place in small portions, `engine.idle()` waits for the graphics card without blocking.
- Models are packed: after an export from Blender run `node tools/models/pack.mjs`. Height maps are lossless `.webp`.
- `sw.js` keeps the files on the device, `files.json` names them with their hashes. **Run `node tools/page.mjs` before every commit that changes a file of the game**, `node tools/page.mjs check` says whether it was forgotten. On localhost the worker stays off, unless the address has `?keep`.

## Levels of detail (`QUALITY` in `engine.js`)

- `lite, low, medium, high, ultra`. `px` caps the pixels drawn, `out` those shown, both as [large screen, phone]: when more are shown than drawn, `pGrow` enlarges the finished picture along its edges. `every` = [sky, air, sea, cloud shadow] says in which frame each is worked out again.
- Auto (`suit()`, `pace()` in `main.js`): `suit()` times title and flight behind the loading screen, goes down or up by measured levels (phones: at most `high`, less with little memory) and hands the rest to `engine.setDots()`, which draws finer than the level asks for (`rich`). `pace()` holds the speed in flight: dots, then a level, then an even 30. What `suit()` found is kept in `settings.level`; `top` is the level above which it was too slow. `test/suit.cjs` tries both on made-up phones.
- Shaders built at `lite` see `#define LITE` (`defines()` in `gpu.js`): fewer steps, one tap instead of nine. Give every new per-pixel effect a cheap or empty LITE branch, or a value in `QUALITY` that is 0 there.
- `suit()` in `main.js` times the real picture behind the loading page and picks the level, `pace()` keeps it: first fewer pixels, then a lower level (`tune()`, made ready in the background), last a steady 30 frames a second. The answer is remembered in the settings (`level`).
- The cockpit's outline goes into the depth buffer first (`mask()`), so what it hides costs nothing. Buildings below a pixel or two are not drawn (`src/world/sizes.js`).
- **Houses go by the space they fill in the picture.** A block's buildings, big and small in one list, lie largest first (`worker.js`, `span()` in `sizes.js`), with a table of where each size begins. `city.js` draws a block only as far as its houses still fill enough pixels (`few`, more generous on big screens). The city's shadow is drawn a few blocks per picture instead of all at once: that was a jolt every second. Beams of the bridges lie in blocks as well (`blocks()` in `landmarks.js`) and are left out when they are behind you or too thin to see.
- **Ground on phones** (`terrain.js`): coarser grid, flat pieces are not divided, the sea bed is not drawn. It is drawn after the houses, so what they hide costs nothing.
- Vapour and burner plumes take half as many steps at `lite` and two thirds on phones (`uFine`).

## Effects (`src/world/fx.js`), class `FX`

`new FX(engine)`, `fx.update(dt)` once per frame. Positions and velocities are `Vector3` and are copied.
- `explosion(pos, size = 1, vel)`: size 0.3 hit, 1 fighter, 3 ship, 8 boss. Flash, fireball, smoke, sparks, debris, shock ring, light.
- `tracer(pos, vel, kind)`, `kind` 0 player 1 enemy; dies by itself after 2.2 s; returns an index, `killTracer(i)`
- `smoke(pos, vel, size, dark)`; `sparks(pos, dir, n)`; `splash(pos, size)`; `dust(pos, size)`; `muzzle(pos, dir)`; `flare(pos, vel) -> handle{pos, alive}`
- `trail(kind) -> { push(pos, strength), end() }`, `kind`: `missile`, `contrail` (wing tips), `damage`
- `plume(parent, positions, radius) -> { set(power, burner) }` jet exhaust and afterburner with shock diamonds, attached to an aircraft
- `cone(parent, size) -> { set(amount) }` transonic vapour cone; `vapour(parent, spans) -> { set(amount) }` wing condensation under load
- `beam(a, b, width, colour, life)`, `ring(pos, radius, colour, life)`, `lightning(a, b)`, `flash(pos, power)`
- `clear()`

## Models (`src/game/models.js`)

`await loadModels(onProgress)` then `make(name) -> Object3D` with `userData.parts` (named nodes). Names: `sb3d` (player), `cockpit`, `viper` (enemy fighter), `wasp` (small drone), `anvil` (bomber), `destroyer`, `sam`, `missile`, `obsidian` (boss), `meteor`.
Nodes every aircraft has when it makes sense: `nozzle_l/r` (exhaust points), `gun`, `tip_l/r` (wing tips), `pylon_1..n`, `light_l/r/t`; moving parts `aileron_l/r`, `elevon_l/r`, `rudder_l/r`, `flap_l/r`, `airbrake`, `gear`, `vane_l/r`.
`sb3d` also has `eye` (pilot's eye). `cockpit` is modelled around the eye at its origin and has `stick`, `throttle`, `hud_glass`, `screen_1..3` (UV 0..1 planes that take a canvas texture).
`obsidian` has `core`, `turret_1..n`, `shield`, `bay_1..n`.

## Landmarks (`src/world/landmarks.js`)

`await loadLandmarks(city) -> Group` in city-local metres (y = metres above sea). `group.userData.collide`: `[{x, y, z, hx, hy, hz, yaw}]` boxes. `group.userData.bridges`: `[{name, a: [x, z], b: [x, z], width}]`, so the map's own flat versions of those bridges are left out. GLBs in `assets/landmarks/<city>.glb`. Lamp and window glows scale with `U.uNight`.
Local metres come from `tools/cities/cities.py` (`merc`, `scale`; `x = (mx - cx) * scale`, `z = (my - cy) * scale`); the places whose plain map boxes are already cleared are `LANDMARKS` in `tools/cities/bake.py`.

## Input (`src/ui/input.js`), class `Input`

`input.update(dt)` then read `input.s`: `aimX, aimY` (-1..1, where the mouse aims on screen), `pitch, roll, yaw` (-1..1 stick), `throttle` (-1..1 change), `boost, brake, fire` (held), `missile, flare, target, view, pause, filter` (true for one frame), `lookX, lookY` (free look while held), `device` (`mouse`, `keys`, `touch`, `pad`), `quick` (steering sensitivity for stick, thumb and keys: how fast it turns, not how far the stick goes; 1 for a mouse), `direct` (true: raw stick, false: mouse-aim assist). On touch screens it also owns the buttons; the HUD tells it what to show with `power()`, and `dress()` puts them the way the player set them: hand, size, few or all. The class `hands` brings back the throttle lever and the flare button when the flying help is off.

## HUD (`src/ui/hud.js`), class `Hud`

`hud.draw(s, dt)` with the frame state the game fills in (`game.state`):
`mode` (`cockpit|chase|cine`), `speed` m/s, `mach, alt, agl, g, aoa` (deg), `heading` (deg), `pitch, roll` (rad), `throttle` 0..1, `burner`, `fuel`, `hp, shield` 0..1, `ammo, heat, missiles, flares`,
`aim {x,y}` / `bore {x,y}` / `velocity {x,y}` / `lead {x,y}|null` in CSS pixels, `horizon` (project function given),
`targets[] {x, y, on, dist, kind, name, hp, locked, lock 0..1, selected, closure, ang}`, `threats[] {ang, dist}` incoming missiles, `radar[] {dx, dz, kind}`,
`warnings[]` (`PULL UP`, `STALL`, `MISSILE`, `OVER G`, `BINGO`), `objective {title, detail, done, total}`, `card {name, what, how, left}|null`, `advice {a: action, t: words}`, `raid {x, y, on, ang, left, n, name}|null` (the attack run to stop), `dodge {ready, wait, soon, last, counter, on}`, `boss {name, hp, phase, phases}|null`, `radio {who, text}|null`, `score, combo, wave`, `hits` (hit marker 0..1), `transit {from, to, progress}|null`.

**One message at a time.** `message()` shows the introduction of an enemy, else a long note, else the radio, in one place. Notes of up to 28 letters pop up beside the sight. While `game.busy` the radio waits. The radio tells the story; what to do is said by the card, the job line and the few words on the target. Only the selected target carries words.

On phones and tablets (`this.phone`) `simple()` replaces `glass()` and `chase()`: speed, height, horizon, sight and target, nothing else.

## Audio (`src/ui/audio.js`), class `Sound`

All synthesised with WebAudio (`synth.js`, one recipe per sound; `music.js` plays the score). `sound.start()` after a user gesture; `sound.volume(master, music)`.

- **Made once, kept.** Making all sounds takes many seconds on a phone, so `synthworker.js` stores them in Cache Storage (`afterflight-sounds`, named after the hash of `synth.js`, so a changed recipe makes them anew). `EARLY` says which come first: the menu, then everything a flight needs.
- **Leaving and coming back** (`sleep()`, `wake()`, `watch()`): leaving fades the sound out and ends guns and tones; coming back resumes and fades in. `watch()` compares the audio clock with the real one. A stream that stands still although it says it runs is replaced (`renew()`) at the next touch, because a phone only allows it then. Phones get a short echo, fewer voices and a larger buffer.

- Per frame: `engine({throttle, burner, speed, mach, g, inside})`; `foe({gain, pan, dist, rate})` the engine of the nearest other jet, or `foe(null)`; `heat(0..1)` how fierce the fight is, which opens or closes the layers of the combat music; `accent()` a drum on a kill that matters.
- `play(name, {gain, pan, dist, rate, id})`. Ours: `gun, bolt, lance, nova, missile, flare, dry, jam`. What our shots do: `hit, crit` (a vital part), `soft` (a shield), `clang` (armour), `kill`. Theirs: `enemygun` (`id` keeps one voice per gun, three at most), `tell` (about to fire), `paint` (a laser on us), `crack` (a near miss), `hurt`. World: `boom, bigboom, sonic, whoosh, thunder, splash`. Voice and signals: `lock, lost, warn, pull, saymissile, saybingo, radio, ui, uiback`. The table `SFX` in `audio.js` holds level, bus, number at once and shortest gap.
- `tone(name, on)` with `seek, locked, incoming, stall`; `music(state)` with `menu, cruise, combat, arcade, threat, boss, finale, nova, saved, win, off`.

To hear a real fight without playing: `node test/game/listen.mjs <out> sydney:8:30` writes down every sound of a simulated flight, and `node test/audio-mix.cjs <out> <out>/sydney/sound.json` renders it through the real mixer to a WAV with its loudness.

## Game (`src/game/`)

- `flight.js` the flight model (forces, moments, fly-by-wire), used by the player and all enemies
- `weapons.js` guns, missiles, flares, damage; `enemies.js` AI; `boss.js`; `campaign.js` missions, transits, radio script
- `game.js`, class `Game`: `new Game({ engine, world, fx, sound, input, hud })`, `await game.load()`, `game.start(level, upgrades)`, `game.update(dt)`, `game.state`, `game.on(event, fn)` with `win, lose, checkpoint, upgrade, campaign`

### How a fight works

- **What am I fighting, and how** (`advice.js`). `meet()` introduces each kind of enemy once (`FOES`: what it is, what it wants, what beats it) and slows the clock while that is read. `tell()` says what to do this second; `input.power({ now })` lights the button for it.
- **The dodge** (`dodge.js`). `look()` keeps the seconds until something hits. `go()` rolls, untouchable for `GHOST` seconds; within `LAST` of the hit it is a perfect one: slow motion, a lock on whoever fired, double damage for `COUNTER` seconds. `Hunt` sees to it that somebody fires: where nobody has missiles of their own, a machine ahead sends one at a time.
- **Attack runs** (`swarm.js`, `strike()` and `raiding()`). A few drones gather on the player's side of what they came for, turn red and go in together. `game.raidOver()` pays for stopping all of them, and `campaign.heal()` mends the city.
- **Wrecks** (`wrecks.js`) never land on a city: they fly on into open water, past roofs and bridges, or burn up in the air.
- **The player's gun** (`gun.keen`) never falls silent. Too hot, it fires at half its rate.
- **Weak spots.** `campaign.haste()` lets one open sooner and stay open longer for somebody on the way in. A charged shot goes for what glows before anything else (`nova.best`).
- **Aiming.** The gun sits in a mount (`jets.js`, `gun.mount`) that swings towards the ring and snaps onto the lead mark once it is close enough (`hard.snap`, wider on easy). Pad, keys and touch also get a slight pull towards the mark (`magnet` in `game.js`). `Rig.punch` in `cameras.js` is the kick you feel when firing and when something blows up close by.
- **Flying help** (`help.js`), on for everything but the mouse. `steer()` turns the stick into a turn rate, a climb rate and a bank; the flight model's mode `hand` flies them exactly, by adding what the wings cannot give. `goal()` is where the enemy will be, and `w` how much the jet goes there by itself: a thumb that agrees raises it, one that pushes elsewhere for a third of a second ends it. `engine()` minds the speed. With thumbs shells are wider and Easy is the default. The player fires. Only with the setting *Gun: Fires by itself* (`autoGun`, off) does the help also shoot (`shoot`) and drop flares. `coach()` explains it once.
- **Enemies ahead shoot back** (`src/game/volley.js`): they stay in front of the player, so each has a gun in the tail. `fire` of the difficulty (`HARD` in `game.js`, `fitted` in `arcade.js`) says how often, how many at once and how well aimed.
- **Whoever does not fight back is shot down** (`nerve.js`). Six seconds in which a fire button glowed (`advice.tell()`) and nobody pressed anything, and `k` rises from 0 to 1 within 18 more: fighters and drones no longer stay in front of the player, they get behind (`Fighter.free`, `bold` in the swarm), more of them attack at once, missiles come sooner, and a hit counts up to 2.2 times (`Unit.open`). One shot, and within three seconds everything is as before. Nothing of it in a race, a bonus round or a film scene. `node test/game/idle.mjs` measures how long somebody lives who only flies: about half a minute. How hard the enemy is otherwise stands in `HARD` (`game.js`). On Easy somebody on the first day (`WHO=clumsy node test/game/thumbs.mjs`) wins every mission and loses a jet now and then, somebody good is hardly ever in danger.
- **Which way round.** When the goal lies more than about 130 degrees off, the pilot's push says which way the jet goes round. Insisting on the other way would cancel the push out, and the jet would fly straight on with the stick hard over (`controls.test.mjs` holds the thumb to either side with goals all round).
- **Target button** (`nextTarget()`, `choose()` in `game.js`): what is in front and near comes first, divers before others, and nobody comes a second time before the others have had their turn. The jet turns to whoever was picked and stays for three seconds even if they leave the picture. The display closes a pale frame on them (`t.fresh`).
- **Nobody flies into a house** (`guard()` in `game.js`). `escape(mode, wait)` flies a way ahead in thought: straight on, up, left, right. As long as one of them is still open six tenths of a second from now, nothing happens; when the last is about to close, the best is flown until straight on is clear without the pull that saves, and the pilot's own wish does not lead straight back into a wall. Flying into a house by holding the stick into it may happen; being flown into one by the rescue should not. Three ideas in it are easily lost: a rescue may not take its own pull for the pilot's wish, or it ends too early; the look ahead sweeps the whole strip the jet needs (`house()`), because a tower can be ten metres wide; and the jet answers late, a pull shows nothing for .2 s and is at full strength after 1.1 s. That curve was measured in flight. If `flight.js` changes how a jet pulls or rolls, measure it again.
- **Under a bridge** (`duck.js`). With thumbs a bridge would otherwise always be a wall. `free()` flies the whole way down, through and up again in thought; only then the jet is led, and `under()` flies it. While it is possible a faint ring hangs in the gap (`duck.ring`), and it stands for a promise: pushing the stick is enough. On the way the pilot may steer as long as the way stays free (`hold`). A race ring in front of the bridge comes first (`open`), a bridge in front of the bridge is passed well above (`over`), and a rescue may use this way too (`sos`).
- **The director** (`Director` in `enemies.js`) hands out the parts: one attacks from the front, one cuts in from the side, the others stay wide and cross ahead of the player. Nobody stays behind: a fighter that is about to pass, or has got behind, hops over the player and comes down in front (state `pass`), and drones do the same (`Wasp.pass`). `test/game/sight.mjs` measures where they are. It watches which way the player likes to turn, attacks harder when nothing was shot for a while and eases off after heavy damage. It also learns: when two have died nose to nose, the next ones climb out of it, and against someone who lives off missiles they drop flares sooner.
- **A fighter** picks from states such as `attack, defend, extend, yoyo, drag` (bait for a partner) and `flee` (smoking, once). Its first burst misses on purpose, so the player is warned.
- **Drones** (`swarm.js`) circle what they came for. Every few seconds a handful leaves the ring and weaves across the player's nose, on a leash round their goal. `pace()` in `campaign.js` sends a small flock head on when the next target is far off. From afar each shows its burning engine; one that dives on the city burns red (`ember` in `visuals.js`).

Measure before and after changing any of this, all in `test/game`: `player.test.mjs` (gun, dodge, attack runs, wrecks, messages), `duel.mjs` (one against several), `fights.mjs` (whole missions), `thumbs.mjs` (a fight or a whole mission flown by two slow, clumsy thumbs on a phone; `roam:wagtail` or `roam:sb3d:peace` for free roam), `stick.mjs` (what jet and picture do when a thumb pushes, holds and lets go).

## Arcade
- `src/game/arcade.js`, class `Arcade extends Campaign`: `game.arcade({ seed, city, jet, levels, daily, twist })`, kept as `game.quick`; `game.campaign` is then the Arcade. Five waves make a sector with its own sky: drones, fighters or Mantas, bombers or meteors, a mix with a Manta, a boss. Each wave rolls its dice from `seed` and its own number, so a daily flight (`today()`) is the same for everybody whatever happened before; what lies in the sky comes from other dice.
- Difficulty is one object, `Arcade.level`, set in `fitted()` for every wave and given to the game as `g.hard`. The setting "The enemy" does not count here. Change its numbers only with `node test/game/danger.mjs [clumsy | thumbs | pro]`: bots fly the arcade and it prints damage by source, jets lost, how long bosses last and where flights end; what it should say stands at the top of the file. `node test/game/waves.mjs` tells single flights wave by wave.
- The fight stays over the city without a wall round it. `Arcade.pull()` is 0 above the middle and 1 from 4.5 km on, and leaves the way back in `home`. New enemies (`ahead()`), the stage of the Mantas and the passes of the hunting drones all lean that way, so chasing them brings the jet home. The test `waves` holds it to 5 km on average.
- Bosses take turns, one every fifth wave: the serpent (`serpent.js`), the Wraith leader or twins, the hive. The serpent's rings are units of kind `coil` that follow the path of its head; `brain.cut(ring)` closes the gap, and with the last ring gone the jaw opens. The head has `u.mute` until then: it cannot be aimed at. All rings are one draw call. `game.later(names)` fetches a model during a flight and prepares its shaders, so nothing halts when it appears.
- The Manta (`manta.js`, kind `manta`, 120 m wide) sows pearls (kind `pearl`): rings, walls, spirals and crosses that come at the jet, follow it a little until a second before they arrive and then fly straight. Shoot them, roll through them, or slip past one within 36 m, which pays and keeps the chain going (`campaign.slipped`). Pearls are `u.rock`: no target frame, no kill. One blow takes at most `k.most` of a Manta, so it lives long enough to be seen. `Stage` is the place in the air ahead of the jet that Mantas and the bonus round fly on.
- After every boss comes a bonus round (`show.js`), which is not a wave: forty drones in five figures on a stage that stays 480 m ahead of the jet, keeps its bearing while the jet turns to aim, and stays over the roofs. They neither shoot nor ram, and `Hunt` sends no missile (`campaign.show`). All forty pay 10,000 points and a paint.
- Points float up where they were won (`pop`). What falls close together and at almost the same moment adds up to one number that jumps. On a phone the arcade shows no speed, and the height only when it is very low.
- Drones are flown at `BODY` (`swarm.js`) times their true size, in every mode.
- The daily flight has one rule that is different, a new one every day (`twists.js`, nine of them: boss rush, giants, one jet for triple points …). `arcade.js` asks `this.twist` where it matters. A challenge link carries the rule (`&rule=rush`), and a flight with one does not count for the list of best flights. `TWIST=rush node test/game/danger.mjs` measures it.
- Upgrades that belong together merge (`merge.js`): whoever holds both, three levels between them, finds the merged one on the next choice, first in the row. Six pairs: Star cannon, Thunderhead, Missile swarm, Comet shield, Second sun, Harvest. The other half of something begun comes up twice as often, and its card says what it leads to. `Merged.step()` does their work; a missile with `m.quiet` leaves no note when it misses.
- Nobody has to look for long: when no enemy has been in front of the jet for four seconds, `company()` sends the nearest fighter past it (`Fighter` state `pass`). The flying help lets go of a target that has left the picture when another one is in front (`Help.lost`). With a boss in the sky it is the boss that comes, and sooner.
- No boss lasts for ever: `tire()` weakens it in three steps, 20 seconds apart, from 32 seconds (Wraiths, whose shields burn out) or 42 seconds on. A tired serpent stops darting past, a tired hive loses bays by itself, except the last.
- Every link of a chain rings one step higher in the key of the music: `sound.chime(n)`, called from `game.bump()`.
- Music: `sound.rise(wave)` makes the arcade's own score (`Score.cabinet`) faster with each wave, adds a layer in each of the first five and goes up in key with every sector. `game.reset()` puts it back.
- Events: `pick { wave, cards }`, then `game.quick.take(id)`; `order` when a small task is done (`orders.js`); `arcadeover` with the account of the flight. `game.state.arcade` feeds `src/ui/arcadehud.js`, which draws on the HUD's own canvas. Pages: `src/ui/arcade.js`; the picture to share: `src/ui/share.js`, loaded when a flight ends. Scores, streak and orders: `store.progress.arcade`. The page after a flight names the next jet, or paint, and the credits still missing (`goal()` in `src/ui/arcade.js`).
- A score to beat (`duel.js`): the end page sends a link, `?beat=48200&wave=9&over=newyork&waves=81234567`, where `waves` is the seed, so both fly the same waves. `begin({ beat })` puts the score on the display and `restart()` keeps the seed.
- Low over the city (`stunts.js`, shared with free roam): `stunt()` pays `STUNT` of what free roam pays, and while the jet is between towers or low over the roofs the chain does not run out.
- Orders (`orders.js`): what is saved are places in `ORDERS`, so new ones go to its end; `TURN` says when each has its turn.
- Links: `?arcade` and `?daily` open the page, `?arcade=sydney` and `?daily=1` fly at once. Tests: `test/game/arcade.test.mjs`.

## Free roam and the hangar (see `docs/FREE-ROAM.md`)

- `jets.js` one record per jet, `loadout(id, levels)` the resolved numbers. `game.board(id)` puts them on the player: `f.spec`, `gun`, `arms`, `blaster`, `sensors`, `sig`, `trait`, `size`, `model`; `game.kit` is the loadout, `game.jet` the record. The campaign uses the same call.
- `roam.js`, class `Roam extends Campaign`: `game.roam({ mode, city, sky, jet, run })`; `game.campaign` is then the Roam, and `game.story` the campaign. `attacks.js` the seven kinds of attack, `stunts.js` what is flown low (streets, roofs, bridges, sights), `places.js` sites, water, bridges and ring races in local city metres, `roamfx.js` the ring and the slipstream's lights.
- `game.campaign.drive(dt)` may fly the player's jet itself for one physics step (the slipstream). `game.state.roam` feeds `src/ui/roamhud.js`.
- Events: `roamover`, `roamkeep` (state worth saving), `race`, `sight`, `map`. Saved: `store.progress.hangar`, `store.progress.roam`.
- `src/ui/hangar.js` adds the pages `roam`, `jets`, `paint`, `worldmap`, `roamend` to the Menu, and the `Stage` the jets stand on.

## Sideways (`src/ui/side.js`)

- `wide(on)` takes the whole screen and locks it to landscape where the browser can. Where it cannot (iPhone, browsers inside other apps), `html.side` turns `body` by 90 degrees while the window is upright. `store.settings.wide` remembers the choice, and `index.html` sets the class before the first picture.
- Because of that nothing may ask the window for its size: styles use the container `game` (`@container game`, `cqw`, `cqh`), and code reads fingers and places through `spot(e)`, `moved(e)` and `box(el)`.

## Menus (`src/ui/menu.js`), `index.html`, `style.css`

Title, campaign map, briefing, hangar upgrade, pause, settings, debrief, credits (must show "Map data © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap. Elevation: Terrain Tiles, AWS").
