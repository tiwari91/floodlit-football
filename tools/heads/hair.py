# The styles of hair, grown on the average man's scalp. In the game every point rides on two points of the head it is worn on, so one style
# fits every skull. Three kinds: locks cut from a picture (cards), curls or fur in thin layers over the scalp (shells), and braids (rows).
#   per point: where it stands, how it faces, its place on the picture, x (cards: the lie of the hair and its shade), y (how far its root is
#   above the hairline, how near the temple's corner, how much on top of the head, how far along the lock)
import numpy as np
from PIL import Image, ImageDraw
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
G = lambda d, w: np.exp(-(d / w) ** 2)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
TILES = 8

def strands (save):   # eight locks side by side, root at the top; and the curls
	rng = np.random.default_rng(3); W, H = 1024, 256; A, R = (Image.new("L", (W * 2, H * 2), v) for v in (0, 140)); da, dr = ImageDraw.Draw(A), ImageDraw.Draw(R); w = W * 2 / TILES
	for k in range(TILES):
		n = 95 if k < 5 else 60   # (the last three thinner: the top layer's)
		for i in range(n):
			x0 = (k + 0.5) * w + np.clip(rng.normal(0, 0.2), -0.4, 0.4) * w; tip = (k + 0.5) * w + (x0 - (k + 0.5) * w) * rng.uniform(0.55, 1.0) + rng.normal(0, 0.04) * w; ln = rng.uniform(0.72, 0.99) * H * 2; bow = rng.normal(0, 0.05) * w; v = int(rng.uniform(80, 240)); q = 14
			pt = [ (np.clip(x0 + (tip - x0) * t ** 1.5 + bow * np.sin(np.pi * t), k * w + 4, (k + 1) * w - 4), t * ln) for t in np.linspace(0, 1, q) ]
			for j in range(q - 1): wd = max(1, int(round(5.5 * (1 - (j / q) ** 2)))); da.line([ pt[j], pt[j + 1] ], fill=255, width=wd); dr.line([ pt[j], pt[j + 1] ], fill=v, width=wd + 1)
	A, R = (np.asarray(i.resize((W, H), Image.LANCZOS), np.float32) / 255 for i in (A, R))
	n = 256; h = np.zeros((n, n), np.float32); g = np.arange(n); X, Y = np.meshgrid(g, g)
	for _ in range(900):   # tight curls: little rings heaped on each other
		cx, cy = rng.uniform(0, n, 2); rr = rng.uniform(4.5, 8.5); dx = (X - cx + n / 2) % n - n / 2; dy = (Y - cy + n / 2) % n - n / 2; d = np.hypot(dx, dy * rng.uniform(0.8, 1.2)); h = np.maximum(h, rng.uniform(0.55, 1) * np.exp(-((d - rr * 0.55) / 2.1) ** 2))
	save(np.stack([ R, A, np.tile(h, (1, 4)) ], -1), "strands.webp", 80)

