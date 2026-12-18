// Run: node tests/yourman.mjs   The player you control (45d): a clearer marker under him, with an arrow at the
// screen's edge when he is out of the picture; while you hold a pass, a glow under the man it will reach (the pass's
// own choice); warnings on his plate when he is tired or booked; on the subs screen each man's legs, rating so
// far and card; short notes on what you do; and none of it changes a match (the same seed gives the same score and events with it all on or left out).
import { launch, serve, tally, kickedOff, hostNoise, OUT } from "./_env.mjs";
const server = serve(8913), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const SHOTS = process.env.FF_UX_SHOTS || "";   // a folder for the screenshots looked at by hand (none by default)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK|Failed to load resource/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.waitForFunction(() => window.__ff, null, { timeout: 90000 });
await page.click("#ovButton"); await kickedOff(page, { need3D: true });
const shot = async (name, clip) => { await page.evaluate(() => window.scrollTo(0, 0)); const box = await page.locator("#pitch").boundingBox(); const c = clip || box; await page.screenshot({ path: `${OUT}/${name}.png`, clip: c }); if (SHOTS) { await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: c }); } };

// U1. The ring under your man in 3D has a dark edge outside and inside the amber, where the amber ring is; left
// out, the ring is as it was.
await page.waitForTimeout(600);
const r3 = await page.evaluate(async () => {
	const F = window.__ff, mk = F.G3.marks, d0 = F.drawn;
	await new Promise(r => setTimeout(r, 300));
	const out = { has: !!mk.meEdge, vis: !!(mk.meEdge && mk.meEdge.visible && mk.meIn.visible), drawn: F.ux6.edge > d0 };
	if (mk.meEdge) { out.same = mk.meEdge.position.distanceTo(mk.me.position) < 0.5 && Math.abs(mk.meEdge.scale.x - mk.me.scale.x) < 0.01; out.op = mk.meEdge.material.opacity; }
	F.uxOff = true; await new Promise(r => setTimeout(r, 300)); out.off = mk.meEdge.visible; F.uxOff = false;
	return out;
});
check("3D: a dark edge round the amber ring under your man, where the ring is", r3.has && r3.vis && r3.drawn && r3.same && r3.op >= 0.5, JSON.stringify(r3));
check("3D: with it left out, no edge", r3.off === false, JSON.stringify(r3));
// The overhead and TV cameras: an edge under the ring, and on TV a ring at all.
for (const cam of [ "top", "tv" ]) {
	const r = await page.evaluate(async cam => { const F = window.__ff; F.setCam(cam); const d0 = F.drawn; await new Promise(r => setTimeout(r, 400)); return { drawn: F.ux6.edge > d0, cam: F.camMode }; }, cam);
	check(`${cam === "top" ? "overhead" : "TV"} camera: your man's ring has its dark edge`, r.drawn && r.cam === cam, JSON.stringify(r));
}
await page.evaluate(() => window.__ff.setCam("3d")); await page.waitForTimeout(500);
await page.evaluate(() => { const F = window.__ff, me = F.human(); F.hold = true; F.ball.owner = null; F.ball.x = me.x + 120; F.ball.y = me.y + 30; });
await page.waitForTimeout(500); await shot("ux-u1");

// The arrow at the edge: your man taken out of the picture (the clock held, the camera on the ball at the other
// end): an amber arrow at the edge, on each camera; back in the picture, none.
const edge = async cam => page.evaluate(async cam => {
	const F = window.__ff, me = F.human(), wait = ms => new Promise(r => setTimeout(r, ms));
	F.setCam(cam); F.hold = true; F.calm();
	const far = F.FW * 0.1, near = F.FW * 0.9;
	F.ball.owner = null; F.ball.x = near; F.ball.y = F.FH / 2; F.ball.z = 0; F.ball.vx = F.ball.vy = 0;
	const was = [ me.x, me.y ]; me.x = far; me.y = F.FH * 0.9;
	await wait(1500); const d0 = F.drawn; await wait(300);
	const out = { cam: F.camMode, shown: F.ux6.arrow > d0, ax: Math.round(F.ux6.ax), ay: Math.round(F.ux6.ay) };
	me.x = F.ball.x - 40; me.y = F.FH / 2; await wait(1500); const d1 = F.drawn; await wait(300); out.back = F.ux6.arrow > d1;
	me.x = was[0]; me.y = was[1];
	return out;
}, cam);
for (const cam of [ "3d", "top", "tv" ]) {
	const e = await edge(cam);
	check(`${cam} camera: out of the picture, an arrow at the screen's edge points to him; back in it, none`, e.cam === cam && e.shown && !e.back, JSON.stringify(e));
	if (cam === "3d") {
		await page.evaluate(async () => { const F = window.__ff, me = F.human(); me.x = F.FW * 0.1; me.y = F.FH * 0.9; await new Promise(r => setTimeout(r, 1500)); });
		await shot("ux-u1-arrow");
	}
}
await page.evaluate(() => { const F = window.__ff; F.setCam("3d"); F.hold = false; });

