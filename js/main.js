/* =========================================================
   main.js ｜ 場景管理＋鍵盤控制
   動態的規則（曲線、彈簧、進出場）都在 fx.js 最上面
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

/* ---------- 重開後接著播 ----------
   瀏覽器當掉、不小心關掉：重開以後 Play 畫面會多一顆「從上次的地方繼續」，直接回到選單（看過的題目都記得）
   只記 3 小時內的（前一天彩排的不算）；看到片尾名單就清掉。用 file:// 打開也可以 */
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

/* ---------- 畫布縮放 ---------- */
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  FX.scale = s;
  stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
}
addEventListener("resize", fit);
fit();

/* 播放時一直量 FPS：連續 3 秒低於 40 就自動降一級（完整 → 省電版 → 低效能模式；切到別的分頁時不算） */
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
    /* 先換省電版（看起來幾乎一樣）；省電版還是卡，才換低效能模式 */
    if (slow >= 3) { slow = 0; if (FX.lite) setLow(true); else setLite(true); }
  });
})();

/* ---------- 換場 ---------- */
function clearScene() {
  FX.leave.splice(0).forEach(f => { try { f(); } catch (e) {} });
  FX.anims.forEach(a => a.kill());
  FX.anims = [];
  gsap.killTweensOf($$("#scene *, #deco *"));
  sceneEl.innerHTML = "";
  decoEl.innerHTML = "";
  sceneEl.className = "";
  /* 特效層除了粒子物件池（.pt / .cf）以外全部清掉：貼紙、噴出來的星星、光圈…… */
  $$(".sticker, #fxLayer > :not(.pt):not(.cf)").forEach(e => { gsap.killTweensOf(e); e.remove(); });
  ST.primary = null;
  ST.skip = null;
  ST.typer = null;
  ST.resume = null;
}

/* 換場：type 是轉場的種類（fx.js 的 TRANS），from 是轉場從哪裡開始（例如按下去的按鈕）
   系統設定「減少動態效果」→ 一律淡入淡出；低效能模式 → 一律用最省的鏡片 */
function go(fn, type, from) {
  if (ST.locked) return;
  ST.locked = true;
  ST.primary = null;
  const mid = () => { clearScene(); fn(); };
  if (!type) { mid(); ST.locked = false; return; }
  const t = FX.reduced ? "F" : FX.low ? "A" : type;
  sfx("whoosh", 0.8);
  const tl = TRANS[t](mid, from);
  tl.eventCallback("onComplete", () => { ST.locked = false; });
}

/* ---------- 按鈕 ----------
   黃色貼紙膠囊＋右邊一個箭頭（不再用「▶」這種字元當圖示）
   - 滑鼠移上去：放大一點點（彈簧、不回彈）＋一道反光掃過
   - 按下去的瞬間就縮（Apple：回饋要在按下去的那一刻，不是放開才有）
   - 閒著的時候：每 5～7.5 秒才提醒一次（反光掃過／輕輕呼吸／往上浮一下），不會一直亂跳 */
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
/* 按鈕是黃色貼紙；這一幕的牆是黃色的光時改用天藍色，才不會跟背景混在一起 */
function btnOn(bg = FX.bg) { return bg === C.yellow ? "sky" : ""; }

/* 受訪者圓形頭像裡的字（data.js 的 PROFILE.avatar，\n 的地方換行） */
function avatarHTML() { return PROFILE.avatar.split("\n").map(esc).join("<br>"); }

/* 文字最後面寫「 ▶」的按鈕＝「下一步」：自動換成箭頭圖示 */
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
  squeezePunct(st.chars);
  return st.chars;
}
/* 兩個全形標點連在一起（「穩」，、：「）時，中間會空出快一個字寬：量出兩邊沒有筆畫的空白，多出來的擠掉 */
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
  /* 兩個標點剛好被拆在兩行（行尾「：」、下一行開頭「「」）就不用擠，不然那一行會被算短、整行往右偏 */
  for (let i = 0; i < chars.length - 1; i++) {
    if (!chars[i].style.marginRight) continue;
    const a = chars[i].getBoundingClientRect(), b = chars[i + 1].getBoundingClientRect();
    if (Math.abs(a.top - b.top) > a.height / 2) chars[i].style.marginRight = "";
  }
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
/* 視覺置中：全形的「！」「，」「。」只有一半有筆畫、另一半是空白，置中的一行字結尾是它們時，整行看起來會偏左。
   用畫布量出第一個字左邊、最後一個字右邊「沒有筆畫的空白」各有多寬，把整行往右推一半的差距（用 CSS translate，不會跟 GSAP 的 transform 打架）
   只用在「一行、置中」的大字上 */
const _ink = document.createElement("canvas").getContext("2d");
/* 一行字頭尾「沒有筆畫的空白」差多少 → 要往右推幾 px 才看起來置中 */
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
/* 同上，但用 position: relative + left 推（給 GSAP 會動到 transform 的元素用：
   GSAP 第一次讀 transform 時會把 CSS translate 併進去，之後動 x 就會把推的量蓋掉） */
function opticalRel(...nodes) {
  nodes.flat().forEach(node => {
    const txt = Array.from(node.textContent.trim());
    if (!txt.length) return;
    const dx = inkShift(getComputedStyle(node), txt[0], txt[txt.length - 1]);
    node.style.position = "relative";
    node.style.left = dx ? dx + "px" : "";
  });
}
/* 會自動換行、置中的拆字標題（題目）：先找出每一行有哪些字，再一行一行各自推
   （每個字本來就是 position: relative，用 left 推，不會跟逐字動畫的 transform 打架） */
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

/* 從天上掉下來的字：重力（越掉越快）→ 落地壓扁一下 → 彈回來 */
function dropIn(tl, target, at, from = -460) {
  if (FX.reduced) return tl.fromTo(target, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "out" }, at);
  return tl.fromTo(target, { autoAlpha: 1, y: from, rotation: -18 }, { y: 0, rotation: 0, duration: 0.46, ease: "power2.in", onStart: () => sfx("drop", 0.7) }, at)
    .to(target, { scaleY: 0.8, scaleX: 1.15, transformOrigin: "50% 100%", duration: 0.07, ease: "out" }, ">")
    .to(target, { scaleY: 1, scaleX: 1, ...SPRING.springBouncy }, ">");
}

/* =========================================================
   SCENE 00 待機／Play
   ========================================================= */
function scenePlay() {
  ST.scene = "play";
  setBg(C.cream);
  ambient(14);
  /* 旁邊一圈天藍色的麥克筆，隨手畫的（繞一圈多一點、有點歪） */
  const ring = el("div", "play-ring", `<svg viewBox="0 0 520 520"><path d="${scribbleLoop()}" fill="none" stroke="${C.sky}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>`, sceneEl);
  /* 播放鍵：一顆黃色的噴漆圓（黑框、往右下的桃紅色立體），下面有三條油漆流下來
     三角形的視覺中心：比外框置中再往右一點點、但不到重心置中那麼右（不然會看起來偏右） */
  const btn = el("div", "play-btn", `${PLAY_BODY}<svg class="pb-tri" viewBox="0 0 100 100"><path class="tri" d="M29,16 L83,50 L29,84Z" fill="#000" stroke="#000" stroke-width="6" stroke-linejoin="round"/></svg>`, sceneEl);
  btn.setAttribute("role", "button");
  btn.setAttribute("aria-label", "Play");
  btn.tabIndex = 0;
  const svg = $(".pb-tri", btn);
  const drips = [0, 1, 2].map(k => $$(".d" + k, btn));
  if (FINE) {
    btn.addEventListener("pointerenter", () => { if (!ST.locked) { sfx("hover"); gsap.to(svg, { scale: 1.1, ...SPRING.springPop, overwrite: "auto" }); } });
    btn.addEventListener("pointerleave", () => { if (!ST.locked) gsap.to(svg, { scale: 1, ...SPRING.spring, overwrite: "auto" }); });
  }
  btn.addEventListener("pointerdown", () => { if (!ST.locked) gsap.to(svg, { scale: 0.9, duration: 0.1, ease: "out", overwrite: "auto" }); });
  const cap = el("div", "abs center-x play-cap", esc("按下去啦，不會爆炸啦"), sceneEl);
  animate67(cap);
  /* 給放映的人看的小提示：鍵盤上要按哪幾個鍵 */
  const hint = el("div", "abs center-x play-hint", `<span><kbd>F</kbd>全螢幕</span><span><kbd>空白鍵</kbd>下一步</span><span><kbd>M</kbd>音效</span>${FX.reduced ? "<span><kbd>A</kbd>完整動畫</span>" : ""}`, sceneEl);
  /* 這台電腦開了「減少動態效果」：先講一聲，放映的人才知道為什麼動畫變簡單了 */
  if (FX.reduced) wait(1.2, () => toast("電腦開了「減少動態效果」，按 A 換回完整動畫"));
  gsap.set([cap, hint], { autoAlpha: 0 });

  const tl = A(gsap.timeline({ delay: 0.15 }));
  tl.fromTo(btn, { autoAlpha: 0, scale: 0.86 }, { autoAlpha: 1, scale: 1, ...SPRING.springSlow, onStart: () => sfx("pop", 0.6) })
    /* 油漆慢慢流下來（越流越慢），三條不同時間 */
    .fromTo(drips.flat(), { scaleY: 0 }, { scaleY: 1, transformOrigin: "50% 0%", duration: (i) => [1.6, 2.2, 1.3][Math.floor(i / 2)], ease: "power2.out", stagger: (i) => [0.1, 0.35, 0.6][Math.floor(i / 2)] }, 0.2)
    .set(ring, { autoAlpha: 1 }, 0.06)
    .fromTo($("path", ring), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.9, ease: "inOut", onStart: () => sfx("draw", 0.5) }, 0.15)
    .add(rise(cap, { sound: "swish", vol: 0.5 }), 0.35)
    .add(rise(hint, { dist: 14, sound: false, duration: 1 }), 0.8);
  if (!FX.reduced) A(gsap.to(ring, { rotation: "+=360", duration: 24, ease: "none", repeat: -1, delay: 1.6 }));
  const breathe = FX.reduced ? null : A(gsap.to(btn, { scale: 1.03, duration: 1.6, yoyo: true, repeat: -1, ease: "sine.inOut", delay: 1.4 }));
  const dvdCall = wait(67, dvd);

  /* 上次播到一半（3 小時內）：多一顆「從上次的地方繼續」（滑鼠點，或按 ← ／簡報筆的「上一頁」） */
  const saved = loadProgress();
  let resumeBtn = null;
  if (saved) {
    const where = saved.unlocked ? "第 11 題" : `已看 ${saved.seen.length} 題`;
    resumeBtn = button(`<kbd>←</kbd>從上次的地方繼續（${where}）`, 960, 890, () => resume(saved, resumeBtn), { cls: "small resume-btn", primary: false, delay: 1.0 });
    ST.resume = () => { if (!ST.locked && !resumeBtn._used) { resumeBtn._used = true; sfx("click"); pressFx(resumeBtn); resume(saved, resumeBtn); } };
  }
  const resume = (p, b) => {
    ST.resume = null;
    SFX.prime();
    dvdCall.kill();
    $$(".dvd67").forEach(d => { gsap.killTweensOf(d); d.remove(); });
    Object.assign(ST, { seen: new Set(p.seen), intermission: !!p.inter, unlocked: !!p.unlocked, menuShown: true, menuReached: true });
    const c = centerOf(b);
    if (p.unlocked) go(() => { ST.scene = "unlock"; letterbox(true); unlockScene(); }, "A", c);
    else go(sceneMenu, "A", c);
  };

  const start = () => {
    if (ST.locked) return;
    ST.locked = true;
    SFX.prime();
    sfx("click");
    ST.primary = null;
    ST.resume = null;
    if (resumeBtn) { gsap.killTweensOf(resumeBtn); A(fadeAway(resumeBtn)); }
    if (breathe) breathe.kill();
    dvdCall.kill();
    $$(".dvd67").forEach(d => { gsap.killTweensOf(d); d.remove(); });
    const c = centerOf(btn);
    /* 按下去：三角形變成星星（「不會爆炸啦」→ 結果炸了）→ 火花＋光圈 → 整個散掉 */
    const t = A(gsap.timeline());
    t.to(btn, { scaleX: 1.08, scaleY: 0.9, duration: 0.1, ease: "out" })
      .to(btn, { scale: 1.06, ...SPRING.springBouncy })
      .to($(".tri", btn), { morphSVG: PATHS.star, fill: C.coral, duration: 0.42, ease: "inOut" }, 0.1)
      .to(svg, { scale: 1, rotation: 144, ...SPRING.springPop }, 0.1)
      .call(() => { burst(c.x, c.y, 44, 1.1); ripple(c.x, c.y, { size: 380, scale: 4 }); shake(26); sfx("pop"); }, [], 0.5)
      .to([btn, ring], { scale: 1.12, autoAlpha: 0, duration: 0.4, ease: "out" }, 0.62)
      .add(fadeAway([cap, hint]), 0.5)
      .call(loading, [], 1.0);
  };
  btn.addEventListener("click", start);
  ST.primary = start;
}

