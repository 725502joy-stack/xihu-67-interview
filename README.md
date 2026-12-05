# 高中生了沒？｜溪湖高中 阿呈學長訪談

輔導課生涯訪談報告：一部可以互動的「訪談電影」網頁，深色塗鴉牆風格（美國街頭感）。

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

背景是一面深色的煤渣磚牆，牆上有幾團噴漆的光慢慢飄（畫在很小的畫布上再放大，學校的內顯也跑得動）；字是噴漆的泡泡字、卡片是用膠帶貼在牆上的海報、按鈕是貼紙。全部不用毛玻璃和模糊，任何瀏覽器看起來都一樣。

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
js/vendor/            GSAP 函式庫
fonts/                粉圓（中文）、Archivo（英文數字、JOYSTUDIO），都只留有用到的字
assets/sfx/           音效（WAV）
sfx/                  音效的原始設定檔、原始錄音（sfx/sources）
tools/subset_font.py  重新產生粉圓字型的小工具
tools/build_street_font.py  重新產生英文數字字型的小工具
```

## 音效

音效是真實錄音（噴漆罐、麥克筆蓋、膠帶、紙、籃球、鐵捲門……）剪成的，錄音來自 [Freesound](https://freesound.org)，全部是 CC0（公眾領域），原始檔和來源列在 [sfx/sources/CREDITS.md](sfx/sources/CREDITS.md)。
剪好的音效放在 `assets/sfx/`，用 `python sfx/make_street.py <game-sfx 的 scripts 資料夾>` 重新產生。
每個音效什麼時候響、怎麼改，都寫在 [sfx/SOUND_STYLE.md](sfx/SOUND_STYLE.md)。
整體音量改 `js/fx.js` 裡的 `SFX.master`，按 **M** 可以靜音。

## 使用的素材

- 動畫：[GSAP](https://gsap.com/)（含 SplitText、MorphSVG、DrawSVG 等外掛，皆免費）
- 字型：[jf open 粉圓](https://github.com/justfont/open-huninn-font)（SIL Open Font License 1.1）
- 英文、數字字型：[Archivo](https://github.com/google/fonts/tree/main/ofl/archivo)（SIL Open Font License 1.1）
- 音效錄音：[Freesound](https://freesound.org) 上的 CC0 錄音（[來源清單](sfx/sources/CREDITS.md)）
