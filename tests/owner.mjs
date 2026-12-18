// Run: node tests/owner.mjs   (the owner in the directors' box: his seat in the main stand, on his feet for your
// goals, hands on his head for theirs, walking out of a heavy defeat, and the cut to him at the restart)
import { launch, serve, tally, loaded, kickedOff, OUT } from "./_env.mjs";
const server = serve(8874), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// His seat: in the main (near) stand, by the halfway line, above the dugouts; drawn there, sat, in a dark suit.
const seat = await page.evaluate(async () => {
	const F = window.__ff, S = F.ownerSeat();
	await new Promise(r => setTimeout(r, 300));
	const r = F.ownerRig(), p = r ? r.root.getWorldPosition(r.root.position.clone()) : null;
	return { live: F.ownerLive(), S, at: p && { x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1) }, FW: F.FW, FH: F.FH, st: F.owner3.st };
});
check("his seat is in the main stand, at the halfway line, above the dugouts", seat.live && seat.S && Math.abs(seat.S.x - seat.FW / 2) < 20 && seat.S.z > seat.FH + 20 && seat.S.y >= 20, JSON.stringify(seat));
check("he is drawn there, sat", seat.at && Math.abs(seat.at.x - seat.S.x) < 8 && seat.st < 0.2, JSON.stringify(seat));

// A goal for you: on his feet applauding, and the director cuts to him at the restart (not to the bench).
const g = await page.evaluate(async () => {
	const F = window.__ff, out = {};
	F.ownerReset(); F.tlcLast = -1e9;
	F.ownerGoal(0); out.k = F.ownerFx.k; out.due = F.ownerFx.cut;
	await new Promise(r => setTimeout(r, 1200)); out.st = +F.owner3.st.toFixed(2);
	out.cut = F.ownerCutDue(); const t = F.tlcNow; out.tlc = t && { owner: t.owner, line: t.line };
	out.lines = F.OWNER_LINES.goal;
	await new Promise(r => setTimeout(r, 700)); out.real = F.G3.tlcReal;
	return out;
});
check("your goal: he is up applauding", g.k === "up" && g.st > 0.6, JSON.stringify(g));
check("at the restart the cut goes to the directors' box, with a caption", g.cut && g.tlc.owner === "goal" && g.lines.includes(g.tlc.line), JSON.stringify(g));
check("in 3D the cut films his own figure in the stand", g.real === true, JSON.stringify(g));
await page.screenshot({ path: `${OUT}/owner-goal.png` });
// A goal against: hands on his head.
const a = await page.evaluate(async () => {
	const F = window.__ff, out = {};
	F.ownerReset(); F.tlcLast = -1e9; F.ownerGoal(1); out.k = F.ownerFx.k; out.cut = F.ownerCutDue(); out.owner = F.tlcNow && F.tlcNow.owner;
	return out;
});
check("a goal against: his head in his hands, and the cut to him", a.k === "head" && a.cut && a.owner === "against", JSON.stringify(a));
// On the rig: clapping, the hands meet in front of his chest, up on his feet; hands on head above his head.
const rg = await page.evaluate(() => {
	const F = window.__ff, W = n => n.getWorldPosition(n.position.clone());
	const M = r => { const inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv); return { hips: L(r.hips), head: L(r.head), chest: L(r.chest), ha: [ L(r.ha[0]), L(r.ha[1]) ] }; };
	const f = v => +v.toFixed(1), sit = M(F.ownerProbe(0, "")), up = M(F.ownerProbe(1, "up")), hd = M(F.ownerProbe(1, "head"));
	return { sitHip: f(sit.hips.y), upHip: f(up.hips.y), clapGap: f(up.ha[0].distanceTo(up.ha[1])), clapAhead: f((up.ha[0].x + up.ha[1].x) / 2 - up.chest.x), head: [ f(hd.ha[0].y - hd.head.y), f(hd.ha[1].y - hd.head.y) ] };
});
check("on the rig: up on his feet to clap, hands together in front of him", rg.upHip > rg.sitHip + 4 && rg.clapGap < 8 && rg.clapAhead > 2, JSON.stringify(rg));
check("on the rig: hands on his head", rg.head.every(v => v > -3), JSON.stringify(rg));