/* 播放鍵的本體（圓、立體、流下來的油漆）：先畫黑色的部分再畫顏色，框才會連在一起（油漆跟圓之間沒有線） */
const PLAY_DRIPS = [[112, 30, 404], [196, 38, 452], [262, 24, 392]];   /* [中心 x, 寬, 最下面 y] */
const dripPath = ([x, w, y]) => `M${x - w / 2},240 V${y - w / 2} a${w / 2},${w / 2} 0 0 0 ${w},0 V240Z`;
const PLAY_BODY = `<svg class="pb-body" viewBox="0 0 360 360">
  <circle cx="198" cy="198" r="202" fill="#000"/><circle cx="198" cy="198" r="191" fill="${C.coral}"/>
  ${PLAY_DRIPS.map((d, k) => `<path class="d${k}" d="${dripPath(d)}" fill="#000" stroke="#000" stroke-width="24" stroke-linejoin="round"/>`).join("")}
  <circle cx="180" cy="180" r="192" fill="#000"/>
  ${PLAY_DRIPS.map((d, k) => `<path class="d${k}" d="${dripPath(d)}" fill="${C.yellow}"/>`).join("")}
  <circle cx="180" cy="180" r="180" fill="${C.yellow}"/>
  <path d="M84,96 C110,62 150,46 192,46" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="16" stroke-linecap="round"/>
</svg>`;
/* 麥克筆亂畫的圈：繞 1.2 圈、半徑忽大忽小、頭尾不接在一起 */
function scribbleLoop() {
  let d = "";
  for (let i = 0; i <= 150; i++) {
    const t = i / 150, a = -2.1 + t * Math.PI * 2 * 1.2;
    const r = 236 + 9 * Math.sin(a * 3 + 0.6) + 6 * Math.sin(a * 7) - 14 * t;
    d += (i ? "L" : "M") + (260 + Math.cos(a) * r * 1.02).toFixed(1) + "," + (260 + Math.sin(a) * r * 0.97).toFixed(1);
  }
  return d;
}

function dvd() {
  if ($(".dvd67")) return;
  const d = el("div", "dvd67", mark67("67"), sceneEl);
  animate67(d);
  const w = d.offsetWidth, h = d.offsetHeight;
  const cols = [C.yellow, C.coral, C.sky, C.lime];
  let ci = 0;
  const recolor = () => { sfx("tap", 0.6); gsap.set(d, { "--tint": cols[++ci % cols.length] }); };
  A(gsap.fromTo(d, { x: 0 }, { x: 1920 - w, duration: 5.3, ease: "none", repeat: -1, yoyo: true, onRepeat: recolor }));
  A(gsap.fromTo(d, { y: 0 }, { y: 1080 - h, duration: 3.7, ease: "none", repeat: -1, yoyo: true, onRepeat: recolor }));
}

function loading() {
  const L = el("div", "loader", `<div class="loader-label">LOADING</div><div class="loader-pct">0%</div><div class="loader-bar"><div class="loader-fill"></div></div>`, sceneEl);
  const fill = $(".loader-fill", L), pct = $(".loader-pct", L), label = $(".loader-label", L), bar = $(".loader-bar", L);
  A(rise([label, pct, bar], { stagger: 0.06, dist: 24, sound: "tap" }));
  A(gsap.to(label, { scrambleText: { text: "LOADING", chars: "upperCase", speed: 0.5 }, duration: 1, repeat: -1, repeatDelay: 0.25 }));
  const o = { p: 0 };
  const upd = () => { gsap.set(fill, { width: o.p * 100 + "%" }); pct.textContent = Math.round(o.p * 100) + "%"; };
  const fontsReady = Promise.race([
    document.fonts.load('80px "Huninn"', "高中生了沒").then(() => document.fonts.ready),
    new Promise(r => setTimeout(r, 6000))
  ]);
  /* 衝到 67% 卡住 1 秒（67 會蹺蹺板、進度條在原地發抖），67 跳兩下，再「啪」一聲衝到 100% */
  A(gsap.timeline({ delay: 0.25 })
    .to(o, { p: 0.67, duration: 0.9, ease: "out", onUpdate: upd, onStart: () => sfx("zip", 0.7) })
    .call(() => {
      pct.innerHTML = `${mark67("67")}%`;
      animate67(pct);
      sfx("wobble");
      A(gsap.fromTo(pct, { scale: 1.3 }, { scale: 1, ...SPRING.springBouncy }));
      if (!FX.reduced) A(gsap.fromTo(fill, { x: 0 }, { x: 4, duration: 1, ease: "tremble" }));
    })
    .to(pct, { y: -36, duration: 0.16, ease: "out", yoyo: true, repeat: 1, onStart: () => sfx("boing", 0.5) }, "+=1")
    .to(pct, { y: -36, duration: 0.16, ease: "out", yoyo: true, repeat: 1, onStart: () => sfx("boing", 0.5) }, "+=0.06"));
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
        A(fadeAway([label, pct, bar], { delay: 0.25, stagger: 0.03 }));
        wait(0.62, () => { ST.locked = false; go(sceneMembers, null); });
      }
    }));
  });
}

/* =========================================================
   SCENE 01 成員登場：照 GTA V 的開頭做
   - 聲音直接用原片：開頭警車燈＋通緝星星 → 第 1 個人（原片的黃色 logo）→ 後面 4 個人一個一個滑進來（原片的藍色 logo 那段複製 4 次）
     → 最後一個人消失、燈光淡掉。剪接用 tools/build_gta_intro.py 做的，接點都在沒聲音的地方、波形是連續的，不會斷
   - 全黑等一下下（GTA.boom）→「JOYSTUDIO」從正中間炸出來；爆炸聲也接在同一個音軌後面，炸開那一格就是聲音的第一下
   - 背景的警車燈光也是原片：縮成 64×36 一格一格排在 assets/gta_lights.jpg，畫的時候再放大（本來就很糊，放大看不出來）
     原片的 logo、右上角的星星、中間那顆星星都已經挖掉，換成下面自己畫的
   - 整幕跟著「聲音播到第幾秒」走（SFX.track），不會越播越不同步
   下面寫的時間都是「原片」的秒數；GTA.A 之後那段每重複一次就往後加 GTA.L
   ========================================================= */
const GTA = { dur: 21.4212, boom: 22.0212, end: 26.8212, A: 11.6724, L: 1.9856, fps: 30, frames: 643, cols: 32, w: 64, h: 36, cw: 64, ch: 40 };
const GTA_IMG = new Image();
GTA_IMG.src = "assets/gta_lights.jpg";
const JOY = "JOYSTUDIO";
const JOY_HOLD = 3.3;   /* 炸出來之後停多久才換下一幕 */
if (document.fonts) document.fonts.load('200px "JoyHeavy"', JOY).catch(() => {});
/* 右上角的通緝星星，原片逐格量出來的：[時間, 幾顆（靠右排）, 1 亮／0 暗] */
const GTA_WANTED = [[3.333, 2, 1], [3.733, 2, 0], [4.133, 3, 1], [4.467, 3, 0], [4.8, 3, 1], [5.133, 3, 0],
  [5.467, 4, 1], [5.733, 4, 0], [6.0, 4, 1], [6.267, 4, 0], [6.533, 4, 1], [6.8, 4, 0],
  [7.067, 5, 1], [7.267, 5, 0], [7.467, 5, 1], [7.667, 5, 0], [7.867, 5, 1]];
/* 每個人的牌子：第 1 個照原片的黃色 logo（黑字）、第 2 個照藍色 logo（黑字加白邊），後面三個同樣做法換顏色 */
const GTA_LOOKS = [{ bg: "#FCAF17" }, { bg: "#1453AB", rim: true }, { bg: "#D8262C", rim: true }, { bg: "#1F9A4C", rim: true }, { bg: "#7E3BD0", rim: true }];
const GTA_STAR = `<svg viewBox="0 0 100 100"><path d="${starPath(50, 53, 45, 19)}" fill="#fff" stroke="#111" stroke-width="7"/></svg>`;