class Scalp:   # the average man's scalp: many points on it, how each faces, and how far it is above the hairline
	def __init__ (self, K, normals, GM, MEAN, Ln):
		self.P, self.T, UV = MEAN["near_P"], GM["near_T"], GM["near_UV"]; self.N = normals(self.P, self.T); N2 = K.above.shape[0]
		at = lambda m, uv: m[np.clip(((1 - uv[..., 1]) * N2).astype(int), 0, N2 - 1), np.clip((uv[..., 0] * N2).astype(int), 0, N2 - 1)]
		A, B, C = (self.P[self.T[:, i]] for i in range(3)); area = np.linalg.norm(np.cross(B - A, C - A), axis=1); c = (A + B + C) / 3
		rng = np.random.default_rng(21); ok = (c[:, 0] < 1.9) & (c[:, 1] > -1.6); t = rng.choice(len(self.T), 26000, p=area * ok / (area * ok).sum()); a, b = np.sqrt(rng.uniform(size=len(t))), rng.uniform(size=len(t)); w = np.stack([ 1 - a, a * (1 - b), a * b ], 1)[..., None]
		self.q = (self.P[self.T[t]] * w).sum(1); self.n = unit((self.N[self.T[t]] * w).sum(1)); uv = (UV[t] * w).sum(1); self.ab, self.tm = at(K.above, uv), at(K.temple, uv)
		cnt = np.zeros(len(self.P)); ab, tm = np.zeros(len(self.P)), np.zeros(len(self.P))
		for i in range(3): np.add.at(ab, self.T[:, i], at(K.above, UV[:, i])); np.add.at(tm, self.T[:, i], at(K.temple, UV[:, i])); np.add.at(cnt, self.T[:, i], 1)
		self.vab, self.vtm = ab / np.maximum(cnt, 1), tm / np.maximum(cnt, 1); self.ey = K.ey
		self.first = np.zeros(len(self.P), int); self.first[Ln[1][::-1]] = np.arange(len(Ln[1]))[::-1]   # (a point of the head, in the finished mesh's order)
	def near (self, p, k = 1):   # the scalp's nearest point: where, facing, above
		out = np.empty(len(p), int)
		for i in range(0, len(p), 256): out[i:i + 256] = ((p[i:i + 256, None] - self.q[None]) ** 2).sum(-1).argmin(1)
		return out
	def bind (self, p):   # the two points of the head it rides on
		d = ((p[:, None] - self.P[None]) ** 2).sum(-1); return self.first[np.argsort(d, 1)[:, :2]]
	def roots (self, space, ok, rng, most = 4000):   # evenly strewn
		out = []; idx = rng.permutation(np.where(ok)[0]); have = np.zeros((0, 3))
		sp = space(self.q) if callable(space) else np.full(len(self.q), space); pts = []
		for i in idx:
			p = self.q[i]
			if pts and (np.linalg.norm(np.array(pts) - p, axis=1) < sp[i]).any(): continue
			pts.append(p); out.append(i)
			if len(out) >= most: break
		return np.array(out)
top_ = lambda q: S(2.95, 3.75, q[:, 1])

def cards (C, ids, flow, length, lift, width, seg, rng, hug = None, shade = None, under = 0.04):
	"""One lock from each root: it sets off along flow, rises by lift, and (hug) lies back down on the head as it goes."""
	n = len(ids); root = C.q[ids]; m = C.n[ids]; q = root.copy(); L = length(root); H = lift(root); Wd = width(root) * rng.uniform(0.85, 1.2, n); ab, tm = C.ab[ids], C.tm[ids]; tp = top_(root); jit = rng.normal(0, 0.09, (n, 3)); tile = rng.integers(0, TILES, n); sh = rng.uniform(0.82, 1.1, n); rows = []; d = unit(flow(root, m) + jit); s, mm = root, m; h0 = under + rng.uniform(0, 0.05, n)
	for i in range(seg + 1):
		t = i / seg; want = h0 * min(1, t * 4 + 0.25) + H * (np.sin(np.minimum(t, 1) * np.pi * 0.62) if hug is None else np.sin(np.pi * min(t * 0.9 + 0.02, 1)) ** 0.8)
		if i:
			q = q + d * (L / seg)[:, None]; j = C.near(q); s, mm = C.q[j], C.n[j]
		pos = s + mm * want[:, None] if i else root + m * (h0 * 0.25)[:, None]; hang = S(0.9, 0.2, s[:, 1])[:, None]; rows.append((pos, mm, d, t)); q = s
		d = unit(0.45 * d + 0.55 * unit(flow(s, mm) + jit)); d = unit(d - mm * (d * mm).sum(1, keepdims=True))
	out = dict(P=[], N=[], U=[], X=[], Y=[], T=[], R=root)
	for i, (pos, mm, d, t) in enumerate(rows):
		tan = unit(rows[min(i + 1, seg)][0] - rows[max(i - 1, 0)][0]); side = unit(np.cross(mm, tan))
		for e in (-1, 1):
			out["P"].append(pos + side * (e * Wd * (0.8 + 0.2 * min(1, t * 3)) * (1 - 0.25 * t))[:, None] - mm * (0.12 * Wd)[:, None]); out["N"].append(unit(mm + 0.5 * side * e + 0.15 * tan)); out["U"].append(np.stack([ (tile + 0.5 + 0.47 * e) / TILES, np.full(n, 1 - t * 0.985) ], 1))
			out["X"].append(np.concatenate([ tan, (sh * (0.62 + 0.38 * S(0, 0.6, t)))[:, None] ], 1)); out["Y"].append(np.stack([ ab, tm, tp, np.full(n, t) ], 1))
	k = 2 * (seg + 1); base = np.arange(n); idx = lambda r: r * n + base
	for i in range(seg): a, b, c, e = idx(2 * i), idx(2 * i + 1), idx(2 * i + 2), idx(2 * i + 3); out["T"] += [ np.stack([ a, b, c ], 1), np.stack([ b, e, c ], 1) ]
	bind = C.bind(root); return { "P": np.concatenate(out["P"]), "N": np.concatenate(out["N"]), "U": np.concatenate(out["U"]), "X": np.concatenate(out["X"]), "Y": np.concatenate(out["Y"]), "T": np.concatenate(out["T"]), "B": np.tile(bind, (k, 1)) }

