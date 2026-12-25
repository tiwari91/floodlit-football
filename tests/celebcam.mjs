// Run: node tests/celebcam.mjs   The goal celebration camera shows the scorer's face, not his back. It stood out on
// the pitch in front of him, so his team-mates, who run in from the pitch and face him, had their backs to it (at an
// away ground, by the boards, all you saw were shirt numbers). Now it stands off to one side, low on the grass: the
// scorer turns to it and his team-mates are seen side-on or from the front, for either side scoring, at either end,
// at home or away, on a run to the corner or to the bench, and the camera never leaves the pitch.
import { launch, serve, tally, kickedOff } from "./_env.mjs";
const server = serve(8863), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const CASES = [
	{ name: "home, you score, run to the bench", team: 0, style: 7, cam3d: true },
	{ name: "home, they score, run to the bench", team: 1, style: 7 },
	{ name: "home, you score, run to the bench, reduced motion (it stays seated)", team: 0, style: 7, still: true },
	{ name: "home, you score, knee slide to the corner", team: 0, style: 1 },
	{ name: "away, you score, run to the bench", team: 0, style: 7, away: true },
	{ name: "away, they score, aeroplane to the corner", team: 1, style: 2, away: true },
	{ name: "away, second half (ends swapped), you score, run to the bench", team: 0, style: 7, away: true, swap: true }
];
const errs = [];
for (const C of CASES) {
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: C.still ? "reduce" : "no-preference" });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
	await kickedOff(page, { need3D: true });
	const r = await page.evaluate(C => {
		const F = window.__ff; F.autoPilot = true; F.hold = true;
		if (C.away) { F.awayTest(); }
		if (C.swap) { F.halfDone = true; }
		// Every step drawn, 1/60 s after the last by the page's clock, as in play: the bench comes out to meet him only when drawn.
		const real = performance.now.bind(performance); let clock = real(); performance.now = () => clock; const step = () => { clock += 1000 / 60; F.frameDt = 1000 / 60; F.step(1); F.drawTest(); };
		window.__ffBenchCeleb = C.style === 7; window.__ffPlainGoal = true; window.__ffCelebStyle = C.style === 7 ? 0 : C.style;
		F.calm(); const sc = F.score[0] + F.score[1];
		F.forceGoal(C.team); for (let i = 0; i < 80 && F.score[0] + F.score[1] === sc; i++) { step(); }
		const ang = (p, ex, ey) => { const a = Math.atan2(p.y - ey, p.x - ex); let d = Math.abs(a - p.dir) % (Math.PI * 2); if (d > Math.PI) { d = Math.PI * 2 - d; } return d * 180 / Math.PI; };
		const out = { goal: F.score[0] + F.score[1] > sc, state: F.state, style: F.celeb && F.celeb.style, worst: 999, mates: [], inside: true, n: 0, close: 999 };
		for (let i = 0; i < 400 && F.state === "goal"; i++) {
			step();
			const K = F.celeb, at = K.posedAt >= 0 ? K.posedAt : K.kneelAt >= 0 ? K.kneelAt + 70 : -1;   // (on his knees he slides on as he went: he turns once up)
			if (K.t > 45) { const [ ex, ey ] = F.celebEye(K); if (!(ex >= 0 && ex <= F.FW && ey >= 0 && ey <= F.FH)) { out.inside = false; out.outAt = [ Math.round(ex), Math.round(ey) ]; } }
			// From a second after he strikes his pose (or gets up off his knees), for a second.
			if (at >= 0 && K.t >= at + 60 && K.t < at + 120) {
				const h = K.hero, [ ex, ey ] = F.celebEye(K);
				out.worst = Math.min(out.worst, Math.round(ang(h, ex, ey))); out.n++;
				for (const q of F.players) { if (q.team === h.team && q !== h && Math.hypot(q.x - h.x, q.y - h.y) < 75) { out.mates.push(ang(q, ex, ey)); } }
				out.eye = [ Math.round(ex), Math.round(ey) ]; out.hero = [ Math.round(h.x), Math.round(h.y) ];
				// The mob keeps a body's width apart: no man inside another (12-19).
				const mob = F.players.filter(q => q.team === h.team && Math.hypot(q.x - h.x, q.y - h.y) < 75);
				for (let a = 0; a < mob.length; a++) { for (let b = a + 1; b < mob.length; b++) { out.close = Math.min(out.close, Math.hypot(mob[a].x - mob[b].x, mob[a].y - mob[b].y)); } }
			}
			if (at >= 0 && K.t >= at + 119) { break; }   // (held there: the 3D check below looks at this moment)
		}
		out.close = Math.round(out.close);
		out.mateMean = out.mates.length ? Math.round(out.mates.reduce((a, b) => a + b, 0) / out.mates.length) : null;
		out.mates = out.mates.length;
		const ahead = clock - real(); performance.now = () => real() + ahead;   // (its own clock again, from here on)
		return out;
	}, C);
	check(`${C.name}: the goal went in and he celebrated (style ${C.style})`, r.goal && r.n > 0 && r.style === C.style, JSON.stringify(r));
	check(`${C.name}: the scorer faces the camera (more than 100 degrees from looking at his back)`, r.worst > 100, JSON.stringify(r));
	check(`${C.name}: his team-mates round him are seen side-on or from the front, not from behind`, r.mateMean === null || r.mateMean >= 80, JSON.stringify(r));
	check(`${C.name}: nobody in the mob stands inside another man (at least 20 apart)`, r.close >= 20, JSON.stringify({ close: r.close, mates: r.mates }));
	check(`${C.name}: the camera stays on the pitch (not in a stand or behind the boards)`, r.inside, JSON.stringify(r));
	if (C.cam3d) {
		// The 3D camera is where celebEye says (once the manager's run, timed in real seconds, is over).
		const k = await page.evaluate(async () => {
			const F = window.__ff;
			for (let i = 0; i < 80 && F.G3.shot !== "celeb"; i++) { await new Promise(res => setTimeout(res, 100)); }
			const [ ex, ey ] = F.celebEye(F.celeb, 0), p = F.G3.cam.position, x = F.endsSwapped() ? F.FW - p.x : p.x;
			return { shot: F.G3.shot, cam: [ Math.round(x), Math.round(p.y), Math.round(p.z) ], eye: [ Math.round(ex), Math.round(ey) ], hero: [ Math.round(F.celeb.hero.x), Math.round(F.celeb.hero.y) ] };
		});
		// (On High the shot goes in on the scorer's face: then it stands about three metres from him, on the pitch.)
		const inClose = k.hero && Math.hypot(k.cam[0] - k.hero[0], k.cam[2] - k.hero[1]) < 200;
		check("the 3D celebration shot stands where celebEye says (or is in close on the scorer), low on the grass", k.shot === "celeb" && (inClose || Math.hypot(k.cam[0] - k.eye[0], k.cam[2] - k.eye[1]) < 200) && k.cam[1] < 60 && k.cam[1] > 20, JSON.stringify(k));
	}
	await ctx.close();
}
// In close on the scorer (High graphics): his face fills a good part of the picture for a second and more, all of his head is in
// it, nobody stands between him and the lens, he never leaves the picture, and the camera stays on the pitch and moves without a
// jump or a swing. Drawn step by step by the page's clock too: what a player sees, however fast this machine draws. With reduced motion it stays wide.
for (const C of [ { name: "aeroplane", style: 2, team: 0 }, { name: "knee slide", style: 1, team: 1 }, { name: "to the bench", style: 7, team: 0 }, { name: "to the bench, they score", style: 7, team: 1 }, { name: "reduced motion", style: 2, team: 0, still: true } ]) {
	const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, reducedMotion: C.still ? "reduce" : "no-preference" });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-gfx", "high"); } catch (e) { /* none */ } });
	const page = await ctx.newPage(); page.on("pageerror", e => errs.push("pageerror: " + e.message));
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton"); await kickedOff(page, { need3D: true });
	const r = await page.evaluate(async C => {
		const F = window.__ff, G = F.G3, T = window.THREE; F.autoPilot = true; F.hold = true; F.calm();
		let clock = performance.now(); performance.now = () => clock; const tick = () => { clock += 1000 / 60; F.frameDt = 1000 / 60; };
		window.__ffBenchCeleb = C.style === 7; window.__ffPlainGoal = true; window.__ffCelebStyle = C.style === 7 ? 0 : C.style;
		const sc = F.score[0] + F.score[1]; F.forceGoal(C.team); for (let i = 0; i < 80 && F.score[0] + F.score[1] === sc; i++) { F.step(1); }
		const out = { shots: 0, close: 0, near: 999, cut: 0, hidden: 0, off: 0, jump: 0, lost: 0, turn: 0 }, v = new T.Vector3(), dir = new T.Vector3(); let was = null, looked = null;
		for (let i = 0; i < 420 && F.state === "goal"; i++) {
			tick(); F.step(1); F.drawTest();
			for (let w = 0; w < 400 && F.celeb && F.celeb.t > 60 && G.shot === "boss"; w++) { was = null; tick(); F.drawTest(); }   // (the manager's run is timed by the clock, not the match: a cut there and back)
			if (G.shot !== "celeb") { was = null; continue; }
			out.shots++; const h = F.celeb.hero, rig = G.fig.rigOf.get(h), c = G.cam.position; if (!rig) { out.lost++; was = null; continue; }   // (not drawn: off the picture)
			const P = y => v.set(0.2, y, 0).applyMatrix4(rig.neck.matrixWorld).clone(), head = P(2.2), d = head.distanceTo(c); out.near = Math.min(out.near, d);
			G.cam.getWorldDirection(dir);
			if (was) { out.jump = Math.max(out.jump, was.distanceTo(c) / Math.max(40, d)); out.turn = Math.max(out.turn, dir.angleTo(looked) * 180 / Math.PI / G.cam.fov); } was = c.clone(); looked = dir.clone();
			const x = F.endsSwapped() ? F.FW - c.x : c.x; if (x < 0 || x > F.FW || c.z < 0 || c.z > F.FH) { out.off++; }
			if (d > 58) { continue; }
			out.close++; const a = P(-0.4).project(G.cam), b = P(4.6).project(G.cam); if (Math.max(Math.abs(a.x), Math.abs(b.x), Math.abs(a.y), Math.abs(b.y)) > 1) { out.cut++; }
			const lx = head.x - c.x, lz = head.z - c.z, L = Math.hypot(lx, lz);
			if (F.players.some(q => { const g = q !== h && G.fig.rigOf.get(q); if (!g) { return false; } const e = g.root.position, u = ((e.x - c.x) * lx + (e.z - c.z) * lz) / L; return u > 2 && u < L - 6 && Math.abs((e.x - c.x) * lz - (e.z - c.z) * lx) / L < 4; })) { out.hidden++; }
		}
		out.near = Math.round(out.near); out.jump = +out.jump.toFixed(2); out.turn = +out.turn.toFixed(3); return out;
	}, C);
	if (C.still) { check("reduced motion: the celebration stays on the wide shot", r.shots > 0 && r.close === 0, JSON.stringify(r)); }
	else {
		// (At the bench the others come round him: the shot then backs out early, so how long it lasts is not asked there.)
		const crowd = C.style === 7;
		if (crowd) { check(`${C.name}: the camera goes in on his face there too`, r.close >= 15, JSON.stringify(r)); }
		else { check(`${C.name}: the camera goes in on the scorer's face, two and a half to three and a half metres away, for a second or more`, r.close >= 55 && r.near >= 41, JSON.stringify(r)); }
		check(`${C.name}: in close all of his head is in the picture and nobody hides him`, r.shots > 0 && r.cut <= 2 && r.hidden <= (crowd ? 14 : 4), JSON.stringify(r));
		check(`${C.name}: it stays on the pitch and moves without a jump`, r.shots > 0 && r.off === 0 && r.jump < 0.45, JSON.stringify(r));
		check(`${C.name}: he never leaves the picture, and it does not swing (under a fifth of its height a frame)`, r.shots > 0 && r.lost === 0 && r.turn < 0.2, JSON.stringify(r));
	}
	await ctx.close();
}
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
