// Run: node tests/crowd.mjs   (the crowd: chants and noise by the match's moments, your changes as the fans see them,
// banners and tifos, the away end, and how full and loud the ground is by the size of the match; and none of it
// changes a match: the same seed gives the same score with all of it on or off)
import { launch, serve, tally, loaded, kickedOff, hostNoise } from "./_env.mjs";
const server = serve(8887), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK|Failed to load resource/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// C1. A near miss: a big ooooh round the ground, the stands up on the edge of their seats; not again straight after.
const oh = await page.evaluate(() => {
	const F = window.__ff; F.resetCrowd4(); F.soundTest = true;
	const t = F.homeSide; F.crowdMoment("near", t); const a = F.c4.log.slice(), ooh = F.crowdMood.ooh;
	F.crowdMoment("near", t); const again = F.c4.log.length;
	return { a, ooh, again };
});
check("a near miss: a big ooooh (with its sound), the stands up", oh.a.length === 1 && oh.a[0].kind === "ooh" && oh.a[0].snd && oh.ooh > 0.9, JSON.stringify(oh));
check("not a second one straight after", oh.again === 1, JSON.stringify(oh));
// It comes through the crowd's own reactions (37): a near miss there brings it.
const oh2 = await page.evaluate(() => { const F = window.__ff; F.resetCrowd4(); F.state = "play"; F.crowdReactTest("near", 1 - F.homeSide); return F.c4.log.map(e => e.kind); });
check("the crowd's reaction to a near miss brings the ooooh", oh2.includes("ooh"), JSON.stringify(oh2));

// C1. An attack building: the home side with the ball in the final third, then in the box: a swell each time, and
// the 3D fans come up with it; the visitors' attacks do not.
const bu = await page.evaluate(async () => {
	const F = window.__ff, t = F.homeSide, out = {}; F.resetCrowd4(); F.calm();
	const p = F.players.find(q => q.team === t && q.role === "mid"), o = F.players.find(q => q.team === 1 - t && q.role === "mid");
	const put = (q, rx, y) => { q.x = q.team === 0 ? rx : F.FW - rx; q.y = y; F.ball.owner = q; F.ball.x = q.x; F.ball.y = q.y; };
	put(p, F.FW * 0.4, F.FH / 2); F.crowd4Tick(); out.mid = F.c4.log.length;
	put(p, F.FW * 0.72, F.FH * 0.2); F.crowd4Tick(); out.third = F.c4.log.slice();
	put(p, F.FW - 60, F.FH / 2); F.crowd4Tick(); out.box = F.c4.log.slice();
	for (let i = 0; i < 90; i++) { F.crowd4Tick(); }
	out.build = +F.crowd4Excite().toFixed(2);
	await new Promise(r => setTimeout(r, 400)); out.excite3 = +F.crowdU().uExcite.value.toFixed(2);
	F.resetCrowd4(); put(o, F.FW - 60, F.FH / 2); F.crowd4Tick(); out.theirs = F.c4.log.length;
	return out;
});
check("the home side into the final third: the crowd rises; into the box: louder again", bu.mid === 0 && bu.third.length === 1 && bu.third[0].stage === 1 && bu.box.length === 2 && bu.box[1].stage === 2, JSON.stringify(bu));
check("the 3D fans come up with the build-up", bu.build > 0.5 && bu.excite3 > 0.45, JSON.stringify(bu));
check("the visitors' attack does not lift the home crowd", bu.theirs === 0, JSON.stringify(bu));

// C1. Whistles at the referee: a card for a home player, a penalty to the visitors, an offside flag against the home
// side; not for a card to the visitors, and not twice in a few seconds.
const rf = await page.evaluate(() => {
	const F = window.__ff, t = F.homeSide, out = {}; F.resetCrowd4();
	const gap = () => { F.c4.refAt -= F.C4.REF_GAP + 1; };
	F.logEvent(1 - t, "yellow", "Them"); F.crowd4Tick(); out.theirs = F.c4.log.length;
	F.logEvent(t, "yellow", "Us"); F.crowd4Tick(); out.card = F.c4.log.slice(-1)[0]; out.line = F.feel.call && F.feel.call.text;
	F.logEvent(1 - t, "pen", "Penalty won"); F.crowd4Tick(); out.soon = F.c4.log.length;
	gap(); F.logEvent(1 - t, "pen", "Penalty won"); F.crowd4Tick(); out.pen = F.c4.log.slice(-1)[0];
	gap(); F.tally.offsides[t]++; F.crowd4Tick(); out.off = F.c4.log.slice(-1)[0];
	gap(); F.tally.offsides[1 - t]++; F.crowd4Tick(); out.offThem = F.c4.log.length;
	return out;
});
check("a card for a home player: whistles at the referee, said on the mood line", rf.theirs === 0 && rf.card && rf.card.kind === "ref" && rf.card.why === "card" && rf.card.snd && /referee/.test(rf.line), JSON.stringify(rf));
check("not again within a few seconds; then a penalty to the visitors, and an offside flag, each get them", rf.soon === 1 && rf.pen.why === "pen" && rf.off.why === "offside" && rf.offThem === 3, JSON.stringify(rf));

