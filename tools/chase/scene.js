import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const W = 1920, H = 1080;
const EARTH = new URLSearchParams(location.search).has("earth");
const G_ALT = 104;
const city = await (await fetch("city.json")).json();
await document.fonts.load("64px Huninn", "臺中市");
await document.fonts.load("64px StreetLat", "0");

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const P3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function buildPath(raw) {
  const p = raw.map(([x, y]) => ({ x, y }));
  const q = [p[0]];
  for (const a of p) if (Math.hypot(a.x - q.at(-1).x, a.y - q.at(-1).y) > 3) q.push(a);
  const pts = [q[0]];
  for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1], b = q[i], c = q[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const d1 = { x: (b.x - a.x) / l1, y: (b.y - a.y) / l1 }, d2 = { x: (c.x - b.x) / l2, y: (c.y - b.y) / l2 };
    const turn = Math.acos(clamp(d1.x * d2.x + d1.y * d2.y, -1, 1));
    if (turn < 0.05) { pts.push(b); continue; }
    const r = Math.min(30, 0.45 * Math.min(l1, l2) / Math.tan(turn / 2));
    const cut = r * Math.tan(turn / 2);
    const s = { x: b.x - d1.x * cut, y: b.y - d1.y * cut }, e = { x: b.x + d2.x * cut, y: b.y + d2.y * cut };
    for (let k = 0; k <= 12; k++) {
      const u = k / 12, iu = 1 - u;
      pts.push({ x: iu * iu * s.x + 2 * iu * u * b.x + u * u * e.x, y: iu * iu * s.y + 2 * iu * u * b.y + u * u * e.y });
    }
  }
  pts.push(q.at(-1));
  const out = [{ ...pts[0], s: 0 }];
  let acc = 0, need = 0.5;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    let u = 0;
    while (acc + l * (1 - u) >= need && l > 0) {
      const k = u + (need - acc) / l;
      out.push({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: out.length * 0.5 });
      acc = need; u = k; acc = 0; need = 0.5;
    }
    acc += l * (1 - u);
  }
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 2)], b = out[Math.min(out.length - 1, i + 2)];
    out[i].h = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < out.length; i++) {
    const a = out[Math.max(0, i - 4)], b = out[Math.min(out.length - 1, i + 4)];
    out[i].k = angDiff(b.h, a.h) / Math.max(1, b.s - a.s);
  }
  return out;
}

const raw = city.route.slice();
for (let i = 1; i < raw.length - 1; i++) {
  if (Math.hypot(raw[i - 1][0] - raw[i + 1][0], raw[i - 1][1] - raw[i + 1][1]) < 1) { raw.splice(i, 2); i--; }
}
const [ex, ey] = raw.at(-1), [px0, py0] = raw.at(-6);
const dl = Math.hypot(ex - px0, ey - py0), dx = (ex - px0) / dl, dy = (ey - py0) / dl;
const lx = -dy, ly = dx;
raw.push([ex + dx * 10 + lx * 9, ey + dy * 10 + ly * 9], [ex + dx * 16 + lx * 26, ey + dy * 16 + ly * 26]);
const PATH = buildPath(raw);
const LEN = PATH.at(-1).s;
function at(s) {
  const f = clamp(s / 0.5, 0, PATH.length - 1.001), i = Math.floor(f), u = f - i;
  const a = PATH[i], b = PATH[i + 1];
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), h: a.h + angDiff(b.h, a.h) * u, k: lerp(a.k, b.k, u) };
}
const sNear = (x, y) => PATH.reduce((m, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(m.x - x, m.y - y) ? p : m)).s;
const school = city.school;
const crashWall = (() => {
  const p = school.slice(0, -1), A = PATH[PATH.length - 60], B = PATH.at(-1);
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], c = p[(i + 1) % p.length];
    const d1x = B.x - A.x, d1y = B.y - A.y, d2x = c[0] - a[0], d2y = c[1] - a[1];
    const den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-6) continue;
    const t1 = ((a[0] - A.x) * d2y - (a[1] - A.y) * d2x) / den, t2 = ((a[0] - A.x) * d1y - (a[1] - A.y) * d1x) / den;
    if (t2 >= 0 && t2 <= 1 && t1 >= 0 && t1 <= 1 && (!best || t1 < best.t)) best = { t: t1, x: A.x + d1x * t1, y: A.y + d1y * t1, ang: Math.atan2(d2y, d2x) };
  }
  return best;
})();
const S_J1 = sNear(530, 240), S_J2 = sNear(157, 85), S_J3 = sNear(50, 370);
const S_END = (crashWall ? sNear(crashWall.x, crashWall.y) : LEN) - 2.4;

