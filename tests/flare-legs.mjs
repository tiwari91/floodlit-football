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

// A foul, a goal or a ball out of play during the 90 frames ends the open play: a free kick puts men on their marks
// (a jump, not a walk) and sends the rest back. So a sample is the flare-up only while play stays open, and one
// cut short that way is tried again from a fresh flare-up (each starts at a random moment of the match).
const r = await page.evaluate(() => {
	const F = window.__ff;
	F.hold = true;
	let last = null;
	for (let attempt = 0; attempt < 8; attempt++) {
		F.state = "play"; F.calm();
		F.step(240);   // into open play
		if (F.state !== "play" || F.freeze > 0 || F.setPieceKind) { continue; }
		const o = F.outfield(1), v = F.outfield(0);
		const off = o.find(p => p !== F.ball.owner), vic = v.slice().sort((a, b) => F.dist(a, off) - F.dist(b, off))[0];
		const res = F.flareUp(off, vic, false, "", { force: true, noCards: true, rnd: () => 0.99 });
		const men = F.players.filter(p => p.flare > 0 && p !== F.ball.owner && !(p.team === 0 && F.players.indexOf(p) === F.ctrl));
		let legs = 0, feet = 0, frames = 0, worst = 0, k = 0;
		const run = men.map(() => 0);
		for (; k < 90; k++) {
			const at = men.map(p => [ p.x, p.y ]);
			F.step(1); F.flareTick();
			if (F.state !== "play" || F.freeze > 0 || F.setPieceKind) { break; }   // open play is over (see above)
			men.forEach((p, i) => {
				if (!(p.flare > 0)) { return; }
				const sp = Math.hypot(p.vx, p.vy), mv = Math.hypot(p.x - at[i][0], p.y - at[i][1]);
				legs += sp; feet += mv; frames++;
				run[i] = sp > 0.6 && mv < sp * 0.4 ? run[i] + 1 : 0;   // legs going at a run, feet barely moving
				if (run[i] === 6) { worst++; }   // for a tenth of a second or more: what the eye sees
			});
		}
		last = { attempt, men: men.length, frames, open: k, legs: +(legs / (frames || 1)).toFixed(3), feet: +(feet / (frames || 1)).toFixed(3), onSpot: worst, line: !!(res && res.line) };
		if (k >= 60 && frames > 0) { break; }   // a second or more of it in open play: enough to judge
	}
	F.hold = false;
	return last;
});
check("a flare-up started in open play, and ran a second or more of it", r.line && r.men >= 3 && r.open >= 60, JSON.stringify(r));
check("nobody runs on the spot in it (legs at a run, feet barely moving, 6 frames or more)", r.onSpot === 0, JSON.stringify(r));
check("leg speed matches how far they really move", Math.abs(r.legs - r.feet) < 0.15, JSON.stringify(r));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
