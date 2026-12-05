/*!
 * 液態玻璃的「折射」：玻璃邊緣會把後面的畫面往外拉、彎一點，像真的厚玻璃
 *
 * 折射公式移植自 liquid-glass-js (https://github.com/dashersw/liquid-glass-js)
 * Copyright (c) 2025 Armagan Amcalar, MIT License. Permission is hereby granted,
 * free of charge, to any person obtaining a copy of that software to deal in it
 * without restriction, provided this notice travels with it; it is provided
 * "as is", without warranty of any kind.
 *
 * 做法：每種大小的玻璃算一張「位移貼圖」，做成 SVG 濾鏡，
 * 再用 backdrop-filter: url(#…) 套在玻璃後面的畫面上。
 * 只有 Chrome／Edge 畫得出來；其他瀏覽器、手機、省電版（內顯）、低效能模式維持 CSS 的毛玻璃。
 */
const LiquidGlass = (() => {
  /* 會折射的玻璃（大的、少量的）；小標籤、貼紙這種大量又小的不做，只用 CSS 毛玻璃 */
  /* 要讀字的大面板（回答框、警告視窗…）上面有一層霧，折射看不出來又很貴，所以不做 */
  const SELECTOR = [
    ".btn", ".play-btn", ".qcard", ".stat-card", ".card", ".qbadge",
    ".avatar-mini", ".mb-nick", ".mb-bio", ".dvd67"
  ].join(",");

  const PRESET = {
    edgeIntensity: 0.015, rimIntensity: 0.028, baseIntensity: 0.05,
    edgeDistance: 0.5, rimDistance: 1.7, baseDistance: 0.2,
    cornerBoost: 0.06, rippleEffect: 0.26, blurRadius: 2, warp: false
  };
  const SUPERSAMPLE = 2;
  /* 位移圖每一幀都要重新讀一次，圖越大越卡（實測：一張超過約 2 萬像素，十張卡就會從 200 fps 掉到 20 fps）
     所以每張圖最多 2 萬像素，大的玻璃就用比較粗的圖，瀏覽器會自己拉伸 */
  const MAX_MAP_PX = 20000;
  const BLUR_STD_PER_RADIUS = 0.35;
  /* 整個畫面固定是 1920×1080 再縮放，所以「頁面大小」就是舞台大小 */
  const PAGE_W = 1920, PAGE_H = 1080;
  /* 離邊緣超過這麼多 px 的地方位移幾乎是 0，直接跳過不算（省很多時間） */
  const BAND = 26;
  const MAX_CACHE = 48;

  const ok = (() => {
    const brands = navigator.userAgentData && navigator.userAgentData.brands;
    const chromium = brands
      ? brands.some(b => /Chromium|Google Chrome|Microsoft Edge/i.test(b.brand))
      : /Chrome\//.test(navigator.userAgent);
    return chromium && !/Mobile|Android/.test(navigator.userAgent);
  })();

  const filters = new Map();   /* key → { id, node, refs, used } */
  const live = new Map();      /* 元素 → key */
  let defs = null, nextId = 0, ro = null, mo = null;
  const pending = new Set();
  let raf = 0;

  function ensureDefs() {
    if (!defs || !defs.isConnected) {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("width", "0");
      svg.setAttribute("height", "0");
      svg.setAttribute("aria-hidden", "true");
      svg.style.position = "fixed";
      svg.appendChild(document.createElementNS(ns, "defs"));
      document.body.appendChild(svg);
      defs = svg;
      filters.clear();
    }
    return defs.firstChild;
  }

  /* 百分比要乘上同一個方向的邊長（橫半徑乘寬、直半徑乘高） */
  function resolveRadius(computed, w, h) {
    const v = parseFloat(computed) || 0;
    return computed.trim().endsWith("%") ? (v / 100) * Math.min(w, h) : v;
  }
  const clampByte = v => Math.max(0, Math.min(255, Math.round(v)));

  /* corners：[左上, 右上, 右下, 左下]，每個角 [橫半徑, 直半徑]（形狀不一樣的卡片，折射也跟著形狀走） */
  function buildMap(w, h, corners, cfg) {
    const ss = Math.max(0.08, Math.min(SUPERSAMPLE, Math.sqrt(MAX_MAP_PX / (w * h))));
    const bw = Math.max(1, Math.round(w * ss));
    const bh = Math.max(1, Math.round(h * ss));
    const minDim = Math.min(w, h);
    const dx = new Float32Array(bw * bh);
    const dy = new Float32Array(bw * bh);
    let maxAbs = 0;

    for (let py = 0; py < bh; py++) {
      const top = py + 0.5 < bh / 2;
      const cy = (py + 0.5) / bh;
      for (let px = 0; px < bw; px++) {
        const left = px + 0.5 < bw / 2;
        const c = corners[top ? (left ? 0 : 1) : (left ? 3 : 2)];
        const r = c[0] * ss, k = c[0] > 0 && c[1] > 0 ? c[0] / c[1] : 1;
        /* 橢圓的角：把直的方向壓成圓再算距離（近似，邊緣附近夠準） */
        const tx = Math.abs(px + 0.5 - bw / 2) - (bw / 2 - r);
        const ty = (Math.abs(py + 0.5 - bh / 2) - (bh / 2 - c[1] * ss)) * k;
        const outside = Math.hypot(Math.max(tx, 0), Math.max(ty, 0));
        const inside = Math.min(Math.max(tx, ty), 0);
        const distPx = Math.max(-(outside + inside - r), 0) / ss;
        if (distPx > BAND + 1 / ss) continue;   /* 中間：不扭曲，字才看得清楚 */

        const cx = (px + 0.5) / bw;
        const edgeFall = Math.exp(-distPx * cfg.edgeDistance);
        const rimFall = Math.exp(-distPx * cfg.rimDistance);
        const baseFall = 1 - Math.exp(-distPx * cfg.baseDistance);
        const total = (cfg.warp ? baseFall * cfg.baseIntensity : 0)
          + edgeFall * cfg.edgeIntensity + rimFall * cfg.rimIntensity;

        let nx = cx - 0.5, ny = cy - 0.5;
        const len = Math.hypot(nx, ny);
        if (len > 0) { nx /= len; ny /= len; }
        const cornerNorm = Math.max(Math.min(cx, 1 - cx), Math.min(cy, 1 - cy)) * minDim;
        const corner = Math.exp(-cornerNorm * 0.3) * cfg.cornerBoost;
        const ripple = Math.sin((distPx / minDim) * 25) * cfg.rippleEffect * rimFall;

        const fx = (nx * (total + corner) - ny * ripple) * PAGE_W;
        const fy = (ny * (total + corner) + nx * ripple) * PAGE_H;
        const i = py * bw + px;
        dx[i] = fx; dy[i] = fy;
        const a = Math.max(Math.abs(fx), Math.abs(fy));
        if (a > maxAbs) maxAbs = a;
      }
    }

    const scale = Math.max(maxAbs * 2, 1e-4);
    /* feDisplacementMap 把 128 當成 0.502 不是 0.5，先扣掉，中間才會真的不動 */
    const bias = scale * (128 / 255 - 0.5);
    const canvas = document.createElement("canvas");
    canvas.width = bw; canvas.height = bh;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(bw, bh);
    const d = img.data;
    for (let i = 0; i < bw * bh; i++) {
      d[i * 4] = clampByte(255 * (0.5 + (dx[i] - bias) / scale));
      d[i * 4 + 1] = clampByte(255 * (0.5 + (dy[i] - bias) / scale));
      d[i * 4 + 2] = 128;
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { url: canvas.toDataURL("image/png"), scale };
  }

  function acquire(key, w, h, corners, cfg) {
    const parent = ensureDefs();
    let e = filters.get(key);
    if (e && e.node.isConnected) { e.refs++; e.used = performance.now(); return e; }
    const { url, scale } = buildMap(w, h, corners, cfg);
    const ns = "http://www.w3.org/2000/svg";
    const id = "lg" + (nextId++);
    const f = document.createElementNS(ns, "filter");
    f.setAttribute("id", id);
    const margin = scale / 2 + 3 * cfg.blurRadius * BLUR_STD_PER_RADIUS;
    const mx = (margin / w) * 100, my = (margin / h) * 100;
    f.setAttribute("x", -mx + "%");
    f.setAttribute("y", -my + "%");
    f.setAttribute("width", 100 + 2 * mx + "%");
    f.setAttribute("height", 100 + 2 * my + "%");
    f.setAttribute("color-interpolation-filters", "sRGB");

    const im = document.createElementNS(ns, "feImage");
    im.setAttribute("href", url);
    im.setAttribute("x", "0"); im.setAttribute("y", "0");
    im.setAttribute("width", String(w)); im.setAttribute("height", String(h));
    im.setAttribute("preserveAspectRatio", "none");
    im.setAttribute("result", "map");
    const dm = document.createElementNS(ns, "feDisplacementMap");
    dm.setAttribute("in", "SourceGraphic");
    dm.setAttribute("in2", "map");
    dm.setAttribute("scale", String(scale));
    dm.setAttribute("xChannelSelector", "R");
    dm.setAttribute("yChannelSelector", "G");
    dm.setAttribute("result", "displaced");
    const bl = document.createElementNS(ns, "feGaussianBlur");
    bl.setAttribute("in", "displaced");
    bl.setAttribute("stdDeviation", String(cfg.blurRadius * BLUR_STD_PER_RADIUS));
    f.append(im, dm, bl);
    parent.appendChild(f);

    e = { id, node: f, refs: 1, used: performance.now() };
    filters.set(key, e);
    trim();
    return e;
  }

  /* 沒人用的濾鏡先留著（換幕回來同樣大小不用重算），太多才丟掉最久沒用的 */
  function trim() {
    if (filters.size <= MAX_CACHE) return;
    const idle = [...filters.entries()].filter(([, e]) => e.refs <= 0).sort((a, b) => a[1].used - b[1].used);
    while (filters.size > MAX_CACHE && idle.length) {
      const [k, e] = idle.shift();
      e.node.remove();
      filters.delete(k);
    }
  }

  function release(el) {
    const key = live.get(el);
    if (!key) return;
    live.delete(el);
    const e = filters.get(key);
    if (e) { e.refs--; e.used = performance.now(); }
  }

  function rebuild(el) {
    if (!el.isConnected) { release(el); return; }
    const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 2 || h < 2) return;
    const cs = getComputedStyle(el);
    const corners = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
      .map(v => {
        const [a, b = a] = v.trim().split(/\s+/);
        return [Math.min(resolveRadius(a, w, w), w / 2), Math.min(resolveRadius(b, h, h), h / 2)];
      });
    const cfg = PRESET;
    const key = [w, h, corners.map(c => c.map(Math.round).join("x")).join(",")].join("|");
    if (live.get(el) === key) return;
    release(el);
    const e = acquire(key, w, h, corners, cfg);
    live.set(el, key);
    /* 折射之後再加一點毛玻璃和飽和度（各種玻璃的量寫在 CSS 的 --lg-post） */
    el.style.backdropFilter = `url(#${e.id}) var(--lg-post)`;
  }

  function schedule(el) {
    pending.add(el);
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const list = [...pending];
      pending.clear();
      list.forEach(rebuild);
    });
  }

  function add(el) {
    if (live.has(el) || pending.has(el)) return;
    ro.observe(el);
    schedule(el);
  }
  function remove(el) {
    ro.unobserve(el);
    pending.delete(el);
    release(el);
  }

  function scan(node, fn) {
    if (node.nodeType !== 1) return;
    if (node.matches(SELECTOR)) fn(node);
    node.querySelectorAll(SELECTOR).forEach(fn);
  }

  function start() {
    if (!ok || mo) return;
    const root = document.getElementById("stage");
    ro = new ResizeObserver(entries => entries.forEach(en => schedule(en.target)));
    mo = new MutationObserver(muts => {
      for (const m of muts) {
        m.removedNodes.forEach(n => scan(n, remove));
        if (!FX.low && !FX.lite) m.addedNodes.forEach(n => scan(n, add));
      }
    });
    mo.observe(root, { childList: true, subtree: true });
    if (!FX.lite) scan(root, add);
  }

  return { ok, start, filters, live };
})();

if (LiquidGlass.ok) LiquidGlass.start();
