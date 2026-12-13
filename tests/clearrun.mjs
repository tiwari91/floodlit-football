// Run: node tests/clearrun.mjs   A computer carrier running clear (nobody in front, two men chasing from behind)
// runs on or shoots: he does not pass it backwards into the men chasing him (he did 119 times in 120).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8858), browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage();
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
const r = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, out = { back: 0, fwd: 0, kept: 0, shot: 0, lost: 0, n: 0 };
	F.hold = true;
	for (let i = 0; i < 120; i++) {
		F.calm();
		const us = F.outfield(0), them = F.outfield(1), c = them[them.length - 1 - (i % 3)], x0 = FW * (0.62 - 0.1 * (i % 4));   // (team 1 attacks x = 0)
		// everyone else out of it: his mates behind him (towards his own goal), ours chasing from behind
		them.forEach((m, k) => { if (m !== c) { m.x = x0 + 130 + 60 * (k % 4); m.y = 150 + 110 * k % (FH - 300) + 100; m.vx = m.vy = 0; } });
		us.forEach((m, k) => { m.x = x0 + 300 + 40 * k; m.y = 120 + 90 * k; m.vx = m.vy = 0; });
		c.x = x0; c.y = FH / 2 + (i % 5 - 2) * 60; c.vx = -3; c.vy = 0; c.dir = Math.PI; c.think = 1 + (i % 9); c.skill = null;
		us[0].x = c.x + 38; us[0].y = c.y - 14; us[0].vx = -3; us[1].x = c.x + 46; us[1].y = c.y + 18; us[1].vx = -3;
		F.ball.owner = c; F.ball.x = c.x - 10; F.ball.y = c.y; F.ball.z = 0; F.ball.vx = F.ball.vy = 0;
		let res = "kept";
		for (let s = 0; s < 70; s++) {
			us[0].x = c.x + 38; us[0].y = c.y - 14; us[1].x = c.x + 46; us[1].y = c.y + 18;   // they stay on his heels, never catch him
			F.step(1);
			if (F.state !== "play" || F.setPiece) { res = "lost"; break; }
			if (F.ball.owner !== c) { const b = F.ball; res = b.shot ? "shot" : b.vx > 1 ? "back" : b.vx < -1 ? "fwd" : Math.abs(b.vy) > 1 ? "fwd" : "lost"; break; }
		}
		out[res]++; out.n++;
	}
	return out;
});
const { check, done } = tally();
check("running clear with men chasing from behind, he keeps going or shoots (a back pass 6 times in 120 at most)", r.back <= 6 && r.kept + r.shot + r.fwd >= 105, JSON.stringify(r));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
