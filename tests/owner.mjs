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
	F.ownerReset(); F.tlcLast = -1e9;
	F.score[0] = 0; F.score[1] = 2; F.timeLeft = F.matchLen * 0.1;
	for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); }
	out.close = F.ownerFx.left;
	F.score[1] = 3; F.timeLeft = F.matchLen * 0.5;
	for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); }
	out.early = F.ownerFx.left;
	F.timeLeft = F.matchLen * 0.1;
	for (let i = 0; i < 60; i++) { F.ownerTick(); F.step(1); }
	out.left = F.ownerFx.left; out.cut = F.tlcNow && F.tlcNow.owner;
	await new Promise(r => setTimeout(r, 7000));
	out.gone = F.ownerFx.gone; out.rig = !!F.ownerRig();
	F.score[1] = 0; F.timeLeft = F.matchLen * 0.5;
	return out;
});
check("two down late, or three down at half-time: he stays", !lv.close && !lv.early, JSON.stringify(lv));
check("three down late: he gets up and leaves, the cut goes to him", lv.left && lv.cut === "leave", JSON.stringify(lv));
check("then his seat is empty", lv.gone && !lv.rig, JSON.stringify(lv));
// Not in a friendly or a watched fixture, and nothing in the match itself changes.
const fr = await page.evaluate(() => { const F = window.__ff; F.ownerReset(); const sc = F.score.slice(); F.ownerGoal(0); F.ownerTick(); return { sc, after: F.score.slice() }; });
check("his reactions leave the score alone", JSON.stringify(fr.sc) === JSON.stringify(fr.after), JSON.stringify(fr));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