def join (*g):
	out = { k: [] for k in g[0] }; b = 0
	for h in g:
		for k in h: out[k].append(h[k] + (b if k == "T" else 0))
		b += len(h["P"])
	return { k: np.concatenate(v) for k, v in out.items() }

CROWN = np.array([ -0.95, 4.35, 0.12 ])
def crop (C, far):   # scissor-cut: from the crown outward, the top pushed forward and up
	rng = np.random.default_rng(21); f = 1.75 if far else 1
	def flow (q, m):
		tp = top_(q)[:, None]; fr = (S(0.3, 1.5, q[:, 0]) * tp[:, 0])[:, None]; d = unit(q - CROWN) + tp * [ 0.6, 0, 0.18 ] + fr * [ 0.1, 0.35, 0.1 ] + (1 - tp) * [ -0.35, -0.5, 0 ]; return unit(d - m * (d * m).sum(1, keepdims=True))
	ids = C.roots(lambda q: (0.215 - 0.045 * S(1.5, 2.8, q[:, 1]) - 0.02 * S(0.6, 1.5, q[:, 0])) * f, C.ab > 0.03, rng)
	return cards(C, ids, flow, lambda q: 0.42 + 0.34 * top_(q) + 0.1 * S(0.8, 1.6, q[:, 0]), lambda q: 0.03 + (0.2 + 0.17 * S(0.4, 1.5, q[:, 0])) * top_(q), lambda q: (0.17 + 0.03 * top_(q)) * f, 2 if far else 4, rng)
def side (C, far):   # a parting on one side, the top combed across it
	rng = np.random.default_rng(22); f = 1.75 if far else 1; pz = -0.62
	def flow (q, m):
		tp = top_(q)[:, None]; over = S(pz - 0.06, pz + 0.06, q[:, 2])[:, None]; d = tp * (over * [ 0.42, 0.12, 1.0 ] + (1 - over) * [ -0.1, -0.5, -1.0 ]) + (1 - tp) * [ -0.45, -1.0, 0 ]; return unit(d - m * (d * m).sum(1, keepdims=True))
	ids = C.roots(lambda q: (0.21 - 0.045 * S(1.5, 2.8, q[:, 1])) * f, (C.ab > 0.03) & ~((np.abs(C.q[:, 2] - pz) < 0.05) & (C.q[:, 1] > 3.3) & (C.q[:, 0] > -0.7)), rng)
	return cards(C, ids, flow, lambda q: 0.42 + 0.62 * top_(q) * S(pz - 0.05, pz + 0.1, q[:, 2]), lambda q: 0.03 + (0.13 + 0.2 * S(0.2, 1.4, q[:, 0])) * top_(q) * S(pz - 0.05, pz + 0.5, q[:, 2]), lambda q: (0.17 + 0.03 * top_(q)) * f, 2 if far else 5, rng)
