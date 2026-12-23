# Step 2 of 2 (plain Python with numpy and Pillow): the pictures, and everything packed for the game. Reads what make.py wrote. All the
# men share one mesh layout and one picture layout, so a brow, a beard or a hairline painted once fits every one of them:
#   assets/heads/skin.webp    each man's own light, dark and red in a square of his own; half grey is his plain skin tone (the game gives the tone)
#   assets/heads/form.webp    his fine form as a normal map, the same way
#   assets/heads/mask.webp    red how much it shines, green how much sky it sees
#   assets/heads/hairs.webp   two shapes of brow (red, green), and the single hairs of beards and shaved scalps (blue)
#   assets/heads/where.webp   four squares that say where hair can grow: above the hairline, the temples; the jaw, the moustache, the chin, a strap
#   assets/heads/strands.webp locks of hair for the cards (green: is there hair here; red: light and dark), and the curls (blue)
#   assets/heads/heads.bin.gz the mesh, each man's own points and how each face moves them; hair-*.bin.gz the styles of hair (hair.py)
#   python3 tools/heads/paint.py <what make.py wrote> [hair]    (hair: only the hair again)
import gzip, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from men import MEN
SRC = sys.argv[1]; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")); DST = os.path.join(ROOT, "assets", "heads"); os.makedirs(DST, exist_ok=True)
NAMES = [ m for m in MEN if m != "plain" ]; COLS = 5; CELL = { "skin": 512, "form": 768, "mask": 512 }
N2, N = 2048, 1024
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
G = lambda d, w: np.exp(-(d / w) ** 2)
def blur (a, r):   # three box blurs, about a gaussian
	a = a.astype(np.float32); r = int(r)
	for _ in range(3):
		for ax in (0, 1):
			pad = [ (0, 0) ] * a.ndim; pad[ax] = (r + 1, r); c = np.cumsum(np.pad(a, pad, "edge"), ax, dtype=np.float64); n = a.shape[ax]; k = 2 * r + 1
			a = ((np.take(c, range(k, n + k), ax) - np.take(c, range(0, n), ax)) / k).astype(np.float32)
	return a
def shrink (a, n):   # to n across, area by area
	im = [ np.asarray(Image.fromarray(a[..., i].astype(np.float32), "F").resize((n, n), Image.BOX)) for i in range(a.shape[-1]) ]; return np.stack(im, -1)
def save (a, name, q): Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(DST, name), quality=q or 80, method=6, lossless=not q)   # (0: exact)
def grain (rng, r):   # noise with a grain of about r texels, -1..1
	a = rng.standard_normal((N2, N2)).astype(np.float32); a = blur(a, r) if r else a; return np.clip(a / (a.std() * 2.2), -1, 1)
lin = lambda c: np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4); srgb = lambda c: np.where(c < 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)

# His own skin: how much of the picture's unevenness is kept, how warm his cheeks and nose are, his lips, his freckles.
OWN = {
	"a": dict(even=0.85, lip=[ 0.97, 0.66, 0.66 ], spots=60), "b": dict(even=0.62, lip=[ 0.86, 0.70, 0.72 ], spots=14), "c": dict(even=0.9, lip=[ 0.97, 0.7, 0.68 ], spots=130), "d": dict(even=0.95, lip=[ 0.93, 0.68, 0.66 ], spots=90), "e": dict(even=0.8, lip=[ 0.93, 0.62, 0.62 ], spots=40),
	"f": dict(even=0.75, lip=[ 0.88, 0.66, 0.68 ], spots=24), "g": dict(even=0.75, lip=[ 0.97, 0.68, 0.66 ], spots=16), "h": dict(even=0.9, lip=[ 0.9, 0.66, 0.64 ], spots=40), "j": dict(even=0.62, lip=[ 0.84, 0.69, 0.71 ], spots=10), "k": dict(even=0.7, lip=[ 0.84, 0.7, 0.72 ], spots=26),
}
DARK = "bjk"
MW, MH, MY0, MY1 = 4096, 1773, -0.6, 4.6   # hairs are drawn on a drum round his head: across, the way round; down, the height
def drum (p): return (np.arctan2(p[..., 2], p[..., 0] + 0.2) / (2 * np.pi) + 0.5) * MW, (MY1 - p[..., 1]) / (MY1 - MY0) * MH
def undrum (img, p):
	a = np.asarray(img, np.float32) / 255; x, y = drum(p); x = np.clip(x - 0.5, 0, MW - 1.01); y = np.clip(y - 0.5, 0, MH - 1.01); i, j = x.astype(int), y.astype(int); u, v = x - i, y - j
	return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


