gsap.registerPlugin(
  CustomEase, CustomBounce, CustomWiggle, SplitText,
  DrawSVGPlugin, MorphSVGPlugin, Physics2DPlugin, ScrambleTextPlugin
);

CustomBounce.create("hop", { strength: 0.55, squash: 2.2, squashID: "hop-squash" });
CustomWiggle.create("shakeX", { wiggles: 7, type: "easeOut" });
CustomWiggle.create("shakeY", { wiggles: 6, type: "easeOut" });
CustomWiggle.create("wig", { wiggles: 4, type: "uniform" });
CustomWiggle.create("tremble", { wiggles: 30, type: "uniform" });

CustomEase.create("out", "0.23, 1, 0.32, 1");
CustomEase.create("expo", "0.16, 1, 0.3, 1");
CustomEase.create("inOut", "0.77, 0, 0.175, 1");
CustomEase.create("drawer", "0.32, 0.72, 0, 1");
CustomEase.create("exit", "0.55, 0, 0.9, 0.35");
CustomEase.create("dive", "0.7, 0, 0.84, 0");

const SPRING = {};
function makeSpring(name, damping, response) {
  const w = 2 * Math.PI / response;
  const under = damping < 1;
  const wd = under ? w * Math.sqrt(1 - damping * damping) : 0;
  const x = (t) => under
    ? 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + (damping * w / wd) * Math.sin(wd * t))
    : 1 - (1 + w * t) * Math.exp(-w * t);
  const env = (t) => under ? Math.exp(-damping * w * t) / Math.sqrt(1 - damping * damping) : (1 + w * t) * Math.exp(-w * t);
  let T = response * 0.5;
  while (env(T) > 0.004 && T < 3) T += 0.01;
  let d = "M0,0";
  for (let i = 1; i < 90; i++) { const p = i / 90; d += " L" + p.toFixed(4) + "," + x(p * T).toFixed(4); }
  CustomEase.create(name, d + " L1,1");
  SPRING[name] = { ease: name, duration: +T.toFixed(2) };
}
makeSpring("spring", 1, 0.42);
makeSpring("springSlow", 1, 0.72);
makeSpring("springPop", 0.74, 0.4);
makeSpring("springBouncy", 0.52, 0.5);

const C = {
  cream: "#1D1C21", navy: "#0F0E14", coral: "#FF3D9A",
  sky: "#2FD3FF", yellow: "#FFD23F", white: "#ECEAE4", red: "#FF4136",
  orange: "#FF6B2C", lime: "#9BF04A", blue: "#2A7BFF"
};
const PALETTE = [C.coral, C.sky, C.yellow, C.lime, C.orange];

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
  reduced: /[?&]reduced\b/.test(location.search),
  anims: [],
  leave: []
};
function setReduced(on) {
  FX.reduced = on;
  document.body.classList.toggle("reduced", on);
}
setReduced(FX.reduced);
function blurOK() { return !FX.reduced; }
function onLeave(fn) { FX.leave.push(fn); }
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;

const GPU_NAME = (() => {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return name;
  } catch (e) { return ""; }
})();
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

function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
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

function rectOf(e) {
  const r = e.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const k = FX.scale;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
}
function centerOf(e) { const r = rectOf(e); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }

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
function noGlass(e) {
  if (e.nodeType !== 1 || getComputedStyle(e).backdropFilter !== "none") return false;
  const kids = e.getElementsByTagName("*");
  if (kids.length > 60) return false;
  for (const k of kids) if (getComputedStyle(k).backdropFilter !== "none") return false;
  return true;
}
function softTargets(targets) {
  if (!blurOK()) return false;
  const list = gsap.utils.toArray(targets);
  return list.length > 0 && list.length <= 40 && list.every(noGlass);
}
function takeOpts(vars, defs) {
  const v = { ...vars }, o = {};
  for (const k in defs) { o[k] = k in v ? v[k] : defs[k]; delete v[k]; }
  return [v, o];
}

