	/* ---------- defending together ----------
	   Without the ball a side defends as a unit, worked out once a frame for each side (defendPlan):
	   - The back line holds one depth (the team shape's) and moves as one. A defender picks up the man in his
	     channel by shading across to him, not by following him: out of the line he would play everyone onside
	     or leave a hole. Only with the ball at the edge of the box does marking turn tight and man for man.
	   - When a defender has gone out to the ball, the ones beside him squeeze across to cover the gap, the
	     nearest a stride deeper; with the ball wide the far full-back is tucked in already (the shape's shift).
	   - Marking by job: centre-backs take the men in the middle, full-backs the wide men, midfielders the
	     runners from deep; a midfielder passes his man on at the back line rather than dropping into it.
	     At a cross the marker is goal-side and a little ball-side of his man, watching the ball.
	   - The holding midfielders stand in the lane from the ball to their striker.
	   - On a press (a high press, or a pressing trigger for a mid block) the men nearest the carrier's short
	     passes step onto those lanes while the nearest goes to the ball. */
	function defendPlan (t, busy, o, presser) {
		const plan = { mark: new Map(), spot: new Map(), kind: new Map(), danger: false, L: 0 };
		const sh = teamShapeInfo(t), u = Math.sqrt(S), bx = rel(t, ball.x);
		const danger = plan.danger = bx < FMT.box + 100 * S;
		const abs = r => (t === 0 ? r : FW - r);
		// One of the back line out on the man with the ball: the rest come up behind him (six metres or so off),
		// rather than leave him out there on his own with the line a long way back.
		let up = 0;
		if (o && !danger && presser && presser.role === "def" && dist(presser, o) < 150 * u) { up = clamp(rel(t, presser.x) - 75 * u - sh.defX, 0, Math.max(0, bx - 45 * S - sh.defX)); }
		const L = plan.L = sh.defX + up;
		const all = outfield(t), mine = all.filter(p => !busy.has(p)), slot = new Map();
		for (const p of all) { const s = slotTarget(p); if (up && p.role === "def") { s[0] = abs(rel(t, s[0]) + up); } slot.set(p, s); }
		const slotY = p => slot.get(p)[1];
		const them = outfield(1 - t);
		// Who needs a man: their players in our part of the pitch, the deepest first.
		const threats = them.filter(q => q !== o && rel(t, q.x) < FW * (0.45 - (t === 0 ? 0.07 * Math.max(0, mentality[0]) : 0))).sort((a, b) => rel(t, a.x) - rel(t, b.x));
		const free = new Set(mine);
		// The lane to their striker comes first for one man: the midfielder screening it (the anchor) keeps out of the
		// marking when there is a striker to screen (the others pick the men up). The most advanced striker first: his
		// is the lane that matters most.
		// (With their pass on its way the lane runs from the man it is for: the screen is in it as he takes the ball,
		// rather than every pass sending the screen back to his slot and the next one starting him off again.)
		const so = o || defendTarget(t), sbx = so ? rel(t, so.x) : bx;
		const strikers = them.filter(q => q.role === "fwd" && q !== so && rel(t, q.x) < sbx - 90 * u).sort((a, b) => rel(t, a.x) - rel(t, b.x));
		const holders = mine.filter(p => p.role === "mid" && !p.cam && !isWide(p.by, 0.2)).sort((a, b) => rel(t, a.bx) - rel(t, b.bx));
		// Where a man screening the lane from the ball to striker q stands: the point of the lane nearest to him (he
		// steps across into it, not back to a set depth while the lane moves on), between five metres off the ball and
		// a few short of the striker, and no further across than reach from his slot.
		const laneSpot = (p, q, reach) => {
			const sy = slotY(p), lx = q.x - so.x, ly = q.y - so.y, ld = Math.hypot(lx, ly) || 1;
			const along = clamp(((p.x - so.x) * lx + (p.y - so.y) * ly) / ld, Math.min(80 * u, ld * 0.4), Math.max(ld * 0.4, ld - 55 * u));
			return [ so.x + lx / ld * along, clamp(so.y + ly / ld * along, sy - reach * u, sy + reach * u) ];
		};
		// The screen goes on whenever a striker stands well in front of the ball. It is a holding midfielder's job,
		// the one best placed for it; when both have gone to the ball (to press it, or to cover the man pressing), the
		// next free midfielder takes it over, the one who has it keeping it while he is about as well placed.
		const screening = !!so && !danger && strikers.length > 0;
		let anchor = null;
		if (screening) {
			// (He stays on the striker he has unless another is clearly further forward: a screen swapping lanes, or men,
			// every few strides is in no lane at all.)
			const had = mine.find(p => p.job === "screen" && strikers.includes(p.scrQ));
			if (had && rel(t, had.scrQ.x) < rel(t, strikers[0].x) + 40 * u) { strikers.splice(strikers.indexOf(had.scrQ), 1); strikers.unshift(had.scrQ); }
			const scost = p => { const [ x, y ] = laneSpot(p, strikers[0], 1e4); return Math.hypot(p.x - x, p.y - y) + (holders.includes(p) ? 0 : p.cam ? 90 * u : 50 * u) - (p === had ? 130 * u : 0); };
			anchor = mine.filter(p => p.role === "mid").sort((a, b) => scost(a) - scost(b))[0] || null;
			if (anchor) { anchor.scrQ = strikers[0]; }
		}
		for (const q of threats) {
			const lineZone = rel(t, q.x) < L + 90 * u, wide = isWide(q.y, 0.3);
			let best = null, bc = Infinity;
			for (const p of free) {
				let c;
				if (danger) {
					c = dist(p, q) - (p.role === "def" ? 60 : 0);
					if (p.role === "def") { c -= isWide(p.by, 0.25) === wide ? 40 : 0; }   // full-backs the wide men, centre-backs the middle
					if (q.role === "mid" && p.role === "mid") { c -= 50; }                  // the runner from deep is a midfielder's
					if (p.role === "def" && rel(t, q.x) > L + 50 * u) { c += 90; }             // and so is the man waiting on the edge of the box, in front of the line
				} else if (lineZone) {
					c = p.role === "def" ? Math.abs(slotY(p) - q.y) + dist(p, q) * 0.3 : p === anchor ? Infinity : dist(p, q) + 150 * u;
				} else {
					c = p.role === "def" || p === anchor ? Infinity : dist(p, q) + (p.role === "fwd" ? 80 : 0);
				}
				if (p.markMan === q) { c -= 45 * u; }   // he stays with the man he has
				if (c < bc) { bc = c; best = p; }
			}
			if (best && bc < 520 * u) { plan.mark.set(best, q); free.delete(best); }
		}
		for (const p of all) { p.markMan = plan.mark.get(p) || null; }
		const gxl = t === 0 ? 0 : FW;
		for (const [ p, q ] of plan.mark) {
			const qx = q.x + q.vx * 8, qy = q.y + q.vy * 8, gx = gxl - qx, gy = FH / 2 - qy, gd = Math.hypot(gx, gy) || 1;
			const gap = clamp(40 - (A(p, "def") - 65) * 0.6, 22, 55);   // tight, tighter for good markers
			let x = qx + gx / gd * gap, y = qy + gy / gd * gap;
			if (danger) {
				if (isWide(ball.y, 0.2)) {   // a cross coming: goal-side and ball-side of him, so the ball has to come past the marker
					const cx = ball.x - qx, cy = ball.y - qy, cd = Math.hypot(cx, cy) || 1;
					x = qx + gx / gd * gap * 0.8 + cx / cd * gap * 0.4; y = qy + gy / gd * gap * 0.8 + cy / cd * gap * 0.4;
				}
				plan.kind.set(p, "tight");
			} else if (p.role === "def") {
				// In the line: level with it (half a stride deeper with his man on his shoulder), across towards him.
				const r = rel(t, slot.get(p)[0]) - (Math.abs(rel(t, q.x) - L) < 45 * u ? 12 * u : 0);
				// (A full-back comes inside for his man less far than he goes out: the line keeps its width.)
				const fb = isWide(p.by, 0.25), inner = p.by < FH / 2 ? 1 : -1;
				x = abs(r); y = clamp(y, slotY(p) - (fb && inner < 0 ? 35 : 70) * u, slotY(p) + (fb && inner > 0 ? 35 : 70) * u);
				plan.kind.set(p, "line");
			} else {
				// Goal-side, and shaded a little toward the ball: he stands in the lane a pass to his man would take,
				// so he can step in front of it (stepIn, 27), and still sees both.
				if (o && dist(o, q) > 90 * u) { const cx = o.x - qx, cy = o.y - qy, cd = Math.hypot(cx, cy) || 1; x += cx / cd * gap * 0.35; y += cy / cd * gap * 0.35; }
				if (rel(t, x) < L + 22 * u) { x = abs(L + 22 * u); }   // passed on to the back line
				plan.kind.set(p, "mark");
			}
			plan.spot.set(p, [ x, y ]);
		}
		// The rest of the back line: their slots, squeezing across behind a defender who has gone out to the ball.
		const defs = all.filter(p => p.role === "def"), line = defs.filter(p => !busy.has(p) && plan.kind.get(p) !== "tight");
		const gone = defs.filter(p => !line.includes(p) && (busy.has(p) || Math.hypot(p.x - slot.get(p)[0], p.y - slotY(p)) > 80 * u));
		for (const p of line) {
			if (!plan.spot.has(p)) { plan.spot.set(p, slot.get(p).slice()); plan.kind.set(p, "line"); }
		}
		for (const a of gone) {
			const ya = busy.has(a) ? a.y : slotY(a);
			const by = line.slice().sort((p, q) => Math.abs(slotY(p) - ya) - Math.abs(slotY(q) - ya));
			const sides = [ by.find(p => slotY(p) < ya), by.find(p => slotY(p) >= ya) ].filter(Boolean);
			// The cover man (the nearest of the line to him) is a stride deeper. With his man out on the ball, he tucks in
			// behind him on the ball's line to goal (as far as he can go without leaving his own channel empty), so a
			// carrier who beats the man pressing him meets a second one straight away.
			const onBall = o && !danger && busy.has(a) && dist(a, o) < 150 * u, or = o ? rel(t, o.x) : 0;
			for (const p of sides) {
				const s = plan.spot.get(p);
				if (p === by[0] && onBall && plan.kind.get(p) === "line") {
					s[0] = abs(Math.min(rel(t, s[0]) - 10 * u, or - 70 * u));
					const gy = o.y + (FH / 2 - o.y) * clamp((or - rel(t, s[0])) / (or || 1), 0, 1);
					s[1] = clamp(gy, slotY(p) - 150 * u, slotY(p) + 150 * u);
					plan.kind.set(p, "coverline");
					continue;
				}
				s[1] += (ya - s[1]) * (p === by[0] ? 0.6 : 0.3);
				if (p === by[0] && !danger) { s[0] = abs(rel(t, s[0]) - 10 * u); }   // the cover man, a stride deeper
			}
		}
		// The line moves at one pace: the furthest any of them is from his depth sets it for all.
		plan.lineOff = line.reduce((m, p) => Math.max(m, Math.abs(plan.spot.get(p)[0] - p.x)), 0);
		if (danger) { return plan; }
		// Pressing together: the short passes round the carrier are stepped onto.
		const or = o ? rel(t, o.x) : 0;
		const hunt = !!o && !setPiece && (press[t] === "high" ? or > FW * 0.35 : press[t] === "mid" && pressTrigger(o) && or > FW * 0.4);
		if (hunt) {
			const opts = them.filter(q => q !== o && dist(q, o) < 330 * u && ![ ...plan.mark.values() ].includes(q)).sort((a, b) => dist(a, o) - dist(b, o)).slice(0, press[t] === "high" ? 3 : 2);
			for (const q of opts) {
				const p = [ ...free ].filter(m => m.role !== "def" && m !== anchor && !plan.spot.has(m) && dist(m, q) < 240 * u).sort((a, b) => dist(a, q) - dist(b, q))[0];
				if (!p) { continue; }
				const gx = gxl - q.x, gy = FH / 2 - q.y, gd = Math.hypot(gx, gy) || 1;
				plan.spot.set(p, [ q.x + (o.x - q.x) * 0.3 + gx / gd * 12, q.y + (o.y - q.y) * 0.3 + gy / gd * 12 ]); plan.kind.set(p, "cut");
			}
		}
		// Screening: a holding midfielder stands in the lane from the ball to their striker.
		// The anchor takes the lane to the most advanced striker; a second holding midfielder who is free the next one.
		if (anchor && !plan.spot.has(anchor)) {
			plan.spot.set(anchor, laneSpot(anchor, strikers[0], 1e4)); plan.kind.set(anchor, "screen");
			const p = holders.find(m => m !== anchor && !plan.spot.has(m)), q = strikers[1];
			if (p && q) { plan.spot.set(p, laneSpot(p, q, 120)); plan.kind.set(p, "screen"); }
		}
		return plan;
	}
	// A defender leaves his line for the man on the ball only when it is his to go to: with the ball well in front
	// of the back line (a midfielder's ball), he counts as further from it than he is.
	const stepOut = (p, t) => (p.role === "def" && ball.owner && ball.owner.team !== t && rel(t, ball.x) > teamShapeInfo(t).defX + 200 * Math.sqrt(S) ? 1.6 : 1);
	// And only one defender goes: the second man to the ball is a midfielder if there is one anywhere near.
	const helpOut = (p, t) => (p.role === "def" ? (rel(t, ball.x) < FMT.box + 100 * S ? 1.8 : 50) : 1) * stepOut(p, t);   // (round the box whoever is there helps)
	// (With the cover man picked first, a small side can have only defenders left to help: none goes, the line holds.)
	const mayHelp = (p, t) => p.role !== "def" || rel(t, ball.x) < FMT.box + 100 * S;
	// The man who covers behind the one pressing stands on the carrier's line to his goal, five to twelve metres
	// behind him: at the point of that stretch nearest to where he is (a man coming across from the side gets in
	// line sooner than one sent to a fixed spot behind the ball, which moved on as he ran to it).
	function coverSpot (q, t, p) {
		const u = Math.sqrt(S), gx = t === 0 ? 0 : FW, ax = q.x + q.vx * 12, ay = q.y + q.vy * 12, dx = gx - ax, dy = FH / 2 - ay, d = Math.hypot(dx, dy) || 1;
		const lo = Math.min(70 * u, d * 0.5), hi = Math.min(150 * u, d * 0.6), along = clamp(((p.x - ax) * dx + (p.y - ay) * dy) / d, lo, Math.max(lo, hi));
		return [ ax + dx / d * along, ay + dy / d * along ];
	}
	// Who covers: whoever can get there first (his distance at his own pace, with a man upfield of the carrier much
	// slower for having to turn and chase back while the carrier comes on), not simply the next nearest to the ball,
	// who was often level with it and never got round; he keeps the job while he is still about as quick to it as
	// anyone. Never a defender: the back line covers by tucking in behind its own man (defendPlan), and three of a
	// back four round the ball left a striker free.
	function coverMan (t, pool, q) {
		const u = Math.sqrt(S), qr = rel(t, q.x);
		const near = rel(t, ball.x) < FMT.box + 100 * S;   // (round the box a defender does cover: there is no line left to hold)
		const cost = p => { const [ x, y ] = coverSpot(q, t, p); return Math.hypot(p.x - x, p.y - y) / paceMul(p) + Math.max(0, rel(t, p.x) - qr) * 1.5 - (p.job === "second" ? 60 * u : 0); };
		const c = pool.filter(p => (near || p.role !== "def") && rel(t, p.x) < qr + 120 * u && dist(p, q) < 460 * u).sort((a, b) => cost(a) - cost(b))[0];
		return c || null;
	}
	// Whom a side without the ball defends against: the man on it, or, with their pass on its way, the man it is for.
	// The cover sets off as the pass does, not after it has arrived (by then the ball had often moved on again).
	function defendTarget (t) {
		const o = ball.owner;
		if (o) { return o.team !== t && o.role !== "gk" && !inHands(o) ? o : null; }
		const r = ball.intended || (t === 1 ? receiver : null);
		return r && r.team !== t && r.role !== "gk" && lastTouch === r.team && !setPiece && !ball.shot ? r : null;
	}
	// Who may cover against q: the pool, less (with the pass still on its way) the man who will go to q when it arrives.
	function coverPool (t, q, pool) {
		if (q === ball.owner) { return pool; }
		const first = pool.reduce((a, p) => (!a || dist(p, q) * stepOut(p, t) < dist(a, q) * stepOut(a, t) ? p : a), null);
		return pool.filter(p => p !== first);
	}
