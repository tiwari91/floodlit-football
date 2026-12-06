// Run: node tests/ceremony-pose.mjs   The medal ceremony looks like one: the men waiting stand upright and
// relaxed, each in his own pose and well apart; the line steps up at a walk; the steps are climbed a foot to a
// tread; the presenter and the player shake hands; and the player turns to the crowd with his medal.
// Everything is measured on the drawn figures (their joints in the 3D scene), frame by frame, as it plays.
// FF_SHOTS=<dir> also saves pictures of each part (and sheets of them, if ffmpeg is there).
import { spawnSync } from "node:child_process";
import { launch, serve, sleep, tally, hostNoise } from "./_env.mjs";
const server = serve(8840), URL = server.url;
process.on("exit", () => server.stop());
const { check, done } = tally();
const browser = await launch();
const SHOTS = process.env.FF_SHOTS || "";
const snap = async (page, path) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.locator("#pitchwrap").screenshot({ path }); };

const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 200)); } });
await page.addInitScript(() => { localStorage.setItem("ff-cam2", "tv"); localStorage.setItem("ff-gfx", "high"); });
await page.goto(URL); await page.waitForSelector("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 120000 });
await page.evaluate(() => window.__ff.setGfx("high"));
await page.click("#ovButton");
for (let half = 0; half < 3; half++) {   // (both halves cut short, as tests/ceremony.mjs does)
	await page.waitForFunction(() => [ "play", "half", "full" ].includes(window.__ff.state), null, { timeout: 120000 });
	const st = await page.evaluate(() => window.__ff.state);
	if (st === "full") { break; }
	if (st === "half") { await page.click("#ovButton"); await page.waitForFunction(() => window.__ff.state === "play", null, { timeout: 30000 }); }
	await page.evaluate(() => { const F = window.__ff; F.timeLeft = 0.05; for (let i = 0; i < 2000 && F.state === "play"; i++) { F.step(1); } });
	await page.waitForFunction(() => window.__ff.state !== "play", null, { timeout: 120000 });
}
await page.waitForFunction(() => window.__ff.state === "full", null, { timeout: 30000 });
await sleep(800);

// The recorder, in the page: every drawn frame for `secs` seconds from ceremony time `from`, each of our men and
// the presenter: where his feet, hips, neck, head, shoulders and hands are in the world, and his arm and head angles.
await page.evaluate(() => {
	window.__cerRec = (from, secs) => new Promise(res => {
		const F = window.__ff, T = window.THREE, V = new T.Vector3(), out = [];
		const at = o => { o.getWorldPosition(V); return [ +V.x.toFixed(3), +V.y.toFixed(3), +V.z.toFixed(3) ]; };
		F.ceremonySeek(from);
		let d0 = F.drawn;
		const t0 = performance.now();
		function tick () {
			const info = F.ceremonyInfo();
			if (!info.on || performance.now() - t0 > secs * 1000) { res(out); return; }
			if (F.drawn !== d0 && F.G3.fig && F.G3.fig.rigOf) {
				d0 = F.drawn;
				const men = [];
				for (const [ p, r ] of F.G3.fig.rigOf) {
					const mine = p.team === 0, pres = p === F.officials[0];
					if (!mine && !pres) { continue; }
					const fwd = new T.Vector3(1, 0, 0).transformDirection(r.root.matrixWorld);
					men.push({ id: mine ? `${p.num}|${p.name}` : "presenter", mine, root: at(r.root), hips: at(r.hips), neck: at(r.neck), head: at(r.head), an: [ at(r.an[0]), at(r.an[1]) ], sh: [ at(r.sh[0]), at(r.sh[1]) ], ha: [ at(r.ha[0]), at(r.ha[1]) ],
						sy: r.root.scale.y, face: [ +fwd.x.toFixed(3), +fwd.z.toFixed(3) ],
						rot: [ r.sh[0].rotation.x, r.sh[0].rotation.z, r.el[0].rotation.z, r.sh[1].rotation.x, r.sh[1].rotation.z, r.el[1].rotation.z, r.head.rotation.y, r.chest.rotation.y ].map(v => +v.toFixed(3)) });
				}
				out.push({ t: info.t, medals: info.medals, hung: info.hung, men });
			}
			requestAnimationFrame(tick);
		}
		requestAnimationFrame(tick);
	});
});
// Tired legs: after a hard game a man stands bent over with his hands on his knees. Not in the line for his medal.
await page.evaluate(() => { for (const p of window.__ff.players) { p.sta = 0.3; } });
const started = await page.evaluate(() => { const F = window.__ff; F.celebrateTrophy("league trophy"); return { ...F.ceremonyInfo(), FW: F.FW, FH: F.FH }; });
check("the ceremony starts", started.on && started.team >= 5, JSON.stringify(started));
const sx = started.FW / 2, sz = started.FH / 2, W = 230, D = 44, H = 12, frontZ = sz + D / 2, left = sx - W / 2;
// The first man's times: told by the game, or (the old plan) known.
const first = started.first || { start: 2.8, stairs0: 3.22, stairs1: 3.75, stopAt: 4.25, medalAt: 5.2 };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const byId = fr => new Map(fr.men.map(m => [ m.id, m ]));
// A frame's men with how fast each is going (units a second), from the frame before.
const speeds = (frames, i) => { const a = byId(frames[Math.max(0, i - 1)]), dt = Math.max(1e-3, frames[i].t - frames[Math.max(0, i - 1)].t); return new Map(frames[i].men.map(m => [ m.id, a.has(m.id) && i > 0 ? dist(m.root, a.get(m.id).root) / dt : 0 ])); };
const waiting = m => m.mine && m.root[1] < 0.5 && m.root[0] < left - 24;   // on the grass, short of the steps

// 1. The line, a little after the medals begin: several men have gone up, the rest wait.
{
	const from = first.start + (started.tLift - first.start) * 0.3, fr = await page.evaluate(([ a, b ]) => window.__cerRec(a, b), [ from, 2.6 ]);
	check("frames were drawn to measure", fr.length > 30, `${fr.length}`);
	const mid = Math.floor(fr.length / 2), F0 = fr[mid], sp = speeds(fr, mid), wait = F0.men.filter(waiting);
	const still = wait.filter(m => sp.get(m.id) < 4);
	check("there is a line of men waiting", wait.length >= 3, `${wait.length} waiting`);
	check("most of the line is standing, not shuffling all the time", still.length >= wait.length * 0.6, `${still.length} of ${wait.length} standing still`);
	// Upright: the trunk (hips to neck) within 9 degrees of vertical, and the hips over the feet.
	const lean = m => Math.atan2(Math.hypot(m.neck[0] - m.hips[0], m.neck[2] - m.hips[2]), m.neck[1] - m.hips[1]) * 180 / Math.PI;
	const off = m => Math.hypot(m.hips[0] - (m.an[0][0] + m.an[1][0]) / 2, m.hips[2] - (m.an[0][2] + m.an[1][2]) / 2);
	const worstLean = Math.max(0, ...still.map(lean)), worstOff = Math.max(0, ...still.map(off));
	check("the men standing in line are upright (trunk within 9 degrees of vertical)", still.length > 0 && worstLean < 9, `worst lean ${worstLean.toFixed(1)} deg: ${still.map(m => lean(m).toFixed(0)).join(" ")}`);
	check("their hips are over their feet", still.length > 0 && worstOff < 3.2, `worst ${worstOff.toFixed(2)} units`);
	// Both feet down: neither ankle hanging in the air mid-stride.
	const hang = still.filter(m => Math.max(m.an[0][1], m.an[1][1]) > 2.2 * m.sy);
	check("both feet of a standing man are on the grass", hang.length === 0, hang.map(m => `${m.id} ${Math.max(m.an[0][1], m.an[1][1]).toFixed(1)}`).join(", "));
	// No two the same: the arms and head of any two differ somewhere by 0.12 rad or more.
	let twins = 0, closest = 9, pair = "";
	for (let i = 0; i < still.length; i++) { for (let j = i + 1; j < still.length; j++) { const d = Math.max(...still[i].rot.map((v, k) => Math.abs(v - still[j].rot[k]))); if (d < closest) { closest = d; pair = `${still[i].id} [${still[i].rot}] / ${still[j].id} [${still[j].rot}]`; } if (d < 0.12) { twins++; } } }
	check("no two men standing in line hold the same pose", still.length >= 2 && twins === 0, `${twins} pairs alike, the closest pair ${closest.toFixed(3)} rad apart: ${pair}`);
	// Apart: no two of the line within 17 units (a ring is 12 across each way; the men are about 9 wide).
	let near = 99;
	for (let i = 0; i < wait.length; i++) { for (let j = i + 1; j < wait.length; j++) { near = Math.min(near, dist(wait[i].root, wait[j].root)); } }
	check("the line is spaced out (17 units or more between any two)", wait.length >= 2 && near >= 17, `closest two ${near.toFixed(1)} apart`);
	// Not a ruler: the line's men are not all on one straight line (some stand a little off it).
	if (wait.length >= 4) {
		const a = wait.reduce((m, q) => (q.root[0] > m.root[0] ? q : m)), b = wait.reduce((m, q) => (q.root[0] < m.root[0] ? q : m)), L = dist(a.root, b.root) || 1;
		const offs = wait.map(q => Math.abs((b.root[0] - a.root[0]) * (q.root[2] - a.root[2]) - (b.root[2] - a.root[2]) * (q.root[0] - a.root[0])) / L);
		check("the line is a little loose, not ruler straight", Math.max(...offs) > 1.2 && Math.max(...offs) < 40, `furthest off the straight line ${Math.max(...offs).toFixed(1)} units`);
	}
	// Alive: over the two and a half seconds every standing man moves something (an idle, not a statue),
	// and they do not all move alike (no lockstep).
	// (each man's longest spell standing still in these frames: a second or more of it is looked at. Timed by the
	// ceremony's clock, not counted in frames: Chrome draws 30 a second on a low battery, 60 otherwise.)
	const moved = [];
	for (const m of wait) {
		let best = [], run = [];
		fr.forEach((f, i) => { const q = byId(f).get(m.id); if (q && i > 0 && speeds(fr, i).get(m.id) < 4) { run.push({ t: f.t, rot: q.rot }); } else { if (run.length > best.length) { best = run; } run = []; } });
		if (run.length > best.length) { best = run; }
		if (best.length >= 2 && best[best.length - 1].t - best[0].t >= 0.95) { const rs = best.map(r => r.rot); moved.push(Math.max(...rs[0].map((_, k) => Math.max(...rs.map(r => r[k])) - Math.min(...rs.map(r => r[k]))))); }
	}
	check("a man standing in line is not frozen: something of him moves", moved.length >= 2 && moved.every(v => v > 0.02), `least movement ${Math.min(9, ...moved).toFixed(3)} rad over ${moved.length} men`);
	// No gliding: a man going over the grass has a foot planted (an ankle nearly still) or is stepping; he is
	// never carried along with both ankles moving at his own speed.
	let glide = 0, going = 0;
	for (let i = 2; i < fr.length; i++) {
		const a = byId(fr[i - 1]), dt = Math.max(1e-3, fr[i].t - fr[i - 1].t);
		for (const m of fr[i].men) {
			if (!waiting(m) || !a.has(m.id)) { continue; }
			const o = a.get(m.id), v = dist(m.root, o.root) / dt;
			if (v < 8) { continue; }
			going++;
			if (Math.min(dist(m.an[0], o.an[0]), dist(m.an[1], o.an[1])) / dt > 0.6 * v) { glide++; }
		}
	}
	check("stepping up the line he walks: a foot is planted while he moves (no gliding)", glide <= going * 0.2, `${glide} gliding frames of ${going} moving`);
	if (SHOTS) { await page.evaluate(t => window.__ff.ceremonySeek(t), from); for (let k = 0; k < 4; k++) { await sleep(450); await snap(page, `${SHOTS}/queue-${k}.png`); } }
}
// 2. The steps: every planted foot of a man on them stands on a tread (or the grass, or the deck).
{
	// (the treads, as the stage is built: four, each 5 deep, the top of each 1.5, 4.5, 7.5 and 10.5 up; the deck at 12.4)
	const edge = started.stepsEnd !== undefined ? started.stepsEnd : left - 1.5;   // where the top tread meets the deck
	const tread = x => (x >= edge ? H + 0.4 : x < edge - 20 ? 0 : H * (3.5 - Math.min(3, Math.floor((edge - x) / 5))) / 4);
	const fr = await page.evaluate(([ a, b ]) => window.__cerRec(a, b), [ first.stairs0 - 0.5, (first.stairs1 - first.stairs0) + 1.6 ]);
	let planted = 0, bad = 0, worst = 0; const heights = new Set(), detail = [];
	for (let i = 1; i < fr.length; i++) {
		const a = byId(fr[i - 1]);
		for (const m of fr[i].men) {
			if (!m.mine || !a.has(m.id)) { continue; }
			const o = a.get(m.id);
			for (let f = 0; f < 2; f++) {
				const x = m.an[f][0];
				if (x < edge - 20 || x > edge || dist(m.an[f], o.an[f]) > 0.12 || Math.abs(m.an[f][1] - o.an[f][1]) > 0.12) { continue; }   // on the steps, and not moving: planted
				// A foot that straddles a tread's edge may stand on either side of it.
				const sole = m.an[f][1] - 0.8 * m.sy, err = Math.min(Math.abs(sole - tread(x)), Math.abs(sole - tread(x - 1.6)), Math.abs(sole - tread(x + 1.6)));
				planted++; worst = Math.max(worst, err);
				if (err > 0.9) { bad++; if (detail.length < 4) { detail.push(`x ${(x - edge).toFixed(1)} sole ${sole.toFixed(1)} tread ${tread(x)}`); } } else { heights.add(tread(x)); }
			}
		}
	}
	check("on the steps each planted foot stands on a tread", planted >= 8 && bad <= planted * 0.05, `${bad} of ${planted} planted feet off a tread, worst ${worst.toFixed(2)} units. ${detail.join("; ")}`);
	check("he uses the steps (feet planted on three or more of the four treads)", heights.size >= 3, `treads used: ${[ ...heights ].sort((a, b) => a - b).join(", ")}`);
	if (SHOTS) {
		await page.evaluate(t => window.__ff.ceremonySeek(t), first.stairs0 - 0.6);
		for (let k = 0; k < 6; k++) { await page.waitForFunction(t => window.__ff.ceremonyInfo().t >= t, first.stairs0 + (first.stairs1 - first.stairs0) * k / 5, { timeout: 20000 }).catch(() => {}); await snap(page, `${SHOTS}/steps-${k}.png`); }
	}
}
// 3. The medal: a handshake (the two right hands meet), then the player turns to the crowd with an arm up.
{
	const fr = await page.evaluate(([ a, b ]) => window.__cerRec(a, b), [ first.stopAt - 0.6, (first.medalAt - first.stopAt) + 4.2 ]);
	let grip = 99, gripT = 0, up = -99, turned = -1, medalT = 0, feetApart = 0;
	const who = (() => { for (const f of fr) { const pr = f.men.find(m => !m.mine); if (!pr) { continue; } const c = f.men.filter(m => m.mine && m.root[1] > 5).sort((a, b) => dist(a.root, pr.root) - dist(b.root, pr.root))[0]; if (c && dist(c.root, pr.root) < 22) { return c.id; } } return null; })();
	for (const f of fr) {
		const pr = f.men.find(m => !m.mine), m = who && byId(f).get(who);
		if (!pr || !m) { continue; }
		const d = Math.hypot(m.ha[1][0] - pr.ha[1][0], m.ha[1][1] - pr.ha[1][1], m.ha[1][2] - pr.ha[1][2]);
		if (d < grip) { grip = d; gripT = f.t; feetApart = dist(m.an[0], m.an[1]); }
		if (!medalT && (f.hung !== undefined ? f.hung : f.medals) >= 1) { medalT = f.t; }
		if (medalT && f.t < medalT + 3.2) { up = Math.max(up, Math.max(m.ha[0][1], m.ha[1][1]) - Math.max(m.sh[0][1], m.sh[1][1])); turned = Math.max(turned, m.face[1]); }
	}
	check("a presenter and a player meet on the stage", !!who, `${who}`);
	check("they shake hands (their right hands meet)", grip < 3.5, `closest ${grip.toFixed(1)} units at ${gripT.toFixed(2)} s`);
	check("he stands at ease for it, feet apart (not to attention)", feetApart > 4.2, `ankles ${feetApart.toFixed(1)} apart`);
	check("with his medal on he turns to the crowd", turned > 0.6, `most he faced the stand ${turned.toFixed(2)} (1 is square on)`);
	check("and shows it: a hand comes up above his shoulder", up > 0.5, `highest hand ${up.toFixed(1)} above the shoulder`);
	if (SHOTS) {
		await page.evaluate(t => window.__ff.ceremonySeek(t), first.stopAt - 0.8);
		for (let k = 0; k < 9; k++) { await page.waitForFunction(t => window.__ff.ceremonyInfo().t >= t, first.stopAt - 0.2 + k * 0.42, { timeout: 20000 }).catch(() => {}); await snap(page, `${SHOTS}/medal-${k}.png`); }
	}
}
// 4. The lift: the men round the captain are not all in the air together, nor all in one pose.
{
	const fr = await page.evaluate(([ a, b ]) => window.__cerRec(a, b), [ started.tLift + 1.2, 2.4 ]);
	const mid = fr[Math.floor(fr.length / 2)] || { men: [] }, mine = mid.men.filter(m => m.mine);
	let twins = 0, pairs = 0;
	for (let i = 0; i < mine.length; i++) { for (let j = i + 1; j < mine.length; j++) { pairs++; if (Math.max(...mine[i].rot.map((v, k) => Math.abs(v - mine[j].rot[k])), Math.abs(mine[i].root[1] - mine[j].root[1]) * 0.1) < 0.06) { twins++; } } }
	check("at the lift the men celebrate each in his own time (few pairs alike)", mine.length >= 3 && twins <= pairs * 0.1, `${twins} of ${pairs} pairs alike`);
	let near = 99;
	for (let i = 0; i < mine.length; i++) { for (let j = i + 1; j < mine.length; j++) { near = Math.min(near, dist(mine[i].root, mine[j].root)); } }
	check("and nobody stands inside another man", near >= 11, `closest two ${near.toFixed(1)} apart`);
	if (SHOTS) {
		const seq = [ [ "lift-0", started.tLift - 2.2 ], [ "lift-1", started.tLift - 0.6 ], [ "lift-2", started.tLift + 0.7 ], [ "lift-3", started.tLift + 2 ], [ "lift-4", started.tLift + 4.5 ], [ "lift-5", started.tLift + 7 ], [ "parade-0", started.tParade + 2.5 ], [ "parade-1", started.tParade + 5.5 ], [ "parade-2", started.tParade + 8.5 ] ];
		for (const [ name, t ] of seq) { await page.evaluate(t => window.__ff.ceremonySeek(t - 0.7), t); await page.waitForFunction(t => window.__ff.ceremonyInfo().t >= t, t, { timeout: 20000 }).catch(() => {}); await snap(page, `${SHOTS}/${name}.png`); }
	}
}
await page.keyboard.press("Enter");
check("no console errors", errs.length === 0, errs.join(" | "));
await ctx.close();
if (SHOTS) {
	// The sheets: each part's pictures side by side (needs ffmpeg; without it the single pictures are there).
	for (const [ name, n, cols ] of [ [ "queue", 4, 2 ], [ "steps", 6, 3 ], [ "medal", 9, 3 ], [ "lift", 6, 3 ], [ "parade", 3, 3 ] ]) {
		spawnSync("ffmpeg", [ "-y", "-loglevel", "error", "-start_number", "0", "-i", `${SHOTS}/${name}-%d.png`, "-frames:v", "1", "-vf", `scale=960:-1,tile=${cols}x${Math.ceil(n / cols)}`, `${SHOTS}/sheet-${name}.png` ]);
	}
}
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
