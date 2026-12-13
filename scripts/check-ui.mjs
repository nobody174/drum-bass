// Layout / overflow / contrast / touch-target / playfield-share / frame-time / banned-API check.
//
//   npm run build && npm run check:ui                  compare with docs/reviews/baseline-findings.json
//   npm run check:ui -- --update-baseline              write the current findings as the new baseline
//   npm run check:ui -- --no-perf                      skip the 30 s frame-time run
//   npm run check:ui -- --strict                       budgets are absolute (use from phase 4 on)
//   options: --base /drum-bass/redesign/  --perf-seconds 30  --out docs/img/redesign  --label phase0  --theme classic|stage  --lanes highway|flat
//
// Exit code 1 when a finding is not in the baseline ("no new findings"), when a hard perf budget
// is missed, or when the browser run itself fails. Serves ./dist itself; needs a local Chrome or Edge
// (CHROME_PATH overrides). The service worker is blocked so every run sees the fresh build.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : def; };
const flag = (name) => args.includes(`--${name}`);

const BASE = opt("base", "/drum-bass/");
const OUT = path.resolve(ROOT, opt("out", "docs/img/redesign"));
const LABEL = opt("label", "latest");
const THEME = opt("theme", ""); // "classic" or "stage"; empty = the app default
const LANES = opt("lanes", ""); // "highway" or "flat" (drumbass.playLook); empty = the app default (highway)
const PERF_SECONDS = Number(opt("perf-seconds", "30"));
const BASELINE_FILE = path.join(ROOT, "docs/reviews/baseline-findings.json");
const DIST = path.join(ROOT, "dist");

const VIEWPORTS = [
  { name: "800x360", width: 800, height: 360 },
  { name: "740x360", width: 740, height: 360 },
  { name: "915x412", width: 915, height: 412 },
  { name: "412x915-portrait", width: 412, height: 915, informational: true },
];
const ROUTES = ["", "library", "progress", "kit", "pads", "monitor", "settings", "dev/components", "dev/results", "dev/results?v=practice", "dev/results?v=nohits", "start", "start?step=1", "start?step=4", "groove", "lessons", "song/lesson%3A05b"]; // "" = default route (Home since phase 1); play is added after the demo import

// Budgets (design doc section 11).
const MIN_TOUCH = 48, MIN_TEXT = 14, MIN_TEXT_PLAY = 16, MIN_CONTRAST = 4.5;
const SHARE_FAIL = 0.85, P95_FAIL_MS = 20, LONGTASK_FAIL_MS = 50;

// ---------- static server ----------
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".woff": "font/woff", ".woff2": "font/woff2", ".json": "application/json", ".webmanifest": "application/manifest+json", ".wav": "audio/wav", ".mid": "audio/midi", ".ini": "text/plain" };
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent((req.url ?? "/").split("?")[0]);
    if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return; }
    p = p.slice(BASE.length) || "index.html";
    const file = path.join(DIST, path.normalize(p));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port })));
}

function findChrome() {
  const c = [process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean);
  const hit = c.find((f) => fs.existsSync(f));
  if (!hit) throw new Error("No Chrome/Edge found. Set CHROME_PATH.");
  return hit;
}

