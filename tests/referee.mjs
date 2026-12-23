// Run: node tests/referee.mjs   (the referee: advantage and the late booking, his signals measured on the rig)
import { launch, serve, tally, loaded, kickedOff } from "./_env.mjs";
const server = serve(8887), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// A side attacking in the other half: a midfielder on the ball, a forward up with him, nobody of theirs close but the
// man who fouls him. window.__refSetup(t) puts that on the pitch for side t and returns the three.
await page.evaluate(() => {
	window.__refSetup = (t, o = {}) => {
		const F = window.__ff, b = F.ball;
		F.calm(); F.advNow = null;
		const mine = F.outfield(t), theirs = F.outfield(1 - t), gx = F.attackX(t), sx = gx === F.FW ? 1 : -1;
		const car = mine.find(p => p.role === "mid"), mate = mine.find(p => p.role === "fwd" && p !== car), off = theirs.find(p => p.role === "mid");
		car.x = F.FW / 2 + sx * F.FW * (o.deep ?? 0.15); car.y = F.FH / 2 - 150;
		mate.x = car.x + sx * 140; mate.y = car.y + 70;
		off.x = car.x - sx * 18; off.y = car.y + 4;
		for (const q of F.players) { if (q.team !== t && q !== off && Math.hypot(q.x - car.x, q.y - car.y) < 90) { q.y = car.y + 260; } }
		for (const q of F.players) { q.vx = q.vy = 0; q.fall = 0; }
		car.vx = sx * 2;   // running on with it
		b.owner = car; b.x = car.x + sx * 8; b.y = car.y; b.z = 0; b.vx = b.vy = b.vz = 0;
		return { car, mate, off };
	};
	// Math.random held at one value while f runs (the referee's odds, the card's), then given back.
	window.__fixed = (v, f) => { const R = Math.random; Math.random = () => v; try { return f(); } finally { Math.random = R; } };
});

// Out of the box (test mode, nothing asked): every foul stops play, as it always did.
const off0 = await page.evaluate(() => {
	const F = window.__ff, { car, off } = window.__refSetup(0);
	window.__fixed(0.5, () => F.commitFoul(off, car, false));
	return { set: F.setPiece && F.setPiece.kind, adv: !!F.advNow, live: F.refLive };
});
check("in the test mode the referee plays no advantage unless a check asks (every foul stops play)", off0.live === false && off0.set === "free" && !off0.adv, JSON.stringify(off0));

// R1 advantage: a foul in their half, the attack on: play goes on, arms out the way of play, "Advantage".
const adv = await page.evaluate(() => {
	const F = window.__ff, out = {};
	F.refLive = true;
	for (const t of [ 0, 1 ]) {
		const { car, off } = window.__refSetup(t), s0 = F.refStats.adv;
		window.__fixed(0.05, () => F.commitFoul(off, car, false));   // 0.05: under the odds of advantage, and of a yellow (0.1)
		const A = F.advNow, S = F.refSig;
		out[t] = { set: F.setPiece ? F.setPiece.kind : null, adv: F.refStats.adv - s0, book: A && A.book, down: car.fall > 0, owner: F.ball.owner === car, sig: S && S.kind, way: S && Math.sign(S.x - car.x) === Math.sign(F.attackX(t) - F.FW / 2), fx: F.fx ? F.fx.some(f => f.label === "Advantage") : null };
		F.advNow = null;
	}
	return out;
});
check("advantage: play goes on, the man fouled keeps the ball on his feet (for either side)", [ 0, 1 ].every(t => adv[t].set === null && adv[t].adv === 1 && !adv[t].down && adv[t].owner), JSON.stringify(adv));
check("the referee signals it (arms out, the way play goes) and a small Advantage note shows", [ 0, 1 ].every(t => adv[t].sig === "adv" && adv[t].way), JSON.stringify(adv));

