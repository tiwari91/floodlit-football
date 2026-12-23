	/* ---------- the replay ----------
	   The last few seconds of play are kept: every player's position and pose, the ball and the
	   officials. After a goal in the 3D view, the celebration gives way to an instant replay of the
	   build-up, in slow motion, from another angle (high behind the goal, or low at the side of it),
	   then back to the scorer and the restart. Any key or tap skips it, as it does the celebration.
	   The match clock is stopped throughout, as it is for any goal. */
	const REC_F = [ "x", "y", "dir", "stride", "runAmt", "vx", "vy", "kickA", "kickPow", "jump", "slideAI", "fall", "dive", "diveSide", "throwA", "idlePh", "shuf", "celebA", "kneel", "sulk", "celebK", "hug", "windUp", "windN", "kickLoft", "lungeCd", "diveCd", "plant", "pokeA", "diveHit", "diveL", "diveH", "diveX", "diveY", "diveK" ];
	const REC_N = 360, REC_P = 24, REC_W = REC_P * REC_F.length + 5 + 15 + 2;   // frames kept, players, floats a frame (the ball, the officials, who has it and who last touched it)
	const REPLAY_AT = 280, REPLAY_BENCH = 220, REPLAY_BEFORE = 150, REPLAY_AFTER = 28, REPLAY_SPEED = 0.64;
	const REPLAY_FR = Math.round((REPLAY_BEFORE + REPLAY_AFTER) / REPLAY_SPEED);   // frames on screen
	const rec = { buf: null, who: new Array(REC_N), head: 0, n: 0 };
	let replay = null;   // { end, len, left (frames still to record), angle, goalX, shotY }
	function recordFrame () {
		if (!rec.buf) { rec.buf = new Float32Array(REC_N * REC_W); }
		const b = rec.buf, o0 = rec.head * REC_W, NF = REC_F.length;
		rec.who[rec.head] = players;
		for (let i = 0; i < players.length && i < REC_P; i++) {
			const p = players[i], o = o0 + i * NF;
			for (let k = 0; k < NF; k++) { b[o + k] = +p[REC_F[k]] || 0; }
			if (p.lunge > 0 && i === ctrl) { b[o + 10] = 1; }   // your slide shows as a slide
		}
		const ob = o0 + REC_P * NF;
		const sf = saveFlight(frame - (ball.saved ? ball.saved.at : 0)), fly = sf && sf.over < 0 ? sf : null;   // a save: the ball as it is shown, on into the gloves
		b[ob] = fly ? fly.x : ball.x; b[ob + 1] = fly ? fly.y : ball.y; b[ob + 2] = fly ? fly.z : ball.z || 0; b[ob + 3] = ball.vx; b[ob + 4] = ball.vy;
		officials3.forEach((f, k) => { const q = ob + 5 + k * 5; b[q] = f.x; b[q + 1] = f.y; b[q + 2] = f.dir; b[q + 3] = f.stride; b[q + 4] = f.runAmt; });
		b[ob + 20] = players.indexOf(ball.owner); b[ob + 21] = players.indexOf(ball.lastBy);   // -1: nobody
		rec.head = (rec.head + 1) % REC_N;
		rec.n = Math.min(REC_N, rec.n + 1);
	}
	// Called every simulated frame: keep recording during play, and for a moment after a goal (the
	// ball into the net), then hold the clip.
	function stepReplay () {
		if (state === "play") { recordFrame(); return; }
		if (state === "goal" && replay && replay.left > 0) {
			recordFrame();
			if (--replay.left === 0) { replay.end = (rec.head - 1 + REC_N) % REC_N; replay.len = Math.min(rec.n, REPLAY_BEFORE + REPLAY_AFTER); }
		}
	}
	// A goal: plan a replay if the 3D view is on and there is enough of the build-up to show.
	function cueReplay (scorer) {
		replay = null;
		if (!view3D() || !G3.renderer || threeFailed || rec.n < 60 || mode === "tutorial") { return 0; }
		replay = { left: REPLAY_AFTER, end: -1, len: 0, angle: (score[0] + score[1]) % 3, goalX: scorer === 0 ? FW : 0, shotY: ball.y };
		return REPLAY_FR;
	}
	// After a run to the bench (style 7) the replay waits until the celebration on the touchline has been seen.
	const rpAt = () => REPLAY_AT + (celeb && celeb.style === 7 ? REPLAY_BENCH : 0) + (varCheck ? VAR_LEN + 40 : 0);   // and after a VAR check (21a)
	const replayOn = () => !!(replay && replay.len > 0 && state === "goal" && celeb && celeb.t >= rpAt() && celeb.t < rpAt() + REPLAY_FR && goalTimer > 70 && view3D());
	// Where the clip is: a fractional frame, 0 at the start. The build-up runs a little quicker, then the
	// last second or so (the shot and the ball going in) slows right down for the angle from behind the goal;
	// the whole thing still fits the time the plain slow motion took.
	const RP_FAST = 0.85, RP_SLOW = 0.45;
	const rpTail = () => Math.min(60, Math.floor(replay.len * 0.4));
	const replayPos = () => {
		const u = celeb.t - rpAt(), lead = replay.len - rpTail(), head = lead / RP_FAST;
		return clamp(u < head ? u * RP_FAST : lead + (u - head) * RP_SLOW, 0, replay.len - 1.001);
	};
	// Put the recorded moment onto the players, the ball and the officials for drawing; returns
	// the function that puts everything back.
	function applyReplay (clip = replay, f = replayPos(), spd = REPLAY_SPEED) {
		const i0 = Math.floor(f), t = f - i0, NF = REC_F.length, b = rec.buf;
		animLag = -t;   // the recorded timers are frame i0's: the picture is t of a frame on from them
		animBase = 1e6 + i0;   // (and the drawing's clock runs along the clip: see animNow3)
		const row = k => (clip.end - (clip.len - 1 - k) + REC_N * 2) % REC_N;
		const r0 = row(i0), r1 = row(Math.min(clip.len - 1, i0 + 1)), who = rec.who[r0] || players;
		const keep = [], keepPlayers = players, keepCtrl = ctrl;
		const lerpA = (a, c) => a + Math.atan2(Math.sin(c - a), Math.cos(c - a)) * t;
		who.forEach((p, i) => {
			if (i >= REC_P) { return; }
			const saved = {};
			for (const k of REC_F) { saved[k] = p[k]; }
			saved.lunge = p.lunge; keep.push([ p, saved ]);
			const a = r0 * REC_W + i * NF, c = r1 * REC_W + i * NF;
			REC_F.forEach((k, j) => { p[k] = b[a + j]; });
			p.x = b[a] + (b[c] - b[a]) * t; p.y = b[a + 1] + (b[c + 1] - b[a + 1]) * t;
			p.dir = lerpA(b[a + 2], b[c + 2]); p.stride = b[a + 3] + (b[c + 3] - b[a + 3]) * t;
			p.lunge = 0;
		});
		const ob0 = r0 * REC_W + REC_P * NF, ob1 = r1 * REC_W + REC_P * NF;
		const keepBall = [ ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.owner, ball.lastBy ];
		ball.x = b[ob0] + (b[ob1] - b[ob0]) * t; ball.y = b[ob0 + 1] + (b[ob1 + 1] - b[ob0 + 1]) * t; ball.z = b[ob0 + 2] + (b[ob1 + 2] - b[ob0 + 2]) * t;
		ball.vx = b[ob0 + 3] * spd; ball.vy = b[ob0 + 4] * spd;
		// Who had it then, not now: the ball is drawn at the feet or in the gloves of the man holding it, so the
		// keeper picking it out of the net must not carry it through the replay.
		ball.owner = who[b[ob0 + 20]] || null; ball.lastBy = who[b[ob0 + 21]] || null;
		const keepOff = officials3.map(o => [ o.x, o.y, o.dir, o.stride, o.runAmt ]);
		officials3.forEach((o, k) => { const q = ob0 + 5 + k * 5, q1 = ob1 + 5 + k * 5; o.x = b[q] + (b[q1] - b[q]) * t; o.y = b[q + 1] + (b[q1 + 1] - b[q + 1]) * t; o.dir = b[q + 2]; o.stride = b[q + 3]; o.runAmt = b[q + 4]; });
		players = who; ctrl = -1;
		return () => {
			animLag = 0; animBase = null;
			for (const [ p, saved ] of keep) { Object.assign(p, saved); }
			[ ball.x, ball.y, ball.z, ball.vx, ball.vy, ball.owner, ball.lastBy ] = keepBall;
			officials3.forEach((o, k) => { [ o.x, o.y, o.dir, o.stride, o.runAmt ] = keepOff[k]; });
			players = keepPlayers; ctrl = keepCtrl;
		};
	}
	// The replay's camera: high in the stand behind the goal looking back up the pitch, or low at
	// the side of the goal looking across it. It follows the ball (with reduced motion it holds still).
	function replayShot (out) {
		const sw = endsSwapped(), gx = sw ? FW - replay.goalX : replay.goalX, side = gx > FW / 2 ? 1 : -1;
		const bx = sw ? FW - ball.x : ball.x, by = ball.y, bh = Math.max(0, ball.z || 0) * Z3;
		out.kind = "replay" + replay.angle;
		// Every angle frames the ball and the goal together, looking down on the grass: the eye is high enough that
		// the far stand tops the picture (a low lens looking level gave half a screen of sky), the lens turns only
		// part of the way after the ball (toward a point between it and the goal) and never up after a ball in the
		// air (bh counts for little), and it zooms so the two fill the width.
		const dB = Math.hypot(bx - gx, by - FH / 2), bhC = Math.min(bh, 60);
		const frame = (t, h, pad) => {
			out.look.set(gx + (bx - gx) * t, h + bhC * 0.25, FH / 2 + (by - FH / 2) * t);
			out.fov = clamp(2 * Math.atan((dB * 0.5 + pad) / Math.max(1, out.eye.distanceTo(out.look))) * 180 / Math.PI, 15, 44);
		};
		if (replayPos() >= replay.len - rpTail()) {
			// The end of it, in slow motion, from behind the goal: over the net and off to the side away from the
			// shot, so the ball comes toward the camera past the keeper and into the goal, the whole frame of the goal
			// in the picture. (It was a lens inside the goal under the bar: the keeper's back, a post and the sky.)
			out.kind = "replayGoal";
			const off = (replay.shotY > FH / 2 ? -1 : 1) * 95;
			out.eye.set(gx + side * (NET + 78), 88, FH / 2 + off);
			if (reduceMotion) { out.look.set(gx - side * 120, 8, FH / 2); out.fov = 36; } else { frame(0.42, 12, 95); keepBallIn(out, bx, bh, by); }
			return out;
		}
		if (replay.angle === 0) {
			out.eye.set(gx + side * (F_END3 + 70), 120, clamp(FH / 2 - (replay.shotY - FH / 2) * 0.35, FH * 0.25, FH * 0.75));
			if (reduceMotion) { out.look.set(gx - side * 140, 8, FH / 2); } else { frame(0.6, 6, 120); }
		} else if (replay.angle === 1) {
			// from the touchline, level with the edge of the area, up on a gantry
			out.eye.set(gx - side * 170, 74, FH + 10);
			if (reduceMotion) { out.look.set(gx - side * 140, 8, FH / 2); } else { frame(0.7, 8, 110); }
		} else {
			// behind-the-striker cinematic angle: low behind the attack looking straight into the goal
			const offY = (replay.shotY < FH / 2 ? -1 : 1) * 55;
			out.eye.set(clamp(bx - side * 195, 30, FW - 30), 56, clamp(by + offY, 60, FH - 60));
			if (reduceMotion) { out.look.set(gx, 14, FH / 2); out.fov = 34; } else { frame(0.32, 12, 85); }
		}
		if (!reduceMotion) { keepBallIn(out, bx, bh, by); }
		return out;
	}
	// The lens hardly tilts up after a ball in the air (or a high ball gave half a screen of sky), but a ball lofted
	// close to a low lens (behind the striker, at the side of the goal) went off the top of the picture: tilt it up,
	// or down, only as far as keeps the ball inside the middle 70% of the picture's height.
	function keepBallIn (out, bx, bh, by) {
		const e = out.eye, l = out.look, half = (out.fov || 36) * Math.PI / 360 * 0.7;
		const dL = Math.max(1, Math.hypot(l.x - e.x, l.z - e.z)), dBl = Math.max(1, Math.hypot(bx - e.x, by - e.z));
		const aB = Math.atan2(bh - e.y, dBl), aL = Math.atan2(l.y - e.y, dL);
		if (aB - aL > half) { l.y = e.y + dL * Math.tan(Math.min(1.2, aB - half)); } else if (aL - aB > half) { l.y = e.y + dL * Math.tan(Math.max(-1.2, aB + half)); }
	}

