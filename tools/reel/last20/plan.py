# The reel's timeline in beats of the game's music (116 a minute), the countdown and the few words. python3 plan.py prints it.
import os
B = 60 / 116; FPS = 30; SIZE = (1080, 1920)
ORDER = [('opera', 2), ('bridge', 2), ('eureka', 1.5), ('mcg', 1.5), ('gate', 2), ('pyramid', 2), ('liberty', 1.5), ('brooklyn', 1.5), ('street', 2), ('meet', 4), ('guns', 3), ('whole', 3), ('hit', 4), ('boom', 6), ('far', 4), ('score', 4), ('story', 4.5), ('end', 4.5)]
T = {}; b = 0
for n, k in ORDER: T[n] = (round(b * B * FPS), round((b + k) * B * FPS)); b += k
TOTAL = T['end'][1]; SECS = TOTAL / FPS; at = lambda n, k=0: T[n][0] + (T[n][1] - T[n][0]) * k
BOOM = round(at('boom', .28)); SLOW = T['meet'][0]                      # the picture the jet explodes in; where the slow part begins
NAMES = dict(opera='Sydney', bridge='Sydney', eureka='Melbourne', mcg='Melbourne', gate='San Francisco', pyramid='San Francisco', liberty='New York', brooklyn='New York', street='New York')
SAY = [('meet', .42, 'guns', 0, 'This was waiting for me'), ('guns', .06, 'whole', .9, 'My guns do nothing')]
SCORE, FRIEND = 48250, 52900
# seconds left on the clock at a picture: it races through the cities and crawls at the end
KEYS = [(0, 20), (SLOW, 6), (T['guns'][0], 4.1), (T['hit'][0], 1.9), (at('hit', .38), 1.0), (T['boom'][0], .42), (BOOM, 0)]
def left(i):
    for (a, x), (b, y) in zip(KEYS, KEYS[1:]):
        if i <= b: return x + (y - x) * (i - a) / (b - a)
    return 0.
if __name__ == '__main__':
    print(TOTAL, 'pictures', round(SECS, 2), 's'); [print(n.ljust(9), *T[n], round((T[n][1] - T[n][0]) / FPS, 2), 's') for n in T]
