import json, copy, pathlib
TEMPLATE = json.loads((pathlib.Path(__file__).parent / "template.esp").read_text(encoding="utf8"))
ALT_MIN, ALT_MAX = -500, 65117481

def find(node, typ):
    if isinstance(node, dict):
        if node.get("type") == typ: return node
        for v in node.values():
            r = find(v, typ)
            if r: return r
    elif isinstance(node, list):
        for v in node:
            r = find(v, typ)
            if r: return r

def write(path, name, frames, fps=30, raw=None):
    d = copy.deepcopy(TEMPLATE)
    n = len(frames) - 1
    d["settings"].update(name=name, frameRate=fps, duration=n)
    d["scenes"][0]["duration"] = n
    d["playbackManager"]["range"]["end"] = n
    def kf(typ, vals):
        a = find(d, typ); a["keyframes"] = [{"time": i / n, "value": v} for i, v in enumerate(vals)]; a["inTimeline"] = True
    kf("longitude", [(f["lon"] + 180) / 360 for f in frames])
    kf("latitude", [(f["lat"] + 90) / 180 for f in frames])
    kf("altitude", [(f["alt"] - ALT_MIN) / (ALT_MAX - ALT_MIN) for f in frames])
    kf("rotationX", [(f["pan"] % 360) / 360 for f in frames])
    kf("rotationY", [f["tilt"] / 180 for f in frames])
    for typ, vals in (raw or {}).items(): kf(typ, vals)
    pathlib.Path(path).write_text(json.dumps(d), encoding="utf8")
