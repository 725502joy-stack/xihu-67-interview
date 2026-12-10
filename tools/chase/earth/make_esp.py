import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import esp, geo
HERE = pathlib.Path(__file__).parent
c = json.loads((HERE.parent / "_out" / "earth_cams.json").read_text(encoding="utf8"))
G = float(sys.argv[1]) if len(sys.argv) > 1 else c["G_ALT"]
frames = []
for f in c["frames"]:
    lat, lon = geo.to_ll(f["x"], f["y"])
    frames.append(dict(lat=lat, lon=lon, alt=G + f["h"], pan=f["pan"], tilt=f["tilt"]))
fov = [(f["fov"] - 1) / 178 for f in c["frames"]]
esp.write(HERE / "chase.esp", "wuquan-chase", frames, fps=c["fps"], raw={"fov": fov})
print(len(frames), "frames, G =", G)
