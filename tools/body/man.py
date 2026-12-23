# The bare footballer: MakeHuman's body (through MPFB, both CC0) with an athlete's sliders set, three builds of him, each one
# stood on the game's own skeleton: x forward, y up, z to his right, in rig units (a man is about 31.4 tall), his arms
# ARM_DOWN below level, straight, thumbs forward. Run by dress.py, inside Blender.
import bpy, os, sys, json, re
import numpy as np
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "heads"))
import shape
DATA = LocationService.get_mpfb_data("rigs")
ARM_DOWN = 50.0   # his arms below level, and LEG_OUT his legs apart, in degrees, in the pose he is made in (41b: bindPose3D)
LEG_OUT = 7.0
RIG = dict(sho=(0.0, 25.25, 3.3), up=5.6, low=4.95, hip=(0.0, 16.814, 1.95), th=8.468, sh=7.54, ank=0.8)   # (41, 41a)
# sliders: MakeHuman's own, by name (decimetres of change at 1); lr- for both sides
COMMON = { "torso/torso-vshape-incr": 0.35, "lr-arms/upperarm-shoulder-muscle-incr": 0.35, "lr-arms/lowerarm-muscle-incr": 0.35, "lr-legs/upperleg-muscle-incr": 0.35, "lr-legs/lowerleg-muscle-incr": 0.55, "stomach/stomach-tone-incr": 0.5, "buttocks/buttocks-volume-incr": 0.25, "neck/neck-scale-horiz-incr": 0.1 }
BUILDS = {
	"mid": dict(muscle=0.72, weight=0.46, more={}),
	"lean": dict(muscle=0.60, weight=0.36, more={ "torso/torso-scale-horiz-decr": 0.25, "lr-legs/upperleg-fat-decr": 0.3 }),
	"strong": dict(muscle=0.86, weight=0.62, more={ "torso/torso-scale-horiz-incr": 0.3, "torso/torso-muscle-dorsi-incr": 0.4, "torso/torso-muscle-pectoral-incr": 0.3, "neck/neck-scale-horiz-incr": 0.3 }),
}
def raw (b):
	B = BUILDS[b]
	o = HumanService.create_human(mask_helpers=False, feet_on_ground=False, scale=1.0, macro_detail_dict={ "gender": 1.0, "age": 0.5, "muscle": B["muscle"], "weight": B["weight"], "proportions": 0.65, "height": 0.6, "cupsize": 0.5, "firmness": 0.5, "race": { "asian": 0.33, "caucasian": 0.34, "african": 0.33 } })
	P = shape.points(o)
	for k, w in { **COMMON, **{ q: COMMON.get(q, 0) + v for q, v in B["more"].items() } }.items():
		for t in shape.names(k): P = P + w * shape.target(t, len(P))
	me = o.data; polys = [ tuple(p.vertices) for p in me.polygons ]
	grp = { g.index: g.name for g in o.vertex_groups }; cubes = {}
	for v in me.vertices:
		for g in v.groups:
			n = grp[g.group]
			if n.startswith("joint-"): cubes.setdefault(n, []).append(v.index)
	bpy.data.objects.remove(o)
	return P, polys, cubes
def weights (n):
	w = json.load(open(os.path.join(DATA, "standard", "weights.default.json")))["weights"]
	W = {}
	for k, L in w.items():
		a = np.zeros(n)
		for i, v in L: a[int(i)] = v
		W[k] = a
	return W
def rot (a, b):   # the smallest turn from direction a to direction b
	a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
	K = np.array([ [ 0, -v[2], v[1] ], [ v[2], 0, -v[0] ], [ -v[1], v[0], 0 ] ]); return np.eye(3) + K + K @ K / (1 + c)
