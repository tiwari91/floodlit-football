// Run: node tests/play2.mjs   Gameplay gaps closed in round two (each checked through the page as it plays):
//  0. A slide tackle always ends on time and he gets up: tapping A over and over does not chain slides, and nothing
//     (a pass meant for him, a trick that sells him, a switch, a restart) leaves him dragged along in the slide pose.
//  1. A press on the walk to the ball before your throw-in or goal kick is kept and taken when the taker is ready;
//     the hints show greyed meanwhile, with the time left. At your goal kick S or Q tells your keeper short or long.
//  2. 3D close camera: after a long ball or a through ball your new man is never off the picture (the framing is
//     set at the kick, not caught up with afterwards).
//  3. Play to the score: in the last quarter-hour the computer's side that leads keeps it (safer passes, a deeper
//     line) and the side that trails pushes up and goes forward; its keeper goes up for a last-minute corner.
//  4. Crosses: defenders attack the ball and the keeper comes for a catchable one.
// FF_P2_MEASURE=1 prints the numbers behind each check.
import { launch, serve, tally, kickedOff, sleep, hostNoise } from "./_env.mjs";
const server = serve(8877), browser = await launch();
const URL = process.env.FF_PAGE ? server.url.replace("index.html", process.env.FF_PAGE) : server.url;   // (FF_PAGE=tests/out/old.html: an older build, for the numbers before)
process.on("exit", () => server.stop());
const { check, done } = tally();
const errs = [];
const MEASURE = !!process.env.FF_P2_MEASURE;
const ONLY = process.env.FF_P2_ONLY ? process.env.FF_P2_ONLY.split(",") : null, want = k => !ONLY || ONLY.includes(k);   // (FF_P2_ONLY=0,2: only those parts)
const say = (name, r) => { if (MEASURE) { console.log("MEASURE", name, JSON.stringify(r)); } };

async function match ({ w = 1280, h = 800, cam = "tv" } = {}) {
	const ctx = await browser.newContext({ viewport: { width: w, height: h } });
	await ctx.addInitScript(c => { try { localStorage.setItem("ff-cam2", c); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach", "1"); localStorage.setItem("ff-played", "9"); } catch (e) { /* none */ } }, cam);
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text())) { errs.push(m.text().slice(0, 200)); } });
	await page.goto(URL, { timeout: 90000 });
	await page.waitForSelector("#ovButton"); await page.click("#ovButton");
	await kickedOff(page, { need3D: cam === "3d" });
	return { ctx, page };
}

