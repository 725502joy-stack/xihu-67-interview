# 產生 sfx/patches/*.json（音效的原始設定檔）。改音效：改這裡 → 重跑 → 用 game-sfx 的 sfx.py 重新算圖
import json, os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), "patches")
WOOD = [[1, 0, 1], [2.76, -8, 0.5], [5.4, -16, 0.3]]
RICH = [[1, 0, 1], [2, -10, 0.6], [3, -18, 0.4]]

def env(a, h, r, c=2.5): return {"attack": a, "hold": h, "release": r, "curve": c}
def save(name, desc, layers, master, expect=None, vary=None):
    d = {"name": name, "description": desc, "layers": layers, "master": master,
         "vary": vary or {"pitch": 0.5, "gain_db": 1}}
    if expect: d["expect"] = expect
    json.dump(d, open(os.path.join(P, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

save("click", "按鈕按下：小小的雜訊 tick + 往下掉一點的三角波。",
 [{"wave": "noise", "env": env(0.0005, 0.001, 0.006, 3), "filters": [{"type": "highpass", "cutoff": 3000}, {"type": "lowpass", "cutoff": 9000}], "gain_db": -6},
  {"wave": "triangle", "freq": [[0, 1900], [0.03, 1600]], "env": env(0.0005, 0.002, 0.025, 3)}],
 {"lufs": -25, "peak_db": -1, "highpass": 300}, {"duration": [0.015, 0.06]})

save("pop", "東西冒出來：泡泡「啵」，正弦波快速往下掉。",
 [{"wave": "sine", "freq": [[0, 1250], [0.05, 380]], "env": env(0.001, 0.004, 0.07, 3)},
  {"wave": "noise", "env": env(0.0005, 0.001, 0.008, 3), "filters": [{"type": "highpass", "cutoff": 2500}, {"type": "lowpass", "cutoff": 8000}], "gain_db": -16}],
 {"lufs": -25, "peak_db": -1, "highpass": 200}, {"pitch": "falling", "duration": [0.04, 0.15]}, {"pitch": 1.5, "gain_db": 1})

save("slam", "大字砸下來：卡通「咚」，圓圓的低音往下掉 + 木頭敲擊 + 一點拍打聲。",
 [{"wave": "sine", "freq": [[0, 230], [0.015, 150], [0.16, 55]], "env": env(0.001, 0.012, 0.18, 2.5), "drive": 2},
  {"wave": "sine", "freq": 380, "partials": WOOD, "env": env(0.0005, 0.002, 0.08, 3), "gain_db": -7},
  {"wave": "noise", "env": env(0.0005, 0.004, 0.03, 3), "filters": [{"type": "bandpass", "cutoff": 1500, "q": 0.8}, {"type": "lowpass", "cutoff": 6000}], "gain_db": -10}],
 {"lufs": -19, "peak_db": -1, "highpass": 45, "reverb": {"mix": 0.1, "decay": 0.35}},
 {"pitch": "falling", "duration": [0.12, 0.7]}, {"pitch": 1.5, "gain_db": 1.5})

save("boing", "名字彈跳：彈簧「啵嚶」，往上滑再彈一下。",
 [{"wave": "sine", "freq": [[0, 260], [0.07, 600], [0.25, 540]],
   "vibrato": {"rate": 16, "depth": [[0, 0], [0.06, 0], [0.08, 1.3], [0.28, 0.2]]},
   "partials": RICH, "env": env(0.003, 0.04, 0.22, 2), "drive": 0.4}],
 {"lufs": -24, "peak_db": -1, "highpass": 120, "reverb": {"mix": 0.08, "decay": 0.3}},
 {"pitch": "rising", "duration": [0.2, 0.6]}, {"pitch": 1.5, "gain_db": 1})

save("whoosh", "換場：一陣風「咻」，帶通雜訊由低掃到高再落下。",
 [{"wave": "noise", "env": env(0.13, 0.02, 0.22, 2),
   "filters": [{"type": "bandpass", "cutoff": [[0, 300], [0.15, 2200], [0.37, 500]], "q": 1.8}, {"type": "lowpass", "cutoff": 9000}]}],
 {"lufs": -23, "peak_db": -1, "highpass": 150}, {"duration": [0.25, 0.55]}, {"pitch": 1, "gain_db": 1})

save("type", "打字：很小聲的「嗶」，每個字隨機一點點音高。",
 [{"wave": "triangle", "freq": 1250, "env": env(0.0005, 0.004, 0.03, 3), "filters": [{"type": "lowpass", "cutoff": 6000}]},
  {"wave": "noise", "env": env(0.0005, 0.001, 0.004, 3), "filters": [{"type": "highpass", "cutoff": 4000}], "gain_db": -14}],
 {"lufs": -30, "peak_db": -1, "highpass": 400}, {"duration": [0.015, 0.07]}, {"pitch": 2, "gain_db": 1.5})

save("sparkle", "閃亮：一串高音小鈴鐺 + 一顆柔柔的鐘聲。",
 [{"wave": "sine", "freq": 2100, "at": [0, 0.04, 0.09, 0.13, 0.19, 0.24, 0.3, 0.37, 0.45],
   "jitter": {"time": 0.015, "pitch": 5, "gain_db": 4}, "env": env(0.001, 0.0, 0.07, 3), "filters": [{"type": "lowpass", "cutoff": 5000}], "gain_db": -11},
  {"wave": "sine", "freq": 1568, "fm": {"ratio": 3, "index": [[0, 1.6], [0.5, 0.2]]}, "env": env(0.002, 0.03, 0.55, 3), "gain_db": -4}],
 {"lufs": -24, "peak_db": -1, "highpass": 300, "reverb": {"mix": 0.18, "decay": 0.6}}, {"duration": [0.4, 1.4]})

save("fail", "出糗：卡通「哇—哇—哇—哇～」往下掉，最後一個音抖抖的。",
 [{"wave": "triangle",
   "freq": [[0, 392], [0.17, 392], [0.17, 370], [0.34, 370], [0.34, 349], [0.51, 349], [0.51, 330], [1.05, 300]],
   "vibrato": {"rate": 6, "depth": [[0, 0], [0.55, 0], [0.62, 0.5], [1.05, 0.6]]},
   "partials": RICH, "env": env(0.01, 0.82, 0.25, 2), "filters": [{"type": "lowpass", "cutoff": 2500}]}],
 {"lufs": -22, "peak_db": -1, "highpass": 150, "reverb": {"mix": 0.08, "decay": 0.3}},
 {"pitch": "falling", "duration": [0.9, 1.4]})

save("stamp", "蓋章：悶悶的「碰」+ 紙的拍打聲。",
 [{"wave": "sine", "freq": [[0, 170], [0.08, 70]], "env": env(0.001, 0.01, 0.1, 2.5), "drive": 1.5},
  {"wave": "noise", "env": env(0.0005, 0.006, 0.04, 3), "filters": [{"type": "bandpass", "cutoff": 900, "q": 1}], "gain_db": -6},
  {"wave": "sine", "freq": 300, "partials": WOOD, "env": env(0.0005, 0.002, 0.05, 3), "gain_db": -10}],
 {"lufs": -22, "peak_db": -1, "highpass": 50}, {"pitch": "falling", "duration": [0.08, 0.3]}, {"pitch": 1, "gain_db": 1})

save("tick", "倒數：木魚「叩」。",
 [{"wave": "sine", "freq": 900, "partials": WOOD, "env": env(0.0005, 0.002, 0.06, 3)},
  {"wave": "noise", "env": env(0.0005, 0.001, 0.005, 3), "filters": [{"type": "highpass", "cutoff": 3000}], "gain_db": -12}],
 {"lufs": -23, "peak_db": -1, "highpass": 250}, {"duration": [0.03, 0.15]})

save("tick_hi", "倒數最後兩秒：比較高、比較急的木魚。",
 [{"wave": "sine", "freq": 1350, "partials": WOOD, "env": env(0.0005, 0.002, 0.06, 3)},
  {"wave": "noise", "env": env(0.0005, 0.001, 0.005, 3), "filters": [{"type": "highpass", "cutoff": 3000}], "gain_db": -12}],
 {"lufs": -21, "peak_db": -1, "highpass": 250}, {"duration": [0.03, 0.15]})

save("boom", "大爆炸：雜訊爆裂 + 低頻轟隆往下沉 + 一點空間感。",
 [{"wave": "noise", "env": env(0.0005, 0.005, 0.03, 3), "filters": [{"type": "highpass", "cutoff": 1000}, {"type": "lowpass", "cutoff": 8000}], "gain_db": -10},
  {"wave": "noise", "env": env(0.012, 0.3, 0.8, 2.5), "filters": [{"type": "lowpass", "cutoff": [[0, 2600], [0.3, 700], [1.0, 180]]}], "drive": 0.8},
  {"wave": "sine", "freq": [[0, 70], [0.6, 38]], "env": env(0.002, 0.05, 0.65, 2), "drive": 1.5, "gain_db": -8}],
 {"lufs": -17, "peak_db": -1, "highpass": 30, "reverb": {"mix": 0.08, "decay": 0.5}}, {"duration": [0.7, 1.6]})

save("fanfare", "答對／完成：Do-Mi-Sol-Do 小號角，最後一個音拉長。",
 [{"wave": "triangle", "freq": [[0, 523], [0.09, 523], [0.09, 659], [0.18, 659], [0.18, 784], [0.27, 784], [0.27, 1047]],
   "env": env(0.003, 0.5, 0.3, 2.5)},
  {"wave": "sine", "freq": [[0, 1047], [0.09, 1047], [0.09, 1319], [0.18, 1319], [0.18, 1568], [0.27, 1568], [0.27, 2093]],
   "env": env(0.003, 0.45, 0.25, 3), "gain_db": -12}],
 {"lufs": -22, "peak_db": -1, "highpass": 200, "reverb": {"mix": 0.12, "decay": 0.45}},
 {"pitch": "rising", "duration": [0.6, 1.3]})

save("glitch", "系統警告：亂跳的 8-bit 嗶嗶 + 雜訊。",
 [{"wave": "square", "duty": 0.25,
   "freq": [[0, 880], [0.03, 880], [0.03, 233], [0.06, 233], [0.06, 1568], [0.09, 1568], [0.09, 330], [0.12, 330], [0.12, 1175], [0.15, 1175], [0.15, 196], [0.2, 196], [0.2, 988], [0.24, 988], [0.24, 262]],
   "env": env(0.001, 0.28, 0.04, 2), "filters": [{"type": "lowpass", "cutoff": 4500}]},
  {"wave": "noise", "at": [0, 0.09, 0.2], "env": env(0.0005, 0.02, 0.02, 2), "filters": [{"type": "bandpass", "cutoff": 2500, "q": 1}], "gain_db": -8}],
 {"lufs": -24, "peak_db": -1, "highpass": 200}, {"duration": [0.25, 0.5]})

# ---------- 第二批：讓每個動作都有聲音（全部更小聲） ----------
save("tap", "每個字落下／冒出：很輕的木頭「叩」。",
 [{"wave": "sine", "freq": 700, "partials": WOOD, "env": env(0.0005, 0.002, 0.04, 3)},
  {"wave": "noise", "env": env(0.0005, 0.001, 0.004, 3), "filters": [{"type": "highpass", "cutoff": 3000}], "gain_db": -14}],
 {"lufs": -29, "peak_db": -1, "highpass": 250}, {"duration": [0.02, 0.1]}, {"pitch": 3, "gain_db": 1.5})

save("thud", "一張卡片／一個字塊落地：軟軟的「咚」。",
 [{"wave": "sine", "freq": [[0, 180], [0.1, 70]], "env": env(0.001, 0.01, 0.12, 2.5), "drive": 1},
  {"wave": "noise", "env": env(0.0005, 0.004, 0.025, 3), "filters": [{"type": "bandpass", "cutoff": 1200, "q": 0.8}], "gain_db": -12}],
 {"lufs": -24, "peak_db": -1, "highpass": 50}, {"pitch": "falling", "duration": [0.08, 0.3]}, {"pitch": 1, "gain_db": 1})

save("hover", "滑鼠移到按鈕上：幾乎聽不到的「滴」。",
 [{"wave": "sine", "freq": 1500, "env": env(0.002, 0.004, 0.025, 2.5)}],
 {"lufs": -34, "peak_db": -1, "highpass": 600}, {"duration": [0.015, 0.06]})

save("swish", "東西滑進來／飛出去：短短的「咻」。",
 [{"wave": "noise", "env": env(0.05, 0.01, 0.12, 2),
   "filters": [{"type": "bandpass", "cutoff": [[0, 500], [0.06, 1600], [0.18, 600]], "q": 1.6}, {"type": "lowpass", "cutoff": 5000}]}],
 {"lufs": -28, "peak_db": -1, "highpass": 300}, {"duration": [0.12, 0.3]}, {"pitch": 1.5, "gain_db": 1.5})

save("blip", "點點、數字跳動：小小的往上「嗶」。",
 [{"wave": "triangle", "freq": [[0, 900], [0.04, 1350]], "env": env(0.001, 0.02, 0.04, 2.5)}],
 {"lufs": -29, "peak_db": -1, "highpass": 400}, {"pitch": "rising", "duration": [0.04, 0.12]})

save("flip", "卡片翻轉：紙片「啪啦啦」。",
 [{"wave": "noise", "at": [0, 0.045, 0.09, 0.13, 0.165], "jitter": {"time": 0.006, "pitch": 0, "gain_db": 3},
   "env": env(0.0005, 0.006, 0.025, 3), "filters": [{"type": "bandpass", "cutoff": 1800, "q": 1.2}]}],
 {"lufs": -26, "peak_db": -1, "highpass": 400}, {"duration": [0.15, 0.35]})

save("chime", "章節標題出現：一顆柔柔的小鐘。",
 [{"wave": "sine", "freq": 1319, "fm": {"ratio": 2, "index": [[0, 1.2], [0.4, 0.1]]}, "env": env(0.002, 0.02, 0.45, 3)},
  {"wave": "sine", "freq": 1976, "env": env(0.002, 0.01, 0.3, 3), "gain_db": -12}],
 {"lufs": -27, "peak_db": -1, "highpass": 300, "reverb": {"mix": 0.15, "decay": 0.5}}, {"duration": [0.3, 1.0]})

save("wobble", "搖晃／發抖：抖抖的「嗚哇哇」。",
 [{"wave": "sine", "freq": [[0, 330], [0.4, 300]], "vibrato": {"rate": 9, "depth": 1.2}, "partials": RICH, "env": env(0.02, 0.2, 0.15, 2)}],
 {"lufs": -27, "peak_db": -1, "highpass": 150}, {"duration": [0.3, 0.6]})

save("notes", "彈吉他：三個撥弦音 Do-Mi-Sol。",
 [{"wave": "triangle", "freq": [[0, 392], [0.14, 392], [0.14, 494], [0.28, 494], [0.28, 587]],
   "partials": [[1, 0, 1], [2, -8, 0.5], [3, -16, 0.3]], "env": env(0.002, 0.3, 0.35, 3), "filters": [{"type": "lowpass", "cutoff": 3500}]}],
 {"lufs": -25, "peak_db": -1, "highpass": 150, "reverb": {"mix": 0.12, "decay": 0.4}}, {"pitch": "rising", "duration": [0.5, 1.0]})

save("hiss", "冒煙／蒸氣：輕輕的「嘶——」。",
 [{"wave": "noise", "env": env(0.08, 0.25, 0.35, 2), "filters": [{"type": "highpass", "cutoff": 2500}, {"type": "lowpass", "cutoff": 7000}]}],
 {"lufs": -30, "peak_db": -1, "highpass": 1000}, {"duration": [0.5, 0.9]})

save("snore", "睡著：低低的「呼～」。",
 [{"wave": "saw", "freq": [[0, 110], [0.5, 95]], "env": env(0.15, 0.15, 0.25, 2), "filters": [{"type": "lowpass", "cutoff": 500}]},
  {"wave": "noise", "env": env(0.15, 0.15, 0.25, 2), "filters": [{"type": "bandpass", "cutoff": 600, "q": 1.5}], "gain_db": -10}],
 {"lufs": -27, "peak_db": -1, "highpass": 60}, {"duration": [0.4, 0.8]})

save("zip", "鏡頭拉近／東西被吸走：快速往上「咻溜」。",
 [{"wave": "sine", "freq": [[0, 300], [0.25, 1500]], "partials": RICH, "env": env(0.01, 0.15, 0.1, 2)},
  {"wave": "noise", "env": env(0.1, 0.05, 0.12, 2), "filters": [{"type": "bandpass", "cutoff": [[0, 800], [0.25, 4000]], "q": 2}], "gain_db": -8}],
 {"lufs": -27, "peak_db": -1, "highpass": 200}, {"pitch": "rising", "duration": [0.2, 0.45]})

save("drop", "字掉下去：滑音笛往下「咻～」。",
 [{"wave": "sine", "freq": [[0, 1400], [0.45, 350]], "partials": [[1, 0, 1], [2, -14, 0.5]], "env": env(0.01, 0.35, 0.1, 2)}],
 {"lufs": -28, "peak_db": -1, "highpass": 200}, {"pitch": "falling", "duration": [0.35, 0.6]})

save("draw", "畫線／螢光筆：麥克筆「唰」。",
 [{"wave": "noise", "env": env(0.03, 0.18, 0.08, 2),
   "filters": [{"type": "bandpass", "cutoff": [[0, 1300], [0.15, 1900], [0.28, 1500]], "q": 2.5}], "gain_db": 0},
  {"wave": "noise", "at": [0.02, 0.1, 0.18], "env": env(0.002, 0.01, 0.02, 2), "filters": [{"type": "bandpass", "cutoff": 1500, "q": 2}], "gain_db": -8}],
 {"lufs": -30, "peak_db": -1, "highpass": 800}, {"duration": [0.2, 0.4]})

save("shine", "卡片反光：一陣柔柔的亮晶晶。",
 [{"wave": "sine", "freq": [[0, 1000], [0.5, 1700]], "fm": {"ratio": 2, "index": 0.6}, "env": env(0.15, 0.1, 0.3, 2), "gain_db": -2},
  {"wave": "noise", "env": env(0.15, 0.1, 0.3, 2), "filters": [{"type": "highpass", "cutoff": 6000}, {"type": "lowpass", "cutoff": 10000}], "gain_db": -18}],
 {"lufs": -30, "peak_db": -1, "highpass": 600, "reverb": {"mix": 0.15, "decay": 0.5}}, {"pitch": "rising", "duration": [0.4, 0.9]})

save("rumble", "卡片一起狂抖：低低的轟轟聲越來越大。",
 [{"wave": "noise", "env": env(1.2, 0.2, 0.2, 2), "filters": [{"type": "lowpass", "cutoff": [[0, 250], [1.4, 600]]}], "drive": 0.6},
  {"wave": "sine", "freq": [[0, 55], [1.4, 75]], "env": env(1.2, 0.2, 0.2, 2), "gain_db": -6}],
 {"lufs": -24, "peak_db": -1, "highpass": 30}, {"duration": [1.3, 1.8]})


# ---------- 成員登場：每個人一個專屬音效 ----------
THUMP = {"wave": "sine", "freq": [[0, 170], [0.09, 65]], "env": env(0.001, 0.01, 0.1, 2.5), "drive": 1, "gain_db": -6}
def member(name, desc, layers, expect):
    save(name, desc, layers + [THUMP], {"lufs": -22, "peak_db": -1, "highpass": 60, "reverb": {"mix": 0.1, "decay": 0.35}}, expect)

member("mem_dog", "張景晹（狗哥，67製造者）：兩聲「6、7」往上跳的木琴。",
 [{"wave": "sine", "freq": [[0, 523], [0.13, 523], [0.13, 698]], "partials": WOOD, "env": env(0.001, 0.24, 0.2, 3)}],
 {"pitch": "rising", "duration": [0.3, 0.8]})
member("mem_ipad", "李海睿（IPAD8GOOD）：電子小螢幕開機的「嗶嗶嗶」。",
 [{"wave": "square", "duty": 0.25, "freq": [[0, 1047], [0.05, 1047], [0.05, 1568], [0.1, 1568], [0.1, 2093]],
   "env": env(0.001, 0.14, 0.06, 2), "filters": [{"type": "lowpass", "cutoff": 4000}], "gain_db": -4}],
 {"pitch": "rising", "duration": [0.15, 0.6]})
member("mem_87", "黃亮維（亮亮，87）：亮晶晶的鈴鐺「叮～」。",
 [{"wave": "sine", "freq": [[0, 1175], [0.08, 1175], [0.08, 1568]], "fm": {"ratio": 3, "index": [[0, 2], [0.4, 0.2]]}, "env": env(0.001, 0.08, 0.4, 3), "gain_db": -3}],
 {"pitch": "rising", "duration": [0.4, 1.0]})
member("mem_bike", "蔣知衡（Baloo，愛騎腳踏車）：腳踏車鈴「鈴鈴」。",
 [{"wave": "sine", "freq": 1250, "at": [0, 0.15], "partials": [[1, 0, 1], [2.4, -6, 0.8], [5.95, -14, 0.5]],
   "env": env(0.001, 0.0, 0.22, 3), "filters": [{"type": "lowpass", "cutoff": 5000}], "gain_db": -3}],
 {"duration": [0.3, 0.8]})
member("mem_roar", "劉羿樂（Doji，愛亂吼）：卡通怪獸「吼～」。",
 [{"wave": "saw", "freq": [[0, 200], [0.45, 95]], "vibrato": {"rate": 22, "depth": 1.2},
   "env": env(0.02, 0.3, 0.2, 2), "filters": [{"type": "lowpass", "cutoff": 1300}], "drive": 1.2},
  {"wave": "noise", "env": env(0.02, 0.3, 0.2, 2), "filters": [{"type": "bandpass", "cutoff": 700, "q": 1.2}], "gain_db": -10}],
 {"pitch": "falling", "duration": [0.45, 0.9]})

# ---------- 每一題回答的專屬打字音效（第三批）：每題一種音色，比原本的 type 再有個性一點 ----------
TYM = {"lufs": -30, "peak_db": -1, "highpass": 300}
def ty(name, desc, layers, dur=(0.015, 0.3), vary=None, master=None):
    save(name, desc, layers, master or TYM, {"duration": list(dur)}, vary or {"pitch": 1.5, "gain_db": 1.5})

ty("ty_spoke", "Q1 騎車：腳踏車鋼絲「滴」一下，金屬感很短。",
 [{"wave": "sine", "freq": 1700, "fm": {"ratio": 1.4, "index": [[0, 1.2], [0.04, 0.1]]}, "env": env(0.0005, 0.002, 0.05, 3), "filters": [{"type": "lowpass", "cutoff": 6000}]}],
 (0.02, 0.12))
ty("ty_pencil", "Q2 改考卷：紅筆在紙上「刷」一下。",
 [{"wave": "noise", "env": env(0.003, 0.012, 0.03, 2), "filters": [{"type": "bandpass", "cutoff": [[0, 1500], [0.04, 2100]], "q": 2}, {"type": "lowpass", "cutoff": 4000}]}],
 (0.02, 0.1), {"pitch": 3, "gain_db": 2})
ty("ty_bloop", "Q3 廚房：鍋子冒泡「啵」，比 pop 低、圓。",
 [{"wave": "sine", "freq": [[0, 520], [0.012, 820], [0.05, 300]], "env": env(0.001, 0.008, 0.05, 3)}],
 (0.03, 0.12), {"pitch": 3, "gain_db": 1.5})
ty("ty_wood", "Q4 上課：木琴小小敲一下。",
 [{"wave": "sine", "freq": 784, "partials": WOOD, "env": env(0.0005, 0.002, 0.07, 3)}],
 (0.03, 0.15), {"pitch": 4, "gain_db": 1})
ty("ty_pip", "Q5 聽不懂：問號往上翹的「啾？」。",
 [{"wave": "triangle", "freq": [[0, 700], [0.04, 1150]], "env": env(0.001, 0.015, 0.03, 2.5), "filters": [{"type": "lowpass", "cutoff": 5000}]}],
 (0.03, 0.1), {"pitch": 2, "gain_db": 1})
ty("ty_tock", "Q6 壓力：時鐘「答」，低低的木頭聲。",
 [{"wave": "sine", "freq": 420, "partials": [[1, 0, 1], [3.2, -10, 0.4]], "env": env(0.0005, 0.002, 0.045, 3)},
  {"wave": "noise", "env": env(0.0005, 0.001, 0.005, 3), "filters": [{"type": "bandpass", "cutoff": 2000, "q": 2}], "gain_db": -10}],
 (0.02, 0.1), {"pitch": 1, "gain_db": 1})
for i, f in enumerate([392, 440, 494, 587, 659]):
    ty("ty_pluck_%d" % (i + 1), "Q7 彈吉他：撥一根弦（G 大調五聲音階）。",
     [{"wave": "saw", "freq": f, "env": env(0.001, 0.005, 0.18, 3), "filters": [{"type": "lowpass", "cutoff": [[0, 3200], [0.15, 700]]}], "partials": [[1, 0, 1], [2, -12, 0.5]]}],
     (0.08, 0.35), {"pitch": 0, "gain_db": 1.5})
ty("ty_kalimba", "Q8 未來：拇指琴「叮」，柔柔的。",
 [{"wave": "sine", "freq": 1047, "partials": [[1, 0, 1], [5.9, -18, 0.25]], "env": env(0.001, 0.005, 0.12, 3)}],
 (0.05, 0.25), {"pitch": 5, "gain_db": 1})
ty("ty_hat", "Q9 熱音社：鼓手敲 hi-hat「次」。",
 [{"wave": "noise", "env": env(0.0005, 0.003, 0.03, 3), "filters": [{"type": "highpass", "cutoff": 7000}, {"type": "bandpass", "cutoff": 9000, "q": 0.9}, {"type": "lowpass", "cutoff": 11000}]},
  {"wave": "square", "duty": 0.5, "freq": 3300, "env": env(0.0005, 0.001, 0.02, 3), "filters": [{"type": "highpass", "cutoff": 6000}], "gain_db": -14}],
 (0.02, 0.1), {"pitch": 1, "gain_db": 2}, {"lufs": -31, "peak_db": -1, "highpass": 2000})
for i, f in enumerate([1047, 1175, 1319, 1568]):
    ty("ty_chime_%d" % (i + 1), "Q10 給學弟妹：很輕的小鈴聲（C 大調五聲音階）。",
     [{"wave": "sine", "freq": f, "fm": {"ratio": 3, "index": [[0, 0.9], [0.2, 0.1]]}, "env": env(0.002, 0.005, 0.22, 3)}],
     (0.1, 0.5), {"pitch": 0, "gain_db": 1.5}, {"lufs": -31, "peak_db": -1, "highpass": 400, "reverb": {"mix": 0.15, "decay": 0.5}})

# ---------- 回答時背景元素的音效 ----------
save("d_scribble", "Q2 背景：紅筆打勾／打叉「唰唰」。",
 [{"wave": "noise", "at": [0, 0.09], "env": env(0.005, 0.03, 0.03, 2), "filters": [{"type": "bandpass", "cutoff": [[0, 1100], [0.06, 1900]], "q": 2}, {"type": "lowpass", "cutoff": 3500}]}],
 {"lufs": -28, "peak_db": -1, "highpass": 600}, {"duration": [0.1, 0.4]})
save("d_bubble", "Q3 背景：大泡泡破掉「噗」。",
 [{"wave": "sine", "freq": [[0, 300], [0.03, 620], [0.08, 240]], "env": env(0.002, 0.02, 0.07, 2.5)},
  {"wave": "noise", "env": env(0.001, 0.002, 0.01, 3), "filters": [{"type": "bandpass", "cutoff": 1200, "q": 1}], "gain_db": -12}],
 {"lufs": -28, "peak_db": -1, "highpass": 120}, {"duration": [0.06, 0.25]}, {"pitch": 3, "gain_db": 1.5})
save("d_idea", "Q5 背景：問號變燈泡「叮！」。",
 [{"wave": "sine", "freq": [[0, 1319], [0.06, 1319], [0.06, 1976]], "fm": {"ratio": 2, "index": [[0, 1.5], [0.3, 0.1]]}, "env": env(0.001, 0.06, 0.3, 3)}],
 {"lufs": -27, "peak_db": -1, "highpass": 400, "reverb": {"mix": 0.12, "decay": 0.4}}, {"pitch": "rising", "duration": [0.2, 0.7]})
save("d_spot", "Q9 背景：舞台燈打開「咚—」，低沉的嗡一聲。",
 [{"wave": "sine", "freq": [[0, 90], [0.3, 70]], "env": env(0.005, 0.08, 0.35, 2), "drive": 0.8},
  {"wave": "noise", "env": env(0.002, 0.01, 0.05, 3), "filters": [{"type": "bandpass", "cutoff": 900, "q": 1.2}], "gain_db": -12}],
 {"lufs": -27, "peak_db": -1, "highpass": 40}, {"duration": [0.2, 0.7]})
save("d_rain", "Q7 背景：一滴雨「滴」。",
 [{"wave": "sine", "freq": [[0, 1800], [0.03, 900]], "env": env(0.0005, 0.004, 0.04, 3)}],
 {"lufs": -30, "peak_db": -1, "highpass": 400}, {"duration": [0.02, 0.12]}, {"pitch": 4, "gain_db": 2})

print("patches:", sorted(os.listdir(P)))