function popIn(targets, vars = {}) {
  const many = gsap.utils.toArray(targets).length > 5;
  const [v, o] = takeOpts(vars, { blur: true, dist: 18 });
  const from = { autoAlpha: 0, scale: 0.86, y: "+=" + o.dist };
  const to = { autoAlpha: 1, scale: 1, y: "-=" + o.dist, ...SPRING.springPop, ...v };
  if (FX.reduced) { delete from.scale; delete from.y; delete to.scale; delete to.y; to.duration = 0.3; to.ease = "out"; }
  if (o.blur && softTargets(targets)) { from.filter = "blur(8px)"; to.filter = "blur(0px)"; to.clearProps = "filter"; }
  return gsap.fromTo(targets, from, withSound(targets, to, many ? "tap" : "pop", "start", many ? 0.6 : 0.6));
}
function slam(targets, vars = {}) {
  const many = gsap.utils.toArray(targets).length > 1;
  const [v, o] = takeOpts(vars, { blur: true, from: 1.55 });
  const from = { autoAlpha: 0, scale: o.from };
  const to = { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.6, ease: "expo", ...v };
  if (FX.reduced) { delete from.scale; delete to.scale; to.duration = 0.3; }
  if (o.blur && softTargets(targets)) { from.filter = "blur(14px)"; to.filter = "blur(0px)"; to.clearProps = "filter"; }
  return gsap.fromTo(targets, from, withSound(targets, to, many ? "tap" : "thud", "start", many ? 0.7 : 1));
}
function rise(targets, vars = {}) {
  const [v, o] = takeOpts(vars, { blur: true, dist: 36, sound: "tap", vol: 0.5 });
  const from = { autoAlpha: 0, y: "+=" + o.dist };
  const to = { autoAlpha: 1, y: "-=" + o.dist, duration: 0.8, ease: "expo", ...v };
  if (FX.reduced) { delete from.y; delete to.y; to.duration = 0.35; }
  if (o.blur && softTargets(targets)) { from.filter = "blur(10px)"; to.filter = "blur(0px)"; to.clearProps = "filter"; }
  return gsap.fromTo(targets, from, o.sound ? withSound(targets, to, o.sound, "start", o.vol) : to);
}
function fadeAway(targets, vars = {}) {
  return gsap.to(targets, { autoAlpha: 0, y: "-=24", scale: 0.97, duration: 0.3, ease: "out", ...vars });
}
function squashJump(chars, rounds = 2, slow = 1) {
  const up = 0.22 * slow, down = 0.5 * slow, st = 0.07 * slow;
  const tl = gsap.timeline({ repeat: rounds - 1, onRepeat: () => sfx("boing", 0.6) });
  tl.fromTo(chars, { y: 0 }, { y: -70, duration: up, ease: "power2.out", stagger: st })
    .to(chars, { y: 0, duration: down, ease: "hop", stagger: st }, up)
    .fromTo(chars, { scaleX: 1, scaleY: 1 },
      { scaleX: 1.25, scaleY: 0.72, transformOrigin: "50% 100%", duration: down, ease: "hop-squash", stagger: st }, up);
  return tl;
}
function wiggle(target, deg = 4, dur = 1.6, rest = 2.6) {
  if (FX.reduced) return null;
  return A(gsap.to(target, { rotation: deg, duration: dur, ease: "wig", repeat: -1, repeatDelay: rest }));
}
function pressFx(btn) {
  return gsap.timeline()
    .to(btn, { scale: 0.93, duration: 0.09, ease: "out", overwrite: "auto" })
    .to(btn, { scale: 1, ...SPRING.spring });
}
let lastShake = 0;
function shake(strength = 20) {
  if (FX.reduced) return;
  const now = performance.now();
  if (now - lastShake < 600) return;
  lastShake = now;
  const k = Math.min(strength, 60) / 60;
  gsap.fromTo(world, { scale: 1 + 0.02 * k }, { scale: 1, duration: 0.7, ease: "expo", overwrite: "auto" });
  if (strength >= 30) gsap.fromTo(world, { y: 0 }, { y: 4 + 6 * k, duration: 0.45, ease: "shakeY", overwrite: "auto" });
}
function hitStop(ms = 75, fn) {
  if (FX.reduced || FX.warming || gsap.globalTimeline.paused()) { if (fn) fn(); return; }
  gsap.globalTimeline.pause();
  setTimeout(() => { gsap.globalTimeline.resume(); if (fn) fn(); }, ms);
}
const SOUNDS = {
  click:   { files: ["click"], vol: 1 },
  pop:     { files: ["pop_01", "pop_02", "pop_03"], vol: 1 },
  slam:    { files: ["slam_01", "slam_02", "slam_03"], vol: 1 },
  boing:   { files: ["boing_01", "boing_02", "boing_03"], vol: 1 },
  whoosh:  { files: ["whoosh"], vol: 1 },
  type:    { files: ["type_01", "type_02", "type_03"], vol: 1 },
  sparkle: { files: ["sparkle_soft"], vol: 0.85, gap: 2.5 },
  fail:    { files: ["fail"], vol: 1 },
  wasted:  { files: ["wasted"], vol: 1 },
  honour:  { files: ["honour"], vol: 1 },
  vineBoom:   { files: ["m_vine_boom"], vol: 1 },
  huh:        { files: ["m_huh_cat"], vol: 1 },
  scratch:    { files: ["m_record_scratch"], vol: 1 },
  smokeAlarm: { files: ["m_smoke_detector"], vol: 1 },
  bruh:       { files: ["m_bruh"], vol: 1 },
  emoDamage:  { files: ["m_emotional_damage"], vol: 1 },
  pipe:       { files: ["m_metal_pipe"], vol: 1 },
  animeWow:   { files: ["m_anime_wow"], vol: 1 },
  losingHorn: { files: ["m_losing_horn"], vol: 1 },
  xpError:    { files: ["m_xp_error"], vol: 1 },
  airhorn:    { files: ["m_airhorn"], vol: 1 },
  missionPassed: { files: ["m_mission_passed"], vol: 1 },
  amongUs:    { files: ["m_among_us"], vol: 1 },
  sadViolin:  { files: ["m_sad_violin"], vol: 1 },
  ohNo:       { files: ["m_oh_no"], vol: 1 },
  stamp:   { files: ["stamp"], vol: 1 },
  tick:    { files: ["tick"], vol: 1 },
  tickHi:  { files: ["tick_hi"], vol: 1 },
  boom:    { files: ["boom"], vol: 1 },
  fanfare: { files: ["fanfare"], vol: 1 },
  glitch:  { files: ["glitch"], vol: 1 },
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
  shutter: { files: ["shutter"], vol: 1 },
  mem_dog:  { files: ["mem_dog"], vol: 1 },
  mem_ipad: { files: ["mem_ipad"], vol: 1 },
  mem_87:   { files: ["mem_87"], vol: 1 },
  mem_bike: { files: ["mem_bike"], vol: 1 },
  mem_roar: { files: ["mem_roar"], vol: 1 },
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
  rain: { files: ["d_rain_01", "d_rain_02", "d_rain_03"], vol: 1 },
  pptWhoosh:   { files: ["ppt_whoosh"], vol: 1 },
  pptLaser:    { files: ["ppt_laser"], vol: 1 },
  pptFall:     { files: ["ppt_fall"], vol: 1 },
  pptApplause: { files: ["ppt_applause"], vol: 1 },
  pptCamera:   { files: ["ppt_camera"], vol: 1 },
  pptBoing:    { files: ["ppt_boing"], vol: 1 },
  pptDing:     { files: ["ppt_ding"], vol: 1 },
  pptCash:     { files: ["ppt_cash"], vol: 1 },
  pptClick:    { files: ["ppt_click"], vol: 1 },
  gtaIntro: { files: ["gta_intro"], vol: 1 },
  gta6: { files: ["gta6_theme.m4a"], get vol() { return BGM_GAIN; } }
};
const sfxURL = (f) => "assets/sfx/" + (f.includes(".") ? f : f + ".wav");
const SFX = {
  on: true, master: 0.8, ready: false, pool: {}, last: {},
  ctx: null, out: null, buf: {}, live: new Set(),
  busy: ["click", "pop", "tap", "type", "blip", "hover", "swish", "thud", "boing", "slam", "whoosh", "zip", "tick", "tickHi", "stamp", "flip", "spoke", "pencil", "bloop", "wood", "pip", "tock", "pluck", "kalimba", "hat", "chimeS", "rain", "bubble"],
  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || location.protocol === "file:") return;
    try { this.ctx = new AC(); } catch (e) { return; }
    this.out = this.ctx.createGain();
    this.out.connect(this.ctx.destination);
    const files = new Set();
    for (const k in SOUNDS) SOUNDS[k].files.forEach(f => files.add(f));
    files.forEach(f => {
      fetch(sfxURL(f))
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
        const a = new Audio(sfxURL(f));
        a.preload = "auto";
        return a;
      }));
    }
  },
  play(name, vol = 1) {
    if (!this.on || this.hush || !SOUNDS[name]) return;
    this.prime();
    const now = performance.now();
    if (now - (this.last[name] || 0) < (SOUNDS[name].gap || 0.035) * 1000) return;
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
    if (SOUNDS[name].files.length > 1) {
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
  },
  track(name, o = {}) {
    const S = this, f = SOUNDS[name].files[0], ctx = this.ctx;
    const base = Math.min(1, SOUNDS[name].vol * this.master);
    const at = o.at || 0;
    let mul = o.vol === undefined ? 1 : o.vol, gn = null;
    const born = performance.now();
    let src = null, startAt = 0, a = null, started = false, last = at, lastAt = born, off = false;
    const playAt = (t) => {
      if (!S.on || off || !ctx || !S.buf[f] || t > S.buf[f].duration - 0.5) return;
      src = ctx.createBufferSource();
      const g = gn = ctx.createGain();
      g.gain.value = base * mul;
      src.buffer = S.buf[f];
      src.connect(g);
      g.connect(S.out);
      startAt = ctx.currentTime + 0.05 - t;
      src.start(ctx.currentTime + 0.05, t);
      S.live.add(src);
      const me = src;
      src.onended = () => S.live.delete(me);
    };
    const stop = () => {
      off = true;
      if (src) { try { src.stop(); } catch (e) {} S.live.delete(src); }
      if (a) a.pause();
      src = null; a = null;
    };
    let fadeEnd = 0;
    const fade = (v, dur = 1) => {
      mul = v;
      fadeEnd = performance.now() + dur * 1000;
      if (gn && ctx) {
        const now = ctx.currentTime, p = gn.gain;
        p.cancelScheduledValues(now);
        p.setValueAtTime(p.value, now);
        p.linearRampToValueAtTime(base * v, now + dur);
      } else if (a) gsap.to(a, { volume: Math.min(1, base * v), duration: dur, ease: "none" });
    };
    const seek = (t) => {
      if (off || t <= last) return;
      last = t;
      lastAt = performance.now();
      if (src && ctx) {
        const cur = gn ? gn.gain.value : base * mul;
        try { src.stop(); } catch (e) {}
        S.live.delete(src);
        src = null;
        playAt(t);
        if (gn) {
          const now = ctx.currentTime, left = Math.max(0, (fadeEnd - performance.now()) / 1000);
          gn.gain.setValueAtTime(cur, now);
          if (left > 0.05) gn.gain.linearRampToValueAtTime(base * mul, now + left);
          else gn.gain.setValueAtTime(base * mul, now);
        }
      } else if (a) { try { a.currentTime = t; } catch (e) {} }
    };
    if (ctx) playAt(at);
    else if (this.on) {
      this.prime();
      a = this.pool[name] && this.pool[name][0];
      if (a) {
        a.volume = Math.min(1, base * mul);
        try { a.currentTime = at; } catch (e) {}
        const p = a.play();
        if (p) p.catch(() => { a = null; });
      }
    }
    return {
      time() {
        const now = performance.now();
        const k = gsap.globalTimeline.timeScale();
        if (k !== 1 && !off) stop();
        let t = null;
        if (src && ctx.state === "running") t = ctx.currentTime - startAt - (ctx.outputLatency || 0);
        else if (a && !a.ended) {
          if (!a.paused && a.currentTime > at) started = true;
          if (started) t = a.paused ? null : a.currentTime;
          else if (now - born < 1500) t = at;
          else { a.pause(); a = null; }
        }
        if (t === null) {
          t = last + (now - lastAt) / 1000 * k;
          if (!src && !a && ctx) playAt(t);
        }
        t = Math.max(t, last);
        last = t;
        lastAt = now;
        return t;
      },
      stop,
      fade,
      seek
    };
  }
};
SFX.init();