// U2. The pass hint: with the ball, hold S, W or Q: a glow under the man that pass will reach and the ring on him
// (passPick, the choice the pass itself makes), and on letting go the ball goes to him. Just aiming, the ring is
// on the S pass's man.
const hint = async (key, kind, cam, name) => {
	await page.evaluate(cam => {
		// (in his own half, facing their goal)
		const F = window.__ff, me = F.human(); F.setCam(cam); F.hold = true; F.calm();
		const dir = F.attackX(0) > F.FW / 2 ? 1 : -1; me.x = F.FW / 2 - dir * F.FW * 0.08; me.y = F.FH * 0.42; me.dir = dir > 0 ? 0 : Math.PI; F.ball.owner = me; F.ball.x = me.x + 8; F.ball.y = me.y; F.ball.z = 0; F.ball.vx = F.ball.vy = 0;
	}, cam);
	await page.waitForTimeout(600);
	const aim = await page.evaluate(() => { const F = window.__ff, me = F.human(), d0 = F.drawn, s = F.passTarget(me); return { ring: F.passHint(me) === s, glow: F.ux6.glow >= d0 - 1 }; });
	await page.keyboard.down(key); await page.waitForTimeout(450);
	const held = await page.evaluate(kind => {
		const F = window.__ff, me = F.human(), want = F.passPick(me, kind);
		return { kind: F.passCharge && F.passCharge.kind, want: want && want.num, ring: F.passHint(me) === want, glow: F.ux6.glow >= F.drawn - 3 && F.ux6.glowAt === want, s: F.passTarget(me).num, vis3: !!(F.G3.marks.pickGlow && F.G3.marks.pickGlow.visible) };
	}, kind);
	if (name) { await shot(name); }
	await page.keyboard.up(key); await page.waitForTimeout(100);
	const to = await page.evaluate(() => { const F = window.__ff; return F.receiver && F.receiver.num; });
	return { aim, held, to };
};
for (const [ key, kind, cam ] of [ [ "KeyW", "through", "3d" ], [ "KeyS", "pass", "3d" ], [ "KeyQ", "long", "3d" ], [ "KeyW", "through", "top" ], [ "KeyW", "through", "tv" ] ]) {
	const h = await hint(key, kind, cam, kind === "through" && cam === "3d" ? "ux-u2" : null);
	check(`${cam}: just aiming, the ring is on the S pass's man, no glow`, h.aim.ring && !h.aim.glow, JSON.stringify(h));
	check(`${cam}: holding ${key.slice(3)} (${kind}), the glow and the ring are on the man that pass goes to, and it goes to him`, h.held.kind === kind && h.held.want && h.held.ring && h.held.glow && h.to === h.held.want && (cam !== "3d" || h.held.vis3), JSON.stringify(h));
}
await page.evaluate(() => { const F = window.__ff; F.setCam("3d"); F.hold = false; });

