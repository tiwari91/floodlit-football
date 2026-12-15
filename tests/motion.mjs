// Run: node tests/motion.mjs   Running and goalkeeping as they are drawn, measured on the figure frame by frame.
// Running (your own man, in the simulation, drawn as in a match: moveProbe): driving off from a standstill he leans
// from the feet, hips ahead of his boots; braking he sits back behind them; cutting he leans into the turn; and
// through all of it (the start, a cut, a turn back, the stop) a boot that is down stays where it landed, on the grass.
// Keepers: set (low, feet apart, hands ready) as a shot is struck however far out; still set while shuffling across
// goal; a dive timed to the ball (on his feet until it is nearly there, at full stretch with the gloves on it as it
// arrives, then down on his side, staying where he landed, and up again); a high ball met over his head; a shot
// straight at him taken in his gloves standing; and a parry.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8893), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
await ctx.route(/fonts\.googleapis|fonts\.gstatic|zgo\.at|goatcounter/, r => r.abort());
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000, waitUntil: "commit" }); await page.waitForSelector("#ovButton"); await page.click("#ovButton", { timeout: 120000 });
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0 && window.__ff.G3 && window.__ff.G3.fig, null, { timeout: 90000 });

// Your man with nobody near: stand, sprint off to the right, cut down the pitch, turn back, let go.
const run = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, B = F.ball;
	F.hold = true;
	for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); }
	F.freeze = 0; F.calm(); F.timeLeft = 1e9; F.autoSwitchMode = "manual"; F.manualLock = 1e9;
	const me = F.human();
	const park = () => { for (const q of F.players) { if (q !== me) { q.x = q.team === 1 ? FW - 60 : 60; q.y = 30 + 22 * F.players.indexOf(q); q.vx = q.vy = 0; } } };
	Object.assign(me, { x: FW * 0.3, y: FH * 0.4, dir: 0, vx: 0, vy: 0, kickCd: 0, plant: 0, runAmt: 0, shuf: 0, sprintAmt: 0, sprintFuel: 1, fall: 0, lunge: 0, slideCd: 0, lungeCd: 0, kickA: 0, windUp: 0 });
	B.owner = null; B.x = 40; B.y = FH - 40; B.z = 0; B.vx = B.vy = 0; B.shot = false;
	const keys = f => { F.key("ShiftLeft", f >= 6 && f < 150); F.key("ArrowRight", f >= 6 && f < 70); F.key("ArrowDown", f >= 70 && f < 110); F.key("ArrowLeft", f >= 110 && f < 150); };
	const rows = [];
	for (let f = 0; f < 190; f++) {
		keys(f); F.step(1); park();
		const r = F.moveProbe(me), W = n => n.getWorldPosition(n.position.clone()), c = Math.cos(-r.root.rotation.y), s = Math.sin(-r.root.rotation.y);
		const own = v => [ (v.x - me.x) * c + (v.z - me.y) * s, v.y, -(v.x - me.x) * s + (v.z - me.y) * c ];   // ahead of him, up, to his right (from his spot)
		const hips = W(r.hips), chest = W(r.chest);
		const sole = [ 0, 1 ].map(i => { const v = r.an[i].position.clone().set(0.8, -0.8, 0); r.an[i].localToWorld(v); return [ v.x, v.y, v.z ]; });
		const low = [ 0, 1 ].map(i => { const m = r.an[i].matrixWorld.elements; return Math.min(m[13] - 1.3 * m[1] - 0.8 * m[5], m[13] + 3.4 * m[1] - 0.8 * m[5]); });
		rows.push({ f, v: Math.hypot(me.vx, me.vy), vx: me.vx, vy: me.vy, hips: own(hips), chest: own(chest), chestW: [ chest.x - me.x, chest.z - me.y ], sole, low, st: r.gait.feet.map(g => g.st) });
	}
	for (const k of [ "ArrowRight", "ArrowLeft", "ArrowDown", "ShiftLeft" ]) { F.key(k, false); }
	F.calm(); F.hold = false;
	return rows;
});
{
	const seg = (a, b) => run.filter(r => r.f >= a && r.f < b), max = (rs, fn) => Math.max(...rs.map(fn)), min = (rs, fn) => Math.min(...rs.map(fn));
	const drive = seg(8, 40), top = seg(52, 68), stop = seg(150, 180), cut = seg(72, 100), back = seg(112, 140);
	const dHip = max(drive, r => r.hips[0]), tHip = max(top, r => Math.abs(r.hips[0])), sHip = min(stop, r => r.hips[0]);
	check("driving off from a standstill he leans from the feet: hips well ahead of his boots, then upright again at full pace", dHip > 2.2 && tHip < 1.3 && max(top, r => r.v) > 3, JSON.stringify({ drive: +dHip.toFixed(2), top: +tHip.toFixed(2), v: +max(top, r => r.v).toFixed(2) }));
	check("letting go at speed he sits back: hips behind his boots, chest no longer out in front", sHip < -1.2 && min(stop, r => r.chest[0] - r.hips[0]) < 1.2, JSON.stringify({ hips: +sHip.toFixed(2), chest: +min(stop, r => r.chest[0] - r.hips[0]).toFixed(2) }));
	// The cut: running right (+x) he turns down the pitch (+y): the chest goes that way from his boots. Turning back (-x), that way.
	const cutLean = max(cut, r => r.chestW[1]), backLean = min(back, r => r.chestW[0]);
	check("cutting he leans into the turn (chest over to the inside of it, from the feet)", cutLean > 4 && backLean < -4, JSON.stringify({ cut: +cutLean.toFixed(2), back: +backLean.toFixed(2) }));
	// A boot on the grass in two frames running: how far it moved along the grass between them.
	let n = 0, sum = 0, worst = 0, at = -1, dist = 0;
	for (let k = 1; k < run.length; k++) {
		dist += run[k].v;
		for (let i = 0; i < 2; i++) {
			const a = run[k - 1], b = run[k];
			if (a.st[i] && b.st[i] && a.sole[i][1] < 0.4 && b.sole[i][1] < 0.4 && b.v > 0.8) { const d = Math.hypot(b.sole[i][0] - a.sole[i][0], b.sole[i][2] - a.sole[i][2]); n++; sum += d / b.v; if (d > worst) { worst = d; at = b.f; } }
		}
	}
	check("starting, cutting, turning back and stopping, a planted boot stays where it landed (slides under a tenth of his speed, never a lurch)", n > 20 && sum / n < 0.1 && worst < 1.2, JSON.stringify({ planted: n, slip: +(sum / n).toFixed(3), worst: +worst.toFixed(2), at }));
	const under = min(run, r => Math.min(...r.low)), stHigh = max(run.filter(r => r.v > 0.8), r => Math.max(...r.st.map((s, i) => (s ? r.low[i] : -9))));
	check("leaning or not, his soles stay on the grass: none under it, a planted one never floating", under > -0.45 && stHigh < 1.6, JSON.stringify({ under: +under.toFixed(2), plantedHigh: +stHigh.toFixed(2), at: run.filter(r => Math.min(...r.low) < -0.45).map(r => r.f + ":" + r.v.toFixed(1) + ":" + r.low.map(x => x.toFixed(1))).slice(0, 12) }));
	console.log(JSON.stringify(run.filter(r => r.f % 6 === 0).map(r => [ r.f, +r.v.toFixed(1), +r.hips[0].toFixed(1), +(r.chest[0] - r.hips[0]).toFixed(1), +r.chestW[0].toFixed(1), +r.chestW[1].toFixed(1) ])));
}

