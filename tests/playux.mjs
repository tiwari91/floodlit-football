// Run: node tests/playux.mjs   Twelve things a player met in a real match (an audit of the live game), each checked
// through the page as it plays (the real loop, real keys):
//  1. New match and Simulate rest take a second press while a match is on (mouse and keyboard), and say so.
//  2. Over a free kick with a lay-off man, the pass ring is on the man S plays it to.
//  3. The hint bar keeps every item (a second row when needed), the most important first, at 1440 and 1920 wide.
//  4. A press during the pause over your set piece is kept and taken when the pause ends; the hints show meanwhile.
//  5. The 3D close camera keeps the goal you attack in view in the attacking third.
//  6. The line-ups card is gone once the ball is live.
//  7. The minimap fades while a man stands under it, and during a set piece.
//  8. In the close set-piece shot the marker over your man sits just over his head, not a body's height above it.
//  9. At a far-side throw-in the TV camera shows the thrower, most of his side and little of the far stand.
// 10. Key letters in the hint bar and on the kick-off card are big enough that Q reads as Q.
// 11. While your long pass travels, the 3D close camera keeps the man it is meant for in the picture.
// 12. "Any key skips" shows from the moment a goal goes in, for either side.
// FF_SHOTS=<dir> saves a picture of each (default tests/out).
import path from "node:path";
import { launch, serve, tally, OUT, kickedOff, sleep } from "./_env.mjs";
const server = serve(8871), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const SHOTS = process.env.FF_SHOTS || OUT;
const errs = [];
const snap = (page, name) => page.screenshot({ path: path.join(SHOTS, `playux-${name}.png`) });

