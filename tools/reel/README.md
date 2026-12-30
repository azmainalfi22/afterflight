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

## The trailer

`trailer/` holds the cinematic trailer: 64 seconds wide (`KIND=wide`) and 40 seconds upright (`KIND=up`), with spoken radio lines, music, sound and captions. Again, work in a folder outside the repository.

```bash
T=<repo>/tools/reel/trailer
pip install kokoro-onnx soundfile numpy pillow                           # the voices: a free model that runs on this computer
python3 $T/say.py                                                        # lines/*.wav (needs kokoro-v1.0.onnx and voices-v1.0.bin in the folder)
$T/film.sh wide 1600 900 medium 30 dark siphon storm ...                 # every shot of the plan, into wide/<shot>/
$T/film.sh up 864 1536 medium 30 siphon serpent manta ...                # the same shots, framed for a phone
for k in wide up; do NODE_PATH=$(npm root -g) node $T/cards.cjs $k; KIND=$k python3 $T/comp.py $k.mp4; KIND=$k python3 $T/sound.py; KIND=$k python3 $T/mix.py; done
$T/join.sh wide.mp4 snd_wide/track.wav afterflight-trailer.mp4 12M
```

- `plan.py`: the whole edit in beats of the music: which shot, how long, who says what and when, which caption. After changing a length run `len.py`, which writes it into `shots.js`.
- `shots.js`: the shots. `W(a, b)` gives a camera one value for the wide film and one for the upright film.
- `cams.cjs`: tries several cameras in one page, to find a view.
- `sheet.py`: a contact sheet of a filmed shot. Look at every shot this way before cutting.
- `comp.py sheet.jpg 30,200,900`: single finished pictures of the film, with captions, bars and flashes.
- Film at 20 pictures a second or more, also for tests: the game never steps further than a twentieth of a second, so fewer pictures show slow motion.
- Shots with the game's display on them are filmed in two layers, the 3D picture and a transparent one with the display. `comp.py` puts them together.

## The calm upright reel

`fight/` holds the calm reel of 33 seconds. On its own it opens with a real arcade wave, flown by the test pilot, with the game's display and the upgrade page; then calm chases past landmarks, a serpent round the Empire State Building in slow motion, and the score that goes into a story. The camera is wide and far back, the horizon stays level, nothing flashes. No voices.

- `ramp` in a shot is a list of `[place in the shot, speed]`: slower or faster than life. `film` cuts up big steps so that the flight stays exact, and films slow motion without blur.
- Several shots can be filmed in one run (`gate,liberty`), which is quick for small test versions; for the real film each shot gets a page of its own.
- The two waves are filmed on a small page with many dots (`DPR=1.8`), so that the display is as large as on a phone. They need a lot of memory: film nothing else at the same time, or the page dies halfway.

```bash
L=<repo>/tools/reel/fight; export NODE_PATH=$(npm root -g) PYTHONPATH=$L SHOTS=$L/shots.js
node $L/../film.cjs $SHOTS try gate,boom 270 480 low film 6              # small test versions first, 2 seconds a picture
DPR=1.8 $L/../trailer/film.sh up 480 854 medium 30 play late
$L/../trailer/film.sh up 864 1536 medium 30 mcg gate liberty meet guns whole hit boom far
python3 $L/comp.py last.jpg; node $L/cards.cjs last.jpg                  # the last picture of the flight, then the captions and the ending with the game's own story picture
python3 $L/sound.py; python3 $L/comp.py film.mp4; $L/../trailer/join.sh film.mp4 snd/track.wav afterflight-reel.mp4 12M
```

### Seven fast seconds in front of it

`hook.py` puts seven fast seconds before the calm film (42 seconds in all): "Have a look at my last 20 seconds", a clock that runs from 20 to 8, then the disc skips (`skip.cjs`), turns back, and the calm film begins behind its hole. The boss fight takes the clock from 8 to 0. Nothing in it needs a new film of the calm part.

The fast shots (`opera` to `brooklyn`, each a second long) are not in `shots.js` any more: `git show dcbb373:tools/reel/last20/shots.js`, filmed into `up/`; its `sound.py` made `snd/fast.wav`. `FAST_FILM` is their folder, `FILM` the folder of the calm shots.

```bash
node $L/cards.cjs last.jpg; python3 $L/hook.py in; node $L/skip.cjs
python3 $L/hook.py sound; python3 $L/hook.py reel.mp4; $L/../trailer/join.sh reel.mp4 snd/reel.wav afterflight-reel-2.mp4 12M
```
