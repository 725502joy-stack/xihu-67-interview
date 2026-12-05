/* =========================================================
   桌布（電腦版）：用 Shaders（WebGPU）即時畫
   - 一層慢慢流動的網狀漸層，顏色跟著每一幕的 MOODS 換
   - 三顆真的會折射的液態玻璃透鏡，在畫面邊緣慢慢漂
   - 一層很淡的底片顆粒，讓漸層不會有色帶、看起來比較有質感
   手機／低效能模式／不支援 WebGPU 的瀏覽器，直接用原本的 CSS 桌布
   ========================================================= */
const ShaderBG = {
  inst: null,
  cols: null,
  mood(m, dur) {
    if (!this.inst) return;
    const to = { s0: m.base, s1: m.c[0], s2: m.c[1], s3: m.c[2], s4: m.c[3] };
    gsap.to(this.cols, { ...to, duration: dur, ease: "sine.inOut", overwrite: true, onUpdate: () => this.push() });
  },
  push() {
    const c = this.cols;
    if (!this.inst) return;
    this.inst.update("mesh", { stops: [
      { color: c.s0, position: 0 }, { color: c.s1, position: 0.25 }, { color: c.s2, position: 0.5 },
      { color: c.s3, position: 0.75 }, { color: c.s4, position: 1 }
    ] });
  },
  /* 透鏡慢慢漂：每顆各自繞一個小圈（開發面板跳幕會清掉所有動畫，所以會再叫一次） */
  drift() {
    if (!this.inst) return;
    LENSES.forEach((l, i) => {
      if (!l.p) l.p = { x: l.x, y: l.y };
      const p = l.p;
      gsap.killTweensOf(p);
      gsap.to(p, {
        x: () => l.x + R(-0.06, 0.06), y: () => l.y + R(-0.08, 0.08),
        duration: () => R(9, 14), ease: "sine.inOut", repeat: -1, yoyo: true, repeatRefresh: true, delay: -i * 3,
        onUpdate: () => this.inst && this.inst.update(l.id, { center: { x: p.x, y: p.y } })
      });
    });
  },
  /* 整個畫面被蓋住的時候（成員介紹的 GTA 開頭）先停掉，不要讓內顯白白一直畫看不到的桌布 */
  pause(on) {
    try { this.inst && (on ? this.inst.pause() : this.inst.resume()); } catch (e) { /* 停不了就算了 */ }
  },
  off() {
    document.body.classList.remove("shaderbg");
    try { this.inst && this.inst.destroy(); } catch (e) { /* 已經壞掉就算了 */ }
    this.inst = null;
    const cv = document.getElementById("bgShader");
    if (cv) cv.remove();
  }
};

/* 透鏡：位置是 0–1 的畫面比例，r 是大小 */
const LENSES = [
  { id: "lens1", x: 0.1, y: 0.2, s: 0.62 },
  { id: "lens2", x: 0.9, y: 0.78, s: 0.82 },
  { id: "lens3", x: 0.84, y: 0.12, s: 0.36 }
];

(async function startShaderBG() {
  const L = window.ShadersLib;
  if (!L || FX.low) return;
  let ok = false;
  try { ok = L.isWebGPUSupported(); } catch (e) { ok = false; }
  if (!ok) return;

  const m = MOODS[FX.bg] || MOODS[C.cream];
  ShaderBG.cols = { s0: m.base, s1: m.c[0], s2: m.c[1], s3: m.c[2], s4: m.c[3] };
  const c = ShaderBG.cols;

  const canvas = document.createElement("canvas");
  canvas.id = "bgShader";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const lens = (l) => ({
    type: "Glass", id: l.id,
    props: {
      shape: { type: "circleSDF", radius: 0.35 },
      center: { x: l.x, y: l.y }, scale: l.s,
      refraction: 0.85, edgeSoftness: 0.06, blur: 0,
      aberration: 0.1, highlight: 0.16, highlightColor: "#ffffff",
      innerZoom: 1.12, lightAngle: 300, fresnel: 0.35, fresnelColor: "#ffffff"
    }
  });

  try {
    ShaderBG.inst = await L.createShader(canvas, {
      components: [
        { type: "MeshGradient", id: "mesh", props: {
          stops: [
            { color: c.s0, position: 0 }, { color: c.s1, position: 0.25 }, { color: c.s2, position: 0.5 },
            { color: c.s3, position: 0.75 }, { color: c.s4, position: 1 }
          ],
          colorSpace: "oklab", count: 6, smoothness: 2.4, variation: 0.3, swirl: 0.25, drift: 0.45, speed: 0.35, seed: 7
        } },
        ...LENSES.map(lens),
        { type: "FilmGrain", props: { strength: 0.12, bias: 0.6 } }
      ]
    }, {
      disableTelemetry: true,
      onError: () => ShaderBG.off()
    });
  } catch (e) {
    ShaderBG.off();
    return;
  }
  if (!ShaderBG.inst || ShaderBG.inst.getFailureReason()) { ShaderBG.off(); return; }
  document.body.classList.add("shaderbg");
  ShaderBG.push();

  ShaderBG.drift();
})();
