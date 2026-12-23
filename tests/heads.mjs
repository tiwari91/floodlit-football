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
{ const { ctx, page } = await open("", "high", r => (/hair-/.test(r.request().url()) ? r.abort() : r.continue())); await page.waitForTimeout(6000); check("only the hair does not come: no bald players, the painted heads for them", await page.evaluate(() => window.__ff.G3.fig.n >= 22), ""); await ctx.close(); }
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
