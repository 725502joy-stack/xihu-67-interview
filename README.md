# 高中生了沒？｜溪湖高中 阿呈學長訪談

輔導課生涯訪談報告：一部可以互動的「訪談電影」網頁，Apple Liquid Glass（液態玻璃）風格。

- 線上看：https://725502joy-stack.github.io/xihu-67-interview/
- 離線看：直接雙擊 `index.html` 就能播，不用網路

## 播放方式

建議用 Chrome 或 Edge 開，按 **F** 全螢幕，用 1920×1080 的大螢幕播放效果最好（其他解析度會自動等比縮放）。

| 按鍵 | 功能 |
| --- | --- |
| 滑鼠點按鈕 | 正常操作 |
| 空白鍵 / → / Enter / 簡報筆翻頁鍵 | 跳過打字、按下畫面上的主要按鈕 |
| 選題畫面按空白鍵 / → / 翻頁鍵 | 直接開下一題還沒看過的 |
| 1～9、0 | 在選題畫面直接開第 1～10 題 |
| Esc | 從題目回到選題畫面 |
| F | 全螢幕開／關 |
| M | 音效開／關 |
| A | 完整動畫／簡化動畫切換（電腦開了「減少動態效果」或 Windows 動畫被關掉時會自動簡化，開場會提示；網址加 `?motion` 強制完整動畫） |
| L | 低效能模式開關（手機會自動打開，電腦真的卡了才會自動切；網址加 `?hq` 強制全特效、加 `?low` 強制低效能）
| 按住 R 兩秒 | 從頭重播 |
| D | 快速檢查用的控制面板（跳到任何一幕／任何一題、加速 2～8 倍、下一步）；手機會自動出現在右上角，網址加 `?dev` 也會出現 |

滑鼠 3 秒不動會自動隱藏游標。

電腦版的背景是用 WebGPU 即時畫的（流動漸層＋會折射的玻璃透鏡），按鈕和卡片的玻璃邊緣也會把後面的畫面折射彎曲，這些都只有 Chrome／Edge 看得到；其他瀏覽器、手機、低效能模式會自動換成比較省的 CSS 毛玻璃。

## 改文字

所有台詞、題目、名單都在 `js/data.js`，改那個檔案就好。

改完如果出現**新的中文字**，要重新產生字型，不然新字會變成系統預設字體：

1. 到 [jf open 粉圓 GitHub](https://github.com/justfont/open-huninn-font/releases) 下載 `jf-openhuninn-2.1.ttf`
2. 安裝工具：`pip install fonttools brotli`
3. 在專案資料夾執行：`python tools/subset_font.py <jf-openhuninn-2.1.ttf 的路徑>`

## 更新線上版（GitHub Pages）

網站放在 GitHub Pages，`main` 分支的根目錄就是網站。改完檔案後在專案資料夾執行：

```
git add -A
git commit -m "說明這次改了什麼"
git push
```

等 1～2 分鐘，線上版就會自動更新（看不到新版就按 Ctrl+F5 強制重新整理）。

## 檔案說明

```
index.html            入口
css/style.css         畫面樣式
js/data.js            所有文字內容
js/fx.js              特效、轉場、打字機
js/main.js            每一幕的流程
js/shaderbg.js        電腦版的 WebGPU 背景
js/liquidglass.js     玻璃邊緣的折射（Chrome／Edge）
js/vendor/            GSAP、Shaders 函式庫
fonts/                粉圓字型（只留有用到的字）
assets/sfx/           音效（WAV）
sfx/                  音效的原始設定檔
tools/subset_font.py  重新產生字型的小工具
```

## 音效

所有音效都是用程式合成的（沒有用網路上的音效檔），放在 `assets/sfx/`。
每個音效什麼時候響、怎麼改，都寫在 [sfx/SOUND_STYLE.md](sfx/SOUND_STYLE.md)。
整體音量改 `js/fx.js` 裡的 `SFX.master`，按 **M** 可以靜音。

## 使用的素材

- 動畫：[GSAP](https://gsap.com/)（含 SplitText、MorphSVG、DrawSVG 等外掛，皆免費）
- 背景：[Shaders](https://shaders.com/)（MIT License）
- 玻璃折射：改寫自 [liquid-glass-js](https://github.com/dashersw/liquid-glass-js)（MIT License，© 2025 Armagan Amcalar）
- 字型：[jf open 粉圓](https://github.com/justfont/open-huninn-font)（SIL Open Font License 1.1）
