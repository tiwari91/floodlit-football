// Run: node tests/youthux.mjs   (the Club tab's youth area: plain labels that say where a player goes,
// and "Move all to first team" asks before it releases anyone)
// FF_SHOTS=<file.png> also saves a picture of the youth area at desktop width.
import { launch, serve, tally, hostNoise, showTab } from "./_env.mjs";
const server = serve(8813), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const SHOT = process.env.FF_SHOTS || "";
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
const texts = sel => page.evaluate(s => [ ...document.querySelectorAll(s) ].map(b => b.textContent.trim()), sel);
try {
	await page.goto(URL);
	await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	// A known starting point: a few academy youngsters, a B-team, room on the bench.
	await page.evaluate(() => {
		const F = window.__ff, c = F.league.club;
		c.academy = []; F.youthIntake(c); while (c.academy.length < 4) { F.scoutYouth(); }
		while (c.bench.length > 7) { c.bench.pop(); }
		F.ensureBTeam(c); F.renderLeague();
	});
	await showTab(page, "club");

	const ladder = await page.evaluate(() => (document.querySelector("#lgAcademy .youth-ladder") || {}).textContent || "");
	check("the youth area starts by saying how young players move up (both groups go to the first team)", /Academy \(16.19\).*First team/.test(ladder) && /B-Team \(Under-21s\).*First team/.test(ladder), ladder);
	const acad = await texts("#lgAcademy .academy li .acts button");
	check("academy rows say where the player goes: Train, To first team, Release (no Promote, no To XI)", acad.includes("To first team") && acad.includes("Release") && acad.some(t => /^Train/.test(t)) && !acad.some(t => /Promote|To XI/.test(t)), JSON.stringify(acad.slice(0, 4)));
	const focus = await page.evaluate(() => { const s = document.querySelector("#lgAcademy .academy select"); return s ? { label: s.closest("label") && s.closest("label").textContent.replace(/Balanced|Pace|Shooting|Passing|Defence/g, "").trim(), aria: s.getAttribute("aria-label") } : null; });
	check("the training focus has a visible label and a spoken name", !!focus && focus.label === "Training" && /^Training focus for /.test(focus.aria), JSON.stringify(focus));
	const bulk = await page.evaluate(() => { const b = document.getElementById("acadAll"); return b ? { text: b.textContent, primary: b.classList.contains("primary") } : null; });
	check("the bulk button is quiet and says where they go", !!bulk && /^Move all to first team \(\d+\)$/.test(bulk.text) && !bulk.primary, JSON.stringify(bulk));
	const bt = await texts("#lgAcademy .lg-bteam .mp-list li button");
	check("B-team rows use the same words: Call up for next match, To first team", bt.includes("Call up for next match") && bt.includes("To first team") && !bt.some(t => /Promote|1 match/.test(t)), JSON.stringify(bt.slice(0, 2)));
	const rows = await page.evaluate(() => [ ...document.querySelectorAll("#lgAcademy .academy li") ].map(li => { const a = li.querySelector(".acts").getBoundingClientRect(), w = li.querySelector(".who").getBoundingClientRect(), n = li.querySelector(".who b").getBoundingClientRect(); return { one: a.height < 34 && n.height < 26, under: a.top >= w.bottom - 1, x: Math.round(a.left), nx: Math.round(w.left) }; }));
	check("each academy row: name on one line, buttons on one line under it, every row lined up", rows.length >= 4 && rows.every(r => r.one && r.under && r.x === rows[0].x && r.nx === r.x), JSON.stringify(rows));

	if (SHOT) {
		await page.setViewportSize({ width: 1440, height: 2400 });
		await page.evaluate(() => { const h = document.getElementById("lgAcademy"); window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 80); });
		const box = await page.evaluate(() => { const h = document.getElementById("lgAcademy"), r = h.getBoundingClientRect(), b = h.querySelector(".lg-bteam").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: b.bottom - r.top }; });
		await page.screenshot({ path: SHOT, clip: box });
		await page.setViewportSize({ width: 1440, height: 900 });
	}

	// Room for everyone: one click moves them all, no question.
	const easy = await page.evaluate(() => {
		const F = window.__ff, c = F.league.club, n = c.academy.length, b0 = c.bench.length;
		document.getElementById("acadAll").click();
		return { n, moved: c.bench.length - b0, left: c.academy.length, asked: !!document.querySelector("#lgAcademy .acad-bulk-ask") };
	});
	check("with room for all, Move all moves them straight away", easy.moved === easy.n && easy.left === 0 && !easy.asked, JSON.stringify(easy));

	// A nearly full squad: the click asks first, names who would leave, and Cancel changes nothing.
	const ask = await page.evaluate(() => {
		const F = window.__ff, c = F.league.club;
		while (c.bench.length < 13) { c.bench.push({ ...c.bench[0], name: `Filler ${c.bench.length}` }); }
		while (c.bench.length > 13) { c.bench.pop(); }
		c.academy = []; F.youthIntake(c); while (c.academy.length < 4) { F.scoutYouth(); }
		F.renderLeague();
		const names = [ ...c.bench ].map(p => p.name), n = c.academy.length;
		document.getElementById("acadAll").click();
		const box = document.querySelector("#lgAcademy .acad-bulk-ask");
		const same = c.bench.length === 13 && c.academy.length === n;
		const text = box ? box.textContent : "", btns = box ? [ ...box.querySelectorAll("button") ].map(b => b.textContent) : [];
		const named = names.filter(x => text.includes(x)).length;
		[ ...box.querySelectorAll("button") ].find(b => b.textContent === "Cancel").click();
		return { same, text, btns, named, after: c.bench.length === 13 && c.academy.length === n && !document.querySelector("#lgAcademy .acad-bulk-ask") };
	});
	check("with too little room, Move all asks first and names the players who would be released", ask.same && /Only 1 of \d fit/.test(ask.text) && /would be released/.test(ask.text) && ask.named >= 1 && ask.btns.some(t => /^Move \d, release \d$/.test(t)) && ask.btns.includes("Move only 1") && ask.btns.includes("Cancel"), JSON.stringify(ask));
	check("Cancel leaves the squad and the academy as they were", ask.after, JSON.stringify(ask));
	const yes = await page.evaluate(() => {
		const F = window.__ff, c = F.league.club, n = c.academy.length, budget = c.budget;
		document.getElementById("acadAll").click();
		const btn = [ ...document.querySelectorAll("#lgAcademy .acad-bulk-ask button") ].find(b => /^Move \d, release/.test(b.textContent));
		btn.click();
		return { n, left: c.academy.length, bench: c.bench.length, paid: c.budget < budget, note: F.lastDeal };
	});
	check("saying yes moves them all up and releases the named players, staying within the squad limit", yes.left === 0 && yes.bench === 14 && yes.paid && /releasing/.test(yes.note), JSON.stringify(yes));

	check("no console errors", errs.length === 0, errs.join(" | "));
} catch (e) {
	check("the run finished", false, e.stack);
}
await browser.close();
process.exit(done() ? 1 : 0);
