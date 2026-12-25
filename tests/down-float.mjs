// Run: node tests/down-float.mjs   A man on the grass when the whistle goes gets up; nobody is walked about lying down.
// A slide that fouls a man stops play and often starts a flare-up with the slider in it. The slide's clock only ran
// in open play, and not for a man in a flare-up, so he stayed in the slide pose for the whole free-kick set-up and
// flare-up (three seconds and more) while the flare-up walked him over to the other man: drawn lying in the air
// above the grass, one boot up and the other leg under the turf, sliding along. Here: the slide ends, he gets up in
// the time a slide and its get-up take, and no one is moved while he is drawn down (a slide, the get-up or a fall).
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8874), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0 && window.__ff.G3 && window.__ff.G3.fig, null, { timeout: 90000 });

// kind: "flare" (the foul starts a flare-up with the slider in it), "free" (a free kick only), "fall" (a fouled man
// on the grass put in a flare-up). Steps the match frame by frame (with the flare-up's own tick) and poses him as
// drawn: how many frames he is drawn down (the body tipped over), and how far he is moved while he is.
const run = kind => page.evaluate(kind => {
	const F = window.__ff;
	F.hold = true; F.calm(); F.step(150);
	// open play again if those frames ended in a goal or a restart (a goal's celebration walks everyone about)
	for (let i = 0; i < 3000 && (F.state !== "play" || F.setPiece || F.restartWalk); i++) { F.step(1); }
	F.calm();
	const ctrl = F.players[F.ctrl];
	const man = F.outfield(1).filter(p => p !== F.ball.owner)[2];
	const vic = F.outfield(0).filter(p => p !== ctrl && p !== F.ball.owner).sort((a, b) => F.dist(a, man) - F.dist(b, man))[0];
	if (kind === "fall") {
		// he was fouled and is going down; a flare-up has him going for the man who did it
		man.fall = 55; man.vx = man.vy = 0;
		man.flare = 170; man.flareWith = vic; vic.flare = 170; vic.flareWith = man;
	} else {
		// five frames into a slide (as when it takes the man): the free kick, then the flare-up as commitFoul does it
		man.slideAI = 7; man.slideCd = 115; man.slideHit = true;
		F.awardFreeKick(0, vic, { quiet: true });
		if (kind === "flare") { F.flareUp(man, vic, false, "", { force: true, noCards: true, rnd: () => 0.99 }); }
	}
	let downF = 0, moved = 0, last = 0, x = man.x, y = man.y;
	for (let k = 0; k < 150; k++) {
		F.step(1); F.flareTick();
		const r = F.poseProbe(man, 1), tipped = Math.abs(r.root.rotation.z) > 0.35;
		if (tipped) { downF++; last = k; moved += Math.hypot(man.x - x, man.y - y); }
		x = man.x; y = man.y;
	}
	const out = { kind, downF, last, moved: +moved.toFixed(1), slideAI: man.slideAI, upT: man.upT || 0, flare: man.flare | 0, state: F.state };
	F.calm(); F.hold = false;
	return out;
}, kind);

const fl = await run("flare"), fk = await run("free"), fa = await run("fall");
// A slide is 12 frames and its get-up 14: from five frames in, about 21 frames on the grass.
check("a slider whose foul starts a flare-up is up again in the time a slide and its get-up take (not the whole flare-up)", fl.downF >= 5 && fl.downF <= 26 && fl.last <= 26, JSON.stringify(fl));
check("...and the flare-up does not walk him while he is down", fl.downF >= 5 && fl.moved < 0.5, JSON.stringify(fl));
check("a slider whose foul gives a free kick gets up during the set-up (not held down until the kick)", fk.downF >= 5 && fk.downF <= 26 && fk.last <= 26, JSON.stringify(fk));
check("...and is not moved while he is down", fk.downF >= 5 && fk.moved < 0.5, JSON.stringify(fk));
check("a fouled man in a flare-up is not walked over to it while he is still on the grass", fa.moved < 0.5 && fa.downF > 20, JSON.stringify(fa));
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
