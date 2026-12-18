// Run: node tests/players.mjs   (players on the pitch, 45e: the shooter after a miss and the team-mate who claps him,
// the scorer's celebration by his personality, the side that conceded, time-wasting late on, diving, and full time;
// the drawn parts measured on the rig, and none of them changes a match: the same seed gives the same match with
// them on or off)
import { launch, serve, tally, loaded, kickedOff, hostNoise, OUT } from "./_env.mjs";
const server = serve(8901), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK|Failed to load resource/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);
await page.click("#ovButton"); await kickedOff(page, { need3D: true });

// Where the parts of a posed rig are, in his own frame (x forward, y up).
const RIG = `(r => { const W = n => n.getWorldPosition(n.position.clone()), inv = r.root.matrixWorld.clone().invert(), L = n => W(n).applyMatrix4(inv), f = v => +v.toFixed(1), P = n => { const v = L(n); return [ f(v.x), f(v.y), f(v.z) ]; };
	return { hips: P(r.hips), head: P(r.head), ha: [ P(r.ha[0]), P(r.ha[1]) ], an: [ P(r.an[0]), P(r.an[1]) ], kn: [ P(r.kn[0]), P(r.kn[1]) ] }; })`;

// P2. After a miss: the shooter crouches, hands on his head; a big miss puts him on his knees; a team-mate claps.
const ms = await page.evaluate(rig => {
	const F = window.__ff, M = new Function(`return ${rig}`)(), out = {};
	out.stand = M(F.plProbe());
	out.crouch = M(F.plProbe({ plMiss: F.frame - 50, plMissN: 110, plBig: false }));
	out.knees = M(F.plProbe({ plMiss: F.frame - 150, plMissN: 300, plBig: true }));
	out.clap = M(F.plProbe({ plClap: F.frame - 40 }));
	out.after = M(F.plProbe({ plMiss: F.frame - 200, plMissN: 110, plBig: false }));
	F.plOff = true; out.off = M(F.plProbe({ plMiss: F.frame - 50, plMissN: 110 })); F.plOff = false;
	return out;
}, RIG);
const lowFeet = r => Math.max(r.an[0][1], r.an[1][1]) < 3.5;
check("a miss: he crouches (hips well down, both feet on the grass), hands up on his head", ms.crouch.hips[1] < ms.stand.hips[1] - 3.5 && lowFeet(ms.crouch) && ms.crouch.ha.every(h => h[1] > ms.crouch.head[1] - 3), JSON.stringify({ c: ms.crouch, s: ms.stand.hips }));
check("a big miss: down on his knees, hands on his head", ms.knees.kn.every(k => k[1] < 3) && ms.knees.ha.every(h => h[1] > ms.knees.head[1] - 3), JSON.stringify(ms.knees));
check("the team-mate's claps: both hands together in front of his chest", Math.abs(ms.clap.ha[0][2] - ms.clap.ha[1][2]) < 7 && ms.clap.ha.every(h => h[0] > 2 && h[1] > ms.clap.hips[1]), JSON.stringify(ms.clap.ha));
check("then he is up again; and none of it with the switch off", JSON.stringify(ms.after) === JSON.stringify(ms.stand) && JSON.stringify(ms.off) === JSON.stringify(ms.stand), JSON.stringify({ after: ms.after.hips, off: ms.off.hips }));
// Through the match: a shot from close in that goes wide; and one from 30 yards, which is no big miss.
const mr = await page.evaluate(() => {
	const F = window.__ff, out = {}, t = 0, gx = F.FW; F.calm();
	const p = F.players.find(q => q.team === t && q.role === "fwd"), mate = F.players.find(q => q.team === t && q.role === "mid");
	const shot = (x, y) => { p.x = x; p.y = y; mate.x = x - 120; mate.y = y + 60; mate.moan = 0; F.ball.lastBy = p; F.ball.shot = true; F.ball.kickedAt = F.frame - 30; F.ball.woodAt = -999; };
	shot(gx - 90, F.FH / 2 + 40); F.missReact(); out.close = { big: p.plBig, n: p.plMissN, clap: mate.plClap > 0 && mate.plClapTo === p };
	p.plMiss = undefined; shot(gx - 520, F.FH / 2); const gk = F.players.find(q => q.team === 1 && q.role === "gk"); gk.x = gx - 10; gk.y = F.FH / 2; F.missReact(); out.far = { big: p.plBig, n: p.plMissN };
	F.ball.shot = false; p.plMiss = undefined; F.missReact(); out.noShot = p.plMiss;
	return out;
});
check("a miss from close in is a big one, and the nearest team-mate claps him", mr.close.big && mr.close.n === 300 && mr.close.clap, JSON.stringify(mr));
check("a miss from far out with the keeper in goal is not; a ball out that was no shot brings nothing", !mr.far.big && mr.far.n === 110 && mr.noShot === undefined, JSON.stringify(mr));

// None of the drawing changes a match: the same seed, the same match (score, ball, log), with it on or left out. A
// held clock and a seeded Math.random (as crowd.mjs does); the match runs on autopilot.
const SEEDED = s0 => {
	let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5);
};
async function seededRun (off) {
	const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await c2.addInitScript(SEEDED, 4243);
	const p2 = await c2.newPage();
	await p2.goto(URL); await p2.waitForSelector("#ovButton");
	await p2.waitForFunction(() => window.__ff && window.__ffReseed && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	const r = await p2.evaluate(off => {
		const F = window.__ff; F.hold = true; F.plOff = off; window.__ffReseed(777); document.getElementById("ovButton").click();
		for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
		window.__ffReseed(99); F.autoPilot = true;
		const marks = [];
		// A miss put to it on the way (the ball's fields as they were straight after, so the match goes on unchanged).
		const miss = () => { const b = F.ball, k = [ b.lastBy, b.shot, b.kickedAt, b.woodAt ], p = F.players.find(q => q.team === 0 && q.role === "fwd"); b.lastBy = p; b.shot = true; b.kickedAt = F.frame - 20; b.woodAt = -999; F.missReact(); [ b.lastBy, b.shot, b.kickedAt, b.woodAt ] = k; };
		for (let i = 0; i < 9000 && F.state !== "full"; i++) {
			if (F.state === "half") { document.getElementById("ovButton").click(); }
			if (i === 700) { miss(); }
			F.step(1);
			if (i % 1000 === 999) { marks.push([ F.score.join("-"), Math.round(F.ball.x), Math.round(F.ball.y) ].join(" ")); }
		}
		return { score: F.score.slice(), marks, log: F.matchLog.map(e => `${e.min} ${e.kind} ${e.team}`), frame: F.frame, pl: { ...F.pl5 } };
	}, off);
	await c2.close();
	return r;
}
const on = await seededRun(false), offR = await seededRun(true);
check("with it on, the seeded match has its moments (misses)", on.pl.miss >= 1 && offR.pl.miss === 0, `${JSON.stringify(on.pl)} / ${JSON.stringify(offR.pl)}`);
check("the same seed, the same match with it on or off (score, ball, events)", JSON.stringify([ on.score, on.marks, on.log, on.frame ]) === JSON.stringify([ offR.score, offR.marks, offR.log, offR.frame ]), `on ${JSON.stringify(on.marks)} off ${JSON.stringify(offR.marks)}`);

check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
