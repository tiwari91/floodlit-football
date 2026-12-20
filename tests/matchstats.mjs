// Full-match statistics over many autopilot matches, set against real top-flight football.
// Run: node tests/matchstats.mjs [N=200] [page=index]   (page: an .html at the repo root or under tests/out, e.g. an older build;
// FF_PAR=n plays n matches at once; FF_JSON=path also writes the raw per-match rows). About two seconds a match: not in run.mjs.
// Seeded: match i draws its random numbers from seed FF_SEED+i (FF_SEED default 1), reseeded when the test takes over the
// match, so the same build gives the same matches whatever the load, and two builds meet the same luck where their play
// has not yet parted. FF_SEED=off: Math.random as in the game.
// Prints the per-match averages (goals, shots, on target, corners, fouls, cards, offsides, free kicks, penalties,
// possession, passes, crosses, saves, goal types, goal times by 15-minute band) and then checks the rates that a
// viewer notices: they are compared as rates (per goal, per shot, shares) because the game keeps goals near one a
// match on purpose. With fewer than 60 matches only the table is printed (too few to judge).
import fs from "node:fs";
import { launch, root, serve, tally } from "./_env.mjs";
const N = +process.argv[2] || 200, PAR = Math.max(1, +process.env.FF_PAR || 1);
const which = process.argv[3] || "index";
const server = serve(8931 + Math.floor(Math.random() * 40)); const browser = await launch();
const url = server.url.replace("index.html", fs.existsSync(`${root}/${which}.html`) ? `${which}.html` : `tests/out/${which}.html`);
const all = [];
let next = 0;
const SEED = process.env.FF_SEED === "off" ? null : (+process.env.FF_SEED || 1);
// mulberry32: a small seeded generator in place of Math.random (window.__ffReseed(n) starts it again from seed n).
const SEEDED = s0 => { let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	// The clock stands still and nothing is drawn: the test steps every frame, so no draw (or timer) takes a random
	// number in between, and the page's clock is a counter, the same every run.
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5); };
async function one (idx) {
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	if (SEED !== null) { await ctx.addInitScript(SEEDED, (SEED + idx) * 7919); }
	if (process.env.FF_FLAG) { await ctx.addInitScript(fs2 => { for (const f of fs2.split(",")) { window[f] = true; } }, process.env.FF_FLAG); }   // (window flags for an A/B run)
	const page = await ctx.newPage();
	await page.goto(url, { timeout: 90000 }); await page.waitForSelector("#ovButton");
	if (SEED === null) {
		await page.click("#ovButton");
		await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
	} else {
		// Seeded: kick off with the clock held, from a known seed, and step the match up to play.
		await page.waitForFunction(() => window.__ff && window.__ffReseed, null, { timeout: 90000 });
		const st = await page.evaluate(seed => {
			const F = window.__ff; F.hold = true; window.__ffReseed(seed); document.getElementById("ovButton").click();
			for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
			return F.state;
		}, (SEED + idx) * 3571 + 5);
		if (st !== "play") { await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 90000 }); }
	}
	all[idx] = await page.evaluate(seed => {
		if (seed !== null && window.__ffReseed) { window.__ffReseed(seed); }
		const F = window.__ff; F.autoPilot = true;
		let steps = 0, stuck = 0, shotsSeen = 0, lastShot = null, scoreSeen = 0, spk = null;
		const restarts = { throw: 0, goalkick: 0 };
		const goals = [], shotD = [], z2 = [ 0, 0 ];
		const snap = () => { const T = F.tally; return { h: T.headGoals[0] + T.headGoals[1], c: T.cornerGoals[0] + T.cornerGoals[1], f: T.fkGoals[0] + T.fkGoals[1], p: T.penGoals[0] + T.penGoals[1] }; };
		let before = snap();
		while (steps < 40000) {
			const st = F.state;
			if (st === "full") { break; }
			if (st === "half") { stuck++; if (stuck > 5) { const b = document.getElementById("ovButton"); if (b) { b.click(); } stuck = 0; } F.step(1); steps++; continue; }
			F.step(1); steps++;
			const kd = F.setPieceKind; if (kd !== spk) { if (kd in restarts) { restarts[kd]++; } spk = kd; }
			const Tn = F.tally;
			const sh = Tn.shots[0] + Tn.shots[1];
			if (sh > shotsSeen) {
				shotsSeen = sh;
				const p = F.ball.lastBy;
				if (p) { const gx = p.team === 0 ? F.FW : 0; lastShot = { d: Math.abs(gx - p.x), frame: F.frame }; shotD.push(Math.round(lastShot.d)); }
			}
			const sc = F.score[0] + F.score[1];
			if (sc > scoreSeen) {
				scoreSeen = sc;
				const now = snap(), k = { h: now.h > before.h, c: now.c > before.c, f: now.f > before.f, p: now.p > before.p };
				before = now;
				const min = Math.round(90 * (1 - F.timeLeft / Math.max(1, F.matchLen)));
				goals.push({ min, ...k, far: !!(lastShot && lastShot.d > 190 && !k.p && !k.f && F.frame - lastShot.frame < 240) });
			}
		}
		const t = F.tally, k2 = k => t[k] || z2;   // (saves, blocks and cards are not counted by older builds)
		return {
			steps, state: F.state, len: F.matchLen, goals, shotD,
			score: F.score.slice(), shots: t.shots[0] + t.shots[1], heads: t.heads[0] + t.heads[1], saves: k2("saves")[0] + k2("saves")[1], blocks: k2("blocks")[0] + k2("blocks")[1],
			corners: t.corners[0] + t.corners[1], fouls: (F.stats.fouls || 0) + (F.oppStats.fouls || 0), yellows: k2("yellows")[0] + k2("yellows")[1], reds: k2("reds")[0] + k2("reds")[1],
			offsides: t.offsides[0] + t.offsides[1], fks: t.fks[0] + t.fks[1], pens: t.pens[0] + t.pens[1], crosses: t.crosses[0] + t.crosses[1],
			passes: F.stats.passes + F.oppStats.passes, completed: F.stats.completed + F.oppStats.completed,
			throws: restarts.throw, goalKicks: restarts.goalkick, poss: F.possFrames[0] / Math.max(1, F.possFrames[0] + F.possFrames[1]), wood: t.woodwork || 0
		};
	}, SEED === null ? null : (SEED + idx) * 104729 + 17);
	await ctx.close();
}
let retries = 0;
await Promise.all(Array.from({ length: PAR }, async () => { while (next < N) { const idx = next++; for (let k = 0; ; k++) { try { await one(idx); break; } catch (e) { retries++; if (k >= 2) { throw e; } } } } }));
await browser.close(); server.stop();
if (retries) { console.log(`(${retries} page loads retried)`); }
if (process.env.FF_JSON) { fs.writeFileSync(process.env.FF_JSON, JSON.stringify(all)); }
const n = all.length, avg = f => all.reduce((s, r) => s + f(r), 0) / n;
const G = all.flatMap(r => r.goals), nG = Math.max(1, G.length), share = f => G.filter(f).length / nG;
const m = {
	goals: avg(r => r.score[0] + r.score[1]), shots: avg(r => r.shots), onTarget: avg(r => r.saves + r.score[0] + r.score[1]), saves: avg(r => r.saves), blocked: avg(r => r.blocks),
	corners: avg(r => r.corners), fouls: avg(r => r.fouls), yellows: avg(r => r.yellows), reds: avg(r => r.reds), offsides: avg(r => r.offsides),
	freeKicks: avg(r => r.fks), pens: avg(r => r.pens), crosses: avg(r => r.crosses), throwIns: avg(r => r.throws), goalKicks: avg(r => r.goalKicks), passes: avg(r => r.passes), woodwork: avg(r => r.wood),
	passPct: 100 * avg(r => r.completed) / Math.max(1, avg(r => r.passes)), possHome: 100 * avg(r => r.poss), possSpread: 100 * avg(r => Math.abs(r.poss - 0.5))
};
const rates = {
	shotsPerGoal: m.shots / Math.max(0.01, m.goals), onTargetShare: 100 * m.onTarget / Math.max(0.01, m.shots), conversion: 100 * m.goals / Math.max(0.01, m.shots), blockedShare: 100 * m.blocked / Math.max(0.01, m.shots),
	cornersPerShot: m.corners / Math.max(0.01, m.shots), foulsPerGoal: m.fouls / Math.max(0.01, m.goals), foulsPerCard: m.fouls / Math.max(0.01, m.yellows + m.reds),
	offsidesPerGoal: m.offsides / Math.max(0.01, m.goals), cornersPerGoal: m.corners / Math.max(0.01, m.goals), pensPerGoal: m.pens / Math.max(0.01, m.goals),
	setPieceShare: 100 * share(g => g.c || g.f || g.p), headerShare: 100 * share(g => g.h), penShare: 100 * share(g => g.p), longShare: 100 * share(g => g.far),
	cornerGoalShare: 100 * share(g => g.c)
};
const band = [ 0, 0, 0, 0, 0, 0 ]; for (const g of G) { band[Math.min(5, Math.floor(Math.max(0, g.min - 1) / 15))]++; }
const bands = band.map(b => +(100 * b / nG).toFixed(0));
const f = (o, d = 2) => Object.fromEntries(Object.entries(o).map(([ k, v ]) => [ k, +v.toFixed(d) ]));
console.log(`${n} matches (${all.filter(r => r.state === "full").length} played to the end), ${G.length} goals, match length ${all[0] && all[0].len} s`);
console.log("per match", JSON.stringify(f(m)));
console.log("rates    ", JSON.stringify(f(rates, 1)));
console.log("goals by 15-minute band (% of goals: 1-15, 16-30, 31-45, 46-60, 61-75, 76-90)", JSON.stringify(bands));
const sd = all.flatMap(r => r.shotD).sort((a, b) => a - b);
console.log("shot distance from the goal line (units; box 190): median", sd[sd.length >> 1], " share from outside the box", sd.length ? +(100 * sd.filter(d => d > 190).length / sd.length).toFixed(0) : 0, "%");
if (n >= 60) {
	// Real top flight (Premier League 2023-24 and 2024-25): about 25 shots, 8.5 on target, 10 corners, 21-23 fouls, 4 yellows, 0.2-0.3
	// penalties and 2.9-3.3 goals a match: about 10 shots a goal, a third of shots on target, a quarter of shots blocked,
	// 0.4 corners a shot, 7 fouls a goal, a card every 5-6 fouls, a quarter of goals from set pieces (penalties in).
	// The game keeps goals near one a match on purpose (short matches), so the rest is judged as rates. The bounds are
	// wide enough for 200 matches' chance, and some sit short of the real figure where the game still is.
	const { check, done } = tally();
	// (1.30 from 1.10: with the side going up the pitch together there are more shots, 11 or 12 a match from 8, at the same shots a goal.
	// 1.70 from 1.30: the smarter computer of December 2026 (long shots weighed, the counter-press, the far post marked) scores
	// about 1.4-1.5 a match; the owner's band for a short match is 1 to 3, so 1.70 keeps it well inside that and still
	// catches a jump in scoring.)
	check("goals stay a little over one a match (0.85-1.70)", m.goals >= 0.85 && m.goals <= 1.7, m.goals.toFixed(2));
	check("it takes 7-13 shots to score a goal (real: about 10)", rates.shotsPerGoal >= 7 && rates.shotsPerGoal <= 13, rates.shotsPerGoal.toFixed(1));
	check("about a third of shots on target (28-42%)", rates.onTargetShare >= 28 && rates.onTargetShare <= 42, rates.onTargetShare.toFixed(0) + "%");
	check("a fifth to a third of shots blocked (real: about a quarter)", rates.blockedShare >= 18 && rates.blockedShare <= 35, rates.blockedShare.toFixed(0) + "%");
	check("4-11 fouls a goal (real: about 7)", rates.foulsPerGoal >= 4 && rates.foulsPerGoal <= 11, rates.foulsPerGoal.toFixed(1));
	check("a booking most matches, one card per 4-9 fouls", m.yellows >= 0.5 && rates.foulsPerCard >= 4 && rates.foulsPerCard <= 9, `${m.yellows.toFixed(2)} yellows, ${rates.foulsPerCard.toFixed(1)} fouls a card`);
	check("corners: at least 0.07 a shot (real: 0.4; the game's attacks still seldom reach the byline)", rates.cornersPerShot >= 0.07, rates.cornersPerShot.toFixed(2));
	check("set pieces give at least a tenth of goals (real: about a quarter)", rates.setPieceShare >= 10, rates.setPieceShare.toFixed(0) + "%");
	check("headers give 8-25% of goals", rates.headerShare >= 8 && rates.headerShare <= 25, rates.headerShare.toFixed(0) + "%");
	check("every match is played to the end", all.every(r => r.state === "full"));
	process.exit(done() ? 1 : 0);
}