// No advantage: in their own half, from behind, in the box (a penalty), or with the man about to be closed down.
const no = await page.evaluate(() => {
	const F = window.__ff, out = {};
	const run = (name, setup, behind = false) => { const s = window.__refSetup(0, setup.o || {}); if (setup.f) { setup.f(s); } window.__fixed(behind ? 0.3 : 0.05, () => F.commitFoul(s.off, s.car, behind)); out[name] = F.setPiece ? F.setPiece.kind : null; F.advNow = null; };   // (0.3 from behind: no straight red, the sides stay whole)
	run("ownHalf", { o: { deep: -0.15 } });
	run("behind", {}, true);
	run("box", { f: s => { const gx = F.attackX(0); s.car.x = gx - 60; s.car.y = F.FH / 2; s.off.x = s.car.x - 18; s.off.y = s.car.y; F.ball.x = s.car.x; F.ball.y = s.car.y; } });
	run("closed", { f: s => { const q = F.outfield(1).find(p => p !== s.off && p.role === "def"); q.x = s.car.x + 15; q.y = s.car.y + 8; } });
	run("still", { f: s => { s.car.vx = 0; } });
	run("alone", { f: s => { s.mate.x = s.car.x - (F.attackX(0) === F.FW ? 300 : -300); for (const q of F.outfield(0)) { if (q !== s.car && Math.hypot(q.x - s.car.x, q.y - s.car.y) < 300) { q.y = s.car.y > F.FH / 2 ? 30 : F.FH - 30; q.x = F.FW / 2 - (F.attackX(0) === F.FW ? 250 : -250); } } } });
	return out;
});
check("no advantage in his own half, from behind, in the box (a penalty), with a man on him, standing still or with nobody up with him", no.ownHalf === "free" && no.behind === "free" && no.box === "pen" && no.closed === "free" && no.still === "free" && no.alone === "free", JSON.stringify(no));

// It stands: the side keeps the ball past a second and a half; at the next stoppage the man is booked.
const late = await page.evaluate(() => {
	const F = window.__ff, { car, off } = window.__refSetup(0), y0 = off.yellow || 0, l0 = F.matchLog.length;
	window.__fixed(0.05, () => F.commitFoul(off, car, false));
	F.advNow.at -= 120;   // the attack has gone on
	F.step(1);
	const still = !!F.advNow && !F.setPiece;
	F.throwTest(0, F.FW / 2, true);   // the ball goes out
	F.step(1);
	const ev = F.matchLog.slice(l0).find(e => e.kind === "yellow");
	return { still, yellow: (off.yellow || 0) - y0, ev: ev && ev.text, pending: !!F.advNow, late: F.refStats.late };
});
check("the advantage stands; at the next stoppage the referee books the man (a yellow, noted as after advantage)", late.still && late.yellow === 1 && /after advantage/.test(late.ev || "") && !late.pending, JSON.stringify(late));

// Brought back: they lose the ball at once, so it is the free kick, where the foul was, the card as decided then.
const back = await page.evaluate(() => {
	const F = window.__ff, { car, off } = window.__refSetup(0), y0 = off.yellow || 0, b0 = F.refStats.back;
	window.__fixed(0.5, () => F.commitFoul(off, car, false));   // 0.5: advantage (under 0.8), no card (over 0.1)
	const A = F.advNow, spot = A && { ...A.spot };
	F.ball.owner = off;   // gone at once
	F.step(1);
	const sp = F.setPiece;
	return { had: !!A, set: sp && sp.kind, team: sp && sp.team, at: sp && spot ? +Math.hypot(sp.spot.x - spot.x, sp.spot.y - spot.y).toFixed(1) : null, yellow: (off.yellow || 0) - y0, back: F.refStats.back - b0, down: car.fall > 0 };
});
check("they lose it at once: back for the free kick to the side fouled, from the spot of the foul", back.had && back.set === "free" && back.team === 0 && back.at < 1 && back.back === 1 && !back.down && back.yellow === 0, JSON.stringify(back));
await page.evaluate(() => { window.__ff.calm(); window.__ff.refLive = false; });

