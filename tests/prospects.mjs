// Run: node tests/prospects.mjs   (young prospects: the assistant's list in the Transfers tab, 18t-prospects.js)
import { launch, serve, tally, hostNoise } from "./_env.mjs";
// FF_SHOTS=<dir> also saves screenshots of the Prospects view and the assistant's tip there.
const shot = process.env.FF_SHOTS;
const server = serve(8860), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
await page.goto(URL); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 60000 });
const tab = name => page.evaluate(n => { const t = [ ...document.querySelectorAll("[role=tab]") ].find(x => x.textContent.trim().toLowerCase().startsWith(n)); t.click(); }, name);

// A market we know: three young men (one scouted, one not, one too old for the list) and plenty of money.
const seed = () => page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club;
	L.round = 0; c.budget = 6; c.scoutLeft = 2;
	while (c.bench.length > 10) { c.bench.pop(); }
	c.market = F.genMarket().slice(0, 6);
	const [ a, b, d ] = c.market;
	const fix = (pl, o, ovr, pot) => { Object.assign(pl, o); const k = ovr - F.ovrOf(pl); for (const s of [ "pac", "sho", "pas", "def" ]) { pl[s] += k; } pl.pot = pot; };
	fix(a, { name: "P. Scouted", age: 19, scouted: true, region: "home", from: "Ashby Town", ask: 1, bids: 0 }, 66, 84);
	fix(b, { name: "Q. Unseen", age: 18, region: "europe", from: "Ribera CF", ask: 0.8, bids: 0 }, 62, 83);
	delete b.scouted;
	fix(d, { name: "R. Veteran", age: 30, region: "home", from: "Caldermoor", ask: 0.5, bids: 0 }, 70, 71);
	for (const pl of c.market.slice(3)) { pl.age = 28; }
	c.bFinds = [];
	F.renderLeagueTest();
	return { aPot: a.pot, bPot: b.pot };
});
await seed();
await tab("transfers"); await page.waitForTimeout(200);
await page.evaluate(() => window.__ff.setMkTab("prospects"));
await page.waitForTimeout(200);

