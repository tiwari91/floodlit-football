# Floodlit Football: rules for agents

A football game in one HTML file. `main` deploys to the public site, so each push to `main` is a release.

## Build

- Edit the parts in `src/`, never `index.html`. `src/game/ORDER.txt` sets the order of the game files.
- Run `node tools/build.mjs` after each edit in `src/`, and commit `index.html` in the same commit.
- Tests need `FF_PLAYWRIGHT_FROM`: the path of a `package.json` whose `node_modules` has Playwright.

## What good looks like

- The user must see the difference on the normal TV camera on a desktop. Players are only about 35 px tall there, so size, shape, shadow, camera and movement count more than fine detail.
- Runners do not wobble, legs do not jump between frames, and planted boots do not slide.
- Prefer improvements that the user can see to work on tests. Fix a test when it fails alone or blocks a merge.
- Work on desktop only, unless the user asks for phone work.

## Done means proof

Run the `verify` skill before you say that work is done. Report the measured numbers before and after, and show the picture for a visual change. If a check failed or you skipped one, say so. A visual change without a picture is not done.

## Limits

- Work on a branch in its own worktree. Merge to `main` only when `node tests/run.mjs` passes.
- This repository is public. Use invented club, player and competition names, and commit no private data.
- Add only assets with a license that allows redistribution (CC0 or CC BY), and keep the license file beside them.
- Do not raise a limit in a test to make it pass. If a limit is wrong, show the numbers and ask the user.
- Stop and ask when a change alters the rules of play, breaks old saves, or fails the same check twice.
