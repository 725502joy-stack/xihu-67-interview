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

const SAVE_KEY = "xihu67-progress", SAVE_TTL = 3 * 3600e3;
function saveProgress() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ seen: [...ST.seen], inter: ST.intermission, unlocked: ST.unlocked, t: Date.now() })); } catch (e) {}
}
function clearProgress() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (p && Date.now() - p.t < SAVE_TTL && (p.seen.length || p.unlocked)) return p;
  } catch (e) {}
  return null;
}

function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  FX.scale = s;
  stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
}
addEventListener("resize", fit);
fit();

function clearScene() {
  FX.leave.splice(0).forEach(f => { try { f(); } catch (e) {} });
  FX.anims.forEach(a => a.kill());
  FX.anims = [];
  gsap.killTweensOf($$("#scene *, #deco *"));
  sceneEl.innerHTML = "";
  decoEl.innerHTML = "";
  sceneEl.className = "";
  $$(".sticker, #fxLayer > :not(.pt):not(.cf)").forEach(e => { gsap.killTweensOf(e); e.remove(); });
  ST.primary = null;
  ST.skip = null;
  ST.typer = null;
  ST.resume = null;
  ST.parts = {};
}

function go(fn, type, from) {
  if (ST.locked || FX.warming) return;
  ST.locked = true;
  ST.primary = null;
  let built = false;
  const mid = () => { built = true; clearScene(); fn(); };
  if (!type) { mid(); ST.locked = false; return; }
  const t = FX.reduced ? "F" : type;
  if (!TRANS[t].quiet) sfx("whoosh", 0.8);
  let tl;
  try { tl = TRANS[t](mid, from); }
  catch (e) {
    console.error(e);
    transEl.innerHTML = "";
    tl = TRANS.E(mid);
  }
  tl.eventCallback("onComplete", () => { ST.locked = false; });
  return tl;
}

function glint(b) {
  const g = $(".glint", b);
  return g ? gsap.fromTo(g, { xPercent: 0 }, { xPercent: 420, duration: 0.9, ease: "inOut" }) : null;
}
const ATTN = [
  (b) => glint(b),
  (b) => gsap.timeline().to(b, { scale: 1.045, duration: 0.24, ease: "out" }).to(b, { scale: 1, ...SPRING.springBouncy }),
  (b) => glint(b),
  (b) => gsap.timeline().to(b, { y: b._y - 12, duration: 0.24, ease: "out" }).to(b, { y: b._y, ...SPRING.springBouncy })
];
function attention(b, k = 0) {
  if (!b.isConnected || b._used) return;
  if (!FX.reduced && !b._hover) { const a = ATTN[k % ATTN.length](b); if (a) A(a); }
  wait(R(5, 7.5), () => attention(b, k + 1));
}
function btnOn(bg = FX.bg) { return bg === C.yellow ? "sky" : ""; }

function avatarHTML() { return PROFILE.avatar.split("\n").map(esc).join("<br>"); }

function button(html, x, y, onClick, opts = {}) {
  const next = / ?▶$/.test(html) || opts.next;
  const label = html.replace(/ ?▶$/, "");
  const b = el("button", "btn " + (opts.cls || "") + (next ? " has-ico" : ""),
    `<span class="btn-label">${label}</span>${next ? ICON.chevron : ""}<i class="glint"></i>`, sceneEl);
  b.type = "button";
  gsap.set(b, { x, y, xPercent: -50, yPercent: -50 });
  b._y = y;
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
  b.addEventListener("pointerdown", () => {
    if (!ST.locked && !b._used) gsap.to(b, { scale: 0.96, duration: 0.1, ease: "out", overwrite: "auto" });
  });
  const release = () => { if (!b._used) gsap.to(b, { scale: b._hover ? 1.05 : 1, ...SPRING.springPop, overwrite: "auto" }); };
  b.addEventListener("pointerup", release);
  b.addEventListener("pointercancel", release);
  if (FINE) {
    b.addEventListener("pointerenter", () => {
      if (b._used || ST.locked) return;
      b._hover = true;
      sfx("hover");
      gsap.to(b, { scale: 1.05, ...SPRING.spring, overwrite: "auto" });
      glint(b);
    });
    b.addEventListener("pointerleave", () => {
      b._hover = false;
      if (!b._used) gsap.to(b, { scale: 1, ...SPRING.spring, overwrite: "auto" });
    });
  }
  A(popIn(b, { delay: opts.delay || 0 }));
  wait((opts.delay || 0) + 3, () => attention(b));
  if (opts.primary !== false) ST.primary = fire;
  return b;
}

function zwsp(text) { return phrases(text).join("​"); }
function split(target) {
  const st = SplitText.create(target, {
    type: "words,chars", charsClass: "sc", wordsClass: "sw",
    prepareText: (t) => zwsp(t),
    wordDelimiter: { delimiter: /​/, replaceWith: "" }
  });
  fitPhrases(target, st.words);
  squeezePunct(st.chars);
  return st.chars;
}
const PUNCT = "，。、！？：；「」『』（）";
function squeezePunct(chars) {
  for (let i = 0; i < chars.length - 1; i++) {
    const a = chars[i].textContent, b = chars[i + 1].textContent;
    if (!PUNCT.includes(a) || !PUNCT.includes(b)) continue;
    const cs = getComputedStyle(chars[i]);
    const fs = parseFloat(cs.fontSize);
    _ink.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const ma = _ink.measureText(a), mb = _ink.measureText(b);
    const gap = (ma.width - ma.actualBoundingBoxRight + (parseFloat(cs.letterSpacing) || 0)) - mb.actualBoundingBoxLeft;
    const extra = gap - fs * 0.34;
    if (extra > fs * 0.1) chars[i].style.marginRight = -Math.round(extra) + "px";
  }
  for (let i = 0; i < chars.length - 1; i++) {
    if (!chars[i].style.marginRight) continue;
    const a = chars[i].getBoundingClientRect(), b = chars[i + 1].getBoundingClientRect();
    if (Math.abs(a.top - b.top) > a.height / 2) chars[i].style.marginRight = "";
  }
}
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
const _ink = document.createElement("canvas").getContext("2d");
function inkShift(cs, first, last) {
  _ink.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const f = _ink.measureText(first), l = _ink.measureText(last);
  const lead = -f.actualBoundingBoxLeft;
  const trail = l.width - l.actualBoundingBoxRight + (parseFloat(cs.letterSpacing) || 0);
  const dx = Math.round((trail - lead) / 2);
  return Math.abs(dx) >= 2 ? dx : 0;
}
function optical(...nodes) {
  nodes.flat().forEach(node => {
    const txt = Array.from(node.textContent.replace(/\s+$/, "").replace(/^\s+/, ""));
    if (!txt.length) return;
    const dx = inkShift(getComputedStyle(node), txt[0], txt[txt.length - 1]);
    node.style.translate = dx ? `${dx}px 0` : "";
  });
}
function opticalRel(...nodes) {
  nodes.flat().forEach(node => {
    const txt = Array.from(node.textContent.trim());
    if (!txt.length) return;
    const dx = inkShift(getComputedStyle(node), txt[0], txt[txt.length - 1]);
    node.style.position = "relative";
    node.style.left = dx ? dx + "px" : "";
  });
}
function opticalLines(chars) {
  const rows = [];
  let y0 = null;
  chars.forEach(c => {
    const r = c.getBoundingClientRect();
    if (y0 === null || Math.abs(r.top - y0) > r.height / 2) { rows.push([]); y0 = r.top; }
    rows[rows.length - 1].push(c);
  });
  rows.forEach(row => {
    const dx = inkShift(getComputedStyle(row[0]), row[0].textContent, row[row.length - 1].textContent);
    row.forEach(c => { c.style.left = dx ? dx + "px" : ""; });
  });
}

function dropIn(tl, target, at, from = -460) {
  if (FX.reduced) return tl.fromTo(target, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "out" }, at);
  return tl.fromTo(target, { autoAlpha: 1, y: from, rotation: -18 }, { y: 0, rotation: 0, duration: 0.46, ease: "power2.in", onStart: () => sfx("drop", 0.7) }, at)
    .to(target, { scaleY: 0.8, scaleX: 1.15, transformOrigin: "50% 100%", duration: 0.07, ease: "out" }, ">")
    .to(target, { scaleY: 1, scaleX: 1, ...SPRING.springBouncy }, ">");
}

const fakeEl = $("#fake-intro");
function fakeClear() {
  if (BGM.cur && BGM.cur.k === "bling") bgm(null, { out: 0.5 });
  gsap.killTweensOf($$("#fake-intro *"));
  fakeEl.innerHTML = "";
  fakeEl.hidden = true;
  fakeEl.onclick = null;
}
const DVD_LOGO = `<svg viewBox="0 0 640 300" width="400" height="188" fill="currentColor">
  <defs><mask id="dvdHole"><rect width="640" height="300" fill="#fff"/><text x="320" y="270" text-anchor="middle" font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-size="54" letter-spacing="16" fill="#000">VIDEO</text></mask></defs>
  <text x="320" y="186" text-anchor="middle" font-family="Arial Black, Arial, Helvetica, sans-serif" font-weight="900" font-style="italic" font-size="210" textLength="580" lengthAdjust="spacingAndGlyphs">DVD</text>
  <ellipse cx="320" cy="252" rx="306" ry="44" mask="url(#dvdHole)"/>
</svg>`;

function scenePlay() {
  ST.scene = "play";
  bgm(null, { out: 0.5 });
  setBg(C.cream);
  fakeClear();
  BGM.prep("bling");
  fakeEl.hidden = false;
  onLeave(fakeClear);
  const scr = el("div", "fi-screen fi-play", `
    <div class="fi-bg"></div>
    <div class="fi-hello">（請按下面的按鈕開始播放）</div>
    <button class="fi-btn fi-play-btn" type="button">▶ 播放</button>
    <div class="fi-hint">［F］全螢幕　［空白鍵］下一步　［M］音效　［V］音量測試${FX.reduced ? "　［A］完整動畫" : ""}</div>
    <button class="fi-btn fi-sc" type="button">🔊 音量測試／EQ</button>`, fakeEl);
  const btn = $(".fi-play-btn", scr);
  $(".fi-sc", scr).addEventListener("click", (e) => { e.stopPropagation(); SFX.prime(); sfx("pptClick"); soundCheck(true); });
  const dvdCall = wait(67, dvd);

  const saved = loadProgress();
  const resume = (p) => {
    if (ST.locked) return;
    ST.resume = null;
    SFX.prime();
    sfx("pptClick");
    dvdCall.kill();
    fakeClear();
    Object.assign(ST, { seen: new Set(p.seen), intermission: !!p.inter, unlocked: !!p.unlocked, menuShown: true, menuReached: true });
    const c = { x: 960, y: 900 };
    if (p.unlocked) go(() => { ST.scene = "unlock"; letterbox(true); unlockScene(); }, "implode", c);
    else go(sceneMenu, "implode", c);
  };
  if (saved) {
    const where = saved.unlocked ? "第 11 題" : `已看 ${saved.seen.length} 題`;
    const resumeBtn = el("button", "fi-btn fi-resume", `← 從上次的地方繼續（${where}）`, scr);
    resumeBtn.type = "button";
    resumeBtn.addEventListener("click", (e) => { e.stopPropagation(); resume(saved); });
    ST.resume = () => resume(saved);
  }

  const start = () => {
    if (ST.locked) return;
    ST.locked = true;
    SFX.prime();
    sfx("pptClick");
    ST.primary = null;
    ST.resume = null;
    dvdCall.kill();
    btn.classList.add("down");
    wait(0.25, fakeIntro);
  };
  btn.addEventListener("click", (e) => { e.stopPropagation(); start(); });
  ST.primary = start;
}

const DVD_COLS = ["#FF00CC", "#00FFFF", "#FFFF00", "#00FF00", "#FF6600", "#3366FF", "#FF0000", "#FFFFFF"];
function dvd() {
  if ($(".fi-dvd")) return;
  const host = $(".fi-play") || fakeEl;
  fakeEl.hidden = false;
  const d = el("div", "fi-dvd", DVD_LOGO, host);
  const w = 400, h = 188;
  let ci = 0;
  d.style.color = DVD_COLS[0];
  const recolor = () => {
    sfx("pptBoing", 0.5);
    let n;
    do n = Math.floor(Math.random() * DVD_COLS.length); while (n === ci);
    ci = n;
    d.style.color = DVD_COLS[ci];
  };
  A(gsap.fromTo(d, { x: 0 }, { x: 1920 - w, duration: 5.3, ease: "none", repeat: -1, yoyo: true, onRepeat: recolor }));
  A(gsap.fromTo(d, { y: 0 }, { y: 1080 - h, duration: 3.7, ease: "none", repeat: -1, yoyo: true, onRepeat: recolor }));
}