// Y1: the Prospects view.
const view = await page.evaluate(() => {
	const tabs = [ ...document.querySelectorAll("#mkTabs button") ].map(b => b.textContent);
	const rows = [ ...document.querySelectorAll("#winMarket li") ].map(li => li.textContent);
	return { tabs, rows };
});
check("the Transfers tab has a Prospects view next to For you", view.tabs[1] === "Prospects", view.tabs.join(", "));
check("it lists the young players and not the 30-year-old", view.rows.some(r => r.includes("P. Scouted")) && view.rows.some(r => r.includes("Q. Unseen")) && !view.rows.some(r => r.includes("R. Veteran")), view.rows.join(" | ").slice(0, 400));
const scouted = view.rows.find(r => r.includes("P. Scouted")) || "", unseen = view.rows.find(r => r.includes("Q. Unseen")) || "";
check("a scouted prospect shows his potential, recent change, price and a reason", /potential 84/.test(scouted) && /(\+\d+|no change) (this|last) season/.test(scouted) && /asking £/.test(scouted) && /Room to grow: about \+\d+; (improved \d+ points?|no change) (this|last) season\./.test(scouted), scouted);
check("an unscouted one shows '?' and a range for potential, never the hidden figure", /potential \? \(about \d+–\d+\)/.test(unseen) && !/potential 83\b/.test(unseen) && /by the estimate/.test(unseen) && /Scout/.test(unseen), unseen);
const rng = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, pl = c.market.find(p => p.name === "Q. Unseen"), pr = F.potRange(pl), rr = F.ratingRange(pl);
	return { pr, rr, pot: pl.pot, inside: pr[0] <= pl.pot && pl.pot <= pr[1], wider: pr[1] - pr[0] === Math.min(Math.round((rr[1] - rr[0]) * 1.5), 99 - rr[0]) && pr[1] <= 99 };
});
check("the potential range holds the truth and is half as wide again as the rating range", rng.inside && rng.wider, JSON.stringify(rng));
const order = await page.evaluate(() => window.__ff.prospectList().map(x => x.score));
check("the list is ranked best first", order.every((s, k) => k === 0 || order[k - 1] >= s), JSON.stringify(order));
// Reading the list throws no dice: the matches and the other clubs' business see the same random numbers.
const dice = await page.evaluate(() => { const F = window.__ff, r = Math.random; let n = 0; Math.random = () => { n++; return r(); }; try { F.prospectList(); F.yearGain(F.league.club.market[0]); F.setMkTab("prospects"); } finally { Math.random = r; } return n; });
check("the list uses no random numbers", dice === 0, `calls: ${dice}`);
const scoutAll = await page.evaluate(() => { const F = window.__ff, c = F.league.club, before = c.scoutLeft; const b = [ ...document.querySelectorAll("#mkActions button") ].find(x => x.textContent === "Scout the prospects"); b.click(); const q = c.market.find(p => p.name === "Q. Unseen"); return { used: before - c.scoutLeft, seen: !!q.scouted, row: [ ...document.querySelectorAll("#winMarket li") ].find(li => li.textContent.includes("Q. Unseen")).textContent }; });
check("Scout the prospects spends a report on the unseen one and then shows his potential", scoutAll.used === 1 && scoutAll.seen && /potential 83/.test(scoutAll.row), JSON.stringify(scoutAll).slice(0, 300));
await page.evaluate(() => { const q = window.__ff.league.club.market.find(p => p.name === "Q. Unseen"); delete q.scouted; window.__ff.league.club.scoutLeft = 2; window.__ff.setMkTab("prospects"); });
if (shot) { const box = await page.$("#mkTabs"); await box.scrollIntoViewIfNeeded(); await page.evaluate(() => document.getElementById("mkTabs").scrollIntoView({ block: "start" })); await page.screenshot({ path: `${shot}/prospects-view.png` }); }

