	/* ---------- your man: what the player you control shows you ----------
	   Display only: everything here reads the match and draws; nothing changes what happens in it.
	   A clearer marker: a dark edge round the amber ring under him (3D, the overhead and the TV camera), so it
	   reads on any grass, kit, snow or night; an amber arrow with his number at the screen's edge when he is out
	   of the picture. */
	let uxOff = false;   // (test switch: all of it left out, as before it was added)
	const ux6 = { edge: -1, arrow: -1, ax: 0, ay: 0, num: -1, numTxt: "" };
	// 3D: a dark band just outside the amber ring and a fainter one just inside it, made once for each scene.
	function yourRing3D (mk, x, z, R) {
		if (uxOff) { return; }
		if (!mk.meEdge) {
			mk.meEdge = flat3D(new THREE.RingGeometry(0.99, 1.14, 48).rotateX(-Math.PI / 2), 0x070b09, 0.5);
			mk.meIn = flat3D(new THREE.RingGeometry(0.79, 0.9, 48).rotateX(-Math.PI / 2), 0x070b09, 0.3);
			mk.meEdge.renderOrder = mk.meIn.renderOrder = 1; mk.me.renderOrder = 2;   // the amber over its edges
			G3.scene.add(mk.meEdge, mk.meIn);
		}
		const k = cond.snow ? 0.22 : 0;   // on white grass the edge does the work
		mk.meEdge.visible = mk.meIn.visible = true;
		mk.meEdge.position.set(x, 0.44, z); mk.meEdge.scale.set(R, 1, R); mk.meEdge.material.opacity = 0.5 + k;
		mk.meIn.position.set(x, 0.44, z); mk.meIn.scale.set(R, 1, R); mk.meIn.material.opacity = 0.28 + k;
		ux6.edge = drawn;
	}
	// 2D: a dark halo under the amber line (drawn just before it).
	function yourRing2D (X, Y, r) {
		if (uxOff) { return; }
		ctx.strokeStyle = "rgba(7, 11, 9, 0.55)"; ctx.lineWidth = 6.5;
		ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.stroke();
		ux6.edge = drawn;
	}
	// The TV camera had no ring at all: the same lit disc and edged ring, painted on its grass.
	function yourRingFlat () {
		const me = human();
		if (uxOff || !me || state === "intro") { return; }
		const X = MX + me.x, Y = MY + me.y;
		ctx.fillStyle = "rgba(242, 181, 46, 0.2)"; ctx.beginPath(); ctx.arc(X, Y, 21, 0, Math.PI * 2); ctx.fill();
		yourRing2D(X, Y, 21);
		ctx.strokeStyle = "#f2b52e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, 21, 0, Math.PI * 2); ctx.stroke();
	}
	// The arrow at the screen's edge when he is out of the picture. (sx, sy): where he is on the screen; w, h: the
	// picture. Amber with a dark edge, nudging towards him (still with reduced motion), his number beside it.
	function drawEdgeArrow (sx, sy, w, h, me) {
		if (sx > 0 && sx < w && sy > 0 && sy < h) { return; }
		// (above the hint bar and the radar along the bottom, which hid it in a bottom corner)
		const pad = 26, ex = clamp(sx, pad, w - pad), ey = clamp(sy, pad, h - (uxOff ? pad : 64)), a = Math.atan2(sy - ey, sx - ex);
		ctx.save();
		ctx.translate(ex, ey);
		if (!uxOff && me.num) {
			if (me.num !== ux6.num) { ux6.num = me.num; ux6.numTxt = String(me.num); }
			ctx.font = "800 13px Barlow, Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
			ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(7, 11, 9, 0.9)"; ctx.fillStyle = "#ffffff";
			const nx = -Math.cos(a) * 20, ny = -Math.sin(a) * 20;
			ctx.strokeText(ux6.numTxt, nx, ny); ctx.fillText(ux6.numTxt, nx, ny);
		}
		ctx.rotate(a);
		if (!uxOff && !reduceMotion) { ctx.translate(Math.sin(frame * 0.15) * 3, 0); }
		ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-8, 10); ctx.closePath();
		if (uxOff) { ctx.fillStyle = "#ffffff"; ctx.fill(); } else {
			ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(7, 11, 9, 0.85)"; ctx.stroke();
			ctx.fillStyle = "#f2b52e"; ctx.fill();
		}
		ctx.restore();
		ux6.arrow = drawn; ux6.ax = ex; ux6.ay = ey;
	}
	// The TV camera pans with play too: the same arrow over its picture.
	function edgeArrowTV () {
		const me = human();
		if (uxOff || !me || state === "intro") { return; }
		const q = tvProj(me.x, me.y, 16);
		drawEdgeArrow(q ? (endsSwapped() ? VW - q.x : q.x) : VW / 2, q ? q.y : VH + 100, VW, VH, me);
	}

	/* The pass hint. While you hold a pass (S, W or Q) a soft glow lies under the teammate it will reach, and the
	   ring moves to him: passPick (22), the very choice the pass makes when you let go (a through ball and a long
	   ball often go to someone other than the man the S ring was on). With the ball and no key held, the ring
	   stays on the S pass's man, as before. */
	function heldPick (me) {   // (worked out once a picture)
		const k = passCharge.kind;
		if (ux6.pickD !== drawn || ux6.pickK !== k) { ux6.pickD = drawn; ux6.pickK = k; ux6.pick = passPick(me, k); }
		return ux6.pick;
	}
	const passHint = me => (passCharge && !uxOff ? heldPick(me) : passTarget(me));
	const holdingPass = me => !uxOff && !!passCharge && !!me && ball.owner === me && state === "play" && freeze <= 0;
	function passGlow3D (mk, me, t) {
		if (!t || !holdingPass(me)) { return; }
		if (!mk.pickGlow) { mk.pickGlow = flat3D(G3.geo.disc, 0xffffff, 0.22); G3.scene.add(mk.pickGlow); }
		mk.pickGlow.visible = true; mk.pickGlow.position.set(endsSwapped() ? FW - t.x : t.x, 0.42, t.y); mk.pickGlow.scale.set(19, 1, 19);
		mk.pickGlow.material.opacity = reduceMotion ? 0.22 : 0.18 + 0.08 * Math.sin(frame * 0.14);
		ux6.glow = drawn; ux6.glowAt = t;
	}
	function passGlow2D (me, m) {
		if (!m || !holdingPass(me)) { return; }
		ctx.globalAlpha = reduceMotion ? 0.22 : 0.18 + 0.08 * Math.sin(frame * 0.14); ctx.fillStyle = "#ffffff";
		ctx.beginPath(); ctx.arc(MX + m.x, MY + m.y, 21, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
		ux6.glow = drawn; ux6.glowAt = m;
	}

	/* Warnings on his name plate. Tired (stamina under TIRED_STA, when the battery shows over a man): the stamina
	   strip under his name gets a red frame and the battery sits by the plate. Booked: a yellow card on the plate's
	   right edge, which flashes for a moment when you take him over and as he goes into a tackle, so you know to
	   ease off (with reduced motion it lights up steady instead). (x0, y0, w): the plate; h: its name row. */
	function plateWarn (p, x0, y0, w, h) {
		if (uxOff || p !== human()) { return; }
		const lunging = (p.lunge || 0) > 0;
		if (ctrl !== ux6.wCtrl) { ux6.wCtrl = ctrl; if (p.yellow) { ux6.flash = drawn + 90; } }
		if (lunging && !ux6.wLunge && p.yellow) { ux6.flash = drawn + 60; }
		ux6.wLunge = lunging;
		const tired = p.role !== "gk" && staOf(p) < TIRED_STA;
		if (tired) {
			ctx.globalAlpha = reduceMotion ? 1 : 0.7 + 0.3 * Math.sin(drawn * 0.2);
			ctx.strokeStyle = "#ff5a4a"; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 3.5, y0 + h - 1.5, w - 7, 8);
			ctx.globalAlpha = 1;
			drawTired(x0 - 16, y0 + h - 1);
			ux6.tiredAt = drawn;
		}
		if (p.yellow) {
			const fl = ux6.flash > drawn, cx = x0 + w + 3, cy = y0 + 2;
			if (fl) {
				ctx.globalAlpha = reduceMotion ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(drawn * 0.18));
				ctx.strokeStyle = "#ffd21f"; ctx.lineWidth = 2; ctx.strokeRect(x0 - 1.5, y0 - 1.5, w + 3, h + 10);
				ctx.fillStyle = "rgba(255, 210, 31, 0.35)"; ctx.fillRect(cx - 3, cy - 3, 15, 19);
				ctx.globalAlpha = 1;
				ux6.flashAt = drawn;
			}
			ctx.fillStyle = "#ffd21f"; ctx.fillRect(cx, cy, 9, 13);
			ctx.strokeStyle = "rgba(7, 11, 9, 0.85)"; ctx.lineWidth = 1.5; ctx.strokeRect(cx, cy, 9, 13);
			ux6.cardAt = drawn;
		}
	}
	// A man with no name (a friendly's side) has no plate: when he is tired or booked, the same warnings on a small
	// strip of their own over him. (x, y): just over his head.
	function bareWarn (p, x, y) {
		if (uxOff || !p.yellow && !(p.role !== "gk" && staOf(p) < TIRED_STA)) { return; }
		const w = 30, x0 = Math.round(x - w / 2), y0 = Math.round(y - 12), s = clamp((staOf(p) - 0.25) / 0.75, 0, 1);
		ctx.fillStyle = "rgba(10, 14, 20, 0.88)"; ctx.fillRect(x0, y0 - 2, w, 9);
		ctx.fillStyle = "rgba(255, 255, 255, 0.24)"; ctx.fillRect(x0 + 5, y0, w - 8, 5);
		ctx.fillStyle = staOf(p) < TIRED_STA ? "#ff5a4a" : s < 0.6 ? "#f2b52e" : "#5fe08f"; ctx.fillRect(x0 + 5, y0, (w - 8) * s, 5);
		plateWarn(p, x0, y0, w, 0);
	}

	/* The subs screen: each man on the pitch already shows his legs (as a %), a booking and a knock in words; this
	   adds, at a glance, a small legs bar, his rating so far (out of 10: feelRating, the running mark the stands
	   go by, 37c) and his card, so the man to take off stands out. */
	const RATE0 = [ 0, 1 ].map(team => ({ team, goals: 0, tack: 0, mis: 0, miss: 0, big: 0, err: 0, red: 0, yel: 0 }));
	function ratingNow (p) {
		const r = feel && feel.by.get(feelKeyOf(p));
		return Math.round(clamp(feelRating(r || RATE0[p.team === 1 ? 1 : 0]), 3.5, 9.8) * 10) / 10;
	}
	function subInfo (b, p) {
		if (uxOff) { return; }
		const box = el("span", "subux"), sta = staOf(p), s = clamp((sta - 0.25) / 0.75, 0, 1), legs = el("span", "legs"), fill = el("i");
		fill.style.width = `${Math.round(s * 100)}%`;
		fill.style.background = p.role !== "gk" && sta < TIRED_STA ? "#ff5a4a" : s < 0.6 ? "#f2b52e" : "#5fe08f";
		legs.append(fill); legs.setAttribute("aria-hidden", "true");
		const r = ratingNow(p), rate = el("span", `rate${r >= 7.5 ? " good" : r < 6 ? " poor" : ""}`, r.toFixed(1));
		rate.title = "Rating so far"; rate.setAttribute("aria-label", `rating so far ${r.toFixed(1)}`);
		if (p.yellow) { const c = el("span", "ycard"); c.title = "Booked"; c.setAttribute("aria-hidden", "true"); box.append(c); }
		box.append(legs, rate);   // (the bar and the rating at the right edge, in line down the list)
		b.insertBefore(box, b.lastChild); b.classList.add("ux");   // his words go on a line of their own under them
	}
