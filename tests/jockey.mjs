// Run: node tests/jockey.mjs [page=index]   Closing a man down: the defender sprints out, then slows before he arrives
// and backs off goal-side of the carrier (he used to run straight into him and be passed). A standing tackle is a
// moment he picks: the leg goes in, and a miss leaves him beaten for a moment. The ball is still won and lost at a fair rate.
import fs from "node:fs";
import { launch, serve, tally, root } from "./_env.mjs";
const which = process.argv[2] || "index";
const server = serve(8853), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "top"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
await ctx.route(/fonts\.googleapis|fonts\.gstatic|zgo\.at|goatcounter|three\.module/, r => r.abort());   // the web fonts and the visit counter are not under test, and a slow answer from either holds the page up
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
const url = server.url.replace("index.html", fs.existsSync(`${root}/${which}.html`) ? `${which}.html` : `tests/out/${which}.html`);
await page.goto(url, { timeout: 90000, waitUntil: "commit" }); await page.waitForSelector("#ovButton"); await page.click("#ovButton", { timeout: 120000 });
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 90000 });
// One on one in their half, everyone else parked: you jog straight at their defender from 28 yards.
const r = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, N = 120;
	const out = { n: 0, closeV: [], goalSide: [], lost: 0, lostAt: [], fouls: 0, tries: 0, misses: 0, beaten: 0, backSp: [], gap: [] };
	const settle = () => { for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); } F.freeze = 0; };
	for (let t = 0; t < N; t++) {
		settle();
		if (F.state !== "play") { break; }
		F.timeLeft = 1e9; F.autoSwitchMode = "manual"; F.manualLock = 1e9;
		const me = F.human(), d = F.outfield(1).find(q => q.role === "def");
		const park = () => { for (const q of F.players) { if (q === me || q === d || q.role === "gk") { continue; } q.x = q.team === 1 ? FW - 50 : 50; q.y = 30 + 22 * F.players.indexOf(q); q.vx = q.vy = 0; } };
		for (const q of [ me, d ]) { Object.assign(q, { vx: 0, vy: 0, kickCd: 0, slideAI: 0, slideCd: 600, lunge: 0, lungeCd: 0, plant: 0, reactAt: 0, tx: undefined, pokeA: 0, missT: 0, fall: 0 }); }   // slideCd: no slides here, this is about his feet
		me.x = FW * 0.55; me.y = FH / 2; me.dir = 0; me.gotAt = -1000; me.sprintAmt = 0;
		d.x = FW * 0.55 + 280; d.y = FH / 2 + (t % 5 - 2) * 18; d.dir = Math.PI;
		F.ball.owner = me; F.ball.x = me.x + 18; F.ball.y = me.y; F.ball.vx = F.ball.vy = 0; F.ball.z = 0; F.possTeam = 0;
		park(); F.key("ArrowRight", true);
		let met = -1, gs = 0, lost = false, poke0 = 0, missAt = -1;
		for (let f = 0; f < 200; f++) {
			const d0 = Math.hypot(d.x - me.x, d.y - me.y);
			F.step(1); park(); d.slideCd = 600;
			if (F.state !== "play" || F.setPiece) { out.fouls++; break; }
			const d1 = Math.hypot(d.x - me.x, d.y - me.y);
			if (met < 0 && d1 < 48) { met = f; out.closeV.push(d0 - d1); }
			if ((d.pokeA || 0) > poke0) { out.tries++; if (F.ball.owner === me) { out.misses++; missAt = f; } }
			poke0 = d.pokeA || 0;
			if (F.ball.owner !== me) { lost = true; out.lostAt.push(f - met); break; }
			if (met >= 0 && f - met < 45) { if (d.x > me.x + 8 && d1 < 80) { gs++; } if (f - met > 8 && d.x > me.x + 8) { out.backSp.push(d.vx); out.gap.push(d1); } }
			if (missAt >= 0 && f - missAt === 30 && d.x < me.x + 10) { out.beaten++; }
			if (me.x > FW * 0.93) { break; }
		}
		F.key("ArrowRight", false);
		if (met >= 0) { out.n++; out.goalSide.push(gs); if (lost) { out.lost++; } }
	}
	const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
	return { n: out.n, closeV: +mean(out.closeV).toFixed(2), goalSide: +mean(out.goalSide).toFixed(1), backSp: +mean(out.backSp).toFixed(2), gap: +mean(out.gap).toFixed(1), lost: out.lost, lostAt: +mean(out.lostAt).toFixed(0), fouls: out.fouls, tries: out.tries, misses: out.misses, beaten: out.beaten };
});
console.log(JSON.stringify(r));
check("enough one-on-ones were played", r.n >= 80, JSON.stringify(r));
check("the defender has slowed by the time he meets the carrier (closing under 3.2 a frame; it was 4.6)", r.closeV < 3.2, `closing ${r.closeV}`);
check("he backs off goal-side of the carrier for a while (15+ of the next 45 frames, on average)", r.goalSide >= 15, `goal-side ${r.goalSide}`);
check("backing off, he moves with the carrier (toward his own goal)", r.backSp > 0.6, `speed toward his goal ${r.backSp}`);
check("standing tackles are attempts: some miss", r.tries >= 10 && r.misses >= 3, `tries ${r.tries}, misses ${r.misses}`);
// (How often depends on who the two men are: a good dribbler against a poor tackler keeps it far more often.)
check("the ball is won at a fair rate: neither a wall nor a turnstile (20% to 75% of one-on-ones)", r.lost / r.n >= 0.2 && r.lost / r.n <= 0.75, `${r.lost} of ${r.n}`);
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
