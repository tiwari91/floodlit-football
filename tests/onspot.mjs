// Run: node tests/onspot.mjs   Nobody runs on the spot in open play: a man who runs into another, or is held on the
// ring at a free kick, has legs that show where he really went (his speed, legK times it, as stepLimbs and gait3 draw). About 50 seconds of autopilot play, no drawing.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8845), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const r = await page.evaluate(() => {
	const F = window.__ff;
	F.hold = true; F.autoPilot = true;
	const run = new Map(), cases = [];
	let live = 0;
	for (let k = 0; k < 3000; k++) {
		const at = new Map(F.players.map(p => [ p, [ p.x, p.y ] ]));
		F.step(1);
		if (F.state !== "play" || F.freeze > 0) { run.clear(); continue; }
		live++;
		for (const p of F.players) {
			const a = at.get(p); if (!a) { continue; }
			const sp = Math.hypot(p.vx || 0, p.vy || 0) * (p.legK === undefined ? 1 : p.legK), mv = Math.hypot(p.x - a[0], p.y - a[1]);
			const n = sp > 0.6 && mv < sp * 0.4 ? (run.get(p) || 0) + 1 : 0;
			run.set(p, n);
			if (n === 10) { cases.push({ role: p.role, sp: +sp.toFixed(2), mv: +mv.toFixed(2), sp_kind: F.setPieceKind }); }
		}
	}
	F.hold = false;
	return { live, cases: cases.length, eg: cases.slice(0, 3) };
});
check("about 50 seconds of open play ran", r.live > 1500, JSON.stringify(r));
check("nobody ran on the spot (legs at a run, feet under 40% of it, 10 frames or more)", r.cases === 0, JSON.stringify(r));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
