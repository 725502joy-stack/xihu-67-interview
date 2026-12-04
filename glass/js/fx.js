/* =========================================================
   fx.js ｜ 共用動畫函式庫（Liquid Glass 版）
   只動 transform / opacity；粒子用物件池
   ========================================================= */
gsap.registerPlugin(
  CustomEase, CustomBounce, CustomWiggle, SplitText,
  DrawSVGPlugin, MorphSVGPlugin, Physics2DPlugin, ScrambleTextPlugin
);

CustomBounce.create("hop", { strength: 0.55, squash: 2.2, squashID: "hop-squash" });
CustomWiggle.create("shakeX", { wiggles: 9, type: "easeOut" });
CustomWiggle.create("shakeY", { wiggles: 7, type: "easeOut" });
CustomWiggle.create("wig", { wiggles: 4, type: "uniform" });
CustomWiggle.create("tremble", { wiggles: 30, type: "uniform" });

/* 顏色：用 Apple 系統色。cream＝白天桌布、navy＝夜晚桌布（也當深色線條用） */
const C = {
  cream: "#EEF1FA", navy: "#1C1C2E", coral: "#FF6961",
  sky: "#64D2FF", yellow: "#FFD60A", white: "#FFFFFF", red: "#FF3B30"
};
const PALETTE = [C.coral, C.sky, C.yellow, C.white];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const stage = $("#stage");
const world = $("#world");
const sceneEl = $("#scene");
const decoEl = $("#deco");
const fxEl = $("#fxLayer");
const transEl = $("#transLayer");
const R = gsap.utils.random;

const FX = {
  scale: 1,
  low: false,
  anims: [] // 這一幕的動畫，換場時全部 kill
};

/* 低效能模式：手機自動打開；電腦一律全特效，真的卡了才自動降（網址加 ?hq 強制全特效、加 ?low 強制低效能，L 鍵切換） */
/* 玻璃邊緣的折射只有電腦版 Chrome／Edge 做得出來 */
const REFRACT_OK = /Chrome\//.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent);
function setLow(on) {
  FX.low = on;
  document.body.classList.toggle("lowfx", on);
  document.body.classList.toggle("refract", !on && REFRACT_OK);
  if (on && typeof ShaderBG !== "undefined") ShaderBG.off();   /* 卡了就換回 CSS 桌布 */
  startWallpaper();
}
(function () {
  const q = location.search;
  const weak = matchMedia("(pointer: coarse)").matches;
  setLow(/[?&]low\b/.test(q) || (weak && !/[?&]hq\b/.test(q)));
})();

/* 追蹤動畫，換場時清掉 */
function A(anim) { FX.anims.push(anim); return anim; }
function wait(sec, fn) { return A(gsap.delayedCall(sec, fn)); }
function sleep(sec) { return new Promise(res => A(gsap.delayedCall(sec, res))); }

function el(tag, cls, html, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}

/* 文字中的 67 → 會蹺蹺板的 67 */
function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
/* ---------- 斷行：大字只在標點（或「」前後）換行，不會把一個詞切成兩半 ----------
   phrases("當初選擇這間學校時，你最在意的是什麼？") → ["當初選擇這間學校時，", "你最在意的是什麼？"]
   每一段包成 inline-block，放得下就整段一起換行；一段比整行還長才會在段落中間斷 */
const BRK_AFTER = "，、。！？；：…";
const PH_CLOSE = "」）』";
const PH_OPEN = "「（『";
function phrases(text) {
  const a = Array.from(text), out = [];
  let cur = "";
  for (let i = 0; i < a.length; i++) {
    const ch = a[i], nx = a[i + 1];
    if (PH_OPEN.includes(ch) && cur && !PH_OPEN.includes(a[i - 1])) { out.push(cur); cur = ""; }
    cur += ch;
    if (nx === undefined) break;
    const end = BRK_AFTER.includes(ch) || PH_CLOSE.includes(ch) || ch === " ";
    if (end && !PH_CLOSE.includes(nx) && !BRK_AFTER.includes(nx)) { out.push(cur); cur = ""; }
  }
  if (cur) out.push(cur);
  return out;
}
/* 短句後面的空格要放在框框外面，不然會被吃掉（「問了他 11 個問題」會變成「問了他11個問題」） */
function phraseHTML(text) {
  return phrases(text).map(p => {
    const sp = p.endsWith(" ");
    return `<span class="cl">${mark67(sp ? p.slice(0, -1) : p)}</span>${sp ? " " : ""}`;
  }).join("");
}
function mark67(text) { return esc(text).replace(/67/g, '<span class="s67"><i>6</i><i>7</i></span>'); }
function animate67(root = sceneEl) {
  $$(".s67", root).forEach(s => {
    if (s._seesaw) return;
    s._seesaw = true;
    const [six, seven] = s.children;
    const sw = gsap.timeline({ repeat: -1, repeatDelay: R(1.4, 2.6), delay: R(0, 0.8) });
    sw.to([six, seven], { y: i => (i ? 0.16 : -0.16) + "em", duration: 0.19, ease: "sine.out" })
      .to([six, seven], { y: i => (i ? -0.16 : 0.16) + "em", duration: 0.38, ease: "sine.inOut", yoyo: true, repeat: 3 })
      .to([six, seven], { y: 0, duration: 0.25, ease: "back.out(3)" });
    A(sw);
  });
}

/* 舞台座標 */
function rectOf(e) {
  const r = e.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const k = FX.scale;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
}
function centerOf(e) { const r = rectOf(e); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }

/* ---------- 基本動作 ---------- */
/* 每個目標出現時自動配音：stagger 的話每一個都會響（同一個音 35ms 內只響一次，不會太吵）
   vars.sound = false 可以關掉；vars.sound = "名稱" 可以換音效；at = "start" / "end" */
