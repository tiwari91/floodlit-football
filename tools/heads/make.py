# Step 1 of 2, run inside Blender: the shapes. For each man in men.py: his head cut off MakeHuman's body, set in the game's own frame
# (x forward, y up, z to his right, chin at nought, in the head joint's units), sculpted finer (tendons, folds, lids), then
# taken down to a game mesh, with what was lost baked into pictures. Writes <out>/<man>.npz, mean.npz and mesh.npz for paint.py.
#   Blender --background --python tools/heads/make.py -- <the unpacked MakeHuman system assets> <out> [men]
import bpy, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape
from mathutils.bvhtree import BVHTree; from mathutils import Vector
from men import SKIN
PACK, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
WHO = (sys.argv[sys.argv.index("--") + 1:] + [ "abcdefghjk" ])[2]   # (whose pictures to make again)
SIZE = 1024
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
G = lambda d, w: np.exp(-(d / w) ** 2)
# The neck the game already has (41: NECK3, in the neck joint's frame): ours becomes that column at its foot, so it sits in the collar the same way.
NECK = np.array([ [ -0.3, 1.62, 1.27, 1.46, -0.2 ], [ 0.3, 1.4, 1.08, 1.3, -0.2 ], [ 0.6, 1.17, 0.94, 1.13, -0.22 ], [ 0.85, 1.01, 0.84, 0.96, -0.21 ], [ 1.0, 0.945, 0.8, 0.9, -0.19 ], [ 1.2, 0.89, 0.77, 0.865, -0.15 ], [ 1.45, 0.873, 0.76, 0.855, -0.08 ] ])

def warp (t, bumps):   # a smooth, even-handed stretch of 0..1: more room where the bumps are
	x = np.linspace(0, 1, 2001); d = np.ones_like(x)
	for c, w, a in bumps: d += a * np.exp(-((x - c) / w) ** 2)
	c = np.concatenate([ [ 0 ], np.cumsum((d[1:] + d[:-1]) / 2) ]); return np.interp(t, x, c / c[-1])

def mesh (name, V, faces, uvs = None, uv2 = None):
	me = bpy.data.meshes.new(name); me.from_pydata([ tuple(map(float, v)) for v in V ], [], [ tuple(map(int, f)) for f in faces ])
	for nm, U in ((("atlas", uvs), ("skin", uv2))):
		if U is not None: me.uv_layers.new(name=nm).data.foreach_set("uv", np.array([ c for f in U for u in f for c in u ], dtype=np.float32))
	me.polygons.foreach_set("use_smooth", [ True ] * len(me.polygons))
	o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def finer (o, k):   # the smooth surface under the cage, k halvings
	m = o.modifiers.new("s", "SUBSURF"); m.levels = m.render_levels = k; m.uv_smooth = "NONE"; m.boundary_smooth = "ALL"
	dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
	o.modifiers.clear(); return me

def co (me): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", a); return a.reshape(-1, 3).astype(float)
def nor (me): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("normal", a); return a.reshape(-1, 3).astype(float)
def setco (me, P): me.vertices.foreach_set("co", P.astype(np.float32).ravel()); me.update()

def adj (me): e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get("vertices", e); return e.reshape(-1, 2)
def relax (X, E, n):   # even out a field over a mesh's neighbours
	d = np.bincount(E.ravel(), minlength=len(X)).astype(float); d[d == 0] = 1
	for _ in range(n):
		Y = np.stack([ np.bincount(E[:, 0], X[E[:, 1], k], len(X)) + np.bincount(E[:, 1], X[E[:, 0], k], len(X)) for k in range(X.shape[1]) ], 1); X = 0.5 * X + 0.5 * Y / d[:, None]
	return X

