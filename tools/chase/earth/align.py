import json, math, sys
from PIL import Image, ImageDraw
import overlay
city = json.load(open('../city.json', encoding='utf8'))
cams = json.load(open('../_out/earth_cams.json'))['frames']
DY = float(sys.argv[2]) if len(sys.argv) > 2 else 0
DH = float(sys.argv[3]) if len(sys.argv) > 3 else 0
def cam_for(i, dx=0, dy=0, dh=0):
    c = cams[i]; f = 540 / math.tan(math.radians(c['fov'] / 2))
    return (c['x'] + dx, c['y'] + dy, c['h'] + dh, c['pan'], c['tilt'], f, 960, 540)
frames = [int(v) for v in sys.argv[1].split(',')]
tiles = []
for i in frames:
    img = Image.open(f'../_out/plates/chase/footage/chase_{i:03d}.jpeg').convert('RGB')
    cam = cam_for(i, 0, DY, DH)
    overlay.draw(img, cam)
    d = ImageDraw.Draw(img)
    pp = [overlay.proj(cam, x, y) for x, y in city['route']]
    for a, b in zip(pp, pp[1:]):
        if a and b: d.line([a, b], fill=(0, 255, 0), width=5)
    d.text((20, 20), str(i), fill=(255, 255, 0))
    tiles.append(img.resize((960, 540)))
S = Image.new('RGB', (1920, 540 * ((len(tiles) + 1) // 2)))
for k, t in enumerate(tiles): S.paste(t, ((k % 2) * 960, (k // 2) * 540))
S.save('align.jpg')
