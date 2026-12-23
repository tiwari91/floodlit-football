# Step 2 of 2, run inside Blender: from dress.py's fine meshes, the game's own: assets/body2.bin.gz (a close body and a light one for the far
# shots, each in three builds) and assets/body2-folds.webp (the cloth's folds as slopes, and the shade in them).
#   Blender --background --python tools/body/pack.py -- <out of dress.py> <assets>
# The file (little endian): "FFB3", then for each of the two bodies u32 points, u32 indices, and: uint16 place (3: v / 1500 - 14), int8 facing (3) and
# region; uint16 picture place (2); int16 place as the kit is painted (3: v / 1000; x, y, z of the old arms-out body, y before its legs grew);
# uint8 joints (4), uint8 weights (4), uint8 how far from the cut edge (32nds; 255 none, 254 inside), uint8 how far the cloth stands off
# him (100ths), int8 what the slight build adds (3: v / 80), int8 what the strong one adds (3); then uint16 indices. Last, for each
# point of the close body, uint16 the nearest of the light one.
import bpy, os, sys, struct
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man, dress, cloth
from cloth import S, co, nor, tris, edges, obj, relax
from mathutils.bvhtree import BVHTree; from mathutils.kdtree import KDTree; from mathutils import Vector
IN, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
SHO, HIP = dress.SHO, dress.HIP
# ---- the heights before the legs were made longer (41a: trunkY3, and back)
warp0 = lambda y: np.where(y <= 0.8, y, np.where(y <= 14.6, 0.8 + (y - 0.8) * 1.16, np.where(y <= 24.35, 16.808 + (y - 14.6) * (25.25 - 16.808) / 9.75, y + 0.9)))
_g = np.linspace(-3, 34, 3701); _w = np.mean([ warp0(_g - 0.6 + 0.15 * k) for k in range(9) ], 0); unwarp = lambda y: np.interp(y, _w, _g)
rad = np.radians
def armframe (P):   # along his arm; up off it; and x, for either side alike
	g = rad(man.ARM_DOWN); q = np.stack([ P[:, 0], P[:, 1], np.abs(P[:, 2]) ], 1) - SHO
	return q @ [ 0, -np.sin(g), np.cos(g) ], q @ [ 0, np.cos(g), np.sin(g) ]
def straight (P, w):   # the legs brought together again, by w (0..1)
	g = -rad(man.LEG_OUT) * w; sg = np.sign(P[:, 2]); y, z = P[:, 1] - HIP[1], np.abs(P[:, 2]) - HIP[2]
	return np.stack([ P[:, 0], HIP[1] + y * np.cos(g) + z * np.sin(g), sg * (HIP[2] + z * np.cos(g) - y * np.sin(g)) ], 1)
# ---- the skin weights: one field for him and his cloth, by where a point lies on the old arms-out body (u: how much of it goes with the arm)
HB = lambda side, k: 18 + 6 * side + k
def weigh (C, u, part, side = None):   # (side: which leg a point of the shorts goes with, where that is not plain from C)
	x, y, z = C.T; az = np.abs(z); n = len(C); W = np.zeros((n, 31)); R = z >= 0; add = lambda j0, j1, w: (W.__setitem__((np.nonzero(~R)[0], j0), W[~R, j0] + w[~R]), W.__setitem__((np.nonzero(R)[0], j1), W[R, j1] + w[R]))
	arm2, half, body = u * u, 2 * u * (1 - u), (1 - u) ** 2
	tw, e, h = S(5.0, 8.7, az), S(7.9, 10.3, az), S(13.45, 14.55, az); a = tw * tw * arm2
	add(HB(0, 0), HB(1, 0), half); add(HB(0, 1), HB(1, 1), (1 - tw) ** 2 * arm2); add(HB(0, 2), HB(1, 2), 2 * tw * (1 - tw) * arm2)
	add(5, 8, (1 - e) ** 2 * a); add(HB(0, 3), HB(1, 3), 2 * e * (1 - e) * a); add(6, 9, e * e * a * (1 - h)); add(7, 10, e * e * a * h)
	hi = y > 17; c = S(18.4, 23.0, y); W[:, 2] += body * c * hi; W[:, 1] += body * (1 - c) * hi; b = body * ~hi
	t, hs, q, k, an = S(15.7, 11.7, y), 1 - S(14.4, 17.0, y), S(-1, 1, (z if side is None else side) / (0.2 + 0.9 * S(11.8, 13.8, y))) if part == "cloth" else R.astype(float), S(8.7, 5.9, y), S(1.7, 0.7, y)
	W[:, 0] += b * (1 - t) ** 2 * hs; W[:, 1] += b * (1 - t) ** 2 * (1 - hs)
	for s, w in ((1, q), (0, 1 - q)):
		W[:, HB(s, 4)] += b * 2 * t * (1 - t) * w; th = b * t * t * w; j = 14 if s else 11
		W[:, j] += (1 - k) ** 2 * th; W[:, HB(s, 5)] += 2 * k * (1 - k) * th; W[:, j + 1] += k * k * (1 - an) * th; W[:, j + 2] += k * k * an * th
	return W
