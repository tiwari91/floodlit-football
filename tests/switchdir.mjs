// Run: node tests/switchdir.mjs   Switching, part two (see tests/switch.mjs for the first part):
//  - S or Tab with an arrow (stick, pad) held picks the team-mate that way from your man; with none held, the old pick.
//  - Assisted auto switch leaves your man alone while you steer him near the play.
//  - A ball about to reach a team-mate gives you him before he touches it (when your man is out of the race).
//  - After a switch the new man flashes and his name comes up.
// It also measures, on two minutes of seeded auto-pilot play (once hands off, once "steering"), how often control moves
// by itself and by which rule, and how early you get a team-mate the ball is arriving at (FF_SWITCH_MEASURE=1 prints it).
import { launch, serve, tally, hostNoise } from "./_env.mjs";
const server = serve(8792), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL);
await page.waitForSelector("#ovButton");
await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
const MEASURE = !!process.env.FF_SWITCH_MEASURE;
let r;

// Two minutes of auto-pilot play from a fixed seed. steer: count it as you steering all the time (steerAt kept fresh),
// which is what a player running his man about looks like to the switch rules.
const measure = (steer, seed) => page.evaluate(([ steer, seed ]) => {
	const F = window.__ff, rnd0 = Math.random;
	let s = seed >>> 0;
	Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
	try {
		// The same start every time: kick-off, fresh legs, nothing left over.
		F.hold = true; F.state = "play"; F.calm(); F.kickoff(0); F.autoPilot = true; F.timeLeft = 1e9; F.autoSwitchMode = "assisted"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0;
		for (const p of F.players) { p.sta = 1; p.sprintFuel = 1; p.sprintOut = false; }
		const N = 7200, kinds = {}, arrive = { early: 0, late: 0, lead: [], already: 0 };
		let playFrames = 0, ctrlSince = F.frame, prevOwner = F.ball.owner, prevRecv = null;
		for (let i = 0; i < N; i++) {
			if (steer) { F.steerAt = F.frame; }
			F.lastSwitchKind = "";
			const c0 = F.ctrl, recv0 = F.receiver;
			F.step(1);
			if (F.state === "play") { playFrames++; }
			if (F.ctrl !== c0) {
				const h = F.human(), o = F.ball.owner;
				const src = !prevOwner ? (F.ball.lastBy && F.ball.lastBy.team === 0 ? "ours" : "loose") : prevOwner.team === 1 ? "tackle" : prevOwner.role === "gk" ? "gk" : "mate";
				const k = F.lastSwitchKind || (o === h ? "touch-" + src : F.receiver === h ? "pass" : "other");
				kinds[k] = (kinds[k] || 0) + 1;
				ctrlSince = F.frame;
			}
			const o = F.ball.owner;
			// One of yours picks up a loose ball (not a pass of yours in flight): how long had he been yours by then?
			if (o && o.team === 0 && o.role !== "gk" && !prevOwner && !recv0 && F.state === "play" && F.human() === o) {
				if (F.ctrl !== c0) { arrive.late++; } else { const lead = F.frame - ctrlSince; if (lead > 120) { arrive.already++; } else { arrive.early++; arrive.lead.push(lead); } }
			}
			prevOwner = o; prevRecv = recv0;
		}
		for (let i = 0; i < 1500 && F.state === "goal"; i++) { F.step(1); }
		F.autoPilot = false; F.hold = false;
		const mins = playFrames / 3600, per = {};
		for (const k in kinds) { per[k] = +(kinds[k] / mins).toFixed(1); }
		const lead = arrive.lead, avg = lead.length ? +(lead.reduce((a, b) => a + b, 0) / lead.length).toFixed(1) : 0;
		return { mins: +mins.toFixed(2), perMin: per, arrive: { early: arrive.early, atTouch: arrive.late, alreadyYours: arrive.already, avgLeadFrames: avg }, state: F.state };
	} finally { Math.random = rnd0; }
}, [ steer, seed ]);

