// Run: node tests/players.mjs   (players on the pitch, 45e: the shooter after a miss and the team-mate who claps him,
// the scorer's celebration by his personality, the side that conceded, time-wasting late on, diving, and full time;
// the drawn parts measured on the rig, and none of them changes a match: the same seed gives the same match with
// them on or off)
import { launch, serve, tally, loaded, kickedOff, hostNoise, OUT } from "./_env.mjs";
const server = serve(8901), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK|Failed to load resource/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// Where the parts of a posed rig are, in his own frame (x forward, y up).
const RIG = `(r => { const W = n => n.getWorldPosition(n.position.clone()), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv), f = v => +v.toFixed(1), P = n => { const v = L(n); return [ f(v.x), f(v.y), f(v.z) ]; };
	return { hips: P(r.hips), head: P(r.head), chest: P(r.chest), ha: [ P(r.ha[0]), P(r.ha[1]) ], an: [ P(r.an[0]), P(r.an[1]) ], kn: [ P(r.kn[0]), P(r.kn[1]) ] }; })`;

// P2. After a miss: the shooter crouches, hands on his head; a big miss puts him on his knees; a team-mate claps.
const ms = await page.evaluate(rig => {
	const F = window.__ff, M = new Function(`return ${rig}`)(), out = {};
	out.stand = M(F.plProbe());
	out.crouch = M(F.plProbe({ plMiss: F.frame - 50, plMissN: 110, plBig: false }));
	out.knees = M(F.plProbe({ plMiss: F.frame - 150, plMissN: 300, plBig: true }));
	out.clap = M(F.plProbe({ plClap: F.frame - 40 }));
	out.after = M(F.plProbe({ plMiss: F.frame - 200, plMissN: 110, plBig: false }));
	F.plOff = true; out.off = M(F.plProbe({ plMiss: F.frame - 50, plMissN: 110 })); F.plOff = false;
	return out;
}, RIG);
const lowFeet = r => Math.max(r.an[0][1], r.an[1][1]) < 3.5;
check("a miss: he crouches (hips well down, both feet on the grass), hands up on his head", ms.crouch.hips[1] < ms.stand.hips[1] - 3.5 && lowFeet(ms.crouch) && ms.crouch.ha.every(h => h[1] > ms.crouch.head[1] - 3), JSON.stringify({ c: ms.crouch, s: ms.stand.hips }));
check("a big miss: down on his knees, hands on his head", ms.knees.kn.every(k => k[1] < 3) && ms.knees.ha.every(h => h[1] > ms.knees.head[1] - 3), JSON.stringify(ms.knees));
check("the team-mate's claps: both hands together in front of his chest", Math.abs(ms.clap.ha[0][2] - ms.clap.ha[1][2]) < 7 && ms.clap.ha.every(h => h[0] > 2 && h[1] > ms.clap.hips[1]), JSON.stringify(ms.clap.ha));
check("then he is up again; and none of it with the switch off", JSON.stringify(ms.after) === JSON.stringify(ms.stand) && JSON.stringify(ms.off) === JSON.stringify(ms.stand), JSON.stringify({ after: ms.after.hips, off: ms.off.hips }));
// Through the match: a shot from close in that goes wide; and one from 30 yards, which is no big miss.
const mr = await page.evaluate(() => {
	const F = window.__ff, out = {}, t = 0, gx = F.FW; F.calm();
	const p = F.players.find(q => q.team === t && q.role === "fwd"), mate = F.players.find(q => q.team === t && q.role === "mid");
	const shot = (x, y) => { p.x = x; p.y = y; mate.x = x - 120; mate.y = y + 60; mate.moan = 0; F.ball.lastBy = p; F.ball.shot = true; F.ball.kickedAt = F.frame - 30; F.ball.woodAt = -999; };
	shot(gx - 90, F.FH / 2 + 40); F.missReact(); out.close = { big: p.plBig, n: p.plMissN, clap: mate.plClap > 0 && mate.plClapTo === p };
	p.plMiss = undefined; shot(gx - 520, F.FH / 2); const gk = F.players.find(q => q.team === 1 && q.role === "gk"); gk.x = gx - 10; gk.y = F.FH / 2; F.missReact(); out.far = { big: p.plBig, n: p.plMissN };
	F.ball.shot = false; p.plMiss = undefined; F.missReact(); out.noShot = p.plMiss;
	return out;
});
check("a miss from close in is a big one, and the nearest team-mate claps him", mr.close.big && mr.close.n === 300 && mr.close.clap, JSON.stringify(mr));
check("a miss from far out with the keeper in goal is not; a ball out that was no shot brings nothing", !mr.far.big && mr.far.n === 110 && mr.noShot === undefined, JSON.stringify(mr));