def back (C, far):   # longer, swept back off the brow, behind the ears and down to the collar
	rng = np.random.default_rng(23); f = 1.7 if far else 1
	def flow (q, m):
		tp = top_(q)[:, None]; lo = S(2.6, 1.0, q[:, 1])[:, None]; d = tp * [ -1.0, 0.05, 0 ] + (1 - tp) * ((1 - lo) * [ -0.9, -0.75, 0 ] + lo * [ -0.12, -1.0, 0 ]); return unit(d - m * (d * m).sum(1, keepdims=True))
	ids = C.roots(lambda q: (0.24 - 0.05 * S(1.5, 2.8, q[:, 1])) * f, (C.ab > 0.03) & ~((C.q[:, 0] > -0.05) & (C.q[:, 1] < 2.45)), rng); yy = lambda q: S(0.4, 3.0, q[:, 1])
	return cards(C, ids, flow, lambda q: 0.75 + 1.35 * yy(q) - 0.35 * S(0.5, 1.6, q[:, 0]), lambda q: 0.06 + 0.17 * top_(q) + 0.14 * S(0.3, -1.2, q[:, 0]) * S(3.4, 2.2, q[:, 1]) + 0.1 * S(0.8, 1.6, q[:, 0]), lambda q: 0.21 * f * np.ones(len(q)), 4 if far else 8, rng, hug=True)
TIE = np.array([ -1.72, 3.55, 0.0 ])
def ball (C, c, r, n, rng, f):   # a bun: locks wound over a ball
	g = (np.arange(n) + 0.5) / n; ph = np.arccos(1 - 1.8 * g); th = np.pi * (1 + 5 ** 0.5) * np.arange(n); ax = unit(np.array([ -0.85, 0.5, 0 ])); u = unit(np.cross(ax, [ 0, 0, 1 ])); w = np.cross(ax, u); out = dict(P=[], N=[], U=[], X=[], Y=[], T=[], B=[]); bind = C.bind(np.array([ TIE ]))[0]
	for i in range(n):
		m = ax * np.cos(ph[i]) + (u * np.cos(th[i]) + w * np.sin(th[i])) * np.sin(ph[i]); d = unit(np.cross(ax, m) + 0.25 * rng.normal(0, 1, 3)); s = np.cross(m, d); tile = rng.integers(0, 5); b = 4 * i; sh = rng.uniform(0.8, 1.1)
		for t in (0, 1):
			for e in (-1, 1):
				v = m + (t - 0.5) * 1.1 * f * d + e * 0.4 * f * s; v = v / np.linalg.norm(v); out["P"].append(c + v * r * [ 1, 1, 1 ]); out["N"].append(v); out["U"].append([ (tile + 0.5 + 0.47 * e) / TILES, 0.95 - 0.6 * t ]); out["X"].append([ *d, sh * 0.95 ]); out["Y"].append([ 1, 0, 1, 0 ]); out["B"].append(bind)
		out["T"] += [ [ b, b + 1, b + 2 ], [ b + 1, b + 3, b + 2 ] ]
	return { k: np.array(v) for k, v in out.items() }
def tied (C, far):   # pulled back tight and tied in a knot
	rng = np.random.default_rng(24); f = 1.7 if far else 1
	def flow (q, m): d = unit(TIE - q) + 0.25 * m; return unit(d - m * (d * m).sum(1, keepdims=True))
	ids = C.roots(lambda q: (0.24 - 0.05 * S(1.5, 2.8, q[:, 1])) * f, C.ab > 0.03, rng); L = lambda q: np.linalg.norm(q - TIE, axis=1)
	k = C.near(TIE[None])[0]   # (the knot sits on the head)
	return join(cards(C, ids, flow, lambda q: np.minimum(L(q) * 1.0, 1.7), lambda q: 0.02 + 0.03 * top_(q), lambda q: 0.2 * f * np.ones(len(q)), 3 if far else 6, rng, hug=True, under=0.03), ball(C, C.q[k] + 0.3 * C.n[k], 0.44, 26 if far else 90, rng, 1.6 if far else 1))