// ---------- 0. slide tackles always end (the owner: "he stays in the slide and keeps dragging along") ----------
if (want("0")) {
	const { ctx, page } = await match();
	// Your defender 60 behind their forward on the ball; a recorder of your man's slide (frames in a row with lunge > 0,
	// and on the grass at all: sliding or getting up), slides started, and frames drawn sliding while moving.
	const setup = async (gap = 60) => {
		await page.evaluate(() => window.__ff.calm());
		await page.waitForFunction(() => { const F = window.__ff; return F.state === "play" && F.freeze <= 0 && !F.setPiece; }, null, { timeout: 15000 }).catch(() => {});
		return page.evaluate(gap => {
		const F = window.__ff; F.calm(); F.autoSwitchMode = "manual";   // (no auto switch takes him away before he slides)
		const me = F.players.find(p => p.team === 0 && p.role === "def"), o = F.players.find(p => p.team === 1 && p.role === "fwd");
		o.x = F.FW * 0.4; o.y = F.FH * 0.5; F.gainBallTest(o); me.x = o.x - gap; me.y = o.y + 20; F.ctrl = F.players.indexOf(me); me.lungeCd = 0; me.upT = 0;
		const R = window.__rec = { run: 0, maxRun: 0, down: 0, maxDown: 0, slides: 0, prev: false, man: me };
		const f = () => { const h = R.man, l = h.lunge > 0; R.run = l ? R.run + 1 : 0; R.maxRun = Math.max(R.maxRun, R.run); if (l && !R.prev) { R.slides++; } R.prev = l;
			R.down = l || h.upT > 0 ? R.down + 1 : 0; R.maxDown = Math.max(R.maxDown, R.down); if (!R.stop) { requestAnimationFrame(f); } };
		requestAnimationFrame(f);
	}, gap);
	};
	// Slide with X, well short of their man (so no tackle or foul ends it early); played again (up to three times) if the
	// slide did not start (a stoppage got in the way)
	const slideNow = async () => { for (let k = 0; k < 3; k++) { await setup(170); await sleep(200); await page.keyboard.press("KeyX"); await sleep(30); const st = await page.evaluate(() => { const F = window.__ff, h = window.__rec.man; return { lunge: h.lunge, cd: h.lungeCd, upT: h.upT, fz: F.freeze, fk: F.freezeKind, state: F.state, own: F.ball.owner === h, ctrl: F.players[F.ctrl] === h, rcv: F.receiver === h, sp: F.setPieceKind }; }); if (st.lunge > 0) { return true; } if (process.env.FF_DEBUG) { console.log("no slide", JSON.stringify(st)); } await page.evaluate(() => { window.__rec.stop = true; }); } return false; };
	const rec = () => page.evaluate(() => { const R = window.__rec; R.stop = true; return { maxRun: R.maxRun, maxDown: R.maxDown, slides: R.slides, lunge: R.man.lunge }; });
	const out = {};
	// Tapping A over and over for two seconds
	await setup();
	for (let i = 0; i < 28; i++) { await page.keyboard.press("KeyA"); await sleep(70); }
	await sleep(600); out.mash = await rec();
	// A slide, then a pass is meant for him mid-slide
	await slideNow();
	await page.evaluate(() => { const F = window.__ff, h = F.players[F.ctrl]; F.ball.owner = null; F.ball.x = h.x + 200; F.ball.y = h.y; F.ball.z = 0; F.ball.vx = -3; F.ball.vy = 0; F.ball.intended = h; });
	await sleep(1400); out.intended = await rec();
	// A slide, then sold by a trick mid-slide
	await slideNow();
	await page.evaluate(() => { const F = window.__ff, h = F.players[F.ctrl]; h.sold = 16; h.soldY = 0.7; });
	await sleep(900); out.sold = await rec();
	// A computer man's slide, then a pass meant for him: the slide ends on time
	out.ai = await page.evaluate(async () => {
		const F = window.__ff; F.calm();
		const q = F.players.find(p => p.team === 1 && p.role === "mid"); q.x = F.FW * 0.5; q.y = F.FH * 0.3; q.slideAI = 12; q.slideCd = 120;
		F.ball.owner = null; F.ball.x = q.x - 220; F.ball.y = q.y; F.ball.z = 0; F.ball.vx = 3; F.ball.vy = 0; F.ball.intended = q;
		let n = 0; while (q.slideAI > 0 && n < 120) { await new Promise(r => requestAnimationFrame(r)); n++; }
		return { frames: n };
	});
	// Switching away mid-slide (Tab): the man you left is up, not left lying in the slide
	await slideNow();
	const left = await page.evaluate(() => window.__ff.ctrl);
	await page.keyboard.press("Tab"); await sleep(400);
	out.switched = await page.evaluate(l => { const F = window.__ff, p = F.players[l]; window.__rec.stop = true; return { moved: F.ctrl !== l, lunge: p.lunge, upT: p.upT }; }, left);
	// A throw-in given while he slides: the slide is over at the restart
	await slideNow();
	out.restart = await page.evaluate(() => { const F = window.__ff, h = F.players[F.ctrl], was = h.lunge; F.throwTest(1, F.FW * 0.5, true); window.__rec.stop = true; return { was, lunge: h.lunge, any: F.players.filter(p => p.lunge > 0 || p.slideAI > 0).length }; });
	await page.evaluate(() => { window.__ff.calm(); window.__ff.autoSwitchMode = "assisted"; });
	say("slides", out);
	check("0. slide: tapping A over and over does not chain slides (at most 3 in 2 s, one every 45 frames; before: 6)", out.mash.slides >= 1 && out.mash.slides <= 3, JSON.stringify(out.mash));
	check("0. slide: every slide ends on time (14 frames) and he is up within half a second", out.mash.maxRun <= 15 && out.mash.maxDown <= 30, JSON.stringify(out.mash));
	check("0. slide: a pass meant for him mid-slide does not leave him sliding along (before: 82 frames)", out.intended.slides === 1 && out.intended.maxRun <= 15 && out.intended.lunge === 0, JSON.stringify(out.intended));
	check("0. slide: sold by a trick mid-slide, the slide still ends on time (before: 29 frames)", out.sold.slides === 1 && out.sold.maxRun <= 15, JSON.stringify(out.sold));
	check("0. slide: a computer man's slide ends on time with a pass meant for him", out.ai.frames <= 14, JSON.stringify(out.ai));
	check("0. slide: switching away mid-slide leaves no one in the slide", out.switched.moved && out.switched.lunge === 0, JSON.stringify(out.switched));
	check("0. slide: a restart given mid-slide ends it", out.restart.was > 0 && out.restart.lunge === 0 && out.restart.any === 0, JSON.stringify(out.restart));
	await ctx.close();
}