const runs = [], agg = {};
for (const seed of [ 11, 29, 47, 83 ]) {
	for (const steer of [ false, true ]) {
		const m = await measure(steer, seed);
		runs.push({ seed, steer, ...m });
		const a = agg[steer ? "steer" : "idle"] ||= { mins: 0, n: {}, early: 0, atTouch: 0, leadSum: 0 };
		a.mins += m.mins; a.early += m.arrive.early; a.atTouch += m.arrive.atTouch; a.leadSum += m.arrive.avgLeadFrames * m.arrive.early;
		for (const k in m.perMin) { a.n[k] = (a.n[k] || 0) + m.perMin[k] * m.mins; }
	}
}
if (MEASURE) {
	for (const k in agg) {
		const a = agg[k], per = {};
		for (const j of Object.keys(a.n).sort()) { per[j] = +(a.n[j] / a.mins).toFixed(1); }
		const auto = [ "idle", "near", "turnover", "rescue", "aggressive" ].reduce((t, j) => t + (a.n[j] || 0), 0);
		console.log("MEASURE", k, JSON.stringify({ mins: +a.mins.toFixed(1), autoPerMin: +(auto / a.mins).toFixed(1), perMin: per, teamMateArrivals: { early: a.early, atTouch: a.atTouch, avgFramesEarly: a.early ? +(a.leadSum / a.early).toFixed(1) : 0 } }));
	}
}
// Scripted: a ball rolling to a team-mate (d) from D away, your man (m) well out of the race. How many frames before
// d's first touch do you get him? (lead; 0 or less: only at the touch or never)
const handover = (o) => page.evaluate((o) => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = o.mode || "assisted"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0; F.steerSwitchDone = false;
	const mine = F.outfield(0), m = mine[2], d = mine[5];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; p.sta = 1; }
	F.outfield(1).forEach((p, i) => { p.x = FW - 60; p.y = 40 + 30 * i; });
	mine.forEach((p, i) => { if (p !== m && p !== d) { p.x = 60; p.y = 40 + 30 * i; } });
	d.x = FW * 0.45; d.y = FH / 2 + (o.dy || 0);
	m.x = d.x + (o.mx !== undefined ? o.mx : -40); m.y = d.y + (o.my !== undefined ? o.my : 260);
	// Rolling at d from ahead and a little to the side, fast enough to get there still moving.
	const ang = o.ang || 0.25, D = o.D;
	let v0 = 1; for (; v0 < 25; v0 += 0.1) { let v = v0, s = 0; while (v > 1.4) { s += v; v *= F.cond.roll; } if (s >= D) { break; } }
	F.ball.owner = null; F.ball.z = 0; F.ball.vz = 0; F.ball.x = d.x + Math.cos(ang) * D; F.ball.y = d.y + Math.sin(ang) * D;
	F.ball.vx = -Math.cos(ang) * v0; F.ball.vy = -Math.sin(ang) * v0; F.ball.lastBy = F.outfield(1)[0];
	F.ctrl = F.players.indexOf(m); F.possTeam = 1; F.lastSwitchKind = ""; F.steerAt = -1000;
	F.autoHold = 9999;   // only the ball-arriving ("near") rules may move control: the others wait out a long hold
	const f0 = F.frame, trace = []; let sw = -1, kind = "", touch = -1, who = null;
	for (let i = 0; i < 240; i++) {
		if (o.steer) { const h = F.human(); F.key("ArrowRight", false); F.key("ArrowLeft", false); F.key("ArrowUp", F.ball.y < h.y - 10); F.key("ArrowDown", F.ball.y > h.y + 10); F.steerAt = F.frame; }
		F.lastSwitchKind = "";
		F.step(1);
		if (sw < 0 && F.human() === d) { sw = F.frame - f0; kind = F.lastSwitchKind || "touch"; }
		if (o.trace && i % 8 === 0) { trace.push([ i, Math.round(F.ball.x), Math.round(F.ball.y), Math.round(F.ball.z), Math.round(d.x), Math.round(d.y), Math.round(F.timeToBall(d)), Math.round(F.timeToBall(m)), F.human() === d ? "D" : "m", F.receiver ? 1 : 0, F.switchCd ]); }
		if (F.ball.owner) { touch = F.frame - f0; who = F.ball.owner === d ? "d" : F.ball.owner === m ? "m" : F.ball.owner.team === 0 ? "mine" : "theirs"; break; }
	}
	for (const k of [ "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" ]) { F.key(k, false); }
	F.hold = false;
	return { sw, kind, touch, who, lead: sw >= 0 && touch >= 0 ? touch - sw : null, v0: +v0.toFixed(1), ...(o.trace ? { trace } : {}) };
}, o);
const hs = [];
for (const D of [ 150, 260, 380 ]) {
	for (const steer of [ false, true ]) {
		const r = await handover({ D, steer, trace: !!process.env.FF_TRACE });
		hs.push({ D, steer, ...r });
		if (MEASURE) { console.log("HANDOVER", JSON.stringify({ D, steer, ...r })); }
	}
}
check("a ball rolling to a team-mate, your man out of the race: you get the team-mate well before his first touch (a third of a second or more), and he gets it", hs.every(h => h.who === "d" && h.lead >= 20 && h.kind === "near"), JSON.stringify(hs.map(h => ({ D: h.D, steer: h.steer, sw: h.sw, touch: h.touch, who: h.who, kind: h.kind }))));

