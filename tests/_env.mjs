// Shared plumbing for the browser checks. Playwright and Chrome are not dependencies of the game:
// point FF_PLAYWRIGHT_FROM at a package.json whose node_modules has playwright (default: a local
// install next to the repo) and FF_CHROME at a Chrome binary (default: the Mac app path).
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = path.join(root, "tests", "out");
fs.mkdirSync(OUT, { recursive: true });
const from = process.env.FF_PLAYWRIGHT_FROM || path.join(root, "package.json");
export const { chromium, devices } = createRequire(from)("playwright");
export const CHROME = process.env.FF_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// Console errors that say nothing about the game, only about the machine it runs on: the GL driver's own chatter,
// the audio device failing (several browsers share it), and a shader that could not be checked because the GL
// context was lost (several browsers at once on one GPU). Three.js then reports "Shader Error 0" (or 1282) with
// VALIDATE_STATUS false and no compile log; a real compile error carries its log ("ERROR: 0:12: ...") and still counts.
// After several losses Chrome refuses the page a new context ("Web page caused context loss and was blocked"); the
// page then goes on without 3D, which the checks that need 3D see for themselves.
export const hostNoise = t => /GL Driver|AudioContext encountered an error from the audio device|caused context loss and was blocked|Error creating WebGL context/.test(t) || (/Shader Error (0|1282) - VALIDATE_STATUS false/.test(t) && !/ERROR: \d+:\d+/.test(t));
// The game's draws a second over a window of ms, beside the display's own ticks (rAF) and the ticks the game's
// frame cap lets through (cap: 60 or 30 a second; the same rule as the loop: a tick at least 1000/cap - 2.5 ms
// after the last one taken). A window in which the page was starved (the display ticking under 50 a second, as
// happens with several browsers on one machine) is measured again, up to tries times; ok(m) says when a window
// is good enough to stop. Returns the last window measured.
export async function drawRate (page, { cap = 60, ms = 2000, tries = 4, ok = () => true, before = null } = {}) {
	let m = null;
	for (let k = 0; k < tries; k++) {
		if (before) { await before(); }   // (put the page back where the window should be measured)
		m = await page.evaluate(async ([ cap, ms ]) => {
			const F = window.__ff, MIN = 1000 / cap - 2.5, d0 = F.drawn, t0 = performance.now();
			let raf = 0, due = 0, lastT = -1e9;
			await new Promise(res => { function f (t) { raf++; if (t - lastT >= MIN) { due++; lastT = t; } if (performance.now() - t0 < ms) { requestAnimationFrame(f); } else { res(); } } requestAnimationFrame(f); });
			const s = (performance.now() - t0) / 1000;
			return { fps: +((F.drawn - d0) / s).toFixed(1), raf: +(raf / s).toFixed(1), due: +(due / s).toFixed(1), ms: +F.drawMs.toFixed(2) };
		}, [ cap, ms ]);
		m.starved = m.raf < 50; m.tries = k + 1;
		if (ok(m)) { break; }
	}
	return m;
}
// The page has loaded the game (the league is set up) and its fonts: what a fixed wait after page.goto stood for.
export async function loaded (page) {
	await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	await page.evaluate(() => document.fonts && document.fonts.ready.then(() => true));
}
// Kick-off is over: open play, the 3-2-1 countdown done and, with 3D wanted, three.js up with its first shot
// picked. What a fixed several-second wait after pressing Kick off stood for, without the spare seconds.
export async function kickedOff (page, { need3D = false } = {}) {
	await page.waitForFunction(w3 => { const F = window.__ff; return F && F.state === "play" && F.freeze <= 0 && (!w3 || (F.G3 && F.G3.renderer && F.G3.shot)); }, need3D, { timeout: 90000 });
}
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".mjs": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".bin": "application/octet-stream", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
// Fast in-process static server shared across all suites under tests/run.mjs (avoids spawning ~200 python3 processes).
export function startSharedServer () {
	const srv = http.createServer((req, res) => {
		const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
		const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
		const full = path.resolve(root, rel);
		if (!full.startsWith(root + path.sep) && full !== root) { res.writeHead(403); res.end(); return; }
		fs.readFile(full, (err, data) => {
			if (err) { res.writeHead(404); res.end("Not found"); return; }
			const ext = path.extname(full).toLowerCase();
			res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Content-Length": data.length, "Cache-Control": "no-cache" });
			res.end(data);
		});
	});
	return new Promise((resolve, reject) => {
		srv.once("error", reject);
		srv.listen(0, "127.0.0.1", () => {
			const { port } = srv.address();
			const stop = () => { try { srv.close(); } catch (e) { /* already closed */ } };
			process.once("exit", stop);
			resolve({ url: `http://127.0.0.1:${port}/index.html?test`, stop, close: stop });
		});
	});
}
export function serve (port) {
	if (process.env.FF_SERVER_URL) { return { url: process.env.FF_SERVER_URL, stop () {}, close () {} }; }
	port += Number(process.env.FF_PORT_SHIFT || 0);   // a second checkout running its checks at the same time picks another port
	// A port still held (a server left over from a crashed run, or another checkout's) would serve someone
	// else's build to this test: step on to the first free one instead.
	const free = q => spawnSync("python3", [ "-c", `import socket\ns=socket.socket()\ntry:\n    s.bind(("127.0.0.1", ${q}))\nexcept OSError:\n    raise SystemExit(1)` ]).status === 0;
	for (let k = 0; k < 40 && !free(port); k++) { port += 97; }
	// The server watches the test that started it and shuts down once that test is gone, however it ends
	// (finished, crashed, Ctrl+C, timeout or kill -9), so no server is ever left running after a test.
	const watch = `import functools, http.server, os, threading, time
ppid = os.getppid()
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=${JSON.stringify(root)})
s = http.server.ThreadingHTTPServer(("127.0.0.1", ${port}), h)
threading.Thread(target=s.serve_forever, daemon=True).start()
while os.getppid() == ppid:
    time.sleep(0.5)`;
	const server = spawn("python3", [ "-c", watch ], { stdio: "ignore" });
	server.unref();   // the server alone never keeps a finished test from exiting
	const stop = () => { try { server.kill(); } catch (e) { /* already gone */ } };
	process.once("exit", stop);   // and stop it straight away on a normal exit, without waiting for the watch
	// Wait (up to 10 s) until the server answers, so the first page.goto never races its start-up.
	spawnSync("python3", [ "-c", `import socket,time\nfor _ in range(200):\n    try:\n        socket.create_connection(("127.0.0.1", ${port}), 0.2).close(); break\n    except OSError: time.sleep(0.05)` ]);
	return { url: `http://127.0.0.1:${port}/index.html?test`, stop, close: stop };
}
// Playwright gives up on a click or a wait after 30 s. Several suites at once (and anything else the machine is
// doing) can stall a page that long while it loads three.js or builds a scene, so every page here waits up to
// FF_TIMEOUT ms (default 90 s) for an action. A check's own explicit timeout is left as it is.
const ACTION_TIMEOUT = Number(process.env.FF_TIMEOUT || 90000);
export const LAUNCH = { executablePath: CHROME, headless: true, args: [ "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required" ] };
// Under tests/run.mjs every suite shares one Chrome (FF_BROWSER_WS, its address): each gets its own contexts, and
// its close() only lets go of them. A suite run on its own starts its own Chrome as before.
export async function launch () {
	const ws = process.env.FF_BROWSER_WS;
	const browser = ws ? await chromium.connect(ws) : await chromium.launch(LAUNCH);
	const newContext = browser.newContext.bind(browser), newPage = browser.newPage.bind(browser);
	browser.newContext = async (...a) => { const ctx = await newContext(...a); ctx.setDefaultTimeout(ACTION_TIMEOUT); return ctx; };
	browser.newPage = async (...a) => { const page = await newPage(...a); page.setDefaultTimeout(ACTION_TIMEOUT); return page; };
	return browser;
}
export function tally () {
	let pass = 0, fail = 0;
	const check = (name, ok, detail = "") => { if (ok) { pass++; } else { fail++; } console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
	const done = () => { console.log(`\n${pass} passed, ${fail} failed`); return fail; };
	return { check, done };
}
// The sections under the pitch sit in tabs (the manager hub): open one before clicking or measuring inside it.
export const showTab = (page, name) => page.evaluate(n => document.getElementById(`tab-${n}`).click(), name);