// Keepers. One shot at a time at the computer's keeper from 300 out, everyone else parked.
const shot = (o) => page.evaluate(o => {
	const F = window.__ff, FW = F.FW, FH = F.FH, B = F.ball, W = n => n.getWorldPosition(n.position.clone());
	F.hold = true;
	for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); }
	F.freeze = 0; F.calm(); F.timeLeft = 1e9;
	const gk = F.players.find(q => q.role === "gk" && q.team === 1), me = F.human();
	const park = () => { for (const q of F.players) { if (q !== gk) { q.x = q.team === 1 ? FW - 420 : 300; q.y = 30 + 20 * F.players.indexOf(q); q.vx = q.vy = 0; } } };
	park(); Object.assign(gk, { x: FW - 22, y: FH / 2, vx: 0, vy: 0, dive: 0, diveCd: 0, diveHit: 0, kickCd: 0, dir: Math.PI, fall: 0, jump: 0, kickA: 0, windUp: 0, runAmt: 0, hold: 0 });
	const T = (FW - 20 - (FW - 320)) / o.sp, ty = FH / 2 + o.off * (F.GOAL_B - F.GOAL_T);
	B.owner = null; B.x = FW - 320; B.y = FH / 2; B.z = 0; B.vz = o.vz; B.vx = o.sp; B.vy = (ty - FH / 2) / T; B.lastBy = me; B.shot = true; B.kickedAt = F.frame; B.curlT = 0; B.dipG = 0; B.beaten = null; B.pen = null; B.lift = false; B.headed = false;
	const r0 = Math.random; Math.random = () => o.rnd;
	const rows = []; let hit = -1;
	for (let f = 0; f < 70; f++) {
		const before = { x: B.x, y: B.y, z: B.z || 0, loose: !B.owner && B.lastBy === me };
		F.step(1); park();
		if (f === 30) { Math.random = r0; }
		// The ball as it is shown: after the save is made (at the edge of his reach) it carries on into his gloves.
		const sv = B.saved && B.saved.by === gk ? F.saveFlight(F.frame - B.saved.at) : null, mine = B.owner === gk || B.lastBy === gk;
		if (hit < 0 && mine && (!sv || sv.over > -0.5)) { hit = f; }   // the frame it is at his gloves
		const r = F.poseProbe(gk, 1, 1), e = n => n.matrixWorld.elements;
		const b = sv && sv.over < 0.5 ? { x: sv.x, y: sv.z * 0.71 + 2, z: sv.y } : mine ? null : { x: B.x, y: (B.z || 0) * 0.71 + 2, z: B.y };
		const ha = [ 0, 1 ].map(i => W(r.ha[i])), an = [ 0, 1 ].map(i => W(r.an[i]));
		const glove = b ? Math.min(...ha.map(h => Math.hypot(h.x - b.x, h.y - b.y, h.z - b.z))) : null;
		let low = 99; for (const [ n, rad ] of [ [ r.hips, 1.6 ], [ r.chest, 1.6 ], [ r.head, 1.6 ], [ r.kn[0], 0.9 ], [ r.kn[1], 0.9 ], [ r.an[0], 0.6 ], [ r.an[1], 0.6 ], [ r.el[0], 0.6 ], [ r.el[1], 0.6 ], [ r.ha[0], 0.4 ], [ r.ha[1], 0.4 ] ]) { low = Math.min(low, e(n)[13] - rad); }
		const mid = { x: (ha[0].x + ha[1].x) / 2, y: (ha[0].y + ha[1].y) / 2, z: (ha[0].z + ha[1].z) / 2 }, far = an.reduce((m, a) => Math.max(m, Math.hypot(a.x - mid.x, a.y - mid.y, a.z - mid.z)), 0);
		rows.push({ f, dive: gk.dive || 0, hitK: gk.diveHit || 0, tilt: +Math.abs(r.root.rotation.x).toFixed(2), hips: +e(r.hips)[13].toFixed(1), glove: glove === null ? null : +glove.toFixed(1), handY: +Math.max(ha[0].y, ha[1].y).toFixed(1), headY: +e(r.head)[13].toFixed(1), span: +far.toFixed(1), low: +low.toFixed(2), v: +Math.hypot(gk.vx, gk.vy).toFixed(2), own: B.owner === gk, bx: +(B.x - gk.x).toFixed(0), anY: an.map(a => +a.y.toFixed(1)), x: gk.x, y: gk.y, ht: r.root.scale.y });
	}
	Math.random = r0;
	for (let i = 0; i < 900 && F.state !== "play"; i++) { F.step(1); }
	F.calm(); F.hold = false;
	return { rows, hit, state: F.state };
}, o);
const brief = S => S.rows.filter(r => r.f % 2 === 0).map(r => `${r.f}:t${r.tilt} h${r.hips} g${r.glove} s${r.span} l${r.low} v${r.v}${r.own ? "*" : ""}`).join(" ");
{
	const S = await shot({ sp: 13, vz: 0, off: -0.2, rnd: 0.3 }), R = S.rows, h = S.hit, at = k => R[Math.max(0, Math.min(R.length - 1, h + k))];
	console.log("gather:", S.hit, brief(S));
	check("a low shot he can get across to: no dive, he stays on his feet, stoops and gathers it with his gloves on it", h > 0 && R.every(r => r.tilt < 0.2) && at(2).own && at(0).glove !== null && at(0).glove < 7 && at(0).handY < 10 && at(0).hips < 12.5 && at(14).hips > 13, JSON.stringify([ at(0), at(14).hips ]));
}
{
	const S = await shot({ sp: 16, vz: 0, off: -0.42, rnd: 0.3 }), R = S.rows, h = S.hit, at = k => R[Math.max(0, Math.min(R.length - 1, h + k))];
	console.log("low:", S.hit, brief(S));
	check("a low shot to his side: he dives and holds it", h > 0 && R.some(r => r.dive > 0) && at(2).own, JSON.stringify({ hit: h, own: at(2).own }));
	check("he is still on his feet until the ball is nearly there (he used to be flat on the grass with it 15 yards out)", R.filter(r => r.f <= h - 10).every(r => r.tilt < 0.3 && r.hips > 9), JSON.stringify(R.filter(r => r.f <= h - 10).map(r => [ r.f, r.tilt, r.hips ])));
	check("as it arrives he is at full stretch along the grass with his gloves on it", at(0).glove !== null && at(0).glove < 7 && at(0).tilt > 1 && at(0).span > 30 * at(0).ht, JSON.stringify(at(0)));
	check("he drives off the near leg: part-way over, a boot is still on the grass", R.filter(r => r.f < h && r.tilt > 0.35 && r.tilt < 0.8).some(r => Math.min(...r.anY) < 2.6), JSON.stringify(R.filter(r => r.f < h && r.tilt > 0.35 && r.tilt < 0.8).map(r => r.anY)));
	check("then he is down on his side, on the grass, and stays where he landed", at(10).hips < 7 && at(10).low < 1 && at(10).v < 1 && Math.hypot(at(22).x - at(10).x, at(22).y - at(10).y) < 4, JSON.stringify([ at(10), +Math.hypot(at(22).x - at(10).x, at(22).y - at(8).y).toFixed(1) ]));
	check("and gets back up on to his feet", at(31).hips > 12.5 && at(31).tilt < 0.12, JSON.stringify(at(31)));
	check("no part of him under the grass at any time", Math.min(...R.map(r => r.low)) > -0.5, String(Math.min(...R.map(r => r.low))));
}
{
	const S = await shot({ sp: 13, vz: 6.35, off: 0.2, rnd: 0.3 }), R = S.rows, h = S.hit, at = k => R[Math.max(0, Math.min(R.length - 1, h + k))];
	console.log("high:", S.hit, brief(S));
	check("a high shot: he goes up for it and meets it over his head, gloves on the ball", h > 0 && at(2).own && (at(0).glove === null ? at(-1).glove < 14 : at(0).glove < 7) && at(0).handY > at(0).headY + 3, JSON.stringify([ at(-1).glove, at(0) ]));
	check("and is back on his feet afterwards, nothing under the grass", at(31).hips > 12.5 && at(31).tilt < 0.12 && Math.min(...R.map(r => r.low)) > -0.5, JSON.stringify(at(31)));
}
{
	const S = await shot({ sp: 12, vz: 5.6, off: 0.012, rnd: 0.3 }), R = S.rows, h = S.hit, at = k => R[Math.max(0, Math.min(R.length - 1, h + k))];
	console.log("catch:", S.hit, brief(S));
	check("a shot straight at him at chest height: no dive, he takes it standing with his gloves on it", h > 0 && R.every(r => r.dive === 0 && r.tilt < 0.2) && at(2).own && at(0).glove !== null && at(0).glove < 7, JSON.stringify(at(0)));
}
{
	const S = await shot({ sp: 16, vz: 0, off: 0.42, rnd: 0.01 }), R = S.rows, h = S.hit, at = k => R[Math.max(0, Math.min(R.length - 1, h + k))];
	console.log("parry:", S.hit, brief(S));
	check("a parry: gloves on it as it arrives, it comes back off them, and he gets up", h > 0 && !at(3).own && at(0).glove !== null && at(0).glove < 7 && at(8).bx < -20 && at(31).hips > 12.5, JSON.stringify([ at(0), at(8).bx, at(31).hips ]));
}

