	/* ---------- the footballers in 3D ----------
	   One articulated rig per figure (hips, spine, chest, neck, head, shoulders, elbows, hands,
	   hips, knees and ankles), posed from the simulation every frame. The body parts are instances
	   of two dozen shared shapes, so every player and official together costs about twenty-five draw
	   calls. A figure is 32 units tall, about 1.95 m against the goal; the head is about a seventh and a
	   half of that. The shapes are lofted from cross-sections (a torso broad at the shoulders and narrow
	   at the waist, a chest and shoulder blades, a calf and a thigh), so they read as athletes, not capsules. */
	const MAXF3 = 64;   // figures the instanced parts can hold: 22 players, 3 officials and the fourth, 2 managers, 8 on the benches, 6 warming up, 9 ball kids, up to 10 men taken off and the owner (62)
	// Which joint carries which part. Limbs appear twice (left, right); the instance buffers are
	// sized from this plan, so a pair of limbs always has two slots per figure.
	const PART_PLAN3 = [
		[ "torso", "spine" ], [ "collar", "spine" ], [ "shorts", "hips" ], [ "neck", "neck" ], [ "throat", "neck" ], [ "head", "head" ], [ "hair", "head" ], [ "ear", "head" ], [ "ear", "head" ], [ "nose", "head" ], [ "tail", "head" ],
		[ "sleeve", "sh", 0 ], [ "sleeve", "sh", 1 ], [ "cuff", "sh", 0 ], [ "cuff", "sh", 1 ], [ "armband", "sh", 0 ],
		[ "arm", "sh", 0 ], [ "arm", "sh", 1 ], [ "hand", "ha", 0 ], [ "hand", "ha", 1 ],
		[ "shortLeg", "hip", 0 ], [ "shortLeg", "hip", 1 ],
		[ "leg", "hip", 0 ], [ "leg", "hip", 1 ],
		[ "band", "kn", 0 ], [ "band", "kn", 1 ],
		[ "boot", "an", 0 ], [ "boot", "an", 1 ], [ "sole", "an", 0 ], [ "sole", "an", 1 ]
	];
	const PER_FIG3 = PART_PLAN3.reduce((m, [ n ]) => { m[n] = (m[n] || 0) + 1; return m; }, {});
	const PATTERN3 = { plain: 0, stripes: 1, hoops: 2, halves: 3, sash: 4, keeper: 5 };
	const HAIR_SCALE3 = { short: [ 1, 1, 1 ], crop: [ 1.02, 1.06, 1.02 ], curly: [ 1.14, 1.2, 1.14 ], afro: [ 1.3, 1.3, 1.3 ], long: [ 1.06, 1.12, 1.06 ], tied: [ 1.02, 1.04, 1.02 ], buzz: [ 0.98, 0.96, 0.98 ], shaved: null };
	// Long hair falls down the back of the head; tied hair is a bun at the crown. One unit sphere, placed per style.
	const TAIL3 = { long: [ -1.55, 1.45, 0, 0.8, 1.75, 1.6 ], tied: [ -1.95, 3.55, 0, 0.88, 0.85, 0.88 ] };
	let HM3 = null;   // scratch matrices for the hair, made once three.js is here
	const BOOTS3 = [ "#15181a", "#f2f2f2", "#15181a", "#2bd1ff", "#ff4f6a", "#15181a", "#f2b52e", "#8cff5a" ];
	// One face into the atlas: cell (x0, y0), 256 wide (once round the head) by 128 (crown to chin).
	// The front of the head is the middle of the cell; the eye line sits a little above the equator.
	// Features are drawn bold so the mipmapped texture still shows eyes and brows at mid distance.
	// open: the celebrating version of the same face, mouth wide open.
	// Sixteen faces: four brows (flat, arched, heavy, angled) at two weights, three mouths, three eye
	// colours, narrower eyes on half of them, and the facial hair below.
	// The atlas: eight cells by eight, each 256 square and holding only the front half of the head (the back is hair),
	// so a face has twice the detail each way that it had when a 256 by 128 cell went right round the head. The
	// faces are still drawn in the old cell's units; FACE_PX3 is how many atlas pixels one of those units is.
	const FACE_COLS3 = 8, FACE_PX3 = 2;
	const FACES3 = 16, EXPR3 = 4;   // sixteen faces, each in four expressions (calm, joy, effort, pain)
	// Facial hair by face: none, stubble, a full beard, a short beard, a moustache, a goatee (with a
	// moustache), a chin strap along the jaw, or a moustache over stubble. The 2D TV camera reads it too.
	const FACE_HAIR3 = [ "", "", "stubble", "beard", "", "stubble", "", "beard", "moustache", "goatee", "", "stubble", "chin", "", "mstub", "short" ];
	// ex: his expression. 0 calm, 1 joy (mouth wide open, brows up), 2 effort (brows down and drawn together,
	// eyes narrowed, teeth gritted), 3 pain or dismay (the inner brows lifted, eyes screwed up, the mouth turned down).
	function paintFace3D (g, x0, y0, v, ex) {
		const open = ex === 1, eff = ex === 2, sad = ex === 3;
		const cx = x0 + 128, ey = y0 + 60, brow = v % 4, mouth = (v >> 1) % 3, fh = FACE_HAIR3[v] || "", beard = fh === "beard", stubble = fh === "stubble" || fh === "mstub";
		const bw = v >= 8 ? (v % 3 === 0 ? 0.8 : 1.25) : 1, narrow = v >= 8 && v % 2 === 1;   // brow weight; narrower eyes
		const ink = "#22150e", dark = "rgba(20, 12, 8, 0.6)";
		g.save();
		g.clearRect(x0, y0, 256, 128);
		g.lineCap = "round";
		// Soft shadow in the eye sockets, along the sides of the nose bridge, and under the cheekbones
		// (the head's shape does the rest), blurred so nothing has a painted edge.
		g.filter = `blur(${3 * FACE_PX3}px)`;
		g.fillStyle = "rgba(40, 20, 10, 0.28)";
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 16, ey - 2, 13, 8.5, 0, 0, Math.PI * 2); g.fill(); }
		// nose bridge side planes & glabella contour so the nose reads cleanly at broadcast and replay distances
		g.fillStyle = "rgba(44, 22, 12, 0.14)";
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 5.8, ey + 7.5, 3.2, 10.5, sgn * -0.08, 0, Math.PI * 2); g.fill(); }
		g.fillStyle = "rgba(40, 20, 10, 0.06)";   // faint: the modelled hollow and the light do most of it
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 34, ey + 22, 9, 14, sgn * 0.3, 0, Math.PI * 2); g.fill(); }
		// warm cheeks & subtle bridge highlight
		g.fillStyle = "rgba(155, 62, 46, 0.048)";   // subtle warmth on the cheeks, never a painted spot
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 24, ey + 15, 9.5, 6.2, 0, 0, Math.PI * 2); g.fill(); }
		g.fillStyle = "rgba(255, 240, 225, 0.11)";
		g.beginPath(); g.ellipse(cx, ey + 8, 2.2, 9.5, 0, 0, Math.PI * 2); g.fill();
		g.filter = "none";
		for (const sgn of [ -1, 1 ]) {
			const x = cx + sgn * 16;
			// The eye, life-size rather than a cartoon's: a narrow almond of off-white mostly covered by the
			// upper lid, a small iris and pupil half under it, a soft lid shadow, a faint lower lid, and a crisp catchlight.
			// (smaller and calmer than they were: at 7.3 by 3.7, with a hard black rim, they read as a doll's wide-open eyes)
			const eh = (open ? 3.6 : eff ? 2.0 : sad ? 2.3 : 2.9) * (narrow ? 0.84 : 1), ew = 6.5;
			g.save(); g.beginPath(); g.ellipse(x, ey, ew, eh, 0, 0, Math.PI * 2); g.clip();
			g.fillStyle = "#b9ab9c"; g.fillRect(x - ew, ey - eh, ew * 2, eh * 2);   // (the white is never white: in the shade of the lids)
			g.fillStyle = "rgba(120, 68, 56, 0.22)"; g.beginPath(); g.arc(x - sgn * (ew - 1.1), ey + 0.3, 2.0, 0, Math.PI * 2); g.fill();   // inner corner warmth
			const irisCol = v % 4 === 1 ? "#3a5c7a" : v % 4 === 2 ? "#4a6340" : v % 4 === 3 ? "#5a3d24" : "#382112";
			const irisInner = v % 4 === 1 ? "#5a82a4" : v % 4 === 2 ? "#688558" : v % 4 === 3 ? "#7b5636" : "#54341e";
			g.fillStyle = irisCol; g.beginPath(); g.arc(x + sgn * 0.4, ey + 0.6, 3.0, 0, Math.PI * 2); g.fill();
			g.fillStyle = irisInner; g.beginPath(); g.arc(x + sgn * 0.4, ey + 0.8, 1.8, 0, Math.PI * 2); g.fill();
			g.strokeStyle = "rgba(12, 7, 5, 0.5)"; g.lineWidth = 0.7; g.beginPath(); g.arc(x + sgn * 0.4, ey + 0.6, 2.9, 0, Math.PI * 2); g.stroke();   // dark limbal ring
			g.fillStyle = "#0b0503"; g.beginPath(); g.arc(x + sgn * 0.4, ey + 0.6, 1.2, 0, Math.PI * 2); g.fill();
			// the upper lid comes down over the top of the iris (a calm eye is never round), and shades what is under it
			g.fillStyle = "rgba(28, 12, 5, 0.5)"; g.fillRect(x - ew, ey - eh, ew * 2, eh * 0.85);
			g.restore();
			g.fillStyle = "rgba(255, 250, 242, 0.55)"; g.beginPath(); g.arc(x - 0.9 + sgn * 0.4, ey - 0.1, 0.6, 0, Math.PI * 2); g.fill();
			// the lid's edge: lashes darkest at the outer corner, thin at the inner one (a full dark rim read as a cartoon's eye)
			g.strokeStyle = "rgba(24, 13, 8, 0.78)"; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, ey, ew, eh, 0, sgn > 0 ? Math.PI * 1.1 : Math.PI * 1.04, sgn > 0 ? Math.PI * 1.96 : Math.PI * 1.9); g.stroke();
			g.strokeStyle = "rgba(24, 13, 8, 0.5)"; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + sgn * ew * 0.6, ey - eh * 0.75); g.quadraticCurveTo(x + sgn * ew, ey - eh * 0.3, x + sgn * (ew + 1.4), ey + 0.2); g.stroke();   // the outer corner's lashes
			// the lid itself: a fold of skin above the eye, lit on top, with its crease shaded
			g.fillStyle = "rgba(255, 236, 220, 0.1)"; g.beginPath(); g.ellipse(x, ey - eh - 1.4, ew + 0.4, 1.6, 0, 0, Math.PI * 2); g.fill();
			g.strokeStyle = "rgba(56, 28, 16, 0.32)"; g.lineWidth = 1.3; g.beginPath(); g.ellipse(x, ey - 1.2, ew + 1.2, eh + 2.6, 0, Math.PI * 1.12, Math.PI * 1.88); g.stroke();   // upper lid crease
			g.fillStyle = "rgba(60, 30, 20, 0.07)"; g.beginPath(); g.ellipse(x, ey + eh + 2.6, ew * 0.85, 2.0, 0, 0, Math.PI * 2); g.fill();   // the soft bag under the eye
			g.strokeStyle = "rgba(44, 22, 12, 0.26)"; g.lineWidth = 1.05; g.beginPath(); g.ellipse(x, ey + 0.4, ew, eh + 0.4, 0, Math.PI * 0.18, Math.PI * 0.82); g.stroke();   // lower lid contour
			// the brow: flat, arched, heavy or angled; raised when celebrating
			const by = open ? -4 : eff ? 1.5 : 0, bi = eff ? 3.4 : sad ? -5.5 : 0, bo = sad ? 1.5 : 0;   // the whole brow, its inner end, its outer end
			// Its line from the inner end (p0) through a control point (p1) to the outer end (p2).
			const p0 = [ x - sgn * 10, ey + by + bi + (brow === 1 ? -8 : brow === 3 ? -9 : -10) ], p2 = [ x + sgn * 11, ey + by + bo + (brow === 1 ? -9 : brow === 3 ? -12 : -9.5) ];
			const p1 = brow === 3 ? [ (p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2 ] : [ x, ey + by + (bi + bo) / 2 + (brow === 1 ? -14.6 : -12) ];
			const at = t => [ (1 - t) * (1 - t) * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1] ];
			const thick = (brow === 2 ? 3.6 : 2.7) * bw;
			// a soft bed of colour under it, thinning to the tail, so it reads at a distance on any skin
			// (one unbroken band: drawn as a few dabs it read close up as a dotted line, like stitching)
			g.fillStyle = "rgba(24, 14, 9, 0.6)"; g.filter = `blur(${0.6 * FACE_PX3}px)`;
			for (let k = 0; k <= 24; k++) { const t = k / 24, [ px, py ] = at(t); g.beginPath(); g.ellipse(px, py, 1.5, thick * (0.6 - 0.32 * t * t), 0, 0, Math.PI * 2); g.fill(); }
			g.filter = "none";
			// then the hairs: short strokes leaning out along the brow, steeper at the inner end, two rows deep
			g.strokeStyle = "rgba(18, 10, 6, 0.66)"; g.lineWidth = 0.7 * bw;
			for (let k = 0; k < 40; k++) {
				const t = (k + 0.5) / 40, [ px, py ] = at(t), j = ((k * 37 + v * 11) % 7) / 7 - 0.5, h = thick * (0.95 - 0.45 * t) * (0.85 + 0.3 * ((k * 13) % 5) / 5);
				const lean = sgn * (0.55 + 0.9 * t), up = -(1.1 - 0.6 * t);
				g.beginPath(); g.moveTo(px + j * 0.8, py + h * 0.5); g.lineTo(px + j * 0.8 + lean * h * 0.55, py + h * 0.5 + up * h); g.stroke();
			}
			if (eff || sad) {   // the skin creasing under the eye as it screws up
				g.strokeStyle = "rgba(50, 24, 14, 0.3)"; g.lineWidth = 1.3; g.beginPath(); g.ellipse(x, ey + 2, ew + 0.5, eh + 2.5, 0, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
			}
		}
		// effort draws two creases between the brows; dismay one line across the forehead under the lifted brows
		if (eff) { g.strokeStyle = "rgba(40, 20, 12, 0.42)"; g.lineWidth = 1.5; for (const sgn of [ -1, 1 ]) { g.beginPath(); g.moveTo(cx + sgn * 2.5, ey - 13); g.lineTo(cx + sgn * 3.5, ey - 6); g.stroke(); } }
		if (sad) { g.strokeStyle = "rgba(40, 20, 12, 0.3)"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx - 9, ey - 21); g.quadraticCurveTo(cx, ey - 24, cx + 9, ey - 21); g.stroke(); }
		// nostrils and the underside of the nose
		g.fillStyle = "rgba(50, 20, 12, 0.2)"; g.filter = `blur(${0.8 * FACE_PX3}px)`;
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 3.8, ey + 20, 1.8, 1.1, 0, 0, Math.PI * 2); g.fill(); }
		g.filter = "none";
		// Depth: the shadow under the nose, the folds from its wings down to the corners of the mouth, the dip under
		// the lower lip, and a little light on the cheekbones and the forehead.
		g.filter = `blur(${1.2 * FACE_PX3}px)`;
		g.fillStyle = "rgba(50, 22, 14, 0.1)"; g.beginPath(); g.ellipse(cx, ey + 22, 6.5, 1.7, 0, 0, Math.PI * 2); g.fill();
		g.fillStyle = "rgba(50, 22, 14, 0.15)"; g.beginPath(); g.ellipse(cx, ey + 38.5, 7.5, 2, 0, 0, Math.PI * 2); g.fill();
		g.strokeStyle = `rgba(60, 28, 18, ${open ? 0.22 : eff ? 0.18 : 0.11})`; g.lineWidth = 1.8;
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.moveTo(cx + sgn * 7.5, ey + 18); g.quadraticCurveTo(cx + sgn * 14.5, ey + 23, cx + sgn * 16, ey + 32); g.stroke(); }
		g.filter = `blur(${3 * FACE_PX3}px)`;
		g.fillStyle = "rgba(255, 236, 216, 0.09)";
		for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 27, ey + 9, 8, 4.5, sgn * 0.25, 0, Math.PI * 2); g.fill(); }
		g.beginPath(); g.ellipse(cx, ey - 30, 20, 8, 0, 0, Math.PI * 2); g.fill();
		g.filter = "none";
		// stubble or a beard across the jaw (under the mouth, so the lips sit on top)
		// Worked out per pixel rather than as a blurred shape: the density rises over 10px below the cheek
		// line (low under the nose, high at the sides) and runs up into the sideburn by the ear, so there
		// is no edge on the cheek, and it never depends on canvas blur support.
		if (fh) {
			const bc = document.createElement("canvas"); bc.width = 256 * FACE_PX3; bc.height = 128 * FACE_PX3;
			const bg = bc.getContext("2d"), im = bg.createImageData(bc.width, bc.height), full = beard || fh === "short" || fh === "chin", A = beard ? 0.74 : fh === "short" ? 0.5 : fh === "chin" ? 0.7 : 0.2, ey0 = ey - y0;
			const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
			for (let qy = 0; qy < bc.height; qy++) {
				for (let qx = 0; qx < bc.width; qx++) {
					const px = qx / FACE_PX3, py = qy / FACE_PX3, u = Math.abs(px - 128) / 56, dy = py - ey0, ax = Math.abs(px - 128);
					const n = 0.78 + 0.22 * ((Math.sin(qx * 12.9898 + qy * 78.233) * 43758.5453) % 1 + 1) % 1;   // hair by hair
					let a = 0;
					if (stubble || full) {
						const top = 22 - 11 * u * u - 14 * Math.max(0, (u - 0.72) / 0.28) ** 2;   // under the nose, along the cheek, up to the sideburn
						const ramp = Math.min(1, Math.max(0, (dy - top) / (full ? 9 : 13)));
						const side = 1 - Math.min(1, Math.max(0, (u - 0.92) / 0.16));
						const lip = full ? 1 : 1 - 0.6 * Math.exp(-(((px - 128) / 11) ** 2) - ((dy - 31) / 4) ** 2);   // stubble thins on the lip itself
						const strap = fh === "chin" ? 1 - (1 - sm(37 - 14 * u * u, 43 - 14 * u * u, dy)) * (1 - sm(0.84, 0.98, u)) : 1;   // the chin strap: only along the line of the jaw
						a = A * ramp * ramp * (3 - 2 * ramp) * side * lip * strap;
					}
					if (fh === "moustache" || fh === "goatee" || fh === "mstub") {   // over the lip, down to the corners of the mouth
						const dr = 3.5 * (ax / 15) ** 2, th = 1 - 0.45 * (ax / 16) ** 2;   // drooping at the corners, thinning out to them
						a = Math.max(a, 0.66 * sm(22 + dr, 24.5 + dr, dy) * (1 - sm(24.5 + dr + 2.6 * th, 27 + dr + 2.6 * th, dy)) * (1 - sm(12, 17, ax)));
					}
					if (fh === "goatee") { const r = Math.hypot(ax / 11, (dy - 39) / 8); a = Math.max(a, 0.66 * (1 - sm(0.7, 1.05, r)) * sm(31.5, 33.5, dy)); }   // and a rounded tuft on the chin
					// Stubble is hairs, not a tint: a scatter of fine dark points (about two in five) over a much fainter shadow,
					// in a cool grey-brown. As an even brown wash the lower face read close up as a dirty patch.
					const stub = stubble && !(fh === "mstub" && a > A * 1.01);
					a *= stub ? (n > 0.9 ? 1.25 : 0.32) : n;
					const fhTone = stub ? [ 40, 39, 38 ] : [ 30, 29, 28 ];   // a neutral grey: the head's shader turns it to his own hair colour
					const o = (qy * bc.width + qx) * 4; im.data[o] = fhTone[0]; im.data[o + 1] = fhTone[1]; im.data[o + 2] = fhTone[2]; im.data[o + 3] = Math.round(255 * a);
				}
			}
			bg.putImageData(im, 0, 0); g.drawImage(bc, x0, y0, 256, 128);
		}
		// the mouth
		if (open) {
			// A shout, not a round "O": wider than tall and squarer at the corners, dark inside, the upper teeth under
			// the lip, the tongue low and dull, the lips a skin-dark rim (a red ring round a red tongue read as a doll's).
			const mouthPath = () => { g.beginPath(); g.moveTo(cx - 13, ey + 29); g.quadraticCurveTo(cx - 12, ey + 23.6, cx, ey + 23.4); g.quadraticCurveTo(cx + 12, ey + 23.6, cx + 13, ey + 29); g.quadraticCurveTo(cx + 10, ey + 38.5, cx, ey + 38.8); g.quadraticCurveTo(cx - 10, ey + 38.5, cx - 13, ey + 29); g.closePath(); };
			mouthPath(); g.fillStyle = "#1e0907"; g.fill();
			g.save(); mouthPath(); g.clip();
			g.fillStyle = "#d9d0c2"; g.fillRect(cx - 9.5, ey + 23, 19, 3.6);   // the upper teeth
			g.fillStyle = "rgba(255, 255, 255, 0.12)"; g.fillRect(cx - 3, ey + 23, 6, 3.2);
			g.fillStyle = "rgba(120, 46, 40, 0.75)"; g.beginPath(); g.ellipse(cx, ey + 38.5, 8, 3.6, 0, 0, Math.PI * 2); g.fill();   // the tongue, low in the mouth
			g.restore();
			g.strokeStyle = "rgba(92, 40, 30, 0.6)"; g.lineWidth = 1.8; mouthPath(); g.stroke();
			g.fillStyle = "rgba(255, 230, 215, 0.1)"; g.beginPath(); g.ellipse(cx, ey + 41, 7, 1.2, 0, 0, Math.PI * 2); g.fill();   // light on the lower lip
			g.strokeStyle = "rgba(60, 26, 18, 0.22)"; g.lineWidth = 1.6; for (const sgn of [ -1, 1 ]) { g.beginPath(); g.moveTo(cx + sgn * 14, ey + 26); g.quadraticCurveTo(cx + sgn * 16.5, ey + 32, cx + sgn * 14.5, ey + 38); g.stroke(); }   // the cheeks bunched at the corners
		} else if (eff) {
			// teeth gritted: the lips pulled back off a band of teeth, wide and flat
			g.fillStyle = "#3a0e0c"; g.beginPath(); g.ellipse(cx, ey + 29.5, 13.5, 4.2, 0, 0, Math.PI * 2); g.fill();
			g.fillStyle = "#e9e1d4"; g.fillRect(cx - 11.5, ey + 27.4, 23, 4.2);
			g.strokeStyle = "rgba(90, 60, 50, 0.5)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx - 11.5, ey + 29.5); g.lineTo(cx + 11.5, ey + 29.5); g.stroke();
			g.strokeStyle = "rgba(110, 40, 32, 0.85)"; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, ey + 29.5, 13.5, 4.2, 0, 0, Math.PI * 2); g.stroke();
		} else if (sad) {
			// the mouth turned down at the corners, a little open
			g.fillStyle = "#3a0e0c"; g.beginPath(); g.ellipse(cx, ey + 30, 5.5, 2.2, 0, 0, Math.PI * 2); g.fill();
			g.strokeStyle = "rgba(70, 26, 20, 0.75)"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx - 12.5, ey + 34); g.quadraticCurveTo(cx, ey + 26, cx + 12.5, ey + 34); g.stroke();
			g.fillStyle = "rgba(70, 30, 24, 0.18)"; g.beginPath(); g.ellipse(cx, ey + 34, 7, 2, 0, 0, Math.PI * 2); g.fill();
		} else {
			// the lips as shapes in a deeper, redder tone than the skin: an upper lip with a bow in the middle,
			// a fuller lower lip with a soft sheen, and the philtrum's groove running up to the nose
			const my = ey + (mouth === 1 ? 28.5 : mouth === 2 ? 29.4 : 29);
			g.fillStyle = "rgba(60, 24, 18, 0.14)"; g.filter = `blur(${0.8 * FACE_PX3}px)`;
			for (const sgn of [ -1, 1 ]) { g.beginPath(); g.ellipse(cx + sgn * 1.6, ey + 23.5, 0.9, 2.6, 0, 0, Math.PI * 2); g.fill(); }
			g.filter = "none";
			// Muted natural lip tone (avoids looking like bright red lipstick on darker skin tones)
			g.fillStyle = "rgba(92, 46, 40, 0.34)"; g.beginPath();
			g.moveTo(cx - 12.5, my); g.quadraticCurveTo(cx - 6.5, my - 3.6, cx - 1.8, my - 3.0); g.quadraticCurveTo(cx, my - 2.1, cx + 1.8, my - 3.0); g.quadraticCurveTo(cx + 6.5, my - 3.6, cx + 12.5, my); g.closePath(); g.fill();
			g.fillStyle = "rgba(106, 56, 48, 0.3)"; g.beginPath(); g.moveTo(cx - 11.5, my); g.quadraticCurveTo(cx, my + 7.2, cx + 11.5, my); g.closePath(); g.fill();
			g.fillStyle = "rgba(255, 228, 218, 0.12)"; g.beginPath(); g.ellipse(cx + 1, my + 2.6, 4.2, 1.0, 0, 0, Math.PI * 2); g.fill();   // subtle sheen on lower lip
			// the line between the lips: thin in the middle, a touch darker at the corners
			g.strokeStyle = "rgba(70, 26, 20, 0.62)"; g.lineWidth = 1.5; g.beginPath();
			if (mouth === 1) { g.moveTo(cx - 12.5, ey + 27.6); g.quadraticCurveTo(cx, ey + 33, cx + 12.5, ey + 27.6); }
			else if (mouth === 2) { g.moveTo(cx - 11.5, ey + 30.2); g.quadraticCurveTo(cx, ey + 27.4, cx + 11.5, ey + 30.2); }
			else { g.moveTo(cx - 12, ey + 29.2); g.quadraticCurveTo(cx, ey + 28.4, cx + 12, ey + 29.2); }
			g.stroke();
			g.fillStyle = "rgba(50, 20, 14, 0.4)";
			for (const sgn of [ -1, 1 ]) { g.beginPath(); g.arc(cx + sgn * (mouth === 2 ? 11.5 : 12.3), ey + (mouth === 1 ? 27.6 : mouth === 2 ? 30.2 : 29.2), 1, 0, Math.PI * 2); g.fill(); }
			if (beard) { g.fillStyle = "rgba(150, 76, 64, 0.75)"; g.beginPath(); g.ellipse(cx, ey + 32.5, 9, 2.2, 0, 0, Math.PI * 2); g.fill(); }   // the lower lip showing through a full beard
		}
		g.restore();
	}
	// A body part lofted through cross-sections. Each ring is [ y, half width (z), depth to the front
	// (+x), depth to the back, x offset of its centre ]; the section is a rounded box (a superellipse,
	// exponent ex), closed at both ends. Front and back differ, so a calf bulges behind and a shin pad
	// in front, a chest forward and shoulder blades back.
	function loft3D (rings, seg = 10, ex = 2.2) {
		const pos = [], idx = [], e = 2 / ex, n = rings.length;
		for (const [ y, w, df, db, ox = 0 ] of rings) {
			for (let j = 0; j < seg; j++) {
				const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
				pos.push(ox + Math.sign(c) * Math.pow(Math.abs(c), e) * (c >= 0 ? df : db), y, Math.sign(s) * Math.pow(Math.abs(s), e) * w);
			}
		}
		const b = n * seg, t = b + 1, r0 = rings[0], r1 = rings[n - 1];
		pos.push(r0[4] || 0, r0[0], 0, r1[4] || 0, r1[0], 0);
		for (let i = 0; i < n - 1; i++) {
			for (let j = 0; j < seg; j++) {
				const a = i * seg + j, bb = i * seg + (j + 1) % seg, c = a + seg, d = bb + seg;
				idx.push(a, c, bb, bb, c, d);
			}
		}
		for (let j = 0; j < seg; j++) { idx.push(b, j, (j + 1) % seg); idx.push(t, (n - 1) * seg + (j + 1) % seg, (n - 1) * seg + j); }
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
		g.setIndex(idx);
		// rings run either way (top down for limbs); keep the faces pointing out
		if (rings[0][0] > rings[n - 1][0]) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const k = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = k; } }
		g.computeVertexNormals();
		return g;
	}
	// Several shapes as one (positions and normals only; every part is a flat colour).
	function merge3D (list) {
		const pos = [], nor = [];
		for (const g0 of list) {
			const g = g0.index ? g0.toNonIndexed() : g0;
			if (!g.attributes.normal) { g.computeVertexNormals(); }
			pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
		g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
		return g;
	}
	// The torso's sections (in the spine's frame, y 0 at the waist), shared by the shirt and the number on its back.
	const TORSO3 = [
		[ -0.75, 3.12, 2.08, 2.0 ], [ -0.45, 3.1, 2.06, 1.98 ], [ -0.4, 3.0, 1.98, 1.9 ], [ 1.2, 2.95, 1.95, 1.88 ], [ 3.0, 3.2, 2.08, 2.0 ],
		[ 4.8, 3.66, 2.36, 2.1 ], [ 6.3, 4.02, 2.56, 2.24 ], [ 7.6, 4.26, 2.42, 2.36 ], [ 8.3, 4.24, 2.16, 2.24 ],
		[ 8.9, 3.86, 1.94, 2.06 ], [ 9.45, 2.92, 1.7, 1.86 ], [ 9.85, 2.0, 1.46, 1.6 ], [ 10.05, 1.6, 1.3, 1.4 ]   // the trapezius slopes from the neck down to the shoulder
	];
	const TORSO_EX3 = 2.2;   // rounded, not a box
	// How far the back of the shirt is from the spine at height y, across at z.
	function backDepth3D (y, z) {
		let i = 0;
		while (i < TORSO3.length - 2 && TORSO3[i + 1][0] < y) { i++; }
		const a = TORSO3[i], b = TORSO3[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
		const w = a[1] + (b[1] - a[1]) * t, db = a[3] + (b[3] - a[3]) * t, q = clamp(Math.abs(z) / w, 0, 0.999);
		return db * Math.pow(1 - Math.pow(q, TORSO_EX3), 1 / TORSO_EX3);
	}
	// How far the front of the shirt is from the spine at height y, across at z.
	function frontDepth3D (y, z) {
		let i = 0;
		while (i < TORSO3.length - 2 && TORSO3[i + 1][0] < y) { i++; }
		const a = TORSO3[i], b = TORSO3[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
		const w = a[1] + (b[1] - a[1]) * t, df = a[2] + (b[2] - a[2]) * t, q = clamp(Math.abs(z) / w, 0, 0.999);
		return df * Math.pow(1 - Math.pow(q, TORSO_EX3), 1 / TORSO_EX3);
	}
	// The front of the shirt: the club's crest on the left breast, a kit maker's mark on the right and a
	// shirt sponsor across the chest, all invented. One atlas row per side, repainted when the kits change.
	const SPONSORS3 = [ "NORVELLO", "KESTRAVIK", "ZOLTARA", "BRIXWELL", "ORVANTIQ", "HALVORA", "TERRAQUIN", "MERIVEX", "AXELMORA", "SUNDRAVI", "CORVALIS", "FENTRAX" ];   // invented, none a real company
	function paintChest3D (g, row, kit, club) {
		const y0 = row * 128, ink = kit.ink || "#ffffff", w = 512;
		g.clearRect(0, y0, w, 128);
		const name = (club && club.name) || "Club", h = [ ...name ].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483647, 7);
		// the crest (on the wearer's left, so the viewer's right): a shield in the trim colour with the initial
		const cx = w * 0.7, cy = y0 + 34, sc = 1.35;
		g.beginPath(); g.moveTo(cx - 15 * sc, cy - 18 * sc); g.lineTo(cx + 15 * sc, cy - 18 * sc); g.lineTo(cx + 15 * sc, cy + 2 * sc); g.quadraticCurveTo(cx + 13 * sc, cy + 16 * sc, cx, cy + 22 * sc); g.quadraticCurveTo(cx - 13 * sc, cy + 16 * sc, cx - 15 * sc, cy + 2 * sc); g.closePath();
		g.fillStyle = kit.second && kit.second !== kit.outfield ? kit.second : ink; g.fill();
		g.lineWidth = 3; g.strokeStyle = ink; g.stroke();
		g.fillStyle = kit.outfield; g.font = "900 32px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
		g.fillText(name.charAt(0).toUpperCase(), cx, cy + 1);
		// the maker's mark: an invented one (a small hexagon round a dot), nobody's real logo
		const mx = w * 0.31;
		g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = 4; g.lineJoin = "round";
		g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; if (i) { g.lineTo(mx + 12 * Math.cos(a), cy + 12 * Math.sin(a)); } else { g.moveTo(mx + 12 * Math.cos(a), cy + 12 * Math.sin(a)); } } g.closePath(); g.stroke();
		g.beginPath(); g.arc(mx, cy, 3.5, 0, Math.PI * 2); g.fill();
		// the sponsor across the chest
		g.fillStyle = ink; g.font = "900 62px 'Barlow', 'Helvetica Neue', Arial, sans-serif"; g.textBaseline = "middle";
		g.fillText(SPONSORS3[h % SPONSORS3.length], w / 2, y0 + 98, w * 0.94);
	}
	// ---------- the head ----------
	// A sculpted head rather than a ball: a unit sphere pushed into an ellipsoid the shape of a skull
	// (longer than it is wide, taller than long), then modelled with soft bumps and hollows in the
	// directions where they sit: a brow ridge over eye sockets, cheekbones with a hollow under them,
	// the muzzle and lips, a chin, the angle of the jaw, the back of the skull. The face atlas's
	// features land where the sockets are (the eye line a little above the equator). (x forward, y up.)
	const HEAD_R3 = [ 1.98, 2.36, 1.7 ];   // half length, height, width of the skull ellipsoid
	const HEAD_C3 = [ 0.2, 2.25, 0 ];      // its centre on the head joint
	const HEAD_BUMPS3 = [
		// [ y, z, ry, rz, amount, front-only ]: a gaussian along the surface, centred on direction (y, z)
		[ 0.36, 0.3, 0.12, 0.3, 0.18, 1 ], [ 0.36, -0.3, 0.12, 0.3, 0.18, 1 ],      // the brow ridge
		[ 0.12, 0.37, 0.12, 0.15, -0.24, 1 ], [ 0.12, -0.37, 0.12, 0.15, -0.24, 1 ],   // eye sockets
		[ -0.04, 0.62, 0.2, 0.2, 0.13, 1 ], [ -0.04, -0.62, 0.2, 0.2, 0.13, 1 ],     // cheekbones, high and rounded (a sharp ledge under them went black in close-up)
		[ -0.3, 0.55, 0.14, 0.16, -0.05, 1 ], [ -0.3, -0.55, 0.14, 0.16, -0.05, 1 ], // hollows under them, an athlete's lean face (shallow: deeper, the light turned them into dark blotches on the cheek)
		[ -0.55, 0, 0.18, 0.28, 0.1, 1 ],                                           // the muzzle and lips
		[ -0.84, 0, 0.14, 0.4, 0.2, 1 ],                                            // the chin, broad and square rather than pointed
		[ -0.55, 0.8, 0.2, 0.18, 0.15, 0 ], [ -0.55, -0.8, 0.2, 0.18, 0.15, 0 ],    // the angle of the jaw, a defined jawline
		[ 0.6, 0.0, 0.25, 0.5, 0.05, 1 ],                                           // the forehead, rounded
		[ 0.42, 0.8, 0.16, 0.14, -0.06, 1 ], [ 0.42, -0.8, 0.16, 0.14, -0.06, 1 ]   // temples
	];
	function headPoint3 (dx, dy, dz) {
		let x = dx * HEAD_R3[0], y = dy * HEAD_R3[1], z = dz * HEAD_R3[2];
		// (front eases in and out: started on a straight ramp, it left a crease down the side of the head in front of the ear)
		const t = clamp(-dy, 0, 1), f0 = clamp((dx + 0.05) / 0.7, 0, 1), front = f0 * f0 * (3 - 2 * f0), back = clamp(-dx / 0.6, 0, 1);
		// the jaw: narrower toward the chin, the angle of the jaw kept under the ears
		z *= 1 - 0.2 * Math.pow(t, 1.8) * (0.45 + 0.55 * front);   // a man's jaw: firm, but narrower than his cheekbones, or the head is a box
		// under the skull at the back, the head tucks in to the neck; the back of the skull bulges a little
		x *= 1 - 0.38 * back * Math.pow(t, 1.3) + 0.06 * back * Math.exp(-Math.pow((dy - 0.2) / 0.4, 2));
		// the face plane is flatter than the skull: the front is pulled back at the sides, kept at the middle
		x -= 0.22 * front * dz * dz * HEAD_R3[0];
		// the lower face comes forward of the line of the skull, the chin most
		x += 0.16 * front * Math.pow(t, 1.4) * HEAD_R3[0] * (1 - Math.abs(dz));
		let bump = 0;
		for (const [ by, bz, ry, rz, a, fo ] of HEAD_BUMPS3) { bump += a * Math.exp(-Math.pow((dy - by) / ry, 2) - Math.pow((dz - bz) / rz, 2)) * (fo ? front : 1); }
		const n = Math.hypot(x, y, z) || 1;
		return [ x + x / n * bump + HEAD_C3[0], y + y / n * bump + HEAD_C3[1], z + z / n * bump + HEAD_C3[2] ];
	}
	function sculpt3D (g) {
		const P = g.attributes.position, dir = new Float32Array(P.count * 3);
		for (let i = 0; i < P.count; i++) {
			const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = Math.hypot(x, y, z) || 1;
			dir[i * 3] = x / n; dir[i * 3 + 1] = y / n; dir[i * 3 + 2] = z / n;
			const q = headPoint3(x / n, y / n, z / n); P.setXYZ(i, q[0], q[1], q[2]);
		}
		g.setAttribute("aDir", new THREE.BufferAttribute(dir, 3));
		// the painted face lies on the front half only (a sphere's u runs once round, the front at a half)
		const U = g.attributes.uv;
		if (U) { for (let i = 0; i < U.count; i++) { U.setX(i, clamp((U.getX(i) - 0.25) * 2, 0, 1)); } }
		g.computeVertexNormals();
		return weldNormals3D(g);
	}
	// A sphere repeats its vertices down the UV seam and at the poles; average the normals of vertices that
	// share a position, so the shading (and the hair lifted along the normal) has no crease down the back.
	function weldNormals3D (g) {
		const P = g.attributes.position, N = g.attributes.normal, groups = new Map();
		for (let i = 0; i < P.count; i++) {
			const k = `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`;
			(groups.get(k) || groups.set(k, []).get(k)).push(i);
		}
		for (const ids of groups.values()) {
			if (ids.length < 2) { continue; }
			let x = 0, y = 0, z = 0;
			for (const i of ids) { x += N.getX(i); y += N.getY(i); z += N.getZ(i); }
			const n = Math.hypot(x, y, z) || 1;
			for (const i of ids) { N.setXYZ(i, x / n, y / n, z / n); }
		}
		return g;
	}
	// The ear: on the side of the head, its top level with the brows and its lobe with the nose.
	const EAR3 = (() => { const q = headPoint3(-0.12, 0.01, Math.sqrt(1 - 0.12 * 0.12 - 0.01 * 0.01)); return [ q[0], q[1], q[2] + 0.05 ]; })();
	// An ear, not a lozenge: a rim (the helix) round a hollow, broader at the top than at the lobe, and standing a
	// little off the head at the back. The same shape serves both sides, so it is the same either side of its own
	// middle plane (the half turned to the head is buried in it).
	function earGeo3 () {
		const pos = [], idx = [], rings = [ [ 0.3, 0.42 ], [ 0.55, 0.5 ], [ 0.78, 1 ], [ 0.92, 0.92 ], [ 1, 0 ] ], na = 20;   // [ how far out from the middle, how high the surface stands there ]
		for (const sd of [ 1, -1 ]) {
			const b = pos.length / 3;
			pos.push(0, 0, sd * 0.05);
			for (const [ r, h ] of rings) {
				for (let j = 0; j < na; j++) {
					const a = j / na * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), lobe = clamp(-sn, 0, 1);
					const out = 0.09 + 0.1 * (1 - c) / 2;   // the back edge stands further off the head than the front
					pos.push(0.29 * r * c * (1 + 0.24 * sn), 0.5 * r * sn, sd * out * h * (1 - 0.45 * lobe * (h > 0.9 ? 1 : 0)));
				}
			}
			const tri = (p, q, r) => (sd > 0 ? idx.push(b + p, b + q, b + r) : idx.push(b + p, b + r, b + q));
			for (let j = 0; j < na; j++) { tri(0, 1 + j, 1 + (j + 1) % na); }
			for (let k = 0; k < rings.length - 1; k++) {
				for (let j = 0; j < na; j++) { const p = 1 + k * na + j, q = 1 + k * na + (j + 1) % na; tri(p, p + na, q); tri(q, p + na, q + na); }
			}
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
		g.rotateZ(0.18); g.computeVertexNormals();
		return weldNormals3D(g);
	}
	// Where the nose meets the brow: each man's nose is scaled from here, so it never leaves the face.
	const NOSE_ROOT3 = headPoint3(Math.sqrt(1 - 0.24 * 0.24), 0.24, 0);
	// The nose: a ridge lofted down the middle of the face from between the eyes to the tip, widening into
	// the wings over the nostrils, set into the face so only its front stands out.
	function noseGeo3 () {
		const surf = y => { const dy = (y - HEAD_C3[1]) / HEAD_R3[1]; return headPoint3(Math.sqrt(Math.max(0, 1 - dy * dy)), dy, 0)[0]; };
		const ring = (dy, w, df) => { const y = HEAD_C3[1] + dy * HEAD_R3[1], sx = surf(y); return [ y, w, df, 0.25, sx - 0.25 ]; };
		// (Sixteen sides and a rounded tip with the underside tucked back in: at ten sides, ending on a flat ring, the
		// close-up camera saw a block with a hard edge under it.)
		const g = loft3D([ ring(0.23, 0.11, 0.18), ring(0.14, 0.13, 0.24), ring(0.03, 0.15, 0.33), ring(-0.09, 0.18, 0.44), ring(-0.17, 0.24, 0.54), ring(-0.225, 0.31, 0.59), ring(-0.27, 0.36, 0.56), ring(-0.305, 0.34, 0.45), ring(-0.333, 0.26, 0.3), ring(-0.352, 0.15, 0.14), ring(-0.36, 0.07, 0.04) ], 20, 1.8)   /* (a rounder ball at the tip and slimmer wings: the last shape read as a wedge close up) */   /* a narrow bridge swelling to the ball of the nose and the wings; it was a broad wedge the length of the face */;
		return g;
	}
	// What the 3D pass works out from a look (head shape, shade of skin, haircut, brow colour, face cell) and the
	// finer-body switch, kept beside the look and not on it: the look itself stays only what his name fixes, the same
	// whichever camera drew him last or whether he last had his shirt over his head.
	const LOOK3 = new WeakMap();
	function look3 (lk) { let c = LOOK3.get(lk); if (!c) { c = {}; LOOK3.set(lk, c); } return c; }
	// Hair styles drawn by the hair shader on a copy of the skull surface: [ thickness over the top, at the
	// sides, over the brow (a fringe or a quiff), curl, hairline lift (a receding line) ]. Thickness tapers
	// to nothing at the hairline, where the hair dips under the skin, so there is never a helmet's edge.
	const HAIR_STYLES3 = { short: [ 0.2, 0.12, 0.16, 0, 0 ], crop: [ 0.42, 0.08, 0.42, 0, 0 ], curly: [ 0.42, 0.26, 0.3, 1, 0 ], afro: [ 0.95, 0.75, 0.7, 1, -0.04 ], long: [ 0.26, 0.24, 0.2, 0, 0 ], tied: [ 0.16, 0.12, 0.1, 0, 0 ], buzz: [ 0.05, 0.04, 0.04, 0, 0.02 ], shaved: [ -1, -1, -1, 0, 0.03 ] };   // shaved: no hair at all, only the shadow of it on the scalp (the hair shader reads the -1)
	const HAIR_IDS3 = Object.keys(HAIR_STYLES3);
	// Within each style, a cut of his own, fixed by his look: [ top, sides, brow, curl, hairline ] in place of the style's.
	// A curl below zero is no curl but hair swept to one side by that much (to his left; 2 lower still, to his right).
	// short: as it is, a quiff, swept to the side, a receding line; crop: a flat top, a high fade; curly: tighter, a
	// curly top over faded sides; long: fuller; buzz: receding; afro: smaller or bigger.
	const HAIR_CUTS3 = {
		short: [ null, [ 0.26, 0.1, 0.4, 0, 0 ], [ 0.22, 0.1, 0.24, -1, 0 ], [ 0.17, 0.11, 0.06, 0, 0.09 ], [ 0.34, 0.03, 0.36, 0.45, 0 ] ],   // (last: a textured top over a skin fade)
		crop: [ null, [ 0.5, 0.05, 0.46, 0, 0 ], [ 0.4, 0.02, 0.36, 0, 0 ], [ 0.3, 0.04, 0.12, 0.35, 0.05 ] ],   // (last: short and tousled, the line set back)
		curly: [ null, [ 0.3, 0.16, 0.22, 1, 0 ], [ 0.48, 0.05, 0.34, 1, 0 ], [ 0.62, 0.03, 0.46, 1, 0 ] ],   // (last: a high top, the sides faded)
		long: [ null, [ 0.32, 0.3, 0.16, -0.8, 0 ], [ 0.36, 0.34, 0.3, 0.4, 0 ] ],   // (last: long and wavy)
		buzz: [ null, [ 0.05, 0.04, 0.02, 0, 0.1 ] ],
		afro: [ null, [ 0.8, 0.62, 0.58, 1, -0.03 ], [ 1.08, 0.86, 0.78, 1, -0.05 ] ]
	};
	function hairCut3 (style, lk) {
		const cuts = HAIR_CUTS3[style];
		if (!cuts) { return HAIR_STYLES3[style]; }
		const L3 = look3(lk);
		if (L3.cut === undefined || L3.cutS !== style) { const h = hashStr(`${lk.skin}|${lk.hair}|${lk.face}|${lk.name || ""}cut`); L3.cutS = style; L3.cut = h % cuts.length; L3.cutSide = (h >>> 8) & 1 ? 1 : -1; }
		const c = cuts[L3.cut];
		if (!c) { return HAIR_STYLES3[style]; }
		return c[3] < 0 ? [ c[0], c[1], c[2], L3.cutSide > 0 ? c[3] - 2 : c[3], c[4] ] : c;   // (to the right: 2 below the sweep)
	}
	// Painted face detail by distance: the pale parts (whites of the eyes, teeth) go by 190 units; the dark
	// marks (brows, the shade of the eye sockets, the mouth, facial hair) grow bolder from the first pair of
	// distances to the second, so the mipmapped face still reads as brows over eyes and a mouth at the
	// celebration and broadcast cameras, and only fade out between the last pair (beyond the gantry camera).
	const FACE_FADE3 = [ 150, 450, 1750, 2300 ], FACE_BOLD3 = 1.8, FACE_PALE3 = [ 70, 190 ];
	// Close-up light on skin and hair, after three.js's Lambert lighting: the flat ambient fill eases off on
	// surfaces facing down (under the brow, nose and chin), a warm band where the key light turns to shadow,
	// a rim of floodlight on the edge turned to the light, and a faint sheen. All of it fades out by
	// distance, so the broadcast camera sees the figures as before. k: [ fill, warmth, rim, sheen ].
	const SKIN_LIGHT3 = [ 0.3, 1, 1, 1 ],   /* the face: less of the fill taken off underneath, or the cheeks and under the nose go dark (and see faceFill3D) */ HAIR_LIGHT3 = [ 0.6, 0, 0.45, 0.35 ], BODY_LIGHT3 = [ 1, 0, 0.8, 0 ], SHIRT_LIGHT3 = [ 1, 0, 0.9, 0.7 ];   // the shirt: a soft fabric sheen
	// The neck, in the neck joint's frame (25.2 up from the ground): [ height, half width, depth in front, depth
	// behind, how far forward its middle is ]. A round column a little narrower than the jaw, leaning forward as a neck
	// does; its foot (the first ring) is small and sits inside the body, and the ring above it is
	// there to keep the column upright down to where it shows (or its foot shaded dark, as a surface facing down). The body's own neck is drawn in round it
	// (slimNeck3D) and stops in a clean ring part of the way up, so there is no rim round the neck and no step at its foot.
	const NECK_SLIM3 = [ 0.9, 0.94 ];   // the neck a little slimmer than first drawn (side to side, front to back): it was nearly as wide as the jaw
	const NECK3 = [ [ 0.45, 0.6, 0.5, 0.62, -0.3 ], [ 0.72, 0.98, 0.8, 0.92, -0.26 ], [ 0.9, 0.98, 0.8, 0.92, -0.22 ], [ 1.15, 0.97, 0.81, 0.91, -0.16 ], [ 1.3, 0.97, 0.81, 0.91, -0.12 ], [ 1.7, 0.95, 0.8, 0.89, -0.02 ], [ 2.1, 0.95, 0.8, 0.89, 0.06 ], [ 2.5, 0.94, 0.79, 0.87, 0.1 ], [ 2.9, 0.85, 0.7, 0.8, 0.12 ] ].map(r => [ r[0], r[1] * NECK_SLIM3[0], r[2] * NECK_SLIM3[1], r[3] * NECK_SLIM3[1], r[4] ]);
	// The body's own neck (a thick open tube with a ragged rim) drawn in to hug that column: not at all at the
	// collar, fully from NECK_CUT3 up, where the body stops in a clean ring (collarLine3D cuts it there, per pixel)
	// and the column carries on alone. The ring is lower at the throat than at the nape, as the shoulders are.
	const NECK_CUT3 = [ 25.7, 26.05, 26.12, 0.25, 0.6 ];   // drawn in from, fully by, cut at (heights at the throat); how much higher per unit further back, from this far forward
	const NECK_LEAN3 = (NECK3[4][4] - NECK3[2][4]) / (NECK3[4][0] - NECK3[2][0]);   // how far forward the column goes per unit up, where the body's ring meets it
	// The shorts as modelled were riding breeches: each leg twice the width of the thigh in it and 51 cm across the
	// hips, so their flat sides stood out past the body and caught the light. Drawn in toward the thigh's own line
	// (SHORTS_FIT3: its centre out to the side and forward; how much is left of the width at the hem, at the hip and
	// at the waist, where nothing moves), the inside of the leg only below the crotch so the two legs stay joined.
	const SHORTS_FIT3 = [ 2.47, -0.1, 0.74, 0.62 ];
	function slimShorts3D (pos, reg) {
		const [ zc, xc, fHem, fHip ] = SHORTS_FIT3, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		for (let v = 0; v < reg.length; v++) {
			if (reg[v] !== 2 && !(reg[v] === 1 && pos[v * 3 + 1] < 16.9)) { continue; }   // (and the foot of the shirt with them)
			if (reg[v] === 2 && pos[v * 3 + 1] > SHIRT_HEM3) { reg[v] = 1; }   // the shirt hangs to a level hem over the top of the shorts
			const y = pos[v * 3 + 1], z = pos[v * 3 + 2], az = Math.abs(z), sg = z < 0 ? -1 : 1;
			const f = y < 14.5 ? fHem + (fHip - fHem) * sm(10.5, 14.5, y) : fHip + (1 - fHip) * sm(15.6, 16.9, y);
			const fin = fHem + (1 - fHem) * sm(11.2, 12.4, y);   // the inside of the leg, and front to back: only round the thigh
			pos[v * 3 + 2] = sg * (zc + (az - zc) * (az > zc ? f : fin));
			pos[v * 3] = xc + (pos[v * 3] - xc) * (fHem + (1 - fHem) * sm(10.8, 13.2, y));
		}
	}
	// The shoulders as modelled were 53 cm from joint to joint (a footballer's are under 40), which with the arms
	// made him as broad as a man in shoulder pads. SHOULDER3: how far out each shoulder joint sits now (4.35 as
	// modelled). The body is drawn in to match, in a copy: the arms moved in whole, the chest and back squeezed
	// toward that from the middle out (nothing at the breastbone, nor the neck), fading to nothing at the waist.
	// The points as modelled are kept too (aRest): every line and pattern on the kit is placed by them.
	const SHOULDER3 = 3.85;
	function narrowShoulders3D (pos) {
		const out = pos.slice(), d = 4.35 - SHOULDER3, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		for (let v = 0; v < out.length / 3; v++) {
			const y = pos[v * 3 + 1], z = pos[v * 3 + 2], az = Math.abs(z);
			if (y < 7 && az < 5) {   // the calf in its sock, a tenth slimmer about its own middle (it was 15 cm deep before the shin pad)
				const f = 1 - 0.1 * sm(1.6, 3.2, y) * (1 - sm(5.6, 7.0, y)), sg = Math.sign(z);
				out[v * 3] = -0.72 + (pos[v * 3] + 0.72) * f; out[v * 3 + 2] = sg * (2.6 + (az - 2.6) * f);
			}
			if (y < 17) { continue; }
			const neck = sm(24.3, 24.9, y) * (1 - sm(2.3, 3.3, az));
			out[v * 3 + 2] = z - Math.sign(z) * d * sm(17, 21, y) * sm(1.5, 4.35, az) * (1 - neck);
			// The sleeve over the shoulder stood 2.85 deep against an arm of 2.0 below it (four tenths more): from behind
			// the shoulders were balloons. Drawn in about the arm's own line (as modelled, it runs out along z) by up to a
			// fifth at its fullest, easing off to nothing at the armpit and down the upper arm, so nothing steps.
			if (y > 21.3 && az > 3.6 && az < 8.5) {
				const t = sm(4, 7, az), cx = -0.6 + 0.5 * t, cy = 24.3 - 0.35 * t, dx = pos[v * 3] - cx, dy = y - cy, r = Math.hypot(dx, dy);
				const w = sm(3.7, 4.7, az) * (1 - 0.6 * sm(5.8, 7.0, az)) * (1 - sm(7.0, 8.5, az)) * (1 - sm(1.9, 2.4, r));   // (never the chest or back beside it)
				const f = 1 - 0.3 * w;   // (a fifth before: still a puffed sleeve beside the slimmer modern shirt)
				out[v * 3] = cx + dx * f; out[v * 3 + 1] = cy + dy * f;
			}
			// The top of the shoulder rose from the neck out to the arm (24.96 at 2.5 out, 25.84 at 4) where a man's falls
			// away, and with the arm down its outer corner stood up over each shoulder like a pad: most of what stands
			// above a line falling from the foot of the neck to the top of the arm is taken off, so the shoulder slopes
			// down into the arm.
			if (az > 1.9 && az < 7.6 && y > 23.4) {
				const line = Math.max(25.35 - 0.38 * (az - 2), 24.95), over = out[v * 3 + 1] - line, w = sm(1.9, 2.7, az) * (1 - sm(6.0, 7.6, az)) * (1 - neck);   // (level with the top of the arm from 3 out)
				if (over > 0) { out[v * 3 + 1] -= over * 0.6 * w; }
			}
		}
		return out;
	}

	// The boots as modelled were bare feet painted in the boot's colour: five toes, splayed, with gaps between them,
	// plain to see from the touchline camera and the celebration camera. The front of the foot is re-made as a boot,
	// once at load: each point of it is put on a smooth section of the same height and width (a flat sole, a rounded
	// upper; BOOT3: the inner edge, the outer edge at the instep, the arch, the ball of the foot and toward the toe,
	// the upper's height at the same places), closing to a rounded toe a little to the inside of the middle, the sole curving up under it.
	// The heel and the ankle stay as they are; the change fades in across the arch, so nothing steps.
	const BOOT3 = { x0: 0.6, x1: 1.2, inner: 1.98, outer: [ 3.23, 3.27, 3.45, 3.3 ], top: [ 1.0, 0.86, 0.68, 0.54 ], sole: -0.24, capAt: 2.35, tip: 3.62, tipZ: 2.45 };
	function bootFit3D (pos, nor, reg) {
		const B = BOOT3, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		// the foot as modelled, slice by slice along its length (both feet alike, measured on the right one)
		const W = 0.25, X0 = -1.5, NS = 22, S = Array.from({ length: NS }, () => [ Infinity, -Infinity, Infinity, -Infinity ]);
		for (let v = 0; v < reg.length; v++) {
			if (reg[v] !== 4 || pos[v * 3 + 2] <= 0) { continue; }
			const k = clamp(Math.floor((pos[v * 3] - X0) / W), 0, NS - 1), y = pos[v * 3 + 1], z = pos[v * 3 + 2], s = S[k];
			s[0] = Math.min(s[0], y); s[1] = Math.max(s[1], y); s[2] = Math.min(s[2], z); s[3] = Math.max(s[3], z);
		}
		for (let k = 0; k < NS; k++) { if (!Number.isFinite(S[k][0])) { S[k] = (S[k - 1] || [ -0.2, 0.2, 2.2, 3.2 ]).slice(); } }
		const at = x => { const f = clamp((x - X0) / W - 0.5, 0, NS - 1), k = Math.min(NS - 2, Math.floor(f)), t = f - k; return S[k].map((a, i) => a + (S[k + 1][i] - a) * t); };
		const lin = (x, xs, ys) => { if (x <= xs[0]) { return ys[0]; } for (let i = 1; i < xs.length; i++) { if (x <= xs[i]) { return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]); } } return ys[ys.length - 1]; };
		const XS = [ 0.55, 0.9, 1.8, B.capAt ];
		for (let v = 0; v < reg.length; v++) {
			const x = pos[v * 3];
			if (reg[v] !== 4 || x < B.x0) { continue; }
			const y = pos[v * 3 + 1], z = pos[v * 3 + 2], az = Math.abs(z), sg = z < 0 ? -1 : 1, o = at(x);
			const cy0 = (o[0] + o[1]) / 2, hy0 = Math.max(0.05, (o[1] - o[0]) / 2), cz0 = (o[2] + o[3]) / 2, hz0 = Math.max(0.05, (o[3] - o[2]) / 2);
			const th = Math.atan2((y - cy0) / hy0, (az - cz0) / hz0), cu = Math.cos(th), su = Math.sin(th);
			// the boot's section here: a flat sole and a rounded upper, closing to the toe past capAt
			const out = lin(x, XS, B.outer), top = lin(x, XS, B.top), cap = clamp((x - B.capAt) / (B.tip - B.capAt), 0, 0.999), s = Math.sqrt(1 - cap * cap);
			const czN = (B.inner + out) / 2 + (B.tipZ - (B.inner + out) / 2) * sm(0, 1, cap), hzN = (out - B.inner) / 2, cyN = (top + B.sole) / 2, hyN = (top - B.sole) / 2;
			const n = su < 0 ? 4 : 2.3, pu = Math.sign(cu) * Math.pow(Math.abs(cu), 2 / n), pv = Math.sign(su) * Math.pow(Math.abs(su), 2 / n);
			const zN = czN + hzN * s * pu, yN = cyN + hyN * s * pv, w = sm(B.x0, B.x1, x);
			pos[v * 3 + 1] = y + (yN - y) * w; pos[v * 3 + 2] = sg * (az + (zN - az) * w);
			// and it faces as that smooth shape does (the toes' own facing went with them)
			const gu = Math.sign(pu) * Math.pow(Math.abs(pu), n - 1) / hzN, gv = Math.sign(pv) * Math.pow(Math.abs(pv), n - 1) / hyN, gx = s < 1 ? cap / (B.tip - B.capAt) / Math.max(s, 0.2) * Math.pow(s, n - 1) : 0;
			const gl = Math.hypot(gu, gv, gx) || 1, nx = nor[v * 3] + (gx / gl - nor[v * 3]) * w, ny = nor[v * 3 + 1] + (gv / gl - nor[v * 3 + 1]) * w, nz = nor[v * 3 + 2] + (sg * gu / gl - nor[v * 3 + 2]) * w, nl = Math.hypot(nx, ny, nz) || 1;
			nor[v * 3] = nx / nl; nor[v * 3 + 1] = ny / nl; nor[v * 3 + 2] = nz / nl;
		}
	}
	function slimNeck3D (pos, nor) {
		const R = NECK3, OUT = 1.04, N = NECK_CUT3;
		for (let v = 0; v < pos.length; v += 3) {
			const y = pos[v + 1] - 25.2, k0 = clamp((pos[v + 1] + N[3] * (pos[v] - N[4]) - N[0]) / (N[1] - N[0]), 0, 1);
			if (k0 <= 0 || Math.hypot(pos[v], pos[v + 2]) > 2.4) { continue; }
			let i = 1; while (i < R.length - 2 && y > R[i + 1][0]) { i++; }
			const a = R[i], b = R[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), m = k => a[k] + (b[k] - a[k]) * t;
			const ox = m(4), dx = pos[v] - ox, dz = pos[v + 2], q = Math.hypot(dx / (dx >= 0 ? m(2) : m(3)), dz / m(1));
			// (a point that lies inside the column, as in the groove down the nape, is brought out sooner, or the column showed through there)
			// (just outside the column low down, so its foot never shows through; at the ring just inside it, so the body's
			// edge tucks under the column: left standing 4% proud, the edge showed as a thin line round the neck)
			const k1 = q < OUT ? clamp(k0 * 3.3, 0, 1) : k0, k = k1 * k1 * (3 - 2 * k1), s = 1 + ((OUT - 0.055 * k * k) / Math.max(q, 0.05) - 1) * k;
			pos[v] = ox + dx * s; pos[v + 2] = dz * s;
			// and its surface faces as the column's does there, so the light runs on across the ring
			const d = dx >= 0 ? m(2) : m(3), w = m(1), ex = dx / (d * d), ez = dz / (w * w), el = Math.hypot(ex, ez) || 1;
			const nx = nor[v] + (ex / el - nor[v]) * k, ny = nor[v + 1] * (1 - k), nz = nor[v + 2] + (ez / el - nor[v + 2]) * k, nl = Math.hypot(nx, ny, nz) || 1;
			nor[v] = nx / nl; nor[v + 1] = ny / nl; nor[v + 2] = nz / nl;
		}
	}
	// The collar: the line between the skin of the neck and the shirt, decided for each pixel from where it lies on
	// the body at rest (a ring round the foot of the neck, a little lower in front). Painted by point (paintBody3D
	// as it was), the line followed the edges of the mesh and was ragged. NECK_ZONE3: the points it covers.
	const NECK_ZONE3 = (x, y, z) => y > 25 && Math.hypot(x + 0.3, z) < 2.6;
	function collarLine3D (sh) {
		const NB = NECK3[3];   // the column's section where the body's ring meets it
		sh.vertexShader = sh.vertexShader
			.replace("#include <common>", "#include <common>\nattribute vec3 aSkinC; attribute vec3 aRest; varying vec3 vSkinC; varying vec3 vCp; varying vec3 vCup; varying vec3 vCfw;")
			.replace("#include <begin_vertex>", `#include <begin_vertex>
				vSkinC = aSkinC; vCp = aRest;
				#ifdef USE_SKINNING
				vCup = normalMatrix * (skinMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; vCfw = normalMatrix * (skinMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz;   // up the neck and out of the throat, as the camera sees them
				#else
				vCup = normalMatrix * vec3(0.0, 1.0, 0.0); vCfw = normalMatrix * vec3(1.0, 0.0, 0.0);
				#endif`);
		sh.fragmentShader = sh.fragmentShader
			.replace("#include <common>", "#include <common>\nvarying vec3 vSkinC; varying vec3 vCp; varying vec3 vCup; varying vec3 vCfw; float ffNeck = -1.0;")
			// Up to the ring where the body stops, its skin turns to face exactly as the column's does there, for each
			// pixel: straight out from the column's own middle and round its own section, and tipped as the column is
			// (it leans forward as it rises, so its front faces a little down and its back a little up). The mesh is too
			// coarse to carry that turn (slimNeck3D gives it to the points only), and the lamps are high: the shoulder's
			// slope, facing up, met the column in a crease, lit on one side and dark on the other.
			.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
				if (ffNeck > 0.0) {
					vec3 cUp = normalize(vCup), cFw = normalize(vCfw - cUp * dot(vCfw, cUp)), cRt = cross(cFw, cUp);
					float cdx = vCp.x - (${NB[4].toFixed(3)} + ${NECK_LEAN3.toFixed(3)} * (vCp.y - ${(25.2 + NB[0]).toFixed(3)})), cd = cdx >= 0.0 ? ${NB[2].toFixed(3)} : ${NB[3].toFixed(3)};
					vec2 ce = normalize(vec2(cdx / (cd * cd), vCp.z / ${(NB[1] * NB[1]).toFixed(4)}));
					vec3 cOut = normalize(cFw * ce.x + cRt * ce.y - cUp * ${NECK_LEAN3.toFixed(3)} * ce.x);
					normal = normalize(mix(normal, cOut, ffNeck * smoothstep(${(NECK_CUT3[0] - 0.05).toFixed(2)}, ${(NECK_CUT3[2] - 0.04).toFixed(2)}, vCp.y + ${NECK_CUT3[3]} * (vCp.x - ${NECK_CUT3[4]}))));
				}`)
			.replace("#include <color_fragment>", `#include <color_fragment>
				float cy = vCp.y - (25.6 - 0.1 * vCp.x), cw = max(fwidth(cy), 0.0001);   // (fwidth out here: inside the if it is undefined along the zone's edge, and drew a dotted line across the chest)
				if (vCp.y > 25.0 && length(vCp.xz + vec2(0.3, 0.0)) < 2.6) {
					if (vCp.y + ${NECK_CUT3[3]} * (vCp.x - ${NECK_CUT3[4]}) > ${NECK_CUT3[2]}) { discard; }   // the neck's own column from here up
					ffNeck = smoothstep(-0.7, 0.7, cy / cw);   // 1 skin, 0 collar; one pixel soft
					diffuseColor.rgb = mix(diffuseColor.rgb, vSkinC, ffNeck);
				}
				// (the neck's column takes no shadows, so nor does this skin: the head's shadow stopped at the join)
				bool ffShade = receiveShadow && ffNeck < 0.5;
				#define receiveShadow ffShade`)
			// and that skin takes the light as the neck's column above it does: none of the sky's fill that only the
			// body has, and no gloss, or it is a paler, greyer band under the column
			.replace("#include <lights_fragment_end>", `
				#if defined( STANDARD ) && defined( RE_IndirectSpecular )
				iblIrradiance *= 1.0 - max(ffNeck, 0.0) * ffNight; radiance *= 1.0 - max(ffNeck, 0.0);
				#endif
				#include <lights_fragment_end>`)
			.replace("#include <aomap_fragment>", `#include <aomap_fragment>
				#ifdef STANDARD
				reflectedLight.directSpecular *= 1.0 - max(ffNeck, 0.0); reflectedLight.indirectSpecular *= 1.0 - max(ffNeck, 0.0);
				#endif`);
	}
	// Dark skin under the floodlights: lifted (up to half as light again in the picture's own numbers, every channel
	// alike, so it stays the same brown), or the face is a near-black shape with eyes. By day half as much (up to a
	// quarter), or the darkest tone was nearly black in the sun too. Lighter skin as it is.
	const SKIN_LIT3 = [ new Map(), new Map() ];
	function skinLit3D (hex, night) {
		const M = SKIN_LIT3[night ? 1 : 0];
		let o = M.get(hex);
		if (!o) {
			const q = [ 1, 3, 5 ].map(k => parseInt(hex.slice(k, k + 2), 16)), L = (0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2]) / 255, f = 1 + (night ? 0.5 : 0.25) * clamp((0.42 - L) / 0.2, 0, 1);
			o = f === 1 ? hex : "#" + q.map(x => Math.min(255, Math.round(x * f)).toString(16).padStart(2, "0")).join("");
			M.set(hex, o);
		}
		return o;
	}
	// k: how much of each part of the skin and cloth light this material takes (the fill taken off underneath, the
	// warm wrap of light through skin, the edge light, the sheen). nk (the body only): a GLSL float, 0 to 1, for how
	// far this pixel is the skin of the neck: there it takes the light exactly as the neck's column (SKIN_LIGHT3)
	// does, so the two are one surface with no change of shine or shade where they meet.
	// The face close up at night: the hemisphere light's ground colour is the dark green of the grass, and the floodlights
	// come from above, so the chin, the skin under the nose and the side of the face turned from the key light were lit
	// mostly green-dark and read as a brown patch, like dirt. Close in, those parts are given a floor of light: the sky
	// colour and a fifth of the floodlights, as the light bouncing about a lit stadium would, fading out by 300 units.
	function faceFill3D (fs) {
		return fs.replace("#include <common>", "#include <common>\nuniform float ffFace;").replace("vec3 outgoingLight =", `if (ffFace > 0.5) {   // (Medium and High only: Light keeps its cost)
				float fFl = 1.0 - smoothstep(70.0, 300.0, length(vViewPosition));
				vec3 fRef = ambientLightColor;
				#if NUM_HEMI_LIGHTS > 0
				for (int i = 0; i < NUM_HEMI_LIGHTS; i++) { fRef += 0.5 * hemisphereLights[i].skyColor; }
				#endif
				#if NUM_DIR_LIGHTS > 0
				for (int i = 0; i < NUM_DIR_LIGHTS; i++) { fRef += 0.2 * directionalLights[i].color; }
				#endif
				vec3 fFloor = fRef * BRDF_Lambert(diffuseColor.rgb), fNow = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
				reflectedLight.indirectDiffuse += max(fFloor - fNow, vec3(0.0)) * 0.8 * fFl;
			}
			vec3 outgoingLight =`);
	}
	function skinLight3D (fs, k, nk) {
		const f = i => (nk ? `mix(${k[i].toFixed(3)}, ${SKIN_LIGHT3[i].toFixed(3)}, sNk)` : k[i].toFixed(3)), skin = k[1] > 0 || !!nk;
		// (skin: ffSkinNight, 1 under the floodlights, bound by the material: FF_SHADE3.ffNight)
		if (skin) { fs = fs.replace("#include <common>", "#include <common>\nuniform float ffSkinNight;"); }
		return fs.replace("#include <aomap_fragment>", `#include <aomap_fragment>
			{
				float sNk = ${nk || "0.0"}, sK0 = ${f(0)}, sK1 = ${f(1)}, sK2 = ${f(2)}, sK3 = ${f(3)};
				vec3 sN = normalize(normal), sV = normalize(vViewPosition);
				float sNear = 1.0 - smoothstep(160.0, 560.0, length(vViewPosition));
				// The match camera sits 1100 to 1800 away: the floodlit edge light and the sheen carry out to there
				// (sFar), so the players stand out on the TV picture, not only in close-ups.
				float sFar = 1.0 - smoothstep(1900.0, 2800.0, length(vViewPosition));
				float sUp = dot(sN, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
				reflectedLight.indirectDiffuse *= 1.0 - 0.16 * sK0 * sNear - 0.3 * sK0 * sNear * (1.0 - smoothstep(-0.7, 0.5, sUp));
				reflectedLight.directDiffuse *= 1.0 + 0.3 * sK0 * sNear;   // the key light carries more of the shape
				reflectedLight.indirectDiffuse *= 1.0 - 0.18 * sK0 * (1.0 - sNear) * sFar * (1.0 - smoothstep(-0.7, 0.5, sUp));   // and further out, a gentler sky-above, grass-below
				vec3 sKey = vec3(0.0); float sSheen = 0.0;
				#if NUM_DIR_LIGHTS > 0
				for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
					vec3 L = directionalLights[i].direction; float nl = dot(sN, L);
					sKey += directionalLights[i].color * smoothstep(-0.3, 0.45, nl);
					sSheen += pow(max(dot(sN, normalize(L + sV)), 0.0), 22.0) * max(nl, 0.0) * dot(directionalLights[i].color, vec3(0.3, 0.59, 0.11));
					${skin ? `// Skin: the light wraps past the edge, warm (as through skin), so a face is round at the match camera too,
					// and a faint red where the light turns away. By day as it was. At night the floodlights come from several
					// sides (the lamps behind him too), and the edge of each one's light crosses the cheek and the jaw: there
					// the old wrap bent sharply (where the light ends and a quarter of the way in) and the red was a thin
					// band, so each read as a faint line down the cheek. At night the same warmth, everywhere smooth: the
					// edge of the light itself softened (no corner where it ends), the wrap and the red fading gently.
					float sWrapD = max(pow(max((nl + 0.5) / 1.5, 0.0), 2.0) - max(nl, 0.0), 0.0), sRedD = exp(-nl * nl / 0.06);
					float sSoft = nl > 0.25 ? 0.0 : nl < -0.25 ? 0.0 : (nl + 0.25) * (nl + 0.25) - max(nl, 0.0);   // a terminator rounded over a quarter either side
					float sWrapN = pow(max((nl + 0.5) / 1.5, 0.0), 2.0) * (1.0 - smoothstep(-0.1, 0.4, nl)), sRedN = 0.6 * exp(-nl * nl / 0.2);
					reflectedLight.directDiffuse += directionalLights[i].color * diffuseColor.rgb * vec3(0.045, 0.014, 0.0) * sK1 * mix(sRedD, sRedN, ffSkinNight) * sNear;
					reflectedLight.directDiffuse += directionalLights[i].color * RECIPROCAL_PI * diffuseColor.rgb * (vec3(0.8, 0.42, 0.28) * mix(sWrapD, sWrapN, ffSkinNight) * 0.5 + ffSkinNight * sSoft) * sK1 * max(sNear, 0.7 * sFar);` : `reflectedLight.directDiffuse += directionalLights[i].color * diffuseColor.rgb * vec3(0.045, 0.014, 0.0) * sK1 * exp(-nl * nl / 0.06) * sNear;`}
				}
				#endif
				float sRim = pow(1.0 - clamp(dot(sN, sV), 0.0, 1.0), 3.0);
				// (close up the edge light is a third of what the match camera gets, and takes the cloth's own colour: at full
				// strength and 40% white it turned the whole flat side of a pair of dark shorts pale grey)
				reflectedLight.directDiffuse += sKey * mix(diffuseColor.rgb, vec3(1.0), mix(0.4, 0.12, sNear)) * sRim * 0.26 * sK2 * mix(0.85 * sFar, ${skin && !nk ? "1.0" : "0.4"}, sNear);
				${skin ? `// skin shines a little (sweat under the lights), and dark skin shows it most: without that highlight on
				// the brow, the nose and the cheekbones, a dark face under floodlights was a flat near-black shape
				sSheen *= mix(1.0, 1.3 + 1.3 * (1.0 - smoothstep(0.03, 0.22, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)))), ${k[1] > 0 ? "1.0" : "sNk"});` : ""}
				reflectedLight.directDiffuse += vec3(1.0, 0.95, 0.88) * sSheen * 0.038 * sK3 * max(sNear, 0.6 * sFar);
			}`);
	}
	// The smooth limbs' sections (as loft3D), in the hip's or shoulder's frame. LEG_BEND3/ARM_BEND3: the
	// joint below it, and where the skin starts and finishes handing over to the lower bone. LEG_SOCK3: the sock top.
	const LIMB_LEG3 = [
		[ 0.9, 1.528, 1.528, 1.619 ], [ -0.6, 1.847, 1.961, 1.847 ], [ -2.6, 1.801, 2.098, 1.778 ], [ -4.6, 1.596, 1.892, 1.505 ], [ -6, 1.334, 1.528, 1.231 ],   // the thigh: the quads full in front, tapering to the knee
		[ -6.6, 1.149, 1.296, 1.076 ], [ -7, 1.097, 1.212, 1.045 ], [ -7.35, 1.087, 1.191, 1.045 ], [ -7.65, 1.066, 1.17, 1.045 ],   // the knee, the cap a little proud in front
		[ -7.95, 1.188, 1.21, 1.21 ], [ -8.3, 1.256, 1.345, 1.457 ], [ -8.6, 1.301, 1.457, 1.659 ], [ -9.9, 1.233, 1.502, 1.637 ], [ -11.1, 1.054, 1.39, 1.188 ],   // the sock over the calf and the shin pad
		[ -11.7, 0.798, 0.858, 0.838 ], [ -12.9, 0.698, 0.698, 0.718 ], [ -13.8, 0.678, 0.658, 0.698 ], [ -14.2, 0.449, 0.449, 0.449 ]
	];
	const LEG_BEND3 = [ -7.3, -6.4, -8.1 ], LEG_SOCK3 = -7.95;
	const LIMB_ARM3 = [
		[ 0.25, 0.87, 0.87, 0.87 ], [ -0.1, 1.299, 1.276, 1.299 ], [ -1.6, 1.334, 1.462, 1.392 ], [ -2.9, 1.276, 1.508, 1.322 ], [ -3.8, 1.16, 1.346, 1.23 ],
		[ -4.6, 0.95, 0.972, 1.015 ], [ -5.1, 0.864, 0.821, 0.929 ], [ -5.5, 0.799, 0.756, 0.886 ], [ -5.9, 0.842, 0.821, 0.929 ], [ -6.3, 0.95, 0.929, 0.972 ],   // the elbow, its point behind
		[ -6.9, 1.186, 1.14, 1.117 ], [ -8.2, 1.026, 0.935, 0.935 ], [ -9.6, 0.686, 0.541, 0.562 ], [ -10.4, 0.603, 0.478, 0.478 ], [ -10.75, 0.354, 0.312, 0.312 ]
	];
	const ARM_BEND3 = [ -5.6, -4.8, -6.3 ];
	function initFigures3D () {
		const T = THREE;
		const defs = {
			torso: () => loft3D(TORSO3, 24, TORSO_EX3),
			// A ribbed collar round the base of the neck, in the trim colour.
			collar: () => loft3D([ [ 9.2, 2.03, 1.66, 1.78 ], [ 9.55, 2.08, 1.7, 1.83 ], [ 10.05, 1.78, 1.52, 1.62 ], [ 10.25, 1.56, 1.34, 1.44 ] ], 12, 2.2),
			// The shorts: a waistband and seat on the hips, and a leg for each thigh (shortLeg) so they move with the stride.
			// The seat ends at the top of the thighs and closes up into the crotch, so the legs carry the shorts
			// below it (no box hanging between the legs); the hips are as wide as the legs' outsides, so no step.
			shorts: () => loft3D([ [ 1.6, 3.0, 2.0, 2.02 ], [ 1.75, 3.06, 2.06, 2.06 ], [ 0.6, 3.2, 2.06, 2.14 ], [ -0.5, 3.38, 2.04, 2.16 ], [ -1.25, 3.16, 1.92, 2.04 ], [ -1.75, 2.2, 1.46, 1.58 ], [ -2.0, 0.9, 0.8, 0.9 ] ], 22, 2.2),   // an athlete's hips, narrower than his shoulders
			shortLeg: () => loft3D([ [ 1.1, 1.582, 1.831, 1.898 ], [ 0.2, 1.921, 2.102, 2.057 ], [ -0.9, 1.989, 2.215, 2.057 ], [ -2.2, 1.989, 2.26, 2.011, 0.08 ], [ -3.05, 2.011, 2.283, 2.034, 0.12 ], [ -3.15, 1.876, 2.102, 1.876, 0.12 ], [ -3.2, 1.469, 1.605, 1.469, 0.12 ] ], 22, 2.1),   // shorts to mid-thigh, hanging loose and straight off the quads to a light flare at the hem
			neck: () => loft3D([ [ -0.8, 2.1, 1.5, 1.75 ], [ -0.2, 1.85, 1.42, 1.62 ], [ 0.5, 1.56, 1.32, 1.44, -0.05 ], [ 1.3, 1.42, 1.24, 1.32, 0.0 ], [ 2.0, 1.34, 1.16, 1.24, 0.08 ], [ 2.3, 0.8, 0.8, 0.8, 0.1 ] ], 18, 2),
			// With the modelled body on, its own neck carries the head; this slim one only fills the throat under the chin.
			// (The body's own neck is a short tube, open at the top, its rim sloping from low at the throat to high at the
			// nape and standing up as spikes either side of the old narrow throat. This is a round column just wider than
			// that rim: it starts inside the tube and carries its line on up into the skull, so the neck is one smooth shape.)
			// (low down, where the body still hides it behind, the column is shallower at the back: with his head back, its
			// foot came out through the nape as a square tab)
			// (where it shows, from the second ring up (the body tucks in under it just above that ring), each point faces straight out from the column's own section,
			// tipped only as the column leans: worked out from the rings as loft3D leaves them, the shallow back low down
			// and the small foot turned the faces above them downward, and under high lamps that was a dark band over the
			// body's ring. collarLine3D gives the body's skin the same facing where the two meet.)
			throat: () => {
				const R = NECK3.map(r => (r[0] < 1 ? [ r[0], r[1], r[2], r[3] * 0.65, r[4] ] : r)), g = loft3D(R, 24, 2), P = g.attributes.position, N = g.attributes.normal;
				for (let i = 0; i < R.length - 1; i++) {   // (the foot ring too: left as loft3D made it, facing down, it shaded the column's foot dark over the body's ring)
					const i0 = Math.max(0, i - 1), lean = (R[i + 1][4] - R[i0][4]) / (R[i + 1][0] - R[i0][0]), q = R[i];
					for (let j = 0; j < 24; j++) {
						const k = i * 24 + j, dx = P.getX(k) - q[4], d = dx >= 0 ? q[2] : q[3], ex = dx / (d * d), ez = P.getZ(k) / (q[1] * q[1]), el = Math.hypot(ex, ez) || 1, nx = ex / el, nz = ez / el, ny = -lean * nx, nl = Math.hypot(nx, ny, nz);
						N.setXYZ(k, nx / nl, ny / nl, nz / nl);
					}
				}
				return g;
			},
			head: () => sculpt3D(new T.SphereGeometry(1, 48, 36)),
		ear: () => earGeo3(),
		nose: () => noseGeo3(),
		tail: () => new T.SphereGeometry(1, 14, 10),
			hair: () => sculpt3D(new T.SphereGeometry(1, 48, 36)),   // the skull's own surface; the hair shader lifts it by style
			// Short sleeves over the shoulder (a rounded cap, the deltoid under it) ending in a cuff.
			sleeve: () => loft3D([ [ 0.5, 0.336, 0.336, 0.336 ], [ 0.42, 0.806, 0.829, 0.829 ], [ 0.24, 1.21, 1.232, 1.232 ], [ 0, 1.422, 1.445, 1.445 ], [ -0.5, 1.523, 1.546, 1.523 ], [ -1.9, 1.478, 1.523, 1.456 ], [ -2.35, 1.434, 1.478, 1.411 ], [ -2.4, 1.008, 1.008, 1.008 ] ], 20, 2.0),   // a fitted sleeve: the cap rounded and no higher than the shoulder line, so no pads or square corners
			// The captain's armband on the left upper arm, just below the sleeve.
			armband: () => loft3D([ [ -2.75, 1.322, 1.523, 1.344 ], [ -2.8, 1.378, 1.579, 1.4 ], [ -3.65, 1.299, 1.456, 1.31 ], [ -3.7, 1.232, 1.389, 1.232 ] ], 18, 2.0),
			cuff: () => loft3D([ [ -2.05, 1.49, 1.534, 1.467 ], [ -2.4, 1.49, 1.534, 1.467 ], [ -2.45, 1.098, 1.098, 1.098 ] ], 20, 2.0),
			// A flat hand with the fingers together and a thumb in front.
			// A relaxed hand, half closed: the palm with a wrist and knuckles, four fingers curled forward in
			// two bends (shorter at the little finger), and a thumb along the side of the index finger.
			hand: () => {
				const palm = loft3D([ [ 0.3, 0.4, 0.32, 0.32 ], [ -0.1, 0.48, 0.32, 0.33 ], [ -0.8, 0.56, 0.32, 0.3 ], [ -1.35, 0.58, 0.29, 0.26 ], [ -1.55, 0.52, 0.22, 0.2 ] ], 10, 2.4);
				const parts = [ palm ];
				// the four fingers held together and loosely curled, as a player's hand is when he runs: in two bends,
				// narrowing toward the tips
				const f1 = loft3D([ [ 0, 0.55, 0.17, 0.16 ], [ -0.3, 0.56, 0.17, 0.16 ], [ -0.62, 0.52, 0.16, 0.15 ], [ -0.72, 0.47, 0.13, 0.12 ] ], 16, 2.6);
				f1.rotateZ(-0.38); f1.translate(0, -1.45, 0.02);
				const f2 = loft3D([ [ 0, 0.5, 0.15, 0.14 ], [ -0.45, 0.46, 0.13, 0.12 ], [ -0.6, 0.38, 0.09, 0.08 ], [ -0.66, 0.22, 0.05, 0.05 ] ], 16, 2.4);
				f2.rotateZ(-0.95); f2.translate(-0.25, -2.07, 0.02);
				parts.push(f1, f2);
				const th = loft3D([ [ 0.1, 0.19, 0.2, 0.2 ], [ -0.35, 0.2, 0.22, 0.22 ], [ -0.85, 0.16, 0.18, 0.17 ], [ -0.98, 0.07, 0.08, 0.08 ] ], 8, 2);
				th.rotateZ(-0.35); th.rotateX(-0.35); th.translate(-0.18, -0.55, 0.46);
				parts.push(th);
				const g = merge3D(parts); g.scale(1.12, 1.12, 1.12); return g;   // a man's hand: about a tenth of his height
			},
			// One leg from the hip to the ankle: the thigh, the knee and the sock over the calf in one skin. Rings
			// are in the hip's frame (the knee 7.3 below it); the shader bends the lower part with the knee.
			leg: () => loft3D(LIMB_LEG3, 22, 2.05),
			// One arm from the shoulder to the wrist, bending at the elbow (5.6 below the shoulder).
			arm: () => loft3D(LIMB_ARM3, 20, 2.0),
			// A stripe in the trim colour round the top of the sock.
			band: () => loft3D([ [ -0.58, 1.287, 1.264, 1.322 ], [ -0.63, 1.322, 1.31, 1.369 ], [ -0.93, 1.357, 1.404, 1.521 ], [ -0.98, 1.31, 1.345, 1.462 ] ], 16, 2.1),   // a thin stripe just outside the sock's top, never a dark collar
			// The boot: lofted heel to toe (built along y, then laid along x with the sole underneath).
			boot: () => {
				const g = loft3D([ [ -1.3, 0.5, 0.46, 0.5, 0.22 ], [ -1.05, 0.76, 0.54, 1.0, 0.16 ], [ 0, 0.82, 0.52, 0.96, 0.18 ], [ 1.2, 0.86, 0.36, 0.56, 0.34 ], [ 2.4, 0.8, 0.28, 0.38, 0.42 ], [ 3.1, 0.62, 0.24, 0.26, 0.46 ], [ 3.5, 0.28, 0.2, 0.12, 0.5 ] ], 10, 2.3);
				g.rotateZ(-Math.PI / 2); return g;
			},
			// The sole plate and its studs, in a colour that stands out from the boot.
			sole: () => {
				const plate = loft3D([ [ -1.32, 0.48, 0.09, 0.09 ], [ -1.0, 0.72, 0.09, 0.09 ], [ 0, 0.76, 0.09, 0.09 ], [ 1.2, 0.84, 0.09, 0.09 ], [ 2.4, 0.78, 0.09, 0.09 ], [ 3.1, 0.6, 0.09, 0.09 ], [ 3.48, 0.26, 0.09, 0.09 ] ], 10, 3);
				plate.rotateZ(-Math.PI / 2); plate.translate(0, -0.75, 0);
				const list = [ plate ];
				for (const [ sx, sz ] of [ [ -0.75, -0.42 ], [ -0.75, 0.42 ], [ 1.0, -0.5 ], [ 1.0, 0.5 ], [ 2.1, -0.46 ], [ 2.1, 0.46 ], [ 2.9, 0 ] ]) {
					const c = new T.CylinderGeometry(0.17, 0.13, 0.32, 5); c.translate(sx, -0.98, sz); list.push(c);
				}
				return merge3D(list);
			}
		};
		// The rest of him (arms, legs, kit) takes the same close-up shaping as the head, without the skin's
		// warmth and sheen, so a face never looks lit differently from the arm beside it.
		const plain = new T.MeshLambertMaterial({ color: 0xffffff });
		plain.onBeforeCompile = sh => { sh.fragmentShader = skinLight3D(sh.fragmentShader, BODY_LIGHT3); };
		plain.customProgramCacheKey = () => "ff-body";
		// The shirt: the kit's pattern (stripes, hoops, halves, a sash) drawn in its second colour.
		const shirtMat = new T.MeshLambertMaterial({ color: 0xffffff });
		shirtMat.onBeforeCompile = sh => {
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute float aPat; attribute vec3 aCol2; varying float vPat; varying vec3 vCol2; varying vec3 vKp;")
				.replace("#include <begin_vertex>", "#include <begin_vertex>\nvPat = aPat; vCol2 = aCol2; vKp = position;");
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", "#include <common>\nvarying float vPat; varying vec3 vCol2; varying vec3 vKp;")
				.replace("#include <color_fragment>", `#include <color_fragment>
					float km = 0.0;
					if (vPat > 0.5 && vPat < 1.5) { km = step(0.0, sin(atan(vKp.z, vKp.x) * 5.0)); }
					else if (vPat > 1.5 && vPat < 2.5) { km = step(0.0, sin(vKp.y * 1.7)); }
					else if (vPat > 2.5 && vPat < 3.5) { km = step(0.0, vKp.z); }
					else if (vPat > 3.5 && vPat < 4.5) { km = 1.0 - step(1.5, abs(vKp.y - 4.7 + vKp.z * 0.95)); }
					else if (vPat > 4.5) { km = max(smoothstep(2.6, 2.8, abs(vKp.z)) * step(vKp.y, 8.3), smoothstep(8.3, 8.5, vKp.y)); }   // the keeper's shirt: side panels and a shoulder yoke
					diffuseColor.rgb = mix(diffuseColor.rgb, vCol2, km);
					diffuseColor.rgb *= 1.0 + 0.08 * sin(vKp.y * 2.3 + sin(vKp.z * 1.7) * 1.3) * sin(vKp.z * 1.15 + vKp.y * 0.45);   // the cloth's creases
					diffuseColor.rgb *= 1.0 - 0.07 * smoothstep(2.0, 3.6, abs(vKp.z)) * smoothstep(3.0, 6.5, vKp.y) * (1.0 - smoothstep(6.5, 8.0, vKp.y)) * (0.5 + 0.5 * sin(vKp.y * 3.1 - abs(vKp.z) * 1.4));   // folds pulled from under the arms toward the waist
					diffuseColor.rgb *= 0.8 + 0.2 * smoothstep(-0.6, 6.8, vKp.y);   // cloth in shade toward the hem, under the chest`);
			sh.fragmentShader = skinLight3D(sh.fragmentShader, SHIRT_LIGHT3);
		};
		shirtMat.customProgramCacheKey = () => "ff-shirt";
		// Faces: an atlas of sixteen, each also open-mouthed, painted once (eyes, brows, a nose, a mouth,
		// facial hair on some), wrapped round the head sphere with the face at the front. Each figure picks its cell
		// with an instanced attribute; the painted parts are laid over the skin colour, the rest is skin.
		// (Not painted any larger: a 2048 by 4096 atlas made every Lambert program fail to validate in Chrome, and the
		// 3D view fell back to 2D.)
		// (2048 square is as far as it goes: see above.)
		const fc = document.createElement("canvas"); fc.width = fc.height = 256 * FACE_COLS3;
		const fg = fc.getContext && fc.getContext("2d");
		if (fg && fg.clip) {
			for (let v = 0; v < FACES3 * EXPR3; v++) {
				// the front half of the old cell (its middle 128 units), drawn twice the size; a few pixels at each side stay
				// clear, as the back of the head reads the cell's edge
				const x0 = (v % FACE_COLS3) * 256, y0 = Math.floor(v / FACE_COLS3) * 256;
				fg.save(); fg.beginPath(); fg.rect(x0 + 4, y0, 248, 256); fg.clip();
				fg.translate(x0 - 64 * FACE_PX3, y0); fg.scale(FACE_PX3, FACE_PX3);
				paintFace3D(fg, 0, 0, v % FACES3, Math.floor(v / FACES3));
				fg.restore();
				// and the paint thins out to nothing towards each side: cut off square there, the shade on the cheek ended
				// in a dark upright line in front of the ear
				fg.save(); fg.globalCompositeOperation = "destination-out";
				for (const sd of [ 0, 1 ]) {
					const gr = fg.createLinearGradient(x0 + (sd ? 256 : 0), 0, x0 + (sd ? 212 : 44), 0);
					gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.1, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
					fg.fillStyle = gr; fg.fillRect(x0 + (sd ? 212 : 0), y0, 44, 256);
				}
				fg.restore();
			}
		}
		const faceTex = tex3D(fc);
		faceTex.minFilter = T.LinearMipmapLinearFilter; faceTex.magFilter = T.LinearFilter; faceTex.generateMipmaps = true;   // mipmaps: at mid distance the eyes and brows blur to dark marks rather than flicker out
		const headMat = new T.MeshLambertMaterial({ color: 0xffffff, map: faceTex });
		headMat.onBeforeCompile = sh => {
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute float aFace; attribute float aJaw; attribute vec3 aDir; attribute vec3 aBrow; varying float vFaceD; varying float vFaceI; varying vec3 vFaceDir; varying vec3 vBrow; varying float vCellV;")
				.replace("#include <uv_vertex>", `#include <uv_vertex>\nvBrow = aBrow; vCellV = uv.y;\nvMapUv = (uv + vec2(mod(max(aFace, 0.0), ${FACE_COLS3}.0), ${FACE_COLS3 - 1}.0 - floor(max(aFace, 0.0) / ${FACE_COLS3}.0))) / ${FACE_COLS3}.0; vFaceI = aFace;`)
				.replace("#include <begin_vertex>", "#include <begin_vertex>\nvFaceDir = aDir;\ntransformed.z *= mix(1.0, aJaw, pow(clamp((2.25 - transformed.y) / 2.4, 0.0, 1.0), 2.0));")
				.replace("#include <project_vertex>", "#include <project_vertex>\nvFaceD = -mvPosition.z;");
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", "#include <common>\nvarying float vFaceD; varying float vFaceI; varying vec3 vFaceDir; varying vec3 vBrow; varying float vCellV;\nfloat ffSkinGrain (vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }")
				.replace("#include <map_fragment>", "")
				.replace("#include <color_fragment>", `#include <color_fragment>
				// subtle close-up skin micro-grain (fades out before broadcast distance so no shimmer) + soft hairline AO
				float fGrainFade = 1.0 - smoothstep(45.0, 140.0, vFaceD);
				diffuseColor.rgb *= 1.0 + (ffSkinGrain(vFaceDir * 140.0) - 0.5) * 0.032 * fGrainFade;
				float fHairAO = smoothstep(0.42, 0.68, vFaceDir.y) * smoothstep(-0.2, 0.4, vFaceDir.x);
				diffuseColor.rgb *= 1.0 - 0.08 * fHairAO;
				vec4 fx = vFaceI < -0.5 ? vec4(0.0) : texture2D(map, vMapUv); float fxL = dot(fx.rgb - diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); float fxP = smoothstep(0.0, 0.08, fxL); diffuseColor.rgb = mix(diffuseColor.rgb, fx.rgb, min(0.94, fx.a * (1.0 + ${FACE_BOLD3.toFixed(2)} * (1.0 - fxP) * smoothstep(${FACE_FADE3[0].toFixed(1)}, ${FACE_FADE3[1].toFixed(1)}, vFaceD))) * (1.0 - smoothstep(mix(${FACE_FADE3[2].toFixed(1)}, ${FACE_PALE3[0].toFixed(1)}, fxP), mix(${FACE_FADE3[3].toFixed(1)}, ${FACE_PALE3[1].toFixed(1)}, fxP), vFaceD)));
				// The brows in his own hair colour (a shade darker): the atlas paints them in one dark ink for every face. Only
				// dark marks in the band of the cell where the brows are (above the lids), so the eyes keep their lines.
				{ float bT = 1.0 - vCellV, bBand = smoothstep(0.17, 0.22, bT) * (1.0 - smoothstep(0.405, 0.43, bT)), bInk = 1.0 - smoothstep(0.1, 0.3, dot(fx.rgb, vec3(0.3, 0.59, 0.11)));
				diffuseColor.rgb = mix(diffuseColor.rgb, mix(vBrow * 0.62, fx.rgb, 0.3) * (0.75 + 2.5 * dot(fx.rgb, vec3(0.3, 0.59, 0.11))), bBand * bInk * clamp(fx.a * 1.4, 0.0, 1.0) * 0.8);
				// The beard and the stubble too, painted in a neutral grey below the nose (the lips and the mouth are red, so
				// they keep theirs; measured against its own brightness, as the dark reds are nearly grey in linear light): a fair man's beard is fair, a dark man's dark, a little darker than the hair on his head.
				float bMx = max(fx.r, max(fx.g, fx.b)), bGrey = 1.0 - smoothstep(0.2, 0.4, (bMx - min(fx.r, min(fx.g, fx.b))) / (bMx + 0.003)), bLow = smoothstep(0.5, 0.56, bT);
				diffuseColor.rgb = mix(diffuseColor.rgb, vBrow * mix(0.55, 0.8, dot(vBrow, vec3(0.3, 0.59, 0.11))), bLow * bGrey * bInk * min(1.0, fx.a * 1.15) * 0.6); }   // (the ink's own light and dark kept, so the hairs still show)`);   // anything lighter than the skin (the whites of the eyes, teeth) goes first, before it reads as a pale dot; the dark marks grow bolder with distance
			sh.fragmentShader = faceFill3D(skinLight3D(sh.fragmentShader, SKIN_LIGHT3)); sh.uniforms.ffSkinNight = FF_SHADE3.ffNight; sh.uniforms.ffFace = FF_SHADE3.ffFace;
		};
		headMat.customProgramCacheKey = () => "ff-face4";
		// The hair: the skull's surface lifted along its normal by the style's thickness (aHairA: over the top,
		// at the sides, over the brow, curl; aHairB: how far the hairline is raised), tapering to nothing at the
		// hairline and dipping under the skin beyond it. A little strand-to-strand variation in the shade.
		const hairMat = new T.MeshLambertMaterial({ color: 0xffffff });
		hairMat.onBeforeCompile = sh => {
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute vec3 aDir; attribute vec4 aHairA; attribute float aHairB; attribute float aJaw; attribute vec3 aSkin; varying vec3 vHd; varying vec3 vSkin;")
				.replace("#include <begin_vertex>", `#include <begin_vertex>
					vec3 d = aDir;
					// the hairline: high on the forehead, down to the top of the ear at the side (a narrow
					// sideburn in front of it), low at the nape
					float line = d.x > 0.0 ? mix(0.06, 0.57, pow(d.x, 0.85)) : mix(0.06, -0.46, pow(-d.x, 1.2));
					line += 0.08 * smoothstep(0.35, 0.75, d.x) * exp(-pow((abs(d.z) - 0.4) / 0.16, 2.0));   // the corners of the forehead set back, so the hairline is rounded, not a fringe ruled across the brow
					float earZone = exp(-pow((d.x + 0.04) / 0.22, 2.0)) * smoothstep(0.55, 0.9, abs(d.z));
					float burn = exp(-pow((d.x - 0.2) / 0.06, 2.0)) * smoothstep(0.6, 0.9, abs(d.z));
					line = mix(line, 0.22, earZone);
					line = mix(line, -0.12, burn) + aHairB;
					// Not a ruled line: the hairline is ragged, the hair growing in small points and gaps along it.
					float hA = atan(d.z, d.x);
					line += 0.03 * sin(hA * 23.0 + d.y * 4.0) * sin(hA * 9.0 + 1.7);
					vCov = d.y - line;
					// Hair grows in clumps: thicker tufts and thinner partings between them, so the outline is uneven
					// rather than a smooth shell (the smooth shell read as a helmet). vTuft shades the partings darker.
					float tuft = 0.5 + 0.5 * sin(hA * 11.0 + d.y * 7.0 + 2.0 * d.x) * sin(hA * 7.0 - d.y * 5.0 + 1.3);
					vTuft = tuft;
					float body = smoothstep(0.0, 0.22, vCov);
					float th = mix(aHairA.y, aHairA.x, smoothstep(0.05, 0.75, d.y));
					th = mix(th, aHairA.z, smoothstep(0.25, 0.75, d.x) * smoothstep(0.25, 0.6, d.y));
					th += max(aHairA.w, 0.0) * (0.1 * sin(d.x * 23.0) * sin(d.y * 21.0) * sin(d.z * 25.0) + 0.05 * sin(d.x * 41.0 + 1.3) * sin(d.y * 37.0) * sin(d.z * 43.0 + 0.7));   // (two sizes of curl: one alone read as a quilted cap)
					if (aHairA.w < 0.0) {   // swept to one side (hairCut3): more hair over that side of the brow, less over the other
						float right = step(aHairA.w, -1.5), amt = mix(-aHairA.w, -aHairA.w - 2.0, right);
						th += amt * (0.14 * (2.0 * right - 1.0) * d.z - 0.03) * smoothstep(0.1, 0.65, d.x) * smoothstep(0.15, 0.6, d.y);
					}
					th *= 0.62 + 0.76 * tuft;
					th += 0.035 * sin(hA * 29.0 + d.y * 19.0) * sin(hA * 17.0 - d.y * 23.0) * smoothstep(0.08, 0.3, th);   // small locks breaking up the outline (not on a fade's skin-short sides)
					transformed += objectNormal * (0.03 + (0.05 * step(aHairA.x, -0.5) + max(th, 0.0)) * body);   // (a shaved scalp: just clear of the skull)
					transformed.z *= mix(1.0, aJaw, pow(clamp((2.25 - transformed.y) / 2.4, 0.0, 1.0), 2.0));
					vHd = d; vSkin = aSkin; vShave = step(aHairA.x, -0.5); vFadeSide = smoothstep(0.16, 0.05, aHairA.y) * step(-0.5, aHairA.x);`);
			sh.vertexShader = sh.vertexShader.replace("varying vec3 vHd;", "varying vec3 vHd; varying float vCov; varying float vTuft; varying float vShave; varying float vFadeSide;");
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", "#include <common>\nvarying vec3 vHd; varying float vCov; varying float vTuft; varying float vShave; varying float vFadeSide; varying vec3 vSkin; float ffHash (vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }")
				.replace("#include <color_fragment>", `#include <color_fragment>
					if (vCov < 0.0) { discard; }
					diffuseColor.rgb *= 0.84 + 0.16 * ffHash(vHd * vec3(70.0, 90.0, 70.0));
					diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.0, 0.12, vCov);   // thinner, darker at the line
					diffuseColor.rgb *= 0.7 + 0.42 * vTuft;   // the partings between the clumps in shadow, the tops of them catching the light
					// Combed strands running from the crown down to the hairline (round the head, so the lines meet
					// in a whorl at the top), a few looser clumps, and a lighter crown where the light catches it.
					// Whole-number frequencies keep the lines unbroken across the back; they fade out with distance
					// (fwidth) so the far players never shimmer.
					float hAng = atan(vHd.z, vHd.x);
					float fine = 0.6 * sin(hAng * 90.0 + 5.0 * sin(vHd.y * 9.0)) + 0.4 * sin(hAng * 53.0 + 7.0 * sin(vHd.y * 13.0 + hAng * 3.0)), clump = sin(hAng * 14.0 + 3.0 * vHd.y);   // two strand sets that drift in and out of step: even single lines read as a knitted hat
					float near = clamp(1.0 - fwidth(hAng * 90.0) * 0.5, 0.0, 1.0);
					diffuseColor.rgb += (diffuseColor.rgb * 0.6 + 0.05) * (0.095 * fine * near + 0.065 * clump) * smoothstep(0.0, 0.25, vCov);   // added light, so black hair shows its strands too (less on fair hair, which it bleached toward white)
					// subtle floodlight crown sheen band (shifted along the crown contour like real hair)
					float hCrownBand = exp(-pow((vHd.y - 0.62) / 0.22, 2.0)) * (0.7 + 0.3 * vTuft);
					diffuseColor.rgb += (diffuseColor.rgb * 0.14 + 0.045) * hCrownBand * (1.0 - vShave);
					// The hairline is not a cut edge: the hair thins out over its last few millimetres, the skin showing
					// through it more and more (a fine grain, hair by hair), until at the line itself it is all skin.
					// Short/crop styles also get a natural tapered fade above the ears and nape.
					{ float hDen = smoothstep(0.0, 0.2, vCov), hGr = ffHash(vHd * 260.0) * 0.6 + ffHash(vHd * 97.0) * 0.4; vec3 hCol = diffuseColor.rgb;   // (thinning over twice the band it did: the line read as a cap's edge)
					float hSideFade = vFadeSide * (1.0 - smoothstep(0.08, 0.42, vHd.y)) * smoothstep(0.35, 0.85, abs(vHd.z) + max(-vHd.x, 0.0) * 0.5);
					float hMix = smoothstep(0.0, 1.0, hDen * 1.25 + (hGr - 0.55) * 0.9 * (1.0 - hDen)) * (1.0 - 0.55 * hSideFade);
					diffuseColor.rgb = mix(vSkin, hCol, hMix);
					// a shaved head: skin, with the grey shadow of the hair under it, fading out over a wide band at the line
					if (vShave > 0.5) { diffuseColor.rgb = mix(vSkin, mix(vSkin, vec3(dot(vSkin, vec3(0.3, 0.59, 0.11))), 0.65) * 0.36, 0.6 * smoothstep(0.02, 0.4, vCov) * (0.8 + 0.2 * hGr)); } }`);
			sh.fragmentShader = skinLight3D(sh.fragmentShader, HAIR_LIGHT3, "vShave"); sh.uniforms.ffSkinNight = FF_SHADE3.ffNight;   // a shaved scalp takes the light as skin does
		};
		hairMat.customProgramCacheKey = () => "ff-hair11";
		// The neck, ears and nose take the head's light, so there is no seam where they meet it.
		const skinMat = new T.MeshLambertMaterial({ color: 0xffffff });
		skinMat.onBeforeCompile = sh => { sh.fragmentShader = skinLight3D(sh.fragmentShader, SKIN_LIGHT3); sh.uniforms.ffSkinNight = FF_SHADE3.ffNight; };
		skinMat.customProgramCacheKey = () => "ff-skin2";
		// The nose and the ears: the same skin, with the face's floor of light close in (faceFill3D), so they match the face.
		const faceSkinMat = new T.MeshLambertMaterial({ color: 0xffffff });
		faceSkinMat.onBeforeCompile = sh => { sh.fragmentShader = faceFill3D(skinLight3D(sh.fragmentShader, SKIN_LIGHT3)); sh.uniforms.ffSkinNight = FF_SHADE3.ffNight; sh.uniforms.ffFace = FF_SHADE3.ffFace; };
		faceSkinMat.customProgramCacheKey = () => "ff-skin2f";
		// The limbs bend: a vertex near the joint follows the upper bone (the instance's matrix) and the lower
		// one (aLo, the elbow's or knee's matrix in the upper bone's frame) in proportion, so the skin
		// stretches round the joint instead of two pieces passing through each other. The leg is skin above
		// the sock top and the sock colour (aCol2) below it.
		const limbMat = (lim, sock) => {
			const m = new T.MeshLambertMaterial({ color: 0xffffff });
			const w = `smoothstep(${lim[1].toFixed(2)}, ${lim[2].toFixed(2)}, position.y)`;
			m.onBeforeCompile = sh => {
				sh.vertexShader = sh.vertexShader
					.replace("#include <common>", `#include <common>\nattribute vec4 aLo0; attribute vec4 aLo1; attribute vec4 aLo2; attribute vec4 aLo3;${sock ? " attribute vec3 aCol2; varying vec3 vCol2; varying float vLy;" : ""}`)
					.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\nmat4 ffLo = mat4(aLo0, aLo1, aLo2, aLo3); float ffW = ${w};\nobjectNormal = normalize(mix(objectNormal, mat3(ffLo) * objectNormal, ffW));`)
					.replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed = mix(position, (ffLo * vec4(position - vec3(0.0, ${lim[0].toFixed(2)}, 0.0), 1.0)).xyz, ffW);${sock ? " vCol2 = aCol2; vLy = position.y;" : ""}`);
				if (sock) {
					sh.fragmentShader = sh.fragmentShader
						.replace("#include <common>", "#include <common>\nvarying vec3 vCol2; varying float vLy;")
						.replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vCol2, step(vLy, ${sock.toFixed(2)}));`);
				}
				sh.fragmentShader = skinLight3D(sh.fragmentShader, BODY_LIGHT3);
			};
			m.customProgramCacheKey = () => (sock ? "ff-leg" : "ff-arm");
			return m;
		};
		const legMat = limbMat(LEG_BEND3, LEG_SOCK3), armMat = limbMat(ARM_BEND3, 0);
		// The limbs' shadows bend with them too: the shadow pass draws them through the same bend.
		const limbDepth = (lim, key) => {
			const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
			m.onBeforeCompile = sh => {
				sh.vertexShader = sh.vertexShader
					.replace("#include <common>", "#include <common>\nattribute vec4 aLo0; attribute vec4 aLo1; attribute vec4 aLo2; attribute vec4 aLo3;")
					.replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed = mix(position, (mat4(aLo0, aLo1, aLo2, aLo3) * vec4(position - vec3(0.0, ${lim[0].toFixed(2)}, 0.0), 1.0)).xyz, smoothstep(${lim[1].toFixed(2)}, ${lim[2].toFixed(2)}, position.y));`);
			};
			m.customProgramCacheKey = () => key;
			return m;
		};
		const parts = {}, white = new T.Color(1, 1, 1);
		for (const name of Object.keys(defs)) {
			const geo = defs[name], cap = MAXF3 * PER_FIG3[name];
			const g = geo();
			if (name === "torso") {
				g.setAttribute("aPat", new T.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(T.DynamicDrawUsage));
				g.setAttribute("aCol2", new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(T.DynamicDrawUsage));
			}
			const ia = (n, k) => g.setAttribute(n, new T.InstancedBufferAttribute(new Float32Array(cap * k), k).setUsage(T.DynamicDrawUsage));
			if (name === "head") { ia("aFace", 1); ia("aJaw", 1); ia("aBrow", 3); }
			if (name === "hair") { ia("aHairA", 4); ia("aHairB", 1); ia("aJaw", 1); ia("aSkin", 3); }
			if (name === "leg" || name === "arm") { for (let c = 0; c < 4; c++) { ia(`aLo${c}`, 4); } }
			if (name === "leg") { ia("aCol2", 3); }
			const m = new T.InstancedMesh(g, name === "leg" ? legMat : name === "arm" ? armMat : name === "torso" ? shirtMat : name === "head" ? headMat : name === "hair" ? hairMat : name === "ear" || name === "nose" ? faceSkinMat : name === "neck" || name === "throat" ? skinMat : plain, cap);
			m.instanceMatrix.setUsage(T.DynamicDrawUsage);
			m.setColorAt(0, white);   // so the colour buffer exists before the first frame
			m.frustumCulled = false; m.count = 0;
			m.castShadow = true;
			if (name === "leg" || name === "arm") { m.customDepthMaterial = limbDepth(name === "leg" ? LEG_BEND3 : ARM_BEND3, `ff-${name}-depth`); }
			parts[name] = m;
			G3.scene.add(m);
		}
		// Numbers on the backs: one atlas of 0-99, a plane per figure picking its cell.
		const ac = document.createElement("canvas"); ac.width = ac.height = 1024;
		const ag = ac.getContext && ac.getContext("2d");
		if (ag) {
			// A broadcast shirt number: tall, condensed figures in the ink colour with an outline in the kit's
			// trim. The outline is painted red-free (green) and the figure white, so one atlas serves every kit:
			// the shader picks the ink for the figure and the instance's outline colour for the rest.
			ag.textAlign = "center"; ag.textBaseline = "middle"; ag.font = "700 84px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; ag.lineJoin = "round";
			ag.lineWidth = 6; ag.strokeStyle = "#00ff00"; ag.fillStyle = "#ffffff";
			for (let n = 0; n < 100; n++) { const x = (n % 10) * 102.4 + 51.2, y = Math.floor(n / 10) * 102.4 + 55; ag.strokeText(String(n), x, y, 92); ag.fillText(String(n), x, y, 92); }
		}
		const numMat = new T.MeshLambertMaterial({ color: 0xffffff, map: tex3D(ac), alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2 });
		numMat.onBeforeCompile = sh => {
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute float aCell; attribute vec3 aOut; varying vec3 vOut;")
				.replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (uv + vec2(mod(aCell, 10.0), 9.0 - floor(aCell / 10.0))) / 10.0; vOut = aOut;");
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", "#include <common>\nvarying vec3 vOut;")
				.replace("#include <map_fragment>", "vec4 ffNt = texture2D(map, vMapUv); diffuseColor.a *= ffNt.a;")
				.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(vOut, diffuseColor.rgb, smoothstep(0.3, 0.7, ffNt.r));");
		};
		numMat.customProgramCacheKey = () => "ff-num";
		// curved onto the back of the shirt, just proud of it
		const ng = new T.PlaneGeometry(4.2, 4.7, 6, 4).rotateY(-Math.PI / 2).translate(0, 5.6, 0), NP = ng.attributes.position;
		for (let i = 0; i < NP.count; i++) { NP.setX(i, -backDepth3D(NP.getY(i), NP.getZ(i)) - 0.06); }
		ng.computeVertexNormals();
		ng.setAttribute("aCell", new T.InstancedBufferAttribute(new Float32Array(MAXF3), 1).setUsage(T.DynamicDrawUsage));
		ng.setAttribute("aOut", new T.InstancedBufferAttribute(new Float32Array(MAXF3 * 3), 3).setUsage(T.DynamicDrawUsage));
		const nums = new T.InstancedMesh(ng, numMat, MAXF3);
		nums.instanceMatrix.setUsage(T.DynamicDrawUsage); nums.setColorAt(0, white); nums.frustumCulled = false; nums.count = 0;
		G3.scene.add(nums);
		// Names across the shoulders, above the number: one atlas cell per figure, repainted when the names change.
		const nmc = document.createElement("canvas"); nmc.width = 1024; nmc.height = 512;
		const nameTex = tex3D(nmc);
		const nameMat = new T.MeshLambertMaterial({ map: nameTex, transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
		nameMat.onBeforeCompile = sh => {
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute float aCell;")
				.replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (uv + vec2(mod(aCell, 4.0), 7.0 - floor(aCell / 4.0))) / vec2(4.0, 8.0);");
		};
		nameMat.customProgramCacheKey = () => "ff-name";
		const nmg = new T.PlaneGeometry(4.6, 1.15, 8, 1).rotateY(-Math.PI / 2).translate(0, 8.35, 0), MP = nmg.attributes.position;
		for (let i = 0; i < MP.count; i++) { MP.setX(i, -backDepth3D(MP.getY(i), MP.getZ(i)) - 0.06); }
		nmg.computeVertexNormals();
		nmg.setAttribute("aCell", new T.InstancedBufferAttribute(new Float32Array(MAXF3), 1).setUsage(T.DynamicDrawUsage));
		const names = new T.InstancedMesh(nmg, nameMat, MAXF3);
		names.instanceMatrix.setUsage(T.DynamicDrawUsage); names.frustumCulled = false; names.count = 0;
		G3.scene.add(names);
		// The chest print, curved onto the front of the shirt like the number on the back.
		const cc = document.createElement("canvas"); cc.width = 512; cc.height = 256;
		const chestTex = tex3D(cc);
		const chestMat = new T.MeshLambertMaterial({ map: chestTex, transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
		chestMat.onBeforeCompile = sh => {
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute float aRow;")
				.replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = vec2(uv.x, (uv.y + 1.0 - aRow) * 0.5);");
		};
		chestMat.customProgramCacheKey = () => "ff-chest";
		const cg = new T.PlaneGeometry(5.6, 2.8, 8, 4).rotateY(Math.PI / 2).translate(0, 6.1, 0), CP = cg.attributes.position;
		for (let i = 0; i < CP.count; i++) { CP.setX(i, frontDepth3D(CP.getY(i), CP.getZ(i)) + 0.06); }
		cg.computeVertexNormals();
		cg.setAttribute("aRow", new T.InstancedBufferAttribute(new Float32Array(MAXF3), 1).setUsage(T.DynamicDrawUsage));
		const chest = new T.InstancedMesh(cg, chestMat, MAXF3);
		chest.instanceMatrix.setUsage(T.DynamicDrawUsage); chest.frustumCulled = false; chest.count = 0;
		G3.scene.add(chest);
		// A kit-coloured ring at each player's feet (it keeps the sides readable from the gantry) and a soft shadow.
		const rings = new T.InstancedMesh(G3.geo.ring, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.36, depthWrite: false }), MAXF3);   // the side's ring under each man: a hint, not a halo
		// The soft shadow under him, and (Medium and High) a smaller one under each boot that fades as the foot lifts.
		const blobs = new T.InstancedMesh(G3.geo.shadow, new T.MeshBasicMaterial({ color: 0x000000, map: G3.softTex || null, transparent: true, opacity: G3.softTex ? 0.5 : 0.32, depthWrite: false }), MAXF3 * 3);
		// Under four floodlights a player throws four faint shadows, one away from each (as many as the Graphics setting draws).
		// The floodlight shadows: darkest at his feet and fading out toward the tip with soft sides, as a
		// shadow from a lamp a long way off does; an even grey ellipse read as four dark legs round each man.
		const lsc = document.createElement("canvas"); lsc.width = 64; lsc.height = 32;
		const lsg = lsc.getContext && lsc.getContext("2d");
		if (lsg) { const im = lsg.createImageData(64, 32); for (let y = 0; y < 32; y++) { for (let x = 0; x < 64; x++) { const u = x / 63, v = Math.abs(y / 31 - 0.5) * 2, f = Math.min(1, u * 7), a = Math.pow(1 - u, 1.4) * (1 - v * v) * (1 - v * v) * f * f * (3 - 2 * f) * 1.25;   /* soft at the foot end too: it began at a third of its strength, a straight dark edge behind his heels */ im.data[(y * 64 + x) * 4 + 3] = Math.round(255 * a); } } lsg.putImageData(im, 0, 0); }
		const longs = new T.InstancedMesh(G3.geo.shadow, new T.MeshBasicMaterial({ color: 0x000000, map: lsg ? new T.CanvasTexture(lsc) : null, transparent: true, opacity: lsg ? 0.2 : 0.12, depthWrite: false }), MAXF3 * 4);
		// The contact shadow where each boot meets the grass (Medium and High): small and dark, the grass in the
		// shade of the foot itself, so he stands on the pitch rather than over it.
		const contacts = new T.InstancedMesh(G3.geo.shadow, new T.MeshBasicMaterial({ color: 0x000000, map: G3.softTex || null, transparent: true, opacity: G3.softTex ? 0.78 : 0.45, depthWrite: false }), MAXF3 * 2);
		// How dark each one is, by itself (its instance colour): a shadow lightens as the boot, or the man, leaves the grass.
		for (const m of [ blobs, contacts ]) {
			m.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "diffuseColor.a *= vColor.r;"); };
			m.material.customProgramCacheKey = () => "ff-blob"; m.setColorAt(0, white); m.instanceColor.setUsage(T.DynamicDrawUsage);
		}
		for (const m of [ rings, blobs, longs, contacts ]) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; G3.scene.add(m); }
		rings.setColorAt(0, white);
		// The assistants' flags, held in the hand: a pole and a red-and-yellow chequered cloth.
		const FA = acc3();
		accBox3(FA, 0, -6.0, 0, 0.45, 11, 0.45, "#2a2d31");
		for (let a = 0; a < 2; a++) {
			for (let b = 0; b < 2; b++) {
				const y0 = -11.2 + a * 2.25, z0 = 0.3 + b * 2.8;
				accQuad3(FA, [ 0, y0, z0 ], [ 0, y0, z0 + 2.8 ], [ 0, y0 + 2.25, z0 + 2.8 ], [ 0, y0 + 2.25, z0 ], (a + b) % 2 ? "#ffd21f" : "#e8262b");
			}
		}
		const flags = new T.InstancedMesh(geoAcc3(FA), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 2);
		flags.instanceMatrix.setUsage(T.DynamicDrawUsage); flags.frustumCulled = false; flags.count = 0;
		G3.scene.add(flags);
		// The referee's disciplinary card (yellow / red), held in his raised right hand on bookings and sendings-off.
		const refCard = new T.Mesh(new T.BoxGeometry(1.7, 2.4, 0.16), new T.MeshBasicMaterial({ color: 0xe53935 }));
		refCard.visible = false; refCard.frustumCulled = false;
		G3.scene.add(refCard);
		const rigs = [];
		for (let i = 0; i < MAXF3; i++) { rigs.push(rig3D()); }
		loadBody3D(rigs); loadAnims3D();
		// Real shadows (Medium and High): one light that throws no light of its own, only the players' shadows,
		// following the camera so its shadow map is spent on what is in the picture. The grass is painted and
		// unlit, so the shadows land on a clear sheet just above it that shows nothing but shadow.
		G3.renderer.shadowMap.enabled = true; G3.renderer.shadowMap.type = T.PCFShadowMap;
		const sl = new T.DirectionalLight(0xffffff, 0);
		sl.shadow.bias = -0.0006; sl.shadow.normalBias = 0.4; sl.shadow.radius = 2;
		G3.scene.add(sl, sl.target);
		const catcher = new T.Mesh(new T.PlaneGeometry(FW + 600, FH + 600), new T.ShadowMaterial({ color: 0x000000, opacity: 0.5, depthWrite: false }));
		catcher.rotation.x = -Math.PI / 2; catcher.position.set(FW / 2, 0.32, FH / 2); catcher.receiveShadow = true; catcher.renderOrder = -1;
		G3.scene.add(catcher);
		G3.shadow = { light: sl, catcher, size: 0 };
		G3.fig = { parts, nums, chest, chestCv: cc, chestTex, chestKey: '', names, nameCv: nmc, nameTex, nameKeys: [], faceTex, faceCells: [ FACE_COLS3, FACE_COLS3 ], skinLit: skinLit3D, rings, blobs, longs, contacts, flags, refCard, rigs, cnt: {}, n: 0, M: new T.Matrix4(), M2: new T.Matrix4(), C: new T.Color(), V: new T.Vector3(), S: new T.Vector3(), Q: new T.Quaternion(), prevDir: new WeakMap(), yawSt: new WeakMap() };
	}
	// One figure's joints (the skeleton the body is skinned to), standing at the origin facing +x.
	function rig3D () {
		const T = THREE, node = (parent, x, y, z) => { const o = new T.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
		const root = new T.Object3D();
		root.rotation.order = "YXZ";   // lean and roll in his own frame, then face the way he runs
		const hips = node(root, 0, 15.6, 0), spine = node(hips, 0, 0.6, 0), chest = node(spine, 0, 5.4, 0), neck = node(chest, 0, 3.6, 0), head = node(neck, 0, 1.55, 0);
		head.scale.setScalar(0.88);   // the head (and its hair, ears and nose) about 1/7.3 of his height, set down on a short neck
		const sh = [ node(chest, 0, 2.75, -SHOULDER3), node(chest, 0, 2.75, SHOULDER3) ], el = sh.map(s => node(s, 0, -5.6, 0)), ha = el.map(e => node(e, 0, -4.95, 0));
		const hip = [ node(hips, 0, -1.0, -2.45), node(hips, 0, -1.0, 2.45) ], kn = hip.map(h => node(h, 0, -7.3, 0)), an = kn.map(k => node(k, 0, -6.5, 0));
		return { root, hips, spine, chest, neck, head, sh, el, ha, hip, kn, an };
	}
	// The arm axes, measured: +z on a shoulder swings the arm forward, and +x on the right shoulder
	// (i = 1) or -x on the left (i = 0) brings it IN across the body. So "out to the side" is OUT3(i).
	const OUT3 = i => (i ? -1 : 1);
	const POKE_N3 = 15;   // frames of a standing tackle's leg stab
	// Reset a rig to standing.
	function resetRig3D (r) {
		r.hips.position.set(0, 15.6, 0); r.hips.rotation.set(0, 0, 0); r.expr = 0;
		r.spine.rotation.set(0, 0, 0); r.chest.rotation.set(0, 0, 0); r.neck.rotation.set(0, 0, 0); r.head.rotation.set(0, 0, 0);
		for (let i = 0; i < 2; i++) { r.sh[i].rotation.set(0, 0, 0); r.el[i].rotation.set(0, 0, 0); r.ha[i].rotation.set(0, 0, 0); r.hip[i].rotation.set(0, 0, 0); r.kn[i].rotation.set(0, 0, 0); r.an[i].rotation.set(0, 0, 0); }
		r.root.rotation.set(0, 0, 0); r.root.position.set(0, 0, 0); r.root.scale.setScalar(1);
	}
	// Blending, on the drawn figure only: a change of pose (a reaction, a receive, a celebration, the end of a
	// slide or a dive) can swing his arms and body round in one frame. Outside an action, each upper-body
	// joint may turn at most about 18 rad/s, which the run's own swing never reaches, so a pop becomes a
	// quick blend over a few frames while the running cycle passes untouched. The legs and hips are left on
	// the pose (they put the boots on the grass), and actions (a kick, a header, a dive) stay sharp.
	// st: the player's own drawn state (kept across frames); free: take the pose as it is and remember it.
	function blendJoint3 (o, a, k, lim, free) {
		const e = o.rotation;
		let x = e.x, y = e.y, z = e.z;
		if (!free) { x = clamp(x, a[k] - lim, a[k] + lim); y = clamp(y, a[k + 1] - lim, a[k + 1] + lim); z = clamp(z, a[k + 2] - lim, a[k + 2] + lim); e.set(x, y, z); }
		a[k] = x; a[k + 1] = y; a[k + 2] = z;
		return k + 3;
	}
	function blendUpper3D (r, st, free, p) {
		let a = st.blend;
		if (!a) { a = st.blend = new Float32Array(30); free = true; }
		const lim = 18 * Math.min(frameDt, 50) / 1000;
		let k = blendJoint3(r.spine, a, 0, lim, free);
		k = blendJoint3(r.chest, a, k, lim, free); k = blendJoint3(r.neck, a, k, lim, free); k = blendJoint3(r.head, a, k, lim, free);
		for (let i = 0; i < 2; i++) { k = blendJoint3(r.sh[i], a, k, lim, free); k = blendJoint3(r.el[i], a, k, lim, free); k = blendJoint3(r.ha[i], a, k, lim, free); }
		// A leg in the air too, at a looser limit than the body: a knee or a hip that would jump from one shape to
		// another between two pictures swings there over two or three instead. (A boot on the grass is left exactly
		// where the stride put it, or it slid or sank into the turf.)
		let b = st.blendL;
		if (!b) { b = st.blendL = new Float32Array(18); free = true; }
		const limL = 15 * Math.min(frameDt, 50) / 1000, ft = r.gait && r.gait.feet, kick = p && (p.kickA > 0 || p.windUp > 0);
		for (let i = 0, k = 0; i < 2; i++) {
			const fr = free || kick || !ft || ft[i].st || ft[i].sv > 0.8 || (ft[i].sv < 0.06 && (r.gait.mov ?? 1) < 0.7);
			k = blendJoint3(r.hip[i], b, k, limL, fr); k = blendJoint3(r.kn[i], b, k, limL, fr); k = blendJoint3(r.an[i], b, k, limL, fr);
		}
	}
	// Which way shadows fall on the grass: away from the main key light (high over the near stand,
	// toward the far side of the pitch), as a unit (x, z).
	// Real player shadows on this Graphics setting? (The map's size in texels, or 0 for the painted ones.)
	const realShadow3D = () => (G3.shadow && gfx3().shadowMap) || 0;
	// Aim the shadow light at the part of the pitch in the picture, along the same line as the painted shadows:
	// the afternoon sun lower (longer shadows), the floodlights higher and fainter at night.
	function shadowFollow3D () {
		const S = G3.shadow;
		if (!S) { return; }
		const size = realShadow3D(), v2 = typeof rv2 === "function" && rv2();
		S.light.castShadow = !!size; S.catcher.visible = !!size && !v2;
		// Render v2: this is the real key light (the sun, or the main bank of floodlights), lighting the pitch and
		// the players and throwing their shadows on the grass; otherwise it only casts onto the clear sheet.
		const dayK = cond && cond.ko === "day";
		S.light.intensity = v2 ? (dayK ? 1.55 : 1.75) * Math.PI : 0;
		S.light.color.setHex(dayK ? 0xfff0da : 0xeef3ff);
		// At night the real shadow is one of four (the bank behind the near-left corner): as faint as the
		// three drawn ones from the other masts, never one dark sun shadow.
		S.light.shadow.intensity = dayK ? 1 : 0.5;
		FF_SHADE3.ffNight.value = dayK ? 0 : 1; FF_SHADE3.ffOn.value = window.__ffShadeOff ? 0 : 1; FF_SHADE3.ffFace.value = gfx3().feet ? 1 : 0;
		if (!size) { return; }
		if (S.size !== size) { S.size = size; S.light.shadow.mapSize.set(size, size); if (S.light.shadow.map) { S.light.shadow.map.dispose(); S.light.shadow.map = null; } }
		const c = G3.cam, d = G3.v.set(0, 0, -1).applyQuaternion(c.quaternion), t = d.y < -0.05 ? -c.position.y / d.y : 900;
		const gx = clamp(c.position.x + d.x * t, -200, FW + 200), gz = clamp(c.position.z + d.z * t, -200, FH + 200), span = clamp(Math.hypot(c.position.x - gx, c.position.y, c.position.z - gz) * 0.55, 220, 760);
		const day = cond && cond.ko === "day", el = day ? (typeof rv2 === "function" && rv2() ? 0.3 : 0.9) : 1.15, [ ux, uz ] = sunDir3D(), L = 1500;
		S.light.target.position.set(gx, 0, gz);
		S.light.position.set(gx - ux * Math.cos(el) * L, Math.sin(el) * L, gz - uz * Math.cos(el) * L);
		const sc = S.light.shadow.camera;
		sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 10; sc.far = 3200; sc.updateProjectionMatrix();
		S.light.target.updateMatrixWorld(); S.light.updateMatrixWorld();
		S.catcher.material.opacity = day ? 0.5 : 0.44;
	}
	const sunDir3D = () => { const dx = FW * 0.7, dz = -FH * 1.1, l = Math.hypot(dx, dz) || 1; return [ dx / l, dz / l ]; };
	const smooth3 = t => t * t * (3 - 2 * t);
	const lerp3 = (a, b, t) => a + (b - a) * t;
	// A footballer's pose from the simulation: the run (its stride and how hard he is running), the
	// idle weight shift, the keeper's set, a kick (pass or shot, its backswing from the power), a
	// throw-in, a header, a slide, the keeper's dive, a fall when fouled, and the celebrations.
	function pose3D (r, p, x, z, dir, turn, ballNear, ballYaw = 0, lead = 0) {
		let acc = r.acc || 0, lat = r.lat || 0; const lockF = r.lockF ? 1 : 0; r.acc = 0; r.lat = 0; r.lockF = false;   // set by the player loop for this frame only: how hard he is speeding up (+) or braking, and pushing to his right (+) or left
		resetRig3D(r);
		const rm = reduceMotion;
		const spd = Math.hypot(p.vx || 0, p.vy || 0);
		// (all but still, drifting a hair one way then the other: he is drawn standing, no lean and no step taken from it)
		// (eased out rather than cut at a line: cut, the lean from the feet went in one picture as he came to a stand)
		{ const k = Math.max(smooth3(clamp((spd - 0.06) / 0.1, 0, 1)), smooth3(clamp((Math.abs(acc) + Math.abs(lat) - 0.1) / 0.2, 0, 1))); acc *= k; lat *= k; }
		const a = clamp(p.runAmt || 0, 0, 1), ph = rm ? 0 : p.stride || 0, jump = rm ? 0 : jumpAmt(p);
		r.expr = p.team >= 0 ? expr3D(p) : 0;
		const shuf = clamp(p.shuf || 0, 0, 1), cel = r.cel = clamp(p.celebA || 0, 0, 1), kneel = clamp(p.kneel || 0, 0, 1), sulk = clamp(p.sulk || 0, 0, 1);
		const down = (p.lunge > 0 && players.indexOf(p) === ctrl) || p.slideAI > 0;
		const fall = p.fall > 0 ? 1 - p.fall / FALL_T : -1, thr = p.throwA > 0 ? 1 - p.throwA / THROW_T : -1;
		const idle = rm ? 0 : p.idlePh || 0, gk = p.role === "gk";
		// A keeper: where a loose ball will reach him, and his dive (41a: timed from the ball reaching him, T).
		const gAim = gk && fall < 0 ? diveAim3(p, x, z, dir, figScale3(p), r.mir || 1) : null, dT = gk && fall < 0 ? diveT3(p) : null;
		const dv = dT !== null ? divePose3(r, p, dT, gAim, () => diveAim3(p, x, z, dir, figScale3(p), r.mir || 1, true)) : null, dive = dv ? 1 : -1;
		// Speeding up he drives off leaning from the feet, low, the arms pumping; braking he sits back over feet set ahead of him.
		const dr0 = rm ? 0 : 0.42 * Math.tanh(acc * 5.5), leanF = dr0 > 0 ? dr0 : Math.max(dr0 * 0.8, -0.24), drive = Math.max(0, leanF) / 0.42, brake = clamp(-acc * 5, 0, 1);
		let y = 0, ox = 0, oz = 0;   // ox, oz: the figure drawn off his spot for a moment (a dive stretching to the ball)
		// The running cycle: hips swing the thighs, knees fold on the recovery, arms counter-swing.
		// Each man runs his own way (gv): arm carriage, elbow bend, bounce, lean and twist.
		const gv = runStyle3(p);   // (41a)
		const armA = (0.25 + 0.95 * a) * (1 - 0.5 * shuf) * gv.arm * (1 + 0.3 * drive);   // a real swing from the shoulder, so the arm drives rather than the forearm hanging out in front
		for (let i = 0; i < 2; i++) {
			const phi = ph + (i ? Math.PI : 0), sn = Math.sin(phi);
			// The arm: the upper arm swings further back than forward, and the forearm is steered to an angle
			// (from hanging straight down) rather than the elbow to a fixed bend, so the hand comes through
			// from beside the hip (about 0.95 rad) to chest height in front (about 1.85) with the elbow near
			// a right angle, never reaching out straight or trailing behind the body.
			const sw = -sn, run = clamp((a - 0.12) / 0.35, 0, 1);
			// Measured on the rig (hand against shoulder, in his own frame, running at 0.8): the front hand
			// comes up to the lower chest about 6.5 ahead and a little in toward the middle; the back hand is
			// by the hip, level with the shoulder line, while the upper arm stays within 25 degrees of
			// vertical behind. The forearm hangs nearer straight down behind (about 0.45 rad) and comes up
			// toward the horizontal in front (about 1.6), so neither hand is held out in front the whole way round.
			r.sh[i].rotation.z = armA * (sw > 0 ? 0.66 * sw : 0.7 * sw);   // a real swing both ways: the elbow driven back about 40 degrees (at about 20 both hands sat out in front, like a tray)
			// Sideways (OUT3): the arms hang a little away from the sides, coming in as they swing forward.
			r.sh[i].rotation.x = OUT3(i) * (0.12 + 0.05 * a - 0.2 * a * clamp(sw, 0, 1));
			const fore = 0.42 + 1.18 * (sw + 1) / 2 + gv.elbow * 0.5;
			r.el[i].rotation.z = lerp3(0.45 + gv.elbow + 0.5 * a, clamp(fore - r.sh[i].rotation.z, 0.75, 1.75), run);
		}
		// The legs are placed once the crouches below are known (go: lower the hips, feet wider, one foot eased forward...).
		const go = { crouch: 0.35 * a, wide: 0, back: 0, fwd: [ 0, 0 ], lift: [ 0, 0 ], toe: [ 0, 0 ], out: [ 0, 0 ] };   // (running, the knees stay a little bent through the stride, never locked); back: the hips set back behind the feet (a real crouch: seat back, chest over the knees)
		r.spine.rotation.z = -(0.08 + 0.3 * a * a + gv.lean * a);   // (a real forward lean running: about 10 degrees jogging, 18 flat out)   // measured on the rig: -z on the spine leans him forward (forward is +x, the toe and the nose)
		// The pelvis turns with the leading leg and the shoulders against it; the head stays steady.
		// A little roll and sideways shift of the hips onto the standing leg.
		if (!rm && a > 0.05) {
			const tw = Math.sin(ph) * a * (1 - 0.5 * shuf) * gv.twist;
			r.hips.rotation.y = -0.14 * tw; r.chest.rotation.y = 0.4 * tw; r.neck.rotation.y = -0.22 * tw;
			r.hips.rotation.x += 0.05 * Math.cos(ph) * a; r.hips.position.z = 0.35 * Math.cos(ph) * a;
			// the shoulders roll against the hips, and the trunk dips forward a touch as each foot takes his weight
			r.chest.rotation.x -= 0.07 * Math.cos(ph) * a * (1 - 0.5 * shuf); r.neck.rotation.x += 0.05 * Math.cos(ph) * a * (1 - 0.5 * shuf);
			r.spine.rotation.z -= 0.035 * a * Math.abs(Math.sin(ph)) * gv.bounce;
		}
		// Speeding up he leans into it; braking, he sits back (r.acc from the caller, smoothed).
		if (leanF) { r.spine.rotation.z -= 0.45 * leanF; }
		// Standing, nobody stands to attention: weight on one leg (hips over it, the other knee eased
		// and that hip dropped, the shoulders tilted back against it), a slight turn, his own elbow bend,
		// breathing. Run out of legs and he stands bent over with his hands on his knees.
		const acting = p.kickA > 0 || p.windUp > 0 || thr >= 0 || jump > 0 || down || dive >= 0 || fall >= 0 || cel > 0;
		const still = rm || acting ? 0 : clamp(1 - a * 5, 0, 1) * (1 - shuf);
		if (still > 0 && !gk) {
			const sd = p.build ? p.build.seed : 0.5, side = sd < 0.5 ? 0 : 1, sgn = side ? 1 : -1, free = 1 - side;
			r.hips.position.z += sgn * 0.55 * still; r.hips.rotation.x -= sgn * 0.06 * still; r.chest.rotation.x += sgn * 0.05 * still;
			go.fwd[free] += 1.3 * still; go.lift[free] += 0.25 * still; go.toe[free] -= 0.2 * still; go.crouch += 0.15 * still; go.wide += 0.45 * still;   // the free foot eased forward, its knee soft and heel light; feet about hip width apart, not together
			r.chest.rotation.y += (sd - 0.5) * 0.4 * still;
			r.spine.rotation.z += Math.sin(idle * 1.3) * 0.015 * still;
			// Arms hang loose: the elbow eased nearly straight (his own small bend), the palms turned in toward the thighs.
				for (let i = 0; i < 2; i++) { r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.18 + 0.22 * ((sd * 7.3 + i * 0.31) % 1), still); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.06, still); r.ha[i].rotation.y = OUT3(i) * 0.9 * still; }   // arms eased away from the sides
			const calm = state !== "play" || freeze > 0;   // only at a stoppage: in open play a tired man stays upright
			const w = p.team >= 0 && calm && !p.cerP ? clamp((0.6 - staOf(p)) / 0.25, 0, 1) * still : 0;   // (and not at a trophy ceremony)
			if (w > 0) {
				r.spine.rotation.z -= 0.5 * w; go.crouch += 1.1 * w; r.neck.rotation.z += 0.35 * w;
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.32, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, (i ? 1 : -1) * 0.08, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.1, w); }
			}
		}
		// In open play a footballer is never stood up straight: the ready stance, knees bent, weight forward on
		// the balls of his feet, a lean from the hips, elbows bent and the arms carried a little away from the body,
		// set to move. Nearer the ball the deeper the stance and the more he is up on his toes, rocking a little.
		// (At a stoppage the relaxed stance above stays: weight on one leg, arms loose.)
		const live = state === "play" && freeze <= 0 && p.team >= 0 && p.role !== "staff" && !p.cerP;
		const base = live && !gk && !(p.headHands > 0) && !(p.fistPump > 0) && !(p.moan > 0) && !(p.sorry > 0) && !(p.hug > 0) && !(p.flare > 0) && !(p.sulk > 0) ? (1 - shuf) * (rm || acting ? 0 : 1) : 0;   // (not over a gesture)
		const ready = base * clamp(1 - a * 3, 0, 1);   // stood still: the full set, feet apart, arms held
		const springy = base * clamp(1 - (a - 0.35) / 0.4, 0, 1);   // stood or walking about: knees bent, leaning in, elbows bent
		if (springy > 0) {
			const bd = ball ? Math.hypot((ball.x || 0) - (p.x || 0), (ball.y || 0) - (p.y || 0)) : 999, near = clamp(1 - (bd - 80) / 320, 0, 1);
			const sd = p.build ? p.build.seed : 0.5, rock = rm ? 0 : Math.sin(idle * 2.3 + sd * 6) * near;
			const q = 0.55 + 0.45 * near, k = ready * q, j = springy * q;
			go.crouch += (0.7 + 0.2 * rock * ready) * j; go.wide += 0.4 * k;
			go.fwd[0] -= go.fwd[0] * 0.6 * ready; go.fwd[1] -= go.fwd[1] * 0.6 * ready;   // (both feet square, not the free foot eased forward as he does at rest)
			r.spine.rotation.z -= 0.15 * j; r.neck.rotation.z += 0.11 * j;   // leaning from the hips, the head still up
			r.hips.position.z *= 1 - 0.7 * ready; r.hips.rotation.x *= 1 - 0.7 * ready;   // weight on both feet
			for (let i = 0; i < 2; i++) {
				r.el[i].rotation.z = Math.max(r.el[i].rotation.z, lerp3(r.el[i].rotation.z, 0.7 + 0.15 * ((sd * 5.1 + i * 0.4) % 1), j));   // elbows bent, walking too
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.18 + 0.04 * rock * (i ? 1 : -1), k);   // stood: the upper arms a little forward
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.2, k);   // and away from his sides
				r.ha[i].rotation.y = lerp3(r.ha[i].rotation.y, OUT3(i) * 0.5, k);
			}
		}
		// Cornering he leans into the turn, the whole body from the feet (and the pelvis a little more).
		// (From how hard he is pushing sideways, a turn or a cut, and a little from how fast he is swinging round.)
		const free = !rm && !acting && kneel <= 0 && !p.cerP;   // nothing else has his feet or his balance
		const bank = rm ? 0 : clamp(turn * 2.4 * clamp(spd / 2, 0, 1.5) + (free ? 0.44 * Math.tanh(lat * 5) * clamp(spd / 0.8, 0, 1) : 0), -0.46, 0.46);
		r.root.rotation.x = 0.8 * bank; r.hips.rotation.x += 0.2 * bank; r.neck.rotation.x -= 0.45 * bank;
		// and his weight goes onto the outside foot, which pushes off wider, while the head and the shoulders turn into
		// the new line ahead of the hips (bank above 0: turning to his right, the outside foot his left, side 0).
		if (free && Math.abs(bank) > 0.02) {
			const bk = bank / 0.46, fast = clamp(spd / 1.2, 0, 1);
			go.out[0] -= 1.5 * Math.max(bk, 0) * fast; go.out[1] += 1.5 * Math.max(-bk, 0) * fast;
			r.chest.rotation.y -= 0.16 * bk * fast; r.neck.rotation.y -= 0.3 * bk * fast;
		}
		if (free && leanF) {
			r.root.rotation.z = -0.7 * leanF;   // the whole body from the feet (plantFeet3 keeps the soles on the grass)
			go.crouch += 1.1 * drive + 0.9 * brake * (p.plant > 0 ? 0 : 1);
			if (!(p.plant > 0)) { go.fwd[0] += 1.6 * brake; go.fwd[1] += 1.6 * brake; }
		}
		r.neck.rotation.z = -r.spine.rotation.z * 0.85 - r.root.rotation.z * 0.7;   // the head stays near level, eyes up the pitch, whatever the lean
		// His own head carriage running: a nod with each footfall (some barely, some a lot), and for a few a roll from side to side.
		if (!rm && !acting && a > 0.05) { r.neck.rotation.z += 0.05 * gv.head * gv.bounce * Math.cos(2 * ph) * a * (1 - 0.5 * shuf); r.neck.rotation.x += 0.07 * gv.roll * Math.cos(ph) * a * (1 - 0.5 * shuf); }
		if (a < 0.2) { r.chest.rotation.y = Math.sin(idle * 0.5) * 0.05; r.sh[0].rotation.z += Math.sin(idle) * 0.03; r.sh[1].rotation.z -= Math.sin(idle) * 0.03; r.head.rotation.y = Math.sin(idle * 0.37) * 0.25; }
		// Planting to stop or cut: knees bent, weight back, feet wide for a few frames.
		const gs = go.gs = gaitState3(r, p), plant0 = !rm && p.plant > 0 && !down && jump <= 0 ? Math.min(1, p.plant / 10) : 0;
		// (eased in over a few frames: the simulation starts a plant at full strength, and the crouch and the feet set
		// ahead of him came in one picture)
		const plant = gs.ok && gs.dts > 0 ? (gs.plant = (gs.plant || 0) + (plant0 - (gs.plant || 0)) * (plant0 > (gs.plant || 0) ? 1 - Math.exp(-gs.dts / 2.5) : 1)) : gs.ok && gs.dts === 0 && gs.plant !== undefined ? gs.plant : (gs.plant = plant0);   // a longer plant (turning back at speed) holds the full crouch, never deeper
		if (plant > 0) {
			r.spine.rotation.z += 0.28 * plant; go.crouch += 1.6 * plant; go.wide += 0.5 * plant;
			for (let i = 0; i < 2; i++) { go.fwd[i] += 2.2 * plant; }   // the feet dug in ahead of him, weight back over them
		}
		// Flat out: leaning further in, the arms pumping higher and tighter.
		const sp = clamp(p.sprintAmt || 0, 0, 1) * a;
		if (sp > 0) { r.spine.rotation.z -= 0.14 * sp; for (let i = 0; i < 2; i++) { r.el[i].rotation.z += 0.15 * sp; r.sh[i].rotation.z *= 1 + 0.25 * sp; } }
		// Never a hand up by the face: the elbow stays near a right angle, the upper arm comes
		// through to about 55 degrees forward and 50 back (the kick, throw and celebrations set their own).
		// Running, the hand comes through to chest height, not the chin: the upper arm swings forward
		// less than back (about 0.55 rad against 0.95), and the more it is forward the less the elbow
		// folds, so the forearm never points at the sky.
		// The arms swing from the chest, which leans forward as he runs: without taking the lean back
		// off, the backswing would point the upper arm 60 degrees or more behind him and the hands would
		// trail off his back. So, running, the swing is measured from straight down, not from the torso.
		const lean = rm || acting ? 0 : clamp(-r.spine.rotation.z, 0, 0.5) * clamp((a - 0.12) / 0.35, 0, 1);   // a forward lean (-z) swings the arms back with the chest: add it back
		// The arm swing's centre is carried a little forward as he leans into his running (0.22 rad), so the
		// backswing stays within about 25 degrees behind vertical.
		const carry = rm || acting ? 0 : 0.05 * clamp((a - 0.12) / 0.35, 0, 1);
		for (let i = 0; i < 2; i++) {
			r.sh[i].rotation.z = clamp(r.sh[i].rotation.z + lean + carry, -0.95 + lean, 0.62 + lean + carry);
			r.el[i].rotation.z = Math.min(r.el[i].rotation.z, 1.8, 2.0 - Math.max(0, r.sh[i].rotation.z - lean));
		}
		// Shuffling (side-stepping or backing off, as at a free kick): the arms hang loose with a small swing and a
		// relaxed elbow. The run's arm drive here lifted both forearms out in front at chest height, like a tray.
		if (shuf > 0.02 && !rm && !acting) {
			const k = 0.85 * shuf;
			for (let i = 0; i < 2; i++) {
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.1 + lean + 0.14 * a * Math.sin(ph + (i ? Math.PI : 0)), k);
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.16, k);
				r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.5 + 0.2 * a, k);
			}
		}
		// Eyes on the ball: the head turns toward it when it is near, and drops to the feet on the ball.
		if (!rm && ball && fall < 0 && dive < 0 && thr < 0 && cel <= 0 && !down) {
			if (ball.owner === p) {
				// Dribbling, the eyes go down to the ball as the touch comes and up the pitch again as it runs on;
				// he carries it a little lower, the arms a little wider for balance. (Slow or stood on it: just down at it.)
				const mov = acting ? 0 : clamp((a - 0.15) / 0.2, 0, 1), look = 0.5 + 0.5 * Math.cos(2 * Math.PI * ((p.touchPh ?? 1) - 0.95));
				r.neck.rotation.z -= lerp3(0.22, 0.04 + 0.34 * look, mov);
				go.crouch += 0.45 * mov;
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.x += OUT3(i) * 0.16 * mov; r.el[i].rotation.z += 0.12 * mov; }
			} else {
				r.head.rotation.y += ballYaw;
			}
		}
		// Reactions (set by moment()): hands on his head after a near miss, a fist pumped after a big
		// tackle. The angles are measured on the rig: shoulder forward 2.3 and out 0.8, elbow 1.9 puts
		// the hand on the crown.
		if (!rm && !acting && cel <= 0 && !down) {
			const hh = p.headHands > 0 ? clamp(p.headHands / 20, 0, 1) * clamp((95 - p.headHands) / 8, 0, 1) : 0;
			if (hh > 0) {
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.3, hh); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.8, hh); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.9, hh); }
				r.neck.rotation.z += 0.25 * hh;   // and he looks up at the sky (+z on the neck tips the head back)
			}
			// A flare-up (29a): chest out, leaning in, both hands up to shove the other man.
			const fl = p.flare > 0 && p.flareWith ? clamp(p.flare / 15, 0, 1) * clamp((170 - p.flare) / 10, 0, 1) : 0;
			if (fl > 0) { const push = 0.25 * Math.max(0, Math.sin(p.flare * 0.12)); for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 1.35 + push, fl); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.15, fl); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.5 - push, fl); } r.chest.rotation.z -= 0.18 * fl; r.neck.rotation.z -= 0.1 * fl; }
			// In the wall at a free kick, set: hands crossed low in front, shoulders squared, chin tucked.
			const wl = setPiece && setPiece.kind === "free" && setPiece.wall && setPiece.wall.includes(p) ? clamp((0.2 - a) / 0.15, 0, 1) : 0;
			if (wl > 0) {
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.38, wl); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * 0.42, wl); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.95, wl); }
				r.neck.rotation.z -= 0.12 * wl;
			}
			// "Come on!": both arms flung out to the sides, palms up, chest lifted and the head back a touch (mateMoan, 37a).
			const mo = p.moan > 0 ? clamp(p.moan / 14, 0, 1) * clamp((72 - p.moan) / 6, 0, 1) : 0;
			if (mo > 0) {
				const beat = 0.12 * Math.sin((70 - p.moan) * 0.22);
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.85 + beat, mo); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.85, mo); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.75, mo); r.ha[i].rotation.y = lerp3(r.ha[i].rotation.y, -OUT3(i) * 1.2, mo); }
				r.spine.rotation.z += 0.1 * mo; r.neck.rotation.z += 0.18 * mo;
			}
			// Sorry: one hand raised (the right), palm out, the head dropped.
			const so = p.sorry > 0 ? clamp(p.sorry / 12, 0, 1) * clamp((62 - p.sorry) / 6, 0, 1) : 0;
			if (so > 0) {
				const i = 1;
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.15, so); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.35, so); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.6, so);
				r.neck.rotation.z -= 0.35 * so;
			}
			const fp = p.fistPump > 0 ? clamp(p.fistPump / 12, 0, 1) * clamp((55 - p.fistPump) / 6, 0, 1) : 0;
			if (fp > 0) {
				const i = 1, pump = 0.25 * Math.sin((50 - p.fistPump) * 0.45);
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.55 + pump, fp); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.25, fp); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 2.25, fp);
				r.chest.rotation.y -= 0.12 * fp;
			}
		}
		// Off the ball and on it: receiving a pass, shielding it, jockeying the man on it. Each eases in
		// and out (p.jockW / p.shieldW are visual state, smoothed here) and gives way to any action.
		if (!rm && !acting && cel <= 0 && !down && p.team >= 0 && p.role !== "staff" && state === "play") {
			const o = ball && ball.owner, wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
			// Jockeying: goal-side of the carrier, facing him, not flat out: crouched, side-on, arms out.
			const J = jockey3(p, a);   // (41a: shared with the TV camera)
			if (J > 0.02) {
				// Side-on toward the way he is showing the man (p.showY, 27): that foot back, the hips open to it.
				const sj = p.showY && o ? (p.showY * Math.cos(p.dir || 0) * (r.mir || 1) > 0 ? -1 : 1) : 1;
				r.spine.rotation.z -= 0.2 * J; r.hips.rotation.y += 0.32 * J * sj; r.chest.rotation.y -= 0.18 * J * sj;
				go.crouch += 1.7 * J; go.back += 0.6 * J; go.wide += 1.2 * J; go.fwd[1] += 1.6 * J * sj; go.fwd[0] -= 1.6 * J * sj; go.toe[0] -= 0.12 * J; go.toe[1] -= 0.12 * J;   // low and side-on, feet apart, one foot ahead of the other, on the balls of his feet
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.x += OUT3(i) * 0.32 * J; r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.25, J); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.7, J); }
			}
			// A trick on the ball (26 skillMove): a step-over (the leg on the fake side swung round over the ball, the hips
			// turned with it), a body feint (the shoulder dropped and the weight thrown that way), or a drag-back (the sole up
			// on the ball and rolled back, then the hips turned away). Then he pushes off the other way.
			const skp = o === p && p.skill && frame - p.skill.f <= 1 ? p.skill : null;
			if (skp) {
				const u = clamp(p.skill.t / p.skill.n, 0, 1), b = Math.sin(Math.PI * clamp(u / 0.5, 0, 1)), b2 = Math.sin(Math.PI * clamp((u - 0.5) / 0.5, 0, 1));
				const fk = -p.skill.side * Math.cos(p.dir || 0) * (r.mir || 1) > 0 ? 1 : 0, sg = fk ? 1 : -1;   // fk: the foot on the side he fakes to
				// (trick: one foot taken off the stride and put where the trick wants it, in his own frame, after the gait below)
				const ein = smooth3(clamp(u / 0.12, 0, 1)), out = (i, k) => { r.sh[i].rotation.x += OUT3(i) * k; };
				go.calm = ein * smooth3(clamp((1 - u) / 0.15, 0, 1));
				if (p.skill.kind === "stepover") {
					// The leg starts across his body, goes out round the front of the ball and lands wide on the fake side.
					const s = clamp(u / 0.6, 0, 1), sw = Math.sin(Math.PI * s), b3 = Math.sin(Math.PI * clamp((u - 0.6) / 0.4, 0, 1));
					go.trick = { i: fk, x: 2 + 6 * sw, y: ANK3 + 0.4 + 3.4 * sw, z: sg * (HIP_W3 + lerp3(-3.2, 4.5, smooth3(s))), toe: -0.3 * sw, w: ein * (1 - smooth3(clamp((u - 0.6) / 0.25, 0, 1))) };
					go.crouch += 1.6 * sw;
					r.hips.rotation.y += 0.7 * sg * sw; r.chest.rotation.x += 0.2 * sg * sw; r.root.rotation.x += 0.32 * sg * sw - 0.3 * sg * b3;
					out(1 - fk, 0.9 * sw); out(fk, 0.45 * sw);
				} else if (p.skill.kind === "feint") {
					// A hard step out to the fake side, the shoulder dropped over it, the far arm flung out; then off the other way.
					const s = clamp(u / 0.5, 0, 1);
					go.trick = { i: fk, x: 2.5, y: ANK3 + 1.8 * Math.sin(Math.PI * s), z: sg * (HIP_W3 + 5.5 * smooth3(s)), toe: 0, w: ein * (1 - smooth3(clamp((u - 0.6) / 0.25, 0, 1))) };
					go.crouch += 2.0 * b; r.chest.rotation.x += 0.35 * sg * b; r.root.rotation.x += 0.4 * sg * b - 0.34 * sg * b2; r.neck.rotation.x -= 0.2 * sg * b;
					out(1 - fk, 1.0 * b); out(fk, 0.3 * b);
				} else {
					// The sole reached out onto the ball and rolled back under him, arms out for balance; then the hips turned away.
					const s = clamp(u / 0.55, 0, 1), rc = Math.sin(Math.PI * Math.pow(s, 0.6));
					go.trick = { i: 1 - fk, x: 2 + 7 * rc, y: ANK3 + 0.6 + 2.8 * rc, z: (fk ? -1 : 1) * HIP_W3 * 0.6, toe: 0.35 * rc, w: ein * (1 - smooth3(clamp((u - 0.55) / 0.2, 0, 1))) };
					go.crouch += 0.4 * b; r.spine.rotation.z -= 0.15 * b;   // (the stop already sits him back: the chest stays over the ball)
					out(0, 0.7 * b); out(1, 0.7 * b);
					r.hips.rotation.y -= 0.8 * sg * b2; r.chest.rotation.y -= 0.4 * sg * b2;
				}
			}
			// Racing for a loose ball (30 raceDuel): shoulder to shoulder, leaning into the other man with that arm out a
			// little; or losing the race, an arm reaching out to his shirt.
			const dw = p.duelWith, brg = p.barge > 0 && dw ? smooth3(clamp(p.barge / 6, 0, 1)) * smooth3(clamp((24 - p.barge) / 4, 0, 1)) * clamp((46 - Math.hypot(dw.x - p.x, dw.y - p.y)) / 14, 0, 1) : 0,   /* (not leaning on a man who has gone) */ tg = p.tug > 0 && dw ? smooth3(clamp(p.tug / 5, 0, 1)) * smooth3(clamp((18 - p.tug) / 3, 0, 1)) : 0;
			if (brg > 0 || tg > 0) {
				const rel = wrap(Math.atan2(dw.y - p.y, dw.x - p.x) - (p.dir || 0)), i = rel * (r.mir || 1) > 0 ? 1 : 0, sg = i ? 1 : -1;   // i: his arm on the other man's side
				if (brg > 0) { r.root.rotation.x += 0.3 * sg * brg; r.chest.rotation.x += 0.18 * sg * brg; r.sh[i].rotation.x += OUT3(i) * 0.6 * brg; r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.1, brg); go.crouch += 0.8 * brg; }
				go.calm = Math.max(go.calm || 0, brg, tg);
				if (tg > 0) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 1.3, tg); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.3, tg); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.35, tg); r.chest.rotation.y += 0.35 * sg * tg; r.root.rotation.x -= 0.1 * sg * tg; }
			}
			// Shielding: on the ball, slow, a man at his shoulder or behind: low, and the arm on that side out to hold him off.
			let sw = 0, side = 1;
			if (o === p && !gk) {
				let near = null, nd = 1e9;
				for (const q of players) { if (q.team !== p.team && q.role !== "gk") { const d = dist(p, q); if (d < nd) { nd = d; near = q; } } }
				if (near) {
					const rel = wrap(Math.atan2(near.y - p.y, near.x - p.x) - (p.dir || 0));
					sw = clamp((32 - nd) / 10, 0, 1) * clamp((Math.abs(rel) - 0.9) / 0.4, 0, 1) * clamp((0.7 - a) / 0.3, 0, 1);
					side = rel * (r.mir || 1) > 0 ? 1 : 0;   // which of his arms faces the man (the pitch can be mirrored)
				}
			}
			p.shieldW = (p.shieldW || 0) + (sw - (p.shieldW || 0)) * 0.15;
			p.shieldSide = sw > 0 ? side : (p.shieldSide ?? 1);
			const S2 = p.shieldW;
			if (S2 > 0.02) {
				const i = p.shieldSide;
				r.spine.rotation.z -= 0.12 * S2; r.chest.rotation.y += (i ? -1 : 1) * 0.25 * S2;
				go.crouch += 1.1 * S2; go.wide += 0.7 * S2;
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.95, S2); r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.15, S2); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.35, S2);
			}
		}
		// The keeper on his toes when the ball is near: knees bent, feet apart, hands ready (the arms below).
		// Shuffling across his goal he stays in it; with a shot coming (gkThreat3) he sets: lower, wider, hands ready, however
		// far out it is struck from. Not with the ball in his hands. Going into a dive he loads out of it, and comes
		// back to it as he gets up.
		const threat = gk && !rm && p.team >= 0 ? gkThreat3(p) : 0;
		const mine = ball && ball.owner === p, got = mine && p.gotAt !== undefined ? frame - p.gotAt : mine ? 99 : -1;
		const gSet = gk && !down && jump <= 0 && fall < 0 && !(p.kickA > 0) && !(p.windUp > 0) ? Math.max(ballNear, threat) * (1 - 0.85 * a * (1 - shuf)) * (dv ? 1 - smooth3(clamp((dv.T + 12) / 4, 0, 1)) + smooth3(clamp((dv.T - 25) / 4, 0, 1)) : 1) * (got >= 0 ? 1 - smooth3(clamp(got / 12, 0, 1)) : 1) : 0;   // (with the ball safely in his hands he straightens up)
		if (gSet > 0) { go.crouch += (2.3 + 0.9 * threat) * gSet; go.back += 1.0 * gSet; go.wide += (1.3 + 0.4 * threat) * (1 - shuf * clamp(a * 2, 0, 1)) * gSet; go.toe[0] -= 0.15 * gSet; go.toe[1] -= 0.15 * gSet; }   // up on the balls of his feet
		if (dv) { const bump = Math.sin(Math.PI * dv.u) * (0.45 + 0.55 * dv.lay) * (dv.lay + (1 - dv.lay) * smooth3(clamp((dv.T - 5) / 3, 0, 1)));   /* (a leap at a high ball: stretched out in the air, the legs only giving once he is down; they folded up under him in the air, like a frog) */ go.crouch += 2.4 * dv.load + 4.2 * bump * (1 - dv.up * 0.5); go.wide += 1.2 * dv.load + 1.5 * bump; go.back += 1.2 * bump; }   // loading the legs to spring; knees under him as he gets up
		// A ball coming to him that he takes standing (no dive): the gloves go to it; low, he gets down behind it.
		// (svf: the ball just saved and still on its way in to his gloves, 27 saveFlight: they stay on it.)
		const svf = gk && ball && ball.saved && ball.saved.by === p && !replayOn() && !odr ? saveFlight(Math.max(0.01, frame - ball.saved.at - animLag)) : null, svOn = svf && svf.over < 1.5 ? svf : null;
		const cl = gk && !rm && !dv && fall < 0 && !down ? claimAir3(p) : null;
		const catchW = gk && !dv && !rm && fall < 0 && !down && jump <= 0 && !cl ? (svOn ? 1 : gAim && gAim.t <= 10 && gAim.d < 26 && ball.lastBy && ball.lastBy.team !== p.team && inHands(p) ? smooth3(clamp(1.15 - gAim.t / 9, 0, 1)) : 0) : 0;
		const catchH = svOn ? svOn.z * Z3 / figScale3(p) + 2 : gAim ? gAim.h : 0;
		if (catchW > 0) { const low = clamp((13 - catchH) / 11, 0, 1) * catchW; go.crouch += 4.5 * low; go.back += 1.4 * low; r.spine.rotation.z -= 0.5 * low; }
		if (go.back) { r.hips.position.x -= go.back; r.hips.rotation.z -= 0.11 * go.back; }
		// The legs: each foot set down and carried through (see gait3), the hips as high as the planted feet allow.
		const lk = p.legK === undefined ? 1 : p.legK;   // held back by a man or on the ring: the legs show where he really went
		// (all but still, his feet still: the speed the stride is drawn from eases to nothing under 0.14 rather than being cut
		// off at 0.11, where the boots were thrown a step out or back in one picture as he set off or came to a stand)
		const gk0 = rm ? 0 : lk * smooth3(clamp((spd - 0.06) / 0.08, 0, 1));
		const G = r.gait = gait3(gk0 < 1 ? Object.assign(Object.create(p), { vx: (p.vx || 0) * gk0, vy: (p.vy || 0) * gk0 }) : p, ph, dir, r.mir || 1, go);
		plantFeet3(r, p, G, x, z, dir, rm || p.cerP || thr >= 0 || kneel > 0 ? 0 : lockF);   // (lockF: a player in the match, not a medic, a mascot or a man on the bench)
		legsTo3(r, G);
		// Each touch on the run: the left boot, coming through low (the touch is timed to it, 27 syncOwnedBall),
		// goes to the ball itself, the laces behind its middle, and knocks it on: in a little before, through it
		// and on a little after. (The ball is at the boot then; between touches it runs out ahead and comes back.)
		if (!rm && ball && ball.owner === p && !acting && p.touchPh !== undefined && a > 0.2 && !G.feet[0].st) {
			const u = p.touchPh > 0.5 ? p.touchPh - 1 : p.touchPh, tap = smooth3(clamp(1 - Math.abs(u + 0.02) / 0.14, 0, 1)), f = G.feet[0];
			if (tap > 0) {
				const m = r.mir || 1, sc = figScale3(p), c = Math.cos(dir), s = Math.sin(dir), dx = (m < 0 ? FW - ball.x : ball.x) - x, dz = ball.y - z;
				const bf = (dx * c + dz * s) / sc, bs = (-dx * s + dz * c) / sc, br = (G3.ballR || 2.6) / sc;
				if (bf > 2 && bf < 24) {
					const ax = clamp(bf - br - 1.3, f.x - 1, f.x + 7);
					footTo3(r, 0, lerp3(f.x, ax, tap), Math.max(ANK3, lerp3(f.y, ANK3 + 0.35, tap)), lerp3(f.z, clamp(bs, f.z - 2.5, f.z + 2.5), tap * 0.7), lerp3(f.toe || 0, -0.25, tap));
				}
			}
		}
		// Recorded movement over the coded run, for the players (not standing, where the coded stance and its
		// gestures stay, nor in an action, a fall, a dive, a celebration or shielding the ball).
		if (!rm && !acting && cel <= 0 && kneel <= 0 && fall < 0 && dive < 0 && !down && !gk && a > 0.06 && p.team >= 0 && p.role !== "staff" && !(p.shieldW > 0) && !(p.headHands > 0) && !(p.fistPump > 0) && !(p.moan > 0) && !(p.sorry > 0) && !(p.hug > 0) && !(p.flare > 0)) {   // not over a gesture: hands on the head, a fist pump, a hug, a flare-up
			const ms = (r.mir || 1) > 0 ? 0 : 1;
			const fwd = spd > 0.05 ? ((p.vx || 0) * Math.cos(p.dir || 0) + (p.vy || 0) * Math.sin(p.dir || 0)) / spd : 1;   // (in the simulation's own frame) the loops run forward: none of it backpedalling or sidestepping
			if (animLand3[ms] !== null) { animPose3D(r, a, ph, (1 - (go.calm || 0)) * (1 - shuf) * (1 - 0.8 * clamp(plant, 0, 1)) * (1 - sulk) * clamp((fwd - 0.55) / 0.35, 0, 1) * clamp((a - 0.08) / 0.2, 0, 1), idle, G, 1 - clamp(Math.abs(bank) / 0.3, 0, 1)); }   // faded in as he gets going, so the coded stance and its arms hold while he barely moves
		}
		// A trick's own foot (above): off the stride and onto the trick's path, eased in and out.
		if (go.trick) { const t = go.trick, f = G.feet[t.i]; footTo3(r, t.i, lerp3(f.x, t.x, t.w), Math.max(ANK3, lerp3(f.y, t.y, t.w)), lerp3(f.z, t.z, t.w), lerp3(f.toe || 0, t.toe, t.w)); }
		if (!rm && !acting && cel <= 0 && !down && p.team >= 0 && p.role !== "staff" && state === "play") {
			const o = ball && ball.owner;
			// Receiving: the first few frames after a pass reaches him (p.recvK, chosen in gainBall). On the
			// chest he leans back, arms out; on the thigh the knee comes up to waist height; under the sole the
			// foot reaches forward, toes up; with the inside of the foot the leg turns out to cushion it; turning,
			// the hips open toward goal as the foot drags it round; a heavy touch, he lunges after it.
			// Getting ready for it: a pass on its way to him (meant for him, his team's, not a shot), the last ten frames
			// before it reaches him he is already into the shape he will take it with, from how high it will be when it
			// arrives (on the chest, the thigh, or the foot out to meet it); the pose is fullest as the ball meets him and
			// eases off after (the give that cushions it), where it used to start only once he had it, peaking ten frames late.
			let pre = 0, preK = "inside", inT = 99;
			if (!o && ball && !ball.shot && ball.lastBy && ball.lastBy !== p && ball.lastBy.team === p.team && (ball.intended === p || (typeof receiver !== "undefined" && receiver === p))) {
				const dx = p.x - ball.x, dy = p.y - ball.y, d = Math.hypot(dx, dy), cl = ((ball.vx || 0) * dx + (ball.vy || 0) * dy) / Math.max(d, 1);
				if (cl > 0.5) {
					inT = d / cl;
					const zt = Math.max(0, (ball.z || 0) + (ball.vz || 0) * inT - 0.5 * GRAV * inT * inT);
					preK = zt >= 26 ? "chest" : zt >= 11 ? "thigh" : Math.hypot(ball.vx || 0, ball.vy || 0) < 7 && (build(p).seed < 0.4 || tr(p, "playmaker")) ? "sole" : "inside";   // (as recvKind will choose, bar the odd heavy touch)
					pre = smooth3(clamp(1 - (inT - 1) / 9, 0, 1));
				}
			}
			const own = o === p, K = own ? p.recvK || (p.recv === 2 ? "chest" : "inside") : preK, win = K === "chest" || K === "thigh" ? 22 : 18;
			const since = p.recv && p.gotAt !== undefined ? frame - p.gotAt : 99, rk = own ? (since < win ? 1 - smooth3(clamp((since - 1) / (win - 1), 0, 1)) : 0) : pre;
			if (rk > 0 && (own || pre > 0)) {
				const f = build(p).left ? 0 : 1;
				if (K === "chest") {
					r.spine.rotation.z += 0.36 * rk; r.neck.rotation.z -= 0.3 * rk;   // measured: +z on the spine takes the head back, -z on the neck tips the chin down to the ball
					for (let i = 0; i < 2; i++) { r.kn[i].rotation.z -= 0.22 * rk; r.sh[i].rotation.x += OUT3(i) * 0.8 * rk; r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.1, rk); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.5, rk); }
				} else if (K === "thigh") {
					r.hip[f].rotation.z += 1.25 * rk; r.kn[f].rotation.z -= 1.35 * rk; r.an[f].rotation.z += 0.2 * rk; r.kn[1 - f].rotation.z -= 0.2 * rk;
					r.spine.rotation.z += 0.1 * rk; r.neck.rotation.z -= 0.3 * rk;
					for (let i = 0; i < 2; i++) { r.sh[i].rotation.x += OUT3(i) * 0.6 * rk; }
				} else if (K === "sole") {
					r.hip[f].rotation.z += 0.85 * rk; r.kn[f].rotation.z -= 0.4 * rk; r.an[f].rotation.z += 0.6 * rk; r.kn[1 - f].rotation.z -= 0.15 * rk;
					r.spine.rotation.z += 0.05 * rk; r.neck.rotation.z -= 0.25 * rk;
					for (let i = 0; i < 2; i++) { r.sh[i].rotation.x += OUT3(i) * 0.35 * rk; }
				} else if (K === "heavy") {
					r.hip[f].rotation.z += 0.95 * rk; r.kn[f].rotation.z -= 0.25 * rk; r.an[f].rotation.z += 0.1 * rk; r.kn[1 - f].rotation.z -= 0.3 * rk;
					r.spine.rotation.z -= 0.2 * rk;   // lunging forward after it
					for (let i = 0; i < 2; i++) { r.sh[i].rotation.x += OUT3(i) * 0.65 * rk; }
				} else {
					r.hip[f].rotation.z += 0.65 * rk; r.kn[f].rotation.z -= 0.8 * rk; r.an[f].rotation.z += 0.3 * rk; r.spine.rotation.z += 0.08 * rk; r.neck.rotation.z -= 0.2 * rk;
					r.hip[f].rotation.y += OUT3(f) * 0.75 * rk;   // the leg turned out: the inside of the boot to the ball
					for (let i = 0; i < 2; i++) { r.sh[i].rotation.x += OUT3(i) * 0.4 * rk; }
					if (K === "turn" && p.turnTo !== undefined) {
						const tw = -Math.sign(Math.atan2(Math.sin(p.turnTo - (p.dir || 0)), Math.cos(p.turnTo - (p.dir || 0)))) * (r.mir || 1);
						r.hips.rotation.y += 0.5 * tw * rk; r.chest.rotation.y += 0.35 * tw * rk; r.neck.rotation.y += 0.3 * tw * rk;
					}
				}
			}
		}
		// Checking his shoulder: off the ball while his side has it (or a pass is on its way to him), a quick look over
		// one shoulder every two or three seconds, then the other, to see who is round him before it comes; twice as
		// often with the ball coming to him. Each man on his own clock.
		if (!rm && !acting && cel <= 0 && !down && fall < 0 && !gk && p.team >= 0 && p.role !== "staff" && state === "play" && freeze <= 0 && ball && ball.owner !== p) {
			const mate = ball.owner && ball.owner.team === p.team, coming = !ball.owner && ball.lastBy && ball.lastBy.team === p.team && (ball.intended === p || (typeof receiver !== "undefined" && receiver === p));
			const near = Math.hypot((ball.x || 0) - p.x, (ball.y || 0) - p.y) < 420;
			if ((mate || coming) && near) {
				const sd = p.build ? p.build.seed : 0.5, P = Math.round((coming ? 0.5 : 1) * (120 + 70 * sd)), c = frame + Math.round(sd * 997), ph = c % P;
				const look = ph < 18 ? Math.sin(Math.PI * ph / 18) : 0, side = Math.floor(c / P) % 2 ? 1 : -1;
				if (look > 0) { r.neck.rotation.y += side * 0.7 * look; r.chest.rotation.y += side * 0.35 * look; }   // (more of it from the chest: a big twist of the neck alone opened the join at its foot in close-up)
			}
		}
		// Turning: the head and then the chest come round first, the hips follow.
		if (!rm && lead && fall < 0 && dive < 0 && !down) { r.chest.rotation.y += lead * 0.35; r.neck.rotation.y += lead * 0.3; }
		if (gSet > 0) {
			// Hands ready: in front of his hips and apart, elbows bent, not held out stiff in front of him.
			const g = gSet;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.5, g); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * (0.4 + 0.15 * threat), g); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.1 - 0.2 * threat, g); r.ha[i].rotation.y = lerp3(r.ha[i].rotation.y, -OUT3(i) * 0.7, g); }
			r.spine.rotation.z -= (0.2 + 0.08 * threat) * g; r.neck.rotation.z += 0.2 * g;
		}
		// Getting set while you hold the key (kickGather3): the shoulders wound back on the kicking side
		// against the hips, eyes down, a lean in, the other arm out for balance. Set before the kick block,
		// so the backswing takes it over from here without a jump.
		const gth = rm || jump > 0 || down || fall >= 0 ? 0 : kickGather3(p);
		if (gth > 0) {
			const g = smooth3(gth), kf = p.build && p.build.left ? 0 : 1, pl = 1 - kf, sk = kf ? 1 : -1;
			r.chest.rotation.y += sk * 0.22 * g; r.hips.rotation.y -= sk * 0.1 * g;
			r.spine.rotation.z -= 0.12 * g; r.neck.rotation.z -= 0.16 * g;
			r.sh[pl].rotation.x = lerp3(r.sh[pl].rotation.x, OUT3(pl) * 0.85, g); r.sh[pl].rotation.z = lerp3(r.sh[pl].rotation.z, 0.35, 0.7 * g); r.el[pl].rotation.z = lerp3(r.el[pl].rotation.z, 0.7, g);
			r.sh[kf].rotation.x = lerp3(r.sh[kf].rotation.x, OUT3(kf) * 0.45, g); r.sh[kf].rotation.z = lerp3(r.sh[kf].rotation.z, -0.2, 0.6 * g);
		}
		// Kicking (see kickPose3): the standing foot beside the ball, the leg back, through the ball on the
		// frame it goes and up after it; the arms open for balance, the hips wind and unwind against the
		// shoulders, over the ball for a drive, back under it for a chip or a clearance.
		const kp = rm || jump > 0 || down ? null : kickPose3(r, p, G, x, z, dir);
		if (kp) {
			const { kf, pl, sk, pow, bw, fw, S } = kp, u = 1 - kp.w, sw = r.hip[kf].rotation.z;
			r.hips.rotation.y += sk * (-0.34 * bw + 0.4 * fw) * u; r.chest.rotation.y -= sk * (-0.22 * bw + 0.3 * fw) * u;
			r.spine.rotation.z = lerp3(r.spine.rotation.z, S.lean * (0.6 + 0.4 * pow) * (0.5 + 0.5 * Math.max(bw, fw)) - 0.08, u);
			r.root.rotation.x -= sk * (S.side || 0) * 0.55 * fw * u;   // a volley: leaning away from the leg as it comes round
			r.neck.rotation.z -= 0.18 * u;   // eyes down on the ball
			// A drive is struck over the ball, the chest staying over it as the leg follows through (leaning back is what
			// skies it); the arm across from the kicking leg is flung out wide and up on the backswing for balance and
			// comes round as the hips turn through.
			if (kp.kind === "drive" || kp.kind === "dip") { r.spine.rotation.z -= 0.28 * Math.max(fw, 0.4 * bw) * u * (0.6 + 0.4 * pow); r.neck.rotation.z += 0.1 * fw * u; }
			const fling = bw * u * (0.6 + 0.4 * pow);
			r.sh[pl].rotation.x += OUT3(pl) * 0.55 * fling; r.sh[pl].rotation.z += 0.3 * fling; r.el[pl].rotation.z -= 0.25 * fling;
			r.sh[kf].rotation.z -= 0.25 * fling;
			r.sh[pl].rotation.z = lerp3(r.sh[pl].rotation.z, 0.25 + 0.45 * clamp(sw, -0.5, 1.5) * 0.6 + 0.35 * bw, u); r.sh[pl].rotation.x = lerp3(r.sh[pl].rotation.x, OUT3(pl) * (0.45 + 0.45 * pow), u);
			r.sh[kf].rotation.z = lerp3(r.sh[kf].rotation.z, -0.35 * clamp(sw, 0, 1.6) - 0.1, u); r.sh[kf].rotation.x = lerp3(r.sh[kf].rotation.x, OUT3(kf) * (0.4 + 0.55 * pow * (0.5 + 0.5 * Math.max(bw, fw))), u);
			r.el[kf].rotation.z = lerp3(r.el[kf].rotation.z, 0.5, u); r.el[pl].rotation.z = lerp3(r.el[pl].rotation.z, 0.75, u);
		}
		// A throw-in: ball over the head, arching back, then whipping forward.
		if (thr >= 0) {
			// (from the wind-up, arms back behind his head: a beat held there, then the whip over the top, the ball let go
			// above his head, the hands following through out in front)
			const back = thr < 0.15 ? 1 : 1 - (thr - 0.15) / 0.85, fwd = thr > 0.15 ? 1 : 0;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = 3.05 - 1.6 * (1 - back) * fwd; r.sh[i].rotation.x = OUT3(i) * 0.14; r.el[i].rotation.z = 1.5 * back + 0.1; }   // up over his head (forward through to overhead), the ball behind it, then whipped forward; past horizontal OUT3 brings the hands in, to the ball
			r.spine.rotation.z = 0.42 * back - 0.25 * (1 - back) * fwd;
			r.hip[1].rotation.z = 0.3; r.kn[1].rotation.z = -0.3; r.hip[0].rotation.z = -0.3;
		}
		// Going up for a ball in the air (aerial3): he gathers, takes off to be at the top as it arrives,
		// arms up and out for leverage, head cocked back, then snaps his neck through it (down at goal,
		// up and away for a clearance) and lands on bent knees. A ball under his head, he stoops to it.
		const air = rm || down || dive >= 0 || fall >= 0 || cel > 0 || state !== "play" && !replayOn() ? null : aerial3(p, figScale3(p));
		if (air) {
			const up = air.up, g = air.gather, l = air.land, st = air.stoop, sc = figScale3(p);
			y += air.y * sc - (1.6 * g + 1.8 * l + 2.4 * st) * sc;
			for (let i = 0; i < 2; i++) {
				r.kn[i].rotation.z -= 0.75 * g + 0.8 * l + 0.6 * st + (0.55 + (i ? 0.45 : 0)) * up; r.hip[i].rotation.z += 0.35 * g + 0.4 * l + 0.3 * st + (i ? 0.55 : 0.12) * up;
				r.an[i].rotation.z += 0.4 * g + 0.4 * l - 0.35 * up;
				const armOut = 1.5 * up + 0.5 * st, armUp = 0.45 * up - 0.7 * g;
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * armOut, Math.min(1, up + st + g)); r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, armUp, Math.min(1, up + g)); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.9, up);
			}
			const snap = smooth3(clamp((1.5 - air.t) / 3, 0, 1)) * (1 - smooth3(clamp((-air.t - 5) / 6, 0, 1))), cock = clamp(air.t / 6, 0, 1) * (up + st) * (1 - snap);
			const goal = air.mine ? !!ball.shot : air.att;
			// His own header, by what he did with it (30, p.headK): headed down he nods hard through it; a
			// flick-on is no nod at all, he stays tall and lets it skim on off the top of his head, chin up.
			const hk = air.mine ? p.headK : null, flick = hk === "flick";
			r.spine.rotation.z += 0.22 * cock - (flick ? -0.1 : goal ? 0.45 : 0.28) * snap * Math.max(up, st, 0.5) - 0.85 * st;
			r.neck.rotation.z += 0.32 * cock - (flick ? -0.3 : hk === "down" ? 0.75 : goal ? 0.55 : 0.05) * snap + 0.35 * st;
		}
		// Up for a header: legs tucked, arms out, the head snaps forward at the top.
		if (jump > 0 && !air && state !== "play") {   // a celebration hop (a header's jump is timed from the ball above, a keeper's claim from claimAir3)
			y += jump * 6;   // a hop of joy, a foot or so off the grass (13 before: as high as a header's leap)
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = 0.2 * jump + (i ? 0.15 : -0.06) * jump; r.kn[i].rotation.z = -0.65 * jump; r.sh[i].rotation.x = OUT3(i) * 2.2 * jump; r.sh[i].rotation.z = -0.5 * jump; r.el[i].rotation.z = 0.35; }
			r.spine.rotation.z = 0.2 * jump - 0.35 * Math.max(0, jump - 0.75) * 4;
			r.neck.rotation.z = 0.3 * jump - 0.9 * Math.max(0, jump - 0.8) * 5;
		}
		// Sliding in (slidePose3): down on his left hip, that leg folded flat on the grass, the other out at the
		// ball, a hand on the turf behind him. He drops into it over the first frames, and once it is over
		// (slideCd / lungeCd run on) he gets back up off the grass: from the slide to a crouch, then to his feet.
		// rest: how far his height is taken from what touches the grass (grassLow3) instead of from his feet.
		const slideT = p.slideAI > 0 ? 1 - p.slideAI / 12 : down ? 1 - p.lunge / 14 : -1;
		const gu = getUp3(p, down), getUp = fall < 0 && dive < 0 ? gu : 0;
		let rest = 0;
		if (down) {
			rest = rm ? 1 : smooth3(clamp(slideT / 0.22, 0, 1));
			slidePose3(r, rest);
		} else if (getUp > 0) {
			const w = smooth3(clamp(getUp, 0, 1));
			r.root.rotation.z = 0.75 * w * w; y -= 3.2 * w;
			for (let i = 0; i < 2; i++) { r.kn[i].rotation.z -= (i ? 0.6 : 1.3) * w; r.hip[i].rotation.z += (i ? 0.3 : 0.8) * w; }
			r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, -1.2, w); r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, -0.4, w); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 0.3, w);   // a hand pushing off the turf
			r.spine.rotation.z -= 0.3 * w;
			slidePose3(r, smooth3(clamp((getUp - 0.5) / 0.5, 0, 1)));   // the first frames: still coming out of the slide
			rest = smooth3(clamp(getUp / 0.3, 0, 1));
		}
		// Challenges on his feet, and shoulder to shoulder (challenge3): leaning in, the near leg poking at the
		// ball; and the man who lost it stumbling.
		if (!down && getUp <= 0 && fall < 0 && dive < 0 && !kp && !air && cel <= 0 && p.team >= 0 && p.role !== "staff" && !rm) {
			const ch = challenge3(p, x, z, dir, r.mir || 1);
			if (ch) {
				const sd = ch.side, i = sd > 0 ? 1 : 0;
				r.root.rotation.x += sd * (0.12 * ch.lean + 0.22 * ch.shove); r.chest.rotation.x += sd * 0.15 * (ch.lean + ch.shove);
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.55, Math.max(ch.lean, ch.shove)); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.1, ch.shove);
				if (ch.poke > 0) { r.hip[i].rotation.z += 0.75 * ch.poke; r.kn[i].rotation.z = lerp3(r.kn[i].rotation.z, -0.2, ch.poke); r.an[i].rotation.z += 0.3 * ch.poke; r.spine.rotation.z -= 0.25 * ch.poke; y -= 1.2 * ch.poke; }
				if (ch.stumble > 0) { r.spine.rotation.z -= 0.45 * ch.stumble; y -= 1.5 * ch.stumble; for (let k = 0; k < 2; k++) { r.kn[k].rotation.z -= 0.45 * ch.stumble; r.sh[k].rotation.x = lerp3(r.sh[k].rotation.x, OUT3(k) * 1.0, ch.stumble); r.sh[k].rotation.z = lerp3(r.sh[k].rotation.z, 0.6, ch.stumble); } }
			}
		}
		// The keeper's distribution from his hands (gkHand3): an overarm throw, a roll along the grass, a punt.
		const gh = gk && !rm && dive < 0 && fall < 0 ? gkHand3(p) : null;
		if (gh) {
			const t = gh.k, a2 = OUT3(1), thr = smooth3(clamp(t / 4, 0, 1)), back = 1 - thr, rel2 = 1 - smooth3(clamp((t - 6) / 8, 0, 1)) * (t >= 0 ? 1 : 0);
			if (gh.kind === "throw") {
				r.sh[1].rotation.z = lerp3(lerp3(r.sh[1].rotation.z, -2.4, back), 1.4, thr) * rel2 + r.sh[1].rotation.z * (1 - rel2); r.sh[1].rotation.x = a2 * 0.35 * rel2; r.el[1].rotation.z = 0.25 + 0.6 * back * (1 - thr);
				r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 0.9 * (back + thr * 0.5), rel2); r.chest.rotation.y += (0.45 * back - 0.4 * thr) * rel2; r.spine.rotation.z += (0.18 * back - 0.3 * thr) * rel2;
			} else if (gh.kind === "roll") {
				r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, lerp3(-0.9 * back, 0.7, thr), rel2); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 0.1, rel2);
				r.spine.rotation.z -= 0.65 * Math.max(back, thr) * rel2; y -= 3 * Math.max(back, thr) * rel2; r.kn[0].rotation.z -= 1.0 * Math.max(back, thr) * rel2; r.hip[0].rotation.z += 0.9 * Math.max(back, thr) * rel2;
			} else {
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.9 * back * (1 - thr), rel2); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * (0.3 + 0.7 * thr), rel2); }   // the ball held out, dropped, arms out as he swings through it
			}
		}
		// The keeper's dive (divePose3): he loads and drives off the near leg, the far knee coming up and across, and
		// is laid out toward the ball at full stretch as it arrives, the gloves at it (set at the end, once he is
		// placed); then down on his side, the top knee drawn up, the ball gathered in if he has it; then up: knees
		// under him, a hand on the turf, and on to his feet.
		if (dv) {
			const sc = figScale3(p), nr = dv.side > 0 ? 1 : 0, fr = 1 - nr, ex = dv.ext, lie = dv.down * (1 - dv.up);
			r.root.rotation.x = dv.side * dv.th; r.root.rotation.z = -0.15 * ex * (1 - dv.up);   // a little forward, attacking the ball rather than falling back
			y += (dv.lift + 0.7 * dv.lay * Math.sin(Math.PI * clamp(dv.T / 9, 0, 1))) * sc;   // (coming down: the under elbow meets the grass, not goes through it)
			ox += (dv.fwd * Math.cos(dir) - dv.slide * Math.sin(dir)) * sc; oz += (dv.fwd * Math.sin(dir) + dv.slide * Math.cos(dir)) * sc;
			const hold = dv.caught ? smooth3(clamp(dv.T / 5, 0, 1)) : 0, legs = ex * (1 - smooth3(clamp((dv.u - 0.45) / 0.3, 0, 1))), tuck = smooth3(clamp(dv.u / 0.35, 0, 1)) * dv.lay;
			const to = (o, k, v, w) => { o.rotation[k] = lerp3(o.rotation[k], v, w); };
			// the near leg: straight as it drives him off, eased as he lies, folded under him to get up
			to(r.hip[nr], "z", lerp3(lerp3(0.08, 0.3, lie), 1.05, tuck), legs); to(r.kn[nr], "z", -lerp3(lerp3(0.1, 0.55, lie), 1.75, tuck), legs); to(r.hip[nr], "x", 0, legs);
			// the far leg: the knee driven up and across, then resting bent on top
			to(r.hip[fr], "z", lerp3(lerp3(1.0, 0.65, lie), 1.1, tuck), legs); to(r.kn[fr], "z", -lerp3(lerp3(1.3, 1.0, lie), 1.75, tuck), legs); to(r.hip[fr], "x", (fr ? 1 : -1) * 0.3 * (1 - lie), legs);
			for (let i = 0; i < 2; i++) { to(r.an[i], "z", -0.45, legs); to(r.an[i], "x", 0, legs); }
			// the arms: thrown up toward the ball (the gloves themselves are put on it below); gathered in if he
			// holds it; else down to the turf, the near hand pushing him up
			const reach = smooth3(clamp((dv.T + 9) / 5, 0, 1)), after = dv.caught ? hold : smooth3(clamp((dv.T - 3) / 7, 0, 1));
			for (let i = 0; i < 2; i++) {
				to(r.sh[i], "z", 2.6, reach); to(r.sh[i], "x", OUT3(i) * 0.25, reach); to(r.el[i], "z", 0.25, reach);
				if (dv.caught) { to(r.sh[i], "z", 1.25, hold); to(r.sh[i], "x", -OUT3(i) * 0.25, hold); to(r.el[i], "z", 1.75, hold); }
				else { to(r.sh[i], "z", i === nr ? 0.5 : 1.0, after); to(r.sh[i], "x", OUT3(i) * (i === nr ? 0.9 : 0.3), after); to(r.el[i], "z", i === nr ? 0.35 : 0.9, after); }
			}
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.1 - 0.2 * hold - 0.35 * Math.sin(Math.PI * dv.u) * dv.lay, Math.max(ex, 0)); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.15, ex * (1 - dv.up));
			r.chest.rotation.x += dv.side * 0.25 * ex * (1 - dv.down);   // the shoulders tipped on toward it
			rest = dv.down * (1 - smooth3(clamp((dv.u - 0.75) / 0.25, 0, 1)));   // down on the grass until his feet are under him
			r.diveGl = !dv.caught && dv.T < 9 ? reach * (1 - smooth3(clamp((dv.T - 2) / 6, 0, 1))) : 0;
		} else { r.diveGl = 0; }
		// The ball in his hands (holdW3): gathered in to his chest, forearms up under it, elbows in (not up by his face),
		// and while he holds it his head turns as he looks for a man.
		const hw = gk && dive < 0 && fall < 0 && !gh ? holdW3(p) : 0;
		if (hw > 0) {
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.28, hw); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * 0.12, hw); r.sh[i].rotation.y = lerp3(r.sh[i].rotation.y, 0, hw); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 2.0, hw); }
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.04, hw);
			if (!rm && !(p.windUp > 0) && !(p.prepT > 0)) { const g0 = p.gotAt !== undefined ? frame - p.gotAt : 0; r.neck.rotation.y += 0.45 * Math.sin(g0 * 0.045) * smooth3(clamp((g0 - 14) / 16, 0, 1)) * hw; }
		}
		// Coming for a cross (claimAir3): off one foot, the other knee driven up, both hands over his head to it; then down
		// with it into his chest, or both fists up through it for a punch.
		if (cl) {
			const sc = figScale3(p), up = cl.up, kn = cl.knee * (cl.y > 0.3 ? 1 : 0.4), lead = p.build && p.build.left ? 0 : 1;
			y += cl.y * sc;
			r.hip[lead].rotation.z += 1.25 * kn; r.kn[lead].rotation.z -= 1.6 * kn; r.kn[1 - lead].rotation.z -= 0.25 * kn;
			for (let i = 0; i < 2; i++) {
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.85 + 0.25 * cl.punch, up); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * 0.08, up); r.sh[i].rotation.y = lerp3(r.sh[i].rotation.y, 0, up);
				r.el[i].rotation.z = lerp3(r.el[i].rotation.z, cl.punch > 0 ? 0.55 * (1 - cl.punch) : 0.35, up);
			}
			r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.12, up * 0.6); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.35, up);   // eyes up on the ball
		}
		// The wind-up (prep3): a kick's gather and backswing (the kicking thigh back, heel up, the standing knee
		// giving, the other arm out); a keeper's throw cocked back; a throw-in taken back behind the head.
		const pr = dive < 0 && fall < 0 && !down ? prep3(p) : null;
		// A throw-in: he is drawn out behind the touchline, both feet off the pitch (the simulation keeps him on its
		// edge), from when he reaches it until he has let go, then steps back on. Waiting, the ball in both hands at
		// his chest (heldBall3D puts it there); winding up (prep3), up and back behind his head.
		const tw = thr < 0 && fall < 0 && !down ? throwHoldW3(p) : 0;
		if (tw > 0) { p.thrSide = p.y > FH / 2 ? 1 : -1; }
		const tOut = thr >= 0 ? 1 - smooth3(clamp((thr - 0.55) / 0.45, 0, 1)) : tw;
		if (tOut > 0 && p.thrSide) { oz += p.thrSide * 18 * tOut; }
		if (pr) {
			const e = pr.e, kf = p.build && p.build.left ? 0 : 1, pl = 1 - kf;
			if (pr.kick) {
				r.hip[kf].rotation.z = lerp3(r.hip[kf].rotation.z, -0.55, e); r.kn[kf].rotation.z = lerp3(r.kn[kf].rotation.z, -1.55, e); r.an[kf].rotation.z = lerp3(r.an[kf].rotation.z, -0.5, e);
				r.hip[pl].rotation.z += 0.12 * e; r.kn[pl].rotation.z -= 0.35 * e; r.hips.position.y -= 1.1 * e; r.spine.rotation.z -= 0.08 * e;
				if (pr.K !== "keeper-long") { r.sh[pl].rotation.x = lerp3(r.sh[pl].rotation.x, OUT3(pl) * 0.9, e); r.sh[kf].rotation.z = lerp3(r.sh[kf].rotation.z, 0.5, e); }
			} else if (pr.K === "keeper-short") {
				r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, -1.9, e); r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, OUT3(1) * 0.3, e); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 1.1, e);
				r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 1.0, e); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 0.4, e); r.chest.rotation.y += 0.4 * e; r.spine.rotation.z += 0.1 * e;
			} else if (pr.K === "throw-in") {
				// both hands take it up and back behind his head, elbows bent, his back arched, knees giving a little
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 3.05, e); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.14, e); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.6, e); r.kn[i].rotation.z -= 0.25 * e; }
				r.spine.rotation.z += 0.42 * e; r.neck.rotation.z += 0.2 * e; r.hips.position.y -= 0.6 * e;
			}
		}
		// A shot blocked (block3): he flinches into it, turning a shoulder, arms tucked in to his sides, knees giving.
		// A standing tackle won (pokeA): the leg nearest the ball stabs out at it, the knee nearly straight and the
		// toe up, the standing knee giving and the body dropping and leaning in behind it, then back.
		if (p.pokeA > 0 && !gk && !down && fall < 0) {
			const e = rm ? 0.6 : stab3(p), kf = p.build && p.build.left ? 0 : 1, pl = 1 - kf;
			r.hip[kf].rotation.z = lerp3(r.hip[kf].rotation.z, 1.05, e); r.hip[kf].rotation.x = lerp3(r.hip[kf].rotation.x, OUT3(kf) * 0.3, e);
			r.kn[kf].rotation.z = lerp3(r.kn[kf].rotation.z, -0.12, e); r.an[kf].rotation.z = lerp3(r.an[kf].rotation.z, 0.35, e);
			r.hip[pl].rotation.z = lerp3(r.hip[pl].rotation.z, -0.25, e); r.kn[pl].rotation.z = lerp3(r.kn[pl].rotation.z, -0.75, e);
			r.hips.position.y -= 2.6 * e; r.spine.rotation.z -= 0.22 * e; r.chest.rotation.y += (kf ? 1 : -1) * 0.2 * e;
			r.sh[pl].rotation.x = lerp3(r.sh[pl].rotation.x, OUT3(pl) * 0.8, e); r.sh[kf].rotation.z = lerp3(r.sh[kf].rotation.z, -0.5, e);
		}
		// It missed (p.missT): caught on the wrong foot, stretched over the leg that went in, an arm out to stay up.
		if (p.missT > 0 && !gk && !down && fall < 0 && !rm) {
			const m = Math.sin(Math.PI * clamp(1 - p.missT / 16, 0, 1)), pl = p.build && p.build.left ? 1 : 0;
			r.spine.rotation.z -= 0.2 * m; r.root.rotation.x += (pl ? 1 : -1) * 0.12 * m; r.sh[pl].rotation.x = lerp3(r.sh[pl].rotation.x, OUT3(pl) * 1.0, m); r.neck.rotation.y += (pl ? -1 : 1) * 0.3 * m;
		}
		const blk = !gk && !down && fall < 0 && !rm ? block3(p) : 0;
		// Getting in the way of a shot (blockTry3): the leg on that side thrown out across it, the standing knee
		// giving, turned a little side-on, hands held behind him.
		const bt = blk <= 0 && !gk && !down && fall < 0 && !rm && !kp && !(air && air.y > 0) && cel <= 0 && getUp <= 0 && !(p.pokeA > 0) && state === "play" ? blockTry3(p, dir, r.mir || 1) : null;
		if (bt) {
			const w = bt.w, i = bt.side > 0 ? 1 : 0, sg = i ? 1 : -1, f0 = G.feet[1 - i], f1 = G.feet[i];
			r.hips.position.y -= 1.5 * w; r.hips.position.z += sg * 0.8 * w;
			footTo3(r, 1 - i, f0.x, f0.y, f0.z, f0.toe);
			footTo3(r, i, lerp3(f1.x, 2.2, w), f1.y + 3 * w, lerp3(f1.z, sg * (HIP_W3 + 8.5), w), f1.toe + 0.45 * w);
			r.chest.rotation.y += sg * 0.3 * w; r.spine.rotation.z -= 0.08 * w; r.root.rotation.x += sg * 0.1 * w;
			for (let k = 0; k < 2; k++) { r.sh[k].rotation.z = lerp3(r.sh[k].rotation.z, -0.45, w); r.sh[k].rotation.x = lerp3(r.sh[k].rotation.x, -OUT3(k) * 0.15, w); r.el[k].rotation.z = lerp3(r.el[k].rotation.z, 0.7, w); }
		}
		if (blk > 0) {
			const b = blk < 0.2 ? smooth3(blk / 0.2) : 1 - smooth3((blk - 0.2) / 0.8);
			r.chest.rotation.y += 0.5 * b; r.spine.rotation.z -= 0.16 * b; r.neck.rotation.z -= 0.25 * b; y -= 1.2 * b;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.15, b); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * 0.12, b); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.9, b); r.kn[i].rotation.z -= 0.35 * b; r.hip[i].rotation.z += 0.2 * b; }
		}
		// Fouled: he goes down, lies there, then picks himself up.
		if (fall >= 0) {
			const k = fall < 0.22 ? smooth3(fall / 0.22) : fall < 0.62 ? 1 : 1 - smooth3((fall - 0.62) / 0.38);
			r.root.rotation.z = -1.45 * k; r.root.rotation.x = 0.35 * k * Math.sin(idle * 2);
			y += 2.8 * k; rest = k;
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = (0.4 + 0.5 * i) * k; r.kn[i].rotation.z = -(0.9 + 0.6 * i) * k; r.sh[i].rotation.z = (-0.6 + 1.2 * i) * k; r.sh[i].rotation.x = (i ? 1 : -1) * 0.6 * k; r.el[i].rotation.z = 1.2 * k; }
			r.spine.rotation.z = 0.35 * k; r.neck.rotation.z = 0.5 * k;
		}
		// Celebrating: arms up and out; on his knees he arches back and spreads them wide. The scorer may
		// instead fly to the corner like an aeroplane, pump his fist, or kiss the badge; team-mates who
		// reach him hug him.
		const ck = p.celebK | 0, hug = clamp(p.hug || 0, 0, 1) * cel;
		r.shirtHead = ck === 6 && cel > 0.5 && fall < 0;
		if (cel > 0 && fall < 0 && ck === 2) {
			const w = cel, bank = rm ? 0 : Math.sin(idle * 1.6) * 0.22 * a;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.15, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * (1.45 + (i ? 1 : -1) * bank * 0.6), w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.12, w); }   // wings out
			r.root.rotation.x += bank; r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.15, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.2, w);
		} else if (cel > 0 && fall < 0 && ck === 3) {
			// The fist pump: one bent arm driven down hard, again and again, leaning back and roaring.
			const pump = rm ? 0.5 : Math.pow(0.5 + 0.5 * Math.sin(idle * 7), 2), w = cel;
			r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, 1.5 - 1.0 * pump, w); r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, OUT3(1) * 0.2, w); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 1.9 - 0.4 * pump, w);   // the fist up by his face, driven down to his chest
			r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 0.2, w); r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, OUT3(0) * 0.2, w); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 1.5, w);
			r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.18 - 0.12 * pump, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.45, w);
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.x = (i ? 1 : -1) * 0.12 * w; r.kn[i].rotation.z -= 0.25 * w * pump; }
			r.hips.position.y -= 0.8 * w * pump;
		} else if (cel > 0 && fall < 0 && ck === 4) {
			// Kissing the badge: the shirt pulled up to the lips, the other arm pointing to the fans.
			const w = cel, pt = rm ? 0 : Math.sin(idle * 2) * 0.12;
			r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 0.55, w); r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, -OUT3(0) * 0.3, w); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 2.35, w);   // the shirt (badge) up to his lips
			r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, 2.3 + pt, w); r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, -OUT3(1) * 0.3, w); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 0.1, w);   // the other arm up, pointing to the fans
			r.neck.rotation.z = lerp3(r.neck.rotation.z, -0.3, w); r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.08, w);
		} else if (cel > 0 && fall < 0 && ck === 6) {
			// The shirt pulled up over his head: both hands up at the crown holding it, elbows high and wide.
			// Found by search on the rig: the arm raised out to the side (OUT3 on x), turned (OUT3 on y) so the
			// elbow bends the forearm in over the head; hands 2.3 over the head, in front of the face, elbows 2.7 out.
			const w = cel;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.2, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 2.4, w); r.sh[i].rotation.y = lerp3(r.sh[i].rotation.y, OUT3(i) * 1.3, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 2.0, w); }
			r.neck.rotation.z = lerp3(r.neck.rotation.z, -0.2, w);
		} else if (cel > 0 && fall < 0 && ck === 8) {
			// Arms wide to the fans, soaking it in: both arms out level with the shoulders, palms up, chest out, chin up,
			// a slow sway from side to side.
			const w = cel, sway = rm ? 0 : Math.sin(idle * 1.2) * 0.1;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.25 + (i ? -1 : 1) * sway, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 1.55, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.12, w); r.ha[i].rotation.y = lerp3(r.ha[i].rotation.y, -OUT3(i) * 1.2, w); }
			r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.16, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.3, w); r.chest.rotation.y += sway * 0.5 * w;
		} else if (cel > 0 && fall < 0 && ck === 10) {
			// Iconic jump-spin power leap: in the air he tucks and twists, then lands in a wide power stance,
			// arms swept down and back, chest out, roaring at the crowd.
			const w = cel;
			if (jump > 0) {
				const j = clamp(jump / JUMP, 0, 1), spin = rm ? 0 : Math.sin(j * Math.PI) * 1.4;
				r.hips.rotation.y += spin * w;
				for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.2, w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.7, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.1, w); }
				r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.22, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.35, w);
			} else {
				const pulse = rm ? 0 : Math.sin(idle * 4) * 0.05;
				for (let i = 0; i < 2; i++) {
					r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, -0.55 + pulse, w);
					r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.95, w);
					r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.18, w);
					r.hip[i].rotation.x = (i ? 1 : -1) * 0.22 * w;
					r.kn[i].rotation.z -= 0.32 * w;
				}
				r.hips.position.y -= 1.1 * w;
				r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.26, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.42, w);
			}
		} else if (cel > 0 && fall < 0 && ck === 11) {
			// Cupping the ear to the crowd: right hand behind the ear listening to the roar, left arm wide inviting more noise.
			const w = cel, sway = rm ? 0 : Math.sin(idle * 1.8) * 0.1;
			r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, 1.35, w); r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, OUT3(1) * 0.65, w); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 2.35, w);
			r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 0.25 + sway, w); r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, OUT3(0) * 1.45, w); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 0.2, w);
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.08, w); r.neck.rotation.x = lerp3(r.neck.rotation.x, -0.22, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.15, w);
		} else if (cel > 0 && fall < 0 && ck === 12) {
			// Shush to the crowd: right finger raised to the lips, left arm lowered wide, cool swagger lean.
			const w = cel, sway = rm ? 0 : Math.sin(idle * 1.4) * 0.08;
			r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, 1.15, w); r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, -OUT3(1) * 0.28, w); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 2.45, w);
			r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, -0.15 + sway, w); r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, OUT3(0) * 0.65, w); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 0.25, w);
			r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.12, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.08, w); r.chest.rotation.y += sway * 0.4 * w;
		} else if (cel > 0 && fall < 0 && ck === 13) {
			// Acrobatic backflip: full 360-degree tucked flip in the air, then a triumphant wide-arm landing!
			const w = cel;
			if (jump > 0) {
				const jMax = Math.round(JUMP * 1.45), j = clamp(1 - jump / jMax, 0, 1);
				if (!rm) { r.root.rotation.z += j * Math.PI * 2 * w; }
				const tuck = Math.sin(j * Math.PI);
				for (let i = 0; i < 2; i++) {
					r.hip[i].rotation.z = lerp3(r.hip[i].rotation.z, 1.35 * tuck, w);
					r.kn[i].rotation.z = lerp3(r.kn[i].rotation.z, -2.0 * tuck, w);
					r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 1.6, w);
					r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * 0.45, w);
					r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.4 * tuck, w);
				}
				r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.45 * tuck, w);
			} else {
				const bounce = rm ? 0 : Math.abs(Math.sin(idle * 4.5)) * 0.08;
				for (let i = 0; i < 2; i++) {
					r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.35 + bounce, w);
					r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * 0.55, w);
					r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.2, w);
					r.hip[i].rotation.x = (i ? 1 : -1) * 0.16 * w;
					r.kn[i].rotation.z -= 0.22 * w;
				}
				r.hips.position.y -= 0.7 * w;
				r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.22, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.4, w);
			}
		} else if (cel > 0 && fall < 0 && ck === 14) {
			// Rhythmic corner dance: hip sway, alternating high/low arm pumps, knee groove.
			const w = cel, beat = rm ? 0 : Math.sin(idle * 6.5), beat2 = rm ? 0 : Math.cos(idle * 6.5);
			r.hips.position.y -= (0.6 + 0.5 * Math.abs(beat)) * w;
			r.hips.rotation.y += beat * 0.35 * w;
			r.chest.rotation.y -= beat * 0.25 * w;
			r.sh[0].rotation.z = lerp3(r.sh[0].rotation.z, 1.3 + beat * 0.85, w); r.sh[0].rotation.x = lerp3(r.sh[0].rotation.x, OUT3(0) * (0.8 + 0.35 * beat2), w); r.el[0].rotation.z = lerp3(r.el[0].rotation.z, 1.2 - beat * 0.4, w);
			r.sh[1].rotation.z = lerp3(r.sh[1].rotation.z, 1.3 - beat * 0.85, w); r.sh[1].rotation.x = lerp3(r.sh[1].rotation.x, OUT3(1) * (0.8 - 0.35 * beat2), w); r.el[1].rotation.z = lerp3(r.el[1].rotation.z, 1.2 + beat * 0.4, w);
			for (let i = 0; i < 2; i++) { r.kn[i].rotation.z -= (0.28 + (i ? beat : -beat) * 0.18) * w; }
			r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.18 + beat2 * 0.1, w);
		} else if (cel > 0 && fall < 0 && ck === 15) {
			// Bow and salute to the crowd: deep grateful bow followed by raising both arms high to the stands.
			const w = cel, ph = rm ? 0.7 : 0.5 + 0.5 * Math.sin(idle * 1.9);
			const bow = clamp(1 - ph * 1.6, 0, 1), sal = clamp((ph - 0.45) * 2, 0, 1);
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.78 * bow + 0.16 * sal, w);
			r.neck.rotation.z = lerp3(r.neck.rotation.z, -0.35 * bow + 0.32 * sal, w);
			for (let i = 0; i < 2; i++) {
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.35 * bow + 2.4 * sal, w);
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * (1.25 * bow - 0.45 * sal), w);
				r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.35 * bow + 0.25 * sal, w);
			}
		} else if (cel > 0 && fall < 0 && ck === 16) {
			// Applauding / clapping to the crowd (used on celebrations and winning tunnel walk-offs).
			const w = cel, cl = rm ? 0.5 : 0.5 + 0.5 * Math.sin(idle * 8.5);
			for (let i = 0; i < 2; i++) {
				r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 1.75 + 0.15 * cl, w);
				r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * (0.12 + 0.28 * (1 - cl)), w);
				r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.45 - 0.25 * cl, w);
			}
			r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.08, w); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.22, w);
		} else if (cel > 0 && fall < 0 && ck === 5) {
			// A brace or a hat-trick: both arms straight up, pointing to the sky, head back.
			const w = cel, pt = rm ? 0 : Math.sin(idle * 1.5) * 0.06;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 2.85 + pt * (i ? 1 : -1), w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, -OUT3(i) * 0.32, w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.15, w); }   // forward through to overhead, a little out (past horizontal, -OUT3 is out)
			r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.5, w); r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.12, w);
		} else if (hug > 0.02 && fall < 0) {
			// The hug: arms forward and round him, leaning in, a little bounce.
			const b = rm ? 0 : Math.sin(idle * 6 + x * 0.02) * 0.08;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 1.25 + b, hug); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, (i ? 1 : -1) * 0.45, hug); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 1.0, hug); }   // forward (+z) and round him, not behind his own back
			r.spine.rotation.z = lerp3(r.spine.rotation.z, -0.3, hug); r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.1, hug);
			r.hips.position.y += b * 6 * hug;
		} else if (cel > 0 && fall < 0) {
			// Team-mates near him hold celebA at 0.7: that must still be arms up, not arms stuck out level at the
			// shoulders, so the weight reaches 1 by then (the in-between only shows for a moment as they rise).
			const w = clamp(cel * 1.5, 0, 1) * (1 - 0.4 * kneel), wave = Math.sin(idle * 3 + x * 0.01) * 0.25 * cel;
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.15 + wave * (i ? -1 : 1), w); r.sh[i].rotation.x = lerp3(r.sh[i].rotation.x, OUT3(i) * (2.35 + 0.5 * kneel), w); r.el[i].rotation.z = lerp3(r.el[i].rotation.z, 0.3, w); }   // arms up and out wide, not crossed
			r.neck.rotation.z = lerp3(r.neck.rotation.z, 0.35 * cel, cel);
		}
		if (kneel > 0) {
			r.hips.position.y = lerp3(r.hips.position.y, 9.2, kneel);   // on the knees, not through the turf
			for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = lerp3(r.hip[i].rotation.z, 0.05, kneel); r.kn[i].rotation.z = lerp3(r.kn[i].rotation.z, -1.6, kneel); r.an[i].rotation.z = 0.6 * kneel; }
			r.spine.rotation.z = lerp3(r.spine.rotation.z, 0.4, kneel);   // arched back (+z)
		}
		// Beaten: head down, shoulders rounded, arms hanging.
		if (sulk > 0) {
			r.spine.rotation.z -= 0.28 * sulk; r.neck.rotation.z -= 0.6 * sulk;   // measured: -z on the spine bows him forward, -z on the neck drops the chin
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.z *= 1 - 0.7 * sulk; r.el[i].rotation.z *= 1 - 0.6 * sulk; }
		}
		// On the grass (a slide, the get-up, a fall): his height from whatever of him is lowest, so he lies on the
		// turf, not in it or over it. A keeper's dive and his getting up: lifted clear if anything would go under.
		if (rest > 0 || dive >= 0 || (gk && p.diveCd > 28)) {
			let g = grassLow3(r, p);
			y = Math.max(lerp3(y, -g.body, rest), -g.body);
			if (y + g.all < 0) { g = armsClear3(r, p, y, g); y = Math.max(y, -g.all); }
		}
		if (p.cerP) { y += cerPose3D(r, p, x, z, dir); }   // at a trophy ceremony: its own poses over this one (44a)
		// (the throw-in taker's hold, last, over the arm swing and the rest: both hands on the ball at his chest)
		if (tw > 0) {
			const hold = tw * (1 - (pr && pr.K === "throw-in" ? pr.e : 0));
			for (let i = 0; i < 2; i++) { r.sh[i].rotation.set(lerp3(r.sh[i].rotation.x, OUT3(i) * 0.32, hold), lerp3(r.sh[i].rotation.y, 0, hold), lerp3(r.sh[i].rotation.z, 1.05, hold)); r.el[i].rotation.set(lerp3(r.el[i].rotation.x, 0, hold), lerp3(r.el[i].rotation.y, 0, hold), lerp3(r.el[i].rotation.z, 1.25, hold)); }
		}
		r.root.position.set(x + ox, y, z + oz);
		r.root.rotation.y = -dir;
		// The keeper's gloves on the ball: where it is to be met in a dive, or where it is coming to him standing.
		if (gk && (r.diveGl > 0 || catchW > 0)) {
			const sc = figScale3(p), at = dv ? dv.at : svOn ? null : [ gAim.f, gAim.h, gAim.l ], c = Math.cos(dir), sn = Math.sin(dir);
			const P = svOn ? [ (r.mir || 1) < 0 ? FW - svOn.x : svOn.x, svOn.z * Z3 + 2, svOn.y ] : [ x + (at[0] * c - at[2] * sn) * sc, at[1] * sc, z + (at[0] * sn + at[2] * c) * sc ];
			glovesTo3(r, p, P, dv ? r.diveGl : catchW);
		}
	}
	// What a figure wears. Keepers in their own colour with gloves and long sleeves.
	// Long sleeves: everyone in the snow, most players in the rain, a few at night, nobody on a dry afternoon or in the heat.
	// Each player's own choice (from his build), so it is the same every match in those conditions.
	function longSleeves3D (p) {
		if (!cond || p.team < 0 || p.role === "staff") { return false; }
		const h = build(p).seed;
		return cond.snow ? true : cond.heat ? false : cond.wet >= 1 ? h < 0.8 : cond.ko !== "day" ? h < 0.3 : false;
	}
	// Keepers' gloves: bright, as modern gloves are, and never the shirt's colour.
	const GLOVES3 = [ "#d6ff3a", "#ff7a1a", "#f4f4f4", "#2ad0ff", "#ff3d7f" ];
	const gloves3 = (shirt, team) => { for (let i = 0; i < GLOVES3.length; i++) { const g = GLOVES3[(i + (team > 0 ? 2 : 0)) % GLOVES3.length]; if (deltaE(g, shirt) > 30) { return g; } } return "#f4f4f4"; };
	// The outline round the back number: the kit's trim if it stands apart from the shirt and the ink, else a darker shirt.
	const numOut3 = (shirt, second, ink) => (second && deltaE(second, shirt) > 18 && deltaE(second, ink) > 18 ? second : mixHex3(shirt, "#000000", lum(shirt) > 0.55 ? 0.3 : 0.45));
	// The colours worked out from a club's kit (the number's outline, the keeper's shorts, panels, ink and
	// gloves), once per kit rather than every frame: kept against the kit and redone only when it changes.
	const KITC3 = new WeakMap();
	function kitCols3 (kit, team) {
		let c = KITC3.get(kit);
		if (!c || c.o !== kit.outfield || c.s !== kit.second || c.i !== kit.ink || c.g !== kit.gk) {
			const g = kit.gk, light = lum(g) > 0.5;
			c = { o: kit.outfield, s: kit.second, i: kit.ink, g, numOut: numOut3(kit.outfield, kit.second, kit.ink || "#ffffff"), gkShorts: mixHex3(g, "#000000", 0.62), gkInk: light ? "#0e1a24" : "#f4f4f4", gkSecond: mixHex3(g, light ? "#000000" : "#ffffff", light ? 0.22 : 0.18), gkGloves: gloves3(g, team) };
			KITC3.set(kit, c);
		}
		return c;
	}
	function kit3D (p) {
		const kit = KITS[p.team] || KITS[0], gk = p.role === "gk", kc = kitCols3(kit, p.team);
		// The keeper in his own kit: shirt, shorts clearly darker, socks to match the shirt, side panels and yoke.
		const shirt = gk ? kit.gk : kit.outfield, shorts = gk ? kc.gkShorts : kit.second || "#1f2a36";
		const ink = gk ? kc.gkInk : kit.ink || "#ffffff", second = gk ? kc.gkSecond : kit.second || shirt;
		return {
			shirt, shorts, socks: shirt, second, pattern: gk ? PATTERN3.keeper : PATTERN3[kit.pattern] || 0, numOut: gk ? second : kc.numOut,
			ink, gloves: gk ? kc.gkGloves : null, sleeves: gk || longSleeves3D(p),
			captain: !!(G3.fig && G3.fig.capt && G3.fig.capt[p.team] === p),
			...buildKit3D(p, gk ? shirt : kit.outfield),
			boots: BOOTS3[(p.num || 0) % BOOTS3.length], ring: shirt, team: p.team, gk, name: p.name || ""
		};
	}
	// His build on the modelled body (-1 slight .. 1 stocky, from his breadth: bodyType3) and his sock tape: two players
	// in five tape their socks under the knee, one in seven of those round the ankle too; white tape, or dark on white
	// socks. Fixed per player (his build's seed), kept on the player so it is worked out once.
	function buildKit3D (p, socks) {
		if (!(p.team >= 0) || p.role === "staff") { return { bulk: 0, tape: 0 }; }
		const b = build(p);
		if (b.kit3 === undefined || b.kit3For !== socks) {
			const br = bodyType3(p)[1], h = hashStr(`${p.seedName || p.name || p.idx}|tape`) % 100;
			b.kit3 = { bulk: clamp((br - 1) / 0.13, -1, 1), tape: h < 40 ? (h < 6 ? 2 : 1) : 0, tapeCol: lum(socks) > 0.75 ? "#1d2228" : "#f2f2ee" };
			b.kit3For = socks;
		}
		return b.kit3;
	}
	// The trim (collar, cuffs, sock tops): the kit's second colour, or its number colour on a plain kit.
	const trim3D = kit => (kit.second && kit.second !== kit.shirt ? kit.second : kit.ink || kit.shirt);
	// Commit one posed rig to the instanced parts.
	// Which cell of the face atlas: his own face, open-mouthed when celebrating; -1 (none) with his shirt over his head.
	// A dark-skinned man gets one of the brown-eyed faces (every third one): a pale blue iris on dark skin read as wrong.
	const BROWN_EYES3 = Array.from({ length: FACES3 }, (_, v) => v).filter(v => v % 3 === 0);
	function faceOf3D (lk) {
		const L3 = look3(lk);
		if (L3.faceV === undefined || L3.faceFor !== lk.skin + "|" + lk.face) {
			const f = ((lk.face || 0) % FACES3 + FACES3) % FACES3, m = /^#?([0-9a-f]{6})$/i.exec(lk.skin || ""), n = m ? parseInt(m[1], 16) : 0xffffff;
			const lum = (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;   // the three darker tones of six (#9c6a44 and darker)
			L3.faceV = lum < 0.5 ? BROWN_EYES3[f % BROWN_EYES3.length] : f; L3.faceFor = lk.skin + "|" + lk.face;
		}
		return L3.faceV;
	}
	const faceCell3D = (lk, rig) => (rig.shirtHead ? -1 : faceOf3D(lk) + FACES3 * ((rig.cel || 0) > 0.3 ? 1 : rig.expr || 0));
	// What his face shows this moment, from what he is doing: joy celebrating; pain or dismay when he is brought
	// down, sulking after a goal against or holding his head at a miss; effort as he strikes the ball, tackles,
	// slides, shields it, squares up in a flare-up or sprints flat out. It holds a moment after the cause has
	// gone, so the face never flickers between expressions.
	const EXPR_RANK3 = [ 0, 3, 1, 2 ];   // which expression wins while another is still held: joy, then pain, then effort
	function expr3D (p) {
		const raw = (p.celebA || 0) > 0.3 || (p.fistPump || 0) > 0 || (p.hug || 0) > 0 ? 1
			: (p.fall || 0) > 0 || (p.sulk || 0) > 0.2 || (p.headHands || 0) > 0 || (p.moan || 0) > 0 || (p.sorry || 0) > 0 ? 3
			: (p.kickA || 0) > 0 || (p.windUp || 0) > 0 || (p.lunge || 0) > 0 || (p.slideAI || 0) > 0 || (p.pokeA || 0) > 0 || (p.shieldW || 0) > 0.3 || (p.flare || 0) > 0 || (p.dive || 0) > 0 || (p.sprintAmt || 0) > 0.7 ? 2 : 0;
		const now = performance.now();
		if (raw) { if (EXPR_RANK3[raw] >= EXPR_RANK3[p.exprNow || 0] || now > (p.exprTill || 0)) { p.exprNow = raw; } p.exprTill = now + 450; }
		else if (now > (p.exprTill || 0)) { p.exprNow = 0; }
		return p.exprNow || 0;
	}
	// The modelled body (assets/body.bin, from tools/body-convert.mjs): one skinned mesh per rig, bound to the
	// rig's own joints, so every pose the game writes drives it. It replaces the code-built torso, shorts,
	// limbs, hands and boots; the head, face, hair and the number stay as they are. Until it has loaded (or if
	// it cannot be fetched), the old body is drawn.
	const BODY_SKIP3 = new Set([ "neck", "torso", "collar", "shorts", "shortLeg", "sleeve", "cuff", "armband", "arm", "hand", "leg", "band", "boot", "sole" ]);
	// Ambient occlusion for the body, baked once: the body stood with its arms down, and for each point how
	// much the rest of him (and the head, drawn apart) closes off the sky round it: under the arms, between the
	// legs, under the chin, in the folds at the waist and the knees. Each point of the surface stands for a small
	// disc of it, and a disc in front of a point shades it by the solid angle it covers. About 30 ms, once.
	function bodyAO3D (r, nv, pos, nor, jo, we, idx, reg) {
		const T = THREE, sk = r.body.skeleton;
		resetRig3D(r);
		for (let i = 0; i < 2; i++) { r.sh[i].rotation.x = OUT3(i) * 0.16; r.sh[i].rotation.z = 0.08; r.el[i].rotation.z = 0.35; }   // arms hanging loose, a little bent
		r.root.updateMatrixWorld(true);
		const BM = sk.bones.map((b, k) => new T.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[k]).elements);
		const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), A = new Float32Array(nv), out = new Float32Array(nv);
		for (let v = 0; v < nv; v++) {
			const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], a = nor[v * 3], b = nor[v * 3 + 1], c = nor[v * 3 + 2];
			let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
			for (let k = 0; k < 4; k++) {
				const w = we[v * 4 + k] / 255;
				if (!w) { continue; }
				const e = BM[jo[v * 4 + k]];
				px += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); py += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); pz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
				nx += w * (e[0] * a + e[4] * b + e[8] * c); ny += w * (e[1] * a + e[5] * b + e[9] * c); nz += w * (e[2] * a + e[6] * b + e[10] * c);
			}
			const l = Math.hypot(nx, ny, nz) || 1;
			P[v * 3] = px; P[v * 3 + 1] = py; P[v * 3 + 2] = pz; N[v * 3] = nx / l; N[v * 3 + 1] = ny / l; N[v * 3 + 2] = nz / l;
		}
		for (let t = 0; t < idx.length; t += 3) {
			const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3;
			const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], wx = P[k] - P[i], wy = P[k + 1] - P[i + 1], wz = P[k + 2] - P[i + 2];
			const ar = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 6;
			A[idx[t]] += ar; A[idx[t + 1]] += ar; A[idx[t + 2]] += ar;
		}
		const R = 3, R2 = R * R, cells = new Map(), key = (x, y, z) => ((x + 64) * 128 + y + 64) * 128 + z + 64;
		for (let v = 0; v < nv; v++) { const k = key(Math.floor(P[v * 3] / R), Math.floor(P[v * 3 + 1] / R), Math.floor(P[v * 3 + 2] / R)); let c = cells.get(k); if (!c) { cells.set(k, c = []); } c.push(v); }
		const hc = new T.Vector3(HEAD_C3[0], HEAD_C3[1] - 0.3, 0).applyMatrix4(r.head.matrixWorld), hr = 2.1 * r.head.scale.x;   // the head, a ball over the neck
		for (let v = 0; v < nv; v++) {
			const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2], nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
			const cx = Math.floor(px / R), cy = Math.floor(py / R), cz = Math.floor(pz / R);
			let occ = 0;
			for (let i = -1; i <= 1; i++) {
				for (let j = -1; j <= 1; j++) {
					for (let k = -1; k <= 1; k++) {
						const c = cells.get(key(cx + i, cy + j, cz + k));
						if (!c) { continue; }
						for (const u of c) {
							const dx = P[u * 3] - px, dy = P[u * 3 + 1] - py, dz = P[u * 3 + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
							if (d2 > R2 || d2 < 1e-3) { continue; }
							const d = Math.sqrt(d2), ce = (dx * nx + dy * ny + dz * nz) / d;
							if (ce < 0.08) { continue; }
							const cr = Math.max(0.25, -(dx * N[u * 3] + dy * N[u * 3 + 1] + dz * N[u * 3 + 2]) / d);
							occ += A[u] * ce * cr * (1 - d / R) / (Math.PI * d2 + A[u]);
						}
					}
				}
			}
			const hx = hc.x - px, hy = hc.y - py, hz = hc.z - pz, hd2 = hx * hx + hy * hy + hz * hz, hd = Math.sqrt(hd2), hce = (hx * nx + hy * ny + hz * nz) / hd;
			if (hce > 0) { occ += hce * Math.min(1, hr * hr / hd2) * 0.8; }
			out[v] = Math.max(reg[v] === 6 ? 0.62 : 0.34, 1 - 1.4 * occ);   // (the fingers, curled together, would black out the hand)
		}
		return out;
	}
	// The shade he throws on himself (an arm over his chest, his chin on his collar). Light bounces about between a man and
	// the grass and the lamps are wide banks, so it is far softer than the shadow he throws on the pitch: at the
	// pitch's own strength it lay on a white shirt at night as black patches with cut edges.
	function softShade3D (sh) {
		sh.uniforms.ffNight = FF_SHADE3.ffNight;
		const L = THREE.ShaderChunk && THREE.ShaderChunk.lights_fragment_begin, was = "directionalLightShadow.shadowIntensity";
		if (L && L.includes(was)) { sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_begin>", L.replace(was, `${was} * mix(0.72, 0.42, ffNight)`)); }
	}
	// Render v2 body light (after three.js's standard lighting): the baked occlusion and a darker ground side
	// on the sky's light (the top of him lit, the underside and the boots in the grass's shade), cloth that is
	// matte with a soft sheen at the edges and a fine knit close up (the shorts smoother and shinier than the
	// shirt), skin that lets the light wrap round past the edge with a warm tint, glossier boots, and at night a
	// thin edge of floodlight from the lamps behind him. Region numbers as paintBody3D's colours.
	const FF_SHADE3 = { ffNight: { value: 1 }, ffOn: { value: 1 }, ffFace: { value: 1 } };   // ffOn 0: the light as before (test hook window.__ffShadeOff, for comparisons)
	function bodyShade3D (sh) {
		sh.uniforms.ffNight = FF_SHADE3.ffNight; sh.uniforms.ffOn = FF_SHADE3.ffOn;
		sh.vertexShader = sh.vertexShader
			.replace("#include <common>", "#include <common>\nattribute float aAO; attribute float aReg; varying float vAO; varying float vReg; varying vec3 vBp; varying float vWy;")
			.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAO = aAO; vReg = aReg; vBp = position;")
			.replace("#include <project_vertex>", "#include <project_vertex>\nvWy = (modelMatrix * vec4(transformed, 1.0)).y;");
		sh.fragmentShader = sh.fragmentShader
			.replace("#include <common>", `#include <common>
				uniform float ffNight; uniform float ffOn; varying float vAO; varying float vReg; varying vec3 vBp; varying float vWy;
				float ffR; float ffIs (float k) { return 1.0 - smoothstep(0.35, 0.65, abs(ffR - k)); }`)
			.replace("#include <color_fragment>", `#include <color_fragment>
				ffR = ffNeck > -0.5 ? (ffNeck > 0.5 ? 0.0 : 7.0) : vReg;   // round the neck, skin or collar as collarLine3D drew it
				float fShirt = ffIs(1.0) + ffIs(7.0) + ffIs(8.0), fShorts = ffIs(2.0), fSock = ffIs(3.0), fBoot = ffIs(4.0), fSkin = ffIs(0.0) + ffIs(5.0) * 0.6;
				float fCloth = clamp(fShirt + fShorts + fSock, 0.0, 1.0) * ffOn; fShirt *= ffOn; fShorts *= ffOn; fSock *= ffOn; fBoot *= ffOn; fSkin *= ffOn;
				{
					// the knit: a fine lattice on the shirt and socks, a finer horizontal twill on the shorts, only where
					// it is bigger than a pixel (fwidth), so it never shimmers at the match cameras
					float kf = 7.0, kFade = 1.0 - smoothstep(0.25, 0.8, length(fwidth(vBp)) * kf);
					float knit = sin(vBp.x * kf * 6.2832) * sin(vBp.y * kf * 6.2832) + sin(vBp.y * kf * 6.2832 + 1.3) * sin(vBp.z * kf * 6.2832);
					float twill = sin((vBp.y * 2.0 + vBp.x + vBp.z) * kf * 1.3 * 6.2832);
					float tFade = 1.0 - smoothstep(0.25, 0.8, length(fwidth(vBp)) * kf * 1.3 * 2.0);
					diffuseColor.rgb *= 1.0 + 0.045 * knit * kFade * (fShirt + fSock) + 0.03 * twill * tFade * fShorts;
					// the folds a shirt falls in (on the cloth as it was made, so they move with him): soft rolls round the
					// waist where it gathers above the shorts, and diagonal pulls from each armpit down to the middle of the
					// chest; each a shaded trough with a lit ridge beside it, faded out before they would shimmer at the TV camera
					float fFade = 1.0 - smoothstep(0.3, 1.2, length(fwidth(vBp)) * 1.6);
					float az = abs(vBp.z);
					float wy = vBp.y + 0.35 * sin(vBp.z * 1.1 + vBp.x * 0.8);
					float waist = smoothstep(16.2, 17.0, vBp.y) * (1.0 - smoothstep(18.6, 20.2, vBp.y)) * (0.55 + 0.45 * smoothstep(1.5, 5.0, az));
					float w1 = sin(wy * 4.4 + 1.7 * sin(vBp.z * 0.7));
					float pit = smoothstep(1.6, 3.6, az) * (1.0 - smoothstep(5.6, 6.6, az)) * smoothstep(19.0, 20.5, vBp.y) * (1.0 - smoothstep(23.2, 24.4, vBp.y));
					float w2 = sin((vBp.y - 0.95 * az) * 3.1);
					float fold = (0.11 * (pow(0.5 + 0.5 * w1, 3.0) - 0.3) * waist + 0.09 * (pow(0.5 + 0.5 * w2, 3.0) - 0.3) * pit);
					diffuseColor.rgb *= 1.0 - fold * fShirt * fFade * 2.6;
				}`)
			.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
				roughnessFactor = mix(roughnessFactor, 0.9, clamp(fShirt + fSock, 0.0, 1.0));
				roughnessFactor = mix(roughnessFactor, 0.86, fShorts);
				roughnessFactor = mix(roughnessFactor, 0.5, clamp(fSkin, 0.0, 1.0));
				roughnessFactor = mix(roughnessFactor, 0.32, fBoot);`)
			.replace("#include <aomap_fragment>", `#include <aomap_fragment>
				{
					vec3 bN = normalize(normal), bV = normalize(vViewPosition);
					float bUp = dot(bN, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), bNV = clamp(dot(bN, bV), 0.0, 1.0);
					// the grass closes off the sky low down: the boots and ankles, and anything facing down there
					float bGround = 1.0 - 0.5 * (1.0 - smoothstep(0.2, 4.5, vWy)) * (0.75 - 0.25 * bUp);
					// (up the neck, the baked shade fades out: it is of the body's own thick neck, and it left a dark band
					// under the neck's column, which has none)
					float bNeck = max(ffNeck, 0.0) * smoothstep(${NECK_CUT3[0]}, ${NECK_CUT3[1]}, vCp.y + ${NECK_CUT3[3]} * (vCp.x - ${NECK_CUT3[4]}));
					float bAO = mix(1.0, pow(mix(vAO, 1.0, bNeck), 1.5) * bGround, ffOn);
					float bNk = max(ffNeck, 0.0);   // the skin of the neck: lit as the neck's column is (skinLight3D), without the body's own sky-above shade, wrap and edge light
					reflectedLight.indirectDiffuse *= bAO * mix(1.0, mix(0.48, 1.1, smoothstep(-0.85, 0.9, bUp)), ffOn * (1.0 - bNk));
					reflectedLight.indirectSpecular *= bAO * mix(1.0, 0.3, fCloth);   // cloth gives back no mirror of the sky
					reflectedLight.directDiffuse *= mix(1.0, bAO, 0.6);
					// Light thrown back off the bright grass and the stands onto the side no lamp faces: without it the front of a
					// white shirt turned away from the lamps was a dark blue-green patch with an edge to it.
					float dLit = dot(reflectedLight.directDiffuse, vec3(0.3, 0.59, 0.11)) / max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.02);
					reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.06, 1.0, 0.9) * exp(-3.0 * dLit) * mix(0.12, 0.31, ffNight) * mix(0.3, 1.0, bAO) * fCloth * mix(0.45, 1.0, clamp(fShirt + fSock, 0.0, 1.0));   // cloth only: on the skin it showed a ring where the neck's own piece meets the body
					reflectedLight.directDiffuse *= 1.0 - 0.24 * clamp(fShirt + fSock, 0.0, 1.0) * smoothstep(0.45, 0.9, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));   // white cloth held short of pure white, or its folds are lost
					reflectedLight.directSpecular *= bAO * mix(1.0, 0.45, fCloth);
					#if NUM_DIR_LIGHTS > 0
					float bEdge = pow(1.0 - bNV, 3.0);
					for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
						vec3 L = directionalLights[i].direction, lc = directionalLights[i].color * RECIPROCAL_PI;
						float nl = dot(bN, L);
						// cloth sheen: the fibres catch the light at the edges, where the cloth turns away
						reflectedLight.directDiffuse += lc * mix(diffuseColor.rgb, vec3(1.0), 0.35) * bEdge * smoothstep(-0.2, 0.6, nl) * (0.32 * fShirt + 0.2 * fSock + 0.16 * fShorts) * bAO;   // (shorts 0.55 before: their flat sides, seen edge-on all over, went white)
						// skin: light wraps past the edge, warm, as it does through skin
						float wr = max((nl + 0.5) / 1.5, 0.0);
						reflectedLight.directDiffuse += lc * diffuseColor.rgb * vec3(0.85, 0.45, 0.3) * max(wr * wr - max(nl, 0.0), 0.0) * 0.55 * clamp(fSkin, 0.0, 1.0) * (1.0 - bNk);
						// night: a thin edge of floodlight from the lamps behind him
						reflectedLight.directDiffuse += lc * mix(diffuseColor.rgb, vec3(1.0), 0.55) * pow(1.0 - bNV, 4.0) * smoothstep(0.0, 0.6, -dot(L, bV)) * 0.55 * ffNight * ffOn * bAO * (1.0 - bNk);
					}
					#endif
				}`);
	}
	// The kit's small details and his own build, for the modelled body. Each figure's skeleton carries one
	// extra joint (KIT_BONE3) that is never posed: its matrix holds his values for this frame instead, which
	// the shader reads as it reads any joint, so they change per figure at no cost and nothing is repainted.
	//   column 0: the trim (collar and cuffs); column 1: the sock tape's colour;
	//   column 2: build (-1 slight .. 1 stocky), tape (0 none, 1 below the knee, 2 and round the ankle),
	//             bare arms (1 short sleeves), details off (1: the shirt is over his head) or the captain's band (2 white, 3 dark);
	//   column 3: the shirt's hem, swinging (x forward, y up, z out to his left side 0), in rig units.
	// aKit, per point and the same for every figure: x the shin pad's bulge, z how much the build moves it,
	// w how loose the shirt hangs there (its hem).
	const KIT_BONE3 = 17, SHORTS_HEM3 = [ 9.9, 10.42 ], SHIRT_HEM3 = 16.0, SOCK_TOP3 = [ 5.45, 5.82 ], ANKLE3 = 1.145;   // (the shorts end at this height on the body at rest; their band reaches up to this)
	function kitWeights3D (nv, pos, nor, reg) {
		const out = new Float32Array(nv * 4), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		for (let v = 0; v < nv; v++) {
			const x = pos[v * 3], y = pos[v * 3 + 1], az = Math.abs(pos[v * 3 + 2]), nx = nor[v * 3], nz = nor[v * 3 + 2], g = reg[v];
			// the shin pad under the sock: a low, broad bulge down the front of the shin
			if (g === 3) { out[v * 4] = sm(1.8, 2.5, y) * (1 - sm(4.7, 5.15, y)) * sm(-0.1, 0.5, nx); }
			// his build: the legs from the ankle to the hip, the arms from the shoulder to the wrist, and the sides of
			// the body (never its front or back, where the number and the badge sit, nor the neck, where the collar meets it)
			let b = 0;
			if (g !== 4 && g !== 6 && y < 17.2) { b = sm(1.4, 2.4, y) * (1 - sm(15.2, 17.2, y)); }
			else if (g !== 6 && y > 21 && az > 4.0) { b = sm(4.0, 5.2, az) * (0.6 - 0.25 * sm(9.5, 12, az)) * (1 - sm(13.2, 14.2, az)); }
			if ((g === 1 || g === 7) && y > 16 && az < 5.2) { b = Math.max(b, 0.55 * nz * nz * (1 - sm(23.2, 24.4, y)) * (1 - sm(4.0, 5.2, az))); }
			out[v * 4 + 2] = b;
			out[v * 4 + 1] = g === 1 || g === 7 || g === 3 ? 1 : 0;   // shirt, or sock (for the clean lines where they meet the shorts and the boot)
			// the shirt hangs loose over the shorts: its hem stands off the body and swings
			if (g === 1 && y < 19.2 && az < 5) { out[v * 4 + 3] = sm(19.2, 16.6, y); }
		}
		return out;
	}
	function kitLine3D (sh) {
		sh.vertexShader = sh.vertexShader
			.replace("#include <common>", "#include <common>\nattribute vec4 aKit; varying vec4 vTrimK; varying vec4 vKitP; flat varying vec3 vPkA; flat varying vec3 vPkB;")
			.replace("#include <begin_vertex>", `#include <begin_vertex>
				vTrimK = vec4(0.0, 0.0, 0.0, aKit.y); vKitP = vec4(0.0, 0.0, 0.0, 1.0); vPkA = vec3(-1.0); vPkB = vec3(0.0);
				#ifdef USE_SKINNING
				{
					mat4 kP = getBoneMatrix(${KIT_BONE3.toFixed(1)});
					// The trim; the rest of the kit's colours packed, the same for every point of him (flat) and unpacked per
					// pixel: vPkA the band of the shorts (low) and the shorts (high), 12 bits each of the square root;
					// vPkB the sock tape, the socks and the boots, 8 bits a channel of the square root.
					vTrimK.rgb = kP[0].rgb; vKitP = kP[2]; vPkA = vec3(kP[0].w, kP[1].w, kP[3].w); vPkB = kP[1].rgb;
					// the shin pad, his build, and the shirt standing off the body at the hem
					transformed += normal * (aKit.x * 0.24 + aKit.z * 0.26 * kP[2].x + aKit.w * 0.18);
					// the hem swinging: the side it swings toward goes the whole way, the other side (pressed to him) a quarter
					vec3 hs = kP[3].xyz * aKit.w; float hl = length(hs);
					if (hl > 1e-4) { transformed += hs * mix(0.25, 1.0, clamp(dot(normal, hs / hl) * 1.5 + 0.5, 0.0, 1.0)); }
				}
				#endif`);
		sh.fragmentShader = sh.fragmentShader
			.replace("#include <common>", "#include <common>\nvarying vec4 vTrimK; varying vec4 vKitP; flat varying vec3 vPkA; flat varying vec3 vPkB;\nvec3 ffUn8 (float p) { float b = floor(p / 65536.0), g = floor((p - b * 65536.0) / 256.0); vec3 c = vec3(p - b * 65536.0 - g * 256.0, g, b) / 255.0; return c * c; }")
			.replace("#include <color_fragment>", `#include <color_fragment>
				bool kDet = vKitP.w < 0.5 || vKitP.w > 1.5;   // the kit's details drawn (1: the shirt is over his head)
				vec3 vTrim = vTrimK.rgb, vBand = vec3(-1.0), vShortsC = vec3(0.0), vTape = vec3(0.0), vSockC = vec3(0.0), vBootC = vec3(0.0); float vKy = vTrimK.w;   // vKy: how much shirt (or sock) this pixel's colour holds
				if (vPkA.r >= 0.0) { vec3 pHi = floor(vPkA / 4096.0); vBand = (vPkA - pHi * 4096.0) / 4095.0; vBand *= vBand; vShortsC = pHi / 4095.0; vShortsC *= vShortsC; vTape = ffUn8(vPkB.r); vSockC = ffUn8(vPkB.g); vBootC = ffUn8(vPkB.b); }
				// Where the sock meets the boot: the colour ran from one to the other over a wide, uneven strip of triangles.
				// A level line at the ankle, sock above and boot below.
				if (vBand.r >= 0.0 && abs(vCp.z) < 5.2 && vCp.y > 0.5 && vCp.y < 1.9 && vKy > 0.002 && vKy < 0.998) {
					diffuseColor.rgb = mix(vBootC, vSockC, smoothstep(-0.7, 0.7, (vCp.y - ${ANKLE3.toFixed(2)}) / max(fwidth(vCp.y), 0.0001)));
				}
				// The shorts' hem and the band round it, decided for each pixel from its height on the body at rest: painted
				// by point, the band and the hem were a smear across the triangles (a blurred stripe, a ragged edge to the thigh).
				// Where the shirt meets the shorts: the model's line dipped at the front and rose in steps to the back, and
				// between a point of the shirt and a point of the shorts the colour ran from one to the other across the
				// triangle. Now a level hem (SHIRT_HEM3: every point above it is shirt, slimShorts3D), cut for each pixel
				// from its height at rest; vKy is how much shirt the pixel's colour holds, so the shirt's own colour (its
				// pattern too) is worked back out above the line and the shorts' put below it.
				if (vBand.r >= 0.0 && abs(vCp.z) < 5.5 && vCp.y > 15.0 && vCp.y < 18.3 && vKy > 0.002 && vKy < 0.998) {
					float sw = max(fwidth(vCp.y), 0.0001);
					diffuseColor.rgb = mix(vShortsC, clamp((diffuseColor.rgb - (1.0 - vKy) * vShortsC) / max(vKy, 0.04), 0.0, 1.0), smoothstep(-0.7, 0.7, (vCp.y - ${SHIRT_HEM3.toFixed(2)}) / sw));
				}
				// The boot's small details, per pixel too (painted by point, the flash on its side was a jagged blot): a
				// sole in a second colour (light on a dark boot, dark on a light one) and two slanted stripes on its outer side.
				if (vBand.r >= 0.0 && abs(vCp.z) < 5.2 && vCp.y < ${ANKLE3.toFixed(3)} && kDet) {
					vec3 bDet = dot(vBootC, vec3(0.3, 0.59, 0.11)) > 0.21 ? vec3(0.02, 0.022, 0.025) : vec3(0.76, 0.78, 0.8);
					float bU = vCp.y - 0.42 - 0.45 * (vCp.x - 0.5), bW = max(fwidth(bU), 0.0001);
					float bSt = (1.0 - smoothstep(-0.7, 0.7, (abs(bU) - 0.075) / bW)) + (1.0 - smoothstep(-0.7, 0.7, (abs(bU - 0.27) - 0.05) / bW));
					bSt *= smoothstep(2.72, 2.9, abs(vCp.z)) * smoothstep(-0.75, -0.6, vCp.x) * (1.0 - smoothstep(1.85, 2.0, vCp.x)) * smoothstep(0.1, 0.18, vCp.y) * (1.0 - smoothstep(0.92, 1.0, vCp.y));
					float bSole = 1.0 - smoothstep(-0.7, 0.7, (vCp.y + 0.05) / max(fwidth(vCp.y), 0.0001));
					diffuseColor.rgb = mix(diffuseColor.rgb, bDet, max(bSole, clamp(bSt, 0.0, 1.0)));
				}
				// The top of the sock, and the band of trim round it, the same way (the points of that band are painted as
				// sock: paintBody3D): the sock's top was a ragged ring, the band a smear between two rows of points.
				if (vBand.r >= 0.0 && abs(vCp.z) < 5.2 && vCp.y > 5.0 && vCp.y < 7.0) {
					float qw = max(fwidth(vCp.y), 0.0001), qTop = smoothstep(-0.7, 0.7, (vCp.y - ${SOCK_TOP3[1].toFixed(2)}) / qw);
					float qBand = smoothstep(-0.7, 0.7, (vCp.y - ${SOCK_TOP3[0].toFixed(2)}) / qw) * (1.0 - qTop) * (kDet ? 1.0 : 0.0);
					diffuseColor.rgb = mix(mix(diffuseColor.rgb, vTrim, qBand), vSkinC, qTop);
				}
				if (vBand.r >= 0.0 && abs(vCp.z) < 5.2 && vCp.y > 8.6 && vCp.y < 11.2) {
					float hw = max(fwidth(vCp.y), 0.0001), hOn = smoothstep(-0.7, 0.7, (vCp.y - ${SHORTS_HEM3[0].toFixed(2)}) / hw);
					diffuseColor.rgb = mix(vSkinC, mix(diffuseColor.rgb, vBand, 1.0 - smoothstep(-0.7, 0.7, (vCp.y - ${SHORTS_HEM3[1].toFixed(2)}) / hw)), hOn);
				}
				// The captain's armband round the left upper arm, cut for each pixel (painted by point, its 27 points made a
				// blurred smear of white on the arm): white, or dark on a white shirt (vKitP.w 2 or 3), with a thin edge
				// line in the other colour and a faint weave.
				if (vKitP.w > 1.5 && vCp.y > 21.0 && vCp.z < -7.3 && vCp.z > -9.1) {
					float aw = max(fwidth(vCp.z), 0.0001), aIn = smoothstep(-0.7, 0.7, (-7.5 - vCp.z) / aw) * smoothstep(-0.7, 0.7, (vCp.z + 8.9) / aw);
					float aEdge = 1.0 - smoothstep(-0.7, 0.7, (min(-7.5 - vCp.z, vCp.z + 8.9) - 0.12) / aw);
					vec3 aCol = vKitP.w > 2.5 ? vec3(0.012, 0.016, 0.026) : vec3(0.9, 0.88, 0.8), aLine = vKitP.w > 2.5 ? vec3(0.9, 0.88, 0.8) : vec3(0.012, 0.016, 0.026);
					diffuseColor.rgb = mix(diffuseColor.rgb, mix(aCol * (0.95 + 0.05 * sin(vCp.y * 50.0 + vCp.x * 30.0)), aLine, aEdge * 0.85), aIn);
				}
				if (kDet) {
					// the collar: a ribbed band of the trim just under the neckline (cy, cw: collarLine3D's, below)
					if (vCp.y > 24.4 && length(vCp.xz + vec2(0.3, 0.0)) < 3.0) {
						float cb = smoothstep(-0.7, 0.7, (cy + 0.42) / cw) * (1.0 - smoothstep(-0.7, 0.7, cy / cw));
						diffuseColor.rgb = mix(diffuseColor.rgb, vTrim * (0.92 + 0.08 * sin(vCp.y * 60.0)), cb);
					}
					// the cuffs: at the end of a short sleeve, with a clean edge to the bare arm; at the wrist of a long one
					float kz = abs(vCp.z), kw = max(fwidth(kz), 0.0001);
					if (vCp.y > 21.0 && kz > 5.6) {
						if (vKitP.z > 0.5) {
							if (kz < (vKitP.w > 1.5 && vCp.z < 0.0 ? 7.4 : 9.0)) {   // (all the way past the last triangle that has any sleeve in its colour: short of it, a ragged pale thread was left round the arm; the captain's band kept)
								float kSk = smoothstep(-0.7, 0.7, (kz - 6.52) / kw), kCf = smoothstep(-0.7, 0.7, (kz - 6.12) / kw) * (1.0 - kSk);
								diffuseColor.rgb = mix(mix(diffuseColor.rgb, vTrim, kCf), vSkinC, kSk);
							}
						} else {
							diffuseColor.rgb = mix(diffuseColor.rgb, vTrim, smoothstep(-0.7, 0.7, (kz - 13.65) / kw) * (1.0 - smoothstep(-0.7, 0.7, (kz - 14.3) / kw)));
						}
					}
					// sock tape: a band wrapped round under the knee (over the top of the shin pad), and for some round the ankle
					if (vKitP.y > 0.5 && vCp.y < 6.0) {
						float yw = max(fwidth(vCp.y), 0.0001);
						float t1 = smoothstep(-0.7, 0.7, (vCp.y - 4.3) / yw) * (1.0 - smoothstep(-0.7, 0.7, (vCp.y - 4.85) / yw));
						float t2 = vKitP.y > 1.5 ? smoothstep(-0.7, 0.7, (vCp.y - 1.45) / yw) * (1.0 - smoothstep(-0.7, 0.7, (vCp.y - 1.85) / yw)) : 0.0;
						diffuseColor.rgb = mix(diffuseColor.rgb, vTape * (0.94 + 0.06 * sin(vCp.y * 40.0 + vCp.x * 9.0)), max(t1, t2));
					}
				}`);
	}
	// Round the neck (slimNeck3D turns it to meet the column) the finer body keeps to the coarse one exactly.
	const keepNormal3 = (x, y, z) => clamp((y - 23.6) / 0.6, 0, 1) * clamp((3.6 - Math.hypot(x + 0.3, z)) / 0.6, 0, 1);
	// A finer body for the men close to the camera (a replay, the celebration, the kick-off, the touchline): every
	// triangle cut in four, the new point on each edge lifted off the straight line onto the curve the two ends'
	// facing describes (Phong tessellation), so the shoulders, calves and thighs are round where the model's
	// coarse mesh drew corners and flats. Its skin weights, region, shade and kit lines come from the two ends.
	// Round the neck the new points stay on the straight line, so the neck's own column still meets it exactly.
	function tessBody3D (B, ao) {
		const { nv, pos: P, rest: R, nor: N, restNor: RN, jo, we, reg, idx } = B, E = new Map(), A = 0.7;
		let n = nv;
		for (let t = 0; t < idx.length; t += 3) { for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3], k = a < b ? a * 65536 + b : b * 65536 + a; if (!E.has(k)) { E.set(k, n++); } } }
		const pos = new Float32Array(n * 3), rest = new Float32Array(n * 3), nor = new Float32Array(n * 3), rnor = new Float32Array(n * 3), ji = new Uint16Array(n * 4), jw = new Float32Array(n * 4), rg = new Uint8Array(n), aoH = new Float32Array(n);
		pos.set(P); rest.set(R); nor.set(N); rnor.set(RN); rg.set(reg); if (ao) { aoH.set(ao); } else { aoH.fill(1); }
		for (let v = 0; v < nv * 4; v++) { ji[v] = jo[v]; jw[v] = we[v] / 255; }
		const mid = (S, N, a, b, o, al) => {   // the point between a and b on the curve their facing gives (al 0: on the line)
			for (let i = 0; i < 3; i++) { o[i] = (S[a * 3 + i] + S[b * 3 + i]) / 2; }
			let dx = 0, dy = 0, dz = 0;
			for (const q of [ a, b ]) { const d = (o[0] - S[q * 3]) * N[q * 3] + (o[1] - S[q * 3 + 1]) * N[q * 3 + 1] + (o[2] - S[q * 3 + 2]) * N[q * 3 + 2]; dx -= d * N[q * 3] / 2; dy -= d * N[q * 3 + 1] / 2; dz -= d * N[q * 3 + 2] / 2; }
			o[0] += al * dx; o[1] += al * dy; o[2] += al * dz;
		};
		const o = [ 0, 0, 0 ], wj = new Map();
		for (const [ k, m ] of E) {
			const a = Math.floor(k / 65536), b = k % 65536;
			const al = A * (1 - Math.max(keepNormal3(R[a * 3], R[a * 3 + 1], R[a * 3 + 2]), keepNormal3(R[b * 3], R[b * 3 + 1], R[b * 3 + 2])));
			mid(P, N, a, b, o, al); pos[m * 3] = o[0]; pos[m * 3 + 1] = o[1]; pos[m * 3 + 2] = o[2];
			mid(R, RN, a, b, o, al); rest[m * 3] = o[0]; rest[m * 3 + 1] = o[1]; rest[m * 3 + 2] = o[2];
			for (const [ S, D ] of [ [ N, nor ], [ RN, rnor ] ]) { const nx = S[a * 3] + S[b * 3], ny = S[a * 3 + 1] + S[b * 3 + 1], nz = S[a * 3 + 2] + S[b * 3 + 2], nl = Math.hypot(nx, ny, nz) || 1; D[m * 3] = nx / nl; D[m * 3 + 1] = ny / nl; D[m * 3 + 2] = nz / nl; }
			rg[m] = reg[a] === reg[b] ? reg[a] : Math.min(reg[a], reg[b]);
			aoH[m] = (aoH[a] + aoH[b]) / 2;
			// the joints of both ends, the four that weigh most
			wj.clear();
			for (const q of [ a, b ]) { for (let i = 0; i < 4; i++) { const w = we[q * 4 + i]; if (w) { wj.set(jo[q * 4 + i], (wj.get(jo[q * 4 + i]) || 0) + w); } } }
			const top = [ ...wj ].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
			top.forEach(([ j, w ], i) => { ji[m * 4 + i] = j; jw[m * 4 + i] = w / sum; });
		}
		const ix = new Uint16Array(idx.length * 4), ed = (a, b) => E.get(a < b ? a * 65536 + b : b * 65536 + a);
		for (let t = 0, u = 0; t < idx.length; t += 3) {
			const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = ed(a, b), bc = ed(b, c), ca = ed(c, a);
			ix.set([ a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca ], u); u += 12;
		}
		// Where two kinds of kit meet (shirt and shorts, sock and boot), the new point is as mixed as the edge it sits on,
		// so the line between them is still cut for each pixel at its own height (kitLine3D), not along the new edges.
		const kLo = kitWeights3D(nv, R, RN, reg), kit = kitWeights3D(n, rest, rnor, rg);
		const mix = [];   // (and painted half and half: paintBody3D)
		for (const [ k, m ] of E) { const a = Math.floor(k / 65536), b = k % 65536; if (reg[a] !== reg[b]) { kit[m * 4 + 1] = (kLo[a * 4 + 1] + kLo[b * 4 + 1]) / 2; mix.push(m, a, b); } }
		return { nv: n, pos, rest, nor, restNor: rnor, ji, jw, reg: rg, idx: ix, ao: aoH, kit, mix: Int32Array.from(mix) };
	}
	// The finer bodies: a few, shared out each frame to the men nearest the camera (the coarse body of a man given
	// one stays visible but on a layer the cameras never draw, so everything that reads it sees him as before).
	const HI_POOL3 = 8, HI_PX3 = [ 150, 175 ], HIDE_LAYER3 = 7;
	function hiBody3D () {
		const F = G3.fig, B = G3.bodyRaw;
		if (F.hi !== undefined || !B || !F.bodyMat) { return F.hi || null; }
		const T = THREE, t0 = performance.now(), H = tessBody3D(B, F.bodyAO ? F.bodyAO.array : null);
		const at = { position: new T.BufferAttribute(H.pos, 3), aRest: new T.BufferAttribute(H.rest, 3), normal: new T.BufferAttribute(H.nor, 3), skinIndex: new T.BufferAttribute(H.ji, 4), skinWeight: new T.BufferAttribute(H.jw, 4), aKit: new T.BufferAttribute(H.kit, 4), aAO: new T.BufferAttribute(H.ao, 1), aReg: new T.BufferAttribute(Float32Array.from(H.reg), 1) };
		const ix = new T.BufferAttribute(H.idx, 1), pool = [];
		for (let i = 0; i < HI_POOL3; i++) {
			const g = new T.BufferGeometry();
			for (const [ k, a ] of Object.entries(at)) { if ((k !== "aAO" && k !== "aReg") || F.bodyV2) { g.setAttribute(k, a); } }
			g.setIndex(ix);
			g.setAttribute("color", new T.BufferAttribute(new Float32Array(H.nv * 3), 3));
			g.setAttribute("aPuff", new T.BufferAttribute(new Float32Array(H.nv), 1));
			g.setAttribute("aSkinC", new T.BufferAttribute(new Float32Array(H.nv * 3), 3));
			g.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 0), 40);
			const m = new T.SkinnedMesh(g, F.bodyMat);
			m.bindMode = T.DetachedBindMode; m.bind(F.rigs[0].body.skeleton, new T.Matrix4());
			m.frustumCulled = false; m.castShadow = true; m.receiveShadow = F.bodyV2; m.visible = false; m.matrixAutoUpdate = false;
			m.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 0), 40);
			pool.push({ m, bodyKey: "", reg: H.reg, restNor: H.restNor, mix: H.mix });
			G3.scene.add(m);
		}
		F.hi = { pool, used: 0, ms: performance.now() - t0, tris: H.idx.length / 3 };
		return F.hi;
	}
	// A finer body for this man this frame? Medium and High only, while he stands taller than HI_PX3 in the
	// picture (on at the second, off at the first, so he does not flick between the two at the edge), as long as
	// one of the pool is free.
	function wantHi3D (rig, lk) {
		const F = G3.fig, cam = G3.cam;
		if (!F.body || !cam || !cam.isPerspectiveCamera || window.__ffNoHiBody || !gfx3().feet) { return null; }
		const c = G3.camSeen || [ cam.position.x, cam.position.y, cam.position.z, cam.fov ];   // (where the last picture was drawn from: 43)
		const e = rig.root.matrixWorld.elements, tall = 32 * Math.hypot(e[4], e[5], e[6]);
		const seen = (q, hPx) => tall / (2 * Math.max(Math.hypot(e[12] - q[0], e[13] + 14 - q[1], e[14] - q[2]), 1) * Math.tan(q[3] * Math.PI / 360)) * hPx;
		const hPx = (G3.renderer && G3.renderer.domElement.clientHeight) || 720;
		let px = seen(c, hPx);
		// The touchline box (45a) films the manager and the men warming up from a few yards: one who fills as much of
		// its picture as a close man fills the main one gets a finer body too (where it filmed from last).
		const t = G3.tlcSeen;
		if (t) { px = Math.max(px, seen(t, hPx)); }
		const L3 = look3(lk);
		L3.hiOn = px > HI_PX3[L3.hiOn ? 0 : 1];
		if (!L3.hiOn) { return null; }
		const H = hiBody3D();
		if (!H || H.used >= H.pool.length) { return null; }
		return H.pool[H.used++];
	}
	// The pose the body is bound in, as it was made: arms straight out to the sides. (Bound with the arms half way
	// down, moved there through the body's own skin weights, the shoulders came out puffed up worse, not better.)
	function bindPose3D (r) { resetRig3D(r); r.sh[0].rotation.x = OUT3(0) * Math.PI / 2; r.sh[1].rotation.x = OUT3(1) * Math.PI / 2; r.root.updateMatrixWorld(true); }
	function loadBody3D (rigs) {
		if (typeof fetch !== "function") { return; }
		fetch("assets/body.bin").then(r => (r.ok ? r.arrayBuffer() : null)).then(buf => {
			if (!buf || !G3.fig || G3.fig.rigs !== rigs) { return; }
			const dv = new DataView(buf);
			if (dv.getUint32(0, true) !== 0x31424646) { return; }   // "FFB1"
			const T = THREE, nv = dv.getUint32(4, true), ni = dv.getUint32(8, true);
			let o = 12;
			const take = (Arr, n, k) => { const a = new Arr(buf.slice(o, o + n * Arr.BYTES_PER_ELEMENT)); o += n * Arr.BYTES_PER_ELEMENT; return a; };
			const pos = take(Float32Array, nv * 3), nor = take(Float32Array, nv * 3), jo = take(Uint8Array, nv * 4), we = take(Uint8Array, nv * 4), reg = take(Uint8Array, nv), idx = take(Uint16Array, ni);
			slimNeck3D(pos, nor);
			bootFit3D(pos, nor, reg);
			slimShorts3D(pos, reg);
			const posN = narrowShoulders3D(pos);   // (pos: as modelled, for the kit's lines; posN: what is drawn)
			const norA = nor;   // (the facing as drawn; restNor below: as the kit's lines and the gloves read it, the same while the body is bound as made)
			const aPos = new T.BufferAttribute(posN, 3), aRest = new T.BufferAttribute(pos, 3), aNor = new T.BufferAttribute(norA, 3), aIdx = new T.BufferAttribute(idx, 1);
			const aJo = new T.Uint16BufferAttribute(Uint16Array.from(jo), 4), aWe = new T.Float32BufferAttribute(Float32Array.from(we, x => x / 255), 4);
			// Render v2: how much of the sky each point of him sees (baked once, below) and what it is made of.
			const aAO = new T.BufferAttribute(new Float32Array(nv).fill(1), 1), aReg = new T.BufferAttribute(Float32Array.from(reg), 1);
			const aKit = new T.BufferAttribute(kitWeights3D(nv, pos, nor, reg), 4);   // shin pads, build, the loose hem (kitLine3D)
			// Render v2: a physically lit body (soft cloth and skin, the sky's light in the folds); else as before.
			const v2 = typeof rv2 === "function" && rv2();
			const mat = v2 ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.9 }) : new T.MeshLambertMaterial({ vertexColors: true });
			mat.onBeforeCompile = sh => {
				sh.fragmentShader = skinLight3D(sh.fragmentShader, SHIRT_LIGHT3, "max(ffNeck, 0.0)"); sh.uniforms.ffSkinNight = FF_SHADE3.ffNight;
				if (v2) { bodyShade3D(sh); }
				softShade3D(sh);
				kitLine3D(sh);   // (before the collar line: its colour code runs after the collar's, which it reads)
				collarLine3D(sh);
				// A keeper's gloves and pads: puffed out along their normals by aPuff (paintBody3D).
				sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aPuff;")
					.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normal * aPuff;");
			};
			mat.customProgramCacheKey = () => (v2 ? "ff-body2w" : "ff-bodyw");
			for (const r of rigs) {
				const g = new T.BufferGeometry();
				g.setAttribute("position", aPos); g.setAttribute("aRest", aRest); g.setAttribute("normal", aNor); g.setAttribute("skinIndex", aJo); g.setAttribute("skinWeight", aWe); g.setIndex(aIdx);
				g.setAttribute("color", new T.BufferAttribute(new Float32Array(nv * 3), 3));
				g.setAttribute("aPuff", new T.BufferAttribute(new Float32Array(nv), 1));   // gloves (paintBody3D)
				g.setAttribute("aSkinC", new T.BufferAttribute(new Float32Array(nv * 3), 3));   // his skin, for the collar line (collarLine3D)
				g.setAttribute("aKit", aKit);
				if (v2) { g.setAttribute("aAO", aAO); g.setAttribute("aReg", aReg); }
				g.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 0), 40);
				// Bind with the arms half way down (bindPose3D), the root at the origin.
				bindPose3D(r);
				// (and his kit's values for the frame, as a joint of its own: KIT_BONE3, never in the scene, identity when bound)
				const prm = new T.Object3D(); prm.matrixAutoUpdate = false; prm.matrixWorldAutoUpdate = false;
				const bones = [ r.hips, r.spine, r.chest, r.neck, r.head, r.sh[0], r.el[0], r.ha[0], r.sh[1], r.el[1], r.ha[1], r.hip[0], r.kn[0], r.an[0], r.hip[1], r.kn[1], r.an[1], prm ];
				const m = new T.SkinnedMesh(g, mat);
				m.bindMode = T.DetachedBindMode; m.bind(new T.Skeleton(bones), new T.Matrix4());
				m.frustumCulled = false; m.castShadow = true; m.receiveShadow = v2; m.visible = false; m.matrixAutoUpdate = false;   // v2: his own arms and head shade him
				// Given here, not worked out: the renderer sorts by each mesh's bounding sphere, and working one out for a
				// skinned mesh runs every vertex through its bones (53 figures: about 20 ms on the first frame of the match).
				m.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 0), 40);
				resetRig3D(r);
				r.body = m; r.bodyReg = reg; r.bodyKey = ""; r.bodyPrm = prm;
				G3.scene.add(m);
			}
			if (v2) { const t0 = performance.now(); aAO.array.set(bodyAO3D(rigs[0], nv, posN, norA, jo, we, idx, reg)); G3.aoMs = performance.now() - t0; aAO.needsUpdate = true; resetRig3D(rigs[0]); }
			G3.fig.body = true; G3.fig.bodyMat = mat; G3.fig.bodyV2 = !!v2; G3.fig.bodyAO = v2 ? aAO : null;
			G3.bodyRaw = { nv, pos: posN, rest: pos, nor: norA, restNor: nor, jo, we, reg, idx };
			if (G3.stadium) { crewInto3D(G3.stadium); }   // the photographers behind the goals are this body too
			if (gfx3().feet) { hiBody3D(); }   // the finer bodies made now (about 20 ms), not on the first close-up of the match
			// The shaders for the body (and anything else not yet drawn) are built now, in the background, rather than
			// on the first frame of the match.
			if (G3.renderer && G3.renderer.compileAsync && G3.cam) { G3.renderer.compileAsync(G3.scene, G3.cam).catch(() => { /* drawn as before */ }); }
			// The number, the name and the chest print were curved onto the old shirt: lay them on the new one,
			// just proud of the shirt's surface (its back, or its front) at each point, in the spine's frame.
			const shirt = [];
			for (let v = 0; v < nv; v++) { if (reg[v] === 1) { shirt.push(posN[v * 3], posN[v * 3 + 1] - 16.2, posN[v * 3 + 2]); } }
			const fit = (geo, back) => {
				if (!geo) { return; }
				const A = geo.attributes.position;
				for (let i = 0; i < A.count; i++) {
					const y = A.getY(i), z = A.getZ(i);
					let best = back ? Infinity : -Infinity;
					for (let r = 0.5; r <= 2 && !Number.isFinite(best); r *= 2) {
						for (let k = 0; k < shirt.length; k += 3) {
							if (Math.abs(shirt[k + 1] - y) < r && Math.abs(shirt[k + 2] - z) < r) { best = back ? Math.min(best, shirt[k]) : Math.max(best, shirt[k]); }
						}
					}
					if (Number.isFinite(best)) { A.setX(i, best + (back ? -0.12 : 0.12)); }
				}
				A.needsUpdate = true; geo.computeVertexNormals();
			};
			const F = G3.fig;
			fit(F.nums && F.nums.geometry, true); fit(F.names && F.names.geometry, true); fit(F.chest && F.chest.geometry, false);
		}).catch(() => {});
	}
	// Recorded movement (assets/anims.bin, from tools/anim-convert.mjs): idle, walk, jog and sprint loops as the
	// rig's 17 joint turns, 30 frames a second, plus the hips' rise and fall. Each loop is one full stride (both feet).
	let ANIM3 = null;
	function loadAnims3D () {
		if (ANIM3 !== null || typeof fetch !== "function") { return; }
		ANIM3 = false;
		fetch("assets/anims.bin").then(r => (r.ok ? r.arrayBuffer() : null)).then(buf => {
			if (!buf) { return; }
			const dv = new DataView(buf);
			if (dv.getUint32(0, true) !== 0x31414646) { return; }   // "FFA1"
			const out = {}, n = dv.getUint32(4, true);
			let q = 8;
			for (let c = 0; c < n; c++) {
				const L = dv.getUint8(q); q += 1;
				let name = ""; for (let k = 0; k < L; k++) { name += String.fromCharCode(dv.getUint8(q + k)); }
				q += L;
				const fr = dv.getUint32(q + 4, true); q += 8;
				out[name.replace(/_.*$/, "").toLowerCase()] = { fr, d: new Float32Array(buf.slice(q, q + fr * 69 * 4)) };
				q += fr * 69 * 4;
			}
			if (out.idle && out.jog && out.sprint && out.walk) { ANIM3 = out; }
		}).catch(() => {});
	}
	let ANIM_Q3 = null;   // made on first use (three.js arrives after this script runs)
	// One joint's turn in a loop at phase u (0..1), interpolated between frames, into q.
	function animQ3 (A, u, j, q) {
		const f = ((u % 1) + 1) % 1 * A.fr, f0 = Math.floor(f) % A.fr, f1 = (f0 + 1) % A.fr, t = f - Math.floor(f), d = A.d, a = f0 * 69 + j * 4, b = f1 * 69 + j * 4;
		q.set(d[a], d[a + 1], d[a + 2], d[a + 3]);
		return q.slerp(ANIM_Q3[2].set(d[b], d[b + 1], d[b + 2], d[b + 3]), t);
	}
	// Lay the recorded run (or the idle) over the coded pose: the whole upper body and the hips take it, the legs
	// part of the way (the coded gait keeps the planted boot on the grass). a: how hard he runs (0..1), ph: his
	// stride phase, w: how much of it (0 while kicking, tackling, celebrating...).
	const ANIM_LEG3 = 0.7;   // (the swinging leg only: more knee lift, as the recording has it; back to 0.45 leaning into a turn, where the recording's swing would carry the boot through the grass)
	// How much of the recording each joint takes: the hips none (they carry the planted foot), the spine a third, the
	// head and neck none (he looks where the game says), the arms most of it, and only the leg swinging through
	// (the planted one stays where the coded gait set it, so the boot does not slide).
	const ANIM_W3 = [ 0, 0, 0, 0, 0, 0.55, 0.55, 0.75, 0.55, 0.55, 0.75, ANIM_LEG3, ANIM_LEG3, ANIM_LEG3, ANIM_LEG3, ANIM_LEG3, ANIM_LEG3 ];   // (the arms more than half from the recording: the coded swing alone hung them limp by his sides)
	const animLand3 = [ Math.PI / 2, Math.PI / 2 ];   // the stride phase at which the coded gait puts his first foot down (gait3: foot 0 lands at ph = pi/2), per side of the mirror. It was measured once from the first figure seen landing, but a rig is drawn as a different man from frame to frame, so the reading could catch another man's foot and leave the recorded legs out of step (the planted boot sliding) for the rest of the session
	function animPose3D (r, a, ph, w, idlePh, G, straight = 1) {
		if (!ANIM3 || w <= 0) { return; }
		const A = ANIM3, bones = r.animBones || (r.animBones = [ r.hips, r.spine, r.chest, r.neck, r.head, r.sh[0], r.el[0], r.ha[0], r.sh[1], r.el[1], r.ha[1], r.hip[0], r.kn[0], r.an[0], r.hip[1], r.kn[1], r.an[1] ]);
		// which loops, and how much of the second: idle -> walk -> jog -> sprint
		const k = a < 0.06 ? [ A.idle, A.idle, 0 ] : a < 0.3 ? [ A.walk, A.jog, clamp((a - 0.12) / 0.18, 0, 1) ] : [ A.jog, A.sprint, clamp((a - 0.55) / 0.35, 0, 1) ];
		const idle = a < 0.06, u = idle ? (idlePh || 0) * 0.16 : (ph - (animLand3[(r.mir || 1) > 0 ? 0 : 1] || 0)) / (Math.PI * 2);
		if (!ANIM_Q3) { ANIM_Q3 = [ new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion() ]; }
		const q0 = ANIM_Q3[0], q1 = ANIM_Q3[1];
		const lean0 = r.spine.rotation.z + r.chest.rotation.z;
		for (let j = 0; j < 17; j++) {
			animQ3(k[0], u, j, q0);
			if (k[2] > 0) { q0.slerp(animQ3(k[1], u, j, q1), k[2]); }
			const side = j >= 14 ? 1 : 0, ft = j >= 11 && G && G.feet ? G.feet[side] : null, wj = w * ANIM_W3[j] * (j < 11 ? 1 : (0.45 + (ANIM_LEG3 - 0.45) * straight) / ANIM_LEG3) * (j < 11 ? 1 : !ft || ft.st ? 0 : Math.sin(Math.PI * clamp(ft.sv || 0, 0, 1)) * (G.mov ?? 1) * (0.25 + 0.75 * Math.max(G.runK || 0, 1 - (G.jogK || 0))));   // the swinging leg only, faded in after it lifts and out before it lands (and only as he gets moving: stood still with his run not yet died away, the recording lifted a knee)
			bones[j].quaternion.slerp(q0, wj);
		}
		r.neck.rotation.z -= (r.spine.rotation.z + r.chest.rotation.z - lean0) * 0.85;   // the head stays up: the neck takes back most of any extra lean
		// (no hip rise and fall from the recording: the coded gait sets the hips' height from the planted foot)
	}
	// Paint a body's kit by region (from the converter): 0 skin, 1 shirt, 2 shorts, 3 socks, 4 boots, 5 arm below
	// the sleeve, 6 hand, 7 the trim (collar, cuffs, sock tops), 8 the captain's band. The shirt takes its club's pattern from where each point sits on the body at rest,
	// by the same rules as the old shirt's shader (pat: PATTERN3; second: its other colour).
	// The small kit details at rest-pose positions (x forward, y up, z out to the side): a band round the hem of
	// each leg of the shorts (cols[9]; not a side stripe, as the flat side of the shorts swings out when he runs),
	// and on each boot a sole and a flash on its outer side (cols[10]).
	// Returns the colour for a point that is part of a detail, or null.
	function kitDetail3D (region, x, y, z, rgb) {
		const az = Math.abs(z);
		if (region === 2) { return null; }   // (the band round the hem of the shorts is drawn per pixel: kitLine3D)
		return null;   // (the boot's sole and stripes too)
	}
	// A keeper's gloves on the modelled hand (region 6, at rest: arms out along z, palms down): a padded back in the
	// glove's colour, a latex palm, and a broad strap round the wrist. Returns [ colour index, how far it stands
	// off the hand ] (cols[11] the palm, cols[12] the strap).
	function gloveAt3D (y, az, ny) {
		if (az < 15.45) { return [ 12, 0.62 ]; }   // the strap, the bulkiest part
		const palm = ny < -0.25 || (az > 16.6 && ny < 0.15);   // the palm, and the inside of the fingers as they curl under
		return [ palm ? 11 : 6, palm ? 0.36 : 0.5 ];
	}
	function paintBody3D (rig, cols, pat, second, gk, hi = null) {
		const key = `${cols.join("|")}|${pat}|${second}|${gk ? 1 : 0}`, on = hi || rig;   // (hi: one of the finer bodies, painted for him: hiBody3D)
		if (on.bodyKey === key) { return; }
		on.bodyKey = key;
		const C = G3.fig.C, g = (hi ? hi.m : rig.body).geometry, a = g.attributes.color, P = g.attributes.aRest || g.attributes.position, RN = hi ? hi.restNor : G3.bodyRaw.restNor, reg = hi ? hi.reg : rig.bodyReg;   // (RN: his facing with the arms level, as the gloves are laid out)
		const gloved = cols[6] !== cols[0], puff = g.attributes.aPuff, sk = g.attributes.aSkinC;   // region 6 is a hand: gloved when it isn't skin
		const rgb = cols.map(c => { C.set(c); return [ C.r, C.g, C.b ]; }), c2 = (C.set(second || cols[1]), [ C.r, C.g, C.b ]);
		// The shirt's pattern at a point, in the spine's frame as the old shirt's was.
		const shirtAt = (x, y, z) => {
			if (!pat) { return rgb[1]; }
			const sy = y - 16.2;
			const km = pat === 1 ? Math.sin(Math.atan2(z, x) * 5) >= 0 : pat === 2 ? Math.sin(sy * 1.7) >= 0 : pat === 3 ? z >= 0 : pat === 4 ? Math.abs(sy - 4.7 + z * 0.95) < 1.5 : (Math.abs(z) > 2.7 && sy < 8.3) || sy > 8.4;
			return km ? c2 : rgb[1];
		};
		for (let v = 0; v < reg.length; v++) {
			const r = reg[v], x = P.getX(v), y = P.getY(v), z = P.getZ(v);
			let c = rgb[r], pf = 0;
			// The shirt, and round the neck: the model's broad band there is shirt too (it read as a dark yoke); the
			// collar is a narrow band drawn per pixel under the neckline (kitLine3D), the skin put back above it.
			if (r === 1 || (r === 7 && y > 20) || (r === 0 && NECK_ZONE3(x, y, z))) { c = shirtAt(x, y, z); }
			else if (r === 7 && y < 9) { c = rgb[3]; }   // the sock's top: sock, the band of trim round it drawn per pixel (kitLine3D)
			else if (r === 2 || r === 4) {
				c = kitDetail3D(r, x, y, z, rgb) || c;
				if (r === 2 && gk && Math.abs(z) > 2.6 && y < 15.6) { pf = 0.12 * Math.min(1, (Math.abs(z) - 2.6) / 0.8); }   // a keeper's padded shorts, at the hips
			}
			else if (r === 6 && gloved) { const [ k, f ] = gloveAt3D(y, Math.abs(z), RN[v * 3 + 1]); c = rgb[k]; pf = f; }
			a.setXYZ(v, c[0], c[1], c[2]);
			if (puff) { puff.array[v] = pf; }
			if (sk) { sk.setXYZ(v, rgb[0][0], rgb[0][1], rgb[0][2]); }
		}
		// The finer body's points on an edge between two kinds of kit take half of each end's colour, as the coarse body's
		// triangle shades from one to the other there: the lines cut per pixel (the hem, the cuffs) read that blend.
		if (hi) { const X = hi.mix, A = a.array, Pf = puff && puff.array; for (let i = 0; i < X.length; i += 3) { const m = X[i] * 3, p = X[i + 1] * 3, q = X[i + 2] * 3; for (let c = 0; c < 3; c++) { A[m + c] = (A[p + c] + A[q + c]) / 2; } if (Pf) { Pf[X[i]] = (Pf[X[i + 1]] + Pf[X[i + 2]]) / 2; } } }
		a.needsUpdate = true; if (sk) { sk.needsUpdate = true; } if (puff) { puff.needsUpdate = true; }
	}
	function commitFigure3D (rig, lk, kit, num) {
		const F = G3.fig, M = F.M, C = F.C;
		if (F.n >= MAXF3) { return; }
		F.n++;
		rig.root.updateMatrixWorld(true);
		if (!HM3) { HM3 = [ new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4() ]; }
		// His head's own proportions (longer or rounder, a broader or narrower jaw), fixed by his look.
		const L3 = look3(lk);
		if (!L3.shape) { const h = hashStr(`${lk.skin}|${lk.hair}|${lk.style}|${lk.face}|${lk.name || ""}`), u = k => ((h >>> (k * 6)) % 41) / 40; L3.shape = [ 0.93 + 0.13 * u(0), 0.95 + 0.1 * u(1), 0.93 + 0.12 * u(2), 0.86 + 0.24 * u(3) ]; const h2 = hashStr(`${h}nose`), v = k => ((h2 >>> (k * 6)) % 41) / 40; L3.shape.push(-0.03 + 0.08 * v(0), 0.86 + 0.32 * v(1), 0.93 + 0.16 * v(2), 0.84 + 0.4 * v(3)); }   // and his hairline (higher or lower), his nose (how far it stands out, how long, how broad)
		const HS = HM3[2].makeTranslation(HEAD_C3[0], HEAD_C3[1], 0).multiply(HM3[0].makeScale(L3.shape[0], L3.shape[1], L3.shape[2])).multiply(HM3[1].makeTranslation(-HEAD_C3[0], -HEAD_C3[1], 0));
		const hairStyle = rig.shirtHead ? "afro" : HAIR_STYLES3[lk.style] ? lk.style : "short";
		// His own shade of skin within his tone (a little warmer or cooler, lighter or darker), fixed by his look.
		if (!L3.skin3) { const h = hashStr(`${lk.skin}|${lk.face}|${lk.hair}|${lk.name || ""}skin`), u = k => ((h >>> (k * 7)) % 101) / 100 - 0.5; const c = new THREE.Color(lk.skin), lt = c.getHSL({}).l; L3.skin3 = "#" + c.offsetHSL(u(0) * 0.04 - 0.004, u(1) * 0.14 - 0.09 * clamp((lt - 0.3) / 0.3, 0, 1), u(2) * 0.07).getHexString(); }   // (the lighter tones less saturated on the whole: they read orange under the lights; the darkest as they were)
		const skin = skinLit3D(L3.skin3, FF_SHADE3.ffNight.value > 0.5);
		const body = rig.body || null;
		if (body) {
			body.visible = true;
			const hi = wantHi3D(rig, lk);
			body.layers.set(hi ? HIDE_LAYER3 : 0);
			if (hi) { hi.m.skeleton = body.skeleton; hi.m.visible = true; }
			// the shirt pulled up over his head: a bare chest and arms (the head parts draw the shirt round his head)
			const sh = rig.shirtHead, top = sh ? skin : kit.shirt;
			const arm = kit.sleeves && !sh ? kit.arm || kit.shirt : skin, band = arm;   // (the captain's band is drawn per pixel: kitLine3D)
			const boots = kit.boots || "#1a1a1a", trim = trim3D(kit);
			const stripe = deltaE(kit.shorts, trim) > 20 ? trim : deltaE(kit.shorts, kit.shirt) > 20 ? kit.shirt : lum(kit.shorts) > 0.5 ? "#1d2330" : "#f4f1e6";   // the trim, else the shirt, else white or dark
			const gl = kit.gloves, palm = gl ? (deltaE(gl, "#f4f4f4") < 70 ? "#33383e" : "#eceee6") : skin, strap = gl ? (lum(gl) > 0.3 ? "#1c2026" : "#eef0ec") : skin;   // the gloves' latex palm and wrist strap
			const cols = [ skin, top, kit.shorts, kit.socks || kit.shirt, boots, arm, gl || skin, sh ? skin : trim, band, stripe, lum(boots) > 0.5 ? "#26292c" : "#e4e6e8", palm, strap ];
			paintBody3D(rig, cols, sh ? 0 : kit.pattern || 0, kit.second, kit.gk);
			if (hi) { paintBody3D(rig, cols, sh ? 0 : kit.pattern || 0, kit.second, kit.gk, hi); }
			// this frame's values for the shader (kitLine3D): trim, tape, build, sleeves, the hem
			const e = rig.bodyPrm.matrixWorld.elements, hem = rig.hem;
			C.set(sh ? skin : trim); e[0] = C.r; e[1] = C.g; e[2] = C.b;
			{ const pk8 = c => { C.set(c); return Math.round(Math.sqrt(C.r) * 255) + Math.round(Math.sqrt(C.g) * 255) * 256 + Math.round(Math.sqrt(C.b) * 255) * 65536; }; e[4] = pk8(kit.tapeCol || "#f2f2ee"); e[5] = pk8(kit.socks || kit.shirt); e[6] = pk8(boots); }
			e[8] = kit.bulk || 0; e[9] = kit.tape || 0; e[10] = kit.sleeves ? 0 : 1; e[11] = sh ? 1 : kit.captain ? (deltaE(kit.shirt, "#f4f1e6") < 25 ? 3 : 2) : 0;   // (2, 3: the captain's band, white or dark)
			e[12] = hem ? hem[0] : 0; e[13] = hem ? hem[1] : 0; e[14] = hem ? hem[2] : 0;
			{ C.set(stripe); const b3 = [ C.r, C.g, C.b ]; C.set(kit.shorts); const pk = (lo, hi) => Math.round(Math.sqrt(lo) * 4095) + Math.round(Math.sqrt(hi) * 4095) * 4096; e[3] = pk(b3[0], C.r); e[7] = pk(b3[1], C.g); e[15] = pk(b3[2], C.b); }   // the band round the hem of the shorts (in the spare corner of each column)
			rig.hem = null;
		}
		for (const [ name, joint, side ] of PART_PLAN3) {
			if (body && BODY_SKIP3.has(name)) { continue; }
			if (name === "throat" && !body) { continue; }   // the code-built neck already reaches the chin
			const mesh = F.parts[name], node = side === undefined ? rig[joint] : rig[joint][side];
			let mtx = node.matrixWorld;
			if (name === "hair") {
				mtx = M.copy(HS).premultiply(node.matrixWorld);
			} else if (name === "head") {
				mtx = M.copy(HS).premultiply(node.matrixWorld);
			} else if (name === "nose") {
				mtx = M.makeTranslation(NOSE_ROOT3[0], NOSE_ROOT3[1], 0).multiply(HM3[0].makeScale(L3.shape[5], L3.shape[6], L3.shape[7])).multiply(HM3[1].makeTranslation(-NOSE_ROOT3[0], -NOSE_ROOT3[1], 0)).premultiply(HS).premultiply(node.matrixWorld);
			} else if (name === "tail") {
				const t = rig.shirtHead ? null : TAIL3[lk.style];
				if (!t) { continue; }
				mtx = M.makeTranslation(t[0], t[1], t[2]).multiply(HM3[0].makeScale(t[3], t[4], t[5])).premultiply(HS).premultiply(node.matrixWorld);
			} else if (name === "ear") {
				mtx = M.makeTranslation(EAR3[0], EAR3[1], F.cnt.ear % 2 ? EAR3[2] : -EAR3[2]).premultiply(HS).premultiply(node.matrixWorld);
			} else if (name === "hand" && kit.gloves) { mtx = M.makeScale(1.45, 1.3, 1.5).premultiply(node.matrixWorld); }
			if (name === "cuff" && kit.sleeves) { continue; }   // long sleeves have no cuff at the biceps
			if (name === "armband" && !kit.captain) { continue; }
			const k = F.cnt[name]++;
			if (k >= mesh.instanceMatrix.count) { F.cnt[name]--; continue; }   // never past the buffer
			mesh.setMatrixAt(k, mtx);
			if (name === "armband") { mesh.setColorAt(k, C.set(deltaE(kit.shirt, "#f4f1e6") < 25 ? "#1d2330" : "#f4f1e6")); continue; }   // white, or dark on a white shirt
			const sh = rig.shirtHead && (name === "torso" || name === "collar") ? skin : rig.shirtHead && (name === "head" || name === "hair" || name === "ear") ? kit.shirt : null;   // shirt over his head: bare chest, the shirt bunched round his head
			const c = sh ? sh : name === "torso" ? kit.shirt : name === "sleeve" || (name === "arm" && kit.sleeves) ? kit.arm || kit.shirt
				: name === "collar" || name === "cuff" || name === "band" ? trim3D(kit) : name === "sole" ? (lum(kit.boots) > 0.5 ? "#26292c" : "#e4e6e8")
				: name === "shorts" || name === "shortLeg" ? kit.shorts : name === "boot" ? kit.boots
				: name === "hair" || name === "tail" ? lk.hair : name === "hand" && kit.gloves ? kit.gloves : skin;
			mesh.setColorAt(k, name === "nose" ? C.set(c).multiplyScalar(0.93) : C.set(c));   // (the nose a shade down: the face's paint darkens the skin round it, and a nose in the plain skin tone stood out pale)
			if (name === "torso") {
				const g = mesh.geometry, pat = g.attributes.aPat, c2 = g.attributes.aCol2;
				pat.setX(k, kit.pattern); C.set(kit.second); c2.setXYZ(k, C.r, C.g, C.b);
			} else if (name === "leg" || name === "arm") {
				const ga = mesh.geometry.attributes, e = (name === "leg" ? rig.kn : rig.el)[side].matrix.elements;
				for (let c = 0; c < 4; c++) { ga[`aLo${c}`].setXYZW(k, e[c * 4], e[c * 4 + 1], e[c * 4 + 2], e[c * 4 + 3]); }
				if (name === "leg") { C.set(kit.socks); ga.aCol2.setXYZ(k, C.r, C.g, C.b); }
			} else if (name === "head") { const ga = mesh.geometry.attributes; ga.aFace.setX(k, faceCell3D(lk, rig)); ga.aJaw.setX(k, L3.shape[3]); if (!L3.brow || L3.browFor !== lk.hair) { C.set(lk.hair || "#1b1410"); L3.brow = [ C.r, C.g, C.b ]; L3.browFor = lk.hair; } ga.aBrow.setXYZ(k, L3.brow[0], L3.brow[1], L3.brow[2]); }   // (the colour read once per look)
			else if (name === "hair") { const ga = mesh.geometry.attributes, hs = hairCut3(hairStyle, lk); ga.aHairA.setXYZW(k, hs[0], hs[1], hs[2], hs[3]); ga.aHairB.setX(k, hs[4] + L3.shape[4]); ga.aJaw.setX(k, L3.shape[3]); C.set(rig.shirtHead ? kit.shirt : skin); ga.aSkin.setXYZ(k, C.r, C.g, C.b); }   // celebrating: the open-mouthed face
		}
		const V = F.V.setFromMatrixPosition(rig.root.matrixWorld), x = V.x, z = V.z, air = Math.max(0, V.y);
		const [ sux, suz ] = sunDir3D();
		const feet = gfx3().feet && air < 6, dark = (m, k, v) => { m.setColorAt(k, C.setRGB(v, v, v)); };
		if (feet) {
			// Under him: between his boots (toward the one bearing his weight), and paler and wider the higher the lower one is,
			// so in the air between two strides there is a faint shade below him, not a dark spot beside his feet.
			let low = 99, wx = 0, wz = 0, ws = 0;
			for (let i = 0; i < 2; i++) { const e = rig.an[i].matrixWorld.elements, h = Math.max(0, e[13] - ANK3), w = 1 / (0.6 + h * h); low = Math.min(low, h); wx += e[12] * w; wz += e[14] * w; ws += w; }
			const up = clamp(low / 5, 0, 1), k = F.blobs.count++;
			F.blobs.setMatrixAt(k, M.compose(V.set(lerp3(x, wx / ws, 0.55) + sux * 1.2, 0.2, lerp3(z, wz / ws, 0.55) + suz * 1.2), F.Q.identity(), F.S.set(10 + 2 * up, 1, 7.4 + 2 * up)));
			dark(F.blobs, k, 0.9 - 0.55 * up);
			for (let i = 0; i < 2; i++) {
				const e = rig.an[i].matrixWorld.elements, sx = Math.hypot(e[0], e[2]) || 1, fx = e[0] / sx, fz = e[2] / sx;   // the boot's heading on the grass
				const h = Math.max(0, e[13] - ANK3), lift = clamp(1 - h / 6, 0, 1);
				if (lift < 0.04 || F.blobs.count >= F.blobs.instanceMatrix.count) { continue; }
				// a boot's shade: under the boot itself, spreading and paling as it lifts
				const b = F.blobs.count++;
				F.blobs.setMatrixAt(b, M.compose(V.set(e[12] + fx * 1.1, 0.24, e[14] + fz * 1.1), F.Q.setFromAxisAngle(F.Y || (F.Y = new THREE.Vector3(0, 1, 0)), Math.atan2(-fz, fx)), F.S.set(3.9 + h * 0.25, 1, 2.3 + h * 0.3)));
				dark(F.blobs, b, lift * lift);
				const tight = clamp(1 - h / 2.2, 0, 1);   // the tight dark core: only while the boot is on (or just off) the grass
				if (tight > 0.02 && !window.__ffShadeOff && F.contacts.count < F.contacts.instanceMatrix.count) { const t = F.contacts.count++; F.contacts.setMatrixAt(t, M.compose(V.set(e[12] + fx * 0.8, 0.27, e[14] + fz * 0.8), F.Q, F.S.set(3.1, 1, 1.65))); dark(F.contacts, t, tight); }
			}
			V.setFromMatrixPosition(rig.root.matrixWorld);
		} else { const k = F.blobs.count++; F.blobs.setMatrixAt(k, M.compose(V.set(x + sux * 2.4, 0.2, z + suz * 2.4), F.Q.identity(), F.S.set(11 + air * 0.15, 1, 7 + air * 0.1))); dark(F.blobs, k, 1); }
		// Real shadows replace the painted sun shadow; at night the faint star from the four floodlight
		// pylons stays painted round them, three drawn and the fourth the real one (one real light is
		// enough; four would cost four shadow passes).
		const real = realShadow3D(), night = !(cond && cond.ko === "day");
		const ns = real && !night ? 0 : gfx3().shadows - 1;
		if (ns > 0 && air < 20 && !night) {
			// An afternoon game: one sun shadow, the same way for everyone, longer than his blob.
			const len = 26, [ ux, uz ] = sunDir3D(); F.longs.material.opacity = 0.2;
			F.longs.setMatrixAt(F.longs.count++, M.compose(V.set(x + ux * len * 0.5, 0.15, z + uz * len * 0.5), F.Q.setFromAxisAngle(F.Y || (F.Y = new THREE.Vector3(0, 1, 0)), -Math.atan2(uz, ux)), F.S.set(len * 0.5, 1, 4.2)));
		} else if (ns > 0 && air < 20) {
			F.longs.material.opacity = real ? 0.24 : 0.12;
			for (let k = 0; k < 4; k++) {
				if (ns < 4 && k % 2) { continue; }   // Medium: the two lights on one diagonal
				if (real && k === 3) { continue; }   // the near-left mast's shadow is the real one (shadowFollow3D)
				const lx = k === 0 || k === 3 ? -160 : FW + 160, lz = k < 2 ? -160 : FH + 160;
				const dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz) || 1, len = clamp(34 * d / 950, 14, 44);   // the further the mast, the lower its light and the longer the shadow
				F.longs.setMatrixAt(F.longs.count++, M.compose(V.set(x + dx / d * len * 0.5, 0.15, z + dz / d * len * 0.5), F.Q.setFromAxisAngle(F.Y || (F.Y = new THREE.Vector3(0, 1, 0)), -Math.atan2(dz, dx)), F.S.set(len * 0.5, 1, 3.4)));
			}
		}
		if (kit.ring && !cutaway3D() && !ceremonyActive()) {   // the game's markers are not on the grass in a broadcast close-up
			const r = F.rings.count++;
			F.rings.setMatrixAt(r, M.compose(V.set(x, 0.25, z), F.Q.identity(), F.S.set(12, 1, 12)));
			F.rings.setColorAt(r, C.set(kit.ring));
		}
		if (num !== null && num !== undefined) {
			const n = F.nums.count++;
			F.nums.setMatrixAt(n, rig.spine.matrixWorld);
			F.nums.setColorAt(n, C.set(kit.ink));
			F.nums.geometry.attributes.aCell.setX(n, clamp(Math.round(num), 0, 99));
			C.set(kit.numOut || kit.shirt); F.nums.geometry.attributes.aOut.setXYZ(n, C.r, C.g, C.b);
			if (F.names && kit.name && F.names.count < 32) {
				// The surname in the number's colour, in this figure's own cell (repainted only when it changes).
				const k = F.names.count++, label = `${kit.name.replace(/^.*?\.\s*/, "").toUpperCase()}|${kit.ink}`;
				if (F.nameKeys[k] !== label) {
					F.nameKeys[k] = label;
					const g = F.nameCv.getContext && F.nameCv.getContext("2d");
					if (g) {
						const x0 = (k % 4) * 256, y0 = Math.floor(k / 4) * 64;
						g.clearRect(x0, y0, 256, 64);
						g.fillStyle = kit.ink; g.font = "800 40px 'Barlow', 'Helvetica Neue', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
						g.fillText(label.split("|")[0], x0 + 128, y0 + 34, 240);
						F.nameTex.needsUpdate = true;
					}
				}
				F.names.setMatrixAt(k, rig.spine.matrixWorld);
				F.names.geometry.attributes.aCell.setX(k, k);
			}
			if (F.chest && !kit.gk && (kit.team === 0 || kit.team === 1)) {
				const c = F.chest.count++;
				F.chest.setMatrixAt(c, rig.spine.matrixWorld);
				F.chest.geometry.attributes.aRow.setX(c, kit.team);
			}
		}
	}
	// ---------- the photographers and the TV cameras behind the goals ----------
	// The footballers' own body (the same mesh and rig), posed once at a camera and baked into one still mesh
	// an end, with the kit they shoot with: a long lens on a monopod, a folding stool or a hard case to sit on,
	// a bag, now and then a laptop; and at each end a TV camera on a tripod with its operator on the pan bars.
	// Still, so the frame costs no posing or skinning: one draw call an end, culled when that end is out of shot.
	const CREW_SKIN3 = [ "#f1c9a5", "#e0ac86", "#c98e64", "#9c6a44", "#6b4630", "#e8b996" ];
	let crewBind3 = null;
	function crewBones3 (r) { return [ r.hips, r.spine, r.chest, r.neck, r.head, r.sh[0], r.el[0], r.ha[0], r.sh[1], r.el[1], r.ha[1], r.hip[0], r.kn[0], r.an[0], r.hip[1], r.kn[1], r.an[1] ]; }
	// The arm to a point (the wrist), by a short search over the shoulder's swing and spread and the elbow.
	function crewReach3 (r, i, target) {
		const sh = r.sh[i], el = r.el[i], W = new THREE.Vector3();
		const err = () => { sh.updateMatrixWorld(true); return W.setFromMatrixPosition(r.ha[i].matrixWorld).distanceTo(target); };
		let best = err(), st = 0.5;
		const ps = [ [ sh.rotation, "z", -1, 3 ], [ sh.rotation, "x", -1.6, 1.6 ], [ sh.rotation, "y", -1, 1 ], [ el.rotation, "z", 0, 2.6 ] ];
		for (let it = 0; it < 48 && best > 0.05; it++) {
			let moved = false;
			for (const [ o, k, lo, hi ] of ps) {
				for (const d of [ st, -st ]) {
					const v0 = o[k], v = Math.min(hi, Math.max(lo, v0 + d));
					if (v === v0) { continue; }
					o[k] = v; const e = err();
					if (e < best) { best = e; moved = true; break; }
					o[k] = v0;
				}
			}
			if (!moved) { st *= 0.5; if (st < 0.005) { break; } }
		}
		sh.updateMatrixWorld(true);
		return best;
	}
	function crewInto3D (st) {
		const B = G3.bodyRaw, at = st && st.userData.crewAt;
		if (!B || !at || st.userData.crewIn || st !== G3.stadium) { return; }
		st.userData.crewIn = true;
		const t0 = performance.now(), T = THREE, r = rig3D(), bones = crewBones3(r);
		if (!crewBind3) {
			bindPose3D(r);
			crewBind3 = bones.map(b => b.matrixWorld.clone().invert());
		}
		const night = !(cond && cond.ko === "day");
		const headG = sculpt3D(new T.SphereGeometry(1, 32, 22)), hatG = sculpt3D(new T.SphereGeometry(1, 20, 7, 0, Math.PI * 2, 0, 1.25)), capG = sculpt3D(new T.SphereGeometry(1, 20, 6, 0, Math.PI * 2, 0, 1.05));
		const earG = earGeo3(), noseG = noseGeo3();
		const cylG = new T.CylinderGeometry(1, 1, 1, 12), boxG = new T.BoxGeometry(1, 1, 1), ballG = new T.SphereGeometry(1, 10, 8);
		const M = new T.Matrix4(), M2 = new T.Matrix4(), N3 = new T.Matrix3(), Q = new T.Quaternion(), V = new T.Vector3(), V2 = new T.Vector3(), S = new T.Vector3(), E = new T.Euler(0, 0, 0, "YXZ"), C = new T.Color();
		const rgb = c => (Array.isArray(c) ? c : (C.set(c), [ C.r, C.g, C.b ]));
		// cell: the face atlas cell painted on this shape (the head), else none.
		const add = (A, geo, m, col, cell = -1) => {
			const P = geo.attributes.position, Nn = geo.attributes.normal, Uv = geo.attributes.uv, b = A.P.length / 3, k = rgb(col);
			N3.getNormalMatrix(m);
			for (let i = 0; i < P.count; i++) {
				V.fromBufferAttribute(P, i).applyMatrix4(m); A.P.push(V.x, V.y, V.z);
				V.fromBufferAttribute(Nn, i).applyMatrix3(N3).normalize(); A.N.push(V.x, V.y, V.z);
				A.C.push(k[0], k[1], k[2]); A.B.push(0, 0, 0, -10);
				if (cell >= 0 && Uv) { A.U.push((Uv.getX(i) + cell % FACE_COLS3) / FACE_COLS3, (Uv.getY(i) + FACE_COLS3 - 1 - Math.floor(cell / FACE_COLS3)) / FACE_COLS3, 1); } else { A.U.push(0, 0, 0); }
			}
			if (geo.index) { const I = geo.index.array; for (let i = 0; i < I.length; i++) { A.I.push(b + I[i]); } }
			else { for (let i = 0; i < P.count; i++) { A.I.push(b + i); } }
		};
		const box = (A, c, l, h, w, yaw, col, pitch = 0) => { M.compose(c, Q.setFromEuler(E.set(0, -yaw, pitch, "YXZ")), S.set(l, h, w)); add(A, boxG, M, col); };
		// A box with its edges and corners rounded off by rad: a four-way split box, its inner rows moved in to rad
		// from each face and every point pushed out from the inner box by rad, so the normals run smoothly round.
		const rboxGeo = (l, h, w, rad) => {
			const g = new T.BoxGeometry(1, 1, 1, 4, 4, 4), P = g.attributes.position, Nn = g.attributes.normal, hs = [ l / 2, h / 2, w / 2 ], q = [ 0, 0, 0 ], n = [ 0, 0, 0 ];
			for (let i = 0; i < P.count; i++) {
				for (let a = 0; a < 3; a++) {
					const t = P.getComponent(i, a) * 2, in0 = Math.max(0, hs[a] - rad), c = Math.abs(t) > 0.75 ? Math.sign(t) * hs[a] : Math.abs(t) > 0.25 ? Math.sign(t) * in0 : 0;
					q[a] = Math.max(-in0, Math.min(in0, c)); n[a] = c - q[a];
				}
				const L = Math.hypot(n[0], n[1], n[2]);
				if (L > 1e-6) { for (let a = 0; a < 3; a++) { n[a] /= L; } } else { n[0] = Nn.getX(i); n[1] = Nn.getY(i); n[2] = Nn.getZ(i); }
				P.setXYZ(i, q[0] + n[0] * rad, q[1] + n[1] * rad, q[2] + n[2] * rad); Nn.setXYZ(i, n[0], n[1], n[2]);
			}
			return g;
		};
		const rbox = (A, c, l, h, w, yaw, col, rad, pitch = 0) => { const g = rboxGeo(l, h, w, rad); M.compose(c, Q.setFromEuler(E.set(0, -yaw, pitch, "YXZ")), S.set(1, 1, 1)); add(A, g, M, col); g.dispose(); };
		// A handle or strap: half a ring standing on the shape, along its length (or across it: turn 1).
		const archG = new T.TorusGeometry(1, 0.16, 5, 10, Math.PI);
		const arch = (A, c, R, th, yaw, col, turn = 0) => { M.compose(c, Q.setFromEuler(E.set(0, -yaw + turn * Math.PI / 2, 0, "YXZ")), S.set(R, R, th / 0.16)); add(A, archG, M, col); };
		const tube = (A, a, b, rad, col) => { V2.subVectors(b, a); const L = V2.length() || 1; Q.setFromUnitVectors(V.set(0, 1, 0), V2.divideScalar(L)); M.compose(V.addVectors(a, b).multiplyScalar(0.5), Q, S.set(rad, L, rad)); add(A, cylG, M, col); };
		const blob = (A, c, sx, sy, sz, col) => { M.compose(c, Q.identity(), S.set(sx, sy, sz)); add(A, ballG, M, col); };
		const onHead = (A, geo, local, col, cell = -1) => { M.copy(r.head.matrixWorld).multiply(local); add(A, geo, M, col, cell); };
		const ends = [ { P: [], N: [], C: [], B: [], U: [], I: [] }, { P: [], N: [], C: [], B: [], U: [], I: [] } ];
		const pos = B.pos, nor = B.nor, jo = B.jo, we = B.we, reg = B.reg;
		const BM = bones.map(() => new T.Matrix4());
		for (const c of at) {
			const A = ends[c.end], h = k => { const v = Math.sin((c.seed + k * 7.31) * 12.9898) * 43758.5453; return v - Math.floor(v); };
			const tv = c.kind === "tv", f = new T.Vector3(Math.cos(c.dir), 0, Math.sin(c.dir)), rt = new T.Vector3(-Math.sin(c.dir), 0, Math.cos(c.dir)), up = new T.Vector3(0, 1, 0);
			const at3 = (o, a, b, d) => new T.Vector3().copy(o).addScaledVector(f, a).addScaledVector(up, b).addScaledVector(rt, d);
			const base = new T.Vector3(c.x, 0, c.z);
			// How he sits: hips over the seat, thighs up to knees over the feet (the rig's legs: 1 + 7.3 + 6.5 + 0.8).
			resetRig3D(r);
			const knee = h(1) < 0.5 ? 0 : 1, seatH = c.kind === "stool" ? 7.6 : c.kind === "sit" ? 7.0 : 0;
			if (c.kind === "kneel") {
				r.hips.position.y = 9.4;
				r.hip[knee].rotation.z = -0.12; r.kn[knee].rotation.z = -1.45; r.an[knee].rotation.z = 0.55;
				r.hip[1 - knee].rotation.z = 1.45; r.kn[1 - knee].rotation.z = -1.45; r.hip[1 - knee].rotation.y = OUT3(1 - knee) * 0.2;
				r.spine.rotation.z = -0.22; r.neck.rotation.z = 0.14;
			} else if (seatH) {
				r.hips.position.y = seatH;
				const hz = Math.PI / 2 + Math.asin(Math.min(0.9, (8.3 - seatH) / 7.3));
				for (let i = 0; i < 2; i++) { r.hip[i].rotation.z = hz; r.kn[i].rotation.z = -hz - 0.15 + 0.1 * i; r.hip[i].rotation.y = OUT3(i) * (0.22 + 0.1 * h(2)); }
				r.spine.rotation.z = -0.2 - 0.1 * h(3); r.neck.rotation.z = 0.16;
			} else {
				for (let i = 0; i < 2; i++) { r.hip[i].rotation.x = OUT3(i) * 0.07; }
				r.spine.rotation.z = -0.06;
			}
			const sc = tv ? 1 : 0.95 + 0.08 * h(4);
			r.root.position.copy(base); r.root.rotation.y = -c.dir; r.root.scale.setScalar(sc);
			r.root.updateMatrixWorld(true);
			// The camera, and the hands on it.
			const eye = new T.Vector3(HEAD_C3[0] + 1.5, HEAD_C3[1] + 0.3, 0).applyMatrix4(r.head.matrixWorld);
			const dark = [ 0.05, 0.055, 0.06 ], grey = [ 0.2, 0.21, 0.22 ];
			if (!tv) {
				const white = h(5) < 0.55, lensC = white ? [ 0.86, 0.85, 0.8 ] : [ 0.07, 0.07, 0.075 ];
				box(A, at3(eye, 1.7, -0.3, 0), 2.2, 2.3, 2.9, c.dir, dark);                                          // the body
				box(A, at3(eye, 1.9, -0.5, 1.6), 1.6, 2.3, 0.9, c.dir, dark);                                        // its grip
				box(A, at3(eye, 1.1, 1.0, 0), 1.1, 0.8, 1.1, c.dir, dark);                                           // the prism over the eyepiece
				const L0 = at3(eye, 2.8, -0.4, 0);
				const seg = (a, b, rad, col) => tube(A, at3(L0, a, 0, 0), at3(L0, b, 0, 0), rad, col);
				seg(0, 0.6, 0.75, dark); seg(0.6, 2.8, 0.88, lensC); seg(2.8, 3.1, 0.92, [ 0.75, 0.12, 0.1 ]); seg(3.1, 5.0, 1.05, lensC); seg(5.0, 6.4, 1.28, lensC); seg(6.4, 7.9, 1.42, dark);   // the long lens, a red ring, the hood
				blob(A, at3(L0, 4.2, -1.3, 0), 0.6, 0.6, 0.6, dark);                                                 // the collar's foot
				const mp = at3(L0, 4.2, -1.4, 0);
				tube(A, mp, new T.Vector3(mp.x, 0, mp.z), 0.3, dark); blob(A, new T.Vector3(mp.x, 0.2, mp.z), 0.7, 0.35, 0.7, dark);   // the monopod
				crewReach3(r, 1, at3(eye, 1.4, -1.6, 1.9)); crewReach3(r, 0, at3(L0, 3.6, -1.7, -0.3));
			} else {
				const cam = at3(base, 5.6, 26.6, 0);
				box(A, cam, 6.4, 3.4, 2.7, c.dir, grey);                                                             // the camera body
				box(A, at3(cam, 0, 2.0, 0), 4.6, 0.5, 0.5, c.dir, dark);                                             // its handle
				tube(A, at3(cam, 3.2, 0.2, 0), at3(cam, 7.6, 0.2, 0), 1.55, dark);                                   // the broadcast zoom
				box(A, at3(cam, 8.4, 0.2, 0), 1.6, 3.8, 4.2, c.dir, dark);                                           // its hood
				box(A, at3(cam, -2.2, 2.6, -0.4), 2.0, 1.8, 2.4, c.dir, dark);                                       // the viewfinder
				box(A, at3(cam, -1.4, 0.2, 1.5), 1.6, 1.6, 0.4, c.dir, [ 0.14, 0.32, 0.6 ]);                         // the panel on its side
				const head = at3(base, 5.6, 24.2, 0);
				box(A, head, 3.0, 1.6, 2.8, c.dir, dark);                                                            // the pan and tilt head
				for (let k = 0; k < 3; k++) {                                                                        // three legs, two sections each
					const a = c.dir + Math.PI + (k - 1) * 2.1, foot = at3(base, 5.6, 0, 0).add(V.set(Math.cos(a) * 6.5, 0, Math.sin(a) * 6.5)), mid = new T.Vector3().lerpVectors(head, foot, 0.5);
					tube(A, at3(head, 0, -0.6, 0), mid, 0.5, grey); tube(A, mid, foot, 0.34, dark);
					tube(A, at3(base, 5.6, 3.5, 0), new T.Vector3().lerpVectors(head, foot, 0.86), 0.2, grey);       // the spreader
				}
				const bars = [ -1, 1 ].map(sd => [ at3(head, -0.8, 0.4, sd * 1.2), at3(base, 1.6, 21.6, sd * 4.9) ]);
				for (const [ a, b ] of bars) { tube(A, a, b, 0.32, dark); }
				crewReach3(r, 0, at3(bars[0][1], 0.2, 0.3, 0)); crewReach3(r, 1, at3(bars[1][1], 0.2, 0.3, 0));
			}
			// The body, skinned to this pose and painted: a dark jacket, an orange bib over it (the TV man none),
			// dark trousers and shoes, skin, and black gloves on a cold night for some. The bib is not a colour per
			// point (its edge would follow the mesh, ragged at the shoulder seam): each point of the shirt carries how far
			// inside the bib it lies at rest (in from a ring round the upper arm, a short cap sleeve, so the edge sits on the
			// arm's clean tube and not in the shoulder, which folds when the arms come up to the camera; up from the hem; out
			// from the neck), on every point, so the edge never snaps to where the regions meet, and the shader paints the
			// bib where that is above nought: a straight, even edge.
			for (let i = 0; i < bones.length; i++) { BM[i].multiplyMatrices(bones[i].matrixWorld, crewBind3[i]); }
			const jacket = [ [ 0.07, 0.08, 0.1 ], [ 0.1, 0.12, 0.2 ], [ 0.2, 0.21, 0.23 ], [ 0.05, 0.05, 0.05 ] ][Math.floor(h(6) * 4)];
			const bib = [ 0.98, 0.42 + 0.06 * h(7), 0.06 ], legs = [ [ 0.05, 0.05, 0.06 ], [ 0.16, 0.17, 0.19 ], [ 0.33, 0.3, 0.23 ], [ 0.1, 0.12, 0.18 ] ][Math.floor(h(8) * 4)];
			const skin = rgb(CREW_SKIN3[Math.floor(h(9) * CREW_SKIN3.length)]), gloves = night && h(10) < 0.5 ? dark : skin, shoes = [ 0.06, 0.06, 0.07 ];
			const b0 = A.P.length / 3;
			for (let v = 0; v < B.nv; v++) {
				const px = pos[v * 3], py = pos[v * 3 + 1], pz = pos[v * 3 + 2], nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
				let x = 0, y = 0, z = 0, ax = 0, ay = 0, az = 0;
				for (let k = 0; k < 4; k++) {
					const w = we[v * 4 + k] / 255;
					if (!w) { continue; }
					const e = BM[jo[v * 4 + k]].elements;
					x += w * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += w * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
					ax += w * (e[0] * nx + e[4] * ny + e[8] * nz); ay += w * (e[1] * nx + e[5] * ny + e[9] * nz); az += w * (e[2] * nx + e[6] * ny + e[10] * nz);
				}
				const nl = Math.hypot(ax, ay, az) || 1;
				A.P.push(x, y, z); A.N.push(ax / nl, ay / nl, az / nl);
				const g = reg[v], col = g === 1 || g === 5 || g === 7 || g === 8 ? jacket
					: g === 2 || g === 3 || (g === 0 && py < 14) ? legs : g === 4 ? shoes : g === 6 ? gloves : skin;
				A.C.push(col[0], col[1], col[2]);
				A.B.push(bib[0], bib[1], bib[2], tv ? -10 : Math.min(5.4 - Math.abs(pz), py - 17.3, Math.hypot(pz, px + 0.3) - 1.9 + Math.max(0, 23.5 - py) * 2)); A.U.push(0, 0, 0);
			}
			for (let i = 0; i < B.idx.length; i++) { A.I.push(b0 + B.idx[i]); }
			// The head: skull, ears and nose, and a beanie, a cap (worn back to front at the eyepiece) or his hair.
			// The face: one of the players' painted faces (calm), a brown-eyed one on darker skin, as theirs.
			const sk = CREW_SKIN3[Math.floor(h(9) * CREW_SKIN3.length)], fv = Math.floor(h(17) * FACES3), cell = parseInt(sk.slice(1, 3), 16) < 0xb0 ? BROWN_EYES3[fv % BROWN_EYES3.length] : fv;
			M2.identity(); onHead(A, headG, M2, skin, cell); onHead(A, noseG, M2, skin);
			for (const sd of [ -1, 1 ]) { onHead(A, earG, M2.makeTranslation(EAR3[0], EAR3[1], sd * EAR3[2]), skin); }
			const hairC = [ [ 0.06, 0.045, 0.035 ], [ 0.2, 0.13, 0.08 ], [ 0.45, 0.42, 0.4 ] ][Math.floor(h(11) * 3)];
			const hc = M2.makeTranslation(HEAD_C3[0], HEAD_C3[1], 0).multiply(new T.Matrix4().makeScale(1.08, 1.08, 1.08)).multiply(new T.Matrix4().makeTranslation(-HEAD_C3[0], -HEAD_C3[1], 0));
			const hat = h(12);
			if (tv || hat < 0.35) { onHead(A, capG, M2.copy(hc).premultiply(new T.Matrix4().makeTranslation(-0.05, -0.1, 0)), hairC); }
			else if (night) { onHead(A, hatG, hc, [ [ 0.05, 0.05, 0.06 ], [ 0.12, 0.14, 0.2 ], [ 0.5, 0.12, 0.1 ] ][Math.floor(h(13) * 3)]); }
			else {
				const capC = [ [ 0.06, 0.07, 0.1 ], [ 0.85, 0.85, 0.82 ], [ 0.12, 0.2, 0.36 ] ][Math.floor(h(13) * 3)];
				onHead(A, capG, hc, capC);
				onHead(A, boxG, M2.makeTranslation(HEAD_C3[0] - 2.3, HEAD_C3[1] + 1.0, 0).multiply(new T.Matrix4().makeRotationZ(0.25)).multiply(new T.Matrix4().makeScale(1.8, 0.18, 2.6)), capC);   // its peak, at the back
			}
			if (tv) {   // headphones
				for (const sd of [ -1, 1 ]) { onHead(A, ballG, M2.makeTranslation(EAR3[0], EAR3[1], sd * (EAR3[2] + 0.35)).multiply(new T.Matrix4().makeScale(0.95, 1.1, 0.45)), dark); }
				onHead(A, boxG, M2.makeTranslation(HEAD_C3[0], HEAD_C3[1] + 2.5, 0).multiply(new T.Matrix4().makeScale(0.5, 0.3, 3.6)), dark);
			}
			// What he sits on, and what lies beside him.
			if (c.kind === "stool") {
				box(A, at3(base, -0.6, 6.1, 0), 5.4, 0.5, 6.0, c.dir, [ 0.12, 0.13, 0.15 ]);
				for (const sd of [ -1, 1 ]) { tube(A, at3(base, -2.8, 0, sd * 2.6), at3(base, 1.6, 5.9, sd * 2.6), 0.22, grey); tube(A, at3(base, 1.6, 0, sd * 2.6), at3(base, -2.8, 5.9, sd * 2.6), 0.22, grey); }
			} else if (c.kind === "sit") {
				// a hard case: rounded, a handle on top, two latches; silver, black or a dull khaki
				const cc = [ [ 0.62, 0.64, 0.66 ], [ 0.1, 0.11, 0.12 ], [ 0.36, 0.34, 0.27 ], [ 0.5, 0.52, 0.54 ] ][Math.floor(h(14) * 4)].map(x => x * (0.92 + 0.16 * h(18)));
				rbox(A, at3(base, -0.8, 2.75, 0), 6.0, 5.5, 8.4, c.dir, cc, 0.7);
				rbox(A, at3(base, -0.8, 3.6, 0), 6.15, 0.35, 8.55, c.dir, cc.map(x => x * 0.7), 0.15);   // the seam of the lid
				arch(A, at3(base, -0.8, 5.5, 0), 1.1, 0.22, c.dir, dark, 1);
				for (const sd of [ -1, 1 ]) { box(A, at3(base, 2.2, 3.6, sd * 2.4), 0.3, 0.9, 0.7, c.dir, grey); }
			}
			if (!tv) {
				const sd = h(15) < 0.5 ? -1 : 1;
				// the bag: soft and rounded, a front pocket, webbing straps over it and a handle on top, in black, charcoal,
				// navy, olive or brown
				const bc = [ [ 0.07, 0.075, 0.08 ], [ 0.17, 0.18, 0.19 ], [ 0.08, 0.1, 0.17 ], [ 0.17, 0.18, 0.12 ], [ 0.2, 0.14, 0.09 ] ][Math.floor(h(19) * 5)].map(x => x * (0.85 + 0.3 * h(20)));
				const by = c.dir + 0.3 * sd, bp = at3(base, -2.5, 1.7, sd * 7.2), bf = new T.Vector3(Math.cos(by), 0, Math.sin(by)), br = new T.Vector3(-Math.sin(by), 0, Math.cos(by));
				const bat = (a, b, d) => new T.Vector3().copy(bp).addScaledVector(bf, a).addScaledVector(up, b).addScaledVector(br, d);
				rbox(A, bp, 5.0, 3.4, 3.6, by, bc, 0.75);
				rbox(A, bat(0, -0.3, 1.95), 3.6, 2.2, 0.8, by, bc.map(x => x * 1.15), 0.35);                    // the front pocket
				for (const s2 of [ -1, 1 ]) { rbox(A, bat(s2 * 1.4, 0.05, 0), 0.5, 3.5, 3.75, by, bc.map(x => x * 0.55), 0.2); }   // the straps
				arch(A, bat(0, 1.65, 0), 1.0, 0.2, by, bc.map(x => x * 0.55));                                    // the handle
				if (h(16) < 0.4) {   // a laptop open on the grass, the pictures going out
					box(A, at3(base, 3.5, 0.2, -sd * 6.8), 3.0, 0.25, 4.0, c.dir, grey);
					box(A, at3(base, 1.9, 1.5, -sd * 6.8), 0.2, 2.8, 4.0, c.dir, [ 0.16, 0.2, 0.26 ], -0.3);
				}
			} else {
				tube(A, at3(base, 5.6, 0.3, 0), at3(base, -14, 0.3, 6), 0.3, dark);   // the cable away to the boards
			}
		}
		// One material: the bib painted over the jacket by its mask (anti-aliased over a pixel), and the face atlas over
		// the skin of the heads (fading out with distance, as the players').
		const mat = new T.MeshLambertMaterial({ vertexColors: true }), faceTex = G3.fig && G3.fig.faceTex;
		mat.onBeforeCompile = sh => {
			sh.uniforms.uCrewFace = { value: faceTex || null };
			sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aBib; attribute vec3 aFace; varying vec4 vBib; varying vec3 vFace; varying float vCrewD;")
				.replace("#include <project_vertex>", "#include <project_vertex>\nvBib = aBib; vFace = aFace; vCrewD = -mvPosition.z;");
			sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uCrewFace; varying vec4 vBib; varying vec3 vFace; varying float vCrewD;")
				.replace("#include <color_fragment>", `#include <color_fragment>
				{ float bw = max(fwidth(vBib.a), 0.02); diffuseColor.rgb = mix(diffuseColor.rgb, vBib.rgb, smoothstep(-bw, bw, vBib.a)); }
				${faceTex ? "if (vFace.z > 0.5) { vec4 fx = texture2D(uCrewFace, vFace.xy); diffuseColor.rgb = mix(diffuseColor.rgb, fx.rgb, min(0.92, fx.a * (1.0 + 0.8 * smoothstep(150.0, 450.0, vCrewD))) * (1.0 - smoothstep(1750.0, 2300.0, vCrewD))); }" : ""}`);
		};
		mat.customProgramCacheKey = () => (faceTex ? "ff-crew-f" : "ff-crew");
		let first = true;
		for (const A of ends) {
			if (!A.P.length) { continue; }
			const g = new T.BufferGeometry();
			g.setAttribute("position", new T.Float32BufferAttribute(A.P, 3));
			g.setAttribute("normal", new T.Float32BufferAttribute(A.N, 3));
			g.setAttribute("color", new T.Float32BufferAttribute(A.C, 3));
			g.setAttribute("aBib", new T.Float32BufferAttribute(A.B, 4));
			g.setAttribute("aFace", new T.Float32BufferAttribute(A.U, 3));
			g.setIndex(new T.BufferAttribute(new Uint32Array(A.I), 1));
			g.computeBoundingSphere();
			const m = new T.Mesh(g, mat);
			m.userData.ownGeo = true; m.userData.ownMat = first; m.userData.crew = true; first = false;
			st.add(m);
		}
		if (first) { mat.dispose(); }
		for (const g of [ headG, hatG, capG, earG, noseG, cylG, boxG, ballG, archG ]) { g.dispose(); }
		G3.crewMs = Math.round(performance.now() - t0);
	}
