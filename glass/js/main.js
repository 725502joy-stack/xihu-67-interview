/* =========================================================
   main.js ｜ 場景管理＋鍵盤控制
   ========================================================= */
const ST = {
  seen: new Set(),
  justSeen: null,
  intermission: false,
  unlocked: false,
  menuShown: false,
  menuReached: false,
  transI: 0,
  primary: null,
  skip: null,
  locked: false,
  typer: null,
  scene: ""
};

/* ---------- 畫布縮放 ---------- */
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  FX.scale = s;
  stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
}
addEventListener("resize", fit);
fit();

/* 播放時一直量 FPS：連續 3 秒低於 40 就自動切到低效能模式（切到別的分頁時不算） */
(function watchFps() {
  if (/[?&]hq\b/.test(location.search)) return;
  let frames = 0, t0 = 0, slow = 0, prev = 0;
  gsap.ticker.add((time) => {
    if (FX.low || document.hidden) { t0 = 0; return; }
    if (prev && time - prev > 0.25) t0 = 0;   /* 卡很久那一下通常是分頁被藏起來，不算 */
    prev = time;
    if (!t0) { t0 = time; frames = 0; return; }
    frames++;
    if (time - t0 < 1) return;
    const fps = frames / (time - t0);
    t0 = time; frames = 0;
    slow = fps < 40 ? slow + 1 : 0;
    if (slow >= 3) setLow(true);
  });
})();

/* ---------- 換場 ---------- */
function clearScene() {
  FX.anims.forEach(a => a.kill());
  FX.anims = [];
  gsap.killTweensOf($$("#scene *, #deco *"));
  sceneEl.innerHTML = "";
  decoEl.innerHTML = "";
  sceneEl.className = "";
  /* 特效層除了粒子物件池（.pt / .cf）以外全部清掉：貼紙、噴出來的星星、故障條紋…… */
  $$(".sticker, #fxLayer > :not(.pt):not(.cf)").forEach(e => { gsap.killTweensOf(e); e.remove(); });
  ST.primary = null;
  ST.skip = null;
  ST.typer = null;
}

function go(fn, type, from) {
  if (ST.locked) return;
  ST.locked = true;
  ST.primary = null;
  const mid = () => { clearScene(); fn(); };
  if (!type) { mid(); ST.locked = false; return; }
  const t = FX.low ? "A" : type;
  sfx("whoosh");
  const tl = TRANS[t](mid, from);
  tl.eventCallback("onComplete", () => { ST.locked = false; });
}

/* ---------- 按鈕 ---------- */
/* 按鈕閒著的時候：每隔 2.5～4.5 秒隨機做一個小動作（跳一下、歪頭、果凍、點頭），不會兩次一樣 */
const NUDGES = [
  (b) => gsap.timeline().to(b, { y: "-=22", duration: 0.18, ease: "power2.out" }).to(b, { y: "+=22", duration: 0.5, ease: "bounce.out" }),
  (b) => gsap.fromTo(b, { rotation: 0 }, { rotation: 5, duration: 0.7, ease: "wig" }),
  (b) => gsap.fromTo(b, { skewX: 0 }, { skewX: 10, duration: 0.6, ease: "wig" }),
  (b) => gsap.timeline().to(b, { rotation: -4, duration: 0.12 }).to(b, { rotation: 4, duration: 0.12 }).to(b, { rotation: 0, duration: 0.4, ease: "elastic.out(1,0.4)" })
];
function nudge(b, last = -1) {
  if (!b.isConnected || b._used) return;
  let k = Math.floor(Math.random() * NUDGES.length);
  if (k === last) k = (k + 1) % NUDGES.length;
  if (!b.matches(":hover")) A(NUDGES[k](b));
  wait(R(2.5, 4.5), () => nudge(b, k));
}
/* 按鈕顏色要跟背景不一樣：珊瑚／天藍／深藍底用黃色按鈕，其他用珊瑚色 */
function btnOn(bg = FX.bg) { return [C.coral, C.sky, C.navy].includes(bg) ? "yellow" : ""; }

/* 受訪者圓形頭像裡的字（data.js 的 PROFILE.avatar，\n 的地方換行） */
function avatarHTML() { return PROFILE.avatar.split("\n").map(esc).join("<br>"); }

function button(html, x, y, onClick, opts = {}) {
  const b = el("button", "btn " + (opts.cls || ""), html, sceneEl);
  gsap.set(b, { x, y, xPercent: -50, yPercent: -50 });
  if (opts.z) b.style.zIndex = opts.z;
  animate67(b);
  const fire = () => {
    if (ST.locked || b._used) return;
    b._used = true;
    sfx("click");
    pressFx(b);
    onClick(b);
  };
  b.addEventListener("click", fire);
  b.addEventListener("mouseenter", () => { sfx("hover"); gsap.to(b, { scale: 1.07, duration: 0.2 }); });
  b.addEventListener("mouseleave", () => gsap.to(b, { scale: 1, duration: 0.2 }));
  A(popIn(b, { delay: opts.delay || 0 }));
  wait((opts.delay || 0) + 1.2, () => nudge(b));
  if (opts.primary !== false) ST.primary = fire;
  return b;
}

/* 中文拆字：先把句子切成短句（見 fx.js 的 phrases），短句之間放零寬斷點，
   每個短句是一個 word，所以只會在標點處換行；標點也不會跑到行首 */
function zwsp(text) { return phrases(text).join("​"); }
function split(target) {
  const st = SplitText.create(target, {
    type: "words,chars", charsClass: "sc", wordsClass: "sw",
    prepareText: (t) => zwsp(t),
    wordDelimiter: { delimiter: /​/, replaceWith: "" }
  });
  fitPhrases(target, st.words);
  return st.chars;
}
/* 最長的短句如果比一整行還寬，就把字縮小到剛好放得下，避免句子被從中間切開 */
function fitPhrases(target, words) {
  const avail = target.clientWidth;
  if (!avail || !words.length) return;
  words.forEach(w => { w.style.whiteSpace = "nowrap"; });
  const widest = Math.max(...words.map(w => w.offsetWidth));
  words.forEach(w => { w.style.whiteSpace = ""; });
  if (widest > avail) {
    const fs = parseFloat(getComputedStyle(target).fontSize);
    target.style.fontSize = Math.floor(fs * avail / widest * 0.98) + "px";
  }
}

/* =========================================================
   SCENE 00 待機／Play
   ========================================================= */