// ---------- 1. presses on the walk-up ----------
if (want("1")) {
	const { ctx, page } = await match();
	// A throw-in for you with the nearest man a long walk from the ball.
	const throwWalk = () => page.evaluate(() => {
		const F = window.__ff; F.calm();
		const spot = { x: F.FW * 0.45, y: 12 };
		F.players.forEach((q, i) => { q.x = F.FW * 0.2 + (i % 6) * 60; q.y = F.FH * 0.55 + Math.floor(i / 6) * 40; });
		const me = F.players.find(p => p.team === 0 && p.role === "mid"); me.x = spot.x - 40; me.y = F.FH * 0.4;
		F.throwTest(0, spot.x, true);
		return F.freezeKind;
	});
	let kept = 0, took = 0, hinted = 0, n = 0, labels = [];
	const errSec = [];
	for (const key of [ "KeyS", "KeyQ" ]) {
		const fk = await throwWalk();
		if (fk !== "walk") { continue; }
		n++;
		await sleep(150);
		const hb = await page.evaluate(() => { const F = window.__ff; return { fk: F.freezeKind, hb: F.hintsBoxNow ? F.hintsBoxNow() : null }; });
		if (hb.fk === "walk" && hb.hb && hb.hb.waiting) { hinted++; }
		await page.keyboard.press(key);
		const k = await page.evaluate(() => ({ fk: window.__ff.freezeKind, q: window.__ff.bufferedPress() }));
		if (k.fk === "walk" && k.q === key.slice(3)) { kept++; }
		await sleep(80);
		const pressedAt = Date.now();
		labels.push(await page.evaluate(() => { const h = window.__ff.hintsBoxNow(); return h && h.waitLabel; }));
		// taken within a quarter of a second of the wait ending, with no second press
		const t = await page.waitForFunction(() => { const F = window.__ff; return F.freezeKind === "free" && F.freeze <= 0 ? (window.__t0 = window.__t0 || performance.now()) && !F.setPiece : false; }, null, { timeout: 8000, polling: "raf" }).then(() => true, () => false);
		const lag = await page.evaluate(() => { const d = performance.now() - (window.__t0 || 0); window.__t0 = 0; return d; });
		if (t && lag < 400) { took++; }
		const said = +(/(\d+\.\d) s/.exec(labels[labels.length - 1] || "") || [ 0, NaN ])[1];
		errSec.push(+(Math.abs((Date.now() - pressedAt - lag) / 1000 - said)).toFixed(2));
		await sleep(500);
	}
	say("throw walk", { n, kept, took, hinted, labels, errSec });
	check("1. throw-in: the countdown on the walk is right to half a second", errSec.length === 2 && errSec.every(e => e <= 0.5), JSON.stringify(errSec));
	check("1. throw-in: the hints show greyed on the walk to the ball", n === 2 && hinted === n, `${hinted} of ${n}`);
	check("1. throw-in: a press on the walk is kept (S, Q)", n === 2 && kept === n, `${kept} of ${n}`);
	check("1. throw-in: the kept press is taken as soon as he may throw, with no second press", n === 2 && took === n, `${took} of ${n}`);
	check("1. throw-in: the greyed hint says the press is kept and counts down", labels.every(l => /^Kept: taken in \d+\.\d s$/.test(l || "")), JSON.stringify(labels));

	// Your goal kick: the keeper a long way from the six-yard box; Q on the walk: he kicks it long once he may.
	const gkWalk = () => page.evaluate(() => {
		const F = window.__ff; F.calm();
		const gk = F.players.find(p => p.team === 0 && p.role === "gk"), gx = F.attackX(1);
		gk.x = gx === 0 ? 170 : F.FW - 170; gk.y = F.FH * 0.3;
		F.goalKickTest(0);
		const t = F.tally; t.gkOut = {};
		return { fk: F.freezeKind, kind: F.setPieceKind };
	});
	const gkRes = [];
	for (const [ key, want ] of [ [ "KeyQ", "punt" ], [ "KeyS", null ] ]) {
		const g = await gkWalk();
		if (g.fk !== "walk") { gkRes.push({ g }); continue; }
		await sleep(120);
		const hb = await page.evaluate(() => window.__ff.hintsBoxNow());
		await page.keyboard.press(key);
		const q = await page.evaluate(() => window.__ff.bufferedPress());
		await page.waitForFunction(() => { const F = window.__ff; return F.freezeKind === "free" && F.freeze <= 0; }, null, { timeout: 8000, polling: "raf" }).catch(() => {});
		const t0 = Date.now();
		await page.waitForFunction(() => !window.__ff.setPiece, null, { timeout: 6000, polling: "raf" }).catch(() => {});
		const ms = Date.now() - t0;
		const out = await page.evaluate(() => Object.keys(window.__ff.tally.gkOut || {}));
		gkRes.push({ key, hb: !!(hb && hb.waiting), keys: hb && hb.keys, q, ms, out, want });
		await sleep(500);
	}
	say("goal kick walk", gkRes);
	check("1. your goal kick: hints (greyed: short, long) on the walk", gkRes.every(r => r.hb && r.keys && r.keys.includes("S") && r.keys.includes("Q")), JSON.stringify(gkRes));
	check("1. your goal kick: S or Q on the walk is kept", gkRes.every(r => r.q === (r.key === "KeyQ" ? "Q" : "S")), JSON.stringify(gkRes.map(r => r.q)));
	check("1. your goal kick: taken within half a second of the wait ending (the keeper alone waits a second or more), Q long", gkRes.every(r => r.ms < 500) && gkRes[0].out.includes("punt"), JSON.stringify(gkRes.map(r => ({ ms: r.ms, out: r.out }))));
	await ctx.close();
}