def quant (W):
	J = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, J, 1); w /= w.sum(1, keepdims=True); q = np.floor(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); J[q == 0] = 0; return J.astype(np.uint8), q.astype(np.uint8)
# ---- surfaces to read things off
def tri (F): F = np.asarray(F); T = np.concatenate([ F[:, [ 0, 1, 2 ]], F[:, [ 0, 2, 3 ]] ]); return T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
class Surf:
	def __init__ (s, V, T): s.V, s.T = V, T; s.b = BVHTree.FromPolygons([ Vector(v) for v in V ], [ tuple(map(int, t)) for t in T ])
	def at (s, P):   # nearest triangle, the shares of its corners, and how far off along its facing
		I = np.empty(len(P), int); B = np.empty((len(P), 3)); D = np.empty(len(P))
		for i, p in enumerate(P):
			c, n, f, d = s.b.find_nearest(Vector(p)); I[i] = f; D[i] = (Vector(p) - c) @ n; a, b, e = s.V[s.T[f]]; c = np.array(c); v0, v1, v2 = b - a, e - a, c - a; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; q = d00 * d11 - d01 * d01 or 1e-12; v, w = (d11 * d20 - d01 * d21) / q, (d00 * d21 - d01 * d20) / q; B[i] = [ 1 - v - w, v, w ]
		return I, np.clip(B, 0, 1), D
	def read (s, hit, X): I, B, _ = hit; return np.einsum("ij,ij...->i...", B, X[s.T[I]])
def lite (V, T, n):   # taken down to about n triangles
	o = obj("l", V, T); m = o.modifiers.new("d", "DECIMATE"); m.ratio = min(1, n / len(T)); cloth.baked(o); P, t = co(o.data), tris(o.data); bpy.data.objects.remove(o); return P, t
def rims (T):
	E = {}; [ E.__setitem__((int(t[i]), int(t[(i + 1) % 3])), 1) for t in T for i in range(3) ]; nx = {a: b for a, b in E if (b, a) not in E}; out = []
	while nx:
		a = next(iter(nx)); r = []
		while a in nx: r.append(a); a = nx.pop(a)
		out.append(r)
	return out
def fair (V, T): o = obj("f", V, T); N = nor(o.data); E = edges(o.data); bpy.data.objects.remove(o); return N, E
def order (T, n, size = 18):   # the triangles in the order a graphics card draws fastest (each next to the last: Sander's tipsify), and the points by first use
	at = [ [] for _ in range(n) ]; [ at[v].append(i) for i, t in enumerate(T.tolist()) for v in t ]; live = [ len(a) for a in at ]; done = [ False ] * len(T); stamp = [ 0 ] * n; time = size + 1; TL = T.tolist(); out = []; dead = []; f = 0; nxt = 0
	while f >= 0:
		near = []
		for i in at[f]:
			if done[i]: continue
			done[i] = True; out.append(i)
			for v in TL[i]:
				dead.append(v); near.append(v); live[v] -= 1
				if time - stamp[v] > size: stamp[v] = time; time += 1
		best, m = -1, -1
		for v in near:
			if live[v] > 0: q = time - stamp[v] if time - stamp[v] + 2 * live[v] <= size else 0; best, m = (v, q) if q > m else (best, m)
		while best < 0 and dead: v = dead.pop(); best = v if live[v] > 0 else -1
		while best < 0 and nxt < n: best = nxt if live[nxt] > 0 else -1; nxt += 1
		f = best
	T = T[out]; _, i = np.unique(T.ravel(), return_index=True); first = T.ravel()[np.sort(i)]; rest = np.setdiff1d(np.arange(n), first); by = np.concatenate([ first, rest ]); new = np.empty(n, int); new[by] = np.arange(n); return new[T], by