// Y2: the assistant's tip, once a window (only with the assistant on: here on contracts, so it signs nobody itself).
await seed();
const offTip = await page.evaluate(() => { const F = window.__ff, L = F.league; F.setAssist("off"); L.prospectTip = null; F.setMkTab("all"); const box = document.getElementById("prospectTip"); return { tip: L.prospectTip, hidden: !box || box.hidden }; });
check("with the assistant off there is no tip", !offTip.tip && offTip.hidden, JSON.stringify(offTip));
await page.evaluate(() => window.__ff.setAssist("contracts"));
const tip1 = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club;
	L.prospectTip = null; c.market.find(p => p.name === "P. Scouted").ask = 50;   // too dear: the tip goes to the unseen one
	F.setMkTab("all");
	const box = document.getElementById("prospectTip");
	return { tip: L.prospectTip, hidden: box.hidden, text: box.textContent, btns: [ ...box.querySelectorAll("button") ].map(b => b.textContent), log: (c.log || []).slice(-1)[0] };
});
check("when the window opens the assistant names one young player, in plain words", !tip1.hidden && tip1.tip && tip1.tip.name === "Q. Unseen" && /There is an 18-year-old \w+ at Ribera CF, rated about \d+–\d+ (but improving fast|and still improving|with room to grow)\./.test(tip1.text) && /Asking price £/.test(tip1.text), JSON.stringify(tip1).slice(0, 400));
check("unscouted, he says so and offers to scout him first", /scout him first/.test(tip1.text) && tip1.btns.includes("Scout him first") && !/reach about 83/.test(tip1.text), tip1.text);
check("the tip goes in the club log once", /Assistant's tip: Q\. Unseen/.test(tip1.log || ""), tip1.log);
if (shot) { await page.evaluate(() => document.getElementById("prospectTip").scrollIntoView({ block: "center" })); await page.screenshot({ path: `${shot}/prospects-tip.png` }); }
const tip2 = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club, before = c.scoutLeft;
	[ ...document.querySelectorAll("#prospectTip button") ].find(b => b.textContent === "Scout him first").click();
	const box = document.getElementById("prospectTip");
	return { used: before - c.scoutLeft, text: box.textContent };
});
check("Scout him first spends one report and the tip then gives his real potential", tip2.used === 1 && /He could reach about 83\./.test(tip2.text), JSON.stringify(tip2));
const tip3 = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club, was = L.prospectTip.id;
	c.market.find(p => p.name === "P. Scouted").ask = 0.3;   // now a better buy: still the same tip this window
	F.renderLeagueTest();
	const same = L.prospectTip.id === was;
	L.round = 19; F.renderLeagueTest();   // January: a new window, a new tip
	const jan = L.prospectTip;
	L.round = 0;
	return { same, janKey: jan && jan.key, janName: jan && jan.name };
});
check("at most one tip a window; January brings a new one", tip3.same && /-jan$/.test(tip3.janKey || "") && !!tip3.janName, JSON.stringify(tip3));
const none = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club, out = {};
	L.prospectTip = null; const b0 = c.budget; c.budget = 0.05; F.renderLeagueTest();
	out.poor = { hidden: document.getElementById("prospectTip").hidden, none: !!(L.prospectTip && L.prospectTip.none) };
	c.budget = b0; L.prospectTip = null; const bench = c.bench.slice(); while (c.bench.length < 14) { c.bench.push({ ...bench[0], id: "x" + c.bench.length, name: "Filler " + c.bench.length }); }
	F.renderLeagueTest();
	out.full = { hidden: document.getElementById("prospectTip").hidden };
	c.bench = bench; L.prospectTip = null; F.renderLeagueTest();
	out.back = !document.getElementById("prospectTip").hidden;
	return out;
});
check("no tip when there is no money for any of them, or no room in the squad", none.poor.hidden && none.poor.none && none.full.hidden && none.back, JSON.stringify(none));
const tone = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, staff = c.staff = c.staff || {}, was = staff.assistant, out = {};
	const x = F.tipEntry(c, F.league.prospectTip);
	staff.assistant = { name: "Test Dealer", style: "dealer", lvl: 3, wage: 0.1 }; out.dealer = F.tipText(c, x);
	staff.assistant = { name: "Test Youth", style: "youth", lvl: 3, wage: 0.1 }; out.youth = F.tipText(c, x);
	staff.assistant = was; if (!was) { delete staff.assistant; }
	return out;
});
check("a Deal-Maker assistant thinks the price can come down; a Youth Developer is keener", /would take £/.test(tone.dealer) && /build the side around/.test(tone.youth), JSON.stringify(tone));