function fakeIntro() {
  ST.scene = "fake";
  ST.locked = true;
  fakeEl.innerHTML = "";
  fakeEl.hidden = false;
  bgm("bling", { at: 0, vol: BGM_VOL.fake, fade: 0.3 });
  const WORDART = "高中生活超充實！".split("").map((c, i) => `<i style="color:${["#FF0000", "#FF8800", "#FFFF00", "#00CC00", "#00FFFF", "#0000FF", "#CC00FF", "#FF00CC"][i % 8]}">${c}</i>`).join("");
  const scr = el("div", "fi-screen", `
    <div class="fi-bg"></div>
    <div class="fi-slide fi-s1">
      <div class="fi-title fi-t1">溪湖高中 輔導課生涯訪談報告</div>
      <div class="fi-sub">報告人：（就我們五個）</div>
      <div class="fi-box">大家好，今天我們要介紹的是阿呈學長</div>
      <div class="fi-date">報告日期：115 年 12 月</div>
      <img class="fi-meme fi-m1" src="assets/memes/harold.jpg" alt="" draggable="false">
      <div class="fi-pg">1 / 87</div>
    </div>
    <div class="fi-slide fi-s2">
      <div class="fi-title fi-t2">目錄</div>
      <ol class="fi-list fi-toc">
        <li>訪談基本資料</li>
        <li>學長的高中生活</li>
        <li>學長的未來規劃</li>
        <li>訪談內容重點</li>
      </ol>
      <img class="fi-meme fi-m2" src="assets/memes/rollsafe.jpg" alt="" draggable="false">
      <div class="fi-pg">2 / 87</div>
    </div>
    <div class="fi-slide fi-s3">
      <div class="fi-title fi-t2">一、訪談基本資料</div>
      <ul class="fi-list">
        <li>訪談對象：溪湖高中 阿呈學長</li>
        <li><u class="fi-typo">訪淡</u>主題：高中生活與未來規劃</li>
        <li>簡報<u class="fi-typo">製做</u>：用心<u class="fi-typo">製做</u></li>
      </ul>
      <img class="fi-meme fi-m3" src="assets/memes/monkey.jpg" alt="" draggable="false">
      <div class="fi-pg">3 / 87</div>
    </div>
    <div class="fi-slide fi-s4">
      <div class="fi-title fi-t2">二、學長的高中生活</div>
      <ul class="fi-list">
        <li>上課：很認真</li>
        <li>社團：有參加</li>
        <li>考試：有考</li>
      </ul>
      <div class="fi-wordart">${WORDART}</div>
      <img class="fi-meme fi-m4" src="assets/memes/thisisfine.jpg" alt="" draggable="false">
      <div class="fi-pg">4 / 87</div>
    </div>
    <div class="fi-slide fi-s5 fi-kai">
      <div class="fi-title fi-t2">三、學長的未來規劃</div>
      <ul class="fi-list">
        <li>繼續努力</li>
        <li class="fi-big">朝夢想前<u class="fi-typo">近</u></li>
        <li>未來一定會很好</li>
      </ul>
      <div class="fi-marquee"><span>★☆★ 感謝阿呈學長撥空接受我們的訪問 ★☆★ 請大家給學長一個愛的鼓勵 ★☆★</span></div>
      <img class="fi-meme fi-m5" src="assets/memes/pikachu.jpg" alt="" draggable="false">
      <div class="fi-pg">5 / 87</div>
    </div>
    <div class="fi-slide fi-s6">
      <div class="fi-title fi-t2">四、訪談內容重點</div>
      <ul class="fi-list fi-one"><li>學長非常優秀，讓我們獲益良多。</li></ul>
      <img class="fi-meme fi-m6" src="assets/memes/disastergirl.jpg" alt="" draggable="false">
      <div class="fi-pg">6 / 87</div>
    </div>
    <div class="fi-slide fi-s7">
      <div class="fi-qa">Q &amp; A</div>
      <div class="fi-ask">有問題嗎？<br>（沒有的話我們就下台了）</div>
      <div class="fi-thanks"><span>謝謝聆聽</span></div>
      <div class="fi-pg">7 / 87</div>
    </div>
    <button class="fi-btn fi-next" type="button" tabindex="-1">下一頁 ▶</button>`, fakeEl);
  const black = el("div", "fi-black", `<div class="fi-joke">開玩笑的啦！怎麼可能做那麼爛。</div>`, fakeEl);
  const S = (n) => $(".fi-s" + n, scr);
  const LI = (n) => $$(`.fi-s${n} li`, scr);
  const joke = $(".fi-joke", black), next = $(".fi-next", scr);
  const wordart = $(".fi-wordart", scr), marquee = $(".fi-marquee span", scr), conclusion = LI(6)[0];
  const MEME = (n) => $(".fi-m" + n, scr);
  const pop = (n) => { gsap.set(MEME(n), { autoAlpha: 1 }); sfx("pptBoing", 0.8); };

  let done = false, cur = 0, slide = null, marq = null, trans = null, hung = false;
  const finish = (skipped) => {
    if (done) return;
    done = true;
    ST.skip = null;
    ST.fakeEsc = null;
    if (slide) slide.kill();
    if (marq) marq.kill();
    bgm(null, { out: 2 });
    BGM.drop("bling");
    ST.scene = "play";
    ambient(14);
    loading();
    if (skipped) { fakeClear(); return; }
    gsap.to(black, { autoAlpha: 0, duration: 0.7, ease: "power1.inOut", onComplete: fakeClear });
  };

  gsap.set([2, 3, 4, 5, 6, 7].map(S), { autoAlpha: 0 });
  gsap.set($$(".fi-s7 > :not(.fi-pg)", scr), { autoAlpha: 0 });
  gsap.set([black, joke, wordart, conclusion, ...[1, 2, 3, 4, 5, 6].map(MEME)], { autoAlpha: 0 });
  gsap.set($$(".fi-s1 > :not(.fi-pg)", scr), { autoAlpha: 0 });
  gsap.set([2, 3, 4, 5].flatMap(LI), { autoAlpha: 0 });

  const SLIDES = {
    1: (tl) => tl.fromTo($(".fi-t1", scr), { autoAlpha: 1, x: -1920 }, { x: 0, duration: 1.1, onStart: () => sfx("pptWhoosh", 0.8) }, 0.4)
      .fromTo($(".fi-sub", scr), { autoAlpha: 1, x: 1920 }, { x: 0, duration: 0.9, onStart: () => sfx("pptWhoosh", 0.8) }, 1.9)
      .fromTo($(".fi-box", scr), { autoAlpha: 1, rotation: -360, scale: 0 }, { rotation: 0, scale: 1, duration: 1.3, onStart: () => sfx("pptBoing", 0.8) }, 3.2)
      .set($(".fi-date", scr), { autoAlpha: 1 }, 5.2).call(() => sfx("pptDing", 0.8), [], 5.2)
      .call(() => pop(1), [], 6.2),
    2: (tl) => {
      LI(2).forEach((li, i) => tl.fromTo(li, { autoAlpha: 1, x: 1300, y: -500, rotation: 720, scale: 0.2 }, { x: 0, y: 0, rotation: 0, scale: 1, duration: 0.8, onStart: () => sfx("pptLaser", 0.8) }, 0.8 + i * 1.15));
      tl.call(() => pop(2), [], 5.8);
    },
    3: (tl) => {
      LI(3).forEach((li, i) => tl.fromTo(li, { autoAlpha: 1, x: -1400 }, { x: 0, duration: 0.6, onStart: () => sfx("pptWhoosh", 0.7) }, 1 + i * 1.3));
      tl.call(() => pop(3), [], 4.9);
    },
    4: (tl) => {
      LI(4).forEach((li, i) => tl.fromTo(li, { autoAlpha: 1, y: -900 }, { y: 0, duration: 0.5, onStart: () => sfx("pptFall", 0.7) }, 1 + i * 1.2));
      tl.fromTo(wordart, { autoAlpha: 1, scale: 0, rotation: -360 }, { scale: 1, rotation: -8, duration: 1.2, onStart: () => sfx("pptApplause", 0.8) }, 4.7)
        .to(wordart, { autoAlpha: 0, duration: 0.01, repeat: 5, yoyo: true, repeatDelay: 0.25 }, 6.0)
        .call(() => pop(4), [], 7.9);
    },
    5: (tl) => {
      LI(5).forEach((li, i) => tl.set(li, { autoAlpha: 1 }, 1 + i * 1.2).call(() => sfx("pptCamera", 0.8), [], 1 + i * 1.2));
      tl.call(() => sfx("pptCash", 0.7), [], 0.1);
      tl.call(() => pop(5), [], 4.4);
      marq = A(gsap.fromTo(marquee, { x: 1920 }, { x: () => -marquee.offsetWidth, duration: 6, ease: "none", repeat: -1 }));
    },
    6: (tl) => tl.fromTo(conclusion, { autoAlpha: 1, clipPath: "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.2, onStart: () => sfx("pptWhoosh", 0.7) }, 0.8)
      .call(() => pop(6), [], 2.7),
    7: (tl) => tl.fromTo($(".fi-qa", scr), { autoAlpha: 1, y: -900 }, { y: 0, duration: 0.5, onStart: () => sfx("pptFall", 0.7) }, 0.6)
      .set($(".fi-ask", scr), { autoAlpha: 1 }, 1.8).call(() => sfx("pptCamera", 0.8), [], 1.8)
      .fromTo($(".fi-thanks", scr), { autoAlpha: 1, scale: 0, rotation: 720 }, { scale: 1, rotation: 0, duration: 1.2, onStart: () => sfx("pptApplause", 0.8) }, 3.2)
  };

  const svgMask = (w, h, rects) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' shape-rendering='crispEdges'>${rects}</svg>`)}")`;
  const rect = (x, y, w, h) => (w > 0 && h > 0 ? `<rect x='${x}' y='${y}' width='${w}' height='${h}'/>` : "");
  const mask = (e, img, size, rep) => {
    e.style.webkitMaskImage = e.style.maskImage = img;
    e.style.webkitMaskSize = e.style.maskSize = size;
    e.style.webkitMaskRepeat = e.style.maskRepeat = rep;
  };
  const DIS = gsap.utils.shuffle(Array.from({ length: 24 * 14 }, (_, i) => i));
  const TR = {
    2: { name: "百葉窗", dur: 0.9, steps: 12, snd: "pptWhoosh",
      set: (e, p) => mask(e, svgMask(1920, 108, rect(0, 0, 1920, Math.round(p * 108))), "1920px 108px", "repeat") },
    3: { name: "棋盤式", dur: 1.0, steps: 10, snd: "pptLaser",
      set: (e, p) => { const w = Math.round(p * 240);
        mask(e, svgMask(240, 240, rect(0, 0, w, 120) + rect(120, 120, Math.min(w, 120), 120) + rect(0, 120, w - 120, 120)), "240px 240px", "repeat"); } },
    4: { name: "漩渦", dur: 1.0, snd: "pptBoing",
      set: (e, p) => gsap.set(e, { rotation: 720 * (1 - p), scale: p, transformOrigin: "50% 50%" }) },
    5: { name: "溶解", dur: 1.0, steps: 14, snd: "pptCamera",
      set: (e, p) => { const k = Math.round(p * DIS.length);
        mask(e, svgMask(1920, 1120, DIS.slice(0, k).map(i => rect((i % 24) * 80, Math.floor(i / 24) * 80, 80, 80)).join("")), "1920px 1120px", "no-repeat"); } },
    6: { name: "時鐘", dur: 1.0, steps: 16, snd: "pptDing",
      set: (e, p) => mask(e, `conic-gradient(from 0deg at 50% 50%, #000 ${p * 360}deg, transparent ${p * 360}deg)`, "100% 100%", "no-repeat") },
    7: { name: "圓形", dur: 0.8, snd: "pptWhoosh",
      set: (e, p) => { e.style.clipPath = `circle(${Math.round(p * 1102)}px at 960px 540px)`; } }
  };
  const endTrans = () => {
    if (!trans) return;
    const t = trans;
    trans = null;
    t.tw.kill();
    mask(t.e, "", "", "");
    t.e.style.clipPath = "";
    gsap.set(t.e, { clearProps: "transform" });
    gsap.set(t.prev, { autoAlpha: 0 });
  };
  const show = (n, fast) => {
    endTrans();
    if (slide) slide.kill();
    if (marq) { marq.kill(); marq = null; }
    const sp = fast ? 6 : 1, e = S(n), prev = n > 1 ? S(n - 1) : null, tr = TR[n];
    gsap.set(e, { autoAlpha: 1 });
    cur = n;
    let T = 0;
    if (tr && prev) {
      T = tr.dur / sp;
      const o = { p: 0 };
      let last = -1;
      const upd = () => { if (o.p !== last) { last = o.p; tr.set(e, o.p); } };
      upd();
      sfx(tr.snd, 0.8);
      trans = { e, prev, tw: A(gsap.to(o, { p: 1, duration: T, ease: tr.steps ? `steps(${tr.steps})` : "none", onUpdate: upd, onComplete: endTrans })) };
    } else if (prev) gsap.set(prev, { autoAlpha: 0 });
    slide = A(gsap.timeline({ delay: T, defaults: { ease: "none", immediateRender: false } }));
    SLIDES[n](slide);
    if (fast) slide.timeScale(sp);
  };
  const hang = () => {
    hung = true;
    if (slide) slide.pause();
    const h = el("div", "fi-hang", `<div class="fi-hangbar">溪湖高中訪談報告.ppt - PowerPoint 簡報 (沒有回應)</div>`, fakeEl);
    h.addEventListener("click", (ev) => { ev.stopPropagation(); sfx("xpError", 0.6); });
    A(gsap.fromTo(h, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, delay: 0.9, ease: "none" }));
    wait(4.6, () => {
      if (done) return;
      h.remove();
      hung = false;
      next.classList.remove("down");
      show(5, true);
      busy = false;
    });
  };
  let busy = false;
  const advance = () => {
    if (done) return;
    if (hung) { sfx("xpError", 0.6); return; }
    if (busy) return;
    busy = true;
    next.classList.add("down");
    sfx("pptClick");
    if (cur === 4) { hang(); return; }
    if (cur < 7) {
      wait(0.12, () => { next.classList.remove("down"); show(cur + 1); busy = false; });
      return;
    }
    ST.skip = null;
    A(gsap.timeline()
      .call(() => tearScreen(scr, black), [], 0.15)
      .set(joke, { autoAlpha: 1 }, 1.15).call(() => sfx("vineBoom", 0.8), [], 1.15)
      .call(() => finish(false), [], 3.65));
  };
  next.addEventListener("click", (e) => { e.stopPropagation(); advance(); });
  ST.skip = advance;
  ST.fakeEsc = () => finish(true);
  show(1);
}

function tearScreen(scr, black) {
  sfx("glitch");
  const n = 14, hh = 1080 / n;
  const strips = [];
  for (let i = 0; i < n; i++) {
    const c = scr.cloneNode(true);
    c.classList.add("fi-strip");
    c.style.clipPath = `inset(${Math.round(i * hh)}px 0 ${Math.round(1080 - (i + 1) * hh)}px 0)`;
    fakeEl.insertBefore(c, black);
    strips.push(c);
  }
  scr.style.visibility = "hidden";
  const tl = A(gsap.timeline());
  for (let f = 0; f < 8; f++) {
    tl.call(() => strips.forEach((s, i) => {
      const odd = Math.random() < 0.35;
      const dir = (i + f) % 2 ? 1 : -1;
      gsap.set(s, { x: dir * R(0.4, 1) * (160 + f * 130), y: R(-30, 30), scaleY: R(0.8, 1.5), filter: odd ? (Math.random() < 0.5 ? "invert(1)" : "hue-rotate(140deg) saturate(3)") : "none", autoAlpha: f > 4 && Math.random() < 0.25 * (f - 4) ? 0 : 1 });
    }), [], f * 0.06);
  }
  tl.call(() => { strips.forEach(s => s.remove()); gsap.set(black, { autoAlpha: 1 }); shake(18); }, [], 0.5);
}

function loading() {
  const L = el("div", "loader", `<div class="loader-label">LOADING</div><div class="loader-pct">0%</div><div class="loader-bar"><div class="loader-fill"></div></div>`, sceneEl);
  const fill = $(".loader-fill", L), pct = $(".loader-pct", L), label = $(".loader-label", L), bar = $(".loader-bar", L);
  A(gsap.fromTo([label, pct, bar], { autoAlpha: 0, y: 30, scale: 0.985 },
    { autoAlpha: 1, y: 0, scale: 1, duration: 1.1, ease: "power3.out", stagger: 0.09, onStart: () => sfx("tap", 0.5) }));
  A(gsap.to(label, { scrambleText: { text: "LOADING", chars: "upperCase", speed: 0.5 }, duration: 1, repeat: -1, repeatDelay: 0.25 }));
  const o = { p: 0 };
  const upd = () => { gsap.set(fill, { width: o.p * 100 + "%" }); pct.textContent = Math.round(o.p * 100) + "%"; };
  const fontsReady = Promise.race([
    document.fonts.load('80px "Huninn"', "高中生了沒").then(() => document.fonts.ready),
    new Promise(r => setTimeout(r, 6000))
  ]);
  A(gsap.timeline({ delay: 0.45 })
    .to(o, { p: 0.67, duration: 0.9, ease: "out", onUpdate: upd, onStart: () => sfx("zip", 0.7) })
    .call(() => {
      pct.innerHTML = `${mark67("67")}%`;
      animate67(pct);
      sfx("wobble");
      A(gsap.fromTo(pct, { scale: 1.3 }, { scale: 1, ...SPRING.springBouncy }));
      if (!FX.reduced) A(gsap.fromTo(fill, { x: 0 }, { x: 4, duration: 1, ease: "tremble" }));
    }));
  Promise.all([fontsReady, sleep(2.9)]).then(() => {
    A(gsap.to(o, {
      p: 1, duration: 0.28, ease: "power3.in", onUpdate: upd,
      onComplete: () => {
        const r = rectOf(bar);
        const x = r.x + r.w - 24, y = r.y + r.h / 2;
        shake(20);
        sfx("pop");
        burst(x, y, 30);
        ripple(x, y, { size: 160, scale: 5 });
        ST.parts = { bar, fill, pct, label };
        wait(0.1, () => { ST.locked = false; go(sceneMembers, "loadGta"); });
      }
    }));
  });
}

const GTA = { dur: 21.4212, boom: 29.5045, end: 34.3045, A: 11.6724, L: 1.9856, fps: 30, frames: 643, cols: 32, w: 64, h: 36, cw: 64, ch: 40 };
const GTA_IMG = new Image();
GTA_IMG.src = "assets/gta_lights.jpg";
const JOY = "JOYSTUDIO";
const JOY_HOLD = 3.3;
const JOY_PUSH = Math.log(1.05) / (JOY_HOLD + 0.7);
if (document.fonts) document.fonts.load('200px "JoyHeavy"', JOY).catch(() => {});
const GTA_WANTED = [[3.333, 2, 1], [3.733, 2, 0], [4.133, 3, 1], [4.467, 3, 0], [4.8, 3, 1], [5.133, 3, 0],
  [5.467, 4, 1], [5.733, 4, 0], [6.0, 4, 1], [6.267, 4, 0], [6.533, 4, 1], [6.8, 4, 0],
  [7.067, 5, 1], [7.267, 5, 0], [7.467, 5, 1], [7.667, 5, 0], [7.867, 5, 1]];
const GTA_LOOKS = [{ bg: "#FCAF17", rim: true }, { bg: "#1453AB", rim: true }, { bg: "#D8262C", rim: true }, { bg: "#1F9A4C", rim: true }, { bg: "#7E3BD0", rim: true }];
const GTA_STAR = `<svg viewBox="0 0 100 100"><path d="${starPath(50, 53, 45, 19)}" fill="#fff" stroke="#111" stroke-width="7"/></svg>`;

const JOY_CV = {};
function joyCanvases() {
  if (JOY_CV.glow) return JOY_CV;
  const radial = (n, stops, cls) => {
    const cv = document.createElement("canvas");
    cv.className = cls;
    cv.width = cv.height = n;
    const g = cv.getContext("2d"), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
    return cv;
  };
  const RING = [[0, "rgba(255,255,255,0)"], [0.72, "rgba(255,255,255,0)"], [0.9, "rgba(255,255,255,.06)"], [0.98, "rgba(255,255,255,.9)"], [1, "rgba(255,255,255,0)"]];
  JOY_CV.glow = radial(512, [[0, "#fff"], [0.09, "rgba(255,252,244,.9)"], [0.24, "rgba(255,236,210,.4)"], [0.5, "rgba(225,232,255,.1)"], [1, "rgba(225,232,255,0)"]], "joy-glow");
  JOY_CV.rings = [radial(768, RING, "joy-ring"), radial(768, RING, "joy-ring")];
  return JOY_CV;
}

function sceneMembers() {
  const g = ST.prebuild || membersBuild();
  ST.prebuild = null;
  let r;
  while (!(r = g.next()).done);
  return r.value;
}
function* membersBuild() {
  const root = el("div", "gta", null);

  const cv = el("canvas", "gta-lights", null, root);
  cv.width = GTA.w;
  cv.height = GTA.h;
  const g = cv.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, GTA.w, GTA.h);
  let shown = -1;
  const drawLights = (t) => {
    const i = Math.min(GTA.frames - 1, Math.max(0, Math.floor(t * GTA.fps)));
    if (i === shown || !GTA_IMG.complete || !GTA_IMG.naturalWidth) return;
    shown = i;
    g.drawImage(GTA_IMG, (i % GTA.cols) * GTA.cw, Math.floor(i / GTA.cols) * GTA.ch, GTA.w, GTA.h, 0, 0, GTA.w, GTA.h);
  };

  el("div", "gta-vig", null, root);

  const hud = el("div", "gta-hud", `<i>${GTA_STAR}</i>`.repeat(5), root);
  const slots = $$("i", hud);
  const ghosts = FX.reduced ? [] : [0, 1, 2, 3].map(() => el("div", "gta-fx gta-ghost", GTA_STAR, root));
  const flyer = el("div", "gta-fx", GTA_STAR, root);
  const mid = el("div", "gta-fx", GTA_STAR, root);
  gsap.set(slots, { autoAlpha: 0 });
  gsap.set([flyer, mid, ...ghosts], { xPercent: -50, yPercent: -50, autoAlpha: 0 });
  yield;

  const cards = [];
  for (const [i, m] of MEMBERS.entries()) {
    const look = GTA_LOOKS[i % GTA_LOOKS.length];
    const c = el("div", "gta-card", `
      <div class="gta-badge${look.rim ? " rim" : ""}"><i class="gta-gloss"><i class="gta-sheen"></i></i><span class="gta-name" data-t="${esc(m.name)}">${esc(m.name)}</span><i class="gta-bstar">${GTA_STAR}</i><i class="gta-flash"></i></div>
      <div class="gta-cap"><span>${esc(m.nick)}</span><i>${GTA_STAR}</i><span>${mark67(m.bio)}</span></div>`, root);
    $(".gta-badge", c).style.setProperty("--c", look.bg);
    gsap.set(c, { x: 960, y: 500, xPercent: -50, yPercent: -50, autoAlpha: 0 });
    cards.push(c);
    yield;
  }
  const blurOK = !FX.reduced;
  el("div", "gta-defs", `<svg width="0" height="0">${cards.map((_, i) =>
    `<filter id="gtaMB${i}" x="-60%" y="-10%" width="220%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0"/></filter>`).join("")}</svg>`, root);
  const fe = cards.map((_, i) => $(`#gtaMB${i} feGaussianBlur`, root));
  yield;

  const scan = el("div", "gta-scan", null, root);
  const sparkAt = (x, y, n) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R(-0.14, 0.14), d = R(170, 430);
      const s = el("div", "gta-spark", null, root);
      gsap.set(s, { x, y, rotation: a * 180 / Math.PI, width: R(80, 190) });
      gsap.fromTo(s, { scaleX: 0.12, autoAlpha: 1 },
        { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7, scaleX: 1, autoAlpha: 0,
          duration: R(0.38, 0.58), ease: "power3.out", onComplete: () => s.remove() });
    }
  };
  const landing = (c) => {
    if (FX.reduced) return;
    const star = $(".gta-bstar", c), b = rectOf($(".gta-badge", c));
    if (c !== cards[0]) gsap.fromTo(star, { scale: 0.3, rotation: -55 }, { scale: 1, rotation: 0, duration: 0.55, ease: "back.out(2.6)" });
    sparkAt(b.x + b.w / 2, b.y + b.h * 0.45, 12);
    gsap.fromTo(scan, { y: b.y - 70, autoAlpha: 0.9 }, { y: b.y + b.h + 120, autoAlpha: 0, duration: 0.5, ease: "power2.out" });
  };

  const chase = el("video", "gta-chase", null, root);
  chase.muted = true;
  chase.playsInline = true;
  chase.preload = "auto";
  chase.setAttribute("playsinline", "");
  chase.src = "assets/chase.mp4";
  gsap.set(chase, { autoAlpha: 0 });

  const nSpark = 28;
  const joy = el("div", "joy", `<div class="joy-halo"></div>
    <div class="joy-streak"></div>${'<i class="joy-spark"></i>'.repeat(nSpark)}
    <div class="joy-word" aria-label="${JOY}">${[...JOY].map(c => `<span>${c}</span>`).join("")}</div>`, root);
  const word = $(".joy-word", joy), letters = $$(".joy-word span", joy), sparks = $$(".joy-spark", joy);
  el("div", "gta-grain", null, root);
  const [halo, streak] = [".joy-halo", ".joy-streak"].map(q => $(q, joy));
  const { glow, rings } = joyCanvases();
  halo.after(glow, ...rings);
  gsap.set([glow, ...rings], { clearProps: "all" });
  gsap.set([halo, glow, streak, ...rings, word], { xPercent: -50, yPercent: -50 });
  gsap.set([halo, glow, streak, ...rings, ...sparks], { autoAlpha: 0 });
  gsap.set(rings, { scale: 0.04 });
  gsap.set(sparks, { yPercent: -50 });
  yield;
  let prevT = 0;
  const motionBlur = (t) => {
    const dt = t - prevT;
    prevT = t;
    cards.forEach((c, i) => {
      const x = gsap.getProperty(c, "x");
      const v = dt > 0 && c._x !== undefined ? Math.abs(x - c._x) / dt : 0;
      c._x = x;
      const px = blurOK ? Math.min(70, v * 0.0055) : 0;
      if (px >= 1) {
        fe[i].setAttribute("stdDeviation", px.toFixed(1) + " 0");
        if (!c._mb) { c.style.filter = `url(#gtaMB${i})`; c._mb = true; }
      } else if (c._mb) { c.style.filter = ""; c._mb = false; }
    });
  };

  const tl = gsap.timeline({ paused: true, onUpdate: () => { const t = tl.time(); drawLights(t); motionBlur(t); } });
  GTA_WANTED.forEach(([t, n, on]) => tl.set(slots, { autoAlpha: (k) => (k >= 5 - n ? (on ? 1 : 0.28) : 0) }, t));
  tl.set(slots[0], { autoAlpha: 0 }, 8.633)
    .fromTo(flyer, { x: 1649, y: 88, scale: 1, rotation: 0, autoAlpha: 1 },
      { x: 1284, y: 354, scale: 2.6, rotation: -80, duration: 0.167, ease: "power2.in", immediateRender: false }, 8.633)
    .set([flyer, ...slots], { autoAlpha: 0 }, 8.8);

  yield;
  sceneEl.appendChild(root);
  const fs = rectOf($(".gta-bstar", cards[0])), b0 = rectOf($(".gta-badge", cards[0]));
  root.remove();
  yield;

  const dest = { x: fs.x + fs.w / 2, y: fs.y + fs.h / 2, s: fs.w / 32 };
  tl.fromTo(mid, { x: 960, y: 540, scale: 1.9, autoAlpha: 1 }, { scale: 1.15, duration: 0.25, ease: "out", immediateRender: false }, 8.8)
    .to(mid, { x: 960 + (dest.x - 960) * 0.08, y: 540 + (dest.y - 540) * 0.08, duration: 0.6, ease: "sine.inOut" }, 9.05)
    .to(mid, { x: dest.x, y: dest.y, scale: dest.s, duration: 0.25, ease: "power2.in" }, 9.65)
    .set(mid, { autoAlpha: 0 }, 9.9)
    .set(cards[0], { autoAlpha: 1 }, 9.9);

  if (!FX.reduced) {
    const T0 = 8.633, T1 = 9.9, STEP = 1 / 40;
    const shake = (e) => {
      const g = $("svg", e), kf = [];
      for (let t = T0; t < T1 - 1e-6; t += STEP) {
        const a = Math.min(1, (T1 - t) / 0.15);
        kf.push({ x: R(-7, 7) * a, y: R(-7, 7) * a, rotation: R(-9, 9) * a, duration: STEP, ease: "none" });
      }
      kf.push({ x: 0, y: 0, rotation: 0, duration: 0.001 });
      tl.to(g, { keyframes: kf, immediateRender: false }, T0);
    };
    [flyer, mid, ...ghosts].forEach(shake);
    ghosts.forEach((e, k) => {
      const d = 0.03 * (k + 1), a = [0.42, 0.28, 0.18, 0.1][k];
      tl.fromTo(e, { x: 1649, y: 88, scale: 1, rotation: 0, autoAlpha: a },
        { x: 1284, y: 354, scale: 2.6, rotation: -80, duration: 0.167, ease: "power2.in", immediateRender: false }, T0 + d)
        .fromTo(e, { x: 960, y: 540, scale: 1.9, rotation: 0 }, { scale: 1.15, duration: 0.25, ease: "out", immediateRender: false }, 8.8 + d)
        .to(e, { x: 960 + (dest.x - 960) * 0.08, y: 540 + (dest.y - 540) * 0.08, duration: 0.6, ease: "sine.inOut" }, 9.05 + d)
        .to(e, { x: dest.x, y: dest.y, scale: dest.s, duration: 0.25, ease: "power2.in" }, 9.65 + d)
        .set(e, { autoAlpha: 0 }, T1);
    });
  }

  yield;
  const hold = (c, from, to) => tl.fromTo(c, { scale: 1 }, { scale: 1.025, duration: to - from, ease: "none", immediateRender: false }, from);
  hold(cards[0], 9.9, 11.68);
  for (let k = 0; k < cards.length - 1; k++) {
    const o = k * GTA.L, out = cards[k], inn = cards[k + 1];
    if (FX.reduced) {
      tl.set(out, { autoAlpha: 0 }, 11.8 + o).set(inn, { autoAlpha: 1 }, 12.0 + o);
    } else {
      tl.to(out, { x: 960 - 1500, duration: 0.165, ease: "power2.in" }, 11.68 + o)
        .set(out, { autoAlpha: 0 }, 11.845 + o)
        .fromTo(inn, { x: 960 + 1300, autoAlpha: 1 }, { x: 960, duration: 0.115, ease: "none", immediateRender: false }, 11.885 + o);
    }
    hold(inn, 12.0 + o, k + 1 < cards.length - 1 ? 11.68 + o + GTA.L : 13.79 + o);
  }
  if (!FX.reduced) {
    const streak = el("div", "gta-streak", null, root);
    root.insertBefore(streak, cards[0]);
    gsap.set(streak, { y: b0.y + b0.h / 2, autoAlpha: 0 });
    cards.forEach((c, k) => {
      const at = k ? 12.0 + (k - 1) * GTA.L : 9.9;
      const badge = $(".gta-badge", c), parts = $$(".gta-cap > *", c), capBox = $(".gta-cap", c);
      gsap.set($(".gta-sheen", c), { xPercent: -160, skewX: -18 });
      gsap.set(parts, { autoAlpha: 0 });
      if (k) {
        const D = 0.3, STEP = 1 / 40;
        const jitter = (e, amp, rot) => {
          const kf = [];
          for (let t = 0; t < D - 1e-6; t += STEP) {
            const f = Math.pow(1 - t / D, 1.6);
            kf.push({ x: R(-amp, amp) * f, y: R(-amp, amp) * f * 0.7, rotation: R(-rot, rot) * f, duration: STEP, ease: "none" });
          }
          kf.push({ x: 0, y: 0, rotation: 0, duration: 0.001 });
          tl.to(e, { keyframes: kf, immediateRender: false }, at);
        };
        jitter(badge, 22, 2.5);
        [0.38, 0.2].forEach((alpha, g) => {
          const gh = badge.cloneNode(true);
          gh.className = "gta-bghost" + (badge.classList.contains("rim") ? " rim" : "");
          gh.querySelectorAll("[class]").forEach(n => { n.className = n.className.replace(/gta-/g, "gh-"); });
          gh.querySelectorAll(".gh-gloss, .gh-flash").forEach(n => n.remove());
          c.appendChild(gh);
          gsap.set(gh, { autoAlpha: 0 });
          tl.fromTo(gh, { autoAlpha: alpha }, { autoAlpha: 0, duration: D + 0.05, ease: "power2.in", immediateRender: false }, at);
          jitter(gh, 40 + g * 16, 5);
        });
      }
      tl.call(() => landing(c), [], at)
        .fromTo($(".gta-flash", c), { autoAlpha: 0.85 }, { autoAlpha: 0, duration: 0.4, ease: "power2.out", immediateRender: false }, at)
        .fromTo(badge, { scale: 1.1, rotationX: 15, transformPerspective: 1200 }, { scale: 1, rotationX: 0, duration: 0.5, ease: "back.out(1.7)", immediateRender: false }, at)
        .fromTo(streak, { scaleX: 0.25, autoAlpha: 1 }, { scaleX: 1.25, autoAlpha: 0, duration: 0.55, ease: "expo.out", immediateRender: false }, at)
        .fromTo($(".gta-sheen", c), { xPercent: -160 }, { xPercent: 380, duration: 0.7, ease: "power2.inOut", immediateRender: false }, at + 0.12)
        .fromTo(capBox, { clipPath: "inset(0% 50% 0% 50% round 18px)" }, { clipPath: "inset(0% 0% 0% 0% round 18px)", duration: 0.32, ease: "expo.out", immediateRender: false }, at + 0.06)
        .fromTo(parts, { autoAlpha: 0, x: (i) => (i - 1) * 46, scale: (i) => (i === 1 ? 0.2 : 1), rotation: (i) => (i === 1 ? -140 : 0) },
          { autoAlpha: 1, x: 0, scale: 1, rotation: 0, duration: 0.42, ease: "expo.out", stagger: 0.05, immediateRender: false }, at + 0.1);
    });
    gsap.set(cards.map(c => $(".gta-cap", c)), { clipPath: "inset(0% 50% 0% 50% round 18px)" });
  }

  yield;
  tl.set(cards[cards.length - 1], { autoAlpha: 0 }, 13.79 + (cards.length - 2) * GTA.L);

  const B = GTA.boom;
  tl.set(chase, { autoAlpha: 1 }, GTA.dur).set(chase, { autoAlpha: 0 }, B);
  tl.set(joy, { display: "block" }, B);
  if (FX.reduced) {
    tl.fromTo(word, { scale: 0.96, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, force3D: true, duration: 0.6, ease: "out", immediateRender: false }, B)
      .fromTo(halo, { autoAlpha: 0 }, { autoAlpha: 1, force3D: true, duration: 0.8, ease: "out", immediateRender: false }, B);
  } else {
    const ROT = [-26, 17, -11, 23, -19, 13, -24, 9, 21], LIFT = [-34, 22, -16, 30, -8, 26, -28, 12, -20];
    const toMid = (t) => word.offsetWidth / 2 - (t.offsetLeft + t.offsetWidth / 2);
    tl.fromTo(letters, { x: (i, t) => toMid(t) * 0.9, y: (i) => LIFT[i % 9], rotation: (i) => ROT[i % 9] },
      { x: 0, y: 0, rotation: 0, force3D: true, duration: 0.8, ease: "expo.out", immediateRender: false }, B)
      .fromTo(letters, { scale: 0.12 }, { scale: 1, force3D: true, duration: 0.6, ease: "back.out(1.8)", immediateRender: false }, B);
    tl.set([glow, streak, rings[0]], { autoAlpha: 1 }, B)
      .fromTo(glow, { scale: 0.15 }, { scale: 1.25, force3D: true, duration: 0.9, ease: "expo.out", immediateRender: false }, B)
      .to(glow, { autoAlpha: 0, force3D: true, duration: 0.8, ease: "power3.out" }, B + 0.04)
      .fromTo(streak, { scaleX: 0.15, scaleY: 1.6 }, { scaleX: 1.3, scaleY: 0.5, force3D: true, duration: 0.8, ease: "expo.out", immediateRender: false }, B)
      .to(streak, { autoAlpha: 0, force3D: true, duration: 1.1, ease: "power2.out" }, B + 0.05)
      .fromTo(rings[0], { scale: 0.04 }, { scale: 1.15, force3D: true, duration: 0.9, ease: "expo.out", immediateRender: false }, B)
      .to(rings[0], { autoAlpha: 0, force3D: true, duration: 0.8, ease: "power2.out" }, B + 0.03)
      .fromTo(rings[1], { scale: 0.04 }, { scale: 0.8, force3D: true, duration: 1, ease: "expo.out", immediateRender: false }, B + 0.07)
      .fromTo(rings[1], { autoAlpha: 0.7 }, { autoAlpha: 0, force3D: true, duration: 0.9, ease: "power2.out", immediateRender: false }, B + 0.07);
    sparks.forEach((sp, i) => {
      const a = (i / sparks.length) * Math.PI * 2 + ((i * 37) % 11 - 5) * 0.03;
      const d = 520 + ((i * 397) % 560), r0 = 40, dur = 0.7 + (i % 5) * 0.08;
      gsap.set(sp, { width: 70 + ((i * 53) % 110), rotation: a * 180 / Math.PI });
      tl.set(sp, { autoAlpha: 1 }, B)
        .fromTo(sp, { x: Math.cos(a) * r0, y: Math.sin(a) * r0 * 0.75, scaleX: 1 },
          { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.75, scaleX: 0.25, force3D: true, duration: dur, ease: "expo.out", immediateRender: false }, B)
        .to(sp, { autoAlpha: 0, force3D: true, duration: dur, ease: "power2.in" }, B);
    });
    [[16, -10], [-13, 9], [10, 7], [-8, -6], [6, 4], [-4, -3], [2, 2], [0, 0]].forEach(([x, y], k) =>
      tl.to(joy, { x, y, force3D: true, duration: 0.045, ease: "sine.inOut" }, B + 0.02 + k * 0.045));
  }
  if (!FX.reduced) tl.fromTo(halo, { autoAlpha: 0 }, { autoAlpha: 1, force3D: true, duration: 0.6, ease: "out", immediateRender: false }, B + 0.05);
  tl.fromTo(word, { scale: 1 }, { scale: 1.05, force3D: true, duration: JOY_HOLD + 0.7, ease: "none", immediateRender: false }, B)
    .set({}, {}, B + JOY_HOLD + 0.7);

  yield "ready";
  ST.scene = "members";
  ST.locked = true;
  bgm(null);
  BGM.prep("wmu", "ib");
  A(tl);
  cards.forEach(c => animate67(c));
  const hand = ST.handoff;
  ST.handoff = null;
  if (hand && hand.length) {
    tl.set(root, { autoAlpha: 1 }, 0);
    hand.forEach(b => cv.after(b));
    onLeave(() => hand.forEach(b => b.remove()));
  } else {
    tl.fromTo(root, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.7, ease: "sine.inOut" }, 0);
  }
  tl.call(() => WALL.pause(true), [], 0.75);

  sceneEl.appendChild(root);

  const clock = SFX.track("gtaIntro");
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    WALL.pause(false);
    ST.locked = false;
    go(sceneIntro, "joyDive");
  };
  let chaseOn = false;
  const syncChase = (t) => {
    const vt = t - GTA.dur;
    if (t >= B) { if (chaseOn && !chase.paused) chase.pause(); return; }
    if (vt < -0.05) return;
    if (!chaseOn) {
      chaseOn = true;
      try { chase.currentTime = Math.max(0, vt); } catch (e) {}
      const p = chase.play();
      if (p) p.catch(() => {});
      return;
    }
    if (chase.paused || chase.readyState < 2) return;
    const d = vt - chase.currentTime;
    if (Math.abs(d) > 0.15) { try { chase.currentTime = vt; } catch (e) {} chase.playbackRate = 1; }
    else chase.playbackRate = 1 + Math.max(-0.08, Math.min(0.08, d * 0.8));
  };
  const tick = () => {
    if (FX.warming) return;
    const t = clock.time();
    tl.time(Math.min(t, tl.duration()));
    syncChase(t);
    if (t >= B + JOY_HOLD) finish();
  };
  gsap.ticker.add(tick);
  onLeave(() => {
    gsap.ticker.remove(tick);
    if (!done) clock.stop();
    chase.pause();
    chase.removeAttribute("src");
    chase.load();
    WALL.pause(false);
  });
  return tl;
}