export const DUR = 12.5;
const IMPACT = DUR - 0.02;
const SHOTS = [
  { t0: 0.0, t1: 2.75, cam: "aerial", keys: [[0, 30, 60], [2.75, 195, 60]] },
  { t0: 2.75, t1: 5.0, cam: "chase", keys: [[2.75, 360, 66], [5.0, 510, 66]] },
  { t0: 5.0, t1: 7.35, cam: "top", keys: [[5.0, S_J1 - 62, 60], [6.15, S_J1 - 8, 36], [7.35, S_J1 + 52, 62]] },
  { t0: 7.35, t1: 9.55, cam: "front", keys: [[7.35, S_J2 - 64, 64], [8.45, S_J2 - 10, 36], [9.55, S_J2 + 44, 60]] },
  { t0: 9.55, t1: 10.95, cam: "final", keys: [[9.55, S_J3 - 34, 58], [10.25, S_J3 + 2, 34], [10.95, S_J3 + 35, 60]] },
  { t0: 10.95, t1: DUR, cam: "impact", keys: [[10.95, S_END - 64, 62], [11.95, S_END - 14, 36], [IMPACT, S_END, 18]] },
];
function shotAt(t) { return SHOTS.find((s) => t < s.t1) || SHOTS.at(-1); }
function hermite(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, s0, v0] = keys[i], [t1, s1, v1] = keys[i + 1];
  const h = t1 - t0, u = clamp((t - t0) / h, 0, 1);
  const u2 = u * u, u3 = u2 * u;
  const s = (2 * u3 - 3 * u2 + 1) * s0 + (u3 - 2 * u2 + u) * h * v0 + (-2 * u3 + 3 * u2) * s1 + (u3 - u2) * h * v1;
  const v = ((6 * u2 - 6 * u) * s0 + (3 * u2 - 4 * u + 1) * h * v0 + (-6 * u2 + 6 * u) * s1 + (3 * u2 - 2 * u) * h * v1) / h;
  return { s, v };
}
function slipAt(s, v) {
  let k = 0, wsum = 0;
  for (let d = -14; d <= 22; d += 2) { const w = Math.exp(-((d - 5) ** 2) / 120); k += at(s + d).k * w; wsum += w; }
  k /= wsum;
  return clamp(k * v * v * 0.012, -0.75, 0.75);
}
function lane(t) {
  if (t >= 2.75 && t < 5.0) return 3.2 * Math.sin((t - 2.75) * 2.6);
  return 2.0;
}
function carPose(t, sOff = 0, laneOff = null) {
  const sh = shotAt(t);
  const { s, v } = hermite(sh.keys, t);
  const ss = s + sOff;
  const p = at(ss), slip = slipAt(ss, v);
  const ln = laneOff === null ? lane(t) : laneOff;
  const off = ln * (1 - Math.min(1, Math.abs(slip) * 2.2)) - slip * 6;
  return { x: p.x - Math.sin(p.h) * off, y: p.y + Math.cos(p.h) * off, h: p.h + slip, path: p.h, s: ss, v, slip, shot: sh };
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = EARTH ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const SKY = new THREE.Color("#0a0814");
scene.background = SKY;
scene.fog = EARTH ? null : new THREE.FogExp2(SKY, 0.0032);
const camera = new THREE.PerspectiveCamera(55, W / H, 0.5, 2500);

scene.add(new THREE.HemisphereLight("#5a5f9a", "#120c18", 0.55));
const moon = new THREE.DirectionalLight("#8fa0ff", 0.35);
moon.position.set(-300, 500, 200);
scene.add(moon);

const LM_SIZE = 2048, LM_EXT = 1900;
const lmCv = document.createElement("canvas");
lmCv.width = lmCv.height = LM_SIZE;
const lm = lmCv.getContext("2d");
lm.fillStyle = "#000";
lm.fillRect(0, 0, LM_SIZE, LM_SIZE);
const toLM = (x, y) => [(x + LM_EXT) / (2 * LM_EXT) * LM_SIZE, (LM_EXT - y) / (2 * LM_EXT) * LM_SIZE];
const LMK = LM_SIZE / (2 * LM_EXT);
function glow(x, y, r, col, a) {
  const [u, v] = toLM(x, y);
  const g = lm.createRadialGradient(u, v, 0, u, v, r * LMK);
  g.addColorStop(0, col.replace("A", a));
  g.addColorStop(1, col.replace("A", 0));
  lm.fillStyle = g;
  lm.fillRect(u - r * LMK, v - r * LMK, 2 * r * LMK, 2 * r * LMK);
}
lm.globalCompositeOperation = "lighter";
const LAMPS = [];
const NEON = ["rgba(255,60,160,A)", "rgba(60,220,255,A)", "rgba(255,200,60,A)", "rgba(140,90,255,A)", "rgba(80,255,170,A)"];
let lampSeed = 0;
for (const r of city.roads) {
  if (r.w < 8) continue;
  const gap = r.w >= 16 ? 30 : 38;
  let acc = gap * 0.5;
  for (let i = 1; i < r.p.length; i++) {
    const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], l = Math.hypot(bx - ax, by - ay);
    const nx = -(by - ay) / l, ny = (bx - ax) / l;
    for (; acc < l; acc += gap) {
      const k = acc / l, side = (lampSeed++ % 2) ? 1 : -1, o = r.w / 2 + 0.8;
      const x = lerp(ax, bx, k) + nx * o * side, y = lerp(ay, by, k) + ny * o * side;
      LAMPS.push({ x, y, h: Math.atan2(-ny * side, -nx * side) });
      glow(x - nx * side * 4, y - ny * side * 4, 15, "rgba(255,170,90,A)", 0.55);
    }
    acc -= l;
  }
}
for (const r of city.roads) {
  if (r.w < 8) continue;
  for (let i = 1; i < r.p.length; i++) {
    const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], l = Math.hypot(bx - ax, by - ay);
    const nx = -(by - ay) / l, ny = (bx - ax) / l;
    for (let d = 4; d < l; d += 9) {
      const n = hash(ax * 3.1 + ay * 1.7 + d);
      if (n > 0.42) continue;
      const side = n > 0.21 ? 1 : -1, o = r.w / 2 + 3.5;
      glow(lerp(ax, bx, d / l) + nx * o * side, lerp(ay, by, d / l) + ny * o * side, 7 + n * 10, NEON[Math.floor(n * 97) % NEON.length], 0.32);
    }
  }
}
const lmTex = new THREE.CanvasTexture(lmCv);
lmTex.colorSpace = THREE.SRGBColorSpace;
lmTex.flipY = false;
lmTex.anisotropy = 8;
const LM_UNI = { uLM: { value: lmTex }, uLMExt: { value: LM_EXT } };

