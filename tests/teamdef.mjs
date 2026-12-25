// Run: node tests/teamdef.mjs   Defending as a team (25a): the back line holds one depth and moves as one, slides
// across to the ball and stays narrow; nobody drops off behind it to play a man onside; the man beside a defender
// who has gone out covers him and the far full-back tucks in; men in the box are marked goal-side at a cross by
// markers watching the ball; a midfielder stands in the lane to their striker; a high press puts more men round
// the ball than a low block; and men caught upfield run back.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8873), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "top"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
await ctx.route(/fonts\.googleapis|fonts\.gstatic|zgo\.at|goatcounter|three\.module/, r => r.abort());
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000, waitUntil: "commit" }); await page.waitForSelector("#ovButton"); await page.click("#ovButton", { timeout: 120000 });
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 90000 });
// Helpers in the page. You (yellow, attacking right) have the ball, pinned where the drill wants it; the computer
// (red) defends its goal on the right. Distances come back in metres (the pitch is 105 m long), depth from red's goal.
await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, M = FW / 105;
	const T = window.T = { M, tac: [ "mid", "normal" ] };
	T.settle = () => { for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); } F.freeze = 0; F.timeLeft = 1e9; T.ctrlMid(); };
	T.depth = q => (FW - q.x) / M;
	T.reds = role => F.players.filter(q => q.team === 1 && q.role === role);
	// Hold the ball with your man at (fx, fy) of the pitch, and stand your other men where `where` puts them (or leave them).
	T.pin = (fx, fy, where) => {
		const c = F.players[F.ctrl];
		c.x = FW * fx; c.y = FH * fy; c.vx = c.vy = 0; c.kickCd = 5; c.gotAt = -1000;
		F.ball.owner = c; F.ball.x = c.x + 8; F.ball.y = c.y; F.ball.vx = F.ball.vy = 0; F.ball.z = 0; F.possTeam = 0;
		for (const q of F.players) { if (q.team === 1) { q.slideCd = 60; q.lungeCd = 60; } }   // nobody tackles the man standing still
		F.pressI[1] = T.tac[0]; F.setLine(1, T.tac[1]);   // red's instructions stay as the drill set them (the computer would change them by the score)
		if (where) { for (const q of F.players) { if (q.team === 0 && q !== c && q.role !== "gk") { const at = where(q); if (at) { q.x = at[0]; q.y = at[1]; q.vx = q.vy = 0; } } } }
	};
	// Run a pinned picture for `frames` clean frames (a foul or a stoppage starts the count again), calling each(f) after every one.
	T.hold = (fx, fy, frames, each, where) => {
		F.autoPilot = false; F.autoSwitchMode = "manual"; F.manualLock = 1e9;
		let clean = 0;
		for (let s = 0; s < frames * 6 && clean < frames; s++) {
			T.pin(typeof fx === "function" ? fx(clean) : fx, typeof fy === "function" ? fy(clean) : fy, where); F.step(1);
			if (F.setPiece || F.freeze > 0 || F.state !== "play") { clean = 0; T.broke = true; T.settle(); continue; }
			clean++; if (each) { each(clean); }
		}
		return clean >= frames;
	};
	T.line = () => { const d = T.reds("def"), xs = d.map(T.depth).sort((a, b) => a - b), ys = d.map(q => q.y / M).sort((a, b) => a - b); return { xs, spread: xs[xs.length - 1] - xs[0], rest: xs[xs.length - 2] - xs[0], lone: xs[1] - xs[0], width: ys[ys.length - 1] - ys[0], midY: ys.reduce((s, y) => s + y, 0) / ys.length - FH / 2 / M, med: (xs[1] + xs[xs.length - 2]) / 2 }; };
	// The drills place your strikers, so the ball is with a midfielder.
	T.ctrlMid = () => { const m = F.players.filter(q => q.team === 0 && q.role === "mid")[0]; F.ctrl = F.players.indexOf(m); };
	// Red's men who are in their places, not sent to the ball.
	T.inShape = role => T.reds(role).filter(q => q.job !== "press" && q.job !== "cover" && q.job !== "second");
	T.avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
	T.r1 = x => Math.round(x * 10) / 10;
});
const run = fn => page.evaluate(fn);

