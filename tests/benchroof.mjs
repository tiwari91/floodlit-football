// Run: node tests/benchroof.mjs   (the dugout's see-through roof stays over the bay: no man on the bench or in the
// technical area stands or sits inside it, which drew its tint across him as if his body were see-through)
import { launch, serve, tally, loaded, kickedOff, sleep } from "./_env.mjs";
const server = serve(8873), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
await page.addInitScript(() => localStorage.setItem("ff-cam2", "3d"));   // (the 3D camera, not the TV one, which cuts to its own shot every frame)
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// Where each roof is, and every bone of every man drawn by the dugouts, in the world.
const probe = () => page.evaluate(() => {
	const F = window.__ff, G = F.G3, out = { roofs: [], hits: [], men: 0, near: G.showNear };
	for (const o of G.nearRoof || []) {
		const m = o.material;
		if (!o.isMesh || !m || !m.transparent || m.opacity >= 1 || !o.geometry) { continue; }
		o.updateMatrixWorld(true);
		if (!o.geometry.boundingBox) { o.geometry.computeBoundingBox(); }
		out.roofs.push(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
	}
	const R = 2;   // (a bone is the middle of a limb: the limb's own thickness round it)
	for (const r of G.fig.rigs.slice(0, G.fig.n)) {
		const p = r.root.position;
		if (!out.roofs.some(b => p.x > b.min.x - 20 && p.x < b.max.x + 20 && p.z > b.min.z - 20)) { continue; }
		out.men++;
		for (const n of [ r.hips, r.spine, r.chest, r.neck, r.kn[0], r.kn[1], r.hip[0], r.hip[1], r.el[0], r.el[1] ]) {
			const v = n.getWorldPosition(n.position.clone());
			for (const b of out.roofs) {
				if (v.x > b.min.x - R && v.x < b.max.x + R && v.y > b.min.y - R && v.y < b.max.y + R && v.z > b.min.z - R && v.z < b.max.z + R) { out.hits.push([ Math.round(p.x), Math.round(p.z), n.name || "bone", +v.y.toFixed(1) ]); }
			}
		}
	}
	out.roofs = out.roofs.length;
	return out;
});
await sleep(600);
const sit = await probe();
check("two dugout roofs found", sit.roofs === 2, JSON.stringify(sit.roofs));
check("the managers in play: nobody inside a roof", sit.men >= 2 && sit.hits.length === 0, JSON.stringify(sit));
// A goal: the camera comes down to the players, out in front of the near stand, so the dugouts and the bench
// (drawn with them) are in the picture, filmed from the grass in front of one; the coach stands up from the bench when his manager comes over.
await page.evaluate(() => {
	const F = window.__ff; F.state = "goal"; F.goalTimer = 9999;
	window.__ffCam3D = G => { const x = F.FW / 2 + 190 * 0.62 + 10, z = F.FH; G.eye.set(x - 30, 22, z - 60); G.look.set(x - 30, 11, z + 20); G.cam.position.copy(G.eye); G.cam.lookAt(G.look); G.cam.updateMatrixWorld(); };
});
// Each manager over at the coach's end of the bench for a word (the spot nearest the dugout).
await page.evaluate(() => { for (const s of window.__ff.staff3) { s.talk = performance.now() + 60000; } });
await sleep(3000);
const talk = await probe();
check("a manager having a word by the bench: not inside a roof", talk.near && talk.men >= 6 && talk.hits.length === 0, JSON.stringify(talk));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