// U3. Warnings on your man's plate: tired (under the stamina where the battery shows), a red frame on his stamina
// strip and the battery by the plate; booked, a yellow card on the plate, flashing as you take him over and again
// as he goes into a tackle; fresh and clean, neither.
// A man with a name has them on his plate; one with none (a friendly's side) on a small strip of their own.
const warnFor = (cam, name) => page.evaluate(async ([ cam, name ]) => {
	const F = window.__ff, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
	F.setCam(cam); F.hold = true; F.calm();
	for (const p of F.players) { if (p.team === 0) { if (p.nameWas === undefined) { p.nameWas = p.name; } p.name = name ? p.nameWas || `Test ${p.num}` : ""; } }
	const me = F.human(), d0 = F.drawn; me.sta = 1; me.yellow = 0; await wait(300);
	out.clean = { tired: F.ux6.tiredAt > d0, card: F.ux6.cardAt > d0 };
	me.sta = 0.3; const d1 = F.drawn; await wait(300); out.tired = F.ux6.tiredAt > d1;
	me.sta = 1;
	// Booked men all round; take over another one: his card flashes.
	for (const p of F.players) { if (p.team === 0) { p.yellow = 1; } }
	const other = F.players.findIndex(p => p.team === 0 && p !== me && p.role !== "gk");
	F.ctrl = other; const d2 = F.drawn; await wait(300);
	out.card = F.ux6.cardAt > d2; out.flashNew = F.ux6.flashAt > d2;
	await wait(1900); const d3 = F.drawn; await wait(200); out.flashGone = !(F.ux6.flashAt > d3);
	F.human().lunge = 12; const d4 = F.drawn; await wait(300); out.flashTackle = F.ux6.flashAt > d4; F.human().lunge = 0;
	return out;
}, [ cam, name ]);
const warns = [];
for (const [ cam, name ] of [ [ "3d", true ], [ "3d", false ], [ "top", true ], [ "top", false ], [ "tv", true ], [ "tv", false ] ]) {
	const w = await warnFor(cam, name); warns.push(w);
	if (cam === "3d" && name) {   // for the eye: your man by the ball, tired and booked, just taken over (the card flashing)
		await page.evaluate(() => { const F = window.__ff, me = F.human(); F.calm(); me.x = F.ball.x - 30; me.y = F.ball.y + 20; me.sta = 0.3; me.yellow = 1; F.ux6.wCtrl = -1; });
		await page.waitForTimeout(700); await shot("ux-u3");
	}
	await page.evaluate(() => { const F = window.__ff; for (const p of F.players) { if (p.team === 0) { p.yellow = 0; p.sta = 1; } } });
	const what = `${cam}, ${name ? "on his plate" : "no name, on a strip of their own"}`;
	check(`${what}: fresh and not booked, no warnings`, !w.clean.tired && !w.clean.card, JSON.stringify(w));
	check(`${what}: tired, the warning`, w.tired, JSON.stringify(w));
	check(`${what}: booked, a yellow card, flashing as you take him over, then steady; again as he goes into a tackle`, w.card && w.flashNew && w.flashGone && w.flashTackle, JSON.stringify(w));
}
await page.evaluate(() => { const F = window.__ff; for (const p of F.players) { if (p.team === 0 && p.nameWas !== undefined) { p.name = p.nameWas; delete p.nameWas; } } F.setCam("3d"); F.hold = false; });

// U4. The subs screen: each man on the pitch shows a legs bar, his rating so far (the stands' running mark, 37c) and
// his card; a tired man's bar is red, a man who scored rates well. (His legs, booking and knock in words stay.)
await page.evaluate(() => { const F = window.__ff; F.hold = false; F.calm(); });
const subs = await page.evaluate(async () => {
	const F = window.__ff, out = {}, mine = F.players.filter(p => p.team === 0 && p.role !== "gk");
	for (const p of F.players) { if (p.team === 0) { p.nameWas = p.name; p.name = p.name || `Sub Test${p.num}`; } }   // (a friendly's men may have no names)
	const tired = mine[1], booked = mine[2], scorer = mine[mine.length - 1];
	tired.sta = 0.3; booked.yellow = 1; F.feelNote(scorer, "goals");
	F.openSubs(); await new Promise(r => setTimeout(r, 300));
	const rows = [ ...document.querySelectorAll("#subPanel .subcol:first-child button") ];
	const row = p => rows.find(b => b.querySelector("span").textContent.replace(/^[^A-Za-z]+/, "") === (p.name || "Player"));
	const info = p => { const b = row(p); if (!b) { return null; } const u = b.querySelector(".subux"); return u && { rate: u.querySelector(".rate").textContent, cls: u.querySelector(".rate").className, legs: u.querySelector(".legs i").style.background, card: !!u.querySelector(".ycard"), words: b.querySelector("small").textContent }; };
	out.n = rows.length; out.withInfo = rows.filter(b => b.querySelector(".subux .legs") && b.querySelector(".subux .rate")).length;
	out.tired = info(tired); out.booked = info(booked); out.scorer = info(scorer); out.want = F.ratingNow(scorer).toFixed(1);
	out.plain = info(mine[0]);
	return out;
});
await shot("ux-u4", await page.locator("#overlay .card").boundingBox().catch(() => null) || undefined);
check("the subs screen: every man on the pitch has a legs bar and his rating so far", subs.n >= 7 && subs.withInfo === subs.n, JSON.stringify(subs));
check("a tired man: his legs bar is red (and his words still say tired)", subs.tired && /255, 90, 74|ff5a4a/i.test(subs.tired.legs) && /tired/.test(subs.tired.words), JSON.stringify(subs.tired));
check("a booked man: his card shows", subs.booked && subs.booked.card && !subs.plain.card, JSON.stringify([ subs.booked, subs.plain ]));
check("a man who scored: a good rating, the same as the running mark", subs.scorer && subs.scorer.rate === subs.want && /good/.test(subs.scorer.cls) && Number(subs.plain.rate) < Number(subs.want), JSON.stringify([ subs.scorer, subs.plain ]));
await page.evaluate(() => { const F = window.__ff; F.closeSubs(); for (const p of F.players) { if (p.team === 0) { p.yellow = 0; p.sta = 1; p.name = p.nameWas; delete p.nameWas; } } F.resetFeel(); document.getElementById("ovButton").click(); });
await kickedOff(page);

