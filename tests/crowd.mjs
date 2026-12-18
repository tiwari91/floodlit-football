// Run: node tests/crowd.mjs   (the crowd: chants and noise by the match's moments, your changes as the fans see them,
// banners and tifos, the away end, and how full and loud the ground is by the size of the match; and none of it
// changes a match: the same seed gives the same score with all of it on or off)
import { launch, serve, tally, loaded, kickedOff, hostNoise, OUT, drawRate } from "./_env.mjs";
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

// C2. Reacting to changes. A favourite taken off: boos (and, level or behind, the song as well); two up, nothing.
const fo = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, out = {}, capt = F.clubCaptain(c), key = F.keyOf(capt);
	F.resetFeel(); F.resetCrowd4(); F.score[0] = 1; F.score[1] = 0;
	out.one = F.crowdAtSub(capt.name, key, null, false); out.oneLog = F.c4.log.map(e => e.kind); out.line = F.feel.call && F.feel.call.text;
	F.resetCrowd4(); F.score[0] = 0; out.level = F.crowdAtSub(capt.name, key, null, false); out.levelLog = F.c4.log.map(e => e.kind);
	F.resetCrowd4(); F.score[0] = 2; out.two = F.crowdAtSub(capt.name, key, null, false);
	// On a bad night he is no favourite: 37c's ironic cheers have him, not boos for the change.
	F.resetCrowd4(); F.score[0] = 1; const fig = F.players.find(p => p.team === 0 && F.keyOf(p) === key);
	if (fig) { for (let i = 0; i < 7; i++) { F.feelNote(fig, "mis"); } out.poor = F.crowdAtSub(capt.name, key, null, false); }
	F.score[0] = F.score[1] = 0; F.resetFeel();
	return out;
});
check("a favourite taken off a goal up: boos, said on the mood line", fo.one === "boo" && fo.oneLog.join() === "subBoo" && /Boos as/.test(fo.line), JSON.stringify(fo));
check("level: boos and then the song; two up: nothing; on a bad night: no boos for the change", fo.levelLog.join() === "subBoo,dkwyd" && fo.level === "dkwyd" && fo.two === null && (fo.poor === undefined || fo.poor === null), JSON.stringify(fo));
// A favourite coming on (the club's top scorer, from the bench): cheers from your end.
const fon = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, out = {}; F.resetFeel(); F.resetCrowd4();
	const b = F.subPool()[0]; if (!b) { return { skip: true }; }
	const was = b.goals; for (const q of [ ...c.squad, ...c.bench ]) { q.goalsWas = q.goals; } b.goals = 40;
	const plain = F.players.find(p => p.team === 0 && p.role === "def" && !F.crowdFav(F.keyOf(p)));
	out.why = F.crowdFav(F.keyOf(b));
	out.did = F.crowdAtSub(plain.name, F.keyOf(plain), b, false); out.log = F.c4.log.slice(-1)[0]; out.line = F.feel.call && F.feel.call.text;
	b.goals = 0; F.resetCrowd4(); out.plainOn = F.crowdAtSub(plain.name, F.keyOf(plain), b, false);
	for (const q of [ ...c.squad, ...c.bench ]) { q.goals = q.goalsWas; delete q.goalsWas; } b.goals = was;
	return out;
});
if (!fon.skip) {
	check("the club's top scorer comes on: cheers from your end, said on the mood line", fon.why === "scorer" && fon.did === "cheer" && fon.log.kind === "favOn" && fon.log.snd && /Cheers as/.test(fon.line), JSON.stringify(fon));
	check("a man who is no favourite comes on: nothing", fon.plainOn === null, JSON.stringify(fon));
}
// A hero going off (he scored): a standing ovation; for the home side's man the whole ground stands (3D); for the
// visitors' man his own end; a man with a plain game gets the usual applause only.
const ov = await page.evaluate(async () => {
	const F = window.__ff, t = F.homeSide, out = {}; F.resetFeel(); F.resetCrowd4();
	const h = F.players.find(p => p.team === t && p.role === "fwd"), a = F.players.find(p => p.team === 1 - t && p.role === "fwd"), pl = F.players.find(p => p.team === t && p.role === "def");
	const key = p => (p.team === 0 ? F.keyOf(p) : p.name);
	F.feelNote(h, "goals"); out.home = F.crowdOvation(h, key(h)); out.ex = +F.crowd4Excite().toFixed(2); out.line = F.feel.call && F.feel.call.text;
	await new Promise(r => setTimeout(r, 900)); out.ex3 = +F.crowdU().uExcite.value.toFixed(2); out.chant = Array.from(F.crowdU().uChant.value).map(v => +v.toFixed(2));
	F.resetCrowd4(); F.feelNote(a, "goals"); out.away = F.crowdOvation(a, key(a)); out.awayEx = F.crowd4Excite(); out.awayLog = F.c4.log.slice(-1)[0];
	F.resetCrowd4(); out.plain = F.crowdOvation(pl, key(pl));
	F.resetFeel(); F.resetCrowd4();
	return out;
});
check("the home side's scorer goes off: a standing ovation, the whole 3D ground up and clapping", ov.home && /Standing ovation/.test(ov.line) && ov.ex >= 0.8 && ov.ex3 > 0.6, JSON.stringify(ov));
check("the visitors' scorer: his own end stands for him, not the whole ground; a plain game: no ovation", ov.away && ov.awayEx < 0.5 && ov.awayLog.end === 1 && !ov.plain, JSON.stringify(ov));
// Through a real change: your man who scored, taken off a goal up, walks off to an ovation.
const rov = await page.evaluate(() => {
	const F = window.__ff, out = {}; F.resetFeel(); F.resetCrowd4(); F.score[0] = 1; F.score[1] = 0; F.calm();
	const fig = F.players.find(p => p.team === 0 && p.role === "mid"), on = F.subPool()[0];
	if (!fig || !on || F.subsLeft <= 0) { return { skip: true }; }
	F.feelNote(fig, "goals"); F.makeSub(fig, on);
	out.log = F.c4.log.map(e => e.kind); F.score[0] = 0;
	return out;
});
if (!rov.skip) { check("a real change of a man who scored: he walks off to a standing ovation", rov.log.includes("ovation"), JSON.stringify(rov)); }