// Scripted, in the air: a long ball of theirs coming down on a team-mate (d) standing near where it lands, your man (m) far
// out of the race. You should get d while it comes down (nearEarly, judged from the landing spot), well before his first
// touch (a header or the ball at his feet), not at the touch.
const aerialHand = (o) => page.evaluate((o) => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "assisted"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0; F.steerSwitchDone = false;
	const mine = F.outfield(0), them = F.outfield(1), m = mine[2], d = mine[5], q = them[4];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; p.sta = 1; p.run = null; p.reactAt = 0; }
	them.forEach((p, i) => { p.x = FW - 60; p.y = 40 + 30 * i; });
	mine.forEach((p, i) => { if (p !== m && p !== d) { p.x = 60; p.y = 40 + 30 * i; } });
	d.x = FW * 0.42; d.y = FH / 2 + (o.dy || 0);
	m.x = d.x + (o.mx || -60); m.y = d.y + (o.my || 300);
	q.x = d.x + o.D; q.y = d.y - 60; q.dir = Math.PI;
	F.ball.owner = null; F.ball.z = 0; F.ball.vz = 0; F.ball.vx = F.ball.vy = 0; F.ball.x = q.x - 10; F.ball.y = q.y;
	F.loftTo(q, d.x + (o.off || 0), d.y + 10, 0, 1);
	q.x = FW - 60;   // (he jogs off: nobody of theirs near where it drops)
	F.ctrl = F.players.indexOf(m); F.possTeam = 1; F.lastSwitchKind = ""; F.steerAt = -1000; F.receiver = null;
	F.autoHold = 9999;   // only the ball-arriving ("near") rules may move control
	const f0 = F.frame, T = F.ball.landT; let sw = -1, kind = "", touch = -1, who = null, how = "";
	for (let i = 0; i < 240; i++) {
		// Steering: your man toward the team-mate, then, once you have the team-mate, him toward where the ball comes down
		// (and after it, as a player would).
		if (o.steer) {
			const h = F.human(), [ tx, ty ] = h === d ? (F.ball.z > 4 && F.ball.landT > 0 ? [ F.ball.landX, F.ball.landY ] : [ F.ball.x, F.ball.y ]) : [ d.x, d.y ];
			F.key("ArrowRight", tx > h.x + 8); F.key("ArrowLeft", tx < h.x - 8); F.key("ArrowUp", ty < h.y - 8); F.key("ArrowDown", ty > h.y + 8); F.steerAt = F.frame;
		}
		F.lastSwitchKind = "";
		F.step(1);
		if (sw < 0 && F.human() === d) { sw = F.frame - f0; kind = F.lastSwitchKind || "touch"; }
		const by = F.ball.lastBy;
		if (F.ball.owner || (by && by !== q)) { touch = F.frame - f0; const w = F.ball.owner || by; who = w === d ? "d" : w === m ? "m" : w.team === 0 ? "mine" : "theirs"; how = F.ball.owner ? "feet" : "head"; break; }
	}
	for (const k of [ "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" ]) { F.key(k, false); }
	F.hold = false;
	return { T, sw, kind, touch, who, how, lead: sw >= 0 && touch >= 0 ? touch - sw : null };
}, o);
const ah = [];
for (const [ D, off, steer ] of [ [ 420, 0, false ], [ 520, 30, false ], [ 420, -25, true ], [ 600, 0, true ] ]) {
	const r = await aerialHand({ D, off, steer });
	ah.push({ D, off, steer, ...r });
	if (MEASURE) { console.log("AERIAL HANDOVER", JSON.stringify({ D, off, steer, ...r })); }
}
check("a high ball coming down on a team-mate, your man out of the race: you get him as it drops (about a third to two-thirds of a second before his first touch, not as it is struck), and he gets it", ah.every(h => h.who === "d" && h.lead >= 18 && h.lead <= 48 && h.sw > 5 && h.kind === "near"), JSON.stringify(ah.map(h => ({ D: h.D, steer: h.steer, T: h.T, sw: h.sw, touch: h.touch, who: h.who, how: h.how, kind: h.kind }))));