function withSound(targets, vars, name, at, vol) {
  const v = { ...vars };
  if (v.sound === false) { delete v.sound; return v; }
  if (typeof v.sound === "string") name = v.sound;
  delete v.sound;
  const key = at === "end" ? "onComplete" : "onStart";
  const play = () => sfx(name, vol);
  if (gsap.utils.toArray(targets).length > 1 && v.stagger !== undefined) {
    v.stagger = typeof v.stagger === "object" ? { ...v.stagger, [key]: play } : { each: v.stagger, [key]: play };
  } else {
    const prev = v[key];
    v[key] = function () { play(); if (prev) prev.apply(this, arguments); };
  }
  return v;
}
function popIn(targets, vars = {}) {
  const many = gsap.utils.toArray(targets).length > 5;
  return gsap.fromTo(targets,
    { autoAlpha: 0, scale: 0, rotation: () => R(-10, 10) },
    withSound(targets, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.6, ease: "back.out(3)", ...vars }, many ? "tap" : "pop", "start", many ? 0.8 : 0.7));
}
function slam(targets, vars = {}) {
  const many = gsap.utils.toArray(targets).length > 1;
  return gsap.fromTo(targets,
    { autoAlpha: 0, scale: 3.2, rotation: () => R(-14, 14) },
    withSound(targets, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.42, ease: "power4.in", ...vars }, many ? "tap" : "thud", "end", 1));
}
/* slow = 速度倍率（1 = 原速，1.5 = 慢 1.5 倍） */
function squashJump(chars, rounds = 2, slow = 1) {
  const up = 0.22 * slow, down = 0.5 * slow, st = 0.07 * slow;
  const tl = gsap.timeline({ repeat: rounds - 1, onRepeat: () => sfx("boing", 0.6) });
  tl.fromTo(chars, { y: 0 }, { y: -70, duration: up, ease: "power2.out", stagger: st })
    .to(chars, { y: 0, duration: down, ease: "hop", stagger: st }, up)
    .fromTo(chars, { scaleX: 1, scaleY: 1 },
      { scaleX: 1.25, scaleY: 0.72, transformOrigin: "50% 100%", duration: down, ease: "hop-squash", stagger: st }, up);
  return tl;
}
function wiggle(target, deg = 4, dur = 1.6) {
  return A(gsap.to(target, { rotation: deg, duration: dur, ease: "wig", repeat: -1 }));
}
function pressFx(btn) {
  return gsap.timeline()
    .to(btn, { scaleY: 0.82, scaleX: 1.1, duration: 0.08, ease: "power2.out" })
    .to(btn, { scaleY: 1, scaleX: 1, duration: 0.5, ease: "elastic.out(1,0.4)" });
}
/* 震動：原本的數字照填就好，這裡統一縮小（最多 14px），而且 0.5 秒內只震一次，不會一直晃
   比較大的撞擊（strength ≥ 30）改成鏡頭往前輕推一下，比狂抖舒服 */
let lastShake = 0;
function shake(strength = 20) {
  const now = performance.now();
  if (now - lastShake < 500) return;
  lastShake = now;
  let s = Math.min(strength * 0.35, 14);
  if (FX.low) s *= 0.6;
  gsap.fromTo(world, { x: 0 }, { x: s, duration: 0.35, ease: "shakeX", overwrite: "auto" });
  gsap.fromTo(world, { y: 0 }, { y: s * 0.6, duration: 0.35, ease: "shakeY", overwrite: "auto" });
  if (strength >= 30 && !FX.low) gsap.fromTo(world, { scale: 1.025 }, { scale: 1, duration: 0.5, ease: "power3.out", overwrite: "auto" });
}
/* ---------- 音效（第一次點播放鍵時才載入，M 鍵靜音）----------
   檔案在 assets/sfx/，是用 sfx/patches/*.json 合成出來的（見 sfx/SOUND_STYLE.md）
   vol = 這個音效的音量倍率；整體大小聲改 SFX.master */