# ---- the parts of a body, gathered
class Mesh:
	def __init__ (s): s.k = { n: [] for n in ("P", "N", "uv", "C", "J", "w", "reg", "cut", "tuck", "dl", "ds") }; s.T = []; s.n = 0
	def add (s, P, N, uv, C, W, reg, cut, tuck, dl, ds, T):
		J, w = quant(W); n = len(P)
		for k, v in zip(s.k, (P, N, uv, C, J, w, np.broadcast_to(reg, n), np.broadcast_to(cut, n), np.broadcast_to(tuck, n), dl, ds)): s.k[k].append(np.asarray(v))
		s.T.append(np.asarray(T) + s.n); s.n += n; return s.n - n
	def bytes (s):
		T, s.by = order(np.concatenate(s.T), s.n); K = { k: np.concatenate(v)[s.by] for k, v in s.k.items() }; n = s.n; assert n < 65536
		N = K["N"] / np.maximum(np.linalg.norm(K["N"], axis=1, keepdims=True), 1e-9); i8 = lambda a, k: np.clip(np.round(a * k), -127, 127).astype(np.int8)
		a = [ np.clip(np.round((K["P"] + 14) * 1500), 0, 65535).astype("<u2"), np.concatenate([ i8(N, 127), K["reg"][:, None].astype(np.int8) ], 1), np.clip(np.round(K["uv"] * 65535), 0, 65535).astype("<u2"), np.round(K["C"] * 1000).astype("<i2"), K["J"], K["w"], K["cut"].astype(np.uint8), np.clip(np.round(K["tuck"] * 100), 0, 255).astype(np.uint8), i8(K["dl"], 80), i8(K["ds"], 80), T.astype("<u2") ]
		print("points", n, "triangles", len(T), "by region", dict(zip(*np.unique(K["reg"], return_counts=True))), "most added", np.abs(K["dl"]).max().round(2), np.abs(K["ds"]).max().round(2)); return struct.pack("<II", n, T.size) + b"".join(x.tobytes() for x in a)
def edge (d): return np.clip(np.round(d * 32), 0, 250)
AW = AH = 1024
CELL = { "body": (0, 0, 1024, 512, 1.0, 13.2), "sleeve": (0, 512, 448, 256, 1.0, 4.6), "shorts": (512, 512, 512, 512, 1.0, 8.2) }   # texels; and how much of him each holds
FLAT = np.array([ 100 / AW, 900 / AH ])
def cuv (cell, u, v): x, y, w, h, uw, uh = CELL[cell]; return np.stack([ (x + np.clip(u / uw, 0.001, 0.999) * w) / AW, (y + np.clip(v / uh, 0.004, 0.996) * h) / AH ], 1)
# ---- where the shirt's points lie on the old one: round him by the length of the cloth, so nothing printed on it is stretched
class Shirt:
	W0 = 3.55
	def __init__ (s, V):
		t, _ = armframe(V); y = V[:, 1]; trunk = s.seam(V) < 0; s.Y = np.arange(15.4, 27.6, 0.4); q = []
		for h in s.Y:
			m = trunk & (np.abs(y - h) < 0.35)
			q.append([ np.abs(V[m, 2]).max(), V[m, 0].max(), V[m, 0].min() ] if m.sum() > 8 else q[-1])
		q = np.array(q); s.q = relax(q, np.stack([ np.arange(len(q) - 1), np.arange(1, len(q)) ], 1), 4)
	@staticmethod
	def seam (P):   # how far past the seam where the sleeve is sewn on
		q = np.abs(P[:, 2]); return ((q - 3.86) * 3.7 + (P[:, 1] - 26.0) * -0.66) / 3.76
	def place (s, P):
		w, f, b = (np.interp(P[:, 1], s.Y, s.q[:, k]) for k in range(3)); xc = (f + b) / 2 * 0.6; x = P[:, 0] - xc; d = np.where(x >= 0, f - xc, xc - b)
		a = np.arctan2(np.abs(P[:, 2]) / w, np.abs(x) / d); g = np.linspace(0, np.pi / 2, 65); c, sn = np.cos(g), np.sin(g); r = (c ** 2.5 + sn ** 2.5) ** (-1 / 2.5)
		ratio = 0.72; L = np.concatenate([ [ 0 ], np.cumsum(np.hypot(np.diff(r * sn), np.diff(r * c) * ratio)) ]); arc = np.interp(a, g, L / L[-1])
		return x >= 0, arc * np.sign(P[:, 2])   # front or back; -1 .. 1 from the middle of it to his side
	def canon (s, P, sleeve):
		t, up = armframe(P); fr, a = s.place(P); C = np.stack([ P[:, 0], unwarp(P[:, 1]), a * s.W0 ], 1)
		A = np.stack([ P[:, 0], 24.35 + up, np.sign(P[:, 2]) * np.maximum(3.5 + 4.05 / dress.CUFF * t, 3.64) ], 1); return np.where(sleeve[:, None], A, C)
	def uv (s, P, sleeve, far):   # far: a point of a triangle that lies across the join of an unrolled piece
		fr, a = s.place(P); u = np.where(fr, 0.25 + 0.25 * a, 0.75 - 0.25 * a); u = np.where(u < 0, u + 1, np.where(u >= 1, u - 1, u)); u = np.where(far, 1.0, u); t, up = armframe(P)
		us = (np.arctan2(P[:, 0], up) + np.pi) / (2 * np.pi); us = np.where(far, 1.0, us)
		return np.where(sleeve[:, None], cuv("sleeve", us, 3.5 + 4.05 / dress.CUFF * t - 3.3), cuv("body", u, unwarp(P[:, 1]) - 13.2)), np.where(sleeve, us, u)