function sceneIntro() {
  ST.scene = "intro";
  letterbox(false);
  BGM.prep("wmu", "ib", "wfl");
  setBg(C.cream);
  const deco = ambient(14);
  const hero = el("div", "abs center-x title hero", esc(INTRO.title), sceneEl);
  const chars = split(hero);
  optical(hero);
  const q = chars[chars.length - 1];
  const sub = el("div", "abs center-x hero-sub", `<span>${esc(INTRO.sub)}</span>`, sceneEl);
  const pill = $("span", sub);
  const lines = el("div", "hero-lines", INTRO.lines.map(l => `<p>${phraseHTML(l)}</p>`).join(""), sceneEl);
  const ps = $$("p", lines);
  opticalRel(ps);
  gsap.set([pill, ...ps, q], { autoAlpha: 0 });
  ST.parts = { chars, pill, ps, deco };

  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(rise(chars.slice(0, -1), { dist: 70, duration: 1, stagger: { amount: 0.42, ease: "power1.out" }, sound: "tap", vol: 0.6 }));
  dropIn(tl, q, "-=0.45");
  tl.call(() => { sfx("slam", 0.8); bgm("wmu", { at: 0.2, vol: BGM_VOL.intro, fade: 0.03 }); const c = centerOf(q); hitStop(80, () => { shake(30); burst(c.x, c.y + 40, 26); }); }, [], "-=" + (SPRING.springBouncy.duration + 0.07))
    .call(() => wiggle(q, 8, 1.4, 3.2))
    .fromTo(pill, { autoAlpha: 1, clipPath: "inset(0% 50% 0% 50% round 999px)" },
      { clipPath: "inset(0% 0% 0% 0% round 999px)", duration: 0.8, ease: "expo", clearProps: "clipPath", onStart: () => sfx("swish", 0.5) }, "-=0.6")
    .add(rise(ps, { stagger: 0.22, dist: 30, sound: "tap", vol: 0.4 }), "-=0.45")
    .call(() => button("開始拷問 ▶", 960, 975, (b) => go(sceneProfile, "introProfile", centerOf(b)), { cls: "yellow" }), [], "+=0.3");
}