function withLightmap(mat, strength, falloff) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LM_UNI);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.0)).xyz;\n#ifdef USE_INSTANCING\nvW = (modelMatrix * instanceMatrix * vec4(transformed,1.0)).xyz;\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;\nuniform sampler2D uLM;\nuniform float uLMExt;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        vec2 lmUV = vec2(vW.x + uLMExt, vW.z + uLMExt) / (2.0 * uLMExt);
        vec3 lmc = texture2D(uLM, lmUV).rgb;
        totalEmissiveRadiance += diffuseColor.rgb * lmc * ${strength.toFixed(2)} * exp(-max(vW.y, 0.0) / ${falloff.toFixed(1)});`);
  };
  return mat;
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2),
  withLightmap(new THREE.MeshStandardMaterial({ color: "#2a2830", roughness: 0.9 }), 3.2, 10));
scene.add(ground);
function flatPolys(list, y) {
  const geos = [];
  for (const poly of list) {
    if (poly.length < 3) continue;
    const shape = new THREE.Shape(poly.map(([x, yy]) => new THREE.Vector2(x, yy)));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    geos.push(g);
  }
  return geos.length ? mergeGeometries(geos) : null;
}
const parkGeo = flatPolys(city.parks, 0.03);
if (parkGeo) scene.add(new THREE.Mesh(parkGeo, withLightmap(new THREE.MeshStandardMaterial({ color: "#1c3a22", roughness: 1 }), 2.5, 10)));
const waterGeo = flatPolys(city.water, 0.05);
if (waterGeo) scene.add(new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: "#0b1830", roughness: 0.15, metalness: 0.6 })));

const roadMat = withLightmap(new THREE.MeshStandardMaterial({ color: "#3a3a44", roughness: 0.55, metalness: 0.1 }), 3.4, 10);
{
  const base = roadMat.onBeforeCompile;
  roadMat.onBeforeCompile = (sh) => {
    base(sh);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aRoad;\nvarying vec3 vRoad;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoad = aRoad;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoad;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float across = vRoad.x * vRoad.z * 0.5;
        float along = vRoad.y, wd = vRoad.z;
        float n = fract(sin(dot(floor(vW.xz * 2.0), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= 0.85 + 0.3 * n;
        float edge = step(wd * 0.5 - 0.55, abs(across)) * step(abs(across), wd * 0.5 - 0.35);
        float mark = 0.0; vec3 mc = vec3(0.9);
        if (wd >= 12.0) {
          mark = max(mark, edge);
          float dash = step(fract(along / 9.0), 0.45);
          mark = max(mark, dash * step(abs(abs(across) - wd * 0.25), 0.08));
        }
        if (wd >= 16.0) {
          float yel = step(abs(abs(across) - 0.18), 0.08);
          if (yel > 0.5) { mark = 1.0; mc = vec3(1.0, 0.72, 0.1); }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, mc, mark * 0.85);`);
  };
}
const ROAD_ORDER = { service: 0, residential: 1, living_street: 1, unclassified: 1, tertiary_link: 2, secondary_link: 2, primary_link: 2, tertiary: 3, secondary: 4, primary: 5, trunk: 5 };
{
  const groups = {};
  for (const r of city.roads) {
    const ord = ROAD_ORDER[r.c] ?? 1;
    const pos = [], att = [], idx = [];
    let along = 0;
    const p = r.p;
    for (let i = 0; i < p.length; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const l = Math.hypot(tx, ty) || 1;
      tx /= l; ty /= l;
      if (i > 0) along += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      const nx = -ty, ny = tx, hw = r.w / 2;
      const y = 0.06 + ord * 0.012;
      pos.push(p[i][0] + nx * hw, y, -(p[i][1] + ny * hw), p[i][0] - nx * hw, y, -(p[i][1] - ny * hw));
      att.push(1, along, r.w, -1, along, r.w);
      if (i > 0) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    (groups[ord] ||= []).push({ pos, att, idx });
    for (const e of [p[0], p.at(-1)]) {
      const c = [], ca = [], ci = [], hw = r.w / 2, N = 14;
      c.push(e[0], 0.06 + ord * 0.012 - 0.003, -e[1]); ca.push(0, 0, r.w);
      for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2; c.push(e[0] + Math.cos(a) * hw, 0.06 + ord * 0.012 - 0.003, -(e[1] + Math.sin(a) * hw)); ca.push(0, 0, r.w); }
      for (let k = 1; k <= N; k++) ci.push(0, k + 1, k);
      groups[ord].push({ pos: c, att: ca, idx: ci });
    }
  }
  for (const [ord, list] of Object.entries(groups)) {
    const pos = [], att = [], idx = [];
    for (const g of list) { const o = pos.length / 3; pos.push(...g.pos); att.push(...g.att); idx.push(...g.idx.map((i) => i + o)); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aRoad", new THREE.Float32BufferAttribute(att, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roadMat);
    m.renderOrder = 1 + +ord;
    scene.add(m);
  }
  roadMat.polygonOffset = true;
  roadMat.polygonOffsetFactor = -1;
}

const bldMat = withLightmap(new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, metalness: 0.05 }), 2.6, 7);
{
  const base = bldMat.onBeforeCompile;
  bldMat.onBeforeCompile = (sh) => {
    base(sh);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aB;\nvarying vec4 vB;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvB = aB;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec4 vB;
        float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float seed = vB.z;
        vec3 wall = mix(vec3(0.16, 0.15, 0.17), vec3(0.30, 0.28, 0.27), h1(vec3(seed, 1.0, 2.0)));
        wall *= mix(vec3(1.0), vec3(1.05, 0.95, 1.1), h1(vec3(seed, 3.0, 1.0)));
        vec3 winEmit = vec3(0.0);
        if (vB.w > 0.5) {
          wall *= 0.55;
        } else {
          float fl = floor(vB.y / 3.3), col = floor(vB.x / 3.1);
          vec2 f = vec2(fract(vB.x / 3.1), fract(vB.y / 3.3));
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.32, f.y) * step(f.y, 0.86);
          float r = h1(vec3(seed, fl, col));
          if (fl < 0.5) {
            float shop = step(0.25, h1(vec3(seed, 9.0, floor(vB.x / 7.0))));
            float sign = step(0.70, f.y) * step(f.y, 0.97) * shop;
            float pick = h1(vec3(seed, 5.0, floor(vB.x / 7.0)));
            vec3 nc = pick < 0.2 ? vec3(1.0, 0.25, 0.6) : pick < 0.4 ? vec3(0.25, 0.85, 1.0) : pick < 0.6 ? vec3(1.0, 0.8, 0.25) : pick < 0.8 ? vec3(0.6, 0.4, 1.0) : vec3(0.3, 1.0, 0.6);
            winEmit = nc * sign * 1.3 + vec3(1.0, 0.85, 0.65) * step(f.y, 0.62) * step(0.08, f.y) * shop * 0.45;
          } else if (win > 0.5) {
            float lit = step(r, 0.36);
            float t2 = h1(vec3(seed, fl * 7.0, col * 3.0));
            vec3 wc = t2 < 0.55 ? vec3(1.0, 0.78, 0.5) : t2 < 0.85 ? vec3(0.75, 0.88, 1.0) : vec3(0.5, 0.65, 1.0);
            winEmit = wc * lit * (0.55 + 0.6 * h1(vec3(col, fl, seed * 2.0)));
            wall = mix(wall, vec3(0.05, 0.06, 0.09), 0.85);
          }
        }
        diffuseColor.rgb = wall;`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += winEmit;");
  };
}
{
  const pos = [], nor = [], att = [], idx = [];
  const push = (x, y, z, nx, ny, nz, a, b, c, d) => { pos.push(x, y, z); nor.push(nx, ny, nz); att.push(a, b, c, d); return pos.length / 3 - 1; };
  for (const b of city.buildings) {
    let p = b.p;
    if (p.length < 3) continue;
    let ar = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; ar += a[0] * c[1] - c[0] * a[1]; }
    if (Math.abs(ar) < 8) continue;
    if (ar < 0) p = p.slice().reverse();
    const h = b.h, seed = (b.id % 100000) / 1000;
    let u = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (l < 0.01) continue;
      const nx = (c[1] - a[1]) / l, ny = -(c[0] - a[0]) / l;
      const v0 = push(a[0], 0, -a[1], nx, 0, -ny, u, 0, seed, 0);
      const v1 = push(c[0], 0, -c[1], nx, 0, -ny, u + l, 0, seed, 0);
      const v2 = push(c[0], h, -c[1], nx, 0, -ny, u + l, h, seed, 0);
      const v3 = push(a[0], h, -a[1], nx, 0, -ny, u, h, seed, 0);
      idx.push(v0, v1, v2, v0, v2, v3);
      u += l;
    }
    const tri = THREE.ShapeUtils.triangulateShape(p.map(([x, y]) => new THREE.Vector2(x, y)), []);
    const o = pos.length / 3;
    for (const [x, y] of p) push(x, h, -y, 0, 1, 0, 0, h, seed, 1);
    for (const [a, c, d] of tri) idx.push(o + a, o + c, o + d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("aB", new THREE.Float32BufferAttribute(att, 4));
  geo.setIndex(idx);
  scene.add(new THREE.Mesh(geo, bldMat));
}

const WALL_H = 2.6;
{
  const p = school.slice(0, -1);
  const geos = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 0.5) continue;
    const g = new THREE.BoxGeometry(l, WALL_H, 0.5);
    g.rotateY(Math.atan2(c[1] - a[1], c[0] - a[0]));
    g.translate((a[0] + c[0]) / 2, WALL_H / 2, -(a[1] + c[1]) / 2);
    geos.push(g);
  }
  const wallMat = withLightmap(new THREE.MeshStandardMaterial({ color: "#8a7f74", roughness: 0.9 }), 2.4, 6);
  scene.add(new THREE.Mesh(mergeGeometries(geos), wallMat));
  const best = crashWall;
  if (best) {
    const cv = document.createElement("canvas");
    cv.width = 1024; cv.height = 256;
    const g = cv.getContext("2d");
    g.fillStyle = "#2a2622"; g.fillRect(0, 0, 1024, 256);
    g.font = "170px Huninn"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#ffd77a"; g.fillText("五權國中", 512, 136);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(9, 2.2, 0.6),
      [0, 1, 2, 3, 4, 5].map((k) => k === 4 ? new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: "#ffffff", emissiveIntensity: 0.9 }) : new THREE.MeshStandardMaterial({ color: "#2a2622" })));
    const off = -12;
    sign.position.set(best.x + Math.cos(best.ang) * off, WALL_H + 1.3, -(best.y + Math.sin(best.ang) * off));
    sign.rotation.y = Math.PI;
    scene.add(sign);
  }
}

{
  const pole = new THREE.CylinderGeometry(0.09, 0.12, 8, 5).translate(0, 4, 0);
  const arm = new THREE.BoxGeometry(1.6, 0.1, 0.1).translate(0.8, 7.9, 0);
  const poleGeo = mergeGeometries([pole, arm]);
  const head = new THREE.BoxGeometry(0.7, 0.18, 0.35).translate(1.5, 7.8, 0);
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: "#3a3a40", roughness: 0.6, metalness: 0.5 }), LAMPS.length);
  const heads = new THREE.InstancedMesh(head, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.2, 1.6) }), LAMPS.length);
  const m = new THREE.Matrix4();
  LAMPS.forEach((l, i) => {
    m.makeRotationY(l.h).setPosition(l.x, 0, -l.y);
    poles.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
  });
  scene.add(poles, heads);
}

const PATH_GRID = new Map();
for (const q of PATH) { const k = `${Math.floor(q.x / 20)},${Math.floor(q.y / 20)}`; (PATH_GRID.get(k) || PATH_GRID.set(k, []).get(k)).push(q); }
function NEAR_PATH(x, y, r) {
  const gx = Math.floor(x / 20), gy = Math.floor(y / 20);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of PATH_GRID.get(`${gx + i},${gy + j}`) || []) if (Math.hypot(q.x - x, q.y - y) < r) return true;
  return false;
}
{
  const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const T = [];
  for (const poly of city.parks) {
    const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if ((x1 - x0) * (y1 - y0) > 400000) continue;
    for (let x = x0; x < x1; x += 8) for (let y = y0; y < y1; y += 8) {
      const jx = x + (hash(x * 7 + y) - 0.5) * 6, jy = y + (hash(y * 3 - x) - 0.5) * 6;
      if (inPoly(jx, jy, poly)) T.push([jx, jy, 0.8 + hash(jx + jy) * 0.6]);
    }
  }
  for (const r of city.roads) {
    if (r.w < 12) continue;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], l = Math.hypot(bx - ax, by - ay);
      const nx = -(by - ay) / l, ny = (bx - ax) / l;
      for (let d = 6; d < l; d += 17) for (const sd of [-1, 1]) {
        const o = r.w / 2 + 4.5;
        const x = lerp(ax, bx, d / l) + nx * o * sd, y = lerp(ay, by, d / l) + ny * o * sd;
        if (NEAR_PATH(x, y, 14)) continue;
        T.push([x, y, 0.7 + hash(d + ax) * 0.4]);
      }
    }
  }
  const crown = new THREE.IcosahedronGeometry(2.1, 1).scale(1, 0.85, 1).translate(0, 5.2, 0);
  const trunk = new THREE.CylinderGeometry(0.18, 0.25, 3.5, 5).translate(0, 1.75, 0);
  const tc = new THREE.InstancedMesh(crown, withLightmap(new THREE.MeshStandardMaterial({ color: "#3d8a4c", roughness: 0.95, flatShading: true }), 2.2, 9), T.length);
  const tt = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: "#2a1f18" }), T.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  T.forEach(([x, y, s], i) => {
    q.setFromAxisAngle(V3(0, 1, 0), hash(x * y) * 6);
    sc.setScalar(s);
    m.compose(V3(x, 0, -y), q, sc);
    tc.setMatrixAt(i, m);
    tt.setMatrixAt(i, m);
  });
  scene.add(tc, tt);
}

{
  const S = [];
  for (const r of city.roads) {
    if (r.w < 8 || r.w > 16) continue;
    if (!r.p.some(([x, y]) => PATH.some((q, k) => k % 20 === 0 && Math.abs(q.x - x) + Math.abs(q.y - y) < 160))) continue;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, ay] = r.p[i - 1], [bx, by] = r.p[i], l = Math.hypot(bx - ax, by - ay);
      const nx = -(by - ay) / l, ny = (bx - ax) / l, hh = Math.atan2(by - ay, bx - ax);
      for (const sd of [-1, 1]) {
        let d = 2;
        while (d < l - 2) {
          if (hash(ax * 5 + d * sd) < 0.5) { d += 7; continue; }
          const o = r.w / 2 + 1.0;
          S.push([lerp(ax, bx, d / l) + nx * o * sd, lerp(ay, by, d / l) + ny * o * sd, hh + Math.PI / 2 + (hash(d) - 0.5) * 0.3, hash(d * 3 + ax)]);
          d += 0.85;
        }
      }
    }
  }
  const body = mergeGeometries([new THREE.BoxGeometry(0.35, 0.55, 1.7).translate(0, 0.55, 0), new THREE.BoxGeometry(0.3, 0.15, 0.7).translate(0, 0.9, -0.2)]);
  const mesh = new THREE.InstancedMesh(body, withLightmap(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.3 }), 2.5, 5), S.length);
  const COLS = ["#9a9a9e", "#6a2a2a", "#2c3e66", "#1a1a1a", "#7a6a3a", "#55585e", "#6e5560"].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4();
  S.forEach(([x, y, h, n], i) => {
    m.makeRotationY(-h).setPosition(x, 0, -y);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, COLS[Math.floor(n * COLS.length)]);
  });
  scene.add(mesh);
}

const CITY_OBJS = scene.children.slice();
let sun = null, shadowPlane = null;
if (EARTH) {
  for (const o of CITY_OBJS) o.visible = false;
  scene.background = null;
  scene.add(new THREE.HemisphereLight("#dbe8ff", "#7a7060", 0.75));
  sun = new THREE.DirectionalLight("#fff4e2", 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -40;
  sun.shadow.camera.right = sun.shadow.camera.top = 40;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.42 }));
  shadowPlane.position.y = 0.02;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
}
function aimSun(x, y) {
  if (!sun) return;
  const az = THREE.MathUtils.degToRad(155), el = THREE.MathUtils.degToRad(52);
  sun.target.position.set(x, 0, -y);
  sun.position.set(x + Math.sin(az) * Math.cos(el) * 200, Math.sin(el) * 200, -(y + Math.cos(az) * Math.cos(el) * 200));
}

function makeCar({ body, top, stripe, police }) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: body, roughness: EARTH ? 0.28 : 0.35, metalness: 0.1, emissive: body, emissiveIntensity: EARTH ? 0 : 0.07 });
  const b = new THREE.Mesh(new RoundedBoxGeometry(4.5, 0.75, 1.95, 3, 0.22), paint);
  b.position.y = 0.7;
  g.add(b);
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.6, 1.7, 3, 0.2), new THREE.MeshStandardMaterial({ color: top, roughness: 0.15, metalness: 0.7 }));
  cab.position.set(-0.25, 1.3, 0);
  g.add(cab);
  if (stripe) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.16, 1.97), new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.4, metalness: 0.3 }));
    s.position.y = 0.72;
    g.add(s);
  }
  const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12).rotateX(Math.PI / 2);
  const wm = new THREE.MeshStandardMaterial({ color: "#111", roughness: 0.8 });
  for (const [x, z] of [[1.45, 0.92], [1.45, -0.92], [-1.45, 0.92], [-1.45, -0.92]]) {
    const w = new THREE.Mesh(wheel, wm);
    w.position.set(x, 0.38, z);
    g.add(w);
  }
  const hl = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 2.7) });
  const tl = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.2, 0.2) });
  for (const z of [0.68, -0.68]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.4), hl);
    h.position.set(2.26, 0.78, z);
    g.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.45), tl);
    t.position.set(-2.26, 0.8, z);
    g.add(t);
  }
  const spot = new THREE.SpotLight("#fff2d8", EARTH ? 0 : 14, 45, 0.42, 0.75, 1.6);
  spot.position.set(2.3, 0.9, 0);
  spot.target.position.set(20, -1.5, 0);
  g.add(spot, spot.target);
  const out = { g, paint, bars: null };
  if (police) {
    const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0, 0) });
    const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0.3) });
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.7), red);
    r.position.set(-0.2, 1.7, 0.4);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.7), blue);
    bl.position.set(-0.2, 1.7, -0.4);
    g.add(r, bl);
    const lr = new THREE.PointLight("#ff2030", 0, 40, 1.8);
    lr.position.set(-0.2, 2.4, 0.6);
    const lb = new THREE.PointLight("#2050ff", 0, 40, 1.8);
    lb.position.set(-0.2, 2.4, -0.6);
    g.add(lr, lb);
    out.bars = { red, blue, lr, lb };
  }
  if (EARTH) g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(g);
  return out;
}
const player = makeCar({ body: "#ffcc12", top: "#111318", stripe: "#111" });
const cops = [0, 1, 2].map(() => makeCar({ body: "#f2f4f8", top: "#16181e", stripe: "#1c49c8", police: true }));
const van = makeCar({ body: "#d9d4c8", top: "#3a3f48" });
const civs = ["#3b6db3", "#b8242a", "#e6e6e6", "#262a30"].map((c) => makeCar({ body: c, top: "#16181e" }));

function place(car, pose, pitch = 0, roll = 0, lift = 0) {
  car.g.position.set(pose.x, lift, -pose.y);
  car.g.rotation.set(0, 0, 0);
  car.g.rotation.order = "YXZ";
  car.g.rotation.y = pose.h;
  car.g.rotation.z = pitch;
  car.g.rotation.x = roll;
}
function flash(t, ph) {
  const u = ((t + ph) % 0.5) / 0.5;
  const r = (u < 0.1 || (u > 0.16 && u < 0.26)) ? 1 : 0;
  const b = ((u > 0.5 && u < 0.6) || (u > 0.66 && u < 0.76)) ? 1 : 0;
  return [r, b];
}
function setBars(car, t, ph) {
  const [r, b] = flash(t, ph);
  car.bars.red.color.setRGB(0.3 + r * 12, r * 0.6, r * 0.6);
  car.bars.blue.color.setRGB(b * 0.6, b * 1.2, 0.3 + b * 14);
  car.bars.lr.intensity = r * 260;
  car.bars.lb.intensity = b * 320;
}

const SMOKE = [], SPARK = [], POINT_MATS = [];
function makePoints(max, additive) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(max * 3), 3));
  geo.setAttribute("aA", new THREE.Float32BufferAttribute(new Float32Array(max * 2), 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(max * 3), 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: true,
    uniforms: { uScale: { value: H / 2 / Math.tan(THREE.MathUtils.degToRad(27.5)) } },
    vertexShader: `attribute vec2 aA; varying vec2 vA; varying vec3 vC; uniform float uScale;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = aA.x * uScale / -mv.z; vA = aA; vC = color; }`,
    fragmentShader: `varying vec2 vA; varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d);
      ${additive ? "gl_FragColor = vec4(vC * a * vA.y, 1.0);" : "gl_FragColor = vec4(vC, a * a * vA.y);"} }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  POINT_MATS.push(mat);
  return { geo, max };
}
const smokeP = makePoints(4000, false), sparkP = makePoints(3000, true);

