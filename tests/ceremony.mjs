// Run: node tests/ceremony.mjs   The trophy ceremony: it starts, it can be skipped, it leaves nothing behind.
// FF_SHOTS=<dir> also saves a picture of each part.
import { launch, serve, sleep, tally, hostNoise, kickedOff, drawRate as rateOf } from "./_env.mjs";
const server = serve(8800), URL = server.url;
process.on("exit", () => server.stop());   // never leave the server behind, even on a failure
const { check, done } = tally();
const browser = await launch();
const SHOTS = process.env.FF_SHOTS || "";
const snap = async (page, path) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.locator("#pitchwrap").screenshot({ path }); };

async function open (gfx, extra = {}) {
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...extra });
	const page = await ctx.newPage(), errs = [];
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
	await page.addInitScript(g => { localStorage.setItem("ff-cam2", "tv"); if (g) { localStorage.setItem("ff-gfx", g); } }, gfx);
	await page.goto(URL); await page.waitForSelector("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 120000 });
	if (gfx) { await page.evaluate(g => window.__ff.setGfx(g), gfx); }
	await page.click("#ovButton");
	// Both halves cut short: the whistle, the half-time card, the whistle again.
	for (let half = 0; half < 3; half++) {
		await page.waitForFunction(() => [ "play", "half", "full" ].includes(window.__ff.state), null, { timeout: 120000 });
		const st = await page.evaluate(() => window.__ff.state);
		if (st === "full") { break; }
		if (st === "half") { await page.click("#ovButton"); await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 30000 }); }
		// A few frames of open play drawn first, as in a real match: some things are made the first time they are
		// drawn and kept for the match (the dark edge of your man's ring, 45d). On a busy machine the kick-off sweep
		// could take every frame drawn before full time, and they then turned up during the ceremony instead.
		if (half === 0 && gfx) {
			await kickedOff(page, { need3D: true });
			const d0 = await page.evaluate(() => window.__ff.drawn);
			await page.waitForFunction(d0 => window.__ff.drawn >= d0 + 10, d0, { timeout: 60000 }).catch(() => {});
		}
		// The clock run down by the game's own frames, not waited out (the kick-off countdown first).
		await page.evaluate(() => { const F = window.__ff; F.timeLeft = 0.05; for (let i = 0; i < 2000 && F.state === "play"; i++) { F.step(1); } });
		await page.waitForFunction(() => window.__ff.state !== "play", null, { timeout: 120000 });
	}
	await page.waitForFunction(() => window.__ff.state === "full", null, { timeout: 30000 });
	await sleep(800);
	return { ctx, page, errs };
}
const mem = page => page.evaluate(() => { const G = window.__ff.G3, m = G.renderer.info.memory; return { geo: m.geometries, tex: m.textures, kids: G.scene.children.length }; });
// What the ceremonies leave on the GPU. three.js counts a geometry or texture the first time it is drawn, so the
// counts alone rise when the ceremony's cameras turn to parts of the ground the match camera never showed (boards,
// banners, a stand): those stay in the ground and are drawn again every time. On a busy machine (several suites at
// once) fewer of them had been drawn by full time, and the counts rose by a few (135 to 139) with nothing left
// behind. So every geometry and texture first sent to the GPU from here on is noted, and dropped once disposed;
// whatever is left must still be part of the scene. (Render targets are left out: a resize remakes them.)
const watchGPU = page => page.evaluate(() => {
	const ED = window.THREE.EventDispatcher.prototype, add = ED.addEventListener, fire = ED.dispatchEvent, sent = window.__sentGPU = new Set();
	ED.addEventListener = function (type, fn) { if (type === "dispose" && (this.isBufferGeometry || (this.isTexture && !this.isRenderTargetTexture))) { sent.add(this); } return add.call(this, type, fn); };
	ED.dispatchEvent = function (e) { if (e && e.type === "dispose") { sent.delete(this); } return fire.call(this, e); };
});
const leftOnGPU = page => page.evaluate(() => {
	const G = window.__ff.G3, inScene = new Set([ G.scene.background, G.scene.environment ]);
	const texOf = v => { if (v && v.isTexture) { inScene.add(v); } };
	G.scene.traverse(o => {
		if (o.geometry) { inScene.add(o.geometry); }
		if (o.skeleton) { texOf(o.skeleton.boneTexture); }
		for (const m of Array.isArray(o.material) ? o.material : o.material ? [ o.material ] : []) {
			for (const k in m) { texOf(m[k]); }
			for (const k in m.uniforms || {}) { const v = m.uniforms[k] && m.uniforms[k].value; if (Array.isArray(v)) { v.forEach(texOf); } else { texOf(v); } }
		}
	});
	return [ ...window.__sentGPU ].filter(r => !inScene.has(r)).map(r => r.isTexture ? `texture ${r.image ? r.image.width + "x" + r.image.height : ""}` : `${r.type} ${r.attributes.position ? r.attributes.position.count : 0} points`);
});
let highObjects = 0;   // things drawn for the ceremony on High, to hold Light against
const drawRate = page => page.evaluate(async () => { const F = window.__ff, d0 = F.drawn, t0 = performance.now(); await new Promise(r => setTimeout(r, 1000)); return { fps: Math.round((F.drawn - d0) / ((performance.now() - t0) / 1000)), ms: +F.drawMs.toFixed(2) }; });

