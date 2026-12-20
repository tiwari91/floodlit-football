// Run: node tests/autoxi.mjs   Pick best XI keeps every man in his own position when a fit one is there (12-20).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8862), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push(e.message));
await page.goto(URL);
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });

const run = (setup) => page.evaluate((setup) => {
	const lg = window.__ff.league, c = lg.club, all = [ ...c.squad, ...c.bench ];
	const set = (p, v) => { for (const k of [ "pac", "sho", "pas", "def", "dri", "phy" ]) { p[k] = v; } };
	for (const p of all) { p.inj = 0; p.ban = 0; p.fit = 100; }
	const gks = all.filter(p => p.pos === "gk"), defs = all.filter(p => p.pos === "def");
	if (setup === "weakKeeper") { for (const g of gks) { set(g, 35); } for (const d of defs) { set(d, 95); } }
	if (setup === "injuredKeeper") { const first = c.squad.find(p => p && p.pos === "gk"); if (first) { first.inj = 3; } for (const d of defs) { set(d, 95); } }
	if (setup === "noFitKeeper") { for (const g of gks) { g.inj = 3; } }
	document.getElementById("autoPick").click();
	const roles = lg.fmt === "11" ? null : null;
	const xi = c.squad.map((p, i) => ({ pos: p && p.pos, role: window.__ff.roleOfSlot ? window.__ff.roleOfSlot(lg.fmt, i) : null, inj: p && p.inj > 0 }));
	return { xi, gks: gks.length, benchPos: c.bench.map(p => p.pos) };
}, setup);

const a = await run("weakKeeper");
check("a weak keeper still keeps goal ahead of a much stronger defender", a.xi[0].pos === "gk", JSON.stringify(a.xi[0]));
const outOfPos = a.xi.filter((s, i) => i > 0 && s.pos === "gk").length;
check("no keeper is picked outfield", outOfPos === 0);
const b = await run("injuredKeeper");
check("an injured keeper is replaced by the reserve keeper, not a defender", b.gks < 2 || (b.xi[0].pos === "gk" && !b.xi[0].inj), JSON.stringify({ gks: b.gks, s0: b.xi[0] }));
const c = await run("normal");
const lines = c.xi.map(s => s.pos);
check("with everyone fit the eleven is 1 keeper and the rest outfield", lines.filter(p => p === "gk").length === 1, lines.join(","));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close();
done();
