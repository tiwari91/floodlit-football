	/* ---------- how the footballers move ----------
	   Drawing only: everything here reads the simulation and never writes to it. The feet are placed
	   rather than swung: each foot is set down on the grass and stays there while the body passes over
	   it (its stance), then is carried through to the next footfall (its swing), and the legs reach
	   their feet through a two-bone solve (hip to knee to ankle). The cadence is the simulation's own
	   (p.stride, which also times the touches on the ball); the length of each step comes from the
	   ground speed, so a planted boot never slides. */
	// How far the drawn moment sits behind the integer timers (kickA, windUp, jump...): the picture is
	// drawn part of the way from the last frame to this one (38-camera), and the replays between two
	// recorded frames, so a strike lands on the frame the ball goes rather than a frame either side.
	let animLag = 0;
	// The drawing's own clock, in simulation frames: the match frame less that lag, or along the clip in a replay
	// (animBase, set by applyReplay). What is drawn from one picture to the next (a planted boot held where it
	// landed, how hard he is speeding up or turning) is worked out against it, so it holds at any frame rate,
	// in slow motion and in a replay alike.
	let animBase = null;
	const animNow3 = () => (animBase === null ? frame : animBase) - animLag;
	let probeTick = 0;   // test hooks only (51): each probed pose is its own moment
	const PROBE3 = { prevDir: new Map(), yawSt: new Map(), rigOf: new Map() };
	const IK_SOFT3 = 0.48;   // legIK3's soft reach (rig units)
	// The legs: thigh and shin. They were 7.3 and 6.5, which put his knee at 0.23 of his height (an athlete's is near
	// 0.28) and made him look short in the leg; both are LEG_K3 longer now, and the body (tools/body-make.mjs) is
	// stretched the same way. The hips (the rig's pelvis joint) still stand at HIPS_Y3 when he is upright, so every
	// pose that sets their height keeps its meaning; the hip joints sit HIP_DY3 above them (it was 1 below), and the
	// trunk above is shorter, the shoulders TOP_UP3 higher than before.
	const LEG_K3 = 1.16, TOP_UP3 = 0.9, ANK3 = 0.8, HIP_W3 = 1.95, HIPS_Y3 = 15.6;
	const LEG_A3 = 7.3 * LEG_K3, LEG_B3 = 6.5 * LEG_K3, LEG3 = LEG_A3 + LEG_B3, HIP_DY3 = ANK3 + LEG3 - HIPS_Y3;
	const TRUNK_K3 = (24.35 + TOP_UP3 - ANK3 - LEG3) / (24.35 - 14.6);   // the trunk's squeeze, hip joint to shoulder
	const SEAT_UP3 = HIP_DY3 + 1;   // how much higher his thighs are under his hips than they were (a seated man's hips go down by it)
	// A height on the old body, where it is now: the stretch, its bends rounded off as tools/body-make.mjs does (warpY).
	const warp03 = y => (y <= ANK3 ? y : y <= 14.6 ? ANK3 + (y - ANK3) * LEG_K3 : y <= 24.35 ? ANK3 + LEG3 + (y - 14.6) * TRUNK_K3 : y + TOP_UP3);
	const trunkY3 = y => { let s = 0; for (let k = 0; k <= 8; k++) { s += warp03(y - 0.6 + 0.15 * k); } return s / 9; };
	// The hips' height for a pose made for the old legs, with him low on them (kneeling, on his haunches): the hip joints
	// as far above the knees and feet as the longer legs, folded the same way, put them.
	const foldHips3 = h => h - SEAT_UP3 + (LEG_K3 - 1) * (h - 1 - ANK3);
	const GRAV_FIG3 = 0.07;   // a man in the air: rig units a frame, a frame (a touch over real gravity, for snap)
	// A figure's size against the rig (drawFigures3D scales each player: taller and broader men).
	// His body type: [ height, breadth ], read from what he is. Keepers, centre-backs and target men are tall,
	// ball-winners stocky, pace merchants and poachers shorter and slighter; his own seed and frame spread the
	// rest, so a side has big men and small men you can tell apart on the broadcast camera.
	const BODY_ROLE3 = { gk: [ 0.06, 0.02 ], def: [ 0.03, 0.03 ], mid: [ -0.01, -0.01 ], fwd: [ 0, 0 ] };
	const BODY_TRAIT3 = { target: [ 0.07, 0.06 ], winner: [ 0.01, 0.07 ], pace: [ -0.06, -0.06 ], poacher: [ -0.03, -0.02 ], playmaker: [ -0.02, -0.04 ], sweeper: [ 0, 0 ] };
	function bodyType3 (p) {
		if (!(p.team >= 0) || p.role === "staff" || !p.build) { return [ 1, 1 ]; }
		const r = BODY_ROLE3[p.role] || [ 0, 0 ], t = BODY_TRAIT3[p.trait] || [ 0, 0 ];
		const ht = clamp(0.93 + 0.12 * p.build.seed + r[0] + t[0], 0.86, 1.14);
		const br = clamp(1 + 1.7 * ((p.build.girth || 1) - 1) + r[1] + t[1] + 0.35 * (ht - 1), 0.86, 1.16);   // tall men a little broader
		return [ 1 + (ht - 1) * 0.55, br ];   // (a real squad: 1.68 to 1.96 m or so. The whole spread drew boys beside giants)
	}
	const figScale3 = p => bodyType3(p)[0];
	// How he runs (read by pose3D). build() (27) gives each man his own arm carriage, elbow bend, lean, bounce and
	// twist at random; here, once, his pace and frame bend them (a quick man leans in and drives his arms, a big man
	// rolls his shoulders, bends his elbows more and bounces less), and he gets his own head carriage: how much it
	// nods with each footfall, and for a few a roll from side to side.
	function runStyle3 (p) {
		const g = p.build;
		if (!g || g.arm === undefined || !(p.team >= 0) || p.role === "staff") { return RUN_PLAIN3; }
		if (!g.styled) {
			g.styled = 1;
			const h = hashStr(`${p.seedName || p.name || p.idx}~run`), r = k => ((h >>> k) % 97) / 96;
			const pace = clamp(((A(p, "pac") || 65) - 66) / 18, -1, 1), bw = clamp((bodyType3(p)[1] - 1) / 0.15, -1, 1);
			g.arm = clamp(g.arm + 0.14 * pace - 0.06 * bw, 0.7, 1.35);
			g.elbow += 0.06 * bw;
			g.lean = clamp(g.lean + 0.04 * pace, -0.03, 0.12);
			g.bounce = clamp(g.bounce - 0.15 * bw + 0.08 * pace, 0.6, 1.35);
			g.twist = clamp(g.twist + 0.2 * bw, 0.6, 1.45);
			g.head = 0.4 + r(21);
			g.roll = r(25) < 0.3 ? 0.6 + 0.6 * r(3) : 0.15;
		}
		return g;
	}
	const RUN_PLAIN3 = { arm: 1, elbow: 0, lean: 0, bounce: 1, twist: 1, head: 0.8, roll: 0.15 };
	// One leg to a point: the ankle at (Dx, Dy, Dz) from the hip joint, in his own frame (x forward, y up,
	// z to his right). The thigh swings forward on hip z and out on hip x, the knee folds the shin back,
	// and the ankle lays the foot flat (plus toe: + lifts the toes, - points them).
	function legIK3 (r, i, Dx, Dy, Dz, toe = 0, roll = 0) {
		// (a soft reach: within the last 3.5% of the leg's length the ankle comes short of its target smoothly rather than
		// the knee snapping straight. The knee's bend changes fastest of all as the leg straightens, so a foot passing in
		// and out of reach (a push-off, a long stride, a lean) flicked the knee open and shut in a picture.)
		const A = LEG_A3, B = LEG_B3, L = A + B - 0.02, d0 = Math.hypot(Dx, Dy, Dz), ds = L - IK_SOFT3, d = clamp(d0 > ds ? ds + IK_SOFT3 * (1 - Math.exp(-(d0 - ds) / IK_SOFT3)) : d0, 4, L), lc = Math.hypot(Dy, Dz) || 1e-6;
		const ax = Math.atan2(-Dz, -Dy), fold = Math.PI - Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1));
		const az = Math.atan2(Dx, lc) + Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1));
		r.hip[i].rotation.x = ax; r.hip[i].rotation.z = az;
		r.kn[i].rotation.z = -fold; r.an[i].rotation.z = fold - az + toe; r.an[i].rotation.x = -ax * 0.8 + roll;
	}
	// The same, with the ankle's target in his own (root) frame: measured from where the hip joint really
	// is, and turned into the pelvis's frame (it leans, rolls and twists with the stride), so a foot put
	// on the grass stays there whatever the hips do.
	const rx3 = (v, a) => { const c = Math.cos(a), s = Math.sin(a), y = v[1] * c - v[2] * s; v[2] = v[1] * s + v[2] * c; v[1] = y; return v; };
	const ry3 = (v, a) => { const c = Math.cos(a), s = Math.sin(a), x = v[0] * c + v[2] * s; v[2] = -v[0] * s + v[2] * c; v[0] = x; return v; };
	const rz3 = (v, a) => { const c = Math.cos(a), s = Math.sin(a), x = v[0] * c - v[1] * s; v[1] = v[0] * s + v[1] * c; v[0] = x; return v; };
	function hipAt3 (r, i) {
		const e = r.hips.rotation, v = rx3(ry3(rz3([ 0, HIP_DY3, i ? HIP_W3 : -HIP_W3 ], e.z), e.y), e.x), P = r.hips.position;
		return [ P.x + v[0], P.y + v[1], P.z + v[2] ];
	}
	function footTo3 (r, i, X, Y, Z, toe = 0, roll = 0) {
		const hj = hipAt3(r, i), e = r.hips.rotation, d = rz3(ry3(rx3([ X - hj[0], Y - hj[1], Z - hj[2] ], -e.x), -e.y), -e.z);
		legIK3(r, i, d[0], d[1], d[2], toe, roll);
	}
	// The run, walk, backpedal or side-shuffle for one frame: where each ankle goes, in his own frame, and
	// how high the hips ride. ph is the simulation's stride phase; face his drawn facing (the ground speed
	// is split against it, so a man still turning runs on his feet, not sideways across them).
	// o: crouch (lower the hips), wide (feet apart), fwd/lift/toe per leg (a foot eased forward, a heel up).
	function gait3 (p, ph, face, mir, o = {}) {
		const bt = bodyType3(p), sc = bt[0] * bt[1];
		const vxw = mir * (p.vx || 0), vzw = p.vy || 0, c = Math.cos(face), s = Math.sin(face);
		let vf = (vxw * c + vzw * s) / sc, vl = (-vxw * s + vzw * c) / sc;
		const spd = Math.hypot(p.vx || 0, p.vy || 0), g = p.build || { stride: 1 }, shuf = clamp(p.shuf || 0, 0, 1);
		// The cadence, exactly as stepLimbs advances p.stride: so many cycles a frame at this speed.
		const dph = Math.PI * 2 * (0.95 + 0.5 * spd) / (g.stride || 1) * (1 + 0.35 * shuf) / 60 * clamp(spd / 0.4, 0, 1) * (o.cad || 1);   // (o.cad: his drawn steps quicker than that, 41d)
		const T = dph > 1e-4 ? Math.PI * 2 / dph : 1e9;
		let vr = Math.hypot(vf, vl);
		const ux = vr > 1e-4 ? vf / vr : 1, uz = vr > 1e-4 ? vl / vr : 0;
		let back = clamp(-ux, 0, 1), side = Math.abs(uz), sgn0 = clamp(uz * 3, -1, 1);
	// How far he is going backwards or sideways (and which side) shapes the stride: eased over a few frames from one
	// drawn picture to the next (gs, gaitState3), as the simulation can swing his run round against his facing in a
	// frame, and the stride's shape followed it in one picture: the gallop's second foot thrown half a stride along its
	// cycle, the feet set wide or narrow, the swinging boot jumping.
	const gs = o.gs;
	if (gs) {
		if (gs.ok && gs.dts > 0) { const k = 1 - Math.exp(-gs.dts / 4); gs.back += (back - gs.back) * k; gs.side += (side - gs.side) * k; gs.sg += (sgn0 - gs.sg) * k; }
		else if (!(gs.ok && gs.dts === 0 && gs.side !== undefined)) { gs.back = back; gs.side = side; gs.sg = sgn0; }
		back = gs.back; side = gs.side; sgn0 = gs.sg;
	}
		// Running he is in the air between footfalls (each foot down for under a third of the cycle at a
		// sprint); walking there is a moment on both feet. Backwards and sideways, shorter and quicker.
		const jogK = smooth3(clamp((vr - 0.4) / 0.45, 0, 1)), runK = clamp((vr - 1.0) / 1.8, 0, 1);   // a walk turns to a jog (a moment in the air) by 0.85, a jog to a sprint by 2.8
		// The length of a footfall's travel under him is the ground passed while it is down: where that
		// would be further than a leg reaches, the foot is down for less of the stride (more time in the air).
		const Lmax = 17 * (1 - back) * (1 - side) + 10 * back + 11 * side * (1 - back);
		const beta = clamp(Math.min(0.62 - 0.26 * jogK - 0.12 * runK + 0.06 * back, Lmax / Math.max(1e-3, vr * T)), 0.16, 0.62);
		// (barely moving, the stride shrinks to nothing: the cadence slows with the speed, so the stride came out full
		// length at any speed, and a man drifting at a hundredth of a walk, his direction flickering, had his feet thrown
		// a full stride one way then the other every frame: the standing players shaking)
		const L = Math.min(vr * beta * T, Lmax) * smooth3(clamp((spd - 0.1) / 0.14, 0, 1)), land = (o.land ?? 0.4) - 0.12 * back;   // a foot comes down a little ahead of the hip and leaves further behind
		const mov = clamp(spd / 0.35, 0, 1), still = 1 - mov;
		const comp = (0.012 + 0.04 * jogK + 0.04 * runK) * mov;   // the stance knee gives under him, more the harder he runs
		const hr0 = (0.4 + 0.6 * jogK + 0.8 * runK) * mov;   // the heel peels up before the toe leaves
		const wide0 = 0.15 + (o.wide || 0) + 0.5 * side * mov;
		const feet = [];
		// Sideways he gallops rather than crossing his feet: the leading foot steps out and the other
		// follows it in a moment later, instead of the two alternating half a stride apart.
		// (o.cut: turning hard at a run he is side on for a moment too, but he runs through it, one foot then the other)
		const sideK = smooth3(clamp((side - 0.45) / 0.35, 0, 1)) * (1 - back), off1 = Math.PI - sideK * (1 - (o.cut || 0)) * 0.7 * Math.PI * (gs ? sgn0 : uz >= 0 ? 1 : -1);
		// The swinging foot's height: a shuffle, a jog, a sprinter's heel up under him. Sideways the feet skim the
		// grass however fast he goes (heels flung up as in a sprint had a keeper hopping across his goal like a frog).
		const lift = (0.9 * (1 - 0.45 * sideK) + 2.0 * jogK * (1 - 0.92 * sideK) + 5 * runK * runK * (1 - sideK) + 1.6 * clamp(p.sprintAmt || 0, 0, 1) * (1 - sideK) + 0.6 * shuf * (1 - 0.7 * sideK)) * mov;   // (a jog keeps the heel low; a flat-out sprint drives it up to the seat)
		const wide = wide0 + 2.6 * sideK * mov;   // and wider, so the following foot comes in beside the leading one, not onto it
		for (let i = 0; i < 2; i++) {
			const sgn = i ? 1 : -1, phi = ph + (i ? off1 : 0);
			const u = (((phi - Math.PI / 2) / (Math.PI * 2)) % 1 + 1) % 1;   // 0 as this foot lands (as its arm is furthest back)
			const st = u < beta, sv = st ? u / beta : (u - beta) / (1 - beta);
			let al, y, toe;
			if (st) {
				al = L * (land - sv);
				const hr = hr0 * smooth3(clamp((sv - 0.55) / 0.45, 0, 1));
				y = ANK3 + hr; toe = -Math.asin(clamp(hr / 3.2, 0, 0.9)) + 0.18 * (1 - jogK) * mov * clamp(1 - sv / 0.12, 0, 1);   // walking, the heel strikes toes-up
			} else {
				// Through the air: a curve from where it left to where it lands, leaving at the ground's pace
				// and slowing to meet it; up high behind him at a sprint (the heel to the hip), low at a walk.
				const Tsw = (1 - beta) * T, p0 = -L * (1 - land), p1 = L * land, m0 = -vr * Math.min(Tsw, 60) * 0.6, m1 = -vr * Math.min(Tsw, 60) * 0.55;   // (coming down already sweeping back toward the ground's pace: at a quarter of it, the boot stopped dead in the air then jumped back at the footfall)
				const s2 = sv * sv, s3 = s2 * sv;
				al = (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + sv) * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * m1;
				const peak = 0.5 - 0.1 * jogK - 0.12 * runK, k = Math.log(0.5) / Math.log(peak);
				y = ANK3 + hr0 * (1 - smooth3(clamp(sv / 0.25, 0, 1))) + lift * Math.sin(Math.PI * Math.pow(sv, k));
				toe = lerp3(-0.3 - 0.2 * jogK - 0.3 * runK, 0.08 + 0.22 * (1 - jogK), smooth3(sv)) * mov;
				if (toe < 0) { y = Math.max(y, ANK3 - 3.4 * Math.sin(toe)); }
			}
			let x = al * ux + (o.fwd ? o.fwd[i] : 0), z = sgn * (HIP_W3 + wide) + al * uz + (o.out ? o.out[i] : 0);   // (out: a foot set wider, the outside one in a turn)
			y += o.lift ? o.lift[i] : 0; if (o.toe) { toe += o.toe[i]; }
			feet.push({ x, y, z, toe, st, sv, hz: sgn * HIP_W3 });
		}
		// Side-stepping, the feet never cross: the travelling foot stops short of the planted one.
		// (the gap shared between the two by how free each is: none for a planted foot, most for one just off the grass,
		// little for one about to land, so the share never changes hands in a picture and neither boot jumps across)
		{
			const over = 1.6 - (feet[1].z - feet[0].z);
			if (over > 0 && !(feet[0].st && feet[1].st)) {
				const fr = f => (f.st ? 0 : 0.05 + (1 - f.sv) * (1 - f.sv)), w0 = fr(feet[0]), w1 = fr(feet[1]);
				feet[0].z -= over * w0 / (w0 + w1); feet[1].z += over * w1 / (w0 + w1);
			}
		}
		// How high the hips can ride: no higher than lets every planted foot (before its heel rises) reach
		// the grass with the knee a touch bent; in the air between footfalls, eased from one to the next.
		const reachAt = f => { const kk = 1 - 0.01 * still - comp * Math.sin(Math.PI * clamp(f.sv / 0.8, 0, 1)), dz = f.z - f.hz; return Math.sqrt(Math.max(0, (LEG3 * kk) ** 2 - f.x * f.x - dz * dz)) + f.y; };
		// Neither foot down: between the last footfall's height and the next's.
		// (a foot that has just come down still counts as the end of the air time: the height eases from there onto it.
		// Read from the other foot's swing alone, the landing frame put the hips back up toward take-off height for one
		// picture, a flick of both knees at every footfall of a run)
		const L0 = L * (1 - land), L1 = L * land, fl = feet.reduce((m, f) => (f.st ? (f.sv < 0.12 ? 1 : m) : Math.max(m, f.sv)), 0);
		const hOff = Math.sqrt(Math.max(0, (LEG3 * (1 - comp * 0.3)) ** 2 - L0 * L0 * 0.4)) + ANK3 + hr0, hOn = Math.sqrt(Math.max(0, (LEG3 * (1 - 0.01 * still)) ** 2 - L1 * L1)) + ANK3;
		const hAir = lerp3(hOff, hOn, smooth3(fl)) + 0.3 * runK * Math.sin(Math.PI * fl);
		const sup = feet.filter(f => f.st);
		let h = hAir;
		if (sup.length) {
			// The weighted feet set the height; one just landing takes the weight over a frame or two rather than snapping
			// the hips down, and one late in its step gives it up as gradually (it used to drop out of the count at 80% of
			// the step, and the hips stood up by as much as 1.6 in a picture). A foot only part weighted asks for less
			// (its need eased up by up to 3), so as one takes over from the other the height runs on from one to the other.
			let m = Infinity, W = 0;
			for (const f of sup) {
				f.need = reachAt(f); f.ramp = smooth3(clamp(f.sv / 0.12, 0, 1)) * (1 - smooth3(clamp((f.sv - 0.6) / 0.35, 0, 1)));
				m = Math.min(m, f.need + 3 * (1 - f.ramp)); W = Math.max(W, f.ramp);
			}
			h = lerp3(hAir, m, W);
		}
		h = Math.min(h, LEG3 * (1 - 0.01 * still) + ANK3) - (o.crouch || 0);
		// Late in a step the heel comes up as far as it must to keep the toes on the grass.
		for (const f of feet) {
			if (!f.st) { continue; }
			const dz = f.z - f.hz, r2 = (LEG3 - 0.05) ** 2 - f.x * f.x - dz * dz;
			const yMin = r2 > 0 ? h - Math.sqrt(r2) : h;
			if (yMin > f.y) { const up = Math.min(yMin - f.y, 3); f.y += up; f.toe -= Math.asin(clamp(up / 3.2, 0, 0.9)); }
		}
		return { h, feet, runK, jogK, L, beta, vf, vl, vr, mov };
	}
	// The drawn legs never jump. The simulation can stop a man dead, turn him or move his stride on in one frame, and a leg
	// half way through the air was then on the grass, or a third of a stride back, in the next picture. Here, once his whole
	// pose is set: where a joint turns more than LEG_POP3 further in a frame than it was already turning, what is over is held
	// back and let in over the next few frames. A leg moving smoothly, however fast, is left exactly as it was posed, and so
	// is the leg that kicks, tackles or takes a touch (the boot has to be at the ball on its frame), and a man going to ground.
	const LEGE3 = new WeakMap(), LEGEP3 = new WeakMap(), LEG_POP3 = 0.14, LEG_LET3 = 3, LEG_DOWN3 = 0.7;   // radians a frame; frames, in the air and on the grass
	// The lowest of one boot's sole, heel or toe, as his pose stands.
	function soleLow3 (r, i) {
		r.an[i].updateWorldMatrix(true, false); const m = r.an[i].matrixWorld.elements, y = m[13] - 0.8 * m[5];
		return Math.min(y - 1.3 * m[1], y + 3.4 * m[1]);
	}
	function easeLegs3 (r, p) {
		const M = r.probe ? LEGEP3 : LEGE3, now = animNow3(); let S = M.get(p);
		if (!S) { S = { q: new Float64Array(10), v: new Float64Array(10), o: new Float64Array(10), sv: [ 0, 0 ] }; M.set(p, S); }
		const dts = S.t === undefined ? -1 : now - S.t, near = Math.hypot(p.x - S.x, p.y - S.y) < 40;
		const ground = p.fall > 0 || p.dive > 0 || p.diveCd > 0 || p.slideAI > 0 || p.lunge > 0 || p.jump > 0 || p.celebA > 0;
		const live = dts >= 0 && dts < 5 && near && !ground && window.__ffLegEase !== false;
		const kf = p.build && p.build.left ? 0 : 1, busy = p.kickA > 0 || p.windUp > 0 || p.pokeA > 0;
		for (let i = 0; i < 2; i++) {
			const own = (busy && i === kf) || (ball && ball.owner === p && i === 0 && p.touchPh !== undefined), f = r.gait && r.gait.feet[i], down = !!(f && f.st), let3 = own ? 1 : down ? LEG_DOWN3 : lerp3(LEG_LET3, 0.7, f ? smooth3(clamp((f.sv - 0.5) / 0.35, 0, 1)) : 0);   // (and gone by the time the foot comes down)
			// (a leg he stands on is bent by where his boot is held on the grass: that is never held back. Nor is a footfall in its
			// time; only one that comes from the middle of a swing. sv: how far through the swing this foot was, -1 on the grass)
			const free = !own && (!down || (S.sv[i] >= 0 && S.sv[i] < 0.75));
			let held = 0;
			for (let j = 0; j < 5; j++) {
				const k = i * 5 + j, e = (j < 2 ? r.hip[i] : j === 2 ? r.kn[i] : r.an[i]).rotation, ax = j === 0 || j === 4 ? "x" : "z", q = e[ax];
				if (!live) { S.o[k] = 0; S.v[k] = 0; }
				else if (dts > 0) {
					const t = q - S.q[k], d = Math.atan2(Math.sin(t), Math.cos(t)) / dts, x = d - S.v[k], over = !free ? 0 : x - clamp(x, -LEG_POP3, LEG_POP3);
					S.o[k] = clamp((S.o[k] - over * dts) * Math.exp(-dts / let3), -1.6, 1.6); S.v[k] = d - over;
				}
				if (!(live && dts === 0)) { S.q[k] = q; }
				if (live) { held = Math.max(held, Math.abs(S.o[k])); }
			}
			if (!(live && dts === 0)) { S.sv[i] = down || !f ? -1 : f.sv; }
			if (held < 0.01) { continue; }
			// (never into the grass: where what is held back would take the boot under it, less of it is held)
			const floor = Math.min(0, soleLow3(r, i)) - 0.02, J = [ [ r.hip[i], "x" ], [ r.hip[i], "z" ], [ r.kn[i], "z" ], [ r.an[i], "z" ], [ r.an[i], "x" ] ], q0 = J.map(([ n, a ]) => n.rotation[a]);
			for (const u of [ 1, 0.7, 0.4, 0.2, 0 ]) {
				J.forEach(([ n, a ], j) => { const q = q0[j] + S.o[i * 5 + j] * u; n.rotation[a] = j === 2 ? Math.min(0, q) : q; });
				if (u === 0 || soleLow3(r, i) >= floor) { if (dts > 0) { for (let j = 0; j < 5; j++) { S.o[i * 5 + j] *= u; } } break; }
			}
		}
		S.t = now; S.x = p.x; S.y = p.y;
	}
	// A shoulder check: how far into a quick look over the shoulder he is (0 to 1 and back over about
	// half a second), every two to four seconds, more often when his side has the ball (he is scanning
	// for space). From the match frame and his own seed, so the same moment always draws the same way.
	// busy: he is near the ball, where the next pass may well be his: he looks twice as often.
	function shoulderCheck3 (p, ours, busy) {
		const seed = p.build && p.build.seed !== undefined ? p.build.seed : ((p.idx || 0) * 0.37) % 1;
		const period = Math.round(((ours ? 130 : 200) + 110 * seed) * (busy ? 0.5 : 1)), len = 30;
		const t = ((frame + Math.round(seed * 997)) % period + period) % period;
		return t < len ? Math.sin(Math.PI * t / len) ** 2 : 0;
	}
	// Put both legs on the feet gait3 chose, and the hips at its height (the hip joint is 1 below the hips).
	function legsTo3 (r, G) {
		r.hips.position.y = G.h - HIP_DY3;
		for (let i = 0; i < 2; i++) { const f = G.feet[i]; footTo3(r, i, f.x, f.y, f.z, f.toe, f.roll || 0); }
	}
	/* A planted boot stays where it landed. gait3 lays each footfall out for a man holding one speed and one
	   heading; when he cuts, brakes, drives off or swings round, the body's frame moves under a foot that is down,
	   and drawn from the gait alone that boot would skate across the grass. So each foot down is held at the spot
	   on the pitch where it landed (as far as a leg allows: past that it drags, as a real one would), and a foot
	   leaving the grass eases from where it was held back onto the stride's own path before it lands again.
	   The body may also be leaning from the feet (root tilted: driving off, braking, banking into a turn): the
	   ankles are then set so each sole still lies on the grass, and the hips come down as far as the planted leg
	   needs. x, z, dir: where he is drawn; lock: 0 for none (reduced motion, an action that sets its own feet). */
	const HIP_W3S = 0.55;   // the hips' spring (plantFeet3): its natural rate, a radian a frame
	const FEET3 = new WeakMap(), FEETP3 = new WeakMap(), GST3 = new WeakMap(), GSTP3 = new WeakMap();
	// The drawn stride's own state for one man (gait3's eased shape, and how far into a plant he is), and how many
	// frames on (on the drawing's clock) from when it was last drawn; ok false: start again from this picture.
	function gaitState3 (r, p) {
		const M = r.probe ? GSTP3 : GST3, now = animNow3();
		let S = M.get(p);
		if (!S) { S = {}; M.set(p, S); }
		S.dts = S.t === undefined ? -1 : now - S.t;
		S.ok = S.dts >= 0 && S.dts < 6 && Math.hypot(p.x - (S.x ?? 1e9), p.y - (S.y ?? 1e9)) < 40;
		S.t = now; S.x = p.x; S.y = p.y;
		return S;
	}
	function plantFeet3 (r, p, G, x, z, dir, lock, settle = false) {
		const bt = bodyType3(p), sc = bt[0] * bt[1], c = Math.cos(dir), s = Math.sin(dir), now = animNow3(), M = r.probe ? FEETP3 : FEET3;
		let S = M.get(p);
		const dts = S ? now - S.t : -1, held = lock > 0 && S && dts >= 0 && dts < 5 && Math.hypot(x - S.x, z - S.z) < 16 * sc;
		if (!S) { S = { f: [ { st: false, x: 0, z: 0, ox: 0, oz: 0 }, { st: false, x: 0, z: 0, ox: 0, oz: 0 } ] }; M.set(p, S); }
		const R = (settle ? 6.4 : 0.4 + 6 * G.mov) * sc * lock;   // how far a boot may be held from where the stride alone would have it
		for (let i = 0; i < 2; i++) {
			const f = G.feet[i], F = S.f[i], nx = x + (f.x * c - f.z * s) * sc, nz = z + (f.x * s + f.z * c) * sc;
			let wx = nx, wz = nz;
			// A foot carried through that the stride puts back down near the end of a footfall is still in the air: the
			// stride's share of time on the grass moves with his speed, and as it shrank and grew back a foot near the end
			// of its step flicked off the grass and back for one picture (and its boot jumped to where the stride alone had it).
			if (held && dts > 0 && f.st && !F.st && f.sv > 0.6) { f.st = false; f.sv = 0; }
			const rest = settle && held && G.mov < 0.2 && (F.stp || F.st || f.y < ANK3 + 0.8);   // (all but standing: both boots down, 41d's small steps apart)
			if (rest) { f.st = true; f.sv = 0.3; }
			else if (F.stp) { F.stp = null; F.st = false; }   // off again before that step is done
			if (!held) { F.ox = F.oz = F.oy = F.ot = 0; }
			else if (dts === 0) { wx = F.x; wz = F.z; }   // the same moment drawn again
			else if (rest && settleStep3(S, i, f, F, nx, nz, dts, G.mov, sc)) { wx = F.x; wz = F.z; }
			else if (f.st) {
				if (F.st) { const ex = F.x - nx, ez = F.z - nz, e = Math.hypot(ex, ez), k = e > R ? R / e : 1; wx = nx + ex * k; wz = nz + ez * k; }   // (just landed: where the stride put it)
			} else {
				// leaving the grass: from where it was held, and (height and toe) from how it was last drawn, heel up and toes
				// down at the push-off; the swing's own start is a lower heel, and the boot dropped and flattened in a picture
				if (F.st) { F.ox = F.x - nx; F.oz = F.z - nz; f.leave = true; }
				const k = 1 - smooth3(clamp(f.sv / 0.7, 0, 1));
				wx = nx + F.ox * k; wz = nz + F.oz * k;
			}
			if (!(held && dts === 0)) { F.st = f.st || !!F.stp; F.x = wx; F.z = wz; }
			if (!held) { F.stp = null; }
			const dx = (wx - x) / sc, dz = (wz - z) / sc;
			f.x = dx * c + dz * s; f.z = -dx * s + dz * c;
		}
		S.t = now; S.x = x; S.z = z;
		// Leaning from the feet: each sole back on the grass, flat.
		const tz = r.root.rotation.z, tx = r.root.rotation.x;
		if (Math.abs(tz) + Math.abs(tx) > 1e-3) {
			const sz = Math.sin(tz), cz = Math.cos(tz), sx = Math.sin(tx), cx = Math.cos(tx);
			for (const f of G.feet) { f.y = ((f.y + f.z * sx) / cx - f.x * sz) / cz; f.toe -= tz; f.roll = -tx; }
		}
		// (the boot leaving the grass: its height and toe eased from how they were last drawn, after the lean, below)
		for (let i = 0; i < 2; i++) {
			const f = G.feet[i], F = S.f[i];
			if (!held || f.st || !(dts > 0)) { continue; }
			if (f.leave) { F.oy = (F.ly ?? f.y) - f.y; F.ot = (F.lt ?? f.toe) - f.toe; }
			else { const d = Math.exp(-dts / 5); F.oy = (F.oy || 0) * d; F.ot = (F.ot || 0) * d; }   // (and gone in time when the swing stalls, as he stops)
			const ky = 1 - smooth3(clamp(f.sv / 0.4, 0, 1));
			f.y += (F.oy || 0) * ky; f.toe += (F.ot || 0) * ky;
		}
		// The hips no higher than a planted leg can reach from; what is left over, the heel comes up.
		r.hips.position.y = G.h - HIP_DY3;
		let drop = 0;
		for (let i = 0; i < 2; i++) {
			const f = G.feet[i];
			if (!f.st) { continue; }
			const hj = hipAt3(r, i), h2 = (f.x - hj[0]) ** 2 + (f.z - hj[2]) ** 2, mx = LEG3 - 0.05;
			drop = Math.max(drop, hj[1] - (f.y + Math.sqrt(Math.max(0, mx * mx - h2))));
		}
		// (and let go of over a few frames once that foot is off the grass: dropped at once, the hips jumped up to 2.6
		// in one picture as he pushed off a boot held behind him in a turn)
		if (held && S.drop > 0) { drop = Math.max(drop, S.drop * Math.exp(-dts / 2.5)); }
		S.drop = Math.min(drop, 2.6);
		if (drop > 0) { G.h -= Math.min(drop, 2.6); r.hips.position.y = G.h - HIP_DY3; }
		// The hips ride on a spring toward that height rather than going straight to it: the height the stride asks for
		// steps at a footfall (a foot taking his weight, or one late in its step letting go of it), at a plant and as
		// he starts or stops shuffling, and drawn straight from it the hips dropped or rose up to 1.6 in one picture,
		// a pop of both knees. A spring (critically damped, settling in about six frames) keeps their speed smooth.
		// Where it leaves them higher than a planted leg reaches, that heel comes up instead (below), the toes on the grass.
		if (held && lock > 0 && S.hy !== undefined && dts > 0) {
			const w = HIP_W3S, n = Math.min(4, Math.ceil(dts)), h = dts / n;
			for (let k = 0; k < n; k++) { const a = w * w * (G.h - S.hy) - 2 * w * S.hv; S.hv += a * h; S.hy += S.hv * h; }
			G.h = S.hy;
		} else if (!(held && dts === 0 && S.hy !== undefined)) { S.hy = G.h; S.hv = 0; }
		else { G.h = S.hy; }
		r.hips.position.y = G.h - HIP_DY3;
		for (let i = 0; i < 2; i++) {
			const f = G.feet[i];
			if (!f.st) { continue; }
			const hj = hipAt3(r, i), h2 = (f.x - hj[0]) ** 2 + (f.z - hj[2]) ** 2, mx = LEG3 - 0.05, need = hj[1] - Math.sqrt(Math.max(0, mx * mx - h2)) - f.y;
			if (need > 0) { const u = Math.min(need, 3); f.y += u; f.toe -= Math.asin(clamp(u / 3.2, 0, 0.9)); }
		}
		if (!(held && dts === 0)) { for (let i = 0; i < 2; i++) { S.f[i].ly = G.feet[i].y; S.f[i].lt = G.feet[i].toe; } }
	}
	/* The strike. kickClock3: frames from the moment the ball leaves his boot, at the drawn moment
	   (negative while he winds up: the simulation holds the ball at his feet windUp frames, then lets
	   it go and counts kickA down from KICK_T). Contact is drawn on the frame the ball starts to move. */
	function kickClock3 (p) {
		if (p.windUp > 0) { return 1 - p.windUp - animLag; }
		if (p.kickA > 0) { return KICK_T - p.kickA - animLag; }
		return null;
	}
	// What sort of kick: a side-footed pass, a driven ball or shot off the laces, a chip or lofted ball
	// (under it, leaning back), a clearance (the big swing, away), a volley (first time off a dropping
	// ball). Kept for the whole kick, so the swing never changes its mind at contact.
	const KICK_K3 = new WeakMap();
	function kickKind3 (p) {
		const live = !replayOn() && !odr, c = live ? KICK_K3.get(p) : null, key = `${p.kickPow}|${p.kickLoft ? 1 : 0}|${p.kickK || ""}`;
		if (c && c.key === key) { return c.kind; }
		const snap = p.windSnap, pow = p.kickPow || 0.5;
		const shot = snap ? !!snap.shot : !!(ball && ball.lastBy === p && ball.shot);
		const own = p.team >= 0 && rel(p.team, p.x) < FW * 0.3;
		const volley = p.windN === 1 && (p.recvZ || 0) > 10 && p.gotAt !== undefined && frame - p.gotAt < 16;
		const kind = volley ? "volley" : shot && (p.kickK === "place" || p.kickK === "roll") ? "place" : shot && p.kickK === "dip" ? "dip" : p.kickLoft ? (shot ? "chip" : own && pow > 0.5 ? "clear" : "loft") : own && pow > 0.75 && !shot ? "clear" : pow > 0.55 || shot ? "drive" : "pass";
		if (live) { KICK_K3.set(p, { key, kind }); }
		return kind;
	}
	// The kicking leg's shape at the top of the backswing and at the end of the follow-through, per kind:
	// thigh angle (forward +), knee fold, toe (+ up), the leg turned out (side-foot), the body's lean (+ back).
	const KICK_SHAPE3 = {
		pass: { bh: -0.42, bk: 1.1, ft: [ 0.88, 0.22, 0.08 ], out: 1.05, lean: -0.12, n: 0.8 },   // swung through far enough to read from the TV camera
		place: { bh: -0.5, bk: 1.25, ft: [ 1.05, 0.2, 0.05 ], out: 0.95, lean: -0.16, n: 0.9 },   // a side-foot finish: the pass's shape, swung through further, opening the body
		drive: { bh: -0.62, bk: 1.75, ft: [ 1.35, 0.12, -0.75 ], out: 0.12, lean: -0.3, n: 1 },
		dip: { bh: -0.66, bk: 1.85, ft: [ 0.8, 0.3, -0.85 ], out: 0.08, lean: -0.4, n: 1 },   // a dipper from range: the laces through the middle, over the ball, the swing stabbed short (topspin, not lift)
		chip: { bh: -0.45, bk: 1.35, ft: [ 0.95, 0.4, 0.2 ], out: 0.2, lean: 0.18, n: 0.9 },
		loft: { bh: -0.6, bk: 1.6, ft: [ 1.4, 0.15, -0.35 ], out: 0.3, lean: 0.12, n: 1 },
		clear: { bh: -0.7, bk: 1.8, ft: [ 1.75, 0.1, -0.5 ], out: 0.2, lean: 0.22, n: 1.1 },
		volley: { bh: -0.4, bk: 1.5, ft: [ 1.3, 0.2, -0.6 ], out: 0.1, lean: 0.3, n: 1, side: 0.75 }
	};
	// The kicking leg along the swing, given its contact pose C (hip, knee fold, toe): the backswing
	// (thigh back, heel up to the seat) while he winds up, the hip leading the downswing and the knee
	// snapping straight late, through the ball, the follow-through up toward the target, then the leg
	// back down to the run. w: how much of the run's own leg to keep (1 = all).
	function kickLeg3 (k, kind, pow, n, C) {
		const S = KICK_SHAPE3[kind] || KICK_SHAPE3.drive, sc = 0.7 + 0.45 * pow;
		const B = [ S.bh * sc, S.bk * (0.75 + 0.3 * pow), -0.55 ], Fh = S.ft[0] * (0.75 + 0.35 * pow);
		const span = Math.max(1, n) + 1, down = Math.min(1.4, span * 0.45);   // frames for the downswing: the quickest part
		if (k < -down) {   // the backswing: eased out of the run's own stride (no jerk at either end)
			const t = clamp((k + span) / Math.max(0.3, span - down), 0, 1), e = t * t * t * (t * (6 * t - 15) + 10);
			return { hip: B[0], knee: B[1], toe: B[2], w: 1 - e, bw: e, fw: 0 };
		}
		if (k < 0) {   // the downswing: the thigh comes through first, the knee whips straight last
			const t = clamp((k + down) / down, 0, 1);
			return { hip: lerp3(B[0], C[0], smooth3(t)), knee: lerp3(B[1], C[1], Math.pow(t, 2.2)), toe: lerp3(B[2], C[2], t), w: 0, bw: 1 - t, fw: 0 };
		}
		// Through the ball and up: longer and higher on a harder kick, slowing into the top (ease-out), a
		// moment held there, then down and back into his stride, the run taking the leg over by the end
		// of the kick (frame 15) so nothing jumps when the swing hands back.
		const thru = 3 + 2.5 * pow, hold = thru + 1.2;
		if (k < thru) {
			const t = k / thru, e = 1 - (1 - t) * (1 - t) * (1 - t);
			return { hip: lerp3(C[0], Fh, e), knee: lerp3(C[1], S.ft[1], e), toe: lerp3(C[2], S.ft[2], e), w: 0, bw: 0, fw: e };
		}
		if (k < hold) { return { hip: Fh, knee: S.ft[1], toe: S.ft[2], w: 0, bw: 0, fw: 1 }; }
		const t = clamp((k - hold) / (14 - hold), 0, 1), e = smooth3(t);
		return { hip: lerp3(Fh, 0.1, e), knee: lerp3(S.ft[1], 0.5, e), toe: lerp3(S.ft[2], 0, e), w: smooth3(clamp((k - hold - 1) / (14.5 - hold - 1), 0, 1)), bw: 0, fw: 1 - e };
	}
	// The ball's drawn height (as sync3D draws it): a ball taken on the chest or thigh drops to his feet.
	function ballDrawH3 () {
		const ow = ball.owner, rs = ow && (ow.recvK === "chest" || ow.recvK === "thigh") && ow.gotAt !== undefined ? frame - ow.gotAt : 99;
		return Math.max(0, ball.z || 0, rs >= 0 && rs < 14 ? (ow.recvZ || 0) * Math.pow(1 - rs / 14, 2) : 0);
	}
	// The kick in 3D. Before contact the boot is aimed at the ball itself (where it is drawn), so the
	// strike meets it on the frame it goes; the standing foot is planted beside the ball and stays put
	// as the leg follows through. Returns the pose numbers the arms and body use, or null.
	const KICK_C3 = new WeakMap();
	function kickPose3 (r, p, G, x, z, dir) {
		const k = kickClock3(p);
		if (k === null || k > 15) { return null; }
		if (p.role === "gk") { const h = gkHand3(p); if (h && h.kind !== "punt") { return null; } }   // thrown or rolled out: no swing of the leg
		const kind = kickKind3(p), pow = p.kickPow || 0.5, n = p.windUp > 0 || (p.kickA > 0 && p.windN && KICK_T - p.kickA < 16) ? p.windN || 1 : 0;
		const kf = p.build && p.build.left ? 0 : 1, pl = 1 - kf, sk = kf ? 1 : -1, sc = figScale3(p), S = KICK_SHAPE3[kind];
		const m = r.mir || 1, c = Math.cos(dir), s = Math.sin(dir);
		const toLocal = (bx, by) => { const dx = (m < 0 ? FW - bx : bx) - x, dz = by - z; return [ (dx * c + dz * s) / sc, (-dx * s + dz * c) / sc ]; };
		// Where the ball is to be met: at his feet while he winds up; once struck, where it was.
		let C = KICK_C3.get(p);
		const atFeet = ball && ball.owner === p, prevBall = ball && !ball.owner && ball.lastBy === p && ball.px !== undefined && k < 1.2;
		let bl = null;
		if (atFeet || prevBall) {
			const [ bf, bs ] = atFeet ? toLocal(ball.x, ball.y) : toLocal(ball.px, ball.py);
			const br = (G3.ballR || 2.6) / sc, hb = (atFeet ? ballDrawH3() : ball.pz || 0) * Z3 / sc + br;
			if (bf > 1 && bf < 30 && Math.abs(bs) < 12) {
				bl = [ bf, bs, hb, br ];
				// The ankle behind the ball's centre: the laces (toe pointed) for a drive, the inside of a
				// foot turned out for a pass, lower and under it for a chip.
				const side = (kind === "pass" || kind === "place") ? 0.9 * sk : 0;
				const ay = kind === "chip" ? Math.max(ANK3, hb - br * 0.9) : (kind === "pass" || kind === "place") ? Math.max(ANK3, hb - br * 0.45) : Math.max(ANK3 + 0.2, hb - br * 0.3);
				const ax = bf - br - ((kind === "pass" || kind === "place") ? 0.9 : 1.6), az = bs - side;
				const hj = hipAt3(r, kf);
				C = { ax, ay, az, hj: hj[1] };
				if (!replayOn() && !odr) { KICK_C3.set(p, C); }
			}
		}
		if (!C) { C = { ax: 6, ay: 2.4, az: sk * 1.2, hj: r.hips.position.y + HIP_DY3 }; }
		// The standing foot: beside the ball, a boot's width to its side and a little behind it.
		const sp = pl ? 1 : -1, wind = k < 0 ? smooth3(clamp((k + Math.max(1, n) + 1) / (Math.max(1, n) + 0.6), 0, 1)) : 1;
		let plantX = C.ax - 0.5, plantZ = C.az + sk * 0 + sp * 4.6;
		if (k > 0) { plantX -= G.vf * k; }   // planted: as he carries on past it, it is left behind him
		// After the strike the standing foot is let go as the kicking leg comes down, and at once if he has run on far
		// past it (it used to stay put to the end of the kick: on a pass at a jog he was left in the splits).
		const plantW = k < 0 ? wind : 1 - Math.max(smooth3(clamp((k - (2.5 + 2 * pow)) / 5, 0, 1)), smooth3(clamp((-plantX - 5) / 4, 0, 1)));
		r.hips.position.y -= (1.6 + 0.8 * pow) * Math.min(wind, plantW) * (k < 6 ? 1 : 0.5);   // the standing knee gives under him
		// A hard drive carries him through it: off the standing foot in a skip just after the strike, landing on
		// the kicking foot ahead of it (the follow-through takes the body with it).
		const hop = (kind === "drive" || kind === "dip") && pow > 0.6 && k > 1.5 ? Math.sin(Math.PI * clamp((k - 1.5) / 8.5, 0, 1)) * clamp((pow - 0.6) / 0.4, 0, 1) : 0;
		r.hips.position.y += hop * 2.1;
		const pg = G.feet[pl];
		footTo3(r, pl, lerp3(pg.x, plantX, plantW) + hop * 2.4, lerp3(pg.y, ANK3, plantW) + hop * 1.9, lerp3(pg.z, plantZ, plantW), lerp3(pg.toe, 0, plantW) - hop * 0.5);
		// The kicking leg: its contact pose from the ball (solved now), the swing around it.
		const kg = G.feet[kf];
		footTo3(r, kf, C.ax, C.ay, C.az, kind === "drive" || kind === "dip" || kind === "clear" || kind === "volley" ? -0.85 : (kind === "pass" || kind === "place") ? 0.1 : -0.3);
		const Cp = [ r.hip[kf].rotation.z, -r.kn[kf].rotation.z, r.an[kf].rotation.z - (-r.kn[kf].rotation.z - r.hip[kf].rotation.z) ], Cx = r.hip[kf].rotation.x;
		const L = kickLeg3(k, kind, pow, n, Cp);
		footTo3(r, kf, kg.x, kg.y, kg.z, kg.toe);   // his running leg, for the blend
		const run = [ r.hip[kf].rotation.z, -r.kn[kf].rotation.z, r.hip[kf].rotation.x ];
		const w = L.w;
		r.hip[kf].rotation.z = lerp3(L.hip, run[0], w);
		r.kn[kf].rotation.z = -lerp3(L.knee, run[1], w);
		r.hip[kf].rotation.x = lerp3(Cx * (k < 0 ? 1 - L.bw * 0.6 : 1) + (S.side || 0) * sk * -L.fw, run[2], w);
		r.an[kf].rotation.z = lerp3(L.knee - L.hip + L.toe, r.an[kf].rotation.z, w);
		r.hip[kf].rotation.y = (S.out || 0) * -sk * (1 - w) * (k < 0 ? 0.6 + 0.4 * (1 - L.bw) : 1);   // a side-foot: the leg turned out, the inside of the boot to the ball
		return { k, kind, kf, pl, sk, pow, w, bw: L.bw, fw: L.fw, S };
	}
	/* Headers. The simulation decides a header on the frame the ball reaches him and only then sets
	   p.jump, so drawn from p.jump alone he would leave the ground after the ball had gone. Instead the
	   jump is timed from the ball's own flight: its closest pass by his head, from a little before to a
	   little after now (its path run forward, and back, under gravity). He gathers, takes off so that he
	   is at the top as it arrives with his head at its height, and comes down after; a ball below his
	   head is met stooping. Pure arithmetic on the ball and the man, so replays and slow motion match. */
	const HEAD_H3 = 29.5;   // the forehead on a standing man, rig units
	function aerial3 (p, sc) {
		if (!ball || ball.owner || p.role === "gk" || (ball.z || 0) <= 0.5 && !(ball.vz > 0)) { return null; }
		if (ball.lastBy === p && !ball.headed && (p.kickA > 0 || frame - (ball.kickedAt ?? -99) < 30)) { return null; }   // his own kick rising past him: not a ball to stoop to or go up for (he used to squat over the strike and float after it)
		const vx = ball.vx || 0, vy = ball.vy || 0, vz = ball.vz || 0, z0 = ball.z || 0;
		let best = null;
		for (let t = -20; t <= 22; t++) {
			const z = z0 + vz * t - 0.5 * GRAV * t * t;
			if (z < 6 || z > 64) { continue; }
			const d = Math.hypot(ball.x + vx * t - (p.x + (p.vx || 0) * Math.max(0, t)), ball.y + vy * t - (p.y + (p.vy || 0) * Math.max(0, t)));
			if (d < 27 && (!best || d < best.d)) { best = { t, d, z }; }
		}
		if (!best) { return null; }
		const top = best.z * Z3 / sc - HEAD_H3, hj = clamp(top, 0, 12), tUp = Math.sqrt(2 * hj / GRAV_FIG3) || 0;
		const t = best.t - animLag;   // frames until (or since, negative) the ball reaches him
		let y = 0, gather = 0, land = 0;
		if (Math.abs(t) < tUp) { y = hj - 0.5 * GRAV_FIG3 * t * t; }
		else if (t >= tUp && t < tUp + 7) { gather = Math.sin(Math.PI * (t - tUp) / 7); }
		else if (t <= -tUp && t > -tUp - 7) { land = Math.sin(Math.PI * (-t - tUp) / 7); }
		const near = clamp((27 - best.d) / 8, 0, 1), stoop = clamp(-top / 14, 0, 1) * clamp(1 - Math.abs(t) / 8, 0, 1);
		if (y <= 0 && gather <= 0 && land <= 0 && stoop <= 0) { return null; }
		return { y: y * near, gather: gather * near, land: land * near, stoop: stoop * near, t, hj, att: ball.lastBy && ball.lastBy.team === p.team, mine: ball.headed && ball.lastBy === p, up: hj > 0 ? y / hj : 0 };
	}
	/* The keeper's dive. The simulation starts it (p.dive, p.diveSide) as a shot comes, and says when the ball
	   reaches him (p.diveHit: minus the frames still to go, then how far into the dive it was; 27, diveTick).
	   The drawing is timed from that moment, T frames from the ball reaching him: before it he is set and
	   stepping across; from about T = -10 he loads the near leg, drives off it and throws his hands at the ball,
	   at full stretch as it arrives (T = 0); then he comes down on his side, lies a moment and gets up
	   (to about T = 30). Where the ball is to be met (to his side, how high) lays him out: flat along the grass
	   for a low shot, across for one at his hip, springing up for the top corner. */
	const diveOn3 = p => p.role === "gk" && p.diveCd > 0 && (p.diveHit > 0 ? 70 - p.diveCd - p.diveHit < 30 : p.diveCd > 26);
	function diveT3 (p) {
		if (!diveOn3(p)) { return null; }
		const k = 70 - p.diveCd;
		return (p.diveHit > 0 ? k - p.diveHit : p.diveHit < 0 ? p.diveHit : k - 14) - animLag;
	}
	// Where and when a loose ball reaches him (its path run forward, and his own run on to its line): t frames
	// from now, at f ahead of him, l to his right and h up (rig units, from where he will be then); d: how near
	// it comes (pitch units). null if it is not coming his way.
	function diveAim3 (p, x, z, dir, sc, m) {
		if (!ball || ball.owner) { return null; }
		const c = Math.cos(dir), s = Math.sin(dir), bx0 = m < 0 ? FW - ball.x : ball.x, bvx = m * (ball.vx || 0), bvz = ball.vy || 0, sp = Math.hypot(bvx, bvz);
		if (sp < 1.5 || (x - bx0) * bvx + (z - ball.y) * bvz < 0) { return null; }
		const pvx = m * (p.vx || 0), pvz = p.vy || 0, pv = Math.hypot(pvx, pvz), tStop = pv > 0.5 ? Math.abs((x - bx0) * bvz - (z - ball.y) * bvx) / sp / pv : 0;
		let best = null;
		for (let t = 0; t <= 34; t++) {
			const bz = Math.max(0, (ball.z || 0) + (ball.vz || 0) * t - 0.5 * GRAV * t * t), tk = Math.min(t, tStop);
			const dx = bx0 + bvx * t - (x + pvx * tk), dz = ball.y + bvz * t - (z + pvz * tk), d = Math.hypot(dx, dz);
			if (!best || d < best.d) { best = { d, t, f: (dx * c + dz * s) / sc, l: (-dx * s + dz * c) / sc, h: bz * Z3 / sc + 2 }; }
			if (d < 9 || d > best.d + 20) { break; }   // at his gloves, or gone by
		}
		return best && best.d < 70 ? best : null;
	}
	// One dive, T frames from the ball reaching him: the numbers pose3D lays him out by. Worked out only from what the
	// simulation noted (27, diveTick), so a replay shows the dive that was seen. x, z, dir: where he is drawn.
	const DIVE_R3 = 36.5;   // from under his feet to his gloves, at full stretch
	function divePose3 (r, p, T, x, z, dir) {
		if (p.diveK !== 1) { return null; }   // still stepping across, or he has got across to it: he goes down behind it and gathers it (pose3D, the catch)
		const sc = figScale3(p), m = r.mir || 1, side = -(p.diveSide || 1) * m, c = Math.cos(dir), s = Math.sin(dir);
		const seen = Number.isFinite(p.diveX), dx = seen ? (m < 0 ? FW - p.diveX : p.diveX) - x : 6 * c - side * 24 * s, dz = seen ? p.diveY - z : 6 * s + side * 24 * c, F = clamp((dx * c + dz * s) / sc, -6, 20), Ls = side * (-dx * s + dz * c) / sc;   // the ball he goes for: ahead of him, and out to the side he goes
		const far = Math.abs(p.diveL || 0) >= DIVE_FAR, L = clamp(far ? Math.abs(p.diveL) / sc : Ls, 10, 40), h = clamp((p.diveH || 0) * Z3 / sc + 2, 1.5, 44);
		// th: how far over from upright he ends; low: how much of a save along the grass it is (his weight goes down and
		// across instead of up); yaw: turned to go at the ball, head and hands forward of his feet.
		const th = clamp(Math.atan2(L, Math.max(1, h - 6)), 0.3, 1.5), y0 = clamp(h - DIVE_R3 * Math.cos(th), 0, 14), low = smooth3(clamp((17 - h) / 9, 0, 1)) * smooth3(clamp((th - 1) / 0.3, 0, 1)), yaw = 0.3 * smooth3(clamp((th - 0.6) / 0.5, 0, 1)) + 0.2 * low;
		const load = smooth3(clamp((T + 14) / 4, 0, 1)) * (1 - smooth3(clamp((T + 7) / 4, 0, 1)));
		const e0 = clamp((T + 9 + 2 * low) / (9 + low), 0, 1), ext = T < 0 ? e0 * e0 * (3 - 2 * e0) : 1;
		// lay: does he end up on the grass? Not from a ball met high and close to him: he comes down on his feet.
		const lay = Math.max(smooth3(clamp((L - 11) / 8, 0, 1)), smooth3(clamp((th - 0.9) / 0.4, 0, 1))), down = smooth3(clamp(T / 6, 0, 1)), u = clamp((T - 13) / 16, 0, 1) * lay + (1 - lay) * clamp((T - 4) / 8, 0, 1), up = smooth3(u), rise = smooth3(clamp((u - 0.2) / 0.6, 0, 1));
		// Where he goes from: a body's length short of the ball. The simulation slides him all the way across to the
		// ball's line; drawn so, he ran past the spot and his legs shot out backward from under him. So he is drawn
		// stepping across only as far as there (reach: how far he still has to go to it, under 0 once past), and
		// throws himself from it. (A short one, settled late, eases to it.)
		const reach = clamp(Ls - DIVE_R3 * Math.sin(th) * Math.cos(yaw), -44, 24), ease = far ? 1 : smooth3(clamp((T + 14) / 10, 0, 1)), held = -3 * Math.log(1 + Math.exp(-reach / 3));
		return { T, side, load, ext, lay, low, yaw: side * yaw * ext * (1 - up), down: down * lay, u, up, rise, th: lerp3(th, lerp3(th, Math.max(th, 1.42), lay), down) * ext * (1 - rise), lift: y0 * ext * (1 - down),
			go: 1 / (1 + Math.exp(-reach / 3)),   // how much of his running still carries him (his feet step for that much of it)
			slide: side * lerp3(held * ease, reach, ext) * (1 - up), fwd: clamp(F - DIVE_R3 * Math.sin(th) * Math.sin(yaw) - 6 * Math.cos(th), -20, 14) * ext * (1 - up), at: [ F, h, side * clamp(Ls, -14, 60) ], caught: !!ball && ball.owner === p };
	}
	// A shot is coming (their man winding up to hit one, or the ball on its way at his goal): 0..1, eased (drawn state).
	function gkThreat3 (p) {
		const o = ball && ball.owner;
		let w = 0;
		if (o && o.team !== p.team && o.windUp > 0 && o.windSnap && o.windSnap.shot) { w = 1; }
		else if (ball && !o && ball.lastBy && ball.lastBy.team !== p.team && (ball.shot || ball.headed) && (p.x - ball.x) * (ball.vx || 0) + (p.y - ball.y) * (ball.vy || 0) > 0 && Math.hypot(ball.vx || 0, ball.vy || 0) > 4) { w = 1; }
		if (replayOn() || odr) { return w; }
		p.gkSetW = (p.gkSetW || 0) + (w - (p.gkSetW || 0)) * (w ? 0.3 : 0.08);
		return p.gkSetW;
	}
	// Both gloves to a point on the pitch (P: x, height, z as drawn), w of the way from the pose the arms are in.
	// The rig must already be where it will be drawn (root placed and turned). Each hand a little to its own
	// side of the point and behind it, as on a ball.
	let REACH_V3 = null;
	function glovesTo3 (r, p, P, w, spread = 1.25) {
		if (!(w > 0) || typeof THREE === "undefined") { return; }
		const [ ht, br ] = bodyType3(p), R = r.root, T = REACH_V3 || (REACH_V3 = new THREE.Vector3());
		R.scale.set(ht * br, ht, ht * br); R.updateMatrixWorld(true);
		const e = R.matrixWorld.elements, zl = Math.hypot(e[8], e[9], e[10]) || 1, xl = Math.hypot(e[0], e[1], e[2]) || 1;
		for (let i = 0; i < 2; i++) {
			const sg = (i ? 1 : -1) * spread, sh = r.sh[i], el = r.el[i], k0 = [ sh.rotation.x, sh.rotation.y, sh.rotation.z, el.rotation.z ];
			T.set(P[0] + e[8] / zl * sg - e[0] / xl * 0.9, P[1] + e[9] / zl * sg - e[1] / xl * 0.9, P[2] + e[10] / zl * sg - e[2] / xl * 0.9);
			const sy = r.chest.matrixWorld.elements[13] + 2.75 * ht;
			T.y = Math.max(T.y, 1.1);   // never under the grass
			for (let pass = 0; pass < 2; pass++) {
				sh.rotation.set(OUT3(i) * 0.15, 0, T.y > sy + 3 ? 2.5 : T.y > sy - 6 ? 1.5 : 0.8); el.rotation.z = 0.5;
				crewReach3(r, i, T);
				// (nor the elbow behind it: lying at full stretch the under arm bends down into the turf otherwise)
				el.updateWorldMatrix(true, false);
				const ey = el.matrixWorld.elements[13];
				if (ey >= 0.8) { break; }
				T.y += (0.8 - ey) * 1.8;
			}
			sh.rotation.x = lerp3(k0[0], sh.rotation.x, w); sh.rotation.y = lerp3(k0[1], sh.rotation.y, w); sh.rotation.z = lerp3(k0[2], sh.rotation.z, w); el.rotation.z = lerp3(k0[3], el.rotation.z, w);
		}
		R.scale.setScalar(1);
	}
	// The same swing for the TV camera's side-on figure: the kicking thigh's angle and knee bend (its
	// contact pose a nominal one: the stand camera never sees the boot meet the ball closely enough to aim it).
	function kickTV (p) {
		const k = kickClock3(p);
		if (k === null || k > 15) { return null; }
		const n = p.windUp > 0 || p.windN ? p.windN || 1 : 0, L = kickLeg3(k, kickKind3(p), p.kickPow || 0.5, n, [ 0.35, 0.1, -0.3 ]);
		return { s: lerp3(L.hip, 0, L.w), bend: lerp3(L.knee, 0.3, L.w), w: L.w, bw: L.bw };
	}
	// Slides seen, so the getting up afterwards is his (the same countdown follows a challenge on his feet).
	const SLID3 = new WeakMap();
	// Challenges on his feet: your shoulder challenge (lungeCd fresh, no slide), a tackle just won (the ball
	// just his, the loser held off it: kickCd 40), the man who lost it stumbling, and two men running
	// shoulder to shoulder leaning into each other. Read from the simulation's own counters.
	function challenge3 (p, x, z, dir, m) {
		const me = players.indexOf(p) === ctrl, c = Math.cos(dir), s = Math.sin(dir);
		let shove = 0, poke = 0, stumble = 0, lean = 0, side = 0, best = 1e9;
		const since = p.gotAt !== undefined ? frame - p.gotAt : 99, spd = Math.hypot(p.vx || 0, p.vy || 0);
		for (const q of players) {
			if (q.team === p.team || q.role === "gk") { continue; }
			const dx = (q.x - p.x) * m, dz = q.y - p.y, f = dx * c + dz * s, l = -dx * s + dz * c, d = Math.hypot(f, l);
			if (d > 34 || d >= best) { continue; }
			let hit = 0;
			if (me && !(p.lunge > 0) && p.lungeCd > 33 && !SLID3.get(p) && ball.owner === q) { shove = Math.sin(Math.PI * clamp((45 - p.lungeCd) / 12, 0, 1)); hit = 1; }
			if (ball.owner === p && since >= 0 && since < 10 && !p.recv && q.kickCd > 28) { poke = Math.sin(Math.PI * since / 10); hit = 1; }
			if (ball.owner === q && p.kickCd > 30 && q.gotAt !== undefined && frame - q.gotAt < 10) { stumble = Math.sin(Math.PI * clamp((40 - p.kickCd) / 10, 0, 1)); hit = 1; }
			const qs = Math.hypot(q.vx || 0, q.vy || 0);
			if (spd > 1.2 && qs > 1.2 && Math.abs(f) < 10 && Math.abs(l) > 7 && Math.abs(l) < 22 && ((p.vx || 0) * (q.vx || 0) + (p.vy || 0) * (q.vy || 0)) / (spd * qs) > 0.6) { lean = clamp((22 - Math.abs(l)) / 9, 0, 1); hit = 1; }
			if (hit) { best = d; side = Math.sign(l) || 1; }
		}
		return best < 1e9 ? { shove, poke, stumble, lean, side } : null;
	}
	// Jockeying the man on the ball: how far into the stance he is, 0..1 (low, side-on, arms out for balance, the