// P3. Celebrations by personality: a hot-head and a calm man, the same draws, celebrate differently; a quick man runs
// to the corner flag more; the same man is the same each time; with the switch off, the plain pick.
const cb = await page.evaluate(() => {
	const F = window.__ff, pool = [ 1, 2, 3, 4, 8, 10, 11, 12, 13, 14, 15 ], count = m => { const c = {}; for (let i = 0; i < 200; i++) { const s = F.celebByMan(m, pool, (i + 0.5) / 200); c[s] = (c[s] || 0) + 1; } return c; };
	const hot = { name: "Hot Head", temper: 85, trait: "" }, calm = { name: "Calm Man", temper: 25, trait: "" }, quick = { name: "Quick Man", temper: 40, trait: "pace" };
	const out = { hot: count(hot), calm: count(calm), quick: count(quick), again: F.celebByMan(hot, pool, 0.37) === F.celebByMan(hot, pool, 0.37) };
	F.plOff = true; out.plain = [ 0.05, 0.5, 0.95 ].map(u => F.celebByMan(hot, pool, u)); F.plOff = false;
	return out;
});
const share = (c, ks) => ks.reduce((t, k) => t + (c[k] || 0), 0) / 200;
check("a hot-head cups his ear, shushes them or slides on his knees far more than a calm man", share(cb.hot, [ 11, 12, 1 ]) > 0.45 && share(cb.calm, [ 11, 12, 1 ]) < 0.25, JSON.stringify(cb));
check("a calm man pumps his fist, kisses the badge, bows or opens his arms", share(cb.calm, [ 3, 4, 8, 15 ]) > 0.55 && share(cb.hot, [ 3, 4, 8, 15 ]) < 0.35, JSON.stringify(cb));
check("a quick man runs to the corner flag (the aeroplane, the corner dance) more", share(cb.quick, [ 2, 14 ]) > share(cb.calm, [ 2, 14 ]) + 0.1, JSON.stringify(cb));
check("the same man and the same draw: the same celebration; the switch off: the plain pick", cb.again && cb.plain.join() === "1,10,15", JSON.stringify(cb));
// In a match: the scorer points at the man who set it up as he runs off; his team-mates bend over him on his knees.
const pt = await page.evaluate(rig => {
	const F = window.__ff, M = new Function(`return ${rig}`)(), out = {};
	F.calm(); F.hold = true; window.__ffPlainGoal = true; window.__ffCelebStyle = 3;
	F.forceGoal(0); const hero = F.ball.lastBy, mate = F.players.find(q => q.team === 0 && q.role === "def");
	for (let n = 0; F.state !== "goal" && n < 100; n++) { hero.gotFrom = mate; hero.gotAt = F.frame; F.step(1); }
	const C = F.celebNow; out.setUp = !!C && C.setUp === mate;
	while (F.celebNow && F.celebNow.t < 50) { F.step(1); }
	const a = Math.atan2(mate.y - hero.y, mate.x - hero.x) - hero.dir; out.rel = +Math.atan2(Math.sin(a), Math.cos(a)).toFixed(2);
	const r = M(F.plProbeOn(hero)), ch = r.chest, far = h => Math.hypot(h[0] - ch[0], h[2] - ch[2]);
	const i = Math.abs(r.ha[0][2]) > Math.abs(r.ha[1][2]) ? 0 : 1; out.hand = r.ha[i]; out.reach = +far(r.ha[i]).toFixed(1);
	C.setUp = null; out.plainReach = +Math.max(far(M(F.plProbeOn(hero)).ha[0]), far(M(F.plProbeOn(hero)).ha[1])).toFixed(1); C.setUp = mate;
	// The pile: on his knees, a team-mate who has reached him bent right over him.
	const m2 = F.players.find(q => q.team === 0 && q !== hero && q.role === "mid"), hk = hero.kneel;
	hero.kneel = 1; m2.hug = 1; out.pile = M(F.plProbeOn(m2)).head; m2.hug = 0; out.upright = M(F.plProbeOn(m2)).head; hero.kneel = hk;
	window.__ffPlainGoal = false; window.__ffCelebStyle = 0;
	return out;
}, RIG);
check("the scorer points at the man who set it up: an arm stretched out on his side", pt.setUp && pt.reach > 10 && pt.reach > pt.plainReach + 3 && Math.sign(pt.hand[2]) === Math.sign(pt.rel), JSON.stringify(pt));
check("on his knees, a team-mate who reaches him bends over him (the pile)", pt.pile[1] < pt.upright[1] - 2 && pt.pile[0] > pt.upright[0] + 2, JSON.stringify(pt));
// P4. The side that conceded: their captain claps, then arms out ("Come on!"); their keeper kicks at the grass, then
// hands on his hips.
const cn = await page.evaluate(rig => {
	const F = window.__ff, M = new Function(`return ${rig}`)(), C = F.celebNow, out = {};
	const capt = F.G3.fig.capt[1], gk = F.players.find(q => q.team === 1 && q.role === "gk");
	C.fetched = true; capt.sulk = 0.5;
	const at = (T, p) => { C.t = T; p.vx = p.vy = 0; return M(F.plProbeOn(p)); };
	out.stand = M(F.plProbeOn(capt));
	out.clap = at(140, capt); out.comeOn = at(240, capt); out.said = F.pl5.comeOn || 0;
	out.gk0 = at(140, gk);
	out.kick = at(182, gk); out.hips = at(240, gk);
	C.t = 120;
	return out;
}, RIG);
const gap = r => Math.abs(r.ha[0][2] - r.ha[1][2]);
check("their captain claps his hands in front of him, then throws his arms out: \"Come on!\"", gap(cn.clap) < 7 && cn.clap.ha.every(h => h[0] > 2) && gap(cn.comeOn) > gap(cn.stand) + 6 && cn.said >= 1, JSON.stringify({ clap: cn.clap.ha, on: cn.comeOn.ha, st: cn.stand.ha, said: cn.said }));
check("their keeper swings a boot through at the grass", cn.kick.an[1][0] > cn.gk0.an[1][0] + 4, JSON.stringify({ k: cn.kick.an, s: cn.gk0.an }));
check("then stands, hands on his hips", cn.hips.ha.every(h => Math.abs(h[1] - cn.hips.hips[1]) < 4 && Math.abs(h[0]) < 5), JSON.stringify({ ha: cn.hips.ha, hips: cn.hips.hips }));
await page.evaluate(() => { const F = window.__ff; for (let i = 0; i < 900 && F.state === "goal"; i++) { F.step(1); } });