class Shorts:
	def canon (s, P, _): q = straight(P, S(17.5, 14.5, P[:, 1])); return np.stack([ q[:, 0], unwarp(q[:, 1]), q[:, 2] ], 1)
	def uv (s, P, _, far): C = s.canon(P, _); u = (np.arctan2(C[:, 0], np.abs(C[:, 2]) - 1.95) + np.pi) / (2 * np.pi); u = np.where(far, 1.0, u); return cuv("shorts", u, C[:, 1] - 9), u
	@staticmethod
	def seam (P): return -np.ones(len(P))
def split (G, P, T):   # each triangle to its piece of the atlas, its points doubled along the joins
	sl = (G.seam(P[T].mean(1)) > 0) & (P[T].mean(1)[:, 1] > 21.8); _, u0 = G.uv(P, np.zeros(len(P), bool), np.zeros(len(P), bool)); _, u1 = G.uv(P, np.ones(len(P), bool), np.zeros(len(P), bool)); U = np.where(sl[:, None], u1[T], u0[T]); over = np.ptp(U, axis=1) > 0.5
	key = T * 4 + sl[:, None] * 2 + (over[:, None] & (U < 0.5)); k, inv = np.unique(key, return_inverse=True); return k // 4, (k // 2) % 2 == 1, k % 2 == 1, inv.reshape(-1, 3)
def trim (P):   # a man's outline: a little less at the hips, a little more at the waist (him and his kit alike)
	y, q = P[:, 1], np.abs(P[:, 2]); f = -0.105 * np.exp(-((y - 15.9) / 1.8) ** 2) + 0.055 * np.exp(-((y - 20.2) / 1.7) ** 2); P = P.copy(); P[:, 2] *= 1 + f * S(5.6, 4.3, q); return P
def load (n): D = np.load(f"{IN}/{n}.npz"); return trim(D["Q"]), D["polys"], D
# ---- his shoulders as they are with his arms down, which is how he is mostly seen: MakeHuman's stand out square when the arms come down
# from the pose he is made in. So each point is taken to where it lies with the arms hanging, the cap of the shoulder set down and in there, and brought back.
def hung (P, k):   # (k: how much of the point goes with the arm, as weigh shares it)
	a = rad(32); R = lambda t: np.array([ [ np.cos(t), -np.sin(t) ], [ np.sin(t), np.cos(t) ] ])
	k = np.clip(k, 0, 1)[:, None, None]; return k * k * R(a) + 2 * k * (1 - k) * R(a / 2) + (1 - k) ** 2 * np.eye(2)   # (on z out to his side, and y)
def sloped (P, k):
	sg = np.where(P[:, 2] < 0, -1, 1); q = np.stack([ np.abs(P[:, 2]) - SHO[2], P[:, 1] - SHO[1] ], 1); Mx = hung(P, k); h = np.einsum("nij,nj->ni", Mx, q); z, y = h[:, 0] + SHO[2], h[:, 1] + SHO[1]
	up = S(22.6, 24.6, y); cap = 0.09 * np.maximum(z - 3.3, 0) * up
	d = np.stack([ -cap, -0.46 * S(1.5, 4.1, z) * S(23.6, 25.0, y) ], 1); e = np.einsum("nij,nj->ni", np.linalg.inv(Mx), d)
	return np.stack([ P[:, 0], P[:, 1] + e[:, 1], P[:, 2] + sg * e[:, 0] ], 1)
def sloping (P, N, k, dl, ds):   # a surface so changed: its points, its facing, and what the other builds add
	Q = sloped(P, k); h = 1e-3; J = np.stack([ (sloped(P + h * np.eye(3)[i], k) - Q) / h for i in range(3) ], 2); n = np.einsum("nji,nj->ni", np.linalg.inv(J), N)
	return Q, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9), sloped(P + dl, k) - Q, sloped(P + ds, k) - Q
# ---- him
VM, FM, DM = load("mid"); VM = VM[:13380]; TM = tri(FM); DL, DS = (k * (load(b)[0][:13380] - VM) for b, k in (("lean", 1.8), ("strong", 1.7)))   # (more of each than MakeHuman's sliders give: men differ more)
DL[:, 2] *= 1 - 0.6 * S(21.5, 24, VM[:, 1])   # (but a slight man's shoulders are bone: hardly narrower)
armw = np.stack([ sum(DM[k + s][:13380] for k in ("arm", "fore", "hand")) for s in "LR" ], 1).max(1)
man_ = Surf(VM, TM); NM, EM = fair(VM, TM)
def spread (k, g, V = VM, E = EM, soft = 6):   # an arm's hold on him dies away over his side and his shoulder, by g a unit, so a raised arm draws the cloth out evenly
	a, b = E.T; L = np.linalg.norm(V[a] - V[b], axis=1) * g; k = k.copy()
	for _ in range(200): np.maximum.at(k, a, k[b] - L); np.maximum.at(k, b, k[a] - L)
	return relax(k, E, soft)
