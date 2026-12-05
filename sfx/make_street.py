# 街頭版音效（2026-12-06 起）：用 sfx/sources/ 裡的真實錄音（Freesound，CC0）剪成網站用的音效。
# 改音效：改下面的設定 → python sfx/make_street.py <game-sfx 的 scripts 資料夾>
#   1. 需要變音高的錄音先用 ffmpeg 做到 sfx/sources/_work/（不放上網站，每次重做）
#   2. 每個輸出檔寫一個 sfx/patches/<名字>.json（錄音從哪裡剪、濾波、多大聲）
#   3. 用 game-sfx 的 sfx.py 算成 assets/sfx/<名字>.wav（檔名跟舊的一樣，js/fx.js 的 SOUNDS 不用改）
import json, math, os, random, struct, subprocess, sys, wave

HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, "patches")
SRC = os.path.join(HERE, "sources")
WORK = os.path.join(SRC, "_work")
OUT = os.path.join(HERE, "..", "assets", "sfx")
SR = 44100
os.makedirs(WORK, exist_ok=True)


def pitched(name, semis):
    """錄音整個變調（連長度一起變，像轉快轉慢唱片），存到 _work/。"""
    dst = os.path.join(WORK, f"{name}_{semis:+.2f}.wav")
    if not os.path.exists(dst):
        r = 2 ** (semis / 12)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(SRC, name + ".mp3"),
                        "-af", f"aresample={SR},asetrate={SR * r:.3f},aresample={SR}", "-ac", "1", dst], check=True)
    return "../sources/_work/" + os.path.basename(dst)


def pluck(name, f, dur=0.45, bright=0.55, seed=1):
    """撥弦（Karplus-Strong：一小段雜訊在延遲線裡來回、越來越暗，聽起來就是真的弦）。"""
    dst = os.path.join(WORK, name + ".wav")
    rng = random.Random(seed)
    n = round(SR / f - 0.5)  # 兩點平均會多半個樣本的延遲，扣掉才準
    buf = [rng.uniform(-1, 1) for _ in range(n)]
    for _ in range(2):  # 先磨一下，撥片不要那麼刺
        buf = [(buf[i] + buf[i - 1]) / 2 for i in range(n)]
    out, decay = [], 0.996
    for k in range(int(dur * SR)):
        i = k % n
        v = buf[i]
        out.append(v)
        buf[i] = decay * (bright * v + (1 - bright) * buf[(i + 1) % n])
    peak = max(abs(v) for v in out) or 1
    with wave.open(dst, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(32000 * v / peak)) for v in out))
    return "../sources/_work/" + name + ".wav"


def S(src, start=0.0, length=None, a=0.002, r=None, hp=None, lp=None, gain=0, at=0, semis=None):
    """一層錄音：src = sources 裡的檔名（或已經處理好的路徑），從 start 秒剪 length 秒，r = 結尾淡出幾秒。"""
    f = src if src.startswith("../") else (pitched(src, semis) if semis else f"../sources/{src}.mp3")
    L = {"wave": "sample", "file": f, "start": start}
    if length:
        L["length"] = length
        rel = min(r if r is not None else 0.03, length * 0.8)
        L["env"] = {"attack": a, "hold": max(0.0, length - a - rel), "release": rel, "curve": 2}
    flt = []
    if hp: flt.append({"type": "highpass", "cutoff": hp})
    if lp: flt.append({"type": "lowpass", "cutoff": lp})
    if flt: L["filters"] = flt
    if gain: L["gain_db"] = gain
    if at: L["at"] = [at]
    return L


JOBS = []  # (patch 名字, --variants)


def save(name, desc, layers, lufs, hp=80, reverb=None, variants=0, vary=None):
    d = {"name": name, "description": desc, "layers": layers,
         "master": {"lufs": lufs, "peak_db": -1, "highpass": hp}, "vary": vary or {"pitch": 0, "gain_db": 0}}
    if reverb: d["master"]["reverb"] = {"mix": reverb[0], "decay": reverb[1]}
    with open(os.path.join(P, name + ".json"), "w", encoding="utf-8", newline="\n") as fp:
        json.dump(d, fp, ensure_ascii=False, indent=1)
        fp.write("\n")
    JOBS.append((name, variants))