const SOUNDS = {
  click:   { files: ["click"], vol: 1 },
  pop:     { files: ["pop_01", "pop_02", "pop_03"], vol: 1 },
  slam:    { files: ["slam_01", "slam_02", "slam_03"], vol: 1 },
  boing:   { files: ["boing_01", "boing_02", "boing_03"], vol: 1 },
  whoosh:  { files: ["whoosh"], vol: 1 },
  type:    { files: ["type_01", "type_02", "type_03"], vol: 1 },
  sparkle: { files: ["sparkle"], vol: 1 },
  fail:    { files: ["fail"], vol: 1 },
  stamp:   { files: ["stamp"], vol: 1 },
  tick:    { files: ["tick"], vol: 1 },
  tickHi:  { files: ["tick_hi"], vol: 1 },
  boom:    { files: ["boom"], vol: 1 },
  fanfare: { files: ["fanfare"], vol: 1 },
  glitch:  { files: ["glitch"], vol: 1 },
  /* 第二批：小動作用的，都很小聲 */
  tap:     { files: ["tap_01", "tap_02", "tap_03"], vol: 1 },
  thud:    { files: ["thud"], vol: 1 },
  hover:   { files: ["hover"], vol: 1 },
  swish:   { files: ["swish"], vol: 1 },
  blip:    { files: ["blip"], vol: 1 },
  flip:    { files: ["flip"], vol: 1 },
  chime:   { files: ["chime"], vol: 1 },
  wobble:  { files: ["wobble"], vol: 1 },
  notes:   { files: ["notes"], vol: 1 },
  hiss:    { files: ["hiss"], vol: 1 },
  snore:   { files: ["snore"], vol: 1 },
  zip:     { files: ["zip"], vol: 1 },
  drop:    { files: ["drop"], vol: 1 },
  draw:    { files: ["draw"], vol: 1 },
  shine:   { files: ["shine"], vol: 1 },
  rumble:  { files: ["rumble"], vol: 1 },
  /* 成員專屬（data.js 的 MEMBERS[].sound） */
  mem_dog:  { files: ["mem_dog"], vol: 1 },
  mem_ipad: { files: ["mem_ipad"], vol: 1 },
  mem_87:   { files: ["mem_87"], vol: 1 },
  mem_bike: { files: ["mem_bike"], vol: 1 },
  mem_roar: { files: ["mem_roar"], vol: 1 },
  /* 每一題回答的專屬打字音效、背景元素音效（第三批） */
  spoke: { files: ["ty_spoke_01", "ty_spoke_02", "ty_spoke_03"], vol: 1 },
  pencil: { files: ["ty_pencil_01", "ty_pencil_02", "ty_pencil_03"], vol: 1 },
  bloop: { files: ["ty_bloop_01", "ty_bloop_02", "ty_bloop_03"], vol: 1 },
  wood: { files: ["ty_wood_01", "ty_wood_02", "ty_wood_03"], vol: 1 },
  pip: { files: ["ty_pip_01", "ty_pip_02", "ty_pip_03"], vol: 1 },
  tock: { files: ["ty_tock"], vol: 1 },
  pluck: { files: ["ty_pluck_1", "ty_pluck_2", "ty_pluck_3", "ty_pluck_4", "ty_pluck_5"], vol: 1 },
  kalimba: { files: ["ty_kalimba_01", "ty_kalimba_02", "ty_kalimba_03"], vol: 1 },
  hat: { files: ["ty_hat"], vol: 1 },
  chimeS: { files: ["ty_chime_1", "ty_chime_2", "ty_chime_3", "ty_chime_4"], vol: 1 },
  scribble: { files: ["d_scribble"], vol: 1 },
  bubble: { files: ["d_bubble_01", "d_bubble_02", "d_bubble_03"], vol: 1 },
  idea: { files: ["d_idea"], vol: 1 },
  spot: { files: ["d_spot"], vol: 1 },
  rain: { files: ["d_rain_01", "d_rain_02", "d_rain_03"], vol: 1 }
};
const SFX = {
  on: true, master: 0.8, ready: false, pool: {}, last: {},
  ctx: null, out: null, buf: {}, live: new Set(),
  /* 常常連續響的小音效（打字、點擊……）每個檔案準備 2 份才不會互相切斷，其他 1 份就夠 */
  busy: ["click", "pop", "tap", "type", "blip", "hover", "swish", "thud", "boing", "slam", "whoosh", "zip", "tick", "tickHi", "stamp", "flip", "spoke", "pencil", "bloop", "wood", "pip", "tock", "pluck", "kalimba", "hat", "chimeS", "rain", "bubble"],
  /* 放在網路上時用 Web Audio（手機上順很多）；直接雙擊 html 開的時候 fetch 不能用，改用 <audio> */
  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || location.protocol === "file:") return;
    try { this.ctx = new AC(); } catch (e) { return; }
    this.out = this.ctx.createGain();
    this.out.connect(this.ctx.destination);
    const files = new Set();
    for (const k in SOUNDS) SOUNDS[k].files.forEach(f => files.add(f));
    files.forEach(f => {
      fetch("../assets/sfx/" + f + ".wav")
        .then(r => r.arrayBuffer())
        .then(d => new Promise((ok, no) => this.ctx.decodeAudioData(d, ok, no)))
        .then(b => { this.buf[f] = b; })
        .catch(() => {});
    });
    const wake = () => { if (this.ctx.state !== "running") this.ctx.resume().catch(() => {}); };
    addEventListener("pointerdown", wake, true);
    addEventListener("keydown", wake, true);
  },
  prime() {
    if (this.ctx) { if (this.ctx.state !== "running") this.ctx.resume().catch(() => {}); return; }
    if (this.ready) return;
    this.ready = true;
    for (const k in SOUNDS) {
      const copies = this.busy.includes(k) ? [0, 1] : [0];
      this.pool[k] = SOUNDS[k].files.flatMap(f => copies.map(() => {
        const a = new Audio("../assets/sfx/" + f + ".wav");
        a.preload = "auto";
        return a;
      }));
    }
  },
  play(name, vol = 1) {
    if (!this.on || !SOUNDS[name]) return;
    this.prime();
    const now = performance.now();
    if (now - (this.last[name] || 0) < 35) return;   /* 跳過打字時不會一次爆一堆聲音 */
    this.last[name] = now;
    const v = Math.min(1, SOUNDS[name].vol * this.master * vol);
    if (this.ctx) {
      const files = SOUNDS[name].files;
      const b = this.buf[files[Math.floor(Math.random() * files.length)]];
      if (!b) return;
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = b;
      g.gain.value = v;
      src.connect(g);
      g.connect(this.out);
      this.live.add(src);
      src.onended = () => this.live.delete(src);
      src.start();
      return;
    }
    const list = this.pool[name];
    const a = list.find(x => x.paused || x.ended) || list[0];
    if (SOUNDS[name].files.length > 1) { /* 有變體就隨機挑，聽起來比較自然 */
      const free = list.filter(x => x.paused || x.ended);
      if (free.length) { const r = free[Math.floor(Math.random() * free.length)]; return this._go(r, v); }
    }
    this._go(a, v);
  },
  _go(a, v) {
    a.volume = v;
    try { a.currentTime = 0; } catch (e) {}
    const p = a.play();
    if (p) p.catch(() => {});
  },
  muteAll() {
    this.live.forEach(s => { try { s.stop(); } catch (e) {} });
    this.live.clear();
    for (const k in this.pool) this.pool[k].forEach(a => a.pause());
  }
};
SFX.init();
function sfx(name, vol) { SFX.play(name, vol); }
function flash(op = 1) {
  gsap.fromTo("#flash", { opacity: Math.min(op, 0.4) }, { opacity: 0, duration: 0.45, ease: "power2.out" });
}
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  gsap.killTweensOf(t);
  sfx("blip");
  gsap.timeline().set(t, { autoAlpha: 1 }).to(t, { autoAlpha: 0, delay: 1.6, duration: 0.4 });
}
function letterbox(on) {
  if (FX.lb !== on && FX.lb !== undefined) sfx("swish", 0.7);
  FX.lb = on;
  gsap.to("#letterbox .lb-top", { yPercent: on ? 100 : 0, duration: 0.7, ease: "power3.inOut" });
  gsap.to("#letterbox .lb-bot", { yPercent: on ? -100 : 0, duration: 0.7, ease: "power3.inOut" });
}
/* 桌布：每一種底色對應一組光的顏色，換幕時慢慢流過去 */
const MOODS = {
  [C.cream]:  { base: "#DCE4FF", c: ["#6F9BFF", "#FF9CC6", "#A98BFF", "#6FDCC8"] },
  [C.navy]:   { base: "#090C22", c: ["#4A2FA8", "#0F5BA8", "#B0357A", "#138E9C"] },
  [C.coral]:  { base: "#FF8E7E", c: ["#FF5C7C", "#FFB46A", "#FF8FB6", "#FF6A4A"] },
  [C.sky]:    { base: "#62B6FF", c: ["#3C7DFF", "#5EE6FF", "#8D8BFF", "#46D3E6"] },
  [C.yellow]: { base: "#FFD872", c: ["#FFB040", "#FFE880", "#FF9A6A", "#FFF1A6"] },
  [C.white]:  { base: "#F3F5FB", c: ["#CFE0FF", "#E6D6FF", "#CFF3E8", "#FFDDEA"] }
};
function setBg(color, dur = 0.9) {
  FX.bg = color;
  const m = MOODS[color] || MOODS[C.cream];
  gsap.to("#bg", { "--base": m.base, "--c1": m.c[0], "--c2": m.c[1], "--c3": m.c[2], "--c4": m.c[3], duration: dur, ease: "sine.inOut", overwrite: true });
  if (typeof ShaderBG !== "undefined") ShaderBG.mood(m, dur);
}
/* 桌布上的四團光一直慢慢飄（換場時不會被停掉） */
function startWallpaper() {
  if (typeof ShaderBG !== "undefined") ShaderBG.drift();
  $$("#bg .blob").forEach((b, i) => {
    gsap.killTweensOf(b);
    if (FX.low) return;   /* 手機不跑光球（CSS 也會把它們藏起來） */
    gsap.to(b, { x: () => R(-360, 360), y: () => R(-240, 240), scale: () => R(0.85, 1.25), duration: () => R(10, 15), ease: "sine.inOut", repeat: -1, yoyo: true, repeatRefresh: true, delay: -i * 2.5 });
  });
}
startWallpaper();

