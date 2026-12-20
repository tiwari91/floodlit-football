	/* ---------- the TV camera ---------- */
	// High in the main stand behind the near touchline, following the play along the line.
	// The pitch (with everything painted on it: shadows, rings, lines) is drawn flat into an
	// offscreen picture, then laid down in perspective one strip at a time; players, the ball,
	// the goals and the far stand stand up on top of it.
	// That painted picture is now only the stand-in: with WebGL the TV camera is drawn in 3D (three.js),
	// from a raised broadcast position on the halfway side, and this painted version is used while
	// three.js loads or where it cannot run.
	// The TV camera by default on a wide screen; on a portrait phone the players would be tiny, so overhead.
	const wideScreen = (() => { try { return window.matchMedia("(min-width: 700px)").matches; } catch (e) { return false; } })();
	const webglOK = (() => {
		try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; }
	})();
	// top: overhead. tv: from the main stand. 3d: WebGL (three.js), when the browser can.
	// The player's own choice is saved under CAM_KEY, and only when they pick a camera themselves.
	// Older builds saved under "ff-cam" with a 2D default; that value is ignored (except an explicit
	// 3D) so it cannot hide the 3D view from someone who never chose a camera at all.
	const CAM_KEY = "ff-cam2";
	const defaultCam = () => (wideScreen ? "tv" : "top");
	// Whether the picture is the three.js one: the 3D camera, or the TV camera where WebGL and three.js work.
	// (threeFailed is set further down, before anything draws.)
	const view3D = () => (camMode === "3d" || camMode === "tv") && webglOK && !threeFailed;
	let camMode = (() => {
		const s = store.get(CAM_KEY) || (store.get("ff-cam") === "3d" ? "3d" : null);
		return s === "tv" || s === "3d" ? s : defaultCam();   // "top" (overhead) is no longer a choice: an old saved pick falls back to the default
	})();
	// How far back the match cameras stand (3D close and TV broadcast alike): the player's pick, remembered.
	const CAM_ZOOM_KEY = "ff-camzoom", CAM_ZOOM = { near: 0.78, normal: 1, wide: 1.3 }, CAM_ZOOM_NAME = { near: "Near", normal: "Normal", wide: "Wide" };
	let camZoom = CAM_ZOOM[store.get(CAM_ZOOM_KEY)] ? store.get(CAM_ZOOM_KEY) : "normal";
	const camZoomK = () => CAM_ZOOM[camZoom] || 1;
	const nextCamZoom = () => (camZoom === "near" ? "normal" : camZoom === "normal" ? "wide" : "near");
	function setCamZoom (z, chosen = false) {
		if (!CAM_ZOOM[z]) { z = "normal"; }
		camZoom = z;
		if (chosen) { store.set(CAM_ZOOM_KEY, z); track(`camzoom-${z}`); }
		const sel = $("camZoomSel");
		if (sel) { sel.value = z; }
		for (const b of $("camMenu").querySelectorAll("[data-zoom]")) { b.setAttribute("aria-checked", String(b.dataset.zoom === z)); }
	}
	const TV = { camX: null, Cy: 0, Hc: 0, th: 0, f: 1, cy: 0, key: "" };
	const Z_W = 0.71;   // ball and crossbar heights are in their own units; this turns them into pitch pixels
	function tvSetup () {
		const key = `${FW}x${FH}:${Math.round(VW)}x${Math.round(VH)}`;
		if (TV.key === key) { return; }
		TV.key = key;
		TV.Cy = FH * 2.4; TV.Hc = FH * 0.9; TV.cy = VH * 0.5;
		const an = Math.atan2(TV.Hc, TV.Cy - (FH + 26)), af = Math.atan2(TV.Hc, TV.Cy + 16);
		const bottom = VH - TV.cy, top = TV.cy - VH * 0.26;
		// The tilt that puts the near touchline on the bottom edge and the far one a quarter down.
		let lo = af, hi = an;
		for (let i = 0; i < 50; i++) {
			const th = (lo + hi) / 2;
			if (Math.tan(an - th) / bottom - Math.tan(th - af) / top > 0) { lo = th; } else { hi = th; }
		}
		TV.th = (lo + hi) / 2;
		TV.f = bottom / Math.tan(an - TV.th);
	}
	function tvProj (x, y, z) {
		const c = Math.cos(TV.th), s = Math.sin(TV.th), ry = y - TV.Cy, rz = z - TV.Hc;
		const depth = -ry * c - rz * s;
		if (depth < 1) { return null; }
		const k = TV.f / depth;
		return { x: VW / 2 + (x - TV.camX) * k, y: TV.cy - (-ry * s + rz * c) * k, k };
	}
	function tvRow (sy) {
		const c = Math.cos(TV.th), s = Math.sin(TV.th), v = -(sy - TV.cy) / TV.f, dz = -s + v * c;
		if (dz >= -1e-6) { return null; }
		const t = -TV.Hc / dz;
		return { y: TV.Cy + (-c - v * s) * t, t };
	}
	let tvTex = null;
	function tvGroundTex () {
		if (tvTex && tvTex.stands === stands && tvTex.w === WW && tvTex.h === WH && tvTex.cond === cond.label + cond.ko && tvTex.st === gstyle) { return; }
		const mk = () => { const c = document.createElement("canvas"); c.width = Math.ceil(WW); c.height = Math.ceil(WH); return c; };
		const c = mk(), d = mk(), g = c.getContext && c.getContext("2d"), dg = d.getContext && d.getContext("2d");
		if (!g || !dg) { tvTex = null; return; }
		const keep = ctx;
		ctx = g;
		try { drawPitch(true); } finally { ctx = keep; }
		if (typeof standShadow === "function" && gstyle) { standShadow(g, gstyle); }   // the stands' afternoon shadow
		tvTex = { c, d, dg, stands, w: WW, h: WH, cond: cond.label + cond.ko, st: gstyle };
	}
	function drawSceneTV () {
		fitView();
		tvSetup();
		tvGroundTex();
		if (!tvTex) { drawSceneTop(); return; }
		// Keep the overhead camera up to date too, so switching back is smooth.
		const [ tx, ty ] = camTarget(), ease = reduceMotion ? 1 : 1 - Math.exp(-frameDt / 190);
		camX += (tx - camX) * ease; camY += (ty - camY) * ease;
		const o = ball.owner, bx = celebTracking() ? celeb.hero.x : o ? o.x + o.vx * 14 : ball.x;
		const mid = tvRow(TV.cy), half = mid ? VW / 2 / TV.f * mid.t : FW;
		const want = half * 2 >= FW ? FW / 2 : clamp(bx, half - MX * 0.6, FW - half + MX * 0.6);
		TV.camX = TV.camX == null ? want : TV.camX + (want - TV.camX) * (reduceMotion ? 1 : 1 - Math.exp(-frameDt / 260));

		// 1. The flat layer: the pitch, then shadows and everything painted on the grass.
		const g = tvTex.dg;
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.drawImage(tvTex.c, 0, 0);
		const keep = ctx;
		ctx = g;
		try {
			ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
			for (const p of players) { ctx.beginPath(); ctx.ellipse(MX + p.x + 3, MY + p.y + 2, 12, 5, 0, 0, Math.PI * 2); ctx.fill(); }
			// The ball's shadow: sharp at its feet, softer and wider as it climbs, but never so faint
			// that you lose where a high ball is coming down.
			const bz = Math.max(0, ball.z);
			ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0.2, 0.45 / (1 + bz / 60))})`;
			ctx.beginPath(); ctx.ellipse(MX + ball.x + bz * 0.15, MY + ball.y + bz * 0.1, 6 + bz * 0.05, 3.6 + bz * 0.035, 0, 0, Math.PI * 2); ctx.fill();
			yourRingFlat();   // your man's ring (45d)
			drawFreeKickSpray(); drawPassTarget(); drawStrikerMarker(); drawSwitchPreview(); drawOffsideLine(); drawAim(); drawPenAim(false); drawReview(false); drawStretcher(false);
			if (tut && tut.marker) {
				ctx.strokeStyle = "#f2b52e"; ctx.lineWidth = 3;
				ctx.beginPath(); ctx.arc(MX + tut.marker.x, MY + tut.marker.y, 24, 0, Math.PI * 2); ctx.stroke();
			}
			drawFx(false);
		} finally { ctx = keep; }

		if (endsSwapped()) { ctx.setTransform(-scale, 0, 0, scale, VW * scale, 0); } else { ctx.setTransform(scale, 0, 0, scale, 0, 0); }
		// 2. The night sky, the far stand standing up behind the far touchline, the floodlights.
		const st = gstyle || { roof: true, lights: "pylons" };
		// The far stand is a tier rising back from the touchline: each row of its picture is
		// laid on the slope at its own depth.
		const standD = MY * 1.7, standH = MY * 1.9, xl = -MX - 40, xr = FW + MX + 40;
		const onTier = u => [ -14 - u * standD, u * standH ];   // u: 0 at the front, 1 at the back
		const back = tvProj(xl, ...onTier(1)), front = tvProj(xl, ...onTier(0));
		const sky = ctx.createLinearGradient(0, 0, 0, back ? back.y : VH * 0.3);
		if (cond.ko === "day") { sky.addColorStop(0, cond.snow ? "#7a838b" : cond.wet ? "#59636d" : cond.heat ? "#3d7cbc" : "#4f7aa6"); sky.addColorStop(1, cond.snow ? "#d0d5d9" : cond.wet ? "#9aa3aa" : cond.heat ? "#eadcc0" : "#b9cddd"); } else { sky.addColorStop(0, "#020408"); sky.addColorStop(1, "#0f1920"); }
		ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, VH);
		if (stands && back && front) {
			const img = standTop(), rows = 40, rh = img.height / rows;
			// The crowd is alive: rows sway, more as the match heats up, and jump when a goal goes in.
			const tc = performance.now() / 1000, sway = reduceMotion ? 0 : state === "goal" ? 2.6 : 0.35 + 1.5 * clamp(crowdHeat || 0, 0, 1);
			for (let i = 0; i < rows; i++) {
				const u0 = 1 - i / rows, u1 = 1 - (i + 1) / rows;
				const a = tvProj(xl, ...onTier(u0)), b = tvProj(xr, ...onTier(u0)), c = tvProj(xl, ...onTier(u1));
				if (!a || !b || !c) { continue; }
				const dy = sway ? -Math.abs(Math.sin(tc * (state === "goal" ? 7 : 2.4) + i * 0.83)) * sway * a.k : 0;
				ctx.drawImage(img, 0, i * rh, img.width, rh, a.x, a.y + dy, b.x - a.x, c.y - a.y + 0.8);
			}
			if (st.roof) {
				const r1 = tvProj(xl, -14 - standD * 1.05, standH * 1.12), r2 = tvProj(xr, -14 - standD * 1.05, standH * 1.12);
				if (r1 && r2) {
					ctx.fillStyle = roofCss(st, 1);
					ctx.fillRect(r1.x, r1.y, r2.x - r1.x, back.y - r1.y + 1);
					if (st.lights === "roof") {
						ctx.fillStyle = lampCss(st, 1);
						for (let x = xl + 30; x < xr; x += 70) { const q = tvProj(x, -14 - standD * 0.2, standH * 1.1); if (q) { ctx.fillRect(q.x, back.y - 5, 30 * q.k, 3); } }
					}
				}
			}
		}
		const wt = back;
		if (st.lights === "pylons") {
			for (const px of [ -MX * 0.6, FW + MX * 0.6 ]) {
				const foot = tvProj(px, -40, 0), head = tvProj(px, -40, standH * 2.3);
				if (!foot || !head) { continue; }
				ctx.strokeStyle = "#39434a"; ctx.lineWidth = Math.max(2, (st.pylon === "pole" ? 3 : 5) * head.k);
				ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(head.x, head.y); ctx.stroke();
				// the glow round the lamps, wider in rain or snow (the wet air catches the light)
				const haze = cond.wet || cond.snow ? 1.5 : 1, glow = ctx.createRadialGradient(head.x, head.y, 2, head.x, head.y, (90 * head.k + 30) * haze);
				glow.addColorStop(0, lampCss(st, 0.55)); glow.addColorStop(1, lampCss(st, 0));
				ctx.fillStyle = glow; ctx.fillRect(head.x - 140 * haze, head.y - 140 * haze, 280 * haze, 280 * haze);
				ctx.fillStyle = lampCss(st, 1); ctx.fillRect(head.x - 22 * head.k, head.y - 12 * head.k, 44 * head.k, 16 * head.k);
			}
		}
		// 3. The pitch, strip by strip in perspective.
		const far = tvProj(TV.camX, -14, 0), y0 = Math.max(0, Math.floor(far ? far.y : 0));
		const R = 2;
		for (let sy = y0; sy < VH; sy += R) {
			const a = tvRow(sy), b = tvRow(sy + R);
			if (!a || !b) { continue; }
			const hw = VW / 2 / TV.f * a.t, sx0 = MX + TV.camX - hw, sw = hw * 2;
			const L = Math.max(0, sx0), Rr = Math.min(WW, sx0 + sw), ty0 = MY + a.y, th = Math.max(0.6, b.y - a.y);
			if (Rr <= L || ty0 < 0 || ty0 >= WH) { continue; }
			ctx.drawImage(tvTex.d, L, ty0, Rr - L, Math.min(th, WH - ty0), (L - sx0) / sw * VW, sy, (Rr - L) / sw * VW, R + 0.6);
		}
		// 4. Goals, players and the ball, far to near.
		const items = players.map(p => ({ y: p.y, draw: () => drawPlayerTV(p) }));
		items.push({ y: ball.y + 0.5, draw: drawBallTV });
		items.push({ y: GOAL_T, draw: () => drawGoalTV(true) }, { y: GOAL_T, draw: () => drawGoalTV(false) });
		items.sort((a, b) => a.y - b.y);
		for (const it of items) { it.draw(); }
		// Pop-up words (goal, won it, saved) stand up over the spot.
		ctx.textAlign = "center"; ctx.textBaseline = "middle";
		ctx.font = "800 22px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
		for (const f of fx) {
			if (f.toast || !f.label) { continue; }
			const k = f.t / (f.life || 40), q = tvProj(f.p ? f.p.x : f.x, f.p ? f.p.y : f.y, 60);
			if (!q) { continue; }
			ctx.globalAlpha = 1 - k; ctx.fillStyle = f.color;
			ctx.fillText(f.label.toUpperCase(), q.x, q.y - (reduceMotion ? 0 : k * 16));
		}
		ctx.globalAlpha = 1;
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
		drawFog2D(true); drawRain();
		edgeArrowTV();   // (45d)
		drawMinimap((x, y) => tvProj(x, y, 0)); drawTouchlineCam();
		drawHints((x, y) => tvProj(x, y, 0));
		drawPowerMeter();
		drawToasts();
		drawCountdown();
	}
	function drawGoalTV (left) {
		const x0 = left ? 0 : FW, xb = left ? -NET : FW + NET, cb = 55 * Z_W, bb = cb * 0.72;
		const P = (x, y, z) => tvProj(x, y, z);
		const seg = (a, b) => { if (a && b) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } };
		// The net: a mesh from the frame back to the rear bar.
		// A fine mesh over the roof and back, and the side nets either end, so it reads as netting
		// rather than a few strings; the far side net a shade fainter.
		ctx.lineWidth = 0.7;
		ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
		ctx.beginPath();
		for (let y = GOAL_T; y <= GOAL_B + 0.1; y += (GOAL_B - GOAL_T) / 24) { seg(P(x0, y, cb), P(xb, y, bb)); seg(P(xb, y, bb), P(xb, y, 0)); }
		for (let z = 0; z <= bb + 0.1; z += bb / 9) { seg(P(xb, GOAL_T, z), P(xb, GOAL_B, z)); }
		for (let t = 0.2; t < 1; t += 0.2) { const x = x0 + (xb - x0) * t, z = cb + (bb - cb) * t; seg(P(x, GOAL_T, z), P(x, GOAL_B, z)); }
		ctx.stroke();
		for (const y of [ GOAL_T, GOAL_B ]) {
			ctx.strokeStyle = y === GOAL_T ? "rgba(255, 255, 255, 0.13)" : "rgba(255, 255, 255, 0.2)";
			ctx.beginPath();
			for (let t = 0; t <= 1.001; t += 1 / 6) { const x = x0 + (xb - x0) * t; seg(P(x, y, 0), P(x, y, cb + (bb - cb) * t)); }
			for (let z = 0; z <= cb + 0.1; z += cb / 7) { seg(P(x0, y, Math.min(z, cb)), P(xb, y, Math.min(z, bb))); }
			ctx.stroke();
		}
		ctx.strokeStyle = "#f7faf5"; ctx.lineCap = "round";
		const k = (P(x0, (GOAL_T + GOAL_B) / 2, 0) || { k: 1 }).k;
		ctx.lineWidth = Math.max(2, 3.2 * k);
		ctx.beginPath();
		seg(P(x0, GOAL_T, 0), P(x0, GOAL_T, cb)); seg(P(x0, GOAL_T, cb), P(x0, GOAL_B, cb)); seg(P(x0, GOAL_B, cb), P(x0, GOAL_B, 0));
		ctx.stroke();
		ctx.lineWidth = Math.max(1, 1.6 * k);
		ctx.beginPath();
		seg(P(x0, GOAL_T, cb), P(xb, GOAL_T, bb)); seg(P(x0, GOAL_B, cb), P(xb, GOAL_B, bb)); seg(P(xb, GOAL_T, bb), P(xb, GOAL_B, bb));
		seg(P(xb, GOAL_T, 0), P(xb, GOAL_T, bb)); seg(P(xb, GOAL_B, 0), P(xb, GOAL_B, bb));
		ctx.stroke();
		ctx.lineCap = "butt";
		// The corner flags at this end: a thin white post and a flag that ripples.
		const tf = performance.now() / 1000;
		for (const y of [ 0, FH ]) {
			const f0 = P(x0, y, 0), f1 = P(x0, y, 34 * Z_W);
			if (!f0 || !f1) { continue; }
			ctx.strokeStyle = "#f2f2ec"; ctx.lineWidth = Math.max(1, 1.4 * f0.k);
			ctx.beginPath(); ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.stroke();
			const fw = 11 * f0.k, fh = 7 * f0.k, wv = reduceMotion ? 0 : Math.sin(tf * 5 + y) * 1.6 * f0.k, d = left ? 1 : -1;
			ctx.fillStyle = "#f2b52e";
			ctx.beginPath(); ctx.moveTo(f1.x, f1.y);
			ctx.quadraticCurveTo(f1.x + d * fw * 0.5, f1.y + wv, f1.x + d * fw, f1.y + fh * 0.15 - wv * 0.5);
			ctx.lineTo(f1.x + d * fw, f1.y + fh * 1.1 - wv * 0.5); ctx.quadraticCurveTo(f1.x + d * fw * 0.5, f1.y + fh + wv, f1.x, f1.y + fh);
			ctx.closePath(); ctx.fill();
		}
	}
	// A footballer seen from the stand: boots, legs, shorts, shirt, arms and head, running.
	function drawPlayerTV (p) {
		const ho = huddleOff3(p), b = tvProj(p.x + (ho ? ho[0] : 0), p.y + (ho ? ho[1] : 0), 0);   // drawn apart in the goal huddle
		if (!b) { return; }
		const kit = KITS[p.team], L = look(p), k = b.k;
		const down = (p.lunge > 0 && players.indexOf(p) === ctrl) || p.slideAI > 0;
		// In the air for a header the jump is timed from the ball, as in 3D (aerial3): at the top as it arrives.
		const airTV = reduceMotion || down ? null : aerial3(p, 1);
		const jump = airTV ? airTV.up : reduceMotion || (p.role !== "gk" && state === "play") ? 0 : jumpAmt(p);
		const H = 34 * k, Y = b.y - (airTV ? airTV.y * H / 32 : jump * 34 * k * 0.32);   // full size even on the ground: a slide is a man low on the grass, not a smaller man
		let X = b.x;
		// A soft shadow cast away from the floodlights, staying on the grass when he jumps.
		ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
		ctx.beginPath(); ctx.ellipse(X + H * 0.12, b.y + H * 0.01, H * 0.36, H * 0.07, 0, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
		ctx.beginPath(); ctx.ellipse(X + H * 0.05, b.y, H * 0.22, H * 0.05, 0, 0, Math.PI * 2); ctx.fill();
		// A keeper's dive: the whole figure laid over toward the ball, up off the grass, then down on it.
		const dvTV = p.dive > 0 && !reduceMotion ? 1 - p.dive / DIVE_T : -1;
		ctx.save();
		if (dvTV >= 0) {
			const go = smooth3(clamp((dvTV - 0.08) / 0.3, 0, 1)), q = tvProj(ball.x, ball.y, 0), sd = q && q.x < X ? -1 : 1, up = Math.sin(Math.PI * clamp(dvTV / 0.75, 0, 1));
			ctx.translate(X, b.y - up * H * 0.25); ctx.rotate(sd * 1.25 * go); ctx.translate(-X, -b.y);
		}
		const shirt = p.role === "gk" ? kit.gk : kit.outfield, shorts = kit.second || "#1f2a36";
		const cd = Math.cos(p.dir);
		if (!p.faceTV || Math.abs(cd) > 0.3) { p.faceTV = cd >= 0 ? 1 : -1; }
		if (Math.hypot(p.vx || 0, p.vy || 0) < 0.35 && Math.abs(ball.x - p.x) > 12) { p.faceTV = ball.x >= p.x ? 1 : -1; }   // standing: he watches the ball
		const face = p.faceTV;
		const sw = reduceMotion ? 0 : Math.sin(p.stride || 0) * clamp(p.runAmt || 0, 0, 1);
		// The run cycle: thigh and shin with the knee folding as the leg swings through, a lean into
		// the run and a lift off the ground each stride, arms bent at the elbow working against the
		// legs, far-side limbs a shade darker. Walking is the same action, smaller and upright.
		const a = down ? 0 : clamp(p.runAmt || 0, 0, 1), ph = reduceMotion ? 0 : p.stride || 0;
		const vary = (((p.num || 0) * 37 + p.team * 11) % 10) / 10;   // each man stands a little differently
		const shuf = down ? 0 : p.shuf || 0, ks = down || reduceMotion || jump > 0 ? null : kickTV(p), cel = p.celebA || 0;
		// As in 3D: getting up after a slide (getUp3), the ball held to his chest (holdW3), a shot blocked
		// (block3), and the challenges on his feet (challenge3: a shoulder in, a poke at the ball, a stumble).
		const gu = getUp3(p, down), blk0 = block3(p), gk = p.role === "gk", prTV = dvTV < 0 && !down ? prep3(p) : null;
		const upW = reduceMotion || dvTV >= 0 ? 0 : smooth3(clamp(gu, 0, 1)), hw = gk && dvTV < 0 ? holdW3(p) : 0;
		const blkT = !gk && !down && !reduceMotion ? blk0 : 0, bW = blkT > 0 ? (blkT < 0.2 ? smooth3(blkT / 0.2) : 1 - smooth3((blkT - 0.2) / 0.8)) : 0;
		const ch = !down && upW <= 0 && !ks && !jump && cel <= 0 && bW <= 0 && !gk && p.team >= 0 && !reduceMotion ? challenge3(p, p.x, p.y, p.dir, 1) : null;
		const btTV = down || reduceMotion || gk || bW > 0 || state !== "play" ? null : blockTry3(p, p.dir, 1);   // a leg out across a shot, as in 3D
		const shove = ch ? ch.shove : 0, poke = down || reduceMotion || gk ? 0 : Math.max(ch ? ch.poke : 0, stab3(p), btTV ? 0.85 * btTV.w : 0), stum = ch ? ch.stumble : 0;   // the leg goes in for every standing tackle, won or missed
		// Jockeying (jockey3, as in 3D): low, knees bent, leaning in a little, backing off with the carrier.
		const jk = down || reduceMotion || gk || jump > 0 || cel > 0 || ks || p.team < 0 || state !== "play" ? 0 : jockey3(p, a);
		// Leaning into the run, back against a planted cut, upright when shuffling.
		const lean = down ? -1.05 : a * a * 0.26 * (1 - 0.6 * shuf) - (p.plant > 0 ? 0.2 * p.plant / 10 : 0) + (ks ? 0.08 : 0) + 0.75 * upW + 0.22 * shove + 0.4 * stum - 0.1 * poke + 0.2 * bW + (ch ? 0.06 * ch.lean : 0) + 0.16 * jk;   // sliding: leaning right back
		const bob = reduceMotion ? 0 : Math.abs(Math.cos(ph)) * a * H * 0.035;
		if (!reduceMotion && a < 0.15 && !down && !jump) { X += Math.sin(p.idlePh || 0) * H * 0.012; }   // standing: shifting his weight
		const hipX = X, hipY = down ? Y - H * 0.11 : Y - H * 0.5 - bob + shuf * H * 0.035 + H * (0.2 * upW + 0.04 * stum + 0.035 * bW + 0.02 * poke + 0.05 * jk);
		const shX = hipX + face * Math.sin(lean) * H * 0.32, shY = hipY - Math.cos(lean) * H * 0.32;
		const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[ n >> 16, (n >> 8) & 255, n & 255 ].map(v => Math.round(v * f)).join(",")})`; };
		const Lt = H * 0.26, Ls = H * 0.26, Lu = H * 0.16, Lf = H * 0.15;
		// The arms hang from the edges of the shirt and the legs from either side of the hips, so a
		// standing man's arms are at his sides rather than across his front.
		const still = down ? 0 : (1 - clamp(a / 0.3, 0, 1)) * (1 - 0.8 * hw);   // the side offsets are for a man standing; running, he is seen side-on
		const armOff = i => (i ? 1 : -1) * face * H * 0.115 * still, legOff = i => (i ? 1 : -1) * face * H * 0.035 * still;
		// Running, walking, shuffling: each foot set down on the grass and carried through (gait3, shared
		// with 3D), the knee found from hip and foot, so the boots never slide along the turf.
		const GT = down || jump > 0 || reduceMotion || upW > 0.05 || poke > 0.05 || stum > 0.05 || bW > 0.05 ? null : gait3(p, ph, p.dir, 1, jk > 0.02 ? { crouch: 1.7 * jk, wide: 1.2 * jk, fwd: [ -1.6 * jk, 1.6 * jk ] } : {}), sc32 = H / 32;
		const legGait = i => {
			const f = GT.feet[i], ox = f.x * Math.cos(p.dir) - f.z * Math.sin(p.dir), q = tvProj(p.x + ox, p.y, 0);
			const hx = hipX + legOff(i), hy = hipY + (LEG3 + ANK3 - GT.h) * sc32 * 0.6, fx = q ? q.x : X, fy = Y - (f.y - ANK3) * sc32 + H * 0.02;
			const dx = fx - hx, dy = fy - hy, d = clamp(Math.hypot(dx, dy), 1e-3, Lt + Ls - 1e-3), ux = dx / Math.hypot(dx, dy) || 0, uy = dy / Math.hypot(dx, dy) || 1;
			const al = Math.acos(clamp((Lt * Lt + d * d - Ls * Ls) / (2 * Lt * d), -1, 1)) * -face;   // the knee bends forward, the way he faces
			const kx = hx + Lt * (ux * Math.cos(al) - uy * Math.sin(al)), ky = hipY + (hy - hipY) + Lt * (ux * Math.sin(al) + uy * Math.cos(al));
			const fl = Math.hypot(fx - kx, fy - ky) || 1;
			return [ [ kx, ky ], [ kx + (fx - kx) / fl * Ls, ky + (fy - ky) / fl * Ls ] ];
		};
		const legPts = i => {
			if (GT && !(ks && (i === 0 || ks.w < 0.6) && ks.w < 0.95)) { return legGait(i); }
			if (down) { return i ? [ [ X + face * H * 0.12, Y - H * 0.04 ], [ X - face * H * 0.06, Y - H * 0.01 ] ] : [ [ X + face * H * 0.3, Y - H * 0.07 ], [ X + face * H * 0.6, Y - H * 0.03 ] ]; }   // lead leg out along the grass, the other tucked under
			const f = ph + i * Math.PI;
			let th = jump > 0 ? (i ? -0.25 : 0.2) * jump : (0.06 + a * 0.62 * (1 - 0.45 * shuf)) * Math.sin(f) + (i ? -0.04 : 0.04);
			let kn = jump > 0 ? 0.9 * jump : a * (0.18 + 1.35 * (1 - 0.5 * shuf) * Math.max(0, Math.cos(f))) + (1 - a) * 0.05 + shuf * 0.3;
			// Standing: a natural stance, one foot a little ahead of the other, knees soft; how wide
			// differs from man to man.
			if (!jump && !shuf && a < 0.15) { const r = 1 - a / 0.15; th = th * (1 - r) + ((i ? -0.11 : 0.13) + (i ? -1 : 1) * vary * 0.07) * r; kn = kn * (1 - r) + (0.1 + vary * 0.06) * r; }
			if (ks) { if (i === 0) { th = ks.s; kn = ks.bend; } else { th = -0.12 - 0.1 * ks.bw; kn = 0.2 + 0.3 * ks.bw; } }   // kicking leg, and the one planted beside the ball
			if (prTV && prTV.kick) { if (i === 0) { th = th * (1 - prTV.e) - 0.5 * prTV.e; kn = kn * (1 - prTV.e) + 1.45 * prTV.e; } else { kn += 0.3 * prTV.e; } }   // the wind-up: kicking leg back, standing knee giving
			const crouch = Math.max(upW, 0.5 * stum, 0.4 * bW);   // knees under him: getting up, stumbling, braced for the block
			if (crouch > 0) { th += (i ? 0.45 : 0.75) * crouch; kn += (i ? 1.1 : 1.5) * crouch; }
			if (poke > 0 && i === 0) { th = th * (1 - poke) + 0.8 * poke; kn = kn * (1 - poke) + 0.1 * poke; }   // the near leg out, poking at the ball
			const kx = hipX + legOff(i) + face * Math.sin(th) * Lt, ky = hipY + Math.cos(th) * Lt;
			return [ [ kx, ky ], [ kx + face * Math.sin(th - kn) * Ls, ky + Math.cos(th - kn) * Ls ] ];
		};
		const armPts = i => {
			const f = ph + i * Math.PI;
			let ua = jump > 0 ? Math.PI * (0.55 + 0.3 * jump) + (i ? 0.25 : -0.1) : -(0.1 + a * 0.75 * (1 - 0.5 * shuf)) * Math.sin(f) + shuf * 0.25, eb = jump > 0 ? 0.3 : 0.25 + a * 1.25;
			// Running, as in 3D: the upper arm swings further back than forward, and the forearm is steered
			// from beside the hip (0.95 rad from hanging) to chest height in front (1.85), elbow near a right
			// angle, so a hand never comes up by the face or trails out behind him.
			if (!jump && !ks) {
				const sw = Math.sin(f) * -1, armA = (0.1 + a * 0.75 * (1 - 0.5 * shuf)), run = clamp((a - 0.12) / 0.35, 0, 1);
				const ua2 = armA * (sw > 0 ? 0.62 : 0.65) * sw + shuf * 0.25, fore = 0.95 + 0.9 * (sw + 1) / 2;
				ua = ua * (1 - run) + ua2 * run;
				eb = (0.25 + a * 0.5) * (1 - run) + clamp(fore - ua2, 1.0, 1.75) * run;
			}
			if (ks) { ua = i === 0 ? -0.6 : 0.9; eb = 0.5; }   // arms out for balance as he strikes it
			if (down) { ua = i === 0 ? -1.15 : 1.75; eb = i === 0 ? 0.15 : -0.35; }   // one hand back on the grass, the other up for balance
			if (cel > 0) { ua = ua * (1 - cel) + (i ? 1.9 : 1.5) * cel; eb = eb * (1 - cel) + 0.15 * cel; }   // arms out wide
			// Standing: arms hang loose at his sides, the near one a touch behind him and the far one a
			// touch ahead, elbows nearly straight, so they never fold across his front.
			if (a < 0.15 && !jump && !ks && !cel && !shuf) { const r = 1 - a / 0.15; ua = ua * (1 - r) + ((i ? 0.1 : -0.16) - vary * 0.05) * r; eb = eb * (1 - r) + (0.08 + vary * 0.06) * r; }
			if (!reduceMotion && a < 0.15 && !jump && !ks && !cel) { ua += Math.sin((p.idlePh || 0) + i) * 0.04; }
			if (upW > 0 && i === 1) { ua = ua * (1 - upW) + 0.35 * upW; eb = eb * (1 - upW); }   // a hand pushing off the turf
			if (prTV && prTV.K === "throw-in") { ua = ua * (1 - prTV.e) + Math.PI * 1.05 * prTV.e; eb = eb * (1 - prTV.e) + 0.9 * prTV.e; }   // the ball taken back behind his head
			const cock = prTV && prTV.K === "keeper-short" && i === 1;   // the throwing arm cocked back
			if (cock) { ua = ua * (1 - prTV.e) - 1.5 * prTV.e; eb = eb * (1 - prTV.e) + 0.6 * prTV.e; }
			if (hw > 0 && !cock) { ua = ua * (1 - hw) + 0.45 * hw; eb = eb * (1 - hw) + 1.15 * hw; }   // forearms up under the ball at his chest
			if (jk > 0) { ua = ua * (1 - jk) + (i ? 0.45 : -0.4) * jk; eb = eb * (1 - jk) + 0.55 * jk; }   // jockeying: arms out from his sides for balance
			if (bW > 0) { ua = ua * (1 - bW) + 0.2 * bW; eb = eb * (1 - bW) + 2.0 * bW; }   // arms tucked in to his body
			if (shove > 0 && i === 0) { ua = ua * (1 - shove) + 1.0 * shove; eb = eb * (1 - shove) + 1.0 * shove; }   // the near arm bracing into him
			if (stum > 0) { ua = ua * (1 - stum) + (i ? 1.3 : -0.9) * stum; eb = eb * (1 - stum) + 0.3 * stum; }   // arms out, catching his balance
			const ex = shX + armOff(i) + face * Math.sin(ua) * Lu, ey = shY + Math.cos(ua) * Lu;
			return [ [ ex, ey ], [ ex + face * Math.sin(ua + eb) * Lf, ey + Math.cos(ua + eb) * Lf ] ];
		};
		// Every body part is a tapered capsule between two joints (start and end radius), so limbs
		// have shape: thighs wider at the hip, a calf, narrow ankles, sleeves over the upper arm.
		const capsule = (x1, y1, r1, x2, y2, r2) => {
			const a = Math.atan2(y2 - y1, x2 - x1);
			ctx.beginPath(); ctx.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2); ctx.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2); ctx.closePath(); ctx.fill();
		};
		const fine = k > 0.75;   // collars, sock bands, ears and hair detail only where you can see them
		const skinOf = dark => (dark ? shade(L.skin.length === 7 ? L.skin : "#c68a5e", 0.78) : L.skin);
		const mn = v => Math.max(0.7, v);
		const drawLeg = (i, dark) => {
			const [ kn, f ] = legPts(i);
			const at = t => [ kn[0] + (f[0] - kn[0]) * t, kn[1] + (f[1] - kn[1]) * t ];
			// Thigh, then the shorts over the top half of it.
			const hx0 = hipX + legOff(i);
			ctx.fillStyle = skinOf(dark);
			capsule(hx0, hipY, mn(H * 0.07), kn[0], kn[1], mn(H * 0.047));
			ctx.fillStyle = dark ? shade(shorts, 0.72) : shorts;
			capsule(hx0, hipY - H * 0.01, mn(H * 0.085), hx0 + (kn[0] - hx0) * 0.5, hipY + (kn[1] - hipY) * 0.5, mn(H * 0.074));
			// Knee, the calf swelling below it, then the sock down to the ankle.
			const sk = at(0.28), calf = at(0.5);
			ctx.fillStyle = skinOf(dark);
			capsule(kn[0], kn[1], mn(H * 0.044), sk[0], sk[1], mn(H * 0.048));
			ctx.fillStyle = dark ? shade(shirt, 0.72) : shirt;   // socks
			capsule(sk[0], sk[1], mn(H * 0.05), calf[0], calf[1], mn(H * 0.052));
			capsule(calf[0], calf[1], mn(H * 0.052), f[0], f[1], mn(H * 0.03));
			if (fine) { ctx.fillStyle = shade(shirt.length === 7 ? shirt : "#888888", dark ? 0.55 : 0.75); capsule(sk[0], sk[1], mn(H * 0.051), ...at(0.31), mn(H * 0.051)); }   // a thin turn-over at the top of the sock
			if (fine) {   // the shin pad under the sock catches the light down the front of the shin
				const s0 = at(0.36), s1 = at(0.66), o = face * H * 0.018;
				ctx.fillStyle = dark ? "rgba(255, 255, 255, 0.06)" : "rgba(255, 255, 255, 0.16)";
				capsule(s0[0] + o, s0[1], mn(H * 0.024), s1[0] + o, s1[1], mn(H * 0.02));
				ctx.fillStyle = "rgba(0, 0, 0, 0.18)";   // and the sock bunches at the ankle
				capsule(...at(0.84), mn(H * 0.034), ...at(0.92), mn(H * 0.032));
			}
			// The boot: a low wedge pointing the way he faces.
			ctx.fillStyle = dark ? "#0a0a0a" : "#141414";
			ctx.beginPath();
			ctx.moveTo(f[0] - face * H * 0.035, f[1] - H * 0.03); ctx.lineTo(f[0] + face * H * 0.05, f[1] - H * 0.025);
			ctx.quadraticCurveTo(f[0] + face * H * 0.12, f[1] - H * 0.01, f[0] + face * H * 0.115, f[1] + H * 0.012);
			ctx.lineTo(f[0] - face * H * 0.04, f[1] + H * 0.012); ctx.closePath(); ctx.fill();
		};
		const drawArm = (i, dark) => {
			const [ e, hnd ] = armPts(i), sx = shX + armOff(i), sy = shY + H * 0.03;
			const mid = [ sx + (e[0] - sx) * 0.6, sy + (e[1] - sy) * 0.6 ];
			if (p.role === "gk") {   // long sleeves and gloves
				ctx.fillStyle = dark ? shade(shirt, 0.72) : shirt;
				capsule(sx, sy, mn(H * 0.052), e[0], e[1], mn(H * 0.04)); capsule(e[0], e[1], mn(H * 0.04), hnd[0], hnd[1], mn(H * 0.032));
				ctx.fillStyle = dark ? "#b9c97e" : "#e8f7a1"; ctx.beginPath(); ctx.arc(hnd[0], hnd[1], Math.max(1.3, H * 0.055), 0, Math.PI * 2); ctx.fill();
				return;
			}
			// Bare arm from shoulder to hand, then the short sleeve over the top of it.
			ctx.fillStyle = skinOf(dark);
			capsule(sx, sy, mn(H * 0.04), e[0], e[1], mn(H * 0.034));
			capsule(e[0], e[1], mn(H * 0.034), hnd[0], hnd[1], mn(H * 0.026));
			ctx.beginPath(); ctx.arc(hnd[0], hnd[1], mn(H * 0.03), 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = dark ? shade(shirt, 0.72) : shirt;
			capsule(sx, sy, mn(H * 0.06), mid[0], mid[1], mn(H * 0.048));
			if (fine) {   // a cuff at the end of the sleeve
				const c0 = [ sx + (mid[0] - sx) * 0.82, sy + (mid[1] - sy) * 0.82 ];
				ctx.fillStyle = shade(shirt.length === 7 ? shirt : "#888888", dark ? 0.6 : 0.8);   // a shade of the shirt, so it reads as trim, not a patch
				capsule(c0[0], c0[1], mn(H * 0.049), mid[0], mid[1], mn(H * 0.048));
			}
		};
		ctx.lineCap = "round"; ctx.lineJoin = "round";
		drawArm(1, true);
		drawLeg(1, true);
		// Shorts: a body across the hips that leans with the run.
		{
			const sx2 = hipX + face * Math.sin(lean) * H * 0.06, sy2 = hipY - H * 0.06;
			ctx.fillStyle = shorts;
			capsule(sx2, sy2, mn(H * 0.1), hipX, hipY + H * 0.03, mn(H * 0.1));
		}
		if (fine) {   // a stripe down the side of the shorts, in the shirt colour
			ctx.strokeStyle = shade(shirt.length === 7 ? shirt : "#888888", 0.95); ctx.lineWidth = Math.max(0.7, H * 0.02);
			ctx.beginPath(); ctx.moveTo(hipX + face * Math.sin(lean) * H * 0.06, hipY - H * 0.07); ctx.lineTo(hipX, hipY + H * 0.1); ctx.stroke();
		}
		drawLeg(0, false);
		{
			// The torso: a rounded body, wider at the shoulders than the waist, lit on the side toward
			// the floodlights, its back in the shade, with a thin dark edge so it reads against the grass.
			const wx = hipX + face * Math.sin(lean) * H * 0.06, wy = hipY - H * 0.05, tx = shX, ty = shY + H * 0.05;
			const dx = tx - wx, dy = ty - wy, dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl;
			const w0 = H * 0.105, w1 = H * 0.15;
			ctx.fillStyle = shirt;
			ctx.beginPath();
			ctx.moveTo(wx + nx * w0, wy + ny * w0); ctx.lineTo(tx + nx * w1, ty + ny * w1);
			ctx.bezierCurveTo(tx + nx * w1 + dx / dl * H * 0.085, ty + ny * w1 + dy / dl * H * 0.085, tx - nx * w1 + dx / dl * H * 0.085, ty - ny * w1 + dy / dl * H * 0.085, tx - nx * w1, ty - ny * w1);
			ctx.lineTo(wx - nx * w0, wy - ny * w0); ctx.closePath(); ctx.fill();
			ctx.strokeStyle = "rgba(0, 0, 0, 0.32)"; ctx.lineWidth = Math.max(0.6, 0.8 * k); ctx.stroke();
			// Floodlight on his front: a soft highlight down the lit side of the shirt.
			ctx.fillStyle = cond.ko === "day" ? "rgba(255, 255, 255, 0.1)" : "rgba(255, 246, 220, 0.14)";
			ctx.beginPath();
			ctx.moveTo(wx + nx * w0 * face * 0.2, wy + ny * w0 * face * 0.2); ctx.lineTo(tx + nx * w1 * face * 0.2, ty + ny * w1 * face * 0.2);
			ctx.lineTo(tx + nx * w1 * face * 0.85, ty + ny * w1 * face * 0.85); ctx.lineTo(wx + nx * w0 * face * 0.85, wy + ny * w0 * face * 0.85); ctx.closePath();
			ctx.fill();
			ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
			const bs = -face;   // his back is in the shade
			ctx.beginPath();
			ctx.moveTo(wx, wy); ctx.lineTo(tx, ty);
			ctx.lineTo(tx + nx * w1 * bs, ty + ny * w1 * bs); ctx.lineTo(wx + nx * w0 * bs, wy + ny * w0 * bs); ctx.closePath();
			ctx.fill();
			if (fine) {
				// Fabric: a couple of soft creases pulled from the waist toward the far shoulder as he
				// moves, and the hem a shade darker where the shirt hangs over the shorts.
				ctx.strokeStyle = "rgba(0, 0, 0, 0.14)"; ctx.lineWidth = Math.max(0.6, H * 0.014);
				for (const f of [ 0.3, 0.62 ]) {
					ctx.beginPath(); ctx.moveTo(wx + dx * f * 0.4 - nx * w0 * face * 0.5, wy + dy * f * 0.4 - ny * w0 * face * 0.5);
					ctx.quadraticCurveTo(wx + dx * (f + 0.12), wy + dy * (f + 0.12), wx + dx * (f + 0.3) + nx * w1 * face * 0.45, wy + dy * (f + 0.3) + ny * w1 * face * 0.45); ctx.stroke();
				}
				ctx.strokeStyle = "rgba(0, 0, 0, 0.22)"; ctx.lineWidth = Math.max(0.7, H * 0.022);
				ctx.beginPath(); ctx.moveTo(wx - nx * w0 * 0.95, wy - ny * w0 * 0.95); ctx.lineTo(wx + nx * w0 * 0.95, wy + ny * w0 * 0.95); ctx.stroke();
				// His number on the back of the shirt, seen across his shoulder blade.
				if (p.num && k > 0.95) {
					const cx = wx + dx * 0.58 + nx * w1 * bs * 0.5, cy = wy + dy * 0.58 + ny * w1 * bs * 0.5;
					const lum = (() => { const n = shirt.length === 7 ? parseInt(shirt.slice(1), 16) : 0x888888; return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); })();
					ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(dx, -dy)); ctx.scale(0.62, 1);
					ctx.font = `bold ${Math.round(H * 0.15)}px Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
					ctx.fillStyle = lum > 150 ? "rgba(20, 24, 30, 0.85)" : "rgba(255, 255, 255, 0.88)";
					ctx.fillText(String(p.num), 0, 0); ctx.restore();
				}
			}
		}
		if (kit.pattern === "stripes" && p.role !== "gk") {
			ctx.strokeStyle = shorts; ctx.lineWidth = Math.max(0.8, H * 0.035);
			ctx.beginPath(); ctx.moveTo(hipX + face * Math.sin(lean) * H * 0.06, hipY - H * 0.05); ctx.lineTo(shX, shY + H * 0.04); ctx.stroke();
		}
		if (hw > 0) {   // the ball in his hands, in front of his chest (drawn over his body, under the near arm)
			const h0 = armPts(0)[1], h1 = armPts(1)[1], g = tvProj(ball.x, ball.y, 3.2), rB = Math.max(3.6, 5.4 * k);
			const ck = prTV && prTV.K === "keeper-short" ? prTV.e : 0;   // cocking a throw: in his throwing hand
			const cx = lerp3((h0[0] + h1[0]) / 2 - face * rB * 0.3, h1[0], ck), cy = lerp3((h0[1] + h1[1]) / 2 - rB * 0.55, h1[1] - rB * 0.4, ck);
			const bx = g ? g.x + (cx - g.x) * hw : cx, by = g ? g.y + (cy - g.y) * hw : cy;
			ctx.fillStyle = cond.snow ? "#ff7d22" : "#ffffff"; ctx.beginPath(); ctx.arc(bx, by, rB, 0, Math.PI * 2); ctx.fill();
			ctx.fillStyle = "#1a1a1a"; ctx.beginPath(); ctx.arc(bx - rB * 0.25, by - rB * 0.2, rB * 0.3, 0, Math.PI * 2); ctx.fill();
			ctx.strokeStyle = "rgba(0, 0, 0, 0.3)"; ctx.lineWidth = Math.max(0.6, 0.8 * k); ctx.beginPath(); ctx.arc(bx, by, rB, 0, Math.PI * 2); ctx.stroke();
		}
		drawArm(0, false);
		// Neck and collar, then the head carried forward with the lean.
		const hx = shX + face * Math.sin(lean) * H * 0.09, hy = shY - H * 0.1;
		ctx.fillStyle = L.skin;
		capsule(shX + face * Math.sin(lean) * H * 0.02, shY + H * 0.02, mn(H * 0.04), hx, hy + H * 0.04, mn(H * 0.036));
		if (fine) { ctx.strokeStyle = shade(shirt.length === 7 ? shirt : "#888888", 0.6); ctx.lineWidth = Math.max(0.8, H * 0.03); ctx.beginPath(); ctx.arc(shX + face * H * 0.01, shY + H * 0.025, H * 0.045, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
		ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(hx, hy, H * 0.085, 0, Math.PI * 2); ctx.fill();
		// The jaw and the back of the head a shade darker; an ear on the near side.
		ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
		ctx.beginPath(); ctx.arc(hx, hy, H * 0.085, face > 0 ? Math.PI * 0.5 : 0, face > 0 ? Math.PI * 1.25 : Math.PI * 0.5 + Math.PI * 0.25 - Math.PI * 0.25 + Math.PI * 0); ctx.lineTo(hx, hy); ctx.fill();
		if (fine) { ctx.fillStyle = shade(L.skin.length === 7 ? L.skin : "#c68a5e", 0.82); ctx.beginPath(); ctx.ellipse(hx - face * H * 0.02, hy + H * 0.01, H * 0.018, H * 0.026, 0, 0, Math.PI * 2); ctx.fill(); }
		if (!L.shaved) {
			ctx.fillStyle = L.hair;
			const hr = H * (L.style === "afro" ? 0.118 : L.style === "curly" ? 0.102 : L.style === "buzz" ? 0.088 : 0.092);
			ctx.beginPath(); ctx.arc(hx - face * H * 0.012, hy - H * (L.style === "buzz" ? 0.025 : 0.018), hr, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
			// hair down the back of the head
			ctx.beginPath(); ctx.arc(hx - face * H * 0.03, hy - H * 0.01, hr * 0.92, face > 0 ? Math.PI * 0.75 : Math.PI * 1.75, face > 0 ? Math.PI * 1.5 : Math.PI * 0.25 + Math.PI * 2); ctx.closePath(); ctx.fill();
			if (L.style === "long") { ctx.fillRect(hx - face * H * 0.09 - H * 0.03, hy - H * 0.02, H * 0.06, H * 0.12); }
			if (L.style === "tied") { ctx.beginPath(); ctx.arc(hx - face * H * 0.085, hy - H * 0.07, H * 0.034, 0, Math.PI * 2); ctx.fill(); }
		}
		ctx.strokeStyle = "rgba(0, 0, 0, 0.3)"; ctx.lineWidth = Math.max(0.5, 0.7 * k); ctx.beginPath(); ctx.arc(hx, hy, H * 0.085, 0, Math.PI * 2); ctx.stroke();
		// The face in profile, on the side he faces: an eye and brow at any size the head reads,
		// and close up a nose, a mouth (open while he celebrates) and the beard or stubble.
		if (H > 14) {
			const ex = hx + face * H * 0.046, ey = hy - H * 0.008, er = Math.max(0.7, H * 0.013);
			if (fine) { ctx.fillStyle = "#f4efe6"; ctx.beginPath(); ctx.ellipse(ex, ey, er * 1.5, er * 1.05, 0, 0, Math.PI * 2); ctx.fill(); }
			ctx.fillStyle = "#1a100a"; ctx.beginPath(); ctx.arc(ex + face * er * 0.4, ey, er, 0, Math.PI * 2); ctx.fill();
			ctx.strokeStyle = L.shaved || L.style === "buzz" ? "#2a1a10" : L.hair; ctx.lineWidth = Math.max(0.8, H * 0.012); ctx.lineCap = "round";
			ctx.beginPath(); ctx.moveTo(ex - face * er * 1.4, ey - er * 2.2); ctx.lineTo(ex + face * er * 1.8, ey - er * 2.4); ctx.stroke();
			if (fine) {
				ctx.fillStyle = L.skin; ctx.beginPath(); ctx.moveTo(hx + face * H * 0.08, hy - H * 0.004); ctx.lineTo(hx + face * H * 0.104, hy + H * 0.026); ctx.lineTo(hx + face * H * 0.078, hy + H * 0.03); ctx.closePath(); ctx.fill();
				const fh = FACE_HAIR3[(L.face || 0) % FACE_HAIR3.length], jaw = fh === "beard" || fh === "short" || fh === "chin" || fh === "stubble" || fh === "mstub";   // the same facial hair as in 3D
				if (fh === "moustache" || fh === "goatee" || fh === "mstub") { ctx.fillStyle = "rgba(26, 16, 10, 0.7)"; ctx.fillRect(hx + face * H * 0.062 - H * 0.016, hy + H * 0.037, H * 0.032, Math.max(0.8, H * 0.009)); }
				if (fh === "goatee") { ctx.fillStyle = "rgba(26, 16, 10, 0.7)"; ctx.beginPath(); ctx.arc(hx + face * H * 0.056, hy + H * 0.074, H * 0.016, 0, Math.PI * 2); ctx.fill(); }
				if (jaw) { ctx.fillStyle = fh === "beard" || fh === "chin" ? "rgba(26, 16, 10, 0.75)" : fh === "short" ? "rgba(26, 16, 10, 0.5)" : "rgba(26, 16, 10, 0.28)"; ctx.beginPath(); ctx.arc(hx + face * H * 0.03, hy + H * 0.035, H * 0.05, face > 0 ? -0.3 : Math.PI * 0.5, face > 0 ? Math.PI * 0.5 : Math.PI + 0.3); ctx.closePath(); ctx.fill(); }
				const mx = hx + face * H * 0.066, my = hy + H * 0.05;
				if ((p.celebA || 0) > 0.3) { ctx.fillStyle = "#3a0e0c"; ctx.beginPath(); ctx.ellipse(mx, my, H * 0.014, H * 0.018, 0, 0, Math.PI * 2); ctx.fill(); }
				else { ctx.strokeStyle = "rgba(70, 22, 18, 0.85)"; ctx.lineWidth = Math.max(0.6, H * 0.008); ctx.beginPath(); ctx.moveTo(mx - face * H * 0.02, my); ctx.lineTo(mx + face * H * 0.008, my - H * 0.002); ctx.stroke(); }
			}
		}
		const sh = shY;
		ctx.lineCap = "butt";
		const top = sh - H * 0.24;
		if (p.yellow) { ctx.fillStyle = "#ffd21f"; ctx.fillRect(X + H * 0.18, top, 5, 7); }
		if (p.injured) { ctx.fillStyle = "#ffffff"; ctx.fillRect(X - H * 0.18 - 7, top, 7, 7); ctx.fillStyle = "#d8343f"; ctx.fillRect(X - H * 0.18 - 4.5, top + 1, 2, 5); ctx.fillRect(X - H * 0.18 - 6, top + 2.5, 5, 2); }
		else if (p.team === 0 && p.role !== "gk" && staOf(p) < TIRED_STA) { drawTired(X - H * 0.18 - 12, top); }
		// Sprinting: speed streaks trailing him.
		if ((p.sprintAmt || 0) > 0.45 && Math.hypot(p.vx, p.vy) > 1.2 && !reduceMotion) {
			const back = p.vx >= 0 ? -1 : 1, al = 0.25 + 0.35 * p.sprintAmt;
			ctx.strokeStyle = `rgba(255, 255, 255, ${al})`; ctx.lineWidth = Math.max(1.2, 2 * k);
			ctx.beginPath();
			for (const f of [ 0.35, 0.55, 0.75 ]) {
				const sy = b.y - H * f, sx = X + back * H * 0.3;
				ctx.moveTo(sx, sy); ctx.lineTo(sx + back * H * (0.35 + 0.15 * f), sy);
			}
			ctx.stroke();
		}
		// Your man: the marker and his name.
		if (p.team === 0 && players.indexOf(p) === ctrl && state !== "intro") {
			drawSprintBar(p, X, b.y + Math.max(4, 5 * k), Math.max(22, 30 * k));
			if (p.name) { drawPlate(p, X, top - 2); }
			else { ctx.fillStyle = "#f2b52e"; ctx.beginPath(); ctx.moveTo(X - 7, top - 12); ctx.lineTo(X + 7, top - 12); ctx.lineTo(X, top - 3); ctx.closePath(); ctx.fill(); bareWarn(p, X, top - 14); }
		}
		ctx.restore();
	}
	// The ball, seen from the stand. Its panels turn with its spin along the way it is travelling, so a
	// pass rolls rather than slides; a hard-hit ball leaves a faint streak behind it.
	let tvBallPrev = null, tvBallAng = -0.6;
	function drawBallTV () {
		if (ball.owner && holdW3(ball.owner) > 0) { tvBallPrev = null; return; }   // in the keeper's hands: drawn with him (drawPlayerTV)
		const q = tvProj(ball.x, ball.y, Math.max(0, ball.z) * Z_W + 3.2);
		if (!q) { return; }
		const r = Math.max(3.6, 5.4 * q.k);   // big enough to find at a glance
		// Screen-space travel this frame: the streak's direction and length, and the roll's axis.
		const dx = tvBallPrev ? q.x - tvBallPrev.x : 0, dy = tvBallPrev ? q.y - tvBallPrev.y : 0, mv = Math.hypot(dx, dy);
		tvBallPrev = { x: q.x, y: q.y };
		const fast = mv > r * 1.6 && mv < r * 14 && !reduceMotion;
		if (fast) {
			const g = ctx.createLinearGradient(q.x - dx * 2.2, q.y - dy * 2.2, q.x, q.y);
			g.addColorStop(0, "rgba(255, 255, 255, 0)"); g.addColorStop(1, "rgba(255, 255, 255, 0.35)");
			ctx.strokeStyle = g; ctx.lineWidth = r * 1.5; ctx.lineCap = "round";
			ctx.beginPath(); ctx.moveTo(q.x - dx * 2.2, q.y - dy * 2.2); ctx.lineTo(q.x, q.y); ctx.stroke();
			ctx.lineCap = "butt";
		}
		ctx.fillStyle = cond.snow ? "#ff7d22" : "#ffffff";
		ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
		// Two dark panels on a band that rolls over the ball's face along its direction of travel.
		if (mv > 0.25) { tvBallAng = Math.atan2(dy, dx); }   // the way it is rolling, as seen from the stand
		const ang = tvBallAng;
		const ph = (ball.spin || 0) * 0.35, ca = Math.cos(ang), sa = Math.sin(ang);
		ctx.save();
		ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.clip();
		ctx.fillStyle = "#1a1a1a";
		for (const off of [ 0, Math.PI ]) {
			const s = Math.sin(ph + off), c = Math.cos(ph + off);
			if (c < -0.15) { continue; }   // round the back of the ball
			const px = q.x + ca * s * r * 0.62 - sa * r * 0.18, py = q.y + sa * s * r * 0.62 + ca * r * 0.18 - r * 0.12;
			ctx.beginPath(); ctx.ellipse(px, py, r * 0.36 * (0.45 + 0.55 * c), r * 0.34, ang, 0, Math.PI * 2); ctx.fill();
		}
		ctx.restore();
		// A soft highlight and an outline, so it reads against white lines and white kits.
		ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
		ctx.beginPath(); ctx.arc(q.x - r * 0.35, q.y - r * 0.4, r * 0.3, 0, Math.PI * 2); ctx.fill();
		ctx.strokeStyle = "rgba(0, 0, 0, 0.6)"; ctx.lineWidth = 1;
		ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.stroke();
	}
	// One set of names: the menu says "3D close" and "TV broadcast"; the button and the toast use the same words.
	// Overhead ("top") is not offered any more; it stays only as the picture on a narrow screen and where 3D cannot run there.
	const CAM_LABEL = { top: "Camera: Overhead", tv: "Camera: TV broadcast", "3d": "Camera: 3D close" };
	const CAM_NAME = { top: "Overhead camera", tv: "TV broadcast camera", "3d": "3D close camera" };
	const nextCam = () => (camMode === "tv" && webglOK ? "3d" : "tv");
	// chosen: the player picked this camera (button or C), so remember it. Defaults and the
	// fallback when 3D cannot be shown are not saved, so 3D comes back once it can.
	function setCam (m, chosen = false) {
		if (m === "3d" && !webglOK) { m = wideScreen ? "tv" : "top"; }
		if (!CAM_LABEL[m]) { m = defaultCam(); }
		if (chosen && m === "top") { m = "tv"; }
		camMode = m;
		if (chosen) { store.set(CAM_KEY, m); track(`camera-${m}`); }
		// The two pickers: the select in the settings and the Camera button on the pitch with its menu.
		const sel = $("camSel"), t = $("camToggle");
		for (const o of sel.options) { o.disabled = o.value === "3d" && !webglOK; }
		sel.value = m;
		t.textContent = CAM_LABEL[m];
		for (const b of $("camMenu").querySelectorAll("[data-cam]")) {
			b.setAttribute("aria-checked", String(b.dataset.cam === m));
			b.disabled = b.dataset.cam === "3d" && !webglOK;
		}
		show3D(view3D());
	}

