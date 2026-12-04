# Sound style: 高中生了沒？（溪湖高中 阿呈學長訪談）

改音效或加新音效之前先看這份，新的音效要跟下面這些是同一家族。

## Identity
- **作品：** 學校大螢幕播放的互動式「訪談電影」網頁，觀眾是國中生
- **風格：** cartoon（Neo-Memphis 扁平幾何、奶油色底、珊瑚／天藍／鵝黃）
- **氣氛：** 歡樂、誇張但不吵；全場偏小聲，不能蓋過講話
- **平台：** 純靜態網頁（file:// 也要能播），HTMLAudio 播 WAV（音效資料夾：`assets/sfx/`）

## Palette
- **音色來源：** sine + FM 鈴鐺、木頭 partials（木魚、敲擊）、彈簧 vibrato（boing）、圓圓的 driven sine 低音；8-bit 方波只用在「系統警告」
- **空間：** 小房間 reverb，mix 0.08–0.18
- **音樂調性：** 沒有背景音樂；號角用 C 大調 Do-Mi-Sol-Do

## Loudness ladder (master.lufs)，比一般遊戲再小聲 3–4 dB
| 等級 | LUFS | 音效 |
|---|---|---|
| 重點 | -17 ~ -19 | boom、slam |
| 一般 | -21 ~ -23 | fail、fanfare、stamp、tick、whoosh |
| UI | -24 ~ -25 | click、pop、boing、sparkle、glitch、thud |
| 小動作 | -26 ~ -30 | tap、swish、blip、flip、chime、draw、shine… |
| 滑鼠 | -34 | hover |
| 背景 | -30 | type（打字，每個字都會響） |

## Sound list
| 名稱 | 什麼時候響 |
|---|---|
| click | 按下按鈕、點題目、按下播放鍵 |
| pop | 按鈕冒出來、（笑）貼紙、zoomPop、電池開始充電、學校卡片小圖示、進度條數字更新 |
| slam | 大字砸下來（成員名字、解鎖標題、謝謝大家、下一站換你了）、靠北 |
| boing | 成員名字彈跳、第 4 題「數學」、載入條卡在 67% 時 67 跳兩下 |
| whoosh | 每次換場、點題目後鏡頭拉進去、第 4 題燒焦冒煙 |
| type | 打字機每出現一個字（標點不響） |
| sparkle | 閃亮特效（回答裡的亮點字）、Q7 太陽、金句（用 `sparkle_soft.wav`，2.5 秒內最多響一次） |
| fail | 第 2 題紅字、第 5 題「沒有之後了」、亂猜最後一個被打叉 |
| stamp | 「已看」章、丙級章、亂猜被打叉、NG 拍立得落地 |
| tick / tick_hi | 6.7 秒倒數，最後兩秒變高音 |
| boom | 成員全部爆開、第 11 題解鎖大爆炸 |
| fanfare | 「時間到！」、電量「充電完成！」 |
| glitch | 中場電量警告、解鎖前卡片開始狂抖 |
| tap | 每個字落下／冒出、卡片落定、背景閃色（極小聲） |
| thud | 單一卡片或字塊落地、題號落下 |
| hover | 滑鼠移到按鈕或題目卡上 |
| swish | 東西滑進來／飛出去、電影黑邊開關 |
| blip | 點點出現、數字跳動、進度條、提示訊息、電池一格一格充電、NG 對話框跳出 |
| flip | 受訪者卡片翻進來、看完的題目卡飛回去、Q2／Q7 標題 |
| chime | 片尾名單開始、最後一幕（最後星星亮起來時再響一次，比較小聲） |
| wobble | 讀取卡住、搖晃／發抖特效 |
| notes | 「彈吉他」 |
| hiss | 「燒焦」冒煙、「羊肉爐」蒸氣 |
| snore | 「不會想睡覺」 |
| zip | 點題目鏡頭拉近、標題縮走、卡片被吸走 |
| drop | 最後「下一站要去哪裡？」的字掉下去、Q8 標題 |
| draw | 波浪線、螢光筆、刪除線、金句底線 |
| shine | 受訪者卡片反光 |
| rumble | 解鎖前卡片一起狂抖 |
| mem_dog / mem_ipad / mem_87 / mem_bike / mem_roar | 五個成員各自的登場音效（在 `js/data.js` 的 MEMBERS 設定） |
| spoke / pencil / bloop / wood / pip / tock / pluck / kalimba / hat / chimeS | 第 1～10 題學長回答時的打字聲，每題一種（鋼絲、紅筆、冒泡、木琴、問號、時鐘、吉他、拇指琴、hi-hat、小鈴），在 `js/answers.js` 設定 |
| scribble / bubble / idea / spot / rain | 回答時的背景元素：Q2 紅筆打勾、Q3 泡泡破、Q5 問號變燈泡、Q9 舞台燈、Q7 雨滴 |

## 怎麼改
1. 改 `sfx/make_patches.py` 裡那個音效的參數，跑 `python sfx/make_patches.py` 產生 `sfx/patches/*.json`
2. 用 game-sfx 的 `sfx.py` 重新算圖到 `assets/sfx/`（pop、slam、type、tap、boing 加 `--variants 3`）
3. 檔名不變，程式就不用改；音量倍率在 `js/fx.js` 的 `SOUNDS`，整體音量是 `SFX.master`

## Decisions
- 2026-12-03 全部：原本用網路迷因音效，使用者覺得不好聽，全部改成合成音效，整體偏小聲
- 2026-12-03 sparkle：2–5 kHz 能量太多（55%）會刺耳，鈴鐺降到 2.1 kHz 並加 low-pass 5 kHz
- 2026-12-04 第二批：使用者要「每個動作都有音效，但不要太吵」，加 16 個更小聲的小動作音效（-26 ~ -34 LUFS），popIn／slam 自動配音
- 2026-12-04 成員：使用者不要每個人同一個音效，改成每人專屬（木琴 6-7、電子嗶嗶、鈴鐺、腳踏車鈴、怪獸吼）
- 2026-12-04 chime：拿掉左上角 SCENE 章節標籤，chime 只剩片尾名單和最後一幕
- 2026-12-04 收尾：補上播放鍵、學校小圖示、進度條、充電、NG 對話框、最後一幕的音效，都沿用現有音效、不新增檔案；計數器的 blip 只讓第一個數字響，避免太吵
- 2026-12-04 第三批：使用者要每題回答風格都不一樣、不要重複，加 10 種打字聲（-30 ~ -31 LUFS，吉他和小鈴用五聲音階隨機挑音）和 5 個背景元素音效；pencil／spoke／scribble 原本 2–5 kHz 太多，降頻＋low-pass
- 2026-12-05 sparkle：還是太常響、偏刺耳 → 另存 `sparkle_soft.wav`（4 kHz 雙重 low-pass、峰值 0.30→0.18、尾巴加快淡出，5 kHz 以上能量 25%→0.6%）；拿掉播放鍵、謝謝收看、最後一幕的 sparkle；同一個音效可設 `gap` 秒數冷卻
