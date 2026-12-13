// Run: node tests/crowdfeel.mjs   (the crowd and the players: booing a bad game, cooldowns, ironic cheers, name
// chants, fans leaving a heavy defeat late, small morale effects, the 3D stands following the chants)
import { launch, serve, tally, loaded, kickedOff } from "./_env.mjs";
const server = serve(8812), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// A bad run (passes given away) and his next touch brings boos from his own end; a second touch straight after doesn't.
const b = await page.evaluate(() => {
	const F = window.__ff, mine = F.players.filter(p => p.team === 0 && p.role !== "gk"), theirs = F.players.filter(p => p.team === 1 && p.role !== "gk");
	const [ q, good ] = mine, o = theirs[0], out = {};
	F.resetFeel();
	F.feelNote(q, "mis"); F.feelNote(q, "mis");
	out.okAfter2 = !F.feelPoor(F.feelOf(q));
	F.feelTouch(q); out.boosAfter2 = F.feel.log.length;
	for (let i = 0; i < 3; i++) { F.feelNote(q, "mis"); }
	out.rating = F.feelRating(F.feelOf(q)); out.poor = F.feelPoor(F.feelOf(q));
	F.feelTouch(q); out.log1 = F.feel.log.slice();
	F.feelTouch(q); out.again = F.feel.log.length;
	F.feelTouch(good); out.goodBooed = F.feel.log.length > 1;
	// Another poor man, theirs, too soon after: no boo; once the gap has passed, his own (the away) end boos him.
	F.feelNote(o, "red");   // a red is booed at once, whatever the gap
	out.red = F.feel.log.filter(e => e.team === 1 && e.why === "red").length;
	const r = F.feelOf(q); r.lastBoo -= F.FEEL.BOO_GAP; F.feel.lastBoo -= F.FEEL.BOO_GAP;
	F.feelTouch(q); out.afterGap = F.feel.log.filter(e => e.team === 0).length;
	r.lastBoo -= F.FEEL.BOO_GAP; F.feel.lastBoo -= F.FEEL.BOO_GAP; F.feelTouch(q);
	r.lastBoo -= F.FEEL.BOO_GAP; F.feel.lastBoo -= F.FEEL.BOO_GAP; F.feelTouch(q);
	out.capped = F.feel.log.filter(e => e.team === 0 && e.why === "touch").length;
	out.homeSide = F.homeSide;
	return out;
});
check("a couple of passes astray is not a bad game", b.okAfter2 && b.boosAfter2 === 0, JSON.stringify(b));
check("five astray is (running rating under 5.7)", b.poor && b.rating < 5.7, JSON.stringify(b));
check("his next touch: boos from his own end", b.log1.length === 1 && b.log1[0].kind === "boo" && b.log1[0].end === (b.homeSide === 0 ? 0 : 1), JSON.stringify(b.log1));
check("no second boo straight after, and none for a man playing well", b.again === 1 && !b.goodBooed, JSON.stringify(b));
check("a red card is booed at once", b.red === 1, JSON.stringify(b));
check("after the gap he is booed again, at most three times a match", b.afterGap === 2 && b.capped === 3, JSON.stringify(b));

// A mistake that leads to a goal (an own goal here) makes him a poor man at once.
const og = await page.evaluate(() => { const F = window.__ff, q = F.players.filter(p => p.team === 0 && p.role === "def")[0]; F.feelNote(q, "err"); return F.feelPoor(F.feelOf(q)); });
check("a mistake that led to a goal counts as a bad game", og);

// Morale: small, more for the young and the low, less for the old and the captain; a match takes at most four.
const mo = await page.evaluate(() => {
	const F = window.__ff;
	return { young: F.feelMoraleHit({ age: 19, morale: 40 }, false), mid: F.feelMoraleHit({ age: 25, morale: 70 }, false), old: F.feelMoraleHit({ age: 32, morale: 70 }, false), capt: F.feelMoraleHit({ age: 26, morale: 70 }, true), cap: F.FEEL.MORALE_CAP };
});
check("booing costs 1-3 morale: young/low 3, usual 2, old or captain 1", mo.young === 3 && mo.mid === 2 && mo.old === 1 && mo.capt === 1 && mo.cap === 4, JSON.stringify(mo));
const lost = await page.evaluate(() => {
	const F = window.__ff, sq = F.matchSquad(), q = F.players.filter(p => p.team === 0 && p.role === "mid")[0], pl = [ ...sq.squad, ...sq.bench ].find(x => (x.id || x.name) === F.keyOf(q));
	if (!pl) { return { none: true }; }
	pl.morale = 60; pl.age = 25; F.resetFeel();
	for (let i = 0; i < 6; i++) { F.feelNote(q, "mis"); }
	const r = F.feelOf(q), seq = [];
	for (let i = 0; i < 3; i++) { r.lastBoo = -1e9; F.feel.lastBoo = -1e9; F.feelTouch(q); seq.push(pl.morale); }
	return { seq, total: 60 - pl.morale };
});
check("your booed man loses a little morale, never more than four in a match", lost.seq && lost.seq[0] === 58 && lost.total === 4, JSON.stringify(lost));