/* 玻璃鏡片：一個蓋滿全畫面的毛玻璃，用圓形裁切控制大小（轉場、開題目用） */
function makeLens(x, y, tint) {
  const g = el("div", "trans-full tr-glass tr-lens", null, transEl);
  if (tint) g.style.setProperty("--tint", tint);
  const L = { el: g, r: 0, x, y };
  L.far = (px = L.x, py = L.y) => Math.hypot(Math.max(px, 1920 - px), Math.max(py, 1080 - py)) + 60;
  L.draw = () => {
    g.style.clipPath = `circle(${L.r}px at ${L.x}px ${L.y}px)`;
    g.style.setProperty("--lx", L.x + "px");
    g.style.setProperty("--ly", L.y + "px");
    g.style.setProperty("--lr", L.r + "px");
  };
  L.draw();
  return L;
}

/* ---------- 形狀 ---------- */
function starPath(cx = 50, cy = 50, r1 = 48, r2 = 21, n = 5) {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = Math.PI / n * i - Math.PI / 2;
    d += (i ? "L" : "M") + (cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1);
  }
  return d + "Z";
}
const PATHS = {
  circle: "M50,2 A48,48 0 0,1 98,50 A48,48 0 0,1 50,98 A48,48 0 0,1 2,50 A48,48 0 0,1 50,2Z",
  tri: "M50,4 L96,92 L4,92Z",
  star: starPath(),
  star4: starPath(50, 50, 48, 14, 4),
  half: "M2,70 A48,48 0 0,1 98,70Z",
  squiggle: "M4,50 C17,10 30,10 42,50 S67,90 80,50 S96,20 98,40",
  zigzag: "M2,70 L18,30 L34,70 L50,30 L66,70 L82,30 L98,70"
};
const SHAPE_TYPES = ["circle", "tri", "star", "star4", "half", "squiggle", "zigzag", "pill", "ring", "dots"];

let shapeId = 0;
const GLASS_SHAPE = { circle: "sh-orb", pill: "sh-pill", ring: "sh-ring", half: "sh-half", tri: "sh-drop", dots: "sh-dots" };
function makeShape(type, size, color, parent = decoEl) {
  let e;
  const cls = GLASS_SHAPE[type];
  if (cls) {
    e = el("div", "sh " + cls, null, parent);
    const h = type === "pill" ? size * 0.42 : type === "half" ? size * 0.5 : type === "dots" ? size * 0.7 : size;
    Object.assign(e.style, { width: size + "px", height: h + "px" });
    if (type === "ring") e.style.borderWidth = Math.max(10, size * 0.14) + "px";
    e.style.setProperty("--tint", color);
  } else {
    /* 星星、波浪線：SVG，填滿白→顏色的漸層，再描一圈白色亮邊 */
    const id = "lgs" + (++shapeId);
    const line = type === "squiggle" || type === "zigzag";
    e = el("div", "sh sh-star", null, parent);
    Object.assign(e.style, { width: size + "px", height: size + "px" });
    const grad = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".78"/><stop offset="1" stop-color="${color}" stop-opacity=".52"/></linearGradient></defs>`;
    e.innerHTML = line
      ? `<svg viewBox="0 0 100 100">${grad}<path class="main" d="${PATHS[type]}" fill="none" stroke="url(#${id})" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><path d="${PATHS[type]}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" transform="translate(-2 -3)"/></svg>`
      : `<svg viewBox="0 0 100 100">${grad}<path class="main" d="${PATHS[type]}" fill="url(#${id})" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  }
  e.dataset.type = type;
  return e;
}

/* 背景漂浮裝飾：只放在畫面四周、從邊緣探出頭來；上方中間是標題的位置，不放 */
function ambient(n = 12, opts = {}) {
  const colors = opts.colors || PALETTE;
  if (FX.low) n = Math.ceil(n / 2);
  const shapes = [];
  for (let i = 0; i < n; i++) {
    const size = R(70, 150, 1);
    const s = makeShape(R(SHAPE_TYPES), size, R(colors));
    let x, y;
    const side = i % 4;
    if (side === 0) { x = R([R(-50, 230), R(1620, 1860)]); y = R(-size * 0.6, 10); }
    else if (side === 1) { x = R(-40, 1860); y = R(1080 - size * 0.75, 1080 - size * 0.3); }
    else if (side === 2) { x = R(-size * 0.55, 20); y = R(160, 900); }
    else { x = R(1900 - size, 1920 - size * 0.45); y = R(160, 900); }
    gsap.set(s, { x, y, rotation: R(-40, 40) });
    shapes.push(s);
    if (!FX.low) {
      A(gsap.to(s, {
        y: "+=" + R(-40, 40), x: "+=" + R(-30, 30), rotation: "+=" + R(-25, 25),
        duration: R(3, 6), ease: "sine.inOut", repeat: -1, yoyo: true
      }));
    }
  }
  A(gsap.from(shapes, { scale: 0, duration: 0.7, ease: "back.out(2)", stagger: 0.04 }));
  return shapes;
}

/* ---------- 粒子物件池 ---------- */
const POOL = { pts: [], cfs: [], i: 0, j: 0 };
(function buildPool() {
  const kinds = ["circle", "tri", "star", "bar"];
  for (let i = 0; i < 60; i++) {
    POOL.pts.push(el("div", "pt " + kinds[i % 4], null, fxEl));
  }
  for (let i = 0; i < 36; i++) {
    /* 彩帶大部分是紙片，只有少數幾張是 6、7 */
    POOL.cfs.push(i % 9 === 0 ? el("div", "cf", i % 2 ? "7" : "6", fxEl) : el("div", "cf paper", null, fxEl));
  }
})();

