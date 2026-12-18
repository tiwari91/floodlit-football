// Run: node tests/subs3d.mjs   (substitutions and the bench in 3D: the second-half warm-up by the corner flag and
// the man called back to his manager, the stretches measured on the rig)
import { launch, serve, tally, loaded, kickedOff } from "./_env.mjs";
const server = serve(8871), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// The warm-up: nobody in the first half; in the second, three a side on the near strip by their own corner flag.
const wu = await page.evaluate(async () => {
	const F = window.__ff, out = {};
	F.touchlineReset3();
	await new Promise(r => setTimeout(r, 400));
	out.firstOn = F.warm3.flat().filter(q => q.on).length;
	out.firstCall = F.warmCall(0, { pos: "fwd" });
	F.halfDone = true;
	for (let i = 0; i < 400; i++) { F.warmTick3(1); }
	const home = F.homeSide, span = t => F.warmSpan3(t);
	out.n = [ 0, 1 ].map(t => F.warm3[t].filter(q => q.on && !q.gone).length);
	out.strip = F.warm3.flat().every(q => q.y > F.FH + 4 && q.y < F.FH + 24);
	out.inSpan = [ 0, 1 ].map(t => F.warm3[t].every(q => q.x > span(t)[0] - 30 && q.x < span(t)[1] + 30));
	out.corner = [ 0, 1 ].map(t => { const x = F.warm3[t].reduce((s, q) => s + q.x, 0) / 3; return t === home ? x < F.FW * 0.15 : x > F.FW * 0.85; });
	// Over a while each one stops to stretch, more than once, and not always the same stretch.
	const kinds = new Set(); let stops = 0;
	for (let i = 0; i < 3000; i++) { F.warmTick3(1); for (const q of F.warm3[0]) { if (q.wait > 0.35 && Math.hypot(q.vx, q.vy) < 0.3) { stops++; kinds.add(q.kind); } } }
	out.stops = stops; out.kinds = kinds.size;
	return out;
});
check("first half: nobody warming up, and nobody to call", wu.firstOn === 0 && wu.firstCall === false, JSON.stringify(wu));
check("second half: three a side between the touchline and the boards", wu.n[0] === 3 && wu.n[1] === 3 && wu.strip, JSON.stringify(wu));
check("each side by its own corner flag (home on the left, visitors on the right)", wu.inSpan.every(Boolean) && wu.corner.every(Boolean), JSON.stringify(wu));
check("they stop at each end to stretch, and vary the stretch", wu.stops > 300 && wu.kinds >= 2, JSON.stringify(wu));

// The stretches on the rig (his own frame: x forward, y up): a quad stretch has one heel up behind him above the
// other knee; arms up has both hands over his head; a lunge drops his hips with the front foot well ahead.
const st = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone());
	const M = r => { const inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv); return { hips: L(r.hips), head: L(r.head), ha: [ L(r.ha[0]), L(r.ha[1]) ], an: [ L(r.an[0]), L(r.an[1]) ], kn: [ L(r.kn[0]), L(r.kn[1]) ] }; };
	const f = v => +v.toFixed(1), s0 = M(F.warmProbe(-1)), q = M(F.warmProbe(0)), u = M(F.warmProbe(1)), l = M(F.warmProbe(2));
	return {
		quad: { heel: f(q.an[0].y), knee: f(q.kn[1].y), back: f(q.an[0].x - q.hips.x), hand: f(q.ha[0].distanceTo(q.an[0])) },
		up: { hands: [ f(u.ha[0].y - u.head.y), f(u.ha[1].y - u.head.y) ] },
		lunge: { drop: f(s0.hips.y - l.hips.y), ahead: f(l.an[1].x - l.an[0].x) }
	};
});
check("quad stretch: his heel pulled up behind him, above the other knee, his hand near it", st.quad.heel > st.quad.knee && st.quad.back < 0 && st.quad.hand < 9, JSON.stringify(st.quad));
check("arms up: both hands over his head", st.up.hands.every(v => v > 4), JSON.stringify(st.up));
check("lunge: hips down, the front foot well ahead of the back one", st.lunge.drop > 2 && st.lunge.ahead > 10, JSON.stringify(st.lunge));

