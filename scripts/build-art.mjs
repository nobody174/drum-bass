// Builds the app art from the owner's generated source images (Block D of the polish sprint).
// Run: node scripts/build-art.mjs [sourceDir] [--preview-dir <dir>]
//   sourceDir defaults to docs/art-incoming (NOT committed: only the derived files below are).
// Needs a local Chrome or Edge (CHROME_PATH overrides): all image work runs in headless Chrome's canvas,
// so no image library is needed.
//
// Inputs (any file name containing these words, .jpeg/.jpg/.png/.webp):
//   *hero*    dark stage key art            -> public/art/home-hero.webp (1536 w) and home-hero-800.webp (phones)
//   *metal*   dark brushed metal, vignetted -> public/art/tex-metal.webp 512x512, vignette removed, seamless
// Hand-made vector art (already in the repo, used here as the icon source):
//   public/art/icon-sticks.svg               -> public/pwa-192x192.png, pwa-512x512.png, maskable-512x512.png,
//                                              apple-touch-icon.png, favicon.svg; plus a blue-badge preview set
//                                              in assets/preview-icons/ for the /redesign/ preview build
// --preview-dir writes check images (3x3 texture tiling, icons at 48 px) for review; not part of the app.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const ART = path.join(ROOT, "public/art");
const PUB = path.join(ROOT, "public");
const pvIdx = args.indexOf("--preview-dir");
const pvArg = pvIdx >= 0 ? args[pvIdx + 1] : undefined;
if (pvIdx >= 0 && (!pvArg || pvArg.startsWith("--"))) fail("--preview-dir needs a directory");
// Relative paths resolve against the repo root, like sourceDir.
const PREVIEW = pvArg ? path.resolve(ROOT, pvArg) : null;
if (PREVIEW && (PREVIEW === PUB || PREVIEW.startsWith(PUB + path.sep))) fail("--preview-dir must not be inside public/ (check images are not app files)");
const SRC = path.resolve(ROOT, args.find((a, i) => !a.startsWith("--") && !(pvIdx >= 0 && i === pvIdx + 1)) ?? "docs/art-incoming");
// The redesign preview build installs as its own app; its icons get a blue badge so the two can be told apart.
const PREVIEW_ICONS = path.join(ROOT, "assets/preview-icons");
const PREVIEW_BG = "#0b2a4d";

function fail(msg) {
  console.error("build-art: " + msg);
  process.exit(2);
}

// Size budgets from the design doc 8.5 (key art 120 KB, texture 40 KB).
const HERO_MAX = 120 * 1024, HERO_SMALL_MAX = 60 * 1024, TEX_MAX = 40 * 1024;
const ICON_BG = "#16161d";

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

function pick(word) {
  const f = fs.readdirSync(SRC).find((n) => n.toLowerCase().includes(word) && /\.(jpe?g|png|webp)$/i.test(n));
  if (!f) throw new Error(`No *${word}* image in ${SRC}`);
  const ext = path.extname(f).slice(1).toLowerCase().replace("jpg", "jpeg");
  return `data:image/${ext};base64,${fs.readFileSync(path.join(SRC, f)).toString("base64")}`;
}
const svgUrl = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const fromDataUrl = (u) => Buffer.from(u.slice(u.indexOf(",") + 1), "base64");
const write = (file, buf) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  console.log(`  ${path.relative(ROOT, file).split(path.sep).join("/")}  ${(buf.length / 1024).toFixed(1)} KB`);
};

// ---------- in-page helpers (serialised into the page) ----------
const PAGE_LIB = `
window.loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("decode failed")); i.src = src; });
window.canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
// Encode as WebP, lowering the quality until the file fits the budget.
window.webpUnder = async (c, maxBytes) => {
  for (const q of [0.82, 0.78, 0.74, 0.7, 0.65, 0.6, 0.55, 0.5]) {
    const u = c.toDataURL("image/webp", q);
    if (u.startsWith("data:image/webp") && (u.length - u.indexOf(",") - 1) * 0.75 <= maxBytes) return { url: u, q };
  }
  return { url: c.toDataURL("image/webp", 0.45), q: 0.45 };
};
// Separable box blur on one Float32 channel (three passes ~ Gaussian). Edges wrap (periodic tile) or mirror.
window.boxBlur = (a, w, h, r, mirror = false) => {
  const tmp = new Float32Array(a.length);
  const pass = (src, dst, horizontal) => {
    const n = horizontal ? w : h, lines = horizontal ? h : w, k = 2 * r + 1;
    for (let l = 0; l < lines; l++) {
      const at = (i) => { let j; if (mirror) { const p = 2 * n; j = ((i % p) + p) % p; if (j >= n) j = p - 1 - j; } else j = ((i % n) + n) % n; return horizontal ? l * w + j : j * w + l; };
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[at(i)];
      for (let i = 0; i < n; i++) { dst[at(i)] = s / k; s += src[at(i + r + 1)] - src[at(i - r)]; }
    }
  };
  for (let p = 0; p < 3; p++) { pass(a, tmp, true); pass(tmp, a, false); }
  return a;
};
`;