LAY = {}   # which of MakeHuman's points and faces make a head, and their places on the picture: settled once, on the plain man, and the same for all
def frame (man):   # his points in the game's frame, his chin at nought and his crown at the height the game's heads have
	P, polys, uvs, F = shape.body(man)
	bod = P[:13380]; crown = bod[:, 2].max(); mid = bod[(np.abs(bod[:, 0]) < 0.12) & (bod[:, 1] < -1.45) & (bod[:, 2] < crown - 2.0) & (bod[:, 2] > crown - 2.8)]; chin = mid[:, 2].min()
	P[:, 2] += 0.07 * S(crown - 1.0, crown, P[:, 2]); crown += 0.07   # a rounder crown: MakeHuman's is flat on top
	k = 4.55 / (crown - chin); X0 = -0.8
	tog = lambda Q: np.stack([ -Q[:, 1] * k, Q[:, 2] * k, -Q[:, 0] * k ], 1)
	return tog(P) + [ X0, -chin * k - 0.06, 0 ], polys, uvs, { f: tog(D) for f, D in F.items() }
def layout ():
	P, polys, uvs, _ = frame("plain"); polys = np.array([ (p + p[-1:])[:4] for p in polys ]); isbody = polys.max(1) < 13380
	PC = P[polys].mean(1); rad = np.hypot(PC[:, 0] + 0.2, PC[:, 2]); mu = np.array([ np.mean(u, 0) for u in uvs ])
	keep = isbody & (P[polys][:, :, 1].min(1) > -2.3) & ((rad < 2.6) | (PC[:, 1] > 0)) & (mu[:, 1] > 0.14)
	main = keep & (mu[:, 0] > 0.637) & (mu[:, 1] < 0.86); neck = keep & ~main & (PC[:, 1] < 0.9) & (mu[:, 0] > 0.16)
	# the places on the picture: MakeHuman's own layout of the head turned upright and stretched so the face gets most of it; the neck in a strip below
	def place (i, vs):
		out = []
		for v, (u, w) in zip(vs, uvs[i]):
			if main[i]: out.append((0.004 + 0.992 * float(warp((w - 0.149) / 0.669, [ (0.5, 0.15, 2.6) ])), 0.135 + 0.861 * float(warp(1 - (u - 0.641) / 0.353, [ (0.42, 0.2, 1.3) ]))))
			else:
				a = np.arctan2(P[v, 2], P[v, 0] + 0.2) / (2 * np.pi) + 0.5
				if PC[i, 2] < 0 and a > 0.75: a -= 1
				if PC[i, 2] > 0 and a < 0.25: a += 1
				out.append((0.05 + 0.60 * a, 0.006 + 0.112 * np.clip((P[v, 1] + 2.4) / 3.0, 0, 1)))
		return out
	ids = np.where(main | neck)[0]; used = np.unique(polys[ids]); ix = -np.ones(len(P), int); ix[used] = np.arange(len(used))
	fl = [ list(dict.fromkeys(map(int, polys[i]))) for i in ids ]
	LAY.update(used=used, faces=[ [ int(ix[v]) for v in f ] for f in fl ], U=[ place(i, f) for i, f in zip(ids, fl) ], U2=[ uvs[i][:len(f)] for i, f in zip(ids, fl) ])

def clear ():
	for c in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images):
		for o in list(c): c.remove(o)