// weight on the balls of his feet). Close to the carrier and facing him, standing off or backing away with him;
// not once he has turned to run. Eased in and out here (p.jockW is drawn state only); both cameras use it.
function jockey3 (p, a) {
	const o = ball && ball.owner;
	let jw = 0;
	if (o && o.team !== p.team && p.role !== "gk" && o.role !== "gk" && !(p.missT > 0)) {
		const d = dist(p, o), to = Math.atan2(o.y - p.y, o.x - p.x) - (p.dir || 0), facing = Math.cos(to);
		jw = clamp((72 - d) / 20, 0, 1) * clamp((facing - 0.5) / 0.3, 0, 1) * clamp((0.95 - a) / 0.3, 0, 1);
	}
	p.jockW = (p.jockW || 0) + (jw - (p.jockW || 0)) * 0.15;
	return p.jockW;
}
// A standing tackle: the leg going in for the ball and coming back (p.pokeA counts down from POKE_N3), 0..1..0.
// Won or missed it looks the same going in; a miss (p.missT) leaves him stretched and off balance after it.
const stab3 = p => (p.pokeA > 0 ? Math.pow(Math.sin(Math.PI * clamp((1 - p.pokeA / POKE_N3) * 1.15, 0, 1)), 0.7) : 0);
// The keeper's distribution from his hands: he held it (in his area, not a goal kick) just before the
	// kick, and the kind follows the ball: along the grass short a roll, lofted and soft a throw, else a punt.
	const HELD3 = new WeakMap();
	function gkHand3 (p) {
		if (ball && ball.owner === p && inHands(p) && !(setPiece && setPiece.kind === "goalkick")) { HELD3.set(p, frame); }
		const k = p.kickA > 0 ? kickClock3(p) : null, h = HELD3.get(p);
		if (k === null || h === undefined || frame - h > KICK_T + 2) { return null; }
		return { k, kind: p.kickLoft ? ((p.kickPow || 0.5) < 0.55 ? "throw" : "punt") : (p.kickPow || 0.5) < 0.7 ? "roll" : "punt" };
	}
	// The keeper with the ball in his hands (in his area, not a goal kick off the grass): how far it is
	// gathered up to his chest, 0..1. Up over the first frames after he takes it; down to his feet again
	// as he winds up to kick it out (the boot meets it on the grass, where the simulation has it).
	// A throw-in taker with the ball in his hands (0 to 1): coming up to the touchline, then all the while he stands
	// there until he lets it go. Not in a replay (the set piece is the live one).
	function throwHoldW3 (p) {
		if (!p || !setPiece || setPiece.kind !== "throw" || setPiece.taker !== p || !ball || ball.owner !== p || replayOn() || odr) { return 0; }
		return smooth3(clamp(1 - (Math.min(p.y, FH - p.y) - 14) / 30, 0, 1));
	}
	function holdW3 (p) {
		if (!p || p.role !== "gk" || !ball || ball.owner !== p || !inHands(p) || (setPiece && setPiece.kind === "goalkick") || p.fall > 0) { return 0; }
		const since = p.gotAt !== undefined ? frame - p.gotAt : 99;
		// A save (27, saveFlight): the ball flies on into his gloves, and from then it is in them.
		const sv = ball.saved && ball.saved.by === p && frame - ball.saved.at < 14 && !replayOn() && !odr ? ball.saved : null;
		if (sv) { return smooth3(clamp((frame - sv.at - animLag - sv.T + 0.5) / 1.5, 0, 1)); }
		if (diveOn3(p)) { return smooth3(clamp((since + 1) / 2, 0, 1)); }   // caught in a dive: it stays in his gloves as he lands
		if (p.claimK === "catch" && frame - p.claimAt < 20 && since < 20) { return 1; }   // a cross taken in the air: in his gloves from the moment he meets it (claimAir3 brings them down)
		let w = smooth3(clamp((since + 1) / 6, 0, 1));
		if (p.windUp > 0) { w *= smooth3(clamp((p.windUp - 1) / Math.max(1, (p.windN || 1) - 1), 0, 1)); }
		return w;
	}
	/* The keeper coming for a cross (30a: p.crossCall, then keeperClaim notes p.claimAt, claimK, claimZ). He takes off a
	   beat before it arrives, driving one knee up, and meets it at the top of his jump with both hands over his head.
	   Caught, he brings it down into his chest as he lands (holdW3 has it in his gloves from the catch); punched, both
	   fists go up through it and come down after; flapped at, the arms go up and come down empty. Before the meeting
	   it is timed from the ball's flight (its closest pass to him); after, from the frame it happened.
	   Returns { T, y (lift, rig units), up (arms up 0..1), knee, kind } or null. */
	function claimAir3 (p) {
		if (!ball || p.role !== "gk") { return null; }
		const live = !replayOn() && !odr, sc = figScale3(p);
		let T = null, kind = null, h = 0;
		if (p.claimAt !== undefined && frame - p.claimAt < 18 && frame >= p.claimAt) { T = frame - p.claimAt; kind = p.claimK; h = p.claimZ || 0; }
		else if (live && !ball.owner && p.crossCall && p.crossCall.go && p.crossCall.key === ball.kickedAt && (ball.z || 0) > 8) {
			let best = null;
			for (let t = 0; t <= 18; t++) {
				const z = (ball.z || 0) + (ball.vz || 0) * t - 0.5 * GRAV * t * t, d = Math.hypot(ball.x + ball.vx * t - (p.x + (p.vx || 0) * t), ball.y + ball.vy * t - (p.y + (p.vy || 0) * t));
				if (z > 3 && (!best || d < best.d)) { best = { t, d, z }; }
			}
			if (!best || best.d > 40) { return null; }
			T = -best.t; kind = "come"; h = best.z;
		}
		if (T === null) { return null; }
		T -= animLag;
		const hj = clamp(h * Z3 / sc - 34, 0, 11), air = Math.abs(T) < 9 ? 1 - (T / 9) * (T / 9) : 0;
		const rise = smooth3(clamp((T + 11) / 8, 0, 1));
		const back = kind === "catch" ? smooth3(clamp((T - 2) / 10, 0, 1)) : kind === "punch" ? smooth3(clamp((T - 4) / 9, 0, 1)) : kind === "flap" ? smooth3(clamp((T - 2) / 7, 0, 1)) : 0;
		return { T, kind, y: hj * air, up: rise * (1 - back), knee: Math.sin(Math.PI * clamp((T + 9) / 18, 0, 1)), punch: kind === "punch" ? Math.sin(Math.PI * clamp((T + 2) / 8, 0, 1)) : 0 };
	}
	// A shot blocked by an outfield man: blockShot sends the ball back off him and sets his kickCd to 12,
	// the shooter still the ball's last touch. Seen as that rise in kickCd (to 9..12, allowing for skipped
	// draws) with the ball loose off a shot from the other side; posed for BLOCK_T3 frames from then.
	const BLOCK_T3 = 14, BLK3 = new WeakMap();
	function block3 (p) {
		if (p.role === "gk" || p.team < 0 || replayOn() || odr) { return 0; }
		const s = BLK3.get(p) || { cd: 0, at: -99 }, cd = p.kickCd || 0;
		if (cd > s.cd && cd <= 12 && cd >= 9 && !(p.kickA > 0) && !ball.owner && ball.shot && ball.lastBy && ball.lastBy.team !== p.team && Math.hypot(ball.x - p.x, ball.y - p.y) < 60) { s.at = frame - (12 - cd); }
		s.cd = cd; BLK3.set(p, s);
		const t = (frame - s.at) / BLOCK_T3;
		return t >= 0 && t < 1 ? t : 0;
	}
	// A block attempt: a shot from the other side that is about to pass him (as their man winds up to hit it, and for
