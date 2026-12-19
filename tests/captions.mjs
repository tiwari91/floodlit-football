// Run: node tests/captions.mjs   The commentator's line at the top of the pitch and the small word under the score bug
// ("OLÉ · 7 PASSES", "VALENCIA WOBBLING") are big enough to read on a desktop screen (they were 14 and 11 px at any
// width, small on a wide window), they grow with the window, and they stay clear of the score bug and of the camera,
// match info and menu buttons. On a phone the line still sits low over the pitch, inside the screen.
import { launch, serve, tally, kickedOff, OUT } from "./_env.mjs";
const server = serve(8867), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const errs = [];
async function measure (viewport, extra = {}) {
	const ctx = await browser.newContext({ viewport, ...extra });
	await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-diff", "normal"); localStorage.setItem("ff-mode", "friendly"); } catch (e) { /* none */ } });
	const page = await ctx.newPage();
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	await page.goto(server.url, { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
	await kickedOff(page);
	const r = await page.evaluate(async () => {
		const F = window.__ff, $ = id => document.getElementById(id);
		F.hold = true;
		// A long call, so the line wraps the way the longest ones do, and the momentum word under the bug.
		F.commReset(); F.moment("near", F.outfield(0)[2]);
		const t0 = performance.now();
		while (($("commLine").hidden || getComputedStyle($("commLine")).display === "none") && performance.now() - t0 < 8000) { await new Promise(r => setTimeout(r, 50)); }
		$("commText").textContent = "Here they come! Iniesta on the charge, and the whole ground is up on its feet now";
		const bm = $("bugMood"); bm.hidden = false; bm.textContent = "Valencia wobbling"; bm.className = "bugmood away";
		await Promise.race([ Promise.all($("commLine").getAnimations().map(a => a.finished)), new Promise(r => setTimeout(r, 4000)) ]).catch(() => {});   // where it settles, not mid slide-in
		const box = el => { if (!el || el.hidden || getComputedStyle(el).display === "none") { return null; } const b = el.getBoundingClientRect(); return b.width > 0 ? { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) } : null; };
		const meets = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
		const lu = $("bcLineups"), luHid = lu.hidden; lu.hidden = false;   // the line-ups card at kick-off, under the line
		const comm = box($("commLine")), bug = box($("scoreBug")), mood = box(bm), wrap = box($("pitchwrap")), lineups = box(lu);
		lu.hidden = luHid;
		const buttons = [ "camToggle", "mcToggle", "menuToggle" ].map(id => [ id, box($(id)) ]).filter(e => e[1]);
		return {
			commPx: parseFloat(getComputedStyle($("commText")).fontSize), whoPx: $("commWho") ? parseFloat(getComputedStyle($("commWho")).fontSize) : null, moodPx: parseFloat(getComputedStyle(bm).fontSize),
			comm, bug, mood, wrap, hitLineups: meets(comm, lineups), buttons: buttons.map(e => e[0]), hitButtons: buttons.filter(e => meets(comm, e[1])).map(e => e[0]), hitBug: meets(comm, bug) || meets(comm, mood),
			inside: !!(comm && wrap && comm.l >= wrap.l && comm.r <= wrap.r && comm.t >= wrap.t && comm.b <= wrap.b)
		};
	});
	return { r, page, ctx };
}
{
	const { r, page, ctx } = await measure({ width: 1600, height: 900 });
	await page.locator("#pitchwrap").screenshot({ path: `${OUT}/captions-1600.png` });
	check("1600 x 900: the commentary line is at least 15 px", r.commPx >= 15, JSON.stringify(r));
	check("1600 x 900: the word under the score bug is at least 12 px", r.moodPx >= 11.9, JSON.stringify(r));
	check("1600 x 900: the commentary line covers none of the buttons at the top right", r.comm && r.buttons.length >= 2 && !r.hitButtons.length, JSON.stringify(r));
	check("1600 x 900: nor the score bug or the word under it", r.comm && r.mood && !r.hitBug, JSON.stringify(r));
	check("1600 x 900: nor the line-ups card shown at kick-off", r.comm && !r.hitLineups, JSON.stringify(r));
	await ctx.close();
}
{
	const { r, ctx } = await measure({ width: 1280, height: 720 });
	check("1280 x 720: still clear of the buttons, the score bug and the line-ups", r.comm && !r.hitButtons.length && !r.hitBug && !r.hitLineups, JSON.stringify(r));
	await ctx.close();
}
{
	const { r, ctx } = await measure({ width: 1920, height: 1080 });
	check("1920 x 1080: bigger again, and still clear of the buttons, the score bug and the line-ups", r.commPx >= 17 && r.comm && !r.hitButtons.length && !r.hitBug && !r.hitLineups, JSON.stringify(r));
	await ctx.close();
}
{
	const { r, page, ctx } = await measure({ width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
	await page.screenshot({ path: `${OUT}/captions-phone.png` });
	check("phone (390 wide): the line is readable and inside the pitch", r.commPx >= 11 && r.commPx <= 14 && r.inside, JSON.stringify(r));
	await ctx.close();
}
check("no page errors", !errs.length, errs.join(" | "));
await browser.close();
process.exit(done() ? 1 : 0);
