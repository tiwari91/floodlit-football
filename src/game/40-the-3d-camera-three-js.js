	/* ---------- the 3D camera (three.js) ----------
	   A third view of the same match, drawn with WebGL. The simulation is untouched: every frame
	   the scene reads the players, the ball (with its height), the pitch, the goals and the
	   stands, and a broadcast camera follows the ball. The 2D canvas stays on top, cleared to
	   transparent, and carries the HUD: hints, toasts, the countdown, the minimap, names and
	   markers. three.js comes from cdnjs; if WebGL or the script is unavailable, the view
	   falls back to the 2D cameras. */
	let canvas3d = $("pitch3d");
	const threeEl = $("threeLib");
	let threeFailed = !threeEl || !canvas3d, threeWaitStart = 0, threeToldLoading = false;
	if (threeEl) { threeEl.addEventListener("error", () => { threeFailed = true; }); }
	const watchCanvas3D = c => {
		// (Only the canvas in use counts: a retired one, dropped for a Graphics change, also reports a loss.)
		c.addEventListener("webglcontextlost", e => { e.preventDefault(); if (c === canvas3d) { G3.lost = true; } });
		c.addEventListener("webglcontextrestored", () => { if (c === canvas3d) { G3.lost = false; } });
	};
	if (canvas3d) { watchCanvas3D(canvas3d); }
	const Z3 = Z_W;   // ball and crossbar heights, in pitch pixels
	const G3 = {   // everything the WebGL view owns
		renderer: null, scene: null, cam: null, lost: false, geo: null, mats: new Map(),
		stadium: null, stadiumKey: "", standsRef: null, fig: null, crowd: null, ball: null, ballShadow: null, marks: null,
		eye: null, look: null, shot: "", v: null, glowTex: null
	};
	// Graphics: how much the 3D view draws. Crowd density and the rows that get the detailed fan
	// shape, the floodlight towers' lattice, the players' floodlight shadows, the pixel ratio and
	// antialiasing. Phones start on Low (Medium on a big tablet), computers on High (Medium on a
	// four-core machine); the choice is remembered.
	// Light is for a laptop that runs warm: half the frames (30 a second, which the fixed-step simulation
	// does not notice), about a third of High's pixels (and below one a CSS pixel on a big screen), no
	// antialiasing, a thinner crowd on benches, no floodlight shadows, smaller lamp glare, a cheaper wet
	// pitch (four lamps mirrored, not eight), half the rain and a softer HUD canvas.
	// fps: the cap in play. budget/minRatio: the 3D pixel budget and how far under 1 it may go.
	// hud: the 2D canvas's pixel ratio cap. glare: the lamp halo's size. wetLamps: lamps the wet pitch
	// mirrors. rain: share of the rain streaks. benches: seats as a bench along the row. dyn: dynamic resolution.
	// fill over 1: a fuller house than the ground's own (its empty seats taken).
	// feet: a soft contact shadow under each boot (Medium and High). grass: the fine blade grain close up.
	// bloom: the broad halo round the floodlights at night, and the boards' light on the grass.
	const GFX3 = {
		light: { seat: 18, fill: 0.5, hiRows: 0, nearHiRows: 0, liteRow: 0, lattice: false, shadows: 1, ratio: 1, aa: false, fps: 30, budget: 1.3e6, minRatio: 0.75, dyn: true, hud: 1.25, glare: 0.6, wetLamps: 4, rain: 0.45, benches: true },
		low: { seat: 15, fill: 0.62, hiRows: 0, nearHiRows: 2, liteRow: 3, lattice: false, shadows: 1, ratio: 1, aa: false, benches: true },
		medium: { seat: 12, fill: 0.9, hiRows: 0, nearHiRows: 4, liteRow: 6, lattice: true, shadows: 3, shadowMap: 1024, ratio: 1.5, aa: !coarse, dyn: true, feet: true, grass: true, bloom: true },
		high: { seat: 10, fill: 1.15, hiRows: 2, nearHiRows: 5, liteRow: 8, lattice: true, shadows: 5, shadowMap: 2048, ratio: 2, aa: true, dyn: true, feet: true, grass: true, bloom: true }
	};
	const GFX_NAME = { light: "Light", low: "Low", medium: "Medium", high: "High" };
	// The sponsors on the boards: invented names, none of them a real brand.
	const BOARD_ADS3 = [ "Norvexa", "Kestralux", "Brixolt Energy", "Zephanio", "Talventa", "Gruvexis" ];
	const mixHex3 = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return "#" + A.lerp(B, t).getHexString(); };
	const PIX_BUDGET3 = 3.2e6;
	// A software renderer (no real GPU) or a two-core machine starts on Light.
	const weakGPU = (() => {
		try {
			const c = document.createElement("canvas"), gl = c.getContext("webgl2") || c.getContext("webgl");
			if (!gl) { return false; }
			const ext = gl.getExtension("WEBGL_debug_renderer_info"), name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
			const lose = gl.getExtension("WEBGL_lose_context"); if (lose) { lose.loseContext(); }
			return /swiftshader|llvmpipe|software|basic render/i.test(name);
		} catch (e) { return false; }
	})();
	const defaultGfx = () => {
		const cores = navigator.hardwareConcurrency || 4;
		if (weakGPU || cores <= 2) { return "light"; }
		if (coarse) { let big = false; try { big = Math.min(screen.width, screen.height) >= 700; } catch (e) { /* none */ } return big && cores >= 6 ? "medium" : "low"; }
		return cores <= 4 ? "medium" : "high";
	};
	let gfxLevel = defaultGfx();
	const threeState = () => {
		if (threeFailed) { return "failed"; }
		if (window.THREE) { return "ready"; }
		if (!threeWaitStart) { threeWaitStart = performance.now(); }
		else if (performance.now() - threeWaitStart > 15000) { threeFailed = true; return "failed"; }
		return "loading";
	};
	function show3D (on) {
		if (!canvas3d) { return; }
		canvas3d.hidden = !on;
		const wrap = $("pitchwrap"); if (wrap) { wrap.classList.toggle("v3", !!on); }   // the broadcast lens over the 3D picture (styles.css)
		if (on) { resize3D(); }
	}
	function resize3D () {
		if (!G3.renderer || !canvas3d || canvas3d.hidden) { return; }
		const rect = canvas3d.getBoundingClientRect();
		// A pixel budget as well as the level's ratio: a retina laptop at 2x was drawing over five million
		// pixels sixty times a second, which is what made it run hot; about three million looks the same.
		const Q = gfx3(), budget = Math.sqrt((Q.budget || PIX_BUDGET3) / Math.max(1, rect.width * rect.height));
		if (DYN3.lvl !== gfxLevel) { DYN3.lvl = gfxLevel; DYN3.s = 1; DYN3.over = DYN3.under = 0; }
		G3.renderer.setPixelRatio(Math.max(Q.minRatio || 1, Math.min(window.devicePixelRatio || 1, Q.ratio, budget)) * (Q.dyn ? DYN3.s : 1));
		G3.renderer.setSize(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)), false);
	}
	// Dynamic resolution (High and Medium): when the GPU's time for a frame stays over budget the 3D picture
	// is drawn with fewer pixels, a tenth at a time down to 0.6 of the level's own scale, and it climbs back
	// once there is room for the next step. Over budget for 2 s to step down, room for 5 s to step up, and
	// a few seconds between steps, so it never flickers (each step also resizes the drawing buffer). The GPU's
	// time comes from a timer query where the browser has one; elsewhere the frame time stands in for it.
	// Light steps down the same way (so a wider TV shot drops detail, never to the 2D view); Low keeps its fixed scale. The 2D HUD is untouched.
	const DYN3 = { s: 1, min: 0.6, step: 0.1, lvl: "", ms: 0, has: false, over: 0, under: 0, at: -1e9, ext: undefined, q: null, gl: null, budget: 7, room: 5 };
	function gpuBegin3D () {
		if (!gfx3().dyn || window.__ffNoGpuTimer || DYN3.q) { return null; }
		const gl = G3.renderer.getContext();
		if (DYN3.gl !== gl) { DYN3.gl = gl; DYN3.ext = gl.getExtension("EXT_disjoint_timer_query_webgl2") || null; }
		if (!DYN3.ext) { return null; }
		const q = gl.createQuery(); gl.beginQuery(DYN3.ext.TIME_ELAPSED_EXT, q);
		return q;
	}
	function gpuEnd3D (q) {
		const gl = DYN3.gl;
		if (q) { gl.endQuery(DYN3.ext.TIME_ELAPSED_EXT); DYN3.q = q; return; }
		if (!DYN3.q || gl !== G3.renderer.getContext()) { if (DYN3.q && gl !== G3.renderer.getContext()) { DYN3.q = null; } return; }
		if (!gl.getQueryParameter(DYN3.q, gl.QUERY_RESULT_AVAILABLE)) { return; }   // never wait for it
		if (!gl.getParameter(DYN3.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(DYN3.q, gl.QUERY_RESULT) / 1e6; DYN3.ms = DYN3.has ? DYN3.ms + (ms - DYN3.ms) * 0.08 : ms; DYN3.has = true; }
		gl.deleteQuery(DYN3.q); DYN3.q = null;
	}
	// Once a drawn frame in play: judge the GPU time (or, without a timer, the frame time) and step the scale.
	function dynTick3D (dt, now, cap) {
		if (!gfx3().dyn || !G3.renderer || state !== "play" || !view3D()) { return; }
		const sec = Math.min(dt, 100) / 1000;
		let over, room;
		if (DYN3.has) {
			over = DYN3.ms > DYN3.budget;
			const up = Math.min(1, DYN3.s + DYN3.step) / DYN3.s;
			room = DYN3.ms * up * up < DYN3.room;   // the next step up would still fit
		} else {
			if (dt > 80 || cap) { return; }   // a capped frame is long on purpose
			DYN3.ms += (dt - DYN3.ms) * 0.05;
			over = DYN3.ms > 20; room = DYN3.ms < 17.6;
		}
		DYN3.over = over ? DYN3.over + sec : Math.max(0, DYN3.over - sec * 2);
		DYN3.under = room && !over ? DYN3.under + sec : 0;
		let to = DYN3.s;
		if (DYN3.over > 2 && now - DYN3.at > 2500 && DYN3.s > DYN3.min + 1e-3) { to = Math.max(DYN3.min, DYN3.s - DYN3.step); }
		else if (DYN3.under > 5 && now - DYN3.at > 5000 && DYN3.s < 1) { to = Math.min(1, DYN3.s + DYN3.step); }
		if (to !== DYN3.s) { DYN3.s = +to.toFixed(2); DYN3.at = now; DYN3.over = DYN3.under = 0; if (!DYN3.has) { DYN3.ms = 16.7; } resize3D(); }
	}
	const dynFloored3D = () => !gfx3().dyn || DYN3.s <= DYN3.min + 1e-3;
	// One material per colour, shared by every mesh that wears it.
	function mat3D (hex, lit = true) {
		const key = (lit ? "L" : "B") + hex;
		let m = G3.mats.get(key);
		if (!m) {
			m = lit ? new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) });
			G3.mats.set(key, m);
		}
		return m;
	}
	// A picture painted on a canvas is sRGB; tell three.js so it is not read as linear and washed out.
	const tex3D = c => { const t = new THREE.CanvasTexture(c); if (THREE.SRGBColorSpace) { t.colorSpace = THREE.SRGBColorSpace; } return t; };
	const flat3D = (geo, color, opacity) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
	function init3D () {
		try {
			const renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: gfx3().aa, powerPreference: "high-performance", alpha: false });
			G3.aa = gfx3().aa;
			renderer.setClearColor(0x070c12, 1);
			// A broadcast picture: a neutral tone curve (it leaves the club colours and the grass alone and only
			// rolls off the highlights, the lit shirts and the floodlights) a touch over exposed.
			if (THREE.NeutralToneMapping !== undefined) { renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.08; }
			G3.renderer = renderer;
			G3.scene = new THREE.Scene();
			G3.cam = new THREE.PerspectiveCamera(36, 16 / 9, 8, 30000);
			G3.eye = new THREE.Vector3(); G3.look = new THREE.Vector3(); G3.v = new THREE.Vector3();
			// Shared geometry: the ball, rings and markers. (The footballers are built in initFigures3D.)
			const g = G3.geo = {
				ball: new THREE.SphereGeometry(5, 16, 12), shadow: new THREE.CircleGeometry(1, 14),
				ring: new THREE.RingGeometry(0.9, 1, 40), thinRing: new THREE.RingGeometry(0.982, 1, 96), /* thin, for the wide circles (9.15 m at a free kick, the keeper's space): a tenth of the radius made a band like a road */ disc: new THREE.CircleGeometry(1, 32), cone: new THREE.ConeGeometry(4.5, 9, 4),
				arrow: (() => { const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute([ 33, 0, 0, 25, 0, 6, 25, 0, -6 ], 3)); b.computeVertexNormals(); return b; })(),
				box: new THREE.BoxGeometry(1, 1, 1)
			};
			for (const k of [ "shadow", "ring", "disc" ]) { g[k].rotateX(-Math.PI / 2); }   // lie flat on the grass
			g.cone.rotateX(Math.PI);   // point down
			// The ball: white with dark patches, so its spin shows.
			const bc = document.createElement("canvas"); bc.width = 128; bc.height = 64;
			const bg = bc.getContext && bc.getContext("2d");
			let ballMat = mat3D("#fbfdf9");
			if (bg) {
				bg.fillStyle = "#fbfdf9"; bg.fillRect(0, 0, 128, 64);
				bg.fillStyle = "#1b2420";
				for (const [ x, y ] of [ [ 16, 16 ], [ 64, 16 ], [ 112, 16 ], [ 40, 48 ], [ 88, 48 ], [ 64, 32 ] ]) { bg.beginPath(); bg.arc(x, y, 7, 0, Math.PI * 2); bg.fill(); }
				const bt = tex3D(bc);
				ballMat = new THREE.MeshLambertMaterial({ map: bt });
			}
			G3.ball = new THREE.Mesh(g.ball, ballMat);
			// A soft shadow: dark in the middle and fading out to nothing, never a disc with an edge. Shared
			// by the ball's shadow and the shadows under the players (and their feet).
			const sc = document.createElement("canvas"); sc.width = sc.height = 64;
			const sg = sc.getContext && sc.getContext("2d");
			if (sg) {
				const im = sg.createImageData(64, 64);
				for (let y = 0; y < 64; y++) { for (let x = 0; x < 64; x++) { const r2 = ((x - 31.5) ** 2 + (y - 31.5) ** 2) / (31.5 * 31.5), o = (y * 64 + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = r2 >= 1 ? 0 : Math.round(255 * Math.exp(-2.6 * r2) * (1 - r2 * r2)); } }
				sg.putImageData(im, 0, 0);
				G3.softTex = new THREE.CanvasTexture(sc);
			}
			G3.ballShadow = flat3D(g.shadow, 0x000000, G3.softTex ? 0.62 : 0.4);
			if (G3.softTex) { G3.ballShadow.material.map = G3.softTex; }
			G3.scene.add(G3.ball, G3.ballShadow);
			// The markers painted on the grass: pass ring (white, so only your man wears amber), your ring and arrow, the offside line, the
			// referee's spray and the wall, the keeper's ring, the tutorial's ring.
			const amber = 0xf2b52e;
			const mk = {
				pass: flat3D(g.ring, 0xffffff, 0.8), me: flat3D(g.ring, amber, 0.95), meFill: flat3D(g.disc, amber, 0.2), arrow: flat3D(g.arrow, amber, 1),
				cone: new THREE.Mesh(g.cone, mat3D("#f2b52e", false)), offside: flat3D(g.box, 0xde4f5a, 0.36), fk: flat3D(g.thinRing, 0xffffff, 0.5),
				wall: flat3D(g.box, 0xffffff, 0.8), keeper: flat3D(g.thinRing, 0xffffff, 0.3), tut: flat3D(g.ring, amber, 0.9), tutFill: flat3D(g.disc, amber, 0.25),
				next: flat3D(g.ring, 0xffffff, 0.42)
			};
			mk.arrow.material.side = THREE.DoubleSide;
			// The cone over your man has a dark edge (a shell a size up, drawn from inside), so it stands out against a
			// yellow crowd behind the far boards as well as against the grass.
			const edge = new THREE.Mesh(g.cone, new THREE.MeshBasicMaterial({ color: 0x0b0f0d, side: THREE.BackSide }));
			edge.scale.setScalar(1.4); mk.cone.add(edge);
			for (const m of Object.values(mk)) { m.visible = false; G3.scene.add(m); }
			G3.marks = mk;
			initFigures3D();
			// The glow round a floodlight.
			const gc = document.createElement("canvas"); gc.width = gc.height = 64;
			const gg = gc.getContext && gc.getContext("2d");
			if (gg) {
				const grad = gg.createRadialGradient(32, 32, 2, 32, 32, 32);
				grad.addColorStop(0, "rgba(255, 255, 255, 0.9)"); grad.addColorStop(0.35, "rgba(255, 255, 255, 0.3)"); grad.addColorStop(1, "rgba(255, 255, 255, 0)");   // white: each ground tints it to its lamps
				gg.fillStyle = grad; gg.fillRect(0, 0, 64, 64);
				G3.glowTex = tex3D(gc);
			}
			// The bloom round a floodlight at night: a wide, faint halo with a soft horizontal streak, as a
			// broadcast lens shows it. Drawn on billboards (Medium and High), not points, so it can be big.
			const hc = document.createElement("canvas"); hc.width = hc.height = 128;
			const hg = hc.getContext && hc.getContext("2d");
			if (hg) {
				const im = hg.createImageData(128, 128);
				for (let y = 0; y < 128; y++) {
					for (let x = 0; x < 128; x++) {
						const dx = (x - 63.5) / 63.5, dy = (y - 63.5) / 63.5, r = Math.hypot(dx, dy), o = (y * 128 + x) * 4;
						const halo = Math.exp(-r * r * 9) * 0.85 + Math.exp(-r * r * 2.2) * 0.22, streak = Math.exp(-dy * dy * 900) * Math.max(0, 1 - Math.abs(dx)) ** 2 * 0.45;
						const a = Math.min(1, (halo + streak) * Math.max(0, 1 - r * r * r));
						im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = Math.round(255 * a);
					}
				}
				hg.putImageData(im, 0, 0);
				G3.haloTex = new THREE.CanvasTexture(hc);
			}
			G3.shot = "";
			return true;
		} catch (e) {
			threeFailed = true;
			G3.renderer = null;
			return false;
		}
	}
	// A quad standing in space, with a picture on it: the stands.
	function quad3D (a, b, c, d, uv, material) {
		const geo = new THREE.BufferGeometry();
		geo.setAttribute("position", new THREE.Float32BufferAttribute([ ...a, ...b, ...c, ...d ], 3));
		geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
		geo.setIndex([ 0, 1, 2, 0, 2, 3 ]);
		geo.computeVertexNormals();
		return new THREE.Mesh(geo, material);
	}
	function canvasTex3D (c) {
		const t = tex3D(c);
		if (G3.renderer.capabilities.isWebGL2) { t.anisotropy = Math.min(8, G3.renderer.capabilities.getMaxAnisotropy()); }
		else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
		return t;
	}
	// Static geometry merged into one mesh, a colour on every vertex: the stands, roofs, pylons and
	// goal frames are hundreds of boxes and quads but cost one draw call each.
	const acc3 = () => ({ pos: [], nor: [], col: [] });
	const col3 = c => (Array.isArray(c) ? c : (() => { const k = new THREE.Color(c); return [ k.r, k.g, k.b ]; })());
	function accGeo3 (A, geo, c, m) {
		const g = geo.index ? geo.toNonIndexed() : geo.clone();
		if (m) { g.applyMatrix4(m); }
		const p = g.attributes.position.array, n = g.attributes.normal.array, k = col3(c);
		for (let i = 0; i < p.length; i++) { A.pos.push(p[i]); A.nor.push(n[i]); }
		for (let i = 0; i < p.length; i += 3) { A.col.push(k[0], k[1], k[2]); }
		g.dispose();
	}
	// A quad; want (optional) is the side it should face: the winding is turned to match.
	function accQuad3 (A, a, b, c, d, col, want) {
		const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
		let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
		const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
		const k = col3(col);
		const flip = want && nx * want[0] + ny * want[1] + nz * want[2] < 0;
		if (flip) { nx = -nx; ny = -ny; nz = -nz; }
		for (const v of flip ? [ a, c, b, a, d, c ] : [ a, b, c, a, c, d ]) { A.pos.push(v[0], v[1], v[2]); A.nor.push(nx, ny, nz); A.col.push(k[0], k[1], k[2]); }
	}
	let box3Geo = null;
	const M3 = { m: null, q: null, p: null, s: null, e: null };
	function box3Init () { if (!box3Geo) { box3Geo = new THREE.BoxGeometry(1, 1, 1); M3.m = new THREE.Matrix4(); M3.q = new THREE.Quaternion(); M3.p = new THREE.Vector3(); M3.s = new THREE.Vector3(); M3.e = new THREE.Euler(); } }
	function accBox3 (A, cx, cy, cz, sx, sy, sz, col, ry = 0, rx = 0, rz = 0) {
		box3Init();
		M3.m.compose(M3.p.set(cx, cy, cz), M3.q.setFromEuler(M3.e.set(rx, ry, rz, "YXZ")), M3.s.set(sx, sy, sz));
		accGeo3(A, box3Geo, col, M3.m);
	}
	// A thin box from one point to another: a strut, a cable, a lattice member.
	function accBeam3 (A, a, b, w, col) {
		const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
		box3Init();
		M3.q.setFromUnitVectors(M3.p.set(0, 1, 0), M3.s.set(dx / L, dy / L, dz / L));
		M3.m.compose(M3.p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), M3.q, M3.s.set(w, L, w));
		accGeo3(A, box3Geo, col, M3.m);
	}
	function geoAcc3 (A) {
		const g = new THREE.BufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute(A.pos, 3));
		g.setAttribute("normal", new THREE.Float32BufferAttribute(A.nor, 3));
		g.setAttribute("color", new THREE.Float32BufferAttribute(A.col, 3));
		return g;
	}
	function meshAcc3 (A, material) {
		if (!A.pos.length) { return null; }
		const m = new THREE.Mesh(geoAcc3(A), material);
		m.userData.ownGeo = true;
		return m;
	}
	// The ground: built once per match (it changes with the club, the format, the weather, the
	// surface and the Graphics setting). The pitch is the 2D cameras' painting laid flat; round it
	// stands a stadium in the Mexican manner, one of three shapes the ground picks: a two-tier bowl
	// with a ring of private boxes between the tiers under a ring roof (like the Azteca), one tall
	// oval tier under a ring roof (like the Akron), or a tight rectangle of two tiers with roofs on
	// the long sides and mountains behind (like Monterrey). Everything that stands still is merged
	// into a handful of meshes, so the whole ground is a few draw calls.
	const ARCH3 = {
		azteca: { rc: 150, tiers: [ [ 12, 10, 5.6 ], [ 12, 9.2, 8.8 ] ], roofIn: 0.5, ring: true },
		akron: { rc: 320, tiers: [ [ 14, 10, 7.6 ], [ 9, 9.4, 9.2 ] ], roofIn: 0.36, ring: true },
		monterrey: { rc: 40, tiers: [ [ 11, 10, 6.6 ], [ 10, 9.4, 9.6 ] ], roofIn: 0.4, ring: false }
	};
	// The ground's size, by the club's: a small club's ground is one low tier with roofs over the sides
	// (no ring of boxes), a middling one keeps its shape with fewer rows, only the big clubs get the full bowl.
	// It only ever takes rows away from the shape, so a small ground is cheaper to draw, never dearer.
	function arch3 (gs) {
		const A = ARCH3[gs && gs.arch] || ARCH3.azteca, sz = (gs && gs.size) || "big";
		if (sz === "big") { return A; }
		// a small club still has a proper stand: a full lower tier and a short upper one; a middling one nearly the full bowl
		if (sz === "small") { return { ...A, tiers: A.tiers.slice(0, 2).map(([ n, rd, rh ], i) => [ Math.max(6, Math.round(n * (i ? 0.45 : 0.85))), rd, rh * (i ? 1 : 0.9) ]), ring: false, rc: Math.min(A.rc, 60) }; }
		return { ...A, tiers: A.tiers.map(([ n, rd, rh ], i) => [ Math.max(5, Math.round(n * (i ? 0.8 : 0.95))), rd, rh ]) };
	}
	// The stands' front: back from the touchlines, and from the goal lines (a country's grounds can sit closer
	// or further back: gs.gap, set when the stadium is built).
	let F_SIDE3 = 24, F_END3 = NET + 28;   // eslint-disable-line prefer-const
	// The bowl's plan d out from its front: a rounded rectangle round the pitch, as points with their
	// outward normals. Every distance gives the same number of points, so the rows line up.
	function bowlRing3 (d, rc) {
		const ax = FW / 2 + F_END3, az = FH / 2 + F_SIDE3, r0 = Math.min(rc, az - 20, ax - 20), R = r0 + d, cx = FW / 2, cz = FH / 2, K = 8, pts = [];
		const C = [ [ cx + ax - r0, cz - az + r0 ], [ cx + ax - r0, cz + az - r0 ], [ cx - ax + r0, cz + az - r0 ], [ cx - ax + r0, cz - az + r0 ] ];
		for (let c = 0; c < 4; c++) {
			for (let k = 0; k <= K; k++) {
				const a = (c - 1) * Math.PI / 2 + k / K * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a);
				pts.push({ x: C[c][0] + nx * R, z: C[c][1] + nz * R, nx, nz });
			}
		}
		return pts;   // closed: the last point joins the first along the far touchline
	}
	// The rows, front to back: [ distance out, tread height, tread depth, rise ], with the boxes and
	// the upper tier's front between two tiers.
	function bowlProfile3 (A) {
		const rows = [];
		let d = 0, h = 3, band = null, upper = null;
		A.tiers.forEach(([ n, rd, rh ], ti) => {
			if (ti > 0) { band = { d, h0: h, h1: h + 17 }; d -= 10; h += 22; upper = { d, h }; }
			for (let i = 0; i < n; i++) { rows.push({ d, h, rd, rh, tier: ti, last: i === n - 1 }); d += rd; h += rh; }
		});
		return { rows, band, upper, back: d, top: h };
	}
	const gfx3 = () => GFX3[gfxLevel] || GFX3.high;
	// A wet pitch: no longer a broad specular band from the two key lights (a flat pale wash over the near
	// side), but each floodlight's own reflection, seen where the surface mirrors it toward the camera:
	// tight and bright where water lies (low-frequency puddle noise), broken into glints by the blades
	// everywhere else (a per-blade normal jitter), and stronger at grazing angles (Fresnel).
	let WET_LAMPS3 = null;   // made once three.js is here
	const wetLampCol3 = [ 1, 0.94, 0.82 ];   // the colour the wet grass mirrors: the ground's lamps
	const wetLamps3 = () => WET_LAMPS3 || (WET_LAMPS3 = Array.from({ length: 8 }, () => new THREE.Vector3(0, -1e4, 0)));
	function wetGround3D (mat, nLamps = 8) {
		mat.onBeforeCompile = sh => {
			sh.uniforms.ffLamps = { value: wetLamps3() }; sh.uniforms.ffWet = { value: Math.min(1.5, cond.wet) }; sh.uniforms.ffLampCol = { value: wetLampCol3 };
			sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", `#include <common>
					varying vec3 vWp; uniform vec3 ffLamps[8]; uniform float ffWet; uniform vec3 ffLampCol;
					float ffH (vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
					float ffNz (vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ffH(i), ffH(i + vec2(1.0, 0.0)), f.x), mix(ffH(i + vec2(0.0, 1.0)), ffH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
				.replace("#include <map_fragment>", `#include <map_fragment>
					{
						vec2 q = vWp.xz;
						float pud = smoothstep(0.6, 0.85, ffNz(q / 150.0) * 0.6 + ffNz(q / 41.0) * 0.4);
						// the surface's tilt: smooth undulation (no per-pixel sparkle), finer ripples only close in
						float dist = length(cameraPosition - vWp), fine = 1.0 - smoothstep(250.0, 900.0, dist);
						vec2 tilt = vec2(ffNz(q / 9.0) - 0.5, ffNz(q / 9.0 + 17.0) - 0.5) + fine * 0.6 * vec2(ffNz(q / 2.6 + 5.0) - 0.5, ffNz(q / 2.6 + 41.0) - 0.5);
						float rough = mix(0.7, 0.16, pud);
						vec3 n = normalize(vec3(tilt.x * rough, 1.0, tilt.y * rough));
						vec3 V = normalize(cameraPosition - vWp);
						float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
						float shin = mix(60.0, 500.0, pud), norm = (shin + 8.0) / 25.0;
						float sp = 0.0;
						for (int i = 0; i < 8; i += ${8 / nLamps}) { vec3 L = normalize(ffLamps[i] - vWp); sp += ${8 / nLamps}.0 * pow(max(dot(n, normalize(L + V)), 0.0), shin); }
						float blade = 0.55 + 0.45 * ffNz(q / 1.7);   // the blades break up the mirror, softly
						diffuseColor.rgb = diffuseColor.rgb * (1.0 - 0.1 * pud * ffWet) + ffLampCol * 0.35 * (1.0 - exp(-sp * norm * fres * blade * ffWet * 0.08));   // soft roll-off, never a white patch
					}`);
		};
		mat.customProgramCacheKey = () => "ff-wet" + nLamps;
	}
	// The turf picture the grass shader reads (made once, 256 x 256, tiling): red, short blades of grass
	// lying roughly one way (pale and dark, centred on mid grey); green, fine clumps; blue, broader clumps;
	// alpha, how tall the grass stands at each point (thin tufts, each its own height), for the blades by the lens.
	// Plain data (no colour space), mipmapped, so each size fades to mid grey once it is under a pixel.
	function turfTex3D () {
		if (G3.turfTex) { return G3.turfTex; }
		const N = 256, rnd = (() => { let t = 90210; return () => (t = (t * 48271) % 2147483647) / 2147483647; })();
		const noise = cells => {   // smooth value noise that tiles
			const g = Array.from({ length: cells * cells }, rnd), out = new Float32Array(N * N), at = (i, j) => g[(j % cells) * cells + (i % cells)];
			for (let y = 0; y < N; y++) {
				for (let x = 0; x < N; x++) {
					const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
					out[y * N + x] = (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
				}
			}
			return out;
		};
		const fine = noise(16), fine2 = noise(32), broad = noise(8), blade = new Float32Array(N * N);
		for (let k = 0; k < 9000; k++) {   // a blade: a short, thin stroke, a shade lighter or darker than the grass round it
			const a = -Math.PI / 2 + (rnd() - 0.5) * 0.9, len = 5 + rnd() * 11, v = rnd() - 0.5;
			let x = rnd() * N, y = rnd() * N;
			for (let t = 0; t < len; t++) { const i = ((Math.round(x) % N) + N) % N, j = ((Math.round(y) % N) + N) % N; blade[j * N + i] = v * (0.6 + 0.4 * t / len); x += Math.cos(a); y += Math.sin(a); }
		}
		const tall = new Float32Array(N * N);
		for (let k = 0; k < 5200; k++) {   // a tuft seen from above: a small dome three to five dots wide
			const x = rnd() * N, y = rnd() * N, w = 1.3 + rnd() * 1.3, h = 0.35 + 0.65 * rnd(), R = Math.ceil(w * 1.6);
			for (let b = -R; b <= R; b++) { for (let a = -R; a <= R; a++) { const i = ((Math.floor(x) + a) % N + N) % N, j = ((Math.floor(y) + b) % N + N) % N, v = h * Math.exp(-(a * a + b * b) / (w * w)); if (v > tall[j * N + i]) { tall[j * N + i] = v; } } }
		}
		const d = new Uint8Array(N * N * 4), c = v => Math.max(0, Math.min(255, Math.round(v * 255)));
		for (let p = 0; p < N * N; p++) { d[p * 4] = c(0.5 + blade[p]); d[p * 4 + 1] = c(fine[p] * 0.65 + fine2[p] * 0.35); d[p * 4 + 2] = c(broad[p]); d[p * 4 + 3] = c(tall[p]); }
		const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
		t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
		t.anisotropy = Math.min(8, G3.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
		return (G3.turfTex = t);
	}
	// The grass up close, on top of the painted pitch (and the wet sheen, if any): the mowing stripes catch
	// the light by the way the blades lie, so a band is light seen one way and dark seen the other, as on a
	// broadcast (all levels: a few instructions); and, Medium and High, a fine blade grain that fades out by
	// distance, so the camera at pitch level sees grass, not a blurred picture of it.
	function grassShader3D (mat, gs, detail) {
		const mow = gs && cond.surfaceKey !== "turf" && gs.mow !== "rings" ? gs.mow : "stripes";
		const kind = mow === "checks" ? 2 : mow === "diag" ? 3 : mow === "rings" ? 0 : 1;
		G3.mow = mow;
		const bands = Math.round(FW / (mow === "wide" ? 200 : 100)), prev = mat.onBeforeCompile, prevKey = prev ? mat.customProgramCacheKey() : "", night = cond.ko !== "day";
		mat.onBeforeCompile = (sh, r) => {
			if (prev) { prev(sh, r); }
			sh.uniforms.ffPitch = { value: new THREE.Vector4(FW, FH, FW / bands, FW / 14) }; sh.uniforms.ffTurf = { value: turfTex3D() };
			sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", `#include <common>
					varying vec3 vGp; uniform vec4 ffPitch; uniform sampler2D ffTurf;
					float ffGh (vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
					float ffGn (vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ffGh(i), ffGh(i + vec2(1.0, 0.0)), f.x), mix(ffGh(i + vec2(0.0, 1.0)), ffGh(i + vec2(1.0, 1.0)), f.x), f.y); }
					float ffSq (float p) { return clamp(sin(6.2832 * p) * 9.0, -1.0, 1.0); }`)
				.replace("#include <map_fragment>", `#include <map_fragment>
					{
						vec2 q = vGp.xz; vec3 V = cameraPosition - vGp; float dist = length(V); vec2 v2 = normalize(V.xz + vec2(1e-4));
						float inP = step(0.0, q.x) * step(q.x, ffPitch.x) * step(0.0, q.y) * step(q.y, ffPitch.y), sheen = 0.0;
						${night ? `// Under floodlights the light comes from all four corners at once, so the stripes read a little softer
						// than by day: their edges blend over a few units (half a metre, where the mower's passes overlap; over
						// a few metres they were a blur, not a mown pitch), and from low down (where a mown band seen end-on in the
						// distance opened into a hard wedge of light or dark) they fade toward one even green.
						${kind === 1 ? "sheen = -ffSq(q.x / ffPitch.z * 0.5) * v2.y;" : ""}
						${kind === 2 ? "float cp = 0.5 - 0.5 * ffSq(q.x / (ffPitch.x / 12.0) * 0.5) * ffSq(q.y / (ffPitch.y / 8.0) * 0.5); sheen = mix(v2.x, v2.y, cp);" : ""}
						${kind === 3 ? "vec2 dq = q - ffPitch.xy * 0.5; float u = (dq.x + dq.y) * 0.7071; sheen = ffSq(u / ffPitch.w * 0.5) * dot(v2, vec2(-0.7071, 0.7071));" : ""}
						sheen *= 0.75 * mix(0.25, 1.0, smoothstep(0.05, 0.4, V.y / max(dist, 1.0)));` : `
						${kind === 1 ? "sheen = -clamp(sin(3.14159 * q.x / ffPitch.z) * 16.0, -1.0, 1.0) * v2.y;" : ""}
						${kind === 2 ? "float cp = mod(floor(q.x / (ffPitch.x / 12.0)) + floor(q.y / (ffPitch.y / 8.0)), 2.0); sheen = cp > 0.5 ? v2.y : v2.x;" : ""}
						${kind === 3 ? "vec2 dq = q - ffPitch.xy * 0.5; float u = (dq.x + dq.y) * 0.7071; sheen = (1.0 - 2.0 * mod(floor(u / ffPitch.w), 2.0)) * dot(v2, vec2(-0.7071, 0.7071));" : ""}
						sheen *= mix(0.4, 1.0, smoothstep(0.05, 0.4, V.y / max(dist, 1.0)));   // from low down softer, as at night: seen end-on a band was a hard wedge across the picture`}
						diffuseColor.rgb *= 1.0 + 0.1 * sheen * inP;
						// What a season does to a pitch, seen from the gantry: big soft patches lighter and darker, and the
						// worn ground in both goalmouths, round the penalty spots and in the centre circle (yellowed in the
						// dry, mud in the wet), with ragged edges.
						{
							float b1 = ffGn(q * 0.012), b2 = ffGn(q * 0.031 + 7.0), rag = ffGn(q * 0.09 + 3.0);
							diffuseColor.rgb *= 1.0 + inP * (0.045 * (b1 - 0.5) + 0.03 * (b2 - 0.5));   // faint: stronger, the patches hid the mowing
							vec2 c = ffPitch.xy * 0.5; float gw = ffPitch.y * 0.14, gd = ffPitch.x * 0.05, ps = ffPitch.x * 0.105;
							float wear = 0.0;
							for (int e = 0; e < 2; e++) {
								float gx = e == 0 ? 0.0 : ffPitch.x, dir = e == 0 ? 1.0 : -1.0;
								vec2 m = vec2((q.x - (gx + dir * gd * 0.7)) / (gd * 1.25), (q.y - c.y) / gw);
								wear = max(wear, 1.0 - smoothstep(0.35, 1.0, length(m)));
								vec2 sp = vec2(q.x - (gx + dir * ps), q.y - c.y);
								wear = max(wear, 0.8 * (1.0 - smoothstep(6.0, 26.0, length(sp))));
							}
							wear = max(wear, 0.55 * (1.0 - smoothstep(10.0, 55.0, length(q - c))));
							wear *= smoothstep(0.25, 0.75, rag + 0.25 * wear) * inP;
							vec3 worn = ${cond.wet || cond.snow ? "vec3(0.36, 0.29, 0.19)" : "diffuseColor.rgb * vec3(1.18, 1.02, 0.58)"};
							diffuseColor.rgb = mix(diffuseColor.rgb, worn, wear * ${cond.wet ? "0.7" : "0.5"});
						}
						${cond.ko === "day" ? "" : `// Under the floodlights: an evenly lit pitch, only a little brighter where the banks of lamps aim
						// (four, over the quarters of the pitch), a cooler white, and the grass a touch dimmer towards the stands.
						{
							vec2 u = q / ffPitch.xy;
							float pool = 0.0;
							for (int k = 0; k < 4; k++) { vec2 a = vec2(k < 2 ? 0.27 : 0.73, (k == 0 || k == 2) ? 0.3 : 0.7); vec2 dd = (u - a) * vec2(1.0, 1.35); pool += exp(-dot(dd, dd) / 0.045); }
							float edge = smoothstep(0.0, 0.16, min(min(u.x, 1.0 - u.x), min(u.y, 1.0 - u.y)) + 0.04);
							diffuseColor.rgb *= (0.885 + 0.065 * min(pool, 1.4)) * mix(0.93, 1.0, edge);
							diffuseColor.rgb *= vec3(0.97, 1.0, 1.04);
						}`}
						// Turf, not felt. A real pitch is never one green: it is clumps of blades a little yellower or bluer,
						// lighter or darker, at every size from a boot's width to a few metres, and the paint is chalk on
						// grass, a touch off pure white. All read from one small tiling picture (turfTex3D), so the GPU's
						// own mip levels fade each size out once it is under a pixel: no shimmer, and a few lookups a pixel.
						{
							vec4 n1 = texture2D(ffTurf, q / 90.0 + 0.31);
							vec4 n2 = texture2D(ffTurf, mat2(0.8, -0.6, 0.6, 0.8) * q / 260.0);
							vec4 n3 = texture2D(ffTurf, mat2(0.6, 0.8, -0.8, 0.6) * q / 1300.0);
							float bri = 0.16 * (n1.g - 0.5) + 0.13 * (n2.b - 0.5) + 0.1 * (n2.g - 0.5);
							float hue = clamp(0.5 + 1.7 * (n3.b - 0.5) + 0.9 * (n2.b - 0.5), 0.0, 1.0);   // dry, yellower clumps against lush, bluer ones
							${cond.snow ? "float line = 0.0;" : `vec3 s0 = sampledDiffuseColor.rgb;
							float line = smoothstep(0.6, 0.85, min(s0.r, s0.b) / max(s0.g, 1e-3)) * smoothstep(0.3, 0.55, s0.g);`}
							vec3 tint = mix(vec3(0.94, 0.99, 1.04), vec3(1.08, 1.03, 0.8), hue);
							float L = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
							vec3 turf = mix(vec3(L), diffuseColor.rgb, ${detail && !cond.wet && !cond.snow ? "0.72) * vec3(1.42, 1.23, 1.0)" : "0.84) * vec3(1.04, 1.0, 0.9)"} * tint * (1.0 + bri);   // a little less vivid, a little warmer: grass, not a snooker table
							diffuseColor.rgb = mix(turf, diffuseColor.rgb * (0.93 + 0.1 * (n1.g - 0.5)), line);
							${detail ? `// close in, the blades themselves (two sizes, turned, so the tiles never line up); far off they
							// average out to nothing in the mip levels
							float bl = texture2D(ffTurf, q / 7.0).r * 0.6 + texture2D(ffTurf, mat2(0.94, 0.34, -0.34, 0.94) * q / 12.5 + 0.5).r * 0.4 - 0.5;
							diffuseColor.rgb *= (1.0 + 0.9 * bl) * mix(vec3(1.0), vec3(1.05, 1.03, 0.86), clamp(bl * 2.5, 0.0, 1.0) * (1.0 - line));
							// Within a few strides of the lens the grass stands up: look down through it in five thin slices,
							// tips first, and stop at the first tuft in the way. Low cameras see the sides of the blades, high ones
							// see into the sward; tips are pale, roots dark. It fades out before a tuft is a pixel wide.
							float nearB = 1.0 - smoothstep(45.0, 180.0, dist);
							if (nearB > 0.0) {
								vec2 lean = V.xz / max(V.y, 1.0); lean *= min(1.0, 2.6 / max(length(lean), 1e-3));
								float seen = 0.0, lit = 0.0, h = 1.0;
								vec2 g0 = mat2(0.5, 0.87, -0.87, 0.5) * q / 15.0;
								vec2 st = mat2(0.5, 0.87, -0.87, 0.5) * lean * 0.85 / 15.0;
								for (int k = 0; k < 5; k++) {
									h = 0.9 - float(k) * 0.19;
									vec4 b = texture2D(ffTurf, g0 + st * h);
									float in1 = smoothstep(h - 0.08, h + 0.08, b.a) * (1.0 - seen);
									lit += in1 * (0.45 + 0.75 * h + 1.1 * (b.r - 0.5)); seen += in1;
								}
								lit += (1.0 - seen) * 0.42;
								float bk = 0.85 * (lit - 0.78) * nearB;
								diffuseColor.rgb *= (1.0 + bk * mix(1.0, 0.45, line)) * mix(vec3(1.0), vec3(1.12, 1.05, 0.72), clamp(bk * 2.0, 0.0, 1.0) * (1.0 - line));
							}` : ""}
						}
					}`);
			// Dry grass has no shine of its own: seen toward a low sun the smooth sheet under it gave a pale, grey glare.
			if (!cond.wet && !cond.snow) { sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.35;"); }
		};
		mat.customProgramCacheKey = () => `${prevKey}|ff-grass5${kind}${detail ? "d" : ""}${cond.wet ? "w" : ""}${cond.snow ? "s" : ""}${cond.ko === "day" ? "" : "n"}`;
	}
	// An afternoon in the sun: the stands' shadow on the grass, painted into the pitch picture once (no cost
	// per frame). The sun comes over the near stand (as the players' shadows say); the sunlit part of the pitch
	// is the opening of the bowl (the roof's front edge, or the top of an open stand) carried down along the
	// sun's rays, and everything outside it is in shade. Not under cloud (rain, snow) and not at night.
	function standShadow (g, gs) {
		if (!g || cond.ko !== "day" || cond.wet || cond.snow || !gs) { return; }
		const A = arch3(gs), P = bowlProfile3(A), [ sx, sz ] = sunDir3D(), cot = rv2() ? 2.7 : 2.3;   // a low sun (about 23 degrees; v2 a winter 3pm, about 17, the stand's shade well out across the pitch)
		const r0 = bowlRing3(0, A.rc), rR = bowlRing3(P.back * A.roofIn, A.rc), rB = bowlRing3(P.back, A.rc);
		const c = document.createElement("canvas"); c.width = g.canvas.width; c.height = g.canvas.height;
		const s = c.getContext && c.getContext("2d");
		if (!s || !s.fill) { return; }
		const k = c.width / WW;
		s.scale(k, k);
		const v2 = rv2();
		s.fillStyle = v2 ? "rgb(8, 26, 52)" : "rgb(4, 14, 22)"; s.fillRect(0, 0, WW, WH);   // v2: the shade a cool blue-green, as on television
		s.globalCompositeOperation = "destination-out";
		try { s.filter = `blur(${Math.round(32 * k)}px)`; } catch (e) { /* a hard edge, then */ }   // a soft edge (a stand's roof line is far from the grass, so its shadow is a wide blur)
		s.beginPath();
		r0.forEach((p, i) => {
			const roofed = gs.roof && (A.ring || Math.abs(p.nz) > 0.92), q = roofed ? rR[i] : rB[i], h = roofed ? P.top + 36 : P.top + 12;
			const x = q.x + sx * h * cot + MX, y = q.z + sz * h * cot + MY;
			if (i) { s.lineTo(x, y); } else { s.moveTo(x, y); }
		});
		s.closePath(); s.fill();
		g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = v2 ? (cond.heat ? 0.29 : 0.24) : cond.heat ? 0.32 : 0.26;   /* (v2 was 0.4 and a lower sun: under a big roof half the pitch went so dark the men in it were hard to pick out) */ g.drawImage(c, 0, 0); g.restore();   // light enough that the players in it read clearly
	}
	// Render v2 (Medium and High): a lit pitch under a real sun or floodlight (with its shadows on the grass),
	// sky light from a small gradient environment, and a filmic tone curve. Low keeps the painted, unlit
	// look. Test hook: window.__ffV1 = true draws the old look for comparisons.
	const rv2 = () => !window.__ffV1 && !!(gfx3() || {}).shadowMap;
	// Whether this GPU takes a pitch picture at twice the size (it is about 2700 by 1900 then).
	const pitchTexBig3 = () => { try { return G3.renderer.capabilities.maxTextureSize >= 4096; } catch (e) { return false; } };
	function envMap3D (day) {
		const R = G3.renderer;
		if (!R || !THREE.PMREMGenerator) { return null; }
		G3.envMaps = G3.envMaps || {};
		const key = day ? "day" : "night";
		if (G3.envMaps[key]) { return G3.envMaps[key]; }
		const sc = new THREE.Scene(), top = new THREE.Color(day ? 0x6f9fd8 : 0x0b1420), hor = new THREE.Color(day ? 0xd9e4ec : 0x2a3846), gnd = new THREE.Color(day ? 0x3c5a34 : 0x0a120c);
		const g = new THREE.SphereGeometry(100, 32, 16), cols = [], P = g.attributes.position;
		for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 100, c = y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.6)) : hor.clone().lerp(gnd, Math.min(1, -y * 4)); cols.push(c.r, c.g, c.b); }
		g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
		sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
		if (day) { const sun = new THREE.Mesh(new THREE.SphereGeometry(8, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.4, 7.2) })); sun.position.set(-60, 45, 50); sc.add(sun); }
		const pm = new THREE.PMREMGenerator(R), tex = pm.fromScene(sc, 0.02).texture;
		pm.dispose(); g.dispose();
		return (G3.envMaps[key] = tex);
	}
	// Paint the big screen when what it shows changes: the two sides, the score and the minute, or GOAL!.
	function screen3D () {
		const S = G3.screen, g = S && S.cv.getContext && S.cv.getContext("2d");
		if (!g) { return; }
		const vc = typeof varChecking === "function" && varChecking(), goal = !vc && state === "goal" && Math.floor(performance.now() / 400) % 2 === 0, k = `${score[0]}-${score[1]}|${minuteNow()}|${goal}|${vc}|${KITS[0].outfield}${KITS[1].outfield}`;
		if (S.key === k) { return; }
		S.key = k;
		g.fillStyle = "#06090c"; g.fillRect(0, 0, 512, 160);
		if (vc) {
			g.fillStyle = "#1b2d6b"; g.fillRect(0, 0, 512, 160);
			g.fillStyle = "#ffffff"; g.font = "900 78px 'Big Shoulders Display', Impact, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("VAR CHECK", 256, 66);
			g.font = "700 28px 'Big Shoulders Display', Impact, sans-serif"; g.fillStyle = "#b9c6ee"; g.fillText(varCheck.kind === "offside" ? "POSSIBLE OFFSIDE" : "CHECKING THE BUILD-UP", 256, 128);
		} else if (goal) {
			g.fillStyle = KITS[lastScorer === 1 ? 1 : 0].outfield; g.fillRect(0, 0, 512, 160);
			g.fillStyle = lum(KITS[lastScorer === 1 ? 1 : 0].outfield) > 0.5 ? "#0b0d10" : "#ffffff"; g.font = "900 104px 'Big Shoulders Display', Impact, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("GOAL!", 256, 86);
		} else {
			const name = t => String((t === 0 ? YOU.short : opp && opp.short) || (t === 0 ? "YOU" : "OPP")).toUpperCase().slice(0, 4);
			g.textBaseline = "middle"; g.font = "800 50px 'Big Shoulders Display', Impact, sans-serif";
			for (const t of [ 0, 1 ]) { const x = t ? 336 : 16; g.fillStyle = KITS[t].outfield; g.fillRect(x, 26, 14, 58); g.fillStyle = "#eef2ee"; g.textAlign = "left"; g.fillText(name(t), x + 24, 56); }
			g.textAlign = "center"; g.fillStyle = "#f2b52e"; g.font = "900 64px 'Big Shoulders Display', Impact, sans-serif"; g.fillText(`${score[0]} - ${score[1]}`, 256, 58);
			g.fillStyle = "#9fb0a6"; g.font = "700 32px 'Big Shoulders Display', Impact, sans-serif"; g.fillText(`${minuteNow()}'`, 256, 124);
		}
		S.tex.needsUpdate = true;
	}
	// Match-day kit round the pitch: free models from Polyfork (https://polyfork.dev, CC BY 4.0, credits in
	// assets/polyfork/README.md). Fetched once, the first time a ground is built (never on Light), read here
	// (a few meshes each, colours on the vertices, no textures, sizes in metres) and merged at true size into
	// two meshes: the near side's (by the dugouts, hidden with them) and the rest.
	// The VAR review monitor is our own, modelled with Sculta (assets/sculta, source script beside it).
	const PROPS3 = { lib: null, busy: false, files: { crate: "polyfork/water-bottle-crate-78c8db", bag: "polyfork/kit-bag-7d617f", stretcher: "polyfork/touchline-stretcher-f08e97", trolley: "polyfork/goal-net-trolley-f5bd28", cart: "polyfork/ball-cart-8274fd", bin: "polyfork/ball-bin-3198fe", var: "sculta/var-review-monitor", gantry: "sculta/tv-gantry", subboard: "sculta/sub-board", warmcones: "sculta/warmup-cones", warmkit: "sculta/warmup-corner", camtower: "sculta/camera-tower", micdish: "sculta/mic-dish", truss: "sculta/roof-truss", dugseats: "sculta/dugout-seats", dugkit: "sculta/dugout-kit", clocktower: "sculta/clock-tower", scoreboard: "sculta/scoreboard-legs", totem: "sculta/totem-clock", pylon: "sculta/pylon-lattice", pylonhead: "sculta/pylon-head", terrace: "sculta/town-terrace", flats: "sculta/town-flats", shops: "sculta/town-shops", church: "sculta/town-church", trees: "sculta/town-trees", carpark: "sculta/town-carpark", railtrack: "sculta/railcam-track", raildolly: "sculta/railcam-dolly", tunnel: "sculta/players-tunnel", adframe: "sculta/ad-board-frame", ballstool: "sculta/ballkid-stool", cornerflag: "sculta/corner-flag", roofgable: "sculta/roof-gable-crest", roofarch: "sculta/roof-arch-rib", pressbox: "sculta/stand-pressbox" } };
	// A .glb file as flat triangle lists { pos, nor, col }: centred on its footprint, standing on y = 0, in metres.
	function glb3 (buf) {
		const dv = new DataView(buf);
		if (dv.getUint32(0, true) !== 0x46546C67) { throw new Error("not a .glb"); }
		let json = null, bin = null;
		for (let o = 12; o + 8 <= buf.byteLength;) {
			const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
			if (type === 0x4E4F534A) { json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, len))); }
			else if (type === 0x004E4942) { bin = new DataView(buf, o + 8, len); }
			o += 8 + len;
		}
		const GET = { 5120: [ "getInt8", 1, 127 ], 5121: [ "getUint8", 1, 255 ], 5122: [ "getInt16", 2, 32767 ], 5123: [ "getUint16", 2, 65535 ], 5125: [ "getUint32", 4, 1 ], 5126: [ "getFloat32", 4, 1 ] };
		const read = i => {
			const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], [ fn, es, div ] = GET[a.componentType];
			const stride = v.byteStride || n * es, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(a.count * n), k = a.normalized ? div : 1;
			for (let e = 0; e < a.count; e++) { for (let c = 0; c < n; c++) { out[e * n + c] = bin[fn](base + e * stride + c * es, true) / k; } }
			return { d: out, n };
		};
		const pos = [], nor = [], col = [], V = new THREE.Vector3(), N3 = new THREE.Matrix3();
		const walk = (ni, parent) => {
			const nd = json.nodes[ni], M = new THREE.Matrix4();
			if (nd.matrix) { M.fromArray(nd.matrix); }
			else { M.compose(new THREE.Vector3().fromArray(nd.translation || [ 0, 0, 0 ]), new THREE.Quaternion().fromArray(nd.rotation || [ 0, 0, 0, 1 ]), new THREE.Vector3().fromArray(nd.scale || [ 1, 1, 1 ])); }
			M.premultiply(parent);
			if (nd.mesh !== undefined) {
				N3.getNormalMatrix(M);
				const flip = M.determinant() < 0;   // a mirrored part: turn its triangles back the right way out
				for (const p of json.meshes[nd.mesh].primitives) {
					const mt = json.materials && json.materials[p.material], f = (mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [ 1, 1, 1, 1 ];
					if ((p.mode !== undefined && p.mode !== 4) || (mt && mt.alphaMode === "BLEND")) { continue; }
					const P = read(p.attributes.POSITION).d, Nn = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL).d : null, C = p.attributes.COLOR_0 !== undefined ? read(p.attributes.COLOR_0) : null;
					const idx = p.indices !== undefined ? read(p.indices).d : Array.from({ length: P.length / 3 }, (_, i) => i);
					for (let t = 0; t + 2 < idx.length; t += 3) {
						const tri = flip ? [ idx[t], idx[t + 2], idx[t + 1] ] : [ idx[t], idx[t + 1], idx[t + 2] ], w = [];
						for (const e of tri) { V.fromArray(P, e * 3).applyMatrix4(M); w.push(V.x, V.y, V.z); }
						pos.push(...w);
						if (Nn) { for (const e of tri) { V.fromArray(Nn, e * 3).applyMatrix3(N3).normalize(); nor.push(V.x, V.y, V.z); } }
						else {
							const ux = w[3] - w[0], uy = w[4] - w[1], uz = w[5] - w[2], vx = w[6] - w[0], vy = w[7] - w[1], vz = w[8] - w[2];
							V.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize(); nor.push(V.x, V.y, V.z, V.x, V.y, V.z, V.x, V.y, V.z);
						}
						for (const e of tri) { for (let c = 0; c < 3; c++) { col.push((C ? C.d[e * C.n + c] : 1) * f[c]); } }
					}
				}
			}
			for (const c of nd.children || []) { walk(c, M); }
		};
		const scene = json.scenes ? json.scenes[json.scene || 0].nodes : json.nodes.map((_, i) => i);
		for (const ni of scene) { walk(ni, new THREE.Matrix4()); }
		const lo = [ Infinity, Infinity, Infinity ], hi = [ -Infinity, -Infinity, -Infinity ];
		for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
		const sh = [ (lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2 ];
		for (let i = 0; i < pos.length; i++) { pos[i] -= sh[i % 3]; }
		return { pos, nor, col };
	}
	function loadProps3D () {
		if (PROPS3.lib || PROPS3.busy || typeof fetch !== "function") { return; }
		PROPS3.busy = true;   // one try a page: a file that will not load is not fetched again every match
		const names = Object.keys(PROPS3.files);
		Promise.all(names.map(n => fetch(`assets/${PROPS3.files[n]}.glb`).then(r => { if (!r.ok) { throw new Error(`${n}: ${r.status}`); } return r.arrayBuffer(); }).then(glb3)))
			.then(parts => {
				const lib = {};
				names.forEach((n, i) => { lib[n] = parts[i]; });
				PROPS3.lib = lib;
				if (G3.stadium) { propsInto3D(G3.stadium); }
			})
			.catch(e => { console.warn("Pitch-side props not loaded:", e && e.message); });
	}
	// How far out (in pitch lengths and widths from the centre spot) the town is built from the kit, not boxes.
	const TOWN_KIT3 = 1.3;
	// The town kit, into the streets the cameras see: one instanced mesh a building type for its tinted walls, one
	// for the rest (roofs, chimneys, awnings, trees, cars, in their own colours) and one for the windows, lit at night
	// in some houses and not others. The models mark the walls pure white and the windows pure black.
	function townInto3D (st, lib) {
		const T = st.userData.townAt;
		if (!T || !T.list.length) { return; }
		const byType = {};
		for (const e of T.list) { (byType[e[0]] = byType[e[0]] || []).push(e); }
		const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
		let built = 0;
		for (const n of Object.keys(byType)) {
			const p = lib[n], list = byType[n];
			if (!p) { continue; }
			const g = { w: { pos: [], nor: [] }, f: { pos: [], nor: [], col: [] }, k: { pos: [], nor: [] } };
			for (let i = 0; i < p.pos.length; i += 9) {   // a triangle at a time, by its colour
				const c = p.col.slice(i, i + 9), w = c.every(v => v > 0.99), k = c.every(v => v < 0.01), d = g[w ? "w" : k ? "k" : "f"];
				d.pos.push(...p.pos.slice(i, i + 9)); d.nor.push(...p.nor.slice(i, i + 9));
				if (d.col) { d.col.push(...c); }
			}
			const sc = T.scale * (n === "trees" ? 2 : 1);
			for (const part of [ "w", "f", "k" ]) {
				const d = g[part];
				if (!d.pos.length) { continue; }
				const geo = new THREE.BufferGeometry();
				geo.setAttribute("position", new THREE.Float32BufferAttribute(d.pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(d.nor, 3));
				if (d.col) { geo.setAttribute("color", new THREE.Float32BufferAttribute(d.col, 3)); }
				const lit = part === "k" && T.night;
				const mat = lit ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }) : new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: !!d.col });
				const im = new THREE.InstancedMesh(geo, mat, list.length);
				list.forEach(([ , x, z, ry, wc, rnd ], i) => {
					M.compose(V.set(x, 0, z), Q.setFromAxisAngle(Y, ry), S.set(sc, sc, sc)); im.setMatrixAt(i, M);
					const col = part === "w" ? T.walls[wc] : part === "f" ? [ 1, 1, 1 ].map(v => v * T.dim * (0.88 + rnd * 0.24))
						: lit ? (rnd < 0.55 ? [ 1.1, 0.84, 0.52 ] : [ 0.05, 0.05, 0.06 ]) : [ 0.09, 0.11, 0.14 ].map(v => v * T.dim);
					im.setColorAt(i, C.setRGB(col[0], col[1], col[2]));
				});
				im.userData.ownGeo = true; im.userData.ownMat = true; im.frustumCulled = false;
				st.add(im); built++;
			}
		}
		if (built) { for (const m of T.standIn) { m.visible = false; } }
	}
	// The kit, into a ground built with a list of where it goes (once, and only into the ground still standing).
	function propsInto3D (st) {
		const at = st.userData.propsAt, lib = PROPS3.lib;
		if (!at || !lib || st.userData.propsIn || st !== G3.stadium) { return; }
		st.userData.propsIn = true;
		const K = 55 * Z3 / 2.44, material = new THREE.MeshLambertMaterial({ vertexColors: true });   // pitch units a metre: the crossbar is 2.44 m
		let first = true;
		for (const side of [ "near", "far" ]) {
			const A = acc3();
			for (const [ n, x, z, ry, y = 0, sx = 1, tilt = 0, sy = 1 ] of at[side]) {   // (y: off the ground; sx: stretched along its length; tilt: its length tipped up or down, for the roof trusses; sy: stretched upwards, for the pylons)
				if (n === "raildolly") { continue; }   // the rail camera moves: its own mesh, below
				const p = lib[n], c = Math.cos(ry), s = Math.sin(ry), tc = Math.cos(tilt), ts = Math.sin(tilt);
				for (let i = 0; i < p.pos.length; i += 3) {
					const qx = p.pos[i] * K * sx, qy = p.pos[i + 1] * K * sy, px = qx * tc - qy * ts, py = qx * ts + qy * tc, pz = p.pos[i + 2] * K;
					const mx = p.nor[i] * tc - p.nor[i + 1] * ts, my = p.nor[i] * ts + p.nor[i + 1] * tc, nz = p.nor[i + 2];
					A.pos.push(x + px * c + pz * s, y + py, z - px * s + pz * c);
					A.nor.push(mx * c + nz * s, my, -mx * s + nz * c);
					A.col.push(p.col[i], p.col[i + 1], p.col[i + 2]);
				}
			}
			const m = meshAcc3(A, material);
			if (!m) { continue; }
			m.userData.ownMat = first; first = false; m.userData.props = side;
			st.add(m);
			if (side === "near") { G3.nearRoof.push(m); m.visible = G3.showNear !== false; }
		}
		// The rail camera's cart, its own small mesh so it can run along its track after the play (railcam3D).
		const rc = at.far.find(e => e[0] === "raildolly"), d = lib.raildolly;
		if (rc && d) {
			const A = acc3();
			for (let i = 0; i < d.pos.length; i += 3) { A.pos.push(d.pos[i] * K, d.pos[i + 1] * K, d.pos[i + 2] * K); A.nor.push(d.nor[i], d.nor[i + 1], d.nor[i + 2]); A.col.push(d.col[i], d.col[i + 1], d.col[i + 2]); }
			const m = meshAcc3(A, material);
			if (m) {
				if (first) { m.userData.ownMat = true; first = false; }
				m.position.set(rc[1], 0, rc[2]); st.add(m);
				G3.railcam = { mesh: m, x0: rc[1], half: rc[3] * K - 0.6 * K, x: rc[1] };
			}
		}
		// The landmark's screen, where it has one: the big screen's picture (screen3D paints it), unlit so it glows.
		const lmk = at.far.find(e => e[0] === "scoreboard" || e[0] === "totem");
		if (lmk && G3.screen) {
			const [ h, f, w ] = lmk[0] === "scoreboard" ? [ 19, 0.29, 13.6 ] : [ 21, 0.92, 5.8 ];   // (assets/sculta: the screen's centre up, its face forward, its width, in metres)
			const face = new THREE.Mesh(new THREE.PlaneGeometry(w * K, w * K * 160 / 512), new THREE.MeshBasicMaterial({ map: G3.screen.tex, toneMapped: false }));
			face.position.set(lmk[1] + f * K * Math.sin(lmk[3]), h * K, lmk[2] + f * K * Math.cos(lmk[3])); face.rotation.y = lmk[3];
			face.userData.ownGeo = true; face.userData.matOnly = true;
			st.add(face);
		}
		// The review monitor's screen, lit while the video referee checks a goal (varScreen3D): a canvas over the
		// model's screen (assets/sculta/var-review-monitor: 0.62 m by 0.38 m, 1.52 m up), hidden with the near side.
		const vm = at.near.find(e => e[0] === "var");
		if (vm) {
			const cv = document.createElement("canvas"); cv.width = 128; cv.height = 80;
			const mat = new THREE.MeshBasicMaterial({ map: canvasTex3D(cv), toneMapped: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(0.6 * K, 0.36 * K), mat);
			q.position.set(vm[1] + 0.006 * K * Math.sin(vm[3]), 1.52 * K, vm[2] + 0.006 * K * Math.cos(vm[3])); q.rotation.y = vm[3];
			q.userData.ownGeo = true; q.userData.ownMat = true; mat.visible = false;
			st.add(q); G3.nearRoof.push(q);
			G3.varScreen = { mesh: q, cv, n: 0 };
		}
		// The fourth official's substitution board: its own mesh, carried by him (fourth3D), with the two numbers lit
		// on both faces (a canvas, unlit, so they glow): the number off in red, the number on in green.
		const sb = lib.subboard;
		if (sb) {
			const A = acc3();
			for (let i = 0; i < sb.pos.length; i += 3) { A.pos.push(sb.pos[i] * K, sb.pos[i + 1] * K, sb.pos[i + 2] * K); A.nor.push(sb.nor[i], sb.nor[i + 1], sb.nor[i + 2]); A.col.push(sb.col[i], sb.col[i + 1], sb.col[i + 2]); }
			const m = meshAcc3(A, material);
			if (m) {
				if (first) { m.userData.ownMat = true; first = false; }
				const cv = document.createElement("canvas"); cv.width = 288; cv.height = 100;
				const tex = canvasTex3D(cv), lit = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), plane = new THREE.PlaneGeometry(0.81 * K, 0.28 * K);
				for (const f of [ 1, -1 ]) {   // the windows' faces (assets/sculta/sub-board.sculta: 0.81 m by 0.28 m round a centre 0.40 m up)
					const q = new THREE.Mesh(plane, lit);
					q.position.set(0, 0.4 * K, f * 0.04 * K); q.rotation.y = f > 0 ? 0 : Math.PI;
					m.add(q);
				}
				m.userData.subBoard = { lit, plane };
				m.visible = false; st.add(m);
				G3.subBoard = { mesh: m, cv, tex, key: "" };
			}
		}
		townInto3D(st, lib);
		if (first) { material.dispose(); }
	}
	// Each frame: the review monitor glows while a VAR check is on, a scan line running down "VAR CHECK".
	function varScreen3D () {
		const V = G3.varScreen;
		if (!V || V.mesh.parent !== G3.stadium) { return; }
		const on = typeof varChecking === "function" && varChecking();
		V.mesh.material.visible = on;
		if (!on || (V.n++ % 3)) { return; }
		const g = V.cv.getContext && V.cv.getContext("2d");
		if (!g) { return; }
		const w = V.cv.width, h = V.cv.height, y = (performance.now() / 12) % (h + 20) - 10;
		g.fillStyle = "#1c3fa8"; g.fillRect(0, 0, w, h);
		g.fillStyle = "rgba(255, 255, 255, 0.22)"; g.fillRect(0, y, w, 6);
		g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
		g.font = "800 34px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.fillText("VAR", w / 2, h * 0.38);
		g.font = "700 16px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; g.fillText("CHECK", w / 2, h * 0.74);
		V.mesh.material.map.needsUpdate = true;
	}
	// Each frame: the rail camera rolls along its track to stay level with the ball, eased, at a cart's top speed.
	function railcam3D (bx, dt) {
		const R = G3.railcam;
		if (!R || R.mesh.parent !== G3.stadium) { return; }
		const K = 55 * Z3 / 2.44, want = clamp(bx, R.x0 - R.half, R.x0 + R.half), top = 3.2 * K / 60 * dt;
		R.x += clamp((want - R.x) * 0.035 * dt, -top, top);
		R.mesh.position.x = R.x;
	}
	function buildStadium3D () {
		const t0 = performance.now();
		const gs = gstyle || { mow: "stripes", roof: true, lights: "roof", fill: 0.8, seat: "#3b4a58", concrete: "#1b2520", steps: "#262f21", arch: "azteca" };
		const key = `${WW}x${WH}|${cond.label}|${cond.ko}|${cond.surfaceKey}|${gs.mow}${gs.roof}${gs.lights}${gs.fill}${gs.arch}${gs.size}${gs.mountains}|${gs.nat}${gs.seats}${gs.flags}${gs.bunting}${gs.concrete}${gs.landmark}|${KITS[0].outfield}${KITS[1].outfield}${homeSide}|${gfxLevel}|${typeof crowdBuildKey === "function" ? crowdBuildKey() : ""}`;
		if (G3.stadium && G3.stadiumKey === key && G3.standsRef === stands) { return; }
		if (G3.stadium) {
			G3.nearStand = null;
			G3.scene.remove(G3.stadium);
			G3.stadium.traverse(o => {
				if (o.geometry && o.userData.ownGeo) { o.geometry.dispose(); if (o.isInstancedMesh) { o.dispose(); } }
				if (o.material && o.userData.matOnly) { o.material.dispose(); }   // its own material over a shared texture
				if (o.isInstancedMesh && o.userData.matOnly) { o.dispose(); }
				if (o.material && o.userData.ownMat) { if (o.material.map) { o.material.map.dispose(); } if (o.material.emissiveMap) { o.material.emissiveMap.dispose(); } o.material.dispose(); }
				if (o.userData.subBoard) { o.userData.subBoard.lit.map.dispose(); o.userData.subBoard.lit.dispose(); o.userData.subBoard.plane.dispose(); }
			});
			G3.subBoard = null; G3.varScreen = null;
		}
		G3.stadiumKey = key; G3.standsRef = stands;
		queueMicrotask(() => { G3.buildMs = Math.round(performance.now() - t0); });
		F_SIDE3 = 24 + ((gs.gap && gs.gap[0]) || 0); F_END3 = NET + 28 + ((gs.gap && gs.gap[1]) || 0);
		const st = new THREE.Group(), Q = gfx3();
		G3.nearRoof = [];   // the near side of the ground: hidden while the camera sits in it
		const own = (o, mat = false) => { o.userData.ownGeo = true; o.userData.ownMat = mat; return o; };
		const ownMat = o => { o.userData.ownMat = true; return o; };
		// 1. The pitch: painted flat (no stands), laid on the ground. Unlit, so it reads exactly like the
		// 2D painting; in the rain the floodlights glance off it (a specular sheen).
		// Medium and High paint it at twice the size: at one pixel a unit, a touchline near the camera was a soft
		// smear four screen pixels wide; at two the paint has an edge.
		const pk = Q.grass && pitchTexBig3() ? 2 : 1;
		const pc = document.createElement("canvas"); pc.width = Math.ceil(WW * pk); pc.height = Math.ceil(WH * pk);
		const pg = pc.getContext && pc.getContext("2d");
		if (pg) {
			const keep = ctx, keepStands = stands;
			ctx = pg; stands = null;
			if (pk > 1 && pg.scale) { pg.scale(pk, pk); }
			try { drawPitch(true); } finally { ctx = keep; stands = keepStands; }
			G3.pitchTexK = pk;
			standShadow(pg, gs);
			const tex = canvasTex3D(pc);
			const v2 = rv2(), mat = v2 ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, envMapIntensity: 0.35, color: new THREE.Color(0.44, 0.58, 0.4) }) : new THREE.MeshBasicMaterial({ map: tex });   // (the painted colours are already lit: the lights bring them back up, with shadow and falloff)
			if (cond.wet > 0) { wetGround3D(mat, Q.wetLamps || 8); }
			grassShader3D(mat, gs, !!Q.grass);
			const ground = own(new THREE.Mesh(new THREE.PlaneGeometry(WW, WH), mat), true);
			ground.rotation.x = -Math.PI / 2;
			ground.position.set(WW / 2 - MX, 0, WH / 2 - MY);
			ground.receiveShadow = v2;   // Render v2: the players' shadows fall on the grass itself
			st.add(ground);
			G3.ground = ground;
		}
		// The land round the stadium, seen past the far stand from the gantry: by night near black; by day
		// muted grass and fields that fade into the haze toward the horizon (the fog does the fading), and the
		// clear colour behind everything is the haze too, so there is never a black void under a day sky.
		const dayLand = cond.ko === "day";
		const landCol = !dayLand ? (cond.surfaceKey === "turf" ? "#13311f" : "#0f2416") : cond.snow ? "#c3c9cc" : cond.wet ? "#3f5843" : cond.heat ? "#6f6c4e" : "#4a6542";
		if (G3.renderer) { G3.renderer.setClearColor(cond.fog ? (dayLand ? 0xb4babe : 0x343c43) : dayLand ? (cond.snow ? 0xc4cbd0 : cond.wet ? 0x8d979e : cond.heat ? 0xd9ccb0 : 0xa9bfd0) : 0x070c12, 1); }
		// By night as by day it runs out past where the fog has closed in: a smaller sheet ended in plain view,
		// a lighter slab with an edge round the stadium in the kick-off and half-time sweeps.
		const apron = new THREE.Mesh(new THREE.PlaneGeometry(WW * 14, WH * 14), mat3D(landCol, false));
		apron.rotation.x = -Math.PI / 2; apron.position.set(FW / 2, -0.6, FH / 2);
		st.add(own(apron));
		// An athletics track between the pitch and the stands (Italy's ovals): the red running lanes with
		// white lines, laid just under the pitch so only the ring outside it shows.
		if (gs.track) {
			const rr = (w, h, r) => { const s = new THREE.Shape(), x0 = FW / 2 - w / 2, z0 = FH / 2 - h / 2; s.moveTo(x0 + r, z0); s.lineTo(x0 + w - r, z0); s.absarc(x0 + w - r, z0 + r, r, -Math.PI / 2, 0); s.lineTo(x0 + w, z0 + h - r); s.absarc(x0 + w - r, z0 + h - r, r, 0, Math.PI / 2); s.lineTo(x0 + r, z0 + h); s.absarc(x0 + r, z0 + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x0, z0 + r); s.absarc(x0 + r, z0 + r, r, Math.PI, Math.PI * 1.5); return s; };
			const W0 = FW + 2 * (F_END3 - 6), H0 = FH + 2 * (F_SIDE3 - 6), R0 = H0 / 2 - 4;
			const lay = (shape, col, y) => { const g = new THREE.ShapeGeometry(shape, 24); g.rotateX(Math.PI / 2); const mt = mat3D(col, false); mt.side = THREE.DoubleSide; const m = own(new THREE.Mesh(g, mt), true); m.position.y = y; st.add(m); };
			// a ring from just outside the advertising boards out to the stands, built point by point between two
			// rounded rectangles (the inner one nearly square, round the boards) and the lane lines the same way
			// a point a fraction t round a rounded rectangle (w by h, corner radius r), starting at the middle of one end
			const IW = FW + 2 * (NET + 24), IH = FH + 2 * 20, N = 240;
			const se = (t, w, h, r) => {
				const sx = w / 2 - r, sz = h / 2 - r, arc = Math.PI * r / 2, L = 4 * (sx + sz) + 4 * arc, segs = [ sz, arc, 2 * sx, arc, 2 * sz, arc, 2 * sx, arc, sz ];
				let d = ((t % 1) + 1) % 1 * L, k = 0;
				while (k < segs.length - 1 && d > segs[k]) { d -= segs[k]; k++; }
				const u = segs[k] ? d / segs[k] : 0, cx = FW / 2, cz = FH / 2, ca = (ox, oz, a0) => { const a = a0 + u * Math.PI / 2; return [ cx + ox + r * Math.cos(a), cz + oz + r * Math.sin(a) ]; };
				switch (k) {
					case 0: return [ cx + w / 2, cz + u * sz ];
					case 1: return ca(sx, sz, 0);
					case 2: return [ cx + sx - u * 2 * sx, cz + h / 2 ];
					case 3: return ca(-sx, sz, Math.PI / 2);
					case 4: return [ cx - w / 2, cz + sz - u * 2 * sz ];
					case 5: return ca(-sx, -sz, Math.PI);
					case 6: return [ cx - sx + u * 2 * sx, cz - h / 2 ];
					case 7: return ca(sx, -sz, Math.PI * 1.5);
					default: return [ cx + w / 2, cz - sz + u * sz ];
				}
			};
			const band = (w0, h0, e0, w1, h1, e1, col, y) => {
				const pos = [], idx = [];
				for (let k = 0; k < N; k++) { const a = k / N, p = se(a, w0, h0, e0), q = se(a, w1, h1, e1); pos.push(p[0], y, p[1], q[0], y, q[1]); const i = k * 2, j = ((k + 1) % N) * 2; idx.push(i, j, i + 1, i + 1, j, j + 1); }
				const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
				const mt = mat3D(col, false); mt.side = THREE.DoubleSide; const m = own(new THREE.Mesh(g, mt), true); st.add(m);
			};
			band(IW, IH, 2, W0, H0, Math.min(R0, W0 / 2 - 1), "#a8432d", 0.06);
			for (let k = 1; k <= 3; k++) { const t = k / 4, w = IW + (W0 - IW) * t, h = IH + (H0 - IH) * t, r = 2 + (Math.min(R0, W0 / 2 - 1) - 2) * t; band(w, h, r, w + 1.6, h + 1.6, r + 0.8, "#e9e4dc", 0.1); }
		}
		// 2. The stadium.
		const A = arch3(gs), P = bowlProfile3(A), rings = {}, ring = d => rings[d] || (rings[d] = bowlRing3(d, A.rc));
		const N = ring(0).length, nxt = j => (j + 1) % N;
		const isNear = j => { const a = ring(0)[j], b = ring(0)[nxt(j)]; return (a.nz + b.nz) / 2 > 0.45; };
		const longSide = j => { const a = ring(0)[j], b = ring(0)[nxt(j)]; return Math.abs(a.nz + b.nz) / 2 > 0.92; };
		const main = acc3(), near = acc3(), lamp = acc3(), nearLamp = acc3(), hills = acc3(), glow = [], nearGlow = [];
		const shade = (c, k) => { const v = col3(c); return [ v[0] * k, v[1] * k, v[2] * k ]; };
		const conc = col3(gs.concrete), step = shade(gs.steps, 1.35), riser = shade(gs.concrete, 0.8);
		const club = col3(KITS[homeSide].outfield), steel3 = [ 0.5, 0.53, 0.57 ];
		// The country's dress: its lamps (and the wet grass mirrors them), its roof's sheeting, its flags.
		const lampC = gs.lamp || [ 1.3, 1.22, 1.02 ], lampM = Math.max(...lampC);
		lampC.forEach((v, i) => { wetLampCol3[i] = 0.25 + 0.75 * v / lampM; });
		const natCols = (gs.natCols || [ "#ffffff", "#c8102e", "#ffffff" ]).map(col3);
		// Along segment j at distance d: the point a fraction u of the way.
		const at = (j, d, u, y) => { const a = ring(d)[j], b = ring(d)[nxt(j)]; return [ a.x + (b.x - a.x) * u, y, a.z + (b.z - a.z) * u ]; };
		const inward = j => { const a = ring(0)[j], b = ring(0)[nxt(j)]; return [ -(a.nx + b.nx) / 2, 0, -(a.nz + b.nz) / 2 ]; };
		const segLen = (j, d) => { const a = ring(d)[j], b = ring(d)[nxt(j)]; return Math.hypot(b.x - a.x, b.z - a.z); };
		// A strip between distances d0 and d1 (at heights y0, y1) along segment j, from u0 to u1.
		const strip = (T, j, d0, y0, d1, y1, col, u0 = 0, u1 = 1) => {
			const want = d0 === d1 ? inward(j) : y1 >= y0 - 0.01 && Math.abs(y1 - y0) < Math.abs(d1 - d0) ? [ 0, 1, 0 ] : inward(j);
			accQuad3(T, at(j, d0, u0, y0), at(j, d0, u1, y0), at(j, d1, u1, y1), at(j, d1, u0, y1), col, want);
		};
		// Aisles: stairs up through the seats every so often (none in the corners' first rows).
		const aisles = [];
		for (let j = 0; j < N; j++) {
			const L = segLen(j, 0);
			if (L > 200) { const n = Math.round(L / 150); for (let k = 1; k < n; k++) { aisles.push([ j, k / n ]); } } else if (j % 2 === 0) { aisles.push([ j, 0.5 ]); }
		}
		const aislesOf = j => aisles.filter(a => a[0] === j).map(a => a[1]);
		const lastRow = P.rows[P.rows.length - 1];
		// Seats: one by one (a pan and a back, in the ground's colours) where the Graphics level allows, built
		// with the crowd so that every empty place has a seat and none sits inside a fan; none on a terrace.
		const seatsMode = gs.seats || "club", seatEach = !!stands && !Q.benches && seatsMode !== "terrace";
		for (let j = 0; j < N; j++) {
			const T = isNear(j) ? near : main, TL = isNear(j) ? nearLamp : lamp, ai = aislesOf(j);
			// The front wall, with a painted band in the club's colour.
			strip(T, j, 0, 0, 0, P.rows[0].h, shade(conc, 0.7));
			strip(T, j, 0, P.rows[0].h - 1.6, 0, P.rows[0].h - 0.4, shade(club, 0.75));
			// A steel rail along the top of the front wall, on posts.
			const h0 = P.rows[0].h, L0 = segLen(j, 0), nPost = Math.max(1, Math.floor(L0 / 14)), pw = 0.35 / Math.max(1, L0);
			strip(T, j, 0, h0 + 3.3, 0, h0 + 4, steel3);
			for (let k = 0; k <= nPost; k++) { strip(T, j, 0, h0, 0, h0 + 3.3, steel3, k / nPost - pw, k / nPost + pw); }
			for (const [ ri, r ] of P.rows.entries()) {
				strip(T, j, r.d, r.h, r.d + r.rd, r.h, step);                                   // the tread
				if (!seatEach && seatsMode !== "terrace") {   // the seats as a bench along the row (Low graphics); otherwise one by one, with the crowd
					const sc = seatsMode === "multi" ? [ 0.2, 0.21, 0.23 ] : col3(seatColOf(gs, ri / P.rows.length, j) || gs.seat);
					strip(T, j, r.d + r.rd * 0.48, r.h, r.d + r.rd * 0.48, r.h + 2.4, sc);
					strip(T, j, r.d + r.rd * 0.48, r.h + 2.4, r.d + r.rd * 0.86, r.h + 2.4, shade(sc, 1.18));
				}
				if (!r.last) { strip(T, j, r.d + r.rd, r.h, r.d + r.rd, r.h + r.rh, riser); }  // the riser up to the next row
				const L = segLen(j, r.d + r.rd * 0.5);
				for (const u of ai) {   // the aisle's steps, lighter, over the seats
					const w = 3.2 / Math.max(1, L);
					strip(T, j, r.d, r.h + 2.5, r.d + r.rd, r.h + 2.5, shade(conc, 1.9), u - w, u + w);
				}
			}
			// A handrail up the middle of every aisle, one run per tier, so the stairs read as stairs from the TV camera.
			for (const u of ai) {
				for (const t of new Set(P.rows.map(r => r.tier))) {
					const tr = P.rows.filter(r => r.tier === t), f = tr[0], l = tr[tr.length - 1];
					accBeam3(T, at(j, f.d + 1, u, f.h + 6), at(j, l.d + l.rd * 0.5, u, l.h + 6), 0.5, steel3);
				}
			}
			// The private boxes between the tiers: dark glass with the lights on in most of them,
			// and the upper tier's front above them with an LED ribbon in the club's colour.
			if (P.band) {
				const b = P.band, u = P.upper;
				strip(T, j, b.d, b.h0, b.d, b.h1, [ 0.05, 0.07, 0.09 ]);
				strip(T, j, b.d, b.h1, u.d, b.h1, shade(conc, 0.5));
				strip(T, j, u.d, b.h1, u.d, u.h, shade(conc, 0.85));
				const L = segLen(j, b.d), n = Math.max(1, Math.floor(L / 15));
				for (let k = 0; k < n; k++) {
					const hsh = Math.sin((j * 31 + k) * 12.9898) * 43758.5453, lit = hsh - Math.floor(hsh);
					if (lit < 0.25) { continue; }
					const u0 = (k + 0.12) / n, u1 = (k + 0.88) / n;
					strip(TL, j, b.d - 0.4, b.h0 + 4, b.d - 0.4, b.h1 - 3.5, lit > 0.8 ? [ 0.75, 0.86, 1 ] : [ 1, 0.82, 0.55 ], u0, u1);
				}
				strip(TL, j, u.d - 0.4, u.h - 7, u.d - 0.4, u.h - 2.5, shade(club, 0.9));
			}
			// The back wall and its parapet, down to the ground: open underneath, the sweeps over the ground
			// saw through under the stand to the pitch painting as a green wedge.
			strip(T, j, P.back, lastRow.h, P.back, P.top + 12, conc);
			const clad = cond.ko === "day" ? [ 0.36, 0.37, 0.39 ] : shade(gs.concrete, 1.15).map(v => v * 0.6 + 0.09);   // the cladding outside: grey by day, dark by night
			strip(T, j, P.back, -0.5, P.back, lastRow.h + 0.5, clad);
			// Its outside, seen in the sweeps and the wide shots: a rib at each bay, a concourse band of
			// openings (lit warm by night), and a stair tower every few bays on the long sides.
			{
				const a0 = at(j, P.back, 0, 0), a1 = at(j, P.back, 1, 0), ry = Math.atan2(-(a1[2] - a0[2]), a1[0] - a0[0]), L = segLen(j, P.back);
				const ribC = clad.map(v => v * 1.25), night = cond.ko !== "day", TLo = isNear(j) ? nearLamp : lamp;
				const rb = at(j, P.back + 1.2, 0, 0); accBox3(T, rb[0], (P.top + 12) / 2, rb[2], 3.2, P.top + 12, 2.4, ribC, ry);
				const hb = Math.max(8, lastRow.h * 0.42), n = Math.floor(L / 24);
				const band = at(j, P.back + 0.5, 0.5, 0); accBox3(T, band[0], hb + 6.5, band[2], L, 1.6, 1.2, ribC, ry);   // the concourse floor's edge
				for (let k = 0; k < n; k++) {
					const o = at(j, P.back + 0.35, (k + 0.5) / n, 0);
					accBox3(night ? TLo : T, o[0], hb, o[2], 11, 8, 0.6, night ? [ 1.05, 0.8, 0.48 ] : [ 0.07, 0.08, 0.09 ], ry);
				}
				// The upper wall clad in panels a shade apart, a canopy over the concourse openings all the way round (a ledge
				// seen from above), so the bowl has a shell, not a cut-off edge.
				const np = Math.max(1, Math.round(L / 26)), canC = cond.snow ? [ 0.84, 0.87, 0.9 ] : clad.map(v => Math.min(1, v * 1.6 + 0.05));
				for (let q = 0; q < np; q++) { strip(T, j, P.back + 0.4, lastRow.h + 0.5, P.back + 0.4, P.top + 11, q % 2 ? clad : clad.map(v => v * 1.22), q / np, (q + 1) / np); }
				strip(T, j, P.back + 0.5, hb + 13, P.back + 13, hb + 12, canC);
				const ce = at(j, P.back + 13, 0.5, 0); accBox3(T, ce[0], hb + 11.5, ce[2], L, 2.2, 1.2, ribC, ry);   // its edge
				for (const u of L < 110 ? [] : !longSide(j) ? [ 0.5 ] : L > 500 ? [ 0.22, 0.78 ] : [ 0.5 ]) {
					const tw = at(j, P.back + 9, u, 0), th = P.top + 4, tc = clad.map(v => v * 0.82);
					accBox3(T, tw[0], th / 2, tw[2], 30, th, 18, tc, ry);
					accBox3(T, tw[0], th + 1, tw[2], 33, 2, 21, ribC, ry);   // its cap
					for (let k = 0; k < 4; k++) {   // the stair windows, one per landing, up the outer face
						const sw = at(j, P.back + 18.4, u, 0);
						accBox3(night ? TLo : T, sw[0] + (k % 2 ? 6 : -6) * Math.cos(ry), th * (0.18 + 0.2 * k), sw[2] - (k % 2 ? 6 : -6) * Math.sin(ry), 5, 6, 0.6, night ? [ 0.95, 0.85, 0.65 ] : [ 0.07, 0.08, 0.09 ], ry);
					}
				}
			}
			strip(T, j, P.back - 3, P.top + 12, P.back + 2, P.top + 12, cond.snow ? [ 0.84, 0.87, 0.9 ] : shade(conc, 1.2));   // the parapet's top, a coping over the cladding (snow on it)
		}
		// The roof: a ring round the whole bowl, or over the two long sides, on masts with stays; the
		// floodlights in a line along its front edge at grounds lit that way.
		const roofLights = gs.roof && gs.lights === "roof";
		const lines = [], nearLines = [];
		let gantry3 = null;
		const trussFar3 = [], trussNear3 = [], pylonFar3 = [], pylonNear3 = [], accentFar3 = [], accentNear3 = [];
		const accentKind = !gs.roof ? "pressbox" : gs.arch === "monterrey" ? "gable" : gs.arch === "akron" ? "arch" : (gs.landmark || 0) % 3 === 0 ? "gable" : (gs.landmark || 0) % 3 === 1 ? "arch" : "pressbox";
		if (gs.roof) {
			const rIn = P.back * A.roofIn, rOut = P.back + 8, hIn = P.top + 36, hOut = P.top + 24;
			const roofBase = gs.roofCol || [ 0.11, 0.12, 0.14 ], under = roofBase.map(v => v * 0.55 + 0.1);
			const roofC = cond.snow ? [ 0.84, 0.87, 0.9 ] : roofBase;   // snow lies on the roof
			for (let j = 0; j < N; j++) {
				if (!A.ring && !longSide(j)) { continue; }
				const T = isNear(j) ? near : main, TL = isNear(j) ? nearLamp : lamp, G = isNear(j) ? nearGlow : glow, Ln = isNear(j) ? nearLines : lines;
				strip(T, j, rIn, hIn, rOut, hOut, under);
				strip(T, j, rIn, hIn - 13, rIn, hIn + 1.5, roofC);
				// The roof's build: standing-seam sheeting (raised ribs down the slope), a gutter and fascia
				// along the back edge, and under it steel trusses from the front edge to the back wall, one
				// to a bay, each a top and bottom chord with zig-zag web.
				{
					const L = segLen(j, rIn), nr = Math.max(2, Math.round(L / 9)), seam = roofC.map(v => Math.min(1, v * 1.25 + 0.17));
					for (let k = 0; k <= nr; k++) { const u = k / nr; accBeam3(T, at(j, rIn, u, hIn + 0.5), at(j, rOut, u, hOut + 0.5), 0.45, seam); }
					// Seen from outside, the top: a translucent rooflight band (pale by day, lit from below at night),
					// purlins across the ribs and a capping strip along the front edge, so it reads as built, not a slab.
					const fH = f => hIn + (hOut - hIn) * f, fD = f => rIn + (rOut - rIn) * f;
					// The sheeting in panels a bay wide, a shade apart, so the slope reads as laid sheets; a rooflight in every
					// other panel (pale by day, lit from below at night); and along the front a clear strip, the trusses' tops
					// showing through it as dark lines.
					const np = Math.max(2, Math.round(L / 30)), day = cond.ko === "day", clear = day ? [ 0.7, 0.78, 0.84 ] : [ 0.4, 0.45, 0.5 ];
					for (let q = 0; q < np && !cond.snow; q++) {
						const u0 = q / np, u1 = (q + 1) / np;
						strip(T, j, fD(0.12), fH(0.12) + 0.25, rOut, hOut + 0.25, q % 2 ? shade(under, 0.8) : under, u0, u1);
						if (q % 2 === 0) { strip(T, j, fD(0.42), fH(0.42) + 0.35, fD(0.56), fH(0.56) + 0.35, day ? [ 0.5, 0.55, 0.6 ] : [ 0.38, 0.38, 0.34 ], u0 + 0.12 / np, u1 - 0.12 / np); }
					}
					if (!cond.snow) {
						strip(T, j, rIn + 1.6, hIn + 0.3, fD(0.12), fH(0.12) + 0.3, clear);
						const nt = Math.max(1, Math.round(L / 60));
						for (let k = 0; k <= nt; k++) { accBeam3(T, at(j, rIn + 2, k / nt, hIn + 0.45), at(j, fD(0.12), k / nt, fH(0.12) + 0.45), 0.8, roofC.map(v => v * 0.5)); }
					}
					for (const f of [ 0.12, 0.22, 0.4, 0.56, 0.78 ]) { accBeam3(T, at(j, fD(f), 0, fH(f) + 0.7), at(j, fD(f), 1, fH(f) + 0.7), 0.7, roofC.map(v => v * 0.6)); }
					// The front edge: a deep fascia with a light trim line along it, and a dark gutter on top.
					accBeam3(T, at(j, rIn + 0.9, 0, hIn + 1.1), at(j, rIn + 0.9, 1, hIn + 1.1), 2.2, [ 0.16, 0.17, 0.19 ]);   // the front gutter
					accBeam3(T, at(j, rIn - 0.4, 0, hIn - 4), at(j, rIn - 0.4, 1, hIn - 4), 1.1, [ 0.86, 0.87, 0.89 ]);   // the fascia's trim
					accBeam3(T, at(j, rOut + 1, 0, hOut - 0.5), at(j, rOut + 1, 1, hOut - 0.5), 2.2, [ 0.2, 0.21, 0.23 ]);   // the gutter
					accBeam3(T, at(j, rOut + 0.3, 0, hOut - 3), at(j, rOut + 0.3, 1, hOut - 3), 1.2, [ 0.32, 0.33, 0.36 ]);   // the fascia under it
					// Under it, a steel truss (assets/sculta/roof-truss, placed with the kit below) every bay from just behind
					// the front edge to the back, stretched to the roof's depth and tipped to its fall.
					if (Q.lattice) {
						const nt = Math.max(1, Math.round(L / 60)), K = 55 * Z3 / 2.44, tilt = Math.atan2(hOut - hIn, rOut - rIn - 3);
						for (let k = 0; k <= nt; k++) {
							const u = k / nt, f0 = at(j, rIn + 3, u, 0), b0 = at(j, rOut, u, 0), dx = b0[0] - f0[0], dz = b0[2] - f0[2], Lh = Math.hypot(dx, dz) || 1;
							const hm = hIn + (hOut - hIn) * ((rOut - rIn + 3) / 2) / (rOut - rIn);
							const ryT = Math.atan2(-dz, dx), sxT = Lh / (8 * K) / Math.cos(tilt);
							(isNear(j) ? trussNear3 : trussFar3).push([ "truss", (f0[0] + b0[0]) / 2, (f0[2] + b0[2]) / 2, ryT, hm - 0.6 - 0.8 * K, sxT, tilt ]);
							if (accentKind === "arch" && longSide(j) && k % 2 === 0) {
								(isNear(j) ? accentNear3 : accentFar3).push([ "roofarch", (f0[0] + b0[0]) / 2, (f0[2] + b0[2]) / 2, ryT, hm + 1.0, sxT, tilt ]);
							}
						}
					}
					// Over it, what holds it up: a cantilever girder every bay, from the front edge rising to a peak over the back
					// of the stand, braced down to the sheeting, and a column from the peak to the ground behind the stand. So the
					// roof has depth seen from across the ground or above it, not a sheet on nothing. (Low: the girder and column only.)
					{
						const ng = Math.max(1, Math.round(L / 60)), girder = [ 0.3, 0.31, 0.34 ], web = [ 0.42, 0.43, 0.46 ], peakH = hOut + 26;
						for (let k = 0; k <= ng; k++) {
							const u = k / ng, top = f => at(j, rIn + 2 + (rOut - rIn - 4) * f, u, hIn + 1.2 + (peakH - hIn - 1.2) * f), roofAt = f => at(j, rIn + 2 + (rOut - rIn - 4) * f, u, hIn + (hOut - hIn) * f + 0.8);
							accBeam3(T, top(0), top(1), 1.6, girder);
							accBeam3(T, top(1), at(j, rOut + 2, u, 0), 2.2, girder);   // the column behind the stand
							if (Q.lattice) { for (let q = 1; q <= 5; q++) { const f = q / 6; accBeam3(T, top(f), roofAt(f), 0.7, web); accBeam3(T, top(f), roofAt(f - 1 / 6), 0.5, web); } }
						}
					}
				}
				if (roofLights) {
					strip(TL, j, rIn + 1, hIn - 10.4, rIn + 4.5, hIn - 10.4, lampC);
					const L = segLen(j, rIn), n = Math.max(1, Math.round(L / 120));
					for (let k = 0; k < n; k++) { glow.length < 400 && G.push(...at(j, rIn + 2, (k + 0.5) / n, hIn - 13)); }
				}
				// A mast at the back of every other segment end, with a stay to the roof's front edge.
				if (j % 2 === 0) {
					const base = at(j, rOut + 3, 0, 0), top = at(j, rOut + 3, 0, hOut + 46), tip = at(j, rIn + 6, 0, hIn + 2);
					mast3D(T, base, top, Q.lattice);
					Ln.push(...top, ...tip, ...top, ...at(j, (rIn + rOut) / 2, 0, (hIn + hOut) / 2 + 1));
				}
			}
			// The ground's name hung on the far roof's front edge, just in front of it (pitch side) so the
			// edge never cuts through the lettering.
			// (Under a gable it hangs just below the gable's foot: they shared the edge, and the gable cut the name in half.)
			G3.signAt = { y: accentKind === "gable" ? hIn - 12 : hIn - 6, z: -F_SIDE3 - rIn + (accentKind === "gable" ? 3 : 1.2) };
			if (accentKind === "gable") {
				accentFar3.push([ "roofgable", FW / 2, -F_SIDE3 - rIn, 0, hIn + 1.0 ]);
				accentNear3.push([ "roofgable", FW / 2, FH + F_SIDE3 + rIn, Math.PI, hIn + 1.0 ]);
			} else if (accentKind === "pressbox") {
				accentFar3.push([ "pressbox", FW / 2, -F_SIDE3 - rOut + 1.2 * (55 * Z3 / 2.44), 0, hOut + 0.5 ]);
			}
		} else {
			G3.signAt = { y: P.top + 20, z: -F_SIDE3 - P.back + 2 };
			accentFar3.push([ "pressbox", FW / 2, -F_SIDE3 - P.back + 0.4 * (55 * Z3 / 2.44), 0, P.top + 12 ]);
		}
		// The corners, where the roofs stop at the end of the long sides (no ring roof): a corner building hugging the
		// back of each corner's seats up to the roof line, so the bowl has no open gap there. Each ground its own (fixed
		// by gs.landmark and its shape): brick offices with rows of windows, or a glass block with mullions.
		if (!A.ring) {
			const glass = ((gs.landmark || 0) + (gs.arch === "akron" ? 1 : 0)) % 2 === 1, night = cond.ko !== "day";
			const H = gs.roof ? P.top + 24 : P.top + 14, D = 22;
			const wall = glass ? [ 0.3, 0.42, 0.5 ] : [ 0.5, 0.27, 0.2 ], trim = glass ? [ 0.75, 0.77, 0.8 ] : [ 0.78, 0.74, 0.68 ], win = night ? [ 1, 0.82, 0.55 ] : [ 0.1, 0.12, 0.15 ];
			for (let j = 0; j < N; j++) {
				const a = ring(0)[j], b = ring(0)[nxt(j)], nz = Math.abs(a.nz + b.nz) / 2, nx = Math.abs(a.nx + b.nx) / 2;
				if (nz > 0.92 || nx > 0.92) { continue; }   // only the corners' curve
				const T = isNear(j) ? near : main, TL = isNear(j) ? nearLamp : lamp;
				const isCorner = i => { const c = ring(0)[(i + N) % N], e = ring(0)[(i + 1 + N) % N]; return Math.abs(c.nz + e.nz) / 2 <= 0.92 && Math.abs(c.nx + e.nx) / 2 <= 0.92; };
				for (const u of [ isCorner(j - 1) ? null : 0, isCorner(j + 1) ? null : 1 ]) {   // its ends, where the straight stands begin
					if (u !== null) { accQuad3(T, at(j, P.back, u, 0), at(j, P.back + D, u, 0), at(j, P.back + D, u, H), at(j, P.back, u, H), wall); }
				}
				strip(T, j, P.back + D, 0, P.back + D, H, wall);                    // its outer face
				strip(T, j, P.back, H, P.back + D, H, trim);                        // its roof
				strip(T, j, P.back + D, H - 3, P.back + D + 1, H - 3, trim);        // a cornice
				for (const s0 of [ 0, 1 ]) { strip(T, j, P.back + s0 * D, H - 0.1, P.back + s0 * D, H + 3, trim); }   // the parapet round its roof
				const floors = Math.max(2, Math.floor(H / 22));
				for (let f = 0; f < floors; f++) {
					const y0 = 8 + f * (H - 12) / floors, y1 = y0 + (glass ? (H - 12) / floors - 2 : 8);
					if (glass) { strip(f % 2 ? T : TL, j, P.back + D + 0.4, y0, P.back + D + 0.4, y1, night && f % 2 === 0 ? win : wall.map(v => v * 1.25)); }
					else { for (let w = 0; w < 4; w++) { strip(TL, j, P.back + D + 0.4, y0, P.back + D + 0.4, y1, win, w / 4 + 0.06, w / 4 + 0.18); } }
				}
			}
		}
		// The TV gantry (assets/sculta/tv-gantry, placed with the kit below) on the halfway line of the near stand,
		// where the broadcast camera is: hung from the roof a little behind its front edge, as far back as leaves
		// the crew standing room under the trusses and the fans their heads under the deck (on a small ground it
		// comes forward, out past the edge); rods up to the roof, the front pair raked to the edge when it hangs
		// out. With no roof it stands on legs over the back rows. Seen from the other side and the wide shots.
		{
			const K = 55 * Z3 / 2.44, hd = 1.3 * K, z0 = FH + F_SIDE3, steelG = [ 0.36, 0.37, 0.4 ];
			const rowH = d => { let h = 0; for (const r of P.rows) { if (r.d <= d) { h = r.h; } } return h; };
			const rod = (x, d0, y0, d1, y1) => accBeam3(near, [ x, y0, z0 + d0 ], [ x, y1, z0 + d1 ], 0.9, steelG);
			const xs = [ FW / 2 - 6.6 * K, FW / 2 + 6.6 * K ];
			if (gs.roof) {
				const rIn = P.back * A.roofIn, rOut = P.back + 8, hIn = P.top + 36, hOut = P.top + 24, under = d => hIn + (hOut - hIn) * (d - rIn) / (rOut - rIn);
				let dG = 0, y = 0;
				for (const off of [ 22, 10, 0, -10 ]) {
					dG = rIn + off; y = under(dG + hd) - 0.85 * K - 2.25 * K;
					if (y - 0.45 * K >= rowH(dG + hd) + 38) { break; }
				}
				for (const x of xs) {
					rod(x, dG + hd - 2, y, dG + hd - 2, under(dG + hd - 2) + 0.5);
					const df = dG - hd + 2;
					rod(x, df, y, Math.max(df, rIn + 1), under(Math.max(df, rIn + 1)) + 0.5);
				}
				gantry3 = { z: z0 + dG, y };
			} else {
				const dG = P.back - hd - 2, y = rowH(dG + hd) + 40;
				for (const x of xs) { for (const s of [ -1, 1 ]) { const d = dG + s * (hd - 2); rod(x, d, rowH(d), d, y); } }
				gantry3 = { z: z0 + dG, y };
			}
		}
		// Flags along the top of the stands, the nation's and the club's in turn, on poles at the back of the
		// roof (or the stand's parapet where there is none); at some grounds a string of pennants in the
		// national colours across the stands' front. All merged into the stand meshes: no extra draw calls.
		{
			const clubCols = [ KITS[homeSide].outfield, KITS[homeSide].second || "#ffffff", KITS[homeSide].outfield ].map(col3);
			if (gs.flags) {
				let k = 0;
				for (let j = 0; j < N; j += 2) {
					const roofed = gs.roof && (A.ring || longSide(j)), d = roofed ? P.back + 6 : P.back - 1.5, y0 = roofed ? P.top + 24 : P.top + 12;
					const T = isNear(j) ? near : main, base = at(j, d, 0.5, y0), top = [ base[0], y0 + 40, base[2] ];
					accBeam3(T, base, top, 1.1, [ 0.55, 0.57, 0.6 ]);
					// the cloth flies along the stand, three bands across it
					const a0 = at(j, d, 0, 0), a1 = at(j, d, 1, 0), tx = a1[0] - a0[0], tz = a1[2] - a0[2], tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl;
					const fc = k++ % 2 ? clubCols : natCols, fw = 32, fh = 20, wave = 2.6;
					for (let b = 0; b < 3; b++) {
						const f0 = b / 3, f1 = (b + 1) / 3, w0 = Math.sin(f0 * 5) * wave, w1 = Math.sin(f1 * 5) * wave, inw = inward(j);
						const p = (f, w, y) => [ top[0] + ux * fw * f + inw[0] * w, y, top[2] + uz * fw * f + inw[2] * w ];
						accQuad3(T, p(f0, w0, top[1] - fh), p(f1, w1, top[1] - fh), p(f1, w1, top[1]), p(f0, w0, top[1]), fc[b], inw);
					}
				}
			}
			if (gs.bunting) {
				const dB = P.band ? P.upper.d - 0.6 : P.back - 1.2, yB = P.band ? P.upper.h - 0.5 : P.top + 11;
				let c = 0;
				for (let j = 0; j < N; j++) {
					const T = isNear(j) ? near : main, L = segLen(j, dB), n = Math.max(2, Math.floor(L / 9)), inw = inward(j);
					for (let q = 0; q < n; q++) {
						const u0 = (q + 0.1) / n, u1 = (q + 0.9) / n, um = (u0 + u1) / 2, sag = Math.sin(Math.PI * (q + 0.5) / n) * 2.5;
						const A0 = at(j, dB, u0, yB - sag), A1 = at(j, dB, u1, yB - sag), M0 = at(j, dB - 0.6, um, yB - sag - 8);
						const k3 = natCols[c++ % 3];
						for (const v of [ A0, A1, M0 ]) { T.pos.push(v[0], v[1], v[2]); T.nor.push(inw[0], 0.3, inw[2]); T.col.push(k3[0], k3[1], k3[2]); }
					}
				}
			}
		}
		// A roof mast: a three-legged steel lattice tapering up from the ground (chords, rings and zig-zag
		// bracing), capped with a head plate and a warning lamp, rather than a bare pole. A plain tapered
		// column at Low graphics.
		function mast3D (T, base, top, lattice) {
			const steel = [ 0.27, 0.29, 0.32 ], H = top[1] - base[1], w0 = 5.5, w1 = 2.2;
			const leg = (h, k) => { const w = w0 + (w1 - w0) * h / H, a = k * Math.PI * 2 / 3; return [ base[0] + Math.cos(a) * w, base[1] + h, base[2] + Math.sin(a) * w ]; };
			if (!lattice) { accBeam3(T, base, top, 3.2, steel); }
			else {
				for (let k = 0; k < 3; k++) { accBeam3(T, leg(0, k), leg(H, k), 1.1, steel); }
				const step = 16;
				for (let h = 0; h < H - 2; h += step) {
					const h1 = Math.min(H, h + step);
					for (let k = 0; k < 3; k++) { accBeam3(T, leg(h1, k), leg(h1, (k + 1) % 3), 0.55, steel); accBeam3(T, leg(h, k), leg(h1, (k + 1) % 3), 0.45, steel); }
				}
			}
			accBox3(T, top[0], top[1] + 1.5, top[2], 9, 3, 9, [ 0.18, 0.19, 0.21 ], 0, 0);
			accBox3(T, top[0], top[1] + 4, top[2], 1.6, 2, 1.6, [ 1.6, 0.25, 0.2 ], 0, 0);   // the red warning lamp
		}
		// Floodlight pylons at the four corners, lattice towers with a bank of lamps on top.
		if (!roofLights) {
			const PH = P.top + 175, steel = [ 0.3, 0.32, 0.35 ];
			for (const [ sx, sz ] of [ [ -1, -1 ], [ 1, -1 ], [ 1, 1 ], [ -1, 1 ] ]) {
				const T = sz > 0 ? near : main, TL = sz > 0 ? nearLamp : lamp, G = sz > 0 ? nearGlow : glow;
				const ax = FW / 2 + F_END3, az = FH / 2 + F_SIDE3, r0 = Math.min(A.rc, az - 20, ax - 20), R = r0 + P.back + 46;
				const cx = FW / 2 + sx * (ax - r0) + sx * R * 0.7071, cz = FH / 2 + sz * (az - r0) + sz * R * 0.7071;
				const leg = (h, i) => { const w = 15 - 10 * h / PH; return [ cx + (i & 1 ? w : -w), h, cz + (i & 2 ? w : -w) ]; };
				if (gs.pylon === "pole") {
					// A slim steel pole (the newer grounds'): a tapering tube in three sections, a collar at each joint.
					for (let k = 0; k < 3; k++) {
						const h0 = PH * k / 3, h1 = PH * (k + 1) / 3, w = 7 - 1.6 * k;
						accBeam3(T, [ cx, h0, cz ], [ cx, h1 + 0.5, cz ], w, steel);
						accBox3(T, cx, h1, cz, w + 1.4, 1.6, w + 1.4, steel.map(v => v * 0.8));
					}
				} else if (!Q.lattice) { for (let i = 0; i < 4; i++) { accBeam3(T, leg(0, i), leg(PH, i), 2.2, steel); } }
				// Medium and High: the lattice tower and the steel frame round the lamp bank, with its walkway, from the kit
				// (assets/sculta/pylon-lattice and pylon-head), the tower stretched up to this ground's height.
				const ry = Math.atan2(FW / 2 - cx, FH / 2 - cz), fx = Math.sin(ry), fz = Math.cos(ry), Km = 55 * Z3 / 2.44;
				if (Q.lattice) {
					const L3 = sz > 0 ? pylonNear3 : pylonFar3;
					if (gs.pylon !== "pole") { L3.push([ "pylon", cx, cz, ry, 0, 1, 0, PH / (16 * Km) ]); }
					L3.push([ "pylonhead", cx, cz, ry, PH - 1.6 * Km ]);
				}
				// The lamp bank, turned to the centre spot and tipped down at it.
				accBox3(T, cx, PH + 14, cz, 74, 40, 5, [ 0.16, 0.17, 0.19 ], ry, 0.42);
				// a lamp on the bank's face: centre (lx, ly) across and up it, half-size h, d out from the face
				const lampQ = (lx, ly, h, d, col) => {
					const tilt = 0.42, cy = PH + 14 + ly * Math.cos(tilt), off = d - ly * Math.sin(tilt);
					const px = cx + Math.cos(ry) * lx + fx * off, pz = cz - Math.sin(ry) * lx + fz * off;
					const rx = Math.cos(ry) * h[0], rz = -Math.sin(ry) * h[0], up = h[1] * Math.cos(tilt), back = -h[1] * Math.sin(tilt);
					accQuad3(TL, [ px - rx, cy - up, pz - rz - fz * back ], [ px + rx, cy - up, pz + rz - fz * back ], [ px + rx, cy + up, pz + rz + fz * back ], [ px - rx, cy + up, pz - rz + fz * back ], col, [ fx, 0, fz ]);
				};
				if (cond.ko === "day") {
					for (let a = 0; a < 3; a++) { for (let b = 0; b < 6; b++) { lampQ((b - 2.5) * 11.5, (a - 1) * 11.5, [ 4.4, 4.4 ], 3, lampC); } }
				} else {
					// Switched on: the whole face aglow between the lamps, and four rows of eight, packed tight.
					lampQ(0, 0, [ 35.5, 18.5 ], 2.7, lampC.map(v => v * 0.34));
					for (let a = 0; a < 4; a++) { for (let b = 0; b < 8; b++) { lampQ((b - 3.5) * 8.7, (a - 1.5) * 8.9, [ 3.8, 3.8 ], 3, lampC.map(v => v * 1.15)); } }
				}
				G.push(cx + fx * 9, PH + 14, cz + fz * 9);
			}
		}
		// The tunnel, in the middle of the near stand between the dugouts: a mouth in the front wall
		// with a concrete surround and a light over it, and the club's extendable canopy out to the boards.
		// On Medium and High the structure comes from assets/sculta/players-tunnel.glb; keep the glowing lamp strip here.
		{
			const tz = FH + F_SIDE3, Km = 55 * Z3 / 2.44;
			if (gfxLevel === "light") {
				const r = 16, z1 = FH + 5, n = 12, white = [ 0.92, 0.93, 0.94 ], dark = [ 0.03, 0.035, 0.04 ];
				accBox3(near, FW / 2, 13, tz + 3, 48, 26, 6, conc);
				accQuad3(near, [ FW / 2 - 15, 0, tz - 0.2 ], [ FW / 2 + 15, 0, tz - 0.2 ], [ FW / 2 + 15, 19, tz - 0.2 ], [ FW / 2 - 15, 19, tz - 0.2 ], dark, [ 0, 0, 1 ]);
				accBox3(nearLamp, FW / 2, 21.5, tz - 0.4, 26, 1.4, 0.6, lampC);
				for (let k = 0; k < n; k++) {
					const a0 = Math.PI * k / n, a1 = Math.PI * (k + 1) / n, am = (a0 + a1) / 2;
					const P0 = z => [ FW / 2 + Math.cos(a0) * r, Math.sin(a0) * r, z ], P1 = z => [ FW / 2 + Math.cos(a1) * r, Math.sin(a1) * r, z ];
					accQuad3(near, P0(tz - 0.5), P1(tz - 0.5), P1(z1), P0(z1), club, [ Math.cos(am), Math.sin(am), 0 ]);
					// white hoops round the canopy, and its open end
					for (const zr of [ z1 + 0.6, (z1 + tz) / 2, tz - 1.5 ]) {
						const R0 = z => [ FW / 2 + Math.cos(a0) * (r + 0.35), Math.sin(a0) * (r + 0.35), z ], R1 = z => [ FW / 2 + Math.cos(a1) * (r + 0.35), Math.sin(a1) * (r + 0.35), z ];
						accQuad3(near, R0(zr - 0.6), R1(zr - 0.6), R1(zr + 0.6), R0(zr + 0.6), white, [ Math.cos(am), Math.sin(am), 0 ]);
					}
				}
			} else {
				accBox3(nearLamp, FW / 2, 2.28 * Km, tz + 0.1 * Km, 20, 1.4, 0.8, lampC);
			}
		}
		// The big screen above the end behind the left-hand goal, showing the score (hung under the
		// roof's front edge where the roof runs round the ends, otherwise on legs on top of the stand).
		// Off: at most grounds it sat inside the end stand's crowd rather than above it.
		const SHOW_BIG_SCREEN = false;
		if (SHOW_BIG_SCREEN) {
			const hung = gs.roof && A.ring, d = hung ? P.back * A.roofIn + 2 : P.back - 8, W = 180, H = 54;
			const sx = -F_END3 - d, cy = hung ? P.top + 36 - 12 - H / 2 : P.top + 10 + H / 2, frameC = [ 0.07, 0.075, 0.085 ];
			accBox3(main, sx - 2.5, cy, FH / 2, 4, H + 6, W + 6, frameC);
			if (hung) { for (const zz of [ -W * 0.35, W * 0.35 ]) { accBeam3(main, [ sx - 2.5, cy + H / 2, FH / 2 + zz ], [ sx - 2.5, P.top + 27, FH / 2 + zz ], 1.2, frameC); } }
			else { for (const zz of [ -W * 0.3, W * 0.3 ]) { accBeam3(main, [ sx - 2.5, P.top - 30, FH / 2 + zz ], [ sx - 2.5, cy, FH / 2 + zz ], 3, frameC); } }
			const scv = document.createElement("canvas"); scv.width = 640; scv.height = 194;
			const tex = canvasTex3D(scv);
			const scr = own(new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), true);
			scr.rotation.y = Math.PI / 2; scr.position.set(sx + 0.2, cy, FH / 2);
			st.add(scr);
			G3.screen = { cv: scv, tex, key: "" };
		}
		// Mountains behind the far stand at some grounds: black against the night sky; by day, blue-grey with
		// distance (the far ridge paler, the near one greener and darker), greyer in rain, pale in snow,
		// a warm haze in the heat. Never a black wall under an afternoon sky.
		if (gs.mountains || gs.arch === "monterrey") {
			let mh = 4242;
			const mr = () => (mh = (mh * 48271) % 2147483647) / 2147483647;
			const lit = cond.ko === "day";
			const cols = !lit ? [ [ 0.05, 0.07, 0.1 ], [ 0.035, 0.05, 0.07 ] ]
				: cond.snow ? [ [ 0.72, 0.75, 0.78 ], [ 0.55, 0.59, 0.62 ] ]
				: cond.wet ? [ [ 0.48, 0.53, 0.57 ], [ 0.34, 0.39, 0.41 ] ]
				: cond.heat ? [ [ 0.7, 0.66, 0.58 ], [ 0.5, 0.49, 0.41 ] ]
				: [ [ 0.55, 0.64, 0.72 ], [ 0.36, 0.46, 0.45 ] ];
			const hazeHill = cond.wet ? [ 0.6, 0.64, 0.67 ] : cond.heat ? [ 0.86, 0.81, 0.7 ] : [ 0.7, 0.78, 0.85 ];
			for (const [ z, k, col ] of [ [ -FH * 3.6, 1, cols[0] ], [ -FH * 2.7, 0.62, cols[1] ] ]) {
				const x0 = -FW * 2, x1 = FW * 3, n = 48;
				let prev = null;
				for (let i = 0; i <= n; i++) {
					const x = x0 + (x1 - x0) * i / n, f = i / n;
					// A saddle: two peaks with a dip between them, and smaller ridges either side.
					const saddle = Math.exp(-Math.pow((f - 0.42) / 0.07, 2)) + 0.85 * Math.exp(-Math.pow((f - 0.58) / 0.06, 2));
					const y = FH * k * (0.28 + 0.55 * saddle + 0.16 * Math.sin(f * 23 + k) + 0.1 * mr());
					if (prev) { accQuad3(hills, [ prev[0], -10, z ], [ x, -10, z ], [ x, y, z ], [ prev[0], prev[1], z ], col, [ 0, 0, 1 ]); }
					prev = [ x, y ];
				}
			}
			// By day the haze lies low: every ridge fades into it towards its foot (a colour on each corner, so a
			// smooth fade up the slope rather than one flat tone).
			if (lit && !cond.snow) {
				const hz = col3(hazeHill), P = hills.pos, Cc = hills.col;
				for (let i = 0; i < P.length; i += 3) {
					const t = 0.62 * Math.pow(clamp(1 - (P[i + 1] + 10) / (FH * 0.85), 0, 1), 1.6);
					for (let c = 0; c < 3; c++) { Cc[i + c] += (hz[c] - Cc[i + c]) * t; }
				}
			}
		}
		// The town round the ground, seen from the high cameras: a ring road, a car park full of cars behind one
		// end, rows of houses with pitched roofs, blocks of flats further out (lit windows at night) and trees.
		// All merged into one mesh (and the windows into the lamps'), so it costs a draw call, not thousands.
		// The streets nearest the ground, the ones the cameras see, are built from the town kit (assets/sculta/town-*:
		// terraces with chimneys, flats, a shop parade, a church, trees, small car parks; townInto3D, once the kit
		// has loaded), with these plain boxes standing in for them until then.
		{
			const boxes = [], wins = [], boxesF = [], winsF = [], townAt = [];
			let stand = false, churches = 0, skipZ = null;
			const tb = (A, ...v) => (A === lamp ? (stand ? winsF : wins) : (stand ? boxesF : boxes)).push(v);
			const rb = bowlRing3(P.back, A.rc), x0 = Math.min(...rb.map(p => p.x)) - 30, x1 = Math.max(...rb.map(p => p.x)) + 30, z0 = Math.min(...rb.map(p => p.z)) - 30, z1 = Math.max(...rb.map(p => p.z)) + 30;
			let th = 9137 + (gs.nat || "").length * 31;
			const tr = () => (th = (th * 48271) % 2147483647) / 2147483647, lit = cond.ko === "day", dim = lit ? 1 : 0.32;
			const T = main, road = [ 0.2 * dim, 0.21 * dim, 0.23 * dim ], kerb = [ 0.55 * dim, 0.55 * dim, 0.53 * dim ];
			const flat = (ax, az, bx, bz, col, y = 0.4) => accQuad3(T, [ ax, y, az ], [ bx, y, az ], [ bx, y, bz ], [ ax, y, bz ], col, [ 0, 1, 0 ]);
			// the concourse and the ring road round it
			flat(x0, z0, x1, z1, kerb, -0.3);   // under the pitch's own sheet, so it only shows round the ground
			flat(x0 - 40, z0 - 40, x1 + 40, z0, road); flat(x0 - 40, z1, x1 + 40, z1 + 40, road); flat(x0 - 40, z0, x0, z1, road); flat(x1, z0, x1 + 40, z1, road);
			// the car park behind the right-hand end
			const cpx0 = x1 + 60, cpx1 = x1 + 360, cpz0 = FH / 2 - 260, cpz1 = FH / 2 + 260;
			flat(cpx0, cpz0, cpx1, cpz1, road, 0.3);
			const carCols = [ [ 0.85, 0.85, 0.86 ], [ 0.12, 0.13, 0.15 ], [ 0.62, 0.1, 0.1 ], [ 0.16, 0.28, 0.55 ], [ 0.55, 0.57, 0.6 ], [ 0.75, 0.68, 0.45 ] ];
			for (let cx = cpx0 + 16; cx < cpx1 - 10; cx += 22) {
				for (let cz = cpz0 + 14; cz < cpz1 - 10; cz += 13) {
					if (tr() < 0.18) { continue; }
					const c = carCols[Math.floor(tr() * carCols.length)];
					tb(T, cx, 2.4, cz, 15, 4.4, 7.2, c.map(v => v * dim));
					tb(T, cx - 1, 5.6, cz, 8, 2.4, 6.6, c.map(v => v * 0.8 * dim));
				}
			}
			// houses, flats and trees on a loose grid, kept clear of the ground, the roads and the car park
			const cell = gfx3().feet ? 84 : 120, X0 = -FW * 1.4, X1 = FW * 2.4, Z0 = -FH * 2.1, Z1 = FH * 3.1;
			const roofCols = [ [ 0.45, 0.2, 0.15 ], [ 0.3, 0.3, 0.33 ], [ 0.52, 0.3, 0.2 ], [ 0.22, 0.24, 0.27 ], [ 0.4, 0.27, 0.2 ], [ 0.36, 0.38, 0.4 ] ], wallCols = [ [ 0.62, 0.42, 0.32 ], [ 0.78, 0.74, 0.66 ], [ 0.55, 0.36, 0.28 ], [ 0.86, 0.84, 0.8 ] ];
			// By day the town fades into the haze with distance (air between the camera and the far streets), so it
			// sits back behind the ground instead of standing as sharp as the stand in front of it.
			const hazeT = cond.wet ? [ 0.55, 0.59, 0.62 ] : cond.heat ? [ 0.85, 0.8, 0.69 ] : [ 0.66, 0.75, 0.82 ];
			const hazed = (c, far) => (lit ? c.map((v, i) => v + (hazeT[i] - v) * clamp((far - 1.3) * 0.17, 0, 0.38)) : c);
			const clear = (x, z, m) => x > x0 - 60 - m && x < x1 + 60 + m && z > z0 - 60 - m && z < z1 + 60 + m;
			for (let gx = X0; gx < X1; gx += cell) {
				for (let gz = Z0; gz < Z1; gz += cell) {
					const x = gx + (tr() - 0.5) * cell * 0.3, z = gz + (tr() - 0.5) * cell * 0.3, far = Math.hypot((x - FW / 2) / FW, (z - FH / 2) / FH);
					if (clear(x, z, 0) || (x > cpx0 - 30 && x < cpx1 + 30 && z > cpz0 - 30 && z < cpz1 + 30)) { continue; }
					if (Math.abs(z - FH / 2) < 30 || Math.abs(x - FW / 2) < 30) { flat(x - cell / 2, z - cell / 2, x + cell / 2, z + cell / 2, road, 0.3); continue; }   // the roads out of town
					stand = far < TOWN_KIT3;
					if (stand) {
						if (skipZ === gz) { skipZ = null; continue; }   // the church's second lot
						const t = tr(), turn = Math.floor(tr() * 4) * Math.PI / 2, wc = Math.floor(tr() * wallCols.length);
						let n = t < 0.2 ? "trees" : t < 0.32 ? "flats" : t < 0.42 ? "shops" : t < 0.47 ? "carpark" : "terrace";
						if (t > 0.96 && churches < 2 && gz + cell < Z1) { n = "church"; churches++; skipZ = gz + cell; }
						townAt.push([ n, gx, n === "church" ? gz + cell / 2 : gz, n === "church" ? (tr() < 0.5 ? 0 : Math.PI) : turn, wc, tr() ]);
					}
					const r = tr();
					if (r < 0.22) {   // trees
						for (let k = 0; k < 3; k++) { const tx = x + (tr() - 0.5) * cell * 0.7, tz = z + (tr() - 0.5) * cell * 0.7, s = 10 + tr() * 8; tb(T, tx, s * 0.9, tz, s, s * 1.3, s, hazed([ 0.18 * dim, (0.32 + tr() * 0.1) * dim, 0.16 * dim ], far), tr() * 3); }
					} else if (far > 1.7 && r < 0.3) {   // a block of flats
						const h = 40 + tr() * 50, w = cell * 0.6, c = hazed(wallCols[Math.floor(tr() * wallCols.length)].map(v => v * dim * (0.85 + tr() * 0.25)), far);
						tb(T, x, h / 2, z, w, h, w * 0.8, c);
						if (!lit) { for (let fy = 10; fy < h - 6; fy += 12) { for (let fx = -w / 2 + 6; fx < w / 2 - 4; fx += 10) { if (tr() < 0.45) { tb(lamp, x + fx, fy, z + w * 0.4 + 0.6, 4, 4.5, 0.4, [ 1.1, 0.86, 0.5 ]); } } } }
					} else {   // a row of houses with pitched roofs
						// Each house its own height (two storeys, now and then three) and a shade of its own, so the rows
						// read as streets, not one box stamped out again and again.
						const along = tr() < 0.5, n = 4, w = cell * 0.22, d = cell * 0.34, tall = tr() < 0.18, wall0 = wallCols[Math.floor(tr() * wallCols.length)], roof0 = roofCols[Math.floor(tr() * roofCols.length)];
						for (let k = 0; k < n; k++) {
							const hx = along ? x + (k - 1) * w * 1.05 : x, hz = along ? z : z + (k - 1) * w * 1.05, h = (tall ? 24 : 13) + tr() * (tall ? 8 : 7);
							const wall = hazed((tr() < 0.25 ? wallCols[Math.floor(tr() * wallCols.length)] : wall0).map(v => v * dim * (0.82 + tr() * 0.3)), far);
							const roof = hazed((tr() < 0.2 ? roofCols[Math.floor(tr() * roofCols.length)] : roof0).map(v => v * dim * (0.85 + tr() * 0.3)), far);
							tb(T, hx, h / 2, hz, along ? w : d, h, along ? d : w, wall);
							tb(T, hx, h, hz, along ? w * 1.02 : d * 0.72, d * (0.4 + tr() * 0.2), along ? d * 0.72 : w * 1.02, roof, 0, along ? Math.PI / 4 : 0, along ? 0 : Math.PI / 4);
							if (!lit && tr() < 0.5) { tb(lamp, hx + (along ? 0 : d / 2 + 0.4), 9, hz + (along ? d / 2 + 0.4 : 0), along ? 4 : 0.4, 4, along ? 0.4 : 4, [ 1.1, 0.82, 0.45 ]); }
						}
					}
				}
			}
			// instanced: one box shape, a matrix and a colour each (building thousands of merged boxes took half a second)
			const inst = (list, mat) => {
				if (!list.length) { return null; }
				box3Init();
				const im = own(new THREE.InstancedMesh(box3Geo.clone(), mat, list.length), true), C = new THREE.Color();
				list.forEach(([ cx, cy, cz, sx, sy, sz, col, ry = 0, rx = 0, rz = 0 ], i) => {
					M3.m.compose(M3.p.set(cx, cy, cz), M3.q.setFromEuler(M3.e.set(rx, ry, rz, "YXZ")), M3.s.set(sx, sy, sz));
					im.setMatrixAt(i, M3.m); im.setColorAt(i, C.setRGB(col[0], col[1], col[2]));
				});
				im.frustumCulled = false; st.add(im);
				return im;
			};
			inst(boxes, ownMat(new THREE.MeshLambertMaterial({ color: 0xffffff })));
			inst(wins, ownMat(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })));
			const standIn = [ inst(boxesF, ownMat(new THREE.MeshLambertMaterial({ color: 0xffffff }))), inst(winsF, ownMat(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))) ].filter(Boolean);
			st.userData.townAt = { list: townAt, scale: cell * 0.8 / 24, walls: wallCols.map(c => c.map(v => v * dim)), dim, night: !lit, standIn };
		}
		// The big screen, high above the right-hand end on a steel frame: the score and the minute, and GOAL! in
		// the scorers' colour when one goes in (painted by screen3D as the match goes on).
		{
			const sc = document.createElement("canvas"); sc.width = 512; sc.height = 160;
			const tex = canvasTex3D(sc), W = 230, H = 72, ex = FW + F_END3 + P.back * 0.55, ey = P.top + 58;
			const face = own(new THREE.Mesh(new THREE.PlaneGeometry(W, H), ownMat(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))), true);
			face.position.set(ex - 2.2, ey, FH / 2); face.rotation.y = -Math.PI / 2; st.add(face);
			accBox3(main, ex + 2, ey, FH / 2, 4, H + 8, W + 8, [ 0.08, 0.09, 0.1 ]);   // the screen's housing
			for (const z of [ FH / 2 - W * 0.35, FH / 2 + W * 0.35 ]) { accBox3(main, ex + 4, (ey - H / 2) / 2, z, 4, ey - H / 2, 4, [ 0.32, 0.34, 0.37 ]); }   // its legs
			G3.screen = { cv: sc, tex, key: "" };
		}
		if (stands) {
			// The ground's name, white on black, across the far side.
			const nc = document.createElement("canvas"); nc.width = 1024; nc.height = 64;
			const ng = nc.getContext && nc.getContext("2d");
			if (ng && ng.fillText) {
				const name = matchGround().toUpperCase();
				ng.fillStyle = "#0d1216"; ng.fillRect(0, 0, 1024, 64);
				ng.fillStyle = "#39434a"; ng.fillRect(0, 0, 1024, 3); ng.fillRect(0, 61, 1024, 3);   // the board's edges
				ng.font = "900 44px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; ng.textAlign = "center"; ng.textBaseline = "middle";
				ng.fillStyle = "#eef2ec"; ng.fillText(name, 512, 34, 960);
				const sign = new THREE.Mesh(new THREE.PlaneGeometry(320, 20), new THREE.MeshBasicMaterial({ map: canvasTex3D(nc) }));
				sign.position.set(FW / 2, G3.signAt.y, G3.signAt.z);
				st.add(own(sign, true));
			}
			buildCrowd3D(st, { ring, N, nxt, isNear, aisles: aislesOf, rows: P.rows, segLen, roofed: j => !!gs.roof && (A.ring || longSide(j)), seats: seatEach ? { main, near, at } : null });
		}
		// The people round the pitch, merged into the far stand's mesh (they never move, and at TV distance a
		// box reads as a body): stewards in hi-vis behind the far and end boards, facing the crowd.
		const hsh3 = n => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
		const skins3 = [ [ 0.86, 0.66, 0.52 ], [ 0.62, 0.44, 0.33 ], [ 0.36, 0.24, 0.17 ], [ 0.74, 0.55, 0.42 ] ];
		// Hi-vis yellow, or orange in front of a home crowd in yellow, where yellow would vanish into the stand.
		const vest3 = club[0] > 0.35 && club[1] > club[0] * 0.45 && club[2] < club[1] * 0.4 ? [ 1, 0.36, 0.04 ] : [ 0.78, 0.92, 0.08 ];
		const roundG = { cap: new THREE.CapsuleGeometry(1, 1, 3, 10), ball: new THREE.SphereGeometry(1, 12, 9) };
		// One rounded part of him: the shape stretched to its size and set in his own frame (ox to his side, oz ahead).
		const part3 = (x, z, fx, fz) => (g, ox, oy, oz, sx, sy, sz, c, rz = 0) => {
			box3Init();
			M3.m.compose(M3.p.set(x + fz * ox + fx * oz, oy, z - fx * ox + fz * oz), M3.q.setFromEuler(M3.e.set(0, Math.atan2(fx, fz), rz, "YXZ")), M3.s.set(sx, sy, sz));
			accGeo3(main, roundG[g], c, M3.m);
		};
		const steward3 = (x, z, fx, fz, n) => {
			const p = part3(x, z, fx, fz), skin = skins3[Math.floor(hsh3(n) * 4)], vest = vest3, dark = [ 0.07, 0.08, 0.1 ], hair = [ [ 0.04, 0.03, 0.025 ], [ 0.12, 0.08, 0.05 ], [ 0.3, 0.29, 0.28 ] ][Math.floor(hsh3(n + 0.5) * 3)];
			for (const sd of [ -1, 1 ]) {
				p("cap", sd * 1.15, 7, 0, 1.15, 4.7, 1.2, dark);                                 // the legs
				p("cap", sd * 3.5, 18.7, 0.1, 0.85, 3.3, 0.95, dark, sd * 0.1);                  // the arms
				p("ball", sd * 3.95, 13.4, 0.2, 0.7, 0.95, 0.7, skin);
			}
			p("cap", 0, 18.6, 0, 3.0, 3.9, 1.95, vest);                                          // the vest
			p("cap", 0, 16.4, 0, 3.04, 0.42, 2.0, [ 0.8, 0.82, 0.84 ]);                          // its reflective band
			p("cap", 0, 24.9, 0, 0.95, 1, 0.95, skin);
			p("ball", 0, 27.8, 0, 1.6, 2.0, 1.75, skin);                                         // the head, the hair over the back of it
			p("ball", 0, 28.3, -0.2, 1.72, 1.85, 1.8, hair);
		};
		{
			const nS = Math.max(4, Math.round(FW / 120));
			for (let k = 0; k < nS; k++) { steward3(40 + (FW - 80) * (k + 0.2 + 0.6 * hsh3(k + 1)) / nS, -19, 0, -1, k); }
			for (const [ ex, fx ] of [ [ -NET - 19, -1 ], [ FW + NET + 19, 1 ] ]) {
				for (let k = 0; k < 4; k++) { steward3(ex, FH * (k + 0.5) / 4, fx, 0, k + 40 + fx); }
			}
			roundG.cap.dispose(); roundG.ball.dispose();
		}
		// The photographers and a TV camera at each end: where each one goes, how he sits and what he shoots with.
		// They are the footballers' own body, posed and baked into one still mesh an end when the body arrives (41,
		// crewInto3D). Along the goal line from just outside the posts toward the corner, between the line and the
		// boards, each turned to the goalmouth; a TV camera on a tripod further back on one side.
		{
			const crew = [], gwH = (GOAL_B - GOAL_T) / 2, per = gfxLevel === "light" ? 2 : 4, step = Math.min(36, (FH / 2 - 236 - gwH) / 3.3 + 30);
			for (const [ x0, out ] of [ [ 0, -1 ], [ FW, 1 ] ]) {
				const end = out < 0 ? 0 : 1, aim = [ x0 - out * 130, FH / 2 ];
				for (const sd of [ -1, 1 ]) {
					for (let k = 0; k < per; k++) {
						const n = k * 7 + (sd + 1) * 3 + end * 31, h = hsh3(n + 0.5);
						const x = x0 + out * (7 + 16 * hsh3(n + 2.5)), z = FH / 2 + sd * (gwH + 17 + k * step + 7 * hsh3(n + 4.5));
						const tx = aim[0] + (hsh3(n + 6.5) - 0.5) * 60, tz = aim[1] + (hsh3(n + 8.5) - 0.5) * 120;
						crew.push({ end, x, z, dir: Math.atan2(tz - z, tx - x), kind: h < 0.45 ? "kneel" : h < 0.85 ? "stool" : "sit", seed: n });
					}
				}
				if (gfxLevel !== "light") {
					// the TV camera: on the side of the goal away from the big screen's corner, back near the boards
					const sd = end ? 1 : -1, x = x0 + out * 33, z = FH / 2 + sd * (gwH + 17 + 1.5 * step);
					crew.push({ end, x, z, dir: Math.atan2(FH / 2 - z, x0 - out * 60 - x), kind: "tv", seed: 90 + end });
				}
			}
			st.userData.crewAt = crew;
		}
		// The four merged meshes: the stands and roof (lit), the lamps and lit windows (unlit), each
		// in a far and a near part, plus the stays and the floodlights' glow.
		// In the rain the seats, steps and roofs are wet: darker, with a gloss that catches the lights.
		const solid = ownMat(cond.wet
			? new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0xd2d4d6, specular: cond.wet > 1 ? 0x4c545c : 0x3a4148, shininess: 55 })
			: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
		const bright = ownMat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
		const mMain = meshAcc3(main, solid), mNear = meshAcc3(near, solid), mLamp = meshAcc3(lamp, bright), mNearLamp = meshAcc3(nearLamp, bright);
		const mHills = meshAcc3(hills, ownMat(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
		for (const m of [ mMain, mNear, mLamp, mNearLamp, mHills ]) { if (m) { st.add(m); } }
		if (mNear) { G3.nearRoof.push(mNear); }
		if (mNearLamp) { G3.nearRoof.push(mNearLamp); }
		G3.nearStand = mNear;
		const stays = (pts, isNearSide) => {
			if (!pts.length) { return; }
			const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
			const l = own(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x59626b })), true);
			st.add(l); if (isNearSide) { G3.nearRoof.push(l); }
		};
		stays(lines, false); stays(nearLines, true);
		const glowPts = (pts, isNearSide) => {
			if (!pts.length || !G3.glowTex) { return; }
			const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
			const haze = cond.fog ? 1.9 : cond.wet || cond.snow ? 1.45 : 1;   // the wet air (or the snow) catches the light: a wider halo
			const p = own(new THREE.Points(g, new THREE.PointsMaterial({ map: G3.glowTex, color: new THREE.Color(...wetLampCol3), size: (roofLights ? 110 : 260) * haze * (Q.glare || 1), sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75, fog: false })), true);
			st.add(p); if (isNearSide) { G3.nearRoof.push(p); }
		};
		glowPts(glow, false); glowPts(nearGlow, true);
		// At night, Medium and High: a broad bloom round the lamps, every few lamps along a roof (one draw call a side).
		const bloom = (pts, isNearSide) => {
			if (!pts.length || !G3.haloTex || !Q.bloom || cond.ko === "day") { return; }
			const n = pts.length / 3, step = Math.max(1, Math.round(n / 40)), cs = [];
			for (let i = 0; i < n; i += step) { cs.push(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); }
			const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
			g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
			g.setAttribute("aC", new THREE.InstancedBufferAttribute(new Float32Array(cs), 3)); g.instanceCount = cs.length / 3;
			const haze = cond.fog ? 1.6 : cond.wet || cond.snow ? 1.3 : 1;
			const mat = new THREE.ShaderMaterial({
				uniforms: { map: { value: G3.haloTex }, uSize: { value: (roofLights ? 330 : 820) * haze * (step > 1 ? 1.15 : 1) }, uCol: { value: new THREE.Color(...wetLampCol3).multiplyScalar(roofLights ? 0.3 : 0.42) } },
				vertexShader: "attribute vec3 aC; uniform float uSize; varying vec2 vUv; void main () { vUv = uv; vec4 mv = viewMatrix * vec4(aC, 1.0); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; }",
				fragmentShader: "uniform sampler2D map; uniform vec3 uCol; varying vec2 vUv; void main () { float a = texture2D(map, vUv).a; gl_FragColor = vec4(uCol * a, 1.0); }",
				blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false
			});
			const m = own(new THREE.Mesh(g, mat), true); m.frustumCulled = false; m.renderOrder = 2;
			base.dispose = () => {};
			st.add(m); if (isNearSide) { G3.nearRoof.push(m); }
		};
		bloom(glow, false); bloom(nearGlow, true);
		// At night, Medium and High, at grounds lit from pylons: the light in the air under each bank, a faint
		// cone of haze down toward its quarter of the pitch. Soft all round (no edge: it fades along its length,
		// at the lamp and toward its sides, as seen from the camera), barely there on a clear night, plainer
		// in rain, snow or fog, where the air is full of drops to catch it. One draw call a side.
		const beams = (pts, isNearSide) => {
			if (!pts.length || roofLights || !Q.bloom || cond.ko === "day") { return; }
			const pos = [], nor = [], tt = [], idx = [], cone = new THREE.CylinderGeometry(9, 150, 1, 20, 6, true), cp = cone.attributes.position, cn = cone.attributes.normal;
			const Mb = new THREE.Matrix4(), Nb = new THREE.Matrix3(), Vb = new THREE.Vector3(), Yb = new THREE.Vector3(0, 1, 0), Qb = new THREE.Quaternion();
			for (let i = 0; i < pts.length; i += 3) {
				const a = Vb.set(pts[i], pts[i + 1], pts[i + 2]).clone(), aim = new THREE.Vector3(FW / 2 + (a.x < FW / 2 ? -1 : 1) * FW * 0.22, 0, FH / 2 + (a.z < FH / 2 ? -1 : 1) * FH * 0.2);
				const dir = aim.clone().sub(a), L = dir.length() * 0.8;
				Qb.setFromUnitVectors(Yb, dir.normalize().negate());   // the cylinder's top (narrow end) at the lamp
				Mb.compose(a.clone().addScaledVector(dir, -L / 2), Qb, new THREE.Vector3(1, L, 1)); Nb.getNormalMatrix(Mb);
				const b = pos.length / 3;
				for (let k = 0; k < cp.count; k++) {
					Vb.fromBufferAttribute(cp, k); tt.push(0.5 - Vb.y); Vb.applyMatrix4(Mb); pos.push(Vb.x, Vb.y, Vb.z);
					Vb.fromBufferAttribute(cn, k).applyMatrix3(Nb).normalize(); nor.push(Vb.x, Vb.y, Vb.z);
				}
				for (let k = 0; k < cone.index.count; k++) { idx.push(b + cone.index.getX(k)); }
			}
			cone.dispose();
			const g = new THREE.BufferGeometry();
			g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aT", new THREE.Float32BufferAttribute(tt, 1)); g.setIndex(idx);
			const k = cond.fog ? 0.2 : cond.snow ? 0.15 : cond.wet ? 0.14 : 0.07;
			const mat = new THREE.ShaderMaterial({
				uniforms: { uCol: { value: new THREE.Color(...wetLampCol3).multiplyScalar(k) } },
				vertexShader: "attribute float aT; varying float vT; varying vec3 vN, vV; void main () { vT = aT; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
				fragmentShader: "uniform vec3 uCol; varying float vT; varying vec3 vN, vV; void main () { float e = abs(dot(normalize(vN), normalize(vV))); float a = smoothstep(0.0, 0.4, e) * smoothstep(0.0, 0.12, vT) * pow(1.0 - vT, 1.6); gl_FragColor = vec4(uCol * a, 1.0); }",
				blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide, fog: false
			});
			const m = own(new THREE.Mesh(g, mat), true); m.renderOrder = 1;
			st.add(m); if (isNearSide) { G3.nearRoof.push(m); }
		};
		beams(glow, false); beams(nearGlow, true);
		// The wet pitch reflects these lamps: up to eight, spread along the lists.
		const lampsAll = [ ...glow, ...nearGlow ], nL = lampsAll.length / 3;
		wetLamps3().forEach((v, i) => { if (nL) { const k = Math.floor((i + 0.5) * nL / 8) * 3; v.set(lampsAll[k], lampsAll[k + 1], lampsAll[k + 2]); } else { v.set(0, -1e4, 0); } });
		// 3. The goals: frames merged into one mesh, and the nets (both in one mesh) with give. Round-cornered
		// elliptical posts and bar in gloss white, lit (a flat unlit white read as a cut-out strip), on a socket in
		// the turf; behind them the frame that holds the net: a bar along the grass each side and across the back,
		// a rear upright each side, and a stay from its top forward to the bar, under the edge of the roof.
		const cb = 55 * Z3, bb = cb * 0.72, gmid = (GOAL_T + GOAL_B) / 2, gw = GOAL_B - GOAL_T;
		const frame = acc3(), M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), V = new THREE.Vector3(), Vy = new THREE.Vector3(), Sc = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
		const post = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true), thin = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), knob = new THREE.SphereGeometry(1, 14, 10);
		const put = (geo, x, y, z, len, rx) => { M.compose(V.set(x, y, z), Qn.setFromEuler(E.set(rx, 0, 0)), Sc.set(1, len, 1)); accGeo3(frame, geo, "#f7faf5", M); };
		const PW = 1.45, PD = 1.2, white = "#f4f6f2", steel = "#dfe3e0", sock = "#5d635f";
		// a tube from a to b, radius r (rd: the depth, for the ellipse; along x)
		const tube = (geo, a, b, r, col, rd = r) => {
			V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = V.length() || 1;
			Qn.setFromUnitVectors(Vy.set(0, 1, 0), V.divideScalar(L));
			M.compose(V.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Qn, Sc.set(rd, L, r)); accGeo3(frame, geo, col, M);
		};
		const ball3 = (p, rx, ry, rz, col) => { M.compose(V.set(p[0], p[1], p[2]), Qn.identity(), Sc.set(rx, ry, rz)); accGeo3(frame, knob, col, M); };
		for (const left of [ true, false ]) {
			const x0 = left ? 0 : FW, out = left ? -1 : 1, xb = x0 + out * NET;
			for (const y of [ GOAL_T, GOAL_B ]) {
				tube(post, [ x0, 0, y ], [ x0, cb, y ], PW, white, PD);                                     // the post
				ball3([ x0, cb, y ], PD, PW, PW, white);                                                    // the rounded corner
				ball3([ x0, 0, y ], PD + 0.3, 0.2, PW + 0.3, sock);   // its socket in the turf
				{
					const r0 = 0.62, g0 = [ x0 + out * (PD + 0.4), r0, y ], g1 = [ xb, r0, y ], u1 = [ xb, bb - 2.2, y ], t0 = [ x0 + out * (PD + 0.6), cb - 0.9, y ];
					tube(thin, g0, g1, r0, steel); ball3(g1, r0, r0, r0, steel);                               // along the grass
					tube(thin, g1, u1, 0.72, steel); ball3(u1, 0.72, 0.72, 0.72, steel);                        // the rear upright
					for (let k = 0, a = null; k <= 14; k++) {                                                   // the stay to the bar: one smooth bow, the net's edge along it
						const u = k / 14, p = [ x0 + out * (1.6 + (NET - 1.6) * u), netTop3(u, cb, bb), y ];
						if (a) { tube(thin, a, p, 0.62, steel); ball3(p, 0.62, 0.62, 0.62, steel); }
						a = p;
					}
					tube(thin, [ x0 + out * PD * 0.6, cb - 0.6, y ], t0, 0.5, steel);                          // its bracket
				}
			}
			tube(post, [ x0, cb, GOAL_T ], [ x0, cb, GOAL_B ], PW, white, PD);                             // the crossbar
			tube(thin, [ xb, bb - 2.2, GOAL_T ], [ xb, bb - 2.2, GOAL_B ], 0.72, steel);                   // the rear bar
			tube(thin, [ xb, 0.62, GOAL_T ], [ xb, 0.62, GOAL_B ], 0.62, steel);                           // the ground bar at the back
		}
		// The corner flags, as the TV camera draws them: a thin white pole (1.5 m) and a yellow flag
		// pointing in along the goal line. On Medium/High replaced by assets/sculta/corner-flag.glb.
		if (gfxLevel === "light") {
			const flagGeo = new THREE.BoxGeometry(11 * Z3, 7 * Z3, 0.5), flagH = 34 * Z3;
			for (const [ fx, d ] of [ [ 0, 1 ], [ FW, -1 ] ]) {
				for (const fz of [ 0, FH ]) {
					put(thin, fx, flagH / 2, fz, flagH, 0);
					M.compose(V.set(fx + d * 5.5 * Z3, flagH - 3.5 * Z3, fz), Qn.identity(), Sc.set(1, 1, 1)); accGeo3(frame, flagGeo, "#f2b52e", M);
				}
			}
			flagGeo.dispose();
		}
		post.dispose(); thin.dispose(); knob.dispose();
		// Lit, with a little light of its own so it stays white at night, and a gloss that catches the floodlights.
		st.add(meshAcc3(frame, ownMat(new THREE.MeshPhongMaterial({ vertexColors: true, emissive: 0x3a3c3a, specular: 0x666666, shininess: 70 }))));
		buildNets3D(st, cb, bb, gw);
		// Soft contact shadows on the grass under the goal frames and the crew behind them (one draw call).
		if (G3.softTex) {
			const sh = [];   // [ x, z, length along x, width along z ]
			for (const [ x0, out ] of [ [ 0, -1 ], [ FW, 1 ] ]) {
				for (const y of [ GOAL_T, GOAL_B ]) { sh.push([ x0, y, 7, 7 ], [ x0 + out * NET / 2, y, NET + 4, 4 ]); }
				sh.push([ x0 + out * NET, gmid, 5, gw + 4 ], [ x0 + out * NET * 0.55, gmid, NET * 1.1, gw * 0.9 ]);
			}
			for (const c of st.userData.crewAt || []) { if (c.kind === "tv") { sh.push([ c.x + Math.cos(c.dir) * 3, c.z + Math.sin(c.dir) * 3, 17, 15 ]); } else { sh.push([ c.x + Math.cos(c.dir) * 3, c.z + Math.sin(c.dir) * 3, 15, 13 ]); } }
			const mS = new THREE.InstancedMesh(G3.geo.shadow, new THREE.MeshBasicMaterial({ color: 0x000000, map: G3.softTex, transparent: true, opacity: 0.38, depthWrite: false }), sh.length);
			sh.forEach(([ x, z, lx, lz ], i) => { M.compose(V.set(x, 0.18, z), Qn.identity(), Sc.set(lx / 2, 1, lz / 2)); mS.setMatrixAt(i, M); });
			mS.userData.matOnly = true; mS.renderOrder = -1;
			st.add(mS);
		}
		// 4. The dugouts, sunk in front of the near stand.
		const dw = 190 * Math.sqrt(S);
		for (const cx of [ FW / 2 - dw * 0.62 - 20, FW / 2 + dw * 0.62 + 20 ]) {
			const dug = new THREE.Mesh(G3.geo.box, mat3D("#0c1214", false));
			dug.scale.set(dw, 13, 10); dug.position.set(cx, 6.5, FH + F_SIDE3 + 12); st.add(dug);
			const roof = new THREE.Mesh(G3.geo.box, new THREE.MeshBasicMaterial({ color: 0x8cb4c8, transparent: true, opacity: 0.35 }));
			// (over the back of the bay only: reaching out over the bench and the technical area at waist height, it cut
			// through the men there, and its tint on them looked as if their bodies were see-through)
			roof.scale.set(dw + 6, 1.2, 8.5); roof.position.set(cx, 14, FH + F_SIDE3 + 13.75); st.add(ownMat(roof));
			// The bench the substitutes sit on, under the canopy: on Light a plain bench; otherwise padded seats (with the kit, below).
			G3.nearRoof.push(dug, roof); dug.userData.dugout = cx;
			if (gfxLevel === "light") {
				const seat = new THREE.Mesh(G3.geo.box, mat3D("#2b323b", false));
				seat.scale.set(dw - 6, 1.6, 6); seat.position.set(cx, 7, FH + F_SIDE3 + 5); st.add(seat); G3.nearRoof.push(seat);
			}
		}
		// 4a. The match-day kit (Polyfork models, above, and the VAR review monitor), at true size: water crates in front of each dugout and
		// kit bags under its canopy; a crate at each end of the far warm-up strip; and behind the goals, between
		// the ball kid by the corner and the photographers, a ball bin, the goal-net trolley, the stretcher and the
		// ball cart, each only where it fits (on the smallest pitch the photographers fill the ends).
		const adFrames3 = [];
		if (gfxLevel !== "light") {
			const Km = 55 * Z3 / 2.44;
			const near = [], far = [ [ "crate", 36, -6, 0.3 ], [ "crate", FW - 36, -6, -0.4 ] ];
			// Corner flags (pole at exact pitch corners, flag flying inward along the goal line).
			for (const [ fx, d, ry ] of [ [ 0, 1, 0 ], [ FW, -1, Math.PI ] ]) {
				for (const fz of [ 0, FH ]) { far.push([ "cornerflag", fx + d * 0.205 * Km, fz, ry ]); }
			}
			// Ball-kid stools with spare footballs on tees beside each ball-kid station.
			for (const u of [ 0.17, 0.3, 0.7 ]) { far.push([ "ballstool", FW * u + 10, -10.5, 0 ]); }
			for (const u of [ 0.14, 0.86 ]) { far.push([ "ballstool", FW * u + 10, FH + 10.5, Math.PI ]); }
			for (const v of [ 0.1, 0.9 ]) {
				const off = v < 0.5 ? -10 : 10;
				far.push([ "ballstool", -28, FH * v + off, Math.PI / 2 ], [ "ballstool", FW + 28, FH * v + off, -Math.PI / 2 ]);
			}
			// Proper players' tunnel in the middle of the near stand between the dugouts.
			near.push([ "tunnel", FW / 2, FH + F_SIDE3 - 0.35 * Km, Math.PI ]);
			for (const cx of [ FW / 2 - dw * 0.62 - 20, FW / 2 + dw * 0.62 + 20 ]) {
				near.push([ "crate", cx - dw / 2 + 8, FH + 9, 0.25 ], [ "crate", cx + dw / 2 - 8, FH + 9, -0.2 ], [ "bag", cx - dw * 0.28, FH + F_SIDE3 - 4, 0.1 ], [ "bag", cx + dw * 0.3, FH + F_SIDE3 - 4, Math.PI - 0.15 ]);
			}
			// In each dugout a row of padded seats in pairs (the bench sits on them: two of its men at 13 and two at 39 from
			// the middle), and at the end away from the tunnel a water cooler and the tactics board on its easel.
			for (const cx of [ FW / 2 - dw * 0.62 - 20, FW / 2 + dw * 0.62 + 20 ]) {
				for (let k = 0; 18 * k + 18 <= (dw - 60) / 2; k++) { for (const sg of [ -1, 1 ]) { near.push([ "dugseats", cx + sg * (9 + 18 * k), FH + F_SIDE3 + 1, Math.PI ]); } }
				const out = cx < FW / 2 ? -1 : 1;
				near.push([ "dugkit", cx + out * (dw / 2 - 14), FH + F_SIDE3 + 2, Math.PI ]);
			}
			const lo = FH * 0.1 + 14, hi = FH / 2 - 242, mid = (lo + hi) / 2;   // past the ball kid, short of the outermost photographer
			for (const [ n, x, top, len, ry ] of [ [ "bin", -26, true, 9, 0.2 ], [ "trolley", -26, false, 25, Math.PI / 2 ], [ "stretcher", FW + 26, true, 33, Math.PI / 2 ], [ "cart", FW + 26, false, 17, -Math.PI / 2 ] ]) {
				if (hi - lo >= len + 6) { far.push([ n, x, top ? mid : FH - mid, ry ]); }
			}
			// The substitutes' warm-up kit: a line of flat disc cones along each side's run on the far strip (x 50 to
			// 230 from its corner, between the run and the boards), and by that corner, behind the goal line and short
			// of the ball kid, a mini goal, slalom poles, tall cones and a bag of balls, facing the pitch.
			far.push([ "warmcones", 140, -10.8, 0 ], [ "warmcones", FW - 140, -10.8, 0 ], [ "warmkit", -20, 35, Math.PI / 2 ], [ "warmkit", FW + 20, 35, -Math.PI / 2 ]);
			// A camera tower behind each goal, in the gap between the end boards and the stand (its deck overhangs both),
			// toward opposite corners, lens to the pitch; and a parabolic microphone a little way along from each near corner flag (beside it, it stood next to the
			// corner taker in the TV picture), on the strip in front of the near boards, dish to the play.
			const xT = -(NET + 12 + F_END3) / 2;
			far.push([ "camtower", xT, FH * 0.22, Math.PI / 2 ], [ "camtower", FW - xT, FH * 0.78, -Math.PI / 2 ], [ "micdish", 120, FH + 8, Math.PI ], [ "micdish", FW - 120, FH + 8, Math.PI ]);
			far.push([ "railtrack", FW / 2, -8.5, 0 ], [ "raildolly", FW / 2, -8.5, 15 ]);   // the rail camera on the far strip, between the ball kids at 0.3 and 0.7 of the line, behind the assistant's run (15 m each way)
			near.push([ "var", FW / 2 + 36, FH + 7, Math.PI ]);   // the referee's review monitor, pitch-side just past the tunnel, screen to the pitch
			// Behind one far corner, outside the bowl, the ground's landmark: a brick clock tower, a scoreboard on legs or
			// a modern totem with a clock, and which corner, fixed for each ground (gs.landmark). The scoreboard and the
			// totem carry the big screen's picture too (propsInto3D).
			{
				// (behind the far stand where its corner begins to turn: clear of the corner pylons and buildings)
				const lm = gs.landmark || 0, sgn = lm < 3 ? -1 : 1, ax = FW / 2 + F_END3, az = FH / 2 + F_SIDE3, r0 = Math.min(A.rc, az - 20, ax - 20);
				far.push([ [ "clocktower", "scoreboard", "totem" ][lm % 3], FW / 2 + sgn * (ax - r0), FH / 2 - az - P.back - 75, -sgn * 0.35 ]);
			}
			far.push(...trussFar3, ...pylonFar3, ...accentFar3); near.push(...trussNear3, ...pylonNear3, ...accentNear3);
			if (gantry3) { near.push([ "gantry", FW / 2, gantry3.z, Math.PI, gantry3.y ]); }   // the TV gantry, cameras to the pitch (its rods are in the stand)
			st.userData.propsAt = { near, far };
		}
		// 4b. LED advertising boards all round the pitch, with gaps for the dugouts: invented sponsors (no real
		// brand) on dark panels, lit from behind (not tone mapped, so they glow), a fine grid of LEDs over
		// them, and every few seconds the panels roll on to the next sponsor (a texture offset, nothing
		// allocated). Medium and High at night: their light spills on to the grass in front of them.
		const ac = document.createElement("canvas"); ac.width = 2048; ac.height = 96;
		const ag = ac.getContext && ac.getContext("2d");
		if (ag) {
			// The ground's own words (in the country's language) are kept for two panels in eight.
			const words = gs.words || [ "FLOODLIT", "MATCHDAY", "LIGA", "KICK OFF", "PREMIER", "NIGHT GAME", "90 MINUTOS", "GOL" ];
			const nc = (gs.natCols || [ "#c8102e" ]).find(c => lum(c) < 0.75 && lum(c) > 0.04) || "#c8102e";
			const home = KITS[homeSide].outfield, homeInk = lum(home) < 0.3 ? "#ffffff" : "#0b0f12";
			const panels = [
				[ BOARD_ADS3[0], "#0a1a33", "#5fd0ff" ], [ BOARD_ADS3[1], "#f4f6f8", "#101820" ], [ words[0], home, homeInk ], [ BOARD_ADS3[2], "#111111", "#f2b52e" ],
				[ BOARD_ADS3[3], "#0d3b2a", "#d8ff6a" ], [ BOARD_ADS3[4], nc, lum(nc) < 0.45 ? "#ffffff" : "#0b0f12" ], [ words[3], home, homeInk ], [ BOARD_ADS3[5], "#2a0a3a", "#ff7ad9" ]
			];
			panels.forEach(([ txt, bgc, fg ], i) => {
				const x0 = i * 256, gr = ag.createLinearGradient(0, 0, 0, 96);
				gr.addColorStop(0, bgc); gr.addColorStop(1, mixHex3(bgc, "#000000", 0.35));
				ag.fillStyle = gr; ag.fillRect(x0, 0, 256, 96);
				ag.fillStyle = fg; ag.fillRect(x0 + 10, 12, 6, 72);   // a sponsor's bar
				ag.font = "800 46px 'Big Shoulders Display', 'Arial Narrow', Arial, sans-serif"; ag.textAlign = "center"; ag.textBaseline = "middle";
				ag.fillText(String(txt).toUpperCase(), x0 + 134, 50, 220);
			});
			// The LEDs: a dark grid every few pixels, fine enough to read as a screen close up and vanish by distance.
			ag.fillStyle = "rgba(0, 0, 0, 0.28)";
			for (let x = 0; x < 2048; x += 4) { ag.fillRect(x, 0, 1, 96); }
			for (let y = 0; y < 96; y += 4) { ag.fillRect(0, y, 2048, 1); }
			const tex = canvasTex3D(ac); tex.wrapS = THREE.RepeatWrapping;
			G3.boardTex = tex;
			const boardMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(cond.ko === "day" ? 0.92 : 1.12, cond.ko === "day" ? 0.92 : 1.12, cond.ko === "day" ? 0.92 : 1.12) });
			const spill = Q.bloom && cond.ko !== "day" ? acc3() : null;
			let first = true;
			const backsAll = acc3(), backsN = acc3();   // 3D LED cabinet housing behind each board run (real depth, top rubber bumper, end caps); backsN: the near side's
			// The near side's boards go with the near stand: when the camera sits up there (the TV gantry) it would
			// only see their grey backs, a flat bar along the foot of the picture across the near assistant.
			const adFramesN = [];
			const cabCol = cond.ko === "day" ? (cond.wet ? [ 0.24, 0.27, 0.26 ] : [ 0.30, 0.32, 0.31 ]) : (cond.wet ? [ 0.10, 0.12, 0.13 ] : [ 0.12, 0.14, 0.16 ]);
			const capCol = cabCol.map(v => v * 0.72);
			const KmB = 55 * Z3 / 2.44;
			const board = (a0, a1, fixed, ry, alongX) => {
				const w = a1 - a0;
				if (w < 24) { return; }
				// A whole number of panels on every run of boards, starting on a panel's edge, so a gap
				// (the dugouts, the tunnel, the corners) never cuts a word in half.
				const geo = new THREE.PlaneGeometry(w, 16), uv = geo.attributes.uv, n = Math.max(1, Math.round(w / 37.5)), c0 = ((Math.round(a0 / 37.5) % 8) + 8) % 8;
				for (let i = 0; i < uv.count; i++) { uv.setX(i, (c0 + uv.getX(i) * n) / 8); }
				const m = new THREE.Mesh(geo, boardMat);
				if (alongX) { m.position.set(a0 + w / 2, 8, fixed); } else { m.position.set(fixed, 8, a0 + w / 2); }
				m.rotation.y = ry;
				m.userData.ownGeo = true; m.userData.ownMat = first; first = false;
				st.add(m);
				const nearRun = alongX && fixed > FH / 2, backs = nearRun ? backsN : backsAll;
				if (nearRun) { G3.nearRoof.push(m); m.visible = G3.showNear !== false; }
				{
					const sgn = alongX ? (fixed < FH / 2 ? -1 : 1) : (fixed < FW / 2 ? -1 : 1), d = 4.2 * sgn, h = 16.4;
					const q = (a, y, o) => (alongX ? [ a, y, fixed + o ] : [ fixed + o, y, a ]);
					const outN = alongX ? [ 0, 0, sgn ] : [ sgn, 0, 0 ];
					accQuad3(backs, q(a0, 0, d), q(a1, 0, d), q(a1, h, d), q(a0, h, d), cabCol, outN);                      // rear casing
					accQuad3(backs, q(a0, h, 0), q(a1, h, 0), q(a1, h, d), q(a0, h, d), capCol, [ 0, 1, 0 ]);              // top bumper cap
					accQuad3(backs, q(a0, 0, 0), q(a0, 0, d), q(a0, h, d), q(a0, h, 0), cabCol, alongX ? [ -1, 0, 0 ] : [ 0, 0, -1 ]);   // start end cap
					accQuad3(backs, q(a1, 0, 0), q(a1, 0, d), q(a1, h, d), q(a1, h, 0), cabCol, alongX ? [ 1, 0, 0 ] : [ 0, 0, 1 ]);     // finish end cap
					if (gfxLevel !== "light") {
						const nf = Math.max(1, Math.round(w / 120));
						for (let k = 0; k < nf; k++) {
							const a = a0 + (k + 0.5) * w / nf, fz = fixed + sgn * 0.27 * KmB;
							(nearRun ? adFramesN : adFrames3).push([ "adframe", alongX ? a : fz, alongX ? fz : a, ry ]);
						}
					}
				}
				if (spill) {
					// a strip of light on the grass, from the foot of the board out toward the pitch
					const d = 22, inX = alongX ? 0 : (fixed < 0 ? 1 : -1), inZ = alongX ? (fixed < 0 ? 1 : -1) : 0;
					const p = (a, o) => (alongX ? [ a, 0.3, fixed + inZ * o ] : [ fixed + inX * o, 0.3, a ]);
					accQuad3(spill, p(a0, 0.5), p(a1, 0.5), p(a1, d), p(a0, d), [ 0, 0, 0 ]);
				}
			};
			board(-F_END3 + 16, FW + F_END3 - 16, -12, 0, true);
			const gaps = [ FW / 2 - dw * 0.62 - 20, FW / 2 + dw * 0.62 + 20 ].map(cx => [ cx - dw / 2 - 6, cx + dw / 2 + 6 ]);
			board(-F_END3 + 16, gaps[0][0], FH + 12, Math.PI, true); board(gaps[0][1], FW / 2 - 20, FH + 12, Math.PI, true); board(FW / 2 + 20, gaps[1][0], FH + 12, Math.PI, true); board(gaps[1][1], FW + F_END3 - 16, FH + 12, Math.PI, true);   // a gap for the tunnel
			board(-6, FH + 6, -NET - 12, Math.PI / 2, false); board(-6, FH + 6, FW + NET + 12, -Math.PI / 2, false);
			for (const [ acc, isNear ] of [ [ backsAll, false ], [ backsN, true ] ]) {
				if (!acc.pos.length) { continue; }
				const bm = meshAcc3(acc, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
				if (bm) { bm.userData.ownMat = true; st.add(bm); if (isNear) { G3.nearRoof.push(bm); bm.visible = G3.showNear !== false; } }
			}
			if (st.userData.propsAt) { st.userData.propsAt.far.push(...adFrames3); st.userData.propsAt.near.push(...adFramesN); }
			// Behind the near boards a concrete surround runs to the stand (the camera saw bare land there,
			// a flat band along the bottom of the picture where the near stand is left out). At night it was near black
			// and read as a letterbox bar under the near touchline; it is a grey-green concrete by night too, lightest by
			// the boards and darker toward the stand, so it reads as ground running back under the stand.
			{
				const day = cond.ko === "day", w = FW + 2 * F_END3 + 600, d = 240, geo = new THREE.PlaneGeometry(w, d, 1, 12), pa = geo.attributes.position, col = [];
				for (let i = 0; i < pa.count; i++) { const k = 1.12 - 0.5 * smooth3(clamp((d / 2 - pa.getY(i)) / 140, 0, 1)); col.push(k, k, k); }   // (local y d/2: the boards' side)
				geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
				const sur = own(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, color: day ? (cond.wet ? 0x3e4441 : 0x4d534d) : (cond.wet ? 0x3a403c : 0x454c46) })), true);
				sur.rotation.x = -Math.PI / 2; sur.position.set(FW / 2, 0.15, FH + 13 + d / 2);
				st.add(sur);
			}
			if (spill && spill.pos.length) {
				// Brightest at the board, fading out over the grass: the fade is the strip's own depth (uv.y).
				const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(spill.pos, 3));
				const fade = new Float32Array(spill.pos.length / 3);
				for (let i = 0; i < fade.length; i++) { fade[i] = [ 1, 1, 0, 1, 0, 0 ][i % 6]; }   // each quad (a, b, c, a, c, d): a and b at the board, c and d out on the grass
				g.setAttribute("aF", new THREE.BufferAttribute(fade, 1));
				const sm = new THREE.ShaderMaterial({
					vertexShader: "attribute float aF; varying float vF; void main () { vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
					fragmentShader: "varying float vF; void main () { gl_FragColor = vec4(vec3(0.75, 0.82, 0.95) * 0.11 * vF * vF, 1.0); }",
					blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, side: THREE.DoubleSide
				});
				st.add(own(new THREE.Mesh(g, sm), true));
			}
		}
		if (st.userData.propsAt) { loadProps3D(); }
		// 5. The night: a sky that darkens overhead, a few stars, and the floodlights lighting the players.
		const sc = document.createElement("canvas"); sc.width = 2; sc.height = 128;
		const sg = sc.getContext && sc.getContext("2d");
		if (sg) {
			const grad = sg.createLinearGradient(0, 0, 0, 128);
			const day = cond.ko === "day";
			const stops = cond.fog ? (day ? [ "#9aa1a6", "#aeb4b8", "#b4babe" ] : [ "#151a1f", "#2a3238", "#343c43" ]) : day ? (cond.snow ? [ "#6f7880", "#a0a8ae", "#d6dadd" ] : cond.wet ? [ "#454f58", "#6b7680", "#a2abb2" ] : cond.heat ? [ "#2a6fb4", "#86b3d6", "#eadbbd" ] : [ "#2f639a", "#6e9cc6", "#c3d6e4" ]) : [ "#010206", "#060b11", "#121d26" ];
			grad.addColorStop(0, stops[0]); grad.addColorStop(0.55, stops[1]); grad.addColorStop(1, stops[2]);
			sg.fillStyle = grad; sg.fillRect(0, 0, 2, 128);
			const sky = new THREE.Mesh(new THREE.SphereGeometry(FH * 9, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.MeshBasicMaterial({ map: tex3D(sc), side: THREE.BackSide, fog: false }));
			sky.position.set(FW / 2, -FH * 0.2, FH / 2); st.add(own(sky, true));
			// Soft clouds by day: a few billboards of blurred puffs, high and far, paler in the haze; grey in the rain.
			if (day && !cond.fog) {
				const cc = document.createElement("canvas"); cc.width = 256; cc.height = 128;
				const cg = cc.getContext && cc.getContext("2d");
				if (cg && cg.createRadialGradient) {
					let ch = 777;
					const cr = () => (ch = (ch * 48271) % 2147483647) / 2147483647;
					for (let k = 0; k < 9; k++) {
						const px = 40 + cr() * 176, py = 60 + (cr() - 0.5) * 30, pr = 26 + cr() * 30, gr = cg.createRadialGradient(px, py, 0, px, py, pr);
						gr.addColorStop(0, "rgba(255,255,255,0.75)"); gr.addColorStop(0.6, "rgba(255,255,255,0.32)"); gr.addColorStop(1, "rgba(255,255,255,0)");
						cg.fillStyle = gr; cg.fillRect(0, 0, 256, 128);
					}
					const cmat = new THREE.SpriteMaterial({ map: tex3D(cc), transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: cond.wet ? 0.6 : 0.92, color: cond.wet ? 0xaab2b8 : cond.heat ? 0xfff3e0 : 0xffffff });
					for (let k = 0; k < 12; k++) {
						const a = -Math.PI * 0.95 + cr() * Math.PI * 1.9, R = FH * (6 + cr() * 1.6), cw = FH * (1.4 + cr() * 1.6);
						const cl = new THREE.Sprite(cmat);
						cl.position.set(FW / 2 + Math.sin(a) * R, FH * (0.8 + cr() * 1.1), FH / 2 - Math.cos(a) * R);
						cl.scale.set(cw, cw * (0.32 + cr() * 0.12), 1);
						if (k === 0) { cl.userData.ownMat = true; }
						st.add(cl);
					}
				}
			}
		}
		const starPts = [];
		let sh = 12345;
		const srnd = () => (sh = (sh * 48271) % 2147483647) / 2147483647;
		for (let i = 0; i < 260; i++) {
			const a = srnd() * Math.PI * 2, e = 0.15 + srnd() * 1.3, r = FH * 8;
			starPts.push(FW / 2 + Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, FH / 2 + Math.sin(a) * Math.cos(e) * r);
		}
		const stg = new THREE.BufferGeometry(); stg.setAttribute("position", new THREE.Float32BufferAttribute(starPts, 3));
		const dayLit = cond.ko === "day";
		if (!dayLit) { st.add(own(new THREE.Points(stg, new THREE.PointsMaterial({ color: 0xdde6ff, size: 1.8, sizeAttenuation: false, fog: false })), true)); }
		// Intensities carry the factor of PI that three.js scaled in for us before r155.
		const LI = Math.PI, V2 = rv2();
		if (G3.renderer) {
			if (V2 && THREE.NeutralToneMapping !== undefined) { G3.renderer.toneMapping = THREE.NeutralToneMapping; G3.renderer.toneMappingExposure = dayLit ? 1.0 : 1.18; }   // neutral: it keeps the grass and the kits their own colours
			else if (THREE.NeutralToneMapping !== undefined) { G3.renderer.toneMapping = THREE.NeutralToneMapping; G3.renderer.toneMappingExposure = 1.08; }
		}
		G3.scene.environment = V2 ? envMap3D(dayLit) : null;
		// Colour grading (v2): a broadcast picture, a touch more contrast and colour.
		if (canvas3d) { canvas3d.style.filter = V2 ? (dayLit ? "contrast(1.07) saturate(1.12)" : "contrast(1.1) saturate(1.08)") : ""; }
		st.add(new THREE.AmbientLight(dayLit ? 0x9aa7b2 : 0x5e6a74, (dayLit ? 0.85 : 0.5) * LI));
		st.add(new THREE.HemisphereLight(dayLit ? 0x9cb9d6 : 0x46586c, dayLit ? 0x2e4a34 : 0x1e3a2a, (dayLit ? 0.7 : 0.45) * LI));
		// (v2: the shadow light is the real key, 41.) By day a softer light from the sun's own side; at night the bank
		// behind the near right corner, across from the shadow light's, so a man is lit from all four corners. (It
		// had no place set, so it shone straight down on him: white shoulders over a dark chest.)
		const key1 = new THREE.DirectionalLight(0xfff1d6, (dayLit ? 0.9 : 0.75) * LI * (V2 ? (dayLit ? 0.6 : 0.72) : 1));
		key1.position.set(dayLit ? -FW * 0.2 : FW * 1.2, FH * (dayLit ? 1.6 : 1.15), FH * 1.6); key1.target.position.set(FW / 2, 0, FH / 2);
		const key2 = new THREE.DirectionalLight(0xfff1d6, 0.45 * LI); key2.position.set(FW * 1.2, FH * 1.6, -FH * 0.5); key2.target.position.set(FW / 2, 0, FH / 2);
		st.add(key1, key1.target, key2, key2.target);
		// At night the lamps on the far side catch the players' edges, as they do on television: a cool back light.
		if (!dayLit) { const rim = new THREE.DirectionalLight(0xdce6ff, 0.42 * LI); rim.position.set(FW * 0.5, FH * 1.1, -FH * 1.6); rim.target.position.set(FW / 2, 0, FH / 2); st.add(rim, rim.target); }
		// A little haze with distance, so the far stand and roof sit back behind the pitch: thicker in the
		// heat, in rain (wet air, lit by the floodlights at night) and in snow. (There is no fog weather:
		// fog thickest of all, closing in over the pitch itself.) At night the air is a lit blue-grey, never black,
		// so the far crowd fades rather than darkens.
		const hazeCol = cond.fog ? (dayLit ? 0xb4babe : 0x343c43) : cond.snow ? (dayLit ? 0xc4cbd0 : 0x2a3036) : dayLit ? (cond.wet ? 0x8d979e : cond.heat ? 0xd9ccb0 : 0xa9bfd0) : cond.wet ? 0x1a232c : 0x0d151d;
		const hazeAt = cond.fog ? [ 0.1, 2.0 ] : cond.snow ? [ 1.1, 5 ] : cond.wet === 2 ? [ 0.9, 6 ] : cond.wet ? [ 1.1, 7.5 ] : cond.heat ? [ 1.1, 7 ] : dayLit ? [ 1.4, 9 ] : [ 1.6, 10 ];
		G3.scene.fog = new THREE.Fog(hazeCol, FH * hazeAt[0], FH * hazeAt[1]);
		G3.stadium = st;
		G3.scene.add(st);
		propsInto3D(st);   // (if the kit is not here yet, it goes in when it arrives)
		crewInto3D(st);    // (and the photographers, when the body is here)
	}
	// The nets: a sheet over the roof, the back and the sides of each goal, a knotted mesh painted on it (a
	// small repeating texture, so up close it is cord and at TV distance a fine white veil), every vertex a knot
	// that can move. The roof sags between the bar and the rear bar, the back hangs in a belly and lies a little
	// on the grass, the sides belly out. The frame and the ground hold the edges; a ball in the net pushes the
	// knots near it back and sets the net swinging, which dies away.
	function netTex3D () {
		const c = document.createElement("canvas"); c.width = c.height = 64;
		const g = c.getContext && c.getContext("2d");
		if (!g) { return null; }
		// a diamond mesh: two cords crossing in each cell, a knot where they meet
		g.strokeStyle = "rgba(255, 255, 255, 1)"; g.lineWidth = 3.6; g.lineCap = "round";
		for (const [ a, b, cc, d ] of [ [ 0, 0, 64, 64 ], [ 64, 0, 0, 64 ], [ -32, 32, 32, 96 ], [ 32, -32, 96, 32 ], [ 96, 32, 32, 96 ], [ 32, -32, -32, 32 ] ]) { g.beginPath(); g.moveTo(a, b); g.lineTo(cc, d); g.stroke(); }
		g.fillStyle = "#ffffff";
		for (const [ x, y ] of [ [ 0, 0 ], [ 64, 0 ], [ 0, 64 ], [ 64, 64 ], [ 32, 32 ] ]) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); }
		const t = new THREE.CanvasTexture(c);
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		if (G3.renderer && G3.renderer.capabilities.isWebGL2) { t.anisotropy = Math.min(8, G3.renderer.capabilities.getMaxAnisotropy()); }
		return t;
	}
	// How high the net's upper edge runs at each side, from the bar (u = 0) back to the rear upright (u = 1): a gentle bow.
	const netTop3 = (u, cb, bb) => cb - 0.9 + (bb - 2.2 - cb + 0.9) * u + 13 * u * (1 - u);
	function buildNets3D (st, cb, bb, gw) {
		const pos = [], rest = [], nrm = [], wgt = [], idx = [], goalOf = [], uv = [], CELL = 2.5;   // a diamond every 2.5 units, about 15 cm
		const panel = (g, nu, nv, su, sv, P, n) => {   // P(u, v) -> [ x, y, z ]; su, sv: its size (for the mesh); n: the way it gives
			const b = pos.length / 3;
			for (let j = 0; j <= nv; j++) {
				for (let i = 0; i <= nu; i++) {
					const p = P(i / nu, j / nv);
					pos.push(...p); rest.push(...p); nrm.push(...n); goalOf.push(g); uv.push(i / nu * su / CELL, j / nv * sv / CELL);
					wgt.push(Math.sin(Math.PI * i / nu) * Math.sin(Math.PI * j / nv));
				}
			}
			for (let j = 0; j < nv; j++) { for (let i = 0; i < nu; i++) {
				const k = b + j * (nu + 1) + i;
				idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
			} }
		};
		const cols = Math.max(12, Math.round(gw / 8)), rb = bb - 2.2;
		[ true, false ].forEach((left, g) => {
			const x0 = left ? 0 : FW, xb = left ? -NET : FW + NET, out = left ? -1 : 1, xf = x0 + out * 1.3;
			const lerp = (a, b, t) => a + (b - a) * t, s = (t) => Math.sin(Math.PI * t);
			// The roof: from just behind the crossbar back to the rear bar, sagging in the middle.
			panel(g, cols, 6, gw, Math.hypot(NET, cb - rb), (u, v) => [ lerp(xf, xb, v), netTop3(v, cb, bb) + 0.4 + 0.9 * (1 - v) - s(u) * s(v) * 7, lerp(GOAL_T, GOAL_B, u) ], [ out * 0.4, 0.9, 0 ]);
			// The back: hanging from the rear bar in a belly, the bottom lying back on the grass.
			panel(g, cols, 9, gw, rb + 3, (u, v) => {
				const lie = Math.max(0, (v - 0.88) / 0.12);
				return [ xb + out * (s(Math.min(1, v / 0.88)) * (1.6 + 1.6 * s(u)) + lie * 3.5), Math.max(0, lerp(rb + 0.4, 0, Math.min(1, v / 0.88))) + 0.25, lerp(GOAL_T, GOAL_B, u) ];
			}, [ out, 0, 0 ]);
			// The sides: from the post back, under the stay, down to the grass.
			for (const [ y, sd ] of [ [ GOAL_T, -1 ], [ GOAL_B, 1 ] ]) {
				panel(g, 10, 8, NET, cb, (u, v) => [ lerp(xf, xb, u), lerp(netTop3(u, cb, bb), 0.3, v), y + sd * (s(u) * s(v) * 1.6 + 0.5) ], [ 0, 0, sd ]);
			}
		});
		const geo = new THREE.BufferGeometry();
		geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
		geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
		geo.setIndex(idx);
		const tex = netTex3D();
		const net = new THREE.Mesh(geo, tex
			? new THREE.MeshBasicMaterial({ color: 0xf2f4f0, map: tex, transparent: true, opacity: 0.85, alphaTest: 0.02, side: THREE.DoubleSide, depthWrite: false })
			: new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.42 }));
		net.userData.ownGeo = true; net.userData.ownMat = true; net.renderOrder = 1;
		st.add(net);
		G3.nets = { net, rest: Float32Array.from(rest), nrm: Float32Array.from(nrm), wgt: Float32Array.from(wgt), goalOf, amp: [ 0, 0 ], ph: [ 0, 0 ], hit: [ null, null ], inside: [ false, false ], moving: false, rip: [ 0, 0 ], rt: [ 0, 0 ], rAt: [ null, null ] };
	}
	// The ball off the woodwork: the frame shudders and the net swings from the post or the bar.
	function shakeGoal3D (left, y, z) {
		const NT = G3.nets;
		if (!NT || bulkSim) { return; }
		const wx = (endsSwapped() ? !left : left) ? 0 : FW, g = wx < FW / 2 ? 0 : 1;
		NT.amp[g] = Math.max(NT.amp[g], 4.5); NT.ph[g] = 0; NT.hit[g] = [ wx, Math.max(0, z) * Z3, y ]; NT.moving = true;
		if (gfxLevel !== "light") { NT.rip[g] = Math.max(NT.rip[g], 1.6); NT.rt[g] = 0; NT.rAt[g] = NT.hit[g]; }
	}
	// Every frame: is the ball in a net? It bulges where the ball is (a pocket that holds while the ball sits
	// in it) and swings, and from where it struck a ring of ripple runs out across the mesh and dies away.
	// All of it moves the net's own knots, no extra draw call. Light has the bulge and swing, not the ripple.
	const NET_RIP_W = 15, NET_RIP_V = 3.4, NET_RIP_L = 9;   // the ripple's width, its speed out (a frame), its wavelength
	function animateNets3D (bx, by, bh, dt) {
		const NT = G3.nets;
		if (!NT) { return; }
		const cb = 55 * Z3, rippled = gfxLevel !== "light";
		let any = false;
		for (let g = 0; g < 2; g++) {
			const inside = (g === 0 ? bx < -1 : bx > FW + 1) && by > GOAL_T - 2 && by < GOAL_B + 2 && bh < cb + 4;
			if (inside && !NT.inside[g]) {
				const pace = Math.hypot(ball.vx || 0, ball.vy || 0);
				NT.amp[g] = Math.min(9, 3 + pace * 0.9); NT.ph[g] = 0; NT.hit[g] = [ bx, bh, by ];
				NT.rip[g] = rippled ? Math.min(4.5, 1.2 + pace * 0.3) : 0; NT.rt[g] = 0; NT.rAt[g] = [ bx, bh, by ];
			}
			NT.inside[g] = inside;
			if (inside) { NT.hit[g] = [ bx, bh, by ]; }
			NT.ph[g] += dt * 0.32;
			NT.amp[g] *= Math.pow(0.955, dt);
			NT.rt[g] += dt; NT.rip[g] *= Math.pow(0.95, dt);
			if (NT.rip[g] < 0.05) { NT.rip[g] = 0; }
			if (NT.amp[g] > 0.05 || inside || NT.rip[g] > 0) { any = true; }
		}
		if (!any && !NT.moving) { return; }
		NT.moving = any;
		const arr = NT.net.geometry.attributes.position.array, R = NT.rest, n = NT.nrm, w = NT.wgt;
		for (let k = 0, v = 0; v < w.length; v++, k += 3) {
			const g = NT.goalOf[v], h = NT.hit[g];
			let d = 0;
			if (h && w[v] > 0) {
				const dx = R[k] - h[0], dy = R[k + 1] - h[1], dz = R[k + 2] - h[2], dd = dx * dx + dy * dy + dz * dz;
				const fall = Math.exp(-dd / (2 * 34 * 34));
				d = w[v] * fall * (NT.amp[g] * Math.sin(NT.ph[g]) + (NT.inside[g] ? 3.5 : 0));
				const ra = NT.rAt[g];
				if (NT.rip[g] > 0 && ra) {   // the ring running out from where it struck
					const r = Math.hypot(R[k] - ra[0], R[k + 1] - ra[1], R[k + 2] - ra[2]) - NT.rt[g] * NET_RIP_V;
					if (r > -3 * NET_RIP_W && r < 3 * NET_RIP_W) { d += Math.sqrt(w[v]) * NT.rip[g] * Math.exp(-r * r / (2 * NET_RIP_W * NET_RIP_W)) * Math.cos(r / NET_RIP_L * Math.PI); }
				}
			}
			arr[k] = R[k] + n[k] * d; arr[k + 1] = R[k + 1] + n[k + 1] * d; arr[k + 2] = R[k + 2] + n[k + 2] * d;
		}
		NT.net.geometry.attributes.position.needsUpdate = true;
	}
