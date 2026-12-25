// Run: node tests/heads.mjs   The modelled heads (41c): on by default on High, never waited for, light to download, the
// painted heads back with ?heads=old, on Medium, or when a file does not come; and a player is always the same man: a new
// haircut, colour or beard from the edit screen shows, and leaves his face alone.
import { launch, serve, tally, kickedOff } from "./_env.mjs";
const server = serve(8941), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally(), errs = [];
async function open (q, gfx, route) {
	const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
	await ctx.addInitScript(g => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-gfx", g); } catch (e) { /* none */ } }, gfx);
	const page = await ctx.newPage(), got = {}; page.on("pageerror", e => errs.push(e.message));
	page.on("response", r => { const m = /assets\/heads\/([\w.-]+)/.exec(r.url()); if (m) { got[m[1]] = +(r.headers()["content-length"] || 0); } });
	if (route) { await page.route("**/assets/heads/**", route); }
	await page.goto(server.url + q, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton"); await kickedOff(page, { need3D: true });
	return { ctx, page, got };
}
const drawn = page => page.evaluate(() => window.__ff.G3.scene.children.filter(o => o.isInstancedMesh && o.geometry.attributes.aAux).reduce((n, o) => n + o.count, 0));
const wait = async (page, ms) => { for (let t = 0; t < ms; t += 250) { if (await drawn(page)) { return true; } await page.waitForTimeout(250); } return false; };
{
	const { ctx, page, got } = await open("", "high");
	check("on High the modelled heads come on by themselves", await wait(page, 30000), "");
	const n = await drawn(page); check("every man on the pitch has one", n >= 22, `${n}`);
	const kb = Object.values(got).reduce((a, b) => a + b, 0) / 1024; check("at most 3 MB is fetched for them in a match", kb > 100 && kb < 3072, `${Math.round(kb)} KB ${Object.keys(got).length} files`);
	const r = await page.evaluate(() => {
		const F = window.__ff, P = (skin, hair, style, face) => F.headProbe({ skin, hair, style, face, shaved: style === "shaved" }), out = {}, T = [ "#f1c9a5", "#e0ac86", "#c68a5e", "#9c6a44", "#6e4a30", "#4a3222" ], ST = [ "short", "crop", "curly", "afro", "long", "tied", "buzz", "shaved" ];
		out.same = T.every(s => ST.every(st => [ 0, 5, 9, 15 ].every(f => JSON.stringify(P(s, "#1b1410", st, f)) === JSON.stringify(P(s, "#1b1410", st, f)))));
		out.face = T.every(s => [ 0, 5, 9, 15 ].every(f => new Set(ST.flatMap(st => [ "#1b1410", "#d8b46a" ].map(h => JSON.stringify(P(s, h, st, f).man)))).size === 1));
		out.looks = T.map(s => new Set(ST.map(st => { const q = P(s, "#1b1410", st, 0); return q.hair + q.wear; })).size);
		out.faces = T.map(s => new Set(Array.from({ length: 16 }, (_, f) => JSON.stringify(P(s, "#1b1410", "short", f).man.slice(0, 3)))).size);
		const lk = { skin: "#f1c9a5", hair: "#1b1410", style: "short", face: 3, shaved: false }, a = F.headProbe(lk); lk.style = "afro"; const b = F.headProbe(lk); lk.face = 2; const c = F.headProbe(lk); out.edit = a.hair !== b.hair && a.man.join() === b.man.join() && b.man.join() !== c.man.join() && b.beard.join() !== c.beard.join(); return out;
	});
	check("the same look is always the same man", r.same, JSON.stringify(r)); check("a new haircut or colour leaves his face alone", r.face, JSON.stringify(r));
	check("the eight styles are eight different heads of hair, for every tone of skin", r.looks.every(k => k === 8), JSON.stringify(r)); check("at least twelve different faces for every tone of skin", r.faces.every(k => k >= 12), JSON.stringify(r));
	check("a change on the edit screen shows at once", r.edit, JSON.stringify(r));
	await ctx.close();
}
{ const { ctx, page, got } = await open("&heads=old", "high"); await page.waitForTimeout(3000); check("?heads=old: the painted heads, and nothing fetched", !(await drawn(page)) && !Object.keys(got).length, JSON.stringify(got)); await ctx.close(); }
{ const { ctx, page, got } = await open("", "medium"); await page.waitForTimeout(3000); check("on Medium: the painted heads, and nothing fetched", !(await drawn(page)) && !Object.keys(got).length, JSON.stringify(got)); await ctx.close(); }
{ const { ctx, page } = await open("", "high", r => r.abort()); await page.waitForTimeout(3000); check("the files do not come: the match goes on with the painted heads", !(await drawn(page)) && await page.evaluate(() => window.__ff.G3.fig.n >= 22), ""); await ctx.close(); }
{ const { ctx, page } = await open("", "high", r => (/hair-/.test(r.request().url()) ? r.abort() : r.continue())); await page.waitForTimeout(6000);
	// (a man whose cut needs a hair file must not wear a modelled head: at most the men without one do)
	const bald = { on: await drawn(page), ...await page.evaluate(() => { const F = window.__ff; return { men: F.G3.fig.n, hair: F.players.filter(p => p.look && F.headProbe(p.look).hair).length }; }) };
	check("only the hair does not come: no bald players, the painted heads for them", bald.men >= 22 && bald.hair > 0 && bald.on > 0 && bald.on <= bald.men - bald.hair, JSON.stringify(bald)); await ctx.close(); }
// Files that come in during a free kick: seen from far off for as long as the taker likes, so the heads change then too.
{
	let hold = true; const { ctx, page } = await open("", "high", async r => { while (hold) { await new Promise(k => setTimeout(k, 100)); } await r.continue(); });
	await page.evaluate(() => { const F = window.__ff; F.hold = true; F.calm(); F.step(60); F.fkTest(0, F.FW * 0.42, F.FH * 0.55); F.step(90); }); await page.waitForTimeout(600);
	const shot = () => page.evaluate(() => String(window.__ff.G3.shot)), a = await shot(), n = await drawn(page); hold = false; const on = await wait(page, 20000), b = await shot();
	check("heads that arrive during a free kick come on in it", /^set/.test(a) && a === b && !n && on, `${a} ${b} ${n} ${on}`); await ctx.close();
}
// Small in the picture, at night: the eyes are two soft shadows, never a black bar like sunglasses. The band of the eyes
// (its darkest third) against the cheeks, for a fair, a brown and a dark man, from the front and from three-quarters.
const EYES = async page => page.evaluate(async () => {
	const F = window.__ff, G = F.G3, T = window.THREE, cv = G.renderer.domElement, out = []; F.hold = true; F.calm(); Object.assign(F.cond, { ko: "night", wet: 0, snow: 0, heat: 0, fog: 0 });
	const m = F.outfield(1).filter(q => q !== F.ball.owner)[3], t = document.createElement("canvas"), g = t.getContext("2d", { willReadFrequently: true }), c = new T.Vector3(), f = new T.Vector3(), v = new T.Vector3();
	for (const [ skin, hair, face ] of [ [ "#f1c9a5", "#c89b5a", 0 ], [ "#c68a5e", "#3b2616", 3 ], [ "#5a3825", "#1b1410", 6 ] ]) { for (const turn of [ 0, 0.7 ]) { for (const px of [ 12, 20, 30, 45, 70 ]) {
		m.look = { skin, hair, style: "short", face }; delete m.lk3;
		F.players.forEach((q, i) => { q.vx = q.vy = 0; q.runAmt = 0; if (q !== m) { q.x = 200; q.y = 40 + i * 18; } }); m.x = F.FW * 0.5; m.y = F.FH * 0.5; m.dir = 0; F.ball.owner = null; F.ball.x = m.x + 300; F.ball.y = m.y; F.ball.vx = F.ball.vy = 0;
		window.__ffCam3D = () => {
			const M = G.fig.rigOf.get(m).head.matrixWorld; c.set(0.2, 2.1, 0).applyMatrix4(M); f.set(1, 0, 0).transformDirection(M); const a = Math.atan2(f.z, f.x) + turn, D = 600;
			G.cam.position.set(c.x + Math.cos(a) * D * 0.97, c.y + D * 0.24, c.z + Math.sin(a) * D * 0.97); G.cam.fov = 2 * Math.atan(4.25 * cv.height / px / 2 / D) * 180 / Math.PI; G.cam.updateProjectionMatrix(); G.cam.lookAt(c); G.cam.updateMatrixWorld();
		};
		for (let k = 0; k < 8; k++) { F.drawTest(); await new Promise(r => requestAnimationFrame(r)); } F.drawTest();
		t.width = cv.width; t.height = cv.height; g.drawImage(cv, 0, 0); const d = g.getImageData(0, 0, t.width, t.height).data, M = G.fig.rigOf.get(m).head.matrixWorld; G.cam.matrixWorldInverse.copy(G.cam.matrixWorld).invert();
		const lum = (x, y, z) => { v.set(x, y, z).applyMatrix4(M).project(G.cam); const i = (Math.floor((1 - v.y) / 2 * t.height) * t.width + Math.floor((v.x + 1) / 2 * t.width)) * 4; return 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; };
		const mean = a => a.reduce((p, q) => p + q, 0) / a.length, eyes = [], cheeks = [];
		for (let z = -0.8; z <= 0.81; z += 0.1) { if (turn && z < -0.2) { continue; } for (let y = 2.1; y <= 2.71; y += 0.1) { eyes.push(lum(1.25, y, z)); } if (Math.abs(z) > 0.45) { for (let y = 1.5; y <= 1.81; y += 0.1) { cheeks.push(lum(1.2, y, z)); } } }
		eyes.sort((a, b) => a - b); out.push({ skin, turn, px, r: +(mean(eyes.slice(0, Math.ceil(eyes.length / 3))) / mean(cheeks)).toFixed(2) });
	} } }
	delete window.__ffCam3D; return out;
});
for (const q of [ "", "&heads=old" ]) {
	const { ctx, page } = await open(q, "high"); if (!q) { await wait(page, 30000); }
	const modelled = await drawn(page) > 0, r = await EYES(page), bad = r.filter(k => k.px <= 30 && !(k.r >= 0.5)); if (process.env.EYES_LOG) { console.log(q, JSON.stringify(r.map(k => [ k.px, k.r ]))); }
	check(`small faces at night have eyes, not dark glasses (${q ? "painted" : "modelled"} heads)`, modelled === !q && r.length === 30 && !bad.length, JSON.stringify({ modelled, bad })); await ctx.close();
}
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
