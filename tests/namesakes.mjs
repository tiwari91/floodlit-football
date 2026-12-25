// Run: node tests/namesakes.mjs   Two of your players with one name (it happened: two "J. Dunmore") are two men:
// every move is by the player's id, so selling, loaning, releasing, renewing or taking a bid for one leaves the
// other as he was, and a match's goals, minutes and ratings go to the man who earned them. A save from before
// players had ids still loads: each player is given one, and nothing else about him changes.
import { launch, serve, tally, hostNoise } from "./_env.mjs";
const server = serve(8881), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const errs = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
await page.goto(URL); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 60000 });

// In the page: make two bench men namesakes ("J. Dunmore", both 20, so either could go on loan), and a copy of a
// man without the fields a move may change, to see that the other one is untouched.
await page.evaluate(() => {
	const F = window.__ff;
	window.N = {
		pair () {
			const c = F.league.club, a = c.bench[0], b = c.bench[1];
			for (const p of [ a, b ]) { p.name = "J. Dunmore"; p.age = 20; p.contract = 2; p.morale = 70; p.listed = false; p.leaving = ""; p.wantsOut = false; }
			F.league.bidsIn = [];
			return [ a, b ];
		},
		snap: p => JSON.stringify(p),
		all: () => { const c = F.league.club; return [ ...c.squad, ...c.bench ]; }
	};
});

const moves = await page.evaluate(() => {
	const F = window.__ff, N = window.N, c = F.league.club, out = { open: F.windowOpen() };
	// Sold.
	let [ a, b ] = N.pair(); let keep = N.snap(b);
	F.sellPlayer(a.id, 1, F.league.members.find(id => id !== 0));
	out.sell = { aGone: !N.all().includes(a), bKept: N.all().includes(b), bSame: N.snap(b) === keep };
	// Loaned out.
	[ a, b ] = N.pair(); keep = N.snap(b);
	F.loanOut(a.id);
	out.loan = { aOut: (c.loanedOut || []).some(L => L.pl === a) && !N.all().includes(a), bKept: N.all().includes(b) && !(c.loanedOut || []).some(L => L.pl === b), bSame: N.snap(b) === keep };
	// Released (from the bench).
	[ a, b ] = N.pair(); keep = N.snap(b);
	F.releasePlayer(a.id);
	out.release = { aGone: !N.all().includes(a), bKept: c.bench.includes(b), bSame: N.snap(b) === keep };
	// A new contract.
	[ a, b ] = N.pair(); keep = N.snap(b); c.budget = 50;
	F.renewPlayer(a.id);
	out.renew = { aLonger: a.contract > 2, bSame: N.snap(b) === keep };
	// A bid for one of them, accepted from the Transfers list (its own Accept button).
	[ a, b ] = N.pair(); keep = N.snap(b);
	F.league.bidsIn = [ { id: a.id, name: a.name, club: F.league.members.find(id => id !== 0), fee: 2 } ];
	F.renderLeagueTest();
	const btn = [ ...document.querySelectorAll("#bidsIn button") ].find(x => x.textContent === "Accept");
	if (btn) { btn.click(); }
	out.bid = { button: !!btn, aGone: !N.all().includes(a), bKept: N.all().includes(b), bSame: N.snap(b) === keep };
	// And the ids: every one of your players has his own.
	const ids = [ ...N.all(), ...(c.loanedOut || []).map(L => L.pl), ...(c.academy || []) ].map(p => p.id);
	out.ids = { n: ids.length, unique: new Set(ids).size === ids.length, all: ids.every(x => typeof x === "string" && x.length > 2) };
	return out;
});
console.log("moves:", JSON.stringify(moves));
check("the transfer window is open for the moves", moves.open);
check("selling one of two namesakes sells him, and the other stays as he was", moves.sell.aGone && moves.sell.bKept && moves.sell.bSame, JSON.stringify(moves.sell));
check("loaning one out loans him, and the other stays as he was", moves.loan.aOut && moves.loan.bKept && moves.loan.bSame, JSON.stringify(moves.loan));
check("releasing one releases him, and the other stays as he was", moves.release.aGone && moves.release.bKept && moves.release.bSame, JSON.stringify(moves.release));
check("a new deal for one goes to him only", moves.renew.aLonger && moves.renew.bSame, JSON.stringify(moves.renew));
check("accepting a bid for one (from the list) sells him, and the other stays as he was", moves.bid.button && moves.bid.aGone && moves.bid.bKept && moves.bid.bSame, JSON.stringify(moves.bid));
check("every player of yours has his own id", moves.ids.unique && moves.ids.all && moves.ids.n > 15, JSON.stringify(moves.ids));