// ---------- 2. 3D close camera: the man a long ball or through ball is for stays in the picture ----------
if (want("2")) {
	const { ctx, page } = await match({ cam: "3d" });
	// [ passer's role, x, y (fractions of the pitch), key, the man it is for: role and x, y ]
	const scenes = [
		[ "def", 0.3, 0.5, "KeyQ", "fwd", 0.72, 0.25 ],
		[ "def", 0.28, 0.75, "KeyQ", "fwd", 0.7, 0.2 ],
		[ "mid", 0.42, 0.5, "KeyW", "fwd", 0.66, 0.2 ],
		[ "mid", 0.45, 0.8, "KeyW", "fwd", 0.68, 0.35 ],
		[ "mid", 0.4, 0.2, "KeyQ", "fwd", 0.75, 0.8 ]
	];
	const offs = [];
	for (const sc of scenes) for (let tries = 0; tries < 2; tries++) {   // (a scene where the pass never went is played again)
		const [ role, fx, fy, key, rrole, rx, ry ] = sc;
		await page.evaluate(([ role, fx, fy, rrole, rx, ry ]) => {
			const F = window.__ff; F.calm();
			const me = F.players.find(p => p.team === 0 && p.role === role), to = F.players.filter(p => p.team === 0 && p.role === rrole);
			const sw = F.attackX(0) === 0, X = f => (sw ? 1 - f : f) * F.FW;
			for (const q of F.players) { if (q.team === 1 && q.role !== "gk") { q.x = X(0.2) + (q.y % 7) * 4; } }   // theirs out of the way, behind the ball
			for (const q of F.players) { if (q.team === 0 && q !== me && q.role !== "gk") { q.x = X(0.35); q.y = F.FH * (0.1 + 0.8 * ((q.num || 1) % 9) / 9); } }
			to.forEach((q, i) => { q.x = X(rx) - i * 90; q.y = F.FH * (ry + i * 0.35); q.vx = q.vy = 0; });
			me.x = X(fx); me.y = F.FH * fy; me.dir = sw ? Math.PI : 0; F.ctrl = F.players.indexOf(me); F.gainBallTest(me);
		}, [ role, fx, fy, rrole, rx, ry ]);
		await sleep(1300);
		await page.evaluate(() => { const F = window.__ff, me = F.players[F.ctrl]; if (F.ball.owner !== me) { F.gainBallTest(me); } });   // (on the ball as he plays it)
		await page.evaluate(() => {
			const F = window.__ff, G = F.G3; window.__vis = []; window.__c0 = F.ctrl;
			const vis = (x, y, z) => { const sw = F.endsSwapped(), v = G.v.clone(); v.set(sw ? F.FW - x : x, z, y); v.project(G.cam); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1; };
			const f = () => { const me = F.players[F.ctrl]; window.__vis.push({ m: vis(me.x, me.y, 30), sw: F.ctrl !== window.__c0, own: !!F.ball.owner && F.ball.owner.windUp <= 0, t: performance.now() }); if (window.__vis.length < 150) { requestAnimationFrame(f); } };
			requestAnimationFrame(f);
		});
		await page.keyboard.press(key);
		await sleep(2700);
		const v = await page.evaluate(() => window.__vis);
		let off = 0, first = -1;
		// (while the ball travels to him: from the press, when control goes to him, until someone has it)
		for (let i = 1; i < v.length; i++) { if (v[i].sw && first < 0) { first = i; } if (first >= 0 && i > first && v[i].own) { break; } if (first >= 0 && !v[i].m) { off += v[i].t - v[i - 1].t; } }
		if (first < 0 && tries === 0) { continue; }
		offs.push(first < 0 ? -1 : Math.round(off));
		if (process.env.FF_DEBUG) { console.log(key, v.map(x => (x.m ? "." : "x") + (x.sw ? "" : "-")).join("")); }
		await sleep(300);
		break;
	}
	say("3d pass framing (ms off the picture)", offs);
	check("2. 3D close: while a long ball or through ball travels, its man is off the picture no more than a tenth of a second or so (before: up to 0.4 s)", offs.every(o => o >= 0 && o <= 140), JSON.stringify(offs));
	await ctx.close();
}