def sculpt (man):   # his fine head, and the coarser surface that carries the game mesh and the faces he pulls
	clear(); M = shape.MEN[man]; aged = M.get("lines", 0); seed = ord(man); sgn = 1 if seed % 2 else -1
	P, polys, uvs, F = frame(man); used, faces, U, U2 = (LAY[k] for k in ("used", "faces", "U", "U2"))
	eyeC = [ P[14670:14742], P[14598:14670] ]   # his right, his left
	eye = [ np.array([ E[:, 0].max() - np.ptp(E[:, 0]) * 0.47, (E[:, 1].min() + E[:, 1].max()) / 2, (E[:, 2].min() + E[:, 2].max()) / 2 ]) for E in eyeC ]
	eyeR = float(np.mean([ np.ptp(E[:, 1]) for E in eyeC ]) / 2 * 1.0)
	mouth = np.array([ 0, P[15060:15128, 1].mean(), 0 ]); V = P[used]
	def foot (V):   # the foot of the neck: the slope of the shoulders turned down, and all of it drawn in to the game's own column
		a = np.arctan2(V[:, 2], V[:, 0] + 0.2); c, s = np.cos(a), np.sin(a)
		def ring (y): n = y * 0.88 + 1.35; R = [ np.interp(n, NECK[:, 0], NECK[:, j]) / 0.88 for j in range(1, 5) ]; return np.stack([ R[3] + np.where(c > 0, R[1], R[2]) * c, y, R[0] * s ], 1)
		q = ring(V[:, 1]); out = (np.hypot(V[:, 0] + 0.2, V[:, 2]) - 1.12 * np.hypot(q[:, 0] + 0.2, q[:, 2])).clip(0) * S(1.3, 0.5, V[:, 1]) * S(0.9, 0.2, V[:, 0])
		y = V[:, 1] - 1.4 * out; q = ring(np.maximum(y, -2.6)); t = np.maximum(S(-0.35, -1.3, y), S(0.0, 0.25, out)); W = V.copy(); W[:, 1] = y
		return W + (q - W) * t[:, None]
	# his lips together at rest (MakeHuman leaves them a little apart): each edge half way to the other, the lip round it following
	ed = {}
	for f in faces:
		for i in range(len(f)): e = frozenset((f[i], f[(i + 1) % len(f)])); ed[e] = ed.get(e, 0) + 1
	rim = np.array([ sorted(e) for e, c in ed.items() if c == 1 ])
	mr = np.unique(rim); mr = mr[(np.abs(V[mr, 1] - mouth[1]) < 0.45) & (V[mr, 0] > 0.9) & (np.abs(V[mr, 2]) < 0.75)]; q = V[mr]; o = np.argsort(q[:, 2]); q = q[o]
	line = np.polyval(np.polyfit(q[:, 2], q[:, 1], 4), q[:, 2]); upq, loq = q[q[:, 1] >= line], q[q[:, 1] < line]; gap = lambda z: (np.interp(z, upq[:, 2], upq[:, 1]) - np.interp(z, loq[:, 2], loq[:, 1])).clip(0)
	mline = lambda z: (np.interp(z, upq[:, 2], upq[:, 1]) + np.interp(z, loq[:, 2], loq[:, 1])) / 2
	dy = V[:, 1] - mline(V[:, 2]); inm = (V[:, 0] > 0.9) & (np.abs(V[:, 2]) < 0.8); V = V.copy(); V[:, 1] -= inm * np.sign(dy) * 0.46 * gap(V[:, 2]) * G((np.abs(dy) - gap(V[:, 2]) / 2).clip(0), 0.16)
	print("mouth gap", gap(np.linspace(-0.5, 0.5, 5)).round(3), "at", float(q[:, 1].mean()).__round__(3), "x", q[:, 0].min().round(2), q[:, 0].max().round(2)); mouth = np.array([ q[:, 0].max(), q[:, 1].mean(), np.abs(q[:, 2]).max() ])
	cage = mesh("cage", foot(V), faces, U, U2)
	# the four faces, on the finer surface: what each adds to every point (the smoothing is linear, so it carries over)
	def at (k, D = None):
		setco(cage.data, foot(V + (0 if D is None else D[used]))); me = finer(cage, k); return me
	L1 = at(1); L1P = co(L1); moves = { f: co(at(1, D)) - L1P for f, D in F.items() }
	# ---- the fine head: sculpted on the smooth surface
	hi = at(3); H = co(hi); N = nor(hi); E = adj(hi); d = np.zeros(len(H)); x, y, z = H.T; az = np.abs(z)
	front = S(0.2, 0.8, N[:, 0]); rng = np.random.default_rng(seed)
	side = np.where(z > 0, 1, -1); ey = (eye[0][1] + eye[1][1]) / 2; ez = (eye[0][2] - eye[1][2]) / 2; my = mouth[1]
	def ridge (pts, w, h, only = None):   # a rounded cord laid through points (in y and |z|, or all three)
		nonlocal d
		q = np.array(pts, float); best = np.full(len(H), 9.0); amp = np.zeros(len(H)); Q = H * [ 1, 1, 1 ]; Q = np.stack([ x, y, az ], 1) if q.shape[1] == 3 else np.stack([ y, az ], 1)
		for i in range(len(q) - 1):
			a, b = q[i], q[i + 1]; t = np.clip(((Q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); r = np.linalg.norm(Q - a - t[:, None] * (b - a), axis=1); s = (i + t) / (len(q) - 1)
			m = r < best; best[m] = r[m]; amp[m] = np.sin(np.pi * np.clip(s[m] * 0.9 + 0.05, 0, 1))
		v = h * amp * G(best, w); d += v if only is None else v * only
	fr = S(0.0, 0.5, N[:, 0]); jit = 1 + 0.25 * side * sgn
	# the tendons of the neck, from behind the jaw down to the breastbone; the windpipe between them
	ridge([ [ -0.35, 0.1, 1.25 ], [ 0.1, -0.7, 1.0 ], [ 0.62, -1.6, 0.42 ] ], 0.2, 0.06 + 0.05 * M["muscle"])
	ridge([ [ 1.05, -0.45, 0.0 ], [ 0.85, -0.85, 0.0 ], [ 0.7, -1.4, 0.0 ] ], 0.17, 0.09)
	# beside the mouth, from the wings of the nose
	ridge([ [ my + 0.42, 0.5 ], [ my + 0.16, 0.66 ], [ my - 0.16, 0.72 ] ], 0.08, -0.016 - 0.026 * aged, fr * jit)
	ridge([ [ my + 0.36, 0.64 ], [ my + 0.12, 0.8 ], [ my - 0.12, 0.86 ] ], 0.13, 0.01 + 0.012 * aged, fr)
	# the lines at the corners of the mouth, under the lower lip, the groove over the upper
	ridge([ [ my + 0.02, 0.5 ], [ my - 0.1, 0.57 ] ], 0.05, -0.018, fr); ridge([ [ my - 0.33, 0.0 ], [ my - 0.33, 0.3 ] ], 0.09, -0.03, fr)
	ridge([ [ my + 0.46, 0.0 ], [ my + 0.2, 0.0 ] ], 0.055, -0.022, fr); ridge([ [ my + 0.46, 0.085 ], [ my + 0.2, 0.1 ] ], 0.04, 0.016, fr)
	# the edge of the lips, standing a hair proud of the skin round them
	# over the upper lid its fold, and under the eye the edge of the socket: by how far each point is from the lids' own edge
	FV = foot(V)
	for q in (0, 1):
		c = eye[q]; R = rim[(np.linalg.norm(FV[rim[:, 0]] - c, axis=1) < 0.7)]; pa, pb = FV[R[:, 0]], FV[R[:, 1]]; near_eye = np.where(np.linalg.norm(H - c, axis=1) < 1.4)[0]
		r = np.full(len(H), 9.0); up = np.zeros(len(H))
		for v in near_eye:
			ab = pb - pa; t = np.clip(((H[v] - pa) * ab).sum(1) / (ab * ab).sum(1), 0, 1); w = H[v] - pa - ab * t[:, None]; l = np.linalg.norm(w, axis=1); j = l.argmin(); r[v] = l[j]; up[v] = w[j][1] / (l[j] + 1e-6)
		over, under = S(0.1, 0.75, up), S(0.1, 0.75, -up); tone = 0.85
		d += tone * over * (-0.02 * G(r - 0.115, 0.022) + 0.012 * G(r - 0.055, 0.035) + 0.012 * G(r - 0.19, 0.05)) + under * (0.012 * G(r - 0.045, 0.03) - 0.010 * G(r - 0.11, 0.03) - (0.014 + 0.012 * aged) * G(r - 0.27, 0.05))
	print("eye rims", len(R))
	# the corrugator between the brows, faint lines over the forehead, the temple's hollow
	for s in (0.13, 0.17): ridge([ [ ey + 0.25, s ], [ ey + 0.62, s + 0.05 ] ], 0.03, -0.004 - 0.008 * aged, fr)
	if aged:   # the first lines at the corners of his eyes
		for q in (-0.12, 0.0, 0.11): ridge([ [ ey + 0.02 + q * 0.4, ez + 0.52 ], [ ey + q * 1.6, ez + 0.78 ] ], 0.022, -0.009 * aged, S(-0.3, 0.2, N[:, 0]))
	for j, h in enumerate([ 0.95, 1.2, 1.45 ]): d += -(0.0022 + 0.006 * aged) * G(y - ey - h - 0.05 * np.cos(z * 2.2) + 0.02 * np.sin(z * 7 + j), 0.028) * (1 - S(0.55, 1.05, az + 0.1 * np.sin(j * 9.1))) * fr
	d += -0.05 * G(y - ey - 0.6, 0.4) * G(x - 1.15, 0.35) * S(0.8, 1.2, az)
	# the ball of the chin and the jaw's angle kept crisp
	d += 0.02 * G(az - 1.28, 0.25) * G(y - 0.62, 0.3) * G(x - 0.35, 0.4)
	d = relax(d[:, None], E, 2)[:, 0]
	# uneven flesh, very low
	for f, a in ((2.1, 0.012), (4.7, 0.005)):
		ph = rng.uniform(0, 6, 6); d += a * np.sin(x * f + ph[0]) * np.sin(y * f * 1.1 + ph[1]) * np.sin(z * f * 0.9 + ph[2])
	setco(hi, H + N * d[:, None])
	# the mesh the game mesh is taken from gets the broad part of the sculpting too
	from mathutils.kdtree import KDTree
	kd = KDTree(len(H))
	for i, v in enumerate(H): kd.insert(Vector(v), i)
	kd.balance(); near1 = np.array([ kd.find(Vector(v))[1] for v in L1P ]); step = relax((N * d[:, None])[near1], adj(L1), 1); setco(L1, H[near1] + step)
	return { "H": co(hi).astype(np.float32), "L1": co(L1).astype(np.float32), "eye": np.array(eye), "eyeR": eyeR, "mouth": mouth, "my": my, "ey": ey } | { "m_" + f: D.astype(np.float32) for f, D in moves.items() }

def game (men):   # the game mesh, made once on the average man; every man's own is the same points on his own surface
	clear(); A = { k: np.mean([ m[k] for m in men.values() ], 0) for k in ("L1", "eye", "my") }; eye, my = A["eye"], float(A["my"]); ey = float(eye[:, 1].mean())
	cage = mesh("cage", A["L1"][:len(LAY["used"])], LAY["faces"], LAY["U"], LAY["U2"]); L1 = finer(cage, 1); setco(L1, A["L1"])
	face = lambda q: S(-0.2, 0.9, q[:, 0]) * S(-0.2, 0.3, q[:, 1]) * (1 - S(ey + 0.75, ey + 1.3, q[:, 1]))
	def lower (name, want, weight, start = None):
		o = bpy.data.objects.new(name, (start or L1).copy()); bpy.context.scene.collection.objects.link(o); q = co(o.data)
		w = np.clip(weight(q), 0, 1); g = o.vertex_groups.new(name="keep")
		for lv in np.unique(np.round(w, 1)): g.add([ int(i) for i in np.where(np.round(w, 1) == lv)[0] ], float(lv), "REPLACE")
		m = o.modifiers.new("d", "DECIMATE"); m.ratio = want / sum(len(p.vertices) - 2 for p in o.data.polygons); m.vertex_group = "keep"; m.invert_vertex_group = True; m.vertex_group_factor = 1.0; m.use_collapse_triangulate = True
		dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); bpy.data.objects.remove(o)
		me.polygons.foreach_set("use_smooth", [ True ] * len(me.polygons)); return me
	eyes = lambda q: sum(G(np.linalg.norm((q - e) * [ 0.6, 1, 0.8 ], axis=1), 0.5) for e in eye)
	lips = lambda q: G(q[:, 1] - my, 0.28) * G(q[:, 2], 0.6) * S(0.8, 1.4, q[:, 0])
	nose = lambda q: G(q[:, 1] - my - 0.75, 0.35) * G(q[:, 2], 0.45) * S(1.2, 1.7, q[:, 0])
	coarse = cage.data.copy()   # MakeHuman's own mesh, whose edges run round the eyes and the mouth as a face moves, laid on the smooth surface
	near = lower("near", 3100, lambda q: 0.25 + 0.45 * face(q) + 0.3 * eyes(q) + 0.3 * lips(q) + 0.1 * S(3.4, 4.2, q[:, 1]), coarse)
	far = lower("far", 620, lambda q: 0.35 + 0.25 * face(q) + 0.3 * nose(q), coarse)
	tri = lambda me: [ tuple(p.vertices) for p in me.polygons ]
	L1T = [ (p.vertices[0], p.vertices[i], p.vertices[i + 1]) for p in L1.polygons for i in range(1, len(p.vertices) - 1) ]
	L1Q = co(L1); bvh = BVHTree.FromPolygons([ tuple(v) for v in L1Q ], L1T); out = {}
	for nm, me in (("near", near), ("far", far)):
		Q, QN = co(me), nor(me); ride = []
		for i, q in enumerate(Q):   # (the nearest place that faces the same way: a lip's edge must not ride on the other lip)
			loc, _, t, _ = min(bvh.find_nearest_range(Vector(q), 0.12) or [ bvh.find_nearest(Vector(q)) ], key=lambda h: h[3] + 0.12 * (1 - float(np.dot(h[1], QN[i])))); a, b, c = (L1Q[j] for j in L1T[t]); v0, v1, v2 = b - a, c - a, np.array(loc) - a
			d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; den = d00 * d11 - d01 * d01 or 1e-12; v = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); w = np.clip((d00 * d21 - d01 * d20) / den, 0, 1 - v)
			ride.append((L1T[t], (1 - v - w, v, w)))
		I, W = np.array([ r[0] for r in ride ]), np.array([ r[1] for r in ride ]); on = lambda X: (X[I] * W[..., None]).sum(1); lu = np.empty(len(me.loops) * 2, np.float32); me.uv_layers["atlas"].data.foreach_get("uv", lu)
		out |= { f"{nm}_T": np.array(tri(me)), f"{nm}_UV": lu.reshape(-1, 2)[np.array([ list(p.loop_indices) for p in me.polygons ])] }; off = Q - on(L1Q)
		for m, D in men.items():
			D[f"{nm}_P"] = on(D["L1"]) + off
			if nm == "near": D |= { f"near_{f}": on(D["m_" + f]) for f in shape.FACES }; men[m] = D
	near.name = "near"; near.use_fake_user = True
	# the open edge of each eye (for the lashes), in order
	cnt = {}
	for t in out["near_T"]:
		for i in range(3): a, b = int(t[i]), int(t[(i + 1) % 3]); cnt[(a, b)] = 1
	out["edge"] = np.array([ e for e in cnt if (e[1], e[0]) not in cnt ])
	print("near", len(out["near_T"]), "far", len(out["far_T"])); return out

