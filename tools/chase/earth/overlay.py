import json, math, sys
from PIL import Image, ImageDraw
city = json.load(open('../city.json', encoding='utf8'))
def proj(cam, x, y, z=0):
    cx, cy, ch, pan, tilt, f, ox, oy = cam
    dx, dy, dz = x - cx, y - cy, z - ch
    p, t = math.radians(pan), math.radians(tilt)
    fx, fy = math.sin(p), math.cos(p); rx, ry = math.cos(p), -math.sin(p)
    F = (fx * math.sin(t), fy * math.sin(t), -math.cos(t))
    U = (fx * math.cos(t), fy * math.cos(t), math.sin(t))
    R = (rx, ry, 0)
    zc = dx * F[0] + dy * F[1] + dz * F[2]
    if zc < 1: return None
    u = (dx * R[0] + dy * R[1] + dz * R[2]) / zc; v = (dx * U[0] + dy * U[1] + dz * U[2]) / zc
    return ox + u * f, oy - v * f
def draw(img, cam, col=(255, 0, 255)):
    d = ImageDraw.Draw(img)
    for r in city['roads']:
        pts = [proj(cam, x, y) for x, y in r['p']]
        for a, b in zip(pts, pts[1:]):
            if a and b and abs(a[0]) < 5000 and abs(b[0]) < 5000 and abs(a[1]) < 5000 and abs(b[1]) < 5000:
                d.line([a, b], fill=col, width=2)
    return img
if __name__ == '__main__':
    src, out, H, pan, tilt, f = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6])
    ox, oy = float(sys.argv[7]), float(sys.argv[8])
    x0, y0 = float(sys.argv[9]), float(sys.argv[10])
    img = Image.open(src).convert('RGB')
    draw(img, (x0, y0, H, pan, tilt, f, ox, oy)).save(out)