const MUSIC = {
  wmu:  { file: "bgm_wmu.m4a",  A: 0.6836, B: 37.4382 },
  ib:   { file: "bgm_ib.m4a",   A: 24.22,  B: 49.82 },
  wfl:  { file: "bgm_wfl.m4a",  A: 2.073,  B: 91.9831 },
  baby: { file: "bgm_baby.m4a", S: 12.5, A: 33.871, B: 96.7281 },
  iris: { file: "bgm_iris.m4a" },
  bling: { file: "bgm_bling.m4a", A: 0, B: 208.5 }
};
const BGM_VOL = { intro: 0.45, profile: 0.4, kickoff: 0.45, menu: 0.35, answer: 0.25, q11: 0.3, golden: 0.55, fake: 0.45 };
const BGM_GAIN = 0.6;

const BGM = {
  raw: {}, buf: {}, dec: {}, pos: {}, els: {}, cur: null,
  init() {
    if (SFX.ctx) {
      for (const k in MUSIC) fetch(sfxURL(MUSIC[k].file)).then(r => r.ok ? r.arrayBuffer() : null).then(d => { if (d) this.raw[k] = d; }).catch(() => {});
    } else {
      gsap.ticker.add(() => {
        const c = this.cur, m = c && MUSIC[c.k];
        if (c && c.el && m.B && c.el.currentTime >= m.B) c.el.currentTime -= m.B - m.A;
      });
    }
  },
  lvl(v) { return Math.min(1, v * BGM_GAIN * SFX.master); },
  prep(...ks) { if (!FX.warming) ks.forEach(k => this.load(k)); },
  load(k) {
    const ctx = SFX.ctx;
    if (!ctx) return Promise.resolve(null);
    if (this.buf[k]) return Promise.resolve(this.buf[k]);
    if (this.dec[k]) return this.dec[k];
    const get = this.raw[k] ? Promise.resolve(this.raw[k]) : fetch(sfxURL(MUSIC[k].file)).then(r => r.arrayBuffer()).then(d => (this.raw[k] = d));
    return (this.dec[k] = get
      .then(d => new Promise((ok, no) => ctx.decodeAudioData(d.slice(0), ok, no)))
      .then(b => { delete this.dec[k]; this.buf[k] = b; return b; })
      .catch(() => { delete this.dec[k]; return null; }));
  },
  drop(...ks) { ks.forEach(k => { if (!this.cur || this.cur.k !== k) delete this.buf[k]; }); },
  now() { return this.cur ? this.posOf(this.cur) : 0; },
  posOf(c) {
    if (c.el) return c.el.currentTime;
    if (!c.src) return c.wait ? c.off + (performance.now() - c.asked) / 1000 : c.off;
    const m = MUSIC[c.k];
    let p = c.off + Math.max(0, SFX.ctx.currentTime - c.t0);
    if (m.B && p >= m.B) p = m.A + (p - m.A) % (m.B - m.A);
    return p;
  },
  play(k, o = {}) {
    if (FX.warming) return;
    const c = this.cur;
    if (c && k && c.k === k && o.at === undefined) { this.vol(o.vol === undefined ? c.v : o.vol, o.fade === undefined ? 1 : o.fade); return; }
    this.stop(o.out === undefined ? 0.8 : o.out);
    if (!k || !MUSIC[k]) return;
    const at = o.at !== undefined ? o.at : o.resume && this.pos[k] !== undefined ? this.pos[k] : MUSIC[k].S || 0;
    const n = this.cur = { k, v: o.vol === undefined ? 0.4 : o.vol, off: at, asked: performance.now(), fadeIn: o.fade === undefined ? 0.8 : o.fade, src: null, g: null, el: null, t0: 0 };
    if (SFX.on) this.start(n);
  },
  start(n) {
    const ctx = SFX.ctx, m = MUSIC[n.k];
    if (!ctx) return this.startEl(n);
    n.wait = true;
    this.load(n.k).then(b => {
      n.wait = false;
      if (!b || this.cur !== n || !SFX.on || n.src) return;
      let off = n.off + (performance.now() - n.asked) / 1000;
      if (m.B && off >= m.B) off = m.A + (off - m.A) % (m.B - m.A);
      if (off >= b.duration - 0.05) return;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b;
      if (m.B) { src.loop = true; src.loopStart = m.A; src.loopEnd = m.B; }
      src.connect(g);
      g.connect(SFX.out);
      const t = ctx.currentTime + 0.03;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(this.lvl(n.v), t + Math.max(0.02, n.fadeIn));
      src.start(t, off);
      Object.assign(n, { src, g, t0: t, off });
    });
  },
  startEl(n) {
    const a = this.els[n.k] || (this.els[n.k] = Object.assign(new Audio(sfxURL(MUSIC[n.k].file)), { preload: "auto" }));
    gsap.killTweensOf(a);
    try { a.currentTime = n.off; } catch (e) {}
    a.volume = 0;
    const p = a.play();
    if (p) p.catch(() => {});
    n.el = a;
    gsap.to(a, { volume: this.lvl(n.v), duration: Math.max(0.02, n.fadeIn), ease: "none" });
  },
  kill(c, fade) {
    const f = Math.max(0.02, fade);
    if (c.src) {
      const t = SFX.ctx.currentTime, p = c.g.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(0, t + f);
      try { c.src.stop(t + f + 0.05); } catch (e) {}
    }
    if (c.el) { const a = c.el; gsap.killTweensOf(a); gsap.to(a, { volume: 0, duration: f, ease: "none", onComplete: () => a.pause() }); }
    c.src = c.g = c.el = null;
  },
  stop(fade = 0.8) {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    if (MUSIC[c.k].B) this.pos[c.k] = this.posOf(c);
    this.kill(c, fade);
  },
  vol(v, dur = 1) {
    const c = this.cur;
    if (!c) return;
    c.v = v;
    if (c.g) {
      const t = SFX.ctx.currentTime, p = c.g.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(this.lvl(v), t + Math.max(0.02, dur));
    } else if (c.el) { gsap.killTweensOf(c.el); gsap.to(c.el, { volume: this.lvl(v), duration: dur, ease: "none" }); }
  },
  seek(t, x = 0.25) {
    const c = this.cur;
    if (!c) return;
    const n = { ...c, off: t, asked: performance.now(), fadeIn: x, src: null, g: null, el: null };
    this.kill(c, x);
    this.cur = n;
    if (SFX.on) this.start(n);
  },
  hold() { const c = this.cur; if (!c) return; c.off = this.posOf(c); c.wait = false; this.kill(c, 0.05); },
  wake() { const c = this.cur; if (!c || c.src || c.el) return; c.asked = performance.now(); c.fadeIn = 0.6; this.start(c); }
};
BGM.init();
function bgm(k, o) { BGM.play(k, o); }
function setSound(on) {
  SFX.on = on;
  if (!on) { SFX.muteAll(); BGM.hold(); } else BGM.wake();
}
function sfx(name, vol) { SFX.play(name, vol); }
function flash(op = 1) {
  const o = Math.min(op, FX.reduced ? 0.12 : 0.38);
  gsap.fromTo("#flash", { opacity: o, scale: 0.92 }, { opacity: 0, scale: 1.08, duration: 0.7, ease: "out", overwrite: true });
}
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  gsap.killTweensOf(t);
  sfx("blip");
  gsap.timeline().set(t, { autoAlpha: 1 }).to(t, { autoAlpha: 0, delay: Math.max(1.6, msg.length * 0.09), duration: 0.4 });
}
function letterbox(on) {
  if (FX.lb !== on && FX.lb !== undefined) sfx("swish", 0.7);
  FX.lb = on;
  gsap.to("#letterbox .lb-top", { yPercent: on ? 100 : 0, duration: 0.8, ease: "inOut" });
  gsap.to("#letterbox .lb-bot", { yPercent: on ? -100 : 0, duration: 0.8, ease: "inOut" });
}
const MOODS = {
  [C.cream]:  { base: "#1D1C21", c: ["#FF3D9A", "#2FD3FF", "#FFD23F", "#7B4DFF"], a: 0.3 },
  [C.navy]:   { base: "#0F0E14", c: ["#6A2FD8", "#1E5BFF", "#C2337E", "#138E9C"], a: 0.26 },
  [C.coral]:  { base: "#221A21", c: ["#FF3D9A", "#FF6B2C", "#FF8FC8", "#A93CFF"], a: 0.34 },
  [C.sky]:    { base: "#171D25", c: ["#2FD3FF", "#2A7BFF", "#7CF0FF", "#7B4DFF"], a: 0.32 },
  [C.yellow]: { base: "#211F1A", c: ["#FFD23F", "#FF6B2C", "#FFE98A", "#9BF04A"], a: 0.3 },
  [C.white]:  { base: "#1F1E23", c: ["#ECEAE4", "#2FD3FF", "#FF3D9A", "#FFD23F"], a: 0.2 },
  [C.orange]: { base: "#221B18", c: ["#FF6B2C", "#FFD23F", "#FF3D9A", "#FF9A5C"], a: 0.32 },
  [C.lime]:   { base: "#191F19", c: ["#9BF04A", "#2FD3FF", "#FFD23F", "#4BE08A"], a: 0.3 }
};
function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function moodVals(m) {
  const o = { a: m.a };
  [m.base, ...m.c].forEach((h, i) => { const [r, g, b] = rgbOf(h); o["r" + i] = r; o["g" + i] = g; o["b" + i] = b; });
  return o;
}
const WALL = {
  cv: $("#bgGlow"), ctx: null, dirty: true, paused: false, n: 0,
  col: moodVals(MOODS[C.cream]),
  spots: [
    { x: 0.1, y: 0.14, r: 0.62, dx: 0, dy: 0, k: 1 },
    { x: 0.92, y: 0.88, r: 0.6, dx: 0, dy: 0, k: 1 },
    { x: 0.86, y: 0.1, r: 0.42, dx: 0, dy: 0, k: 1 },
    { x: 0.16, y: 0.9, r: 0.46, dx: 0, dy: 0, k: 1 }
  ],
  touch() { WALL.dirty = true; },
  draw() {
    const ctx = this.ctx || (this.ctx = this.cv && this.cv.getContext("2d"));
    if (!ctx) return;
    const W = this.cv.width, H = this.cv.height, m = this.col;
    const c = (i, a) => `rgba(${m["r" + i] | 0},${m["g" + i] | 0},${m["b" + i] | 0},${a.toFixed(3)})`;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = c(0, 1);
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    this.spots.forEach((s, i) => {
      const x = (s.x + s.dx) * W, y = (s.y + s.dy) * H, r = s.r * s.k * W;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c(i + 1, m.a));
      g.addColorStop(0.35, c(i + 1, m.a * 0.55));
      g.addColorStop(0.7, c(i + 1, m.a * 0.15));
      g.addColorStop(1, c(i + 1, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
    ctx.globalCompositeOperation = "source-over";
  },
  pause(on) {
    this.paused = on;
    const bg = $("#bg");
    if (bg) bg.style.visibility = on ? "hidden" : "";
    if (!on) this.dirty = true;
  }
};
gsap.ticker.add(() => {
  if (!WALL.dirty || WALL.paused) return;
  if (++WALL.n % 2) return;
  WALL.dirty = false;
  WALL.draw();
});
function setBg(color, dur = 0.9) {
  FX.bg = color;
  const m = MOODS[color] || MOODS[C.cream];
  gsap.to(WALL.col, { ...moodVals(m), duration: dur, ease: "sine.inOut", overwrite: true, onUpdate: WALL.touch });
}
function startWallpaper() {
  WALL.spots.forEach((s, i) => {
    gsap.killTweensOf(s);
    s.dx = s.dy = 0; s.k = 1;
    if (FX.reduced) return;
    gsap.to(s, { dx: () => R(-0.14, 0.14), dy: () => R(-0.14, 0.14), k: () => R(0.82, 1.22), duration: () => R(9, 14), ease: "sine.inOut", repeat: -1, yoyo: true, repeatRefresh: true, delay: -i * 2.5, onUpdate: WALL.touch });
  });
  WALL.dirty = true;
  WALL.draw();
}
startWallpaper();

const SPLAT_COLS = [C.coral, C.sky, C.yellow, C.lime, C.orange];
let splatN = 0;
function makeLens(x, y, tint) {
  const color = tint || SPLAT_COLS[splatN++ % SPLAT_COLS.length];
  const cv = el("canvas", "tr-splat", null, transEl);
  cv.width = cv.height = 512;
  const ctx = cv.getContext("2d");
  const O = 256, R0 = 196;
  ctx.fillStyle = color;
  for (let i = 0; i < 9; i++) {
    const a = R(0, Math.PI * 2), len = R(215, 246), w = R(7, 15);
    ctx.save();
    ctx.translate(O, O);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(R0 * 0.6, -w);
    ctx.quadraticCurveTo(len - w, -w * 0.5, len - w, 0);
    ctx.arc(len - w, 0, w * 0.9, -Math.PI / 2, Math.PI / 2);
    ctx.quadraticCurveTo(len - w, w * 0.5, R0 * 0.6, w);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 16; i++) {
    const a = R(0, Math.PI * 2), d = R(212, 248), r = R(2.5, 9);
    ctx.beginPath();
    ctx.arc(O + Math.cos(a) * d, O + Math.sin(a) * d, Math.min(r, 252 - d), 0, Math.PI * 2);
    ctx.fill();
  }
  const N = 14, pts = [];
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, r = R0 * R(0.9, 1.08);
    pts.push([O + Math.cos(a) * r, O + Math.sin(a) * r]);
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  ctx.beginPath();
  let m0 = mid(pts[N - 1], pts[0]);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < N; i++) { const q = mid(pts[i], pts[(i + 1) % N]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]); }
  ctx.fill();
  const rot = R(0, 360);
  const L = { el: cv, r: 0, x, y };
  L.far = (px = L.x, py = L.y) => (Math.hypot(Math.max(px, 1920 - px), Math.max(py, 1080 - py)) + 60);
  L.draw = () => { cv.style.transform = `translate(${L.x - O}px,${L.y - O}px) scale(${(L.r / (R0 * 0.86)).toFixed(4)}) rotate(${rot}deg)`; };
  L.draw();
  return L;
}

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
  zigzag: "M2,70 L18,30 L34,70 L50,30 L66,70 L82,30 L98,70",
  crown: "M6,82 L12,26 L32,50 L50,14 L68,50 L88,26 L94,82Z",
  arrow: "M4,38 H54 V14 L96,50 L54,86 V62 H4Z"
};
const SHAPE_TYPES = ["circle", "tri", "star", "star4", "half", "squiggle", "zigzag", "pill", "ring", "dots", "crown", "arrow"];

