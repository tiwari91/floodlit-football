# Sculta models

Our own models, made for Floodlit with Sculta 0.4.6 (https://github.com/wrong-nebula/sculta), a headless
3D modelling tool. Each `.glb` sits next to the `.sculta` script that builds it. They are covered by this
repo's MIT licence. Sculta itself is GPL-3.0; only its output is kept here, never its code.

To rebuild a model (Sculta kept outside the repo, version pinned):

    node <path-to>/sculta-3d-0.4.6/bin/sculta.mjs eval --strict --scene --out var-review-monitor.glb --render preview.png var-review-monitor.sculta

| File | What it is |
|---|---|
| `var-review-monitor.glb` | Pitch-side VAR review monitor: base, pole, screen under a black hood, "VAR" sign. About 2 m tall. |
| `railcam-track.glb` | Rail-camera track: 30 m of twin rails on sleepers, yellow end stops. Along the far touchline. |
| `railcam-dolly.glb` | Robotic rail-camera cart: cart, mast and camera head. Its own mesh in the game, so it rolls after the ball. |
| `tv-gantry.glb` | TV gantry: a 14 m deck with railings, three cameras and their operators, and a commentary desk. Hung under the near stand's roof on the halfway line (the game adds the rods). |
| `sub-board.glb` | The fourth official's light-up substitution board, with two grips. The game lights the numbers (off in red, on in green) and he holds it up at each change. |
| `warmup-cones.glb` | A line of seven flat disc cones, orange and yellow, 1.8 m apart. One along each side's warm-up run on the far strip. |
| `warmup-corner.glb` | Warm-up kit: a pop-up mini goal, four slalom poles, a stack of tall cones and a bag of balls. Behind the goal line by each far corner. |
| `camera-tower.glb` | Corner camera tower: a 0.8 m scaffold 4.2 m tall with a ladder, and on its deck a camera and its operator. One behind each goal. |
| `mic-dish.glb` | Parabolic microphone on a tripod, dish 0.6 m across. One by each near corner flag. |
| `roof-truss.glb` | Steel roof truss, 8 m by 0.8 m, Warren web. Set under the roofs every bay (Medium and High), stretched to the roof's depth and tipped to its fall. |
| `dugout-seats.glb` | A pair of padded dugout seats on a steel frame, 1.1 m wide. A row of them in each dugout (the bench sits on them). |
| `dugout-kit.glb` | A water cooler on its stand and a tactics board on an easel. At the outer end of each dugout. |
| `clock-tower.glb` | Brick clock tower, about 24 m tall, a clock face on each side. One of three landmarks behind a far corner (each ground picks one, and the corner). |
| `scoreboard-legs.glb` | Scoreboard on two steel legs with a clock on top; the game shows the big screen's picture on it. A landmark choice. |
| `totem-clock.glb` | Slim white totem with a lit panel (the big screen's picture) and a round clock on top. A landmark choice. |
| `pylon-lattice.glb` | Floodlight pylon shaft, 16 m, a square lattice tapering from 1.86 m to 0.62 m, X-braced, with a caged ladder. At the corners of grounds lit from lattice pylons (Medium and High), stretched to the ground's pylon height. |
| `pylon-head.glb` | The steel frame the lamp bank hangs on, with a walkway, railings and brackets. On top of every pylon (Medium and High); the game draws the lamps on it. |
| `town-terrace.glb` | Town kit: a row of four terraced houses with a slate roof and chimney stacks, 20 m long. The commonest building in the streets round the ground. |
| `town-flats.glb` | Town kit: a four-storey block of flats with window bands, a stair tower and a plant room, 24 m long. |
| `town-shops.glb` | Town kit: a parade of four shops under coloured awnings, flats over, 24 m long. |
| `town-church.glb` | Town kit: a parish church with a tower and spire, 31 m tall. At most two a town. |
| `town-trees.glb` | Town kit: a clump of three low-poly trees. |
| `town-carpark.glb` | Town kit: a small car park with bay lines and parked cars, 24 m by 16 m. |
| `goal-stanchion.glb` | Football goal side stanchion and net support: curved D-shaped upper arm, rear upright, diagonal braces, ground socket, weighted shoe, wheel, and net clips. No longer drawn: the game makes the stay in code, as one smooth bow along the edge of the net. |
| `players-tunnel.glb` | Players' tunnel: concrete portal surround with recessed dark mouth, overhead lamp housing, and retractable ribbed concertina canopy with steel arch hoops. Between the dugouts on the near stand. |
| `ad-board-frame.glb` | LED advertising board rear support trestle with angled strut, ballast block, junction box, and top rubber bumper. Spaced behind the ad board runs. |
| `ballkid-stool.glb` | Compact folding pitch-side stool with a spare football on a low cone tee beside it. Placed at each of the nine ball-kid stations. |
| `corner-flag.glb` | Corner flag: turf socket, spring base, tapered white pole, finial cap, and rippled 3D yellow/amber flag with red trim. At all four pitch corners. |
| `roof-gable-crest.glb` | Classic pitched stadium roof gable pediment with steel truss infill and central clock medallion. Ground-varying roof accent on traditional/Monterrey-style grounds. |
| `roof-arch-rib.glb` | Modern sweeping tubular steel roof arch rib with vertical hangers. Ground-varying roof accent along the roof bays on Akron/modern bowls. |
| `stand-pressbox.glb` | Cantilevered panoramic glass-and-steel press/broadcast media box with roof dish. Ground-varying stand accent on big bowls and open-stand grounds. |
