/* =========================================================
   fx.js ｜ 共用動畫函式庫（塗鴉牆版）
   只動 transform / opacity（＋少量 blur）；粒子用物件池
   ========================================================= */
gsap.registerPlugin(
  CustomEase, CustomBounce, CustomWiggle, SplitText,
  DrawSVGPlugin, MorphSVGPlugin, Physics2DPlugin, ScrambleTextPlugin
);

CustomBounce.create("hop", { strength: 0.55, squash: 2.2, squashID: "hop-squash" });
CustomWiggle.create("shakeX", { wiggles: 7, type: "easeOut" });
CustomWiggle.create("shakeY", { wiggles: 6, type: "easeOut" });
CustomWiggle.create("wig", { wiggles: 4, type: "uniform" });
CustomWiggle.create("tremble", { wiggles: 30, type: "uniform" });

/* =========================================================
   動態設計系統：全片只用這幾條曲線，改這裡就改全部
   - 曲線照 Emil Kowalski／Apple 的做法：進場一開始就快、尾巴拉長慢慢停（不用 ease-in 進場）
   - 彈簧照 Apple 的「阻尼比＋反應時間」：阻尼 1 = 滑順停住不回彈，越小越 Q
   ========================================================= */
CustomEase.create("out", "0.23, 1, 0.32, 1");       /* 一般進場、小東西 */
CustomEase.create("expo", "0.16, 1, 0.3, 1");       /* 主角登場、鏡頭推近：一下就到、慢慢停穩 */
CustomEase.create("inOut", "0.77, 0, 0.175, 1");    /* 在畫面上移動、轉場 */
CustomEase.create("drawer", "0.32, 0.72, 0, 1");    /* 大片的東西滑進來（iOS 抽屜的曲線） */
CustomEase.create("exit", "0.55, 0, 0.9, 0.35");    /* 飛出畫面：越走越快（時間要短） */
CustomEase.create("dive", "0.7, 0, 0.84, 0");       /* 鏡頭衝進去：先慢後猛 */

/* 把彈簧算成 GSAP 的曲線：位置 x(t) 用阻尼振盪公式算 90 個點，連成一條線
   duration 是彈簧「停穩」需要的時間（誤差 < 0.4%），用的時候寫 { ...SPRING.spring } */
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
makeSpring("spring", 1, 0.42);        /* 預設：滑順停住、不回彈（Apple 的大部分 UI） */
makeSpring("springSlow", 1, 0.72);    /* 大東西：比較重、比較慢 */
makeSpring("springPop", 0.74, 0.4);   /* 小東西冒出來：只回彈一點點 */
makeSpring("springBouncy", 0.52, 0.5);/* 好笑的地方才用：明顯 Q 一下 */

/* 顏色：噴漆罐的顏色。cream＝一般的牆、navy＝比較暗的牆（晚上、結尾；也當深色線條用）
   名字沿用舊版（coral 現在是桃紅、white 是海報紙的米白），程式裡其他地方不用改 */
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
  low: false,
  lite: false,   /* 省電版：內顯自動開（見下面 setLite） */
  /* 系統設定「減少動態效果」：不晃、不噴粒子、移動改成淡入淡出
     學校電腦常被設成「最佳效能」（Windows 動畫關掉），Chrome 也會當成「減少動態效果」
     → 網址加 ?motion 或按 A 鍵，換回完整動畫 */
  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches && !/[?&]motion/.test(location.search),
  anims: [], // 這一幕的動畫，換場時全部 kill
  leave: []  // 這一幕掛上去的事件（滑鼠跟隨之類），換場時拆掉
};
function setReduced(on) {
  FX.reduced = on;
  document.body.classList.toggle("reduced", on);
}
setReduced(FX.reduced);
/* 有一點點模糊的進場（從糊糊的變清楚）：低效能模式不做 */
function blurOK() { return !FX.low && !FX.reduced; }
/* 換場時要執行的清理 */
function onLeave(fn) { FX.leave.push(fn); }
/* 滑鼠真的能 hover 的裝置（觸控螢幕點一下也會觸發 hover，所以要分開） */
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;