// U5. Action notes: a late tackle of yours, a ball taken out of the air, a pass that cuts out three of them each get
// a short note in the corner; not again within a few seconds; the Action notes setting (on by default, in the menu
// and on the pause card) leaves them out.
const notes = await page.evaluate(async () => {
	const F = window.__ff, out = {}, me = F.human(), wait = ms => new Promise(r => setTimeout(r, ms)), free = () => { F.un.at = -1e9; F.un.last.pass = F.un.last.touch = F.un.last.late = -1e9; };
	out.on = F.notesOn(); out.btn = document.getElementById("notesBtn").textContent;
	F.setCam("3d"); F.hold = true; F.calm(); F.un.log.length = 0; free();
	const opp = F.players.find(p => p.team === 1 && p.role !== "gk");
	// A late tackle: he lunges and gives a foul away.
	opp.x = me.x + 20; opp.y = me.y; F.ball.owner = opp; F.ball.x = opp.x; F.ball.y = opp.y; F.ball.z = 0;
	me.lunge = 10; me.lungeCd = 30; F.step(1); F.commitFoul(me, opp, false, { yellow: 0, hurt: 0 }); F.step(1);
	out.late = F.un.kind; me.lunge = 0;
	const d0 = F.drawn; await wait(300); out.drawn = F.un.drawn > d0;
	// Straight after, another: no second note.
	F.calm(); F.ball.owner = opp; me.lunge = 10; me.lungeCd = 30; F.step(1); F.commitFoul(me, opp, false, { yellow: 0, hurt: 0 }); F.step(1); me.lunge = 0;
	out.again = F.un.log.length;
	// A ball out of the air: in the air by him one step, at his feet the next.
	F.calm(); free(); F.ball.owner = null; F.ball.x = me.x + 6; F.ball.y = me.y; F.ball.z = 22; F.ball.vx = F.ball.vy = 0; F.ball.vz = 0; F.step(1);
	F.ball.owner = me; F.ball.z = 0; F.step(1); out.touch = F.un.kind;
	// A pass through the lines: three of them between him and the man it is for, who takes it.
	F.calm(); free();
	const mate = F.players.find(p => p.team === 0 && p !== me && p.role !== "gk"), them = F.players.filter(p => p.team === 1 && p.role !== "gk").slice(0, 3);
	const dir = F.attackX(0) > F.FW / 2 ? 1 : -1;   // the way you attack
	me.x = F.FW / 2 - dir * F.FW * 0.2; me.y = F.FH * 0.5; mate.x = me.x + dir * 260; mate.y = me.y;
	them.forEach((q, i) => { q.x = me.x + dir * (60 + i * 60); q.y = me.y + (i % 2 ? 140 : -140); q.vx = q.vy = 0; });
	F.ball.owner = me; F.ball.x = me.x + 8; F.ball.y = me.y; F.ball.z = 0; F.step(1);
	F.passTest(me, mate);
	for (let i = 0; i < 240 && F.ball.owner !== mate; i++) { F.step(1); }
	F.step(1); out.passTo = F.ball.owner === mate; out.pass = F.un.kind;
	// The setting off: none.
	document.getElementById("notesBtn").click(); out.off = { on: F.notesOn(), btn: document.getElementById("notesBtn").textContent, saved: localStorage.getItem("ff-notes") };
	F.calm(); free(); const n0 = F.un.log.length, me2 = F.human(); F.ball.owner = opp; opp.x = me2.x + 20; opp.y = me2.y; me2.lunge = 10; me2.lungeCd = 30; F.step(1); F.commitFoul(me2, opp, false, { yellow: 0, hurt: 0 }); F.step(1); me2.lunge = 0;
	out.offNote = F.un.log.length > n0;
	document.getElementById("notesBtn").click(); out.back = F.notesOn();
	F.calm(); F.hold = false;
	return out;
});
check("Action notes are on by default, with a button in the menu", notes.on && notes.btn === "Action notes on", JSON.stringify(notes));
check("a late tackle of yours: a \"Late tackle\" note, drawn in the corner", notes.late === "late" && notes.drawn, JSON.stringify(notes));
check("not a second note straight after", notes.again === 1, JSON.stringify(notes));
check("a ball taken out of the air: \"Lovely touch\"", notes.touch === "touch", JSON.stringify(notes));
check("a pass that cuts out three of them, taken by your man: \"Great pass\"", notes.passTo && notes.pass === "pass", JSON.stringify(notes));
check("the setting off: saved, and no notes", !notes.off.on && notes.off.btn === "Action notes off" && notes.off.saved === "0" && !notes.offNote && notes.back, JSON.stringify(notes));
await page.evaluate(() => { const F = window.__ff; F.hold = true; F.un.at = F.un.last.pass = -1e9; F.actionNote("pass"); F.step(12); });
await page.waitForTimeout(250); await shot("ux-u5"); await page.evaluate(() => { window.__ff.hold = false; });
const quickNotes = await page.evaluate(async () => {
	const F = window.__ff; document.getElementById("pauseBtn").click(); await new Promise(r => setTimeout(r, 300));
	const b = [ ...document.querySelectorAll("#ovQuick button") ].find(x => /^Action notes/.test(x.textContent)); const t = b && b.textContent;
	document.getElementById("ovButton").click(); return { t, state: F.state };
});
check("the pause card's settings have Action notes too", quickNotes.t === "Action notes on", JSON.stringify(quickNotes));
await kickedOff(page);