class Common: pass
def common ():   # what is the same for all: where the lips are, where hair grows, and the hairs themselves, all worked out on the average man
	D = np.load(os.path.join(SRC, "mean.npz")); C = Common(); rng = np.random.default_rng(5); p = D["pos"]; on = D["on"]; my, ey = float(D["my"]), float(D["ey"]); eye = D["eye"]; ez = float((eye[0][2] - eye[1][2]) / 2); x, y, z = p[..., 0], p[..., 1], p[..., 2]; az = np.abs(z)
	lm = D["lipmap"].astype(np.float32); face = on & (x > 0.7) & (y > my) & (y < ey + 0.9)
	red = (lm[..., 0] - lm[..., 1]) / (lm[..., 0] + 1e-3); ref = np.median(red[face]); lips = S(0.1, 0.2, red - ref) * S(0.3, 0.22, np.abs(y - my)) * S(0.72, 0.6, az) * (x > 1.2); C.lips = lips = blur(lips, 2)
	C.p, C.on, C.my, C.ey, C.ez = p, on, my, ey, ez; C.scalpdark = blur(S(0.3, 0.2, D["scalpmap"].astype(np.float32).mean(-1)) * on, 16)
	# how far above his hairline each place is: a line by the way round his head (the brow, a sideburn, over the ear, down to the nape), and none on the ear
	line = [ [ 0, 0.3, 0.55, 0.72, 0.95, 1.08, 1.3, 1.42, 1.85, 2.05, 2.3, 3.15 ], [ 1.22, 1.25, 1.2, 0.95, 0.5, -0.3, -0.4, 0.1, 0.1, -0.7, -1.0, -1.2 ] ]
	an = np.arctan2(az, x + 0.2); g = np.linspace(0, np.pi, 200); lineAt = np.interp(an, g, np.convolve(np.pad(np.interp(g, *line), 6, "edge"), np.ones(13) / 13, "valid")) + ey
	q = on & (y > ey - 1.2) & (y < ey + 0.8) & (np.abs(x) < 0.9); tips = q & (az > np.quantile(az[q], 0.985)); ex, eyy = float(x[tips].mean()), float(y[tips].mean())
	notear = 1 - S(1.12, 0.94, np.hypot((x - ex - 0.14) / 0.44, (y - eyy + 0.12) / 0.62)) * S(0.9, 1.1, az)
	above = (y - lineAt) * np.where(an < 0.75, 1, 0.8); C.above = np.where(on, above * notear - 0.5 * (1 - notear), -0.5); C.temple = G(an - 0.72, 0.24) * S(ey + 0.3, ey + 0.8, y) * on
	# the beard's four parts
	a = an; front = S(0.6, 1.0, x); soft = 0.16
	top = my + 0.12 + 1.08 * S(0.5, 1.35, a) ** 1.4; under = S(-0.55, -0.1, y + 0.12 * S(1.2, 0.4, x))
	jaw = S(top + soft, top - soft, y) * under * S(1.33, 1.17, a + 0.25 * S(1.2, 0.5, y)); lipgap = 1 - S(1.18, 0.86, np.sqrt((az / 0.5) ** 2 + ((y - my + 0.02) / 0.2) ** 2)) * (x > 0.8)
	C.jaw = jaw * lipgap * (1 - lips) * on
	C.tash = front * S(my + 0.05, my + 0.13, y) * S(my + 0.5, my + 0.3, y + 0.16 * az) * S(0.8, 0.52, az) * (1 - 0.3 * G(az, 0.045)) * (1 - lips) * on
	C.chin = np.maximum.reduce([ front * S(0.78, 0.6, az) * S(0.46, 0.55, az) * S(my + 0.3, my + 0.05, y), front * S(0.74, 0.52, az) * S(my - 0.3, my - 0.42, y) * S(-0.2, 0.05, y), 0.8 * front * S(0.26, 0.14, az) * S(my - 0.12, my - 0.2, y) * S(my - 0.6, my - 0.4, y) ]) * lipgap * (1 - lips) * on
	edge = my - 0.5 + 0.95 * S(0.5, 1.3, a) ** 1.3; C.strap = S(edge + 0.2, edge, y) * S(-0.5, -0.12, y) * S(1.33, 1.17, a + 0.25 * S(1.2, 0.5, y)) * on
	# ---- the hairs, one by one on the drum
	px = MW / 12.6; fx = 1.9; C.brow = []   # (his brow stands about 1.9 from the drum's middle)
	for h, arch, thick, dark, tilt, n in ((0.4, 0.075, 0.095, 0.9, -0.03, 700), (0.37, 0.03, 0.125, 1.0, 0.03, 1000)):   # a fine arched one, and a full straight one
		im = Image.new("L", (MW, MH), 0); db = ImageDraw.Draw(im)
		for sgn in (-1, 1):
			wob = rng.uniform(-0.02, 0.02)
			for k in range(n):
				t = rng.uniform(0, 1); zc = ez - 0.36 + 0.98 * t; yc = ey + h + wob + arch * np.sin(np.pi * min(1, t * 0.95 + 0.12)) + tilt * (0.5 - t) - 0.13 * S(0.62, 1, t)
				wd = thick * (0.62 + 0.5 * S(0, 0.25, t)) * (1 - 0.72 * S(0.5, 1, t)); o = np.clip(rng.normal(0, 0.45), -1, 1); yy = yc + o * wd; a_ = sgn * np.arctan2(zc, fx); qx = (a_ / (2 * np.pi) + 0.5) * MW; qy = (MY1 - yy) / (MY1 - MY0) * MH
				ang = np.interp(t, [ 0, 0.18, 0.5, 1 ], [ 1.25, 0.75, 0.3, -0.25 ]) - 0.45 * o * S(0.1, 0.4, t) + rng.normal(0, 0.12); ln = rng.uniform(0.1, 0.17) * px * (1 - 0.3 * t)
				db.line([ (qx, qy), (qx + sgn * np.cos(ang) * ln, qy - np.sin(ang) * ln) ], fill=int(255 * dark * rng.uniform(0.6, 1) * (0.35 + 0.65 * float(S(0, 0.25, t)))), width=int(rng.choice([ 2, 2, 3 ])))
		b = undrum(im, p) * (x > 0.7); C.brow.append(np.clip(b + 0.3 * blur(b, 5), 0, 1))
	im = Image.new("L", (MW, MH), 0); dd = ImageDraw.Draw(im); nb = 34000; ax = rng.uniform(0.2, 0.8, nb) * MW; ay = rng.uniform(0.5, 1, nb) * MH
	for i in range(nb):   # the beard's: down and a little back
		ln = rng.uniform(5, 15); s = np.sign(ax[i] - MW / 2); an_ = 1.35 + rng.normal(0, 0.35); dd.line([ (ax[i], ay[i]), (ax[i] + s * np.cos(an_) * ln, ay[i] + np.sin(an_) * ln) ], fill=int(rng.uniform(110, 255)), width=int(rng.choice([ 1, 2, 2, 3 ])))
	bs = undrum(im, p); im = Image.new("L", (MW, MH), 0); ds = ImageDraw.Draw(im)
	for i in range(46000):   # the roots of the hair on his head: short, lying back and down
		a_, b = rng.uniform(0, MW), rng.uniform(0, 0.75) * MH; ln = rng.uniform(4, 11); s = np.sign(a_ - MW / 2); an_ = rng.normal(0.9, 0.35); ds.line([ (a_, b), (a_ + s * np.cos(an_) * ln, b + np.sin(an_) * ln) ], fill=int(rng.uniform(110, 255)), width=int(rng.choice([ 1, 2, 2 ])))
	w = S(-0.45, -0.1, C.above); C.hairs = bs * (1 - w) + undrum(im, p) * w
	return C

