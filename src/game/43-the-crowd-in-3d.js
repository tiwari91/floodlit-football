	/* ---------- the crowd in 3D ----------
	   Every seat a fan, as instances of one shape per level of detail whose vertices are tagged by
	   part (torso, head, arms in two bones and a hand, a scarf, a hat, a flag). What each fan wears is
	   a handful of numbers per instance: a shirt, a jacket over it (closed, open over the shirt, or
	   none), a scarf, a hat, hair. The vertex shader does all the dressing and all the moving (the
	   sway, standing, jumping, clapping, arms up, hands to heads, a flag waved), driven by a handful of
	   uniforms, so the crowd costs the CPU nothing per frame. Three shapes: rounded and detailed for
	   the front rows, lighter in the middle, and the lightest at the back of the far stand and the
	   ends, where a fan is a few pixels. The near stand is only drawn when the camera looks back at it. */
	const crowdMood = { excite: 0, home: 0, away: 0, ooh: 0, wave: 0 };
	const CROWD_U = { uTime: { value: 0 }, uExcite: { value: 0 }, uHome: { value: 0 }, uAway: { value: 0 }, uOoh: { value: 0 }, uWave: { value: 0 }, uOla: { value: 0 }, uOlaA: { value: 0 }, uTense: { value: 0 }, uMid: { value: [ 0, 0, 1, 1 ] },
		uChant: { value: [ 0, 0, 0, 0 ] }, uBeat: { value: [ 0, 0 ] }, uLeave: { value: [ 0, 0 ] }, uSeatC: { value: [ -1, -1, -1 ] },   // the ends' chants and who has gone home (37c)
		uC1: { value: [ 0.9, 0.6, 0.05 ] }, uC2: { value: [ 0.02, 0.03, 0.05 ] }, uCa: { value: [ 0.1, 0.2, 0.6 ] } };   // the home colours and the visitors', for scarves, hats and flags
	// Parts: 0 the light torso, 1 skin (head, neck, nose), 3 the flag, 5 hands, 6 legs, 7 the torso, 8 the
	// upper arm, 9 eyes and mouth, 10 the scarf, 11 the hat, 12 the front of the torso (the shirt, under an
	// open jacket), 13 a cap's peak, 14 the light torso's collar (a scarf, if he has one), 15 the forearm.
	// The arms are modelled pointing straight up from the shoulder (2.7 out, 7.3 up), the elbow 3.25 along;
	// the shader bends and swings them.
	const FAN_SH3 = [ 2.7, 7.3 ], FAN_EL3 = 3.25;
	// A fan's shape, facing +z (the pitch). Every camera looks at the stands from the pitch side, so
	// the faces turned away from it (backs and bottoms) are left out.
	function fanGeometry3D (kind) {   // "lite", "full" or "hi" (the rounded shape for the front rows)
		const lite = kind === "lite" || kind === true, hi = kind === "hi";
		const pos = [], nor = [], part = [], idx = [];
		const quad = (q, n, pt) => {
			const b = pos.length / 3;
			for (let i = 0; i < 4; i++) { const [ x, y, z ] = q[i]; pos.push(x, y, z); nor.push(...(Array.isArray(n[0]) ? n[i] : n)); part.push(pt); }
			idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
		};
		const box = (cx, cy, cz, wt, wb, sy, sz, pt, topPt = pt) => {
			const ht = wt / 2, hb = wb / 2, hy = sy / 2, hz = sz / 2, y0 = cy - hy, y1 = cy + hy;
			const sl = (ht - hb) / sy, ln = Math.hypot(1, sl);
			quad([ [ cx - ht, y1, cz - hz ], [ cx - ht, y1, cz + hz ], [ cx + ht, y1, cz + hz ], [ cx + ht, y1, cz - hz ] ], [ 0, 1, 0 ], topPt);
			quad([ [ cx - hb, y0, cz + hz ], [ cx + hb, y0, cz + hz ], [ cx + ht, y1, cz + hz ], [ cx - ht, y1, cz + hz ] ], [ 0, 0, 1 ], pt);
			quad([ [ cx + hb, y0, cz + hz ], [ cx + hb, y0, cz - hz ], [ cx + ht, y1, cz - hz ], [ cx + ht, y1, cz + hz ] ], [ 1 / ln, -sl / ln, 0 ], pt);
			quad([ [ cx - hb, y0, cz - hz ], [ cx - hb, y0, cz + hz ], [ cx - ht, y1, cz + hz ], [ cx - ht, y1, cz - hz ] ], [ -1 / ln, -sl / ln, 0 ], pt);
		};
		// A rounded part: rings [ y, r, part? ] from bottom to top round (cx, cz), squashed front to back by kz,
		// one segment centred on the front (frontPt: the shirt down an open jacket); the faces turned away from
		// the pitch are left out. A ring's own part, if given, holds from it up.
		const lathe = (cx, cz, rings, segs, kz, pt, frontPt = pt) => {
			const ao = Math.PI / 2 - Math.PI / segs;
			// Each ring faces the average of the slopes above and below it, so he is round up and down as well as
			// round about: with one facing a band, a chest was a barrel with a lid on it.
			const slope = rings.slice(1).map(([ y, q ], j) => { const dy = y - rings[j][0], dr = q - rings[j][1], L = Math.hypot(dy, dr) || 1; return [ dy / L, -dr / L ]; });
			const facing = rings.map((_, j) => { const a = slope[Math.max(0, j - 1)], b = slope[Math.min(slope.length - 1, j)], x = a[0] + b[0], y = a[1] + b[1], L = Math.hypot(x, y) || 1; return [ x / L, y / L ]; });
			// (a point is shared by the faces round it, so there are a third as many for the GPU to move)
			const at = new Map(), point = (j, k, q) => {
				const key = (j * 64 + k % segs) * 32 + q;
				if (!at.has(key)) {
					const a = ao + k / segs * Math.PI * 2, [ y, r ] = rings[j], [ nr, ny ] = facing[j], x = Math.cos(a) * nr, z = Math.sin(a) * nr / kz, l = Math.hypot(x, ny, z) || 1;
					at.set(key, part.length); pos.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r * kz); nor.push(x / l, ny / l, z / l); part.push(q);
				}
				return at.get(key);
			};
			let p = pt;
			for (let j = 0; j < rings.length - 1; j++) {
				const rp = rings[j][2];
				if (rp !== undefined) { p = rp; }
				for (let k = 0; k < segs; k++) {
					const a0 = ao + k / segs * Math.PI * 2, a1 = ao + (k + 1) / segs * Math.PI * 2;
					if (Math.sin((a0 + a1) / 2) < -0.35) { continue; }
					const q = k === 0 && p === pt ? frontPt : p, a = point(j, k + 1, q), b = point(j, k, q), c = point(j + 1, k, q), d = point(j + 1, k + 1, q);
					idx.push(a, b, c, a, c, d);
				}
			}
		};
		// An arm, pointing up from the shoulder: [ distance along, radius, part ] (upper arm 8, forearm 15, hand 5).
		const arm = (sx, rings, segs) => lathe(sx * FAN_SH3[0], 0, rings.map(([ d, r, p ]) => [ FAN_SH3[1] + d, r, p ]), segs, 1, rings[0][2]);
		const finish = () => {
			const g = new THREE.BufferGeometry();
			g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
			g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
			g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
			g.setIndex(idx);
			return g;
		};
		if (lite) {
			// A torso with shoulders (its top ring a collar, for a scarf) and a round head; the arms two flat strips
			// facing the pitch (each with an elbow), enough for arms up across the stand on a goal.
			lathe(0, 0, [ [ 0.6, 2.0 ], [ 5.6, 2.45 ], [ 7.0, 2.15, 14 ], [ 8.3, 0.75 ] ], 8, 0.62, 0);
			lathe(0.05, 0, [ [ 8.4, 0.75 ], [ 9.1, 1.4 ], [ 10.4, 1.58 ], [ 11.25, 1.32 ], [ 11.9, 0.35 ] ], 8, 0.94, 1);
			// the arms: round (three faces of a square tube, the fourth turned away), with a hand at the end
			for (const sx of [ -1, 1 ]) { arm(sx, [ [ -0.2, 0.62, 8 ], [ 3.1, 0.56, 15 ], [ 6.0, 0.46, 5 ], [ 6.9, 0.2 ] ], 4); }
			return finish();
		}
		const S = hi ? 10 : 9, SH = hi ? 12 : 10, SA = hi ? 6 : 5;
		// legs, seen when he stands (one shape for the two of them further back: without any, he hung in the air over his step)
		if (hi) { for (const sx of [ -0.95, 0.95 ]) { lathe(sx, 0.3, [ [ -2.8, 0.72 ], [ 0.9, 0.92 ] ], 6, 1, 6); } } else { lathe(0, 0.1, [ [ -2.9, 1.35 ], [ 1.0, 1.75 ] ], 5, 0.6, 6); }
		// The torso: hips, a chest, square shoulders, the base of the neck; then the neck and the head (a jaw and
		// a crown; the shader picks his hairline).
		lathe(0, 0, hi ? [ [ 0.4, 1.95 ], [ 1.6, 1.98 ], [ 3.4, 1.92 ], [ 5.2, 2.25 ], [ 6.5, 2.5 ], [ 7.2, 2.42 ], [ 7.75, 1.95 ], [ 8.15, 1.25 ], [ 8.5, 0.8 ] ] : [ [ 0.5, 1.95 ], [ 3.2, 1.95 ], [ 6.3, 2.48 ], [ 7.3, 2.3 ], [ 7.95, 1.45 ], [ 8.45, 0.8 ] ], S, 0.64, 7, 12);
		lathe(0, 0, [ [ 8.0, 0.7 ], [ 9.3, 0.72 ] ], hi ? 6 : 5, 1, 1);
		// (the eyes, brows, mouth and the shade under the nose are drawn on it per pixel: crowdFace3D)
		lathe(0.05, 0, hi ? [ [ 8.95, 0.5 ], [ 9.2, 1.1 ], [ 9.6, 1.38 ], [ 10.2, 1.55 ], [ 10.75, 1.6 ], [ 11.25, 1.48 ], [ 11.7, 1.08 ], [ 12.0, 0.35 ] ] : [ [ 8.8, 0.6 ], [ 9.25, 1.2 ], [ 9.75, 1.45 ], [ 10.45, 1.6 ], [ 11.2, 1.45 ], [ 11.7, 1.0 ], [ 12.0, 0.35 ] ], SH, 0.94, 1);
		if (hi) {
			box(0.05, 10.05, 1.5, 0.26, 0.44, 0.6, 0.42, 1);      // the nose
			for (const sx of [ -1, 1 ]) { box(sx * 1.5, 10.25, 0.15, 0.25, 0.25, 0.8, 0.5, 1); }   // ears
		}
		// The arms: shoulder, upper arm, elbow, forearm, wrist and a hand.
		for (const sx of [ -1, 1 ]) {
			arm(sx, hi ? [ [ -0.8, 0.2, 8 ], [ -0.55, 0.66 ], [ 0.0, 0.88 ], [ 0.7, 0.9 ], [ 2.0, 0.8 ], [ 3.1, 0.68, 15 ], [ 4.6, 0.62 ], [ 6.1, 0.48, 5 ], [ 6.6, 0.56 ], [ 7.3, 0.5 ], [ 7.7, 0.15 ] ]
				: [ [ -0.75, 0.25, 8 ], [ -0.2, 0.84 ], [ 1.4, 0.82 ], [ 3.1, 0.68, 15 ], [ 6.0, 0.5, 5 ], [ 6.9, 0.55 ], [ 7.5, 0.15 ] ], SA);
		}
		// The scarf round the neck, its ends down his front; the hat (a beanie, or a cap with its peak). Folded
		// away by the shader unless he wears them.
		lathe(0, 0, [ [ 7.55, 2.3 ], [ 8.05, 1.85 ], [ 8.75, 1.05 ] ], hi ? 8 : 6, 0.72, 10);
		box(0.75, 6.0, 1.62, 0.95, 0.95, 3.6, 0.22, 10);
		lathe(0.05, 0, [ [ 10.35, 1.68 ], [ 10.85, 1.7 ], [ 11.45, 1.56 ], [ 11.95, 1.2 ], [ 12.3, 0.6 ], [ 12.42, 0.1 ] ], hi ? 8 : 6, 0.96, 11);
		box(0.05, 10.75, 2.05, 2.5, 2.5, 0.16, 1.7, 13);
		for (const fx of [ -2, 0, 2 ]) { box(fx, 14.5, 0, 1.9, 1.9, 4, 0.2, 3); }   // a flag held up, in three bands (folded away unless he has one)
		return finish();
	}
	// What a fan wears, packed for the shader: aOut, his jacket's colour; aAcc: [ jacket (0 none, 1 closed,
	// 2 open over the shirt), hat (kind 0 none, 1 beanie, 2 cap; plus 4 x its colour: 0 dark, 1 and 2 the
	// home colours, 3 grey), scarf (0 none, 1 home, 2 the visitors'), hair (0..1: its colour and style) ].
	const FAN_COATS3 = [ "#15181c", "#1b1f25", "#22272e", "#2a2f36", "#1c2838", "#25324a", "#383e46", "#4a3a2c", "#5a4632", "#2e3828", "#3b4a5e", "#5f6670", "#6e2a2a", "#2a2c48", "#7d7466" ];
	function fanLook3D (rnd, o) {   // o: { home, away, night, end }
		const jr = rnd(), jacket = jr < (o.end ? 0.15 : o.night ? 0.45 : 0.22) ? (rnd() < (o.home || o.away ? 0.6 : 0.3) ? 2 : 1) : 0;
		const club = rnd() < 0.16;   // a club jacket (the training top in the second colour)
		const hr = rnd(), hat = o.night ? (hr < 0.2 ? 1 : hr < 0.26 ? 2 : 0) : (hr < 0.05 ? 1 : hr < 0.19 ? 2 : 0);
		const hc = hat ? (rnd() < (o.away ? 0.25 : 0.4) ? (o.away ? 0 : rnd() < 0.6 ? 1 : 2) : rnd() < 0.8 ? 0 : 3) : 0;
		const scarf = rnd() < (o.end ? 0.36 : o.home ? 0.26 : o.away ? 0.26 : 0.12) + (o.night ? 0.08 : 0) ? (o.away ? 2 : 1) : 0;
		return { out: club && !o.away ? o.c2 : FAN_COATS3[Math.floor(rnd() * FAN_COATS3.length)], acc: [ jacket, hat + 4 * hc, scarf, rnd() * 0.999 ] };
	}
	// Dress an instanced crowd: looks[i] from fanLook3D, into the aOut and aAcc attributes.
	function dressFans3D (geo, looks) {
		const n = looks.length, out = new Float32Array(n * 3), acc = new Float32Array(n * 4), shade = new Float32Array(n), C = new THREE.Color();
		looks.forEach((l, i) => { C.set(l.out).offsetHSL(0, 0, ((l.acc[3] * 17.3) % 1 - 0.5) * 0.06); out.set([ C.r, C.g, C.b ], i * 3); acc.set(l.acc, i * 4); shade[i] = l.shade === undefined ? 1 : l.shade; });
		geo.setAttribute("aOut", new THREE.InstancedBufferAttribute(out, 3));
		geo.setAttribute("aAcc", new THREE.InstancedBufferAttribute(acc, 4));
		geo.setAttribute("aShade", new THREE.InstancedBufferAttribute(shade, 1));   // how much of the sky and the lamps reaches his row (under a roof or the tier above: less)
	}
	let crowdMat3 = null;
	// A fan's head, per pixel (in his own shape's frame: x across, y up, z toward the pitch; the head's middle at
	// (0.05, 10.4, 0)): the hairline (high at the front, down at the temples and round behind the ears; long hair
	// down the sides), and on the front of the face eyes with their whites, brows, the shade of the eye sockets and
	// under the nose, and a mouth. Each fades to its average shade once it is smaller than a pixel or two, so a far
	// stand does not sparkle. No texture: a few lines of the shader, for every fan at once.
	const CROWD_FACE_V3 = "varying vec3 vFP; varying float vPt; varying vec3 vSkinF; varying vec3 vHairF; varying float vHairY; varying float vLongH; varying vec3 vHatC; varying float vHatK; varying vec4 vWear; varying vec2 vRow;";
	function crowdFace3D (sh) {
		sh.fragmentShader = sh.fragmentShader
			.replace("#include <common>", `#include <common>
				${CROWD_FACE_V3}`)
			.replace("#include <color_fragment>", `#include <color_fragment>
				// The cloth: folds down the chest and round the waist and the sleeves; a collar and a sponsor's line in the
				// second colour on a club shirt, a zip on a closed jacket. Each fades out before it is a pixel wide.
				bool ffTorso = vPt < 0.5 || (vPt > 6.5 && vPt < 7.5) || (vPt > 11.5 && vPt < 12.5), ffSleeve = (vPt > 7.5 && vPt < 8.5) || vPt > 14.5;
				if (ffTorso || ffSleeve) {
					float cw = max(length(fwidth(vFP)), 1e-4), cf = 1.0 - smoothstep(0.35, 1.1, cw), ph = vWear.x * 50.0;
					float fold = sin(vFP.y * 2.3 + 1.6 * sin(vFP.x * 1.2 + ph) + ph) * sin(vFP.x * 2.1 + 0.5 * vFP.y + ph * 1.7);
					diffuseColor.rgb *= 1.0 + 0.13 * fold * cf;
					if (ffTorso) {
						diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(1.35, 2.3, abs(vFP.x)) * (1.0 - smoothstep(6.4, 7.6, vFP.y));   // the shade of the arms down his sides
						if (vWear.y > 0.5) {   // a club shirt
							float trim = smoothstep(-cw, cw, vFP.y - 8.05);
							trim = max(trim, step(0.55, vWear.x) * (1.0 - smoothstep(0.24 - cw, 0.24 + cw, abs(vFP.y - 6.1))) * (1.0 - smoothstep(1.05 - cw, 1.05 + cw, abs(vFP.x))) * step(0.3, vFP.z) * 0.8);   // some with a sponsor's name across the chest
							diffuseColor.rgb = mix(diffuseColor.rgb, vHatC, clamp(trim, 0.0, 1.0) * (1.0 - smoothstep(0.5, 1.6, cw)));
						} else if (vWear.z > 0.5) { diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.06, 0.1 + cw, abs(vFP.x))) * step(0.0, vFP.z) * cf; }
					}
				}
				if (vPt > 0.5 && vPt < 1.5 && vFP.y <= 9.4) { diffuseColor.rgb *= 0.72; }   // the neck, in the shade of the chin
				if (vPt > 0.5 && vPt < 1.5 && vFP.y > 8.9) {
					vec3 p = vFP - vec3(0.05, 10.4, 0.0);
					float px = max(length(fwidth(p.xy)), 1e-4), fr = smoothstep(0.55, 1.25, p.z);
					// the hair: high on the forehead, lower over the temples and the back of the head
					float side = vHairY - 10.4 - 0.15, front = max(side, 0.62), hl = mix(side, front, fr) - 0.12 * smoothstep(0.6, 1.2, abs(p.x)) * fr;
					float hm = smoothstep(-px, px, p.y - hl);
					hm = max(hm, vLongH * smoothstep(1.0 - px, 1.0 + px, abs(p.x)) * step(-1.1, p.y) * step(p.z, 1.1));
					vec3 col = mix(vSkinF, vHairF, hm * step(vHairY, 50.0));
					if (vHatK > 0.5 && vFP.y > 10.95) { col = vHatC; }
					if (p.z > 0.6 && hm < 0.5) {
						float det = 1.0 - smoothstep(0.06, 0.16, px);   // how much of the drawn detail shows at this size
						float ax = abs(p.x - 0.0), ex = ax - 0.5;
						// the shade of the sockets and under the brow, and down the side of the nose and under it
						float sock = exp(-(ex * ex) / 0.09 - (p.y - 0.12) * (p.y - 0.12) / 0.05);
						float nose = exp(-(p.x * p.x) / 0.03 - (p.y + 0.62) * (p.y + 0.62) / 0.012);
						col *= 1.0 - 0.22 * sock - 0.25 * nose;
						// the eyes: a narrow almond of white, a dark iris in it, the lid's line over it
						float e = length(vec2(ex / 0.22, (p.y - 0.1) / 0.085)), aa = px * 4.0 + 0.05;
						float white = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, e);
						float iris = 1.0 - smoothstep(0.085 - px, 0.085 + px, length(vec2(ex, (p.y - 0.09) * 1.1)));
						float lid = (1.0 - smoothstep(0.03 - px, 0.06 + px, abs(p.y - 0.17 - 0.06 * (1.0 - (ex / 0.22) * (ex / 0.22))))) * step(abs(ex), 0.26);
						vec3 feat = mix(col, vec3(0.74, 0.7, 0.65), white * 0.75);
						feat = mix(feat, vec3(0.1, 0.07, 0.05), max(iris * white, lid * 0.85));
						// the brows: a short, slightly arched stroke over each eye (higher at the outer end, the whole crowd looked cross)
						float by = p.y - 0.43 + 0.03 * (ex / 0.3) + 0.03 * (ex * ex / 0.09);
						float brow = (1.0 - smoothstep(0.045 - px, 0.06 + px, abs(by))) * (1.0 - smoothstep(0.27, 0.32 + px, abs(ex)));
						feat = mix(feat, mix(vHairF, vec3(0.08, 0.06, 0.05), 0.5), brow * 0.85);
						// the mouth: a line, a little darker and redder at its middle
						float mo = (1.0 - smoothstep(0.03 - px, 0.05 + px, abs(p.y + 0.86 + 0.08 * p.x * p.x))) * (1.0 - smoothstep(0.28, 0.33 + px, ax));
						feat = mix(feat, col * vec3(0.55, 0.38, 0.36), mo * 0.9);
						// far off: the features as a soft darker band at the eyes and a hint of a mouth
						vec3 far = col * (1.0 - 0.25 * exp(-(ex * ex) / 0.06 - (p.y - 0.15) * (p.y - 0.15) / 0.04) - 0.15 * exp(-(p.x * p.x) / 0.08 - (p.y + 0.86) * (p.y + 0.86) / 0.01));
						col = mix(far, feat, det);
					}
					diffuseColor.rgb = col;
				}
				// The shade of the row itself: the man in front and those either side close off the light low down, so each
				// row falls away into the dark at its feet; and the rows under a roof or the tier above stand in its shade.
				diffuseColor.rgb *= mix(0.3, 1.0, smoothstep(-0.5, 8.2, vRow.x)) * vRow.y;`);
	}
	function crowdMaterial3D () {
		if (crowdMat3) { return crowdMat3; }
		const m = crowdMat3 = new THREE.MeshLambertMaterial({ color: 0xffffff });
		m.onBeforeCompile = sh => {
			Object.assign(sh.uniforms, CROWD_U);
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", `#include <common>
					attribute float aPart; attribute vec4 aFan; attribute vec3 aSkin; attribute vec3 aOut; attribute vec4 aAcc; attribute float aShade;
					uniform float uTime, uExcite, uHome, uAway, uOoh, uWave, uOla, uOlaA, uTense; uniform vec4 uMid; uniform vec3 uC1, uC2, uCa;
					uniform vec4 uChant; uniform vec2 uBeat, uLeave; uniform vec3 uSeatC;
					${CROWD_FACE_V3}
					// Gone home (37c): an end empties block by block (a block of seats a few metres across has its own turn,
					// and within it they go a few at a time); the share gone is uLeave, the away end's .y, the rest .x.
					float ffKey (vec4 fan) {
						float blk = 0.5;
						#ifdef USE_INSTANCING
						vec2 cell = floor(vec2(instanceMatrix[3].x, instanceMatrix[3].z) / 48.0);
						blk = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
						#endif
						return fract(blk + 0.3 * fract(fan.x * 91.7));
					}
					float ffShare (vec4 fan) { return fan.y < 0.25 ? uLeave.y : uLeave.x * (fan.y > 0.75 ? 1.0 : 0.7); }
					vec2 rot2 (vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }`)
				.replace("#include <color_vertex>", `#include <color_vertex>
					vFP = position; vPt = aPart;
					{
						int pt = int(aPart + 0.5);
						float ffGoneC = step(ffKey(aFan), ffShare(aFan));
						vec3 shirt = vColor.rgb, top = aAcc.x > 0.5 ? aOut : shirt;
						float hatK = mod(aAcc.y, 4.0), hatC = floor(aAcc.y / 4.0 + 0.01);
						vec3 hatCol = hatC < 0.5 ? vec3(0.05, 0.055, 0.065) : hatC < 1.5 ? uC1 : hatC < 2.5 ? uC2 : vec3(0.42, 0.43, 0.45);
						// hair: black, near black, dark brown, brown, fair, grey, auburn; a share long, a share bald
						float hi8 = floor(aAcc.w * 8.0), hf = fract(aAcc.w * 8.0);
						vec3 hairCol = hi8 < 2.0 ? vec3(0.03, 0.025, 0.022) : hi8 < 3.0 ? vec3(0.07, 0.045, 0.03) : hi8 < 4.0 ? vec3(0.16, 0.1, 0.06) : hi8 < 5.0 ? vec3(0.42, 0.3, 0.15) : hi8 < 6.0 ? vec3(0.36, 0.35, 0.34) : hi8 < 7.0 ? vec3(0.3, 0.12, 0.05) : vec3(0.05, 0.04, 0.03);
						if (dot(aSkin, vec3(0.3, 0.59, 0.11)) < 0.3 && hi8 >= 4.0) { hairCol = hi8 < 6.0 && hi8 >= 5.0 ? vec3(0.2, 0.19, 0.18) : vec3(0.035, 0.028, 0.024); }   // fair and auburn hair on fair skin only
						float longH = step(0.68, hf) * step(hi8, 4.5), bald = step(0.86, hf) * step(4.5, hi8);
						float hairY = bald > 0.5 ? 99.0 : longH > 0.5 ? 10.15 : 10.9 - 0.4 * step(0.4, hf);
						vec3 scarfCol = aAcc.z > 1.5 ? (fract(position.y * 0.8) > 0.5 ? uCa : vec3(0.85)) : (fract(position.y * 0.8) > 0.5 ? uC1 : uC2);
						if (pt == 0 || pt == 7) { vColor.rgb = top; }
						if (pt == 12) { vColor.rgb = aAcc.x > 1.5 ? shirt : top; }
						if (pt == 14) { vColor.rgb = aAcc.z > 0.5 ? (aAcc.z > 1.5 ? uCa : uC1) : top; }
						if (pt == 8) { vColor.rgb = top; }
						if (pt == 15) { vColor.rgb = aAcc.x < 0.5 && fract(aFan.x * 5.3) > 0.55 ? aSkin : top; }   // short sleeves on some, without a jacket
						vSkinF = aSkin; vHairF = hairCol; vHairY = hairY; vLongH = longH; vHatC = hatCol; vHatK = hatK;
						bool ffClub = aFan.y > 0.75 && aAcc.x < 0.5 && distance(shirt, uC2) > 0.12 && distance(shirt, uC1) < 0.4;
						vWear = vec4(aFan.x, ffClub && ffGoneC < 0.5 && (pt == 7 || pt == 12 || pt == 0) ? 1.0 : 0.0, aAcc.x > 0.5 && aAcc.x < 1.5 ? 1.0 : 0.0, 0.0); if (vWear.y > 0.5) { vHatC = uC2; }
						if (pt == 1 || pt == 5) {
							vColor.rgb = aSkin;
							if (pt == 1 && position.y > 8.9 && (position.y > hairY || (longH > 0.5 && abs(position.x) > 1.05 && position.y > 9.3 && position.z < 1.2))) { vColor.rgb = hairCol; }
							if (pt == 1 && hatK > 0.5 && position.y > 10.95) { vColor.rgb = hatCol; }   // (the light shape's hat)
						}
						if (pt == 9) { vColor.rgb = vec3(0.05, 0.04, 0.035); }
						if (pt == 10) { vColor.rgb = scarfCol; }
						if (pt == 11 || pt == 13) { vColor.rgb = hatCol; }
						if (pt == 3) { float mid = step(abs(position.x), 1.0); vColor.rgb = aFan.y < 0.25 ? mix(uCa, vec3(0.9), mid) : mix(uC1, uC2, mid); }
						if (pt == 6) { vColor.rgb = (fract(aFan.x * 3.7) > 0.5 ? vec3(0.1, 0.12, 0.18) : vec3(0.16, 0.15, 0.13)) + aOut * 0.08; }
						if (ffGoneC > 0.5 && uSeatC.x >= 0.0) { vColor.rgb = uSeatC * (pt == 6 ? 1.15 : 1.0); }   // his empty seat
					}`)
				.replace("#include <begin_vertex>", "")
				// The moving is worked out with the normal (before begin_vertex), so the arms' normals turn with them.
				.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
					vec3 transformed = vec3(position);
					float phase = aFan.x, side = aFan.y, standy = aFan.z, hasFlag = aFan.w;
					float h1 = fract(phase * 37.13), h2 = fract(phase * 71.71), h3 = fract(phase * 13.37), h4 = fract(phase * 5.77);   // each fan's own habits
					float mood = side > 0.75 ? uHome : side < 0.25 ? uAway : 0.5 * uHome;
					float up = max(mood, 0.0), down = max(-mood, 0.0);
					float excite = clamp(uExcite + up * 0.7, 0.0, 1.0);
					float stand = smoothstep(0.3, 0.7, excite * 0.85 + standy * 0.35 - 0.1 + uOoh * 0.4 * step(0.4, phase));
					stand = max(stand, smoothstep(0.2, 0.6, up) * step(0.12, phase));   // a goal for them: up on their feet, nearly all of them
					float t = uTime;
					// the idle sway: each at his own pace, some barely moving, a few shifting about
					float sway = sin(t * (0.7 + phase * 1.1) + phase * 6.2832) * (0.2 + 0.5 * h4 + 1.4 * excite);
					float bounce = up * abs(sin(t * (5.5 + phase * 2.5) + phase * 6.2832)) * (4.0 + 5.0 * phase) * step(0.25, standy + up * 0.8);
					// The other side's goal: heads drop, and half of them hold their heads in their hands.
					float dej = down * step(0.45, phase);
					float ooh = max(uOoh * step(0.3, phase), dej);
					// The last minutes of a close game: the stands go still, lean in, some on their feet, some with hands to their faces.
					ooh = max(ooh, uTense * 0.55 * step(0.8, h2) * (1.0 - up));
					stand = max(stand, uTense * 0.9 * step(0.72, h1));
					sway *= 1.0 - 0.75 * uTense;
					float armsUp = clamp(up * 1.4 * step(0.15, phase) + ooh * 1.2 + (excite - 0.75) * 2.0 * step(0.6, phase), 0.0, 1.0);
					// A chant from his end (37c): uChant .x/.y how loud the home end and the away end are singing, .z/.w what
					// (0 clapping, 1 scarves up, 2 fists on the beat, 3 arms up swaying, 4 jumping); uBeat their beats, one per
					// end, so a whole end moves together. Most of an end joins in; in the main stand about half the home fans.
					float isA = step(side, 0.25), isH = step(0.75, side), isM = 1.0 - isA - isH;
					// How loud says how many: quiet (open play) it is the singing section, about a third of the end, and nobody
					// in the main stand; loud (a goal, a big moment) nearly all of the end and half the home fans along the side.
					float chRaw = isA * uChant.y + (isH + isM) * uChant.x;
					float chJoin = step(1.0 - clamp(chRaw * 1.25 - 0.1, 0.0, 1.0), h4) * (1.0 - isM * (1.0 - step(0.45, h2) * smoothstep(0.5, 0.8, chRaw)));
					float chL = chJoin * (0.45 + 0.55 * chRaw) * smoothstep(0.0, 0.1, chRaw) * (1.0 - 0.2 * isM);
					float chK = isA > 0.5 ? uChant.w : uChant.z, bp = isA > 0.5 ? uBeat.y : uBeat.x;
					float chClap = chL * (1.0 - step(0.5, chK)), chScarf = chL * step(0.5, chK) * (1.0 - step(1.5, chK));
					float chPump = chL * step(1.5, chK) * (1.0 - step(2.5, chK)), chSway = chL * step(2.5, chK) * (1.0 - step(3.5, chK)), chJump = chL * step(3.5, chK);
					float twirl = smoothstep(0.35, 0.7, up) * step(0.5, aAcc.z) * step(0.5, h3);   // a goal for them: half the scarves go up and round
					chScarf = max(chScarf, twirl);
					float noScarf = 1.0 - step(0.5, aAcc.z); chSway += chScarf * noScarf; chScarf *= 1.0 - noScarf;   // (scarves up without a scarf: arms up, swaying)
					stand = max(stand, smoothstep(0.2, 0.6, chL) * step(0.25, h1 + standy));
					armsUp = max(armsUp, chPump + chSway);
					float beatS = sin(bp), sw2 = sin(bp * 0.5);
					// Gone home, or on his way: the share of his end that has left (uLeave), block by block.
					float lkey = ffKey(aFan), lsh = ffShare(aFan), gone = step(lkey, lsh), going = (step(lkey, lsh + 0.03) - gone) * step(0.001, lsh);
					stand = max(stand, going);
					// La Ola: the Mexican wave, a band of fans standing with their arms up that runs round the bowl.
					#ifdef USE_INSTANCING
					if (uOla > 0.001) {
						vec2 ip = (vec2(instanceMatrix[3].x, instanceMatrix[3].z) - uMid.xy) / uMid.zw;
						float da = mod(atan(ip.y, ip.x) - uOlaA + 3.14159, 6.28318) - 3.14159;
						float ola = uOla * exp(-da * da * 22.0) * (0.75 + 0.25 * phase);
						stand = max(stand, ola); armsUp = max(armsUp, ola);
					}
					#endif
					int ptv = int(aPart + 0.5);
					if (ptv == 1 && position.y > 8.9) { objectNormal = normalize(objectNormal * vec3(1.0, 0.3, 1.0) + vec3(0.0, 0.0, 0.25)); }   // the face lit as a face, not a ball lit from above (its lower half was a dark mask)
					bool body = ptv == 1 || ptv == 7 || ptv == 9 || ptv == 10 || ptv == 11 || ptv == 12 || ptv == 13;
					bool headP = ptv == 1 && position.y > 8.6 || ptv == 9 || ptv == 11 || ptv == 13;
					// Folded away: the scarf without one, the hat (and a cap's peak) without one.
					if ((ptv == 10 && aAcc.z < 0.5) || (ptv == 11 && mod(aAcc.y, 4.0) < 0.5) || (ptv == 13 && abs(mod(aAcc.y, 4.0) - 2.0) > 0.5)) { transformed = vec3(0.0, 9.5, -0.5); }
					if (ptv == 11 && abs(mod(aAcc.y, 4.0) - 2.0) < 0.5) { transformed.y = 10.5 + (transformed.y - 10.5) * 0.8; }   // a cap sits lower than a beanie
					if (ptv == 10 && chScarf > 0.3) { transformed = vec3(position.x * 2.3 + twirl * sin(t * 9.0 + phase * 6.2832) * 1.3, position.y + 5.6 + twirl * 0.6, 0.7 + position.z * 0.12 + twirl * cos(t * 9.0 + phase * 6.2832) * 1.1); }   // the scarf up between his hands
					if (ptv == 0 || ptv == 14) { transformed.y *= 1.0 + 0.45 * stand; }
					if (body) { transformed.y += 3.3 * stand - down * 1.2; transformed.z += down * 0.8; }
					if (headP) { transformed.x += (h2 - 0.5) * 0.7 * (1.0 - up); transformed.z += (h1 - 0.5) * 0.5; transformed.y -= down * 0.5 * step(0.5, h3); }   // a head turned to a neighbour, or forward; hung on a goal against
					if (ptv == 6) { transformed.y += 3.3 * stand; }
					if (ptv == 5 || ptv == 8 || ptv == 15) {
						// The arms, from the shoulder: how far out from his side the upper arm swings (ang: 0 up, about 2.9 down),
						// how far forward (fwd), and the elbow bent forward (bf) and across (bin). Four poses, blended: at rest
						// (forearms on his lap sitting, a few with arms folded), clapping, arms up (fists pumping on a goal),
						// and hands on his head.
						float sg = position.x > 0.0 ? 1.0 : -1.0;
						vec3 pv = vec3(sg * ${FAN_SH3[0].toFixed(1)}, ${FAN_SH3[1].toFixed(1)}, 0.0), d = transformed - pv;
						float sit = 1.0 - stand, folded = step(0.82, h3) * sit;
						float head = clamp(ooh * 1.3, 0.0, 1.0) * (1.0 - up) * step(0.45, h3);
						float upW = clamp(armsUp - head, 0.0, 1.0);
						float clapW = smoothstep(0.42, 0.75, excite) * step(0.5, h2) * (1.0 - step(0.9, uOla)) + 0.9 * up * step(0.75, h1) * step(0.5, h2);
						clapW = clamp(clapW, 0.0, 1.0) * (1.0 - upW) * (1.0 - head);
						float chC = clamp(chClap + chJump * 0.8, 0.0, 1.0);
						clapW = max(clapW, chC * (1.0 - head));
						float clap = mix(sin(t * (11.0 + 3.0 * h1) + phase * 6.2832), beatS, step(0.05, chC));
						float pump = max(abs(sin(t * 6.0 + phase * 6.2832)) * up, max(beatS, 0.0) * step(0.05, chPump));
						vec4 rest = vec4(2.98 - 0.12 * stand, mix(1.25, 0.35, stand) + 0.25 * folded, -0.35 * sit - 1.0 * folded, 0.35 * sit);
						vec4 clp = vec4(2.45, 1.65 + 0.15 * clap, -0.95 - 0.28 * clap, 0.75);
						vec4 upP = vec4(0.28 - 0.18 * h4, 0.2 + 0.7 * pump, 0.0, 0.18);
						vec4 hd = vec4(0.95, 0.35, 2.2, 0.35);
						vec4 sc = vec4(0.62, 0.15, -0.55, 0.12);   // scarf held up over his head, hands apart
						vec4 pose = mix(mix(mix(mix(rest, clp, clapW), upP, upW), sc, clamp(chScarf, 0.0, 1.0) * (1.0 - head)), hd, head);
						if (d.y > ${FAN_EL3.toFixed(2)}) {
							vec2 e = vec2(d.x, d.y - ${FAN_EL3.toFixed(2)});
							e = rot2(e, sg * pose.z); d.x = e.x; d.y = e.y + ${FAN_EL3.toFixed(2)};               // across, about the elbow
							vec2 f = rot2(vec2(d.y - ${FAN_EL3.toFixed(2)}, d.z), pose.y); d.y = f.x + ${FAN_EL3.toFixed(2)}; d.z = f.y;   // forward
						}
						d.xy = rot2(d.xy, -sg * pose.x);                                     // out from his side
						vec2 g = rot2(vec2(d.y, d.z), -pose.w); d.y = g.x; d.z = g.y;        // forward from the shoulder
						vec3 on = objectNormal;
						if (position.y - pv.y > ${FAN_EL3.toFixed(2)}) { on.xy = rot2(on.xy, sg * pose.z); vec2 fn = rot2(on.yz, pose.y); on.y = fn.x; on.z = fn.y; }
						on.xy = rot2(on.xy, -sg * pose.x); vec2 gn = rot2(on.yz, -pose.w); on.y = gn.x; on.z = gn.y;
						objectNormal = on;
						transformed = pv + d;
						transformed.y += 3.3 * stand - down * 1.2 * (1.0 - upW);
						transformed.z += down * 0.8;
					}
					if (ptv == 3) {
						float show = hasFlag * clamp(uWave + up * 1.5 + (excite - 0.55) * 2.0, 0.0, 1.0) * stand;
						transformed = vec3(0.0, 11.0, 0.0) + (transformed - vec3(0.0, 11.0, 0.0)) * show;
						transformed.y += 3.3 * stand;
						transformed.z += sin(t * 7.0 + phase * 6.2832 + transformed.x * 0.9) * 1.1 * show;
					}
					transformed.y += bounce + chJump * max(beatS, 0.0) * 2.6;
					transformed.x += sway * (0.4 + 0.6 * stand) + sw2 * 1.6 * clamp(chSway + chScarf, 0.0, 1.0) + going * (fract(t * 0.12 + phase) - 0.5) * 7.0;   // swaying together; shuffling along the row to the aisle
					// leaning forward or back in the seat (and forward on the edge of it at a chance)
					transformed.z += ((h1 - 0.5) * 0.22 * (1.0 - stand) + uOoh * 0.12 * step(0.3, phase) + dej * 0.08 + uTense * 0.1 * step(0.3, h3)) * max(transformed.y - 1.0, 0.0);
					if (gone > 0.5) {
						// His empty seat, made from his own shape: the torso the seat's back, his legs its pan (the seat is
						// the stand's colour, uSeatC). Everything else folds away; on a bare terrace he just goes.
						bool backP = ptv == 0 || ptv == 7 || ptv == 12 || ptv == 14, panP = ptv == 6;
						if (uSeatC.x < 0.0 || !(backP || panP)) { transformed = vec3(0.0, 0.8, -1.1); }
						else if (backP) { transformed = vec3(clamp(position.x, -2.5, 2.5), 0.75 + clamp((position.y - 1.0) / 7.0, 0.0, 1.0) * 3.0, -1.1 + 0.05 * position.z); objectNormal = vec3(0.0, 0.2, 1.0); }
						else { transformed = vec3(clamp(position.x, -2.5, 2.5), 0.75, clamp(position.z * 0.6, -0.95, 1.45)); objectNormal = vec3(0.0, 1.0, 0.0); }
					}
					vRow = vec2(transformed.y - 3.3 * stand, aShade);
				`);
			crowdFace3D(sh);
		};
		m.customProgramCacheKey = () => "ff-crowd3";
		return m;
	}
	// Fill the bowl: a fan in most seats of every row, in the home colours, with the visitors in the
	// end behind the right-hand goal and gaps for the aisles. B: the bowl's plan and rows. The front
	// rows get the rounded shape, the high rows the light one, as the Graphics setting allows.
	function buildCrowd3D (st, B) {
		const T = THREE, GQ = gfx3(), SEAT = GQ.seat;
		const gs = gstyle || { fill: 0.8 };
		const hk = KITS[homeSide] || KITS[0], ak = KITS[1 - homeSide] || KITS[1];
		const homeC = hk.outfield, homeC2 = hk.second || "#1f2a36", awayC = ak.outfield;
		// What the rest wear under their coats: dark tops, grey and navy, denim blue, some white and light, a little colour.
		const neutrals = [ "#1c2024", "#262b31", "#30363d", "#1e2a38", "#2f4a6a", "#3d4f66", "#4a5057", "#8a8f94", "#c9ccd0", "#e6e4df", "#5c4a3a", "#7a2f2f", "#56663e", "#b9a27c", "#6b4f7a" ];
		const skins = [ "#f1c9a5", "#e0ac86", "#c68a5e", "#9c6a44", "#6e4a30", "#4a3222" ];
		let h = 7919, h2 = 104729;
		const rnd = () => (h = (h * 48271) % 2147483647) / 2147483647, rnd2 = () => (h2 = (h2 * 48271) % 2147483647) / 2147483647;   // (what they wear from its own sequence, so who sits where stays as it was)
		const night = !(cond && cond.ko === "day");
		const lists = { full: [], lite: [], near: [], hi: [], nearHi: [] };
		const fill = clamp((typeof crowdGateFill === "function" ? crowdGateFill() : gs.fill) * GQ.fill, 0.2, 1), terrace = gs.seats === "terrace";   // on a bare terrace they stand
		const endRows = [ [], [] ];
		// The directors' box: the seat nearest the halfway line in the first row above the dugouts is the owner's (45c),
		// left free of a fan so his own figure can sit in it.
		const ownRow = B.rows.findIndex(r => r.h >= 20);
		G3.ownerSeat = null;
		const vis = (leagueMatch ? (leagueMatch.home ? TEAMS[leagueMatch.opp] : YOU) : null) || {}, awayFill = clamp(0.45 + (vis.str || 3) * 0.1, 0.5, 0.95);   // a big club brings a full end
		const AB = typeof awayBlockPlan === "function" ? awayBlockPlan(vis) : null;   // the away fans' block in a corner (43b)
		// How far under cover a row is: the back of the lower tier under the upper one, the back of the upper under the roof.
		const tiers = Math.max(...B.rows.map(w => w.tier)), tierN = B.rows.reduce((o, w) => { o[w.tier] = (o[w.tier] || 0) + 1; return o; }, {}), tierI = B.rows.map((w, i) => i - B.rows.findIndex(q => q.tier === w.tier));
		const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		const shadeOf = (row, i, j) => { const t = tierI[i] / Math.max(1, tierN[row.tier] - 1); return row.tier < tiers ? 1 - 0.42 * ease(0.5, 1, t) : B.roofed && B.roofed(j) ? 1 - 0.38 * ease(0.15, 1, t) : 1; };
		B.rows.forEach((row, i) => {
			const dS = row.d + row.rd * 0.66, ring = B.ring(dS), y = row.h + 1.5;
			for (let j = 0; j < B.N; j++) {
				const a = ring[j], b = ring[B.nxt(j)], L = Math.hypot(b.x - a.x, b.z - a.z), nearSide = B.isNear(j), ai = B.aisles(j);
				for (let s = (i % 2 ? SEAT : SEAT / 2); s < L - SEAT * 0.3; s += SEAT) {
					const u = s / L;
					if (ai.some(v => Math.abs(v - u) * L < 5.5)) { continue; }   // the aisle
					const uj = u + (rnd() - 0.5) * SEAT * 0.22 / L, x = a.x + (b.x - a.x) * uj, z = a.z + (b.z - a.z) * uj;   // not all sat dead centre on the seat: the rows read less like a grid
					if (nearSide && i === ownRow && !G3.ownerSeat && Math.abs(x - FW / 2) <= SEAT * 0.6) { G3.ownerSeat = { x, y: row.h, z, dir: Math.atan2(-(a.nz + b.nz) / 2, -(a.nx + b.nx) / 2) }; continue; }
					if (nearSide && row.h < 20 && Math.abs(x - FW / 2) < 190 * Math.sqrt(S) * 1.24 + 26 && Math.abs(x - FW / 2) > 14) { continue; }   // the dugouts
					const ab = AB ? awayBlockAt(AB, x, z, nearSide) : !nearSide && x > FW + 10 && z > FH * 0.06 && z < FH * 0.94 ? 1 : 0, away = ab === 1;   // the visitors: in the end behind the right-hand goal, in their colours (2: the empty seats between them and the home fans)
					const nx = a.nx + (b.nx - a.nx) * u, nz = a.nz + (b.nz - a.nz) * u;
					if (ab === 2 || !(away ? rnd() < (AB ? AB.fill : awayFill) : rnd() < fill)) { if (B.seats) { seat3D(B.seats[nearSide ? "near" : "main"], x, y - 1.5, z, nx, nz, SEAT, seatColOf(gs, i / B.rows.length, x * 0.37 + z * 0.91)); } continue; }   // an empty seat
					const q = rnd();
					// Behind the goals: the home ends, a standing, flag-waving block striped in the club's two colours.
					const end = !away && !nearSide && (x < -10 || x > FW + 10) && z > FH * 0.12 && z < FH * 0.88;
					const color = away ? (q < 0.68 ? awayC : neutrals[Math.floor(rnd() * neutrals.length)])
						: end ? (q < 0.88 ? (i % 2 ? homeC2 : homeC) : neutrals[Math.floor(rnd() * neutrals.length)])
						: q < 0.47 ? homeC : q < 0.56 ? homeC2 : neutrals[Math.floor(rnd() * neutrals.length)];   // over half in the club's shirt, many under a coat: a real main stand, not a wall of one colour
					const homeShirt = color === homeC || color === homeC2, look = fanLook3D(rnd2, { home: !away && homeShirt, away, night, end, c2: homeC2 });
					look.shade = shadeOf(row, i, j) * (night ? 1 : 0.84);   // (in the sun the pale shirts ran together into one bright sheet)
					const side = away ? 0 : homeShirt || look.acc[2] === 1 ? 1 : 0.5;
					if (end) {   // the home ends' extents, for their banners and big flags
						const e = endRows[x < FW / 2 ? 0 : 1], r = e[i] || (e[i] = { x: 0, y, zMin: 1e9, zMax: -1e9, n: 0 });
						r.x += x; r.n++; r.zMin = Math.min(r.zMin, z); r.zMax = Math.max(r.zMax, z);
					}
					const fan = { x, y, z, ry: Math.atan2(-nx, -nz) + (rnd() - 0.5) * 0.45, side, phase: rnd(), stand: end ? 0.75 + rnd() * 0.25 : terrace ? 0.7 + 0.3 * rnd() : rnd(), flag: rnd() < (end ? 0.2 : away ? 0.14 : 0.1) ? 1 : 0, skin: skins[Math.floor(rnd() * skins.length)], color, look, scale: 1.5 + rnd() * 0.2, wide: 0.86 + rnd() * 0.32, tall: 0.84 + rnd() * 0.32 };
					if ((fan.phase * 91.7) % 1 < 0.05 && !end) { fan.scale *= 0.78; }   // a child
					lists[nearSide ? (i < GQ.nearHiRows ? "nearHi" : "near") : i < GQ.hiRows && !away ? "hi" : i >= GQ.liteRow ? "lite" : "full"].push(fan);
				}
			}
		});
		const mat = crowdMaterial3D(), M = new T.Matrix4(), P = new T.Vector3(), Sc = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(), C = new T.Color();
		const make = (fans, kind) => {
			if (!fans.length) { return null; }
			const geo = fanGeometry3D(kind), n = fans.length;
			const mesh = new T.InstancedMesh(geo, mat, n);
			const fa = new Float32Array(n * 4), sk = new Float32Array(n * 3);
			fans.forEach((f, i) => {
				M.compose(P.set(f.x, f.y, f.z), Q.setFromEuler(E.set(0, f.ry, 0)), Sc.set(f.scale * f.wide, f.scale * f.tall, f.scale));
				// The same colours, not the same shirt: a shade lighter or darker, a little more or less vivid.
				const j1 = (f.phase * 53.17) % 1, j2 = (f.phase * 29.71) % 1, j3 = (f.phase * 83.3) % 1;
				mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(f.color).offsetHSL((j3 - 0.5) * 0.025, (j1 - 0.8) * 0.4, (j2 - 0.62) * 0.26));   // (a touch less vivid on average: replica shirts fade, and neon blocks read as noise)
				fa.set([ f.phase, f.side, f.stand, f.flag ], i * 4);
				C.set(f.skin); sk.set([ C.r, C.g, C.b ], i * 3);
			});
			geo.setAttribute("aFan", new T.InstancedBufferAttribute(fa, 4));
			geo.setAttribute("aSkin", new T.InstancedBufferAttribute(sk, 3));
			dressFans3D(geo, fans.map(f => f.look));
			mesh.frustumCulled = false;
			mesh.userData.ownGeo = true;
			st.add(mesh);
			return mesh;
		};
		// (Light graphics: every fan the light shape, the near stand too.)
		G3.crowd = { full: make(lists.full, "full"), lite: make(lists.lite, "lite"), near: make(lists.near, GQ.liteRow ? "full" : "lite"), hi: make(lists.hi, "hi"), nearHi: make(lists.nearHi, "hi") };
		G3.crowd.count = Object.values(lists).reduce((n, l) => n + l.length, 0);
		if (typeof crowdBanners3D === "function") { crowdBanners3D(st, lists, { homeC, homeC2, awayC }); }   // banners held up, and a big match's tifo (43b)
		const U = (k, hex) => { C.set(hex); CROWD_U[k].value = [ C.r, C.g, C.b ]; };
		U("uC1", homeC); U("uC2", homeC2); U("uCa", awayC);
		{ const sc = typeof seatColOf === "function" ? seatColOf(gs, 0.5, 1) : null; if (sc) { U("uSeatC", sc); } else { CROWD_U.uSeatC.value = [ -1, -1, -1 ]; } }   // an empty seat's colour (none on a terrace)
		dressEnds3D(st, endRows, homeC, homeC2);
	}
	// An empty seat, merged into the stand's mesh: a pan and a back with a gap to the next, facing the pitch.
	// (x, y, z): the middle of the place on the tread; (nx, nz): out from the pitch.
	function seat3D (T, x, y, z, nx, nz, pitch, hex) {
		if (!hex) { return; }
		const c = col3(hex), lit = c.map(v => Math.min(1, v * 1.18 + 0.03)), dark = c.map(v => v * 0.72);
		const hw = Math.min(8, pitch * 0.82) / 2, tx = -nz * hw, tz = nx * hw, P = (o, h) => [ x + nx * o, y + h, z + nz * o ], f = [ -nx, 0, -nz ];
		const Q = (o0, h0, o1, h1, col, want) => { const a = P(o0, h0), b = P(o1, h1); accQuad3(T, [ a[0] - tx, a[1], a[2] - tz ], [ a[0] + tx, a[1], a[2] + tz ], [ b[0] + tx, b[1], b[2] + tz ], [ b[0] - tx, b[1], b[2] - tz ], col, want); };
		Q(-2.2, 0, -2.2, 2.6, dark, f);        // the pan's front edge
		Q(-2.2, 2.6, 1.4, 2.6, lit, [ 0, 1, 0 ]);   // the pan
		Q(1.4, 2.6, 1.9, 7.2, c, f);           // the back, leaning a little
		Q(1.9, 7.2, 2.5, 7.2, lit, [ 0, 1, 0 ]);    // its top edge
	}
	// The home ends on a matchday: a supporters' banner with the club's name along the front, big flags
	// on poles waving over the middle rows, and ticker tape thrown when the home side scores.
	function dressEnds3D (st, endRows, c1, c2) {
		const T = THREE;
		G3.endFlags = null; G3.tape = null; G3.endBanners = null; G3.flares = null; G3.tifo = null;
		const ends = endRows.map(rows => rows.filter(Boolean).filter(r => r.n > 4)).filter(rows => rows.length >= 2);
		if (!ends.length) { return; }
		const club = (leagueMatch ? (leagueMatch.home ? YOU : TEAMS[leagueMatch.opp]) : YOU) || {};
		const ink = lum(c1) < 0.45 ? "#ffffff" : "#0b0f12";
		// The banner: one cloth texture, the club's name between stripes in its colours.
		const bc = document.createElement("canvas"); bc.width = 1024; bc.height = 64;
		const bg = bc.getContext && bc.getContext("2d");
		if (bg && bg.fillText) {
			bg.fillStyle = c1; bg.fillRect(0, 0, 1024, 64);
			bg.fillStyle = c2; bg.fillRect(0, 0, 1024, 7); bg.fillRect(0, 57, 1024, 7);
			bg.font = "900 40px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; bg.textAlign = "center"; bg.textBaseline = "middle"; bg.fillStyle = ink;
			bg.fillText(`${String(club.name || "HOME").toUpperCase()}  ·  ALWAYS WITH YOU`, 512, 34);
		}
		const bannerMat = new T.MeshLambertMaterial({ map: canvasTex3D(bc), side: T.DoubleSide });
		// The big flags: halves in the two club colours.
		const fc = document.createElement("canvas"); fc.width = 64; fc.height = 32;
		const fg = fc.getContext && fc.getContext("2d");
		if (fg) { fg.fillStyle = c1; fg.fillRect(0, 0, 64, 32); fg.fillStyle = c2; fg.fillRect(0, 11, 64, 10); }
		const flagMat = new T.MeshLambertMaterial({ map: canvasTex3D(fc), side: T.DoubleSide });
		const poleMat = new T.MeshLambertMaterial({ color: 0x2a2d31 });
		const flags = [], banners = [];
		let first = true;
		for (const rows of ends) {
			// The banner is draped over the front rows, above the advertising boards (16 high), facing the pitch.
			const front = rows.find(r => r.y > 20) || rows[Math.min(2, rows.length - 1)], mid = rows[Math.min(rows.length - 1, Math.floor(rows.length * 0.55))];
			const r0 = rows[0], fx = r0.x / r0.n, toPitch = fx < FW / 2 ? 1 : -1, span = front.zMax - front.zMin, bw = span * 0.72, bh = Math.min(26, bw / 20);   // held up at the very front, clear of every fan
			const banner = new T.Mesh(new T.PlaneGeometry(bw, bh), bannerMat);
			banner.userData.ownGeo = true; banner.userData.ownMat = first; first = false;
			banner.rotation.y = toPitch > 0 ? Math.PI / 2 : -Math.PI / 2;
			banner.position.set(fx + toPitch * 2, 16 + bh / 2 + 2, (front.zMin + front.zMax) / 2);
			st.add(banner); banners.push({ mesh: banner, x: banner.position.x, toPitch });
			const mx = mid.x / mid.n;
			for (let k = 0; k < 3; k++) {
				const z = mid.zMin + (mid.zMax - mid.zMin) * (0.22 + 0.28 * k), base = mid.y + 2;
				const pole = new T.Mesh(G3.geo.box, poleMat); pole.scale.set(0.6, 30, 0.6); pole.position.set(mx, base + 15, z); st.add(pole);
				const geo = new T.PlaneGeometry(26, 15, 10, 4); geo.translate(13, 0, 0);
				const cloth = new T.Mesh(geo, flagMat); cloth.userData.ownGeo = true;
				cloth.position.set(mx, base + 22, z); cloth.rotation.y = toPitch > 0 ? -Math.PI / 2 : Math.PI / 2;   // flying along the stand, face to the pitch
				st.add(cloth);
				flags.push({ cloth, ry: cloth.rotation.y, rest: Float32Array.from(geo.attributes.position.array), ph: k * 1.7 + (toPitch > 0 ? 0 : 0.9) });
			}
		}
		const holder = new T.Object3D(); holder.userData.ownMat = true; holder.material = flagMat; st.add(holder);   // dispose the shared materials with the stadium
		const holder2 = new T.Object3D(); holder2.userData.ownMat = true; holder2.material = poleMat; st.add(holder2);
		G3.endFlags = flags; G3.endBanners = banners;
		// Ticker tape: one points cloud per stadium, launched from the home ends when the home side scores.
		const NT = 1400, pos = new Float32Array(NT * 3), col = new Float32Array(NT * 3), C1 = new T.Color(c1), C2 = new T.Color(c2), W = new T.Color("#ffffff");
		for (let i = 0; i < NT; i++) { const c = i % 3 === 0 ? C1 : i % 3 === 1 ? C2 : W; col.set([ c.r, c.g, c.b ], i * 3); pos[i * 3 + 1] = -500; }
		const tg = new T.BufferGeometry(); tg.setAttribute("position", new T.BufferAttribute(pos, 3)); tg.setAttribute("color", new T.BufferAttribute(col, 3));
		const tape = new T.Points(tg, new T.PointsMaterial({ size: 5, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false }));
		// A point grows without limit as it nears the camera: a piece by a close-up or replay camera drew as a flat
		// block of the club's colour across the picture. Capped at a few pixels, and gone within 30 units of the lens.
		tape.material.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <fog_vertex>", "gl_PointSize = min(gl_PointSize, 6.0);\n\tif (-mvPosition.z < 30.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }\n#include <fog_vertex>"); };
		tape.userData.ownGeo = true; tape.userData.ownMat = true; tape.frustumCulled = false; tape.visible = false;
		st.add(tape);
		G3.tape = { pts: tape, vel: new Float32Array(NT * 3), t: 0, ends: ends.map(rows => { const r = rows[Math.floor(rows.length * 0.4)]; return { x: r.x / r.n, y: r.y, z0: r.zMin, z1: r.zMax, dir: r.x / r.n < FW / 2 ? 1 : -1 }; }) };
		// Flares and smoke: lit along the front of the home ends when the home side scores. Bright flickering
		// flares, and smoke in the club's colours that billows up and drifts out over the pitch for about ten
		// seconds. One points cloud each, drawn by a small shader so every puff can grow and fade on its own.
		const fl = G3.tape.ends.flatMap(e => [ 0.18, 0.34, 0.5, 0.66, 0.82 ].map((u, i) => ({ x: e.x + e.dir * 6, y: e.y + 12, z: e.z0 + (e.z1 - e.z0) * (u + (Math.random() - 0.5) * 0.06), dir: e.dir, i })));
		const NP = fl.length * 26, sp = new Float32Array(NP * 3), sc = new Float32Array(NP * 3), sa = new Float32Array(NP * 2);
		const tint = [ C1, C2, new T.Color("#d9d4cc") ];
		for (let i = 0; i < NP; i++) { const c = tint[(i % fl.length + Math.floor(i / fl.length)) % 3]; sc.set([ c.r, c.g, c.b ], i * 3); sp[i * 3 + 1] = -500; }
		const sg = new T.BufferGeometry(); sg.setAttribute("position", new T.BufferAttribute(sp, 3)); sg.setAttribute("color", new T.BufferAttribute(sc, 3)); sg.setAttribute("aLife", new T.BufferAttribute(sa, 2));
		const pc = document.createElement("canvas"); pc.width = pc.height = 64;
		const pg = pc.getContext && pc.getContext("2d");
		if (pg && pg.createRadialGradient) { const gr = pg.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.55, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); pg.fillStyle = gr; pg.fillRect(0, 0, 64, 64); }
		const smokeMat = new T.ShaderMaterial({
			uniforms: { map: { value: canvasTex3D(pc) }, uScale: { value: 400 } },
			vertexShader: "attribute vec3 color; attribute vec2 aLife; varying vec3 vC; varying float vA; uniform float uScale;\nvoid main () { vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = color; vA = aLife.y; gl_PointSize = clamp(aLife.x * uScale / -mv.z, 0.0, 260.0); gl_Position = -mv.z < 40.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; }",
			fragmentShader: "uniform sampler2D map; varying vec3 vC; varying float vA;\nvoid main () { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(pow(vC, vec3(0.4545)), t.a * vA); }",
			transparent: true, depthWrite: false
		});
		const smoke = new T.Points(sg, smokeMat); smoke.userData.ownGeo = true; smoke.userData.ownMat = true; smoke.frustumCulled = false; smoke.visible = false; st.add(smoke);
		const fp = new Float32Array(fl.length * 3); fl.forEach((f, i) => fp.set([ f.x, f.y, f.z ], i * 3));
		const fgeo = new T.BufferGeometry(); fgeo.setAttribute("position", new T.BufferAttribute(fp, 3));
		const flare = new T.Points(fgeo, new T.PointsMaterial({ map: G3.glowTex, color: 0xff6a3a, size: 90, sizeAttenuation: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));   // drawn over the fans round it: a flare is held up above their heads
		flare.userData.ownGeo = true; flare.userData.ownMat = true; flare.frustumCulled = false; flare.visible = false; st.add(flare);
		G3.flares = { smoke, flare, fl, t: -1, seed: Array.from({ length: NP }, () => [ Math.random(), Math.random(), Math.random(), Math.random() ]) };
		// The tifo: a giant banner passed up over the whole home end as the teams come out, the club's name
		// on its colours, held over the fans' heads for the kick-off sweep and then pulled away.
		const tr = ends[0], z0 = Math.max(...tr.map(r => r.zMin)), z1 = Math.min(...tr.map(r => r.zMax)), NC = 16;
		if (tr.length >= 3 && z1 - z0 > 100) {
			const tc = document.createElement("canvas"); tc.width = 1024; tc.height = 512;
			const tg2 = tc.getContext && tc.getContext("2d");
			if (tg2 && tg2.fillText) {
				tg2.fillStyle = c1; tg2.fillRect(0, 0, 1024, 512);
				tg2.fillStyle = c2; for (let x = -512; x < 1024; x += 128) { tg2.beginPath(); tg2.moveTo(x, 512); tg2.lineTo(x + 64, 512); tg2.lineTo(x + 576, 0); tg2.lineTo(x + 512, 0); tg2.fill(); }
				tg2.fillStyle = c1; tg2.fillRect(60, 130, 904, 250);
				tg2.fillStyle = c2; tg2.fillRect(60, 130, 904, 12); tg2.fillRect(60, 368, 904, 12);
				tg2.fillStyle = ink; tg2.textAlign = "center"; tg2.textBaseline = "middle";
				const nm = String(club.name || "HOME").toUpperCase();
				tg2.font = `900 ${nm.length > 14 ? 120 : 150}px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif`; tg2.fillText(nm, 512, 262, 860);
			}
			const geo = new T.PlaneGeometry(1, 1, NC, tr.length - 1), pa = geo.attributes.position;
			for (let iy = 0; iy < tr.length; iy++) {
				const r = tr[tr.length - 1 - iy];   // the top of the cloth over the back row
				for (let ix = 0; ix <= NC; ix++) { pa.setXYZ(iy * (NC + 1) + ix, r.x / r.n + 1, r.y + 17, z1 - (z1 - z0) * ix / NC); }
			}
			geo.computeVertexNormals();
			const cloth = new T.Mesh(geo, new T.MeshLambertMaterial({ map: canvasTex3D(tc), side: T.DoubleSide, transparent: true }));
			cloth.userData.ownGeo = true; cloth.userData.ownMat = true; cloth.visible = false; st.add(cloth);
			G3.tifo = { cloth, rest: Float32Array.from(pa.array), t: 0, up: false };
		}
	}
	const homeTifoDay = () => typeof bigMatch !== "function" || !!bigMatch();
	// The tifo is up while the kick-off sweep runs, rippling as the fans under it move; then pulled away in a second and a half.
	function animateTifo3D (k) {
		const tf = G3.tifo;
		if (!tf) { return; }
		// Only for a big match (37d: a derby, a final, a title decider), as the far stand's tifo: an ordinary
		// Saturday has no tifo, so the ones you see mean something.
		const up = (G3.shot === "tifo" || G3.shot === "intro") && !reduceMotion && homeTifoDay();
		if (up) { tf.t = 1.5; } else if (tf.t > 0) { tf.t -= k; }
		tf.cloth.visible = tf.t > 0;
		if (!tf.cloth.visible) { return; }
		const now = performance.now() / 1000, a = tf.cloth.geometry.attributes.position.array, r = tf.rest, drop = 1 - clamp(tf.t / 1.5, 0, 1);
		for (let v = 0; v < a.length; v += 3) { a[v + 1] = r[v + 1] + Math.sin(now * 2.3 + r[v + 2] * 0.03 + r[v + 1] * 0.08) * 1.6 - drop * 14; a[v] = r[v] + Math.sin(now * 1.7 + r[v + 2] * 0.05) * 0.8; }
		tf.cloth.geometry.attributes.position.needsUpdate = true;
		tf.cloth.material.opacity = 1 - drop;
	}
	const FLARE3_T = 11;
	function lightFlares3D () { if (G3.flares && !reduceMotion && !bulkSim) { G3.flares.t = 0; G3.flares.smoke.visible = G3.flares.flare.visible = true; } }
	// Each frame: the flares flicker and burn down; each puff rises from its flare, swells and drifts out over the pitch, then thins away.
	function animateFlares3D (k) {
		const F = G3.flares;
		if (!F || F.t < 0) { return; }
		F.t += k;
		const t = F.t, fl = F.fl, n = fl.length, g = F.smoke.geometry, a = g.attributes.position.array, L = g.attributes.aLife.array;
		if (G3.cam) { F.smoke.material.uniforms.uScale.value = (G3.renderer ? G3.renderer.domElement.height : 800) / (2 * Math.tan(G3.cam.fov * Math.PI / 360)); }
		F.flare.material.opacity = t < 8 ? 0.75 + 0.25 * Math.sin(t * 37) * Math.sin(t * 23) : clamp((9 - t) / 1, 0, 1);
		F.flare.material.size = 84 + 18 * Math.sin(t * 29);
		for (let i = 0; i < F.seed.length; i++) {
			const f = fl[i % n], s = F.seed[i], born = (Math.floor(i / n) / (F.seed.length / n)) * 8 + s[0] * 0.3, age = t - born, life = 5 + 2 * s[1];
			if (age < 0 || age > life) { a[i * 3 + 1] = -500; L[i * 2 + 1] = 0; continue; }
			const u = age / life;
			a[i * 3] = f.x + f.dir * (4 + 9 * age + 2.5 * age * age) * (0.6 + 0.6 * s[2]);
			a[i * 3 + 1] = f.y + 3 + 14 * age - 0.6 * age * age * s[3];
			a[i * 3 + 2] = f.z + (s[3] - 0.5) * 14 * age + 3 * age;   // and a little wind along the end
			L[i * 2] = 16 + 72 * Math.sqrt(u);
			L[i * 2 + 1] = 0.9 * Math.min(1, age / 0.4) * (1 - u * u);
		}
		g.attributes.position.needsUpdate = true; g.attributes.aLife.needsUpdate = true;
		if (t > FLARE3_T) { F.t = -1; F.smoke.visible = F.flare.visible = false; }
	}
	// Each frame: the flags wave (harder when the home end is up), the ticker tape flutters down.
	function animateEnds3D (k) {
		const now = performance.now() / 1000, m = crowdMood;
		// A camera behind a banner (in that end, for a replay) would see its back: hide it then.
		if (G3.endBanners && G3.cam) { for (const b of G3.endBanners) { b.mesh.visible = (G3.cam.position.x - b.x) * b.toPitch > 0; } }
		if (G3.endFlags && !reduceMotion) {
			const amp = 1.2 + 2.2 * clamp(m.excite + Math.max(0, m.home), 0, 1.5);
			for (const f of G3.endFlags) {
				const p = f.cloth.geometry.attributes.position, a = p.array, r = f.rest;
				for (let v = 0; v < a.length; v += 3) { const u = r[v] / 26; a[v + 2] = Math.sin(now * 3.1 + f.ph - r[v] * 0.32) * amp * u + Math.sin(now * 1.7 + r[v + 1] * 0.2) * 0.6 * u; }
				p.needsUpdate = true;
				f.cloth.rotation.z = Math.sin(now * 0.9 + f.ph) * 0.06; f.cloth.rotation.y = f.ry + Math.sin(now * 0.7 + f.ph * 2) * 0.35;   // swung round the pole
			}
		}
		const tp = G3.tape;
		if (!tp || !(tp.t > 0)) { return; }
		tp.t -= k;
		const a = tp.pts.geometry.attributes.position.array, vel = tp.vel;
		for (let i = 0; i < a.length; i += 3) {
			vel[i + 1] = Math.max(vel[i + 1] - 60 * k, -9);
			a[i] += (vel[i] + Math.sin(now * 4 + i) * 6) * k; a[i + 1] += vel[i + 1] * k; a[i + 2] += (vel[i + 2] + Math.cos(now * 3.3 + i) * 6) * k;
			if (a[i + 1] < 0.3 && a[i + 1] > -500) { a[i + 1] = a[i] > 4 && a[i] < FW - 4 ? -1000 : 0.3; vel[i] = vel[i + 2] = 0; }   // it lies where it lands behind the goal line; a piece that comes down on the pitch is gone (lying there, the pieces were white dots all over the penalty area in the wide shots)
			else if (a[i + 1] <= -500) { a[i + 1] = -1000; }
		}
		tp.pts.geometry.attributes.position.needsUpdate = true;
		tp.pts.material.opacity = clamp(tp.t / 1.5, 0, 0.95);
		if (tp.t <= 0) { tp.pts.visible = false; }
	}
	function throwTape3D (second) {
		const tp = G3.tape;
		if (!tp || reduceMotion || bulkSim) { return; }
		const a = tp.pts.geometry.attributes.position.array, vel = tp.vel, n = a.length / 3;
		// (the second volley: every other piece goes up again, the rest are still coming down)
		for (let i = second ? 1 : 0; i < n; i += second ? 2 : 1) {
			const e = tp.ends[i % tp.ends.length], r = Math.random;
			a[i * 3] = e.x + (r() - 0.5) * 20; a[i * 3 + 1] = e.y + 4 + r() * 10; a[i * 3 + 2] = e.z0 + (e.z1 - e.z0) * r();
			vel[i * 3] = e.dir * (12 + r() * 30); vel[i * 3 + 1] = 25 + r() * 45; vel[i * 3 + 2] = (r() - 0.5) * 20;
		}
		tp.pts.geometry.attributes.position.needsUpdate = true;
		tp.pts.visible = true; tp.t = 9;
	}
	// The stands' moods: excitement follows the match's heat; goals, chances and fouls give jolts that fade.
	function animateCrowd3D () {
		if (typeof screen3D === "function" && G3.screen) { screen3D(); }
		const k = frameDt / 1000, m = crowdMood;
		m.excite += ((state === "play" || state === "goal" ? crowdHeat : 0.15) - m.excite) * Math.min(1, k * 2.5);
		if (typeof crowd4Excite === "function") { m.excite = Math.max(m.excite, crowd4Excite()); }   // up for an attack building, or at the referee (37d)
		CROWD_U.uTime.value = reduceMotion ? 0 : performance.now() / 1000;
		CROWD_U.uExcite.value = reduceMotion ? 0.2 : m.excite;
		CROWD_U.uHome.value = m.home; CROWD_U.uAway.value = typeof crowd4AwayDown === "function" && crowd4AwayDown() ? Math.min(m.away, -0.45) : m.away;   // (the away end hushed by a home goal, 37d) CROWD_U.uOoh.value = m.ooh; CROWD_U.uWave.value = m.wave;
		// La Ola: after a long quiet spell (or with the home side two up) the stands start a Mexican
		// wave that runs round the bowl a couple of times. Not with reduced motion.
		const live = state === "play" && freeze <= 0, now = performance.now();
		m.lull = live && crowdHeat < 0.3 ? (m.lull || 0) + k : 0;
		const cruising = live && score[homeSide] - score[1 - homeSide] >= 2 && m.lull > 6;
		if (!reduceMotion && !(m.olaT > 0) && (m.lull > 20 || cruising) && now - (m.olaLast || -1e9) > 70000) { m.olaT = 15; m.olaLast = now; }
		if (state !== "play" && state !== "goal") { m.olaT = 0; }
		if (m.olaT > 0) { m.olaT -= k; m.olaA = (m.olaA || 0) + k * 0.95; }
		m.ola = (m.ola || 0) + ((m.olaT > 1.2 ? 1 : 0) - (m.ola || 0)) * Math.min(1, k * 1.6);
		CROWD_U.uOla.value = reduceMotion ? 0 : m.ola;
		m.tense = (m.tense || 0) + (lateNerves() * (1 - Math.max(0, m.home)) - (m.tense || 0)) * Math.min(1, k * 0.8);   // eased in over a few seconds
		CROWD_U.uTense.value = reduceMotion ? 0 : m.tense;
		if (G3.tape2 > 0) { G3.tape2 -= k; if (G3.tape2 <= 0 && state === "goal") { throwTape3D(true); } }
		animateEnds3D(k); animateFlares3D(k); animateTifo3D(k);
		if (typeof animateBanners3D === "function") { animateBanners3D(k); }   // (43b)
		CROWD_U.uOlaA.value = m.olaA || 0;
		// The ends' chants and the fans gone home (37c).
		const fs = feelStands3D(k), ch = CROWD_U.uChant.value;
		ch[0] = reduceMotion ? 0 : fs[0]; ch[1] = reduceMotion ? 0 : fs[1]; ch[2] = fs[2]; ch[3] = fs[3];
		CROWD_U.uBeat.value = [ feel ? feel.beat[0] : 0, feel ? feel.beat[1] : 0 ];
		CROWD_U.uLeave.value = [ feel ? feel.leave[0] : 0, feel ? feel.leave[1] : 0 ];
		// The LED boards roll on to the next sponsor every seven seconds, in a quick slide (held still with reduced motion).
		if (G3.boardTex && !reduceMotion) { const t = now / 1000, f = t % 7, e = clamp((f - 6.4) / 0.6, 0, 1); G3.boardTex.offset.x = ((Math.floor(t / 7) + e * e * (3 - 2 * e)) % 8) / 8; }
		const mid = CROWD_U.uMid.value; mid[0] = FW / 2; mid[1] = FH / 2; mid[2] = FW / 2 + 160; mid[3] = FH / 2 + 160;
	}
	// The stands' jolts fade: a cheer in a couple of seconds, a gasp quicker.
	function stepCrowdMood (k) {
		const m = crowdMood;
		m.home *= Math.pow(0.5, k / 2.2); m.away *= Math.pow(0.5, k / 2.2);
		m.ooh *= Math.pow(0.5, k / 0.6); m.wave *= Math.pow(0.5, k / 3);
	}
	// Match events, for the stands. home/away here are the home club's fans and the visitors'.
	function ev3d (kind, data) {
		const m = crowdMood, homeFans = homeSide;
		if (kind === "goal") {
			if (data) { staffReact("goal", { team: data.scorer, wild: data.wild, muted: data.muted, mgr: data.mgr }); }
			// A goal: the scoring side's fans jump together on one beat for a few seconds (the home end and the home fans
			// along the side; the away end for theirs), scarves round their heads; at home the paper goes up in two volleys.
			const sEnd = data && data.scorer === homeFans ? 0 : 1;
			if (typeof feelChant3D === "function" && feel && !bulkSim) { feelChant3D(sEnd, "party", 0.84); feel.chant[1 - sEnd] = null; }
			if (sEnd === 0) { m.home = 1; m.away = -1; m.wave = 1; throwTape3D(); lightFlares3D(); G3.tape2 = 1.4; } else { m.away = 1; m.home = -1; }
			m.ooh = 0;
		} else if (kind === "near" || kind === "ooh") { m.ooh = 1; m.excite = Math.min(1, m.excite + 0.35); }
		else if (kind === "roar") { if (!(data > 0.8)) { m.home = Math.max(m.home, 0.5 * (data || 0.5)); } }
		else if (kind === "groan") { m.home = Math.min(m.home, -0.5); }
		else if (kind === "foul") { m.ooh = Math.max(m.ooh, 0.6); }
		else if (kind === "save") { m.ooh = 1; if (data === homeFans) { m.home = Math.max(m.home, 0.5); } else { m.away = Math.max(m.away, 0.5); } }
		else if (kind === "final") { const won = score[homeFans] > score[1 - homeFans], lost = score[homeFans] < score[1 - homeFans]; m.home = won ? 0.8 : lost ? -0.5 : 0; m.away = lost ? 0.8 : won ? -0.5 : 0; }
		else if (kind === "chant") { m.wave = Math.max(m.wave, 0.7); }
	}
	// How far a spot on the pitch is from the 3D camera (sounds fade with it); 0 when not in 3D.
	function listenerDist3D (x, y) {
		if (!view3D() || !G3.cam) { return 0; }
		const sw = endsSwapped(), p = G3.cam.position;
		return Math.hypot((sw ? FW - x : x) - p.x, y - p.z, p.y);
	}
	// Which shot the broadcast is on: wide from the gantry between the action, tight behind a
	// set piece, otherwise following the ball along the near stand.
	const BOSS_FOV3 = 15, CELEB_FOV3 = 12;   // the manager's run and the celebration: long lenses
	const FOLLOW_FOV = 32, FOLLOW_H3 = 0.175, FOLLOW_BACK3 = 0.4, FOLLOW_DEPTH3 = 0.75;   // the close 3D camera: lower and closer than TV broadcast, tracking the ball across the pitch
	// The kick-off sweep: at the start of each half the camera swings in from high over a corner of
	// the ground and comes down to the broadcast position while the 3-2-1 runs, arriving with the
	// whistle. Not with reduced motion.
	let introSweep = null;
	const FOL3 = { pull: 1, lean: 0, lift: 0, side: 0, at: -1e9, rcv: null, rcvAt: -1e9 };   // the close camera's step back and lean (eased: see the follow shot)
	// Then in on the scorer's face: once he has turned to the camera it goes in along the line it is on (or the clearest one
	// near it) from the wide picture to about three metres, holds him there, head and chest, for some two seconds, and backs
	// out again for his team-mates, unless the replay comes first. It is worked out from where his head is drawn, never goes
	// nearer the edge of the pitch than the wide shot does (so no goal, flag or board is in the way), and picks a line with
	// nobody standing in it; if one steps in and there is no way round him, it backs out early. Only the picture: the
	// celebration itself does not know of it. (Reduced motion, Light and Medium: the wide shot throughout.)
	const CELEB_FACE3 = { in: 38, hold: 135, out: 64, dist: 48, fov: 13.5 }, CELEB_TURN3 = [ 0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7 ], CELEB_TURN_BENCH3 = [ ...CELEB_TURN3, 0.95, -0.95, 1.2, -1.2 ];   // (at the bench more men stand round him: it looks further round for a clear line)
	let celebFace = null;
	function celebFace3D (out, h) {
		const C = celeb, F = G3.fig, rig = F && F.rigOf ? F.rigOf.get(h) : null, K = CELEB_FACE3;
		if (!celebFace || celebFace.C !== C) { celebFace = { C, at: -1, t: C.t, w: 0, turn: 0, to: 0, off: false, head: null }; }
		const S = celebFace, from = C.posedAt >= 0 ? C.posedAt + (C.style === 7 ? 28 : 16) : C.kneelAt >= 0 ? C.kneelAt + 66 : -1, dt = clamp(C.t - S.t, 0, 6); S.t = C.t;
		if (S.at < 0 && from >= 0 && C.t >= from && C.t < from + 60) {
			const left = replay && replay.len > 0 && C.t < rpAt() ? rpAt() - C.t : 999; S.at = C.t; S.off = left < K.in + 30; S.hold = clamp(left - K.in - 38, 80, K.hold);   // (no time for it before the replay; or a shorter look, so he is seen among them again before it)
		}
		if (S.at < 0 || !rig || (S.off && S.w <= 0)) { return; }
		if (rig.shirtHead) { S.off = true; }
		const e = rig.neck.matrixWorld.elements, hx = e[12], hy = e[13] + e[5] * 2.1, hz = e[14];
		if (!S.head) { S.head = [ hx, hy, hz ]; S.was = [ hx, hy, hz ]; S.v = [ 0, 0, 0 ]; }
		// (his head followed with a little give, so a hop or a nod does not shake the picture, but not left behind as the others push him along)
		if (dt > 0) { const g = 1 - Math.exp(-dt / 6), n = [ hx, hy, hz ]; for (let i = 0; i < 3; i++) { S.v[i] += (clamp((n[i] - S.was[i]) / dt, -3, 3) - S.v[i]) * (1 - Math.exp(-dt / 9)); S.head[i] += (n[i] + (i === 1 ? 0 : S.v[i] * 7) - S.head[i]) * g; } S.was = n; }
		// how clear each line is: the nearest anyone stands to it between him and the lens
		const aw = Math.atan2(out.eye.z - hz, out.eye.x - hx), a0 = S.w > 0 ? S.a0 : (S.a0 = aw), X = x => (endsSwapped() ? FW - x : x);
		const clear = t => {
			const c = Math.cos(a0 + t), s = Math.sin(a0 + t), ex = hx + c * (K.dist + 8), ez = hz + s * (K.dist + 8);
			if (X(ex) < 24 || X(ex) > FW - 24 || ez < 24 || ez > FH - (C.style === 7 ? 10 : 24)) { return -1; }   // (at the bench he is pushed near the line, and no goal or flag stands there)
			let m = 99;
			for (let i = 0; i < F.n; i++) { const q = F.rigs[i].root.position, x = q.x - hx, z = q.z - hz, u = x * c + z * s; if (Math.hypot(x, z) > 3 && u > 6 && u < K.dist + 26) { m = Math.min(m, Math.abs(x * s - z * c) - Math.max(0, u - K.dist) * 0.3); } }
			return m;
		};
		let best = S.to, most = clear(S.to) + 4;   // (the line it is on, unless another is clearly better)
		for (const t of C.style === 7 ? CELEB_TURN_BENCH3 : CELEB_TURN3) { const m = Math.min(clear(t), 22) - Math.abs(t) * 7; if (m > most + 3) { most = m; best = t; } }
		S.to = best; if (S.w <= 0) { S.turn = S.to; } else { S.turn += clamp((S.to - S.turn) * 0.05, -0.012, 0.012) * dt; }
		if (clear(S.turn) < 5 && C.t > S.at + 20) { S.block = (S.block || 0) + dt; if (S.block > 9) { S.off = true; } } else { S.block = 0; }
		const T = C.t - S.at; S.w = clamp(S.w + dt * (S.off || T > K.in + S.hold ? -1 / K.out : 1 / K.in), 0, 1); if (T > K.in + S.hold) { S.off = true; }
		if (S.w <= 0) { return; }
		// in and out by even steps of nearness (each moment the same part of the way left), slow at both ends
		const u = S.w * S.w * (3 - 2 * S.w), d0 = Math.hypot(out.eye.x - hx, out.eye.z - hz), near = Math.max(0, T - K.in) / S.hold, d = d0 * Math.pow((K.dist - 3 * Math.min(1, near)) / d0, u), a = aw + (Math.atan2(Math.sin(a0 - aw), Math.cos(a0 - aw)) + S.turn) * u;   // (the wide shot goes on swinging round as they gather: in close it holds still)
		const [ px, py, pz ] = S.head;
		out.fov += (K.fov - out.fov) * u; out.eye.set(px + Math.cos(a) * d, out.eye.y + (py + 0.6 - out.eye.y) * u, pz + Math.sin(a) * d);
		out.eye.x = clamp(out.eye.x, 5, FW - 5); out.eye.z = clamp(out.eye.z, 5, FH - 5);   // (never off the grass: he may run on to the line)
		out.look.set(out.look.x + (px - out.look.x) * u, out.look.y + (py - 1.5 - out.look.y) * u, out.look.z + (pz - out.look.z) * u); out.ease = 240 - 200 * u;
	}
	function shot3D (out) {
		const wideDrift = reduceMotion ? 0 : Math.sin(performance.now() / 9000) * FW * 0.1;
		if (window.__ffShot) { const q = window.__ffShot; out.kind = "test"; out.eye.set(q[0], q[1], q[2]); out.look.set(q[3], q[4], q[5]); return out; }   // test harness only: a fixed camera for captures
		if (typeof tunnelWalkActive === "function" && tunnelWalkActive()) {
			// Animated tunnel exit: gently pan from the players celebrating with the crowd / trudging off toward the tunnel mouth.
			const u = reduceMotion ? 0.5 : clamp(tunnelWalk.t / 320, 0, 1), e = smooth3(u);
			out.kind = "tunnel"; out.fov = 34;
			out.eye.set(FW / 2 + (1 - e) * 140 - e * 40, lerp3(140, 82, e), lerp3(FH * 0.42, FH * 0.52, e));
			out.look.set(FW / 2, 16, lerp3(FH - 45, FH + 18, e));
			return out;
		}
		if (benchCam()) {
			// From high in the near stand, inside the ground (that stand itself left out, as for the match camera): from
			// outside and above it, the bottom third of the picture was the back of its roof, and the town round the ground.
			out.kind = "wide"; out.fov = 50;
			out.eye.set(FW / 2 + wideDrift, FH * 0.44, FH + FH * 0.5);
			out.look.set(FW / 2, 30, FH * 0.4);
			return out;
		}
		if (introSweep && state === "play" && !reduceMotion) {
			const T = 1 - freeze / KICKOFF_FREEZE;
			if (freeze > 0 && freezeKind === "kickoff" && T >= 0 && T < 1) {
				// First, where the home end holds up a tifo, a low shot from the pitch looking straight at it, easing in;
				// then the sweep round the ground over the rest of the wait.
				const TT = G3.tifo && homeTifoDay() ? 0.4 : 0;
				if (T < TT) {
					const u = smooth3(T / TT);
					out.kind = "tifo";
					out.eye.set(FW * (0.62 - 0.08 * u), 70 + 20 * u, FH / 2 + 30);
					out.look.set(-120, 60, FH / 2);
					return out;
				}
				const e = smooth3((T - TT) / (1 - TT)), a = -1.05 * (1 - e), R = FH * (1.95 - 1.13 * e);
				out.kind = "intro";
				out.eye.set(FW / 2 + Math.sin(a) * R * 1.25, FH * (1.2 - 0.7 * e), FH / 2 + Math.cos(a) * R);
				out.look.set(FW / 2, 0, FH / 2);
				return out;
			}
			introSweep = null;
		}
		if (replayOn()) { return replayShot(out); }
		const sw = endsSwapped(), WX = x => (sw ? FW - x : x);
		const o = ball.owner;
		const boss = state === "goal" ? bossRun3D() : null;
		if (boss) {
			// The manager's run: a long lens from well out on the pitch, low, panning with him, so he fills a
			// good part of the picture and the near stand behind him is squeezed into a wall of fans. A
			// player who wanders into that line is left out of the picture (see drawFigures3D).
			out.kind = "boss"; out.fov = BOSS_FOV3;
			out.eye.set(boss.x - (boss.vx || 0) * 30 + (boss.vx >= 0 ? -70 : 70), 30, boss.y - 330);
			out.look.set(boss.x + (boss.vx || 0) * 14, 17, boss.y);
			return out;
		}
		if (celebTracking()) {
			// The celebration: a long lens low on the grass off to one side of the scorer (celebEye, 27): he turns to
			// it, his team-mates are seen side-on or from the front, and the fans past them are squeezed into a wall (a
			// wide lens close in made the front rows huge); it swings gently round as he poses.
			const h = celeb.hero;
			const posed = celeb.posedAt >= 0 ? celeb.t - celeb.posedAt : celeb.kneelAt >= 0 ? celeb.t - celeb.kneelAt : 0;
			const arc = posed > 0 && !reduceMotion ? Math.sin(clamp(posed / 140, 0, 1) * Math.PI * 0.65) : 0;
			const zoom = posed > 0 && !reduceMotion ? clamp(posed / 90, 0, 1) * 1.4 : 0;
			const [ ex, ey, ed ] = celebEye(celeb, arc);
			out.kind = "celeb"; out.fov = Math.min(30, CELEB_FOV3 * CELEB_CAM_R / ed) - zoom;   // (closer in, where the grass runs out: a wider lens, the same picture)
			out.eye.set(WX(ex), 40 - zoom * 3, ey);
			out.look.set(WX(h.x), 18, h.y);
			if (celeb.style === 7) { out.ease = 140; }   // (he runs flat out: the picture keeps up with him)
			if (gfxLevel === "high" && !reduceMotion) { celebFace3D(out, h); }
			return out;
		}
		if (typeof cardShow !== "undefined" && cardShow && cardShow.red && cardShow.p && cardShow.t < 95 && state === "play" && !stretcher) {
			// Dramatic red card cutaway: tight framing on the referee raising the red card and the dismissed player.
			const cp = cardShow.p, ref = officials3[0];
			const mx = (cp.x + ref.x) / 2, my = (cp.y + ref.y) / 2, nearSide = my > FH / 2;
			out.kind = "redcard"; out.fov = 16;
			out.eye.set(WX(clamp(mx + (mx < FW / 2 ? 150 : -150), 30, FW - 30)), 44, my + (nearSide ? -270 : 270));
			out.look.set(WX(mx), 19, my);
			return out;
		}
		if (stretcher && state === "play") {
			// The stretcher: the camera goes to the injured man.
			// Framed between the medics and the man on the ground, so both are in the picture as they come on.
			const q0 = stretcherPos() || stretcher.at, q = { x: (q0.x + stretcher.at.x) / 2, y: (q0.y + stretcher.at.y) / 2 };
			out.kind = "stretcher";
			out.eye.set(WX(q.x) + (q.x < FW / 2 ? 150 : -150), 150, clamp(q.y + 320, 120, FH + MY * 0.8));   // off to one side, so the stretcher is seen side-on
			out.look.set(WX(q.x), 8, q.y);
			return out;
		}
		if (setPiece && setPiece.taker && o === setPiece.taker && state === "play" && (setPiece.kind === "free" || setPiece.kind === "pen")) {
			const gx = attackX(setPiece.team), dx0 = gx - ball.x, dy0 = FH / 2 - ball.y, L = Math.hypot(dx0, dy0) || 1, dx = dx0 / L, dy = dy0 / L;
			out.kind = "set" + setPiece.kind + setPiece.team;
			out.eye.set(WX(clamp(ball.x - dx * 250, -MX * 0.5, FW + MX * 0.5)), 110, clamp(ball.y - dy * 250 + 90, -MY * 0.4, FH + MY * 0.5));
			out.look.set(WX(ball.x + dx * 140), 12, ball.y + dy * 140);
			return out;
		}
		const fx0 = o ? o.x : ball.x, fy0 = o ? o.y : ball.y, vx = o ? o.vx : ball.vx, vy = o ? o.vy : ball.vy;
		let tx = fx0 + vx * 14, ty0 = fy0 + vy * 14;
		// Your pass on its way (no one on the ball yet): the picture holds the ball and the man it is meant for, who is
		// the man you now control (a long or through ball would otherwise leave him off the screen for a while).
		// It sets off the moment you play it: while the passer winds up the ball is still at his feet.
		const winding = !!o && o.team === 0 && o.windUp > 0 && o !== receiver;
		const rcv = (!o || winding) && pendingPass && receiver && receiver.team === 0 && players.includes(receiver) ? receiver : null;
		if (rcv) { tx = (tx + rcv.x) / 2; ty0 = (ty0 + rcv.y) / 2; }
		if (camMode === "tv") { return tvShot3D(out, tx, ty0, WX, rcv); }
		const ty = clamp(ty0, FH * 0.22, FH * 0.78);
		// The near touchline is closest to the lens, so the view is narrowest there. Clamp the camera
		// against that width, not the mid-pitch width, so it can travel far enough to keep the near
		// corner flags and both goals in shot.
		// A gameplay camera in the main stand, close enough that the players read as people: it looks at a
		// point that follows the ball part of the way across the pitch, and stands that far back from it.
		const lookZ = FH / 2 + (ty - FH / 2) * FOLLOW_DEPTH3, tanX = Math.tan(FOLLOW_FOV * Math.PI / 360) * G3.cam.aspect;
		const geo = zk => { const eyeH = FH * FOLLOW_H3 * zk, eyeZ = lookZ + FH * FOLLOW_BACK3 * zk; return { eyeH, eyeZ, half: Math.hypot(eyeH, eyeZ - lookZ) * tanX, halfNear: Math.hypot(eyeH, Math.max(1, eyeZ - FH)) * tanX }; };
		const zk0 = camZoomK(), g0 = geo(zk0);   // (zk: the player's camera distance)
		// Two things ease the picture (FOL3, eased over a third of a second, so it never jumps): it steps back a little
		// to fit a pass and its man, or a ball in the air; and in the attacking third it leans toward the goal being
		// attacked (and steps back a touch) so the goal mouth stays in view with the man on the ball.
		const atk = o ? o.team : possTeam, side = atk === 0 ? 1 : atk === 1 ? -1 : 0;
		let pullW = 1, leanW = 0;
		const halfAt = (g, z) => Math.hypot(g.eyeH, g.eyeZ - z) * tanX;   // (half the width the picture shows at depth z)
		if (rcv) { pullW = Math.max((Math.abs(fx0 + vx * 14 - rcv.x) / 2 + 70) / g0.halfNear, 1 + (ball.z || 0) / 200); }
		else if (side) {
			const into = side > 0 ? fx0 : FW - fx0, k = smooth3(clamp((into - FW * 0.6) / (FW * 0.1), 0, 1));
			leanW = k; pullW = 1 + k * Math.max(0, (FW - into) / (1.5 * Math.min(g0.half, halfAt(g0, FH / 2))) - 1);
		}
		const nowF = performance.now(), cut = G3.shot !== "follow" || nowF - FOL3.at > 1000 || reduceMotion;
		if (side && side !== FOL3.side) { if (FOL3.lean < 0.03 || cut) { FOL3.side = side; } else { leanW = 0; } }   // (the other way: ease out first)
		// A new pass of yours: a quick swing out to take in its man for the first third of a second (he was often off the
		// side of the picture for a fifth of a second while the usual easing caught up), then the usual easing.
		if (rcv !== FOL3.rcv) { FOL3.rcv = rcv; FOL3.rcvAt = nowF; }
		const fresh = !!rcv && nowF - FOL3.rcvAt < 350;
		const ef = cut ? 1 : 1 - Math.exp(-Math.min(frameDt, 50) / (fresh ? 40 : rcv ? 180 : 330));
		FOL3.pull += (Math.min(1.7, pullW) - FOL3.pull) * ef; FOL3.lean += (leanW - FOL3.lean) * ef; FOL3.lift += ((rcv ? (ball.z || 0) * 0.4 : 0) - FOL3.lift) * ef; FOL3.at = nowF;
		const g = geo(zk0 * FOL3.pull), { eyeH, eyeZ, halfNear } = g, half = Math.min(g.half, halfAt(g, FH / 2));
		if (rcv) { tx = clamp(tx, rcv.x - halfNear * 0.75, rcv.x + halfNear * 0.75); }   // (too far apart for both even so: the man first)
		if (FOL3.lean > 0.001 && FOL3.side) {
			const s = FOL3.side, gx = s > 0 ? FW : 0;
			const want = gx - s * half * 0.72, lim = fx0 + s * half * 0.78;   // the goal line 72% of the way to the edge; the man no further out than 78%
			const lean = s > 0 ? Math.max(tx, Math.min(want, lim)) : Math.min(tx, Math.max(want, lim));
			tx += (lean - tx) * FOL3.lean;
		}
		tx = half * 2 >= FW ? FW / 2 : clamp(tx, halfNear - MX * 0.55, FW - halfNear + MX * 0.55);
		out.kind = "follow"; out.ease = fresh ? 40 : rcv ? 130 : 0;   // (your pass under way: the picture gets to the man quicker)
		out.eye.set(WX(tx), eyeH, eyeZ);
		out.look.set(WX(tx), 4 + FOL3.lift, lookZ + (ty - lookZ) * 0.5);   // (lift: a lofted pass of yours, looked up to)
		return out;
	}
	// The TV camera: high in the main stand on the halfway side with a longer lens, like the broadcast
	// ("tele") view. It shows about the width of the action (a little over a quarter of the pitch on a wide screen, close enough to read the players,
	// a little less on a portrait phone, where it climbs higher and pulls back so the pitch still fills
	// the picture). It glides along the touchline, never faster than about two thirds of the pitch a
	// second, and barely tilts: the depth it looks at follows the ball across the pitch only a quarter
	// of the way, slowly, which is what keeps it from making anyone queasy.
	// Near the far touchline it tilts up (the eye stays put), so the far stand, its roof and the floodlights come
	// into the top of the picture; it tilts back as play comes away, at the same slow pace as its depth.
	const TVC = { x: 0, z: 0, tilt: 0, at: -1e9, shot: false, punchAt: -1e9 };
	// The desktop broadcast camera: how much of the pitch's width it shows either side of the ball (as a share
	// of the pitch), and how steeply it looks down. Closer and lower makes the players bigger and more side-on.
	const TV_COVER3 = 0.26, TV_ELEV3 = 29, TV_FOLLOW3 = 0.55;   // classic TV broadcast gantry: wide enough to read passing lanes and team shape comfortably
	// The TV camera's glide (see tvShot3D): its aim smoothed twice over, this long each time (seconds); the spring that
	// pulls the camera to it (its stiffness, a second's worth); and the hardest it may speed up or slow down (pitch
	// lengths a second, each second: about half a unit a frame, each frame).
	const TV_AIM_T3 = 0.2, TV_SPRING_W3 = 6, TV_ACC3 = 1.25;
	// A critically damped spring, exactly over dt seconds: position x and speed v pulled to the target with stiffness w.
	function spring3 (x, v, target, w, dt) {
		const e = Math.exp(-w * dt), d = x - target, t = (v + w * d) * dt;
		return [ target + (d + t) * e, (v - w * t) * e ];
	}
	function tvShot3D (out, bx, by, WX, rcv) {
		const asp = G3.cam.aspect, tall = asp < 1;
		const fov = tall ? 46 : asp < 1.5 ? 36 : 30, tanX = Math.tan(fov * Math.PI / 360) * asp;
		// A throw-in on the near side: the thrower stands at the foot of the picture, behind the minimap. The camera
		// eases in a little, looks more steeply down and slides along so he stands clear of the minimap, until just
		// after the ball has gone; then it eases back (TVC.thr, 0 to 1).
		const thrower = setPiece && setPiece.kind === "throw" && setPiece.taker ? setPiece.taker : ball.lastBy && ball.lastBy.throwA > 0 ? ball.lastBy : null;
		const nowT = performance.now();
		if (thrower && thrower.y > FH * 0.6 && state === "play" && !tall) { TVC.thrUntil = nowT + 900; TVC.thrX = thrower.x; }
		const thrOn = nowT < (TVC.thrUntil || 0), thrDt = Math.min(frameDt, 50);
		TVC.thr = reduceMotion ? (thrOn ? 1 : 0) : clamp((TVC.thr || 0) + (thrOn ? 1 : -1) * thrDt / 700, 0, 1);
		const tf = smooth3(TVC.thr);
		// A throw-in on the far side: the picture is about the pitch he throws into, not about him. It used to zoom in on
		// him and tilt up toward the far line, and showed one of his men and a stand full of fans. Now the camera keeps its
		// usual width, looks more steeply down (so the far stand takes little of the picture) and centres on a point
		// about a third of the way in from the far line: he stands at the top, just in front of the boards, with most of
		// his side below him; then it eases back (TVC.thrF, 0 to 1).
		if (thrower && thrower.y < FH * 0.4 && state === "play" && !tall && (ball.owner || ball.y < FH * 0.45)) {
			TVC.thrFUntil = nowT + 900; TVC.thrFX = thrower.x;
			let sx = 0, n = 0;
			for (const p of players) { if (p.team === thrower.team && p.role !== "gk" && p !== thrower) { sx += p.x; n++; } }
			TVC.thrFMid = n ? sx / n : thrower.x;   // (where his side stands, along the line)
		}   // (thrown down the pitch: it lets go at once)
		const thrFOn = nowT < (TVC.thrFUntil || 0);
		TVC.thrF = reduceMotion ? (thrFOn ? 1 : 0) : clamp((TVC.thrF || 0) + (thrFOn ? 1 : -1) * thrDt / 700, 0, 1);
		const tff = smooth3(TVC.thrF);
		// A corner: the taker at the flag and the box he crosses into, both in the picture, like open play near goal.
		// The camera holds on the corner's end, looking a touch more steeply down, a little closer on the near side (the
		// taker stands clear of the key hints) and with no tilt up to the far stand on the far side, until just after the
		// delivery (TVC.cnr, 0 to 1). A new set piece cuts straight to it: the players were moved there all at once.
		const fresh = !!setPiece && setPiece !== TVC.sp;
		TVC.sp = setPiece;
		const cp = cornerPlan, ctk = setPiece && setPiece.kind === "corner" && setPiece.taker;
		if (state === "play" && !tall && cp && (ctk || !cp.delivered)) { TVC.cnrUntil = nowT + 1200; TVC.cnrX = ctk ? ctk.x : TVC.cnrX; TVC.cnrY = ctk ? ctk.y : TVC.cnrY; TVC.cnrGx = cp.gx; TVC.cnrIn = cp.inward; }
		if (cp && cp.delivered && Math.abs(ball.x - TVC.cnrGx) > FMT.box * 2) { TVC.cnrUntil = 0; }   // (cleared upfield: back to following play)
		const cnrOn = nowT < (TVC.cnrUntil || 0);
		TVC.cnr = reduceMotion || (fresh && ctk) ? (cnrOn ? 1 : 0) : clamp((TVC.cnr || 0) + (cnrOn ? 1 : -1) * thrDt / 700, 0, 1);
		const cf = smooth3(TVC.cnr), cNear = TVC.cnrY > FH / 2;
		// Wider than 16:9 (a phone on its side) the picture is shallower: a touch more pitch across and a
		// lower angle, so both touchlines still fit.
		// (pw: a phone on its side. A wide window on a computer is not that: it took the phone's far-off picture, the
		// players half the size they are at 16:9. There the lens stands where it does at 16:9 and shows more to each side.)
		const pw = !tall && asp > 1.78 * 1.02 && (coarse || VH < 520);
		const k = Math.sqrt(Math.max(1, asp / 1.78)), cover = FW * (tall ? 0.13 : pw ? 0.36 * k : TV_COVER3 * Math.max(1, asp / 1.78 * 1.08)) * (1 - (pw ? 0.5 : 0.3) * tf) * (1 - (cNear ? 0.1 : 0) * cf), elev = (tall ? 42 * Math.PI / 180 : Math.asin(Math.sin((pw ? 28 : TV_ELEV3) * Math.PI / 180) / k)) + 0.3 * tf + 0.2 * tff + 0.05 * cf;
		const zk = camZoomK();
		// Where the camera wants to be for an aim point (bx, by): along the touchline, in depth, and its tilt.
		const blendX = x => { if (tf > 0) { x = lerp3(x, TVC.thrX + (TVC.thrX < FW / 2 ? 1 : -1) * cover * 0.3, tf); } if (tff > 0) { x = lerp3(x, clamp(TVC.thrFMid, TVC.thrFX - cover * 0.55, TVC.thrFX + cover * 0.55), tff); } if (cf > 0) { x = lerp3(x, lerp3(TVC.cnrX, TVC.cnrGx + TVC.cnrIn * FMT.box * 0.5, 0.5), cf); } return x; };   // (a throw-in: he stands a third of the way out from the middle, clear of the minimap; a far throw-in: toward where his side stands, he no more than a little over half way out to the edge; a corner: halfway from the flag to the middle of the box)
		const blendY = y => { if (tf > 0) { y = lerp3(y, FH, tf); } if (cf > 0) { y = lerp3(y, FH / 2 + (TVC.cnrY - FH / 2) * 0.8, cf); } return y; };
		const dist = cover * zk / tanX, eyeH = dist * Math.sin(elev), back = dist * Math.cos(elev);   // (zk: the player's camera distance, Near / Normal / Wide)
		const half = cover * zk, halfNear = Math.hypot(eyeH, back - FH / 2) * tanX;
		const clampX = x => (half * 2 >= FW ? FW / 2 : clamp(x, Math.min(FW / 2, halfNear - MX * 0.55), Math.max(FW / 2, FW - halfNear + MX * 0.55)));   // (as far as the near corner flags, no further)
		const want = (ax, ay) => {
			const x = blendX(ax), y = blendY(ay);
			const wantX = clampX(x);
			const wantZ0 = FH * (tall ? 0.5 : 0.66) + (clamp(y, 0, FH) - FH / 2) * (tall ? 0.6 : pw ? 0.25 : TV_FOLLOW3);   // centred a little toward the near side; on a desktop screen it is closer in (players big enough to read, the near touchline may leave the picture) and follows the ball's depth further, so play near either touchline stays in shot
			const wantT = tall ? 0 : smooth3(clamp((FH * 0.32 - y) / (FH * 0.3), 0, 1)) * (1 - tff) * (1 - cf);
			// The bottom of the picture stays on the surround behind the near boards: the near stand is left out of
			// this shot, and past the surround there is only the sky under the end stands (a white gap in the corner
			// with the ball near the near touchline). zMax is where the camera can stand for that. Over a near throw-in
			// or corner a little more of the surround may show, so the taker stands clear of the key hints at the foot
			// of the picture, not on its edge.
			const down = Math.atan2(eyeH - wantT * TV_TILT_H, back + wantT * TV_TILT_Z) + fov * Math.PI / 360;
			const zMax = FH + 13 + TV_NEAR_SPARE3 + Math.max(TV_SPARE_THR3 * tf, cNear ? TV_SPARE_CNR3 * cf : 0) - back + (down < Math.PI / 2 - 0.01 ? eyeH / Math.tan(down) : 0);
			return [ wantX, Math.min(lerp3(lerp3(wantZ0, FH * 1.5, tf), FH * 0.3, tff), zMax), wantT ];   // (at a near throw-in, as close to the touchline as it may; far side: the picture centred a third of the way in from the far line)
		};
		const now = performance.now(), dt = Math.min(frameDt, 50) / 1000;
		// A cut into the shot; and to a set piece at a corner, or one further off than the glide would reach in time.
		if (rcv) { bx = clamp(bx, rcv.x - half * 0.75, rcv.x + half * 0.75); }   // (your pass: too far apart for both, the man first)
		bx = clampX(bx);   // (held at the ends of the ground before it is smoothed: the camera slows into them, it never stops dead)
		const raw = want(bx, by);
		if (G3.shot !== "tv" || now - TVC.at > 1000 || reduceMotion || (fresh && (ctk || Math.abs(raw[0] - TVC.x) > half))) {
			TVC.ax = TVC.bx = bx; TVC.ay = TVC.by = by; TVC.x = raw[0]; TVC.z = raw[1]; TVC.tilt = raw[2]; TVC.vx = 0; TVC.vz = 0;
		} else {
			// The glide. The aim (ahead of the man on the ball, or of the ball, or between it and the man your pass is
			// for) jumps when the ball is struck or changes feet; followed straight, the camera's speed changed in one
			// frame and the whole picture jolted, everyone on the pitch jumping together and back. So the aim is first
			// smoothed (twice, so even its speed changes smoothly), then the camera is pulled to it on a critically
			// damped spring (a speed of its own that only ever changes gradually, and no overshoot), never faster than
			// about two thirds of the pitch a second along the line. Depth glides the same way, slower (quicker at a
			// throw-in). All of it by the time a frame took, so an uneven frame rate glides the same.
			const k = 1 - Math.exp(-dt / TV_AIM_T3), ox = TVC.ax, oy = TVC.ay;
			TVC.bx += (bx - TVC.bx) * k; TVC.by += (by - TVC.by) * k;
			TVC.ax += (TVC.bx - TVC.ax) * k; TVC.ay += (TVC.by - TVC.ay) * k;
			const [ wantX, wantZ, wantT ] = want(TVC.ax, TVC.ay), [ oldX ] = want(ox, oy), slowZ = 1100 - 750 * Math.max(tf, tff), cap = FW * 0.65;
			// (the spring rides along with the aim's own speed, so a steady run is followed without falling behind)
			const x0 = TVC.x, v0 = TVC.vx, va = (wantX - oldX) / dt, [ e, ev ] = spring3(TVC.x - oldX, TVC.vx - va, 0, TV_SPRING_W3, dt);
			TVC.x = wantX + e; TVC.vx = va + ev;
			if (Math.abs(TVC.vx - v0) > FW * TV_ACC3 * dt) { TVC.vx = v0 + Math.sign(TVC.vx - v0) * FW * TV_ACC3 * dt; TVC.x = x0 + (v0 + TVC.vx) / 2 * dt; }   // (and it never speeds up or slows down harder than a heavy camera can)
			if (Math.abs(TVC.vx) > cap) { TVC.vx = Math.sign(TVC.vx) * cap; }
			// (play far off the depth the camera is at, as after a long ball down from the far side: it hurries, so the ball
			// stays in the picture; the hurry grows with the distance, so the glide never changes pace in a frame)
			const hurry = smooth3(clamp((Math.abs(wantZ - TVC.z) - FH * 0.12) / (FH * 0.2), 0, 1));
			[ TVC.z, TVC.vz ] = spring3(TVC.z, TVC.vz, wantZ, 2000 / lerp3(slowZ, 450, hurry), dt);
			TVC.tilt += (wantT - TVC.tilt) * (1 - Math.exp(-dt * 1000 / slowZ));
		}
		TVC.at = now;
		// A shot: the lens punches in on it (about a seventh tighter in an eighth of a second), then eases back
		// out over the next second, as a broadcast director does on a strike. Not with reduced motion.
		if (ball.shot && !TVC.shot && !reduceMotion) { TVC.punchAt = now; }
		TVC.shot = !!ball.shot;
		const pt = now - (TVC.punchAt || -1e9), punch = pt < 0 ? 0 : pt < 130 ? smooth3(pt / 130) : Math.exp(-(pt - 130) / 520);
		out.kind = "tv"; out.fov = fov * (1 - 0.14 * punch);
		out.eye.set(WX(TVC.x), eyeH, TVC.z + back);
		out.look.set(WX(TVC.x), TVC.tilt * TV_TILT_H, TVC.z - TVC.tilt * TV_TILT_Z);
		return out;
	}
	const TV_TILT_H = 60, TV_TILT_Z = 40, TV_NEAR_SPARE3 = 60, TV_SPARE_THR3 = 30, TV_SPARE_CNR3 = 60;   // how far past the foot of the near boards the TV picture may reach: the boards and a strip of the surround, the rest is pitch (and how much further over a near throw-in, a near corner)
	const shotWant = { kind: "", eye: null, look: null };
	function camera3D () {
		if (!shotWant.eye) { shotWant.eye = new THREE.Vector3(); shotWant.look = new THREE.Vector3(); }
		G3.cam.aspect = VW / VH;
		shotWant.fov = 0; shotWant.ease = 0; shot3D(shotWant);
		// Open play uses a wider lens so the near touchline and corner flags fit; a shot may ask for its own; others keep 36.
		G3.cam.fov = shotWant.fov || (shotWant.kind === "follow" ? FOLLOW_FOV : 36);
		G3.cam.updateProjectionMatrix();
		// A new shot is a cut; within a shot the camera glides, eased by elapsed time.
		// The TV shot does its own gliding (along the line, and slower in depth), so it is taken as it is.
		if (shotWant.kind !== G3.shot || shotWant.kind === "tv") { G3.shot = shotWant.kind; G3.eye.copy(shotWant.eye); G3.look.copy(shotWant.look); }
		else {
			const ease = reduceMotion ? 1 : 1 - Math.exp(-frameDt / (shotWant.ease || 240));
			G3.eye.lerp(shotWant.eye, ease); G3.look.lerp(shotWant.look, ease);
		}
		G3.cam.position.copy(G3.eye);
		G3.cam.lookAt(G3.look);
		G3.cam.updateMatrixWorld();
	}
	// The big screen: the score with the two sides' names and colours, redrawn only when it changes
	// (and a GOAL! flash while a goal is being celebrated).
	function screen3D () {
		const S = G3.screen;
		if (!S) { return; }
		const l = leftIsYou ? score[0] : score[1], r = leftIsYou ? score[1] : score[0], goal = state === "goal";
		const hn = $("homeName").textContent || "Home", an = $("awayName").textContent || "Away";
		const key = `${hn}|${an}|${l}|${r}|${goal}|${KITS[0].outfield}${KITS[1].outfield}`;
		if (key === S.key) { return; }
		S.key = key;
		const g = S.cv.getContext && S.cv.getContext("2d");
		if (!g) { return; }
		const w = S.cv.width, h = S.cv.height, lk = leftIsYou ? KITS[0] : KITS[1], rk = leftIsYou ? KITS[1] : KITS[0];
		g.fillStyle = "#06090c"; g.fillRect(0, 0, w, h);
		g.textAlign = "center"; g.textBaseline = "middle";
		if (goal) {
			g.fillStyle = "#f2b52e"; g.font = "800 132px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.fillText("GOAL!", w / 2, h / 2 + 6);
		} else {
			g.fillStyle = lk.outfield; g.fillRect(18, 34, 16, 126);
			g.fillStyle = rk.outfield; g.fillRect(w - 34, 34, 16, 126);
			g.fillStyle = "#ffffff"; g.font = "700 40px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
			g.fillText(hn.toUpperCase().slice(0, 12), 115, h / 2 + 2, 122); g.fillText(an.toUpperCase().slice(0, 12), w - 115, h / 2 + 2, 122);   // clear of the colour bar and of the score
			g.fillStyle = "#f2b52e"; g.font = "800 92px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
			g.fillText(`${l} - ${r}`, w / 2, h / 2 + 5, 118);
		}
		// the LED grain
		g.fillStyle = "rgba(0, 0, 0, 0.28)";
		for (let y = 0; y < h; y += 4) { g.fillRect(0, y, w, 1); }
		S.tex.needsUpdate = true;
	}
	const BALL_R_PER_DIST = 0.0037, BALL_R_MIN3 = 1.9;   // ball radius per unit of camera distance, between the clamps; close up its true size (a man is about 30 tall, so a 22 cm ball is 1.85 across the middle from its centre)
	// Where the ball is drawn while the keeper holds it: between his gloves (the rig as just posed), a
	// little in front of them, blended from where the simulation has it by how far he has gathered it
	// (holdW3). After he lets it go (a throw or a punt) it eases from the last held spot onto its path.
	const HELD_EASE3 = 6;
	function heldBall3D (ow, br, sim) {
		const F = G3.fig, tw = ow ? throwHoldW3(ow) : 0, w = ow ? Math.max(holdW3(ow), tw) : 0, r = ow && F && F.rigOf ? F.rigOf.get(ow) : null;
		if (w > 0 && r) {
			const V = G3.heldV || (G3.heldV = [ new THREE.Vector3(), new THREE.Vector3() ]), a = r.ha[0].getWorldPosition(V[0]), b = r.ha[1].getWorldPosition(V[1]), e = r.root.matrixWorld.elements, fl = Math.hypot(e[0], e[2]) || 1;
			const pr = prep3(ow), s = pr && pr.K === "keeper-short" ? pr.e : 0;   // cocking a throw: in his throwing hand
			const hx = lerp3((a.x + b.x) / 2 + e[0] / fl * br * 0.55, b.x, s), hy = lerp3((a.y + b.y) / 2 + br * 0.45, b.y + br * 0.6, s), hz = lerp3((a.z + b.z) / 2 + e[2] / fl * br * 0.55, b.z, s);
			if (!replayOn() && !odr) { G3.heldLast = { p: ow, at: frame, x: hx, y: hy, z: hz, thr: tw > 0 }; }   // (a replay leaves the live ease alone)
			return { x: lerp3(sim[0], hx, w), y: lerp3(sim[1], hy, w), z: lerp3(sim[2], hz, w), w };
		}
		// A throw-in leaves from over his head: the height it had in his hands is carried along the flight and runs
		// out as it lands (on the spot the simulation has it land), so it goes up on its arc from there.
		const L = G3.heldLast, live = L && !ball.owner && ball.lastBy === L.p && !replayOn() && !odr, t = live ? (frame - L.at) / HELD_EASE3 : 1;
		const u = live && L.thr ? (frame - L.at) / Math.max(8, ball.landT || 24) : 1;
		if (live && ((t >= 0 && t < 1) || (u >= 0 && u < 1))) {
			const k = 1 - smooth3(clamp(t, 0, 1)), lift = u >= 0 && u < 1 ? Math.max(0, L.y - br) * (1 - u) : 0;
			return { x: lerp3(sim[0], L.x, k), y: L.thr ? sim[1] + lift : lerp3(sim[1], L.y, k), z: lerp3(sim[2], L.z, k), w: 0 };
		}
		return null;
	}
	function sync3D () {
		buildStadium3D();
		screen3D();
		const sw = endsSwapped(), WX = x => (sw ? FW - x : x), WD = d => (sw ? Math.PI - d : d);
		camera3D();
		// The broadcast camera sits in the near stand, so that side of the ground (its seats, fans, roof
		// and lights) is only drawn when the camera is out in front of it, looking back.
		const showNear = G3.eye.z < FH + F_SIDE3 - 2 || G3.shot === "intro" || G3.shot === "boss" || G3.shot.startsWith("replay");
		G3.showNear = showNear;
		if (G3.nearRoof) { for (const o of G3.nearRoof) { o.visible = showNear; } }
		if (G3.nearStand) { G3.nearStand.visible = showNear; }
		if (G3.crowd) { for (const m of [ G3.crowd.near, G3.crowd.nearHi ]) { if (m) { m.visible = showNear; } } }
		// The players and the officials, posed and drawn as instances; the stands breathe with the match.
		drawFigures3D(WX, WD);
		animateCrowd3D();
		// The ball, at its true height, rolling; its shadow stays on the grass.
		// True size close up (about as big as a head), growing with the camera's distance so it
		// never shrinks to a speck from the gantry.
		// Taken on the chest or the thigh, the ball is drawn dropping from where he met it to his feet.
		const ow = ball.owner, rs = ow && (ow.recvK === "chest" || ow.recvK === "thigh") && ow.gotAt !== undefined ? frame - ow.gotAt : 99;
		let h = Math.max(0, ball.z || 0, rs >= 0 && rs < 14 ? (ow.recvZ || 0) * Math.pow(1 - rs / 14, 2) : 0), bx = WX(ball.x), bz = ball.y;
		// A keeper's save (27, saveFlight): on along its flight into his gloves; parried, away off them on to its path.
		const sf = !replayOn() && !odr && ball.saved ? saveFlight(frame - ball.saved.at - animLag) : null;
		if (sf) { const k = ball.owner === sf.by ? 0 : smooth3(clamp(sf.over / 5, 0, 1)); bx = lerp3(WX(sf.x), bx, k); bz = lerp3(sf.y, bz, k); h = lerp3(sf.z, h, k); }
		const br = G3.ballR = clamp(G3.cam.position.distanceTo(G3.v.set(bx, h * Z3, bz)) * BALL_R_PER_DIST, BALL_R_MIN3, 5);
		// In the keeper's hands it is drawn between his gloves (heldBall3D), coming up from the grass as he
		// gathers it, and for a few frames after he lets it go it eases from there onto its true path.
		const kb = kidBall3D(br), held = kb ? { ...kb, w: 1 } : heldBall3D(ow, br, [ bx, h * Z3 + br, bz ]);   // (a ball kid's, at a throw-in)
		if (held) { bx = held.x; bz = held.z; h = Math.max(0, held.y - br) / Z3; }
		G3.ball.scale.setScalar(br / 5);
		G3.ball.position.set(bx, h * Z3 + br, bz);
		if (G3.ball.material.color) { G3.ball.material.color.setHex(cond.snow ? 0xff8a30 : 0xffffff); }   // an orange ball in the snow
		const spd = held && held.w > 0.5 ? 0 : Math.hypot(ball.vx, ball.vy);
		if (spd > 0.01 && !reduceMotion) {
			G3.v.set(ball.vy, 0, -(sw ? -ball.vx : ball.vx)).normalize();
			G3.ball.rotateOnWorldAxis(G3.v, spd / br * frameDt / 16.7);
		}
		animateNets3D(bx, bz, h * Z3 + br, frameDt / 16.7);
		railcam3D(bx, frameDt / 16.7);
		varScreen3D();
		// A struck ball leaves a faint trail of ghosts along its last few frames: shots and long balls
		// only (from 9 units a frame, full by 14), so the pace of a strike reads even from the gantry.
		{
			if (G3.trail && G3.trail.scene !== G3.scene) { G3.trail = null; }
			const T = G3.trail || (G3.trail = { scene: G3.scene, hist: [], ghosts: Array.from({ length: 8 }, () => { const m = new THREE.Mesh(G3.ball.geometry, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; G3.scene.add(m); return m; }) });
			T.hist.unshift([ bx, h * Z3 + br, bz ]); if (T.hist.length > 12) { T.hist.length = 12; }
			const pace = reduceMotion || ball.owner ? 0 : clamp((spd - 9) / 5, 0, 1);
			// Spaced by distance back along its path (not by frames), so the streak looks the same at any frame rate.
			T.ghosts.forEach((m, i) => {
				let want = (i + 1) * br * 0.85, at = null;
				for (let j = 1; j < T.hist.length && !at; j++) {
					const p0 = T.hist[j - 1], p1 = T.hist[j], seg = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
					if (seg > 80) { break; }   // a jump (a reset or a replay cut), not flight
					if (seg >= want) { const t = want / (seg || 1); at = [ p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t ]; } else { want -= seg; }
				}
				m.visible = pace > 0 && !!at;
				if (!m.visible) { return; }
				m.position.set(at[0], at[1], at[2]); m.scale.setScalar(br / 5 * (0.94 - i * 0.085)); m.material.opacity = pace * 0.3 * (1 - i / 8.5);
			});
		}
		const sh = 1 / (1 + h / 90), bk = br / 5;
		const [ sux, suz ] = sunDir3D(); G3.ballShadow.position.set(bx + sux * (2.4 * bk + h * 0.07), 0.3, bz + suz * (2.4 * bk + h * 0.07));
		G3.ballShadow.scale.set((5 * sh + 3.2) * bk, 1, (5 * sh + 3.2) * bk);
		// With real shadows the ball casts its own, which slides off along the light as it rises (where a
		// lofted ball will come down); the painted spot stays only as a contact patch on the grass.
		const realB = !!realShadow3D(); G3.ball.castShadow = realB;
		G3.ballShadow.material.opacity = realB ? Math.max(0.36 * sh, 0.5 * clamp(1 - h / 6, 0, 1)) : 0.36 * sh + 0.1;   // (a faint spot stays under a lofted ball too, so its line can be followed)
		ballContact3D(bx, bz, h * Z3, br, spd, held);
		if (G3.shot.startsWith("replay")) { for (const m of Object.values(G3.marks)) { m.visible = false; } return; }   // a clean picture for the replay
		// The markers on the grass.
		// (aids: the marks that help you play the ball, up while a set piece is set up too, so they do not pop in after)
		const mk = G3.marks, me = human(), playing = state === "play" && freeze <= 0, aids = state === "play" && (freeze <= 0 || !!setPiece);
		const isHuman = me && !cutaway3D();   // not during the kick-off sweep, a goal or the stretcher
		for (const m of Object.values(mk)) { m.visible = false; }
		if (isHuman) {
			const x = WX(me.x), z = me.y;
			const chg = charging && ball.owner === me ? clamp((frame - chargeStart) / 50, 0, 1) : 0;
			mk.me.visible = mk.meFill.visible = mk.arrow.visible = mk.cone.visible = true;
			const sw = 1 + 0.35 * switchPulse(me);   // swells for a moment just after a switch
			mk.me.position.set(x, 0.45, z); mk.me.scale.set((22 + chg * 10) * sw, 1, (22 + chg * 10) * sw);
			if (mk.me.material && mk.me.material.color) { mk.me.material.color.setHex(chg > 0.75 ? 0xff453a : chg > 0.35 ? 0xff8c2e : 0xf2b52e); }
			mk.meFill.position.set(x, 0.4, z); mk.meFill.scale.set((22 + chg * 6) * sw, 1, (22 + chg * 6) * sw);
			yourRing3D(mk, x, z, (22 + chg * 10) * sw);   // its dark edge (45d)
			mk.arrow.position.set(x, 0.5, z); mk.arrow.rotation.y = -WD(me.dir);
			mk.cone.position.set(x, coneY3(me) + (reduceMotion ? 0 : Math.sin(frame * 0.15) * 1.5), z);
		}
		if (aids && !receiver && !(ball.owner && ball.owner.team === 0) && !inHands(ball.owner)) {   // who S switches you to: a dashed ring at his feet
			const m = nextSwitchTarget();
			if (m) {   // just outside his side ring (12), drawn in and fainter in a crowd
				const t = switchRingTight(m), R = 16 - 3.3 * t;
				mk.next.visible = true; mk.next.position.set(WX(m.x), 0.45, m.y); mk.next.scale.set(R, 1, R); mk.next.rotation.y = reduceMotion ? 0 : -frame * 0.03;
				mk.next.material.opacity = 0.36 - 0.14 * t;
			}
		}
		if (aids && me && ball.owner === me) {
			const t = passHint(me), zs = cornerZones(me);   // (held: whoever that pass goes to, 45d)
			passGlow3D(mk, me, t);
			if (zs) {   // over your corner: a ring on each place it can go (its key is drawn on it, hud3D)
				zs.forEach(([ [ x, y ] ], i) => {
					const k = "cnr" + i;
					if (!mk[k]) { mk[k] = flat3D(G3.geo.ring, 0xffffff, 0.6); G3.scene.add(mk[k]); }
					mk[k].visible = true; mk[k].position.set(WX(x), 0.52, y); mk[k].scale.set(17, 1, 17);
				});
			}
			if (t) {
				const pulse = reduceMotion ? 19.5 : 19 + Math.sin(frame * 0.14) * 1.4;
				mk.pass.visible = true; mk.pass.position.set(WX(t.x), 0.52, t.y); mk.pass.scale.set(pulse, 1, pulse); mk.pass.rotation.y = reduceMotion ? 0 : frame * 0.025;
			}
			if (playing && offsideOn()) {
				const line = offsideLine(0);
				if (line > FW / 2 + 1) { mk.offside.visible = true; mk.offside.position.set(WX(line), 0.4, FH / 2); mk.offside.scale.set(1.6, 0.5, FH); }
			}
		}
		if (setPiece && setPiece.kind === "free" && ball.owner === setPiece.taker) {
			const R = fkDist();
			mk.fk.visible = true; mk.fk.position.set(bx, 0.45, bz); mk.fk.scale.set(R, 1, R);
			if (setPiece.wall && setPiece.wall.length) {
				const w = setPiece.wall, a = w[0], b = w[w.length - 1];
				const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
				const nx = ball.x - (a.x + b.x) / 2, ny = ball.y - (a.y + b.y) / 2, nl = Math.hypot(nx, ny) || 1;
				mk.wall.visible = true;
				mk.wall.position.set(WX((a.x + b.x) / 2 + nx / nl * 13), 0.5, (a.y + b.y) / 2 + ny / nl * 13);
				mk.wall.scale.set(L + 28, 0.6, 3);
				mk.wall.rotation.y = -WD(Math.atan2(dy, dx));
			}
		}
		if (ball.owner && inHands(ball.owner) && state === "play") {
			mk.keeper.visible = true; mk.keeper.position.set(WX(ball.owner.x), 0.4, ball.owner.y); mk.keeper.scale.set(KEEPER_CLEAR, 1, KEEPER_CLEAR);
		}
		if (tut && tut.marker) {
			const r = 22 + (reduceMotion ? 0 : Math.sin(frame * 0.12) * 4);
			mk.tut.visible = mk.tutFill.visible = true;
			mk.tut.position.set(WX(tut.marker.x), 0.5, tut.marker.y); mk.tut.scale.set(r, 1, r);
			mk.tutFill.position.set(WX(tut.marker.x), 0.45, tut.marker.y); mk.tutFill.scale.set(r, 1, r);
		}
	}
	// Where the ball meets the grass: a soft dark patch right under it (the floodlight shadow above falls off
	// to one side), small and dark as it comes down to the ground, gone by the time it is a few feet up. On a
	// wet pitch a bounce or a hard strike off the grass throws up a little spray (fewer drops on Light).
	const SPRAY_N3 = 40;
	function ballContact3D (bx, bz, hw, br, spd, held) {
		if (G3.contact && G3.contact.scene !== G3.scene) { G3.contact = null; }
		let C = G3.contact;
		if (!C) {
			const c = document.createElement("canvas"); c.width = c.height = 32;
			const g = c.getContext && c.getContext("2d");
			if (g) { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(0, 0, 0, 1)"); gr.addColorStop(0.45, "rgba(0, 0, 0, 0.6)"); gr.addColorStop(1, "rgba(0, 0, 0, 0)"); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
			const blob = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, map: g ? new THREE.CanvasTexture(c) : null, transparent: true, opacity: 0, depthWrite: false }));
			const pg = new THREE.BufferGeometry(), pa = new Float32Array(SPRAY_N3 * 3).fill(-1e4);
			pg.setAttribute("position", new THREE.BufferAttribute(pa, 3).setUsage(THREE.DynamicDrawUsage));
			const dc = document.createElement("canvas"); dc.width = dc.height = 16;
			const dg = dc.getContext && dc.getContext("2d");
			if (dg) { const gr = dg.createRadialGradient(8, 8, 0, 8, 8, 8); gr.addColorStop(0, "rgba(255, 255, 255, 1)"); gr.addColorStop(0.5, "rgba(255, 255, 255, 0.55)"); gr.addColorStop(1, "rgba(255, 255, 255, 0)"); dg.fillStyle = gr; dg.fillRect(0, 0, 16, 16); }
			const drops = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xdfe9f2, map: dg ? new THREE.CanvasTexture(dc) : null, size: 1.3, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false }));
			drops.visible = false; drops.frustumCulled = false;
			G3.scene.add(blob, drops);
			C = G3.contact = { scene: G3.scene, blob, drops, v: new Float32Array(SPRAY_N3 * 3), life: new Float32Array(SPRAY_N3), next: 0, ph: 0, ps: 0, live: 0 };
		}
		// The contact patch: tight and dark on the grass, wider and fainter as the ball rises, gone by about 40 up.
		const near = held && held.w > 0.5 ? 0 : 1 - Math.min(1, hw / 40);
		C.blob.visible = near > 0.01;
		if (C.blob.visible) {
			const r = br * (0.75 + 0.9 * (1 - near));
			C.blob.position.set(bx, 0.35, bz); C.blob.scale.set(r, 1, r);
			C.blob.material.opacity = 0.5 * near * near;
		}
		// The spray: on a bounce (it was coming down and now it is on the grass) or a hard strike off the grass.
		const k = Math.min(3, frameDt / 16.7), wetNow = cond.wet > 0 && !cond.snow;
		const dropping = C.ph - hw, bounce = C.pd > 0.6 && C.ph < 30 && (hw <= 1 || hw > C.ph), strike = hw < 8 && spd > 9 && spd - C.ps > 5 && !ball.owner;
		if (wetNow && !held && !reduceMotion && (bounce || strike)) {
			const n = Math.round((gfxLevel === "light" ? 8 : 22) * Math.min(1.4, cond.wet)), up = bounce ? Math.min(3.2, 1 + C.pd * 0.35) : 2.2;
			const dx = ball.vx || 0, dz = ball.vy || 0, sp = Math.hypot(dx, dz) || 1, sw = endsSwapped() ? -1 : 1;
			for (let i = 0; i < n; i++) {
				const j = C.next, a = Math.random() * Math.PI * 2, out = 0.25 + Math.random() * 0.7;
				C.next = (C.next + 1) % SPRAY_N3;
				const P = C.drops.geometry.attributes.position.array;
				P[j * 3] = bx + Math.cos(a) * br * 0.6; P[j * 3 + 1] = 0.6; P[j * 3 + 2] = bz + Math.sin(a) * br * 0.6;
				C.v[j * 3] = Math.cos(a) * out + sw * dx / sp * 0.5; C.v[j * 3 + 1] = up * (0.5 + Math.random() * 0.7); C.v[j * 3 + 2] = Math.sin(a) * out + dz / sp * 0.5;
				C.life[j] = 1;
			}
			C.live = 1;
		}
		C.pd = dropping > 0 ? dropping / Math.max(0.5, k) : 0; C.ph = hw; C.ps = spd;
		if (C.live) {
			const P = C.drops.geometry.attributes.position.array;
			let alive = 0, top = 0;
			for (let j = 0; j < SPRAY_N3; j++) {
				if (C.life[j] <= 0) { continue; }
				C.life[j] -= 0.045 * k;
				C.v[j * 3 + 1] -= 0.22 * k;
				P[j * 3] += C.v[j * 3] * k; P[j * 3 + 1] += C.v[j * 3 + 1] * k; P[j * 3 + 2] += C.v[j * 3 + 2] * k;
				if (C.life[j] <= 0 || P[j * 3 + 1] < 0) { C.life[j] = 0; P[j * 3 + 1] = -1e4; continue; }
				alive++; top = Math.max(top, C.life[j]);
			}
			C.drops.geometry.attributes.position.needsUpdate = true;
			C.drops.material.opacity = 0.8 * Math.min(1, top * 1.6);
			C.live = alive > 0 ? 1 : 0;
		}
		C.drops.visible = !!C.live;
	}
	// A point on the pitch (x, y, height) to the screen, in the HUD's units; null when it is behind the camera.
	function proj3D (x, y, z) {
		const sw = endsSwapped();
		G3.v.set(sw ? FW - x : x, z, y);
		const d = G3.v.distanceTo(G3.cam.position);
		G3.v.project(G3.cam);
		if (G3.v.z > 1 || G3.v.z < -1) { return null; }
		return { x: (G3.v.x + 1) / 2 * VW, y: (1 - G3.v.y) / 2 * VH, k: VH / (2 * d * Math.tan(G3.cam.fov * Math.PI / 360)) };
	}
	const plate3 = { ctrl: -1, at: 0 }, PLATE_FULL3 = 90;
	// Who's who from the TV camera: a small shirt number over each of your other players, and over whoever
	// gets the ball (either side, not the man you control: he has his plate) his number and surname for a
	// second and a half, as the broadcast puts up the name of the man on the ball.
	const onBall3 = { p: null, at: 0 };
	function tags3D (me) {
		const o = ball.owner;
		if (o && o !== onBall3.p) { onBall3.p = o; onBall3.at = frame; }
		const card = onBall3.p && onBall3.p !== me && frame - onBall3.at < 90 && players.includes(onBall3.p) ? onBall3.p : null;
		const sm = !receiver && !(o && o.team === 0) && !inHands(o) ? nextSwitchTarget() : null;   // he has the S marker over him already
		// (the man a long ball would find has the Q over his head already: his number sat under it)
		const qm = me && ball.owner === me && !cornerZones(me) ? strikerTarget(me) : null;
		G3.tagsAt = drawn;
		ctx.lineJoin = "round";
		ctx.font = "800 11px Barlow, Arial, sans-serif";
		for (const p of players) {
			if (p.team !== 0 || p === me || p === card || p === sm || p === qm || !p.num) { continue; }
			const f = proj3D(p.x, p.y, 0);
			if (!f || f.y > VH || f.x < 0 || f.x > VW) { continue; }   // (his feet out of the picture: his number floated alone over the minimap and the key hints)
			const q = proj3D(p.x, p.y, overHead3(p, 9));
			if (!q) { continue; }
			ctx.globalAlpha = 0.9; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(5, 9, 7, 0.92)"; ctx.fillStyle = "#ffffff";
			ctx.shadowColor = "rgba(0, 0, 0, 0.72)"; ctx.shadowBlur = 4;
			ctx.strokeText(String(p.num), q.x, q.y); ctx.fillText(String(p.num), q.x, q.y);
		}
		ctx.shadowBlur = 0;
		ctx.globalAlpha = 1;
		if (!card) { return; }
		const q = proj3D(card.x, card.y, overHead3(card, 8));
		if (!q) { return; }
		const age = frame - onBall3.at, a = Math.min(1, age / 6, (90 - age) / 12), sur = plateName(card).toUpperCase();
		const txt = `${card.num || ""} ${sur}`.trim();
		ctx.font = "800 12px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
		const w = Math.max(30, (Number(ctx.measureText ? ctx.measureText(txt).width : 0) || txt.length * 7) + 14), h = 17;
		ctx.globalAlpha = a;
		ctx.fillStyle = "rgba(10, 16, 13, 0.88)"; ctx.fillRect(q.x - w / 2, q.y - h, w, h);
		ctx.fillStyle = (KITS[card.team] || KITS[0]).outfield; ctx.fillRect(q.x - w / 2, q.y - 2, w, 2);
		ctx.fillStyle = "#eef2ec"; ctx.fillText(txt, q.x, q.y - h / 2 - 1);
		ctx.globalAlpha = 1;
	}
	// The marker cone over your man sits just over his head (46 up) when he stands. On the grass (a slide, the
	// get-up after it, a fall or a dive) it comes down by MARK_DROP3 with him, eased so it glides rather than jumps;
	// at standing height over a man sitting near the camera it floated far above him, pointing at empty grass.
	// The name plate (10 higher) follows it.
	const MARK_UP3 = 46, MARK_DROP3 = 20;
	// Close in (a set piece's low camera) a mark at a fixed height floated a body's height over the man; far off it sat
	// right. So the marks over a man are placed from the top of his head as drawn (his rig's head joint: lower when he
	// stoops, sits or lies) plus a gap measured on the screen, the same number of pixels at any camera distance.
	function headTop3 (p) {
		const r = G3.fig && G3.fig.rigOf ? G3.fig.rigOf.get(p) : null;
		if (r && r.head && r.root && r.root.visible !== false) { r.head.getWorldPosition(G3.hv || (G3.hv = new THREE.Vector3())); if (G3.hv.y > 0 && G3.hv.y < 60) { return G3.hv.y + (HEAD_C3[1] + HEAD_R3[1]) * (r.root.scale.y || 1); } }   // (the skull's centre over the joint, and its half height: 41)
		return MARK_UP3 - 16 - MARK_DROP3 * (G3.markLow || 0);   // (no body drawn yet: a standing man's height, lower on the grass)
	}
	// The height (world units) gapPx above the top of p's head at this camera distance.
	function overHead3 (p, gapPx) {
		const h = headTop3(p), q = proj3D(p.x, p.y, h), u = q && proj3D(p.x, p.y, h + 4), py = q && u ? (q.y - u.y) / 4 : 0;   // (screen pixels a unit of height, here)
		return h + Math.min(30, py > 0.05 ? gapPx / py : q && q.k > 0.05 ? gapPx / q.k : gapPx);   // (never more than a head or so: a man right under the lens)
	}
	// Where the marker cone over your man sits (its centre: the tip is half its 9 below), worked out once a picture.
	const CONE_GAP_PX = 10, CONE_HALF3 = 4.5;
	function coneY3 (me) {
		if (G3.coneAt === drawn && G3.coneP === me) { return G3.coneY; }
		markLow3(me);   // (eases G3.markLow, for a man without a body yet)
		G3.coneAt = drawn; G3.coneP = me; G3.coneY = overHead3(me, CONE_GAP_PX) + CONE_HALF3;
		return G3.coneY;
	}
	function markLow3 (p) {
		const ctrlMe = players.indexOf(p) === ctrl;
		const down = p.slideAI > 0 || (ctrlMe && p.lunge > 0) || p.fall > 0 || p.dive > 0;
		const gettingUp = (ctrlMe && p.lungeCd > 17 && p.lungeCd <= 31) || (p.slideCd > 94 && p.slideCd <= 108);
		const want = down ? 1 : gettingUp ? 0.6 : 0;
		G3.markLow = (G3.markLow || 0) + (want - (G3.markLow || 0)) * (reduceMotion ? 1 : 0.25);
		return G3.markLow;
	}
	// The HUD over the 3D picture: everything the 2D cameras write in words and marks.
	// Shots that are not about your man: the kick-off sweep, a goal and its celebration, the manager's run, the stretcher. His
	// ring, cone, plate and the off-screen arrow stay off them (close in, they were drawn huge over the scene).
	const cutaway3D = () => state === "intro" || state === "goal" || G3.shot === "intro" || G3.shot === "stretcher" || G3.shot === "celeb" || G3.shot === "boss" || G3.shot === "redcard" || G3.shot === "tunnel";
	function hud3D () {
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
		if (replayOn()) { drawRain(); return; }
		const me = human(), playing = state === "play" && freeze <= 0, aids = state === "play" && (freeze <= 0 || !!setPiece);   // (aids: as in sync3D)
		const zs = aids && me ? cornerZones(me) : null;
		ctx.textAlign = "center"; ctx.textBaseline = "middle";
		for (const p of players) {
			const tiredMark = !p.injured && p.team === 0 && p.role !== "gk" && staOf(p) < TIRED_STA;
			if (!p.yellow && !p.injured && !tiredMark) { continue; }
			const q = proj3D(p.x, p.y, 36);
			if (!q) { continue; }
			if (tiredMark) { drawTired(q.x - 18, q.y - 10); }
			if (p.yellow) {
				ctx.fillStyle = "#ffd21f"; ctx.fillRect(q.x + 6, q.y - 10, 5, 7);
				if (p.yellow > 1) { ctx.fillRect(q.x + 9, q.y - 8, 5, 7); }
			}
			if (p.injured) { ctx.fillStyle = "#ffffff"; ctx.fillRect(q.x - 13, q.y - 10, 7, 7); ctx.fillStyle = "#d8343f"; ctx.fillRect(q.x - 10.5, q.y - 9, 2, 5); ctx.fillRect(q.x - 12, q.y - 7.5, 5, 2); }
		}
		if (aids && !cutaway3D()) { tags3D(me); ctx.textAlign = "center"; ctx.textBaseline = "middle"; }
		if (me && !cutaway3D()) {
			const foot = proj3D(me.x, me.y, 0), top = proj3D(me.x, me.y, coneY3(me) + CONE_HALF3);
			if (foot) {
				drawSprintBar(me, foot.x, foot.y + Math.max(5, 7 * foot.k), Math.max(22, 30 * foot.k));
				if (me.lungeCd > 0 && ball.owner !== me) {   // tackle recharging
					const c = 1 - me.lungeCd / LUNGE_CD, r = 26 * foot.k;
					ctx.strokeStyle = "rgba(255, 255, 255, 0.35)"; ctx.lineWidth = 3;
					ctx.beginPath(); ctx.ellipse(foot.x, foot.y, r, r * 0.42, 0, -Math.PI / 2, -Math.PI / 2 + c * Math.PI * 2); ctx.stroke();
				}
				if ((charging || passCharge) && ball.owner === me) {
					const [ ax, ay ] = chargeAim(me), tip = proj3D(ax, ay, 0);
					if (tip) { drawChargeUI(foot.x, foot.y, tip.x, tip.y, Math.max(0.6, foot.k)); }
				}
				if (charging) {
					const c = clamp((frame - chargeStart) / 50, 0, 1), r = 28 * foot.k;
					ctx.strokeStyle = "#f2b52e"; ctx.lineWidth = 4;
					ctx.beginPath(); ctx.ellipse(foot.x, foot.y, r, r * 0.42, 0, -Math.PI / 2, -Math.PI / 2 + c * Math.PI * 2); ctx.stroke();
				}
			}
			// His surname for a second and a half after you take him over, then only his number and stamina, so the
			// plate stops covering the men around him; the full name is back while he is tired or you are
			// charging a pass or shot. The marker cone already points at him, so the plate has no pointer.
			if (ctrl !== plate3.ctrl) { plate3.ctrl = ctrl; plate3.at = frame; }
			const compact = frame - plate3.at > PLATE_FULL3 && !charging && !passCharge && staOf(me) >= TIRED_STA;
			// Clear of the S marker over the man you would switch to, when he stands just behind you.
			// Also clear of the ball and of anyone standing just beyond him (the camera looks down the pitch, so
			// the man a few yards further on is drawn right where the plate sits).
			const sm = aids && !receiver && !(ball.owner && ball.owner.team === 0) && !inHands(ball.owner) ? nextSwitchTarget() : null, sq = sm && proj3D(sm.x, sm.y, 46);
			const avoid = [];
			if (sq) { avoid.push([ sq.x - 12, sq.y - 30, sq.x + 12, sq.y + 2 ]); }
			if (top) {
				const bq = ball && ball.owner !== me ? proj3D(ball.x, ball.y, ball.z || 0) : null;
				if (bq) { avoid.push([ bq.x - 6, bq.y - 6, bq.x + 6, bq.y + 6 ]); }
				for (const q of players) {
					if (q === me) { continue; }
					const h = proj3D(q.x, q.y, 30);
					if (h && Math.abs(h.y - top.y) < 120 && Math.abs(h.x - top.x) < 200) { avoid.push([ h.x - 8, h.y - 14, h.x + 8, h.y + 14 ]); }
				}
				// the Q over the striker a long ball would find
				if (aids && ball.owner === me && !zs) { const m = strikerTarget(me), qq = m && proj3D(m.x, m.y, 44); if (qq) { avoid.push([ qq.x - 8, qq.y - 9, qq.x + 8, qq.y + 9 ]); } }
				for (const [ [ x, y ] ] of zs || []) { const qq = proj3D(x, y, 0); if (qq) { avoid.push([ qq.x - 10, qq.y - 9, qq.x + 10, qq.y + 9 ]); } }   // (the keys over your corner's three places)
			}
			if (top && me.name) { drawPlate(me, top.x, top.y, compact, false, avoid); ctx.textAlign = "center"; ctx.textBaseline = "middle"; }
			// (no name, as in a friendly: his warnings on their own, 45d; but with his head up against the far boards and
			// the crowd behind them, where the amber cone was lost among the fans' colours, his number on a dark plate)
			const fb = top && !me.name ? proj3D(me.x, -13, 16) : null;
			if (top && !me.name) { if (fb && top.y < fb.y + 30) { drawPlate(me, top.x, top.y, true, false, avoid); } else { bareWarn(me, top.x, top.y); } }
		}
		if (zs) {   // over your corner: the key that sends it to each place, on its ring
			for (const [ [ x, y ], key ] of zs) { const q = proj3D(x, y, 0); if (q) { drawKeyChip(q.x, q.y, key); } }
			ctx.textAlign = "center"; ctx.textBaseline = "middle";
			G3.cnrChips = zs.map(z => z[1]).join(""); G3.cnrChipsAt = drawn;
		}
		if (aids && me && ball.owner === me && !zs) {
			const m = strikerTarget(me), q = m && proj3D(m.x, m.y, 44);
			if (q) {
				ctx.fillStyle = "rgba(242, 181, 46, 0.95)"; ctx.font = "800 15px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
				ctx.fillText("Q", q.x, q.y);
			}
		}
		if (playing && me && ball.owner === me) {
			if (offsideOn()) {
				const line = offsideLine(0);
				if (line > FW / 2 + 1) {
					ctx.fillStyle = "rgba(222, 79, 90, 0.95)"; ctx.font = "800 11px Barlow, Arial, sans-serif";
					for (const o of players) {
						if (o.team !== 0 || o === me || o.role === "gk" || !isOffside(o, line)) { continue; }
						const r = proj3D(o.x, o.y, 0);
						if (r) { ctx.fillText("OFF", r.x, r.y + 12); }
					}
				}
			}
			if (charging && aimY !== null && shotInRange(me)) {   // the shot: where it could end up, and the crosshair
				const power = clamp((frame - chargeStart) / 50, 0, 1), spread = shotSpread(me, power), cb = 55 * Z3;
				const c = [ proj3D(FW, aimY - spread, 0), proj3D(FW, aimY + spread, 0), proj3D(FW, aimY + spread, cb), proj3D(FW, aimY - spread, cb) ];
				if (c.every(Boolean)) {
					ctx.fillStyle = "rgba(242, 181, 46, 0.28)";
					ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let i = 1; i < 4; i++) { ctx.lineTo(c[i].x, c[i].y); } ctx.closePath(); ctx.fill();
				}
				const g = proj3D(FW, aimY, 16), b = proj3D(ball.x, ball.y, 3);
				if (g && b) {
					ctx.save();
					ctx.strokeStyle = "rgba(242, 181, 46, 0.7)"; ctx.lineWidth = 1.5; ctx.setLineDash([ 6, 6 ]);
					ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(g.x, g.y); ctx.stroke();
					ctx.setLineDash([]); ctx.strokeStyle = "#f2b52e"; ctx.lineWidth = 2.5;
					ctx.beginPath(); ctx.arc(g.x, g.y, 8, 0, Math.PI * 2); ctx.stroke();
					ctx.beginPath(); ctx.moveTo(g.x - 12, g.y); ctx.lineTo(g.x + 12, g.y); ctx.moveTo(g.x, g.y - 12); ctx.lineTo(g.x, g.y + 12); ctx.stroke();
					ctx.restore();
				}
			}
		}
		if (aids && !receiver && !(ball.owner && ball.owner.team === 0) && !inHands(ball.owner)) {   // who S switches you to
			const m = nextSwitchTarget(), q = m && proj3D(m.x, m.y, 46);
			if (q) {
				ctx.strokeStyle = "rgba(255, 255, 255, 0.75)"; ctx.lineWidth = 2;
				ctx.beginPath(); ctx.moveTo(q.x - 7, q.y - 8); ctx.lineTo(q.x + 7, q.y - 8); ctx.lineTo(q.x, q.y); ctx.closePath(); ctx.stroke();
				drawKeyChip(q.x, q.y - 19, "S");
				ctx.textAlign = "center"; ctx.textBaseline = "middle";
			}
		}
		// Pop-up rings and words (goal, won it, saved) over the spot.
		for (const f of fx) {
			if (f.toast) { continue; }
			const k = f.t / (f.life || 40), q = proj3D(f.p ? f.p.x : f.x, f.p ? f.p.y : f.y, 0);
			if (!q) { continue; }
			if (f.sw) { switchFlash2D(q.x, q.y, k, 0.42, q.k); ctx.globalAlpha = 1; continue; }
			const r = (20 + (reduceMotion ? 0 : k * 26)) * q.k;
			ctx.globalAlpha = 1 - k;
			ctx.strokeStyle = f.color; ctx.lineWidth = 3;
			ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
			if (f.label) {
				ctx.fillStyle = f.color; ctx.font = "800 22px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
				ctx.fillText(f.label.toUpperCase(), q.x, Math.max(72, q.y - 60 * (f.lift || 1) * q.k - 14 - (reduceMotion ? 0 : k * 16)));   // (never up under the score and the commentary line)
			}
		}
		ctx.globalAlpha = 1;
		drawRain();
		// An arrow at the screen edge when your player is out of the picture.
		if (me && !cutaway3D()) {
			const q = proj3D(me.x, me.y, 16);
			drawEdgeArrow(q ? q.x : VW / 2, q ? q.y : VH + 100, VW, VH, me);   // (45d)
		}
		drawMinimap((x, y) => proj3D(x, y, 0)); drawTouchlineCam();
		drawPenAim(true);
		drawReview(true);
		drawHints((x, y) => proj3D(x, y, 0));
		drawPowerMeter();
		drawToasts();
		drawCountdown();
	}
	// One frame of the 3D view. False means "not this frame" (still loading, or unavailable),
	// and the caller paints a 2D camera instead.
	function drawScene3D () {
		const st = threeState();
		if (st === "failed") {
			// The 3D close camera falls back to TV; TV itself (and the saved choice) stays, drawn in 2D from now on.
			setCam(camMode === "3d" ? (wideScreen ? "tv" : "top") : camMode);
			toast("3D view unavailable here (three.js did not load): showing the " + (camMode === "top" ? "overhead" : "painted TV") + " camera", "#eef6ea");
			return false;
		}
		if (st === "loading") {
			if (!threeToldLoading) { threeToldLoading = true; toast("Loading 3D view", "#eef6ea"); }
			return false;
		}
		if (!G3.renderer && !init3D()) { return false; }
		if (G3.lost) { return false; }
		fitView();
		if (G3.w !== canvas.width || G3.h !== canvas.height) { G3.w = canvas.width; G3.h = canvas.height; resize3D(); }
		// Keep the 2D cameras' target moving too, so a switch back is smooth (and the minimap frame is right).
		const [ tx, ty ] = camTarget(), ease = reduceMotion ? 1 : 1 - Math.exp(-frameDt / 190);
		camX += (tx - camX) * ease; camY += (ty - camY) * ease;
		let restore = null;
		try {
			if (typeof ceremony3D === "function" && ceremony3D()) { return true; }   // a trophy presentation draws its own frame (44a)
			if (replayOn()) { restore = applyReplay(); }
			try { sync3D(); if (window.__ffCam3D) { window.__ffCam3D(G3, THREE); } G3.camSeen = [ G3.cam.position.x, G3.cam.position.y, G3.cam.position.z, G3.cam.fov ]; shadowFollow3D(); const q = gpuBegin3D(); G3.renderer.render(G3.scene, G3.cam); tlcRender3D(); gpuEnd3D(q); } finally { if (restore) { restore(); } }
			hud3D();
			if (threeToldLoading) { threeToldLoading = false; fx = fx.filter(f => !(f.toast && f.label === "Loading 3D view")); }
		} catch (e) {
			threeFailed = true;
			console.error("3D view failed, falling back to the 2D cameras:", e);   // say why, so it can be fixed
			return false;
		}
		return true;
	}

	// The simulation runs at 60 steps a second; screens often refresh faster. Remember
	// where everything was before each step and draw in between, so motion stays smooth.
	function snapshotPrev () {
		for (const p of players) { p.px = p.x; p.py = p.y; p.pdir = p.dir; p.pstride = p.stride; }
		if (ball) { ball.px = ball.x; ball.py = ball.y; ball.pz = ball.z; }
	}

