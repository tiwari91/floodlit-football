// Run: node tests/look3.mjs   Fixed shots of the picture on High, for faults that have been seen and mended:
// grass that turned pale grey toward a low sun and a plain green sheet by the lens; floodlight straight down on the
// players (white shoulders, dark chests); a flat, evenly lit crowd; shadows that did not follow the boots; the
// ground's name cut in half by the gable; a scoreboard name against the score; and the kinked stay of the goal.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8894), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const errs = [];
async function open (ko) {
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-gfx", "high"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	page.on("console", m => { if (m.type() === "error" && /shader/i.test(m.text())) { errs.push(m.text().slice(0, 300)); } });
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton");
	const sky = () => page.evaluate(ko => { const c = window.__ff.cond; c.ko = ko; c.wet = 0; c.snow = 0; c.heat = 0; c.fog = 0; }, ko);
	await sky();
	await page.click("#ovButton");
	await page.waitForFunction(() => { const G = window.__ff && window.__ff.G3; return G && window.__ff.state === "play" && G.ground && G.renderer && G.nets && G.fig && G.fig.body; }, null, { timeout: 90000 });
	await sky(); await page.waitForTimeout(3000);   // (the kick-off draws its own weather: set it again, and the ground is built anew)
	return { ctx, page };
}
// The ground alone from a given camera: its mean colour over the lower half, and its grain (how much a pixel
// differs from the one beside it, against the mean).
const turf = (page, eye, look) => page.evaluate(([ eye, look ]) => {
	const G = window.__ff.G3, R = G.renderer, gl = R.getContext(), hid = [], keep = { p: G.cam.position.clone(), q: G.cam.quaternion.clone(), fov: G.cam.fov };
	G.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o !== G.ground && o.visible) { o.visible = false; hid.push(o); } });
	G.cam.fov = 40; G.cam.updateProjectionMatrix(); G.cam.position.set(...eye); G.cam.lookAt(...look); G.cam.updateMatrixWorld();
	R.render(G.scene, G.cam);
	const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
	gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
	for (const o of hid) { o.visible = true; }
	G.cam.fov = keep.fov; G.cam.updateProjectionMatrix(); G.cam.position.copy(keep.p); G.cam.quaternion.copy(keep.q); G.cam.updateMatrixWorld();
	const c = [ 0, 0, 0 ]; let n = 0, d = 0;
	for (let y = 4; y < h / 2; y += 3) { for (let x = 4; x < w - 4; x += 3) { const o = (y * w + x) * 4; c[0] += px[o]; c[1] += px[o + 1]; c[2] += px[o + 2]; d += Math.abs(px[o + 1] - px[o + 5]); n++; } }
	return { rgb: c.map(v => Math.round(v / n)), green: c[1] / Math.max(1, (c[0] + c[2]) / 2), grain: d / c[1] };
}, [ eye, look ]);
for (const ko of [ "day", "night" ]) {
	const { ctx, page } = await open(ko);
	const [ FW, FH ] = await page.evaluate(() => [ window.__ff.FW, window.__ff.FH ]);
	const ways = [ [ 60, 0 ], [ -60, 0 ], [ 0, 60 ], [ 0, -60 ] ], seen = [];
	for (const [ dx, dz ] of ways) { seen.push(await turf(page, [ FW * 0.3, 24, FH * 0.3 ], [ FW * 0.3 + dx, 8, FH * 0.3 + dz ])); }
	check(`${ko}: from low down the grass is green whichever way the camera looks`, seen.every(s => s.green > 1.85), seen.map(s => `${s.rgb.join(",")} (${s.green.toFixed(2)})`).join(" | "));
	const near = await turf(page, [ FW * 0.3, 30, FH * 0.3 ], [ FW * 0.3 + 30, 0, FH * 0.3 + 30 ]);
	check(`${ko}: a few strides from the lens the blades show`, near.grain > 0.07, near.grain.toFixed(4));
	const st = await page.evaluate(() => {
		const F = window.__ff, G = F.G3, T = window.THREE, o = { flat: [], shade: null, blob: 0 };
		G.scene.updateMatrixWorld(true);
		G.scene.traverse(m => {
			if (m.isDirectionalLight && m.visible && m.intensity > 0) { const d = m.position.clone().sub(m.target.position).normalize(); o.flat.push(+Math.hypot(d.x, d.z).toFixed(2)); }
			const a = m.geometry && m.geometry.attributes && m.geometry.attributes.aShade;
			if (a) { for (let i = 0; i < a.count; i++) { const v = a.getX(i); o.shade = o.shade ? [ Math.min(o.shade[0], v), Math.max(o.shade[1], v) ] : [ v, v ]; } }
			if (m.isInstancedMesh && m.instanceColor && m.material.customProgramCacheKey && /ff-blob/.test(m.material.customProgramCacheKey())) { o.blob++; }
		});
		// the ground's name: seen from the pitch, nothing stands in front of the board where its letters are
		let sign = null;
		G.scene.traverse(m => { if (m.isMesh && m.geometry.type === "PlaneGeometry" && m.geometry.parameters.width >= 300 && G.signAt && Math.abs(m.position.y - G.signAt.y) < 0.1 && Math.abs(m.position.z - G.signAt.z) < 0.1) { sign = m; } });
		if (sign) {
			const { width, height } = sign.geometry.parameters, rc = new T.Raycaster(); let hit = 0, all = 0;
			for (const eye of [ [ F.FW / 2, 60, F.FH * 0.6 ], [ F.FW / 2 - 200, 14, F.FH + 10 ] ]) {
				for (const u of [ -0.12, -0.06, 0, 0.06, 0.12 ]) { for (const v of [ -0.33, 0, 0.33 ]) {
					const p = new T.Vector3(sign.position.x + u * width, sign.position.y + v * height, sign.position.z), e = new T.Vector3(...eye), L = p.distanceTo(e);
					rc.set(e, p.sub(e).normalize()); rc.far = L - 0.3; rc.camera = G.cam; all++;
					const solid = []; G.scene.traverse(m => { if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && m !== sign && m.visible && !m.material.transparent && m.geometry.attributes.position) { solid.push(m); } });
					if (rc.intersectObjects(solid, false).length) { hit++; }
				} }
			}
			o.sign = { hit, all };
		}
		// the net's edge at the side, from the bar back to the rear upright: a smooth bow
		const R = G.nets.rest, side = [];
		for (let i = 0; i < R.length; i += 3) { if (Math.abs(R[i + 2] - R[2]) < 1.2 && R[i] <= 0 && R[i] >= -30.05) { side.push([ -R[i], R[i + 1] ]); } }
		const top = new Map(); for (const [ x, y ] of side) { const k = x.toFixed(1); top.set(k, Math.max(top.get(k) || 0, y)); }
		const e = [ ...top ].map(([ k, y ]) => [ +k, y ]).sort((a, b) => a[0] - b[0]), A = e[0], B = e[e.length - 1];
		o.bow = Math.max(...e.map(([ x, y ]) => y - (A[1] + (B[1] - A[1]) * (x - A[0]) / (B[0] - A[0]))));
		return o;
	});
	check(`${ko}: no light on the players comes straight down`, st.flat.length > 0 && st.flat.every(v => v > 0.3), st.flat.join(", "));
	check(`${ko}: the crowd is shaded, row by row`, !!st.shade && st.shade[0] < 0.75 * st.shade[1], JSON.stringify(st.shade));
	check(`${ko}: the shadows under the men each have their own depth`, st.blob >= 1, String(st.blob));
	check(`${ko}: nothing cuts the ground's name off`, !!st.sign && st.sign.all > 0 && st.sign.hit === 0, JSON.stringify(st.sign));
	check(`${ko}: the goal's stay and the net's edge run in one bow`, st.bow > 1.5, st.bow.toFixed(2));
	// the scoreboard with two long names: a clear gap between each name and the score, and each name and its colour bar
	const gaps = await page.evaluate(async () => {
		const G = window.__ff.G3, h = document.getElementById("homeName"), a = document.getElementById("awayName"), was = [ h.textContent, a.textContent ];
		h.textContent = "WOLVERCOTE UNITED"; a.textContent = "NORTHGATE ROVERS"; await new Promise(r => setTimeout(r, 400));
		const c = G.screen.cv, w = c.width, H = c.height, d = c.getContext("2d").getImageData(0, 0, w, H).data, ink = [];
		for (let x = 0; x < w; x++) { let m = 0; for (let y = 0; y < H; y++) { const o = (y * w + x) * 4; m = Math.max(m, d[o] + d[o + 1] + d[o + 2]); } ink.push(m > 150); }
		h.textContent = was[0]; a.textContent = was[1];
		const runs = []; let s = 0; for (let x = 0; x <= w; x++) { if (x === w || ink[x]) { if (x - s >= 9 && s > 0 && x < w) { runs.push([ s, x ]); } s = x + 1; } }
		return { n: runs.length, runs };
	});
	check(`${ko}: long names on the scoreboard keep clear of the score and the edge`, [ [ 34, 60 ], [ 170, 200 ], [ 312, 342 ], [ 450, 478 ] ].every(([ p, q ]) => gaps.runs.some(([ s, e ]) => s >= p - 2 && e <= q + 2 && e - s >= 14)), JSON.stringify(gaps.runs));
	await ctx.close();
}
check("no page or shader errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
