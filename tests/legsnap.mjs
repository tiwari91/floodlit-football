// Run: node tests/legsnap.mjs   One-frame jumps in the drawn legs over 25 s of a match the computer plays for both sides.
// The clock is held and the match stepped one frame at a time, one picture drawn after each step, so every picture is
// exactly one simulation frame on from the last. For each player on the pitch and each leg, the hip's swing and
// spread, the knee's bend and the ankle's tilt are read off his drawn figure every picture. A jump is a picture in
// which one of them turns more than 0.2 rad and more than 2.5 times as fast as it did in the frames round it (a pop,
// not a quick but smooth movement such as a kick's downswing, which is fast in the frames either side too). Several
// joints of one leg popping in the same picture, or popping out and back over two, count once.
// FF_SNAP_STEPS: frames to play (default 1500, 25 s); FF_SNAP_MAX: the most jumps the check allows (default 520; the game had about 970
// before round 2 of the look work, about 560 to 670 before easeLegs3 (41a) and about 30% fewer with it, and one run to the next varies by 40 or so).
// FF_SNAP_JSON: write every jump (with what he was doing) to this file.
import fs from "node:fs";
import { launch, serve, tally } from "./_env.mjs";
const STEPS = Number(process.env.FF_SNAP_STEPS || 1500), MAX = Number(process.env.FF_SNAP_MAX || 520);
const server = serve(8957), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-gfx", "high"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
// The same match each run: chance drawn from a fixed sequence from the first line of the page, and the clock held from
// the moment the match starts, the kick-off stepped through frame by frame.
await ctx.addInitScript(() => { let seed = 20261220; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
await ctx.route(/fonts\.googleapis|fonts\.gstatic|zgo\.at|goatcounter/, r => r.abort());
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000, waitUntil: "commit" }); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.G3 && window.__ff.G3.fig && window.__ff.G3.fig.body, null, { timeout: 90000 });
await page.evaluate(() => { window.__ff.hold = true; document.getElementById("ovButton").click(); });
await page.waitForFunction(() => { const F = window.__ff; F.hold = true; for (let k = 0; k < 60 && !(F.state === "play" && F.freeze <= 0); k++) { F.step(1); } return F.state === "play" && F.freeze <= 0; }, null, { timeout: 90000, polling: 50 });
const rows = await page.evaluate(async steps => {
	const F = window.__ff, J = [ [ "hip", "x" ], [ "hip", "z" ], [ "kn", "z" ], [ "an", "z" ], [ "an", "x" ] ];
	F.timeLeft = 1e9; F.autoPilot = true; F.hold = true;
	const raf = () => new Promise(r => requestAnimationFrame(r)), out = [];
	for (let s = 0; s < steps; s++) {
		F.step(1);
		const d0 = F.drawn;
		for (let k = 0; k < 6 && F.drawn === d0; k++) { await raf(); }
		const fig = F.G3.fig, row = { f: F.frame, st: F.state, p: [] };
		for (const p of F.players) {
			const r = fig.rigOf && fig.rigOf.get(p);
			if (!r) { row.p.push(null); continue; }
			const v = [];
			for (let i = 0; i < 2; i++) { for (const [ b, k ] of J) { v.push(+r[b][i].rotation[k].toFixed(4)); } }
			const g = r.gait && r.gait.feet;
			const what = p.kickA > 0 || p.windUp > 0 ? "kick" : p.slideAI > 0 || p.lunge > 0 ? "slide" : p.dive > 0 || p.diveCd > 0 ? "dive" : p.fall > 0 ? "fall" : p.jump > 0 ? "jump" : p.plant > 0 ? "plant" : p.pokeA > 0 ? "poke" : (p.shuf || 0) > 0.3 ? "shuffle" : (p.sprintAmt || 0) > 0.5 ? "sprint" : (p.runAmt || 0) > 0.55 ? "run" : (p.runAmt || 0) > 0.12 ? "jog" : Math.hypot(p.vx || 0, p.vy || 0) > 0.11 ? "walk" : "stand";
			row.p.push({ v, w: what, gk: p.role === "gk", a: +(p.runAmt || 0).toFixed(3), sp: +Math.hypot(p.vx || 0, p.vy || 0).toFixed(3), st: g ? g.map(f => (f.st ? 1 : 0)) : null, sv: g ? g.map(f => +(f.sv || 0).toFixed(3)) : null });
		}
		out.push(row);
	}
	F.hold = false;
	return out;
}, STEPS);
// The jumps.
const NJ = 5, jumps = [];
const n = rows[0].p.length;
for (let pi = 0; pi < n; pi++) {
	for (let leg = 0; leg < 2; leg++) {
		let lastAt = -9;
		for (let t = 6; t < rows.length - 6; t++) {
			const at = k => rows[k].p[pi];
			let hit = null;
			for (let j = 0; j < NJ; j++) {
				const c = leg * NJ + j, d = k => { const a = at(k), b = at(k - 1); if (!a || !b) { return NaN; } const x = a.v[c] - b.v[c]; return Math.atan2(Math.sin(x), Math.cos(x)); };
				const dt = d(t);
				if (!Number.isFinite(dt) || Math.abs(dt) < 0.2) { continue; }
				let ref = 0, ok = true;
				for (const k of [ t - 4, t - 3, t - 2, t - 1, t + 2, t + 3, t + 4, t + 5 ]) { const x = d(k); if (!Number.isFinite(x)) { ok = false; break; } ref = Math.max(ref, Math.abs(x)); }
				if (ok && Math.abs(dt) > 2.5 * ref) { hit = { j, dt: +dt.toFixed(3), ref: +ref.toFixed(3) }; break; }
			}
			if (hit && t - lastAt > 1) {
				const a = at(t), b = at(t - 1);
				jumps.push({ f: rows[t].f, pi, leg, ...hit, w: a.w, prev: b.w, gk: a.gk, a: a.a, sp: a.sp, st: a.st, sv: a.sv, pst: b.st, psv: b.sv, state: rows[t].st });
				lastAt = t;
			}
		}
	}
}
const by = {};
for (const j of jumps) { by[j.w] = (by[j.w] || 0) + 1; }
const byJ = {};
for (const j of jumps) { const k = [ "hipX", "hipZ", "knee", "ankZ", "ankX" ][j.j]; byJ[k] = (byJ[k] || 0) + 1; }
console.log(`${jumps.length} leg-joint jumps in ${rows.length} frames (${(rows.length / 60).toFixed(1)} s); by what he was doing ${JSON.stringify(by)}; by joint ${JSON.stringify(byJ)}`);
if (process.env.FF_SNAP_ROWS) { fs.writeFileSync(process.env.FF_SNAP_ROWS, JSON.stringify(rows)); }
if (process.env.FF_SNAP_JSON) { fs.writeFileSync(process.env.FF_SNAP_JSON, JSON.stringify(jumps, null, 1)); }
const seen = rows.reduce((m, r) => m + r.p.filter(Boolean).length, 0) / rows.length;
check("the men are drawn in 3D all through (or there is nothing to count)", seen > 18, seen.toFixed(1));
check(`one-frame leg-joint jumps over ${(rows.length / 60).toFixed(0)} s of play: at most ${MAX}`, jumps.length <= MAX, `${jumps.length}`);
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
