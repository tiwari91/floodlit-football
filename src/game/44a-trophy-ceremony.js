	/* ---------- the trophy ceremony ----------
	   Win something and the 3D view stages the presentation on the pitch: a stage in the centre circle
	   with the competition's name behind it, the players walking up one by one for their medals, the
	   captain lifting the trophy with confetti, tickertape and pyro going off and the stands roaring,
	   then a short open-top bus parade through the town. It takes the real footballers (posed through
	   the same fields the match uses), the real crowd and the 3D camera; the trophy is lathe-turned and
	   the stage, bus and streets are a few merged or instanced meshes. Any key or tap skips it.
	   With reduced motion it is one still picture of the lift; in the 2D cameras (or without WebGL)
	   it is the old card with fireworks. Light graphics draws less of everything. */
	let cer = null;
	const trophyQueue = [];
	const ceremonyActive = () => !!cer;
	// Trophies won during a matchday (the League Cup, the continental cup): shown once the full-time card is up.
	function queueTrophy (what) { if (what && !trophyQueue.includes(what)) { trophyQueue.push(what); } }
	function trophyDue () {
		if (!trophyQueue.length) { return; }
		const list = trophyQueue.splice(0);
		if (cer) { for (const w of list) { if (!cer.what.includes(w)) { cer.what.push(w); } } setCerCaption(); return; }
		celebrateTrophy(list.join(" and the "));
	}
	const CER_DETAIL = {
		light: { confetti: 160, pyro: false, sparks: 0, fans: 260, blocks: 26, lamps: false, flares: 0 },
		low: { confetti: 320, pyro: true, sparks: 0, fans: 520, blocks: 40, lamps: true, flares: 0 },
		medium: { confetti: 600, pyro: true, sparks: 160, fans: 900, blocks: 54, lamps: true, flares: 6 },
		high: { confetti: 900, pyro: true, sparks: 260, fans: 1300, blocks: 64, lamps: true, flares: 10 }
	};
	// Which trophy: the shape of the cup and the words on the stage.
	function trophyKind (what) {
		const w = String(what || "").toLowerCase();
		if (/continental league/.test(w)) { return { shape: "cup", comp: "CONTINENTAL LEAGUE", head: "WINNERS", label: "the Continental League trophy" }; }
		if (/continental conference/.test(w)) { return { shape: "lid", comp: "CONTINENTAL CONFERENCE", head: "WINNERS", label: "the Continental Conference trophy" }; }
		if (/continental/.test(w)) { return { shape: "ears", comp: "CONTINENTAL CHAMPIONS CUP", head: "WINNERS", label: "the Continental Champions Cup" }; }
		if (/european nations/.test(w)) { return { shape: "cup", comp: "EUROPEAN NATIONS CUP", head: "WINNERS", label: "the European Nations Cup trophy" }; }
		if (/international|world championship/.test(w)) { return { shape: "cup", comp: "WORLD CHAMPIONSHIP", head: "WINNERS", label: "the World Championship trophy" }; }   // a national side's (18j)
		if (/challenge cup/.test(w)) { return { shape: "cup", comp: "CHALLENGE CUP", head: "WINNERS", label: "the Challenge Cup" }; }
		if (/league cup/.test(w)) { return { shape: "lid", comp: "LEAGUE CUP", head: "WINNERS", label: "the League Cup" }; }
		return { shape: "cup", comp: "THE LEAGUE", head: "CHAMPIONS", label: "the league trophy" };
	}
	const CER_STAGE = { W: 230, D: 44, H: 12 };
	const CER_KEYS = [ "x", "y", "dir", "stride", "runAmt", "vx", "vy", "celebA", "celebK", "hug", "jump", "kneel", "sulk", "fall", "dive", "throwA", "kickA", "windUp", "px", "py", "pdir", "pstride", "stageY", "lunge", "slideAI", "shuf", "plant", "idlePh", "cerP" ];
	const snapFields = o => { const s = {}; for (const k of CER_KEYS) { s[k] = o[k]; } return s; };
	const restoreFields = (o, s) => { for (const k of CER_KEYS) { if (s[k] === undefined) { delete o[k]; } else { o[k] = s[k]; } } };
	const cerSmooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

	// The trophy: turned on a lathe, with handles; three shapes for the three competitions.
	function trophyGeo3D (shape) {
		const T = THREE, A = acc3(), gold = "#d9aa45", dark = "#9c7426";
		const prof = shape === "lid"
			? [ [ 0, 0 ], [ 3.4, 0 ], [ 3.4, 1.6 ], [ 2.4, 2.0 ], [ 1.0, 3.2 ], [ 0.8, 5.6 ], [ 1.6, 6.2 ], [ 2.6, 7.4 ], [ 3.0, 10.5 ], [ 3.3, 13.4 ], [ 3.0, 13.8 ], [ 2.0, 14.6 ], [ 0.6, 15.6 ], [ 0.9, 16.4 ], [ 0, 17.0 ] ]
			: shape === "ears"
				? [ [ 0, 0 ], [ 3.0, 0 ], [ 3.0, 1.2 ], [ 2.2, 1.6 ], [ 1.0, 2.6 ], [ 0.8, 5.0 ], [ 1.8, 6.0 ], [ 3.4, 7.4 ], [ 4.2, 9.6 ], [ 4.4, 12.4 ], [ 4.0, 12.6 ], [ 3.9, 12.0 ], [ 0, 12.0 ] ]
				: [ [ 0, 0 ], [ 3.6, 0 ], [ 3.6, 1.4 ], [ 2.6, 1.8 ], [ 1.1, 3.0 ], [ 0.9, 5.4 ], [ 2.0, 6.4 ], [ 3.6, 8.0 ], [ 4.1, 10.6 ], [ 4.4, 12.6 ], [ 4.0, 12.8 ], [ 3.9, 12.2 ], [ 0, 12.2 ] ];
		const lathe = new T.LatheGeometry(prof.map(([ r, y ]) => new T.Vector2(r, y)), 24);
		lathe.computeVertexNormals();
		accGeo3(A, lathe, gold); lathe.dispose();
		const band = new T.TorusGeometry(shape === "lid" ? 3.05 : 3.9, 0.22, 6, 24).rotateX(Math.PI / 2).translate(0, shape === "lid" ? 10.5 : 10.4, 0);
		accGeo3(A, band, dark); band.dispose();
		const ear = shape === "ears" ? [ 4.4, 0.55, 9.6 ] : shape === "lid" ? [ 1.9, 0.38, 9.4 ] : [ 2.4, 0.42, 9.8 ];
		for (const s of [ -1, 1 ]) {
			const h = new T.TorusGeometry(ear[0], ear[1], 8, 18, Math.PI * 1.25).rotateZ(-Math.PI * 0.62).translate(s * ((shape === "ears" ? 3.9 : 3.5) + ear[0] * 0.55), ear[2], 0);
			if (s < 0) { h.rotateY(Math.PI); }
			accGeo3(A, h, gold); h.dispose();
		}
		return geoAcc3(A);
	}
	function goldMat3D () {
		return new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xffffff, specular: 0xfff0b8, shininess: 70, emissive: 0x3a2808 });
	}
	// The words behind the stage, painted like an LED wall.
	function stageBoard3D (kind) {
		const c = document.createElement("canvas"); c.width = 1024; c.height = 320;
		const g = c.getContext && c.getContext("2d");
		if (g) {
			const k = KITS[0] || {}, a = k.outfield || "#f2b52e", b = k.second || "#1d2330";
			const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, "#0b1424"); gr.addColorStop(1, "#05080e");
			g.fillStyle = gr; g.fillRect(0, 0, 1024, 320);
			g.fillStyle = a; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 306, 1024, 14);
			g.fillStyle = b; g.fillRect(0, 14, 1024, 5); g.fillRect(0, 301, 1024, 5);
			g.textAlign = "center"; g.textBaseline = "middle";
			g.fillStyle = "#e8d7a0"; g.font = "700 44px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
			g.fillText(kind.comp, 512, 66);
			g.fillStyle = "#ffd36a"; g.font = "800 132px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
			g.fillText(kind.head, 512, 168);
			g.fillStyle = "#ffffff"; g.font = "600 40px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
			g.fillText(`${String(YOU.name || "").toUpperCase()}  ·  SEASON ${league ? league.season : 1}`, 512, 262);
		}
		return tex3D(c);
	}
	// The stage: a deck with steps up at one end, a gold edge, a truss arch with the board, a plinth.
	function buildStage3D (C, kind) {
		const { W, D, H } = CER_STAGE, g = new THREE.Group(), A = acc3(), sx = C.sx, sz = C.sz;
		const deck = "#141b26", edge = "#c9a24a", truss = "#b9c0c8";
		accBox3(A, sx, H / 2, sz, W, H, D, deck);
		accBox3(A, sx, H + 0.2, sz, W, 0.4, D, "#1d2737");
		accBox3(A, sx, H - 1, sz + D / 2 + 0.3, W, 2, 0.6, edge);
		for (let k = 0; k < 4; k++) { accBox3(A, sx - W / 2 - 2.5 - k * 5, H * (3.5 - k) / 4 / 2, sz + D / 2 - 9, 5, H * (3.5 - k) / 4, 18, k % 2 ? "#1a2230" : "#222c3c"); }   // the steps
		for (const s of [ -1, 1 ]) { accBox3(A, sx + s * (W / 2 - 6), H + 45, sz - D / 2 + 3, 4, 90, 4, truss); accBox3(A, sx + s * (W / 2 - 6), H + 45, sz - D / 2 + 9, 4, 90, 4, truss); }
		accBox3(A, sx, H + 92, sz - D / 2 + 6, W - 6, 4, 10, truss);
		accBox3(A, C.plinth[0], H + 5, C.plinth[1], 6, 10, 6, "#e9e6dc");   // the plinth
		const m = meshAcc3(A, new THREE.MeshLambertMaterial({ vertexColors: true }));
		m.userData.ownMat = true; g.add(m);
		const board = new THREE.Mesh(new THREE.PlaneGeometry(W - 20, (W - 20) * 0.3125), new THREE.MeshBasicMaterial({ map: stageBoard3D(kind), toneMapped: false }));
		board.position.set(sx, H + 52, sz - D / 2 + 6.5); board.userData.ownGeo = board.userData.ownMat = true; g.add(board);
		return g;
	}
	// Confetti: small cards in gold, white and the club's colours, tumbling down.
	function buildConfetti3D (n) {
		const geo = new THREE.PlaneGeometry(2.2, 1.3), mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
		const mesh = new THREE.InstancedMesh(geo, mat, n);
		mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0;
		const cols = [ "#ffd36a", "#ffffff", "#e9c35a", KITS[0].outfield || "#f2b52e", KITS[0].second || "#ffffff", "#f4f1e6" ], C = new THREE.Color();
		for (let i = 0; i < n; i++) { mesh.setColorAt(i, C.set(cols[i % cols.length])); }
		mesh.userData.ownGeo = mesh.userData.ownMat = true;
		return { mesh, n, p: new Float32Array(n * 3), v: new Float32Array(n * 3), r: new Float32Array(n * 3), live: 0, M: new THREE.Matrix4(), Q: new THREE.Quaternion(), E: new THREE.Euler(), V: new THREE.Vector3(), S: new THREE.Vector3(1, 1, 1) };
	}
	// Throw confetti: from (x, y, z) up and out (a cannon), or as a fall from above over an area.
	function throwConfetti3D (cf, x, y, z, spread, up, fall) {
		for (let i = 0; i < cf.n; i++) {
			if (Math.random() > 0.55 && cf.live) { continue; }
			const r = Math.random;
			cf.p[i * 3] = x + (r() - 0.5) * spread; cf.p[i * 3 + 1] = fall ? y + r() * 120 : y; cf.p[i * 3 + 2] = z + (r() - 0.5) * spread * (fall ? 0.6 : 0.3);
			cf.v[i * 3] = (r() - 0.5) * (fall ? 10 : 60); cf.v[i * 3 + 1] = fall ? -8 - r() * 8 : up * (0.6 + r() * 0.6); cf.v[i * 3 + 2] = (r() - 0.5) * (fall ? 10 : 50);
			cf.r[i * 3] = r() * 6; cf.r[i * 3 + 1] = r() * 6; cf.r[i * 3 + 2] = 2 + r() * 6;
		}
		cf.live = cf.n;
	}
	function stepConfetti3D (cf, k, now) {
		if (!cf.live) { cf.mesh.count = 0; return; }
		let n = 0;
		for (let i = 0; i < cf.n; i++) {
			const o = i * 3;
			if (k > 0) {
				cf.v[o + 1] = Math.max(cf.v[o + 1] - 70 * k, -11);   // paper falls slowly
				cf.v[o] *= 1 - 0.8 * k; cf.v[o + 2] *= 1 - 0.8 * k;
				cf.p[o] += (cf.v[o] + Math.sin(now * 2.1 + i) * 5) * k; cf.p[o + 1] += cf.v[o + 1] * k; cf.p[o + 2] += (cf.v[o + 2] + Math.cos(now * 1.7 + i * 1.3) * 5) * k;
			}
			const onGround = cf.p[o + 1] <= 0.3;
			if (onGround) { cf.p[o + 1] = 0.3; }
			const spin = onGround || reduceMotion ? 0 : now * cf.r[o + 2];
			cf.M.compose(cf.V.set(cf.p[o], cf.p[o + 1], cf.p[o + 2]), cf.Q.setFromEuler(cf.E.set(onGround ? -Math.PI / 2 : cf.r[o] + spin, cf.r[o + 1] + spin * 0.7, 0)), cf.S);
			cf.mesh.setMatrixAt(n++, cf.M);
		}
		cf.mesh.count = n; cf.mesh.instanceMatrix.needsUpdate = true;
	}
	// Pyro: flame jets behind the team that fire on the lift, and spark fountains at the front corners.
	function buildPyro3D (C, Q) {
		const g = new THREE.Group(), jets = [];
		if (!Q.pyro) { return { g, jets, sparks: null }; }
		const geo = new THREE.ConeGeometry(3.2, 34, 10, 1, true).translate(0, 17, 0);
		const mat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
		const core = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
		// (behind the back row, in the gaps between the men and in front of the board: along the front of the stage
		// they stood between the low camera at the lift and the team, and the flames hid the men and the trophy)
		[ -92, -37, 37, 92 ].forEach(dx => {
			const j = new THREE.Mesh(geo, mat); j.position.set(C.sx + dx, CER_STAGE.H, C.sz - 13); j.visible = false;
			const c = new THREE.Mesh(geo, core); c.scale.set(0.45, 0.7, 0.45); j.add(c);
			g.add(j); jets.push(j);
		});
		g.userData.disp = [ geo, mat, core ];
		let sparks = null;
		if (Q.sparks && G3.glowTex) {
			const n = Q.sparks, pg = new THREE.BufferGeometry(), pa = new Float32Array(n * 3).fill(-1e4);
			pg.setAttribute("position", new THREE.BufferAttribute(pa, 3).setUsage(THREE.DynamicDrawUsage));
			const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffd890, map: G3.glowTex, size: 3.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
			pts.frustumCulled = false; pts.userData.ownGeo = true; pts.userData.disp = [ pts.material ];
			g.add(pts);
			sparks = { pts, n, v: new Float32Array(n * 3), life: new Float32Array(n) };
		}
		return { g, jets, sparks };
	}
	// The open-top bus and the street: buildings, lamp posts and fans along both pavements.
	function buildParade3D (C, Q, kind) {
		const T = THREE, g = new T.Group(), PZ = C.sz, X0 = C.busX0 - 700, X1 = C.busX0 + 1500, rnd = (() => { let h = 4242; return () => (h = (h * 48271) % 2147483647) / 2147483647; })();
		g.visible = false;
		// The road, the pavements and the kerbs.
		const R = acc3();
		accBox3(R, (X0 + X1) / 2, -0.5, PZ, X1 - X0, 1, 124, "#2b2e33");
		for (const s of [ -1, 1 ]) { accBox3(R, (X0 + X1) / 2, 1, PZ + s * 82, X1 - X0, 2, 40, "#6d6a64"); accBox3(R, (X0 + X1) / 2, 1.2, PZ + s * 62.5, X1 - X0, 2.4, 1.6, "#9b978e"); }
		for (let x = X0; x < X1; x += 60) { accBox3(R, x, 0.05, PZ, 26, 0.2, 1.4, "#d8d4c4"); }
		// Lamp posts.
		const lampAt = [];
		for (let x = X0 + 40; x < X1; x += 170) {
			for (const s of [ -1, 1 ]) { accBox3(R, x, 45, PZ + s * 66, 1.6, 90, 1.6, "#2e3236"); accBox3(R, x, 89, PZ + s * 60, 1.4, 1.4, 12, "#2e3236"); lampAt.push([ x, 87, PZ + s * 55 ]); }
		}
		const road = meshAcc3(R, new T.MeshLambertMaterial({ vertexColors: true })); road.userData.ownMat = true; g.add(road);
		// Buildings: instanced boxes with a lit-window texture, tinted per block.
		const wc = document.createElement("canvas"); wc.width = 64; wc.height = 128;
		const wg = wc.getContext && wc.getContext("2d");
		if (wg) {
			wg.fillStyle = "#ffffff"; wg.fillRect(0, 0, 64, 128);
			for (let r = 0; r < 8; r++) { for (let c = 0; c < 4; c++) { const lit = (r * 7 + c * 3) % 5 < 2; wg.fillStyle = lit ? "#3a3326" : "#20252c"; wg.fillRect(4 + c * 15, 6 + r * 15, 9, 10); } }
		}
		const ec = document.createElement("canvas"); ec.width = 64; ec.height = 128;
		const eg = ec.getContext && ec.getContext("2d");
		if (eg) { eg.fillStyle = "#000000"; eg.fillRect(0, 0, 64, 128); for (let r = 0; r < 8; r++) { for (let c = 0; c < 4; c++) { if ((r * 7 + c * 3) % 5 < 2) { eg.fillStyle = "#ffcf7a"; eg.fillRect(4 + c * 15, 6 + r * 15, 9, 10); } } } }
		const bmat = new T.MeshLambertMaterial({ map: wg ? tex3D(wc) : null, emissive: 0xffffff, emissiveMap: eg ? tex3D(ec) : null, emissiveIntensity: eg ? 0.9 : 0 });
		const bgeo = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
		const blocks = new T.InstancedMesh(bgeo, bmat, Q.blocks * 2);
		const stone = [ "#8a6b55", "#a58a6c", "#6f5a4c", "#b8a891", "#7b7f86", "#94775d", "#5f6a72" ], M = new T.Matrix4(), V = new T.Vector3(), Sc = new T.Vector3(), Qn = new T.Quaternion(), Cc = new T.Color();
		let nb = 0;
		for (const s of [ -1, 1 ]) {
			for (let x = X0, k = 0; x < X1 && k < Q.blocks; k++) {
				const w = 60 + rnd() * 70, h = 110 + rnd() * 230, d = 70 + rnd() * 40;
				M.compose(V.set(x + w / 2, 0, PZ + s * (104 + d / 2)), Qn, Sc.set(w - 2, h, d));
				blocks.setMatrixAt(nb, M); blocks.setColorAt(nb, Cc.set(stone[Math.floor(rnd() * stone.length)])); nb++;
				x += w;
			}
		}
		blocks.count = nb; blocks.userData.ownGeo = blocks.userData.ownMat = true; g.add(blocks);
		// The fans: the crowd's own figure and material, packed three or four deep on both pavements.
		const fgeo = fanGeometry3D(Q.fans > 600 ? "full" : "lite"), n = Q.fans, fans = new T.InstancedMesh(fgeo, crowdMaterial3D(), n);
		const fa = new Float32Array(n * 4), sk = new Float32Array(n * 3), skins = [ "#f1c9a5", "#e0ac86", "#c68a5e", "#9c6a44", "#6e4a30", "#4a3222" ];
		const kc = [ KITS[0].outfield || "#f2b52e", KITS[0].second || "#1f2a36" ], neutrals = [ "#2c3135", "#4a5057", "#8a8f94", "#1e2a38", "#5c4a3a" ], E = new T.Euler();
		for (let i = 0; i < n; i++) {
			const s = i % 2 ? 1 : -1, row = Math.floor(rnd() * 4), x = C.busX0 - 350 + rnd() * 1500, z = PZ + s * (67 + row * 8 + rnd() * 3);
			const sc = 0.95 + rnd() * 0.15;
			M.compose(V.set(x, 2 + row * 0.8, z), Qn.setFromEuler(E.set(0, (s > 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.6, 0)), Sc.set(sc, sc, sc));
			fans.setMatrixAt(i, M);
			const q = rnd();
			fans.setColorAt(i, Cc.set(q < 0.6 ? kc[0] : q < 0.75 ? kc[1] : neutrals[Math.floor(rnd() * neutrals.length)]));
			fa.set([ rnd(), 1, 0.8 + rnd() * 0.2, rnd() < 0.3 ? 1 : 0 ], i * 4);
			Cc.set(skins[Math.floor(rnd() * skins.length)]); sk.set([ Cc.r, Cc.g, Cc.b ], i * 3);
		}
		fgeo.setAttribute("aFan", new T.InstancedBufferAttribute(fa, 4));
		fgeo.setAttribute("aSkin", new T.InstancedBufferAttribute(sk, 3));
		dressFans3D(fgeo, Array.from({ length: n }, () => fanLook3D(rnd, { home: true, night: false, c2: kc[1] })));
		fans.frustumCulled = false; fans.userData.ownGeo = true;   // the material is the crowd's, shared: never disposed here
		g.add(fans);
		// Lamp glows and flares: sprites, no extra lights.
		if (Q.lamps && G3.glowTex) {
			const pts = [];
			for (const l of lampAt) { pts.push(l[0], l[1], l[2]); }
			const lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
			const lamps = new T.Points(lg, new T.PointsMaterial({ color: 0xffd9a0, map: G3.glowTex, size: 26, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
			lamps.userData.ownGeo = lamps.userData.ownMat = true; g.add(lamps);
		}
		let flares = null;
		if (Q.flares && G3.glowTex) {
			const pts = [];
			for (let i = 0; i < Q.flares; i++) { const s = i % 2 ? 1 : -1; pts.push(C.busX0 - 150 + rnd() * 1200, 22, PZ + s * (70 + rnd() * 20)); }
			const fg = new T.BufferGeometry(); fg.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
			flares = new T.Points(fg, new T.PointsMaterial({ color: 0xff3a22, map: G3.glowTex, size: 34, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
			flares.userData.ownGeo = flares.userData.ownMat = true; g.add(flares);
		}
		// The bus: a double-decker in the club colours with the top taken off, and a banner down each side.
		const B = acc3(), k0 = KITS[0].outfield || "#c8102e", k1 = KITS[0].second || "#ffffff", L = 190, Wd = 44, deckY = C.deckY;
		accBox3(B, 0, 6 + (deckY - 6) / 2, 0, L, deckY - 6, Wd, k0);
		accBox3(B, 0, 18, 0, L - 4, 11, Wd + 0.6, "#1a2028");       // lower deck windows
		accBox3(B, L / 2 - 1, 22, 0, 2.4, 20, Wd - 8, "#1a2028");   // the windscreen
		accBox3(B, 0, deckY + 0.6, 0, L - 2, 1.2, Wd - 2, "#2a2f35");
		for (const s of [ -1, 1 ]) { accBox3(B, 0, deckY + 6, s * (Wd / 2 - 1), L - 2, 1.4, 1.4, "#d9dde2"); for (let x = -L / 2 + 6; x < L / 2; x += 18) { accBox3(B, x, deckY + 3, s * (Wd / 2 - 1), 1, 6, 1, "#d9dde2"); } }
		accBox3(B, L / 2 - 1, deckY + 6, 0, 1.4, 1.4, Wd - 2, "#d9dde2"); accBox3(B, -L / 2 + 1, deckY + 6, 0, 1.4, 1.4, Wd - 2, "#d9dde2");
		accBox3(B, 0, 5, 0, L - 10, 4, Wd - 2, "#14171b");
		const wheel = new T.CylinderGeometry(7, 7, 5, 14).rotateX(Math.PI / 2);
		for (const wx of [ -L / 2 + 30, L / 2 - 34 ]) { for (const s of [ -1, 1 ]) { accGeo3(B, wheel, "#15171a", new T.Matrix4().makeTranslation(wx, 7, s * (Wd / 2 - 2))); } }
		wheel.dispose();
		const bus = new T.Group(), body = meshAcc3(B, new T.MeshLambertMaterial({ vertexColors: true })); body.userData.ownMat = true; bus.add(body);
		const bc = document.createElement("canvas"); bc.width = 1024; bc.height = 128;
		const bg = bc.getContext && bc.getContext("2d");
		if (bg) {
			bg.fillStyle = k1; bg.fillRect(0, 0, 1024, 128); bg.fillStyle = k0; bg.fillRect(0, 10, 1024, 108);
			bg.fillStyle = lum(k0) > 0.55 ? "#111111" : "#ffffff"; bg.textAlign = "center"; bg.textBaseline = "middle"; bg.font = "800 80px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif";
			bg.fillText(`${kind.head}  ${league ? league.season : ""}`.trim(), 512, 68);
		}
		const btex = bg ? tex3D(bc) : null, bgeo2 = new T.PlaneGeometry(L - 30, 20);
		for (const s of [ -1, 1 ]) { const m = new T.Mesh(bgeo2, new T.MeshLambertMaterial({ map: btex })); m.position.set(-4, 36, s * (Wd / 2 + 0.5)); if (s < 0) { m.rotation.y = Math.PI; } m.userData.ownMat = true; bus.add(m); }
		bus.userData.disp = [ bgeo2, btex ].filter(Boolean);
		g.add(bus);
		// Light for the street: a low evening sun and the sky.
		const LI = Math.PI;
		const amb = new T.HemisphereLight(0x8fa3c8, 0x3a2f28, 0.75 * LI), sun = new T.DirectionalLight(0xffc890, 1.1 * LI);
		sun.position.set(C.busX0 + 900, 380, PZ + 520); sun.target.position.set(C.busX0 + 300, 0, PZ);
		g.add(amb, sun, sun.target, new T.AmbientLight(0x6c7488, 0.35 * LI));
		const sc = document.createElement("canvas"); sc.width = 2; sc.height = 128;
		const sg = sc.getContext && sc.getContext("2d");
		if (sg) { const gr = sg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, "#1b2546"); gr.addColorStop(0.55, "#a35f4a"); gr.addColorStop(1, "#f0b070"); sg.fillStyle = gr; sg.fillRect(0, 0, 2, 128); }
		const sky = new T.Mesh(new T.SphereGeometry(4000, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), new T.MeshBasicMaterial({ map: sg ? tex3D(sc) : null, color: sg ? 0xffffff : 0x2b3550, side: T.BackSide, fog: false }));
		sky.position.set(C.busX0 + 400, -200, PZ); sky.userData.ownGeo = sky.userData.ownMat = true; g.add(sky);
		return { g, bus, fans, flares, fog: new T.Fog(0x8a6a62, 700, 2600) };
	}
	// Dispose everything the ceremony made (never the shared geometry, the crowd's material or the material cache).
	function disposeCer3D (root) {
		root.traverse(o => {
			if (o.userData.ownGeo && o.geometry) { o.geometry.dispose(); }
			if (o.isInstancedMesh && o.userData.ownGeo) { o.dispose(); }
			if (o.userData.ownMat && o.material) { for (const m of [].concat(o.material)) { if (m.map && m.map !== G3.glowTex) { m.map.dispose(); } if (m.emissiveMap) { m.emissiveMap.dispose(); } m.dispose(); } }
			for (const d of o.userData.disp || []) { if (d && d.dispose && d !== G3.glowTex) { d.dispose(); } }
		});
	}

	/* The plan: where everyone goes and when. Times in seconds from the start.
	   The line waits on the grass at the foot of the steps, a good stride apart and a little loose. One man at a
	   time walks up the steps (a foot to a tread), shakes the presenter's hand, has the medal hung round his neck,
	   turns to the crowd with it and walks along the front of the stage to his place in the group. The captain
	   comes last, takes the trophy off its plinth, carries it to the middle of the group and lifts it. */
	const CER_WALK = 24, CER_STEP_T = 0.34, CER_STOP = 1.8, CER_GRAB = 1.5;   // walking pace (units a second), seconds a tread, the stop at the presenter, taking the trophy
	const CER_CLEAR = 0.15;   // seconds between the man before walking off from the presenter and the next reaching the top of the steps
	const CER_IDLE_A = [ "hips", "folded", "back", "chat", "bounce", "loose", "front", "folded", "chat", "hips", "bounce" ];
	const CER_IDLE_B = [ "loose", "hips", "chat", "front", "folded", "hips", "bounce", "loose", "back", "folded", "chat" ];
	const CER_STAGE_A = [ "hips", "loose", "folded", "front", "hips", "loose", "back", "folded", "loose", "hips", "front" ];
	// Each man's own way of standing in line (by his place in it, so no two are alike): his hands higher or lower and
	// further forward or back in whatever he does with them (hands on hips, folded, behind or in front, a clap), his
	// shoulders turned a little one way or the other, his head a little off the presenter.
	const CER_STY_DY = [ 0, 1.3, -1.3, 0.65, -0.65 ], CER_STY_DX = [ 0, -0.8, 0.8 ], CER_STY_TW = [ -0.12, 0.05, 0.17, -0.03 ], CER_STY_HY = [ 0.14, -0.1, 0.04, -0.2, 0.24, -0.04 ];
	const CER_SHOW = [ "fist", "kiss", "wave", "V", "clapHigh" ], CER_PARTY = [ "V", "fists", "clapHigh", "V", "fists", "point" ], CER_BUS = [ "wave", "V", "fists", "clapHigh", "wave2" ];
	const cerTreadH = (n, top) => (n <= 0 ? 0 : n >= 5 ? top : CER_STAGE.H * (n - 0.5) / 4);   // the grass, the four treads, the deck
	// How high a man's feet are carried as he climbs: s counts treads (0 on the grass before them, 6 on the deck past them).
	function cerStairY (s, top) { const a = s - 0.3, n = Math.floor(a); return lerp3(cerTreadH(n, top), cerTreadH(n + 1, top), a - n); }
	function planCeremony (C) {
		const { W, D, H } = CER_STAGE, sx = C.sx, sz = C.sz, mine = C.team, N = mine.length, left = sx - W / 2, top = H + 0.4;
		C.left = left; C.top = top; C.frontZ = sz + D / 2; C.laneS = sz + 13; C.laneP = sz + 6; C.laneF = sz + 17;   // the steps' lane, the presenter's, the walk along the front
		C.presX = left + 32; C.plinth = [ left + 66, sz + 3 ]; C.centre = [ sx, sz + 13 ];
		const gap = clamp(26 / N, 2.3, 2.9), tLine = 2.6, stopX = C.presX - 15;
		// The group on the stage: two rows either side of the captain's place, filled from the far end first so
		// nobody walks through a man already standing there.
		const others = mine.filter(p => p !== C.capt);
		const all = [ [ 15, 0 ], [ -15, 0 ], [ 9, 1 ], [ -9, 1 ], [ 33, 0 ], [ -33, 0 ], [ 27, 1 ], [ -27, 1 ], [ 45, 1 ], [ -45, 1 ], [ 51, 0 ], [ 63, 1 ] ];
		const spots = all.slice(0, others.length).sort((a, b) => b[0] - a[0]).map(([ dx, row ]) => [ sx + dx, row ? sz - 10 : sz + 2 ]);
		C.plan = new Map(); C.order = [];
		let prev = null;
		mine.forEach((p, i) => {
			let start = tLine + i * gap;
			const isCapt = p === C.capt, seed = Math.random(), j = others.indexOf(p);
			const pl = { p, i, start, isCapt, seed, rate: 0.85 + 0.4 * Math.random(), ph0: Math.random() * 40, per: 7 + 5 * Math.random(), jx: (Math.random() - 0.5) * 2.4, jz: (Math.random() - 0.5) * 4.4, qFace: (Math.random() - 0.5) * 0.3,
				lead: i % 2, idleA: CER_IDLE_A[i % 11], idleB: CER_IDLE_B[i % 11], stageA: CER_STAGE_A[i % 11], stageB: i % 2 ? "wave" : "medal", show: CER_SHOW[i % CER_SHOW.length], party: CER_PARTY[i % CER_PARTY.length], bus: CER_BUS[i % CER_BUS.length],
				hopPer: 0.56 + 0.2 * Math.random(), hopPh: Math.random(), hopA: i % 4 === 3 ? 0 : 2.6 + 3 * Math.random(), delay: Math.random() * 0.3, P: { g: [] },
				sty: { dy: CER_STY_DY[i % 5], dx: CER_STY_DX[Math.floor(i / 5) % 3], tw: CER_STY_TW[i % 4], hy: CER_STY_HY[i % 6], el: 0.2 + 0.2 * ((i * 3) % 5) } };
			pl.queue = q => [ left - 34 - 20 * q + pl.jx, C.laneS + 0.22 * q * q + pl.jz ];
			const q0 = pl.queue(0);
			pl.gather = [ pl.queue(i)[0] + (Math.random() - 0.5) * 26, pl.queue(i)[1] + 10 + Math.random() * 26 ];
			// The way: [ x, z, kind, seconds (a pause), the way he faces while he waits there ].
			const pts = [ [ q0[0], q0[1] ], [ left - 25, C.laneS ], [ left + 5, C.laneS, "stairs" ], [ stopX, C.laneP ], [ stopX, C.laneP, "stop", isCapt ? CER_STOP - 0.3 : CER_STOP ], [ stopX + 5, C.laneF ] ];
			if (isCapt) { pts.push([ C.plinth[0], C.plinth[1] + 9.5 ], [ C.plinth[0], C.plinth[1] + 9.5, "grab", CER_GRAB ], [ C.centre[0], C.centre[1] ]); pl.spot = C.centre; }
			else { pl.spot = spots[j]; pts.push([ pl.spot[0] - 5, C.laneF ], [ pl.spot[0], pl.spot[1] ]); }
			const lay = t0 => {
				const legs = []; let t = t0;
				for (let k = 1; k < pts.length; k++) {
					const a = pts[k - 1], b = pts[k], kind = b[2] || "walk";
					const dur = kind === "stairs" ? 6 * CER_STEP_T : kind === "walk" ? Math.hypot(b[0] - a[0], b[1] - a[1]) / CER_WALK : b[3];
					legs.push({ a, b, t0: t, t1: t + dur, kind }); t += dur;
				}
				return { legs, t };
			};
			let { legs, t } = lay(start);
			// He waits at the head of the line until the man before him has had his medal, turned to the crowd and
			// set off along the stage: only then does he reach the top of the steps (one man on them at a time).
			if (prev) {
				const late = prev.stopEnd + CER_CLEAR - legs.find(l => l.kind === "stairs").t1;
				if (late > 0) { start += late; ({ legs, t } = lay(start)); }
			}
			pl.start = start;
			const stop = legs.find(l => l.kind === "stop"), stairs = legs.find(l => l.kind === "stairs"), grab = legs.find(l => l.kind === "grab");
			Object.assign(pl, { legs, end: t, stopAt: stop.t0, stopEnd: stop.t1, medalAt: stop.t0 + 1.25, stairs0: stairs.t0, stairs1: stairs.t1, grabAt: grab ? grab.t0 : 0, endFace: Math.PI / 2 + (isCapt ? 0 : clamp((sx - pl.spot[0]) / 120, -0.35, 0.35)) });
			C.plan.set(p, pl); C.order.push(pl); prev = pl;
		});
		const cp = C.plan.get(C.capt);
		C.tTrophy = cp.grabAt + 0.6;   // in his hands
		C.tLift = cp.end + 1.1;
		C.tParade = C.tLift + 8.5;
		C.tEnd = C.reduced ? 1e9 : C.tParade + 10.5;
		C.busX0 = sx - 520; C.deckY = 52;
		const opp = C.oppTeam;
		C.oppPlan = new Map(opp.map((p, i) => [ p, { at: [ sx + W / 2 + 30 + (i % 2) * 19 + (Math.random() - 0.5) * 4, C.frontZ + 36 - Math.floor(i / 2) * 19 + (Math.random() - 0.5) * 4 ], face: Math.PI + (Math.random() - 0.5) * 0.4, kind: [ "hips", "loose", "slowclap", "back", "loose", "front" ][i % 6], ph0: Math.random() * 40, rate: 0.8 + 0.3 * Math.random(), seed: Math.random(), P: { g: [] } } ]));
		C.presP = { g: [] }; C.offP = { g: [] }; C.seed = new Map();
		// The second official's place: between the presenter and the plinth, back from the way the men walk.
		C.trophyMan = { x: C.plinth[0] - 10, z: C.plinth[1] - 1, face0: Math.PI - 0.12 };
		return C;
	}
	// A player's spot (world x, z, height) at time t, the way he faces when standing, and what he is doing there.
	function cerSpot (C, p, t) {
		const pl = C.plan.get(p), top = C.top;
		if (t < pl.start) {
			// Strolling into line, then waiting; each time the man at the front goes, the line steps up one place,
			// the move passing back down it man by man (nobody sets off before the man in front of him has).
			let q = pl.i;
			for (const o of C.order) { if (o.i < pl.i) { q -= cerSmooth((t - o.start - 0.1 - Math.min(1.4, 0.26 * (pl.i - o.i - 1))) / 1.0); } }
			const [ qx, qz ] = pl.queue(q), u = cerSmooth((t - 0.2 - 0.07 * pl.i) / 1.9);
			return { x: lerp3(pl.gather[0], qx, u), z: lerp3(pl.gather[1], qz, u), h: 0, face: pl.qFace, idle: 1 };
		}
		for (const l of pl.legs) {
			if (t <= l.t1) {
				const u = clamp((t - l.t0) / Math.max(1e-3, l.t1 - l.t0), 0, 1), up = l.a[0] > C.left + 2;
				if (l.kind === "stairs") { return { x: lerp3(l.a[0], l.b[0], u), z: l.a[1], h: cerStairY(6 * u, top), face: 0, stairs: 6 * u, idle: 0 }; }
				if (l.kind === "stop") { return { x: l.b[0], z: l.b[1], h: top, face: !pl.isCapt && t - l.t0 > 1.32 ? Math.PI / 2 : 0, idle: 0 }; }
				if (l.kind === "grab") { return { x: l.b[0], z: l.b[1], h: top, face: t - l.t0 > 1.05 ? Math.PI / 2 : -Math.PI / 2, idle: 0 }; }
				return { x: lerp3(l.a[0], l.b[0], u), z: lerp3(l.a[1], l.b[1], u), h: up ? top : 0, face: null, idle: 0 };
			}
		}
		return { x: pl.spot[0], z: pl.spot[1], h: top, face: pl.endFace, idle: cerSmooth((t - pl.end - 0.15) / 0.5) };
	}
	// The parade: the bus's front at time t, and each man's place on the top deck.
	const busX = (C, t) => C.busX0 + Math.max(0, t - C.tParade) * 46;
	function deckSpot (C, p, t) {
		const pl = C.plan.get(p), bx = busX(C, t);
		if (pl.isCapt) { return { x: bx + 74, z: C.sz + 6, h: C.deckY, face: Math.PI / 2 }; }
		const k = pl.i - (C.plan.get(C.capt).i < pl.i ? 1 : 0), row = k % 2, col = Math.floor(k / 2);
		return { x: bx + 56 - col * 22 + row * 9, z: C.sz + (row ? -9 : 9), h: C.deckY, face: Math.PI / 2 + (row ? 0.25 : -0.15) };
	}
	// Put a figure at a world spot: the match's own fields, mirrored back into pitch terms. He walks there on his
	// own feet: his stride turns over at the pace the simulation would give that speed (so a planted boot stays
	// put), each man starting on his own foot; on the steps the stride is the treads'.
	function placeFig (C, p, s, k, t, lead) {
		const sw = C.sw, x = sw ? FW - s.x : s.x;
		let st = C.walk.get(p);
		if (!st) {
			let sd = C.seed.get(p); if (sd === undefined) { sd = Math.random(); C.seed.set(p, sd); }
			st = { x: s.x, z: s.z, stride: sd * Math.PI * 2, run: 0, dir: s.face === null || s.face === undefined ? 0 : s.face };
		}
		const dx = s.x - st.x, dz = s.z - st.z, d = Math.hypot(dx, dz), v = k > 0 ? d / (k * 60) : 0;   // units a step, as the simulation counts them
		const moving = v > 0.06 && d < 40;
		const wd = s.stairs !== undefined ? 0 : moving ? Math.atan2(dz, dx) : s.face !== null && s.face !== undefined ? s.face : st.dir;
		st.run += ((moving ? clamp(v / 2.6, 0, 1) : 0) - st.run) * Math.min(1, k * 8);
		if (s.stairs !== undefined) { st.stride = Math.PI / 2 + Math.PI * (s.stairs + 0.5 + (lead ? 1 : 0)); }
		else if (moving && !reduceMotion) { st.stride += Math.PI * 2 * (0.95 + 0.5 * v) / ((p.build && p.build.stride) || 1) / 60 * clamp(v / 0.4, 0, 1) * k * 60; }
		st.x = s.x; st.z = s.z; st.dir = wd;
		C.walk.set(p, st);
		p.x = p.px = x; p.y = p.py = s.z; p.dir = p.pdir = sw ? Math.PI - wd : wd;
		p.stride = p.pstride = st.stride; p.runAmt = st.run;
		p.vx = moving ? dx / d * v * (sw ? -1 : 1) : 0; p.vy = moving ? dz / d * v : 0;
		p.stageY = s.h || 0;
		p.fall = p.dive = p.throwA = p.kickA = p.windUp = p.lunge = p.slideAI = p.plant = 0; p.kneel = p.sulk = p.shuf = 0;
		p.celebA = 0; p.celebK = 0; p.hug = 0; p.jump = 0;
	}
	// Clear a figure's orders for this frame (cerPose3D reads them once pose3D has stood or walked him).
	function cerOrders (P, ph) {
		P.g.length = 0; P.ph = ph; P.stairs = undefined; P.lead = 0; P.hopA = 0; P.hopU = 0; P.crouch = 0; P.sway = 0; P.lean = 0; P.bow = 0; P.twist = 0; P.headYaw = null; P.headPitch = 0; P.expr = 0; P.troph = null; P.hs = null; P.sty = null; P.give = null; P.pt = null;
		return P;
	}
	// An arm to a point: the wrist at (tx, ty, tz) in his own frame (x forward, y up from his feet, z to his right),
	// the elbow let out toward (px, py, pz). w: how much of it over the pose he already has. The shoulder is turned
	// so the upper arm points at the elbow and the forearm folds in the plane of shoulder, elbow and wrist.
	let CER_S = null;
	function cerArm3 (r, i, w, tx, ty, tz, px, py, pz) {
		if (w <= 0.002) { return; }
		const T = THREE, S = CER_S || (CER_S = { m: new T.Matrix4(), mi: new T.Matrix4(), q: new T.Quaternion(), v: [ 0, 1, 2, 3, 4, 5, 6 ].map(() => new T.Vector3()) });
		const A = 5.6, B = 4.95, V = S.v;
		r.hips.updateMatrix(); r.spine.updateMatrix(); r.chest.updateMatrix();
		S.m.multiplyMatrices(r.hips.matrix, r.spine.matrix).multiply(r.chest.matrix); S.mi.copy(S.m).invert();
		const d = V[0].set(tx, ty, tz).applyMatrix4(S.mi).sub(r.sh[i].position), pole = V[1].set(px, py, pz).transformDirection(S.mi);
		const L = clamp(d.length(), 2.5, A + B - 0.04), n = d.normalize();
		const a1 = (A * A + L * L - B * B) / (2 * L), hh = Math.sqrt(Math.max(0, A * A - a1 * a1));
		const perp = V[2].copy(pole).addScaledVector(n, -pole.dot(n));
		if (perp.lengthSq() < 1e-4) { perp.set(0, 0, i ? 1 : -1).addScaledVector(n, -n.z * (i ? 1 : -1)); }
		perp.normalize();
		const E = V[3].copy(n).multiplyScalar(a1).addScaledVector(perp, hh), Y = V[4].copy(E).multiplyScalar(-1 / A);
		const F = V[5].copy(n).multiplyScalar(L).sub(E).normalize(), X = F.addScaledVector(Y, -F.dot(Y));
		if (X.lengthSq() < 1e-4) { X.copy(perp).multiplyScalar(-1); }
		X.normalize();
		const Z = V[6].crossVectors(X, Y);
		S.q.setFromRotationMatrix(S.m.makeBasis(X, Y, Z));
		r.sh[i].quaternion.slerp(S.q, w);
		r.el[i].rotation.set(0, 0, lerp3(r.el[i].rotation.z, Math.PI - Math.acos(clamp((A * A + B * B - L * L) / (2 * A * B), -1, 1)), w));
		r.ha[i].rotation.y *= 1 - w;
	}
	/* The ceremony's own poses, laid over a figure pose3D has just stood or walked (called from the end of
	   pose3D for a figure with orders, p.cerP). Returns how far to lift him (a hop). x, z, dir: where he is drawn.
	   Everything here is the drawing's: hands to hips, arms folded, a clap, a handshake, the ribbon over a bowed
	   head, a fist to the crowd, the trophy by its handles, feet on the treads of the steps. */
	function cerPose3D (r, p, x, z, dir) {
		const P = p.cerP, rm = reduceMotion, bt = bodyType3(p), ht = bt[0], sxz = bt[0] * bt[1], c = Math.cos(dir), s = Math.sin(dir), G = r.gait, ph = rm ? 0 : P.ph;
		let dy = 0, crouch = P.crouch || 0, feet = false;
		const y0 = p.stageY || 0;
		const loc = (wx, wy, wz) => [ ((wx - x) * c + (wz - z) * s) / sxz, (wy - y0) / ht, (-(wx - x) * s + (wz - z) * c) / sxz ];   // a point of the world in his own frame
		// The steps: each foot set on a tread and left there while he rises over it, then carried up to the next but one.
		if (P.stairs !== undefined && G) {
			const sp = P.stairs, top = cer ? cer.top : CER_STAGE.H + 0.4, wS = smooth3(clamp(sp / 0.7, 0, 1)) * smooth3(clamp((6 - sp) / 0.7, 0, 1)), yb = cerStairY(sp, top);
			r.hips.position.y -= 0.5 * wS; r.spine.rotation.z -= 0.06 * wS;
			const hipY = r.hips.position.y + HIP_DY3;
			for (let i = 0; i < 2; i++) {
				const par = (i ^ (P.lead ? 1 : 0)) & 1;
				let m = Math.floor(sp + 0.5); if (((m % 2) + 2) % 2 !== par) { m--; }   // the last tread this foot came down on
				const u = (sp - m - 0.9) / 0.6;
				let fx, fy, toe = 0;
				if (u <= 0) { fx = 2.5 + 5 * m; fy = cerTreadH(m, top); }
				else {
					const h0 = cerTreadH(m, top), h1 = cerTreadH(m + 2, top), e = smooth3(clamp((u - 0.12) / 0.88, 0, 1));
					fx = 2.5 + 5 * m + 10 * e; fy = lerp3(h0, h1, smooth3(clamp(u / 0.62, 0, 1))) + 1.7 * Math.sin(Math.PI * clamp(u, 0, 1)); toe = -0.35 * Math.sin(Math.PI * clamp(u, 0, 1));
				}
				let X = (fx - 5 * sp) / sxz, Y = (fy - yb) / ht + ANK3;
				// The foot behind him comes up onto its toes as he rises past what the leg can reach.
				const need = hipY - Math.sqrt(Math.max(0, (LEG3 - 0.08) ** 2 - X * X));
				if (need > Y) { const up = Math.min(need - Y, 2.8); Y += up; toe -= Math.asin(clamp(up / 3.2, 0, 0.9)); }
				const f = G.feet[i];
				r.hip[i].rotation.set(0, 0, 0); r.kn[i].rotation.set(0, 0, 0); r.an[i].rotation.set(0, 0, 0);
				footTo3(r, i, lerp3(f.x, X, wS), lerp3(f.y, Y, wS), lerp3(f.z, (i ? 1 : -1) * (HIP_W3 + 0.5), wS), lerp3(f.toe, toe, wS));
			}
			feet = true;
		}
		// A hop: off the ground and down again onto bent knees, in his own time.
		let air = 0;
		if (P.hopA > 0 && !rm) {
			const u = P.hopU;
			if (u < 0.55) { const v = u / 0.55; air = 4 * v * (1 - v); dy += P.hopA * air * ht; }
			else { crouch += 1.5 * Math.sin(Math.PI * (u - 0.55) / 0.45) * Math.min(1, P.hopA / 4); }
		}
		// Knees bent, or his weight eased from one foot to the other: the hips move and the feet stay where they are.
		if (!feet && G && (crouch > 0.01 || Math.abs(P.sway) > 0.01)) {
			r.hips.position.y -= crouch; r.hips.position.z += rm ? 0 : P.sway;
			for (let i = 0; i < 2; i++) { const f = G.feet[i]; footTo3(r, i, f.x, f.y, f.z, f.toe); }
		}
		if (air > 0) { for (let i = 0; i < 2; i++) { r.kn[i].rotation.z -= 0.5 * air; r.hip[i].rotation.z += 0.2 * air; r.an[i].rotation.z -= 0.4 * air; } }
		// The body: a lean, a bow of the head, the shoulders turned to the crowd.
		r.spine.rotation.z += P.lean - 0.14 * P.bow; r.neck.rotation.z += P.headPitch - 0.45 * P.bow; r.chest.rotation.y += P.twist;
		{ const hy = P.headYaw || 0; r.head.rotation.y = 0.6 * hy; r.neck.rotation.y = 0.4 * hy; }   // (his own to turn: not following the ball, which is not there)
		if (P.expr) { r.expr = P.expr; }
		// The arms, one gesture over another: [ what, how much ].
		const O = i => (i ? 1 : -1), sx = P.sty ? P.sty.dx : 0, sy = P.sty ? P.sty.dy : 0;   // his own way with his hands (planCeremony)
		for (const [ kind, w0 ] of P.g) {
			const w = clamp(w0, 0, 1);
			if (w <= 0.002) { continue; }
			if (kind === "rest") { for (let i = 0; i < 2; i++) { r.el[i].rotation.z = lerp3(r.el[i].rotation.z, P.sty ? P.sty.el : 0.3, w); r.sh[i].rotation.z = lerp3(r.sh[i].rotation.z, 0.2 * sx + 0.09 * sy, w); } }   // arms hanging: his own elbow bend, and a little forward or back
			else if (kind === "hips") { for (let i = 0; i < 2; i++) { cerArm3(r, i, w, 0.2 + 0.5 * sx, 16.3 + 0.6 * sy, O(i) * 4.3, -0.5, 0.1, O(i)); } }
			else if (kind === "folded") { cerArm3(r, 1, w, 3.7 + 0.3 * sx, 20.3 + 0.8 * sy, -2.1, 0.1, -1, 0.7); cerArm3(r, 0, w, 4.2 + 0.3 * sx, 19.6 + 0.8 * sy, 2.1, 0.1, -1, -0.7); }
			else if (kind === "back") { for (let i = 0; i < 2; i++) { cerArm3(r, i, w, -2.9 + 0.3 * sx, 15.6 + sy, O(i) * 1.1, -0.4, 0.2, O(i)); } }
			else if (kind === "front") { for (let i = 0; i < 2; i++) { cerArm3(r, i, w, 3.1 + 0.5 * sx, 14.4 + sy, O(i) * 0.7, 0.2, 0, O(i)); } }
			else if (kind === "chat") { cerArm3(r, 1, w, 5.2 + 0.9 * Math.sin(ph * 1.9), 19.2 + 1.3 * Math.sin(ph * 2.7), 3.6 + 1.1 * Math.sin(ph * 1.3), -0.3, -1, 0.5); cerArm3(r, 0, w * 0.6, 3.6, 17.8 + 0.6 * Math.sin(ph * 1.7 + 1), -3.9, -0.3, -1, -0.5); }
			else if (kind === "clap" || kind === "slowclap") {
				const slow = kind === "slowclap", open = rm ? 0.4 : Math.abs(Math.sin(ph * (slow ? 3.4 : 7.5)));
				for (let i = 0; i < 2; i++) { cerArm3(r, i, w, (slow ? 4.4 : 5) + sx, (slow ? 18.4 : 20.6) + 1.4 * sy, O(i) * (0.35 + 1.5 * open), -0.2, -1, O(i) * 0.8); }
			} else if (kind === "medal") { cerArm3(r, 1, w, 3.7, 21.4, 0.7, -0.2, -1, 0.7); r.neck.rotation.z -= 0.32 * w; r.head.rotation.y *= 1 - w; r.neck.rotation.y *= 1 - w; }   // lifted on its ribbon to look at
			else if (kind === "kiss") { cerArm3(r, 1, w, 3.5, 26.3, 0.5, -0.2, -0.6, 1); r.neck.rotation.z -= 0.12 * w; }
			else if (kind === "fist") { const pm = rm ? 0.6 : Math.pow(0.5 + 0.5 * Math.sin(ph * 7), 2); cerArm3(r, 1, w, 2.4, 28.2 + 4 * pm, 5.2, -0.4, -0.5, 1); cerArm3(r, 0, w * 0.5, 2.6, 18.6, -4.4, -0.3, -1, -0.6); }
			else if (kind === "wave" || kind === "wave2") { const i = kind === "wave" ? 1 : 0; cerArm3(r, i, w, 1.2, 31.6, O(i) * (6.2 + (rm ? 0 : 1.9 * Math.sin(ph * 5.5))), 0, -0.3, O(i)); }
			else if (kind === "V") { for (let i = 0; i < 2; i++) { cerArm3(r, i, w, 0.6, 33 + (rm ? 0 : 0.5 * Math.sin(ph * 3 + i)), O(i) * (7.6 + (rm ? 0 : 0.8 * Math.sin(ph * 2.2 + i * 2))), -0.3, -0.2, O(i)); } }
			else if (kind === "fists") { for (let i = 0; i < 2; i++) { const pm = rm ? 0.5 : 0.5 + 0.5 * Math.sin(ph * 6.5 + i * Math.PI); cerArm3(r, i, w, 2.6, 28.4 + 4.2 * pm, O(i) * 5.2, -0.4, -0.5, O(i)); } }
			else if (kind === "clapHigh") { const open = rm ? 0.4 : Math.abs(Math.sin(ph * 6.5)); for (let i = 0; i < 2; i++) { cerArm3(r, i, w, 2.6, 33, O(i) * (0.4 + 1.7 * open), 0.2, -0.3, O(i)); } }
			else if (kind === "ooh") { for (let i = 0; i < 2; i++) { cerArm3(r, i, w, 6.2, 18.6 + (rm ? 0 : 0.7 * Math.sin(ph * 17 + i * 2)), O(i) * 3.6, -0.3, -1, O(i) * 0.6); } }   // hands out, fingers going: here it comes
			else if (kind === "point" && P.pt) { const t = loc(P.pt[0], P.pt[1], P.pt[2]), dx = t[0], dyy = t[1] - 24.2, dz = t[2] - SHOULDER3, l = Math.hypot(dx, dyy, dz) || 1; cerArm3(r, 1, w, dx / l * 10.3, 24.2 + dyy / l * 10.3, 4.35 + dz / l * 10.3, 0, -1, 0.3); cerArm3(r, 0, w, 2.6, 30.5 + (rm ? 0 : 1.6 * Math.sin(ph * 6.5)), -5.2, -0.4, -0.5, -1); }
			else if (kind === "hs" && P.hs) { const t = loc(P.hs[0], P.hs[1], P.hs[2]); cerArm3(r, 1, w, t[0], t[1], t[2], -0.2, -1, 0.6); }
			else if (kind === "hold") { cerArm3(r, 0, w, 3.4, 18.6, -4.4, -0.3, -1, -0.6); }   // the next medal, ready in his other hand
			else if (kind === "give" && P.give) { for (let i = 0; i < 2; i++) { const t = loc(P.give[i][0], P.give[i][1], P.give[i][2]); cerArm3(r, i, w, t[0], t[1], t[2], -0.2, -0.7, O(i)); } }
		}
		// The trophy: by its handles. Standing on its plinth (rest), taken up to his chest (carry), thrust up over his head (up).
		if (P.troph) {
			const Q = P.troph, rest = Q.rest ? loc(Q.rest[0], Q.rest[1], Q.rest[2]) : [ 5.6, 11.2, 0 ], bob = rm ? 0 : Q.up * 0.7 * Math.sin(ph * 6);
			const tx = lerp3(lerp3(rest[0], 5.6, Q.carry), 1.4, Q.up), ty = lerp3(lerp3(rest[1], 11.2 - (Q.dip || 0), Q.carry), 33.4 + bob, Q.up), tz = lerp3(rest[2], 0, Q.carry);
			P.trophL = [ tx, ty, tz ];
			// Carried by its handles; held up by its foot, so the whole cup is over his head and his face is seen.
			for (let i = 0; i < 2; i++) { cerArm3(r, i, Q.grab, tx, ty + lerp3(9.8, 0.9, Q.up) * CER_TROPHY_K, tz + O(i) * lerp3(4.9, 3.5, Q.up) * CER_TROPHY_K / bt[1], -0.5, -0.8, O(i)); }
		}
		return dy;
	}
	const CER_TROPHY_K = 0.85;   // the trophy's size in his hands, against the lathe's own

	// Start it. False: the caller shows the 2D card instead.
	function trophyCeremony (what) {
		if (cer) { if (!cer.what.includes(what)) { cer.what.push(what); setCerCaption(); } return true; }
		if (bulkSim || !view3D() || !window.THREE || threeFailed || !G3.renderer || !G3.scene || G3.lost || !G3.fig || state !== "full") { return false; }
		const mine = team(0), opp = team(1);
		if (mine.length < 3) { return false; }
		const capt = (G3.fig.capt && G3.fig.capt[0] && mine.includes(G3.fig.capt[0])) ? G3.fig.capt[0] : mine.find(p => p.role !== "gk") || mine[0];
		const ordered = [ ...mine.filter(p => p !== capt).sort((a, b) => (a.num || 99) - (b.num || 99)), capt ];
		const C = cer = {
			what: [ what ], kind: trophyKind(what), scene: G3.scene, t0: performance.now(), last: performance.now(), reduced: !!reduceMotion,
			sx: FW / 2, sz: FH / 2, sw: endsSwapped(), team: ordered, oppTeam: opp, capt, walk: new Map(), Q: CER_DETAIL[gfxLevel] || CER_DETAIL.high,
			snap: new Map([ ...players, ...officials3 ].map(o => [ o, snapFields(o) ])), fog: G3.scene.fog, bg: G3.scene.background, ballVis: G3.ball ? G3.ball.visible : true,
			eye: new THREE.Vector3(), look: new THREE.Vector3(), snapCam: true, fired: {}, ovWas: overlay.hidden
		};
		planCeremony(C);
		// The things we add to the scene, in one group, so they all go when it ends.
		C.root = new THREE.Group(); C.root.name = "ceremony";
		C.stage = buildStage3D(C, C.kind); C.root.add(C.stage);
		C.trophy = new THREE.Mesh(trophyGeo3D(C.kind.shape), goldMat3D()); C.trophy.userData.ownGeo = C.trophy.userData.ownMat = true; C.root.add(C.trophy);
		const MA = acc3();   // a medal: a gold disc on a ribbon in the club's colours, hung round the neck
		accGeo3(MA, new THREE.CylinderGeometry(1.25, 1.25, 0.35, 16).rotateZ(Math.PI / 2), "#e2b54c", new THREE.Matrix4().makeTranslation(3.05, 5.4, 0));
		for (const s of [ -1, 1 ]) { accBeam3(MA, [ 3.0, 6.5, s * 0.3 ], [ 2.1, 9.7, s * 1.35 ], 0.55, s < 0 ? (KITS[0].outfield || "#c8102e") : (KITS[0].second || "#ffffff")); }
		C.medals = new THREE.InstancedMesh(geoAcc3(MA), new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0xffeebb }), ordered.length);
		C.medals.instanceMatrix.setUsage(THREE.DynamicDrawUsage); C.medals.frustumCulled = false; C.medals.count = 0; C.medals.userData.ownGeo = C.medals.userData.ownMat = true;
		C.root.add(C.medals);
		C.confetti = buildConfetti3D(C.Q.confetti); C.root.add(C.confetti.mesh);
		C.pyro = buildPyro3D(C, C.Q); C.root.add(C.pyro.g);
		if (!C.reduced) { C.parade = buildParade3D(C, C.Q, C.kind); C.root.add(C.parade.g); }
		G3.scene.add(C.root);
		// The words under the picture, a fade for the cut to the streets, and the skip.
		const wrap = $("pitchwrap");
		C.cap = document.createElement("div"); C.cap.className = "cer-cap"; C.cap.setAttribute("role", "status");
		Object.assign(C.cap.style, { position: "absolute", left: "50%", bottom: "9%", transform: "translateX(-50%)", padding: "10px 22px", background: "rgba(6, 10, 16, 0.78)", color: "#fff", borderLeft: `6px solid ${KITS[0].outfield || "#f2b52e"}`, font: "600 20px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif", letterSpacing: "0.04em", textTransform: "uppercase", pointerEvents: "none", zIndex: 6, whiteSpace: "nowrap", maxWidth: "92%", overflow: "hidden", textOverflow: "ellipsis" });
		C.hint = document.createElement("div");
		Object.assign(C.hint.style, { position: "absolute", right: "14px", top: "12px", padding: "4px 10px", background: "rgba(6, 10, 16, 0.6)", color: "#d8dee6", font: "500 13px system-ui, sans-serif", borderRadius: "4px", pointerEvents: "none", zIndex: 6 });
		C.hint.textContent = C.reduced ? "Press any key to continue" : "Press any key to skip";
		C.fade = document.createElement("div");
		Object.assign(C.fade.style, { position: "absolute", inset: "0", background: "#000", opacity: "0", pointerEvents: "none", zIndex: 5 });
		if (wrap) { wrap.append(C.fade, C.cap, C.hint); }
		C.skip = e => {
			if (e.type === "keydown" && (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta")) { return; }
			e.preventDefault(); e.stopImmediatePropagation(); endCeremony("skip");
		};
		window.addEventListener("keydown", C.skip, true);
		window.addEventListener("pointerdown", C.skip, true);
		overlay.hidden = true;
		// A clean picture: the match furniture (score bug, ticker, tips, menu) steps out until it is over.
		C.hidden = [ "scoreBug", "coachMark", "lowerThird", "commLine", "bcTicker", "bcBoard", "menuToggle", "banner" ].map($).filter(Boolean).map(e => [ e, e.style.visibility ]);
		for (const [ e ] of C.hidden) { e.style.visibility = "hidden"; }
		setCerCaption();
		$("announce").textContent = `${captainName()} lifts ${C.kind.label}.`;
		return true;
	}
	function setCerCaption (t) {
		const C = cer;
		if (!C || !C.cap) { return; }
		if (t === undefined) { t = (performance.now() - C.t0) / 1000; }
		let s;
		if (C.reduced || (t >= C.tLift && t < C.tParade)) { s = `${C.capt.name || captainName()} lifts ${C.what.map(w => trophyKind(w).label).join(" and ")}`; }
		else if (t >= C.tParade) { s = "The open-top bus parade"; }
		else if (t < C.plan.get(C.team[0]).start) { s = `${YOU.name}: ${trophyKind(C.what[0]).comp.toLowerCase()} ${trophyKind(C.what[0]).head.toLowerCase()}`; }
		else {
			const up = C.team.filter(p => C.plan.get(p).stairs1 - 0.4 <= t).pop() || C.team[0];   // the man nearing the presenter
			s = up === C.capt ? `The captain, ${up.name}` : `${up.name}${up.num ? ` (${up.num})` : ""} collects his medal`;
		}
		if (C.cap.textContent !== s) { C.cap.textContent = s; }
	}
	function ceremonySeek (t) {
		if (!cer) { return false; }
		cer.t0 = performance.now() - t * 1000; cer.last = performance.now(); cer.snapCam = true; cer.walk.clear(); cer.fired = {};
		if (t > cer.tLift + 0.2) { throwConfetti3D(cer.confetti, cer.sx, 120, cer.sz, 260, 0, true); cer.fired.lift = true; }
		if (t > cer.tParade) { cer.fired.parade = true; throwConfetti3D(cer.confetti, busX(cer, t) + 80, 140, cer.sz, 400, 0, true); }
		return true;
	}
	// The test hook's view of the medal line: each man's times, and where every man is (cerSpot) at time t.
	function ceremonyPlan () { return cer ? { left: cer.left, top: cer.top, presX: cer.presX, men: cer.order.map(({ i, isCapt, start, stairs0, stairs1, stopAt, stopEnd, medalAt, end, grabAt }) => ({ i, isCapt, start, stairs0, stairs1, stopAt, stopEnd, medalAt, end, grabAt })), trophy: cer.trophy ? cer.trophy.position.toArray() : null } : null; }
	function ceremonySpots (t) { return cer ? cer.order.map(pl => { const s = cerSpot(cer, pl.p, t); return { i: pl.i, x: s.x, z: s.z, h: s.h, stairs: s.stairs }; }) : null; }
	function ceremonyCam (eye, look, fov) { if (cer) { cer.camTest = eye ? { eye, look, fov } : null; } }
	function ceremonyInfo () {
		const C = cer;
		if (!C) { return { on: false }; }
		const t = (performance.now() - C.t0) / 1000;
		return { on: true, t, phase: C.reduced ? "still" : t < C.plan.get(C.team[0]).start ? "stage" : t < C.tLift ? "medals" : t < C.tParade ? "lift" : "parade", what: C.what.slice(), medals: C.medals.count, hung: C.hung || 0, team: C.team.length, first: (({ start, stairs0, stairs1, stopAt, medalAt }) => ({ start, stairs0, stairs1, stopAt, medalAt }))(C.plan.get(C.team[0])), stepsEnd: C.left, tLift: C.tLift, tParade: C.tParade, tEnd: C.tEnd, objects: C.root ? (() => { let n = 0; C.root.traverse(() => { n++; }); return n; })() : 0, caption: C.cap ? C.cap.textContent : "" };
	}
	function endCeremony (why) {
		const C = cer;
		if (!C) { return; }
		cer = null;
		window.removeEventListener("keydown", C.skip, true);
		window.removeEventListener("pointerdown", C.skip, true);
		for (const e of [ C.cap, C.hint, C.fade ]) { if (e) { e.remove(); } }
		for (const [ e, v ] of C.hidden || []) { e.style.visibility = v; }
		if (C.root) { if (C.root.parent) { C.root.parent.remove(C.root); } disposeCer3D(C.root); }
		for (const [ o, s ] of C.snap) { restoreFields(o, s); }
		if (C.scene === G3.scene && G3.scene) {
			G3.scene.fog = C.fog; G3.scene.background = C.bg;
			if (G3.stadium) { G3.stadium.visible = true; }
			if (G3.ball) { G3.ball.visible = C.ballVis; }
			G3.shot = "";   // the match camera cuts back in
		}
		if (G3.fig && G3.fig.yawSt) { for (const p of C.snap.keys()) { G3.fig.yawSt.delete(p); } }
		// Back to the full-time card, with the trophy on it.
		if (state === "full") {
			overlay.hidden = C.ovWas;
			const tr = $("ovTrophy");
			tr.style.setProperty("--tr-kit", KITS[0].outfield || "#f2b52e");
			$("ovTrophyText").textContent = `${captainName()} lifts ${C.what.map(w => trophyKind(w).label).join(" and ")}`;
			tr.hidden = false;
		}
		C.ended = why || "end";
		lastCeremony = { why: C.ended, what: C.what.slice() };
	}
	let lastCeremony = null;

	// One frame of the ceremony, called by the 3D view in place of its own frame. False: not ours.
	function ceremony3D () {
		const C = cer;
		if (!C) { return false; }
		if (C.scene !== G3.scene || state !== "full" || !G3.fig) { endCeremony("lost"); return false; }
		const now = performance.now(), k = reduceMotion ? 0 : Math.min(0.1, (now - C.last) / 1000);
		C.last = now;
		let t = (now - C.t0) / 1000;
		if (C.reduced) { t = C.tLift + 2.2; }
		if (t >= C.tEnd) { endCeremony("done"); return false; }
		const parade = !C.reduced && t >= C.tParade;
		// The players and officials, where the plan has them, and what each is doing there.
		const TAU = Math.PI * 2, top = C.top, lifted = t >= C.tLift && !parade, wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
		const pres = officials3[0], presAt = { x: C.presX, z: C.laneP, h: top, face: Math.PI };
		// Whoever is at the presenter now (from a step before he stops until he has turned away): rcv, and u seconds into his stop.
		let rcv = null, ru = 0;
		if (!parade) { for (const pl of C.order) { const u = t - pl.stopAt; if (u >= -1.3 && u < 1.75) { rcv = pl; ru = u; } } }
		C.rcv = rcv ? rcv.p : null;
		const meet = rcv ? [ (rcv.legs.find(l => l.kind === "stop").b[0] + C.presX) / 2, top + 19.3 + (reduceMotion ? 0 : 0.45 * Math.sin(Math.max(0, ru) * 13) * clamp(ru / 0.2, 0, 1)), C.laneP ] : null;
		const hsW = cerSmooth((ru + 0.3) / 0.35) * (1 - cerSmooth((ru - 0.62) / 0.25));
		for (const p of C.team) {
			const pl = C.plan.get(p), s = parade ? deckSpot(C, p, t) : cerSpot(C, p, t), P = cerOrders(pl.P, pl.ph0 + t * pl.rate * 1.68);
			const onStage = !parade && t > pl.end, queued = !parade && t < pl.start;
			// Talking to the man behind him in the line he half turns round to him.
			const mix = cerSmooth(clamp(0.5 + 1.6 * Math.sin(TAU * (t / pl.per + pl.seed)), 0, 1));
			const kA = onStage ? pl.stageA : pl.idleA, kB = onStage ? pl.stageB : pl.idleB, iw = parade || (p === C.capt && t > pl.start) ? 0 : s.idle || 0;
			const chat = iw * ((kA === "chat" ? 1 - mix : 0) + (kB === "chat" ? mix : 0));
			if (queued && chat > 0) { s.face += 0.85 * chat; }
			placeFig(C, p, s, k, t, pl.lead);
			p.cerP = P;
			if (s.stairs !== undefined) { P.stairs = s.stairs; P.lead = pl.lead; }
			const face = C.walk.get(p).dir;
			if (parade) {
				// On the bus: waving, arms up, fists going, each his own way; some bouncing.
				P.expr = 1;
				if (p === C.capt) {
					const up = cerSmooth(clamp(0.5 + 1.4 * Math.sin((t - C.tParade) * 1.25 + 0.6), 0, 1));
					P.troph = { rest: null, grab: 1, carry: 1, up }; P.lean = 0.1 * up;
				} else {
					P.g.push([ pl.bus, 1 ]);
					if (pl.hopA > 0 && pl.i % 3 !== 1) { P.hopA = pl.hopA * 0.6; P.hopU = ((t / (pl.hopPer * 1.15) + pl.hopPh) % 1 + 1) % 1; }
					P.headYaw = 0.35 * Math.sin(P.ph * 0.5 + pl.seed * 9);
				}
				continue;
			}
			const u = t - pl.stopAt, since = t - C.tLift - pl.delay;
			// Waiting, in the line or in his place on the stage: his own way of standing, changing now and then;
			// his weight going from one foot to the other; looking at whoever is at the presenter (or the captain).
			if (iw > 0) {
				const restW = iw * ((kA === "loose" || kA === "bounce" ? 1 - mix : 0) + (kB === "loose" || kB === "bounce" ? mix : 0));
				if (restW > 0) { P.g.push([ "rest", restW ]); }   // arms hanging, each man his own way (cerPose3D)
				if (kA !== "loose" && kA !== "bounce") { P.g.push([ kA, iw * (1 - mix) ]); }
				if (kB !== "loose" && kB !== "bounce") { P.g.push([ kB, iw * mix ]); }
				const bn = (kA === "bounce" ? 1 - mix : 0) + (kB === "bounce" ? mix : 0);
				P.crouch += iw * bn * 0.55 * (0.5 + 0.5 * Math.sin(P.ph * 5.2));   // keeping warm: a little bounce at the knees
				P.sway = iw * 0.5 * Math.sin(P.ph * 0.31 + pl.seed * 20);
				const at = (t >= C.tTrophy - 1 && C.walk.get(C.capt)) || { x: C.presX - 6, z: C.laneP };
				const look = wrapA(Math.atan2(at.z - s.z, at.x - s.x) - face);
				P.headYaw = lerp3(-clamp(look, -0.95, 0.95) * 0.85 + 0.16 * Math.sin(P.ph * 0.43 + pl.seed * 7) + pl.sty.hy, -0.75, chat * (queued ? 1 : 0));
				P.twist += iw * pl.sty.tw; P.sty = pl.sty;
				// A hand for the man who has just got his medal: some of them, not all, each time.
				let cl = 0;
				for (const o of C.order) { const dt = t - o.medalAt; if (o !== pl && dt > 0 && dt < 2 && ((pl.i * 7 + o.i * 3) % 5) < 2) { cl = Math.max(cl, cerSmooth((dt - 0.05) / 0.3) * (1 - cerSmooth((dt - 1.45) / 0.45))); } }
				if (cl > 0 && t < C.tLift) { P.g.push([ "clap", cl * iw ]); }
			}
			if (p === C.capt) {
				// The captain: his medal, then the trophy off its plinth, carried to the middle, a dip of the knees, and up.
				if (u > -1.3 && u < 1.75) { P.hs = [ meet[0] - 1.3, meet[1], meet[2] - 0.2 ]; P.g.push([ "hs", hsW ]); P.bow = cerSmooth((u - 0.72) / 0.3) * (1 - cerSmooth((u - 1.3) / 0.3)); }
				const g = t - pl.grabAt;
				if (g > 0) {
					const x2 = t - C.tLift, dipK = cerSmooth((x2 + 0.55) / 0.35) * (1 - cerSmooth(x2 / 0.14));
					const up = lifted ? cerSmooth(x2 / 0.3) * (1 - 0.8 * cerSmooth((x2 - 3.4) / 0.5) * (1 - cerSmooth((x2 - 4.7) / 0.4))) : 0;
					P.troph = { rest: [ C.plinth[0], CER_STAGE.H + 10, C.plinth[1] ], grab: cerSmooth((g - 0.12) / 0.4), carry: cerSmooth((g - 0.58) / 0.5), up, dip: 1.8 * dipK };
					P.crouch += 1.5 * dipK; P.lean = 0.1 * up - 0.12 * (1 - cerSmooth((g - 0.58) / 0.5)) * cerSmooth(g / 0.3);
					P.headYaw = 0; P.headPitch = 0.22 * up;
					if (lifted) { P.expr = 1; if (up > 0.6 && !reduceMotion) { P.hopA = 2.2; P.hopU = ((x2 / 0.62) % 1 + 1) % 1; } }
				}
				continue;
			}
			// His turn: the handshake, the head bowed for the ribbon, then round to the crowd with it and away along the front.
			if (u > -1.3 && u < CER_STOP + 2) {
				if (rcv === pl) { P.hs = [ meet[0] - 1.3, meet[1], meet[2] - 0.2 ]; P.g.push([ "hs", hsW ]); }
				P.bow = cerSmooth((u - 0.72) / 0.3) * (1 - cerSmooth((u - 1.3) / 0.3));
				const sh = cerSmooth((u - 1.32) / 0.35) * (1 - cerSmooth((u - CER_STOP - 1.2) / 0.6));
				if (sh > 0) {
					const rel = clamp(wrapA(Math.PI / 2 - face), -1.1, 1.1);
					P.g.push([ pl.show, sh ]); P.expr = 1; P.twist = -0.3 * rel * sh; P.headYaw = -0.75 * rel * sh; P.headPitch = 0.08 * sh;
				}
			}
			// Round the captain as he brings the trophy: eyes on it, hands out, then up they go, each in his own time.
			if (onStage && t > C.tLift - 1.7) {
				const ooh = cerSmooth((t - (C.tLift - 1.7)) / 0.6) * (1 - cerSmooth(since / 0.2));
				if (ooh > 0) { P.g.push([ "ooh", ooh ]); P.crouch += 0.9 * ooh * (0.6 + 0.4 * Math.sin(P.ph * 9)); }
				const go = cerSmooth(since / 0.25);
				if (go > 0) {
					const alt = cerSmooth(clamp(0.5 + 1.5 * Math.sin(TAU * (since / (5 + 3 * pl.seed)) - 1.2), 0, 1)), cw = C.walk.get(C.capt) || { x: C.centre[0], z: C.centre[1] };
					P.pt = [ cw.x, top + 34, cw.z ];
					P.g.push([ pl.party, go ], [ pl.party === "V" ? "clapHigh" : pl.party === "fists" ? "V" : "fists", go * alt ]);
					P.expr = 1; P.headPitch = 0.15 * go;
					if (pl.hopA > 0) { P.hopA = pl.hopA * go; P.hopU = ((since / pl.hopPer + pl.hopPh) % 1 + 1) % 1; } else { P.crouch += 0.5 * go * (0.5 + 0.5 * Math.sin(P.ph * 7)); }
				}
			}
		}
		// The beaten side stand and watch: hands on hips, a slow clap, heads a little down.
		let oi = 0;
		for (const p of C.oppTeam) {
			const o = C.oppPlan.get(p), P = cerOrders(o.P, o.ph0 + t * o.rate * 1.68);
			placeFig(C, p, parade ? { x: -9000, z: -9000 - 30 * oi++, h: 0, face: 0 } : { x: o.at[0], z: o.at[1], h: 0, face: o.face }, k, t, 0);
			p.sulk = parade ? 0 : 0.22; p.cerP = P;
			const clap = lifted ? 0.8 : 0;
			if (o.kind !== "loose") { P.g.push([ o.kind, 1 - (o.kind === "slowclap" ? 0 : clap) ]); }
			if (clap && o.seed < 0.6) { P.g.push([ "slowclap", clap ]); }
			P.sway = 0.45 * Math.sin(P.ph * 0.29 + o.seed * 20);
			P.headYaw = 0.25 * Math.sin(P.ph * 0.37 + o.seed * 9) + (o.seed - 0.5) * 0.5;
		}
		// The presenter: a handshake, then the ribbon lifted over the man's bowed head and let down round his neck;
		// between men the next medal is in his other hand, and at the lift he joins the applause.
		// The second official presents the trophy: he stands between the presenter and the plinth, applauding the
		// medals, turns to the plinth as the captain comes for it, has both hands on it as it is taken from him, and
		// then turns to the middle and applauds the lift.
		officials3.forEach((o, i) => {
			if (i === 1 && !parade) {
				const cp = C.plan.get(C.capt), g = t - cp.grabAt, at = C.trophyMan;
				const toPlinth = cerSmooth((g + 1.6) / 0.5), toMid = cerSmooth((g - 0.9) / 0.6);
				const face = wrapA(lerp3(lerp3(at.face0, 0, toPlinth), Math.atan2(C.centre[1] - at.z, C.centre[0] - at.x), toMid) || 0);
				placeFig(C, o, { x: at.x, z: at.z, h: top, face }, k, t, 0);
				const P = o.cerP = cerOrders(C.offP, 4 + t * 1.68);
				const hold = cerSmooth((g + 0.8) / 0.4) * (1 - cerSmooth((g - 0.45) / 0.4));
				if (hold > 0) { P.give = [ -1, 1 ].map(sd => [ C.plinth[0] - 2.4, CER_STAGE.H + 16.5, C.plinth[1] + sd * 3.0 ]); P.g.push([ "give", hold ]); P.lean = 0.06 * hold; }
				// (applause: for each man as his medal is hung, some of the time, and for the lift)
				let cl = lifted ? 1 : 0;
				for (const pl of C.order) { const dt = t - pl.medalAt; if (dt > 0 && dt < 2 && pl.i % 3 !== 2) { cl = Math.max(cl, cerSmooth((dt - 0.1) / 0.3) * (1 - cerSmooth((dt - 1.5) / 0.4))); } }
				cl *= 1 - hold;
				if (cl > 0) { P.g.push([ "clap", cl ]); }
				if (1 - hold - cl > 0) { P.g.push([ "front", 1 - hold - cl ]); }
				const look = rcv ? C.walk.get(rcv.p) : C.walk.get(C.capt);
				P.headYaw = look ? -clamp(wrapA(Math.atan2(look.z - at.z, look.x - at.x) - face), -0.9, 0.9) : 0;
				P.sway = 0.4 * Math.sin(t * 0.5 + 1.3) * (1 - hold);
				return;
			}
			placeFig(C, o, !parade && i === 0 ? presAt : { x: -9000 - i * 50, z: -9000, h: 0, face: 0 }, k, t, 0);
			if (i !== 0) { o.cerP = undefined; return; }
			const P = o.cerP = cerOrders(C.presP, t * 1.68);
			if (parade) { return; }
			const next = C.order.find(pl => t < pl.medalAt), nw = next ? C.walk.get(next.p) : null;
			P.headYaw = nw && !rcv ? -clamp(wrapA(Math.atan2(nw.z - presAt.z, nw.x - presAt.x) - Math.PI), -0.8, 0.8) : 0;
			if (rcv) {
				const rx = rcv.legs.find(l => l.kind === "stop").b[0], rh = bodyType3(rcv.p)[0], m1 = cerSmooth((ru - 0.62) / 0.3), m2 = cerSmooth((ru - 0.95) / 0.3), out = 1 - cerSmooth((ru - 1.32) / 0.3);
				P.hs = [ meet[0] + 1.3, meet[1], meet[2] + 0.2 ]; P.g.push([ "hs", hsW ], [ "hold", cerSmooth((ru + 1.2) / 0.4) * (1 - m1) ]);
				P.give = [ -1, 1 ].map(sd => [ rx + lerp3(6.6, 4.6, m2), top + lerp3(28.6, 26.1, m2) * rh, C.laneP - sd * lerp3(2.8, 3.6, m2) ]);   // (he faces the other way: his right hand is on the far side)
				P.g.push([ "give", m1 * out ]);
				P.lean = -0.13 * m1 * out - 0.05 * hsW;
				C.inHand = ru < 1.25 ? m1 : -1;
			} else {
				C.inHand = -1;
				if (!next && lifted) { P.g.push([ "clap", 1 ]); P.headYaw = 0.5; }
			}
		});
		// The crowd: up on its feet for the lift, the scarves out.
		const mineFans = homeSide === 0 ? "home" : "away";
		crowdMood[mineFans] = Math.max(crowdMood[mineFans] || 0, t >= C.tLift ? 1 : 0.55);
		sync3D();
		// After the figures are posed: the medals, the trophy, the stage dressing.
		const F = G3.fig, M = C.Mx || (C.Mx = new THREE.Matrix4()), T2 = C.Mt || (C.Mt = new THREE.Matrix4());
		let nm = 0;
		for (const p of C.team) {
			const r = F.rigOf.get(p);
			if (!r || t < C.plan.get(p).medalAt) { continue; }
			C.medals.setMatrixAt(nm++, M.copy(r.spine.matrixWorld));
		}
		C.hung = nm;
		// Before it is hung, the medal is in the presenter's hands: in his left as they shake, then between the two
		// as he lifts the ribbon (its loop is where his hands are; the disc hangs below).
		const pr = pres && F.rigOf.get(pres), V = C.V || (C.V = [ new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3() ]);
		if (rcv && pr && C.inHand >= 0 && ru > -0.9 && nm < C.medals.instanceMatrix.count) {
			pr.ha[0].getWorldPosition(V[0]); pr.ha[1].getWorldPosition(V[1]);
			V[1].lerp(V[0], 0.5); V[0].y -= 1.2; V[0].lerp(V[1], C.inHand);
			C.medals.setMatrixAt(nm++, M.makeTranslation(V[0].x, V[0].y, V[0].z).multiply(T2.makeRotationY(pr.root.rotation.y)).multiply(T2.makeTranslation(-2.1, -9.7, 0)));
		}
		C.medals.count = nm; C.medals.instanceMatrix.needsUpdate = true;
		const cr = F.rigOf.get(C.capt), tr = C.trophy, cP = C.plan.get(C.capt).P;
		if (cr && cP.troph && cP.trophL && cP.troph.grab > 0.5) {
			tr.position.set(cP.trophL[0], cP.trophL[1], cP.trophL[2]).applyMatrix4(cr.root.matrixWorld);
			tr.rotation.set(0, cr.root.rotation.y + Math.PI / 2, 0); tr.scale.setScalar(lerp3(1, CER_TROPHY_K * cr.root.scale.y, cP.troph.carry));
		} else { tr.position.set(C.plinth[0], CER_STAGE.H + 10, C.plinth[1]); tr.rotation.set(0, 0, 0); tr.scale.setScalar(1); }
		// The lift: confetti cannons, tickertape from the ends, pyro and the roar.
		if (!C.fired.lift && t >= C.tLift) {
			C.fired.lift = true;
			throwConfetti3D(C.confetti, C.sx, CER_STAGE.H + 4, C.frontZ, CER_STAGE.W, 150, false);
			if (typeof throwTape3D === "function") { throwTape3D(); }
			cerRoar(1);
		}
		if (!C.fired.parade && parade) {
			C.fired.parade = true;
			C.confetti.live = 0; throwConfetti3D(C.confetti, busX(C, t) + 120, 120, C.sz, 500, 0, true);
			if (soundOn && audio && typeof chant === "function") { try { chant(1); } catch (e) { /* the song is a nicety */ } }
			cerRoar(0.7);
		}
		if (parade && !C.reduced && C.confetti.live && ((t - C.tParade) % 4) < k) { throwConfetti3D(C.confetti, busX(C, t) + 160, 120, C.sz, 420, 0, true); }
		stepConfetti3D(C.confetti, k, now / 1000);
		stepPyro3D(C, t, k);
		// Stadium or streets.
		if (C.parade) {
			C.parade.g.visible = parade; C.stage.visible = !parade;
			if (G3.stadium) { G3.stadium.visible = !parade; }
			G3.scene.fog = parade ? C.parade.fog : C.fog;
			if (parade) { C.parade.bus.position.set(busX(C, t), 0, C.sz); if (C.parade.flares) { C.parade.flares.material.size = 30 + Math.sin(now / 70) * 6; } }
		}
		if (G3.ball) { G3.ball.visible = false; }
		if (G3.marks) { for (const m of Object.values(G3.marks)) { m.visible = false; } }
		if (G3.trail) { for (const m of G3.trail.ghosts) { m.visible = false; } }
		if (G3.contact) { G3.contact.blob.visible = false; G3.contact.drops.visible = false; }
		CROWD_U.uExcite.value = reduceMotion ? 0.2 : t >= C.tLift ? 1 : 0.7;
		cerCamera(C, t, parade);
		// The near stand: drawn only while the camera is out in front of it.
		const showNear = !parade && G3.cam.position.z < FH + F_SIDE3 - 2;
		if (G3.nearRoof) { for (const o of G3.nearRoof) { o.visible = showNear; } }
		if (G3.nearStand) { G3.nearStand.visible = showNear; }
		if (G3.crowd) { for (const m of [ G3.crowd.near, G3.crowd.nearHi ]) { if (m) { m.visible = showNear; } } }
		// The fade to the streets and back out at the end.
		const fo = C.reduced ? 0 : Math.max(clamp(1 - Math.abs(t - C.tParade) / 0.55, 0, 1), clamp((t - (C.tEnd - 0.8)) / 0.8, 0, 1));
		C.fade.style.opacity = fo.toFixed(3);
		setCerCaption(t);
		ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.setTransform(scale, 0, 0, scale, 0, 0);
		G3.renderer.render(G3.scene, G3.cam);
		return true;
	}
	function stepPyro3D (C, t, k) {
		const P = C.pyro, u = t - C.tLift;
		const on = !C.reduced && u >= 0 && t < C.tParade && (u < 1.6 || (u > 3.2 && u < 4.2) || (u > 6 && u < 6.8));
		P.jets.forEach((j, i) => { j.visible = on; if (on) { const f = 0.75 + 0.35 * Math.sin(t * 40 + i * 2.1) + 0.15 * Math.random(); j.scale.set(1 + 0.2 * Math.random(), f * (u < 0.25 ? u / 0.25 : 1), 1 + 0.2 * Math.random()); } });
		if (on && !C.fired["bang" + Math.floor(u / 2)]) { C.fired["bang" + Math.floor(u / 2)] = true; cerBang(); }
		const S = P.sparks;
		if (!S) { return; }
		const a = S.pts.geometry.attributes.position.array, fountain = !C.reduced && t >= C.tLift - 0.5 && t < C.tParade;
		for (let i = 0; i < S.n; i++) {
			const o = i * 3;
			if (S.life[i] <= 0) {
				if (!fountain || Math.random() > 0.25) { a[o + 1] = -1e4; continue; }
				const side = i % 2 ? 1 : -1;
				a[o] = C.sx + side * (CER_STAGE.W / 2 - 4); a[o + 1] = CER_STAGE.H; a[o + 2] = C.frontZ - 2;
				S.v[o] = (Math.random() - 0.5) * 30; S.v[o + 1] = 110 + Math.random() * 60; S.v[o + 2] = (Math.random() - 0.5) * 30; S.life[i] = 0.7 + Math.random() * 0.6;
			}
			S.life[i] -= k; S.v[o + 1] -= 260 * k;
			a[o] += S.v[o] * k; a[o + 1] += S.v[o + 1] * k; a[o + 2] += S.v[o + 2] * k;
		}
		S.pts.geometry.attributes.position.needsUpdate = true;
	}
	// The camera: a crane over the stage, then with each man up the steps, a sweep round the lift, then the bus.
	function cerCamera (C, t, parade) {
		const H = CER_STAGE.H, eye = C.eyeW || (C.eyeW = new THREE.Vector3()), look = C.lookW || (C.lookW = new THREE.Vector3());
		let fov = 38;
		if (C.reduced) { eye.set(C.sx + 30, H + 62, C.frontZ + 175); look.set(C.sx, H + 26, C.laneF - 6); }
		else if (parade) {
			const bx = busX(C, t), u = (t - C.tParade) / Math.max(1, C.tEnd - C.tParade);
			if (u < 0.4) { eye.set(bx + 330 - u * 180, 34 + u * 30, C.sz + 40); look.set(bx + 60, C.deckY + 14, C.sz); }
			else if (u < 0.75) { eye.set(bx + 96, 80, C.sz + 96); look.set(bx + 36, C.deckY + 20, C.sz); fov = 40; }
			else { const w = (u - 0.75) / 0.25; eye.set(bx - 60 - w * 120, 120 + w * 200, C.sz + 50 + w * 30); look.set(bx + 60, C.deckY, C.sz); fov = 46; }
		} else if (t < C.plan.get(C.team[0]).start) {
			const u = cerSmooth(t / C.plan.get(C.team[0]).start);
			eye.set(C.sx + lerp3(460, 120, u), lerp3(320, 95, u), C.sz + lerp3(620, 300, u)); look.set(C.sx - lerp3(40, 70, u), H + 18, C.sz + 10);
		} else if (t < C.plan.get(C.capt).stopEnd - 0.3) {
			// The medals: one steady picture of the head of the line, the steps and the presenter, easing in a little
			// and leaning toward whoever is there now.
			const u = (t - C.plan.get(C.team[0]).start) / Math.max(1, C.plan.get(C.capt).stopEnd - C.plan.get(C.team[0]).start), w = C.rcv ? C.walk.get(C.rcv) : null;
			eye.set(C.left + 66 - 8 * u, H + 34 - 4 * u, C.frontZ + 128 - 14 * u); look.set(C.left + 16 + (w ? (w.x - C.left - 16) * 0.25 : 0), H + 16, C.laneP);
			fov = 34;
		} else if (t < C.tLift) {
			// The captain to the trophy and out to the middle with it.
			const w = C.walk.get(C.capt) || { x: C.centre[0], z: C.centre[1] }, u = cerSmooth((t - C.tTrophy) / Math.max(0.5, C.tLift - C.tTrophy));
			eye.set(lerp3(w.x + 40, C.sx + 14, u), H + lerp3(36, 22, u), C.frontZ + lerp3(120, 96, u)); look.set(lerp3(w.x, C.sx, u), H + 22, C.sz + 6);
			fov = 36;
		} else {
			// The lift: low in front of him as it goes up, then a slow arc across the front of the stage, rising
			// (never round the side: the truss and the board are there).
			const u = (t - C.tLift) / (C.tParade - C.tLift), a = -0.55 + 1.1 * cerSmooth((u - 0.14) / 0.86), r = lerp3(120, 175, u);
			if (u < 0.14) { eye.set(C.sx + 14, H + 20, C.frontZ + 86); look.set(C.sx, H + 30, C.centre[1]); fov = 40; }
			else { eye.set(C.sx + Math.sin(a) * r, H + 30 + 46 * u, C.sz + Math.cos(a) * r); look.set(C.sx, H + 27, C.sz + 4); fov = 40; }
		}
		if (C.camTest) { eye.fromArray(C.camTest.eye); look.fromArray(C.camTest.look); fov = C.camTest.fov || 34; C.snapCam = true; }   // (the checks look from where they like)
		if (C.snapCam || reduceMotion) { C.eye.copy(eye); C.look.copy(look); C.snapCam = false; C.cut = parade; }
		else {
			if (parade !== C.cut) { C.cut = parade; C.eye.copy(eye); C.look.copy(look); }
			const e = 1 - Math.exp(-frameDt / (t < C.tLift ? 420 : 160));
			C.eye.lerp(eye, e); C.look.lerp(look, e);
		}
		G3.cam.position.copy(C.eye); G3.cam.lookAt(C.look);
		G3.cam.fov = fov; G3.cam.aspect = VW / VH; G3.cam.updateProjectionMatrix(); G3.cam.updateMatrixWorld();
		G3.eye.copy(C.eye); G3.look.copy(C.look);
	}
	// The sound of it: the roar going up, and a thump for each burst of pyro.
	function cerRoar (loud) {
		if (!soundOn || !audio || reduceMotion) { return; }
		try {
			const t = audio.currentTime + 0.03;
			noiseBurst("brown", t, 4.5, 0.22 * loud, "lowpass", 900, 400, 0.7, 0);
			noiseBurst("white", t + 0.1, 3.5, 0.03 * loud, "bandpass", 1400, 900, 0.8, 0);
			voices(t, 24, 210, 330, 4, 0.05 * loud, 1100, 0);
		} catch (e) { /* no sound is fine */ }
	}
	function cerBang () {
		if (!soundOn || !audio) { return; }
		try { const t = audio.currentTime + 0.02; noiseBurst("brown", t, 0.6, 0.2, "lowpass", 700, 90, 0.7, 0); noiseBurst("white", t, 0.9, 0.025, "highpass", 2500, 4000, 0.7, 0); } catch (e) { /* none */ }
	}
