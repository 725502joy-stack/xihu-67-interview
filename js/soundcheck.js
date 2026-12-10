const EQ_BANDS = [
  { f: 80,    type: "lowshelf",  name: "超低音" },
  { f: 250,   type: "peaking",   name: "低音" },
  { f: 800,   type: "peaking",   name: "中音" },
  { f: 2000,  type: "peaking",   name: "人聲" },
  { f: 5000,  type: "peaking",   name: "清晰度" },
  { f: 12000, type: "highshelf", name: "空氣感" }
];
const EQ_PRESETS = {
  "平的（原音）": [0, 0, 0, 0, 0, 0],
  "爛喇叭：變清楚": [-6, -3, 0, 3, 4, 2],
  "喇叭一大聲就破": [-12, -6, -1, 2, 3, 0],
  "聲音悶悶的": [-3, -2, 0, 4, 6, 4]
};
const SC_KEY = "xihu-soundcheck";

const SC = {
  eq: [], post: null, lim: null, meter: null,
  gains: [0, 0, 0, 0, 0, 0], vol: 100,
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(SC_KEY) || "null");
      if (s && Array.isArray(s.g) && s.g.length === 6) this.gains = s.g.map(v => Math.max(-12, Math.min(12, +v || 0)));
      if (s && s.v !== undefined) this.vol = Math.max(0, Math.min(150, +s.v || 0));
    } catch (e) {}
  },
  save() { try { localStorage.setItem(SC_KEY, JSON.stringify({ g: this.gains, v: this.vol })); } catch (e) {} },
  wire() {
    const ctx = SFX.ctx;
    if (!ctx || this.post) return;
    SFX.out.disconnect();
    let prev = SFX.out;
    EQ_BANDS.forEach((b, i) => {
      const f = ctx.createBiquadFilter();
      f.type = b.type;
      f.frequency.value = b.f;
      if (b.type === "peaking") f.Q.value = 1.0;
      f.gain.value = this.gains[i];
      prev.connect(f);
      prev = this.eq[i] = f;
    });
    this.post = ctx.createGain();
    this.lim = ctx.createDynamicsCompressor();
    Object.entries({ threshold: -1.5, knee: 0, ratio: 20, attack: 0.002, release: 0.12 }).forEach(([k, v]) => { this.lim[k].value = v; });
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 1024;
    prev.connect(this.post);
    this.post.connect(this.lim);
    this.lim.connect(this.meter);
    this.meter.connect(ctx.destination);
    this.applyVol();
  },
  setBand(i, db) {
    this.gains[i] = db;
    const f = this.eq[i];
    if (f) f.gain.setTargetAtTime(db, SFX.ctx.currentTime, 0.02);
  },
  applyVol() {
    const v = this.vol / 100;
    if (this.post) this.post.gain.setTargetAtTime(v, SFX.ctx.currentTime, 0.02);
    else {
      SFX.master = 0.8 * Math.min(1, v);
      if (BGM.cur) BGM.vol(BGM.cur.v, 0.05);
    }
  },
  peak() {
    if (!this.meter) return null;
    const a = this.buf || (this.buf = new Float32Array(this.meter.fftSize));
    this.meter.getFloatTimeDomainData(a);
    let m = 0;
    for (let i = 0; i < a.length; i++) { const x = Math.abs(a[i]); if (x > m) m = x; }
    return m;
  }
};
SC.load();
SC.wire();

