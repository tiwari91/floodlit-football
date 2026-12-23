# Step 1 of 2, run inside Blender: the bare footballer in his three builds, and the kit let fall on him, as fine meshes in <out>/*.npz for pack.py.
#   Blender --background --python tools/body/dress.py -- <out>
import bpy, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man, cloth
from cloth import S, co, tris, obj
SHO, HIP = np.array(man.RIG["sho"]), np.array(man.RIG["hip"])
def arm (P):   # how far out along the arm a point lies from the shoulder's joint, and how far off its line
	g = np.radians(man.ARM_DOWN); D = np.array([ 0, -np.sin(g), np.cos(g) ]); q = np.stack([ P[:, 0], P[:, 1], np.abs(P[:, 2]) ], 1) - SHO; t = q @ D; return t, np.linalg.norm(q - t[:, None] * D, axis=1)
CUFF, HEM, LEGHEM = 3.55, 15.35, 6.1
def neck (P): x, z = P[:, 0], np.abs(P[:, 2]); return np.where((np.hypot(x, z) < 3.6) & (P[:, 1] > 24.4), 26.32 - 0.17 * x + 0.34 * np.minimum(z, 1.7) ** 1.5 - P[:, 1], 9)   # how far below the collar's line
def leg (P):   # how far down the leg from the hip's joint, and how far off its line
	g = np.radians(man.LEG_OUT); D = np.array([ 0, -np.cos(g), np.sin(g) ]); q = np.stack([ P[:, 0], P[:, 1], np.abs(P[:, 2]) ], 1) - HIP; t = q @ D; return t, np.linalg.norm(q - t[:, None] * D, axis=1)
def shirtcut (P): t, r = arm(P); return np.minimum(np.minimum(P[:, 1] - HEM, neck(P)), np.where((t > 1.5) & (r < 2.4), CUFF - t, 9))
def kit (out):
	D = np.load(f"{out}/mid.npz"); V, F = D["Q"][:13380], D["polys"]; armw = sum(D[k][:13380] for k in ("armL", "armR", "foreL", "foreR", "handL", "handR"))
	E = np.unique(np.sort(np.concatenate([ F[:, [ 0, 1 ]], F[:, [ 1, 2 ]], F[:, [ 2, 3 ]], F[:, [ 3, 0 ]] ]), 1), axis=0); E = E[E[:, 0] != E[:, 1]]
	g = cloth.relax(((np.abs(V[:, 2]) < 0.66) & (V[:, 1] < 15.5) & (V[:, 1] > 12)).astype(float), E, 3) > 0.02; R = V.copy()
	for _ in range(300): Q = cloth.relax(R, E, 1); R[g] = Q[g]   # (what shorts are for: evened out)
	V = R; FB = F; np.savez(f"{out}/under.npz", Q=V, polys=F)
	def ease (P):
		y = P[:, 1]; t, r = arm(P); a = np.clip(armw, 0, 1) if len(P) == len(armw) else 0
		b = 0.26 + 0.34 * S(22.5, 19.8, y) + 0.12 * S(17.5, 15.5, y); return b * (1 - a) + a * (0.24 + 0.3 * S(1.0, 3.6, t))
	b = obj("b", V, FB); V2 = V + cloth.nor(b.data) * (0.22 * S(18.7, 17.6, V[:, 1]) * (1 - np.clip(armw, 0, 1)))[:, None]; bpy.data.objects.remove(b)   # (over the shorts)
	o = cloth.shell(V2, FB, ease, 0.17, 16); cloth.snip(o, shirtcut)
	print("shirt", len(o.data.vertices)); w = lambda P: 0.9 * S(0.5, 0.1, neck(P))
	cloth.drop(o, (V2, FB), w, 40, 0.0, bend = 8); P = cloth.clear(cloth.hem(co(o.data), o.data), cloth.edges(o.data), (V2, FB), lambda P: 0.1 + 0 * P[:, 0]); np.savez(f"{out}/shirt.npz", Q=P, polys=np.array([ (tuple(p.vertices) + tuple(p.vertices)[-1:])[:4] for p in o.data.polygons ])); bpy.data.objects.remove(o)
	def ease2 (P): return 0.2 + 0.42 * S(0, LEGHEM, leg(P)[0])
	o = cloth.shell(V, FB, ease2, 0.17, 16); cloth.snip(o, lambda P: np.minimum(np.minimum(LEGHEM - leg(P)[0], 18.6 - P[:, 1]), np.where((leg(P)[1] > 3.4) & (leg(P)[0] > 1), -1, 9)))
	if "RAW" in os.environ: np.savez(f"{out}/shorts0.npz", Q=co(o.data), polys=np.array([ (tuple(p.vertices) + tuple(p.vertices)[-1:])[:4] for p in o.data.polygons ]))
	print("shorts", len(o.data.vertices)); cloth.drop(o, (V, FB), lambda P: S(17.9, 18.4, P[:, 1]), 40, 0.0, bend = 8); P = cloth.clear(cloth.hem(co(o.data), o.data), cloth.edges(o.data), (V, FB), lambda P: 0.08 + 0.1 * S(3, LEGHEM, leg(P)[0])); np.savez(f"{out}/shorts.npz", Q=P, polys=np.array([ (tuple(p.vertices) + tuple(p.vertices)[-1:])[:4] for p in o.data.polygons ])); bpy.data.objects.remove(o)
def main ():
	out = sys.argv[sys.argv.index("--") + 1]; os.makedirs(out, exist_ok=True)
	for b in man.BUILDS:
		Q, polys, parts = man.stand(b); np.savez(f"{out}/{b}.npz", Q=Q, polys=np.array([ (p + p[-1:])[:4] for p in polys if max(p) < 13380 ]), **parts)
	kit(out)
if __name__ == "__main__": main()