// ---------- in-page audit (serialised into the page) ----------
function auditPage({ minTouch, minText, minTextPlay, minContrast, isPlay }) {
  const out = [];
  const vw = window.innerWidth;
  const sel = (el) => {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join(".") : "";
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
  };
  const visible = (el, r, cs) => r.width > 0 && r.height > 0 && cs.visibility === "visible" && cs.display !== "none" && Number(cs.opacity) > 0.01;
  const parse = (s) => {
    const cm = s.match(/color\(srgb ([^)]+)\)/); // color-mix() computes to color(srgb r g b / a), channels 0..1
    if (cm) {
      const q = cm[1].split(/[ /]+/).filter(Boolean).map(Number);
      return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length > 3 ? q[3] : 1 };
    }
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const backdrop = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== "none") return null; // gradients/images: cannot compute, skipped
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let acc = { r: 0, g: 0, b: 0, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) acc = over(layers[i], acc);
    return acc;
  };

  if (document.documentElement.scrollWidth > vw + 1) out.push({ kind: "overflow-x", sel: "html", detail: `scrollWidth ${document.documentElement.scrollWidth} > ${vw}` });
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (!visible(el, r, cs)) continue;
    if (r.right > vw + 1 && cs.position !== "fixed" && !el.closest("[style*='overflow']") && el.scrollWidth > 0 && r.left < vw) {
      // element sticks out of the viewport horizontally (ignore if an ancestor scrolls it)
      let scrolls = false;
      for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") { scrolls = true; break; } }
      if (!scrolls) out.push({ kind: "sticks-out-x", sel: sel(el), detail: `right ${Math.round(r.right)} > ${vw}` });
    }
    // touch targets
    const interactive = el.matches("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], summary, label:has(input[type=file])");
    if (interactive && !(el.tagName === "INPUT" && (el.type === "file" || el.type === "radio" || el.type === "checkbox") && (r.width < 2 || Number(cs.opacity) < 0.05))) {
      const w = Math.round(r.width), h = Math.round(r.height);
      if (w < minTouch || h < minTouch) out.push({ kind: "touch-target", sel: sel(el), detail: `${w}x${h} < ${minTouch}` });
    }
    // text size + contrast, only where this element owns text
    const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (own.length) {
      const fs = parseFloat(cs.fontSize);
      const limit = isPlay ? minTextPlay : minText;
      if (fs < limit - 0.01) out.push({ kind: "text-size", sel: sel(el), detail: `${Math.round(fs * 10) / 10}px < ${limit}px` });
      const fg = parse(cs.color), bg = backdrop(el);
      if (fg && bg) {
        const f = fg.a < 1 ? over(fg, bg) : fg;
        const l1 = lum(f), l2 = lum(bg);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const large = fs >= 24 || (fs >= 18.66 && Number(cs.fontWeight) >= 700);
        const need = large ? 3 : minContrast;
        if (ratio < need) out.push({ kind: "contrast", sel: sel(el), detail: `${Math.round(ratio * 100) / 100} < ${need}` });
      }
    }
  }
  return out;
}

// ---------- frame-time sampler (serialised into the page) ----------
function startSampler() {
  window.__frames = []; window.__long = [];
  let last = performance.now();
  const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__run) requestAnimationFrame(tick); };
  window.__run = true; requestAnimationFrame(tick);
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ entryTypes: ["longtask"] }); } catch { /* unsupported */ }
}
const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

// ---------- banned APIs in src/render (static) ----------
function scanBanned() {
  const found = [];
  const dir = path.join(ROOT, "src/render");
  // The kit editor stage (src/ui/kit/draw.ts) follows the same rules since Block C.
  const files = [...fs.readdirSync(dir).filter((n) => /\.ts$/.test(n) && !/\.test\.ts$/.test(n)).map((n) => path.join(dir, n)), path.join(ROOT, "src/ui/kit/draw.ts")];
  for (const file of files) {
    const f = path.relative(dir, file).split(path.sep).join("/");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    const counts = {};
    lines.forEach((l) => {
      const code = l.replace(/\/\/.*$/, "");
      for (const api of ["shadowBlur", "createRadialGradient", "createLinearGradient", "createConicGradient"]) if (code.includes(api)) counts[api] = (counts[api] ?? 0) + 1;
    });
    for (const [api, n] of Object.entries(counts)) found.push({ route: "src/render", viewport: "-", kind: "banned-api", sel: f, detail: `${api} x${n}` });
  }
  return found;
}

const keyOf = (f) => [f.route, f.viewport, f.kind, f.sel, f.detail.replace(/[\d.]+/g, "#")].join("|");

