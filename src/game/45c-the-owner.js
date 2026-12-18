	/* ---------- the owner in the directors' box ----------
	   In a match of your club's (not a friendly, a watched fixture, the tutorial or the corner shootout) the owner
	   sits in the directors' box: the seat nearest the halfway line in the first row above the dugouts, in the main
	   stand behind them (43 keeps it free of a fan), in a dark suit. He is on his feet applauding your goals, holds
	   his head after one against you, and if you are losing badly late on he gets up and leaves before the end. At
	   the restart after a goal, and as he leaves, the touchline cam (45a) cuts to him for a moment with a caption.
	   His money sets how hard he takes it: the more he put in this summer (the owner's money taken in the transfer
	   window, 18l's ledger), the wilder he is for a goal, the longer he is on camera, the sooner he walks out of a
	   defeat, and the captions say what he paid. Drawing and words only: nothing here touches the match. */
	const OWNER_SC3 = 0.84;   // a touch smaller than the men on the touchline: the fans round him are built smaller
	const owner3 = { x: 0, y: 0, vx: 0, vy: 0, dir: -Math.PI / 2, stride: 0, runAmt: 0, idlePh: 0.4, role: "staff", team: -1, st: 0, look: { skin: "#e0ac86", hair: "#9a9a9a", style: "short", face: 5 } };
	const OWNER_KIT3 = { shirt: "#2c3038", shorts: "#2c3038", socks: "#15171b", second: "#e9e9e9", pattern: 0, ink: "#2c3038", gloves: null, sleeves: true, boots: "#0f0f10", ring: null };
	// k: what he is doing ("up" on his feet for a goal, "head" after one against, "" sat watching); cut: the cutaway
	// owed at the next restart; left: he has gone home (walkT: how far through the walk out).
	const ownerFx = { k: "", t0: 0, until: 0, cut: "", left: false, leaveAt: 0, gone: false, big: false, mild: false };
	const ownerLive = () => mode === "league" && !!league && !!leagueMatch && !leagueMatch.intl && !(typeof watching === "function" && watching()) && !shoot && !bulkSim;
	function ownerReset () {
		Object.assign(ownerFx, { k: "", t0: 0, until: 0, cut: "", left: false, leaveAt: 0, gone: false, big: false, mild: false });
		owner3.x = 0; owner3.vx = 0; owner3.runAmt = 0; owner3.st = 0;
	}
	// His stake this season: the owner's money you took this summer (psrLedger's owner, in the game's unit), and k, 0
	// to 1, how much it weighs on him (full at £50m).
	function ownerStake () {
		const c = league && league.club, L = c && c.psr, amt = L && Number.isFinite(L.owner) ? Math.max(0, L.owner) : 0;
		return { amt, k: clamp(amt / 2.5, 0, 1) };
	}
	// With money in, the caption says how much ({m}).
	const OWNER_PAID = {
		goal: [ "The owner, who put {m} in this summer, is on his feet", "{m} of his own money in this summer, and the owner is loving this" ],
		against: [ "The owner, who put {m} in this summer, does not look happy", "The owner put {m} in this summer. He holds his head" ],
		leave: [ "The owner put {m} in this summer. He has seen enough, and he's gone", "The owner, {m} in this summer, walks out before the end" ]
	};
	const OWNER_LINES = {
		goal: [ "The owner is on his feet in the directors' box", "Applause from the directors' box", "The owner likes that one" ],
		against: [ "The owner holds his head", "Not what the owner wanted to see", "Stony faces in the directors' box" ],
		leave: [ "The owner has seen enough. He's leaving early", "The owner gets up and goes, with time still to play" ]
	};
	// A goal: up applauding (yours) or hands on his head (theirs), and the cut owed at the restart.
	function ownerGoal (scorer) {
		if (!ownerLive() || ownerFx.left) { return; }
		const now = performance.now();
		const sk = ownerStake().k;
		ownerFx.big = sk >= 0.5; ownerFx.mild = sk < 0.3;   // a big stake: both arms up for yours, up on his feet for theirs; none: he stays sat for theirs
		ownerFx.k = scorer === 0 ? "up" : "head"; ownerFx.t0 = now; ownerFx.until = now + 20000;   // (held until the cut has shown him)
		ownerFx.cut = scorer === 0 ? "goal" : "against";
	}
	// The restart after a goal (27): the director cuts to the directors' box. It takes the place of the bench's cutaway.
	function ownerCutDue () {
		const k = ownerFx.cut;
		ownerFx.cut = "";
		return k ? ownerCut(k) : false;
	}
	function ownerCut (kind) {
		if (!ownerLive() || mode === "tutorial" || coarse || state === "intro" || state === "full") { return false; }
		const now = performance.now(), seed = Math.floor(now / 7);
		tlc = { t0: now, team: 0, pose: "owner", owner: kind, line: ownerLine(kind, seed), seed, fouler: null };
		tlcLast = now;
		if (kind !== "leave") { ownerFx.until = now + TLC_MS + 1200 + 2400 * ownerStake().k; }   // a big stake: on his feet a while after
		return true;
	}
	function ownerLine (kind, seed) {
		const { amt } = ownerStake();
		return amt > 0 ? pickOf(OWNER_PAID[kind] || OWNER_PAID.goal, seed).replace("{m}", money(amt)) : pickOf(OWNER_LINES[kind] || OWNER_LINES.goal, seed);
	}
	// Losing badly late on: he gets up and goes. Three behind in the last fifth; with a big stake two behind in the
	// last quarter. Checked a couple of times a second.
	function ownerTick () {
		if (!ownerLive() || ownerFx.left || state !== "play" || frame % 30) { return; }
		const big = ownerStake().k >= 0.5;
		if (score[1] - score[0] >= (big ? 2 : 3) && 1 - timeLeft / Math.max(1, matchLen) >= (big ? 0.75 : 0.8)) {
			ownerFx.left = true; ownerFx.leaveAt = performance.now(); ownerFx.k = "";
			ownerCut("leave");
		}
	}
	// The owner's pose on a figure already placed by pose3D: st 0 sat, 1 on his feet; k his reaction; ph his idle phase.
	// On his feet for a goal he claps (benchStand3D's second man), or with a big stake (big) both arms up and out;
	// hands on his head after one against.
	function ownerPose3D (r, st, k, ph, big = false) {
		benchPose3D(r, st, ph, 0, k === "up" ? (big ? 0 : 1) : 0, k === "head" ? "head" : "");
		if (!k && st < 0.5) { r.spine.rotation.z = -0.04; r.neck.rotation.z = 0.06; for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 0.35; r.el[i].rotation.z = 1.1; } }   // sat back, hands in his lap
	}
	// Drawn last of all the figures (42), so the main picture can leave him out when the near stand is not drawn
	// (from the gantry he would float in front of the camera): the part counts before him are kept, and the
	// touchline cam puts him back for its own render.
	const OWNER_CNT3 = {};
	let ownerRig3 = null;
	function owner3D () {
		ownerRig3 = null;
		const F = G3.fig, S = G3.ownerSeat;
		if (!F || !S || !ownerLive() || ownerFx.gone || state === "intro" || F.n >= MAXF3) { return; }
		const now = performance.now(), dt = state === "paused" ? 0 : frameDt / 16.7, q = owner3;
		if (ownerFx.k && now > ownerFx.until) { ownerFx.k = ""; }
		if (!q.x || (!ownerFx.left && Math.abs(q.x - S.x) > 1)) { q.x = S.x; q.y = S.z; q.vx = 0; }
		let want = ownerFx.k === "head" && ownerFx.mild ? 0 : ownerFx.k ? 1 : 0;   // (no money in: he takes theirs sat down)
		if (ownerFx.left) {
			// Up, a moment, then along the row to the aisle and away; gone after a few seconds.
			const se = (now - ownerFx.leaveAt) / 1000;
			want = 1;
			if (se > 1.1) { q.vx += (0.55 - q.vx) * Math.min(1, 0.08 * dt); q.x += q.vx * dt; }
			if (se > 6) { ownerFx.gone = true; return; }
		}
		q.st += (want - q.st) * Math.min(1, (want ? 0.1 : 0.05) * dt);
		q.runAmt += (Math.min(1, Math.abs(q.vx) / 2.6) - q.runAmt) * Math.min(1, 0.1 * dt);
		q.stride += Math.PI * 2 * (0.95 + 0.5 * Math.abs(q.vx)) / 60 * clamp(Math.abs(q.vx) / 0.4, 0, 1) * dt; q.idlePh += 0.028 * dt;
		const walking = Math.abs(q.vx) > 0.15, st = q.st, sit = 1 - st, fx = Math.cos(S.dir), fz = Math.sin(S.dir);
		for (const k in F.parts) { OWNER_CNT3[k] = F.cnt[k]; }
		const bl = F.blobs.count, lo = F.longs.count, co = F.contacts.count, r = F.rigs[F.n];
		pose3D(r, q, q.x + fx * 3 * sit, q.y + fz * 3 * sit, walking ? 0 : S.dir, 0, 0);   // (sat: forward on the seat, his shins down in front of it)
		if (!walking) { ownerPose3D(r, st, ownerFx.k, reduceMotion ? 0 : q.idlePh, ownerFx.big); }
		r.root.scale.setScalar(OWNER_SC3);
		r.root.position.y = S.y + (2.6 - 9.2 * OWNER_SC3) * sit;   // his seat's pan, or the step he stands on
		commitFigure3D(r, q.look, OWNER_KIT3, null);
		F.blobs.count = bl; F.longs.count = lo; F.contacts.count = co;   // no shadow on the grass below the stand
		ownerRig3 = r;
	}
	// on: the owner in this render or not (only matters while the near stand is hidden).
	function ownerShow3D (on) {
		const F = G3.fig;
		if (!F || !ownerRig3 || G3.showNear) { return; }
		for (const k in F.parts) { F.parts[k].count = on ? F.cnt[k] : OWNER_CNT3[k]; }
		if (ownerRig3.body) { ownerRig3.body.visible = on; }
	}
	// The touchline cam's camera on him (45a's tlcRender3D): out over the front of the stand and above him, looking
	// down past the tunnel's roof (from his own height it hid all but his head). Returns false with nobody to film.
	function ownerCam3D (c, el) {
		const S = G3.ownerSeat;
		if (!S || !ownerRig3) { return false; }
		const q = owner3, fx = Math.cos(S.dir), fz = Math.sin(S.dir), push = reduceMotion ? 0 : Math.min(1, el / TLC_MS) * 10;
		c.position.set(q.x + fx * (78 - push) - fz * 10, S.y + 42, q.y + fz * (78 - push) + fx * 10);
		c.lookAt(q.x, S.y + 12, q.y);
		return true;
	}
	// The cutaway in 2D (and in 3D without a stand to sit in): padded seats, two men in suits beside him, and the
	// owner sat, up applauding, holding his head, or walking out of the picture.
	function drawOwner2D (w, h, el, t, mo, col) {
		const kind = tlc.owner;
		ctx.fillStyle = "#141a22"; ctx.fillRect(0, 0, w, h);
		for (let r = 0; r < 3; r++) {   // the padded seats, row on row, in the club's colour
			ctx.fillStyle = shadeHex(col, 0.35 + r * 0.08);
			for (let c = 0; c < 9; c++) { ctx.fillRect(6 + c * 33, 18 + r * 46, 26, 30); }
		}
		ctx.fillStyle = "#2a2f36"; ctx.fillRect(0, h * 0.82, w, h * 0.18);   // the front of the box
		ctx.fillStyle = col; ctx.fillRect(0, h * 0.82, w, 3);
		for (let i = 0; i < 2; i++) {   // the other directors, sat, a little out of focus
			const sx = i ? 236 : 64, base = h * 0.82;
			ctx.globalAlpha *= 0.85;
			ctx.fillStyle = "#23262c"; tlcCapsule(sx, base, 15, sx, base - 32, 16);
			ctx.fillStyle = i ? "#c68a5e" : "#f1c9a5"; ctx.beginPath(); ctx.arc(sx, base - 52, 10, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = i ? "#1a1310" : "#7d7d7d"; ctx.beginPath(); ctx.arc(sx, base - 55, 10, Math.PI, 0); ctx.fill();
			ctx.globalAlpha /= 0.85;
		}
		// The owner, in the middle: up for a goal (or to leave), sat otherwise.
		const up = kind === "leave" || (ownerFx.k && !(ownerFx.k === "head" && ownerFx.mild)) ? Math.min(1, el / 350) : 0, walk = kind === "leave" ? Math.max(0, el - 900) / 1000 * 90 * (mo ? 1 : 0.5) : 0;
		const mx = 150 + walk, base = h * 0.82 + 4 - up * 26, sh = base - 44;
		ctx.fillStyle = "#2c3038"; tlcCapsule(mx, base, 17, mx, sh + 8, 19);   // the suit
		ctx.fillStyle = "#e9e9e9"; ctx.beginPath(); ctx.moveTo(mx - 6, sh - 2); ctx.lineTo(mx + 6, sh - 2); ctx.lineTo(mx, sh + 14); ctx.closePath(); ctx.fill();   // the shirt
		ctx.fillStyle = col; ctx.fillRect(mx - 1.5, sh + 2, 3, 16);   // a tie in the club's colour
		const clap = mo ? Math.abs(Math.sin(t * 14)) : 0.5;
		ctx.fillStyle = "#2c3038";
		if (kind === "against") {   // elbows out, hands on top of his head
			tlcCapsule(mx - 17, sh + 4, 5, mx - 22, sh - 22, 4.5); tlcCapsule(mx - 22, sh - 22, 4.5, mx - 6, sh - 34, 4);
			tlcCapsule(mx + 17, sh + 4, 5, mx + 22, sh - 22, 4.5); tlcCapsule(mx + 22, sh - 22, 4.5, mx + 6, sh - 34, 4);
		} else if (kind === "goal" && up > 0.5 && ownerFx.big) {   // both arms up and out
			tlcCapsule(mx - 17, sh + 4, 5, mx - 30, sh - 16, 4.5); tlcCapsule(mx - 30, sh - 16, 4.5, mx - 34 - 2 * clap, sh - 38, 4);
			tlcCapsule(mx + 17, sh + 4, 5, mx + 30, sh - 16, 4.5); tlcCapsule(mx + 30, sh - 16, 4.5, mx + 34 + 2 * clap, sh - 38, 4);
		} else if (kind === "goal" && up > 0.5) {   // hands meeting in front of his chest
			tlcCapsule(mx - 17, sh + 4, 5, mx - 10, sh + 22, 4.5); tlcCapsule(mx - 10, sh + 22, 4.5, mx - 3 - 4 * clap, sh + 10, 4);
			tlcCapsule(mx + 17, sh + 4, 5, mx + 10, sh + 22, 4.5); tlcCapsule(mx + 10, sh + 22, 4.5, mx + 3 + 4 * clap, sh + 10, 4);
		} else { tlcCapsule(mx - 17, sh + 4, 5, mx - 14, sh + 34, 4.5); tlcCapsule(mx + 17, sh + 4, 5, mx + 14, sh + 34, 4.5); }
		ctx.fillStyle = "#e0ac86"; ctx.beginPath(); ctx.ellipse(mx, sh - 16, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = "#9a9a9a"; ctx.beginPath(); ctx.ellipse(mx, sh - 23, 11.5, 7, 0, Math.PI, 0); ctx.fill();   // grey, well cut
		ctx.fillStyle = "#3b1210"; ctx.fillRect(mx - 4, sh - 8, 8, kind === "goal" ? 3 : 1.5);
	}
