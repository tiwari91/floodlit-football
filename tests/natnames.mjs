// Run: node tests/natnames.mjs   Names fit the country (04a): a Spaniard is not "G. Nyland".
// 1. The same luck gives the same game as before the names changed (the build of 4ed6a45, main before the names, read from git): the
//    same squads, ratings, ages, traits, tempers and looks, the same live match (score and every event, with each
//    name read back to the old one it stands for), the same season simulated after it and the same next season.
//    Only the names differ. (Skipped, with a note, where git or that commit is not to hand.)
// 2. Every man made up is named from his own country's list, and no squad has two men of one surname.
// 3. An old save (old names, the old fields) loads: your men whose names do not fit their country are renamed by id,
//    everything that names them follows, nothing else changes, a name you set yourself is kept, and the game plays on.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { launch, root, serve, tally, hostNoise } from "./_env.mjs";
const server = serve(8961), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const errs = [];
const watch = page => {
	page.on("pageerror", e => errs.push("pageerror: " + e.message));
	page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK|Failed to load resource/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });
};
// mulberry32 in place of Math.random, and a clock that only moves when read: the same run every time (as matchstats).
const SEEDED = s0 => {
	let s = s0 >>> 0; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; window.__ffReseed = n => { s = n >>> 0; };
	let fake = 0; performance.now = () => (fake += 0.01); Date.now = () => 1.7e12 + Math.floor(fake += 0.01);
	const t = setInterval(() => { if (window.__ff) { window.__ff.hold = true; window.requestAnimationFrame = () => 0; clearInterval(t); } }, 5);
};
const BASE = "4ed6a45";
let oldHtml = null;
try { oldHtml = execFileSync("git", [ "show", `${BASE}:index.html` ], { cwd: root, maxBuffer: 64 * 1024 * 1024 }).toString(); } catch (e) { oldHtml = null; }

// One run: a new career from seed 1, a live match on autopilot, the rest of the season simulated, the next season.
async function run (html) {
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await ctx.addInitScript(SEEDED, 4242);
	if (html) { await ctx.route(/\/index\.html(\?.*)?$/, r => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })); }
	const page = await ctx.newPage(); watch(page);
	await page.goto(URL); await page.waitForSelector("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ffReseed, null, { timeout: 90000 });
	const out = await page.evaluate(() => {
		const F = window.__ff, L = () => F.league;
		// What a man is, without his name: everything the game works out from it included.
		const who = p => (p ? [ p.pos, p.pac, p.sho, p.pas, p.def, F.driOf(p), F.phyOf(p), p.age, p.nat, p.trait, Math.round((p.pot || 0) * 10), p.contract, F.temperOf(p) ].join(",") : "-");
		const key = p => (p ? p.seedName || p.name : "");
		const snap = () => {
			const lg = L(), c = lg.club, s = { you: [], cpu: [], market: [], intl: [], staff: [], names: {}, keys: {} };
			const add = (list, arr, tag) => { arr.forEach((p, i) => { list.push(who(p)); s.names[`${tag}${i}`] = p && p.name; s.keys[`${tag}${i}`] = key(p); }); };
			add(s.you, [ ...c.squad, ...c.bench, ...(c.academy || []) ], "y");
			add(s.market, c.market || [], "m");
			for (const id of lg.members.filter(x => x !== 0)) { add(s.cpu, F.cpuSquad(id, F.getStr(id)), `c${id}.`); }
			if (typeof F.nationSquads === "function") { for (const n of F.nationSquads(lg)) { add(s.intl, n.xi.filter(e => e.gen).map(e => e.pl), `n${n.nat}.`); } }
			s.staff = (lg.staffPool || []).map(st => [ st.job, st.lvl, st.nat, st.style || "" ].join(","));
			s.budget = c.budget; s.round = lg.round; s.season = lg.season;
			s.table = F.standings().map(r => [ r.id, r.pts, r.gf, r.ga ].join(":")).join(" ");
			return s;
		};
		const a = snap();
		// A live match: from a known seed, stepped frame by frame on autopilot to full time.
		window.__ffReseed(777); F.hold = true; document.getElementById("ovButton").click();
		for (let i = 0; i < 20000 && F.state !== "play"; i++) { F.step(1); }
		window.__ffReseed(778); F.autoPilot = true;
		let steps = 0, stuck = 0, seen = 0;
		const onPitch = {};   // every man who was on, by his shown name: his hidden key (a substitute may go off again)
		while (steps < 60000 && F.state !== "full") {
			if (F.state === "half") { if (++stuck > 5) { const b = document.getElementById("ovButton"); if (b) { b.click(); } stuck = 0; } }
			F.step(1); steps++;
			if (F.matchLog.length !== seen || steps % 30 === 0) { seen = F.matchLog.length; for (const p of F.players || []) { if (p.name && p.seedName && p.name !== p.seedName) { onPitch[p.name] = p.seedName; } } }
		}
		const match = { state: F.state, steps, score: F.score.slice(), log: F.matchLog.map(e => ({ ...e })) };
		// Who each shown name in it stands for (only the new build gives a man a name other than his key).
		const map = {};   // shown name -> hidden key, for reading the match's words back
		for (const k of Object.keys(a.names)) { if (a.names[k] && a.names[k] !== a.keys[k]) { map[a.names[k]] = a.keys[k]; } }
		const b0 = snap();
		for (const k of Object.keys(b0.names)) { if (b0.names[k] && b0.names[k] !== b0.keys[k]) { map[b0.names[k]] = b0.keys[k]; } }
		window.__ffReseed(779); F.simSeasonAllTest();
		const b = snap();
		window.__ffReseed(780); F.nextSeasonTest();
		const c = snap();
		for (const s of [ b, c ]) { for (const k of Object.keys(s.names)) { if (s.names[k] && s.names[k] !== s.keys[k]) { map[s.names[k]] = s.keys[k]; } } }
		Object.assign(map, onPitch);   // (the men in this match win: two men elsewhere can share a shown name)
		const strip = s => ({ ...s, names: undefined, keys: undefined });
		return { a: strip(a), b: strip(b), c: strip(c), match, map, names: { a: a.names, c: c.names }, keys: a.keys };
	});
	await ctx.close();
	return out;
}