function sceneMembers() {
  ST.scene = "members";
  ST.locked = true;
  const root = el("div", "gta", null, sceneEl);

  /* 警車燈光：64×36 的小畫布，CSS 放大到整個畫面（瀏覽器放大時會自己抹平） */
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

  /* 通緝星星（靠右排，跟原片同樣位置、同樣大小）、飛出去的那顆、中間那顆 */
  const hud = el("div", "gta-hud", `<i>${GTA_STAR}</i>`.repeat(5), root);
  const slots = $$("i", hud);
  const flyer = el("div", "gta-fx", GTA_STAR, root);
  const mid = el("div", "gta-fx", GTA_STAR, root);
  gsap.set(slots, { autoAlpha: 0 });
  gsap.set([flyer, mid], { xPercent: -50, yPercent: -50, autoAlpha: 0 });

  /* 五張名牌：原片 logo 的位置（畫面正中間），外號和介紹在下面 */
  const cards = MEMBERS.map((m, i) => {
    const look = GTA_LOOKS[i % GTA_LOOKS.length];
    const c = el("div", "gta-card", `
      <div class="gta-badge${look.rim ? " rim" : ""}"><span class="gta-name" data-t="${esc(m.name)}">${esc(m.name)}</span><i class="gta-bstar">${GTA_STAR}</i></div>
      <div class="gta-cap"><span>${esc(m.nick)}</span><i>${GTA_STAR}</i><span>${mark67(m.bio)}</span></div>`, root);
    $(".gta-badge", c).style.setProperty("--c", look.bg);
    gsap.set(c, { x: 960, y: 500, xPercent: -50, yPercent: -50, autoAlpha: 0 });
    animate67(c);
    return c;
  });
  /* 滑動時的動態模糊：只往左右糊（SVG 濾鏡），停下來就拿掉 */
  const blurOK = !FX.low && !FX.reduced;
  el("div", "gta-defs", `<svg width="0" height="0">${cards.map((_, i) =>
    `<filter id="gtaMB${i}" x="-60%" y="-10%" width="220%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0"/></filter>`).join("")}</svg>`, root);
  const fe = cards.map((_, i) => $(`#gtaMB${i} feGaussianBlur`, root));

  /* JOYSTUDIO：字（一個字母一個 span，才能從中間炸開）＋後面的光 */
  const nSpark = FX.low ? 14 : 28;
  const joy = el("div", "joy", `<div class="joy-halo"></div><canvas class="joy-glow"></canvas><canvas class="joy-ring"></canvas><canvas class="joy-ring"></canvas>
    <div class="joy-streak"></div>${'<i class="joy-spark"></i>'.repeat(nSpark)}
    <div class="joy-word" aria-label="${JOY}">${[...JOY].map(c => `<span>${c}</span>`).join("")}</div>`, root);
  const word = $(".joy-word", joy), letters = $$(".joy-word span", joy), sparks = $$(".joy-spark", joy);
  const [halo, glow, streak] = [".joy-halo", ".joy-glow", ".joy-streak"].map(q => $(q, joy));
  const rings = $$(".joy-ring", joy);
  const radial = (cv, n, stops) => {
    cv.width = cv.height = n;
    const g = cv.getContext("2d"), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  };
  radial(glow, 512, [[0, "#fff"], [0.09, "rgba(255,252,244,.9)"], [0.24, "rgba(255,236,210,.4)"], [0.5, "rgba(225,232,255,.1)"], [1, "rgba(225,232,255,0)"]]);
  rings.forEach(r => radial(r, 768, [[0, "rgba(255,255,255,0)"], [0.72, "rgba(255,255,255,0)"], [0.9, "rgba(255,255,255,.06)"], [0.98, "rgba(255,255,255,.9)"], [1, "rgba(255,255,255,0)"]]));
  gsap.set([halo, glow, streak, ...rings, word], { xPercent: -50, yPercent: -50 });
  gsap.set([halo, glow, streak, ...rings, ...sparks], { autoAlpha: 0 });
  gsap.set(rings, { scale: 0.04 });
  gsap.set(sparks, { yPercent: -50 });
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

  const tl = A(gsap.timeline({ paused: true, onUpdate: () => { const t = tl.time(); drawLights(t); motionBlur(t); } }));
  /* 從原本的桌布淡進黑畫面（原片開頭有 0.7 秒沒聲音），蓋住以後就把桌布停掉省顯卡 */
  tl.fromTo(root, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, ease: "none" }, 0);
  tl.call(() => WALL.pause(true), [], 0.6);

  /* 通緝星星一顆一顆加、一閃一閃 */
  GTA_WANTED.forEach(([t, n, on]) => tl.set(slots, { autoAlpha: (k) => (k >= 5 - n ? (on ? 1 : 0.28) : 0) }, t));
  /* 8.63：最左邊那顆飛出去 → 8.8：鏡頭一閃，星星到了正中間 */
  tl.set(slots[0], { autoAlpha: 0 }, 8.633)
    .fromTo(flyer, { x: 1649, y: 88, scale: 1, rotation: 0, autoAlpha: 1 },
      { x: 1284, y: 354, scale: 2.6, rotation: -80, duration: 0.167, ease: "power2.in", immediateRender: false }, 8.633)
    .set([flyer, ...slots], { autoAlpha: 0 }, 8.8);

  /* 中間那顆星星慢慢飄到第一張名牌的星星那裡、變得一樣大，9.9 名牌「啪」出現，星星剛好變成名牌上的那顆 */
  const fs = rectOf($(".gta-bstar", cards[0]));
  const dest = { x: fs.x + fs.w / 2, y: fs.y + fs.h / 2, s: fs.w / 32 };
  tl.fromTo(mid, { x: 960, y: 540, scale: 1.9, autoAlpha: 1 }, { scale: 1.15, duration: 0.25, ease: "out", immediateRender: false }, 8.8)
    .to(mid, { x: 960 + (dest.x - 960) * 0.08, y: 540 + (dest.y - 540) * 0.08, duration: 0.6, ease: "sine.inOut" }, 9.05)
    .to(mid, { x: dest.x, y: dest.y, scale: dest.s, duration: 0.25, ease: "power2.in" }, 9.65)
    .set(mid, { autoAlpha: 0 }, 9.9)
    .set(cards[0], { autoAlpha: 1 }, 9.9);

  /* 每個人在畫面上的時候都慢慢放大一點點（不會死死地停著） */
  const hold = (c, from, to) => tl.fromTo(c, { scale: 1 }, { scale: 1.025, duration: to - from, ease: "none", immediateRender: false }, from);
  hold(cards[0], 9.9, 11.68);
  /* 換人（原片第 2 個 logo 那段，重複 4 次）：上一個往左甩出去（越來越快）→ 黑一下 → 下一個從右邊衝進來、12.0 撞到定位＋閃光 */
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
  /* 最後一個人直接消失（原片也是一刀切掉），燈光自己淡掉 */
  tl.set(cards[cards.length - 1], { autoAlpha: 0 }, 13.79 + (cards.length - 2) * GTA.L);

  /* 全黑等一下下 → 「JOYSTUDIO」從正中間炸出來（B ＝ 爆炸聲的第一下） */
  const B = GTA.boom;
  /* force3D：這些東西動完也一直留在顯示卡上，不然每一小段動完都要重畫一次整片（會頓一下） */
  tl.set(joy, { display: "block" }, B);
  if (FX.reduced) {
    /* 減少動態：不炸、不震，字和光淡淡地出來 */
    tl.fromTo(word, { scale: 0.96, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, force3D: true, duration: 0.6, ease: "out", immediateRender: false }, B)
      .fromTo(halo, { autoAlpha: 0 }, { autoAlpha: 1, force3D: true, duration: 0.8, ease: "out", immediateRender: false }, B);
  } else {
    /* 字母一開始全部擠在正中間、很小、歪歪的 → 一下子炸開到自己的位置（大小會稍微衝過頭再回來） */
    const ROT = [-26, 17, -11, 23, -19, 13, -24, 9, 21], LIFT = [-34, 22, -16, 30, -8, 26, -28, 12, -20];
    const toMid = (t) => word.offsetWidth / 2 - (t.offsetLeft + t.offsetWidth / 2);
    tl.fromTo(letters, { x: (i, t) => toMid(t) * 0.9, y: (i) => LIFT[i % 9], rotation: (i) => ROT[i % 9] },
      { x: 0, y: 0, rotation: 0, force3D: true, duration: 0.8, ease: "expo.out", immediateRender: false }, B)
      .fromTo(letters, { scale: 0.12 }, { scale: 1, force3D: true, duration: 0.6, ease: "back.out(1.8)", immediateRender: false }, B);
    /* 中間一團白光、兩圈衝擊波、一條橫的藍色光痕、火花往外噴 */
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
    /* 鏡頭被震一下（越震越小） */
    [[16, -10], [-13, 9], [10, 7], [-8, -6], [6, 4], [-4, -3], [2, 2], [0, 0]].forEach(([x, y], k) =>
      tl.to(joy, { x, y, force3D: true, duration: 0.045, ease: "sine.inOut" }, B + 0.02 + k * 0.045));
  }
  /* 後面留一圈暖暖的光，字慢慢推近 */
  if (!FX.reduced) tl.fromTo(halo, { autoAlpha: 0 }, { autoAlpha: 1, force3D: true, duration: 0.6, ease: "out", immediateRender: false }, B + 0.05);
  tl.fromTo(word, { scale: 1 }, { scale: 1.05, force3D: true, duration: JOY_HOLD + 0.7, ease: "none", immediateRender: false }, B)
    .set({}, {}, B + JOY_HOLD + 0.7);

  const clock = SFX.track("gtaIntro");
  let done = false;
  /* 換下一幕（黑幕蓋上來的這 0.4 秒字還是繼續推近；爆炸聲的尾巴讓它自己放完） */
  const finish = () => {
    if (done) return;
    done = true;
    WALL.pause(false);
    ST.locked = false;
    go(sceneIntro, "E");
  };
  /* 每一格都問聲音播到哪裡了，畫面就跳到那裡（預熱的時候不管，預熱會自己跳） */
  const tick = () => {
    if (FX.warming) return;
    const t = clock.time();
    tl.time(Math.min(t, tl.duration()));
    if (t >= B + JOY_HOLD) finish();
  };
  gsap.ticker.add(tick);
  onLeave(() => {
    gsap.ticker.remove(tick);
    if (!done) clock.stop();   /* 中途跳走（開發面板）才把聲音關掉 */
    WALL.pause(false);
  });
  return tl;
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
  optical(hero);
  const q = chars[chars.length - 1];
  const sub = el("div", "abs center-x hero-sub", `<span>${esc(INTRO.sub)}</span>`, sceneEl);
  const pill = $("span", sub);
  const lines = el("div", "hero-lines", INTRO.lines.map(l => `<p>${phraseHTML(l)}</p>`).join(""), sceneEl);
  const ps = $$("p", lines);
  opticalRel(ps);
  gsap.set([pill, ...ps, q], { autoAlpha: 0 });

  /* 大標題從下面對焦浮上來（一波一波、越來越快），「？」最後從天上掉下來砸在最後面 */
  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(rise(chars.slice(0, -1), { dist: 70, duration: 1, stagger: { amount: 0.42, ease: "power1.out" }, sound: "tap", vol: 0.6 }));
  dropIn(tl, q, "-=0.45");
  tl.call(() => { shake(30); sfx("slam", 0.8); const c = centerOf(q); burst(c.x, c.y + 40, 26); }, [], "-=" + (SPRING.springBouncy.duration + 0.07))
    .call(() => wiggle(q, 8, 1.4, 3.2))
    /* 副標題的膠囊從中間往兩邊打開 */
    .fromTo(pill, { autoAlpha: 1, clipPath: "inset(0% 50% 0% 50% round 999px)" },
      { clipPath: "inset(0% 0% 0% 0% round 999px)", duration: 0.8, ease: "expo", clearProps: "clipPath", onStart: () => sfx("swish", 0.5) }, "-=0.6")
    .add(rise(ps, { stagger: 0.22, dist: 30, sound: "tap", vol: 0.4 }), "-=0.45")
    .call(() => button("開始逼問 ▶", 960, 975, (b) => go(sceneProfile, "A", centerOf(b)), { cls: "yellow" }), [], "+=0.3");
}

/* =========================================================
   SCENE 03 受訪者介紹
   ========================================================= */