// P5. Time-wasting late on: off in the test mode until a check turns it on. On: in the last ten minutes the side
// ahead takes longer over each restart and the clock runs meanwhile; level, or earlier, nothing; the second and third
// time the referee taps his watch; the fourth (an outfield man) is booked for time-wasting.
const tw = await page.evaluate(() => {
	const F = window.__ff, out = { live0: F.plLive };
	const run = (fn, t) => {   // a restart for side t, played until the ball is live: frames stopped, clock used
		F.calm(); fn(t); const tl = F.timeLeft; let n = 0;
		while (F.state === "play" && F.freeze > 0 && n < 2000) { F.step(1); n++; }
		const used = +(tl - F.timeLeft).toFixed(2); F.calm(); return { n, used };
	};
	const thr = t => F.throwTest(t, F.FW * 0.5, true), fk = t => F.fkTest(t, F.FW * 0.45, F.FH * 0.4), gkk = t => F.goalKickTest(t);
	F.halfDone = true; F.timeLeft = F.matchLen * 0.08; F.score[0] = 1; F.score[1] = 0; F.wasteReset();
	out.off = run(thr, 0);
	F.plLive = true;
	out.level = (() => { F.score[0] = 0; const r = run(thr, 0); F.score[0] = 1; return r; })();
	out.behind = run(thr, 1);
	const sig = () => F.refSig && F.refSig.kind;
	const y0 = F.matchLog.filter(e => e.kind === "yellow").length;
	out.w1 = run(thr, 0); out.w2 = run(fk, 0); out.sig2 = F.pl5.watch; out.w3 = run(gkk, 0); out.w4 = run(thr, 0);
	out.book = F.matchLog.filter(e => e.kind === "yellow").slice(y0).map(e => e.text);
	out.early = (() => { F.timeLeft = F.matchLen * 0.5; const r = run(thr, 0); F.timeLeft = F.matchLen * 0.08; return r; })();
	F.plLive = false; F.score[0] = F.score[1] = 0; F.halfDone = false; F.wasteReset();
	return out;
});
check("time-wasting is off in the test mode until a check turns it on", tw.live0 === false && tw.off.used === 0, JSON.stringify(tw));
check("late on, a goal up: the restart takes longer and the clock runs while he takes his time", tw.w1.n > tw.level.n + 30 && tw.w1.used > 0.5 && tw.level.used === 0 && tw.behind.used === 0, JSON.stringify(tw));
check("the second and third time the referee taps his watch; the fourth man is booked for time-wasting", tw.sig2 >= 1 && tw.book.length === 1 && /time-wasting/.test(tw.book[0]), JSON.stringify(tw));
check("not before the last ten minutes", tw.early.used === 0, JSON.stringify(tw.early));

