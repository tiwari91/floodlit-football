// Run: node tests/heading.mjs   Headers (src/game/30, header / headPass / flickOn / clearance): most headers at
// goal are headed down into the turf, a header takes pace from the cross when it is glanced on along its line, a
// long ball over a man with a runner beyond is flicked on (its line and most of its pace kept), and a clearance
// under a challenge does not go as far.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8859), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const r = await page.evaluate(() => {
	const F = window.__ff, b = F.ball, FW = F.FW, FH = F.FH;
	F.autoPilot = true; F.freeze = 0;
	const fwd = F.outfield(0).filter(q => q.role === "fwd"), p = fwd[0], mate = fwd[1] || F.outfield(0).find(q => q.role === "mid"), passer = F.outfield(0).find(q => q.role === "def");
	const opp = F.outfield(1);
	// Everyone out of the way; the ball in the air over p, coming at (vx, vy), last played by `by`.
	const set = (px, py, vx, vy, by) => {
		for (const q of F.players) { if (q !== p) { q.x = q.team === 0 ? 60 : FW - 60; q.y = 60; q.vx = q.vy = 0; } }
		p.x = px; p.y = py; p.vx = p.vy = 0; p.dir = 0; p.kickCd = 0; p.jump = 0;
		b.owner = null; b.x = px + 4; b.y = py; b.z = 40; b.vx = vx; b.vy = vy; b.vz = -2; b.lastBy = by; b.shot = false; b.headed = false; b.curlT = 0;
		F.offside.team = -1; F.offside.set = new Set();
	};
	const sp = () => Math.hypot(b.vx, b.vy), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
	const out = {};
	// 1. Headers at goal from the penalty spot: a cross from the wing (across him), 60 of them.
	let down = 0, bounce = 0; const sps = [];
	for (let i = 0; i < 60; i++) {
		set(FW - 150, FH / 2 + 20, 0, -8, passer);
		F.header(p);
		sps.push(sp());
		if (b.vz < 0) {
			down++;
			// Fly it: it must touch the grass before the goal line.
			let hit = false;
			for (let f = 0; f < 40 && b.x < FW - 2; f++) { const z0 = b.z; F.stepBallTest(); if (b.z === 0 && z0 > 0) { hit = true; break; } }
			if (hit) { bounce++; }
		}
	}
	out.down = down; out.bounce = bounce; out.spMin = Math.min(...sps); out.spMax = Math.max(...sps); out.kind = p.headK;
	// 2. Pace from the cross: glanced on along its line against turned back the way it came.
	const on = [], back = [];
	for (let i = 0; i < 40; i++) {
		set(FW - 200, FH / 2, 10, 0, passer); F.header(p); on.push(sp() / (b.vz < 0 ? 1.08 : 1));
		set(FW - 200, FH / 2, -10, 0, passer); F.header(p); back.push(sp() / (b.vz < 0 ? 1.08 : 1));
	}
	out.on = mean(on); out.back = mean(back);
	// 3. A flick-on: a long ball from the back travelling upfield over p at halfway, a runner 150 beyond.
	const flicks0 = F.tally.flicks || 0;
	set(FW * 0.5, FH / 2, 8, 0.5, passer);
	mate.x = p.x + 150; mate.y = p.y + 30; opp[0].x = FW - 200; opp[0].y = FH / 2; opp[1].x = FW - 220; opp[1].y = FH / 2 + 80;
	const a0 = Math.atan2(b.vy, b.vx), v0 = sp();
	F.headPass(p);
	out.flick = { n: (F.tally.flicks || 0) - flicks0, kind: p.headK, turn: Math.abs(Math.atan2(b.vy, b.vx) - a0), keep: sp() / v0, vz: b.vz, toRunner: b.intended === mate, headed: b.headed };
	// 4. The same ball with nobody beyond him: no flick-on (he nods it to someone, or clears it).
	set(FW * 0.5, FH / 2, 8, 0.5, passer);
	const f1 = F.tally.flicks || 0;
	F.headPass(p);
	out.noRunner = (F.tally.flicks || 0) - f1;
	// 5. A ball travelling back toward his own goal is never flicked on.
	set(FW * 0.5, FH / 2, -8, 0, passer);
	mate.x = p.x - 150; mate.y = p.y + 20;
	out.backward = F.flickOn(p, true) ? 1 : 0;
	// 6. A runner beyond the last defender (offside) is not flicked to.
	set(FW * 0.5, FH / 2, 8, 0, passer);
	mate.x = FW - 100; mate.y = p.y + 10; for (const q of opp) { q.x = FW * 0.5 + 60; q.y = 100; }
	out.offsideRunner = F.flickOn(p, true) ? 1 : 0;
	// 7. Clearances: free, and with a man on his back.
	const free = [], tight = [], d = F.outfield(0).find(q => q.role === "def" && q !== passer) || passer;
	const clr = c => { for (const q of F.players) { if (q !== d) { q.x = FW - 60; q.y = 60; } } d.x = 120; d.y = FH / 2 + 30; d.vx = d.vy = 0; d.kickCd = 0; b.owner = null; b.x = d.x; b.y = d.y; b.z = 40; b.vx = -8; b.vy = 2; b.vz = -2; b.lastBy = opp[0]; F.offside.team = -1; F.offside.set = new Set(); F.clearance(d, c); return sp(); };
	let away = 0; for (let i = 0; i < 60; i++) { free.push(clr(false)); if (b.vx > 5) { away++; } tight.push(clr(true)); if (b.vx > 5) { away++; } }
	out.clearFwd = away;
	out.free = mean(free); out.tight = mean(tight); out.clearVx = b.vx; out.clearKind = d.headK;
	return out;
});
check("most headers at goal are headed down (24 to 48 of 60)", r.down >= 24 && r.down <= 48, String(r.down));
check("a header down hits the turf before the line", r.bounce >= r.down - 3 && r.bounce > 0, `${r.bounce} of ${r.down}`);
check("a header is softer than a shot (pace 8 to 14.7)", r.spMin >= 7.9 && r.spMax <= 14.7, `${r.spMin.toFixed(1)}..${r.spMax.toFixed(1)}`);
check("glanced on along the cross's line it goes harder than turned back (by 1 or more)", r.on > r.back + 1, `${r.on.toFixed(2)} vs ${r.back.toFixed(2)}`);
check("a long ball with a runner beyond is flicked on", r.flick.n === 1 && r.flick.kind === "flick" && r.flick.headed, JSON.stringify(r.flick));
check("the flick keeps the ball's line (within 0.5 rad) and most of its pace (60 to 90%)", r.flick.turn < 0.5 && r.flick.keep > 0.6 && r.flick.keep < 0.9, `${r.flick.turn.toFixed(2)} rad, ${(100 * r.flick.keep).toFixed(0)}%`);
check("the flick is for the runner", r.flick.toRunner, "");
check("nobody beyond him: no flick-on", r.noRunner === 0, String(r.noRunner));
check("a ball going back toward his own goal is not flicked on", r.backward === 0, String(r.backward));
check("an offside runner is not flicked to", r.offsideRunner === 0, String(r.offsideRunner));
check("a clearance under a challenge goes less far than a free one", r.tight < r.free - 0.5, `${r.tight.toFixed(2)} vs ${r.free.toFixed(2)}`);
// (by design about one in five comes off the side of his head and goes behind for a corner: the one clearance this
// used to look at was that one three times in ten)
check("most clearances go away from his own goal (76 or more of 120; the rest go behind for a corner)", r.clearFwd >= 76 && r.clearFwd < 120 && r.clearKind === "clear", String(r.clearFwd));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
