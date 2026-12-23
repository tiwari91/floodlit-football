# The ten invented men. Nobody real was used as a model: each is a mix of MakeHuman's own shape sliders (CC0), picked by eye.
# race, build and age: MakeHuman's macro sliders (age 0.5 is 25 years old). shape: its detail sliders, "group/name": amount;
# a name starting "lr-" is set on both sides, "l-" or "r-" on one (nobody's face is the same both sides).
MEN = {
	"plain": { "race": { "caucasian": 0.34, "asian": 0.33, "african": 0.33 }, "age": 0.48, "muscle": 0.7, "weight": 0.42, "shape": {} },   # nobody: only settles the mesh's layout
	"a": {   # long lean face, straight high nose with a slight bump, deep-set eyes, firm chin
		"race": { "caucasian": 0.9, "asian": 0.04, "african": 0.06 }, "age": 0.47, "muscle": 0.72, "weight": 0.36,
		"shape": {
			"head/head-oval": 0.35, "head/head-rectangular": 0.12, "head/head-fat-decr": 0.2, "head/head-age-decr": 0.15, "forehead/forehead-scale-vert-decr": 0.25, "head/head-back-scale-depth-incr": 0.15,
			"forehead/forehead-trans-backward": 0.2, "forehead/forehead-temple-decr": 0.15, "eyebrows/eyebrows-trans-down": 0.3, "eyebrows/eyebrows-trans-forward": 0.35, "eyebrows/eyebrows-angle-down": 0.15,
			"lr-eyes/eye-scale-incr": 0.12, "lr-eyes/eye-height2-incr": 0.75, "lr-eyes/eye-height1-incr": 0.5, "lr-eyes/eye-height3-incr": 0.5, "lr-eyes/eye-eyefold-down": 0.15, "lr-eyes/eye-bag-decr": 0.3, "l-eyes/eye-corner2-up": 0.12, "r-eyes/eye-corner2-down": 0.1,
			"nose/nose-hump-incr": 0.3, "nose/nose-scale-vert-incr": 0.25, "nose/nose-width2-decr": 0.2, "nose/nose-width3-decr": 0.15, "nose/nose-point-width-decr": 0.15, "nose/nose-scale-depth-incr": 0.15, "nose/nose-nostrils-angle-up": 0.1,
			"lr-cheek/cheek-bones-incr": 0.4, "lr-cheek/cheek-volume-decr": 0.25,
			"mouth/mouth-scale-horiz-incr": 0.18, "mouth/mouth-lowerlip-volume-incr": 0.15, "mouth/mouth-philtrum-volume-incr": 0.35, "mouth/mouth-angles-up": 0.1,
			"chin/chin-prominent-incr": 0.3, "chin/chin-width-incr": 0.3, "chin/chin-height-incr": 0.25, "chin/chin-bones-incr": 0.45, "chin/chin-cleft-incr": 0.2,
			"neck/neck-double-decr": 0.6, "neck/neck-scale-horiz-incr": 0.2,
			"asym/asym-jaw-1-l": 0.25, "asym/asym-nose-1-r": 0.3, "asym/asym-brown-1-l": 0.3, "asym/asym-mouth-1-r": 0.25, "asym/asym-ear-1-l": 0.4,
		},
	},
	"b": {   # broad square face, low wide nose, full lips, rounder brow, wide-set eyes
		"race": { "caucasian": 0.08, "asian": 0.07, "african": 0.85 }, "age": 0.45, "muscle": 0.8, "weight": 0.42,
		"shape": {
			"head/head-square": 0.45, "head/head-fat-decr": 0.35, "head/head-scale-horiz-incr": 0.12, "head/head-age-decr": 0.1,
			"forehead/forehead-nubian-decr": 0.35, "forehead/forehead-temple-incr": 0.2, "eyebrows/eyebrows-trans-down": 0.25, "eyebrows/eyebrows-trans-forward": 0.25, "eyebrows/eyebrows-angle-up": 0.2,
			"lr-eyes/eye-trans-out": 0.12, "lr-eyes/eye-height2-incr": 0.7, "lr-eyes/eye-height1-incr": 0.45, "lr-eyes/eye-height3-incr": 0.45, "lr-eyes/eye-bag-decr": 0.3, "mouth/mouth-lowerlip-volume-incr": 0.3, "mouth/mouth-upperlip-volume-incr": 0.35, "mouth/mouth-angles-up": 0.15, "lr-eyes/eye-corner2-up": 0.25, 
			"nose/nose-scale-horiz-incr": 0.05, "nose/nose-point-down": 0.1, "nose/nose-flaring-incr": 0.1, "nose/nose-scale-vert-decr": 0.1, "nose/nose-scale-depth-decr": 0.05,
			"lr-cheek/cheek-bones-incr": 0.5, "lr-cheek/cheek-volume-decr": 0.35, "lr-cheek/cheek-trans-up": 0.2,
			"mouth/mouth-philtrum-volume-incr": 0.25, "mouth/mouth-cupidsbow-incr": 0.2, "mouth/mouth-scale-horiz-incr": 0.05,
			"chin/chin-width-incr": 0.55, "chin/chin-bones-incr": 0.6, "chin/chin-height-decr": 0.1, "chin/chin-prominent-incr": 0.25, "chin/chin-jaw-drop-decr": 0.15,
			"neck/neck-double-decr": 0.6, "neck/neck-scale-horiz-incr": 0.35,
			"asym/asym-jaw-2-r": 0.25, "asym/asym-nose-2-l": 0.25, "asym/asym-brown-2-r": 0.3, "asym/asym-mouth-2-l": 0.2, "asym/asym-ear-2-r": 0.4,
		},
	},
	"c": {   # wide flat face, high broad cheekbones, short nose turned up a little, square jaw, thin lips
		"race": { "caucasian": 0.86, "asian": 0.14, "african": 0.0 }, "age": 0.48, "muscle": 0.8, "weight": 0.5,
		"shape": {
			"head/head-square": 0.24, "head/head-round": 0.21, "head/head-scale-vert-decr": 0.05, "head/head-scale-horiz-incr": 0.21, "head/head-fat-decr": 0.07, "head/head-back-scale-depth-decr": 0.14,
			"forehead/forehead-scale-vert-decr": 0.05, "forehead/forehead-temple-incr": 0.21, "eyebrows/eyebrows-trans-down": 0.1, "eyebrows/eyebrows-trans-forward": 0.2, "eyebrows/eyebrows-angle-up": 0.24,
			"lr-eyes/eye-height2-incr": 0.24, "lr-eyes/eye-height1-incr": 0.21, "lr-eyes/eye-height3-incr": 0.14, "lr-eyes/eye-eyefold-down": 0.28, "lr-eyes/eye-trans-out": 0.1, "lr-eyes/eye-corner2-down": 0.17, "lr-eyes/eye-bag-decr": 0.21,
			"nose/nose-scale-vert-decr": 0.32, "nose/nose-point-up": 0.28, "nose/nose-curve-concave": 0.24, "nose/nose-width3-incr": 0.17, "nose/nose-point-width-incr": 0.24, "nose/nose-width1-incr": 0.21,
			"lr-cheek/cheek-bones-incr": 0.63, "lr-cheek/cheek-volume-decr": 0.1, "lr-cheek/cheek-trans-up": 0.17,
			"mouth/mouth-scale-horiz-incr": 0.21, "mouth/mouth-upperlip-height-decr": 0.28, "mouth/mouth-upperlip-volume-decr": 0.28, "mouth/mouth-lowerlip-height-decr": 0.14, "mouth/mouth-philtrum-volume-incr": 0.14,
			"chin/chin-width-incr": 0.59, "chin/chin-bones-incr": 0.59, "chin/chin-height-decr": 0.24, "chin/chin-prominent-incr": 0.21, "chin/chin-jaw-drop-decr": 0.21,
			"lr-ears/ear-scale-decr": 0.21, "neck/neck-double-decr": 0.42, "neck/neck-scale-horiz-incr": 0.35,
			"asym/asym-jaw-1-r": 0.21, "asym/asym-nose-1-l": 0.14, "asym/asym-brown-1-r": 0.24, "asym/asym-mouth-2-r": 0.21, "asym/asym-ear-1-r": 0.28,
		},
	},
	"d": {   # thirty-six: long square face, heavy brow, a nose once broken, long upper lip, lines beside the mouth, ears that stand out
		"race": { "caucasian": 1.0, "asian": 0.0, "african": 0.0 }, "age": 0.55, "muscle": 0.7, "weight": 0.44, "lines": 1.0,
		"shape": {
			"head/head-rectangular": 0.39, "head/head-scale-vert-incr": 0.1, "head/head-fat-decr": 0.23, "head/head-scale-horiz-decr": 0.07,
			"forehead/forehead-scale-vert-incr": 0.1, "forehead/forehead-trans-backward": 0.23, "eyebrows/eyebrows-trans-down": 0.2, "eyebrows/eyebrows-trans-forward": 0.35, "eyebrows/eyebrows-angle-down": 0.16,
			"lr-eyes/eye-height2-incr": 0.23, "lr-eyes/eye-height1-incr": 0.16, "lr-eyes/eye-height3-incr": 0.16, "lr-eyes/eye-eyefold-angle-down": 0.33, "lr-eyes/eye-trans-in": 0.13, "lr-eyes/eye-corner2-down": 0.26, "lr-eyes/eye-bag-incr": 0.1,
			"nose/nose-scale-vert-incr": 0.23, "nose/nose-width1-incr": 0.33, "nose/nose-hump-incr": 0.29, "nose/nose-width2-incr": 0.23, "nose/nose-volume-incr": 0.2, "nose/nose-point-down": 0.13,
			"lr-cheek/cheek-volume-decr": 0.2, "lr-cheek/cheek-bones-incr": 0.2, "lr-cheek/cheek-trans-down": 0.13, "mouth/mouth-laugh-lines-in": 0.1,
			"mouth/mouth-trans-down": 0.13, "mouth/mouth-scale-horiz-incr": 0.13, "mouth/mouth-upperlip-volume-decr": 0.23, "mouth/mouth-lowerlip-volume-decr": 0.07, "mouth/mouth-angles-down": 0.08,
			"chin/chin-height-incr": 0.12, "chin/chin-width-incr": 0.29, "chin/chin-bones-incr": 0.33, "chin/chin-cleft-incr": 0.36, "chin/chin-prominent-incr": 0.23,
			"lr-ears/ear-wing-incr": 0.33, "lr-ears/ear-scale-incr": 0.23, "neck/neck-double-decr": 0.2, "neck/neck-scale-horiz-incr": 0.13,
			"asym/asym-nose-1-l": 0.39, "asym/asym-nose-2-r": 0.23, "asym/asym-jaw-2-l": 0.2, "asym/asym-brown-2-l": 0.26, "asym/asym-mouth-1-l": 0.23, "asym/asym-ear-2-l": 0.26,
		},
	},
	"e": {   # oval face, strong arched nose, big dark eyes under full brows, full lower lip, narrow chin
		"race": { "caucasian": 0.82, "asian": 0.0, "african": 0.18 }, "age": 0.49, "muscle": 0.68, "weight": 0.38,
		"shape": {
			"head/head-oval": 0.4, "head/head-invertedtriangular": 0.3, "head/head-fat-decr": 0.35, "head/head-scale-depth-incr": 0.15,
			"forehead/forehead-trans-backward": 0.3, "forehead/forehead-temple-decr": 0.25, "eyebrows/eyebrows-trans-down": 0.15, "eyebrows/eyebrows-trans-forward": 0.35, "eyebrows/eyebrows-angle-up": 0.5,
			"lr-eyes/eye-scale-incr": 0.4, "lr-eyes/eye-height2-incr": 0.9, "lr-eyes/eye-height1-incr": 0.6, "lr-eyes/eye-height3-incr": 0.5, "lr-eyes/eye-corner2-down": 0.15, "lr-eyes/eye-eyefold-up": 0.3, "lr-eyes/eye-trans-in": 0.12,
			"nose/nose-greek-incr": 0.45, "nose/nose-curve-convex": 0.55, "nose/nose-scale-depth-incr": 0.45, "nose/nose-scale-vert-incr": 0.2, "nose/nose-point-down": 0.3, "nose/nose-width2-decr": 0.25, "nose/nose-nostrils-width-incr": 0.15,
			"lr-cheek/cheek-bones-incr": 0.45, "lr-cheek/cheek-volume-decr": 0.4,
			"mouth/mouth-lowerlip-volume-incr": 0.55, "mouth/mouth-lowerlip-height-incr": 0.3, "mouth/mouth-upperlip-volume-incr": 0.2, "mouth/mouth-cupidsbow-incr": 0.5, "mouth/mouth-scale-horiz-decr": 0.12,
			"chin/chin-width-decr": 0.35, "chin/chin-triangle": 0.3, "chin/chin-prominent-incr": 0.2, "chin/chin-bones-incr": 0.3,
			"neck/neck-double-decr": 0.6, "neck/neck-scale-horiz-incr": 0.1,
			"asym/asym-jaw-1-l": 0.2, "asym/asym-nose-2-l": 0.35, "asym/asym-brown-1-l": 0.4, "asym/asym-mouth-2-l": 0.25, "asym/asym-ear-1-l": 0.3,
		},
	},
	"f": {   # heart-shaped face, large eyes, long straight nose with a round tip, wide full mouth, small chin
		"race": { "caucasian": 0.55, "asian": 0.2, "african": 0.25 }, "age": 0.46, "muscle": 0.62, "weight": 0.42,
		"shape": {
			"head/head-triangular": 0.0, "head/head-invertedtriangular": 0.6, "head/head-scale-horiz-incr": 0.1, "head/head-fat-decr": 0.1, "head/head-age-decr": 0.25,
			"forehead/forehead-scale-vert-incr": 0.2, "forehead/forehead-temple-incr": 0.25, "eyebrows/eyebrows-trans-forward": 0.15, "eyebrows/eyebrows-angle-down": 0.1,
			"lr-eyes/eye-scale-incr": 0.5, "lr-eyes/eye-height2-incr": 0.75, "lr-eyes/eye-height1-incr": 0.6, "lr-eyes/eye-height3-incr": 0.6, "lr-eyes/eye-eyefold-convex": 0.3, "lr-eyes/eye-corner2-up": 0.15,
			"nose/nose-scale-vert-incr": 0.15, "nose/nose-point-width-incr": 0.5, "nose/nose-width3-incr": 0.35, "nose/nose-hump-decr": 0.2, "nose/nose-volume-incr": 0.25, "nose/nose-nostrils-angle-down": 0.2,
			"lr-cheek/cheek-bones-incr": 0.2, "lr-cheek/cheek-volume-incr": 0.1,
			"mouth/mouth-scale-horiz-incr": 0.35, "mouth/mouth-upperlip-volume-incr": 0.3, "mouth/mouth-lowerlip-volume-incr": 0.4, "mouth/mouth-angles-up": 0.25, "mouth/mouth-philtrum-volume-incr": 0.3,
			"chin/chin-width-decr": 0.25, "chin/chin-height-decr": 0.25, "chin/chin-prominent-incr": 0.1, "chin/chin-bones-incr": 0.2,
			"lr-ears/ear-scale-incr": 0.2, "neck/neck-double-decr": 0.5,
			"asym/asym-jaw-2-r": 0.25, "asym/asym-nose-1-r": 0.25, "asym/asym-brown-2-r": 0.3, "asym/asym-mouth-1-r": 0.3, "asym/asym-ear-2-r": 0.3,
		},
	},
	"g": {   # broad, smooth, rather flat face, narrow eyes with a fold at the corner, low bridge, small neat nose
		"race": { "caucasian": 0.05, "asian": 0.95, "african": 0.0 }, "age": 0.47, "muscle": 0.7, "weight": 0.42,
		"shape": {
			"head/head-diamond": 0.35, "head/head-round": 0.2, "head/head-fat-decr": 0.35, "head/head-scale-depth-decr": 0.15, "head/head-scale-horiz-incr": 0.15,
			"forehead/forehead-temple-decr": 0.1, "eyebrows/eyebrows-trans-up": 0.1, "eyebrows/eyebrows-trans-forward": 0.2,
			"lr-eyes/eye-epicanthus-in": 0.5, "lr-eyes/eye-height2-incr": 0.35, "lr-eyes/eye-height1-incr": 0.3, "lr-eyes/eye-height3-incr": 0.3, "lr-eyes/eye-corner2-up": 0.45, "lr-eyes/eye-eyefold-down": 0.35, "lr-eyes/eye-bag-decr": 0.3,
			"nose/nose-scale-depth-decr": 0.05, "nose/nose-width1-incr": 0.2, "nose/nose-point-width-decr": 0.1, "nose/nose-scale-horiz-decr": 0.15, "nose/nose-greek-incr": 0.2,
			"lr-cheek/cheek-bones-incr": 0.45, "lr-cheek/cheek-volume-decr": 0.3,
			"mouth/mouth-upperlip-volume-incr": 0.2, "mouth/mouth-lowerlip-volume-incr": 0.2, "mouth/mouth-cupidsbow-incr": 0.35, "mouth/mouth-scale-horiz-decr": 0.05,
			"chin/chin-width-incr": 0.3, "chin/chin-bones-incr": 0.6, "chin/chin-prominent-incr": 0.35, "chin/chin-triangle": 0.2,
			"neck/neck-double-decr": 0.6, "neck/neck-scale-horiz-incr": 0.2,
			"asym/asym-jaw-1-r": 0.25, "asym/asym-nose-2-r": 0.2, "asym/asym-brown-1-r": 0.25, "asym/asym-mouth-2-l": 0.3, "asym/asym-ear-1-r": 0.3,
		},
	},
	"h": {   # thirty-five: long lean face, big hooked nose, deep-set eyes, hollow cheeks, long strong chin
		"race": { "caucasian": 0.8, "asian": 0.0, "african": 0.2 }, "age": 0.545, "muscle": 0.62, "weight": 0.36, "lines": 0.8,
		"shape": {
			"head/head-scale-vert-incr": 0.05, "head/head-rectangular": 0.16, "head/head-scale-horiz-decr": 0.26, "head/head-fat-decr": 0.39, "head/head-back-scale-depth-incr": 0.23,
			"forehead/forehead-trans-backward": 0.33, "forehead/forehead-temple-decr": 0.26, "eyebrows/eyebrows-trans-down": 0.23, "eyebrows/eyebrows-trans-forward": 0.3, "eyebrows/eyebrows-angle-up": 0.13,
			"lr-eyes/eye-height2-incr": 0.39, "lr-eyes/eye-height1-incr": 0.26, "lr-eyes/eye-height3-incr": 0.26, "lr-eyes/eye-push2-in": 0.16, "lr-eyes/eye-eyefold-concave": 0.26, "lr-eyes/eye-bag-incr": 0.13,
			"nose/nose-scale-depth-incr": 0.45, "nose/nose-hump-incr": 0.45, "nose/nose-scale-vert-incr": 0.26, "nose/nose-point-down": 0.36, "nose/nose-width2-decr": 0.1, "nose/nose-septumangle-incr": 0.2, "nose/nose-flaring-incr": 0.1,
			"lr-cheek/cheek-bones-incr": 0.45, "lr-cheek/cheek-volume-decr": 0.4, "lr-cheek/cheek-inner-decr": 0.05, "mouth/mouth-laugh-lines-in": 0.05,
			"mouth/mouth-scale-horiz-incr": 0.07, "mouth/mouth-upperlip-volume-decr": 0.1, "mouth/mouth-lowerlip-volume-incr": 0.13,
			"chin/chin-height-incr": 0.15, "chin/chin-prominent-incr": 0.39, "chin/chin-width-incr": 0.03, "chin/chin-bones-incr": 0.23,
			"lr-ears/ear-scale-vert-incr": 0.26, "neck/neck-double-decr": 0.39,
			"asym/asym-jaw-2-l": 0.2, "asym/asym-nose-1-r": 0.26, "asym/asym-brown-2-l": 0.2, "asym/asym-mouth-1-l": 0.16, "asym/asym-ear-2-l": 0.23,
		},
	},
	"j": {   # long narrow head, high round forehead, fine straight nose, almond eyes, fine jaw
		"race": { "caucasian": 0.22, "asian": 0.03, "african": 0.75 }, "age": 0.45, "muscle": 0.6, "weight": 0.36,
		"shape": {
			"head/head-oval": 0.2, "head/head-scale-vert-incr": 0, "head/head-scale-horiz-decr": 0.2, "head/head-fat-decr": 0.38, "head/head-back-scale-depth-incr": 0.15,
			"forehead/forehead-scale-vert-incr": 0, "forehead/forehead-nubian-incr": 0, "forehead/forehead-temple-decr": 0.15, "eyebrows/eyebrows-trans-up": 0.04, "eyebrows/eyebrows-trans-forward": 0.08,
			"lr-eyes/eye-scale-incr": 0.15, "lr-eyes/eye-height2-incr": 0.52, "lr-eyes/eye-height1-incr": 0.3, "lr-eyes/eye-height3-incr": 0.22, "lr-eyes/eye-corner2-up": 0.38, "lr-eyes/eye-bag-decr": 0.3,
			"nose/nose-scale-horiz-decr": 0.25, "nose/nose-width2-decr": 0.3, "nose/nose-width3-decr": 0.26, "nose/nose-scale-depth-incr": 0.26, "nose/nose-scale-vert-incr": 0.15, "nose/nose-flaring-decr": 0.22,
			"lr-cheek/cheek-bones-incr": 0.49, "lr-cheek/cheek-volume-decr": 0.38, "lr-cheek/cheek-trans-up": 0.22,
			"mouth/mouth-scale-horiz-decr": 0.08, "mouth/mouth-upperlip-volume-decr": 0.15, "mouth/mouth-lowerlip-volume-decr": 0.04,
			"chin/chin-width-decr": 0.26, "chin/chin-height-incr": 0.15, "chin/chin-triangle": 0.26, "chin/chin-prominent-incr": 0.22, "chin/chin-prognathism-decr": 0.22,
			"lr-ears/ear-scale-decr": 0.26, "neck/neck-double-decr": 0.52, "neck/neck-scale-horiz-decr": 0.11,
			"asym/asym-jaw-1-l": 0.15, "asym/asym-nose-1-l": 0.15, "asym/asym-brown-1-l": 0.19, "asym/asym-mouth-2-r": 0.15, "asym/asym-ear-1-l": 0.22,
		},
	},
	"k": {   # thirty-four: big round head, heavy cheeks and neck, broad flat nose, very full lips, thick brow
		"race": { "caucasian": 0.0, "asian": 0.0, "african": 1.0 }, "age": 0.545, "muscle": 0.9, "weight": 0.53, "lines": 0.7,
		"shape": {
			"head/head-round": 0.41, "head/head-square": 0.15, "head/head-scale-horiz-incr": 0.3, "head/head-scale-vert-decr": 0, "head/head-fat-decr": 0.04,
			"forehead/forehead-scale-vert-decr": 0, "forehead/forehead-nubian-decr": 0.3, "forehead/forehead-trans-backward": 0, "eyebrows/eyebrows-trans-down": 0.1, "eyebrows/eyebrows-trans-forward": 0.2, "eyebrows/eyebrows-angle-down": 0.22,
			"lr-eyes/eye-scale-decr": 0.11, "lr-eyes/eye-height2-incr": 0.34, "lr-eyes/eye-height1-incr": 0.22, "lr-eyes/eye-height3-incr": 0.22, "lr-eyes/eye-trans-out": 0.15, "lr-eyes/eye-eyefold-down": 0.22, "lr-eyes/eye-bag-incr": 0.15,
			"nose/nose-scale-horiz-incr": 0.26, "nose/nose-width1-incr": 0.34, "nose/nose-width2-incr": 0.3, "nose/nose-flaring-incr": 0.3, "nose/nose-volume-incr": 0.26, "nose/nose-scale-vert-decr": 0.11,
			"lr-cheek/cheek-volume-incr": 0.19, "lr-cheek/cheek-bones-incr": 0.22, "mouth/mouth-laugh-lines-in": 0.22,
			"mouth/mouth-scale-horiz-incr": 0.19, "mouth/mouth-lowerlip-volume-incr": 0.38, "mouth/mouth-upperlip-volume-incr": 0.34, "mouth/mouth-lowerlip-height-incr": 0.15,
			"chin/chin-width-incr": 0.56, "chin/chin-bones-incr": 0.38, "chin/chin-height-decr": 0.04, "chin/chin-prominent-incr": 0.11,
			"lr-ears/ear-scale-decr": 0.15, "neck/neck-double-decr": 0.22, "neck/neck-scale-horiz-incr": 0.6,
			"asym/asym-jaw-2-l": 0.19, "asym/asym-nose-2-r": 0.19, "asym/asym-brown-1-r": 0.22, "asym/asym-mouth-2-l": 0.19, "asym/asym-ear-2-l": 0.22,
		},
	},
}