# ---------- 按鈕、滑鼠 ----------
save("click", "按下按鈕：塑膠按鍵「喀」。", [S("click_btn", 0.015, 0.12, r=0.05, lp=10000)], -25, hp=300)
save("hover", "滑鼠移上去：噴漆罐裡的珠子輕輕「叩」一下。", [S("rattle", 0.055, 0.07, r=0.04, lp=9000)], -34, hp=800)

# ---------- 東西冒出來／動作 ----------
save("pop_01", "東西冒出來：拔噴漆罐蓋子「啵」。", [S("cap_spray", 0.055, 0.14, r=0.06, lp=10000)], -25.5, hp=200)
save("pop_02", "東西冒出來：麥克筆蓋蓋上「喀」。", [S("cap_sharpie", 1.575, 0.14, r=0.06, lp=10000)], -25.5, hp=200)
save("pop_03", "東西冒出來：拔麥克筆蓋「啵」。", [S("cap_sharpie", 0.235, 0.12, r=0.05, lp=10000)], -25.5, hp=200)
save("tap", "文字一行一行跳出來：鉛筆點在紙上，很小聲。", [S("pencil_tap", 0, 0.08, r=0.04)], -29.5, hp=400,
     variants=3, vary={"pitch": 1.5, "gain_db": 1})
save("blip", "點點、數字跳動：噴漆罐裡的珠子「喀」一下（比 hover 大聲）。", [S("rattle", 0.305, 0.08, r=0.04, lp=7000)], -30, hp=600)
save("swish", "東西滑進來／滑出去：揮一下「咻」。", [S("swing_woosh", 0.02, 0.28, a=0.01, r=0.08, lp=9000)], -28, hp=250)
save("whoosh", "換場、鏡頭拉進去：比較大的一陣風「咻——」。", [S("swoosh1", 0.11, 0.34, a=0.01, r=0.1)], -23, hp=150)
save("zip", "東西被拉走、載入條往前衝：撕一段膠帶「嘶啦」。", [S("tape2", 0.185, 0.27, r=0.08)], -27, hp=200)
save("flip", "卡片翻面：翻一張紙「啪啦」。", [S("page_turn", 0.042, 0.29, r=0.1)], -26, hp=300)
save("thud", "字落地：紙箱「咚」。", [S("box_thud", 0.055, 0.2, r=0.08)], -24, hp=60)
save("drop", "東西掉下來：滑哨往下「咻～」。", [S("whistle_down", 0, 0.8, r=0.25, lp=8000)], -28, hp=300)
save("draw", "畫線、劃重點：噴漆「嘶——」。", [S("spray_short", 0.05, 0.48, a=0.015, r=0.12, lp=9000)], -30, hp=500)
save("stamp", "蓋章：真的印章「碰」在紙上。", [S("stamp", 0.495, 0.25, r=0.1)], -22, hp=80)
save("wobble", "抖抖：門擋彈簧「啵嚶嚶」。", [S("doorstop", 0, 0.7, r=0.3)], -27, hp=100)
save("hiss", "冒煙、蒸氣：「噗嘶——」。", [S("steam", 0.035, 0.64, a=0.03, r=0.2, lp=10000)], -30, hp=300)
for i, t in enumerate([0.04, 0.677, 1.355]):
    save("boing_%02d" % (i + 1), "彈跳：籃球拍在球場上「咚」。", [S("ball2", t, 0.22, r=0.08)], -24.8, hp=60)