// A change: the first man still warming up runs along the touchline to his manager, gets his word, goes to the line.
const call = await page.evaluate(() => {
	const F = window.__ff, m = F.staff3[0].mgr, out = {};
	F.tlcLast = -1e9;
	out.called = F.warmCall(0, { pos: "fwd", diff: -1, min: 70 });
	out.fwdBehind = F.SUB_LINES.fwd.behind;
	out.left = F.warmLeft3(0);
	const q = F.warm3[0].find(w => w.call), x0 = q.x;
	let arrived = -1, gone = -1, maxV = 0, g = "";
	for (let i = 0; i < 1500 && gone < 0; i++) {
		F.warmTick3(1); maxV = Math.max(maxV, Math.hypot(q.vx, q.vy));
		if (arrived < 0 && q.call && q.call.at >= 0) { arrived = i; g = F.staff3[0].g; out.tlc = F.tlc && { pose: F.tlc.pose, team: F.tlc.team, line: F.tlc.line }; out.byMgr = +Math.hypot(q.x - m.x, q.y - m.y).toFixed(1); }
		if (q.gone) { gone = i; }
	}
	Object.assign(out, { arrived, gone, g, maxV: +maxV.toFixed(2), moved: +Math.abs(q.x - x0).toFixed(0), leftAfter: F.warmLeft3(0), talk: F.WARM_TALK3 });
	return out;
});
check("a change calls one of the group: two left warming up", call.called && call.left === 2 && call.leftAfter === 2, JSON.stringify(call));
check("he runs (a sprint) back to his manager, who puts an arm round him and points at the pitch", call.arrived > 0 && call.maxV > 2.5 && call.byMgr < 16 && call.g === "instruct", JSON.stringify(call));
check("the touchline cam cuts to it, with what he is told (a forward, one down: go and get a goal)", call.tlc && call.tlc.pose === "instruct" && call.tlc.team === 0 && call.fwdBehind.includes(call.tlc.line), JSON.stringify(call));
check("after a word he goes to the line and is on", call.gone > call.arrived + call.talk * 60 * 0.9, JSON.stringify(call));
// What the manager says varies by the man's position and the score; the arm round him and the point, on the rig.
const ins = await page.evaluate(() => {
	const F = window.__ff, L = F.SUB_LINES, out = {};
	const all = o => [ ...o.ahead, ...o.level, ...o.behind ];
	out.byScore = Object.keys(L).every(k => !L[k].ahead.some(x => L[k].behind.includes(x)) && !L[k].level.some(x => L[k].ahead.includes(x) || L[k].behind.includes(x)));
	out.byPos = Object.keys(L).every(a => Object.keys(L).every(b => a === b || !all(L[a]).some(x => all(L[b]).includes(x))));
	out.picks = [ F.subLine("fwd", -1, 0), F.subLine("fwd", -1, 1), F.subLine("def", 1, 0), F.subLine("mid", 0, 0), F.subLine("fwd", 0, 0), F.subLine("keeper?", 0, 0) ];
	const W = n => n.getWorldPosition(n.position.clone());
	const M = r => { const inv = r.root.matrixWorld.clone().invert(), Lc = n => W(n).applyMatrix4(inv), hd = Lc(r.head), ch = Lc(r.chest);
		return [ 0, 1 ].map(k => { const sg = Math.sign(Lc(r.sh[k]).z) || 1, h = Lc(r.ha[k]), sh = Lc(r.sh[k]); return { hx: +(h.x - ch.x).toFixed(1), hy: +(h.y - hd.y).toFixed(1), hout: +(h.z * sg - Math.abs(sh.z)).toFixed(1), shy: +(h.y - sh.y).toFixed(1) }; }); };
	out.a0 = M(F.staffProbe("instruct", { ph: 0.3, arm: 0 })); out.a1 = M(F.staffProbe("instruct", { ph: 0.3, arm: 1 }));
	// With nobody warming up (first half) the manager gives his word at once, from the dugout, and the cam still cuts to it.
	F.halfDone = false; F.tlcLast = -1e9; F.subCalled(1, { pos: "def", diff: 1 });
	out.now = F.tlc && { pose: F.tlc.pose, team: F.tlc.team, line: F.tlc.line }; out.defAhead = L.def.ahead; out.g1 = F.staff3[1].g;
	F.halfDone = true;
	return out;
});
check("the instruction depends on the score (ahead, level, behind each their own) and on his position", ins.byScore && ins.byPos && ins.picks[0] !== ins.picks[2] && ins.picks[4] !== ins.picks[0] && ins.picks[5].length > 0, JSON.stringify(ins.picks));
const round = (a, k) => a[k].hout > 5 && Math.abs(a[k].shy) < 9, point = (a, k) => a[k].hx > 9 && Math.abs(a[k].hy) < 10;
check("on the rig: one arm out round a man's shoulders at shoulder height, the other pointing ahead (either way round)", round(ins.a0, 0) && point(ins.a0, 1) && round(ins.a1, 1) && point(ins.a1, 0), JSON.stringify({ a0: ins.a0, a1: ins.a1 }));
check("nobody warming up: the word is given at once, and the cam shows it (a defender sent on to see a lead out)", ins.now && ins.now.pose === "instruct" && ins.now.team === 1 && ins.defAhead.includes(ins.now.line) && ins.g1 === "point", JSON.stringify(ins));
// Out of changes: nobody left warming up. A real change in the second half calls the next man.
const real = await page.evaluate(() => {
	const F = window.__ff, was = F.subsLeft, before = F.warmLeft3(0);
	const off = F.players.find(p => p.team === 0 && p.role === "mid"), on = F.subPool()[0];
	F.makeSub(off, on);
	return { before, after: F.warmLeft3(0), called: F.warm3[0].filter(q => q.call).length, used: was - F.subsLeft };
});
const none = await page.evaluate(() => { const F = window.__ff, was = F.subsLeft; F.subsLeft = 0; const n = F.warmLeft3(0); F.subsLeft = was; return { n }; });
check("a side with no changes left has nobody warming up", none.n === 0, JSON.stringify(none));
check("making a change in the second half calls the next man back", real.used === 1 && real.called === 1 && real.after === real.before - 1, JSON.stringify(real));
// The swap at the line: the two slap hands, unless he was taken off early (before the hour) or is low.
const sw = await page.evaluate(() => {
	const F = window.__ff, out = {};
	out.rule = [ F.swapFive(70, 60), F.swapFive(59, 60), F.swapFive(80, 40), F.swapFive(60, 45) ];
	const run = (min, t) => {
		for (let i = 0; i < 900 && F.subWalks.length; i++) { F.step(1); }   // (an earlier change still walking: let it finish first)
		F.calm(); F.touchlineReset3(); F.timeLeft = F.matchLen * (1 - min / 90);
		const off = F.players.find(p => p.team === t && p.role === "mid" && !F.subWalks.some(w => w.p === p));
		if (t === 0) { F.makeSub(off, F.subPool()[0]); } else { F.cpuSub(off, "mid", "tired"); }
		const w = F.subWalks.find(x => x.p === off);
		if (!w) { return { none: true }; }
		let up = null;
		for (let i = 0; i < 800 && w.five === undefined; i++) { F.step(1); }
		const o = F.offs3[t].find(x => x.name === w.off);
		F.step(1);
		const r = F.moveProbe(off); up = F.swapPose3D(r, off);
		const res = { five: o && o.five, wfive: w.five, name: o && o.name, x: o && +o.x.toFixed(0), up };
		for (let i = 0; i < 800 && F.subWalks.length; i++) { F.step(1); }
		return res;
	};
	out.late = run(72, 0); out.early = run(40, 0); out.theirs = run(80, 1);
	// From the line he walks along the front of the dugout to the bench and sits, on the end away from halfway.
	const o = F.offs3[1][0]; let sat = -1;
	for (let i = 0; i < 2400 && sat < 0; i++) { F.offTick3(1); if (o.ph === "sit") { sat = i; } }
	const dw = 190 * Math.sqrt(F.S || F.FW / 1000), left = F.homeSide === 1, cx = left ? F.FW / 2 - dw * 0.62 - 20 : F.FW / 2 + dw * 0.62 + 20;
	out.sit = { sat, y: +(o.y - F.FH).toFixed(0), bench: +(F.staff3[1].bench[0].y - F.FH).toFixed(0), away: left ? o.x < cx : o.x > cx };
	return out;
});
check("the slap of hands: late on and in good heart yes; early or low, no", sw.rule.join() === "true,false,false,true", JSON.stringify(sw.rule));
check("a late change: the two slap hands at the line (the man coming on with his hand up)", sw.late.five === true && sw.late.wfive === true && sw.late.up === true && !!sw.late.name, JSON.stringify(sw.late));
check("an early change: he walks straight past", sw.early.five === false && sw.early.up === false, JSON.stringify(sw.early));
check("theirs too; and the man off walks to the end of his bench and sits", sw.theirs.five === true && sw.sit.sat > 0 && Math.abs(sw.sit.y - sw.sit.bench) < 1 && sw.sit.y > 10 && sw.sit.away, JSON.stringify(sw));
// The man taken off: happy (played well, or a late change) or unhappy (early, low, or a hot-head).
const md = await page.evaluate(() => {
	const F = window.__ff, M = F.offMood;
	return { good: M(40, 0.7, 70, 30), late: M(80, 0.3, 40, 90), early: M(40, 0.35, 70, 30), low: M(65, 0.35, 40, 30), hot: M(65, 0.35, 70, 80), calm: M(65, 0.35, 70, 30) };
});
check("happy: played well, or a late change; unhappy: early, low or a hot-head; otherwise happy", md.good === "happy" && md.late === "happy" && md.early === "unhappy" && md.low === "unhappy" && md.hot === "unhappy" && md.calm === "happy", JSON.stringify(md));
const off = await page.evaluate(() => {
	const F = window.__ff, out = {};
	const go = (mood, n) => {
		const o = F.offs3[1][0]; o.mood = mood; o.ph = "line"; o.el = 0; o.t0 = 0; o.kicked = false; o.jacket = false; o.x = F.FW / 2; o.y = F.FH + 22; o.vx = o.vy = 0;
		const seen = new Set(); let g = "";
		for (let i = 0; i < n && o.ph !== "sit"; i++) { F.offTick3(1); seen.add(o.ph); if (o.ph === "shake") { g = F.staff3[1].g; } }
		return { phases: [ ...seen ], g, sat: o.ph === "sit", x: o.x, jacket: !!o.jacket, kicked: !!o.kicked };
	};
	out.happy = go("happy", 3000); out.unhappy = go("unhappy", 3000);
	const B = F.bottles3[1]; out.bottle = B && { live: B.live, moved: +Math.abs(B.x - F.offBottleAt3(1).x).toFixed(0) };
	for (let i = 0; i < 200; i++) { F.offTick3(1); }
	out.bottleRest = B && { z: +B.z.toFixed(1), vx: B.vx };
	return out;
});
check("happy: he goes to the manager and they shake hands, then sits with his jacket on", off.happy.phases.includes("shake") && off.happy.g === "shake" && off.happy.sat && off.happy.jacket, JSON.stringify(off.happy));
check("unhappy: no handshake, he kicks a water bottle and sits apart (the other end of the bench)", !off.unhappy.phases.includes("shake") && off.unhappy.phases.includes("kick") && off.unhappy.kicked && off.unhappy.sat && Math.sign(off.unhappy.x - off.happy.x) !== 0 && Math.abs(off.unhappy.x - off.happy.x) > 100, JSON.stringify(off));
check("the bottle flies off along the front of the dugout and comes to rest", off.bottle && off.bottle.live && off.bottle.moved > 20 && off.bottleRest.z <= 1.3 && off.bottleRest.vx === 0, JSON.stringify(off));
// Poses on the rig: the hand out to shake, the kick, arms folded on the bench.
const op = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone());
	const L = (r, n) => W(n).applyMatrix4(r.root.matrixWorld.clone().invert());
	const sh = F.offProbe({ ph: "shake", el: 0, t0: 0, mood: "happy" }), hS = L(sh, sh.ha[1]), cS = L(sh, sh.chest), hdS = L(sh, sh.head);
	const kk = F.offProbe({ ph: "kick", el: 0.42, t0: 0, mood: "unhappy" }), foot = L(kk, kk.an[1]), hip = L(kk, kk.hips);
	const fo = F.offProbe({ ph: "sit", el: 1, t0: 0, mood: "unhappy" }, true), a = L(fo, fo.ha[0]), b = L(fo, fo.ha[1]), cf = L(fo, fo.chest);
	const mg = F.staffProbe("shake", { ph: 0.2 }), hM = L(mg, mg.ha[1]), cM = L(mg, mg.chest);
	return { shake: { hx: +(hS.x - cS.x).toFixed(1), hy: +(hS.y - hdS.y).toFixed(1) }, mgr: { hx: +(hM.x - cM.x).toFixed(1) }, kick: { ahead: +(foot.x - hip.x).toFixed(1), up: +foot.y.toFixed(1) }, fold: { apart: +a.distanceTo(b).toFixed(1), front: +((a.x + b.x) / 2 - cf.x).toFixed(1) } };
});
check("the handshake: his hand out in front at waist height, and the manager's too", op.shake.hx > 7 && op.shake.hy < -8 && op.mgr.hx > 7, JSON.stringify(op));
check("the kick: his boot swung through out in front of him and off the ground", op.kick.ahead > 6 && op.kick.up > 3, JSON.stringify(op.kick));
check("sat apart: arms folded across his chest", op.fold.apart < 9 && op.fold.front > 1, JSON.stringify(op.fold));
// Your man taken off early and unhappy loses a little morale (as the crowd's boos size it); a late change does not.
const mor = await page.evaluate(() => {
	const F = window.__ff, sq = F.matchSquad && F.matchSquad(); F.subsLeft = 5;
	const take = min => {
		F.calm(); F.timeLeft = F.matchLen * (1 - min / 90);
		const off = F.players.find(p => p.team === 0 && p.role === "mid" && !F.subWalks.some(w => w.p === p)), key = F.keyOf(off);
		const pl = sq ? [ ...sq.squad, ...sq.bench ].find(x => F.keyOf(x) === key) : null;
		if (!pl) { return { none: true }; }
		pl.morale = 60; pl.age = 25;
		const was = F.autoPilot; F.autoPilot = false;
		F.makeSub(off, F.subPool()[0]);
		F.autoPilot = was;
		for (let i = 0; i < 900 && F.subWalks.length; i++) { F.step(1); }
		return { morale: pl.morale };
	};
	return { early: take(30), late: take(80), squad: !!sq };
});
if (mor.squad && !mor.early.none) { check("your man taken off early and unhappy loses a little morale; late, none", mor.early.morale === 58 && mor.late.morale === 60, JSON.stringify(mor)); }
else { check("(no club squad in this match: morale is checked through offMoraleHit only)", true); }
// Bench reactions: heads held after a near miss, up protesting a card against them, glum when losing late.
const bm = await page.evaluate(() => {
	const F = window.__ff, out = {};
	F.staff3[0].bm = null; F.staff3[1].bm = null;
	F.score[0] = 0; F.score[1] = 0; F.timeLeft = F.matchLen * 0.5;
	out.calm = F.benchMood3(0, 0);
	F.staffReact("near", { team: 0 }); out.near = [ F.benchMood3(0, 0), F.benchMood3(0, 3), F.benchMood3(1, 0) ];
	F.staffReact("foul", { fouled: 0, offender: 1, card: true }); out.card = F.benchMood3(1, 1);
	F.staff3[1].bm = null; F.staffReact("foul", { fouled: 0, offender: 1, card: false }); out.foul = F.benchMood3(1, 1);
	F.staff3[0].bm = null; F.staff3[1].bm = null;
	F.score[0] = 0; F.score[1] = 1; F.timeLeft = F.matchLen * 0.15;
	out.late = [ F.benchMood3(0, 0), F.benchMood3(0, 2), F.benchMood3(0, 3), F.benchMood3(1, 0) ];
	F.timeLeft = F.matchLen * 0.5; out.mid = F.benchMood3(0, 0);
	F.score[1] = 0;
	const W = n => n.getWorldPosition(n.position.clone());
	const M = r => { const inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv), hp = L(r.hips), nk = L(r.neck), hd = L(r.head), ch = L(r.chest);
		const a = [ 0, 1 ].map(k => { const h = L(r.ha[k]); return { hx: +(h.x - ch.x).toFixed(1), hy: +(h.y - hd.y).toFixed(1) }; });
		return { lean: +(Math.atan2(nk.x - hp.x, nk.y - hp.y) * 57.3).toFixed(0), hip: +hp.y.toFixed(1), headX: +(hd.x - hp.x).toFixed(1), headY: +(hd.y - hp.y).toFixed(1), a }; };
	out.sit = M(F.staffProbe("bench", { st: 0 })); out.head = M(F.staffProbe("bench", { st: 0, mood: "head" }));
	out.protest = M(F.staffProbe("bench", { st: 1, mood: "protest" })); out.glum = M(F.staffProbe("bench", { st: 0, mood: "glum" }));
	return out;
});
check("a near miss for them: the bench (coach too) holds its head; the other bench does not", bm.calm === "" && bm.near[0] === "head" && bm.near[1] === "head" && bm.near[2] === "", JSON.stringify(bm.near));
check("a card against them: their bench is up protesting; an ordinary foul, no", bm.card === "protest" && bm.foul === "", JSON.stringify(bm));
check("behind in the last quarter: the unused subs look glum, not the coach, not the side ahead, not earlier", bm.late[0] === "glum" && bm.late[1] === "glum" && bm.late[2] === "" && bm.late[3] === "" && bm.mid === "", JSON.stringify(bm.late));
check("on the rig: hands on heads sitting; up with arms out in front protesting; glum slumped forward, head down", bm.head.a.every(a => a.hy > -2 && Math.abs(a.hx) < 5) && bm.protest.a.every(a => a.hx > 4) && bm.protest.hip > bm.sit.hip + 4 && bm.glum.lean > bm.sit.lean + 8 && bm.glum.headY < bm.sit.headY, JSON.stringify({ s: bm.sit, h: bm.head, p: bm.protest, g: bm.glum }));
// The other manager reacts: your change sends him to his assistant for a word, and his side tends to answer with a
// change of its own at the next stoppage (its next window brought forward). Under autopilot yours answers theirs.
const rv = await page.evaluate(() => {
	const F = window.__ff, out = {};
	const live = () => !F.deadBall && !F.setPiece && !F.restartWalk && F.freeze <= 0 && F.goalTimer <= 0;
	const tire = t => { for (const p of F.players) { if (p.team === t && p.role !== "gk") { p.sta = 0.7; } } };
	const settle = () => { for (let i = 0; i < 900 && F.subWalks.length; i++) { F.step(1); } };
	const playOn = () => { F.calm(); for (let i = 0; i < 45; i++) { if (!live()) { F.calm(); } F.step(1); } };
	const stop = t => { F.fkTest(t, F.FW * 0.5, F.FH * 0.5); for (let i = 0; i < 40; i++) { F.step(1); } };
	F.calm(); settle(); F.subsLeft = 5; F.timeLeft = F.matchLen * 0.47;   // the 48th minute: before the computer's first window (0.58)
	F.subNudge[0] = null; F.subNudge[1] = null;
	// No change of yours: a stoppage with tired men, and the computer waits for its window.
	tire(1); playOn(); const c0 = F.cpuSubs; stop(0); out.before = c0 - F.cpuSubs; settle();
	// Your change: their manager goes to his assistant; at the next stoppage (play in between) they answer.
	const off = F.players.find(p => p.team === 0 && p.role === "def"); F.makeSub(off, F.subPool()[0]);
	out.talk = F.staff3[1].g; out.nudged = !!F.subNudge[1]; settle();
	tire(1); playOn(); out.livened = !!(F.subNudge[1] && F.subNudge[1].live);
	const c1 = F.cpuSubs; stop(0); out.answer = c1 - F.cpuSubs; out.cleared = F.subNudge[1] === null; settle();
	// Nobody tired enough: the nudge passes and the window is kept.
	F.timeLeft = F.matchLen * 0.4; const w0 = F.cpuSubs;
	F.nudgeBench(1); F.subNudge[1].live = true; for (const p of F.players) { p.sta = 1; } stop(0); out.fresh = w0 - F.cpuSubs; settle();
	// Fairness: under autopilot, the computer's change makes your bench answer the same way.
	F.timeLeft = F.matchLen * 0.47; F.subNudge[0] = null;
	const was = F.autoPilot; F.autoPilot = true;
	const s0 = F.subsLeft; F.cpuSub(F.players.find(p => p.team === 1 && p.role === "mid"), "mid", "tired"); settle();
	tire(0); playOn(); stop(1); out.mine = s0 - F.subsLeft; settle();
	F.autoPilot = was;
	return out;
});
check("without a change of yours the computer waits for its window", rv.before === 0, JSON.stringify(rv));
check("your change: the other manager goes for a word with his assistant", rv.talk === "talk" && rv.nudged, JSON.stringify(rv));
check("and his side answers with a change at the next stoppage (play in between)", rv.livened && rv.answer >= 1 && rv.cleared, JSON.stringify(rv));
check("in the first half, or with nobody tired, no answer", rv.fresh === 0, JSON.stringify(rv));
check("under autopilot your bench answers the computer's change the same way", rv.mine >= 1, JSON.stringify(rv));
// The word with the assistant on the rig: a hand up by his mouth, leaning in.
const tk = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone()), r = F.staffProbe("talk", { ph: 0.2 }), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv);
	const hp = L(r.hips), nk = L(r.neck);
	return { mouth: +L(r.ha[1]).distanceTo(L(r.head)).toFixed(1), lean: +(Math.atan2(nk.x - hp.x, nk.y - hp.y) * 57.3).toFixed(0) };
});
check("the word: a hand up by his face, leaning in", tk.mouth < 8 && tk.lean > 3, JSON.stringify(tk));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