def curls (C, far, shells = 0):   # fur: the scalp in thin layers, each showing only the curls that reach it. How thick, on top and at the sides, is his own
	keep = C.T[C.vab[C.T].max(1) > -0.12]; Q, M, ab, tm, own = list(C.P), list(C.N), list(C.vab), list(C.vtm), [ (i, i) for i in range(len(C.P)) ]; mid = {}
	def half (a, b):
		k = (min(a, b), max(a, b))
		if k not in mid: n = unit(M[a] + M[b]); c = (Q[a] + Q[b]) / 2; dc = sum(-((c - Q[i]) @ M[i]) * M[i] for i in k) / 2; mid[k] = len(Q); Q.append(c + 0.7 * dc); M.append(n); ab.append((ab[a] + ab[b]) / 2); tm.append((tm[a] + tm[b]) / 2); own.append(k)
		return mid[k]
	P = C.P; big = np.linalg.norm(np.cross(P[keep[:, 1]] - P[keep[:, 0]], P[keep[:, 2]] - P[keep[:, 0]]), axis=1) > (9 if far else 0.12); F = []; split = { (min(a, b), max(a, b)) for t in keep[big] for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])) }
	for a, b, c in keep.tolist():
		h = [ half(i, j) if (min(i, j), max(i, j)) in split else None for i, j in ((a, b), (b, c), (c, a)) ]; n = sum(v is not None for v in h)
		if n == 3: F += [ [ a, h[0], h[2] ], [ h[0], b, h[1] ], [ h[2], h[1], c ], [ h[0], h[1], h[2] ] ]
		elif n == 0: F.append([ a, b, c ])
		else: ring = [ v for v in (a, h[0], b, h[1], c, h[2]) if v is not None ]; st = next(i for i, v in enumerate(ring) if v in h); ring = ring[st:] + ring[:st]; F += [ [ ring[0], ring[i], ring[i + 1] ] for i in range(1, len(ring) - 1) ]
	Q, M, ab, tm, own, F = (np.array(v) for v in (Q, M, ab, tm, own, F)); used = np.unique(F); ix = -np.ones(len(Q), int); ix[used] = np.arange(len(used)); Q, M, ab, tm, own, F = Q[used], M[used], ab[used], tm[used], own[used], ix[F]
	d = unit(Q - [ 0.0, 2.4, 0 ]); an = np.arccos(np.clip(d[:, 1], -1, 1)); az = np.arctan2(d[:, 2], d[:, 0]); uv = np.stack([ an * np.cos(az), an * np.sin(az) ], 1) * 0.95
	tp = S(2.7, 3.95, Q[:, 1] + 0.12 * S(0.5, -1.2, Q[:, 0])); fr = S(0.2, 1.4, Q[:, 0]) * S(2.9, 3.6, Q[:, 1]); shells = shells or (3 if far else 6); g = []
	for k in range(shells): f = (k + 0.75) / shells; g.append({ "P": Q, "N": M, "U": uv, "X": np.stack([ np.full(len(Q), f), fr, np.zeros(len(Q)), np.full(len(Q), 0.42 + 0.58 * f) ], 1), "Y": np.stack([ ab, tm, tp, np.full(len(Q), f) ], 1), "T": F, "B": C.first[own] })
	return join(*g)

