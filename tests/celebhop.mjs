// Run: node tests/celebhop.mjs   A man in the air as the goal goes in (the scorer of a header) comes back down:
// his jump counts down through the celebration, and nobody hangs above the grass.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8859), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
const r = await page.evaluate(() => {
	const F = window.__ff; F.autoPilot = true; F.hold = true;
	for (let i = 0; i < 200; i++) { F.step(1); }
	const sc = F.score[0] + F.score[1]; for (const q of F.players) { q.jump = 11; }
	F.forceGoal(0); for (let i = 0; i < 80 && F.score[0] + F.score[1] === sc; i++) { F.step(1); for (const q of F.players) { q.jump = 11; } }
	const run = new Map(); let longest = 0, at30 = 0;
	for (let t = 1; t <= 300; t++) {
		F.step(1);
		for (const p of F.players) { if (p.jump > 0) { run.set(p, (run.get(p) || 0) + 1); longest = Math.max(longest, run.get(p)); } else { run.set(p, 0); } }
		if (t === 30) { at30 = F.players.filter(p => p.jump > 0 && run.get(p) >= 30).length; }
	}
	return { state: F.state, goal: F.score[0] + F.score[1] > sc, longest, at30 };
});
check("the goal went in", r.goal, JSON.stringify(r));
check("everyone in the air at the goal is down again within a jump's length", r.at30 === 0, JSON.stringify(r));
check("no jump lasts longer than a jump through the celebration", r.longest > 0 && r.longest <= 24, JSON.stringify(r));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
