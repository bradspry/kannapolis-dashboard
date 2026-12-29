// Share-card pictures for every widget (called by etl/share_cards.py widget_shares). Drives headless Chrome over
// the DevTools protocol so each picture waits until the widget's maps have drawn (maps.js counts them in
// window.__mapsPending), which Chrome's plain --screenshot can't do.
//   node share_shots.mjs <chrome> <page url> <out dir> <file prefix date> <skip ids,comma> [workers]
// Prints JSON: { widgets: [{ id, title, tile, reason }], shots: { id: "share/w/<id>-<date>.jpg" } }; with KDASH_TABS, { tabs }
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [exe, page, outDir, date, skipArg = "", workersArg = "5"] = process.argv.slice(2);
// Widgets whose window offers a "Download image" (site/js/share.js DOWNLOADS, the wide one): the same card at 1080×1350
// (4:5, Facebook and Instagram's portrait) drawn at twice the pixels, 2160×2700, as share/w/<id>-portrait.jpg.
const PORTRAIT = new Set(["councilmeeting"]);
const skip = new Set(skipArg.split(",").filter(Boolean));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let prof = mkdtempSync(join(tmpdir(), "kdash-cards-"));
const args = (prof) => ["--headless=new", "--hide-scrollbars", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--remote-debugging-port=0",
  `--user-data-dir=${prof}`, "--window-size=1200,630", "about:blank"];
const launch = () => spawn(exe, [...(process.env.GITHUB_ACTIONS ? ["--no-sandbox"] : []), ...args(prof)], { stdio: "ignore" });
let chrome = launch();

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true }))?.result?.result?.value;
  return { ws, send, ev };
}