// The ready stance, posed: standing with the ball far away; a shot being struck from far out; shuffling across goal.
const set = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, B = F.ball, W = n => n.getWorldPosition(n.position.clone());
	F.hold = true;
	for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); }
	F.freeze = 0; F.calm();
	const gk = F.players.find(q => q.role === "gk" && q.team === 1), me = F.human();
	Object.assign(gk, { x: FW - 22, y: FH / 2, vx: 0, vy: 0, dive: 0, diveCd: 0, diveHit: 0, dir: Math.PI, fall: 0, jump: 0, kickA: 0, windUp: 0, runAmt: 0, shuf: 0, stride: 0, gkSetW: 0 });
	me.x = FW - 420; me.y = FH / 2; me.vx = me.vy = 0; B.owner = me; B.x = me.x + 16; B.y = me.y; B.z = 0; B.vx = B.vy = 0; B.shot = false;
	const m = (near, n = 40) => {
		const r = F.poseProbe(gk, n, near), c = Math.cos(gk.dir), s = Math.sin(gk.dir), own = v => [ (v.x - gk.x) * c + (v.z - gk.y) * s, v.y, -(v.x - gk.x) * s + (v.z - gk.y) * c ];
		const an = [ 0, 1 ].map(i => own(W(r.an[i]))), ha = [ 0, 1 ].map(i => own(W(r.ha[i])));
		return { hips: +W(r.hips).y.toFixed(2), hipX: +own(W(r.hips))[0].toFixed(2), chestX: +own(W(r.chest))[0].toFixed(2), feet: +(an[1][2] - an[0][2]).toFixed(2), hand: ha.map(h => h.map(v => +v.toFixed(1))), kneeY: +W(r.kn[0]).y.toFixed(1), chestY: +W(r.chest).y.toFixed(1) };
	};
	const out = { stand: m(0) };
	const save = { windUp: me.windUp, windN: me.windN, windSnap: me.windSnap };
	me.windUp = 3; me.windN = 5; me.windSnap = { shot: true, vx: 13, vy: 0 };
	out.shot = m(0);
	Object.assign(me, save); gk.gkSetW = 0;
	// shuffling to his left and back at a keeper's pace, the ball near: a full second of it
	out.shuf = [];
	for (let f = 0; f < 60; f++) {
		gk.vx = 0; gk.vy = 1.5; gk.runAmt = 0.55; gk.shuf = 1; gk.y += 1.5; gk.stride += Math.PI * 2 * (0.95 + 0.5 * 1.5) / (gk.build.stride || 1) * 1.35 / 60;
		out.shuf.push(m(1, 1));
	}
	Object.assign(gk, { y: FH / 2, vx: 0, vy: 0, runAmt: 0, shuf: 0 });
	F.calm(); F.hold = false;
	return out;
});
console.log(JSON.stringify({ stand: set.stand, shot: set.shot, shuf: set.shuf[30] }));
check("a shot struck from far out: the keeper sets (hips lower, feet wider than standing, seat back and chest forward)", set.shot.hips < set.stand.hips - 1.8 && set.shot.feet > set.stand.feet + 1.5 && set.shot.hipX < -0.6 && set.shot.chestX > set.shot.hipX + 1.5, JSON.stringify({ stand: set.stand, shot: set.shot }));
check("set, his hands are ready in front of him between knee and chest, apart, not out stiff at arm's length", set.shot.hand.every(h => h[0] > 3 && h[0] < 10.5 && h[1] > set.shot.kneeY && h[1] < set.shot.chestY) && set.shot.hand[1][2] - set.shot.hand[0][2] > 9, JSON.stringify(set.shot));
check("shuffling across goal he stays low and his feet never cross", set.shuf.slice(10).every(s => s.hips < set.stand.hips - 1.2 && s.feet > 1.2), JSON.stringify({ hips: Math.max(...set.shuf.slice(10).map(s => s.hips)), feet: Math.min(...set.shuf.slice(10).map(s => s.feet)) }));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
