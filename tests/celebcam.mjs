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
	{ name: "home, you score, knee slide to the corner", team: 0, style: 1 },
	{ name: "away, you score, run to the bench", team: 0, style: 7, away: true },
	{ name: "away, they score, aeroplane to the corner", team: 1, style: 2, away: true },
	{ name: "away, second half (ends swapped), you score, run to the bench", team: 0, style: 7, away: true, swap: true }
];
const errs = [];
for (const C of CASES) {
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
	await kickedOff(page, { need3D: !!C.cam3d });
	const r = await page.evaluate(C => {
		const F = window.__ff; F.autoPilot = true; F.hold = true;
		if (C.away) { F.awayTest(); }
		if (C.swap) { F.halfDone = true; }
		window.__ffBenchCeleb = C.style === 7; window.__ffPlainGoal = C.style !== 7; window.__ffCelebStyle = C.style === 7 ? 0 : C.style;
		F.calm(); const sc = F.score[0] + F.score[1];
		F.forceGoal(C.team); for (let i = 0; i < 80 && F.score[0] + F.score[1] === sc; i++) { F.step(1); }
		const ang = (p, ex, ey) => { const a = Math.atan2(p.y - ey, p.x - ex); let d = Math.abs(a - p.dir) % (Math.PI * 2); if (d > Math.PI) { d = Math.PI * 2 - d; } return d * 180 / Math.PI; };
		const out = { goal: F.score[0] + F.score[1] > sc, state: F.state, style: F.celeb && F.celeb.style, worst: 999, mates: [], inside: true, n: 0, close: 999 };
		for (let i = 0; i < 400 && F.state === "goal"; i++) {
			F.step(1);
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
			return { shot: F.G3.shot, cam: [ Math.round(x), Math.round(p.y), Math.round(p.z) ], eye: [ Math.round(ex), Math.round(ey) ] };
		});
		check("the 3D celebration shot stands where celebEye says, low on the grass", k.shot === "celeb" && Math.hypot(k.cam[0] - k.eye[0], k.cam[2] - k.eye[1]) < 200 && k.cam[1] < 60 && k.cam[1] > 20, JSON.stringify(k));
	}
	await ctx.close();
}
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
