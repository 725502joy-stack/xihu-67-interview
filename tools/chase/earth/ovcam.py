import json, math, sys
from PIL import Image, ImageDraw
import overlay
city = json.load(open('../city.json', encoding='utf8'))
cams = json.load(open('../_out/earth_cams.json'))['frames']
FH = 355
def run(src, fi, out, dh=0):
    c = cams[fi]; img = Image.open(src).convert('RGB').resize((1568, 710))
    f = FH / math.tan(math.radians(c['fov'] / 2))
    cam = (c['x'], c['y'], c['h'] + dh, c['pan'], c['tilt'], f, 784, 355)
    overlay.draw(img, cam, (255, 0, 255))
    d = ImageDraw.Draw(img)
    def line(pts, col, w=3):
        pp = [overlay.proj(cam, x, y) for x, y in pts]
        for a, b in zip(pp, pp[1:]):
            if a and b: d.line([a, b], fill=col, width=w)
    line(city['route'], (0, 255, 0), 4)
    line(city['school'], (255, 255, 0), 3)
    img.save(out)
if __name__ == '__main__':
    run(sys.argv[1], int(sys.argv[2]), sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 else 0)
