// Reads the Food tab of Cabarrus County's Resource Hub (resourcehub.cabarruscounty.us/#food) the way a visitor sees
// it: headless Chrome opens the page, waits for its table, reads each row, and clicks "Next page" until the last one.
// The page loads its own listings; this never calls the page's data script itself. Called by etl/build_food.py:
//   node food_hub.mjs <chrome>
// Prints JSON: [{ name, categories, details, locations: [{ label, address, map, hours }], contacts: [{ label, phone,
// email, text }], websites: [{ label, url }] }]
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [exe] = process.argv.slice(2);
const URL_ = "https://resourcehub.cabarruscounty.us/#food";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), "kdash-food-"));
const args = ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "about:blank"];
if (process.env.GITHUB_ACTIONS) args.unshift("--no-sandbox");
const chrome = spawn(exe, args, { stdio: "ignore" });

// One row of the table, as data (runs in the page).
const ROWS = `[...document.querySelectorAll('table')].filter((t) => t.offsetParent)[0]?.querySelectorAll('tbody tr').length ? [...[...document.querySelectorAll('table')].filter((t) => t.offsetParent)[0].querySelectorAll('tbody tr')].map((tr) => {
  const td = [...tr.children], txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const divs = (cell) => [...(cell?.children || [])].filter((d) => d.tagName === 'DIV' && txt(d));
  return {
    name: txt(td[0]), categories: txt(td[1]).split(',').map((s) => s.trim()).filter(Boolean), details: txt(td[2]),
    locations: divs(td[3]).map((d) => { const a = d.querySelector('a'), all = txt(d), addr = txt(a); const i = addr ? all.indexOf(addr) : -1;
      return { label: i > 0 ? all.slice(0, i).replace(/[:\\s]+$/, '') : null, address: addr || all, map: a?.href || null,
        hours: i >= 0 ? all.slice(i + addr.length).trim().replace(/^\\(|\\)$/g, '').trim() || null : null }; }),
    contacts: divs(td[4]).map((d) => ({ label: txt(d.querySelector('b')) || null, phone: d.querySelector('a[href^="tel:"]')?.getAttribute('href').slice(4) || null,
      email: d.querySelector('a[href^="mailto:"]')?.getAttribute('href').slice(7) || null, text: txt(d) })),
    websites: [...(td[5]?.querySelectorAll('a[href]') || [])].map((a) => ({ label: txt(a) || a.href, url: a.href })),
  }; }) : null`;

try {
  let port;
  for (let i = 0; i < 80 && !port; i++) {
    await sleep(250);
    const f = join(prof, "DevToolsActivePort");
    if (existsSync(f)) port = readFileSync(f, "utf8").split("\n")[0].trim();
  }
  if (!port) throw new Error("Chrome didn't start");
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true }))?.result?.result?.value;

  await send("Page.navigate", { url: URL_ });
  let rows = null;
  const FOOTER = `(document.querySelector('.v-data-footer__pagination')?.innerText || '').trim()`;
  const loaded = async () => /of \d+/.test(await ev(FOOTER)) && (rows = await ev(ROWS))?.length && !/^No data/.test(rows[0].name);
  for (let i = 0; i < 160 && !(await loaded()); i++) await sleep(250); // the table shows "No data available" until its listings arrive
  if (!rows?.length || /^No data/.test(rows[0].name)) throw new Error("the Food table didn't load");
  const out = [], seen = new Set();
  for (let pageNo = 0; pageNo < 30; pageNo++) {
    for (const r of rows) if (!seen.has(r.name + r.details)) { seen.add(r.name + r.details); out.push(r); }
    const more = await ev(`(() => { const b = [...document.querySelectorAll('button[aria-label="Next page"]')].find((b) => b.offsetParent); if (!b || b.disabled) return false; b.click(); return true; })()`);
    if (!more) break;
    const first = rows[0].name;
    for (let i = 0; i < 40; i++) { await sleep(150); rows = await ev(ROWS); if (rows?.length && rows[0].name !== first) break; }
  }
  const total = await ev(FOOTER);
  process.stdout.write(JSON.stringify({ footer: total, resources: out }));
  ws.close();
} finally {
  chrome.kill();
  try { rmSync(prof, { recursive: true, force: true }); } catch {}
}
