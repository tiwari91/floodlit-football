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

assets/body2.bin.gz and assets/body2-folds.webp (the players' bodies and kit on High graphics; ?body=old gives the earlier ones back)
are made by script in Blender 5.3 from the same MakeHuman base mesh and body shape targets (CC0 1.0): three builds, a close mesh and a
light one, and a bare chest for the shirt-over-the-head celebration. The shirt and the shorts are our own: cut from a loose shell round
the body and dropped on it with Blender's cloth simulation, their folds kept as a picture. The boots are made in code. To make them again:
`blender --background --python tools/body/dress.py -- <work folder>`, `blender --background --python tools/body/pack.py -- <work folder> assets`,
`python3 tools/body/folds.py <work folder> assets`, then `node tools/build.mjs`. The builds are in tools/body/man.py.

assets/moves.bin (how the players set off, turn at speed and pull up, on High graphics; ?run=old gives the earlier running back) is made
from the CMU Graphics Lab Motion Capture Database (http://mocap.cs.cmu.edu). Its home page says: "This dataset of motions is free for all uses."
Its terms: "This data is free for use in research projects. You may include this data in commercially-sold products, but you may not resell
this data directly, even in converted form. If you publish results obtained using this data, we would appreciate it if you would send the
citation to your published paper to jkh+mocap@cs.cmu.edu, and also would add this text to your acknowledgments section: The data used in
this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."
(Read on 24 December 2026 in the Internet Archive's copy of that page, as the site itself did not answer. The recordings came from the same copies.)
Three short pieces are used, trimmed and turned to our own skeleton: the start from 143_03, the stop from 143_02, the turn from 16_54 (16_57 only
to see how that man stands). The project's MIT licence does not cover this file. Only the converted pieces are here: never commit the recordings (.asf, .amc), and never offer moves.bin as data on its own.
Rebuild: put 143.asf, 143_02.amc, 143_03.amc, 16.asf, 16_54.amc and 16_57.amc in a folder outside this one, then
`node tools/mocap-convert.mjs <that folder>` and `node tools/build.mjs`.
