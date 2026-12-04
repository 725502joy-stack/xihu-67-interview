/* =========================================================
   學長回答環節：每一題一種風格
   ch    = 每個字怎麼跳出來（[from, to]，給 typewriter 用）
   snd   = 打字音效（每題不一樣）
   panel = 回答框外觀（css/style.css 裡的 .st-xxx）
   prop  = 學長頭像旁邊的小道具
   deco  = 回答的時候背景一直冒出來的東西（主題跟回答內容有關）
   ========================================================= */

/* 背景元素用的顏色：不要跟背景同色 */
function aCols() { return [C.coral, C.sky, C.yellow, C.white, C.navy].filter(c => c !== FX.bg); }
/* 每隔 min～max 秒做一次 fn（換場時會自動停）；低效能模式頻率變一半 */
function every(min, max, fn) {
  const k = FX.low ? 1.9 : 1;
  const tick = () => { fn(); wait(R(min, max) * k, tick); };
  tick();
}
function bit(html, cls, parent = decoEl) { return el("div", "abs " + (cls || ""), html, parent); }
/* 回答框外面看得到的位置：左右兩條、下面那條（避開學長頭像和按鈕） */
function sidePos() {
  const r = Math.random();
  if (r < 0.32) return { x: R(-30, 90), y: R(280, 840) };
  if (r < 0.64) return { x: R(1790, 1880), y: R(280, 780) };
  return { x: R(320, 1400), y: R(915, 990) };
}
/* 一次性的小東西：做完動畫自己消失 */
function oneShot(e, tl) { tl.eventCallback("onComplete", () => e.remove()); return A(tl); }

