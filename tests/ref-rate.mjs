// Run: node tests/ref-rate.mjs [matches]   (not part of run.mjs: plays whole friendlies on the real engine, both sides on
// autopilot, and counts fouls, cards and goals; REF=1 lets the referee play advantage, give a word and be crowded (42b),
// REF=0 (the default) is the match as it was. Compare the two to see what the referee changes. PL=1 lets the
// players waste time late on and dive (45e, plLive); PL=0 (the default) leaves them out.)
import { launch, serve } from "./_env.mjs";
const N = Number(process.argv[2] || 20), REF = process.env.REF === "1", PL = process.env.PL === "1";
const server = serve(8889), URL = server.url;
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage();
const open = async () => {
	await page.waitForSelector("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.league, null, { timeout: 60000 });
	await page.evaluate(() => { const b = document.getElementById("modeFriendly"); if (b) { b.click(); } });
	await page.waitForTimeout(500);
};
await page.goto(URL); await open();
const per = [];
const t0 = Date.now();
let fails = 0;
for (let m = 0; m < N; m++) {
	try {
		await page.evaluate(([ ref, pl ]) => { window.__ff.refLive = ref; if ("plLive" in window.__ff) { window.__ff.plLive = pl; } document.getElementById("ovButton").click(); }, [ REF, PL ]);
		await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 20000 });
	} catch (e) {   // an overlay in the way now and then: start again
		if (++fails > 20) { break; }
		m--; await page.reload(); await open(); continue;
	}
	const r = await page.evaluate(() => {
		const F = window.__ff; F.autoPilot = true;
		for (let k = 0; k < 400000 && F.state !== "full"; k++) {
			if (F.state === "half" || F.state === "paused") { document.getElementById("ovButton").click(); }
			F.step(1);
		}
		const L = F.matchLog;
		return { y: L.filter(e => e.kind === "yellow").length, r: L.filter(e => e.kind === "red").length, fouls: (F.stats.fouls || 0) + (F.oppStats.fouls || 0), goals: F.score[0] + F.score[1], sc: F.score.join("-"), late: L.filter(e => e.kind === "goal" && e.min >= 80).length, pens: L.filter(e => e.kind === "pen").length, ref: F.refStats ? { ...F.refStats } : null, pl: F.pl5 ? JSON.parse(JSON.stringify(F.pl5)) : null };
	});
	per.push(r);
	if (process.env.FF_VERBOSE) { console.log(m, JSON.stringify(r), `${Math.round((Date.now() - t0) / 1000)} s`); }
	await page.evaluate(() => { const b = document.getElementById("ovButton"); if (b) { b.click(); } });
	await page.waitForTimeout(300);
}
const n = per.length, sum = k => per.reduce((t, r) => t + r[k], 0), f = v => +(v / n).toFixed(2);
console.log(JSON.stringify({ REF, PL, matches: n, secs: Math.round((Date.now() - t0) / 1000), perMatch: { fouls: f(sum("fouls")), cards: f(sum("y") + sum("r")), yellows: f(sum("y")), reds: f(sum("r")), goals: f(sum("goals")), lateGoals: f(sum("late")), pens: f(sum("pens")) }, referee: n ? per[n - 1].ref : null, players: n && per[n - 1].pl ? (({ celeb, ...o }) => o)(per[n - 1].pl) : null }));   // (refStats count over the whole run)
await browser.close(); server.stop();