// 1. The ball held in midfield, in the middle: a flat, narrow back four with the midfield close in front of it.
const central = await run(() => {
	const F = window.__ff, T = window.T; T.settle();
	const sp = [], wd = [];
	T.hold(0.5, 0.5, 420, f => { if (f > 300) { const l = T.line(); sp.push(l.spread); wd.push(l.width); } });
	return { n: T.reds("def").length, spread: T.r1(T.avg(sp)), width: T.r1(T.avg(wd)), depth: T.r1(T.line().med) };
});
console.log("ball in the middle of midfield:", JSON.stringify(central));
// (Under 3 m: a centre-back with a striker on his shoulder stands half a stride deeper, and a full-back keeps a trace of
// his formation's stagger, so a line with men to pick up measured 2.5 to 2.9 m now and then, on main as well.)
check("the back line stands in a line (under 3 m between its deepest and its highest man)", central.spread < 3, `${central.spread} m`);
check("the back line is narrow with the ball in the middle (24 to 36 m across)", central.width >= 24 && central.width <= 36, `${central.width} m`);
// The midfield's own depth, in every formation red can play: red put into each shape in turn, your men level with the
// ball, so none of red's midfielders has a man to mark or a striker's lane to screen. (Those jobs put a midfielder
// where your man is, as close as 2 m in front of the line by design, and your men were wherever the last play left
// them: with them in the measure it read 8.6 to 14.4 m from one run to the next, the opponent's formation, picked
// from its style, moving it as much again.)
const gaps = await run(() => {
	const F = window.__ff, T = window.T, FW = F.FW, was = F.shapeOfTeam(1), out = {};
	// (A midfielder's slot is his line's depth plus 0.7 of his formation's stagger: a number ten ahead of the holding pair.
	// That is taken off, so the line reads the same whichever of them have gone to the ball.)
	T.stagger = q => (F.FW - q.bx - F.teamShapeInfo(1).base.mid) * 0.7 / T.M;
	const level = q => [ q.role === "def" ? FW * 0.3 : FW * 0.47, q.by ];
	for (const key of F.shapeKeys()) {
		if (!F.reshapeTest(1, key)) { continue; }
		T.settle();
		const gap = [], jobs = {};
		T.hold(0.5, 0.5, 540, f => {
			if (f <= 300) { return; }   // (five seconds to walk into the new shape first)
			const m = T.inShape("mid");
			for (const q of m) { jobs[q.job || "slot"] = 1; }
			if (m.length) { gap.push(T.avg(m.map(q => T.depth(q) - T.stagger(q))) - T.line().med); }
		}, level);
		out[key] = { gap: T.r1(T.avg(gap)), n: gap.length, jobs: Object.keys(jobs).join("/") };
	}
	F.reshapeTest(1, was); T.settle();
	return out;
});
console.log("the midfield in front of the back line, by red's formation:", JSON.stringify(gaps));
const shapes = Object.keys(gaps), off = shapes.filter(k => !(gaps[k].gap >= 9 && gaps[k].gap <= 16 && gaps[k].n >= 200));
check("the midfield (the men not sent to the ball) is 9 to 16 m in front of the back line, in every formation", shapes.length >= 5 && off.length === 0, shapes.map(k => `${k} ${gaps[k].gap} m`).join(", "));

