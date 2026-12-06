// Run: node tests/subdead.mjs   Changes are made only when the ball is out of play, as in a real match. The
// computer's bench and your own change from the Subs panel used to go through in open play, with the ball
// rolling; now a change waits for the next stoppage (a throw-in, goal kick, corner, free kick or penalty).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8861), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "tv"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 90000 });
// Into the second half (the bench only turns in the second half): run the clock to half-time, then play on.
await page.evaluate(() => { const F = window.__ff; F.timeLeft = F.matchLen / 2 + 0.05; for (let i = 0; i < 6000 && F.state !== "half"; i++) { F.step(1); } });
await page.evaluate(() => document.getElementById("ovButton").click());
await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 30000 });
await page.evaluate(() => { const F = window.__ff; for (let i = 0; i < 600 && F.freeze > 0; i++) { F.step(1); } F.timeLeft = F.matchLen * 0.2; });
const halfOk = await page.evaluate(() => window.__ff.state === "play");
check("into the second half", halfOk, String(halfOk));
const live = () => { const F = window.__ff; return !F.deadBall && !F.setPiece && !F.restartWalk && F.freeze <= 0 && F.goalTimer <= 0; };
// The computer's bench: late in the match with a tired man, nothing while the ball is in play.
const cpu = await page.evaluate(src => {
	const F = window.__ff, live = new Function(`return (${src})()`);
	F.calm();
	for (const p of F.players) { if (p.team === 1 && p.role !== "gk") { p.sta = 0.3; } }
	const before = F.cpuSubs; let liveFrames = 0, subbedLive = false, notPlay = 0;
	for (let i = 0; i < 240; i++) {
		if (F.state !== "play") { notPlay++; }
		if (!live()) { F.calm(); }   // keep the ball in play: this part is only about open play
		const was = F.cpuSubs, l = live();
		F.step(1);
		if (l) { liveFrames++; if (F.cpuSubs < was) { subbedLive = true; } }
		for (const p of F.players) { if (p.team === 1 && p.role !== "gk") { p.sta = 0.3; } }
	}
	return { before, after: F.cpuSubs, liveFrames, subbedLive, notPlay, state: F.state };
}, live.toString());
check("the computer makes no change while the ball is in play", !cpu.subbedLive && cpu.after === cpu.before && cpu.liveFrames > 200 && cpu.notPlay === 0, JSON.stringify(cpu));
// At a stoppage (a free kick) the board goes up.
const stop = await page.evaluate(() => {
	const F = window.__ff, before = F.cpuSubs, st = F.state;
	F.fkTest(1, F.FW * 0.5, F.FH * 0.5);
	for (let i = 0; i < 40; i++) { F.step(1); }
	return { st, before, after: F.cpuSubs, dead: !!F.deadBall };
});
check("at the next stoppage the computer makes its change", stop.after < stop.before, JSON.stringify(stop));
// Your own change asked for in open play waits; it is made at the next stoppage.
const mine = await page.evaluate(src => {
	const F = window.__ff, live = new Function(`return (${src})()`);
	F.calm(); for (let i = 0; i < 1500 && !live(); i++) { F.step(1); }
	const wasLive = live();
	const off = F.players.find(p => p.team === 0 && p.role === "mid"), left0 = F.subsLeft;
	const asked = F.subTest(off);
	const queued = F.subsLeft === left0;
	for (let i = 0; i < 30 && live(); i++) { F.step(1); }
	const stillOn = F.subsLeft === left0;
	F.fkTest(0, F.FW * 0.5, F.FH * 0.5);
	for (let i = 0; i < 40; i++) { F.step(1); }
	return { wasLive, asked, queued, stillOn, madeAtStop: F.subsLeft === left0 - 1 };
}, live.toString());
check("your change asked for in open play waits for a stoppage", mine.asked && mine.queued && mine.stillOn, JSON.stringify(mine));
check("it is made at the next stoppage", mine.madeAtStop, JSON.stringify(mine));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
