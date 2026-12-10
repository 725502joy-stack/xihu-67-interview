import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEXT = "JOYSTUDIO"


def main():
    if len(sys.argv) < 2:
        print("usage: python tools/build_joystudio_font.py <Archivo[wdth,wght].ttf>")
        sys.exit(1)
    font = TTFont(sys.argv[1])
    font = instancer.instantiateVariableFont(font, {"wght": 900, "wdth": 125}, updateFontNames=False)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga"]
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opts.notdef_outline = False
    s = subset.Subsetter(opts)
    s.populate(text=TEXT)
    s.subset(font)
    out = ROOT / "fonts" / "joystudio.woff2"
    font.flavor = "woff2"
    font.save(out)
    print(out, out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
