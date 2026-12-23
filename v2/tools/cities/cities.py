"""The four cities: where each map is centred and which tiles cover it."""
import math

WORLD = 40960.0      # metres across, same as the game's world
CITIES = {           # lat, lon of the map centre; z14 tile box with full building detail (x0, x1, y0, y1)
    'sydney':        dict(lat=-33.8560, lon=151.2150, core=(15071, 15075, 9829, 9833)),
    'melbourne':     dict(lat=-37.8220, lon=144.9640, core=(14787, 14791, 10051, 10055)),
    'sanfrancisco':  dict(lat=37.7980, lon=-122.4400, core=(2617, 2622, 6328, 6333)),
    'newyork':       dict(lat=40.7300, lon=-73.9900, core=(4822, 4826, 6155, 6161)),
}

def merc(lat, lon):
    """Web Mercator, 0..1 across the world, y down."""
    return (lon + 180) / 360, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2

def scale(city):     # metres per unit of the 0..1 Mercator square at this latitude
    return 2 * math.pi * 6378137 * math.cos(math.radians(CITIES[city]['lat']))

def outer(city, z):
    c = CITIES[city]; x, y = merc(c['lat'], c['lon']); h = WORLD / 2 / scale(city); n = 2 ** z
    return [(z, i, j) for i in range(int((x - h) * n), int((x + h) * n) + 1) for j in range(int((y - h) * n), int((y + h) * n) + 1)]

def core(city):
    a, b, c, d = CITIES[city]['core']; return [(14, i, j) for i in range(a, b + 1) for j in range(c, d + 1)]