// C3. Banners: held up all round the stands, the home club's and (over the away fans) the visitors'; waved harder when
// that side is up; fewer on Light. A big match (a derby here): a tifo across the far stand before kick-off, pulled away
// as the match starts; an ordinary match has none.
const bn = await page.evaluate(async () => {
	const F = window.__ff, G = F.G3, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
	out.big0 = F.bigMatchTest;
	out.n = G.banners && G.banners.n; out.away = G.banners && G.banners.away; out.gfx = F.gfxLevel;
	out.inScene = !!(G.banners && G.banners.mesh.parent);
	F.crowdMood.home = 0; F.crowdMood.excite = 0; await wait(300); out.calm = +F.BAN3_U.uBanH.value.toFixed(2);
	F.crowdMood.home = 1; F.crowdMood.excite = 1; await wait(60); out.up = +F.BAN3_U.uBanH.value.toFixed(2); out.awayCalm = +F.BAN3_U.uBanA.value.toFixed(2);
	F.bigMatchTest = null; await wait(1500); out.tifo0 = !!G.bigTifo;
	F.bigMatchTest = "derby"; await wait(1500);
	out.tifo = !!G.bigTifo; out.why = G.bigTifo && G.bigTifo.why;
	F.tifoTest = true; await wait(400); out.shown = G.bigTifo && G.bigTifo.cloth.visible;
	F.tifoTest = false; await wait(2200); out.gone = G.bigTifo && !G.bigTifo.cloth.visible;
	F.tifoTest = null;
	return out;
});
check("banners are held up round the stands, some over the away fans", bn.n >= 120 && bn.n <= 320 && bn.away >= 10 && bn.inScene, JSON.stringify(bn));
check("waved harder when the home fans are up", bn.up > bn.calm + 0.5 && bn.awayCalm < bn.up, JSON.stringify(bn));
check("an ordinary match: no big tifo", !bn.tifo0, JSON.stringify(bn));
check("a derby: the tifo across the far stand, up before kick-off and pulled away after", bn.tifo && bn.why === "derby" && bn.shown && bn.gone, JSON.stringify(bn));
await page.screenshot({ path: `${OUT}/crowd-banners.png` });
// Light graphics: fewer banners.
const lite = await page.evaluate(async () => { const F = window.__ff, was = F.gfxLevel; F.setGfx("light"); await new Promise(r => setTimeout(r, 2500)); const n = F.G3.banners && F.G3.banners.n; F.setGfx(was); await new Promise(r => setTimeout(r, 2500)); return { n, back: F.G3.banners && F.G3.banners.n, was }; });
check("on Light, fewer banners", lite.n > 20 && lite.n < 110 && lite.back > lite.n, JSON.stringify(lite));

