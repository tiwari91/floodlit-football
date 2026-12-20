// Run: node tests/marker.mjs   The orange marker over your man follows his height: over his head when he stands,
// down near him when he is on the grass (a slide, a fall). It used to stay at standing height, so over a man
// sitting near the camera it floated far above him and seemed to point at empty grass.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8853), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 90000 });
const coneY = () => page.evaluate(() => window.__ff.G3.marks.cone.position.y);
// The top of his head as drawn (tests/playux.mjs, 43 headTop3): the marker sits a few pixels over it at any camera distance.
const headY = () => page.evaluate(() => window.__ff.headTop3(window.__ff.human()));
await page.waitForTimeout(800);
const stand = await coneY(), standHead = await headY();
// Hold him down for a while (as a slide or a fall does) and let the picture catch up.
const down = await page.evaluate(async () => {
	const F = window.__ff, me = F.human(); let low = 99;
	for (let i = 0; i < 40; i++) { me.fall = 20; await new Promise(r => requestAnimationFrame(r)); low = Math.min(low, F.G3.marks.cone.position.y); }
	me.fall = 0; return low;
});
await page.waitForTimeout(1500);
const back = await coneY();
check("standing, the marker is just over his head (its tip 1 to 16 up from the top of it)", stand - 4.5 - standHead > 1 && stand - 4.5 - standHead < 16, `${stand.toFixed(1)} over a head at ${standHead.toFixed(1)}`);
check("on the grass, the marker comes down near him (under 32 up)", down < 32, String(down));
check("back on his feet, it rises again", back > down + 6, String(back));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
