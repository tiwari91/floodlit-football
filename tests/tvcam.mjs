// Run: node tests/tvcam.mjs   The TV camera looks only a little past the near boards: the near stand is left
// out of that shot, and further out a flat surround filled half the screen (and the sky under the end stands showed). With the
// ball on the near touchline, the bottom edge of the picture meets the ground about 60 past the boards.
import { launch, serve, sleep, tally } from "./_env.mjs";
const server = serve(8844), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3 && window.__ff.G3.renderer, null, { timeout: 90000 });
await page.evaluate(() => window.__ff.setCam("tv"));
await page.waitForFunction(() => window.__ff.G3.shot === "tv", null, { timeout: 30000 });   // past the opening crowd shots
// Where the bottom edge of the picture (its middle) meets the ground, and the pitch depth, with the ball at depth y.
async function bottomAt (fy) {
	await page.evaluate(f => {
		const F = window.__ff, p = F.players[F.ctrl];
		F.hold = true;
		p.x = F.FW * 0.3; p.y = F.FH * f; p.vx = p.vy = 0;
		F.ball.owner = p; F.ball.x = p.x + 6; F.ball.y = p.y; F.ball.z = 0;
	}, fy);
	await sleep(4500);   // the camera glides in depth (about a second per two thirds of the way): let it settle
	return page.evaluate(() => {
		const F = window.__ff, cam = F.G3.cam;
		cam.updateMatrixWorld();
		const V = cam.position.constructor, d = new V(0, -1, 0.5).unproject(cam).sub(cam.position).normalize();
		const t = -cam.position.y / d.y;
		return { z: Math.round(cam.position.z + d.z * t), FH: F.FH, shot: F.G3.shot };
	});
}
const near = await bottomAt(0.98), mid = await bottomAt(0.5);
check("TV shot, ball on the near touchline: the picture shows the near boards and only a strip past them", near.shot === "tv" && near.z <= near.FH + 13 + 60 + 15, JSON.stringify(near));
check("TV shot, ball in midfield: the same holds", mid.z <= mid.FH + 13 + 60 + 15, JSON.stringify(mid));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
