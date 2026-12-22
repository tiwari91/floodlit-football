	/* ---------- players on the pitch: how they take a miss, a goal, the end ----------
	   Their body language through a match, on the 3D figures. Most of it is drawing only (plOff leaves all of that
	   out, for the checks that a seeded match is the same with it or without it): nothing here draws on Math.random
	   or moves a man. The parts that change a match (time-wasting late on, diving) only happen with plLive on: in a
	   match always, in the test mode only when a check asks (as refLive, 42b). A simulated match (bulkSim) never
	   reaches any of it. */
	let plOff = false;
	let plLive = !/[?&]test\b/.test(location.search);
	const pl5 = { miss: 0, big: 0, clap: 0, celeb: [], point: 0, waste: [ 0, 0 ], watch: 0, wasteBook: 0, wasted: 0, addMore: 0, diveChances: 0, dives: 0, diveBook: 0 };   // counted for the tests
	// What a man's own ways hang on: his hidden seed name where he has one (main's seedOf, 04), not the name shown.
	const plSeed = p => String((p && (p.seedName || (typeof seedOf === "function" ? seedOf(p) : null) || p.name)) || "");
	const PL_MISS_N = 110, PL_BIG_N = 300, PL_CLAP_N = 90;

	// After a miss (a shot gone out, 28): the shooter crouches with his hands on his head; a big one (from close in,
	// or with the keeper out of his goal) has him down on his knees for a few seconds. The nearest team-mate not
	// already throwing his arms out claps him: "next time". Called as the ball goes out of play.
	function missReact () {
		const p = ball.lastBy;
		if (plOff || bulkSim || tut || shoot || !p || !ball.shot || p.role === "gk" || !players.includes(p)) { return; }
		if (frame - (ball.kickedAt ?? -999) >= 150 || frame - (ball.woodAt ?? -999) < 3) { return; }
		const gx = attackX(p.team), gy = FH / 2, near = Math.hypot(p.x - gx, p.y - gy) < FMT.spot * 1.25;
		const gk = team(1 - p.team).find(q => q.role === "gk"), open = !gk || Math.hypot(gk.x - gx, gk.y - gy) > FMT.box * 0.75;
		const big = near || (open && Math.abs(p.x - gx) < FW * 0.3);
		p.plMiss = frame; p.plMissN = big ? PL_BIG_N : PL_MISS_N; p.plBig = big;
		pl5.miss++; if (big) { pl5.big++; }
		let mate = null, md = 360;
		for (const q of players) {
			if (q.team !== p.team || q === p || q.role === "gk" || q.moan > 0 || isDown(q)) { continue; }
			const d = dist(q, p);
			if (d < md) { md = d; mate = q; }
		}
		if (mate) { mate.plClap = frame + 25; mate.plClapTo = p; pl5.clap++; burst(mate.x, mate.y, "Next time!"); }   // (the claps a moment after: he sees it go wide first)
	}

	// The shape of a moment: eased in over the first part, held, eased out at the end (u: 0 to 1 through it).
	const plEnv = (u, a, b) => clamp(Math.min(u / a, (1 - u) / b), 0, 1);
	// Both hands on his head (measured on the rig as moment's hands on the head, 41), weight w.
	function handsOnHead3 (r, w, chin) {
		for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.3, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.8, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.9, w); }
		r.neck.rotation.z = lerp3(r.neck.rotation.z, chin, w);
	}
	// Down on his haunches, both feet on the grass (c: 0 to 1), or on his knees (k: 0 to 1, after the knee slide's pose, 41).
	// (on his haunches the legs are folded, not upright as on his knees (foldHips3): the hips come down by the joints'
	// rise less what the longer thigh and shin add to the drop to his ankles at these angles, so his toes stay on the grass)
	const HAUNCH_Y3 = 9.6 - SEAT_UP3 + (LEG_K3 - 1) / LEG_K3 * (LEG_A3 * Math.cos(1.45) + LEG_B3 * Math.cos(2.25 - 1.45));
	function crouch3 (r, c, k) {
		if (c > 0) {
			r.hips.position.y = lerp3(r.hips.position.y, HAUNCH_Y3, c);
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = lerp3(r.hip[i].rotation.z, 1.45, c); r.kn[i].rotation.z = lerp3(r.kn[i].rotation.z, -2.25, c); r.an[i].rotation.z = lerp3(r.an[i].rotation.z, 0.75, c); r.hip[i].rotation.x = lerp3(r.hip[i].rotation.x, OUT3(i) * 0.18, c); }
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.35, c);
		}
		if (k > 0) {
			r.hips.position.y = lerp3(r.hips.position.y, foldHips3(9.2), k);
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = lerp3(r.hip[i].rotation.z, 0.05, k); r.kn[i].rotation.z = lerp3(r.kn[i].rotation.z, -1.6, k); r.an[i].rotation.z = lerp3(r.an[i].rotation.z, 0.6, k); r.hip[i].rotation.x = lerp3(r.hip[i].rotation.x, 0, k); }
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.55, k);   // bowed forward over his knees
		}
	}
	// Clapping, hands together in front of his chest (the applause pose, 41), weight w; ph: the beat.
	const CLAP3 = { z: 1.0, x: -0.45, open: 0.3, el: 1.35 };   // (x: the arms turned in across him, measured on the rig)
	function clap3 (r, w, ph) {
		const cl = reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(ph), C = CLAP3;
		for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, C.z, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, 0, w); r.sh[i].rotation.y = lerp3(r.sh[i].rotation.y, OUT3(i) * (C.x + C.open * (1 - cl)), w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, C.el, w); }
	}

	// Celebrations by personality. Each man has his own ways (from his name, as his temper and trait are): a hot-head
	// cups his ear, shushes the crowd or slides on his knees; a fiery one slides, flies to the corner or leaps; a calm
	// one pumps his fist, kisses the badge, bows or opens his arms to the fans; a quick man runs to the corner flag; a
	// playmaker runs to the man who set it up. One favourite of his own is likelier still. Picked with the one draw
	// (u) the plain pick used, so the match that follows is the same (27). (The run to his bench, 7, is drawn after,
	// with its own odds, as before: it makes the stoppage longer, so it is left as it was.)
	// The game does not keep where a man played before (a signing's old club is not kept), so there is no quiet
	// celebration against his old club.
	const CELEB_W = { hot: { 11: 4, 12: 4, 1: 3, 14: 2 }, fiery: { 1: 3, 2: 2, 10: 2 }, calm: { 3: 2, 4: 3, 8: 2, 15: 2, 12: 0.3, 13: 0.3 }, pace: { 2: 4, 13: 2, 14: 2.5 }, poacher: { 3: 2, 12: 2 }, target: { 8: 2, 4: 2 }, playmaker: { 9: 2, 15: 2 }, winner: { 3: 2, 10: 2 } };
	const celebW = [];   // (reused)
	function celebByMan (p, pool, u) {
		if (plOff || !p) { return pool[Math.floor(u * pool.length)]; }
		const t = temperOf(p), mood = t >= 75 ? CELEB_W.hot : t >= 55 ? CELEB_W.fiery : CELEB_W.calm, tw = CELEB_W[p.trait] || null;
		const fav = pool[hashStr(plSeed(p) + "|celeb") % pool.length];
		let sum = 0;
		celebW.length = 0;
		for (const s of pool) { const w = (mood[s] ?? 1) * (tw ? tw[s] ?? 1 : 1) * (s === fav ? 3 : 1); celebW.push(w); sum += w; }
		let x = u * sum;
		for (let i = 0; i < pool.length; i++) { x -= celebW[i]; if (x < 0) { if (pl5.celeb.push(pool[i]) > 40) { pl5.celeb.shift(); } return pool[i]; } }
		return pool[pool.length - 1];
	}
	// After the pick (27): who set it up, for the point.
	function celebAfter (C, mate) {
		if (plOff || !C) { return; }
		C.setUp = mate && mate !== C.hero && C.style !== 9 ? mate : null;
	}
	// The scorer points at the man who set it up, an arm out at him, as he runs off: a second and a bit, early on.
	// (i: his arm on that man's side, as the duels pick it, 41.) And his team-mates pile on: those who reach him as he
	// is on his knees (or just up from his knee slide, or for a late winner) lean over him, arms round him, lower and in.
	function celebPose3 (r, p) {
		const C = celeb;
		if (!C || state !== "goal" || replayOn()) { return; }
		const T = C.t;
		if (p === C.hero && C.setUp && players.includes(C.setUp) && T > 18 && T < 110 && !(p.kneel > 0.3)) {
			const q = C.setUp, d = dist(p, q);
			if (d > 45) {
				const rel = Math.atan2(Math.sin(Math.atan2(q.y - p.y, q.x - p.x) - (p.dir || 0)), Math.cos(Math.atan2(q.y - p.y, q.x - p.x) - (p.dir || 0))), i = rel * (r.mir || 1) > 0 ? 1 : 0;
				const w = plEnv((T - 18) / 92, 0.15, 0.2), side = clamp(Math.abs(rel) / (Math.PI / 2), 0, 1);
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, lerp3(1.6, 0.25, side) + 0.25, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 1.55 * side, w); r.sh[i].rotation.y = lerp3(r.sh[i].rotation.y, 0, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.05, w);
				if (T === 60) { pl5.point++; }
			}
		}
		concedePose3(r, p, C);
		const h = C.hero;
		const pile = Math.max(clamp(h.kneel || 0, 0, 1), C.mood === "wild" || (C.style === 1 && C.kneelAt >= 0 && T - C.kneelAt < 200) ? 0.7 : 0);   // (after a knee slide, or a late winner: they pile on)
		if (p !== h && p.team === h.team && pile > 0.4 && (p.hug || 0) > 0.2) {
			const w = clamp(p.hug, 0, 1) * pile;
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.75, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.25, w);   // bent right over him
			r.hips.position.y -= 1.6 * w;
			for (let i = 0; i < 2; i++) { r.kn[i].rotation.z -= 0.45 * w; r.hip[i].rotation.z += 0.35 * w; }
		}
	}
	// The side that conceded (they already trudge back heads down, 27): their captain claps his hands and then throws
	// his arms out, "Come on!", to lift them; their keeper, the ball fetched, kicks at the grass and stands, hands on
	// his hips. Not after a consolation (nobody minds much) or a late, costly one (they are down on their knees).
	const CAPT_AT = 110, CAPT_N = 165, GK_AT = 150, GK_N = 125;   // (both over before the replay cuts in, 44, at 280)
	function concedePose3 (r, p, C) {
		const lost = 1 - lastScorer;
		if (p.team !== lost || C.mood === "muted" || (C.slump && C.slump.has(p))) { return; }
		const T = C.t;
		const capt = G3.fig && G3.fig.capt ? G3.fig.capt[lost] : null;
		if (p === capt && p.role !== "gk" && T >= CAPT_AT && T < CAPT_AT + CAPT_N) {
			const u = (T - CAPT_AT) / CAPT_N, w = plEnv(u, 0.08, 0.1), clapping = u < 0.5;
			r.spine.rotation.z += 0.28 * (p.sulk || 0) * w; r.neck.rotation.z += 0.75 * (p.sulk || 0) * w;   // his head up again
			if (clapping) { clap3(r, w * plEnv(u / 0.5, 0.1, 0.15), frame * 0.35); }
			else {
				const k = w * plEnv((u - 0.5) / 0.5, 0.12, 0.2), beat = reduceMotion ? 0 : 0.12 * Math.sin(frame * 0.22);
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.6 + beat, k); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 1.25, k); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.6, k); }
				r.spine.rotation.z += 0.1 * k; r.neck.rotation.z += 0.2 * k;
				if (!C.comeOn) { C.comeOn = true; pl5.comeOn = (pl5.comeOn || 0) + 1; burst(p.x, p.y, "Come on!"); }
			}
		}
		if (p.role === "gk" && C.fetched && T >= GK_AT && T < GK_AT + GK_N) {
			const u = (T - GK_AT) / GK_N, still = clamp((1.3 - Math.hypot(p.vx || 0, p.vy || 0)) / 0.8, 0, 1);
			if (u < 0.3) {   // the kick at the grass: the right leg drawn back, then swung through hard
				const k = u / 0.3, sw = reduceMotion ? 0.5 : k < 0.45 ? -smooth3(k / 0.45) : -1 + 2.2 * smooth3((k - 0.45) / 0.55), w = still * plEnv(k, 0.15, 0.25);
				r.hip[1].rotation.z = lerp3(r.hip[1].rotation.z, 0.75 * sw, w); r.kn[1].rotation.z = lerp3(r.kn[1].rotation.z, sw < 0 ? 1.1 * sw : -0.15, w);
				r.kn[0].rotation.z -= 0.25 * w; r.hips.position.y -= 0.6 * w; r.spine.rotation.z -= 0.15 * w;
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.6, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.4, w); }
				if (k > 0.6 && !C.gkKick) { C.gkKick = true; pl5.gkKick = (pl5.gkKick || 0) + 1; }
			} else {   // then hands on his hips, head down
				const w = plEnv((u - 0.3) / 0.7, 0.12, 0.2);
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, -0.25, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.75, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.6, w); r.sh[i].rotation.y = lerp3(r.sh[i].rotation.y, -OUT3(i) * 0.5, w); }
				r.neck.rotation.z -= 0.45 * w;
			}
		}
	}
	const plU = (at, n) => (at === undefined || replayOn() ? -1 : (frame - at) / n);
	// On each footballer's figure, after pose3D and the appeals (42).
	function plPose3D (r, p) {
		if (plOff || p.team < 0 || p.cerP || p.fall > 0 || p.slideAI > 0 || p.kickA > 0 || p.dive > 0 || p.throwA > 0 || (p.lunge > 0 && players.indexOf(p) === ctrl)) { return; }
		const spd = Math.hypot(p.vx || 0, p.vy || 0), still = clamp((1.3 - spd) / 0.8, 0, 1);   // the legs only while he is (nearly) standing
		// The miss: hands on his head straight away; crouched, or (a big one) on his knees, once he has pulled up.
		const um = plU(p.plMiss, p.plMissN || PL_MISS_N);
		if (um >= 0 && um < 1) {
			const n = p.plMissN || PL_MISS_N, e = plEnv(um, 12 / n, 25 / n), legs = e * still;
			if (p.plBig) { const kn = clamp((um * n - 40) / 25, 0, 1); crouch3(r, legs * (1 - kn), legs * kn); } else { crouch3(r, legs, 0); }
			handsOnHead3(r, e, p.plBig ? -0.45 : -0.25);   // looking down at the grass
		}
		// "Next time": a team-mate's claps for him.
		const uc = plU(p.plClap, PL_CLAP_N);
		if (uc >= 0 && uc < 1) { clap3(r, plEnv(uc, 0.12, 0.2), frame * 0.3); r.neck.rotation.z += 0.12 * plEnv(uc, 0.12, 0.2); }
		if (state === "goal") { celebPose3(r, p); }
		if (p.ftPose) { ftPose3(r, p); }
	}

	// Time-wasting late on. In the last ten minutes the side ahead takes its time over its throw-ins, goal kicks and free
	// kicks: the man walks slowly to the ball and stands over it, and the clock runs while he does (the clock stops for a
	// restart otherwise, 27). Longer each time. At the second and third the referee taps his watch at him ("Hurry up");
	// if it goes on he books the man (an outfield one: a keeper here is not booked, 42b's refBook) for time-wasting, and a
	// little goes on the added time: the card counts towards the board (45), or, once it is up, half a minute more.
	// Both sides alike, yours too. Only with plLive (it changes how long the side behind has to play).
	const WASTE = { sp: null, on: false, extra: 0, added: false, n: [ 0, 0 ], booked: [ false, false ] };   // (n, booked: this match)
	const wasteOn = t => plLive && !bulkSim && !tut && !shoot && halfDone && minuteNow() >= 80 && score[t] > score[1 - t];
	function wasteClock (k) {
		if (stall > 0) { stall = Math.max(0, stall - k / 60); } else { timeLeft = Math.max(0, timeLeft - k / 60); }
		pl5.wasted += k;
	}
	function wasteReset () { WASTE.sp = null; WASTE.on = false; WASTE.extra = 0; WASTE.n[0] = WASTE.n[1] = 0; WASTE.booked[0] = WASTE.booked[1] = false; }
	// Each frame play is stopped (update, 27).
	function wasteTick () {
		const sp = setPiece, W = WASTE;
		if (!halfDone && (W.n[0] || W.n[1])) { wasteReset(); }   // a new match
		if (!sp || (sp.kind !== "throw" && sp.kind !== "goalkick" && sp.kind !== "free")) { return; }
		if (W.sp !== sp) {
			W.sp = sp; W.on = wasteOn(sp.team); W.extra = 0; W.added = false;
			if (!W.on) { return; }
			const t = sp.team, n = ++W.n[t], p = sp.taker;
			pl5.waste[t]++;
			W.extra = 40 + 20 * Math.min(n, 3);
			if (restartWalk && restartWalk.p === p) { restartWalk.slow = 0.5; }
			if ((n === 2 || n === 3) && !W.booked[t]) {
				refSignal("watch", { n: 90, after: 20 }); pl5.watch++;
				if (typeof officials3 !== "undefined") { burst(officials3[0].x, officials3[0].y, "Hurry up"); }
			} else if (n >= 4 && !W.booked[t]) {
				if (p && p.role !== "gk" && players.includes(p)) {
					W.booked[t] = true;
					refBook(p, "time-wasting"); pl5.wasteBook++;
					if (stall > 0) { stall += 0.5 * matchLen / 90; pl5.addMore++; }
				} else { refSignal("watch", { n: 90, after: 20 }); pl5.watch++; }   // (the keeper: a tap of the watch; the next outfield man is booked)
			}
		}
		if (!W.on) { return; }
		if (freezeKind === "walk" && restartWalk && restartWalk.slow) { wasteClock(1 - restartWalk.slow); }
		else if (freezeKind === "free" && W.extra > 0) {
			if (!W.added) { W.added = true; freeze += W.extra; }
			W.extra--; wasteClock(1);
		}
	}

	// Diving. Some men are theatrical (about one forward or midfielder in seven: from his seed, as his temper is, so the
	// same man always is; no trait of its own, so the traits and the squads stay as they were). With the ball at the
	// other side's box and a defender on him, now and then such a man goes down without being touched. The
	// referee either waves play on (arms out, the advantage signal, 42b: the ball runs loose) or books him for simulation
	// and gives the defenders an indirect free kick. Rare: tests/ref-rate.mjs counts them. Not your own man while you
	// steer him. Only with plLive.
	const DIVE_ODDS = 0.4, DIVE_BOOK = 0.4, DIVE_GAP = 600;   // (the ball is seldom carried in the box: a chance or two a match, measured)
	const theatrical = p => !!p && (p.role === "fwd" || p.role === "mid") && hashStr(plSeed(p) + "|theatre") % 100 < 15;
	function diveCheck () {
		const o = ball.owner;
		if (!plLive || bulkSim || tut || shoot || state !== "play" || freeze > 0 || setPiece || !o || o.role === "gk" || steered(o) || isDown(o)) { return; }
		if (Math.abs(o.x - attackX(o.team)) > FMT.box + 70 || Math.abs(o.y - FH / 2) > FMT.goal / 2 + FMT.box || frame - (o.diveAt ?? -1e9) < DIVE_GAP || !theatrical(o)) { return; }
		let q = null, qd = 45;
		for (const m of players) { if (m.team !== o.team && m.role !== "gk" && !isDown(m)) { const d = dist(m, o); if (d < qd) { qd = d; q = m; } } }
		if (!q) { return; }
		o.diveAt = frame; pl5.diveChances++;
		if (Math.random() >= DIVE_ODDS) { return; }
		pl5.dives++;
		o.fall = FALL_T; o.vx *= 0.3; o.vy *= 0.3;
		ball.owner = null; ball.vx = o.vx * 1.6; ball.vy = o.vy * 1.6;
		if (typeof appeal === "function") { appeal(o.team, "box", { x: o.x, y: o.y }); }
		if (Math.random() < DIVE_BOOK) {
			pl5.diveBook++;
			sfx("whistle");
			const spot = { x: clamp(o.x, 20, FW - 20), y: clamp(o.y, 20, FH - 20) };
			refBook(o, "simulation");
			if (state === "play") { awardFreeKick(q.team, q, { indirect: true, spot }); }
			$("announce").textContent = `${o.name || "He"} is booked for diving. Indirect free kick to ${q.team === 0 ? "you" : opp.name}.`;
		} else {
			refSignal("adv", { n: 90, x: attackX(o.team), y: o.y });
			burst(o.x, o.y, "Play on");
			$("announce").textContent = `${o.name || "He"} goes down in the box. Play on.`;
		}
	}
	// Each frame (update, 27).
	function plTick () { diveCheck(); }

	// Full time (the walk off, 27, before any trophy ceremony, 44a, which has the pitch to itself). The side that lost:
	// half of them drop to the grass and sit there a while, knees up, head down (a couple lie back). Two pairs swap
	// shirts: one of each side meets the man of the other side nearest him, an arm round him, the shirt pulled up over
	// his head and handed over. Then both sides walk over to their own fans and applaud them (the home side to the near
	// stand in their half, the visitors to their corner of the away end, 43b) before the tunnel. Winners do as before
	// (to the near stand, celebrating); the visitors, winners or not, go to their own end. Drawing only: the match is over.
	const FT_LIMIT = 2400;   // (frames: the walk off's own limit is 900, too short for all this)
	function fullTimePlan (W) {
		if (plOff || !W || W.kind !== "full") { return; }
		W.limit = FT_LIMIT;
		const sw = endsSwapped(), awayX = sw ? 60 : FW - 60, AB = G3 && G3.awayBlock, awayY = AB ? clamp((AB.z0 + AB.z1) / 2, 60, FH - 60) : FH / 2;
		const fansAt = (p, idx) => (p.team === homeSide ? [ clamp(FW / 2 + ((idx % 7) - 3) * 75, 90, FW - 90), FH - 30 - (idx % 3) * 14 ] : [ awayX + (sw ? 1 : -1) * (idx % 3) * 16, clamp(awayY + ((idx % 6) - 2.5) * 30, 40, FH - 40) ]);
		const used = new Set();
		let pairs = 0;
		players.forEach((p, idx) => {
			const r = W.roles.get(p);
			if (!r) { return; }
			[ r.fanX, r.fanY ] = fansAt(p, idx);
			if (r.mood === "celeb" && p.team === homeSide) { r.crowdX = r.fanX; r.crowdY = r.fanY; return; }   // the home side's winners: to their fans, as before
			const lost = r.mood === "disappointed";
			r.ft = lost && idx % 2 === 0 ? "grass" : "fans"; r.hold = 0; r.ftLie = lost && idx % 4 === 0;
			r.stage = "ft";
		});
		// Two shirt swaps: an outfield man of each side with the nearest of the other.
		for (const p of players) {
			if (pairs >= 2) { break; }
			if (p.team !== 0 || p.role === "gk" || used.has(p)) { continue; }
			let q = null, qd = 1e9;
			for (const m of players) { if (m.team === 1 && m.role !== "gk" && !used.has(m)) { const d = dist(m, p); if (d < qd) { qd = d; q = m; } } }
			if (!q || qd > 400) { continue; }
			const a = W.roles.get(p), b = W.roles.get(q);
			if (!a || !b) { continue; }
			used.add(p); used.add(q); pairs++;
			const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
			for (const [ r, o, s ] of [ [ a, q, -1 ], [ b, p, 1 ] ]) { r.stage = "ft"; r.ft = "swap"; r.mate = o; r.mx = mx + s * 9; r.my = my; r.hold = 0; }
		}
		pl5.ft = { pairs, grass: [ ...W.roles.values() ].filter(r => r.ft === "grass").length };
	}
	const FTS = { x: 0, y: 0, s: 0 };   // (one object, reused)
	// Each frame of the walk off for a man in one of these stages: where he heads and how fast; null when he is done
	// with them (on to the tunnel).
	function fullTimeStep (p, r) {
		if (r.stage !== "ft") { return null; }
		r.hold++;
		FTS.x = p.x; FTS.y = p.y; FTS.s = 0;
		p.ftPose = "";
		if (r.ft === "grass") {
			p.vx *= 0.8; p.vy *= 0.8; p.ftPose = r.ftLie ? "lie" : "sit"; p.sulk = Math.min(1, (p.sulk || 0) + 0.05);
			if (r.hold > 200) { r.ft = "fans"; r.hold = 0; p.ftPose = ""; }
		} else if (r.ft === "swap") {
			const d = Math.hypot(r.mx - p.x, r.my - p.y);
			if (r.met === undefined && d > 6 && r.hold < 240) { FTS.x = r.mx; FTS.y = r.my; FTS.s = BASE_SPD * 0.45; }
			else {
				if (r.met === undefined) { r.met = r.hold; }
				const h = r.hold - r.met;
				p.vx *= 0.8; p.vy *= 0.8;
				if (r.mate) { p.dir = turnToward(p.dir, Math.atan2(r.mate.y - p.y, r.mate.x - p.x), 0.15); }
				p.hug = h < 50 ? Math.min(0.9, (p.hug || 0) + 0.06) : Math.max(0, (p.hug || 0) - 0.08);   // an arm round him
				if (h >= 55 && h < 120) { p.celebA = 1; p.celebK = 6; } else { p.celebK = 0; p.celebA = Math.max(0, (p.celebA || 0) - 0.1); }   // the shirt up over his head
				p.ftPose = h >= 120 && h < 170 ? "give" : "";   // and handed over
				if (h >= 170) { r.ft = "fans"; r.hold = 0; p.ftPose = ""; p.hug = 0; if (r.mate && p.team === 0) { pl5.swapped = (pl5.swapped || 0) + 1; } }
			}
		} else if (r.ft === "fans") {
			FTS.x = r.fanX; FTS.y = r.fanY; FTS.s = BASE_SPD * 0.8;   // (a jog: the visitors' end is a long way)
			p.sulk = Math.max(0, (p.sulk || 0) - 0.02); p.kneel = Math.max(0, (p.kneel || 0) - 0.08);
			if (Math.hypot(r.fanX - p.x, r.fanY - p.y) < 22 || r.hold > 900) { r.ft = "clap"; r.hold = 0; }
		} else if (r.ft === "clap") {
			p.vx *= 0.8; p.vy *= 0.8;
			const ax = p.team === homeSide ? p.x : (endsSwapped() ? -100 : FW + 100), ay = p.team === homeSide ? FH + 100 : r.fanY;
			p.dir = turnToward(p.dir, Math.atan2(ay - p.y, ax - p.x), 0.12);
			p.celebA = Math.min(0.85, (p.celebA || 0) + 0.05); p.celebK = 16;   // applauding them (41)
			if (r.hold > 150 + (r.delay % 40)) { r.stage = "tunnel"; r.ft = ""; r.delay = 0; r.mood = "applaud";   /* (then off at a walk, clapping) */ pl5.applaud = (pl5.applaud || 0) + 1; }
		}
		return FTS;
	}
	// The poses the walk off has no figure pose for: sitting on the grass, knees up and forearms on them, head down, or
	// lying back; and the shirt held out to the other man.
	function ftPose3 (r, p) {
		const k = p.ftPose;
		if (!k || !tunnelWalkActive()) { return; }
		if (k === "sit" || k === "lie") {
			r.hips.position.y = 2.6 - SEAT_UP3;
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = 1.35; r.kn[i].rotation.z = -1.7; r.an[i].rotation.z = 0.5; r.hip[i].rotation.x = OUT3(i) * 0.12; }
			if (k === "sit") {
				r.spine.rotation.z = -0.35; r.neck.rotation.z = -0.5;
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 1.0; r.sh[i].rotation.x = OUT3(i) * 0.25; r.el[i].rotation.z = 0.6; }
			} else {
				r.spine.rotation.z = 1.25; r.neck.rotation.z = -0.3;   // flat on his back, staring at the sky
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 2.6; r.sh[i].rotation.x = OUT3(i) * 0.9; r.el[i].rotation.z = 0.3; }
			}
		} else if (k === "give") {
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 1.35; r.sh[i].rotation.x = -OUT3(i) * 0.1; r.el[i].rotation.z = 0.35; }
		}
	}
