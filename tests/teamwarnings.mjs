// Run: node tests/teamwarnings.mjs   (the assistant's warnings about your side on the matchday card, 18u-team-warnings.js)
import { launch, serve, tally, hostNoise } from "./_env.mjs";
// FF_SHOTS=<dir> also saves a screenshot of the matchday card with the warnings.
const shot = process.env.FF_SHOTS;
const server = serve(8874), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
await page.goto(URL); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ff.teamWarnings, null, { timeout: 60000 });

// W1: the pure function, on hand-made sides.
const pure = await page.evaluate(() => {
	const F = window.__ff;
	const mk = (name, pos, o = {}) => ({ name, id: name, pos, pac: 60, sho: 60, pas: 60, def: 60, morale: 70, form: [ 6.8, 7 ], ...o });
	const xiOf = list => list.map(([ pl, role ]) => ({ pl, role: role || pl.pos }));
	const good = () => xiOf([ [ mk("Keeper", "gk") ], [ mk("Back A", "def") ], [ mk("Back B", "def") ], [ mk("Mid A", "mid") ], [ mk("Mid B", "mid") ], [ mk("Front A", "fwd") ] ]);
	const bench = () => [ mk("Spare Gk", "gk"), mk("Spare Def", "def"), mk("Spare Fwd", "fwd", { sho: 80 }), mk("Weak Fwd", "fwd", { sho: 40 }) ];
	const out = {};
	out.empty = F.teamWarnings(good(), bench(), "");
	const oop = good(); oop[1].role = "fwd";
	out.oop = F.teamWarnings(oop, bench(), "");
	const oopNoAlt = good(); oopNoAlt[3].role = "def";
	out.oopNoAlt = F.teamWarnings(oopNoAlt, [ mk("Spare Gk", "gk") ], "");
	const moody = good(); moody[3].pl.morale = 20; moody[4].pl.form = [ 5, 5.5, 5.2 ]; moody[5].pl.morale = 20; moody[5].pl.form = [ 5, 5 ];
	out.moody = F.teamWarnings(moody, bench(), "");
	out.capt = F.teamWarnings(good(), bench(), "Spare Def");
	out.captIn = F.teamWarnings(good(), bench(), "Back A");
	out.noGk = F.teamWarnings(good(), [ mk("Spare Def", "def") ], "");
	out.injGkOnly = F.teamWarnings(good(), [ mk("Spare Gk", "gk", { inj: 2 }), mk("Spare Def", "def") ], "");
	out.manyGk = F.teamWarnings(good(), [ mk("G1", "gk"), mk("G2", "gk"), mk("G3", "gk"), mk("D", "def") ], "");
	const hurt = good(); hurt[2].pl.inj = 3; hurt[4].pl.ban = 1;
	out.hurt = F.teamWarnings(hurt, bench(), "");
	return out;
});
check("a good side with a keeper on the bench: no warnings", pure.empty.length === 0, JSON.stringify(pure.empty));
check("a defender up front is named, with his real position and the best forward on the bench",
	pure.oop.length === 1 && pure.oop[0] === "Back A is a defender, but you have him up front. Spare Fwd on the bench is a forward: he would do better there.", pure.oop[0]);
check("out of position with nobody better on the bench: no one suggested", pure.oopNoAlt.length === 1 && /^Mid A is a midfielder, but you have him in defence\.$/.test(pure.oopNoAlt[0]), JSON.stringify(pure.oopNoAlt));
check("an unhappy man, a man out of form, and one who is both", pure.moody.length === 3 && pure.moody[0] === "Mid A is unhappy. If he starts badly, the fans will get on his back." && /^Mid B is out of form\./.test(pure.moody[1]) && /^Front A is out of form and unhappy\./.test(pure.moody[2]), JSON.stringify(pure.moody));
check("the named captain left out of the eleven", pure.capt.length === 1 && pure.capt[0] === "Your captain, Spare Def, is not in the starting eleven. Someone else will wear the armband.", JSON.stringify(pure.capt));
check("the named captain in the eleven: nothing said", pure.captIn.length === 0, JSON.stringify(pure.captIn));
check("no goalkeeper on the bench", pure.noGk.length === 1 && /^There is no goalkeeper on the bench\./.test(pure.noGk[0]), JSON.stringify(pure.noGk));
check("an injured keeper on the bench does not count", pure.injGkOnly.length === 1 && /no goalkeeper/.test(pure.injGkOnly[0]), JSON.stringify(pure.injGkOnly));
check("three keepers on the bench", pure.manyGk.length === 1 && /^There are 3 goalkeepers on the bench\./.test(pure.manyGk[0]), JSON.stringify(pure.manyGk));
check("an injured and a banned starter, said first", pure.hurt.length === 2 && pure.hurt[0] === "Back B is injured. Leave him out until he is fit." && pure.hurt[1] === "Mid B is banned for this match. Pick someone else.", JSON.stringify(pure.hurt));

// W2: the matchday card. A defender moved up front; with the assistant off nothing is shown, on: his warnings.
const card = await page.evaluate(() => {
	const F = window.__ff, L = F.league, c = L.club, fmt = L.fmt, slots = F.slotsFor(fmt);
	const role = i => F.matchdayTeam(c).xi.find(s => s.pl === c.squad[i]).role;
	const fi = slots.find(i => role(i) === "fwd"), di = slots.find(i => role(i) === "def");
	const def = c.squad[di];
	[ c.squad[fi], c.squad[di] ] = [ c.squad[di], c.squad[fi] ];
	F.setAssist("off"); F.rematchTest();
	const off = { box: !!document.getElementById("teamWarn"), state: F.state, title: document.getElementById("ovTitle").textContent };
	F.setAssist("contracts"); F.rematchTest();
	const box = document.getElementById("teamWarn");
	const on = { box: !!box, text: box ? box.textContent : "", visible: !!box && box.getBoundingClientRect().height > 0, inCard: !!box && !!box.closest("#overlay"), kick: !document.getElementById("ovButton").disabled };
	// Moving him back in the line-up takes his warning off the card while it is up.
	[ c.squad[fi], c.squad[di] ] = [ c.squad[di], c.squad[fi] ];
	F.renderLineupTest();
	const after = document.getElementById("teamWarn");
	return { off, on, name: def.name, after: after ? after.textContent : "" };
});
check("assistant off: no warnings on the matchday card", !card.off.box && card.off.state === "intro", JSON.stringify(card.off));
check("assistant on: the card names the defender playing up front", card.on.box && card.on.visible && card.on.inCard && card.on.text.startsWith("Assistant:") && card.on.text.includes(`${card.name} is a defender, but you have him up front.`), card.on.text.slice(0, 300));
check("the warnings never stop the kick-off", card.on.kick);
check("after the line-up is put right, his warning goes", !card.after.includes(`${card.name} is a defender`), card.after.slice(0, 300));
if (shot) {
	await page.evaluate(() => { const F = window.__ff, c = F.league.club, slots = F.slotsFor(F.league.fmt), xi = F.matchdayTeam(c).xi; const fi = slots.find(i => xi.find(s => s.pl === c.squad[i]).role === "fwd"), di = slots.find(i => xi.find(s => s.pl === c.squad[i]).role === "def"); [ c.squad[fi], c.squad[di] ] = [ c.squad[di], c.squad[fi] ]; c.squad[slots[5]].morale = 20; F.rematchTest(); });
	await page.waitForTimeout(400);
	await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: `${shot}/coach-warnings.png` });
}
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
