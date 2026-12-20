// Run: node tests/switch.mjs   (see tests/_env.mjs for the Playwright and Chrome settings)
import { launch, serve, sleep, tally, OUT, devices, hostNoise } from "./_env.mjs";
const server = serve(8791), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL);
await page.waitForSelector("#ovButton");
await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

// scene: kind = "carrier" (opponent stands on the ball), "loose" (ball lying still), "rolling" (ball rolling to the teammate)
const scene = (opts) => page.evaluate((o) => {
	const F = window.__ff;
	F.calm();   // nothing left over from the last check: a free kick or restart would move everyone mid-check
	F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = o.mode; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0; F.steerSwitchDone = false;
	const FW = F.FW, FH = F.FH;
	const q = F.outfield(1)[3], mine = F.outfield(0), m = mine[2], d = mine[5];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; }
	for (const p of F.outfield(1)) { if (p !== q) { p.x = FW - 60; p.y = 40 + 30 * F.outfield(1).indexOf(p); } }
	for (const p of mine) { if (p !== m && p !== d) { p.x = 60; p.y = 40 + 30 * mine.indexOf(p); } }
	q.x = FW * 0.5; q.y = FH / 2; q.dir = Math.PI;
	if (o.far) { m.x = FW * 0.75; m.y = FH - 40; } else { m.x = q.x - (o.mDist || 160); m.y = q.y + 120; }
	if (o.bothClose) { m.x = q.x - 70 + 20 - 35; m.y = q.y + 18; }   // your man 35 from where the loose ball lies
	m.sprintFuel = 1; m.sprintOut = false;
	d.x = q.x - (o.dDist !== undefined ? o.dDist : 70); d.y = q.y + 10;
	F.ball.z = 0; F.ball.vz = 0; F.ball.vx = F.ball.vy = 0;
	if (o.kind === "carrier") { F.ball.owner = q; F.ball.x = q.x - 18; F.ball.y = q.y; }
	else { F.ball.owner = null; q.x = FW - 60; q.y = FH - 40; F.ball.x = d.x + (o.ballDx !== undefined ? o.ballDx : 20); F.ball.y = d.y; if (o.kind === "rolling") { F.ball.vx = -2.2; F.ball.vy = 0; F.ball.x = d.x + 90; } }
	if (o.exact) {   // a moment copied from a real match: [ x, y, vx, vy ] for the ball, your man and the team-mate
		const [ B, M, D ] = o.exact; F.ball.owner = null; [ F.ball.x, F.ball.y, F.ball.vx, F.ball.vy ] = B; [ m.x, m.y, m.vx, m.vy ] = M; [ d.x, d.y, d.vx, d.vy ] = D;
	}
	if (o.mAt) { m.x = F.ball.x + o.mAt[0]; m.y = F.ball.y + o.mAt[1]; m.vx = -2.2; m.vy = 0; }   // your man close behind the ball, chasing it
	F.ctrl = F.players.indexOf(m); F.possTeam = 1; F.lastSwitchKind = "";
	const arrows = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false };
	const setDir = (dx, dy) => { const n = Math.hypot(dx, dy) || 1; const want = { ArrowLeft: dx / n < -0.38, ArrowRight: dx / n > 0.38, ArrowUp: dy / n < -0.38, ArrowDown: dy / n > 0.38 }; for (const k in want) { if (want[k] !== arrows[k]) { arrows[k] = want[k]; F.key(k, want[k]); } } };
	const tgt = () => F.ball.owner || F.ball;
	if (o.steer) { setDir(tgt().x - m.x, tgt().y - m.y); } else { setDir(0, 0); F.steerAt = -1000; }
	let involuntary = 0, kinds = [], ran = 0, firstAt = -1, to = null, firstWon = false, dBall = null;
	const qx = q.x, qy = q.y;
	for (let i = 0; i < o.frames; i++) {
		ran++;
		if (o.kind === "carrier" && !o.far && !(F.ball.owner && F.ball.owner.team === 0)) { F.ball.owner = q; q.x = qx; q.y = qy; q.vx = q.vy = 0; F.ball.x = qx - 18; F.ball.y = qy; F.ball.z = 0; F.ball.vx = F.ball.vy = 0; }
		const h0 = F.human(), f0 = F.frame;
		if (o.steer) { const t = tgt(); setDir(t.x - h0.x, t.y - h0.y); } else { setDir(0, 0); }
		F.step(1);
		const o2 = F.ball.owner;
		if (F.human() !== h0) {
			// A teammate who wins the ball is yours (the first-touch rule, in every mode), even when his slide
			// knocks it on and it is loose again by the end of the step.
			const won = (o2 && o2.team === 0 && o2 === F.human()) || F.human().gotAt > f0;
			if (!(won && F.lastSwitchKind !== "near")) { involuntary++; kinds.push(F.lastSwitchKind); }
			if (firstAt < 0) { firstAt = ran; firstWon = won; to = F.human() === d ? "d" : F.human() === m ? "m" : "other"; dBall = Math.round(Math.hypot(F.ball.x - d.x, F.ball.y - d.y)); }
			if (!o.keepGoing) { break; }
		}
	}
	setDir(0, 0);
	return { involuntary, kinds, ran, firstAt, to, firstWon, dBall, autoHold: F.autoHold, state: F.state, owner: F.ball.owner ? (F.ball.owner.team === 0 ? (F.ball.owner === d ? "d" : F.ball.owner === m ? "m" : "mine") : "theirs") : "loose", humanIsD: F.human() === d };
}, opts);

