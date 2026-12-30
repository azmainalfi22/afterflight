# The reel's timeline in beats of the game's music (116 a minute) and its captions. python3 plan.py prints it.
import os
B = 60 / 116; FPS = 30; SIZE = (1080, 1920)
ORDER = [('play', 12), ('late', 6), ('mcg', 3), ('gate', 4), ('liberty', 4), ('meet', 4), ('guns', 3), ('whole', 3), ('hit', 3), ('boom', 5), ('far', 3), ('score', 4), ('story', 5), ('end', 5)]
T = {}; b = 0
for n, k in ORDER: T[n] = (round(b * B * FPS), round((b + k) * B * FPS)); b += k
TOTAL = T['end'][1]; SECS = TOTAL / FPS; at = lambda n, k=0: T[n][0] + (T[n][1] - T[n][0]) * k
BOOM = T['boom'][0] + 26                                                 # the picture the jet explodes in
PAGE = 147                                                               # the picture of `play` in which the upgrade page opens
HUD = ('play', 'late')
# from (shot, place in it), to (shot, place in it), caption, small line above it, 1: at the top of the picture
SAY = [('play', .08, 'play', .36, 'Sydney needs a pilot', ''), ('play', .38, 'play', .6, 'Clear the wave', ''), ('play', .63, 'play', .785, 'Wave cleared', ''), ('play', .81, 'play', 1, 'Pick your upgrade', '', 1), ('late', .04, 'late', 1, 'Now it gets harder', ''),
       ('mcg', 0, 'mcg', 1, '4 real cities to save', 'Melbourne'), ('gate', 0, 'gate', 1, '4 real cities to save', 'San Francisco'), ('liberty', 0, 'liberty', 1, '4 real cities to save', 'New York'),
       ('meet', .06, 'meet', 1, 'Back to my<br>last 8 seconds', ''), ('guns', .1, 'whole', .9, 'My guns do nothing', ''), ('boom', .72, 'far', .92, 'OK, one more try', '')]
SCORE, FRIEND = 48250, 52900
# The seven fast seconds in front of it (hook.py): the clock runs from 20 to 8, the disc skips, and the boss fight takes the clock from 8 to 0, exactly when the jet explodes.
FAST = [('opera', 2, 'Sydney'), ('bridge', 2, 'Sydney'), ('eureka', 1.5, 'Melbourne'), ('mcg', 1.5, 'Melbourne'), ('gate', 2, 'San Francisco'), ('pyramid', 2, 'San Francisco'), ('liberty', 1.5, 'New York'), ('brooklyn', 1.5, 'New York')]
HOOK, SKIP = 7 * FPS, 2 * FPS; LOOK, WAIT = ('Have a look at', 'my last 20 seconds'), ('But first, see how', 'the game plays')
start = lambda i: 20 - 12 * i / HOOK                                     # seconds on the clock, in the fast part and in the boss fight
left = lambda i: max(0., 8 * (BOOM - i) / (BOOM - T['meet'][0]))
if __name__ == '__main__':
    print(TOTAL, 'pictures', round(SECS, 2), 's'); [print(n.ljust(9), *T[n], round((T[n][1] - T[n][0]) / FPS, 2), 's') for n in T]
