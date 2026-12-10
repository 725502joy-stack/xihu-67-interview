import heapq
import json
import math
import pathlib
import time
import urllib.request
import xml.etree.ElementTree as ET

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE / "_osm"
LAT0, LON0 = 24.1525, 120.681
KX = math.cos(math.radians(LAT0)) * 111320
KY = 110574

ROAD_W = {"trunk": 22, "primary": 20, "secondary": 16, "tertiary": 12, "unclassified": 8,
          "residential": 8, "living_street": 6, "service": 5,
          "primary_link": 9, "secondary_link": 8, "tertiary_link": 7}
DRIVE = set(ROAD_W)

WAYPOINTS = [
    (230, -550),
    (530, 240),
    (350, 160),
    (157, 85),
    (50, 370),
    (-215, 355),
]
COST = {"primary": 1, "trunk": 1, "secondary": 1, "tertiary": 1.2, "primary_link": 1.5, "secondary_link": 1.5}
SCHOOL_WAY = 260743647


def fetch():
    CACHE.mkdir(exist_ok=True)
    i = 0
    for y in (24.141, 24.148, 24.155, 24.162):
        for x in (120.664, 120.672, 120.680, 120.688):
            p = CACHE / f"t{i}.osm"
            if not p.exists():
                url = f"https://api.openstreetmap.org/api/0.6/map?bbox={x},{y},{x + 0.008:.3f},{y + 0.007:.3f}"
                req = urllib.request.Request(url, headers={"User-Agent": "osm-map-builder/1.0"})
                p.write_bytes(urllib.request.urlopen(req, timeout=120).read())
                time.sleep(1)
            i += 1


def load():
    nodes, ways, rels = {}, {}, {}
    for f in sorted(CACHE.glob("*.osm")):
        r = ET.parse(f).getroot()
        for n in r.iter("node"):
            la, lo = float(n.get("lat")), float(n.get("lon"))
            nodes[int(n.get("id"))] = ((lo - LON0) * KX, (la - LAT0) * KY)
        for w in r.iter("way"):
            ways[int(w.get("id"))] = ([int(nd.get("ref")) for nd in w.iter("nd")], {t.get("k"): t.get("v") for t in w.iter("tag")})
        for re in r.iter("relation"):
            rels[int(re.get("id"))] = ([(m.get("type"), int(m.get("ref")), m.get("role")) for m in re.iter("member")],
                                       {t.get("k"): t.get("v") for t in re.iter("tag")})
    return nodes, ways, rels


def pts(nodes, ids):
    return [nodes[n] for n in ids if n in nodes]


def rnd(p):
    return [round(p[0], 1), round(p[1], 1)]


def area(poly):
    return sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(len(poly))) / 2


def rings(ways, nodes, ids):
    segs = [list(ways[i][0]) for i in ids if i in ways]
    out = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for k, s in enumerate(segs):
                if s[0] == cur[-1]: cur += s[1:]
                elif s[-1] == cur[-1]: cur += s[::-1][1:]
                elif s[-1] == cur[0]: cur = s[:-1] + cur
                elif s[0] == cur[0]: cur = s[::-1][:-1] + cur
                else: continue
                segs.pop(k)
                changed = True
                break
        p = pts(nodes, cur)
        if cur[0] == cur[-1] and len(p) > 3:
            out.append(p)
    return out


def route(nodes, ways):
    adj = {}
    for wid, (ids, t) in ways.items():
        c = t.get("highway")
        if c not in DRIVE or t.get("access") == "private":
            continue
        k = COST.get(c, 6)
        for a, b in zip(ids, ids[1:]):
            if a not in nodes or b not in nodes:
                continue
            d = math.dist(nodes[a], nodes[b]) * k
            adj.setdefault(a, []).append((b, d, k))
            adj.setdefault(b, []).append((a, d, k))
    big = [n for n in adj if any(e[2] <= 1.2 for e in adj[n])]
    near = lambda x, y: min(big, key=lambda n: math.dist(nodes[n], (x, y)))
    stops = [near(x, y) for x, y in WAYPOINTS]
    path = [stops[0]]
    for a, b in zip(stops, stops[1:]):
        dist, back, q = {a: 0}, {}, [(0, a)]
        while q:
            d, u = heapq.heappop(q)
            if u == b:
                break
            if d > dist.get(u, 1e18):
                continue
            for v, w, _ in adj[u]:
                if d + w < dist.get(v, 1e18):
                    dist[v] = d + w
                    back[v] = u
                    heapq.heappush(q, (d + w, v))
        seg = [b]
        while seg[-1] != a:
            seg.append(back[seg[-1]])
        path += seg[::-1][1:]
    return [nodes[n] for n in path]


def main():
    fetch()
    nodes, ways, rels = load()
    out = {"origin": [LAT0, LON0], "buildings": [], "roads": [], "parks": [], "water": [], "labels": []}
    for wid, (ids, t) in ways.items():
        p = pts(nodes, ids)
        if "building" in t and len(p) > 3 and ids[0] == ids[-1]:
            lv = t.get("building:levels")
            try:
                lv = float(lv)
            except (TypeError, ValueError):
                lv = 2 + (wid * 2654435761 % 4)
            h = float(t["height"]) if t.get("height", "").replace(".", "").isdigit() else lv * 3.3
            out["buildings"].append({"p": [rnd(q) for q in p[:-1]], "h": round(max(3, h), 1), "id": wid,
                                     "s": 1 if wid == SCHOOL_WAY else 0})
        elif t.get("highway") in DRIVE and len(p) > 1:
            out["roads"].append({"p": [rnd(q) for q in p], "w": ROAD_W[t["highway"]], "c": t["highway"],
                                 "n": t.get("name", "")})
        elif (t.get("leisure") in ("park", "pitch", "track", "garden") or t.get("landuse") in ("grass", "park")) and len(p) > 3:
            out["parks"].append([rnd(q) for q in p])
        elif t.get("natural") == "water" and len(p) > 3:
            out["water"].append([rnd(q) for q in p])
        if wid == SCHOOL_WAY:
            out["school"] = [rnd(q) for q in p]
    for rid, (mem, t) in rels.items():
        if t.get("type") != "multipolygon":
            continue
        outer = [r for ty, r, role in mem if ty == "way" and role in ("outer", "")]
        for ring in rings(ways, nodes, outer):
            if t.get("natural") == "water":
                out["water"].append([rnd(q) for q in ring])
            elif t.get("leisure") == "park" or t.get("landuse") in ("grass", "park"):
                out["parks"].append([rnd(q) for q in ring])
            elif "building" in t:
                out["buildings"].append({"p": [rnd(q) for q in ring], "h": 12, "id": rid, "s": 0})
    out["route"] = [rnd(q) for q in route(nodes, ways)]
    L = sum(math.dist(a, b) for a, b in zip(out["route"], out["route"][1:]))
    (HERE / "city.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"建築 {len(out['buildings'])}、道路 {len(out['roads'])}、公園 {len(out['parks'])}、水 {len(out['water'])}，路線 {len(out['route'])} 點 {L:.0f} m")


if __name__ == "__main__":
    main()