{
	const { ctx, page, errs } = await open("high");
	const before = await mem(page);
	await watchGPU(page);
	const started = await page.evaluate(() => { const F = window.__ff; F.celebrateTrophy("league trophy"); return F.ceremonyInfo(); });
	highObjects = started.objects;
	check("the ceremony starts after a title is won", started.on && started.phase === "stage" && started.team >= 5 && started.tEnd > 25 && started.tEnd < 62, JSON.stringify(started));
	// One man on the steps at a time: nobody is on the treads or the top step (the deck by the stage's edge) while
	// another is, and the next man reaches the top only once the one before has turned and walked off from the presenter.
	const line = await page.evaluate(() => {
		const F = window.__ff, P = F.ceremonyPlan(), T = F.ceremonyInfo().tLift, both = [], early = [];
		const inZone = s => s.stairs !== undefined || (s.h > 0 && s.x < P.left + 10);
		for (let t = 0; t < T; t += 0.05) { const z = F.ceremonySpots(t).filter(inZone); if (z.length > 1) { both.push([ +t.toFixed(2), z.map(s => s.i) ]); } }
		for (let k = 1; k < P.men.length; k++) { const a = P.men[k - 1], b = P.men[k]; if (b.stairs1 < a.stopEnd) { early.push([ b.i, +(a.stopEnd - b.stairs1).toFixed(2) ]); } }
		return { men: P.men.length, both: both.slice(0, 5), nBoth: both.length, early, tEnd: +F.ceremonyInfo().tEnd.toFixed(1) };
	});
	check("one man on the steps at a time; the next reaches the top only after the one before has turned and walked off", line.men >= 5 && line.nBoth === 0 && line.early.length === 0, JSON.stringify(line));
	const shot = async (name, t) => {
		const d0 = await page.evaluate(t => { window.__ff.ceremonySeek(t); return window.__ff.drawn; }, t); await sleep(1100);
		// The captions and the phase follow the pictures: on a machine too busy to draw, wait for a few to be drawn.
		await page.waitForFunction(d0 => window.__ff.drawn >= d0 + 3, d0, { timeout: 30000 }).catch(() => {});
		const info = await page.evaluate(() => window.__ff.ceremonyInfo());
		if (SHOTS) { await snap(page, `${SHOTS}/${name}.png`); }
		return info;
	};
	const st = await shot("ceremony-1-stage", 1.4);
	check("first the stage, with the full-time card out of the way", st.phase === "stage" && await page.evaluate(() => document.getElementById("overlay").hidden), JSON.stringify(st));
	const md = await shot("ceremony-2-medals", started.tLift - 14);   // (the captain is last, and then takes the trophy from its plinth)
	check("then the medals, one man at a time", md.phase === "medals" && md.medals > 0 && md.medals < md.team && /medal|captain/i.test(md.caption), JSON.stringify(md));
	const lf = await shot("ceremony-3-lift", started.tLift + 1.6);
	check("then the lift, every man with a medal", lf.phase === "lift" && lf.medals === lf.team && /lifts/.test(lf.caption), JSON.stringify(lf));
	const perfLift = await drawRate(page);
	await shot("ceremony-3b-sweep", started.tLift + 5);
	const pr = await shot("ceremony-4-parade", started.tParade + 2.5);
	check("then the open-top bus", pr.phase === "parade" && /parade/i.test(pr.caption), JSON.stringify(pr));
	const perfParade = await drawRate(page);
	console.log(`High: lift ${JSON.stringify(perfLift)}, parade ${JSON.stringify(perfParade)}`);
	await page.keyboard.press("Enter");
	await sleep(300);
	const after = await page.evaluate(() => { const F = window.__ff, G = F.G3; return { info: F.ceremonyInfo(), last: F.lastCeremony(), state: F.state, overlay: !document.getElementById("overlay").hidden, trophy: !document.getElementById("ovTrophy").hidden, cer: !!G.scene.getObjectByName("ceremony"), stadium: G.stadium.visible, caps: document.querySelectorAll(".cer-cap").length }; });
	check("a key skips it (and does nothing else), and the full-time card comes back with the trophy", !after.info.on && after.last.why === "skip" && after.state === "full" && after.overlay && after.trophy && after.caps === 0, JSON.stringify(after));
	await sleep(600);
	const m2 = await mem(page), left2 = await leftOnGPU(page);
	check("nothing is left behind in the scene or on the GPU", m2.kids === before.kids && left2.length === 0 && !after.cer && after.stadium, `before ${JSON.stringify(before)} after ${JSON.stringify(m2)} left ${JSON.stringify(left2)}`);
	// A tap skips it too; and a cup won on the night joins the title in the same ceremony.
	const both = await page.evaluate(() => { const F = window.__ff; F.queueTrophy("League Cup"); F.celebrateTrophy("league trophy"); F.trophyDue(); return F.ceremonyInfo(); });
	check("a League Cup won the same night joins the ceremony", both.on && both.what.join("|") === "league trophy|League Cup", JSON.stringify(both));
	await page.mouse.click(400, 300); await sleep(300);
	const tapped = await page.evaluate(() => window.__ff.lastCeremony());
	check("a tap skips it", tapped.why === "skip", JSON.stringify(tapped));
	// It plays to the end on its own.
	await page.evaluate(() => { const F = window.__ff; F.celebrateTrophy("Continental Champions Cup"); F.ceremonySeek(F.ceremonyInfo().tEnd - 0.4); });
	await page.waitForFunction(() => !window.__ff.ceremonyInfo().on, null, { timeout: 15000 }).catch(() => {});   // its last 0.4 s, however slowly they are drawn
	const ended = await page.evaluate(() => ({ info: window.__ff.ceremonyInfo(), last: window.__ff.lastCeremony() }));
	check("left alone it ends by itself", !ended.info.on && ended.last.why === "done", JSON.stringify(ended));
	const m3 = await mem(page), left3 = await leftOnGPU(page);
	check("still nothing left behind after three ceremonies", m3.kids === before.kids && left3.length === 0, `before ${JSON.stringify(before)} after ${JSON.stringify(m3)} left ${JSON.stringify(left3)}`);
	check("no console errors (High)", errs.length === 0, errs.join(" | "));
	await ctx.close();
}
{
	const { ctx, page, errs } = await open("light");
	const s = await page.evaluate(() => { const F = window.__ff; F.celebrateTrophy("League Cup"); return F.ceremonyInfo(); });
	await sleep(500);
	// Holding 30: at least 24 drawn a second. A window in which the whole page was starved (the display itself
	// ticking under 50 a second, several browsers on one machine) is measured again; if every one is, it still
	// passes when Light drew on (nearly) every tick its 30 cap allowed and a picture costs under 33 ms.
	const hold30 = m => m.fps >= 24 || (m.starved && m.fps >= m.due * 0.8 && m.ms < 33);
	const at = t => async () => { await page.evaluate(t => window.__ff.ceremonySeek(t), t); await sleep(800); };
	const lift = await rateOf(page, { cap: 30, ok: hold30, before: at(s.tLift + 1.5) });
	if (SHOTS) { await snap(page, `${SHOTS}/ceremony-light-lift.png`); }
	const parade = await rateOf(page, { cap: 30, ok: hold30, before: at(s.tParade + 3) });
	if (SHOTS) { await snap(page, `${SHOTS}/ceremony-light-parade.png`); }
	console.log(`Light: lift ${JSON.stringify(lift)}, parade ${JSON.stringify(parade)}`);
	const light = await page.evaluate(() => window.__ff.ceremonyInfo());
	check("Light draws a simpler ceremony (fewer objects) and holds 30 frames a second", light.on && light.objects > 0 && light.objects < highObjects && hold30(lift) && hold30(parade), JSON.stringify({ highObjects, light, lift, parade }));
	await page.keyboard.press("Escape");
	check("no console errors (Light)", errs.length === 0, errs.join(" | "));
	await ctx.close();
}
{
	// Reduced motion: one still picture of the lift, until a key.
	const { ctx, page, errs } = await open("", { reducedMotion: "reduce" });
	const r = await page.evaluate(async () => { const F = window.__ff; F.celebrateTrophy("league trophy"); await new Promise(r => setTimeout(r, 1500)); return F.ceremonyInfo(); });
	if (SHOTS) { await snap(page, `${SHOTS}/ceremony-reduced-motion.png`); }
	check("with reduced motion it is a still of the lift", r.on && r.phase === "still" && r.medals === r.team, JSON.stringify(r));
	await page.keyboard.press("Space"); await sleep(200);
	check("and a key closes it", !(await page.evaluate(() => window.__ff.ceremonyInfo().on)));
	check("no console errors (reduced motion)", errs.length === 0, errs.join(" | "));
	await ctx.close();
}
{
	// The overhead camera keeps the card and the fireworks.
	const { ctx, page, errs } = await open("");
	const o = await page.evaluate(async () => { const F = window.__ff; F.setCam("top"); await new Promise(r => setTimeout(r, 300)); F.celebrateTrophy("league trophy"); return { info: F.ceremonyInfo(), card: !document.getElementById("ovTrophy").hidden, fw: !!F.fireworks }; });
	check("in the overhead camera the trophy card and fireworks stand in", !o.info.on && o.card && o.fw, JSON.stringify(o));
	check("no console errors (overhead)", errs.length === 0, errs.join(" | "));
	await ctx.close();
}
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
