(function () {
  const show = matchMedia("(pointer: coarse)").matches || /[?&]dev\b/.test(location.search);
  let speed = 1;

  function jump(setup) {
    gsap.globalTimeline.getChildren(true, true, true).forEach(a => a.kill());
    startWallpaper();
    clearScene();
    transEl.innerHTML = "";
    $$(".pt, .cf", fxEl).forEach(p => gsap.set(p, { autoAlpha: 0 }));
    gsap.set(world, { clearProps: "transform" });
    gsap.set("#flash", { opacity: 0 });
    letterbox(false);
    ST.locked = false;
    ST.justSeen = null;
    ST.newSeen = false;
    setup();
  }
  const range = (a, b) => new Set(Array.from({ length: b - a + 1 }, (_, i) => a + i));
  function menuWith(seen, inter) {
    ST.seen = seen;
    ST.intermission = inter;
    ST.unlocked = false;
    ST.menuShown = seen.size > 0;
    sceneMenu();
  }
  function question(id) {
    const i = id - 1, row = Math.floor(i / 5);
    ST.menuShown = true;
    ST.menuReached = true;
    sceneQuestion(id, CARD_COLORS[(i + row * 2) % 5]);
  }

  const SCENES = [
    ["開頭", () => scenePlay()],
    ["DVD 彩蛋", () => { scenePlay(); dvd(); }],
    ["假開頭（爛簡報）", () => { scenePlay(); fakeIntro(); }],
    ["成員", () => sceneMembers()],
    ["大標題", () => sceneIntro()],
    ["受訪者卡", () => sceneProfile()],
    ["學校", () => sceneSchool()],
    ["開始拷問囉", () => sceneKickoff()],
    ["選單", () => menuWith(new Set(), false)],
    ["中場（電量）", () => menuWith(range(1, 5), false)],
    ["解鎖 Q11", () => menuWith(range(1, 10), true)],
    ["Q11", () => { ST.unlocked = true; sceneQ11(); }],
    ["謝謝大家", () => sceneThanks()],
    ["片尾名單", () => sceneCredits()],
    ["最後一幕", () => sceneFinale()]
  ];

  const root = el("div", "dev" + (show ? "" : " hide"), `
    <div class="dev-fab">
      <button class="dev-next" title="下一步">⏭</button>
      <button class="dev-open" title="控制面板">☰</button>
    </div>
    <div class="dev-panel" hidden>
      <div class="dev-row">
        <button class="dev-big dev-next">⏭ 下一步</button>
        <button class="dev-close">✕</button>
      </div>
      <div class="dev-h">播放速度</div>
      <div class="dev-row dev-speed">${[1, 2, 4, 8].map(v => `<button data-v="${v}">${v}x</button>`).join("")}</div>
      <div class="dev-h">跳到某一題（學長回答）</div>
      <div class="dev-grid dev-q">${QUESTIONS.map(q => `<button data-q="${q.id}">Q${q.id}</button>`).join("")}</div>
      <div class="dev-h">跳到某一幕</div>
      <div class="dev-grid dev-s">${SCENES.map((s, i) => `<button data-s="${i}">${s[0]}</button>`).join("")}</div>
      <div class="dev-h">開關</div>
      <div class="dev-row">
        <button class="dev-mute">🔊 音效開</button>
        <button class="dev-fs">⛶ 全螢幕</button>
      </div>
      <div class="dev-row"><button class="dev-sc">🔊 音量測試／EQ</button></div>
    </div>`, document.body);

  const panel = $(".dev-panel", root);
  const openBtn = $(".dev-open", root);
  const muteBtn = $(".dev-mute", root);
  const refresh = () => {
    muteBtn.textContent = SFX.on ? "🔊 音效開" : "🔇 靜音";
    $$(".dev-speed button", root).forEach(b => b.classList.toggle("on", +b.dataset.v === speed));
    openBtn.textContent = speed === 1 ? "☰" : speed + "x";
  };
  const close = () => { panel.hidden = true; };
  const tap = (sel, fn) => $$(sel, root).forEach(b => b.addEventListener("click", (e) => { e.stopPropagation(); SFX.prime(); fn(b); refresh(); }));

  tap(".dev-next", () => nextStep());
  tap(".dev-open", () => { panel.hidden = !panel.hidden; });
  tap(".dev-close", close);
  tap(".dev-speed button", (b) => { speed = +b.dataset.v; gsap.globalTimeline.timeScale(speed); });
  tap(".dev-q button", (b) => { close(); jump(() => question(+b.dataset.q)); });
  tap(".dev-s button", (b) => { close(); jump(SCENES[+b.dataset.s][1]); });
  tap(".dev-mute", () => setSound(!SFX.on));
  tap(".dev-sc", () => { close(); soundCheck(true); });
  tap(".dev-fs", () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  });
  refresh();

  function fitDev() {
    if (!document.documentElement.classList.contains("ios-wide")) return;
    const pt = innerHeight > innerWidth ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    const k = innerWidth / pt;
    root.style.zoom = k;
    panel.style.width = Math.min(pt * 0.94, 430) + "px";
    panel.style.maxHeight = innerHeight / k - 72 + "px";
  }
  fitDev();
  addEventListener("resize", fitDev);

  addEventListener("keydown", (e) => {
    if (e.key !== "d" && e.key !== "D") return;
    root.classList.toggle("hide");
    if (root.classList.contains("hide")) close();
  });
})();
