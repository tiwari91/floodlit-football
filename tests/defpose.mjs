// Run: node tests/defpose.mjs   Defending as it is drawn and as it moves: the jockeying stance (low, feet apart), a leg
// thrown out across a shot, the leg going in for a standing tackle, and a slide that slows on the grass and leaves
// him getting up afterwards. Poses are measured on the rig (poseProbe), the slide in the simulation.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8857), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
await ctx.route(/fonts\.googleapis|fonts\.gstatic|zgo\.at|goatcounter/, r => r.abort());   // the web fonts and the visit counter are not under test, and a slow answer from either holds the page up
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000, waitUntil: "commit" }); await page.waitForSelector("#ovButton"); await page.click("#ovButton", { timeout: 120000 });
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0 && window.__ff.G3 && window.__ff.G3.fig, null, { timeout: 90000 });
const r = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, out = {};
	F.hold = true;
	for (let i = 0; i < 3000 && (F.state !== "play" || F.setPiece || F.restartWalk); i++) { F.step(1); }
	F.freeze = 0; F.timeLeft = 1e9; F.autoSwitchMode = "manual"; F.manualLock = 1e9;
	const me = F.human(), d = F.outfield(1).find(q => q.role === "def");
	const park = () => { for (const q of F.players) { if (q === me || q === d || q.role === "gk") { continue; } q.x = q.team === 1 ? FW - 50 : 50; q.y = 30 + 22 * F.players.indexOf(q); q.vx = q.vy = 0; } };
	const still = q => Object.assign(q, { vx: 0, vy: 0, kickCd: 0, slideAI: 0, slideCd: 0, lunge: 0, lungeCd: 0, plant: 0, pokeA: 0, missT: 0, upT: 0, kickA: 0, windUp: 0, fall: 0, jump: 0, runAmt: 0, shuf: 0, jockW: 0, legK: 1, stride: 0 });
	// The feet and hips of the probe figure, in the man's own frame (x ahead of him, z to his right, y up).
	const feet = (p, n = 40) => {
		const g = F.poseProbe(p, n), c = Math.cos(p.dir), s = Math.sin(p.dir), res = { hip: g.hips.getWorldPosition(g.hips.position.clone()).y };
		res.f = [ 0, 1 ].map(i => { const v = g.an[i].getWorldPosition(g.an[i].position.clone()), dx = v.x - p.x, dz = v.z - p.y; return { x: dx * c + dz * s, z: -dx * s + dz * c, y: v.y }; });
		return res;
	};
	park(); still(me); still(d);
	// Standing, nobody near with the ball.
	d.x = FW * 0.7; d.y = FH / 2; d.dir = Math.PI; me.x = FW * 0.3; me.y = FH / 2 + 200; me.dir = 0;
	F.ball.owner = null; F.ball.x = 60; F.ball.y = 60; F.ball.z = 0; F.ball.vx = F.ball.vy = 0; F.ball.shot = false;
	const stand = feet(d);
	// Jockeying: the carrier a couple of yards in front of him.
	me.x = d.x - 34; me.y = d.y; F.ball.owner = me; F.ball.x = me.x + 16; F.ball.y = me.y;
	const jk = feet(d);
	out.jockey = { drop: +(stand.hip - jk.hip).toFixed(2), wide: +(Math.abs(jk.f[1].z - jk.f[0].z) - Math.abs(stand.f[1].z - stand.f[0].z)).toFixed(2), w: +(d.jockW || 0).toFixed(2) };
	// A standing tackle: the leg in at the top of the stab.
	d.jockW = 0; d.pokeA = 8; const stab = feet(d, 1); d.pokeA = 0;
	out.stab = { reach: +Math.max(stab.f[0].x, stab.f[1].x).toFixed(2), stand: +Math.max(stand.f[0].x, stand.f[1].x).toFixed(2) };
	// A shot going past him on each side: the leg on that side goes out across it.
	out.block = [ -1, 1 ].map(side => {
		me.x = d.x - 120; me.y = d.y + 200; d.jockW = 0;
		const B = F.ball; B.owner = null; B.shot = true; B.headed = false; B.lastBy = me; B.kickedAt = F.frame - 3; B.z = 0; B.vz = 0;
		B.x = d.x - 40; B.y = d.y + side * 9; B.vx = 12; B.vy = 0;   // from in front of him (he faces -x), passing 9 to one side
		const b = feet(d, 1), far = b.f.reduce((a, f) => (Math.abs(f.z) > Math.abs(a.z) ? f : a));
		B.shot = false;
		// He faces -x, so +y in the world is to his left (-z in his frame).
		return { z: +far.z.toFixed(2), y: +far.y.toFixed(2), wantSide: -side };
	});
	out.standZ = +Math.max(Math.abs(stand.f[0].z), Math.abs(stand.f[1].z)).toFixed(2); out.standY = +stand.f[0].y.toFixed(2);
	// The slide, in the simulation: from a standstill and from a run, with nobody near.
	const slide = run => {
		park(); still(me); still(d); d.x = FW - 80; d.y = 60;
		me.x = FW * 0.3; me.y = FH / 2; me.dir = 0; me.sprintFuel = 1;
		F.ball.owner = null; F.ball.x = FW * 0.3 + 600; F.ball.y = FH / 2 + 300; F.ball.vx = F.ball.vy = 0; F.ball.z = 0; F.possTeam = 1;
		if (run) { F.key("ArrowRight", true); for (let i = 0; i < 50; i++) { F.step(1); park(); d.x = FW - 80; d.y = 60; } }
		const x0 = me.x; me.lunge = 14; me.lungeCd = 45; me.slideHit = false;
		const sp = []; let end = -1, endAt = -1, upEnd = -1;
		for (let i = 0; i < 40; i++) {
			F.step(1); park(); d.x = FW - 80; d.y = 60;
			if (me.lunge > 0 || i === 0) { sp.push(Math.hypot(me.vx, me.vy)); } else if (end < 0) { end = me.x; endAt = i; }
			if (endAt >= 0 && i === endAt + 9) { upEnd = Math.hypot(me.vx, me.vy); }
		}
		const after = Math.hypot(me.vx, me.vy);
		F.key("ArrowRight", false);
		return { dist: +((end < 0 ? me.x : end) - x0).toFixed(1), peak: +Math.max(...sp).toFixed(2), last: +sp[sp.length - 1].toFixed(2), upEnd: +upEnd.toFixed(2), after: +after.toFixed(2), run };
	};
	out.slideStand = slide(false); out.slideRun = slide(true);
	return out;
});
console.log(JSON.stringify(r));
check("jockeying he is low with his feet apart (hips 1+ lower, feet 1.5+ wider than standing)", r.jockey.w > 0.9 && r.jockey.drop > 1 && r.jockey.wide > 1.5, JSON.stringify(r.jockey));
check("a standing tackle puts a leg well out in front of him", r.stab.reach > r.stab.stand + 5, JSON.stringify(r.stab));
check("a shot passing him: the leg on that side goes out across it, off the grass", r.block.every(b => Math.sign(b.z) === b.wantSide && Math.abs(b.z) > r.standZ + 4 && b.y > r.standY + 1), JSON.stringify([ r.block, r.standZ, r.standY ]));
check("a slide slows along the grass (it used to be one speed all the way)", r.slideRun.last < r.slideRun.peak * 0.8 && r.slideStand.last < r.slideStand.peak * 0.9, JSON.stringify([ r.slideStand, r.slideRun ]));
check("a slide from a run carries further than one from a standstill, and neither is a rocket (under 60)", r.slideRun.dist > r.slideStand.dist + 6 && r.slideRun.dist < 60 && r.slideStand.dist > 25, JSON.stringify([ r.slideStand.dist, r.slideRun.dist ]));
check("after a slide he is getting up, not running (with the arrow still held), then he is away", r.slideRun.upEnd >= 0 && r.slideRun.upEnd < 0.6 && r.slideRun.after > 1.2, JSON.stringify(r.slideRun));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