ARMK = spread(relax(armw, EM, 2), 0.33); US = Surf(*(lambda q: (q[0], tri(q[1])))(load("under")))
tA, upA = armframe(VM); tL, rL = dress.leg(VM); isarm = (armw > 0.5); isleg = (VM[:, 1] < 17) & ~isarm
def headneck ():   # the modelled heads' neck (tools/heads), where it stands on him (41b: bodyJoints3D)
	import gzip, json; b = gzip.open(os.path.join(OUT, "heads/heads.bin.gz")).read(); k = struct.unpack_from("<I", b, 4)[0]; J = json.loads(b[8:8 + k])["near"]; get = lambda a, t: np.frombuffer(b, t, a[1], 8 + k + a[0])
	P = get(J["pos"], "<i2").reshape(-1, 3) / 6000 * 0.95 + [ 0.3, 27.45, 0 ]; T = get(J["idx"], "<u2").reshape(-1, 3); return BVHTree.FromPolygons([ Vector(p) for p in P ], [ tuple(map(int, t)) for t in T if P[t][:, 1].max() < 28.2 ])
HN = headneck()
def tucked (P, on):   # the foot of his neck brought in under the head's own, so the two run into each other
	P = P.copy()
	for i in np.nonzero(on & (P[:, 1] > 25.9))[0]:
		c = np.array([ 0.05, P[i, 1], 0 ]); d = P[i] - c; r = np.linalg.norm(d); h = HN.ray_cast(Vector(c), Vector(d / r)); w = S(26.2, 26.65, P[i, 1])
		if h[0] is not None and h[3] < 2.2: w *= S(0.4, 0.1, r - h[3]) if d[0] < 0.55 else 1; P[i] = c + d / r * (r * (1 - w) + 0.66 * h[3] * w)
	return P
def skin (M, n):   # the arms, the legs to the ankle and the shoulders round the collar
	col = dress.neck(VM); keep = (isarm & (tA > dress.CUFF - 1.3)) | (isleg & (tL > dress.LEGHEM - 1.5) & (tL < 16.1) & ((tL < 15.4) | (rL < 1.5))) | (~isarm & (col < 1.25) & (VM[:, 1] < np.where(VM[:, 0] > 0.5, 26.95, 27.25)) & (VM[:, 0] < 1.8) & (VM[:, 1] > 24))
	T = TM[keep[TM].all(1)]; use = np.unique(T); ix = -np.ones(len(VM), int); ix[use] = np.arange(len(use)); V0, T0 = VM[use], ix[T]
	P, t = (V0, T0) if n is None else lite(V0, T0, n)
	h = man_.at(P); N = man_.read(h, NM); k = man_.read(h, armw); kw = man_.read(h, ARMK); ta, up = armframe(P); tl, _ = dress.leg(P); arm = k > 0.5; top = ~arm & (P[:, 1] > 20); P = tucked(P, top); N = np.where((top & (P[:, 1] > 25.6))[:, None], fair(P, t)[0], N)
	A = np.stack([ P[:, 0], 24.35 + up, np.sign(P[:, 2]) * (3.5 + ta) ], 1); q = straight(P, np.ones(len(P))); L = np.stack([ q[:, 0], unwarp(q[:, 1]), q[:, 2] ], 1); a0 = HIP * [ 1, 1, 1 ] + tl[:, None] * np.array([ 0, -np.cos(rad(man.LEG_OUT)), np.sin(rad(man.LEG_OUT)) ]); a0[:, 2] *= np.sign(P[:, 2]); a0[:, 0] = P[(tl > 14.6) & (tl < 15.2) & ~arm & ~top, 0].mean(); P = np.where((~arm & ~top)[:, None], a0 + (P - a0) * (1 - 0.3 * S(15.0, 15.7, tl))[:, None], P)   # (the sock goes on down into the boot)
	C = np.where(arm[:, None], A, np.where(top[:, None], np.stack([ P[:, 0], unwarp(P[:, 1]), P[:, 2] ], 1), L))
	reg = np.where(arm, np.where(ta > 10.55, 6, 5), np.where(~top & (C[:, 1] < 5.75), 3, 0)); P = P + N * (0.05 * (reg == 3))[:, None]
	W = weigh(C, np.where(arm | top, kw, 0), "skin"); P, N, dl, ds = sloping(P, N, np.where(arm | top, kw, 0), man_.read(h, DL), man_.read(h, DS)); M.add(P, N, np.broadcast_to(FLAT, (len(P), 2)), C, W, reg, 255, 0, dl, ds, t)
