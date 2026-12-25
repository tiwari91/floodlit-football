---
name: verify
description: Prove that a Floodlit Football change works, with measured numbers and a picture. Use before saying any change is done, before a merge, and when the user says players wobble, slide, jump or look wrong.
---

# Verify a change

## 1. Measure

Run `git fetch` first and make sure that your branch contains `origin/main`, because the local `main` can be old. Build with `node tools/build.mjs`. Then run the suites for the area that you changed:

| Area | Command |
| --- | --- |
| Player movement | `.claude/skills/verify/check.sh` |
| Faces, bodies, kits | `.claude/skills/verify/check.sh look facelook faceclean heads bodies bodyskin armpit kitdetail` |
| Computer play | `.claude/skills/verify/check.sh aiplay play2 openplay teamdef` |
| Screens and menus | `.claude/skills/verify/check.sh ux playux hub club` |
| Other | the suites in `tests/` whose first lines describe the area |

The script checks that the build is current, then runs up to four suites at once. It prints the failures and the folder of the full logs, which hold the measured numbers. It exits 1 if anything fails.

For movement, these are the limits:

| Fault | Suite | Limit |
| --- | --- | --- |
| Body swings one way and straight back | `dropoff` | under 0.8 times a second for each runner |
| Running backwards at speed | `dropoff` | under 3% of samples |
| Leg jumps in one frame | `legsnap` | the limits in the suite |
| Planted boot slides | `move`, `motion` | under a sixth of his speed in `move`, a tenth in `motion` |
| Feet drag, or knees bend the wrong way, in starts, turns and stops | `runmoves` | the limits in the suite |
| Jog and sprint look the same | `gaitlook` | the limits in the suite |

For a before number, run the same command in a worktree of `main`.

## 2. Look

Numbers can pass while the picture is still wrong. For a visual change, take the same picture before and after, open both, and compare them.

The film scripts are not in git. They are in `tests/out/` of the main checkout, which is the first line of `git worktree list`. Copy the script that you need into `tests/out/` of your worktree, because each script films the checkout that it is in.

- `runstrip.mjs <out-dir> <tag>`: one man standing, jogging and sprinting
- `turnstrip.mjs <out-dir>`: one man running and turning back
- `tvfilm.mjs <out-dir> [seconds]`: open play on the TV camera. It deletes `<out-dir>/frames` first.

If the user reports a fault that every suite passes, the suites miss it. Measure that fault first, show that the number is bad, and then fix it.

## 3. Before a merge

Run `node tests/run.mjs`. If a suite fails, run it alone once. If it then passes, report it as flaky (it fails only sometimes) and name it.

## 4. Report

Give the suites and results, the numbers before and after, the picture paths, and anything that you did not check.