// the first frames of its flight). He throws the leg on that side out across its path and makes himself big, hands
// behind him. Drawn only: whether it hits him is the simulation's (blockShot), and then block3 above takes over.
// w: how far into it, 0..1; side: which of his legs (+1 his right), dir and m as challenge3.
function blockTry3 (p, dir, m) {
	if (!ball || p.role === "gk" || p.team < 0 || replayOn() || odr) { return null; }
	const o = ball.owner;
	let w, vx, vy;
	if (o && o.team !== p.team && o.windUp > 0 && o.windSnap && o.windSnap.shot) {
		w = 0.6 * smooth3(clamp(1 - (o.windUp - 1) / Math.max(2, o.windN || 2), 0, 1)); const sv = o.windSnap, sp = Math.hypot(sv.vx || 0, sv.vy || 0);   // the flight it is about to take
		vx = sp > 0.5 ? sv.vx / sp : Math.cos(o.dir || 0); vy = sp > 0.5 ? sv.vy / sp : Math.sin(o.dir || 0);
	} else if (!o && ball.shot && !ball.headed && ball.lastBy && ball.lastBy.team !== p.team && ball.kickedAt !== undefined && frame - ball.kickedAt < 11 && (ball.z || 0) < 22) {
		const sp = Math.hypot(ball.vx || 0, ball.vy || 0);
		if (sp < 2) { return null; }
		w = Math.sin(Math.PI * clamp((frame - ball.kickedAt + 5) / 16, 0, 1)); vx = ball.vx / sp; vy = ball.vy / sp;
	} else { return null; }
	const rx = p.x - ball.x, ry = p.y - ball.y, along = rx * vx + ry * vy, lat = -rx * vy + ry * vx;   // where he stands against its path
	if (along < -45 || along > 120 || Math.abs(lat) > 32) { return null; }
	const dx = -lat * -vy * m, dz = -lat * vx, l = -dx * Math.sin(dir) + dz * Math.cos(dir);   // from him to the nearest point of the path, in his own frame
	w *= clamp((32 - Math.abs(lat)) / 10, 0, 1) * clamp((120 - along) / 40, 0, 1) * clamp((along + 45) / 20, 0, 1);
	return w > 0.02 ? { w, side: l >= 0 ? 1 : -1 } : null;
}
// The slide, e of the way from the pose he is in (0..1). Worked out for the rig lying down: tipped back and rolled
	// on to his left hip; the left thigh out to that side and forward with the shin folded back in, the whole leg
	// flat on the turf on its outer side (the knee's hinge upright); the right leg straight out ahead, heel just
	// off the grass and toes up; the left hand on the turf behind him, the right arm out for balance; eyes on the ball.
	const SLIDE3 = [ [ "hip", 0, -0.82, 0.97, 1.83 ], [ "kn", 0, 0, 0, -1.75 ], [ "an", 0, 0, 0, -0.6 ], [ "hip", 1, 0.13, 0.07, 0.49 ], [ "kn", 1, 0, 0, -0.1 ], [ "an", 1, 0, 0, -0.45 ],
		[ "sh", 0, -1.15, 0, -2.6 ], [ "el", 0, 0, 0, 0.25 ], [ "sh", 1, -0.9, 0, -0.3 ], [ "el", 1, 0, 0, 0.5 ] ];
	function slidePose3 (r, e) {
		if (!(e > 0)) { return; }
		const to = (o, x, y, z) => { o.x = lerp3(o.x, x, e); o.y = lerp3(o.y, y, e); o.z = lerp3(o.z, z, e); };
		to(r.root.rotation, -0.45, 0, 1.0); to(r.hips.rotation, 0, 0, 0); r.hips.position.z = lerp3(r.hips.position.z, 0, e); r.hips.position.y = lerp3(r.hips.position.y, HIPS_Y3, e);
		to(r.spine.rotation, 0, 0, -0.4); to(r.chest.rotation, 0.25, 0, -0.15); to(r.neck.rotation, 0, 0, -0.3);
		for (const [ k, i, x, y, z ] of SLIDE3) { to(r[k][i].rotation, x, y, z); }
	}
	// How low he reaches, standing at his spot at height 0 in the pose the rig is in (sized as he is drawn): the
	// lowest skin of his trunk, legs and boots (body), of each arm (its elbow and hand), and of all of him with
	// his head. Each joint counts from its own thickness, a boot from the heel and toe of its sole.
	const GRASS_PT3 = [ [ "hips", 1.7 ], [ "chest", 2 ], [ "head", 1.6 ] ], GRASS_LEG3 = [ [ "hip", 1.5 ], [ "kn", 0.9 ], [ "an", 0.6 ] ], GRASS_ARM3 = [ [ "el", 0.6 ], [ "ha", 0.4 ] ];
	function grassLow3 (r, p) {
		const [ ht, br ] = bodyType3(p), R = r.root, ry = R.rotation.y;
		R.position.set(0, 0, 0); R.rotation.y = 0; R.scale.set(ht * br, ht, ht * br); R.updateMatrixWorld(true);
		let body = 1e9, head = 1e9; const arm = [ 1e9, 1e9 ];
		for (const [ k, rad ] of GRASS_PT3) { const y = r[k].matrixWorld.elements[13] - rad * ht; if (k === "head") { head = y; } else { body = Math.min(body, y); } }
		for (let i = 0; i < 2; i++) {
			for (const [ k, rad ] of GRASS_LEG3) { body = Math.min(body, r[k][i].matrixWorld.elements[13] - rad * ht); }
			for (const [ k, rad ] of GRASS_ARM3) { arm[i] = Math.min(arm[i], r[k][i].matrixWorld.elements[13] - rad * ht); }
			const m = r.an[i].matrixWorld.elements;   // the sole: 0.8 under the ankle, from 1.3 behind it to 3.4 ahead
			body = Math.min(body, m[13] - 1.3 * m[1] - 0.8 * m[5], m[13] + 3.4 * m[1] - 0.8 * m[5]);
		}
		R.rotation.y = ry; R.scale.setScalar(1);
		return { body, arm, all: Math.min(body, head, arm[0], arm[1]) };
	}
	// A man lying at height y with an arm that would go into the turf: that arm swung at the shoulder until its
	// elbow and hand are clear (one step along the measured slope). g: grassLow3 of the pose; returns it measured again.
	function armsClear3 (r, p, y, g) {
		for (let i = 0; i < 2; i++) {
			const d = y + g.arm[i];
			if (d >= 0) { continue; }
			const o = r.sh[i].rotation, x0 = o.x;
			o.x = x0 + 0.15; const sl = (grassLow3(r, p).arm[i] - g.arm[i]) / 0.15;
			o.x = Math.abs(sl) > 1.5 ? x0 + clamp(-d / sl, -1, 1) : x0;
		}
		return grassLow3(r, p);
	}