/* 顯示晶片的名字（例："ANGLE (Intel, Intel(R) UHD Graphics 630 …)"）
   學校電腦是 i5-8500、沒有獨顯 → 玻璃、模糊、背景漸層全都是 Intel 內顯在算，要先知道才能先省 */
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
/* 內建顯示（Intel 內顯、AMD 內建的 Radeon Graphics）或軟體繪圖；Intel Arc 是獨顯，不算 */
const IGPU = /Intel|Radeon\(TM\) Graphics|Radeon Vega|Vega \d+ Graphics|Microsoft Basic|SwiftShader|llvmpipe/i.test(GPU_NAME) && !/\bArc\b/i.test(GPU_NAME);

/* 低效能模式：手機自動打開；電腦一律全特效，真的卡了才自動降（網址加 ?hq 強制全特效、加 ?low 強制低效能，L 鍵切換） */
function setLow(on) {
  FX.low = on;
  document.body.classList.toggle("lowfx", on);
  if (FX.wallReady) startWallpaper();   /* 一開始（牆還沒準備好）不用，下面會自己開始 */
}
/* 省電版（內顯自動開，?lite 強制開，?hq 強制完整）：看起來幾乎一樣
   - 牆上的光 3 格才重畫一次（完整版 2 格一次）
   - 猜錯時整個畫面不做灰階（只蓋一層暗色） */