const now = await run(null);
if (!oldHtml) {
	console.log(`(no ${BASE} in git here: the same-game check against the old build is skipped)`);
} else {
	const old = await run(oldHtml);
	const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
	for (const t of [ "a", "b", "c" ]) {
		const label = { a: "a new career", b: "after a live match and the season simulated", c: "the next season" }[t];
		for (const k of [ "you", "cpu", "market", "intl", "staff" ]) {
			const i = now[t][k].findIndex((v, j) => v !== old[t][k][j]);
			check(`${label}: ${k} the same as before (${now[t][k].length} men)`, now[t][k].length === old[t][k].length && i < 0, i >= 0 ? `#${i}: ${now[t][k][i]} vs ${old[t][k][i]}` : "");
		}
		check(`${label}: budget, matchday and table the same`, same([ now[t].budget, now[t].round, now[t].season, now[t].table ], [ old[t].budget, old[t].round, old[t].season, old[t].table ]), `${now[t].table.slice(0, 60)} vs ${old[t].table.slice(0, 60)}`);
	}
	const m1 = now.match, m0 = old.match;
	check("the live match reaches full time in the same number of frames, with the same score", m1.state === "full" && m1.steps === m0.steps && same(m1.score, m0.score), `${m1.steps} ${m1.score} vs ${m0.steps} ${m0.score}`);
	// Every event: the same minute, side and kind, and the same words once each name is read back to the old one.
	const names = Object.keys(now.map).sort((x, y) => y.length - x.length);
	const back = t => names.reduce((s, n) => s.split(n).join(now.map[n]), t);
	const diff = m1.log.findIndex((e, i) => !m0.log[i] || e.min !== m0.log[i].min || e.team !== m0.log[i].team || e.kind !== m0.log[i].kind || back(e.text) !== m0.log[i].text);
	check(`the same ${m0.log.length} events in the live match, word for word under the old names`, m1.log.length === m0.log.length && diff < 0, diff >= 0 ? `#${diff}: ${JSON.stringify(m1.log[diff])} vs ${JSON.stringify(m0.log[diff])}` : "");
	check("the names did change", Object.keys(now.map).length > 50, `${Object.keys(now.map).length} renamed`);
}
// 2. Every man made up fits his country, and no squad has two men of one surname.
{
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	const page = await ctx.newPage(); watch(page);
	await page.goto(URL); await page.waitForSelector("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ff.fitsNat, null, { timeout: 90000 });
	const fit = () => page.evaluate(() => {
		const F = window.__ff, lg = F.league, c = lg.club, bad = [], dup = [];
		const look = (where, list, full) => {
			const seen = new Set();
			for (const p of list) {
				if (!p) { continue; }
				if (!F.fitsNat(p.name, p.nat)) { bad.push(`${where}: ${p.name} (${p.nat})`); }
				if (full ? !/^\S+ \S/.test(p.name) || /^\S\. /.test(p.name) : !/^\S\. \S/u.test(p.name)) { bad.push(`${where}: ${p.name} is not shaped as ${full ? "a full name" : "an initial and a surname"}`); }
				const s = F.surnameOf(p.name);
				if (!full && seen.has(s)) { dup.push(`${where}: ${s}`); }
				seen.add(s);
			}
		};
		look("you", [ ...c.squad, ...c.bench ]);
		look("academy", c.academy || []);
		look("market", (c.market || []).filter(p => !Number.isInteger(p.cpuClub)));
		let cpu = 0;
		for (let id = 1; id < F.TEAMS.length; id++) { if (F.TEAMS[id]) { const sq = F.cpuSquad(id, F.getStr(id)); cpu += sq.length; look(`club ${id}`, lg.cpuIn && lg.cpuIn[id] ? [] : sq); } }
		let intl = 0;
		for (const n of F.nationSquads(lg)) { const gen = n.xi.filter(e => e.gen).map(e => e.pl); intl += gen.length; look(`${n.nat} stand-ins`, gen); }
		look("coaches", F.staffCands() || [], true);
		const mgr = Object.keys(F.NATIONS).map(n => ({ name: F.intlManager(n), nat: n }));
		look("national managers", mgr, true);
		// Youngsters of every country, the way the academy makes them.
		const kids = [];
		for (const n of Object.keys(F.NATIONS)) { for (let k = 0; k < 8; k++) { kids.push(F.genPlayer([ "gk", "def", "mid", "fwd" ][k % 4], 55, null, Math.random, { nat: n })); } }
		const kidsBad = kids.filter(p => !F.fitsNat(p.name, p.nat)).map(p => `${p.name} (${p.nat})`);
		return { bad, dup, cpu, intl, kids: kids.length, kidsBad, seeds: [ ...c.squad, ...c.bench ].filter(p => p.seedName && p.seedName !== p.name).length };
	});
	let r = await fit();
	check("a new career: every name fits the man's country (your squad, academy, market, every club, stand-ins, coaches, national managers)", r.bad.length === 0 && r.cpu > 200 && r.intl > 50, r.bad.slice(0, 4).join("; "));
	check("a new career: no squad has two men of one surname", r.dup.length === 0, r.dup.slice(0, 4).join("; "));
	check(`youngsters of every country fit it (${r.kids})`, r.kidsBad.length === 0, r.kidsBad.slice(0, 4).join("; "));
	check("your men keep their old name as the hidden key", r.seeds > 10, `${r.seeds}`);
	await page.evaluate(() => { const F = window.__ff; F.simSeasonAllTest(); F.nextSeasonTest(); });
	r = await fit();
	check("a season on (signings, youth intake, a new season's squads): every name still fits", r.bad.length === 0, r.bad.slice(0, 4).join("; "));
	// Edit mode: a name you give a player is his, through a save and a reload; his trait, temper and looks stay.
	const ed = await page.evaluate(() => {
		const F = window.__ff, lg = F.league, pl = lg.club.squad[3], before = [ pl.trait, F.temperOf(pl), F.driOf(pl), F.phyOf(pl) ].join(",");
		const res = F.editPlayer(lg, "you", 3, { name: "Zeb Quarrington" });
		F.saveLeague();
		return { ok: !!(res && res.ok !== false && !res.error), id: pl.id, name: pl.name, before, after: [ pl.trait, F.temperOf(pl), F.driOf(pl), F.phyOf(pl) ].join(",") };
	});
	await page.reload(); await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	const ed2 = await page.evaluate(id => { const pl = [ ...window.__ff.league.club.squad, ...window.__ff.league.club.bench ].find(p => p.id === id); return pl ? pl.name : null; }, ed.id);
	check("a name set in edit mode is kept through a save and a reload", ed.ok && ed.name === "Zeb Quarrington" && ed2 === "Zeb Quarrington", `${ed.name} / ${ed2}`);
	check("renaming him in edit mode leaves his trait, temper, dribbling and physical as they were", ed.before === ed.after, `${ed.before} vs ${ed.after}`);
	await ctx.close();
}

// 3. An old save (made by the build before the names) loads: your men are renamed only where it is safe.
if (oldHtml) {
	const ctx0 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await ctx0.route(/\/index\.html(\?.*)?$/, r => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: oldHtml }));
	const p0 = await ctx0.newPage(); watch(p0);
	await p0.goto(URL); await p0.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	// Half a season on the old build; what each of your men is, there.
	const made = await p0.evaluate(() => {
		const F = window.__ff; F.simSeasonTest(); F.saveLeague();
		const lg = F.league, c = lg.club, all = [ ...c.squad, ...c.bench ];
		const who = p => [ p.pos, p.pac, p.sho, p.pas, p.def, F.driOf(p), F.phyOf(p), p.age, p.nat, p.trait, p.contract, F.temperOf(p) ].join(",");
		const cpu = lg.members.filter(id => id !== 0).map(id => F.cpuSquad(id, F.getStr(id)).map(p => p.name).join(","));
		return { save: localStorage.getItem("ff-league"), who: Object.fromEntries([ ...all, ...(c.academy || []) ].map(p => [ p.id, who(p) ])), names: Object.fromEntries(all.map(p => [ p.id, p.name ])), ids: all.map(p => p.id), cpu };
	});
	// Then records that name your men (written into the save as the game writes them): a bid by id, one from before
	// ids (by name only), a dressing-room issue, the assistant's list; and a man whose old-looking name you set yourself.
	{
		const src = fs.readFileSync(path.join(root, "src/game/04a-names.js"), "utf8");
		const hashStr = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h = Math.imul(h ^ t.charCodeAt(i), 16777619); } return h >>> 0; };
		const { fitsNat } = new Function("hashStr", "seedOf", "league", `${src}; return { fitsNat };`)(hashStr, p => String(p.seedName || p.name), null);
		const lg = JSON.parse(made.save), all = [ ...lg.club.squad, ...lg.club.bench ];
		const unfit = all.filter(p => /^[A-Z]\. \S+$/.test(p.name) && !fitsNat(p.name, p.nat));
		const [ byId, byName, userSet, inDrama ] = unfit;
		userSet.orig = { name: "A. Smith" };   // (you renamed "A. Smith" to the name he has now)
		lg.bidsIn = [ { id: byId.id, name: byId.name, club: lg.members[1], fee: 1 }, { name: byName.name, club: lg.members[2], fee: 1 } ];
		lg.drama = lg.drama || {}; lg.drama.issues = [ ...(lg.drama.issues || []).slice(0, 4), { id: 990, kind: "dropped", name: inDrama.name, pid: inDrama.id, text: `${inDrama.name} wants to play` } ];
		lg.assistShort = { names: [ byId.name ], ids: [ byId.id ] };
		Object.assign(made, { save: JSON.stringify(lg), byId: byId.id, byName: byName.id, userSet: userSet.id, inDrama: inDrama.id, unfit: unfit.length });
	}
	await ctx0.close();
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
	await ctx.addInitScript(save => { if (!sessionStorage.getItem("ff-old-in")) { localStorage.setItem("ff-league", save); sessionStorage.setItem("ff-old-in", "1"); } }, made.save);
	const page = await ctx.newPage(); watch(page);
	await page.goto(URL); await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ff.fitsNat, null, { timeout: 90000 });
	const got = await page.evaluate(m => {
		const F = window.__ff, lg = F.league, c = lg.club, all = [ ...c.squad, ...c.bench ];
		const who = p => [ p.pos, p.pac, p.sho, p.pas, p.def, F.driOf(p), F.phyOf(p), p.age, p.nat, p.trait, p.contract, F.temperOf(p) ].join(",");
		const by = id => [ ...all, ...(c.academy || []) ].find(p => p.id === id);
		const renamed = all.filter(p => p.name !== m.names[p.id]);
		return {
			ids: all.map(p => p.id), whoSame: [ ...all, ...(c.academy || []) ].filter(p => m.who[p.id] && m.who[p.id] !== who(p)).map(p => `${p.name}: ${who(p)} vs ${m.who[p.id]}`),
			renamed: renamed.length, renamedFit: renamed.every(p => F.fitsNat(p.name, p.nat) && p.seedName === m.names[p.id]),
			unfitLeft: all.filter(p => !F.fitsNat(p.name, p.nat) && p.name === m.names[p.id] && ![ m.byName, m.userSet ].includes(p.id)).map(p => `${p.name} (${p.nat})`),
			byId: by(m.byId).name, byIdOld: m.names[m.byId], bid: lg.bidsIn.find(b => b.id === m.byId).name, short: lg.assistShort && lg.assistShort.names[0],
			byName: by(m.byName).name, byNameOld: m.names[m.byName], userSet: by(m.userSet).name,
			drama: (lg.drama.issues.find(i => i.id === 990) || {}).name, dramaMan: by(m.inDrama).name,
			natNames: lg.natNames, news: lg.news, staff: (lg.staffPool || []).map(s => [ s.name, s.nat, F.fitsNat(s.name, s.nat) ]),
			cpu: lg.members.filter(id => id !== 0).map(id => F.cpuSquad(id, F.getStr(id)).map(p => p.name).join(","))
		};
	}, made);
	check("an old save loads with the same men, in the same places, by the same ids", JSON.stringify(got.ids) === JSON.stringify(made.ids));
	check("each of your men is the same man (ratings, age, country, trait, contract, temper)", got.whoSame.length === 0, got.whoSame.slice(0, 2).join("; "));
	check(`your men whose names did not fit are renamed to fit, the old name kept as the hidden key (${made.unfit} did not)`, got.renamed > 3 && got.renamedFit && got.unfitLeft.length === 0, `${got.renamed} renamed; left: ${got.unfitLeft.join(", ")}`);
	check("a bid, the assistant's list and a dressing-room issue that name him by id follow the new name", got.byId !== got.byIdOld && got.bid === got.byId && got.short === got.byId && got.drama === got.dramaMan, `${got.byIdOld} -> ${got.byId}; bid ${got.bid}; list ${got.short}; issue ${got.drama} / ${got.dramaMan}`);
	check("a man named by an old record without his id keeps his name (nothing loses him)", got.byName === got.byNameOld, `${got.byNameOld} -> ${got.byName}`);
	check("a name you set yourself is kept", got.userSet === made.names[made.userSet], `${made.names[made.userSet]} -> ${got.userSet}`);
	check("the news says names now fit", /Names now fit/.test(got.news || ""), (got.news || "").slice(-120));
	check("coaches on the shortlist fit their country", got.staff.every(s => s[2]), got.staff.filter(s => !s[2]).map(s => s[0]).join(", "));
	check("this season the other clubs keep the names they had (form and awards race still match them)", got.natNames === 0 && JSON.stringify(got.cpu) === JSON.stringify(made.cpu));
	// It plays on: the rest of the season, a reload (no second renaming), the next season (the other clubs' names fit).
	const later = await page.evaluate(() => { const F = window.__ff; F.simSeasonAllTest(); F.saveLeague(); return { round: F.league.round, names: [ ...F.league.club.squad, ...F.league.club.bench ].map(p => p.name).join(",") }; });
	await page.reload(); await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club, null, { timeout: 90000 });
	const again = await page.evaluate(() => { const F = window.__ff, lg = F.league; const names = [ ...lg.club.squad, ...lg.club.bench ].map(p => p.name).join(","); F.nextSeasonTest(); const bad = lg.members ? F.league.members.filter(id => id !== 0).flatMap(id => F.cpuSquad(id, F.getStr(id))).filter(p => !F.fitsNat(p.name, p.nat)).length : -1; return { names, natNames: F.league.natNames, season: F.league.season, bad }; });
	check("the season plays out and a reload renames nobody again", later.round > 30 && again.names === later.names, `round ${later.round}`);
	check("the next season: the other clubs' men fit their country too", again.natNames === 1 && again.season === 2 && again.bad === 0, `natNames ${again.natNames}, season ${again.season}, unfit ${again.bad}`);
	await ctx.close();
}
console.log(errs.length ? `errors: ${errs.slice(0, 5).join(" | ")}` : "");
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await browser.close();
server.stop();
process.exit(done() ? 1 : 0);
