# Filming the game

Everything here films the real game picture by picture, so a slow computer still gives a smooth film. Work in a folder outside the repository: the pictures take a lot of room.

```bash
R=<repo>/tools/reel
node $R/film.cjs $R/shots.js fin opera 1080 1920 medium still 1,3.4      # look first: single moments
node $R/film.cjs $R/shots.js fin opera 1080 1920 medium film 30          # then film: fin/opera/0000.jpg ...
node $R/cards.cjs 1080 1920 cards                                        # captions and the logo, as transparent pictures
SIZE=1080x1920 python3 $R/comp.py film.mp4                               # cuts it all together, no sound
SIZE=1080x1920 python3 $R/comp.py look.png 0 0 60,150,300                # or only some moments, on one sheet
```

- `shots.js`: each shot is a city, a line the jet flies along and a camera. Any size works. The cameras were set for 16:9: look at stills first when filming upright, and move the camera where a landmark leaves the picture.
- `views.js`: fixed points of view, for finding places.
- `page.js`: what flies the jet and holds the camera inside the game.
- `old.cjs`: films the original 2D game (`classic/`) into a folder: `node $R/old.cjs oldg 4.2`.
- `plan.py`: the order and length of the shots, in beats of the music (116 a minute). `comp.py`, `sound.py` and `mix.py` read it.
- `sound.py`, then `mix.py`: the game's own music and sounds, as `snd/track.wav`. They need what `film` wrote for the two fight shots: copy `fin/cockpit.json` and `fin/nova.json` to `snd/`.

Joining picture and sound, at the loudness the social networks use:

```bash
ffmpeg -i film.mp4 -i snd/track.wav -c:v libx264 -b:v 10M -preset medium -pix_fmt yuv420p -af "loudnorm=I=-14:TP=-1.5:LRA=11" -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest out.mp4
```

Time: without a graphics card, a 1920x1080 picture in `medium` takes about 12 seconds with two films running at once (never more than two). `film.cjs` prints the time for a picture after the first ten. 720x1280 is much faster and good enough for a first cut.