function shapeBody(type) {
  if (type === "pill") return `<rect x="4" y="30" width="92" height="40" rx="20"/>`;
  if (type === "ring") return `<circle cx="50" cy="50" r="38"/>`;
  if (type === "dots") return [20, 50, 80].flatMap(x => [30, 70].map(y => `<circle cx="${x}" cy="${y}" r="10"/>`)).join("");
  return `<path d="${PATHS[type] || PATHS.circle}"/>`;
}
function makeShape(type, size, color, parent = decoEl) {
  const line = type === "squiggle" || type === "zigzag" || type === "ring";
  const body = shapeBody(type);
  const e = el("div", "sh", null, parent);
  Object.assign(e.style, { width: size + "px", height: size + "px" });
  const ink = line
    ? (c, w) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`
    : (c, w) => `fill="${c}" stroke="${c === "#000" ? "#000" : "none"}" stroke-width="${w}" stroke-linejoin="round"`;
  e.innerHTML = `<svg viewBox="0 0 100 100">`
    + `<g transform="translate(6 7)" ${ink("#000", line ? 24 : 11)}>${body}</g>`
    + `<g ${ink("#000", line ? 24 : 11)}>${body}</g>`
    + `<g class="main" ${ink(color, 13)}>${body}</g></svg>`;
  e.dataset.type = type;
  return e;
}

