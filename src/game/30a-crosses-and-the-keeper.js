	/* ---------- crosses and the keeper ----------
	   A cross is a lofted ball from wide in the last third: loftTo marks it (ball.cross, for that kick only).
	   Before it goes in, the forwards take up their starting spots round the box, onside; as it is struck they
	   attack it: one at the ball, the others at the near post, the far post and the penalty spot, each run
	   paced to get there as the ball does. The defenders go with them, goal-side, and the nearest attacks the
	   ball. The keeper makes his call once, from the flight: if he can get to it in his area before it drops
	   below his reach and the traffic lets him, he comes and catches or punches it; otherwise he stays on his line.
	   With the ball in his hands he looks up, then rolls or throws it to a free man near him, or, with nobody
	   free, walks it to the edge of his area and kicks it long. */

	// A cross in the air now (the mark goes with the kick: any later touch is a new ball).
	const crossLive = () => !ball.owner && !!ball.cross && ball.cross.at === ball.kickedAt && lastTouch === ball.cross.team && (ball.z > 0 || ball.vz > 0) && ball.landT > 0;

	// The ball's flight from now, frame by frame, flown as stepBall flies it (worked out once a frame).
	let flightAt = -1, flightPts = [];
	function ballFlight () {
		if (flightAt === frame) { return flightPts; }
		flightAt = frame; flightPts = [];
		let x = ball.x, y = ball.y, z = ball.z || 0, vx = ball.vx, vy = ball.vy, vz = ball.vz || 0, ct = ball.curlT || 0;
		for (let k = 1; k <= 100 && (z > 0 || vz > 0); k++) {
			x += vx; y += vy; z += vz; vz -= GRAV;
			if (ct > 0) { vx += ball.cax; vy += ball.cay; ct--; }
			if (cond.wind.s) { const h = Math.min(1, Math.max(0, z) / 30); vx += cond.wind.ax * h; vy += cond.wind.ay * h; }
			vx *= AIR_DRAG; vy *= AIR_DRAG;
			flightPts.push({ k, x, y, z: Math.max(0, z), vz });
		}
		return flightPts;
	}

	// Where a run is going (p.crossSpot) and how hard: crossPace, a share of his top speed.
	const crossPace = new Map();
	const HEAD_REACH = 44;   // as high as a man attacking it gets his head (aerial: up to 50 off the jump)
	// Who attacks a cross, and where: a Map of player to [x, y] for the step (27). Empty when there is none.
	function crossMen () {
		const men = new Map();
		crossPace.clear();
		if (cornerPlan || setPiece || state !== "play" || tut || shoot) { return men; }
		const free = q => !steered(q) && q !== receiver && !(q.slideAI > 0) && !(q.upT > 0) && !(q.fall > 0);
		const o = ball.owner;
		if (crossLive()) {
			const att = ball.cross.team, def = 1 - att, gx = attackX(att), inward = gx === FW ? -1 : 1, back = def === 0 ? -1 : 1;
			const pts = ballFlight(), hp = pts.find(q => q.vz < 0 && q.z <= HEAD_REACH) || { x: ball.landX, y: ball.landY, k: ball.landT };
			if (rel(def, hp.x) > FMT.box + 70 || Math.abs(hp.y - FH / 2) > FMT.goal / 2 + FMT.box) { return men; }   // not into the box: no business of the runners
			const Z = cornerSpots(gx, inward, ball.cross.sy);
			const pool = outfield(att).filter(q => free(q) && q !== ball.intended && rel(att, q.x) > FW * 0.55);
			const reach = 40 + (hp.k + 24) * BASE_SPD;
			// The man it was played to attacks it by himself (27); one more goes at the drop, the rest to the zones it is not.
			const zones = [ [ hp.x, hp.y, 1 ] ];
			for (const k of [ "near", "far", "spot" ]) { if (Math.hypot(Z[k][0] - hp.x, Z[k][1] - hp.y) > 55) { zones.push([ Z[k][0], Z[k][1], 0 ]); } }
			const runners = [];
			for (const [ zx, zy, isBall ] of zones) {
				if (runners.length >= 3) { break; }
				let best = null, bd = Infinity;
				for (const q of pool) { const d = Math.hypot(q.x - zx, q.y - zy); if (!runners.some(r => r.q === q) && d < reach && d < bd) { bd = d; best = q; } }
				if (!best) { continue; }
				runners.push({ q: best, x: zx, y: zy });
				men.set(best, [ zx, zy ]);
				// Paced to arrive with the ball: flat out at the drop, the others as quick as they need to be (and no slower than a stride).
				crossPace.set(best, isBall ? 1.05 : clamp(bd / (Math.max(6, hp.k + 3) * BASE_SPD), 0.6, 1.05));
			}
			// The defenders: the nearest attacks the ball, goal-side of it; the next ones go with the runners, goal-side.
			const dpool = outfield(def).filter(q => free(q));
			const take = (x, y, r) => {
				let best = null, bd = Infinity;
				for (const q of dpool) { const d = Math.hypot(q.x - x, q.y - y); if (!men.has(q) && d < r && d < bd) { bd = d; best = q; } }
				return best;
			};
			const first = take(hp.x, hp.y, reach + 60);
			if (first) { men.set(first, [ hp.x + back * 6, hp.y ]); crossPace.set(first, 1.05); }
			// Every runner is picked up, the man coming in at the far post too: the defender who can get goal-side of the
			// spot he is running to soonest (not only one already beside him: most far-post runs started well away from
			// any defender, and he met the ball unmarked), and the man it was played to as well if he is not going to
			// the drop. With one spare, he takes the far post, the gap a cross is aimed at.
			const marks = runners.filter(r => Math.hypot(r.x - hp.x, r.y - hp.y) >= 40);
			const it = ball.intended && ball.intended.team === att && players.includes(ball.intended) ? ball.intended : null;
			if (it && !runners.some(r => r.q === it) && Math.hypot(it.x - hp.x, it.y - hp.y) > 60) { marks.push({ q: it, x: it.x, y: it.y }); }
			const goalSideOf = (x, y) => [ x + back * 12, y + (FH / 2 - y) * 0.1 ];
			for (const r of marks.sort((a, b) => Math.abs(b.y - ball.y) - Math.abs(a.y - ball.y))) {   // (the far side first: it is the one left open)
				const [ gx, gy ] = goalSideOf(r.x, r.y);
				const m = take(gx, gy, Math.max(130, reach * 0.9));
				if (m) { men.set(m, [ gx, gy ]); crossPace.set(m, 1.05); }
			}
			const spare = dpool.filter(q => !men.has(q) && Math.hypot(q.x - Z.far[0], q.y - Z.far[1]) < reach)[0];
			if (spare && ![ ...men.values() ].some(([ x, y ]) => Math.hypot(x - Z.far[0], y - Z.far[1]) < 50)) { men.set(spare, goalSideOf(Z.far[0], Z.far[1])); crossPace.set(spare, 1); }
			return men;
		}
		// A cross coming: a wide man on the ball near their byline. The forwards take up their spots round the box,
		// onside, ready to go as he strikes it (a man standing on his spot shuffles there, never stock still).
		if (o && o.role !== "gk" && rel(o.team, o.x) > FW * (CROSS_FROM - 0.03) && isWide(o.y, CROSS_WIDE) && !inHands(o)) {
			const att = o.team, gx = attackX(att), inward = gx === FW ? -1 : 1, sy = o.y < FH / 2 ? -1 : 1, b = FMT.box;
			const Z = cornerSpots(gx, inward, sy), cap = offsideOn() ? offsideLine(att) - 8 : FW;
			const onside = ([ x, y ]) => { const r = Math.min(rel(att, x), cap); return [ att === 0 ? r : FW - r, y ]; };
			const spots = [ onside([ Z.near[0] + inward * 48, Z.near[1] + sy * -10 ]), onside([ gx + inward * (FMT.spot + 40), FH / 2 - sy * 12 ]), onside([ Z.far[0] + inward * 40, Z.far[1] - sy * 26 ]) ];
			const pool = outfield(att).filter(q => q !== o && free(q) && (q.role === "fwd" || q.role === "mid") && rel(att, q.x) > FW * 0.55 && !(q.run && q.run.kind === "behind"));
			for (const s of spots) {
				let best = null, bd = Infinity;
				for (const q of pool) { const d = Math.hypot(q.x - s[0], q.y - s[1]); if (!men.has(q) && d < 420 * Math.sqrt(S) && d < bd) { bd = d; best = q; } }
				if (!best) { continue; }
				const j = Math.sin(frame * 0.05 + best.idx) * 6;   // never quite still on his spot
				men.set(best, [ s[0] + j, s[1] - j ]); crossPace.set(best, bd > 60 ? 0.85 : 0.5);
				best.crossSpot = frame;
			}
		}
		return men;
	}
	// Where a wide man looks to cross from: wide in the last third, from the byline back to an early ball from deeper.
	const crossFrom = p => rel(p.team, p.x) > FW * CROSS_FROM && isWide(p.y, CROSS_WIDE);
	const CROSS_FROM = 0.66, CROSS_WIDE = 0.2;
	// The computer's cross: at the spot a runner is attacking (near post, far post or the spot), not at where the
	// man stands now. Returns [x, y, m] or null (then it goes to the most open man in the box, as before).
	function crossAim (p) {
		const t = p.team, gx = attackX(t), inward = gx === FW ? -1 : 1, sy = p.y < FH / 2 ? -1 : 1, Z = cornerSpots(gx, inward, sy);
		const line = offsideOn() ? offsideLine(t) : FW;
		const opts = [];
		for (const k of [ "near", "far", "spot" ]) {
			const [ zx, zy ] = Z[k];
			const m = outfield(t).filter(q => q !== p && q.crossSpot >= frame - 2 && !(offsideOn() && isOffside(q, line + lineEye(p)))).sort((a, b) => Math.hypot(a.x - zx, a.y - zy) - Math.hypot(b.x - zx, b.y - zy))[0];
			if (!m || Math.hypot(m.x - zx, m.y - zy) > 160) { continue; }
			// The zone with the fewest of theirs round it.
			const crowd = players.filter(q => q.team !== t && Math.hypot(q.x - zx, q.y - zy) < 45).length;
			opts.push({ zx, zy, m, s: crowd + Math.random() * 1.2 });
		}
		if (!opts.length) { return null; }
		opts.sort((a, b) => a.s - b.s);
		return [ opts[0].zx, opts[0].zy, opts[0].m ];
	}

	/* The keeper's call on a ball coming into his area (gkTarget asks it first). Made once a kick, from the flight:
	   the first point on its way down that is in his area, no higher than he can take it, and that he can get to
	   before it does. He goes if he can make it and nobody of theirs gets his head to it first (above their heads it
	   is his alone), and the traffic is not too thick, except in his six-yard box, which is his. Otherwise he stays
	   on his line, shading across toward where it drops. p.crossCall: { key, go, x, y, k, punch, stay }. */
	const GK_BRAVE = 0.6;   // how often he comes for one in the near half of his box that one of theirs could reach first
	const GK_REACH = 62;   // arms up, off one foot (keeperClaim takes a ball up to 64)
	function gkCrossCall (p) {
		if (ball.owner || ball.shot || lastTouch === p.team || !(ball.z > 4 || ball.vz > 0) || !(ball.landT > 0) || setPiece) { p.crossCall = null; return null; }
		let c = p.crossCall;
		if (!c || c.key !== ball.kickedAt) { c = p.crossCall = crossDecide(p); }
		if (c.go) { p.claiming = frame; return [ c.x, c.y ]; }
		return crossLive() ? c.stay : null;   // (a long ball he leaves: the rest of his game decides where he stands)
	}
	function crossDecide (p) {
		const key = ball.kickedAt, t = p.team, sweep = tr(p, "sweeper"), pts = ballFlight();
		const zx = FMT.box * (shoot ? 0.38 : sweep ? 0.8 : 0.68), zy = FMT.goal / 2 + FMT.box * (shoot ? 0.2 : 0.42);
		const inZone = q => rel(t, q.x) < zx && rel(t, q.x) > 0 && Math.abs(q.y - FH / 2) < zy;
		const drops = pts.filter(q => q.vz < 0 && q.z <= GK_REACH + 3 * phyD(p) && q.z >= 3 && inZone(q));
		if (!drops.length) { return { key, go: false, stay: null }; }   // never comes down in his area: not his ball
		const v = BASE_SPD * 1.1 * (0.92 + 0.08 * defMul(p)), read = 6;
		const opp = outfield(1 - t);
		let best = null;
		for (const q of drops) {
			if (read + Math.hypot(q.x - p.x, q.y - p.y) / v <= q.k + 1) { best = q; break; }
		}
		const last = drops[drops.length - 1], lineX = t === 0 ? 18 : FW - 18;
		const stay = [ lineX, FH / 2 + clamp((last.y - FH / 2) * 0.35, -FMT.goal * 0.3, FMT.goal * 0.3) ];
		if (!best) { return { key, go: false, stay }; }
		// Can one of theirs get his head to it before he can get his hands to it (on its way down, up to then)?
		const theirs = pts.some(q => q.k <= best.k + 1 && q.vz < 0 && q.z <= HEAD_REACH && q.z >= 8 && opp.some(o => Math.hypot(q.x - o.x, q.y - o.y) - 14 <= q.k * BASE_SPD * 1.08));
		const crowd = players.filter(q => q !== p && Math.hypot(q.x - best.x, q.y - best.y) < 45).length;
		const six = rel(t, best.x) < FMT.box * 0.34 && Math.abs(best.y - FH / 2) < FMT.goal / 2 + 25;
		// (With one of theirs able to get there first he used to stay every time, and four crosses in ten fell to the
		// attackers: now, in the near half of his box with little traffic, he backs himself a fair part of the time.)
		const near = rel(t, best.x) < FMT.box * 0.5 && Math.abs(best.y - FH / 2) < FMT.goal / 2 + FMT.box * 0.3;
		const go = six || (!theirs && (crowd <= 3 || Math.random() < 0.35 * defMul(p))) || (theirs && near && crowd <= 2 && Math.random() < GK_BRAVE * defMul(p));
		return { key, go, x: best.x, y: best.y, k: best.k, punch: crowd >= 3 || Math.hypot(ball.vx, ball.vy) > 12, stay };
	}
	// A keeper meeting a cross (keeperClaim): his chance to hold it, and, if not, whether he punches it.
	// Coming for one he called, from a clear run, he holds most; with bodies round him, a ball whipped in, or a wet
	// one, he punches it, and now and then he flaps.
	function claimOdds (gk) {
		const crowd = players.filter(q => q.team !== gk.team && dist(q, gk) < 26).length, called = gk.crossCall && gk.crossCall.go && gk.crossCall.key === ball.kickedAt;
		const pace = Math.hypot(ball.vx, ball.vy);
		let c = (0.64 + (A(gk, "def") - 65) * 0.012 - crowd * 0.13 - (pace > 12 ? 0.12 : 0) + (called ? 0.08 : -0.06)) * cond.handling * (shoot ? 0.7 : 1);
		if (called && gk.crossCall.punch) { c -= 0.4; }   // he has seen the traffic: he means to punch it
		c = clamp(c, 0.12, 0.9);
		return { hold: c, punch: c + (1 - c) * (called ? 0.82 : 0.6) };
	}
	// A punch: two fists through it, high and away from goal, out toward the side it came from (never back across his goal).
	function punchClear (gk) {
		const away = gk.team === 0 ? 1 : -1, z0 = ball.z, side = Math.sign(ball.y - FH / 2) || (Math.random() < 0.5 ? 1 : -1);
		const tx = gk.x + away * (180 + Math.random() * 120) * Math.sqrt(S), ty = clamp(FH / 2 + side * (FMT.goal * 0.5 + 60 + Math.random() * 160), 40, FH - 40);
		kick(gk, tx, ty, 9 + Math.random() * 3, "header");
		ball.z = Math.max(z0, 30); ball.vz = 4.5 + Math.random() * 2; predictLanding();
		noteClaim(gk, "punch", z0);
	}
	// For the drawing (claimAir3): when he met it, how, and how high.
	function noteClaim (gk, kind, z) { gk.claimAt = frame; gk.claimK = kind; gk.claimZ = z === undefined ? ball.z || 0 : z; }

	/* The keeper with the ball in his hands (aiOwnerAct). He takes a moment to look, the ball in to his chest, then:
	   a free man near him (nobody of theirs close to him or in the way) gets it at once, rolled along the grass or
	   thrown; with nobody free he walks it to the edge of his area and kicks it long, a punt or a lower drop-kick
	   to a man up the pitch. p.gkPlan: { kind: "roll" | "throw" | "punt" | "drop", m, H, at }. */
	// The free man near him he would play it short to (null: nobody free).
	function gkShortMan (p) {
		const t = p.team, line = offsideLine(t);
		let best = null, bs = -Infinity;
		for (const m of outfield(t)) {
			if (offsideOn() && isOffside(m, line)) { continue; }
			const d = dist(m, p);
			if (d < 70 || d > 330 * Math.sqrt(S)) { continue; }
			const o = openness(m);
			if (o < 70 * Math.sqrt(S) || laneBlockers(p, m, 1 - t) > 0) { continue; }
			const s = o / 100 - d / 400 + (rel(t, m.x) - rel(t, p.x)) / 600;
			if (s > bs) { bs = s; best = m; }
		}
		return best;
	}
	// Your goal kick: S (short) or Q (long), pressed on the walk to the ball, over it or while he waits, tells your
	// keeper how to play it; he plays it that way after a moment to set (short with nobody free: long after all).
	function gkGoalKickAs (p, long) {
		const m = long ? null : gkShortMan(p);
		const H = (p.hold || 0) + PREP_N + 2;
		p.gkPlan = m ? { kind: "short", m, H, at: frame } : { ...gkPlan(p, true), H, at: frame };
		p.holdFor = H;
	}
	function gkPlan (p, wasting) {
		const t = p.team, line = offsideLine(t);
		const mates = outfield(t).filter(m => !(offsideOn() && isOffside(m, line)));
		const best = gkShortMan(p);
		const gkick = !!(setPiece && setPiece.kind === "goalkick");
		if (best && !wasting && !gkick) {
			return { kind: dist(best, p) < 200 * Math.sqrt(S) ? "roll" : "throw", m: best, H: 46 + Math.floor(Math.random() * 30), at: frame };
		}
		// A goal kick played short: with a man free near him and nobody of theirs close, about half the time he passes it
		// to him along the grass (a side that keeps the ball more often, a direct one seldom).
		if (best && gkick && !wasting && openness(best) > 150 * Math.sqrt(S) && Math.random() < ({ possession: 0.75, balanced: 0.5, direct: 0.2, counter: 0.3 }[style[t]] ?? 0.5)) {
			return { kind: "short", m: best, H: 70 + Math.floor(Math.random() * 40), at: frame };
		}
		// Long: to an open man up the pitch (a target man first), and one he can reach without it running out of play:
		// a man out by the touchline counts for less (the most open man was nearly always the winger on the line, and
		// more than half the goal kicks went straight into touch).
		const longScore = m => openness(m) + (tr(m, "target") ? 60 : 0) - Math.max(0, Math.abs(m.y - FH / 2) - FH * 0.24) * 0.9;
		const up = mates.filter(m => rel(t, m.x) > FW * 0.42).sort((a, b) => longScore(b) - longScore(a))[0] || mates.sort((a, b) => longScore(b) - longScore(a))[0] || null;
		const drop = !gkick && !!up && dist(up, p) < 640 * Math.sqrt(S) && Math.random() < 0.4;   // (a drop-kick is from his hands: never at a goal kick)
		// (long enough to walk out to the edge of his area first: gkCarry walks from half a second in to a sixth of a second
		// before the kick; from 105 frames the shortest holds let it go a stride or two short of the edge)
		return { kind: drop ? "drop" : "punt", m: up, H: wasting ? 240 + Math.floor(Math.random() * 360) : 120 + Math.floor(Math.random() * 45), at: frame };
	}
	// While he holds it for a long kick: after a look, a few strides out to the edge of his area (a target point a
	// little ahead of him, so he goes at a jog). null: he stands.
	function gkCarry (p) {
		const pl = p.gkPlan;
		if (!pl || setPiece || (pl.kind !== "punt" && pl.kind !== "drop") || p.hold < 30 || p.hold > pl.H - 10) { return null; }
		const t = p.team, edgeR = FMT.box - 18, r = rel(t, p.x);
		if (r >= edgeR) { return null; }
		const fwd = t === 0 ? 1 : -1, step = Math.min(9, edgeR - r + 2);
		return [ p.x + fwd * step, p.y + (FH / 2 - p.y) * 0.04 ];
	}
	// Letting it go, as planned (the short man still free, else long after all).
	function gkRelease (p, pl) {
		const t = p.team;
		let m = pl && pl.m && players.includes(pl.m) ? pl.m : null, kind = pl ? pl.kind : "punt";
		if ((kind === "roll" || kind === "throw") && (!m || openness(m) < 45 * Math.sqrt(S))) { const re = gkPlan(p, false); kind = re.kind === "roll" || re.kind === "throw" ? re.kind : "punt"; m = re.m; }
		if (kind === "short" && (!m || openness(m) < 90 * Math.sqrt(S) || laneBlockers(p, m, 1 - t) > 0)) { const re = gkPlan(p, true); kind = "punt"; m = re.m; }   // closed down while he waited: long after all
		if ((kind === "roll" || kind === "short") && m) { passTo(p, m); }
		else if (kind === "throw" && m) { loftTo(p, m.x + m.vx * 10, m.y + m.vy * 10, 0, 0.55); }
		else if (m) {
			const [ lx, ly ] = leadPoint(p, m), err = 40 + 30 * edge(1 - t);
			loftTo(p, lx + (Math.random() * 2 - 1) * err, clamp(ly + (Math.random() * 2 - 1) * err, FH * 0.13, FH * 0.87), 0, kind === "drop" ? 0.72 : 1);   // (aimed inside the touchlines)
		} else { kick(p, attackX(t), FH / 2, 13); }
		tally.gkOut = tally.gkOut || {}; tally.gkOut[kind] = (tally.gkOut[kind] || 0) + 1;
		if (t === 0 && m) { handOff(m, 160); } else if (m) { ball.intended = m; }
	}