async function main() {
  if (!fs.existsSync(path.join(DIST, "index.html"))) throw new Error("dist/ missing: run `npm run build` first (with DRUMBASS_BASE for a preview build).");
  const { server, port } = await serve();
  const origin = `http://127.0.0.1:${port}${BASE}`;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream"] });
  const findings = [], infos = [], shots = [];
  let perf = null, share = null, songId = null, kitShare = null;

  try {
    // 1. import the demo song once; its IndexedDB lives in this context only, so keep one context for the whole run.
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: false });
    if (THEME) await ctx.addInitScript((t) => localStorage.setItem("drumbass.theme", t), THEME);
    if (LANES) await ctx.addInitScript((l) => localStorage.setItem("drumbass.playLook", JSON.stringify({ lanes: l, reducedEffects: false })), LANES);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => findings.push({ route: "console", viewport: "-", kind: "page-error", sel: "window", detail: String(e.message).slice(0, 120) }));
    await page.goto(`${origin}#/library`);
    await page.waitForSelector(".lib");
    const addBtn = page.getByRole("button", { name: "Add songs" });
    if (await addBtn.count()) await addBtn.click(); // Block F: the import choices open from one button
    const demoBtn = page.getByRole("button", { name: "Import demo song" });
    if (await demoBtn.count()) {
      await demoBtn.click();
      await page.waitForSelector("button[aria-label^='Open ']", { timeout: 20000 });
    }
    // Open the first song (selector kept markup-independent: aria-label) and read its id from the route.
    const open = page.locator("button[aria-label^='Open ']").first();
    if (await open.count()) { await open.click(); await page.waitForFunction(() => location.hash.startsWith("#/song/")); }
    const h = await page.evaluate(() => location.hash);
    songId = h.startsWith("#/song/") ? decodeURIComponent(h.slice(7).split("?")[0]) : null;
    if (!songId) infos.push("No demo song could be imported: play checks skipped.");

    const routes = [...ROUTES.map((r) => ({ name: r || "(default)", hash: r ? `#/${r}` : "#/" })),
      ...(songId ? [{ name: "song", hash: `#/song/${encodeURIComponent(songId)}` }, { name: "play", hash: `#/play/${encodeURIComponent(songId)}`, play: true }] : [])];

    // 2. audit every route at every viewport
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const r of routes) {
        await page.goto(`${origin}${r.hash}`);
        await page.reload(); // hash-only navigation does not remount; reload for a clean state
        await page.waitForTimeout(400);
        await page.evaluate(() => document.fonts.ready);
        const res = await page.evaluate(auditPage, { minTouch: MIN_TOUCH, minText: MIN_TEXT, minTextPlay: MIN_TEXT_PLAY, minContrast: MIN_CONTRAST, isPlay: !!r.play });
        for (const f of res) (vp.informational ? infos : findings).push(vp.informational ? `[${vp.name}] ${r.name}: ${f.kind} ${f.sel} ${f.detail}` : { route: r.name, viewport: vp.name, ...f });
        const file = `${LABEL}-${r.name.replace(/[^a-z0-9]+/gi, "") || "default"}-${vp.name}.png`;
        await page.screenshot({ path: path.join(OUT, file) });
        shots.push(file);
      }
    }

    // 3. playfield share + frame times on the demo song at 800x360
    if (songId) {
      await page.setViewportSize({ width: 800, height: 360 });
      await page.goto(`${origin}#/play/${encodeURIComponent(songId)}`);
      await page.reload();
      await page.waitForSelector(".play canvas");
      const start = page.getByRole("button", { name: /tap to play/i });
      await start.waitFor({ timeout: 15000 });
      await start.click();
      await page.waitForTimeout(6000); // past the count-in
      const m = await page.evaluate(() => { const c = document.querySelector(".play canvas").getBoundingClientRect(); return { canvas: c.width * c.height, view: innerWidth * innerHeight }; });
      share = m.canvas / m.view;
      if (!flag("no-perf")) {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await page.evaluate(startSampler);
        await page.waitForTimeout(PERF_SECONDS * 1000);
        const d = await page.evaluate(() => { window.__run = false; return { f: window.__frames.slice(5), l: window.__long }; });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        perf = { frames: d.f.length, p50: pct(d.f, 0.5), p95: pct(d.f, 0.95), max: Math.max(0, ...d.f), longTasks: d.l.length, longestTask: Math.max(0, ...d.l), cpuThrottle: 4, seconds: PERF_SECONDS };
      }
      const file = `${LABEL}-play-running-800x360.png`;
      await page.screenshot({ path: path.join(OUT, file) });
      shots.push(file);
      // 3b. kit view while the song runs (judgement words on the pieces).
      const kitBtn = page.getByRole("button", { name: /switch to kit view/i });
      if (await kitBtn.count()) {
        await kitBtn.click();
        await page.waitForTimeout(2500);
        await page.screenshot({ path: path.join(OUT, `${LABEL}-play-kitview-800x360.png`) });
        shots.push(`${LABEL}-play-kitview-800x360.png`);
        await page.getByRole("button", { name: /switch to lanes view/i }).click().catch(() => {});
      } else infos.push("Kit view button not found while playing: kit view screenshot skipped.");

      // 4. real kit connected (mocked Web MIDI): the pad row is hidden, the share rises; unplugging pauses with a card and brings the pads back.
      await page.addInitScript(() => {
        if (!sessionStorage.getItem("__mockkit")) return;
        const input = { id: "mock-kit", name: "Mock Kit", manufacturer: "Test", state: "connected", type: "input", onmidimessage: null };
        const access = { inputs: new Map([["mock-kit", input]]), outputs: new Map(), onstatechange: null };
        window.__mockKit = { input, access };
        navigator.requestMIDIAccess = async () => access;
        const q = navigator.permissions.query.bind(navigator.permissions);
        navigator.permissions.query = (d) => (d && d.name === "midi" ? Promise.resolve({ state: "granted" }) : q(d));
      });
      await page.evaluate(() => sessionStorage.setItem("__mockkit", "1"));
      await page.goto(`${origin}#/play/${encodeURIComponent(songId)}`);
      await page.reload();
      await page.getByRole("button", { name: /tap to play/i }).waitFor({ timeout: 15000 });
      const padsWhileKit = await page.locator(".pl-pads").count();
      const shareKit = await page.evaluate(() => { const c = document.querySelector(".play canvas").getBoundingClientRect(); return (c.width * c.height) / (innerWidth * innerHeight); });
      kitShare = shareKit;
      if (padsWhileKit !== 0) findings.push({ route: "play", viewport: "800x360", kind: "pads-with-kit", sel: ".pl-pads", detail: "pad row visible while a kit is connected" });
      await page.screenshot({ path: path.join(OUT, `${LABEL}-play-kit-ready-800x360.png`) });
      shots.push(`${LABEL}-play-kit-ready-800x360.png`);
      await page.getByRole("button", { name: /tap to play/i }).click();
      await page.waitForTimeout(5500);
      await page.evaluate(() => { window.__mockKit.input.state = "disconnected"; window.__mockKit.access.onstatechange?.({}); });
      await page.waitForTimeout(500);
      const card = await page.locator(".pl-card").count();
      const padsAfter = await page.locator(".pl-pads").count();
      if (card !== 1 || padsAfter !== 1) findings.push({ route: "play", viewport: "800x360", kind: "kit-lost", sel: ".pl-card", detail: `card=${card} pads=${padsAfter}` });
      await page.screenshot({ path: path.join(OUT, `${LABEL}-play-kit-lost-800x360.png`) });
      shots.push(`${LABEL}-play-kit-lost-800x360.png`);
      await page.getByRole("button", { name: /use on-screen pads/i }).click();
      await page.waitForTimeout(300);
      if ((await page.locator(".pl-pads").count()) !== 1) findings.push({ route: "play", viewport: "800x360", kind: "kit-lost", sel: ".pl-pads", detail: "pad row did not come back after choosing on-screen pads" });
      await page.evaluate(() => sessionStorage.removeItem("__mockkit"));

      // 5. audio that never starts (the "Tap to play did nothing" bug): resume() never answers. The Ready screen must
      //    say so and offer a retry, and after the second stuck try a reload.
      await page.addInitScript(() => {
        if (!sessionStorage.getItem("__stuckaudio")) return;
        const P = (window.AudioContext || window.webkitAudioContext).prototype;
        Object.defineProperty(P, "state", { get() { return "suspended"; }, configurable: true });
        P.resume = () => new Promise(() => {});
      });
      await page.evaluate(() => sessionStorage.setItem("__stuckaudio", "1"));
      await page.goto(`${origin}#/play/${encodeURIComponent(songId)}`);
      await page.reload();
      await page.getByRole("button", { name: /tap to play/i }).click({ timeout: 15000 });
      await page.waitForTimeout(3600);
      const retry = page.getByRole("button", { name: /tap to try again/i });
      if ((await retry.count()) !== 1) {
        findings.push({ route: "play", viewport: "800x360", kind: "audio-stuck", sel: ".pl-overlay", detail: "no retry offered after a start that never began" });
      } else {
        await retry.click();
        await page.waitForTimeout(3600);
        if ((await page.getByRole("button", { name: /^reload$/i }).count()) !== 1) findings.push({ route: "play", viewport: "800x360", kind: "audio-stuck", sel: ".pl-overlay", detail: "no reload offered after two stuck starts" });
      }
      await page.screenshot({ path: path.join(OUT, `${LABEL}-play-audio-stuck-800x360.png`) });
      shots.push(`${LABEL}-play-audio-stuck-800x360.png`);
      await page.evaluate(() => sessionStorage.removeItem("__stuckaudio"));
    }
  } finally {
    await browser.close();
    server.close();
  }

  findings.push(...scanBanned());
  const keys = [...new Set(findings.map(keyOf))].sort();
  const result = { label: LABEL, base: BASE, date: new Date().toISOString().slice(0, 10), findingKeys: keys, findingCount: findings.length, playfieldShare: share, playfieldShareWithKit: kitShare, perf, infos: infos.slice(0, 50) };


  fs.mkdirSync(path.dirname(BASELINE_FILE), { recursive: true });
  fs.writeFileSync(path.join(ROOT, `docs/reviews/check-${LABEL}.json`), JSON.stringify(result, null, 2) + "\n");

  if (flag("update-baseline")) {
    fs.writeFileSync(BASELINE_FILE, JSON.stringify({ ...result, note: "Findings accepted as the known baseline. New findings fail the check." }, null, 2) + "\n");
    console.log(`Baseline written: ${keys.length} unique finding keys.`);
  }
  const baseData = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")) : null;
  const base = baseData ? new Set(baseData.findingKeys) : null;

  // Hard budgets. With --strict they are absolute. Otherwise a budget that the baseline already missed
  // only fails when the number gets worse than the baseline (so classic stays green and regressions are caught).
  const strict = flag("strict");
  const hard = [];
  const bShare = baseData?.playfieldShare, bPerf = baseData?.perf;
  if (share !== null && share < SHARE_FAIL && (strict || !bShare || share < bShare - 0.01)) hard.push(`playfield share ${(share * 100).toFixed(1)}% < ${SHARE_FAIL * 100}%`);
  if (perf && perf.p95 > P95_FAIL_MS && (strict || !bPerf || perf.p95 > bPerf.p95 * 1.25)) hard.push(`frame p95 ${perf.p95.toFixed(1)} ms > ${P95_FAIL_MS} ms`);
  if (perf && perf.longestTask > LONGTASK_FAIL_MS && (strict || !bPerf || perf.longestTask > bPerf.longestTask * 1.25)) hard.push(`long task ${perf.longestTask.toFixed(0)} ms > ${LONGTASK_FAIL_MS} ms`);
  const added = base ? keys.filter((k) => !base.has(k)) : [];
  const gone = base ? [...base].filter((k) => !keys.includes(k)) : [];

  console.log(`\ncheck:ui [${LABEL}] base ${BASE}`);
  console.log(`  findings: ${findings.length} (${keys.length} unique)${base ? `, new vs baseline: ${added.length}, resolved: ${gone.length}` : " (no baseline yet)"}`);
  console.log(`  playfield share @800x360: ${share === null ? "n/a" : (share * 100).toFixed(1) + "%"}`);
  console.log(`  playfield share with kit connected: ${kitShare === null ? "n/a" : (kitShare * 100).toFixed(1) + "%"}`);
  if (perf) console.log(`  frames: p50 ${perf.p50.toFixed(1)} ms, p95 ${perf.p95.toFixed(1)} ms, max ${perf.max.toFixed(1)} ms, long tasks ${perf.longTasks} (longest ${perf.longestTask.toFixed(0)} ms), ${perf.frames} frames, ${perf.cpuThrottle}x CPU throttle`);
  console.log(`  screenshots: ${shots.length} in ${path.relative(ROOT, OUT)}`);
  for (const k of added) console.log(`  NEW  ${k}`);
  for (const h of hard) console.log(`  FAIL ${h}`);
  const fail = added.length > 0 || hard.length > 0;
  console.log(fail ? "RESULT: FAIL" : "RESULT: OK");
  process.exitCode = fail ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