// C1. "You don't know what you're doing": your captain (a favourite), or a man having a good game, taken off while
// level or behind; not when winning, and not for a man injured.
const dk = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, out = {}; F.resetCrowd4(); F.resetFeel();
	const capt = F.clubCaptain(c), key = F.keyOf(capt), fig = F.players.find(p => p.team === 0 && F.keyOf(p) === key);
	out.fav = F.crowdFav(key);
	F.score[0] = 0; F.score[1] = 0; out.level = F.crowdAtSub(capt.name, key, null, false); out.line = F.feel.call && F.feel.call.text; out.log = F.c4.log.slice(-1)[0];
	F.resetCrowd4(); out.hurt = F.crowdAtSub(capt.name, key, null, true);
	F.score[0] = 2; out.winning = F.crowdAtSub(capt.name, key, null, false);
	// A man who is not a favourite, having a good game (he scored), taken off a goal down.
	const other = F.players.find(p => p.team === 0 && p.role === "fwd" && F.keyOf(p) !== key && !F.crowdFav(F.keyOf(p)));
	F.score[0] = 0; F.score[1] = 1; F.resetCrowd4();
	out.plain = other ? F.crowdAtSub(other.name, F.keyOf(other), null, false) : "none";
	if (other) { F.feelNote(other, "goals"); out.scored = F.crowdAtSub(other.name, F.keyOf(other), null, false); }
	F.score[0] = 0; F.score[1] = 0; F.resetFeel(); F.resetCrowd4();
	out.fig = !!fig;
	return out;
});
check("taking off the captain while level: \"You don't know what you're doing\", sung and on the mood line", dk.fav === "captain" && dk.level === "dkwyd" && dk.log.snd && /know what you're doing/.test(dk.line), JSON.stringify(dk));
check("not when he is hurt, and not when you are two up", dk.hurt === null && dk.winning === null, JSON.stringify(dk));
check("a man who is not a favourite: only once he has had a good game (a goal)", dk.plain === null && dk.scored === "dkwyd", JSON.stringify(dk));
// Through a real change (30): the captain off, level.
const real = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, capt = F.clubCaptain(c), key = F.keyOf(capt); F.resetCrowd4(); F.score[0] = F.score[1] = 0;
	const fig = F.players.find(p => p.team === 0 && F.keyOf(p) === key), on = F.subPool()[0];
	if (!fig || !on) { return { skip: true }; }
	F.makeSub(fig, on); return { log: F.c4.log.map(e => e.kind) };
});
if (!real.skip) { check("a real change of the captain, level, brings it", real.log.includes("dkwyd"), JSON.stringify(real)); }
// Sound off: the moments still happen, with no sound made.
const mute = await page.evaluate(() => { const F = window.__ff; F.resetCrowd4(); F.soundTest = false; F.crowdMoment("near", F.homeSide); const e = F.c4.log[0]; F.soundTest = true; return e; });
check("with the sound off, no sound is made", mute && mute.kind === "ooh" && !mute.snd, JSON.stringify(mute));

// None of it changes a match: the same seed, the same match (score, ball, log), with all of it on or left out. A held
// clock and a seeded Math.random (as matchstats does); the match runs on autopilot with your captain changed, a near
// miss and a decision against the home side put in on the way.
const SEEDED = s0 => {
	let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5);
};
async function seededRun (off) {
	const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await c2.addInitScript(SEEDED, 4242);
	const p2 = await c2.newPage();
	await p2.goto(URL); await p2.waitForSelector("#ovButton");
	await p2.waitForFunction(() => window.__ff && window.__ffReseed && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	const r = await p2.evaluate(off => {
		const F = window.__ff; F.hold = true; F.crowd4Off = off; window.__ffReseed(777); document.getElementById("ovButton").click();
		for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
		window.__ffReseed(99); F.autoPilot = true;
		const marks = [];
		for (let i = 0; i < 7000 && F.state !== "full"; i++) {
			if (F.state === "half") { document.getElementById("ovButton").click(); }
			if (i === 600) { F.crowdReactTest("near", F.homeSide); }
			if (i === 900) { F.logEvent(F.homeSide, "yellow", "Test"); }
			if (i === 1500) { const c = F.league.club, k = F.keyOf(F.clubCaptain(c)), fig = F.players.find(p => p.team === 0 && F.keyOf(p) === k); if (fig) { F.subTest(fig); } }
			F.step(1);
			if (i % 1000 === 999) { marks.push([ F.score.join("-"), Math.round(F.ball.x), Math.round(F.ball.y) ].join(" ")); }
		}
		return { score: F.score.slice(), marks, log: F.matchLog.length, frame: F.frame, c4: F.c4.log.map(e => e.kind) };
	}, off);
	await c2.close();
	return r;
}
const on = await seededRun(false), offR = await seededRun(true);
check("with the crowd's moments on, they happen in the seeded match", on.c4.length >= 2 && offR.c4.length === 0, `${on.c4.join(",")} / ${offR.c4.join(",")}`);
check("the same seed, the same match with them on or off (score, ball, events)", JSON.stringify([ on.score, on.marks, on.log, on.frame ]) === JSON.stringify([ offR.score, offR.marks, offR.log, offR.frame ]), `on ${JSON.stringify(on.marks)} off ${JSON.stringify(offR.marks)}`);

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