// The signal on the rig (his own frame: x forward, y up): both hands out in front, about shoulder height, apart.
const pose = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone());
	const M = r => { const inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv); return { ch: L(r.chest), hd: L(r.head), sh: [ L(r.sh[0]), L(r.sh[1]) ], ha: [ L(r.ha[0]), L(r.ha[1]) ] }; };
	const f = v => +v.toFixed(1), a = M(F.refProbe("adv", 0.5)), z = M(F.refProbe("none", 0.5));
	return {
		adv: { ahead: [ f(a.ha[0].x - a.ch.x), f(a.ha[1].x - a.ch.x) ], up: [ f(a.ha[0].y - a.sh[0].y), f(a.ha[1].y - a.sh[1].y) ], apart: f(Math.abs(a.ha[0].z - a.ha[1].z)) },
		rest: { ahead: [ f(z.ha[0].x - z.ch.x), f(z.ha[1].x - z.ch.x) ] }
	};
});
check("advantage on the rig: both arms out in front at shoulder height, hands apart", pose.adv.ahead.every(v => v > 9) && pose.adv.up.every(v => Math.abs(v) < 7) && pose.adv.apart > 5.5 && pose.rest.ahead.every(v => v < 8), JSON.stringify(pose));

// P1 appeals. The flag goes up for offside: two or three defenders have an arm up, turned to the referee.
const offs = await page.evaluate(async () => {
	const F = window.__ff;
	const n0 = F.appealStats.n;
	for (let k = 0; k < 4 && F.appealStats.n === n0; k++) {   // (now and then the pass does not reach him: again)
		F.calm(); F.appealStats.last = null;
		F.offsideTest(30, 1);
		for (let i = 0; i < 240 && F.appealStats.n === n0; i++) { F.step(1); }
	}
	const L = F.appealStats.last, men = F.players.filter(p => p.appealAt !== undefined && F.frame - p.appealAt < 5);
	await new Promise(r => setTimeout(r, 400));   // a few drawn frames
	const W = n => n.getWorldPosition(n.position.clone()), up = men.map(p => { const r = F.G3.fig.rigOf.get(p); return r ? +(W(r.ha[1]).y - W(r.head).y).toFixed(1) : null; });
	return { kind: L && L.kind, team: L && L.team, men: men.length, teams: [ ...new Set(men.map(p => p.team)) ], up, set: F.setPiece && F.setPiece.kind };
});
check("offside given: two or three defenders appeal, an arm up above the head", offs.kind === "offside" && offs.team === 0 && offs.men >= 2 && offs.men <= 3 && offs.teams.join() === "0" && offs.up.every(v => v !== null && v > 3), JSON.stringify(offs));

// Down off the bar onto the line: the attackers want the goal (the shooter's side), and "Over the line?" shows.
const bar = await page.evaluate(() => {
	const F = window.__ff, b = F.ball, gx = F.attackX(0), sx = gx === F.FW ? 1 : -1;
	F.calm(); b.owner = null; F.appealStats.last = null;   // (one appeal at a time: the offside one just now would hold this back)
	const by = F.outfield(0).find(p => p.role === "fwd"); by.x = gx - sx * 120; by.y = F.FH / 2;
	b.lastBy = by; b.shot = true; b.kickedAt = F.frame; b.x = gx - sx * 2; b.y = F.FH / 2 + 10; b.z = 58; b.vx = sx * 6; b.vy = 0; b.vz = 0;
	const n0 = F.appealStats.n;
	for (let i = 0; i < 4 && F.appealStats.n === n0; i++) { F.stepBallTest(); }
	const L = F.appealStats.last;
	return { n: F.appealStats.n - n0, kind: L && L.kind, team: L && L.team, wood: b.wood };
});
check("down off the bar: the attackers appeal for a goal", bar.n === 1 && bar.kind === "line" && bar.team === 0 && bar.wood === "bar", JSON.stringify(bar));