def paint (man, K):   # his own three pictures
	D = np.load(os.path.join(SRC, man + ".npz")); O = OWN[man]; rng = np.random.default_rng(ord(man)); dark = man in DARK; aged = MEN[man].get("lines", 0)
	p = D["pos"]; on = D["on"]; my, ey = float(D["my"]), float(D["ey"]); eye = D["eye"]; ez = float((eye[0][2] - eye[1][2]) / 2); x, y, z = p[..., 0], p[..., 1], p[..., 2]; az = np.abs(z); lips = K.lips
	skin = D["skin"].astype(np.float32); face = on & (x > 0.7) & (y > my) & (y < ey + 0.9)
	c = lin(np.clip(skin, 0, 1)); tone = np.array([ np.median(c[..., i][face & (lips < 0.05)]) for i in range(3) ]); r = c / tone; r = 1 + (np.clip(r, 0.12, 2.2) - 1) * O["even"]
	scalp = S(-0.05, 0.16, K.above)[..., None]; r = r * (1 - scalp) + 0.93 * scalp   # (the picture's own shaved scalp taken off: ours is grown in the game)
	if dark: old = S(0.02, 0.3, K.scalpdark)[..., None]; r = r * (1 - old) + 0.95 * old   # (and the grey that picture has round its hairline)
	low = blur(r, 60); r = r / np.clip(low, 0.3, 3) * (1 + (low - 1) * 0.7)
	warm = 0.55 * G(az - 0.95, 0.42) * G(y - my - 0.75, 0.42) * S(0.9, 1.5, x) + 0.6 * G(az, 0.3) * G(y - my - 0.62, 0.25) + 0.5 * S(1.35, 1.5, az) * G(y - 2.0, 0.7) * S(0.5, 0.2, x) + 0.25 * G(az, 0.5) * G(y - 0.35, 0.3)
	r *= 1 + warm[..., None] * (np.array([ 0.06, -0.03, -0.05 ]) if dark else np.array([ 0.05, -0.10, -0.10 ]))
	r *= 1 - (0.05 if dark else 0.07) * (S(0.0, 0.35, az) * G(y - my - 0.1, 0.75) * S(1.6, 0.9, az) * S(0.4, 1.0, x) * S(my + 0.45, my, y))[..., None] * [ 1.1, 0.9, 0.7 ]   # a shade where he shaves
	lipc = np.array(O["lip"]); low_lip = S(my + 0.02, my - 0.05, y)
	r = r * (1 - lips[..., None]) + lips[..., None] * lipc * (0.9 + 0.12 * low_lip[..., None]) * (0.6 + 0.4 * r / np.clip(blur(r, 12), 0.2, 3))
	pores, patch, fine = grain(rng, 1), grain(rng, 9), grain(rng, 0); big = grain(rng, 40)
	r *= (1 + 0.035 * patch + 0.03 * pores * S(0.2, 0.8, x))[..., None]; r *= 1 + 0.03 * big[..., None] * [ 0.4, 1, 1 ]
	spots = np.zeros((N2, N2), np.float32)   # freckles and moles of his own
	for _ in range(O["spots"]):
		i, j = rng.integers(450, 1600), rng.integers(500, 1450)
		if on[j, i] and x[j, i] > 0.8: spots[j, i] = rng.uniform(0.3, 1) * 260
	r *= 1 - 0.16 * np.clip(blur(spots, 1), 0, 1.4)[..., None] * [ 0.7, 1, 1.1 ]
	G_ = GM
	# the lids' edges and their corners: the lashes' roots, and the wet red of the inner corner
	Q, E = D["near_P"], G_["edge"]; dl = np.full((N2, N2), 9.0, np.float32); upl = np.zeros((N2, N2), np.float32)
	for e in eye:
		b = np.where(on & (np.linalg.norm(p - e, axis=-1) < 0.75)); q = p[b]; R = E[np.linalg.norm(Q[E[:, 0]] - e, axis=1) < 0.6]; best = np.full(len(q), 9.0); up = np.zeros(len(q))
		for i, j in R:
			A, B = Q[i], Q[j]; t = np.clip(((q - A) @ (B - A)) / ((B - A) @ (B - A) + 1e-9), 0, 1); d = np.linalg.norm(q - A - t[:, None] * (B - A), axis=1); m = d < best; best[m] = d[m]; up[m] = S(-0.02, 0.05, (A[1] + B[1]) / 2 - e[1] + 0.02)
		dl[b] = best; upl[b] = up
	liner = np.clip(G(dl, 0.03) * (0.35 + 0.6 * upl), 0, 1); r *= 1 - liner[..., None] * [ 0.72, 0.8, 0.82 ]
	r *= 1 - 0.16 * (G(dl, 0.16) * (dl < 5))[..., None] * [ 0.7, 1, 0.95 ]
	r *= 1 - (0.06 + 0.10 * aged) * (G(dl - 0.2, 0.14) * (dl < 5) * (1 - upl))[..., None] * [ 0.8, 1, 0.9 ]   # under the eye
	ao = np.clip(D["ao"], 0, 1); ao = np.where(on, ao, 1); ao = np.clip(0.12 + 0.88 * ao, 0, 1)
	oil = 0.42 + 0.22 * G(az, 0.45) * S(ey - 0.3, ey + 0.4, y) + 0.3 * G(az, 0.28) * G(y - my - 0.7, 0.45) + 0.12 * G(az - 0.85, 0.3) * G(y - ey + 0.6, 0.3) + 0.35 * lips * low_lip + 0.1 * lips - 0.22 * S(0.6, 0.0, x)
	shine = np.clip(oil * (1 + 0.32 * pores + 0.18 * patch), 0.05, 1)
	nm = D["normal"] * 2 - 1; nm = np.where(on[..., None], nm, [ 0, 0, 1 ])
	ht = (0.42 * pores + 0.25 * fine) * S(-0.3, 0.6, x) * (1 - lips) * (1 - 0.6 * S(ey, ey + 0.6, y)) + 0.5 * lips * np.sin(p[..., 2] * 95 + 3 * patch) * 0.6
	gy, gx = np.gradient(ht); nm[..., 0] -= gx * 0.19; nm[..., 1] += gy * 0.19; nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
	skinp = spread(r.astype(np.float32), on); maskp = spread(np.stack([ shine, ao, np.zeros_like(ao) ], -1).astype(np.float32), on); np_ = spread(nm.astype(np.float32), on)
	# the inside of the mouth: a small picture of its own in the corner
	W0, W1, H0, H1 = 1520, 2030, 1806, 2036; u = (np.arange(W1 - W0) + 0.5) / (W1 - W0) * 2 - 1; v = (np.arange(H1 - H0) + 0.5) / (H1 - H0); u, v = np.meshgrid(u, v)
	gum = 0.16 + 0.06 * u * u; bite = 0.47 - 0.05 * u * u; tw = np.array([ 0.0, 0.17, 0.32, 0.46, 0.6, 0.73, 0.85, 0.96 ]); au = np.abs(u); ti = np.clip(np.searchsorted(tw, au) - 1, 0, 6); tc = (tw[ti] + tw[ti + 1]) / 2; thw = (tw[ti + 1] - tw[ti]) / 2; te = (au - tc) / thw
	tooth = S(bite, bite - 0.035, v + 0.03 * te ** 4 + 0.012 * (ti == 1)) * S(gum - 0.02, gum + 0.03, v + 0.05 * te * te); col = np.stack([ 0.80, 0.76, 0.66 ] * np.ones(u.shape + (1,)), -1).squeeze() if False else np.ones(u.shape + (3,)) * [ 0.8, 0.755, 0.665 ]
	col = col * (1 - 0.42 * np.abs(te) ** 6)[..., None] * (1 - 0.55 * au ** 1.6)[..., None] * (0.72 + 0.28 * S(gum, gum + 0.18, v))[..., None]
	dark_ = np.ones_like(col) * [ 0.05, 0.012, 0.012 ]; tong = S(0.72, 0.92, v) * (1 - au ** 2); dark_ = dark_ + tong[..., None] * [ 0.2, 0.055, 0.055 ]; gums = S(gum + 0.03, gum - 0.05, v)[..., None]; dark_ = dark_ * (1 - gums) + gums * [ 0.3, 0.08, 0.08 ]
	m = col * tooth[..., None] + dark_ * (1 - tooth[..., None]); skinp[H0:H1, W0:W1] = m; maskp[H0:H1, W0:W1] = np.stack([ 0.25 + 0.6 * tooth, np.ones_like(u), np.zeros_like(u) ], -1); np_[H0:H1, W0:W1] = [ 0, 0, 1 ]
	skinp[H0:H1, 1440:1500] = 0.02; maskp[H0:H1, 1440:1500] = [ 0, 1, 1 ]; np_[H0:H1, 1440:1500] = [ 0, 0, 1 ]   # the lashes
	return { "skin": srgb(shrink(skinp, CELL["skin"]) * 0.5), "form": shrink(np_, CELL["form"]) * 0.5 + 0.5, "mask": shrink(maskp, CELL["mask"]) }

