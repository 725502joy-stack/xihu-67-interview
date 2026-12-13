import json
import math
import pathlib
import random
import subprocess
import sys

import cv2
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
W, H, FPS = 1920, 1080, 30
OVERSCAN = 1.05
SHAKE_PX = 34
SHAKE_DEG = 1.3


def smooth(a, b, x):
    u = min(1.0, max(0.0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


def shake(cuts, t):
    dx = dy = rot = punch = 0.0
    for i, c in enumerate(cuts):
        s = c["t1"]
        if not (s <= t < s + c["shake"]):
            continue
        k = int(round((t - s) * FPS))
        env = (1 - (t - s) / c["shake"]) ** 1.5 * c["amp"]
        r = random.Random(i * 7919 + k * 31)
        sx = -1 if k % 2 else 1
        sy = 1 if r.random() < 0.6 else -1
        ax, ay = r.uniform(0.35, 1.0), r.uniform(0.2, 0.9)
        if r.random() < 0.3:
            ax, ay = ay, ax
        dx += sx * ax * env * SHAKE_PX
        dy += sy * sx * ay * env * SHAKE_PX
        rot += r.uniform(-1, 1) * env * SHAKE_DEG
        punch += 0.035 * env
    return dx, dy, rot, punch


def warp(img, dx, dy, rot, zoom):
    m = cv2.getRotationMatrix2D((W / 2, H / 2), rot, zoom)
    m[0, 2] += dx
    m[1, 2] += dy
    return cv2.warpAffine(img, m, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def main():
    cues = json.loads((HERE / "_out" / "switch_cues.json").read_text())
    plates = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else next((HERE / "_out" / "plates").glob("switch*/footage"))
    out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "assets" / "chase.mp4"
    files = sorted(plates.glob("*.jpeg"))
    src_fps = cues["fps"]
    dur, land, cuts = cues["dur"], cues["land"], cues["cuts"]
    g0 = cuts[0]["t0"]
    c0, c1 = land - 0.3, land + 0.02
    n_out = int(round(dur * FPS))
    step = src_fps // FPS

    cache = {}

    def src(i):
        i = min(len(files) - 1, max(0, i))
        if i not in cache:
            if len(cache) > 6:
                cache.pop(min(cache))
            cache[i] = cv2.imread(str(files[i])).astype(np.float32)
        return cache[i]

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) / math.sqrt(2)
    vig = (1 - 0.42 * np.clip(r, 0, 1) ** 2.2)[..., None]

    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS),
                           "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p",
                           "-movflags", "+faststart", "-an", str(out)], stdin=subprocess.PIPE)
    prev = (0.0, 0.0, 0.0, 0.0)
    for j in range(n_out):
        t = j / FPS
        i = j * step
        base = (src(i - 1) + 2 * src(i) + src(i + 1)) / 4
        dx, dy, rot, punch = shake(cuts, t)
        z = OVERSCAN + punch
        img = warp(base, dx, dy, rot, z)
        if abs(dx - prev[0]) + abs(dy - prev[1]) > 2:
            mid = warp(base, (dx + prev[0]) / 2, (dy + prev[1]) / 2, (rot + prev[2]) / 2, OVERSCAN + (punch + prev[3]) / 2)
            img = img * 0.7 + mid * 0.3
        prev = (dx, dy, rot, punch)

        if t < g0:
            sat = 1.08
        elif t < g0 + 0.18:
            sat = 1 - smooth(g0, g0 + 0.18, t)
        elif t < c0:
            sat = 0.0
        else:
            sat = 1.08 * smooth(c0, c1, t)
        gray = img[..., 0:1] * 0.114 + img[..., 1:2] * 0.587 + img[..., 2:3] * 0.299
        img = gray + (img - gray) * sat
        con = 1.0 + 0.2 * (1 - sat / 1.08)
        img = (img - 118) * con + 118
        flash = 0.0
        if t >= g0:
            flash += 0.32 * math.exp(-(t - g0) * 9)
        if t >= land - 0.02:
            flash += 0.26 * math.exp(-max(0, t - land) * 7)
        for c in cuts[:-1]:
            if t >= c["t1"]:
                flash += 0.06 * c["amp"] * math.exp(-(t - c["t1"]) * 30)
        img = img + flash * 255
        img = img * vig
        fade = 1 - smooth(dur - 0.24, dur - 0.04, t)
        img = img * fade
        ff.stdin.write(np.clip(img, 0, 255).astype(np.uint8).tobytes())
    ff.stdin.close()
    ff.wait()
    print(out, f"{n_out} frames, {n_out / FPS:.3f}s")


if __name__ == "__main__":
    main()