def bare (M, n):   # his chest and back, seen only when his shirt is over his head (41b)
	keep = ~isarm & (VM[:, 1] > 15.9) & (dress.neck(VM) > -0.4) | isarm & (tA < dress.CUFF + 0.2); T = TM[keep[TM].all(1)]; use = np.unique(T); ix = -np.ones(len(VM), int); ix[use] = np.arange(len(use)); P, t = lite(VM[use], ix[T], n)
	h = man_.at(P); N = man_.read(h, NM); _, E = fair(P, t); k = man_.read(h, ARMK) * S(17, 19, P[:, 1]); ta, up = armframe(P)
	C = np.stack([ P[:, 0], unwarp(P[:, 1]), P[:, 2] ], 1); A = np.stack([ P[:, 0], 24.35 + up, np.sign(P[:, 2]) * (3.5 + ta) ], 1); W = weigh(C, k, "cloth") * (1 - k)[:, None] + weigh(A, k, "cloth") * k[:, None]
	P = P - N * (0.14 * S(dress.CUFF - 1.5, dress.CUFF - 0.9, ta) * (man_.read(h, armw) > 0.5))[:, None]   # (inside the arm where the two overlap)
	P, N, dl, ds = sloping(P, N, k, man_.read(h, DL), man_.read(h, DS)); M.add(P, N, np.broadcast_to(FLAT, (len(P), 2)), np.where((k > 0.5)[:, None], A, C), W, 7, 255, 0, dl, ds, t)
# ---- the kit
def wear (M, G, name, reg, V, base, NB, EB, TB, n, inner):
	P, t = lite(V, TB, n); src = Surf(base, TB); h = src.at(P); N = src.read(h, NB); N /= np.linalg.norm(N, axis=1, keepdims=True)
	hb = man_.at(P); under = US.at(P); _, E = fair(P, t); k = spread(relax(man_.read(hb, ARMK), E, 1), 0.33, P, E, 2) * S(17, 19, P[:, 1]); dl, ds = (relax(man_.read(hb, D), E, 8) for D in (DL, DS)); tuck = np.clip(under[2], 0, 1.5)
	R = rims(t); kd = KDTree(sum(len(r) * 4 for r in R)); i = 0
	for r in R:
		if name == "shorts" and P[r, 1].mean() > 17: continue
		for a, b in zip(r, r[1:] + r[:1]):
			for f in (0, 0.25, 0.5, 0.75): kd.insert(Vector(P[a] * (1 - f) + P[b] * f), i); i += 1
	kd.balance(); cut = np.array([ kd.find(Vector(p))[2] for p in P ])
	ix, sl, far, T = split(G, P, t); C = G.canon(P[ix], sl); uv, _ = G.uv(P[ix], sl, far); Cw = G.canon(P, np.zeros(len(P), bool)); Cs = G.canon(P, np.ones(len(P), bool)); Cw = np.where((k > 0.5)[:, None], Cs, Cw); W = weigh(Cw, k, "cloth", P[:, 2])
	if name == "shirt": W2 = weigh(Cs, k, "cloth"); W1 = weigh(G.canon(P, np.zeros(len(P), bool)), k, "cloth"); W = W1 * (1 - k)[:, None] + W2 * k[:, None]
	if name == "shirt": P, N, dl, ds = sloping(P, N, k, dl, ds)
	M.add(P[ix], N[ix], uv, C, W[ix], reg, edge(cut[ix]), tuck[ix], dl[ix], ds[ix], T)
	first = np.full(len(P), -1); first[ix[::-1]] = np.arange(len(ix))[::-1]; L = np.concatenate([ P[t[:, 0]] - P[t[:, 1]] ]); 
	mid = np.zeros((len(P), 3)); cnt = np.zeros(len(P)); [ (np.add.at(mid, t[:, a], P[t].mean(1)), np.add.at(cnt, t[:, a], 1)) for a in range(3) ]; mid /= np.maximum(cnt, 1)[:, None]
	for r in R:   # each cut edge turned in: a thickness, then up inside against him
		r = np.array(r); m = len(r); b = mid[r] - P[r]; b -= N[r] * np.einsum("ij,ij->i", b, N[r])[:, None]; b = (b + np.roll(b, 1, 0) + np.roll(b, -1, 0)); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-6)
		if m < 6: print("a small hole", name, P[r[0]].round(1)); continue
		i0 = M.add(P[r] - N[r] * 0.05, N[r] * 0.8 - b * 0.6, np.broadcast_to(FLAT, (m, 2)), C[first[r]], W[r], reg, 0, tuck[r], dl[r], ds[r], np.zeros((0, 3), int))
		i1 = M.add(P[r] - N[r] * 0.1, -N[r] - b * 0.5, np.broadcast_to(FLAT, (m, 2)), C[first[r]], W[r], reg, 254, 0, dl[r], ds[r], np.zeros((0, 3), int))
		i2 = M.add(P[r] - N[r] * np.clip(tuck[r] * 0.7, 0.14, 0.3)[:, None] + b * (inner if P[r, 1].mean() < 24.5 else 0.25), -N[r], np.broadcast_to(FLAT, (m, 2)), C[first[r]], W[r], reg, 254, 0, dl[r], ds[r], np.zeros((0, 3), int))
		o0 = M.add(P[r], N[r], uv[first[r]], C[first[r]], W[r], reg, 0, tuck[r], dl[r], ds[r], np.zeros((0, 3), int)); j = np.arange(m); jn = (j + 1) % m
		for a, c in ((o0, i0), (i0, i1), (i1, i2)): M.T.append(np.concatenate([ np.stack([ a + jn, a + j, c + j ], 1), np.stack([ a + jn, c + j, c + jn ], 1) ]))
