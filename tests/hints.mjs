// Run: node tests/hints.mjs   The hint bar shows only the controls that work for the set piece you are taking:
// a corner's three deliveries, a free kick's (with "over the wall" only when there is a wall to beat), a penalty's,
// a throw-in's; never a mix of two. A direct free kick from far out (no wall) is played like any other: W does not
// lift it at goal.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8851), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const r = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH, out = { FH };
	F.hold = true;
	const labels = () => (F.hintItems() || []).map(([ , l ]) => l);
	const fresh = () => { F.calm(); F.ball.lift = false; F.ball.shot = false; };
	fresh(); F.cornerTest(0, true); out.corner = labels();
	fresh(); F.fkTest(0, FW * 0.8, FH / 2); F.step(1); out.fkWall = labels(); out.fkWallHasWall = !!(F.setPiece && F.setPiece.wall);
	// The report: a direct free kick out wide past halfway, no wall (it showed "Curl it over the wall").
	fresh(); F.fkTest(0, FW * 0.6, FH * 0.92); F.step(1); out.fkFar = labels(); out.fkFarHasWall = !!(F.setPiece && F.setPiece.wall);
	out.fkFarOwner = F.ball.owner === F.human();
	F.freeze = 0; F.press("KeyW"); F.release("KeyW"); out.fkFarLift = !!F.ball.lift; out.fkFarTaken = !F.setPiece;
	// The report: at a free kick in range, turn the taker right up (or down) to pick a side and shoot: it went off
	// that way into the players. It must go at goal, on the side he turned to.
	for (const [ k, dir ] of [ [ "fkUp", -Math.PI / 2 ], [ "fkDown", Math.PI / 2 ] ]) {
		const o = out[k] = { atGoal: 0, gys: [] };
		for (let n = 0; n < 6; n++) {
			fresh(); F.fkTest(0, FW * 0.8, FH / 2); F.step(1); F.freeze = 0;
			const me = F.human(); me.dir = dir;
			F.press("KeyD"); F.step(20); F.release("KeyD");
			for (let i = 0; i < 40 && F.ball.owner === me; i++) { F.step(1); }
			const vx = F.ball.vx, vy = F.ball.vy, gy = vx > 0 ? F.ball.y + vy / vx * (FW - F.ball.x) : null;
			F.step(1);
			if (gy !== null && Math.abs(gy - FH / 2) < FH * 0.12) { o.atGoal++; }
			o.gys.push(gy === null ? null : Math.round(gy));
		}
		o.mean = o.gys.reduce((t, g) => t + (g || 0), 0) / o.gys.length;
	}
	fresh(); F.fkTest(0, FW * 0.8, FH / 2, true); F.step(1); out.fkInd = labels();
	F.freeze = 0; F.press("KeyW"); F.release("KeyW"); out.fkIndLift = !!F.ball.lift;
	fresh(); F.penTest(0); out.pen = labels();
	fresh(); F.penTest(1); out.penThem = labels();
	fresh(); F.throwTest(0, FW * 0.5, true); for (let k = 0; k < 300 && F.restartWalk; k++) { F.step(1); } out.throwTaker = F.setPiece && F.setPiece.taker === F.human() && F.ball.owner === F.human(); out.throw = labels();
	fresh(); F.goalKickTest(0); out.goalKick = labels();
	F.calm(); F.hold = false;
	return out;
});
const SETS = {
	corner: [ "Near post (in-swinger)", "Far post (out-swinger)", "Penalty spot" ],
	fkWall: [ "Pick a side of the goal", "Curl it over the wall", "Drive it low", "Lay it off", "Pass" ],
	fkFar: [ "Aim", "Pass", "Long ball", "Cross", "Chip the keeper", "Shoot" ],
	fkInd: [ "Lay it off (indirect)", "Pass (indirect)", "Long ball", "Cross", "Chip the keeper", "Shoot: needs a touch first" ],
	pen: [ "Pick a side", "Take the penalty" ],
	penThem: [ "Hold to pick your keeper's dive" ],
	throw: [ "Aim", "Short throw", "Long throw" ]
};
for (const [ k, allowed ] of Object.entries(SETS)) {
	const got = r[k] || [];
	check(`${k}: the hint bar shows only that set piece's controls`, got.length > 0 && got.every(l => allowed.includes(l)), JSON.stringify(got));
}
check("corner: all three deliveries shown", SETS.corner.every(l => r.corner.includes(l)), JSON.stringify(r.corner));
check("free kick in range: a wall is up and W curls it over", r.fkWallHasWall && r.fkWall.includes("Curl it over the wall"), JSON.stringify(r.fkWall));
for (const [ k, side ] of [ [ "fkUp", -1 ], [ "fkDown", 1 ] ]) {
	const o = r[k] || {}, w = k === "fkUp" ? "up" : "down";
	check(`free kick, taker turned ${w}: the shot goes at goal, not off into the players (6 of 6)`, o.atGoal === 6, JSON.stringify(o));
	check(`free kick, taker turned ${w}: on average it goes to that side of the goal`, o.atGoal === 6 && Math.sign(o.mean - r.FH / 2) === side, JSON.stringify(o));
}
check("free kick from far out: no wall, no 'over the wall' hint", !r.fkFarHasWall && !r.fkFar.includes("Curl it over the wall"), JSON.stringify(r.fkFar));
check("free kick from far out: W plays it, but does not lift it at goal", r.fkFarOwner && r.fkFarTaken && !r.fkFarLift);
check("indirect free kick: W does not lift it at goal", !r.fkIndLift);
check("throw-in: your man takes it", r.throwTaker);
const SP = Object.values(SETS).flat().filter(l => ![ "Aim", "Pass", "Long ball", "Cross", "Chip the keeper", "Shoot" ].includes(l));
check("goal kick (the keeper takes it): its own two controls, no other set piece's", [ "Goal kick short", "Goal kick long" ].every(l => (r.goalKick || []).includes(l)) && !(r.goalKick || []).some(l => SP.includes(l)), JSON.stringify(r.goalKick));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
