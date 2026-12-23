// Run: node tests/armpit.mjs   With his arms up, out or swinging, a footballer's shirt stays a shirt: no part of its
// side or sleeve is pulled out into a spike at the armpit. (It was: the shirt hung on the chest's and the upper arm's
// joints alone, and an arm overhead is most of half a turn from the way it was bound, so the points in between were
// drawn through each other.) Every point of the shirt and the arms is worked out as the picture has it, and each edge of
// the mesh there measured against its length as the shirt was made. (The modelled body, 41b, is made with its arms half way
// down where the first one's stood straight out, so its cloth has further to go to be overhead: 3.8 times there, not 2.6. Before its
// weights were spread over his side it was 7 to 10, and that showed.)
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8871), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && /shader|program|WebGL/i.test(m.text())) { errs.push(m.text().slice(0, 300)); } });
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.bodyRaw && window.__ff.G3.bodyRaw.two && window.__ff.G3.fig.rigs.some(r => r.body && r.body.visible), null, { timeout: 90000 });
const r = await page.evaluate(async () => {
	const F = window.__ff, G = F.G3, B = G.bodyRaw, T = window.THREE, sleep = ms => new Promise(res => setTimeout(res, ms));
	F.hold = true; await sleep(300);
	// the edges of the shirt and the arm round the shoulder and down his side, at rest
	const E = new Map(), near = v => [ 1, 5, 7, 8 ].includes(B.reg[v]) && Math.abs(B.pos[v * 3 + 2]) > 2 && Math.abs(B.pos[v * 3 + 2]) < 9 && B.pos[v * 3 + 1] > 18.5, d = (P, a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
	for (let t = 0; t < B.idx.length; t += 3) { for (let k = 0; k < 3; k++) { const a = B.idx[t + k], b = B.idx[t + (k + 1) % 3]; if (near(a) && near(b) && !(B.cut && (B.cut[a * 2] < 0 || B.cut[b * 2] < 0))) { const L = d(B.pos, a, b); if (L > 0.12) { E.set(a < b ? a * 65536 + b : b * 65536 + a, L); } } } }
	const worst = rig => {
		const sk = rig.body.skeleton, M = sk.bones.map((b, i) => new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements), P = new Float32Array(B.nv * 3), s = Math.hypot(M[2][4], M[2][5], M[2][6]);
		for (let v = 0; v < B.nv; v++) { for (let k = 0; k < 4; k++) { const w = B.we[v * 4 + k] / 255; if (!w) { continue; } const e = M[B.jo[v * 4 + k]], x = B.pos[v * 3], y = B.pos[v * 3 + 1], z = B.pos[v * 3 + 2]; for (let i = 0; i < 3; i++) { P[v * 3 + i] += w * (e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i]); } } }
		let long = 0; for (const [ k, L ] of E) { const q = d(P, Math.floor(k / 65536), k % 65536) / s / L; long = Math.max(long, q); }
		return { long: +long.toFixed(2) };
	};
	const p = F.outfield(0).find(q => q !== F.ball.owner), out = {}, find = () => { const sw = G.fig.rigs[0].mir < 0, x = sw ? F.FW - p.x : p.x; return G.fig.rigs.filter(q => q.body && q.body.visible).sort((a, b) => Math.hypot(a.root.position.x - x, a.root.position.z - p.y) - Math.hypot(b.root.position.x - x, b.root.position.z - p.y))[0]; };
	const base = { celebA: 0, celebK: 0, runAmt: 0, stride: 1, hug: 0, kneel: 0, sulk: 0, vx: 0, vy: 0 };
	for (const [ name, o ] of [ [ "stand", {} ], [ "run", { runAmt: 0.9, stride: 1.6 } ], [ "run2", { runAmt: 0.9, stride: 4.7 } ], ...Array.from({ length: 18 }, (_, k) => [ `celebration ${k}`, { celebA: 1, celebK: k } ]) ]) {
		Object.assign(p, base, o); await sleep(450); const rig = find(), a = rig.sh.map(q => { const e = q.matrixWorld.elements; return -e[5] / Math.hypot(e[4], e[5], e[6]); });
		out[name] = { ...worst(rig), up: +Math.max(...a).toFixed(2) };
	}
	return { n: E.size, out, most: B.two ? 3.8 : 2.6 };
});
const all = Object.values(r.out), up = all.filter(q => q.up > 0.5);
check("the poses looked at include arms held up", up.length >= 2, JSON.stringify(all.map(q => q.up)));
check("no edge of the shirt or the arm is drawn out past what its cloth can take in any of them (a spike)", all.every(q => q.long < r.most), JSON.stringify(r.out));
check("no page or shader errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