// P6. Diving: about one forward or midfielder in seven is theatrical (never a keeper or a defender). Off in the test
// mode. On: with the ball in their box and a defender closing in, he goes down; the referee waves play on, or books
// him for simulation and gives the defenders an indirect free kick.
const dv = await page.evaluate(() => {
	const F = window.__ff, out = {};
	const fake = (role, i) => ({ role, name: `Man ${i}`, seedName: `Seed ${role} ${i}` });
	out.share = +([ ...Array(400).keys() ].filter(i => F.theatrical(fake(i % 2 ? "fwd" : "mid", i))).length / 400).toFixed(3);
	out.defs = [ ...Array(200).keys() ].filter(i => F.theatrical(fake(i % 2 ? "def" : "gk", i))).length;
	const setUp = () => {
		F.calm(); const t = 1, p = F.players.find(q => q.team === t && q.role === "fwd"), d = F.players.find(q => q.team === 0 && q.role === "def");
		for (let i = 0; !F.theatrical(p) && i < 500; i++) { p.seedName = `Diver ${i}`; }
		p.diveAt = -1e9; p.x = 120; p.y = F.FH / 2 + 30; p.vx = -1.5; p.vy = 0; p.fall = 0;
		d.x = p.x - 16; d.y = p.y; d.vx = 1.5; d.vy = 0; F.ball.owner = p; F.ball.x = p.x; F.ball.y = p.y;
		return { p, d };
	};
	const R = Math.random, seq = a => { let i = 0; Math.random = () => a[Math.min(i++, a.length - 1)]; };
	let u = setUp(); F.diveCheck(); out.off = u.p.fall;
	F.plLive = true; const y0 = F.matchLog.filter(e => e.kind === "yellow").length;
	u = setUp(); seq([ 0.01, 0.99, 0.5 ]); F.diveCheck(); Math.random = R;
	out.wave = { fall: u.p.fall > 0, loose: F.ball.owner === null, sig: F.refSig && F.refSig.kind, sp: !!F.setPiece, dives: F.pl5.dives };
	u = setUp(); seq([ 0.01, 0.01, 0.5 ]); F.diveCheck(); Math.random = R;
	out.book = { log: F.matchLog.filter(e => e.kind === "yellow").slice(y0).map(e => e.text), sp: F.setPiece && { kind: F.setPiece.kind, team: F.setPiece.team, ind: F.setPiece.indirect } };
	u = setUp(); seq([ 0.5 ]); F.diveCheck(); Math.random = R; out.mostly = u.p.fall;
	F.plLive = false; F.calm();
	return out;
});
check("about one forward or midfielder in seven is theatrical; no keeper or defender", dv.share > 0.09 && dv.share < 0.21 && dv.defs === 0, JSON.stringify(dv));
check("diving is off in the test mode until a check turns it on; mostly even a theatrical man stays up", dv.off === 0 && dv.mostly === 0, JSON.stringify(dv));
check("he goes down without a touch: the referee waves play on, the ball runs loose", dv.wave.fall && dv.wave.loose && dv.wave.sig === "adv" && !dv.wave.sp, JSON.stringify(dv.wave));
check("or books him for simulation: an indirect free kick to the defenders", dv.book.log.length === 1 && /simulation/.test(dv.book.log[0]) && dv.book.sp && dv.book.sp.kind === "free" && dv.book.sp.team === 0 && dv.book.sp.ind, JSON.stringify(dv.book));