async function match ({ w = 1440, h = 900, cam = "tv" } = {}) {
	const ctx = await browser.newContext({ viewport: { width: w, height: h } });
	await ctx.addInitScript(c => { try { localStorage.setItem("ff-cam2", c); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach", "1"); localStorage.setItem("ff-played", "9"); } catch (e) { /* none */ } }, cam);
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	await page.goto(server.url, { timeout: 90000 });
	await page.waitForSelector("#ovButton"); await page.click("#ovButton");
	await kickedOff(page, { need3D: true });
	await page.evaluate(() => { const w = document.getElementById("pitchwrap"); if (w) { w.scrollIntoView(); } });   // (the pictures show the whole pitch)
	return { ctx, page };
}
// A clean spell of open play: nobody in the way, my man on the ball at (fx, fy) of the pitch.
const onBall = (page, fx, fy, role = "mid") => page.evaluate(([ fx, fy, role ]) => {
	const F = window.__ff; F.calm();
	const me = F.players.find(p => p.team === 0 && p.role === role);
	me.x = F.FW * fx; me.y = F.FH * fy; me.dir = 0; F.ctrl = F.players.indexOf(me); F.gainBallTest(me);
	for (const q of F.players) { if (q.team === 1 && q.role !== "gk" && Math.hypot(q.x - me.x, q.y - me.y) < 260) { q.x = Math.max(30, me.x - 300); } }
}, [ fx, fy, role ]);
const overBall = page => page.waitForFunction(() => { const F = window.__ff; return F.setPiece && F.freeze > 0 && F.freezeKind === "free" && F.ball.owner === F.players[F.ctrl]; }, null, { timeout: 15000 }).then(() => true, () => false);

// ---------- TV camera, 1440 ----------
{
	const { ctx, page } = await match();
	// 6. the line-ups card is down by the time the ball is live
	const lu = await page.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); return document.getElementById("bcLineups").hidden; });
	check("6. the line-ups card is gone once the ball is live", lu);

	// 3, 10. the hint bar on the ball: nothing dropped, Pass then Shoot first; key letters 13px
	await onBall(page, 0.4, 0.4); await sleep(400);
	const hb = await page.evaluate(() => (window.__ff.hintsBoxNow ? window.__ff.hintsBoxNow() : null));
	await snap(page, "03-onball-1440");
	check("3. on the ball at 1440: no hint dropped", !!hb && hb.dropped.length === 0 && hb.keys.length >= 6, JSON.stringify(hb));
	check("3. on the ball: S (pass) then D (shoot) first", !!hb && hb.keys[0] === "S" && hb.keys[1] === "D", hb && hb.keys.join(" "));
	const font = await page.evaluate(() => {
		const k = document.createElement("kbd"), box = document.createElement("div");
		box.className = "keystrip"; box.append(k); k.textContent = "Q"; document.body.append(box);
		const px = parseFloat(getComputedStyle(k).fontSize); box.remove();
		return { css: px, canvas: window.__ff.hintKeyFont || "" };
	});
	check("10. kick-off card key letters at least 12px", font.css >= 12, String(font.css));
	check("10. hint bar key letters at least 12px", /\b1[2-9]px/.test(font.canvas), font.canvas);

	// 7. the minimap fades while a man stands under it
	const radar = await page.evaluate(async () => {
		const F = window.__ff; if (!F.radarNow || !F.proj3D) { return null; }
		const r = F.radarRect(), c = document.getElementById("pitch") || document.querySelector("canvas"), cr = c.getBoundingClientRect();
		const me = F.players[F.ctrl], mate = F.players.find(p => p.team === 0 && p !== me && p.role === "def");
		// a point on the grass drawn in the middle of the radar (the HUD's units scale to the canvas's CSS box)
		let best = null;
		const k = (r.right - r.left) / 180;   // CSS pixels to a HUD unit (the radar box is 168 + 12 wide)
		for (let x = 0; x <= F.FW; x += 12) {
			for (let y = F.FH * 0.4; y <= F.FH; y += 10) {
				const q = F.proj3D(x, y, 0); if (!q) { continue; }
				const px = cr.left + q.x * k, py = cr.top + q.y * k;
				const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2, d = Math.hypot(px - cx, py - cy);
				if (!best || d < best.d) { best = { x, y, d }; }
			}
		}
		const hold = (p, x, y, ms) => new Promise(res => { const t0 = performance.now(); const f = () => { p.x = x; p.y = y; p.vx = p.vy = 0; if (performance.now() - t0 < ms) { requestAnimationFrame(f); } else { res(); } }; requestAnimationFrame(f); });
		F.hold = true;   // the picture stands still while the man is put there
		await hold(mate, best.x, best.y, 900);
		const under = F.radarNow();
		await hold(mate, 40, 40, 1200);
		const clear = F.radarNow();
		F.hold = false;
		return { best, under, clear };
	});
	await snap(page, "07-radar");
	check("7. the minimap fades while a man stands under it", !!radar && radar.under.under && radar.under.fade < 0.5, JSON.stringify(radar && radar.under));
	check("7. and comes back once he has gone", !!radar && radar.clear.fade > 0.9, JSON.stringify(radar && radar.clear));

	// 2. free kicks with a lay-off man: the ring is on the man S plays it to
	let seen = 0, agree = 0, playedTo = 0, split = 0;
	for (const [ fx, fy ] of [ [ 0.7, 0.35 ], [ 0.71, 0.48 ], [ 0.73, 0.6 ], [ 0.76, 0.38 ], [ 0.7, 0.55 ], [ 0.74, 0.42 ] ]) {
		await page.evaluate(([ fx, fy ]) => { const F = window.__ff; F.calm(); F.fkTest(0, F.FW * fx, F.FH * fy); }, [ fx, fy ]);
		if (!(await overBall(page))) { continue; }
		// As a person meets it: the pause ends, play waits on him a moment (the men around move), and he looks at the ring.
		// A team-mate is left free in a good spot too, so the usual pass (passTarget) often wants someone else.
		const has = await page.evaluate(() => {
			const F = window.__ff, me = F.players[F.ctrl], sp = F.setPiece, lay = sp && sp.layoff ? sp.layoff.p : null;
			if (!lay) { return false; }
			const free = F.players.filter(p => p.team === 0 && p !== me && p !== lay && p.role !== "gk").sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
			free.x = me.x - 60; free.y = Math.min(F.FH - 40, Math.max(40, me.y + (me.y < F.FH / 2 ? 140 : -140))); free.vx = free.vy = 0;
			for (const q of F.players) { if (q.team === 1 && q.role !== "gk" && Math.hypot(q.x - free.x, q.y - free.y) < 160) { q.x = Math.min(F.FW - 30, q.x + 200); } }
			return true;
		});
		if (!has) { continue; }
		await page.waitForFunction(() => window.__ff.freeze <= 0, null, { timeout: 8000 }).catch(() => {});
		await sleep(400);
		const r = await page.evaluate(() => {
			const F = window.__ff, me = F.players[F.ctrl], sp = F.setPiece, lay = sp && sp.layoff ? sp.layoff.p : null;
			return { lay: F.players.indexOf(lay), ring: F.players.indexOf(F.passHint(me)), usual: F.players.indexOf(F.passTarget(me)) };
		});
		if (r.lay < 0) { continue; }
		seen++; if (r.ring === r.lay) { agree++; }
		if (r.usual !== r.lay) { split++; }
		if (seen === 1) { await snap(page, "02-fk-ring"); }
		await page.keyboard.press("KeyS"); await sleep(120);
		const to = await page.evaluate(() => window.__ff.ctrl);   // (control follows the pass to the man it is played to)
		if (to === r.ring) { playedTo++; }
		await sleep(300);
	}
	check("2. free kicks with a lay-off man were set up, some with a freer man about", seen >= 2 && split >= 1, `${seen}, ${split} with another man the usual pass would find`);
	check("2. the pass ring is on the lay-off man", seen > 0 && agree === seen, `${agree} of ${seen}`);
	check("2. S plays it to the ringed man", seen > 0 && playedTo === seen, `${playedTo} of ${seen}`);

	// 4. a press during the pause over the ball is kept, then taken; the hints show (greyed) meanwhile
	await page.evaluate(() => { const F = window.__ff; F.calm(); F.fkTest(0, F.FW * 0.45, F.FH * 0.4); });
	let ok = await overBall(page);
	await sleep(80);
	const wait = await page.evaluate(() => ({ fz: window.__ff.freeze, hb: window.__ff.hintsBoxNow ? window.__ff.hintsBoxNow() : null }));
	await page.keyboard.press("KeyS");
	const kept = await page.evaluate(() => ({ sp: !!window.__ff.setPiece, fz: window.__ff.freeze, q: window.__ff.bufferedPress ? window.__ff.bufferedPress() : null }));
	await sleep(60); await snap(page, "04-fk-wait");
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { timeout: 8000 }).catch(() => {});
	await sleep(250);
	const took = await page.evaluate(() => !window.__ff.setPiece);
	check("4. the hints show during the pause over the ball", ok && !!wait.hb && wait.hb.waiting === true, JSON.stringify(wait));
	check("4. S pressed during the pause is kept (not taken early)", ok && kept.sp && kept.fz > 0 && kept.q === "S", JSON.stringify(kept));
	check("4. and taken as the pause ends, with no second press", ok && took);
	// 7. the minimap fades during a set piece too
	await sleep(1500);
	await page.evaluate(() => { const F = window.__ff; F.calm(); F.fkTest(0, F.FW * 0.45, F.FH * 0.3); });
	await overBall(page); await sleep(700);
	const spFade = await page.evaluate(() => (window.__ff.radarNow ? window.__ff.radarNow().fade : 1));
	check("7. the minimap fades during a set piece", spFade < 0.6, String(spFade));
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { timeout: 8000 }).catch(() => {});
	await page.keyboard.press("KeyS"); await sleep(600);

	// a penalty: D held down through the end of the pause
	await sleep(800);
	await page.evaluate(() => { const F = window.__ff; F.calm(); F.penTest(0); });
	ok = await overBall(page);
	await page.keyboard.down("KeyD");
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { timeout: 8000 }).catch(() => {});
	await sleep(250);
	const pen = await page.evaluate(() => !window.__ff.setPiece);
	await page.keyboard.up("KeyD");
	check("4. a penalty: D held through the pause takes it when the pause ends", ok && pen);
	await sleep(1500);   // (a goal: skip it and wait for play)
	if (await page.evaluate(() => window.__ff.state === "goal")) { await page.keyboard.press("KeyS"); }
	await page.waitForFunction(() => window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 30000 }).catch(() => {});

	// 9. a far-side throw-in: the thrower stands clear of the top of the picture
	await page.evaluate(() => { const F = window.__ff; F.calm(); F.throwTest(0, F.FW * 0.55, true); });
	await overBall(page); await sleep(900);
	const thr = await page.evaluate(() => {
		const F = window.__ff, G = F.G3, t = F.setPiece && F.setPiece.taker; if (!t) { return null; }
		const sw = F.endsSwapped(), pr = (x, y, z) => { const v = G.v.clone(); v.set(sw ? F.FW - x : x, z, y); v.project(G.cam); return +v.y.toFixed(2); };
		const ndc = (x, y, z) => { const v = G.v.clone(); v.set(sw ? F.FW - x : x, z, y); v.project(G.cam); return v; };
		const mine = F.players.filter(p => p.team === 0 && p.role !== "gk").filter(p => { const v = ndc(p.x, p.y, 0); return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1; }).length;
		const boards = ndc(t.x, -13, 8).y;   // (the top of the far boards, behind him)
		return { feet: pr(t.x, t.y, 0), head: pr(t.x, t.y, 30), shot: G.shot, mine, above: +Math.max(0, (1 - boards) / 2).toFixed(3) };
	});
	await snap(page, "09-throw-far");
	check("9. far throw-in: the thrower stands inside the picture, his head clear of its top edge", !!thr && thr.head < 0.9 && thr.feet > -0.5, JSON.stringify(thr));
	check("9. far throw-in: at least five of his outfield men are in the picture", !!thr && thr.mine >= 5, JSON.stringify(thr));
	check("9. far throw-in: under a fifth of the picture is above the far boards", !!thr && thr.above < 0.2, JSON.stringify(thr));
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { timeout: 8000 }).catch(() => {});
	await page.keyboard.press("KeyS"); await sleep(800);

	// 12. "Any key skips" from the moment a goal goes in: theirs, then yours
	for (const t of [ 1, 0 ]) {
		await page.evaluate(t => { const F = window.__ff; F.calm(); F.forceGoal(t); }, t);
		await page.waitForFunction(() => window.__ff.state === "goal", null, { timeout: 10000 }).catch(() => {});
		await sleep(400);
		const tag = await page.evaluate(() => { const e = document.getElementById("skipTag"); return e && !e.hidden ? e.textContent : ""; });   // (the replay's own "any key skips" comes later)
		if (t === 1) { await snap(page, "12-goal-skip-note"); }
		check(`12. "Any key skips" shows straight after ${t ? "their" : "your"} goal`, /any key skips/i.test(tag), tag || "hidden");
		await sleep(1200); await page.keyboard.press("KeyS");
		await page.waitForFunction(() => window.__ff.state === "play" && window.__ff.freeze <= 0, null, { timeout: 30000 }).catch(() => {});
		const gone = await page.evaluate(() => { const e = document.getElementById("skipTag"); return !!e && e.hidden; });
		check(`12. and it is gone once play restarts (${t ? "their" : "your"} goal)`, gone);
	}

	// 1. Simulate rest: the first click asks, the second simulates
	await page.click("#simBtn", { timeout: 8000 }).catch(() => {});
	const sim1 = await page.evaluate(() => ({ st: window.__ff.state, txt: document.getElementById("simBtn").textContent, sr: document.getElementById("announce").textContent }));
	await snap(page, "01-sim-confirm");
	check("1. Simulate rest mid-match: the first click only asks", sim1.st === "play" && /click again to simulate/i.test(sim1.txt), JSON.stringify(sim1));
	check("1. a screen reader hears the question too", /click again to simulate/i.test(sim1.sr), sim1.sr);
	await page.click("#simBtn", { timeout: 8000 }).catch(() => {}); await sleep(1500);
	const sim2 = await page.evaluate(() => window.__ff.state);
	check("1. the second click simulates the rest", sim2 === "full", sim2);
	await ctx.close();
}

