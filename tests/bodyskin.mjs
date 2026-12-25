// Run: node tests/bodyskin.mjs   The modelled body (assets/body.bin, made by tools/body-make.mjs) has smooth skin
// weights round the shoulders (no soft points at their outer corners when the arms hang down) and relaxed hands
// (fingers closed and curled toward the palm, not straight out and spread). Reads the file only; no browser.
import fs from "node:fs";
import { tally } from "./_env.mjs";
const { check, done } = tally();
const file = process.argv[2] || new URL("../assets/body.bin", import.meta.url);
const b = fs.readFileSync(file), m = b.readUInt32LE(4), f32 = (o, n) => new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4));
check("the body is in the form the game reads (FFB2)", b.toString("ascii", 0, 4) === "FFB2");
const o1 = 12 + m * 20, pos = f32(12, m * 3), jo = b.subarray(o1, o1 + m * 4), we = b.subarray(o1 + m * 4, o1 + m * 8), reg = Uint8Array.from({ length: m }, (_, v) => b[o1 + m * 8 + v * 4]);
// The rig's joints: chest 2, sh0 5, ha0 7, sh1 8, ha1 10; and the ones in between at each shoulder (18 to 20 and 24 to 26: half
// the arm's swing, then all of it with a third and two thirds of its twist), which count as that much arm.
const ARM = [ { 5: 1, 18: 0.5, 19: 1, 20: 1 }, { 8: 1, 24: 0.5, 25: 1, 26: 1 } ], CH = 2, HA = [ 7, 10 ], WRIST = 14.05
// (the arms' line, out to the sides as the body is made: 24.35 before the legs were made longer, which lifted the shoulders 0.9: 41a TOP_UP3)
const SHY = 24.35 + 0.9;
// The shoulders: the arm's share of each point between the chest and the upper arm, and the biggest difference
// between two points less than 0.5 apart on the upper shoulder.
let worst = 0, fewest = 1e9;
for (const i of [ 0, 1 ]) {
	const pts = [];
	for (let v = 0; v < m; v++) {
		const y = pos[v * 3 + 1], z = Math.abs(pos[v * 3 + 2]);
		if (y < 21.5 || z < 2 || z > 7 || (pos[v * 3 + 2] < 0) !== (i === 0)) { continue; }
		let a = 0, c = 0;
		for (let k = 0; k < 4; k++) { const j = jo[v * 4 + k], w = we[v * 4 + k], q = ARM[i][j]; if (q) { a += w * q; c += w * (1 - q); } else if (j === CH) { c += w; } }
		if (a + c > 200) { pts.push([ pos[v * 3], y, pos[v * 3 + 2], a / (a + c) ]); }
	}
	fewest = Math.min(fewest, pts.length);
	for (const p of pts) { for (const q of pts) { if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.5) { worst = Math.max(worst, Math.abs(p[3] - q[3])); } } }
}
check("round the shoulders the skin turns with the arm evenly: two points under 0.5 apart differ by under 0.25 in the arm's share", fewest > 20 && worst < 0.25, `${worst.toFixed(2)} (${fewest} points or more a shoulder)`);
// The hands: how far the hand reaches out past the wrist along the arm, and how far down (toward the palm) it hangs.
const reach = [ 0, 0 ], tip = [ [ 0, 0 ], [ 0, 0 ] ];
for (let v = 0; v < m; v++) {
	if (reg[v] !== 6) { continue; }
	const i = pos[v * 3 + 2] < 0 ? 0 : 1, top = jo[v * 4];
	if (top !== HA[i]) { continue; }
	const out = Math.abs(pos[v * 3 + 2]) - WRIST;
	reach[i] = Math.max(reach[i], out);
	if (out > 1.6) { tip[i][0] += SHY - pos[v * 3 + 1]; tip[i][1]++; }
}
const drop = tip.map(([ s, n ]) => (n ? s / n : 0));
check("the fingers are curled: the hand reaches no more than 2.8 past the wrist (straight, they reached 3.6)", Math.max(...reach) < 2.8, JSON.stringify(reach.map(x => +x.toFixed(2))));
check("and curled toward the palm: the ends of the fingers are on average at least 0.4 below the wrist's line (straight, 0.24)", Math.min(...drop) > 0.4, JSON.stringify(drop.map(x => +x.toFixed(2))));
process.exitCode = done() ? 1 : 0;