function sceneProfile() {
  ST.scene = "profile";
  letterbox(false);
  setBg(C.cream);
  ambient(10);
  const title = el("div", "abs title pf-title", `今天的倒楣鬼是${"<span class=\"dotc\">·</span>".repeat(6)}`, sceneEl);
  const tags = el("div", "tags", PROFILE.tags.map(t => `<div class="tag"><span class="ic">${t.icon}</span><span>${esc(t.text)}</span></div>`).join(""), sceneEl);
  const tagEls = $$(".tag", tags);

  const card = el("div", "card", `
    <i class="card-tape"></i>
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
  const dots = $$(".dotc", title);
  gsap.set([...tagEls, ...rows, rarity, anon, card, ...dots], { autoAlpha: 0 });

  const tl = A(gsap.timeline({ delay: 0.2 }));
  tl.fromTo(title, { x: -60, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.8, ease: "expo", onStart: () => sfx("swish") })
    .fromTo(dots, { autoAlpha: 0, y: -40 }, { autoAlpha: 1, y: 0, ...SPRING.springBouncy, stagger: { each: 0.2, onStart: () => sfx("blip", 0.6) } }, "-=0.4")
    /* 角色卡：從下面、往後仰的角度立起來（像從桌上拿起一張卡） */
    .fromTo(card, { autoAlpha: 0, y: 150, rotationX: 24, rotationY: -14, scale: 0.92, transformPerspective: 1600 },
      { autoAlpha: 1, y: 0, rotationX: 0, rotationY: 0, scale: 1, rotation: 2, ...SPRING.springSlow, duration: 1.1, onStart: () => sfx("flip") }, "-=0.9")
    .call(() => sfx("thud", 0.6), [], "-=0.55")
    .fromTo(shine, { x: -300 }, { x: 1000, duration: 0.8, ease: "inOut", onStart: () => sfx("shine") }, "-=0.5")
    .add(slam(rarity, { rotation: 0 }), "<")
    .fromTo(tagEls, { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.7, ease: "expo", stagger: { each: 0.1, onStart: () => sfx("tap", 0.5) } }, "<0.1")
    .fromTo(rows, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "expo", stagger: { each: 0.08, onStart: () => sfx("tap", 0.4) } }, "<0.1")
    .call(() => {
      /* 數字跳動：兩個數字一起跳，只讓第一個響、而且只響 10 下，不然會嗶個不停 */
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
    /* 數字跳完，卡片下面的小字才安靜地解碼出來 */
    .fromTo(anon, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "out", onStart: () => sfx("blip", 0.4) }, "+=1.35")
    .to(anon, { scrambleText: { text: PROFILE.anon, chars: "▓▒░", speed: 0.5, revealDelay: 0.25 }, duration: 0.9, ease: "none" }, "<")
    .call(() => button("然後咧 ▶", 1510, 990, () => go(sceneSchool, "B"), { cls: "small" }), [], "-=0.3");
  if (!FX.reduced) wait(5, () => A(gsap.to(card, { y: -12, duration: 2.2, ease: "sine.inOut", yoyo: true, repeat: -1 })));

  /* 滑鼠在畫面上移動：角色卡跟著微微轉向（像拿在手上看） */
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

/* =========================================================
   SCENE 03-B 學校小檔案
   ========================================================= */
function sceneSchool() {
  ST.scene = "school";
  letterbox(false);
  setBg(C.cream);
  ambient(10);
  const title = el("div", "abs title sc-title", esc("溪湖高中到底是何方神聖？"), sceneEl);
  const cols = [C.yellow, C.sky, C.coral];
  const rots = [-2, 1.5, -1.5];
  const cards = SCHOOL.map((s, i) => {
    /* 小字：\n 是建議換行的地方，其他只在標點換行；大字裡的數字會從 0 跳上去 */
    const small = s.small.split("\n").map(phraseHTML).join("<br>");
    const num = s.big.match(/\d+/);
    const big = num && num[0] !== "67" ? esc(s.big).replace(num[0], `<span class="num" data-n="${num[0]}">0</span>`) : mark67(s.big);
    const c = el("div", "stat-card", `<div class="big">${big}</div><div class="small">${small}</div>${s.icon ? `<div class="stat-icon">${s.icon}</div>` : ""}`, sceneEl);
    c.style.left = 130 + i * 570 + "px";
    c.style.setProperty("--tint", cols[i]);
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
  const note = el("div", "abs src-note", "資料來源：溪湖高中招生簡介（不是我們亂掰的）", sceneEl);
  gsap.set(note, { autoAlpha: 0 });
  const chars = split(title);
  optical(title);
  const tl = A(gsap.timeline({ delay: 0.2 }));
  tl.add(rise(chars, { stagger: { amount: 0.5, ease: "power1.in" }, dist: 40, sound: "tap", vol: 0.5 }))
    /* 三張卡像發牌一樣一張一張放到桌上 */
    .fromTo(cards, { autoAlpha: 0, y: 160, scale: 0.9, rotation: (i) => rots[i] * 4 },
      { autoAlpha: 1, y: 0, scale: 1, rotation: (i) => rots[i], ...SPRING.springPop, duration: 0.8, stagger: { each: 0.14, onStart: () => sfx("swish", 0.5), onComplete: () => sfx("tap", 0.7) } }, "-=0.3")
    .call(() => shake(10), [], "-=0.3")
    .call(() => {
      $$(".num", sceneEl).forEach(n => {
        const o = { v: 0 }, to = +n.dataset.n;
        A(gsap.to(o, { v: to, duration: 1.1, ease: "expo", onUpdate: () => { n.textContent = Math.round(o.v); } }));
      });
    }, [], "-=0.45")
    .fromTo(icons, { autoAlpha: 0, scale: 0.5, rotation: -30 }, { autoAlpha: 1, scale: 1, rotation: 12, ...SPRING.springBouncy, stagger: { each: 0.12, onStart: () => sfx("pop", 0.5) } }, "<")
    .call(() => { if (!FX.reduced) icons.forEach((ic, i) => A(gsap.to(ic, { y: -10, rotation: 6, duration: 1.6 + i * 0.25, ease: "sine.inOut", yoyo: true, repeat: -1 }))); })
    .add(rise(note, { dist: 20, sound: "swish", vol: 0.4 }), "-=0.4")
    .call(() => button("然後咧 ▶", 1640, 985, () => go(sceneKickoff, "E"), { cls: "small" }));
}

/* =========================================================
   SCENE 03-C 大轉場：開始採訪囉！（自動接到十題選單，空白鍵可以直接跳過）
   電影開頭的倒數片頭：圓圈＋十字線，一道光掃一圈換一個數字 3 → 2 → 1
   ========================================================= */
function sceneKickoff() {
  ST.scene = "kickoff";
  letterbox(false);
  setBg(C.navy);
  /* 字後面一團柔和的光暈：開拍時從中間綻開，之後慢慢呼吸（不用放射線，太像以前的綜藝節目）
     光畫在小畫布上再放大（會從很小長到很大，用 CSS 漸層的話內顯會一直重畫） */
  const glow = el("div", "abs ko-glow", `<canvas></canvas><canvas class="ko-glow-core"></canvas>`, sceneEl);
  const [gMain, gCore] = $$("canvas", glow);
  paintRadial(gMain, 256, [[0, "rgba(255,107,44,.55)"], [0.3, "rgba(255,61,154,.3)"], [0.62, "rgba(123,77,255,.1)"], [1, "rgba(123,77,255,0)"]]);
  paintRadial(gCore, 256, [[0, "rgba(255,255,255,.9)"], [0.3, "rgba(255,226,140,.5)"], [0.7, "rgba(255,210,63,.12)"], [1, "rgba(255,210,63,0)"]]);
  gsap.set(glow, { x: 960 - 800, y: 560 - 800, autoAlpha: 0 });

  const leader = el("div", "abs leader", `<div class="ld-sweep"></div><i class="ld-ring r1"></i><i class="ld-ring r2"></i><i class="ld-h"></i><i class="ld-v"></i><div class="ld-num">3</div>`, sceneEl);
  const num = $(".ld-num", leader);
  const rec = el("div", "abs ko-rec", "<i></i>REC", sceneEl);
  const line1 = el("div", "abs center-x ko-line1", esc("開始採訪囉"), sceneEl);
  const chars = split(line1);
  const bang = el("span", "ko-bang", "！", line1);
  gsap.set([rec, ...chars, bang, leader], { autoAlpha: 0 });

  let done = false;
  const finish = () => { if (done) return; done = true; ST.skip = null; tl.kill(); go(sceneMenu, "D"); };
  ST.skip = finish;

  const BEAT = 0.42;
  const tl = A(gsap.timeline({ delay: 0.1 }));
  /* 1. 倒數片頭：每 0.42 秒掃一圈、換一個數字 */
  tl.fromTo(leader, { autoAlpha: 0, scale: 1.06 }, { autoAlpha: 1, scale: 1, duration: 0.3, ease: "out" }, 0);
  ["3", "2", "1"].forEach((d, k) => {
    tl.call(() => { num.textContent = d; sfx(k === 2 ? "tickHi" : "tick"); }, [], k * BEAT)
      .fromTo(num, { scale: 1.16, autoAlpha: 0.5 }, { scale: 1, autoAlpha: 1, duration: 0.3, ease: "expo" }, k * BEAT)
      .fromTo(leader, { "--a": "0deg" }, { "--a": "360deg", duration: BEAT, ease: "none" }, k * BEAT);
  });
  const T1 = 3 * BEAT;
  /* 2. 片頭往鏡頭衝過來散掉 → 一圈光波 → 放射線轉開、REC 亮起來 */
  tl.to(leader, { scale: 1.7, autoAlpha: 0, duration: 0.34, ease: "dive" }, T1)
    .call(() => { sfx("boom", 0.6); flash(0.45); ripple(960, 540, { size: 420, scale: 5 }); }, [], T1 + 0.28)
    .fromTo(glow, { autoAlpha: 0, scale: 0.35 }, { autoAlpha: 1, scale: 1, duration: 1.2, ease: "expo" }, T1 + 0.28)
    .fromTo(rec, { autoAlpha: 0, x: -40 }, { autoAlpha: 1, x: 0, duration: 0.6, ease: "expo", onStart: () => sfx("swish", 0.5) }, T1 + 0.32)
    .call(() => {
      if (!FX.reduced) A(gsap.to(glow, { scale: 1.07, autoAlpha: 0.82, duration: 2.4, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 1.2 }));
      A(gsap.to($("i", rec), { autoAlpha: 0.2, duration: 0.5, repeat: -1, yoyo: true, ease: "steps(1)" }));
    }, [], T1 + 0.32)
  /* 3. 開始採訪囉：一個字一個字浮上來 */
    .add(rise(chars, { dist: 110, ...SPRING.springPop, stagger: 0.06, sound: "pip", vol: 0.7 }), T1 + 0.38);
  /* 4. 「！」從天上掉下來砸在最後面，前面的字被震得跳一下 */
  dropIn(tl, bang, T1 + 0.72, -720);
  tl.call(() => {
    sfx("slam", 0.7);
    const c = { x: centerOf(bang).x, y: centerOf(line1).y };
    burst(c.x, c.y, 30, 1.1);
    confetti(30, true);
    /* 「！」砸下來那一下，光暈跟著亮一下 */
    const core = $(".ko-glow-core", glow);
    if (core) A(gsap.fromTo(core, { autoAlpha: 1, scale: 0.9 }, { autoAlpha: 0, scale: 1.25, duration: 0.9, ease: "out" }));
    shake(24);
  }, [], T1 + 0.72 + 0.46)
    .to(chars, { y: -30, duration: 0.14, ease: "out", yoyo: true, repeat: 1, stagger: { each: 0.035, from: "end" } }, T1 + 0.72 + 0.46)
    .call(() => sfx("airhorn"), [], T1 + 0.72 + 0.5)
  /* 5. 收掉 → 十題選單 */
    .to([line1, rec], { autoAlpha: 0, scale: 0.97, duration: 0.35, ease: "out" }, T1 + 2.25)
    .call(finish, [], T1 + 2.3);
}

/* 小畫布畫一團圓形的光（再用 CSS 放大） */
function paintRadial(cv, n, stops) {
  cv.width = cv.height = n;
  const g = cv.getContext("2d"), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
}

/* =========================================================
   SCENE 04 十題選單：十張用膠帶貼在牆上的海報
   ========================================================= */
const CARD_COLORS = [C.coral, C.sky, C.yellow, C.white, C.orange];
const CARD_W = 300;
/* 每張海報貼得有點歪 */
const CARD_ROT = [-3, 2, -1.5, 3, -2.5, 1.5, -3, 2.5, -1, 3];
/* 「已看」：噴在海報右上角的泡泡字，每張的立體顏色不一樣 */
const SEEN_TINTS = [C.coral, C.sky, C.lime, C.orange, C.yellow, C.blue, C.coral, C.lime, C.sky, C.orange];
const SEEN_ROT = [-12, 8, -6, 10, -9, 6, -14, 9, -5, 12];
const SEEN_SPOT = { x: CARD_W - 34, y: 22 };

/* 題目卡：滑鼠在卡片上移動 → 卡片朝滑鼠的方向微微傾斜（像拿在手上的實體卡） */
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
  letterbox(false);
  ST.menuReached = true;
  setBg(C.cream);
  ambient(10);
  const first = !ST.menuShown;
  ST.menuShown = true;

  const left = 10 - ST.seen.size;
  const title = el("div", "abs title mn-title" + (first ? "" : " again"),
    esc(first ? "我們問了這些，先看哪一題？" : left > 0 ? `還剩 ${left} 題，下一題看哪個？` : "十題都看完了！"), sceneEl);
  const grid = el("div", "grid", null, sceneEl);
  const cards = QUESTIONS.map((q, i) => {
    const row = Math.floor(i / 5), col = i % 5;
    const ci = (i + row * 2) % 5;
    const c = el("div", "qcard", `<div class="qn">Q${q.id}</div><div class="qs">${esc(q.short).replace(/\n/g, "<br>")}</div>`, grid);
    c.style.left = col * 340 + "px";
    c.style.top = row * 380 + "px";
    c.style.setProperty("--tint", CARD_COLORS[ci]);
    gsap.set(c, { rotation: CARD_ROT[i] });
    c.dataset.color = CARD_COLORS[ci];
    c.dataset.id = q.id;
    c.setAttribute("role", "button");
    if (ST.seen.has(q.id)) {
      /* 看過的題目：右上角噴一個「已看」 */
      const st = el("div", "seen-tag", "<b>已看</b>", c);
      st.style.left = SEEN_SPOT.x + "px";
      st.style.top = SEEN_SPOT.y + "px";
      st.style.setProperty("--tint", SEEN_TINTS[i]);
      st.dataset.rot = SEEN_ROT[i];
      gsap.set(st, { xPercent: -50, yPercent: -50, rotation: SEEN_ROT[i] });
      /* 剛看完的這張先維持原本的顏色，等章蓋下去才變灰 */
      if (q.id === ST.justSeen) gsap.set(st, { autoAlpha: 0 });
      else c.classList.add("seen");
    }
    c.addEventListener("click", () => openQuestion(q.id));
    if (FINE && !FX.reduced) tiltOnHover(c);
    return c;
  });
  gsap.set(cards, { transformPerspective: 900 });

  /* 進度條：從看這題之前的數字開始，再長到現在的數字（重看舊題目不會多算） */
  const prevN = Math.max(0, ST.seen.size - (ST.justSeen && ST.newSeen ? 1 : 0));
  const prog = el("div", "abs progress", `<span class="ptxt">已看 ${prevN} / 10</span><div class="pbar"><div class="pfill"></div></div>`, sceneEl);
  const ptxt = $(".ptxt", prog);
  gsap.set($(".pfill", prog), { width: prevN * 10 + "%" });

  const tl = A(gsap.timeline());
  tl.add(rise(split(title), { stagger: { amount: 0.4 }, dist: 34, sound: "tap", vol: 0.5 }));
  optical(title);
  if (first) {
    /* 第一次：十張卡從中間往外一波一波冒出來 */
    tl.fromTo(cards, { autoAlpha: 0, y: 70, scale: 0.86 },
      { autoAlpha: 1, y: 0, scale: 1, ...SPRING.springPop, stagger: { each: 0.05, grid: [2, 5], from: "center", onStart: () => sfx("tap", 0.6) } }, "-=0.35");
  } else {
    /* 看完一題回來：剛看完的卡先大大的停在畫面中央，再飛回自己的位置；其他卡從它旁邊一圈一圈冒出來 */
    const back = cards.find(c => +c.dataset.id === ST.justSeen);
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
          /* 印章：往下蓋（越來越快）→ 碰到卡片那一下才有聲音、卡片才變灰 */
          A(gsap.timeline()
            .fromTo(st, { autoAlpha: 0, scale: 1.8, rotation: +st.dataset.rot - 26 }, { autoAlpha: 1, scale: 1, rotation: +st.dataset.rot, duration: 0.2, ease: "power2.in" })
            .call(() => { back.classList.add("seen"); shake(12); sfx("stamp"); })
            .to(st, { scale: 0.95, duration: 0.06, ease: "out" })
            .to(st, { scale: 1, ...SPRING.springPop }));
        }, [], 1.05);
    }
  }
  tl.fromTo(prog, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: "expo" }, "<")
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
      /* 卡片輕輕上下浮（用 yPercent，不會跟進場、滑鼠傾斜打架） */
      if (!FX.reduced) cards.forEach((c, i) => A(gsap.to(c, { yPercent: R(-3, -1.5), duration: R(1.8, 2.6), ease: "sine.inOut", yoyo: true, repeat: -1, delay: i * 0.08 })));
      ST.justSeen = null;
      if (ST.seen.size === 10 && !ST.unlocked) wait(0.6, ST.mouthShown ? unlockSequence : mouthStats);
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
  wait(0.15, () => sfx("zip", 0.7));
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
    /* 鏡片在長大的時候，背後的桌布就先換成這一題的顏色：鏡片淡掉時底下已經是同一個顏色，不會先閃回選單的紫色 */
    .call(() => setBg(color, 0.6), [], v === 0 ? 0.2 : 0.3)
    .call(() => { clearScene(); sceneQuestion(id, color); L.el.style.clipPath = "none"; })
    .to(L.el, { autoAlpha: 0, duration: 0.6, ease: "out", onComplete: () => { L.el.remove(); ST.locked = false; } })
    .fromTo([sceneEl, decoEl], { scale: 1.04, willChange: "transform" }, { scale: 1, duration: 0.9, ease: "expo", immediateRender: false, clearProps: "transform,willChange" }, "<");
}

/* =========================================================
   SCENE 05/06 問題＋學長回答
   ========================================================= */
function centerText(node) {
  node.style.top = Math.max(150, (1080 - node.offsetHeight) / 2 - 70) + "px";
}

/* 每一題的標題都用不同方式登場（index = 題號 - 1） */
const Q_INTRO = [
  /* Q1 打字機：一個字一個字出現 */
  (c) => gsap.timeline()
    .fromTo(c, { autoAlpha: 0, scale: 1.25 }, { autoAlpha: 1, scale: 1, duration: 0.22, ease: "out", stagger: { each: 0.06, onStart: () => sfx("type") } }),
  /* Q2 翻牌：每個字從上面翻下來 */
  (c) => gsap.timeline().call(() => sfx("flip"))
    .fromTo(c, { rotationX: -95, autoAlpha: 0, transformOrigin: "50% 0%", transformPerspective: 600 }, { rotationX: 0, autoAlpha: 1, ...SPRING.springPop, stagger: { each: 0.045, onStart: () => sfx("tap", 0.6) } }),
  /* Q3 輸送帶：整排從左邊滑進來 */
  (c) => gsap.timeline().call(() => sfx("whoosh"))
    .fromTo(c, { x: -900, skewX: 24, autoAlpha: 0 }, { x: 0, skewX: 0, autoAlpha: 1, duration: 0.9, ease: "expo", stagger: { each: 0.03, from: "end" } })
    .call(() => sfx("thud", 0.7), [], "-=0.45"),
  /* Q4 散開的字被吸回來 */
  (c) => gsap.timeline().call(() => sfx("zip"))
    .fromTo(c, { x: () => R(-700, 700), y: () => R(-380, 380), rotation: () => R(-120, 120), scale: () => R(0.4, 1.6), autoAlpha: 0 },
      { x: 0, y: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 1, ease: "expo", stagger: { each: 0.02, from: "random" } })
    .call(() => { sfx("thud"); shake(12); }, [], "-=0.5"),
  /* Q5 一個字一個字砸下來 */
  (c) => slam(c, { stagger: 0.06 }),
  /* Q6 波浪：從中間往兩邊彈起來 */
  (c) => gsap.timeline()
    .fromTo(c, { y: 120, scaleY: 0.5, autoAlpha: 0 }, { y: 0, scaleY: 1, autoAlpha: 1, ...SPRING.springBouncy, stagger: { each: 0.04, from: "center", onStart: () => sfx("blip", 0.5) } }),
  /* Q7 旋轉門：每個字轉半圈進來 */
  (c) => gsap.timeline().call(() => sfx("flip"))
    .fromTo(c, { rotationY: -180, scale: 0.6, autoAlpha: 0, transformPerspective: 600 }, { rotationY: 0, scale: 1, autoAlpha: 1, ...SPRING.springPop, duration: 0.8, stagger: { each: 0.04, onComplete: () => sfx("tap", 0.5) } }),
  /* Q8 俄羅斯方塊：從畫面上方外面、不同高度掉下來，「喀」一聲卡進位置 */
  (c) => gsap.timeline().call(() => sfx("drop", 0.7))
    .fromTo(c, { y: () => -R(900, 1300), autoAlpha: 1 }, { y: 0, duration: 0.6, ease: "power2.in", stagger: { each: 0.05, from: "random", onComplete: () => sfx("tap", 0.8) } })
    .call(() => shake(10)),
  /* Q9 從兩邊 Q 彈出來 */
  (c) => gsap.timeline()
    .fromTo(c, { scale: 0.3, rotation: () => R(-60, 60), autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, ...SPRING.springBouncy, stagger: { each: 0.04, from: "edges", onStart: () => sfx("pop", 0.5) } }),
  /* Q10 浮上來，再用螢光筆畫底線 */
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
/* 每一題角落的主題小圖示（放在一個白色的圓貼紙裡） */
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
  opticalLines(chars);
  /* 學長「正在輸入……」的泡泡（像 iMessage 的三個點） */
  const bubble = el("div", "abs bubble", "<i></i><i></i><i></i>", sceneEl);
  gsap.set(bubble, { autoAlpha: 0 });
  const icon = el("div", "abs q-icon", `<span>${Q_ICON[(id - 1) % Q_ICON.length]}</span>`, sceneEl);
  gsap.set(icon, { autoAlpha: 0 });

  const tl = A(gsap.timeline());
  tl.add(slam(badge, { rotation: -4, from: 1.6 }))
    .call(() => { shake(14); wiggle(badge, -2, 2.4, 3.5); })
    .add(Q_INTRO[(id - 1) % Q_INTRO.length](chars, qt), "-=0.25")
    .fromTo(icon, { autoAlpha: 0, scale: 0.6, rotation: -30 }, { autoAlpha: 1, scale: 1, rotation: -6, ...SPRING.springBouncy, onStart: () => sfx("pop") }, "-=0.2")
    .call(() => { if (!FX.reduced) A(gsap.to(icon, { y: -18, rotation: 6, duration: 1.7, ease: "sine.inOut", yoyo: true, repeat: -1 })); })
    .call(() => {
      /* 泡泡＋按鈕當成一組，整組置中、上下對齊（泡泡貼在按鈕左邊） */
      const b = button("學長快講！", 960, 960, () => showAnswer(q, qt, dark), { cls: btnOn(color) });
      const GAP = 26, bw = b.offsetWidth, uw = bubble.offsetWidth, left = 960 - (uw + GAP + bw) / 2;
      gsap.set(b, { x: left + uw + GAP + bw / 2 });
      gsap.set(bubble, { x: left, y: 960 - bubble.offsetHeight / 2 });
      A(gsap.fromTo(bubble, { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 1, scale: 1, ...SPRING.springPop }));
      sfx("blip", 0.6);
      if (!FX.reduced) A(gsap.to($$("i", bubble), { y: -8, opacity: 1, duration: 0.34, ease: "sine.inOut", stagger: { each: 0.14, repeat: -1, yoyo: true } }));
    });
}

function showAnswer(q, qt, dark, opts = {}) {
  $$(".bubble").forEach(b => { gsap.killTweensOf([b, ...$$("i", b)]); gsap.to(b, { autoAlpha: 0, scale: 0.9, duration: 0.2, ease: "out" }); });
  $$(".btn", sceneEl).forEach(b => { gsap.killTweensOf(b); gsap.to(b, { scale: 0.92, autoAlpha: 0, duration: 0.22, ease: "out" }); });
  if (opts.beforeShow) opts.beforeShow();
  const small = el("div", "qtext small", phraseHTML(q.q), sceneEl);
  const panel = el("div", "ans-panel" + (dark ? " dark-panel" : ""), null, sceneEl);
  /* 回答框外面那圈噴漆的框：跟這一題海報的顏色一樣（第 11 題的暗牆用黃色） */
  panel.style.setProperty("--tint", FX.bg === C.navy || FX.bg === C.cream ? C.yellow : FX.bg);
  const view = el("div", "tw-view", null, panel);
  const avatar = el("div", "abs avatar-mini", `<div>${avatarHTML()}</div>`, sceneEl);
  animate67(avatar);
  gsap.set([small, panel, avatar], { autoAlpha: 0 });

  /* 這一題自己的風格：回答框外觀、背景元素、跳字方式、打字音效（js/answers.js） */
  const st = answerStyle(q, panel, avatar);
  /* 先把字排好、量出回答有多長，再決定框框多高：短的回答框框就小一點，放在畫面中間（長篇的第 11 題維持最大、會自動往上捲） */
  const typer = typewriter(view, q.a, { speed: opts.speed, avatar, charIn: st && st.ch, typeSnd: st && st.snd });
  const FULL = 620, TOP = 270, PAD = 72;
  const h = Math.max(300, Math.min(FULL, Math.ceil(typer.inner.offsetHeight) + PAD + 12));
  const top = Math.round(TOP + (FULL - h) / 2);
  Object.assign(panel.style, { height: h + "px", top: top + "px" });
  /* 頭像壓在框框左下角（圓的頂端不會碰到字），小道具放在頭像右下、框框外面，不會蓋到最後一行 */
  avatar.style.top = top + h - 60 + "px";
  const prop = $(".a-prop", sceneEl);
  if (prop) prop.style.top = top + h + 14 + "px";

  /* 回答框登場方式輪流換：從下面、從右邊、放大、從上面翻下來（距離都很短，用彈簧停住） */
  const PANEL_IN = [
    [{ y: 120 }, { y: 0, ...SPRING.springSlow }, "swish"],
    [{ x: 180 }, { x: 0, ...SPRING.springSlow }, "whoosh"],
    [{ scale: 0.9 }, { scale: 1, ...SPRING.springPop }, "boing"],
    [{ rotationX: -24, transformOrigin: "50% 0%", transformPerspective: 1400 }, { rotationX: 0, ...SPRING.springSlow }, "flip"]
  ];
  const pin = PANEL_IN[(q.id || 0) % PANEL_IN.length];
  /* 小圖示要先停掉漂浮動畫再退場（不能在時間軸裡面停，會連退場動畫一起被停掉） */
  const icon = $(".q-icon", sceneEl);
  if (icon) gsap.killTweensOf(icon);
  const tl = A(gsap.timeline());
  tl.to(qt, { y: -200, scale: 0.6, autoAlpha: 0, duration: 0.4, ease: "exit", onStart: () => sfx("zip", 0.6) });
  if (icon) tl.to(icon, { scale: 0.7, autoAlpha: 0, duration: 0.3, ease: "out" }, "<");   /* 第 11 題沒有小圖示 */
  tl.add(rise(small, { dist: 24, sound: false }), "-=0.1")
    .fromTo(panel, { autoAlpha: 0, ...pin[0] }, { autoAlpha: 1, ...pin[1], onStart: () => sfx(pin[2]) }, "<")
    .add(popIn(avatar), "-=0.5")
    .call(() => {
      ST.typer = typer;
      typer.onDone = () => {
        ST.typer = null;
        /* 講完了：學長頭像開心跳一下 */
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
  go(sceneMenu, ST.transI++ % 2 ? "B" : "A", centerOf(b));
}

/* =========================================================
   十題都看完：學長口頭禪統計（約 6 秒，空白鍵可以跳過），接著才解鎖第 11 題
   數字從 data.js 的回答自動算（MOUTH）
   ========================================================= */
function mouthCount() {
  const text = QUESTIONS.map(q => q.a.replace(/\[\[([^|\]]*)\|[^\]]*\]\]/g, "$1")).join("\n");
  return MOUTH.items.map(it => ({ ...it, n: (text.match(new RegExp(it.find, "g")) || []).length }));
}
function mouthStats() {
  if (ST.locked) return;
  ST.mouthShown = true;
  ST.locked = true;
  const items = mouthCount();
  const best = items.reduce((b, it, i) => it.n > items[b].n ? i : b, 0);
  /* 後面的選單整個淡掉、往後退（已看的章、卡片上的字會跟統計卡打架）；統計完再淡回來，接著被吸進第 11 題 */
  const scrim = el("div", "warn-scrim mouth-scrim", null, sceneEl);
  const behind = $$(".grid", sceneEl);
  const fade = $$(".mn-title, .progress", sceneEl);
  const title = el("div", "abs title mouth-title", esc(MOUTH.title), sceneEl);
  const sub = el("div", "abs center-x mouth-sub", esc(MOUTH.sub), sceneEl);
  const tints = [C.yellow, C.sky, C.coral, C.white, C.yellow];
  const n = items.length, G = 40, W = Math.min(380, (1700 - G * (n - 1)) / n);
  const x0 = (1920 - (n * W + (n - 1) * G)) / 2;
  const cards = items.map((it, i) => {
    const c = el("div", "stat-card mouth",
      `<div class="big"><span class="num">0</span><span class="unit">次</span></div><div class="small">${phraseHTML(it.label)}</div>${it.icon ? `<div class="stat-icon">${it.icon}</div>` : ""}`, sceneEl);
    c.style.left = x0 + i * (W + G) + "px";
    c.style.width = W + "px";
    c.style.setProperty("--tint", tints[i % tints.length]);
    return c;
  });
  const nums = cards.map(c => $(".num", c));
  const icons = cards.map(c => $(".stat-icon", c)).filter(Boolean);
  const chars = split(title);
  optical(title);
  gsap.set([scrim, sub, ...cards, ...icons], { autoAlpha: 0 });
  let tag = null;

  let ended = false;
  const done = () => {
    if (ended) return;
    ended = true;
    ST.skip = null;
    const out = [title, sub, ...cards, tag].filter(Boolean);
    gsap.killTweensOf([scrim, ...behind, ...out, ...icons]);
    gsap.timeline()
      /* 只淡出、不縮放：四張卡一起縮放，內顯每一格都要重畫，會卡一下 */
      .to(out, { autoAlpha: 0, duration: 0.3, ease: "out", onStart: () => sfx("zip", 0.6) })
      .to(scrim, { autoAlpha: 0, duration: 0.4, ease: "out" }, 0.15)
      .set(behind, { display: "" }, 0.15)
      .to(behind, { scale: 1, autoAlpha: 1, duration: 0.5, ease: "out" }, 0.15)
      .call(() => { [scrim, ...out].forEach(e => e.remove()); ST.locked = false; unlockSequence(); });
  };

  const tl = A(gsap.timeline({ onComplete: done }));
  tl.to(scrim, { autoAlpha: 1, duration: 0.5, ease: "out" }, 0)
    /* 淡完直接 display: none（只設 visibility 的話，內顯還是會為了後面那十張卡卡一下） */
    .to(behind, { scale: 0.92, autoAlpha: 0, duration: 0.5, ease: "out" }, 0)
    .set(behind, { display: "none" }, 0.5)
    .to(fade, { autoAlpha: 0, duration: 0.3, ease: "out" }, 0)
    .add(rise(chars, { stagger: { amount: 0.35 }, dist: 34, sound: "tap", vol: 0.5 }), 0.15)
    .add(rise(sub, { dist: 20, sound: false }), 0.45)
    /* 卡片像發牌一樣一張一張放下來 */
    .fromTo(cards, { autoAlpha: 0, y: 150, scale: 0.9, rotation: (i) => (i % 2 ? 7 : -7) },
      { autoAlpha: 1, y: 0, scale: 1, rotation: (i) => (i % 2 ? 1.5 : -1.5), ...SPRING.springPop, duration: 0.8, stagger: { each: 0.12, onStart: () => sfx("swish", 0.5), onComplete: () => sfx("tap", 0.6) } }, 0.55)
    .fromTo(icons, { autoAlpha: 0, scale: 0.5, rotation: -30 }, { autoAlpha: 1, scale: 1, rotation: 12, ...SPRING.springBouncy, stagger: { each: 0.12, onStart: () => sfx("pop", 0.4) } }, 1.0);
  /* 數字從 0 跳上去 */
  items.forEach((it, i) => {
    const o = { v: 0 };
    tl.to(o, { v: it.n, duration: 1, ease: "expo", onStart: () => sfx("blip", 0.5), onUpdate: () => { nums[i].textContent = Math.round(o.v); } }, 1.15 + i * 0.12);
  });
  /* 最多的那張：彈一下＋貼一張「最常出現！」 */
  tl.call(() => {
    const c = cards[best], p = centerOf(c);
    A(gsap.fromTo(c, { scale: 1.08 }, { scale: 1, ...SPRING.springBouncy }));
    burst(p.x, p.y - 120, 24, 0.9);
    shake(12);
    sfx("amongUs");
    tag = sticker(MOUTH.top, p.x, p.y + rectOf(c).h / 2 + 10, { parent: sceneEl, stay: true, rot: -6 });
    tag.style.zIndex = 62;
    tag.style.fontSize = "44px";
  }, [], 2.45)
    .to({}, { duration: 2.6 });
  ST.skip = () => { tl.kill(); done(); };
}

/* =========================================================
   中場劇情：學長電量剩 15%
   ========================================================= */
function intermission() {
  if (ST.locked) return;
  ST.intermission = true;
  ST.locked = true;
  saveProgress();
  /* 故障條紋：只跳 3 下、半透明（不做快速閃爍，對光敏感的人比較安全） */
  const bars = [];
  if (!FX.reduced) for (let i = 0; i < (FX.low ? 3 : 6); i++) {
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
    <div class="warn-sub">學長去裝水兼上廁所，馬上回來……</div>
    <div class="battery">${'<div class="cell"></div>'.repeat(5)}</div>`, sceneEl);
  animate67(warn);
  const cells = $$(".cell", warn);
  cells[0].classList.add("low");   /* 15%：只剩一格紅色在閃 */
  const lc = $(".l-coral", warn), ls = $(".l-sky", warn), lm = $(".l-main", warn);
  gsap.set(warn, { autoAlpha: 0 });
  /* 警告視窗出來時：後面的選單暗下去、往後退一點 */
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
    /* 開始充電：紅格變正常，一格一格充上去，百分比跟著跳 */
    .call(() => { cells[0].classList.remove("low"); sfx("pop", 0.6); lm.textContent = "學長 充電中……"; }, [], "+=0.2");
  [40, 60, 80, 100].forEach((p, k) => {
    tl.fromTo(cells[k + 1], { autoAlpha: 0, scaleY: 0.3 }, {
      autoAlpha: 1, scaleY: 1, ...SPRING.springPop, duration: 0.4,
      onStart: () => { sfx("blip"); lm.textContent = `學長 電量 ${p}%`; }
    }, "+=0.18");
  });
  tl.call(() => {
    sfx("fanfare");
    lm.textContent = "滿血復活！繼續！";
    $(".warn-sub", warn).textContent = "學長回來了（有洗手）💧";
    A(gsap.fromTo(lm, { scale: 1.3 }, { scale: 1, ...SPRING.springBouncy }));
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
  saveProgress();
  const cards = $$(".qcard");
  gsap.killTweensOf(cards);
  /* 黑邊進來後，格子往上挪 40px，讓上下黑邊到卡片的距離一樣（110→70、30→70） */
  const LIFT = 40;
  const targets = cards.map(c => { const p = centerOf(c); return { dx: 960 - p.x, dy: 540 - (p.y - LIFT) }; });
  /* 中間慢慢聚起一團光，卡片越抖越厲害 → 全部被吸進去 → 一圈光波炸開，背景直接換成深藍（不再快速閃彩色，對眼睛比較友善） */
  const core = el("div", "abs core", null, fxEl);
  gsap.set(core, { x: 960 - 170, y: 540 - 170, autoAlpha: 0, scale: 0.3 });
  const tl = gsap.timeline();
  tl.to(cards, { autoAlpha: 0.6, duration: 0.3, ease: "out" })
    .to(".progress, .mn-title", { autoAlpha: 0, duration: 0.3, ease: "out" }, "<")
    .to({}, { duration: 0.6 })
    .call(() => { letterbox(true); sfx("glitch"); sfx("rumble"); })
    .to(".grid", { y: -LIFT, duration: 0.8, ease: "inOut" }, "<")
    .to(core, { autoAlpha: 1, scale: 1, duration: 1.5, ease: "inOut" }, "<");
  if (!FX.reduced) [3, 6, 10].forEach(a => {
    tl.to(cards, { x: () => R(-a, a), y: () => R(-a, a), rotation: () => R(-a / 4, a / 4), duration: 0.06, repeat: 7, repeatRefresh: true, ease: "none" });
  });
  else tl.to({}, { duration: 1.4 });
  tl.to(cards, { x: (i) => targets[i].dx, y: (i) => targets[i].dy, scale: 0.15, rotation: () => R(-180, 180), autoAlpha: 0.2, duration: 0.55, ease: "dive", stagger: { each: 0.02, from: "random" }, onStart: () => sfx("zip") })
    .to(core, { scale: 1.35, duration: 0.55, ease: "dive" }, "<")
    .call(() => {
      flash(1);
      shake(50);
      sfx("boom");
      burst(960, 540, 60, 1.5);
      ripple(960, 540, { size: 360, scale: 7, dur: 1.3 });
      confetti(36);
      setBg(C.navy, 0.6);
      $$(".qcard").forEach(c => c.remove());
    })
    .to(core, { scale: 3, autoAlpha: 0, duration: 0.8, ease: "out", onComplete: () => core.remove() })
    .to({}, { duration: 0.2 })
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
  optical(l1, l2);
  const tl = A(gsap.timeline());
  tl.call(() => sfx("slam", 0.8), [], 0.35)
    .add(slam(c1, { stagger: 0.07 }), 0)
    .call(() => { shake(26); burst(960, 330, 30); })
    .add(rise(c2, { stagger: 0.04, dist: 40, sound: "tap", vol: 0.5 }), "+=0.15")
    .call(() => {
      const s = sticker(UNLOCK.tag, 960, 680, { parent: sceneEl, stay: true, rot: -6 });
      s.style.fontSize = "66px";
      s.classList.add("mag");
      shake(12);
      wait(0.6, () => wiggle(s, -2, 2.2, 3));
    }, [], "+=0.3")
    .call(() => button("計時開始！", 960, 875, () => countdown([l1, l2]), { cls: "yellow" }), [], "+=0.5");
}

function countdown(old) {
  $$(".sticker, .btn", sceneEl).forEach(e => gsap.to(e, { autoAlpha: 0, scale: 0.9, duration: 0.25, ease: "out" }));
  A(fadeAway(old, { stagger: 0.06, onStart: () => sfx("swish") }));
  const label = el("div", "abs cd-label", phraseHTML(UNLOCK.countdownLabel), sceneEl);
  optical(label);
  /* 給觀眾 6.7 秒：大數字從 6.7 倒數到 0.0，外面一圈光環跟著慢慢變短，最後 2 秒變紅 */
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
      shake(36);
      sfx("slam");
      sfx("ohNo");
      burst(960, 520, 40);
      ripple(960, 520, { size: 520, scale: 3.4 });
    })
    .to(ring, { scale: 1.15, autoAlpha: 0, duration: 0.45, ease: "out" }, "<")
    .add(slam(num), "<")
    .add(fadeAway([label, num], { y: "-=60", duration: 0.35 }), "+=0.9")
    .call(guessQuiz);
}