const AMBIENT_TYPES = ["star", "crown", "circle", "squiggle", "star4", "zigzag", "ring", "dots", "arrow"];
function ambient(n = 12, opts = {}) {
  const colors = opts.colors || PALETTE;
  n = Math.max(3, Math.round(n * 0.62));
  const shapes = [];
  for (let i = 0; i < n; i++) {
    const far = i % 3 === 1;
    const size = far ? R(46, 84, 1) : R(84, 150, 1);
    const s = makeShape(R(AMBIENT_TYPES), size, R(colors));
    if (far) s.classList.add("far");
    let x, y;
    const side = i % 4;
    if (side === 0) { x = R([R(-60, 90), R(1740 - size * 0.3, 1880)]); y = R(-size * 0.62, -size * 0.2); }
    else if (side === 1) { x = R([R(-40, 500), R(1420, 1860)]); y = R(1080 - size * 0.75, 1080 - size * 0.3); }
    else if (side === 2) { x = R(-size * 0.55, 20); y = R(160, 900); }
    else { x = R(1900 - size, 1920 - size * 0.45); y = R(160, 900); }
    gsap.set(s, { x, y, rotation: R(-30, 30) });
    shapes.push(s);
    if (!FX.reduced) {
      const k = far ? 0.5 : 1;
      A(gsap.to(s, {
        y: "+=" + R(-36, 36) * k, x: "+=" + R(-26, 26) * k, rotation: "+=" + R(-18, 18),
        duration: R(4.5, 7.5) / k, ease: "sine.inOut", repeat: -1, yoyo: true
      }));
    }
  }
  A(gsap.fromTo(shapes, { autoAlpha: 0, scale: 0.7 }, { autoAlpha: (i, t) => t.classList.contains("far") ? 0.5 : 1, scale: 1, duration: 1.1, ease: "expo", stagger: { amount: 0.6, from: "random" } }));
  return shapes;
}

const POOL = { pts: [], cfs: [], i: 0, j: 0 };
(function buildPool() {
  const kinds = ["bead", "streak", "glint", "streak", "bead"];
  for (let i = 0; i < 40; i++) POOL.pts.push(el("div", "pt " + kinds[i % kinds.length], null, fxEl));
  for (let i = 0; i < 32; i++) {
    POOL.cfs.push(i % 11 === 0 ? el("div", "cf", i % 2 ? "7" : "6", fxEl) : el("div", "cf paper" + (i % 3 ? "" : " long"), null, fxEl));
  }
})();

const SPARK_COLS = ["#FFFFFF", "#FFFFFF", C.yellow, C.sky, C.coral, C.lime];
function burst(x, y, n = 30, power = 1) {
  if (FX.reduced) return;
  n = Math.max(6, Math.round(n * 0.55));
  for (let k = 0; k < n; k++) {
    const p = POOL.pts[POOL.i++ % POOL.pts.length];
    gsap.killTweensOf(p);
    const ang = R(0, 360), v = R(420, 1000) * power, life = R(0.75, 1.15);
    const streak = p.classList.contains("streak");
    gsap.set(p, { x: x - 8, y: y - 8, autoAlpha: 1, scale: R(0.6, 1.25), rotation: streak ? ang : R(0, 90), color: R(SPARK_COLS) });
    gsap.to(p, { physics2D: { velocity: v, angle: ang, gravity: 520, friction: 0.045 }, duration: life, ease: "none" });
    gsap.to(p, { autoAlpha: 0, scale: 0.25, duration: life * 0.55, delay: life * 0.45, ease: "out" });
  }
}
function confetti(n = 30, paperOnly = false) {
  if (FX.reduced) return;
  n = Math.round(n * 0.75);
  for (let k = 0; k < n; k++) {
    let p = POOL.cfs[POOL.j++ % POOL.cfs.length];
    if (paperOnly && !p.classList.contains("paper")) p = POOL.cfs[POOL.j++ % POOL.cfs.length];
    gsap.killTweensOf(p);
    const dur = R(3.4, 4.8), delay = R(0, 0.7);
    gsap.set(p, {
      x: R(0, 1880), y: R(-220, -60), xPercent: 0, autoAlpha: 1, transformPerspective: 500,
      rotation: R(0, 360), rotationX: R(0, 360), rotationY: R(0, 360), scale: R(0.75, 1.15),
      color: R([C.coral, C.sky, C.yellow, C.lime, C.orange, "#FFFFFF"])
    });
    gsap.to(p, {
      physics2D: { velocity: R(140, 320), angle: R(70, 110), gravity: 300, friction: 0.012 },
      duration: dur, ease: "none", delay,
      onComplete: () => gsap.set(p, { autoAlpha: 0 })
    });
    gsap.to(p, { rotationX: "+=" + R(540, 1260), rotationY: "+=" + R(180, 720), rotation: "+=" + R(-120, 120), duration: dur, ease: "none", delay });
    gsap.to(p, { xPercent: R(-180, 180), duration: R(0.7, 1.2), ease: "sine.inOut", yoyo: true, repeat: 5, delay });
  }
}
function sticker(content, x, y, opts = {}) {
  const s = el("div", "sticker" + (opts.emoji ? " emoji" : ""), mark67(content), opts.parent || fxEl);
  sfx("pop", 0.8);
  gsap.set(s, { x, y, xPercent: -50, yPercent: -50 });
  const rot = opts.rot ?? R(-10, 10);
  const tl = gsap.timeline();
  tl.fromTo(s, { scale: 1.5, autoAlpha: 0, rotation: rot - 14 },
    { scale: 1, autoAlpha: 1, duration: 0.45, ease: "expo" })
    .to(s, { rotation: rot, ...SPRING.springBouncy }, 0);
  if (opts.stay == null) tl.to(s, { autoAlpha: 0, scale: 0.9, y: "-=16", duration: 0.28, ease: "out", delay: opts.hold ?? 1.4, onComplete: () => s.remove() }, 0.5);
  return s;
}

