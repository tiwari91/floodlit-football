	// ---------- the footballer's body and his kit ----------
	// One skinned mesh per rig (assets/body.bin, made by tools/body-make.mjs), bound to the rig's own joints, so every
	// pose the game writes drives it: bare arms, hands and legs, socks and boots, and over them a shirt and a pair of
	// shorts as cloth of their own, hanging clear of him, with a hem, cuffs and a collar that have an edge. The folds
	// of the cloth are in the mesh, and finer in assets/kit-folds.png; the number, the name, the crest and the sponsor
	// are printed into the cloth by the shader, pixel by pixel. The head, face and hair are 41's. Until the body has
	// loaded (or if it cannot be fetched), the old code-built one is drawn.
	// The joints in between. A mesh that hangs on the upper arm's joint and the chest's alone collapses when the arm goes up:
	// overhead is most of half a turn from the way the arm was bound, a good part of it a twist about the arm's own
	// length, and the points between the two were drawn through each other into spikes at the armpit. So the shoulder is
	// taken apart into its swing (where the arm points) and its twist, and three joints carry it over in steps: half the swing and
	// none of the twist; the swing with a third of the twist; the swing with two thirds; then the arm itself. An elbow,
	// a hip and a knee each get one at half their bend. r.lift: how high each arm is (0 hanging to 1 overhead), r.flex:
	// how far each thigh is forward, for the pull of the cloth. Called with the pose set, before the matrices.
	let HV3 = null;
	function halves3D (r) {
		if (!HV3) {
			const T = THREE, q = () => new T.Quaternion(), v = (x, y, z) => new T.Vector3(x, y, z);
			HV3 = { q: q(), sw: q(), tw: q(), rz: q(), id: q(), d: v(0, 0, 0), a: [ v(0, 0, -1), v(0, 0, 1) ], Z: v(0, 0, 1), T: [ 0, 1 ].map(i => q().setFromAxisAngle(v(1, 0, 0), OUT3(i) * Math.PI / 2)), TI: [ 0, 1 ].map(i => q().setFromAxisAngle(v(1, 0, 0), -OUT3(i) * Math.PI / 2)) };
		}
		const H = HV3;
		for (let i = 0; i < 2; i++) {
			const h = r.half[i];
			H.q.copy(r.sh[i].quaternion).multiply(H.TI[i]);   // the arm's turn from straight out
			H.d.copy(H.a[i]).applyQuaternion(H.q); H.sw.setFromUnitVectors(H.a[i], H.d);
			H.tw.copy(H.sw).invert().multiply(H.q);
			// (the twist runs one way as the arm comes up in front, to half a turn overhead: read in a window round that, it never flips over)
			// (and from one frame to the next it is taken the way round nearest the last, a little past that window if need
			// be: at the window's edge it wrapped a whole turn, and the arm's skin jumped by a third of one in a frame)
			let t = 2 * Math.atan2(H.tw.z, H.tw.w); t = ((t + 2.3) % 6.28319 + 6.28319) % 6.28319 - 2.3;
			const tw0 = r.tw ? r.tw[i] : null;
			if (tw0 !== null) { for (const u of [ t - 6.28319, t + 6.28319 ]) { if (u > -3.5 && u < 5.2 && Math.abs(u - tw0) < Math.abs(t - tw0)) { t = u; } } }
			(r.tw || (r.tw = [ null, null ]))[i] = t;
			h[0].quaternion.copy(H.id).slerp(H.sw, 0.5).multiply(H.T[i]);
			h[1].quaternion.copy(H.sw).multiply(H.rz.setFromAxisAngle(H.Z, t * 0.33)).multiply(H.T[i]);
			h[2].quaternion.copy(H.sw).multiply(H.rz.setFromAxisAngle(H.Z, t * 0.67)).multiply(H.T[i]);
			h[3].quaternion.copy(H.id).slerp(r.el[i].quaternion, 0.5);
			h[4].quaternion.copy(H.id).slerp(r.hip[i].quaternion, 0.5);
			h[5].quaternion.copy(H.id).slerp(r.kn[i].quaternion, 0.5);
			r.lift[i] = clamp((H.d.y + 0.35) / 1.15, 0, 1);
			H.d.set(0, -1, 0).applyQuaternion(r.hip[i].quaternion); r.flex[i] = clamp(H.d.x, -0.6, 1);
		}
	}
	// The body's joints, in the order its weights are numbered: the rig's 17, his kit's values (KIT_BONE3; prm none: a
	// joint that is never used), the twelve in between, and more of his values (KIT_BONE3B).
	const bodyBones3 = (r, prm, prm2) => [ r.hips, r.spine, r.chest, r.neck, r.head, r.sh[0], r.el[0], r.ha[0], r.sh[1], r.el[1], r.ha[1], r.hip[0], r.kn[0], r.an[0], r.hip[1], r.kn[1], r.an[1], prm || r.hips, ...r.half[0], ...r.half[1], ...(prm2 ? [ prm2 ] : []) ];
	// The pose the body is bound in, as it was made: arms straight out to the sides.
	// (two: the modelled body, made with his arms 50 degrees below level and his legs 7 degrees apart: tools/body/man.py)
	function bindPose3D (r, two = false) {
		resetRig3D(r);
		for (let i = 0; i < 2; i++) { r.sh[i].rotation.x = OUT3(i) * (two ? 40 / 180 : 0.5) * Math.PI; if (two) { r.hip[i].rotation.x = OUT3(i) * 7 / 180 * Math.PI; } }
		halves3D(r); r.root.updateMatrixWorld(true);
	}
	const BODY_SKIP3 = new Set([ "neck", "torso", "collar", "shorts", "shortLeg", "sleeve", "cuff", "armband", "arm", "hand", "leg", "band", "boot", "sole" ]);
	// Ambient occlusion for the body, baked once: the body stood with its arms down, and for each point how
	// much the rest of him (and the head, drawn apart) closes off the sky round it: under the arms, between the
	// legs, under the chin, in the folds at the waist and the knees. Each point of the surface stands for a small
	// disc of it, and a disc in front of a point shades it by the solid angle it covers. About 30 ms, once.
	function bodyAO3D (r, nv, pos, nor, jo, we, idx, reg) {
		const T = THREE, sk = r.body.skeleton;
		resetRig3D(r);
		for (let i = 0; i < 2; i++) { r.sh[i].rotation.x = OUT3(i) * 0.16; r.sh[i].rotation.z = 0.08; r.el[i].rotation.z = 0.35; }   // arms hanging loose, a little bent
		halves3D(r); r.root.updateMatrixWorld(true);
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
			if (reg[idx[t]] === 7) { continue; }   // (his bare chest is hidden)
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
	const FF_SHADE3 = { ffNight: { value: 1 }, ffCap: { value: 0 }, ffOn: { value: 1 }, ffTwo: { value: 0 }, ffFace: { value: 1 } };   // ffOn 0: the light as before (test hook window.__ffShadeOff, for comparisons)
	// The kit's values for a figure ride in two extra joints of his skeleton that are never posed: their matrices hold
	// numbers instead, which the shader reads as it reads any joint, so they change per figure at no cost.
	// KIT_BONE3   column 0: the trim (collar and cuffs); column 1: the sock tape's, the socks' and the boots' colours, packed;
	//             column 2: build (-1 slight .. 1 stocky), tape (0 none, 1 below the knee, 2 and round the ankle),
	//             sleeves (1 short, 0 long, 0.7 short over long ones), details off (1: the shirt is over his head) or the captain's band (2 white, 3 dark);
	//             column 3: the shirt's hem, swinging (x forward, y up, z out to his left side 0), in rig units;
	//             and in the spare corner of columns 0, 1 and 3 the band round the hem of the shorts and the shorts.
	// KIT_BONE3B  column 0: his number, his name's cell and his side's chest print (-1 none), the print's colour;
	//             column 1: the number's outline, his skin, the shirt's second colour, its pattern;
	//             column 2: how high each arm is, how far each thigh is forward; column 3: his trunk's lean, trousers (1).
	const KIT_BONE3 = 17, KIT_BONE3B = 30, SOCK_TOP3 = 5.75;
	const BODY_TEX3 = { ffFold: { value: null }, ffNums: { value: null }, ffNames: { value: null }, ffChest: { value: null } };
	// aKit, per point and the same for every figure: x the shin pad's bulge, y cloth of the shirt or the sock (1), z how much
	// the build moves it, w how loose the shirt hangs there (its hem). aCut: x how far it is from the cut edge of the cloth
	// (in rig units, 9 no edge, below nought inside the cloth), y how far the cloth stands off him.
	function kitWeights3D (nv, pos, nor, reg) {
		const out = new Float32Array(nv * 4), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		for (let v = 0; v < nv; v++) {
			const y = pos[v * 3 + 1], az = Math.abs(pos[v * 3 + 2]), nx = nor[v * 3], nz = nor[v * 3 + 2], g = reg[v];
			// the shin pad under the sock: a low, broad bulge down the front of the shin
			if (g === 3) { out[v * 4] = sm(1.8, 2.5, y) * (1 - sm(4.7, 5.3, y)) * sm(-0.1, 0.5, nx); }
			// his build: the legs from the ankle to the hip, the arms from the shoulder to the wrist, the shorts and the shirt
			// at the sides more than in front (the number and the crest sit there), nothing at the neck
			let b = 0;
			if (g === 0 || g === 3) { b = sm(1.2, 3.2, y); }
			else if (g === 2) { b = 1 - 0.7 * sm(12.6, 14.4, y); }
			else if (g === 5) { b = 0.85 * (1 - sm(12.4, 13.9, az)); }
			else if (g === 1) { b = az > 4.6 && y > 20 ? 1 : (0.5 + 0.75 * nz * nz) * (1 - sm(22.6, 24.6, y)) + 0.55 * sm(3.2, 4.6, az) * sm(22, 23.4, y); }
			out[v * 4 + 2] = b;
			out[v * 4 + 1] = g === 1 || g === 3 ? 1 : 0;
			if (g === 1 && y < 19.4 && az < 5) { out[v * 4 + 3] = sm(19.4, 14.6, y); }
		}
		return out;
	}
	// The body's shader, after three.js's standard one. In order: his build and the cloth's own movement on the points;
	// the kit's colours, pattern, trims and prints per pixel; the folds on the normal; what each thing is made of; and the
	// light (the baked shade, a sky above and grass below, cloth that is matte with a soft sheen at its edges, skin that
	// lets the light wrap round, and at night a thin edge of floodlight from the lamps behind him).
	function bodyShader3D (sh, two = false) {   // (two: the modelled body, tools/body)
		const one = (a, b) => (two ? b : a);
		sh.uniforms.ffNight = FF_SHADE3.ffNight; sh.uniforms.ffOn = FF_SHADE3.ffOn; Object.assign(sh.uniforms, BODY_TEX3);
		sh.vertexShader = sh.vertexShader
			.replace("#include <common>", `#include <common>
				attribute float aAO; attribute float aReg; attribute float aPuff; attribute vec3 aBp; attribute vec3 aSkinC; attribute vec4 aKit; attribute vec2 aCut;${one("", " attribute vec3 aLean; attribute vec3 aStrong;")}
				varying vec3 vSkinC; varying float vAO; varying vec3 vBp; varying vec3 vBn; varying float vWy; varying vec2 vFuv; varying vec2 vCut;
				flat varying float vReg; flat varying mat4 vK1; flat varying mat4 vK2;`)
			.replace("#include <begin_vertex>", `#include <begin_vertex>
				vSkinC = aSkinC; vAO = aAO; vReg = aReg; vBp = aBp; vBn = normal; vFuv = uv; vCut = aCut;
				transformed += normal * aPuff;
				vK1 = mat4(0.0); vK2 = mat4(0.0);
				#ifdef USE_SKINNING
				{
					vK1 = getBoneMatrix(${KIT_BONE3.toFixed(1)}); vK2 = getBoneMatrix(${KIT_BONE3B.toFixed(1)});
					bool kSleeve = vK1[2].z < 0.5, kOver = abs(vK1[2].w - 1.0) < 0.5;
					float kSide = smoothstep(-0.8, 0.8, aBp.z), kLift = mix(vK2[2].x, vK2[2].y, kSide);
					// the shin pad, his build, and the shirt standing off him at the hem
					${one("transformed += normal * (aKit.x * 0.2 + aKit.z * (aReg < 0.5 || aReg > 2.5 ? 0.17 : 0.26) * vK1[2].x + aKit.w * 0.06);", `transformed += normal * (aKit.x * 0.12 + (aReg > 0.5 && aReg < 1.5 ? aKit.w * 0.07 : 0.0)) + ${(127 / 80).toFixed(4)} * (vK1[2].x < 0.0 ? -vK1[2].x * aLean : vK1[2].x * aStrong);`)}
					// a long sleeve: the arm below fills out to the cloth, and the short sleeve's end closes on it, so it runs on to the wrist;
					// the shirt over his head: what is left is drawn in to him
					if (vK1[2].z < 0.9 && aReg > 4.5 && aReg < 5.5) { float sz = abs(aBp.z); transformed += normal * mix(0.34, 0.2, smoothstep(7.9, 9.6, sz)) * smoothstep(6.9, 7.4, sz) * (1.0 - smoothstep(12.6, 14.2, sz)); vAO = mix(1.0, vAO, smoothstep(8.0, 9.6, sz)); }
					if (aReg > 0.5 && aReg < 1.5) {
						if (kOver && aCut.x > 0.05) { transformed -= normal * aCut.y; }
						if ((kSleeve || kOver) && aBp.y > 21.0) { ${one(`transformed.xy = mix(transformed.xy, vec2(0.0, ${(24.35 + TOP_UP3).toFixed(2)}), 0.24 * smoothstep(5.2, 7.4, abs(aBp.z)));`, "transformed -= normal * (aCut.x < 0.0 ? -0.5 : aCut.y + 0.12) * smoothstep(5.2, 7.4, abs(aBp.z));")} }
					}
					// trousers: the shorts' legs close on the thigh
					if (vK2[3].y > 0.5 && aReg > 1.5 && aReg < 2.5) { ${one("transformed.xz = mix(transformed.xz, vec2(0.02, aBp.z < 0.0 ? -1.98 : 1.98), 0.3 * (1.0 - smoothstep(9.6, 12.4, aBp.y)));", "transformed -= normal * aCut.y * 0.5 * (1.0 - smoothstep(9.6, 12.4, aBp.y));")} }
					${one("", "if (aReg < 0.5) { vAO = mix(vAO, 1.0, 0.85 * smoothstep(25.0, 26.2, position.y)); }   // the foot of his neck, lit as the head's own neck that runs into it")}
					${one("", "if (kOver && aReg > 4.5 && aReg < 5.5) { vAO = mix(1.0, vAO, smoothstep(7.0, 9.5, abs(aBp.z))); }")}
					${one("", "if (aReg > 1.5 && aReg < 2.5 && !kOver) { transformed -= normal * (0.05 + 0.6 * aCut.y) * smoothstep(12.9, 13.7, aBp.y); }   // the shorts drawn in under the shirt")}
					if (vK2[3].y > 0.5 && (aReg < 0.5 || (aReg > 2.5 && aReg < 3.5))) { transformed += normal * (0.24 + 0.24 * (1.0 - smoothstep(1.0, 7.0, aBp.y)) + 0.1 * smoothstep(8.6, 9.4, aBp.y) * (1.0 - smoothstep(9.8, 10.6, aBp.y))); vAO = max(vAO, 0.8 * smoothstep(8.0, 9.5, position.y)); }
					// the hem: up with a raised arm, on that side; and swinging (the side it swings toward goes the whole way, the
					// other, pressed to him, a quarter)
					transformed.y += aKit.w * (0.75 * kLift * kLift * (0.35 + 0.65 * smoothstep(0.0, 3.0, abs(aBp.z))));
					vec3 hs = vK1[3].xyz * aKit.w; float hl = length(hs);
					if (hl > 1e-4) { transformed += hs * mix(0.25, 1.0, clamp(dot(normal, hs / hl) * 1.5 + 0.5, 0.0, 1.0)); }
				}
				#endif`)
			.replace("#include <project_vertex>", `#include <project_vertex>\nvWy = (modelMatrix * vec4(transformed, 1.0)).y;${one("", "\n// under a long sleeve the inside of the short one is put behind the arm\nif (vK1[2].z < 0.9 && aReg > 0.5 && aReg < 1.5 && aCut.x < 0.0 && aBp.y > 21.0 && abs(aBp.z) > 3.8) { vec4 b = projectionMatrix * vec4(mvPosition.xyz * (1.0 + 2.5 / max(length(mvPosition.xyz), 2.5)), 1.0); gl_Position.z = b.z / b.w * gl_Position.w; }")}${one("", "\n// his bare chest and back: only while the shirt is over his head, and then in place of it\nif (abs(vK1[2].w - 1.0) < 0.5 ? aReg > 0.5 && aReg < 1.5 : aReg > 6.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }")}`);
		sh.fragmentShader = sh.fragmentShader
			.replace("#include <common>", `#include <common>
				uniform float ffNight; uniform float ffOn; uniform sampler2D ffFold; uniform sampler2D ffNums; uniform sampler2D ffNames; uniform sampler2D ffChest;
				varying vec3 vSkinC; varying float vAO; varying vec3 vBp; varying vec3 vBn; varying float vWy; varying vec2 vFuv; varying vec2 vCut;
				flat varying float vReg; flat varying mat4 vK1; flat varying mat4 vK2;
				${SKIN_GLSL3}
				float ffCav = 1.0, ffPull = 0.0; vec3 ffFt = vec3(0.5, 0.5, 1.0);
				vec3 ffUn8 (float p) { float b = floor(p / 65536.0), g = floor((p - b * 65536.0) / 256.0); vec3 c = vec3(p - b * 65536.0 - g * 256.0, g, b) / 255.0; return c * c; }
				float ffLine (float d, float w) { return smoothstep(-0.7, 0.7, d / w); }   // 1 past the line, one pixel soft
				// a print's edge kept sharp when it is drawn larger than it was painted (texels to a pixel: m)
				float ffCrisp (float a, float m) { return mix(clamp((a - 0.5) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0), a, smoothstep(0.35, 1.2, m)); }
				bool ffIs (float k) { return abs(vReg - k) < 0.5; }`)
			.replace("#include <color_fragment>", `#include <color_fragment>
				bool kDet = vK1[2].w < 0.5 || vK1[2].w > 1.5, kLong = vK1[2].z < 0.9, kTrou = vK2[3].y > 0.5;   // the kit's details drawn (1: the shirt is over his head)
				vec3 vTrim = vK1[0].rgb, pA = vec3(vK1[0].w, vK1[1].w, vK1[3].w), pHi = floor(pA / 4096.0), vBand = (pA - pHi * 4096.0) / 4095.0; vBand *= vBand;
				vec3 vTape = ffUn8(vK1[1].x), vSockC = ffUn8(vK1[1].y), vBootC = ffUn8(vK1[1].z);
				float yw = max(fwidth(vBp.y), 0.0001), ew = max(fwidth(vCut.x), 0.0001), zw = max(fwidth(vBp.z), 0.0001), az = abs(vBp.z);
				vec2 zyW = vec2(fwidth(vBp.z), fwidth(vBp.y));
				bool isShirt = ffIs(1.0), isShorts = ffIs(2.0), isLeg = ffIs(0.0) || ffIs(3.0), isBoot = ffIs(4.0), isArm = ffIs(5.0);
				float sockOn = isLeg ? (kTrou ? 1.0 : 1.0 - ffLine(vBp.y - ${SOCK_TOP3.toFixed(2)}, yw)) : 0.0;
				float fShirt = isShirt || (isArm && kLong) ? 1.0 : 0.0, fShorts = isShorts ? 1.0 : 0.0, fSock = sockOn, fBoot = isBoot ? 1.0 : 0.0;
				if (!kDet && isShirt) { fShirt = 0.0; }
				float fSkin = 1.0 - clamp(fShirt + fShorts + fSock + fBoot, 0.0, 1.0); if (ffIs(6.0)) { fSkin = 0.6; }
				// the folds (none on what has none: that corner of the picture is flat)
				ffFt = texture2D(ffFold, vFuv).rgb;
				if (isShirt) {
					// the club's pattern, by where it lies on the shirt as it is made: stripes, hoops, halves, a sash, sleeves and shoulders
					float pat = vK2[1].w, sy = vBp.y - 16.2;
					if (pat > 0.5 && kDet) {
						float d = pat < 1.5 ? sin(vBp.z * 2.95 + 1.5708) * 0.34 : pat < 2.5 ? sin(sy * 1.7) * 0.588 : pat < 3.5 ? vBp.z : pat < 4.5 ? 1.5 - abs(sy - 4.7 + vBp.z * 0.95) : max(az - 3.6 - 0.35 * (vBp.y - 22.0) * step(vBp.y, 22.0) - 0.0, sy - 8.4);
						float dw = max(pat < 1.5 ? zyW.x : pat < 2.5 ? zyW.y : zyW.x + zyW.y, 0.0001);
						diffuseColor.rgb = mix(diffuseColor.rgb, ffUn8(vK2[1].z), ffLine(d, dw));
					}
					// the collar: a ribbed band; the cuffs (a short sleeve's); a line of stitching over the hem
					if (kDet) {
						bool eNeck = vBp.y > ${one("24.4", "23.6")} && az < ${one("3.4", "3.6")}, eCuff = az > 5.8;
						if (eNeck) { float cb = 1.0 - ffLine(vCut.x - 0.36, ew); diffuseColor.rgb = mix(diffuseColor.rgb, vTrim * (0.9 + 0.1 * sin(atan(vBp.z, vBp.x + 0.1) * 90.0)), cb); ffCav *= 1.0 - 0.35 * exp(-pow((vCut.x - 0.38) / 0.06, 2.0)); }
						else if (eCuff) { if (vK1[2].z > 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vTrim, 1.0 - ffLine(vCut.x - 0.42, ew)); ffCav *= 1.0 - 0.3 * exp(-pow((vCut.x - 0.44) / 0.05, 2.0)); } }
						else { ffCav *= 1.0 - 0.22 * exp(-pow((vCut.x - 0.34) / 0.05, 2.0)) * (1.0 - smoothstep(0.05, 0.12, ew)); }
						// the seams where the sleeves are sewn on
						float seam = abs(az - 3.75 - 0.42 * max(0.0, 22.9 - vBp.y)); if (${one("vBp.y > 20.6", "false")} && !eNeck) { ffCav *= 1.0 - 0.2 * exp(-pow(seam / 0.05, 2.0)) * (1.0 - smoothstep(0.05, 0.12, zw)); }
						// the captain's band, round the left sleeve: white, or dark on a white shirt, with a thin edge line in the other colour
						if (vK1[2].w > 1.5 && vBp.z < -5.2 && vBp.z > -7.2) {
							float dIn = min(-5.55 - vBp.z, vBp.z + 6.95), aIn = ffLine(dIn, zw), aEdge = 1.0 - ffLine(dIn - 0.12, zw);
							vec3 aCol = vK1[2].w > 2.5 ? vec3(0.012, 0.016, 0.026) : vec3(0.9, 0.88, 0.8), aLine = vK1[2].w > 2.5 ? vec3(0.9, 0.88, 0.8) : vec3(0.012, 0.016, 0.026);
							diffuseColor.rgb = mix(diffuseColor.rgb, mix(aCol * (0.95 + 0.05 * sin(vBp.y * 50.0 + vBp.x * 30.0)), aLine, aEdge * 0.85), aIn);
						}
					}
				}
				// The prints, laid flat on the cloth as it is made (so they fold and move with it and never warp or fray): the
				// number and the name on the back, the crest, the maker's mark and the sponsor in front, his number small on the shorts.
				if (kDet && (isShirt || isShorts)) {
					vec3 ink = ffUn8(vK2[0].w); float num = vK2[0].x;
					vec2 nq = isShorts ? vec2(0.5 - (vBp.z - 2.35) / 1.5, (vBp.y - 11.55) / 1.68 + 0.5) : vec2(vBp.z / ${one("5.0", "3.7")} + 0.5, (vBp.y - ${one("21.2", "21.45")}) / ${one("5.6", "4.9")} + 0.5);
					vec2 nd = zyW / (isShorts ? vec2(1.5, 1.68) : ${one("vec2(5.0, 5.6)", "vec2(3.7, 4.9)")});
					bool nOn = num > -0.5 && all(greaterThan(nq, vec2(0.02))) && all(lessThan(nq, vec2(0.98))) && (isShorts ? vBn.x > 0.1 : vBn.x < -0.1);
					vec4 nt = textureGrad(ffNums, (clamp(nq, 0.0, 1.0) + vec2(mod(num, 10.0), 9.0 - floor(num / 10.0))) / 10.0, vec2(dFdx(vBp.z), dFdx(vBp.y)) * nd / max(zyW, 1e-6) / 10.0, vec2(dFdy(vBp.z), dFdy(vBp.y)) * nd / max(zyW, 1e-6) / 10.0);
					float nm = max(nd.x, nd.y) * 204.8;
					if (nOn) { diffuseColor.rgb = mix(diffuseColor.rgb, mix(isShorts ? ink : ffUn8(vK2[1].x), ink, ffCrisp(nt.r, nm)), ffCrisp(nt.a, nm) * (isShorts ? smoothstep(0.3, 0.7, nt.r) : 1.0)); }
					if (isShirt) {
						vec2 mq = ${one("vec2(vBp.z / 5.6 + 0.5, (vBp.y - 24.45) / 1.4 + 0.5)", "vec2(vBp.z / 4.3 + 0.5, (vBp.y - 24.55) / 1.25 + 0.5)")}, cq = ${one("vec2(0.5 - vBp.z / 6.0, (vBp.y - 22.2) / 3.0 + 0.5)", "vec2(0.5 - vBp.z / 4.7, (vBp.y - 22.1) / 2.75 + 0.5)")};
						float cell = vK2[0].y, row = vK2[0].z;
						vec4 mt = texture2D(ffNames, (clamp(mq, 0.01, 0.99) + vec2(mod(cell, 4.0), 7.0 - floor(cell / 4.0))) / vec2(4.0, 8.0));
						vec4 ct = texture2D(ffChest, vec2(clamp(cq.x, 0.0, 1.0), (clamp(cq.y, 0.004, 0.996) + 1.0 - row) * 0.5));
						if (cell > -0.5 && vBn.x < 0.0 && abs(mq.x - 0.5) < 0.49 && abs(mq.y - 0.5) < 0.49) { diffuseColor.rgb = mix(diffuseColor.rgb, ink, ffCrisp(mt.a, zyW.y / 1.4 * 128.0)); }
						if (row > -0.5 && vBn.x > 0.0 && abs(cq.x - 0.5) < 0.5 && abs(cq.y - 0.5) < 0.496) { diffuseColor.rgb = mix(diffuseColor.rgb, ct.rgb, ffCrisp(ct.a, zyW.y / 3.0 * 256.0)); }
					}
				}
				if (isShorts) {   // the band round the hem of each leg, and a line of stitching over it
					diffuseColor.rgb = mix(kTrou ? diffuseColor.rgb : vBand, diffuseColor.rgb, ffLine(vCut.x - 0.42, ew));
					if (!kTrou) { ffCav *= 1.0 - 0.25 * exp(-pow((vCut.x - 0.45) / 0.05, 2.0)) * (1.0 - smoothstep(0.05, 0.12, ew)); }
				}
				if (isLeg) {
					vec3 sc = kTrou ? diffuseColor.rgb : vSockC;
					if (kTrou) { sc = pHi / 4095.0; sc *= sc; }
					else if (kDet) {
						// the turned-over top of the sock, in the trim, ribbed; the tape under the knee, and for some round the ankle
						float top = ffLine(vBp.y - ${(SOCK_TOP3 - 0.42).toFixed(2)}, yw);
						sc = mix(sc, vTrim * (0.92 + 0.08 * sin(atan(vBp.x, az - 1.95) * 60.0)), top); ffCav *= 1.0 - 0.3 * exp(-pow((vBp.y - ${(SOCK_TOP3 - 0.45).toFixed(2)}) / 0.06, 2.0)) * sockOn;
						if (vK1[2].y > 0.5) {
							float t1 = ffLine(vBp.y - 4.2, yw) * (1.0 - ffLine(vBp.y - 4.75, yw)), t2 = vK1[2].y > 1.5 ? ffLine(vBp.y - 1.6, yw) * (1.0 - ffLine(vBp.y - 2.0, yw)) : 0.0;
							sc = mix(sc, vTape * (0.94 + 0.06 * sin(vBp.y * 40.0 + vBp.x * 9.0)), max(t1, t2));
						}
						// the sock gathered a little at the ankle, and the shade its top throws on the knee
						ffCav *= 1.0 - 0.13 * sockOn * smoothstep(0.35, 0.9, sin(vBp.y * 13.0 + 1.6 * sin(atan(vBp.x, az - 1.95) * 2.0))) * (1.0 - smoothstep(1.9, 3.0, vBp.y)) * (1.0 - smoothstep(0.08, 0.2, yw));
						ffCav *= 1.0 - 0.35 * (1.0 - sockOn) * (1.0 - smoothstep(0.0, 0.25, vBp.y - ${SOCK_TOP3.toFixed(2)}));
					}
					diffuseColor.rgb = mix(vSkinC, sc, sockOn);
				}
				if (isBoot && kDet) {
					// the boot: a sole in a second colour, a collar round the ankle, laces over the instep, two slanted stripes on its outer side
					vec3 bDet = dot(vBootC, vec3(0.3, 0.59, 0.11)) > 0.21 ? vec3(0.02, 0.022, 0.025) : vec3(0.76, 0.78, 0.8);
					float bU = vBp.y - 0.42 - 0.45 * (vBp.x - 0.5), bW = max(fwidth(bU), 0.0001), bZ = az - 2.02, xw = max(fwidth(vBp.x), 0.0001);
					float bSt = (1.0 - ffLine(abs(bU) - 0.08, bW)) + (1.0 - ffLine(abs(bU - 0.29) - 0.055, bW));
					bSt *= step(0.35, vBn.z * sign(vBp.z)) * ffLine(vBp.x + 0.7, xw) * (1.0 - ffLine(vBp.x - 1.95, xw)) * ffLine(vBp.y - 0.1, yw) * (1.0 - ffLine(vBp.y - 0.98, yw));
					float bLace = (1.0 - ffLine(abs(fract(vBp.x * 3.6) - 0.5) - 0.2, xw * 3.6)) * (1.0 - ffLine(abs(bZ) - 0.24, zw)) * step(0.35, vBn.y) * step(0.5, vBp.x) * step(vBp.x, 1.75);
					float bSole = 1.0 - ffLine(vBp.y + 0.04, yw);
					diffuseColor.rgb = mix(diffuseColor.rgb, bDet, max(max(bSole, bLace * 0.85), clamp(bSt, 0.0, 1.0)));
					ffCav *= 1.0 - 0.4 * exp(-pow((vBp.y - 0.06) / 0.07, 2.0));
				}
				if (isArm && vK1[2].z < 0.5 && vK2[1].w > 4.5) { diffuseColor.rgb = ffUn8(vK2[1].z); }   // (sleeves of the second colour, all the way down)
				if (isArm && kLong && kDet) { diffuseColor.rgb = mix(diffuseColor.rgb, vTrim, ffLine(az - 13.35, zw)); }   // the cuff at the wrist
				bool ffIn = vCut.x < 0.0 && !(isShirt && kLong && az > 3.8);   // (a long sleeve runs on: its short part has no inside to see)
				if (ffIn) { diffuseColor.rgb *= 0.34; }   // inside the cloth
				if (ffIn) { ffCav *= mix(1.0, 0.3, smoothstep(0.0, 0.5, -vCut.x)); }
				float fCloth = clamp(fShirt + fShorts + fSock, 0.0, 1.0);
				if (fSkin > 0.0) { float sD = 1.0 - smoothstep(45.0, 140.0, length(vViewPosition)); if (sD > 0.0) { diffuseColor.rgb *= mix(vec3(1.0), ffTone(vBp, sD), fSkin); } }   // his arms and legs close in: the same uneven skin as his face
				{
					// the knit: a fine lattice on the shirt and socks, a finer twill on the shorts, only where it is
					// bigger than a pixel (fwidth), so it never shimmers at the match cameras
					float kf = 7.0, kl = length(fwidth(vBp)) * kf, kFade = 1.0 - smoothstep(0.25, 0.8, kl), tFade = 1.0 - smoothstep(0.25, 0.8, kl * 2.6);
					float knit = sin(vBp.x * kf * 6.2832) * sin(vBp.y * kf * 6.2832) + sin(vBp.y * kf * 6.2832 + 1.3) * sin(vBp.z * kf * 6.2832);
					float twill = sin((vBp.y * 2.0 + vBp.x + vBp.z) * kf * 1.3 * 6.2832);
					diffuseColor.rgb *= 1.0 + 0.045 * knit * kFade * clamp(fShirt + fSock, 0.0, 1.0) + 0.03 * twill * tFade * fShorts;
					// The pull of the pose on the cloth (a height, that tilts the normal below; the two sides blended over his middle, as a
					// step there drew a thin crack down his back when one arm was higher): an arm going up draws it in lines
					// from the armpit down across his ribs; a thigh coming forward creases the shorts across the hip.
					float zs = smoothstep(-0.8, 0.8, vBp.z), lift = mix(vK2[2].x, vK2[2].y, zs), flex = mix(vK2[2].z, vK2[2].w, zs);
					if (isShirt) {
						vec2 q = vec2(az - 4.1, vBp.y - 22.9); float rq = length(q), an = atan(q.x, -q.y);
						ffPull = 0.16 * lift * sin(an * 11.0 + 0.8 * sin(rq * 1.1)) * smoothstep(0.5, 1.6, rq) * (1.0 - smoothstep(4.0, 8.0, rq)) * smoothstep(-1.75, -1.2, an) * (1.0 - smoothstep(0.1, 0.5, an));
					} else if (isShorts) {
						ffPull = 0.13 * max(flex, 0.0) * sin((vBp.y + 0.42 * az) * 5.2 + 0.7 * sin(vBp.z * 2.0)) * smoothstep(-0.2, 0.5, vBn.x) * smoothstep(10.9, 12.0, vBp.y) * (1.0 - smoothstep(13.6, 14.6, vBp.y));
					} else if (isArm && kLong) {
						ffPull = 0.07 * sin(az * 5.4 + 1.2 * sin(atan(vBp.x, vBp.y - 24.35) * 2.0)) * (exp(-pow((az - 9.2) / 1.5, 2.0)) + 0.5 * exp(-pow((az - 12.9) / 0.9, 2.0)));
					} else if (isLeg && kTrou) {
						ffPull = 0.08 * sin(vBp.y * 4.6 + 1.3 * sin(atan(vBp.x, az - 1.95) * 2.0)) * (exp(-pow((vBp.y - 7.2) / 1.4, 2.0)) + exp(-pow((vBp.y - 1.6) / 1.0, 2.0)));
					}
					ffPull *= 1.0 - smoothstep(0.1, 0.45, length(fwidth(vBp)));
					ffCav *= mix(1.0, ffFt.b, 0.7) * clamp(1.0 + 1.6 * min(ffPull, 0.0), 0.5, 1.0);
				}`)
			.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
				{
					vec3 p0 = dFdx(-vViewPosition), p1 = dFdy(-vViewPosition), sN = normal;
					vec2 t0 = dFdx(vFuv), t1 = dFdy(vFuv); float h0 = dFdx(ffPull), h1 = dFdy(ffPull);
					vec3 c1 = cross(p1, sN), c0 = cross(sN, p0), tT = c1 * t0.x + c0 * t1.x, tB = c1 * t0.y + c0 * t1.y; float dt = max(dot(tT, tT), dot(tB, tB));
					// (stronger further out, where the picture of the folds has been averaged down, so the cloth still reads at the match cameras)
					vec2 sl = (ffFt.xy * 2.0 - 1.0) * mix(0.95, ${one("1.9", "0.85")}, smoothstep(0.03, 0.16, length(fwidth(vBp)))) * (kDet ? 1.0 : 0.0);
					if (fCloth > 0.5 && dt > 1e-12) { normal = normalize(sN + (tT * sl.x + tB * sl.y) * inversesqrt(dt)); }
					if (abs(h0) + abs(h1) > 0.0) { float dn = dot(p0, c1); normal = normalize(abs(dn) * normal - sign(dn) * (h0 * c1 + h1 * c0)); }
				}`)
			.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
				roughnessFactor = isBoot ? 0.32 : fSkin > 0.5 ? 0.5 : isShorts ? 0.82 : 0.9;`)
			.replace("#include <aomap_fragment>", `#include <aomap_fragment>
				{
					vec3 bN = normalize(normal), bV = normalize(vViewPosition);
					float bUp = dot(bN, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), bNV = clamp(dot(bN, bV), 0.0, 1.0);
					// the grass closes off the sky low down: the boots and ankles, and anything facing down there
					float bGround = 1.0 - 0.5 * (1.0 - smoothstep(0.2, 4.5, vWy)) * (0.75 - 0.25 * bUp);
					float bAO = mix(1.0, pow(vAO, 1.5) * bGround, ffOn) * ffCav;
					float bPale = fCloth * smoothstep(0.4, 0.9, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
					// Light bounces about in a hollow, and the paler the cloth or the skin the more of it comes back out: a fold in a
					// white shirt is hardly darker than the shirt, one in a black shirt is black. Without this the shade under the
					// arm, the hollow of the fold and the seam multiplied to a dirty grey patch on white. (Jimenez and others, 2016.)
					vec3 bAl = min(diffuseColor.rgb, vec3(0.9)), bM = max(vec3(bAO), ((bAO * (2.0404 * bAl - 0.3324) + (0.6417 - 4.7951 * bAl)) * bAO + (2.7552 * bAl + 0.6903)) * bAO); bM = mix(vec3(bAO), bM, ffOn);
					reflectedLight.indirectDiffuse *= bM * mix(1.0, mix(0.48, 1.1, smoothstep(-0.85, 0.9, bUp)), ffOn);
					reflectedLight.indirectSpecular *= bAO * mix(1.0, 0.3, fCloth);   // cloth gives back no mirror of the sky
					reflectedLight.directDiffuse *= mix(vec3(1.0), bM, 0.6);
					// Light thrown back off the bright grass and the stands onto the side no lamp faces: without it the front of a
					// white shirt turned away from the lamps was a dark blue-green patch with an edge to it.
					float dLit = dot(reflectedLight.directDiffuse, vec3(0.3, 0.59, 0.11)) / max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.02);
					reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.06, 1.0, 0.9) * exp(-3.0 * dLit) * mix(0.12, 0.31, ffNight) * (1.0 + bPale * mix(0.8, 0.3, ffNight)) * mix(vec3(0.3), vec3(1.0), bM) * mix(0.35, 1.0, fCloth) * mix(0.55, 1.0, 0.5 + 0.5 * bUp);
					reflectedLight.directDiffuse *= 1.0 - mix(0.33, 0.24, ffNight) * clamp(fShirt + fSock, 0.0, 1.0) * smoothstep(0.45, 0.9, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));   // white cloth held short of pure white, or its folds are lost
					reflectedLight.directSpecular *= bAO * mix(1.0, 0.45, fCloth);
					#if NUM_DIR_LIGHTS > 0
					float bEdge = pow(1.0 - bNV, 3.0);
					for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
						vec3 L = directionalLights[i].direction, lc = directionalLights[i].color * RECIPROCAL_PI;
						float nl = dot(bN, L);
						// thin cloth lets some of the light through and round, so where it turns away from a lamp the light eases off: cut
						// off at the edge, a shallow fold the lamp only grazed was full white on one side and grey on the other
						float cw = abs(nl) < 0.4 ? (nl + 0.4) * (nl + 0.4) / 1.6 - max(nl, 0.0) : 0.0;
						reflectedLight.directDiffuse += lc * diffuseColor.rgb * cw * fCloth * mix(vec3(0.4), vec3(1.0), bM) * ffOn;
						// cloth sheen: the fibres catch the light at the edges, where the cloth turns away
						reflectedLight.directDiffuse += lc * mix(diffuseColor.rgb, vec3(1.0), 0.35) * bEdge * smoothstep(-0.2, 0.6, nl) * (0.32 * fShirt + 0.2 * fSock + 0.16 * fShorts) * bAO;
						// skin: light wraps past the edge, warm, as it does through skin
						float wr = max((nl + 0.5) / 1.5, 0.0);
						reflectedLight.directDiffuse += lc * diffuseColor.rgb * vec3(0.85, 0.45, 0.3) * max(wr * wr - max(nl, 0.0), 0.0) * 0.55 * fSkin;
						// night: a thin edge of floodlight from the lamps behind him
						reflectedLight.directDiffuse += lc * mix(diffuseColor.rgb, vec3(1.0), 0.55) * pow(1.0 - bNV, 4.0) * smoothstep(0.0, 0.6, -dot(L, bV)) * 0.55 * ffNight * ffOn * bAO;
					}
					#endif
				}`);
	}
	// A finer body for the men close to the camera (a replay, the celebration, the kick-off, the touchline): every
	// triangle cut in four, the new point on each edge lifted off the straight line onto the curve the two ends'
	// facing describes (Phong tessellation), so shoulders, calves and folds are round where the coarse mesh has corners.
	// Its skin weights, region, shade and place on the cloth come from the two ends.
	function tessBody3D (B, ao) {
		const { nv, pos: P, pos0: P0, nor: N, uv, cut, jo, we, reg, idx } = B, E = new Map(), A = 0.7;
		let n = nv;
		for (let t = 0; t < idx.length; t += 3) { for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3], k = a < b ? a * 65536 + b : b * 65536 + a; if (!E.has(k)) { E.set(k, n++); } } }
		const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uvH = new Float32Array(n * 2), cutH = new Float32Array(n * 2), ji = new Uint16Array(n * 4), jw = new Float32Array(n * 4), rg = new Uint8Array(n), aoH = new Float32Array(n);
		const pos0 = new Float32Array(n * 3);
		pos.set(P); pos0.set(P0); nor.set(N); uvH.set(uv); cutH.set(cut); rg.set(reg); if (ao) { aoH.set(ao); } else { aoH.fill(1); }
		for (let v = 0; v < nv * 4; v++) { ji[v] = jo[v]; jw[v] = we[v] / 255; }
		const wj = new Map(), nrm = (D, m, S, a, b) => { const x = S[a * 3] + S[b * 3], y = S[a * 3 + 1] + S[b * 3 + 1], z = S[a * 3 + 2] + S[b * 3 + 2], l = Math.hypot(x, y, z) || 1; D[m * 3] = x / l; D[m * 3 + 1] = y / l; D[m * 3 + 2] = z / l; };
		for (const [ k, m ] of E) {
			const a = Math.floor(k / 65536), b = k % 65536;
			const x = (P[a * 3] + P[b * 3]) / 2, y = (P[a * 3 + 1] + P[b * 3 + 1]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 2]) / 2; let dx = 0, dy = 0, dz = 0;
			if (cut[a * 2] > -0.5 && cut[b * 2] > -0.5) { for (const q of [ a, b ]) { const d = (x - P[q * 3]) * N[q * 3] + (y - P[q * 3 + 1]) * N[q * 3 + 1] + (z - P[q * 3 + 2]) * N[q * 3 + 2]; dx -= d * N[q * 3] / 2; dy -= d * N[q * 3 + 1] / 2; dz -= d * N[q * 3 + 2] / 2; } }
			pos[m * 3] = x + A * dx; pos[m * 3 + 1] = y + A * dy; pos[m * 3 + 2] = z + A * dz;
			pos0[m * 3] = pos[m * 3]; pos0[m * 3 + 2] = pos[m * 3 + 2]; pos0[m * 3 + 1] = (P0[a * 3 + 1] + P0[b * 3 + 1]) / 2 + A * dy;
			nrm(nor, m, N, a, b);
			for (let i = 0; i < 2; i++) { uvH[m * 2 + i] = (uv[a * 2 + i] + uv[b * 2 + i]) / 2; cutH[m * 2 + i] = (cut[a * 2 + i] + cut[b * 2 + i]) / 2; }
			rg[m] = Math.min(reg[a], reg[b]); aoH[m] = (aoH[a] + aoH[b]) / 2;
			// the joints of both ends, the four that weigh most
			wj.clear();
			for (const q of [ a, b ]) { for (let i = 0; i < 4; i++) { const w = we[q * 4 + i]; if (w) { wj.set(jo[q * 4 + i], (wj.get(jo[q * 4 + i]) || 0) + w); } } }
			const top = [ ...wj ].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0) || 1;
			top.forEach(([ j, w ], i) => { ji[m * 4 + i] = j; jw[m * 4 + i] = w / sum; });
		}
		const ix = new Uint16Array(idx.length * 4), ed = (a, b) => E.get(a < b ? a * 65536 + b : b * 65536 + a);
		for (let t = 0, u = 0; t < idx.length; t += 3) {
			const a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = ed(a, b), bc = ed(b, c), ca = ed(c, a);
			ix.set([ a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca ], u); u += 12;
		}
		return { nv: n, pos, pos0, nor, uv: uvH, cut: cutH, ji, jw, reg: rg, idx: ix, ao: aoH, kit: kitWeights3D(n, pos0, nor, rg) };
	}
	// What a body's own geometry carries besides the shared points: its colours, its gloves' padding and his skin.
	function bodyGeo3D (at, ix, n) {
		const T = THREE, g = new T.BufferGeometry();
		for (const [ k, a ] of Object.entries(at)) { g.setAttribute(k, a); }
		g.setIndex(ix);
		g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
		g.setAttribute("aPuff", new T.BufferAttribute(new Float32Array(n), 1));
		g.setAttribute("aSkinC", new T.BufferAttribute(new Float32Array(n * 3), 3));
		// Given here, not worked out: the renderer sorts by each mesh's bounding sphere, and working one out for a
		// skinned mesh runs every vertex through its bones (53 figures: about 20 ms on the first frame of the match).
		g.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 0), 40);
		return g;
	}
	function bodyMesh3D (g, mat, skel) {
		const T = THREE, m = new T.SkinnedMesh(g, mat);
		m.bindMode = T.DetachedBindMode; m.bind(skel, new T.Matrix4());
		m.frustumCulled = false; m.castShadow = true; m.receiveShadow = !!mat.isMeshStandardMaterial; m.visible = false; m.matrixAutoUpdate = false;   // v2: his own arms and head shade him
		m.boundingSphere = new T.Sphere(new T.Vector3(0, 14, 0), 40);
		return m;
	}
	// The modelled body's close mesh comes with it; its shade is the light one's, evened out over the finer points.
	function closeBody3D (B, ao) {
		const H = B.close; if (!ao) { return H; }
		let a = Float32Array.from(H.from, j => ao[j]);
		for (let it = 0; it < 4; it++) { const s = a.slice(), n = new Float32Array(H.nv).fill(1); for (let t = 0; t < H.idx.length; t += 3) { const i = H.idx[t], j = H.idx[t + 1], k = H.idx[t + 2], m = a[i] + a[j] + a[k]; s[i] += m; s[j] += m; s[k] += m; n[i] += 3; n[j] += 3; n[k] += 3; } a = s.map((v, q) => v / n[q]); }
		H.ao = a; return H;
	}
	// The finer bodies: a few, shared out each frame to the men nearest the camera (the coarse body of a man given
	// one stays visible but on a layer the cameras never draw, so everything that reads it sees him as before).
	const HI_POOL3 = 8, HI_PX3 = [ 150, 175 ], HIDE_LAYER3 = 7;
	function hiBody3D () {
		const F = G3.fig, B = F.bodyIs;
		if (F.hi !== undefined || !B || !F.bodyMat) { return F.hi || null; }
		const T = THREE, t0 = performance.now(), H = B.two ? closeBody3D(B, F.bodyAO ? F.bodyAO.array : null) : tessBody3D(B, F.bodyAO ? F.bodyAO.array : null), A = (a, k) => new T.BufferAttribute(a, k), at = bodyAt3D(H, H.ao);
		const ix = A(H.idx, 1), pool = [];
		for (let i = 0; i < HI_POOL3; i++) {
			const m = bodyMesh3D(bodyGeo3D(at, ix, H.nv), F.bodyMat, F.rigs[0].body.skeleton);
			pool.push({ m, bodyKey: "", reg: H.reg });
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
	// The bodies themselves. Everyone is drawn with the one made in code (assets/body.bin); on High the modelled one (assets/body2.bin.gz,
	// made in Blender from MakeHuman's man by tools/body: three builds, a close mesh and a light one) takes its place as
	// soon as it is in and the modelled heads are on (its neck is made for theirs), and the first goes on being the photographers' body, the one for Low and Medium, and the one to fall back on.
	const BODY2_OFF3 = /[?&]body=old\b/.test(location.search), BODY2_FILES3 = { mesh: "assets/body2.bin.gz", folds: "assets/body2-folds.webp" };
	const bodyErr3D = e => { window.__ffBodyErr = String((e && e.stack) || e); };   // (the old body is drawn; the reason kept for the checks)
	function readBody3D (buf) {
		const dv = new DataView(buf);
		if (dv.getUint32(0, true) !== 0x32424646) { return null; }   // "FFB2"
		const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true);
		let o = 12;
		const take = (Arr, n) => { const a = new Arr(buf.slice(o, o + n * Arr.BYTES_PER_ELEMENT)); o += n * Arr.BYTES_PER_ELEMENT; return a; };
		const pos = take(Float32Array, nv * 3), n8 = take(Int8Array, nv * 4), uv = Float32Array.from(take(Uint16Array, nv * 2), x => x / 65535), jo = take(Uint8Array, nv * 4), we = take(Uint8Array, nv * 4), ex = take(Uint8Array, nv * 4), idx = take(Uint16Array, ni);
		const nor = new Float32Array(nv * 3), reg = new Uint8Array(nv), cut = new Float32Array(nv * 2), pos0 = pos.slice();
		for (let v = 0; v < nv; v++) {
			pos0[v * 3 + 1] = (((n8[v * 4 + 3] & 255) << 8) + ex[v * 4 + 3]) / 65535 * 34;   // his height there before the legs were made longer (tools/body-make.mjs)
			const x = n8[v * 4], y = n8[v * 4 + 1], z = n8[v * 4 + 2], l = Math.hypot(x, y, z) || 1;
			nor[v * 3] = x / l; nor[v * 3 + 1] = y / l; nor[v * 3 + 2] = z / l;
			const e = ex[v * 4 + 1]; reg[v] = ex[v * 4]; cut[v * 2] = e === 255 ? 9 : e === 254 ? -1 : e / 32; cut[v * 2 + 1] = ex[v * 4 + 2] / 100;
		}
		return { nv, pos, pos0, nor, uv, cut, jo, we, reg, idx };
	}
	// The modelled body's file (laid out in tools/body/pack.py): the close mesh, the light one, and which of the light one's points each close one takes its shade from.
	function readBody23D (buf) {
		const dv = new DataView(buf);
		if (dv.getUint32(0, true) !== 0x33424646) { throw new Error("body2: not FFB3"); }
		let o = 4;
		const take = (Arr, n) => { const a = new Arr(buf.slice(o, o + n * Arr.BYTES_PER_ELEMENT)); o += n * Arr.BYTES_PER_ELEMENT; return a; }, one = () => {
			const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true); o += 8;
			const pos = Float32Array.from(take(Uint16Array, nv * 3), x => x / 1500 - 14), n8 = take(Int8Array, nv * 4), uv = Float32Array.from(take(Uint16Array, nv * 2), x => x / 65535), pos0 = Float32Array.from(take(Int16Array, nv * 3), x => x / 1000), jo = take(Uint8Array, nv * 4), we = take(Uint8Array, nv * 4), ce = take(Uint8Array, nv), tu = take(Uint8Array, nv), lean = take(Int8Array, nv * 3), strong = take(Int8Array, nv * 3), idx = take(Uint16Array, ni);
			const nor = new Float32Array(nv * 3), reg = new Uint8Array(nv), cut = new Float32Array(nv * 2);
			for (let v = 0; v < nv; v++) { for (let c = 0; c < 3; c++) { nor[v * 3 + c] = n8[v * 4 + c] / 127; } reg[v] = n8[v * 4 + 3]; cut[v * 2] = ce[v] === 255 ? 9 : ce[v] === 254 ? -1 : ce[v] / 32; cut[v * 2 + 1] = tu[v] / 100; }
			return { nv, pos, pos0, nor, uv, cut, jo, we, reg, idx, lean, strong, two: true };
		}, close = one(), B = one(); B.close = close; close.from = take(Uint16Array, close.nv); return B;
	}
	const bodyAt3D = (B, ao) => {   // a mesh's points, as the renderer takes them
		const T = THREE, A = (a, k) => new T.BufferAttribute(a, k), at = { position: A(B.pos, 3), normal: A(B.nor, 3), uv: A(B.uv, 2), aCut: A(B.cut, 2), skinIndex: A(B.ji || Uint16Array.from(B.jo), 4), skinWeight: A(B.jw || Float32Array.from(B.we, x => x / 255), 4), aKit: A(B.kit || kitWeights3D(B.nv, B.pos0, B.nor, B.reg), 4), aAO: A(ao || new Float32Array(B.nv).fill(1), 1), aReg: A(Float32Array.from(B.reg), 1), aBp: A(B.pos0, 3) };
		if (B.two) { const four = a => { const o = new Int8Array(B.nv * 4); for (let v = 0; v < B.nv; v++) { o.set(a.subarray(v * 3, v * 3 + 3), v * 4); } return new T.BufferAttribute(o, 4, true); }; at.aLean = four(B.lean); at.aStrong = four(B.strong); }   // (by fours: graphics cards read bytes so)
		return at;
	};
	function loadBody3D (rigs) {
		if (typeof fetch !== "function") { return; }
		fetch("assets/body.bin").then(r => (r.ok ? r.arrayBuffer() : null)).then(buf => {
			const B = buf && G3.fig && G3.fig.rigs === rigs ? readBody3D(buf) : null; if (!B) { return; }
			G3.bodyOld = B; bodyPick3D();
			if (G3.stadium) { crewInto3D(G3.stadium); }   // the photographers behind the goals are this body too
		}).catch(bodyErr3D);
	}
	// Which body the men should have now, and his change into it (High: the modelled one). True when there is one to draw.
	const BODY23 = { state: 0, raw: null, folds: null };
	function bodyPick3D () {
		const F = G3.fig, b = BODY23, high = !BODY2_OFF3 && gfxLevel === "high" && typeof rv2 === "function" && rv2();
		if (high && !b.state && typeof DecompressionStream !== "undefined") {
			b.state = 1;
			Promise.all([ fetch(BODY2_FILES3.mesh).then(r => { if (!r.ok) { throw new Error(`body2 ${r.status}`); } return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }), new THREE.TextureLoader().loadAsync(BODY2_FILES3.folds) ]).then(([ buf, t ]) => { t.flipY = false; b.folds = t; b.raw = readBody23D(buf); b.state = 2; bodyPick3D(); }).catch(e => { b.state = -1; bodyErr3D(e); });
		}
		const want = high && b.state === 2 && HEADS3 && HEADS3.on && HEADS3.ready && !window.__ffBodyOld ? b.raw : G3.bodyOld;
		if (!F || !want) { return false; }
		if (F.bodyIs !== want) { wearBody3D(F.rigs, want); }
		return true;
	}
	function wearBody3D (rigs, B) {
		const T = THREE, F = G3.fig, two = !!B.two, v2 = typeof rv2 === "function" && rv2(), at = bodyAt3D(B);
		// Render v2: a physically lit body (soft cloth and skin, the sky's light in the folds); else as before.
		const mat = v2 ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, envMapIntensity: 0.9 }) : new T.MeshLambertMaterial({ vertexColors: true });
		bodyTex3D(two);
		mat.onBeforeCompile = sh => { sh.fragmentShader = skinLight3D(sh.fragmentShader, SHIRT_LIGHT3, "fSkin", "ffPore"); sh.uniforms.ffSkinNight = FF_SHADE3.ffNight; sh.uniforms.ffSkinCap = FF_SHADE3.ffCap; bodyShader3D(sh, two); softShade3D(sh); };
		mat.customProgramCacheKey = () => `ff-body4${v2 ? "" : "l"}${two ? "-2" : ""}`;
		const ix = new T.BufferAttribute(B.idx, 1), old = [];
		if (F.hi) { for (const h of F.hi.pool) { G3.scene.remove(h.m); old.push(h.m); } } F.hi = undefined;
		for (const r of rigs) {
			if (r.body) { G3.scene.remove(r.body); old.push(r.body); }
			bodyJoints3D(r, two); bindPose3D(r, two);
			const prm = () => { const p = new T.Object3D(); p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; return p; }, p1 = prm(), p2 = prm();   // his kit's values, never in the scene, identity when bound
			const m = bodyMesh3D(bodyGeo3D(at, ix, B.nv), mat, new T.Skeleton(bodyBones3(r, p1, p2)));
			resetRig3D(r);
			r.body = m; r.bodyReg = B.reg; r.bodyKey = ""; r.bodyPrm = p1; r.bodyPrm2 = p2;
			G3.scene.add(m);
		}
		for (const m of old) { m.geometry.dispose(); m.skeleton.dispose(); } if (F.bodyMat) { F.bodyMat.dispose(); }
		if (v2) { const t0 = performance.now(); if (!B.ao) { B.ao = bodyAO3D(rigs[0], B.nv, B.pos, B.nor, B.jo, B.we, B.idx, B.reg); if (two) { for (let v = 0; v < B.nv; v++) { if (B.reg[v] === 7) { B.ao[v] = 0.95; } else if (B.reg[v] === 0 && B.pos0[v * 3 + 1] > 20) { B.ao[v] = Math.max(B.ao[v], 0.95); } } } } at.aAO.array.set(B.ao); G3.aoMs = performance.now() - t0; at.aAO.needsUpdate = true; resetRig3D(rigs[0]); }   // how much of the sky each point of him sees (baked once)
		F.body = true; F.bodyIs = G3.bodyRaw = B; F.bodyMat = mat; F.bodyV2 = !!v2; F.bodyAO = v2 ? at.aAO : null;
		if (gfx3().feet) { hiBody3D(); }   // the finer bodies made now (about 20 ms), not on the first close-up of the match
		// The shaders for the body (and anything else not yet drawn) are built now, in the background, rather than
		// on the first frame of the match.
		if (G3.renderer && G3.renderer.compileAsync && G3.cam) { G3.renderer.compileAsync(G3.scene, G3.cam).catch(() => { /* drawn as before */ }); }
	}
	// The modelled man's shoulders are a little closer together than the old body's.
	// His head a touch larger against the taller, slimmer man (4.25 of 31.4: 7.4 heads high).
	const two3 = () => !!(G3.fig && G3.fig.bodyIs && G3.fig.bodyIs.two), HEAD_K23 = 0.95;
	function bodyJoints3D (r, two) { r.head.scale.setScalar(two ? HEAD_K23 : 0.88); r.head.position.x = two ? 0.3 : 0; FF_SHADE3.ffTwo.value = two ? 1 : 0; const w = two ? 3.3 : SHOULDER3; for (const i of [ 0, 1 ]) { for (const n of [ r.sh[i], r.half[i][0], r.half[i][1], r.half[i][2] ]) { n.position.z = i ? w : -w; } } }
	// The pictures the body's shader reads: the folds of the cloth (flat until they load), and the prints (41's canvases).
	function bodyTex3D (two) {
		const T = THREE, F = G3.fig, B = BODY_TEX3, an = Math.min(4, G3.renderer.capabilities.getMaxAnisotropy ? G3.renderer.capabilities.getMaxAnisotropy() : 1);
		B.ffNums.value = F.nums.material.map; B.ffNames.value = F.nameTex; B.ffChest.value = F.chestTex;
		for (const u of [ B.ffNums, B.ffNames, B.ffChest ]) { u.value.anisotropy = an; }
		if (two) { B.ffFold.value = BODY23.folds; BODY23.folds.anisotropy = an; return; }
		const flat = new T.DataTexture(new Uint8Array([ 128, 128, 255, 255 ]), 1, 1); flat.needsUpdate = true; B.ffFold.value = flat;
		const tx = new T.TextureLoader().load("assets/kit-folds.png", t => { if (!two3()) { B.ffFold.value = t; } });
		tx.flipY = false; tx.anisotropy = an;
	}
	// Which cell of the names' picture holds this name in this colour (painted there when it is not yet; the cell
	// longest unused is painted over), or -1.
	function nameCell3 (F, label) {
		const C = F.nameAt || (F.nameAt = new Map()); let k = C.get(label);
		if (k !== undefined) { C.delete(label); C.set(label, k); return k; }
		const g = F.nameCv.getContext && F.nameCv.getContext("2d"); if (!g) { return -1; }
		if (C.size < 32) { k = C.size; } else { const old = C.keys().next().value; k = C.get(old); C.delete(old); }
		C.set(label, k); nameInto3(g, k, label); F.nameTex.needsUpdate = true;
		return k;
	}
	function nameInto3 (g, k, label) {
		const [ name, ink ] = label.split("|"), W = g.canvas.width / 4, H = g.canvas.height / 8, x0 = (k % 4) * W, y0 = Math.floor(k / 4) * H;
		g.clearRect(x0, y0, W, H);
		g.fillStyle = ink; g.font = `800 ${Math.round(H * 0.625)}px 'Barlow', 'Helvetica Neue', Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
		g.fillText(name, x0 + W / 2, y0 + H * 0.53, W * 0.94);
	}
	// Paint a body's kit by region (tools/body-make.mjs): 0 skin, 1 shirt, 2 shorts, 3 socks, 4 boots, 5 the arm below the
	// sleeve, 6 hand. The shirt's pattern, the trims and every line are drawn per pixel (bodyShader3D).
	// A keeper's gloves on the hand (at rest: arms out along z, palms down): a padded back in the glove's colour, a
	// latex palm, and a broad strap round the wrist. Returns [ colour index, how far it stands off the hand ]
	// (cols[7] the palm, cols[8] the strap).
	function gloveAt3D (az, ny) {
		if (az < 14.6) { return [ 8, 0.55 ]; }   // the strap, the bulkiest part
		const palm = ny < -0.25 || (az > 15.7 && ny < 0.15);   // the palm, and the inside of the fingers as they curl under
		return [ palm ? 7 : 6, palm ? 0.3 : 0.42 ];
	}
	function paintBody3D (rig, cols, gk, hi = null) {
		const key = `${cols.join("|")}|${gk ? 1 : 0}`, on = hi || rig;   // (hi: one of the finer bodies, painted for him: hiBody3D)
		if (on.bodyKey === key) { return; }
		on.bodyKey = key;
		const C = G3.fig.C, g = (hi ? hi.m : rig.body).geometry, a = g.attributes.color, P = g.attributes.position, N = g.attributes.normal, Q = g.attributes.aBp, reg = hi ? hi.reg : rig.bodyReg;
		const two = two3(), gloved = cols[6] !== cols[0], puff = g.attributes.aPuff, sk = g.attributes.aSkinC, rgb = cols.map(c => { C.set(c); return [ C.r, C.g, C.b ]; });
		for (let v = 0; v < reg.length; v++) {
			const r = reg[v] === 7 ? 0 : reg[v]; let c = rgb[r], pf = 0;   // (7: his bare chest)
			if (r === 6 && gloved) { const [ k, f ] = two ? gloveAt3D(Math.abs(Q.getZ(v)), 0.643 * N.getY(v) + 0.766 * N.getZ(v) * Math.sign(P.getZ(v))) : gloveAt3D(Math.abs(P.getZ(v)), N.getY(v)); c = rgb[k]; pf = f; }   // region 6 is a hand: gloved when it isn't skin
			else if (r === 2 && gk) { pf = 0.12 * clamp((Math.abs(P.getZ(v)) - 2.4) / 0.8, 0, 1); }   // a keeper's padded shorts, at the hips
			a.setXYZ(v, c[0], c[1], c[2]); puff.array[v] = r === 6 && two ? pf * 0.42 : pf; sk.setXYZ(v, rgb[0][0], rgb[0][1], rgb[0][2]);
		}
		a.needsUpdate = true; sk.needsUpdate = true; puff.needsUpdate = true;
	}
	// This frame's values for the body's shader, written into his two spare joints (KIT_BONE3, KIT_BONE3B).
	const PK8 = new Map();   // colours packed for the shader, by name
	function kitValues3D (rig, kit, num, skin, trim, stripe) {
		const F = G3.fig, C = F.C, sh = rig.shirtHead, e = rig.bodyPrm.matrixWorld.elements, f = rig.bodyPrm2.matrixWorld.elements, hem = rig.hem;
		const pk8 = c => { let k = PK8.get(c); if (k === undefined) { C.set(c); k = Math.round(Math.sqrt(C.r) * 255) + Math.round(Math.sqrt(C.g) * 255) * 256 + Math.round(Math.sqrt(C.b) * 255) * 65536; if (PK8.size > 400) { PK8.clear(); } PK8.set(c, k); } return k; };
		C.set(sh ? skin : trim); e[0] = C.r; e[1] = C.g; e[2] = C.b;
		e[4] = pk8(kit.tapeCol || "#f2f2ee"); e[5] = pk8(kit.socks || kit.shirt); e[6] = pk8(kit.boots || "#1a1a1a");
		e[8] = kit.bulk || 0; e[9] = kit.tape || 0; e[10] = !kit.sleeves ? 1 : kit.arm && kit.arm !== kit.shirt ? 0.7 : 0;   // (0.7: a bib, or a short sleeve, over long ones of another colour)
		 e[11] = sh ? 1 : kit.captain ? (deltaE(kit.shirt, "#f4f1e6") < 25 ? 3 : 2) : 0;   // (2, 3: the captain's band, white or dark)
		e[12] = hem ? hem[0] : 0; e[13] = hem ? hem[1] : 0; e[14] = hem ? hem[2] : 0; rig.hem = null;
		{ C.set(stripe); const r = C.r, g = C.g, b = C.b; C.set(kit.shorts); const pk = (lo, hi) => Math.round(Math.sqrt(lo) * 4095) + Math.round(Math.sqrt(hi) * 4095) * 4096; e[3] = pk(r, C.r); e[7] = pk(g, C.g); e[15] = pk(b, C.b); }   // the band round the hem of the shorts (in the spare corner of each column)
		const on = num !== null && num !== undefined && !sh;
		f[0] = on ? clamp(Math.round(num), 0, 99) : -1; f[1] = on && kit.name ? nameCell3(F, `${kit.name.replace(/^.*?\.\s*/, "").toUpperCase()}|${kit.ink}`) : -1;
		f[2] = on && !kit.gk && (kit.team === 0 || kit.team === 1) ? kit.team : -1; f[3] = pk8(kit.ink || "#ffffff");
		f[4] = pk8(kit.numOut || kit.shirt); f[5] = 0; f[6] = pk8(kit.second || kit.shirt); f[7] = sh ? 0 : kit.pattern || 0;
		f[8] = rig.lift[0]; f[9] = rig.lift[1]; f[10] = rig.flex[0]; f[11] = rig.flex[1];
		f[13] = kit.sleeves && !on && (kit.shorts === kit.shirt || kit.shorts === kit.socks) ? 1 : 0;   // the staff: a coat or a tracksuit, and long trousers with it
	}
