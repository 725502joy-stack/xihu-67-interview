const PW = 300, PH = 340;

function seeded(a) {
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const f1 = (v) => Math.round(v * 10) / 10;
const pt = (p) => f1(p[0]) + "," + f1(p[1]);
const pathOf = (pts) => "M" + pts.map(pt).join("L") + "Z";
const lineOf = (pts) => "M" + pts.map(pt).join("L");
const svgURI = (inner) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}">${inner}</svg>`)}")`;
function edgePts(a, b, n, off) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, out = [];
  for (let k = 1; k < n; k++) { const t = k / n, o = off(t, k); out.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o]); }
  return out;
}
function sheet(rnd, corners, n = 6, amp = 0.9, closed = true) {
  const out = [];
  corners.forEach((c, i) => {
    out.push(c);
    if (closed || i < corners.length - 1) out.push(...edgePts(c, corners[(i + 1) % corners.length], n, () => (rnd() - 0.5) * amp * 2));
  });
  return out;
}
const bez = (a, c, b, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };
function blob(rnd, cx, cy, r, n = 9, j = 0.3) {
  const p = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, rr = r * (1 - j / 2 + rnd() * j); p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  let d = "M" + pt(p[0]);
  for (let k = 0; k < n; k++) {
    const p0 = p[(k - 1 + n) % n], p1 = p[k], p2 = p[(k + 1) % n], p3 = p[(k + 2) % n];
    d += "C" + pt([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]) + " " + pt([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]) + " " + pt(p2);
  }
  return d + "Z";
}
function crease(a, c, b, op = 1) {
  const d = `M${pt(a)}Q${pt(c)} ${pt(b)}`, d2 = `M${pt([a[0] + 1.3, a[1] + 1.3])}Q${pt([c[0] + 1.3, c[1] + 1.3])} ${pt([b[0] + 1.3, b[1] + 1.3])}`;
  return `<path d="${d}" fill="none" stroke="#fff" stroke-opacity="${0.42 * op}" stroke-width="1.6"/><path d="${d2}" fill="none" stroke="#000" stroke-opacity="${0.14 * op}" stroke-width="1.4"/>`;
}
const holeOf = (x, y, r) => `M${f1(x - r)},${f1(y)}a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 ${-r * 2},0Z`;
const RECT = [[0, 0], [PW, 0], [PW, PH], [0, PH]];

const PAPER_LOOKS = [
  (rnd) => {
    const S = [PW + 3, 206], K = [228, 262], E = [168, PH + 3], ph = rnd() * 6, tear = [], rim = [];
    for (let k = 0; k <= 30; k++) {
      const [x, y] = bez(S, K, E, k / 30);
      const o = Math.sin(k * 0.8 + ph) * 2.4 + (rnd() - 0.5) * 6.5, r = o + 2.2 + rnd() * 4.8;
      tear.push([x + 0.707 * o, y + 0.707 * o]);
      rim.push([x + 0.707 * r, y + 0.707 * r]);
    }
    const body = (t) => pathOf([...sheet(rnd, [[0, 0], [PW, 0]], 6, 0.9, false), ...t, [0, PH]]);
    return {
      pieces: [{ d: body(tear), rim: body(rim) }],
      svg: crease([150, 330], [196, 250], [292, 222], 0.8) + crease([18, 120], [70, 96], [120, 4], 0.5)
    };
  },
  (rnd) => {
    const C = RECT.map(([x, y]) => [x + (rnd() - 0.5) * 5, y + (rnd() - 0.5) * 5]);
    const out = [];
    C.forEach((c, i) => { out.push(c); out.push(...edgePts(c, C[(i + 1) % 4], 11, () => (rnd() - 0.5) * 6)); });
    const cols = 4, rows = 5, G = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const ex = c === 0 || c === cols, ey = r === 0 || r === rows;
      G.push([-14 + c * (PW + 28) / cols + (ex ? 0 : (rnd() - 0.5) * 50), -14 + r * (PH + 28) / rows + (ey ? 0 : (rnd() - 0.5) * 48)]);
    }
    const P = (r, c) => G[r * (cols + 1) + c];
    let s = "", lines = "";
    const tri = (a, b, c) => { const lt = rnd() < 0.5; s += `<path d="M${pt(a)}L${pt(b)}L${pt(c)}Z" fill="${lt ? "#fff" : "#000"}" fill-opacity="${(lt ? 0.05 + rnd() * 0.16 : 0.03 + rnd() * 0.11).toFixed(3)}"/>`; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = P(r, c), b = P(r, c + 1), cc = P(r + 1, c + 1), d = P(r + 1, c);
      if (rnd() < 0.5) { tri(a, b, cc); tri(a, cc, d); if (rnd() < 0.6) lines += crease(a, [(a[0] + cc[0]) / 2, (a[1] + cc[1]) / 2], cc, 0.8); }
      else { tri(a, b, d); tri(b, cc, d); if (rnd() < 0.6) lines += crease(b, [(b[0] + d[0]) / 2, (b[1] + d[1]) / 2], d, 0.8); }
      if (rnd() < 0.35) lines += crease(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b, 0.6);
    }
    return { cls: "pin", pieces: [{ d: pathOf(out) }], svg: s + lines };
  },
  (rnd) => {
    const N = 40, ph1 = rnd() * 6, ph2 = rnd() * 6, base = [];
    for (let k = 0; k <= N; k++) base.push(84 + Math.sin(k / N * Math.PI * 3 + ph1) * 10 + Math.sin(k / N * Math.PI * 9 + ph2) * 4 + (rnd() - 0.5) * 4);
    const arc = (dr) => base.map((r0, k) => { const a = (1 - k / N) * Math.PI / 2, r = r0 + dr(k); return [PW - Math.sin(a) * r, Math.cos(a) * r]; });
    const edge = arc(() => 0), char = arc(() => -(5 + rnd() * 5)), ember = arc(() => -(1.5 + rnd() * 1.5));
    const body = (t) => pathOf([...t, ...sheet(rnd, [[PW, PH], [0, PH], [0, 0]], 6, 0.9, false)]);
    let soot = "";
    for (let k = 0; k < 16; k++) { const kk = Math.floor(rnd() * N), a = (1 - kk / N) * Math.PI / 2, r = base[kk] + 10 + rnd() * 38; soot += `<circle cx="${f1(PW - Math.sin(a) * r)}" cy="${f1(Math.cos(a) * r)}" r="${f1(0.8 + rnd() * 2.2)}" fill="#1d0b02" fill-opacity="${(0.25 + rnd() * 0.45).toFixed(2)}"/>`; }
    const L = lineOf(edge);
    const rimSvg = `<path d="${lineOf(ember)}" fill="none" stroke="#ff4d00" stroke-opacity=".35" stroke-width="6"/><path d="${lineOf(ember)}" fill="none" stroke="#ff8a1f" stroke-opacity=".9" stroke-width="2" stroke-dasharray="14 9 30 6 8 12"/>`;
    return {
      tape: { x: "38%", r: "-6deg" },
      pieces: [{ d: body(edge), rim: body(char), rimBg: `${svgURI(rimSvg)} 0 0 / ${PW}px ${PH}px no-repeat, #170a05` }],
      svg: `<path d="${L}" fill="none" stroke="#7a3a0a" stroke-opacity=".22" stroke-width="84"/><path d="${L}" fill="none" stroke="#5a2606" stroke-opacity=".34" stroke-width="46"/>` +
        `<path d="${L}" fill="none" stroke="#2b1003" stroke-opacity=".6" stroke-width="20"/><path d="${L}" fill="none" stroke="#120601" stroke-opacity=".9" stroke-width="8"/>` + soot +
        crease([10, 330], [60, 250], [40, 170], 0.4)
    };
  },
  (rnd) => {
    const R = 6, CX = 20, down = [[11 + rnd() * 4, 0]], holes = [];
    for (let y = 18; y < PH - 8; y += 26) {
      const notch = rnd() < 0.6;
      const ex = notch ? CX : 8 + rnd() * 5;
      down.push([ex + (rnd() - 0.5) * 3, y - R - 3 - rnd() * 3]);
      if (notch) for (let k = 0; k <= 8; k++) { const f = k / 8 * Math.PI; down.push([CX + Math.sin(f) * R, y - Math.cos(f) * R]); }
      else { down.push([ex + (rnd() - 0.5) * 2, y]); holes.push(holeOf(CX, y, R)); }
      down.push([ex + (rnd() - 0.5) * 3, y + R + 2 + rnd() * 3]);
    }
    down.push([11 + rnd() * 4, PH]);
    const d = pathOf([...sheet(rnd, [[PW, 0], [PW, PH]], 6, 0.9, false), ...down.reverse()]) + holes.join("");
    let s = "";
    for (let y = 66; y < PH; y += 30) s += `<path d="M0,${y}H${PW}" stroke="#3f7fc9" stroke-opacity=".38" stroke-width="1.6"/>`;
    s += `<path d="M54,0V${PH}" stroke="#e0474c" stroke-opacity=".45" stroke-width="1.8"/>`;
    s += `<path d="M262,300l6,13l14,1l-11,9l4,14l-13,-8l-12,8l4,-14l-11,-9l14,-1z" fill="none" stroke="#333" stroke-opacity=".38" stroke-width="2" stroke-linejoin="round"/>`;
    return { tape: { r: "-3deg" }, pieces: [{ d }], svg: s };
  },
  (rnd) => {
    const A = [82, 0], B = [0, 94];
    const dx = B[0] - A[0], dy = B[1] - A[1], t = (-A[0] * dx - A[1] * dy) / (dx * dx + dy * dy);
    const F = [A[0] + dx * t, A[1] + dy * t], O = [2 * F[0], 2 * F[1]];
    const flap = `M${pt(A)}Q${pt([(A[0] + O[0]) / 2 + 4, (A[1] + O[1]) / 2 - 3])} ${pt(O)}Q${pt([(B[0] + O[0]) / 2 - 3, (B[1] + O[1]) / 2 + 4])} ${pt(B)}Z`;
    const sh = (k, op) => `<path d="M${pt(A)}L${pt([O[0] + k, O[1] + k * 1.15])}L${pt(B)}Z" fill="#000" fill-opacity="${op}"/>`;
    const flapSvg = `<defs><linearGradient id="f" gradientUnits="userSpaceOnUse" x1="${f1(F[0])}" y1="${f1(F[1])}" x2="${f1(O[0])}" y2="${f1(O[1])}"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient></defs><path d="${flap}" fill="url(#f)"/>`;
    return {
      tape: { x: "60%", r: "4deg" },
      pieces: [{ d: pathOf(sheet(rnd, [A, [PW, 0], [PW, PH], [0, PH], B], 6, 0.9, false)) }],
      svg: sh(12, 0.12) + sh(6, 0.22) + crease([150, 336], [200, 240], [296, 214], 0.35),
      flap: { d: flap + "", bg: `${svgURI(flapSvg)} 0 0 / ${PW}px ${PH}px no-repeat, color-mix(in srgb, var(--tint) 38%, #f4efe4)` }
    };
  },
  (rnd, card) => {
    let ty = 186;
    const qn = card && card.querySelector(".qn"), qs = card && card.querySelector(".qs");
    if (qn && qs && qn.offsetHeight) ty = Math.round((qn.offsetTop + qn.offsetHeight + qs.offsetTop) / 2);
    const ph = rnd() * 6, tear = [], top = [], bot = [], rimT = [], rimB = [];
    for (let k = 0; k <= 34; k++) {
      const x = -3 + k / 34 * (PW + 6), y = ty + Math.sin(k * 0.55 + ph) * 4 + (rnd() - 0.5) * 7;
      tear.push([x, y]);
      top.push([x, y + (rnd() - 0.5) * 2]);
      bot.push([x, y + (rnd() - 0.5) * 2]);
      rimT.push([x, y + 2 + rnd() * 4.5]);
      rimB.push([x, y - 2 - rnd() * 4.5]);
    }
    const upper = (t) => pathOf([...sheet(rnd, [[0, 0], [PW, 0]], 6, 0.9, false), ...t.slice().reverse()]);
    const lower = (t) => pathOf([...t, [PW, PH], [0, PH]]);
    const tf = "translate(4px, 10px) rotate(1.4deg)", to = `150px ${ty}px`;
    return {
      pieces: [{ d: upper(top), rim: upper(rimT) }, { d: lower(bot), rim: lower(rimB), tf, to }],
      tapes: [{ left: "46px", top: ty - 30 + "px", width: "36px", height: "80px", transform: "rotate(-9deg)" },
        { left: "222px", top: ty - 28 + "px", width: "36px", height: "80px", transform: "rotate(8deg)" }],
      after: () => { if (qs) qs.style.transform = "translate(4px, 10px)"; }
    };
  },
  (rnd) => {
    const ring = (cx, cy, r, a0, a1, w, op) => {
      const p = [];
      for (let k = 0; k <= 56; k++) { const a = a0 + (a1 - a0) * k / 56, rr = r + Math.sin(a * 5 + cx) * 1.8 + (rnd() - 0.5) * 1.4; p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
      return `<path d="${lineOf(p)}" fill="none" stroke="#7a4518" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="round"/>`;
    };
    let s = `<path d="${blob(rnd, 228, 264, 60, 12, 0.06)}" fill="#9a5f2a" fill-opacity=".1"/>`;
    s += ring(228, 264, 62, 0, Math.PI * 2, 4.5, 0.55) + ring(228, 264, 57, 0.4, 5.2, 2, 0.22) + ring(196, 236, 60, 2.3, 4.95, 3.5, 0.36);
    [[72, 306, 5.5], [88, 322, 3], [58, 288, 2.2], [112, 318, 2.6], [46, 316, 1.6], [128, 300, 1.4]].forEach(([x, y, r]) => { s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#7a4518" fill-opacity="${(0.4 + rnd() * 0.2).toFixed(2)}"/>`; });
    return { tape: { x: "44%", r: "-9deg" }, pieces: [{ d: pathOf(sheet(rnd, RECT, 6, 1)) }], svg: s };
  },
  (rnd) => {
    const S = [-26, 216], K = [24, 44], E = [200, -26], curve = [];
    for (let k = 0; k <= 30; k++) curve.push(bez(S, K, E, k / 30));
    const L = lineOf(curve), col = "#FF3D9A";
    let s = [[50, 0.1], [32, 0.2], [20, 0.55], [12, 0.92]].map(([w, o]) => `<path d="${L}" fill="none" stroke="${col}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"/>`).join("");
    for (let k = 0; k < 90; k++) {
      const t = rnd(), [x, y] = bez(S, K, E, t), [x2, y2] = bez(S, K, E, Math.min(1, t + 0.01));
      const L2 = Math.hypot(x2 - x, y2 - y) || 1, o = (rnd() < 0.5 ? -1 : 1) * (16 + rnd() * 26);
      s += `<circle cx="${f1(x - (y2 - y) / L2 * o)}" cy="${f1(y + (x2 - x) / L2 * o)}" r="${f1(0.6 + rnd() * 1.6)}" fill="${col}" fill-opacity="${(0.35 + rnd() * 0.5).toFixed(2)}"/>`;
    }
    [0.12, 0.22, 0.31, 0.42].forEach(t => {
      const [x, y] = bez(S, K, E, t), len = 18 + rnd() * 40;
      s += `<path d="M${f1(x)},${f1(y + 4)}V${f1(y + len)}" stroke="${col}" stroke-opacity=".9" stroke-width="${f1(3 + rnd() * 1.5)}" stroke-linecap="round"/><circle cx="${f1(x)}" cy="${f1(y + len)}" r="3.4" fill="${col}"/>`;
    });
    s += `<path d="M226,334L232,308L245,322L254,302L263,322L276,308L282,334Z" fill="none" stroke="#111" stroke-opacity=".85" stroke-width="5" stroke-linejoin="round"/>` +
      [[232, 300], [254, 293], [276, 300]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#111" fill-opacity=".85"/>`).join("");
    return { tape: { r: "3deg" }, pieces: [{ d: pathOf(sheet(rnd, RECT, 6, 1)) }], svg: s };
  },
  (rnd) => {
    const ph = rnd() * 6;
    const C = [[0, 0], [PW, 0], [PW + 1, PH - 1], [-1, PH + 2]];
    const out = [C[0], ...edgePts(C[0], C[1], 6, () => (rnd() - 0.5) * 1.6), C[1],
      ...edgePts(C[1], C[2], 12, (t) => t > 0.45 ? Math.sin(t * 13 + ph) * 3 * (t - 0.45) * 2 : 0), C[2],
      ...edgePts(C[2], C[3], 16, (t) => Math.sin(t * Math.PI * 3 + ph) * 4.5 + (rnd() - 0.5) * 2), C[3],
      ...edgePts(C[3], C[0], 12, (t) => t < 0.55 ? Math.sin(t * 11 + ph) * 3 * (0.55 - t) * 2 : 0)];
    let s = `<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset=".38" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient></defs><rect width="${PW}" height="${PH}" fill="url(#w)"/>`;
    [[62, 254, 58], [238, 96, 38], [210, 302, 42]].forEach(([x, y, r]) => {
      s += `<path d="${blob(rnd, x, y, r, 10, 0.34)}" fill="#000" fill-opacity=".1" stroke="#5a0a22" stroke-opacity=".42" stroke-width="2.6"/>`;
      s += `<path d="${blob(rnd, x + 3, y + 2, r * 0.78, 9, 0.3)}" fill="none" stroke="#5a0a22" stroke-opacity=".2" stroke-width="1.8"/>`;
    });
    [[116, 58, 1], [252, 206, 0.8], [36, 146, 0.9], [150, 330, 0.7]].forEach(([x, y, k]) => {
      s += `<ellipse cx="${x}" cy="${y}" rx="${f1(6 * k)}" ry="${f1(7.5 * k)}" fill="#000" fill-opacity=".1" stroke="#000" stroke-opacity=".18" stroke-width="1.2"/><circle cx="${f1(x - 2 * k)}" cy="${f1(y - 3 * k)}" r="${f1(1.7 * k)}" fill="#fff" fill-opacity=".75"/>`;
    });
    return {
      tape: { r: "-2deg" }, pieces: [{ d: pathOf(out) }], svg: s,
      after: (card) => { $$(".qn, .qs", card).forEach(e => { e.style.textShadow = "0 0 2px rgba(0,0,0,.5), 0 0 7px rgba(0,0,0,.28)"; }); }
    };
  },
  (rnd) => {
    const sole = "M0,-125C50,-125 56,-62 50,-20C46,10 30,30 32,55C34,86 42,125 0,125C-42,125 -38,86 -34,55C-32,30 -48,10 -50,-20C-56,-62 -50,-125 0,-125Z";
    let tread = "";
    for (let y = -118; y <= 120; y += 13) {
      if (y > 10 && y < 46) continue;
      const p = [];
      for (let x = -60, k = 0; x <= 60; x += 7, k++) p.push([x, y + (k % 2 ? 3.5 : -3.5)]);
      tread += `<path d="${lineOf(p)}" fill="none" stroke="#1e2633" stroke-opacity=".34" stroke-width="4.4"/>`;
    }
    let dust = "";
    for (let k = 0; k < 46; k++) { const a = rnd() * Math.PI * 2, r = 40 + rnd() * 120; dust += `<circle cx="${f1(206 + Math.cos(a) * r * 0.7)}" cy="${f1(262 + Math.sin(a) * r)}" r="${f1(0.6 + rnd() * 1.6)}" fill="#1e2633" fill-opacity="${(0.12 + rnd() * 0.22).toFixed(2)}"/>`; }
    const s = `<defs><clipPath id="s"><path d="${sole}"/></clipPath></defs>${dust}<g transform="translate(208 262) rotate(-28) scale(.92)">` +
      `<path d="${sole}" fill="#1e2633" fill-opacity=".1" stroke="#1e2633" stroke-opacity=".3" stroke-width="6"/><g clip-path="url(#s)">${tread}</g>` +
      `<circle cx="0" cy="88" r="15" fill="none" stroke="#1e2633" stroke-opacity=".22" stroke-width="3"/></g>` + crease([10, 210], [90, 196], [170, 150], 0.5);
    return { tape: { x: "61%", r: "14deg" }, pieces: [{ d: pathOf(sheet(rnd, RECT, 6, 1)) }], svg: s };
  }
];
const GLOSS = "linear-gradient(160deg, rgba(255,255,255,.28), transparent 42%, rgba(0,0,0,.1))";

function paperize(card, i) {
  const L = PAPER_LOOKS[i % PAPER_LOOKS.length](seeded(4242 + i * 97), card);
  const frag = document.createDocumentFragment();
  const layer = (cls, d, css) => {
    const e = document.createElement("i");
    e.className = "ql " + cls;
    e.style.clipPath = `path(evenodd, "${d}")`;
    Object.assign(e.style, css);
    frag.appendChild(e);
    return e;
  };
  L.pieces.forEach(p => layer("qsh", p.rim || p.d, { transform: `translate(13px, 15px) ${p.tf || ""}`, transformOrigin: p.to || "" }));
  L.pieces.forEach(p => { if (p.rim) layer("qrim", p.rim, { transform: p.tf || "", transformOrigin: p.to || "", background: p.rimBg || "" }); });
  L.pieces.forEach((p, k) => layer("qp", p.d, { transform: p.tf || "", transformOrigin: p.to || "", backgroundImage: (k === 0 && L.svg ? svgURI(L.svg) + ", " : "") + GLOSS }));
  if (L.flap) layer("qflap", L.flap.d, { background: L.flap.bg });
  (L.tapes || []).forEach(css => { const t = document.createElement("i"); t.className = "qtape"; Object.assign(t.style, css); frag.appendChild(t); });
  card.prepend(frag);
  if (L.cls) card.classList.add(L.cls);
  const tp = L.tape || {};
  if (tp.x) card.style.setProperty("--tape-x", tp.x);
  if (tp.y) card.style.setProperty("--tape-y", tp.y);
  if (tp.r) card.style.setProperty("--tape-r", tp.r);
  if (tp.w) card.style.setProperty("--tape-w", tp.w);
  if (L.after) L.after(card);
}

const PAPER_IMGS = PAPER_LOOKS.flatMap((make, i) => {
  const L = make(seeded(4242 + i * 97), null);
  const all = [L.svg ? svgURI(L.svg) : "", ...L.pieces.map(p => p.rimBg || ""), L.flap ? L.flap.bg : ""].join(" ");
  return [...all.matchAll(/url\("([^"]+)"\)/g)].map(m => { const img = new Image(); img.src = m[1]; return img; });
});