// Slides seen, so the getting up afterwards is his: both cameras keep this up to date every frame.
	function getUp3 (p, down) {
		if (down) { SLID3.set(p, true); }
		else if (!(p.lungeCd > 17) && !(p.slideCd > 94)) { SLID3.delete(p); }
		return !down && SLID3.get(p) ? (p.slideCd > 94 ? (p.slideCd - 94) / 14 : p.lungeCd > 17 && p.lungeCd <= 31 ? (p.lungeCd - 17) / 14 : 0) : 0;
	}
	// The goal huddle: team-mates run in to the scorer and can end up drawn inside each other. Drawn
	// apart (never moved in the simulation): any two men closer than HUDDLE_GAP3 are eased out to that
	// gap, the scorer held where he is. Worked out once per simulation frame; eases back to nothing after.
	const HUDDLE_GAP3 = 15, HUD3 = { at: -1, off: new Map() };
	function huddleOff3 (p) {
		if (HUD3.at !== frame) {
			HUD3.at = frame;
			const on = state === "goal" && !replayOn() && !odr, hero = on && typeof celeb !== "undefined" && celeb ? celeb.hero : null, want = new Map();
			if (on) {
				for (let i = 0; i < players.length; i++) {
					const a = players[i];
					for (let j = i + 1; j < players.length; j++) {
						const b = players[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
						if (d >= HUDDLE_GAP3) { continue; }
						const ux = d > 0.01 ? dx / d : Math.cos(i * 2.4), uy = d > 0.01 ? dy / d : Math.sin(i * 2.4), push = HUDDLE_GAP3 - d;
						const wa = a === hero ? 0 : b === hero ? 1 : 0.5, wb = 1 - wa;
						const A = want.get(a) || [ 0, 0 ], B = want.get(b) || [ 0, 0 ];
						A[0] -= ux * push * wa; A[1] -= uy * push * wa; B[0] += ux * push * wb; B[1] += uy * push * wb;
						want.set(a, A); want.set(b, B);
					}
				}
			}
			for (const q of players) {
				const w = want.get(q), o = HUD3.off.get(q);
				if (!w && !o) { continue; }
				const t = w || [ 0, 0 ], c = o || [ 0, 0 ], k = reduceMotion ? 1 : 0.25;
				c[0] += (t[0] - c[0]) * k; c[1] += (t[1] - c[1]) * k;
				if (!w && Math.abs(c[0]) + Math.abs(c[1]) < 0.05) { HUD3.off.delete(q); } else { HUD3.off.set(q, c); }
			}
		}
		return HUD3.off.get(p) || null;
	}
	// The wind-up before a computer keeper's release or a computer set piece (the simulation's marker:
	// p.prepKind, p.prepT counting prepN..1, then 0 as it goes). e: how far into the gather, 0..1, eased,
	// full a frame before the release so the swing is at the top when the ball goes. Live play only.
	function prep3 (p) {
		if (!p.prepKind || !(p.prepT > 0) || replayOn() || odr || reduceMotion) { return null; }
		const u = 1 - p.prepT / (p.prepN || 8);
		return { K: p.prepKind, e: smooth3(clamp(u / 0.85, 0, 1)), kick: p.prepKind === "keeper-long" || p.prepKind === "corner" || p.prepKind === "free-kick" || p.prepKind === "penalty" };
	}