ROW0, ROWX, ROWS = np.array([ -0.25, 2.7, 0.0 ]), unit(np.array([ 1.0, 0.7, 0 ])), 0.235   # the rows run round the head from the brow to the nape, as lines of longitude about this axis, so far apart
def rows (C, far):   # braids laid flat along the head: a few layers over the scalp (the game cuts the rows from them), and the ends hanging free at the nape
	sh = curls(C, far, 2 if far else 6); sh["U"] = np.full_like(sh["U"], 3.9)   # (marks the layers)
	ups = np.array([ -ROWX[1], ROWX[0], 0 ]); d = C.q - ROW0; th = np.arctan2(d[:, 2], d @ ups); o = dict(P=[], N=[], U=[], X=[], Y=[], T=[], B=[]); base = 0; k = 3 if far else 6; K = 2 if far else 4
	for i in range(-13, 14):   # the end of each row: the lowest of the scalp along it behind the ears
		a = (i + 0.5) * ROWS
		if abs(a) > np.pi: continue
		m = np.where((np.abs(np.arctan2(np.sin(th - a), np.cos(th - a))) < 0.06) & (C.ab > 0.05) & (C.q[:, 0] < -0.75) & (C.q[:, 1] < 2.6))[0]
		if not len(m): continue
		e = m[C.q[m, 1].argmin()]
		if C.q[e, 1] > 1.75 or abs(C.q[e, 2]) > 1.25: continue
		p, nn0 = C.q[e], C.n[e]; bd = C.bind(p[None])[0]; u = np.linspace(0, 1, k + 1); pos = p + 0.06 * nn0 + np.stack([ -0.22 * np.sin(u * 1.6), -1.45 * u, 0.12 * u * np.sign(p[2]) ], 1); tan = unit(np.gradient(pos, axis=0)); nr = unit(nn0 + np.array([ -0.6, 0.1, 0 ])) * np.ones((k + 1, 1)); sd = unit(np.cross(nr, tan)); nr = unit(np.cross(tan, sd)); r = 0.125 * (1 - 0.35 * u); angs = np.linspace(-np.pi, np.pi, 2 * K + 1)
		for l in range(k + 1):
			for g in angs: n = nr[l] * np.cos(g) + sd[l] * np.sin(g); o["P"].append(pos[l] + r[l] * n); o["N"].append(n); o["U"].append([ abs((g / np.pi * 2 + 1) % 2 - 1) * 2 - 1, u[l] * 1.45 ]); o["X"].append([ *tan[l], 0.95 ]); o["Y"].append([ 1.0, 0, 1, max(0.02, u[l]) ]); o["B"].append(bd)
			if l:
				w = 2 * K + 1
				for v in range(2 * K): x, y = base + (l - 1) * w + v, base + l * w + v; o["T"] += [ [ x, x + 1, y ], [ x + 1, y + 1, y ] ]
		base += (k + 1) * (2 * K + 1)
	return join(sh, { k: np.array(v) for k, v in o.items() })

STYLES = { "crop": crop, "side": side, "back": back, "tied": tied, "curls": curls, "rows": rows }
def main (K, Pack, save, normals, GM, MEAN, Ln):
	strands(save); C = Scalp(K, normals, GM, MEAN, Ln)
	for name, fn in STYLES.items():
		k = Pack(); k.head = { "name": name, "kind": "shell" if name == "curls" else "rows" if name == "rows" else "card" }
		for lod in ("near", "far"):
			H = fn(C, lod == "far"); print(name, lod, len(H["P"]), "points", len(H["T"]), "triangles"); s = 4000 if name == "rows" else 8000
			k.head[lod] = { "pos": k.put(H["P"] * 6000, "i16"), "nor": k.put(H["N"] * 127, "i8"), "uv": k.put(H["U"] * s, "i16"), "x": k.put(H["X"] * 127, "i8"), "y": k.put(H["Y"] * [ 80, 127, 127, 127 ], "i8"), "bind": k.put(H["B"], "u16"), "idx": k.put(H["T"], "u16"), "uvk": s }
		k.write(f"hair-{name}.bin.gz")
