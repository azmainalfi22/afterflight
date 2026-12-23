"""How much of the pilot's default view stays clear: projects the cockpit's solid parts onto the screen."""
from kit import *
M = Model.load('cockpit')
for fov in (60, 70):
    W, H = 960, 540; f = H / 2 / math.tan(math.radians(fov / 2)); im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); X = M.data['pos']; X = np.concatenate([X] + [X[np.isin(M.data['pid'], [i for i, p in enumerate(M.sk[1]) if p.mir])] * [-1, 1, 1]])
    for t in X:
        if (t[:, 1] < .06).any(): continue
        d.polygon([(W / 2 + v[0] / v[1] * f, H / 2 - v[2] / v[1] * f) for v in t], fill=255)
    print('fov', fov, 'clear', round(100 - np.asarray(im).mean() / 2.55, 1), '%')
