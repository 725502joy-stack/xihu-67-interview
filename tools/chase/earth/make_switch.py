import json, math, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import esp

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent / "_out"
FPS = 60
GA = float(sys.argv[1]) if len(sys.argv) > 1 else 100.0
GB = float(sys.argv[2]) if len(sys.argv) > 2 else 25.0
WQ = (24.15567, 120.67935, GA)
XH = (23.96796, 120.48721, GB)
R = 6371000.0


def bearing(a, b):
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1])
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return math.degrees(math.atan2(y, x)) % 360


BRG = bearing(WQ, XH)
HIGH = 9000.0

S0 = dict(dist=165, tilt=55, head=125)
S1 = dict(dist=650, tilt=22, head=170)
S2 = dict(dist=2600, tilt=4, head=210)
S3 = dict(dist=HIGH, tilt=0, head=BRG)
D2 = dict(dist=2600, tilt=4, head=300)
D1 = dict(dist=650, tilt=22, head=324)
SF = dict(dist=175, tilt=60, head=334)

MOVE, PMOVE, NPAN = 0.2, 0.2, 4
SHAKE, REST, PSHAKE, PREST = 0.26, 0.16, 0.24, 0.14
plan = []
cuts = []
t = 0.7
plan.append(("hold", 0, t, WQ, S0, WQ, dict(S0, dist=150)))
cur = dict(S0, dist=150)


def lerp_ll(a, b, u):
    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u)


def step(kind, a, sa, b, sb, mv, sh, rest, amp):
    global t
    plan.append((kind, t, t + mv, a, sa, b, sb))
    cuts.append(dict(kind=kind, t0=round(t, 4), t1=round(t + mv, 4), shake=sh, amp=amp))
    t += mv
    e = t + sh + rest
    plan.append(("hold", t, e, b, sb, b, sb))
    t = e


for nxt in (S1, S2, S3):
    step("up", WQ, cur, WQ, nxt, MOVE, SHAKE, REST, 1.0)
    cur = nxt
for k in range(NPAN):
    a, b = lerp_ll(WQ, XH, k / NPAN), lerp_ll(WQ, XH, (k + 1) / NPAN)
    step("pan", a, S3, b, S3, PMOVE, PSHAKE, PREST, 0.8)
for nxt in (D2, D1):
    step("down", XH, cur, XH, nxt, MOVE, SHAKE, REST, 1.0)
    cur = nxt
plan.append(("down", t, t + 0.26, XH, cur, XH, SF))
cuts.append(dict(kind="down", t0=round(t, 4), t1=round(t + 0.26, 4), shake=0.42, amp=1.5))
t += 0.26
LAND = t
END = LAND + 1.7
plan.append(("hold", t, END, XH, SF, XH, dict(SF, dist=163)))


def ease(u):
    return u ** 1.8


def ease_soft(u):
    return u * u * (3 - 2 * u)


def angle_lerp(a, b, u):
    d = (b - a + 540) % 360 - 180
    return a + d * u


def cam(target, st):
    lat, lon, g = target
    tilt, head, d = math.radians(st["tilt"]), st["head"], st["dist"]
    h = d * math.sin(tilt)
    v = d * math.cos(tilt)
    hb = math.radians(head)
    dn, de = -h * math.cos(hb), -h * math.sin(hb)
    return dict(lat=lat + dn / 110574, lon=lon + de / (111320 * math.cos(math.radians(lat))), alt=g + v, pan=head % 360, tilt=st["tilt"])


def state_at(tt):
    for kind, t0, t1, a, sa, b, sb in plan:
        if t0 <= tt < t1 or (tt >= t1 and (kind, t0, t1) == plan[-1][:3]):
            u = min(1.0, (tt - t0) / (t1 - t0))
            e = ease_soft(u) if kind == "hold" else ease(u)
            tgt = lerp_ll(a, b, e)
            st = dict(dist=math.exp(math.log(sa["dist"]) + (math.log(sb["dist"]) - math.log(sa["dist"])) * e),
                      tilt=sa["tilt"] + (sb["tilt"] - sa["tilt"]) * e,
                      head=angle_lerp(sa["head"], sb["head"], e))
            return tgt, st
    raise ValueError(tt)


def frame(tt):
    return cam(*state_at(tt))


n = int(round(END * FPS))
frames = [frame(i / FPS) for i in range(n + 1)]
esp.write(HERE / "switch.esp", "wuquan-xihu-switch", frames, fps=FPS)
OUT.mkdir(exist_ok=True)
cues = dict(fps=FPS, dur=round(n / FPS, 4), land=round(LAND, 4), bearing=round(BRG, 2),
            cuts=cuts,
            alt=[round(f["alt"], 1) for f in frames[::2]])
(OUT / "switch_cues.json").write_text(json.dumps(cues), encoding="utf8")
print(f"{n + 1} frames @ {FPS}fps, {n / FPS:.2f}s, land {LAND:.2f}s, bearing {BRG:.1f}")
