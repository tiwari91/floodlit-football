// Run: node tests/ceremony-stage.mjs   Who is on the stage at the trophy ceremony, and what the cameras see of it:
// two officials (one hangs the medals, the other presents the trophy: his hands are on it as the captain takes
// it, and nobody walks through him), and at the lift the pyro goes off without hiding the team: from the low
// camera in front of the captain no flame stands between the camera and any man on the stage.
// FF_SHOTS=<dir> also saves pictures: the medals and the trophy handed over (the usual camera), the lift (the low camera).
import { launch, serve, sleep, tally, hostNoise } from "./_env.mjs";
const server = serve(8846), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const SHOTS = process.env.FF_SHOTS || "";
const snap = async (page, path) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.locator("#pitchwrap").screenshot({ path }); };

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.addInitScript(() => { localStorage.setItem("ff-cam2", "tv"); localStorage.setItem("ff-gfx", "high"); });
await page.goto(URL); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 120000 });
await page.evaluate(() => window.__ff.setGfx("high"));
await page.click("#ovButton");
for (let half = 0; half < 3; half++) {   // (both halves cut short, as tests/ceremony.mjs does)
	await page.waitForFunction(() => [ "play", "half", "full" ].includes(window.__ff.state), null, { timeout: 120000 });
	const st = await page.evaluate(() => window.__ff.state);
	if (st === "full") { break; }
	if (st === "half") { await page.click("#ovButton"); await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 30000 }); }
	await page.evaluate(() => { const F = window.__ff; F.timeLeft = 0.05; for (let i = 0; i < 2000 && F.state === "play"; i++) { F.step(1); } });
	await page.waitForFunction(() => window.__ff.state !== "play", null, { timeout: 120000 });
}
await page.waitForFunction(() => window.__ff.state === "full", null, { timeout: 30000 });
await sleep(800);
const started = await page.evaluate(() => { const F = window.__ff; F.celebrateTrophy("league trophy"); return { ...F.ceremonyInfo(), plan: F.ceremonyPlan(), FW: F.FW, FH: F.FH }; });
check("the ceremony starts", started.on && started.team >= 5, JSON.stringify({ on: started.on, team: started.team }));
const capt = started.plan.men.find(m => m.isCapt), first = started.first;
// Go to time t of the ceremony and let a few frames draw.
const at = async t => { await page.evaluate(t => window.__ff.ceremonySeek(t), t); await page.waitForFunction(t => window.__ff.ceremonyInfo().t >= t + 0.12, t, { timeout: 20000 }); };
// Where the officials stand (their figures' feet in the world) and their hands.
const officials = () => page.evaluate(() => {
	const F = window.__ff, T = window.THREE, V = new T.Vector3(), w = o => { o.getWorldPosition(V); return [ V.x, V.y, V.z ]; };
	return F.officials.map(o => { const r = F.G3.fig.rigOf.get(o); return r ? { root: w(r.root), ha: [ w(r.ha[0]), w(r.ha[1]) ] } : null; });
});
const onStage = (o, s) => !!o && o.root[1] > 8 && Math.abs(o.root[0] - s.FW / 2) < 120 && Math.abs(o.root[2] - s.FH / 2) < 30;