// Direction switching. A carrier (q) on the right; your man (m) in the middle; team-mates: u straight up the screen from m,
// w down and well wide of straight down (outside the cone), b behind the carrier's line on the left (the best defender).
const dirScene = (o) => page.evaluate((o) => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.hold = true; F.state = "play"; F.calm(); F.autoSwitchMode = "manual"; F.step(80);   // past the window in which a press cycles on from the last one
	F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "assisted"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 9999;
	const mine = F.outfield(0), q = F.outfield(1)[3], m = mine[2], u = mine[4], w = mine[6], b = mine[5];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; }
	F.outfield(1).forEach((p, i) => { if (p !== q) { p.x = FW - 60; p.y = 40 + 30 * i; } });
	mine.forEach((p, i) => { if (![ m, u, w, b ].includes(p)) { p.x = 60; p.y = 40 + 30 * i; } });
	q.x = FW * 0.55; q.y = FH / 2; F.ball.owner = q; F.ball.x = q.x - 18; F.ball.y = q.y; F.ball.z = 0; F.ball.vx = F.ball.vy = 0;
	m.x = FW * 0.45; m.y = FH / 2 + 60;
	u.x = m.x + 20; u.y = m.y - 260;                 // up: in the cone
	w.x = m.x + 230; w.y = m.y + 150;                // down and right: outside a cone straight down
	b.x = q.x - 90; b.y = q.y + 10;                  // goal-side of the carrier: the best defender
	F.ctrl = F.players.indexOf(m); F.possTeam = 1;
	for (const k of [ "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" ]) { F.key(k, false); }
	const name = p => (p === u ? "u" : p === w ? "w" : p === b ? "b" : p === m ? "m" : "other");
	const plain = name(F.nextSwitchTarget());
	if (o.key) { F.key(o.key, true); }
	const preview = name(F.nextSwitchTarget());
	if (o.press) { F.press(o.press); F.release(o.press); }
	const got = name(F.human());
	let second = null;
	if (o.again) { F.step(2); F.press(o.press); F.release(o.press); second = name(F.human()); }
	for (const k of [ "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" ]) { F.key(k, false); }
	F.hold = false;
	return { plain, preview, got, second };
}, o);
r = await dirScene({ key: "ArrowUp", press: "KeyS" });
check("S with up held: the team-mate up the screen from your man (not the best defender), and the S marker showed him first", r.plain === "b" && r.preview === "u" && r.got === "u", JSON.stringify(r));
r = await dirScene({ key: "ArrowUp", press: "Tab" });
check("Tab with up held: the same", r.got === "u", JSON.stringify(r));
r = await dirScene({ key: "ArrowDown", press: "KeyS" });
check("S with a direction nobody is in: the usual pick (the best defender)", r.preview === "b" && r.got === "b", JSON.stringify(r));
r = await dirScene({ press: "KeyS", again: true });
check("S with no direction: the best defender, and pressing again moves on to the next best", r.preview === "b" && r.got === "b" && r.second && r.second !== "b", JSON.stringify(r));