// 2. The ball out by the touchline: the whole line slides across, and the far full-back comes in off his touchline.
const wide = await run(() => {
	const F = window.__ff, T = window.T, FH = F.FH; T.settle();
	const sp = [], mid = [], far = [];
	T.hold(0.52, 0.06, 420, f => { if (f > 300) { const l = T.line(), d = T.reds("def").sort((a, b) => b.y - a.y)[0]; sp.push(l.spread); mid.push(-l.midY); far.push((d.y - FH / 2) / T.M); } });
	return { spread: T.r1(T.avg(sp)), shift: T.r1(T.avg(mid)), far: T.r1(T.avg(far)) };
});
console.log("ball on the touchline:", JSON.stringify(wide));
check("the back line slides across to the ball's side (its middle 5 m or more off centre)", wide.shift >= 5, `${wide.shift} m`);
check("the far full-back is tucked in (within 12 m of the middle of the pitch; his touchline is 34 m out)", wide.far <= 12, `${wide.far} m`);
check("and it is still a line out there", wide.spread < 2.5, `${wide.spread} m`);

// 3. Stepping up and dropping: the ball is carried back to its own half and then forward again; the line follows,
// together (never more than 3.5 m between its men while it moves, leaving out a man who has gone to the ball).
const move = await run(() => {
	const T = window.T; T.settle();
	let worst = 0; const d = [];
	T.hold(0.5, 0.5, 200);
	d.push(T.line().med);
	T.hold(f => 0.5 - Math.min(f, 150) / 150 * 0.2, 0.5, 330, f => { if (f > 20) { worst = Math.max(worst, T.line().rest); } });
	d.push(T.line().med);
	T.hold(f => 0.3 + Math.min(f, 150) / 150 * 0.42, 0.5, 330, f => { if (f > 20) { worst = Math.max(worst, T.line().rest); } });
	d.push(T.line().med);
	return { depth: d.map(T.r1), worst: T.r1(worst) };
});
console.log("ball carried back, then forward:", JSON.stringify(move));
check("the line steps up when the ball goes back (2 m or more)", move.depth[1] - move.depth[0] >= 2, move.depth.join(" > "));
check("the line drops when the ball comes on (6 m or more)", move.depth[1] - move.depth[2] >= 6, move.depth.join(" > "));
check("it moves together (never 3.5 m between its men, the one on the ball apart)", move.worst < 3.5, `${move.worst} m`);

// 4. A striker standing five metres beyond the line: nobody drops off to mark him, so he stays offside.
const trap = await run(() => {
	const F = window.__ff, T = window.T, FW = F.FW, FH = F.FH; T.settle();
	const st = F.players.filter(q => q.team === 0 && q.role === "fwd");
	let lone = 0, off = 0, n = 0, base = 0;
	T.hold(0.5, 0.5, 240); base = T.line().med;
	const at = q => (q === st[0] ? [ FW - (base - 5) * T.M, FH * 0.42 ] : q === st[1] ? [ FW - (base + 1) * T.M, FH * 0.6 ] : null);
	T.hold(0.5, 0.5, 300, f => { if (f > 120) { const l = T.line(); n++; lone = Math.max(lone, l.lone); if (T.depth(st[0]) < l.xs[0] - 0.2) { off++; } } }, at);
	return { lone: T.r1(lone), off, n, base: T.r1(base), after: T.r1(T.line().med) };
});
console.log("a striker beyond the line:", JSON.stringify(trap));
check("no defender drops off behind the line to mark him (the deepest is within 2 m of the next)", trap.lone < 2, `${trap.lone} m`);
check("so he stays offside", trap.off === trap.n && trap.n > 100, `${trap.off} of ${trap.n} frames`);
check("and the line has not sunk back with him (within 2 m of where it stood)", Math.abs(trap.after - trap.base) < 2, `${trap.base} > ${trap.after}`);

