// Run: node tests/crosses.mjs   Crosses and the keeper (src/game/30a): the keeper comes for a cross he can reach first
// and stays on his line for one he cannot, or one dropping into a crowd; the attackers attack a cross at different
// zones (near post, far post, the spot) and get into the box before it is struck; with the ball in his hands the
// keeper rolls or throws it to a free man near him, or walks it out and kicks it long when nobody is free; a parry
// goes away from goal and out to the side; a punch and a defensive header go high and wide.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8861), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.route(/three\.module|fonts\.g|zgo\.at/, r => r.abort("failed"));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const r = await page.evaluate(() => {
	const F = window.__ff, B = F.ball, FW = F.FW, FH = F.FH;
	const settle = () => { for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); } F.freeze = 0; };
	F.hold = true; settle(); F.timeLeft = 1e9; F.autoPilot = true; F.autoSwitchMode = "manual"; F.manualLock = 1e9;
	const g = F.attackX(0), s = g === FW ? -1 : 1, P = (dx, dy) => [ g + s * dx, FH / 2 + dy ], fromGoal = q => Math.abs(q.x - g);
	const gk = F.players.find(q => q.role === "gk" && q.team === 1), gk0 = F.players.find(q => q.role === "gk" && q.team === 0);
	const A0 = F.outfield(0), D1 = F.outfield(1);
	const byRole = a => a.slice().sort((x, y) => [ "fwd", "mid", "def" ].indexOf(x.role) - [ "fwd", "mid", "def" ].indexOf(y.role));
	const still = q => Object.assign(q, { vx: 0, vy: 0, kickCd: 0, slideAI: 0, slideCd: 600, lunge: 0, lungeCd: 0, plant: 0, missT: 0, upT: 0, fall: 0, jump: 0, dive: 0, diveCd: 0, hold: 0, holdFor: 0, gkPlan: null, run: null, reactAt: 0, crossCall: null });
	const put = (q, [ x, y ]) => { still(q); q.x = x; q.y = y; q.tx = x; q.ty = y; };
	// Everyone well up the pitch, the keepers in their goals, the ball with `carrier` (or nobody).
	const fresh = () => {
		settle(); F.calm();
		F.players.forEach((q, i) => put(q, P(820 + (i % 4) * 50, -300 + (i * 53) % 600)));
		put(gk, P(18, 0)); put(gk0, [ FW - g - s * 18, FH / 2 ]);
		F.offside.team = -1; F.offside.set = new Set();
	};
	const carrier = A0.find(q => q.role === "mid"), fw = byRole(A0.filter(q => q !== carrier));
	const cross = (from, to, hang = 1) => {
		put(carrier, from); B.owner = null; B.x = carrier.x; B.y = carrier.y + 10; B.z = 0; B.vz = 0; F.lastTouch = 0;
		F.offside.team = -1; F.offside.set = new Set();
		F.loftTo(carrier, to[0], to[1], 0, hang);
	};
	const out = {};
	// 1. A whipped cross to the far post he cannot get to before it drops: he stays on his line.
	fresh(); cross(P(110, -330), P(55, 95), 0.6);
	for (let i = 0; i < 14; i++) { F.step(1); }
	out.far = { go: !!(gk.crossCall && gk.crossCall.go), off: Math.round(fromGoal(gk) - 18), cross: !!B.cross };
	// 2. A cross into the six-yard box with nobody near: he comes and takes it (a catch or a punch).
	fresh(); const c0 = F.tally.claims[1] + F.tally.punches[1], x0 = fromGoal(gk);
	cross(P(110, -330), P(40, 15));
	let came = 0;
	for (let i = 0; i < 80 && F.tally.claims[1] + F.tally.punches[1] === c0; i++) { F.step(1); came = Math.max(came, Math.hypot(gk.x - P(18, 0)[0], gk.y - FH / 2)); }
	out.six = { got: F.tally.claims[1] + F.tally.punches[1] - c0, came: Math.round(came), x0: Math.round(x0), call: gk.crossCall ? gk.crossCall.go : null };
	// 3. A cross to the penalty spot into a crowd: he stays.
	fresh();
	[ P(105, -20), P(112, 25), P(95, 40), P(125, 5) ].forEach((p, i) => put(fw[i], p));
	[ P(100, 5), P(110, -35), P(90, 20), P(120, 45) ].forEach((p, i) => put(D1[i], p));
	cross(P(110, -330), P(108, 8));
	for (let i = 0; i < 12; i++) { F.step(1); }
	out.crowd = { go: !!(gk.crossCall && gk.crossCall.go), off: Math.round(fromGoal(gk) - 18) };
	// 4. The runs: a cross in the air from the left, three forwards round the edge of the box. They go for different
	// zones (the drop, the near post, the far post or the spot), and each is moving toward his.
	fresh();
	[ P(200, -60), P(210, 30), P(190, 110) ].forEach((p, i) => put(fw[i], p));
	[ P(120, -40), P(130, 30), P(125, 90) ].forEach((p, i) => put(D1[i], p));
	cross(P(110, -330), P(70, 98));
	for (let i = 0; i < 8; i++) { F.step(1); }
	const men = F.crossMen(), tg = fw.slice(0, 3).filter(q => men.has(q)).map(q => ({ q, t: men.get(q) }));
	let spread = 0; for (const a of tg) { for (const b of tg) { spread = Math.max(spread, Math.hypot(a.t[0] - b.t[0], a.t[1] - b.t[1])); } }
	out.runs = { n: tg.length, spread: Math.round(spread), toward: tg.filter(({ q, t }) => (t[0] - q.x) * q.vx + (t[1] - q.y) * q.vy > 0 || Math.hypot(t[0] - q.x, t[1] - q.y) < 12).length, defs: D1.slice(0, 3).filter(q => men.has(q)).length };
	// 5. Before it is struck: a wide man on the ball by their byline; the forwards hanging back on the edge get into
	// the box, onside, to their spots.
	fresh();
	[ P(330, -80), P(345, 40), P(300, 130) ].forEach((p, i) => put(fw[i], p));
	[ P(150, -70), P(160, 0), P(150, 70), P(200, 130) ].forEach((p, i) => put(D1[i], p));
	put(carrier, P(150, -330)); const cpos = [ carrier.x, carrier.y ];
	const d0 = fw.slice(0, 3).map(fromGoal);
	let offs = 0;
	for (let i = 0; i < 50; i++) {
		B.owner = carrier; carrier.x = cpos[0]; carrier.y = cpos[1]; carrier.vx = carrier.vy = 0; carrier.think = 99; F.possTeam = 0;
		F.step(1);
		const line = Math.min(...D1.slice(0, 2).map(fromGoal));
		offs += fw.slice(0, 3).filter(q => fromGoal(q) < line - 4).length;
	}
	out.pre = { gained: fw.slice(0, 3).map((q, i) => Math.round(d0[i] - fromGoal(q))), offs };
	// 6. The keeper with the ball, a free man near him and a far one freer still: rolled or thrown to the near one, soon.
	fresh();
	const near = D1[0], far = D1[1];
	put(near, P(170, 150)); put(far, P(760, -200));
	F.gainBallTest(gk);
	let rel6 = -1;
	for (let i = 0; i < 200 && rel6 < 0; i++) { F.step(1); if (B.owner !== gk) { rel6 = i; } }
	const ang = Math.atan2(B.vy, B.vx), toNear = Math.atan2(near.y - gk.y, near.x - gk.x);
	out.short = { at: rel6, kind: F.tally.gkOut ? Object.keys(F.tally.gkOut).join(",") : "", dir: +Math.abs(Math.atan2(Math.sin(ang - toNear), Math.cos(ang - toNear))).toFixed(2), z: Math.round(B.vz * 10) / 10, intended: B.intended === near };
	// 7. Nobody free (a man of theirs on every one of his): he walks it out to the edge of his area and kicks it long.
	fresh(); F.tally.gkOut = {};
	const opp = A0.slice();
	D1.forEach((q, i) => { put(q, P(220 + (i % 5) * 120, -260 + i * 52)); put(opp[i], [ q.x + 10, q.y + 8 ]); });
	F.gainBallTest(gk);
	const gx0 = fromGoal(gk); let walked = 0, rel7 = -1;
	for (let i = 0; i < 260 && rel7 < 0; i++) { D1.forEach((q, j) => { opp[j].x = q.x + 10; opp[j].y = q.y + 8; }); F.step(1); walked = Math.max(walked, fromGoal(gk) - gx0); if (B.owner !== gk) { rel7 = i; } }
	out.long = { at: rel7, walked: Math.round(walked), kinds: Object.keys(F.tally.gkOut || {}).join(","), vz: +B.vz.toFixed(1), land: Math.round(Math.abs(B.landX - g)) };
	// 8. Parries: pushed away from goal and out to the side the ball was on.
	fresh();
	let wide = 0, away = 0;
	for (let i = 0; i < 200; i++) {
		B.owner = null; B.x = gk.x + s * 6; B.y = FH / 2 + 35; B.z = 20; B.vx = -s * 12; B.vy = 0.5; B.vz = 0;
		F.spill(gk, "Parried");
		if (B.vy > 0) { wide++; }
		if (B.vx * s > 0) { away++; }
	}
	out.parry = { wide, away };
	// 9. A punch and a defensive header: away from goal, out wide and high.
	fresh();
	const pk = [], cl = [];
	for (let i = 0; i < 40; i++) {
		B.owner = null; B.x = gk.x + s * 10; B.y = FH / 2 - 20; B.z = 45; B.vx = 0; B.vy = 8; B.vz = -1; F.lastTouch = 0;
		F.punchClear(gk);
		pk.push({ away: B.vx * s > 0, wide: Math.abs(B.landY - FH / 2) > (F.GOAL_B - F.GOAL_T) / 2, apex: B.z + B.vz * B.vz / (2 * F.GRAV) });
		const d = D1[0]; put(d, P(60, 30)); B.x = d.x; B.y = d.y; B.z = 40; B.vx = s * -8; B.vy = 2; B.vz = -2; F.lastTouch = 0;
		F.clearance(d, false);
		cl.push({ apex: B.vz * B.vz / (2 * F.GRAV), wide: Math.abs(B.landY - FH / 2) > (F.GOAL_B - F.GOAL_T) / 2 });
	}
	const mean = a => a.reduce((t, v) => t + v, 0) / a.length;
	out.punch = { away: pk.filter(p => p.away).length, wide: pk.filter(p => p.wide).length, apex: Math.round(mean(pk.map(p => p.apex))) };
	out.clear = { wide: cl.filter(c => c.wide).length, apex: Math.round(mean(cl.map(c => c.apex))) };
	// 10. Catch or punch: a keeper who called it with a clear run holds most; into traffic he means to punch.
	fresh();
	put(gk, P(40, 10)); B.owner = null; B.x = gk.x; B.y = gk.y; B.z = 40; B.vz = -1; B.vx = 6; B.vy = 0; B.kickedAt = F.frame;
	gk.crossCall = { key: B.kickedAt, go: true, punch: false };
	const clean = F.claimOdds(gk).hold;
	[ P(45, 18), P(36, -8), P(48, 0) ].forEach((p, i) => put(fw[i], p));
	gk.crossCall = { key: B.kickedAt, go: true, punch: true };
	const busy = F.claimOdds(gk);
	out.odds = { clean: +clean.toFixed(2), busy: +busy.hold.toFixed(2), punch: +(busy.punch - busy.hold).toFixed(2) };
	F.hold = false;
	return out;
});
console.log(JSON.stringify(r));
check("a cross to the far post he cannot reach: he stays on his line", !r.far.go && r.far.off < 25 && r.far.cross, JSON.stringify(r.far));
check("a cross into his six-yard box with nobody near: he comes and takes it", r.six.got === 1 && r.six.came > 15 && r.six.call === true, JSON.stringify(r.six));
check("a cross to the spot into a crowd: he stays", !r.crowd.go && r.crowd.off < 25, JSON.stringify(r.crowd));
check("a cross in the air: three attackers go for it, at different zones (spread over 80)", r.runs.n === 3 && r.runs.spread > 80, JSON.stringify(r.runs));
check("each runner is on his way to his zone, and defenders go with them", r.runs.toward === r.runs.n && r.runs.defs >= 2, JSON.stringify(r.runs));
check("before the cross, the forwards on the edge get into the box (each 40 or more nearer goal)", r.pre.gained.every(v => v >= 40), JSON.stringify(r.pre));
check("before the cross, the forwards stay onside", r.pre.offs === 0, JSON.stringify(r.pre));
check("a free man near the keeper: rolled or thrown to him within two seconds", r.short.at > 30 && r.short.at < 110 && /roll|throw/.test(r.short.kind) && r.short.dir < 0.35, JSON.stringify(r.short));
check("nobody free: he walks it out (40 or more) and kicks it long", r.long.walked >= 40 && /punt|drop/.test(r.long.kinds) && r.long.vz > 2 && r.long.land > 600, JSON.stringify(r.long));
check("a parry goes away from goal, and out to the side the ball was on (most of them)", r.parry.away === 200 && r.parry.wide >= 160, JSON.stringify(r.parry));
check("a punch goes away from goal, wide of the goal and high", r.punch.away === 40 && r.punch.wide >= 36 && r.punch.apex > 50, JSON.stringify(r.punch));
check("a defensive header goes high (rises 32 or more on average) and wide", r.clear.apex >= 32 && r.clear.wide >= 34, JSON.stringify(r.clear));
check("a keeper who called it with a clear run holds most; into traffic he punches", r.odds.clean > 0.6 && r.odds.busy < 0.3 && r.odds.punch > 0.4, JSON.stringify(r.odds));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