function scenePlay() {
  ST.scene = "play";
  setBg(C.cream);
  ambient(14);
  const ring = el("div", "play-ring", null, sceneEl);
  /* 三角形的視覺中心：比外框置中再往右一點點、但不到重心置中那麼右（不然會看起來偏右） */
  const btn = el("div", "play-btn", `<svg viewBox="0 0 100 100"><path class="tri" d="M29,16 L83,50 L29,84Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></svg>`, sceneEl);
  btn.addEventListener("mouseenter", () => { if (!ST.locked) { sfx("hover"); gsap.to($("svg", btn), { scale: 1.12, duration: 0.25, ease: "back.out(3)" }); } });
  btn.addEventListener("mouseleave", () => gsap.to($("svg", btn), { scale: 1, duration: 0.25 }));
  const cap = el("div", "abs center-x play-cap", esc("按下去，準備好了嗎？"), sceneEl);
  animate67(cap);
  A(popIn([ring, btn], { stagger: 0.12 }));
  A(gsap.from(cap, { y: 60, autoAlpha: 0, delay: 0.5, duration: 0.6, ease: "back.out(2)", onStart: () => sfx("swish", 0.6) }));
  A(gsap.to(ring, { rotation: 360, duration: 16, ease: "none", repeat: -1 }));
  const breathe = A(gsap.to(btn, { scale: 1.06, duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut", delay: 0.8 }));
  const dvdCall = wait(67, dvd);

  const start = () => {
    if (ST.locked) return;
    ST.locked = true;
    SFX.prime();
    sfx("click");
    ST.primary = null;
    breathe.kill();
    dvdCall.kill();
    $$(".dvd67").forEach(d => { gsap.killTweensOf(d); d.remove(); });
    const tl = A(gsap.timeline());
    tl.to(btn, { scaleY: 0.72, scaleX: 1.18, duration: 0.12, ease: "power2.out" })
      .to(btn, { scale: 1.15, duration: 0.35, ease: "back.out(3)" })
      .to($(".tri", btn), { morphSVG: PATHS.star, fill: C.yellow, duration: 0.45, ease: "power2.inOut" }, "<")
      .to($("svg", btn), { rotation: 216, duration: 0.6, ease: "back.out(2)" }, "<")
      .call(() => { const c = centerOf(btn); burst(c.x, c.y, 44, 1.2); shake(26); sfx("sparkle"); sfx("pop"); })
      .to([btn, ring, cap], { scale: 0, autoAlpha: 0, duration: 0.25, ease: "power3.in" }, "<")
      .call(loading);
  };
  btn.addEventListener("click", start);
  ST.primary = start;
}

function dvd() {
  const d = el("div", "dvd67", mark67("67"), sceneEl);
  animate67(d);
  const w = d.offsetWidth, h = d.offsetHeight;
  const cols = [C.yellow, C.coral, C.sky, C.white];
  let ci = 0;
  const recolor = () => { sfx("tap", 0.6); gsap.set(d, { "--tint": cols[++ci % cols.length] }); };
  A(gsap.fromTo(d, { x: 0 }, { x: 1920 - w, duration: 5.3, ease: "none", repeat: -1, yoyo: true, onRepeat: recolor }));
  A(gsap.fromTo(d, { y: 0 }, { y: 1080 - h, duration: 3.7, ease: "none", repeat: -1, yoyo: true, onRepeat: recolor }));
}

function loading() {
  const L = el("div", "loader", `<div class="loader-label">LOADING</div><div class="loader-pct">0%</div><div class="loader-bar"><div class="loader-fill"></div></div>`, sceneEl);
  const fill = $(".loader-fill", L), pct = $(".loader-pct", L), label = $(".loader-label", L);
  A(popIn(L));
  A(gsap.to(label, { scrambleText: { text: "LOADING", chars: "upperCase", speed: 0.5 }, duration: 1, repeat: -1, repeatDelay: 0.25 }));
  const o = { p: 0 };
  const upd = () => { gsap.set(fill, { scaleX: o.p }); pct.textContent = Math.round(o.p * 100) + "%"; };
  const fontsReady = Promise.race([
    document.fonts.ready,
    new Promise(r => setTimeout(r, 6000))
  ]);
  /* 衝到 67% 卡住 1 秒（67 會蹺蹺板、進度條在原地發抖），67 跳兩下，再「啪」一聲衝到 100% */
  A(gsap.timeline()
    .to(o, { p: 0.67, duration: 0.9, ease: "power2.out", onUpdate: upd, onStart: () => sfx("zip", 0.7) })
    .call(() => {
      pct.innerHTML = `${mark67("67")}%`;
      animate67(pct);
      sfx("wobble");
      A(gsap.fromTo(pct, { scale: 1.5 }, { scale: 1, duration: 0.8, ease: "elastic.out(1,0.4)" }));
      A(gsap.fromTo(fill, { x: 0 }, { x: 6, duration: 1, ease: "tremble" }));
    })
    .to(pct, { y: -44, scaleY: 1.1, duration: 0.14, ease: "power2.out", yoyo: true, repeat: 1, onStart: () => sfx("boing", 0.5) }, "+=1")
    .to(pct, { y: -44, scaleY: 1.1, duration: 0.14, ease: "power2.out", yoyo: true, repeat: 1, onStart: () => sfx("boing", 0.5) }, "+=0.06"));
  Promise.all([fontsReady, sleep(2.65)]).then(() => {
    A(gsap.to(o, {
      p: 1, duration: 0.25, ease: "power3.in", onUpdate: upd,
      onComplete: () => {
        shake(20);
        sfx("pop");
        burst(1460, 560, 30);
        wait(0.45, () => { ST.locked = false; go(sceneMembers, null); });
      }
    }));
  });
}

/* =========================================================
   SCENE 01 成員登場
   ========================================================= */
/* 每個人一種底色；名字、陰影、兩旁圖形、外號／介紹標籤都配不同顏色，不會跟底色撞色 */
const MB_LOOKS = [
  { bg: C.coral, name: "#fff", shadow: "0 18px 60px rgba(150,20,30,.35)", sides: [C.yellow, C.white], nick: C.white, tag: C.yellow },
  { bg: C.sky, name: "#fff", shadow: "0 18px 60px rgba(0,60,140,.35)", sides: [C.yellow, C.coral], nick: C.white, tag: C.yellow },
  { bg: C.yellow, name: "#1D1D1F", shadow: "0 14px 50px rgba(255,255,255,.7)", sides: [C.coral, C.sky], nick: C.white, tag: C.coral },
  { bg: C.navy, name: "#fff", shadow: "0 18px 60px rgba(0,0,0,.45)", sides: [C.yellow, C.coral], nick: C.white, tag: C.sky },
  { bg: C.white, name: "#1D1D1F", shadow: "0 14px 50px rgba(255,255,255,.8)", sides: [C.sky, C.yellow], nick: C.yellow, tag: C.coral }
];

/* 成員名字的五種進場：砸下來／從天上掉下來彈跳／轉著長出來／從旁邊滑進來／從地上長高 */
const MB_IN = [
  { dur: 0.55, st: 0.12, go: (ch) => slam(ch, { stagger: 0.12, duration: 0.55 }) },
  { dur: 0.7, st: 0.09, go: (ch) => gsap.fromTo(ch, { autoAlpha: 0, y: -700 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: "bounce.out", stagger: { each: 0.09, onComplete: () => sfx("tap") } }) },
  { dur: 0.6, st: 0.1, go: (ch) => gsap.fromTo(ch, { autoAlpha: 0, scale: 0, rotation: -360 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.6, ease: "back.out(2)", stagger: { each: 0.1, onStart: () => sfx("pop", 0.6) } }) },
  { dur: 0.5, st: 0.08, go: (ch, i) => gsap.fromTo(ch, { autoAlpha: 0, x: i % 2 ? -500 : 500, skewX: i % 2 ? 40 : -40 }, { autoAlpha: 1, x: 0, skewX: 0, duration: 0.5, ease: "back.out(2.2)", stagger: { each: 0.08, onStart: () => sfx("swish", 0.5) } }) },
  { dur: 0.65, st: 0.1, go: (ch) => gsap.fromTo(ch, { autoAlpha: 0, scaleY: 0, transformOrigin: "50% 100%" }, { autoAlpha: 1, scaleY: 1, duration: 0.65, ease: "elastic.out(1,0.4)", stagger: { each: 0.1, onStart: () => sfx("tap") } }) }
];
/* 名字落地後的五種小動作：跳一下／波浪／搖頭晃腦／果凍／轉一圈 */
const MB_AFTER = [
  (ch) => squashJump(ch, 1, 1.4),
  (ch) => gsap.to(ch, { y: -50, duration: 0.25, ease: "power2.out", yoyo: true, repeat: 1, stagger: 0.07 }),
  (ch) => gsap.fromTo(ch, { rotation: 0 }, { rotation: 12, duration: 1.2, ease: "wig", stagger: 0.05 }),
  (ch) => gsap.timeline().to(ch, { scaleX: 1.3, scaleY: 0.75, duration: 0.12, stagger: 0.04 }).to(ch, { scaleX: 1, scaleY: 1, duration: 0.7, ease: "elastic.out(1,0.3)", stagger: 0.04 }),
  (ch) => gsap.to(ch, { rotationY: 360, duration: 0.7, ease: "power2.inOut", stagger: 0.08 })
];

function sceneMembers() {
  ST.scene = "members";
  ST.locked = true;
  const STEP = 3.6;   /* 每個人停留的秒數（調大＝跳慢一點） */
  const tl = A(gsap.timeline());
  let prevBlock = null;

  MEMBERS.forEach((m, i) => {
    const look = MB_LOOKS[i % MB_LOOKS.length];
    const block = el("div", "mb-block", null, sceneEl);
    block.style.setProperty("--tint", look.bg);
    gsap.set(block, { x: i % 2 ? 2800 : -2800, skewX: -12 });
    const sides = [makeShape(R(["star", "circle", "tri", "star4"]), 190, look.sides[0], sceneEl),
      makeShape(R(["star", "ring", "pill", "half"]), 170, look.sides[1], sceneEl)];
    gsap.set(sides[0], { x: 170, y: 335, autoAlpha: 0, scale: 0 });
    gsap.set(sides[1], { x: 1570, y: 355, autoAlpha: 0, scale: 0 });
    const wrap = el("div", "mb-wrap", `<div class="mb-name">${esc(m.name)}</div><div class="mb-meta"><span class="mb-nick">${esc(m.nick)}</span><span class="mb-bio">${mark67(m.bio)}</span></div>`, sceneEl);
    const nameEl = $(".mb-name", wrap);
    Object.assign(nameEl.style, { color: look.name, textShadow: look.shadow });
    $(".mb-nick", wrap).style.setProperty("--tint", look.nick);
    $(".mb-bio", wrap).style.setProperty("--tint", look.tag);
    animate67(wrap);
    gsap.set(wrap, { autoAlpha: 0 });
    const chars = split(nameEl);
    const meta = $$(".mb-nick, .mb-bio", wrap);
    gsap.set(meta, { autoAlpha: 0 });
    const t0 = i * STEP;

    /* 每個人的名字進場方式、落地後的小動作都不一樣 */
    const E = MB_IN[i % MB_IN.length];
    const landed = t0 + 0.25 + E.dur + (chars.length - 1) * E.st;
    /* 玻璃是半透明的：桌布跟著換色，上一塊滑到底後收掉，才不會疊出髒色 */
    tl.call(() => setBg(look.bg, 0.5), [], t0)
      .to(block, { x: 0, duration: 0.45, ease: "power3.out" }, t0)
      .call(() => sfx("whoosh", 0.6), [], t0)
      .set(wrap, { autoAlpha: 1 }, t0 + 0.25)
      .add(E.go(chars, i), t0 + 0.25)
      .call(() => { shake(16); sfx(m.sound || "slam"); }, [], landed)
      .add(popIn(meta, { stagger: 0.2, rotation: (k) => (k ? -4 : 3) }), landed + 0.15)
      .call(() => sfx("boing", 0.6), [], landed + 0.25)
      .add(MB_AFTER[i % MB_AFTER.length](chars), landed + 0.25)
      .to(sides, { autoAlpha: 1, scale: 1, duration: 0.4, ease: "back.out(3)", stagger: 0.1 }, t0 + 0.6)
      .to(sides, { y: "-=60", rotation: "+=30", duration: 0.5, ease: "power2.out", yoyo: true, repeat: 1 }, landed + 0.25)
      .call(() => sfx("swish", 0.7), [], t0 + STEP - 0.4)
      .to(wrap, { x: i % 2 ? 2300 : -2300, rotation: i % 2 ? 14 : -14, duration: 0.4, ease: "power3.in" }, t0 + STEP - 0.4)
      .to(sides, { scale: 0, duration: 0.25 }, t0 + STEP - 0.4);
    if (prevBlock) tl.set(prevBlock, { autoAlpha: 0 }, t0 + 0.46);
    prevBlock = block;
  });

  /* 全員排成一排「大合照」，一起跳一下，再被吸進中間爆開 */
  tl.call(() => {
    const rows = MEMBERS.map((m, i) => {
      const n = el("div", "abs mb-line", `${esc(m.name)}<span>${esc(m.nick)}</span>`, sceneEl);
      gsap.set(n, { x: 960, y: 540 + (i - 2) * 168, xPercent: -50, yPercent: -50 });
      return n;
    });
    A(gsap.timeline()
      .from(rows, { x: (k) => (k % 2 ? 2700 : -800), rotation: (k) => (k % 2 ? 24 : -24), duration: 0.5, ease: "back.out(1.5)", stagger: { each: 0.13, onStart: () => sfx("swish", 0.6), onComplete: () => sfx("tap") } })
      .to(rows, { rotation: (k) => (k % 2 ? 2.5 : -2.5), duration: 0.3, ease: "back.out(3)" }, "-=0.2")
      .to(rows, { y: "-=46", duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1, stagger: 0.06, onStart: () => sfx("boing", 0.6) }, "+=0.2")
      .call(() => { shake(14); sfx("thud"); }, [], "-=0.05")
      .to(rows, { x: 960, y: 540, scale: 0.15, rotation: () => R(-200, 200), duration: 0.45, ease: "power4.in", stagger: 0.035, onStart: () => sfx("zip") }, "+=0.45")
      .call(() => { burst(960, 540, 50, 1.3); flash(0.7); shake(30); sfx("boom", 0.8); ST.locked = false; go(sceneIntro, "D"); }));
  }, [], MEMBERS.length * STEP + 0.1);
}

/* =========================================================
   SCENE 02 大標題＋介紹
   ========================================================= */
function sceneIntro() {
  ST.scene = "intro";
  letterbox(false);
  setBg(C.cream);
  ambient(14);
  const hero = el("div", "abs center-x title hero", esc(INTRO.title), sceneEl);
  const chars = split(hero);
  const q = chars[chars.length - 1];
  const sub = el("div", "abs center-x hero-sub", `<span>${esc(INTRO.sub)}</span>`, sceneEl);
  const lines = el("div", "hero-lines", INTRO.lines.map(l => `<p>${phraseHTML(l)}</p>`).join(""), sceneEl);
  const ps = $$("p", lines);
  gsap.set([sub, ...ps], { autoAlpha: 0 });

  /* 兩條波浪線放在副標題左右兩邊，不壓到大標題 */
  const sr = rectOf($("span", sub));
  const sq = [];
  [[sr.x - 300, -6, C.sky], [sr.x + sr.w + 40, 6, C.yellow]].forEach(([x, r, col]) => {
    const s = el("div", "abs", `<svg viewBox="0 0 300 80" width="260" height="70" style="overflow:visible"><path d="M8,40 C40,0 70,0 100,40 S160,80 190,40 S250,0 292,40" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="18" stroke-linecap="round"/><path d="M8,40 C40,0 70,0 100,40 S160,80 190,40 S250,0 292,40" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round"/></svg>`, sceneEl);
    gsap.set(s, { x, y: sr.y + sr.h / 2 - 35, rotation: r });
    sq.push(...$$("path", s));
  });
  gsap.set(sq, { drawSVG: "0%" });

  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(slam(chars.slice(0, -1), { stagger: 0.1 }))
    .call(() => shake(14))
    .fromTo(q, { autoAlpha: 0, scale: 6, rotation: 60, y: -300 }, { autoAlpha: 1, scale: 1, rotation: 0, y: 0, duration: 0.5, ease: "power4.in" }, "+=0.15")
    .call(() => { shake(36); sfx("slam"); const c = centerOf(q); burst(c.x, c.y, 30); })
    .call(() => wiggle(q, 10, 1.4))
    .to(sq, { drawSVG: "100%", duration: 0.8, ease: "power2.inOut", stagger: 0.1, onStart: () => sfx("draw") }, "<")
    .add(popIn(sub), "-=0.4")
    .add(popIn(ps, { stagger: 0.45, ease: "back.out(2)" }), "+=0.1")
    .call(() => button("進入採訪 ▶", 960, 975, (b) => go(sceneProfile, "D"), { cls: "yellow" }), [], "+=0.3");
}

/* =========================================================
   SCENE 03 受訪者介紹
   ========================================================= */
function sceneProfile() {
  ST.scene = "profile";
  letterbox(false);
  setBg(C.cream);
  ambient(10);
  const title = el("div", "abs title pf-title", `今天的受訪者是${"<span class=\"dotc\">·</span>".repeat(6)}`, sceneEl);
  const tags = el("div", "tags", PROFILE.tags.map(t => `<div class="tag"><span class="ic">${t.icon}</span><span>${esc(t.text)}</span></div>`).join(""), sceneEl);
  const tagEls = $$(".tag", tags);

  const card = el("div", "card", `
    <div class="card-avatar">${avatarHTML()}</div>
    <div class="card-rarity">SSR</div>
    <div class="card-stats">${PROFILE.stats.map(s => `<div class="row"><span class="k">${esc(s.k)}</span><span class="v">${s.count ? "0" : esc(s.v)}</span></div>`).join("")}</div>
    <div class="shine"></div>`, sceneEl);
  animate67(card);
  /* 角色卡下面的半透明小字：先是一條塗黑的「▓▓▓」，再解碼成正常的字 */
  const anon = el("div", "abs pf-anon", "▓".repeat(Array.from(PROFILE.anon).length), sceneEl);
  const rows = $$(".row", card);
  const rarity = $(".card-rarity", card);
  const shine = $(".shine", card);
  const titleChars = $$(".dotc", title);
  gsap.set([...tagEls, ...rows, rarity, anon], { autoAlpha: 0 });

  const tl = A(gsap.timeline({ delay: 0.2 }));
  tl.from(title, { x: -500, autoAlpha: 0, duration: 0.5, ease: "back.out(2)", onStart: () => sfx("swish") })
    .fromTo(titleChars, { autoAlpha: 0, y: -60 }, { autoAlpha: 1, y: 0, duration: 0.25, ease: "back.out(4)", stagger: { each: 0.25, onStart: () => sfx("blip") } })
    .fromTo(card, { x: 1000, rotationY: 720, rotation: 30, autoAlpha: 0 }, { x: 0, rotationY: 0, rotation: 3, autoAlpha: 1, duration: 1.1, ease: "power3.out", onStart: () => sfx("flip") })
    .call(() => { shake(22); sfx("thud"); })
    .fromTo(shine, { x: -300 }, { x: 1000, duration: 0.7, ease: "power2.inOut", onStart: () => sfx("shine") })
    .add(slam(rarity), "<")
    .fromTo(tagEls, { autoAlpha: 0, x: -120, rotation: () => R(-8, 8) }, { autoAlpha: 1, x: 0, rotation: () => R(-2, 2), duration: 0.45, ease: "back.out(2.4)", stagger: { each: 0.28, onStart: () => sfx("swish", 0.6) } }, "<0.2")
    .fromTo(rows, { autoAlpha: 0, x: 60 }, { autoAlpha: 1, x: 0, duration: 0.35, ease: "back.out(2)", stagger: { each: 0.18, onStart: () => sfx("tap") } }, "<")
    .call(() => {
      /* 數字跳動：兩個數字一起跳，只讓第一個響、而且只響 10 下，不然會嗶個不停 */
      const firstCount = PROFILE.stats.findIndex(s => s.count);
      PROFILE.stats.forEach((s, i) => {
        if (!s.count) return;
        const v = $(".v", rows[i]);
        const o = { n: 0 };
        let lastStep = 0;
        const tw = A(gsap.to(o, {
          n: s.count, duration: 1.2, ease: "power2.out",
          onUpdate: () => {
            const step = Math.floor(tw.progress() * 10);
            if (i === firstCount && step > lastStep) { lastStep = step; sfx("blip", 0.45); }
            v.textContent = (s.prefix || "") + Math.round(o.n) + (s.suffix || "");
          },
          onComplete: () => { sfx("pop"); v.innerHTML = mark67(s.v); animate67(v); A(gsap.fromTo(v, { scale: 1.5 }, { scale: 1, duration: 0.6, ease: "elastic.out(1,0.4)" })); }
        }));
      });
    })
    /* 數字跳完，卡片下面的小字才安靜地解碼出來 */
    .fromTo(anon, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out", onStart: () => sfx("blip", 0.4) }, "+=1.35")
    .to(anon, { scrambleText: { text: PROFILE.anon, chars: "▓▒░", speed: 0.5, revealDelay: 0.25 }, duration: 0.9, ease: "none" }, "<")
    .call(() => button("下一頁 ▶", 1510, 990, (b) => go(sceneSchool, "A", centerOf(b)), { cls: "small" }), [], "-=0.3");
  wait(5, () => A(gsap.to(card, { y: -14, rotation: 1, duration: 1.8, ease: "sine.inOut", yoyo: true, repeat: -1 })));
}

/* =========================================================
   SCENE 03-B 學校小檔案
   ========================================================= */
function sceneSchool() {
  ST.scene = "school";
  letterbox(false);
  setBg(C.cream);
  ambient(10);
  const title = el("div", "abs title sc-title", esc("溪湖高中是什麼樣的學校？"), sceneEl);
  const cols = [C.yellow, C.sky, C.coral];
  const rots = [-3, 2, -2];
  const cards = SCHOOL.map((s, i) => {
    /* 小字：\n 是建議換行的地方，其他只在標點換行 */
    const small = s.small.split("\n").map(phraseHTML).join("<br>");
    const c = el("div", "stat-card", `<div class="big">${mark67(s.big)}</div><div class="small">${small}</div>${s.icon ? `<div class="stat-icon">${s.icon}</div>` : ""}`, sceneEl);
    c.style.left = 130 + i * 570 + "px";
    c.style.setProperty("--tint", cols[i]);
    c.style.borderRadius = ["40px", "50% 50% 40px 40px / 30% 30% 40px 40px", "40px 160px 40px 160px"][i];
    gsap.set(c, { autoAlpha: 0 });
    return c;
  });
  /* 三張卡的小字一樣大：先各自縮到放得下，再統一用最小的那個 */
  const smalls = cards.map(c => $(".small", c));
  smalls.forEach(s => fitPhrases(s, $$(".cl", s)));
  const fs = Math.min(...smalls.map(s => parseFloat(getComputedStyle(s).fontSize)));
  smalls.forEach(s => { s.style.fontSize = fs + "px"; });
  const icons = $$(".stat-icon", sceneEl);
  gsap.set(icons, { autoAlpha: 0 });
  const note = el("div", "abs src-note", "資料來源：國立溪湖高級中學公開招生簡介", sceneEl);
  const chars = split(title);
  const tl = A(gsap.timeline({ delay: 0.2 }));
  tl.add(popIn(chars, { stagger: 0.04 }));
  cards.forEach((c, i) => {
    tl.add(slam(c, { rotation: rots[i] }), "+=0.25").call(() => { shake(22); const p = centerOf(c); burst(p.x, p.y - 200, 16); });
    const ic = $(".stat-icon", c);
    if (ic) tl.fromTo(ic, { autoAlpha: 0, scale: 0, rotation: -60 }, { autoAlpha: 1, scale: 1, rotation: 14, duration: 0.45, ease: "back.out(3)", onStart: () => sfx("pop", 0.6) }, "-=0.05");
  });
  tl.call(() => icons.forEach((ic, i) => A(gsap.to(ic, { rotation: -6, y: -10, duration: 1.1 + i * 0.2, ease: "sine.inOut", yoyo: true, repeat: -1 }))));
  tl.from(note, { autoAlpha: 0, y: 30, duration: 0.4, onStart: () => sfx("swish", 0.5) })
    .call(() => button("下一頁 ▶", 1640, 985, () => go(sceneKickoff, "B"), { cls: "small" }));
}

/* =========================================================
   SCENE 03-C 大轉場：開始採訪囉 67！（自動接到十題選單，空白鍵可以直接跳過）
   ========================================================= */
function sceneKickoff() {
  ST.scene = "kickoff";
  letterbox(false);
  setBg(C.navy);
  /* 背後旋轉的放射線 */
  const n = 24, wedge = 360 / n;
  const rays = el("div", "abs ko-rays", `<svg viewBox="-100 -100 200 200" width="2300" height="2300">${Array.from({ length: n }, (_, i) => {
    const a1 = (i * wedge) * Math.PI / 180, a2 = ((i + 0.5) * wedge) * Math.PI / 180;
    return `<path d="M0,0 L${(Math.cos(a1) * 150).toFixed(1)},${(Math.sin(a1) * 150).toFixed(1)} L${(Math.cos(a2) * 150).toFixed(1)},${(Math.sin(a2) * 150).toFixed(1)}Z" fill="#fff" fill-opacity="${i % 2 ? 0.05 : 0.16}"/>`;
  }).join("")}</svg>`, sceneEl);
  gsap.set(rays, { x: 960 - 1150, y: 540 - 1150, autoAlpha: 0, scale: 0.2 });

  const count = el("div", "abs ko-count", "", sceneEl);
  const rec = el("div", "abs ko-rec", "<i></i>REC", sceneEl);
  const line1 = el("div", "abs center-x ko-line1", esc("開始採訪囉"), sceneEl);
  const big = el("div", "abs center-x ko-big", `${mark67("67")}<span class="ko-bang">！</span>`, sceneEl);
  const chars = split(line1);
  const [six, seven] = $$(".s67 i", big);
  const bang = $(".ko-bang", big);
  gsap.set([rec, ...chars, six, seven, bang], { autoAlpha: 0 });

  let done = false;
  const finish = () => { if (done) return; done = true; ST.skip = null; tl.kill(); go(sceneMenu, "C"); };
  ST.skip = finish;

  const [kai, shi, cai, fang, luo] = chars;
  const front = [kai, shi, cai, fang];
  const tl = A(gsap.timeline({ delay: 0.15 }));

  /* 1. 倒數：3 掉下來彈一下 → 翻牌變 2 → 2 被壓扁、1 彈出來 → 1 像火箭一樣飛走 */
  tl.call(() => { count.textContent = "3"; })
    .fromTo(count, { autoAlpha: 1, y: -700 }, { y: 0, duration: 0.55, ease: "hop", onStart: () => sfx("tick") })
    .to(count, { rotationY: 90, duration: 0.14, ease: "power2.in", onComplete: () => { count.textContent = "2"; sfx("tick"); } }, "+=0.05")
    .fromTo(count, { rotationY: -90 }, { rotationY: 0, duration: 0.22, ease: "back.out(2)", immediateRender: false })
    .to(count, { scaleY: 0.3, scaleX: 1.5, transformOrigin: "50% 100%", duration: 0.14, ease: "power2.in", onComplete: () => { count.textContent = "1"; sfx("tickHi"); } }, "+=0.12")
    .to(count, { scaleY: 1, scaleX: 1, duration: 0.4, ease: "elastic.out(1,0.35)" })
    .to(count, { scaleY: 1.6, scaleX: 0.7, y: -1400, duration: 0.4, ease: "power3.in", onStart: () => sfx("zip") }, "+=0.05")

  /* 2. 放射線從中間轉開（不震、不閃） */
    .call(() => { sfx("boom", 0.6); burst(960, 540, 24, 1); })
    .to(rays, { autoAlpha: 0.45, scale: 1, rotation: -90, duration: 0.7, ease: "expo.out" })
    .call(() => { A(gsap.to(rays, { rotation: "+=360", duration: 18, ease: "none", repeat: -1 })); })
    .fromTo(rec, { autoAlpha: 0, x: -200 }, { autoAlpha: 1, x: 0, duration: 0.4, ease: "back.out(2)", onStart: () => sfx("swish", 0.6) }, "<")
    .call(() => { A(gsap.to($("i", rec), { autoAlpha: 0.15, duration: 0.5, repeat: -1, yoyo: true, ease: "steps(1)" })); }, [], "<")

  /* 3. 開始採訪：從下面一個接一個跳上來 */
    .fromTo(front, { autoAlpha: 0, y: 260, scaleY: 0.4, transformOrigin: "50% 100%" },
      { autoAlpha: 1, y: 0, scaleY: 1, duration: 0.5, ease: "back.out(2.6)", stagger: { each: 0.1, onStart: () => sfx("pip", 0.8) } }, "<0.2")

  /* 4. 「囉」遲到：大家轉頭看右邊 → 囉從右邊跑進來煞車不及撞到「訪」→ 歪掉 → 被扶正 */
    .to(front, { rotation: 8, x: 12, duration: 0.25, ease: "power2.out", stagger: 0.04 }, "+=0.25")
    .fromTo(luo, { autoAlpha: 1, x: 1100, rotation: 0 },
      { x: -18, duration: 0.55, ease: "power2.out", onStart: () => sfx("whoosh", 0.6) })
    .to(luo, { rotation: -12, duration: 0.08, yoyo: true, repeat: 3, ease: "sine.inOut" }, "<0.1")
    .call(() => sfx("boing"))
    .to(fang, { rotation: -16, x: -24, duration: 0.12, ease: "power2.out" })
    .to(luo, { x: 30, rotation: 24, duration: 0.3, ease: "back.out(3)" }, "<")
    .to(front, { rotation: 0, x: 0, duration: 0.5, ease: "elastic.out(1,0.4)", stagger: 0.03 }, "+=0.15")
    .to(luo, { x: 0, rotation: 0, duration: 0.6, ease: "elastic.out(1,0.35)", onStart: () => sfx("pop", 0.7) }, "+=0.15")

  /* 5. 6 跟 7 從兩邊衝過來撞在一起，彈開一點再站好，然後開始翹翹板 */
    .fromTo(six, { autoAlpha: 1, x: -1200, rotation: -30 }, { x: 40, rotation: 8, duration: 0.42, ease: "power3.in", onStart: () => sfx("swish") }, "+=0.15")
    .fromTo(seven, { autoAlpha: 1, x: 1200, rotation: 30 }, { x: -40, rotation: -8, duration: 0.42, ease: "power3.in" }, "<")
    .call(() => { sfx("slam", 0.8); shake(10); const c = centerOf(big); burst(c.x, c.y, 30, 1.1); confetti(30); })
    .to([six, seven], { x: 0, rotation: 0, duration: 0.7, ease: "elastic.out(1,0.3)" })
    .fromTo(bang, { autoAlpha: 1, y: -900, rotation: 0 }, { y: 0, rotation: 12, duration: 0.6, ease: "hop", onStart: () => sfx("drop", 0.8) }, "<0.15")
    .call(() => { animate67(big); sfx("fanfare", 0.8); })

  /* 6. 全部被吸進中間的漩渦 → 選題 */
    .to([line1, big, rec], { scale: 0, rotation: 200, autoAlpha: 0, duration: 0.5, ease: "back.in(1.6)", stagger: 0.05, onStart: () => sfx("zip") }, "+=1.1")
    .to(rays, { scale: 0, rotation: "+=540", duration: 0.6, ease: "power3.in" }, "<0.1")
    .call(finish);
}

/* =========================================================
   SCENE 04 十題選單
   ========================================================= */
const CARD_COLORS = [C.coral, C.sky, C.yellow, C.white, C.navy];
const CARD_RADII = ["40px", "150px 150px 30px 30px", "30px 120px 30px 120px", "50%", "20px 20px 100px 20px"];

function sceneMenu() {
  ST.scene = "menu";
  letterbox(false);
  ST.menuReached = true;
  setBg(C.cream);
  ambient(10);
  const first = !ST.menuShown;
  ST.menuShown = true;

  const left = 10 - ST.seen.size;
  const title = el("div", "abs title mn-title" + (first ? "" : " again"),
    esc(first ? "我們選了這十題，想先看哪個？" : left > 0 ? `還剩 ${left} 題，下一題看哪個？` : "十題都看完了！"), sceneEl);
  const grid = el("div", "grid", null, sceneEl);
  const cards = QUESTIONS.map((q, i) => {
    const row = Math.floor(i / 5), col = i % 5;
    const ci = (i + row * 2) % 5;
    const c = el("div", "qcard" + (CARD_COLORS[ci] === C.navy ? " dark" : ""), `<div class="qn">Q${q.id}</div><div class="qs">${esc(q.short).replace(/\n/g, "<br>")}</div>`, grid);
    c.style.left = col * 340 + "px";
    c.style.top = row * 380 + "px";
    c.style.setProperty("--tint", CARD_COLORS[ci]);
    c.style.borderRadius = CARD_RADII[(i + row) % 5];
    c.dataset.color = CARD_COLORS[ci];
    c.dataset.id = q.id;
    if (ST.seen.has(q.id)) {
      const st = el("div", "stamp", "已看 ✓", c);
      /* 剛看完的這張先維持原本的顏色，等「已看」章蓋下去才變灰 */
      if (q.id === ST.justSeen) gsap.set(st, { autoAlpha: 0 });
      else c.classList.add("seen");
    }
    c.addEventListener("click", () => openQuestion(q.id));
    c.addEventListener("mouseenter", () => {
      if (ST.locked) return;
      sfx("hover");
      gsap.to(c, { scale: 1.07, rotation: R([-3, -2, 2, 3]), duration: 0.3, ease: "back.out(3)", overwrite: "auto" });
    });
    c.addEventListener("mouseleave", () => { if (!ST.locked) gsap.to(c, { scale: 1, rotation: 0, duration: 0.3, ease: "power2.out", overwrite: "auto" }); });
    return c;
  });

  /* 進度條：從看這題之前的數字開始，再長到現在的數字（重看舊題目不會多算） */
  const prevN = Math.max(0, ST.seen.size - (ST.justSeen && ST.newSeen ? 1 : 0));
  const prog = el("div", "abs progress", `<span class="ptxt">已看 ${prevN} / 10</span><div class="pbar"><div class="pfill"></div></div>`, sceneEl);
  const ptxt = $(".ptxt", prog);
  gsap.set($(".pfill", prog), { scaleX: prevN / 10 });

  const tl = A(gsap.timeline());
  tl.add(popIn(split(title), { stagger: 0.035 }));
  if (first) {
    tl.fromTo(cards,
      { x: () => R(-1600, 1600), y: () => R(-1100, 1100), rotation: () => R(-200, 200), autoAlpha: 0 },
      { x: 0, y: 0, rotation: () => R(-10, 10), autoAlpha: 1, duration: 0.75, ease: "power3.out", stagger: { each: 0.07, onStart: () => sfx("swish", 0.5), onComplete: () => sfx("tap", 0.8) } }, "-=0.3")
      .to(cards, { rotation: 0, duration: 0.5, ease: "back.out(3)", stagger: 0.03 });
  } else {
    const back = cards.find(c => +c.dataset.id === ST.justSeen);
    const others = cards.filter(c => c !== back);
    tl.fromTo(others, { y: -1100, rotation: () => R(-30, 30) }, { y: 0, rotation: 0, duration: 0.7, ease: "bounce.out", stagger: { each: 0.04, onComplete: () => sfx("tap", 0.8) } }, 0);
    if (back) {
      /* 剛看完的卡先大大的停在畫面中央，再飛回自己的位置 */
      const p = centerOf(back);
      gsap.set(back, { x: 960 - p.x, y: 540 - p.y, scale: 2.2, rotation: -6, zIndex: 30 });
      tl.to(back, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.8, ease: "back.out(1.3)", onStart: () => sfx("flip"), onComplete: () => gsap.set(back, { zIndex: "" }) }, 0.35)
        .call(() => {
          const st = $(".stamp", back);
          A(gsap.fromTo(st, { autoAlpha: 0, scale: 3 }, { autoAlpha: 1, scale: 1, duration: 0.3, ease: "power4.in", onComplete: () => { back.classList.add("seen"); shake(18); sfx("stamp"); } }));
        }, [], 1.25);
    }
  }
  tl.from(prog, { autoAlpha: 0, x: -80, duration: 0.4 }, "<")
    .to($(".pfill", prog), {
      scaleX: ST.seen.size / 10, duration: 0.6, ease: "power2.out", onStart: () => sfx("blip"),
      onComplete: () => {
        if (prevN === ST.seen.size) return;
        ptxt.textContent = `已看 ${ST.seen.size} / 10`;
        sfx("pop", 0.5);
        A(gsap.fromTo(ptxt, { scale: 1.45, color: C.coral }, { scale: 1, color: C.navy, duration: 0.6, ease: "back.out(3)" }));
      }
    })
    .call(() => {
      cards.forEach(c => A(gsap.to(c, { y: R(-12, -4), duration: R(1.4, 2.2), ease: "sine.inOut", yoyo: true, repeat: -1 })));
      ST.justSeen = null;
      if (ST.seen.size === 10 && !ST.unlocked) wait(0.6, unlockSequence);
      else if (ST.seen.size >= 5 && !ST.intermission) wait(0.5, intermission);
    });
}

function openQuestion(id) {
  if (ST.locked || ST.scene !== "menu" || !ST.seen) return;
  ST.locked = true;
  const grid = $(".grid");
  const card = $(`.qcard[data-id="${id}"]`);
  if (!card) { ST.locked = false; return; }
  sfx("click");
  wait(0.15, () => sfx("zip"));
  const cards = $$(".qcard");
  gsap.killTweensOf(cards);
  const c = centerOf(card);
  const g = rectOf(grid);
  const color = card.dataset.color;
  const L = makeLens(c.x, c.y, color);
  L.el.classList.add("tinted");
  /* 開題的方式輪流換，不會十題都一樣：鏡頭衝進去／其他卡掉下去／其他卡翻走 */
  const others = cards.filter(x => x !== card);
  const v = ST.openI = ((ST.openI ?? -1) + 1) % 3;
  const tl = gsap.timeline().to(card, { scale: 0.88, duration: 0.15, ease: "power2.out" });
  if (v === 0) {
    tl.set(grid, { transformOrigin: `${c.x - g.x}px ${c.y - g.y}px` })
      .to(grid, { scale: 4.5, duration: 0.65, ease: "power3.in" });
  } else if (v === 1) {
    tl.to(others, { y: 1300, rotation: () => R(-70, 70), duration: 0.6, ease: "power2.in", stagger: { each: 0.03, from: "random" } })
      .to(card, { scale: 1.2, rotation: 360, duration: 0.6, ease: "back.inOut(1.6)" }, "<");
  } else {
    tl.to(others, { rotationY: 90, autoAlpha: 0, duration: 0.3, ease: "power2.in", stagger: { each: 0.035, from: "edges" } })
      .to(card, { y: "-=40", duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1 }, "<0.15");
  }
  tl.to(".mn-title, .progress", { autoAlpha: 0, duration: 0.3 }, "<")
    .to(L, { r: L.far(), duration: 0.55, ease: "power3.in", onUpdate: L.draw }, v === 0 ? "<0.12" : "-=0.2")
    .call(() => { clearScene(); sceneQuestion(id, color); })
    .to(L.el, { autoAlpha: 0, duration: 0.45, onComplete: () => { L.el.remove(); ST.locked = false; } });
}

/* =========================================================
   SCENE 05/06 問題＋學長回答
   ========================================================= */
function centerText(node) {
  node.style.top = Math.max(150, (1080 - node.offsetHeight) / 2 - 70) + "px";
}

/* 每一題的標題都用不同方式登場（index = 題號 - 1） */
const Q_INTRO = [
  /* Q1 打字機：一個字一個字跳出來 */
  (c) => gsap.timeline()
    .fromTo(c, { autoAlpha: 0, scale: 1.6 }, { autoAlpha: 1, scale: 1, duration: 0.2, ease: "back.out(3)", stagger: { each: 0.07, onStart: () => sfx("type") } }),
  /* Q2 翻牌：每個字從上面翻下來 */
  (c) => gsap.timeline().call(() => sfx("flip"))
    .fromTo(c, { rotationX: -100, autoAlpha: 0, transformOrigin: "50% 0%" }, { rotationX: 0, autoAlpha: 1, duration: 0.6, ease: "back.out(2)", stagger: { each: 0.05, onStart: () => sfx("tap", 0.7) } }),
  /* Q3 輸送帶：整排從左邊滑進來 */
  (c) => gsap.timeline().call(() => sfx("whoosh"))
    .fromTo(c, { x: -1500, skewX: 35, autoAlpha: 0 }, { x: 0, skewX: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out", stagger: { each: 0.035, from: "end" } })
    .call(() => sfx("thud"), [], "-=0.2"),
  /* Q4 爆炸後吸回來 */
  (c) => gsap.timeline().call(() => sfx("zip"))
    .fromTo(c, { x: () => R(-900, 900), y: () => R(-500, 500), rotation: () => R(-360, 360), scale: () => R(0.3, 2.2), autoAlpha: 0 },
      { x: 0, y: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 1, ease: "power3.out", stagger: { each: 0.02, from: "random" } })
    .call(() => { sfx("thud"); shake(14); }, [], "-=0.15"),
  /* Q5 一個字一個字砸下來 */
  (c) => slam(c, { stagger: 0.07 }),
  /* Q6 波浪：從中間往兩邊彈起來 */
  (c) => gsap.timeline()
    .fromTo(c, { y: 170, scaleY: 0.2, autoAlpha: 0 }, { y: 0, scaleY: 1, autoAlpha: 1, duration: 0.8, ease: "elastic.out(1,0.5)", stagger: { each: 0.045, from: "center", onStart: () => sfx("blip", 0.6) } }),
  /* Q7 旋轉門：每個字轉兩圈進來 */
  (c) => gsap.timeline().call(() => sfx("flip"))
    .fromTo(c, { rotationY: -540, scale: 0.3, autoAlpha: 0 }, { rotationY: 0, scale: 1, autoAlpha: 1, duration: 0.9, ease: "back.out(1.6)", stagger: { each: 0.04, onComplete: () => sfx("tap", 0.6) } }),
  /* Q8 俄羅斯方塊：從畫面上方外面、不同高度掉下來 */
  (c) => gsap.timeline().call(() => sfx("drop", 0.7))
    .fromTo(c, { y: () => -R(1150, 1600), autoAlpha: 1 }, { y: 0, duration: 1, ease: "bounce.out", stagger: { each: 0.05, from: "random", onComplete: () => sfx("tap") } }),
  /* Q9 從兩邊 Q 彈出來 */
  (c) => gsap.timeline()
    .fromTo(c, { scale: 0, rotation: () => R(-120, 120), autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 1, ease: "elastic.out(1,0.4)", stagger: { each: 0.045, from: "edges", onStart: () => sfx("pop", 0.6) } }),
  /* Q10 浮上來，再用螢光筆畫底線 */
  (c, qt) => gsap.timeline()
    .fromTo(c, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: "power2.out", stagger: { each: 0.04, onStart: () => sfx("tap", 0.6) } })
    .call(() => {
      const r = rectOf(qt);
      const u = el("div", "abs", `<svg viewBox="0 0 1000 40" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible"><path d="M5,22 C200,8 420,34 640,18 S900,10 995,24" fill="none" stroke="${C.yellow}" stroke-width="16" stroke-linecap="round"/></svg>`, sceneEl);
      Object.assign(u.style, { left: r.x + r.w * 0.1 + "px", top: r.y + r.h + 6 + "px", width: r.w * 0.8 + "px", height: "40px" });
      sfx("draw");
      A(gsap.fromTo($("path", u), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.6, ease: "power2.inOut" }));
    })
];
/* 每一題角落的主題小圖示 */
const Q_ICON = ["🏫", "📏", "🥄", "📚", "🤔", "😵", "📝", "🧭", "🎸", "💬"];

function sceneQuestion(id, color) {
  ST.scene = "question";
  const q = QUESTIONS[id - 1];
  const dark = color === C.navy;
  setBg(color);
  if (dark) sceneEl.classList.add("dark");
  ambient(8, { colors: PALETTE.filter(p => p !== color) });
  const badge = el("div", "abs qbadge", `Q${id}`, sceneEl);
  const qt = el("div", "qtext", esc(q.q), sceneEl);
  const chars = split(qt);
  centerText(qt);
  const bubble = el("div", "abs bubble", "···", sceneEl);
  gsap.set(bubble, { x: 520, y: 900, autoAlpha: 0 });
  const icon = el("div", "abs q-icon", Q_ICON[(id - 1) % Q_ICON.length], sceneEl);
  gsap.set(icon, { autoAlpha: 0 });

  const tl = A(gsap.timeline());
  tl.fromTo(badge, { scale: 5, autoAlpha: 0, rotation: -30 }, { scale: 1, autoAlpha: 1, rotation: -4, duration: 0.4, ease: "power4.in" })
    .call(() => { shake(18); sfx("thud"); wiggle(badge, -1, 2.4); })
    .add(Q_INTRO[(id - 1) % Q_INTRO.length](chars, qt), "-=0.1")
    .fromTo(icon, { autoAlpha: 0, scale: 0, rotation: -200 }, { autoAlpha: 1, scale: 1, rotation: -8, duration: 0.7, ease: "back.out(2.5)", onStart: () => sfx("pop") }, "-=0.2")
    .call(() => A(gsap.to(icon, { y: -24, rotation: 8, duration: 1.3, ease: "sine.inOut", yoyo: true, repeat: -1 })))
    .call(() => {
      button("學長說了什麼？", 1000, 960, () => showAnswer(q, qt, dark), { cls: btnOn(color) });
      A(gsap.to(bubble, { autoAlpha: 1, duration: 0.2 }));
      sfx("blip", 0.6);
      A(gsap.to(bubble, { y: 880, duration: 0.4, ease: "power1.inOut", yoyo: true, repeat: -1 }));
    });
}

function showAnswer(q, qt, dark, opts = {}) {
  $$(".bubble").forEach(b => { gsap.killTweensOf(b); gsap.to(b, { autoAlpha: 0, duration: 0.2 }); });
  $$(".btn", sceneEl).forEach(b => { gsap.killTweensOf(b); gsap.to(b, { scale: 0, autoAlpha: 0, duration: 0.25 }); });
  if (opts.beforeShow) opts.beforeShow();
  const small = el("div", "qtext small", phraseHTML(q.q), sceneEl);
  const panel = el("div", "ans-panel" + (dark ? " dark-panel" : ""), null, sceneEl);
  const view = el("div", "tw-view", null, panel);
  const avatar = el("div", "abs avatar-mini", `<div>${avatarHTML()}</div>`, sceneEl);
  animate67(avatar);
  gsap.set([small, panel, avatar], { autoAlpha: 0 });

  /* 回答框登場方式輪流換：從下面、從右邊、放大、從上面翻下來 */
  const PANEL_IN = [
    [{ y: 700, rotation: 4 }, { y: 0, rotation: 0, ease: "back.out(1.3)" }, "swish"],
    [{ x: 1400, rotation: -8 }, { x: 0, rotation: 0, ease: "back.out(1.2)" }, "whoosh"],
    [{ scale: 0.1, rotation: 12 }, { scale: 1, rotation: 0, ease: "elastic.out(1,0.6)", duration: 0.9 }, "boing"],
    [{ rotationX: -90, transformOrigin: "50% 0%" }, { rotationX: 0, ease: "back.out(1.6)" }, "flip"]
  ];
  const pin = PANEL_IN[(q.id || 0) % PANEL_IN.length];
  /* 這一題自己的風格：回答框外觀、背景元素、跳字方式、打字音效（js/answers.js） */
  const st = answerStyle(q, panel, avatar);
  /* 小圖示要先停掉漂浮動畫再退場（不能在時間軸裡面停，會連退場動畫一起被停掉） */
  const icon = $(".q-icon", sceneEl);
  if (icon) gsap.killTweensOf(icon);
  const tl = A(gsap.timeline());
  tl.to(qt, { y: -330, scale: 0.45, autoAlpha: 0, duration: 0.45, ease: "power3.in", onStart: () => sfx("zip", 0.6) });
  if (icon) tl.to(icon, { scale: 0, rotation: 200, autoAlpha: 0, duration: 0.4, ease: "back.in(2)" }, "<");   /* 第 11 題沒有小圖示 */
  tl.fromTo(small, { autoAlpha: 0, y: -40 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: "back.out(2)" }, "-=0.1")
    .fromTo(panel, { autoAlpha: 0, ...pin[0] }, { autoAlpha: 1, duration: 0.6, ...pin[1], onStart: () => sfx(pin[2]) }, "<")
    .add(popIn(avatar), "-=0.2")
    .call(() => {
      /* 打字速度：沒指定就用 typewriter 的預設（快） */
      const typer = typewriter(view, q.a, { speed: opts.speed, avatar, charIn: st && st.ch, typeSnd: st && st.snd });
      ST.typer = typer;
      typer.onDone = () => {
        ST.typer = null;
        /* 講完了：學長頭像開心跳一下 */
        A(gsap.timeline().to(avatar, { y: -46, scaleY: 1.08, duration: 0.18, ease: "power2.out", delay: 0.2 })
          .to(avatar, { y: 0, scaleY: 1, duration: 0.55, ease: "bounce.out" }));
        if (opts.onDone) return opts.onDone(panel, view);
        button("看完了，下一個 ▶", 1560, 985, (b) => backToMenu(q.id, b), { cls: "small " + btnOn() });
      };
      typer.play();
    });
}

function backToMenu(id, b) {
  ST.newSeen = !ST.seen.has(id);
  ST.seen.add(id);
  ST.justSeen = id;
  const types = ["A", "B", "C", "E"];
  go(sceneMenu, types[ST.transI++ % types.length], centerOf(b));
}

/* =========================================================
   中場劇情：學長電量剩 67%
   ========================================================= */
function intermission() {
  if (ST.locked) return;
  ST.intermission = true;
  ST.locked = true;
  const bars = [];
  for (let i = 0; i < (FX.low ? 4 : 8); i++) {
    const b = el("div", "glitch-bar", null, fxEl);
    b.style.height = R(20, 90, 1) + "px";
    b.style.background = R([C.coral, C.sky, C.yellow, C.navy, C.white]);
    gsap.set(b, { y: R(0, 1080), autoAlpha: 0 });
    bars.push(b);
  }
  const msg = "學長 電量剩 15%";
  const warn = el("div", "warn", `
    <div class="warn-bar"><span class="dotbtn"></span><span class="dotbtn"></span><span class="dotbtn"></span><span>⚠️ 系統警告</span></div>
    <div class="warn-main"><div class="layer l-coral">${msg}</div><div class="layer l-sky">${msg}</div><div class="layer l-main">${mark67(msg)}</div></div>
    <div class="warn-sub">學長去裝個水，馬上回來……</div>
    <div class="battery">${'<div class="cell"></div>'.repeat(5)}</div>`, sceneEl);
  animate67(warn);
  const cells = $$(".cell", warn);
  cells[0].classList.add("low");   /* 15%：只剩一格紅色在閃 */
  const lc = $(".l-coral", warn), ls = $(".l-sky", warn), lm = $(".l-main", warn);
  gsap.set(warn, { autoAlpha: 0 });

  const done = () => {
    if (!warn.isConnected) return;
    ST.skip = null;
    gsap.killTweensOf([warn, lc, ls, lm, ...bars, ...cells]);
    gsap.timeline()
      .to(warn, { scale: 1.15, duration: 0.12 })
      .to(warn, { scale: 0, rotation: 25, autoAlpha: 0, duration: 0.3, ease: "power3.in", onStart: () => sfx("zip") })
      .call(() => { burst(960, 540, 40, 1.2); shake(28); warn.remove(); bars.forEach(b => b.remove()); ST.locked = false; });
  };

  const tl = A(gsap.timeline({ onComplete: done }));
  tl.to(bars, { autoAlpha: () => R([0, 1, 1]), y: () => R(0, 1080), x: () => R(-200, 200), duration: 0.06, repeat: 14, repeatRefresh: true, ease: "steps(1)" })
    .call(() => { shake(30); sfx("glitch"); }, [], 0)
    .fromTo(warn, { autoAlpha: 0, scale: 0.2, rotation: -12 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.45, ease: "back.out(2.2)", onStart: () => sfx("pop") }, 0.5)
    .set(bars, { autoAlpha: 0 })
    .fromTo([lc, ls], { autoAlpha: 0.9 }, { scrambleText: { text: msg, chars: "▓▒░#%", speed: 0.6 }, duration: 0.8 }, "<")
    .to(lc, { x: -10, duration: 1.6, ease: "tremble" }, "<")
    .to(ls, { x: 10, duration: 1.6, ease: "tremble" }, "<")
    .fromTo(cells[0], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.16, repeat: 4, yoyo: true, ease: "steps(1)", onStart: () => sfx("blip", 0.7) }, "<")
    .to([lc, ls], { autoAlpha: 0, duration: 0.3 }, "+=0.2")
    /* 開始充電：紅格變正常，一格一格充上去，百分比跟著跳 */
    .call(() => { cells[0].classList.remove("low"); sfx("pop", 0.6); lm.textContent = "學長 充電中……"; }, [], "+=0.2");
  [40, 60, 80, 100].forEach((p, k) => {
    tl.fromTo(cells[k + 1], { autoAlpha: 0, scaleY: 0.3 }, {
      autoAlpha: 1, scaleY: 1, duration: 0.35, ease: "back.out(3)",
      onStart: () => { sfx("blip"); lm.textContent = `學長 電量 ${p}%`; }
    }, "+=0.18");
  });
  tl.call(() => {
    sfx("fanfare");
    lm.textContent = "充電完成！繼續！";
    $(".warn-sub", warn).textContent = "學長裝完水回來了 💧";
    A(gsap.fromTo(lm, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: "elastic.out(1,0.4)" }));
    shake(16);
  })
    .to({}, { duration: 1.1 });
  ST.skip = () => { tl.kill(); done(); };
}

/* =========================================================
   SCENE 07 第 11 題解鎖
   ========================================================= */
function unlockSequence() {
  if (ST.locked) return;
  ST.unlocked = true;
  ST.locked = true;
  ST.scene = "unlock";
  const cards = $$(".qcard");
  gsap.killTweensOf(cards);
  const targets = cards.map(c => { const p = centerOf(c); return { dx: 960 - p.x, dy: 540 - p.y }; });
  const tl = gsap.timeline();
  tl.to(cards, { autoAlpha: 0.55, duration: 0.3 })
    .to(".progress, .mn-title", { autoAlpha: 0, duration: 0.3 }, "<")
    .to({}, { duration: 0.8 })
    .call(() => { letterbox(true); sfx("glitch"); sfx("rumble"); });
  [5, 12, 24].forEach(a => {
    tl.to(cards, { x: () => R(-a, a), y: () => R(-a, a), rotation: () => R(-a / 3, a / 3), duration: 0.05, repeat: 9, repeatRefresh: true, ease: "none" });
  });
  tl.to(cards, { x: (i) => targets[i].dx, y: (i) => targets[i].dy, scale: 0.1, rotation: 720, duration: 0.5, ease: "power4.in", onStart: () => sfx("zip") })
    .to({}, { duration: 0.3 })
    .call(() => {
      flash(1);
      shake(60);
      sfx("boom");
      burst(960, 540, 60, 1.6);
      confetti(36);
      const cols = [C.coral, C.sky, C.yellow, C.coral, C.sky, C.yellow, C.coral, C.sky, C.yellow];
      const flick = gsap.timeline();
      cols.forEach(c => flick.call(() => { setBg(c); sfx("tap", 0.5); }).to({}, { duration: 0.08 }));
      flick.call(() => setBg(C.navy));
      $$(".qcard").forEach(c => c.remove());
    })
    .to({}, { duration: 0.9 })
    .call(() => { clearScene(); unlockScene(); });
}

function unlockScene() {
  ST.locked = false;
  sceneEl.className = "dark";
  setBg(C.navy);
  ambient(10, { colors: [C.coral, C.sky, C.yellow] });
  const l1 = el("div", "abs ul-line ul-1", esc(UNLOCK.lines[0]), sceneEl);
  const l2 = el("div", "abs ul-line ul-2", esc(UNLOCK.lines[1]), sceneEl);
  const c1 = split(l1), c2 = split(l2);
  const tl = A(gsap.timeline());
  tl.call(() => sfx("slam", 0.8), [], 0.35)
    .add(slam(c1, { stagger: 0.08 }), 0)
    .call(() => { shake(30); burst(960, 330, 30); })
    .add(slam(c2, { stagger: 0.06 }), "+=0.2")
    .call(() => shake(20))
    .call(() => {
      const s = sticker(UNLOCK.tag, 960, 680, { parent: sceneEl, stay: true, rot: -6 });
      s.style.fontSize = "66px";
      s.style.color = "#fff";
      s.style.setProperty("--g-fill", "linear-gradient(155deg, rgba(255,150,140,.9), rgba(255,95,90,.62))");
      shake(16);
      wait(0.5, () => wiggle(s, -2, 2.2));
    }, [], "+=0.3")
    .call(() => button("開始倒數", 960, 875, () => countdown([l1, l2]), { cls: "yellow" }), [], "+=0.5");
}

function countdown(old) {
  $$(".sticker, .btn", sceneEl).forEach(e => gsap.to(e, { autoAlpha: 0, scale: 0.5, duration: 0.25 }));
  gsap.to(old, { autoAlpha: 0, y: -80, duration: 0.35, stagger: 0.08, onStart: () => sfx("swish") });
  const label = el("div", "abs cd-label", phraseHTML(UNLOCK.countdownLabel), sceneEl);
  /* 給觀眾 6.7 秒：大數字從 6.7 倒數到 0.0，每過一整秒跳一下 */
  const SEC = 6.7;
  const num = el("div", "abs countdown", SEC.toFixed(1), sceneEl);
  const o = { v: SEC };
  let last = Math.ceil(SEC);
  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(popIn(label))
    .add(slam(num), "-=0.2")
    .call(() => { shake(20); sfx("slam", 0.7); })
    .to(o, {
      v: 0, duration: SEC, ease: "none",
      onUpdate: () => {
        num.textContent = o.v.toFixed(1);
        const whole = Math.ceil(o.v);
        if (whole !== last) {
          last = whole;
          gsap.fromTo(num, { scale: 1.25 }, { scale: 1, duration: 0.4, ease: "back.out(3)" });
          sfx(whole <= 2 ? "tickHi" : "tick");
          if (whole <= 2) gsap.set(num, { color: C.coral });
        }
      }
    })
    .call(() => {
      num.textContent = "時間到！";
      num.style.fontSize = "260px";
      gsap.set(num, { color: C.yellow });
      shake(40);
      sfx("slam");
      sfx("fanfare", 0.8);
      burst(960, 500, 40);
    })
    .add(slam(num))
    .to([label, num], { autoAlpha: 0, y: -100, duration: 0.35, delay: 0.9 })
    .call(fakeGuesses);
}

function fakeGuesses() {
  const tl = A(gsap.timeline());
  /* 亂猜的答案用對話泡泡，像台下觀眾在喊 */
  UNLOCK.fakes.forEach((txt, i) => {
    const f = el("div", "abs fake", `<span class="fake-b${i % 2 ? " r" : ""}">${phraseHTML(txt)}</span>`, sceneEl);
    animate67(f);
    const x = el("div", "abs xmark", "<i style=\"transform:rotate(45deg)\"></i><i style=\"transform:rotate(-45deg)\"></i>", sceneEl);
    gsap.set([f, x], { autoAlpha: 0 });
    tl.add(popIn(f))
      .fromTo(x, { autoAlpha: 0, scale: 3, rotation: -40 }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.28, ease: "power4.in" }, "+=0.9")
      .call(() => { shake(28); sfx("stamp"); if (i === UNLOCK.fakes.length - 1) sfx("fail"); })
      .to(f, { autoAlpha: 0.35, duration: 0.2 })
      .to([f, x], { x: i % 2 ? 1600 : -1600, rotation: i % 2 ? 30 : -30, duration: 0.4, ease: "power3.in", delay: 0.6, onStart: () => sfx("swish") });
  });
  const rv = el("div", "abs fake", `正確答案是${"<span class=\"dotc\">·</span>".repeat(6)}`, sceneEl);
  rv.style.color = C.yellow;
  const dots = $$(".dotc", rv);
  gsap.set([rv, ...dots], { autoAlpha: 0 });
  tl.add(popIn(rv))
    .fromTo(dots, { autoAlpha: 0, y: -50 }, { autoAlpha: 1, y: 0, duration: 0.25, ease: "back.out(4)", stagger: { each: 0.3, onStart: () => sfx("blip") } })
    .call(() => button("公布答案！", 960, 840, () => go(sceneQ11, "D"), { cls: "yellow" }));
}

