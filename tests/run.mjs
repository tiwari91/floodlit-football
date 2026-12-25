// Runs every check: the build is current, then the browser suites, several at once.
// FF_JOBS sets how many run side by side (default 4; 1 runs them in turn). Slowest suites start first
// (LPT order) and all suites share one Chrome and one in-process static HTTP server to avoid per-suite overhead.
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, LAUNCH, startSharedServer } from "./_env.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
// Ordered heaviest-first so long suites never strand a worker at the tail of the run.
const SUITES = [ "move", "club", "drama", "openplay", "ceremony", "ceremony-pose", "ceremony-stage", "crosses", "motion", "facelook", "groundlook", "look", "continental", "defpose", "teamdef", "crowdfeel", "shotflight", "heading", "switch", "subdead", "phone", "intro", "welcome", "nothree", "psr", "challenge", "europe", "homegrown", "loans", "awards", "abroad", "rules", "happy", "buyanyclub", "firstpick", "edit", "leaguefile", "kits", "matchinfo", "hub", "styles", "attrs", "offside", "corners", "intl", "worldcup", "euro", "summer", "backpass", "flare-legs", "setpiece-pose", "down-float", "slide-ground", "tvcam", "onspot", "campick", "dropoff", "slidewin", "jockey", "namesakes", "marker", "kitdetail", "ux", "hints", "captain", "trick", "celebhop", "clearrun", "subs3d", "owner", "crowd", "referee", "yourman", "prospects", "natnames", "players" ];
SUITES.push("coachtips");   // the assistant's half-time tips (34a)
SUITES.push("teamwarnings");   // the assistant's warnings before kick-off (18u)
SUITES.push("matchrecord");   // the match record on the Club tab (18v)
SUITES.push("matchlen");   // the match length setting
SUITES.push("celebcam");   // the goal celebration camera sees faces, not backs (27, 43)
SUITES.push("heads");   // the modelled heads: on by default on High, light, never waited for, and always the same man (41c)
SUITES.push("captions");   // the commentary line and the momentum word are big enough to read (styles.css)
SUITES.push("switchdir");   // switching, part two: S with a direction, quieter assisted switching, earlier handover, the flash (22)
SUITES.push("switchmove");   // switching, part three: the new man runs on, the old one eases back to his job (27)
SUITES.push("aiplay");   // how the computer plays: shot choice, the counter-press, marking at crosses (25, 26, 30a)
SUITES.push("autoxi");   // Pick best XI keeps every man in his own position when a fit one is there (17)
SUITES.push("legsnap");   // one-frame jumps in the drawn legs (41, 41a)
SUITES.push("bodyskin");   // smooth shoulder weights and relaxed hands in assets/body.bin (tools/body-make.mjs)
SUITES.push("armpit");   // arms up, out and running: no edge of the shirt drawn out into a spike at the armpit
SUITES.push("tlchi");   // the touchline box films the manager with a finer body on Medium and High (41, 45a)
SUITES.push("faceclean");   // close faces at night read as clean skin; brows in the hair colour (41)
SUITES.push("gaitlook");   // a jog and a sprint read differently; weight on the outside foot and head into a cut (41, 41a)
SUITES.push("playux");   // twelve player-experience fixes from the live audit: confirm buttons, set-piece presses, hints, cameras, marks (22, 37, 43, 45, 49)
SUITES.push("play2");   // round two: presses on the walk-up, the 3D pass framing, playing to the score, defending crosses (22, 28, 30a, 43, 49)
SUITES.push("youthux");   // the Club tab's youth area: labels that say where a player goes, Move all asks before releasing (18d, 18s)
SUITES.push("look3");   // fixed shots: grass toward the sun, light on the players, crowd shade, sign, scoreboard, goal stay (40, 41, 43)
SUITES.push("cornercam");   // corners in the TV camera: framed like open play near goal, numbers and the three key places up while they set up (43, 45d)
SUITES.push("tvshake");   // the TV camera glides: no jolts of the whole picture, no one-frame ball jumps, ball and your man in shot (21, 43)
SUITES.push("lowsave");   // a keeper's low save: long and low along the grass, gloves on the ball, a knee down behind a close one (27, 41, 41a)
SUITES.push("runmoves");   // starts, turns and stops: planted boots stay put, none in the grass (41d)
SUITES.push("kickoffview");   // Kick off pressed on a scrolled page: the pitch comes back into view (35)
SUITES.push("bodies");   // the modelled bodies: on by default on High, light to download, sound (41b)
SUITES.push("benchroof");   // the dugout's roof does not go through the men on the bench (40, 45)
SUITES.push("manager-plus");   // B team, assistant switching, Youth XI, duty refusal, loan recall, buy-back, promises
SUITES.push("gameplay");   // runs in behind, offside, the back line, tactics, tactics saved with the match
const JOBS = Math.max(1, Number(process.env.FF_JOBS || 4));
// One Chrome and one static HTTP server for every suite (each suite still gets fresh browser contexts).
// FF_SHARED=0 gives each suite its own Chrome and Python server again.
const shared = process.env.FF_SHARED !== "0" ? await chromium.launchServer(LAUNCH) : null;
const httpSrv = process.env.FF_SHARED !== "0" ? await startSharedServer() : null;
const t0 = Date.now();
let failed = 0;
console.log("\n=== tools/build.mjs --check");
if (spawnSync("node", [ path.join(here, "..", "tools/build.mjs"), "--check" ], { stdio: "inherit" }).status !== 0) { failed++; }
const queue = SUITES.slice(), times = [];
const worker = slot => new Promise(done => {
	const next = () => {
		const name = queue.shift();
		if (!name) { done(); return; }
		const start = Date.now(), out = [];
		// Ports 300 apart per slot, clear of the 97-port steps a suite takes past a busy port.
		const env = { ...process.env, FF_PORT_SHIFT: String(Number(process.env.FF_PORT_SHIFT || 0) + slot * 300), ...(shared ? { FF_BROWSER_WS: shared.wsEndpoint() } : {}), ...(httpSrv ? { FF_SERVER_URL: httpSrv.url } : {}) };
		const child = spawn("node", [ path.join(here, `${name}.mjs`) ], { env });
		child.stdout.on("data", d => out.push(d)); child.stderr.on("data", d => out.push(d));
		child.on("close", code => {
			const s = Math.round((Date.now() - start) / 1000);
			times.push([ name, s ]);
			console.log(`\n=== tests/${name}.mjs (${s} s)`); process.stdout.write(Buffer.concat(out));
			if (code !== 0) { failed++; }
			next();
		});
	};
	next();
});
await Promise.all(Array.from({ length: Math.min(JOBS, SUITES.length) }, (_, i) => worker(i)));
times.sort((a, b) => b[1] - a[1]);
console.log(`\nslowest: ${times.slice(0, 5).map(([ n, s ]) => `${n} ${s} s`).join(", ")}; all in ${Math.round((Date.now() - t0) / 1000)} s with ${JOBS} at once`);
console.log(failed ? `\n${failed} step(s) failed` : "\nall checks passed");
if (shared) { await shared.close(); }
if (httpSrv) { httpSrv.stop(); }
process.exit(failed ? 1 : 0);