def pictures (man, D, GM):   # what the fine head has and the game mesh has not, baked; and his skin
	clear(); eye, eyeR, my = D["eye"], D["eyeR"], D["my"]; res = { k: v for k, v in D.items() if k not in ("H", "L1") and not k.startswith("m_") }
	cage = mesh("cage", D["L1"][:len(LAY["used"])], LAY["faces"], LAY["U"], LAY["U2"]); hi = finer(cage, 3)
	if "H" in D: setco(hi, D["H"])
	near = bpy.data.meshes.new("near"); near.from_pydata([ tuple(map(float, v)) for v in D["near_P"] ], [], [ tuple(map(int, t)) for t in GM["near_T"] ]); near.uv_layers.new(name="atlas").data.foreach_set("uv", GM["near_UV"].astype(np.float32).ravel()); near.polygons.foreach_set("use_smooth", [ True ] * len(near.polygons)); near.update()
	# ---- the pictures
	sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = 1
	pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "METAL"; pr.get_devices()
	for dv in pr.devices: dv.use = dv.type != "CPU"
	sc.cycles.device = "GPU"
	lo = bpy.data.objects.new("lo", near); hio = bpy.data.objects.new("hi", hi); sc.collection.objects.link(lo); sc.collection.objects.link(hio)
	near.uv_layers.active = near.uv_layers["atlas"]; near.uv_layers["atlas"].active_render = True; cage.hide_render = True
	balls = []
	for e in eye:
		bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=eyeR * 0.985, location=e); balls.append(bpy.context.object)
	bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.5, location=(1.15, my, 0)); balls.append(bpy.context.object)   # so no light comes in through the mouth
	mat = bpy.data.materials.new("m"); mat.use_nodes = True; nt = mat.node_tree; near.materials.clear(); near.materials.append(mat)
	src = bpy.data.materials.new("s"); src.use_nodes = True; st = src.node_tree; hi.materials.clear(); hi.materials.append(src)
	def bake (kind, onto_self = False, samples = 1, blur = 6):
		im = bpy.data.images.new(kind, SIZE * 2, SIZE * 2, float_buffer=True, alpha=True); im.colorspace_settings.name = "Non-Color"
		nd = nt.nodes.new("ShaderNodeTexImage"); nd.image = im; nt.nodes.active = nd; sc.cycles.samples = samples
		bpy.ops.object.select_all(action="DESELECT"); (hio if not onto_self else lo).select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
		hio.hide_render = onto_self; lo.hide_render = False
		bpy.ops.object.bake(type=kind, use_selected_to_active=not onto_self, cage_extrusion=0.12, max_ray_distance=0.3, margin=16, normal_space="TANGENT")
		a = np.empty(SIZE * SIZE * 16, np.float32); im.pixels.foreach_get(a); return a.reshape(SIZE * 2, SIZE * 2, 4)[::-1].copy()
	def emit (tree, node_out):
		out = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL"); em = tree.nodes.new("ShaderNodeEmission"); tree.links.new(node_out, em.inputs[0]); tree.links.new(em.outputs[0], out.inputs[0])
	if man != "mean":
		res["normal"] = bake("NORMAL")[..., :3].astype(np.float32); res["ao"] = bake("AO", samples=96)[..., 0].astype(np.float32)
	# his skin picture (and for the average man two that only say where things are: the pale one's lips are red, the dark one's scalp is black)
	tx = st.nodes.new("ShaderNodeTexImage"); uvn = st.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "skin"; st.links.new(uvn.outputs[0], tx.inputs[0]); emit(st, tx.outputs[0])
	for nm, f in ((("skin", SKIN[man]),) if man != "mean" else (("lipmap", SKIN["a"]), ("scalpmap", SKIN["b"]))): tx.image = bpy.data.images.load(os.path.join(PACK, "skins", f), check_existing=True); tx.image.colorspace_settings.name = "Non-Color"; res[nm] = bake("EMIT")[..., :3].astype(np.float16)
	geo = nt.nodes.new("ShaderNodeNewGeometry"); sub = nt.nodes.new("ShaderNodeVectorMath"); sub.operation = "MULTIPLY_ADD"; sub.inputs[1].default_value = (0.1,) * 3; sub.inputs[2].default_value = (0.5,) * 3; nt.links.new(geo.outputs["Position"], sub.inputs[0]); emit(nt, sub.outputs[0])
	p = bake("EMIT", True); res["pos"] = ((p[..., :3] - 0.5) * 10).astype(np.float32); res["on"] = p[..., 3] > 0.5
	np.savez(os.path.join(OUT, man + ".npz"), **res)

os.makedirs(OUT, exist_ok=True); layout(); men = {}
for m in shape.MEN:
	if m != "plain": men[m] = sculpt(m)
GM = game(men); np.savez(os.path.join(OUT, "mesh.npz"), **GM)
mean = { k: np.mean([ D[k] for D in men.values() ], 0) for k in next(iter(men.values())) if not k.startswith("m_") }; mean["eyeR"] = float(mean["eyeR"]); mean["my"] = float(mean["my"]); mean["ey"] = float(mean["ey"])
pictures("mean", mean, GM)
for m, D in men.items():
	if m in WHO: pictures(m, D, GM); print(m, "done", flush=True)
