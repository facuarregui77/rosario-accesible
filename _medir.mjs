import { chromium } from "playwright-core";
const URL = process.argv[2] || "https://access-app-rosario.vercel.app/";
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
for (const [n, mob] of [["pc", false], ["cel (4G)", true]]) {
  const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  if (mob) { await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8 * 5, uploadThroughput: 750e3 / 8 * 5 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); }
  const t0 = Date.now(); const marcas = {};
  p.on("request", (r) => { const u = r.url(); if (!marcas.googleScript && u.includes("maps.googleapis.com/maps/api/js")) marcas.googleScript = Date.now() - t0; });
  p.on("response", (r) => { const u = r.url(); if (!marcas.primerTileGoogle && /googleapis\.com\/maps\/vt|\/maps\/vt\?|khms|mts\d?\.google/.test(u)) marcas.primerTileGoogle = Date.now() - t0; });
  await p.goto(URL, { waitUntil: "commit" });
  await p.waitForFunction(() => document.querySelector(".leaflet-container"), null, { timeout: 60000 }); marcas.mapaVisible = Date.now() - t0;
  await p.waitForFunction(() => document.querySelector(".leaflet-marker-icon"), null, { timeout: 60000 }); marcas.pines = Date.now() - t0;
  await p.waitForFunction(() => [...document.querySelectorAll(".leaflet-pane img, .leaflet-tile-container img")].some((i) => i.complete && i.naturalWidth > 0 && /google|gstatic|blob:|data:image/.test(i.src)) || !!document.querySelector('img[alt="Google"]'), null, { timeout: 60000 }).catch(() => {}); marcas.fondoGoogle = Date.now() - t0;
  const res = await p.evaluate(() => performance.getEntriesByType("resource").filter((e) => e.initiatorType === "script" || e.name.endsWith(".js")).map((e) => [e.name.replace(/^https?:\/\/[^/]+/, "").slice(0, 60), Math.round(e.transferSize / 1024), Math.round(e.startTime), Math.round(e.responseEnd)]).sort((a, b) => b[1] - a[1]).slice(0, 8));
  console.log(n, JSON.stringify(marcas)); res.forEach((r) => console.log("   ", r.join(" | ")));
  await ctx.close();
}
await b.close();