const SKID = [];
const skidGeo = new THREE.BufferGeometry();
skidGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(60000 * 3), 3));
const skidMesh = new THREE.Mesh(skidGeo, new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.55, depthWrite: false }));
skidMesh.renderOrder = 20;
skidMesh.frustumCulled = false;
scene.add(skidMesh);

const COP_GAP = [11, 22, 34];
const COP_LANE = [-1.5, 2.8, -2.5];
const CRASH_T = 6.3;
const D_CRASH = carPose(CRASH_T).s - (COP_GAP[0] + 4) - (S_J1 - 24);
function copPose(i, t) {
  const sh = shotAt(t);
  const me = carPose(t);
  if (sh.cam !== "top") {
    const gap = COP_GAP[i] + Math.sin(t * 1.3 + i * 2) * 2.5;
    const p = carPose(t, -gap - (sh.cam === "impact" ? 14 : 0), COP_LANE[i]);
    return p;
  }
  const gap = COP_GAP[i] + 4;
  if (i !== 0) return carPose(t, -gap - 6, COP_LANE[i]);
  const sCop = me.s - gap;
  const sTurn = S_J1 - 24;
  if (sCop < sTurn) return carPose(t, -gap, COP_LANE[i]);
  const p0 = at(sTurn), d = sCop - sTurn;
  const travel = Math.min(d, D_CRASH);
  const spin = smooth(4, D_CRASH, d) * 1.9;
  return { x: p0.x + Math.cos(p0.h) * travel - Math.sin(p0.h) * 1.5, y: p0.y + Math.sin(p0.h) * travel + Math.cos(p0.h) * 1.5, h: p0.h - spin, v: 0, slip: 0.6, s: sCop };
}
const VAN_POS = (() => { const p0 = at(S_J1 - 24); return { x: p0.x + Math.cos(p0.h) * (D_CRASH + 3) - Math.sin(p0.h) * 1.5, y: p0.y + Math.sin(p0.h) * (D_CRASH + 3) + Math.cos(p0.h) * 1.5, h: p0.h + 1.2 }; })();

