// Run: node tests/dropoff.mjs   Players dropping off backpedal only at a jog: quicker, they run side-on or turn
// and run. Over live play, almost no outfielder moving fast has his body facing away from where he is going, and
// nobody's body swings one way and straight back as he runs (the wobble: before the fix, 1.1-1.3 a second each).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8849), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 90000 });
// Step the match directly (fast): count outfielders over 1.6 a frame whose facing is more than 130 degrees off their run.
const r = await page.evaluate(() => {
	const F = window.__ff, out = { fast: 0, back: 0, moving: 0, wiggles: 0 }, last = new Map(), prev = new Map();
	for (let f = 0; f < 1800; f++) {
		F.step(1);
		if (F.state !== "play") { continue; }
		for (const p of F.players) {
			if (p.role === "gk" || F.ball.owner === p) { prev.delete(p); continue; }
			const sp = Math.hypot(p.vx, p.vy);
			// a wiggle: turning faster than 0.03 rad a frame one way, then the other way within 12 frames
			const pd = prev.get(p); prev.set(p, p.dir);
			if (sp > 0.8 && pd !== undefined) {
				out.moving++;
				const t = Math.atan2(Math.sin(p.dir - pd), Math.cos(p.dir - pd));
				if (Math.abs(t) > 0.03) { const l = last.get(p), s = Math.sign(t); if (l && l.s !== s && f - l.f <= 12) { out.wiggles++; } last.set(p, { s, f }); }
			}
			if (sp <= 1.6) { continue; }
			out.fast++;
			const d = Math.atan2(p.vy, p.vx) - p.dir;
			if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 2.3) { out.back++; }
		}
	}
	return out;
});
check("fast outfielders almost never run backwards (under 3% of samples)", r.fast > 2000 && r.back / r.fast < 0.03, JSON.stringify(r));
r.perS = +(r.wiggles / r.moving * 60).toFixed(2);
check("no wobble: a runner's body swings one way and back under 0.8 times a second", r.moving > 5000 && r.perS < 0.8, JSON.stringify(r));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
