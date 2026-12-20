	/* ---------- human actions ---------- */
	// Opponents (of team `side`, red by default) standing in the line between two points.
	function laneBlockers (a, b, side = 1) {
		const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
		let n = 0;
		for (const q of team(side)) {
			const t = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / L2, 0, 1);
			// Anyone more than a stride along the line counts, however close to the passer:
			// a man right in front of you is the likeliest to cut it out.
			if (t * Math.sqrt(L2) > 8 && Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y) < 30) { n++; }
		}
		return n;
	}

	// The teammate a pass would reach right now: the one you face most directly,
	// preferring an open lane over one a defender is standing in.
	// The current pick is sticky: a new teammate has to be clearly better before
	// the ring moves, so it doesn't flicker as you turn.
	let lastPass = { from: null, to: null };
	function passTarget (p) {
		let best = null, bestScore = -Infinity, keepScore = -Infinity;
		const prev = lastPass.from === p ? lastPass.to : null;
		for (const m of outfield(0)) {
			if (m === p) { continue; }
			const a = Math.atan2(m.y - p.y, m.x - p.x);
			const off = offsideOn() && isOffside(m, offsideLine(0)) ? 0.8 : 0;
			// Facing still matters most, but a teammate with a man on him, or a defender
			// in the lane, is a worse pass than a free one a little further round.
			const s = Math.cos(a - p.dir) * 1.2 - dist(p, m) / 900 - laneBlockers(p, m) * 0.9 - off + clamp(openness(m) / 160, 0, 0.6) + (m.run ? 0.22 : 0);
			if (m === prev) { keepScore = s; }
			if (s > bestScore) { bestScore = s; best = m; }
		}
		if (prev && keepScore > bestScore - 0.18) { best = prev; }
		lastPass = { from: p, to: best };
		return best;
	}

	// Who S would switch you to while you defend: the other player best placed to reach the ball.
	// Pressing S again straight away moves on to the next best, so a few presses cycle the back line.
	// With a direction held (arrows, stick, pad), it is the teammate that way from your man instead: of those within
	// DIR_CONE of it, the nearest, a man off to one side counting as further away. Nobody that way: the usual pick.
	let cycleSeen = new Set(), cycleAt = -1000;
	function dirSwitchTarget (cur) {
		if (!cur || !dirHeld()) { return null; }
		const v = inputVec(), vl = Math.hypot(v.x, v.y);
		if (vl < 0.2) { return null; }
		let best = null, bs = Infinity;
		for (const m of outfield(0)) {
			if (m === cur) { continue; }
			const dx = m.x - cur.x, dy = m.y - cur.y, d = Math.hypot(dx, dy) || 1, c = (dx * v.x + dy * v.y) / (d * vl);
			if (c < DIR_CONE) { continue; }
			const s = d * (1 + 2.5 * (1 - c));
			if (s < bs) { bs = s; best = m; }
		}
		return best;
	}
	function nextSwitchTarget () {
		const cur = human();
		const dp = dirSwitchTarget(cur);
		if (dp) { return dp; }
		const recent = frame - cycleAt < 75 ? cycleSeen : null;
		return bestDefender(m => m === cur || (recent && recent.has(m))) || bestDefender(cur);
	}

	function startPass (p, m, lead) {
		if (lead) {
			// Through ball: into the space ahead of the teammate, toward goal.
			// Charged: a soft one is played to feet-ish, a driven one well into the space.
			// Into his path: where his run is going, else the space between him and goal.
			const [ lx, ly ] = m.run ? [ m.run.x, m.run.y ] : leadPoint(p, m), lk = passPow < 0 ? 1 : 0.6 + passPow * 0.6;
			let ox = (lx - m.x) * lk, oy = (ly - m.y) * lk;
			const ol = Math.hypot(ox, oy), cap = 170 * Math.sqrt(S);
			if (ol > cap) { ox *= cap / ol; oy *= cap / ol; }   // a few strides ahead of him, not half the pitch
			const tx = clamp(m.x + ox, 40, FW - 40), ty = clamp(m.y + oy, 30, FH - 30);
			const je = passErr(p);
			// Weighted to arrive with the runner: enough to roll the distance and still be moving (about 4.5)
			// when he gets there, never so soft a defender can step across it.
			const dd = Math.hypot(tx - ball.x, ty - ball.y);
			kick(p, tx + (Math.random() * 2 - 1) * je, ty + (Math.random() * 2 - 1) * je, clamp((dd * (1 - cond.roll) * 1.1 + 4.5) * passMul(), 8, 16));
		} else {
			passTo(p, m);
		}
		handOff(m, lead ? 130 : 100);
		// The passer goes for the return: a one-two.
		const dirX = p.team === 0 ? 1 : -1;
		p.oneTwo = frame + 80;
		p.oneTwoX = clamp(p.x + dirX * 150 * Math.sqrt(S), 20, FW - 20);
		p.oneTwoY = clamp(p.y + (m.y > p.y ? -40 : 40), 30, FH - 30);
	}

	// After any pass of yours: control follows the ball to whoever it is meant for.
	function handOff (m, timer) {
		charging = false;   // otherwise the receiver inherits the charge and fires on release
		passCharge = null;
		ctrl = players.indexOf(m);
		receiver = m;
		receiveTimer = timer;
		stats.passes++;
		pendingPass = true;
	}

	// Who E would find: your most advanced, most open player ahead of the ball,
	// preferring a forward.
	function strikerTarget (p) {
		const ahead = outfield(0).filter(m => m !== p && m.x > p.x + 60);
		const fwds = ahead.filter(m => m.role === "fwd");
		let best = null, bs = -Infinity;
		for (const m of fwds.length ? fwds : ahead) {
			const s = m.x / FW + openness(m) / 300 - (offsideOn() && isOffside(m, offsideLine(0)) ? 1 : 0) + (tr(m, "target") ? 0.25 : 0);
			if (s > bs) { bs = s; best = m; }
		}
		return best;
	}

	// What Q does for a man on the ball in open play: central and in range, it chips the keeper; out wide in the
	// final third, it crosses to the best-placed teammate in the box (crossMan); otherwise a long ball to strikerTarget.
	const chipOn = p => shotInRange(p) && !isWide(p.y, 0.2) && Math.hypot(FW - p.x, FH / 2 - p.y) < 480 * Math.sqrt(S);
	const crossOn = p => rel(0, p.x) > FW * 0.68 && isWide(p.y);
	function crossMan (p) { return outfield(0).filter(q => q !== p && inAttackBox(q)).sort((a, b) => openness(b) - openness(a))[0] || null; }
	// Who a pass of this kind (S pass, W through, Q long) from p in open play goes to: the same choice each makes
	// when it is played (the hint shows it while you hold the key). null: nobody (Q chips the keeper).
	function passPick (p, kind) {
		if (kind === "through") { return throughTarget(p); }
		if (kind === "long") { return p.role === "gk" ? strikerTarget(p) : chipOn(p) ? null : (crossOn(p) && crossMan(p)) || strikerTarget(p); }
		return passTarget(p);
	}

	// Long ball into the striker's run: along the ground when the lane is open,
	// over the top when a red shirt is in the way or it is a very long way.
	function humanLong () {
		const p = human();
		if (!ball.owner && ball.z > 4 && state === "play") { headIntent = { kind: "clear", at: frame }; }
		if (ball.owner !== p) { return; }
		if (tut) { tut.flags.long = true; }
		if (p.role === "gk" && !setPiece) {
			// A keeper's long kick: upfield to the striker, dropping in front of him.
			const m = strikerTarget(p);
			if (m) { const [ lx, ly ] = leadPoint(p, m); loftTo(p, lx, ly); handOff(m, 170); } else { gkDistribute(p); }
			return;
		}
		if (setPiece && setPiece.taker === p) { takeSetPiece(p, true); return; }
		// Central and in range of goal, Q chips the keeper.
		if (chipOn(p)) { charging = false; aimY = null; chipShot(p); return; }
		// From out wide in the final third, Q whips a cross to the best-placed teammate in the box.
		if (crossOn(p)) {
			const c = crossMan(p);
			if (c) { loftTo(p, c.x - 8, c.y, (p.y < FH / 2 ? 1 : -1) * 18 * GH); handOff(c, 170); return; }
		}
		const m = strikerTarget(p);
		if (!m) { return; }
		const [ lx0, ly0 ] = leadPoint(p, m), je = passErr(p) * (style[0] === "direct" || style[0] === "counter" ? 0.6 : 1);
		const tx = lx0 + (Math.random() * 2 - 1) * je, ty = ly0 + (Math.random() * 2 - 1) * je;
		const d = Math.hypot(tx - ball.x, ty - ball.y);
		if (laneBlockers(p, { x: tx, y: ty }) > 0 || d > 520) {
			loftTo(p, tx, ty);
		} else {
			kick(p, tx, ty, clamp((d / 50 + 2.5) * cond.passComp * passMul(), 7, 20));
		}
		handOff(m, 170);
	}

	// Who a through ball is for: a teammate ahead of you, onside, best of all one already making a
	// run in behind or round the outside, with space to run into and no opponent in the lane to it.
	// Roughly the way you face counts, but far less than for a pass to feet. Nobody ahead: the
	// ordinary pass target.
	function throughTarget (p) {
		const line = offsideOn() ? offsideLine(0) : Infinity;
		let best = null, bs = -Infinity;
		for (const m of outfield(0)) {
			if (m === p || m.x < p.x + 25 * Math.sqrt(S)) { continue; }
			if (offsideOn() && isOffside(m, line)) { continue; }
			const a = Math.atan2(m.y - p.y, m.x - p.x), face = Math.cos(a - p.dir);
			if (face < -0.3) { continue; }
			const [ lx, ly ] = leadPoint(p, m), d = Math.hypot(m.x - p.x, m.y - p.y);
			if (d > 480 * Math.sqrt(S)) { continue; }   // further than that is a long ball (Q)
			let space = Infinity;
			for (const q of players) { if (q.team === 1) { space = Math.min(space, Math.hypot(q.x - lx, q.y - ly)); } }
			const s = (m.run ? (m.run.kind === "behind" ? (m.run.burst ? 1.8 : 1.1) : 0.8) : 0) + (m.role === "fwd" ? 0.5 : m.role === "mid" ? 0.2 : -0.4)
				+ clamp(space / 140, 0, 1.2) - laneBlockers(p, { x: lx, y: ly }) * 1.5 - laneBlockers(p, m) * 0.5 + face * 0.6 + (m.x - p.x) / 900 + clamp(Math.hypot(m.vx, m.vy) / 3, 0, 0.4);
			if (s > bs) { bs = s; best = m; }
		}
		return best || passTarget(p);
	}

	// A direct free kick with a wall to beat (set up in range of goal, 30): W lifts it over the wall.
	const fkOverWall = () => !!(setPiece && setPiece.kind === "free" && !setPiece.indirect && setPiece.wall && setPiece.wall.length);
	// What Q does for a man on the ball in open play (humanLong below): the label for the hints.
	const longLabel = p => (chipOn(p) ? "Chip the keeper" : crossOn(p) ? "Cross" : "Long ball");
	let queuedPass = null;
	function humanThrough () {
		const p = human();
		if (!ball.owner && state === "play" && (receiver === p || dist(p, ball) < 90)) { queuedPass = { kind: "through", at: frame }; return; }
		if (ball.owner !== p) { return; }
		if (tut) { tut.flags.through = true; }
		if (setPiece && setPiece.taker === p) {
			if (fkOverWall()) { liftShot(p); return; }
			takeSetPiece(p, false, "through");
			return;
		}
		const m = throughTarget(p);
		if (m) { startPass(p, m, true); }
	}

	// Where a player running flat out first gets to the travelling ball.
	function interceptPoint (p) {
		let bx = ball.x, by = ball.y, vx = ball.vx, vy = ball.vy;
		const reach = BASE_SPD * 1.4;
		for (let t = 1; t <= 90; t++) {
			bx += vx; by += vy; vx *= cond.roll; vy *= cond.roll;
			if (Math.hypot(bx - p.x, by - p.y) <= reach * t + 14) { break; }
		}
		return [ clamp(bx, 12, FW - 12), clamp(by, 12, FH - 12) ];
	}

	// Hold to charge a pass: a tap rolls it softly, a full hold drives it. The pass goes on release.
	let passCharge = null, passPow = -1;   // passPow < 0: no charge (the computer, set pieces)
	const PASS_FN = { pass: () => humanPass(), through: () => humanThrough(), long: () => humanLong() };
	const passMul = () => (passPow < 0 ? 1 : 0.78 + passPow * 0.5);
	const chargeOf = start => clamp((frame - start) / 50, 0, 1);
	function passPress (kind) {
		if (odr) { endOdr(); return; }
		const p = human();
		if (state === "play" && freeze <= 0 && p && ball.owner === p && !(setPiece && setPiece.taker === p) && !charging) {
			passCharge = { kind, start: frame };
			return;
		}
		PASS_FN[kind]();
	}
	function passRelease (kind) {
		if (!passCharge || passCharge.kind !== kind) { return; }
		const pc = passCharge;
		passCharge = null;
		if (state !== "play" || freeze > 0 || ball.owner !== human()) { return; }
		passPow = chargeOf(pc.start);
		try { PASS_FN[kind](); } finally { passPow = -1; }
	}

	// Getting set for the kick while you hold the key (drawn, see the gather in pose3D): 0 to 1, how far
	// into it he is. It builds over the first third of a second, and further with the charge, so a tap
	// barely shows and a full drive has him set, eyes down, arms out, before the swing.
	const GATHER3 = new WeakMap();
	function kickGather3 (p) {
		if (state !== "play" || p !== human() || replayOn() || reduceMotion) { return 0; }
		const start = ball.owner !== p ? -1 : charging ? chargeStart : passCharge ? passCharge.start : -1;
		if (start < 0) {   // let go (or the ball gone): eased off over the wind-up, which takes it over
			const h = GATHER3.get(p), k = h ? 1 - (frame - h.f) / 8 : 0;
			return k > 0 ? h.v * smooth3(k) : 0;
		}
		const t = frame - start, v = clamp(t / 20, 0, 1) * (0.55 + 0.45 * clamp(t / 50, 0, 1));
		GATHER3.set(p, { v, f: frame });
		return v;
	}

	function humanPass () {
		const p = human();
		if (!ball.owner && ball.z > 4 && state === "play") { headIntent = { kind: "pass", at: frame }; }
		if (!ball.owner && receiver === p && state === "play") { queuedPass = { kind: "pass", at: frame }; return; }
		if (ball.owner !== p) { switchToNearest(true); return; }
		if (setPiece && setPiece.taker === p) { takeSetPiece(p, false); return; }
		const best = passTarget(p);
		if (best) { startPass(p, best, false); }
	}

	function humanShootRelease () {
		if (!charging) { return; }
		charging = false;
		const p = human();
		if (ball.owner !== p) { return; }
		const power = clamp((frame - chargeStart) / 50, 0, 1);
		const sho = A(p, "sho");
		const speed = (9 + power * 9) * (1 + (sho - 65) * 0.004);   // better finishers hit it harder
		stats.shots++;
		tally.shots[0]++;
		if (shotInRange(p)) { crowdReact("chance", 0); }
		if (Math.abs(attackX(0) - p.x) > FW * 0.27) { moment("rocket", p); }
		// Aim assist: keyboard facing only has 8 directions, so a shot taken
		// roughly toward goal bends onto target. Lean up or down picks the corner;
		// more power means closer to the post (and a little more risk).
		const gx = FW + 20;
		if (shotInRange(p) && aimY !== null) {
			// At the spot you aimed at, give or take the spread for this power and shooter.
			const ty = aimY + (Math.random() * 2 - 1) * shotSpread(p, power);
			kick(p, gx, ty, speed);
			// How it flies follows how long you held it (22a): a tap is a side-foot placed or curled into the
			// corner, a firm one a rising drive, full power wilder still (a poor finisher can blaze it over
			// the bar), and from distance it may dip.
			ball.shot = true;
			shotFlight(p, power);
			aimY = null;
			return;
		}
		aimY = null;
		const reach = 700;
		kick(p, ball.x + Math.cos(p.dir) * reach, ball.y + Math.sin(p.dir) * reach, speed);
	}

	// Aiming: while you charge a shot at goal, up and down move a crosshair along the
	// goal mouth. Harder shots stray further from it; poor finishers (against the keeper they face) stray more.
	let aimY = null;
	// At a direct free kick the arrows turn the taker to pick a side of the goal (the hint bar says so), so a shot
	// from him goes at goal whichever way he faces; turned right up or down, it used to go off that way into the players.
	function shotInRange (p) {
		const toGoal = Math.atan2(FH / 2 - ball.y, FW + 20 - ball.x);
		const off = Math.atan2(Math.sin(p.dir - toGoal), Math.cos(p.dir - toGoal));
		const fk = !!(setPiece && setPiece.kind === "free" && !setPiece.indirect && setPiece.taker === p);
		return ball.x > FW - 650 * Math.sqrt(S) && (fk || Math.abs(off) < 1.0);
	}
	function shotSpread (p, power) {
		return (6 + power * 18 + 22 * edge(1) + clamp(finQ(p) - 0.5, 0, 1.5) * 18 + 30 * Math.max(0, 0.75 - staOf(p))) * GH * (tr(p, "poacher") && inAttackBox(p) ? 0.75 : 1);
	}

	function humanShootPress () {
		if (odr) { endOdr(); return; }
		const p = human();
		if (!ball.owner && ball.z > 4 && state === "play") { headIntent = { kind: "goal", at: frame }; }
		if (state !== "play" || freeze > 0) { return; }
		if (p.role === "gk" && ball.owner === p) { humanLong(); return; }   // a keeper's D is a long kick
		if (setPiece && setPiece.kind === "pen" && setPiece.taker === p && ball.owner === p) { takePenalty(p); return; }
		if (ball.owner === p) {
			charging = true;
			chargeStart = frame;
			// Start the crosshair where you are leaning: the far post if you're square on.
			const lean = Math.sin(p.dir), side = Math.abs(lean) > 0.2 ? Math.sign(lean) : (ball.y < FH / 2 ? 1 : -1);
			aimY = FH / 2 + side * (FMT.goal / 2) * 0.55;
		}
	}

	// A (Tackle, X on a pad) is decided when you let go: a tap (under TAP_FRAMES) is a challenge
	// (right alongside, a shoulder; further out, a slide), and a hold is the press assist, at any
	// distance, for as long as you hold it. He starts closing down as soon as it goes down, so a
	// tap costs no ground on the way in.
	const TAP_FRAMES = 15;   // a quarter of a second: an ordinary key press is a tap (at 8 frames many presses counted as a hold, and no slide came)
	let tackleDownAt = -1;
	// A twice, quickly (the second press within a third of a second of the first tap): a slide tackle, always, even
	// straight after a shoulder challenge (whose cooldown would otherwise stop it). X does the same, for old hands.
	const DTAP_FRAMES = 20;
	let lastTapAt = -1e9, slidOnTap = false;
	function tackleDown () {
		if (odr) { endOdr(); return; }
		if (frame - lastTapAt <= DTAP_FRAMES) {
			const p = human();
			if (p && p.lunge <= 0 && !p.lungeSlid) { p.lungeCd = 0; }   // (straight after a shoulder challenge; never straight after a slide: tapping A over and over chained slide after slide, his man dragged along the grass on his backside)
			lastTapAt = -1e9; slidOnTap = true; tackleDownAt = -1;
			humanSlide();
			return;
		}
		tackleDownAt = frame;
	}
	function tackleUp () {
		if (slidOnTap) { slidOnTap = false; return; }
		const tap = tackleDownAt >= 0 && frame - tackleDownAt < TAP_FRAMES; tackleDownAt = -1;
		if (tap) { lastTapAt = frame; humanTackle(); }
	}
	const pressOn = () => pressHeld || touchPress || padPressBtn;
	// A twice (or X): a slide tackle, always. Within reach of the carrier (a little further than a tap of A allows) he goes
	// in at where the carrier is heading; otherwise at the loose ball if it is near, or straight ahead.
	// A trick of your own (X with the ball; 26 skillMove): the stick picks it. Held back (away from their goal) a
	// drag-back; held to a side a body feint that goes that way; else a step-over round the nearest man in front.
	function humanTrick () {
		const p = human();
		if (state !== "play" || freeze > 0 || ball.owner !== p || setPiece || p.role === "gk" || p.skill || p.trickCd > 0 || p.windUp > 0) { return false; }
		const goal = { x: attackX(0), y: FH / 2 }, fwd = goal.x > p.x ? 1 : -1, inp = humanInput();
		const q = players.filter(o => o.team === 1 && o.role !== "gk" && dist(o, p) < 130 && (o.x - p.x) * fwd > -20).sort((a, c) => dist(a, p) - dist(c, p))[0] || null;
		const kind = inp.m > 0.3 && inp.x * fwd < -0.5 ? "drag" : inp.m > 0.3 && Math.abs(inp.y) > 0.6 ? "feint" : "stepover";
		skillMove(p, q || { y: p.y - (Math.random() < 0.5 ? 1 : -1) }, goal, kind);
		if (!q) { p.skill.q = null; }
		if (inp.m > 0.3 && Math.abs(inp.y) > 0.3) { p.skill.side = Math.sign(inp.y); }
		p.skillCd = 0; p.trickCd = 50;   // (the computer waits far longer: yours is ready again as soon as he is away)
		return true;
	}
	function humanSlide (key) {
		if (odr) { endOdr(); return; }
		const p = human();
		if (ball.owner === p) { if (key) { humanTrick(); } return; }   // (the trick is on X only, not on a double tap of A)
		if (state !== "play" || freeze > 0 || ball.owner === p || p === receiver || p.lunge > 0 || p.lungeCd > 0 || p.upT > 0) { return; }   // (not while he is still getting up)
		const o = ball.owner, target = o && o.team === 1 && !inHands(o) && dist(p, o) < 125 ? o : null;
		if (target) { p.dir = Math.atan2(target.y + target.vy * 6 - p.y, target.x + target.vx * 6 - p.x); }
		else if (!o && dist(p, ball) < 110) { p.dir = Math.atan2(ball.y - p.y, ball.x - p.x); }
		else if (Math.hypot(p.vx, p.vy) > 0.2) { p.dir = Math.atan2(p.vy, p.vx); }
		p.lunge = 14;
		p.lungeCd = LUNGE_CD; p.lungeSlid = true;
		p.slideHit = false;
	}
	function humanTackle () {
		if (odr) { endOdr(); return; }
		const p = human();
		if (state !== "play" || freeze > 0 || ball.owner === p || p === receiver) { return; }
		if (p.lunge <= 0 && p.lungeCd <= 0) {
			const o = ball.owner;
			// Right alongside the carrier: a shoulder challenge. You stay on your feet;
			// win it and you come away with the ball, lose it and you are knocked off stride.
			if (o && o.team === 1 && !inHands(o) && dist(p, o) < 36) {
				p.lungeCd = LUNGE_CD; p.lungeSlid = false;
				p.dir = Math.atan2(o.y - p.y, o.x - p.x);
				if (Math.random() < 0.35 * defMul(p) * mood(0, 0.4)) {
					o.kickCd = 40;
					gainBall(p);
					swing(0, 0.08);
					burst(p.x, p.y, "Won it");
					sfx("tackle");
					stats.tackles++;
					crowdReact("tackle", 0);
					if (rel(0, p.x) < FW / 3) { moment("tackle", p); }
				} else if (Math.random() < 0.1) {
					commitFoul(p, o, false);
				} else {
					p.vx *= 0.3; p.vy *= 0.3;
					o.vx *= 0.7; o.vy *= 0.7;   // it still slows them
				}
				return;
			}
			// Further out: a slide tackle, aimed at where the carrier is heading
			// rather than just the way you happen to face. Beyond slide range a tap does nothing.
			const target = o && o.team === 1 ? o : null;
			if (target ? dist(p, target) >= 95 : dist(p, ball) > 70) { if (target) { burst(p.x, p.y, "Too far to slide"); } return; }
			if (target) { p.dir = Math.atan2(target.y + target.vy * 6 - p.y, target.x + target.vx * 6 - p.x); }
			p.lunge = 14;
			p.lungeCd = LUNGE_CD; p.lungeSlid = true;
			p.slideHit = false;
		}
	}

	// How many frames a player needs to get to the ball, allowing for where it is going.
	function timeToBall (m) {
		const reach = BASE_SPD * 1.35;
		if (ball.owner) {
			const o = ball.owner, px = o.x + o.vx * 12, py = o.y + o.vy * 12;
			return Math.hypot(px - m.x, py - m.y) / reach;
		}
		// A ball in the air: whoever gets to where it comes down.
		if (ball.z > 4 && ball.landT > 0) { return Math.hypot(ball.landX - m.x, ball.landY - m.y) / reach; }
		let bx = ball.x, by = ball.y, vx = ball.vx, vy = ball.vy;
		for (let t = 1; t <= 120; t++) {
			bx += vx; by += vy; vx *= cond.roll; vy *= cond.roll;
			if (Math.hypot(bx - m.x, by - m.y) <= reach * t + 18) { return t; }
		}
		return 120 + Math.hypot(bx - m.x, by - m.y) / reach;
	}

	// Lower is better: first to the ball, with a penalty for being caught on the
	// wrong side of an attacker (not between them and your goal).
	function switchScore (m) {
		let sc = timeToBall(m);
		const o = ball.owner;
		if (o && o.team === 1) {
			// Eases in as the player falls behind the ball, so the score doesn't jump as the ball passes them.
			sc += clamp((m.x - o.x) / 3, 0, 25);
			// Off the line from the carrier to your goal (not goal-side): a smaller penalty.
			if (dist(m, o) > 30) {
				const toGoal = Math.atan2(FH / 2 - o.y, 0 - o.x), toMe = Math.atan2(m.y - o.y, m.x - o.x);
				const off = Math.abs(Math.atan2(Math.sin(toMe - toGoal), Math.cos(toMe - toGoal)));
				sc += clamp((off - 0.7) * 8, 0, 10);
			}
		} else if (!o && ball.vx < -1) {
			// A loose ball running toward your goal: the man already behind it is the one to take.
			sc += clamp((m.x - ball.x) / 4, 0, 15);
		}
		return sc;
	}

	// except: a player to leave out, or a test for players to leave out.
	function bestDefender (except) {
		const skip = typeof except === "function" ? except : m => m === except;
		let best = null, bs = Infinity;
		for (const m of outfield(0)) {
			if (skip(m)) { continue; }
			const sc = switchScore(m);
			if (sc < bs) { bs = sc; best = m; }
		}
		return best;
	}

	// A loose ball (or one coming down) about to reach a teammate who will be first to it by a distance, and your man
	// out of the race for it: control goes to the teammate up to two-thirds of a second early, so he is yours before his first touch
	// (at NEAR_BALL it came a fifth of a second before it, or never: he was not moving to meet it, being the computer's).
	function nearEarly (near, nt, ct) {
		if (ball.owner || receiver || nt > NEAR_EARLY || ct - nt <= OUT_OF_RACE) { return false; }
		if ((ball.z > 4 || ball.vz > 0) && !(ball.vz <= 0 && ball.landT > 0 && ball.landT <= NEAR_EARLY)) { return false; }   // in the air: only once it is coming down, to where it lands, and no sooner than two-thirds of a second before it does
		for (const q of players) { if (q.team === 1 && timeToBall(q) < nt + 8) { return false; } }   // clearly first of everyone, not a race with them
		return true;
	}

	let leftPlayer = null, leftAt = -1000;
	let supporter = [ null, null ];
	// Direction input held right now (arrows, touch stick or pad), so a fresh press counts at once.
	const dirHeld = () => keys.has("ArrowLeft") || keys.has("ArrowRight") || keys.has("ArrowUp") || keys.has("ArrowDown") || Math.hypot(stickVec.x + padVec.x, stickVec.y + padVec.y) > 0.2;
	const steeringNow = () => dirHeld() || frame - steerAt < STEER_RECENT || pressHeld || touchPress || padPressBtn;
	// Who you control while defending. S (force) always wins and holds for MANUAL_LOCK.
	// Otherwise the Auto switch setting decides:
	//   assisted   one switch when the ball is lost, then held (while you steer or press, only if your man was
	//              left out of the play); while you steer or press, only an out-of-the-play rescue (once a
	//              spell, with a message); idle (a second after your last steer, and not while your man is
	//              running in at the ball), a clearly better man, never straight back to the man just left.
	//              In every mode but manual: the ball at a teammate's feet while your man is well off it
	//              hands you that teammate at once, whatever you are doing; a loose ball that will reach
	//              him first by a distance, up to two-thirds of a second before it does (nearEarly).
	//   manual     no auto-switch at all (restarts, send-offs and subs are handled elsewhere).
	//   aggressive the quick rules: any clearly better-placed defender, whatever you are doing.
	function switchToNearest (force) {
		const cur = human();
		let best, hold = AUTO_HOLD, cue = null, kind = force ? "manual" : "idle";
		if (force) {
			best = nextSwitchTarget();
			if (frame - cycleAt >= 75) { cycleSeen = new Set([ cur ]); }
			if (best) { cycleSeen.add(best); }
			cycleAt = frame;
			manualLock = MANUAL_LOCK;   // keep the auto-switch from snapping straight back
			turnoverPending = false;
			autoHold = 0;
			if (tut) { tut.flags.switched = true; }
		} else {
			if (autoSwitchMode === "manual") { turnoverPending = false; return; }
			if (cur.lunge > 0) { return; }   // never take the player away mid-slide
			const turnover = turnoverPending;
			turnoverPending = false;
			const cs0 = switchScore(cur);
			// The ball is at (or about to be at) a teammate's feet and your man is well off it: he is
			// yours at once, hold or no hold, steering or not. Not when your own man is nearly there
			// too, and not straight back to the man you just left.
			let near = null, nt = Infinity;
			for (const m of outfield(0)) {
				if (m === cur || (frame - leftAt < NEAR_GUARD && m === leftPlayer)) { continue; }
				const t = timeToBall(m);
				if (t < nt) { nt = t; near = m; }
			}
			const ct = timeToBall(cur);
			// Not while you are steering your man for it and he is in the race (under half a second behind): it took control
			// off you mid-run, a fifth of a second before the ball got to the team-mate. He is yours when he touches it
			// (gainBall). Well behind, you still get the team-mate early.
			const racing = steeringNow() && ct - nt < 36;
			// (A ball high in the air is judged from where it lands, so a man standing there read as "on it" the moment a
			// long ball was struck, a second or more before it came down: in the air only nearEarly hands it over.)
			const aloft = !ball.owner && (ball.z > 4 || ball.vz > 0) && ball.landT > 0;
			if (near && !racing && ((nt <= NEAR_BALL && ct >= 14 && ct - nt > 10 && !aloft) || nearEarly(near, nt, ct))) {
				best = near; hold = AUTO_HOLD; kind = "near";
			} else if (autoSwitchMode === "aggressive") {
				if (cs0 < 14) { return; }         // they are about to get there: leave them be
				best = bestDefender(frame - leftAt < 45 ? leftPlayer : null);   // don't hand straight back
				const fresh = frame - possLostAt < 40 || (ball.owner && ball.owner.team === 1 && cur.x > ball.owner.x + 30);
				const bs = best ? switchScore(best) : Infinity;
				if (!best || best === cur || !(bs < cs0 * (fresh ? 0.9 : 0.8) && cs0 - bs > (fresh ? 3 : 6))) { return; }
				hold = 0; kind = "aggressive";
			} else if (turnover) {
				// The ball has just been lost: once, to the best goal-side defender, then hold that choice.
				// While you steer or press, only when the turnover left your man out of the play (far from the ball,
				// or well past it toward their goal); a man you are driving at the ball near the play stays yours.
				best = bestDefender(null);
				const bs = best ? switchScore(best) : Infinity;
				const bp = ball.owner || ball, dc = dist(cur, bp);
				const outOfPlay = (dc > 260 && best && dist(best, bp) < dc * 0.5) || cur.x > bp.x + 140 * Math.sqrt(S);
				if (!best || best === cur || !(bs < cs0 * 0.85 && cs0 - bs > 4) || (steeringNow() && !outOfPlay)) { autoHold = AUTO_HOLD; return; }
				hold = AUTO_HOLD_TURNOVER; kind = "turnover";
			} else {
				if (autoHold > 0) { return; }
				if (cs0 < 14) { return; }         // they are about to get there: leave them be
				best = bestDefender(frame - leftAt < HANDBACK_GUARD ? leftPlayer : null);   // never straight back
				const bs = best ? switchScore(best) : Infinity;
				if (!best || best === cur) { return; }
				if (steeringNow()) {
					// You are driving this man: he stays yours while he is near the ball or closing on it.
					// Two rescues, both needing a teammate twice as quick to the ball and half a second clearer:
					// far from the ball (steering a man well away from the play is not steering into it), or
					// beaten (the ball well past him toward your goal), the latter once a spell.
					const bp = ball.owner || ball, dc = dist(cur, bp);
					const far = dc > 260 && dist(best, bp) < dc * 0.5;
					const beaten = cur.x > bp.x + 140 * Math.sqrt(S) && !steerSwitchDone;
					if (!(bs < cs0 * 0.5 && cs0 - bs > 30) || !(far || beaten)) { return; }
					if (!far) { steerSwitchDone = true; }
					hold = AUTO_HOLD_TURNOVER;
					cue = far ? "Switched: your man was far from the ball" : "Switched: your man was out of the play"; kind = "rescue";
				} else {
					// Idle: a clearly better man, sooner by a quarter and by an eighth of a second (it was a sixth and a
					// fifteenth: it fired many times a minute and took men off you between runs). Not within a second of
					// your last steer (a short let-go between two runs is still a run), nor while your man is still
					// running in at the ball by himself.
					if (frame - steerAt < IDLE_QUIET) { return; }
					const bp = ball.owner || ball, dc = dist(cur, bp) || 1;
					const closing = ((bp.x - cur.x) * cur.vx + (bp.y - cur.y) * cur.vy) / dc;
					if (closing > 1.2 && dc < 300) { return; }
					if (!(bs < cs0 * 0.75 && cs0 - bs > 8)) { return; }
				}
			}
		}
		if (!best || best === cur) { return; }
		leftPlayer = cur;
		leftAt = frame;
		ctrl = players.indexOf(best);
		switchCd = force ? 15 : 12;
		if (!force) { autoHold = hold; }
		lastSwitchKind = kind;
		if (cue) { toast(cue, "#eef6ea"); }
		flashPlayer(best);
	}
	// Test hooks: a kick-off to start a measured stretch from, who S would give you, and the flash after a switch.
	queueMicrotask(() => { if (window.__ff) { Object.assign(window.__ff, { kickoff, nextSwitchTarget, timeToBall, switchNow: () => switchToNearest(true), turnover: () => { turnoverPending = true; },
		switchFlashOf: () => ({ p: switchFlash.p, age: frame - switchFlash.at, ring: fx.some(f => f.sw && f.p === switchFlash.p), pulse: switchPulse(switchFlash.p) }),
		plateFull: () => plate3.ctrl === ctrl && frame - plate3.at <= PLATE_FULL3 }); } });
