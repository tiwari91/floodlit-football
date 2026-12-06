// Run: node tests/backpass.mjs   The computer's man on the ball keeps going into open grass, and in the last
// third, with no one on him, lays it off sideways or forward, never back. Positions are set by hand and the
// choice is read straight from the code, so no match is played.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8841), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const r = await page.evaluate(() => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.hold = true;
	const fwd = F.attackX(1) === FW ? 1 : -1, X = f => (fwd > 0 ? FW * f : FW * (1 - f));
	const ours = F.players.filter(q => q.team === 1 && q.role !== "gk"), theirs = F.players.filter(q => q.team === 0);
	const [ p, behind, wide, ahead ] = ours;
	function scene (at, defGap) {
		ours.forEach((q, i) => { q.x = X(0.2); q.y = 40 + i * 30; });   // the rest far back, out of reach
		theirs.forEach((q, i) => { q.x = X(0.97); q.y = 60 + i * 40; });
		p.x = X(at); p.y = FH / 2;
		behind.x = X(at - 0.07); behind.y = FH / 2 + 20;                  // free, a few yards behind the ball
		wide.x = X(at + 0.02); wide.y = FH / 2 - 200;                      // level, out wide, marked
		ahead.x = X(at + 0.1); ahead.y = FH / 2 + 60;                      // ahead, marked
		theirs[1].x = ahead.x + fwd * 25; theirs[1].y = ahead.y;
		theirs[3].x = wide.x + fwd * 25; theirs[3].y = wide.y;
		if (defGap) { theirs[2].x = p.x + fwd * defGap; theirs[2].y = p.y + 10; }
	}
	const had = F.style[1]; F.style[1] = "possession";   // the side that lays it off most
	const out = {};
	scene(0.55, 0); out.openRoom = F.roomAhead(p);
	scene(0.55, 90); out.blockedRoom = F.roomAhead(p);
	scene(0.75, 0); const late = F.layOffTarget(p, false); out.late = late === behind ? "behind" : late === wide ? "wide" : late === ahead ? "ahead" : String(late);
	scene(0.75, 30); const press = F.layOffTarget(p, true); out.pressed = press === behind ? "behind" : press ? "other" : "none";
	F.style[1] = had; F.hold = false;
	return out;
});
check("open grass ahead counts as room", r.openRoom === true, JSON.stringify(r));
check("a defender in front takes the room away", r.blockedRoom === false, JSON.stringify(r));
check("last third, no pressure: no ball back to the free man behind", r.late !== "behind", JSON.stringify(r));
check("under pressure he still finds a man", r.pressed !== "none", JSON.stringify(r));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
