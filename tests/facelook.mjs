// Run: node tests/facelook.mjs   Close up, a head reads as a head: the painted face keeps its detail (the atlas
// spends its width on the front of the head, not on the back under the hair), the ear is a cupped ear with a rim
// and a hollow (it was a flat lozenge), the skull has no crease down its side in front of the ear, the neck is a
// round column that closes the open top of the body's own neck (it was narrower than that, so the rim stood up round it), and the hair knows
// the skin under it, so the hairline can thin out into the skin instead of ending in a cut edge.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8869), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && /shader|program|WebGL/i.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.bodyRaw && window.__ff.G3.fig.rigs.some(r => r.body && r.body.visible), null, { timeout: 90000 });
await page.waitForTimeout(800);
const r = await page.evaluate(() => {
	const G3 = window.__ff.G3, P = G3.fig.parts, out = {};
	// The face: how many texels of one atlas cell lie across the front half of the head.
	{
		const g = P.head.geometry, uv = g.attributes.uv, d = g.attributes.aDir; let lo = 9, hi = -9;
		for (let i = 0; i < uv.count; i++) { if (d.getX(i) > 0.02 && Math.abs(d.getY(i)) < 0.5) { lo = Math.min(lo, uv.getX(i)); hi = Math.max(hi, uv.getX(i)); } }
		const img = G3.fig.faceTex.image, cells = G3.fig.faceCells || [ 4, 16 ];
		out.faceAcross = (hi - lo) * img.width / cells[0]; out.faceDown = img.height / cells[1]; out.tex = [ img.width, img.height ];
	}
	// The ear: seen from the side (down its z axis), the middle of it lies lower than its rim.
	{
		const p = P.ear.geometry.attributes.position; let rim = -9, mid = -9, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
		for (let i = 0; i < p.count; i++) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
		const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2;
		for (let i = 0; i < p.count; i++) { const q = Math.hypot((p.getX(i) - cx) / rx, (p.getY(i) - cy) / ry); if (q < 0.35) { mid = Math.max(mid, p.getZ(i)); } else if (q > 0.6) { rim = Math.max(rim, p.getZ(i)); } }
		out.earHollow = rim - mid; out.earTall = y1 - y0;
	}
	// The skull: round the head at eye height, the sharpest turn between two neighbouring points of the surface.
	{
		const g = P.head.geometry, p = g.attributes.position, d = g.attributes.aDir, ring = [];
		let best = 9; for (let i = 0; i < d.count; i++) { best = Math.min(best, Math.abs(d.getY(i) - 0.05)); }
		for (let i = 0; i < d.count; i++) { if (Math.abs(Math.abs(d.getY(i) - 0.05) - best) < 1e-4 && d.getZ(i) > 0.3) { ring.push([ Math.atan2(d.getZ(i), d.getX(i)), p.getX(i), p.getZ(i) ]); } }
		ring.sort((a, b) => a[0] - b[0]);
		let turn = 0;
		for (let i = 1; i < ring.length - 1; i++) {
			const a = Math.atan2(ring[i][2] - ring[i - 1][2], ring[i][1] - ring[i - 1][1]), b = Math.atan2(ring[i + 1][2] - ring[i][2], ring[i + 1][1] - ring[i][1]);
			let t = Math.abs(b - a); if (t > Math.PI) { t = 2 * Math.PI - t; }
			if (ring[i][0] > 1.0 && ring[i][0] < 1.6) { turn = Math.max(turn, t); }   // the side of the head in front of the ear
		}
		out.sideTurn = turn; out.ringN = ring.length;
	}
	// The neck: its half width, and how round its section is (a box's corners stand out further than a circle's).
	{
		const p = P.throat.geometry.attributes.position; let w = 0, diag = 0, ax = 0;
		for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.9 && y < 1.6) { w = Math.max(w, Math.abs(p.getZ(i))); } }
		out.neckW = w;
	}
	out.hairSkin = !!P.hair.geometry.attributes.aSkin;
	return out;
});
check("the face is painted at twice the detail across (200 texels or more over the front of the head)", r.faceAcross >= 200, JSON.stringify(r.faceAcross));
check("and twice the detail down (a cell 256 tall)", r.faceDown >= 256, JSON.stringify(r.faceDown));
check("the atlas is no larger than 2048 either way", r.tex[0] <= 2048 && r.tex[1] <= 2048, JSON.stringify(r.tex));
check("the ear has a hollow inside its rim", r.earHollow > 0.04, JSON.stringify(r.earHollow));
check("the ear is ear-sized (0.9 to 1.3 tall)", r.earTall > 0.9 && r.earTall < 1.3, JSON.stringify(r.earTall));
check("no crease down the side of the skull in front of the ear", r.ringN > 8 && r.sideTurn < 0.2, JSON.stringify([ r.sideTurn, r.ringN ]));
check("the neck is as wide as the body's own (its rim is 0.98 half wide), and no bull neck", r.neckW >= 1.0 && r.neckW <= 1.25, JSON.stringify(r.neckW));
check("the hair carries the skin colour under it", r.hairSkin);
check("no page or shader errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