function sceneProfile() {
  ST.scene = "profile";
  letterbox(false);
  bgm(null, { out: 1.4 });
  BGM.drop("wmu");
  BGM.prep("ib", "wfl");
  setBg(C.cream);
  const deco = ambient(10);
  const title = el("div", "abs title pf-title", `<span class="pf-t">今天的倒楣鬼是</span>${"<span class=\"dotc\">·</span>".repeat(6)}`, sceneEl);
  const tchars = splitChars($(".pf-t", title));
  const tags = el("div", "tags", PROFILE.tags.map(t => `<div class="tag"><span class="ic">${t.icon}</span><span>${esc(t.text)}</span></div>`).join(""), sceneEl);
  const tagEls = $$(".tag", tags);

  const card = el("div", "card", `
    <i class="card-tape"></i>
    <div class="card-avatar">${avatarHTML()}</div>
    <div class="card-rarity">SSR</div>
    <div class="card-stats">${PROFILE.stats.map(s => `<div class="row"><span class="k">${esc(s.k)}</span><span class="v">${s.count ? "0" : esc(s.v)}</span></div>`).join("")}</div>
    <div class="shine"></div>`, sceneEl);
  animate67(card);
  const anon = el("div", "abs pf-anon", "▓".repeat(Array.from(PROFILE.anon).length), sceneEl);
  const rows = $$(".row", card);
  const rarity = $(".card-rarity", card);
  const shine = $(".shine", card);
  const dots = $$(".dotc", title);
  gsap.set([...tagEls, ...rows, rarity, anon, card, ...dots], { autoAlpha: 0 });

  const tl = A(gsap.timeline({ delay: 0.2 }));
  tl.fromTo(title, { x: -60, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.8, ease: "expo", onStart: () => sfx("swish") })
    .fromTo(dots, { autoAlpha: 0, y: -40 }, { autoAlpha: 1, y: 0, ...SPRING.springBouncy, stagger: { each: 0.2, onStart: () => sfx("blip", 0.6) } }, "-=0.4")
    .fromTo(card, { autoAlpha: 0, y: 150, rotationX: 24, rotationY: -14, scale: 0.92, transformPerspective: 1600 },
      { autoAlpha: 1, y: 0, rotationX: 0, rotationY: 0, scale: 1, rotation: 2, ...SPRING.springSlow, duration: 1.1, onStart: () => sfx("flip") }, "-=0.9")
    .call(() => sfx("thud", 0.6), [], "-=0.55")
    .addLabel("relay", "-=0.5")
    .fromTo(shine, { x: -300 }, { x: 1000, duration: 0.8, ease: "inOut", onStart: () => sfx("shine") }, "relay")
    .add(slam(rarity, { rotation: 0 }), "<")
    .call(() => bgm("ib", { at: 0.2, vol: BGM_VOL.profile, fade: 0.03 }), [], "relay+=0.02")
    .fromTo(tagEls, { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.7, ease: "expo", stagger: { each: 0.1, onStart: () => sfx("tap", 0.5) } }, "<0.1")
    .fromTo(rows, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "expo", stagger: { each: 0.08, onStart: () => sfx("tap", 0.4) } }, "<0.1")
    .call(() => {
      const firstCount = PROFILE.stats.findIndex(s => s.count);
      PROFILE.stats.forEach((s, i) => {
        if (!s.count) return;
        const v = $(".v", rows[i]);
        const o = { n: 0 };
        let lastStep = 0;
        const tw = A(gsap.to(o, {
          n: s.count, duration: 1.2, ease: "out",
          onUpdate: () => {
            const step = Math.floor(tw.progress() * 10);
            if (i === firstCount && step > lastStep) { lastStep = step; sfx("blip", 0.45); }
            v.textContent = (s.prefix || "") + Math.round(o.n) + (s.suffix || "");
          },
          onComplete: () => { sfx("pop"); v.innerHTML = mark67(s.v); animate67(v); A(gsap.fromTo(v, { scale: 1.3 }, { scale: 1, ...SPRING.springBouncy })); }
        }));
      });
    })
    .fromTo(anon, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "out", onStart: () => sfx("blip", 0.4) }, "+=1.35")
    .to(anon, { scrambleText: { text: PROFILE.anon, chars: "▓▒░", speed: 0.5, revealDelay: 0.25 }, duration: 0.9, ease: "none" }, "<")
    .call(() => button("然後咧 ▶", 1510, 990, () => go(sceneSchool, "profileSchool"), { cls: "small" }), [], "-=0.3");
  ST.parts = { title, tchars, dots, card, avatar: $(".card-avatar", card), tags: tagEls, anon, tl, deco };
  if (!FX.reduced) wait(5, () => A(gsap.to(card, { y: -12, duration: 2.2, ease: "sine.inOut", yoyo: true, repeat: -1 })));

  if (FINE && !FX.reduced) {
    const rx = gsap.quickTo(card, "rotationX", { duration: 0.7, ease: "out" });
    const ry = gsap.quickTo(card, "rotationY", { duration: 0.7, ease: "out" });
    const onMove = (e) => {
      if (ST.locked) return;
      const s = stage.getBoundingClientRect();
      rx(-((e.clientY - s.top) / s.height - 0.5) * 10);
      ry(((e.clientX - s.left) / s.width - 0.5) * 14);
    };
    wait(2.6, () => addEventListener("pointermove", onMove));
    onLeave(() => removeEventListener("pointermove", onMove));
  }
}

function sceneSchool() {
  ST.scene = "school";
  bgm("ib", { resume: true, vol: BGM_VOL.profile });
  BGM.prep("wfl");
  letterbox(false);
  setBg(C.cream);
  const deco = ambient(10);
  const title = el("div", "abs title sc-title", esc("溪湖高中到底是啥？"), sceneEl);
  const cols = [C.yellow, C.sky, C.coral];
  const rots = [-2, 1.5, -1.5];
  const cards = SCHOOL.map((s, i) => {
    const small = s.small.split("\n").map(phraseHTML).join("<br>");
    const num = s.big.match(/\d+/);
    const big = num && num[0] !== "67" ? esc(s.big).replace(num[0], `<span class="num" data-n="${num[0]}">0</span>`) : mark67(s.big);
    const c = el("div", "stat-card", `<div class="big">${big}</div><div class="small">${small}</div>${s.icon ? `<div class="stat-icon">${s.icon}</div>` : ""}`, sceneEl);
    c.style.left = 130 + i * 570 + "px";
    c.style.setProperty("--tint", cols[i]);
    gsap.set(c, { autoAlpha: 0 });
    return c;
  });
  const smalls = cards.map(c => $(".small", c));
  smalls.forEach(s => fitPhrases(s, $$(".cl", s)));
  const fs = Math.min(...smalls.map(s => parseFloat(getComputedStyle(s).fontSize)));
  smalls.forEach(s => { s.style.fontSize = fs + "px"; });
  const icons = $$(".stat-icon", sceneEl);
  gsap.set(icons, { autoAlpha: 0 });
  const note = el("div", "abs src-note", "資料來源：溪湖高中招生簡介（這個真的有查）", sceneEl);
  gsap.set(note, { autoAlpha: 0 });
  const chars = split(title);
  optical(title);
  const tl = A(gsap.timeline({ delay: 0.2 }));
  tl.add(rise(chars, { stagger: { amount: 0.5, ease: "power1.in" }, dist: 40, sound: "tap", vol: 0.5 }))
    .fromTo(cards, { autoAlpha: 0, y: 160, scale: 0.9, rotation: (i) => rots[i] * 4 },
      { autoAlpha: 1, y: 0, scale: 1, rotation: (i) => rots[i], ...SPRING.springPop, duration: 0.8, stagger: { each: 0.14, onStart: () => sfx("swish", 0.5), onComplete: () => sfx("tap", 0.7) } }, "-=0.3")
    .addLabel("relay", "-=0.45")
    .call(() => shake(10), [], "relay+=0.15")
    .call(() => {
      $$(".num", sceneEl).forEach(n => {
        const o = { v: 0 }, to = +n.dataset.n;
        A(gsap.to(o, { v: to, duration: 1.1, ease: "expo", onUpdate: () => { n.textContent = Math.round(o.v); } }));
      });
    }, [], "relay+=0.01")
    .fromTo(icons, { autoAlpha: 0, scale: 0.5, rotation: -30 }, { autoAlpha: 1, scale: 1, rotation: 12, ...SPRING.springBouncy, stagger: { each: 0.12, onStart: () => sfx("pop", 0.5) } }, "relay+=0.01")
    .call(() => { if (!FX.reduced) icons.forEach((ic, i) => A(gsap.to(ic, { y: -10, rotation: 6, duration: 1.6 + i * 0.25, ease: "sine.inOut", yoyo: true, repeat: -1 }))); })
    .add(rise(note, { dist: 20, sound: "swish", vol: 0.4 }), "-=0.4")
    .call(() => button("然後咧 ▶", 1640, 985, () => go(sceneKickoff, "schoolKick"), { cls: "small" }));
  ST.parts = { chars, cards, note, tl, deco };
}

function sceneKickoff() {
  ST.scene = "kickoff";
  bgm(null, { out: 1.1 });
  BGM.drop("wmu", "ib");
  BGM.prep("wfl", "baby");
  letterbox(false);
  setBg(C.navy);
  const glow = el("div", "abs ko-glow", `<canvas></canvas><canvas class="ko-glow-core"></canvas>`, sceneEl);
  const [gMain, gCore] = $$("canvas", glow);
  paintRadial(gMain, 256, [[0, "rgba(255,107,44,.55)"], [0.3, "rgba(255,61,154,.3)"], [0.62, "rgba(123,77,255,.1)"], [1, "rgba(123,77,255,0)"]]);
  paintRadial(gCore, 256, [[0, "rgba(255,255,255,.9)"], [0.3, "rgba(255,226,140,.5)"], [0.7, "rgba(255,210,63,.12)"], [1, "rgba(255,210,63,0)"]]);
  gsap.set(glow, { x: 960 - 800, y: 560 - 800, autoAlpha: 0 });

  const leader = el("div", "abs leader", `<div class="ld-sweep"></div><i class="ld-ring r1"></i><i class="ld-ring r2"></i><i class="ld-h"></i><i class="ld-v"></i><div class="ld-num">3</div>`, sceneEl);
  const num = $(".ld-num", leader);
  const rec = el("div", "abs ko-rec", "<i></i>REC", sceneEl);
  const line1 = el("div", "abs center-x ko-line1", esc("開始拷問囉"), sceneEl);
  const chars = split(line1);
  const bang = el("span", "ko-bang", "！", line1);
  gsap.set([rec, ...chars, bang, leader], { autoAlpha: 0 });

  let done = false;
  const finish = () => { if (done) return; done = true; ST.skip = null; tl.kill(); go(sceneMenu, "kickMenu"); };
  ST.skip = finish;

  const BEAT = 0.42;
  const tl = A(gsap.timeline({ delay: 0.1 }));
  const ldIn = gsap.fromTo(leader, { autoAlpha: 0, scale: 1.06 }, { autoAlpha: 1, scale: 1, duration: 0.3, ease: "out" });
  tl.add(ldIn, 0);
  ["3", "2", "1"].forEach((d, k) => {
    tl.call(() => { num.textContent = d; sfx(k === 2 ? "tickHi" : "tick"); }, [], k * BEAT)
      .fromTo(num, { scale: 1.16, autoAlpha: 0.5 }, { scale: 1, autoAlpha: 1, duration: 0.3, ease: "expo" }, k * BEAT)
      .fromTo(leader, { "--a": "0deg" }, { "--a": "360deg", duration: BEAT, ease: "none" }, k * BEAT);
  });
  const T1 = 3 * BEAT;
  tl.to(leader, { scale: 1.7, autoAlpha: 0, duration: 0.34, ease: "dive" }, T1)
    .call(() => { sfx("boom", 0.6); flash(0.45); ripple(960, 540, { size: 420, scale: 5 }); }, [], T1 + 0.28)
    .fromTo(glow, { autoAlpha: 0, scale: 0.35 }, { autoAlpha: 1, scale: 1, duration: 1.2, ease: "expo" }, T1 + 0.28)
    .fromTo(rec, { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.6, ease: "expo", onStart: () => sfx("swish", 0.5) }, T1 + 0.32)
    .call(() => {
      if (!FX.reduced) A(gsap.to(glow, { scale: 1.07, autoAlpha: 0.82, duration: 2.4, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 1.2 }));
      A(gsap.to($("i", rec), { autoAlpha: 0.2, duration: 0.5, repeat: -1, yoyo: true, ease: "steps(1)" }));
    }, [], T1 + 0.32)
    .add(rise(chars, { dist: 110, ...SPRING.springPop, stagger: 0.06, sound: "pip", vol: 0.7 }), T1 + 0.38);
  dropIn(tl, bang, T1 + 0.72, -720);
  tl.call(() => {
    sfx("slam", 0.7);
    bgm("wfl", { at: 0.2, vol: BGM_VOL.kickoff, fade: 0.03 });
    const c = { x: centerOf(bang).x, y: centerOf(line1).y };
    hitStop(75, () => {
      burst(c.x, c.y, 30, 1.1);
      confetti(30, true);
      const core = $(".ko-glow-core", glow);
      if (core) A(gsap.fromTo(core, { autoAlpha: 1, scale: 0.9 }, { autoAlpha: 0, scale: 1.25, duration: 0.9, ease: "out" }));
      shake(24);
    });
  }, [], T1 + 0.72 + 0.46)
    .to(chars, { y: -30, duration: 0.14, ease: "out", yoyo: true, repeat: 1, stagger: { each: 0.035, from: "end" } }, T1 + 0.72 + 0.46)
    .call(finish, [], T1 + 2.3);
  ST.parts = { glow, leader, num, rec, chars, bang, tl, ldIn };
}

function paintRadial(cv, n, stops) {
  cv.width = cv.height = n;
  const g = cv.getContext("2d"), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
}

const CARD_COLORS = [C.coral, C.sky, C.yellow, C.white, C.orange];
const CARD_W = 300;
const CARD_ROT = [-3, 2, -1.5, 3, -2.5, 1.5, -3, 2.5, -1, 3];
const SEEN_TINTS = [C.coral, C.sky, C.lime, C.orange, C.yellow, C.blue, C.coral, C.lime, C.sky, C.orange];
const SEEN_ROT = [-12, 8, -6, 10, -9, 6, -14, 9, -5, 12];
const SEEN_SPOT = { x: CARD_W - 34, y: 22 };

function tiltOnHover(c) {
  const rx = gsap.quickTo(c, "rotationX", { duration: 0.5, ease: "out" });
  const ry = gsap.quickTo(c, "rotationY", { duration: 0.5, ease: "out" });
  c.addEventListener("pointerenter", () => {
    if (ST.locked) return;
    c._hover = true;
    sfx("hover");
    gsap.to(c, { scale: 1.06, ...SPRING.spring, overwrite: "auto" });
  });
  c.addEventListener("pointermove", (e) => {
    if (ST.locked || !c._hover) return;
    const r = c.getBoundingClientRect();
    ry(((e.clientX - r.left) / r.width - 0.5) * 16);
    rx(-((e.clientY - r.top) / r.height - 0.5) * 16);
  });
  c.addEventListener("pointerleave", () => {
    c._hover = false;
    if (ST.locked) return;
    rx(0); ry(0);
    gsap.to(c, { scale: 1, ...SPRING.spring, overwrite: "auto" });
  });
}

