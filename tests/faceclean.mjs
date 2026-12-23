// Run: node tests/faceclean.mjs   A face close up under the floodlights reads as clean skin in soft shade: the side away
// (the painted heads of Low and Medium, asked for here: the modelled ones have their own checks in heads.mjs)
// from the light, the chin and the skin under the nose are not a dark brown patch (they were a third as bright as the
// forehead), and the brows take the hair colour (a fair-haired man has fair brows, not the dark ink of the atlas).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8971), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-gfx", "high"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push(e.message));
await page.goto(server.url + "?test&heads=old", { timeout: 90000 }); await page.waitForSelector("#ovButton");
const night = () => page.evaluate(() => { const c = window.__ff.cond; c.ko = "night"; c.wet = 0; c.snow = 0; c.heat = 0; c.fog = 0; });
await page.waitForFunction(() => window.__ff && window.__ff.cond, null, { timeout: 90000 });
await night(); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3 && window.__ff.G3.fig && window.__ff.G3.fig.rigs.some(r => r.body && r.body.visible), null, { timeout: 90000 });
await night();
await page.addStyleTag({ content: "#pitchwrap > :not(canvas) { visibility: hidden !important; }" });
await page.waitForFunction(() => window.__ff.freeze <= 0, null, { polling: 100 }); await page.waitForTimeout(1200);
// One man standing still, filmed from just off his front; points on his face (by their direction from the middle of
// the head) found on the head mesh and put on the screen.
async function face (hair) {
	const pts = await page.evaluate(async hair => {
		const F = window.__ff, G = F.G3, T = window.THREE;
		F.hold = true;
		const p = F.outfield(1).filter(q => q !== F.ball.owner)[3];
		p.look = { skin: "#e0ac86", hair, style: "short", face: 0 }; delete p.lk3;
		for (const q of F.players) { if (q !== p) { q.x = 30 + (F.players.indexOf(q) % 6) * 12; q.y = 30; } }
		Object.assign(p, { x: F.FW / 2, y: F.FH / 2, vx: 0, vy: 0, runAmt: 0, dir: 0 });
		F.ball.owner = null; F.ball.x = F.FW / 2 + 120; F.ball.y = F.FH / 2 + 60; F.ball.vx = F.ball.vy = 0;
		await new Promise(res => setTimeout(res, 300));
		const sw = F.endsSwapped && F.endsSwapped(), wx = sw ? F.FW - p.x : p.x;
		const rig = G.fig.rigs.filter(r => r.body && r.body.visible).sort((a, b) => Math.hypot(a.root.position.x - wx, a.root.position.z - p.y) - Math.hypot(b.root.position.x - wx, b.root.position.z - p.y))[0];
		window.__ffCam3D = (G, T) => {
			const c = new T.Vector3(0, 1.6, 0).applyMatrix4(rig.head.matrixWorld), rm = rig.root.matrixWorld, f = new T.Vector3(1, 0, 0).transformDirection(rm), s = new T.Vector3(0, 0, 1).transformDirection(rm);
			G.cam.fov = 7; G.cam.updateProjectionMatrix();
			G.cam.position.copy(c).addScaledVector(f, 40 * Math.cos(0.3)).addScaledVector(s, 40 * Math.sin(0.3)); G.cam.position.y = c.y + 2;
			G.cam.lookAt(c); G.cam.updateMatrixWorld();
		};
		await new Promise(res => setTimeout(res, 700));
		const H = G.fig.parts.head, g = H.geometry, dA = g.attributes.aDir, P = g.attributes.position, M = new T.Matrix4(), hw = new T.Vector3().setFromMatrixPosition(rig.head.matrixWorld);
		let best = -1, bd = 1e9;
		for (let k = 0; k < H.count; k++) { H.getMatrixAt(k, M); const d = new T.Vector3().setFromMatrixPosition(M).distanceTo(hw); if (d < bd) { bd = d; best = k; } }
		H.getMatrixAt(best, M);
		const at = (dx, dy, dz) => { let bi = 0, bv = -9; for (let i = 0; i < dA.count; i++) { const v = dA.getX(i) * dx + dA.getY(i) * dy + dA.getZ(i) * dz; if (v > bv) { bv = v; bi = i; } } return new T.Vector3(P.getX(bi), P.getY(bi), P.getZ(bi)).applyMatrix4(M); };
		const n = (x, y, z) => { const l = Math.hypot(x, y, z); return [ x / l, y / l, z / l ]; };
		const cr = G.renderer.domElement.getBoundingClientRect(), wr = document.getElementById("pitchwrap").getBoundingClientRect();
		G.cam.updateMatrixWorld(); G.cam.matrixWorldInverse.copy(G.cam.matrixWorld).invert();
		const scr = v => { const q = v.clone().project(G.cam); return [ cr.left - wr.left + (q.x + 1) / 2 * cr.width, cr.top - wr.top + (1 - q.y) / 2 * cr.height ]; };
		return { forehead: scr(at(...n(0.85, 0.5, 0))), chin: scr(at(...n(0.75, -0.62, 0))), cheekL: scr(at(...n(0.62, -0.18, -0.6))), cheekR: scr(at(...n(0.62, -0.18, 0.6))), brow: [ scr(at(...n(0.86, 0.36, -0.28))), scr(at(...n(0.86, 0.36, 0.28))) ] };
	}, hair);
	const shot = (await page.locator("#pitchwrap").screenshot({ type: "png", ...(process.env.FF_FC_SHOT ? { path: `${process.env.FF_FC_SHOT}-${hair.slice(1)}.png` } : {}) })).toString("base64");
	if (process.env.FF_FC_SHOT) { console.log(JSON.stringify(pts)); }
	return page.evaluate(async ([ b64, pts ]) => {
		const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
		const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
		const px = ([ x, y ], r = 4) => { const d = g.getImageData(Math.round(x) - r, Math.round(y) - r, 2 * r + 1, 2 * r + 1).data; const s = [ 0, 0, 0 ]; for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } return s.map(v => v / (d.length / 4)); };
		const L = q => 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2];
		// the brow: the darkest small spot round each brow point (the ink, not the skin round it)
		const brow = pts.brow.map(([ x, y ]) => { let lo = null; for (let dy = -10; dy <= 10; dy += 2) { for (let dx = -10; dx <= 10; dx += 2) { const q = px([ x + dx, y + dy ], 1); if (!lo || L(q) < L(lo)) { lo = q; } } } return lo; });
		return { forehead: L(px(pts.forehead)), chin: L(px(pts.chin)), cheekL: L(px(pts.cheekL)), cheekR: L(px(pts.cheekR)), brow: brow.map(q => q.map(Math.round)), browL: brow.map(L) };
	}, [ shot, pts ]);
}
const dark = await face("#1b1410"), fair = await face("#d9b25e");
const lo = Math.min(dark.chin, dark.cheekL, dark.cheekR) / dark.forehead;
check("under the floodlights the chin and both cheeks are at least 0.55 as bright as the forehead (soft shade, not a dark patch; it was 0.34)", lo >= 0.55, JSON.stringify({ ratio: +lo.toFixed(2), ...dark }));
check("a fair-haired man's brows are fair: clearly lighter than a dark-haired man's", Math.min(...fair.browL) > Math.max(...dark.browL) + 25, JSON.stringify({ fair: fair.brow, dark: dark.brow }));
check("and warm like his hair (more red and green than blue)", fair.brow.every(q => q[0] > q[2] + 20 && q[1] > q[2] + 10), JSON.stringify(fair.brow));
check("no page errors", !errs.length, errs.slice(0, 3).join(" | "));
const failed = done(); await browser.close(); process.exit(failed ? 1 : 0);
