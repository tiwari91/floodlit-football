	// ---------- starts, turns and stops ----------
	// Drawing only, on High graphics (?run=old: as before). The run itself is a loop (41a), so every start looked like a
	// run fading in and every stop like one fading out. Here three recorded moments (assets/moves.bin, tools/mocap-convert.mjs)
	// are laid over it: a man driving off from a stand, a man pulling up, and a turn at speed off the outside foot. They are
	// kept by stride, not by time, so arms, trunk and swinging leg always go with the feet that 41a sets down on the grass.
	// His steps are his own too: quick and short as he sets off and as he pulls up, where the simulation's stride (p.stride,
	// which times his touches on the ball) only follows his speed. The drawn stride runs ahead of it for a moment and then
	// eases back into step; a man on the ball keeps the simulation's stride throughout, so boot and ball still meet.
	const RUN3 = /[?&]run=old\b/.test(location.search) ? null : { state: 0 };
	function loadMoves3D () {
		if (!RUN3 || RUN3.state || gfxLevel !== "high" || typeof fetch !== "function") { return; }
		RUN3.state = 1;
		fetch("assets/moves.bin").then(r => { if (!r.ok) { throw new Error("moves"); } return r.arrayBuffer(); }).then(buf => {
			const dv = new DataView(buf), n = dv.getUint32(4, true); let q = 8;
			for (let c = 0; c < n; c++) {
				const L = dv.getUint8(q); let name = ""; for (let k = 0; k < L; k++) { name += String.fromCharCode(dv.getUint8(q + 1 + k)); } q += 1 + L;
				const m = { p0: dv.getFloat32(q, true), p1: dv.getFloat32(q + 4, true), n: dv.getUint32(q + 8, true), tail: dv.getUint32(q + 12, true) }, len = (m.n + m.tail) * 69; q += 16;
				m.d = new Float32Array(len); for (let k = 0; k < len; k++) { m.d[k] = dv.getInt16(q + k * 2, true) / 32767; } q += len * 2; RUN3[name] = m;
				const Q = new THREE.Quaternion(), e = new THREE.Euler(); m.e = new Float32Array((m.n + m.tail) * 9);   // (hips, spine and chest as angles, worked out once)
				for (let k = 0; k < m.n + m.tail; k++) { for (let j = 0; j < 3; j++) { const a = k * 69 + j * 4; e.setFromQuaternion(Q.set(m.d[a], m.d[a + 1], m.d[a + 2], m.d[a + 3]).normalize()); m.e[k * 9 + j * 3] = e.x; m.e[k * 9 + j * 3 + 1] = e.y; m.e[k * 9 + j * 3 + 2] = e.z; } }
			}
			RUN3.state = 2;
		}).catch(() => { RUN3.state = -1; });   // (the run as before)
	}
	const MOVE3 = new WeakMap(), MOVEP3 = new WeakMap(), TAU3 = Math.PI * 2, STRIDE_MIN3 = 0.32;   // radians a frame: about six steps a second (five in the recordings, but he is at full pace here in half the time)
	const near3 = a => a - TAU3 * Math.round(a / TAU3);
	// One man's moment for this picture, or null. ph: the stride to draw him with; cad: how much quicker than the simulation's.
	// s, b, t: how much of the start, the stop and the turn; sx, bx: how far through the first two (in strides); tail: seconds since he stopped.
	function moveOf3 (r, p, acc, lat, spd, on) {
		if (!RUN3 || gfxLevel !== "high" || !on || window.__ffRunOff) { if (RUN3) { (r.probe ? MOVEP3 : MOVE3).delete(p); } return null; }
		if (RUN3.state !== 2) { loadMoves3D(); return null; }
		const M = r.probe ? MOVEP3 : MOVE3, now = animNow3(), st = p.stride || 0; let S = M.get(p);
		const dts = S ? now - S.at : -1, ds = S ? st - S.st : 0;
		if (S && dts === 0) { return S; }
		if (!S || !(dts > 0 && dts < 6) || Math.abs(ds) > 1.2 || Math.hypot(p.x - S.x, p.y - S.y) > 40) {
			const h = hashStr(`${p.seedName || p.name || p.idx}~moves`);
			S = { off: 0, ph: st, cad: 1, s: 0, b: 0, t: 0, sx: 9, bx: 9, tail: 9, sw: 0, sm: 0, bm: 0, c0: 0, own: 0.82 + 0.3 * ((h >>> 3) % 97) / 96, quick: 0.94 + 0.12 * ((h >>> 11) % 97) / 96, bon: false, son: false, side: 1, slow: spd, stopped: 0, bw: 0, end: 0, on: [], tilt: 0, cut: 0, own3: [ 0, 1, 2 ].map(() => ({ m: null, k: 0, mir: false, w: 0, id: "" })) }; M.set(p, S);
			S.at = now; S.st = st; S.x = p.x; S.y = p.y; S.v = spd; return S;
		}
		const ball0 = !!ball && ball.owner === p, free = !ball0, ease = (a, b, n) => a + (b - a) * (1 - Math.exp(-dts / n)), cyc = x => (x - Math.PI / 2) / TAU3;
		S.slow = Math.min(spd, S.slow + 0.05 * dts);   // the slowest he has gone of late
		let ph = S.ph + ds, step = Math.abs(ds);
		// Setting off: from a stand (or a walk) the stride starts again on the foot that is to go first; from a jog he goes on as he is.
		if (!S.son && acc > 0.035 && spd > 0.1 && spd < 2.2 && S.slow < 1.7 && !(p.plant > 0)) {
			S.son = true; S.sw = 0; S.bon = false; const c = cyc(ph), fr = c - Math.floor(c);
			if (spd < 0.55 && free) { S.sm = Math.abs(fr - 0.68) < 0.25 ? 1 : 0; const c1 = Math.floor(c) + (S.sm ? 0.68 : 0.18); ph += (c1 - c) * TAU3; S.c0 = Math.floor(c) + (S.sm ? 0.5 : 0); }
			else { S.sm = 0; S.c0 = Math.floor(c) - (spd < 0.8 ? 0 : 1); }
		}
		if (S.son) {
			S.sx = cyc(ph) - S.c0; S.sw = Math.max(S.sw, clamp((acc - 0.03) / 0.05, 0, 1));
			if (S.sx > 2.4 || spd < 0.08 || acc < -0.04) { S.son = false; }
			else if (free) { const want = STRIDE_MIN3 * S.quick * S.sw * clamp(spd / 0.3, 0, 1) * clamp((2.2 - S.sx) / 0.6, 0, 1) * dts; if (want > step) { ph += want - step; step = want; } }
		}
		// Pulling up: how long he has left at this rate, and so which footfall will be his last. The steps shorten and quicken to it.
		if (!S.bon && acc < -0.045 && spd > 0.7) {
			const n = clamp(spd / -acc, 6, 60), c = cyc(ph), e = Math.max(c + 0.4, c + n * STRIDE_MIN3 / TAU3);
			S.bon = true; S.son = false; S.end = Math.round(e * 2) / 2; S.bm = Math.abs(S.end - Math.round(S.end)) > 0.25 ? 1 : 0; S.bw = 0; S.stopped = 0;
		}
		if (S.bon) {
			const c = cyc(ph), left = Math.max(1, spd / Math.max(0.03, -acc));
			S.bw = Math.max(S.bw, clamp((-acc - 0.035) / 0.05, 0, 1));
			if (spd > 0.16) {
				if (free && acc < -0.02) { const want = clamp((S.end - c) * TAU3 / left, 0.12, 0.36) * dts; if (want > step && c < S.end) { ph += want - step; step = want; } }
				if ((acc > 0.02 && spd > 0.5) || c > S.end + 0.6) { S.bon = false; }
				S.tail = 0;
			} else { S.stopped = 1; S.tail += dts / 60; if (S.tail > 0.85) { S.bon = false; } }
			S.bx = 2 - Math.max(0, S.end - cyc(ph));
		}
		// Turning at speed: the outside foot comes down a little sooner, to push off.
		const push = clamp((Math.abs(lat) - 0.035) / 0.06, 0, 1) * clamp((spd - 0.7) / 0.8, 0, 1);
		if (push > 0.05) { S.side = lat > 0 ? 1 : -1; }
		if (push > 0.4 && S.t < 0.35 && free) { const c = cyc(ph) + (S.side > 0 ? 0 : 0.5), to = Math.ceil(c) - c; if (to > 0.08 && to < 0.6) { ph += 0.35 * step; step *= 1.35; } }
		// And back into step with the simulation's stride, the shorter way round (at once when he is standing, his feet still).
		S.off = near3(ph - st);
		if (spd < 0.05) { S.off = S.bon ? S.off : 0; }
		else if (!S.son && !S.bon) { const k = (ball0 ? 0.3 : 0.06) * Math.abs(ds); S.off -= clamp(S.off, -k, k); step = Math.max(0.2 * Math.abs(ds), step + (S.off - near3(ph - st))); }
		else if (ball0) { const k = 0.3 * Math.abs(ds); S.off -= clamp(S.off, -k, k); }
		S.ph = st + S.off; S.cad = Math.abs(ds) > 1e-4 ? clamp(step / Math.abs(ds), 0.5, 4) : 1;
		const shuf = 1 - clamp(p.shuf || 0, 0, 1);
		S.s = ease(S.s, S.son ? S.sw * S.own * shuf * clamp((2.4 - S.sx) / 1.1, 0, 1) : 0, S.son ? 2 : 7);
		S.b = ease(S.b, S.bon ? S.bw * S.own * shuf * (S.stopped ? clamp((0.85 - S.tail) / 0.6, 0, 1) : 1) : 0, S.bon ? 3 : 6);
		S.t = ease(S.t, push * shuf * Math.min(1, S.own), push > S.t ? 3 : 6);
		S.cut = Math.max(clamp(push * 2, 0, 1), S.cut - 0.05 * dts);
		S.at = now; S.st = st; S.x = p.x; S.y = p.y; S.v = spd;
		return S;
	}
	// One joint of a recording at sample k (a fraction), into q; mir: the other way round (his left for his right).
	const MSWAP3 = [ 0, 1, 2, 3, 4, 8, 9, 10, 5, 6, 7, 14, 15, 16, 11, 12, 13 ];
	const MARMS3 = [ 5, 6, 8, 9 ];
	let MOVE_Q3 = null, MOVE_V3 = null;
	function moveQ3 (m, k, j, mir, q) {
		const i = Math.min(m.n + m.tail - 1, Math.max(0, Math.floor(k))), i1 = Math.min(m.n + m.tail - 1, i + 1), t = clamp(k - i, 0, 1), a = i * 69 + (mir ? MSWAP3[j] : j) * 4, b = a + (i1 - i) * 69, d = m.d;
		q.set(d[a] + (d[b] - d[a]) * t, d[a + 1] + (d[b + 1] - d[a + 1]) * t, d[a + 2] + (d[b + 2] - d[a + 2]) * t, d[a + 3] + (d[b + 3] - d[a + 3]) * t).normalize();
		if (mir) { q.x = -q.x; q.y = -q.y; }
		return q;
	}
	// What is on him now, in S.on: recording, sample, mirrored, how much.
	function movesOn3 (S) {
		const o = S.on, put = (m, k, mir, w, id) => { const e = S.own3[o.length]; e.m = m; e.k = k; e.mir = mir; e.w = w; e.id = id; o.push(e); }; o.length = 0;
		if (S.t > 0.08) { const m = RUN3.turn, u = (S.ph - Math.PI / 2) / TAU3 + (S.side > 0 ? 0 : 0.5); put(m, (u - Math.floor(u)) * (m.n - 1), S.side < 0, 0.8 * (S.t - 0.08) / 0.92, "t"); }
		if (S.s > 0.02) { const m = RUN3.start, x = S.sx > 2 ? S.sx - 1 : Math.max(0, S.sx); put(m, x / 2 * (m.n - 1), !!S.sm, S.s, "s"); }
		if (S.b > 0.02) { const m = RUN3.stop, x = clamp((S.bx - m.p0) / (m.p1 - m.p0), 0, 1); put(m, S.stopped ? m.n - 1 + Math.min(m.tail, S.tail * 30) : x * (m.n - 1), !!S.bm, S.b, "b"); }
		return o;
	}
	// The trunk, before the legs are placed (they hang from the hips). The body's lean from the feet stays the game's own.
	function moveTrunk3 (r, S) {
		if (!MOVE_Q3) { MOVE_Q3 = new THREE.Quaternion(); MOVE_V3 = new THREE.Vector3(); }
		let dy = 0, dz = 0; const h0 = r.hips.rotation.z;
		for (const { m, k, mir, w, id } of S.on) {
			const last = m.n + m.tail - 1, i = clamp(Math.floor(k), 0, last), i1 = Math.min(last, i + 1), t = clamp(k - i, 0, 1), g = mir ? -1 : 1, u = w * (id === "t" ? 0.75 : 0.9), E = m.e;
			for (let j = 0; j < 3; j++) {
				const a = i * 9 + j * 3, b = i1 * 9 + j * 3, o = (j === 0 ? r.hips : j === 1 ? r.spine : r.chest).rotation;
				let ex = g * lerp3(E[a], E[b], t), ey = g * lerp3(E[a + 1], E[b + 1], t), ez = lerp3(E[a + 2], E[b + 2], t);
				if (j === 0) { if (id === "s") { ez -= 0.16 * clamp(1.8 - S.sx, 0, 1); } else if (id === "t") { ex -= 0.5 * r.root.rotation.x; ey *= 0.6; } }
				const y = lerp3(o.y, ey, u), z = lerp3(o.z, ez, u); dy += y - o.y; dz += z - o.z; o.set(lerp3(o.x, ex, u), y, z);
			}
		}
		const n = r.neck.rotation; n.set(n.x, n.y - dy * 0.8, n.z - dz * 0.8);   // the head stays up, looking where it was
		S.tilt = r.hips.rotation.z - h0;   // (the boots hang from the hips: they are turned back by as much, to lie flat on the grass)
	}
	// The boots, before the legs are placed: turned back by the hips' tilt, and one in the air never into the grass, however he leans.
	function overGrass3 (r, S, f) {
		const tz = r.root.rotation.z, tx = r.root.rotation.x, low = ANK3 + 0.25 + 2.4 * Math.sin(Math.max(0, -(f.toe + S.tilt + tz)));
		return ((low + f.z * Math.sin(tx)) / Math.cos(tx) - f.x * Math.sin(tz)) / Math.cos(tz);
	}
	function moveBoots3 (r, S, G) {
		for (const f of G.feet) { f.toe -= S.tilt; if (!f.st && !f.stp) { f.y = Math.max(f.y, overGrass3(r, S, f)); } }
	}
	// The arms, once the legs are placed; and the leg swinging through (never the one on the grass): its boot goes where the
	// recording has it, against his own hips, and never lower than the grass, however he is leaning.
	function moveLimbs3 (r, S, G) {
		const q = MOVE_Q3, B = r.moveBones || (r.moveBones = [ r.sh[0], r.el[0], r.sh[1], r.el[1] ]);
		for (const { m, k, mir, w, id } of S.on) {
			for (let j = 0; j < 4; j++) { B[j].quaternion.slerp(moveQ3(m, k, MARMS3[j], mir, q), w * (id === "t" ? 0.7 : 0.9)); }
			if (id === "b" && S.stopped) { continue; }
			for (let i = 0; i < 2; i++) {
				const f = G.feet[i], u = f.st || f.stp ? 0 : 0.85 * w * Math.sin(Math.PI * clamp(f.sv, 0, 1)) * clamp((1 - f.sv) / 0.3, 0, 1) * (G.mov ?? 1);
				if (u < 0.02) { continue; }
				moveQ3(m, k, 12 + i * 3, mir, q); MOVE_V3.set(0, -LEG_B3, 0).applyQuaternion(q); MOVE_V3.y -= LEG_A3; moveQ3(m, k, 11 + i * 3, mir, q); MOVE_V3.applyQuaternion(q).applyQuaternion(r.hips.quaternion);
				const hj = hipAt3(r, i); f.x = lerp3(f.x, hj[0] + MOVE_V3.x, u); f.y = lerp3(f.y, hj[1] + MOVE_V3.y, u); f.z = lerp3(f.z, hj[2] + MOVE_V3.z, u * 0.6);
				f.y = Math.max(f.y, overGrass3(r, S, f)); footTo3(r, i, f.x, f.y, f.z, f.toe, f.roll || 0);
			}
		}
	}
	// Stood still with a foot away from where he would stand: it is picked up and put there, one at a time, not dragged
	// over the grass. F: the held foot (plantFeet3), nx, nz: its place; returns true while it is in the air.
	const SETTLE3 = 1.7;
	function settleStep3 (S, i, f, F, nx, nz, dts, mov, sc) {
		if (!F.stp) {
			const e = Math.hypot(F.x - nx, F.z - nz) / sc; F.wait = e > SETTLE3 ? (F.wait || 0) + dts : 0;
			const air = !F.st && e > 0.5;   // (he came to a stand with this one off the grass: it is put down from where it is)
			if (!air && (e <= SETTLE3 || F.wait < 5 || S.f[1 - i].stp)) { return false; }
			F.stp = { t: 0, n: 9 + Math.min(6, e), x: F.x, z: F.z, up: 0.8 + 0.16 * Math.min(6, e), y: air ? Math.max(0, (F.ly ?? ANK3) - ANK3) : 0 };
		}
		const P = F.stp; P.t += dts; const u = clamp(P.t / P.n, 0, 1), k = smooth3(u);
		F.x = P.x + (nx - P.x) * k; F.z = P.z + (nz - P.z) * k; f.stp = true; f.st = false; f.sv = 0.5; f.y = ANK3 + P.up * Math.sin(Math.PI * u) + P.y * (1 - k); f.toe = -0.35 * Math.sin(Math.PI * Math.min(1, u * 1.3));
		if (u >= 1) { F.stp = null; F.wait = 0; f.stp = false; f.st = true; f.y = ANK3; f.toe = 0; }
		return !!F.stp;
	}
