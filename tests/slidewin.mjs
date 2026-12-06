// Run: node tests/slidewin.mjs   A slide that wins the ball knocks it on: the man on the grass never has it at his feet
// (he used to dribble on while sitting down). Over live play, no slider owns the ball mid-slide, and slides still win it.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8851), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 90000 });
// A loose ball rolling into a man mid-slide: he knocks it on too, he does not stop it at his feet. (Only while he
// is still sliding: a man you take over stops his slide and may then take it.)
const loose = await page.evaluate(() => {
	const F = window.__ff, b = F.ball;
	let owned = 0, touched = 0, tries = 0;
	for (let t = 0; t < 40 && tries < 12; t++) {
		if (F.state !== "play" || F.freeze > 0) { F.step(1); continue; }
		const q = F.players.find((p, i) => i !== F.ctrl && p.role !== "gk");
		b.owner = null; b.z = 0; b.vz = 0; b.vx = 1.2; b.vy = 0; b.shot = false; b.kickedAt = -99; b.intended = null;
		q.kickCd = 0; q.slideAI = 20; q.x = b.x; q.y = b.y;
		F.step(1);
		if (q.slideAI <= 0) { continue; }   // taken over (or the play stopped): not a slide any more
		tries++;
		if (b.owner === q) { owned++; }
		if (b.lastBy === q) { touched++; }
		q.slideAI = 0;
	}
	return { owned, touched, tries };
});
check("a loose ball into a man mid-slide is knocked on, never kept", loose.tries >= 6 && loose.owned === 0 && loose.touched === loose.tries, JSON.stringify(loose));
const r = await page.evaluate(() => {
	const F = window.__ff, out = { slides: 0, owned: 0, knocked: 0 }, seen = new Set();
	for (let f = 0; f < 9000; f++) {
		F.step(1);
		if (F.state !== "play") { continue; }
		for (const p of F.players) {
			const down = p.slideAI > 0 || (p.lunge > 0 && F.players.indexOf(p) === F.ctrl);
			if (!down) { seen.delete(p); continue; }
			if (!seen.has(p)) { seen.add(p); out.slides++; }
			if (F.ball.owner === p) { out.owned++; }
		}
		const b = F.ball;
		if (!b.owner && b.lastBy && (b.lastBy.slideAI > 0 || b.lastBy.lunge > 0) && b.kickedAt === F.frame) { out.knocked++; }
	}
	return out;
});
check("slides happen in live play", r.slides >= 3, JSON.stringify(r));
check("a man mid-slide never has the ball at his feet", r.owned === 0, JSON.stringify(r));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