def spread (a, on):   # fill past the edges, so no seam shows from far off
	w = on.astype(np.float32); a = a * w[..., None]
	for rad in (2, 4, 8, 16, 32, 64): b = blur(a, rad); bw = blur(w, rad); m = (w < 0.5) & (bw > 1e-3); a[m] = (b[m] / bw[m][:, None]); w = np.where(m, 1, w)
	a[w < 0.5] = a[on].mean(0); return a

def normals (P, T, W = None):   # smooth normals; W: points that are one place count as one
	n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
	for i in range(3): np.add.at(n, T[:, i], f)
	if W is not None: m = np.zeros_like(P); np.add.at(m, W, n); n = m[W]
	return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def ballpatch (c, r, nu, nv):   # the front of an eyeball
	P, T = [], []
	for i in range(nv + 1):
		for j in range(nu + 1): a = (j / nu - 0.5) * 2.5; b = (i / nv - 0.5) * 2.0; P.append([ np.cos(a) * np.cos(b), np.sin(b), np.sin(a) * np.cos(b) ])
	for i in range(nv):
		for j in range(nu): a = i * (nu + 1) + j; T += [ [ a, a + nu + 1, a + 1 ], [ a + 1, a + nu + 1, a + nu + 2 ] ]
	return c + r * np.array(P), np.array(T), np.array(P)