// C4. The away end: a small, packed block of the visitors' fans in the corner of the end behind the right-hand goal,
// with empty seats between them and the home fans who fill the rest of that end; a final: the whole end is theirs.
const fansIn3D = () => {
	const F = window.__ff, G = F.G3, out = { away: 0, awayOut: 0, homeEnd: 0, zMax: -1e9 }, P = G.awayBlock;
	for (const k of [ "full", "lite", "hi" ]) {
		const m = G.crowd[k]; if (!m) { continue; }
		const M = m.instanceMatrix.array, A = m.geometry.attributes.aFan.array;
		for (let i = 0; i < m.count; i++) {
			const x = M[i * 16 + 12], z = M[i * 16 + 14], side = A[i * 4 + 1];
			if (side < 0.25) { out.away++; out.zMax = Math.max(out.zMax, z); if (x < F.FW || z < P.z0 - 1 || z > P.z1 + 1) { out.awayOut++; } }
			else if (x > F.FW + 10 && z > P.z1 + P.gap && side > 0.75) { out.homeEnd++; }
		}
	}
	out.plan = { z0: Math.round(P.z0), z1: Math.round(P.z1), whole: P.whole, FH: F.FH };
	return out;
};
const ab = await page.evaluate(async src => {
	const F = window.__ff, wait = ms => new Promise(r => setTimeout(r, ms)), count = new Function(`return (${src})()`);
	F.bigMatchTest = null; await wait(1500); const plain = count();
	F.bigMatchTest = "final"; await wait(1500); const fin = count();
	F.bigMatchTest = null; await wait(1500);
	return { plain, fin };
}, fansIn3D.toString());
check("the visitors' fans: a block in the corner of the end, all of them inside it", ab.plain.away > 60 && ab.plain.awayOut === 0 && !ab.plain.plan.whole && ab.plain.plan.z1 - ab.plain.plan.z0 < ab.plain.plan.FH * 0.45, JSON.stringify(ab.plain));
check("the rest of that end: home fans, past a strip of empty seats", ab.plain.homeEnd > 60, JSON.stringify(ab.plain));
check("a final: the whole end is the visitors'", ab.fin.plan.whole && ab.fin.away > ab.plain.away * 1.8, JSON.stringify(ab.fin));
await page.screenshot({ path: `${OUT}/crowd-away.png` });
// Their goal: the away end sings, the rest of the ground silent; a home goal: the away end hushed and sitting down,
// and the home end sings "You're not singing any more" at them.
const ag = await page.evaluate(async () => {
	const F = window.__ff, t = F.homeSide, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
	F.hold = true; F.resetCrowd4(); F.resetFeel(); F.crowd4Tick();
	F.score[1 - t]++; for (let i = 0; i < 100; i++) { F.crowd4Tick(); }
	out.away = F.c4.log.map(e => e.kind); out.line = F.feel.call && F.feel.call.text; out.gainAway = F.crowdChantGain(1);
	F.hold = false; await wait(1200); out.chantA = +F.crowdU().uChant.value[1].toFixed(2); F.hold = true;
	F.score[t]++; F.crowd4Tick(); out.home = F.c4.log.map(e => e.kind); out.hush = +(F.crowdChantGain(1) / F.crowdChantGain(0)).toFixed(2); out.down = F.crowd4AwayDown();
	F.hold = false; await wait(300); out.uAway = +F.crowdU().uAway.value.toFixed(2); F.hold = true;
	for (let i = 0; i < 60 * 7 + 5; i++) { F.crowd4Tick(); }
	out.after = F.c4.log.map(e => e.kind); out.line2 = F.feel.call && F.feel.call.text;
	F.score[0] = F.score[1] = 0; F.resetCrowd4(); F.hold = false;
	return out;
});
check("their goal: the away end sings on its own, said on the mood line", ag.away.includes("awayParty") && ag.away.includes("awaySing") && /Only the away end/.test(ag.line) && ag.gainAway > 0.5 && ag.chantA > 0.3, JSON.stringify(ag));
check("a home goal: the away end hushed (a fifth as loud) and down in its seats", ag.home.includes("awayQuiet") && ag.hush === 0.2 && ag.down && ag.uAway <= -0.44, JSON.stringify(ag));
check("then the home end sings \"You're not singing any more\"", ag.after.includes("notSinging") && /not singing any more/.test(ag.line2), JSON.stringify(ag));