def along (d, s, k): d = d / np.linalg.norm(d); return k * np.eye(3) + (s - k) * np.outer(d, d)
def spin (axis, a): axis = axis / np.linalg.norm(axis); K = np.array([ [ 0, -axis[2], axis[1] ], [ axis[2], 0, -axis[0] ], [ -axis[1], axis[0], 0 ] ]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def ease (P, J, W):   # his fingers at rest: drawn together, and each joint a little bent (MakeHuman's stand spread and nearly straight)
	for s, l in (("L", "l-"), ("R", "r-")):
		j = lambda f, k: J[f"{l}finger-{f}-{k}"]; mid = j(3, 2) - j(3, 1); mid /= np.linalg.norm(mid); n = np.cross(j(2, 1) - j(5, 1), mid); n /= np.linalg.norm(n); n *= np.sign(n @ (j(1, 4) - J[l + "hand"]))
		for f in (2, 3, 4, 5):
			w = [ sum(W[k] for k in W if k.startswith(f"finger{f}-") and k.endswith("." + s) and int(k[8]) >= q) for q in (1, 2, 3) ]; d = j(f, 2) - j(f, 1); d -= n * (d @ n); d /= np.linalg.norm(d); a = np.arctan2(np.cross(d, mid) @ n, d @ mid)
			for q, bend in ((3, 16), (2, 26 + 3 * f), (1, 10 + 4 * f)):
				h = j(f, q); R = spin(np.cross(mid, n), np.radians(bend)); R = R @ spin(n, a * 0.75) if q == 1 else R; P = P + w[q - 1][:, None] * ((P - h) @ R.T + h - P)
	return P
def stand (b):
	P, polys, cubes = raw(b); W = weights(len(P))
	P = np.stack([ -P[:, 1], P[:, 2], -P[:, 0] ], 1)
	J = { k[6:]: P[v].mean(0) for k, v in cubes.items() }
	P = ease(P, J, W)
	def grp (pat, s): return sum(W[k] for k in W if re.match(pat, k) and k.endswith("." + s))
	mid = lambda n: (J["l-" + n] + J["r-" + n]) / 2
	k = (RIG["sho"][1] - RIG["hip"][1]) / (mid("shoulder")[1] - mid("upper-leg")[1]); org = mid("upper-leg") * [ 0, 1, 0 ] + [ (mid("upper-leg")[0] + mid("shoulder")[0]) / 2, 0, 0 ]
	body = P[:13380]; print(b, "k", round(k, 3), "height", round(k * np.ptp(body[:, 1]), 2), "shoulder", (mid("shoulder") * k).round(2), round(k * J["r-shoulder"][2], 2), "hip", round(k * J["r-upper-leg"][2], 2))
	tot = np.zeros(len(P)); Q = np.zeros_like(P); parts = {}
	for s, sg in (("L", -1), ("R", 1)):
		l = s.lower() + "-"; g = np.radians(ARM_DOWN); D = np.array([ 0, -np.sin(g), sg * np.cos(g) ])
		sh, el, wr = (J[l + n] for n in ("shoulder", "elbow", "hand")); hp, kn, an = (J[l + n] for n in ("upper-leg", "knee", "ankle")); ft = J[l + "foot-1"]
		S0 = np.array(RIG["sho"]) * [ 1, 1, sg ]; E0 = S0 + D * RIG["up"]; H0 = E0 + D * RIG["low"]; T0 = np.array(RIG["hip"]) * [ 1, 1, sg ]; lo = np.radians(LEG_OUT); down = np.array([ 0, -np.cos(lo), sg * np.sin(lo) ]); K0 = T0 + down * RIG["th"]; A0 = K0 + down * (RIG["sh"] - 0.36)   # (his ankle bone a little over the rig's joint, or the foot would stand in the ground)
		w = { "arm": grp("upperarm|shoulder", s), "fore": grp("lowerarm", s), "hand": grp("wrist|metacarpal|finger", s), "th": grp("upperleg", s), "sh": grp("lowerleg", s), "ft": grp("foot|toe", s) }
		w["arm"] = grp("upperarm", s)
		La, Lf = np.linalg.norm(el - sh) * k, np.linalg.norm(wr - el) * k
		A = {}
		A["arm"] = (rot(el - sh, D) @ along(el - sh, k * RIG["up"] / La, k * 1.03), sh, S0)
		# the forearm and the hand turned so that his thumb is forward
		R1 = rot(wr - el, D); hd = J[l + "finger-3-1"] - wr; R2 = rot(hd, D)
		def fwd (R, v):   # turn about D so v (his thumb's side) points forward
			q = R @ v; q = q - D * (q @ D); q /= np.linalg.norm(q); f = np.array([ 1.0, 0, 0 ]); a = np.arctan2(np.cross(q, f) @ D, q @ f)
			Kx = np.array([ [ 0, -D[2], D[1] ], [ D[2], 0, -D[0] ], [ -D[1], D[0], 0 ] ]); return (np.eye(3) + np.sin(a) * Kx + (1 - np.cos(a)) * Kx @ Kx) @ R
		th = J[l + "finger-2-1"] - J[l + "finger-5-1"]
		A["hand"] = (fwd(R2, th) * k * 1.0, wr, H0); A["fore"] = (fwd(R1, th) @ along(wr - el, k * RIG["low"] / Lf, k * 1.03), el, E0)
		tilt = rot(np.array([ 0, -1.0, 0 ]), down)
		A["th"] = (rot(kn - hp, down) @ along(kn - hp, RIG["th"] / np.linalg.norm(kn - hp), k), hp, T0); A["sh"] = (rot(an - kn, down) @ along(an - kn, (RIG["sh"] - 0.36) / np.linalg.norm(an - kn), k), kn, K0)
		f = (ft - an) * [ 1, 0, 1 ]; A["ft"] = (tilt @ rot(f, np.array([ 1.0, 0, sg * 0.08 ])) @ np.diag([ k, 0.93 * k, k ]), an, A0)
		for n, (M, h, t) in A.items(): Q += w[n][:, None] * ((P - h) @ M.T + t); tot += w[n]; parts[n + s] = w[n]
	Q += (1 - tot)[:, None] * ((P - org) * k + [ 0, RIG["hip"][1], 0 ]); parts["body"] = 1 - tot
	Q[:, 1] -= 0.3 * np.clip(Q[:, 1] - 25.3, 0, 2.6) * np.clip(1 - tot, 0, 1)   # his shoulders set down a little, for a longer neck
	return Q, polys, parts