# ---- the boots: sections along the foot from heel to toe (on the straight leg: x, inner edge, outer edge, top, sole)
BT = np.array([ [ -1.42, -0.16, 0.16, 0.7, 0.1 ], [ -1.36, -0.36, 0.36, 1.05, -0.08 ], [ -1.15, -0.5, 0.5, 1.4, -0.17 ], [ -0.7, -0.57, 0.57, 1.56, -0.2 ], [ -0.1, -0.56, 0.58, 1.5, -0.2 ], [ 0.5, -0.55, 0.62, 1.36, -0.15 ], [ 1.05, -0.6, 0.72, 1.1, -0.14 ], [ 1.7, -0.68, 0.82, 0.86, -0.18 ], [ 2.3, -0.7, 0.82, 0.68, -0.2 ], [ 2.8, -0.64, 0.68, 0.55, -0.17 ], [ 3.15, -0.5, 0.46, 0.43, -0.1 ], [ 3.38, -0.24, 0.18, 0.3, 0.0 ] ])
def boots (M, nr, ns):
	xs = np.interp(np.linspace(0, 1, nr), np.linspace(0, 1, 12), BT[:, 0]); from_ = lambda x: [ np.interp(x, BT[:, 0], BT[:, k]) for k in range(1, 5) ]
	sm = lambda x: np.mean([ from_(np.clip(x + d, -1.42, 3.38)) for d in (-0.12, 0, 0.12) ], 0)
	pw = lambda v, k: np.sign(v) * np.abs(v) ** (2 / k)
	for sg in (-1, 1):
		a = np.linspace(0, 2 * np.pi, ns, endpoint=False); P = []
		for x in xs:
			i, o, t, b = sm(x); cu, su = np.cos(a), np.sin(a); yc = b + (t - b) * 0.36; up = su >= 0
			P.append(np.stack([ np.full(ns, x), yc + np.where(up, (t - yc) * pw(su, 2.35), (yc - b) * pw(su, 5)), sg * (1.95 + 0.06 + 0.05 * x + (i + o) / 2 + (o - i) / 2 * np.where(up, pw(cu, 2.35), pw(cu, 4) * (1 - 0.1 * su * su))) ], 1))
		P = np.concatenate(P + [ np.array([ [ 3.44, 0.14, sg * 2.14 ], [ -1.45, 0.4, sg * 1.95 ] ]) ]); n = nr * ns; T = []
		for r in range(nr - 1):
			for j in range(ns): A, B, C, D = r * ns + j, r * ns + (j + 1) % ns, (r + 1) * ns + j, (r + 1) * ns + (j + 1) % ns; T += [ [ A, C, B ], [ B, C, D ] ]
		for j in range(ns): T += [ [ (nr - 1) * ns + j, n, (nr - 1) * ns + (j + 1) % ns ], [ (j + 1) % ns, n + 1, j ] ]
		T = np.array(T); v = P[T]; vol = np.einsum("ij,ij->", np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), v.mean(1) - P.mean(0))
		if vol < 0: T = T[:, ::-1]
		C = P.copy(); g = rad(man.LEG_OUT); y, z = P[:, 1] - HIP[1], np.abs(P[:, 2]) - HIP[2]; P = np.stack([ P[:, 0], HIP[1] + y * np.cos(g) + z * np.sin(g), sg * (HIP[2] + z * np.cos(g) - y * np.sin(g)) ], 1)
		N, _ = fair(P, T); Cw = C.copy(); Cw[:, 1] = 0.5; Z = np.zeros((len(P), 3)); M.add(P, N, np.broadcast_to(FLAT, (len(P), 2)), C, weigh(Cw, np.zeros(len(P)), "skin"), 4, 255, 0, Z, Z, T)