# The four faces the game shows, as MakeHuman's expression units. "lr-" both sides; a small difference is added between them.
FACES = {
	"joy": { "mouth-open": 0.5, "mouth-corner-puller": 1.15, "mouth-retraction": 0.6, "mouth-elevation": 0.3, "eye-lr-slit": 0.6, "eyebrows-lr-up": 0.25, "nose-lr-elevation": 0.3 },
	"effort": { "mouth-retraction": 0.5, "mouth-compression": 0.35, "mouth-part-later": 0.5, "eyebrows-lr-down": 0.9, "eye-lr-slit": 0.55, "nose-compression": 0.5, "nose-lr-elevation": 0.35, "neck-platysma": 0.6 },
	"pain": { "mouth-depression": 1.0, "mouth-open": 0.22, "mouth-upward-retraction": 0.35, "mouth-retraction": 0.75, "mouth-parling": 0.3, "eyebrows-lr-inner-up": 0.35, "eyebrows-lr-down": 1.25, "eye-lr-slit": 0.9, "eye-lr-closure": 0.5, "nose-lr-elevation": 0.9, "nose-compression": 0.6 },
	"blink": { "eye-lr-closure": 1.35 },
}
# Whose skin picture (CC0, MakeHuman system assets) his freckles, lips and warm patches start from.
_S = { "white": "young_caucasian_male/young_lightskinned_male_diffuse.png", "white2": "young_caucasian_male2/young_lightskinned_male_diffuse2.png", "white35": "middleage_caucasian_male/middleage_lightskinned_male_diffuse.png",
	"asian": "young_asian_male/young_lightskinned_male_diffuse3.png", "black": "young_african_male/young_darkskinned_male_diffuse.png", "black35": "middleage_african_male/middleage_darkskinned_male_diffuse.png" }
SKIN = { "a": _S["white"], "b": _S["black"], "c": _S["white2"], "d": _S["white35"], "e": _S["white2"], "f": _S["white"], "g": _S["asian"], "h": _S["white35"], "j": _S["black"], "k": _S["black35"] }
