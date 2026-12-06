	/* ---------- striking the ball ----------
	   How a shot flies once it is struck. Every shot from open play used to run along the grass in a
	   straight line, whatever the technique. Now the technique decides the flight:
	     roll    a side-foot pass into the corner, along the grass;
	     place   a side-foot curler: lower pace, a little off the grass, bending away from the keeper;
	     drive   off the laces: flat and rising, higher (and wilder) the harder it is hit;
	     dip     a go from distance: it climbs, swerves a touch, then drops late under the bar;
	     volley  first time off a dropping ball: struck where it is met, the hardest to keep down.
	   A shot is hit far harder than a lofted pass, so it flies flatter: part of gravity is taken off it
	   (ball.dipG below zero), and for the dipper gravity grows as it goes (ball.dipR, a frame at a time). */
	// Which technique. Pure, so the tests can ask it. c: power 0..1, far (a go from distance), volley
	// (first time off a dropping ball), calm (a finisher with time to pick his spot).
	function shotKind (c, rnd = Math.random) {
		if (c.volley) { return "volley"; }
		if (c.power < 0.42 || c.calm) { return rnd() < 0.3 ? "roll" : "place"; }
		if (c.far && c.power > 0.55) { return rnd() < 0.5 ? "dip" : "drive"; }
		return "drive";
	}
	// How much of gravity each kind of shot is spared at the strike (0 = none of it, 1 = all of it).
	const SHOT_HIGH = 0.12;   // how much harder a shot right under the bar is to save than one at his waist (see contest)
	const SHOT_PACE = { roll: 0.92, place: 0.92, drive: 1, dip: 0.95, volley: 1.04 };
	// A struck shot loses pace to the air much as a rolling ball does to the grass (a floated pass, hit
	// softly, loses far less: AIR_DRAG). So a shot from distance arrives slow enough for a set keeper to
	// get across, as it always has here; close in there is no time for it to matter.
	const SHOT_DRAG = 0.985;
	const SHOT_FLAT = { place: 0.5, drive: 0.62, dip: 0.85, volley: 0.55 };
	const DIP_MAX = GRAV * 0.5;   // the most extra gravity a dipping shot ends up under (stepBall, predictLanding)
	// The height a first-time ball is met at: a ball taken on the chest or thigh is drawn dropping to his
	// feet over 14 frames (ballDrawH3), so a volley leaves from where the boot meets it, not from the grass.
	function volleyZ (p) {
		const rs = frame - (p.gotAt ?? -99);
		return p.recv && (p.recvZ || 0) > 10 && rs >= 0 && rs < 14 ? (p.recvZ || 0) * Math.pow(1 - rs / 14, 2) : 0;
	}
	// Give the shot just struck (kick has set its line and pace) its flight. power: 0..1.
	// o.kind forces a technique; o.calm asks for a placed finish; o.pen: a penalty (never ballooned here:
	// takePenalty decides the misses itself). Returns the kind.
	function shotFlight (p, power, o = {}) {
		const goalX = attackX(p.team), sp0 = Math.hypot(ball.vx, ball.vy);
		if (sp0 < 2 || ball.vx * (goalX - ball.x) <= 0) { return null; }   // not toward that goal: leave it on the grass
		const z0 = volleyZ(p), far = Math.abs(goalX - p.x) > FW * 0.27;
		const kind = o.kind || shotKind({ power, far, volley: z0 > 4, calm: o.calm });
		p.kickK = kind; ball.shotK = kind;
		// Pace at the strike: a side-foot gives up some for the placing, a dipper is hit with spin rather
		// than through it, a volley caught right flies.
		const pace = SHOT_PACE[kind];
		ball.vx *= pace; ball.vy *= pace;
		if (kind === "roll") { return kind; }
		// Frames to the goal line, through the air.
		const sp = sp0 * pace, dl = Math.abs(goalX - ball.x) * sp / Math.abs(ball.vx);
		ball.airK = SHOT_DRAG / AIR_DRAG;
		const T = Math.max(3, Math.round(Math.log(Math.max(0.05, 1 - dl * (1 - SHOT_DRAG) / sp)) / Math.log(SHOT_DRAG)));
		// Its height at the line (the bar is at 55). Harder is higher and less sure, and so is further out; a
		// poor finisher leans back.
		const sho = A(p, "sho"), q = clamp(finQ(p), 0.35, 2), wild = clamp((power - 0.7) / 0.3, 0, 1);
		let zG;
		if (kind === "place") { zG = 5 + Math.abs(gauss()) * 8; }
		else if (kind === "dip") { zG = 22 + gauss() * (9 + 4 * q); }
		else if (kind === "volley") { zG = 26 + gauss() * (26 + 6 * q); }
		else { zG = 8 + power * 14 + wild * 10 + dl / 50 + gauss() * (6 + 5 * q + 8 * wild + dl / 60) + Math.max(0, 65 - sho) * 0.4 * power; }
		zG = clamp(zG, 1.5, o.pen ? 46 : 110);
		// Gravity on it: lighter than on a floated ball; on the dipper it grows past full by the line (topspin).
		const g0 = GRAV * (1 - SHOT_FLAT[kind]), g1 = kind === "dip" ? GRAV + DIP_MAX : g0, r = (g1 - g0) / T;
		ball.dipG = g0 - GRAV; ball.dipR = r;
		ball.z = z0;
		// Launched so that, flown as stepBall flies it, it is at zG after T frames.
		ball.vz = (zG - z0 + g0 * T * (T - 1) / 2 + r * T * (T - 1) * (T - 2) / 6) / T;
		// And the bend. A placed shot starts inside and bends away from the keeper toward the post; a
		// dipper swerves one way or the other; a drive is all but straight. Solved (setCurl) to cross the
		// line where it was aimed, so the bend fools the keeper's first step without moving the target.
		if (!o.pen) {
			const yL = ball.y + ball.vy / Math.abs(ball.vx) * Math.abs(goalX - ball.x);
			const in0 = Math.sign(ball.vx * (FH / 2 - yL)) || (Math.random() < 0.5 ? 1 : -1);
			const bow = kind === "place" ? in0 * clamp(dl * 0.04, 3, 14) * (0.5 + 0.5 * Math.random())
				: kind === "dip" ? (Math.random() < 0.5 ? 1 : -1) * clamp(dl * 0.02, 2, 9)
				: gauss() * (kind === "volley" ? 3 : 1.5);
			setCurl(T, bow, SHOT_DRAG);
		}
		predictLanding();
		return kind;
	}