// A hot-head appealing at a stoppage runs at the referee (drawn only: where he is in the match does not change);
// a calm man stays where he is with his arm up.
const run = await page.evaluate(async () => {
	const F = window.__ff, fig = F.G3.fig, ref = F.officials[0];
	F.calm();
	const t = 1, at = { x: ref.x + 30, y: ref.y };
	const men = F.outfield(t).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
	const taker = F.outfield(1 - t)[0];
	F.fkTest(1 - t, taker.x, taker.y); F.freeze = 600;   // play stopped for a free kick, held
	const sim = men.slice(0, 3).map(p => [ p.x, p.y ]);
	men[0].temper = 90; for (const p of men.slice(1, 3)) { p.temper = 30; }
	await new Promise(r => setTimeout(r, 200));
	const pos = p => { const r = fig.rigOf.get(p); return r ? [ r.root.position.x, r.root.position.z ] : null; };
	const before = men.slice(0, 3).map(pos);
	F.appealStats.last = null;
	const who = F.appeal(t, "var", at);
	await new Promise(r => setTimeout(r, 700));
	const mid = men.slice(0, 3).map(pos), rp = fig.rigOf.get(ref), rw = rp ? [ rp.root.position.x, rp.root.position.z ] : null;
	const moved = mid.map((m, i) => (m && before[i] ? +Math.hypot(m[0] - before[i][0], m[1] - before[i][1]).toFixed(1) : null));
	const toRef = [ before[0], mid[0] ].map(m => (m && rw ? +Math.hypot(m[0] - rw[0], m[1] - rw[1]).toFixed(1) : null));
	const still = men.slice(0, 3).every((p, i) => p.x === sim[i][0] && p.y === sim[i][1]);
	for (const p of men.slice(0, 3)) { delete p.temper; }
	F.freeze = 0; F.calm();
	return { n: who.length, run: who.map(p => !!p.apRun), moved, toRef, still };
});
check("a hot-head runs at the referee at a stoppage; the calm ones stay put; nobody moves in the match itself", run.n >= 2 && run.run[0] && !run.run[1] && run.moved[0] > 20 && run.moved[1] < 3 && run.toRef[1] < run.toRef[0] - 20 && run.still, JSON.stringify(run));

// R2 a word before the card: a foul that only just misses a yellow gets a word the first time, a yellow the second.
const word = await page.evaluate(() => {
	const F = window.__ff, out = [];
	F.refLive = true;
	const foul = (pick, v) => { const s = window.__refSetup(0, { deep: -0.15 }), off = pick(s); const y0 = off.yellow || 0; window.__fixed(v, () => F.commitFoul(off, s.car, false)); const S = F.refSigNext || F.refSig; out.push({ name: off.name, yellow: (off.yellow || 0) - y0, warned: !!off.warned, sig: S && S.kind, set: F.setPiece && F.setPiece.kind }); return off; };
	const close = 0.1 * 0.99 + 0.01, clear = 0.3;   // the card's odds for an ordinary foul are 0.1
	const a = foul(s => s.off, close);
	foul(() => a, close);
	const b = foul(s => F.outfield(1).find(p => p !== a && p.role === "def"), clear);
	foul(() => b, clear);
	F.refLive = false;
	return { out, stats: { warn: F.refStats.warn, warnBook: F.refStats.warnBook } };
});
check("a close one, his first: no card, a last warning (the referee calls him over), and the free kick", word.out[0].yellow === 0 && word.out[0].warned && word.out[0].sig === "word" && word.out[0].set === "free", JSON.stringify(word));
check("the second close one from the same man is a yellow; a clear non-booking foul is never a warning", word.out[1].yellow === 1 && word.out[2].yellow === 0 && !word.out[2].warned && !word.out[3].warned && word.stats.warn >= 1 && word.stats.warnBook >= 1, JSON.stringify(word));
const fing = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone()), r = F.refProbe("word", 0.5), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv);
	const h = L(r.ha[1]), sh = L(r.sh[1]), el = L(r.el[1]), ch = L(r.chest);
	return { up: +(h.y - sh.y).toFixed(1), fore: +((h.y - el.y) / h.distanceTo(el)).toFixed(2), ahead: +(h.x - ch.x).toFixed(1) };
});
check("the word on the rig: his right forearm upright in front of him, the finger above his shoulder", fing.up > 2 && fing.fore > 0.8 && fing.ahead > 4, JSON.stringify(fing));