// ---------- New match by keyboard, 1440 ----------
{
	const { ctx, page } = await match();
	await page.evaluate(() => document.getElementById("restartBtn").focus());
	await page.keyboard.press("Enter");
	const a = await page.evaluate(() => ({ st: window.__ff.state, txt: document.getElementById("restartBtn").textContent, focus: document.activeElement && document.activeElement.id, sr: document.getElementById("announce").textContent }));
	await snap(page, "01-new-confirm");
	check("1. New match mid-match (Enter): the first press only asks, and keeps the focus", a.st === "play" && /click again to abandon/i.test(a.txt) && a.focus === "restartBtn", JSON.stringify(a));
	check("1. a screen reader hears it", /click again to abandon/i.test(a.sr), a.sr);
	await sleep(4400);
	const b = await page.evaluate(() => ({ st: window.__ff.state, txt: document.getElementById("restartBtn").textContent }));
	check("1. left alone, it goes back to New match after a few seconds", b.st === "play" && b.txt === "New match", JSON.stringify(b));
	await page.evaluate(() => document.getElementById("restartBtn").focus());
	await page.keyboard.press("Enter"); await sleep(200); await page.keyboard.press("Enter"); await sleep(600);
	const c = await page.evaluate(() => ({ st: window.__ff.state, txt: document.getElementById("restartBtn").textContent }));
	check("1. two presses abandon the match", c.st === "intro" && c.txt === "New match", JSON.stringify(c));
	// before kick-off there is nothing to lose: one press
	await page.click("#simBtn", { timeout: 8000 }).catch(() => {}); await sleep(1500);
	const d = await page.evaluate(() => window.__ff.state);
	check("1. before kick-off, Simulate match takes one click", d === "full", d);
	await ctx.close();
}

