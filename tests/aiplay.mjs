// Run: node tests/aiplay.mjs   How the computer plays (either side: the opponent and your own computer-run team-mates).
//  - Shot choice (26 shotWorth): closed down from distance, or with two men in the way, he more often moves it on.
//  - The counter-press (25 counterPress): just after losing the ball in the other half the men round it hunt it at
//    once; further back, or seconds later, they drop into shape instead.
//  - Crosses (30a crossMen): every runner into the box is picked up, the man at the far post too.
// FF_AI_MEASURE=1 prints the numbers behind each check.
import { launch, serve, tally, hostNoise } from "./_env.mjs";
const server = serve(8852), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL);
await page.waitForSelector("#ovButton");
await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
const MEASURE = !!process.env.FF_AI_MEASURE;
const say = (name, r) => { if (MEASURE) { console.log("MEASURE", name, JSON.stringify(r)); } };
// A seeded Math.random inside a page.evaluate: new Function("seed", SEED)(n) seeds it and returns the function that puts it back.
const SEED = "const r0 = Math.random; let sd = seed >>> 0; Math.random = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = sd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => { Math.random = r0; };";

// 1. Shot choice: how a shot from out there is weighed (1: taken as before; aiOwnerAct multiplies its chance of shooting
// by it). The effect on whole matches (fewer shots from distance, fewer snatched with a man on him) is measured with
// tests/matchstats.mjs.
const w = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, them = F.outfield(1), mine = F.outfield(0), c = them[8];
	F.calm(); mine.forEach((p, i) => { p.x = FW - 60; p.y = 60 + 45 * i; }); c.x = 330; c.y = FH / 2;
	const d = () => Math.hypot(c.x, c.y - FH / 2);
	const open = F.shotWorth(c, 0, d()), b0 = F.shotBlockers(c, 0);
	c.x = 430; const far = F.shotWorth(c, 0, d());
	mine[1].x = c.x - 40; mine[1].y = c.y + 6;   // closed down (and in the way)
	const closed = F.shotWorth(c, 0, d());
	mine[2].x = 120; mine[2].y = FH / 2 - 15;
	const b2 = F.shotBlockers(c, 0), blocked = F.shotWorth(c, 0, d());
	return { open: +open.toFixed(2), far: +far.toFixed(2), closed: +closed.toFixed(2), blocked: +blocked.toFixed(2), blockers0: b0, blockers2: b2 };
});
say("shot worth", w);
check("shot worth: free 330 or 430 out, as before (1); closed down 430 out: 0.8 or less (0.6 for most); two in the way as well: less again", w.open === 1 && w.far === 1 && w.closed <= 0.8 && w.blocked < w.closed, JSON.stringify(w));
check("shot blockers: nobody in the way counts none; two of theirs inside the angle of the posts count two", w.blockers0 === 0 && w.blockers2 === 2, JSON.stringify(w));
// 2. The counter-press. Your man has just won it deep in your half (so in their attacking half), three of theirs round
// him 110-190 away, the rest in a loose shape; computer-run on both sides (autopilot). After 40 frames: how many of theirs
// have stepped onto his short passes (the hunt, job "cut"), besides the man who goes to him? Once just after he won it, once
// with the win long ago; the same start, the same random numbers.
const cpress = (o) => page.evaluate(([ o, SEED ]) => {
	const F = window.__ff, FW = F.FW, FH = F.FH, out = {};
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoPilot = true;
	F.pressI[0] = "mid"; F.pressI[1] = "mid";
	const mine = F.outfield(0), them = F.outfield(1), q = mine[6], at = FW * o.at;
	const cl = (v, a, b) => Math.max(a, Math.min(b, v));
	const place = () => {
		for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.kickCd = 0; p.sta = 1; p.reactAt = 0; p.run = null; p.tx = undefined; p.effort = 0; }
		them.forEach((p, i) => { p.x = cl(at + 260 - (i % 4) * 60, 30, FW - 30); p.y = 120 + i * 85; });
		mine.forEach((p, i) => { p.x = cl(at + 120 + (i % 3) * 120, 30, FW - 30); p.y = 100 + i * 90; });
		q.x = at; q.y = FH / 2; q.dir = 0;
		them[5].x = at - 110; them[5].y = FH / 2 - 120; them[6].x = at - 150; them[6].y = FH / 2 + 120; them[7].x = at + 160; them[7].y = FH / 2 + 60;
		F.ball.owner = q; F.ball.x = q.x + 12; F.ball.y = q.y; F.ball.z = 0; F.ball.vx = F.ball.vy = 0; F.possTeam = 0;
	};
	for (const fresh of [ true, false ]) {
		const unseed = new Function("seed", SEED)(4242);
		try {
			place();
			F.wonAt[0] = fresh ? F.frame : F.frame - 1000;
			const cp = F.counterPress(1, q);
			for (let i = 0; i < 40; i++) { F.ball.owner = q; q.think = 99; q.x = at; q.y = FH / 2; q.vx = q.vy = 0; F.ball.x = q.x + 12; F.ball.y = q.y; F.step(1); }
			out[fresh ? "fresh" : "old"] = { cp, onLanes: them.filter(p => p.job === "cut").length, near: them.filter(p => Math.hypot(p.x - q.x, p.y - q.y) < 160).length };
		} finally { unseed(); }
	}
	F.autoPilot = false; F.hold = false;
	return out;
}, [ o, SEED ]);
let r = await cpress({ at: 0.3 }); say("counter-press high", r);
check("just after losing it in the other half, the side hunts the ball at once (men onto his short passes); once the moment has passed, none", r.fresh.cp && !r.old.cp && r.fresh.onLanes >= 1 && r.old.onLanes === 0, JSON.stringify(r));
r = await cpress({ at: 0.68 }); say("counter-press deep", r);
check("lost in its own half: no counter-press (the side drops into shape)", !r.fresh.cp && !r.old.cp, JSON.stringify(r));