const CIV_T = [3.15, 3.75, 4.3, 4.75];
function civPose(i, t) {
  const tp = CIV_T[i];
  const me = carPose(tp);
  const ln = lane(tp) > 0 ? -2.6 : 3.0;
  const ds = 24 * (t - tp);
  const p = at(me.s + ds);
  return { x: p.x - Math.sin(p.h) * ln, y: p.y + Math.cos(p.h) * ln, h: p.h, slip: 0 };
}

{
  const dt = 1 / 120;
  for (let t = 0; t < DUR; t += dt) {
    const c = carPose(t);
    const emit = (pose, k, who) => {
      if (Math.abs(pose.slip) < 0.16) return;
      for (const sd of [-0.9, 0.9]) {
        const x = pose.x - Math.cos(pose.h) * 1.45 - Math.sin(pose.h) * sd, y = pose.y - Math.sin(pose.h) * 1.45 + Math.cos(pose.h) * sd;
        SKID.push([t, x, y, who, pose.shot ? pose.shot.t0 : 0]);
        if (hash(t * 997 + sd + k) < 0.55) SMOKE.push({ t, x, y, vx: (hash(t * 31 + sd) - 0.5) * 3, vy: (hash(t * 17 - sd) - 0.5) * 3, s: 2 + hash(t * 7) * 2 });
      }
    };
    emit(c, 0, -1);
    if (t > 5 && t < 7.35) { const p = copPose(0, t); p.shot = shotAt(t); emit(p, 3, 0); }
  }
  for (let i = 0; i < 260; i++) {
    const a = hash(i * 1.7) * Math.PI * 2, sp = 6 + hash(i * 2.3) * 22, up = 3 + hash(i * 3.1) * 12;
    SPARK.push({ t: CRASH_T + hash(i) * 0.08, x: VAN_POS.x, y: VAN_POS.y, z: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: up, life: 0.5 + hash(i * 9) * 0.7, c: hash(i * 5) < 0.85 ? [1, 0.6, 0.2] : [0.8, 0.9, 1] });
  }
  for (let i = 0; i < 90; i++) SMOKE.push({ t: CRASH_T + i * 0.012, x: VAN_POS.x + (hash(i) - 0.5) * 3, y: VAN_POS.y + (hash(i * 2) - 0.5) * 3, vx: (hash(i * 3) - 0.5) * 4, vy: (hash(i * 4) - 0.5) * 4, s: 4 + hash(i * 5) * 4, dark: 1 });
}
const WALL_P = crashWall || at(S_END);
for (let i = 0; i < 500; i++) {
  const a = hash(i * 4.1) * Math.PI * 2, sp = 10 + hash(i * 5.3) * 40, up = 2 + hash(i * 6.7) * 18;
  SPARK.push({ t: IMPACT + hash(i) * 0.012, x: WALL_P.x, y: WALL_P.y, z: 1.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: up, life: 0.4 + hash(i * 8) * 0.6, c: hash(i * 2) < 0.7 ? [1, 0.55, 0.15] : [1, 0.95, 0.85] });
}