// Losing badly late on: he leaves (the cut follows him out), and his seat stays empty; not when it is close.
const lv = await page.evaluate(async () => {
	const F = window.__ff, out = {};
	F.ownerReset(); F.tlcLast = -1e9; F.halfDone = true;   // (the jumps in the clock below must not stop for half-time)
	F.score[0] = 0; F.score[1] = 2; F.timeLeft = F.matchLen * 0.1;
	for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); }
	out.close = F.ownerFx.left;
	F.score[1] = 3; F.timeLeft = F.matchLen * 0.7;
	for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); }
	out.early = F.ownerFx.left;
	F.timeLeft = F.matchLen * 0.1;
	for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); }
	out.left = F.ownerFx.left; out.cut = F.tlcNow && F.tlcNow.owner;
	F.score[1] = 0; F.timeLeft = F.matchLen * 0.7;   // (not run down to full time while he walks out)
	await new Promise(r => setTimeout(r, 7000));
	out.gone = F.ownerFx.gone; out.rig = !!F.ownerRig();
	F.score[1] = 0; F.timeLeft = F.matchLen * 0.7;
	return out;
});
check("two down late, or three down at half-time: he stays", !lv.close && !lv.early, JSON.stringify(lv));
check("three down late: he gets up and leaves, the cut goes to him", lv.left && lv.cut === "leave", JSON.stringify(lv));
check("then his seat is empty", lv.gone && !lv.rig, JSON.stringify(lv));
// His money (O2): what he put in this summer makes him take it harder, and the caption says how much.
const mo = await page.evaluate(async () => {
	const F = window.__ff, L = F.league.club.psr, was = L.owner, out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
	const react = async (sc, amt) => {
		L.owner = amt; F.ownerReset(); F.tlcLast = -1e9; F.score[0] = F.score[1] = 0; F.timeLeft = F.matchLen * 0.7;
		F.ownerGoal(sc); await wait(1200); const st = +F.owner3.st.toFixed(2); F.ownerCutDue();
		return { st, line: F.tlcNow && F.tlcNow.line, hold: Math.round(F.ownerFx.until - performance.now()), big: F.ownerFx.big };
	};
	out.none = { goal: await react(0, 0), against: await react(1, 0) };
	out.paid = { goal: await react(0, 2.5), against: await react(1, 2.5) };
	// Walking out: two down in the last quarter is enough with money in, not without.
	const leaves = amt => { L.owner = amt; F.ownerReset(); F.halfDone = true; F.score[0] = 0; F.score[1] = 2; F.timeLeft = F.matchLen * 0.22; for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); } const r = F.ownerFx.left; F.score[1] = 0; F.timeLeft = F.matchLen * 0.7; return r; };
	out.leave = [ leaves(0), leaves(2.5) ];
	out.paidLeave = F.tlcNow && F.tlcNow.line;
	L.owner = was; F.ownerReset();
	return out;
});
check("no money in: a plain caption; their goal he takes sat down", !/£/.test(mo.none.goal.line) && mo.none.against.st < 0.2 && !mo.none.goal.big, JSON.stringify(mo.none));
check("£50m in: the caption says what he put in this summer", /£[\d.]+m/.test(mo.paid.goal.line) && /this summer/.test(mo.paid.against.line), JSON.stringify(mo.paid));
check("£50m in: both arms up for yours, on his feet for theirs, and on camera longer", mo.paid.goal.big && mo.paid.against.st > 0.6 && mo.paid.goal.hold > mo.none.goal.hold + 1500, JSON.stringify(mo));
check("£50m in: two down in the last quarter and he walks out; not without the money", !mo.leave[0] && mo.leave[1] && /£[\d.]+m/.test(mo.paidLeave), JSON.stringify(mo.leave) + " " + mo.paidLeave);
const big = await page.evaluate(() => { const F = window.__ff, W = n => n.getWorldPosition(n.position.clone()), r = F.ownerProbe(1, "up", true), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv); return [ 0, 1 ].map(k => +(L(r.ha[k]).y - L(r.head).y).toFixed(1)); });
check("on the rig: both hands up over his head", big.every(v => v > 4), JSON.stringify(big));
// Not in a friendly or a watched fixture, and nothing in the match itself changes.
const fr = await page.evaluate(() => { const F = window.__ff; F.ownerReset(); const sc = F.score.slice(); F.ownerGoal(0); F.ownerTick(); return { sc, after: F.score.slice() }; });
check("his reactions leave the score alone", JSON.stringify(fr.sc) === JSON.stringify(fr.after), JSON.stringify(fr));
// After the match (O3): a bad run and the owner wants to see you (a problem with answers, through the board's mood);
// a big win and he sends his thanks. Not in a simulated run of matches, and not twice in three games.
const ow = await page.evaluate(() => {
	const F = window.__ff, lg = F.league, c = lg.club, d = F.ensureDrama(lg), L = c.psr, was = L.owner, out = {};
	const played = new Set([ ...c.squad, ...c.bench ].map(p => p.name)), quiet = () => 0.99;
	const fresh = (form, amt) => { d.issues = []; d.log = []; d.fans = 70; d.board = 60; d.room = 70; d.lowRoom = 0; d.form = form; d.ownerAt = null; d.ownerPromise = false; L.owner = amt; };
	const own = () => d.issues.find(i => i.kind === "owner");
	fresh([ "L", "D", "L" ], 0); F.pressureAfterMatch(played, 0, 2, quiet);
	out.plain = { text: own() && own().text, board: d.board, head: d.paper && d.paper.head };
	F.pressureAfterMatch(played, 0, 1, quiet); out.again = d.issues.filter(i => i.kind === "owner").length;
	fresh([ "L", "D", "L" ], 2.5); F.pressureAfterMatch(played, 0, 2, quiet); out.paid = { text: own() && own().text, board: d.board };
	fresh([ "W", "D", "L" ], 0); F.pressureAfterMatch(played, 0, 2, quiet); out.notRun = !!own();
	// The answers: a promise lifts the board now and costs it if the next game is lost.
	fresh([ "L", "D", "L" ], 0); F.pressureAfterMatch(played, 0, 2, quiet);
	const b0 = d.board; out.note = F.resolveIssue(own().id, "promise"); out.promise = d.board - b0; out.gone = !own();
	const b1 = d.board; d.ownerAt = -10; F.pressureAfterMatch(played, 0, 1, quiet); out.broken = { fell: b1 - d.board, log: d.log.slice(-2).join(" | ") };
	fresh([ "L", "D", "L" ], 2.5); F.pressureAfterMatch(played, 0, 2, quiet);
	const b2 = d.board; F.resolveIssue(own().id, "squad"); out.squadPaid = d.board - b2;
	// A big win: his thanks.
	fresh([ "D", "W" ], 2.5); const b3 = d.board; F.pressureAfterMatch(played, 4, 0, quiet); out.thanks = { log: d.log.join(" | "), up: d.board > b3 - 1 && d.log.some(s => /sends his thanks/.test(s)) };
	// In bulk simulation: nothing from him.
	fresh([ "L", "D", "L" ], 0); F.bulkSimTest = true; F.pressureAfterMatch(played, 0, 2, quiet); F.pressureAfterMatch(played, 5, 0, quiet); F.bulkSimTest = false;
	out.bulk = { issue: !!own(), log: d.log.filter(s => /owner/i.test(s)).length };
	L.owner = was; fresh([], was); d.board = 65;
	return out;
});
check("a bad run: the owner wants to see you, in the League panel, and the board cool", /owner wants to see you/.test(ow.plain.text || "") && ow.plain.board < 60 && ow.plain.head === "OWNER SUMMONS THE BOSS", JSON.stringify(ow.plain));
check("with his money in, he says how much, and it costs more", /£[\d.]+m/.test(ow.paid.text || "") && ow.paid.board < ow.plain.board, JSON.stringify(ow.paid));
check("not again within three games; not without a real bad run", ow.again === 1 && !ow.notRun, JSON.stringify(ow));
check("promise him results: the board warm now, the problem is settled, and losing the next game costs it back", ow.promise > 0 && ow.gone && ow.broken.fell >= 5 && /promised the owner/.test(ow.broken.log), JSON.stringify(ow));
check("blame the squad he paid for: the board cool", ow.squadPaid < 0, JSON.stringify(ow.squadPaid));
check("a big win: the owner sends his thanks", ow.thanks.up, JSON.stringify(ow.thanks));
check("in a simulated run of matches he says nothing", !ow.bulk.issue && ow.bulk.log === 0, JSON.stringify(ow.bulk));
// His target (O4): set each summer from the squad's strength in the division, a step higher with his money in, shown
// in the Overview; at the halfway point, well below it, a warning (once), with the board cooling.
const tg = await page.evaluate(() => {
	const F = window.__ff, lg = F.league, d = F.ensureDrama(lg), keep = lg.clubStr.slice(), out = {};
	const me = F.yourStr();
	lg.clubStr = keep.map((v, i) => (i === 0 ? v : Math.min(5, Math.ceil(me) + 1))); out.weak = F.ownerSetTarget().key;
	lg.clubStr = keep.map((v, i) => (i === 0 ? v : 1)); out.strong = F.ownerSetTarget().key;
	lg.clubStr = keep.slice(); out.real = F.ownerSetTarget().key;
	// His money in: a step higher.
	lg.ownerTarget.key = "top6"; lg.ownerTarget.raised = false; lg.ownerOffer = 2; const budget = lg.club.budget, owned = lg.club.psr.owner;
	F.ownerTake(); out.raised = lg.ownerTarget.key; out.deal = F.lastDeal;
	lg.club.budget = budget; lg.club.psr.owner = owned;
	F.renderLeague(); const el = document.querySelector(".owner-target"); out.shown = el ? el.textContent : "";
	// The halfway point: the table as it stands (no games: you are where the names put you).
	const pos = F.standings().findIndex(r => r.id === 0) + 1, round = lg.round, mood = () => 0; out.pos = pos;
	d.log = []; d.board = 60; d.ownerAt = null;
	lg.ownerTarget = { season: lg.season, key: pos >= 5 ? "win" : "stay", raised: false, checked: false };
	F.ownerAfterMatch(d, "D", 1, 1); out.early = d.log.length;
	lg.round = lg.fixtures.length / 2;
	F.bulkSimTest = true; F.ownerAfterMatch(d, "D", 1, 1); F.bulkSimTest = false; out.bulk = d.log.length;
	F.ownerAfterMatch(d, "D", 1, 1); out.warn = d.log.join(" | "); out.board = d.board;
	F.ownerAfterMatch(d, "D", 1, 1); out.once = d.log.length;
	// On course: no warning.
	d.log = []; lg.ownerTarget = { season: lg.season, key: "stay", raised: false, checked: false }; F.ownerAfterMatch(d, "D", 1, 1); out.fine = d.log.length;
	lg.round = round; F.ownerSetTarget(); d.board = 65; F.renderLeague();
	return out;
});
check("the target follows the squad's strength: safety for the weakest, the title for the strongest", tg.weak === "stay" && tg.strong === "win" && !!tg.real, JSON.stringify(tg));
check("taking his money raises it a step, and you are told", tg.raised === "top4" && /now expects a top-four finish/.test(tg.deal), JSON.stringify(tg));
check("the target is shown in the Overview's next-match card", /The owner's target this season/.test(tg.shown), JSON.stringify(tg.shown));
check("at the halfway point, well below it: one warning, the board cool; none before halfway or in a simulated run", tg.pos >= 5 && tg.early === 0 && tg.bulk === 0 && /sent a warning/.test(tg.warn) && tg.board < 60 && tg.once === 1, JSON.stringify(tg));
check("on course at halfway: no warning", tg.fine === 0, JSON.stringify(tg));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
