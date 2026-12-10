import json
import pathlib
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image
from scipy.io import wavfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SR = 44100
FPS = 30
W, H = 64, 36
CW, CH = 64, 40
COLS = 32
COPIES = 4
XF = 0.05
LXF = 10
BOOM_GAP = 0.6
BOOM_LUFS = -14.0
BOOM_LEN = 4.8
BOOM_FADE = 0.6


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def env_db(x, t0, t1, win=0.005, hop=0.001):
    m = x.mean(1)
    out = []
    t = t0
    while t < t1:
        a = int(t * SR)
        seg = m[a:a + int(win * SR)]
        out.append((t, 20 * np.log10(np.sqrt((seg ** 2).mean()) + 1e-9)))
        t += hop
    return out


def onset(x, t0, t1, thr):
    for t, d in env_db(x, t0, t1):
        if d > thr:
            return t
    raise SystemExit(f"{t0}～{t1} 找不到聲音開頭")


def zero_cross(x, s, span=0.003):
    a, b = s - int(span * SR), s + int(span * SR)
    k = np.argmin(np.abs(x[a:b]).sum(1))
    return a + int(k)


def build_audio(x):
    on_a = onset(x, 11.60, 11.75, -60)
    on_b = onset(x, 13.55, 13.70, -62)
    A = zero_cross(x, int((on_a - 0.015) * SR))
    B = zero_cross(x, int((on_b - 0.015) * SR))
    L = B - A
    n = int(XF * SR)
    ramp = np.linspace(0, 1, n, endpoint=False)[:, None]
    fade_in, fade_out = np.sin(ramp * np.pi / 2), np.cos(ramp * np.pi / 2)

    seg = x[A:B].copy()
    seg_mid = seg.copy()
    seg_mid[-n:] = seg[-n:] * fade_out + x[A - n:A] * fade_in
    parts = [x[:A]] + [seg_mid] * (COPIES - 1) + [seg, x[B:]]
    y = np.concatenate(parts)
    k = int(0.03 * SR)
    y[-k:] *= np.linspace(1, 0, k)[:, None]
    return y, A, B


def loudest(x):
    import pyloudnorm as pyln
    meter = pyln.Meter(SR, block_size=0.4)
    w, hop = int(0.4 * SR), int(0.05 * SR)
    best = -99.0
    for a in range(0, len(x) - w, hop):
        try:
            best = max(best, meter.integrated_loudness(x[a:a + w]))
        except ValueError:
            pass
    return best


