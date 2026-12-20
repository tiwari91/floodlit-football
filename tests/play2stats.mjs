// How the computer plays over many autopilot matches, for the round-two changes (measured before and after).
// Run: node tests/play2stats.mjs [N=120] [page=index]   (page: an .html at the repo root or under tests/out; seeded as
// tests/matchstats.mjs is, FF_SEED; FF_PAR=n plays n at once). About two seconds a match: not in run.mjs.
// Prints:
//  - Late on (minute 75 on, added time in): the computer's side (the opponent) when it leads, trails or is level:
//    its share of the ball, its passes (completed, lofted, played forward 150+), how high its back line and its
//    full-backs stand (from its own goal line), its shots and crosses a minute, how long its throw-ins and goal kicks
//    take, and whether its keeper goes up for a corner.
//  - Crosses (either side): who touches the ball first after a cross: the attackers, the defenders or the keeper;
//    and the share of crosses that end in a goal from a header.
//  - Fouls, cards and advantage a match; width (how far apart the side with the ball spreads in the other half);
//    throw-ins kept and long throws into the box.
import fs from "node:fs";
import { launch, root, serve } from "./_env.mjs";
const N = +process.argv[2] || 120, PAR = Math.max(1, +process.env.FF_PAR || 1);
const which = process.argv[3] || "index";
const server = serve(8961 + Math.floor(Math.random() * 30)); const browser = await launch();
const url = server.url.replace("index.html", fs.existsSync(`${root}/${which}.html`) ? `${which}.html` : `tests/out/${which}.html`);
const SEED = process.env.FF_SEED === "off" ? null : (+process.env.FF_SEED || 1);
const SEEDED = s0 => { let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5); };
const all = [];
let next = 0;
async function one (idx) {
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	if (SEED !== null) { await ctx.addInitScript(SEEDED, (SEED + idx) * 7919); }
	if (process.env.FF_FLAG) { await ctx.addInitScript(fs2 => { for (const f of fs2.split(",")) { window[f] = true; } }, process.env.FF_FLAG); }
	const page = await ctx.newPage();
	await page.goto(url, { timeout: 90000 }); await page.waitForSelector("#ovButton");
	await page.waitForFunction(() => window.__ff && (window.__ffReseed || true), null, { timeout: 90000 });
	const st = await page.evaluate(seed => {
		const F = window.__ff; F.hold = true; if (seed !== null && window.__ffReseed) { window.__ffReseed(seed); }
		document.getElementById("ovButton").click();
		for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
		return F.state;
	}, SEED === null ? null : (SEED + idx) * 3571 + 5);
	if (st !== "play") { await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 90000 }); }
	all[idx] = await page.evaluate(seed => {
		if (seed !== null && window.__ffReseed) { window.__ffReseed(seed); }
		const F = window.__ff, FW = F.FW, FH = F.FH; let B = F.ball; F.autoPilot = true;
		const Z = () => ({ fr: 0, poss: 0, own: 0, passes: 0, done: 0, loft: 0, fwd: 0, line: 0, lineN: 0, fb: 0, fbN: 0, shots: 0, crosses: 0, rs: 0, rsN: 0, gkUp: 0, corners: 0 });
		const late = { lead: Z(), trail: Z(), level: Z() }, early = { lead: Z(), trail: Z(), level: Z() };
		const cross = { n: 0, att: 0, def: 0, gk: 0, none: 0, headGoal: 0 };
		const wide = { sum: 0, n: 0 }, thr = { n: 0, kept: 0, long: 0, box: 0 };
		let steps = 0, stuck = 0, prevPass = F.oppStats.passes, prevDone = F.oppStats.completed, prevShots = F.tally.shots[1], prevCross = [ F.tally.crosses[0], F.tally.crosses[1] ];
		let pend = null, cw = null, sp = null, spAt = 0, spBk = null, thrW = null, cornerSp = null;
		const ownGoal = t => (F.attackX(t) === 0 ? FW : 0), relX = (t, x) => Math.abs(x - ownGoal(t));
		while (steps < 40000) {
			const s0 = F.state;
			if (s0 === "full") { break; }
			if (s0 === "half") { stuck++; if (stuck > 5) { const b = document.getElementById("ovButton"); if (b) { b.click(); } stuck = 0; } F.step(1); steps++; continue; }
			const headsBefore = F.tally.headGoals[0] + F.tally.headGoals[1], goalsBefore = F.score[0] + F.score[1];
			F.step(1); steps++;
			B = F.ball;   // (the ball is a new object after some restarts: never keep the old one)
			// (a goal ends play on the step it goes in: count a headed goal from a cross before skipping)
			if (cw && cw.first && F.score[0] + F.score[1] > goalsBefore && F.tally.headGoals[0] + F.tally.headGoals[1] > headsBefore) { cross.headGoal++; cw = null; }
			if (F.state !== "play") { continue; }
			const min = 90 * (1 - F.timeLeft / Math.max(1, F.matchLen)), d = F.score[1] - F.score[0];
			const bucket = (min >= 75 ? late : min < 60 ? early : null), k = d > 0 ? "lead" : d < 0 ? "trail" : "level";
			const live = F.freeze <= 0 && !F.setPiece;
			const o = B.owner;
			if (bucket) {
				const r = bucket[k];
				if (live) { r.fr++; if (o) { r.own++; if (o.team === 1) { r.poss++; } } }
				if (live && F.frame % 10 === 0) {
					const defs = F.players.filter(q => q.team === 1 && q.role === "def");
					if (defs.length) { r.line += defs.reduce((s, q) => s + relX(1, q.x), 0) / defs.length; r.lineN++; }
					const fbs = defs.filter(q => Math.abs(q.y - FH / 2) > FH * 0.22);
					if (fbs.length && o && o.team === 1) { r.fb += fbs.reduce((s, q) => s + relX(1, q.x), 0) / fbs.length; r.fbN++; }
				}
				const ps = F.oppStats.passes, dn = F.oppStats.completed;
				if (ps > prevPass) { r.passes++; if (B.vz > 0.5) { r.loft++; } pend = { r, x: B.lastBy ? B.lastBy.x : B.x, by: B.lastBy, at: F.frame }; }
				if (dn > prevDone) { r.done++; }
				if (F.tally.shots[1] > prevShots) { r.shots++; }
				if (F.tally.crosses[1] > prevCross[1]) { r.crosses++; }
				// The keeper up for a corner of theirs
				if (F.setPieceKind === "corner" && F.setPiece && F.setPiece.team === 1 && cornerSp !== F.setPiece) {
					cornerSp = F.setPiece; r.corners++;
					const gk = F.players.find(q => q.team === 1 && q.role === "gk");
					r.gkUpPend = gk;
				}
				if (r.gkUpPend && F.setPiece && F.setPiece.kind === "corner" && F.freeze > 0 && F.freeze < 5) {
					if (relX(1, r.gkUpPend.x) > FW * 0.6) { r.gkUp++; }
					r.gkUpPend = null;
				}
				// How long the computer's throw-ins and goal kicks take (from the award to the ball in play)
				const spNow = F.setPiece;
				if (spNow !== sp) {
					if (sp && spBk && (sp.kind === "throw" || sp.kind === "goalkick") && sp.team === 1) { spBk.rs += F.frame - spAt; spBk.rsN++; }
					sp = spNow; spAt = F.frame; spBk = r;
				}
			}
			prevPass = F.oppStats.passes; prevDone = F.oppStats.completed; prevShots = F.tally.shots[1];
			// the next touch after a pass: how far forward it went
			if (pend && ((B.owner && B.owner !== pend.by) || (B.lastBy && B.lastBy !== pend.by))) { if (relX(1, B.x) - relX(1, pend.x) > 150) { pend.r.fwd++; } pend = null; }
			else if (pend && F.frame - pend.at > 240) { pend = null; }
			// Crosses, either side: the first man to touch it after
			for (const t of [ 0, 1 ]) {
				if (F.tally.crosses[t] > prevCross[t]) { cw = { t, by: B.lastBy, at: F.frame }; cross.n++; }
				prevCross[t] = F.tally.crosses[t];
			}
			if (cw) {
				if (!cw.first && B.lastBy && B.lastBy !== cw.by) {
					const q = B.lastBy;
					if (q.team === cw.t) { cross.att++; } else if (q.role === "gk") { cross.gk++; } else { cross.def++; }
					cw.first = q; cw.touchAt = F.frame;
					if (q.team !== cw.t) { cw = null; }
				} else if (!cw.first && (F.frame - cw.at > 200 || F.setPiece)) { cross.none++; cw = null; }
				if (cw && cw.first && F.frame - cw.touchAt > 60) { cw = null; }
			}
			// Width: the side with the ball in the other half, how far its outfield men spread across (standard deviation)
			if (live && o && F.frame % 15 === 0 && relX(o.team, o.x) > FW * 0.5) {
				const ys = F.players.filter(q => q.team === o.team && q.role !== "gk").map(q => q.y), m = ys.reduce((a, b) => a + b, 0) / ys.length;
				wide.sum += Math.sqrt(ys.reduce((a, y) => a + (y - m) ** 2, 0) / ys.length); wide.n++;
			}
			// Throw-ins: kept five seconds later; long ones into the box
			if (F.setPieceKind === "throw" && !thrW) { thrW = { sp: F.setPiece, t: F.setPiece.team }; }
			if (thrW && !thrW.thrown && F.setPiece !== thrW.sp) { thrW.thrown = F.frame; thr.n++; const lx = B.landX, ly = B.landY, tk = thrW.sp.taker; if (B.vz > 0 && B.landT > 0 && tk && Math.hypot(lx - tk.x, ly - tk.y) > 200) { thr.long++; if (relX(thrW.t, lx) > FW - 190 && Math.abs(ly - FH / 2) < 220) { thr.box++; } } }
			if (thrW && thrW.thrown && F.frame - thrW.thrown >= 300) { const kt = F.possTeam; if (kt === thrW.t) { thr.kept++; } thrW = null; }
		}
		const T = F.tally, k2 = kk => T[kk] || [ 0, 0 ], rs = F.refStats || {};
		return { late, early, cross, wide, thr, state: F.state, score: F.score.slice(), fouls: (F.stats.fouls || 0) + (F.oppStats.fouls || 0), yellows: k2("yellows")[0] + k2("yellows")[1], reds: k2("reds")[0] + k2("reds")[1], adv: rs.adv || rs.advantage || 0 };
	}, SEED === null ? null : (SEED + idx) * 104729 + 17);
	await ctx.close();
}
await Promise.all(Array.from({ length: PAR }, async () => { while (next < N) { const idx = next++; for (let k = 0; ; k++) { try { await one(idx); break; } catch (e) { if (k >= 2) { throw e; } } } } }));
await browser.close(); server.stop();
if (process.env.FF_JSON) { fs.writeFileSync(process.env.FF_JSON, JSON.stringify(all)); }
const sum = (part, key) => { const z = {}; for (const r of all) { for (const [ kk, v ] of Object.entries(r[part][key])) { if (typeof v === "number") { z[kk] = (z[kk] || 0) + v; } } } return z; };
const show = part => {
	const rows = {};
	for (const key of [ "lead", "level", "trail" ]) {
		const z = sum(part, key), secs = z.fr / 60;
		rows[key] = {
			seconds: +secs.toFixed(0), possession: +(100 * z.poss / Math.max(1, z.own)).toFixed(1), passPct: +(100 * z.done / Math.max(1, z.passes)).toFixed(1),
			loftPct: +(100 * z.loft / Math.max(1, z.passes)).toFixed(1), fwd150Pct: +(100 * z.fwd / Math.max(1, z.passes)).toFixed(1),
			line: +(z.line / Math.max(1, z.lineN)).toFixed(0), fullBacks: +(z.fb / Math.max(1, z.fbN)).toFixed(0),
			shotsPerMin: +(60 * z.shots / Math.max(1e-6, secs)).toFixed(2), crossesPerMin: +(60 * z.crosses / Math.max(1e-6, secs)).toFixed(2),
			restartS: +(z.rs / Math.max(1, z.rsN) / 60).toFixed(2), corners: z.corners, gkUp: z.gkUp
		};
	}
	return rows;
};
const n = all.length;
console.log(`${n} matches, ${all.filter(r => r.state === "full").length} to the end; goals a match ${(all.reduce((s, r) => s + r.score[0] + r.score[1], 0) / n).toFixed(2)}`);
console.log("late (75+), the computer's side, by the score: seconds of live play seen; shots and crosses a minute of live play (real time)");
for (const [ kk, v ] of Object.entries(show("late"))) { console.log(" ", kk.padEnd(6), JSON.stringify(v)); }
console.log("early (under 60), the same:");
for (const [ kk, v ] of Object.entries(show("early"))) { console.log(" ", kk.padEnd(6), JSON.stringify(v)); }
const c = all.reduce((a, r) => { for (const kk of Object.keys(r.cross)) { a[kk] = (a[kk] || 0) + r.cross[kk]; } return a; }, {});
const touched = c.att + c.def + c.gk;
console.log("crosses", JSON.stringify(c), `first touch: attackers ${(100 * c.att / Math.max(1, touched)).toFixed(1)}%, defenders ${(100 * c.def / Math.max(1, touched)).toFixed(1)}%, keeper ${(100 * c.gk / Math.max(1, touched)).toFixed(1)}%; headed goals from crosses ${(100 * c.headGoal / Math.max(1, c.n)).toFixed(1)}% of crosses`);
const W = all.reduce((a, r) => ({ s: a.s + r.wide.sum, n: a.n + r.wide.n }), { s: 0, n: 0 });
const TH = all.reduce((a, r) => { for (const kk of Object.keys(r.thr)) { a[kk] = (a[kk] || 0) + r.thr[kk]; } return a; }, {});
console.log(`width (spread across, units) ${(W.s / Math.max(1, W.n)).toFixed(1)}; throw-ins ${TH.n}: kept 5 s later ${(100 * TH.kept / Math.max(1, TH.n)).toFixed(1)}%, long ${TH.long}, into the box ${TH.box}`);
const avg = f => all.reduce((s, r) => s + f(r), 0) / n;
console.log(`fouls ${avg(r => r.fouls).toFixed(2)}, yellows ${avg(r => r.yellows).toFixed(2)}, reds ${avg(r => r.reds).toFixed(3)}, advantage ${avg(r => r.adv).toFixed(2)} a match`);
process.exit(0);
