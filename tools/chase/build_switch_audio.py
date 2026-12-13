import json
import pathlib

import numpy as np
import pyloudnorm as pyln
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

HERE = pathlib.Path(__file__).resolve().parent
SR = 44100
TARGET_LUFS = -17.0
rng = np.random.default_rng(67)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "bandpass", fs=SR, output="sos"), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "lowpass", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "highpass", fs=SR, output="sos"), x)


def osc(freq):
    return 2 * np.pi * np.cumsum(freq) / SR


def sweep_noise(n, f0, f1, q=0.35, steps=48):
    out = np.zeros(n)
    src = rng.standard_normal(n + 2048)
    edges = np.linspace(0, n, steps + 1).astype(int)
    fr = np.geomspace(f0, f1, steps)
    xf = 512
    for k in range(steps):
        a, b = edges[k], edges[k + 1]
        lo, hi = fr[k] * (1 - q), min(fr[k] * (1 + q), SR / 2 - 100)
        seg = bp(src[max(0, a - xf):b + xf], lo, hi)
        seg = seg[(a - max(0, a - xf)):(a - max(0, a - xf)) + (b - a)]
        out[a:b] = seg
    return out


def main():
    cues = json.loads((HERE / "_out" / "switch_cues.json").read_text())
    DUR, LAND = cues["dur"], cues["land"]
    N = int(round(DUR * SR))
    t = np.arange(N) / SR
    L = np.zeros(N)
    R = np.zeros(N)

    def add(x, at, pan=0.0, g=1.0):
        i0 = int(at * SR)
        if i0 >= N:
            return
        m = min(len(x), N - i0)
        L[i0:i0 + m] += x[:m] * g * np.sqrt(0.5 * (1 - pan))
        R[i0:i0 + m] += x[:m] * g * np.sqrt(0.5 * (1 + pan))

    alt = np.array(cues["alt"], float)
    at = np.arange(len(alt)) * 2 / cues["fps"]
    a = np.interp(t, at, alt)
    hi = np.clip((np.log(a) - np.log(150)) / (np.log(9000) - np.log(150)), 0, 1)
    city = lp(rng.standard_normal(N), 260) * 0.6 + 0.12 * bp(rng.standard_normal(N), 400, 1800)
    L += city * (1 - hi) * 0.22
    R += city * (1 - hi) * 0.22
    wl, wr = bp(rng.standard_normal(N), 120, 900), bp(rng.standard_normal(N), 120, 900)
    gust = 0.7 + 0.3 * np.sin(2 * np.pi * 0.37 * t) * np.sin(2 * np.pi * 0.11 * t + 1)
    L += wl * hi * gust * 0.32
    R += wr * hi * gust * 0.32
    tone = np.sin(osc(np.full(N, 55.0))) + 0.4 * np.sin(osc(np.full(N, 82.4)))
    L += tone * hi * 0.06
    R += tone * hi * 0.06

    def thump(big=1.0):
        n = int(1.4 * SR)
        tt = np.arange(n) / SR
        fq = 38 + 70 * np.exp(-tt * 14)
        x = np.sin(osc(fq)) * np.exp(-tt * (3.4 / big))
        x += 0.45 * lp(rng.standard_normal(n), 220) * np.exp(-tt * 18)
        x += 0.25 * hp(rng.standard_normal(n), 2500) * np.exp(-tt * 70)
        return np.tanh(x * 1.5)

    def whoosh(dur, f0, f1, pre=0.0):
        n = int((dur + pre + 0.35) * SR)
        tt = np.arange(n) / SR
        x = sweep_noise(n, f0, f1)
        u = np.clip((tt) / (dur + pre), 0, 1)
        env = np.sin(np.pi * u) ** 1.6 * (u < 1) + (u >= 1) * np.exp(-(tt - dur - pre) * 18)
        env *= np.clip(tt / 0.03, 0, 1)
        return x * env

    def snap():
        n = int(0.5 * SR)
        tt = np.arange(n) / SR
        x = hp(rng.standard_normal(n), 1800) * np.exp(-tt * 45)
        x += 0.6 * np.sin(osc(1800 * np.exp(-tt * 9) + 200)) * np.exp(-tt * 22)
        return x

    def rattle(dur, amp):
        n = int((dur + 0.1) * SR)
        tt = np.arange(n) / SR
        x = np.zeros(n)
        k = 0
        while k / 30 < dur:
            i0 = int(k / 30 * SR)
            ln = int(0.03 * SR)
            hit = rng.uniform(0.4, 1.0) * (1 - k / 30 / dur) ** 1.5
            b = bp(rng.standard_normal(ln), 180, 2600) * np.exp(-np.arange(ln) / SR * 90)
            b += 0.6 * np.sin(2 * np.pi * rng.uniform(50, 90) * np.arange(ln) / SR) * np.exp(-np.arange(ln) / SR * 60)
            x[i0:i0 + ln] += b * hit
            k += 1
        return np.tanh(x * 1.4 * amp)

    def shimmer(dur):
        n = int(dur * SR)
        tt = np.arange(n) / SR
        x = np.zeros(n)
        for fq in (1320, 1760, 2217, 2637, 3520):
            x += np.sin(2 * np.pi * fq * tt * (1 + 0.002 * np.sin(tt * 23 + fq))) / 5
        env = np.clip(tt / 0.08, 0, 1) * np.exp(-tt * 3.2)
        return x * env

    first = cues["cuts"][0]
    add(snap(), first["t0"] - 0.02, 0, 0.5)
    cs = cues["cuts"]
    for i, c in enumerate(cs):
        d = c["t1"] - c["t0"]
        last = i == len(cs) - 1
        pre = 0.1
        if c["kind"] == "up":
            add(whoosh(d, 400, 5000, pre=pre), c["t0"] - pre, -0.2 + 0.2 * i, 0.7)
        elif c["kind"] == "pan":
            pan = -0.6 if i % 2 == 0 else 0.6
            add(whoosh(d, 2400, 500, pre=pre), c["t0"] - pre, pan, 0.65)
            add(whoosh(d, 1100, 300, pre=pre), c["t0"] - pre, -pan, 0.4)
        else:
            add(whoosh(d, 4500, 300, pre=pre), c["t0"] - pre, 0.2 - 0.2 * (i - 7), 0.7)
        add(thump(1.8 if last else 1.0), c["t1"] - 0.005, 0, (1.0 if last else 0.7) * min(1.2, c["amp"]))
        add(rattle(c["shake"], c["amp"]), c["t1"], 0, 0.45)
    add(shimmer(1.4), LAND - 0.12, 0, 0.18)
    add(snap(), LAND - 0.02, 0, 0.35)

    fade = np.clip(t / 0.05, 0, 1) * np.clip((DUR - t) / 0.35, 0, 1)
    y = np.stack([L * fade, R * fade], 1)
    y = hp(y.T, 28).T
    meter = pyln.Meter(SR)
    lufs = meter.integrated_loudness(y)
    y *= 10 ** ((TARGET_LUFS - lufs) / 20)
    peak = np.abs(y).max()
    if peak > 0.9:
        y = np.tanh(y / 0.9) * 0.9
    out = HERE / "_out" / "switch.wav"
    wavfile.write(out, SR, np.clip(np.round(y * 32767), -32768, 32767).astype(np.int16))
    print(f"switch.wav {N / SR:.3f}s，{lufs:.1f} → {meter.integrated_loudness(y):.1f} LUFS，峰值 {20 * np.log10(np.abs(y).max()):.1f} dBFS")


if __name__ == "__main__":
    main()