MOVES = [ "joy", "effort", "pain", "blink" ]
def layout (lod, D0):   # one mesh: the skin split at the picture's seams, the eyeballs, the inside of the mouth and the lashes. What each point is; where it stands comes from the man
	T0, U0 = GM[lod + "_T"], GM[lod + "_UV"]; key = {}; U, W, T = [], [], []
	for t, u in zip(T0, U0):
		q = []
		for v, c in zip(t, u):
			k = (int(v), round(float(c[0]), 4), round(float(c[1]), 4))
			if k not in key: key[k] = len(U); U.append(c); W.append(int(v))
			q.append(key[k])
		T.append(q)
	return np.array(U, float), np.array(W), np.array(T)
def build (D, lod, L):   # his points, how they face, and how each face he pulls moves them, in the layout's order; and (the same for all) the rest of the mesh
	U, W, T = L; P0 = D[lod + "_P"]; P = P0[W]; near = lod == "near"; my = float(D["my"]); Nn = normals(P, T, W); Mv = []
	if near:
		for f in MOVES: d = D["near_" + f][W]; Mv.append((d, normals(P + d, T, W) - Nn))
	x, y = P[:, 0], P[:, 1]; aux = np.stack([ np.zeros(len(P)), S(0.6, -1.0, y + 0.55 * S(0.7, 1.5, x)), np.zeros(len(P)), np.zeros(len(P)) ], 1)   # what it is, how much of it goes with the neck, nothing, which eye
	def add (p, t, u, n, a, mv = None):
		nonlocal P, U, T, Nn, aux; b = len(P); P = np.vstack([ P, p ]); U = np.vstack([ U, u ]); T = np.vstack([ T, np.array(t) + b ]); Nn = np.vstack([ Nn, n ]); aux = np.vstack([ aux, np.tile(a, (len(p), 1)) ])
		for i in range(len(Mv)): z = (np.zeros_like(p), np.zeros_like(p)) if mv is None else (mv[i], np.zeros_like(p)); Mv[i] = (np.vstack([ Mv[i][0], z[0] ]), np.vstack([ Mv[i][1], z[1] ]))
	for k, e in enumerate(D["eye"]):
		p, t, n = ballpatch(e, float(D["eyeR"]) * 0.975, *((12, 9) if near else (4, 3))); add(p, t, np.full((len(p), 2), 0.72), n, [ 1, 0, 0, k ])
	if near:
		e = GM["edge"]; M0 = MEAN["near_P"]; E0 = M0[e[:, 0]]; m = (np.abs(E0[:, 1] - MEAN["my"]) < 0.35) & (E0[:, 0] > 1.0); E = P0[e[:, 0]]; lx = float(E[m, 0].max()); half = float(np.abs(E[m, 2]).max()) - 0.05; p, t, u = [], [], []
		for i in range(5):
			for j in range(11): a = j / 5 - 1; b = i / 4; p.append([ lx - 0.22 - 0.34 * a * a, my + 0.3 - 0.55 * b, a * half ]); u.append([ (1524 + (a + 1) / 2 * 502) / N2, 1 - (1810 + b * 144) / N2 ])
		for i in range(4):
			for j in range(10): a = i * 11 + j; t += [ [ a, a + 1, a + 11 ], [ a + 1, a + 12, a + 11 ] ]
		add(np.array(p), t, np.array(u), np.tile([ 1.0, 0, 0 ], (len(p), 1)), [ 2, 0, 0, 0 ])
		for c in MEAN["eye"]:   # the upper lashes: a fine dark fringe standing off the lid's edge
			R = [ (int(a), int(b)) for a, b in e if np.linalg.norm(M0[a] - c) < 0.6 ]; vs = sorted({ v for ab in R for v in ab }, key=lambda v: M0[v][2]); q = M0[vs]; mid = np.interp(q[:, 2], [ q[0, 2], q[-1, 2] ], [ q[0, 1], q[-1, 1] ]); vs = [ v for v, a, b in zip(vs, q[:, 1], mid) if a >= b - 0.01 ]; q = P0[vs]
			s = np.linspace(-1, 1, len(vs)); sg = np.sign(c[2]); ln = 0.05 + 0.045 * S(-1, 1, s * sg) - 0.03 * np.abs(s) ** 4; out = np.stack([ np.full(len(vs), 0.8), np.full(len(vs), 0.35), 0.5 * s ], 1); out /= np.linalg.norm(out, axis=1, keepdims=True)
			p = np.vstack([ q + [ 0.004, -0.004, 0 ], q + out * ln[:, None] ]); n = len(vs); t = [ x for i in range(n - 1) for x in ([ i, i + n, i + 1 ], [ i + 1, i + n, i + n + 1 ]) ]; mv = [ np.vstack([ D["near_" + f][vs] ] * 2) for f in MOVES ]
			add(p, t + [ a[::-1] for a in t ], np.full((2 * n, 2), [ 1470 / N2, 1 - 1900 / N2 ]), np.tile([ 0.7, 0.7, 0 ], (2 * n, 1)), [ 3, 0, 0, 0 ], mv)
	return P, Nn, U, aux, T, Mv