# ---------- 大字砸下來：同一個大鼓當「重量」+ 不同的拍打聲當「材質」+ 一點點空間 ----------
for i, (src, t) in enumerate([("wall_slap", 0.5), ("paper_slap", 0.0), ("punch", 0.005)]):
    save("slam_%02d" % (i + 1), "大字砸下來：大鼓 + 一掌拍在牆上／紙上／重擊。",
         [S("kick", 0.095, 0.22, r=0.1), S(src, t, 0.3, r=0.12, gain=-3)], -19.5, hp=45, reverb=(0.05, 0.3))

# ---------- 閃亮、叮 ----------
save("sparkle_soft", "閃亮：風鈴（mark tree）刷下來。", [S("marktree", 0, 1.0, r=0.4, lp=9000)], -30.6, hp=1000)
save("sparkle", "閃亮（大聲版，現在沒用到）：風鈴刷下來。", [S("marktree", 0, 1.0, r=0.4, lp=9000)], -24, hp=1000)
save("shine", "反光掃過去：一串小鈴鐺。", [S("magic", 0.468, 0.78, r=0.4, lp=9000)], -30, hp=800)
save("chime", "結尾的字出現：清清的「叮」。", [S("ding", 0.042, 0.8, r=0.5, lp=8000)], -27, hp=300)

# ---------- 一般 ----------
save("fanfare", "時間到、充電完成、金句：一群人歡呼「喔——！」。", [S("cheer", 0.3, 1.5, a=0.08, r=0.6)], -22, hp=150)
save("fail", "出糗、答錯：益智節目的蜂鳴器「嗶——」。", [S("buzzer", 0, 0.6, r=0.08, lp=5000)], -22, hp=150)
save("boom", "大爆炸：很低的重擊 + 一點爆炸的碎聲。",
     [S("bass_impact", 0.055, 1.5, r=0.8), S("boom", 0, 0.4, r=0.25, gain=-8)], -17, hp=30)
save("glitch", "解鎖前的雜訊：訊號干擾「滋滋」。", [S("glitch", 0.028, 0.54, r=0.05, lp=10000)], -24, hp=200)
save("rumble", "解鎖的震動：真的鐵捲門轟隆隆。", [S("shutter", 0, 1.6, a=0.05, r=0.5)], -24, hp=60)
save("shutter", "鐵捲門轉場：鐵捲門拉下來再拉上去。", [S("shutter", 0, 1.3, a=0.02, r=0.4)], -22, hp=60)
save("notes", "音符：吉他刷一下和弦。", [S("guitar_chord", 0.01, 0.65, r=0.2)], -25, hp=100)
save("snore", "睡著：打呼。", [S("snore", 0.033, 0.95, r=0.2)], -27, hp=100)
for i, (src, t, l) in enumerate([("typewriter", 0.005, 0.11), ("typewriter", 0.175, 0.1), ("typewriter3", 0.005, 0.12)]):
    save("type_%02d" % (i + 1), "打字機：一個字敲一下。", [S(src, t, l, r=0.04, lp=9000)], -30.5, hp=300)
save("tick", "倒數：時鐘「滴」。", [S("clock2", 0.235, 0.07, r=0.035)], -23, hp=300)
save("tick_hi", "倒數最後兩秒：時鐘「答」，比較大聲。", [S("clock2", 0.465, 0.08, r=0.04, lp=7000)], -21, hp=300)

# ---------- 每一題回答的打字聲（每個字響一次，很小聲） ----------
for i, t in enumerate([0.3, 0.64, 0.93]):
    save("ty_spoke_%02d" % (i + 1), "Q1 騎車：腳踏車飛輪「喀啦」一小段。", [S("freewheel", t, 0.05, r=0.02)], -31.2, hp=500)
for i, t in enumerate([0.09, 0.9, 0.64]):
    save("ty_pencil_%02d" % (i + 1), "Q2 讀書：鉛筆在紙上寫一筆。", [S("pencil_draw", t, 0.08, r=0.03, lp=9000)], -31.7, hp=400)
for i, (src, t, sm) in enumerate([("chop", 0.045, None), ("chop2", 0.055, None), ("chop", 0.045, 1.5)]):
    save("ty_bloop_%02d" % (i + 1), "Q3 餐飲：菜刀在砧板上切一下。", [S(src, t, 0.11, r=0.05, semis=sm)], -31.2, hp=200)