// P7. Full time: half of the losers drop to the grass, two pairs swap shirts, and both sides go to applaud their own
// fans (the home side the near stand, the visitors their corner of the away end) before the tunnel.
const ft = await page.evaluate(() => {
	const F = window.__ff, out = {};
	F.autoPilot = true; F.hold = true; F.calm();
	F.timeLeft = 3; F.halfDone = true;
	for (let i = 0; i < 20000 && F.state !== "full"; i++) { if (F.state === "half") { document.getElementById("ovButton").click(); } F.step(1); }
	out.state = F.state;
	F.score[0] = 0; F.score[1] = 1; F.startTunnelWalk("full");
	out.plan = { ...F.pl5.ft };
	const W = F.ftWalk, sawSit = new Set(), sawShirt = new Set(), atFans = [ new Set(), new Set() ], gone = new Set();
	const sw = F.endsSwapped(), home = F.homeSide;
	for (let i = 0; i < 2500 && F.tunnelWalkActive(); i++) {
		F.step(1);
		for (const p of F.players) {
			const r = W.roles.get(p);
			if (p.ftPose === "sit" || p.ftPose === "lie") { sawSit.add(p); }
			if (p.celebK === 6 && p.celebA > 0.5) { sawShirt.add(p); }
			if (r && r.ft === "clap") { atFans[p.team].add(p); if (r.hold === 60) { (out["fan" + p.team] = out["fan" + p.team] || []).push([ Math.round(p.x), Math.round(p.y) ]); } }
			if (p.tunnelGone) { gone.add(p); }
		}
	}
	out.sit = [ ...sawSit ].map(p => p.team); out.shirt = [ ...sawShirt ].map(p => p.team);
	out.fans = atFans.map(s => s.size); out.gone = gone.size; out.n = F.players.length; out.applaud = F.pl5.applaud || 0; out.sw = sw; out.home = home; out.FW = F.FW; out.FH = F.FH;
	return out;
});
const awayEnd = ft.sw ? x => x < ft.FW * 0.25 : x => x > ft.FW * 0.75, away = 1 - ft.home;
check("full time: half the losers drop to the grass (and only they)", ft.state === "full" && ft.plan.grass >= 3 && ft.sit.length >= 3 && ft.sit.every(t => t === 0), JSON.stringify(ft));
check("two pairs swap shirts, one of each side in each (the shirt up over the head)", ft.plan.pairs === 2 && ft.shirt.filter(t => t === 0).length === 2 && ft.shirt.filter(t => t === 1).length === 2, JSON.stringify(ft));
check("both sides applaud their own fans: the home side at the near stand, the visitors at their end", ft.fans[0] >= 6 && ft.fans[1] >= 6 && ft["fan" + ft.home].every(f => f[1] > ft.FH * 0.85) && ft["fan" + away].every(f => awayEnd(f[0])), JSON.stringify(ft));
check("then into the tunnel, everyone", ft.gone === ft.n, JSON.stringify(ft));

// None of the drawing changes a match: the same seed, the same match (score, ball, log), with it on or left out. A
// held clock and a seeded Math.random (as crowd.mjs does); the match runs on autopilot.
const SEEDED = s0 => {
	let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5);
};
async function seededRun (off) {
	const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await c2.addInitScript(SEEDED, 4243);
	const p2 = await c2.newPage();
	await p2.goto(URL); await p2.waitForSelector("#ovButton");
	await p2.waitForFunction(() => window.__ff && window.__ffReseed && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	const r = await p2.evaluate(off => {
		const F = window.__ff; F.hold = true; F.plOff = off; window.__ffReseed(777); document.getElementById("ovButton").click();
		for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
		window.__ffReseed(99); F.autoPilot = true;
		const marks = [];
		// A miss put to it on the way (the ball's fields as they were straight after, so the match goes on unchanged).
		const miss = () => { const b = F.ball, k = [ b.lastBy, b.shot, b.kickedAt, b.woodAt ], p = F.players.find(q => q.team === 0 && q.role === "fwd"); b.lastBy = p; b.shot = true; b.kickedAt = F.frame - 20; b.woodAt = -999; F.missReact(); [ b.lastBy, b.shot, b.kickedAt, b.woodAt ] = k; };
		for (let i = 0; i < 9000 && F.state !== "full"; i++) {
			if (F.state === "half") { document.getElementById("ovButton").click(); }
			if (i === 700) { miss(); }
			if (i === 1500 && F.state === "play") { F.forceGoal(0); }
			F.step(1);
			if (i % 1000 === 999) { marks.push([ F.score.join("-"), Math.round(F.ball.x), Math.round(F.ball.y) ].join(" ")); }
		}
		return { score: F.score.slice(), marks, log: F.matchLog.map(e => `${e.min} ${e.kind} ${e.team}`), frame: F.frame, pl: JSON.parse(JSON.stringify(F.pl5)) };
	}, off);
	await c2.close();
	return r;
}
const on = await seededRun(false), offR = await seededRun(true);
check("with it on, the seeded match has its moments (a miss, the scorer's own celebration)", on.pl.miss >= 1 && offR.pl.miss === 0 && on.pl.celeb.length >= 1 && offR.pl.celeb.length === 0, `${JSON.stringify(on.pl)} / ${JSON.stringify(offR.pl)}`);
check("the same seed, the same match with it on or off (score, ball, events)", JSON.stringify([ on.score, on.marks, on.log, on.frame ]) === JSON.stringify([ offR.score, offR.marks, offR.log, offR.frame ]), `on ${JSON.stringify(on.marks)} off ${JSON.stringify(offR.marks)}`);

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
