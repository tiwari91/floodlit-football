	/* ---------- the touchline cam ----------
	   A broadcast cutaway in the corner of the screen while play goes on: a foul, a card or a near
	   miss and the director cuts to the touchline for a couple of seconds. The manager steps up in
	   his technical area and lets the referee have it (or holds his head), the bench behind him
	   rises or protests, and the caption says what he is shouting. Drawn only while it is showing;
	   never in bulk simulation, the tutorial, the corner shootout, or on a phone. */
	const TLC_MS = 2600, TLC_GAP = 22000, TLC_CARD_GAP = 6000;   // rare enough to stay a treat: about two or three a half
	let tlc = null, tlcLast = -1e9;
	const pickOf = (list, seed) => list[Math.abs(Math.floor(seed)) % list.length];
	function benchReact (kind, o = {}) {
		staffReact(kind, o);
		if (bulkSim || mode === "tutorial" || mode === "corners" || shoot || coarse || state === "intro") { return; }
		const now = performance.now();
		if (now - tlcLast < (o.card || kind === "sub" ? TLC_CARD_GAP : TLC_GAP)) { return; }   // a run of fouls doesn't keep cutting away; a card or a change nearly always does
		if (kind === "foul" && !o.card && Math.random() < 0.5) { return; }   // not every ordinary foul
		const seed = Math.floor(now / 7);
		let team, pose, line;
		if (kind === "foul") {
			team = o.fouled;
			pose = o.red ? "furious" : "shout";
			line = pickOf(o.red ? [ "Off! Get him off, ref!", "That's a red! A RED!" ] : o.card ? [ "Book him, ref!", "That's a card, surely!", "Every time! Book him!" ] : [ "Referee!", "That's a foul, ref!", "Come on, ref! Free kick!", "He's been clattered, ref!" ], seed);
		} else if (kind === "behind") {
			team = o.team; pose = Math.random() < 0.5 ? "furious" : "anguish";
			line = pickOf([ "Wake up! Wake up!", "That's not good enough!", "Come on! Concentrate!", "Who was marking him?!", "Sort it out at the back!" ], seed);
		} else if (kind === "near") {
			team = o.team; pose = "anguish";
			line = pickOf([ "So close!", "How's that not in?!", "Unlucky! Keep going!", "Ohh! Inches!" ], seed);
		} else if (kind === "sub") {
			team = o.team; pose = "instruct";
			line = subLine(o.pos, o.diff, seed);
		} else { return; }
		if (team !== 0 && team !== 1) { return; }
		tlc = { t0: now, team, pose, line, seed, fouler: kind === "foul" ? o.offender : null };
		tlcLast = now;
		shoutSfx(pose);
	}
	// What the manager tells a substitute with his arm round him, by where the man plays and how the game stands for
	// his side (ahead, level or behind): a defender sent on to see a lead out is told something else than a forward
	// sent on to find a goal. Several of each, picked by the moment.
	const SUB_LINES = {
		gk: { ahead: [ "Talk to them. Organise it.", "Big hands now, keep it tight" ], level: [ "Command your box", "Talk to your back four" ], behind: [ "Get it out quick to the wide men", "Quick throws, quick kicks, go" ] },
		def: { ahead: [ "Keep it tight, no silly fouls", "Head everything, see it out" ], level: [ "Stay with your man, win your headers", "Tidy at the back, nothing daft" ], behind: [ "Push up, start it from the back", "Get it forward early" ] },
		mid: { ahead: [ "Keep the ball, slow it down", "Sit in front of the back four" ], level: [ "Get on the ball, make it tick", "Win it back, then play" ], behind: [ "Get forward, support the front men", "Shoot when you see it" ] },
		fwd: { ahead: [ "Hold it up, run the clock down", "Chase everything, make them work" ], level: [ "Get on the left, run at them", "Get in behind them, stretch them" ], behind: [ "Get in the box, we need a goal", "Run at them, get us back in it" ] }
	};
	const subLine = (pos, diff, seed = 0) => { const b = SUB_LINES[pos] || SUB_LINES.mid; return pickOf(diff > 0 ? b.ahead : diff < 0 ? b.behind : b.level, seed); };
	// A change has been decided for side t (30): one warming up runs back to the manager for his word, or (nobody
	// warming up: the first half, or the group used up) the manager gives it at once, by the dugout.
	function subCalled (t, o = {}) {
		if (!warmCall(t, o)) { benchReact("sub", { ...o, team: t }); }
	}
	// A man's shout, synthesised: two voiced syllables through a mouth-like filter, behind the Sound setting.
	function shoutSfx (pose) {
		if (!soundOn || !audio) { return; }
		try {
			const t = audio.currentTime, hi = pose === "furious" ? 1.15 : pose === "anguish" ? 0.85 : 1;
			voices(t, 1, 220 * hi, 185 * hi, 0.32, 0.05, 1500, 0.35);
			voices(t + 0.36, 1, 250 * hi, 160 * hi, 0.5, 0.05, 1500, 0.35);
		} catch (e) { /* audio is a nicety */ }
	}
	function tlcCapsule (x1, y1, r1, x2, y2, r2) {
		const a = Math.atan2(y2 - y1, x2 - x1);
		ctx.beginPath(); ctx.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2); ctx.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2); ctx.closePath(); ctx.fill();
	}
	const tlcHash = n => { let h = (n * 2654435761) >>> 0; h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; return (h >>> 0) / 4294967296; };
	// The touchline cam in the 3D view: a second camera on the grass in front of the technical area,
	// filming the real 3D manager (posed and gesturing by staff3D) into the corner box. The 2D overlay
	// then adds only the frame, the bubble and the caption. Returns true when it drew this frame.
	const TLC_FOV3 = 26;
	function tlcRender3D () {
		G3.tlcReal = false; G3.tlcSeen = null;
		if (!tlc || !G3.renderer || state === "intro" || state === "full" || cutaway3D() || replayOn()) { return false; }   // (the replay has no overlay to dress the box)
		const el = performance.now() - tlc.t0;
		if (el > TLC_MS) { return false; }
		const sf = staff3[tlc.team], m = sf && sf.mgr;
		if (!tlc.owner && (!m || !m.x)) { return false; }
		const T = THREE;
		if (!G3.tlcCam) { G3.tlcCam = new T.PerspectiveCamera(TLC_FOV3, 300 / 170, 4, 9000); }
		const c = G3.tlcCam, sw = endsSwapped(), bx = ball ? (sw ? FW - ball.x : ball.x) : FW / 2;
		if (tlc.owner) { if (!ownerCam3D(c, el)) { return false; } }   // the directors' box (45c)
		else {
		// Out on the grass, a little to the side the play is on (he faces the ball), at chest height;
		// a slow push in over the cut, as a handheld operator would.
		const push = reduceMotion ? 0 : Math.min(1, el / TLC_MS) * 14, side = clamp((bx - m.x) * 0.12, -34, 34);
		const sway = reduceMotion ? 0 : Math.sin(el / 700) * 1.2;
		c.position.set(m.x + side + sway, 23, m.y - 104 + push);
		c.lookAt(m.x + side * 0.15, 18 + sway * 0.3, m.y);
		}
		// The box, in the 3D canvas's pixels: the 2D overlay is drawn in SW x SH units times its scale.
		const R = G3.renderer, sz = R.getSize(new T.Vector2()), kx = sz.x / (canvas.width / scale), ky = sz.y / (canvas.height / scale);
		const w = 300, h = 170, fadeIn = Math.min(1, el / 180), x0 = SW - w - 16 + (1 - fadeIn) * 24, y0 = SH - h - 16 - tickerUp();
		const vx = Math.round(x0 * kx), vw = Math.round(w * kx), vh = Math.round(h * ky), vy = Math.round(sz.y - (y0 + h) * ky);
		c.aspect = vw / Math.max(1, vh); c.updateProjectionMatrix();
		// The near stand is behind him: show it for this render only.
		const near = [ G3.nearStand, ...(G3.nearRoof || []), G3.crowd && G3.crowd.near, G3.crowd && G3.crowd.nearHi ].filter(Boolean);
		const was = near.map(o => o.visible);
		for (const o of near) { o.visible = true; }
		if (tlc.owner) { ownerShow3D(true); }
		R.setScissorTest(true); R.setScissor(vx, vy, vw, vh); R.setViewport(vx, vy, vw, vh);
		try { R.render(G3.scene, c); } finally {
			R.setScissorTest(false); R.setViewport(0, 0, sz.x, sz.y);
			near.forEach((o, i) => { o.visible = was[i]; });
			if (tlc.owner) { ownerShow3D(false); }
		}
		G3.tlcReal = true;
		G3.tlcSeen = [ c.position.x, c.position.y, c.position.z, c.fov ];   // (the finer bodies for the men close to it: 41 wantHi3D)
		return true;
	}
	function drawTouchlineCam () {
		if (!tlc) { return; }
		const el = performance.now() - tlc.t0;
		if (el > TLC_MS || state === "intro" || state === "full") { tlc = null; return; }
		const w = 300, h = 170, x0 = SW - w - 16, y0 = SH - h - 16 - tickerUp();
		const fadeIn = Math.min(1, el / 180), fadeOut = Math.min(1, (TLC_MS - el) / 260), a = Math.min(fadeIn, fadeOut);
		const t = reduceMotion ? 0.6 : el / 1000, mo = reduceMotion ? 0 : 1;
		const kit = KITS[tlc.team] || KITS[0], col = kit.outfield, coat = tlc.team === 0 ? "#1d2330" : "#33252a";
		ctx.save();
		ctx.globalAlpha = a;
		ctx.translate(x0 + (1 - fadeIn) * 24, y0);
		// The frame and a soft drop shadow, like a broadcast box.
		const real = view3D() && G3.tlcReal;   // the 3D camera filmed him: only the box's dressing is drawn here
		ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
		if (real) { ctx.fillRect(w, 5, 4, h); ctx.fillRect(4, h, w - 4, 5); } else { ctx.fillRect(4, 5, w, h); }
		ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
		if (!real && tlc.owner) { drawOwner2D(w, h, el, t, mo, col); }
		else if (!real) {
		// The stand behind: rows of fans in the home colours, out of focus.
		const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
		sky.addColorStop(0, "#0b1016"); sky.addColorStop(1, "#1a2028");
		ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.55);
		const homeCol = (KITS[homeSide] || KITS[0]).outfield;
		for (let r = 0; r < 7; r++) {
			for (let c = 0; c < 30; c++) {
				const n = r * 31 + c, hx = c * 10.5 + (r % 2) * 5 + tlcHash(n) * 3, hy = 8 + r * 11 + (mo ? Math.sin(t * 6 + n) * (tlc.pose === "anguish" ? 1.4 : 0.6) : 0);
				ctx.fillStyle = tlcHash(n + 7) < 0.62 ? homeCol : tlcHash(n + 9) < 0.5 ? "#c9ccd2" : "#3a3f48";
				ctx.globalAlpha = a * 0.55;
				ctx.fillRect(hx, hy + 3, 6, 6);
				ctx.fillStyle = [ "#e0ac86", "#9c6a44", "#f1c9a5", "#6b4630" ][Math.floor(tlcHash(n + 3) * 4)];
				ctx.beginPath(); ctx.arc(hx + 3, hy, 2.4, 0, Math.PI * 2); ctx.fill();
			}
		}
		ctx.globalAlpha = a;
		// The advertising board and the grass of the technical area.
		ctx.fillStyle = "#0e1418"; ctx.fillRect(0, h * 0.56, w, 14);
		ctx.fillStyle = col; ctx.fillRect(0, h * 0.56 + 5, w, 3);
		const g = ctx.createLinearGradient(0, h * 0.64, 0, h);
		g.addColorStop(0, "#2d7a46"); g.addColorStop(1, "#1f5a33");
		ctx.fillStyle = g; ctx.fillRect(0, h * 0.64, w, h * 0.36);
		ctx.strokeStyle = "rgba(255, 255, 255, 0.6)"; ctx.lineWidth = 1.5; ctx.setLineDash([ 6, 4 ]);
		ctx.beginPath(); ctx.moveTo(0, h * 0.9); ctx.lineTo(w, h * 0.9); ctx.stroke(); ctx.setLineDash([]);   // the technical area's line
		// The dugout: a dark bay under a perspex roof, the substitutes in tracksuit tops on the bench.
		const dx0 = 8, dw = 150, dy0 = h * 0.4, dh = h * 0.3;
		ctx.fillStyle = "#11171c"; ctx.fillRect(dx0, dy0, dw, dh);
		ctx.fillStyle = "rgba(160, 200, 225, 0.28)"; ctx.fillRect(dx0 - 4, dy0 - 6, dw + 8, 7);
		ctx.fillStyle = "#2b3138"; ctx.fillRect(dx0, dy0 + dh * 0.72, dw, 4);   // the bench seat
		const rise = tlc.pose === "anguish" || tlc.pose === "furious" ? Math.min(1, el / 400) : tlc.pose === "shout" ? Math.min(0.5, el / 600) : 0;
		for (let i = 0; i < 5; i++) {
			const sx = dx0 + 16 + i * 29, up = rise * (0.6 + 0.4 * tlcHash(i + tlc.seed)) * 11, bob = mo ? Math.sin(t * 5 + i * 1.7) * 0.8 : 0;
			const base = dy0 + dh * 0.72 - up + bob;
			ctx.fillStyle = shadeHex(col, 0.55);
			tlcCapsule(sx, base, 6.5, sx, base - 13, 7.5);
			if (rise > 0.3 && tlc.pose !== "shout") {   // arms up or hands on heads
				ctx.fillStyle = shadeHex(col, 0.55);
				const arm = tlc.pose === "anguish" ? -0.4 : -1.1;
				for (const s of [ -1, 1 ]) { tlcCapsule(sx + s * 6, base - 11, 2.2, sx + s * (6 + Math.sin(arm) * 7), base - 11 - Math.cos(arm) * 13, 2); }
			}
			ctx.fillStyle = [ "#e0ac86", "#9c6a44", "#f1c9a5", "#6b4630", "#c68a5e" ][(i + tlc.team) % 5];
			ctx.beginPath(); ctx.arc(sx, base - 19, 5, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#1a1310"; ctx.beginPath(); ctx.arc(sx, base - 21, 5, Math.PI, 0); ctx.fill();
		}
		// A coach at the end of the dugout, in the club tracksuit.
		{
			const cx = dx0 + dw + 14, cy = h * 0.84;
			ctx.fillStyle = "#20252c"; tlcCapsule(cx - 3, cy, 3, cx - 3, cy - 22, 3); tlcCapsule(cx + 3, cy, 3, cx + 3, cy - 22, 3);
			ctx.fillStyle = shadeHex(col, 0.6); tlcCapsule(cx, cy - 22, 7, cx, cy - 40, 8);
			const pt = tlc.pose === "shout" || tlc.pose === "furious" ? 1 : 0;   // pointing at the incident
			ctx.fillStyle = shadeHex(col, 0.6); tlcCapsule(cx + 6, cy - 37, 2.4, cx + 6 + 14 * pt + 4, cy - 37 - 4 * pt + 12 * (1 - pt), 2.2);
			ctx.fillStyle = "#c68a5e"; ctx.beginPath(); ctx.arc(cx, cy - 47, 5.5, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#2b2018"; ctx.beginPath(); ctx.arc(cx, cy - 49, 5.6, Math.PI, 0); ctx.fill();
		}
		// The manager, nearest the camera in his technical area.
		{
			const step = Math.min(1, el / 450) * 10 * mo;
			const mx = 206 + step, gy = h * 0.97;
			const lean = tlc.pose === "anguish" ? -0.05 : 0.12 + (mo ? Math.sin(t * 8) * 0.04 : 0);
			const H = 112, hip = gy - H * 0.47, shY = hip - H * 0.3, shX = mx + Math.sin(lean) * H * 0.3;
			// legs, planted apart; shoes
			ctx.fillStyle = "#151a20";
			tlcCapsule(mx - 6, hip, 6.5, mx - 11, gy - 6, 5); tlcCapsule(mx + 6, hip, 6.5, mx + 12, gy - 6, 5);
			ctx.fillStyle = "#0b0b0b";
			ctx.beginPath(); ctx.ellipse(mx - 13, gy - 3, 8, 3.6, 0, 0, Math.PI * 2); ctx.ellipse(mx + 15, gy - 3, 8, 3.6, 0, 0, Math.PI * 2); ctx.fill();
			// the long coat
			ctx.fillStyle = coat;
			ctx.beginPath();
			ctx.moveTo(mx - 17, hip + 16); ctx.lineTo(shX - 19, shY + 4); ctx.quadraticCurveTo(shX, shY - 8, shX + 19, shY + 4); ctx.lineTo(mx + 17, hip + 16); ctx.closePath(); ctx.fill();
			ctx.strokeStyle = "rgba(255, 255, 255, 0.08)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(shX, shY + 2); ctx.lineTo(mx, hip + 14); ctx.stroke();   // the buttons' edge
			// arms, by pose
			const pump = mo ? Math.sin(t * 9) : 0;
			const arms = tlc.pose === "anguish" ? [ [ -2.5, -1.67 ], [ 2.5, 1.67 ] ]   // elbows out, hands on top of his head
				: tlc.pose === "instruct" ? [ [ -1.7, -1.0 ], [ 1.95 + pump * 0.05, 0.1 ] ]   // an arm round the substitute, the other pointing at the pitch
				: tlc.pose === "furious" ? [ [ -2.4 - pump * 0.25, -0.4 ], [ 2.4 + pump * 0.25, 0.4 ] ]   // both up, pumping
				: [ [ -1.35 - pump * 0.18, -0.35 ], [ 1.35 + pump * 0.18, 0.35 ] ];   // out wide, palms open: "Referee!"
			for (let i = 0; i < 2; i++) {
				const s = i ? 1 : -1, ax = shX + s * 15, ay = shY + 4, [ u, f ] = arms[i];
				const ex = ax + Math.sin(u) * 22, ey = ay + Math.cos(u) * 22, hx2 = ex + Math.sin(u + f) * 20, hy2 = ey + Math.cos(u + f) * 20;
				ctx.fillStyle = coat; tlcCapsule(ax, ay, 6, ex, ey, 5); tlcCapsule(ex, ey, 5, hx2, hy2, 4.2);
				ctx.fillStyle = "#d9a07a"; ctx.beginPath(); ctx.arc(hx2, hy2, 4.4, 0, Math.PI * 2); ctx.fill();
			}
			// the club scarf
			ctx.fillStyle = col; tlcCapsule(shX - 9, shY + 2, 4, shX + 9, shY + 2, 4); tlcCapsule(shX + 5, shY + 3, 3.2, shX + 7, shY + 30, 3.2);
			ctx.fillStyle = shadeHex(col, 0.6); ctx.fillRect(shX + 4, shY + 22, 6, 3);
			// head: jaw thrust forward when he shouts, mouth open
			const hx = shX + Math.sin(lean) * 8 + (tlc.pose === "anguish" ? 0 : 2), hy = shY - 15 + (mo ? Math.abs(pump) * -1.5 : 0);
			ctx.fillStyle = "#d9a07a"; ctx.beginPath(); ctx.ellipse(hx, hy, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "rgba(0, 0, 0, 0.14)"; ctx.beginPath(); ctx.ellipse(hx - 4, hy + 2, 7, 11, 0, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#3a3a3e"; ctx.beginPath(); ctx.ellipse(hx, hy - 7, 11.5, 7.5, 0, Math.PI, 0); ctx.fill();   // grey, as managers' hair is
			ctx.fillStyle = "#20140e";
			ctx.fillRect(hx - 6, hy - 3, 4, 2); ctx.fillRect(hx + 2, hy - 3, 4, 2);   // brows, furrowed
			const open = tlc.pose === "anguish" ? 2.5 : 3.5 + (mo ? Math.abs(pump) * 3 : 2);
			ctx.fillStyle = "#3b1210"; ctx.beginPath(); ctx.ellipse(hx + 0.5, hy + 6, 4, open, 0, 0, Math.PI * 2); ctx.fill();
		}
		}
		// What he's shouting, as a broadcast subtitle across the foot of the picture (above the name strip).
		ctx.font = "italic 700 12px Barlow, Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
		const quote = tlc.owner ? tlc.line : `\u201C${tlc.line}\u201D`;   // (the owner's is the director's caption, not a shout)
		ctx.fillStyle = "rgba(0, 0, 0, 0.62)"; ctx.fillRect(0, h - 42, w, 22);
		ctx.fillStyle = "#ffffff"; ctx.fillText(quote, w / 2, h - 30.5, w - 16);
		// The lower third: who this is.
		const name = tlc.owner ? "DIRECTORS' BOX · THE OWNER" : tlc.team === 0 ? "YOUR MANAGER" : `${(opp && opp.short ? opp.short : "THEIR").toUpperCase()} MANAGER`;
		ctx.fillStyle = "rgba(8, 13, 11, 0.86)"; ctx.fillRect(0, h - 20, w, 20);
		ctx.fillStyle = col; ctx.fillRect(0, h - 20, 5, 20);
		ctx.font = "700 11px Barlow, Arial, sans-serif"; ctx.textAlign = "left"; ctx.fillStyle = "#eef6ea";
		ctx.fillText(tlc.owner ? name : `TOUCHLINE CAM · ${name}`, 12, h - 9.5);
		ctx.restore();
		ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = "rgba(238, 246, 234, 0.5)"; ctx.lineWidth = 1; ctx.strokeRect(x0 + (1 - fadeIn) * 24 + 0.5, y0 + 0.5, w - 1, h - 1); ctx.restore();
	}
	function shadeHex (hex, f) {
		if (typeof hex !== "string" || hex[0] !== "#" || hex.length !== 7) { return hex; }
		const n = parseInt(hex.slice(1), 16);
		return `rgb(${[ n >> 16, (n >> 8) & 255, n & 255 ].map(v => Math.round(v * f)).join(",")})`;
	}

	/* ---------- the managers and benches in 3D ----------
	   Each manager stands in his technical area in front of his dugout, following play and pointing,
	   clapping, protesting, holding his head after a miss, arms up for a goal. The substitutes (in
	   bibs) and a coach (in a tracksuit) sit on the bench under the canopy and jump up for a goal.
	   The touchline cutaway shows the same manager, in the same coat. Home side in the left dugout. */
	const STAFF_COAT = [ "#1d2330", "#33252a" ];
	const staff3 = [ 0, 1 ].map(t => ({
		g: "", t: 0, up: 0, nextPoint: 3000 + t * 2500,
		mgr: { x: 0, y: 0, vx: 0, vy: 0, dir: -Math.PI / 2, stride: 0, runAmt: 0, idlePh: t * 3, role: "staff", team: t },
		bench: [ 0, 1, 2, 3 ].map(i => ({ x: 0, y: 0, vx: 0, vy: 0, dir: -Math.PI / 2, stride: 0, runAmt: 0, idlePh: i * 1.7 + t, role: "staff", team: t, hop: Math.random() * 6 })),
		look: [ 0, 1, 2, 3, 4 ].map(i => ({ skin: [ "#e0ac86", "#9c6a44", "#f1c9a5", "#6b4630", "#c98e64" ][(i + t * 2) % 5], hair: i === 0 ? (t ? "#7d7d7d" : "#2a1d14") : [ "#1b1410", "#3a2416", "#0e0b09", "#6a4a2a" ][i % 4], style: [ "short", "buzz", "shaved", "short", "buzz" ][(i + t) % 5], face: (i * 3 + t) % 8 }))
	}));
	// A gesture for a while: "up" (arms raised), "head" (hands on head), "clap", "protest", "point".
	function staffReact (kind, o = {}) {
		const now = performance.now(), set = (t, g, ms) => { if (t === 0 || t === 1) { staff3[t].g = g; staff3[t].t = now + ms; } };
		if (kind === "goal") {
			set(o.team, o.muted ? "clap" : "up", 4200); set(1 - o.team, o.muted ? "clap" : "head", 3200); if (!o.muted) { staff3[o.team].up = now + 4200; }
			// Now and then the manager loses it, Mourinho at Old Trafford: out of his area and away down
			// the touchline at full tilt, fists going, sliding on his knees at the end of it.
			if ((o.force || Math.random() < (o.mgr ?? (o.wild ? 0.85 : o.muted ? 0 : 0.3))) && !reduceMotion && !bulkSim) { staff3[o.team].sprint = { t0: now, dir: 0 }; staff3[o.team].g = ""; }
			// A late winner or equaliser: the substitutes and the coach come off the bench and race down the touchline too.
			if (o.wild && (o.team === 0 || o.team === 1) && !reduceMotion && !bulkSim) { staff3[o.team].runOn = { t0: now, dir: 0 }; }
		}
		else if (kind === "near") { set(o.team, Math.random() < 0.6 ? "head" : "clap", 2200); benchMoodSet3(o.team, "head", 2400); }   // the bench holds its head too
		else if (kind === "behind") { set(o.team, "head", 3200); }   // behind after conceding: head in hands on the touchline
		else if (kind === "foul") { set(o.fouled, "protest", 2400); if (o.card) { benchMoodSet3(o.offender, "protest", 2800); } }   // a card against them: their bench is up protesting
		else if (kind === "sub") { set(o.team, o.runner ? "instruct" : "point", WARM_TALK3 * 1000); if (o.team === 0 || o.team === 1) { staff3[o.team].nextPoint = performance.now() + 6000; } }   // a word for the man coming on
	}
	// The bench's own mood, apart from the manager's: "head" (hands on heads after a near miss for them), "protest"
	// (on their feet, arms out, at a card against them), and, with nothing else on, "glum" for the unused substitutes
	// (not the coach) when their side is behind in the last quarter of the match: slumped forward, heads down.
	function benchMoodSet3 (t, k, ms) { if (t === 0 || t === 1) { staff3[t].bm = { k, until: performance.now() + ms }; } }
	function benchMood3 (t, i) {
		const sf = staff3[t];
		if (sf && sf.bm && performance.now() < sf.bm.until) { return sf.bm.k; }
		return i < 3 && score[t] < score[1 - t] && 1 - timeLeft / Math.max(1, matchLen) >= 0.75 ? "glum" : "";
	}
	// The other side has made a change: the manager walks over to his assistant (the coach, at the end of the bench)
	// for a word, hand by his mouth, and the coach gets up to listen. Drawing only; the bench's answer is benchCall (30).
	const TALK_MS3 = 3400;
	function rivalTalk3 (t) {
		if ((t !== 0 && t !== 1) || bulkSim) { return; }
		const sf = staff3[t], now = performance.now();
		sf.talk = now + TALK_MS3; sf.g = "talk"; sf.t = now + TALK_MS3; sf.nextPoint = now + TALK_MS3 + 4000;
	}
	// Where a side's dugout is, along the near touchline, in the simulation's own x (the 3D world swaps ends
	// after half-time; the dugouts stay put).
	function benchSimX (t) {
		const dw = 190 * Math.sqrt(S), left = t === homeSide, cx = left ? FW / 2 - dw * 0.62 - 20 : FW / 2 + dw * 0.62 + 20;
		return endsSwapped() ? FW - cx : cx;
	}
	// The scorer has run to his own bench: the substitutes and the coach come over the line to meet him and
	// the manager throws his arms up.
	function benchJoin (t, heroX) {
		if ((t !== 0 && t !== 1) || reduceMotion || bulkSim) { return; }
		const now = performance.now(), sf = staff3[t], bx = benchSimX(t);
		sf.runOn = { t0: now, dir: (endsSwapped() ? -1 : 1) * (heroX === undefined ? (Math.random() < 0.5 ? 1 : -1) : Math.sign(heroX - bx) || 1), meet: true };
		sf.g = "up"; sf.t = now + 4200; sf.up = now + 4200;
	}
	// How far down the touchline the leading substitute has got (simulation x), while the bench runs on.
	function benchFront (t) {
		const sf = staff3[t], q = sf && sf.runOn && sf.bench && sf.bench[sf.bench.length - 1];
		if (!q || !q.running) { return null; }
		return endsSwapped() ? FW - q.x : q.x;
	}
	function staffKit (t, kind) {
		const kit = KITS[t] || KITS[0];
		if (kind === "mgr") { return { shirt: STAFF_COAT[t], shorts: STAFF_COAT[t], socks: "#121418", second: "#e9e9e9", pattern: 0, ink: STAFF_COAT[t], gloves: null, sleeves: true, boots: "#121418", ring: null }; }
		if (kind === "coach") { const c2 = kit.second && kit.second !== kit.outfield ? kit.second : "#1f2a36", c = lum(c2) > 0.45 ? "#1f2a36" : c2; return { shirt: c, shorts: c, socks: c, second: kit.outfield, pattern: 0, ink: kit.outfield, gloves: null, sleeves: true, boots: "#15181a", ring: null }; }
		const bib = t === 0 ? "#d6f03c" : "#ff7a1f";   // the substitutes' bibs over the kit
		return { shirt: bib, arm: kit.outfield, shorts: kit.second || "#1f2a36", socks: kit.outfield, second: bib, pattern: 0, ink: bib, gloves: null, sleeves: true, boots: BOOTS3[t % BOOTS3.length], ring: null };   // (arm: the club shirt's sleeves show under the bib)
	}
	// Substitutes warming up, in the second half only (in the first they sit and watch): three a side in bibs on the
	// near side, on the strip between the touchline and the boards by their own corner flag, at the dugouts' end of
	// the ground (the home side's by the left-hand flag, the visitors' by the right). They jog a short stretch, and at
	// each end stop and stretch, each man his own way: a quad stretch (heel pulled up to his backside), both arms up
	// over his head, or a deep lunge. When a change is decided the man picked runs back along the touchline to his
	// manager (warmCall); he gets his instructions there and goes to the line, and the group is a man fewer from then
	// on. Drawing only: the man who comes on in the simulation is the same figure that walked off, at the line.
	const WARM_N3 = 3, WARM_RUN3 = 3.2;   // the group, and the picked man's run back (units a frame: a sprint, not a jog)
	const warm3 = [ 0, 1 ].map(t => [ 0, 1, 2 ].map(i => ({ x: 0, y: 0, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: 0, idlePh: i * 2.3 + t, role: "staff", team: t, to: i % 2, wait: i * 0.9, on: false, call: null, gone: false, kind: (i + t) % 3, n: 0 })));
	// Where a side's group warms up (world x: the stadium does not swap ends at half-time, so neither do they).
	const warmSpan3 = t => (t === homeSide ? [ 36, FW * 0.1 ] : [ FW - FW * 0.1, FW - 36 ]);
	const warmLive3 = () => halfDone && mode !== "tutorial" && !shoot;
	// How many are still warming up on a side: none once it has no changes left.
	const warmLeft3 = t => ((t === 0 ? subsLeft : cpuSubs) > 0 ? warm3[t].filter(q => !q.gone && !q.call).length : 0);
	// A change for side t has been decided: the first man still warming up is picked and runs to the manager. False
	// when nobody is warming up (the first half, the group used up, no 3D): the manager gives his word from the
	// dugout instead.
	function warmCall (t, o = {}) {
		if ((t !== 0 && t !== 1) || !warmLive3() || bulkSim || !view3D()) { return false; }
		const q = warm3[t].find(w => w.on && !w.gone && !w.call);
		if (!q) { return false; }
		q.call = { el: 0, at: -1, pos: o.pos || "mid", diff: o.diff || 0, min: o.min || 0 };
		return true;
	}
	// One step of the warm-up, apart from drawing it (so a test can run it frame by frame): the jog and the stops,
	// and the picked man's run along the touchline to his manager, his moment there, then out to the line.
	function warmTick3 (dt) {
		if (!warmLive3()) { return; }
		for (let t = 0; t < 2; t++) {
			const [ xA, xB ] = warmSpan3(t), m = staff3[t].mgr, side = t === homeSide ? -1 : 1;   // (he stands on his manager's corner side)
			warm3[t].forEach((q, i) => {
				if (q.gone) { return; }
				if (!q.on) { q.on = true; q.x = xA + (xB - xA) * (0.2 + 0.3 * i); q.y = FH + 14; }
				q.n += dt;
				const c = q.call;
				if (c) {
					c.el += dt / 60;
					// To the manager, then (after a word: WARM_TALK3 seconds) out over the line at the dugout.
					const talk = c.at >= 0 && c.el - c.at < WARM_TALK3, out = c.at >= 0 && !talk;
					const tx = out ? m.x + side * 6 : m.x + side * 11, ty = out ? FH - 4 : m.y, dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy);
					if (c.at < 0 && d < 4) { c.at = c.el; warmArrive3(t, q); }
					if (out && d < 5) { q.gone = true; q.call = null; return; }
					const v = talk || d < 2 ? 0 : Math.min(out ? 1.6 : WARM_RUN3, d / 6);
					q.vx += ((d ? dx / d * v : 0) - q.vx) * Math.min(1, 0.15 * dt); q.vy += ((d ? dy / d * v : 0) - q.vy) * Math.min(1, 0.15 * dt);
					q.x += q.vx * dt; q.y += q.vy * dt;
					q.wait = 0;
				} else {
					const tx = q.to ? xB - i * 10 : xA + i * 10, d = tx - q.x;
					if (q.wait > 0) { q.wait -= dt / 60; q.vx *= Math.pow(0.85, dt); }
					else if (Math.abs(d) < 3) { q.to = 1 - q.to; q.wait = 2.2 + tlcHash(Math.floor(q.n) + i * 97 + t * 31) * 1.8; q.kind = (q.kind + 1 + (i & 1)) % 3; }   // a different stretch at the next stop
					else { q.vx += (Math.sign(d) * Math.min(1.25, Math.abs(d) / 12) - q.vx) * Math.min(1, 0.08 * dt); }
					q.x += q.vx * dt; q.vy = 0; q.y += (FH + 14 - q.y) * Math.min(1, 0.1 * dt);
				}
				const spd = Math.hypot(q.vx, q.vy);
				q.runAmt += (Math.min(1, spd / 2.6) - q.runAmt) * Math.min(1, 0.1 * dt);
				q.stride += Math.PI * 2 * (0.95 + 0.5 * spd) / 60 * clamp(spd / 0.4, 0, 1) * dt; q.idlePh += 0.028 * dt;
				q.dir = spd > 0.3 ? Math.atan2(q.vy, q.vx) : -Math.PI / 2;   // stopped, he faces the play (beside his manager, where he is pointed)
			});
		}
	}
	// A new match: the whole group warming up again.
	function touchlineReset3 () {
		if (typeof ownerReset === "function") { ownerReset(); }   // the owner back in his seat (45c)
		offs3[0].length = 0; offs3[1].length = 0;
		for (const B of bottles3) { if (B) { B.live = false; if (B.mesh) { B.mesh.visible = false; } } }
		for (const side of warm3) { side.forEach((q, i) => Object.assign(q, { on: false, call: null, gone: false, vx: 0, vy: 0, to: i % 2, wait: i * 0.9, n: 0 })); }
	}
	const WARM_TALK3 = 2.4;   // seconds with the manager before he goes to the line
	// He has reached his manager: an arm round his shoulders and a point at the pitch, and the touchline cam cuts to
	// it with what he is being told (benchReact "sub").
	function warmArrive3 (t, q) {
		staff3[t].with = q;
		benchReact("sub", { ...q.call, team: t, runner: true });
	}
	// A stretch, on a figure stood still by pose3D: 0 a quad stretch (his left heel pulled up behind him by his left
	// hand, the right arm out for balance), 1 both arms straight up over his head, 2 a deep lunge (right leg forward,
	// hands on the front knee). Checked on the rig in tests/subs3d.mjs.
	function warmStretch3D (r, kind, ph) {
		const O = OUT3, b = reduceMotion ? 0 : Math.sin(ph * 2) * 0.06;
		if (kind === 0) {
			r.hip[0].rotation.z = -0.15; r.kn[0].rotation.z = -2.5; r.an[0].rotation.z = 0.3;
			r.sh[0].rotation.z = -0.55; r.sh[0].rotation.x = O(0) * 0.25; r.el[0].rotation.z = 0.35;
			r.sh[1].rotation.z = 0.2; r.sh[1].rotation.x = O(1) * 1.3; r.el[1].rotation.z = 0.2;
		} else if (kind === 1) {
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 3.0 + b; r.sh[i].rotation.x = O(i) * 0.12; r.el[i].rotation.z = 0.1; }
			r.neck.rotation.z = 0.2;
		} else {
			r.hips.position.y = foldHips3(12.2 + b * 4);   // (the lunge's height on the longer legs: 41a)
			r.hip[1].rotation.z = 1.25; r.kn[1].rotation.z = -1.3; r.an[1].rotation.z = 0.05;
			r.hip[0].rotation.z = -0.45; r.kn[0].rotation.z = -0.55; r.an[0].rotation.z = 0.35;
			r.spine.rotation.z = -0.25;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 0.9; r.sh[i].rotation.x = O(i) * 0.1; r.el[i].rotation.z = 0.5; }
		}
	}
	function warmups3D () {
		const F = G3.fig;
		if (!F || !ball || bulkSim || !warmLive3() || !(state === "play" || state === "paused" || state === "goal")) { return; }
		warmTick3(state === "paused" ? 0 : frameDt / 16.7);
		for (let t = 0; t < 2; t++) {
			const sf = staff3[t], has = (t === 0 ? subsLeft : cpuSubs) > 0;
			warm3[t].forEach((q, i) => {
				if (q.gone || !q.on || (!has && !q.call) || F.n >= MAXF3) { return; }
				const r = F.rigs[F.n];
				pose3D(r, q, q.x, q.y, q.dir, 0, 0);
				if (!q.call && q.wait > 0.35 && Math.hypot(q.vx, q.vy) < 0.3) { warmStretch3D(r, q.kind, q.idlePh); }
				commitFigure3D(r, sf.look[(i + 2) % 5], staffKit(t, "sub"), null);
			});
		}
	}
	// The swap and the man taken off. At the line the two slap hands (swapFive, 30: not when he is taken off early or
	// is low) and from there the man going off is drawn on his own, the same face and kit, walking along the front of
	// the dugout to the bench, where he sits down. The figure in the simulation is the man coming on, so none of this
	// changes the match. offs3: the men taken off this match, per side.
	const offs3 = [ [], [] ];
	const OFF_SLAP3 = 0.45;   // seconds at the line with a hand up for the slap
	function subSwap3D (w) {
		const p = w.p, t = p && p.team;
		if (bulkSim || !G3.fig || (t !== 0 && t !== 1) || offs3[t].length >= 5) { return; }   // (no 3D: nothing to draw him with)
		const mind = offMind(t, w.key, w.off), min = minuteNow(), five = swapFive(min, mind.morale);
		w.five = five;
		const ex = endsSwapped() ? FW - w.edge.x : w.edge.x, kit = { ...kit3D(p), captain: false, name: w.off };
		offs3[t].push({ x: ex, y: FH + 22, vx: 0, vy: 0, dir: -Math.PI / 2, stride: 0, runAmt: 0, idlePh: offs3[t].length * 1.9 + t, role: "staff", team: t,
			el: 0, ph: "line", five, min, mood: offMood(min, w.perf, mind.morale, mind.temper), look: { ...look(p) }, kit, num: w.num, name: w.off, k: offs3[t].length });
	}
	// The slap, on the man coming on: his hand up to meet the other's while the two are at the line.
	function swapPose3D (r, p) {
		for (const w of subWalks) {
			if (w.p === p && w.five && w.n > w.a && w.n <= w.a + SUB_HAND + 6) { r.sh[1].rotation.set(OUT3(1) * 0.15, 0, 2.55); r.el[1].rotation.z = 0.25; return true; }
		}
		return false;
	}
	// His seat: a happy man past the substitutes at the end of the bench away from halfway, a seat each in the order
	// they came off; an unhappy one apart, at the other end past the coach with an empty seat between them.
	const dugOf3 = t => { const dw = 190 * Math.sqrt(S), left = t === homeSide; return { dw, sp: Math.min(26, dw / 5), cx: left ? FW / 2 - dw * 0.62 - 20 : FW / 2 + dw * 0.62 + 20, s: left ? -1 : 1 }; };
	function offSeat3 (t, o) {
		const { sp, cx, s } = dugOf3(t), k = offs3[t].filter(q => q.k < o.k && q.mood === o.mood).length;
		return { x: o.mood === "unhappy" ? cx - s * (3.1 + 0.9 * k) * sp : cx + s * (2.25 + 0.9 * k) * sp, y: FH + F_SIDE3 + 5 };
	}
	// The water bottle he kicks: by the crate in front of his own dugout, at his end of it (a crate stands at each end).
	function offBottleAt3 (t) { const { dw, cx, s } = dugOf3(t); return { x: cx - s * (dw / 2 - 16), y: FH + 12 }; }
	const OFF_SHAKE3 = 1.3, OFF_KICK3 = 0.55;   // seconds: the handshake, the kick
	// One step for the men taken off, apart from drawing them: the slap at the line, the walk to the bench, sitting.
	function offTick3 (dt) {
		for (let t = 0; t < 2; t++) {
			for (const o of offs3[t]) {
				o.el += dt / 60;
				let tx = o.x, ty = o.y;
				if (o.ph === "line" && o.el >= (o.five ? OFF_SLAP3 : 0.05)) { o.ph = o.mood === "happy" ? "tomgr" : "tobottle"; o.t0 = o.el; }
				const m = staff3[t].mgr, sf = staff3[t];
				if (o.ph === "tomgr") {
					// to his manager (who turns to him) for a handshake
					const side = m.x < o.x ? 1 : -1; tx = m.x + side * 10; ty = m.y;
					if (Math.hypot(tx - o.x, ty - o.y) < 3) { o.ph = "shake"; o.t0 = o.el; sf.g = "shake"; sf.t = performance.now() + OFF_SHAKE3 * 1000; sf.faceTo = o; }
				} else if (o.ph === "shake" && o.el - o.t0 > OFF_SHAKE3) { o.ph = "walk"; o.jacket = true; }
				else if (o.ph === "tobottle") {
					const b = offBottleAt3(t), s = dugOf3(t).s; tx = b.x + s * 7; ty = b.y;   // (he comes at it from the dugout's side, kicking it away along the front)
					if (Math.hypot(tx - o.x, ty - o.y) < 3) { o.ph = "kick"; o.t0 = o.el; }
				} else if (o.ph === "kick" && o.el - o.t0 > OFF_KICK3) { o.ph = "walk"; }
				if (o.ph === "kick" && !o.kicked && o.el - o.t0 > OFF_KICK3 * 0.45) { o.kicked = true; bottleKick3(t, o); }
				if (o.ph === "walk") {
					const seat = offSeat3(t, o);
					// along the front of the dugout (between the touchline and the boards), then in to his seat
					if (Math.abs(seat.x - o.x) > 6) { tx = seat.x; ty = FH + 16; } else { tx = seat.x; ty = seat.y; }
					if (Math.hypot(seat.x - o.x, seat.y - o.y) < 3) { o.ph = "sit"; o.x = seat.x; o.y = seat.y; }
				}
				const walking = o.ph === "walk" || o.ph === "tomgr" || o.ph === "tobottle";
				const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), v = walking && d > 1 ? Math.min(1.15, d / 8) : 0;
				o.vx += ((d ? dx / d * v : 0) - o.vx) * Math.min(1, 0.15 * dt); o.vy += ((d ? dy / d * v : 0) - o.vy) * Math.min(1, 0.15 * dt);
				if (o.ph !== "sit") { o.x += o.vx * dt; o.y += o.vy * dt; } else { o.vx = o.vy = 0; }
				const spd = Math.hypot(o.vx, o.vy);
				o.runAmt += (Math.min(1, spd / 2.6) - o.runAmt) * Math.min(1, 0.1 * dt);
				o.stride += Math.PI * 2 * (0.95 + 0.5 * spd) / 60 * clamp(spd / 0.4, 0, 1) * dt; o.idlePh += 0.028 * dt;
				o.dir = spd > 0.3 ? Math.atan2(o.vy, o.vx) : o.ph === "shake" ? Math.atan2(m.y - o.y, m.x - o.x) : o.ph === "kick" ? (dugOf3(t).s > 0 ? Math.PI : 0) : -Math.PI / 2;   // stopped: facing the pitch (at the line, the man coming on), his manager, or the bottle
			}
			bottleTick3(t, dt);
		}
	}
	// The bottle: a little mesh of its own per side, made the first time one is kicked; it flies off his boot along the
	// front of the dugout, bounces once and lies where it stops until the next match.
	const bottles3 = [ null, null ];
	function bottleKick3 (t, o) {
		const B = bottles3[t] || (bottles3[t] = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, live: false, mesh: null }), at = offBottleAt3(t), s = dugOf3(t).s;
		Object.assign(B, { x: at.x, y: at.y, z: 1.2, vx: -s * 3.4, vy: -0.4, vz: 2.6, live: true, spin: 0 });
	}
	function bottleTick3 (t, dt) {
		const B = bottles3[t];
		if (!B || !B.live) { return; }
		if (B.z > 1.2 || B.vz > 0) { B.vz -= 0.22 * dt; B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt; B.spin += 0.3 * dt; }
		if (B.z <= 1.2 && B.vz < 0) { B.z = 1.2; B.vz = Math.abs(B.vz) > 1 ? -B.vz * 0.35 : 0; B.vx *= 0.5; B.vy *= 0.5; if (!B.vz) { B.vx = B.vy = 0; } }
	}
	function bottles3D () {
		for (let t = 0; t < 2; t++) {
			const B = bottles3[t];
			if (!B || !G3.scene) { continue; }
			if (!B.mesh) {
				B.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 5.2, 8), new THREE.MeshLambertMaterial({ color: t === 0 ? 0x3d8fd6 : 0xe8eef2 }));
				G3.scene.add(B.mesh);
			}
			B.mesh.visible = B.live;
			B.mesh.position.set(B.x, B.z, B.y);
			B.mesh.rotation.set(0, 0, B.vz || B.vx ? B.spin : Math.PI / 2);   // on its side once it has stopped
		}
	}
	// The men taken off, posed on top of pose3D: a hand out for the manager's (the manager's "shake" is the same
	// arm), the kick at the bottle (his right leg swung through), his head shaking as he walks off unhappy, and on the
	// bench arms folded if unhappy. Checked on the rig in tests/subs3d.mjs.
	function offPose3D (r, o, sit, rm) {
		const O = OUT3;
		if (o.ph === "shake") { r.sh[1].rotation.set(O(1) * 0.1, 0, 0.85); r.el[1].rotation.z = 0.25; }
		else if (o.ph === "kick") {
			const u = clamp((o.el - o.t0) / OFF_KICK3, 0, 1), sw = u < 0.4 ? -0.7 * u / 0.4 : lerp3(-0.7, 1.35, smooth3(clamp((u - 0.4) / 0.3, 0, 1)));
			r.hip[1].rotation.z = sw; r.kn[1].rotation.z = u < 0.55 ? -1.0 : -0.2; r.sh[0].rotation.x = O(0) * 0.6; r.sh[1].rotation.x = O(1) * 0.6;
		}
		if (o.mood === "unhappy" && !sit && o.ph !== "kick") { r.head.rotation.y = rm ? 0 : Math.sin(o.el * 8) * 0.45; r.neck.rotation.z = -0.25; }   // shaking his head, looking down
		if (sit && o.mood === "unhappy") { for (let k = 0; k < 2; k++) { r.sh[k].rotation.set(-O(k) * 0.45, 0, 0.95); r.el[k].rotation.z = 1.75; } r.spine.rotation.z = 0.05; }   // arms folded, sat back
	}
	// A man's training jacket, zipped up over his shirt once he sits down: the coach's tracksuit colour.
	const offJacket3 = (t, kit) => { const c = staffKit(t, "coach").shirt; return { ...kit, shirt: c, second: c, pattern: 0, sleeves: true, ink: c, numOut: c, bulk: kit.bulk }; };
	function offs3D () {
		const F = G3.fig;
		if (!F || !ball || bulkSim || state === "intro" || !(offs3[0].length || offs3[1].length)) { return; }
		offTick3(state === "paused" ? 0 : frameDt / 16.7);
		bottles3D();
		const rm = reduceMotion;
		for (let t = 0; t < 2; t++) {
			for (const o of offs3[t]) {
				if (F.n >= MAXF3) { return; }
				const sit = o.ph === "sit";
				if (sit && !G3.showNear) { continue; }   // on the bench: drawn with the dugouts
				const r = F.rigs[F.n];
				if (sit) { pose3D(r, o, o.x, o.y - 6, -Math.PI / 2, 0, 0); benchPose3D(r, 0, rm ? 0 : o.idlePh, 0, 0); }
				else {
					pose3D(r, o, o.x, o.y, o.dir, 0, 0);
					if (o.ph === "line" && o.five) { r.sh[1].rotation.set(OUT3(1) * 0.15, 0, 2.55); r.el[1].rotation.z = 0.25; }   // the slap
				}
				offPose3D(r, o, sit, rm);
				commitFigure3D(r, o.look, o.jacket && sit ? offJacket3(t, o.kit) : o.kit, o.jacket && sit ? null : o.num);
			}
		}
	}

	// Ball boys and girls: three along the far touchline in front of the boards, two along the near one (out past
	// the dugouts) and one by each corner behind the goals, in the home club's training tops. They stand turned to
	// the ball, and when it goes out near one of them (a throw, a corner, a goal kick) that one puts a hand up with
	// the spare. At a throw-in the nearest on that side runs along the boards with it and throws it to the taker,
	// to land in his hands as he reaches the line (kidToss3; kidBall3D draws the ball).
	const KID_AT3 = [ [ 0.3, -10 ], [ 0.17, -10 ], [ 0.7, -10 ], [ -0.02, 0.1 ], [ -0.02, 0.9 ], [ 1.02, 0.1 ], [ 1.02, 0.9 ], [ 0.14, FH + 10 ], [ 0.86, FH + 10 ] ];
	const kids3 = KID_AT3.map((a, i) => ({ x: 0, y: 0, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: 0, idlePh: i * 1.3, role: "staff", team: -1, at: a,
		dx: 0, look: { kid: true, skin: [ "#f1c9a5", "#9c6a44", "#e0ac86", "#6e4a30", "#c68a5e", "#f1c9a5", "#9c6a44", "#e0ac86", "#6e4a30" ][i], hair: [ "#3a2416", "#0e0b09", "#c89b5a", "#0e0b09", "#6a4a2a", "#1b1410", "#3a2416", "#1b1410", "#c89b5a" ][i], style: [ "short", "buzz", "long", "short", "buzz", "long", "short", "long", "buzz" ][i], face: (i * 3) % 10 } }));
	const KID_RUN3 = 3.4, KID_REACH3 = 460;   // a kid's run along the boards (a frame), and how far one throws a ball
	const kidToss3 = { sp: null, kid: null, at: -1, from: null, hand: null, n: 0 };
	function ballKids3D () {
		const F = G3.fig;
		if (!F || !ball || bulkSim || !(state === "play" || state === "paused" || state === "goal")) { return; }
		const kit = KITS[homeSide] || KITS[0], c = kit.second && kit.second !== kit.outfield ? kit.second : "#1f2a36";
		const top = { shirt: c, shorts: c, socks: c, second: kit.outfield, pattern: 0, ink: kit.outfield, gloves: null, sleeves: true, boots: "#15181a", ring: null };
		const out = setPiece && (setPiece.kind === "throw" || setPiece.kind === "corner" || setPiece.kind === "goalkick") ? ball : null, sw = endsSwapped();
		// A throw-in: the kid on that side nearest its spot takes it to the taker.
		const T = kidToss3, sp = setPiece && setPiece.kind === "throw" && setPiece.taker && !replayOn() && !odr ? setPiece : null;
		const bx = sw ? FW - ball.x : ball.x;   // the stadium does not mirror; the ball's drawn spot does
		if (sp && T.sp !== sp) {
			const near = sp.taker.y > FH / 2, pick = kids3.filter(q => (q.at[1] > FH) === near && q.at[1] !== 0.1 && q.at[1] !== 0.9 && (q.at[1] < 0 || q.at[1] > FH));
			const home = q => FW * q.at[0];
			const k0 = pick.sort((a, b) => Math.abs(home(a) - bx) - Math.abs(home(b) - bx))[0] || null, k = k0 && Math.abs(home(k0) - bx) < 620 ? k0 : null;
			Object.assign(T, { sp, kid: k, at: -1, from: null, hand: null });
		}
		const reach = q => q && T.sp && Math.hypot((sw ? FW - T.sp.taker.x : T.sp.taker.x) - q.x, T.sp.taker.y - q.y) < KID_REACH3;
		if (T.sp && T.at < 0 && (T.sp !== setPiece || (throwHoldW3(T.sp.taker) > 0.5 && !reach(T.kid)))) { T.kid = null; }   // taken, or the taker at the line before the kid was in reach: the kid walks back
		for (const q of kids3) {
			const [ u, v ] = q.at, side = v < 0 || v > FH;
			const mine = T.kid === q && T.sp === setPiece && T.at < 0;
			// running to the throw (stopping a little short of the spot, along the boards), or walking back to his place
			// (a near-side kid stays out of the dugouts' stretch: the benches, the fourth official and the tunnel)
			const lim = FW / 2 - 1.12 * 190 * Math.sqrt(S) - 60, goTo = v > FH ? (u < 0.5 ? Math.min(bx - 60, lim) : Math.max(bx + 60, FW - lim)) : bx + (FW * u < bx ? -60 : 60);
			const want = mine ? clamp(goTo - FW * u, -FW, FW) : 0, step = (mine ? KID_RUN3 : 1.2) * frameDt / 16.7, d0 = want - q.dx;
			q.dx += clamp(d0, -step, step);
			const moving = Math.abs(d0) > 1;
			q.runAmt = moving ? (mine ? 0.85 : 0.3) : 0; q.stride = (q.stride || 0) + (moving ? step * 0.09 : 0);
			q.x = (side ? FW * u : u < 0 ? -22 : FW + 22) + q.dx; q.y = side ? v : FH * v;
			const tossing = T.kid === q && T.at >= 0 && frame - T.at < 14 && T.sp && T.sp.taker;
			q.dir = tossing ? Math.atan2(T.sp.taker.y - q.y, (sw ? FW - T.sp.taker.x : T.sp.taker.x) - q.x) : moving ? (d0 > 0 ? 0 : Math.PI) : Math.atan2(ball.y - q.y, bx - q.x); q.idlePh += 0.02 * frameDt / 16.7;
			if (F.n >= MAXF3) { return; }
			const r = F.rigs[F.n];
			pose3D(r, q, q.x, q.y, q.dir, 0, 0);
			r.root.scale.set(0.72, 0.72, 0.72);   // twelve or thirteen years old
			if (tossing) {   // the throw: the arm from up behind his head over and out towards the taker
				const e = smooth3(clamp((frame - T.at) / 7, 0, 1));
				r.sh[1].rotation.set(0, 0, lerp3(-2.9, 1.3, e)); r.el[1].rotation.z = 0.2;
			} else if ((mine || (out && Math.hypot((sw ? FW - out.x : out.x) - q.x, out.y - q.y) < 260)) && !(T.kid === q && T.at >= 0)) { r.sh[1].rotation.set(0, 0, -2.9); r.el[1].rotation.z = 0.2; }   // the spare ball held up
			commitFigure3D(r, q.look, top, null);
			if (mine) { T.hand = r.ha[1].getWorldPosition(T.hand || new THREE.Vector3()); }
			// the throw, as the taker comes up to the line (in reach), timed to land in his hands as he gets there
			if (mine && sp && T.hand) {
				const tk = sp.taker, tx = sw ? FW - tk.x : tk.x, dl = Math.min(tk.y, FH - tk.y);
				if (dl < 90 && Math.hypot(tx - q.x, tk.y - q.y) < KID_REACH3) { T.at = frame; T.from = T.hand.clone(); T.n = Math.round(clamp(Math.hypot(tx - q.x, tk.y - q.y) / 11, 14, 34)); }
			}
		}
	}
	// The fourth official: on the near side by the halfway line, beside the tunnel opposite the review monitor, in
	// the referees' kit, watching the play. At a substitution he holds the board up over his head (its numbers lit:
	// off in red, on in green) until the change is made, and at least six seconds.
	const fourth3 = { x: 0, y: 0, vx: 0, vy: 0, dir: -Math.PI / 2, stride: 0, runAmt: 0, idlePh: 0.7, role: "ref", team: -1, look: { skin: "#c68a5e", hair: "#2a1c12", style: "short", face: 8 } };
	let sub3 = { off: 0, on: 0, until: 0 };
	function subBoard3D (off, on) { sub3 = { off, on, until: performance.now() + 6500 }; }
	// Where the ball is drawn while a ball kid has it at a throw-in: up in his hand as he runs, then on its way to the
	// taker on a lob, into his hands (as heldBall3D draws them). Null when no kid has it.
	function kidBall3D (br) {
		const T = kidToss3, F = G3.fig;
		if (!T.sp || !T.kid || T.sp !== setPiece || (ball.owner && ball.owner !== T.sp.taker) || replayOn() || odr || !F || !F.rigOf) { return null; }
		const r = F.rigOf.get(T.sp.taker);
		if (!r || !T.hand) { return null; }
		const V = G3.kidV || (G3.kidV = [ new THREE.Vector3(), new THREE.Vector3() ]), a = r.ha[0].getWorldPosition(V[0]), b = r.ha[1].getWorldPosition(V[1]);
		const hx = (a.x + b.x) / 2, hy = (a.y + b.y) / 2 + br * 0.45, hz = (a.z + b.z) / 2;
		if (T.at < 0) { return { x: T.hand.x, y: T.hand.y + br * 0.6, z: T.hand.z }; }
		const u = (frame - T.at) / T.n;
		if (u >= 1) { return throwHoldW3(T.sp.taker) > 0.99 ? null : { x: hx, y: hy, z: hz }; }   // caught: in his hands till heldBall3D has him at the line
		const e = clamp(u, 0, 1), f = T.from;
		return { x: lerp3(f.x, hx, e), y: lerp3(f.y + br * 0.6, hy, e) + 4 * 22 * e * (1 - e), z: lerp3(f.z, hz, e) };
	}
	function fourth3D () {
		const F = G3.fig, B = G3.subBoard;
		if (B) { B.mesh.visible = false; }
		if (!F || !ball || bulkSim || state === "intro" || F.n >= MAXF3) { return; }
		const q = fourth3, sw = endsSwapped(), bx = sw ? FW - ball.x : ball.x;
		q.x = FW / 2 - 36; q.y = FH + 7;
		q.dir = Math.atan2(ball.y - q.y, bx - q.x); q.idlePh += 0.02 * frameDt / 16.7;
		const subUp = performance.now() < sub3.until || (typeof subWalks !== "undefined" && subWalks.length > 0), up = subUp || addedUp3();   // (or the added time: 42b)
		if (up) { q.dir = -Math.PI / 2; }   // the board square to the pitch
		const r = F.rigs[F.n];
		pose3D(r, q, q.x, q.y, q.dir, 0, 0);
		if (up) { for (let i = 0; i < 2; i++) { r.sh[i].rotation.set(OUT3(i) * 2.95, 0, 0.25); r.el[i].rotation.z = 0.4; } }
		else { for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = -0.6; r.sh[i].rotation.x = -OUT3(i) * 0.3; r.el[i].rotation.z = 0.8; r.sh[i].rotation.y = OUT3(i) * 0.4; } }   // hands behind his back
		commitFigure3D(r, q.look, refKit(), null);
		if (!up || !B) { return; }
		// The board in his hands, its grips at their height.
		const V = G3.fourthV || (G3.fourthV = [ new THREE.Vector3(), new THREE.Vector3() ]), a = r.ha[0].getWorldPosition(V[0]), b = r.ha[1].getWorldPosition(V[1]);
		B.mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.2 * 55 * Z3 / 2.44, (a.z + b.z) / 2);
		B.mesh.rotation.set(0, 0, 0);
		B.mesh.visible = true;
		if (!subUp && addedPaint3(B)) { return; }   // the added time painted on it (42b)
		const key = `${sub3.off}|${sub3.on}`;
		if (B.key !== key) {
			B.key = key;
			const g = B.cv.getContext && B.cv.getContext("2d");
			if (g) {
				const w = B.cv.width, h = B.cv.height;
				g.fillStyle = "#020202"; g.fillRect(0, 0, w, h);
				g.font = "800 84px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
				g.fillStyle = "#ff2a1e"; g.fillText(String(sub3.off || "–"), w * 0.235, h / 2 + 4, w * 0.44);
				g.fillStyle = "#33ff4e"; g.fillText(String(sub3.on), w * 0.765, h / 2 + 4, w * 0.44);
				g.fillStyle = "#000000"; g.fillRect(w * 0.47, 0, w * 0.06, h);   // the frame between the two windows
				g.fillStyle = "rgba(0, 0, 0, 0.45)";   // the LEDs' grid
				for (let x = 0; x < w; x += 4) { g.fillRect(x, 0, 1, h); }
				for (let y = 0; y < h; y += 4) { g.fillRect(0, y, w, 1); }
				B.tex.needsUpdate = true;
			}
		}
	}
	// The manager mid-run, for the broadcast to cut to: his spot, while the run is on.
	function bossRun3D () {
		for (const sf of staff3) { if (sf.sprint) { const se = (performance.now() - sf.sprint.t0) / 1000; if (se > 0.4 && se < 4.6) { return sf.mgr; } } }
		return null;
	}
	// The manager's gesture, on a figure already posed by pose3D: g is "up", "head", "clap", "protest",
	// "point" or "" (hands behind his back); sprinting: the Mourinho run (kn: on his knees at the end of it).
	// Signs measured on the rig: +z on a shoulder swings the arm forward; OUT3 on x takes a hanging arm out
	// to the side (and, past horizontal, raises it out wide); -z on the spine leans forward; +z on the neck
	// tips the head back. Each gesture is checked numerically in tests/move.mjs.
	function staffGesture3D (r, g, ph, sprinting, kn, arm = 0) {
		const rm = reduceMotion, O = OUT3;
		if (sprinting) {
			// Fists pumping in front of him as he runs; on his knees at the end, both arms flung up and out.
			const pump = rm ? 0.5 : Math.abs(Math.sin(ph * 9));
			for (let i = 0; i < 2; i++) {
				const k = i ? pump : 1 - pump;
				r.sh[i].rotation.z = lerp3(0.5 + 1.0 * k, 0.25, kn); r.sh[i].rotation.x = O(i) * lerp3(0.25, 2.45, kn); r.el[i].rotation.z = lerp3(1.75 - 0.5 * k, 0.3, kn);
			}
			r.neck.rotation.z = 0.4; r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.35, kn);   // roaring, head back; arched back on his knees
		} else if (g === "up") { const b = rm ? 0 : Math.sin(ph * 6) * 0.15; for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 0.25; r.sh[i].rotation.x = O(i) * (2.45 + b); r.el[i].rotation.z = 0.25; } r.neck.rotation.z = 0.35; }   // arms up and out, looking up
		else if (g === "head") { for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 2.3; r.sh[i].rotation.x = O(i) * 0.8; r.el[i].rotation.z = 1.9; } r.spine.rotation.z = -0.1; r.neck.rotation.z = 0.25; }   // hands on his head, as the players do it
		else if (g === "clap") { const c = rm ? 0.5 : Math.abs(Math.sin(ph * 14)); for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 0.75; r.sh[i].rotation.x = -O(i) * (0.5 + 0.12 * c); r.el[i].rotation.z = 1.3; r.sh[i].rotation.y = -O(i) * 0.5; } }   // hands meeting in front of his chest
		else if (g === "protest") { const c = rm ? 0 : Math.sin(ph * 5) * 0.15; for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 0.55 + c; r.sh[i].rotation.x = O(i) * 0.75; r.el[i].rotation.z = 0.7; } r.neck.rotation.z = 0.15; }   // arms out in front, palms up: "what was that?"
		else if (g === "instruct") {   // an arm (arm: which) round the shoulders of the man beside him, the other pointing out to the pitch
			const k = arm, j = 1 - k, b = rm ? 0 : Math.sin(ph * 4) * 0.08;
			r.sh[k].rotation.set(O(k) * 1.45, 0, 0.35); r.el[k].rotation.z = 1.0;
			r.sh[j].rotation.set(O(j) * 0.15, 0, 1.5 + b); r.el[j].rotation.z = 0.05; r.neck.rotation.z = 0.05;
		}
		else if (g === "shake") { r.sh[1].rotation.z = 0.85; r.sh[1].rotation.x = O(1) * 0.1; r.el[1].rotation.z = 0.25; r.sh[0].rotation.z = 0.1; r.sh[0].rotation.x = O(0) * 0.12; r.el[0].rotation.z = 0.3; }   // his hand out to shake a man's
		else if (g === "talk") { r.sh[1].rotation.set(O(1) * 0.35, 0, 2.2); r.el[1].rotation.z = 2.4; r.sh[0].rotation.set(-O(0) * 0.3, O(0) * 0.4, -0.6); r.el[0].rotation.z = 0.8; r.spine.rotation.z = -0.15; r.neck.rotation.z = -0.05; }   // a hand up by his mouth, leaning in to a word with his assistant
		else if (g === "point") { r.sh[1].rotation.z = 1.5; r.sh[1].rotation.x = O(1) * 0.15; r.el[1].rotation.z = 0.05; r.sh[0].rotation.z = 0.1; r.sh[0].rotation.x = O(0) * 0.12; r.el[0].rotation.z = 0.6; }   // pointing out to the pitch
		else { for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = -0.6; r.sh[i].rotation.x = -O(i) * 0.3; r.el[i].rotation.z = 0.8; r.sh[i].rotation.y = O(i) * 0.4; } }   // hands behind his back
	}
	// A substitute on the bench: sitting (st 0, leaning forward, forearms on his thighs), or up on his feet
	// with his arms up and out (st 1); hop: a jump for joy.
	// Up on their feet each man celebrates his own way, so the bench never moves as one: 0 arms up and out,
	// 1 clapping, 2 one fist punched at the sky, 3 (the coach) both fists clenched at his chest.
	function benchStand3D (i, k, ph) {
		const O = OUT3(k), rm = reduceMotion;
		if (i === 1) { const c = rm ? 0.5 : Math.abs(Math.sin(ph * 14)); return [ 0.75, -O * (0.5 + 0.12 * c), 1.3, -O * 0.5 ]; }
		if (i === 2) { const b = rm ? 0 : Math.sin(ph * 5) * 0.12; return k === 1 ? [ 0.1, O * (2.85 + b), 0.15, 0 ] : [ 0.35, O * 0.18, 1.5, 0 ]; }
		if (i === 3) { const b = rm ? 0 : Math.abs(Math.sin(ph * 6)) * 0.25; return [ 0.55 + b, O * 0.25, 2.0, 0 ]; }
		const b = rm ? 0 : Math.sin(ph * 6 + k) * 0.15;
		return [ 0.25, O * (2.35 + b), 0.3, 0 ];
	}
	const BENCH_HZ3 = Math.PI / 2 + Math.asin((ANK3 + LEG_B3 - 8.2) / LEG_A3);   // the thigh's angle seated: feet just on the ground
	function benchPose3D (r, st, ph, hop, i, mood = "") {
		const rm = reduceMotion, sit = 1 - st;
		// Seated: his thighs on the seat (9.2 is where the hips sat on the old, shorter legs; the hip joints are higher
		// now, 41a), his shins long enough to reach the ground with the thighs a touch up from level.
		r.hips.position.y = HIPS_Y3 * st + (9.2 - SEAT_UP3) * sit + hop;
		for (let k = 0; k < 2; k++) {
			const [ sz, sx, ez, sy ] = benchStand3D(i, k, ph);
			r.hip[k].rotation.z = BENCH_HZ3 * sit; r.kn[k].rotation.z = -BENCH_HZ3 * sit - 0.1; r.an[k].rotation.z = 0.1 * sit;
			r.sh[k].rotation.z = 0.45 * sit + sz * st; r.sh[k].rotation.x = OUT3(k) * 0.12 * sit + sx * st; r.el[k].rotation.z = 0.9 * sit + ez * st; r.sh[k].rotation.y = sy * st;
		}
		r.spine.rotation.z = -0.18 * sit + (i === 3 ? 0.12 : i === 1 ? 0.05 : 0) * st; r.neck.rotation.z = 0.12 * sit + (i === 0 ? 0.3 : i === 2 ? 0.2 : 0) * st + (rm ? 0 : Math.sin(ph * 0.4) * 0.05);
		r.head.rotation.y = rm ? 0 : Math.sin(ph * 0.3 + i) * 0.3 * sit;
		// The bench's mood over the top (benchMood3): the same hands on heads and arms out as the manager's own.
		if (mood === "head") { for (let k = 0; k < 2; k++) { r.sh[k].rotation.set(OUT3(k) * 0.8, 0, 2.3); r.el[k].rotation.z = 1.9; } r.neck.rotation.z = 0.25; r.head.rotation.y = 0; }
		else if (mood === "protest") { const c = rm ? 0 : Math.sin(ph * 5 + i) * 0.15; for (let k = 0; k < 2; k++) { r.sh[k].rotation.set(OUT3(k) * 0.75, 0, 0.55 + c); r.el[k].rotation.z = 0.7; } r.neck.rotation.z = 0.15; r.spine.rotation.z = 0.05; }
		else if (mood === "listen") { for (let k = 0; k < 2; k++) { r.sh[k].rotation.set(OUT3(k) * 0.12, 0, 0.1); r.el[k].rotation.z = 0.25; } r.neck.rotation.z = -0.1; r.head.rotation.y = 0; }   // the coach up, arms down, listening
		else if (mood === "glum" && st < 0.3) { r.spine.rotation.z = -0.42; r.neck.rotation.z = -0.4; r.head.rotation.y = 0; }
	}
	function staff3D (WX) {
		const F = G3.fig;
		if (!F || !ball || state === "intro" || bulkSim) { return; }
		const now = performance.now(), rm = reduceMotion, dw = 190 * Math.sqrt(S), dt = frameDt / 16.7;
		const bx = WX(ball.x), by = ball.y;
		for (let t = 0; t < 2; t++) {
			const sf = staff3[t], left = t === homeSide, cx = left ? FW / 2 - dw * 0.62 - 20 : FW / 2 + dw * 0.62 + 20;
			if (sf.g && now > sf.t) { sf.g = ""; }
			if (!sf.g && now > sf.nextPoint && state === "play") { sf.g = Math.random() < 0.7 ? "point" : "clap"; sf.t = now + 1500; sf.nextPoint = now + 5000 + Math.random() * 5000; }
			// The manager: paces his technical area a little with the play, and watches the ball.
			const m = sf.mgr;
			if (!m.x) { m.x = cx; m.y = FH + 13; }
			const sp = sf.sprint, se = sp ? (now - sp.t0) / 1000 : 0;
			if (sp && (se > 9 || state === "play" && se > 2 && !(now < sf.up))) { sf.sprint = null; }
			if (sf.sprint) {
				// The run: away from the dugout towards the end his side scored at, on the touchline itself.
				if (!sp.dir) { sp.dir = bx > cx ? 1 : -1; }
				const run = se < 3.4, slide = se >= 3.4 && se < 4.4;
				const want = run ? sp.dir * Math.min(2.7, se * 4) : 0;
				m.vx += (want - m.vx) * Math.min(1, (run ? 0.16 : slide ? 0.05 : 0.2) * dt);
				m.x = clamp(m.x + m.vx * dt, -40, FW + 40);
				m.y += ((run || slide ? FH + 3 : FH + 13) - m.y) * Math.min(1, 0.08 * dt);   // over the line on to the grass
				m.kneel = slide ? Math.min(1, (m.kneel || 0) + 0.12 * dt) : Math.max(0, (m.kneel || 0) - 0.05 * dt);
				m.celebA = run || slide ? 1 : Math.max(0, (m.celebA || 0) - 0.02 * dt);
			} else {
				const talk = now < (sf.talk || 0), coachX = cx + 1.5 * Math.min(26, dw / 5);   // (a word with his assistant: over to the coach's end of the bench)
				const tx = talk ? coachX : cx + clamp((bx - cx) * 0.06, -dw * 0.3, dw * 0.3), d = tx - m.x, far = Math.abs(d) > dw * 0.6;
				m.vx += ((Math.abs(d) > 6 ? Math.sign(d) * Math.min(far ? 1.6 : 0.9, Math.abs(d) / 25) : 0) - m.vx) * Math.min(1, 0.06 * dt);   // jogs back sheepishly after a run
				m.x += m.vx * dt; m.y += ((talk ? FH + 19 : FH + 13) - m.y) * Math.min(1, 0.06 * dt);
				m.kneel = Math.max(0, (m.kneel || 0) - 0.05 * dt); m.celebA = Math.max(0, (m.celebA || 0) - 0.05 * dt);
			}
			m.runAmt += (Math.min(1, Math.abs(m.vx) / 2.6) - m.runAmt) * Math.min(1, 0.1 * dt);
			m.stride += Math.PI * 2 * (0.95 + 0.5 * Math.abs(m.vx)) / 60 * clamp(Math.abs(m.vx) / 0.4, 0, 1) * dt; m.idlePh += 0.028 * dt;
			m.dir = sf.sprint && Math.abs(m.vx) > 0.4 ? (m.vx > 0 ? 0 : Math.PI) : sf.g === "instruct" ? -Math.PI / 2 : sf.g === "talk" && Math.abs(m.vx) < 0.4 ? Math.atan2(FH + F_SIDE3 + 5 - m.y, cx + 1.5 * Math.min(26, dw / 5) - m.x) : sf.g === "shake" && sf.faceTo ? Math.atan2(sf.faceTo.y - m.y, sf.faceTo.x - m.x) : Math.atan2(by - m.y, bx - m.x);   // (instructing: square to the pitch, as is the man beside him)
			if (F.n < MAXF3) {
				const r = F.rigs[F.n];
				pose3D(r, m, m.x, m.y, m.dir, 0, 0);
				staffGesture3D(r, sf.g, rm ? 0 : m.idlePh, sf.sprint && (m.celebA || 0) > 0.3, m.kneel || 0, 0);
				// The arm round the substitute goes round him: whichever shoulder is on his side (the figure's left and
				// right follow the mirrored pitch, so it is measured, not assumed).
				if (sf.g === "instruct" && sf.with) {
					r.root.updateMatrixWorld(true);
					const V = G3.instV || (G3.instV = [ new THREE.Vector3(), new THREE.Vector3() ]), a = r.sh[0].getWorldPosition(V[0]), b = r.sh[1].getWorldPosition(V[1]);
					sf.armK = Math.abs(b.x - sf.with.x) < Math.abs(a.x - sf.with.x) ? 1 : 0;
					if (sf.armK) { staffGesture3D(r, "instruct", rm ? 0 : m.idlePh, false, 0, 1); }
				}
				commitFigure3D(r, sf.look[0], staffKit(t, "mgr"), null);
			}
			// The bench running on: out of the dugout, over the line and away down the touchline towards the
			// end the goal went in at, arms up, then back to their seats.
			const ro = sf.runOn, re = ro ? (now - ro.t0) / 1000 : -1;
			if (ro && re > (ro.meet ? 9.5 : 7.5)) { sf.runOn = null; }
			sf.bench.forEach((q, i) => {
				const hx = cx + (i - 1.5) * Math.min(26, dw / 5), hy = FH + F_SIDE3 + 5;
				if (!sf.runOn) { q.x = hx; q.y = hy; q.vx = q.vy = 0; q.celebA = 0; q.running = false; return; }
				if (!ro.dir) { ro.dir = bx > cx ? 1 : -1; }
				const out = re < (ro.meet ? 6 : 3.8), tx = out ? hx + ro.dir * ((ro.meet ? 260 : 70) + 28 * i) * Math.min(1, re / (ro.meet ? 3.4 : 2.4)) : hx, ty = out ? (ro.meet ? FH - 62 - 7 * i : FH - 8 - 7 * i) : hy;   // meeting the scorer: further down the line, and out onto the grass to him
				const dx = tx - q.x, dy = ty - q.y, d = Math.hypot(dx, dy), v = d > 2 ? Math.min(out ? 2.7 : 1.6, d / 8) : 0;
				q.vx += ((d ? dx / d * v : 0) - q.vx) * Math.min(1, 0.18 * dt); q.vy += ((d ? dy / d * v : 0) - q.vy) * Math.min(1, 0.18 * dt);
				q.x += q.vx * dt; q.y += q.vy * dt;
				q.runAmt = (q.runAmt || 0) + (Math.min(1, Math.hypot(q.vx, q.vy) / 2.6) - (q.runAmt || 0)) * Math.min(1, 0.12 * dt);
				q.stride = (q.stride || 0) + Math.PI * 2 * (0.95 + 0.5 * Math.hypot(q.vx, q.vy)) / 60 * clamp(Math.hypot(q.vx, q.vy) / 0.4, 0, 1) * dt;
				q.celebA = out ? Math.min(1, (q.celebA || 0) + 0.06 * dt) : Math.max(0, (q.celebA || 0) - 0.04 * dt);
				q.dir = Math.hypot(q.vx, q.vy) > 0.3 ? Math.atan2(q.vy, q.vx) : -Math.PI / 2;
				q.running = re < 6.5 || d > 4;
			});
			// The bench: only drawn when the dugouts are (the camera is not in the near stand).
			if (!G3.showNear) { continue; }
			const upAmt = now < sf.up ? 1 : 0;
			sf.bench.forEach((q, i) => {
				if (F.n >= MAXF3) { return; }
				const r = F.rigs[F.n];
				if (q.running) {
					pose3D(r, q, q.x, q.y, q.dir, 0, 0);
					// Out on the grass each one celebrates his own way (not four men with the same arms up).
					const ca = q.celebA || 0;
					if (ca > 0.05 && i > 0) {
						q.idlePh += 0.028 * dt;
						for (let k = 0; k < 2; k++) { const [ sz, sx, ez, sy ] = benchStand3D(i, k, rm ? 0 : q.idlePh); r.sh[k].rotation.z = lerp3(r.sh[k].rotation.z, sz, ca); r.sh[k].rotation.x = lerp3(r.sh[k].rotation.x, sx, ca); r.el[k].rotation.z = lerp3(r.el[k].rotation.z, ez, ca); r.sh[k].rotation.y = lerp3(r.sh[k].rotation.y, sy, ca); }
					}
					commitFigure3D(r, sf.look[i + 1], staffKit(t, i === 3 ? "coach" : "sub"), null); return;
				}
				q.idlePh += 0.028 * dt;
				const mood = i === 3 && now < (sf.talk || 0) ? "listen" : benchMood3(t, i), myUp = mood === "protest" || mood === "listen" || (upAmt && now > sf.up - 4200 + [ 0, 260, 120, 480 ][i]) ? 1 : 0;   // (each one up a moment apart, not as one; up to protest)
				q.st = (q.st || 0) + (myUp - (q.st || 0)) * Math.min(1, (myUp ? [ 0.12, 0.09, 0.14, 0.07 ][i] : 0.04) * dt);
				const st = q.st, ph = rm ? 0 : q.idlePh;
				pose3D(r, q, q.x, q.y - 6 * (1 - st), -Math.PI / 2 + [ -0.25, 0.15, -0.05, 0.3 ][i] * st, 0, 0);   // (sitting: forward on the seat, so his shins come down in front of it, not through it)   // turned a little each their own way
				benchPose3D(r, st, ph, rm || i === 3 || mood ? 0 : Math.max(0, Math.sin(ph * [ 7, 5, 8 ][i] + q.hop)) * [ 4, 2, 5 ][i] * st, i, mood);
				commitFigure3D(r, sf.look[i + 1], staffKit(t, i === 3 ? "coach" : "sub"), null);
			});
		}
	}
