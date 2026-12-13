// Run: node tests/shotflight.mjs   How a shot flies (src/game/22a): a drive leaves the grass and rises, a placed
// shot bends and still crosses the line where it was aimed, a dipper peaks late and drops, a volley leaves from
// where the boot meets it, a rolled finish stays on the grass. Every shot used to run along the grass in a
// straight line.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8857), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });

const kinds = await page.evaluate(() => {
	const F = window.__ff, lo = () => 0.1, hi = () => 0.9;
	return {
		volley: F.shotKind({ power: 0.9, far: true, volley: true }),
		tapLo: F.shotKind({ power: 0.2 }, lo), tapHi: F.shotKind({ power: 0.2 }, hi),
		firm: F.shotKind({ power: 0.7 }), farLo: F.shotKind({ power: 0.8, far: true }, lo), farHi: F.shotKind({ power: 0.8, far: true }, hi),
		calm: F.shotKind({ power: 0.8, calm: true }, hi)
	};
});
check("a first-time ball out of the air is a volley", kinds.volley === "volley", kinds.volley);
check("a tap is a side-foot: rolled or placed", kinds.tapLo === "roll" && kinds.tapHi === "place", `${kinds.tapLo}/${kinds.tapHi}`);
check("a firm shot close in is a drive", kinds.firm === "drive", kinds.firm);
check("from distance it dips or is driven", kinds.farLo === "dip" && kinds.farHi === "drive", `${kinds.farLo}/${kinds.farHi}`);
check("a calm finisher places it", kinds.calm === "place", kinds.calm);

// One shot of a given kind from 330 out (or `from`), nobody near: its path until it reaches the goal line.
const fly = (kind, power, n = 1, volleyZ = 0, from = 330) => page.evaluate(([ kind, power, n, volleyZ, from ]) => {
	const F = window.__ff, out = [];
	F.autoPilot = true; F.freeze = 0; F.cond.wind.s = 0; F.cond.wind.ax = 0; F.cond.wind.ay = 0;
	const p = F.outfield(0).find(q => q.role === "fwd");
	for (let i = 0; i < n; i++) {
		// Everyone else well away, in their own corner; the shooter set with the ball at his feet.
		for (const q of F.players) { if (q !== p) { q.x = q.team === 0 ? 60 : 120; q.y = q.team === 0 ? 60 : F.FH - 60; q.vx = q.vy = 0; q.kickCd = 99; } }
		p.x = F.FW - from; p.y = F.FH / 2 + 70; p.vx = p.vy = 0; p.dir = 0; p.kickCd = 0; p.windUp = 0; p.kickA = 0;
		const b = F.ball;
		b.owner = p; b.x = p.x + 18; b.y = p.y; b.z = 0; b.vx = b.vy = b.vz = 0;
		if (volleyZ) { p.recv = 2; p.recvZ = volleyZ; p.gotAt = F.frame; } else { p.recv = 0; p.recvZ = 0; p.gotAt = F.frame - 100; }
		const aimY = F.FH / 2 - 55, dx = F.FW + 20 - b.x, dy = aimY - b.y, dl = Math.hypot(dx, dy);
		F.shootAt(p, power, aimY, { kind });
		const path = [];
		let start = null;
		for (let f = 0; f < 90 && F.state === "play"; f++) {
			F.step(1);
			if (b.owner) { continue; }
			if (!start) { start = { x: b.x - b.vx, y: b.y - b.vy }; }
			path.push({ x: b.x, y: b.y, z: b.z });
			// The step that would take it over the line is not played (a goal would end the trial): its last
			// part-step is worked out instead.
			if (b.x + b.vx >= F.FW - 1) { const k = (F.FW - b.x) / b.vx; path.push({ x: F.FW, y: b.y + b.vy * k, z: b.z + b.vz * k }); break; }
		}
		// Against the straight line it was aimed along, from where it was struck.
		const chordY = x => start.y + dy / dx * (x - start.x), last = path[path.length - 1];
		const off = path.map(q => q.y - chordY(q.x)), zs = path.map(q => q.z), peak = Math.max(...zs);
		out.push({ kind: b.shotK, n: path.length, z1: zs[0], zThird: zs[Math.floor(path.length / 3)], peak, peakAt: zs.indexOf(peak) / path.length, zEnd: last.z, minZ: Math.min(...zs), bend: Math.max(...off.map(Math.abs)), endOff: last.y - chordY(last.x), state: F.state });
		b.owner = p; b.vx = b.vy = b.vz = 0; b.z = 0; b.x = p.x; b.y = p.y;   // caught back before it counts as a goal
	}
	return out;
}, [ kind, power, n, volleyZ, from ]);
const avg = (a, k) => a.reduce((s, r) => s + r[k], 0) / a.length;

