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
	const F = window.__ff, FW = F.FW, FH = F.FH, out = {};
	F.hold = true;
	const labels = () => (F.hintItems() || []).map(([ , l ]) => l);
	const fresh = () => { F.calm(); F.ball.lift = false; F.ball.shot = false; };
	fresh(); F.cornerTest(0, true); out.corner = labels();
	fresh(); F.fkTest(0, FW * 0.8, FH / 2); F.step(1); out.fkWall = labels(); out.fkWallHasWall = !!(F.setPiece && F.setPiece.wall);
	// The report: a direct free kick out wide past halfway, no wall (it showed "Curl it over the wall").
	fresh(); F.fkTest(0, FW * 0.6, FH * 0.92); F.step(1); out.fkFar = labels(); out.fkFarHasWall = !!(F.setPiece && F.setPiece.wall);
	out.fkFarOwner = F.ball.owner === F.human();
	F.freeze = 0; F.press("KeyW"); F.release("KeyW"); out.fkFarLift = !!F.ball.lift; out.fkFarTaken = !F.setPiece;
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
check("free kick from far out: no wall, no 'over the wall' hint", !r.fkFarHasWall && !r.fkFar.includes("Curl it over the wall"), JSON.stringify(r.fkFar));
check("free kick from far out: W plays it, but does not lift it at goal", r.fkFarOwner && r.fkFarTaken && !r.fkFarLift);
check("indirect free kick: W does not lift it at goal", !r.fkIndLift);
check("throw-in: your man takes it", r.throwTaker);
const SP = Object.values(SETS).flat().filter(l => ![ "Aim", "Pass", "Long ball", "Cross", "Chip the keeper", "Shoot" ].includes(l));
check("goal kick (the keeper takes it): no set-piece controls", !(r.goalKick || []).some(l => SP.includes(l)), JSON.stringify(r.goalKick));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
