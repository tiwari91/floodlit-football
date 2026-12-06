// Run: node tests/facelook.mjs   Close up, a head reads as a head: the painted face keeps its detail (the atlas
// spends its width on the front of the head, not on the back under the hair), the ear is a cupped ear with a rim
// and a hollow (it was a flat lozenge), the neck is a round column a little
// narrower than the jaw, with the body's own neck drawn in under it (no rim round it, no step at its foot), the collar
// is a clean line, dark skin is lifted under the floodlights, and the hair knows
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
	// The neck: its half width under the jaw, the half width of its foot (which hides inside the body), and how far
	// the body's own neck stands out beyond it higher up (a rim round the neck, or a step at its foot).
	{
		const p = P.throat.geometry.attributes.position; let w = 0, yLo = 9, foot = 0, x0 = 9, x1 = -9;
		for (let i = 0; i < p.count; i++) { const y = p.getY(i); yLo = Math.min(yLo, y); if (y > 1.2 && y < 2.2) { w = Math.max(w, Math.abs(p.getZ(i))); } if (Math.abs(y - 1.7) < 0.02) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); } }
		for (let i = 0; i < p.count; i++) { if (p.getY(i) < yLo + 0.01) { foot = Math.max(foot, Math.abs(p.getZ(i))); } }
		out.neckW = w; out.neckD = (x1 - x0) / 2; out.neckFoot = foot;
		const B = G3.bodyRaw.pos; let rim = -9;
		for (let v = 0; v < B.length; v += 3) { if (B[v + 1] > 26.4 && Math.hypot(B[v], B[v + 2]) < 2.4) { rim = Math.max(rim, Math.abs(B[v + 2]) - w); } }
		out.rimOut = rim;
	}
	// The collar: the line between the skin and the shirt is drawn per pixel (a smooth ring round the neck), so the
	// painted points of the body round the neck carry one colour, not skin here and shirt there along the mesh's edges.
	{
		const rig = G3.fig.rigs.find(q => q.body && q.body.visible), g = rig.body.geometry, c = g.attributes.color, B = G3.bodyRaw.pos, reg = G3.bodyRaw.reg; let lo = [ 9, 9, 9 ], hi = [ -9, -9, -9 ], n = 0;
		for (let v = 0; v < reg.length; v++) {
			if ((reg[v] === 0 || reg[v] === 7) && B[v * 3 + 1] > 25.3 && Math.hypot(B[v * 3] + 0.3, B[v * 3 + 2]) < 2.2) { n++; [ c.getX(v), c.getY(v), c.getZ(v) ].forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }); }
		}
		out.collar = { n, spread: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), skin: !!g.attributes.aSkinC };
	}
	// Dark skin under the floodlights: lifted, still brown; by day and on light skin, as it is.
	if (G3.fig.skinLit) {
		const px = h => [ 1, 3, 5 ].map(k => parseInt(h.slice(k, k + 2), 16)), L = h => { const q = px(h); return 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]; };
		const d = G3.fig.skinLit("#4a3222", true), q = px(d);
		out.skin = { lift: L(d) / L("#4a3222"), warm: q[0] / q[2], day: G3.fig.skinLit("#4a3222", false), light: G3.fig.skinLit("#f1c9a5", true), order: L(G3.fig.skinLit("#6e4a30", true)) > L(d) };
	}
	out.hairSkin = !!P.hair.geometry.attributes.aSkin;
	return out;
});
check("the face is painted at twice the detail across (200 texels or more over the front of the head)", r.faceAcross >= 200, JSON.stringify(r.faceAcross));
check("and twice the detail down (a cell 256 tall)", r.faceDown >= 256, JSON.stringify(r.faceDown));
check("the atlas is no larger than 2048 either way", r.tex[0] <= 2048 && r.tex[1] <= 2048, JSON.stringify(r.tex));
check("the ear has a hollow inside its rim", r.earHollow > 0.04, JSON.stringify(r.earHollow));
check("the ear is ear-sized (0.9 to 1.3 tall)", r.earTall > 0.9 && r.earTall < 1.3, JSON.stringify(r.earTall));
check("the neck is a little narrower than the jaw (0.86 to 0.98 half wide; the jaw is about 1.2)", r.neckW >= 0.86 && r.neckW <= 0.98, JSON.stringify(r.neckW));
check("and rounder than a box: less deep than wide", r.neckD < r.neckW * 0.92 && r.neckD > r.neckW * 0.8, JSON.stringify([ r.neckD, r.neckW ]));
check("its foot is small enough to hide inside the body (no step on the shoulders)", r.neckFoot <= 0.7, JSON.stringify(r.neckFoot));
check("the body's own neck hugs it higher up (no more than 0.06 outside: no rim round the neck)", r.rimOut < 0.06, JSON.stringify(r.rimOut));
check("the collar line is drawn per pixel: the points round the neck carry one colour", r.collar.skin && r.collar.n > 40 && r.collar.spread < 0.01, JSON.stringify(r.collar));
check("dark skin is lifted under the floodlights (by 1.3 to 1.7), and stays brown", !!r.skin && r.skin.lift >= 1.3 && r.skin.lift <= 1.7 && r.skin.warm > 1.9, JSON.stringify(r.skin));
check("by day, and on light skin, the colour is left alone; the tones keep their order", !!r.skin && r.skin.day === "#4a3222" && r.skin.light === "#f1c9a5" && r.skin.order, JSON.stringify(r.skin));
check("the hair carries the skin colour under it", r.hairSkin);
check("no page or shader errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