async function main() {
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent("<!doctype html><body></body>");
    await page.addScriptTag({ content: PAGE_LIB });
    console.log("build-art:");

    // 1. Hero: keep the full image, re-encode; a phone-sized variant for srcset.
    const hero = await page.evaluate(async ({ src, max, smallMax }) => {
      const img = await loadImg(src);
      const full = canvasOf(img.naturalWidth, img.naturalHeight);
      full.getContext("2d").drawImage(img, 0, 0);
      const sw = 800, sh = Math.round((img.naturalHeight * sw) / img.naturalWidth);
      const small = canvasOf(sw, sh);
      const g = small.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, sw, sh);
      return { w: img.naturalWidth, h: img.naturalHeight, sh, full: await webpUnder(full, max), small: await webpUnder(small, smallMax) };
    }, { src: pick("hero"), max: HERO_MAX, smallMax: HERO_SMALL_MAX });
    write(path.join(ART, "home-hero.webp"), fromDataUrl(hero.full.url));
    write(path.join(ART, "home-hero-800.webp"), fromDataUrl(hero.small.url));
    console.log(`  hero ${hero.w}x${hero.h} (q ${hero.full.q}), small 800x${hero.sh} (q ${hero.small.q})`);

    // 2. Metal texture: remove the vignette (subtract a heavy blur, add the mean back), make it seamless
    //    (offset by half and cross-fade the edges), then halve to 512 with an exact 2x2 average.
    const tex = await page.evaluate(async ({ src, max, wantPreview }) => {
      const img = await loadImg(src);
      const N = Math.min(img.naturalWidth, img.naturalHeight);
      const c = canvasOf(N, N);
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, N, N, 0, 0, N, N);
      const d = g.getImageData(0, 0, N, N);
      const px = d.data;
      const ch = [0, 1, 2].map((k) => { const a = new Float32Array(N * N); for (let i = 0; i < N * N; i++) a[i] = px[i * 4 + k]; return a; });
      const flat = ch.map((a) => {
        const mean = a.reduce((s, v) => s + v, 0) / a.length;
        // Mirrored edges: the image is not periodic yet, so wrapping would mix opposite corners into the edges.
        const low = boxBlur(Float32Array.from(a), N, N, Math.round(N / 16), true);
        return a.map((v, i) => v - low[i] + mean);
      });
      // Seamless: B = A shifted by half (its own seams are in the middle); weight A in the middle, B at the edges.
      const band = N / 4, half = N / 2;
      const smooth = (t) => t * t * (3 - 2 * t);
      const wt = (i) => smooth(Math.min(1, Math.min(i, N - 1 - i) / band));
      const out = flat.map((a) => {
        const r = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const wA = wt(x) * wt(y);
          const b = a[((y + half) % N) * N + ((x + half) % N)];
          r[y * N + x] = wA * a[y * N + x] + (1 - wA) * b;
        }
        // Second high-pass, now periodic: removes the soft patches the cross-fade leaves, so no repeat shows when tiled.
        const m = r.reduce((s, v) => s + v, 0) / r.length;
        const low = boxBlur(Float32Array.from(r), N, N, Math.round(N / 16));
        return r.map((v, i) => v - low[i] + m);
      });
      // Exact 2x downscale (keeps the tile seamless).
      const M = N / 2, oc = canvasOf(M, M), og = oc.getContext("2d"), od = og.createImageData(M, M);
      for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) for (let k = 0; k < 3; k++) {
        const a = out[k], i = 2 * y * N + 2 * x;
        od.data[(y * M + x) * 4 + k] = Math.max(0, Math.min(255, Math.round((a[i] + a[i + 1] + a[i + N] + a[i + N + 1]) / 4)));
      }
      for (let i = 0; i < M * M; i++) od.data[i * 4 + 3] = 255;
      og.putImageData(od, 0, 0);
      // Edge check: mean absolute difference across the wrap seam vs inside the tile (should be similar).
      const diff = (x0, x1) => { let s = 0; for (let y = 0; y < M; y++) for (let k = 0; k < 3; k++) s += Math.abs(od.data[(y * M + x0) * 4 + k] - od.data[(y * M + x1) * 4 + k]); return s / (M * 3); };
      // Vignette check: mean of the centre vs the corners.
      const meanBox = (x0, y0, s) => { let t = 0; for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) t += od.data[(y * M + x) * 4]; return t / (s * s); };
      const s = M / 8;
      const stats = { seam: diff(M - 1, 0), inside: diff(M / 2 - 1, M / 2), centre: meanBox(M / 2 - s / 2, M / 2 - s / 2, s), corner: meanBox(0, 0, s), mean: meanBox(0, 0, M) };
      let preview = null;
      if (wantPreview) {
        const pc = canvasOf(M * 3, M * 3), pg = pc.getContext("2d");
        for (let i = 0; i < 9; i++) pg.drawImage(oc, (i % 3) * M, Math.floor(i / 3) * M);
        // Boost contrast so any repeat or seam is easy to see.
        const pd = pg.getImageData(0, 0, M * 3, M * 3);
        for (let i = 0; i < pd.data.length; i += 4) for (let k = 0; k < 3; k++) pd.data[i + k] = Math.max(0, Math.min(255, (pd.data[i + k] - stats.mean) * 4 + 128));
        pg.putImageData(pd, 0, 0);
        preview = pc.toDataURL("image/png");
      }
      return { n: N, enc: await webpUnder(oc, max), stats, preview };
    }, { src: pick("metal"), max: TEX_MAX, wantPreview: !!PREVIEW });
    write(path.join(ART, "tex-metal.webp"), fromDataUrl(tex.enc.url));
    const st = tex.stats;
    console.log(`  texture ${tex.n} -> 512 (q ${tex.enc.q}); seam diff ${st.seam.toFixed(2)} vs inside ${st.inside.toFixed(2)}; centre ${st.centre.toFixed(1)} vs corner ${st.corner.toFixed(1)} (red channel)`);
    if (PREVIEW && tex.preview) write(path.join(PREVIEW, "tex-metal-3x3-contrast.png"), fromDataUrl(tex.preview));

    // 3. Icons from the hand-made SVG. The sticks group is reused for the full-bleed variants.
    const iconSvg = fs.readFileSync(path.join(ART, "icon-sticks.svg"), "utf8");
    const defs = /<defs>[\s\S]*?<\/defs>/.exec(iconSvg)?.[0];
    const sticks = /<!--sticks:start-->([\s\S]*?)<!--sticks:end-->/.exec(iconSvg)?.[1];
    if (!defs || !sticks) throw new Error("icon-sticks.svg must contain <defs> and the sticks markers");
    const fullBleed = (scale, bg = ICON_BG) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${defs}` +
      `<rect width="512" height="512" fill="${bg}"/>${sticks.replace("scale(1.1)", `scale(${scale})`)}</svg>`;
    if (!iconSvg.includes(`fill="${ICON_BG}"`)) throw new Error("icon-sticks.svg badge colour changed: update ICON_BG");
    const previewSvg = iconSvg.replace(`fill="${ICON_BG}"`, `fill="${PREVIEW_BG}"`);
    // Maskable: the content must stay inside the central circle of radius 0.4 x 512 = 204.8 px. The stick reaches 215
    // units from the centre at scale 1 (butt end + outline), so 0.9 keeps it at ~194 px.
    const maskable = fullBleed(0.9);
    // iOS rounds the corners itself: full background, sticks a little smaller than in the badge.
    const apple = fullBleed(1.0);
    const renders = [
      { file: "pwa-192x192.png", svg: iconSvg, size: 192 },
      { file: "pwa-512x512.png", svg: iconSvg, size: 512 },
      { file: "maskable-512x512.png", svg: maskable, size: 512 },
      { file: "apple-touch-icon.png", svg: apple, size: 180 },
      { file: "preview-pwa-192x192.png", svg: previewSvg, size: 192, dir: PREVIEW_ICONS },
      { file: "preview-pwa-512x512.png", svg: previewSvg, size: 512, dir: PREVIEW_ICONS },
      { file: "preview-maskable-512x512.png", svg: fullBleed(0.9, PREVIEW_BG), size: 512, dir: PREVIEW_ICONS },
      { file: "preview-apple-touch-icon.png", svg: fullBleed(1.0, PREVIEW_BG), size: 180, dir: PREVIEW_ICONS },
      ...(PREVIEW ? [{ file: "check-icon-48.png", svg: iconSvg, size: 48, preview: true }, { file: "check-maskable-circle.png", svg: maskable, size: 192, preview: true, circle: true }] : []),
    ];
    for (const r of renders) {
      const url = await page.evaluate(async ({ src, size, circle }) => {
        const img = await loadImg(src);
        const c = canvasOf(size, size), g = c.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(img, 0, 0, size, size);
        if (circle) { // show the maskable safe zone (radius 40%) for review
          g.strokeStyle = "#ffffff"; g.lineWidth = 1; g.beginPath(); g.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2); g.stroke();
        }
        return c.toDataURL("image/png");
      }, { src: svgUrl(r.svg), size: r.size, circle: !!r.circle });
      write(path.join(r.dir ?? (r.preview ? PREVIEW : PUB), r.file), fromDataUrl(url));
    }
    write(path.join(PUB, "favicon.svg"), Buffer.from(iconSvg));
    write(path.join(PREVIEW_ICONS, "preview-favicon.svg"), Buffer.from(previewSvg));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
