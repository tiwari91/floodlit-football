// Run: node tests/matchrecord.mjs   (the match record: kept at full time on your club, shown on the Club tab)
// FF_SHOTS=<dir> also saves a picture of the Club tab's card.
import { launch, serve, tally, hostNoise, showTab } from "./_env.mjs";
const server = serve(8812), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const SHOTS = process.env.FF_SHOTS || "";
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
const ready = () => page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ff.recordSummary, null, { timeout: 90000 });
const card = () => page.evaluate(() => { const h = document.getElementById("clubRecord"); return { text: h.textContent, rows: h.querySelectorAll("tbody tr").length, chips: h.querySelectorAll(".form i").length, shown: h.getClientRects().length > 0 }; });
try {
	await page.goto(URL); await ready();

	// The sums, on a hand-made list: two full matches and one simulated (results only).
	const sums = await page.evaluate(() => {
		const F = window.__ff;
		const a = F.recordOf({ season: 1, round: 0, opp: "A", home: true, score: [ 2, 1 ], poss: 60, us: { shots: 10, completed: 80, passes: 100, tackles: 2, aiTackles: 1, fouls: 4, cards: 1 }, them: { shots: 4, completed: 50, passes: 70, tackles: 6, fouls: 8, cards: 0 }, scorers: [ "X 2" ] });
		const b = F.recordOf({ season: 1, round: 1, opp: "B", home: false, score: [ 0, 0 ], poss: 40, us: { shots: 6, completed: 40, passes: 60, tackles: 1, fouls: 2, cards: 0 }, them: { shots: 8, completed: 90, passes: 100, tackles: 4, fouls: 3, cards: 2 } });
		const c = F.recordOf({ season: 1, round: 2, opp: "C", home: true, score: [ 1, 3 ], sim: true });
		const s = F.recordSummary([ a, b, c ]);
		const notes = F.recordNotes(F.recordSummary([ a, b, b ]));
		return { a, c, s, notes, none: F.recordNotes(s) };
	});
	const s = sums.s;
	check("an entry keeps the score, both sides' stats and the scorers", sums.a.g.join() === "2,1" && sums.a.p === 60 && sums.a.st[0].join() === "10,80,100,3,4,1" && sums.a.st[1].join() === "4,50,70,6,8,0" && sums.a.sc[0] === "X 2" && !sums.a.sim, JSON.stringify(sums.a));
	check("a simulated entry keeps the score only", sums.c.sim === 1 && !sums.c.st && sums.c.p === undefined, JSON.stringify(sums.c));
	check("results count every match", s.n === 3 && s.w === 1 && s.d === 1 && s.l === 1 && s.gf === 3 && s.ga === 4 && s.form.join("") === "WDL", JSON.stringify(s));
	check("averages come from the full matches only", s.played === 2 && s.poss === 50 && s.passAcc === 75 && s.oppPassAcc === 82 && s.shotsFor === 8 && s.shotsAgainst === 6 && s.tacklesFor === 2 && s.tacklesAgainst === 5 && s.foulsFor === 3, JSON.stringify(s));
	check("with fewer than three full matches nothing is said; with three a plain note", sums.none.length === 0 && sums.notes.length >= 1 && sums.notes.length <= 2 && /tackles/.test(sums.notes[0]), JSON.stringify(sums.notes));

	const cap = await page.evaluate(() => { const F = window.__ff, list = []; for (let i = 0; i < F.MREC_MAX + 5; i++) { F.pushRecord(list, { s: 1, r: i, g: [ 0, 0 ] }); } return { n: list.length, first: list[0].r, last: list[list.length - 1].r, max: F.MREC_MAX }; });
	check("the list keeps only the newest matches", cap.n === cap.max && cap.first === 5 && cap.last === cap.max + 4, JSON.stringify(cap));

	// An old save (no record on the club) loads and shows the empty card.
	await page.evaluate(() => { const F = window.__ff; delete F.league.club.mrec; F.saveLeague(); });
	await page.reload(); await ready();
	await showTab(page, "club");
	const empty = await card();
	check("an old save loads and the Club tab says nothing is recorded yet", empty.shown && /No matches recorded yet\. Your matches are recorded from now on\./.test(empty.text) && empty.rows === 0, JSON.stringify(empty));

	// A real league match, played to full time on autopilot (stepped, not waited out).
	await page.click("#ovButton");
	await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 90000 });
	const played = await page.evaluate(() => {
		const F = window.__ff, round = F.league.round; F.autoPilot = true;
		for (let i = 0; i < 60000 && F.state !== "full"; i++) {
			if (F.state === "half") { document.getElementById("ovButton").click(); }
			F.step(1);
		}
		F.autoPilot = false;
		const list = F.league.club.mrec || [];
		return { state: F.state, round, n: list.length, r: list[list.length - 1], season: F.league.season };
	});
	const r = played.r || {};
	const sane = r.st && r.p >= 0 && r.p <= 100 && r.st.every(x => x.length === 6 && x.every(v => Number.isInteger(v) && v >= 0) && x[1] <= x[2]) && r.st[0][2] > 10;
	check("full time stores one entry for the match", played.state === "full" && played.n === 1 && r.s === played.season && r.r === played.round && typeof r.o === "string" && r.o.length > 0, JSON.stringify(played));
	check("its numbers are sane (possession 0-100, passes completed no more than tried)", !!sane && !r.sim, JSON.stringify(r));
	await showTab(page, "club");
	const one = await card();
	check("the Club tab shows it: one row, one form chip, the averages", one.rows === 1 && one.chips === 1 && /Possession/.test(one.text) && one.text.includes(r.o), JSON.stringify(one));

	// Two simulated matches: the score is kept, the averages still come from the played one.
	const sim = await page.evaluate(() => {
		const F = window.__ff;
		for (let k = 0; k < 2; k++) { F.newMatchTest(); F.simulateMine(); }
		const list = F.league.club.mrec;
		return { n: list.length, sims: list.filter(x => x.sim).length, played: F.recordSummary(list).played };
	});
	check("simulated matches are recorded too (score only)", sim.n === 3 && sim.sims === 2 && sim.played === 1, JSON.stringify(sim));

	// The record survives a reload.
	await page.reload(); await ready();
	const back = await page.evaluate(() => { const l = window.__ff.league.club.mrec || []; return { n: l.length, first: l[0] && l[0].g }; });
	await showTab(page, "club");
	const after = await card();
	check("the record is still there after a reload", back.n === 3 && back.first && back.first.join() === r.g.join() && after.rows === 3 && after.chips === 3, JSON.stringify({ back, after }));
	// Cup ties are played off screen: the score only, a cup label, and a tie settled on penalties counts as won or lost.
	const cup = await page.evaluate(() => {
		const F = window.__ff, opp = F.league.members.find(id => id !== 0);
		const away = F.keepCupRecord({ h: opp, a: 0, hg: 1, ag: 1, pens: [ 3, 4 ], win: 0 }, "League Cup, quarter-final");
		const home = F.keepCupRecord({ h: 0, a: opp, hg: 0, ag: 2, pens: null, win: opp }, "League Cup, semi-final");
		const none = F.keepCupRecord({ h: opp, a: opp + 1, hg: 1, ag: 0, pens: null, win: opp }, "League Cup, final");
		F.renderMatchRecord();
		return { away, home, none, n: F.league.club.mrec.length, form: F.recordSummary(F.league.club.mrec).form.join(""), text: document.getElementById("clubRecord").textContent };
	});
	check("a cup tie of yours is kept with the score only, a penalty win counts as a win", cup.n === 5 && cup.away.cup === 1 && cup.away.sim === 1 && !cup.away.st && cup.away.g.join() === "1,1" && cup.away.x === "W" && cup.away.h === 0 && cup.home.g.join() === "0,2" && !cup.home.x && cup.none === null && cup.form.endsWith("WL"), JSON.stringify(cup));
	check("the Club tab names the cup and the penalties", /League Cup, quarter-final/.test(cup.text) && /W 1–1 \(pens\)/.test(cup.text), cup.text.slice(0, 400));
	// A real cup run: every cup night you play in adds one entry, with the cup's name.
	const run = await page.evaluate(() => {
		const F = window.__ff, lg = F.league, n0 = lg.club.mrec.length;
		lg.cup = null; lg.round = 0;
		for (const r of F.CUP_NIGHTS) { lg.round = r; F.cupNight(); }
		const mine = lg.cup.rounds.filter(x => x.ties.some(t => t.h === 0 || t.a === 0)).length, added = lg.club.mrec.slice(n0);
		return { mine, added: added.length, cups: added.filter(x => x.cup && x.sim && /^League Cup|Cup/.test(x.c)).length };
	});
	check("each cup night you play in adds one entry", run.mine >= 1 && run.added === run.mine && run.cups === run.mine, JSON.stringify(run));
	if (SHOTS) { await page.locator("#clubRecord").screenshot({ path: `${SHOTS}/record-club.png` }); }
	check("no page errors", errs.length === 0, errs.join(" | "));
} catch (e) {
	check("the run finished", false, e.stack);
}
await browser.close();
process.exit(done() ? 1 : 0);
