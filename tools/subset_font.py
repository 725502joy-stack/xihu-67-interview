"""
把粉圓字型瘦身成只含片中用到的字。
改了文案（js/data.js 等）之後要重跑一次：

    python tools/subset_font.py 路徑/jf-openhuninn-2.1.ttf

需要：pip install fonttools brotli
"""
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES = ["index.html", "js/data.js", "js/main.js", "js/fx.js", "js/answers.js", "js/devpanel.js"]


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src_font = sys.argv[1]
    chars = set()
    for rel in SOURCES:
        chars.update((ROOT / rel).read_text(encoding="utf-8"))
    chars.update(chr(c) for c in range(0x20, 0x7F))  # 英數
    chars.update("０１２３４５６７８９％！？，。、：；「」『』（）…·")
    text = "".join(sorted(c for c in chars if c.isprintable()))
    out = ROOT / "fonts" / "huninn-subset.woff2"
    out.parent.mkdir(exist_ok=True)
    tmp = ROOT / "tools" / "_chars.txt"
    tmp.write_text(text, encoding="utf-8")
    subprocess.run([
        sys.executable, "-m", "fontTools.subset", src_font,
        f"--text-file={tmp}",
        "--flavor=woff2",
        "--layout-features=*",
        f"--output-file={out}",
    ], check=True)
    tmp.unlink()
    print(f"OK：{len(text)} 個字 → {out}（{out.stat().st_size // 1024} KB）")


if __name__ == "__main__":
    main()