function updateParticles(t) {
  const sp = smokeP.geo.attributes, kp = sparkP.geo.attributes;
  let n = 0;
  for (const s of SMOKE) {
    const age = t - s.t;
    const life = s.dark ? 4 : 1.6;
    if (age < 0 || age > life || n >= smokeP.max) continue;
    const k = age / life;
    sp.position.setXYZ(n, s.x + s.vx * age, 0.6 + age * (s.dark ? 2.2 : 1.1), -(s.y + s.vy * age));
    sp.aA.setXY(n, s.s * (1 + age * 2.5), (1 - k) * (s.dark ? 0.6 : 0.22));
    const g = EARTH ? (s.dark ? 0.22 : 0.8) : (s.dark ? 0.1 : 0.32);
    sp.color.setXYZ(n, g, g, g * 1.08);
    n++;
  }
  smokeP.geo.setDrawRange(0, n);
  for (const a of ["position", "aA", "color"]) sp[a].needsUpdate = true;
  n = 0;
  for (const s of SPARK) {
    const age = t - s.t;
    if (age < 0 || age > s.life || n >= sparkP.max) continue;
    const k = age / s.life;
    kp.position.setXYZ(n, s.x + s.vx * age, Math.max(0.05, s.z + s.vz * age - 9.8 * age * age), -(s.y + s.vy * age));
    kp.aA.setXY(n, 0.35, (1 - k) * 3);
    kp.color.setXYZ(n, s.c[0] * 3, s.c[1] * 3, s.c[2] * 3);
    n++;
  }
  sparkP.geo.setDrawRange(0, n);
  for (const a of ["position", "aA", "color"]) kp[a].needsUpdate = true;
  const pos = skidGeo.attributes.position;
  let m = 0;
  for (const who of [-1, 0]) {
    let prev = { [-0.9]: null, [0.9]: null };
    let lastL = null, lastR = null;
    for (let i = 0; i < SKID.length; i++) {
      const [st, x, y, w] = SKID[i];
      if (w !== who || st > t) continue;
      const side = (i % 2) ? "R" : "L";
      const last = side === "L" ? lastL : lastR;
      if (last && st - last[0] < 0.03 && m < 60000 - 6) {
        const dx = x - last[1], dy = y - last[2], l = Math.hypot(dx, dy) || 1, nx = -dy / l * 0.13, ny = dx / l * 0.13;
        const Y = 0.13;
        pos.setXYZ(m++, last[1] + nx, Y, -(last[2] + ny)); pos.setXYZ(m++, last[1] - nx, Y, -(last[2] - ny)); pos.setXYZ(m++, x + nx, Y, -(y + ny));
        pos.setXYZ(m++, last[1] - nx, Y, -(last[2] - ny)); pos.setXYZ(m++, x - nx, Y, -(y - ny)); pos.setXYZ(m++, x + nx, Y, -(y + ny));
      }
      if (side === "L") lastL = [st, x, y]; else lastR = [st, x, y];
    }
  }
  skidGeo.setDrawRange(0, m);
  pos.needsUpdate = true;
}

const tmp = new THREE.Vector3();
function fwd(h) { return V3(Math.cos(h), 0, -Math.sin(h)); }
function earthCam(t) {
  const sh = shotAt(t), c = carPose(t), u = (t - sh.t0) / (sh.t1 - sh.t0);
  const cp = P3(c.x, c.y), f = fwd(c.path), side = V3(-f.z, 0, f.x);
  let pos, look, fov = 40;
  if (sh.cam === "aerial") {
    const e = smooth(0, 1, u) ** 0.75;
    pos = cp.clone().addScaledVector(f, -lerp(520, 120, e)).addScaledVector(side, lerp(-260, -40, e)).setY(lerp(430, 90, e));
    look = cp.clone().addScaledVector(f, lerp(140, 30, e));
    fov = lerp(50, 40, e);
  } else if (sh.cam === "chase") {
    const lf = fwd(carPose(t - 0.35).path), ls = V3(-lf.z, 0, lf.x);
    pos = cp.clone().addScaledVector(lf, -lerp(64, 56, u)).addScaledVector(ls, lerp(4, 0, u)).setY(lerp(58, 50, u));
    look = cp.clone().addScaledVector(lf, 30);
    fov = 40;
  } else if (sh.cam === "top") {
    const j = at(S_J1), jp = P3(j.x, j.y);
    const mid = jp.clone().lerp(cp, 0.55);
    const h0 = fwd(at(S_J1 - 60).h);
    const a = lerp(-0.25, 0.25, u);
    const off = h0.clone().multiplyScalar(-30).applyAxisAngle(V3(0, 1, 0), a);
    pos = mid.clone().add(off).setY(lerp(92, 84, u));
    look = mid.clone().addScaledVector(h0, 4);
    fov = 44;
  } else if (sh.cam === "front") {
    const q = at(c.s + lerp(72, 52, u)), qp = P3(q.x, q.y), qf = fwd(q.h), qs = V3(-qf.z, 0, qf.x);
    pos = qp.clone().addScaledVector(qs, 2).setY(lerp(60, 50, u));
    look = cp.clone().addScaledVector(f, 6);
    fov = 36;
  } else if (sh.cam === "final") {
    pos = cp.clone().addScaledVector(side, EARTH_FINAL_SIDE * 46).addScaledVector(f, -14).setY(42);
    look = cp.clone().addScaledVector(f, 10);
    fov = 36;
  } else {
    const w = WALL_P, end = at(S_END - 40), wp = P3(w.x, w.y), ef = fwd(end.h), es = V3(-ef.z, 0, ef.x);
    const k = smooth(10.95, IMPACT, t);
    pos = wp.clone().addScaledVector(ef, 48).addScaledVector(es, 22).setY(lerp(40, 34, k));
    look = cp.clone().lerp(wp, 0.2 + k * 0.4);
    fov = lerp(42, 24, k);
  }
  pos.x += Math.sin(t * 0.9) * 0.8 + Math.sin(t * 2.3 + 1) * 0.3;
  pos.y += Math.sin(t * 1.3 + 2) * 0.5;
  pos.z += Math.sin(t * 1.1 + 4) * 0.8;
  return { pos, look, fov };
}
const EARTH_FINAL_SIDE = -1;
let EXPORTING = false;
let CAM_LOCK = null;
if (EARTH) { try { CAM_LOCK = await (await fetch("earth/rendered_cams.json")).json(); } catch (e) { CAM_LOCK = null; } }
function lockedCam(t) {
  const fr = CAM_LOCK.frames, i = clamp(Math.round(t * CAM_LOCK.fps), 0, fr.length - 1), c = fr[i];
  const p = THREE.MathUtils.degToRad(c.pan), k = THREE.MathUtils.degToRad(c.tilt);
  const pos = P3(c.x, c.y, c.h);
  const dir = V3(Math.sin(p) * Math.sin(k), -Math.cos(k), -Math.cos(p) * Math.sin(k));
  const d = dir.y < -0.05 ? c.h / -dir.y : 200;
  return { pos, look: pos.clone().addScaledVector(dir, d), fov: c.fov };
}
function applyCam(pos, look, fov, roll = 0) {
  camera.position.copy(pos);
  camera.up.set(Math.sin(roll), Math.cos(roll), 0);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(look);
  for (const m of POINT_MATS) m.uniforms.uScale.value = H / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
  aimSun(look.x, -look.z);
}
function cameraAt(t) {
  if (EARTH) {
    const e = (CAM_LOCK && !EXPORTING) ? lockedCam(t) : earthCam(t);
    if (!EXPORTING) {
      const dh = lerp(2, 8, clamp((530 - e.look.x) / 400, 0, 1));
      e.pos.y += dh; e.look.y += dh;
      e.pos.z += 3; e.look.z += 3;
    }
    applyCam(e.pos, e.look, e.fov);
    return;
  }
  const sh = shotAt(t), c = carPose(t), u = (t - sh.t0) / (sh.t1 - sh.t0);
  const cp = P3(c.x, c.y), f = fwd(c.path), side = V3(-f.z, 0, f.x);
  let pos, look, fov = 55, roll = 0;
  if (sh.cam === "aerial") {
    const h = lerp(210, 42, smooth(0, 1, u) ** 0.8);
    const back = lerp(150, 70, u), sideOff = lerp(-90, -20, u);
    pos = cp.clone().addScaledVector(f, -back).addScaledVector(side, sideOff).setY(h);
    look = cp.clone().addScaledVector(f, lerp(60, 25, u));
    fov = 50;
  } else if (sh.cam === "chase") {
    const lag = carPose(t - 0.12);
    const lf = fwd(lag.path);
    pos = cp.clone().addScaledVector(lf, -11.5).setY(3.0);
    pos.addScaledVector(V3(-lf.z, 0, lf.x), (lane(t - 0.2) - 2) * 0.35 - 1.2);
    look = cp.clone().addScaledVector(lf, 22).setY(1.2);
    fov = 64 + Math.sin(u * Math.PI) * 4;
    roll = -(lane(t) - lane(t - 0.1)) * 0.06;
  } else if (sh.cam === "top") {
    const j = at(S_J1), jp = P3(j.x, j.y);
    const mid = jp.clone().lerp(cp, 0.8);
    const h0 = fwd(at(S_J1 - 60).h);
    pos = mid.clone().addScaledVector(h0, -30).setY(lerp(42, 36, u));
    look = mid.clone().addScaledVector(h0, 6);
    fov = 52;
    roll = 0;
  } else if (sh.cam === "front") {
    const camS = c.s + lerp(15, 11, u);
    const q = at(camS), qp = P3(q.x, q.y), qf = fwd(q.h), qs = V3(-qf.z, 0, qf.x);
    pos = qp.clone().addScaledVector(qs, 4.2).setY(2.6);
    look = cp.clone().setY(1.0);
    fov = 58;
    roll = 0.03;
  } else {
    const T_SWAP = 10.95;
    if (sh.cam === "final") {
      const lag = carPose(t - 0.15), lf = fwd(lag.path);
      pos = cp.clone().addScaledVector(lf, -12).setY(3.8);
      look = cp.clone().addScaledVector(lf, 24).setY(1.0);
      fov = 66;
    } else {
      const w = WALL_P, end = at(S_END - 40);
      const wp = P3(w.x, w.y), ef = fwd(end.h);
      pos = wp.clone().addScaledVector(ef, 13).addScaledVector(V3(-ef.z, 0, ef.x), 7).setY(1.5);
      const k = smooth(T_SWAP, IMPACT, t);
      look = cp.clone().lerp(wp, 0.15 + k * 0.4).setY(1.2);
      fov = lerp(60, 42, k);
    }
  }
  const spd = clamp(c.v / 70, 0, 1);
  const sh1 = Math.sin(t * 37.1) * 0.5 + Math.sin(t * 23.7 + 1) * 0.5, sh2 = Math.sin(t * 31.3 + 2) * 0.5 + Math.sin(t * 19.1) * 0.5;
  let amp = sh.cam === "aerial" ? 0.05 : 0.09 * spd;
  const crash = Math.max(0, 1 - Math.abs(t - CRASH_T - 0.15) / 0.5) * (sh.cam === "top" ? 1.2 : 0);
  amp += crash;
  pos.x += sh1 * amp; pos.y += sh2 * amp * 0.6;
  applyCam(pos, look, fov, roll);
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = EARTH ? new UnrealBloomPass(new THREE.Vector2(W, H), 0.35, 0.3, 2.2) : new UnrealBloomPass(new THREE.Vector2(W, H), 0.7, 0.45, 0.92);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 1 }, uEarth: { value: EARTH ? 1 : 0 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uFlash, uFade, uEarth; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float ca = 0.0006 + dot(d,d) * 0.0025;
      vec3 c = vec3(texture2D(tDiffuse, vUv + d * ca * 2.0).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * ca * 2.0).b);
      float l = dot(c, vec3(0.299,0.587,0.114));
      if (uEarth < 0.5) c = mix(c * vec3(0.92, 0.95, 1.12), c * vec3(1.06, 1.0, 0.92), smoothstep(0.1, 0.8, l));
      else c = mix(vec3(l), c, 1.06) * 1.02;
      c *= 1.0 - dot(d,d) * (uEarth > 0.5 ? 0.55 : 1.25);
      c = mix(c, vec3(1.0, 0.97, 0.92), uFlash);
      gl_FragColor = vec4(c * uFade, 1.0);
    }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());

const accRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const accMat = new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, w: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: "uniform sampler2D tex; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }" });
const showMat = new THREE.ShaderMaterial({ uniforms: { tex: { value: null } }, depthTest: false, depthWrite: false,
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: "uniform sampler2D tex; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb, 1.0); }" });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), accMat);
const quadScene = new THREE.Scene();
quadScene.add(quad);
const passRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });

const hud = document.createElement("canvas");
hud.width = W; hud.height = H;
const g2 = hud.getContext("2d");
document.body.appendChild(hud);
function starPath(g, cx, cy, R, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}
const WANTED = [[0, 2], [2.75, 3], [6.35, 4], [9.55, 5]];
const PLACES = [
  { t: 0.5, name: "一中街", sub: "臺中市 北區" },
  { t: 2.9, name: "三民路三段", sub: "臺中市 北區" },
  { t: 6.6, name: "五權路", sub: "臺中市 北區" },
  { t: 8.7, name: "學士路", sub: "臺中市 北區" },
  { t: 10.4, name: "英才路", sub: "五權國中 前" },
];
const SUBS = [
  { t0: 0.9, t1: 2.6, parts: [["甩掉", "#fff"], ["條子", "#ffcf2e"], ["。", "#fff"]] },
  { t0: 9.7, t1: 11.3, parts: [["衝進", "#fff"], ["五權國中", "#ffcf2e"], ["。", "#fff"]] },
];
const mapRoads = city.roads.map((r) => ({ p: r.p, w: r.w }));
function drawHUD(t) {
  g2.clearRect(0, 0, W, H);
  const fadeIn = smooth(0, 0.5, t);
  g2.globalAlpha = fadeIn;
  let n = 0;
  for (const [tt, k] of WANTED) if (t >= tt) n = k;
  const blink = (Math.floor(t * 4) % 2) === 0;
  for (let i = 0; i < 5; i++) {
    const cx = W - 105 - (4 - i) * 52, cy = 92;
    starPath(g2, cx, cy, 22, 9.5);
    g2.lineJoin = "round";
    g2.lineWidth = 7; g2.strokeStyle = "rgba(0,0,0,0.9)"; g2.stroke();
    const on = i < n;
    const justGot = WANTED.some(([tt, k]) => k === i + 1 && t - tt >= 0 && t - tt < 0.6);
    g2.fillStyle = on ? (justGot ? (blink ? "#fff" : "#ffcf2e") : (blink ? "#fff" : "#d9dde6")) : "rgba(255,255,255,0.18)";
    g2.fill();
  }
  const pl = [...PLACES].reverse().find((p) => t >= p.t);
  if (pl) {
    const a = smooth(pl.t, pl.t + 0.25, t) * (1 - smooth(pl.t + 2.0, pl.t + 2.4, t));
    if (a > 0) {
      g2.save();
      g2.globalAlpha = a * fadeIn;
      g2.textAlign = "right";
      g2.lineJoin = "round";
      g2.font = "78px Huninn";
      const x = W - 92 + (1 - a) * 30, y = H - 128;
      g2.lineWidth = 12; g2.strokeStyle = "#000"; g2.strokeText(pl.name, x, y);
      g2.fillStyle = "#fff"; g2.fillText(pl.name, x, y);
      g2.font = "40px Huninn";
      g2.lineWidth = 8; g2.strokeText(pl.sub, x, y + 56);
      g2.fillStyle = "#ffcf2e"; g2.fillText(pl.sub, x, y + 56);
      g2.restore();
    }
  }
  for (const s of SUBS) {
    const a = smooth(s.t0, s.t0 + 0.15, t) * (1 - smooth(s.t1 - 0.2, s.t1, t));
    if (a <= 0) continue;
    g2.save();
    g2.globalAlpha = a;
    g2.font = "58px Huninn";
    g2.textBaseline = "alphabetic";
    const total = s.parts.reduce((m, [txt]) => m + g2.measureText(txt).width, 0);
    let x = W / 2 - total / 2;
    for (const [txt, col] of s.parts) {
      g2.lineWidth = 10; g2.strokeStyle = "#000"; g2.lineJoin = "round"; g2.strokeText(txt, x, H - 150);
      g2.fillStyle = col; g2.fillText(txt, x, H - 150);
      x += g2.measureText(txt).width;
    }
    g2.restore();
  }
  const c = carPose(t);
  const R = 150, cx = 92 + R, cy = H - 92 - R, sc = 0.55;
  g2.save();
  g2.globalAlpha = 0.95 * fadeIn;
  g2.beginPath(); g2.arc(cx, cy, R, 0, Math.PI * 2);
  g2.fillStyle = "rgba(12,12,18,0.82)"; g2.fill();
  g2.clip();
  g2.translate(cx, cy);
  g2.rotate(-(Math.PI / 2 - c.path));
  g2.scale(sc, -sc);
  g2.translate(-c.x, -c.y);
  g2.strokeStyle = "rgba(200,200,215,0.55)";
  g2.lineCap = "round";
  for (const r of mapRoads) {
    if (Math.abs(r.p[0][0] - c.x) > 600 || Math.abs(r.p[0][1] - c.y) > 600) continue;
    g2.lineWidth = Math.max(3, r.w * 0.5);
    g2.beginPath();
    r.p.forEach(([x, y], i) => (i ? g2.lineTo(x, y) : g2.moveTo(x, y)));
    g2.stroke();
  }
  g2.strokeStyle = "#c04dff"; g2.lineWidth = 9;
  g2.beginPath();
  for (let s = c.s; s < LEN; s += 4) { const p = at(s); s === c.s ? g2.moveTo(p.x, p.y) : g2.lineTo(p.x, p.y); }
  g2.stroke();
  const e = at(LEN);
  g2.fillStyle = "#ffcf2e"; g2.beginPath(); g2.arc(e.x, e.y, 16, 0, Math.PI * 2); g2.fill();
  for (let i = 0; i < 3; i++) {
    const p = copPose(i, t), [r, b] = flash(t, i * 0.17);
    g2.fillStyle = r ? "#ff3040" : b ? "#3a6bff" : "#888";
    g2.beginPath(); g2.arc(p.x, p.y, 12, 0, Math.PI * 2); g2.fill();
  }
  g2.restore();
  g2.save();
  g2.globalAlpha = fadeIn;
  g2.translate(cx, cy);
  g2.rotate(-(c.h - c.path));
  g2.beginPath(); g2.moveTo(0, -17); g2.lineTo(12, 13); g2.lineTo(0, 7); g2.lineTo(-12, 13); g2.closePath();
  g2.fillStyle = "#fff"; g2.fill(); g2.lineWidth = 3; g2.strokeStyle = "#000"; g2.stroke();
  g2.restore();
  g2.save();
  g2.globalAlpha = fadeIn;
  g2.beginPath(); g2.arc(cx, cy, R, 0, Math.PI * 2);
  g2.lineWidth = 8; g2.strokeStyle = "#000"; g2.stroke();
  g2.beginPath(); g2.arc(cx, cy, R - 6, 0, Math.PI * 2);
  g2.lineWidth = 3; g2.strokeStyle = "rgba(255,255,255,0.85)"; g2.stroke();
  g2.font = "26px StreetLat"; g2.fillStyle = "#fff"; g2.textAlign = "center";
  g2.fillText("N", cx + Math.cos(-Math.PI / 2 - (Math.PI / 2 - c.path)) * (R - 22), cy + Math.sin(-Math.PI / 2 - (Math.PI / 2 - c.path)) * (R - 22) + 9);
  g2.globalAlpha = 0.55 * fadeIn;
  g2.font = "18px StreetLat";
  g2.textAlign = "left";
  g2.fillStyle = "#fff";
  g2.fillText("© OpenStreetMap contributors", 92, H - 50);
  g2.restore();
}