const SC_SONG = { k: "wfl", at: MUSIC.wfl.A, len: 5, vol: 0.45 };
const SC_FX = [
  ["點一下", "click"], ["打字", "type"], ["砸下來", "slam"], ["Vine Boom", "vineBoom"],
  ["WASTED", "wasted"], ["空氣喇叭", "airhorn"], ["掌聲", "pptApplause"], ["任務完成", "missionPassed"]
];
let scSong = null;
function scStopSong(fade = 0.25) {
  const s = scSong;
  scSong = null;
  if (!s) return;
  clearTimeout(s.timer);
  if (s.src) {
    const t = SFX.ctx.currentTime, p = s.g.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(0, t + fade);
    try { s.src.stop(t + fade + 0.05); } catch (e) {}
  }
  if (s.el) { const a = s.el; gsap.killTweensOf(a); gsap.to(a, { volume: 0, duration: fade, ease: "none", onComplete: () => a.pause() }); }
  if (s.done) s.done();
}
function scPlaySong(done) {
  scStopSong(0.05);
  if (!SFX.on) setSound(true);
  const s = scSong = { done };
  const lvl = BGM.lvl(SC_SONG.vol);
  if (SFX.ctx) {
    if (SFX.ctx.state !== "running") SFX.ctx.resume().catch(() => {});
    BGM.load(SC_SONG.k).then(b => {
      if (!b || scSong !== s) return;
      const ctx = SFX.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = b;
      src.connect(g);
      g.connect(SFX.out);
      const t = ctx.currentTime + 0.03;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.05);
      g.gain.setValueAtTime(lvl, t + SC_SONG.len - 0.4);
      g.gain.linearRampToValueAtTime(0, t + SC_SONG.len);
      src.start(t, SC_SONG.at);
      src.stop(t + SC_SONG.len + 0.05);
      Object.assign(s, { src, g });
      s.timer = setTimeout(() => { if (scSong === s) scStopSong(0.05); }, SC_SONG.len * 1000 + 100);
    });
  } else {
    const a = new Audio(sfxURL(MUSIC[SC_SONG.k].file));
    try { a.currentTime = SC_SONG.at; } catch (e) {}
    a.volume = lvl;
    const p = a.play();
    if (p) p.catch(() => {});
    s.el = a;
    s.timer = setTimeout(() => { if (scSong === s) scStopSong(0.4); }, (SC_SONG.len - 0.4) * 1000);
  }
}
let scSeq = null;
function scPlayAll(done) {
  if (scSeq) scSeq.kill();
  if (!SFX.on) setSound(true);
  scSeq = gsap.timeline({ onComplete: () => { scSeq = null; done(); } });
  SC_FX.forEach(([, k], i) => {
    if (k === "type") for (let j = 0; j < 6; j++) scSeq.call(() => SFX.play("type"), [], i * 1.3 + j * 0.09);
    else scSeq.call(() => { SFX.last[k] = 0; SFX.play(k); }, [], i * 1.3);
  });
  scSeq.to({}, { duration: 1.5 });
}

const scEl = el("div", "snd", `
  <div class="snd-box">
    <div class="snd-head">
      <div class="snd-title">🔊 音量測試＋EQ</div>
      <div class="snd-tip">報告前在教室先調好：調好的值會記在這台電腦，下次打開也還在</div>
      <button class="snd-x" type="button">✕</button>
    </div>
    <div class="snd-cols">
      <div class="snd-col">
        <div class="snd-h">1　試聽</div>
        <button class="snd-btn snd-song" type="button">▶ Waiting For Love（5 秒）</button>
        <div class="snd-note">這是正片裡背景音樂的音量。調到後排聽得到、但不會蓋過人講話。</div>
        <div class="snd-fx">${SC_FX.map(([n, k]) => `<button class="snd-btn snd-sm" data-k="${k}" type="button">${n}</button>`).join("")}</div>
        <button class="snd-btn snd-all" type="button">▶ 音效全部輪一次</button>
        <div class="snd-h">2　網頁總音量 <b class="snd-vv"></b></div>
        <input class="snd-vol" type="range" min="0" max="150" step="5">
        <div class="snd-note">先把電腦／喇叭的音量調好，這個是最後微調用的。</div>
        <div class="snd-h">音量表</div>
        <div class="snd-meter"><i></i><span class="snd-clip">爆了</span></div>
      </div>
      <div class="snd-col">
        <div class="snd-h">3　EQ（等化器）<span class="snd-dis">直接雙擊開的檔案不能用 EQ，要用網址開</span></div>
        <div class="snd-pre">${Object.keys(EQ_PRESETS).map(n => `<button class="snd-btn snd-sm" data-p="${n}" type="button">${n}</button>`).join("")}</div>
        <div class="snd-eq">${EQ_BANDS.map((b, i) => `
          <label class="snd-band">
            <b class="snd-db" data-i="${i}">0</b>
            <input class="snd-slider" data-i="${i}" type="range" min="-12" max="12" step="1" orient="vertical">
            <span class="snd-bn">${b.name}</span>
            <span class="snd-hz">${b.f >= 1000 ? b.f / 1000 + "k" : b.f} Hz</span>
          </label>`).join("")}</div>
        <div class="snd-note">低音糊成一團、會「嗡嗡」破音 → 超低音、低音往下拉；講話聽不清楚 → 人聲、清晰度往上推。邊放音樂邊調最準。</div>
      </div>
    </div>
  </div>`, stage);
scEl.hidden = true;