// 1. Two officials on the stage while the medals are given.
await at(first.medalAt);
const offs = await officials(), up = offs.filter(o => onStage(o, started));
check("two officials are on the stage for the medals", up.length === 2, `${up.length} on the stage: ${JSON.stringify(offs.map(o => o && o.root.map(Math.round)))}`);
if (SHOTS) { await snap(page, `${SHOTS}/stage-medal.png`); }
// 2. The trophy handed over: the second official's hands are on it as the captain takes it.
let hands = 99;
if (capt && capt.grabAt !== undefined) {
	await at(capt.grabAt + 0.2);
	const o = (await officials())[1], trophy = await page.evaluate(() => window.__ff.ceremonyPlan().trophy), top = trophy ? [ trophy[0], trophy[1] + 7, trophy[2] ] : [ 1e4, 0, 0 ];
	if (o) { hands = Math.min(...o.ha.map(h => Math.hypot(h[0] - top[0], h[1] - top[1], h[2] - top[2]))); }
	if (SHOTS) { await snap(page, `${SHOTS}/stage-trophy.png`); }
}
check("the second official has his hands on the trophy as the captain takes it", hands < 6, `nearest hand ${hands.toFixed(1)} from the trophy's middle`);
// 3. Nobody walks through him: every man's spot on the stage, all through the ceremony, stays clear of him.
if (up.length === 2) {
	const him = offs[1].root, near = await page.evaluate(([ hx, hz, t1 ]) => {
		const F = window.__ff; let best = [ 99, 0 ];
		for (let t = 0; t < t1; t += 0.05) { for (const s of F.ceremonySpots(t)) { if (s.h > 5) { const d = Math.hypot(s.x - hx, s.z - hz); if (d < best[0]) { best = [ d, t ]; } } } }
		return best;
	}, [ him[0], him[2], started.tLift + 6 ]);
	check("no man on the stage comes within 9 units of the second official", near[0] >= 9, `closest ${near[0].toFixed(1)} at ${near[1].toFixed(2)} s`);
}
// 4. The lift: the pyro goes off (three bursts) while the camera goes from low in front of the captain round the
// front of the stage, and at none of those moments does a flame stand between the camera and a man on the stage.
const segDist = (p, a, b) => { const ab = [ b[0] - a[0], b[1] - a[1], b[2] - a[2] ], ap = [ p[0] - a[0], p[1] - a[1], p[2] - a[2] ], L = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1, u = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L)); return Math.hypot(ap[0] - u * ab[0], ap[1] - u * ab[1], ap[2] - u * ab[2]); };
let flames = 0, lowCam = 99, menSeen = 0;
const hidden = [];
for (const dt of [ 0.3, 0.7, 1.1, 1.5, 3.4, 3.8, 4.1, 6.2, 6.6 ]) {
	await at(started.tLift + dt);
	const lift = await page.evaluate(() => {
		const F = window.__ff, G = F.G3, T = window.THREE, V = new T.Vector3(), cam = G.cam.position.toArray(), root = G.scene.getObjectByName("ceremony"), jets = [];
		root.traverse(m => { if (m.isMesh && m.geometry && m.geometry.type === "ConeGeometry" && !(m.parent && m.parent.isMesh) && m.visible) { m.getWorldPosition(V); jets.push({ base: V.toArray(), h: 34 * m.scale.y, r: 3.2 * Math.max(m.scale.x, m.scale.z) }); } });
		const men = [];
		for (const [ p, r ] of F.G3.fig.rigOf) { if (p.team !== 0) { continue; } r.spine.getWorldPosition(V); if (V.y > 14) { const c = V.toArray(); r.head.getWorldPosition(V); const h = V.toArray(); r.hips.getWorldPosition(V); men.push({ id: p.num, chest: c, head: h, hips: V.toArray() }); } }
		return { cam, jets, men };
	});
	flames = Math.max(flames, lift.jets.length); menSeen = Math.max(menSeen, lift.men.length);
	if (dt < 1) { lowCam = Math.min(lowCam, lift.cam[1]); }
	for (const m of lift.men) {
		for (const pt of [ m.hips, m.chest, m.head ]) {
			let blocked = false;
			for (let i = 0; i <= 80 && !blocked; i++) {
				const u = i / 80, q = [ 0, 1, 2 ].map(k => lift.cam[k] + (pt[k] - lift.cam[k]) * u);
				for (const j of lift.jets) { if (segDist(q, j.base, [ j.base[0], j.base[1] + j.h, j.base[2] ]) < j.r + 0.5) { blocked = true; break; } }
			}
			if (blocked) { hidden.push(`${m.id} at +${dt}`); break; }
		}
	}
}
check("the pyro goes off at the lift", flames >= 2, `${flames} flames burning at most`);
check("the camera starts low in front of the captain", lowCam < 40, `camera ${lowCam.toFixed(0)} up`);
check("no flame hides a man on the stage from the camera, all through the lift", menSeen >= 5 && hidden.length === 0, `${hidden.length} times a man was behind a flame: ${hidden.join(", ")}`);
if (SHOTS) {
	await at(started.tLift + 0.45); await snap(page, `${SHOTS}/stage-lift-low.png`);
	await at(started.tLift + 0.95); await snap(page, `${SHOTS}/stage-lift-low2.png`);
	await at(started.tLift + 3.4); await snap(page, `${SHOTS}/stage-lift-wide.png`);
}
await page.keyboard.press("Enter");
check("no console errors", errs.length === 0, errs.join(" | "));
await ctx.close();
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