function burst(x, y, n = 30, power = 1) {
  if (FX.low) n = Math.ceil(n / 2);
  for (let k = 0; k < n; k++) {
    const p = POOL.pts[POOL.i++ % POOL.pts.length];
    gsap.killTweensOf(p);
    gsap.set(p, { x: x - 17, y: y - 17, autoAlpha: 1, rotation: R(0, 360), scale: R(0.7, 1.8), backgroundColor: R([C.coral, C.sky, C.yellow, "#B49CFF", "#FFFFFF"]) });
    gsap.to(p, {
      physics2D: { velocity: R(700, 1500) * power, angle: R(0, 360), gravity: 1600 },
      rotation: "+=" + R(-540, 540),
      duration: 1.5, ease: "none"
    });
    gsap.to(p, { autoAlpha: 0, duration: 0.4, delay: 1.1 });
  }
}
function confetti(n = 30, paperOnly = false) {
  if (FX.low) n = Math.ceil(n / 2);
  for (let k = 0; k < n; k++) {
    let p = POOL.cfs[POOL.j++ % POOL.cfs.length];
    if (paperOnly && !p.classList.contains("paper")) p = POOL.cfs[POOL.j++ % POOL.cfs.length];
    gsap.killTweensOf(p);
    gsap.set(p, { x: R(0, 1880), y: R(-260, -80), autoAlpha: 1, rotation: R(-60, 60), color: R([C.coral, C.sky, C.yellow, C.white]) });
    gsap.to(p, {
      physics2D: { velocity: R(150, 420), angle: R(60, 120), gravity: 380 },
      rotation: "+=" + R(-400, 400),
      duration: R(3.2, 4.4), ease: "none", delay: R(0, 0.8),
      onComplete: () => gsap.set(p, { autoAlpha: 0 })
    });
  }
}
function sticker(content, x, y, opts = {}) {
  const s = el("div", "sticker" + (opts.emoji ? " emoji" : ""), mark67(content), opts.parent || fxEl);
  sfx("pop", 0.8);
  gsap.set(s, { x, y, xPercent: -50, yPercent: -50 });
  const tl = gsap.timeline();
  tl.fromTo(s, { scale: 2.4, autoAlpha: 0, rotation: R(-30, 30) },
    { scale: 1, autoAlpha: 1, rotation: opts.rot ?? R(-12, 12), duration: 0.32, ease: "power4.in" });
  if (opts.stay == null) tl.to(s, { autoAlpha: 0, scale: 0.6, duration: 0.3, delay: opts.hold ?? 1.4, onComplete: () => s.remove() });
  return s;
}

/* 一次性小特效：在某個元素周圍噴東西 */
function spray(target, html, n, vars) {
  const r = rectOf(target);
  for (let k = 0; k < n; k++) {
    const e = el("div", "abs", html, fxEl);
    e.style.fontSize = (vars.size || 60) + "px";
    e.style.lineHeight = 1;
    gsap.set(e, { x: r.x + R(0, r.w), y: r.y + (vars.fromTop ? 0 : r.h / 2), xPercent: -50, yPercent: -50 });
    gsap.timeline({ onComplete: () => e.remove() })
      .fromTo(e, { scale: 0, autoAlpha: 1 }, { scale: R(0.8, 1.4), duration: 0.3, ease: "back.out(3)", delay: k * (vars.stagger || 0.08) })
      .to(e, { y: "-=" + R(120, 260), x: "+=" + R(-80, 80), rotation: R(-60, 60), autoAlpha: 0, duration: vars.dur || 1.4, ease: "power1.out" }, "<0.1");
  }
}