const scSongBtn = $(".snd-song", scEl), scAllBtn = $(".snd-all", scEl), scVol = $(".snd-vol", scEl);
const scSliders = $$(".snd-slider", scEl), scDbs = $$(".snd-db", scEl);
const scBar = $(".snd-meter i", scEl), scClip = $(".snd-clip", scEl);
const scFmt = (v) => (v > 0 ? "+" : "") + v;
function scRefresh() {
  scSliders.forEach((s, i) => { s.value = SC.gains[i]; scDbs[i].textContent = scFmt(SC.gains[i]); });
  scVol.value = SC.vol;
  $(".snd-vv", scEl).textContent = SC.vol + "%";
  const cur = JSON.stringify(SC.gains);
  $$(".snd-pre button", scEl).forEach(b => b.classList.toggle("on", JSON.stringify(EQ_PRESETS[b.dataset.p]) === cur));
}
if (!SFX.ctx) { scEl.classList.add("no-eq"); scVol.max = 100; SC.vol = Math.min(SC.vol, 100); SC.applyVol(); }

["pointerdown", "click", "wheel"].forEach(t => scEl.addEventListener(t, (e) => e.stopPropagation()));
scEl.addEventListener("click", () => SFX.prime());
$(".snd-x", scEl).addEventListener("click", () => soundCheck(false));
scSongBtn.addEventListener("click", () => {
  if (scSong) { scStopSong(); return; }
  scSongBtn.classList.add("on");
  scSongBtn.textContent = "■ 停止";
  scPlaySong(() => { scSongBtn.classList.remove("on"); scSongBtn.textContent = "▶ Waiting For Love（5 秒）"; });
});
$$(".snd-fx button", scEl).forEach(b => b.addEventListener("click", () => {
  if (!SFX.on) setSound(true);
  const k = b.dataset.k;
  if (k === "type") { for (let j = 0; j < 6; j++) setTimeout(() => SFX.play("type"), j * 90); return; }
  SFX.last[k] = 0;
  SFX.play(k);
}));
scAllBtn.addEventListener("click", () => {
  if (scSeq) { scSeq.kill(); scSeq = null; scAllBtn.classList.remove("on"); return; }
  scAllBtn.classList.add("on");
  scPlayAll(() => scAllBtn.classList.remove("on"));
});
scVol.addEventListener("input", () => { SC.vol = +scVol.value; SC.applyVol(); SC.save(); scRefresh(); });
scSliders.forEach(s => s.addEventListener("input", () => { SC.setBand(+s.dataset.i, +s.value); SC.save(); scRefresh(); }));
$$(".snd-pre button", scEl).forEach(b => b.addEventListener("click", () => {
  EQ_PRESETS[b.dataset.p].forEach((v, i) => SC.setBand(i, v));
  SC.save();
  scRefresh();
}));

let scHold = 0;
function scTick() {
  const p = SC.peak();
  if (p === null) return;
  const db = p > 0 ? 20 * Math.log10(p) : -100;
  const w = Math.max(0, Math.min(1, (db + 48) / 48));
  scBar.style.transform = `scaleX(${w})`;
  scBar.style.background = db > -3 ? "#FF3B30" : db > -12 ? "var(--yel)" : "#3DDC84";
  if (db > -1) scHold = performance.now();
  scClip.style.opacity = performance.now() - scHold < 800 ? 1 : 0;
}

function soundCheck(on = scEl.hidden) {
  if (on === !scEl.hidden) return;
  scEl.hidden = !on;
  if (on) {
    SFX.prime();
    if (SFX.ctx && SFX.ctx.state !== "running") SFX.ctx.resume().catch(() => {});
    scRefresh();
    if (SC.meter) gsap.ticker.add(scTick);
    gsap.fromTo($(".snd-box", scEl), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power3.out" });
  } else {
    gsap.ticker.remove(scTick);
    scStopSong();
    if (scSeq) { scSeq.kill(); scSeq = null; scAllBtn.classList.remove("on"); }
  }
}

addEventListener("keydown", (e) => {
  const k = e.key;
  if ((k === "v" || k === "V") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopImmediatePropagation(); soundCheck(); return; }
  if (scEl.hidden) return;
  if (k === "Escape") { e.stopImmediatePropagation(); soundCheck(false); return; }
  if (/^[fFmM]$/.test(k) || k === "F11" || k === "F12" || (k === "F5" && (e.ctrlKey || e.shiftKey))) return;
  if (e.target && e.target.matches && e.target.matches("input[type=range]") && /^Arrow/.test(k)) { e.stopImmediatePropagation(); return; }
  e.stopImmediatePropagation();
  if ([" ", "Enter", "PageDown", "PageUp", "ArrowLeft", "ArrowRight"].includes(k)) e.preventDefault();
}, true);
