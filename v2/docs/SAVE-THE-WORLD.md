# Save the world

The user's direction: this is not only a flight simulator, **it is a blaster, and the player saves the world**.
Real flight stays. On top of it: bigger fights, a heroic weapon, and something to lose every minute.
Where an older text disagrees with this one, this one wins. Section 6 lists the names shared between parts.

## 1. The story in five lines
- The Pacific's automatic defence fleet has stopped taking orders. A flying fortress, **Obsidian**, now gives them.
- Obsidian is charging one shot that would end every city on Earth. It needs the power of four cities to fire it.
- It hangs in the sky above every mission, a little larger and a little redder each time. The player always sees what is coming.
- Each city the player saves keeps its power, and stands with them at the end.
- Over the Pacific the four cities send that power up to one aircraft. The player fires it back.

Tone: brave, warm, short sentences. Civilians are "sheltered" or "at risk", never shown hurt. The enemy has no pilots: all machines.

## 2. What the player can lose: the city
- Every city has **integrity** 100 to 0. It falls only when an enemy gets through: a bomb run finished, a landmark hit, a siphon left running.
  Nothing drains it in the background, so each loss has a cause that the player saw and could have stopped.
- Damage shows: fires and smoke at the landmark, city blocks going dark, a changed voice on the radio.
- Zero means the city falls: mission lost, back to the last checkpoint. Final integrity gives **people safe** (Sydney 5.5 million,
  Melbourne 5.3, San Francisco 0.8, New York 8.3), and it is saved. In the finale it is the whole world: 8 billion.

## 3. The blaster
- **Gun** (GAU) and missiles stay as they are: precise, limited.
- **Nova blaster**, second weapon, always there: twin energy bolts, fast, bright, gently magnetic within 2 degrees, unlimited but it heats up.
  Hold to charge, release for a lance that goes through a whole line of enemies.
- **Nova drive**: kills, near misses and low passes fill it. Full: 8 seconds in which time slows for everyone else, bolts home in on
  up to 12 marked targets, and the last bolt sets off a chain reaction. The one move every player will want to film. Slow time through `game.slow`.
- **Chains**: drones explode into each other. A swarm hit well goes up like fireworks. Combo up to x10, held while the player keeps scoring.
- **Power cores** drop from elite enemies. Fly through one: repair, missiles, or Nova.
- Many more small enemies (40 to 80 drones at once, instanced and simulated cheaply), few strong ones. Something to shoot within 20 seconds of every start.

## 4. One hero moment per mission, always with a clock
1. **Sydney, "First light".** A **hive** carrier comes in low over the heads and releases swarm after swarm at the Harbour Bridge.
   Break the swarms, fly under the bridge, put a charged lance into its open launch bay. *Gift: a wingman who stays until the finale.*
2. **Melbourne, "Under the storm".** Three bombers, each with one city-breaker bomb, 90 seconds apart. Lightning shows them inside the cloud.
   A dropped bomb can still be shot down on its way. *Gift: the storm. The charged lance now arcs between targets.*
3. **San Francisco, "Gate in the fog".** A destroyer charges a rail gun aimed at the Golden Gate Bridge. The countdown is spoken.
   Under the fog, under the bridge, into the reactor. *Gift: the navy. Call one strike per checkpoint.*
4. **New York, "City lights".** A **siphon** hangs over Manhattan and drinks the light: blocks go dark from the river inwards.
   Cut its three anchors between the towers, then the heart. The lights come back in one wave from Times Square outwards. *Gift: full power, Nova fills faster.*
5. **Obsidian.** Climb out of the night into sunrise at 25 km. Shields, turrets, then the shot is charged and Earth lies below.
   Four beams rise from the four cities. Their strength is each city's integrity, so how well the player did now matters.
   Final Nova drive, straight into the core. Silence. Sunrise. Every city on the radio, one after another. "20 million people" becomes "8 billion".

Transits stay the breath between fights, 60 to 90 seconds, with an ambush and a view.

## 5. Order of work
First: integrity, Nova blaster, Nova drive, chains, the five clocks. Then: Obsidian in the sky, gifts, finale beams, ending. Then the rest.
A mission lasts 5 to 8 minutes. It must be winnable on the first or second try by someone who has never flown. All at 60 frames.

## 6. Shared names
- `game.state` for the HUD, besides what is there: `city {name, integrity 0..1, people}`, `world {safe, total}`, `threat {title, left, total}|null` (the clock),
  `blaster {charge 0..1, heat 0..1, jam}`, `nova {fill 0..1, on, left}`, `combo {n, left 0..1}`, `gift {name, ready}|null`.
- Actions: `blaster` (hold and release), `nova`, `gift`. Suggested keys: right mouse or F, Q, G. On touch: one large button for each.
- FX: `fx.bolt(from, to, color)` or a pooled tracer kind `nova`; `fx.lance(a, b, power)`; `fx.chain(points)`; `fx.novaOn(bool)` (screen edge glow, speed lines);
  `fx.beam(id, from, to, {radius, color, power})`, `fx.beamOff(id)` for the siphon and the four city beams; `fx.core(id, pos, kind)`, `fx.coreOff(id)`.
- Models: `hive` (carrier, parts `bay_1..n`, `engine_1..n`), `siphon` (parts `heart`, `anchor_1..3`, `ring`), a `railgun` part on `destroyer`.
- World (done): `world.power({x, z, radius, inside, outside})` draws a front of light or dark around a world position (`inside: 1, outside: 0` and a shrinking radius: the dark closes in); `world.power()` puts all lights on. `world.relight({x, z}, seconds)` brings them back in a wave. Visible at dusk, in the storm and at night.
- Sound names: `bolt, charge, lance, nova, novaend, chain, core, alarm, count, cityhit, relight, beam`. Music moods: add `threat`, `nova`, `finale`, `saved`.
- Menus: the map shows each city lit, damaged or dark, and the people safe so far. The debrief leads with people safe, then score. New page `ending`.
- Saved: `store.progress.cities {id: integrity}`.
