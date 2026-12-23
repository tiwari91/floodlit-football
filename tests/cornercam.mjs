// Run: node tests/cornercam.mjs   Corners in the TV camera read like open play. As the corner is given the picture is
// already on it (a cut, not a slow glide from wherever play was): the taker stands clear of the edges and of the key
// hints, both posts and most of your side are in the picture, and the far stand takes little of it. While the players
// set up, the shirt numbers stay up, and over your own corner the three places it can go are marked with the key that
// sends it there (S near post, Q far post, W the spot), with no pass ring on a man the corner would not go to.
// For your corners and theirs, near side and far side, both halves. CORNERCAM_SHOTS=<dir> saves a picture of each moment.
import fs from "node:fs";
import path from "node:path";
import { launch, serve, sleep, tally } from "./_env.mjs";
const server = serve(8950), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const SHOTS = process.env.CORNERCAM_SHOTS || "";
if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); }
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "tv"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3 && window.__ff.G3.renderer, null, { timeout: 90000 });
await page.evaluate(() => window.__ff.setCam("tv"));
await page.waitForFunction(() => window.__ff.G3.shot === "tv", null, { timeout: 30000 });   // past the opening crowd shots

// What the picture shows now: points in normalised screen units (-1..1 across, -1 bottom to 1 top).
const measure = () => page.evaluate(() => {
	const F = window.__ff, G3 = F.G3, cam = G3.cam, V = cam.position.constructor, sw = F.halfDone;
	const ndc = (x, y, z) => { const v = new V(sw ? F.FW - x : x, z, y).project(cam); return v.z > 1 ? null : [ +v.x.toFixed(3), +v.y.toFixed(3) ]; };
	const on = s => !!s && Math.abs(s[0]) <= 1 && Math.abs(s[1]) <= 1;
	const sp = F.setPiece, cp = F.cornerPlan, tk = sp && sp.taker;
	const gx = cp ? cp.gx : tk && tk.x < F.FW / 2 ? 0 : F.FW, goal = F.FW >= 1700 ? 190 : F.FW >= 1250 ? 150 : 120;
	const posts = [ ndc(gx, F.FH / 2 - goal / 2, 0), ndc(gx, F.FH / 2 + goal / 2, 0) ];
	const mine = F.players.filter(p => p.team === 0), far = ndc(tk ? tk.x : F.FW / 2, -13, 8);
	return {
		shot: G3.shot, freeze: F.freeze, sp: sp ? sp.kind + sp.team : null, delivered: cp ? cp.delivered : null,
		taker: tk ? ndc(tk.x, tk.y, 0) : null, takerHead: tk ? ndc(tk.x, tk.y, 46) : null, posts, postsOn: posts.every(on),
		mineOn: mine.filter(p => on(ndc(p.x, p.y, 0))).length, mineN: mine.length,
		above: far ? +Math.max(0, Math.min(1, (1 - far[1]) / 2)).toFixed(3) : 1,   // the share of the picture above the far boards
		tags: G3.tagsAt === F.drawn || G3.tagsAt === F.drawn - 1, chips: G3.cnrChipsAt >= F.drawn - 1 ? G3.cnrChips : null,
		passRing: !!(G3.marks && G3.marks.pass && G3.marks.pass.visible), ms: +F.drawMs.toFixed(2), gpu: F.dyn && F.dyn.has ? +F.dyn.ms.toFixed(2) : null
	};
});
async function snap (name) { if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); } }

const out = {};
for (const att of [ 0, 1 ]) {
	for (const top of [ false, true ]) {
		for (const half of [ 1, 2 ]) {
			const name = `c-${att === 0 ? "for" : "against"}-${top ? "far" : "near"}-h${half}`;
			// Play near that corner first (the ball loose by the byline at the edge of the box), and let the camera settle there.
			await page.evaluate(([ att, top, half ]) => {
				const F = window.__ff;
				F.hold = true; F.calm(); F.halfDone = half === 2; F.autoPilot = false;
				const gx = att === 1 ? 0 : F.FW, inward = gx ? -1 : 1, sy = top ? -1 : 1;
				const p = F.players.filter(q => q.team === att && q.role !== "gk")[0];
				p.x = gx + inward * 140; p.y = F.FH / 2 + sy * 260; p.vx = p.vy = 0;
				F.ball.owner = p; F.ball.x = p.x; F.ball.y = p.y; F.ball.z = 0;
				for (const q of F.players) { if (q.role !== "gk" && q !== p) { q.x += (gx - q.x) * (q.team === att ? 0.45 : 0.6); } }   // both sides pushed up toward that end, as in play there
			}, [ att, top, half ]);
			await sleep(1800);
			await page.evaluate(([ att, top ]) => { const F = window.__ff; F.ball.owner = null; F.cornerTest(att, top); }, [ att, top ]);
			await sleep(60);
			const award = await measure(); await snap(`${name}-0-award`);
			check(`${name}: the corner is given`, award.sp === `corner${att}`, `${award.sp}, ${award.shot}`);
			await sleep(900);
			const pause = await measure(); await snap(`${name}-1-freeze`);
			await page.evaluate(() => { const F = window.__ff; for (let i = 0; i < 200 && F.freeze > 0; i++) { F.step(1); } });
			await sleep(700);
			const ready = await measure(); await snap(`${name}-2-ready`);
			// The delivery: your S (an in-swinger to the near post), or the computer's own choice.
			if (att === 0) { await page.keyboard.press("KeyS"); await sleep(50); }
			await page.evaluate(() => { const F = window.__ff; for (let i = 0; i < 300 && F.cornerPlan && !F.cornerPlan.delivered; i++) { F.step(1); } for (let i = 0; i < 22; i++) { F.step(1); } });
			await sleep(400);
			const flight = await measure(); await snap(`${name}-3-flight`);
			out[name] = { award, pause, ready, flight };
			const t = award.taker, okY = t && t[1] >= -0.75 && t[1] <= 0.8 && Math.abs(t[0]) <= 0.95;
			check(`${name}: as it is given, the taker is in the picture clear of its edges`, okY, JSON.stringify(t));
			if (!top) { const r = ready.taker; check(`${name}: on the near side the taker stands clear of the key hints at the foot (feet at -0.52 or higher)`, !!r && r[1] >= -0.52, JSON.stringify(r)); }
			check(`${name}: both posts in the picture`, award.postsOn && ready.postsOn, JSON.stringify([ award.posts, ready.posts ]));
			check(`${name}: at least 7 of your side in the picture`, award.mineOn >= 7 && ready.mineOn >= 7, `${award.mineOn}, ${ready.mineOn} of ${award.mineN}`);
			check(`${name}: under a fifth of the picture above the far boards`, award.above < 0.2 && ready.above < 0.2, `${award.above}, ${ready.above}`);
			check(`${name}: the shirt numbers stay up while they set up`, pause.tags && ready.tags, JSON.stringify([ pause.tags, ready.tags ]));
			if (att === 0) {
				check(`${name}: the three places it can go are marked S, Q and W`, pause.chips === "SQW" && ready.chips === "SQW" && !ready.passRing, JSON.stringify([ pause.chips, ready.chips, ready.passRing ]));
			}
		}
	}
}
await page.evaluate(() => { window.__ff.hold = false; });
if (SHOTS) { fs.writeFileSync(path.join(SHOTS, "cornercam.json"), JSON.stringify(out, null, 1)); }
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