/* ---------- 回答裡的關鍵字特效 ---------- */
const SEG_FX = {
  zoomPop(seg, chars) {
    sfx("pop");
    gsap.timeline().to(chars, { scale: 1.6, duration: 0.18, ease: "power2.out", stagger: 0.04 })
      .to(chars, { scale: 1, duration: 0.6, ease: "elastic.out(1,0.35)", stagger: 0.04 });
  },
  highlight(seg, chars) {
    sfx("draw");
    gsap.to(chars, { "--hl": 1, duration: 0.22, ease: "power1.inOut", stagger: 0.08 });
  },
  sparkle(seg) {
    sfx("sparkle", 0.8);
    spray(seg, `<span style="color:${C.yellow};-webkit-text-stroke:3px rgba(255,255,255,.92);paint-order:stroke fill;text-shadow:0 8px 18px rgba(18,20,64,.25)">★</span>`, 6, { size: 70, fromTop: true });
  },
  redShake(seg, chars) {
    sfx("fail");
    chars.forEach(c => c.classList.add("red"));
    gsap.fromTo(chars, { x: 0 }, { x: 10, duration: 0.7, ease: "shakeX" });
    gsap.fromTo(chars, { y: 0 }, { y: 7, duration: 0.7, ease: "shakeY" });
  },
  bigShake(seg) {
    shake(34);
    sfx("slam");
    const c = centerOf(seg);
    sticker("!!", c.x + 60, c.y - 110, { rot: 14 });
  },
  chefHat(seg) {
    sfx("pop");
    const r = rectOf(seg);
    const hat = el("div", "abs", `<svg viewBox="0 0 100 90" width="150" height="135"><path d="M20,62 C2,60 2,30 22,30 C22,8 50,2 56,20 C66,6 92,12 86,36 C100,40 96,64 80,62 Z" fill="#fff" stroke="${C.navy}" stroke-width="5" stroke-linejoin="round"/><rect x="22" y="60" width="58" height="24" rx="4" fill="#fff" stroke="${C.navy}" stroke-width="5"/></svg>`, fxEl);
    gsap.set(hat, { x: r.x + r.w / 2 - 75, y: r.y - 150 });
    gsap.timeline({ onComplete: () => hat.remove() })
      .from(hat, { y: "-=500", duration: 0.55, ease: "bounce.out" })
      .to(hat, { rotation: 12, duration: 0.6, ease: "wig" })
      .to(hat, { autoAlpha: 0, duration: 0.4, delay: 1.2 });
  },
  wobble(seg, chars) {
    sfx("wobble");
    gsap.fromTo(chars, { rotation: 0 }, { rotation: 18, duration: 2, ease: "wig", stagger: 0.05 });
    gsap.fromTo(chars, { y: 0 }, { y: 10, duration: 2, ease: "wig", stagger: 0.07 });
  },
  zoomAway(seg, chars) {
    sfx("zip");
    gsap.timeline().to(chars, { x: 260, autoAlpha: 0.2, duration: 0.3, ease: "power3.in", stagger: 0.03 })
      .to(chars, { x: 0, autoAlpha: 1, duration: 0.8, ease: "elastic.out(1,0.45)", stagger: 0.03 });
  },
  smoke(seg) {
    sfx("hiss");
    spray(seg, `<div style="width:70px;height:70px;border-radius:50%;background:#8B8F99;border:2px solid rgba(255,255,255,.85);box-shadow:inset 0 6px 10px rgba(255,255,255,.4)"></div>`, 7, { size: 10, fromTop: true, dur: 1.8, stagger: 0.1 });
  },
  sticker(seg, chars, arg) {
    const r = rectOf(seg);
    sticker(arg, r.x + r.w + 70, r.y - 30, { emoji: true, hold: 1.8 });
  },
  drift(seg, chars) {
    sfx("boing");
    gsap.timeline().to(chars, { x: (i) => (i - (chars.length - 1) / 2) * 70, rotation: (i) => (i ? 14 : -14), duration: 0.6, ease: "back.out(2)" })
      .to(chars, { x: 0, rotation: 0, duration: 0.8, ease: "power2.inOut", delay: 1.2 });
  },
  fallDown(seg, chars) {
    sfx("fail");
    gsap.timeline().to(chars, { y: 420, rotation: () => R(-90, 90), autoAlpha: 0, duration: 0.6, ease: "power2.in", stagger: 0.07 })
      .set(chars, { y: -200, rotation: 0 })
      .to(chars, { y: 0, autoAlpha: 1, duration: 0.7, ease: "bounce.out", stagger: 0.06 });
  },
  stamp(seg) {
    sfx("pop");
    const c = centerOf(seg);
    const s = el("div", "abs", "丙級", fxEl);
    Object.assign(s.style, { width: "170px", height: "170px", borderRadius: "50%", border: `9px solid ${C.red}`, color: C.red, fontSize: "56px", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,.7)" });
    gsap.set(s, { x: c.x - 85 + 60, y: c.y - 85 - 60 });
    gsap.timeline({ onComplete: () => s.remove() })
      .fromTo(s, { scale: 3, autoAlpha: 0, rotation: -40 }, { scale: 1, autoAlpha: 1, rotation: -14, duration: 0.3, ease: "power4.in", onComplete: () => shake(14) })
      .to(s, { autoAlpha: 0, duration: 0.4, delay: 1.8 });
  },
  tremble(seg, chars) {
    sfx("wobble");
    A(gsap.to(chars, { x: 4, rotation: 3, duration: 1.4, ease: "tremble", repeat: 1 }));
  },
  notes(seg) {
    sfx("notes");
    spray(seg, `<span style="color:${C.coral};-webkit-text-stroke:3px rgba(255,255,255,.92);paint-order:stroke fill;text-shadow:0 8px 18px rgba(18,20,64,.25)">♪</span>`, 5, { size: 90, fromTop: true, stagger: 0.12 });
  },
  steam(seg) {
    sfx("hiss");
    const r = rectOf(seg);
    for (let k = 0; k < 3; k++) {
      const s = el("div", "abs", `<svg viewBox="0 0 40 140" width="40" height="140" style="overflow:visible"><path d="M20,138 C-6,110 46,90 20,64 C-6,40 46,22 20,2" fill="none" stroke="#9AA3AF" stroke-width="10" stroke-linecap="round"/></svg>`, fxEl);
      gsap.set(s, { x: r.x + r.w * (0.2 + k * 0.3) - 20, y: r.y - 150 });
      const p = s.querySelector("path");
      gsap.timeline({ delay: k * 0.15, onComplete: () => s.remove() })
        .fromTo(p, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: 0.8, ease: "power1.inOut" })
        .to(s, { y: "-=80", autoAlpha: 0, duration: 1, ease: "power1.in" });
    }
  },
  zzzCross(seg) {
    sfx("snore");
    const r = rectOf(seg);
    const z = el("div", "abs", `<span style="font-size:90px;color:${C.sky};-webkit-text-stroke:3px rgba(255,255,255,.92);paint-order:stroke fill;text-shadow:0 8px 18px rgba(18,20,64,.25)">Zzz</span><svg viewBox="0 0 100 100" style="position:absolute;inset:-10px;width:200px;height:120px;overflow:visible"><path class="x1" d="M5,5 L95,95" stroke="${C.red}" stroke-width="12" stroke-linecap="round"/><path class="x2" d="M95,5 L5,95" stroke="${C.red}" stroke-width="12" stroke-linecap="round"/></svg>`, fxEl);
    gsap.set(z, { x: r.x + r.w + 30, y: r.y - 120 });
    gsap.timeline({ onComplete: () => z.remove() })
      .from(z, { scale: 0, duration: 0.4, ease: "back.out(3)" })
      .from(z.querySelector(".x1"), { drawSVG: 0, duration: 0.25 }, "+=0.4")
      .from(z.querySelector(".x2"), { drawSVG: 0, duration: 0.25 })
      .to(z, { autoAlpha: 0, duration: 0.4, delay: 1.2 });
  },
  flash(seg, chars) {
    flash(0.9);
    sfx("slam", 0.8);
    sfx("sparkle");
    shake(38);
    SEG_FX.sparkle(seg);
    gsap.fromTo(chars, { scale: 1.7 }, { scale: 1, duration: 0.7, ease: "elastic.out(1,0.35)", stagger: 0.04 });
  },
  flipChar(seg, chars) {
    sfx("flip");
    gsap.timeline().to(chars, { rotation: 180, duration: 0.4, ease: "back.out(2)", stagger: 0.08 })
      .to(chars, { rotation: 360, duration: 0.5, ease: "back.out(2)", stagger: 0.08, delay: 0.8 })
      .set(chars, { rotation: 0 });
  },
  goldenLine(seg, chars) {
    sfx("sparkle");
    chars.forEach(c => c.classList.add("gold"));
    gsap.fromTo(chars, { scale: 1.3 }, { scale: 1, duration: 0.5, ease: "back.out(3)", stagger: 0.03 });
    gsap.to(chars, { "--hl": 1, duration: 0.15, stagger: 0.04, delay: 0.2 });
  }
};

/* 跳過打字時，直接套用這些特效的最後樣子 */
const SEG_END = {
  highlight: (chars) => gsap.set(chars, { "--hl": 1 }),
  redShake: (chars) => chars.forEach(c => c.classList.add("red")),
  goldenLine: (chars) => { chars.forEach(c => c.classList.add("gold")); gsap.set(chars, { "--hl": 1 }); }
};