// Each worker gets its own window: Chrome doesn't run animation frames in background tabs, and maps draw in them.
let browser = null;
async function open(port) {
  browser ||= await connect((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  const { result } = await browser.send("Target.createTarget", { url: "about:blank", newWindow: true });
  const c = await connect(`ws://127.0.0.1:${port}/devtools/page/${result.targetId}`);
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await c.send("Emulation.setTimezoneOverride", { timezoneId: "America/New_York" }); // GitHub's runners are on UTC: "today" on a card is Kannapolis' day
  if (process.env.CARD_DEBUG) {
    c.ws.addEventListener("message", (m) => {
      const d = JSON.parse(m.data);
      if (d.method === "Runtime.exceptionThrown") process.stderr.write(`page error: ${d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text}\n`);
      if (d.method === "Runtime.consoleAPICalled" && /warn|error/.test(d.params.type)) process.stderr.write(`console ${d.params.type}: ${d.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300)}\n`);
    });
    await c.send("Runtime.enable");
  }
  return c;
}

async function load(c, url) {
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 120; i++) { await sleep(250); if ((await c.ev("document.readyState")) === "complete") break; }
}

try {
  // Chrome now and then doesn't start on GitHub's runners (Dec 10, 2026): give it 20 s, then one fresh try.
  let port;
  for (let attempt = 1; attempt <= 2 && !port; attempt++) {
    if (attempt === 2) {
      process.stderr.write("share cards: Chrome didn't start in 20 s, trying once more\n");
      chrome.kill(); await sleep(300);
      try { rmSync(prof, { recursive: true, force: true }); } catch { /* still closing */ }
      prof = mkdtempSync(join(tmpdir(), "kdash-cards-"));
      chrome = launch();
    }
    for (let i = 0; i < 80 && !port; i++) {
      await sleep(250);
      const f = join(prof, "DevToolsActivePort");
      if (existsSync(f)) port = readFileSync(f, "utf8").split("\n")[0].trim();
    }
  }
  if (!port) throw new Error("Chrome didn't start (tried twice)");
  const first = await open(port);
  // Tab mode (KDASH_TABS="news=/path/news.jpg,city=…"; share_cards.tab_shares): each tab as the dashboard opens on it,
  // 1200×630, the header's buttons and the page's Home button hidden (Dec. 29, 2026), for the tab pages' Facebook pictures, redrawn daily (Dec. 13, 2026).
  const tabs = (process.env.KDASH_TABS || "").split(",").filter(Boolean).map((x) => x.split("="));
  if (tabs.length) {
    const done = {};
    for (const [tab, file] of tabs) {
      try {
        await load(first, `${page}?tab=${encodeURIComponent(tab)}`);
        let calm = 0;
        for (let i = 0; i < 120 && calm < 4; i++) { await sleep(250); calm = (await first.ev("window.__mapsPending || 0")) > 0 ? 0 : calm + 1; }
        await first.ev(`document.querySelectorAll("img").forEach((i) => { i.loading = "eager"; })`);
        for (let i = 0; i < 40 && !(await first.ev(`[...document.images].every((i) => i.complete)`)); i++) await sleep(250);
        await first.ev(`(() => { const s = document.createElement("style"); s.textContent = ".topbar-actions{visibility:hidden!important} .pg-back{display:none!important}"; document.head.append(s); scrollTo(0, 0); })()`);
        await sleep(800); // fonts, the tab's entrance
        await first.ev("window.__fitAll?.()"); await sleep(150);
        const shot = await first.send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
        if (shot?.result?.data) { writeFileSync(file, Buffer.from(shot.result.data, "base64")); done[tab] = true; }
      } catch (e) { process.stderr.write(`tab ${tab}: ${e.message}\n`); }
    }
    first.ws.close(); browser?.ws.close();
    process.stdout.write(JSON.stringify({ tabs: done }));
  } else {
  await load(first, `${page}?cards`);
  let raw = null;
  for (let i = 0; i < 40 && !raw; i++) { raw = await first.ev(`document.getElementById("cards-meta")?.textContent || null`); if (!raw) await sleep(250); }
  const widgets = JSON.parse(raw || "[]");
  const only = new Set((process.env.CARD_ONLY || "").split(",").filter(Boolean)); // for testing: just these widgets
  const queue = widgets.filter((w) => !skip.has(w.id) && (!only.size || only.has(w.id))), shots = {}, sizes = {}, gone = [];
  const worker = async (c) => {
    for (let w; (w = queue.shift()); ) {
      try {
        await load(c, `${page}?card=${encodeURIComponent(w.card || w.id)}${w.query ? `&${w.query}` : ""}`); // w.card/query: a window's own extra page (a crossword puzzle)
        // Maps start a moment after the page (some wait for their box to be laid out): wait until none has been
        // drawing for a full second, up to 30 s.
        let calm = 0;
        for (let i = 0; i < 120 && calm < 4; i++) { await sleep(250); calm = (await c.ev("window.__mapsPending || 0")) > 0 ? 0 : calm + 1; }
        // Photos are files beside the page: wait for every picture on the card to finish (up to 10 s).
        await c.ev(`document.querySelectorAll("img").forEach((i) => { i.loading = "eager"; })`);
        for (let i = 0; i < 40 && !(await c.ev(`[...document.images].every((i) => i.complete)`)); i++) await sleep(250);
        await sleep(500); // images and fonts settle
        await c.ev("window.__fitAll?.()"); await sleep(150); // fit lists to what's drawn now (fit.js)
        // A widget that has stepped aside (the parade after parade night) draws no tile: no picture, so its share page
        // falls back (build_site STANDING) and the day's earlier picture isn't overwritten (Dec 12, 2026: "No widget called parade.")
        if (await c.ev(`!!document.querySelector(".card-grid .error")`)) { gone.push(w.id); continue; }
        const shot = await c.send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
        if (shot?.result?.data) {
          const file = `${w.id.replace(/\//g, "-")}-${date}.jpg`, name = `share/w/${file}`; // crossword/car-town -> crossword-car-town-<date>.jpg
          writeFileSync(join(outDir, file), Buffer.from(shot.result.data, "base64"));
          shots[w.id] = name;
        }
        for (const [shape, width, height] of PORTRAIT.has(w.id) ? [["portrait", 1080, 1350], ["wide", 1920, 1080]] : []) {
          await c.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
          await load(c, `${page}?card=${encodeURIComponent(w.id)}&${shape}`);
          let calm = 0;
          for (let i = 0; i < 120 && calm < 4; i++) { await sleep(250); calm = (await c.ev("window.__mapsPending || 0")) > 0 ? 0 : calm + 1; }
          await c.ev(`document.querySelectorAll("img").forEach((i) => { i.loading = "eager"; })`);
          for (let i = 0; i < 40 && !(await c.ev(`[...document.images].every((i) => i.complete)`)); i++) await sleep(250);
          await sleep(500);
          await c.ev("window.__fitAll?.()"); await sleep(150);
          if (shape === "wide") { await c.ev("window.__fitWide?.()"); await sleep(150); } // type as large as fits, now that fonts are in
          const tall = await c.send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
          await c.send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
          if (tall?.result?.data) {
            writeFileSync(join(outDir, `${w.id}-${shape}.jpg`), Buffer.from(tall.result.data, "base64"));
          }
        }
      } catch (e) { process.stderr.write(`card ${w.id}: ${e.message}\n`); }
    }
    c.ws.close();
  };
  const pages = [first, ...(await Promise.all(Array.from({ length: Math.max(0, +workersArg - 1) }, () => open(port))))];
  await Promise.all(pages.map(worker));
  browser?.ws.close();
  process.stdout.write(JSON.stringify({ widgets, shots, sizes, gone })); // sizes: pictures that aren't 1200×630; gone: no tile today
  }
} finally {
  chrome.kill();
  await sleep(300);
  try { rmSync(prof, { recursive: true, force: true }); } catch { /* still closing */ }
}
