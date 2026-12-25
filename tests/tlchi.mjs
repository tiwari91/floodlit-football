// Run: node tests/tlchi.mjs   The touchline box (45a) films the manager from a few yards: on Medium and High he gets
// one of the finer bodies there (41 wantHi3D), as a man that close to the main camera does; on Light and Low, never.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8963), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const shot = process.env.FF_TLC_SHOT || "";
async function run (gfx) {
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
	await ctx.addInitScript(g => { try { localStorage.setItem("ff-cam2", "tv"); localStorage.setItem("ff-gfx", g); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); localStorage.setItem("ff-played", "5"); } catch (e) { /* none */ } }, gfx);
	const page = await ctx.newPage(), errs = [];
	page.on("pageerror", e => errs.push(e.message));
	await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton");
	await page.click("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.bodyRaw && window.__ff.G3.fig.rigs.some(r => r.body && r.body.visible), null, { timeout: 90000 });
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { polling: 100 });
	const r = await page.evaluate(async () => {
		const F = window.__ff, G = F.G3, wait = ms => new Promise(res => setTimeout(res, ms));
		// (the cut is skipped now and then, at random, or while something else holds the picture: ask until it shows)
		for (let k = 0; k < 40 && !(G.tlcReal && G.tlcSeen); k++) { if (!F.tlc) { F.freeze = 0; F.tlcLast = -1e9; F.benchReact("foul", { fouled: 0, offender: 1, card: false }); } await wait(150); }
		await wait(400);
		const t = G.tlcSeen, H = G.fig.hi, out = { real: !!G.tlcReal, seen: !!t, near: 0 };
		if (t && H) {
			for (const h of H.pool.slice(0, H.used)) {
				const rig = G.fig.rigs.find(q => q.body && q.body.skeleton === h.m.skeleton);
				if (rig && h.m.visible && Math.hypot(rig.root.position.x - t[0], rig.root.position.z - t[2]) < 200) { out.near++; }
			}
		}
		return out;
	});
	if (shot) { await page.screenshot({ path: `${shot}-${gfx}.png` }); }
	await ctx.close();
	return { ...r, errs };
}
const hi = await run("high");
check("on High the touchline box is filmed in 3D", hi.real && hi.seen, JSON.stringify(hi));
check("and the man it films close up has a finer body", hi.near >= 1, JSON.stringify(hi));
const lo = await run("light");
check("on Light no finer body is used for it", lo.real && lo.seen && lo.near === 0, JSON.stringify(lo));
check("no page errors", !hi.errs.length && !lo.errs.length, JSON.stringify([ ...hi.errs, ...lo.errs ].slice(0, 3)));
const failed = done(); await browser.close(); process.exit(failed ? 1 : 0);