// Assisted: steering your man near the play, no auto switch takes him, even straight after the ball is lost
// (unless a team-mate wins the ball: then he is yours by the first-touch rule).
const steerNear = (o) => page.evaluate((o) => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "assisted"; F.manualLock = 0; F.switchCd = 0; F.autoHold = 0; F.steerSwitchDone = false;
	const mine = F.outfield(0), q = F.outfield(1)[3], m = mine[2], d = mine[5];
	for (const p of F.players) { p.vx = p.vy = 0; p.lunge = 0; p.lungeCd = 0; p.kickCd = 0; p.sta = 1; }
	F.outfield(1).forEach((p, i) => { if (p !== q) { p.x = FW - 60; p.y = 40 + 30 * i; } });
	mine.forEach((p, i) => { if (p !== m && p !== d) { p.x = 60; p.y = 40 + 30 * i; } });
	q.x = FW * 0.5; q.y = FH / 2; q.dir = Math.PI;
	m.x = q.x - 60; m.y = q.y + 150;   // near the play, coming across
	d.x = q.x - 70; d.y = q.y + 10;    // better placed: goal-side
	const pin = () => { F.ball.owner = q; q.x = FW * 0.5; q.y = FH / 2; q.vx = q.vy = 0; F.ball.x = q.x - 18; F.ball.y = q.y; F.ball.z = 0; F.ball.vx = F.ball.vy = 0; };
	pin(); F.ctrl = F.players.indexOf(m); F.possTeam = 1; F.lastSwitchKind = "";
	if (o.turnover) { F.turnover(); }
	const kinds = []; let moved = 0;
	for (let i = 0; i < o.frames; i++) {
		pin();
		const h = F.human();
		if (o.steer) { F.key("ArrowUp", q.y < h.y - 8); F.key("ArrowDown", q.y > h.y + 8); F.key("ArrowRight", q.x > h.x + 8); F.key("ArrowLeft", q.x < h.x - 8); }
		else if (o.letGoAt !== undefined && i === 0) { F.steerAt = F.frame - o.letGoAt; }
		F.lastSwitchKind = ""; const f0 = F.frame;
		F.step(1);
		if (F.human() !== h) { const won = F.human().gotAt > f0; if (won) { kinds.push("won"); } else { moved++; kinds.push(F.lastSwitchKind || "other"); } }
	}
	for (const k of [ "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight" ]) { F.key(k, false); }
	F.hold = false;
	return { moved, kinds, dist: Math.round(Math.hypot(m.x - q.x, m.y - q.y)) };
}, o);
r = await steerNear({ steer: true, frames: 120 });
check("Assisted, steering your man near the play: no auto switch in two seconds", r.moved === 0, JSON.stringify(r));
r = await steerNear({ steer: true, frames: 120, turnover: true });
check("Assisted, steering your man near the play just after the ball is lost: no turnover switch", r.moved === 0, JSON.stringify(r));
r = await steerNear({ steer: false, frames: 30, letGoAt: 10 });
// (A team-mate closing on the carrier can still be handed over by the "near" rule: he is about to engage, yours is not.)
check("Assisted, keys let go a moment ago (between two runs): no idle switch in that second", !r.kinds.includes("idle"), JSON.stringify(r));
r = await steerNear({ steer: false, frames: 60, letGoAt: 1000 });
check("Assisted, hands off for good: the clearly better man is still given to you (idle)", r.moved === 1 && r.kinds[0] === "idle", JSON.stringify(r));

// After a switch: the new man flashes (a ring closing in on him, his own ring swelling) and, in 3D, his plate shows his name.
const fl = await page.evaluate(async () => {
	const F = window.__ff, FW = F.FW, FH = F.FH;
	F.hold = true; F.state = "play"; F.calm(); F.timeLeft = 1e9; F.freeze = 0; F.autoSwitchMode = "manual"; F.manualLock = 0; F.switchCd = 0;
	const q = F.outfield(1)[3]; F.ball.owner = q; F.ball.x = q.x - 18; F.ball.y = q.y;
	const before = F.human();
	F.press("KeyS"); F.release("KeyS");
	const after = F.human(), f0 = F.switchFlashOf();
	F.step(8);
	const f1 = F.switchFlashOf();
	// The page draws meanwhile (the clock held): the plate notices the new man on its next draw. Up to 3 s for one,
	// on a busy machine.
	let plate = null;
	if (F.view3D) { const t0 = performance.now(); while (!(plate = F.plateFull()) && performance.now() - t0 < 3000) { await new Promise(r => setTimeout(r, 50)); } }
	F.step(60);
	const f2 = F.switchFlashOf();
	F.hold = false;
	return { switched: before !== after, onNew: f0.p === after, ring0: f0.ring, ring1: f1.ring, pulse1: +f1.pulse.toFixed(2), ring2: f2.ring && f2.age >= 60, plate, view3D: F.view3D };
});
check("after a switch the new man flashes: a ring on him at once, his ring swells, and both are gone a second later", fl.switched && fl.onNew && fl.ring0 && fl.ring1 && fl.pulse1 > 0.3 && !fl.ring2, JSON.stringify(fl));
check("after a switch his plate shows his name (3D; 2D shows it always)", fl.plate === null || fl.plate === true, JSON.stringify(fl));

check("measurement runs play out cleanly", runs.every(r => r.state === "play" || r.state === "goal") && errs.length === 0, JSON.stringify(runs) + " " + errs.join(" | "));

await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
