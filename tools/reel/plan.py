# The film's timeline in beats of the game's music (116 a minute)
B = 60 / 116; FPS = 30
ORDER = [('old', 8), ('opera', 10), ('bridge', 4), ('melbourne', 6), ('gate', 6), ('pyramid', 4), ('liberty', 6), ('brooklyn', 4), ('empire', 6), ('cockpit', 6), ('nova', 6), ('end', 10)]
T = {}; b = 0
for n, k in ORDER: T[n] = (round(b * B * FPS), round((b + k) * B * FPS)); b += k      # first and last picture
TOTAL = T['end'][1]; SECS = TOTAL / FPS