for i, t in enumerate([0.115, 0.325, 0.565]):
    save("ty_wood_%02d" % (i + 1), "Q4 上課：敲木頭「叩」。", [S("knock", t, 0.1, r=0.05)], -30.8, hp=150)
for i, (t, sm) in enumerate([(0.005, None), (0.125, None), (0.005, 2)]):
    save("ty_pip_%02d" % (i + 1), "Q5 問問題：鍵盤打字。", [S("keyboard", t, 0.09, r=0.04, semis=sm)], -30.8, hp=300)
save("ty_tock", "Q6 緊張：時鐘滴答。", [S("clock", 0.025, 0.08, r=0.04)], -30, hp=300)
for i, f in enumerate([392, 440, 494, 587, 659]):  # G 大調五聲音階，跟舊的一樣
    save("ty_pluck_%d" % (i + 1), "Q7 熱音社：撥一根吉他弦。", [S(pluck(f"pluck_{f}", f, seed=i + 1), 0, 0.3, r=0.2)], -30, hp=120)
for i, sm in enumerate([12, 14, 16]):  # 拇指琴錄音是 C4，往上一個八度：C5 D5 E5
    save("ty_kalimba_%02d" % (i + 1), "Q8 未來：拇指琴「叮」。", [S("kalimba", 0, 0.3, r=0.2, semis=sm)], -30.8, hp=200)
save("ty_hat", "Q9 熱音社表演：鼓手敲一下 hi-hat。", [S("hihat2", 0, 0.12, r=0.06, lp=11000)], -31, hp=2000)
for i, sm in enumerate([-12, -10, -8, -5]):  # 鐵琴錄音是 C7，往下一個八度：C6 D6 E6 G6
    save("ty_chime_%d" % (i + 1), "Q10 給學弟妹：鐵琴輕輕一下。", [S("glock", 0, 0.4, r=0.3, semis=sm)], -31, hp=300)

# ---------- 回答背景的小東西 ----------
save("d_scribble", "Q2 背景塗鴉：鉛筆亂畫。", [S("scribble", 0.018, 0.38, a=0.01, r=0.1, lp=10000)], -28, hp=300)
for i, (src, sm) in enumerate([("bubble1", None), ("bubble2", None), ("bubble1", 3)]):
    save("d_bubble_%02d" % (i + 1), "Q3 鍋子冒泡泡：「啵」。", [S(src, 0, 0.1, r=0.04, semis=sm)], -28.8, hp=200)
save("d_idea", "Q5 想到了：燈泡「喀」亮起來 + 小小一聲「叮」。",
     [S("flashlight", 0, 0.16, r=0.04), S("ding", 0.03, 0.5, r=0.35, lp=8000, gain=-9, at=0.12)], -27, hp=200)
save("d_spot", "Q9 聚光燈打開：大電閘「喀咚」。", [S("breaker", 0, 0.4, r=0.15)], -27, hp=60)
for i, (src, t, sm) in enumerate([("drop1", 0.015, None), ("drop2", 0.005, None), ("drop1", 0.015, 2)]):
    save("d_rain_%02d" % (i + 1), "Q7 下雨：一滴水。", [S(src, t, 0.1, r=0.05, semis=sm)], -31.7, hp=300)

if __name__ == "__main__":
    print(f"{len(JOBS)} 個設定檔寫好了")
    if len(sys.argv) > 1:
        sfxpy = os.path.join(sys.argv[1], "sfx.py")
        bad = []
        for name, v in JOBS:
            cmd = [sys.executable, sfxpy, os.path.join(P, name + ".json"), "-o", OUT] + (["--variants", str(v)] if v else [])
            r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
            print(r.stdout.strip())
            if r.returncode:
                bad.append(name); print(r.stderr.strip())
        print("失敗：" + ", ".join(bad) if bad else "全部算好了")
