// Run: node tests/trick.mjs   A trick of your own: X with the ball. A step-over by default, a drag-back with the stick
// held back, a body feint with it held to a side (and he goes that way); it runs its course and he keeps the ball;
// the hint bar shows it; without the ball X is still the slide tackle.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8857), browser = await launch();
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
	const scene = held => {
		F.calm(); for (const c of [ "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown" ]) { F.key(c, false); }
		const p = F.human(), opp = F.outfield(1);
		for (const q of F.players) { if (q !== p) { q.x = q.team === 0 ? 200 : FW - 150; q.y = 80 + 60 * F.players.indexOf(q) % (FH - 160); q.vx = q.vy = 0; } }
		p.x = FW * 0.5; p.y = FH / 2; p.vx = 2; p.vy = 0; p.dir = 0; p.skill = null; p.trickCd = 0; p.windUp = 0;
		opp[0].x = p.x + 70; opp[0].y = p.y + 6; opp[0].sold = 0;
		F.ball.owner = p; F.ball.x = p.x + 10; F.ball.y = p.y; F.ball.vx = F.ball.vy = 0; F.ball.z = 0;
		for (const c of held) { F.key(c, true); }
		F.step(1);
		F.press("KeyX"); F.release("KeyX");
		const kind = p.skill ? p.skill.kind : null, side = p.skill ? p.skill.side : 0, y0 = p.y;
		let n = 0, kept = true;
		for (; n < 80 && p.skill; n++) { opp[0].x = p.x + 70; F.step(1); if (F.ball.owner !== p) { kept = false; break; } }
		for (const c of held) { F.key(c, false); }
		return { kind, side, n, kept, dy: p.y - y0, lunge: p.lunge > 0 };
	};
	out.plain = scene([]);
	out.back = scene([ "ArrowLeft" ]);
	out.down = scene([ "ArrowDown" ]);
	out.up = scene([ "ArrowUp" ]);
	out.hint = (F.hintItems() || []).map(([ , l ]) => l);
	// A double tap of A with the ball does nothing (the trick is on X only).
	{ F.calm(); const p = F.human(); p.skill = null; p.trickCd = 0; F.ball.owner = p; F.ball.x = p.x + 10; F.ball.y = p.y; F.step(1);
		F.press("KeyA"); F.release("KeyA"); F.step(2); F.press("KeyA"); F.release("KeyA"); F.step(1); out.dtap = !!p.skill; }
	// Without the ball X slides, as before.
	F.calm(); const p = F.human(); p.lunge = 0; p.lungeCd = 0; p.skill = null;
	const o = F.outfield(1)[0]; o.x = p.x + 60; o.y = p.y; F.ball.owner = o; F.ball.x = o.x; F.ball.y = o.y;
	F.step(1); F.press("KeyX"); F.release("KeyX"); F.step(1);
	out.slide = { lunge: p.lunge > 0, skill: !!p.skill };
	return out;
});
check("X with the ball: a step-over, run to its end with the ball kept", r.plain.kind === "stepover" && r.plain.kept && r.plain.n > 20 && r.plain.n < 45 && !r.plain.lunge, JSON.stringify(r.plain));
check("the stick held back: a drag-back", r.back.kind === "drag" && r.back.kept, JSON.stringify(r.back));
check("the stick held to a side: a body feint that goes that way", r.down.kind === "feint" && r.down.side === 1 && r.down.dy > 5 && r.up.kind === "feint" && r.up.side === -1 && r.up.dy < -5, JSON.stringify([ r.down, r.up ]));
check("the hint bar shows Trick with the ball", r.hint.includes("Trick"), JSON.stringify(r.hint));
check("a double tap of A with the ball is not a trick", r.dtap === false, String(r.dtap));
check("X without the ball is still the slide tackle", r.slide.lunge && !r.slide.skill, JSON.stringify(r.slide));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