// C5. How full and loud: the gate from the club's size, the visitors, the competition and the stakes; a big match is a
// sell-out. A small match: a part-empty ground (fewer fans in 3D) and a quieter crowd; a derby: full and loud. Shown
// on the line-ups card at kick-off.
const gt = await page.evaluate(async () => {
	const F = window.__ff, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
	F.bigMatchTest = null; F.gateTest = undefined; out.plain = F.gateTest;
	F.gateTest = 0.35; await wait(1500); out.small = { fans: F.G3.crowd.count, loud: +F.crowdGateLoud().toFixed(2), chant: +F.crowdChantGain(0).toFixed(2), gate: F.gateTest };
	F.showLineups(); out.card = document.querySelector(".bc-venue").textContent;
	F.gateTest = undefined; F.bigMatchTest = "derby"; await wait(1500); out.derby = { fans: F.G3.crowd.count, loud: +F.crowdGateLoud().toFixed(2), gate: F.gateTest };
	F.showLineups(); out.card2 = document.querySelector(".bc-venue").textContent;
	return out;
});
check("an ordinary league match: a gate from the ground's size, some way short of full or full", gt.plain.cap >= 10000 && gt.plain.cap <= 64000 && gt.plain.n === Math.round(gt.plain.share * gt.plain.cap / 10) * 10 && gt.plain.share >= 0.3, JSON.stringify(gt.plain));
check("a derby: a sell-out, a full 3D ground, at full voice", gt.derby.gate.full && gt.derby.gate.why === "derby" && gt.derby.loud === 1 && gt.derby.fans > gt.small.fans * 1.6, JSON.stringify(gt));
check("a small match: a part-empty ground and a quieter crowd (its songs too)", gt.small.loud < 0.7 && gt.small.chant === gt.small.loud, JSON.stringify(gt.small));
check("the gate on the line-ups card", /Attendance [\d,]+/.test(gt.card) && /Sell-out · [\d,]+/.test(gt.card2), `${gt.card} | ${gt.card2}`);
// The frame rate on a big-match full ground, banners up, on High (the tifo up as well).
const gfxWas = await page.evaluate(async () => { const F = window.__ff, was = F.gfxLevel; F.setGfx("high"); await new Promise(r => setTimeout(r, 2500)); F.tifoTest = true; F.crowdMood.home = 1; return was; });
const fps = await drawRate(page, { ok: m => !m.starved });
await page.evaluate(() => { window.__ff.tifoTest = null; });
console.log(`${await page.evaluate(() => window.__ff.gfxLevel)} (was ${gfxWas}), a derby, full ground: ${JSON.stringify(fps)} (${await page.evaluate(() => window.__ff.G3.crowd.count)} fans, ${await page.evaluate(() => window.__ff.G3.banners.n)} banners)`);
const fpsSmall = await drawRate(page, { ok: m => !m.starved, before: () => page.evaluate(async () => { const F = window.__ff; F.bigMatchTest = null; F.gateTest = 0.35; await new Promise(r => setTimeout(r, 1500)); }) });
console.log(`High, a small match, part-empty ground: ${JSON.stringify(fpsSmall)} (${await page.evaluate(() => window.__ff.G3.crowd.count)} fans)`);
await page.evaluate(async was => { window.__ff.setGfx(was); await new Promise(r => setTimeout(r, 1500)); }, gfxWas);
check("the frame rate holds on a full ground (High)", fps.starved || fps.fps >= 40, JSON.stringify(fps));
await page.evaluate(() => { const F = window.__ff; F.bigMatchTest = undefined; F.gateTest = undefined; });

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