function spray(target, html, n, vars) {
  if (FX.reduced) n = Math.min(n, 2);
  const r = rectOf(target);
  for (let k = 0; k < n; k++) {
    const e = el("div", "abs spr", html, fxEl);
    e.style.fontSize = (vars.size || 60) + "px";
    e.style.lineHeight = 1;
    gsap.set(e, { x: r.x + R(0, r.w), y: r.y + (vars.fromTop ? 0 : r.h / 2), xPercent: -50, yPercent: -50 });
    gsap.timeline({ onComplete: () => e.remove() })
      .fromTo(e, { scale: 0.4, autoAlpha: 0 }, { scale: R(0.8, 1.3), autoAlpha: 1, ...SPRING.springPop, delay: k * (vars.stagger || 0.08) })
      .to(e, { y: "-=" + R(120, 240), x: "+=" + R(-70, 70), rotation: R(-45, 45), autoAlpha: 0, duration: vars.dur || 1.4, ease: "out" }, "<0.12");
  }
}
function ripple(x, y, opts = {}) {
  if (FX.reduced) return;
  const r = el("div", "ripple" + (opts.cls ? " " + opts.cls : ""), null, fxEl);
  const size = opts.size || 300;
  gsap.set(r, { x: x - size / 2, y: y - size / 2, width: size, height: size });
  gsap.timeline({ onComplete: () => r.remove() })
    .fromTo(r, { scale: 0.2, autoAlpha: 0.9 }, { scale: opts.scale || 6, duration: opts.dur || 1.1, ease: "expo" })
    .to(r, { autoAlpha: 0, duration: (opts.dur || 1.1) * 0.7, ease: "out" }, 0.15);
}

