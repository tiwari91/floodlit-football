	// ---------- modelled heads ----------
	// On High graphics every man's head is a modelled one (tools/heads, made in Blender), in place of the painted ones of 41,
	// which stay for Light and Medium, for a shirt pulled over the head, until these are here, and for good if they never come
	// (or with ?heads=old). Ten men were modelled; all share one mesh and one picture layout, so a player's face can be a mix of
	// two of them, and any brow, beard, hairline or style of hair fits any face. All heads are one draw (instanced): where each
	// man's points stand and how his face moves them is in one picture (ffHeads) the vertex shader reads, and who wears what
	// this frame is in another (ffMen, a row a man). His skin tone, hair, style and facial hair come from his look, as before.
	const HEADS3 = /[?&]heads=old\b/.test(location.search) ? null : { state: 0, hair: {}, ready: false };
	const HEAD_FAR3 = [ 170, 190 ];   // he takes the light mesh when he stands shorter than this in the picture (px), the full one when taller
	const HEAD_IN3 = "abcdefghjk", MEN_W3 = 12, HEADS_W3 = 2048;
	// Who a look can be: by tone of skin (from the fairest), the modelled men his face is made from.
	const HEAD_KIN3 = [ [ 0.77, "adcge" ], [ 0.65, "ecagdh" ], [ 0.52, "efhg" ], [ 0.38, "fbhj" ], [ 0.26, "bjk" ], [ -1, "kjb" ] ];
	const HEAD_MIX3 = [ 0.05, 0.3, 0.18, 0.26, 0.12, 0.34 ];
	const HEAD_FILES3 = { heads: "assets/heads/heads.bin.gz", crop: "assets/heads/hair-crop.bin.gz", side: "assets/heads/hair-side.bin.gz", back: "assets/heads/hair-back.bin.gz", tied: "assets/heads/hair-tied.bin.gz", curls: "assets/heads/hair-curls.bin.gz", rows: "assets/heads/hair-rows.bin.gz" };   // (whole names, so the build can stamp them)
	async function headFile3D (name) {   // a squeezed file: a header in JSON, then numbers
		const r = await fetch(HEAD_FILES3[name], { priority: "low" }); if (!r.ok) { throw new Error(name); }
		let buf = await r.arrayBuffer(); const b = new Uint8Array(buf);
		if (b[0] === 0x1f && b[1] === 0x8b) { buf = await new Response(new Blob([ buf ]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); }
		const n = new DataView(buf).getUint32(4, true), TY = { i16: Int16Array, i8: Int8Array, u16: Uint16Array, u8: Uint8Array };
		const get = ([ at, len, ty ]) => new TY[ty](buf, 8 + n + at, len), fl = (a, k) => Float32Array.from(get(a), x => x / k);
		return { J: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), get, fl };
	}
	const headErr3D = e => { window.__ffHeadsErr = String((e && e.stack) || e); };   // (the painted heads go on being drawn)
	function loadHeads3D () {
		const H = HEADS3; if (H.state || gfxLevel !== "high" || !G3.renderer || typeof fetch !== "function" || typeof DecompressionStream === "undefined") { return; }
		H.state = 1;
		const T = THREE, tl = new T.TextureLoader(), an = Math.min(4, G3.renderer.capabilities.getMaxAnisotropy()), files = { skin: "assets/heads/skin.webp", form: "assets/heads/form.webp", mask: "assets/heads/mask.webp", hairs: "assets/heads/hairs.webp", where: "assets/heads/where.webp", strands: "assets/heads/strands.webp" };
		const pic = k => tl.loadAsync(files[k]).then(t => { t.anisotropy = an; if (k === "skin") { t.colorSpace = T.SRGBColorSpace; } if (k === "where") { t.generateMipmaps = false; t.minFilter = T.LinearFilter; } if (k === "strands") { t.wrapS = t.wrapT = T.RepeatWrapping; } return t; });
		Promise.all([ headFile3D("heads"), ...Object.keys(files).map(pic) ]).then(([ f, skin, form, mask, hairs, where, strands ]) => {
			H.data = f; H.tex = { skin, form, mask, hairs, where, strands }; H.state = 2;
		}).catch(e => { H.state = -1; headErr3D(e); });
	}
	// Once the files are in: the picture of points, the row of men and the two meshes, for the scene as it is now.
	function makeHeads3D () {
		const H = HEADS3, T = THREE, { J, get, fl } = H.data, nm = J.men.length, nv = J.near.pos[1] / 3, nf = J.far.pos[1] / 3, W = HEADS_W3;
		const offF = (nm + 1) * nv * 10, offE = offF + (nm + 1) * nf * 2, px = offE + nm * 2, D = new Float32Array(W * Math.ceil(px / W) * 4);
		const mean = { near: fl(J.near.pos, 6000), far: fl(J.far.pos, 6000) }, put = (at, step, a, base) => { for (let v = 0, n = a.length / 3; v < n; v++) { for (let c = 0; c < 3; c++) { D[(at + v * step) * 4 + c] = a[v * 3 + c] + (base ? base[v * 3 + c] : 0); } } };
		J.men.forEach((m, i) => {
			put(i * nv * 10, 10, fl(m.near.pos, 6000), mean.near); put(i * nv * 10 + 1, 10, fl(m.near.nor, 127)); put(offF + i * nf * 2, 2, fl(m.far.pos, 6000), mean.far); put(offF + i * nf * 2 + 1, 2, fl(m.far.nor, 127));
			m.mpos.forEach((a, k) => { put(i * nv * 10 + 2 + k * 2, 10, fl(a, 30000)); put(i * nv * 10 + 3 + k * 2, 10, fl(m.mnor[k], 63)); });
			put(offE + i * 2, 1, m.eye.flat());
		});
		put(nm * nv * 10, 10, mean.near); put(nm * nv * 10 + 1, 10, fl(J.near.nor, 127));   // the average man last: the hair was grown on him
		H.heads = new T.DataTexture(D, W, D.length / 4 / W, T.RGBAFormat, T.FloatType); H.heads.needsUpdate = true;
		H.rows = new Float32Array(MEN_W3 * MAXF3 * 4); H.menT = new T.DataTexture(H.rows, MEN_W3, MAXF3, T.RGBAFormat, T.FloatType); H.menT.needsUpdate = true;
		H.eye = J.men.map(m => m.eye); H.at = { nv, nf, offF, offE, nm };
		H.lod = [ J.near, J.far ].map((d, i) => {
			const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(fl(d.pos, 6000), 3)); g.setAttribute("normal", new T.BufferAttribute(fl(d.nor, 127), 3)); g.setAttribute("uv", new T.BufferAttribute(fl(d.uv, 65535), 2)); g.setIndex(new T.BufferAttribute(get(d.idx), 1));
			const aux = get(d.aux), ax = new Float32Array(aux.length); for (let k = 0; k < aux.length; k++) { ax[k] = k % 4 === 1 || k % 4 === 2 ? aux[k] / 255 : aux[k]; } g.setAttribute("aAux", new T.BufferAttribute(ax, 4));
			const q = headMesh3D(g, headSkin3D(!i)); q.m.castShadow = true; return q;
		});
		H.styles = {}; H.fig = G3.fig;
	}
	function headMesh3D (g, mat) {
		const T = THREE, slot = new T.InstancedBufferAttribute(new Float32Array(MAXF3), 1).setUsage(T.DynamicDrawUsage); g.setAttribute("aSlot", slot);
		const q = new T.InstancedMesh(g, mat, MAXF3); q.instanceMatrix.setUsage(T.DynamicDrawUsage); q.frustumCulled = false; q.count = 0; G3.scene.add(q); return { m: q, slot, n: 0 };
	}
	// A style of hair: fetched the first time a man who wears it is about to be drawn, then made into its two meshes.
	function hairStyle3D (name) {
		const H = HEADS3, f = H.hair[name];
		if (!f) { H.hair[name] = { state: 1 }; headFile3D(name).then(d => { H.hair[name] = { state: 2, d }; }).catch(e => { H.hair[name] = { state: -1 }; headErr3D(e); }); return null; }
		if (f.state !== 2) { return null; }
		if (!H.styles[name]) {
			const T = THREE, { J, get, fl } = f.d;
			H.styles[name] = [ J.near, J.far ].map(d => {
				const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(fl(d.pos, 6000), 3)); g.setAttribute("normal", new T.BufferAttribute(fl(d.nor, 127), 3)); g.setAttribute("aHuv", new T.BufferAttribute(fl(d.uv, d.uvk), 2)); g.setAttribute("aHx", new T.BufferAttribute(fl(d.x, 127), 4));
				const y = fl(d.y, 127); for (let k = 0; k < y.length; k += 4) { y[k] *= 127 / 80; } g.setAttribute("aHy", new T.BufferAttribute(y, 4)); g.setAttribute("aBind", new T.BufferAttribute(Float32Array.from(get(d.bind)), 2)); g.setIndex(new T.BufferAttribute(get(d.idx), 1));
				return headMesh3D(g, headHair3D(J.kind));
			});
		}
		return H.styles[name];
	}
	const headGlsl3D = () => { const { nv, nf, offF, offE, nm } = HEADS3.at; return `
					uniform highp sampler2D ffHeads; uniform highp sampler2D ffMen; attribute float aSlot;
					vec3 hAt (int i) { return texelFetch(ffHeads, ivec2(i % ${HEADS_W3}, i / ${HEADS_W3}), 0).xyz; }
					vec4 hMan (int k) { return texelFetch(ffMen, ivec2(k, int(aSlot)), 0); }
					vec3 hMix (vec4 who, int k) { return mix(hAt(int(who.x) * ${nv * 10} + k), hAt(int(who.y) * ${nv * 10} + k), who.z); }
					vec3 hMixF (vec4 who, int k) { return mix(hAt(${offF} + int(who.x) * ${nf * 2} + k), hAt(${offF} + int(who.y) * ${nf * 2} + k), who.z); }
					vec3 hEyeAt (vec4 who, int k) { return mix(hAt(${offE} + int(who.x) * 2 + k), hAt(${offE} + int(who.y) * 2 + k), who.z); }
					vec3 hMean (int k) { return hAt(${nm * nv * 10} + k); }
					vec3 ffTurn (vec3 p, vec4 q) { return p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p); }`; };
	// The skin, the eyes and the mouth. The light is the painted heads' own (skinLight3D, faceFill3D), so face, neck and arms agree.
	function headSkin3D (near) {
		const T = THREE, H = HEADS3, X = H.tex, mat = new T.MeshLambertMaterial({ color: 0xffffff, map: X.skin, normalMap: X.form, side: near ? T.DoubleSide : T.FrontSide, shadowSide: T.BackSide }), R = Math.ceil(HEAD_IN3.length / 5);
		mat.onBeforeCompile = sh => {
			Object.assign(sh.uniforms, { ffHeads: { value: H.heads }, ffMen: { value: H.menT }, ffMask: { value: X.mask }, ffHairs: { value: X.hairs }, ffWhere: { value: X.where }, ffSkinNight: FF_SHADE3.ffNight, ffSkinCap: FF_SHADE3.ffCap, ffFace: FF_SHADE3.ffFace, ffTwo: FF_SHADE3.ffTwo });
			const vary = "varying vec4 vAux; varying vec3 vRest; varying vec2 vHu; flat varying vec3 vTone; flat varying vec4 vHr; flat varying vec4 vGz; flat varying vec4 vFx; flat varying vec4 vBd; flat varying vec4 vSc; flat varying vec4 vBr; flat varying vec3 vE0; flat varying vec3 vE1;";
			sh.vertexShader = sh.vertexShader
				.replace("#include <common>", `#include <common>\nuniform float ffTwo; attribute vec4 aAux; ${headGlsl3D()} ${vary}`)
				.replace("#include <uv_vertex>", `#include <uv_vertex>
					vec4 hWho = hMan(0); vHu = uv; { float c = hWho.x; vec2 hc = (vec2(mod(c, 5.0), ${R - 1}.0 - floor(c / 5.0)) + uv) / vec2(5.0, ${R}.0); vMapUv = hc; vNormalMapUv = hc; }`)
				.replace("#include <beginnormal_vertex>", `
					vec4 hNq = hMan(4); vTone = hMan(1).rgb; vHr = hMan(2); vFx = hMan(3); vGz = hMan(5); vBd = hMan(6); vSc = hMan(7); vBr = hMan(9); vAux = aAux; vE0 = hEyeAt(hWho, 0); vE1 = hEyeAt(hWho, 1);
					vec3 hMv = vec3(0.0); vec3 objectNormal; int hK = gl_VertexID * ${near ? 10 : 2};
					${near ? `vRest = hMix(hWho, hK); objectNormal = hMix(hWho, hK + 1); int hO = int(hWho.x) * ${H.at.nv * 10} + hK;
					for (int k = 0; k < 4; k++) { float w = vFx[k]; if (w > 0.002) { hMv += w * hAt(hO + 2 + k * 2); objectNormal += w * hAt(hO + 3 + k * 2); } }` : "vRest = hMixF(hWho, hK); objectNormal = hMixF(hWho, hK + 1);"}
					objectNormal = normalize(mix(objectNormal, ffTurn(objectNormal, hNq), aAux.y));`)
				.replace("#include <begin_vertex>", `
					vec3 transformed = vRest + hMv;
					transformed.xz = vec2(-0.27, 0.0) + (transformed.xz - vec2(-0.27, 0.0)) * (1.0 - 0.45 * ffTwo * smoothstep(-0.85, -1.4, transformed.y));   // the foot of his neck down inside the modelled body's own
					transformed = mix(transformed, ffTurn(transformed, hNq), aAux.y);   // the foot of the neck stays with the shoulders when he turns his head`);
			sh.fragmentShader = sh.fragmentShader
				.replace("#include <common>", `#include <common>
					uniform sampler2D ffMask; uniform sampler2D ffHairs; uniform sampler2D ffWhere; ${vary}
					float hShine = 0.5, hSky = 1.0, hEye = 0.0, hGlint = 0.0, hIn = 1.0;
					float hHash (vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
				.replace("#include <map_fragment>", `
					vec4 hM = texture2D(ffMask, vMapUv); hShine = hM.r; hSky = hM.g; float hFar = smoothstep(250.0, 900.0, length(vViewPosition)), hSm = ${FACE_SMALL3};
					if (vAux.x > 0.5 && vAux.x < 1.5) {
						// an eyeball: worked out rather than painted, so it can look about. d: the way out from its middle; g: where he looks
						hEye = 1.0;
						vec3 d = normalize(vRest - mix(vE0, vE1, step(0.5, vAux.w))); float sd = mix(1.0, -1.0, step(0.5, vAux.w));
						vec3 g = vec3(cos(vGz.x) * cos(vGz.y), sin(vGz.y), sin(vGz.x) * cos(vGz.y));
						vec3 gu = normalize(vec3(0.0, 1.0, 0.0) - g * g.y), gs = cross(g, gu); vec2 e = vec2(dot(d, gs), dot(d, gu)); float r = length(e), an = atan(e.y, e.x), px = fwidth(r) + 0.004;
						vec3 white = vec3(0.50, 0.46, 0.43) * (1.0 - 0.3 * smoothstep(0.35, 0.95, abs(d.z))); white = mix(white, vec3(0.5, 0.2, 0.16), 0.55 * smoothstep(0.62, 0.95, -d.z * sd));   // pink at the inner corner
						white = mix(white, vec3(0.55, 0.22, 0.18), 0.2 * smoothstep(0.5, 0.9, r) * smoothstep(0.55, 0.9, hHash(floor(vec2(an * 9.0, 1.0)))));
						vec3 ic = vGz.z < 0.5 ? vec3(0.055, 0.024, 0.011) : vGz.z < 1.5 ? vec3(0.11, 0.055, 0.022) : vGz.z < 2.5 ? vec3(0.09, 0.10, 0.05) : vec3(0.10, 0.15, 0.20);
						float ray = 0.75 + 0.25 * sin(an * 23.0 + sin(an * 7.0) * 2.0) * sin(an * 41.0); vec3 iris = ic * mix(1.5, 0.8, smoothstep(0.16, 0.42, r)) * mix(1.0, ray, 0.6); iris *= 1.0 - 0.75 * smoothstep(0.34, 0.43, r); iris *= 1.0 + 0.5 * smoothstep(0.1, -0.3, e.y);
						iris = mix(vec3(0.004), iris, smoothstep(0.15 - px, 0.15 + px, r));
						diffuseColor.rgb = mix(iris, white, smoothstep(0.43 - px, 0.43 + px, r));
						float lid = 0.36 - 0.10 * (vFx.z + vFx.y); diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(lid + 0.16, lid - 0.1, d.y)) * mix(0.55, 1.0, smoothstep(0.95, 0.6, abs(d.z))) * mix(1.0, 0.6, hFar);   // in the shade of the lid and its lashes
						hGlint = (1.0 - smoothstep(0.045, 0.07 + px, length(e - vec2(0.12, 0.15)))) + 0.35 * (1.0 - smoothstep(0.03, 0.05 + px, length(e - vec2(-0.14, -0.1))));   // the lamps' own reflection, near the pupil whichever way he looks
						diffuseColor.rgb = mix(diffuseColor.rgb, vTone * 0.5, 0.85 * hSm); hSky = 0.9; hShine = 0.0;   // small in the picture: a soft shadow in his own skin's tone, or iris, lid and lashes run together into a black bar
					} else if (vAux.x > 1.5) {
						diffuseColor.rgb = texture2D(map, vMapUv).rgb * 1.5; if (vAux.x > 2.5) { diffuseColor.rgb = mix(vHr.rgb * 0.12 + 0.004, vTone * 0.5, 0.85 * hSm); } else { diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(0.75, 0.2, abs(vRest.z)); }
						hSky = vAux.x > 2.5 ? 1.0 : 0.5; hShine = vAux.x > 2.5 ? 0.0 : hM.r * 0.8;
					} else {
						vec3 hTx = texture2D(map, vMapUv).rgb * 2.0; hTx = mix(vec3(dot(hTx, vec3(0.3, 0.59, 0.11))), hTx, mix(0.6, 0.95, smoothstep(0.35, 0.6, vTone.g))); diffuseColor.rgb = vTone * hTx; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 0.99, 0.95), mix(0.26, 0.08, smoothstep(0.35, 0.6, vTone.g))); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.02, 0.93, 0.86), smoothstep(0.45, 0.8, vTone.g));   // (a little less orange than the tone he is given)
						// what grows on it, in his own hair's colour: his brows, the roots of the hair on his head (cut to his own hairline,
						// thinner toward it if his sides are faded), and as much of each part of a beard as he wears
						vec2 hW = vec2(clamp(vHu.x, 0.003, 0.997) / 3.0, vHu.y); vec3 w1 = texture2D(ffWhere, hW).rgb, w2 = texture2D(ffWhere, hW + vec2(0.33333, 0.0)).rgb, w3 = texture2D(ffWhere, hW + vec2(0.66667, 0.0)).rgb, hS = texture2D(ffHairs, vHu).rgb;
						float ab = w1.r * 2.0 - 0.5 - vSc.x - vSc.w * w1.g + (hS.b - 0.4) * 0.09;
						float sc = clamp(smoothstep(-0.05, 0.2, ab) * mix(1.0, smoothstep(0.0, 0.75, ab), vSc.y) * vSc.z * mix(0.5 + 0.95 * hS.b, 1.0, clamp((vSc.z - 1.0) * 2.0, 0.0, 1.0) * smoothstep(0.08, 0.35, ab)), 0.0, 1.0);
						float bd = max(max(w2.r * vBd.x, w2.g * vBd.y), max(w2.b * vBd.z, w3.r * vBd.w)); bd = clamp(bd * bd * 0.8 + bd * hS.b * 0.55, 0.0, 0.97);
						float bw = clamp(mix(hS.r, hS.g, vBr.x) * vBr.y, 0.0, 1.0);
						diffuseColor.rgb = mix(diffuseColor.rgb, vHr.rgb * (0.8 + 0.25 * smoothstep(0.08, 0.25, vHr.g)), sc * 0.97); diffuseColor.rgb = mix(diffuseColor.rgb, vHr.rgb * 0.62 + diffuseColor.rgb * 0.04, bd); diffuseColor.rgb = mix(diffuseColor.rgb, vHr.rgb * vBr.z, bw * (0.96 - 0.4 * hSm));
						hShine *= 1.0 - 0.75 * max(sc, max(bd, bw));
						hSky = mix(hSky, max(hSky, 0.6), hSm);   // (and the hollows eased with them)
						if (!gl_FrontFacing) { diffuseColor.rgb = vec3(0.035, 0.008, 0.006); hShine = 0.0; hIn = 0.12; }   // the skin seen from inside: the dark of an open mouth
					}`)
				.replace("#include <normal_fragment_maps>", `
					if (vAux.x < 0.5) {
						#include <normal_fragment_maps>
					}`);
			sh.fragmentShader = faceFill3D(skinLight3D(sh.fragmentShader, SKIN_LIGHT3, "", "(hShine * 1.7)"))
				.replace("vec3 outgoingLight =", `
					{
						// in the hollows (under the brow, beside the nose, inside the ear) less sky gets in, and what does comes back red off the skin
						vec3 hAo = pow(vec3(hSky), vec3(0.85, 1.1, 1.2)); reflectedLight.indirectDiffuse *= hAo; reflectedLight.directDiffuse *= mix(vec3(1.0), hAo, 0.55) * smoothstep(0.02, 0.3, hSky);
						if (hEye > 0.5) {   // wet: a small hard light from each lamp, and the sky's pale band along the top
							vec3 eV = normalize(vViewPosition), eR = reflect(-eV, normal), eU = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float eN = (1.0 - hFar) * (1.0 - hSm);
							reflectedLight.directDiffuse += vec3(0.10, 0.11, 0.12) * smoothstep(0.15, 0.6, dot(eR, eU)) * eN;
							#if NUM_DIR_LIGHTS > 0
							for (int i = 0; i < NUM_DIR_LIGHTS; i++) { reflectedLight.directDiffuse += directionalLights[i].color * (0.9 * pow(max(dot(eR, directionalLights[i].direction), 0.0), 180.0)) * eN; }
							#endif
							reflectedLight.directDiffuse += vec3(0.8) * hGlint * (1.0 - vFx.w) * eN;
						}
						reflectedLight.directDiffuse *= hIn; reflectedLight.indirectDiffuse *= hIn;
					}
					vec3 outgoingLight =`);
		};
		mat.customProgramCacheKey = () => `ff-head-${near ? "near" : "far"}`;
		return mat;
	}
	// The hair: locks cut from a picture (crop), or thin layers of curls one over another (curls). Edges softened by the
	// picture's own smoothing (alpha to coverage), so nothing has to be sorted.
	function headHair3D (kind) {
		const T = THREE, H = HEADS3, curls = kind === "shell", rows = kind === "rows", mat = new T.MeshLambertMaterial({ color: 0xffffff, side: curls || rows ? T.FrontSide : T.DoubleSide, alphaTest: 0.5 }); mat.alphaToCoverage = true;
		mat.onBeforeCompile = sh => {
			Object.assign(sh.uniforms, { ffHeads: { value: H.heads }, ffMen: { value: H.menT }, ffHair: { value: H.tex.strands }, ffSkinNight: FF_SHADE3.ffNight, ffSkinCap: FF_SHADE3.ffCap, ffFace: FF_SHADE3.ffFace });
			const vary = "varying vec2 vHuv; varying vec4 vHx; varying vec3 vHt; flat varying vec3 vCol; varying float vAb; flat varying float vCurl; varying vec3 vRp;";
			// It rides on two points of his head: from where they stand on the average man (whose scalp it was grown on) to where
			// they stand on his. p: cards: how long on top, how long at the sides, mirrored (-1); curls: how thick on top, at the
			// sides, more over the brow, how big the curls; braids: how much hangs free.
			sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\nattribute vec2 aHuv; attribute vec4 aHx; attribute vec4 aHy; attribute vec2 aBind; ${headGlsl3D()} ${vary}`)
				.replace("#include <begin_vertex>", `
					vec4 hWho = hMan(0), hP = hMan(8), hSc = hMan(7); int bA = int(aBind.x) * 10, bB = int(aBind.y) * 10; vCol = hMan(10).rgb; vHuv = aHuv; vHx = aHx; vCurl = hP.w;
					vec3 hRef = 0.5 * (hMean(bA) + hMean(bB)), hNow = 0.5 * (hMix(hWho, bA) + hMix(hWho, bB)); float hAb = aHy.x - hSc.x - hSc.w * aHy.y; vAb = hAb; vec3 transformed;
					${curls ? `float hTh = (mix(hP.y, hP.x, aHy.z) + hP.z * aHx.y) * smoothstep(0.0, mix(0.45, 0.9, hSc.y), hAb) + 0.012; transformed = position + hNow - hRef + normal * (hTh * aHx.x); vHx.y = hTh;`
						: rows ? "transformed = hNow + position - hRef; vRp = position; if (aHuv.x > 3.0) { transformed += normal * (0.17 * aHx.x * smoothstep(0.0, 0.25, hAb) + 0.01); } else { vAb = 9.0; if (aHy.w > hP.x) { transformed = hNow; } }"
						: "float hM = hP.z < 0.0 ? -1.0 : 1.0, hL = mix(hP.y, hP.x, aHy.z); vec3 hF = vec3(1.0, 1.0, hM); hL *= mix(smoothstep(-0.05, 0.4, hAb), 1.0, 0.75 * aHy.z); if (hAb < 0.02 + 0.1 * hSc.y + 0.4 * hSc.y * (1.0 - aHy.z)) { hL = 0.0; } transformed = hNow + ((position - hRef) * hL) * hF; vHx.xyz *= hF;"}
					vHt = normalize(normalMatrix * mat3(instanceMatrix) * ${curls ? "vec3(0.0, 1.0, 0.0)" : "vHx.xyz"});`)
				.replace("#include <beginnormal_vertex>", kind === "card" ? "vec3 objectNormal = normal * vec3(1.0, 1.0, hMan(8).z < 0.0 ? -1.0 : 1.0);" : "vec3 objectNormal = normal;");
			sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D ffHair; ${vary} float hLit = 0.0;`)
				.replace("#include <normal_fragment_begin>", curls || rows ? "#include <normal_fragment_begin>" : "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")   // (a lock is lit as the head is, whichever side of it is seen)
				.replace("#include <map_fragment>", `diffuseColor.rgb *= vCol;` + (curls ? `
					vec2 hq = vHuv * vec2(0.25, 1.0) * 1.9 * vCurl; float hf = smoothstep(200.0, 700.0, length(vViewPosition));
					float hh = 0.62 * texture2D(ffHair, hq).b + 0.55 * texture2D(ffHair, hq * 1.37 + 0.31).b, he = smoothstep(0.0, 0.3, vAb + 0.12 * (hh - 0.5));
					diffuseColor.a = clamp(0.5 + (hh * mix(1.0, 1.5, hf) - vHx.x * 0.72 + 0.12 - 1.0 * (1.0 - he)) * 2.2, 0.0, 1.0);
					diffuseColor.rgb *= mix(mix(0.62, 0.3, smoothstep(0.03, 0.2, vHx.y)), 1.15, vHx.x) * (0.7 + 0.6 * hh); hLit = 0.35 * vHx.x;` : rows ? `
					// the rows: lines round the head from the brow to the nape (hair.py's ROW0, ROWX, ROWS), a clean parting between them
					float bp = abs(vHuv.x), by = vHuv.y, bf = smoothstep(120.0, 420.0, length(vViewPosition)); bool lay = vHuv.x > 3.0;
					if (lay) { vec3 rd = vRp - vec3(-0.25, 2.7, 0.0); const vec2 rx = vec2(0.81923, 0.57346); by = dot(rd.xy, rx); float ra = atan(rd.z, dot(rd.xy, vec2(-rx.y, rx.x))) / 0.235; bp = abs(fract(ra) * 2.0 - 1.0) / 0.86; }
					float bs = fract(by * 5.5 + 0.55 * min(bp, 1.0)), bk = smoothstep(0.0, 0.25, bs) * smoothstep(1.0, 0.7, bs) * (1.0 - 0.75 * min(bp * bp, 1.0)) * smoothstep(0.02, 0.14, bp);
					if (lay) { float hh = sqrt(max(0.0, 1.0 - bp * bp)) * (0.86 + 0.14 * bk) * step(bp, 1.0); diffuseColor.a = clamp(0.5 + (hh - vHx.x * 0.98 + 0.06 - (1.0 - smoothstep(0.0, 0.08, vAb))) * mix(5.0, 2.0, bf), 0.0, 1.0); diffuseColor.rgb *= mix(0.55, 1.0, vHx.x); }
					diffuseColor.rgb *= mix(0.4 + 0.9 * bk, 0.75, bf); hLit = 0.6 * bk;` : `
					vec4 hx = texture2D(ffHair, vHuv); float hf = smoothstep(150.0, 600.0, length(vViewPosition));
					diffuseColor.a = clamp(hx.g * mix(1.25, 2.4, hf), 0.0, 1.0); diffuseColor.rgb *= (0.5 + 0.75 * hx.r) * (0.62 + 0.45 * vHx.w); hLit = 0.35 + 0.5 * hx.r;`));
			sh.fragmentShader = faceFill3D(skinLight3D(sh.fragmentShader, HAIR_LIGHT3, "", "0.25")).replace("vec3 outgoingLight =", `
				#if NUM_DIR_LIGHTS > 0
				{ vec3 hT = normalize(vHt), hV = normalize(vViewPosition); for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 hb = normalize(directionalLights[i].direction + hV); float th = dot(hT, hb), sn = sqrt(max(0.0, 1.0 - th * th));
					// the shine runs across the lie of the hair, as it does on real hair
					reflectedLight.directDiffuse += directionalLights[i].color * (diffuseColor.rgb * 0.5 + 0.02) * hLit * (0.5 * pow(sn, 40.0) + 0.3 * pow(sn, 9.0)) * smoothstep(-0.2, 0.5, dot(normal, directionalLights[i].direction)); } }
				#endif
				{ vec3 hL = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float hTop = max(hL.r, max(hL.g, hL.b)); if (hTop > 0.4) { float hK = (0.4 + 0.4 * (1.0 - exp(-(hTop - 0.4) / 0.6))) / hTop; reflectedLight.directDiffuse *= hK; reflectedLight.indirectDiffuse *= hK; } }   // (fair hair in the sun keeps its colour)
				vec3 outgoingLight =`);
		};
		mat.customProgramCacheKey = () => `ff-hair-${kind}`;
		return mat;
	}
	// Before the men of this frame are drawn. The change from painted heads to modelled ones is made out of sight: in the
	// match camera's wide picture or at a cut, never in the middle of a close shot.
	// Also in any other picture where nobody but one man (the taker, his back to us) stands tall (HEAD_POP3 of its height): a free kick is seen from far off for as
	// long as the taker likes, and files that came in just then had to wait for him, with the painted heads up all the while.
	const HEAD_WIDE3 = new Set([ "tv", "follow", "tifo", "intro" ]), HEAD_POP3 = 0.28;
	function headsSmall3D () {
		const c = G3.cam, at = G3.fig && G3.fig.rigOf; if (!c || !at) { return false; }
		const near = 32 / (2 * Math.tan((c.fov || 40) * Math.PI / 360) * HEAD_POP3);   // a man is 32 tall
		return players.filter(p => { const r = at.get(p), e = r && r.root.matrixWorld.elements; return e && Math.hypot(e[12] - c.position.x, e[13] + 14 - c.position.y, e[14] - c.position.z) < near; }).length < 2;
	}
	function headsBegin3D () {
		const H = HEADS3;
		if (!H.state) { loadHeads3D(); }
		const cut = G3.shot !== H.shot; H.shot = G3.shot; H.calm = cut || HEAD_WIDE3.has(G3.shot) || (!H.ready && headsSmall3D());
		if (H.state === 2 && gfxLevel === "high" && H.fig !== G3.fig) { if (H.fig && H.fig !== G3.fig) { H.ready = false; } makeHeads3D(); H.ready = false; }
		H.on = H.state === 2 && gfxLevel === "high" && H.fig === G3.fig && !window.__ffHeadsOff; H.n = 0;
		if (!H.styles) { return; }
		for (const l of H.lod) { l.n = 0; } for (const k in H.styles) { for (const l of H.styles[k]) { l.n = 0; } }
		if (H.on && !H.ready) {   // everyone on the pitch first: their styles fetched, everything built, then all of them at once
			const want = new Set(players.map(p => hairOf3D(look(p)).m).filter(Boolean)); let all = true;
			for (const s of want) { if (!hairStyle3D(s) && !(H.hair[s] && H.hair[s].state < 0)) { all = false; } }
			if (all && !H.built) { H.built = 1; const done = () => { H.built = 2; }; if (G3.renderer.compileAsync && G3.cam) { G3.renderer.compileAsync(G3.scene, G3.cam).then(done, done); } else { done(); } }
			if (all && H.built === 2 && H.calm) { H.ready = true; }
		}
	}
	function headsEnd3D () {
		const H = HEADS3; if (!H.styles) { return; }
		const end = l => { l.m.count = l.n; if (l.n) { l.m.instanceMatrix.needsUpdate = l.slot.needsUpdate = true; } };
		H.lod.forEach(end); for (const k in H.styles) { H.styles[k].forEach(end); }
		if (H.n) { H.menT.needsUpdate = true; }
	}
	// Which modelled style his haircut is, and how he wears it. m: the style (none: only what shows on the scalp); p: see
	// headHair3D; sc: his hairline (higher by, his sides faded, how thick the roots show, how far the temples are set back).
	// The cuts are hairCut3's own (41), so he keeps the one he has; tight curls where hair is tightly curled.
	const lookLum3 = lk => { const n = parseInt((/^#?([0-9a-f]{6})$/i.exec(lk.skin || "") || [ 0, "c98e64" ])[1], 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
	function hairOf3D (lk) {
		const L3 = look3(lk), style = HAIR_STYLES3[lk.style] ? lk.style : "short", key = `${lk.skin}|${style}|${lk.face}`;
		if (L3.hairM && L3.hairK === key) { return L3.hairM; }
		hairCut3(style, lk);
		const c = HAIR_CUTS3[style] ? L3.cut : 0, sg = L3.cutSide || 1, tight = lookLum3(lk) < 0.5, S = (m, p, lift = 0, fade = 0, rec = 0, roots = 1.5) => ({ m, p, sc: [ lift, fade, roots, rec ] }), at = (...a) => a[c] || a[0];
		const h = style === "shaved" ? S(null, [ 0, 0, 0, 1 ], 0.02, 0, 0.12, 0.5) : style === "buzz" ? S("curls", [ 0.05, 0.03, 0, 1.5 ], 0, 0.2, c ? 0.4 : 0.05, 0.95)
			: style === "short" ? (tight ? at(S("curls", [ 0.17, 0.07, 0.02, 1 ], 0, 0.5), S("curls", [ 0.28, 0.07, 0.06, 1 ], 0, 0.7), S("curls", [ 0.21, 0.1, 0.02, 1 ], 0, 0.35), S("curls", [ 0.12, 0.07, 0, 1.1 ], 0.03, 0.3, 0.35), S("curls", [ 0.34, 0.05, 0.08, 1 ], 0, 1))
				: at(S("crop", [ 0.78, 0.8, 1, 1 ]), S("crop", [ 1.2, 0.75, 1, 1 ], 0, 0.3), S("side", [ 1, 0.85, sg, 1 ]), S("crop", [ 0.62, 0.72, 1, 1 ], 0.05, 0.1, 0.4), S("crop", [ 0.95, 0.6, 1, 1 ], 0, 0.9)))
			: style === "crop" ? (tight ? at(S("curls", [ 0.3, 0.05, 0.08, 1 ], 0, 0.7), S("curls", [ 0.44, 0.05, 0.12, 1 ], 0, 0.9), S("curls", [ 0.34, 0.03, 0.06, 1 ], 0, 1), S("curls", [ 0.2, 0.06, 0, 1 ], 0.05, 0.5, 0.25))
				: at(S("crop", [ 1, 0.6, 1, 1 ], 0, 0.5), S("side", [ 1.15, 0.6, sg, 1 ], 0, 0.6), S("crop", [ 1.05, 0.5, 1, 1 ], 0, 1), S("crop", [ 0.82, 0.7, 1, 1 ], 0.06, 0.2, 0.25)))
			: style === "curly" ? at(S("curls", [ 0.42, 0.24, 0.08, 0.72 ]), S("curls", [ 0.32, 0.18, 0.05, 0.85 ]), S("curls", [ 0.48, 0.08, 0.1, 0.72 ], 0, 0.8), S("curls", [ 0.66, 0.06, 0.14, 0.8 ], 0, 1))
			: style === "afro" ? at(S("curls", [ 0.82, 0.68, 0.12, 0.8 ], -0.03), S("curls", [ 0.66, 0.54, 0.1, 0.85 ], -0.03), S("curls", [ 1, 0.84, 0.14, 0.75 ], -0.04))
			: style === "long" ? (tight ? S("rows", [ 1.1, 0, 1, 1 ], 0, 0, 0, 0.62) : S("back", c === 2 ? [ 1.08, 1.1, 1, 1 ] : c === 1 ? [ 1.05, 1, sg, 1 ] : [ 1, 1, 1, 1 ]))
			: tight && (lk.face || 0) % 2 ? S("rows", [ 0.55, 0, 1, 1 ], 0, 0, 0, 0.62) : S("tied", [ 1, 1, 1, 1 ]);
		L3.hairK = key; L3.hairM = h; return h;
	}
	// What is his for good: his face (from his skin and the look's face number, so a new haircut leaves it alone), his eyes, his beard.
	const BEARDS3 = { "": [ 0, 0, 0, 0 ], stubble: [ 0.42, 0.4, 0.42, 0 ], beard: [ 1, 1, 1, 0 ], short: [ 0.72, 0.74, 0.78, 0 ], moustache: [ 0, 0.95, 0, 0 ], goatee: [ 0, 0.85, 0.95, 0 ], chin: [ 0, 0.12, 0.45, 0.85 ], mstub: [ 0.38, 0.9, 0.42, 0 ] };
	function headOf3D (lk) {
		const L3 = look3(lk), key = `${lk.skin}|${lk.hair}|${lk.face}`;
		if (!L3.mh || L3.mhK !== key) {
			const v = (((lk.face || 0) % FACES3) + FACES3) % FACES3, L = lookLum3(lk), kin = HEAD_KIN3.find(k => L > k[0])[1], n = kin.length, a = v % n, r = Math.floor(v / n), b = (a + 1 + r % (n - 1)) % n;
			const hc = new THREE.Color(lk.hair || "#1b1410"), hl = 0.3 * hc.r + 0.59 * hc.g + 0.11 * hc.b, fair = clamp((hl - 0.12) / 0.25, 0, 1);   // fair hair: less yellow and a shade deeper than the painted heads have it
			hc.lerp(new THREE.Color(hl * 1.12, hl * 0.95, hl * 0.72), 0.4 * fair).multiplyScalar(1 - 0.42 * fair);
			L3.mhK = key; L3.mh = { a: HEAD_IN3.indexOf(kin[a]), b: HEAD_IN3.indexOf(kin[b]), w: HEAD_MIX3[(r + a) % HEAD_MIX3.length], iris: L < 0.5 ? (v % 5 || L < 0.35 ? 0 : 1) : v % 4 === 1 ? (L > 0.65 ? 3 : 1) : v % 4 === 2 ? 2 : v % 4 === 3 ? 1 : 0,
				bd: BEARDS3[FACE_HAIR3[faceOf3D(lk)]] || BEARDS3[""], brow: [ (v >> 1) % 2 ? 0.85 : 0.1, 0.9 + 0.3 * ((v * 7) % 5) / 4, 0.8 - 0.42 * fair ], hair: [ hc.r, hc.g, hc.b ],
				root: L < 0.62 && fair > 0.3 ? [ 0.03, 0.018, 0.011 ] : [ hc.r, hc.g, hc.b ],   // (fair hair on a dark man is bleached: his brows, beard and roots are his own)
				fx: (L3.mh && L3.mh.fx) || [ 0, 0, 0, 0 ], gz: (L3.mh && L3.mh.gz) || [ 0, 0 ], yaw: 0, at: 0, lid: 0.07 + 0.09 * ((v * 5) % 4) / 3, seed: hashStr(key + "blink") % 5000, on: L3.mh ? L3.mh.on : false };
		}
		return L3.mh;
	}
	let HQ3 = null;
	const EYE_YAW3 = 0.24, EYE_UP3 = [ -0.16, 0.1 ], HEAD_YAW3 = 0.3;   // how far the eyes turn in the head, and how far the head helps them
	// Draw this man's head from the modelled ones: true when done (41's commitFigure3D then leaves its own head parts out).
	function modelHead3D (rig, lk, skin, shape) {
		const H = HEADS3;
		if (!H.on || !H.ready || rig.shirtHead || lk.kid || H.n >= MAXF3) { return false; }
		const hs = hairOf3D(lk), me = headOf3D(lk), st = hs.m ? hairStyle3D(hs.m) : null;
		if (hs.m && !st) { return false; }   // (his style not here yet, or never: his painted head)
		if (!me.on) { if (!H.calm && me.seen && performance.now() - me.seen < 400) { me.seen = performance.now(); return false; } me.on = true; }
		const T = THREE, F = G3.fig, cam = G3.cam, now = performance.now(), dt = clamp((now - me.at) / 1000, 0, 0.1); me.at = now; me.seen = now;
		if (!HQ3) { HQ3 = { M: new T.Matrix4(), S: new T.Matrix4(), I: new T.Matrix4(), v: new T.Vector3(), q: new T.Quaternion(), r: new T.Quaternion(), y: new T.Vector3(0, 1, 0) }; }
		// how tall he stands in the picture settles which mesh
		const e = rig.root.matrixWorld.elements, c = [ cam.position.x, cam.position.y, cam.position.z, cam.fov || 40 ], hPx = G3.renderer.domElement.clientHeight || 720;
		const seen = q => 32 / (2 * Math.max(1, Math.hypot(e[12] - q[0], e[13] + 14 - q[1], e[14] - q[2])) * Math.tan(q[3] * Math.PI / 360)) * hPx, m = cam.matrixWorld.elements, dx = e[12] - m[12], dy = e[13] + 14 - m[13], dz = e[14] - m[14], ahead = -(dx * m[8] + dy * m[9] + dz * m[10]), side = Math.abs(dx * m[0] + dy * m[1] + dz * m[2]);
		const inView = ahead > -20 && side < 30 + Math.max(0, ahead) * Math.tan(cam.fov * Math.PI / 360) * (cam.aspect || 1.6) * 1.1;   // (one beside or behind the lens throws a shadow at most)
		const tall = Math.max(inView ? seen(c) : 0, G3.tlcSeen ? seen(G3.tlcSeen) : 0);
		me.near = tall > HEAD_FAR3[me.near ? 0 : 1]; const i = me.near ? 0 : 1, k = H.n++, R = H.rows, put = (j, a, b, c2, d) => { const o = (k * MEN_W3 + j) * 4; R[o] = a; R[o + 1] = b; R[o + 2] = c2; R[o + 3] = d; };
		const w = me.fx, ex = (rig.cel || 0) > 0.3 ? 1 : rig.expr || 0, gz = window.__ffGaze || me.gz;
		// his eyes go to the ball, a little way; the head turns after them for the rest; with it behind him they rest
		const s = j => 1 + (shape[j] - 1) * 0.5, turn = rig.head.matrixWorld;
		if (i === 0) {
			const v = HQ3.v.copy(G3.ball.position).applyMatrix4(HQ3.I.copy(turn).invert()); v.x -= 1.2; v.y -= 2.3;
			const yaw = Math.atan2(v.z, v.x), pit = Math.atan2(v.y, Math.hypot(v.x, v.z)), see = Math.abs(yaw) < 1.5 && w[0] < 0.5 ? 1 : 0, ge = 1 - Math.exp(-dt * 10), hy = see * clamp((Math.abs(yaw) - 0.12) * 0.7, 0, HEAD_YAW3) * Math.sign(yaw);
			me.yaw += (hy - me.yaw) * (1 - Math.exp(-dt * 5)); me.gz[0] += (see * clamp(yaw - me.yaw, -EYE_YAW3, EYE_YAW3) - me.gz[0]) * ge; me.gz[1] += (see * clamp(pit, EYE_UP3[0], EYE_UP3[1]) - me.gz[1]) * ge;
		} else { me.yaw *= Math.exp(-dt * 5); }
		HQ3.r.setFromAxisAngle(HQ3.y, window.__ffGaze ? 0 : -me.yaw);
		const M = HQ3.M.copy(turn).multiply(HQ3.I.makeRotationFromQuaternion(HQ3.r)).multiply(HQ3.S.makeScale(s(0), s(1), s(2)));
		HQ3.q.copy(rig.head.quaternion).multiply(HQ3.r).invert();
		// his face: eased from one to the next over about an eighth of a second; and now and then he blinks
		const ease = 1 - Math.exp(-dt * 16);
		for (let j = 0; j < 3; j++) { w[j] += ((ex === j + 1 ? (j === 2 ? 1.25 : 1) : 0) - w[j]) * ease; }
		const bt = (now + me.seed * 7) % (2600 + me.seed * 0.5); w[3] = me.lid + (reduceMotion || bt > 170 ? 0 : Math.sin(bt / 170 * Math.PI) * Math.max(0, 1 - 0.7 * w[2] - me.lid));
		if (window.__ffFace) { for (let j = 0; j < 4; j++) { w[j] = window.__ffFace[j]; } }   // (test hook: hold one face)
		const C = F.C.set(skin), who = window.__ffMan || [ me.a, me.b, me.w ]; put(0, who[0], who[1], who[2], 0); put(1, C.r, C.g, C.b, 0); put(2, me.root[0], me.root[1], me.root[2], 0); put(3, w[0], w[1], w[2], w[3]); put(4, HQ3.q.x, HQ3.q.y, HQ3.q.z, HQ3.q.w); put(5, gz[0], gz[1], me.iris, 0);
		put(6, me.bd[0], me.bd[1], me.bd[2], me.bd[3]); put(7, hs.sc[0] + shape[4] * 0.6, hs.sc[1], hs.sc[2], hs.sc[3]); put(8, hs.p[0], hs.p[1], hs.p[2], hs.p[3]); put(9, me.brow[0], me.brow[1], me.brow[2], 0); put(10, me.hair[0], me.hair[1], me.hair[2], 0);
		const add = l => { l.m.setMatrixAt(l.n, M); l.slot.array[l.n++] = k; }; add(H.lod[i]); if (st) { add(st[i]); }
		return true;
	}
	queueMicrotask(() => { if (window.__ff) { window.__ff.headProbe = lk => { const h = hairOf3D(lk), m = headOf3D(lk); return { on: !!(HEADS3 && HEADS3.ready), hair: h.m, wear: h.p.concat(h.sc), man: [ m.a, m.b, m.w, m.iris ], beard: m.bd.slice() }; }; } });   // tests: who a look is
	const HEAD_PARTS3 = new Set([ "neck", "throat", "head", "hair", "ear", "nose", "tail" ]);