// R3 a penalty given: three or four of the side punished run at the referee and surround him; he backs away; a
// hot-head among them gets booked for dissent; then they walk back to their places and the penalty is taken.
const crowd = await page.evaluate(() => {
	const F = window.__ff, out = {};
	F.refLive = true;
	const s = window.__refSetup(0), gx = F.attackX(0), sx = gx === F.FW ? 1 : -1;
	s.car.x = gx - sx * 70; s.car.y = F.FH / 2 + 20; s.off.x = s.car.x - sx * 18; s.off.y = s.car.y; F.ball.x = s.car.x; F.ball.y = s.car.y;
	const hot = F.outfield(1).filter(p => p !== s.off).sort((a, b) => Math.hypot(a.x - s.car.x, a.y - s.car.y) - Math.hypot(b.x - s.car.x, b.y - s.car.y))[0];
	hot.temper = 92; const y0 = hot.yellow || 0, c0 = F.refStats.crowd || 0;
	window.__fixed(0.3, () => F.commitFoul(s.off, s.car, false));   // 0.3: no card for the foul, and the referee loses patience
	const C = F.refCrowdNow;
	out.start = { kind: F.freezeKind, set: F.setPiece && F.setPiece.kind, men: C ? C.men.length : 0, team: C ? [ ...new Set(C.men.map(m => m.p.team)) ].join() : "", n: (F.refStats.crowd || 0) - c0, sig: F.refSig && F.refSig.kind, next: F.refSigNext && F.refSigNext.kind };
	const c = C && { ...C.c };
	let close = 0, back = 0;
	for (let i = 0; i < 148; i++) { F.step(1); if (C && i >= 90) { const at = F.refCrowdAt(C); close = Math.max(close, C.men.filter(m => Math.hypot(m.p.x - at.x, m.p.y - at.y) < 48).length); back = +Math.hypot(at.x - c.x, at.y - c.y).toFixed(0); } }
	for (let i = 0; i < 400 && F.refCrowdNow; i++) { F.step(1); }
	const home = C ? C.men.every(m => Math.hypot(m.p.x - m.x, m.p.y - m.y) < 1) : false;
	const ev = F.matchLog.filter(e => e.kind === "yellow").pop();
	out.mid = { close, back };
	out.end = { done: !F.refCrowdNow, kind: F.freezeKind, freeze: F.freeze, set: F.setPiece && F.setPiece.kind, home, booked: (hot.yellow || 0) - y0, why: ev && ev.text, loud: C && C.loud === hot };
	delete hot.temper;
	// A red card: the same, round the referee where he shows it.
	const t2 = F.players.filter(p => p.team === 1).length >= F.players.filter(p => p.team === 0).length ? 0 : 1;   // fouled by the side with more men left (a side is never taken below seven)
	const s2 = window.__refSetup(t2, { deep: -0.1 }), c1 = F.refStats.crowd || 0;
	s2.car.injured = true;   // (so nobody is hurt: a stretcher would wait first)
	window.__fixed(0.01, () => F.commitFoul(s2.off, s2.car, true));   // from behind, 0.01: a straight red
	s2.car.injured = false;
	const C2 = F.refCrowdNow;
	out.red = { sent: !F.players.includes(s2.off), n: (F.refStats.crowd || 0) - c1, team: C2 ? [ ...new Set(C2.men.map(m => m.p.team)) ].join() === String(1 - t2) : false };
	for (let i = 0; i < 400 && F.refCrowdNow; i++) { F.step(1); }
	F.refLive = false; F.calm();
	return out;
});
check("a penalty: three or four of the side punished crowd the referee (a stoppage of its own); he points to the spot, then palms out", crowd.start.kind === "crowd" && crowd.start.set === "pen" && crowd.start.men >= 3 && crowd.start.men <= 4 && crowd.start.team === "1" && crowd.start.n === 1 && crowd.start.sig === "pen" && crowd.start.next === "calm", JSON.stringify(crowd));
check("they surround him as he backs away", crowd.mid.close >= 3 && crowd.mid.back > 25, JSON.stringify(crowd.mid));
check("the hot-head is booked for dissent; then all walk back to their places and the penalty goes on", crowd.end.done && crowd.end.kind === "free" && crowd.end.freeze > 0 && crowd.end.set === "pen" && crowd.end.home && crowd.end.booked === 1 && /dissent/.test(crowd.end.why || "") && crowd.end.loud, JSON.stringify(crowd.end));
check("a red card: they crowd him too", crowd.red.sent && crowd.red.n === 1 && crowd.red.team, JSON.stringify(crowd.red));
const calm = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone()), r = F.refProbe("calm", 0.5), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv);
	const ch = L(r.chest), hd = L(r.head);
	return { ahead: [ 0, 1 ].map(k => +(L(r.ha[k]).x - ch.x).toFixed(1)), below: [ 0, 1 ].map(k => +(hd.y - L(r.ha[k]).y).toFixed(1)) };
});
check("backing off on the rig: both palms out in front of his chest", calm.ahead.every(v => v > 6) && calm.below.every(v => v > 2), JSON.stringify(calm));

