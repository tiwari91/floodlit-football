	/* ---------- banners and the big-match tifo, in 3D ----------
	   Fans hold up banners all round the stands: one instanced mesh of small cloths, each a row of one texture (the
	   home club's name on its colours, "COME ON ...", stripes, checks; the visitors' in their own colours over the
	   away fans), waved by the vertex shader on a beat of its own (harder when that side's fans are up), so they cost
	   the CPU nothing per frame. Fewer on the lower graphics settings; still with reduced motion.
	   For a big match (37d: a derby, a final, a title decider) a tifo goes up across the far stand before kick-off,
	   the club's colours and name over every fan in it, and is pulled away as the match starts. */
	const BAN3 = { rows: 8, home: 5, count: { high: 240, medium: 170, low: 110, light: 70 } };
	const BAN3_U = { uTime: { value: 0 }, uBanH: { value: 0.5 }, uBanA: { value: 0.5 } };
	const clubWord3 = c => String((c && c.name) || "HOME").replace(/\b(A?FC|CF|SC)\b/g, "").replace(/\s+/g, " ").trim().toUpperCase();
	// The banners' texture: eight rows, 4 to 1 each; five in the home colours, three in the visitors'.
	function bannerAtlas3D (hc, hc2, ac, ac2, home, away) {
		const cv = document.createElement("canvas"); cv.width = 512; cv.height = 1024;
		const g = cv.getContext && cv.getContext("2d");
		if (!g || !g.fillText) { return cv; }
		const H = 128, font = px => `900 ${px}px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif`;
		const ink = c => (lum(c) < 0.45 ? "#ffffff" : "#0b0f12");
		const text = (row, s, col, px = 74) => { g.fillStyle = col; g.font = font(px); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, 256, row * H + H / 2 + 4, 470); };
		const fill = (row, c) => { g.fillStyle = c; g.fillRect(0, row * H, 512, H); };
		// (the texture's rows from the top; the shader picks row r as the r-th from the bottom: 7 - r here)
		const R = r => 7 - r;
		fill(R(0), hc); g.fillStyle = hc2; g.fillRect(0, R(0) * H, 512, 14); g.fillRect(0, R(0) * H + H - 14, 512, 14); text(R(0), home, ink(hc));
		fill(R(1), hc2); text(R(1), `COME ON ${home}`, hc, 60);
		for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? hc2 : hc; g.fillRect(k * 64, R(2) * H, 64, H); }
		g.fillStyle = hc2; g.fillRect(96, R(2) * H + 30, 320, 68); text(R(2), home, hc, 52);
		fill(R(3), hc); g.fillStyle = hc2; g.beginPath(); g.moveTo(0, R(3) * H + H); g.lineTo(512, R(3) * H); g.lineTo(512, R(3) * H + H); g.fill(); text(R(3), `WE ARE ${home}`, ink(hc), 56);
		for (let i = 0; i < 16; i++) { for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? hc : hc2; g.fillRect(i * 32, R(4) * H + j * 32, 32, 32); } }
		fill(R(5), ac); g.fillStyle = ac2; g.fillRect(0, R(5) * H, 512, 14); g.fillRect(0, R(5) * H + H - 14, 512, 14); text(R(5), away, ink(ac));
		fill(R(6), ac2); text(R(6), `${away} AWAY`, ac, 60);
		for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? ac2 : ac; g.fillRect(k * 64, R(7) * H, 64, H); }
		return cv;
	}
	function bannerMaterial3D (map) {
		const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
		m.onBeforeCompile = sh => {
			Object.assign(sh.uniforms, BAN3_U);
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", "#include <common>\nattribute vec4 aBan; uniform float uTime, uBanH, uBanA;")
				.replace("#include <uv_vertex>", `#include <uv_vertex>
					#ifdef USE_MAP
					vMapUv.y = (vMapUv.y + aBan.y) / ${BAN3.rows.toFixed(1)};
					#endif`)
				// Waved: a ripple along the cloth and a lift on the beat, by how far that side's fans are up (uBanH, uBanA).
				.replace("#include <begin_vertex>", `vec3 transformed = vec3(position);
					float amp = mix(uBanH, uBanA, aBan.z), ph = aBan.x * 6.2832;
					transformed.z += sin(uTime * (3.0 + aBan.x) + ph + position.x * 5.0) * 0.07 * amp;
					transformed.y += abs(sin(uTime * (1.6 + 0.6 * aBan.x) + ph)) * 0.35 * amp;
					transformed.x += sin(uTime * 0.9 + ph) * 0.05 * amp;`);
		};
		m.customProgramCacheKey = () => "ff-banner3";
		return m;
	}
	// Called as the stands are filled (43, buildCrowd3D): fans from the lists there, the ends three times as likely.
	function crowdBanners3D (st, lists, cols) {
		G3.banners = null; G3.bigTifo = null;
		const T = THREE, home = homeSide === 0 ? YOU : opp, away = homeSide === 0 ? opp : YOU;
		const hk = KITS[homeSide] || KITS[0], ak = KITS[1 - homeSide] || KITS[1];
		const fans = [ ...lists.full, ...lists.lite, ...lists.hi ];
		let h = 50021;
		const rnd = () => (h = (h * 48271) % 2147483647) / 2147483647;
		const want = BAN3.count[gfxLevel] || BAN3.count.high, picked = [];
		const pool = fans.filter(f => f.side < 0.25 || f.side > 0.75), endBias = f => (f.x < -10 || f.x > FW + 10 ? 3 : 1);
		const wsum = pool.reduce((a, f) => a + endBias(f), 0);
		for (const f of pool) { if (rnd() < want * endBias(f) / Math.max(1, wsum)) { picked.push(f); } }
		if (picked.length) {
			const map = canvasTex3D(bannerAtlas3D(cols.homeC, cols.homeC2, cols.awayC, ak.second || "#eef2ec", clubWord3(home), clubWord3(away)));
			const geo = new T.PlaneGeometry(1, 1, 6, 1), n = picked.length, mesh = new T.InstancedMesh(geo, bannerMaterial3D(map), n);
			const ab = new Float32Array(n * 4), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3();
			picked.forEach((f, i) => {
				const awayF = f.side < 0.25, w = 26 + rnd() * 10;
				M.compose(P.set(f.x, f.y + 21 * (f.scale / 1.6), f.z), Q.setFromEuler(E.set(-0.12, f.ry, (rnd() - 0.5) * 0.12, "YXZ")), S.set(w, w / 3.6, 18));
				mesh.setMatrixAt(i, M);
				ab.set([ rnd(), awayF ? BAN3.home + Math.floor(rnd() * (BAN3.rows - BAN3.home)) : Math.floor(rnd() * BAN3.home), awayF ? 1 : 0, 0 ], i * 4);
			});
			geo.setAttribute("aBan", new T.InstancedBufferAttribute(ab, 4));
			mesh.frustumCulled = false; mesh.userData.ownGeo = true; mesh.userData.ownMat = true;
			st.add(mesh);
			G3.banners = { mesh, n, away: picked.filter(f => f.side < 0.25).length };
		}
		if (typeof bigMatch === "function" && bigMatch()) { bigTifo3D(st, fans, cols, clubWord3(home), bigMatch()); }
	}
	// The big tifo: over the far stand (between the corner flags' lines), row by row over the fans' heads.
	function bigTifo3D (st, fans, cols, name, why) {
		const T = THREE, far = fans.filter(f => f.z < -6 && f.x > FW * 0.04 && f.x < FW * 0.96);
		const byRow = new Map();
		for (const f of far) { const k = Math.round(f.y); const r = byRow.get(k) || { y: f.y, z: 0, n: 0 }; r.z += f.z; r.n++; byRow.set(k, r); }
		const rows = [ ...byRow.values() ].filter(r => r.n > 6).sort((a, b) => b.y - a.y);   // the back row first (the top of the cloth)
		if (rows.length < 3) { return; }
		const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 256;
		const g = cv.getContext && cv.getContext("2d");
		if (g && g.fillText) {
			const c1 = cols.homeC, c2 = cols.homeC2, ink = lum(c1) < 0.45 ? "#ffffff" : "#0b0f12";
			for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? c2 : c1; g.fillRect(k * 64, 0, 64, 256); }
			g.fillStyle = c1; g.fillRect(70, 40, 884, 176);
			g.fillStyle = c2; g.fillRect(70, 40, 884, 10); g.fillRect(70, 206, 884, 10);
			g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
			g.font = "900 112px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.fillText(name, 512, 116, 840);
			g.fillStyle = c2; g.font = "900 34px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.fillText((BIG_WORDS[why] || "").toUpperCase(), 512, 186);
		}
		const NC = 24, NR = rows.length, x0 = FW * 0.06, x1 = FW * 0.94;
		const geo = new T.PlaneGeometry(1, 1, NC, NR - 1), pa = geo.attributes.position;
		for (let iy = 0; iy < NR; iy++) { const r = rows[iy]; for (let ix = 0; ix <= NC; ix++) { pa.setXYZ(iy * (NC + 1) + ix, x0 + (x1 - x0) * ix / NC, r.y + 24, r.z / r.n + 2); } }
		geo.computeVertexNormals();
		const cloth = new T.Mesh(geo, new T.MeshLambertMaterial({ map: canvasTex3D(cv), side: T.DoubleSide, transparent: true }));
		cloth.userData.ownGeo = true; cloth.userData.ownMat = true; cloth.visible = false; st.add(cloth);
		G3.bigTifo = { cloth, rest: Float32Array.from(pa.array), t: 0, why };
	}
	// Each frame: the banners' wave by how each side's fans are; the tifo up before the first kick-off, then pulled away.
	function animateBanners3D (k) {
		const m = crowdMood;
		BAN3_U.uTime.value = reduceMotion ? 0 : performance.now() / 1000;
		BAN3_U.uBanH.value = reduceMotion ? 0 : 0.45 + 1.1 * clamp(m.excite * 0.6 + Math.max(0, m.home), 0, 1.4);
		BAN3_U.uBanA.value = reduceMotion ? 0 : 0.45 + 1.1 * clamp(m.excite * 0.4 + Math.max(0, m.away), 0, 1.4);
		const tf = G3.bigTifo;
		if (!tf) { return; }
		const force = c4 && c4.tifoForce !== null ? c4.tifoForce : null;
		const pre = force !== null ? force : state === "intro" || G3.shot === "tifo" || (state === "play" && freezeKind === "kickoff" && freeze > 0 && !halfDone);
		if (pre) { tf.t = 1.5; } else if (tf.t > 0) { tf.t = reduceMotion ? 0 : tf.t - k; }
		tf.cloth.visible = tf.t > 0;
		if (!tf.cloth.visible) { return; }
		const now = reduceMotion ? 0 : performance.now() / 1000, a = tf.cloth.geometry.attributes.position.array, r = tf.rest, drop = 1 - clamp(tf.t / 1.5, 0, 1);
		for (let v = 0; v < a.length; v += 3) { a[v + 1] = r[v + 1] + Math.sin(now * 2.1 + r[v] * 0.02 + r[v + 1] * 0.08) * 1.4 - drop * 14; a[v + 2] = r[v + 2] + Math.sin(now * 1.6 + r[v] * 0.04) * 0.7; }
		tf.cloth.geometry.attributes.position.needsUpdate = true;
		tf.cloth.material.opacity = 1 - drop;
	}
	// The away fans' block: the corner of the end behind the right-hand goal nearest the far stand, from the far corner
	// along the end, as wide as their following (a big club, a derby: more), packed in; a strip of empty seats keeps
	// them from the home fans beside them. A final on a neutral ground: the whole end is theirs, as it used to be.
	function awayBlockPlan (vis) {
		const big = typeof bigMatch === "function" ? bigMatch() : null, str = (vis && vis.str) || 3;
		const z0 = FH * 0.06, whole = big === "final" || !!(leagueMatch && leagueMatch.neutral);
		const frac = whole ? 1 : clamp(0.24 + 0.05 * (str - 3) + (big === "derby" ? 0.1 : 0), 0.16, 0.42);
		const plan = { z0, z1: z0 + FH * 0.88 * frac, gap: whole ? 0 : 16, fill: clamp(0.8 + 0.04 * str, 0.84, 1), whole };
		G3.awayBlock = plan;
		return plan;
	}
	// 1: a seat in the away block; 2: an empty seat between it and the home fans; 0: anyone else's.
	function awayBlockAt (P, x, z, nearSide) {
		if (nearSide || x <= FW + 10 || z <= P.z0) { return 0; }
		return z < P.z1 ? 1 : z < P.z1 + P.gap && z < FH * 0.94 ? 2 : 0;
	}
