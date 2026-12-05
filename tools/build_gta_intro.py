"""
成員介紹（GTA 開頭）的素材產生器：

    python tools/build_gta_intro.py "GTA V Rockstar Games logo intro.mp4" cinematicboom.mp3

會做兩件事：
1. 音效 assets/sfx/gta_intro.wav（最後面接上「JOYSTUDIO」炸出來的爆炸聲）
   原片只有 2 個 logo，我們有 5 個人：
   [開頭警車燈＋星星 + 第 1 個 logo]  +  [第 2 個 logo 滑進來那段] × 4  +  [最後消失＋燈光淡掉]
   接點都選在兩聲中間「幾乎沒聲音」的地方，再做兩件事避免聽起來斷掉：
   - 接點對在波形過零的地方（左右聲道加起來最接近 0）
   - 每一段的最後 50ms 用等功率交叉淡化，慢慢換成「原片裡接點前面那 50ms」，
     所以接點後面那一格剛好就是原片的下一格，波形是連續的，不會有斷層、不會「啪」一聲
   GTA 那段結束（已經全黑、沒聲音）之後空 BOOM_GAP 秒，接上爆炸聲：
   - 從聲音真正開始的地方剪（過零點＋2ms 淡入），畫面炸開的那一格就是聲音的第一下
   - 音量調到「最大聲的那 0.4 秒」是 BOOM_LUFS（GTA 最大聲的地方約 -21.5，這裡大聲一點當高潮）
   - 放在同一個音軌裡，畫面跟聲音用同一個時鐘，不會對不上
2. 燈光 assets/gta_lights.jpg
   警車燈光本來就是很糊的光斑，縮成 64×36 再放大幾乎看不出差別，所以直接把原片縮小當背景，
   再把畫面上的 logo、右上角的通緝星星、中間那顆星星挖掉（用周圍的顏色補滿），換成我們自己畫的。
   重複的那段在接點前 1/3 秒也會淡淡地換過去，燈光不會突然跳。
   每一格 64×36，排在 64×40 的格子裡（JPEG 是 8×8 一塊，格子對齊才不會互相滲色），一排 32 格。

需要：ffmpeg、numpy、scipy、Pillow、pyloudnorm
最後印出來的數字要抄到 js/main.js 的 GTA 常數
"""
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
W, H = 64, 36          # 每一格燈光的大小
CW, CH = 64, 40        # 每一格在大圖裡佔的位置（補到 8 的倍數）
COLS = 32
COPIES = 4             # 第 2 個 logo 那段要出現幾次（5 個人 = 第 1 個 logo + 4 次）
XF = 0.05              # 聲音交叉淡化長度（秒）
LXF = 10               # 燈光交叉淡化格數
BOOM_GAP = 0.6         # GTA 那段結束後等多久才炸（秒）
BOOM_LUFS = -18.0      # 爆炸聲最大聲的那 0.4 秒有多大聲
BOOM_LEN = 4.8         # 爆炸聲留多長（後面幾乎沒聲音了）
BOOM_FADE = 0.6        # 最後淡出多久


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def env_db(x, t0, t1, win=0.005, hop=0.001):
    """t0～t1 之間每 1ms 的音量（dB），用來找聲音真正開始的那一刻"""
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
    """s 附近 ±3ms 內，左右聲道都最接近 0 的那一格"""
    a, b = s - int(span * SR), s + int(span * SR)
    k = np.argmin(np.abs(x[a:b]).sum(1))
    return a + int(k)


def build_audio(x):
    # 第 2 段（滑進來）從 11.68 左右的「咻」開始；結尾那一下（消失）從 13.64 左右開始
    on_a = onset(x, 11.60, 11.75, -60)
    on_b = onset(x, 13.55, 13.70, -62)
    A = zero_cross(x, int((on_a - 0.015) * SR))
    B = zero_cross(x, int((on_b - 0.015) * SR))
    L = B - A
    n = int(XF * SR)
    ramp = np.linspace(0, 1, n, endpoint=False)[:, None]
    fade_in, fade_out = np.sin(ramp * np.pi / 2), np.cos(ramp * np.pi / 2)

    seg = x[A:B].copy()
    # 不是最後一次的那幾段：尾巴換成「原片接點前面」的聲音，接下一段時波形才會連續
    seg_mid = seg.copy()
    seg_mid[-n:] = seg[-n:] * fade_out + x[A - n:A] * fade_in
    parts = [x[:A]] + [seg_mid] * (COPIES - 1) + [seg, x[B:]]
    y = np.concatenate(parts)
    # 原片最後是直接切掉的，補一個 30ms 的淡出
    k = int(0.03 * SR)
    y[-k:] *= np.linspace(1, 0, k)[:, None]
    return y, A, B


def loudest(x):
    """最大聲的那 0.4 秒有多大聲（LUFS，跟人耳聽起來的大小差不多）"""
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
    """檢查每個接點：接點那一格的跳動不能比附近正常的跳動大"""
    for i in range(1, COPIES + 1):
        s = A + i * L
        d = np.abs(np.diff(y[s - 200:s + 200], axis=0)).max(1)
        jump = np.abs(y[s] - y[s - 1]).max()
        print(f"  接點 {i}: {s / SR:7.3f}s  接點跳動 {jump:.6f}  附近最大跳動 {d.max():.6f}")
        assert jump <= d.max() + 1e-9


def inpaint(img, mask, wx=1.0, iters=600):
    """把 mask 裡的格子用周圍顏色補滿（一直取上下左右的平均，像熱慢慢擴散）
    wx > 1：左右的權重比上下大，橫的鏡頭光（一條條橫線）會直接延伸過去，不會在挖掉的地方斷成一截"""
    out = img.copy()
    if not mask.any():
        return out
    p = np.pad(mask, 1)
    edge = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & ~mask   # 緊貼著挖掉區域的那一圈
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
    if 3.2 <= t < 8.85:            # 右上角的通緝星星
        m |= box(51, 63, 0, 5)
    if 8.6 <= t < 8.8:             # 飛向中間的那顆星星
        m |= box(38, 58, 0, 15)
    if 8.95 <= t < 9.92:           # 中間那顆小星星（8.8～8.95 它在一大團白光裡，縮小後幾乎看不到，挖掉反而會在光的正中間挖出一個暗洞）
        m |= box(30, 35, 16, 21)
    f = inpaint(f, m)
    m = np.zeros((H, W), bool)
    if 9.86 <= t < 13.82:          # logo
        m |= box(25, 39, 12, 24)
    if 11.68 <= t < 12.0:          # logo 左右滑動（拖出一整條模糊）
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
            u = a_t + (t - a_t - k * L_t)              # 原片的時間
            f = orig(u)
            left = b_t - u                             # 離接點還有多久
            if k < COPIES - 1 and left < LXF / FPS:    # 快接到下一段了：慢慢換成原片接點前的燈光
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
        print(__doc__)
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
