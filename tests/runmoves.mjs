// Run: node tests/runmoves.mjs   Starts, turns and stops as they are drawn (41d), measured on the figure frame by frame.
// A boot that is down stays where it is, moving or standing; no sole goes into the grass; the body stays over his spot;
// knees and elbows bend one way only; the recorded moves do come on; and without assets/moves.bin, or with ?run=old, he
// runs as before. RUNQ="?run=old" node tests/runmoves.mjs measures the old running (it drags its feet as he comes to a stand).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8897), browser = await launch(); process.on("exit", () => server.stop());
const { check, done } = tally(), errs = [];
async function measure (query, block) {
	const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-gfx", "high"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); let s = 12345; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; } catch (e) { /* none */ } });
	await ctx.route(/fonts\.googleapis|fonts\.gstatic|zgo\.at|goatcounter/, r => r.abort());
	if (block) { await ctx.route(/moves\.bin/, r => r.abort()); }
	const page = await ctx.newPage(); page.on("pageerror", e => errs.push(e.message));
	await page.goto(server.url + query, { timeout: 90000, waitUntil: "commit" }); await page.waitForSelector("#ovButton"); await page.click("#ovButton", { timeout: 120000 });
	await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0 && window.__ff.G3 && window.__ff.G3.fig, null, { timeout: 90000 });
	const out = await page.evaluate(async () => {
		const F = window.__ff, FW = F.FW, FH = F.FH, B = F.ball, out = {}, K = [ "ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "ShiftLeft" ];
		F.hold = true;
		for (let i = 0; i < 4000 && (F.state !== "play" || F.setPiece || F.restartWalk || F.freeze > 0); i++) { F.step(1); }
		F.calm(); F.timeLeft = 1e9; F.autoSwitchMode = "manual"; F.manualLock = 1e9;
		const R = [ "ArrowRight", "ShiftLeft" ], moves = { start: f => (f < 10 ? [] : R), stop: f => (f < 70 ? R : []), right: f => (f < 60 ? R : [ "ArrowDown", "ShiftLeft" ]), left: f => (f < 60 ? R : [ "ArrowUp", "ShiftLeft" ]), back: f => (f < 60 ? R : f < 100 ? [ "ArrowLeft", "ShiftLeft" ] : []), jog: f => (f < 10 ? [] : f < 60 ? [ "ArrowRight" ] : R) };
		// (three men: each has his own way of doing it)
		for (const me of F.outfield(0).filter(q => q.role !== "gk").slice(3, 6)) {
			F.ctrl = F.players.indexOf(me); F.moveProbe(me); await new Promise(r => setTimeout(r, 900));
			for (const n in moves) {
				Object.assign(me, { x: FW * 0.3, y: FH * 0.5, dir: 0, vx: 0, vy: 0, kickCd: 0, plant: 0, runAmt: 0, shuf: 0, sprintAmt: 0, sprintFuel: 1, fall: 0, lunge: 0, slideCd: 0, lungeCd: 0, kickA: 0, windUp: 0, stride: 0 });
				B.owner = null; B.x = 40; B.y = FH - 40; B.z = 0; B.vx = B.vy = 0; B.shot = false;
				for (let k = 0; k < 30; k++) { me.vx = me.vy = 0; F.step(1); F.moveProbe(me); }
				const rows = out[n] = out[n] || []; let last = null;
				for (let f = 0; f < 150; f++) {
					const on = moves[n](f); for (const k of K) { F.key(k, on.includes(k)); }
					F.step(1); for (const q of F.players) { if (q !== me) { q.x = q.team === 1 ? FW - 60 : 60; q.y = 30 + 22 * F.players.indexOf(q); q.vx = q.vy = 0; } }
					const r = F.moveProbe(me), feet = [ 0, 1 ].map(i => { const v = r.an[i].position.clone().set(0.8, -0.8, 0); r.an[i].localToWorld(v); const m = r.an[i].matrixWorld.elements; return { x: v.x, y: v.y, z: v.z, st: r.gait.feet[i].st, low: Math.min(m[13] - 1.3 * m[1] - 0.8 * m[5], m[13] + 3.4 * m[1] - 0.8 * m[5]) }; }), h = r.hips.getWorldPosition(r.hips.position.clone());
					const row = { v: Math.hypot(me.vx, me.vy), low: Math.min(feet[0].low, feet[1].low), off: Math.hypot(h.x - me.x, h.z - me.y), kn: Math.max(r.kn[0].rotation.z, r.kn[1].rotation.z), slip: [], lean: r.hips.rotation.z + r.spine.rotation.z + r.chest.rotation.z, f };
					if (last) { feet.forEach((g, i) => { const a = last[i]; if (g.st && a.st && g.y < 0.5 && a.y < 0.5) { row.slip.push(Math.hypot(g.x - a.x, g.z - a.z)); } }); }
					last = feet; rows.push(row);
				}
			}
		}
		for (const k of K) { F.key(k, false); }
		return out;
	});
	await ctx.close();
	const res = {}, avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
	for (const n in out) {
		const R = out[n], go = R.filter(r => r.v > 0.3).flatMap(r => r.slip), still = R.filter(r => r.v <= 0.3 && r.f > 4).flatMap(r => r.slip);
		res[n] = { steps: go.length, stands: still.length, slip: +avg(go).toFixed(3), worst: +Math.max(0, ...go).toFixed(2), standing: +avg(still).toFixed(3), under: +Math.min(...R.map(r => r.low)).toFixed(2), off: +Math.max(...R.map(r => r.off)).toFixed(1), knee: +Math.max(...R.map(r => r.kn)).toFixed(2) };
	}
	res.drive = +avg(out.start.filter(r => r.f >= 14 && r.f < 26).map(r => r.lean)).toFixed(3);
	return res;
}
const q = process.env.RUNQ || "", A = await measure(q);
for (const n of [ "start", "right", "left", "back", "stop", "jog" ]) { console.log(n.padEnd(6), JSON.stringify(A[n])); }
const all = [ "start", "right", "left", "back", "stop", "jog" ].map(n => A[n]);
check("moving, a boot on the grass stays where it is (under 0.09 a frame on average: half a centimetre; 0.9 at worst: 5 cm)", all.every(r => r.steps > 20 && r.slip < 0.09 && r.worst < 0.9), JSON.stringify(all.map(r => [ r.slip, r.worst, r.steps ])));
check("coming to a stand he steps his feet into place, he does not drag them (under 0.05 a frame; the old running, up to 0.1)", A.stop.stands > 20 && A.back.stands > 20 && all.every(r => r.standing < 0.05), JSON.stringify(all.map(r => [ r.standing, r.stands ])));
check("no sole goes into the grass (0.5: 3 cm)", all.every(r => r.under > -0.5), JSON.stringify(all.map(r => r.under)));
check("the body stays over his true spot (hips within 7, leaning)", all.every(r => r.off < 7), JSON.stringify(all.map(r => r.off)));
check("knees only bend backwards", all.every(r => r.knee < 0.02), JSON.stringify(all.map(r => r.knee)));
if (!q) {
	const old = await measure("?run=old"), none = await measure("", true);
	check("setting off, his back is driven forward more than in the old running", A.drive < old.drive - 0.03, `${A.drive} against ${old.drive}`);
	check("with moves.bin missing he runs as before", Math.abs(none.drive - old.drive) < 0.02, `${none.drive} against ${old.drive}`);
}
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