/* 時間到 → 四選一：四張卡片只差幾個字。選錯 → 畫面變灰、WASTED（字對在音效重擊那一拍，字在 data.js 的 UNLOCK.wrong）→ 那張卡劃掉，可以再選
   選對 → 卡片變黃、火花 → 進第 11 題。簡報筆／空白鍵 = 直接選正確答案 */
function guessQuiz() {
  const title = el("div", "abs ch-title", phraseHTML(UNLOCK.pick), sceneEl);
  optical(title);
  const cards = UNLOCK.choices.map((txt, i) => {
    const c = el("div", "abs choice", `<b class="ch-k">${"ABCD"[i]}</b><span class="ch-t">${phraseHTML(txt)}</span>`, sceneEl);
    c.setAttribute("role", "button");
    gsap.set(c, { x: i % 2 ? 980 : 100, y: i < 2 ? 250 : 560 });
    c.addEventListener("click", () => pick(i));
    if (FINE) {
      c.addEventListener("pointerenter", () => { if (!ST.locked && !c._out) { sfx("hover"); gsap.to(c, { scale: 1.02, ...SPRING.spring, overwrite: "auto" }); } });
      c.addEventListener("pointerleave", () => { if (!c._out) gsap.to(c, { scale: 1, ...SPRING.spring, overwrite: "auto" }); });
    }
    return c;
  });
  gsap.set([title, ...cards], { autoAlpha: 0 });
  ST.locked = false;   /* 卡片一出現就可以選，不用等進場動畫跑完 */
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
    A(gsap.timeline()
      .to(c, { scale: 0.97, duration: 0.09, ease: "out" })
      .to(c, { scale: 1, ...SPRING.spring })
      .to(cards.filter(x => x !== c).concat(title), { autoAlpha: 0.25, duration: 0.4, ease: "out" }, 0)
      .call(() => { sfx("missionPassed"); burst(p.x, p.y, 34, 0.9); shake(16); }, [], 0.12)
      .call(() => go(sceneQ11, "D"), [], 3.2));
    /* go() 會檢查 ST.locked，所以換場前要先放開 */
    wait(3.18, () => { ST.locked = false; });
  }
  function wrong(c) {
    sfx("wasted");
    const HIT = 2.45;   /* 音效重擊的那一拍（秒） */
    const veil = el("div", "abs wasted", `<div class="w-txt">${phraseHTML(UNLOCK.wrong)}</div>`, sceneEl);
    const txt = $(".w-txt", veil);
    gsap.set(veil, { autoAlpha: 0 });
    gsap.set(txt, { autoAlpha: 0 });
    c._out = true;
    c.classList.add("out");
    A(gsap.timeline()
      .to(c, { scale: 0.97, autoAlpha: 0.45, duration: 0.3, ease: "out" }, 0)
      .to(c, { x: "+=10", duration: 0.05, repeat: 5, yoyo: true, ease: "none" }, 0)
      /* 前面那聲「咻——」的時候畫面慢慢變灰 */
      .to(veil, { autoAlpha: 1, duration: HIT - 0.2, ease: "inOut" }, 0.15)
      .fromTo(txt, { autoAlpha: 0, scale: 1.18 }, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "expo" }, HIT)
      .call(() => shake(30), [], HIT)
      .to(veil, { autoAlpha: 0, duration: 0.45, ease: "out" }, HIT + 1.3)
      .call(() => { veil.remove(); ST.locked = false; }));
  }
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
    if (!FX.low && !FX.reduced) A(gsap.to(s, { autoAlpha: R(0.6, 1), scale: R(0.8, 1.2), duration: R(0.8, 2), ease: "sine.inOut", yoyo: true, repeat: -1, delay: R(0, 2) }));
  }
  const qt = el("div", "qtext", esc(Q11.q), sceneEl);
  const chars = split(qt);
  centerText(qt);
  opticalLines(chars);
  gsap.set(chars, { autoAlpha: 0 });
  const tl = A(gsap.timeline({ delay: 1 }));
  chars.forEach((c, i) => {
    tl.fromTo(c, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "out" }, i * 0.12);
    if (!/[，。？「」、]/.test(c.textContent)) tl.call(sfx, ["type", 0.8], i * 0.12);
    if (c.textContent === "穩") {
      tl.to(c, { scale: 1.7, color: C.yellow, duration: 0.25, ease: "out" }, i * 0.12 + 0.1)
        .to(c, { scale: 1.15, ...SPRING.springBouncy }, ">")
        .call(() => { const p = centerOf(c); burst(p.x, p.y, 18, 0.7); sfx("pop"); }, [], i * 0.12 + 0.3);
    }
  });
  tl.call(() => button("學長快講！", 960, 885, () => showAnswer(Q11, qt, true, {
    speed: 0.11,
    beforeShow: () => letterbox(false),
    onDone: (panel, view) => golden(stars, view)
  }), { cls: "yellow" }), [], "+=0.5");
}