// 3. Crosses: a cross in the air from the left toward the near post, one of yours attacking the drop and one coming in
// late from the far side, well away from any of theirs (the defenders round the near post and the middle). Is someone
// sent goal-side of where the far man is running? (Before, only a defender already within 130 of a runner went with him.)
const cx = await page.evaluate(() => {
	const F = window.__ff, B = F.ball, FW = F.FW, FH = F.FH;
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoPilot = true;
	const g = F.attackX(0), s = g === FW ? -1 : 1, P = (dx, dy) => [ g + s * dx, FH / 2 + dy ];
	const put = (q, [ x, y ]) => { Object.assign(q, { vx: 0, vy: 0, kickCd: 0, run: null, reactAt: 0, slideAI: 0, upT: 0, fall: 0 }); q.x = x; q.y = y; q.tx = x; q.ty = y; };
	const A0 = F.outfield(0), D1 = F.outfield(1), gk = F.players.find(q => q.role === "gk" && q.team === 1);
	F.players.forEach((q, i) => put(q, P(820 + (i % 4) * 50, -300 + (i * 53) % 600)));
	put(gk, P(18, 0));
	const carrier = A0.find(q => q.role === "mid"), fw = A0.filter(q => q.role === "fwd");
	put(fw[0], P(150, -50)); put(fw[1], P(190, 130));
	[ P(110, -50), P(120, -10), P(130, 25), P(150, 50) ].forEach((p, i) => put(D1[i], p));
	F.offside.team = -1; F.offside.set = new Set();
	put(carrier, P(110, -330)); B.owner = null; B.x = carrier.x; B.y = carrier.y + 10; B.z = 0; B.vz = 0;
	F.loftTo(carrier, ...P(60, -40), 0, 1);
	for (let i = 0; i < 8; i++) { F.step(1); }
	const men = F.crossMen(), far = men.get(fw[1]);
	const marker = far ? D1.filter(q => men.has(q)).map(q => Math.hypot(men.get(q)[0] - far[0], men.get(q)[1] - far[1])).sort((a, b) => a - b)[0] : null;
	F.autoPilot = false; F.hold = false;
	return { farRuns: !!far, marker: marker === undefined || marker === null ? null : Math.round(marker), defs: D1.filter(q => men.has(q)).length };
});
say("cross marking", cx);
check("a cross with a man coming in at the far post: a defender is sent goal-side of where he is going (within 40 of his spot)", cx.farRuns && cx.marker !== null && cx.marker <= 40, JSON.stringify(cx));
check("no console errors", errs.length === 0, errs.join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
