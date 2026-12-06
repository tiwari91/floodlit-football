// Run: node tests/slide-ground.mjs   A man sliding in is ON the grass: no part of him under it, and not lying in the air.
// The slide tipped him back and folded one leg under him in an upright plane, so that leg's shin went straight down
// through the turf (the ankle 6 to 7 units under it): from the side he lay in mid-air with one leg missing. Here, for
// every frame of a slide (yours and the computer's), the get-up after it, a fall and a keeper's dive: the lowest
// point of every joint and boot is at or above the grass, and in the slide itself the hips, the folded leg's knee
// and boot and the leading boot are all down by it.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8877), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.freeze <= 0 && window.__ff.G3 && window.__ff.G3.fig, null, { timeout: 90000 });

// Each frame of an action posed as drawn, and measured: the height of every joint (less its own thickness) and of
// the heel and toe of each sole. kind: "ai" (slideAI 12..1, then the get-up), "you" (lunge 14..1, then the get-up),
// "fall" (fouled: down, lying, up again), "dive" (a keeper's dive to one side, then the get-up).
const run = (kind, who) => page.evaluate(([ kind, who ]) => {
	const F = window.__ff;
	F.hold = true; F.calm();
	const out0 = F.outfield(1).filter(p => p !== F.ball.owner).sort((a, b) => (a.build ? a.build.seed : 0) - (b.build ? b.build.seed : 0));
	const man = kind === "you" ? F.players[F.ctrl] : kind === "dive" ? F.players.find(p => p.role === "gk" && p.team === 1) : who === "tall" ? out0[out0.length - 1] : out0[0];
	const keep = {}; for (const k of [ "slideAI", "slideCd", "lunge", "lungeCd", "fall", "dive", "diveCd", "diveSide", "vx", "vy", "dir", "runAmt" ]) { keep[k] = man[k]; }
	man.vx = man.vy = 0; man.runAmt = 0; man.dir = who === "tall" ? 2.2 : 0.4;
	// thickness of each joint: the grass may touch its skin, not its middle
	const RAD = { hips: 1.6, chest: 1.6, head: 1.6, kn0: 0.9, kn1: 0.9, an0: 0.6, an1: 0.6, el0: 0.6, el1: 0.6, ha0: 0.4, ha1: 0.4 };
	const measure = () => {
		const r = F.poseProbe(man, 1), T = window.THREE || null, e = o => o.matrixWorld.elements;
		const pts = { hips: e(r.hips)[13], chest: e(r.chest)[13], head: e(r.head)[13] };
		for (let i = 0; i < 2; i++) {
			pts["kn" + i] = e(r.kn[i])[13]; pts["an" + i] = e(r.an[i])[13]; pts["el" + i] = e(r.el[i])[13]; pts["ha" + i] = e(r.ha[i])[13];
			const m = e(r.an[i]), at = (x, y) => m[1] * x + m[5] * y + m[13];   // a point of the boot, in the ankle's frame: the sole 0.8 under it, heel 1.3 behind, toe 3.4 ahead
			pts["heel" + i] = at(-1.3, -0.8); pts["toe" + i] = at(3.4, -0.8);
		}
		let low = 99, at = "";
		for (const k in pts) { const y = pts[k] - (RAD[k] || 0); if (y < low) { low = y; at = k; } }
		return { low: +low.toFixed(2), at, hips: +pts.hips.toFixed(2), kn: [ +pts.kn0.toFixed(2), +pts.kn1.toFixed(2) ], an: [ +pts.an0.toFixed(2), +pts.an1.toFixed(2) ], tipped: Math.abs(r.root.rotation.z) > 0.35 || Math.abs(r.root.rotation.x) > 0.35 };
	};
	const fr = [];
	const set = (o, tag) => { Object.assign(man, o); const m = measure(); m.tag = tag; fr.push(m); };
	man.slideAI = 0; man.lunge = 0; man.fall = 0; man.dive = 0; man.slideCd = 0; man.lungeCd = 0; man.diveCd = 0;
	if (kind === "ai") {
		for (let k = 12; k >= 1; k--) { set({ slideAI: k, slideCd: 120 }, "slide" + (13 - k)); }
		for (let k = 108; k >= 94; k--) { set({ slideAI: 0, slideCd: k }, "up" + (109 - k)); }
	} else if (kind === "you") {
		for (let k = 14; k >= 1; k--) { set({ lunge: k, lungeCd: 45 }, "slide" + (15 - k)); }
		for (let k = 31; k >= 17; k--) { set({ lunge: 0, lungeCd: k }, "up" + (32 - k)); }
	} else if (kind === "fall") {
		for (let k = 55; k >= 1; k -= 2) { set({ fall: k }, "fall" + k); }
	} else {
		man.diveSide = who === "tall" ? 1 : -1;
		for (let k = 26; k >= 1; k -= 2) { set({ dive: k, diveCd: 44 + k }, "dive" + k); }
		for (let k = 43; k >= 28; k -= 1) { set({ dive: 0, diveCd: k }, "up" + k); }
	}
	Object.assign(man, keep); F.poseProbe(man, 1);
	F.calm(); F.hold = false;
	return fr;
}, [ kind, who ]);

const worst = fr => fr.reduce((a, b) => (b.low < a.low ? b : a));
const show = fr => fr.map(f => `${f.tag}:${f.low}@${f.at}`).join(" ");
for (const [ kind, who, name ] of [ [ "ai", "short", "a computer slide (a short man)" ], [ "ai", "tall", "a computer slide (a tall man)" ], [ "you", "", "your slide" ] ]) {
	const fr = await run(kind, who), sl = fr.filter(f => f.tag.startsWith("slide")), up = fr.filter(f => f.tag.startsWith("up"));
	const w = worst(sl), wu = worst(up);
	check(`${name}: no joint or boot under the grass in any frame`, w.low >= -0.5, `worst ${w.tag} ${w.low} at ${w.at} | ${show(sl)}`);
	check(`${name}: nor in the get-up after it`, wu.low >= -0.5, `worst ${wu.tag} ${wu.low} at ${wu.at} | ${show(up)}`);
	// once he is down (from the fourth frame): on the grass, not above it
	const dn = sl.slice(3);
	check(`${name}: he is down on the grass, not lying above it (something of him touches it)`, dn.every(f => f.low <= 0.6), show(dn));
	check(`${name}: his hips are low`, dn.every(f => f.hips <= 4.2), dn.map(f => f.hips).join(" "));
	check(`${name}: the folded leg's knee and boot rest on the grass`, dn.every(f => Math.min(...f.kn) <= 2.6 && f.an[f.kn[0] < f.kn[1] ? 0 : 1] <= 2.6), dn.map(f => `kn ${f.kn} an ${f.an}`).join(" | "));
	check(`${name}: the leading boot is near the grass`, dn.every(f => Math.max(...f.an) <= 4.5), dn.map(f => f.an).join(" | "));
	check(`${name}: the get-up starts down and ends on his feet`, up[0].hips < 9 && up[up.length - 1].hips > 12.5, up.map(f => f.hips).join(" "));
}
for (const [ kind, who, name ] of [ [ "fall", "short", "a fall" ], [ "dive", "short", "a keeper's dive to his left" ], [ "dive", "tall", "a keeper's dive to his right" ] ]) {
	const fr = await run(kind, who), w = worst(fr);
	check(`${name}: no joint or boot under the grass in any frame`, w.low >= -0.5, `worst ${w.tag} ${w.low} at ${w.at} | ${show(fr)}`);
}
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
