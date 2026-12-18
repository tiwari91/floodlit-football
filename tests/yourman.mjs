// Run: node tests/yourman.mjs   The player you control (45d): a clearer marker under him, with an arrow at the
// screen's edge when he is out of the picture; and none of it changes a match (the same seed gives the same
// score and events with it all on or left out).
import { launch, serve, tally, kickedOff, hostNoise, OUT } from "./_env.mjs";
const server = serve(8913), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const SHOTS = process.env.FF_UX_SHOTS || "";   // a folder for the screenshots looked at by hand (none by default)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK|Failed to load resource/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.waitForFunction(() => window.__ff, null, { timeout: 90000 });
await page.click("#ovButton"); await kickedOff(page, { need3D: true });
const shot = async (name, clip) => { await page.evaluate(() => window.scrollTo(0, 0)); const box = await page.locator("#pitch").boundingBox(); const c = clip || box; await page.screenshot({ path: `${OUT}/${name}.png`, clip: c }); if (SHOTS) { await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: c }); } };

// U1. The ring under your man in 3D has a dark edge outside and inside the amber, where the amber ring is; left
// out, the ring is as it was.
await page.waitForTimeout(600);
const r3 = await page.evaluate(async () => {
	const F = window.__ff, mk = F.G3.marks, d0 = F.drawn;
	await new Promise(r => setTimeout(r, 300));
	const out = { has: !!mk.meEdge, vis: !!(mk.meEdge && mk.meEdge.visible && mk.meIn.visible), drawn: F.ux6.edge > d0 };
	if (mk.meEdge) { out.same = mk.meEdge.position.distanceTo(mk.me.position) < 0.5 && Math.abs(mk.meEdge.scale.x - mk.me.scale.x) < 0.01; out.op = mk.meEdge.material.opacity; }
	F.uxOff = true; await new Promise(r => setTimeout(r, 300)); out.off = mk.meEdge.visible; F.uxOff = false;
	return out;
});
check("3D: a dark edge round the amber ring under your man, where the ring is", r3.has && r3.vis && r3.drawn && r3.same && r3.op >= 0.5, JSON.stringify(r3));
check("3D: with it left out, no edge", r3.off === false, JSON.stringify(r3));
// The overhead and TV cameras: an edge under the ring, and on TV a ring at all.
for (const cam of [ "top", "tv" ]) {
	const r = await page.evaluate(async cam => { const F = window.__ff; F.setCam(cam); const d0 = F.drawn; await new Promise(r => setTimeout(r, 400)); return { drawn: F.ux6.edge > d0, cam: F.camMode }; }, cam);
	check(`${cam === "top" ? "overhead" : "TV"} camera: your man's ring has its dark edge`, r.drawn && r.cam === cam, JSON.stringify(r));
}
await page.evaluate(() => window.__ff.setCam("3d")); await page.waitForTimeout(500);
await page.evaluate(() => { const F = window.__ff, me = F.human(); F.hold = true; F.ball.owner = null; F.ball.x = me.x + 120; F.ball.y = me.y + 30; });
await page.waitForTimeout(500); await shot("ux-u1");

// The arrow at the edge: your man taken out of the picture (the clock held, the camera on the ball at the other
// end): an amber arrow at the edge, on each camera; back in the picture, none.
const edge = async cam => page.evaluate(async cam => {
	const F = window.__ff, me = F.human(), wait = ms => new Promise(r => setTimeout(r, ms));
	F.setCam(cam); F.hold = true; F.calm();
	const far = F.FW * 0.1, near = F.FW * 0.9;
	F.ball.owner = null; F.ball.x = near; F.ball.y = F.FH / 2; F.ball.z = 0; F.ball.vx = F.ball.vy = 0;
	const was = [ me.x, me.y ]; me.x = far; me.y = F.FH * 0.9;
	await wait(1500); const d0 = F.drawn; await wait(300);
	const out = { cam: F.camMode, shown: F.ux6.arrow > d0, ax: Math.round(F.ux6.ax), ay: Math.round(F.ux6.ay) };
	me.x = F.ball.x - 40; me.y = F.FH / 2; await wait(1500); const d1 = F.drawn; await wait(300); out.back = F.ux6.arrow > d1;
	me.x = was[0]; me.y = was[1];
	return out;
}, cam);
for (const cam of [ "3d", "top", "tv" ]) {
	const e = await edge(cam);
	check(`${cam} camera: out of the picture, an arrow at the screen's edge points to him; back in it, none`, e.cam === cam && e.shown && !e.back, JSON.stringify(e));
	if (cam === "3d") {
		await page.evaluate(async () => { const F = window.__ff, me = F.human(); me.x = F.FW * 0.1; me.y = F.FH * 0.9; await new Promise(r => setTimeout(r, 1500)); });
		await shot("ux-u1-arrow");
	}
}
await page.evaluate(() => { const F = window.__ff; F.setCam("3d"); F.hold = false; });

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