// A match: two namesakes in the eleven and a third on the bench; one of the two scores. The goal is his, the game is
// on both their records, and the one on the bench who never came on has no game added.
const after = await page.evaluate(() => {
	const F = window.__ff;
	F.readyTest(); F.state = "play"; F.freeze = 0;
	const c = F.league.club, all = [ ...c.squad, ...c.bench ], mine = F.outfield(0);
	const sc = mine[mine.length - 1], other = mine[0];   // forceGoal's scorer is the last of your outfield men
	const a = all.find(p => p.id === sc.pid), b = all.find(p => p.id === other.pid), z = c.bench.find(p => p.pos !== "gk");
	if (!a || !b || !z) { return { none: true, pids: mine.map(p => p.pid) }; }
	for (const p of [ a, b, z ]) { p.name = "J. Dunmore"; p.goals = 0; p.apps = 0; }
	for (const p of [ sc, other ]) { p.name = "J. Dunmore"; }
	F.forceGoal(0);
	for (let i = 0; i < 400 && F.state !== "goal"; i++) { F.step(1); }
	const scored = F.state === "goal";
	F.state = "paused"; F.timeLeft = 1; F.simulateMine();
	return { scored, state: F.state, a: { goals: a.goals, apps: a.apps }, b: { goals: b.goals, apps: b.apps }, z: { goals: z.goals, apps: z.apps } };
});
console.log("after the match:", JSON.stringify(after));
check("a namesake's goal is his, not his namesake's", after.scored && after.a.goals === 1 && after.b.goals === 0 && after.z.goals === 0, JSON.stringify(after));
check("both namesakes in the eleven have the game; the one on the bench who never came on has not", after.a && after.a.apps === 1 && after.b.apps === 1 && after.z.apps === 0, JSON.stringify(after));

// An old save: no player has an id. It loads, every player gets one (each his own), and nothing else changes.
const old = await page.evaluate(() => {
	const F = window.__ff;
	const raw = JSON.parse(localStorage.getItem("ff-league")), c = raw.club;
	const lists = cl => [ ...(cl.squad || []), ...(cl.bench || []), ...(cl.academy || []), ...(cl.market || []), ...(cl.loanedOut || []).map(L => L.pl) ];
	// Two of them share a name, as in the old saves that showed the problem.
	c.bench[0].name = c.bench[1].name = "J. Dunmore";
	for (const p of lists(c)) { delete p.id; }
	localStorage.setItem("ff-league", JSON.stringify(raw));
	const strip = cl => lists(cl).map(p => { const q = { ...p }; delete q.id; return JSON.stringify(q); });
	return { before: strip(c), n: lists(c).length };
});
await page.reload(); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 60000 });
const loaded = await page.evaluate(() => {
	const c = window.__ff.league.club, lists = [ ...(c.squad || []), ...(c.bench || []), ...(c.academy || []), ...(c.market || []), ...(c.loanedOut || []).map(L => L.pl) ];
	const ids = lists.map(p => p.id);
	return { n: lists.length, ids: { all: ids.every(x => typeof x === "string" && x.length > 2), unique: new Set(ids).size === ids.length }, after: lists.map(p => { const q = { ...p }; delete q.id; return JSON.stringify(q); }), dunmores: lists.filter(p => p.name === "J. Dunmore").map(p => p.id) };
});
const changed = loaded.after.filter((s, i) => s !== old.before[i]);
console.log("old save:", JSON.stringify({ n: [ old.n, loaded.n ], ids: loaded.ids, dunmores: loaded.dunmores, changed: changed.length }));
check("an old save without ids loads, and every player in it gets his own id (the two namesakes too)", loaded.n === old.n && loaded.ids.all && loaded.ids.unique && loaded.dunmores.length >= 2 && new Set(loaded.dunmores).size === loaded.dunmores.length, JSON.stringify({ n: [ old.n, loaded.n ], ids: loaded.ids, dunmores: loaded.dunmores }));
check("and nothing else about any player changes", changed.length === 0, changed.slice(0, 2).join(" | "));
// After loading, the namesakes are still two men: releasing one (the window may be shut by now) leaves the other.
const oldMove = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, [ a, b ] = c.bench, keep = JSON.stringify(b);
	F.releasePlayer(a.id);
	const all = [ ...c.squad, ...c.bench ];
	return { names: a.name === b.name, aGone: !all.includes(a), bSame: all.includes(b) && JSON.stringify(b) === keep };
});
check("and in the loaded save, releasing one namesake leaves the other as he was", oldMove.names && oldMove.aGone && oldMove.bSame, JSON.stringify(oldMove));

check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
