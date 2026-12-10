import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const OUT = path.join(HERE, "_out");
fs.mkdirSync(OUT, { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const EARTH = process.argv.includes("--earth");
const FPS = +arg("--fps", EARTH ? 30 : 60);
const stills = arg("--stills", null);
const CHROME = process.env.CHROME || path.join(process.env.LOCALAPPDATA, "ms-playwright/chromium-1234/chrome-win64/chrome.exe");

const TYPES = { ".jpeg": "image/jpeg", ".jpg": "image/jpeg", ".png": "image/png", ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".ttf": "font/ttf", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}/tools/chase/render.html${EARTH ? "?earth" : ""}`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true,
  args: ["--headless=new", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("console", (m) => console.log("[page]", m.text()));
page.on("pageerror", (e) => { console.error("[page error]", e.message); process.exitCode = 1; });
await page.goto(url);
await page.waitForFunction(() => window.READY === true, null, { timeout: 180000 });
const info = await page.evaluate(() => window.CHASE);
console.log(JSON.stringify(info));

const PLATES = EARTH && fs.existsSync(path.join(OUT, "plates/chase/footage"))
  ? fs.readdirSync(path.join(OUT, "plates/chase/footage")).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort() : [];
const grab = async (t, type) => {
  if (PLATES.length) {
    const i = Math.min(PLATES.length - 1, Math.round(t * FPS));
    await page.evaluate((u) => window.setPlate(u), `/tools/chase/_out/plates/chase/footage/${PLATES[i]}`);
  }
  await page.evaluate(([t, f]) => window.renderFrame(t, f), [t, FPS]);
  const url = await page.evaluate(([ty]) => window.grabFrame(ty, 0.92), [type]);
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
};

if (process.argv.includes("--cams")) {
  const c = await page.evaluate((f) => window.earthCams(f), FPS);
  fs.writeFileSync(path.join(OUT, "earth_cams.json"), JSON.stringify(c));
  console.log("cams", c.frames.length);
} else if (process.argv.includes("--cues")) {
  const c = await page.evaluate(() => window.cues());
  fs.writeFileSync(path.join(OUT, "cues.json"), JSON.stringify(c));
  console.log("cues", c.rows.length);
} else if (stills) {
  for (const s of stills.split(",")) {
    const t = +s;
    fs.writeFileSync(path.join(OUT, `still_${t.toFixed(2)}.png`), await grab(t, "image/png"));
    console.log("still", t);
  }
} else {
  const N = Math.round(info.DUR * FPS);
  const dst = path.join(ROOT, "assets", "chase.mp4");
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", arg("--crf", EARTH ? "24" : "21"), "-pix_fmt", "yuv420p", "-tune", "film",
    "-movflags", "+faststart", "-an", dst], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const buf = await grab(i / FPS, "image/png");
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % 60 === 0) console.log(`frame ${i}/${N}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("done", dst, (fs.statSync(dst).size / 1e6).toFixed(1), "MB");
}
await browser.close();
server.close();
