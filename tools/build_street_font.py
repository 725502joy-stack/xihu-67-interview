"""
塗鴉牆版的英文、數字（Q1～Q11、LOADING、REC、倒數的數字……）用的字體：
Archivo（Google Fonts，SIL OFL 授權，可以放進網站），調成最窄（wdth 62）、最粗（wght 900），
像街頭海報上的大字。只留英文、數字、標點（中文還是粉圓），網站裡只有十幾 KB。
授權說明（OFL）留在字型檔裡面的 name 表（第 0、13、14 筆），照 OFL 的規定一起散布。

    python tools/build_street_font.py 路徑/Archivo[wdth,wght].ttf

原始檔：https://github.com/google/fonts/tree/main/ofl/archivo
需要：pip install fonttools brotli
"""
import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEXT = "".join(chr(c) for c in range(0x20, 0x7F))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    font = TTFont(sys.argv[1])
    font = instancer.instantiateVariableFont(font, {"wght": 900, "wdth": 62}, updateFontNames=False)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga", "tnum"]
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]   # 著作權、字體名稱、授權（OFL 要求跟著字體走）
    opts.notdef_outline = False
    s = subset.Subsetter(opts)
    s.populate(text=TEXT)
    s.subset(font)
    out = ROOT / "fonts" / "street.woff2"
    font.flavor = "woff2"
    font.save(out)
    print(out, out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
