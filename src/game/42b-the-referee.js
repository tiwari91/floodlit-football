	/* ---------- the referee ----------
	   How the referee runs the game beyond the whistle: he plays advantage when the side fouled still has a good
	   attack going, and books the man at the next stoppage. His signals are drawn on his figure (refArms3D) and
	   held for a moment (refSig), timed in match frames so a step-by-step check sees the same thing as play.
	   The calls that change a match only happen in a match: in the test mode only when a check asks (refLive),
	   so no other check is upset by one. A simulated match (bulkSim) never reaches them: it
	   draws its cards from rates (simEvents, 17). */
	let refLive = !/[?&]test\b/.test(location.search);
	const refStats = { adv: 0, back: 0, late: 0, warn: 0, warnBook: 0 };   // counted for the rate checks in the tests
	// The signal he is giving: { kind, at (frame), n (frames), x, y (where he points or looks) }.
	// o.after: frames to wait, so one signal can follow another (the point to the spot, then palms out to the men
	// who crowd him); one may wait at a time.
	let refSig = null, refSigNext = null;
	function refSignal (kind, o = {}) {
		if (bulkSim) { return; }
		const s = { kind, at: frame + (o.after || 0), n: o.n || 90, x: o.x ?? 0, y: o.y ?? 0 };
		if (o.after) { refSigNext = s; } else { refSig = s; refSigNext = null; }
	}
	function refSigOn () {
		if (refSigNext && frame >= refSigNext.at) { refSig = refSigNext; refSigNext = null; }
		return refSig && frame >= refSig.at && frame - refSig.at < refSig.n ? refSig : null;
	}

	// Advantage. A foul in the other half while the side fouled keeps the ball and runs on with it, no opponent right
	// on the man with it and a teammate up with play: the referee lets it run, more often than not. If they lose the
	// ball in the next second and a half, he brings it back for the free kick (as the laws allow); after that the
	// advantage stands.
	// A foul worth a yellow is still a yellow, shown at the next stoppage. Not for a foul from behind (the reckless
	// ones that can be a red or hurt a man: those he stops), nor in the box (that is a penalty).
	// (With ADV_ODDS and this test for a good attack, about one foul in ten is played on: tests/ref-rate.mjs.)
	const ADV_BACK = 90, ADV_ODDS = 0.6;
	let advNow = null;   // { off, vic, t, at, spot, book, how }
	function advantageOn (off, vic, t) {
		const o = ball.owner;
		if (!o || o.team !== t || isDown(o) || rel(t, ball.x) < FW * 0.55) { return false; }
		if (inAttackBox(vic) && Math.abs(vic.x - attackX(t)) < FMT.box + 20) { return false; }
		if ((attackX(t) === FW ? o.vx : -o.vx) < 0.8) { return false; }   // he has to be going forward with it
		if (players.some(q => q.team !== t && q !== off && dist(q, o) < 25)) { return false; }   // the man on the ball is about to be closed down
		return players.some(q => q.team === t && q !== o && q.role !== "gk" && rel(t, q.x) > rel(t, o.x) - 20 && dist(q, o) < 280);
	}
	// Called by commitFoul (29) before it stops play: true when the referee plays on instead.
	function refAdvantage (off, vic, behind, how) {
		if (!refLive || bulkSim || behind || how.back || advNow || !players.includes(off)) { return false; }
		if (!advantageOn(off, vic, vic.team) || Math.random() >= ADV_ODDS) { return false; }
		const book = Math.random() < (how.yellow ?? 0.1);   // the same odds as a foul stopped at once
		advNow = { off, vic, t: vic.team, at: frame, spot: { x: clamp(vic.x, 20, FW - 20), y: clamp(vic.y, 20, FH - 20) }, book, how };
		refStats.adv++;
		vic.vx *= 0.5; vic.vy *= 0.5;   // a stumble, and on he goes
		refSignal("adv", { n: 100, x: attackX(vic.team), y: ball.y });
		burst(vic.x, vic.y, "Advantage");
		$("announce").textContent = `Foul${off.name ? ` by ${off.name}` : ""}. Advantage: play on.`;
		return true;
	}
	// A booking given later than the foul (advantage, a word too many, crowding him): a yellow, or a red for a second
	// one, as commitFoul would show it. A side is never taken below the laws' minimum.
	function refBook (p, why = "") {
		if (!p || !players.includes(p) || p.role === "gk") { return null; }
		const mark = kind => { if (p.team === 0 && p.name && leagueMatch) { matchCards.push({ id: keyOf(p), name: p.name, kind }); } };
		p.yellow = (p.yellow || 0) + 1;
		const red = p.yellow >= 2 && team(p.team).length - 1 >= (N === 11 ? 7 : 3);
		mark(red ? "r2" : "y");
		{ const s = p.team === 0 ? stats : oppStats; s.cards = (s.cards || 0) + 1; tally[red ? "reds" : "yellows"][p.team]++; }
		logEvent(p.team, red ? "red" : "yellow", `${p.name || "Player"}${red ? " (second yellow)" : ""}${why ? ` (${why})` : ""}`);
		caption(red ? "Second yellow" : "Yellow card", red ? "red" : "yellow", p.name || (p.team === 0 ? "You" : opp.short), `${p.team === 0 ? "You" : opp.short} · ${minuteNow()}'${why ? ` · ${why}` : ""}`, p.team);
		if (red) { sendOff(p, "r2"); feelNote(p, "red"); } else { startCardShow(p, "yellow"); feelNote(p, "yel"); }
		return red ? "red" : "yellow";
	}
	// Each frame (from update, 27): the advantage brought back or accrued, and the booking at the next stoppage.
	function refTick () {
		refClock();
		const A = advNow;
		if (!A) { return; }
		if (!players.includes(A.off) || state === "intro" || state === "full") { advNow = null; return; }
		const age = frame - A.at, stopped = state !== "play" || !!setPiece || freeze > 0;
		if (!stopped && age < ADV_BACK && ball.owner && ball.owner.team !== A.t) {
			// No advantage came of it: back for the free kick, where it happened (the card as decided then).
			advNow = null; refStats.back++;
			if (players.includes(A.vic)) { commitFoul(A.off, A.vic, false, { ...A.how, yellow: A.book ? 1 : 0, hurt: 0, back: true, spot: A.spot }); }
			return;
		}
		if (stopped && age >= 2) {
			advNow = null;
			{ const s = A.off.team === 0 ? stats : oppStats; s.fouls = (s.fouls || 0) + 1; }
			if (A.book) { refStats.late++; refBook(A.off, "after advantage"); }
		}
	}

	// One arm eased towards a pose (k: 0 to 1): the shoulder forward (z) and out (x), the elbow bent (el).
	function armTo3 (r, k, i, x, z, el) { r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, x, k); r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, z, k); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, el, k); }
	// The referee's arms for a signal, on his figure already posed by pose3D (u: 0 to 1, how far through it).
	// Signs as staffGesture3D (45a) measured them: +z on a shoulder swings the arm forward, OUT3 on x takes it out.
	function refArms3D (r, kind, u = 0.5) {
		const O = OUT3, k = clamp(Math.min(u / 0.12, (1 - u) / 0.15), 0, 1);   // eased in and out
		if (k <= 0) { return; }
		if (kind === "adv") {   // play on: both arms out in front, a little up, the way the play goes
			armTo3(r, k, 0, O(0) * 0.12, 1.8, 0.05); armTo3(r, k, 1, O(1) * 0.12, 1.8, 0.05);   // (a little wider since the shoulders came in, so the hands stay apart)
		} else if (kind === "word") {   // a finger up in front of him (the forearm upright), the other hand on his hip
			const w = reduceMotion ? 0 : Math.sin(u * 40) * 0.12;
			armTo3(r, k, 1, O(1) * (0.15 + w), 1.4, 1.75); armTo3(r, k, 0, O(0) * 0.55, -0.15, 1.3);
		} else if (kind === "calm") {   // backing off: both palms out in front of his chest, "calm down"
			armTo3(r, k, 0, O(0) * 0.3, 1.25, 0.85); armTo3(r, k, 1, O(1) * 0.3, 1.25, 0.85);
		} else if (kind === "pen") {   // the penalty: a firm, straight right arm to the spot, the other at his side
			armTo3(r, k, 1, O(1) * 0.05, 1.3, 0); armTo3(r, k, 0, O(0) * 0.12, 0.05, 0.1);
		} else if (kind === "fk" || kind === "ifk") {   // the whistle at his mouth (the left hand); the right arm out the way play goes (straight up: indirect)
			armTo3(r, k, 0, O(0) * 0.35, 2.2, 2.4);
			if (kind === "fk") { armTo3(r, k, 1, O(1) * 0.1, 2.1, 0.05); } else { armTo3(r, k, 1, O(1) * 0.1, 2.95, 0.05); }
		} else if (kind === "watch") {   // a look at his watch: the left wrist up in front of his chest, the right hand tapping it
			const tap = reduceMotion ? 0 : Math.max(0, Math.sin(u * 28)) * 0.12;
			r.sh[0].rotation.y = lerp3(r.sh[0].rotation.y, -O(0) * 0.6, k); armTo3(r, k, 0, -O(0) * 0.25, 0.3, 1.5);
			r.sh[1].rotation.y = lerp3(r.sh[1].rotation.y, -O(1) * 0.6, k); armTo3(r, k, 1, -O(1) * 0.3, 0.3 + tap, 1.55);
		} else if (kind === "time") {   // time up: both arms crossed over his head, then the right arm to the tunnel
			if (u < 0.55) { armTo3(r, k, 0, O(0) * 0.5, 2.9, 0.35); armTo3(r, k, 1, O(1) * 0.5, 2.9, 0.35); }
			else { armTo3(r, k, 1, O(1) * 0.3, 1.55, 0); armTo3(r, k, 0, O(0) * 0.1, 0.05, 0.1); }
		}
	}
	// He turns to what he signals: the way play goes, the spot, the man he talks to.
	function refFace3 (o, dt) {
		const s = refSigOn();
		if (!s) { return; }
		if (s.kind === "watch") { return; }
		const a = s.kind === "adv" || s.kind === "fk" || s.kind === "ifk" ? (s.x > o.x ? 0 : Math.PI) : Math.atan2(s.y - o.y, s.x - o.x);
		o.dir += Math.atan2(Math.sin(a - o.dir), Math.cos(a - o.dir)) * Math.min(1, 0.2 * dt);
	}
	// On the referee's figure each frame, after pose3D (42).
	function refPose3D (r) {
		const s = refSigOn();
		if (s) { refArms3D(r, s.kind, (frame - s.at) / s.n); }
	}

	// Appeals. After a close call, two or three of the side that wanted it put an arm up and turn to the referee: the
	// defenders when the flag goes up for offside or a goal against them goes to VAR, the attackers when a shot comes
	// down off the bar onto the line or a man is leant on in the box and nothing is given. A hot-head among them
	// (temperOf 75 or more, as 29a counts it) runs at the referee, while play is stopped. Drawn only (the figures'
	// arms, facing and a drawn offset): nothing in the match moves, so no result changes.
	const APPEAL_T = 80;
	const appealStats = { n: 0, runs: 0, last: null };   // (for the tests)
	function appeal (t, kind, at) {
		if (bulkSim || tut || shoot || !(t === 0 || t === 1) || !at) { return []; }
		const L = appealStats.last;
		if (L && frame >= L.at && frame - L.at < 120) { return []; }   // one at a time: not a forest of arms every duel
		const stopped = freeze > 0 || state === "goal" || !!setPiece;
		const who = outfield(t).filter(p => p !== ball.owner && !isDown(p) && !(p.flare > 0)).sort((a, b) => dist(a, at) - dist(b, at)).slice(0, 2 + (frame % 2));
		for (const p of who) { p.appealAt = frame; p.apRun = stopped && temperOf(p) >= 75; p.apStr = p.stride || 0; if (p.apRun) { appealStats.runs++; } }
		appealStats.n++; appealStats.last = { kind, team: t, men: who.length, at: frame };
		const word = { line: "Over the line?", box: "Penalty?" }[kind];
		if (word) { burst(at.x, at.y, word); }
		return who;
	}
	const appealU = p => (p.appealAt === undefined || replayOn() ? -1 : (frame - p.appealAt) / APPEAL_T);
	// Where he looks while he appeals: at the referee (not while he is running on in open play).
	function appealAim3 (p) {
		const u = appealU(p);
		if (u < 0 || u >= 1 || (state === "play" && freeze <= 0 && Math.hypot(p.vx || 0, p.vy || 0) > 1.2)) { return null; }
		const o = officials3[0];
		return Math.atan2(o.y - p.y, o.x - p.x);
	}
	// The hot-head's run at the referee, drawn: out to a yard from him in half a second, a moment there, then back.
	// [ dx, dy, runAmt ] (one array, reused), or null. Up to 160 units: a man across the pitch just shouts.
	const APO3 = [ 0, 0, 0 ];
	function appealOff3 (p) {
		const u = appealU(p);
		if (!p.apRun || u < 0 || u >= 1 || reduceMotion) { return null; }
		const o = officials3[0], dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1, reach = clamp(d - 28, 0, 160);
		const e = u < 0.35 ? smooth3(u / 0.35) : u < 0.7 ? 1 : 1 - smooth3((u - 0.7) / 0.3);
		const spd = u < 0.35 ? reach * 1.5 / (0.35 * APPEAL_T) * Math.sin(Math.PI * u / 0.35) : u >= 0.7 ? reach * 1.5 / (0.3 * APPEAL_T) * Math.sin(Math.PI * (u - 0.7) / 0.3) * 0.6 : 0;
		p.apStr = (p.apStr || 0) + Math.PI * 2 * (0.95 + 0.5 * spd) / 60 * clamp(spd / 0.4, 0, 1) * (frameDt / 16.7);
		APO3[0] = dx / d * reach * e; APO3[1] = dy / d * reach * e; APO3[2] = clamp(spd / 2.6, 0, 1);
		return APO3;
	}
	// The arm: up straight (the right), the other a little out; the hot-head throws the other one out wide as well.
	function appealPose3D (r, p) {
		const u = appealU(p);
		if (u < 0 || u >= 1 || p.fall > 0 || p.slideAI > 0 || p.kickA > 0 || p.dive > 0) { return; }
		const k = clamp(Math.min(u / 0.1, (1 - u) / 0.15), 0, 1), O = OUT3, b = reduceMotion ? 0 : Math.sin(u * 30) * 0.08;
		r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, O(1) * 0.25, k); r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, 2.85 + b, k); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 0.15, k);
		if (p.apRun) { r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, O(0) * 1.1, k); r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 0.7, k); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 0.5, k); }
	}

	// A word before the card. A foul that only just misses a yellow (the card's draw within WORD_BAND of its odds), the
	// first time for that man, gets a word instead: the referee calls him over, a finger up, "last warning". The next
	// such foul from him is a yellow. WORD_K takes a little off the plain yellow's odds so that the card rate stays
	// about where it was (a second word is rare: measured with tests/ref-rate.mjs). The same one draw for the card as
	// before, so with refLive off nothing changes.
	const WORD_K = 0.99, WORD_BAND = 0.6;
	function refWord (off, r, yo) {
		if (!refLive || bulkSim || yo >= 1 || yo <= 0 || off.role === "gk") { return r < yo ? "book" : ""; }
		if (r < yo * WORD_K) { return "book"; }
		if (r >= yo * (WORD_K + WORD_BAND)) { return ""; }
		if (off.warned) { refStats.warnBook++; return "book"; }
		off.warned = true; refStats.warn++;
		return "warn";
	}
	// The word itself: the referee goes to him (as he does to show a card, 42) with his finger up; the man nods, a
	// hand raised (his sorry, 41).
	function refWarnShow (p) {
		if (bulkSim || !p) { return; }
		cardShow = { p, kind: "word", red: false, t: 0, dur: 110 };
		p.sorry = 60;
		refSignal("word", { n: 80, x: p.x, y: p.y, after: 35 });   // (after the whistle and the point for the free kick)
	}

	// Crowding the referee. After a penalty given or a red card, three or four of the side punished run at him and
	// surround him, arms out ("what was that?"), while he backs away with his palms out. If a hot-head is among them
	// (temperOf 80 or more) it goes on, and about one time in three the referee books the loudest one for dissent. Then
	// they walk back to where the restart wants them (the spots the penalty or free kick set) and it is taken.
	// A stoppage of its own (freezeKind "crowd", from update in 27), so the men really run there and back.
	const CROWD_IN = 150, CROWD_BOOK = 110, CROWD_MAX = 330;
	let refCrowdNow = null;   // { men: [ { p, x, y } ], c, ux, uy, n, loud, booked, rest }
	function refCrowd (off, at, rnd = Math.random) {
		if (refCrowdNow && !refCrowdOn()) { refCrowdNow = null; }   // one left over from a stoppage cut short
		if (!refLive || bulkSim || tut || shoot || refCrowdNow || state !== "play" || !at || freezeKind === "stretcher" || freezeKind === "walk") { return null; }
		const t = off.team, pool = outfield(t).filter(p => !isDown(p) && !(p.flare > 0) && p !== ball.owner).sort((a, b) => dist(a, at) - dist(b, at));
		const men = pool.slice(0, N === 11 ? 3 + (frame % 2) : 2);
		if (men.length < 2) { return null; }
		// He backs away from the side they come from.
		let mx = 0, my = 0;
		for (const p of men) { mx += p.x - at.x; my += p.y - at.y; }
		const ml = Math.hypot(mx, my) || 1;
		const loud = men.reduce((a, p) => (temperOf(p) > temperOf(a) ? p : a));
		refCrowdNow = { men: men.map(p => ({ p, x: p.x, y: p.y, moaned: false })), c: { x: at.x, y: at.y }, ux: -mx / ml, uy: -my / ml, n: 0, loud: temperOf(loud) >= 80 && rnd() < 0.35 ? loud : null, booked: null, rest: Math.max(freeze, 50) };
		freeze = 1; freezeKind = "crowd";
		refStats.crowd = (refStats.crowd || 0) + 1;
		refSignal("calm", { n: CROWD_IN - 40, x: at.x - refCrowdNow.ux * 60, y: at.y - refCrowdNow.uy * 60, after: 40 });   // (after the point to the spot)
		return refCrowdNow;
	}
	// Where the referee is in it: backing off, a third of a unit a frame for the first two seconds.
	const CRAT = { x: 0, y: 0 };   // (one object, reused: the drawing asks every frame)
	function refCrowdAt (C = refCrowdNow) { const b = Math.min(C.n, 120) * 0.35; CRAT.x = clamp(C.c.x + C.ux * b, 30, FW - 30); CRAT.y = clamp(C.c.y + C.uy * b, 30, FH - 30); return CRAT; }
	const refCrowdOn = () => (refCrowdNow && freeze > 0 && freezeKind === "crowd" ? refCrowdNow : null);
	function stepRefCrowd () {
		const C = refCrowdNow;
		if (!C) { freeze = 0; return; }
		C.n++;
		const { x: ax, y: ay } = refCrowdAt(C), back = C.n >= CROWD_IN;
		let home = 0;
		for (let i = 0; i < C.men.length; i++) {
			const m = C.men[i], p = m.p;
			if (!players.includes(p)) { home++; continue; }
			// A slot round him on their side: spread over a half circle, 34 out (a little more than the 26 they keep).
			const base = Math.atan2(-C.uy, -C.ux), a = base + (i - (C.men.length - 1) / 2) * 0.75;
			const tx = back ? m.x : ax + Math.cos(a) * 34, ty = back ? m.y : ay + Math.sin(a) * 34;
			const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), spd = BASE_SPD * (back ? 0.9 : clamp(d / 150, 1.1, 1.8));   // (a man further off sprints)
			if (d <= spd) { p.x = tx; p.y = ty; p.vx = p.vy = 0; if (back) { home++; } }
			else { p.vx = dx / d * spd; p.vy = dy / d * spd; p.x += p.vx; p.y += p.vy; }
			const face = back && d > spd ? Math.atan2(dy, dx) : Math.atan2(ay - p.y, ax - p.x);
			p.dir = turnToward(p.dir, face, 0.25);
			if (!back && !m.moaned && d < 50) { m.moaned = true; p.moan = 70; }   // arms out at him (41)
		}
		if (C.n === CROWD_BOOK && C.loud && players.includes(C.loud)) { C.booked = refBook(C.loud, "dissent"); refStats.crowdBook = (refStats.crowdBook || 0) + 1; }
		if (C.n === CROWD_BOOK && C.loud) { C.loud.moan = 70; }
		if ((back && home === C.men.length) || C.n > CROWD_MAX) {
			for (const m of C.men) { if (players.includes(m.p)) { m.p.x = m.x; m.p.y = m.y; m.p.vx = m.p.vy = 0; } }
			refCrowdNow = null;
			freeze = C.rest; freezeKind = "free";
			return;
		}
		freeze = 1;
	}

	// The clock, in his body language: a look at his watch every couple of seconds in the last few seconds of added
	// time, and at the whistle for half time and full time, arms crossed over his head and then a point to the tunnel.
	let refWas = "";
	function refClock () {
		if (bulkSim || tut || shoot) { refWas = state; return; }
		if ((state === "half" || state === "full") && (refWas === "play" || refWas === "goal")) { refSignal("time", { n: 150, x: TUNNEL_X, y: TUNNEL_Y }); }
		else if (state === "play" && freeze <= 0 && stall > 0 && stall < 5 && !refSigOn() && frame % 120 === 0) { refSignal("watch", { n: 60 }); }
		refWas = state;
	}

	// The added time on the fourth official's board. The broadcast's board (45) always showed it; now he holds up his
	// electronic board too (the substitution board, 45a), "+" in one window and the minutes in the other, for eight
	// seconds. The crowd reacts to the number: the side ahead's fans whistle (and groan at a long one), the side
	// behind's cheer it, louder the more minutes and in the second half. Sound, the stands and the board: no result changes.
	const ADD_SHOW = 480;
	let add3 = null;   // { n, until (frame), key (what the board's canvas shows) }
	let addedReact = null;   // (for the tests) { h, n, ahead, behind, g }
	function addedBoard3D (h, n) {
		if (bulkSim || tut || shoot) { return; }
		add3 = { n, until: frame + ADD_SHOW, key: `add|${n}` };
		const ahead = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1, g = clamp(n / 4, 0.35, 1.25) * (h === 0 ? 0.55 : 1);
		addedReact = { h, n, ahead, behind: ahead < 0 ? -1 : 1 - ahead, g };
		if (ahead < 0) { return; }   // level: nobody minds
		const endA = ahead === homeSide ? 0 : 1, endB = 1 - endA, m = crowdMood;
		// The side ahead: whistles for the end of it, a groan at a long one.
		fanJeer(endA, g);
		if (endA === 0) { m.home = Math.min(m.home, -0.35 * g); if (n >= 4) { groan(); } } else { m.away = Math.min(m.away, -0.35 * g); if (n >= 4) { fanBoo(1, 0.6 * g); } }
		// The side behind: a cheer, and a chant to push for one more.
		if (endB === 0) { roar(0.3 + 0.25 * g); m.home = Math.max(m.home, 0.6 * g); } else { awayCornerCheer(); m.away = Math.max(m.away, 0.6 * g); }
		if (typeof feelChant3D === "function" && feel) { feelChant3D(endB, "call", clamp(0.6 + 0.3 * g, 0, 1)); }
	}
	const addedUp3 = () => !!add3 && frame < add3.until && frame >= add3.until - ADD_SHOW - 2 && state !== "intro";
	// Paints the board for the added time (when that is what it shows) and holds it up; true when it did.
	function addedPaint3 (B) {
		if (!addedUp3()) { return false; }
		if (B.key !== add3.key) {
			B.key = add3.key;
			const g = B.cv.getContext && B.cv.getContext("2d");
			if (g) {
				const w = B.cv.width, h = B.cv.height;
				g.fillStyle = "#020202"; g.fillRect(0, 0, w, h);
				g.font = "800 84px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
				g.fillStyle = "#33ff4e"; g.fillText("+", w * 0.235, h / 2 + 4, w * 0.44); g.fillText(String(add3.n), w * 0.765, h / 2 + 4, w * 0.44);
				g.fillStyle = "#000000"; g.fillRect(w * 0.47, 0, w * 0.06, h);   // the frame between the two windows
				g.fillStyle = "rgba(0, 0, 0, 0.45)";   // the LEDs' grid
				for (let x = 0; x < w; x += 4) { g.fillRect(x, 0, 1, h); }
				for (let y = 0; y < h; y += 4) { g.fillRect(0, y, w, 1); }
				B.tex.needsUpdate = true;
			}
		}
		return true;
	}
