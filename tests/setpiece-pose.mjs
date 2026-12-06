// Run: node tests/setpiece-pose.mjs   A free kick's taker stands over the ball: a slide, fall, dive or kick he was in
// the middle of (the defender nearest an offside is often the man who just went to ground) ends when he is given it.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8843), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const KEYS = [ "slideAI", "fall", "dive", "kickA", "windUp", "lunge", "pokeA", "plant" ];
const r = await page.evaluate(keys => {
	const F = window.__ff;
	F.hold = true;
	const out = {};
	for (const t of [ 0, 1 ]) {
		const p = F.outfield(t)[2];
		for (const k of keys) { p[k] = 12; }
		F.awardFreeKick(t, p, { taker: p, spot: { x: F.FW / 2, y: F.FH / 2 }, indirect: true, quiet: true });
		out[t] = keys.filter(k => p[k] > 0);
	}
	F.hold = false;
	return out;
}, KEYS);
check("your taker is on his feet over the ball", !r[0].length, JSON.stringify(r));
check("their taker is on his feet over the ball", !r[1].length, JSON.stringify(r));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
