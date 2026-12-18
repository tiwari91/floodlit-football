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
	return { pr, rr, pot: pl.pot, inside: pr[0] <= pl.pot && pl.pot <= pr[1], wider: pr[1] - pr[0] === Math.min((rr[1] - rr[0]) * 2, 99 - rr[0]) && pr[1] <= 99 };
});
check("the potential range holds the truth and is twice as wide as the rating range", rng.inside && rng.wider, JSON.stringify(rng));
const order = await page.evaluate(() => window.__ff.prospectList().map(x => x.score));
check("the list is ranked best first", order.every((s, k) => k === 0 || order[k - 1] >= s), JSON.stringify(order));
// Reading the list throws no dice: the matches and the other clubs' business see the same random numbers.
const dice = await page.evaluate(() => { const F = window.__ff, r = Math.random; let n = 0; Math.random = () => { n++; return r(); }; try { F.prospectList(); F.yearGain(F.league.club.market[0]); F.setMkTab("prospects"); } finally { Math.random = r; } return n; });
check("the list uses no random numbers", dice === 0, `calls: ${dice}`);
const scoutAll = await page.evaluate(() => { const F = window.__ff, c = F.league.club, before = c.scoutLeft; const b = [ ...document.querySelectorAll("#mkActions button") ].find(x => x.textContent === "Scout the prospects"); b.click(); const q = c.market.find(p => p.name === "Q. Unseen"); return { used: before - c.scoutLeft, seen: !!q.scouted, row: [ ...document.querySelectorAll("#winMarket li") ].find(li => li.textContent.includes("Q. Unseen")).textContent }; });
check("Scout the prospects spends a report on the unseen one and then shows his potential", scoutAll.used === 1 && scoutAll.seen && /potential 83/.test(scoutAll.row), JSON.stringify(scoutAll).slice(0, 300));
await page.evaluate(() => { const q = window.__ff.league.club.market.find(p => p.name === "Q. Unseen"); delete q.scouted; window.__ff.league.club.scoutLeft = 2; window.__ff.setMkTab("prospects"); });
if (shot) { const box = await page.$("#mkTabs"); await box.scrollIntoViewIfNeeded(); await page.evaluate(() => document.getElementById("mkTabs").scrollIntoView({ block: "start" })); await page.screenshot({ path: `${shot}/prospects-view.png` }); }

check("prospects: no console errors", errs.length === 0, errs.join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
