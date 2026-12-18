// Run: node tests/coachtips.mjs   (the assistant's half-time tips on the half-time card, 34a-coach-tips.js)
import { launch, serve, tally, hostNoise, kickedOff } from "./_env.mjs";
// FF_SHOTS=<dir> also saves a screenshot of the half-time card with the tips.
const shot = process.env.FF_SHOTS;
const server = serve(8877), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
await page.goto(URL); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ff.coachTips, null, { timeout: 60000 });

// T1: the pure function, on hand-made first halves.
const pure = await page.evaluate(() => {
	const F = window.__ff;
	const even = { tackles: 4, oppTackles: 4, passes: 40, completed: 34, oppPasses: 40, oppCompleted: 33, shots: 4, oppShots: 4, poss: 50, goals: 0, oppGoals: 0 };
	const h = o => ({ ...even, ...o });
	return {
		even: F.coachTips(even),
		noTackles: F.coachTips(h({ tackles: 0, oppTackles: 5 }), { tackleKey: "A", passKey: "S" }),
		oneTackle: F.coachTips(h({ tackles: 1, oppTackles: 1 })),
		worst: F.coachTips(h({ tackles: 0, oppTackles: 6, completed: 20, oppShots: 9, shots: 1, poss: 30, goals: 0, oppGoals: 2 }), { tackleKey: "X / □" }),
		passing: F.coachTips(h({ completed: 26 }), { passKey: "Pass" }),
		passGap: F.coachTips(h({ completed: 31, oppCompleted: 38 })),
		fewPasses: F.coachTips(h({ passes: 3, completed: 1, oppPasses: 3, oppCompleted: 1 })),
		pinned: F.coachTips(h({ oppShots: 8, shots: 2 })),
		lowPoss: F.coachTips(h({ poss: 38 })),
		behind: F.coachTips(h({ goals: 0, oppGoals: 1 })),
		ahead: F.coachTips(h({ goals: 2, oppGoals: 0 })),
		tired: F.coachTips(h({ goals: 1, oppGoals: 0 }), { tired: [ "J. Smith", "K. Lee" ] })
	};
});
check("an even half: one encouraging line", pure.even.length === 1 && pure.even[0] === "Good half. Keep doing the same.", JSON.stringify(pure.even));
check("no tackles won (and fewer than theirs): the tackle tip, with the key", pure.noTackles[0] === "We've won 0 tackles. Close their man down sooner (hold A) instead of waiting.", JSON.stringify(pure.noTackles));
check("one tackle each is not a problem", pure.oneTackle.length === 1 && /^Good half/.test(pure.oneTackle[0]), JSON.stringify(pure.oneTackle));
check("a bad half: at most two tips, the tackle tip first, the key as the game shows it", pure.worst.length === 2 && pure.worst[0] === "We've won 0 tackles. Close their man down sooner (hold X / □) instead of waiting." && /^We keep giving the ball away \(50% of our passes found a man\)/.test(pure.worst[1]), JSON.stringify(pure.worst));
check("passing below 75%: the simple pass", pure.passing.length === 1 && pure.passing[0] === "We keep giving the ball away (65% of our passes found a man). Play the simple pass (Pass) to the nearest man.", JSON.stringify(pure.passing));
check("passing well below theirs: the simple pass too", /simple pass \(S\)/.test(pure.passGap[0] || ""), JSON.stringify(pure.passGap));
check("too few passes to judge: no passing tip", !pure.fewPasses.some(t => /giving the ball away/.test(t)), JSON.stringify(pure.fewPasses));
check("they had many more shots: tighten up", pure.pinned[0] === "They're getting too much of the ball near our goal. Try a Deep line, or set the Tactic to Defensive, and stay tight.", JSON.stringify(pure.pinned));
check("little of the ball: tighten up", /Deep line/.test(pure.lowPoss[0] || ""), JSON.stringify(pure.lowPoss));
check("behind: attack", pure.behind.length === 1 && pure.behind[0] === "We're behind. Set the Tactic to Attacking and get more men forward.", JSON.stringify(pure.behind));
check("ahead: keep the ball", pure.ahead.length === 1 && pure.ahead[0] === "We're ahead. Keep the ball, keep a Normal line, and give them nothing.", JSON.stringify(pure.ahead));
check("a man out on his feet comes before keeping the lead", pure.tired.length === 2 && pure.tired[0] === "J. Smith is out on his feet. Bring on fresh legs (Substitutions)." && /^We're ahead/.test(pure.tired[1]), JSON.stringify(pure.tired));

// T2: the real half-time card, with the assistant on and then off.
async function toHalf (mode) {
	await page.evaluate(m => { const F = window.__ff; F.setAssist(m); F.rematchTest(); }, mode);
	await page.click("#ovButton");
	await kickedOff(page);
	return page.evaluate(() => {
		const F = window.__ff, s = F.stats, o = F.oppStats;
		Object.assign(s, { tackles: 0, aiTackles: 0, passes: 30, completed: 25, shots: 3 });
		Object.assign(o, { tackles: 5, passes: 30, completed: 26, shots: 3 });
		F.halfTime();
		const box = document.getElementById("htTips");
		return { state: F.state, title: document.getElementById("ovTitle").textContent, box: !!box, text: box ? box.textContent : "", n: box ? box.querySelectorAll(".tip").length : 0, visible: !!box && box.getBoundingClientRect().height > 0, inCard: !!box && !!box.closest("#overlay") };
	});
}
const on = await toHalf("contracts");
check("assistant on: the half-time card shows his tips", on.state === "half" && on.title === "Half time" && on.box && on.visible && on.inCard && on.text.startsWith("Assistant:"), JSON.stringify(on).slice(0, 300));
check("the card's tip is the tackle one, with the key the game shows", on.n >= 1 && on.n <= 2 && /We've won 0 tackles\. Close their man down sooner \(hold A\) instead of waiting\./.test(on.text), on.text);
if (shot) { await page.waitForTimeout(400); await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `${shot}/coach-halftime.png` }); }
const off = await toHalf("off");
check("assistant off: no tips on the half-time card", off.state === "half" && !off.box, JSON.stringify(off).slice(0, 300));
await page.evaluate(() => window.__ff.setAssist("contracts"));
await page.click("#ovButton");
await page.waitForFunction(() => window.__ff.state === "play" || window.__ff.state === "goal", null, { timeout: 30000 });
check("the second half starts and the tips go with the card", !(await page.$("#htTips")));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
