// Pixel comparison of two screenshot sets: node scripts/png-diff.mjs <dirA> <prefixA> <dirB> <prefixB> [suffix]
// Used in phase 2 to show the default (classic) theme still looks like the classic build.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const [dirA, preA, dirB, preB, suffix = "800x360"] = process.argv.slice(2);
if (!dirB) { console.error("usage: png-diff.mjs dirA prefixA dirB prefixB [suffix]"); process.exit(2); }
const names = fs.readdirSync(dirA).filter((f) => f.startsWith(`${preA}-`) && f.endsWith(`-${suffix}.png`)).map((f) => f.slice(preA.length + 1));
const exe = process.env.CHROME_PATH;
const browser = await chromium.launch({ channel: exe ? undefined : "chrome", executablePath: exe });
const page = await browser.newPage();
const b64 = (p) => fs.readFileSync(p).toString("base64");
let worst = 0;
for (const n of names) {
  const a = path.join(dirA, `${preA}-${n}`), b = path.join(dirB, `${preB}-${n}`);
  if (!fs.existsSync(b)) { console.log(`${n}: missing in B`); continue; }
  const r = await page.evaluate(async ([x, y]) => {
    const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = "data:image/png;base64," + s; });
    const [ia, ib] = await Promise.all([load(x), load(y)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { size: true };
    const g = (i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const t = c.getContext("2d"); t.drawImage(i, 0, 0); return t.getImageData(0, 0, c.width, c.height).data; };
    const da = g(ia), db = g(ib);
    let diff = 0;
    for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) diff++;
    return { pct: (diff / (da.length / 4)) * 100 };
  }, [b64(a), b64(b)]);
  if (r.size) console.log(`${n}: size differs`);
  else { worst = Math.max(worst, r.pct); console.log(`${n}: ${r.pct.toFixed(3)}% of pixels differ`); }
}
await browser.close();
console.log(`worst: ${worst.toFixed(3)}%`);