function golden(stars, view) {
  sfx("sparkle");
  /* 後面的回答幾乎淡光，金句蓋一整片很暗的底（不做全螢幕模糊，內顯很貴）：只剩金句，不會被後面的字干擾 */
  A(gsap.to(view, { autoAlpha: 0.05, duration: 0.6, ease: "out" }));
  const g = el("div", "golden", `${Q11.golden.map(l => `<div class="golden-line">${esc(l)}</div>`).join("")}<svg viewBox="0 0 1300 80"><path d="M10,40 C120,0 220,0 330,40 S540,80 650,40 S860,0 970,40 S1180,80 1290,40" fill="none" stroke="${C.coral}" stroke-width="16" stroke-linecap="round"/></svg>`, sceneEl);
  const lines = $$(".golden-line", g);
  const chars = lines.flatMap(l => split(l));
  optical(lines);
  const path = $("path", g);
  gsap.set(path, { drawSVG: "0%" });
  gsap.set(chars, { autoAlpha: 0 });
  const tl = A(gsap.timeline());
  tl.fromTo(g, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.7, ease: "out" })
    .add(rise(chars, { stagger: 0.05, dist: 30, sound: "tap", vol: 0.5 }), "-=0.3")
    .to(path, { drawSVG: "100%", duration: 0.9, ease: "inOut", onStart: () => sfx("draw") })
    /* 金句是走心的一句：只冒星星、不噴彩帶（彩帶留給最後「下一站，換你了。」） */
    .call(() => { shake(16); sfx("fanfare", 0.7); })
    .to(stars, { autoAlpha: 1, scale: 1.4, duration: 0.6, stagger: 0.02, ease: "springPop" }, "<")
    /* 金句四周冒出閃閃的星星（放在金句的深色底上面，不會被蓋住） */
    .call(() => {
      [[250, 250], [1670, 270], [170, 720], [1750, 700], [500, 110], [1430, 120], [430, 900], [1500, 900]].forEach(([x, y], k) => {
        const s = makeShape(k % 2 ? "star4" : "star", R(70, 120, 1), k % 3 ? C.yellow : C.coral, g);
        gsap.set(s, { x: x - 50, y: y - 50, scale: 0.4, autoAlpha: 0, rotation: R(-30, 30) });
        A(gsap.to(s, { scale: 1, autoAlpha: 1, ...SPRING.springPop, delay: k * 0.07 }));
        if (!FX.reduced) A(gsap.to(s, { rotation: "+=35", scale: 0.78, duration: R(1.1, 1.7), ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.8 + k * 0.07 }));
      });
    }, [], "<")
    .call(() => {
      const b = button(`結束了<span class="q">？</span>`, 960, 975, () => go(sceneThanks, "C"), { cls: "small yellow solid", z: 40 });
      wiggle($(".q", b), 14, 1, 2.4);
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
  optical($$(":scope > div", t));
  const tl = A(gsap.timeline({ delay: 0.3 }));
  tl.add(slam(chars, { stagger: 0.07 }))
    .call(() => { shake(26); sfx("slam"); confetti(36); })
    /* 落地後字慢慢地一波一波晃，像在跟大家揮手 */
    .call(() => { if (!FX.reduced) A(gsap.to(chars, { y: -14, duration: 0.9, ease: "sine.inOut", stagger: { each: 0.08, repeat: -1, yoyo: true } })); }, [], "+=0.4")
    .call(() => button("真的嗎？", 1640, 985, () => go(sceneCredits, "E"), { cls: "small sky" }), [], "+=0.6");
}

function sceneCredits() {
  ST.scene = "credits";
  clearProgress();   /* 演到片尾了：下次打開就是從頭 */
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
    y: -h, duration: (1080 + h) / 185, ease: "none",
    onComplete: () => { ST.skip = null; go(sceneFinale, "E"); }
  }));
  ST.skip = () => { roll.timeScale(roll.timeScale() > 1 ? 1 : 5); };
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
  optical(w, ask, ans);
  gsap.set([w, f67, ...askChars, ...ansChars], { autoAlpha: 0 });

  const tl = A(gsap.timeline({ delay: 2 }));
  tl.add(rise(w, { dist: 24, duration: 1.1, sound: "chime", vol: 0.8 }))
    .fromTo(askChars, { autoAlpha: 0, y: 40, scale: 0.9 }, { autoAlpha: 1, y: 0, scale: 1, ...SPRING.springPop, stagger: { each: 0.12, onStart: () => sfx("tap") } }, "+=0.6")
    .call(() => {
      const a = rectOf(askChars[0]), b = rectOf(askChars[askChars.length - 1]);
      const svg = el("div", "abs", `<svg viewBox="0 0 1000 60" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible"><path d="M0,34 C250,20 600,44 1000,26" fill="none" stroke="${C.coral}" stroke-width="22" stroke-linecap="round"/></svg>`, sceneEl);
      Object.assign(svg.style, { left: a.x - 30 + "px", top: a.y + a.h * 0.38 + "px", width: (b.x + b.w - a.x + 60) + "px", height: "60px", zIndex: 3 });
      const p = $("path", svg);
      A(gsap.timeline()
        .fromTo(p, { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.45, ease: "inOut", onStart: () => sfx("draw") })
        .call(() => { shake(22); sfx("thud"); })
        .to(askChars, { y: 600, rotation: () => R(-90, 90), autoAlpha: 0, duration: 0.8, ease: "power2.in", stagger: 0.04, onStart: () => sfx("drop") }, "+=0.5")
        .to([svg, w], { autoAlpha: 0, duration: 0.4, ease: "out" }, "<")
        .add(slam(ansChars, { stagger: 0.1 }), "+=0.3")
        .call(() => { shake(30); sfx("slam"); confetti(30); flash(0.5); })
        .fromTo(f67, { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, ...SPRING.springBouncy, onStart: () => sfx("pop") }, "+=0.8")
        .call(() => animate67(f67))
        .to(f67, { scaleY: 0.1, duration: 0.1, yoyo: true, repeat: 1, ease: "out", onStart: () => sfx("blip") }, "+=3")
        .to(f67, { scale: 0.6, autoAlpha: 0, duration: 0.45, ease: "out", onStart: () => sfx("zip", 0.7) }, "+=0.8")
        /* 最後一個畫面停著也不會死掉：星星慢慢亮起來、字輕輕飄（不會一直出聲） */
        .call(() => finaleLinger(ansChars), [], "+=0.4"));
    }, [], "+=1.2");
}