const drive = await fly("drive", 0.75, 60);
check("a drive leaves the grass straight away and stays in the air to the line", drive.every(r => r.z1 > 0 && r.minZ > 0), JSON.stringify(drive[0]));
check("a drive is flat: it hardly climbs above the bar's height on the way (peak under 62 for all but 3 in 60, at most one over 70: about one run in three had a single skied one)", drive.filter(r => r.peak >= 62).length <= 3 && drive.filter(r => r.peak >= 70).length <= 1, String(Math.max(...drive.map(r => r.peak))));
check("a firm drive mostly arrives under the bar (55)", drive.filter(r => r.zEnd < 55).length >= 51, drive.map(r => Math.round(r.zEnd)).join(","));
check("a drive is all but straight (under 6 off its line)", drive.every(r => r.bend < 6), String(Math.max(...drive.map(r => r.bend))));

const blast = await fly("drive", 1, 80), soft = avg(drive, "zEnd"), hard = avg(blast, "zEnd");
check("hit at full power it arrives higher than a firm one", hard > soft + 4, `${soft.toFixed(1)} -> ${hard.toFixed(1)}`);

const place = await fly("place", 0.3, 20);
check("a placed shot bends off the straight line (3 or more at its widest)", avg(place, "bend") > 3, avg(place, "bend").toFixed(1));
check("and still crosses the line where it was aimed (within 5)", place.every(r => Math.abs(r.endOff) < 5), String(Math.max(...place.map(r => Math.abs(r.endOff)))));
check("a placed shot is low (under 40 at the line)", place.every(r => r.zEnd < 40 && r.minZ > 0), place.map(r => Math.round(r.zEnd)).join(","));
check("a placed shot takes longer to arrive than a drive", avg(place, "n") > avg(drive, "n"), `${avg(place, "n")} vs ${avg(drive, "n")}`);

const dip = await fly("dip", 0.9, 20, 0, 520);
check("a dipper peaks in the second half of its flight", avg(dip, "peakAt") > 0.5, avg(dip, "peakAt").toFixed(2));
check("and comes down from its peak before the line (5 or more)", avg(dip, "peak") - avg(dip, "zEnd") > 5, `${avg(dip, "peak").toFixed(1)} -> ${avg(dip, "zEnd").toFixed(1)}`);

const roll = await fly("roll", 0.3, 3);
check("a rolled finish stays on the grass", roll.every(r => r.peak === 0), JSON.stringify(roll[0]));

const vol = await fly(null, 0.8, 5, 32);
check("a ball met out of the air is struck as a volley", vol.every(r => r.kind === "volley"), vol.map(r => r.kind).join(","));
check("and leaves from where the boot met it, not from the grass", vol.every(r => r.z1 > 8), vol.map(r => r.z1.toFixed(1)).join(","));

// How far the computer's shot strays (18): further with the distance it is struck from, and with a man on him.
const stray = await page.evaluate(() => {
	const F = window.__ff, p = F.outfield(0).find(q => q.role === "fwd"), them = F.outfield(1), at = [];
	const set = (x, y) => { p.x = x; p.y = y; };
	for (const q of them) { q.x = F.FW / 2; q.y = 30; }   // nobody near him
	const gx = F.attackX(0);
	set(gx - 200, F.FH / 2); at.push(F.shotStray(p, 200));
	set(gx - 450, F.FH / 2); at.push(F.shotStray(p, 450));
	them[0].x = p.x + 15; them[0].y = p.y; at.push(F.shotStray(p, 450));
	return at;
});
check("a shot from thirty yards strays further than one from the edge of the area", stray[1] > stray[0] * 1.4, stray.map(v => v.toFixed(2)).join("/"));
check("and further still with a man on him as he strikes it", stray[2] > stray[1] * 1.1, stray.map(v => v.toFixed(2)).join("/"));

check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