// ---------- 3. playing to the score; 4. defending crosses (scripted, the clock held) ----------
if (want("3")) {
	const { ctx, page } = await match();
	const SEED = "const r0 = Math.random; let sd = seed >>> 0; Math.random = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = sd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => { Math.random = r0; };";
	const sm = await page.evaluate(() => {
		const F = window.__ff, out = {}, keep = { s: F.score.slice(), t: F.timeLeft, h: F.halfDone };
		F.hold = true;
		const at = (min, s0, s1) => { F.score[0] = s0; F.score[1] = s1; F.halfDone = min > 45; F.timeLeft = F.matchLen * (1 - min / 90); F.step(1); return F.scoreMode(1); };
		out.lead85 = at(85, 0, 1); out.trail85 = at(85, 1, 0); out.level85 = at(85, 1, 1); out.lead60 = at(60, 0, 1); out.lead75 = at(75, 0, 1);
		out.mine = (at(85, 1, 0), F.scoreMode(0));
		// The shape with the ball: the back line and a full-back, a goal up and a goal down at 85
		const shape = () => { const me = F.players.find(p => p.team === 1 && p.role === "mid"); F.calm(); F.gainBallTest(me); me.x = F.FW / 2; me.y = F.FH / 2; F.ball.x = me.x; F.ball.y = me.y; F.step(1);
			const sh = F.teamShapeInfo(1), fb = F.players.filter(p => p.team === 1 && p.role === "def").sort((a, b) => Math.abs(b.by - F.FH / 2) - Math.abs(a.by - F.FH / 2))[0], rel = x => (F.attackX(1) === 0 ? F.FW - x : x);
			return { defX: Math.round(sh.defX), fb: Math.round(rel(F.slotTarget(fb)[0])) }; };
		at(85, 0, 1); out.shapeLead = shape(); at(85, 1, 0); out.shapeTrail = shape(); at(30, 0, 0); out.shapeEarly = shape();
		F.score[0] = keep.s[0]; F.score[1] = keep.s[1]; F.timeLeft = keep.t; F.halfDone = keep.h; F.hold = false;
		return out;
	});
	say("score mode", sm);
	check("3. play to the score: the computer's side a goal up at 85 holds (1), a goal down chases (1); level, at 60, or your side: neither", sm.lead85.hold === 1 && sm.trail85.chase === 1 && !sm.level85.hold && !sm.level85.chase && !sm.lead60.hold && sm.lead75.hold > 0 && sm.lead75.hold < 1 && !sm.mine.hold && !sm.mine.chase, JSON.stringify(sm));
	check("3. chasing it late, the back line stands higher with the ball than holding a lead (by 60+), the full-backs higher still", sm.shapeTrail.defX - sm.shapeLead.defX >= 60 && sm.shapeTrail.fb - sm.shapeTrail.defX >= 60, JSON.stringify({ lead: sm.shapeLead, trail: sm.shapeTrail, early: sm.shapeEarly }));
	// The keeper goes up for a corner a goal down in the 89th minute (not a goal up, not at 70)
	const kup = await page.evaluate(() => {
		const F = window.__ff, keep = { s: F.score.slice(), t: F.timeLeft, h: F.halfDone }, out = {};
		F.hold = true;
		for (const [ k, min, s0, s1 ] of [ [ "down89", 89, 1, 0 ], [ "up89", 89, 0, 1 ], [ "down70", 70, 1, 0 ] ]) {
			F.calm(); F.score[0] = s0; F.score[1] = s1; F.halfDone = true; F.timeLeft = F.matchLen * (1 - min / 90);
			const gk = F.players.find(p => p.team === 1 && p.role === "gk"), own = F.attackX(1) === 0 ? F.FW : 0;
			gk.x = own === 0 ? 30 : F.FW - 30; gk.y = F.FH / 2;   // (in his goal to start with)
			F.awardCorner(1, F.attackX(1) === 0, true);
			out[k] = Math.round(Math.abs(gk.x - own));
			F.calm();
		}
		out.FW = F.FW;
		F.score[0] = keep.s[0]; F.score[1] = keep.s[1]; F.timeLeft = keep.t; F.halfDone = keep.h; F.hold = false;
		for (const p of F.players) { if (p.role === "gk") { p.x = p.team === 0 ? (F.attackX(0) === F.FW ? 30 : F.FW - 30) : (F.attackX(1) === 0 ? F.FW - 30 : 30); p.y = F.FH / 2; } }
		return out;
	});
	say("keeper up", kup);
	check("3. a goal down in the 89th minute the computer's keeper goes up for its corner; a goal up, or at 70, he stays in his goal", kup.down89 > 0.6 * kup.FW && kup.up89 < 120 && kup.down70 < 120, JSON.stringify(kup));

	// 4. A cross to the near half of his box with one of theirs able to get there first: the keeper comes for it a fair
	// part of the time now (he never did); over 40 seeds.
	const kc = await page.evaluate(SEED => {
		const F = window.__ff, B = F.ball, FW = F.FW, FH = F.FH;
		F.hold = true; F.state = "play"; F.timeLeft = 1e9; F.freeze = 0;
		let go = 0, n = 0;
		for (let sd = 1; sd <= 40; sd++) {
			const unseed = new Function("seed", SEED)(sd * 977);
			try {
				F.calm(); F.autoPilot = true;
				const g = F.attackX(0), s = g === FW ? -1 : 1, P = (dx, dy) => [ g + s * dx, FH / 2 + dy ];
				const put = (q, [ x, y ]) => { Object.assign(q, { vx: 0, vy: 0, kickCd: 0, run: null, reactAt: 0 }); q.x = x; q.y = y; };
				F.players.forEach((q, i) => put(q, P(900 + (i % 4) * 40, -300 + (i * 53) % 600)));
				const gk = F.players.find(q => q.role === "gk" && q.team === 1), A0 = F.outfield(0), D1 = F.outfield(1);
				put(gk, P(14, 0));
				const fw = A0.find(q => q.role === "fwd"), carrier = A0.find(q => q.role === "mid");
				put(fw, P(95 + (sd % 5) * 6, -20 + (sd % 3) * 10)); put(D1[0], P(70, 40)); put(D1[1], P(150, 60));
				F.offside.team = -1; F.offside.set = new Set();
				put(carrier, P(120, -330)); B.owner = null; B.x = carrier.x; B.y = carrier.y + 10; B.z = 0; B.vz = 0;
				F.loftTo(carrier, ...P(62, -25), 0, 1);
				F.step(2);
				F.gkCrossCall(gk); n++;
				if (gk.crossCall && gk.crossCall.go) { go++; }
			} finally { unseed(); }
		}
		F.autoPilot = false; F.hold = false; F.calm();
		return { go, n };
	}, SEED);
	say("keeper comes", kc);
	check("4. a cross into the near half of his box that one of theirs could reach first: the keeper comes for it most times but not every time (15-90% of 40; before: never)", kc.n === 40 && kc.go >= 6 && kc.go <= 36, JSON.stringify(kc));
	await ctx.close();
}

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