function setWorld(t) {
  const c = carPose(t);
  let pitch = -clamp(c.v - 50, -20, 30) * 0.0009;
  if (t >= IMPACT - 0.001) pitch = 0.12;
  place(player, c, pitch, c.slip * 0.06);
  for (let i = 0; i < 3; i++) {
    const p = copPose(i, t);
    place(cops[i], p, 0, (p.slip || 0) * 0.06);
    setBars(cops[i], t, i * 0.17);
    cops[i].g.visible = !(i === 0 && t > 7.35);
  }
  const sh = shotAt(t);
  van.g.visible = sh.cam === "top";
  const push = smooth(CRASH_T, CRASH_T + 0.5, t);
  place(van, { x: VAN_POS.x + Math.cos(at(S_J1 - 24).h) * push * 4, y: VAN_POS.y + Math.sin(at(S_J1 - 24).h) * push * 4, h: VAN_POS.h + push * 0.5 }, 0, push * 0.05);
  civs.forEach((v, i) => {
    v.g.visible = sh.cam === "chase";
    place(v, civPose(i, t));
  });
  updateParticles(t);
  cameraAt(t);
}

const SUB = 6;
const SHUTTER = 0.5;
window.renderFrame = (t, fps = 60) => {
  const sub = SUB;
  renderer.setRenderTarget(accRT);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  const sh = shotAt(t);
  for (let k = 0; k < sub; k++) {
    let tt = t - (k / sub) * (SHUTTER / fps);
    if (tt < sh.t0) tt = sh.t0;
    setWorld(tt);
    if (EARTH) cameraAt(t);
    grade.uniforms.uT.value = Math.floor(t * fps);
    grade.uniforms.uFade.value = smooth(0, 0.55, t);
    grade.uniforms.uFlash.value = t >= IMPACT ? 1 : 0 * (sh.cam === "top" ? 1 : 0);
    composer.renderToScreen = false;
    composer.render();
    accMat.uniforms.tex.value = composer.readBuffer.texture;
    accMat.uniforms.w.value = 1 / sub;
    quad.material = accMat;
    renderer.setRenderTarget(accRT);
    renderer.autoClear = false;
    renderer.render(quadScene, quadCam);
    renderer.autoClear = true;
  }
  renderer.setRenderTarget(null);
  quad.material = showMat;
  showMat.uniforms.tex.value = accRT.texture;
  renderer.render(quadScene, quadCam);
  drawHUD(t);
  if (t >= IMPACT) { g2.fillStyle = "rgba(255,248,235,1)"; g2.fillRect(0, 0, W, H); }
  return true;
};
const outCv = document.createElement("canvas");
outCv.width = W; outCv.height = H;
const og = outCv.getContext("2d");
window.grabFrame = (type = "image/png", q) => {
  og.drawImage(renderer.domElement, 0, 0);
  og.drawImage(hud, 0, 0);
  return outCv.toDataURL(type, q);
};
window.CHASE = { DUR, IMPACT, S_J1, S_J2, S_J3, S_END, LEN, SHOTS: SHOTS.map((s) => [s.t0, s.t1, s.cam]), CRASH_T, crashWall,
  gl: (() => { const g = renderer.getContext(); const e = g.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; })() };
const plateTex = new THREE.Texture();
plateTex.colorSpace = THREE.SRGBColorSpace;
window.setPlate = async (url) => {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { imageOrientation: "flipY" });
  if (plateTex.image && plateTex.image.close) plateTex.image.close();
  plateTex.image = bmp;
  plateTex.flipY = false;
  plateTex.needsUpdate = true;
  scene.background = plateTex;
  return true;
};
window.earthCams = (fps = 30) => {
  const out = [], dir = new THREE.Vector3();
  EXPORTING = true;
  for (let i = 0; i <= Math.round(DUR * fps); i++) {
    cameraAt(i / fps);
    camera.getWorldDirection(dir);
    out.push({ x: camera.position.x, y: -camera.position.z, h: camera.position.y,
      pan: THREE.MathUtils.radToDeg(Math.atan2(dir.x, -dir.z)), tilt: THREE.MathUtils.radToDeg(Math.acos(-dir.y)), fov: camera.fov });
  }
  EXPORTING = false;
  return { fps, G_ALT, frames: out };
};
window.READY = true;

window.cues = () => {
  const out = [];
  for (let i = 0; i < Math.round(DUR * 120); i++) {
    const t = i / 120;
    setWorld(t);
    const cam = camera.position, pp = player.g.position;
    const cops3 = [0, 1, 2].map((k) => cops[k].g.visible ? cam.distanceTo(cops[k].g.position) : 999);
    out.push([+t.toFixed(4), SHOTS.indexOf(shotAt(t)), +carPose(t).v.toFixed(2), +carPose(t).slip.toFixed(3), +cam.distanceTo(pp).toFixed(2), ...cops3.map((d) => +d.toFixed(2))]);
  }
  return { rows: out, CRASH_T, IMPACT, DUR, cuts: SHOTS.map((s) => s.t0) };
};
