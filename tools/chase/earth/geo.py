import math
LAT0, LON0 = 24.1525, 120.681
KX = math.cos(math.radians(LAT0)) * 111320
KY = 110574
def to_ll(x, y): return LAT0 + y / KY, LON0 + x / KX
def to_xy(lat, lon): return (lon - LON0) * KX, (lat - LAT0) * KY
