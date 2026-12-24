# Vehicle models

Every vehicle is built from code, headless, with Blender's Python module. Nothing is downloaded.

    python3.13 -m venv /opt/bl && /opt/bl/bin/pip install bpy numpy pillow scipy scikit-image
    cd tools/blender/aircraft
    WORK=/tmp/models-work /opt/bl/bin/python sb3d.py          # build, bake, paint, write the GLB, render a preview
    ... sb3d.py clay                                          # shape only, fast
    ... sb3d.py paint                                         # repaint the last build
    ... sb3d.py final                                         # also save blend/aircraft/sb3d.blend
    ... small.py missile|sam|meteor [mode]                    # the small ones share a file
    add `norender` to skip the preview; TEX=1024 AO=16 for a quick draft; V=012 picks preview cameras

| file | what |
|---|---|
| `kit.py` | surfaces, cutters, UV packing, per-texel position maps, occlusion, drawing boards, compact GLB writer |
| `paint.py`, `enemy.py` | paint for the SB-3D and for the enemy fleet (one design family) |
| `sb3d*.py`, `cockpit.py` | the player's aircraft and the pilot's view |
| `fleet_geo.py`, `fleet.py`, `fleet_paint.py` | the hangar's other five jets: building blocks, shapes, colours. `python fleet.py wagtail all norender`, about 90 s |
| `pits.py` | their cockpits, made from `cockpit.py` with other frames, screens and colours |
| `wasp viper hive anvil destroyer obsidian siphon small serpent manta` | the enemy; `serpent` holds a head, one ring and one tail, the game puts the body together |
| `coverage.py` | how much of the pilot's default view stays clear (target 70 %) |

Symmetric parts are modelled once and mirrored with shared texels. Textures are painted from each texel's real position,
so panel lines run unbroken from part to part and dirt follows the air. Moving parts sit on their hinge line and carry
the hinge direction in `userData.axis`; `src/game/models.js` turns them. Look at results in the game's own light with
`test/models.html` (parameters are listed at the top of that file).
