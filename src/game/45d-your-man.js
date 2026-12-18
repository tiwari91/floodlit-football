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