/* =========================================================
   SCENE 08 第 11 題（史詩級）
   ========================================================= */
function sceneQ11() {
  ST.scene = "q11";
  sceneEl.className = "dark";
  setBg(C.navy);
  letterbox(true);
  const stars = [];
  for (let i = 0; i < (FX.low ? 10 : 20); i++) {
    const s = makeShape(R(["star", "star4"]), R(36, 90, 1), C.yellow, decoEl);
    gsap.set(s, { x: R(20, 1860), y: R(120, 900), rotation: R(-30, 30), autoAlpha: 0.4, scale: 0.6 });
    stars.push(s);
    if (!FX.low) A(gsap.to(s, { autoAlpha: R(0.6, 1), scale: R(0.8, 1.2), duration: R(0.8, 2), ease: "sine.inOut", yoyo: true, repeat: -1, delay: R(0, 2) }));
  }
  const qt = el("div", "qtext", esc(Q11.q), sceneEl);
  const chars = split(qt);
  centerText(qt);
  gsap.set(chars, { autoAlpha: 0 });
  const tl = A(gsap.timeline({ delay: 1 }));
  chars.forEach((c, i) => {
    tl.fromTo(c, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" }, i * 0.12);
    if (!/[，。？「」、]/.test(c.textContent)) tl.call(sfx, ["type", 0.8], i * 0.12);
    if (c.textContent === "穩") {
      tl.to(c, { scale: 1.9, color: C.yellow, duration: 0.25, ease: "back.out(3)" }, i * 0.12 + 0.1)
        .to(c, { scale: 1.15, duration: 0.6, ease: "elastic.out(1,0.4)" }, ">")
        .call(() => { const p = centerOf(c); burst(p.x, p.y, 18, 0.7); sfx("pop"); }, [], i * 0.12 + 0.3);
    }
  });
  tl.call(() => button("學長說了什麼？", 960, 885, () => showAnswer(Q11, qt, true, {
    speed: 0.11,
    beforeShow: () => letterbox(false),
    onDone: (panel, view) => golden(stars, view)
  }), { cls: "yellow" }), [], "+=0.5");
}

function golden(stars, view) {
  sfx("sparkle");
  A(gsap.to(view, { autoAlpha: 0.25, duration: 0.6 }));
  const g = el("div", "golden", `${Q11.golden.map(l => `<div class="golden-line">${esc(l)}</div>`).join("")}<svg viewBox="0 0 1300 80"><path d="M10,40 C120,0 220,0 330,40 S540,80 650,40 S860,0 970,40 S1180,80 1290,40" fill="none" stroke="${C.coral}" stroke-width="16" stroke-linecap="round"/></svg>`, sceneEl);
  const lines = $$(".golden-line", g);
  const chars = lines.flatMap(l => split(l));
  const path = $("path", g);
  gsap.set(path, { drawSVG: "0%" });
  const tl = A(gsap.timeline());
  tl.from(g, { autoAlpha: 0, duration: 0.6 })
    .add(popIn(chars, { stagger: 0.06, duration: 0.5 }))
    .to(path, { drawSVG: "100%", duration: 0.9, ease: "power2.inOut", onStart: () => sfx("draw") })
    .call(() => { shake(18); sfx("fanfare", 0.7); confetti(24); })
    .to(stars, { autoAlpha: 1, scale: 1.6, duration: 0.6, stagger: 0.02, ease: "back.out(3)" }, "<")
    /* 金句四周冒出閃閃的星星（放在金句的深色底上面，不會被蓋住） */
    .call(() => {
      [[250, 250], [1670, 270], [170, 720], [1750, 700], [500, 110], [1430, 120], [430, 900], [1500, 900]].forEach(([x, y], k) => {
        const s = makeShape(k % 2 ? "star4" : "star", R(70, 120, 1), k % 3 ? C.yellow : C.coral, g);
        gsap.set(s, { x: x - 50, y: y - 50, scale: 0, rotation: R(-30, 30) });
        A(gsap.to(s, { scale: 1, duration: 0.5, ease: "back.out(3)", delay: k * 0.07 }));
        A(gsap.to(s, { rotation: "+=35", scale: 0.75, duration: R(0.9, 1.5), ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.6 + k * 0.07 }));
      });
    }, [], "<")
    .call(() => {
      const b = button(`結束了<span class="q">？</span>`, 960, 975, () => go(sceneThanks, "D"), { cls: "small", z: 40 });
      wiggle($(".q", b), 18, 1);
    }, [], "+=0.6");
}

/* =========================================================
   SCENE 09 結尾：謝謝、片尾名單、NG、彩蛋
   ========================================================= */
function sceneThanks() {
  ST.scene = "thanks";
  letterbox(false);
  setBg(C.cream);
  ambient(16);
  const t = el("div", "abs title thanks", ENDING.thanks.map(l => `<div>${esc(l)}</div>`).join(""), sceneEl);
  t.style.top = "300px";
  const chars = $$("div", t).flatMap(d => split(d));
  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(slam(chars, { stagger: 0.08 }))
    .call(() => { shake(30); sfx("slam"); sfx("sparkle"); confetti(36); })
    /* 落地後字慢慢地一波一波晃，像在跟大家揮手 */
    .call(() => A(gsap.to(chars, { y: -22, duration: 0.55, ease: "sine.inOut", stagger: { each: 0.07, repeat: -1, yoyo: true } })), [], "+=0.4")
    .call(() => confetti(30), [], "+=1.1")
    .call(() => button("真的嗎？👀", 1640, 985, () => go(sceneCredits, "B"), { cls: "small sky" }), [], "-=0.5");
}

function sceneCredits() {
  ST.scene = "credits";
  sceneEl.className = "dark";
  setBg(C.navy);
  letterbox(true);
  const cr = el("div", "credits", `<div class="title" style="font-size:110px;margin-bottom:60px">片尾名單</div>` + ENDING.credits.map(c => {
    if (c.gap) return `<div class="cr-gap"></div>`;
    if (c.h) return `<div class="cr-h">${esc(c.h)}</div>`;
    return `<div class="cr-n">${mark67(c.n)}</div>` + (c.s ? `<div class="cr-s">${mark67(c.s)}</div>` : "");
  }).join(""), sceneEl);
  animate67(cr);
  /* 背景一閃一閃的小星星 */
  for (let i = 0; i < (FX.low ? 8 : 18); i++) {
    const s = makeShape(R(["star", "star4"]), R(30, 70, 1), R([C.yellow, C.coral, C.sky]), decoEl);
    gsap.set(s, { x: R([R(40, 420), R(1460, 1840)]), y: R(130, 900), rotation: R(-30, 30), autoAlpha: 0, scale: 0.6 });
    A(gsap.to(s, { autoAlpha: R(0.5, 1), scale: R(0.8, 1.1), duration: R(0.9, 1.8), ease: "sine.inOut", yoyo: true, repeat: -1, delay: R(0, 2) }));
  }
  const h = cr.offsetHeight;
  sfx("chime");
  const roll = A(gsap.fromTo(cr, { y: 1080 }, {
    y: -h, duration: (1080 + h) / 150, ease: "none",
    onComplete: () => { ST.skip = null; go(sceneNG, "C"); }
  }));
  ST.skip = () => { roll.timeScale(roll.timeScale() > 1 ? 1 : 5); };
}

function sceneNG() {
  ST.scene = "ng";
  letterbox(false);
  setBg(C.cream);
  ambient(10);
  const title = el("div", "abs title ng-title", "NG 花絮", sceneEl);
  A(slam(split(title), { stagger: 0.1 }));
  const photoCols = [C.sky, C.coral, C.yellow];
  let prev = null, prevCap = null;

  const show = (i) => {
    if (prev) {
      const p = prev, c = prevCap;
      sfx("swish");
      A(gsap.to(p, { x: -1500, rotation: -50, duration: 0.5, ease: "power3.in", onComplete: () => p.remove() }));
      A(gsap.to(c, { autoAlpha: 0, duration: 0.3, onComplete: () => c.remove() }));
    }
    const ng = ENDING.ng[i];
    const pol = el("div", "polaroid", `<div class="photo"><div class="face">${ng.emoji}</div></div><div class="take">NG #${i + 1}</div>`, sceneEl);
    const photo = $(".photo", pol);
    photo.style.setProperty("--tint", photoCols[i]);
    for (let k = 0; k < 5; k++) {
      const s = makeShape(R(["circle", "tri", "star", "squiggle", "half"]), R(80, 150, 1), R(PALETTE.filter(c => c !== photoCols[i])), photo);
      gsap.set(s, { x: R(-20, 440), y: R(-20, 380), rotation: R(-40, 40) });
    }
    /* 學長說的話放在對話泡泡裡，泡泡尾巴指向拍立得 */
    const cap = el("div", "ng-cap", null, sceneEl);
    gsap.set(cap, { autoAlpha: 0 });
    const replacing = !!prev;
    prev = pol; prevCap = cap;
    A(gsap.timeline({ delay: replacing ? 0.2 : 0 })
      .fromTo(pol, { x: 1600, y: -300, rotation: 50 }, { x: 0, y: 0, rotation: [-4, 3, -2][i], duration: 0.7, ease: "back.out(1.4)", onStart: () => sfx("whoosh", 0.6) })
      .call(() => { shake(16); sfx("stamp"); })
      .fromTo($(".face", pol), { scale: 0 }, { scale: 1, duration: 0.5, ease: "back.out(3)", onStart: () => sfx("pop") })
      .fromTo(cap, { autoAlpha: 0, scale: 0.3, rotation: -6, transformOrigin: "0% 50%" }, { autoAlpha: 1, scale: 1, rotation: 0, duration: 0.45, ease: "back.out(2.2)", onStart: () => sfx("blip") }, "-=0.25")
      .call(() => {
        const typer = typewriter(cap, ng.text, { speed: 0.07 });
        ST.typer = typer;
        typer.onDone = () => {
          ST.typer = null;
          if (i < ENDING.ng.length - 1) wait(1.4, () => show(i + 1));
          else wait(0.6, () => button("還有嗎？", 1640, 985, () => go(sceneFinale, "E"), { cls: "small yellow" }));
        };
        typer.play();
      }));
  };
  wait(0.8, () => show(0));
}

function sceneFinale() {
  ST.scene = "finale";
  sceneEl.className = "dark";
  setBg(C.navy);
  letterbox(true);
  const F = ENDING.finale;
  const w = el("div", "abs fin-wait", esc(F.wait), sceneEl);
  const ask = el("div", "abs fin-line", esc(F.ask), sceneEl);
  const ans = el("div", "abs fin-line fin-answer", esc(F.answer), sceneEl);
  const f67 = el("div", "abs fin67", mark67("67"), sceneEl);
  const askChars = split(ask);
  const ansChars = split(ans);
  gsap.set([w, f67, ...askChars, ...ansChars], { autoAlpha: 0 });

  const tl = A(gsap.timeline({ delay: 2 }));
  tl.fromTo(w, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.8, onStart: () => sfx("chime", 0.8) })
    .fromTo(askChars, { autoAlpha: 0, y: 40, scale: 0.5 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(2)", stagger: { each: 0.14, onStart: () => sfx("tap") } }, "+=0.6")
    .call(() => {
      const a = rectOf(askChars[0]), b = rectOf(askChars[askChars.length - 1]);
      const svg = el("div", "abs", `<svg viewBox="0 0 1000 60" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible"><path d="M0,34 C250,20 600,44 1000,26" fill="none" stroke="${C.coral}" stroke-width="22" stroke-linecap="round"/></svg>`, sceneEl);
      Object.assign(svg.style, { left: a.x - 30 + "px", top: a.y + a.h * 0.38 + "px", width: (b.x + b.w - a.x + 60) + "px", height: "60px", zIndex: 3 });
      const p = $("path", svg);
      A(gsap.timeline()
        .fromTo(p, { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.45, ease: "power2.in", onStart: () => sfx("draw") })
        .call(() => { shake(26); sfx("thud"); })
        .to(askChars, { y: 700, rotation: () => R(-120, 120), autoAlpha: 0, duration: 0.8, ease: "power2.in", stagger: 0.04, onStart: () => sfx("drop") }, "+=0.5")
        .to([svg, w], { autoAlpha: 0, duration: 0.4 }, "<")
        .add(slam(ansChars, { stagger: 0.12 }), "+=0.3")
        .call(() => { shake(34); sfx("slam"); sfx("sparkle"); confetti(30); flash(0.5); })
        .fromTo(f67, { autoAlpha: 0, scale: 0 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: "back.out(3)", onStart: () => sfx("pop") }, "+=0.8")
        .call(() => animate67(f67))
        .to(f67, { scaleY: 0.1, duration: 0.1, yoyo: true, repeat: 1, onStart: () => sfx("blip") }, "+=3")
        .to(f67, { scale: 0, rotation: 360, autoAlpha: 0, duration: 0.6, ease: "back.in(2)", onStart: () => sfx("zip", 0.7) }, "+=0.8")
        /* 最後一個畫面停著也不會死掉：星星慢慢亮起來、字輕輕飄（不會一直出聲） */
        .call(() => finaleLinger(ansChars), [], "+=0.4"));
    }, [], "+=1.2");
}

function finaleLinger(chars) {
  sfx("chime", 0.6);
  const n = FX.low ? 10 : 22;
  for (let i = 0; i < n; i++) {
    const s = makeShape(R(["star", "star4"]), R(34, 80, 1), R([C.yellow, C.yellow, C.coral, C.sky]), decoEl);
    gsap.set(s, { x: R(40, 1830), y: i % 2 ? R(150, 330) : R(700, 880), rotation: R(-30, 30), scale: 0, autoAlpha: 1 });
    A(gsap.to(s, { scale: R(0.7, 1.1), duration: 0.6, ease: "back.out(3)", delay: i * 0.09 }));
    A(gsap.to(s, { autoAlpha: 0.35, rotation: "+=25", duration: R(1.2, 2.2), ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.8 + R(0, 1.5) }));
  }
  A(gsap.to(chars, { y: -16, duration: 1.4, ease: "sine.inOut", stagger: { each: 0.12, repeat: -1, yoyo: true } }));
}

/* =========================================================
   控制：鍵盤、全螢幕、游標
   ========================================================= */
/* 「下一步」：空白鍵、簡報筆、手機控制面板的「下一步」都是這個 */
function nextStep() {
  if (ST.typer && !ST.typer.done) { ST.typer.skip(); return; }
  if (ST.skip) { ST.skip(); return; }
  if (ST.primary && !ST.locked) { ST.primary(); return; }
  /* 選單畫面沒有按鈕：用簡報筆翻頁就直接開「下一題還沒看過的」 */
  if (ST.scene === "menu" && !ST.locked) {
    const next = QUESTIONS.find(q => !ST.seen.has(q.id));
    if (next) openQuestion(next.id);
  }
}

let rTimer = null, reloading = false;
/* 播放中不小心重新整理（F5、簡報筆的放映鍵、手機下拉）會先跳出確認視窗，不會直接回到開頭 */
addEventListener("beforeunload", (e) => {
  if (reloading || ST.scene === "play") return;
  e.preventDefault();
  e.returnValue = "";
});
addEventListener("keydown", (e) => {
  const k = e.key;
  if (k === "F5") {
    e.preventDefault();
    toast("要從頭重播請按住 R 兩秒");
    return;
  }
  if (k === "f" || k === "F") {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
    return;
  }
  if (k === "m" || k === "M") { SFX.on = !SFX.on; if (!SFX.on) SFX.muteAll(); toast(SFX.on ? "音效：開" : "音效：關（靜音）"); return; }
  if (k === "l" || k === "L") { setLow(!FX.low); toast(FX.low ? "低效能模式：開" : "低效能模式：關"); return; }
  if (k === "r" || k === "R") {
    if (!rTimer) { rTimer = setTimeout(() => { reloading = true; location.reload(); }, 2000); toast("繼續按住 R 會從頭重播"); }
    return;
  }
  if ([" ", "ArrowRight", "Enter", "PageDown"].includes(k)) {
    e.preventDefault();
    if (e.repeat) return;
    nextStep();
    return;
  }
  if (ST.scene === "menu" && /^[0-9]$/.test(k)) { openQuestion(k === "0" ? 10 : +k); return; }
  if (k === "Escape" && ST.menuReached && (ST.scene === "question") && !ST.locked && !ST.unlocked) go(sceneMenu, "A");
});
addEventListener("keyup", (e) => {
  if ((e.key === "r" || e.key === "R") && rTimer) { clearTimeout(rTimer); rTimer = null; }
});

let cursorTimer = null;
addEventListener("mousemove", () => {
  document.body.classList.remove("nocursor");
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => document.body.classList.add("nocursor"), 3000);
});

/* 開演 */
scenePlay();
