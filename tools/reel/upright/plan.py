# The upright reel's timeline in beats of the game's music (116 a minute)
B = 60 / 116; FPS = 30
ORDER = [('old', 6), ('opera', 10), ('bridge', 4), ('gate', 6), ('liberty', 6), ('nova', 6), ('empire', 6), ('end', 8)]
T = {}; b = 0
for n, k in ORDER: T[n] = (round(b * B * FPS), round((b + k) * B * FPS)); b += k
TOTAL = T['end'][1]; SECS = TOTAL / FPS
