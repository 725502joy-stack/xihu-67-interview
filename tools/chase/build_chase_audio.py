import json
import pathlib

import numpy as np
import pyloudnorm as pyln
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

HERE = pathlib.Path(__file__).resolve().parent
SR = 44100
TARGET_LUFS = -18.0
rng = np.random.default_rng(67)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "bandpass", fs=SR, output="sos"), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "lowpass", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "highpass", fs=SR, output="sos"), x)


def osc(freq):
    return 2 * np.pi * np.cumsum(freq) / SR


def smooth(x, sec):
    n = max(1, int(sec * SR))
    k = np.ones(n) / n
    return np.convolve(np.pad(x, (n, n), mode="edge"), k, mode="same")[n:-n]


def env_follow(t, rows, col):
    return np.interp(t, rows[:, 0], rows[:, col])


def main():
    cues = json.loads((HERE / "_out" / "cues.json").read_text())
    rows = np.array(cues["rows"], float)
    DUR, IMPACT, CRASH_T, cuts = cues["DUR"], cues["IMPACT"], cues["CRASH_T"], cues["cuts"]
    N = int(round(DUR * SR))
    t = np.arange(N) / SR
    shot = np.interp(t, rows[:, 0], rows[:, 1])
    v = env_follow(t, rows, 2)
    slip = np.abs(env_follow(t, rows, 3))
    dcam = env_follow(t, rows, 4)
    dcop = [env_follow(t, rows, 5 + k) for k in range(3)]
    near_cut = np.zeros(N, bool)
    for c in cuts[1:]:
        near_cut |= np.abs(t - c) < 0.03

    def radial(d):
        r = np.gradient(smooth(d, 0.03)) * SR
        r[near_cut] = 0
        return np.clip(smooth(r, 0.05), -70, 70)

    def doppler(d):
        return 343 / (343 + radial(d))

    def dist_gain(d, ref):
        return ref / np.maximum(d, ref)

    L = np.zeros(N)
    R = np.zeros(N)

    def add(x, pan=0.0, g=1.0):
        nonlocal L, R
        L += x * g * np.sqrt(0.5 * (1 - pan))
        R += x * g * np.sqrt(0.5 * (1 + pan))

    rpm = 38 + 1.9 * smooth(v, 0.08)
    rpm *= 1 + 0.35 * smooth(np.clip(slip - 0.2, 0, 1), 0.15)
    f = rpm * doppler(dcam)
    ph = osc(f)
    eng = np.zeros(N)
    for h, a in [(1, 1), (2, 0.7), (3, 0.55), (4, 0.3), (5, 0.25), (6, 0.12), (8, 0.08)]:
        eng += a * np.sin(h * ph + h * 0.7)
    eng *= 1 + 0.45 * np.sin(ph * 0.5)
    eng = np.tanh(eng * 1.6)
    eng += 0.35 * bp(rng.standard_normal(N), 200, 1400) * (smooth(v, 0.1) / 60)
    eng = lp(eng, 3200)
    g_eng = dist_gain(dcam, 10) * 0.9
    add(eng, 0.0, g_eng)

    wanted = np.where(t < 6.35, 0, 1)
    for k, (pan, phs, base) in enumerate([(-0.45, 0.0, 1.0), (0.4, 1.3, 0.97), (0.05, 2.1, 1.03)]):
        d = dcop[k]
        visible = d < 900
        d = np.where(visible, d, 300)
        wail = 650 + 600 * (0.5 - 0.5 * np.cos(2 * np.pi * t / 3.1 + phs))
        yelp = 700 + 560 * (0.5 - 0.5 * np.cos(2 * np.pi * t / 0.36 + phs))
        mix = smooth(wanted.astype(float), 0.4)
        fq = (wail * (1 - mix) + yelp * mix) * base * doppler(d)
        p = osc(fq)
        s = np.sin(p) + 0.35 * np.sin(2 * p) + 0.2 * np.sin(3 * p) + 0.1 * np.sign(np.sin(p))
        s = np.tanh(s * 1.3)
        gain = dist_gain(d, 22) * 0.38 * smooth(visible.astype(float), 0.2)
        far = smooth(np.clip((d - 60) / 150, 0, 1), 0.1)
        s = s * (1 - far) + lp(s, 1800) * far
        add(s, pan, gain)

    sq = smooth(np.clip((slip - 0.15) / 0.5, 0, 1), 0.04) * np.clip(v / 45, 0.4, 1.3)
    ftone = 1250 + 180 * smooth(rng.standard_normal(N), 0.02) * 6 + 90 * np.sin(2 * np.pi * 7.3 * t)
    pt = osc(ftone * doppler(dcam))
    tire = 0.55 * np.sin(pt) + 0.25 * np.sin(2.01 * pt) + 0.12 * np.sin(3.03 * pt)
    tire *= 0.6 + 0.4 * smooth(np.abs(rng.standard_normal(N)), 0.006)
    tire += 0.6 * bp(rng.standard_normal(N), 900, 3600)
    add(tire, 0.1, sq * dist_gain(dcam, 10) * 0.55)

    follow = np.isin(np.round(shot), [1, 3, 4]).astype(float)
    wind = bp(rng.standard_normal(N), 90, 700) + 0.3 * bp(rng.standard_normal(N), 800, 3000)
    add(wind, -0.1, smooth(follow, 0.03) * np.clip(v / 60, 0, 1.3) * 0.1)
    city = lp(rng.standard_normal(N), 300) * 0.5
    add(city, 0, smooth((np.round(shot) == 0).astype(float), 0.2) * 0.15)

    for c in cuts[1:]:
        i0 = int(c * SR)
        n = int(1.2 * SR)
        tt = np.arange(n) / SR
        fq = 30 + 45 * np.exp(-tt * 9)
        hit = np.sin(osc(fq)) * np.exp(-tt * 3.2)
        hit += 0.5 * lp(rng.standard_normal(n), 180) * np.exp(-tt * 14)
        hit += 0.3 * hp(rng.standard_normal(n), 3000) * np.exp(-tt * 60)
        hit = np.tanh(hit * 1.4)
        m = min(n, N - i0)
        add(np.pad(hit[:m], (i0, N - i0 - m)), 0, 0.55)

    i0 = int(CRASH_T * SR)
    n = int(2.0 * SR)
    tt = np.arange(n) / SR
    crash = 1.4 * hp(rng.standard_normal(n), 500) * np.exp(-tt * 9)
    for fq, dec in [(212, 3.5), (347, 4), (533, 5), (811, 6), (1243, 7), (1876, 9), (2650, 11)]:
        crash += 0.32 * np.sin(2 * np.pi * fq * tt * (1 + 0.004 * np.sin(tt * 31))) * np.exp(-tt * dec)
    crash += 1.1 * np.sin(osc(55 + 40 * np.exp(-tt * 12))) * np.exp(-tt * 6)
    for j in range(40):
        at = 0.02 + rng.random() * 0.7
        k0 = int(at * SR)
        fq = 2800 + rng.random() * 4500
        ln = int(0.06 * SR)
        ping = np.sin(2 * np.pi * fq * np.arange(ln) / SR) * np.exp(-np.arange(ln) / SR * 70) * (0.25 * np.exp(-at * 2.5))
        crash[k0:k0 + ln] += ping[: max(0, min(ln, n - k0))]
    crash = np.tanh(crash * 1.2)
    m = min(n, N - i0)
    add(np.pad(crash[:m], (i0, N - i0 - m)), -0.2, 0.75)

    fade = np.clip(t / 0.6, 0, 1) * np.clip((IMPACT - t) / 0.15, 0, 1)
    y = np.stack([L * fade, R * fade], 1)
    y = hp(y.T, 25).T
    meter = pyln.Meter(SR)
    lufs = meter.integrated_loudness(y)
    y *= 10 ** ((TARGET_LUFS - lufs) / 20)
    peak = np.abs(y).max()
    if peak > 0.9:
        y = np.tanh(y / 0.9) * 0.9
    out = HERE / "_out" / "chase.wav"
    wavfile.write(out, SR, np.clip(np.round(y * 32767), -32768, 32767).astype(np.int16))
    print(f"chase.wav {N / SR:.3f}s，{lufs:.1f} → {meter.integrated_loudness(y):.1f} LUFS，峰值 {20 * np.log10(np.abs(y).max()):.1f} dBFS")


if __name__ == "__main__":
    main()