function sceneMenu() {
  ST.scene = "menu";
  bgm("wfl", { resume: true, vol: BGM_VOL.menu, fade: 1.2 });
  BGM.prep("baby");
  letterbox(false);
  ST.menuReached = true;
  setBg(C.cream);
  const deco = ambient(10);
  const first = !ST.menuShown;
  ST.menuShown = true;

  const left = 10 - ST.seen.size;
  const title = el("div", "abs title mn-title" + (first ? "" : " again"),
    esc(first ? "問了學長這些，隨便挑一題" : left > 0 ? `還剩 ${left} 題，快點挑` : "十題看完了，可以回家了嗎？"), sceneEl);
  const grid = el("div", "grid", null, sceneEl);
  const cards = QUESTIONS.map((q, i) => {
    const row = Math.floor(i / 5), col = i % 5;
    const ci = (i + row * 2) % 5;
    const c = el("div", "qcard", `<div class="qn">Q${q.id}</div><div class="qs">${esc(q.short).replace(/\n/g, "<br>")}</div>`, grid);
    c.style.left = col * 340 + "px";
    c.style.top = row * 380 + "px";
    c.style.setProperty("--tint", CARD_COLORS[ci]);
    paperize(c, i);
    gsap.set(c, { rotation: CARD_ROT[i] });
    c.dataset.color = CARD_COLORS[ci];
    c.dataset.id = q.id;
    c.setAttribute("role", "button");
    if (ST.seen.has(q.id)) {
      const st = el("div", "seen-tag", "<b>已看</b>", c);
      st.style.left = SEEN_SPOT.x + "px";
      st.style.top = SEEN_SPOT.y + "px";
      st.style.setProperty("--tint", SEEN_TINTS[i]);
      st.dataset.rot = SEEN_ROT[i];
      gsap.set(st, { xPercent: -50, yPercent: -50, rotation: SEEN_ROT[i] });
      if (q.id === ST.justSeen) gsap.set(st, { autoAlpha: 0 });
      else c.classList.add("seen");
    }
    c.addEventListener("click", () => openQuestion(q.id));
    if (FINE && !FX.reduced) tiltOnHover(c);
    return c;
  });
  gsap.set(cards, { transformPerspective: 900 });

  const prevN = Math.max(0, ST.seen.size - (ST.justSeen && ST.newSeen ? 1 : 0));
  const prog = el("div", "abs progress", `<span class="ptxt">已看 ${prevN} / 10</span><div class="pbar"><div class="pfill"></div></div>`, sceneEl);
  const ptxt = $(".ptxt", prog);
  gsap.set($(".pfill", prog), { width: prevN * 10 + "%" });

  const tl = A(gsap.timeline());
  const tchars = split(title);
  tl.add(rise(tchars, { stagger: { amount: 0.4 }, dist: 34, sound: "tap", vol: 0.5 }));
  optical(title);
  ST.parts = { title, chars: tchars, cards, prog, pbar: $(".pbar", prog), ptxt, tl, deco, back: null };
  if (first) {
    tl.fromTo(cards, { autoAlpha: 0, y: 70, scale: 0.86 },
      { autoAlpha: 1, y: 0, scale: 1, ...SPRING.springPop, stagger: { each: 0.05, grid: [2, 5], from: "center", onStart: () => sfx("tap", 0.6) } }, "-=0.35");
  } else {
    const back = cards.find(c => +c.dataset.id === ST.justSeen);
    ST.parts.back = back;
    const others = cards.filter(c => c !== back);
    const bi = back ? cards.indexOf(back) : 2;
    const dist = (t) => { const k = cards.indexOf(t); return Math.hypot(Math.floor(k / 5) - Math.floor(bi / 5), (k % 5) - (bi % 5)); };
    tl.fromTo(others, { autoAlpha: 0, y: 40, scale: 0.9 },
      { autoAlpha: 1, y: 0, scale: 1, ...SPRING.springPop, stagger: (i, t) => 0.2 + dist(t) * 0.07, onStart: () => sfx("tap", 0.6) }, 0);
    if (back) {
      const p = centerOf(back);
      gsap.set(back, { x: 960 - p.x, y: 540 - p.y, scale: 1.7, zIndex: 30 });
      tl.to(back, { x: 0, y: 0, scale: 1, ...SPRING.springSlow, onStart: () => sfx("flip", 0.7), onComplete: () => gsap.set(back, { zIndex: "" }) }, 0.25)
        .call(() => {
          const st = $(".seen-tag", back);
          if (!st) return;
          A(gsap.timeline()
            .fromTo(st, { autoAlpha: 0, scale: 1.8, rotation: +st.dataset.rot - 26 }, { autoAlpha: 1, scale: 1, rotation: +st.dataset.rot, duration: 0.2, ease: "power2.in" })
            .call(() => { back.classList.add("seen"); shake(12); sfx("stamp"); })
            .to(st, { scale: 0.95, duration: 0.06, ease: "out" })
            .to(st, { scale: 1, ...SPRING.springPop }));
        }, [], 1.05);
    }
  }
  tl.fromTo(prog, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "expo" }, "<")
    .addLabel("relay")
    .to($(".pfill", prog), {
      width: ST.seen.size * 10 + "%", duration: 0.9, ease: "expo", onStart: () => sfx("blip"),
      onComplete: () => {
        if (prevN === ST.seen.size) return;
        ptxt.textContent = `已看 ${ST.seen.size} / 10`;
        sfx("pop", 0.5);
        A(gsap.fromTo(ptxt, { scale: 1.3 }, { scale: 1, ...SPRING.springBouncy }));
        A(gsap.fromTo(ptxt, { color: C.coral }, { color: "#fff", duration: 0.8, ease: "out" }));
      }
    })
    .call(() => {
      if (!FX.reduced) cards.forEach((c, i) => A(gsap.to(c, { yPercent: R(-3, -1.5), duration: R(1.8, 2.6), ease: "sine.inOut", yoyo: true, repeat: -1, delay: i * 0.08 })));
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
  if (!FX.reduced) { relayOpen(id, card); return; }
  sfx("click");
  wait(0.15, () => sfx("zip", 0.7));
  const cards = $$(".qcard");
  gsap.killTweensOf(cards);
  const c = centerOf(card);
  const g = rectOf(grid);
  const color = card.dataset.color;
  const L = makeLens(c.x, c.y, color);
  L.el.classList.add("tinted");
  const others = cards.filter(x => x !== card);
  const v = ST.openI = ((ST.openI ?? -1) + 1) % 3;
  const tl = gsap.timeline()
    .to(cards, { rotationX: 0, rotationY: 0, duration: 0.2, ease: "out" }, 0)
    .to(card, { scale: 0.94, duration: 0.1, ease: "out" }, 0)
    .to(card, { scale: 1, ...SPRING.spring }, 0.1);
  if (v === 0) {
    tl.set(grid, { transformOrigin: `${c.x - g.x}px ${c.y - g.y}px` }, 0.1)
      .to(grid, { scale: 3.2, duration: 0.62, ease: "dive" }, 0.12);
  } else if (v === 1) {
    tl.to(others, { y: 1250, rotation: () => R(-35, 35), duration: 0.6, ease: "power2.in", stagger: { each: 0.025, from: "random" } }, 0.05);
  } else {
    tl.to(others, { rotationY: 90, autoAlpha: 0, duration: 0.32, ease: "exit", stagger: { each: 0.03, from: "edges" } }, 0.05)
      .to(card, { y: -24, duration: 0.25, ease: "out" }, 0.1);
  }
  tl.to(".mn-title, .progress", { autoAlpha: 0, y: -12, duration: 0.3, ease: "out" }, 0)
    .to(L, { r: L.far(), duration: 0.55, ease: "inOut", onUpdate: L.draw }, v === 0 ? 0.2 : 0.3)
    .call(() => setBg(color, 0.6), [], v === 0 ? 0.2 : 0.3)
    .call(() => { clearScene(); sceneQuestion(id, color); L.el.style.clipPath = "none"; })
    .to(L.el, { autoAlpha: 0, duration: 0.6, ease: "out", onComplete: () => { L.el.remove(); ST.locked = false; } })
    .fromTo([sceneEl, decoEl], { scale: 1.04, willChange: "transform" }, { scale: 1, duration: 0.9, ease: "expo", immediateRender: false, clearProps: "transform,willChange" }, "<");
}

function centerText(node) {
  node.style.top = Math.max(150, (1080 - node.offsetHeight) / 2 - 70) + "px";
}

const Q_INTRO = [
  (c) => gsap.timeline()
    .fromTo(c, { autoAlpha: 0, scale: 1.25 }, { autoAlpha: 1, scale: 1, duration: 0.22, ease: "out", stagger: { each: 0.06, onStart: () => sfx("type") } }),
  (c) => gsap.timeline().call(() => sfx("flip"))
    .fromTo(c, { rotationX: -95, autoAlpha: 0, transformOrigin: "50% 0%", transformPerspective: 600 }, { rotationX: 0, autoAlpha: 1, ...SPRING.springPop, stagger: { each: 0.045, onStart: () => sfx("tap", 0.6) } }),
  (c) => gsap.timeline().call(() => sfx("whoosh"))
    .fromTo(c, { x: -900, skewX: 24, autoAlpha: 0 }, { x: 0, skewX: 0, autoAlpha: 1, duration: 0.9, ease: "expo", stagger: { each: 0.03, from: "end" } })
    .call(() => sfx("thud", 0.7), [], "-=0.45"),
  (c) => gsap.timeline().call(() => sfx("zip"))
    .fromTo(c, { x: () => R(-700, 700), y: () => R(-380, 380), rotation: () => R(-120, 120), scale: () => R(0.4, 1.6), autoAlpha: 0 },
      { x: 0, y: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 1, ease: "expo", stagger: { each: 0.02, from: "random" } })
    .call(() => { sfx("thud"); shake(12); }, [], "-=0.5"),
  (c) => slam(c, { stagger: 0.06 }),
  (c) => gsap.timeline()
    .fromTo(c, { y: 120, scaleY: 0.5, autoAlpha: 0 }, { y: 0, scaleY: 1, autoAlpha: 1, ...SPRING.springBouncy, stagger: { each: 0.04, from: "center", onStart: () => sfx("blip", 0.5) } }),
  (c) => gsap.timeline().call(() => sfx("flip"))
    .fromTo(c, { rotationY: -180, scale: 0.6, autoAlpha: 0, transformPerspective: 600 }, { rotationY: 0, scale: 1, autoAlpha: 1, ...SPRING.springPop, duration: 0.8, stagger: { each: 0.04, onComplete: () => sfx("tap", 0.5) } }),
  (c) => gsap.timeline().call(() => sfx("drop", 0.7))
    .fromTo(c, { y: () => -R(900, 1300), autoAlpha: 1 }, { y: 0, duration: 0.6, ease: "power2.in", stagger: { each: 0.05, from: "random", onComplete: () => sfx("tap", 0.8) } })
    .call(() => shake(10)),
  (c) => gsap.timeline()
    .fromTo(c, { scale: 0.3, rotation: () => R(-60, 60), autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, ...SPRING.springBouncy, stagger: { each: 0.04, from: "edges", onStart: () => sfx("pop", 0.5) } }),
  (c, qt) => gsap.timeline()
    .add(rise(c, { stagger: 0.035, dist: 40, sound: "tap", vol: 0.5 }))
    .call(() => {
      const r = rectOf(qt);
      const u = el("div", "abs", `<svg viewBox="0 0 1000 40" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible"><path d="M5,22 C200,8 420,34 640,18 S900,10 995,24" fill="none" stroke="${C.yellow}" stroke-width="16" stroke-linecap="round"/></svg>`, sceneEl);
      Object.assign(u.style, { left: r.x + r.w * 0.1 + "px", top: r.y + r.h + 6 + "px", width: r.w * 0.8 + "px", height: "40px" });
      sfx("draw");
      A(gsap.fromTo($("path", u), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.7, ease: "inOut" }));
    }, [], "-=0.3")
];
const Q_ICON = ["🏫", "📏", "🥄", "📚", "🤔", "😵", "📝", "🧭", "🎸", "💬"];

function sceneQuestion(id, color) {
  ST.scene = "question";
  bgm("baby", { resume: true, vol: BGM_VOL.answer, fade: 1.2 });
  const q = QUESTIONS[id - 1];
  const dark = color === C.navy;
  setBg(color);
  if (dark) sceneEl.classList.add("dark");
  ambient(8, { colors: PALETTE.filter(p => p !== color) });
  const badge = el("div", "abs qbadge", `Q${id}`, sceneEl);
  const qt = el("div", "qtext", esc(q.q), sceneEl);
  const chars = split(qt);
  centerText(qt);
  opticalLines(chars);
  const bubble = el("div", "abs bubble", "<i></i><i></i><i></i>", sceneEl);
  gsap.set(bubble, { autoAlpha: 0 });
  const icon = el("div", "abs q-icon", `<span>${Q_ICON[(id - 1) % Q_ICON.length]}</span>`, sceneEl);
  gsap.set(icon, { autoAlpha: 0 });
  const deco = $$(".sh", decoEl);

  const tl = A(gsap.timeline());
  const land = () => { shake(14); wiggle(badge, -2, 2.4, 3.5); };
  tl.add(slam(badge, { rotation: -4, from: 1.6 }))
    .call(land)
    .addLabel("intro", "-=0.25")
    .add(Q_INTRO[(id - 1) % Q_INTRO.length](chars, qt), "intro+=0.01")
    .addLabel("after")
    .fromTo(icon, { autoAlpha: 0, scale: 0.6, rotation: -30 }, { autoAlpha: 1, scale: 1, rotation: -6, ...SPRING.springBouncy, onStart: () => sfx("pop") }, "-=0.2")
    .call(() => { if (!FX.reduced) A(gsap.to(icon, { y: -18, rotation: 6, duration: 1.7, ease: "sine.inOut", yoyo: true, repeat: -1 })); })
    .call(() => {
      const b = button("學長，換你講", 960, 960, () => showAnswer(q, qt, dark), { cls: btnOn(color) });
      const GAP = 26, bw = b.offsetWidth, uw = bubble.offsetWidth, left = 960 - (uw + GAP + bw) / 2;
      gsap.set(b, { x: left + uw + GAP + bw / 2 });
      gsap.set(bubble, { x: left, y: 960 - bubble.offsetHeight / 2 });
      A(gsap.fromTo(bubble, { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, ...SPRING.springPop }));
      sfx("blip", 0.6);
      if (!FX.reduced) A(gsap.to($$("i", bubble), { y: -8, opacity: 1, duration: 0.34, ease: "sine.inOut", stagger: { each: 0.14, repeat: -1, yoyo: true } }));
    });
  ST.parts = { id, badge, qt, chars, tl, deco, land };
}

function showAnswer(q, qt, dark, opts = {}) {
  $$(".bubble").forEach(b => { gsap.killTweensOf([b, ...$$("i", b)]); gsap.to(b, { autoAlpha: 0, scale: 0.9, duration: 0.2, ease: "out" }); });
  $$(".btn", sceneEl).forEach(b => { gsap.killTweensOf(b); gsap.to(b, { scale: 0.92, autoAlpha: 0, duration: 0.22, ease: "out" }); });
  if (opts.beforeShow) opts.beforeShow();
  const small = el("div", "qtext small", phraseHTML(q.q), sceneEl);
  const panel = el("div", "ans-panel" + (dark ? " dark-panel" : ""), null, sceneEl);
  panel.style.setProperty("--tint", FX.bg === C.navy || FX.bg === C.cream ? C.yellow : FX.bg);
  const view = el("div", "tw-view", null, panel);
  const avatar = el("div", "abs avatar-mini", `<div>${avatarHTML()}</div>`, sceneEl);
  animate67(avatar);
  gsap.set([small, panel, avatar], { autoAlpha: 0 });
  Object.assign(ST.parts || (ST.parts = {}), { panel, small, avatar, qt });

  const st = answerStyle(q, panel, avatar);
  const typer = typewriter(view, q.a, { speed: opts.speed, avatar, charIn: st && st.ch, typeSnd: st && st.snd });
  const FULL = 620, TOP = 270, PAD = 72;
  const h = Math.max(300, Math.min(FULL, Math.ceil(typer.inner.offsetHeight) + PAD + 12));
  const top = Math.round(TOP + (FULL - h) / 2);
  Object.assign(panel.style, { height: h + "px", top: top + "px" });
  avatar.style.top = top + h - 60 + "px";
  const prop = $(".a-prop", sceneEl);
  if (prop) prop.style.top = top + h + 14 + "px";

  const PANEL_IN = [
    [{ y: 120 }, { y: 0, ...SPRING.springSlow }, "swish"],
    [{ x: 180 }, { x: 0, ...SPRING.springSlow }, "whoosh"],
    [{ scale: 0.9 }, { scale: 1, ...SPRING.springPop }, "boing"],
    [{ rotationX: -24, transformOrigin: "50% 0%", transformPerspective: 1400 }, { rotationX: 0, ...SPRING.springSlow }, "flip"]
  ];
  const pin = PANEL_IN[(q.id || 0) % PANEL_IN.length];
  const icon = $(".q-icon", sceneEl);
  if (icon) gsap.killTweensOf(icon);
  const tl = A(gsap.timeline());
  tl.to(qt, { y: -200, scale: 0.6, autoAlpha: 0, duration: 0.4, ease: "exit", onStart: () => sfx("zip", 0.6) });
  if (icon) tl.to(icon, { scale: 0.7, autoAlpha: 0, duration: 0.3, ease: "out" }, "<");
  tl.add(rise(small, { dist: 24, sound: false }), "-=0.1")
    .fromTo(panel, { autoAlpha: 0, ...pin[0] }, { autoAlpha: 1, ...pin[1], onStart: () => sfx(pin[2]) }, "<")
    .add(popIn(avatar), "-=0.5")
    .call(() => {
      ST.typer = typer;
      typer.onDone = () => {
        ST.typer = null;
        A(gsap.timeline().to(avatar, { y: -34, duration: 0.2, ease: "out", delay: 0.2 })
          .to(avatar, { y: 0, ...SPRING.springBouncy }));
        if (opts.onDone) return opts.onDone(panel, view);
        button("好喔，下一題 ▶", 1560, 985, (b) => backToMenu(q.id, b), { cls: "small " + btnOn() });
      };
      typer.play();
    }, [], "-=0.35");
}

function backToMenu(id, b) {
  ST.newSeen = !ST.seen.has(id);
  ST.seen.add(id);
  ST.justSeen = id;
  saveProgress();
  go(sceneMenu, "panelMenu", centerOf(b));
}

