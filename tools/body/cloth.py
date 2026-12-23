# The kit: a shirt and shorts cut loose round the bare man, then let fall on him by Blender's cloth simulation, so that the
# folds are where cloth really folds. Run by dress.py, inside Blender. Lengths in rig units; the simulation in metres.
import bpy, bmesh
import numpy as np
from mathutils.bvhtree import BVHTree; from mathutils import Vector
M = 0.0575   # a rig unit, in metres
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def co (me): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", a); return a.reshape(-1, 3).astype(float)
def nor (me): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("normal", a); return a.reshape(-1, 3).astype(float)
def obj (name, V, F):
	me = bpy.data.meshes.new(name); me.from_pydata([ tuple(map(float, v)) for v in V ], [], [ tuple(dict.fromkeys(map(int, f))) for f in F ]); me.polygons.foreach_set("use_smooth", [ True ] * len(me.polygons)); me.update()
	o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def baked (o):
	dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; return o
def tris (me):
	me.calc_loop_triangles(); a = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", a); return a.reshape(-1, 3)
def edges (me): e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get("vertices", e); return e.reshape(-1, 2)
def relax (X, E, n, k = 0.5):
	X = np.asarray(X, float); one = X.ndim == 1; X = X[:, None] if one else X
	d = np.bincount(E.ravel(), minlength=len(X)).astype(float); d[d == 0] = 1
	for _ in range(n): X = (1 - k) * X + k * np.stack([ np.bincount(E[:, 0], X[E[:, 1], j], len(X)) + np.bincount(E[:, 1], X[E[:, 0], j], len(X)) for j in range(X.shape[1]) ], 1) / d[:, None]
	return X[:, 0] if one else X
def shell (V, F, ease, voxel, soft):   # the body, swollen by ease(points), as one even skin
	o = obj("shell", V, F); N = nor(o.data); e = relax(ease(V), edges(o.data), 6); P = V + relax(N, edges(o.data), 4) * e[:, None]
	o.data.vertices.foreach_set("co", P.astype(np.float32).ravel()); o.data.update()
	m = o.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel; m.adaptivity = 0; baked(o)
	P = relax(co(o.data), edges(o.data), soft); o.data.vertices.foreach_set("co", P.astype(np.float32).ravel()); o.data.update(); return o
def snip (o, g, weld = 0.08):   # keep where g(points) is above nought, the cut laid cleanly along the line
	me = o.data; V = co(me); v = g(V); bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
	es = [ e for e in bm.edges if (v[e.verts[0].index] > 0) != (v[e.verts[1].index] > 0) ]; new = []
	bm.verts.index_update(); where = {}
	for e in es:
		a, b = e.verts; t = v[a.index] / (v[a.index] - v[b.index]); _, n = bmesh.utils.edge_split(e, a, float(np.clip(t, 0.02, 0.98))); where[n] = 1
	fs = { f for n in where for f in n.link_faces }
	for f in fs:
		q = [ w for w in f.verts if w in where ]
		if len(q) == 2:
			try: bmesh.utils.face_split(f, q[0], q[1])
			except ValueError: pass
	bm.verts.index_update(); n0 = len(V); dead = []
	for w in bm.verts:
		if w in where: continue
		p = np.array(w.co)[None]
		if g(p)[0] < 0: dead.append(w)
	bmesh.ops.delete(bm, geom=dead, context="VERTS")
	# the largest piece only
	seen = set(); best = []
	for w in bm.verts:
		if w in seen: continue
		st = [ w ]; seen.add(w); part = []
		while st:
			q = st.pop(); part.append(q)
			for e in q.link_edges:
				r = e.other_vert(q)
				if r not in seen: seen.add(r); st.append(r)
		if len(part) > len(best): best = part
	keep = set(best); bmesh.ops.delete(bm, geom=[ w for w in bm.verts if w not in keep ], context="VERTS")
	bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld); bmesh.ops.triangulate(bm, faces=[ f for f in bm.faces if len(f.verts) > 4 ])
	bm.to_mesh(me); bm.free(); me.polygons.foreach_set("use_smooth", [ True ] * len(me.polygons)); me.update(); return o
def drop (o, body, pin, frames, grow, stiff = 12.0, bend = 0.6, mass = 0.16):   # let it fall: pin(points) 0..1 holds it, grow: how much more cloth there is than the shape it starts in
	sc = bpy.context.scene; sc.gravity = (0, -9.81, 0); sc.frame_start = 1; sc.frame_end = frames
	b = obj("col", body[0] * M, body[1]); c = b.modifiers.new("c", "COLLISION"); b.collision.thickness_outer = 0.004; b.collision.cloth_friction = 6; b.collision.use_culling = False
	V = co(o.data); o.data.vertices.foreach_set("co", (V * M).astype(np.float32).ravel()); o.data.update()
	g = o.vertex_groups.new(name="pin"); w = pin(V)
	for i in np.nonzero(w > 0.001)[0]: g.add([ int(i) ], float(w[i]), "REPLACE")
	m = o.modifiers.new("cloth", "CLOTH"); s = m.settings; s.quality = 10; s.mass = mass; s.tension_stiffness = stiff; s.compression_stiffness = stiff; s.shear_stiffness = stiff * 0.4; s.bending_stiffness = bend; s.tension_damping = 8; s.compression_damping = 8; s.shear_damping = 5; s.bending_damping = 0.5; s.air_damping = 1.5
	s.vertex_group_mass = "pin"; s.pin_stiffness = 3; s.shrink_min = -grow; m.collision_settings.distance_min = 0.003; m.collision_settings.collision_quality = 4; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = 0.003
	m.point_cache.frame_start = 1; m.point_cache.frame_end = frames
	for f in range(1, frames + 1): sc.frame_set(f)
	baked(o); P = co(o.data) / M; o.data.vertices.foreach_set("co", P.astype(np.float32).ravel()); o.data.update(); bpy.data.objects.remove(b); return o
def clear (P, E, body, gap, soft = 4):   # evened out a little, and nowhere nearer the man than gap(points)
	V, F = body; bvh = BVHTree.FromPolygons([ Vector(v) for v in V ], [ tuple(dict.fromkeys(map(int, f))) for f in F ]); g = gap(P)
	for it in range(soft):
		P = relax(P, E, 1, 0.5) if it < soft - 1 else P
		for i, p in enumerate(P):
			c, n, _, d = bvh.find_nearest(Vector(p)); h = (Vector(p) - c) @ n
			if h < g[i]: P[i] = p + np.array(n) * (g[i] - h)
	return P
def hem (P, me, n = 14):   # the cut edges drawn as smooth lines, and the cloth by them after
	T = tris(me); e = np.sort(np.concatenate([ T[:, [ 0, 1 ]], T[:, [ 1, 2 ]], T[:, [ 2, 0 ]] ]), 1); u, c = np.unique(e, axis=0, return_counts=True); R = u[c == 1]; E = edges(me); rim = np.zeros(len(P)); rim[np.unique(R)] = 1
	Q = relax(P, R, n); P = np.where(rim[:, None] > 0, Q, P); near = np.clip(relax(rim, E, 3) * 4, 0, 1) * (1 - rim)
	for _ in range(6): P = P + (relax(P, E, 1) - P) * near[:, None]
	return P
