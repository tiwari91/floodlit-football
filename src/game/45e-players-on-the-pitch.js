	/* ---------- players on the pitch: how they take a miss, a goal, the end ----------
	   Their body language through a match, on the 3D figures. Most of it is drawing only (plOff leaves all of that
	   out, for the checks that a seeded match is the same with it or without it): nothing here draws on Math.random
	   or moves a man. The parts that change a match (time-wasting late on, diving) only happen with plLive on: in a
	   match always, in the test mode only when a check asks (as refLive, 42b). A simulated match (bulkSim) never
	   reaches any of it. */
	let plOff = false;
	const pl5 = { miss: 0, big: 0, clap: 0, celeb: [], point: 0 };   // counted for the tests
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
	function crouch3 (r, c, k) {
		if (c > 0) {
			r.hips.position.y = lerp3(r.hips.position.y, 9.6, c);
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = lerp3(r.hip[i].rotation.z, 1.45, c); r.kn[i].rotation.z = lerp3(r.kn[i].rotation.z, -2.25, c); r.an[i].rotation.z = lerp3(r.an[i].rotation.z, 0.75, c); r.hip[i].rotation.x = lerp3(r.hip[i].rotation.x, OUT3(i) * 0.18, c); }
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.35, c);
		}
		if (k > 0) {
			r.hips.position.y = lerp3(r.hips.position.y, 9.2, k);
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
		const h = C.hero;
		const pile = Math.max(clamp(h.kneel || 0, 0, 1), C.mood === "wild" || (C.style === 1 && C.kneelAt >= 0 && T - C.kneelAt < 200) ? 0.7 : 0);   // (after a knee slide, or a late winner: they pile on)
		if (p !== h && p.team === h.team && pile > 0.4 && (p.hug || 0) > 0.2) {
			const w = clamp(p.hug, 0, 1) * pile;
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.75, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.25, w);   // bent right over him
			r.hips.position.y -= 1.6 * w;
			for (let i = 0; i < 2; i++) { r.kn[i].rotation.z -= 0.45 * w; r.hip[i].rotation.z += 0.35 * w; }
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
	}
