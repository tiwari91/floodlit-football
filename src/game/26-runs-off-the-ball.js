	/* ---------- runs off the ball ----------
	   With the ball, one player at a time (two in eleven-a-side) makes a run: in behind the back
	   line, round the outside to overlap, or into a pocket between the lines. He is picked on
	   purpose, for the space he would run into and a lane the carrier could find him down, stays
	   onside, runs for a couple of seconds, then tucks back into his slot. Everyone else holds
	   the shape, so the lines read as lines and the runner shows up as the pass. */
	const runPlan = [ { next: 0 }, { next: 0 } ];
	function planRuns (t) {
		const c = ball.owner, ours = c ? c.team === t : possTeam === t;
		const mine = outfield(t);
		let running = 0;
		for (const p of mine) {
			if (p.run && (frame > p.run.until || !ours || p === c || p === receiver)) { p.run = null; p.runCd = frame + 90 + Math.floor(Math.random() * 60); }
			if (p.run) { running++; if (p.run.kind === "behind" && ours && c) { runPhase(p, c, t); } }
		}
		if (!ours || !c || c.role === "gk" || state !== "play" || setPiece || (freeze > 0)) { return; }
		// A forward already on the shoulder needs no plan: when the man on the ball looks up, he goes.
		if (offsideOn() && headUp(c, t)) {
			const ln = offsideLine(t);
			for (const p of mine) {
				if (p.run || p === c || p === receiver || (p.runCd || 0) > frame || !(p.role === "fwd" || tr(p, "pace")) || ln - rel(t, p.x) > 40 * Math.sqrt(S) || rel(t, p.x) - ln > 2) { continue; }
				if (Math.random() < 0.03) { p.run = { kind: "behind", hold: true, t0: frame, x: p.x, y: p.y, until: frame + 60, chY: channelY(p, t, p.y) }; tallyBy(p, "behind"); }
			}
		}
		const rp = runPlan[t];
		if (running >= (N >= 11 ? 2 : 1) || frame < rp.next) { return; }
		rp.next = frame + 24 + Math.floor(Math.random() * 32);   // a new idea about every ~0.8s
		if (frame - (c.gotAt || 0) < 12) { return; }   // he has only just got it: let him look up first
		const cr = rel(t, c.x), line = offsideOn() ? offsideLine(t) : FW - 60 * S, root = Math.sqrt(S);
		const space = q => { let d = Infinity; for (const o of players) { if (o.team !== t) { d = Math.min(d, Math.hypot(o.x - q.x, o.y - q.y)); } } return Math.min(d, 220 * root); };
		let best = null, bs = 0.15;
		for (const p of mine) {
			if (p === c || p.run || p === receiver || (p.runCd || 0) > frame || supporter[t] === p || (t === 0 && players.indexOf(p) === ctrl)) { continue; }
			const pr = rel(t, p.x), wide = isWide(p.by, 0.25);
			const consider = (kind, rr, y, bonus) => {
				if (offsideOn()) { rr = Math.min(rr, line - 8); }
				rr = clamp(rr, 30, FW - 40); y = clamp(y, 50, FH - 50);
				const q = { x: t === 0 ? rr : FW - rr, y };
				const far = Math.hypot(q.x - p.x, q.y - p.y);
				if (far < 60 * root || far > 420 * root) { return; }
				const s = space(q) / 90 + bonus - laneBlockers(c, q, 1 - t) * 0.45 - Math.max(0, Math.hypot(q.x - c.x, q.y - c.y) - 380 * root) / 300;
				if (s > bs) { bs = s; best = { p, run: { kind, x: q.x, y: q.y, until: frame + 90 + Math.floor(Math.random() * 60) } }; }
			};
			// In behind: a forward, or an attacking midfielder once the ball is over halfway.
			if ((p.role === "fwd" || p.cam || tr(p, "pace") || (p.role === "mid" && cr > FW * 0.5)) && pr > cr - 80 * S && cr > FW * 0.3) {
				consider("behind", Math.max(line - 6, pr + 110 * S, cr + 90 * S), p.y + (p.y - c.y) * 0.3, (p.role === "fwd" ? 0.5 : 0.2) + (tr(p, "pace") ? 0.55 : 0) - (tr(p, "target") ? 0.3 : 0) + (A(p, "pac") - 65) * 0.02);
			}
			// Overlap: a wide player on the carrier's flank goes round the outside of him.
			if (wide && isWide(c.y, 0.18) && Math.sign(c.y - FH / 2) === Math.sign(p.by - FH / 2) && pr < cr + 40 && cr > FW * 0.35 && style[t] !== "counter") {
				consider("overlap", cr + 130 * S, FH / 2 + Math.sign(p.by - FH / 2) * FH * 0.44, p.role === "def" ? 0.35 : 0.25);
			}
			// A pocket: a midfielder steps up into the space between their lines, off the ball's side.
			if (p.role === "mid" && pr < cr + 60 * S && cr > FW * 0.3) {
				consider("pocket", cr + 120 * S, FH / 2 + (p.by - FH / 2) * 0.5 + (c.y < FH / 2 ? 70 : -70) * root, 0.1);
			}
		}
		if (best) {
			const r = best.run;
			if (r.kind === "behind") {
				// He holds on the last man's shoulder in the channel beside him, then bends the run in behind.
				r.hold = true; r.t0 = frame; r.until += 60; r.chY = channelY(best.p, t, r.y);
			}
			best.p.run = r; tallyBy(best.p, r.kind);
		}
	}
	// The gap to run into: the channel between the two defenders nearest his line across the pitch.
	function channelY (p, t, y) {
		const back = players.filter(q => q.team !== t && q.role !== "gk").sort((a, b) => rel(t, b.x) - rel(t, a.x)).slice(0, N >= 11 ? 4 : 2).map(q => q.y).sort((a, b) => a - b);
		let best = y, bd = Infinity;
		for (let i = 0; i + 1 < back.length; i++) {
			const m = (back[i] + back[i + 1]) / 2, gap = back[i + 1] - back[i];
			if (gap < 50 * Math.sqrt(S)) { continue; }
			const d = Math.abs(m - p.y) - gap * 0.3;
			if (d < bd) { bd = d; best = m; }
		}
		return clamp(best, 60, FH - 60);
	}
	// A run in behind in two beats: hold onside on the shoulder until the man on the ball has his head
	// up (time on it, nobody tight on him, facing forward), then burst. Reading the moment is the
	// runner's pace and the passer's eye; a runner who goes too soon, or keeps going with no ball, is
	// offside, and one left beyond the line with nothing played checks back.
	// The man on the ball has his head up: time on it, nobody tight on him, facing forward.
	const headUp = (c, t) => frame - (c.gotAt || 0) > 14 && openness(c) > 48 * Math.sqrt(S) && rel(t, c.x) > FW * 0.3 && (t === 0 ? c.vx > -0.6 : c.vx < 0.6);
	function runPhase (p, c, t) {
		const r = p.run, line = offsideOn() ? offsideLine(t) : FW - 60 * S;
		if (r.hold) {

			// Better passers are read sooner; an eager runner sometimes goes on a whim.
			const read = 0.05 + (A(c, "pas") - 60) * 0.004 + (tr(c, "playmaker") ? 0.04 : 0);
			const shoulder = line - rel(t, p.x) < 95 * Math.sqrt(S);   // he goes from the shoulder, not from deep
			if (!shoulder && frame - r.t0 < 330) { r.until = Math.max(r.until, frame + 20); }   // still getting up there
			if (shoulder && ((headUp(c, t) && Math.random() < read) || Math.random() < 0.006)) {
				tally.bursts = (tally.bursts || 0) + 1; r.hold = false; r.burst = frame; r.until = Math.max(r.until, frame + 75);
				const goalY = FH / 2 + (r.chY - FH / 2) * 0.55;
				r.y = clamp(goalY, 60, FH - 60);
				const beyond = Math.min(FW - 40, line + (150 + (A(p, "pac") - 65) * 2) * S);
				r.x = t === 0 ? beyond : FW - beyond;
			}
		} else if (r.burst && isOffside(p, line) && frame - r.burst > 40) {
			p.run = null; p.runCd = frame + 60;   // nothing came: back onside
		}
	}

	// Where a player without the ball wants to be, and why (the kind). One idea at a time.
	function rawFormationTarget (p) {
		const dirX = p.team === 0 ? 1 : -1;
		const inPoss = ball.owner && ball.owner.team === p.team;
		// Short support: the teammate nearest the carrier actively finds an open passing triangle
		// (checking both sides and picking the spot with a clear passing lane and real space, not behind a defender).
		if (inPoss && ball.owner !== p && p.role !== "gk" && supporter[p.team] === p) {
			const c = ball.owner, k = Math.sqrt(S), back = style[p.team] === "possession" ? 0.1 : 0.35;
			const baseX = c.x - dirX * 55 * S * back + dirX * 55 * S;
			let best = null, bs = -Infinity;
			for (const sgn of [ -1, 1 ]) {
				for (const dx of [ 0, dirX * 50 * S ]) {
					const q = { x: clamp(baseX + dx, 24, FW - 24), y: clamp(c.y + sgn * 112 * k, 32, FH - 32), team: p.team };
					const sc = Math.min(150 * k, openness(q)) - laneBlockers(c, q, 1 - p.team) * 75 * k - Math.hypot(q.x - p.x, q.y - p.y) * 0.12;
					if (sc > bs) { bs = sc; best = q; }
				}
			}
			return [ best.x, best.y, "support" ];
		}
		// A one-two: having just passed, go for the return in the space ahead.
		if (inPoss && ball.owner !== p && p.oneTwo > frame) {
			let rr = rel(p.team, p.oneTwoX);
			if (offsideOn()) { rr = Math.min(rr, offsideLine(p.team) - 10); }
			return [ p.team === 0 ? rr : FW - rr, p.oneTwoY, "onetwo" ];
		}
		// His run: to the spot he picked, held onside as the line moves.
		if (p.run && (inPoss || (!ball.owner && possTeam === p.team))) {   // (a pass on its way between two of ours doesn't stop the run)
			let rr = rel(p.team, p.run.x), ry = p.run.y;
			if (p.run.hold) {
				// On the shoulder: level with the line less a stride, drifting into the channel.
				// (A man who times it badly drifts a yard or two beyond it while he waits: that is how most get caught.)
				if (p.run.drift === undefined) { p.run.drift = Math.random() < 0.5 + (65 - A(p, "pac")) * 0.004 ? 10 + Math.random() * 30 : 0; }
				rr = (offsideOn() ? offsideLine(p.team) : FW - 60 * S) - 10 + p.run.drift;
				ry = p.y + (p.run.chY - p.y) * 0.5;
			} else if (!p.run.burst && offsideOn()) { rr = Math.min(rr, offsideLine(p.team) - 8); }
			return [ p.team === 0 ? rr : FW - rr, ry, p.run.burst ? "burst" : "run" ];
		}
		// The ball is wide in the final third: forwards attack the box (near post, far post, spot).
		if (inPoss && p.role === "fwd" && ball.owner !== p && isWide(ball.owner.y) && rel(p.team, ball.owner.x) > FW * 0.68) {
			const c = ball.owner, k = outfield(p.team).filter(m => m.role === "fwd").indexOf(p), side = Math.sign(c.y - FH / 2) || 1;
			const [ fx, fy ] = [ [ 0.1, 0.11 * side ], [ 0.12, -0.13 * side ], [ 0.17, 0 ] ][Math.max(0, k) % 3];
			let rr = FW - fx * FW;
			if (offsideOn()) { rr = Math.min(rr, offsideLine(p.team) - 6); }
			return [ p.team === 0 ? rr : FW - rr, FH / 2 + fy * FH, "box" ];
		}
		// A midfielder arrives late: with the ball in the final third, the most advanced central midfielder
		// gets into the box (the forwards stay on the line). The ball wide: around the penalty spot, a little to
		// the far side, for the cross or the cut-back. The ball central: beyond the man on it, on the far side
		// from the ball, for a ball round the corner.
		if (inPoss && p.role === "mid" && !p.cam && ball.owner !== p && rel(p.team, ball.owner.x) > FW * 0.66 && lateMid(p.team) === p) {
			const c = ball.owner, side = Math.sign(c.y - FH / 2) || 1;
			let rr = isWide(c.y) ? FW - FMT.spot * 1.05 : Math.max(rel(p.team, c.x) + 60 * S, FW - FMT.box * 0.8);
			const y = isWide(c.y) ? FH / 2 - side * FMT.goal * 0.25 : FH / 2 - side * FMT.goal * 0.55;
			if (offsideOn()) { rr = Math.min(rr, offsideLine(p.team) - 8); }
			return [ p.team === 0 ? rr : FW - rr, y, "late" ];
		}
		// Between the lines: with the ball in the middle third, that same midfielder finds the gap in front of
		// their back line, well short of it (the forwards hold the last line), so there is a pass forward into feet.
		if (inPoss && p.role === "mid" && !p.cam && ball.owner !== p && rel(p.team, ball.owner.x) > FW * 0.3 && lateMid(p.team) === p) {
			const sp = pocketSpot(p, ball.owner);
			if (sp) { return [ sp[0], sp[1], "between" ]; }
		}
		// The attacking midfielder: with the ball on, the pocket between the carrier and the
		// striker, on the other side from the ball, as a short option.
		if (inPoss && p.cam && ball.owner !== p) {
			const c = ball.owner, st = outfield(p.team).filter(m => m.role === "fwd").sort((a, b) => rel(p.team, b.x) - rel(p.team, a.x))[0];
			const cr = rel(p.team, c.x), sr = st ? rel(p.team, st.x) : cr + 250;
			let r = clamp((cr + sr) / 2, cr + 70, FW * 0.85);
			if (offsideOn()) { r = Math.min(r, offsideLine(p.team) - 20); }
			const y = FH / 2 + (p.by - FH / 2) * 0.4 + (c.y < FH / 2 ? 55 : -55);
			return [ p.team === 0 ? r : FW - r, clamp(y, 50, FH - 50), "cam" ];
		}
		const [ x, y ] = slotTarget(p);
		return [ x, y, "slot" ];
	}

	// Who makes the late run (above): the furthest-forward central midfielder who is not the short support,
	// not off on a run of his own and not the man you control. One a side, settled once a frame.
	const lateCache = [ { frame: -1, p: null }, { frame: -1, p: null } ];
	function lateMid (t) {
		const lc = lateCache[t];
		if (lc.frame !== frame) {
			lc.frame = frame;
			lc.p = outfield(t).filter(q => q.role === "mid" && !q.cam && !isWide(q.by, 0.2) && !q.run && q !== ball.owner && q !== supporter[t] && !(t === 0 && players.indexOf(q) === ctrl))
				.reduce((a, b) => (!a || rel(t, b.x) > rel(t, a.x) ? b : a), null);
		}
		return lc.p;
	}
	// The gap between their lines (above): a few spots across the pitch ahead of the ball and well short of
	// the last line, each scored by how far it is from the nearest opponent and whether the lane from the ball
	// is clear. Looked at again every half second, or when the ball changes feet, so he settles in it.
	function pocketSpot (p, c) {
		const t = p.team, k = Math.sqrt(S);
		// (In front of their back line, not just short of the offside line: that is set by their deepest man, often off
		// marking the striker, and a midfielder level with the rest of their back four only gets a defender dropping onto him.
		// Their line stepping up to his spot sends him looking again at once, rather than standing on among them.)
		const front = team(1 - t).filter(q => q.role === "def").reduce((m, q) => Math.min(m, rel(t, q.x)), FW);
		if (p.pocket && p.pocketFor === c && frame - p.pocketAt < 30 && rel(t, p.pocket[0]) < front - 35 * k) { return p.pocket; }
		const cr = rel(t, c.x), line = offsideOn() ? offsideLine(t) : FW - 60 * S;
		const rr = Math.min(cr + 150 * k, line - 115 * k, front - 55 * k);
		let best = null, bs = -Infinity;
		if (rr > cr + 80 * k) {
			for (const off of [ -0.3, -0.15, 0, 0.15, 0.3 ]) {
				const q = { x: t === 0 ? rr : FW - rr, y: FH / 2 + off * FH + (c.y - FH / 2) * 0.3 };
				const s = Math.min(150 * k, openness({ ...q, team: t })) - laneBlockers(c, q, 1 - t) * 60 * k - Math.hypot(q.x - p.x, q.y - p.y) * 0.1;
				if (s > bs) { bs = s; best = [ q.x, q.y ]; }
			}
		}
		p.pocket = best; p.pocketFor = c; p.pocketAt = frame;
		return best;
	}
	// A change of idea eases in over about three quarters of a second, from where he was heading,
	// rather than snapping the target across the pitch and turning him on the spot.
	const BLEND = 45;
	function formationTarget (p) {
		let [ x, y, kind ] = rawFormationTarget(p);
		// A poacher hangs on the last defender's shoulder in the box whenever his side has it up there.
		if (tr(p, "poacher") && !p.run && (ball.owner ? ball.owner.team === p.team : possTeam === p.team) && rel(p.team, ball.x) > FW * 0.5) {
			const line = offsideOn() ? offsideLine(p.team) - 10 : FW - FMT.box * 0.5, rr = Math.min(line, FW - FMT.box * 0.45);
			const px = p.team === 0 ? rr : FW - rr, py = FH / 2 + clamp(y - FH / 2, -FMT.goal * 0.6, FMT.goal * 0.6);
			x += (px - x) * 0.85; y += (py - y) * 0.85; kind = "poach";
		}
		if (p.tKind !== kind) {
			const recent = p.tRaw && frame - p.tRawF <= 2;
			p.tFrom = recent ? p.tRaw : p.tx !== undefined ? [ p.tx, p.ty ] : null;
			p.tBlend = frame;
			p.tKind = kind;
		}
		let ex = x, ey = y;
		if (p.tFrom) {
			const s = (frame - p.tBlend) / BLEND;
			if (s >= 1) { p.tFrom = null; } else { const e = s * s * (3 - 2 * s); ex += (p.tFrom[0] - x) * (1 - e); ey += (p.tFrom[1] - y) * (1 - e); }
		}
		p.tRaw = [ ex, ey ]; p.tRawF = frame;
		return [ ex, ey ];
	}

	// Is a loose ball on its way into this keeper's goal? Where will it cross his line?
	function shotAt (p) {
		if (ball.owner) { return null; }
		// A ball lifted over the wall (30, liftShot) curls, dips and slows: flown forward as stepBall flies it, to where
		// it passes him (near) and where it crosses his line. Read on a straight line at the pace it has now, a curler
		// looked to be going wide until the last few frames, so he stood and watched it bend in and dived after it.
		if (ball.lift && (ball.z > 0 || ball.vz > 0)) {
			const lineX = p.team === 0 ? 20 : FW - 20, dn = p.team === 0 ? -1 : 1, dr = ball.dipR || 0, ak = ball.airK || 1;
			let x = ball.x, y = ball.y, z = ball.z || 0, vx = ball.vx, vy = ball.vy, vz = ball.vz || 0, ct = ball.curlT || 0, dg = ball.dipG || 0, near = null;
			for (let k = 1; k <= 110; k++) {
				x += vx; y += vy; z += vz; vz -= GRAV + dg; if (dr) { dg = Math.min(DIP_MAX, dg + dr); }
				if (ct > 0) { vx += ball.cax; vy += ball.cay; ct--; }
				if (cond.wind.s) { const h = Math.min(1, Math.max(0, z) / 30); vx += cond.wind.ax * h; vy += cond.wind.ay * h; }
				vx *= AIR_DRAG * ak; vy *= AIR_DRAG * ak;
				if (!near && (x - p.x) * dn >= 0) { near = { x, y, z: Math.max(0, z), tt: k }; }
				if ((x - lineX) * dn >= 0) { return y > GOAL_T - 25 && y < GOAL_B + 25 ? { y, tt: k, near: near || { x, y, z: Math.max(0, z), tt: k } } : null; }
				if (z <= 0 && vz < 0) { break; }   // it has landed short: from there it is read like any other ball
			}
			return null;
		}
		const toward = p.team === 0 ? ball.vx < -3 : ball.vx > 3;
		if (!toward) { return null; }
		const lineX = p.team === 0 ? 20 : FW - 20, tt = (lineX - ball.x) / ball.vx;
		if (tt <= 0 || tt > 70) { return null; }
		const py = ball.y + ball.vy * tt;
		return py > GOAL_T - 25 && py < GOAL_B + 25 ? { y: py, tt } : null;
	}

	function gkTarget (p) {
		const ownLine = p.team === 0 ? 0 : FW;
		if (cornerPlan && cornerPlan.keeperUp === p) { const c = cornerTarget(p); if (c) { return c; } }   // up for a last-minute corner (28)
		// A cross coming down in front of his goal: his call (30a), before it could be read as a shot.
		const cc = crossLive() && rel(p.team, ball.landX) > 8 ? gkCrossCall(p) : null;
		if (cc) { return cc; }
		// A shot on its way: go to where it will cross the line (better keepers read it earlier).
		const sh = shotAt(p);
		if (sh && sh.near) {
			// Lifted over the wall: across to where it will pass him, and up for it at the height it comes in at, timed
			// so that he is at full stretch as it gets there.
			const n = sh.near, cy = clamp(n.y, GOAL_T - 10, GOAL_B + 10);
			if (!(p.dive > 0) && !(p.diveCd > 0) && n.tt < 22 && (Math.abs(cy - p.y) > 15 || n.z > 30)) {
				const lat = (cy - p.y) * Math.cos(p.dir) - (n.x - p.x) * Math.sin(p.dir);
				p.dive = DIVE_T; p.diveSide = lat > 0 ? -1 : 1; p.diveCd = 70; p.diveHit = 0; p.diveL = lat; p.diveH = n.z; p.diveX = n.x; p.diveY = cy; p.diveK = diveSure(p);
			}
			return [ p.x, cy ];
		}
		if (sh) {
			// Cut across the ball's path: the nearest point on it between here and the line.
			const vx = ball.vx, vy = ball.vy, v2 = vx * vx + vy * vy || 1;
			const tt = clamp(((p.x - ball.x) * vx + (p.y - ball.y) * vy) / v2, 2, sh.tt);
			const cx = ball.x + vx * tt, cy = clamp(ball.y + vy * tt, GOAL_T - 10, GOAL_B + 10);
			if (!(p.dive > 0) && !(p.diveCd > 0) && sh.tt < 26 && Math.abs(cy - p.y) > 15 && Math.hypot(vx, vy) > 8) {
				const lat = (cy - p.y) * Math.cos(p.dir) - (cx - p.x) * Math.sin(p.dir);
				p.dive = DIVE_T; p.diveSide = lat > 0 ? -1 : 1; p.diveCd = 70; p.diveHit = 0; p.diveL = lat; p.diveH = Math.max(0, (ball.z || 0) + (ball.vz || 0) * tt - 0.5 * GRAV * tt * tt); p.diveX = cx; p.diveY = cy; p.diveK = diveSure(p);
			}
			return [ cx, cy ];
		}
		// A ball dropping into his area: come and claim it if he can get there first, else stay on his line (30a).
		const cl = gkCrossCall(p);
		if (cl) { return cl; }
		// Manual sweeper-keeper rush: hold G while defending to charge out and narrow the angle in 1v1s.
		if (p.team === 0 && keys.has("KeyG") && state === "play" && !setPiece && (!ball.owner || ball.owner.team === 1) && rel(0, ball.x) < FW * 0.42) {
			return [ clamp(ball.x, 14, FW * 0.44), clamp(ball.y, 40, FH - 40) ];
		}
		const loose = !ball.owner;
		const r = rel(p.team, ball.x);
		const sweeperK = tr(p, "sweeper");
		// Behind a high line he covers the space in behind: the higher the line, the further he comes for a ball over it.
		const shp = !setPiece && !(ball.owner ? ball.owner.team === p.team : possTeam === p.team) ? teamShapeInfo(p.team) : null;
		const high = shp && rel(p.team, ball.x) > FW * 0.5 ? Math.max(0, shp.defX - FW * 0.22) : 0;   // (only while the ball is in their half: nobody can shoot over him from there)
		if (loose && r < (sweeperK ? 270 : 150) * GH + high * 0.6 && Math.abs(ball.y - FH / 2) < (sweeperK ? 260 : 170) * GH + high * 0.3) {
			const mates = team(p.team);
			const nearest = mates.reduce((a, b) => (dist(a, ball) < dist(b, ball) ? a : b));
			if (nearest === p) { return [ ball.x, ball.y ]; }
		}
		// A ball played through toward his goal along the grass: off his line for it if he will get there clearly
		// before any of them, and before his own defenders (he does not take it off a man who has it covered).
		if (loose && (ball.z || 0) < 10 && (p.team === 0 ? ball.vx < -1.5 : ball.vx > 1.5) && !(p.kickCd > 0)) {
			const tk = timeToBall(p) * (sweeperK ? 0.85 : 1), [ ix, iy ] = interceptPoint(p);
			if (rel(p.team, ix) < (sweeperK ? 330 : 240) * GH + high * 0.6 && Math.abs(iy - FH / 2) < (sweeperK ? 280 : 200) * GH) {
				const them = Math.min(...outfield(1 - p.team).map(timeToBall)), ours = Math.min(...outfield(p.team).map(timeToBall));
				if (tk + 10 < them && tk < ours + 4) { p.gkOut = frame; return [ ix, iy ]; }
			}
		}
		// An attacker running at goal: come off the line along the line to the ball and narrow the
		// angle, further the closer he gets; one on one with nobody between, rush out to smother it.
		const carrier = ball.owner && ball.owner.team !== p.team ? ball.owner : null;
		if (carrier && !setPiece) {
			const gxl = p.team === 0 ? 0 : FW, db = Math.hypot(ball.x - gxl, ball.y - FH / 2) || 1, R = 420 * Math.sqrt(S);
			// He sets as the man shoots: on his spot already, he stops moving and plants (a keeper still moving as it
			// is struck cannot push off either way).
			if (carrier.windUp > 0 && carrier.windSnap && carrier.windSnap.shot && db < R && !(p.dive > 0)) { p.vx *= 0.55; p.vy *= 0.55; return [ p.x, p.y ]; }
			if (db < R) {
				const between = players.some(q => q.team === p.team && q.role !== "gk" && rel(p.team, q.x) < rel(p.team, carrier.x) - 8 && Math.abs(q.y - carrier.y) < 70 * Math.sqrt(S));
				const rush = !between && db < (sweeperK ? 310 : 240) * Math.sqrt(S) && Math.abs(ball.y - FH / 2) < FMT.goal / 2 + FMT.box * (sweeperK ? 0.9 : 0.6);
				const out = rush ? Math.min(db * 0.6, (sweeperK ? 170 : 120) * GH) : 22 + clamp((R - db) * 0.1, 0, 40 * GH);
				// On the angle: on the line that splits the angle between the posts as the man on the ball sees them
				// (it meets the goal line nearer the near post, the more so the wider he is), not the line to the middle.
				const dT = Math.hypot(gxl - ball.x, GOAL_T - ball.y), dB = Math.hypot(gxl - ball.x, GOAL_B - ball.y), ay = GOAL_T + FMT.goal * dT / (dT + dB);
				const ax = ball.x - gxl, ayy = ball.y - ay, al = Math.hypot(ax, ayy) || 1;
				const sx = gxl + ax / al * out, sy = ay + ayy / al * out;
				// (on his spot he stays put rather than chase every small step the man takes: set, not shuffling)
				if (!rush && Math.hypot(p.x - sx, p.y - sy) < 9) { return [ p.x, p.y ]; }
				return [ sx, sy ];
			}
		}
		// All-out attack, or a sweeper keeper with his side on the ball: he stands well off his line.
		const sweep = high > 0 ? Math.min(high * 0.4, 90 * S) + (sweeperK ? 20 * S : 0) : mentality[p.team] >= 2 ? 70 * S : sweeperK && (ball.owner ? ball.owner.team === p.team : possTeam === p.team) ? 85 * S : sweeperK ? 30 * S : 0;
		const x = p.team === 0 ? ownLine + 22 + sweep : ownLine - 22 - sweep;
		const y = FH / 2 + clamp((ball.y - FH / 2) * 0.45, -54 * GH, 54 * GH);
		return [ x, y ];
	}

	// Who chases a loose ball: the player who can get there first, allowing for where it
	// is rolling (a passer who just hit it is not the one to run after it).
	function chaserFor (t) {
		let best = null, bd = Infinity;
		const spot = ball.z > 0 ? { x: ball.landX, y: ball.landY } : null;
		for (const p of outfield(t)) {
			const d = (spot ? dist(p, spot) / (BASE_SPD * 1.35) : timeToBall(p) + (p.kickCd > 0 ? 30 : 0)) * stepOut(p, t);
			if (d < bd) { bd = d; best = p; }
		}
		return best;
	}

	// When the computer plays your side's pass (autopilot, a test harness), the ball is handed on the way
	// your own passes are: the man it is meant for runs onto it and control goes with it. Without this
	// nobody of yours went to meet the pass (the passer chased his own ball) and it was not counted.
	/* Wind-up hook for the drawing. A computer keeper, or a computer taker over a free kick, penalty,
	   throw-in or corner, holds the ball for a set count of frames before he lets it go; over the last
	   PREP_N of them he is marked as winding up, so the figure can draw the arm back or the leg back
	   before the release. Purely a marker: the release frame and the choice of pass are unchanged.
	     p.prepKind  "keeper-short" (a roll or throw to a man nearby), "keeper-long" (a punt or lofted throw),
	                 "throw-in", "corner", "free-kick" or "penalty"; null when he is not winding up
	     p.prepT     frames left before the ball goes (PREP_N .. 1); 0 on the frame of release
	     p.prepN     PREP_N, so progress = 1 - p.prepT / p.prepN
	     p.prepF     the frame it was last set (stale after a frame: the move was cut short) */
	const PREP_N = 8;
	function prepRelease (p, left, kind) {
		if (left > PREP_N) { return; }
		p.prepKind = typeof kind === "function" ? kind() : kind; p.prepT = left; p.prepN = PREP_N; p.prepF = frame;
	}
	const prepDone = p => { p.prepKind = null; p.prepT = 0; };
	// Which way the keeper will play it (see gkDistribute): short to an open man, else long.
	const gkPrepKind = p => {
		if (p.gkPlan) { return p.gkPlan.kind === "roll" || p.gkPlan.kind === "throw" || p.gkPlan.kind === "short" ? "keeper-short" : "keeper-long"; }
		const m = outfield(p.team).filter(q => dist(q, p) > 90 && !(offsideOn() && isOffside(q, offsideLine(p.team)))).sort((a, b) => openness(b) - openness(a))[0];
		return m && openness(m) > 45 ? "keeper-short" : "keeper-long";
	};
	// The computer's through ball. A burst runner is the first look; a forward level with the line the
	// second. The passer judges the runner onside to within his eye (a weaker passer misreads the line
	// by more, and so plays men offside), leads him into the space behind and weights it to meet him.
	// How far beyond the line a passer will still pick a man out, misjudging it: by more the weaker his passing.
	const lineEye = p => Math.max(8, 40 - (A(p, "pas") - 60) * 0.9) * Math.random() * Math.random();
	function throughBall (p) {
		const t = p.team, pas = A(p, "pas"), line = offsideLine(t), eye = (tr(p, "playmaker") ? 0.25 : 0) + (pas - 65) * 0.012;
		const base = { possession: 0.13, balanced: 0.2, direct: 0.27, counter: 0.32 }[style[t]] + 0.08 * edge(t);
		// A runner who has just gone is the cue: he looks for him at once (and is a beat late, or early, by his eye).
		const fresh = outfield(t).some(m => m.run && m.run.burst && frame - m.run.burst < 16);
		if (openness(p) < 40 * Math.sqrt(S) || Math.random() > clamp(((fresh ? 0.3 : base * 0.5) + eye * 0.5) * (1 + 0.5 * flairOf(p)), 0.04, 0.7)) { return false; }   // (a flair player looks for it more, a careful one less)
		let best = null, bs = 0;
		// How far beyond the line he will still play it: his eye for the line, and the beat he takes to
		// release it while the runner keeps going (a weaker passer is later, and misjudges by more).
		const misread = Math.max(8, 46 - (pas - 60) * 1.2) * Math.random();
		for (const m of outfield(t)) {
			if (m === p || m.role === "gk") { continue; }
			const lag = clamp(8 + (80 - pas) * 0.8, 4, 22) * Math.random(), off = rel(t, m.x) - line - Math.max(0, (t === 0 ? m.vx : -m.vx)) * lag, burst = m.run && m.run.burst && frame - m.run.burst < 60;
			if (off > misread || (!burst && !(m.role === "fwd" || tr(m, "pace"))) || (!burst && line - rel(t, m.x) > 90)) { continue; }
			if (rel(t, m.x) < rel(t, p.x) + 40 || dist(p, m) > 560 * Math.sqrt(S)) { continue; }
			if (openness(m) < 45 * Math.sqrt(S)) { continue; }
			const s = (burst ? 1.2 : 0.4) + openness(m) / 150 + Math.hypot(m.vx, m.vy) / 6 - 0.6 * laneRisk(p, m, 1 - t);
			if (s > bs) { bs = s; best = m; }
		}
		if (!best) { return false; }
		// Into his path: where he will be in a second, at least a few strides beyond the line.
		const m = best, ahead = clamp(dist(p, m) / 9, 18, 45);
		let lx = m.x + m.vx * ahead, ly = m.y + m.vy * ahead;
		const lr = Math.max(rel(t, lx), line + 45 * S);
		lx = t === 0 ? lr : FW - lr;
		if (m.run && m.run.burst) { ly += (m.run.y - ly) * 0.3; }
		lx = clamp(lx, 40, FW - 40); ly = clamp(ly, 40, FH - 40);
		if (laneBlockers(p, { x: lx, y: ly }, 1 - t) > (eye > 0.2 ? 1 : 0)) { return false; }
		const err = (12 + aiPassErr(p) * 0.6 + 45 * edge(1 - t)) * (1 + tiredness(p)), d = Math.hypot(lx - ball.x, ly - ball.y);
		notePass(p);
		tally.thru = (tally.thru || 0) + 1; if (isOffside(m, line)) { tally.thruOff = (tally.thruOff || 0) + 1; }
		kick(p, lx + gauss() * err * 0.5, ly + gauss() * err * 0.5, clamp((d / 55 + 2) * cond.passComp, 6, 16)); aiHandOff(p, m, 130);
		return true;
	}
	// Open grass in front of the man on the ball: no opponent level with him or ahead, within reach.
	function roomAhead (p) {
		const fwd = attackX(p.team) === FW ? 1 : -1, reach = 150 * Math.sqrt(S);
		return !players.some(q => q.team !== p.team && (q.x - p.x) * fwd > -10 && dist(q, p) < reach);
	}
	// How likely a ball from a to b is cut out, 0 (clear) to about 1 or more: each opponent near the line of it,
	// graded by how close he is to it and how long the ball takes to reach the point he would meet it (the
	// further along, the more ground he can make up). lofted: a ball in the air is over the men near the passer.
	function laneRisk (a, b, side, lofted = false) {
		const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2);
		let r = 0;
		for (const q of team(side)) {
			if (q.role === "gk" && !lofted) { continue; }
			const t = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / L2, 0, 1), along = t * L;
			if (along < 8 || (lofted && t < 0.75)) { continue; }   // (a lofted ball can only be met near where it comes down)
			const off = Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y), reach = 14 + 0.16 * along;
			r += clamp(1 - (off - 6) / reach, 0, 1);
		}
		return r;
	}
	// A switch of play: a lofted ball to a man well across on the far side with grass round him. Returns
	// [ man, score ] (the same scale as the lay-off's) or null.
	function switchTarget (p) {
		let best = null, bs = -Infinity;
		for (const m of outfield(p.team)) {
			if (m === p || Math.abs(m.y - p.y) < FH * 0.38 || dist(p, m) > 560 * Math.sqrt(S) || openness(m) < 90) { continue; }
			if (offsideOn() && isOffside(m, offsideLine(p.team))) { continue; }
			const adv = (rel(p.team, m.x) - rel(p.team, p.x)) / 300;
			if (adv < -0.4) { continue; }
			const s = 0.6 * adv + Math.min(openness(m), 220 * Math.sqrt(S)) / 110 - laneRisk(p, m, 1 - p.team, true) * 0.9 - dist(p, m) / 900 - 0.25;   // (in the air for longer: a little less sure than a ball along the grass)
			if (s > bs) { bs = s; best = m; }
		}
		return best ? [ best, bs ] : null;
	}
	// The teammate to lay it off to, or null. In the last third with no one on him, it goes sideways or
	// forward, never back: a man running at the box does not turn round.
	function layOffTarget (p, pressure, noBack) {
		const late = noBack || (!pressure && rel(p.team, p.x) > FW * 0.66), sm = scoreMode(p.team);   // (sm: playing to the score late on, 25)
		let best = null, bs = -Infinity;
		for (const m of outfield(p.team)) {
			if (m === p || (late && rel(p.team, m.x) - rel(p.team, p.x) < -40 * Math.sqrt(S))) { continue; }
			const d = dist(p, m);
			if (d < 70 || d > (tr(p, "playmaker") ? 620 : 460) * Math.sqrt(S)) { continue; }
			const adv = (rel(p.team, m.x) - rel(p.team, p.x)) / 300 * (style[p.team] === "possession" ? 0.5 : style[p.team] === "balanced" ? 1 : 1.6);
			// Free is free: past a few yards of room, more room counts for nothing, so a man ten yards free behind
			// him no longer beats one with room ahead. A man with a defender in the lane is a worse ball.
			// (the risk of it being cut out, graded: a man near the lane with time to close it counts nearly as one in it)
			// (a flair player rates the forward ball higher and its risk lower; a careful one the other way)
			const fl = flairOf(p), runBonus = (m.oneTwo > frame ? 0.45 : m.run ? 0.32 : 0);
			const s = adv * (1 + 0.25 * fl) * (1 - 0.35 * sm.hold + 0.4 * sm.chase) + runBonus + Math.min(openness(m), 160 * Math.sqrt(S)) / 120 - laneRisk(p, m, 1 - p.team) * (adv > 0 ? 1.2 : 0.7) * (1 - 0.3 * fl) * (1 + 0.8 * sm.hold) - d / (style[p.team] === "possession" ? 400 : 800);
			if (offsideOn() && isOffside(m, offsideLine(p.team) + lineEye(p))) { continue; }   // (judged by his eye for the line)
			// (A man ahead needs a little more room than one behind: a ball forward to a man with a defender
			// on his back is the one that gets cut out.)
			if (openness(m) > (adv > 0 ? 80 * Math.sqrt(S) : 40) && s > bs) { bs = s; best = m; }
		}
		layOffTarget.score = bs;
		return best && (pressure || bs > (style[p.team] === "possession" ? 0.5 : 0.9) - 0.2 * sm.hold) ? best : null;
	}
	// Playing to the score at a restart, the last quarter-hour: the computer's side, ahead, takes its time over a
	// free kick, a throw or a goal kick (one to three seconds more, fixed per restart); behind, it hurries them.
	// Returns how many frames to add (negative: fewer).
	const LONG_THROW = 0.35;   // how often a throw level with their box goes long into it (see the computer's throw)
	function restartPace (p, base) {
		if (p.team !== 1 || minuteNow() < 76 || score[1] === score[0]) { return 0; }   // (from the 76th minute: the last quarter-hour, scoreMode)
		if (score[1] < score[0]) { return -Math.round(base * 0.45); }
		if (p.wasteFor !== setPiece) { p.wasteFor = setPiece; p.wasteH = 60 + Math.floor(Math.random() * 120); }
		return p.wasteH;
	}
	// How much of the goal mouth he can see: the angle between the posts from where he stands (radians).
	function goalView (p, gx) {
		const a = Math.atan2(GOAL_T - p.y, gx - p.x) - Math.atan2(GOAL_B - p.y, gx - p.x);
		return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
	}
	// Which corner to go for: the side of the goal the keeper is not covering, judged as the shooter sees it
	// (the angle between the keeper and each post). Too close to call: the far post. 1 is the GOAL_B side.
	function shotSide (p, gx, k) {
		const far = p.y < FH / 2 ? 1 : -1;
		if (!k) { return Math.random() < 0.65 ? far : -far; }
		const ak = Math.atan2(k.y - p.y, k.x - p.x), gap = y => { const a = Math.atan2(y - p.y, gx - p.x) - ak; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
		const gT = gap(GOAL_T), gB = gap(GOAL_B);
		return gB > gT * 1.15 ? 1 : gT > gB * 1.15 ? -1 : (Math.abs(p.y - FH / 2) > 20 ? far : (Math.random() < 0.5 ? 1 : -1));
	}
	// A team-mate clearly better placed to score, or null: free, onside, a ball to him that will not be cut
	// out, and a much better sight of goal than the man on the ball (any decent sight, from a hopeless angle).
	function squareTo (p, gx, view, dg, hopeless) {
		const range = Math.sqrt(S), goal = { x: gx, y: FH / 2 };
		let best = null, bs = -Infinity;
		for (const m of outfield(p.team)) {
			if (m === p) { continue; }
			const d = dist(p, m), md = dist(m, goal);
			if (d < 40 || d > 320 * range || md > 260 * range || openness(m) < 40 * range) { continue; }
			if (offsideOn() && isOffside(m, offsideLine(p.team) + lineEye(p))) { continue; }
			const mv = goalView(m, gx), risk = laneRisk(p, m, 1 - p.team);
			if (risk > (hopeless ? 0.7 : 0.5)) { continue; }
			if (!hopeless && !(mv > view * 1.5 + 0.05 && md < dg * 0.8)) { continue; }
			if (hopeless && mv < Math.max(0.2, view * 1.5)) { continue; }
			const s = mv - risk * 0.4 - md / (900 * range);
			if (s > bs) { bs = s; best = m; }
		}
		// (a selfish finisher squares it less when he has a sight of goal; a playmaker more)
		if (best && !hopeless && Math.random() > (tr(p, "poacher") ? 0.35 : tr(p, "playmaker") ? 0.9 : 0.7)) { return null; }
		return best;
	}
	// How much a shot from out here is worth taking, 0..1 (1: as before; it scales his chance of shooting). Closed down from
	// distance he would only snatch at it (shotStray), and with two of theirs in the way of it (between him and the goal,
	// inside the angle of the posts) it would be blocked: he more often moves it on instead, a fine shooter less so.
	function shotWorth (p, gx, dg) {
		const range = Math.sqrt(S);
		let w = 1;
		if (dg > 270 * range && openness(p) < 70) { w *= A(p, "sho") > 78 ? 0.8 : 0.6; }
		const bl = shotBlockers(p, gx);
		if (bl >= 2) { w *= 0.6; }
		return w;
	}
	// Their outfield men between him and the goal, inside the angle of the posts (a stride's leeway either side).
	function shotBlockers (p, gx) {
		const dx = gx - p.x, dy = FH / 2 - p.y, L = Math.hypot(dx, dy) || 1;
		let n = 0;
		for (const q of players) {
			if (q.team === p.team || q.role === "gk") { continue; }
			const t = ((q.x - p.x) * dx + (q.y - p.y) * dy) / L;
			if (t < 8 || t > L) { continue; }
			if (Math.abs(((q.x - p.x) * dy - (q.y - p.y) * dx) / L) < 12 + FMT.goal / 2 * t / L) { n++; }
		}
		return n;
	}
	function aiHandOff (p, m, t) { if (m && m !== p) { ball.intended = m; } if (p.team === 0 && m && m !== p) { handOff(m, t); } }
	function aiOwnerAct (p) {
		const cfg = DIFF.normal;   // (how sharp each man is comes from his ratings now, for either side)
		if (setPiece && (setPiece.kind === "free" || setPiece.kind === "pen") && setPiece.taker === p) {
			// The computer's free kick: a moment over the ball, then a shot if it's close, else find a man.
			const H = setPiece.kind === "pen" ? 60 : 40 + restartPace(p, 40);
			if (++p.hold < H) { prepRelease(p, H - p.hold, setPiece.kind === "pen" ? "penalty" : "free-kick"); return null; }
			prepDone(p);
			if (setPiece.kind === "pen") { takePenalty(p); return null; }
			const ind = setPiece.indirect, lay = setPiece.layoff && players.includes(setPiece.layoff.p) ? setPiece.layoff.p : null;
			setPiece = null;
			const g = { x: attackX(p.team), y: FH / 2 };
			if (lay && (ind || Math.random() < 0.2)) { passTo(p, lay); aiHandOff(p, lay, 110); return null; }
			if (!ind && dist(p, g) < 250 * Math.sqrt(S) && Math.random() < 0.7) {
				if (Math.random() < 0.55) { liftShot(p); return null; }
				shootAt(p, 0.75 + Math.random() * 0.25, FH / 2 + (Math.random() * 2 - 1) * FMT.goal * 0.48);
				ooh();
				return null;
			}
			const mates = outfield(p.team).filter(m => m !== p && dist(m, p) < 420 * Math.sqrt(S));
			const m = mates.sort((a, b) => openness(b) - openness(a))[0];
			if (m) { passTo(p, m); aiHandOff(p, m, 110); } else { kick(p, g.x, g.y, 12); }
			return null;
		}
		if (setPiece && setPiece.kind === "throw" && setPiece.taker === p) {
			// The computer's throw: find an open teammate within range.
			const TH = 25 + restartPace(p, 25);
			if (++p.hold < TH) { prepRelease(p, TH - p.hold, "throw-in"); return null; }
			prepDone(p);
			// Level with the box or past it, a long throw into it now and then (no offside from a throw), to the best in
			// the air of the men there; more often chasing a game late on (scoreMode).
			if (rel(p.team, p.x) > FW * 0.76) {
				const box = outfield(p.team).filter(m => m !== p && inAttackBox(m) && dist(m, p) < 320 * Math.sqrt(S));
				if (box.length && Math.random() < LONG_THROW + 0.3 * scoreMode(p.team).chase) {
					const airS = m => phyD(m) * 10 + (tr(m, "target") ? 20 : 0) + openness(m) * 0.1;
					const m = box.sort((a, b) => airS(b) - airS(a))[0];
					throwIn(p, m, true); aiHandOff(p, m, 140); tally.longThrows = (tally.longThrows || 0) + 1;
					return null;
				}
			}
			const mates = outfield(p.team).filter(m => m !== p && dist(m, p) < 330 * Math.sqrt(S));
			const m = mates.sort((a, b) => (openness(b) - dist(b, p) * 0.2) - (openness(a) - dist(a, p) * 0.2))[0];
			throwIn(p, m || null, m ? dist(m, p) > 190 * Math.sqrt(S) : false); aiHandOff(p, m, 140);
			return null;
		}
		if (setPiece && setPiece.kind === "corner" && setPiece.taker === p) {
			// The computer's corner: a moment to set, then the runners set off just before he strikes
			// it, and a cross to one of them in the box (or, now and then, short to the man by the flag).
			if (++p.hold < 30) { return null; }
			const cp = cornerPlan;
			if (cp && cp.runAt === undefined) { cp.runAt = frame + 22; cp.running = true; }
			if (cp && frame < cp.runAt) { prepRelease(p, cp.runAt - frame, "corner"); return null; }
			prepDone(p);
			if (cp && cp.short && players.includes(cp.short) && Math.random() < 0.6) { cornerShort(p, cp.short); return null; }
			const r = Math.random();
			cornerCross(p, null, r < 0.4 ? "near" : r < 0.75 ? "far" : "spot", Math.random() < 0.6 ? "in" : "out");
			return null;
		}
		if (p.role === "gk") {
			p.hold++;
			// A second or so with the ball, so the team can spread out before he plays it. The computer's
			// keeper wastes time when his side leads in the last quarter-hour: four to ten seconds.
			const wasting = p.team === 1 && score[1] > score[0] && minuteNow() >= 76 && !setPiece;
			if (!p.holdFor) {
				p.gkPlan = gkPlan(p, wasting); p.holdFor = p.gkPlan.H;   // a look, then short or long (30a)
				if (setPiece && setPiece.kind === "goalkick") { p.holdFor = Math.max(30, Math.min(KEEPER_LIMIT - 120, p.holdFor + restartPace(p, p.holdFor))); }   // (a goal kick taken slowly or quickly; never near the eight seconds, which are for the ball in his hands)
			}
			const H = p.holdFor;
			// The Premier League's eight-second rule: the referee counts down the last five out loud
			// (from three seconds in), and a keeper who holds it longer gives away a corner.
			if (p.hold === KEEPER_COUNT_AT) { toast("The referee is counting: the keeper has five seconds", "#f2b52e"); }
			if (p.hold > KEEPER_LIMIT) { prepDone(p); keeperTooLong(p); return null; }
			if (p.hold < H) { prepRelease(p, H - p.hold, () => gkPrepKind(p)); return gkCarry(p); }
			prepDone(p);
			gkDistribute(p);
			return null;
		}
		const goal = { x: attackX(p.team), y: FH / 2 };
		const dg = dist(p, goal);
		// Test harness: a carrier who only ever runs at goal and shoots from close in, to measure how
		// well the other side stops a dribbler.
		if (dribbleTest && p.team === 0 && p.role !== "gk") {
			if (dg < 190 * Math.sqrt(S)) { shootAt(p, 0.85, FH / 2 + (Math.random() * 2 - 1) * FMT.goal * 0.35); return null; }
			return [ goal.x, FH / 2 + (p.y - FH / 2) * 0.7 ];
		}
		// A trick under way (skillMove below): it runs its course before he thinks of anything else.
		const sk = p.skill && frame - p.skill.f <= 1 ? p.skill : null;
		if (sk) { const t = skillStep(p, sk, goal); if (t) { return t; } }
		else if (p.skill) { p.skill = null; }
		if (--p.think <= 0) {
			const sm = scoreMode(p.team);
			p.think = Math.max(2, thinkOf(p) + (p.team === 1 ? lvNow().think : 0) + Math.round(6 * edge(1 - p.team) - 2 * edge(p.team) + 4 * sm.hold - 3 * sm.chase));   // rattled players dither; confident ones play quicker (and keeping a lead late, he takes his time)
			// Wide in the final third: look for an open low cut-back first, otherwise cross into the box (30a).
			if ((crossFrom(p) || (sm.chase > 0 && rel(p.team, p.x) > FW * 0.58 && isWide(p.y, CROSS_WIDE))) && Math.random() < 0.48 + 0.3 * sm.chase - 0.25 * sm.hold) {   // (chasing it late: more crosses, from deeper too)
				const goalX = attackX(p.team), range0 = Math.sqrt(S);
				const cutback = outfield(p.team).filter(m => m !== p && dist(p, m) < 260 * range0 && rel(p.team, m.x) > FW - FMT.box * 1.15 && Math.abs(m.y - FH / 2) < FMT.goal * 0.75 && openness(m) > 55 * range0 && laneRisk(p, m, 1 - p.team) < 0.35 && !(offsideOn() && isOffside(m, offsideLine(p.team) + lineEye(p))))
					.sort((a, b) => (openness(b) - dist(b, goal) * 0.4) - (openness(a) - dist(a, goal) * 0.4))[0];
				if (cutback && Math.random() < 0.55) { passTo(p, cutback); aiHandOff(p, cutback, 100); return null; }
				const box = outfield(p.team).filter(m => m !== p && inAttackBox(m) && !(offsideOn() && isOffside(m, offsideLine(p.team) + lineEye(p))));   // (not a man he can see is offside)
				const aim = crossAim(p);   // at the spot a runner is attacking (30a)
				if (aim) { loftTo(p, aim[0] + (Math.random() * 2 - 1) * (14 + 40 * edge(1 - p.team)), aim[1] + (Math.random() * 2 - 1) * (18 + 40 * edge(1 - p.team)), (Math.random() < 0.5 ? 1 : -1) * (8 + Math.random() * 16) * GH); aiHandOff(p, aim[2], 170); return null; }
				if (box.length) {
					const m = box.sort((a, b) => openness(b) - openness(a))[0];
					const bend = (Math.random() < 0.5 ? 1 : -1) * (8 + Math.random() * 16) * GH;
					loftTo(p, m.x + (goalX === FW ? -8 : 8), m.y + (Math.random() * 2 - 1) * (18 + 40 * edge(1 - p.team)), bend); aiHandOff(p, m, 170);
					return null;
				}
			}
			const range = Math.sqrt(S);
			// Close in: shoot. Further out and crowded: sometimes try one from distance.
			const crowded = openness(p) < 70;
			// Before a shot from outside close range he weighs it (shotWorth): closed down from distance, or two of theirs in
			// the way of it, and he more often passes it on (below) instead.
			const worth = dg < 170 * range ? 1 : shotWorth(p, goal.x, dg);
			const lsK = (1 + 1.2 * sm.chase) * (1 - 0.5 * sm.hold);   // (chasing it late: one from range sooner; keeping a lead: seldom)
			const longShot = ((dg < 400 * range && (crowded || edge(p.team) > 0.5) && Math.random() < (0.18 + 0.1 * edge(p.team)) * lsK) || (dg < 330 * range && !crowded && Math.random() < 0.08 * lsK)) && Math.random() < worth;   // on top, they fancy one from range; given room on the edge of the area, anyone might
			// One on one with the keeper off his line: sometimes dink it over him.
			const keeper = players.find(q => q.team !== p.team && q.role === "gk");
			if (keeper && dg < 330 * range && dg > 110 * range && rel(keeper.team, keeper.x) > 55 * GH && dist(keeper, p) < dg * 0.75 && Math.random() < 0.3) { chipShot(p); return null; }
			if (dg < 170 * range * (1 + 0.15 * sm.chase) || (dg < 270 * range * (1 + 0.15 * sm.chase) && Math.random() < (crowded ? 0.2 : 0.4) * worth * (1 + 0.8 * sm.chase) * (1 - 0.25 * sm.hold)) || longShot) {
				// Before he shoots he looks up: from a hopeless angle, or with a mate clearly better placed (free,
				// nearer, a much wider view of the goal, a clean ball to him), he gives it to him instead. From a
				// hopeless angle with no one on, he does not shoot at all; he plays on (a through ball, a lay-off, or carries it in).
				const view = goalView(p, goal.x), hopeless = view < 0.13 && dg > 70 * range, mate = squareTo(p, goal.x, view, dg, hopeless);
				if (mate) { passTo(p, mate); aiHandOff(p, mate, 100); tally.squares = (tally.squares || 0) + 1; return null; }
				if (hopeless) { tally.noShot = (tally.noShot || 0) + 1; }
				// Better finishers (against the keeper in front of them) are more accurate and hit it harder.
				const fin = (finQ(p) + Math.max(0, 0.75 - staOf(p)) * 0.8) * (tr(p, "poacher") && inAttackBox(p) ? 0.7 : 1);
				// He picks the corner away from the keeper; how close he gets to it is his finishing.
				const side = shotSide(p, goal.x, team(1 - p.team).find(q => q.role === "gk"));
				// A miss is an angle off his line, so the further out he is, the further from his corner it ends up;
				// a man closed down snatches at it (shotStray).
				const aim = FH / 2 + side * FMT.goal * 0.32 + (Math.random() * 2 - 1) * (14 + (60 + 45 * edge(1 - p.team)) * fin * (p.team === 1 ? lvNow().shot : 1)) * GH * shotStray(p, dg);
				// With time and room close in, a finisher passes it into the corner rather than hitting it (22a).
				const calm = dg < 230 * range && openness(p) > 48 && Math.random() < clamp(0.45 + (A(p, "sho") - 66) * 0.012, 0.15, 0.7);
				if (!hopeless) { shootAt(p, clamp(0.55 + Math.random() * 0.45 + (A(p, "sho") - 66) * 0.008, 0.4, 1), aim, { calm }); return null; }
			}
			// A runner bursting in behind (or a forward on the shoulder): slide the through ball into the
			// space beyond the line. How often he sees it, and how well he weights it, is his passing.
			if (offsideOn() && !(sm.hold && Math.random() < 0.5 * sm.hold)) {   // (keeping a lead: the ball in behind seldom, it is the one most often lost)
				const thru = throughBall(p);
				if (thru) { return null; }
			}
			// Now and then a defender or midfielder hits one over the top to a forward.
			const longRate = { possession: 0.015, balanced: 0.05, direct: 0.12, counter: 0.1 }[style[p.team]] * (1 + sm.chase) * (1 - 0.6 * sm.hold);
			if ((p.role === "def" || p.role === "mid") && Math.random() < longRate * (tr(p, "playmaker") ? 1.6 : 1) * (outfield(p.team).some(m => tr(m, "target")) ? 1.4 : 1)) {
				const f = outfield(p.team).filter(m => m.role === "fwd" && rel(p.team, m.x) - rel(p.team, p.x) > 300 && !(offsideOn() && isOffside(m, offsideLine(p.team) + lineEye(p))))
					.sort((a, b) => (openness(b) + (tr(b, "target") ? 70 : 0)) - (openness(a) + (tr(a, "target") ? 70 : 0)))[0];
				if (f) {
					const [ lx, ly ] = leadPoint(p, f);
					const err = (30 + 60 * edge(1 - p.team)) * (style[p.team] === "direct" || style[p.team] === "counter" ? 0.6 : 1);
					loftTo(p, lx + (Math.random() * 2 - 1) * err, ly + (Math.random() * 2 - 1) * err); aiHandOff(p, f, 170);
					return null;
				}
			}
			// A good dribbler is happy with a man close and sometimes takes him on instead of laying it off;
			// a poor one moves it on sooner.
			// (men chasing him from behind, with open grass in front, are not pressure: he runs on. Only one right on his
			// heels, about to take it, makes him move it, and then not backwards into them: clearRun)
			const clearRun = roomAhead(p) && rel(p.team, p.x) > FW * 0.25;
			const dd = driD(p), fl = flairOf(p), pressure = openness(p) < (clearRun ? 20 : 55 - 10 * dd), carry = dd > 0 && rel(p.team, p.x) > FW * 0.3 && Math.random() < 0.2 * dd * (1 + 0.5 * Math.max(0, fl)) * (1 - 0.4 * sm.hold);
			// Possession sides move it on short and often; direct sides look forward. A man with open grass in
			// front of him in their half keeps going until someone comes to him.
			const running = (rel(p.team, p.x) > FW * 0.5 && roomAhead(p)) || (clearRun && openness(p) < 90);
			if (!carry && (pressure || ((!running || sm.hold) && Math.random() < ((style[p.team] === "possession" ? 0.14 : 0.06) * (1 - 0.4 * dd) * (1 - 0.35 * fl) + 0.06 * sm.hold)))) {   // (a careful man moves it on sooner; keeping a lead late, he moves it on short rather than running with it)
				// He weighs his options: the best ball along the grass (progress, the receiver's room, the risk of it
				// being cut out) against a switch to an open man on the far side. The switch has to be clearly
				// better (it is in the air a long time); under pressure, with no short ball on, it is the way out.
				const best = layOffTarget(p, pressure, clearRun), ls = best ? layOffTarget.score : -Infinity, sw = switchTarget(p);
				if (sw && sw[1] > ls + (pressure ? 0.1 : 0.35 - 0.2 * flairOf(p)) + 0.3 * sm.hold && (pressure || sw[1] > 1.0 - 0.25 * flairOf(p))) {   // (a flair player sees the switch sooner)
					const far = sw[0];
					loftTo(p, far.x + (attackX(p.team) === FW ? 30 : -30), far.y); aiHandOff(p, far, 170); tally.switches = (tally.switches || 0) + 1; return null;
				}
				if (best) {
					passTo(p, best); aiHandOff(p, best, 100);
					// Intelligent give-and-go: after a short pass in the attacking half, step forward into space for the return.
					if (p.role !== "def" && rel(p.team, p.x) > FW * 0.45 && dist(p, best) < 240 * Math.sqrt(S) && Math.random() < (style[p.team] === "possession" ? 0.45 : 0.28)) {
						const fwd = p.team === 0 ? 1 : -1;
						p.oneTwo = frame + 85;
						p.oneTwoX = clamp(p.x + fwd * 120 * S, 30, FW - 30);
						p.oneTwoY = clamp(p.y + (p.y > FH / 2 ? -55 : 55) * Math.sqrt(S), 40, FH - 40);
					}
					return null;
				}
			}
		}
		// Dribble toward goal, picking the cleaner side around the nearest defender (never running blindly into the touchline or a second man).
		// A wide man carries it down the line toward the byline; everyone else drifts inside toward goal.
		let ty = isWide(p.y, 0.22) && rel(p.team, p.x) < FW * 0.86 ? p.y : FH / 2 + (p.y - FH / 2) * 0.5;
		const opp = players.filter(q => q.team !== p.team);
		const block = opp.filter(q => dist(q, p) < 78 && (q.x - p.x) * (goal.x - p.x) > 0).sort((a, b) => dist(a, p) - dist(b, p))[0];
		if (block) {
			const step = 110 * (1 + 0.3 * driD(p)), fwd = goal.x > p.x ? 1 : -1;
			const scoreSide = sgn => {
				const ny = clamp(p.y + sgn * step, 36, FH - 36), edgePen = Math.abs(p.y + sgn * step - ny) * 1.4;
				return openness({ x: clamp(p.x + fwd * 65, 24, FW - 24), y: ny, team: p.team }) - edgePen + (Math.sign(p.y - block.y) === sgn ? 18 : 0);
			};
			ty = p.y + (scoreSide(1) >= scoreSide(-1) ? 1 : -1) * step;
		}
		// Squared up to a man: a flair player, a good dribbler most of all, tries a trick on him (skillMove).
		if (block && !(p.skillCd > 0) && Math.random() < 0.012 * clamp(0.25 + 1.2 * flairOf(p), 0, 1.2) * (0.6 + driD(p)) * (1 - scoreMode(p.team).hold)) { const t = skillMove(p, block, goal); if (t) { return t; } }
		if (p.skillCd > 0) { p.skillCd--; }
		return [ goal.x, clamp(ty, 30, FH - 30) ];
	}
	// Tricks on the ball, for a computer dribbler with a man in front of him: a step-over (a leg round the ball one
	// way, away the other), a body feint (the shoulder dropped one way, away the other) or a drag-back (the sole
	// rolls it back, and he turns off at an angle). Halfway through, the man is sold or not: his dribbling against the
	// defender's reading of it; sold, he drifts the wrong way for a moment (p.sold, 27). p.skill: { kind, t, n, side,
	// q, f } (side: the way he goes, +1 or -1 in y; f: the frame it was last run, so a lost ball ends it), drawn in 41.
	const SKILL_N = { stepover: 34, feint: 24, drag: 36 };
	function skillMove (p, q, goal, force) {
		const r = Math.random(), kind = force || (r < 0.45 ? "stepover" : r < 0.8 ? "feint" : "drag");
		const side = Math.abs(p.y - FH / 2) > FH * 0.38 ? (p.y > FH / 2 ? -1 : 1) : (p.y > q.y ? 1 : -1);   // (by the touchline, always back infield)
		p.skill = { kind, t: 0, n: SKILL_N[kind], side, q, f: frame, done: false, dir0: p.dir };
		p.skillCd = 200 + Math.floor(Math.random() * 160);
		tally.skills = (tally.skills || 0) + 1;
		return skillStep(p, p.skill, goal);
	}
	function skillStep (p, sk, goal) {
		sk.f = frame; sk.t++;
		const fwd = goal.x > p.x ? 1 : -1, u = sk.t / sk.n;
		if (u >= 1) { p.skill = null; return null; }
		if (!sk.done && u >= 0.5) {
			sk.done = true;
			const q = sk.q, on = q && !steered(q) && dist(q, p) < 80 && !(q.fall > 0) && !(q.slideAI > 0);
			const beat = clamp(0.33 + 0.35 * driD(p) + 0.1 * flairOf(p) - 0.25 * (defMul(q) - 1) - (sk.kind === "drag" ? 0.08 : 0), 0.15, 0.75);
			if (on && Math.random() < beat) { q.sold = 10 + Math.round(6 * Math.max(0, driD(p))); q.soldX = 0; q.soldY = -sk.side * 0.7; tally.skillsWon = (tally.skillsWon || 0) + 1; }
		}
		// First half: slowing, and the shape of the trick (a drag-back stops and rolls it back); second half: away.
		if (u < 0.5) { return sk.kind === "drag" ? [ p.x - fwd * 30, p.y ] : [ p.x + fwd * 30, p.y - sk.side * 12 ]; }
		return sk.kind === "drag" ? [ p.x + fwd * 20, p.y + sk.side * 120 ] : [ p.x + fwd * 60, p.y + sk.side * 90 ];
	}


	// The eight-second rule (above): over eight seconds in the keeper's hands, a corner to the other side.
	const KEEPER_COUNT_AT = 180, KEEPER_LIMIT = 480;   // frames: three seconds in, eight seconds
	function keeperTooLong (k) {
		const att = 1 - k.team, leftEnd = attackX(k.team) === FW;   // the corner is at the keeper's own end
		ball.owner = null; k.hold = 0; k.holdFor = 0; lastTouch = k.team;
		logEvent(k.team, "eight", `${k.name || "The keeper"} held it over eight seconds: corner`);
		toast("Over eight seconds: corner", "#f2b52e");
		awardCorner(att, leftEnd, k.y < FH / 2);
	}
	// Test hooks: the counter-press clock and how a shot from out there is weighed.
	queueMicrotask(() => { if (window.__ff) { Object.assign(window.__ff, { wonAt, counterPress, shotWorth, shotBlockers }); } });