function intermission() {
  if (ST.locked) return;
  ST.intermission = true;
  ST.locked = true;
  saveProgress();
  const bars = [];
  if (!FX.reduced) for (let i = 0; i < 6; i++) {
    const b = el("div", "glitch-bar", null, fxEl);
    b.style.height = R(14, 60, 1) + "px";
    b.style.background = R([C.coral, C.sky, C.yellow, C.lime]);
    gsap.set(b, { y: R(0, 1080), autoAlpha: 0 });
    bars.push(b);
  }
  const msg = "學長 電量剩 15%";
  const warn = el("div", "warn", `
    <div class="warn-bar"><span class="dotbtn"></span><span class="dotbtn"></span><span class="dotbtn"></span><span class="warn-ic">${ICON.warn}</span><span>系統警告</span></div>
    <div class="warn-main"><div class="layer l-coral">${msg}</div><div class="layer l-sky">${msg}</div><div class="layer l-main">${mark67(msg)}</div></div>
    <div class="warn-sub">學長去尿尿了，請勿離開座位……</div>
    <div class="battery">${'<div class="cell"></div>'.repeat(5)}</div>`, sceneEl);
  animate67(warn);
  const cells = $$(".cell", warn);
  cells[0].classList.add("low");
  const lc = $(".l-coral", warn), ls = $(".l-sky", warn), lm = $(".l-main", warn);
  gsap.set(warn, { autoAlpha: 0 });
  const scrim = el("div", "warn-scrim", null, sceneEl);
  const behind = $$(".grid, .mn-title, .progress", sceneEl);
  gsap.set(scrim, { autoAlpha: 0 });

  const done = () => {
    if (!warn.isConnected) return;
    ST.skip = null;
    gsap.killTweensOf([warn, scrim, ...behind, lc, ls, lm, ...bars, ...cells]);
    gsap.timeline()
      .to(warn, { scale: 1.03, duration: 0.12, ease: "out" })
      .to(warn, { scale: 0.92, y: -20, autoAlpha: 0, duration: 0.3, ease: "out", onStart: () => sfx("zip") })
      .to(scrim, { autoAlpha: 0, duration: 0.45, ease: "out", onComplete: () => scrim.remove() }, 0.2)
      .to(behind, { scale: 1, ...SPRING.springSlow }, 0.2)
      .call(() => { burst(960, 540, 30, 1); ripple(960, 540, { size: 420, scale: 4 }); shake(16); warn.remove(); bars.forEach(b => b.remove()); ST.locked = false; }, [], 0.42);
  };

  const tl = A(gsap.timeline({ onComplete: done }));
  if (bars.length) {
    tl.to(bars, { autoAlpha: () => R([0, 0.45, 0.6]), y: () => R(0, 1080), x: () => R(-160, 160), duration: 0.12, repeat: 2, repeatRefresh: true, ease: "steps(1)" }, 0)
      .to(bars, { autoAlpha: 0, duration: 0.2, ease: "out" }, 0.36);
  }
  tl.call(() => { shake(24); sfx("xpError"); }, [], 0)
    .to(scrim, { autoAlpha: 1, duration: 0.5, ease: "out" }, 0.3)
    .to(behind, { scale: 0.95, duration: 0.7, ease: "expo" }, 0.3)
    .fromTo(warn, { autoAlpha: 0, scale: 0.9, y: 30 }, { autoAlpha: 1, scale: 1, y: 0, ...SPRING.springPop, onStart: () => sfx("pop") }, 0.4)
    .fromTo([lc, ls], { autoAlpha: 0.9 }, { scrambleText: { text: msg, chars: "▓▒░#%", speed: 0.6 }, duration: 0.8 }, "<")
    .to(lc, { x: -8, duration: 1.6, ease: "tremble" }, "<")
    .to(ls, { x: 8, duration: 1.6, ease: "tremble" }, "<")
    .fromTo(cells[0], { autoAlpha: 0.2 }, { autoAlpha: 1, duration: 0.3, repeat: 3, yoyo: true, ease: "sine.inOut", onStart: () => sfx("blip", 0.7) }, "<")
    .to([lc, ls], { autoAlpha: 0, duration: 0.3, ease: "out" }, "+=0.2")
    .call(() => { cells[0].classList.remove("low"); sfx("pop", 0.6); lm.textContent = "學長 充電中……"; }, [], "+=0.2");
  [40, 60, 80, 100].forEach((p, k) => {
    tl.fromTo(cells[k + 1], { autoAlpha: 0, scaleY: 0.3 }, {
      autoAlpha: 1, scaleY: 1, ...SPRING.springPop, duration: 0.4,
      onStart: () => { sfx("blip"); lm.textContent = `學長 電量 ${p}%`; }
    }, "+=0.18");
  });
  tl.call(() => {
    sfx("fanfare");
    lm.textContent = "活過來了，繼續拷問";
    $(".warn-sub", warn).textContent = "學長回來了（應該有洗手吧）";
    A(gsap.fromTo(lm, { scale: 1.3 }, { scale: 1, ...SPRING.springBouncy }));
    shake(16);
  })
    .to({}, { duration: 1.1 });
  ST.skip = () => { tl.kill(); done(); };
}

function unlockSequence() {
  if (ST.locked) return;
  ST.unlocked = true;
  ST.locked = true;
  ST.scene = "unlock";
  saveProgress();
  const cards = $$(".qcard");
  gsap.killTweensOf(cards);
  const LIFT = 40;
  const targets = cards.map(c => { const p = centerOf(c); return { dx: 960 - p.x, dy: 540 - (p.y - LIFT) }; });
  const core = el("div", "abs core", null, fxEl);
  gsap.set(core, { x: 960 - 170, y: 540 - 170, autoAlpha: 0, scale: 0.3 });
  const tl = gsap.timeline();
  tl.to(cards, { autoAlpha: 0.6, duration: 0.3, ease: "out" })
    .to(".progress, .mn-title", { autoAlpha: 0, duration: 0.3, ease: "out" }, "<")
    .to({}, { duration: 0.6 })
    .call(() => { letterbox(true); sfx("glitch"); sfx("rumble"); bgm(null, { out: 1.8 }); })
    .to(".grid", { y: -LIFT, duration: 0.8, ease: "inOut" }, "<")
    .to(core, { autoAlpha: 1, scale: 1, duration: 1.5, ease: "inOut" }, "<");
  if (!FX.reduced) [3, 6, 10].forEach(a => {
    tl.to(cards, { x: () => R(-a, a), y: () => R(-a, a), rotation: () => R(-a / 4, a / 4), duration: 0.06, repeat: 7, repeatRefresh: true, ease: "none" });
  });
  else tl.to({}, { duration: 1.4 });
  tl.to(cards, { x: (i) => targets[i].dx, y: (i) => targets[i].dy, scale: 0.15, rotation: () => R(-180, 180), autoAlpha: 0.2, duration: 0.55, ease: "dive", stagger: { each: 0.02, from: "random" }, onStart: () => sfx("zip") })
    .to(core, { scale: 1.35, duration: 0.55, ease: "dive" }, "<")
    .call(() => {
      sfx("boom");
      hitStop(90, () => { flash(1); shake(50); });
      burst(960, 540, 60, 1.5);
      ripple(960, 540, { size: 360, scale: 7, dur: 1.3 });
      confetti(36);
      setBg(C.navy, 0.6);
      $$(".qcard").forEach(c => c.remove());
    })
    .to(core, { scale: 3, autoAlpha: 0, duration: 0.8, ease: "out", onComplete: () => core.remove() })
    .call(() => { transEl.appendChild(core); clearScene(); unlockScene(!FX.reduced); }, [], "<0.12");
}

function unlockScene(fromCore) {
  ST.locked = false;
  bgm(null, { out: 0.3 });
  BGM.drop("wfl", "baby");
  BGM.prep("iris");
  sceneEl.className = "dark";
  setBg(C.navy);
  ambient(10, { colors: [C.coral, C.sky, C.yellow] });
  const l1 = el("div", "abs ul-line ul-1", esc(UNLOCK.lines[0]), sceneEl);
  const l2 = el("div", "abs ul-line ul-2", esc(UNLOCK.lines[1]), sceneEl);
  const c1 = split(l1), c2 = split(l2);
  optical(l1, l2);
  const tl = A(gsap.timeline());
  if (fromCore) {
    const off = c1.map(c => { const p = centerOf(c); return { x: 960 - p.x, y: 540 - p.y }; });
    tl.fromTo(c1, { x: (i) => off[i].x, y: (i) => off[i].y, scale: 0.15, rotation: () => R(-200, 200), autoAlpha: 1 },
      { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.85, ease: "expo", stagger: { each: 0.035, from: "center" } }, 0)
      .call(() => sfx("slam", 0.8), [], 0.45);
  } else {
    tl.call(() => sfx("slam", 0.8), [], 0.35)
      .add(slam(c1, { stagger: 0.07 }), 0);
  }
  tl.call(() => { shake(26); burst(960, 330, 30); })
    .add(rise(c2, { stagger: 0.04, dist: 40, sound: "tap", vol: 0.5 }), "+=0.15")
    .call(() => {
      const s = sticker(UNLOCK.tag, 960, 680, { parent: sceneEl, stay: true, rot: -6 });
      s.style.fontSize = "66px";
      s.classList.add("mag");
      shake(12);
      wait(0.6, () => wiggle(s, -2, 2.2, 3));
    }, [], "+=0.3")
    .call(() => button("好啦，開始猜", 960, 875, () => countdown([l1, l2]), { cls: "yellow" }), [], "+=0.5");
}

function countdown(old) {
  $$(".sticker, .btn", sceneEl).forEach(e => gsap.to(e, { autoAlpha: 0, scale: 0.9, duration: 0.25, ease: "out" }));
  A(fadeAway(old, { stagger: 0.06, onStart: () => sfx("swish") }));
  const label = el("div", "abs cd-label", phraseHTML(UNLOCK.countdownLabel), sceneEl);
  optical(label);
  const SEC = 6.7;
  const ring = el("div", "abs cd-ring", `<svg viewBox="0 0 200 200"><circle class="trk" cx="100" cy="100" r="92"/><circle class="arc" cx="100" cy="100" r="92"/></svg>`, sceneEl);
  const arc = $(".arc", ring);
  const num = el("div", "abs countdown", SEC.toFixed(1), sceneEl);
  gsap.set([ring, label], { autoAlpha: 0 });
  const o = { v: SEC };
  let last = Math.ceil(SEC);
  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(rise(label, { sound: false }))
    .add(slam(num), "-=0.4")
    .fromTo(ring, { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.7, ease: "expo" }, "<")
    .call(() => { shake(16); sfx("slam", 0.7); })
    .addLabel("run")
    .fromTo(arc, { drawSVG: "0% 100%" }, { drawSVG: "0% 0%", duration: SEC, ease: "none" }, "run")
    .to(o, {
      v: 0, duration: SEC, ease: "none",
      onUpdate: () => {
        num.textContent = o.v.toFixed(1);
        const whole = Math.ceil(o.v);
        if (whole !== last) {
          last = whole;
          gsap.fromTo(num, { scale: 1.12 }, { scale: 1, ...SPRING.springPop });
          sfx(whole <= 2 ? "tickHi" : "tick");
          if (whole <= 2) { gsap.to(num, { color: C.coral, duration: 0.3, ease: "out" }); ring.classList.add("hot"); }
        }
      }
    }, "run")
    .call(() => {
      num.innerHTML = `時間到<span class="fw-bang">！</span>`;
      Object.assign(num.style, { fontSize: "240px", top: "400px" });
      gsap.set(num, { color: C.yellow });
      sfx("slam");
      sfx("ohNo");
      hitStop(80, () => { shake(36); burst(960, 520, 40); ripple(960, 520, { size: 520, scale: 3.4 }); });
    })
    .to(ring, { scale: 1.15, autoAlpha: 0, duration: 0.45, ease: "out" }, "<")
    .add(slam(num), "<")
    .add(fadeAway([label, num], { y: "-=60", duration: 0.35 }), "+=0.9")
    .call(guessQuiz);
}

function guessQuiz() {
  const title = el("div", "abs ch-title", phraseHTML(UNLOCK.pick), sceneEl);
  optical(title);
  const cards = UNLOCK.choices.map((txt, i) => {
    const c = el("div", "abs choice", `<b class="ch-k">${"ABCD"[i]}</b><span class="ch-t">${phraseHTML(txt)}</span>`, sceneEl);
    c.setAttribute("role", "button");
    gsap.set(c, { x: i % 2 ? 980 : 100, y: i < 2 ? 268 : 574 });
    c.addEventListener("click", () => pick(i));
    if (FINE) {
      c.addEventListener("pointerenter", () => { if (!ST.locked && !c._out) { sfx("hover"); gsap.to(c, { scale: 1.02, ...SPRING.spring, overwrite: "auto" }); } });
      c.addEventListener("pointerleave", () => { if (!c._out) gsap.to(c, { scale: 1, ...SPRING.spring, overwrite: "auto" }); });
    }
    return c;
  });
  gsap.set([title, ...cards], { autoAlpha: 0 });
  ST.locked = false;
  A(gsap.timeline())
    .add(rise(title, { sound: false }))
    .fromTo(cards, { autoAlpha: 0, y: "+=40" }, { autoAlpha: 1, y: "-=40", duration: 0.6, ease: "expo", stagger: { each: 0.08, onStart: () => sfx("pop", 0.6) } }, "-=0.3");
  ST.primary = () => pick(UNLOCK.answer);

  function pick(i) {
    const c = cards[i];
    if (ST.locked || c._out) return;
    ST.locked = true;
    gsap.killTweensOf(c);
    if (i === UNLOCK.answer) right(c); else wrong(c);
  }
  function right(c) {
    ST.primary = null;
    sfx("click");
    c.classList.add("ok");
    const p = centerOf(c);
    const mp = el("div", "abs mpass", `<div class="mp-band"></div><div class="mp-big">MISSION PASSED!</div><div class="mp-sub">RESPECT <b>+</b></div>`, sceneEl);
    const [band, big, sub] = [".mp-band", ".mp-big", ".mp-sub"].map(q => $(q, mp));
    const plus = $("b", sub);
    gsap.set([band, big, sub], { autoAlpha: 0 });
    const T = 0.12;
    A(gsap.timeline()
      .to(c, { scale: 0.97, duration: 0.09, ease: "out" })
      .to(c, { scale: 1, ...SPRING.spring })
      .to(cards.filter(x => x !== c).concat(title), { autoAlpha: 0.25, duration: 0.4, ease: "out" }, 0)
      .call(() => { sfx("missionPassed"); burst(p.x, p.y, 34, 0.9); shake(16); }, [], T)
      .fromTo(band, { autoAlpha: 0, scaleY: 0 }, { autoAlpha: 1, scaleY: 1, duration: 0.35, ease: "expo" }, T + 0.05)
      .fromTo(big, { autoAlpha: 0, scale: 1.35, letterSpacing: "0.22em" }, { autoAlpha: 1, scale: 1, letterSpacing: "0.04em", duration: 0.55, ease: "expo" }, T + 0.12)
      .fromTo(sub, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, ...SPRING.springPop }, T + 0.75)
      .fromTo(plus, { scale: 0.3, rotation: -90 }, { scale: 1, rotation: 0, ...SPRING.springBouncy }, T + 0.8)
      .to(big, { scale: 1.04, duration: 2.2, ease: "none" }, T + 0.67)
      .to(mp, { autoAlpha: 0, duration: 0.4, ease: "power2.in" }, 3.25)
      .call(() => { ST.locked = false; go(sceneQ11, "choiceQ11"); }, [], 3.7));
  }
  function wrong(c) {
    sfx("wasted");
    const HIT = 2.45;
    const veil = el("div", "abs wasted", `<div class="w-txt">${phraseHTML(UNLOCK.wrong)}</div>`, sceneEl);
    const txt = $(".w-txt", veil);
    gsap.set(veil, { autoAlpha: 0 });
    gsap.set(txt, { autoAlpha: 0 });
    c._out = true;
    if (FX.reduced) {
      c.classList.add("out");
      A(gsap.timeline()
        .to(c, { scale: 0.97, autoAlpha: 0.45, duration: 0.3, ease: "out" }, 0)
        .to(veil, { autoAlpha: 1, duration: HIT - 0.2, ease: "inOut" }, 0.15)
        .fromTo(txt, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35, ease: "out" }, HIT)
        .to(veil, { autoAlpha: 0, duration: 0.45, ease: "out" }, HIT + 1.3)
        .call(() => { veil.remove(); ST.locked = false; }));
      return;
    }
    const P = centerOf(c), Z = 1.07, side = P.x < 960 ? -1 : 1;
    const all = [title, ...cards];
    const home = all.map(e => ({ x: gsap.getProperty(e, "x"), y: gsap.getProperty(e, "y") }));
    const push = all.map(e => { const q = centerOf(e); return { x: (q.x - P.x) * (Z - 1), y: (q.y - P.y) * (Z - 1) }; });
    const CRACK = "12% 57%, 28% 46%, 45% 60%, 62% 43%, 80% 58%, 105% 47%";
    const tl = A(gsap.timeline());
    tl.to(c, { x: "+=10", duration: 0.05, repeat: 5, yoyo: true, ease: "none" }, 0)
      .to(veil, { autoAlpha: 1, duration: HIT - 0.2, ease: "inOut" }, 0.15);
    all.forEach((e, i) => tl.to(e, { x: home[i].x + push[i].x, y: home[i].y + push[i].y, scale: e === c ? Z * 1.1 : Z, rotation: e === c ? side * 3.5 : 0,
      duration: HIT - 0.25, ease: "sine.inOut" }, 0.3));
    tl.fromTo(txt, { autoAlpha: 0, scale: 1.18 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "expo" }, HIT)
      .call(() => {
        hitStop(70, () => shake(30));
        const halves = ["-5% -10%, 105% -10%, 105% 47%, " + CRACK.split(", ").reverse().slice(1).join(", ") + ", -5% 50%",
          "-5% 50%, " + CRACK + ", 105% 115%, -5% 115%"].map(poly => {
          const h = c.cloneNode(true);
          h.style.clipPath = `polygon(${poly})`;
          c.after(h);
          return h;
        });
        gsap.set(c, { autoAlpha: 0 });
        halves.forEach((h, k) => {
          const up = k === 0;
          gsap.timeline({ onComplete: () => h.remove() })
            .to(h, { x: (up ? "-=" : "+=") + 46, y: up ? "-=34" : "+=20", rotation: (up ? -1 : 1) * 7 + side * 3.5, duration: 0.16, ease: "out" })
            .to(h, { y: "+=900", x: (up ? "-=" : "+=") + 120, rotation: (up ? -1 : 1) * 38, duration: 1, ease: "power2.in" }, 0.22);
        });
        c.classList.add("out");
      }, [], HIT)
      .to(veil, { autoAlpha: 0, duration: 0.45, ease: "out" }, HIT + 1.3);
    all.forEach((e, i) => { if (e !== c) tl.to(e, { x: home[i].x, y: home[i].y, scale: 1, duration: 0.6, ease: "inOut" }, HIT + 1.3); });
    tl.set(c, { x: home[cards.indexOf(c) + 1].x, y: home[cards.indexOf(c) + 1].y, rotation: 0 }, HIT + 1.3)
      .fromTo(c, { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 0.45, scale: 0.97, duration: 0.5, ease: "out", immediateRender: false }, HIT + 1.45)
      .call(() => { veil.remove(); ST.locked = false; });
  }
}