// None of it changes a match: the same seed, the same match (score, ball, events) with it all on or left out. A
// held clock and a seeded Math.random (as crowd.mjs does); the match runs on autopilot, drawn every few steps on
// each camera so every part of it is drawn along the way.
const SEEDED = s0 => {
	let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5);
};
async function seededRun (off) {
	const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await c2.addInitScript(SEEDED, 4242);
	const p2 = await c2.newPage();
	await p2.goto(URL + "?test"); await p2.waitForSelector("#ovButton");
	await p2.waitForFunction(() => window.__ff && window.__ffReseed && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	const r = await p2.evaluate(off => {
		const F = window.__ff; F.hold = true; F.uxOff = off; window.__ffReseed(777); document.getElementById("ovButton").click();
		for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
		window.__ffReseed(99); F.autoPilot = true;
		const marks = [], cams = [ "3d", "top", "tv" ];
		for (let i = 0; i < 7000 && F.state !== "full"; i++) {
			if (F.state === "half") { document.getElementById("ovButton").click(); }
			F.step(1);
			if (i % 500 === 0) { F.setCam(cams[(i / 500) % 3]); }
			if (i % 8 === 0) { F.drawTest(); }
			if (i % 1000 === 999) { marks.push([ F.score.join("-"), Math.round(F.ball.x), Math.round(F.ball.y) ].join(" ")); }
		}
		return { score: F.score.slice(), marks, log: F.matchLog.length, frame: F.frame, edge: F.ux6.edge, notes: F.un.log.slice() };
	}, off);
	await c2.close();
	return r;
}
const on = await seededRun(false), offR = await seededRun(true);
check("in the seeded match, with it on it is drawn (and notes come); left out, not", on.edge >= 0 && offR.edge < 0 && on.notes.length > 0 && offR.notes.length === 0, `${on.edge} / ${offR.edge}, notes ${on.notes.join(",")} / ${offR.notes.join(",")}`);
check("the same seed, the same match with it on or left out (score, ball, events)", JSON.stringify([ on.score, on.marks, on.log, on.frame ]) === JSON.stringify([ offR.score, offR.marks, offR.log, offR.frame ]), `on ${JSON.stringify(on.marks)} off ${JSON.stringify(offR.marks)}`);

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
