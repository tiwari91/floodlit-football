// Run: node tests/facelook.mjs   Close up, a head reads as a head: the painted face keeps its detail (the atlas
// spends its width on the front of the head, not on the back under the hair), the ear is a cupped ear with a rim
// and a hollow (it was a flat lozenge), the neck is a round column a little
// narrower than the jaw, with the body's own neck drawn in under it (no rim round it, no step at its foot), the collar
// is a clean line, dark skin is lifted under the floodlights (and, half as much, by day), the hair knows
// the skin under it, so the hairline can thin out into the skin instead of ending in a cut edge, and in the picture
// itself the skin at the foot of the neck (the body's) is lit as the neck's column above it: no ring where they meet.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8869), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
// A match under way (the painted face and neck, and the body made for them: on High the modelled ones, heads.mjs and bodies.mjs, come in their place), kicked off by day or at night (the weather clear), with shader errors noted.
const open = async (pg, ko) => {
	pg.on("pageerror", e => errs.push("pageerror: " + e.message));
	pg.on("console", m => { if (m.type() === "error" && /shader|program|WebGL/i.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
	const setKo = () => pg.evaluate(k => { const c = window.__ff.cond; c.ko = k; c.wet = 0; c.snow = 0; c.heat = 0; c.fog = 0; }, ko);
	await pg.goto(server.url + "?test&heads=old", { timeout: 90000 }); await pg.waitForSelector("#ovButton");
	await setKo(); await pg.click("#ovButton");
	await pg.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.bodyRaw && window.__ff.G3.fig.rigs.some(r => r.body && r.body.visible), null, { timeout: 90000 });
	await setKo();
};
await open(page, "day");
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
		const B = G3.bodyRaw.pos0 || G3.bodyRaw.pos; let rim = -9;   // (the body's heights as made, before its legs were stretched: the column's are too)
		for (let v = 0; v < B.length; v += 3) { if (B[v + 1] > 26.4 && Math.hypot(B[v], B[v + 2]) < 2.4) { rim = Math.max(rim, Math.abs(B[v + 2]) - w); } }
		out.rimOut = rim;
		// the column's second ring (where the body's edge now tucks under it): its points face out, not down
		const N = P.throat.geometry.attributes.normal; let down = 1;
		for (let i = 24; i < 48; i++) { down = Math.min(down, N.getY(i)); }
		out.ring2Down = down;
	}
	// The collar: a band of the shirt's own cloth round the foot of the neck. The body has no neck of its own there any
	// more (it met the column in a ring): only shirt, in one colour, and the column's foot lies inside it.
	{
		const rig = G3.fig.rigs.find(q => q.body && q.body.visible), g = rig.body.geometry, c = g.attributes.color, B = G3.bodyRaw.pos0 || G3.bodyRaw.pos, reg = G3.bodyRaw.reg; let lo = [ 9, 9, 9 ], hi = [ -9, -9, -9 ], n = 0, skin = 0, low = 99;
		for (let v = 0; v < reg.length; v++) {
			if (B[v * 3 + 1] > 24.9 && Math.hypot(B[v * 3] + 0.12, B[v * 3 + 2]) < 2.4) { n++; if (reg[v] !== 1) { skin++; } if (G3.bodyRaw.cut[v * 2] === 0) { low = Math.min(low, B[v * 3 + 1]); } [ c.getX(v), c.getY(v), c.getZ(v) ].forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }); }
		}
		let y0 = 99; const p = P.throat.geometry.attributes.position; for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i) + 25.2); }
		out.collar = { n, skin, low, foot: y0, spread: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) };
	}
	// Dark skin under the floodlights: lifted, still brown; by day and on light skin, as it is.
	if (G3.fig.skinLit) {
		const px = h => [ 1, 3, 5 ].map(k => parseInt(h.slice(k, k + 2), 16)), L = h => { const q = px(h); return 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]; };
		const d = G3.fig.skinLit("#4a3222", true), q = px(d);
		out.skin = { lift: L(d) / L("#4a3222"), warm: q[0] / q[2], day: G3.fig.skinLit("#4a3222", false), light: G3.fig.skinLit("#f1c9a5", true), order: L(G3.fig.skinLit("#6e4a30", true)) > L(d) };
		// By day: the two darkest tones lifted about half as much; lighter skin as it is; the tones keep their order.
		const S = G3.fig.skinLit, dd = S("#4a3222", false), d2 = S("#6e4a30", false), qd = px(dd);
		out.day = { lift: L(dd) / L("#4a3222"), lift2: L(d2) / L("#6e4a30"), warm: qd[0] / qd[2], mid: S("#9c6a44", false), light: S("#f1c9a5", false), order: L(dd) < L("#6e4a30") && L(d2) > L(dd) && L(d2) < L("#9c6a44") };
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
check("it spreads at its foot, and the foot hides inside the shirt: well under the lowest point of the collar, and narrower than the shoulders", r.collar.foot < r.collar.low - 0.4 && r.neckFoot < 2.2, JSON.stringify([ r.neckFoot, r.collar ]));
check("the body's own neck hugs it higher up (no more than 0.06 outside: no rim round the neck)", r.rimOut < 0.06, JSON.stringify(r.rimOut));
check("and its edge tucks just under the column (not standing proud of it, which drew a thin line round the neck)", r.rimOut <= 0, JSON.stringify(r.rimOut));
check("where the column shows above that edge it faces out, not down (a dark notch at the throat)", r.ring2Down > -0.3, JSON.stringify(r.ring2Down));
check("round the neck the body is shirt and nothing else, all one colour (its collar drawn per pixel)", r.collar.skin === 0 && r.collar.n > 40 && r.collar.spread < 0.01, JSON.stringify(r.collar));
check("dark skin is lifted under the floodlights (by 1.3 to 1.7), and stays brown", !!r.skin && r.skin.lift >= 1.3 && r.skin.lift <= 1.7 && r.skin.warm > 1.9, JSON.stringify(r.skin));
check("on light skin the colour is left alone; the tones keep their order", !!r.skin && r.skin.light === "#f1c9a5" && r.skin.order, JSON.stringify(r.skin));
check("by day the darkest skin is lifted gently (by 1.18 to 1.32: about half the night's lift), and stays brown", !!r.day && r.day.lift >= 1.18 && r.day.lift <= 1.32 && (r.day.lift - 1) / (r.skin.lift - 1) > 0.35 && (r.day.lift - 1) / (r.skin.lift - 1) < 0.65 && r.day.warm > 1.9, JSON.stringify(r.day));
check("the next tone a little (1.04 to 1.2), lighter skin not at all, and the tones keep their order by day", !!r.day && r.day.lift2 >= 1.04 && r.day.lift2 <= 1.2 && r.day.lift2 < r.day.lift && r.day.mid === "#9c6a44" && r.day.light === "#f1c9a5" && r.day.order, JSON.stringify(r.day));
check("the hair carries the skin colour under it", r.hairSkin);
// The join in the picture: a dark-skinned man close up, from the front and from behind his shoulder, and the
// brightness of the picture down five lines that cross the ring where the body's skin stops and the neck's column
// carries on. Before, the two were lit differently (the column's foot faces a little down, the shoulder up, and the
// lamps are high; the column shone, the skin under it did not) and the ring showed as an edge across the neck.
const sp = await ctx.newPage();
const join = async (page, ko, view) => {
	await page.bringToFront();
	await page.addStyleTag({ content: "#pitchwrap > :not(canvas) { visibility: hidden !important; }" });   // the line-ups and the buttons lie over the picture
	await page.waitForFunction(() => window.__ff.freeze <= 0, null, { polling: 100 }); await page.waitForTimeout(1500);   // (and the kick-off's GO has gone from the picture)
	const pts = await page.evaluate(async back => {
		const F = window.__ff, G = F.G3, T = window.THREE;
		F.hold = true;
		const p = F.outfield(1).filter(q => q !== F.ball.owner)[3];
		if (!p.look || p.look.skin !== "#4a3222" || !p.look.shaved) { p.look = { skin: "#4a3222", hair: "#1b1410", shaved: true, style: "shaved", face: 0 }; } p.vx = p.vy = 0; p.runAmt = 0;
		F.ball.owner = null; F.ball.vx = F.ball.vy = 0; F.ball.intended = null;   // (the ball loose where it was: a man checks his shoulder while his side has it, and this is the lighting of a still head)
		await new Promise(res => setTimeout(res, 400));
		const sw = F.endsSwapped && F.endsSwapped(), wx = sw ? F.FW - p.x : p.x;
		const rig = G.fig.rigs.filter(r => r.body && r.body.visible).sort((a, b) => Math.hypot(a.root.position.x - wx, a.root.position.z - p.y) - Math.hypot(b.root.position.x - wx, b.root.position.z - p.y))[0];
		const ang = back ? 2.3 : 0.25;
		window.__ffCam3D = (G, T) => {
			const m = rig.neck.matrixWorld, c = new T.Vector3(back ? -0.3 : 0.3, back ? 1.2 : 0.9, 0).applyMatrix4(m), f = new T.Vector3(1, 0, 0).transformDirection(m), s = new T.Vector3(0, 0, 1).transformDirection(m);
			G.cam.fov = 14; G.cam.updateProjectionMatrix();
			G.cam.position.copy(c).addScaledVector(f, 30 * Math.cos(ang)).addScaledVector(s, 30 * Math.sin(ang)); G.cam.position.y = c.y + 0.6;
			G.cam.lookAt(c); G.cam.updateMatrixWorld();
		};
		await new Promise(res => setTimeout(res, 700));
		const cr = G.renderer.domElement.getBoundingClientRect(), wr = document.getElementById("pitchwrap").getBoundingClientRect(), rect = { left: cr.left - wr.left, top: cr.top - wr.top, width: cr.width, height: cr.height }, out = [];
		G.cam.updateMatrixWorld(); G.cam.matrixWorldInverse.copy(G.cam.matrixWorld).invert();
		for (const d of [ -0.5, -0.25, 0, 0.25, 0.5 ]) {
			// a point on the column's skin this far round, and the height of the ring there (it climbs toward the nape)
			const a = ang - 0.25 + d, x = -0.2 + (Math.cos(a) >= 0 ? 0.82 : 0.93) * Math.cos(a), z = 0.99 * Math.sin(a), ring = 1.05 - 0.25 * (x - 0.6);
			const at = y => { const v = new T.Vector3(x, y, z).applyMatrix4(rig.neck.matrixWorld).project(G.cam); return [ rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height ]; };
			out.push([ at(ring + 0.1), at(ring - 0.25) ]);   // (from just under the jaw, which sits a little lower than it did, to just over the collar)
		}
		return out;
	}, view === "back");
	const shot = (await page.locator("#pitchwrap").screenshot({ type: "png", path: `tests/out/facelook-neck-${ko}-${view}.png` })).toString("base64");
	const res = await sp.evaluate(async ([ b64, pts ]) => {
		const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
		const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
		const L = (x, y) => { const d = g.getImageData(Math.round(x) - 2, Math.round(y), 5, 1).data; let s = 0; for (let i = 0; i < d.length; i += 4) { s += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; } return s / 5; };
		// down each line from the column to the body's skin: the biggest change of brightness over three pixels
		// (against the brighter of the two), and the brightness at the two ends
		return pts.map(([ a, b ]) => {
			const n = Math.round(b[1] - a[1]), v = []; let step = 0;
			for (let i = 0; i <= n; i++) { v.push(L(a[0] + (b[0] - a[0]) * i / n, a[1] + i)); }
			for (let i = 3; i <= n; i++) { step = Math.max(step, Math.abs(v[i] - v[i - 3]) / Math.max(v[i], v[i - 3], 10)); }
			return [ +v[0].toFixed(1), +v[n].toFixed(1), +step.toFixed(3), v.map(Math.round).join(" ") ];
		});
	}, [ shot, pts ]);
	await page.evaluate(() => { window.__ffCam3D = null; });
	const prof = res.map(q => q.pop()); if (process.env.FF_DEBUG) { console.log(JSON.stringify(pts.map(q => q.map(v => v.map(Math.round))))); console.log(prof.join("\n")); }
	return { ko, view, res, step: Math.max(...res.map(q => q[2])) };
};
const jd = await join(page, "day", "front"), jdb = await join(page, "day", "back");
await page.close();
const night = await ctx.newPage(); await open(night, "night");
const jn = await join(night, "night", "front"), jnb = await join(night, "night", "back");
const noRing = j => j.step < (j.view === "back" ? 0.28 : 0.2);   // (it was 0.56 to 0.68 in all four; from behind, the top of the shoulder faces up into the lamps and the neck does not, so a little change of light stays there: 0.17 to 0.25 with the stands lit at random)
check("by day, dark skin, from the front: no ring where the neck's column meets the skin under it (no change of brightness over a fifth in three pixels)", noRing(jd), JSON.stringify(jd));
check("nor from behind his shoulder", noRing(jdb), JSON.stringify(jdb));
check("at night, from the front: no ring", noRing(jn), JSON.stringify(jn));
check("nor from behind his shoulder", noRing(jnb), JSON.stringify(jnb));
check("no page or shader errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
