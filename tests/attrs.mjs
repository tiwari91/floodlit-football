// Dribbling and physical: sensible defaults for players without them, and the rules that make a good dribbler
// harder to dispossess and a strong man better in duels and headers.
// Run: node tests/attrs.mjs
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8831); const browser = await launch();
const { check, done } = tally();
async function open () {
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
	const page = await ctx.newPage();
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
	return { ctx, page };
}
try {
	// 1. Defaults: an old save's player (no dri or phy) gets them from his ratings and position; nothing is
	// written to him and his overall does not move. Set values win.
	{
		const { ctx, page } = await open();
		const d = await page.evaluate(() => {
			const F = window.__ff;
			const fwd = { name: "T. Oldsave", pos: "fwd", pac: 82, sho: 80, pas: 70, def: 40, age: 25 }, o0 = F.ovrOf(fwd);
			F.ensurePlayer(fwd);
			const cb = F.ensurePlayer({ name: "D. Stopper", pos: "def", pac: 60, sho: 45, pas: 58, def: 84, age: 27 });
			const gen = Array.from({ length: 240 }, (_, i) => F.genPlayer([ "def", "mid", "fwd" ][i % 3], 70));
			const mean = (a, f) => a.reduce((s, p) => s + f(p), 0) / a.length;
			return {
				o0, o1: F.ovrOf(fwd), stored: "dri" in fwd || "phy" in fwd, f: [ F.driOf(fwd), F.phyOf(fwd) ], c: [ F.driOf(cb), F.phyOf(cb) ],
				set: [ F.driOf({ ...fwd, dri: 91 }), F.phyOf({ ...fwd, phy: 33 }) ], bad: (() => { const p = F.ensurePlayer({ name: "X", pos: "mid", pac: 60, sho: 60, pas: 60, def: 60, dri: "x" }); return "dri" in p; })(),
				g: [ mean(gen, F.driOf), mean(gen, F.phyOf) ], pos: [ "def", "mid", "fwd" ].map(ps => { const a = gen.filter(p => p.pos === ps); return `${ps} ${Math.round(mean(a, F.driOf))}/${Math.round(mean(a, F.phyOf))}`; }).join(", "), range: gen.every(p => [ F.driOf(p), F.phyOf(p) ].every(v => Number.isInteger(v) && v >= 30 && v <= 96)),
				attr: F.players.filter(p => p.team === 1 && p.attr).every(p => Number.isFinite(p.attr.dri) && Number.isFinite(p.attr.phy))
			};
		});
		console.log(`generated at 70, dribbling/physical by position: ${d.pos}`);
		check("an old save's player keeps his overall and nothing is written to him", d.o0 === d.o1 && !d.stored, JSON.stringify(d));
		check("defaults follow the player: a quick forward dribbles better, a centre-back is stronger", d.f[0] > d.c[0] + 10 && d.c[1] > d.f[1] + 5, JSON.stringify([ d.f, d.c ]));
		check("set values win; a bad one is dropped for the derived value", d.set[0] === 91 && d.set[1] === 33 && !d.bad);
		check("generated players: dribbling and physical in range, around a typical 60-82", d.range && d.g.every(v => v > 60 && v < 82), JSON.stringify(d.g));
		check("the men on the pitch carry dribbling and physical", d.attr);
		await ctx.close();
	}

	// The rule itself: how likely a tackle is to take the ball, and who rises higher.
	const rule = await (async () => { const { ctx, page } = await open(); const r = await page.evaluate(() => {
		const F = window.__ff, m = (dri, phy) => ({ attr: { pac: 70, sho: 70, pas: 70, def: 70, dri, phy } });
		return { hi: F.holdMul(m(92, 76), m(70, 76)), lo: F.holdMul(m(40, 76), m(70, 76)), strong: F.holdMul(m(70, 92), m(70, 50)), weak: F.holdMul(m(70, 50), m(70, 92)), typical: F.holdMul(m(70, 76), m(70, 76)), airS: F.phyD(m(70, 92)), airW: F.phyD(m(70, 50)) };
	}); await ctx.close(); return r; })();
	check("a high-dribbling carrier is much harder to dispossess than a low one, a typical one as before", rule.hi < rule.lo * 0.8 && rule.typical === 1, JSON.stringify(rule));

	check("high physical rises higher in the air and holds off a weaker tackler", rule.airS > 0 && rule.airW < 0 && rule.strong < rule.weak * 0.8, JSON.stringify(rule));
} finally {
	await browser.close(); server.stop();
}
process.exit(done() ? 1 : 0);
