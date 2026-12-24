# The trailer's timeline in beats of the game's music (116 a minute). KIND=wide or up
import os
B = 60 / 116; FPS = 30; KIND = os.environ.get('KIND', 'wide')
if KIND == 'wide':
    SIZE = (1920, 1080)
    ORDER = [('dark', 11), ('siphon', 5), ('storm', 6), ('serpent', 5), ('manta', 3), ('black', 1), ('jet', 5),
             ('bridge', 4), ('under', 4), ('melbourne', 3), ('pyramid', 3), ('towers', 3), ('brooklyn', 3), ('cockpit', 6), ('arcade', 4), ('magpie', 7), ('breaks', 5), ('pearls', 4), ('obsidian', 8), ('beams', 4), ('nova', 4), ('black2', 1), ('relight', 12), ('end', 13)]
    # line, second in the shot it starts in
    SAY = [('ny1', 'dark', .45), ('ny2', 'dark', 1.8), ('ny3', 'dark', 3.75), ('storm', 'storm', .75), ('street', 'serpent', .45), ('four', 'black', .3), ('mag', 'magpie', .5), ('size', 'obsidian', 1.1), ('now', 'beams', .95), ('here', 'relight', 1.35), ('left', 'relight', 3.1)]
    CAPS = [('sydney', 'under', .2, 'under', 0), ('melbourne', 'melbourne', .1, 'melbourne', 0), ('sanfrancisco', 'pyramid', .1, 'pyramid', 0), ('newyork', 'towers', .1, 'towers', 0), ('real', 'brooklyn', .1, 'brooklyn', 0), ('fly', 'cockpit', .25, 'cockpit', 0), ('modes', 'arcade', .15, 'arcade', 0), ('giants', 'breaks', .3, 'pearls', 0)]
else:
    SIZE = (1080, 1920)
    ORDER = [('siphon', 8), ('serpent', 4), ('manta', 2), ('jet', 5), ('bridge', 3), ('under', 3), ('melbourne', 2), ('pyramid', 2), ('towers', 2), ('cockpit', 4), ('arcade', 4), ('breaks', 5), ('pearls', 3), ('obsidian', 5), ('beams', 3), ('nova', 4), ('black2', 1), ('relight', 8), ('end', 10)]
    SAY = [('ny1', 'siphon', .25), ('ny2', 'siphon', 1.5), ('street', 'serpent', .15), ('four', 'jet', .1), ('size', 'obsidian', .5), ('now', 'beams', .4), ('left', 'relight', 1.6)]
    CAPS = [('sydney', 'under', .1, 'under', 0), ('melbourne', 'melbourne', .05, 'melbourne', 0), ('sanfrancisco', 'pyramid', .05, 'pyramid', 0), ('newyork', 'towers', .05, 'towers', 0), ('fly', 'cockpit', .15, 'cockpit', 0), ('modes', 'arcade', .1, 'arcade', 0), ('giants', 'breaks', .3, 'pearls', 0)]
WORDS = dict(ny1='New York.', ny2='The lights are going out.', ny3='Block by block.', storm='Something is hiding in the storm.', street='It is as long as a street.', four='Four cities. One pilot.', mag='I was told to stay on the ground. I did not!', size='Look at the size of it.', now='Comet. Now!', here='This is New York.', left='We left the lights on for you.')
CARDS = dict(sydney='Sydney', melbourne='Melbourne', sanfrancisco='San Francisco', newyork='New York', real='Four real cities', fly='Fly it yourself', modes='Arcade, story, free roam', giants='Fight giants')
T = {}; b = 0
for n, k in ORDER: T[n] = (round(b * B * FPS), round((b + k) * B * FPS)); b += k
TOTAL = T['end'][1]; SECS = TOTAL / FPS; DROP = T['bridge'][0]
if __name__ == '__main__':
    print(KIND, TOTAL, 'pictures', round(SECS, 2), 's'); [print(n.ljust(10), *T[n], round((T[n][1] - T[n][0]) / FPS, 2), 's') for n in T]