def main ():
	parts = {}; img = np.zeros((AH, AW, 3)); img[:] = [ 0.5, 0.5, 1.0 ]
	for name, reg, soft in (("shirt", 1, 60), ("shorts", 2, 50)):
		V, F, _ = load(name); T = tri(F); NV, E = fair(V, T); rim = np.unique(np.concatenate([ np.array(r) for r in rims(T) ]))
		base = V.copy()
		for _ in range(soft): q = relax(base, E, 1); q[rim] = base[rim] * 0.7 + q[rim] * 0.3; base = q
		NB, _ = fair(base, T); NB = relax(NB, E, 3); NB /= np.linalg.norm(NB, axis=1, keepdims=True); G = Shirt(base) if name == "shirt" else Shorts(); parts[name] = (G, reg, V, base, NB, E, T, NV)
		hgt = np.einsum("ij,ij->i", V - base, NB); shade = np.clip(1 + 3.2 * np.minimum(hgt - relax(hgt, E, 14), 0) , 0.45, 1); fold(img, name, G, base, NB, NV, shade, T)
	np.save(f"{IN}/folds.npy", img)
	blob, G2 = b"FFB3", []
	for close in (True, False):
		M = Mesh(); skin(M, None if close else 2400); bare(M, 2600 if close else 700); boots(M, 26 if close else 11, 24 if close else 12)
		for name, n in (("shirt", 11000 if close else 2300), ("shorts", 4200 if close else 1100)): G, reg, V, base, NB, E, T, NV = parts[name]; wear(M, G, name, reg, V if close else V * 0.6 + base * 0.4, base, NB, E, T, n, 0.55)
		blob += M.bytes(); G2.append(tuple(np.concatenate(M.k[k])[M.by] for k in ("P", "reg", "N")))
	near = np.zeros(len(G2[0][0]), "<u2")   # and for each point of the close body the light one's nearest, whose shade it takes (41b)
	for r in np.unique(G2[0][1]):
		i = np.nonzero(G2[1][1] == r)[0]; kd = KDTree(len(i)); [ kd.insert(Vector(G2[1][0][j] + 0.3 * G2[1][2][j]), int(j)) for j in i ]; kd.balance()
		for j in np.nonzero(G2[0][1] == r)[0]: near[j] = kd.find(Vector(G2[0][0][j] + 0.3 * G2[0][2][j]))[1]
	blob += near.tobytes()
	import gzip; z = gzip.compress(blob, 9, mtime=0); open(os.path.join(OUT, "body2.bin.gz"), "wb").write(z); print("body2.bin", len(blob), "packed", len(z))
def fold (img, name, G, base, NB, NV, shade, T):   # the slopes of the cloth against the smooth shape under it, laid out flat
	ix, sl, far, t = split(G, base, T); P = base[ix]; uv, _ = G.uv(P, sl, far); X = uv * [ AW, AH ]; N0, N1, sh = NB[ix], NV[ix], shade[ix]; right = P[:, 2] > -0.05
	for q in t:
		if name == "shorts" or sl[q[0]]:
			if not right[q].all(): continue   # (both sides share their picture: his right one's)
		a, b, c = X[q]; d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
		if abs(d) < 1e-6: continue
		e1, e2 = P[q[1]] - P[q[0]], P[q[2]] - P[q[0]]; du1, du2, dv1, dv2 = b[0] - a[0], c[0] - a[0], b[1] - a[1], c[1] - a[1]
		pu, pv = (e1 * dv2 - e2 * dv1) / d, (e2 * du1 - e1 * du2) / d   # how he runs along the picture's two ways
		n = N0[q].mean(0); g1 = np.cross(pv, n); g1 *= np.sign(g1 @ pu); g2 = np.cross(n, pu); g2 *= np.sign(g2 @ pv); g1 /= np.linalg.norm(g1) + 1e-9; g2 /= np.linalg.norm(g2) + 1e-9
		x0, x1 = int(np.floor(min(a[0], b[0], c[0]) - 1)), int(np.ceil(max(a[0], b[0], c[0]) + 1)); y0, y1 = int(np.floor(min(a[1], b[1], c[1]) - 1)), int(np.ceil(max(a[1], b[1], c[1]) + 1))
		gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); w1 = ((gx - a[0]) * dv2 - (gy - a[1]) * du2) / d; w2 = ((gy - a[1]) * du1 - (gx - a[0]) * dv1) / d; w0 = 1 - w1 - w2; m = (w0 > -0.35) & (w1 > -0.35) & (w2 > -0.35) & (gx > 0) & (gy > 0) & (gx < AW) & (gy < AH)
		if not m.any(): continue
		B = np.stack([ w0[m], w1[m], w2[m] ], 1); n0 = B @ N0[q]; n1 = B @ N1[q]; n0 /= np.linalg.norm(n0, axis=1, keepdims=True); n1 /= np.linalg.norm(n1, axis=1, keepdims=True); k = np.maximum((n0 * n1).sum(1), 0.25); s = np.stack([ (n1 @ g1) / k, (n1 @ g2) / k ], 1) - np.stack([ (n0 @ g1), (n0 @ g2) ], 1)
		l = np.sqrt(1 + (s * s).sum(1)); iy, jx = gy[m].astype(int), gx[m].astype(int); img[iy, jx, 0] = 0.5 + 0.5 * s[:, 0] / l; img[iy, jx, 1] = 0.5 + 0.5 * s[:, 1] / l; img[iy, jx, 2] = np.clip(B @ sh[q], 0, 1)
main()
