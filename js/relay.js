const INHERIT = ["font-family", "font-size", "font-weight", "font-style", "font-synthesis", "line-height", "letter-spacing", "color",
  "-webkit-text-stroke-width", "-webkit-text-stroke-color", "paint-order", "text-shadow", "text-align", "font-variant-numeric",
  "white-space", "--ex", "--tint", "--tc"];
const BOX = ["display", "background-color", "background-image", "background-size", "background-position", "background-repeat",
  "border-radius", "box-shadow", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "flex-direction", "align-items", "justify-content", "gap"];

function killOf(...targets) {
  const set = new Set(targets.flat(Infinity).filter(Boolean));
  if (!set.size) return;
  const list = [...set];
  gsap.globalTimeline.getTweensOf(list).forEach(tw => {
    const ts = tw.targets();
    if (ts.every(t => set.has(t))) tw.kill();
    else tw.kill(list.filter(t => ts.includes(t)));
  });
}

function chainOf(e) {
  let rot = 0, sx = 1, sy = 1;
  for (let n = e; n && n.nodeType === 1 && n !== stage; n = n.parentElement) {
    if (!n._gsap) continue;
    rot += +gsap.getProperty(n, "rotation") || 0;
    sx *= +gsap.getProperty(n, "scaleX");
    sy *= +gsap.getProperty(n, "scaleY");
  }
  return { rot, sx, sy };
}
function geo(e) {
  const r = e.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = FX.scale;
  const c = chainOf(e);
  const w = e.offsetWidth ?? r.width / k, h = e.offsetHeight ?? r.height / k;
  return { x: (r.left + r.width / 2 - s.left) / k, y: (r.top + r.height / 2 - s.top) / k, w: w * Math.abs(c.sx), h: h * Math.abs(c.sy), rot: c.rot };
}
function hold(list) { const l = (list || []).filter(Boolean); l.hold = true; return l; }
function carry(...groups) {
  const reads = groups.map(list => (list || []).filter(e => e && e.isConnected).map(e => {
    const cs = getComputedStyle(e);
    const t3 = e._gsap ? { rotationX: +gsap.getProperty(e, "rotationX") || 0, rotationY: +gsap.getProperty(e, "rotationY") || 0,
      transformPerspective: +gsap.getProperty(e, "transformPerspective") || 0 } : {};
    return { e, g: geo(e), w: e.offsetWidth || 1, h: e.offsetHeight || 1, op: +cs.opacity, hid: cs.visibility === "hidden", t3,
      keep: INHERIT.concat(BOX).map(p => [p, cs.getPropertyValue(p)]) };
  }));
  return reads.map((list, gi) => list.map(({ e, g, w, h, op, hid, t3, keep }) => {
    killOf(e);
    if (groups[gi].hold && e.parentNode) { const ph = e.cloneNode(true); ph.style.visibility = "hidden"; ph.classList.remove("ghost"); e.before(ph); }
    if (e.parentElement === decoEl) transEl.insertBefore(e, transEl.firstChild);
    else transEl.appendChild(e);
    keep.forEach(([p, v]) => { if (v) e.style.setProperty(p, v); });
    Object.assign(e.style, { position: "absolute", left: "0px", top: "0px", right: "auto", bottom: "auto", margin: "0px",
      width: w + 0.5 + "px", height: h + "px", translate: "none", rotate: "none", scale: "none", transition: "none", filter: "none", zIndex: "auto" });
    e.classList.add("ghost");
    gsap.set(e, { clearProps: "transform,transformOrigin" });
    gsap.set(e, { x: g.x - (w + 0.5) / 2, y: g.y - h / 2, rotation: g.rot, scaleX: g.w / w, scaleY: g.h / h, transformOrigin: "50% 50%",
      opacity: op, visibility: hid ? "hidden" : "inherit", ...(t3.rotationX || t3.rotationY ? t3 : {}) });
    return e;
  }));
}
const decoList = () => Array.from(decoEl.children);
function bye(...lists) { lists.flat(2).forEach(e => { if (e && e.remove) { killOf(e); e.remove(); } }); }

function poser(e, ref) {
  if (!ref) gsap.set(e, { transformOrigin: "50% 50%" });
  const home = { x: +gsap.getProperty(e, "x"), y: +gsap.getProperty(e, "y"), rot: +gsap.getProperty(e, "rotation"),
    sx: +gsap.getProperty(e, "scaleX"), sy: +gsap.getProperty(e, "scaleY") };
  const g = ref || geo(e);
  const par = e.parentElement ? chainOf(e.parentElement) : { rot: 0, sx: 1, sy: 1 };
  const a = -par.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const set = gsap.quickSetter(e, "css");
  return {
    el: e, g, home,
    to(P, alpha) {
      const dx = P.x - g.x, dy = P.y - g.y;
      const v = { x: home.x + (dx * cos - dy * sin) / par.sx, y: home.y + (dx * sin + dy * cos) / par.sy,
        rotation: home.rot + (P.rot - g.rot), scaleX: home.sx * P.w / (g.w || 1), scaleY: home.sy * P.h / (g.h || 1) };
      if (alpha !== undefined) v.opacity = alpha;
      set(v);
    },
    land(alpha) {
      gsap.set(e, { x: home.x, y: home.y, rotation: home.rot, scaleX: home.sx, scaleY: home.sy, willChange: "auto",
        ...(alpha !== undefined ? { opacity: alpha } : {}) });
    }
  };
}

function fly(tl, at, dur, A, B, list, o = {}) {
  const ease = typeof o.ease === "function" ? o.ease : gsap.parseEase(o.ease || "inOut");
  const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
  const bend = o.bend || 0, lift = o.lift || 0;
  const cx = (A.x + B.x) / 2 - (dy / L) * bend, cy = (A.y + B.y) / 2 + (dx / L) * bend - lift;
  let dr = B.rot - A.rot;
  dr -= Math.round(dr / 360) * 360;
  const spin = o.spin || 0, pop = o.pop || 0;
  const [i0, i1] = o.fadeIn || [0.1, 0.55], [o0, o1] = o.fadeOut || [0.4, 0.9];
  const ramp = (t, a, b) => t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a);
  const pr = { t: 0 };
  const draw = () => {
    const t = ease(pr.t), u = 1 - t, s = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
    const k = 1 + pop * s;
    const P = { x: u * u * A.x + 2 * u * t * cx + t * t * B.x, y: u * u * A.y + 2 * u * t * cy + t * t * B.y,
      w: Math.max(0.01, (A.w + (B.w - A.w) * t) * k), h: Math.max(0.01, (A.h + (B.h - A.h) * t) * k), rot: A.rot + dr * t + spin * s };
    list.forEach(x => {
      const a = x.fade === "in" ? ramp(pr.t, i0, i1) * (x.a ?? 1) : x.fade === "out" ? (1 - ramp(pr.t, o0, o1)) * x.o0 : undefined;
      x.p.to(P, a);
    });
  };
  tl.call(() => {
    list.forEach(x => {
      x.o0 = +gsap.getProperty(x.p.el, "opacity");
      gsap.set(x.p.el, { willChange: "transform, opacity", ...(x.fade === "in" ? { visibility: "inherit" } : {}) });
    });
    pr.t = 0;
    draw();
  }, [], at)
    .to(pr, { t: 1, duration: dur, ease: "none", onUpdate: draw }, at)
    .call(() => list.forEach(x => {
      const end = x.end || (x.fade === "out" ? "remove" : x.fade === "in" ? "land" : "stay");
      if (end === "remove") bye(x.p.el);
      else if (end === "land") x.p.land(x.fade === "in" ? (x.a ?? 1) : undefined);
    }), [], at + dur);
  return tl;
}

const PUNCT_RE = /^[，。、！？：；「」『』（）…·,.!?:;\s]$/;
function pairText(olds, news) {
  const isP = (e) => PUNCT_RE.test(e.textContent.trim() || " ");
  const used = new Set(), src = [];
  news.forEach((n, i) => {
    if (isP(n)) return;
    const j = olds.findIndex((e, j) => !used.has(j) && e.textContent === n.textContent);
    if (j >= 0) { used.add(j); src[i] = j; }
  });
  const ln = news.length - 1, lo = olds.length - 1;
  if (src[ln] === undefined && isP(news[ln]) && isP(olds[lo]) && !used.has(lo)) src[ln] = lo;
  news.forEach((n, i) => { if (src[i] === undefined) src[i] = Math.min(lo, Math.floor((i + 0.5) * olds.length / news.length)); });
  const dst = olds.map((e, j) => { const i = src.indexOf(j); return i >= 0 ? i : Math.min(ln, Math.floor((j + 0.5) * news.length / olds.length)); });
  return { src, dst };
}
function morphText(tl, at, olds, news, o = {}) {
  if (!olds.length || !news.length) { bye(olds); return; }
  const { src, dst } = pairText(olds, news);
  const op = olds.map(e => poser(e)), np = news.map(e => poser(e));
  const dur = o.dur || 0.9, st = o.stagger ?? 0.035;
  const f = (v, i) => typeof v === "function" ? v(i) : v;
  const opt = (i) => ({ ...o, bend: f(o.bend, i), spin: f(o.spin, i), lift: f(o.lift, i) });
  news.forEach((n, i) => fly(tl, at + st * i, dur, op[src[i]].g, np[i].g, [{ p: np[i], fade: "in" }], opt(i)));
  olds.forEach((e, j) => fly(tl, at + st * dst[j], dur, op[j].g, np[dst[j]].g, [{ p: op[j], fade: "out" }], opt(dst[j])));
}

