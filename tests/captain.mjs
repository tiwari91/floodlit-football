// Run: node tests/captain.mjs   (naming your club captain: the select, the badge, the fallback, a reload, the 3D armband)
import { launch, serve, tally, loaded, kickedOff, showTab } from "./_env.mjs";
const server = serve(8811), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(URL); await page.waitForSelector("#ovButton"); await loaded(page);

// The select lists your outfielders; picking one (not the automatic choice) makes him captain, by id.
const pick = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club; delete c.capt; F.renderLeague();
	const auto = F.clubCaptain(c), xi = F.slotsFor(F.league.fmt).map(i => c.squad[i]).filter(p => p && p.pos !== "gk" && !(p.inj > 0) && !(p.ban > 0));
	const other = xi.find(p => p !== auto);
	const sel = document.getElementById("clubCapt");
	if (!sel || !other) { return { sel: !!sel }; }
	sel.value = other.id || other.name; sel.dispatchEvent(new Event("change"));
	const now = F.clubCaptain(c), badge = [ ...document.querySelectorAll("#sqBody .capt") ].map(b => b.closest("td").querySelector(".pick").textContent);
	return { sel: true, auto: auto && auto.name, other: other.name, now: now && now.name, stored: c.capt, byId: c.capt === (other.id || other.name), badge, opts: sel.options.length, title: document.querySelector("#sqBody .capt") && document.querySelector("#sqBody .capt").title };
});
check("the line-up has a captain select", pick.sel && pick.opts > 5, JSON.stringify(pick));
check("picking a man makes him captain, stored by id", pick.now === pick.other && pick.now !== pick.auto && pick.byId, JSON.stringify(pick));
check("the C badge moves to him and says it is your choice", pick.badge.length === 1 && pick.badge[0] === pick.other && /your choice/.test(pick.title), JSON.stringify(pick));

// He keeps it across a reload.
await page.reload(); await page.waitForSelector("#ovButton"); await loaded(page);
const re = await page.evaluate(() => { const F = window.__ff, c = F.league.club, k = F.clubCaptain(c); return { stored: c.capt, now: k && k.name, sel: document.getElementById("clubCapt") && document.getElementById("clubCapt").value }; });
check("the choice survives a reload", re.now === pick.other && re.sel === re.stored && !!re.stored, JSON.stringify(re));

// Injured, banned, dropped or sold: the armband falls back to the automatic pick, and comes back when he does.
const fb = await page.evaluate(() => {
	const F = window.__ff, c = F.league.club, me = [ ...c.squad, ...c.bench ].find(p => (p.id || p.name) === c.capt), out = {};
	const autoNow = () => { const k = c.capt; delete c.capt; const a = F.clubCaptain(c); c.capt = k; return a; };
	me.inj = 2; out.inj = F.clubCaptain(c) !== me && F.clubCaptain(c) === autoNow();
	F.renderLeague(); out.note = (document.querySelector("#lineup .capt-note") || {}).textContent || "";
	me.inj = 0; me.ban = 1; out.ban = F.clubCaptain(c) !== me; me.ban = 0;
	const i = c.squad.indexOf(me), j = 0, b = c.bench[j]; c.squad[i] = b; c.bench[j] = me;   // dropped to the bench
	out.dropped = F.clubCaptain(c) !== me && !!F.clubCaptain(c);
	c.squad[i] = me; c.bench[j] = b; out.back = F.clubCaptain(c) === me;
	const keep = c.capt; c.capt = "no-such-player"; out.sold = !!F.clubCaptain(c); c.capt = keep;   // sold: his id is in nobody's shirt
	c.capt = keep; me.pos === "gk" || 0;
	return out;
});
check("injured, he loses the armband to the automatic pick (with a note)", fb.inj && /injured/.test(fb.note), JSON.stringify(fb));
check("banned or dropped, he loses it too; back in the side, he has it again", fb.ban && fb.dropped && fb.back, JSON.stringify(fb));
check("a captain who has left the club falls back to the automatic pick", fb.sold, JSON.stringify(fb));
// "Best form" clears the choice.
const clr = await page.evaluate(() => { const F = window.__ff, c = F.league.club, s = document.getElementById("clubCapt"), was = c.capt; s.value = ""; s.dispatchEvent(new Event("change")); const out = { cleared: !("capt" in c) }; c.capt = was; F.saveLeague(); F.renderLeague(); return out; });
check("'best form' goes back to the automatic pick", clr.cleared, JSON.stringify(clr));

// In a match the 3D armband is on your man.
await page.click("#ovButton"); await kickedOff(page, { need3D: true });
await page.waitForFunction(() => window.__ff.capt3D() && window.__ff.capt3D()[0], null, { timeout: 30000 }).catch(() => {});
const m = await page.evaluate(() => { const F = window.__ff, c = F.league.club, me = [ ...c.squad, ...c.bench ].find(p => (p.id || p.name) === c.capt); return { band: F.capt3D(), me: me && me.name }; });
check("in a match your captain wears the armband in 3D", m.band && m.band[0] === m.me, JSON.stringify(m));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close(); server.stop();
process.exit(done() ? 1 : 0);