// 5. Cover and balance: the ball taken at the full-back, wide in red's third, with red's midfield beaten (stood upfield). He goes out to it; the centre-back beside
// him comes across to cover, a little deeper; the far full-back tucks in.
const cover = await run(() => {
	const F = window.__ff, T = window.T, FW = F.FW, FH = F.FH; T.settle();
	const out = { n: 0, near: [], deeper: [], far: [], press: 0 };
	const beaten = () => { for (const q of F.players) { if (q.team === 1 && (q.role === "mid" || q.role === "fwd")) { q.x = FW * 0.35; q.y = q.by; q.vx = q.vy = 0; } } };
	T.hold(0.5, 0.12, 200);
	T.hold(f => 0.5 + Math.min(f, 160) / 160 * 0.22, 0.12, 330, f => {
		beaten();
		if (f < 240) { return; }
		const c = F.players[F.ctrl], d = T.reds("def").sort((a, b) => a.y - b.y), presser = d.slice().sort((a, b) => F.dist(a, c) - F.dist(b, c))[0];
		out.n++;
		if (F.dist(presser, c) < 6 * T.M) { out.press++; }
		const next = d.filter(q => q !== presser).sort((a, b) => F.dist(a, presser) - F.dist(b, presser))[0];
		out.near.push(F.dist(next, presser) / T.M); out.deeper.push(T.depth(presser) - T.depth(next));
		out.far.push((d[d.length - 1].y - FH / 2) / T.M);
	});
	return { n: out.n, press: out.press, near: T.r1(T.avg(out.near)), deeper: T.r1(T.avg(out.deeper)), far: T.r1(T.avg(out.far)) };
});
console.log("the ball taken at the full-back:", JSON.stringify(cover));
check("a defender goes out to the man on the ball", cover.press > cover.n * 0.7, `${cover.press} of ${cover.n} frames`);
check("the defender beside him covers: within 12 m, and goal-side of him", cover.near <= 12 && cover.deeper >= 0.5, `${cover.near} m away, ${cover.deeper} m deeper`);
check("the far full-back tucks in (within 9 m of the middle)", cover.far <= 9, `${cover.far} m`);

// 6. A cross coming: the ball wide by the box, three of yours in it. Each has a marker within 3.5 m, goal-side of
// him, and the markers are looking at the ball.
const cross = await run(() => {
	const F = window.__ff, T = window.T, FW = F.FW, FH = F.FH; T.settle();
	const mine = F.players.filter(q => q.team === 0 && q.role !== "gk" && q !== F.players[F.ctrl]).sort((a, b) => b.bx - a.bx).slice(0, 3);
	const spots = [ [ FW - 9 * T.M, FH / 2 - 5 * T.M ], [ FW - 11 * T.M, FH / 2 + 6 * T.M ], [ FW - 14 * T.M, FH / 2 ] ];
	const at = q => (mine.includes(q) ? spots[mine.indexOf(q)] : [ FW * 0.45, q.by ]);
	let marked = 0, goalSide = 0, faces = 0, n = 0;
	T.hold(0.6, 0.3, 240);   // (red back in its shape after the last drill)
	T.hold(0.9, 0.1, 360, f => {
		if (f < 260) { return; }
		for (const a of mine) {
			const m = F.players.filter(q => q.team === 1 && q.role !== "gk").sort((p, q) => F.dist(p, a) - F.dist(q, a))[0], d = F.dist(m, a) / T.M;
			n++; if (d < 3.5) { marked++; if (m.x > a.x - 4) { goalSide++; } if (Math.cos(m.dir - Math.atan2(F.ball.y - m.y, F.ball.x - m.x)) > 0.3) { faces++; } }
		}
	}, at);
	return { n, marked, goalSide, faces };
});
console.log("a cross coming:", JSON.stringify(cross));
check("the men in the box are marked (a marker within 3.5 m, 80% of the time)", cross.n > 100 && cross.marked >= cross.n * 0.8, `${cross.marked} of ${cross.n}`);
check("the markers are goal-side of them", cross.marked > 50 && cross.goalSide >= cross.marked * 0.9, `${cross.goalSide} of ${cross.marked}`);
check("and watching the ball", cross.marked > 50 && cross.faces >= cross.marked * 0.85, `${cross.faces} of ${cross.marked}`);

