// Run: node tests/matchlen.mjs   (the match length setting, 2 to 20 minutes; 08-dom, 31-flow, 35, 50, 51)
// FF_SHOTS=<dir> also saves screenshots of the setting (Settings tab and pause card).
import { launch, serve, tally, hostNoise, kickedOff } from "./_env.mjs";
const shot = process.env.FF_SHOTS;
const server = serve(8962), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
const ready = async () => { await page.waitForSelector("#ovButton"); await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 }); };
await page.goto(URL); await ready();

// T1: the choices, the default, and the choice kept across a reload.
const first = await page.evaluate(() => { const s = document.getElementById("length"); return { opts: [ ...s.options ].map(o => `${o.value}:${o.text}`), value: s.value, len: window.__ff.matchLen }; });
check("the seven choices, 2 to 20 minutes", first.opts.join("|") === "120:2 minutes|180:3 minutes|300:5 minutes|420:7 minutes|600:10 minutes|900:15 minutes|1200:20 minutes", first.opts.join("|"));
check("the default is Normal, 5 minutes", first.value === "300" && first.len === 300, JSON.stringify(first));
const setLen = v => page.evaluate(x => { const s = document.getElementById("length"); s.value = x; s.dispatchEvent(new Event("change")); }, v);
await setLen("420");
await page.reload(); await ready();
const kept = await page.evaluate(() => ({ value: document.getElementById("length").value, len: window.__ff.matchLen }));
check("the choice is kept across a reload", kept.value === "420" && kept.len === 420, JSON.stringify(kept));
// A length kept from the old list (2 to 20 minutes) goes to the nearest of the three.
await page.evaluate(() => localStorage.setItem("ff-len", "1200"));
await page.reload(); await ready();
check("a saved 20-minute choice is kept", await page.evaluate(() => document.getElementById("length").value) === "1200");

if (shot) {
	await page.evaluate(() => { document.getElementById("tab-settings").click(); });
	await page.waitForTimeout(400);
	const f = await page.$("label[for=length]");
	await f.scrollIntoViewIfNeeded();
	await page.screenshot({ path: `${shot}/len-settings.png` });
}

// Start a match with the clock held; the computer plays both sides.
async function kickOff (len) {
	await setLen(String(len));
	await page.evaluate(() => { window.__ff.hold = false; window.__ff.rematchTest(); });
	await page.click("#ovButton");
	await kickedOff(page);
	await page.evaluate(() => { const F = window.__ff; F.hold = true; F.autoPilot = true; });
}

// T2: a 3 and a 7 minute match, stepped to half time and full time.
const runs = {};
for (const len of [ 180, 420 ]) {
	await kickOff(len);
	const r = await page.evaluate(() => {
		const F = window.__ff, L = F.matchLen, minute = () => 90 * (1 - F.timeLeft / L);
		const states = [ F.state ], starters = new Set(F.players.map(p => `${p.team}-${p.name}`));
		let steps = 0, halfMin = null, zeroAt = null, goalSteps = 0;
		while (steps < 80000 && F.state !== "full") {
			if (F.state === "half") {
				if (halfMin === null) { halfMin = minute(); }
				document.getElementById("ovButton").click();
			}
			F.step(1); steps++;
			const st = F.state === "goal" ? "play" : F.state;
			if (st !== states[states.length - 1]) { states.push(st); }
			if (zeroAt === null && F.timeLeft <= 0) { zeroAt = steps; }
			if (zeroAt !== null && F.state === "goal") { goalSteps++; }
		}
		// Outfield men who played the whole match (a substitute comes on fresh).
		const sta = F.players.filter(p => p.role !== "gk" && starters.has(`${p.team}-${p.name}`)).map(p => F.staOf(p));
		return {
			len: L, states, steps, halfMin, fullMin: minute(),
			// Added time as match minutes: the steps after the clock reached 0 (less goal celebrations), back into minutes.
			added: zeroAt === null ? -1 : (steps - zeroAt - goalSteps) / 60 * 90 / L,
			sta: sta.reduce((a, b) => a + b, 0) / Math.max(1, sta.length), score: F.score.slice()
		};
	});
	runs[len] = r;
	console.log(`  ${len} s: ${r.steps} steps, half at ${r.halfMin}', full at ${r.fullMin}' + about ${r.added.toFixed(1)}, score ${r.score.join("-")}, stamina ${r.sta.toFixed(3)}`);
	check(`${len / 60} min: the match keeps its length`, r.len === len, String(r.len));
	check(`${len / 60} min: half time at 45'`, Math.abs(r.halfMin - 45) < 0.5, String(r.halfMin));
	check(`${len / 60} min: full time at 90' plus added time`, Math.abs(r.fullMin - 90) < 0.01 && r.added >= 0 && r.added < 15, `${r.fullMin} +${r.added}`);
	check(`${len / 60} min: play, half time, play, full time`, r.states.join(">") === "play>half>play>full", r.states.join(">"));
}
check("stamina at full time is about the same after 3 and 7 minutes", Math.abs(runs[180].sta - runs[420].sta) < 0.12, `${runs[180].sta.toFixed(3)} vs ${runs[420].sta.toFixed(3)}`);