/* 特效字跟前後同一句的字綁在一起，不准從中間換行（例如「溪湖是｜綜高」） */
const PH_END = BRK_AFTER + PH_CLOSE + "  ";
function bindSegs(inner) {
  const maxW = inner.clientWidth * 0.95;
  const widthOf = (e) => e.classList.contains("seg")
    ? Array.from(e.children).reduce((s, c) => s + c.offsetWidth, 0)
    : e.offsetWidth;
  let group = [];
  const flush = () => {
    if (group.length > 1 && group.some(e => e.classList.contains("seg"))
      && group.reduce((s, e) => s + widthOf(e), 0) < maxW) {
      const wrap = document.createElement("span");
      wrap.className = "nb";
      group[0].before(wrap);
      group.forEach(e => wrap.appendChild(e));
    }
    group = [];
  };
  Array.from(inner.children).forEach(e => {
    if (e.tagName === "BR") { flush(); return; }
    group.push(e);
    /* （笑）和……後面可以換行；其他看最後一個字是不是標點 */
    if (e.classList.contains("nb") || PH_END.includes(e.textContent.slice(-1))) flush();
  });
  flush();
}

/* ---------- 逐字打字引擎 ---------- */
const PAUSE = { "，": 0.28, "、": 0.25, "。": 0.55, "！": 0.55, "？": 0.55 };
const CLOSERS = "，、。！？」）：；";

/* 回答太長、框框放不下：字一次縮小 2px，直到整段剛好塞進去（最小 min）。
   縮到最小還是放不下（第 11 題那種長篇）就維持原本大小，打字時自動往上捲 */
function fitInner(inner, viewH, min) {
  const room = viewH - 12;
  if (!viewH || inner.offsetHeight <= room) return;
  const base = parseFloat(getComputedStyle(inner).fontSize);
  for (let fs = base - 2; fs >= min; fs -= 2) {
    inner.style.fontSize = fs + "px";
    if (inner.offsetHeight <= room) return;
  }
  inner.style.fontSize = "";
}

function typewriter(view, text, opts = {}) {
  const speed = opts.speed || 0.085;
  const inner = el("div", "tw-inner tw", null, view);
  const tl = gsap.timeline({ paused: true });
  const avatar = opts.avatar;
  let t = 0.2;
  let offset = 0;
  const viewH = view.clientHeight;

  function scrollTo(node) {
    const bottom = node.offsetTop + node.offsetHeight;
    if (bottom > offset + viewH - 6) {
      offset = bottom - viewH + 16;
      gsap.to(inner, { y: -offset, duration: 0.45, ease: "power2.out", overwrite: "auto" });
    }
  }
  let bobN = 0;
  function bob(at) {
    if (avatar && bobN++ % 3 === 0) tl.to(avatar, { y: -12, duration: 0.07, yoyo: true, repeat: 1, ease: "power1.out" }, at);
  }
  function addChar(ch, parent) {
    const c = el("span", ch === " " ? "ch sp" : "ch", ch === " " ? "&nbsp;" : esc(ch), parent);
    /* 每一題可以指定自己的跳字方式（opts.charIn = [from, to]）和打字音效（opts.typeSnd） */
    const cin = opts.charIn;
    if (cin) tl.fromTo(c, { autoAlpha: 0, ...cin[0] }, { autoAlpha: 1, ...cin[1] }, t);
    else tl.fromTo(c, { autoAlpha: 0, y: 22, scale: 0.6 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.28, ease: "back.out(2)" }, t);
    tl.call(scrollTo, [c], t);
    if (!/[\s，、。！？「」（）：；…·,.!?]/.test(ch)) tl.call(sfx, [opts.typeSnd || "type", 0.9], t);
    bob(t);
    t += speed;
    if (PAUSE[ch]) t += PAUSE[ch];
    return c;
  }
  /* 緊接在（笑）、……、特效字後面的標點，要跟它們黏在一起，不然會自己掉到下一行行首 */
  const LEAD_P = /^[，、。！？；：」）』]+/;
  function glue(parts, i, box, out) {
    const nx = parts[i + 1];
    if (!nx || nx === "\n" || nx === "（笑）" || nx === "……") return;
    const m = nx.match(LEAD_P);
    if (!m) return;
    Array.from(m[0]).forEach(ch => out.push(addChar(ch, box)));
    parts[i + 1] = nx.slice(m[0].length);
  }
  function addPlain(str, parent) {
    const out = [];
    const parts = str.split(/(（笑）|……|\n)/);
    parts.forEach((p, pi) => {
      if (!p) return;
      if (p === "\n") { el("br", null, null, parent); t += 0.5; return; }
      if (p === "（笑）") {
        const wrap = el("span", "nb", null, parent);
        const l = el("span", "laugh", "（笑）", wrap);
        tl.call(sfx, ["pop", 0.8], t);
        tl.fromTo(l, { autoAlpha: 0, scale: 2.4, rotation: -30 }, { autoAlpha: 1, scale: 1, rotation: 8, duration: 0.3, ease: "power4.in" }, t);
        tl.call(scrollTo, [l], t);
        t += 0.7;
        glue(parts, pi, wrap, out);
        return;
      }
      if (p === "……") {
        const wrap = el("span", "nb", null, parent);
        for (let k = 0; k < 6; k++) {
          const d = el("span", "dot", "·", wrap);
          tl.fromTo(d, { autoAlpha: 0, y: -30, scale: 0.3 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.25, ease: "back.out(4)" }, t);
          tl.call(scrollTo, [d], t);
          t += 0.2;
        }
        t += 0.3;
        glue(parts, pi, wrap, out);
        return;
      }
      /* 一個短句包成一組（只在標點處換行）；標點不准跑到行首：跟前一個字綁在一起 */
      phrases(p).forEach(ph => {
        const box = el("span", "cl", null, parent);
        const arr = Array.from(ph);
        for (let i = 0; i < arr.length; i++) {
          if (i + 1 < arr.length && CLOSERS.includes(arr[i + 1])) {
            const g = el("span", "nb", null, box);
            out.push(addChar(arr[i], g));
            while (i + 1 < arr.length && CLOSERS.includes(arr[i + 1])) out.push(addChar(arr[++i], g));
          } else {
            out.push(addChar(arr[i], box));
          }
        }
      });
    });
    return out;
  }

  const top = text.split(/(\[\[[^\]]+\]\])/);
  const segs = [];
  top.forEach((part, pi) => {
    if (!part) return;
    const m = part.match(/^\[\[(.+)\|(.+)\]\]$/);
    if (m) {
      const seg = el("span", "seg", null, inner);
      const chars = addPlain(m[1], seg);
      const [name, arg] = m[2].split(":");
      segs.push({ name, seg, chars });
      tl.call(() => SEG_FX[name] && SEG_FX[name](seg, chars, arg), [], t);
      t += 0.25;
      if (seg.lastElementChild) glue(top, pi, seg.lastElementChild, []);
    } else {
      addPlain(part, inner);
    }
  });
  bindSegs(inner);
  fitInner(inner, viewH, opts.minFont || 64);

  let finished = false;
  const api = {
    tl, inner,
    get done() { return finished; },
    onDone: null,
    play() { tl.play(); return api; },
    skip() {
      if (finished) return;
      tl.progress(1, true);
      /* 跳過打字時特效不會播，但螢光筆、紅字、金句這些「結果」要留在畫面上 */
      segs.forEach(s => SEG_END[s.name] && SEG_END[s.name](s.chars));
      const bottom = inner.scrollHeight;
      if (bottom > viewH) { offset = bottom - viewH + 16; gsap.to(inner, { y: -offset, duration: 0.3 }); }
      api._finish();
    },
    _finish() {
      if (finished) return;
      finished = true;
      if (avatar) gsap.to(avatar, { y: 0, duration: 0.2 });
      api.onDone && api.onDone();
    }
  };
  tl.eventCallback("onComplete", () => api._finish());
  A(tl);
  return api;
}

