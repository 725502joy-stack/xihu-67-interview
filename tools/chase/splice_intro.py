import json
import pathlib
import re
import sys

import numpy as np
from scipy.io import wavfile

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
SR = 44100


def main():
    mid_path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "tools" / "chase" / "_out" / "switch.wav"
    main_js = ROOT / "js" / "main.js"
    src = main_js.read_text(encoding="utf8")
    m = re.search(r"const GTA = \{ dur: ([\d.]+), boom: ([\d.]+), end: ([\d.]+),", src)
    dur, boom, end = map(float, m.groups())
    wav = ROOT / "assets" / "sfx" / "gta_intro.wav"
    sr, y = wavfile.read(wav)
    assert sr == SR
    a, b = int(round(dur * SR)), int(round(boom * SR))
    assert abs(len(y) - end * SR) < 2, (len(y) / SR, end)
    sr, mid = wavfile.read(mid_path)
    assert sr == SR and mid.ndim == 2
    out = np.concatenate([y[:a], mid.astype(y.dtype), y[b:]])
    wavfile.write(wav, SR, out)
    nb, ne = (a + len(mid)) / SR, len(out) / SR
    src = src.replace(m.group(0), f"const GTA = {{ dur: {dur}, boom: {round(nb, 4)}, end: {round(ne, 4)},")
    main_js.write_text(src, encoding="utf8")
    print(json.dumps({"dur": dur, "mid": round(len(mid) / SR, 4), "boom": round(nb, 4), "end": round(ne, 4)}))


if __name__ == "__main__":
    main()
