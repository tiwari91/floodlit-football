	/* ---------- players on the pitch: how they take a miss, a goal, the end ----------
	   Their body language through a match, on the 3D figures. Most of it is drawing only (plOff leaves all of that
	   out, for the checks that a seeded match is the same with it or without it): nothing here draws on Math.random
	   or moves a man. The parts that change a match (time-wasting late on, diving) only happen with plLive on: in a
	   match always, in the test mode only when a check asks (as refLive, 42b). A simulated match (bulkSim) never
	   reaches any of it. */
	let plOff = false;
	const pl5 = { miss: 0, big: 0, clap: 0 };   // counted for the tests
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
	}