def build_boom(path, tmp):
    wav = pathlib.Path(tmp) / "boom.wav"
    ffmpeg("-i", path, "-vn", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", str(wav))
    sr, b = wavfile.read(wav)
    assert sr == SR
    b = b.astype(np.float64) / 32768
    s = zero_cross(b, max(int(0.003 * SR), int(onset(b, 0, 0.5, -50) * SR)))
    b = b[s:s + int(BOOM_LEN * SR)].copy()
    k = int(0.002 * SR)
    b[:k] *= np.linspace(0, 1, k)[:, None]
    k = int(BOOM_FADE * SR)
    b[-k:] *= (np.cos(np.linspace(0, np.pi / 2, k)) ** 2)[:, None]
    before = loudest(b)
    b *= 10 ** ((BOOM_LUFS - before) / 20)
    peak = np.abs(b).max()
    print(f"爆炸聲：從 {s / SR:.4f}s 開始剪，最大聲 {before:.1f} → {loudest(b):.1f} LUFS，峰值 {20 * np.log10(peak):.1f} dBFS")
    assert peak < 0.9
    return b


def check_seams(y, A, L):
    for i in range(1, COPIES + 1):
        s = A + i * L
        d = np.abs(np.diff(y[s - 200:s + 200], axis=0)).max(1)
        jump = np.abs(y[s] - y[s - 1]).max()
        print(f"  接點 {i}: {s / SR:7.3f}s  接點跳動 {jump:.6f}  附近最大跳動 {d.max():.6f}")
        assert jump <= d.max() + 1e-9


def inpaint(img, mask, wx=1.0, iters=600):
    out = img.copy()
    if not mask.any():
        return out
    p = np.pad(mask, 1)
    edge = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & ~mask
    out[mask] = out[edge].mean(0) if edge.any() else 0
    for _ in range(iters):
        p = np.pad(out, ((1, 1), (1, 1), (0, 0)), mode="edge")
        avg = ((p[:-2, 1:-1] + p[2:, 1:-1]) + wx * (p[1:-1, :-2] + p[1:-1, 2:])) / (2 + 2 * wx)
        out[mask] = avg[mask]
    return out


def box(c0, c1, r0, r1):
    m = np.zeros((H, W), bool)
    m[r0:r1 + 1, c0:c1 + 1] = True
    return m


def clean_frame(f, t):
    m = np.zeros((H, W), bool)
    if 3.2 <= t < 8.85:
        m |= box(51, 63, 0, 5)
    if 8.6 <= t < 8.8:
        m |= box(38, 58, 0, 15)
    if 8.95 <= t < 9.92:
        m |= box(30, 35, 16, 21)
    f = inpaint(f, m)
    m = np.zeros((H, W), bool)
    if 9.86 <= t < 13.82:
        m |= box(25, 39, 12, 24)
    if 11.68 <= t < 12.0:
        m |= box(0, W - 1, 12, 24)
    return inpaint(f, m, wx=3)


def build_lights(frames, A, B, total):
    a_t, b_t = A / SR, B / SR
    L_t = b_t - a_t
    clean = np.stack([clean_frame(f, i / FPS) for i, f in enumerate(frames)])

    def orig(t):
        i = min(len(clean) - 1, max(0, round(t * FPS)))
        return clean[i]

    out = []
    n = int(np.ceil(total / SR * FPS))
    for j in range(n):
        t = j / FPS
        if t < a_t:
            f = orig(t)
        elif t < a_t + COPIES * L_t:
            k = int((t - a_t) // L_t)
            u = a_t + (t - a_t - k * L_t)
            f = orig(u)
            left = b_t - u
            if k < COPIES - 1 and left < LXF / FPS:
                w = 1 - left / (LXF / FPS)
                w = w * w * (3 - 2 * w)
                f = f * (1 - w) + orig(a_t - left) * w
        else:
            f = orig(t - (COPIES - 1) * L_t)
        out.append(f)
    return np.stack(out)


def save_atlas(frames, path):
    rows = int(np.ceil(len(frames) / COLS))
    atlas = np.zeros((rows * CH, COLS * CW, 3), np.float64)
    for i, f in enumerate(frames):
        r, c = divmod(i, COLS)
        cell = np.pad(f, ((0, CH - H), (0, CW - W), (0, 0)), mode="edge")
        atlas[r * CH:(r + 1) * CH, c * CW:(c + 1) * CW] = cell
    img = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
    img.save(path, quality=90, subsampling=0, optimize=True)
    return rows


def main():
    if len(sys.argv) < 3:
        print("usage: python tools/build_gta_intro.py <intro.mp4> <boom.mp3> [chase.wav]")
        sys.exit(1)
    src = sys.argv[1]
    with tempfile.TemporaryDirectory() as tmp:
        wav = pathlib.Path(tmp) / "a.wav"
        raw = pathlib.Path(tmp) / "v.rgb"
        ffmpeg("-i", src, "-vn", "-ac", "2", "-ar", str(SR), "-c:a", "pcm_s16le", str(wav))
        ffmpeg("-i", src, "-an", "-vf", f"fps={FPS},scale={W}:{H}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", str(raw))
        sr, x = wavfile.read(wav)
        assert sr == SR
        x = x.astype(np.float64) / 32768
        v = np.fromfile(raw, np.uint8)
        frames = v[: v.size // (W * H * 3) * W * H * 3].reshape(-1, H, W, 3).astype(np.float64)
        boom = build_boom(sys.argv[2], tmp)

    y, A, B = build_audio(x)
    L = B - A
    print(f"A = {A / SR:.4f}s  B = {B / SR:.4f}s  一段 L = {L / SR:.4f}s  總長 {len(y) / SR:.3f}s")
    check_seams(y, A, L)
    print(f"GTA 最大聲 {loudest(y):.1f} LUFS")
    gta_len = len(y)
    if len(sys.argv) > 3:
        sr, chase = wavfile.read(sys.argv[3])
        assert sr == SR
        gap = chase.astype(np.float64) / 32768
        print(f"追車 {len(gap) / SR:.3f}s")
    else:
        gap = np.zeros((int(round(BOOM_GAP * SR)), 2))
    y = np.concatenate([y, gap, boom])
    boom_at = (gta_len + len(gap)) / SR
    out_wav = ROOT / "assets" / "sfx" / "gta_intro.wav"
    wavfile.write(out_wav, SR, np.clip(np.round(y * 32767), -32768, 32767).astype(np.int16))

    lights = build_lights(frames, A, B, gta_len)
    rows = save_atlas(lights, ROOT / "assets" / "gta_lights.jpg")
    info = {"dur": round(gta_len / SR, 4), "boom": round(boom_at, 4), "end": round(len(y) / SR, 4), "A": round(A / SR, 4), "L": round(L / SR, 4),
            "fps": FPS, "frames": len(lights), "cols": COLS, "w": W, "h": H, "cw": CW, "ch": CH, "rows": rows}
    print(json.dumps(info))


if __name__ == "__main__":
    main()
