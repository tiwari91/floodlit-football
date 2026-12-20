// Run: node tests/gaitlook.mjs   A jog and a sprint read as different runs, and a man cutting puts his weight on the
// outside foot with his head into the turn. From the posing code alone (poseProbe), over a full stride:
// a jog keeps the heel lower and the thigh lower than a sprint, swings the arms less and runs more upright;
// cutting to his right, his left boot is set wider and his head turns right (and the other way round).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8977), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 600 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-gfx", "high"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push(e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.fig && window.__ff.G3.fig.body, null, { timeout: 90000 });
const r = await page.evaluate(() => {
	const F = window.__ff; F.hold = true;
	const p = F.outfield(0)[2], W = n => n.getWorldPosition(n.position.clone()), probe = F.G3.fig.rigs[F.G3.fig.rigs.length - 1];
	const run = (v, ra, spr, lat = 0) => {
		const m = { knee: 0, thigh: -9, arm: [ 9, -9 ], lean: 0, n: 0, foot: [ 0, 0 ], yaw: 0 };
		Object.assign(p, { x: F.FW / 2, y: F.FH / 2, vx: v, vy: 0, dir: 0, runAmt: ra, sprintAmt: spr, shuf: 0, plant: 0, kickA: 0, windUp: 0, stride: 0, jockW: 0, shieldW: 0 });
		for (let f = 0; f < 60; f++) {
			p.stride += v * 0.11; p.x += v;
			probe.lat = lat;
			const rg = F.poseProbe(p, 1);
			m.knee = Math.max(m.knee, -rg.kn[0].rotation.z, -rg.kn[1].rotation.z); m.thigh = Math.max(m.thigh, rg.hip[0].rotation.z, rg.hip[1].rotation.z);
			m.arm[0] = Math.min(m.arm[0], rg.sh[0].rotation.z); m.arm[1] = Math.max(m.arm[1], rg.sh[0].rotation.z);
			const hp = W(rg.hips), nk = W(rg.neck); m.lean += Math.atan2(nk.x - hp.x, nk.y - hp.y) * 57.3; m.n++;
			for (let i = 0; i < 2; i++) { m.foot[i] += rg.gait.feet[i].z; }
			m.yaw += rg.neck.rotation.y;
		}
		return { knee: +m.knee.toFixed(2), thigh: +m.thigh.toFixed(2), arm: +(m.arm[1] - m.arm[0]).toFixed(2), lean: +(m.lean / m.n).toFixed(1), foot: m.foot.map(x => +(x / m.n).toFixed(2)), yaw: +(m.yaw / m.n).toFixed(3) };
	};
	const out = { jog: run(1.6, 0.45, 0), sprint: run(3.4, 1, 1), straight: run(2.6, 1, 0), right: run(2.6, 1, 0, 0.5), left: run(2.6, 1, 0, -0.5) };
	probe.lat = 0;
	return out;
});
const { jog, sprint, straight, right, left } = r;
check("a jog folds the knee clearly less than a sprint (by 0.35 or more)", sprint.knee - jog.knee >= 0.35, JSON.stringify({ jog, sprint }));
check("and drives the thigh less high (by 0.3 or more)", sprint.thigh - jog.thigh >= 0.3, JSON.stringify({ jog: jog.thigh, sprint: sprint.thigh }));
check("swings the arms less (the sprint's swing at least 1.3 times the jog's)", sprint.arm >= jog.arm * 1.3, JSON.stringify({ jog: jog.arm, sprint: sprint.arm }));
check("and runs more upright (the sprint leans 12 degrees or more further)", sprint.lean - jog.lean >= 12, JSON.stringify({ jog: jog.lean, sprint: sprint.lean }));
// (the rig's side 0, his left, is on -z)
check("cutting right, his left (outside) boot is set wider than running straight", right.foot[0] < straight.foot[0] - 0.4 && Math.abs(right.foot[1] - straight.foot[1]) < 0.4, JSON.stringify({ straight: straight.foot, right: right.foot }));
check("cutting left, his right (outside) boot is set wider", left.foot[1] > straight.foot[1] + 0.4 && Math.abs(left.foot[0] - straight.foot[0]) < 0.4, JSON.stringify({ straight: straight.foot, left: left.foot }));
check("and his head turns into the turn, ahead of his body (right one way, left the other)", right.yaw < straight.yaw - 0.05 && left.yaw > straight.yaw + 0.05, JSON.stringify({ straight: straight.yaw, right: right.yaw, left: left.yaw }));
check("no page errors", !errs.length, errs.slice(0, 3).join(" | "));
const failed = done(); await browser.close(); process.exit(failed ? 1 : 0);