function floatShape(s) {
  if (FX.reduced) return;
  const k = s.classList.contains("far") ? 0.5 : 1;
  A(gsap.to(s, { y: "+=" + R(-36, 36) * k, x: "+=" + R(-26, 26) * k, rotation: "+=" + R(-18, 18), duration: R(4.5, 7.5) / k, ease: "sine.inOut", repeat: -1, yoyo: true }));
}
function relayDeco(tl, at, olds, news, o = {}) {
  const O = olds.filter(e => e.classList.contains("sh")), N = (news || []).filter(e => e.classList.contains("sh"));
  const extra = olds.filter(e => !O.includes(e));
  const n = Math.min(O.length, N.length);
  const op = O.map(e => poser(e));
  const used = new Set();
  const pairs = [];
  N.slice(0, n).forEach(s => {
    killOf(s);
    const a = o.alpha ? o.alpha(s) : s.classList.contains("far") ? 0.5 : 1;
    gsap.set(s, { autoAlpha: 0, scale: o.scale ? o.scale(s) : 1 });
    const p = poser(s);
    let best = -1, bd = 1e9;
    op.forEach((q, j) => { if (used.has(j)) return; const d = Math.hypot(q.g.x - p.g.x, q.g.y - p.g.y); if (d < bd) { bd = d; best = j; } });
    used.add(best);
    pairs.push([op[best], p, a]);
  });
  pairs.forEach(([q, p, a], k) => {
    const t = at + R(0, o.spread ?? 0.35);
    fly(tl, t, o.dur || 1.05, q.g, p.g, [{ p: q, fade: "out" }, { p, fade: "in", a }],
      { ease: "inOut", spin: R(-140, 140), pop: 0.3, lift: R(-60, 60), fadeIn: [0.25, 0.7], fadeOut: [0.3, 0.75] });
    tl.call(() => (o.after || floatShape)(p.el), [], t + (o.dur || 1.05) + 0.01);
  });
  const left = op.filter((q, j) => !used.has(j)).map(q => q.el).concat(extra);
  left.forEach(e => {
    const t = at + R(0, 0.3);
    tl.to(e, { scale: "*=0.3", rotation: "+=" + R(-120, 120), autoAlpha: 0, duration: R(0.45, 0.7), ease: "power2.in" }, t);
  });
  tl.call(() => bye(left), [], at + 1.1);
}
function fallAway(tl, at, els, o = {}) {
  els.forEach((e, i) => {
    const t = at + (o.stagger ?? 0.04) * i + R(0, 0.05);
    const d = R(0.55, 0.75);
    tl.to(e, { y: "+=" + R(o.dist || 620, (o.dist || 620) + 260), x: "+=" + R(-90, 90), rotation: "+=" + R(-38, 38), duration: d, ease: "power2.in" }, t)
      .to(e, { autoAlpha: 0, duration: 0.25, ease: "none" }, t + d - 0.25);
  });
  tl.call(() => bye(els), [], at + (o.stagger ?? 0.04) * els.length + 0.85);
}
function blastAway(tl, at, els, c, o = {}) {
  els.forEach(e => {
    const g = geo(e), dx = g.x - c.x, dy = g.y - c.y, L = Math.hypot(dx, dy) || 1, d = o.dist || 1500;
    const dur = o.dur || R(0.45, 0.6);
    tl.to(e, { x: "+=" + dx / L * d, y: "+=" + (dy / L * d + R(-80, 80)), rotation: "+=" + R(-90, 90), scale: R(0.7, 1.1), duration: dur, ease: "exit" }, at + R(0, 0.06));
  });
}
function resetChars(chars, alpha = 0) {
  killOf(chars);
  gsap.set(chars, { x: 0, y: 0, rotation: 0, rotationX: 0, rotationY: 0, skewX: 0, scale: 1, scaleX: 1, scaleY: 1, autoAlpha: alpha, filter: "none" });
}
function splitChars(e) { return SplitText.create(e, { type: "chars", charsClass: "sc" }).chars.filter(c => c.textContent.trim()); }
function glyphInk(span, text = span.textContent) {
  const cs = getComputedStyle(span);
  const w = span.offsetWidth, h = span.offsetHeight;
  const probe = document.createElement("i");
  probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
  span.appendChild(probe);
  const box = span.getBoundingClientRect(), base = probe.getBoundingClientRect();
  probe.remove();
  const rg = document.createRange();
  rg.selectNodeContents(span);
  const tb = rg.getBoundingClientRect();
  const k = box.width / w, s = stage.getBoundingClientRect(), K = FX.scale;
  const pad = 24, cv = document.createElement("canvas");
  cv.width = Math.ceil(w + pad * 2);
  cv.height = Math.ceil(h + pad * 2);
  const g = cv.getContext("2d", { willReadFrequently: true });
  g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  g.textBaseline = "alphabetic";
  g.fillStyle = "#000";
  if (cs.letterSpacing && cs.letterSpacing !== "normal" && "letterSpacing" in g) g.letterSpacing = cs.letterSpacing;
  g.fillText(text, pad + (tb.width ? (tb.left - box.left) / k : parseFloat(cs.paddingLeft) || 0), pad + (base.top - box.top) / k);
  const d = g.getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height;
  return {
    W, H, ink: (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 110,
    X: (x) => (box.left - s.left) / K + (x - pad) * k / K, Y: (y) => (box.top - s.top) / K + (y - pad) * k / K, k: k / K
  };
}
function counterOf(span) {
  const G = glyphInk(span);
  let x0 = G.W, x1 = 0, y0 = G.H, y1 = 0;
  for (let y = 0; y < G.H; y += 2) for (let x = 0; x < G.W; x += 2) if (G.ink(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
  let top = cy, bot = cy;
  while (top > y0 && !G.ink(cx, top - 1)) top--;
  while (bot < y1 && !G.ink(cx, bot + 1)) bot++;
  const Lp = [], Rp = [];
  for (let y = top; y <= bot; y += 2) {
    if (G.ink(cx, y)) continue;
    let xl = cx, xr = cx;
    while (xl > x0 && !G.ink(xl - 1, y)) xl--;
    while (xr < x1 && !G.ink(xr + 1, y)) xr++;
    Lp.push([xl, y]);
    Rp.push([xr + 1, y]);
  }
  if (Lp.length < 3) {
    const x = G.X(cx), y = G.Y(cy), rx = (x1 - x0) * G.k * 0.18, ry = (y1 - y0) * G.k * 0.25;
    return { x, y, rx, ry, d: `M${x - rx},${y}a${rx},${ry} 0 1 0 ${rx * 2},0a${rx},${ry} 0 1 0 ${-rx * 2},0Z` };
  }
  const pts = Lp.concat(Rp.reverse()).map(([x, y]) => `${G.X(x).toFixed(1)},${G.Y(y).toFixed(1)}`);
  const mid = Lp[Lp.length >> 1], midR = Rp[Rp.length - 1 - (Lp.length >> 1)];
  return { x: G.X(cx), y: G.Y((top + bot) / 2), rx: (midR[0] - mid[0]) / 2 * G.k, ry: (bot - top) / 2 * G.k, d: "M" + pts.join("L") + "Z" };
}
function dotsOf(span) {
  const G = glyphInk(span);
  const cols = [];
  for (let x = 0; x < G.W; x++) { let hit = false, ys = 0, n = 0; for (let y = 0; y < G.H; y++) if (G.ink(x, y)) { hit = true; ys += y; n++; } cols.push(hit ? ys / n : -1); }
  const out = [];
  let s = -1;
  for (let x = 0; x <= G.W; x++) {
    const on = x < G.W && cols[x] >= 0;
    if (on && s < 0) s = x;
    if (!on && s >= 0) { const m = (s + x - 1) / 2, ys = cols.slice(s, x).reduce((a, b) => a + b, 0) / (x - s); out.push({ x: G.X(m), y: G.Y(ys), r: (x - s) / 2 * G.k }); s = -1; }
  }
  return out;
}


const LG = { HAND: 1.2, END: 2.6 };
TRANS.loadGta = function (mid) {
  const o = ST.parts || {};
  if (!o.bar || !o.label || !o.pct) return TRANS.E(mid);
  const bg = geo(o.bar);
  const veil = el("div", "abs ld2gta-veil", null, transEl);
  const [[bar], [label], [pct]] = carry([o.bar], [o.label], [o.pct]);
  if (!bar || !label || !pct) return TRANS.E(mid);
  const group = [label, pct, bar];
  gsap.set(group, { willChange: "transform, opacity, filter" });

  const N = 15;
  const COL = ["255,244,226", "255,244,226", "255,230,200", "255,70,90", "255,244,226", "90,150,255", "255,236,214", "120,170,255"];
  const tl = gsap.timeline();
  const spots = Array.from({ length: N }, (_, i) => {
    const t = (i + 0.5) / N, sz = R(110, 300, 1);
    const b = el("div", "abs ld2gta-bokeh", `<i class="bk0"></i><i class="bk1"></i>`, transEl);
    b.style.setProperty("--c", COL[i % COL.length]);
    const P0 = { x: bg.x - bg.w / 2 + t * bg.w + R(-30, 30), y: bg.y + R(-26, 26) };
    const P1 = { x: P0.x + R(-90, 90), y: P0.y + R(-70, 70) };
    const cx = 470 + R(-150, 150), cy = 405 + R(-55, 55);
    const P2 = { x: cx, y: cy };
    const P3 = { x: cx + R(400, 460), y: cy + R(10, 40) };
    const big = R(360, 560) / sz;
    gsap.set(b, { width: sz, height: sz, x: P0.x - sz / 2, y: P0.y - sz / 2, autoAlpha: 0, scale: 0.35 });
    const k = { p: 0 };
    const t0 = 0.15 + t * 0.25;
    tl.to(k, {
      p: 1, duration: LG.END - 0.15 - t0, ease: "sine.inOut",
      onUpdate: () => {
        const p = k.p, q = 1 - p;
        const a = q * q * q, b1 = 3 * q * q * p, c = 3 * q * p * p, d = p * p * p;
        gsap.set(b, { x: a * P0.x + b1 * P1.x + c * P2.x + d * P3.x - sz / 2, y: a * P0.y + b1 * P1.y + c * P2.y + d * P3.y - sz / 2 });
      }
    }, t0)
      .to(b, { scale: big * R(1.05, 1.2), duration: LG.END - 0.15 - t0, ease: "power1.inOut" }, t0)
      .to(b, { autoAlpha: R(0.6, 1), duration: 0.7, ease: "sine.out" }, t0)
      .to(b, { autoAlpha: R(0.08, 0.14), duration: 0.9, ease: "sine.inOut" }, LG.HAND + R(-0.1, 0.1))
      .to(b, { autoAlpha: 0, duration: 0.45, ease: "sine.inOut" }, LG.END - 0.5 + R(0, 0.05))
      .to($(".bk1", b), { autoAlpha: 1, duration: 0.7, ease: "sine.inOut" }, LG.HAND + 0.05 + R(0, 0.1))
      .to($(".bk0", b), { autoAlpha: 0, duration: 0.7, ease: "sine.inOut" }, LG.HAND + 0.05 + R(0, 0.1));
    return b;
  });

  const pre = ST.prebuild = membersBuild();
  const step = () => {
    if (ST.prebuild !== pre || pre.next().value === "ready") gsap.ticker.remove(step);
  };
  tl.call(() => gsap.ticker.add(step), [], 0.2);
  tl.call(() => sfx("swish", 0.45), [], 0)
    .to(group, { filter: "blur(18px)", scale: 1.06, duration: 1.0, ease: "sine.in", stagger: 0.06 }, 0)
    .to(group, { autoAlpha: 0, duration: 0.8, ease: "sine.inOut", stagger: 0.06 }, 0.2)
    .to(veil, { autoAlpha: 1, duration: 1.1, ease: "sine.inOut" }, 0.05)
    .call(() => { ST.handoff = spots; mid(); gsap.set(veil, { autoAlpha: 0 }); }, [], LG.HAND)
    .call(() => bye(group, veil), [], LG.HAND + 0.04)
    .call(() => spots.forEach(b => b.remove()), [], LG.END);
  return tl;
};
TRANS.loadGta.quiet = true;

TRANS.joyDive = function (mid) {
  const root = $(".gta", sceneEl), O = root && $$(".joy-word span", root)[1];
  if (!O) return TRANS.E(mid);
  const H = counterOf(O);
  const tl = gsap.timeline();
  const fill = el("div", "abs", null, transEl);
  Object.assign(fill.style, { inset: "0", background: "#000" });
  transEl.appendChild(root);
  root.classList.add("ghost");
  mid();
  gsap.set(root, { clipPath: `path(evenodd, "M-40,-40H1960V1120H-40Z${H.d}")`, transformOrigin: `${H.x}px ${H.y}px`, willChange: "transform", force3D: true });
  const K = 1.15 * Math.max(...[[0, 0], [1920, 0], [0, 1080], [1920, 1080]].map(([px, py]) => Math.hypot((px - H.x) / H.rx, (py - H.y) / H.ry)));
  const layers = SCENE_LAYERS(), S0 = 0.5, D = 1.6;
  gsap.set(layers, { scale: S0, transformOrigin: `${H.x}px ${H.y}px`, willChange: "transform", force3D: true });
  const c = JOY_PUSH * D / Math.log(K);
  const ease = (u) => (1 - Math.cos(Math.PI * u)) / 2 + c * u * (1 - u) * (1 - u);
  const z = { p: 0 };
  tl.to(z, {
    p: 1, duration: D, ease,
    onUpdate: () => { gsap.set(root, { scale: Math.pow(K, z.p) }); gsap.set(layers, { scale: Math.pow(S0, 1 - z.p) }); },
    onComplete: () => gsap.set(layers, { clearProps: "transform,transformOrigin,willChange" })
  }, 0)
    .call(() => sfx("whoosh", 0.9), [], 0.1)
    .to(fill, { autoAlpha: 0, duration: 0.75, ease: "sine.inOut" }, 0.12)
    .call(() => bye(root, fill), [], D + 0.02);
  return tl;
};
TRANS.joyDive.quiet = true;

TRANS.introProfile = function (mid) {
  const o = ST.parts || {};
  if (!o.chars || !o.pill) return TRANS.A(mid);
  const btn = $(".btn", sceneEl);
  const [hero, [pill], lines, btns, deco] = carry(o.chars, [o.pill], o.ps, [btn], decoList());
  const q = hero.pop();
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  killOf([n.title, n.card, n.avatar, ...n.dots]);
  gsap.set(n.title, { autoAlpha: 1, x: 0 });
  resetChars(n.tchars);
  gsap.set(n.dots, { autoAlpha: 0, y: 0 });
  const ox = n.avatar.offsetLeft + n.avatar.offsetWidth / 2, oy = n.avatar.offsetTop + n.avatar.offsetHeight / 2;
  gsap.set(n.card, { autoAlpha: 0, y: 0, rotationX: 0, rotationY: 0, scale: 1, rotation: 2, transformPerspective: 1600, transformOrigin: `${ox}px ${oy}px` });
  gsap.set(n.avatar, { autoAlpha: 0 });
  const av = geo(n.avatar), qg = geo(q), dps = n.dots.map(d => poser(d));
  const tl = gsap.timeline();

  fallAway(tl, 0, lines, { stagger: 0.06 });
  tl.call(() => sfx("drop", 0.5), [], 0.15)
    .to(btns, { scale: 0.6, autoAlpha: 0, duration: 0.22, ease: "out" }, 0);
  relayDeco(tl, 0.05, deco, n.deco);

  tl.to(hero, { scale: "*=1.06", duration: 0.14, ease: "out", stagger: 0.03 }, 0)
    .call(() => sfx("swish", 0.8), [], 0.15);
  morphText(tl, 0.16, hero, n.tchars, { dur: 0.95, stagger: 0.05, lift: 170, spin: (i) => (i % 2 ? 16 : -16), ease: "inOut" });

  const dc = { x: dps.reduce((s, p) => s + p.g.x, 0) / dps.length, y: dps[0].g.y, w: qg.w * 0.16, h: qg.h * 0.16, rot: 200 };
  tl.to(q, { y: "-=110", rotation: -16, duration: 0.3, ease: "out" }, 0.05);
  fly(tl, 0.36, 0.5, { ...qg, y: qg.y - 110, rot: -16 }, dc, [{ p: poser(q), fade: "out" }], { ease: "power2.in", fadeOut: [0.85, 1], lift: 90 });
  tl.call(() => { sfx("pop"); burst(dc.x, dc.y, 12, 0.6); }, [], 0.86);
  dps.forEach((p, i) => fly(tl, 0.86 + i * 0.045, SPRING.springBouncy.duration, { x: dc.x, y: dc.y, w: p.g.w * 0.3, h: p.g.h * 0.3, rot: 0 }, p.g,
    [{ p, fade: "in" }], { ease: "springBouncy", fadeIn: [0, 0.15], lift: 50 }));
  tl.call(() => sfx("blip", 0.5), [], 0.9);

  const pg = geo(pill), pw = pill.offsetWidth, ph = pill.offsetHeight;
  const pr = { t: 0 }, pe = gsap.parseEase("inOut");
  const cxp = av.x - 60, cyp = pg.y + 80;
  tl.to(pill, { color: "rgba(0,0,0,0)", duration: 0.18, ease: "out" }, 0.02)
    .call(() => sfx("zip", 0.6), [], 0.12)
    .to(pr, { t: 1, duration: 0.78, ease: "none", onUpdate() {
      const t = pe(pr.t), u = 1 - t;
      const w = pw + (av.w - pw) * t, h = ph + (av.h - ph) * t;
      const x = u * u * pg.x + 2 * u * t * cxp + t * t * av.x, y = u * u * pg.y + 2 * u * t * cyp + t * t * av.y;
      gsap.set(pill, { width: w, height: h, x: x - w / 2, y: y - h / 2, scaleX: 1, scaleY: 1, rotation: av.rot * t });
    } }, 0.1)
    .to(pill, { scale: 1.12, duration: 0.1, ease: "out" }, 0.88)
    .to(pill, { scale: 1, ...SPRING.springPop }, 0.98);
  tl.fromTo(n.card, { scale: 0.34, rotationY: -32, rotationX: 12 }, { scale: 1, rotationY: 0, rotationX: 0, ...SPRING.springSlow, immediateRender: false }, 0.9)
    .to(n.card, { autoAlpha: 1, duration: 0.15, ease: "out", onStart: () => sfx("flip") }, 0.9)
    .call(() => sfx("thud", 0.6), [], 1.25)
    .to(n.avatar, { autoAlpha: 1, duration: 0.2, ease: "out" }, 1.45)
    .fromTo(n.avatar, { scale: 1.08 }, { scale: 1, ...SPRING.springPop, immediateRender: false }, 1.45)
    .to(pill, { autoAlpha: 0, duration: 0.2, ease: "out" }, 1.5)
    .call(() => { bye(pill, q, btns); n.tl.play("relay"); }, [], 1.72);
  return tl;
};
TRANS.introProfile.quiet = true;

TRANS.profileSchool = function (mid) {
  const o = ST.parts || {};
  if (!o.card || !o.tags) return TRANS.A(mid);
  const t0 = o.tags[0], t0chars = splitChars(t0.children[1]);
  const btn = $(".btn", sceneEl);
  const [[card], [shell], tch, drop, deco] = carry([o.card], [t0], hold(t0chars), [o.title, ...o.tags.slice(1), o.anon, btn], decoList());
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  resetChars(n.chars);
  const rots = [-2, 1.5, -1.5];
  killOf(n.cards);
  gsap.set(n.cards, { autoAlpha: 0, y: 0, scale: 1, rotation: (i) => rots[i], transformPerspective: 1400 });
  const cps = n.cards.map(c => poser(c));
  const cg = geo(card);
  const tl = gsap.timeline();

  fallAway(tl, 0, drop, { stagger: 0.05 });
  tl.call(() => sfx("drop", 0.5), [], 0.12);
  relayDeco(tl, 0.05, deco, n.deco);

  tl.to(shell, { x: "+=30", duration: 0.2, ease: "out" }, 0)
    .to(shell, { scale: 0.8, autoAlpha: 0, duration: 0.3, ease: "out" }, 0.3)
    .call(() => sfx("swish", 0.8), [], 0.12);
  morphText(tl, 0.12, tch, n.chars, { dur: 1.0, stagger: 0.035, lift: 150, spin: (i) => (i % 2 ? 10 : -10) });

  const sx = cg.x - 260, sy = cg.y + 30;
  tl.to(card, { x: "-=260", y: "+=30", rotation: 0, duration: 0.42, ease: "inOut" }, 0)
    .set(card, { transformPerspective: 1400 }, 0)
    .to(card, { rotationY: 90, duration: 0.24, ease: "power2.in", onStart: () => sfx("flip") }, 0.34)
    .set(card, { autoAlpha: 0 }, 0.58);
  const stack = cps.map((p, i) => ({ x: sx + (2 - i) * 7, y: sy - (2 - i) * 8, w: p.g.w * 1.18, h: p.g.h * 1.18, rot: (i - 1) * 3 }));
  tl.call(() => cps.forEach((p, i) => { p.to(stack[i], 1); gsap.set(p.el, { visibility: "inherit", rotationY: -90 }); }), [], 0.58)
    .to(n.cards, { rotationY: 0, duration: 0.24, ease: "out" }, 0.58);
  [2, 1, 0].forEach((i, k) => {
    const t = 0.86 + k * 0.13;
    fly(tl, t, 0.72, stack[i], cps[i].g, [{ p: cps[i], end: "land" }], { ease: "expo", lift: 70, spin: [-14, 8, 12][i] });
    tl.call(() => sfx("swish", 0.5), [], t).call(() => sfx("tap", 0.7), [], t + 0.3);
  });
  tl.call(() => { bye(card, shell); n.tl.play("relay"); }, [], 1.7);
  return tl;
};
TRANS.profileSchool.quiet = true;

TRANS.schoolKick = function (mid) {
  const o = ST.parts || {};
  if (!o.cards || o.cards.length < 3) return TRANS.E(mid);
  const mc = o.cards[1], num = $(".num", mc) || $(".big", mc);
  const btn = $(".btn", sceneEl);
  const [sides, [card], [n87], chars, misc, deco] = carry([o.cards[0], o.cards[2]], [mc], hold([num]), o.chars, [o.note, btn], decoList());
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  if (n.ldIn) n.ldIn.kill();
  gsap.set(n.leader, { autoAlpha: 0, scale: 1 });
  const lg = geo(n.leader);
  const g87 = geo(n87), big = parseFloat(getComputedStyle(n.num).fontSize) / parseFloat(getComputedStyle(n87).fontSize);
  const numRef = { x: lg.x, y: lg.y, w: g87.w * big, h: g87.h * big, rot: 0 };
  const np = poser(n.num, numRef), gp = poser(n87);
  const cp = poser(card), cg = cp.g;
  const C1 = { x: lg.x, y: lg.y, w: cg.w * 1.22, h: cg.h * 1.22, rot: 0 };
  const tl = gsap.timeline();

  sides.forEach((s, i) => tl.to(s, { x: i ? "+=1250" : "-=1250", y: "+=" + R(40, 120), rotation: i ? 32 : -32, duration: 0.55, ease: "power2.in" }, 0.02));
  chars.forEach((c, i) => {
    const t = 0.02 + Math.abs(i - chars.length / 2) * 0.018;
    tl.to(c, { y: "-=" + R(320, 520), x: "+=" + R(-140, 140), rotation: R(-80, 80), autoAlpha: 0, duration: 0.55, ease: "power2.in" }, t);
  });
  tl.to(misc, { autoAlpha: 0, duration: 0.25, ease: "out" }, 0)
    .call(() => sfx("whoosh", 0.8), [], 0.02);
  relayDeco(tl, 0, deco, []);

  fly(tl, 0, 0.5, cg, C1, [{ p: cp }], { ease: "inOut" });
  tl.to(Array.from(card.children), { autoAlpha: 0, duration: 0.22, ease: "out" }, 0.08)
    .call(() => card.classList.add("notape"), [], 0.1)
    .to(card, { borderRadius: "50%", duration: 0.38, ease: "inOut" }, 0.42);
  fly(tl, 0.5, 0.5, C1, lg, [{ p: cp, fade: "out" }], { ease: "inOut", fadeOut: [0.25, 1] });
  tl.to(n.leader, { autoAlpha: 1, duration: 0.4, ease: "out" }, 0.6);
  const rings = $$(".ld-ring", n.leader), hv = [$(".ld-h", n.leader), $(".ld-v", n.leader)];
  tl.fromTo(rings, { scale: 0.7 }, { scale: 1, duration: 0.6, ease: "expo", stagger: 0.08, immediateRender: false }, 0.6)
    .fromTo(hv[0], { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "expo", immediateRender: false }, 0.78)
    .fromTo(hv[1], { scaleY: 0 }, { scaleY: 1, duration: 0.5, ease: "expo", immediateRender: false }, 0.82)
    .set([...rings, ...hv], { clearProps: "transform" }, 1.4);

  const cnt = { v: 87 };
  let shown = 87, frame = 0, beep = 0;
  tl.call(() => { n.num.textContent = "87"; }, [], 0.1)
    .to(cnt, { v: 3, duration: 0.95, ease: "power3.out", onUpdate() {
      const v = Math.round(cnt.v);
      if (v === shown || (++frame % 2 && v > 9)) return;
      shown = v;
      n87.textContent = v;
      n.num.textContent = v;
      const now = performance.now();
      if (now - beep > 70) { beep = now; sfx("tick", 0.4); }
    } }, 0.12);
  fly(tl, 0.12, 0.95, g87, numRef, [{ p: gp, fade: "out" }, { p: np, fade: "in" }], { ease: "inOut", fadeIn: [0.05, 0.4], fadeOut: [0.15, 0.5] });
  tl.call(() => { bye(sides, chars, misc, card); n.tl.play(0); }, [], 1.1);
  return tl;
};
TRANS.schoolKick.quiet = true;

TRANS.kickMenu = function (mid) {
  const o = ST.parts || {};
  if (!o.chars) return TRANS.E(mid);
  const [chars, [rec], [glow]] = carry([...o.chars, o.bang], [o.rec], [o.glow]);
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  resetChars(n.chars);
  killOf([...n.cards, n.prog]);
  gsap.set(n.cards, { autoAlpha: 0, y: 0, scale: 1 });
  gsap.set(n.prog, { autoAlpha: 1, y: 0 });
  gsap.set(n.ptxt, { autoAlpha: 0 });
  gsap.set(n.pbar, { opacity: 0 });
  const cps = n.cards.map(c => poser(c)), pb = poser(n.pbar), rp = poser(rec);
  const tl = gsap.timeline();

  tl.call(() => sfx("swish", 0.8), [], 0.05);
  morphText(tl, 0.06, chars, n.chars, { dur: 1.0, stagger: 0.03, lift: 150, spin: (i) => (i % 2 ? 12 : -12) });
  fly(tl, 0.12, 0.85, rp.g, pb.g, [{ p: rp, fade: "out" }, { p: pb, fade: "in" }], { ease: "inOut", bend: 180, fadeIn: [0.35, 0.8], fadeOut: [0.45, 0.9] });
  tl.call(() => sfx("zip", 0.5), [], 0.15)
    .fromTo(n.ptxt, { autoAlpha: 0, x: 40 }, { autoAlpha: 1, x: 0, duration: 0.5, ease: "expo", immediateRender: false }, 0.8)
    .to(glow, { scale: 0.4, autoAlpha: 0, duration: 0.7, ease: "out" }, 0);

  const C0 = { x: 960, y: 590 };
  const order = cps.map((p, i) => [i, Math.hypot(p.g.x - C0.x, (p.g.y - C0.y) * 1.4)]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
  tl.call(() => { sfx("flip", 0.7); burst(C0.x, C0.y, 16, 0.7); }, [], 0.3);
  order.forEach((i, k) => {
    const p = cps[i], t = 0.3 + k * 0.045;
    fly(tl, t, 0.8, { x: C0.x + R(-30, 30), y: C0.y + R(-20, 20), w: p.g.w * 0.18, h: p.g.h * 0.18, rot: p.g.rot + R(-170, 170) }, p.g,
      [{ p, fade: "in" }], { ease: "expo", fadeIn: [0, 0.18], lift: R(40, 120), pop: 0.12 });
    tl.fromTo(p.el, { rotationX: 80 }, { rotationX: 0, duration: 0.75, ease: "expo", immediateRender: false }, t)
      .call(() => sfx("tap", 0.5), [], t + 0.25);
  });
  tl.call(() => { bye(glow); n.tl.play("relay"); }, [], 1.35);
  return tl;
};
TRANS.kickMenu.quiet = true;

function relayOpen(id, card, v) {
  return OPEN_V[v ?? Math.floor((id - 1) / 2) % OPEN_V.length](id, card);
}
function openStart(card) {
  const cards = $$(".qcard"), others = cards.filter(x => x !== card);
  killOf(cards);
  sfx("click");
  gsap.set(others, { willChange: "transform" });
  const tl = gsap.timeline();
  tl.to(cards, { rotationX: 0, rotationY: 0, duration: 0.15, ease: "out" }, 0);
  return { tl, cards, others, color: card.dataset.color };
}
function openSwap(id, color, keepDeco = true) {
  const deco = keepDeco ? carry(decoList())[0] : [];
  clearScene();
  sceneQuestion(id, color);
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  return { n, deco };
}
function jolt(tl, at, targets, amp = 22, dur = 0.32) {
  const kf = [], STEP = 1 / 40;
  for (let t = 0; t < dur - 1e-6; t += STEP) {
    const f = Math.pow(1 - t / dur, 1.6);
    kf.push({ x: R(-amp, amp) * f, y: R(-amp, amp) * f * 0.7, duration: STEP, ease: "none" });
  }
  kf.push({ x: 0, y: 0, duration: 0.001 });
  tl.to(targets, { keyframes: kf }, at);
}
function speedLines(tl, at, n = 9) {
  const ls = [];
  for (let i = 0; i < n; i++) {
    const l = el("div", "speedline", null, transEl), w = R(500, 1300);
    gsap.set(l, { width: w, height: R(3, 12), x: 1920 + R(0, 300), y: R(60, 1020), opacity: R(0.3, 0.75) });
    tl.to(l, { x: -w - 200, duration: R(0.2, 0.32), ease: "none" }, at + R(0, 0.14));
    ls.push(l);
  }
  tl.call(() => bye(ls), [], at + 0.5);
}

function openRelay(id, card) {
  const color = card.dataset.color;
  const cards = $$(".qcard"), others = cards.filter(x => x !== card);
  killOf(cards);
  sfx("click");
  const c = centerOf(card);
  const tl = gsap.timeline();
  const v = ST.openI = ((ST.openI ?? -1) + 1) % 3;
  tl.to(cards, { rotationX: 0, rotationY: 0, duration: 0.15, ease: "out" }, 0);
  if (v === 0) blastAway(tl, 0.04, others, c, { dur: 0.5 });
  else if (v === 1) tl.to(others, { y: "+=1250", rotation: () => R(-35, 35), duration: 0.46, ease: "power2.in", stagger: { each: 0.015, from: "random" } }, 0.04);
  else tl.to(others, { rotationY: 90, autoAlpha: 0, duration: 0.3, ease: "exit", stagger: { each: 0.03, from: "edges" } }, 0.04);
  tl.to(".mn-title, .progress", { autoAlpha: 0, y: -12, duration: 0.3, ease: "out" }, 0)
    .call(() => sfx("zip", 0.7), [], 0.12)
    .call(() => setBg(color, 0.8), [], 0.15);

  const [[cg]] = carry([card]);
  const cp = poser(cg), g0 = cp.g;
  const C = { x: 960, y: 520, w: g0.w * 2.1, h: g0.h * 2.1, rot: 0 };
  tl.to(cg, { scale: "*=0.94", duration: 0.08, ease: "out" }, 0);
  fly(tl, 0.08, 0.56, { ...g0, w: g0.w * 0.94, h: g0.h * 0.94 }, C, [{ p: cp }], { ease: "inOut", lift: 50 });
  tl.fromTo(cg, { rotationY: 0, transformPerspective: 1200 }, { rotationY: -16, duration: 0.28, ease: "out", yoyo: true, repeat: 1 }, 0.08);

  tl.call(() => {
    const [[qn], [qs], deco] = carry(hold([$(".qn", cg)]), hold([$(".qs", cg)]), decoList());
    clearScene();
    sceneQuestion(id, color);
    const n = ST.parts;
    n.relayed = true;
    n.tl.pause();
    killOf(n.badge);
    gsap.set(n.badge, { autoAlpha: 0, scale: 1, rotation: -4, filter: "none" });
    const bp = poser(n.badge), qp = poser(qn);
    const t2 = tl.inner = gsap.timeline();
    fly(t2, 0, 0.72, qp.g, bp.g, [{ p: qp, fade: "out" }, { p: bp, fade: "in" }], { ease: "inOut", lift: 140, spin: -30, pop: 0.15, fadeIn: [0.2, 0.7], fadeOut: [0.3, 0.8] });
    t2.call(() => { sfx("thud"); n.land(); }, [], 0.7)
      .to(cg, { scaleX: "*=3.6", scaleY: "*=3.6", autoAlpha: 0, duration: 0.6, ease: "expo" }, 0)
      .call(() => sfx("whoosh", 0.6), [], 0)
      .to(qs, { scale: "*=1.25", autoAlpha: 0, duration: 0.55, ease: "out" }, 0.05)
      .call(() => n.tl.play("intro"), [], 0.12)
      .call(() => { bye(cg, qs); ST.locked = false; }, [], 0.95);
    relayDeco(t2, 0, deco, n.deco);
  }, [], 0.66);
  return tl;
}

function openTear(id, card) {
  const { tl, others, color } = openStart(card);
  const c = centerOf(card);
  others.forEach(e => {
    const g = geo(e), d = Math.hypot(g.x - c.x, g.y - c.y);
    tl.to(e, { x: "+=" + (c.x - g.x) * 0.9, y: "+=" + (c.y - g.y) * 0.9, scale: 0.12, rotation: "+=" + R(-140, 140), autoAlpha: 0, duration: 0.36, ease: "power3.in" }, 0.02 + d / 5000);
  });
  tl.to(".mn-title, .progress", { autoAlpha: 0, y: -12, duration: 0.3, ease: "out" }, 0)
    .call(() => sfx("zip", 0.7), [], 0.04)
    .call(() => setBg(color, 0.5), [], 0.12);
  const [[cg]] = carry([card]);
  const cp = poser(cg), g0 = cp.g;
  fly(tl, 0.06, 0.38, g0, { x: 960, y: 540, w: g0.w * 1.8, h: g0.h * 1.8, rot: 0 }, [{ p: cp }], { ease: "inOut", lift: 40, spin: 10 });
  tl.call(() => sfx("rumble", 0.7), [], 0.4)
    .fromTo(cg, { rotation: -2.5 }, { rotation: 2.5, duration: 0.04, ease: "none", yoyo: true, repeat: 4, immediateRender: false }, 0.44)
    .to(cg, { scaleY: "*=1.06", duration: 0.2, ease: "in" }, 0.44)
    .to(cg, { scaleX: "*=4.8", scaleY: "*=4.8", rotation: 0, duration: 0.15, ease: "power3.in" }, 0.62);

  const pts = [];
  for (let x = -60, i = 0; x < 1980; x += R(45, 105), i++) pts.push([x, 540 + R(-30, 30) + (i % 2 ? 16 : -16)]);
  pts.push([1980, 540]);
  const poly = (list) => "polygon(" + list.map(([x, y]) => `${x.toFixed(0)}px ${y.toFixed(0)}px`).join(",") + ")";
  const box = el("div", "tear", null, transEl);
  const half = (top) => {
    const h = el("div", "tear-half", null, box);
    const edge = (dy) => pts.map(([x, y]) => [x, y + dy]);
    const shape = (dy) => top ? poly([[-60, -60], [1980, -60], ...edge(dy).reverse()]) : poly([...edge(dy), [1980, 1140], [-60, 1140]]);
    el("div", "tear-rim", null, h).style.clipPath = shape(top ? 9 : -9);
    const pp = el("div", "tear-paper", null, h);
    pp.style.clipPath = shape(0);
    pp.style.background = color;
    return h;
  };
  const top = half(true), bot = half(false);
  gsap.set(box, { autoAlpha: 0 });
  const SW = 0.77;
  tl.call(() => {
    const { n, deco } = openSwap(id, color);
    gsap.set(box, { autoAlpha: 1 });
    bye(cg);
    sfx("slam", 0.8);
    const t2 = tl.inner = gsap.timeline();
    jolt(t2, 0, box, 18, 0.2);
    t2.call(() => sfx("scratch", 0.9), [], 0.04)
      .to(top, { y: -18, rotation: -0.5, transformOrigin: "0% 50%", duration: 0.08, ease: "out" }, 0.06)
      .to(bot, { y: 18, rotation: 0.4, transformOrigin: "100% 50%", duration: 0.08, ease: "out" }, 0.06)
      .call(() => { sfx("whoosh", 0.9); n.tl.play(0); burst(960, 540, 22, 1.1); }, [], 0.17)
      .to(top, { y: -720, rotation: -7, duration: 0.42, ease: "power2.in" }, 0.17)
      .to(bot, { y: 720, rotation: 5, duration: 0.42, ease: "power2.in" }, 0.17)
      .call(() => { bye(box); ST.locked = false; }, [], 0.62);
    relayDeco(t2, 0.17, deco, n.deco);
  }, [], SW);
  return tl;
}

function openWhip(id, card) {
  const { tl, color } = openStart(card);
  const layers = [sceneEl, decoEl];
  tl.to(card, { scale: 0.9, duration: 0.08, ease: "out" }, 0)
    .to(card, { scale: 1.2, rotation: -5, duration: 0.2, ease: "back.out(3)" }, 0.08)
    .call(() => { sfx("whoosh", 1); setBg(color, 0.5); }, [], 0.24)
    .set(layers, { willChange: "transform" }, 0.2)
    .to(layers, { x: -2500, skewX: 16, duration: 0.3, ease: "power3.in" }, 0.26);
  speedLines(tl, 0.34, 10);
  tl.call(() => {
    gsap.set(layers, { x: 2500, skewX: 16 });
    const { n } = openSwap(id, color, false);
    n.tl.seek("after");
    resetChars(n.chars, 1);
    gsap.set(n.badge, { autoAlpha: 1, scale: 1, rotation: -4, filter: "none" });
    const t2 = tl.inner = gsap.timeline();
    t2.to(layers, { x: 0, duration: 0.55, ease: "back.out(0.9)" }, 0)
      .fromTo(n.chars, { x: 320, skewX: -20 }, { x: 0, skewX: 0, duration: 0.6, ease: "expo", stagger: 0.007 }, 0)
      .fromTo(n.badge, { x: 260 }, { x: 0, duration: 0.5, ease: "expo" }, 0)
      .call(() => n.land(), [], 0.17)
      .call(() => n.tl.play(), [], 0.45)
      .to(layers, { skewX: -7, duration: 0.2, ease: "out" }, 0)
      .to(layers, { skewX: 0, ...SPRING.springBouncy }, 0.2)
      .call(() => { sfx("slam", 0.8); shake(40); }, [], 0.16)
      .call(() => { gsap.set(layers, { clearProps: "transform,willChange" }); ST.locked = false; }, [], 1.05);
  }, [], 0.56);
  return tl;
}

function openShatter(id, card) {
  const { tl, others, color } = openStart(card);
  tl.to(".mn-title, .progress", { autoAlpha: 0, y: -12, duration: 0.3, ease: "out" }, 0)
    .call(() => setBg(color, 0.5), [], 0.1);
  const [[cg], og] = carry([card], others);
  const cp = poser(cg), g0 = cp.g;
  const back = { ...g0, w: g0.w * 0.8, h: g0.h * 0.8, rot: g0.rot - 10 };
  tl.to(cg, { scaleX: "*=0.8", scaleY: "*=0.8", rotation: "-=10", duration: 0.14, ease: "out" }, 0)
    .call(() => sfx("whoosh", 0.8), [], 0.12);
  fly(tl, 0.16, 0.28, back, { x: 960, y: 540, w: g0.w * 1.75, h: g0.h * 1.75, rot: R([-5, 5]) }, [{ p: cp }], { ease: "power3.in", lift: -30 });
  tl.to(og, { scale: 0.94, duration: 0.25, ease: "out" }, 0.12);
  const HIT = 0.44;
  blastAway(tl, HIT, og, { x: 960, y: 540 }, { dist: 1800, dur: 0.55 });
  tl.call(() => {
    sfx("boom", 0.8); sfx("slam", 0.7);
    const shards = shatter(cg, 3, 2);
    bye(cg);
    const { n, deco } = openSwap(id, color);
    const ring = (col, delay, s) => {
      const r = el("div", "shock-ring", null, transEl);
      r.style.borderColor = col;
      return [r, delay, s];
    };
    const rings = [ring("#ECEAE4", 0, 2.6), ring(color, 0.07, 2.2)];
    transEl.append(...shards);
    flash(0.9);
    const t2 = tl.inner = gsap.timeline();
    hitStop(60, () => { shake(50); burst(960, 540, 26, 1.3); });
    rings.forEach(([r, d, s]) => t2.fromTo(r, { scale: 0.12, opacity: 1 }, { scale: s, opacity: 0, duration: 0.6, ease: "expo" }, d));
    shards.forEach(s => {
      const k = s._k, L = Math.hypot(k.x, k.y) || 1, d = R(500, 1100);
      t2.to(s, { x: "+=" + (k.x / L * d), y: "+=" + (k.y / L * d * 0.8 + R(150, 420)), rotation: "+=" + R(-300, 300),
        scale: R(0.7, 1.5), duration: R(0.7, 1), ease: "power3.out" }, 0)
        .to(s, { opacity: 0, duration: 0.3, ease: "none" }, R(0.4, 0.6));
    });
    t2.call(() => n.tl.play(0), [], 0.05)
      .call(() => { bye(shards, og, rings.map(r => r[0])); ST.locked = false; }, [], 1.05);
    relayDeco(t2, 0.1, deco, n.deco);
  }, [], HIT);
  return tl;
}
function shatter(e, cols, rows) {
  const w = e.offsetWidth, h = e.offsetHeight;
  const V = [];
  for (let j = 0; j <= rows; j++) {
    V[j] = [];
    for (let i = 0; i <= cols; i++) {
      const ex = i === 0 || i === cols, ey = j === 0 || j === rows;
      V[j][i] = [i * w / cols + (ex ? 0 : R(-0.3, 0.3) * w / cols), j * h / rows + (ey ? 0 : R(-0.3, 0.3) * h / rows)];
    }
  }
  const T = { x: +gsap.getProperty(e, "x"), y: +gsap.getProperty(e, "y"), rot: +gsap.getProperty(e, "rotation"),
    sx: +gsap.getProperty(e, "scaleX"), sy: +gsap.getProperty(e, "scaleY") };
  const a = T.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  const M = (vx, vy) => [cos * vx * T.sx - sin * vy * T.sy, sin * vx * T.sx + cos * vy * T.sy];
  const tris = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const p = V[j][i], q = V[j][i + 1], r = V[j + 1][i + 1], s = V[j + 1][i];
    if (R(0, 1) < 0.5) tris.push([p, q, r], [p, r, s]); else tris.push([p, q, s], [q, r, s]);
  }
  return tris.map(tri => {
    const box = document.createElement("div");
    box.className = "shard";
    Object.assign(box.style, { width: w + "px", height: h + "px", clipPath: "polygon(" + tri.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",") + ")" });
    const cl = e.cloneNode(true);
    cl.style.transform = "none";
    cl.style.willChange = "auto";
    box.appendChild(cl);
    const kx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, ky = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
    const [mx, my] = M(w / 2 - kx, h / 2 - ky);
    gsap.set(box, { x: T.x + (w / 2 - kx) - mx, y: T.y + (h / 2 - ky) - my, rotation: T.rot, scaleX: T.sx, scaleY: T.sy, transformOrigin: `${kx}px ${ky}px` });
    const [ox, oy] = M(kx - w / 2, ky - h / 2);
    box._k = { x: ox, y: oy };
    return box;
  });
}

function openBlinds(id, card) {
  const { tl, others, color } = openStart(card);
  tl.to(others, { scale: 0.6, autoAlpha: 0, duration: 0.3, ease: "exit", stagger: { each: 0.02, from: "random" } }, 0.04)
    .to(".mn-title, .progress", { autoAlpha: 0, y: -12, duration: 0.3, ease: "out" }, 0)
    .call(() => setBg(color, 0.5), [], 0.1);
  const [[cg]] = carry([card]);
  const cp = poser(cg), g0 = cp.g;
  fly(tl, 0.06, 0.4, g0, { x: 960, y: 540, w: g0.w * 1.6, h: g0.h * 1.6, rot: 0 }, [{ p: cp }], { ease: "inOut", lift: 30, spin: -8 });
  const N = 8, W = 1920 / N;
  const box = el("div", "blinds", null, transEl);
  const dark = `color-mix(in srgb, ${color} 84%, #000)`;
  const strips = [];
  for (let i = 0; i < N; i++) {
    const s = el("div", "blind", null, box);
    Object.assign(s.style, { left: (i * W).toFixed(1) + "px", width: (W + 1).toFixed(1) + "px", background: i % 2 ? dark : color });
    gsap.set(s, { yPercent: i % 2 ? 104 : -104 });
    strips.push(s);
  }
  const ring = (i) => Math.abs(i - (N - 1) / 2);
  strips.forEach((s, i) => {
    const t = 0.2 + (N / 2 - 0.5 - ring(i)) * 0.06;
    tl.to(s, { yPercent: 0, duration: 0.24, ease: "power4.in" }, t)
      .call(() => sfx("tap", 0.7), [], t + 0.23);
  });
  const SW = 0.2 + (N / 2 - 0.5) * 0.06 + 0.24;
  tl.call(() => {
    sfx("slam", 0.8);
    bye(cg);
    const { n, deco } = openSwap(id, color);
    killOf(n.badge);
    gsap.set(n.badge, { autoAlpha: 0, scale: 1, rotation: -4, filter: "none" });
    const big = el("div", "abs qbadge qbig", `Q${id}`, box);
    gsap.set(big, { x: 960 - big.offsetWidth / 2, y: 540 - big.offsetHeight / 2, rotation: -6 });
    const bp = poser(n.badge), qp = poser(big);
    const t2 = tl.inner = gsap.timeline();
    t2.fromTo(big, { scale: 2.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.17, ease: "power3.in" }, 0.02)
      .call(() => { sfx("boom", 0.7); flash(0.5); burst(960, 540, 20, 1); }, [], 0.19);
    jolt(t2, 0.19, box, 26, 0.3);
    t2.call(() => sfx("shutter", 0.9), [], 0.4);
    strips.forEach((s, i) => {
      t2.to(s, { rotationY: i < N / 2 ? -92 : 92, yPercent: i % 2 ? 22 : -22, transformPerspective: 1400, transformOrigin: i < N / 2 ? "0% 50%" : "100% 50%",
        duration: 0.26, ease: "power1.in" }, 0.42 + ring(i) * 0.03);
    });
    fly(t2, 0.48, 0.5, qp.g, bp.g, [{ p: qp, fade: "out" }, { p: bp, fade: "in" }], { ease: "inOut", lift: 80, spin: -24, pop: 0.1, fadeIn: [0.55, 0.9], fadeOut: [0.65, 0.95] });
    t2.call(() => n.tl.play("intro"), [], 0.7)
      .call(() => { sfx("thud"); n.land(); }, [], 0.96)
      .call(() => { bye(box); ST.locked = false; }, [], 1.02);
    relayDeco(t2, 0.45, deco, n.deco);
  }, [], SW);
  return tl;
}
const OPEN_V = [openRelay, openTear, openWhip, openShatter, openBlinds];

TRANS.panelMenu = function (mid) {
  const o = ST.parts || {};
  if (!o.badge) return TRANS.A(mid);
  const panel = o.panel && o.panel.isConnected ? o.panel : null;
  const qchars = !panel && o.chars ? o.chars.filter(c => c.isConnected) : [];
  const big = panel || (qchars.length ? null : o.qt);
  const small = o.small && o.small.isConnected ? o.small : null;
  const rest = [o.avatar, ...$$(".btn, .a-prop, .bubble, .q-icon", sceneEl)].filter(e => e && e.isConnected && e !== big);
  const [[bigG], [badge], smallG, restG, chs, deco] = carry(big ? [big] : [], [o.badge], [small], rest, qchars, decoList());
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  const tl = gsap.timeline();
  tl.call(() => sfx("zip", 0.6), [], 0.02);
  fallAway(tl, 0, restG, { stagger: 0.04, dist: 500 });
  relayDeco(tl, 0.05, deco, n.deco);
  const back = n.back;
  const olds = [bigG, badge, ...smallG, ...chs].filter(Boolean);
  if (!back) {
    tl.to(olds, { autoAlpha: 0, scale: 0.9, duration: 0.3, ease: "out" }, 0)
      .call(() => { bye(olds); n.tl.play(0); }, [], 0.3);
    return tl;
  }
  const qn = $(".qn", back), qs = $(".qs", back);
  gsap.set([qn, qs], { autoAlpha: 0 });
  const bp = geo(back), qnp = poser(qn), qsp = poser(qs), bd = poser(badge);
  if (bigG) {
    const bg = poser(bigG);
    if (panel) tl.to($(".tw-view", bigG) || [], { autoAlpha: 0, duration: 0.18, ease: "out" }, 0);
    fly(tl, 0.08, 0.6, bg.g, bp, [{ p: bg, fade: "out" }], { ease: "inOut", fadeOut: [0.6, 1] });
  }
  tl.call(() => sfx("swish", 0.6), [], 0.1);
  if (chs.length) {
    gsap.set(qs, { autoAlpha: 1 });
    const qsc = splitChars(qs);
    resetChars(qsc);
    morphText(tl, 0.05, chs, qsc, { dur: 0.75, stagger: 0.022, lift: (i) => 40 + (i % 4) * 22, spin: (i) => (i % 2 ? 14 : -14), pop: 0.12 });
  }
  fly(tl, 0.04, 0.66, bd.g, qnp.g, [{ p: bd, fade: "out" }, { p: qnp, fade: "in" }], { ease: "inOut", spin: 24, lift: -80, fadeIn: [0.45, 0.9], fadeOut: [0.55, 0.95] });
  if (smallG.length) {
    const sp = poser(smallG[0]);
    fly(tl, 0.06, 0.64, sp.g, qsp.g, [{ p: sp, fade: "out" }, { p: qsp, fade: "in" }], { ease: "inOut", fadeIn: [0.45, 0.9], fadeOut: [0.4, 0.85] });
  } else if (!chs.length) tl.to(qs, { autoAlpha: 1, duration: 0.3, ease: "out" }, 0.45);
  tl.call(() => n.tl.play(0), [], chs.length ? 0.93 : 0.72);
  return tl;
};
TRANS.panelMenu.quiet = true;

TRANS.choiceQ11 = function (mid) {
  const ok = $(".choice.ok", sceneEl);
  if (!ok) return TRANS.E(mid);
  const chs = splitChars($(".ch-t", ok));
  const rest = $$(".choice, .ch-title", sceneEl).filter(e => e !== ok);
  const [restG, [shell], [key], chars, deco] = carry(rest, [ok], hold([$(".ch-k", ok)]), hold(chs), decoList());
  const sc = geo(shell);
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.kill();
  resetChars(n.chars);
  const tl = gsap.timeline();
  fallAway(tl, 0, restG, { stagger: 0.05 });
  tl.to(key, { scale: "*=1.5", rotation: 30, autoAlpha: 0, duration: 0.4, ease: "out" }, 0.05)
    .to(shell, { scale: "*=1.08", autoAlpha: 0, duration: 0.6, ease: "out" }, 0.3)
    .call(() => sfx("whoosh", 0.7), [], 0.05);
  morphText(tl, 0.08, chars, n.chars, { dur: 1.05, stagger: 0.018, lift: (i) => 60 + (i % 5) * 26, bend: (i) => (i % 2 ? 50 : -50), spin: (i) => (i % 3 - 1) * 24,
    fadeIn: [0.3, 0.75], fadeOut: [0.35, 0.8] });
  tl.call(() => sfx("type", 0.6), [], 0.6).call(() => sfx("type", 0.6), [], 0.9).call(() => sfx("type", 0.6), [], 1.2);
  const stars = n.stars;
  const twinkle = (s) => { if (!FX.reduced) A(gsap.to(s, { autoAlpha: R(0.6, 1), scale: R(0.8, 1.2), duration: R(0.8, 2), ease: "sine.inOut", yoyo: true, repeat: -1 })); };
  const fromDeco = stars.slice(0, deco.filter(e => e.classList.contains("sh")).length);
  relayDeco(tl, 0.1, deco, fromDeco, { alpha: () => 0.4, scale: () => 0.6, after: twinkle });
  const rest2 = stars.slice(fromDeco.length);
  rest2.forEach(s => { killOf(s); gsap.set(s, { autoAlpha: 0, scale: 0.6 }); });
  tl.call(() => { sfx("sparkle", 0.8); burst(sc.x, sc.y, 20, 0.9); }, [], 0.35);
  rest2.forEach(s => {
    const p = poser(s), t = 0.35 + R(0, 0.3);
    fly(tl, t, 0.95, { x: sc.x + R(-200, 200), y: sc.y + R(-60, 60), w: p.g.w * 0.2, h: p.g.h * 0.2, rot: R(-180, 180) }, p.g,
      [{ p, fade: "in", a: 0.4 }], { ease: "expo", fadeIn: [0, 0.2] });
    tl.call(() => twinkle(s), [], t + 0.96);
  });
  tl.call(() => { bye(key, shell); n.ready(); }, [], 1.45);
  return tl;
};
TRANS.choiceQ11.quiet = true;

TRANS.goldenThanks = function (mid) {
  const o = ST.parts || {};
  const g = o.golden;
  if (!g || !g.isConnected) return TRANS.E(mid);
  const btn = $(".btn", sceneEl), label = btn && $(".btn-label", btn);
  const bch = label ? splitChars(label) : [];
  const [[gG], stars, [btnG], gch, bchars, deco] = carry([g], $$(".sh", g), [btn], hold(o.gchars), hold(bch), decoList());
  mid();
  const n = ST.parts;
  n.relayed = true;
  n.tl.pause();
  resetChars(n.chars);
  const tl = gsap.timeline();
  tl.to(btnG, { scale: 0.7, autoAlpha: 0, duration: 0.3, ease: "out" }, 0.08)
    .to($("path", gG) || [], { drawSVG: "100% 100%", duration: 0.5, ease: "inOut" }, 0)
    .to(gG, { autoAlpha: 0, duration: 0.8, ease: "inOut" }, 0.2)
    .call(() => sfx("swish", 0.8), [], 0.05);
  morphText(tl, 0.05, [...gch, ...bchars], n.chars, { dur: 1.1, stagger: 0.045, lift: 110, spin: (i) => (i % 2 ? 18 : -18), pop: 0.1 });
  relayDeco(tl, 0.1, [...stars, ...deco], n.deco);
  tl.call(() => { bye(btnG, gG); n.tl.play("landed"); }, [], 1.62);
  return tl;
};
TRANS.goldenThanks.quiet = true;

TRANS.rollUp = function (mid) {
  const o = ST.parts || {};
  if (!o.t) return TRANS.E(mid);
  const [[t], btns, deco] = carry([o.t], [$(".btn", sceneEl)], decoList());
  mid();
  const n = ST.parts;
  n.roll.pause();
  const P = 820, D = ROLL_IN.D, Y = ROLL_IN.Y, v = CR_SPEED * D / P;
  const ease = (x) => -2 * x * x * x + 3 * x * x + v * (x * x * x - x * x);
  const tl = gsap.timeline();
  gsap.set(n.cr, { y: Y + P });
  tl.call(() => sfx("swish", 0.7), [], 0)
    .to([t, ...btns], { y: "-=" + P, duration: D, ease }, 0)
    .to(deco, { y: "-=" + P * 1.35, duration: D, ease }, 0)
    .to(n.cr, { y: Y, duration: D, ease }, 0);
  n.stars.forEach(s => { const y = +gsap.getProperty(s, "y"); tl.fromTo(s, { y: y + P * 0.65 }, { y, duration: D, ease, immediateRender: true }, 0); });
  tl.call(() => { bye(t, btns, deco); n.roll.time((1080 - Y) / CR_SPEED).play(); }, [], D);
  return tl;
};
TRANS.rollUp.quiet = true;

TRANS.starDots = function (mid) {
  const [stars] = carry(decoList().filter(e => e.classList.contains("sh")));
  mid();
  const n = ST.parts;
  if (!n.w) { bye(stars); return gsap.timeline(); }
  killOf(n.w);
  gsap.set(n.w, { autoAlpha: 0, y: 0, filter: "none" });
  const dots = dotsOf(n.w).slice(-6);
  const tl = gsap.timeline();
  const sp = stars.map(s => poser(s));
  const used = new Set();
  dots.forEach((d, k) => {
    let best = -1, bd = 1e9;
    sp.forEach((p, j) => { if (used.has(j)) return; const dd = Math.hypot(p.g.x - d.x, p.g.y - d.y); if (dd < bd) { bd = dd; best = j; } });
    if (best < 0) return;
    used.add(best);
    const p = sp[best], t = 0.1 + k * 0.08;
    fly(tl, t, 1.6, p.g, { x: d.x, y: d.y, w: d.r * 4.2, h: d.r * 4.2, rot: p.g.rot + 220 }, [{ p, fade: "out" }],
      { ease: "inOut", fadeOut: [0.88, 1], lift: R(-120, 120), bend: R(-160, 160) });
  });
  sp.forEach((p, j) => { if (!used.has(j)) tl.to(p.el, { autoAlpha: 0, scale: "*=0.4", duration: R(0.8, 1.4), ease: "sine.inOut" }, R(0, 0.8)); });
  tl.call(() => sfx("sparkle", 0.6), [], 1.55)
    .to(n.w, { autoAlpha: 1, duration: 0.5, ease: "out", onStart: () => sfx("chime", 0.8) }, 1.62)
    .call(() => bye(stars), [], 2.3);
  return tl;
};
TRANS.starDots.quiet = true;

TRANS.implode = function (mid, from) {
  const pb = $(".play-btn", sceneEl);
  const c = pb ? centerOf(pb) : from || { x: 960, y: 540 };
  const [els, deco] = carry([pb, ...$$(".play-ring, .play-cap, .play-hint, .btn", sceneEl)], decoList());
  const tl = gsap.timeline();
  tl.call(() => sfx("zip", 0.8), [], 0);
  [...els, ...deco].forEach(e => {
    const p = poser(e);
    fly(tl, R(0, 0.12), 0.55, p.g, { x: c.x, y: c.y, w: p.g.w * 0.04, h: p.g.h * 0.04, rot: p.g.rot - R(180, 360) }, [{ p, fade: "out" }], { ease: "dive", fadeOut: [0.7, 1], bend: R(-120, 120) });
  });
  tl.call(() => {
    flash(0.6);
    sfx("boom", 0.5);
    ripple(c.x, c.y, { size: 300, scale: 5 });
    mid();
    const n = ST.parts;
    if (!n.cards) return;
    n.relayed = true;
    n.tl.pause();
    killOf(n.cards);
    gsap.set(n.cards, { autoAlpha: 0, y: 0, scale: 1 });
    const t2 = tl.inner = gsap.timeline();
    n.cards.forEach((card, i) => {
      const p = poser(card), t = i * 0.035;
      fly(t2, t, 0.8, { x: c.x, y: c.y, w: p.g.w * 0.12, h: p.g.h * 0.12, rot: R(-180, 180) }, p.g, [{ p, fade: "in" }], { ease: "expo", fadeIn: [0, 0.2], lift: R(40, 140) });
    });
    t2.call(() => n.tl.play(0), [], 0.2);
  }, [], 0.68);
  return tl;
};
TRANS.implode.quiet = true;
