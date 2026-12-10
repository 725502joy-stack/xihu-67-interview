# 高中生了沒？｜溪湖高中 阿呈學長訪談

互動式網頁「訪談電影」，輔導課生涯訪談報告。純 HTML / CSS / JavaScript，不需建置，可離線播放。

**[線上觀看](https://725502joy-stack.github.io/xihu-67-interview/)**　離線觀看請開啟 `index.html`。建議使用 Chrome 或 Edge、1920×1080 全螢幕。

## 操作

| 按鍵 | 功能 |
| --- | --- |
| Space、→、Enter、PageDown | 下一步 |
| 1–9、0 | 開啟第 1–10 題 |
| Esc | 返回選題 |
| F／M／A | 全螢幕／靜音／簡化動畫 |
| V | 音量測試與 EQ |
| D | 控制面板 |
| 長按 R | 從頭播放 |

## 專案結構

| 路徑 | 內容 |
| --- | --- |
| `index.html`、`css/` | 入口與樣式 |
| `js/` | 文案（`data.js`）、場景、動畫與轉場 |
| `assets/`、`fonts/` | 影音、圖片與字型 |
| `sfx/` | 音效原始檔與產生腳本 |
| `tools/` | 字型子集化、片頭與追車影片產生工具 |

## 開發

文案集中於 `js/data.js`。新增中文字後需重新產生字型子集：

```bash
pip install fonttools brotli
python tools/subset_font.py <jf-openhuninn-2.1.ttf>
```

推送至 `main` 後由 GitHub Pages 自動部署。

## 素材與授權

- [GSAP](https://gsap.com/)（[Standard License](https://gsap.com/standard-license)）
- [jf open 粉圓](https://github.com/justfont/open-huninn-font)、[Archivo](https://github.com/google/fonts/tree/main/ofl/archivo)（SIL OFL 1.1）
- [Freesound](https://freesound.org) CC0 錄音（[清單](sfx/sources/CREDITS.md)）
- 地圖資料 © [OpenStreetMap](https://www.openstreetmap.org/copyright) 貢獻者
