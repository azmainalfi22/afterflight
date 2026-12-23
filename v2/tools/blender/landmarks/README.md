# Landmarks

Python (3.13) builds every landmark in game metres, bakes sky visibility and floodlight into the vertices, and writes one GLB per city.

    pip install bpy numpy pillow scipy shapely embreex scikit-image
    python sydney.py                    # assets/landmarks/sydney.glb
    python sydney.py bridge opera       # and Cycles pictures into $SHOTS (names are in SHOTS at the end of each file)
    python sydney.py --blend            # and blend/landmarks/sydney.blend

`kit.py` shapes and placing, `bridge.py` parts all bridges share, `tex.py` textures, `finish.py` baking and GLB, `preview.py` Blender, `site_map.py` ground heights and the baked map.

Extra vertex data read by `src/world/landmarks.js`: `_BENT` open-sky direction (xyz) and share (w); `_GLOW` floodlight at night, square root coded, scaled by the material's `extras.glow`. Thin members are one instanced box each (`EXT_mesh_gpu_instancing`); lamps are points with `_LAMP` = radius, radiance, blink phase, share still lit by day.