function sceneQ11() {
  ST.scene = "q11";
  bgm(null, { out: 0.3 });
  BGM.prep("iris");
  sceneEl.className = "dark";
  setBg(C.navy);
  letterbox(true);
  const stars = [];
  for (let i = 0; i < 20; i++) {
    const s = makeShape(R(["star", "star4"]), R(36, 90, 1), C.yellow, decoEl);
    gsap.set(s, { x: R(20, 1860), y: R(120, 900), rotation: R(-30, 30), autoAlpha: 0.4, scale: 0.6 });
    stars.push(s);
    if (!FX.reduced) A(gsap.to(s, { autoAlpha: R(0.6, 1), scale: R(0.8, 1.2), duration: R(0.8, 2), ease: "sine.inOut", yoyo: true, repeat: -1, delay: R(0, 2) }));
  }
  const qt = el("div", "qtext", esc(Q11.q), sceneEl);
  const chars = split(qt);
  centerText(qt);
  opticalLines(chars);
  gsap.set(chars, { autoAlpha: 0 });
  const wen = (c) => gsap.timeline()
    .to(c, { scale: 1.7, color: C.yellow, duration: 0.25, ease: "out" })
    .to(c, { scale: 1.15, ...SPRING.springBouncy }, ">")
    .call(() => { const p = centerOf(c); burst(p.x, p.y, 18, 0.7); sfx("pop"); }, [], 0.2);
  const road = forkRoad();
  const w = chars.find(c => c.textContent === "穩");
  const showBtn = () => button("學長，換你講", 960, 885, () => showAnswer(Q11, qt, true, {
    speed: 0.11,
    beforeShow: () => { letterbox(false); road.out(); irisSync(); },
    onDone: (panel, view) => golden(stars, view)
  }), { cls: "yellow" });
  const punch = (t) => {
    if (w) t.add(wen(w), "+=0.1").call(() => A(road.label(w)), [], "+=0.15");
    t.call(showBtn, [], "+=1.5");
  };
  const tl = A(gsap.timeline({ delay: 1 }));
  tl.add(road.draw, 0);
  chars.forEach((c, i) => {
    tl.fromTo(c, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "out" }, 0.3 + i * 0.06);
    if (!/[，。？「」、]/.test(c.textContent)) tl.call(sfx, ["type", 0.8], 0.3 + i * 0.06);
  });
  punch(tl);
  const ready = () => {
    const t = A(gsap.timeline());
    t.add(road.draw, 0);
    punch(t);
  };
  ST.parts = { qt, chars, stars, tl, ready };
}

function forkRoad() {
  const g = el("div", "abs q11-road", `<svg viewBox="0 0 1920 1080">
    <path class="rd-trunk" d="M960,1100 L960,930"/>
    <path class="rd-left" d="M960,930 C820,900 560,880 330,850"/>
    <path class="rd-right" d="M960,930 C1060,960 1130,860 1230,880 S1350,990 1430,900 S1520,800 1590,850"/>
  </svg>`, sceneEl);
  sceneEl.prepend(g);
  const [trunk, left, right] = $$("path", g);
  const sign = el("div", "abs q11-sign", "<b>穩</b>", g);
  const word = $("b", sign);
  const star = makeShape("star", 130, C.yellow, g);
  gsap.set(sign, { x: 300 - 70, y: 770 - 70, rotation: -7, autoAlpha: 0, scale: 0.6 });
  gsap.set(word, { autoAlpha: 0 });
  gsap.set(star, { x: 1620 - 65, y: 770 - 65, autoAlpha: 0, scale: 0.3 });
  gsap.set([trunk, left, right], { drawSVG: "0%" });
  const draw = gsap.timeline()
    .call(() => sfx("draw", 0.6))
    .to(trunk, { drawSVG: "100%", duration: 0.4, ease: "power1.in" })
    .to([left, right], { drawSVG: "100%", duration: 1.1, ease: "power2.out" })
    .to(sign, { autoAlpha: 1, scale: 1, ...SPRING.springPop, onStart: () => sfx("pop", 0.5) }, "-=0.35");
  const label = (c) => {
    const r = rectOf(c), d = rectOf(word);
    const fly = el("div", "abs q11-fly", "穩", sceneEl);
    const fs = parseFloat(getComputedStyle(c).fontSize);
    Object.assign(fly.style, { fontSize: fs + "px", width: r.w + "px", height: r.h + "px", lineHeight: r.h + "px" });
    const k = 92 / fs;
    return gsap.timeline()
      .fromTo(fly, { x: r.x, y: r.y, scale: 1.15, rotation: 0 },
        { x: d.x + d.w / 2 - r.w / 2, y: d.y + d.h / 2 - r.h / 2, scale: k, rotation: -7, duration: 0.7, ease: "power2.inOut", onStart: () => sfx("whoosh", 0.6) })
      .call(() => { fly.remove(); gsap.set(word, { autoAlpha: 1 }); sfx("thud", 0.8); })
      .fromTo(sign, { rotation: -16 }, { rotation: -7, ...SPRING.springBouncy })
      .to(star, { autoAlpha: 1, scale: 1, rotation: 20, ...SPRING.springBouncy, onStart: () => { sfx("sparkle", 0.7); const p = centerOf(star); burst(p.x, p.y, 16, 0.6); } }, "-=0.3")
      .call(() => { if (!FX.reduced) A(gsap.to(star, { scale: 1.15, rotation: -10, duration: 1.3, ease: "sine.inOut", yoyo: true, repeat: -1 })); });
  };
  const out = () => { gsap.killTweensOf([star, sign]); A(gsap.to(g, { autoAlpha: 0, duration: 0.5, ease: "out", onComplete: () => g.remove() })); };
  return { draw, label, out };
}

const IRIS = { CH: 47.0, free: 11.2, cues: [30.6, 38.4] };
function irisSync() {
  let typer = null, cue = null, on = false;
  const tick = () => {
    if (!typer && !(typer = ST.typer)) return;
    const want = IRIS.CH - (typer.done ? 0 : typer.tl.duration() - typer.tl.time());
    if (!on) {
      if (cue === null) { cue = want <= IRIS.free ? want : IRIS.cues.find(c => c >= want - 0.05); if (cue === undefined) cue = want; }
      if (want < cue && !typer.done) return;
      on = true;
      bgm("iris", { at: Math.max(0, want), vol: BGM_VOL.q11, fade: typer.done ? 0.3 : 2.5 });
    } else if (SFX.on && BGM.cur && BGM.cur.k === "iris" && Math.abs(BGM.now() - want) > 0.4) BGM.seek(Math.max(0, want));
    if (typer.done) gsap.ticker.remove(tick);
  };
  gsap.ticker.add(tick);
  onLeave(() => gsap.ticker.remove(tick));
}

function golden(stars, view) {
  sfx("sparkle");
  BGM.vol(BGM_VOL.golden, 2.5);
  A(gsap.to(view, { autoAlpha: 0.05, duration: 0.6, ease: "out" }));
  const g = el("div", "golden", `${Q11.golden.map(l => `<div class="golden-line">${esc(l)}</div>`).join("")}<svg viewBox="0 0 1300 80"><path d="M10,40 C120,0 220,0 330,40 S540,80 650,40 S860,0 970,40 S1180,80 1290,40" fill="none" stroke="${C.coral}" stroke-width="16" stroke-linecap="round"/></svg>`, sceneEl);
  const lines = $$(".golden-line", g);
  const chars = lines.flatMap(l => split(l));
  optical(lines);
  const path = $("path", g);
  gsap.set(path, { drawSVG: "0%" });
  gsap.set(chars, { autoAlpha: 0 });
  Object.assign(ST.parts || (ST.parts = {}), { golden: g, gchars: chars });
  const tl = A(gsap.timeline());
  tl.fromTo(g, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.7, ease: "out" })
    .add(rise(chars, { stagger: 0.05, dist: 30, sound: "tap", vol: 0.5 }), "-=0.3")
    .to(path, { drawSVG: "100%", duration: 0.9, ease: "inOut", onStart: () => sfx("draw") })
    .call(() => { shake(16); sfx("chime", 0.8); })
    .to(stars, { autoAlpha: 1, scale: 1.4, duration: 0.6, stagger: 0.02, ease: "springPop" }, "<")
    .call(() => {
      [[250, 250], [1670, 270], [170, 720], [1750, 700], [500, 110], [1430, 120], [430, 900], [1500, 900]].forEach(([x, y], k) => {
        const s = makeShape(k % 2 ? "star4" : "star", R(70, 120, 1), k % 3 ? C.yellow : C.coral, g);
        gsap.set(s, { x: x - 50, y: y - 50, scale: 0.4, autoAlpha: 0, rotation: R(-30, 30) });
        A(gsap.to(s, { scale: 1, autoAlpha: 1, ...SPRING.springPop, delay: k * 0.07 }));
        if (!FX.reduced) A(gsap.to(s, { rotation: "+=35", scale: 0.78, duration: R(1.1, 1.7), ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.8 + k * 0.07 }));
      });
    }, [], "<")
    .call(() => {
      const b = button(`結束了<span class="q">？</span>`, 960, 975, () => go(sceneThanks, "goldenThanks"), { cls: "small yellow solid", z: 40 });
      wiggle($(".q", b), 14, 1, 2.4);
    }, [], "+=0.6");
}

function sceneThanks() {
  ST.scene = "thanks";
  bgm(null, { out: 3 });
  BGM.drop("iris");
  letterbox(false);
  setBg(C.cream);
  const deco = ambient(16);
  const t = el("div", "abs title thanks", ENDING.thanks.map(l => `<div>${esc(l)}</div>`).join(""), sceneEl);
  t.style.top = "300px";
  const chars = $$("div", t).flatMap(d => split(d));
  optical($$(":scope > div", t));
  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(slam(chars, { stagger: 0.07 }))
    .addLabel("landed")
    .call(() => { shake(26); sfx("slam"); confetti(36); }, [], "landed+=0.01")
    .call(() => { if (!FX.reduced) A(gsap.to(chars, { y: -14, duration: 0.9, ease: "sine.inOut", stagger: { each: 0.08, repeat: -1, yoyo: true } })); }, [], "+=0.4")
    .call(() => button("真的嗎？", 1640, 985, () => go(sceneCredits, "rollUp"), { cls: "small sky" }), [], "+=0.6");
  ST.parts = { t, chars, tl, deco };
}

const CR_SPEED = 270;
const ROLL_IN = { D: 1.8, Y: 200 };
function sceneCredits() {
  ST.scene = "credits";
  clearProgress();
  sceneEl.className = "dark";
  setBg(C.navy);
  letterbox(true);
  let gi = -1;
  const cr = el("div", "credits", `<div class="title" style="font-size:110px;margin-bottom:60px">片尾名單</div>` + ENDING.credits.map(c => {
    if (c.gap) return `<div class="cr-gap"></div>`;
    if (c.h) return `<div class="cr-h">${esc(c.h)}</div>`;
    const m = MEMBERS.findIndex(x => x.name === c.n);
    if (m >= 0) {
      gi++;
      return `${gi ? "" : `<div class="cr-gta">`}<div class="cr-row"><div class="cr-bw"><div class="gta-badge rim cr-badge" style="--c:${GTA_LOOKS[m % GTA_LOOKS.length].bg}"><i class="gta-gloss"><i class="gta-sheen"></i></i><span class="gta-name" data-t="${esc(c.n)}">${esc(c.n)}</span><i class="gta-bstar">${GTA_STAR}</i><i class="gta-flash"></i></div></div>`
        + (c.s ? `<div class="cr-s">${mark67(c.s)}</div>` : "") + `</div>${gi === MEMBERS.length - 1 ? "</div>" : ""}`;
    }
    return `<div class="cr-n">${mark67(c.n)}</div>` + (c.s ? `<div class="cr-s">${mark67(c.s)}</div>` : "");
  }).join(""), sceneEl);
  animate67(cr);
  const stars = [];
  for (let i = 0; i < 18; i++) {
    const s = makeShape(R(["star", "star4"]), R(30, 70, 1), R([C.yellow, C.coral, C.sky]), decoEl);
    stars.push(s);
    gsap.set(s, { x: R([R(40, 420), R(1460, 1840)]), y: R(130, 900), rotation: R(-30, 30), autoAlpha: 0, scale: 0.6 });
    A(gsap.to(s, { autoAlpha: R(0.5, 1), scale: R(0.8, 1.1), duration: R(0.9, 1.8), ease: "sine.inOut", yoyo: true, repeat: -1, delay: R(0, 2) }));
  }
  const h = cr.offsetHeight;
  sfx("chime");

  const block = $(".cr-gta", cr);
  const rows = block ? $$(".cr-row", block) : [];
  const roll = A(gsap.timeline({ onComplete: () => { ST.skip = null; go(sceneFinale, "starDots"); } }));
  if (block) {
    const stop = 580 - (block.offsetTop + block.offsetHeight / 2), BRK = 0.6, bd = CR_SPEED * BRK / 2;
    const badges = rows.map(r => $(".cr-badge", r)), nicks = rows.map(r => $(".cr-s", r)).filter(Boolean);
    gsap.set([...badges, ...nicks], { opacity: 0 });
    roll.fromTo(cr, { y: 1080 }, { y: stop + bd, duration: (1080 - stop - bd) / CR_SPEED, ease: "none" })
      .to(cr, { y: stop, duration: BRK, ease: "power2.out" })
      .add(creditBadges(rows), "-=0.15")
      .to(cr, { y: stop - bd, duration: BRK, ease: "power2.in" }, "+=0.7")
      .to(cr, { y: -h, duration: (stop - bd + h) / CR_SPEED, ease: "none" });
  } else roll.fromTo(cr, { y: 1080 }, { y: -h, duration: (1080 + h) / CR_SPEED, ease: "none" });
  ST.skip = () => { roll.timeScale(roll.timeScale() > 1 ? 1 : 5); };
  ST.parts = { cr, roll, h, stars };

  if (FX.warming) return;
  wait(0.05, () => {
    const left = (roll.paused() ? ROLL_IN.D + roll.duration() - (1080 - ROLL_IN.Y) / CR_SPEED : roll.duration() - roll.time()) / roll.timeScale();
    const at = GTA6_VOX - finaleTiming().B - FIN_DELAY - left;
    const start = () => {
      if (ST.scene !== "credits") return;
      const m = ST.music = SFX.track("gta6", { at: Math.max(0, at), vol: 0 });
      m.fade(0.2, Math.max(4, left + FIN_DELAY));
    };
    if (at >= 0) start(); else wait(-at, start);
  });
  onLeave(() => Promise.resolve().then(() => { if (ST.scene !== "finale" && ST.music) { ST.music.stop(); ST.music = null; } }));
}

function creditBadges(rows) {
  const tl = gsap.timeline();
  const GAP = 0.5, D = 0.3, STEP = 1 / 40;
  const jitter = (e, amp, rot, at) => {
    const kf = [];
    for (let t = 0; t < D - 1e-6; t += STEP) {
      const f = Math.pow(1 - t / D, 1.6);
      kf.push({ x: R(-amp, amp) * f, y: R(-amp, amp) * f * 0.7, rotation: R(-rot, rot) * f, duration: STEP, ease: "none" });
    }
    kf.push({ x: 0, y: 0, rotation: 0, duration: 0.001 });
    tl.to(e, { keyframes: kf }, at);
  };
  rows.forEach((r, k) => {
    const bw = $(".cr-bw", r), badge = $(".cr-badge", r), nick = $(".cr-s", r), at = k * GAP, land = at + 0.16;
    gsap.set($(".gta-sheen", badge), { xPercent: -160, skewX: -18 });
    tl.fromTo(badge, { opacity: 0, scale: 2.3, rotation: k % 2 ? 6 : -6 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.16, ease: "power3.in", onStart: () => sfx("whoosh", 0.4) }, at)
      .call(() => { sfx(MEMBERS[k] ? MEMBERS[k].sound : "slam", 0.6); sfx("slam", 0.5); const p = centerOf(badge); burst(p.x, p.y, 14, 0.7); }, [], land)
      .fromTo($(".gta-flash", badge), { autoAlpha: 0.85 }, { autoAlpha: 0, duration: 0.4, ease: "power2.out", immediateRender: false }, land)
      .fromTo($(".gta-sheen", badge), { xPercent: -160 }, { xPercent: 380, duration: 0.6, ease: "power2.inOut", immediateRender: false }, land + 0.1);
    if (nick) tl.fromTo(nick, { opacity: 0, x: 80 }, { opacity: 1, x: 0, duration: 0.45, ease: "expo.out" }, land + 0.08);
    if (FX.reduced) return;
    jitter(bw, 16, 2, land);
    [0.38, 0.2].forEach((alpha, g) => {
      const gh = badge.cloneNode(true);
      gh.className = "gta-bghost cr-badge rim";
      gh.querySelectorAll("[class]").forEach(n => { n.className = n.className.replace(/gta-/g, "gh-"); });
      gh.querySelectorAll(".gh-gloss, .gh-flash").forEach(n => n.remove());
      bw.appendChild(gh);
      gsap.set(gh, { opacity: 0 });
      tl.fromTo(gh, { opacity: alpha }, { opacity: 0, duration: D + 0.05, ease: "power2.in", immediateRender: false }, land);
      jitter(gh, 30 + g * 12, 4, land);
    });
  });
  return tl;
}

