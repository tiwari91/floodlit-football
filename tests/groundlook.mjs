// Run: node tests/groundlook.mjs   The pitch reads as a mown pitch from above and as grass from close to it.
// On High, at night: the picture of the pitch is painted at twice the size (so the white lines keep an edge near
// the camera); two neighbouring mown bands differ clearly in brightness, and the change from one to the next
// takes a few units, not a quarter of a band (they were a soft blur under the floodlights); and from a camera low
// over the grass the turf near it has a visible grain of blades, not a flat green. Low keeps the small picture.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8873), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const errs = [];
async function open (gfx) {
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	await ctx.addInitScript(g => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-gfx", g); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } }, gfx);
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton");
	const dry = () => page.evaluate(() => { const c = window.__ff.cond; c.ko = "night"; c.wet = 0; c.snow = 0; c.heat = 0; c.fog = 0; });
	await dry(); await page.click("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.ground && window.__ff.G3.renderer, null, { timeout: 90000 });
	await page.waitForTimeout(1200);
	return { ctx, page };
}
// Draw the ground alone from a given camera and read the picture back: the mean brightness of a strip of it, or
// how much neighbouring pixels differ.
const read = (page, cam) => page.evaluate(cam => {
	const F = window.__ff, G = F.G3, T = window.THREE, R = G.renderer, gl = R.getContext(), hid = [];
	G.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o !== G.ground && o.visible) { o.visible = false; hid.push(o); } });
	const keep = { p: G.cam.position.clone(), q: G.cam.quaternion.clone(), fov: G.cam.fov };
	G.cam.fov = cam.fov; G.cam.updateProjectionMatrix(); G.cam.position.set(...cam.eye); G.cam.up.set(...(cam.up || [ 0, 1, 0 ])); G.cam.lookAt(...cam.look); G.cam.updateMatrixWorld();
	R.render(G.scene, G.cam);
	const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
	gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
	for (const o of hid) { o.visible = true; }
	G.cam.up.set(0, 1, 0); G.cam.fov = keep.fov; G.cam.updateProjectionMatrix(); G.cam.position.copy(keep.p); G.cam.quaternion.copy(keep.q); G.cam.updateMatrixWorld();
	const L = (x, y) => { const o = (y * w + x) * 4; return 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2]; };
	// columns: the mean brightness of each column of the middle third of the picture
	const cols = []; for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = Math.floor(h / 3); y < h * 2 / 3; y += 2) { s += L(x, y); n++; } cols.push(s / n); }
	// grain: how much a pixel differs from the one beside it, over the lower half, against the mean
	let d = 0, m = 0, n = 0; for (let y = 4; y < h / 2; y += 3) { for (let x = 4; x < w - 4; x += 3) { d += Math.abs(L(x, y) - L(x + 1, y)); m += L(x, y); n++; } }
	return { w, h, cols, grain: d / Math.max(1, m), mean: m / n };
}, cam);
{
	const { ctx, page } = await open("high");
	const info = await page.evaluate(() => { const F = window.__ff, G = F.G3, im = G.ground.material.map.image; return { tex: im.width, ww: G.ground.geometry.parameters.width, FW: F.FW, FH: F.FH, mow: G.mow }; });
	check("High paints the pitch at twice the size", info.tex >= info.ww * 1.9, JSON.stringify(info));
	// Zoomed in from broadcast height on the boundary between two mown bands, looking along it (clear of the lines
	// and the worn middle): the picture is about three and a half bands wide, the boundary down its middle.
	const diag = info.mow === "diag", wide = info.mow === "wide", band = diag ? info.FW / 14 : wide ? info.FW / Math.round(info.FW / 200) : info.FW / Math.round(info.FW / 100);
	const nx = diag ? Math.SQRT1_2 : 1, nz = diag ? Math.SQRT1_2 : 0, tx = -nz, tz = nx;   // across the bands, and along them
	const P = diag ? [ info.FW / 2 + nx * band * 2 - tx * 150, info.FH / 2 + nz * band * 2 - tz * 150 ] : [ Math.round(info.FW * 0.3 / band) * band, info.FH * 0.6 ];
	const bx = P[0], z = P[1], back = 760, eye = [ bx + tx * back, 420, z + tz * back ];
	const top = await read(page, { fov: 12 * band / 100, eye, look: [ bx, 0, z ] });
	const striped = diag || wide || info.mow === "stripes";
	const n = top.cols.length, avg = (a, b) => top.cols.slice(Math.floor(a * n), Math.floor(b * n)).reduce((s, v) => s + v, 0) / (Math.floor(b * n) - Math.floor(a * n));
	const left = avg(0.27, 0.45), right = avg(0.55, 0.73), lo = Math.min(left, right), hi = Math.max(left, right);
	check("two neighbouring mown bands differ by a tenth or more in brightness", !striped || hi / lo >= 1.1, `${info.mow}: ${left.toFixed(1)} against ${right.toFixed(1)}`);
	// the width of the change: from a quarter to three quarters of the way between the two levels
	const sm = top.cols.map((v, i) => { let s = 0, c = 0; for (let k = -3; k <= 3; k++) { if (top.cols[i + k] !== undefined) { s += top.cols[i + k]; c++; } } return s / c; });
	const up = right > left, q1 = lo + (hi - lo) * 0.25, q3 = lo + (hi - lo) * 0.75;
	let a = -1, b = -1;
	for (let i = Math.floor(n * 0.25); i < n * 0.75; i++) { const v = up ? sm[i] : sm[n - 1 - i]; if (a < 0 && v >= q1) { a = i; } if (b < 0 && v >= q3) { b = i; } }
	const unitsPerPx = 2 * Math.hypot(420, back) * Math.tan(6 * band / 100 * Math.PI / 180) / top.h, edge = Math.abs(b - a) * unitsPerPx;
	check("the edge of a band is a few units wide (under 7), not a blur", !striped || (a >= 0 && b >= 0 && edge < 7), `${edge.toFixed(1)} units`);
	// Low over the grass, looking along it: the turf within about 60 units has a grain.
	const low = await read(page, { fov: 40, eye: [ bx + 50, 7, info.FH * 0.27 + 40 ], look: [ bx + 50, 0, info.FH * 0.27 - 10 ] });
	check("close to the camera the turf has a grain of blades", low.grain > 0.035, low.grain.toFixed(4));
	// and from the broadcast height it does not sparkle: the grain has averaged out
	const far = await read(page, { fov: 30, eye: [ info.FW * 0.3, 420, info.FH + 520 ], look: [ info.FW * 0.3, 0, info.FH * 0.4 ] });
	check("from the gantry the grass is calm (no sparkle)", far.grain < 0.02, far.grain.toFixed(4));
	await ctx.close();
}
{
	const { ctx, page } = await open("low");
	const info = await page.evaluate(() => { const G = window.__ff.G3, im = G.ground.material.map.image; return { tex: im.width, ww: G.ground.geometry.parameters.width }; });
	check("Low keeps the small picture", info.tex < info.ww * 1.1, JSON.stringify(info));
	await ctx.close();
}
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