// Going off after a bad game: boos and ironic cheers instead of applause; after a good one, applause.
const so = await page.evaluate(() => {
	const F = window.__ff, [ a, c ] = F.players.filter(p => p.team === 1 && p.role !== "gk").slice(2); F.resetFeel();
	for (let i = 0; i < 6; i++) { F.feelNote(a, "mis"); }
	const bad = F.feelSubOff(a, a.name), good = F.feelSubOff(c, c.name);
	return { bad, good, kind: F.feel.log.map(e => e.kind) };
});
check("a poor man subbed off gets ironic cheers; a good one does not", so.bad && !so.good && so.kind[0] === "ironic", JSON.stringify(so));

// Fans leave only when well beaten late: three down from the 75th minute (four from the 70th), the away end less.
const lt = await page.evaluate(() => {
	const F = window.__ff, L = F.leaveTarget;
	return { two85: L(0, 2, 88), three60: L(0, 3, 60), three74: L(0, 3, 74), three80: L(0, 3, 80), away380: L(1, 3, 80), four71: L(0, 4, 71), five85: L(0, 5, 88), booed: L(0, 3, 80, 2), max: L(0, 9, 90, 3) };
});
check("level, one or two down, or early: nobody leaves", lt.two85 === 0 && lt.three60 === 0 && lt.three74 === 0, JSON.stringify(lt));
check("three down late: some leave; more when it is worse, or the home end has been booing; the away end fewer", lt.three80 > 0.05 && lt.four71 > 0 && lt.five85 > lt.three80 && lt.booed > lt.three80 && lt.away380 < lt.three80 && lt.max <= 0.55, JSON.stringify(lt));
const live = await page.evaluate(() => {
	const F = window.__ff, out = {}; F.resetFeel(); F.hold = true;
	const t = F.homeSide, run = (us, them, min) => { for (let i = 0; i < 40; i++) { F.score[t] = us; F.score[1 - t] = them; F.timeLeft = F.matchLen * (1 - min / 90); F.state = "play"; F.step(30); } };
	run(1, 2, 82); out.close = F.feel.leave.slice();
	run(0, 4, 82); out.heavy = F.feel.leave.slice(); out.log = F.feel.log.filter(e => e.kind === "leave").length;
	F.score[0] = 0; F.score[1] = 0; F.hold = false;
	return out;
});
live.u = await page.evaluate(async () => { await new Promise(r => setTimeout(r, 500)); return Array.from(window.__ff.crowdU().uLeave.value); });
check("a close game late: no one leaves", live.close[0] === 0 && live.close[1] === 0, JSON.stringify(live));
check("four down late: the home end empties a little, the away end stays", live.heavy[0] > 0.05 && live.heavy[1] === 0 && live.log === 1, JSON.stringify(live));
check("the 3D stands are told who has gone", Math.abs(live.u[0] - live.heavy[0]) < 0.05, JSON.stringify(live));

// After the match: fans leaving costs the side a point of morale; the back page says so.
const am = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, sq = [ ...c.squad, ...c.bench ], played = new Set(F.slotsFor(F.league.fmt).map(i => c.squad[i]).filter(Boolean).map(F.keyOf));
	const one = sq.find(p => played.has(F.keyOf(p))), before = one.morale = 60;
	F.feel.leave[F.homeSide === 0 ? 0 : 1] = 0.35;
	const lines = F.feelAfterMatch(played);
	return { d: before - one.morale, lines };
});
check("after the match: fans who left cost a point or two of morale and make the news", am.d >= 1 && am.d <= 2 && am.lines.some(l => /left before the end/.test(l)), JSON.stringify(am));

// The 3D stands: a chant from the away end shows in the shader's inputs (that end singing, the others not).
const ch = await page.evaluate(async () => {
	const F = window.__ff; F.resetFeel(); F.feelChant3D(1, "song", 1, 1);
	await new Promise(r => setTimeout(r, 1200));
	const u = F.crowdU(); return { chant: Array.from(u.uChant.value), beat: Array.from(u.uBeat.value) };
});
check("a chant from the away end lifts that end in 3D, scarves up, on its own beat", ch.chant[1] > 0.25 && ch.chant[0] < 0.05 && ch.chant[3] === 1 && ch.beat[1] > 0, JSON.stringify(ch));
// Open play: a song from the home end is the singing section only (a low level); the party after a goal is the whole end.
const calm = await page.evaluate(async () => {
	const F = window.__ff, u = F.crowdU(); F.resetFeel(); u.uHome.value = 0;
	const st = F.state; F.state = "play"; F.feelChant3D(0, "song", 1, 1);
	await new Promise(r => setTimeout(r, 1500));
	const song = u.uChant.value[0], home = u.uHome.value;
	F.feelChant3D(0, "party", 1, 1);
	await new Promise(r => setTimeout(r, 1500));
	const party = u.uChant.value[0]; F.state = st; F.resetFeel();
	return { song, party, home };
});
if (calm.home < 0.15) { check("in open play only a singing section joins a song; the party after a goal is the whole end", calm.song > 0.1 && calm.song < 0.5 && calm.party > calm.song + 0.2, JSON.stringify(calm)); }
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