const GTA6_VOX = 30.0;
const FIN_DELAY = 2.2;
const FLIP = 0.16;
const STOP_GAP = [0.3, 0.32, 0.38, 0.48, 0.62];
function finaleTiming() {
  const F = ENDING.finale, na = Array.from(F.ask).length, n = Array.from(F.answer.split("，").pop()).length;
  const stops = (F.stops || []).length;
  const gaps = STOP_GAP.slice(0, stops).reduce((a, b) => a + b, 0) + Math.max(0, stops - STOP_GAP.length) * 0.62;
  const SLAM = 0.85 + gaps + 0.07 * (n - 1) + FLIP;
  const PRE = 0.45 + 0.5 + 0.04 * (na - 1) + 0.8 + 0.3;
  return { SLAM, B: 1.1 + 0.6 + 0.12 * (na - 1) + SPRING.springPop.duration + 1.2 + PRE + SLAM };
}

function stationBoard(parent) {
  const F = ENDING.finale, [head, tail] = F.answer.split("，");
  const fin = Array.from(tail), n = fin.length;
  const pad = (w) => { const a = Array.from(w).slice(0, n); while (a.length < n) a.push(" "); return a; };
  const cell = `<div class="flap">${'<div class="fl fl-t"><span></span></div><div class="fl fl-b"><span></span></div><div class="fl fl-t fold"><span></span></div><div class="fl fl-b fold"><span></span></div>'}</div>`;
  const board = el("div", "abs fin-board", `<div class="fb-head"><b>${esc(head)}</b><span>NEXT STOP</span></div><div class="fb-row">${cell.repeat(n)}</div>`, parent);
  const cells = $$(".flap", board).map(c => {
    const [sT, sB, fT, fB] = $$("span", c);
    const [, , foldT, foldB] = $$(".fl", c);
    gsap.set(foldT, { rotationX: -90, transformPerspective: 700 });
    gsap.set(foldB, { rotationX: 0, transformPerspective: 700 });
    return { c, sT, sB, fT, fB, foldT, foldB, ch: " " };
  });
  gsap.set(board, { autoAlpha: 0 });
  const tl = gsap.timeline({ paused: true });
  const flip = (k, ch, at, gold) => {
    const o = cells[k], col = gold ? C.yellow : "";
    tl.call(() => {
      o.sT.textContent = ch; o.fB.textContent = ch; o.fT.textContent = o.ch; o.sB.textContent = o.ch;
      o.sT.style.color = o.fB.style.color = col;
      o.fT.style.color = o.sB.style.color = o.gold || "";
    }, [], at)
      .fromTo(o.foldT, { rotationX: 0 }, { rotationX: -90, duration: FLIP / 2, ease: "power1.in", immediateRender: false }, at)
      .fromTo(o.foldB, { rotationX: 90 }, { rotationX: 0, duration: FLIP / 2, ease: "power1.out", immediateRender: false }, at + FLIP / 2)
      .call(() => { o.sB.textContent = ch; o.sB.style.color = col; o.ch = ch; o.gold = col; sfx("tick", 0.3); }, [], at + FLIP);
  };
  tl.fromTo(board, { autoAlpha: 1, y: -760, rotation: -5 }, { y: 0, rotation: 0, duration: 0.55, ease: "power2.in", immediateRender: false, onStart: () => sfx("drop", 0.7) }, 0)
    .call(() => { sfx("thud"); shake(14); }, [], 0.55)
    .fromTo(board, { scaleY: 0.9, scaleX: 1.04 }, { scaleY: 1, scaleX: 1, transformOrigin: "50% 100%", ...SPRING.springBouncy, immediateRender: false }, 0.55);
  let t = 0.85;
  (F.stops || []).forEach((w, s) => {
    pad(w).forEach((ch, k) => flip(k, ch, t + k * 0.05));
    t += STOP_GAP[s] !== undefined ? STOP_GAP[s] : 0.62;
  });
  fin.forEach((ch, k) => flip(k, ch, t + k * 0.07, true));
  tl.addLabel("slam", t + 0.07 * (n - 1) + FLIP);
  return { board, cells: cells.map(o => o.c), tl };
}

function sceneFinale() {
  ST.scene = "finale";
  sceneEl.className = "dark";
  setBg(C.navy);
  letterbox(true);
  const F = ENDING.finale;
  const w = el("div", "abs fin-wait", esc(F.wait), sceneEl);
  const ask = el("div", "abs fin-line", esc(F.ask), sceneEl);
  const f67 = el("div", "abs fin67", mark67("67"), sceneEl);
  const askChars = split(ask);
  const sb = stationBoard(sceneEl);
  optical(w, ask);
  gsap.set([w, f67, ...askChars], { autoAlpha: 0 });
  ST.parts = { w };

  const { B, SLAM } = finaleTiming();
  let music = ST.music, d = FIN_DELAY;
  ST.music = null;
  if (!FX.warming) {
    if (!music) {
      music = SFX.track("gta6", { at: Math.max(0, GTA6_VOX - B - d - 0.25), vol: 0 });
      music.fade(0.2, 1.6);
    } else {
      d = GTA6_VOX - music.time() - B;
      if (d > 3.6) { music.seek(GTA6_VOX - B - FIN_DELAY); d = FIN_DELAY; }
      d = Math.max(0.6, d);
    }
    onLeave(() => music.stop());
    lyrics(music);
  }

  const tl = A(gsap.timeline({ delay: d }));
  tl.add(rise(w, { dist: 24, duration: 1.1, sound: "chime", vol: 0.8 }))
    .fromTo(askChars, { autoAlpha: 0, y: 40, scale: 0.9 }, { autoAlpha: 1, y: 0, scale: 1, ...SPRING.springPop, stagger: { each: 0.12, onStart: () => sfx("tap") } }, "+=0.6")
    .call(() => {
      const a = rectOf(askChars[0]), b = rectOf(askChars[askChars.length - 1]);
      const svg = el("div", "abs", `<svg viewBox="0 0 1000 60" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible"><path d="M0,34 C250,20 600,44 1000,26" fill="none" stroke="${C.coral}" stroke-width="22" stroke-linecap="round"/></svg>`, sceneEl);
      Object.assign(svg.style, { left: a.x - 30 + "px", top: a.y + a.h * 0.38 + "px", width: (b.x + b.w - a.x + 60) + "px", height: "60px", zIndex: 3 });
      const p = $("path", svg);
      const inner = A(gsap.timeline());
      inner.fromTo(p, { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.45, ease: "inOut", onStart: () => sfx("draw") })
        .call(() => { shake(22); sfx("thud"); })
        .to(askChars, { y: 600, rotation: () => R(-90, 90), autoAlpha: 0, duration: 0.8, ease: "power2.in", stagger: 0.04, onStart: () => sfx("drop") }, "+=0.5")
        .to([svg, w], { autoAlpha: 0, duration: 0.4, ease: "out" }, "<")
        .addLabel("pre", "+=0.3")
        .call(() => {
          if (!music) return;
          const left = GTA6_VOX - music.time() - SLAM;
          if (left > 0.02) { inner.pause(); wait(left, () => inner.resume()); }
        }, [], "pre")
        .add(sb.tl.paused(false), "pre+=0.01")
        .call(() => {
          sfx("slam");
          if (music) music.fade(1, 0.6);
          A(gsap.fromTo(sb.board, { scale: 1.06 }, { scale: 1, ...SPRING.springBouncy }));
          hitStop(90, () => { shake(30); confetti(30); flash(0.5); });
        }, [], "pre+=" + (0.01 + SLAM))
        .fromTo(f67, { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, ...SPRING.springBouncy, onStart: () => sfx("pop") }, "pre+=" + (0.81 + SLAM))
        .call(() => animate67(f67))
        .to(f67, { scaleY: 0.1, duration: 0.1, yoyo: true, repeat: 1, ease: "out", onStart: () => sfx("blip") }, "+=3")
        .to(f67, { scale: 0.6, autoAlpha: 0, duration: 0.45, ease: "out", onStart: () => sfx("zip", 0.7) }, "+=0.8")
        .call(() => finaleLinger(sb.cells), [], "+=0.4");
    }, [], "+=1.2");
}

function lyrics(music) {
  const box = el("div", "lyric", `<div class="ly-zh"></div><div class="ly-en"></div>`, $("#letterbox"));
  const zh = $(".ly-zh", box), en = $(".ly-en", box);
  gsap.set(box, { autoAlpha: 0 });
  let cur = -1;
  const tick = () => {
    const t = music.time();
    const i = ENDING.lyrics.findIndex(l => t >= l[0] && t < l[1]);
    if (i === cur) return;
    const was = cur;
    cur = i;
    gsap.killTweensOf(box);
    const t2 = gsap.timeline();
    if (was >= 0) t2.to(box, { autoAlpha: 0, duration: 0.18, ease: "out" });
    if (i >= 0) t2.call(() => { en.textContent = ENDING.lyrics[i][2]; zh.textContent = ENDING.lyrics[i][3]; })
      .fromTo(box, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "out" });
  };
  gsap.ticker.add(tick);
  onLeave(() => { gsap.ticker.remove(tick); box.remove(); });
}

function finaleLinger(chars) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const s = makeShape(R(["star", "star4"]), R(34, 80, 1), R([C.yellow, C.yellow, C.coral, C.sky]), decoEl);
    gsap.set(s, { x: R(40, 1830), y: i % 2 ? R(140, 290) : R(815, 880), rotation: R(-30, 30), scale: 0.4, autoAlpha: 0 });
    A(gsap.to(s, { scale: R(0.7, 1.1), autoAlpha: 1, ...SPRING.springPop, delay: i * 0.09 }));
    if (!FX.reduced) A(gsap.to(s, { autoAlpha: 0.35, rotation: "+=25", duration: R(1.2, 2.2), ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.9 + R(0, 1.5) }));
  }
  if (!FX.reduced) A(gsap.to(chars, { y: -12, duration: 1.6, ease: "sine.inOut", stagger: { each: 0.12, repeat: -1, yoyo: true } }));
}

function nextStep() {
  if (ST.typer && !ST.typer.done) { ST.typer.skip(); return; }
  if (ST.skip) { ST.skip(); return; }
  if (ST.primary && !ST.locked) { ST.primary(); return; }
  if (ST.scene === "menu" && !ST.locked) {
    const next = QUESTIONS.find(q => !ST.seen.has(q.id));
    if (next) openQuestion(next.id);
  }
}

let rTimer = null, reloading = false;
addEventListener("beforeunload", (e) => {
  if (reloading || ST.scene === "play") return;
  e.preventDefault();
  e.returnValue = "";
});
addEventListener("keydown", (e) => {
  const k = e.key;
  if ((k === "F5" && (e.ctrlKey || e.shiftKey)) || ((k === "r" || k === "R") && (e.ctrlKey || e.metaKey))) {
    reloading = true;
    return;
  }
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
  if (k === "m" || k === "M") { setSound(!SFX.on); toast(SFX.on ? "音效：開" : "音效：關（靜音）"); return; }
  if (k === "a" || k === "A") { setReduced(!FX.reduced); toast(FX.reduced ? "動畫：簡化（減少動態效果）" : "動畫：完整版"); return; }
  if (k === "r" || k === "R") {
    if (!rTimer) { rTimer = setTimeout(() => { reloading = true; clearProgress(); location.reload(); }, 2000); toast("繼續按住 R 會從頭重播"); }
    return;
  }
  if (["ArrowLeft", "PageUp"].includes(k) && ST.resume) { e.preventDefault(); if (!e.repeat) ST.resume(); return; }
  if ([" ", "ArrowRight", "Enter", "PageDown"].includes(k)) {
    e.preventDefault();
    if (e.repeat) return;
    nextStep();
    return;
  }
  if (ST.scene === "menu" && /^[0-9]$/.test(k)) { openQuestion(k === "0" ? 10 : +k); return; }
  if (k === "Escape" && ST.scene === "fake" && ST.fakeEsc) { ST.fakeEsc(); return; }
  if (k === "Escape" && ST.menuReached && (ST.scene === "question") && !ST.locked && !ST.unlocked) {
    ST.justSeen = (ST.parts && ST.parts.id) || null;
    ST.newSeen = false;
    go(sceneMenu, "panelMenu");
  }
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

async function warmUp() {
  if (/[?&]nowarm\b/.test(location.search)) return;
  const t0 = performance.now();
  const layers = [sceneEl, decoEl, fxEl, transEl];
  const keep = { shake, setBg, letterbox, flash, toast, startWallpaper };
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const killAll = () => {
    gsap.globalTimeline.getChildren(true, true, true).forEach(a => a.kill());
    clearScene();
    transEl.innerHTML = "";
    ST.locked = false;
  };
  const seek = (p) => {
    for (let k = 0; k < 5; k++) FX.anims.slice().forEach(a => {
      try { if (a.repeat() !== -1 && a.totalDuration() < 40 && a.progress() < p) a.progress(p, p < 1); } catch (e) {}
    });
  };
  const finish = async () => { seek(0.3); await frames(); seek(1); await frames(); };
  const answer = async () => { if (ST.primary) { ST.primary(); await finish(); if (ST.typer) ST.typer.skip(); await finish(); } };
  const scrub = async (tl) => {
    for (const p of [0.3, 0.65, 1]) { tl.progress(p); await frames(); }
    if (tl.inner) for (const p of [0.3, 0.65, 1]) { tl.inner.progress(p); await frames(); }
  };
  const relay = (name, next) => Object.assign(async () => { await scrub(TRANS[name](() => { clearScene(); next(); }, { x: 960, y: 540 })); }, { keep: true });
  const members = async () => {
    const tl = sceneMembers();
    for (let i = 0; i < MEMBERS.length; i++) { tl.time(i ? 12.05 + (i - 1) * GTA.L : 10); await frames(); }
    tl.time(11.75); await frames();
    for (const d of [0.04, 0.08, 0.12, 0.18, 0.3, 0.45, 0.6, 0.9, 1.5]) { tl.time(GTA.boom + d); await frames(); }
  };
  const defocus = async () => {
    loading();
    gsap.globalTimeline.getChildren(true, true, true).forEach(a => a.kill());
    const parts = ST.parts = { bar: $(".loader-bar"), fill: $(".loader-fill"), pct: $(".loader-pct"), label: $(".loader-label") };
    gsap.set([parts.label, parts.pct, parts.bar], { autoAlpha: 1, y: 0, scale: 1 });
    gsap.set(parts.fill, { width: "100%", x: 4 });
    parts.label.textContent = "LOADING";
    parts.pct.textContent = "100%";
    await frames();
    const tl = TRANS.loadGta(() => {});
    tl.pause();
    const px = FX.scale * (window.devicePixelRatio || 1);
    const sig = [];
    for (let v = 0.1; v < 26; v += v < 4 ? 1 / 6 : v < 8 ? 1 / 3 : v < 16 ? 2 / 3 : 4 / 3) sig.push(v);
    for (const v of sig) {
      const b = Math.min(18, v / px);
      tl.time(Math.acos(1 - b / 18) * 2 / Math.PI);
      await new Promise(r => requestAnimationFrame(r));
      if (b >= 18) break;
    }
    ST.prebuild = null;
  };
  const steps = [defocus, members, relay("joyDive", sceneIntro), relay("introProfile", sceneProfile), relay("profileSchool", sceneSchool),
    relay("schoolKick", sceneKickoff), relay("kickMenu", () => { ST.seen = new Set([1, 2, 3]); sceneMenu(); })];
  steps.push(async () => {
    ST.menuShown = false;
    ST.seen = new Set([1, 2, 3]);
    sceneMenu(); await finish();
    await scrub(relayOpen(4, $('.qcard[data-id="4"]'), 0)); await finish();
    await answer();
    Object.assign(ST, { justSeen: 4, newSeen: true, menuShown: true });
    ST.seen.add(4);
  }, relay("panelMenu", sceneMenu));
  QUESTIONS.forEach(q => steps.push(async () => { ST.menuShown = true; sceneQuestion(q.id, C.yellow); await finish(); await answer(); }));
  steps.push(async () => {
    sceneEl.className = "dark";
    ST.unlocked = true;
    unlockScene(); await finish();
    guessQuiz(); await finish();
    $$(".choice")[UNLOCK.answer].classList.add("ok");
    await scrub(TRANS.choiceQ11(() => { clearScene(); sceneQ11(); })); await finish();
    await answer();
  }, relay("goldenThanks", sceneThanks), relay("rollUp", sceneCredits), relay("starDots", sceneFinale));
  [1, 2, 3, 4].forEach(v => steps.push(async () => {
    ST.menuShown = false;
    ST.seen = new Set([1, 2, 3]);
    sceneMenu(); seek(1); await frames();
    await scrub(relayOpen(4, $('.qcard[data-id="4"]'), v));
  }));
  ["A", "E"].forEach(k => steps.push(() => { TRANS[k](() => {}, { x: 960, y: 540 }); }));

  const was = SFX.on;
  const note = el("div", "abs center-x warm-note", "準備中……", stage);
  try {
    await Promise.race([Promise.all([document.fonts.load('80px "Huninn"', "高中生了沒"), document.fonts.load('200px "JoyHeavy"', JOY), document.fonts.load('100px "StreetLat"', "Q10 LOADING 67%")])
      .then(() => document.fonts.ready), sleepMs(4000)]);
    SFX.on = false;
    FX.warming = true;
    Object.assign(window, { shake() {}, setBg() {}, letterbox() {}, flash() {}, toast() {}, startWallpaper() {} });
    layers.forEach(l => { l.style.opacity = "0.01"; });
    for (const fn of steps) {
      if (performance.now() - t0 > 8000) break;
      if (!fn.keep) killAll();
      try { await fn(); await finish(); } catch (e) { console.warn("warm-up step", e); }
    }
  } finally {
    note.remove();
    killAll();
    FX.warming = false;
    Object.assign(window, keep);
    layers.forEach(l => { l.style.opacity = ""; });
    gsap.set([sceneEl, decoEl, world], { clearProps: "transform,opacity,visibility,filter" });
    $$(".pt, .cf", fxEl).forEach(e => gsap.set(e, { autoAlpha: 0 }));
    gsap.set("#flash", { opacity: 0 });
    WALL.pause(false);
    startWallpaper();
    Object.assign(ST, { seen: new Set(), justSeen: null, newSeen: false, intermission: false, unlocked: false, resume: null,
      menuShown: false, menuReached: false, transI: 0, primary: null, skip: null, locked: false, typer: null, scene: "" });
    SFX.on = was;
  }
}
function sleepMs(ms) { return new Promise(r => setTimeout(r, ms)); }

warmUp().then(scenePlay, scenePlay);