// 7. Screening: the ball in midfield, your striker between red's lines. A red midfielder stands in the lane to him.
const screen = await run(() => {
	const F = window.__ff, T = window.T, FW = F.FW, FH = F.FH; T.settle();
	const st = F.players.filter(q => q.team === 0 && q.role === "fwd")[0];
	let ok = 0, n = 0;
	for (const [ by, sy ] of [ [ 0.5, 0.5 ], [ 0.35, 0.55 ], [ 0.65, 0.42 ] ]) {
		let base = 0;
		T.hold(0.45, by, 200); base = T.line().med;
		const at = q => (q === st ? [ FW - (base + 5) * T.M, FH * sy ] : q.role === "fwd" ? [ FW * 0.4, q.by ] : null);   // (one striker up there, one lane to block)
		T.hold(0.45, by, 300, f => {
			if (f < 200) { return; }
			const c = F.players[F.ctrl], lx = st.x - c.x, ly = st.y - c.y, ld = Math.hypot(lx, ly);
			n++; if (T.reds("mid").some(q => { const px = q.x - c.x, py = q.y - c.y, along = (px * lx + py * ly) / ld, off = Math.abs(px * ly - py * lx) / ld; return along > 3 * T.M && along < ld && off < 2.5 * T.M; })) { ok++; }
		}, at);
	}
	return { ok, n };
});
console.log("the lane to the striker:", JSON.stringify(screen));
check("a midfielder stands in the lane from the ball to their striker (80% of the time)", screen.n > 100 && screen.ok >= screen.n * 0.8, `${screen.ok} of ${screen.n}`);

// 8. Pressing by tactic: the ball with your centre-back in your own half. A high press has more men round it, higher up, than a low block.
const pressAt = pr => page.evaluate(pr => {
	const F = window.__ff, T = window.T; T.settle();
	const near = [], up = [];
	T.tac = [ pr, pr === "high" ? "high" : "deep" ];
	T.hold(0.3, 0.4, 360, f => { if (f > 240) { const c = F.players[F.ctrl]; near.push(F.players.filter(q => q.team === 1 && q.role !== "gk" && F.dist(q, c) < 20 * T.M).length); up.push(T.avg(F.players.filter(q => q.team === 1 && q.role !== "gk").map(T.depth))); } });
	T.tac = [ "mid", "normal" ];
	return { near: T.r1(T.avg(near)), up: T.r1(T.avg(up)) };
}, pr);
const hi = await pressAt("high"), lo = await pressAt("low");
console.log("high press:", JSON.stringify(hi), "low block:", JSON.stringify(lo));
check("a high press puts more men round the ball than a low block", hi.near >= lo.near + 1, `${hi.near} against ${lo.near} within 20 m`);
check("and the whole side stands higher (10 m or more)", hi.up >= lo.up + 10, `${hi.up} m against ${lo.up} m from its goal`);

// 9. Recovery runs: red's back four and midfield caught twenty metres upfield of the ball as you break. They run back, hard.
const recover = await run(() => {
	const F = window.__ff, T = window.T, FW = F.FW; T.settle();
	const men = F.players.filter(q => q.team === 1 && (q.role === "def" || q.role === "mid"));
	let sp = [];
	for (let k = 0; k < 5; k++) {   // (a foul in the middle of it spoils the picture: set it up again)
		T.hold(0.5, 0.5, 120);
		for (const q of men) { q.x = FW * 0.5 - 20 * T.M - (q.role === "mid" ? 6 * T.M : 0); q.vx = q.vy = 0; q.tx = undefined; q.reactAt = 0; }
		sp = []; T.broke = false;
		T.hold(0.52, 0.5, 90, f => { if (f > 50) { for (const q of men) { if (q.job !== "press" && q.job !== "cover" && q.job !== "second") { sp.push(q.vx); } } } });
		if (!T.broke) { break; }
	}
	return { speed: T.r1(T.avg(sp) * 60 / T.M), n: men.length };
});
console.log("caught upfield:", JSON.stringify(recover));
check("men caught upfield sprint back (6.5 m/s or more towards their goal)", recover.speed >= 6.5, `${recover.speed} m/s`);

check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
