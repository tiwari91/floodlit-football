// Run: node tests/kickoffview.mjs   Kick off pressed with the page scrolled down: the whole pitch comes back into view (35).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8899), browser = await launch(); process.on("exit", () => server.stop());
const { check, done } = tally(), errs = [];
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.on("pageerror", e => errs.push(e.message));
await page.addInitScript(() => { try { localStorage.setItem("ff-coach-done", "1"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
await page.goto(server.url); await page.waitForSelector("#ovButton"); await page.waitForFunction(() => window.__ff && window.__ff.state === "intro", null, { timeout: 60000 });
const press = y => page.evaluate(async y => {
	const F = window.__ff, at = () => { const r = document.getElementById("pitchwrap").getBoundingClientRect(); return { y: Math.round(scrollY), top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight }; };
	window.scrollTo({ top: y, behavior: "instant" }); const before = at(); document.getElementById("ovButton").click(); await new Promise(r => setTimeout(r, 400)); return { before, after: at(), state: F.state };
}, y);
const seen = r => r.after.top >= -1 && r.after.bottom <= r.after.h + 1;
const a = await press(530);
check("scrolled 530 down, Kick off brings the whole pitch into view", a.before.top < -100 && a.state === "play" && seen(a), JSON.stringify(a));
const half = await page.evaluate(() => { const F = window.__ff; F.hold = true; for (let i = 0; i < 6000 && F.state !== "half"; i++) { if (F.state === "play" && !(F.freeze > 0)) { F.timeLeft = Math.min(F.timeLeft, 0.05); } F.step(1); } F.hold = false; return F.state; });
const h = await press(530);
check("the same at the start of the second half", half === "half" && h.before.top < -100 && h.state === "play" && seen(h), JSON.stringify({ half, ...h }));
await page.reload(); await page.waitForSelector("#ovButton"); await page.waitForFunction(() => window.__ff && document.getElementById("overlay").hidden === false, null, { timeout: 60000 });
const b = await press(0);
check("at the top of the page nothing moves", b.after.y === 0, JSON.stringify(b));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
