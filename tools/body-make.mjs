// Builds the footballer's body and kit in code: assets/body.bin (the mesh) and assets/kit-folds.png (the cloth's
// folds as a normal map, with the shade in their hollows). No model is read: every shape here is written out below.
//   node tools/body-make.mjs
// The skin (arms, hands, legs, socks, boots) is tubes lofted round the rig's own bones, with the muscles as soft bumps on
// them. The kit is cloth of its own, hung round him rather than painted on him: a loose shirt over a pair of shorts, each a
// distance field (a torso and two sleeves melted together; a seat and two legs) turned into a mesh, its folds pushed out
// of the surface, cut at the hem, the cuffs and the neck, and turned in there so the edge has a thickness.
// One field of skin weights covers everything (weightsAt), so the cloth moves as the body under it does and never
// falls inside it, and each big joint turns in steps (half-turn bones: halves3D in 41) so nothing pinches or spikes.
// Rest pose: arms straight out along z, facing +x, y up, in rig units (a figure is 32 tall).
// Output (little endian): "FFB2", u32 vertices, u32 indices, then float32 position (3), int8 normal (3, /127) and a spare,
// uint16 uv (2, /65535), uint8 joints (4), uint8 weights (4, sum 255), uint8 region, uint8 edge (how far from the cut
// edge of the cloth, in 32nds, 255 none, 254 inside the cloth), uint8 tuck (how far the cloth stands off him there, in
// 100ths), then uint16 indices. The point's height before the legs were made longer (34 * n / 65535) is split over the
// two spare bytes: the high byte after the normal, the low one after the tuck.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const S = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// A smooth curve through [ x, y, y2... ] rows (Catmull-Rom on uneven steps, held flat past the ends).
function curve (rows) {
	return x => {
		const n = rows.length;
		if (x <= rows[0][0]) { return rows[0].slice(1); }
		if (x >= rows[n - 1][0]) { return rows[n - 1].slice(1); }
		let i = 0; while (rows[i + 1][0] < x) { i++; }
		const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n - 1, i + 2)], h = c[0] - b[0], t = (x - b[0]) / h;
		return b.slice(1).map((_, k) => {
			const m0 = (c[k + 1] - a[k + 1]) / (c[0] - a[0] || 1) * h, m1 = (d[k + 1] - b[k + 1]) / (d[0] - b[0] || 1) * h, t2 = t * t, t3 = t2 * t;
			return (2 * t3 - 3 * t2 + 1) * b[k + 1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k + 1] + (t3 - t2) * m1;
		});
	};
}
let seed = 20261222;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, rr = (a, b) => a + (b - a) * rnd();
// ---------- the rig (41: rig3D, bound with the arms out) ----------
const SH = 3.5, SHY = 24.35, EL = SH + 5.6, WR = EL + 4.95, HIPZ = 1.95;
const J = { hips: 0, spine: 1, chest: 2 }, side = (z, r, l) => (z >= 0 ? r : l);
const HB = (z, k) => 18 + 6 * (z >= 0 ? 1 : 0) + k;   // the extra joints, each side: 0 shoulder half turned, 1 swung but hardly twisted, 2 half twisted, 3 elbow, 4 hip and 5 knee half bent
// The skin weights at any point: cloth and skin alike.
function weightsAt (x, y, z, part) {
	const W = new Map(), add = (j, w) => { if (w > 0) { W.set(j, (W.get(j) || 0) + w); } }, az = Math.abs(z);
	if (part === "arm" || part === "hand" || (part === "shirt" && y > 17)) {
		const drop = Math.max(0, 23.2 - y) * 0.42, u = S(2.0 + drop, 5.6 + drop, az);   // (wide enough to stay even with the trunk squeezed: see LEG_K)
		const sh = side(z, 8, 5), el = side(z, 9, 6), ha = side(z, 10, 7), body = (1 - u) * (1 - u), k = u * u;
		const tw = S(5.0, 8.7, az), e = S(7.9, 10.3, az), h = S(WR - 0.6, WR + 0.5, az), a = tw * tw * k;
		add(HB(z, 0), 2 * u * (1 - u)); add(HB(z, 1), (1 - tw) * (1 - tw) * k); add(HB(z, 2), 2 * tw * (1 - tw) * k);
		add(sh, (1 - e) * (1 - e) * a); add(HB(z, 3), 2 * e * (1 - e) * a); add(el, e * e * a * (1 - h)); add(ha, e * e * a * h);
		const c = part === "shirt" ? S(18.4, 23.0, y) : 1; add(J.chest, body * c); add(J.spine, body * (1 - c));
		return W;
	}
	const t = S(15.7, 11.7, y), hipShare = 1 - S(14.4, 17.0, y), q = S(-1.1, 1.1, z);
	const k = S(8.7, 5.9, y), a = S(1.7, 0.7, y), keep = (1 - t) * (1 - t);
	add(J.hips, keep * hipShare); add(J.spine, keep * (1 - hipShare));
	for (const [ s, w ] of [ [ 1, part === "leg" ? (z > 0 ? 1 : 0) : q ], [ -1, part === "leg" ? (z > 0 ? 0 : 1) : 1 - q ] ]) {
		if (w <= 0) { continue; }
		add(HB(s, 4), 2 * t * (1 - t) * w);
		const th = t * t * w; add(side(s, 14, 11), (1 - k) * (1 - k) * th); add(HB(s, 5), 2 * k * (1 - k) * th); add(side(s, 15, 12), k * k * (1 - a) * th); add(side(s, 16, 13), k * k * a * th);
	}
	return W;
}
// ---------- the folds: heights painted stroke by stroke, unrolled ----------
// One atlas: the shirt's body unrolled round him along the top half (the join down his left side), a sleeve and the leg
// of the shorts below it (both sides share theirs), and a flat corner for everything that has no folds.
const AW = 1024, AH = 1024, H = new Float32Array(AW * AH);
const CELL = { body: [ 0, 0, 1024, 512, 18.2, 13.2 ], sleeve: [ 0, 512, 448, 256, 9.2, 4.6 ], shorts: [ 512, 512, 512, 512, 11.4, 8.2 ] };   // x, y, w, h in texels; and in rig units
const FLAT = [ 100 / AW, 900 / AH ];
// A fold: a ridge along a curve (three points, in the cell's own units), a trough on one side of it, dying away at both ends.
// fan: how many times wider it is at the far end than where it starts; lead: under 1, it stands highest near its start. A fold
// that is pulled from one point (an armpit, a hip) is tight there and opens out and flattens as it leaves it.
function fold (cell, a, b, c, w0, amp, trough = 0.6, fan = 1, lead = 1) {
	const [ cx, cy, cw, ch, uw, uh ] = CELL[cell], sx = cw / uw, sy = ch / uh, N = 28, pts = [];
	for (let i = 0; i <= N; i++) { const t = i / N, q = 1 - t; pts.push([ q * q * a[0] + 2 * q * t * b[0] + t * t * c[0], q * q * a[1] + 2 * q * t * b[1] + t * t * c[1], Math.sin(PI * Math.pow(t, lead)), w0 * lerp(1, fan, t) ]); }
	const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), R = w0 * Math.max(1, fan) * 4.2;
	const x0 = Math.floor((Math.min(...xs) - R) * sx), x1 = Math.ceil((Math.max(...xs) + R) * sx), y0 = Math.max(0, Math.floor((Math.min(...ys) - R) * sy)), y1 = Math.min(ch - 1, Math.ceil((Math.max(...ys) + R) * sy));
	for (let py = y0; py <= y1; py++) {
		for (let px = x0; px <= x1; px++) {
			const X = px / sx, Y = py / sy; let bd = 1e9, e = 0, sd = 1, w = w0;
			for (let i = 0; i < N; i++) {
				const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy || 1e-9, t = clamp(((X - p[0]) * dx + (Y - p[1]) * dy) / L, 0, 1), ex = X - p[0] - dx * t, ey = Y - p[1] - dy * t, d = ex * ex + ey * ey;
				if (d < bd) { bd = d; e = lerp(p[2], q[2], t); w = lerp(p[3], q[3], t); sd = (dx * ey - dy * ex) / Math.sqrt(L * (d || 1e-9)); }   // (past an end: how squarely to the side it lies)
			}
			const d = Math.sqrt(bd) * (Math.abs(sd) > 0.98 ? Math.sign(sd) : sd), v = amp * e * Math.min(1, Math.abs(sd) * 1.02) * (Math.exp(-((d / w) ** 2)) - trough * Math.exp(-(((d - 1.75 * w) / (1.25 * w)) ** 2)));
			const wx = ((px % cw) + cw) % cw; H[(cy + py) * AW + cx + wx] += v;
		}
	}
}
// The shirt (u along his girth from his left side: 4.55 his front, 9.1 his right side, 13.65 his back; v up from 13.2 off the grass)
{
	const F = 4.55, B = 13.65, y = v => v - 13.2;
	for (const [ mid, amp ] of [ [ F, 1 ], [ B, 0.72 ] ]) {
		for (const s of [ -1, 1 ]) {
			// Pulled from each armpit: they start close together there and open like a fan, one long one across the chest, the
			// rest short and shallow. (They were four fat ones side by side, each as deep as the next: with the shade in
			// their hollows on top they read on a white shirt as grey smears under the arm.)
			for (const [ v0, du, dv, bow, w, h ] of [ [ 22.5, 2.0, -0.35, 0.25, 0.15, 0.05 ], [ 22.0, 3.3, -1.9, 0.35, 0.17, 0.095 ], [ 21.4, 1.5, -1.9, 0.1, 0.15, 0.06 ], [ 20.7, 2.2, -3.5, -0.3, 0.19, 0.07 ] ]) {
				const u0 = mid + s * (4.1 + rr(-0.12, 0.25)), v1 = v0 + rr(-0.15, 0.15), k = rr(0.8, 1.2), hk = amp * rr(0.75, 1.2);
				fold("body", [ u0, y(v1) ], [ u0 - s * du * k * 0.5, y(v1 + dv * k * 0.5 + bow) ], [ u0 - s * du * k, y(v1 + dv * k) ], w, h * hk, 0.55, 2.3, 0.62);
			}
			// The waist: the cloth drops on one hip more than the other, in a few slanting folds of uneven length that run out
			// before the middle of him (even rolls all the way round read as a tyre).
			const slack = (s > 0) === (mid === F) ? 1 : 0.55;
			for (const [ v0, du, dv, w, h ] of [ [ 18.9, 2.6, -1.5, 0.18, 0.07 ], [ 17.6, 3.6, -0.9, 0.22, 0.1 ], [ 16.7, 1.7, 0.5, 0.17, 0.06 ] ]) {
				const u0 = mid + s * rr(4.3, 5.0), v1 = v0 + rr(-0.4, 0.4), k = rr(0.75, 1.2);
				fold("body", [ u0, y(v1) ], [ u0 - s * du * k * 0.5, y(v1 + dv * 0.5 - rr(0.25, 0.6)) ], [ u0 - s * du * k, y(v1 + dv) ], w, 1.35 * h * amp * slack * rr(0.85, 1.15), 0.6, 1.9, 0.75);
			}
			// and a few fine creases between them, short and thin, under the arm and on the slack side of the waist
			for (let i = 0; i < 5; i++) {
				const low = i > 2, u0 = mid + s * rr(2.4, 4.6), v0 = low ? rr(16.4, 18.6) : rr(19.6, 22.2), len = rr(0.8, 1.7);
				fold("body", [ u0, y(v0) ], [ u0 - s * len * 0.5, y(v0 - 0.4 * len + rr(-0.12, 0.12)) ], [ u0 - s * len, y(v0 - (low ? 0.35 : 1.0) * len) ], 0.085, 0.024 * amp * rr(0.7, 1.3), 0.6, 1.5, 0.8);
			}
			// the cloth hanging to the hem in long soft flutes, no two the same width or height, fading in from above
			for (const [ at, top, w, h ] of [ [ 0.95, 17.4, 0.3, 0.07 ], [ 2.3, 18.9, 0.42, 0.15 ], [ 3.75, 17.9, 0.34, 0.1 ] ]) {
				const u0 = mid + s * (at + rr(-0.4, 0.4)), t = top + rr(-0.7, 0.7);
				fold("body", [ u0 + s * rr(0.1, 0.7), y(t) ], [ u0 + rr(-0.2, 0.2), y(15.4) ], [ u0 + s * rr(-0.1, 0.4), y(11.6) ], w * 0.7, h * amp * rr(0.8, 1.2), 0.7, 1.7);
			}
			// off the point of the shoulder
			for (let i = 0; i < 2; i++) { fold("body", [ mid + s * (3.6 - 0.5 * i), y(24.4) ], [ mid + s * (2.7 - 0.5 * i), y(23.6) ], [ mid + s * (2.0 - 0.6 * i), y(22.3 - 0.4 * i) ], 0.22, 0.07 * amp); }
		}
		fold("body", [ mid - 1.6, y(18.2) ], [ mid - 0.1, y(17.35) ], [ mid + 1.5, y(18.0) ], 0.26, 0.1 * amp); fold("body", [ mid + 1.9, y(16.9) ], [ mid + 0.3, y(16.35) ], [ mid - 1.2, y(16.75) ], 0.22, 0.09 * amp);
	}
	for (const s of [ -1, 1 ]) { fold("body", [ B + s * 1.1, y(23.6) ], [ B + s * 1.35, y(21.4) ], [ B + s * 0.7, y(18.9) ], 0.34, 0.12, 0.8); }   // down the back between the shoulder blades
}
// A sleeve (u round the arm: 4.6 over the top, 2.3 behind, 6.9 in front, the join underneath; v out along it from the shoulder)
for (let i = 0; i < 7; i++) { const u0 = 1.0 + i * 1.25 + rr(-0.2, 0.2), s = u0 < 4.6 ? 1 : -1; fold("sleeve", [ u0, 0.4 + rr(0, 0.5) ], [ u0 + s * 0.45, 1.6 ], [ u0 + s * rr(0.3, 1.0), 4.4 ], rr(0.18, 0.28), rr(0.08, 0.14), 0.7); }
for (const u of [ 0.4, 1.7, 7.4, 8.8 ]) { fold("sleeve", [ u - 0.9, 1.0 ], [ u, 1.7 ], [ u + 0.9, 1.35 ], 0.2, 0.07); }
// A leg of the shorts (u round the thigh: 5.7 its outside, 2.85 behind, 8.55 in front, the join inside; v up from 9)
for (let i = 0; i < 5; i++) { fold("shorts", [ 10.9 - 0.12 * i, 3.9 + 0.22 * i ], [ 9.6 - 0.35 * i, 3.4 - 0.35 * i ], [ 8.9 - 0.75 * i, 0.4 + 0.3 * i ], rr(0.2, 0.32), rr(0.1, 0.17)); }   // out from the crotch, down the front of the thigh
for (let i = 0; i < 4; i++) { fold("shorts", [ 0.6 + 0.12 * i, 3.9 + 0.25 * i ], [ 1.8 + 0.35 * i, 3.2 - 0.2 * i ], [ 2.6 + 0.8 * i, 0.5 + 0.3 * i ], rr(0.22, 0.34), rr(0.1, 0.16)); }
for (let i = 0; i < 6; i++) { const u0 = 1.6 + i * 1.7 + rr(-0.3, 0.3); fold("shorts", [ u0, rr(2.4, 3.8) ], [ u0 + rr(-0.2, 0.2), 1.4 ], [ u0 + rr(-0.3, 0.3), -0.3 ], rr(0.26, 0.4), rr(0.1, 0.16), 0.8); }
for (const u of [ 4.4, 5.9, 7.2 ]) { fold("shorts", [ u, 7.9 ], [ u + 0.1, 6.4 ], [ u + rr(-0.5, 0.5), 5.0 ], 0.2, 0.09); }   // under the drawstring
// Soft copies of the heights: what the mesh itself is pushed by, and what the hollows are told from.
function blur (src, r) {
	const out = src.slice(), tmp = new Float32Array(src.length);
	for (const [ cx, cy, cw, ch ] of Object.values(CELL)) {
		for (let it = 0; it < 3; it++) {
			for (let y = 0; y < ch; y++) { let s = 0; const at = x => out[(cy + y) * AW + cx + (((x % cw) + cw) % cw)]; for (let x = -r; x <= r; x++) { s += at(x); } for (let x = 0; x < cw; x++) { tmp[(cy + y) * AW + cx + x] = s / (2 * r + 1); s += at(x + r + 1) - at(x - r); } }
			for (let x = 0; x < cw; x++) { let s = 0; const at = y => tmp[(cy + clamp(y, 0, ch - 1)) * AW + cx + x]; for (let y = -r; y <= r; y++) { s += at(y); } for (let y = 0; y < ch; y++) { out[(cy + y) * AW + cx + x] = s / (2 * r + 1); s += at(y + r + 1) - at(y - r); } }
		}
	}
	return out;
}
const Hs = blur(H, 7), Hw = blur(H, 26);
const heightAt = (T, cell, u, v) => {   // u, v in the cell's units; bilinear
	const [ cx, cy, cw, ch, uw, uh ] = CELL[cell], fx = u / uw * cw - 0.5, fy = clamp(v / uh * ch - 0.5, 0, ch - 1.001), x0 = Math.floor(fx), y0 = Math.floor(fy), a = fx - x0, b = fy - y0, at = (x, y) => T[(cy + Math.min(y, ch - 1)) * AW + cx + (((x % cw) + cw) % cw)];
	return lerp(lerp(at(x0, y0), at(x0 + 1, y0), a), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), a), b);
};
const cellUV = (cell, u, v) => { const [ cx, cy, cw, ch, uw, uh ] = CELL[cell]; return [ (cx + clamp(u / uw, 0.002, 0.998) * cw) / AW, (cy + clamp(v / uh, 0.004, 0.996) * ch) / AH ]; };
// Where a point of the cloth falls in its cell.
const bodyUV = (x, y, z) => { let a = Math.atan2(z, x) + PI / 2; if (a < 0) { a += 2 * PI; } return [ a / (2 * PI) * 18.2, y - 13.2 ]; };
const sleeveUV = (x, y, z) => [ (Math.atan2(x, y - 24.1) + PI) / (2 * PI) * 9.2, Math.abs(z) - 3.3 ];
const shortsUV = (x, y, z) => [ (Math.atan2(x, Math.abs(z) - 1.95) + PI) / (2 * PI) * 11.4, y - 9 ];
// ---------- the mesh, gathered up ----------
const M = { pos: [], nor: [], uv: [], jo: [], we: [], reg: [], edge: [], tuck: [], idx: [] };
function vert (p, n, uv, reg, part, edge = 255, tuck = 0, wp = p) {
	const l = Math.hypot(...n) || 1, W = [ ...weightsAt(wp[0], wp[1], wp[2], part) ].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = W.reduce((s, w) => s + w[1], 0) || 1;
	M.pos.push(...p); M.nor.push(n[0] / l, n[1] / l, n[2] / l); M.uv.push(...uv); M.reg.push(reg); M.edge.push(edge >= 254 ? edge : clamp(Math.round(edge * 32), 0, 250)); M.tuck.push(clamp(Math.round(tuck * 100), 0, 255));
	let left = 255; const q = W.map(([ , w ]) => { const k = Math.floor(w / sum * 255); left -= k; return k; }); q[0] += left;
	for (let k = 0; k < 4; k++) { M.jo.push(W[k] ? W[k][0] : 0); M.we.push(W[k] ? q[k] : 0); }
	return M.reg.length - 1;
}
const crossV = (u, v) => [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
// A tube: at(t, a) gives the point at height t round it at a; rows of t, n sides. Normals from the surface itself, turned out from
// the tube's middle.
function tube (rows, n, at, mk, cap) {
	const e = 1e-3, base = [], mids = rows.map(t => { const q = Array.from({ length: 8 }, (_, j) => at(t, j / 4 * PI)); return [ 0, 1, 2 ].map(k => q.reduce((s, p) => s + p[k], 0) / 8); });
	rows.forEach((t, r) => {
		for (let j = 0; j < n; j++) {
			const a = j / n * 2 * PI, p = at(t, a), du = at(t, a + e), dv = at(t + e, a);
			let nn = crossV(du.map((v, k) => v - p[k]), dv.map((v, k) => v - p[k]));
			if (nn[0] * (p[0] - mids[r][0]) + nn[1] * (p[1] - mids[r][1]) + nn[2] * (p[2] - mids[r][2]) < 0) { nn = nn.map(v => -v); }
			base.push(mk(p, nn, t, a));
		}
	});
	const tri = (a, b, c) => {   // the way round that faces out
		const P = i => M.pos.slice(i * 3, i * 3 + 3), A = P(a), g = crossV(P(b).map((v, k) => v - A[k]), P(c).map((v, k) => v - A[k])), m = [ 0, 1, 2 ].map(k => M.nor[a * 3 + k] + M.nor[b * 3 + k] + M.nor[c * 3 + k]);
		if (g[0] * m[0] + g[1] * m[1] + g[2] * m[2] >= 0) { M.idx.push(a, b, c); } else { M.idx.push(a, c, b); }
	};
	for (let r = 0; r < rows.length - 1; r++) { for (let j = 0; j < n; j++) { const a = base[r * n + j], b = base[r * n + (j + 1) % n], c = base[(r + 1) * n + j], d = base[(r + 1) * n + (j + 1) % n]; tri(a, b, c); tri(b, d, c); } }
	for (const [ r, c ] of cap || []) { for (let j = 0; j < n; j++) { tri(base[r * n + j], base[r * n + (j + 1) % n], c); } }
	return base;
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), D = PI / 180;
// bumps on a limb: [ along, how far along it reaches, round (degrees), how far round, height ]
const bumps = (list, t, a) => { let s = 0; for (const [ y, sy, th, st, h ] of list) { const d = wrap(a - th * D) / (st * D), e = (t - y) / sy; s += h * Math.exp(-d * d - e * e); } return s; };
// ---------- the legs: a from the front (+x) round to the outside ----------
const LEG_R = curve([ [ 0.55, 0.62 ], [ 1.1, 0.6 ], [ 1.7, 0.62 ], [ 2.5, 0.72 ], [ 3.5, 0.83 ], [ 4.6, 0.92 ], [ 5.5, 0.93 ], [ 6.3, 0.87 ], [ 7.0, 0.86 ], [ 7.6, 0.9 ], [ 8.4, 0.99 ], [ 9.4, 1.15 ], [ 10.5, 1.32 ], [ 11.8, 1.45 ], [ 12.6, 1.48 ] ]);
const LEG_X = curve([ [ 0.55, -0.12 ], [ 1.3, -0.14 ], [ 3, -0.12 ], [ 5, -0.12 ], [ 7.3, 0.02 ], [ 9, 0.06 ], [ 12, 0.02 ] ]);
const LEG_B = [
	[ 10.6, 1.7, 25, 45, 0.12 ], [ 8.75, 0.75, -52, 30, 0.21 ], [ 9.4, 1.0, 62, 30, 0.12 ],       // the quads, the teardrop over the inside of the knee
	[ 7.42, 0.42, 0, 34, 0.17 ], [ 7.5, 0.5, 58, 20, -0.07 ], [ 7.5, 0.5, -58, 20, -0.07 ], [ 6.72, 0.3, 0, 22, 0.05 ],   // the kneecap and the hollows beside it
	[ 10.6, 1.6, 180, 50, 0.13 ], [ 8.2, 0.7, 142, 20, 0.08 ], [ 8.2, 0.7, -142, 20, 0.08 ], [ 7.5, 0.6, 180, 24, -0.1 ],   // the hamstrings and their cords behind the knee
	[ 5.15, 1.05, -148, 38, 0.27 ], [ 5.45, 0.95, 146, 36, 0.2 ], [ 5.4, 1.0, 180, 12, -0.05 ],   // the calf's two heads, the inside one lower and fuller
	[ 4.3, 1.8, 74, 26, 0.06 ], [ 4.2, 2.2, 8, 20, 0.05 ], [ 1.7, 0.9, 180, 24, 0.07 ], [ 0.95, 0.3, 90, 26, 0.1 ], [ 1.05, 0.3, -90, 26, 0.12 ]   // the shin's edge, the heel cord, the ankle bones
];
const legRows = [ 0.6, 0.95, 1.35, 1.85, 2.5, 3.2, 3.9, 4.6, 5.2, 5.64, 5.86, 6.3, 6.75, 7.15, 7.5, 7.9, 8.4, 9.0, 9.8, 10.8, 11.9 ];
for (const s of [ -1, 1 ]) {
	const at = (y, a) => { const r = LEG_R(y)[0] + bumps(LEG_B, y, a) + 0.045 * (1 - S(5.74, 5.8, y)); return [ LEG_X(y)[0] + r * Math.cos(a), y, s * (HIPZ + r * Math.sin(a) * (1 - 0.05 * S(8, 5, y))) ]; };
	tube(legRows, 18, at, (p, n, y) => vert(p, n, FLAT, y < 5.75 ? 3 : 0, "leg"));
}
// ---------- the boots: sections along the foot from heel to toe ----------
{   // [ x, inner edge, outer edge, top, sole ] (z out from the middle of the leg, + outside)
	const FT = curve([ [ -1.42, -0.16, 0.16, 0.62, 0.1 ], [ -1.34, -0.36, 0.36, 0.98, -0.1 ], [ -1.1, -0.5, 0.5, 1.28, -0.2 ], [ -0.6, -0.58, 0.58, 1.42, -0.22 ], [ 0.0, -0.6, 0.62, 1.42, -0.2 ], [ 0.55, -0.6, 0.66, 1.3, -0.15 ], [ 1.05, -0.63, 0.74, 1.04, -0.15 ], [ 1.7, -0.7, 0.84, 0.8, -0.2 ], [ 2.3, -0.72, 0.84, 0.62, -0.22 ], [ 2.8, -0.66, 0.68, 0.5, -0.18 ], [ 3.15, -0.5, 0.44, 0.4, -0.1 ], [ 3.38, -0.24, 0.16, 0.28, 0.0 ] ]);
	const rows = [ -1.42, -1.34, -1.1, -0.6, 0, 0.55, 1.05, 1.7, 2.3, 2.8, 3.15, 3.38 ], pw = (v, k) => Math.sign(v) * Math.pow(Math.abs(v) + 1e-9, 2 / k);
	for (const s of [ -1, 1 ]) {
		const at = (x, a) => {
			const [ i, o, t, b ] = FT(x), cu = Math.cos(a), su = Math.sin(a), yc = lerp(b, t, 0.36), dome = su >= 0 ? t - yc : yc - b;
			return [ x, yc + dome * pw(su, su < 0 ? 5 : 2.35), s * (HIPZ + 0.06 + 0.05 * x + (i + o) / 2 + (o - i) / 2 * pw(cu, su < 0 ? 4 : 2.35) * (su < 0 ? 1 - 0.1 * su * su : 1)) ];
		};
		const mk = (p, nn) => vert(p, nn, FLAT, 4, "leg", 255, 0, [ p[0], 0.5, p[2] ]);
		const toe = mk([ 3.44, 0.14, s * (HIPZ + 0.19) ], [ 1, 0.1, 0 ]), heel = mk([ -1.45, 0.4, s * HIPZ ], [ -1, 0.1, 0 ]);
		tube(rows, 16, at, mk, [ [ rows.length - 1, toe ], [ 0, heel ] ]);
	}
}
// ---------- the arms: a from the top (+y) round to the front ----------
const ARM_R = curve([ [ 4.6, 0.92 ], [ 5.6, 0.93 ], [ 6.6, 0.92 ], [ 7.6, 0.86 ], [ 8.5, 0.76 ], [ 9.1, 0.73 ], [ 9.7, 0.78 ], [ 10.4, 0.82 ], [ 11.2, 0.77 ], [ 12.2, 0.64 ], [ 13.2, 0.52 ], [ 13.9, 0.47 ], [ 14.4, 0.46 ] ]);
const ARM_B = [
	[ 6.9, 1.1, 88, 40, 0.16 ], [ 6.4, 1.2, -95, 38, 0.15 ], [ 7.6, 0.8, -120, 22, 0.06 ], [ 6.2, 1.2, 0, 20, -0.04 ],   // the biceps in front, the triceps behind
	[ 9.1, 0.4, -92, 24, 0.13 ], [ 9.0, 0.5, 88, 26, -0.03 ], [ 10.0, 0.95, 52, 32, 0.15 ], [ 10.3, 1.0, 150, 34, 0.12 ], [ 10.6, 1.1, -70, 30, 0.05 ], [ 12.4, 1.0, 100, 16, 0.03 ],   // the point of the elbow, the forearm's two bellies
	[ 13.6, 0.3, -60, 24, 0.05 ]
];
const armRows = [ 5.0, 5.9, 6.7, 7.3, 7.9, 8.4, 8.8, 9.15, 9.55, 10.1, 10.8, 11.6, 12.5, 13.3, 13.9, 14.35 ];
for (const s of [ -1, 1 ]) {
	const at = (z, a) => { const r = ARM_R(z)[0] + bumps(ARM_B, z, a), f = S(11, 13.8, z); return [ -0.02 + r * Math.sin(a) * (1 + 0.22 * f), SHY + r * Math.cos(a) * (1 - 0.16 * f), s * z ]; };
	tube(armRows, 14, at, (p, n) => vert(p, n, FLAT, 5, "arm"));
}
// ---------- distance fields, and a mesh from one (surface nets: a point in each cell the surface crosses) ----------
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const capsule = (p, a, b, ra, rb) => { const ab = b.map((v, i) => v - a[i]), ap = p.map((v, i) => v - a[i]), t = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2), 0, 1); return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - lerp(ra, rb, t); };
const grad = (f, p, e = 0.01) => [ 0, 1, 2 ].map(k => { const a = p.slice(), b = p.slice(); a[k] += e; b[k] -= e; return (f(a) - f(b)) / (2 * e); });
function nets (f, lo, hi, c) {
	const n = lo.map((v, k) => Math.ceil((hi[k] - v) / c) + 1), at = (i, j, k) => (k * n[1] + j) * n[0] + i, V = new Float32Array(n[0] * n[1] * n[2]);
	for (let k = 0; k < n[2]; k++) { for (let j = 0; j < n[1]; j++) { for (let i = 0; i < n[0]; i++) { V[at(i, j, k)] = f([ lo[0] + i * c, lo[1] + j * c, lo[2] + k * c ]); } } }
	const id = new Map(), P = [], T = [];
	for (let k = 0; k < n[2] - 1; k++) { for (let j = 0; j < n[1] - 1; j++) { for (let i = 0; i < n[0] - 1; i++) {
		const s = [ 0, 0, 0 ]; let m = 0;
		for (let e = 0; e < 12; e++) {
			const ax = e >> 2, a = [ 0, 0, 0 ]; a[(ax + 1) % 3] = e & 1; a[(ax + 2) % 3] = (e >> 1) & 1; const b = a.slice(); b[ax] = 1;
			const va = V[at(i + a[0], j + a[1], k + a[2])], vb = V[at(i + b[0], j + b[1], k + b[2])];
			if ((va < 0) === (vb < 0)) { continue; }
			const t = va / (va - vb); for (let q = 0; q < 3; q++) { s[q] += a[q] + (b[q] - a[q]) * t; } m++;
		}
		if (m) { id.set(at(i, j, k), P.length); P.push([ lo[0] + (i + s[0] / m) * c, lo[1] + (j + s[1] / m) * c, lo[2] + (k + s[2] / m) * c ]); }
	} } }
	const quad = (a, b, d, e, flip) => { if (flip) { T.push([ a, d, b ], [ a, e, d ]); } else { T.push([ a, b, d ], [ a, d, e ]); } };
	for (let k = 1; k < n[2] - 1; k++) { for (let j = 1; j < n[1] - 1; j++) { for (let i = 1; i < n[0] - 1; i++) {
		const v0 = V[at(i, j, k)] < 0, I = (a, b, d) => id.get(at(i - a, j - b, k - d));
		if (v0 !== (V[at(i + 1, j, k)] < 0)) { quad(I(0, 1, 1), I(0, 0, 1), I(0, 0, 0), I(0, 1, 0), !v0); }
		if (v0 !== (V[at(i, j + 1, k)] < 0)) { quad(I(1, 0, 1), I(1, 0, 0), I(0, 0, 0), I(0, 0, 1), !v0); }
		if (v0 !== (V[at(i, j, k + 1)] < 0)) { quad(I(1, 1, 0), I(0, 1, 0), I(0, 0, 0), I(1, 0, 0), !v0); }
	} } }
	// evened out along the surface, and back onto it
	const nb = P.map(() => new Set()); for (const t of T) { for (let e = 0; e < 3; e++) { nb[t[e]].add(t[(e + 1) % 3]); nb[t[(e + 1) % 3]].add(t[e]); } }
	const onto = p => { for (let it = 0; it < 3; it++) { const g = grad(f, p), l2 = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1, d = f(p); for (let k = 0; k < 3; k++) { p[k] -= clamp(d / l2, -0.3, 0.3) * g[k]; } } };
	for (let it = 0; it < 6; it++) { const Q = P.map((p, i) => { const m = [ 0, 0, 0 ]; for (const j of nb[i]) { for (let k = 0; k < 3; k++) { m[k] += P[j][k] / nb[i].size; } } return p.map((v, k) => lerp(v, m[k], 0.5)); }); Q.forEach((q, i) => { onto(q); P[i] = q; }); }
	return { P, T };
}
// Cut a mesh where g(p) falls below nought: points near the cut are slid onto it, the triangles across it are split.
function cut (m, g, c) {
	const { P } = m, V = P.map(p => g(p));
	P.forEach((p, i) => { if (Math.abs(V[i]) < 0.33 * c) { const d = grad(g, p), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1; for (let k = 0; k < 3; k++) { p[k] -= V[i] * d[k] / l2; } V[i] = 0; } });
	const T = [], mid = new Map(), split = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(k)) { const t = V[a] / (V[a] - V[b]); mid.set(k, P.length); P.push(P[a].map((v, i) => lerp(v, P[b][i], t))); V.push(0); } return mid.get(k); };
	for (const t of m.T) {
		if (!t.some(i => V[i] > 0)) { continue; }
		const poly = [];   // the part of it on the near side
		for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if (V[a] >= 0) { poly.push(a); } if ((V[a] > 0 && V[b] < 0) || (V[a] < 0 && V[b] > 0)) { poly.push(split(a, b)); } }
		for (let e = 1; e + 1 < poly.length; e++) { T.push([ poly[0], poly[e], poly[e + 1] ]); }
	}
	return { P, T };
}
// The cut edges of a mesh, each as a ring of points in order.
function rings (T) {
	const E = new Set(); for (const t of T) { for (let e = 0; e < 3; e++) { E.add(`${t[e]},${t[(e + 1) % 3]}`); } }
	const next = new Map(); for (const k of E) { const [ a, b ] = k.split(",").map(Number); if (!E.has(`${b},${a}`)) { next.set(a, b); } }
	const out = []; while (next.size) { const r = []; let a = next.keys().next().value; while (next.has(a)) { r.push(a); const b = next.get(a); next.delete(a); a = b; } out.push(r); }
	return out;
}
// Lay a piece of cloth in the mesh: its points shared out between the cells of the atlas (doubled along the joins), and each
// cut edge turned in: a thickness, then up inside against him.
function cloth ({ P, T }, f, reg, part, cellOf, uvOf, edgeAt, tuckAt, inner) {
	const used = new Map(), first = new Map(), N = P.map(p => grad(f, p, 0.03));
	const put = (i, cell, far) => {
		const k = `${i},${cell},${far}`; if (used.has(k)) { return used.get(k); }
		const q = uvOf(cell, P[i]); used.set(k, vert(P[i], N[i], cellUV(cell, far ? CELL[cell][4] : q[0], q[1]), reg, part, edgeAt(P[i]), tuckAt(P[i])));
		if (!first.has(i)) { first.set(i, used.get(k)); } return used.get(k);
	};
	for (const t of T) {
		const cell = cellOf([ 0, 1, 2 ].map(k => (P[t[0]][k] + P[t[1]][k] + P[t[2]][k]) / 3)), full = CELL[cell][4], u = t.map(i => uvOf(cell, P[i])[0]);
		const over = Math.max(...u) - Math.min(...u) > full / 2;   // across the join of an unrolled cell: its near points put on the far side
		M.idx.push(...t.map((i, e) => put(i, cell, over && u[e] < full / 2 ? 1 : 0)));
	}
	for (const r of rings(T)) {
		if (r.length < 6) { console.log("a small hole", reg, r.map(i => P[i].map(v => +v.toFixed(2)))); continue; }
		const n = r.length, rows = [ [], [], [] ];
		for (const i of r) { const s = inner(P[i]); rows[0].push(first.get(i)); rows[1].push(vert(s[0], s[1], FLAT, reg, part, 0, tuckAt(P[i]), P[i])); rows[2].push(vert(s[2], s[3], FLAT, reg, part, 254, 0, P[i])); }
		for (let k = 0; k < 2; k++) { for (let j = 0; j < n; j++) { const a = rows[k][j], b = rows[k][(j + 1) % n], c = rows[k + 1][j], d = rows[k + 1][(j + 1) % n]; M.idx.push(b, a, c, b, c, d); } }
	}
}
// ---------- the shirt ----------
// [ height, half width, depth in front, depth behind, how far forward its middle is ]
const TORSO = curve([ [ 13, 3.58, 2.2, 2.42, 0 ], [ 14.4, 3.5, 2.14, 2.32, 0 ], [ 15.8, 3.34, 2.03, 2.08, 0 ], [ 17.2, 3.2, 1.96, 1.86, 0 ], [ 18.8, 3.22, 2.0, 1.82, 0 ], [ 20.4, 3.42, 2.14, 1.92, 0 ], [ 21.8, 3.5, 2.18, 2.02, 0 ], [ 23.0, 3.5, 2.02, 2.02, 0 ], [ 24.2, 3.42, 1.72, 1.9, -0.03 ], [ 25.2, 3.2, 1.42, 1.66, -0.1 ], [ 26.2, 3.0, 1.3, 1.5, -0.15 ] ]);
// How far a point is from the outline of a rounded box w wide and d deep (its gradient's length worked in, so it is even all round).
const oval = (x, z, d, w, n) => { const a = Math.abs(x) / d, b = Math.abs(z) / w, q = Math.pow(Math.pow(a, n) + Math.pow(b, n), 1 / n) || 1e-6, gx = Math.pow(a / q, n - 1) / d, gz = Math.pow(b / q, n - 1) / w; return (q - 1) / Math.max(0.05, Math.hypot(gx, gz)); };
const torsoF = ([ x, y, z ]) => { const [ w, df, db, ox ] = TORSO(y); return oval(x - ox, z, x >= ox ? df : db, w, 2.35); };
// the line of the shoulders: from the foot of the neck out to the point of the shoulder, falling away in front and behind
const yoke = ([ x, y, z ]) => { const az = Math.abs(z), t = 26.12 - 0.56 * S(0.9, 2.7, az) - 0.225 * Math.max(0, az - 1.1) - 0.1 * (x + 0.15) ** 2 - (x > 0 ? 0.05 * x : 0); return (y - t) * 0.94; };
const cuffAt = p => 7.55 + 0.12 * Math.sin(2 * Math.atan2(p[0], p[1] - 24.3));
const sleeveF = ([ x, y, z ]) => {
	const az = Math.abs(z), t = clamp((az - 2.6) / 5, 0, 1.2), yc = lerp(23.86, 24.32, S(0.05, 0.7, t)), up = lerp(1.2, 1.36, S(0, 0.75, t)), dn = lerp(1.65, 1.42, S(0, 0.7, t)), rx = lerp(1.6, 1.38, S(0, 0.55, t)) + 0.1 * S(0.6, 1, t);
	return Math.max(oval(x + 0.05, y - yc, rx, y > yc ? up : dn, 2), (2.0 - az) * 0.8);
};
const onSleeve = p => S(3.3, 4.5, Math.abs(p[2]) - Math.max(0, 22.9 - p[1]) * 0.6);
const foldShirt = p => { const s = onSleeve(p), join = 1 - 0.75 * Math.exp(-(((s - 0.5) / 0.25) ** 2)), neck = 1 - S(23.6, 25.0, p[1]) * (1 - S(2.0, 3.2, Math.abs(p[2]))); return (s < 1 ? heightAt(Hs, "body", ...bodyUV(...p)) * (1 - s) * neck * join : 0) + (s > 0 ? heightAt(Hs, "sleeve", ...sleeveUV(...p)) * s * join : 0); };
const shirtF = p => smin(smax(torsoF(p), yoke(p), 0.9), sleeveF(p), 1.15) - foldShirt(p);
// the edges: the hem, dipping a little behind; the cuffs; the neck, a round one lower at the throat
const hemY = p => 14.05 + 0.18 * S(-1, 1.5, p[0]) + 0.1 * Math.sin(3 * Math.atan2(p[2], p[0]) + 0.6);
const neckG = p => (Math.hypot(p[0] + 0.12, p[2]) < 2.4 && p[1] > 24 ? 25.8 - 0.17 * (p[0] + 0.15) + 0.08 * p[2] * p[2] - p[1] : 9);
{
	const c = 0.44;
	let m = nets(shirtF, [ -3.4, 13.2, -8.6 ], [ 3.4, 26.9, 8.6 ], c);
	m = cut(m, p => p[1] - hemY(p), c); m = cut(m, p => cuffAt(p) - Math.abs(p[2]), c); m = cut(m, neckG, c);
	cloth(m, shirtF, 1, "shirt", q => (onSleeve(q) > 0.5 ? "sleeve" : "body"), (cell, p) => (cell === "sleeve" ? sleeveUV(...p) : bodyUV(...p)), p => Math.max(0, Math.min(p[1] - hemY(p), cuffAt(p) - Math.abs(p[2]), neckG(p))),
		p => { const az = Math.abs(p[2]); return az > 4.6 && p[1] > 21 ? 0.36 * S(4.8, 7.2, az) : p[1] < 17 ? 0.3 * S(17.5, 14.4, p[1]) : 0; },
		p => {
			if (Math.abs(p[2]) > 6) { const s = Math.sign(p[2]), dy = p[1] - SHY, l = Math.hypot(p[0], dy), a = [ p[0] / l, dy / l ]; return [ [ p[0] - a[0] * 0.1, p[1] - a[1] * 0.1, p[2] + s * 0.02 ], [ -a[0], -a[1], s * 0.6 ], [ a[0] * 0.8, SHY + a[1] * 0.8, p[2] - s * 0.95 ], [ -a[0], -a[1], s * 0.4 ] ]; }
			if (p[1] > 22) { const l = Math.hypot(p[0] + 0.12, p[2]), a = [ (p[0] + 0.12) / l, p[2] / l ]; return [ [ p[0] - a[0] * 0.1, p[1] + 0.02, p[2] - a[1] * 0.1 ], [ -a[0] * 0.4, 1, -a[1] * 0.4 ], [ p[0] - a[0] * 0.42, p[1] - 0.55, p[2] - a[1] * 0.42 ], [ -a[0], 0.4, -a[1] ] ]; }
			const l = Math.hypot(p[0], p[2]), a = [ p[0] / l, p[2] / l ]; return [ [ p[0] - a[0] * 0.09, p[1] - 0.03, p[2] - a[1] * 0.09 ], [ -a[0] * 0.4, -1, -a[1] * 0.4 ], [ p[0] * 0.88, p[1] + 0.9, p[2] * 0.9 ], [ -a[0], -0.5, -a[1] ] ];
		});
}
// ---------- the shorts ----------
const SEAT = curve([ [ 11, 3.05, 1.72, 1.8 ], [ 12.4, 3.2, 1.8, 1.98 ], [ 13.4, 3.18, 1.8, 1.98 ], [ 14.2, 3.0, 1.7, 1.76 ], [ 15.0, 2.8, 1.52, 1.5 ], [ 16.4, 2.6, 1.4, 1.36 ], [ 17.6, 2.6, 1.4, 1.36 ] ]);
const LEGS = curve([ [ 8.6, 2.03, 1.6, 1.74, 0.05 ], [ 9.6, 2.02, 1.6, 1.74, 0.05 ], [ 11, 1.97, 1.6, 1.78, 0.02 ], [ 12.4, 1.86, 1.62, 1.86, 0 ], [ 14, 1.6, 1.6, 1.8, 0 ] ]);   // [ height, middle out, half width, half depth, forward ]
const seatF = ([ x, y, z ]) => { const [ w, df, db ] = SEAT(y); return Math.max(oval(x, z, x >= 0 ? df : db, w, 2.4), 12.35 - y, y - 16.9); };
const legF = ([ x, y, z ]) => { const [ zc, w, d, ox ] = LEGS(y); return Math.max(oval(x - ox, Math.abs(z) - zc, d, w, 2.1), y - 14.2); };
const foldShorts = p => heightAt(Hs, "shorts", ...shortsUV(...p)) * S(0.05, 0.6, Math.abs(p[2])) * (1 - S(14.5, 16, p[1]));
const shortsF = p => smin(seatF(p), legF(p), 0.9) - foldShorts(p);
const legHem = p => 10.05 + 0.3 * S(1.4, 3.6, Math.abs(p[2])) + 0.08 * Math.sin(3 * Math.atan2(p[0], Math.abs(p[2]) - 2) + 1);
{
	const c = 0.44;
	let m = nets(shortsF, [ -3, 8.3, -4.8 ], [ 3, 17.5, 4.8 ], c);
	m = cut(m, p => p[1] - legHem(p), c); m = cut(m, p => 15.9 - p[1], c);   // (their top is inside the shirt)
	cloth(m, shortsF, 2, "shorts", () => "shorts", (cell, p) => shortsUV(...p), p => Math.max(0, p[1] - legHem(p)), p => 0.4 * S(12.6, 9.6, p[1]),
		p => {
			if (p[1] > 15) { return [ [ p[0] * 0.9, p[1] + 0.02, p[2] * 0.9 ], [ 0, 1, 0 ], [ p[0] * 0.6, p[1] + 0.03, p[2] * 0.6 ], [ 0, 1, 0 ] ]; }
			const s = Math.sign(p[2]), dz = Math.abs(p[2]) - 2, l = Math.hypot(p[0], dz) || 1, a = [ p[0] / l, dz / l ];
			return [ [ p[0] - a[0] * 0.09, p[1] - 0.03, s * (Math.abs(p[2]) - a[1] * 0.09) ], [ -a[0] * 0.4, -1, -s * a[1] * 0.4 ], [ a[0] * 1.3, p[1] + 1.0, s * (1.98 + a[1] * 1.3) ], [ -a[0], -0.5, -s * a[1] ] ];
		});
}
// ---------- the hands: loosely closed, the palm down (the arms out) ----------
{
	const h = q => {   // the right hand: x forward (the thumb's side), y up, z out from the wrist
		const palm = Math.hypot(Math.max(Math.abs(q[0] - 0.02) - lerp(0.3, 0.42, clamp(q[2], 0, 1)), 0), Math.max(Math.abs(q[1] - 0.02) - 0.06, 0), Math.max(Math.abs(q[2] - 0.62) - 0.52, 0)) - 0.22;
		const wrist = Math.max(oval(q[0] - 0.02, q[1], 0.5, 0.37, 2), -0.7 - q[2], q[2] - 0.3);
		let g = 9;
		[ [ 0.5, 1.2, 1.0, 0.5 ], [ 0.18, 1.28, 1.08, 0.62 ], [ -0.14, 1.22, 1.02, 0.74 ], [ -0.44, 1.1, 0.82, 0.88 ] ].forEach(([ x, z, L, c ], i) => {
			const r = i === 3 ? 0.135 : 0.155, a = c * 0.95, b = a + c * 0.95, e = b + c * 0.6, k0 = [ x, 0.05, z - 0.1 ], k1 = [ x * 0.97, 0.05 - Math.sin(a) * L * 0.46, z + Math.cos(a) * L * 0.46 ], k2 = [ x * 0.93, k1[1] - Math.sin(b) * L * 0.32, k1[2] + Math.cos(b) * L * 0.32 ], k3 = [ x * 0.9, k2[1] - Math.sin(e) * L * 0.24, k2[2] + Math.cos(e) * L * 0.24 ];
			g = smin(g, Math.min(capsule(q, k0, k1, r * 1.08, r), capsule(q, k1, k2, r, r * 0.95), capsule(q, k2, k3, r * 0.95, r * 0.8)), 0.05);
		});
		const t0 = [ 0.38, -0.06, 0.12 ], t1 = [ 0.74, -0.2, 0.62 ], t2 = [ 0.7, -0.34, 1.04 ], t3 = [ 0.58, -0.44, 1.36 ];
		return smin(smin(smin(palm, wrist, 0.3), g, 0.14), Math.min(capsule(q, t0, t1, 0.24, 0.18), capsule(q, t1, t2, 0.175, 0.155), capsule(q, t2, t3, 0.155, 0.12)), 0.16);
	};
	const m = nets(h, [ -1.1, -1.5, -1.0 ], [ 1.3, 0.8, 2.9 ], 0.15), N = m.P.map(p => grad(h, p, 0.02)), K = 0.98;
	for (const s of [ -1, 1 ]) {
		const b = M.reg.length;
		m.P.forEach((p, i) => vert([ p[0] * K, SHY + p[1] * K, s * (WR + 0.12 + p[2] * K) ], [ N[i][0], N[i][1], s * N[i][2] ], FLAT, 6, "hand"));
		for (const t of m.T) { if (s > 0) { M.idx.push(b + t[0], b + t[1], b + t[2]); } else { M.idx.push(b + t[0], b + t[2], b + t[1]); } }
	}
}
// ---------- check the faces turn out, and write it ----------
{
	const byReg = {}; let small = 0;
	for (let t = 0; t < M.idx.length; t += 3) {
		const q = M.idx.slice(t, t + 3), P = q.map(i => M.pos.slice(i * 3, i * 3 + 3)), n = crossV(P[1].map((v, k) => v - P[0][k]), P[2].map((v, k) => v - P[0][k])), m = [ 0, 1, 2 ].map(k => q.reduce((s, i) => s + M.nor[i * 3 + k], 0));
		if (Math.hypot(...n) < 2e-4) { small++; }
		if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { byReg[M.reg[q[0]]] = (byReg[M.reg[q[0]]] || 0) + 1; }
	}
	console.log("triangles facing in, by region:", JSON.stringify(byReg), "slivers:", small);
}
// ---------- longer legs: the body is made above at the old rig's sizes, then stretched ----------
// An athlete's knee is about 0.28 of his height and his crotch near half: made at the old sizes, his knee was at 0.23 and
// the crotch at 0.39, so he looked short in the leg. Below the hip joint (14.6) every height from the ankle up grows by
// LEG_K; the trunk from there to the shoulders (24.35) is squeezed to take the hips' rise, less the TOP_UP the shoulders
// go up; the neck and the arms (out to the sides here) only move up by TOP_UP. The same numbers are in 41a (LEG_K3,
// TOP_UP3), where the rig's bones get the new lengths. Each point keeps its old height too (in the two spare bytes), as the
// kit's painting is placed by it.
const LEG_K = 1.16, TOP_UP = 0.9, ANK = 0.8, HIP0 = 14.6, H1 = ANK + (HIP0 - ANK) * LEG_K, TRUNK = (SHY + TOP_UP - H1) / (SHY - HIP0);
// (the bends between the three stretches rounded off over 0.6 each way, or the collar and the top of the shorts showed a crease)
const warp0 = y => (y <= ANK ? y : y <= HIP0 ? ANK + (y - ANK) * LEG_K : y <= SHY ? H1 + (y - HIP0) * TRUNK : y + TOP_UP);
const warpS = y => { let s = 0; for (let k = 0; k <= 8; k++) { s += warp0(y - 0.6 + 0.15 * k); } return s / 9; };   // the same in 41a: warpY3
const warpY = (y, z) => lerp(warpS(y), y + TOP_UP, S(3.0, 4.6, Math.abs(z)) * S(21.0, 23.0, y));
const Y0 = new Float32Array(M.reg.length);
for (let i = 0; i < M.reg.length; i++) {
	const y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2], s = (warpY(y + 0.01, z) - warpY(y - 0.01, z)) / 0.02;
	Y0[i] = y; M.pos[i * 3 + 1] = warpY(y, z);
	const nx = M.nor[i * 3], ny = M.nor[i * 3 + 1] / s, nz = M.nor[i * 3 + 2], l = Math.hypot(nx, ny, nz) || 1;
	M.nor[i * 3] = nx / l; M.nor[i * 3 + 1] = ny / l; M.nor[i * 3 + 2] = nz / l;
}
const y0At = i => Math.round(clamp(Y0[i] / 34, 0, 1) * 65535);
const nv = M.reg.length, ni = M.idx.length, buf = Buffer.alloc(12 + nv * 32 + ni * 2);
if (nv > 65535) { throw new Error("too many points"); }
buf.write("FFB2", 0, "ascii"); buf.writeUInt32LE(nv, 4); buf.writeUInt32LE(ni, 8);
let o = 12;
for (const v of M.pos) { buf.writeFloatLE(v, o); o += 4; }
for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) { buf.writeInt8(Math.round(M.nor[i * 3 + k] * 127), o++); } buf.writeUInt8(y0At(i) >> 8, o++); }
for (const v of M.uv) { buf.writeUInt16LE(Math.round(clamp(v, 0, 1) * 65535), o); o += 2; }
for (const v of M.jo) { buf.writeUInt8(v, o++); }
for (const v of M.we) { buf.writeUInt8(v, o++); }
for (let i = 0; i < nv; i++) { buf.writeUInt8(M.reg[i], o++); buf.writeUInt8(M.edge[i], o++); buf.writeUInt8(M.tuck[i], o++); buf.writeUInt8(y0At(i) & 255, o++); }
for (const i of M.idx) { buf.writeUInt16LE(i, o); o += 2; }
fs.writeFileSync(path.join(root, "assets", "body.bin"), buf);
const cnt = {}; for (const r of M.reg) { cnt[r] = (cnt[r] || 0) + 1; }
console.log(`assets/body.bin: ${nv} vertices, ${ni / 3} triangles, ${buf.length} bytes; points by region ${JSON.stringify(cnt)}`);
// The folds' picture: red and green the slope (what the mesh already carries mostly taken out), blue the shade in the hollows.
{
	const row = AW * 3 + 1, raw = Buffer.alloc(row * AH);
	for (let y = 0; y < AH; y++) { for (let x = 0; x < AW; x++) { const p = y * row + 1 + x * 3; raw[p] = 128; raw[p + 1] = 128; raw[p + 2] = 255; } }
	for (const [ cx, cy, cw, ch, uw, uh ] of Object.values(CELL)) {
		const at = (x, y) => { const i = (cy + clamp(y, 0, ch - 1)) * AW + cx + (((x % cw) + cw) % cw); return H[i] - 0.6 * Hs[i]; };
		for (let y = 0; y < ch; y++) { for (let x = 0; x < cw; x++) {
			const dx = (at(x + 1, y) - at(x - 1, y)) / 2 * cw / uw, dy = (at(x, y + 1) - at(x, y - 1)) / 2 * ch / uh, l = Math.hypot(dx, dy, 1), i = (cy + y) * AW + cx + x, p = (cy + y) * row + 1 + (cx + x) * 3;
			raw[p] = Math.round(127.5 - 127.5 * dx / l); raw[p + 1] = Math.round(127.5 - 127.5 * dy / l); raw[p + 2] = Math.round(255 * clamp(1 - 5.5 * Math.max(0, Hw[i] - Hs[i]), 0.35, 1));
		} }
	}
	for (let y = AH - 1; y >= 0; y--) { const r = y * row; for (let k = row - 1; k >= 1; k--) { raw[r + k] = (raw[r + k] - (y ? raw[r - row + k] : 0)) & 255; } raw[r] = 2; }
	const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) { c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } return c >>> 0; }), crc = b => { let c = 0xffffffff; for (const v of b) { c = crcT[(c ^ v) & 255] ^ (c >>> 8); } return (c ^ 0xffffffff) >>> 0; };
	const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, "ascii"); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
	const ih = Buffer.alloc(13); ih.writeUInt32BE(AW, 0); ih.writeUInt32BE(AH, 4); ih[8] = 8; ih[9] = 2;
	const png = Buffer.concat([ Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)) ]);
	fs.writeFileSync(path.join(root, "assets", "kit-folds.png"), png); console.log(`assets/kit-folds.png: ${png.length} bytes`);
}
