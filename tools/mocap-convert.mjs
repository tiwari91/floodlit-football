// Makes assets/moves.bin: a run start, a stop and a turn at speed for the footballers' rig, trimmed and converted from
// three recordings of the CMU Graphics Lab Motion Capture Database (terms: assets/README.md). Only the converted clips
// are kept here; the recordings (.asf, .amc) are not, and are not to be committed.
//   node tools/mocap-convert.mjs <folder with 143.asf 143_02.amc 143_03.amc 16.asf 16_54.amc 16_57.amc>
// Each clip is laid out by stride, not by time: PHASE below says when (in seconds) each boot came down, so that the game
// can play it in step with the feet it places itself. 0, 1, 2...: his left boot lands; 0.5, 1.5...: his right.
// Output (little endian): "FFM1", u32 clips; per clip: u8 name length, name, f32 first phase, f32 last phase, u32 samples
// (even in phase), u32 tail samples (30 a second, after the last phase), then per sample 17 x 4 i16 turns (x 32767, the
// rig's joints as in anim-convert.mjs, the hips against the way he is going) and 1 i16: the hips' drop (rig units x 1000).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = process.argv[2];
if (!dir) { console.error("usage: node tools/mocap-convert.mjs <folder of .asf and .amc files>"); process.exit(1); }
const CLIPS = [
	{ name: "start", file: "143_03", stand: [ "143_03", 0.55, 0.75 ], phase: [ [ 0, 0.98 ], [ 0.2, 1.15 ], [ 0.5, 1.32 ], [ 1, 1.57 ], [ 1.5, 1.76 ], [ 2, 1.94 ] ], n: 33 },
	{ name: "stop", file: "143_02", stand: [ "143_03", 0.55, 0.75 ], phase: [ [ 0.5, 0.19 ], [ 1, 0.37 ], [ 1.5, 0.55 ], [ 2, 0.72 ] ], n: 25, tail: [ 0.72, 1.55 ] },
	{ name: "turn", file: "16_54", stand: [ "16_57", 1.95, 2.2 ], phase: [ [ 0, 0.29 ], [ 0.5, 0.5 ], [ 1, 0.83 ] ], n: 17, loop: true }   // to his right, off his left boot
];
const D = Math.PI / 180, FPS = 120;
// 3 x 3 turns (rows), as the recordings give them; then quaternions [x, y, z, w].
const mm = (a, b) => a.map(r => [ 0, 1, 2 ].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j])), mt = a => [ 0, 1, 2 ].map(i => a.map(r => r[i])), mv = (a, v) => a.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const rx = t => [ [ 1, 0, 0 ], [ 0, Math.cos(t), -Math.sin(t) ], [ 0, Math.sin(t), Math.cos(t) ] ], ry = t => [ [ Math.cos(t), 0, Math.sin(t) ], [ 0, 1, 0 ], [ -Math.sin(t), 0, Math.cos(t) ] ], rz = t => [ [ Math.cos(t), -Math.sin(t), 0 ], [ Math.sin(t), Math.cos(t), 0 ], [ 0, 0, 1 ] ];
const eul = (x, y, z) => mm(rz(z * D), mm(ry(y * D), rx(x * D)));
const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); };
const qmul = (a, b) => [ a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2] ];
const qinv = q => [ -q[0], -q[1], -q[2], q[3] ], qrot = (q, v) => qmul(qmul(q, [ ...v, 0 ]), qinv(q)).slice(0, 3);
const between = (a, b) => qnorm([ a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0], 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2] ]);
const axis = (x, y, z, t) => [ x * Math.sin(t / 2), y * Math.sin(t / 2), z * Math.sin(t / 2), Math.cos(t / 2) ];
const slerp = (a, b, t) => { let d = a.reduce((s, x, i) => s + x * b[i], 0); if (d < 0) { d = -d; b = b.map(x => -x); } const th = Math.acos(Math.min(1, d)), s = Math.sin(th); return qnorm(s < 1e-5 ? a.map((x, i) => x + (b[i] - x) * t) : a.map((x, i) => (x * Math.sin((1 - t) * th) + b[i] * Math.sin(t * th)) / s)); };
const mean = Q => qnorm(Q.reduce((s, q) => { const k = s.reduce((d, x, i) => d + x * q[i], 0) < 0 ? -1 : 1; return s.map((x, i) => x + k * q[i]); }, [ 0, 0, 0, 0 ].map((_, i) => Q[0][i] * 1e-6)));
function quat (m) {
	const t = m[0][0] + m[1][1] + m[2][2];
	if (t > 0) { const s = Math.sqrt(t + 1) * 2; return qnorm([ (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4 ]); }
	const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2, q = [ 0, 0, 0, (m[k][j] - m[j][k]) / s ];
	q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s; return qnorm(q);
}
// A skeleton file: each bone's rest direction, its axes and which ways it turns; a motion file: each bone's world turn
// away from the rest pose (arms straight out, facing +z), and where the hips are.
function skeleton (f) {
	const s = fs.readFileSync(path.join(dir, f), "utf8"), B = { root: { dir: [ 0, 0, 0 ], C: eul(0, 0, 0), dof: [], par: null } };
	for (const m of s.matchAll(/begin\s+id \d+([\s\S]*?)\n\s*end/g)) { const g = k => (new RegExp(`${k}\\s+([^\\n]*)`).exec(m[1]) || [ 0, "" ])[1].trim(), ax = g("axis").split(/\s+/).map(Number); B[g("name")] = { dir: g("direction").split(/\s+/).map(Number), C: eul(ax[0], ax[1], ax[2]), dof: g("dof") ? g("dof").split(/\s+/) : [] }; }
	for (const l of s.slice(s.indexOf(":hierarchy")).split("\n")) { const w = l.trim().split(/\s+/); if (B[w[0]]) { for (const c of w.slice(1)) { if (B[c]) { B[c].par = w[0]; } } } }
	return B;
}
function motion (name) {
	const B = skeleton(`${name.split("_")[0]}.asf`), F = [], order = [], add = n => { if (!order.includes(n)) { if (B[n].par) { add(B[n].par); } order.push(n); } };
	Object.keys(B).forEach(add); let c = null;
	for (const l of fs.readFileSync(path.join(dir, `${name}.amc`), "utf8").split(/\r?\n/)) { const w = l.trim().split(/\s+/); if (/^\d+$/.test(l.trim())) { F.push(c = {}); } else if (c && w[0]) { c[w[0]] = w.slice(1).map(Number); } }
	return F.map(fr => {
		const R = {}; for (const n of order) { const b = B[n], v = fr[n] || []; if (n === "root") { R.root = eul(v[3], v[4], v[5]); continue; } const a = { rx: 0, ry: 0, rz: 0 }; b.dof.forEach((d, i) => { a[d] = v[i] || 0; }); R[n] = mm(R[b.par], mm(b.C, mm(eul(a.rx, a.ry, a.rz), mt(b.C)))); }
		return { R, at: fr.root.slice(0, 3).map(x => x * 0.0254 / 0.45) };
	});
}
const RIG = [ [ "hips", -1, "root" ], [ "spine", 0, "lowerback" ], [ "chest", 1, "thorax" ], [ "neck", 2, "lowerneck" ], [ "head", 3, "head" ], [ "sh0", 2, "lhumerus" ], [ "el0", 5, "lradius" ], [ "ha0", 6, "lwrist" ], [ "sh1", 2, "rhumerus" ], [ "el1", 8, "rradius" ], [ "ha1", 9, "rwrist" ],
	[ "hip0", 0, "lfemur" ], [ "kn0", 11, "ltibia" ], [ "an0", 12, "lfoot" ], [ "hip1", 0, "rfemur" ], [ "kn1", 14, "rtibia" ], [ "an1", 15, "rfoot" ] ];
const Cq = axis(0, 1, 0, Math.PI / 2), toRig = v => [ v[2], v[1], -v[0] ], DOWN = [ 0, -1, 0 ];   // the recordings' axes (left +x, ahead +z) to the rig's (ahead +x, right +z)
function pose (M, B, i, face) {   // the rig's local turns for one frame, the way he is going taken off
	const W = RIG.map(([ n, , b ]) => { const d = qmul(qmul(Cq, quat(mm(ry(-face), M[i].R[b]))), qinv(Cq)); return /^(sh|el|ha|hip|kn)/.test(n) ? qmul(d, between(DOWN, toRig(B[b].dir))) : d; });
	return W;
}
function sampleAt (M, B, t, heading, stand) {
	const f = Math.max(0, Math.min(M.length - 1.001, t * FPS)), i = Math.floor(f), u = f - i, W0 = pose(M, B, i, heading(t)), W1 = pose(M, B, i + 1, heading(t)), W = W0.map((q, k) => slerp(q, W1[k], u));
	if (stand) { for (let k = 0; k < 5; k++) { W[k] = qnorm(qmul(W[k], qinv(stand[k]))); } }   // the trunk and head: from how he stands upright
	// Knees and elbows are plain hinges on the rig: the limb above is turned about its own length until the joint bends in that plane.
	for (const [ a, b, s ] of [ [ 5, 6, 1 ], [ 8, 9, 1 ], [ 11, 12, -1 ], [ 14, 15, -1 ] ]) {
		const v = qrot(qmul(qinv(W[a]), W[b]), DOWN), bend = Math.hypot(v[0], v[2]), w = Math.min(1, bend / 0.25), tw = Math.atan2(-v[2] * s, v[0] * s);
		W[a] = qnorm(qmul(W[a], axis(0, 1, 0, tw * w))); W[b] = qnorm(qmul(W[a], axis(0, 0, 1, s * Math.atan2(bend, -v[1]))));
	}
	for (const k of [ 7, 10 ]) { W[k] = W[k - 1]; }   // the hands in line with the forearms
	for (const k of [ 13, 16 ]) { const v = W[k]; W[k] = v; }
	return RIG.map(([ , p ], k) => (p < 0 ? W[k] : qnorm(qmul(qinv(W[p]), W[k]))));
}
const cache = {}, get = n => cache[n] || (cache[n] = { M: motion(n), B: skeleton(`${n.split("_")[0]}.asf`) });
const out = [ Buffer.from("FFM1"), Buffer.alloc(4) ]; out[1].writeUInt32LE(CLIPS.length); const report = [];
for (const c of CLIPS) {
	const { M, B } = get(c.file), S = get(c.stand[0]), yaw = m => { const v = mv(m.R.root, [ 0, 0, 1 ]); return Math.atan2(v[0], v[2]); };
	const SF = []; for (let i = Math.round(c.stand[1] * FPS); i < c.stand[2] * FPS; i++) { SF.push(pose(S.M, S.B, i, yaw(S.M[i]))); }
	const stand = [ 0, 1, 2, 3, 4 ].map(k => mean(SF.map(W => W[k]))), standY = S.M[Math.round(c.stand[1] * FPS)].at[1];
	// The way he is going: from the hips' path over a third of a second; a start and a stop run straight, so one heading for all of it.
	const dirAt = (a, b) => { const p = M[Math.max(0, Math.round(a * FPS))].at, q = M[Math.min(M.length - 1, Math.round(b * FPS))].at; return Math.atan2(q[0] - p[0], q[2] - p[2]); };
	const P = c.phase, line = c.loop ? null : dirAt(P[0][1], P[P.length - 1][1]), heading = t => (line === null ? dirAt(t - 0.17, t + 0.17) : line);
	const timeOf = ph => { let k = 0; while (k < P.length - 2 && P[k + 1][0] < ph) { k++; } return P[k][1] + (P[k + 1][1] - P[k][1]) * (ph - P[k][0]) / (P[k + 1][0] - P[k][0]); };
	const rows = [], p0 = P[0][0], p1 = P[P.length - 1][0], one = t => ({ q: sampleAt(M, B, t, heading, stand), h: (M[Math.min(M.length - 1, Math.round(t * FPS))].at[1] - standY) * 15.6 / standY });
	for (let k = 0; k < c.n; k++) { rows.push(one(timeOf(p0 + (p1 - p0) * k / (c.n - 1)))); }
	if (c.loop) { const a = rows[0], z = rows[c.n - 1]; rows.forEach((r, k) => { const u = k / (c.n - 1); r.q = r.q.map((q, j) => { const half = slerp(a.q[j], z.q[j], 0.5), fix = qmul(half, qinv(u < 0.5 ? a.q[j] : z.q[j])), w = Math.max(0, 1 - Math.min(u, 1 - u) * 4); return slerp(q, qnorm(qmul(fix, q)), w); }); }); }   // (the stride before and after joined up)
	let tail = 0; if (c.tail) { for (let t = c.tail[0] + 1 / 30; t < c.tail[1]; t += 1 / 30) { rows.push(one(t)); tail++; } }
	const nm = Buffer.from(c.name), hd = Buffer.alloc(1 + nm.length + 16), bd = Buffer.alloc(rows.length * 138); hd.writeUInt8(nm.length, 0); nm.copy(hd, 1); hd.writeFloatLE(p0, 1 + nm.length); hd.writeFloatLE(p1, 5 + nm.length); hd.writeUInt32LE(c.n, 9 + nm.length); hd.writeUInt32LE(tail, 13 + nm.length);
	let o = 0; rows.forEach((r, k) => { r.q.forEach((q, j) => { const pv = k && rows[k - 1].q[j]; if (pv && q.reduce((s, x, i) => s + x * pv[i], 0) < 0) { r.q[j] = q = q.map(x => -x); } for (const x of q) { bd.writeInt16LE(Math.round(x * 32767), o); o += 2; } }); bd.writeInt16LE(Math.round(r.h * 1000), o); o += 2; });
	out.push(hd, bd); report.push(`${c.name} (${c.file}) ${rows.length} samples`);
	if (process.env.DUMP) { const e = q => { const [ x, y, z, w ] = q; return [ Math.atan2(2 * (w * x - y * z), 1 - 2 * (x * x + z * z)), Math.atan2(2 * (w * y - x * z), 1 - 2 * (y * y + z * z)), Math.asin(Math.max(-1, Math.min(1, 2 * (x * y + w * z)))) ].map(a => Math.round(a / D)); }; rows.forEach((r, k) => { if (k % 2 === 0) { console.log(c.name, k, "h", r.h.toFixed(1), RIG.map(([ n ], j) => (/head|ha|an/.test(n) ? "" : `${n} ${e(r.q[j])}`)).filter(Boolean).join(" | ")); } }); }
}
const all = Buffer.concat(out); fs.writeFileSync(path.join(root, "assets", "moves.bin"), all);
console.log(`assets/moves.bin: ${report.join(", ")}, ${all.length} bytes`);