function setLite(on) {
  FX.lite = on;
  document.body.classList.toggle("litefx", on);
}
/* 開發面板、L 鍵：完整特效 → 省電版 → 低效能模式 → 完整特效 */
function fxModeName() { return FX.low ? "低效能模式" : FX.lite ? "省電版" : "完整特效"; }
function cycleFx() {
  if (FX.low) { setLow(false); setLite(false); }
  else if (FX.lite) setLow(true);
  else setLite(true);
  return fxModeName();
}
(function () {
  const q = location.search;
  const weak = matchMedia("(pointer: coarse)").matches;
  setLow(/[?&]low\b/.test(q) || (weak && !/[?&]hq\b/.test(q)));
  setLite(!/[?&]hq\b/.test(q) && (/[?&]lite\b/.test(q) || IGPU));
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
/* 有 backdrop-filter 的東西（或裡面包著的）不做模糊進場：模糊結束時會「跳」一下，而且很吃效能
   （塗鴉牆版只剩猜錯時的灰階用到，其他都是一般的東西） */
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
/* 拆掉自訂參數（blur、dist），剩下的才交給 GSAP */
function takeOpts(vars, defs) {
  const v = { ...vars }, o = {};
  for (const k in defs) { o[k] = k in v ? v[k] : defs[k]; delete v[k]; }
  return [v, o];
}

/* 冒出來：小東西、按鈕、標籤。從 86% 大小＋往下一點點，用小回彈的彈簧停住（不從 0 長出來，現實中沒有東西是憑空長出來的） */
function popIn(targets, vars = {}) {
  const many = gsap.utils.toArray(targets).length > 5;
  const [v, o] = takeOpts(vars, { blur: true, dist: 18 });
  const from = { autoAlpha: 0, scale: 0.86, y: "+=" + o.dist };
  const to = { autoAlpha: 1, scale: 1, y: "-=" + o.dist, ...SPRING.springPop, ...v };
  if (FX.reduced) { delete from.scale; delete from.y; delete to.scale; delete to.y; to.duration = 0.3; to.ease = "out"; }
  if (o.blur && softTargets(targets)) { from.filter = "blur(8px)"; to.filter = "blur(0px)"; to.clearProps = "filter"; }
  return gsap.fromTo(targets, from, withSound(targets, to, many ? "tap" : "pop", "start", many ? 0.6 : 0.6));
}
/* 砸下來（標題、大字）：從 1.5 倍大、糊糊的，一瞬間收到定位，像鏡頭對焦。聲音跟「撞到」的那一下同時響 */
function slam(targets, vars = {}) {
  const many = gsap.utils.toArray(targets).length > 1;
  const [v, o] = takeOpts(vars, { blur: true, from: 1.55 });
  const from = { autoAlpha: 0, scale: o.from };
  const to = { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.6, ease: "expo", ...v };
  if (FX.reduced) { delete from.scale; delete to.scale; to.duration = 0.3; }
  if (o.blur && softTargets(targets)) { from.filter = "blur(14px)"; to.filter = "blur(0px)"; to.clearProps = "filter"; }
  return gsap.fromTo(targets, from, withSound(targets, to, many ? "tap" : "thud", "start", many ? 0.7 : 1));
}
/* 浮上來（字、段落）：從下面一點點、糊糊的變清楚；一群的時候間隔越來越短，像一道波浪 */
function rise(targets, vars = {}) {
  const [v, o] = takeOpts(vars, { blur: true, dist: 36, sound: "tap", vol: 0.5 });
  const from = { autoAlpha: 0, y: "+=" + o.dist };
  const to = { autoAlpha: 1, y: "-=" + o.dist, duration: 0.8, ease: "expo", ...v };
  if (FX.reduced) { delete from.y; delete to.y; to.duration = 0.35; }
  if (o.blur && softTargets(targets)) { from.filter = "blur(10px)"; to.filter = "blur(0px)"; to.clearProps = "filter"; }
  return gsap.fromTo(targets, from, o.sound ? withSound(targets, to, o.sound, "start", o.vol) : to);
}
/* 離場：一起走、比進場快、往同一個方向（不要一個一個倒著退場） */
function fadeAway(targets, vars = {}) {
  return gsap.to(targets, { autoAlpha: 0, y: "-=24", scale: 0.97, duration: 0.3, ease: "out", ...vars });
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
/* 搖一搖：搖一下就休息幾秒（一直搖會很吵） */
function wiggle(target, deg = 4, dur = 1.6, rest = 2.6) {
  if (FX.reduced) return null;
  return A(gsap.to(target, { rotation: deg, duration: dur, ease: "wig", repeat: -1, repeatDelay: rest }));
}
/* 按下去：先縮一下，放開用彈簧回來（不回彈：按完通常馬上換場，按鈕不能在換場那一刻「再大一下」） */
function pressFx(btn) {
  return gsap.timeline()
    .to(btn, { scale: 0.93, duration: 0.09, ease: "out", overwrite: "auto" })
    .to(btn, { scale: 1, ...SPRING.spring });
}
/* 撞擊：不再整個畫面亂晃。改成鏡頭被撞了一下（往前推一點點再彈回來），只有大撞擊才帶一點點上下震
   0.6 秒內只撞一次；減少動態效果時不做 */
let lastShake = 0;
function shake(strength = 20) {
  if (FX.reduced) return;
  const now = performance.now();
  if (now - lastShake < 600) return;
  lastShake = now;
  const k = Math.min(strength, 60) / 60;
  gsap.fromTo(world, { scale: 1 + 0.02 * k }, { scale: 1, duration: 0.7, ease: "expo", overwrite: "auto" });
  if (strength >= 30 && !FX.low) gsap.fromTo(world, { y: 0 }, { y: 4 + 6 * k, duration: 0.45, ease: "shakeY", overwrite: "auto" });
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
  /* 亮晶晶：用柔化過的版本（削掉 4kHz 以上的高頻、比較小聲），而且 2.5 秒內最多響一次，不會一直刺耳 */
  sparkle: { files: ["sparkle_soft"], vol: 0.85, gap: 2.5 },
  fail:    { files: ["fail"], vol: 1 },
  wasted:  { files: ["wasted"], vol: 1 },
  honour:  { files: ["honour"], vol: 1 },
  /* 迷因音效（Myinstants，剪短、音量壓到跟上面一樣）：回答裡寫 [[字|特效@音效名]] 就會把那個特效原本的聲音換成這個 */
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
  toBeContinued: { files: ["m_to_be_continued"], vol: 1 },
  sadViolin:  { files: ["m_sad_violin"], vol: 1 },
  ohNo:       { files: ["m_oh_no"], vol: 1 },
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
  shutter: { files: ["shutter"], vol: 1 },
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
  rain: { files: ["d_rain_01", "d_rain_02", "d_rain_03"], vol: 1 },
  /* 成員介紹的 GTA V 開頭（整段 21 秒，用 SFX.track 播，畫面跟著它走；音量本來就跟上面的一樣大，不用調） */
  gtaIntro: { files: ["gta_intro"], vol: 1 }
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
      fetch("assets/sfx/" + f + ".wav")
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
        const a = new Audio("assets/sfx/" + f + ".wav");
        a.preload = "auto";
        return a;
      }));
    }
  },
  play(name, vol = 1) {
    if (!this.on || this.hush || !SOUNDS[name]) return;
    this.prime();
    const now = performance.now();
    if (now - (this.last[name] || 0) < (SOUNDS[name].gap || 0.035) * 1000) return;   /* 跳過打字時不會一次爆一堆聲音；有些音效（gap）隔久一點才能再響 */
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
  },
  /* 長音軌（成員介紹的 GTA 開頭）：畫面要跟著聲音走，所以回傳一個時鐘，問它「聲音現在播到第幾秒」
     - 放在網路上（Web Audio）：直接看音效卡的時間，最準，播再久都不會跑掉
     - 直接雙擊 html 開（<audio>）：看 currentTime；還沒真的開始播之前時間停在 0，畫面會等聲音
     - 靜音、檔案還沒載好、瀏覽器擋播放、開發面板開快轉：改用一般的時間接著走，畫面照樣播完
       （檔案晚一點才載好的話，會從目前播到的地方接著放） */
  track(name) {
    const S = this, f = SOUNDS[name].files[0], ctx = this.ctx;
    const vol = Math.min(1, SOUNDS[name].vol * this.master);
    const born = performance.now();
    let src = null, startAt = 0, a = null, started = false, last = 0, lastAt = born, off = false;
    const playAt = (t) => {
      if (!S.on || off || !ctx || !S.buf[f] || t > S.buf[f].duration - 0.5) return;
      src = ctx.createBufferSource();
      const g = ctx.createGain();
      g.gain.value = vol;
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
    if (ctx) playAt(0);
    else if (this.on) {
      this.prime();
      a = this.pool[name] && this.pool[name][0];
      if (a) {
        a.volume = vol;
        try { a.currentTime = 0; } catch (e) {}
        const p = a.play();
        if (p) p.catch(() => { a = null; });
      }
    }
    return {
      time() {
        const now = performance.now();
        const k = gsap.globalTimeline.timeScale();
        if (k !== 1 && !off) stop();   /* 快轉的時候聲音一定對不上，乾脆關掉 */
        let t = null;
        if (src && ctx.state === "running") t = ctx.currentTime - startAt - (ctx.outputLatency || 0);
        else if (a && !a.ended) {
          if (!a.paused && a.currentTime > 0) started = true;
          if (started) t = a.paused ? null : a.currentTime;
          else if (now - born < 1500) t = 0;   /* 還在等 <audio> 開始播 */
          else { a.pause(); a = null; }         /* 等太久：不等了 */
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
      stop
    };
  }
};
SFX.init();
function sfx(name, vol) { SFX.play(name, vol); }
/* 閃光：不是整個畫面閃白，而是中間一團柔柔的光（電影的鏡頭眩光），不刺眼 */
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
/* ---------- 桌布：深色煤渣磚牆（CSS，不會動）＋牆上四團噴漆的光（小畫布，慢慢飄） ----------
   光畫在 384×240 的小畫布上，再用 CSS 放大到整個畫面：光本來就是糊的，放大看不出來，內顯只要畫很小一張
   （以前用 CSS 大漸層，從很小長到很大會一直重畫；小畫布＋放大只要上傳一張小圖）
   每一種底色對應一組光的顏色（a = 光的亮度），換幕時慢慢流過去 */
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
/* 一組顏色攤平成數字（r0 g0 b0 是牆的底色、1～4 是四團光），GSAP 才能一個一個數字慢慢補過去 */
function moodVals(m) {
  const o = { a: m.a };
  [m.base, ...m.c].forEach((h, i) => { const [r, g, b] = rgbOf(h); o["r" + i] = r; o["g" + i] = g; o["b" + i] = b; });
  return o;
}
const WALL = {
  cv: $("#bgGlow"), ctx: null, dirty: true, paused: false, n: 0,
  col: moodVals(MOODS[C.cream]),
  /* 四團光的位置（0～1）、大小（畫布寬的幾倍）；dx dy k 是飄來飄去的量 */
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
    ctx.globalCompositeOperation = "lighter";   /* 光疊在一起會更亮，像噴漆的螢光 */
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
  /* 成員介紹（全黑的 GTA 開頭）的時候不畫，也不顯示 */
  pause(on) {
    this.paused = on;
    const bg = $("#bg");
    if (bg) bg.style.visibility = on ? "hidden" : "";
    if (!on) this.dirty = true;
  }
};
/* 有動到才重畫，而且 2 格（省電版 3 格）才畫一次：光飄得很慢，看不出來 */
gsap.ticker.add(() => {
  if (!WALL.dirty || WALL.paused) return;
  if (++WALL.n % (FX.lite ? 3 : 2)) return;
  WALL.dirty = false;
  WALL.draw();
});
function setBg(color, dur = 0.9) {
  FX.bg = color;
  const m = MOODS[color] || MOODS[C.cream];
  gsap.to(WALL.col, { ...moodVals(m), duration: dur, ease: "sine.inOut", overwrite: true, onUpdate: WALL.touch });
}
/* 牆上的四團光一直慢慢飄（換場時不會被停掉）；手機、減少動態效果時不飄 */
function startWallpaper() {
  WALL.spots.forEach((s, i) => {
    gsap.killTweensOf(s);
    s.dx = s.dy = 0; s.k = 1;
    if (FX.low || FX.reduced) return;
    gsap.to(s, { dx: () => R(-0.14, 0.14), dy: () => R(-0.14, 0.14), k: () => R(0.82, 1.22), duration: () => R(9, 14), ease: "sine.inOut", repeat: -1, yoyo: true, repeatRefresh: true, delay: -i * 2.5, onUpdate: WALL.touch });
  });
  WALL.dirty = true;
  WALL.draw();
}
FX.wallReady = true;
startWallpaper();

/* 噴漆：一大團油漆從按的地方噴開、蓋滿畫面（轉場、開題目用）
   畫在 512px 的小畫布上（一團歪歪的油漆＋往外噴的細條和小點），用 transform 放大：只動 transform，內顯很省
   用法跟以前的玻璃鏡片一樣：把 L.r 從 0 補到 L.far()，每一格呼叫 L.draw */
const SPLAT_COLS = [C.coral, C.sky, C.yellow, C.lime, C.orange];
let splatN = 0;
function makeLens(x, y, tint) {
  const color = tint || SPLAT_COLS[splatN++ % SPLAT_COLS.length];
  const cv = el("canvas", "tr-splat", null, transEl);
  cv.width = cv.height = 512;
  const ctx = cv.getContext("2d");
  const O = 256, R0 = 196;
  ctx.fillStyle = color;
  /* 噴出去的細條（像油漆濺出去的指痕）和小點：先畫，主體蓋在上面 */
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
  /* 主體：14 個點、每個離中心遠近不一樣，用曲線連起來 */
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
  /* 主體最凹的地方大約是 R0 × 0.86：放大到這裡也蓋得到最遠的角落，才算整個蓋滿 */
  L.far = (px = L.x, py = L.y) => (Math.hypot(Math.max(px, 1920 - px), Math.max(py, 1080 - py)) + 60);
  L.draw = () => { cv.style.transform = `translate(${L.x - O}px,${L.y - O}px) scale(${(L.r / (R0 * 0.86)).toFixed(4)}) rotate(${rot}deg)`; };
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
  zigzag: "M2,70 L18,30 L34,70 L50,30 L66,70 L82,30 L98,70",
  crown: "M6,82 L12,26 L32,50 L50,14 L68,50 L88,26 L94,82Z",
  arrow: "M4,38 H54 V14 L96,50 L54,86 V62 H4Z"
};
const SHAPE_TYPES = ["circle", "tri", "star", "star4", "half", "squiggle", "zigzag", "pill", "ring", "dots", "crown", "arrow"];

/* 牆上的塗鴉小圖：全部是 SVG，三層——往右下錯開的黑色硬影子、黑框、顏色（跟貼紙、按鈕一樣的畫法） */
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

/* 背景的塗鴉：星星、皇冠、圈圈、波浪線……只放在畫面四周、從邊緣探出頭來
   有遠有近：遠的小一點、淡一點、飄得慢，近的清楚、大一點
   上方中間是標題的位置，不放 */
const AMBIENT_TYPES = ["star", "crown", "circle", "squiggle", "star4", "zigzag", "ring", "dots", "arrow"];
function ambient(n = 12, opts = {}) {
  const colors = opts.colors || PALETTE;
  n = Math.max(3, Math.round(n * (FX.low ? 0.4 : 0.62)));
  const shapes = [];
  for (let i = 0; i < n; i++) {
    const far = i % 3 === 1;
    const size = far ? R(46, 84, 1) : R(84, 150, 1);
    const s = makeShape(R(AMBIENT_TYPES), size, R(colors));
    if (far) s.classList.add("far");
    let x, y;
    const side = i % 4;
    if (side === 0) { x = R([R(-60, 90), R(1740 - size * 0.3, 1880)]); y = R(-size * 0.62, -size * 0.2); }   /* 上面：只放兩個角落，不要壓到標題 */
    else if (side === 1) { x = R([R(-40, 500), R(1420, 1860)]); y = R(1080 - size * 0.75, 1080 - size * 0.3); }   /* 下面：中間是按鈕和提示字，不放 */
    else if (side === 2) { x = R(-size * 0.55, 20); y = R(160, 900); }
    else { x = R(1900 - size, 1920 - size * 0.45); y = R(160, 900); }
    gsap.set(s, { x, y, rotation: R(-30, 30) });
    shapes.push(s);
    if (!FX.low && !FX.reduced) {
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

/* ---------- 粒子物件池 ----------
   火花：小光珠（會發光）、光痕（細細一條，順著飛的方向）、十字星光
   彩帶：會在空中翻面的紙片（3D 翻轉＋左右飄），只有少數幾張是 6、7 */
const POOL = { pts: [], cfs: [], i: 0, j: 0 };
(function buildPool() {
  const kinds = ["bead", "streak", "glint", "streak", "bead"];
  for (let i = 0; i < 40; i++) POOL.pts.push(el("div", "pt " + kinds[i % kinds.length], null, fxEl));
  for (let i = 0; i < 32; i++) {
    POOL.cfs.push(i % 11 === 0 ? el("div", "cf", i % 2 ? "7" : "6", fxEl) : el("div", "cf paper" + (i % 3 ? "" : " long"), null, fxEl));
  }
})();

const SPARK_COLS = ["#FFFFFF", "#FFFFFF", C.yellow, C.sky, C.coral, C.lime];
/* 一團火花從 (x, y) 炸開：一開始很快、被空氣拖慢、慢慢淡掉（不是一大把彩色紙屑） */
function burst(x, y, n = 30, power = 1) {
  if (FX.reduced) return;
  n = Math.max(6, Math.round(n * (FX.low ? 0.3 : 0.55)));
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
/* 彩帶從畫面上面飄下來：翻面、左右晃、空氣阻力 */
function confetti(n = 30, paperOnly = false) {
  if (FX.reduced) return;
  n = Math.round(n * (FX.low ? 0.4 : 0.75));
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
/* 貼紙：黃色小貼紙「啪」一聲貼上去（從 1.5 倍大、糊糊的，一下收到定位，再用小回彈轉正） */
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

/* 一次性小特效：在某個元素周圍噴東西（冒出來 → 往上飄、慢慢淡掉） */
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
/* 光圈：從某一點擴散出去的一圈光（衝擊波），比整個畫面閃白高級很多 */
function ripple(x, y, opts = {}) {
  if (FX.reduced) return;
  const r = el("div", "ripple" + (opts.cls ? " " + opts.cls : ""), null, fxEl);
  const size = opts.size || 300;
  gsap.set(r, { x: x - size / 2, y: y - size / 2, width: size, height: size });
  gsap.timeline({ onComplete: () => r.remove() })
    .fromTo(r, { scale: 0.2, autoAlpha: 0.9 }, { scale: opts.scale || 6, duration: opts.dur || 1.1, ease: "expo" })
    .to(r, { autoAlpha: 0, duration: (opts.dur || 1.1) * 0.7, ease: "out" }, 0.15);
}

/* ---------- 回答裡的關鍵字特效 ---------- */
/* 小圖示一律自己用 SVG 畫（不用字型裡的 ★ ♪：每台電腦的字型長得不一樣，看起來會很廉價）
   畫法跟牆上的塗鴉一樣：黑色硬影子、黑色粗框，再畫顏色 */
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
    gsap.to(chars, { "--hl": 1, duration: 0.22, ease: "out", stagger: 0.07 });
  },
  sparkle(seg) {
    sfx("sparkle", 0.8);
    spray(seg, ICON.spark(C.yellow), 6, { size: 64, fromTop: true });
  },
  /* 寫成 [[紅字|redShake:honour]]：不響 fail，改成榮譽下降（音效＋「榮譽 ↓」） */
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
    /* 「!!」貼在回答框的右邊緣、跟這幾個字同一行：字被換到新的一行時，貼在右上方會蓋到上一行的字
       沒有回答框（其他地方用）才貼在字的右上方 */
    const r = rectOf(seg);
    const panel = document.querySelector("#scene .ans-panel");
    if (panel) { const p = rectOf(panel); sticker("!!", Math.min(p.x + p.w, 1850), r.y + r.h / 2, { rot: 12 }); }
    else sticker("!!", Math.min(r.x + r.w + 56, 1830), Math.max(r.y - 44, 70), { rot: 12 });
  },
  /* 做了不光彩的事：「榮譽 ↓」小標籤從字的右上方冒出來，箭頭往下掉兩下，然後淡掉 */
  honour(seg) {
    sfx("honour");
    /* 貼在學長頭像的右上角（是學長本人的榮譽掉了）；沒有頭像就貼在字的上面 */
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
  /* 難過：字垂下去、變灰藍色，過一下再慢慢抬起來 */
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
    /* 字掉下去（重力，越掉越快）→ 從上面回來、輕輕彈一下 */
    gsap.timeline().to(chars, { y: 360, rotation: () => R(-70, 70), autoAlpha: 0, duration: 0.55, ease: "power2.in", stagger: 0.06 })
      .set(chars, { y: -140, rotation: 0 })
      .to(chars, { y: 0, autoAlpha: 1, ...SPRING.springBouncy, stagger: 0.05 });
  },
  stamp(seg) {
    const c = centerOf(seg);
    const s = el("div", "abs seal big", "<b>丙級</b>", fxEl);
    gsap.set(s, { x: Math.min(c.x + 40, 1720), y: Math.max(c.y - 210, 40) });
    /* 印章：往下蓋（越來越快）→ 碰到紙的瞬間才有聲音和震動 */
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
    gsap.fromTo(chars, { scale: 1.25 }, { scale: 1, ...SPRING.springPop, stagger: 0.03 });
    gsap.to(chars, { "--hl": 1, duration: 0.15, ease: "out", stagger: 0.04, delay: 0.2 });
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
    /* 每一題可以指定自己的跳字方式（opts.charIn = [from, to]）和打字音效（opts.typeSnd） */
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
      /* [[字|特效:參數@音效]]：有 @音效 就把特效原本的聲音關掉，改放這個音效 */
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
      /* 跳過打字時特效不會播，但螢光筆、紅字、金句這些「結果」要留在畫面上 */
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

/* ---------- 轉場 ----------
   全部是不透明的東西（不用毛玻璃、不用模糊）：
   A 噴漆：一大團油漆從按的地方噴開蓋住畫面 → 換場 → 油漆淡掉、新畫面輕輕往後退到定位
   B 海報：五張彩色的直海報從左邊一張一張貼過去（上面寫 X I H U !），再一起被扯走
   C 鐵捲門：店家晚上拉下來的鐵捲門（上面被噴了「溪湖67」）砰一聲拉下來，再捲上去
   D 起霧：舊畫面輕輕往後退、蓋上一層暗色 → 新畫面從前面退回定位
   E 黑場：淡出成黑色再淡入（電影換段落）
   F 減少動態效果：只有淡入淡出
   注意：新畫面「從大一點退回定位」的 fromTo 一定要 immediateRender: false
   不然 GSAP 會在轉場一開始（還沒換場）就把舊畫面設成 1.03 倍 → 舊畫面突然放大一下才跳
   整個畫面在縮放的那一下先加 will-change：瀏覽器就只把畫好的圖放大縮小，不會每一格重畫一整面泡泡字（內顯會掉到 40 幾格）；
   停好才拿掉，字再重畫一次變清楚 */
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
  B(mid) {
    const cols = [C.yellow, C.coral, C.sky, C.lime, C.orange];
    const posters = Array.from("XIHU!", (ch, i) => {
      const p = el("div", "trans-shape tr-poster", ch, transEl);
      p.style.setProperty("--tint", cols[i]);
      gsap.set(p, { x: -760, y: -210, rotation: i % 2 ? 2.2 : -2.2, force3D: true });
      return p;
    });
    const tl = gsap.timeline();
    tl.to(posters, { x: (i) => i * 380 - 50, duration: 0.55, ease: "drawer", stagger: 0.05 })
      .call(() => sfx("flip", 0.6), [], 0.25)
      .call(mid)
      .to(posters, { x: 2500, rotation: (i) => (i % 2 ? 7 : -5), duration: 0.45, ease: "exit", stagger: 0.05, onComplete: () => posters.forEach(p => p.remove()) }, "+=0.04");
    settle(tl, 1.02, 0.8);
    return tl;
  },
  C(mid) {
    const door = el("div", "trans-shape tr-shutter", `<b>${mark67("溪湖67")}</b>`, transEl);
    gsap.set(door, { y: -1180, force3D: true });
    const tl = gsap.timeline();
    tl.call(() => sfx("shutter", 0.8))
      .to(door, { y: -30, duration: 0.46, ease: "power3.in" })
      .call(() => { sfx("slam", 0.5); shake(18); })
      .to(door, { y: -62, duration: 0.09, ease: "out" })
      .to(door, { y: -30, duration: 0.14, ease: "power2.in" })
      .call(mid)
      .to(door, { y: -1200, duration: 0.62, ease: "inOut", onComplete: () => door.remove() }, "+=0.12");
    settle(tl, 1.025, 0.9);
    return tl;
  },
  D(mid) {
    const veil = el("div", "trans-full tr-veil", null, transEl);
    const tl = gsap.timeline();
    tl.fromTo(veil, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.42, ease: "dive" })
      .set(SCENE_LAYERS(), { willChange: "transform" }, 0)
      .to(SCENE_LAYERS(), { scale: 0.97, duration: 0.42, ease: "inOut" }, 0)
      .call(mid)
      .fromTo(SCENE_LAYERS(), { scale: 1.06, willChange: "transform" }, { scale: 1, duration: 0.95, ease: "expo", immediateRender: false, clearProps: "transform,willChange" })
      .to(veil, { autoAlpha: 0, duration: 0.55, ease: "out", onComplete: () => veil.remove() }, "<0.04");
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
