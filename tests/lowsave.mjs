// Run: node tests/lowsave.mjs   A keeper's low save, drawn: a ball along the grass out to his side is met with his body
// long and low (he used to spring up and drop on it, his legs shooting out behind him), going at it with his head and
// hands forward of his feet, the gloves on the ball as it arrives, no part of him under the grass and no joint thrown
// across in one picture. A ball close to him he goes down behind on one knee. A replay is drawn from what the
// simulation noted (diveX, diveY, diveH, diveK), so those are recorded.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8871), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0 && window.__ff.G3 && window.__ff.G3.fig, null, { timeout: 90000 });

// One shot along the grass from 305 out, passing him d to one side at pace sp; what he looks like every step of it.
const shot = (d, sp, rnd = 0.3) => page.evaluate(([ d, sp, rnd ]) => {
	const F = window.__ff, FW = F.FW, FH = F.FH, B = F.ball, gk = F.players.find(q => q.role === "gk" && q.team === 1), me = F.human();
	F.hold = true; F.calm(); F.freeze = 0; F.timeLeft = 1e9;
	const park = () => { for (const q of F.players) { if (q !== gk) { q.x = q.team === 1 ? FW - 420 : 300; q.y = 30 + 20 * F.players.indexOf(q); q.vx = q.vy = 0; } } };
	park(); Object.assign(gk, { x: FW - 25, y: FH / 2, vx: 0, vy: 0, dive: 0, diveCd: 0, diveHit: 0, diveK: 0, gkKnee: 0, kickCd: 0, dir: Math.PI, fall: 0, jump: 0, kickA: 0, windUp: 0, runAmt: 0, shuf: 0 });
	const n = 305 / sp;
	Object.assign(B, { owner: null, x: FW - 330, y: FH / 2, z: 0, vx: sp, vy: d / n, vz: 0, lastBy: me, shot: true, kickedAt: F.frame, curlT: 0, dipG: 0, beaten: null, pen: null, lift: false, headed: false, saved: null });
	const r0 = Math.random, out = { dove: false, low: 9, jump: 0, up: 0, meet: null };
	Math.random = () => rnd;
	let prev = null;
	for (let f = 0; f < n + 40; f++) {
		if (!B.owner && B.x + B.vx > FW - 3) { Object.assign(B, { x: FW - 400, y: 60, z: 0, vx: 0, vy: 0, vz: 0 }); }   // past him: no goal, the next shot follows
		F.step(1); park();
		if (gk.dive > 0) { out.dove = true; }
		const g = F.poseProbe(gk, 1, 1), J = {}, at = o => { const e = o.matrixWorld.elements; return [ e[12], e[13], e[14] ]; };
		for (const [ k, o, rad ] of [ [ "hips", g.hips, 1.6 ], [ "chest", g.chest, 1.6 ], [ "head", g.head, 1.6 ], [ "kn0", g.kn[0], 0.9 ], [ "kn1", g.kn[1], 0.9 ], [ "an0", g.an[0], 0.6 ], [ "an1", g.an[1], 0.6 ], [ "el0", g.el[0], 0.6 ], [ "el1", g.el[1], 0.6 ], [ "ha0", g.ha[0], 0.4 ], [ "ha1", g.ha[1], 0.4 ] ]) { J[k] = at(o); out.low = Math.min(out.low, J[k][1] - rad); }
		const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
		if (prev && gk.diveCd > 28) { for (const k in J) { out.jump = Math.max(out.jump, dist3(J[k], prev[k])); } }
		prev = J;
		const mine = B.owner === gk || B.lastBy === gk, s = B.saved && B.saved.by === gk ? F.saveFlight(F.frame - B.saved.at) : null;
		if (!out.meet) { out.up = Math.max(out.up, J.hips[1]); }
		if (!out.meet && mine && (!s || s.over > -0.5)) {
			const b = s ? [ s.x, s.z * 0.71 + 2, s.y ] : [ B.x, (B.z || 0) * 0.71 + 2, B.y ], mid = [ 0, 1, 2 ].map(i => (J.ha0[i] + J.ha1[i]) / 2);
			out.meet = { glove: Math.min(dist3(J.ha0, b), dist3(J.ha1, b)), hips: J.hips[1], head: J.head[1], long: Math.max(dist3(J.an0, mid), dist3(J.an1, mid)), ht: g.root.scale.y, tilt: Math.abs(g.root.rotation.x), ahead: (J.an0[0] + J.an1[0]) / 2 - J.head[0], knee: Math.min(J.kn0[1], J.kn1[1]), k: gk.diveK, ball: Math.hypot(gk.diveX - b[0], gk.diveY - b[2]) };
		}
	}
	Math.random = r0; Object.assign(B, { owner: gk, vx: 0, vy: 0, vz: 0 }); out.end = prev.hips[1];
	return out;
}, [ d, sp, rnd ]);

const N = x => +x.toFixed(1), show = S => JSON.stringify(S.map(s => s.meet && { d: s.d, sp: s.sp, glove: N(s.meet.glove), hips: N(s.meet.hips), long: N(s.meet.long / s.meet.ht), up: N(s.up), ahead: N(s.meet.ahead), low: N(s.low), jump: N(s.jump) }));
const wide = [];
for (const [ d, sp, rnd ] of [ [ 55, 14 ], [ -55, 14 ], [ 45, 16 ], [ -45, 16 ], [ 60, 18 ], [ -60, 18 ], [ 50, 16, 0.01 ], [ -50, 16, 0.01 ] ]) { wide.push({ d, sp, ...await shot(d, sp, rnd) }); }
check("out to his side along the grass, both ways, slow and fast, held or parried: he dives for it", wide.every(s => s.dove && s.meet && s.meet.k === 1), show(wide));
check("as it arrives he is long (hands to boots over 30 of his 37) and flat over", wide.every(s => s.meet.long > 30 * s.meet.ht && s.meet.tilt > 1.35), show(wide));
check("and low: hips and head within 8 of the grass", wide.every(s => s.meet.hips < 8 && s.meet.head < 8), show(wide));
check("he goes down to it, he does not spring up first (hips never over 18 on the way)", wide.every(s => s.up < 18), show(wide));
check("the gloves are on the ball (within 7)", wide.every(s => s.meet.glove < 7), show(wide));
check("he goes at it: head well forward of his boots", wide.every(s => s.meet.ahead > 8), show(wide));
check("no part of him goes under the grass", wide.every(s => s.low > -0.5), show(wide));
check("no joint is thrown across in one picture (under 21; a hand did 31)", wide.every(s => s.jump < 21), show(wide));
check("and he is back up on his feet after it", wide.every(s => s.end > 12.5), JSON.stringify(wide.map(s => N(s.end))));
const near = [];
for (const [ d, sp ] of [ [ 18, 14 ], [ -18, 14 ], [ 26, 13 ], [ -26, 13 ] ]) { near.push({ d, sp, ...await shot(d, sp) }); }
check("close to him: no full stretch, he stays upright and goes down behind it on a knee", near.every(s => s.meet && s.meet.tilt < 0.2 && s.meet.hips < 12.5 && s.meet.knee < 3.2), JSON.stringify(near.map(s => s.meet && [ N(s.meet.tilt), N(s.meet.hips), N(s.meet.knee) ])));
check("the gloves are at it there too (within 9.5), nothing under the grass", near.every(s => s.meet.glove < 9.5 && s.low > -0.5), show(near));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