// R4 body language. A penalty: a firm straight arm to the spot. A free kick: the whistle and a point the way play goes
// (straight up for an indirect one). Late in added time a look at his watch; at the whistle, arms crossed, then the tunnel.
const body = await page.evaluate(() => {
	const F = window.__ff, out = {};
	F.calm(); F.penTest(0); out.pen = F.refSig && { kind: F.refSig.kind, at: +Math.hypot(F.refSig.x - F.setPiece.taker.x, F.refSig.y - F.setPiece.taker.y).toFixed(0) };
	F.calm(); const q = F.outfield(1)[2]; F.fkTest(1, F.FW / 2, F.FH / 2); out.fk = F.refSig && { kind: F.refSig.kind, way: Math.sign(F.refSig.x - F.FW / 2) === Math.sign(F.attackX(1) - F.FW / 2) };
	F.calm(); F.fkTest(0, F.FW / 2, F.FH / 2, true); out.ifk = F.refSig && F.refSig.kind;
	F.calm();
	const st = F.stall; F.stall = 4.95; let w = null;
	for (let i = 0; i < 280 && !w; i++) { F.step(1); const S = F.refSig; if (S && S.kind === "watch") { w = S.kind; } }
	out.watch = w; F.stall = st;
	F.state = "half"; F.step(1); out.time = F.refSig && F.refSig.kind; F.state = "play"; F.step(1); F.calm();
	const W = n => n.getWorldPosition(n.position.clone());
	const M = kind => { const r = F.refProbe(kind, 0.3), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv); return { hd: L(r.head), ch: L(r.chest), sh: [ L(r.sh[0]), L(r.sh[1]) ], el: [ L(r.el[0]), L(r.el[1]) ], ha: [ L(r.ha[0]), L(r.ha[1]) ] }; };
	const f = v => +v.toFixed(2);
	const p = M("pen"), k = M("fk"), i = M("ifk"), wt = M("watch"), tm = M("time");
	out.rig = {
		pen: { ahead: f(p.ha[1].x - p.ch.x), down: f(p.sh[1].y - p.ha[1].y), straight: f(p.sh[1].distanceTo(p.ha[1]) / (p.sh[1].distanceTo(p.el[1]) + p.el[1].distanceTo(p.ha[1]))), other: f(p.ha[0].x - p.ch.x) },
		fk: { mouth: f(k.ha[0].distanceTo(k.hd)), up: f(k.ha[1].y - k.sh[1].y), ahead: f(k.ha[1].x - k.ch.x) },
		ifk: { up: f(i.ha[1].y - i.hd.y) },
		watch: { hands: f(wt.ha[0].distanceTo(wt.ha[1])), ahead: f((wt.ha[0].x + wt.ha[1].x) / 2 - wt.ch.x), low: f(wt.hd.y - wt.ha[0].y) },
		time: { over: [ f(tm.ha[0].y - tm.hd.y), f(tm.ha[1].y - tm.hd.y) ], crossed: f(Math.abs(tm.ha[0].z - tm.ha[1].z)) }
	};
	return out;
});
check("a penalty: the referee points to the spot, a firm straight arm (down to it), the other at his side", body.pen && body.pen.kind === "pen" && body.pen.at < 2 && body.rig.pen.ahead > 9 && body.rig.pen.down > 1 && body.rig.pen.straight > 0.97 && body.rig.pen.other < 5, JSON.stringify(body));
check("a free kick: the whistle at his mouth and an arm up the way play goes; straight up for an indirect one", body.fk && body.fk.kind === "fk" && body.fk.way && body.ifk === "ifk" && body.rig.fk.mouth < 8 && body.rig.fk.up > 2 && body.rig.fk.ahead > 4 && body.rig.ifk.up > 4, JSON.stringify({ fk: body.fk, ifk: body.ifk, rig: body.rig.fk, irig: body.rig.ifk }));
check("time: a look at his watch late in added time (wrist up, the other hand on it); at the whistle, arms crossed over his head", body.watch === "watch" && body.time === "time" && body.rig.watch.hands < 5 && body.rig.watch.ahead > 3 && body.rig.watch.low > 4 && body.rig.time.over.every(v => v > 3) && body.rig.time.crossed < 6, JSON.stringify({ watch: body.watch, time: body.time, w: body.rig.watch, t: body.rig.time }));