// ---------- 3D close camera, 1440 ----------
{
	const { ctx, page } = await match({ cam: "3d" });
	// 5. running at goal in the attacking third, the goal mouth stays in view
	let seen = 0, n = 0;
	for (const [ fx, fy ] of [ [ 0.66, 0.5 ], [ 0.66, 0.3 ], [ 0.72, 0.5 ], [ 0.72, 0.3 ], [ 0.78, 0.7 ] ]) {
		await onBall(page, fx, fy, "fwd");
		await page.evaluate(() => { const F = window.__ff; for (const q of F.players) { if (q.team === 1 && q.role !== "gk") { q.x = Math.max(30, F.players[F.ctrl].x - 250); } } });
		await page.keyboard.down("ArrowRight"); await sleep(1100);
		const r = await page.evaluate(() => {
			const F = window.__ff, G = F.G3, sw = F.endsSwapped(), v = G.v.clone(), gx = F.attackX(0);
			v.set(sw ? F.FW - gx : gx, 20, F.FH / 2); v.project(G.cam);
			return { ok: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1, x: +v.x.toFixed(2), shot: G.shot };
		});
		await page.keyboard.up("ArrowRight");
		if (fx === 0.72 && fy === 0.5) { await snap(page, "05-3d-goal"); }
		n++; if (r.ok) { seen++; }
	}
	check("5. 3D close: the goal mouth is in view running at it in the attacking third", seen === n, `${seen} of ${n}`);

	// 11. a long pass (Q) in the 3D close camera: the man it goes to stays in the picture while it travels
	let worst = 0, flown = 1e9;
	for (let rep = 0; rep < 2; rep++) {
		await page.evaluate(() => { const F = window.__ff; F.calm(); const me = F.players.find(p => p.team === 0 && p.role === "def"); me.x = F.FW * 0.32; me.y = F.FH * 0.5; me.dir = 0; F.ctrl = F.players.indexOf(me); F.gainBallTest(me); for (const q of F.players) { if (q.team === 1 && Math.hypot(q.x - me.x, q.y - me.y) < 260) { q.x = me.x + 300; } } });
		await sleep(1200);
		await page.evaluate(() => {
			const F = window.__ff, G = F.G3; window.__vis = [];
			const vis = (x, y, z) => { const sw = F.endsSwapped(), v = G.v.clone(); v.set(sw ? F.FW - x : x, z, y); v.project(G.cam); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1; };
			const f = () => { const me = F.players[F.ctrl]; window.__vis.push({ m: vis(me.x, me.y, 30), own: !!F.ball.owner, t: performance.now() }); if (window.__vis.length < 120) { requestAnimationFrame(f); } };
			requestAnimationFrame(f);
		});
		await page.keyboard.press("KeyQ");
		if (rep === 0) { await sleep(450); await snap(page, "11-3d-long-pass"); }
		await sleep(2200);
		const v = await page.evaluate(() => window.__vis);
		let off = 0;   // milliseconds he was off the picture (timed, so a slow machine's fewer frames count the same)
		for (let i = 1; i < v.length; i++) { if (!v[i].m) { off += v[i].t - v[i - 1].t; } }
		worst = Math.max(worst, Math.round(off)); flown = Math.min(flown, v.filter(x => !x.own).length);
		if (process.env.FF_DEBUG) { console.log(v.map(x => (x.m ? "." : "x") + (x.own ? "" : "")).join("")); }
		await sleep(400);
	}
	check("11. 3D close: during a long pass the man it goes to is off the picture for no more than a moment", flown > 5 && worst <= 400, `worst ${worst} ms, the ball in the air for ${flown} pictures or more`);

	// 8. the close set-piece shot: the marker over your man sits just over his head
	await page.evaluate(() => { const F = window.__ff; F.calm(); F.fkTest(0, F.FW * 0.72, F.FH * 0.45); });
	await overBall(page); await sleep(900);
	const mk = await page.evaluate(() => {
		const F = window.__ff, G = F.G3, me = F.players[F.ctrl]; if (!F.headTop3) { return null; }
		const head = F.headTop3(me), tip = G.marks.cone.position.y - 4.5, qh = F.proj3D(me.x, me.y, head), qt = F.proj3D(me.x, me.y, tip);
		const mates = F.players.filter(p => p.team === 0 && p !== me && p.num).map(p => { const a = F.proj3D(p.x, p.y, F.headTop3(p)), b = F.proj3D(p.x, p.y, F.overHead3(p, 9)); return a && b ? Math.round(a.y - b.y) : null; }).filter(g => g !== null);   // (those in the picture)
		return { shot: G.shot, gap: qh && qt ? Math.round(qh.y - qt.y) : null, k: qh && +qh.k.toFixed(2), mates };
	});
	await snap(page, "08-3d-fk-marks");
	check("8. close set-piece shot: the marker sits just over his head (under 30 px gap)", !!mk && mk.gap !== null && mk.gap > 1 && mk.gap < 30, JSON.stringify(mk));
	check("8. team-mates' numbers sit just over their heads", !!mk && mk.mates.length > 0 && mk.mates.every(g => g >= 6 && g <= 14), JSON.stringify(mk && mk.mates));
	await ctx.close();
}

// ---------- 1920 wide ----------
{
	const { ctx, page } = await match({ w: 1920, h: 1080 });
	await onBall(page, 0.4, 0.4); await sleep(400);
	const hb = await page.evaluate(() => (window.__ff.hintsBoxNow ? window.__ff.hintsBoxNow() : null));
	await snap(page, "03-onball-1920");
	check("3. on the ball at 1920: no hint dropped, S then D first", !!hb && hb.dropped.length === 0 && hb.keys[0] === "S" && hb.keys[1] === "D", JSON.stringify(hb));
	await page.evaluate(() => { const F = window.__ff; F.calm(); F.fkTest(0, F.FW * 0.8, F.FH * 0.45); });
	await overBall(page);
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { timeout: 8000 }).catch(() => {});
	await sleep(300);
	const fk = await page.evaluate(() => (window.__ff.hintsBoxNow ? window.__ff.hintsBoxNow() : null));
	await snap(page, "03-fk-1920");
	check("3. at a free kick in range (1920): S first, nothing dropped", !!fk && fk.keys[0] === "S" && fk.dropped.length === 0, JSON.stringify(fk));
	await ctx.close();
}

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
