# A man's head as points: MakeHuman's body (through MPFB) with his sliders set, cut down to the head and neck.
import bpy, os, re, gzip, json, sys
import numpy as np
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from men import MEN, FACES
TARGETS = LocationService.get_mpfb_data("targets")

def target (rel, n):
	d = np.zeros((n, 3)); p = os.path.join(TARGETS, rel + ".target.gz")
	for ln in gzip.open(p, "rt"):
		q = ln.split()
		if len(q) == 4 and q[0].isdigit(): d[int(q[0])] = [ float(q[1]), -float(q[3]), float(q[2]) ]   # to Blender's axes: z up, facing -y
	return d

def names (key):
	m = re.match(r"^(lr|l|r)-(\w+)/(.*)$", key)
	return [ key ] if not m else [ f"{m[2]}/{s}-{m[3]}" for s in ([ "l", "r" ] if m[1] == "lr" else [ m[1] ]) ]

def points (o):
	dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).data
	a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", a); return a.reshape(-1, 3)

def body (man):
	"""All of MakeHuman's points for him (in decimetres), its faces and their places on its skin picture; and what each face he pulls adds."""
	M = MEN[man]
	o = HumanService.create_human(mask_helpers=False, feet_on_ground=False, scale=1.0, macro_detail_dict={ "gender": 1.0, "age": M["age"], "muscle": M["muscle"], "weight": M["weight"], "proportions": 0.75, "height": 0.6, "cupsize": 0.5, "firmness": 0.5, "race": M["race"] })
	P = points(o); n = len(P)
	for k, w in M["shape"].items():
		for t in names(k): P = P + w * target(t, n)
	R = M["race"]; F = {}
	for f, units in FACES.items():
		D = np.zeros((n, 3))
		for u, w in units.items():
			for s, name in ([ (0, u.replace("-lr-", "-left-")), (1, u.replace("-lr-", "-right-")) ] if "-lr-" in u else [ (0, u) ]):
				for r, rw in R.items(): D += w * (1 - 0.12 * s) * rw * target(f"expression/units/{r}/{name}", n)
		F[f] = D
	me = o.data; polys = [ tuple(p.vertices) for p in me.polygons ]
	uvl = me.uv_layers[0].data; uvs = [ [ tuple(uvl[l].uv) for l in p.loop_indices ] for p in me.polygons ]
	bpy.data.objects.remove(o)
	return P, polys, uvs, F
