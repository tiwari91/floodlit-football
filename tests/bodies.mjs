// Run: node tests/bodies.mjs   The modelled bodies (41b, tools/body): on by default on High, light to download, sound (every
// point held by its joints, three builds that differ), and the first body back with ?body=old, on Medium, or when a file does not come.
import { launch, serve, tally, kickedOff } from "./_env.mjs";
const server = serve(8951), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally(), errs = [];
async function open (q, gfx, route) {
	const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
	await ctx.addInitScript(g => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-gfx", g); } catch (e) { /* none */ } }, gfx);
	const page = await ctx.newPage(), got = {}; page.on("pageerror", e => errs.push(e.message));
	page.on("console", m => { if (m.type() === "error" && /shader|program/i.test(m.text())) { errs.push(m.text().slice(0, 300)); } });
	page.on("response", r => { const m = /assets\/(body2[\w.-]*)/.exec(r.url()); if (m) { got[m[1]] = +(r.headers()["content-length"] || 0); } });
	if (route) { await page.route("**/assets/body2*", route); }
	await page.goto(server.url + q, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton"); await kickedOff(page, { need3D: true });
	await page.waitForFunction(() => window.__ff.G3.fig.bodyIs, null, { timeout: 30000 });
	return { ctx, page, got };
}
const two = page => page.evaluate(() => !!window.__ff.G3.fig.bodyIs.two), wait = async (page, ms) => { for (let t = 0; t < ms; t += 250) { if (await two(page)) { return true; } await page.waitForTimeout(250); } return false; };
{
	const { ctx, page, got } = await open("", "high");
	check("on High the modelled body comes on by itself", await wait(page, 30000), JSON.stringify(got));
	const kb = Object.values(got).reduce((a, b) => a + b, 0) / 1024; check("at most 1.5 MB is fetched for it", kb > 100 && kb < 1536, `${Math.round(kb)} KB`);
	const r = await page.evaluate(() => {
		const F = window.__ff.G3.fig, B = F.bodyIs, H = B.close, out = {};
		for (const [ n, b ] of [ [ "far", B ], [ "near", H ] ]) {
			let held = 0, off = 0, side = 0, lean = 0, strong = 0, bad = 0;
			for (let v = 0; v < b.nv; v++) {
				let w = 0, l = 0, rr = 0; for (let k = 0; k < 4; k++) { const q = b.we[v * 4 + k], j = b.jo[v * 4 + k]; w += q; if (j >= 11 && j <= 13) { l += q; } if (j >= 14 && j <= 16) { rr += q; } if (j > 30) { bad++; } }
				if (w === 255) { held++; } if (b.reg[v] === 3 && (b.pos[v * 3 + 2] < 0 ? rr : l) > 0) { side++; }
				if (Math.abs(b.pos[v * 3 + 2]) > 13 || b.pos[v * 3 + 1] > 30 || b.pos[v * 3 + 1] < -0.5) { off++; }
				lean = Math.max(lean, Math.abs(b.lean[v * 3 + 2])); strong = Math.max(strong, Math.abs(b.strong[v * 3 + 2]));
			}
			out[n] = { nv: b.nv, tris: b.idx.length / 3, held, off, side, bad, lean, strong, hi: b.idx.reduce((a, x) => Math.max(a, x), 0) };
		}
		out.men = F.rigs.filter(q => q.body && q.body.visible).length; out.err = window.__ffBodyErr || ""; return out;
	});
	for (const n of [ "far", "near" ]) { const q = r[n]; check(`${n}: every point is held by its joints, and by the right leg's`, q.held === q.nv && !q.bad && !q.side && !q.off && q.hi < q.nv, JSON.stringify(q)); check(`${n}: a slight and a strong build that differ from the middle one`, q.lean > 8 && q.strong > 8, JSON.stringify(q)); }
	check("no more to draw than the body before it", r.far.tris < 11949 && r.near.tris < 47796, `${r.far.tris} ${r.near.tris}`);
	check("every man on the pitch wears it, without an error", r.men >= 22 && !r.err, JSON.stringify([ r.men, r.err ]));
	await ctx.close();
}
{ const { ctx, page, got } = await open("&body=old", "high"); await page.waitForTimeout(3000); check("?body=old: the first body, and nothing fetched", !(await two(page)) && !Object.keys(got).length, JSON.stringify(got)); await ctx.close(); }
{ const { ctx, page, got } = await open("", "medium"); await page.waitForTimeout(3000); check("on Medium: the first body, and nothing fetched", !(await two(page)) && !Object.keys(got).length, JSON.stringify(got)); await ctx.close(); }
{ const { ctx, page } = await open("", "high", q => q.abort()); await page.waitForTimeout(3000); check("the files do not come: the match goes on with the first body", !(await two(page)) && await page.evaluate(() => window.__ff.G3.fig.n >= 22), ""); await ctx.close(); }
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
