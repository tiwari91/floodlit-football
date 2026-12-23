// Run: node tests/tvshake.mjs   The TV camera glides: no shaking. Autopilot plays on both sides for ~50 s with a
// seeded dice from a fresh kick-off, the TV camera on, one simulation step per drawn frame (FF_SHAKE_MODE=live: the
// game's own clock instead). Every frame records the camera's pan along the touchline and where the ball and the
// players are on the screen. The pan's speed must not change in one frame (a jolt of the whole picture: everyone
// jumps together and back), never turn round in a frame or two, the ball must not jump for one frame,
// and the ball and the man you control must stay on the screen.
// FF_SHAKE_SECS (default 50), FF_SHAKE_SEED (default 7), FF_SHAKE_OUT (a file for the per-frame record).
import fs from "node:fs";
import { launch, serve, tally } from "./_env.mjs";
const SECS = Number(process.env.FF_SHAKE_SECS || 50), SEED = Number(process.env.FF_SHAKE_SEED || 7), MODE = process.env.FF_SHAKE_MODE || "step";
// FF_SHAKE_IN: only work out the figures from a record saved by FF_SHAKE_OUT (no browser).
if (process.env.FF_SHAKE_IN) { console.log(JSON.stringify(shakeStats(JSON.parse(fs.readFileSync(process.env.FF_SHAKE_IN, "utf8"))))); process.exit(0); }
const server = serve(8971), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
// The same dice from the start (the league and the squads too), and in step mode the match stands still until the
// recording starts, so a run is the same match every time.
await ctx.addInitScript(SEED => { let sd = SEED >>> 0; Math.random = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = sd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, SEED);
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton");
if (MODE === "step") { await page.evaluate(() => { window.__ff.hold = true; }); }
await page.click("#ovButton");
await page.waitForFunction(() => { const F = window.__ff; return F && F.state === "play" && F.G3 && F.G3.renderer && F.G3.shot; }, null, { timeout: 90000 });
await page.evaluate(() => window.__ff.setCam("tv"));
await page.waitForFunction(() => window.__ff.G3.shot === "tv" || window.__ff.G3.shot === "intro", null, { timeout: 30000 });
const rec = await page.evaluate(async ([ SECS, SEED, MODE ]) => {
	const F = window.__ff, G3 = F.G3;
	let sd = SEED >>> 0;
	Math.random = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = sd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
	F.autoPilot = true; F.timeLeft = 1e9;
	if (MODE === "step") { F.hold = true; }
	F.calm(); F.kickoffTest(0);
	const cv = G3.renderer.domElement, W = cv.clientWidth, H = cv.clientHeight, V = G3.cam.position.constructor, v = new V();   // (screen: the picture's own pixels)
	const pr = (x, y, z) => { v.set(x, y, z).project(G3.cam); return v.z > 1 || v.z < -1 ? null : [ +((v.x + 1) / 2 * W).toFixed(2), +((1 - v.y) / 2 * H).toFixed(2) ]; };
	const out = [];
	let last = F.drawn;
	const t0 = performance.now(), n = SECS * 60;
	await new Promise(res => {
		function f () {
			if (F.drawn !== last) {
				last = F.drawn;
				const c = G3.cam, rigs = G3.fig && G3.fig.rigOf, pl = F.players.map(p => { const r = rigs && rigs.get(p); return r ? pr(r.root.position.x, r.root.position.y + 15, r.root.position.z) : null; });
				const bp = G3.ball.position, rc = F.receiver;
				out.push({ t: +(performance.now() - t0).toFixed(1), dt: +F.frameDt.toFixed(2), shot: G3.shot, st: F.state, sp: F.setPieceKind, fz: F.freeze, cam: [ +c.position.x.toFixed(3), +c.position.z.toFixed(3) ], fov: +c.fov.toFixed(3), ball: G3.ball.visible ? pr(bp.x, bp.y, bp.z) : null, pl, ctrl: F.ctrl, own: F.ball.owner ? F.players.indexOf(F.ball.owner) : -1, rcv: rc ? F.players.indexOf(rc) : -1, fr: F.frame });
				if (MODE === "step") { F.step(1); }
			}
			if (out.length < n && performance.now() - t0 < SECS * 4000) { requestAnimationFrame(f); } else { res(); }
		}
		requestAnimationFrame(f);
	});
	F.hold = false;
	return { frames: out, W, H, drawMs: F.drawMs };
}, [ SECS, SEED, MODE ]);
if (process.env.FF_SHAKE_OUT) { fs.writeFileSync(process.env.FF_SHAKE_OUT, JSON.stringify(rec)); }
const S = shakeStats(rec);
console.log(JSON.stringify(S));
// What a viewer sees, frame to frame, in open play under the TV camera (a hard cut, its frame left out).
function shakeStats ({ frames: d, W, H, drawMs }) {
	const ok = i => i > 0 && d[i].shot === "tv" && d[i - 1].shot === "tv" && d[i].st === "play" && d[i - 1].st === "play";
	const pan = d.map((f, i) => (i > 0 ? (f.cam[0] - d[i - 1].cam[0]) * 16.67 / Math.max(f.dt, 4) : 0));   // units a 60 Hz frame
	const cut = i => Math.abs(d[i].cam[0] - d[i - 1].cam[0]) > 30 || (!!d[i].sp && d[i].sp !== d[i - 1].sp);   // (a new set piece cuts to it: the players were moved there at once)
	const cuts = d.map((f, i) => i > 0 && (!ok(i) || cut(i)));
	const good = d.map((f, i) => ok(i) && !cuts[i] && !cuts[i - 1] && !(i > 1 && cuts[i - 2]));   // (a cut and the two frames after it: a set piece puts the ball down there)
	let sudden = 0, rev = 0, lastRev = -9, maxPan = 0, jolt = 0, popBack = 0, popSpike = 0, inBall = 0, inMe = 0, nMe = 0, n = 0;
	const big = [], edge = [];
	for (let i = 1; i < d.length; i++) {
		if (!good[i]) { continue; }
		n++; maxPan = Math.max(maxPan, Math.abs(pan[i]));
		const b = d[i].ball, me = d[i].pl[d[i].ctrl];
		if (b && b[0] >= 0 && b[0] <= W && b[1] >= 0 && b[1] <= H) { inBall++; }
		// The man you control, while he matters: on the ball, or the man your pass is going to.
		if (d[i].ctrl === d[i].own || d[i].ctrl === d[i].rcv) { nMe++; if (me && me[0] >= 0 && me[0] <= W && me[1] >= 0 && me[1] <= H) { inMe++; } }
		if (b) { edge.push(Math.abs(b[0] - W / 2) / (W / 2)); }
		if (!good[i - 1]) { continue; }
		if (Math.abs(pan[i] - pan[i - 1]) > 2) { sudden++; big.push([ +(d[i].t / 1000).toFixed(2), +pan[i - 1].toFixed(2), +pan[i].toFixed(2) ]); }
		for (let j = i - 1; j >= Math.max(1, i - 3); j--) { if (good[j] && pan[j] * pan[i] < 0 && Math.abs(pan[j]) > 1 && Math.abs(pan[i]) > 1) { if (i - lastRev > 3) { rev++; } lastRev = i; break; } }
		// The whole picture: how far the players on the screen moved, the median of them, this frame against the last.
		const mv = k => { const a = []; for (let q = 0; q < d[k].pl.length; q++) { const p = d[k].pl[q], o = d[k - 1].pl[q]; if (p && o) { a.push(p[0] - o[0]); } } a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
		if (Math.abs(mv(i) - mv(i - 1)) > 4 && Math.abs(d[i].fov - d[i - 1].fov) < 0.05 && Math.abs(d[i - 1].fov - d[i - 2].fov) < 0.05) { jolt++; }   // (not the lens punching in on a shot)
		// The ball: out and back (this frame's step against the next one's), or one step far longer than both neighbours.
		if (i + 1 < d.length && good[i + 1]) {
			const p0 = d[i - 2] && good[i - 1] ? d[i - 2].ball : null, p1 = d[i - 1].ball, p2 = d[i].ball, p3 = d[i + 1].ball;
			if (p1 && p2 && p3) {
				const ax = p2[0] - p1[0], ay = p2[1] - p1[1], bx = p3[0] - p2[0], by = p3[1] - p2[1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
				if (la > 4 && lb > 4 && ax * bx + ay * by < -0.5 * la * lb) { popBack++; }
				if (p0) { const lz = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (la > 4 + 2 * Math.max(lz, lb)) { popSpike++; } }
			}
		}
	}
	const mins = n / 3600;
	const r = x => +(x / mins).toFixed(1);
	return { frames: d.length, open: n, minutes: +mins.toFixed(2), suddenPerMin: r(sudden), reversalsPerMin: r(rev), maxPan: +maxPan.toFixed(2), joltPerMin: r(jolt), ballBackPerMin: r(popBack), ballSpikePerMin: r(popSpike), ballOn: +(inBall / n).toFixed(4), ballEdge95: +(edge.sort((x, y) => x - y)[Math.floor(edge.length * 0.95)] || 0).toFixed(3), ballEdge99: +(edge[Math.floor(edge.length * 0.99)] || 0).toFixed(3), meOn: +(inMe / Math.max(1, nMe)).toFixed(4), drawMs: +drawMs.toFixed(2), sudden: big.slice(0, 12) };
}
check("TV camera: the pan speed seldom changes in one frame (over 2 units a frame: at most 3 a minute)", S.suddenPerMin <= 3, JSON.stringify(S));
check("TV camera: the pan never turns round within 3 frames (from over a unit a frame one way to over a unit the other)", S.reversalsPerMin <= 0.5, `${S.reversalsPerMin}/min`);
check("TV camera: the whole picture seldom jolts (the players' median screen step changes by over 4 px)", S.joltPerMin <= 3, `${S.joltPerMin}/min`);
check("the ball seldom jumps for one frame (a step over twice as long as the steps either side: at most 8 a minute)", S.ballSpikePerMin <= 8, `${S.ballSpikePerMin}/min, out and back ${S.ballBackPerMin}/min`);
check("the ball stays on the screen (97% of open-play frames)", S.ballOn >= 0.97, `${S.ballOn}`);
check("the man you control stays on the screen while on the ball or the pass is his (97% of those frames)", S.meOn >= 0.97, `${S.meOn}`);
check("enough open play was seen (over half a minute)", S.minutes >= 0.5, `${S.minutes} min`);
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
