// Run: node tests/ux.mjs   Keyboard and menu basics: the kick-off card has focus, so Enter starts the match and Space
// never scrolls the pitch away; opening the menu mid-match pauses it; Pause and Subs only show while a match is on;
// a friendly's card offers the controls tutorial, and an unnamed side's team sheet reads as positions.
import { launch, serve, sleep, tally } from "./_env.mjs";
const server = serve(8853), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach", "1"); localStorage.removeItem("ff-tut-done"); sessionStorage.setItem("seeded", "1"); } } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton");
await sleep(400);
const card = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, learn: !document.getElementById("ovLearn").hidden, pause: !document.getElementById("pauseBtn").hidden, y: window.scrollY }));
check("the kick-off card has focus on its button", card.focus === "ovButton", JSON.stringify(card));
check("a friendly's card offers Learn the controls to a newcomer", card.learn, JSON.stringify(card));
check("no Pause button before kick-off", !card.pause, JSON.stringify(card));
await page.keyboard.press("Space"); await page.keyboard.press("ArrowDown"); await sleep(300);
// Space on the focused button starts the match; the page must not have scrolled either way.
await page.waitForFunction(() => window.__ff && window.__ff.state === "play", null, { timeout: 90000 });
check("Space started the match and the page did not scroll", (await page.evaluate(() => window.scrollY)) === card.y);
const sheet = await page.evaluate(() => [ ...document.querySelectorAll("#bcLineups li span") ].map(s => s.textContent));
check("the team sheet never says just Player", sheet.length > 0 && !sheet.includes("Player") && !sheet.includes("Keeper"), sheet.slice(0, 4).join(", "));
check("Pause and Subs show once the match is on", await page.evaluate(() => !document.getElementById("pauseBtn").hidden && !document.getElementById("subsBtn").hidden));
await page.click("#menuToggle"); await sleep(300);
check("opening the menu mid-match pauses it", (await page.evaluate(() => window.__ff.state)) === "paused");
const quick = () => page.evaluate(() => ({ team: document.querySelectorAll("#ovQuick .quick-row.team button").length, restShown: !document.querySelector("#ovQuick .quick-row.rest").hidden, more: document.querySelector("#ovQuick .quick-more").getAttribute("aria-expanded") }));
let qk = await quick();
check("the pause card shows the three team calls, with the other settings tucked away", qk.team === 3 && !qk.restShown && qk.more === "false", JSON.stringify(qk));
await page.click("#ovQuick .quick-more"); qk = await quick();
check("Settings opens the rest", qk.restShown && qk.more === "true", JSON.stringify(qk));
await page.click("#ovQuick .quick-row.rest button:nth-of-type(3)");   // Sound: toggles, the group stays open and the key stays on it
qk = await quick();
check("toggling a setting keeps the group open and focus on that button", qk.restShown && (await page.evaluate(() => document.activeElement && document.activeElement.dataset.k)) === "5", JSON.stringify(qk));
await page.click("#menuToggle"); await sleep(300);
await page.evaluate(() => { const F = window.__ff; for (let half = 0; half < 3 && F.state !== "full"; half++) { F.state = "play"; F.freeze = 0; F.timeLeft = 0.02; for (let i = 0; i < 400 && F.state === "play"; i++) { F.step(1); } } });
await sleep(300);
const end = await page.evaluate(() => ({ state: window.__ff.state, pause: !document.getElementById("pauseBtn").hidden, subs: !document.getElementById("subsBtn").hidden, board: !document.getElementById("bcBoard").hidden }));
check("the full-time card has no official's board left over (added time)", !end.board, JSON.stringify(end));
check("after full time Pause and Subs are gone", end.state === "full" && !end.pause && !end.subs, JSON.stringify(end));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