function outlined(shapes, color, vb, w = 1, h = 1) {
  return `<svg viewBox="${vb}" width="${w}em" height="${h}em" style="overflow:visible;display:block"><g fill="#000" stroke="#000" stroke-width="10" stroke-linejoin="round" transform="translate(5 6)">${shapes}</g><g fill="#000" stroke="#000" stroke-width="10" stroke-linejoin="round">${shapes}</g><g fill="${color}">${shapes}</g></svg>`;
}
const ICON = {
  spark: (c) => outlined(`<path d="${PATHS.star4}"/>`, c, "0 0 100 100"),
  note: (c) => outlined(`<ellipse cx="27" cy="63" rx="13" ry="10" transform="rotate(-22 27 63)"/><rect x="35" y="8" width="8" height="57" rx="4"/><path d="M38 8 C44 24 62 26 56 46 C53 36 47 32 38 30 Z"/>`, c, "0 0 64 80", 0.8, 1),
  heart: (c) => outlined(`<path d="M50 86 C20 64 4 48 4 28 C4 14 15 4 28 4 C38 4 46 10 50 18 C54 10 62 4 72 4 C85 4 96 14 96 28 C96 48 80 64 50 86 Z"/>`, c, "0 0 100 90", 1, 0.9),
  arrow: (c) => outlined(`<path d="M6 25 H56 V8 L94 35 L56 62 V45 H6 Z"/>`, c, "0 0 100 70", 1, 0.7),
  warn: `<svg viewBox="0 0 48 44" width="1em" height="0.92em" style="display:block"><path d="M24 3 L45 40 H3 Z" fill="#FFCC00" stroke="#FFCC00" stroke-width="5" stroke-linejoin="round"/><rect x="21.5" y="15" width="5" height="14" rx="2.5" fill="#1D1D1F"/><circle cx="24" cy="34.5" r="3" fill="#1D1D1F"/></svg>`,
  chevron: `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5 L16.5 12 L9 19.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};
const SEG_FX = {
  zoomPop(seg, chars) {
    sfx("pop");
    gsap.timeline().to(chars, { scale: 1.35, duration: 0.16, ease: "out", stagger: 0.035 })
      .to(chars, { scale: 1, ...SPRING.springBouncy, stagger: 0.035 }, 0.16);
  },
  highlight(seg, chars) {
    sfx("draw");
    hlEnds(chars);
    gsap.to(chars, { "--hl": 1, duration: 0.22, ease: "out", stagger: 0.07 });
  },
  sparkle(seg) {
    sfx("sparkle", 0.8);
    spray(seg, ICON.spark(C.yellow), 6, { size: 64, fromTop: true });
  },
  redShake(seg, chars, arg) {
    if (arg === "honour") SEG_FX.honour(seg); else sfx("fail");
    chars.forEach(c => c.classList.add("red"));
    if (FX.reduced) return;
    gsap.fromTo(chars, { x: 0 }, { x: 8, duration: 0.6, ease: "shakeX" });
    gsap.fromTo(chars, { y: 0 }, { y: 5, duration: 0.6, ease: "shakeY" });
  },
  bigShake(seg) {
    shake(34);
    sfx("slam");
    const r = rectOf(seg);
    const panel = document.querySelector("#scene .ans-panel");
    if (panel) { const p = rectOf(panel); sticker("!!", Math.min(p.x + p.w, 1850), r.y + r.h / 2, { rot: 12 }); }
    else sticker("!!", Math.min(r.x + r.w + 56, 1830), Math.max(r.y - 44, 70), { rot: 12 });
  },
  honour(seg) {
    sfx("honour");
    const av = document.querySelector("#scene .avatar-mini");
    const r = rectOf(av || seg);
    const h = el("div", "sticker honour", `榮譽<svg viewBox="0 0 40 52" width="0.72em" height="0.94em"><path d="M14 4 H26 V28 H37 L20 48 L3 28 H14 Z" fill="${C.red}" stroke="#000" stroke-width="3" stroke-linejoin="round"/></svg>`, fxEl);
    gsap.set(h, av ? { x: r.x + r.w + 10, y: r.y + r.h * 0.62, xPercent: 0, yPercent: -50, rotation: -6 }
                   : { x: Math.min(r.x + r.w + 40, 1760), y: Math.max(r.y - 56, 60), xPercent: -50, yPercent: -50, rotation: -6 });
    const arr = h.querySelector("svg");
    gsap.timeline({ onComplete: () => h.remove() })
      .fromTo(h, { autoAlpha: 0, scale: 0.85 }, { autoAlpha: 1, scale: 1, ...SPRING.springPop })
      .fromTo(arr, { y: -6 }, { y: 6, duration: 0.22, ease: "power2.in", repeat: 3, yoyo: true }, 0.1)
      .to(h, { autoAlpha: 0, y: "+=14", duration: 0.3, ease: "out" }, 1.35);
  },
  sad(seg, chars) {
    sfx("sadViolin");
    if (FX.reduced) return;
    gsap.timeline()
      .to(chars, { y: 10, rotation: (i) => (i % 2 ? 4 : -4), color: "#7A86A8", duration: 0.5, ease: "out", stagger: 0.05 })
      .to(chars, { y: 0, rotation: 0, color: "", duration: 0.6, ease: "inOut", stagger: 0.04, clearProps: "color" }, "+=1.2");
  },
  chefHat(seg) {
    sfx("drop", 0.7);
    const r = rectOf(seg);
    const hat = el("div", "abs spr", `<svg viewBox="0 0 100 90" width="150" height="135"><path d="M20,62 C2,60 2,30 22,30 C22,8 50,2 56,20 C66,6 92,12 86,36 C100,40 96,64 80,62 Z" fill="#fff" stroke="rgba(28,28,46,.82)" stroke-width="4.5" stroke-linejoin="round"/><rect x="22" y="60" width="58" height="24" rx="5" fill="#fff" stroke="rgba(28,28,46,.82)" stroke-width="4.5"/></svg>`, fxEl);
    gsap.set(hat, { x: r.x + r.w / 2 - 75, y: r.y - 150, transformOrigin: "50% 100%" });
    gsap.timeline({ onComplete: () => hat.remove() })
      .from(hat, { y: "-=380", autoAlpha: 0, duration: 0.42, ease: "power2.in" })
      .call(() => sfx("pop", 0.7))
      .to(hat, { scaleY: 0.84, scaleX: 1.12, duration: 0.08, ease: "out" })
      .to(hat, { scaleY: 1, scaleX: 1, rotation: 8, ...SPRING.springBouncy })
      .to(hat, { autoAlpha: 0, y: "-=20", duration: 0.35, ease: "out" }, "+=0.7");
  },
  wobble(seg, chars) {
    sfx("wobble");
    if (FX.reduced) return;
    gsap.fromTo(chars, { rotation: 0 }, { rotation: 12, duration: 2, ease: "wig", stagger: 0.05 });
    gsap.fromTo(chars, { y: 0 }, { y: 8, duration: 2, ease: "wig", stagger: 0.07 });
  },
  zoomAway(seg, chars) {
    sfx("zip");
    gsap.timeline().to(chars, { x: 220, autoAlpha: 0.1, duration: 0.26, ease: "exit", stagger: 0.03 })
      .to(chars, { x: 0, autoAlpha: 1, ...SPRING.springPop, stagger: 0.03 });
  },
  smoke(seg) {
    sfx("hiss");
    spray(seg, `<div style="width:1em;height:1em;border-radius:50%;background:radial-gradient(circle at 36% 32%,#F2F3F7,#A9AEB9 74%);opacity:.9"></div>`, 7, { size: 70, fromTop: true, dur: 1.8, stagger: 0.1 });
  },
  sticker(seg, chars, arg) {
    const r = rectOf(seg);
    sticker(arg, Math.min(r.x + r.w + 70, 1820), Math.max(r.y - 30, 80), { emoji: true, hold: 1.8 });
  },
  drift(seg, chars) {
    sfx("boing");
    gsap.timeline().to(chars, { x: (i) => (i - (chars.length - 1) / 2) * 64, rotation: (i) => (i ? 12 : -12), ...SPRING.springPop })
      .to(chars, { x: 0, rotation: 0, duration: 0.7, ease: "inOut" }, "+=0.9");
  },
  fallDown(seg, chars) {
    sfx("fail");
    gsap.timeline().to(chars, { y: 360, rotation: () => R(-70, 70), autoAlpha: 0, duration: 0.55, ease: "power2.in", stagger: 0.06 })
      .set(chars, { y: -140, rotation: 0 })
      .to(chars, { y: 0, autoAlpha: 1, ...SPRING.springBouncy, stagger: 0.05 });
  },
  stamp(seg) {
    const c = centerOf(seg);
    const s = el("div", "abs seal big", "<b>丙級</b>", fxEl);
    gsap.set(s, { x: Math.min(c.x + 40, 1720), y: Math.max(c.y - 210, 40) });
    gsap.timeline({ onComplete: () => s.remove() })
      .fromTo(s, { scale: 1.8, autoAlpha: 0, rotation: -34 }, { scale: 1, autoAlpha: 1, rotation: -14, duration: 0.2, ease: "power2.in" })
      .call(() => { sfx("stamp"); shake(14); })
      .to(s, { scale: 0.97, duration: 0.06, ease: "out" })
      .to(s, { scale: 1, ...SPRING.springPop })
      .to(s, { autoAlpha: 0, scale: 1.04, duration: 0.35, ease: "out" }, "+=1.4");
  },
  tremble(seg, chars) {
    sfx("wobble");
    if (FX.reduced) return;
    A(gsap.to(chars, { x: 3, rotation: 2.5, duration: 1.4, ease: "tremble", repeat: 1 }));
  },
  notes(seg) {
    sfx("notes");
    spray(seg, ICON.note(C.coral), 5, { size: 84, fromTop: true, stagger: 0.12 });
  },
  steam(seg) {
    sfx("hiss");
    const r = rectOf(seg);
    for (let k = 0; k < 3; k++) {
      const s = el("div", "abs", `<svg viewBox="0 0 40 140" width="40" height="140" style="overflow:visible"><path d="M20,138 C-6,110 46,90 20,64 C-6,40 46,22 20,2" fill="none" stroke="rgba(160,168,182,.85)" stroke-width="9" stroke-linecap="round"/></svg>`, fxEl);
      gsap.set(s, { x: r.x + r.w * (0.2 + k * 0.3) - 20, y: r.y - 150 });
      const p = s.querySelector("path");
      gsap.timeline({ delay: k * 0.15, onComplete: () => s.remove() })
        .fromTo(p, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: 0.8, ease: "inOut" })
        .to(s, { y: "-=70", autoAlpha: 0, duration: 0.9, ease: "out" });
    }
  },
  zzzCross(seg) {
    sfx("snore");
    const r = rectOf(seg);
    const z = el("div", "abs spr", `<span style="font-size:90px;color:${C.sky};font-family:var(--lat);-webkit-text-stroke:12px #000;paint-order:stroke fill;text-shadow:6px 6px 0 #000">Zzz</span><svg viewBox="0 0 100 100" style="position:absolute;inset:-10px;width:200px;height:120px;overflow:visible"><path class="x1" d="M5,5 L95,95" stroke="${C.red}" stroke-width="12" stroke-linecap="round"/><path class="x2" d="M95,5 L5,95" stroke="${C.red}" stroke-width="12" stroke-linecap="round"/></svg>`, fxEl);
    gsap.set(z, { x: Math.min(r.x + r.w + 30, 1700), y: r.y - 120 });
    gsap.timeline({ onComplete: () => z.remove() })
      .fromTo(z, { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, ...SPRING.springPop })
      .from(z.querySelector(".x1"), { drawSVG: 0, duration: 0.2, ease: "out" }, 0.55)
      .from(z.querySelector(".x2"), { drawSVG: 0, duration: 0.2, ease: "out" })
      .to(z, { autoAlpha: 0, y: "-=16", duration: 0.35, ease: "out" }, "+=1.1");
  },
  flash(seg, chars) {
    flash(0.9);
    sfx("slam", 0.8);
    sfx("sparkle");
    shake(38);
    SEG_FX.sparkle(seg);
    const c = centerOf(seg);
    ripple(c.x, c.y, { size: 220, scale: 5 });
    gsap.fromTo(chars, { scale: 1.45 }, { scale: 1, ...SPRING.springBouncy, stagger: 0.04 });
  },
  flipChar(seg, chars) {
    sfx("flip");
    gsap.timeline().to(chars, { rotation: 180, ...SPRING.springPop, stagger: 0.08 })
      .to(chars, { rotation: 360, ...SPRING.springPop, stagger: 0.08 }, "+=0.5")
      .set(chars, { rotation: 0 });
  },
  goldenLine(seg, chars) {
    sfx("sparkle");
    chars.forEach(c => c.classList.add("gold"));
    hlEnds(chars);
    gsap.fromTo(chars, { scale: 1.25 }, { scale: 1, ...SPRING.springPop, stagger: 0.03 });
    gsap.to(chars, { "--hl": 1, duration: 0.12, ease: "none", stagger: 0.03, delay: SPRING.springPop.duration });
  }
};

const SEG_END = {
  highlight: (chars) => { hlEnds(chars); gsap.set(chars, { "--hl": 1 }); },
  redShake: (chars) => chars.forEach(c => c.classList.add("red")),
  goldenLine: (chars) => { chars.forEach(c => c.classList.add("gold")); hlEnds(chars); gsap.set(chars, { "--hl": 1 }); }
};

function hlEnds(chars) {
  let prev = null, top = null;
  chars.forEach(c => {
    const y = c.offsetTop;
    if (prev && Math.abs(y - top) < c.offsetHeight / 2) { prev = c; return; }
    if (prev) prev.classList.add("hl-e");
    c.classList.add("hl-s");
    prev = c; top = y;
  });
  if (prev) prev.classList.add("hl-e");
}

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
    if (e.classList.contains("nb") || PH_END.includes(e.textContent.slice(-1))) flush();
  });
  flush();
}

const PAUSE = { "，": 0.28, "、": 0.25, "。": 0.55, "！": 0.55, "？": 0.55 };
const CLOSERS = "，、。！？」）：；";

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
  const soft = blurOK();

  function scrollTo(node) {
    const bottom = node.offsetTop + node.offsetHeight;
    if (bottom > offset + viewH - 6) {
      offset = bottom - viewH + 16;
      gsap.to(inner, { y: -offset, duration: 0.5, ease: "out", overwrite: "auto" });
    }
  }
  let bobN = 0;
  function bob(at) {
    if (avatar && bobN++ % 3 === 0) tl.to(avatar, { y: -10, duration: 0.08, yoyo: true, repeat: 1, ease: "out" }, at);
  }
  function addChar(ch, parent) {
    const c = el("span", ch === " " ? "ch sp" : "ch", ch === " " ? "&nbsp;" : esc(ch), parent);
    const cin = opts.charIn;
    if (cin) tl.fromTo(c, { autoAlpha: 0, ...cin[0] }, { autoAlpha: 1, ...cin[1] }, t);
    else if (soft) tl.fromTo(c, { autoAlpha: 0, y: 16, scale: 0.92, filter: "blur(5px)" }, { autoAlpha: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.34, ease: "out", clearProps: "filter" }, t);
    else tl.fromTo(c, { autoAlpha: 0, y: FX.reduced ? 0 : 16, scale: FX.reduced ? 1 : 0.92 }, { autoAlpha: 1, y: 0, scale: 1, duration: FX.reduced ? 0.2 : 0.34, ease: "out" }, t);
    tl.call(scrollTo, [c], t);
    if (!/[\s，、。！？「」（）：；…·,.!?]/.test(ch)) tl.call(sfx, [opts.typeSnd || "type", 0.9], t);
    bob(t);
    t += speed;
    if (PAUSE[ch]) t += PAUSE[ch];
    return c;
  }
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
        tl.fromTo(l, { autoAlpha: 0, scale: 0.6, rotation: -12 }, { autoAlpha: 1, scale: 1, rotation: 6, ...SPRING.springBouncy }, t);
        tl.call(scrollTo, [l], t);
        t += 0.7;
        glue(parts, pi, wrap, out);
        return;
      }
      if (p === "……") {
        const wrap = el("span", "nb", null, parent);
        for (let k = 0; k < 6; k++) {
          const d = el("span", "dot", "·", wrap);
          tl.fromTo(d, { autoAlpha: 0, y: -14, scale: 0.6 }, { autoAlpha: 1, y: 0, scale: 1, ...SPRING.springPop }, t);
          tl.call(scrollTo, [d], t);
          t += 0.2;
        }
        t += 0.3;
        glue(parts, pi, wrap, out);
        return;
      }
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
      const [fxPart, meme] = m[2].split("@");
      const [name, arg] = fxPart.split(":");
      segs.push({ name, seg, chars });
      tl.call(() => {
        if (meme) SFX.hush = true;
        try { SEG_FX[name] && SEG_FX[name](seg, chars, arg); } finally { SFX.hush = false; }
        if (meme) sfx(meme);
      }, [], t);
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
      segs.forEach(s => SEG_END[s.name] && SEG_END[s.name](s.chars));
      const bottom = inner.scrollHeight;
      if (bottom > viewH) { offset = bottom - viewH + 16; gsap.to(inner, { y: -offset, duration: 0.35, ease: "out" }); }
      api._finish();
    },
    _finish() {
      if (finished) return;
      finished = true;
      if (avatar) gsap.to(avatar, { y: 0, duration: 0.25, ease: "out" });
      api.onDone && api.onDone();
    }
  };
  tl.eventCallback("onComplete", () => api._finish());
  A(tl);
  return api;
}

const SCENE_LAYERS = () => [sceneEl, decoEl];
function settle(tl, from = 1.035, dur = 0.9) {
  return tl.fromTo(SCENE_LAYERS(), { scale: from, willChange: "transform" }, { scale: 1, duration: dur, ease: "expo", immediateRender: false, clearProps: "transform,willChange" }, "<");
}
const TRANS = {
  A(mid, from = { x: 960, y: 540 }) {
    const L = makeLens(from.x, from.y);
    const tl = gsap.timeline();
    tl.to(L, { r: L.far(), duration: 0.6, ease: "inOut", onUpdate: L.draw })
      .call(mid)
      .call(() => { L.el.style.clipPath = "none"; });
    settle(tl.to(L.el, { autoAlpha: 0, duration: 0.6, ease: "out", onComplete: () => L.el.remove() }));
    return tl;
  },
  E(mid) {
    const k = el("div", "trans-full tr-black", null, transEl);
    const tl = gsap.timeline();
    tl.fromTo(k, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.38, ease: "inOut" })
      .call(mid)
      .to(k, { autoAlpha: 0, duration: 0.6, ease: "out", onComplete: () => k.remove() }, "+=0.12");
    settle(tl, 1.03, 1);
    return tl;
  },
  F(mid) {
    const tl = gsap.timeline();
    tl.to(SCENE_LAYERS(), { autoAlpha: 0, duration: 0.25, ease: "out" })
      .call(mid)
      .fromTo(SCENE_LAYERS(), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: "out", immediateRender: false, clearProps: "opacity,visibility" });
    return tl;
  }
};