// Y3: sign him, sign and loan him out, sign him for the B-team; a little more for a young man coming on fast.
await seed();
const signs = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club, out = {};
	c.squad.forEach(p => { p.morale = 80; }); c.bench.forEach(p => { p.morale = 80; });
	for (const pl of c.market) { pl.scouted = true; }
	const bt = F.ensureBTeam ? F.ensureBTeam(c) : c.bTeam; while (bt.length > 6) { bt.pop(); }
	F.setMkTab("prospects");
	const click = (who, label) => { const li = [ ...document.querySelectorAll("#winMarket li") ].find(x => x.textContent.includes(who)); const b = li && [ ...li.querySelectorAll("button") ].find(x => x.textContent.startsWith(label)); if (!b) { return "no button"; } if (b.disabled) { return "disabled: " + b.title; } b.click(); return "ok"; };
	const b0 = c.budget;
	out.a = click("P. Scouted", "Sign £");
	out.onBench = c.bench.some(p => p.name === "P. Scouted"); out.paid = Math.round((b0 - c.budget) * 100) / 100;
	out.b = click("Q. Unseen", "Sign, loan out");
	out.loaned = (c.loanedOut || []).some(L2 => L2.pl.name === "Q. Unseen") && ![ ...c.squad, ...c.bench ].some(p => p.name === "Q. Unseen");
	out.note1 = document.getElementById("winNote").textContent.slice(0, 200);
	// a third young man, for the B-team
	const z = c.market.find(p => !/Scouted|Unseen|Veteran/.test(p.name)); Object.assign(z, { name: "S. Reserve", age: 18, ask: 0.3, bids: 0 }); z.pot = F.ovrOf(z) + 15;
	F.setMkTab("prospects");
	out.c = click("S. Reserve", "Sign for B-team");
	out.inB = c.bTeam.some(p => p.name === "S. Reserve") && !c.bench.some(p => p.name === "S. Reserve");
	out.note2 = document.getElementById("winNote").textContent.slice(0, 120);
	return out;
});
check("Sign joins the bench at the asking price", signs.a === "ok" && signs.onBench && signs.paid === 1, JSON.stringify(signs));
check("Sign and loan out signs him and sends him straight out on loan", signs.b === "ok" && signs.loaned && /loaned him straight out/.test(signs.note1), JSON.stringify(signs));
check("Sign for the B-team puts him in the reserves", signs.c === "ok" && signs.inB && /into your B-team/.test(signs.note2), JSON.stringify(signs));
await seed();
const tipBtns = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club;
	L.prospectTip = null; F.setMkTab("all");
	return [ ...document.querySelectorAll("#prospectTip button") ].map(b => b.textContent);
});
check("the tip has the same three ways to sign him", tipBtns.some(t => /^Sign him \(£/.test(t)) && tipBtns.includes("Sign and loan him out") && tipBtns.includes("Sign for the B-team"), tipBtns.join(", "));
const price = await page.evaluate(() => {
	const F = window.__ff, out = { fast: 0, slow: 0, old: 0, bad: [] };
	for (let k = 0; k < 40; k++) {
		for (const pl of F.genMarket()) {
			const pr = F.prospectPremium(pl);
			if (pl.age > 21) { if (pr !== 1) { out.bad.push("old " + pr); } out.old++; continue; }
			if (F.yearGain(pl) >= 4) { out.fast++; if (!(pr > 1 && pr <= 1.12)) { out.bad.push("fast " + pr); } } else { out.slow++; if (pr !== 1) { out.bad.push("slow " + pr); } }
		}
	}
	return out;
});
check("a young man coming on fast is priced up to 12% higher; nobody else is", price.fast > 0 && price.bad.length === 0, JSON.stringify(price).slice(0, 300));
// Y4: Sign the best prospect for me: known players only, and the wage reserve kept.
await seed();
const buy = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club, out = {};
	c.squad.forEach(p => { p.morale = 80; }); c.bench.forEach(p => { p.morale = 80; });
	F.setMkTab("prospects");
	const press = () => [ ...document.querySelectorAll("#mkActions button") ].find(b => b.textContent === "Sign the best prospect for me").click();
	c.budget = 1.2;   // P. Scouted costs 1: that would leave less than the reserve
	press(); out.reserve = { signed: c.bench.some(p => p.name === "P. Scouted"), note: document.getElementById("winNote").textContent.slice(0, 120) };
	c.budget = 3; press();
	out.known = { got: c.bench.some(p => p.name === "P. Scouted"), unseen: c.bench.some(p => p.name === "Q. Unseen"), budget: c.budget };
	return out;
});
check("it keeps the wage reserve: with too little money it signs nobody and says why", !buy.reserve.signed && /money we keep back for wages/.test(buy.reserve.note), JSON.stringify(buy));
check("it signs the best young player it knows for sure, not the unscouted one", buy.known.got && !buy.known.unseen && Math.abs(buy.known.budget - 2) < 0.01, JSON.stringify(buy));

if (shot) {
	await seed();
	await page.evaluate(() => { const F = window.__ff; F.league.prospectTip = null; F.setMkTab("prospects"); document.getElementById("prospectTip").scrollIntoView({ block: "start" }); });
	await page.screenshot({ path: `${shot}/prospects-sign.png` });
}

check("prospects: no console errors", errs.length === 0, errs.join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