const SVG_CHECK = `<svg viewBox="0 0 100 100" style="width:100%;height:100%;overflow:visible"><path d="M12,52 L40,80 L90,18" fill="none" stroke="${C.red}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SVG_CROSS = `<svg viewBox="0 0 100 100" style="width:100%;height:100%;overflow:visible"><path d="M18,18 L82,82 M82,18 L18,82" fill="none" stroke="${C.red}" stroke-width="13" stroke-linecap="round"/></svg>`;
const SVG_PLANE = `<svg viewBox="0 0 120 80" style="width:100%;height:100%;overflow:visible"><path d="M4,40 L116,6 L70,74 L56,48 Z" fill="${C.white}" stroke="${C.navy}" stroke-width="6" stroke-linejoin="round"/><path d="M56,48 L116,6" stroke="${C.navy}" stroke-width="5"/></svg>`;
const SVG_BOLT = `<svg viewBox="0 0 60 120" style="width:100%;height:100%;overflow:visible"><path d="M36,2 L8,66 L30,66 L20,118 L54,46 L32,46 Z" fill="${C.yellow}" stroke="${C.navy}" stroke-width="6" stroke-linejoin="round"/></svg>`;

const ASTYLE = {
  /* Q1 選學校（近、騎車 20 分鐘）：騎車上學。字像腳踏車一樣斜斜衝進來，下面有一條在跑的馬路 */
  1: {
    snd: "spoke", panel: "st-road", prop: "🚲",
    ch: [{ x: -70, skewX: -35 }, { x: 0, skewX: 0, duration: 0.3, ease: "power3.out" }],
    deco() {
      const road = bit("", "a-road");
      road.style.setProperty("--c", R(aCols()));
      A(gsap.fromTo(road, { x: 0 }, { x: -200, duration: 0.6, ease: "none", repeat: -1 }));
      every(2.4, 3.4, () => {
        const b = bit("🚲", "a-emoji");
        b.style.fontSize = "110px";
        oneShot(b, gsap.timeline()
          .fromTo(b, { x: -160, y: 905 }, { x: 2000, duration: R(2.6, 3.4), ease: "none" })
          .to(b, { y: 885, rotation: -6, duration: 0.18, yoyo: true, repeat: 9, ease: "sine.inOut" }, 0));
      });
      every(1.2, 2, () => {
        const p = sidePos();
        const pin = bit("📍", "a-emoji");
        pin.style.fontSize = R(70, 110, 1) + "px";
        oneShot(pin, gsap.timeline()
          .fromTo(pin, { x: p.x, y: p.y - 500, autoAlpha: 1 }, { y: p.y, duration: 0.5, ease: "bounce.out" })
          .to(pin, { scale: 0, autoAlpha: 0, duration: 0.3, ease: "back.in(2)" }, "+=1.6"));
      });
      every(0.25, 0.45, () => {
        const s = bit("", "a-speed");
        const side = Math.random() < 0.5;
        s.style.background = R(aCols());
        oneShot(s, gsap.timeline().fromTo(s,
          { x: side ? 1960 : 260, y: side ? R(280, 860) : R(915, 1060), scaleX: 0.3 },
          { x: side ? 1700 : -300, scaleX: 1, duration: 0.45, ease: "power1.in" }));
      });
    }
  },

  /* Q2 老師管很嚴嗎（扣分、紅字）：改考卷。字像印章蓋上去，旁邊一直被紅筆打勾打叉 */
  2: {
    snd: "pencil", panel: "st-paper", prop: "📕",
    ch: [{ scale: 2.6, rotation: () => R(-25, 25) }, { scale: 1, rotation: 0, duration: 0.2, ease: "power4.in" }],
    deco() {
      every(0.8, 1.3, () => {
        const p = sidePos();
        const m = bit(Math.random() < 0.55 ? SVG_CHECK : SVG_CROSS);
        const sz = R(80, 140, 1);
        Object.assign(m.style, { width: sz + "px", height: sz + "px" });
        gsap.set(m, { x: p.x, y: p.y, rotation: R(-20, 20) });
        if (Math.random() < 0.45) sfx("scribble", 0.6);
        oneShot(m, gsap.timeline()
          .fromTo($$("path", m), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.3, ease: "power2.inOut" })
          .to(m, { autoAlpha: 0, scale: 0.6, duration: 0.3 }, "+=1.1"));
      });
      every(1.7, 2.5, () => {
        const p = sidePos();
        const sc = bit(R(["100", "60", "38", "A+", "59", "B-", "87"]), "a-score");
        gsap.set(sc, { x: p.x, y: p.y - 30 });
        oneShot(sc, gsap.timeline()
          .fromTo(sc, { scale: 3, autoAlpha: 0, rotation: R(-40, 40) }, { scale: 1, autoAlpha: 1, rotation: R(-14, 14), duration: 0.22, ease: "power4.in" })
          .to(sc, { y: "+=40", autoAlpha: 0, duration: 0.4, ease: "power2.in" }, "+=1.4"));
      });
    }
  },

  /* Q3 上課差在哪（實作課、廚師服）：廚房。字像泡泡一樣「啵」冒出來，下面一直冒泡、食材飛來飛去 */
  3: {
    snd: "bloop", panel: "st-kitchen", prop: "👨‍🍳",
    ch: [{ scale: 0, y: 30 }, { scale: 1, y: 0, duration: 0.55, ease: "elastic.out(1,0.45)" }],
    deco() {
      every(0.18, 0.4, () => {
        const sz = R(26, 90, 1);
        const b = bit("", "a-bubble");
        Object.assign(b.style, { width: sz + "px", height: sz + "px" });
        const x = R([R(-20, 120), R(1790, 1900), R(300, 1450)]);
        const top = R(-60, 650), dur = R(2.6, 4.5);
        oneShot(b, gsap.timeline()
          .fromTo(b, { x, y: 1100 }, { y: top, duration: dur, ease: "sine.in" })
          .to(b, { x: "+=" + R(-60, 60), duration: dur / 4, ease: "sine.inOut", yoyo: true, repeat: 3 }, 0)
          .to(b, { scale: 1.5, autoAlpha: 0, duration: 0.12, onStart: () => { if (Math.random() < 0.18) sfx("bubble", 0.6); } }, dur));
      });
      every(2.2, 3.2, () => {
        const f = bit(R(["🍳", "🧀", "🥕", "🍅", "🧄", "🥚", "🍝"]), "a-emoji");
        f.style.fontSize = R(80, 120, 1) + "px";
        const left = Math.random() < 0.5;
        sfx("swish", 0.4);
        oneShot(f, gsap.timeline()
          .set(f, { x: left ? 40 : 1780, y: 1000 })
          .to(f, { physics2D: { velocity: R(1250, 1500), angle: left ? R(-80, -60) : R(-120, -100), gravity: 1800 }, rotation: R(-540, 540), duration: 1.6, ease: "none" }));
      });
    }
  },

  /* Q4 最愛＆最怕的課（西餐、數學）：數學符號在旁邊飄，字像煎餅一樣翻面落下 */
  4: {
    snd: "wood", panel: "st-grid", prop: "🍝",
    ch: [{ rotationX: -180, y: -30, transformPerspective: 500 }, { rotationX: 0, y: 0, duration: 0.45, ease: "back.out(1.8)" }],
    deco() {
      every(0.45, 0.8, () => {
        const p = sidePos();
        const m = bit(R(["+", "−", "×", "÷", "π", "√", "∞", "=", "%", "x²", "∑", "sin"]), "a-math");
        m.style.color = R(aCols());
        m.style.fontSize = R(70, 150, 1) + "px";
        oneShot(m, gsap.timeline()
          .fromTo(m, { x: p.x, y: p.y, scale: 0, rotation: R(-90, 90) }, { scale: 1, rotation: R(-20, 20), duration: 0.5, ease: "back.out(2.5)" })
          .to(m, { y: "-=" + R(80, 200), rotation: "+=" + R(-60, 60), duration: 2.2, ease: "sine.inOut" }, "<")
          .to(m, { scale: 0, autoAlpha: 0, duration: 0.3, ease: "back.in(2)" }));
      });
    }
  },

  /* Q5 聽不懂怎麼辦（問同學）：問號一直冒出來，有些會「叮」變成燈泡；字像骨牌一樣倒下來 */
  5: {
    snd: "pip", panel: "st-chat", prop: "❓",
    ch: [{ rotation: -80, transformOrigin: "0% 100%" }, { rotation: 0, duration: 0.4, ease: "back.out(2.5)" }],
    deco() {
      every(0.6, 1.1, () => {
        const p = sidePos();
        const q = bit("?", "a-q");
        q.style.color = R(aCols());
        q.style.fontSize = R(110, 200, 1) + "px";
        gsap.set(q, { x: p.x, y: p.y - 60 });
        const idea = Math.random() < 0.35;
        const tl = gsap.timeline()
          .fromTo(q, { scale: 0, rotation: R(-60, 60) }, { scale: 1, rotation: R(-15, 15), duration: 0.45, ease: "back.out(3)" })
          .to(q, { rotation: "+=18", duration: 0.25, yoyo: true, repeat: 3, ease: "sine.inOut" });
        if (idea) {
          tl.to(q, { scale: 0, duration: 0.12 })
            .call(() => { q.textContent = "💡"; q.classList.add("a-emoji"); sfx("idea", 0.5); })
            .to(q, { scale: 1.2, rotation: 0, duration: 0.35, ease: "back.out(4)" })
            .to(q, { y: "-=60", autoAlpha: 0, duration: 0.5 }, "+=0.5");
        } else {
          tl.to(q, { scale: 0, autoAlpha: 0, duration: 0.3, ease: "back.in(2)" });
        }
        oneShot(q, tl);
      });
    }
  },

  /* Q6 壓力從哪來（未來、證照、手會抖）：時鐘一直走、汗一直滴、閃電；字抖著出現，回答框也會抖 */
  6: {
    snd: "tock", panel: "st-tense", prop: "😰",
    ch: [{ x: () => R(-16, 16), y: () => R(-16, 16), scale: 1.35 }, { x: 0, y: 0, scale: 1, duration: 0.4, ease: "elastic.out(1.2,0.25)" }],
    deco(ctx) {
      const clock = bit(`<svg viewBox="0 0 100 100" style="width:100%;height:100%;overflow:visible"><circle cx="50" cy="50" r="44" fill="${C.white}" stroke="${C.navy}" stroke-width="7"/><path class="hh" d="M50,50 L50,26" stroke="${C.navy}" stroke-width="7" stroke-linecap="round"/><path class="mh" d="M50,50 L50,14" stroke="${C.red}" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="5" fill="${C.navy}"/></svg>`);
      Object.assign(clock.style, { width: "170px", height: "170px" });
      gsap.set(clock, { x: 1280, y: 900 });
      A(gsap.from(clock, { scale: 0, rotation: -180, duration: 0.6, ease: "back.out(2)" }));
      A(gsap.to($(".mh", clock), { rotation: 360, svgOrigin: "50 50", duration: 3, ease: "steps(12)", repeat: -1 }));
      A(gsap.to($(".hh", clock), { rotation: 360, svgOrigin: "50 50", duration: 36, ease: "steps(12)", repeat: -1 }));
      A(gsap.to(clock, { rotation: 6, duration: 0.125, yoyo: true, repeat: -1, ease: "steps(1)" }));
      every(0.35, 0.7, () => {
        const d = bit("💧", "a-emoji");
        d.style.fontSize = R(50, 90, 1) + "px";
        const x = R([R(-10, 100), R(1790, 1880)]);
        oneShot(d, gsap.timeline().fromTo(d, { x, y: R(230, 400), autoAlpha: 1 }, { y: 1100, duration: R(1, 1.6), ease: "power2.in" }));
      });
      every(1.4, 2.4, () => {
        const p = sidePos();
        const b = bit(SVG_BOLT);
        Object.assign(b.style, { width: "90px", height: "180px" });
        oneShot(b, gsap.timeline()
          .fromTo(b, { x: p.x, y: p.y - 90, autoAlpha: 0, rotation: R(-20, 20) }, { autoAlpha: 1, duration: 0.05, yoyo: true, repeat: 5 })
          .to(b, { autoAlpha: 0, duration: 0.2 }));
      });
      every(2.4, 3.4, () => A(gsap.fromTo(ctx.panel, { x: 0 }, { x: 5, duration: 0.5, ease: "tremble" })));
    }
  },

  /* Q7 考爛了怎麼辦（先難過、彈吉他、羊肉爐）：先下雨，然後出太陽、音符一直飄；字像雨滴滴下來，打字是吉他撥弦 */
  7: {
    snd: "pluck", panel: "st-blob", prop: "🎸",
    ch: [{ y: -60, scaleY: 1.7, scaleX: 0.5 }, { y: 0, scaleY: 1, scaleX: 1, duration: 0.5, ease: "bounce.out" }],
    deco() {
      let sunny = false;
      wait(4.5, () => {
        sunny = true;
        const sun = bit("☀️", "a-emoji");
        sun.style.fontSize = "200px";
        sfx("sparkle", 0.5);
        A(gsap.fromTo(sun, { x: 1770, y: -320, rotation: -90 }, { y: 40, rotation: 0, duration: 1, ease: "back.out(1.6)" }));
        A(gsap.to(sun, { rotation: 360, duration: 12, ease: "none", repeat: -1, delay: 1 }));
      });
      every(0.06, 0.1, () => {
        if (sunny) return;
        const r = bit("", "a-rain");
        const x = R(-100, 1920);
        if (Math.random() < 0.05) sfx("rain", 0.5);
        oneShot(r, gsap.timeline().fromTo(r, { x, y: -120 }, { x: x - 220, y: 1120, duration: R(0.55, 0.8), ease: "none" }));
      });
      every(0.4, 0.7, () => {
        if (!sunny) return;
        const n = bit(R(["♪", "♫", "♬", "♩"]), "a-note");
        n.style.color = R(aCols());
        const x = R([R(-10, 100), R(1790, 1880), R(300, 1450)]);
        oneShot(n, gsap.timeline()
          .fromTo(n, { x, y: 1100, scale: R(0.7, 1.4) }, { y: R(-100, 300), duration: R(3, 4.5), ease: "none" })
          .to(n, { x: "+=50", rotation: 20, duration: 0.6, yoyo: true, repeat: 6, ease: "sine.inOut" }, 0));
      });
    }
  },

  /* Q8 未來有方向了嗎（想考餐旅科大）：紙飛機飛過去、箭頭往前指、指南針轉一轉指向右邊；字從右邊滑進來 */
  8: {
    snd: "kalimba", panel: "st-ticket", prop: "🧭",
    ch: [{ x: 90, skewX: 25 }, { x: 0, skewX: 0, duration: 0.32, ease: "power2.out" }],
    deco() {
      const cp = bit(`<svg viewBox="0 0 100 100" style="width:100%;height:100%;overflow:visible"><circle cx="50" cy="50" r="44" fill="${C.white}" stroke="${C.navy}" stroke-width="7"/><g class="needle"><path d="M50,50 L86,50 L50,42 Z M50,50 L86,50 L50,58 Z" fill="${C.red}" stroke="${C.navy}" stroke-width="3" stroke-linejoin="round"/><path d="M50,42 L14,50 L50,58 Z" fill="${C.sky}" stroke="${C.navy}" stroke-width="3" stroke-linejoin="round"/></g><circle cx="50" cy="50" r="6" fill="${C.navy}"/></svg>`);
      Object.assign(cp.style, { width: "160px", height: "160px" });
      gsap.set(cp, { x: 1290, y: 905 });
      A(gsap.from(cp, { scale: 0, duration: 0.5, ease: "back.out(2)" }));
      const needle = $(".needle", cp);
      every(3.5, 4.5, () => A(gsap.timeline()
        .to(needle, { rotation: "+=" + R(500, 900), svgOrigin: "50 50", duration: 1.2, ease: "power2.inOut" })
        .to(needle, { rotation: 0, svgOrigin: "50 50", duration: 0.9, ease: "elastic.out(1.2,0.3)" })));
      every(1.5, 2.3, () => {
        const pl = bit(SVG_PLANE);
        Object.assign(pl.style, { width: "130px", height: "86px" });
        const y = R([R(920, 990), R(300, 760)]);
        const low = y > 900;
        sfx("swish", 0.35);
        oneShot(pl, gsap.timeline()
          .fromTo(pl, { x: low ? 260 : -160, y }, { x: low ? 1500 : 2050, duration: R(2.2, 3), ease: "none" })
          .to(pl, { y: "-=50", rotation: -10, duration: 0.5, yoyo: true, repeat: 5, ease: "sine.inOut" }, 0));
      });
      every(0.9, 1.4, () => {
        const right = Math.random() < 0.5;
        const a = bit("➜", "a-arrow");
        a.style.color = R(aCols());
        oneShot(a, gsap.timeline()
          .fromTo(a, { x: right ? 1960 : -160, y: R(300, 820) }, { x: right ? 1800 : 10, duration: 0.35, ease: "back.out(2)" })
          .to(a, { x: "+=30", duration: 0.2, yoyo: true, repeat: 3, ease: "sine.inOut" })
          .to(a, { x: right ? 2000 : 200, autoAlpha: 0, duration: 0.3, ease: "power2.in" }));
      });
    }
  },

  /* Q9 還好選了這裡（熱音社、好帥、成發上台）：演唱會。舞台燈掃來掃去、下面等化器在跳；字像打燈一樣砸下來 */
  9: {
    snd: "hat", panel: "st-stage", prop: "🎤",
    ch: [{ y: -110, scale: 1.7, rotation: () => R(-30, 30) }, { y: 0, scale: 1, rotation: 0, duration: 0.35, ease: "back.out(3)" }],
    deco() {
      sfx("spot", 0.7);
      [[60, -30, 0], [1860, 30, 0.15], [960, 0, 0.3]].forEach(([x, rot, d], i) => {
        const beam = bit("", "a-beam");
        beam.style.left = x - 260 + "px";
        gsap.set(beam, { rotation: rot, autoAlpha: 0 });
        A(gsap.to(beam, { autoAlpha: i === 2 ? 0.22 : 0.38, duration: 0.3, delay: d }));
        A(gsap.to(beam, { rotation: i === 2 ? 18 : -rot, duration: R(1.6, 2.4), ease: "sine.inOut", yoyo: true, repeat: -1, delay: d }));
      });
      const bars = [];
      for (let i = 0; i < 16; i++) {
        const b = bit("", "a-eq");
        b.style.background = aCols()[i % aCols().length];
        gsap.set(b, { x: 300 + i * 72, y: 920, scaleY: 0.2 });
        bars.push(b);
      }
      A(gsap.to(bars, { scaleY: () => R(0.15, 1), duration: 0.16, ease: "none", repeat: -1, repeatRefresh: true }));
      every(0.7, 1.2, () => {
        const p = sidePos();
        const s = bit("★", "a-note");
        s.style.color = R(aCols());
        oneShot(s, gsap.timeline()
          .fromTo(s, { x: p.x, y: p.y - 40, scale: 0, rotation: -180 }, { scale: R(1, 1.8), rotation: 0, duration: 0.4, ease: "back.out(3)" })
          .to(s, { scale: 0, rotation: 180, duration: 0.3, ease: "back.in(2)" }, "+=0.5"));
      });
    }
  },

  /* Q10 給學弟妹一句話：很溫柔。愛心、星星、小花慢慢往上飄，四個角落有柔光；字輕輕飄下來 */
  10: {
    snd: "chimeS", panel: "st-letter", prop: "💌",
    ch: [{ y: -40, scale: 1.5 }, { y: 0, scale: 1, duration: 0.6, ease: "power2.out" }],
    deco() {
      [[-150, -150], [1620, -150], [-150, 780], [1620, 780]].forEach(([x, y], i) => {
        const g = bit("", "a-glow");
        gsap.set(g, { x, y });
        A(gsap.fromTo(g, { scale: 0.7, autoAlpha: 0.4 }, { scale: 1.15, autoAlpha: 0.9, duration: R(1.8, 2.6), ease: "sine.inOut", yoyo: true, repeat: -1, delay: i * 0.4 }));
      });
      every(0.22, 0.45, () => {
        const h = bit(R(["♥", "✦", "✿", "★", "♥"]), "a-note");
        h.style.color = R(aCols());
        const x = R(-40, 1900);
        oneShot(h, gsap.timeline()
          .fromTo(h, { x, y: 1100, scale: R(0.5, 1.3), rotation: R(-30, 30) }, { y: -150, duration: R(6, 9), ease: "none" })
          .to(h, { x: "+=" + R(40, 90), rotation: "+=25", duration: R(1.2, 1.8), yoyo: true, repeat: 5, ease: "sine.inOut" }, 0));
      });
    }
  }
};

/* 回答開始前：原本漂浮的幾何圖形先退場，換成這一題自己的背景 */
function answerStyle(q, panel, avatar) {
  const st = q.id && ASTYLE[q.id];
  if (!st) return null;
  panel.classList.add(st.panel);
  const old = Array.from(decoEl.children);
  gsap.killTweensOf(old);
  gsap.to(old, { scale: 0, autoAlpha: 0, duration: 0.3, stagger: 0.02, ease: "back.in(2)", onComplete: () => old.forEach(e => e.remove()) });
  const prop = el("div", "abs a-prop a-emoji", st.prop, sceneEl);
  gsap.set(prop, { autoAlpha: 0 });
  A(gsap.timeline({ delay: 0.9 })
    .fromTo(prop, { autoAlpha: 0, scale: 0, rotation: -120 }, { autoAlpha: 1, scale: 1, rotation: 12, duration: 0.5, ease: "back.out(3)", onStart: () => sfx("pop", 0.6) })
    .call(() => wiggle(prop, 10, 1.4)));
  wait(0.5, () => st.deco({ panel, avatar }));
  return st;
}
