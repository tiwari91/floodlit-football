	/* ---------- simulation ---------- */
	// Legs and arms: about one and a half full strides a second at a sprint, fewer
	// when jogging, and the swing eases in and out as a player starts and stops.
	// Cadence rises with speed (a walk is about one stride a second, a sprint about two and a
	// quarter) so the feet keep pace with the ground instead of skating. Moving sideways or
	// backwards he shuffles: shorter, quicker steps with the knees bent.
	function stepLimbs () {
		matchSpeed();
		for (const p of players) {
			const spd = Math.hypot(p.vx, p.vy) * (p.legK === undefined ? 1 : p.legK), g = build(p);   // what his legs show (matchSpeed)
			const fwd = spd > 0.3 ? (p.vx * Math.cos(p.dir) + p.vy * Math.sin(p.dir)) / spd : 1;
			p.shuf = (p.shuf || 0) + ((spd > 0.3 && fwd < 0.35 ? 1 : 0) - (p.shuf || 0)) * 0.15;
			// Waiting for a pass he doesn't stand stock still: small steps to set his feet.
			const settle = receiver === p && spd < 0.5 && !ball.owner ? 1 : 0;
			const moving = Math.max(clamp(spd / 0.4, 0, 1), settle * 0.6);
			// Quick men turn their legs over faster; a dribbler takes short, quick steps on the ball.
			const hz = (0.95 + 0.5 * spd) / g.stride * (1 + 0.35 * p.shuf) * (1 + (A(p, "pac") - 68) * 0.003 + (ball && ball.owner === p ? 0.08 * driD(p) : 0));
			p.stride = (p.stride || 0) + Math.PI * 2 * hz / 60 * moving;
			const target = Math.max(spd < 0.35 ? 0 : Math.min(1, spd / 2.6), settle * 0.22);
			p.runAmt = (p.runAmt || 0) + (target - (p.runAmt || 0)) * 0.12;
			p.idlePh = (p.idlePh || g.seed * 6.28) + 0.028;
			if (p.kickA > 0) { p.kickA--; }
			if (p.pokeA > 0) { p.pokeA--; }
			if (p.plant > 0) { p.plant--; }
			if (p.headHands > 0) { p.headHands--; }
			if (p.fistPump > 0) { p.fistPump--; }
			if (p.moan > 0) { p.moan--; }
			if (p.sorry > 0) { p.sorry--; }
			if (p.heavyT > 0) { p.heavyT--; }
		}
	}

	// Each player is built a little differently: how sharply he turns and how long he strides,
	// fixed per player so a side never moves in lockstep.
	function hashStr (t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h = Math.imul(h ^ t.charCodeAt(i), 16777619); } return h >>> 0; }
	function build (p) {
		if (!p.build) {
			const h = hashStr(p.seedName || p.name || `${p.team}-${p.idx}-${p.num}`);   // (seedName: his hidden key, 04a)
			p.build = { seed: (h % 1000) / 1000, agil: 0.9 + ((h >> 4) % 21) / 100, stride: 0.93 + ((h >> 9) % 15) / 100, left: (h >> 13) % 5 === 0 };
		}
		// His running style: how high and wide he carries his arms, how much he bounces, leans and twists.
		if (p.build.arm === undefined) {
			const g = hashStr(`${p.seedName || p.name || `${p.team}-${p.idx}-${p.num}`}|gait`), u = k => ((g >>> (k * 5)) % 31) / 30;
			Object.assign(p.build, { arm: 0.85 + 0.3 * u(0), elbow: -0.12 + 0.3 * u(1), lean: -0.03 + 0.1 * u(2), bounce: 0.8 + 0.4 * u(3), twist: 0.8 + 0.45 * u(4) });
		}
		// His frame: broad or slight.
		if (p.build.girth === undefined) { p.build.girth = 0.95 + 0.1 * (hashStr(`${p.seedName || p.name || `${p.team}-${p.idx}-${p.num}`}|frame`) % 101) / 100; }
		return p.build;
	}

	// Rotate an angle toward a target by at most `rate` radians.
	function turnToward (a, b, rate) {
		const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
		return a + clamp(d, -rate, rate);
	}
	// Turning like a body, not a dial: the turn builds up over a few frames and eases off as he comes round, so a
	// change of mind never snaps him the other way. p.turnV: his turning speed (rad a frame), kept between frames.
	function turnSmooth (p, b, rate) {
		const d = Math.atan2(Math.sin(b - p.dir), Math.cos(b - p.dir));
		const want = clamp(d * 0.3, -rate, rate), v = p.turnAt === frame - 1 ? p.turnV || 0 : 0;   // (turned some other way last frame: from rest)
		p.turnAt = frame;
		p.turnV = v + clamp(want - v, -0.035, 0.035);
		if (Math.abs(d) < Math.abs(p.turnV)) { p.turnV = d; }   // never past the target
		return p.dir + p.turnV;
	}
	const smoothSim = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
	// Where a man without the ball faces. Eyes on the ball when he is slow; the way he runs when he is quick; dropping
	// off, side-on with his eyes on the ball until he is flat out (a backwards sprint looked fake). Every one of these
	// blends into the next by his speed and by where the ball is, with no hard line to flick back and forth across, and
	// he keeps the shoulder he has opened (p.lookSide) while the ball is about straight behind him, so he never swaps
	// sides in one go. Measured before this: off-ball runners turned one way then back 2-5 times a second.
	function offBallFace (p, sp, marking) {
		const toBall = Math.atan2(ball.y - p.y, ball.x - p.x);
		// (on his speed over the last half second or so: a stride's ups and downs moved the blend and turned him with them)
		p.faceSp = p.faceAt === frame - 1 ? p.faceSp + (sp - p.faceSp) * (sp > p.faceSp ? 0.25 : 0.08) : sp;   // quick to see he is away, slow to think he has stopped p.faceAt = frame;
		if (sp < 0.3 || p.role === "gk") { return toBall; }
		sp = p.faceSp;
		const mv = Math.atan2(p.vy, p.vx), off = Math.atan2(Math.sin(mv - toBall), Math.cos(mv - toBall));
		if (!p.lookSide || Math.abs(off) < Math.PI - 0.4) { p.lookSide = off < 0 ? -1 : 1; }
		const m = Math.sign(off) === p.lookSide || off === 0 ? Math.abs(off) : 2 * Math.PI - Math.abs(off);   // the way round on his side
		const fwd = m * smoothSim(1.3, 1.75, sp);
		const tight = marking && sp < BACKPEDAL_MAX + 0.15 ? 1 - smoothSim(BACKPEDAL_MAX - 0.15, BACKPEDAL_MAX + 0.15, sp) : 0;   // marking in the box, he watches the ball
		const back = (m - SIDE_ON * (1 - smoothSim(TURN_AND_RUN - 0.15, TURN_AND_RUN + 0.15, sp))) * smoothSim(BACKPEDAL_MAX - 0.15, BACKPEDAL_MAX + 0.15, sp);
		const th = (fwd + (Math.max(0, back) - fwd) * smoothSim(1.6, 2.2, m)) * (1 - tight);
		return toBall + p.lookSide * th;
	}

	// far: how far he really has to go (the point he steers at can be a smoothed step ahead).
	function steer (p, tx, ty, spd, far) {
		let dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
		if (d < 7 && (far || 0) > 20) { dx = dx || 0.01; dy = dy || 0.01; d = Math.max(d, 1); }   // on his way somewhere: keep going
		else if (d < 7) {
			if (!ball || dist(p, ball) < 380) { return [ 0, 0 ]; }   // near the play: set, ready
			// In position far from the ball: nobody stands like a statue. Shift about a little, at a walk.
			if (!p.idleT || frame > p.idleT) { p.idleT = frame + 90 + Math.floor(Math.random() * 120); p.idleX = (Math.random() * 2 - 1) * 14; p.idleY = (Math.random() * 2 - 1) * 14; }
			const ix = tx + p.idleX - p.x, iy = ty + p.idleY - p.y, id = Math.hypot(ix, iy);
			return id < 3 ? [ 0, 0 ] : [ ix / id * 0.32, iy / id * 0.32 ];
		}
		const s = spd * Math.min(1, Math.max(d, far || 0) / 26);
		return [ dx / d * s, dy / d * s ];
	}

	// Closing a man down. From a distance he sprints at the spot goal-side of the carrier; coming up to him he slows
	// (a defender who arrives flat out is beaten by one touch), and from there he moves with him: backing off at the
	// carrier's own pace a couple of yards away, between him and the goal, stepping across as he tries to go round.
	// dvx, dvy: the flat-out run at his spot (tx, ty), which this eases into as he gets near; top: his best pace.
	const JOCKEY_FROM = 175, JOCKEY_BY = 85;   // starts to slow this far from the carrier, moving with him by this
	function jockeyVel (p, o, tx, ty, dvx, dvy, top) {
		const d = dist(p, o);
		if (d >= JOCKEY_FROM) { return [ dvx, dvy ]; }
		const k = clamp((JOCKEY_FROM - d) / (JOCKEY_FROM - JOCKEY_BY), 0, 1);
		let wx = o.vx + (tx - p.x) * 0.06, wy = o.vy + (ty - p.y) * 0.06;
		const w = Math.hypot(wx, wy);
		if (w > top) { wx *= top / w; wy *= top / w; }
		return [ dvx + (wx - dvx) * k * (2 - k), dvy + (wy - dvy) * k * (2 - k) ];
	}

	// A slide tackle. He goes to ground at the pace he was running plus the push off his standing leg, and the grass
	// slows him from there, further on a wet pitch (it used to be twice a sprint all the way, from a standing start
	// too). When it is over he is on the grass: SLIDE_UP frames getting to his feet before he can run again.
	const SLIDE_UP = 12;
	// At a stoppage (the per-player step does not run): a slide or lunge ends where he is, without carrying him on,
	// and the get-up runs its course. Their clocks used to stop with play, so a man who slid in and gave the foul lay
	// in the slide pose through the whole free-kick set-up, walked to his mark or into a flare-up lying down.
	function downTick (p) {
		if (p.slideCd > 0) { p.slideCd--; }
		if (p.lungeCd > 0) { p.lungeCd--; }
		if (p.slideAI > 0) { if (--p.slideAI <= 0) { p.upT = SLIDE_UP; } }
		else if (p.lunge > 0) { if (--p.lunge <= 0) { p.upT = SLIDE_UP; } }
		else if (p.upT > 0) { p.upT--; }
	}
	// On the grass (a slide, getting up from one, a fall, a dive): nothing walks him (a flare-up, a set piece's walk to the marks).
	// A keeper's dive, for the drawing and the replay: until the ball reaches him (or goes past), where on
	// the pitch his gloves will meet it (diveX, diveY, diveH up) and how far across it was as he set off (diveL); from
	// then, diveHit = how many frames into the dive that was. The drawn dive is timed from it: full stretch as the ball
	// arrives, then he lands, lies a moment and gets up. diveK: 1 a dive, 2 one he has time to get across to and takes
	// on his feet (0: not settled yet). None of it touches the play.
	const DIVE_UP = 26;   // frames from the ball reaching him until he is back on his feet
	function diveTick (p) {
		if (p.role !== "gk" || p.diveHit > 0) { return; }
		// (The save itself is made at the edge of his reach, a body length out: the ball is shown carrying on to
		// his gloves, saveFlight below, and that is the moment the dive is timed to.)
		if (ball.owner === p || ball.lastBy === p || !shotAt(p)) {
			const sv = ball.saved && ball.saved.by === p && frame - ball.saved.at <= 1 ? ball.saved : null;
			p.diveHit = Math.max(1, 70 - p.diveCd + (sv ? sv.T : 0));
			if (sv) { p.diveX = sv.P[0] + sv.V[0] * sv.T; p.diveY = sv.P[1] + sv.V[1] * sv.T; p.diveH = Math.max(0, sv.P[2] + sv.V[2] * sv.T - 0.5 * GRAV * sv.T * sv.T); }
			if (!p.diveK) { p.diveK = 1; }
			return;
		}
		const v = Math.hypot(ball.vx, ball.vy) || 1, along = ((p.x - ball.x) * ball.vx + (p.y - ball.y) * ball.vy) / v;
		p.diveHit = -Math.max(0.5, (along - saveArm(p)) / v);   // frames until it is at his gloves
		if (ball.pen && ball.pen.gk === p && !ball.pen.saved) { p.diveK = 1; return; }   // a penalty he has guessed wrong, or is beaten by: out to the side he chose
		const t = -p.diveHit;
		p.diveX = ball.x + ball.vx * t; p.diveY = ball.y + ball.vy * t; p.diveH = Math.max(0, (ball.z || 0) + (ball.vz || 0) * t - 0.5 * GRAV * t * t);
		if (!p.diveK && t <= 14) {   // near enough to settle it: what is still left to cover once he has run at it
			const c = Math.cos(p.dir), s = Math.sin(p.dir), left = Math.abs((p.diveY - p.y) * c - (p.diveX - p.x) * s) - Math.abs(p.vy * c - p.vx * s) * t;
			p.diveK = left >= 14 || diveSure(p) ? 1 : 2;
		}
	}
	const DIVE_FAR = 40, DIVE_HIGH = 28;   // further across than this (about 2 m), or higher, and he dives for it
	const diveSure = p => (Math.abs(p.diveL) >= DIVE_FAR || p.diveH >= DIVE_HIGH ? 1 : 0);
	// A keeper takes or parries a ball as it comes within his reach, which is a body length from him. Drawn so, it
	// would jump that far into his hands or turn back off thin air. So the save is noted (where the ball was, how it
	// was moving, T frames more to his gloves), and for those few frames the ball is shown carrying on along its
	// flight (saveFlight); then it is in his gloves, or comes away off them on to where the simulation has it.
	// How far short of level with him his gloves meet it: out in front of him, but beside him at full stretch.
	const saveArm = gk => (Math.abs((gk.x - ball.x) * ball.vy - (gk.y - ball.y) * ball.vx) / (Math.hypot(ball.vx, ball.vy) || 1) > 14 ? 2 : 8);
	function saveMark (gk) {
		const v = Math.hypot(ball.vx, ball.vy);
		const T = v > 2 ? clamp((((gk.x - ball.x) * ball.vx + (gk.y - ball.y) * ball.vy) / v - saveArm(gk)) / v, 0, 3.5) : 0;
		ball.saved = T > 0.3 ? { by: gk, at: frame, P: [ ball.x, ball.y, ball.z || 0 ], V: [ ball.vx, ball.vy, ball.vz || 0 ], T } : null;
	}
	// Where the ball is shown t frames after a save was noted: on along its flight until it reaches the gloves
	// (and held there for a caller that eases it on); null once the save is old, or there was none.
	function saveFlight (t) {
		const s = ball.saved;
		if (!s || t < 0 || t > s.T + 6 || frame - s.at > 12) { return null; }
		const u = Math.min(t, s.T);
		return { x: s.P[0] + s.V[0] * u, y: s.P[1] + s.V[1] * u, z: Math.max(0, s.P[2] + s.V[2] * u - 0.5 * GRAV * u * u), over: t - s.T, by: s.by };
	}
	// On the grass after a dive (landing, lying, getting up): he does not travel.
	const diveDown = p => p.role === "gk" && p.diveCd > 0 && p.diveHit > 0 && 70 - p.diveCd - p.diveHit < DIVE_UP;
	const isDown = p => p.slideAI > 0 || p.upT > 0 || p.fall > 0 || p.dive > 0 || (p.lunge > 0 && players.indexOf(p) === ctrl);
	function slideStep (p, first) {
		if (first || !(p.slideV > 0)) { p.slideV = clamp(Math.max(0, p.vx * Math.cos(p.dir) + p.vy * Math.sin(p.dir)) + 3.2, 4.2, 5.8); }
		else { p.slideV *= cond.wet ? 0.95 : 0.93; }
		movePlayer(p, Math.cos(p.dir) * p.slideV, Math.sin(p.dir) * p.slideV, cond.grip, 9);
	}

	// With the ball in his own box, a marker holds the line with his man rather than following him back out: he
	// stands no further from goal than his back line plus a stride or two (the runner can step offside if he wants
	// to be deeper). Following runners out had the line hovering round the penalty spot with the ball on the six-yard line.
	function holdLine (p, target) {
		if (rel(p.team, ball.x) > FMT.box + 20) { return target; }
		const cap = Math.max(teamShapeInfo(p.team).defX + 25 * Math.sqrt(S), rel(p.team, ball.x) - 10);   // (or level with the ball: a man waiting for the cut-back keeps his marker)
		if (rel(p.team, target[0]) > cap) { target[0] = p.team === 0 ? cap : FW - cap; }
		return target;
	}

	// Nobody reacts on the frame: when the ball is struck, or changes sides, each player carries on as he was for a
	// moment (a fifth of a second or so, his own) before he turns to the new picture. The kicker's teammates saw it
	// coming and are first away; the side that has just lost it is a beat slower; a man far from it has less to read.
	// Without this a whole side changed direction on the same frame, which is the computer showing.
	let seenKick = -1, seenSide = -1;
	function readThePlay () {
		const kicked = ball.kickedAt !== undefined && ball.kickedAt !== seenKick && frame - ball.kickedAt < 3;
		const side = ball.owner ? ball.owner.team : -1, turned = side >= 0 && seenSide >= 0 && side !== seenSide;
		if (ball.kickedAt !== undefined) { seenKick = ball.kickedAt; }
		if (side >= 0) { seenSide = side; }
		if ((!kicked && !turned) || setPiece) { return; }
		const by = kicked ? lastTouch : side;
		for (const p of players) {
			if (p === ball.owner || p.role === "gk" || (p.team === 0 && players.indexOf(p) === ctrl)) { continue; }
			const own = hashStr(`${p.seedName || p.name || `${p.team}-${p.idx}`}|react`) % 5;   // his own speed of mind, 0 to 4 frames
			let rt = 5 + own + Math.min(5, dist(p, ball) / 260) + Math.random() * 3;
			if (kicked && p.team === by) { rt -= 4; }    // his own side's pass: he was expecting it
			if (turned && p.team !== side) { rt += 3; }  // just lost it: a beat to switch on
			p.reactAt = frame + Math.round(rt);
		}
	}

	// Players have weight: they build up to speed over about half a second, and brake or
	// turn harder than they accelerate. Wet or muddy grass takes some grip away.
	const ACC_AI = 0.095, ACC_YOU = 0.22;
	// turn: how much of his push he can put sideways at speed (higher turns tighter).
	function movePlayer (p, dvx, dvy, grip = cond.grip, accMax = ACC_AI, turn = 0.55) {
		let ax = (dvx - p.vx) * grip, ay = (dvy - p.vy) * grip;
		const faster = dvx * dvx + dvy * dvy > p.vx * p.vx + p.vy * p.vy;
		// Turning back at speed, your man has to brake through a plant rather than spin on the spot: the
		// braking is softer (a 180 at full pace takes about a third of a second), nearer the computer's.
		const v0 = Math.hypot(p.vx, p.vy), want0 = Math.hypot(dvx, dvy);
		const reverse = accMax >= ACC_YOU && accMax < 1 && v0 > 1.4 && want0 > 0.3 && (dvx * p.vx + dvy * p.vy) / (want0 * v0) < -0.2;
		const halt = accMax >= ACC_YOU && accMax < 1 && v0 > 0.6 && want0 < 0.3;   // letting go at speed: he pulls up over a couple of strides, not dead on the spot
		if (halt) { ax *= 0.55; ay *= 0.55; }
		// A computer player pulling up from a run plants too (weight back), as yours does when you let go.
		if (accMax < ACC_YOU && v0 > 1.6 && want0 < 0.3 && !(p.plant > 0)) { p.plant = 8; }
		const burst = accMax >= ACC_YOU && accMax < 1 && faster && v0 < 1.6;   // from a standstill he drives off over a few steps, not at full pace at once
		// Quick men get going quicker too; on the ball a good dribbler is sharper off the mark.
		const cap = accMax * (faster ? 1 : 1.7) * (cond.grip / 0.22) * (accMax < 1 ? build(p).agil * (1 + (A(p, "pac") - 68) * 0.005) * (ball && ball.owner === p ? 1 + 0.14 * driD(p) : 1) : 1) * (reverse ? 0.6 : halt ? 0.55 : burst ? 0.5 : 1), a = Math.hypot(ax, ay);
		if (a > cap) { ax *= cap / a; ay *= cap / a; }
		// At speed he can't swing round on the spot: the sideways push is limited, so a turn is a
		// curve that tightens as he slows, and a hard change of direction means plant and cut.
		const v = Math.hypot(p.vx, p.vy);
		if (v > 1 && accMax < 1) {
			const ux = p.vx / v, uy = p.vy / v, along = ax * ux + ay * uy;
			let side = -ax * uy + ay * ux;
			const latCap = cap * clamp(1.9 / v, ball && ball.owner === p ? clamp(turn + 0.15 * driD(p), 0.35, 0.9) : turn, 1);   // turning with the ball: his dribbling
			if (Math.abs(side) > latCap) { side = Math.sign(side) * latCap; }
			ax = along * ux - side * uy; ay = along * uy + side * ux;
			const want = Math.hypot(dvx, dvy);
			if (want > 0.3 && v > 1.4 && (dvx * ux + dvy * uy) / want < -0.2) { p.plant = 14; }   // everyone, yours or the computer's, brakes through the same full plant
		}
		p.vx += ax;
		p.vy += ay;
		p.x = clamp(p.x + p.vx, 12, FW - 12);
		p.y = clamp(p.y + p.vy, 12, FH - 12);
	}

	const SPRINT_DRAIN = 1 / 270, SPRINT_FILL = 1 / 420;   // 4.5 s to empty, 7 s to refill (at 60 fps)
	function sprintUpdate (p, want, moving) {
		if (!Number.isFinite(p.sprintFuel)) { p.sprintFuel = 1; }
		if (p.sprintFuel < 0.05) { p.sprintOut = true; }
		if (p.sprintOut && p.sprintFuel >= 0.25) { p.sprintOut = false; }
		const on = want && !p.sprintOut && moving > 0.1;
		const btn = typeof document !== "undefined" && document.getElementById ? document.getElementById("padSprint") : null;
		const cls = (on ? "on" : "") + (p.sprintOut ? "out" : "");
		if (btn && btn.dataset && btn.dataset.st !== cls) { btn.dataset.st = cls; btn.classList.toggle("on", on); btn.classList.toggle("out", !!p.sprintOut); }
		if (on) {
			// Slower legs (low pace, or tired from too many starts) tire a little sooner.
			// Off the ball the tank lasts longer (about six seconds): a defender covers ground.
			p.sprintFuel = Math.max(0, p.sprintFuel - SPRINT_DRAIN * (1 + Math.max(0, 70 - A(p, "pac")) * 0.01) * (1 - 0.2 * phyD(p)) * (ball && ball.owner === p ? 1 : 0.75));
		} else {
			p.sprintFuel = Math.min(1, p.sprintFuel + SPRINT_FILL * (moving > 0.1 ? 1 : 1.6));
		}
		return on;
	}
	// A small tank under your man, shown while it is being used or refilling.
	function drawSprintBar (p, x, y, w) {
		const f = Number.isFinite(p.sprintFuel) ? p.sprintFuel : 1;
		if (f >= 0.999 && (p.sprintAmt || 0) < 0.05) { return; }
		const h = 4;
		ctx.fillStyle = "rgba(8, 13, 11, 0.75)"; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
		ctx.fillStyle = p.sprintOut ? "#e2594a" : f < 0.3 ? "#f2b52e" : "#7fd49b";
		ctx.fillRect(x - w / 2, y, w * f, h);
	}

	// The direction held (arrows, touch stick, pad), turned from the screen onto the pitch. Reads only.
	function inputVec () {
		let x = 0, y = 0;
		if (keys.has("ArrowLeft")) { x -= 1; }
		if (keys.has("ArrowRight")) { x += 1; }
		if (keys.has("ArrowUp")) { y -= 1; }
		if (keys.has("ArrowDown")) { y += 1; }
		x += stickVec.x + padVec.x; y += stickVec.y + padVec.y;
		if (rotTop) { const t = x; x = y; y = -t; }   // the picture is on its side: down the screen is along the pitch
		if (endsSwapped()) { x = -x; }   // right on screen is towards the other goal now
		return { x, y };
	}
	function humanInput () {
		let { x, y } = inputVec();
		const m = Math.hypot(x, y);
		if (m > 0.2) { steerAt = frame; }
		if (m > 1) { x /= m; y /= m; }
		return { x, y, m: Math.min(1, m), sprint: keys.has("KeyE") || keys.has("ShiftLeft") || keys.has("ShiftRight") || padSprint || padSprintBtn };
	}

	// Frames your man has been left alone (no arrows, no A) while the other side has the ball.
	let handsOff = 0, statsPop = new Set();
	const HANDS_OFF = 20;
	/* ---------- switching men without a jolt ----------
	   When control moves to another of your men he takes over from where he is: he turns into the arrows over a
	   quarter of a second (TAKE_TURN; his run itself bends round as his weight allows, movePlayer),
	   and running on the way he was going he keeps his pace, easing down to yours over half a second (TAKE_PACE).
	   With nothing held a man on the move does not stop dead (p.carry, until you touch the arrows or CARRY_T is up):
	   against their ball he defends by himself at once (the hands-off defending), and otherwise he goes on with his
	   job: the loose ball, or his place in the side's shape. (On the ball he pulls up as when you let go.)
	   The man you leave goes back to the computer from his own run (handBack), not from wherever it last sent him. */
	const TAKE_TURN = 15, TAKE_PACE = 30, CARRY_T = 90;
	let takenBy = null;   // the man the arrows last moved (takeOver)
	// The first frame you have him: note when, and the pace he had. Returns the frames since.
	function takeOver (p, inp) {
		if (takenBy !== p) { takenBy = p; p.ctrlAt = frame; p.carryV = Math.hypot(p.vx, p.vy); p.carry = state === "play" && !setPiece && p.role !== "gk" && p.carryV > 0.8; }   // (a man standing when you get him stays put until you move him)
		const since = frame - p.ctrlAt;
		if (inp.m >= 0.1 || since > CARRY_T || setPiece || p.lunge > 0) { p.carry = false; }
		return since;
	}
	// Nothing held yet on a man just given to you: what he does by himself (inp is filled in as the arrows would be).
	function carryOn (p, inp, since, spdMul, theirs) {
		const set = (dx, dy, m) => { const L = Math.hypot(dx, dy); if (L > 0.01) { inp.x = dx / L * m; inp.y = dy / L * m; inp.m = m; } };
		if (ball.owner === p) { p.carry = false; return; }   // (on the ball he pulls up over a couple of strides, as when you let go: a carrier running on by himself ran into men and out of play)
		if (theirs) { handsOff = Math.max(handsOff, HANDS_OFF - 1); return; }   // he defends as when you leave him alone (below), from the first frame
		const t = ball.owner ? spreadTarget(p, formationTarget(p)) : ball.z > 0 && ball.landX != null ? [ ball.landX, ball.landY ] : interceptPoint(p);
		const dx = t[0] - p.x, dy = t[1] - p.y;
		set(dx, dy, clamp(Math.hypot(dx, dy) / 14, 0, 1) * 0.9);
	}
	// Back to the computer: he heads on from his own run (where he will be in a fifth of a second), at the pace he
	// had, and every idea after that eases in from there (formationTarget's blend, the target smoothing below).
	function handBack (p, spdMul) {
		p.tx = p.x + p.vx * 12; p.ty = p.y + p.vy * 12;
		p.tRaw = [ p.tx, p.ty ]; p.tRawF = frame; p.tKind = "handback"; p.tFrom = null;
		p.effort = clamp(Math.hypot(p.vx, p.vy) / (BASE_SPD * spdMul), 0.58, 1.05);
		p.carry = false;
	}
	function update () {
		windUpBegin();   // a kick from a key press since the last frame
		frame++;
		uxTick();   // action notes: what the last step did, read only (45d)
		stepReplay();
		// The players' own step (below) runs only in open play: at a stoppage a slide in progress ends where he is and he gets up.
		const stopped = state !== "play" || freeze > 0;
		for (const p of players) { if (p.fall > 0) { p.fall--; } if (p.dive > 0) { p.dive--; } if (p.diveCd > 0) { p.diveCd--; diveTick(p); } if (p.throwA > 0) { p.throwA--; } if (p.prepKind && frame - p.prepF > 1) { p.prepKind = null; p.prepT = 0; } if (stopped) { downTick(p); } }
		if (flagCall && --flagCall.t <= 0) { flagCall = null; }
		if (typeof refTick === "function") { refTick(); }   // advantage, and a booking at the next stoppage (42b)
		if (typeof plTick === "function") { plTick(); }   // diving (45e)
		if (typeof stepRedWalkers === "function" && (state === "play" || state === "goal")) { stepRedWalkers(); }
		// The crowd gets louder as the ball nears either goal, and goes up for goals.
		if (ball) {
			// Louder when the home side is bearing down on goal; when the visitors are, the noise
			// tightens into a nervous hum (crowdTense) rather than rising.
			const homeGoalX = homeSide === 0 ? 0 : FW, nearHome = 1 - clamp(Math.abs(ball.x - homeGoalX) / (FW * 0.33), 0, 1), nearAway = 1 - clamp(Math.abs(ball.x - (FW - homeGoalX)) / (FW * 0.33), 0, 1);
			// Build-up: a side in the final third with the ball lifts the noise, more with every pass strung
			// together, the home side's far more than the visitors'.
			const att = ball.owner ? ball.owner.team : -1;
			const buildUp = state === "play" && att >= 0 && rel(att, ball.x) > FW * 0.67 ? (0.3 + 0.06 * Math.min(passStreak[att], 8)) * (att === homeSide ? 1 : 0.4) : 0;
			// Conceding at home: a stunned few seconds, through the celebration and after the restart.
			if (state === "goal" && lastScorer !== homeSide) { crowdHush = 240; } else if (crowdHush > 0) { crowdHush--; }
			const tightLate = state === "play" && minuteNow() >= 80 && Math.abs(score[0] - score[1]) <= 1 ? 0.22 : 0;
			const heatTarget = crowdHush > 0 ? 0.05 : state === "goal" ? (lastScorer === homeSide ? 1 : 0.25) : state === "play" ? Math.min(1, Math.max(nearAway * nearAway * 0.95, nearHome * nearHome * 0.45, buildUp) + tightLate) : 0.1;
			crowdHeat += (heatTarget - crowdHeat) * 0.03;
			// Late on, the side in front keeping the ball gets whistled.
			const lead = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
			if (state === "play" && lead >= 0 && minuteNow() >= 80 && att === lead) { if (++lateHold > 240) { crowdReact("late", lead); } } else if (att >= 0 && att !== lead) { lateHold = 0; }
			crowdTense += ((state === "play" ? Math.min(1, nearHome * nearHome + tightLate) : 0) - crowdTense) * 0.03;
			stepCrowdMood(1 / 60);
			crowd4Tick();   // the crowd at its moments: the build-up, whistles at the referee (37d)
			// Broadcast match-stats lower-third popups at 30', 60', and 80'.
			if (frame <= 5) { statsPop.clear(); }
			if (state === "play" && !tut && !shoot && !bulkSim && freeze <= 0) {
				const mn = minuteNow();
				if ((mn === 30 || mn === 60 || mn === 80) && !statsPop.has(mn)) {
					statsPop.add(mn);
					const lt = $("lowerThird");
					if (!lt || lt.hidden) {
						const tot = Math.max(1, possFrames[0] + possFrames[1]), p0 = Math.round(possFrames[0] / tot * 100);
						const acc = stats.passes ? `${Math.round(stats.completed / stats.passes * 100)}%` : "–";
						caption(`Match stats · ${mn}'`, "stat", `${p0}% – ${100 - p0}% possession`, `Shots ${tally.shots[0]}–${tally.shots[1]} · Pass acc ${acc}`, 0);
					}
				}
			}
		}
		if (fx.length) {
			for (const f of fx) { f.t++; }
			fx = fx.filter(f => f.t < (f.life || 40));
			toastTick();
		}
		if (state === "goal") {
			celebrate();
			varStep();
			if (state !== "goal") { return; }   // VAR ruled it out: play goes on with the free kick
			stepLimbs();
			syncOwnedBall();
			stepBall();
			if (--goalTimer <= 0) {
				banner.hidden = true;
				if (shoot) { state = "play"; nextShootCorner(); return; }
				if (timeLeft <= 0 && stall <= 0) { endMatch(); return; }
				state = "play";
				kickoff(lastConceded);
				// The director cuts to the owner in the directors' box (45c); failing that, the side that conceded is
				// behind: the touchline camera finds their bench, frustrated (45a).
				if (typeof ownerCutDue === "function" && ownerCutDue()) { /* the owner's moment */ }
				else if (score[lastConceded] < score[1 - lastConceded] && typeof benchReact === "function") { benchReact("behind", { team: lastConceded }); }
			}
			return;
		}
		if (tunnelWalkActive()) {
			stepTunnelWalk();
			stepLimbs();
			return;
		}
		if (state !== "play") { return; }
		if (shoot && shoot.next && frame >= shoot.next) { nextShootCorner(); }
		if (freeze > 0 && freezeKind === "review") {
			if (review) { review.n++; }
			// The match stops for the review: everyone pulls up and stands (they had kept their speed, legs frozen mid-stride).
			for (const p of players) { p.vx = p.vy = 0; }
			stepLimbs();
			if (--freeze <= 0) { finishReview(); }
			return;
		}
		if (freeze > 0 && freezeKind === "sub") {
			stepSubWalk();
			stepLimbs();
			return;
		}
		if (freeze > 0 && freezeKind === "stretcher") {
			stepStretcher();
			stepLimbs();
			return;
		}
		if (freeze > 0 && freezeKind === "crowd") {   // players crowding the referee (42b)
			stepRefCrowd();
			stepLimbs();
			syncOwnedBall();
			return;
		}
		if (freeze > 0 && typeof wasteTick === "function") { wasteTick(); }   // the side ahead taking its time late on (45e)
		if (freeze > 0 && freezeKind === "walk") {
			stepWalk();
			stepLimbs();
			syncOwnedBall();
			return;
		}
		if (freeze > 0) {
			freeze--;
			if (frame % 15 === 0) { cpuSubCheck(); }   // play is stopped: a moment for a change
			if (freezeKind === "kickoff") {
				if (freeze === 0) { sfx("whistle"); goFlash = 30; } else if (freeze % 30 === 0) { sfx("tick"); }
			}
			syncOwnedBall();
			return;
		}
		if (goFlash > 0) { goFlash--; }

		if (shoot) { shootTick(); if (state !== "play") { return; } }
		if (!tut && !shoot) {
			if (stall > 0) { stall = Math.max(0, stall - 1 / 60); } else { timeLeft = Math.max(0, timeLeft - 1 / 60); }
			if (!halfDone && timeLeft <= matchLen / 2) { if (!addedDone[0]) { startAdded(0); } else if (stall <= 0) { halfTime(); return; } }
		}
		tutTick();

		if (ball.owner) {
			const st = style[ball.owner.team];
			swing(ball.owner.team, POSS_GAIN * (st === "possession" ? 1.6 : st === "direct" || st === "counter" ? 0.8 : 1));
			possFrames[ball.owner.team]++;
		} else {
			momentum *= 0.998;   // a loose ball lets things settle
		}
		if (momentum > 0.6 && moodZone !== 1) {
			moodZone = 1; toast(`${opp.short} rattled`, "#f2b52e");
		} else if (momentum < -0.6 && moodZone !== -1) {
			moodZone = -1; toast("You're rattled", "#de4f5a");
		} else if (Math.abs(momentum) < 0.4) {
			if (moodZone === -1) { toast("Nerves settling", "#7fd49b"); } else if (moodZone === 1) { toast(`${opp.short} settling`, "#f2b52e"); }
			moodZone = 0;
		}
		crowdLift();
		ownerTick();   // the owner walks out of a heavy defeat (45c)
		feelTick();   // name chants, and fans leaving a heavy defeat (37c)
		if (timeLeft <= 0 && !shoot) { if (!addedDone[1] && !tut) { startAdded(1); } else if (stall <= 0) { endMatch(); return; } }

		if (frame % 120 === 0) { saveLive(); }
		if (frame % 15 === 0) { cpuSubCheck(); }   // changes are made at a stoppage: look often enough to catch a short one
		if (frame % 60 === 0) { tiredNudge(); }
		if (surge && frame >= surge.until) { const t = surge.team; endSurge(); toast(t === 0 ? `${opp.short} have steadied` : "You've steadied", "#eef6ea"); }
		if (surge && frame % 90 === 0) { swing(surge.team, 0.02); }
		if (frame % 60 === 0 && leagueMatch !== undefined) {
			// Late on, the computer chases a game it is losing and sits on a lead.
			const lead = score[1] - score[0], late = timeLeft < matchLen * 0.3;
			// Two down at any time it comes forward; a goal down in the second half too.
			const push = lead < -1 || (lead < 0 && timeLeft < matchLen * 0.5);
			setMentality(1, !late ? (push ? 1 : 0) : lead < -1 ? 2 : lead < 0 ? 1 : lead > 0 ? -1 : 0);
		}
		if (frame % 600 === 300 && leagueMatch !== undefined) { cpuTactics(); }
		if (switchCd > 0) { switchCd--; }
		if (manualLock > 0) { manualLock--; }
		if (autoHold > 0) { autoHold--; }
		// A pass in flight belongs to its receiver until someone touches the ball
		// or it dies; auto-switch stays off meanwhile.
		if (receiver) {
			receiveTimer--;
			// A pass that has died stays his to fetch while he is the nearest of yours to it.
			const dead = Math.hypot(ball.vx, ball.vy) < 1, nearest = dead && outfield(0).every(q => q === receiver || dist(q, ball) > dist(receiver, ball));
			// (Not while the passer winds up: the ball is still at his feet, which read as a dead pass that the
			// passer was nearest to, and the man it was for lost it, and with it the reach to control a firm one.)
			if (!(ball.owner && ball.owner.windUp > 0) && (ball.owner || receiveTimer <= 0 || (dead && !nearest))) { receiver = null; }
		}
		// Once your keeper has played it, control leaves him at once: you never run him out of goal by accident.
		if (human().role === "gk" && ball.owner !== human() && !receiver) {
			const b = bestDefender(human());
			if (b) { ctrl = players.indexOf(b); switchCd = 20; autoHold = AUTO_HOLD; lastSwitchKind = "gk"; flashPlayer(b); }
		}
		// A loose ball arriving at one of yours: you get him (the same "near" switch as in switchToNearest, but
		// also during a switch cooldown or a manual hold, which is when it used to be missed), so you're the one who takes the touch. He has
		// to be the nearest player of either side to it, close to it (within a couple of strides), and
		// clearly nearer than the man you have. Not with Auto switch on Manual only, and not a ball overhead.
		if (!ball.owner && !receiver && autoSwitchMode !== "manual" && (ball.z || 0) < 30 && freeze <= 0 && !setPiece) {
			const me = human(), near = outfield(0).reduce((a, q) => (dist(q, ball) < dist(a, ball) ? q : a), me);
			const dn = dist(near, ball), racing = steeringNow() && dist(me, ball) < dn + 100;   // steering your man in the race for it: his until the team-mate touches it
			const reach = 55 * Math.sqrt(S);
			if (near !== me && !racing && dn < reach && dn + 25 < dist(me, ball) && players.every(q => q.team === 0 || dist(q, ball) > dn - 4)) {
				ctrl = players.indexOf(near); switchCd = 20; autoHold = AUTO_HOLD; manualLock = 0; lastSwitchKind = "near"; flashPlayer(near);
			}
		}
		if (!receiver && !(ball.owner && ball.owner.team === 0) && switchCd <= 0 && manualLock <= 0) { switchToNearest(false); }

		// Nobody presses a keeper holding the ball: both sides drop back into shape.
		const keeperHolds = inHands(ball.owner);
		const chaser1 = keeperHolds || (ball.owner && ball.owner.team === 1) ? null : chaserFor(1);
		// Goal-side of a carrier, `gap` towards the goal team t defends, allowing for where he is going.
		const goalSide = (q, t, gap) => { const gx = t === 0 ? 0 : FW, ax = q.x + q.vx * 6, ay = q.y + q.vy * 6, dx = gx - ax, dy = FH / 2 - ay, d = Math.hypot(dx, dy) || 1, g = Math.min(gap, d * 0.6); return [ ax + dx / d * g, ay + dy / d * g ]; };
		// Showing the man on the ball one way (p.showY: the side of the pitch, +1 or -1 in y, he leaves open): out wide,
		// down the line toward the touchline; anywhere else, onto his weaker foot. He stands a little off the line to
		// goal on the other side, so the way past him is the one he chose (the carrier goes round a man on the side away
		// from him). The 3D jockey stance opens his hips that way (41).
		// Reading the pass: their ball along the grass, and a man (not the one already going for it) who can get to a
		// point on its path before it does, and well before the man it is meant for, steps across into it. Returns the
		// point, or null. (Most passes are past him before he could get there: only a ball into his lane is cut out.)
		const stepIn = p => {
			if (ball.owner || p.role === "gk" || lastTouch === p.team || (ball.z || 0) > 12 || p.kickCd > 0 || p.fall > 0) { return null; }
			const sp = Math.hypot(ball.vx, ball.vy);
			if (sp < 3 || dist(p, ball) > 420 * Math.sqrt(S)) { return null; }
			const to = ball.intended && ball.intended.team !== p.team ? ball.intended : null, tr0 = to ? timeToBall(to) : 999;
			const reach = BASE_SPD * 1.3 * (0.9 + 0.1 * defMul(p));
			let bx = ball.x, by = ball.y, vx = ball.vx, vy = ball.vy;
			for (let t = 1; t <= 50 && t < tr0 - 6; t++) {
				bx += vx; by += vy; vx *= cond.roll; vy *= cond.roll;
				if (Math.hypot(bx - p.x, by - p.y) <= reach * t + 10) { return [ clamp(bx, 12, FW - 12), clamp(by, 12, FH - 12) ]; }
			}
			return null;
		};
		const showY = o => (Math.abs(o.y - FH / 2) > FH * 0.2 ? (o.y > FH / 2 ? 1 : -1) : (build(o).left ? 1 : -1) * (attackX(o.team) === FW ? 1 : -1));
		const showSpot = (p, o, t, gap) => { const g = goalSide(o, t, gap), s = showY(o); p.showY = s; return [ g[0], g[1] - s * Math.min(gap, 20) * 0.4 ]; };
		// The second man: behind the one pressing, on the carrier's line to goal, so beating one
		// defender isn't a walk in on goal. He is picked before the man who helps the press (cover1): covering comes
		// first, and the quickest man to the spot was often the one doubling up on the ball, which left nobody behind.
		// (Set off as their pass is played: defendTarget is the man it is for, until he has it.)
		const tg1 = keeperHolds ? null : defendTarget(1), tg0 = keeperHolds ? null : defendTarget(0);
		const second1 = (() => {
			if (!tg1 || rel(1, tg1.x) > FW * 0.7) { return null; }
			return coverMan(1, coverPool(1, tg1, outfield(1).filter(p => p !== chaser1)), tg1);
		})();
		const cover1 = (() => {
			if (!ball.owner || ball.owner.team !== 0 || keeperHolds) { return null; }
			const c = outfield(1).filter(p => p !== chaser1 && p !== second1 && mayHelp(p, 1)).sort((a, b) => dist(a, ball) * helpOut(a, 1) - dist(b, ball) * helpOut(b, 1));
			return c[0] || null;
		})();

		// Your teammates defend too. When the CPU has the ball, the nearest one
		// covers goal-side of it (and presses if you are out of the play), and the
		// rest pick up the red attackers closest to your goal.
		let cover0 = null, second0 = null;
		if (tg0) {
			const helpers = outfield(0).filter(p => players.indexOf(p) !== ctrl).sort((a, b) => dist(a, ball) * helpOut(a, 0) - dist(b, ball) * helpOut(b, 0));
			// (Your man is the one pressing unless a teammate is nearer the ball than he is: then that teammate goes,
			// and the cover comes from the rest.)
			const goes = tg0 === ball.owner && helpers[0] && mayHelp(helpers[0], 0) && dist(helpers[0], ball) < dist(human(), ball);
			if (goes) { cover0 = helpers[0]; }
			if (rel(0, tg0.x) < FW * 0.7) { second0 = coverMan(0, coverPool(0, tg0, helpers.filter(p => p !== cover0)), tg0); }
			if (tg0 === ball.owner && !cover0) { cover0 = helpers.find(p => p !== second0 && mayHelp(p, 0)) || null; }
		}
		const humanFar = dist(human(), ball) > 120;
		// Each side's short-support player: the nearest outfielder to its ball carrier.
		supporter = [ null, null ];
		if (ball.owner && ball.owner.role !== "gk") {
			const t = ball.owner.team, c = ball.owner;
			supporter[t] = outfield(t).filter(q => q !== c && q !== receiver && !(t === 0 && players.indexOf(q) === ctrl)).reduce((a, b) => (!a || dist(b, c) < dist(a, c) ? b : a), null);
		}
		planRuns(0); planRuns(1);
		stepCornerPlan();
		// A cross: the runs into the box and the defenders going with them (30a). Else a long ball dropping into a
		// box: the two nearest attackers attack the drop, and the two nearest defenders go with them, goal-side.
		const airMen = crossMen();
		if (!airMen.size && !cornerPlan && !ball.owner && ball.z > 4 && ball.landT > 4 && !ball.shot && lastTouch >= 0) {
			const def = 1 - lastTouch, land = { x: ball.landX, y: ball.landY };
			if (rel(def, land.x) < FMT.box + 60 && Math.abs(land.y - FH / 2) < FMT.goal / 2 + FMT.box) {
				const near = t => outfield(t).filter(q => !(t === 0 && players.indexOf(q) === ctrl) && q !== receiver).sort((a, b) => dist(a, land) - dist(b, land)).slice(0, 2);
				for (const q of near(lastTouch)) { airMen.set(q, [ land.x, land.y ]); }
				const back = def === 0 ? -1 : 1;
				near(def).forEach((q, i) => airMen.set(q, [ land.x + back * (i ? 14 : 6), land.y + (i ? (land.y < FH / 2 ? 12 : -12) : 0) ]));
			}
		}
		// The rest of each side without the ball defends together (25a): the back line, the marking, the screen.
		const plans = [ null, null ];
		if (!keeperHolds && !tut && state === "play") {
			for (const t of [ 0, 1 ]) {
				if (!(ball.owner ? ball.owner.team !== t : possTeam === 1 - t)) { continue; }
				const busy = new Set(t === 1 ? [ chaser1, cover1, second1 ] : [ players[ctrl], cover0, second0 ]);
				for (const q of airMen.keys()) { busy.add(q); }
				if (cornerPlan) { for (const q of cornerPlan.role.keys()) { busy.add(q); } }
				plans[t] = defendPlan(t, busy, ball.owner, t === 1 ? chaser1 : players[ctrl]);
			}
		}
		const planKind = p => (plans[p.team] ? plans[p.team].kind.get(p) : undefined), manMarks = p => { const k = planKind(p); return k === "tight" || k === "mark"; };

		// Under autopilot your man nearest the ball chases it as their chaser does, at the same pace.
		const autoChaser = p => autoPilot && players.indexOf(p) === ctrl && !(ball.owner && ball.owner.team === 0);
		readThePlay();
		for (const p of players) {
			p.job = p === chaser1 || autoChaser(p) ? "press" : p === cover1 || p === cover0 ? "cover" : p === second1 || p === second0 ? "second" : planKind(p) || null;   // his job without the ball (for the checks)
			if (p.kickCd > 0) { p.kickCd--; }
			if (p.duelCd > 0) { p.duelCd--; } if (p.barge > 0) { p.barge--; } if (p.tug > 0) { p.tug--; }   // (30 raceDuel)
			if (p.held > 0) { p.held--; p.vx *= 0.965; p.vy *= 0.965; }   // his shirt pulled: held back a little each frame
			if (p.jump > 0) { p.jump--; }
			if (p.lungeCd > 0) { p.lungeCd--; }
			// Your slide runs its course, whatever else is going on: it used to be stepped only where your arrows steer him,
			// so a man who mid-slide became the man a pass was meant for, was sold by a trick or had a tackle miss on him
			// was run about by that instead, drawn in the slide pose all the while (over a second as a pass reached him).
			if (p.lunge > 0 && p.team === 0 && players.indexOf(p) === ctrl && !autoPilot && p !== receiver) {
				p.sold = 0; p.missT = 0;
				slideStep(p, p.lunge === 14);
				if (--p.lunge <= 0) { p.upT = SLIDE_UP; }
				continue;
			}
			// The same for a computer-run man's slide (the receiving run below used to take him over too).
			if (p.slideAI > 0 && !(p.team === 0 && players.indexOf(p) === ctrl && !autoPilot)) {
				if (p.slideCd > 0) { p.slideCd--; }
				p.sold = 0; p.missT = 0;
				slideStep(p, p.slideAI === 12);
				if (--p.slideAI <= 0) { p.upT = SLIDE_UP; }
				continue;
			}
			if (p.windUp > 0 && !windUpStep(p)) { continue; }
			// A standing tackle that missed (contest): his weight is on the leg that went in. He carries on that way for
			// a moment, slowing, before he can turn and go after the man who has gone past him.
			if (p.missT > 0) { p.missT--; movePlayer(p, p.vx * 0.8, p.vy * 0.8); continue; }
			if (p.sold > 0) { p.sold--; movePlayer(p, p.vx * 0.85 + (p.soldX || 0), p.vy * 0.85 + (p.soldY || 0)); continue; }   // sold by a trick (26 skillMove): a moment going the wrong way
			// Down after a slide (slideStep): getting up, going nowhere but where the slide still carries him.
			if (p.upT > 0 && !(p.lunge > 0) && !(p.slideAI > 0)) { p.upT--; if (p.slideCd > 0) { p.slideCd--; } movePlayer(p, 0, 0, cond.grip, 9); continue; }
			// Fouled and on the grass (p.fall): he stays down until he is up, whatever the play does (a foul normally stops
			// play until then, but nothing promises it: a man drawn lying down was being run about by his marking job).
			if (p.fall > 0) { movePlayer(p, 0, 0, cond.grip, 9); continue; }
			const isHuman = p.team === 0 && players.indexOf(p) === ctrl && !autoPilot;
			// Only the player you control slides; leftovers would fire when you next control them.
			if (!isHuman || p === receiver) { p.lunge = 0; }
			if (isHuman) { p.slideAI = 0; }   // an AI slide ends when you take the player over
			if (!isHuman && p.team === 0) {   // handed back to the computer: the sprint eases off and the tank refills
				p.sprintAmt = (p.sprintAmt || 0) * 0.88;
				if (Number.isFinite(p.sprintFuel)) { p.sprintFuel = Math.min(1, p.sprintFuel + SPRINT_FILL); p.sprintOut = p.sprintOut && p.sprintFuel < 0.25; }
			}
			const spdMul = (p.team === 1 ? diff.spd : 1) * (ball.owner === p ? 0.88 + 0.04 * driD(p) : 1) * (p.injured ? 0.8 : 1) * mood(p.team, 0.07) * paceMul(p) * cond.speed * (0.8 + 0.2 * staOf(p)) * (tr(p, "pace") ? 1.05 : 1);
			if (isHuman) { p.humanAt = frame; } else if (p.team === 0) { if (p.humanAt > (p.aiAt ?? -1)) { handBack(p, spdMul); } p.aiAt = frame; }

			// The man a pass is for runs onto it by himself, on either side; for yours the arrows take over on the first touch.
			if ((p === receiver || p === ball.intended) && !ball.owner) {
				const [ tx, ty ] = ball.z > 0 ? meetPoint() : interceptPoint(p);
				const [ dvx, dvy ] = steer(p, tx, ty, BASE_SPD * 1.08);
				movePlayer(p, dvx, dvy, cond.grip, ACC_YOU);
				p.dir = turnToward(p.dir, Math.atan2(ball.y - p.y, ball.x - p.x), 0.3);   // he turns to face the pass over a few frames, not in one
				continue;
			}

			if (isHuman) {
				const inp = humanInput();
				// Just given this man (S, the auto switch, a pass of yours reaching him, a loose ball): see takeOver.
				const since = takeOver(p, inp);
				// A trick of your own (22 humanTrick) runs its course: he goes where the trick takes him, slower while he works it.
				if (p.trickCd > 0) { p.trickCd--; }
				if (p.skill) {
					const sk = p.skill, t = ball.owner === p && frame - sk.f <= 1 ? skillStep(p, sk, { x: attackX(0), y: FH / 2 }) : null;
					if (t) { const dx = t[0] - p.x, dy = t[1] - p.y, L = Math.hypot(dx, dy) || 1, m = sk.t / sk.n < 0.5 ? 0.45 : 1; inp.x = dx / L * m; inp.y = dy / L * m; inp.m = m; inp.sprint = sk.t / sk.n >= 0.5 && inp.sprint; }
					else { p.skill = null; }
				}
				// Press assist: hold A (the Tackle button, or X on a pad; a tap is a tackle) without the ball and your man
				// closes the carrier down by himself, goal-side, then stays tight and jockeys him; a
				// loose ball he runs to meet. The arrows still bend the run, and he sprints by himself
				// while the carrier is well away.
				const o = ball.owner;
				const pressing = pressOn() && o !== p && p.lunge <= 0 && !setPiece && !inHands(o) && p !== receiver && state === "play";
				let faceX = null, faceY = null;
				// Hands off for a third of a second while they have it: he defends by himself, as his
				// teammate covering would (goal-side of the carrier, or dropping off it on a low press,
				// and after a loose ball of theirs), a touch under full pace. Any arrow or A gives him
				// straight back to you.
				const theirs = state === "play" && !setPiece && p !== receiver && p.lunge <= 0 && (o ? o.team === 1 && !inHands(o) : possTeam === 1);
				if (p.carry && inp.m < 0.1) { carryOn(p, inp, since, spdMul, theirs); }
				handsOff = theirs && inp.m < 0.1 && !(pressHeld || touchPress || padPressBtn) ? handsOff + 1 : 0;
				if (handsOff >= HANDS_OFF) {
					const dp = dist(p, ball);
					let tx, ty;
					if (o) {
						const goes = press[0] === "high" ? dp < 480 : press[0] === "low" ? dp < 90 || (rel(0, ball.x) < FW * 0.35 && dp < 200) : dp < 380 * Math.sqrt(S) || (rel(0, ball.x) < FW * 0.5 && dp < 200);
						const k = press[0] === "high" ? 0.12 : press[0] === "low" ? 0.45 : 0.3;
						[ tx, ty ] = goes ? goalSide(o, 0, dp > 70 ? 14 : 6) : [ ball.x + (0 - ball.x) * k, ball.y + (FH / 2 - ball.y) * k ];
						faceX = o.x; faceY = o.y;
					} else {
						[ tx, ty ] = ball.z > 0 && ball.landX != null ? [ ball.landX, ball.landY ] : [ ball.x + ball.vx * 6, ball.y + ball.vy * 6 ];
					}
					const dx = tx - p.x, dy = ty - p.y, L = Math.hypot(dx, dy) || 1, m = clamp(L / 14, 0, 1) * 0.9;
					inp.x = dx / L * m; inp.y = dy / L * m; inp.m = m;
				}
				if (pressing) {
					let tx, ty, d;
					if (o && o.team === 1) {
						d = dist(p, o);
						const gx = 0 - o.x, gy = FH / 2 - o.y, gl = Math.hypot(gx, gy) || 1;
						const lead = Math.min(10, d / 7), gap = d > 60 ? 8 : 20;
						tx = o.x + o.vx * lead + gx / gl * gap; ty = o.y + o.vy * lead + gy / gl * gap;
						faceX = o.x; faceY = o.y;
					} else {
						[ tx, ty ] = ball.z > 0 ? [ ball.landX, ball.landY ] : interceptPoint(p);
						d = Math.hypot(tx - p.x, ty - p.y);
					}
					const dx = tx - p.x, dy = ty - p.y, L = Math.hypot(dx, dy) || 1;
					let ax = dx / L + inp.x * 0.7, ay = dy / L + inp.y * 0.7;
					const al = Math.hypot(ax, ay) || 1;
					ax /= al; ay /= al;
					const m = clamp(L / 14, 0, 1);
					inp.x = ax * m; inp.y = ay * m; inp.m = m;
					inp.sprint = inp.sprint || d > 90;
				}
				// Turn quickly but not instantly, so the body and the ball at your feet sweep
				// round instead of snapping in 45° jumps. Faster without the ball.
				// Lining up a shot at goal: the arrows move the crosshair, and you keep facing the goal.
				const aiming = charging && ball.owner === p && aimY !== null && shotInRange(p);
				if (aiming) {
					p.dir = turnToward(p.dir, Math.atan2(aimY - ball.y, FW + 20 - ball.x), 0.12);
				} else if (faceX !== null && Math.hypot(faceX - p.x, faceY - p.y) < 80) {
					p.dir = turnToward(p.dir, Math.atan2(faceY - p.y, faceX - p.x), 0.35);   // jockeying: eyes on the carrier
				} else if (inp.m > 0.1) { p.dir = turnToward(p.dir, Math.atan2(inp.y, inp.x), (ball.owner === p ? 0.34 : 0.5) * (since < TAKE_TURN ? 0.35 + 0.65 * since / TAKE_TURN : 1)); }   // (a man just given to you turns into the arrows over a quarter of a second)
				// Sprint builds up and eases off rather than switching, and runs on a tank that empties
				// in about four and a half seconds; run it dry and you jog until it has partly refilled.
				const sprinting = sprintUpdate(p, inp.sprint, inp.m);
				p.sprintAmt = (p.sprintAmt || 0) + ((sprinting ? 1 : 0) - (p.sprintAmt || 0)) * 0.12;
				// About 7.3 m/s jogging and 10 flat out. The ball slows you less at a sprint, so a
				// sprinting dribbler edges away from a chaser but a sprinting defender runs him down.
				const onBall = ball.owner === p ? (0.88 + 0.04 * p.sprintAmt) / 0.88 : 1;
				// Calm broadcast pace when jogging, with a clear sprint gear when holding sprint.
				let spd = BASE_SPD * ((ball.owner === p ? 0.88 : 0.92) + (ball.owner === p ? 0.34 : 0.36) * p.sprintAmt) * spdMul * onBall;
				// Running on the way he was going, a man just given to you keeps his pace and eases down to yours (no sudden stride shorter).
				if (since < TAKE_PACE && inp.m > 0.1 && p.carryV > spd) {
					const v = Math.hypot(p.vx, p.vy) || 1, along = (inp.x * p.vx + inp.y * p.vy) / (inp.m * v), k = since / TAKE_PACE;
					if (along > 0.3) { spd = Math.min(BASE_SPD * 1.28 * spdMul, p.carryV * (1 - k) + spd * k); }
				}
				if (setPiece && setPiece.taker === p && ball.owner === p) { spd = 0; }   // at a set piece the arrows only aim
				if (p.role === "gk" && ball.owner === p) {
					spd = 0;   // keeper with the ball: aim with the arrows, then S / W / Q / D
					if (++p.hold > 360 && !setPiece) { gkDistribute(p); }   // the six-second rule
				}
				if (aiming) {
					// Up/down moves the crosshair; you slow to set your feet and only drift forward.
					aimY = clamp(aimY + inp.y * 3.2 * GH, GOAL_T + 5, GOAL_B - 5);
					spd *= 0.35;
					inp.y = 0;
				}
				// Your player answers the keys a little faster than the AI, and stops when you let go:
				// from a run that is a plant, weight back, before he is still. (A slide of yours is stepped above.)
				if (inp.m < 0.1 && Math.hypot(p.vx, p.vy) > 1.6 && !(p.plant > 0)) { p.plant = 8; }
				const grip = Math.max(cond.grip, 0.18) * (inp.m > 0.1 ? 1.3 : 1.7);
				movePlayer(p, inp.x * spd, inp.y * spd, Math.min(0.45, grip), ACC_YOU, ball.owner === p ? 0.64 : 0.85);
				continue;
			}

			if (tut && p.team === 1 && p.role !== "gk") {
				if (p === tut.carrier && ball.owner === p) {
					movePlayer(p, -BASE_SPD * 0.55, 0);   // dribbling at you, slowly
					p.dir = Math.PI;
				} else {
					movePlayer(p, 0, 0);
				}
				continue;
			}
			// Squaring up, or going over to it: the flare-up walks him (29a). A slide he was in still ends (the slider
			// whose foul started it), and he gets up (upT, above) before it walks him anywhere.
			if (inFlare(p)) { if (p.slideCd > 0) { p.slideCd--; } if (p.slideAI > 0 && --p.slideAI <= 0) { p.upT = SLIDE_UP; } continue; }
			// AI slide tackles: a defender alongside the carrier sometimes goes to ground.
			if (p.slideCd > 0) { p.slideCd--; }
			if (p.slideAI > 0) {
				slideStep(p, p.slideAI === 12);
				if (--p.slideAI <= 0) { p.upT = SLIDE_UP; }
				continue;
			}
			const carrier = ball.owner;
			if (carrier && carrier.team !== p.team && p.role !== "gk" && !inHands(carrier) && !(p.slideCd > 0) && dist(p, carrier) < 42 &&
				!(steered(carrier) && frame - (carrier.gotAt || 0) < 22) && Math.random() < 0.008 * slideOdds(p, carrier) * defMul(p) * (p.role === "def" ? 1.4 : 1) * TACKLE_FX[tackling[p.team]].slide * (tr(p, "winner") ? 1.6 : 1)) {
				p.dir = Math.atan2(carrier.y + carrier.vy * 6 - p.y, carrier.x + carrier.vx * 6 - p.x);
				p.slideAI = 12;
				p.slideCd = 120;
				p.slideHit = false;
				continue;
			}

			// Still taking it in (see readThePlay): he carries on as he was, easing off a touch, his eyes going to the ball.
			// (Except, on the side with the ball, a forward or anyone near their line: he never stops watching it, and
			// carrying on past it had him caught offside half as often again.)
			if (frame < (p.reactAt || 0) && !setPiece && p.role !== "gk" && ball.owner !== p && p !== receiver && p !== ball.intended && !airMen.has(p) && !(cornerPlan && cornerPlan.role.has(p))
				&& !(offsideOn() && (ball.owner ? ball.owner.team : lastTouch) === p.team && (p.role === "fwd" || rel(p.team, p.x) > offsideLine(p.team) - 80))) {
				movePlayer(p, p.vx * 0.97, p.vy * 0.97);
				p.dir = turnSmooth(p, offBallFace(p, Math.hypot(p.vx, p.vy), false), 0.2);   // his body as it was (the head finds the ball); turning it to the ball here and back after swung him to and fro on every pass
				continue;
			}
			if (diveDown(p)) { movePlayer(p, 0, 0, cond.grip, 0.45); continue; }   // down after a dive: he slides to a stop where he lands and gets up there
			let target, setRole = false, jock = null;   // jock: the carrier he is closing down (see jockeyVel)
			if (ball.owner === p) {
				target = aiOwnerAct(p);
				if (!target) { continue; }
			} else if (p.role === "gk") {
				target = gkTarget(p); setRole = p.claiming === frame;   // coming for a cross: straight at it, flat out
			} else if (cornerPlan && cornerPlan.role.has(p)) {
				target = cornerTarget(p); setRole = true;
			} else if (airMen.has(p)) {
				target = airMen.get(p); setRole = true;
			} else if ((p === chaser1 || autoChaser(p)) && ball.owner && ball.owner.team !== p.team && !inHands(ball.owner)) {
				// Against a man on the ball he jockeys rather than diving in: goal-side, showing him away from
				// goal, tight when a teammate is covering behind him, a stride off to delay him when he is alone.
				const o = ball.owner, helped = players.some(q => q.team === p.team && q !== p && q.role !== "gk" && rel(p.team, q.x) < rel(p.team, o.x) && dist(q, o) < 130 * Math.sqrt(S));
				// Alone and well out from his goal he gives ground and delays, a few yards off; with cover behind him, on a
				// pressing trigger, in a high press or near his own box he gets tight enough to put a foot in.
				const tight = helped || press[p.team] === "high" || rel(p.team, o.x) < FW * 0.36 || pressTrigger(o);
				target = showSpot(p, o, p.team, helped ? 12 : tight ? 17 : 32); jock = o;
			} else if (p === chaser1 || autoChaser(p)) {
				// Read a ball in the air: run to where it will come down (his own side's pass: perhaps to meet it at chest height).
				// Their ball along the grass: run to where he can meet it, not at where it is (he cuts across its path).
				target = ball.z > 0 ? (lastTouch === p.team ? meetPoint() : [ ball.landX, ball.landY ]) : lastTouch !== p.team && Math.hypot(ball.vx, ball.vy) > 2 ? interceptPoint(p) : [ ball.x + ball.vx * 6, ball.y + ball.vy * 6 ];
			} else if ((jock = stepIn(p))) {
				target = jock; jock = null; setRole = true;
			} else if (p === cover1) {
				const own = { x: FW, y: FH / 2 };
				const k = press[1] === "high" ? 0.16 : press[1] === "low" ? 0.45 : 0.32;
				// Only double-up tight on a high press or near the box; otherwise hold a clean support angle so defenders don't swarm the ball.
				const in1 = (press[1] === "high" || rel(1, ball.x) < FW * 0.32) && dist(p, ball) < pressReach(1, ball.owner) * 0.42 * lvNow().press;
				target = in1 && ball.owner ? showSpot(p, ball.owner, 1, 44) : in1 ? goalSide(ball, 1, 44) : [ ball.x + (own.x - ball.x) * k, ball.y + (own.y - ball.y) * k ];
				if (in1 && ball.owner) { jock = ball.owner; }
			} else if (p === second1 || p === second0) {
				target = coverSpot(p.team ? tg1 : tg0, p.team, p);
			} else if (p === cover0) {
				const own = { x: 0, y: FH / 2 };
				const k = press[0] === "high" ? 0.16 : press[0] === "low" ? 0.45 : 0.32;
				// Your teammate presses if he's nearer the carrier than you; otherwise holds a clean support angle instead of crowding you.
				const dp = dist(p, ball), nearer = dp < dist(human(), ball);
				const reach = pressReach(0, ball.owner), goes = (nearer && dp < reach) || ((press[0] === "high" || rel(0, ball.x) < FW * 0.32) && dp < reach * 0.4);
				target = goes && ball.owner ? showSpot(p, ball.owner, 0, nearer ? 18 : 44) : goes ? goalSide(ball, 0, nearer ? 18 : 44) : [ ball.x + (own.x - ball.x) * k, ball.y + (own.y - ball.y) * k ];
				if (goes && ball.owner) { jock = ball.owner; }
			} else if (planKind(p)) {
				target = plans[p.team].spot.get(p).slice();
				if (manMarks(p) && p.role === "def") { target = holdLine(p, target); }   // goal-side of his man (a midfielder stays out with the man on the edge of the box)
			} else {
				target = spreadTarget(p, formationTarget(p));
			}
			// The CPU carrier dribbles a touch slower than you run, so you can close it down.
			// A keeper facing a shot moves at full stretch; how quickly depends on his handling.
			// Until he goes, he is set and takes quick side steps; the dive itself covers the rest at full stretch. (He used
			// to glide across at dive pace from the moment it was struck, stand in its path and jump straight up for it.)
			const shotIn = p.role === "gk" && shotAt(p), gkDive = shotIn && (p.dive > 0 || Math.abs(target[1] - p.y) <= 18);   // (a ball a step away: across at once to gather it)
			const diving = shotIn ? (gkDive ? 1.4 : 0.72) * (0.85 + 0.15 * defMul(p)) : 0;
			// Real pace: a chaser at full tilt tops out near 10 m/s, and a man with the ball is a touch slower.
			let sprint = diving || (p === chaser1 || autoChaser(p) || p === cover0 || (p === cover1 && press[1] === "high") ? 1.05 : (p === second1 || p === second0) && dist(p, { x: target[0], y: target[1] }) > 36 ? 1.08 : ball.owner === p ? 0.96 : 1);
			if (!diving && p.team === 1 && sprint > 1 && lvNow() !== LEVELS.normal) { sprint *= lvNow().chase; }   // difficulty: how hard they press
			// Off the ball, nobody runs flat out all game: they jog back into shape, stride out
			// when they're well out of position or near the ball, and markers match their runner.
			if (!diving && sprint === 1 && p.role !== "gk") {
				const off = Math.hypot(target[0] - p.x, target[1] - p.y), near = dist(p, ball);
				const ours = ball.owner ? ball.owner.team === p.team : possTeam === p.team;
				// On the ball's side of the game everyone is at it: supporting runs when we have it,
				// getting back into shape when we don't. Only the far side of the pitch takes a breather.
				// Pace grows with how far he is from where he wants to be, never the whole side flat out
				// at once; each player has his own work rate on top.
				const work = p.work || (p.work = 0.88 + ((p.idx * 37 + p.team * 11) % 7) * 0.03);
				let effort = clamp((ours ? 0.62 : 0.58) + off / 430, 0.58, 0.92) * work;
				if (near > 520 && off < 90) { effort = Math.min(effort, 0.58); }
				if (near < 240) { effort = Math.max(effort, 0.88 * work); }
				if (manMarks(p)) { effort = Math.max(effort, (off > 50 ? 1 : 0.82) * work); }
				const kd = planKind(p), pr = rel(p.team, p.x);
				if (kd === "coverline" || (kd === "screen" && off > 60)) { effort = Math.max(effort, 0.97); }
				if (kd === "line") { effort = Math.max(effort, clamp(0.6 + plans[p.team].lineOff / 180, 0.6, 1)); }   // the back line steps up and drops as one
				if (kd === "cut") { effort = Math.max(effort, 0.98); }
				// A recovery run: caught on the wrong side of the ball as they come at us (or a defender ahead of his line), he sprints back.
				if (!ours && plans[p.team] && ((p.role !== "fwd" && pr > rel(p.team, ball.x) + 40 && rel(p.team, ball.x) < FW * 0.6) || (p.role === "def" && pr > plans[p.team].L + 70 * Math.sqrt(S)))) { effort = Math.max(effort, 1.03); p.effort = Math.max(p.effort || 0, 0.9); }
				p.effort = (p.effort || effort) + (effort - (p.effort || effort)) * 0.1;   // no sudden gear changes
				sprint = p.effort;
				if (p.run && p.run.kind === "behind" && ours) { sprint = p.run.burst ? 1.05 : off > 30 ? Math.max(sprint, 0.97) : sprint; }   // up to the shoulder briskly, the burst flat out
			}
			// At a stoppage nobody sprints about: they walk into place, and jog only if well out.
			if (setPiece && !diving && p !== setPiece.taker && p.role !== "gk") {
				const off = Math.hypot(target[0] - p.x, target[1] - p.y);
				sprint = Math.min(sprint, off > 160 ? 0.8 : off > 60 ? 0.5 : 0.34);
			}
			// Attacking a ball in the air (or a corner run once it's struck): flat out, straight at it.
			if (setRole) {
				const live = (!setPiece || (cornerPlan && cornerPlan.running)) && (!cornerPlan || cornerPlan.delivered || cornerPlan.running);
				sprint = live ? crossPace.get(p) || 1.05 : Math.min(sprint, 0.5);
				p.tx = target[0]; p.ty = target[1];
			}
			// Smooth where AI players are heading so they don't twitch as the ball moves.
			if (p.tx === undefined || Math.hypot(target[0] - p.tx, target[1] - p.ty) > 900) { p.tx = target[0]; p.ty = target[1]; }
			// Everyone reads the play at his own speed, so a side never slides across in lockstep.
			const ours = ball.owner ? ball.owner.team === p.team : possTeam === p.team;
			// The shape glides after the ball rather than chasing it; getting back is quicker than pushing on.
			const k = ball.owner === p || p === chaser1 ? 1 : p.run && p.run.kind === "behind" && ours ? (p.run.burst ? 0.3 : 0.15) : p === second1 || p === second0 ? 0.45 : p === cover1 || p === cover0 ? 0.3 : planKind(p) === "line" ? 0.14 : planKind(p) === "coverline" ? 0.22 : planKind(p) === "cut" ? 0.25 : planKind(p) === "screen" || planKind(p) === "mark" ? 0.12 : planKind(p) === "tight" ? 0.2 : (0.03 + ((p.idx * 7 + p.team * 3) % 5) * 0.012) * (ours ? 1 : 1.8);
			p.tx += (target[0] - p.tx) * k;
			p.ty += (target[1] - p.ty) * k;
			let [ dvx, dvy ] = steer(p, diving ? target[0] : p.tx, diving ? target[1] : p.ty, BASE_SPD * spdMul * sprint, Math.hypot(target[0] - p.x, target[1] - p.y));
			if (jock && !diving) { [ dvx, dvy ] = jockeyVel(p, jock, p.tx, p.ty, dvx, dvy, BASE_SPD * spdMul * sprint); }
			movePlayer(p, dvx, dvy, gkDive ? 0.4 : cond.grip, gkDive ? 9 : shotIn ? 0.5 : p.role === "gk" ? 0.16 : ball.owner === p || jock ? 0.13 : ACC_AI);   // a dive is explosive; a man jockeying is on his toes
			// Where he looks: the man on the ball looks where he's going; everyone else keeps his
			// eyes on the ball, backpedalling when he drops off and turning to run only when he must.
			const sp = Math.hypot(p.vx, p.vy);
			if (ball.owner === p) {
				if (sp > 0.6) { p.dir = turnToward(p.dir, Math.atan2(p.vy, p.vx), 0.2); }
			} else {
				p.dir = turnSmooth(p, offBallFace(p, sp, planKind(p) === "tight"), 0.2);
			}
		}

		drainStamina();
		separate();
		if (setPiece && ball.owner === setPiece.taker) {
			// Nobody waits forever: if you haven't taken your corner after 7 seconds, it goes in.
			setPiece.wait = (setPiece.wait || 0) + 1;
			if (setPiece.team === 0 && setPiece.wait > 420) { takeSetPiece(setPiece.taker, false); }
		}
		if (setPiece && ball.owner === setPiece.taker) {
			const R = setPiece.kind === "free" ? fkDist() : 80;
			if (setPiece.wall) { for (const w of setPiece.wall) { if (players.includes(w.p)) { w.p.x = w.x; w.p.y = w.y; w.p.vx = w.p.vy = 0; } } }
			if (setPiece.layoff && players.includes(setPiece.layoff.p)) { const w = setPiece.layoff; w.p.x = w.x; w.p.y = w.y; w.p.vx = w.p.vy = 0; }
			for (const q of players) {
				if (q.team === setPiece.team) { continue; }
				const d = dist(q, setPiece.taker);
				if (d < R) { q.x = clamp(setPiece.taker.x + (q.x - setPiece.taker.x) / (d || 1) * R, 12, FW - 12); q.y = clamp(setPiece.taker.y + (q.y - setPiece.taker.y) / (d || 1) * R, 12, FH - 12); }
			}
		} else if (setPiece && ball.owner !== setPiece.taker) {
			setPiece = null;
		}
		// Clear of a keeper with the ball in his hands first, then the legs: run at him and he is eased back out
		// each frame, and judged the other way round his legs ran at full speed on the spot (matchSpeed).
		keepClear();
		stepLimbs();
		windUpBegin();
		syncOwnedBall();
		stepBall();
		contest();
	}

	// How much of his speed a man's legs show: where he really went this frame. Pushed back by another man (the
	// players keep apart) or put back on the ring at a free kick, his legs ran at full speed on the spot. Only the
	// drawing uses it (stepLimbs, gait3): his speed itself is untouched, so he still works his way round a man.
	const BACKPEDAL_MAX = 1.15, TURN_AND_RUN = 1.95, SIDE_ON = 1.25;   // dropping off: backpedal below this speed, side-on up to the next, then turn and run; side-on is this far (rad) off his run
	function matchSpeed () {
		for (const p of players) {
			const sp = Math.hypot(p.vx, p.vy), mv = p.px === undefined ? sp : Math.hypot(p.x - p.px, p.y - p.py);
			p.legK = sp > 0.3 && mv < sp && mv < 30 ? mv / sp : 1;   // (not across a jump: a set piece placing him is no running)
		}
	}

	function separate () {
		for (let i = 0; i < players.length; i++) {
			for (let j = i + 1; j < players.length; j++) {
				const a = players[i], b = players[j];
				const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
				if (d > 0 && d < 26) {
					const push = (26 - d) * 0.3, nx = dx / d, ny = dy / d;   // part of the overlap per frame: no ping-pong
					// Shoulder to shoulder the stronger man gives less ground (both still move: no ping-pong).
					let sh = a.team !== b.team ? clamp((phyD(b) - phyD(a)) * 0.35, -0.3, 0.3) : 0;
					// A man fouled and on the grass is not shoved along it: the one standing gives all the ground.
					const da = a.fall > 0, db = b.fall > 0;
					if (da && db) { continue; }
					if (da || db) { sh = da ? -1 : 1; }
					a.x -= nx * push * (1 + sh); a.y -= ny * push * (1 + sh);
					b.x += nx * push * (1 - sh); b.y += ny * push * (1 - sh);
					// A crowd must not shove anyone off the pitch or into a net.
					a.x = clamp(a.x, 12, FW - 12); a.y = clamp(a.y, 12, FH - 12);
					b.x = clamp(b.x, 12, FW - 12); b.y = clamp(b.y, 12, FH - 12);
				}
			}
		}
	}

	const TOUCH_AT = 0.8, TOUCH_NEAR = 10;   // (radians into the stride: the left boot low and furthest forward; how far ahead of him the ball is as the boot meets it)
	function syncOwnedBall () {
		if (!ball.owner) { return; }
		// Winding up, the ball goes on where it would have (from where he would have been, his windGhost)
		// while he himself steps in to it: the strike leaves from the same place as before.
		const own = ball.owner, o = own.windUp > 0 && own.windGhost ? own.windGhost : own;
		// Dribbling is a run of touches, not a ball stuck to the boot. Each stride knocks it ahead,
		// further the faster he runs (further still at a sprint and on wet grass, a little less for a
		// nimble player), and he closes in on it before the next touch. A heavy touch leaves the ball
		// a step away, where a defender can nick it (see the challenge below).
		const v = Math.hypot(o.vx, o.vy), held = inHands(o) || (setPiece && setPiece.taker === own);
		let ahead = 18;
		if (!held && v > 0.6) {
			const sprint = clamp(o.sprintAmt || 0, 0, 1);
			// A computer dribbler has no sprint key: going near his top speed counts as flat out for the rhythm.
			const flat = o.team === 0 && players.indexOf(o) === ctrl && !autoPilot ? sprint : clamp((v / BASE_SPD - 0.8) / 0.12, 0, 1);
			const reach = 10 + Math.min(6, v * 2.2) + sprint * 5 + (cond.wet ? 2 : 0) - (build(o).agil - 1) * 12 - driD(o) * 3;   // close control: a good dribbler keeps it nearer (it ran out 1-1.8 m from him at a run: seen as the ball away from his feet)
			// The rhythm: a touch every other step at a jog (the same foot each time), every fourth flat out, so the
			// ball is seen knocked on and run onto rather than nudged on every stride.
			// The touch is timed to the boot: TOUCH_AT is where in the stride the swinging foot is furthest forward and
			// down at the grass, and there the ball is at the boot (TOUCH_NEAR ahead of him). Knocked on, it runs out
			// ahead, slowing all the time, to a little past his reach, and he comes up on it again for the next touch
			// (a parabola: the ball's lead grows fast just after the touch and shrinks as it slows). On average it is as
			// far from him as before, so a tackle has the same chance; the difference is that it is now seen touched.
			const per = flat > 0.5 ? 4 * Math.PI : 2 * Math.PI;
			const ph = ((((o.stride || 0) - TOUCH_AT) % per) + per) % per / per;   // 0 as the boot meets it, 1 just before the next touch
			const peak = Math.max(TOUCH_NEAR + 2, reach - 1);
			ahead = TOUCH_NEAR + (peak - TOUCH_NEAR) * 4 * ph * (1 - ph);
			o.touchPh = ph;
		} else {
			o.touchPh = 1;
		}
		// A heavy first touch: the ball runs a step further away for a moment (where a defender can nick it).
		if (o.heavyT > 0) { ahead += 15 * clamp(o.heavyT / 18, 0, 1); }
		// A trick (26 skillMove): the ball kept right under him while he works it.
		if (o.skill && frame - o.skill.f <= 1) { ahead = Math.min(ahead, 13); }
		// (a drag-back: he stays facing the way he was going while the sole rolls it back; he used to spin round and run back with it)
		if (o.skill && frame - o.skill.f <= 1 && o.skill.kind === "drag" && o.skill.t < o.skill.n * 0.5 && Number.isFinite(o.skill.dir0)) { o.dir = o.skill.dir0; }
		// Turning with his first touch: a computer player, back to goal and room behind, comes round with it.
		if (o.turnT > 0) { o.turnT--; if (!(o.team === 0 && players.indexOf(o) === ctrl)) { o.dir = turnToward(o.dir, o.turnTo, 0.2); } }
		// The ball rolls to the spot at his feet rather than jumping there.
		const fxb = o.x + Math.cos(o.dir) * ahead, fyb = o.y + Math.sin(o.dir) * ahead;
		const settled = Math.hypot(fxb - ball.x, fyb - ball.y) > 60;   // a fresh gain from far away: take it
		const k = settled ? 1 : held || v < 0.6 ? 0.55 : 0.7;   // (on the run it keeps close to its line: a lagging ball would sit behind the boot as it is touched)
		const bx0 = ball.x, by0 = ball.y;
		ball.x = settled ? fxb : ball.x + (fxb - ball.x) * k;
		ball.y = settled ? fyb : ball.y + (fyb - ball.y) * k;
		ball.vx = o.vx; ball.vy = o.vy;
		ball.z = 0; ball.vz = 0;
		ball.spin += (settled ? Math.hypot(o.vx, o.vy) : Math.min(8, Math.hypot(ball.x - bx0, ball.y - by0))) * 0.25;   // (it rolls as fast as it really goes: quicker just after a touch)
		const inMouth = ball.y > GOAL_T && ball.y < GOAL_B;
		if (!inMouth) { ball.x = clamp(ball.x, 5, FW - 5); }
		// Nobody dribbles into their own net: without this a keeper collecting the
		// ball on the line while backing up put it over the line and conceded.
		if (o.team === 0) { ball.x = Math.max(ball.x, 5); } else { ball.x = Math.min(ball.x, FW - 5); }
		ball.y = clamp(ball.y, 5, FH - 5);
		checkGoal();
	}

	let lastConceded = 1, lastScorer = -1;

	function checkGoal () {
		if (state !== "play" || ball.z > 55) { return; }
		const inMouth = ball.y > GOAL_T && ball.y < GOAL_B;
		if (!inMouth) { return; }
		const sc = ball.x < -2 ? 1 : ball.x > FW + 2 ? 0 : -1;
		if (sc < 0) { return; }
		if (ball.indirect && ball.indirect.team === sc && ball.lastBy === ball.indirect && !shoot) {
			// Straight in from an indirect free kick, untouched: no goal, a goal kick.
			ball.indirect = null; tally.indirect++;
			awardGoalKick(1 - sc, sc === 1);
			showFoulNote("No goal: it was an indirect free kick, straight in", 1 - sc, "Must touch another player first");
			$("announce").textContent = "No goal: an indirect free kick has to touch another player. Goal kick.";
			return;
		}
		goalScored(sc);
	}

	// After a goal: the scorer wheels away to the corner flag with his arms out and slides on his
	// knees in front of the fans; his teammates chase him and mob him; the other side trudges back
	// with their heads down while their keeper fetches the ball out of the net. Then everyone jogs
	// back for the restart. Seven seconds, or any key or tap to get on with it.
	let celeb = null, lastCelebStyle = 0;
	// How the scorer's side celebrates depends on what the goal means. Pure, so the tests can ask it.
	// ctx: minute, diff (the scorer's side's goal difference before this goal), goals (his goals this
	// match, this one included), own (an own goal). Moods: "wild" for a late winner or equaliser (a long
	// sprint to the corner and a slide, the keeper and everyone else piling on, the manager away down the
	// touchline), "muted" for a consolation when two or more down (he grabs the ball out of the net and
	// runs it back to the centre circle; nobody celebrates), "special" for a brace or a hat-trick (he
	// stops and points both arms to the sky), otherwise "opener" or "standard" (one of the four, never
	// the same twice running). sulk: how hard it hits the side that conceded.
	function celebPlan (ctx, rnd = Math.random) {
		const late = ctx.minute >= 80, swings = ctx.diff === 0 || ctx.diff === -1;
		if (late && swings) { const u = rnd(); return { mood: "wild", style: u < 0.3 ? 1 : u < 0.55 ? 2 : u < 0.72 ? 6 : u < 0.86 ? 10 : 13, run: 420, mgr: 0.85, comm: ctx.diff === 0 ? "lateWin" : "lateEq", sulk: "costly" }; }
		if (ctx.diff <= -2) { return { mood: "muted", style: 0, run: 0, mgr: 0, comm: null, sulk: "light" }; }
		if (!ctx.own && ctx.goals >= 2) { return { mood: "special", style: ctx.goals >= 3 || rnd() < 0.5 ? 5 : 4, run: 200, mgr: 0.45, comm: ctx.goals === 3 ? "hattrick" : null, sulk: "normal" }; }
		return { mood: ctx.diff === 0 && ctx.first ? "opener" : "standard", style: 0, run: 0, mgr: 0.3, comm: null, sulk: "normal" };
	}
	const celebTracking = () => state === "goal" && celeb && celeb.t > 45 && !replayOn();   // the camera is on the scorer
	// Where the celebration camera stands (simulation units): low on the grass, off to one side of the scorer. Out on
	// the pitch straight in front of him, as it was, it sat behind his team-mates, who run in to him from the pitch and
	// face him: all backs and shirt numbers, and he was hidden behind them. So it looks across the way they came, at
	// right angles to it or a little round in front of them (they are seen side-on or from the front, and he turns to
	// it), with the stand past them: the first of these that has room on the grass (the eye never leaves the pitch,
	// so it is never in a stand, behind the boards or in the gantry). It follows them round slowly as they gather,
	// and swings a little further round as he poses (k, 0..1). Returns [ x, y, distance ].
	const CELEB_CAM_R = 440, CELEB_CAM_TRY = [ 0.45, 0, -0.35 ];
	function celebRoom (x, y, a) {   // how far the eye can go from (x, y) along a before it leaves the pitch
		const c = Math.cos(a), s = Math.sin(a), E = 30;
		return Math.min(c > 1e-6 ? (FW - E - x) / c : c < -1e-6 ? (E - x) / c : 1e9, s > 1e-6 ? (FH - E - y) / s : s < -1e-6 ? (E - y) / s : 1e9);
	}
	// The run to his own bench: planned just before the camera goes to him. The bench comes out to meet him: the camera starts in
	// front of him, infield, with the benches past him, and turns round slowly as he runs by, to end along the touchline on the
	// side he comes from, where nobody stands before the lens as it goes in on his face. The bench stays in its seats (reduced
	// motion): one line, from ahead of him, a little infield. (Aimed by where his men are, as the others are, the camera swung
	// half way round him in a second as they overtook him, and at times lost him off the side of the picture.)
	const CELEB_BENCH_MET = 0.03, CELEB_BENCH_SEATED = 0.3, CELEB_BENCH_FROM = 2.1, CELEB_BENCH_TURN = 230, CELEB_LENS = 0.7;   // (the last: how wide a gap, each side of the line to the camera, his men leave him)
	function celebAim (C) {   // each frame of the celebration: where the camera wants to be, eased (it never jumps)
		const h = C.hero;
		if (C.style === 7 && C.target && C.t >= 44) {
			if (C.benchA === undefined) {
				const met = typeof benchFront === "function" && benchFront(h.team) !== null, left = C.target[0] < h.x;
				C.benchA = met ? (left ? CELEB_BENCH_MET : Math.PI - CELEB_BENCH_MET) : left ? Math.PI + CELEB_BENCH_SEATED : -CELEB_BENCH_SEATED;
				C.benchMet = met;
				C.camSg = Math.cos(C.benchA) > 0 ? -1 : 1;   // (as he poses it swings on, in from the line)
			}
			// (He is met: it starts in front of him, infield, and turns round slowly as he runs past, always the same way.)
			const k = C.benchMet ? 1 - clamp((C.t - 44) / CELEB_BENCH_TURN, 0, 1) : 0;
			C.camA = C.benchA - Math.sign(Math.cos(C.benchA)) * CELEB_BENCH_FROM * k * k * (3 - 2 * k); return;
		}
		let ux = 0, uy = 0;
		for (const p of players) { if (p.team === h.team && p !== h && p.role !== "gk") { const d = Math.hypot(p.x - h.x, p.y - h.y) || 1, w = 150 / (150 + d) / d; ux += (p.x - h.x) * w; uy += (p.y - h.y) * w; } }
		const ua = ux || uy ? Math.atan2(uy, ux) : Math.atan2(FH / 2 - h.y, FW / 2 - h.x);   // the side his team-mates are on, or come from (those round him count most)
		let best = null, pick = null;
		for (const sg of C.camSg ? [ C.camSg, -C.camSg ] : [ 1, -1 ]) {   // (the side it is on first, so it stays there while it can)
			for (const extra of CELEB_CAM_TRY) {
				const a = ua + sg * (Math.PI / 2 + extra), room = celebRoom(h.x, h.y, a);
				if (!best || room > best.room) { best = { a, sg, room }; }
				if (!pick && room >= 220) { pick = { a, sg }; }
			}
		}
		const to = pick || best;
		C.camA = C.camA === undefined ? to.a : C.camA + Math.atan2(Math.sin(to.a - C.camA), Math.cos(to.a - C.camA)) * 0.025;
		C.camSg = to.sg;
	}
	function celebEye (C, k = 0) {
		if (C.camA === undefined) { celebAim(C); }
		const h = C.hero, a = C.camA + C.camSg * 0.3 * k, d = clamp(celebRoom(h.x, h.y, a), 60, CELEB_CAM_R);
		return [ h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, d ];
	}
	// A celebration keeps this far inside the lines (2 m): the scorer's run and his knee slide, and the team-mates
	// chasing him, stop short of the boards and of what stands in front of them (the benches, the tunnel, the kit).
	const CELEB_EDGE = 34;
	// At his own bench the huddle forms out on the grass, a few metres in front of the dugout, so the
	// substitutes and the staff on the bench stay in view.
	const BENCH_HUDDLE3 = 84;
	function celebrate () {
		const C = celeb;
		if (!C) { return; }
		C.t++;
		const T = C.t, hero = C.hero, sc = lastScorer, mood = C.mood || "standard", muted = mood === "muted", wild = mood === "wild";
		if (!muted) { celebAim(C); }
		// The late drama gets a line from the commentator once the goal caption has gone (and not over the replay).
		if (C.comm && !C.commDone && T > 20 && T < 900 && !replayOn()) {
			const lt = $("lowerThird");
			if (!lt || lt.hidden) { C.commDone = moment(C.comm, hero, { priority: true }) || T > 880; }
		}
		const kneeling = C.kneelAt >= 0 && T - C.kneelAt < 70;
		if (C.kneelAt >= 0 && T === C.kneelAt + 1 && sc === homeSide) { roar(0.7); }   // the slide brings the fans up again
		const home = T > (C.style === 7 ? 450 : 360) + (C.rp || 0) + (varCheck ? VAR_LEN : 0);   // back for the restart (later when there is a replay first, or after the run to the bench)
		for (const p of players) {
			let tx = p.x, ty = p.y, spd = 0, acc = ACC_AI;
			const scored = p.team === sc;
			if (p.jump > 0) { p.jump--; }   // a jump still counts down here: it did not, so a man in the air as the ball went in (the scorer of a header) hung there through the whole celebration
			if (p === hero) {
				if (muted) {
					// No celebration: he gets the ball out of the net himself and runs it back to the centre spot.
					if (!C.grabbed) {
						tx = clamp(ball.x, 8, FW - 8); ty = clamp(ball.y, GOAL_T + 8, GOAL_B - 8); spd = BASE_SPD * 1.15; acc = 0.14;
						if (dist(p, ball) < 36 || T > 200) { C.grabbed = true; ball.owner = p; ball.vx = ball.vy = 0; ball.z = 0; ball.vz = 0; }
					} else { tx = FW / 2 + (sc === 0 ? -14 : 14); ty = FH / 2; spd = BASE_SPD * 1.05; }
					p.celebK = 0;
				} else if (home) { tx = p.bx; ty = p.by; spd = BASE_SPD * 0.7; }
				else if (C.style !== 1) {
					// The other celebrations: a run (arms out like wings for the aeroplane), then he stops
					// and turns to the camera to pump his fist or kiss the badge in front of the fans.
					if (C.posedAt < 0) {
						if (C.style === 9 && C.mate && players.includes(C.mate)) { C.target = [ C.mate.x, C.mate.y ]; }   // to the man who set it up, wherever he has got to
						[ tx, ty ] = C.target; spd = BASE_SPD * (C.style === 7 ? 1.5 : 1); acc = 0.14;
						if (C.style === 7 && T === 40 && typeof benchJoin === "function") { benchJoin(sc, p.x); }   // the bench sees him coming and runs to meet him
						if (C.style === 7 && T > 40 && typeof benchFront === "function") { const f = benchFront(sc); if (f !== null && Math.abs(f - p.x) < 140) { tx = f; ty = FH - BENCH_HUDDLE3; } }   // he meets them out on the grass
						if (Math.hypot(tx - p.x, ty - p.y) < (C.style === 9 ? 34 : 40) || T > (C.style === 7 ? 300 : C.style === 9 ? 240 : 140)) {
							C.posedAt = T;
							if (C.style === 10) { p.jump = Math.round(JUMP * 1.25); }   // iconic jump-spin power leap!
							if (C.style === 13) { p.jump = Math.round(JUMP * 1.45); }   // acrobatic somersault leap!
							if (sc === homeSide || C.style === 7 || C.style === 10 || C.style === 13 || C.style === 14 || C.style === 15) { roar(C.style === 13 ? 0.9 : C.style === 10 ? 0.85 : 0.65); }
						}
					}
					p.celebK = C.posedAt < 0 && C.style !== 2 && C.style !== 6 ? 0 : C.style === 7 ? 5 : C.style === 9 ? 0 : C.style;   // (9: arms round his mate, below)   // at the bench: both arms to the sky   // the aeroplane and the shirt over the head are run, the rest are struck on arrival
				} else if (kneeling) {
					// Sliding on his knees: he carries his pace into the slide and it bleeds away.
					p.vx *= 0.955; p.vy *= 0.955;
					const nx = clamp(p.x + p.vx, CELEB_EDGE, FW - CELEB_EDGE), ny = clamp(p.y + p.vy, CELEB_EDGE, FH - CELEB_EDGE);
					if (nx !== p.x + p.vx) { p.vx = 0; } if (ny !== p.y + p.vy) { p.vy = 0; }   // (the slide stops at the edge, it does not run along it)
					p.x = clamp(p.x, CELEB_EDGE, FW - CELEB_EDGE) === p.x ? nx : p.x; p.y = clamp(p.y, CELEB_EDGE, FH - CELEB_EDGE) === p.y ? ny : p.y;
					p.kneel = Math.min(1, (p.kneel || 0) + 0.12);
					p.celebA = 1;
					continue;
				} else if (C.kneelAt < 0) {
					[ tx, ty ] = C.target; spd = BASE_SPD; acc = 0.14;
					if (Math.hypot(tx - p.x, ty - p.y) < 55 || T > 140) { C.kneelAt = T; }
				}
				p.kneel = Math.max(0, (p.kneel || 0) - 0.1);   // back on his feet, arms up, mobbed
			} else if (scored && (p.role !== "gk" || wild)) {
				// Team-mates chase him and mob him (for a late winner, flat out, and the keeper too); after a
				// consolation they just jog back.
				if (home || muted) { tx = p.bx; ty = p.by; spd = BASE_SPD * (muted ? 0.55 : 0.7); }
				else {
					const d = dist(p, hero);
					// Far off, they run to where he is going (he may be off to the fans or the bench), not where he is.
					const lead = d > 120 ? Math.min(90, d / (BASE_SPD * 1.6)) * 0.85 : 0;
					if (d > 36) { tx = clamp(hero.x + hero.vx * lead, CELEB_EDGE, FW - CELEB_EDGE); ty = clamp(hero.y + hero.vy * lead, CELEB_EDGE, FH - CELEB_EDGE); spd = BASE_SPD * (d > 120 ? (wild ? 1.85 : 1.75) : 0.9); }   // (1.45 before: most of them were still on their way when the replay cut in)
					else if (T > (C.kneelAt >= 0 ? C.kneelAt + 16 : C.posedAt >= 0 ? C.posedAt + 10 : 100) && !(p.jump > 0) && ((Math.imul(T + 7, 2654435761) ^ Math.imul((p.idx || 0) + 3, 40503)) >>> 0) % 1000 < (wild ? 45 : 22)) { p.jump = JUMP; }   // (a hop from his number and the moment, not Math.random: what the scorer does must not change the match that follows)
					if (C.style === 7 && C.posedAt >= 0 && C.benchA !== undefined) {   // at the bench, a man between him and the camera goes round to the infield side of him, out of the way of the picture
						const at = Math.atan2(p.y - hero.y, p.x - hero.x) - C.benchA;
						if (Math.abs(Math.atan2(Math.sin(at), Math.cos(at))) < CELEB_LENS) { const a = C.benchA - Math.sign(Math.cos(C.benchA)) * (CELEB_LENS + 0.2); tx = hero.x + Math.cos(a) * 44; ty = hero.y + Math.sin(a) * 44; spd = BASE_SPD * (d > 120 ? 1.75 : 0.9); }
					}
				}
			} else if (scored) {   // their keeper wanders out of his goal
				tx = p.bx + (p.team === 0 ? 30 : -30); ty = p.by; spd = BASE_SPD * 0.3;
			} else if (p.role === "gk") {
				// Fetches the ball out of the net, then walks it out.
				if (!C.fetched) {
					tx = ball.x; ty = ball.y; spd = BASE_SPD * 0.7;
					if (dist(p, ball) < 36) { C.fetched = true; ball.owner = p; ball.vx = ball.vy = 0; ball.z = 0; ball.vz = 0; }   // (he cannot step into the net itself)
				} else { tx = p.bx + (p.team === 0 ? 60 : -60); ty = p.by; spd = BASE_SPD * 0.35; }
			} else if (C.slump && C.slump.has(p) && !home) {
				// A late, costly goal: one or two of them sink to their knees where they stand.
				tx = p.x; ty = p.y; p.vx *= 0.85; p.vy *= 0.85;
				p.kneel = Math.min(1, (p.kneel || 0) + 0.05);
			} else {
				// Trudging back, heads down.
				tx = p.bx; ty = p.by; spd = BASE_SPD * (home ? 0.5 : C.sulk === "costly" ? 0.15 : 0.22);
			}
			const sRate = C.sulk === "costly" ? 0.07 : C.sulk === "light" ? 0.012 : 0.03, sCap = C.sulk === "light" ? 0.35 : 1;
			p.sulk = clamp((p.sulk || 0) + (!scored && p.role !== "gk" && !home ? sRate : -0.05), 0, sCap);
			if (p === hero && !home && !muted) { tx = clamp(tx, CELEB_EDGE, FW - CELEB_EDGE); ty = clamp(ty, CELEB_EDGE, FH - CELEB_EDGE); }
			const far = Math.hypot(tx - p.x, ty - p.y);
			const [ dvx, dvy ] = spd && far > 6 ? steer(p, tx, ty, spd, far) : [ 0, 0 ];
			movePlayer(p, dvx, dvy, cond.grip, acc);
			if (Math.hypot(p.vx, p.vy) > 0.4) { p.dir = turnToward(p.dir, Math.atan2(p.vy, p.vx), 0.15); }
			else if (scored && p !== hero && !home) { p.dir = turnToward(p.dir, Math.atan2(hero.y - p.y, hero.x - p.x), 0.1); }
			else if (p === hero && !home && (C.posedAt >= 0 || (C.style === 1 && C.kneelAt >= 0))) {
				// Facing the camera, along the touchline to one side of him.
				const [ ex, ey ] = celebEye(C);
				p.dir = turnToward(p.dir, Math.atan2(ey - p.y, ex - p.x), 0.12);
			}
			// Team-mates who reach him wrap their arms round him; the rest jump and punch the air.
			const mateHug = C.style === 9 && C.posedAt >= 0 && !home && (p === hero || p === C.mate) && C.mate && dist(hero, C.mate) < 48;   // the scorer and the man who set it up, in each other's arms
			p.hug = clamp((p.hug || 0) + (mateHug || (scored && p !== hero && (p.role !== "gk" || wild) && !home && !muted && dist(p, hero) < (wild ? 48 : 40)) ? 0.08 : -0.08), 0, 1);
			if (home && p === hero) { p.celebK = 0; }
			if (scored && p !== hero && !home && !muted && (p.role !== "gk" || wild) && dist(p, hero) < 75 && (C.posedAt >= 0 || C.kneelAt >= 0)) {
				const v = (p.idx || 0) % 4;
				p.celebK = v === 0 ? 3 : v === 1 ? 5 : v === 2 ? 8 : 0;   // teammates vary between fist pumps, sky points, arms wide, and hugs
			} else if (p !== hero) { p.celebK = 0; }
			const armsUp = muted ? 0 : p === hero ? (home ? 0 : 1) : scored && (p.role !== "gk" || wild) && !home && dist(p, hero) < 75 ? 0.78 : 0;
			p.celebA = (p.celebA || 0) + (armsUp - (p.celebA || 0)) * 0.08;
			if (p !== hero && !(C.slump && C.slump.has(p) && !home)) { p.kneel = Math.max(0, (p.kneel || 0) - 0.1); }
		}
		separate(); separate();   // the mob round the scorer keeps a body's width apart: they ran into one another before (12-19), and once a step still left some at 18.6
	}
	function skipCelebration () {
		if (state === "goal" && goalTimer > 70 && celeb && celeb.t > 20) { goalTimer = 70; }   // (the replay too)
	}
	queueMicrotask(() => { if (window.__ff) { Object.assign(window.__ff, { celebEye, awayTest () { homeSide = 1; } }); } });   // tests: where the celebration camera stands; play as the visitors

	// Animated tunnel exit at half-time and full-time: winners applaud and celebrate with the crowd before
	// heading down the tunnel; defeated/trailing players slump, put hands on heads, and trudge slowly into the tunnel.
	const TUNNEL_X = FW / 2, TUNNEL_Y = FH + 48;
	let tunnelWalk = null;
	const tunnelWalkActive = () => !!(tunnelWalk && !tunnelWalk.done && (state === "half" || state === "full") && !(typeof ceremonyActive === "function" && ceremonyActive()));
	function stopTunnelWalk () {
		tunnelWalk = null;
		if (typeof players !== "undefined" && Array.isArray(players)) {
			for (const p of players) { p.tunnelGone = false; p.celebA = 0; p.celebK = 0; p.sulk = 0; p.kneel = 0; p.hug = 0; p.headHands = 0; }
		}
	}
	function startTunnelWalk (kind) {
		if (bulkSim || tut || shoot || !players || !players.length) { tunnelWalk = null; return; }
		const [ s0, s1 ] = score;
		const winner = s0 > s1 ? 0 : s1 > s0 ? 1 : -1;
		const roles = new Map();
		players.forEach((p, idx) => {
			p.tunnelGone = false;
			p.vx = 0; p.vy = 0;
			p.kneel = 0; p.sulk = 0; p.celebA = 0; p.celebK = 0; p.hug = 0; p.headHands = 0;
			const isWin = winner === p.team, isLoss = winner >= 0 && winner !== p.team;
			const mood = isWin ? "celeb" : isLoss ? "disappointed" : (kind === "full" && p.team === homeSide ? "applaud" : "neutral");
			// Winners at full-time head toward the near stand to celebrate with the fans first, then walk into the tunnel.
			const spread = ((idx % 7) - 3) * 62;
			const crowdX = clamp(TUNNEL_X + spread + (p.team === 0 ? -90 : 90), 90, FW - 90);
			const crowdY = FH - 26 - (idx % 3) * 14;
			const slump = kind === "full" && isLoss && (idx % 4 === 0);
			if (isLoss && idx % 3 === 1) { p.headHands = 95; }
			const style = [ 16, 8, 3, 5, 15, 16 ][idx % 6];
			const delay = (idx % 6) * 14 + (isWin ? 35 : 10);
			roles.set(p, { mood, stage: kind === "full" && isWin ? "crowd" : slump ? "slump" : "tunnel", crowdX, crowdY, hold: 0, delay, style, gone: false });
		});
		tunnelWalk = { kind, t: 0, winner, done: false, roles };
		if (typeof fullTimePlan === "function") { fullTimePlan(tunnelWalk); }   // full time: down on the grass, shirts swapped, applause for their fans (45e)
		if (kind === "full" && winner === homeSide) { roar(0.55); }
	}
	function stepTunnelWalk () {
		const W = tunnelWalk;
		if (!W) { return; }
		W.t++;
		let remain = 0;
		for (const p of players) {
			const r = W.roles.get(p);
			if (!r || r.gone) { p.tunnelGone = true; p.vx = 0; p.vy = 0; continue; }
			remain++;
			if (p.jump > 0) { p.jump--; }
			if (p.headHands > 0) { p.headHands--; }
			let tx = TUNNEL_X, ty = TUNNEL_Y, spd = BASE_SPD * 0.42;
			const ft = typeof fullTimeStep === "function" ? fullTimeStep(p, r) : null;   // (45e)
			if (ft) { tx = ft.x; ty = ft.y; spd = ft.s; } else if (r.stage === "crowd") {
				tx = r.crowdX; ty = r.crowdY; spd = BASE_SPD * 0.72;
				p.celebA = Math.min(1, (p.celebA || 0) + 0.05);
				p.celebK = r.style;
				if (Math.hypot(tx - p.x, ty - p.y) < 28 || W.t > 170) { r.stage = "salute"; r.hold = 0; }
			} else if (r.stage === "salute") {
				r.hold++;
				tx = p.x; ty = p.y; spd = 0;
				p.vx *= 0.82; p.vy *= 0.82;
				// Face the near stand fans and celebrate with them: clapping, fist pumps, arms wide, jumping!
				p.dir = turnToward(p.dir, Math.PI / 2, 0.14);
				p.celebA = Math.min(1, (p.celebA || 0) + 0.08);
				p.celebK = r.style;
				if (!(p.jump > 0) && Math.random() < 0.02) { p.jump = JUMP; }
				const mate = players.find(q => q !== p && q.team === p.team && !q.tunnelGone && dist(p, q) < 34);
				p.hug = clamp((p.hug || 0) + (mate ? 0.06 : -0.06), 0, 0.9);
				if (r.hold > 145 + (r.delay % 50)) { r.stage = "tunnel"; p.hug = 0; }
			} else if (r.stage === "slump") {
				r.hold++;
				tx = p.x; ty = p.y; spd = 0;
				p.vx *= 0.82; p.vy *= 0.82;
				p.kneel = Math.min(1, (p.kneel || 0) + 0.05);
				p.sulk = Math.min(1, (p.sulk || 0) + 0.06);
				if (r.hold > 75) { r.stage = "tunnel"; }
			} else {
				// Heading into the players' tunnel.
				p.kneel = Math.max(0, (p.kneel || 0) - 0.08);
				p.hug = Math.max(0, (p.hug || 0) - 0.08);
				if (W.t < r.delay) {
					spd = 0;
					if (r.mood === "disappointed") { p.sulk = Math.min(1, (p.sulk || 0) + 0.05); }
					else if (r.mood === "celeb" || r.mood === "applaud") { p.celebA = Math.min(0.8, (p.celebA || 0) + 0.04); p.celebK = 16; }
				} else {
					// Funnel cleanly through the ad-board gap in front of the tunnel before entering.
					const atGate = Math.abs(p.x - TUNNEL_X) < 16 && p.y > FH - 10;
					tx = TUNNEL_X + (atGate ? 0 : clamp(p.x - TUNNEL_X, -12, 12));
					ty = atGate ? TUNNEL_Y : FH - 4;
					if (r.mood === "disappointed") {
						spd = BASE_SPD * 0.25;
						p.sulk = Math.min(1, (p.sulk || 0) + 0.04);
						p.celebA = Math.max(0, (p.celebA || 0) - 0.08);
						p.celebK = 0;
						if (p.headHands <= 0 && Math.random() < 0.004) { p.headHands = 70; }
					} else if (r.mood === "celeb" || r.mood === "applaud") {
						spd = BASE_SPD * 0.44;
						p.celebA = Math.min(0.85, (p.celebA || 0) + 0.04);
						p.celebK = 16;   // clapping to the fans as they walk down the tunnel
						p.sulk = Math.max(0, (p.sulk || 0) - 0.05);
					} else {
						spd = BASE_SPD * 0.36;
						p.sulk = Math.min(0.25, (p.sulk || 0) + 0.02);
						p.celebA = Math.max(0, (p.celebA || 0) - 0.05);
						p.celebK = 0;
					}
				}
			}
			const far = Math.hypot(tx - p.x, ty - p.y);
			if (spd > 0 && far > 4) {
				const ux = (tx - p.x) / far, uy = (ty - p.y) / far;
				p.vx += (ux * spd - p.vx) * 0.14;
				p.vy += (uy * spd - p.vy) * 0.14;
				p.x += p.vx;
				p.y += p.vy;
				if (Math.hypot(p.vx, p.vy) > 0.2) { p.dir = turnToward(p.dir, Math.atan2(p.vy, p.vx), 0.14); }
			}
			if (p.y >= FH + 34 && Math.abs(p.x - TUNNEL_X) < 32) {
				r.gone = true;
				p.tunnelGone = true;
				p.vx = 0; p.vy = 0;
			}
		}
		if (remain === 0 || W.t > (W.limit || 900)) { W.done = true; }
	}

	function goalScored (scorer) {
		if (shoot) { if (shoot.live) { shootResult(scorer === shoot.att ? (ball.headed && ball.lastBy && ball.lastBy.team === scorer ? "Header, goal" : "Goal") : "Own goal", scorer); } else { return; } }
		const diffB = score[scorer] - score[1 - scorer], firstGoal = score[0] + score[1] === 0;
		score[scorer]++;
		tally.goals[scorer]++;
		slowMotion(70);
		if (ball.from === "free" && ball.lastBy && ball.lastBy.team === scorer) { tally.fkGoals[scorer]++; }
		if (ball.from === "pen" && ball.lastBy && ball.lastBy.team === scorer) { tally.penGoals[scorer]++; }
		if (ball.headed && ball.lastBy && ball.lastBy.team === scorer) { tally.headGoals[scorer]++; }
		if (frame - cornerAt[scorer] < 420) { tally.cornerGoals[scorer]++; }
		{
			const by = ball.lastBy;
			const own = by && by.team !== scorer;
			const name = by ? by.name || (by.team === 0 ? "You" : opp.short) : "";
			const headed = ball.headed && !own;
			logEvent(scorer, "goal", own ? `${name} (own goal)` : headed ? `${name || "Goal"} (header)` : name || "Goal");
			if (scorer === 0 && by && !own && by.name) { matchGoals.push(keyOf(by)); }
			if (scorer === 1 && by && !own && by.name) { matchGoalsOpp.push(by.name); }
			feelGoal(scorer, by);   // a scorer's name to sing, a mistake behind it to boo (37c)
		}
		// A goal against the run of play flips it; one for the side on top just adds to it.
		if (edge(1 - scorer) > 0) { momentum = scorer === 0 ? 0.3 : -0.3; } else { swing(scorer, 0.22); }
		if (!shoot && !tut) { startSurge(scorer); }
		passStreak = [ 0, 0 ];
		lastConceded = 1 - scorer;
		lastScorer = scorer;
		ball.owner = null;
		charging = false;
		state = "goal";
		goalTimer = GOAL_CELEB + cueReplay(scorer);
		{
			const side = outfield(scorer);
			const hero = ball.lastBy && ball.lastBy.team === scorer ? ball.lastBy : side[side.length - 1] || team(scorer)[0];
			// How he celebrates: 1 knee slide, 2 aeroplane to the corner flag, 3 fist pump, 4 badge kiss,
			// 5 both arms to the sky; which, and how wild, from the plan (the minute and the score). He heads
			// for the corner flag, but not a marathon: at most 260 units (less for the fist pump and the
			// badge, more for a late winner), so his teammates can catch him.
			const by0 = ball.lastBy, own0 = !!(by0 && by0.team !== scorer), nm = !own0 && hero.name;
			const goals = nm ? matchLog.filter(e => e.kind === "goal" && e.team === scorer && (e.text === nm || e.text === `${nm} (header)`)).length : 1;
			const plan = celebPlan({ minute: shoot || tut ? 0 : minuteNow(), diff: diffB, goals, own: own0, first: firstGoal });
			let style = plan.style;
			// The man who set it up: the team-mate he got the ball from, within the last ten seconds.
			const assister = !own0 && hero.gotFrom && players.includes(hero.gotFrom) && hero.gotFrom !== hero && hero.gotFrom.team === scorer && hero.gotFrom.role !== "gk" && frame - (hero.gotAt || -1e9) < 600 ? hero.gotFrom : null;
			if (plan.mood === "standard" || plan.mood === "opener") {
				// 1 knee slide, 2 aeroplane, 3 fist pump, 4 badge, 8 arms wide to the fans, 9 run to assister,
				// 10 jump-spin power leap, 11 cup ear, 12 shush, 13 acrobatic backflip, 14 corner dance, 15 bow & salute.
				const pool = [ 1, 2, 3, 4, 8, 10, 11, 12, 13, 14, 15 ].concat(assister ? [ 9, 9 ] : []);
				{ const u = Math.random(); style = typeof celebByMan === "function" ? celebByMan(hero, pool, u) : pool[Math.floor(u * pool.length)]; }   // his own way of celebrating (45e)
				if (style === lastCelebStyle) { style = pool[(pool.indexOf(style) + 1) % pool.length]; }
				lastCelebStyle = style;
			}
			if (window.__ffCelebStyle) { style = window.__ffCelebStyle; }   // tests: a chosen celebration
			if (style === 9 && !assister) { style = 3; }   // nobody to run to
			const cx = scorer === 0 ? FW - 70 : 70, cy = hero.y < FH / 2 ? 44 : FH - 44, dx = cx - hero.x, dy = cy - hero.y, L = Math.hypot(dx, dy) || 1, run = Math.min(L, plan.run || (style >= 3 ? 110 : 260));
			// Now and then (7) he runs to his own bench instead: the subs and the manager come to meet him.
			let toBench = null;
			if (plan.mood !== "muted" && !own0 && !shoot && !tut && (window.__ffBenchCeleb || (!window.__ffPlainGoal && Math.random() < (plan.mood === "wild" ? 0.45 : 0.3))) && typeof benchSimX === "function") { style = 7; toBench = [ benchSimX(scorer), FH - BENCH_HUDDLE3 ]; }
			celeb = { t: 0, hero, style, mood: plan.mood, comm: plan.comm, commDone: false, sulk: plan.sulk, mgr: plan.mgr, target: toBench || [ hero.x + dx / L * run, hero.y + dy / L * run ], mate: style === 9 ? assister : null, kneelAt: -1, posedAt: -1, fetched: plan.mood === "muted", rp: goalTimer - GOAL_CELEB };
			if (typeof celebAfter === "function") { celebAfter(celeb, assister); }   // he points at the man who set it up (45e)
			if (toBench) { goalTimer += 150; }   // two seconds more: the run to the bench is a long one
			varOnGoal(scorer);   // perhaps a VAR check (21a)
			tlc = null;   // no touchline cutaway over a goal
			for (const p of players) { p.kneel = 0; p.sulk = 0; p.celebK = 0; p.hug = 0; }
			if (plan.sulk === "costly") {
				// Late and costly for the other side: hands on heads, and one or two down on their knees.
				const gx = scorer === 0 ? FW : 0, beaten = outfield(1 - scorer).slice().sort((a, b) => Math.abs(a.x - gx) - Math.abs(b.x - gx));
				celeb.slump = new Set(beaten.slice(0, Math.random() < 0.5 ? 1 : 2));
				for (const p of beaten.slice(0, 5)) { if (!celeb.slump.has(p)) { p.headHands = 95; } }
			}
			banner.textContent = ball.headed && ball.lastBy && ball.lastBy.team === scorer ? (scorer === 0 ? "Header! Goal" : `Header! ${opp.short} score`) : scorer === 0 ? "Goal" : `${opp.short} score`;
			const by = ball.lastBy, own = by && by.team !== scorer, who = own ? by : hero;
			caption(own ? "Own goal" : "Goal", "goal", (who && who.name) || (scorer === 0 ? "You" : opp.short), `${own ? "Own goal" : ball.headed ? "Header" : scorer === 0 ? "You" : opp.short} · ${minuteNow()}'${(() => { const n = scorer === 0 && !own && who && who.name ? matchGoals.filter(g => g === keyOf(who)).length : 0; return n === 2 ? " · Brace" : n === 3 ? " · Hat-trick" : n > 3 ? ` · ${n} goals` : ""; })()}${plan.comm === "lateWin" ? " · Late winner" : plan.comm === "lateEq" ? " · Late equaliser" : ""}`, own ? by.team : scorer);
		}
		banner.className = "banner goal " + (scorer === 0 ? "home" : "away");
		hideLineups(); hideCoachMark();   // nothing over a goal: the line-ups and the first-match tip make way
		banner.hidden = false;
		$("announce").textContent = `${scorer === 0 ? "Goal for you" : `Goal for ${opp.name}`}. ${score[0]} to ${score[1]}.`;
		sfx("whistle");
		sfx("net");
		buzz(scorer === 0 ? [ 70, 50, 70 ] : 120);
		const cm = celeb ? celeb.mood : "standard";
		if (scorer === homeSide) { roar(cm === "muted" ? 0.5 : 1); if (cm !== "muted") { playGoalSong(clubIdOfTeam(homeSide)); } } else { groan(); if (cm !== "muted") { awayCornerCheer(); } }
		if (typeof ownerGoal === "function") { ownerGoal(scorer); }   // the directors' box (45c)
		ev3d("goal", { scorer, wild: cm === "wild", muted: cm === "muted", mgr: celeb ? celeb.mgr : undefined });
		renderHud();
	}

	// The woodwork. Called only for a ball that is about to be given out over the goal line, so it can
	// never take a goal away: where did it cross the line? Within a post's width of either post (and no
	// higher than the bar), or just over the bar between them, it hits the frame. Off a post it comes back
	// at an angle set by which side of the post it caught; off the bar it drops down and out, or, rising,
	// clips the top and goes over. Then the moment: a clang, the crowd, the shooter's hands on his head.
	const POST_R = 5;   // post plus ball, in pitch units (the mouth already leaves 4 either side)
	function woodworkHit (left, x, y, z, vx, vy, vz) {
		if (left ? vx > -0.5 : vx < 0.5) { return null; }
		const k = ((left ? 0 : FW) - x) / vx;   // frames ago it crossed the line (negative)
		if (k > 0 || k < -3) { return null; }
		const yc = y + vy * k, zc = Math.max(0, z + vz * k);
		for (const py of [ GOAL_T, GOAL_B ]) {
			const off = yc - py, inside = py === GOAL_T ? off > 0 : off < 0;
			if (Math.abs(off) <= (inside ? 4 : POST_R) && zc <= 55 + POST_R * 0.6) { return { kind: "post", y: yc, z: Math.min(zc, 54), off, py }; }
		}
		if (yc > GOAL_T && yc < GOAL_B && zc > 55 && zc <= 55 + POST_R) { return { kind: "bar", y: yc, z: zc }; }
		return null;
	}
	function woodwork (left) {
		if (shoot || tut || frame - (ball.woodAt ?? -999) < 30) { return false; }
		const h = woodworkHit(left, ball.x, ball.y, ball.z || 0, ball.vx, ball.vy, ball.vz || 0);
		if (!h) { return false; }
		const into = left ? 1 : -1, e = 0.45 + Math.random() * 0.2;
		let over = false;
		if (h.kind === "post" && h.off * (h.py === GOAL_T ? 1 : -1) < -POST_R * 0.75) {
			over = true;   // a graze on the outside of the post: deflected a little wider, and out
			ball.vy += (h.py === GOAL_T ? -1 : 1) * (0.8 + Math.random() * 0.8); ball.vx *= 0.85;
		} else if (h.kind === "post") {
			// Reflect off the round post: the normal points from the post's centre to the ball's.
			const s = clamp(h.off / POST_R, -0.95, 0.95), nx = into * Math.sqrt(1 - s * s), ny = s;
			const vn = ball.vx * nx + ball.vy * ny;
			if (vn < 0) { ball.vx -= (1 + e) * vn * nx; ball.vy -= (1 + e) * vn * ny; }
			ball.vx *= 0.82; ball.vy = ball.vy * 0.82 + (Math.random() * 2 - 1) * 0.8;
			if (ball.vx * into < 1.5) { ball.vx = into * (1.5 + Math.random()); }
			ball.vz = (ball.vz || 0) * 0.5; ball.z = h.z;
			ball.y = clamp(h.y + s * 2, 8, FH - 8);
		} else if ((ball.vz || 0) > 0 && h.z > 55 + POST_R * 0.5) {
			over = true;   // rising, it clips the top of the bar and flies on over
			ball.vz = Math.abs(ball.vz) * 0.6 + 1; ball.vx *= 0.7;
		} else {
			// Under the bar and back down: it drops in front of the line and away from goal.
			ball.vx = into * Math.max(1.5, Math.abs(ball.vx) * e * 0.8); ball.vy = ball.vy * 0.6 + (Math.random() * 2 - 1) * 0.6;
			ball.vz = -Math.max(1, Math.abs(ball.vz || 0) * 0.4); ball.z = 50; ball.y = h.y;
		}
		if (!over) { ball.x = left ? 3 : FW - 3; }
		ball.curlT = 0; ball.dipG = 0; ball.dipR = 0; ball.airK = 0; ball.woodAt = frame; ball.wood = h.kind;
		const by = ball.lastBy, wasShot = ball.shot;
		ball.shot = false;   // the rebound is a loose ball, not a shot (no second near miss or save)
		tally.woodwork = (tally.woodwork || 0) + 1;
		sfx("post", { x: left ? 0 : FW, y: h.y, pow: Math.min(1, Math.hypot(ball.vx, ball.vy) / 10) });
		buzz(40);
		shakeGoal3D(left, h.y, h.z);
		if (by && (wasShot || frame - (ball.kickedAt ?? -999) < 150)) {
			ooh(); slowMotion(40);
			crowdReact("near", by.team); benchReact("near", { team: by.team });
			moment("woodwork", by, { bar: h.kind === "bar" });
			if (h.kind === "bar" && !over && typeof appeal === "function") { appeal(by.team, "line", { x: left ? 0 : FW, y: h.y }); }   // down off the bar: over the line? (42b)
		}
		if (over) { outOfPlay(left); }
		return true;
	}

	function stepBall () {
		if (ball.owner) { return; }
		ball.x += ball.vx;
		ball.y += ball.vy;
		if (ball.z > 0 || ball.vz > 0) {
			const h0 = Math.max(ball.z, 0) + Math.abs(ball.vz) * 8;
			ball.z += ball.vz;
			ball.vz -= GRAV + (ball.dipG || 0);
			if (ball.dipR) { ball.dipG = Math.min(DIP_MAX, ball.dipG + ball.dipR); }   // a dipping shot: gravity comes back on it as it goes (22a)
			if (ball.curlT > 0) { ball.vx += ball.cax; ball.vy += ball.cay; ball.curlT--; }
			if (cond.wind.s) { const h = Math.min(1, ball.z / 30); ball.vx += cond.wind.ax * h; ball.vy += cond.wind.ay * h; }
			ball.vx *= AIR_DRAG;
			ball.vy *= AIR_DRAG;
			if (ball.airK) { ball.vx *= ball.airK; ball.vy *= ball.airK; }   // a struck shot loses pace to the air faster than a floated ball (22a)
			if (ball.z <= 0) {
				// Landing: a small bounce, and the grass takes some pace off.
				ball.z = 0; ball.curlT = 0; ball.dipG = 0; ball.dipR = 0; ball.airK = 0;
				ball.vz = -ball.vz > 2 ? -ball.vz * cond.bounce : 0;
				ball.vx *= cond.land; ball.vy *= cond.land;
				if (cond.wet && h0 > 20) { splash(ball.x, ball.y); }
			}
		} else {
			ball.vx *= cond.roll;
			ball.vy *= cond.roll;
		}
		if (ball.z > 0) { predictLanding(); }
		ball.spin += Math.hypot(ball.vx, ball.vy) * 0.25;
		const inMouth = ball.y > GOAL_T + 4 && ball.y < GOAL_B - 4 && ball.z <= 55;   // higher is over the bar
		if (state === "play" && (ball.y < -4 || ball.y > FH + 4)) {
			// Over a touchline: a throw-in to the side that didn't touch it last.
			raiseFlag(ball.x, "out");
			awardThrow(lastTouch === 0 ? 1 : 0, ball.x, ball.y < 0);
			return;
		}
		if (state !== "play") {
			if (ball.y < 5) { ball.y = 5; ball.vy = Math.abs(ball.vy) * 0.7; }
			if (ball.y > FH - 5) { ball.y = FH - 5; ball.vy = -Math.abs(ball.vy) * 0.7; }
		}
		if (ball.x < -2 || ball.x > FW + 2) {
			// Inside a goal: the net soaks up the ball.
			if (inMouth || state === "goal") {
				ball.x = clamp(ball.x, -NET + 5, FW + NET - 5);
				ball.y = clamp(ball.y, GOAL_T + 5, GOAL_B - 5);
				if (ball.x <= -NET + 5 || ball.x >= FW + NET - 5) { ball.vx *= -0.2; }
				ball.vx *= 0.9; ball.vy *= 0.9;
				checkGoal();
				return;
			}
		}
		if (!inMouth) {
			if (state === "play") {
				// Over the goal line (wide, or over the bar): a corner or a goal kick. Unless it clipped the
				// woodwork on the way: only a ball already going out can hit it, so no goal is ever lost.
				if (ball.x < -4) { if (woodwork(true)) { return; } outOfPlay(true); return; }
				if (ball.x > FW + 4) { if (woodwork(false)) { return; } outOfPlay(false); return; }
			} else {
				if (ball.x < 5) { ball.x = 5; ball.vx = Math.abs(ball.vx) * 0.7; }
				if (ball.x > FW - 5) { ball.x = FW - 5; ball.vx = -Math.abs(ball.vx) * 0.7; }
			}
		}
		checkGoal();
	}

