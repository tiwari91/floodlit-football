// Run: node tests/switchmove.mjs   Switching, part three: how the men move across a switch (27 takeOver, carryOn, handBack).
//  - The man you are given keeps his pace running on the way he was going, and turns into the arrows over a quarter
//    of a second rather than in two frames.
//  - Given a man on the move with nothing held, he does not stop dead: against their ball he defends by himself at
//    once, to a loose ball he runs at it, with a team-mate on the ball he goes on to his place.
//  - The man you leave goes back to the computer from his own run: no jolt in his speed, no snap round.
// FF_SWITCH_MEASURE=1 also prints the numbers behind each check.
import { launch, serve, tally, hostNoise } from "./_env.mjs";
const server = serve(8812), URL = server.url;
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
const MEASURE = !!process.env.FF_SWITCH_MEASURE;

// One scene: your man a (held running right for a second) and a team-mate b, a computer man running at speed v0
// along angle ang. Then control moves to b with `hold` held (an arrow, two, or none) and both are followed for 40 frames.
// ball: "theirs" (their man on it, ahead of b), "loose" (rolling slowly away up the pitch from b), "ours" (a team-mate on it).
const scene = (o) => page.evaluate((o) => {
	const F = window.__ff, FW = F.FW, FH = F.FH, ARROWS = [ "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" ];
	const keys = ks => { for (const k of ARROWS) { F.key(k, ks.includes(k)); } };
	const rnd0 = Math.random; let s = 12345; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "manual"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 9999;
	const mine = F.outfield(0), them = F.outfield(1), a = mine[2], b = mine[5], c = mine[7], q = them[3];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; p.sta = 1; p.sprintFuel = 1; p.sprintOut = false; p.reactAt = 0; }
	them.forEach((p, i) => { if (p !== q) { p.x = FW - 80; p.y = 60 + 40 * i; } });
	mine.forEach((p, i) => { if (![ a, b, c ].includes(p)) { p.x = 80; p.y = 60 + 40 * i; } });
	a.x = FW * 0.3; a.y = FH * 0.3; b.x = FW * 0.45; b.y = FH * 0.6; c.x = FW * 0.4; c.y = FH * 0.25;
	q.x = FW * 0.7; q.y = FH * 0.55;
	const pin = () => {
		if (o.ball === "theirs") { F.ball.owner = q; q.vx = q.vy = 0; q.x = FW * 0.7; q.y = FH * 0.55; F.ball.x = q.x - 18; F.ball.y = q.y; F.ball.z = 0; F.possTeam = 1; }
		else if (o.ball === "ours") { F.ball.owner = c; c.think = 999; c.vx = c.vy = 0; c.x = FW * 0.4; c.y = FH * 0.25; F.ball.x = c.x + 18; F.ball.y = c.y; F.ball.z = 0; F.possTeam = 0; }
	};
	if (o.ball === "loose") { F.ball.owner = null; F.ball.x = FW * 0.62; F.ball.y = FH * 0.7; F.ball.z = 0; F.ball.vz = 0; F.ball.vx = 1.2; F.ball.vy = 0; F.possTeam = 0; F.ball.lastBy = mine[0]; }
	pin();
	// A second of a run under your arrows (and b doing his job meanwhile).
	F.ctrl = F.players.indexOf(a);
	for (let i = 0; i < 60; i++) { keys(o.aKeys || [ "ArrowRight" ]); pin(); if (o.ball === "loose") { F.ball.vx = 1.2; F.ball.vy = 0; F.ball.x = FW * 0.62; F.ball.y = FH * 0.7; } b.x = FW * 0.45; b.y = FH * 0.6; b.vx = Math.cos(o.ang) * o.v0; b.vy = Math.sin(o.ang) * o.v0; b.dir = o.ang; F.step(1); }
	const a0 = { vx: a.vx, vy: a.vy, dir: a.dir }, b0 = { vx: b.vx, vy: b.vy, dir: b.dir };
	// The switch.
	F.ctrl = F.players.indexOf(b);
	const A = [ a0 ], B = [ b0 ];
	for (let i = 0; i < 40; i++) {
		keys(o.hold);
		pin();
		F.step(1);
		A.push({ vx: a.vx, vy: a.vy, dir: a.dir, x: a.x, y: a.y }); B.push({ vx: b.vx, vy: b.vy, dir: b.dir, x: b.x, y: b.y });
	}
	keys([]);
	F.hold = false; Math.random = rnd0;
	const sp = v => Math.hypot(v.vx, v.vy), ang = d => Math.abs(Math.atan2(Math.sin(d), Math.cos(d))), hd = v => Math.atan2(v.vy, v.vx);
	const stat = (S, n) => {
		let dv = 0, dd = 0;
		for (let i = 1; i <= n; i++) { dv = Math.max(dv, Math.hypot(S[i].vx - S[i - 1].vx, S[i].vy - S[i - 1].vy)); dd = Math.max(dd, ang(S[i].dir - S[i - 1].dir)); }
		return { v0: +sp(S[0]).toFixed(2), minV: +Math.min(...S.slice(1, n + 1).map(sp)).toFixed(2), maxDv: +dv.toFixed(3), maxDdir: +dd.toFixed(3), turn5: +ang(hd(S[5]) - hd(S[0])).toFixed(2) };
	};
	const target = o.ball === "theirs" ? { x: q.x - 40, y: q.y } : o.ball === "loose" ? { x: F.ball.x, y: F.ball.y } : null;
	return { b: stat(B, o.n || 15), a: stat(A, 15), bMoved: Math.round(Math.hypot(B[30].x - B[1].x, B[30].y - B[1].y)), bSpeed30: +sp(B[30]).toFixed(2), bCloser: target ? Math.round(Math.hypot(B[1].x - target.x, B[1].y - target.y) - Math.hypot(B[30].x - target.x, B[30].y - target.y)) : null, human: F.human() === b };
}, o);
const say = (name, r) => { if (MEASURE) { console.log("MEASURE", name, JSON.stringify(r)); } };
let r;
// 1. Running on: b sprinting right (2.6 a frame, over your jog), right held. He keeps his pace for the first strides.
r = await scene({ ball: "theirs", v0: 2.6, ang: 0, hold: [ "ArrowRight" ] }); say("run on", r);
check("given a man sprinting, the arrow held his way: he keeps his pace and eases down (no sudden shorter stride)", r.human && r.b.minV >= 0.88 * r.b.v0 && r.b.maxDv < 0.2, JSON.stringify(r.b));
// 2. Turning: b running right, up held. His body comes round over several frames, not two.
r = await scene({ ball: "theirs", v0: 2.2, ang: 0, hold: [ "ArrowUp" ] }); say("turn", r);
check("given a man running right with up held: he turns into it over a quarter of a second (no more than 0.32 rad a frame)", r.human && r.b.maxDdir <= 0.32 && r.b.turn5 > 0.3, JSON.stringify(r.b));
// 3. Nothing held, their ball: he goes on defending at once, never stopping on the spot.
r = await scene({ ball: "theirs", v0: 2.2, ang: 0, hold: [], n: 30 }); say("none theirs", r);
check("given a man on the move with nothing held, their ball: he does not pull up but goes to the carrier by himself", r.human && r.b.minV > 0.8 && r.bCloser > 40, JSON.stringify({ ...r.b, closer: r.bCloser }));
// 4. Nothing held, a loose ball: he runs on at it.
r = await scene({ ball: "loose", v0: 2.2, ang: 0.4, hold: [], n: 30 }); say("none loose", r);
check("given a man on the move with nothing held, a loose ball: he keeps running at it", r.human && r.b.minV > 0.8 && r.bCloser > 40, JSON.stringify({ ...r.b, closer: r.bCloser }));
// 5. Nothing held, a team-mate on the ball: he carries on to his place (moving, not planted).
r = await scene({ ball: "ours", v0: 2.2, ang: Math.PI * 0.75, hold: [], n: 20 }); say("none ours", r);
check("given a man on the move with nothing held, a team-mate on the ball: he goes on with his job (still moving)", r.human && r.b.minV > 0.5 && r.bMoved > 20, JSON.stringify({ ...r.b, moved: r.bMoved }));
// 6. The man you leave: a sprint away from his place under your arrows, then handed back. He eases out of it.
// (A guard more than a fix: before handBack he usually eased out too; what it changes is a man handed back with the
// computer's last idea for him seconds old, which a short scene seldom shows.)
r = await scene({ ball: "theirs", v0: 2.2, ang: 0, hold: [ "ArrowRight" ], aKeys: [ "ArrowLeft", "ArrowUp" ] }); say("hand back", r);
check("the man you leave goes back to the computer smoothly: no jolt in his speed (under 0.2 a frame) and no snap round", r.a.maxDv < 0.2 && r.a.maxDdir < 0.25 && r.a.minV > 0.35 * r.a.v0, JSON.stringify(r.a));
check("no console errors", errs.length === 0, errs.join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