class Pack:   # a small header in JSON, then numbers; squeezed
	def __init__ (self): self.blob = bytearray(); self.head = {}
	def put (self, a, ty):
		a = np.asarray(a); q = { "i16": np.int16, "i8": np.int8, "u16": np.uint16, "u8": np.uint8 }[ty]; m = np.iinfo(q)
		while len(self.blob) % 4: self.blob.append(0)
		at = len(self.blob); self.blob.extend(np.clip(np.round(a), m.min, m.max).astype(q).tobytes()); return [ at, int(a.size), ty ]
	def write (self, name):
		j = json.dumps(self.head, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
		open(os.path.join(DST, name), "wb").write(gzip.compress(b"FFH2" + struct.pack("<I", len(j)) + j + bytes(self.blob), 9, mtime=0))

def main ():
	global GM, MEAN
	GM = dict(np.load(os.path.join(SRC, "mesh.npz"))); MEAN = { k: v for k, v in np.load(os.path.join(SRC, "mean.npz")).items() if k not in ("lipmap", "scalpmap") }; Ln = layout("near", MEAN); K = common()
	import hair
	if "hair" not in sys.argv[2:]:
		k = Pack(); k.head = { "moves": MOVES, "men": [] }; men = {}
		for lod in ("near", "far"):
			L = Ln if lod == "near" else layout("far", MEAN); all_ = [ build(np.load(os.path.join(SRC, m + ".npz")), lod, L) for m in NAMES ] + [ build(MEAN, lod, L) ]; P, n, U, aux, T, _ = all_[-1]
			k.head[lod] = { "pos": k.put(P * 6000, "i16"), "nor": k.put(n * 127, "i8"), "uv": k.put(np.clip(U, 0, 1) * 65535, "u16"), "aux": k.put(aux * [ 1, 255, 255, 1 ], "u8"), "idx": k.put(T, "u16") }; men[lod] = all_; print(lod, len(P), "points", len(T), "triangles")
		for i, m in enumerate(NAMES):
			D = np.load(os.path.join(SRC, m + ".npz")); e = { "name": m, "eye": np.round(D["eye"], 4).tolist() }
			for lod in ("near", "far"): e[lod] = { "pos": k.put((men[lod][i][0] - men[lod][-1][0]) * 6000, "i16"), "nor": k.put(men[lod][i][1] * 127, "i8") }
			e["mpos"] = [ k.put(d * 30000, "i16") for d, _ in men["near"][i][5] ]; e["mnor"] = [ k.put(d * 63, "i8") for _, d in men["near"][i][5] ]; k.head["men"].append(e)
		k.write("heads.bin.gz")
		pics = {}
		for i, m in enumerate(NAMES if "mesh" not in sys.argv[2:] else []):
			for q, a in paint(m, K).items():
				n = CELL[q]; A = pics.setdefault(q, np.zeros((n * -(-len(NAMES) // COLS), n * COLS, 3), np.float32)); A[i // COLS * n:(i // COLS + 1) * n, i % COLS * n:(i % COLS + 1) * n] = a
			print(m, "painted", flush=True)
		if pics: save(pics["skin"], "skin.webp", 92); save(pics["form"], "form.webp", 92); save(pics["mask"], "mask.webp", 80)
		save(shrink(np.stack([ *K.brow, K.hairs ], -1), 1024), "hairs.webp", 82)
		w = lambda a: shrink(blur(a, 2)[..., None], 512)[..., 0]; Z = np.zeros((512, 512)); q1 = np.stack([ w((np.clip(K.above, -0.5, 1.5) + 0.5) / 2), w(K.temple), Z ], -1); q2 = np.stack([ w(K.jaw), w(K.tash), w(K.chin) ], -1); q3 = np.stack([ w(K.strap), w(K.lips), Z ], -1)
		save(np.concatenate([ q1, q2, q3 ], 1), "where.webp", 0)
	hair.main(K, Pack, save, normals, GM, MEAN, Ln)
	tot = 0
	for f in sorted(os.listdir(DST)): b = os.path.getsize(os.path.join(DST, f)); tot += b; print(f"{f}: {b}")
	print("all:", tot)
main()