// T3: the pause card offers the setting; changed mid-match it is for the next match only.
await kickOff(420);
const mid = await page.evaluate(() => {
	const F = window.__ff;
	F.step(600);
	document.getElementById("pauseBtn").click();
	const b = () => [ ...document.querySelectorAll("#ovQuick button") ].find(x => /^Match length/.test(x.textContent));
	const more = document.querySelector("#ovQuick .quick-more"); if (more && more.getAttribute("aria-expanded") !== "true") { more.click(); }
	const before = b() && b().textContent;
	b().click();   // 7 -> 10 minutes
	return { before, after: b().textContent, len: F.matchLen, value: document.getElementById("length").value, note: !document.getElementById("nextNote").hidden, state: F.state };
});
check("the pause card has the match length", mid.before === "Match length: 7 minutes", String(mid.before));
check("changed mid-match: the card says it is for the next match", mid.after === "Match length: 10 minutes from next match", mid.after);
check("changed mid-match: this match keeps its length", mid.len === 420 && mid.value === "600" && mid.note && (mid.state === "paused" || mid.state === "goal"), JSON.stringify(mid));
if (shot) {
	await page.evaluate(() => { window.__ff.hold = false; });
	await page.waitForTimeout(500);
	await page.screenshot({ path: `${shot}/len-pause.png` });
	await page.evaluate(() => { window.__ff.hold = true; });
}

// T4: a refresh mid-match brings the match back with its own length, not the setting's.
const saved = await page.evaluate(() => { const F = window.__ff; F.timeLeft = 300; F.saveLive(); return JSON.parse(localStorage.getItem("ff-live") || "null"); });
check("the saved match keeps its length", saved && saved.len === 420, JSON.stringify(saved && { len: saved.len, t: saved.timeLeft }));
await page.reload(); await ready();
const back = await page.evaluate(() => ({ len: window.__ff.matchLen, t: window.__ff.timeLeft, state: window.__ff.state, value: document.getElementById("length").value, clock: document.getElementById("clock").textContent }));
check("after a refresh the match has its own 7 minutes and its clock", back.len === 420 && Math.abs(back.t - 300) < 0.01 && back.clock === "05:00" && back.state === "paused" && back.value === "600", JSON.stringify(back));
// It plays on to full time with that length.
const rest = await page.evaluate(() => {
	const F = window.__ff; F.hold = true; F.autoPilot = true; document.getElementById("ovButton").click();
	let steps = 0;
	while (steps < 60000 && F.state !== "full") { if (F.state === "half") { document.getElementById("ovButton").click(); } F.step(1); steps++; }
	return { state: F.state, len: F.matchLen, steps };
});
check("the restored match plays on to full time", rest.state === "full" && rest.len === 420, JSON.stringify(rest));
// And the next match takes the new setting.
await page.evaluate(() => window.__ff.rematchTest());
check("the next match takes the new length", await page.evaluate(() => window.__ff.matchLen) === 600);

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