// 1. The reported case: a loose ball at a teammate's feet, your man 200 away steering toward it.
let r = await scene({ mode: "assisted", kind: "loose", steer: true, frames: 60 });
check("Assisted + steering: loose ball at a teammate's feet hands you that teammate within a quarter second", r.to === "d" && r.firstAt > 0 && r.firstAt <= 15 && r.kinds[0] === "near", JSON.stringify(r));
r = await scene({ mode: "assisted", kind: "loose", steer: false, frames: 60 });
check("Assisted + idle: same, at once", r.to === "d" && r.firstAt > 0 && r.firstAt <= 15, JSON.stringify(r));
// 2. A ball rolling to the teammate: you get him as it arrives, before his first touch.
r = await scene({ mode: "assisted", kind: "rolling", steer: true, frames: 90 });
check("Assisted + steering: a ball rolling to a teammate gives you him before it arrives", r.to === "d" && r.firstAt > 0 && r.firstAt <= 45 && r.kinds[0] === "near", JSON.stringify(r));
// The report (10-Dec): running your man at the ball, control was taken off him a fifth of a second before the ball got
// to the team-mate it was rolling to. While you steer, the switch waits until it is at his feet (5 frames, not 12).
r = await scene({ mode: "assisted", kind: "loose", steer: true, frames: 60, exact: [ [ 732, 533, -3.8, -1.1 ], [ 750, 500, 0.2, 2.2 ], [ 697, 568, -0.6, -2.1 ] ] });
check("Assisted + steering, the match moment from the report: control stays with your man until the ball is at the team-mate (it went 47 away)", (r.firstAt < 0 && r.owner === "m") || (r.to === "d" && (r.firstWon || r.dBall <= 30)), JSON.stringify(r));
r = await scene({ mode: "assisted", kind: "rolling", steer: true, frames: 90, mAt: [ 40, -25 ] });
check("Assisted + steering, your man chasing it close behind: no switch while the ball is still rolling to the team-mate", (r.firstAt < 0 && r.owner === "m") || (r.firstWon && r.involuntary === 0), JSON.stringify(r));
r = await scene({ mode: "assisted", kind: "rolling", steer: false, frames: 90 });
check("Assisted, not steering: a ball rolling to a teammate still gives you him early", r.to === "d" && r.firstAt <= 15 && r.dBall > 30, JSON.stringify(r));
// 3. Manual never switches by itself (until the teammate's first touch, which is the old rule).
r = await scene({ mode: "manual", kind: "loose", steer: true, frames: 40, ballDx: 60 });
check("Manual only: no near-ball switch", r.involuntary === 0 || (r.kinds.length && r.kinds.every(k => k !== "near")), JSON.stringify(r));
// 4. Aggressive gets it too.
r = await scene({ mode: "aggressive", kind: "loose", steer: true, frames: 60 });
check("Aggressive + steering: near-ball switch", r.to === "d" && r.firstAt <= 15, JSON.stringify(r));
// 5. Your own man nearly on the ball too: left alone.
r = await scene({ mode: "assisted", kind: "loose", steer: true, frames: 30, bothClose: true, ballDx: 20 });
check("Both close to the ball: your man is left alone (no near switch)", !r.kinds.includes("near"), JSON.stringify(r));
// 6. The earlier guarantees still hold: a carrier standing 70 from a teammate, you 200 away steering.
// (Or the teammate wins it himself with a slide that knocks it on: he is yours by the first-touch rule.)
r = await scene({ mode: "assisted", kind: "carrier", steer: true, frames: 120 });
check("Assisted + steering toward a carrier: no yank until a teammate is on the ball, then he is yours (at once when he wins it)", ((r.involuntary === 1 && r.kinds[0] === "near" && r.firstAt <= 60 && r.firstAt > 10) || (r.involuntary === 0 && r.firstWon && r.to === "d" && r.firstAt > 10) || (r.firstAt < 0 && (r.owner === "theirs" || r.owner === "m"))) && r.state === "play", JSON.stringify(r));   // (or your own man gets there and wins it: no yank either)
r = await scene({ mode: "assisted", kind: "carrier", steer: false, frames: 120 });
check("Assisted idle: the clearly better defender is picked", r.involuntary === 1 && r.kinds[0] === "idle", JSON.stringify(r));
r = await scene({ mode: "manual", kind: "carrier", steer: false, frames: 120 });
check("Manual only: never switches by itself", r.involuntary === 0, JSON.stringify(r));
r = await scene({ mode: "aggressive", kind: "carrier", steer: true, frames: 120 });
check("Aggressive: switches even while steering", r.involuntary === 1 && r.kinds[0] === "aggressive", JSON.stringify(r));
r = await scene({ mode: "assisted", kind: "carrier", steer: true, frames: 120, far: true });
check("Assisted: a man far from the play is swapped within half a second while steering", r.involuntary === 1 && r.kinds[0] === "rescue" && r.ran <= 30, JSON.stringify(r));
// 7. No ping-pong: after the near switch, keep steering; control stays with d for a second.
r = await scene({ mode: "assisted", kind: "loose", steer: true, frames: 75, keepGoing: true });
check("After a near switch control stays put (no ping-pong in the next second)", r.to === "d" && r.involuntary <= 1 && r.humanIsD, JSON.stringify(r));
// 8. Hands off while they have the ball: after a third of a second your man defends by himself
// (goal-side of the carrier); the arrows take him straight back.
const handsOff = (arrow) => page.evaluate((arrow) => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "manual"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0;
	const q = F.outfield(1)[3], mine = F.outfield(0), m = mine[2];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; }
	for (const p of F.outfield(1)) { if (p !== q) { p.x = FW - 60; p.y = 40 + 30 * F.outfield(1).indexOf(p); } }
	for (const p of mine) { if (p !== m) { p.x = 60; p.y = 40 + 30 * mine.indexOf(p); } }
	q.x = FW * 0.5; q.y = FH / 2; q.dir = Math.PI; m.x = q.x + 120; m.y = q.y + 60;
	F.ball.owner = q; F.ball.x = q.x - 18; F.ball.y = q.y; F.ball.z = 0; F.ball.vz = 0; F.ball.vx = F.ball.vy = 0;
	F.ctrl = F.players.indexOf(m); F.possTeam = 1;
	if (arrow) { F.key(arrow, true); }
	const x0 = m.x, y0 = m.y; let early = 0;
	// Three seconds (180 frames): he walks round the carrier a touch under jogging pace. 3edecd3 made every man calmer
	// (BASE_SPD 2.5 to 2.32, jog 0.94 to 0.92), and the 150 this was written for no longer got him round in time.
	for (let i = 0; i < 180; i++) {
		F.ball.owner = q; q.x = FW * 0.5; q.y = FH / 2; q.vx = q.vy = 0; F.ball.x = q.x - 18; F.ball.y = q.y;
		F.step(1);
		if (i === 14) { early = Math.hypot(m.x - x0, m.y - y0); }
	}
	if (arrow) { F.key(arrow, false); }
	return { early: Math.round(early), gs: Math.round(Math.hypot(m.x - (q.x - 20), m.y - q.y)), dx: Math.round(m.x - q.x), dy: Math.round(m.y - y0), human: F.human() === m };
}, arrow);
r = await handsOff(null);
check("Hands off while they have the ball: your man waits a moment, then goes goal-side of the carrier by himself", r.human && r.early < 6 && r.dx < 0 && r.gs < 40, JSON.stringify(r));
r = await handsOff("ArrowUp");
check("Hands off: an arrow held keeps him yours (he follows it, not the carrier)", r.human && r.dy < -100 && r.dx > 60, JSON.stringify(r));
// 9. A: a tap is decided on release (a challenge or a slide); a hold of 8 frames or more is the press, at any distance.
const tackleKey = (gap, holdFor, double = 0) => page.evaluate(async ([ gap, holdFor, double ]) => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	// The live loop stands still and play is open: between checks a foul or restart left from the last one
	// (more likely on a busy machine) would otherwise move the players back to a set piece mid-test.
	F.hold = true; for (let i = 0; i < 30; i++) { F.step(1); }   // a moment between checks first: two taps close together are a double tap (a slide)
	F.hold = true; F.state = "play"; F.calm();   // and nothing left over from it (a slide that fouled after it was measured)
	F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "manual"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0;
	const q = F.outfield(1)[3], mine = F.outfield(0), m = mine[2];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; }
	for (const p of F.outfield(1)) { if (p !== q) { p.x = FW - 60; p.y = 40 + 30 * F.outfield(1).indexOf(p); } }
	for (const p of mine) { if (p !== m) { p.x = 60; p.y = 40 + 30 * mine.indexOf(p); } }
	q.x = FW * 0.5; q.y = FH / 2; q.dir = Math.PI; m.x = q.x - gap; m.y = q.y; m.dir = 0;
	// Fresh legs: earlier checks play real match time, and a tank run dry (he jogs) or a tired man closes only about 60 of the 85-90.
	m.sta = 1; m.sprintFuel = 1; m.sprintOut = false; m.sprintAmt = 0;
	// Let go of A with the dice fixed high: a shoulder challenge is neither won (about one in three)
	// nor called a foul (about one in fifteen), so a check about when the tackle comes is never upset by what it leads to.
	const letGo = () => { const r = Math.random; Math.random = () => 0.99; try { F.release("KeyA"); } finally { Math.random = r; } };
	const pin = () => { F.ball.owner = q; q.x = FW * 0.5; q.y = FH / 2; q.vx = q.vy = 0; F.ball.x = q.x - 18; F.ball.y = q.y; F.ball.z = 0; F.ball.vz = 0; F.ball.vx = F.ball.vy = 0; };
	pin(); F.ctrl = F.players.indexOf(m); F.possTeam = 1;
	if (double) { F.press("KeyA"); for (let i = 0; i < 4; i++) { F.step(1); pin(); } letGo(); for (let i = 0; i < double; i++) { F.step(1); pin(); } if (double > 20) { for (const p of F.players) { p.lunge = 0; p.lungeCd = 0; } } }
	F.press("KeyA");
	let actedEarly = false, slid = false;
	for (let i = 0; i < holdFor; i++) { F.step(1); pin(); if (m.lungeCd > 0 || m.lunge > 0) { actedEarly = true; } }
	const closed = Math.round(gap - Math.hypot(m.x - q.x, m.y - q.y));
	letGo();
	const lunge0 = m.lunge;
	F.step(1);
	slid = lunge0 > 0 || m.lunge > 0;
	const state = F.state; F.hold = false;
	return { actedEarly, acted: m.lungeCd > 0, slid, closed, state };
}, [ gap, holdFor, double ]);
r = await tackleKey(30, 4);
check("A tapped alongside the carrier: a shoulder challenge when you let go, not before", !r.actedEarly && r.acted && !r.slid, JSON.stringify(r));
r = await tackleKey(70, 4);
check("A tapped from further out: a slide when you let go", !r.actedEarly && r.slid, JSON.stringify(r));
r = await tackleKey(70, 12);   // an ordinary key press (a fifth of a second) is still a tap
check("A pressed normally (about 0.2 s) from further out: still a slide", !r.actedEarly && r.slid, JSON.stringify(r));
r = await tackleKey(70, 30);
check("A held inside slide range: the press (he closes him down), no slide, and nothing on letting go", !r.actedEarly && !r.acted && r.closed > 15, JSON.stringify(r));
r = await tackleKey(300, 40);
check("A held from far away: the press", !r.actedEarly && !r.acted && r.closed > 52, JSON.stringify(r));
r = await tackleKey(30, 4, 6);   // A, let go, A again a tenth of a second later
check("A tapped twice quickly alongside the carrier: a slide on the second press (after the shoulder challenge)", r.actedEarly, JSON.stringify(r));
r = await tackleKey(30, 4, 40);   // two taps two-thirds of a second apart: two tackles, not a double tap
check("A tapped twice slowly alongside the carrier: two shoulder challenges, no slide", !r.actedEarly && r.acted && !r.slid, JSON.stringify(r));
check("no console errors in the switch checks", errs.length === 0, errs.join(" | "));

// 8. Sanity: a stretch of real play on auto-pilot runs clean (a goal right at the end plays out to the kick-off).
const sane = await page.evaluate(() => { const F = window.__ff; F.autoPilot = true; F.timeLeft = 1e9; F.freeze = 0; let sw = 0, last = F.ctrl; for (let i = 0; i < 3600; i++) { F.step(1); if (F.ctrl !== last) { sw++; last = F.ctrl; } } for (let i = 0; i < 1500 && F.state === "goal"; i++) { F.step(1); } F.autoPilot = false; return { sw, state: F.state, score: F.score }; });
check("a minute of play on auto-pilot runs without errors", errs.length === 0 && sane.state === "play", JSON.stringify(sane) + " " + errs.join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
