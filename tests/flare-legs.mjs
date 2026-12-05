// Run: node tests/flare-legs.mjs   A flare-up in open play: the men going to it walk there, and their legs match
// the walk (no running on the spot while the match pulls them back to their places). The man on the ball plays on.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8842), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const r = await page.evaluate(() => {
	const F = window.__ff;
	F.hold = true; F.state = "play"; F.freeze = 0;
	F.step(240);   // into open play
	const o = F.outfield(1), v = F.outfield(0);
	const off = o.find(p => p !== F.ball.owner) , vic = v.slice().sort((a, b) => F.dist(a, off) - F.dist(b, off))[0];
	const res = F.flareUp(off, vic, false, "", { force: true, noCards: true, rnd: () => 0.99 });
	const men = F.players.filter(p => p.flare > 0 && p !== F.ball.owner && !(p.team === 0 && F.players.indexOf(p) === F.ctrl));
	let legs = 0, feet = 0, frames = 0, worst = 0;
	const run = men.map(() => 0);
	for (let k = 0; k < 90 && F.state === "play"; k++) {
		const at = men.map(p => [ p.x, p.y ]);
		F.step(1); F.flareTick();
		men.forEach((p, i) => {
			if (!(p.flare > 0)) { return; }
			const sp = Math.hypot(p.vx, p.vy), mv = Math.hypot(p.x - at[i][0], p.y - at[i][1]);
			legs += sp; feet += mv; frames++;
			run[i] = sp > 0.6 && mv < sp * 0.4 ? run[i] + 1 : 0;   // legs going at a run, feet barely moving
			if (run[i] === 6) { worst++; }   // for a tenth of a second or more: what the eye sees
		});
	}
	F.hold = false;
	return { men: men.length, frames, legs: +(legs / frames).toFixed(3), feet: +(feet / frames).toFixed(3), onSpot: worst, line: !!(res && res.line) };
});
check("a flare-up started in open play", r.line && r.men >= 3, JSON.stringify(r));
check("nobody runs on the spot in it (legs at a run, feet barely moving, 6 frames or more)", r.onSpot === 0, JSON.stringify(r));
check("leg speed matches how far they really move", Math.abs(r.legs - r.feet) < 0.15, JSON.stringify(r));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
done();