function finaleLinger(chars) {
  sfx("toBeContinued");
  const n = FX.low ? 10 : 22;
  for (let i = 0; i < n; i++) {
    const s = makeShape(R(["star", "star4"]), R(34, 80, 1), R([C.yellow, C.yellow, C.coral, C.sky]), decoEl);
    gsap.set(s, { x: R(40, 1830), y: i % 2 ? R(150, 330) : R(700, 880), rotation: R(-30, 30), scale: 0.4, autoAlpha: 0 });
    A(gsap.to(s, { scale: R(0.7, 1.1), autoAlpha: 1, ...SPRING.springPop, delay: i * 0.09 }));
    if (!FX.reduced) A(gsap.to(s, { autoAlpha: 0.35, rotation: "+=25", duration: R(1.2, 2.2), ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.9 + R(0, 1.5) }));
  }
  if (!FX.reduced) A(gsap.to(chars, { y: -12, duration: 1.6, ease: "sine.inOut", stagger: { each: 0.12, repeat: -1, yoyo: true } }));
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
  if (k === "l" || k === "L") { toast("畫面：" + cycleFx()); return; }
  if (k === "a" || k === "A") { setReduced(!FX.reduced); toast(FX.reduced ? "動畫：簡化（減少動態效果）" : "動畫：完整版"); return; }
  if (k === "r" || k === "R") {
    if (!rTimer) { rTimer = setTimeout(() => { reloading = true; clearProgress(); location.reload(); }, 2000); toast("繼續按住 R 會從頭重播"); }
    return;
  }
  /* Play 畫面：← ／簡報筆「上一頁」＝從上次的地方繼續 */
  if (["ArrowLeft", "PageUp"].includes(k) && ST.resume) { e.preventDefault(); if (!e.repeat) ST.resume(); return; }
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

/* =========================================================
   預熱：瀏覽器第一次畫某種東西（大字的字形、emoji、泡泡字的框和立體、模糊和陰影的著色器）
   會在 GPU 上卡一下；第二次就很順。所以開網頁時先用 1% 的透明度把每一幕、每種回答框、
   每種轉場偷偷畫過一遍（靜音、背景不換色、不震動），畫完才出現 Play 按鈕。
   網址加 ?nowarm 可以跳過（測試用）
   ========================================================= */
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
  /* 把這一幕的進場動畫跳到某個進度（無限循環的不管）：先停在中間畫一次（模糊、放大縮小到一半的樣子），
     再跳到結尾畫一次（字和卡片真的出現）——兩種狀態都要先畫過，正式播放才不會卡 */
  const seek = (p) => {
    for (let k = 0; k < 5; k++) FX.anims.slice().forEach(a => {
      try { if (a.repeat() !== -1 && a.totalDuration() < 40 && a.progress() < p) a.progress(p, p < 1); } catch (e) {}
    });
  };
  const finish = async () => { seek(0.3); await frames(); seek(1); await frames(); };
  /* 成員介紹：五張名牌各畫一次（第一張「啪」出現、後面滑進來的那一下都不會卡） */
  const members = async () => {
    const tl = sceneMembers();
    for (let i = 0; i < MEMBERS.length; i++) { tl.time(i ? 12.05 + (i - 1) * GTA.L : 10); await frames(); }
    tl.time(11.75); await frames();
    /* JOYSTUDIO 炸開的過程、停好的樣子（字越變越大、光越來越大，每一種大小第一次畫都會頓，所以多畫幾個時間點） */
    for (const d of [0.04, 0.08, 0.12, 0.18, 0.3, 0.45, 0.6, 0.9, 1.5]) { tl.time(GTA.boom + d); await frames(); }
  };
  const steps = [members, sceneIntro, sceneProfile, sceneSchool, sceneKickoff, () => { ST.seen = new Set([1, 2, 3]); sceneMenu(); }, mouthStats];
  QUESTIONS.forEach(q => steps.push(() => { ST.menuShown = true; sceneQuestion(q.id, C.yellow); }));
  steps.push(() => { ST.unlocked = true; sceneQ11(); }, sceneThanks, sceneFinale,
    () => { sceneEl.className = "dark"; unlockScene(); });
  ["A", "B", "C", "D", "E"].forEach(k => steps.push(() => { TRANS[k](() => {}, { x: 960, y: 540 }); }));

  const was = SFX.on;
  /* 預熱的這幾秒畫面上只有背景：放一行淡淡的「準備中」，不然會以為壞掉了（CSS 讓它晚一點才淡入，快的電腦看不到） */
  const note = el("div", "abs center-x warm-note", "準備中……", stage);
  try {
    /* 三種字都要先載好，不然預熱時字還沒出來，等於沒畫到（JOYSTUDIO 第一次畫大字會頓） */
    await Promise.race([Promise.all([document.fonts.load('80px "Huninn"', "高中生了沒"), document.fonts.load('200px "JoyHeavy"', JOY), document.fonts.load('100px "StreetLat"', "Q10 LOADING 67%")])
      .then(() => document.fonts.ready), sleepMs(4000)]);
    SFX.on = false;
    FX.warming = true;
    Object.assign(window, { shake() {}, setBg() {}, letterbox() {}, flash() {}, toast() {}, startWallpaper() {} });
    layers.forEach(l => { l.style.opacity = "0.01"; });
    for (const fn of steps) {
      if (performance.now() - t0 > 8000) break;   /* 很慢的電腦：最多等 8 秒，剩下的就算了 */
      killAll();
      try {
        await fn(); await finish();
        /* 問題頁：再按一下「學長快講」，把回答框和這一題的背景也畫一次 */
        if (ST.primary) { ST.primary(); await finish(); if (ST.typer) ST.typer.skip(); await finish(); }
      } catch (e) {}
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
    startWallpaper();   /* 預熱時把所有動畫都清掉了，牆上的光要重新開始飄 */
    Object.assign(ST, { seen: new Set(), justSeen: null, newSeen: false, intermission: false, unlocked: false, mouthShown: false, resume: null,
      menuShown: false, menuReached: false, transI: 0, primary: null, skip: null, locked: false, typer: null, scene: "" });
    SFX.on = was;
  }
}
function sleepMs(ms) { return new Promise(r => setTimeout(r, ms)); }

/* 開演 */
warmUp().then(scenePlay, scenePlay);