// R5 added time: the fourth official holds up his board with the minutes; the side ahead whistles, the side behind cheers.
const add = await page.evaluate(async () => {
	const F = window.__ff, out = {}, sc = F.score.slice(), m = F.crowdMood, B = F.G3.subBoard;
	F.calm();
	const st = F.stall; F.startAdded(0); out.half = F.add3 && F.add3.n; F.stall = st;   // the half's added time goes on his board
	F.score[0] = 2; F.score[1] = 0; m.home = m.away = 0;
	F.addedBoard3D(1, 5);
	const endA = F.homeSide === 0 ? "home" : "away", endB = endA === "home" ? "away" : "home";
	out.lead = { r: F.addedReact, ahead: +m[endA].toFixed(2), behind: +m[endB].toFixed(2) };
	await new Promise(r => setTimeout(r, 500));
	out.board = { up: !!(B && B.mesh.visible), key: B && B.key };
	F.score[0] = 1; F.score[1] = 1; m.home = m.away = 0;
	F.addedBoard3D(1, 3);
	out.level = { r: F.addedReact, home: m.home, away: m.away };
	F.score[0] = sc[0]; F.score[1] = sc[1];
	return out;
});
check("added time: the fourth official holds his board up with the minutes on it (each half)", add.half >= 1 && add.board.up && add.board.key === "add|5", JSON.stringify(add));
check("the crowd: the side ahead whistles at the number, the side behind cheers it; level, nobody minds", add.lead.r.ahead === 0 && add.lead.r.behind === 1 && add.lead.ahead < -0.2 && add.lead.behind > 0.3 && add.level.r.ahead === -1 && add.level.home === 0 && add.level.away === 0, JSON.stringify(add));

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