/* ---------- 轉場 ---------- */
function coverScale(x, y, size) {
  const dx = Math.max(x, 1920 - x), dy = Math.max(y, 1080 - y);
  return (Math.hypot(dx, dy) * 2) / size + 0.2;
}

const TRANS = {
  /* A 玻璃鏡片：從按的地方長出一片毛玻璃蓋住畫面（舊畫面糊掉），再從右上角縮回去（新畫面從模糊變清楚） */
  A(mid, from = { x: 960, y: 540 }) {
    const L = makeLens(from.x, from.y);
    const tl = gsap.timeline();
    tl.to(L, { r: L.far(), duration: 0.6, ease: "power3.in", onUpdate: L.draw })
      .call(mid)
      .call(() => { L.x = 1600; L.y = 300; L.r = L.far(); L.draw(); })
      .to(L, { r: 0, duration: 0.65, ease: "power3.out", onUpdate: L.draw, onComplete: () => L.el.remove() });
    return tl;
  },
  /* B 玻璃板：一片片斜斜的彩色玻璃從左邊滑過去 */
  B(mid) {
    const bars = [];
    const tints = [C.coral, C.sky, C.yellow, "#B49CFF", C.coral, C.sky];
    for (let i = 0; i < 6; i++) {
      const b = el("div", "trans-shape tr-glass tinted", null, transEl);
      Object.assign(b.style, { width: "460px", height: "1500px", borderRadius: "60px" });
      b.style.setProperty("--tint", tints[i]);
      gsap.set(b, { x: -700, y: -210, skewX: -18 });
      bars.push(b);
    }
    const tl = gsap.timeline();
    tl.to(bars, { x: (i) => i * 360 - 120, duration: 0.5, ease: "power3.out", stagger: 0.05 })
      .call(mid)
      .to(bars, { x: 2400, duration: 0.5, ease: "power3.in", stagger: 0.05, onComplete: () => bars.forEach(b => b.remove()) }, "+=0.05");
    return tl;
  },
  /* C 上下兩片毛玻璃合起來再打開 */
  C(mid) {
    const top = el("div", "trans-shape tr-glass", null, transEl);
    const bot = el("div", "trans-shape tr-glass", null, transEl);
    Object.assign(top.style, { width: "1920px", height: "600px", borderRadius: "0 0 80px 80px" });
    Object.assign(bot.style, { width: "1920px", height: "600px", borderRadius: "80px 80px 0 0" });
    gsap.set(top, { y: -640 });
    gsap.set(bot, { y: 1120 });
    const tl = gsap.timeline();
    tl.to(top, { y: -60, duration: 0.45, ease: "power3.in" })
      .to(bot, { y: 540, duration: 0.45, ease: "power3.in" }, "<")
      .to([top, bot], { scaleY: 1.04, duration: 0.08, yoyo: true, repeat: 1, ease: "power1.out" })
      .call(mid)
      .to(top, { y: -680, duration: 0.55, ease: "power3.inOut", delay: 0.08 })
      .to(bot, { y: 1140, duration: 0.55, ease: "power3.inOut", onComplete: () => { top.remove(); bot.remove(); } }, "<");
    return tl;
  },
  /* D 玻璃泡泡風暴：泡泡從四面八方飛進來，畫面變毛玻璃，再全部往外噴開 */
  D(mid) {
    const n = FX.low ? 12 : 24;
    const shapes = [];
    const cover = el("div", "trans-full tr-glass", null, transEl);
    gsap.set(cover, { autoAlpha: 0 });
    for (let i = 0; i < n; i++) {
      const s = makeShape(R(["circle", "circle", "pill", "ring", "star", "half"]), R(200, 420, 1), R([C.coral, C.sky, C.yellow, "#B49CFF", C.white]), transEl);
      const ang = R(0, Math.PI * 2);
      gsap.set(s, { x: 960 + Math.cos(ang) * 1700 - 160, y: 540 + Math.sin(ang) * 1300 - 160, rotation: R(-180, 180) });
      shapes.push(s);
    }
    const tl = gsap.timeline();
    tl.to(shapes, { x: () => R(-120, 1720), y: () => R(-120, 900), rotation: () => R(-60, 60), duration: 0.7, ease: "back.out(1.4)", stagger: 0.012 })
      .to(cover, { autoAlpha: 1, duration: 0.25 }, "-=0.25")
      .call(mid)
      .to(cover, { autoAlpha: 0, duration: 0.4 }, "+=0.05")
      .to(shapes, {
        x: (i, t) => (gsap.getProperty(t, "x") - 860) * 2.6 + 860,
        y: (i, t) => (gsap.getProperty(t, "y") - 440) * 2.6 + 440,
        rotation: () => R(-360, 360), scale: 0.4, duration: 0.7, ease: "power3.in", stagger: 0.008
      }, "<")
      .call(() => { shapes.forEach(s => s.remove()); cover.remove(); });
    return tl;
  },
  /* E 翻牌 */
  E(mid) {
    const tl = gsap.timeline();
    tl.to(world, { rotationY: 90, duration: 0.45, ease: "power3.in" })
      .call(mid)
      .fromTo(world, { rotationY: -90 }, { rotationY: 0, duration: 0.55, ease: "back.out(1.4)" })
      .set(world, { clearProps: "rotationY,transform" });
    return tl;
  }
};
