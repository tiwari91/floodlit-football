assets/body.bin (the footballers' body and kit) and assets/kit-folds.png (the folds of the cloth) are made in code, from
nothing but tools/body-make.mjs: `node tools/body-make.mjs`, then `node tools/build.mjs`.

assets/anims.bin is made from the Idle, Walk, Jog and Sprint loops in "Universal Animation Library" by Quaternius
(https://quaternius.com), released under CC0 1.0 (public domain). The original licence file is anims-LICENSE.txt.
Rebuild with tools/anim-convert.mjs.

Models in assets/polyfork/ come from Polyfork (https://polyfork.dev) under CC BY 4.0. Credits and rules are in assets/polyfork/README.md.

assets/heads/ (the players' heads on High graphics; ?heads=old gives the painted ones back) is made by script in Blender 5.3
with its MPFB add-on. All ten men are invented: no scan, photograph or likeness of a real person was used.
Used, both CC0 1.0 (public domain): the MakeHuman base mesh with its shape and expression targets, as bundled with MPFB
(https://static.makehumancommunity.org/mpfb.html), and six skin pictures (young_caucasian_male, young_caucasian_male2, young_asian_male,
young_african_male, middleage_caucasian_male, middleage_african_male) from the "MakeHuman system assets" pack
(https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). The add-on's own code (GPL 3) is only a tool and no
part of it is here. The hair, brows, beards, eyes, teeth and lashes are our own, made in tools/heads/paint.py and tools/heads/hair.py.
What is in it: heads.bin.gz (the ten men, one mesh), skin, form and mask.webp (their skin, a square each), hairs, where and strands.webp
(shared: brows, stubble, where hair and each part of a beard grows, locks and curls), hair-*.bin.gz (a file a style, fetched only if a player wears it).
Rebuild: unpack the pack outside this folder, then
`blender --background --python tools/heads/make.py -- <unpacked pack> <out folder>`, `python3 tools/heads/paint.py <out folder>`
(needs numpy and Pillow; add `hair` for the hair alone, `mesh` for all but the skin pictures), `node tools/build.mjs`.
The men's features and expressions are in tools/heads/men.py. Never commit the pack or a .blend file.
