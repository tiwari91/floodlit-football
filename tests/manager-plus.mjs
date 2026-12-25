// Phase 1 manager upgrades: B-team/U21, assistant archetypes & switching, Youth XI & philosophy, international duty refusal.
import { launch, serve, tally, hostNoise } from "./_env.mjs";

const server = serve(8801), URL = server.url;
const { check, done } = tally();
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
page.on("console", m => { if (m.type() === "error" && !hostNoise(m.text()) && !/ERR_NETWORK/.test(m.text())) { errs.push(m.text().slice(0, 160)); } });

try {
	await page.goto(URL);
	await page.waitForSelector("#ovButton");
	await page.waitForFunction(() => window.__ff && window.__ff.league && window.__ff.league.club && window.__ff.ensureBTeam, null, { timeout: 60000 });

	// 1. Assistant manager archetypes, switching, refresh shortlist
	const asst = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league;
		lg.club.budget = 20;
		ff.refreshAssistPool();
		const cands = lg.staffPool.filter(c => c.job === "assistant");
		const styles = new Set(cands.map(c => c.style));
		const first = cands[0], second = cands[1];
		ff.hireStaff(first);
		const s1 = ff.clubAssistStyle(lg.club);
		const name1 = lg.club.staff.assistant.name;
		ff.hireStaff(second);
		const s2 = ff.clubAssistStyle(lg.club);
		const name2 = lg.club.staff.assistant.name;
		return { count: cands.length, styles: styles.size, s1, s2, switched: name1 !== name2 };
	});
	check("Assistant pool has all 4 archetypes and allows switching assistants", asst.count === 4 && asst.styles === 4 && asst.switched && asst.s1 !== asst.s2, JSON.stringify(asst));

	// 2. B-Team / U21: weekly simulation, scouting own & rival B-teams, 1-match call-up & return
	const bteam = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league;
		lg.club.budget = 20;
		const bt0 = ff.ensureBTeam(lg.club).length;
		const res = ff.simBTeamWeek({ opp: 1 });
		const own = ff.scoutBTeam("own");
		const riv = ff.scoutBTeam("rival");
		const signed = ff.signBTeamFind(0);
		const bt1 = lg.club.bTeam.length;
		const kid = lg.club.bTeam[0];
		const called = ff.callUpBTeam(kid.id);
		const onBench = lg.club.bench.some(p => p.id === kid.id && p.bCallup);
		const returned = ff.returnBTeamCallups();
		const backInB = lg.club.bTeam.some(p => p.id === kid.id && !p.bCallup);
		return { bt0, res: !!res, own: !!own, riv: !!riv, signed, bt1, called, onBench, returned, backInB };
	});
	check("B-Team simulates fixtures, scouts own & rival B-teams, signs find, and handles 1-match call-up & return",
		bteam.bt0 >= 6 && bteam.res && bteam.own && bteam.riv && bteam.signed && bteam.bt1 === bteam.bt0 + 1 && bteam.called && bteam.onBench && bteam.returned === 1 && bteam.backInB, JSON.stringify(bteam));

	// 3. Youth-Only XI & Play the Kids philosophy
	const youth = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league;
		const philOn = ff.setYouthPhilosophy(true);
		const res = ff.pickYouthXI(21);
		return { philOn, avgAge: res.avgAge, u21: res.u21, pulled: res.pulled, youthBtn: !!document.getElementById("youthPick") };
	});
	check("Pick Youth XI fills the side with young players (pulling B-team kids as needed) and toggles Play the Kids",
		youth.philOn && youth.u21 >= 5 && youth.youthBtn && youth.avgAge <= 23.5, JSON.stringify(youth));

	// 4. International duty: Release / 45m cap / Refuse excludes player from intlPool and applies effects
	const intl = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league;
		const calls = ff.clubIntlCallups(lg);
		if (!calls.length) { return { empty: true }; }
		const target = calls[0].pl;
		const inPoolBefore = ff.intlPool(lg).some(e => e.pl.id === target.id);
		ff.setIntlDuty(target.id, "refuse");
		const refused = ff.isIntlRefused(target, lg);
		const inPoolAfter = ff.intlPool(lg).some(e => e.pl.id === target.id);
		const moraleBefore = target.morale;
		const notes = ff.applyClubIntlDuty(lg);
		const moraleAfter = target.morale;
		ff.setIntlDuty(target.id, "cap45");
		return { count: calls.length, inPoolBefore, refused, inPoolAfter, dropped: moraleAfter < moraleBefore, notes: notes.length };
	});
	check("International duty refusal removes player from national pool and applies fresh/morale trade-off",
		!intl.empty && intl.inPoolBefore && intl.refused && !intl.inPoolAfter && intl.dropped && intl.notes > 0, JSON.stringify(intl));

	// 4b. The duty list: sorted by country then rating, one click sets everyone, an injured man has no buttons,
	// the per-row buttons work, and the kit designer's pickers sit on their own line.
	const duty = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league;
		const calls = ff.clubIntlCallups(lg);
		if (calls.length < 2) { return { few: calls.length }; }
		const sorted = calls.every((c, i) => !i || calls[i - 1].nation < c.nation || (calls[i - 1].nation === c.nation && ff.ovrOf(calls[i - 1].pl) >= ff.ovrOf(c.pl)));
		const keys = calls.map(c => ff.keyOf(c.pl));
		const n = ff.setIntlDutyAll(keys, "refuse");
		const allKept = ff.clubIntlCallups(lg).every(c => c.decision === "refuse");
		ff.setIntlDutyAll(keys, "release");
		const hurt = calls[calls.length - 1].pl, injWas = hurt.inj;
		hurt.inj = 2;
		ff.renderLeague(); ff.renderManagerPlus && ff.renderManagerPlus();
		const rows = [ ...document.querySelectorAll(".intl-duty-list li") ];
		const hurtRow = rows.find(li => li.querySelector("b")?.textContent === hurt.name);
		const hurtNoBtn = !!hurtRow && !hurtRow.querySelector("button") && /Injured/.test(hurtRow.textContent);
		const allBtns = document.querySelector(".intl-duty-all").querySelectorAll("button").length;
		const first = rows.find(li => li.querySelector("button"));
		first.querySelectorAll(".mp-seg button")[1].click();
		const firstName = first.querySelector("b").textContent;
		const rowClick = ff.clubIntlCallups(lg).find(c => c.pl.name === firstName).decision === "cap45";
		hurt.inj = injWas;
		const kit = document.querySelector(".upgrades li.kit-designer");
		const kitFlex = kit ? getComputedStyle(kit).flexDirection === "column" : null;
		return { count: calls.length, sorted, n, allKept, hurtNoBtn, allBtns, rowClick, kitFlex };
	});
	check("International duty list: by country then rating, set-all buttons, injured man shown without choices, row buttons work; kit row laid out on its own lines",
		!duty.few && duty.sorted && duty.n === duty.count && duty.allKept && duty.hurtNoBtn && duty.allBtns === 3 && duty.rowClick && duty.kitFlex !== false, JSON.stringify(duty));

	// 5. Let assistant manage a match cleanly
	const deleg = await page.evaluate(() => {
		const ff = window.__ff;
		ff.readyTest();
		const r0 = ff.league.round;
		const ok = ff.letAssistantManage();
		const r1 = ff.league.round;
		return { ok, advanced: r1 === r0 + 1 };
	});
	check("Let assistant manage runs the match and advances the round", deleg.ok && deleg.advanced, JSON.stringify(deleg));

	// 6. Phase 2: Pre-match opposition scout report & medical red-zone warnings
	const prep = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league;
		ff.readyTest();
		const report = ff.preMatchScoutReport();
		lg.club.squad[0].fit = 55;
		const red = ff.medicalRedZone(lg.club);
		const note = ff.medicalRedZoneNote(lg.club);
		lg.club.squad[0].fit = 95;
		return { report, hasReport: report.startsWith("Scout report:"), redCount: red.length, hasRedNote: /Medical red zone/.test(note) };
	});
	check("Pre-match scout report and medical red-zone warning generate actionable guidance",
		prep.hasReport && prep.redCount >= 1 && prep.hasRedNote, JSON.stringify(prep));

	// 7. Phase 2: Live touchline shout & cooldown
	const shout = await page.evaluate(() => {
		const ff = window.__ff;
		document.getElementById("ovButton").click();
		ff.resetShoutCooldown();
		const first = ff.touchlineShout("encourage");
		const blocked = ff.touchlineShout("demand");
		return { hasSelect: !!document.getElementById("shoutSel"), firstOk: !!(first && first.amt > 0), cooldownWorks: blocked === null };
	});
	check("Live touchline shout fires during play and respects cooldown",
		shout.hasSelect && shout.firstOk && shout.cooldownWorks, JSON.stringify(shout));

	// 8. Phase 3: Loan recall, sell-on & buy-back clauses, and player promises
	const p3 = await page.evaluate(() => {
		const ff = window.__ff, lg = ff.league, c = lg.club;
		c.budget = 25;
		// Loan recall: simulate a loaned-out youngster and recall him
		const loanKid = c.bTeam[0] || c.bench[0];
		c.loanedOut = [ { pl: { ...loanKid, id: "loan_test_1", name: "L. Recall" }, to: 1, back: lg.season + 1 } ];
		const recalled = ff.recallLoan("loan_test_1");
		const backOnBench = c.bench.some(p => p.id === "loan_test_1");

		// Sell with buy-back clause, then exercise buy-back
		const seller = c.bench.find(p => p.id === "loan_test_1") || c.bench[0];
		const cl = ff.sellWithClause(seller.id, "buyback");
		const hasClause = ff.ensureClauses(c).some(x => x.id === cl.id);
		const boughtBack = ff.exerciseBuyBack(cl.id);
		const returnedBench = c.bench.some(p => p.name === seller.name);

		// Player promise: make promise, fulfill via 2 starts
		const pTarget = c.squad[2];
		const m0 = pTarget.morale;
		const pr = ff.makePromise(pTarget.id, "starts");
		const m1 = pTarget.morale;
		ff.tickPromises(new Set([ pTarget.id ]));
		const notes = ff.tickPromises(new Set([ pTarget.id ]));
		const fulfilled = notes.some(n => /Promise kept/.test(n));
		return { recalled, backOnBench, hasClause, boughtBack, returnedBench, prOk: !!pr, lifted: m1 > m0, fulfilled };
	});
	check("Phase 3: Loan recall, buy-back clause & re-signing, and player promises work end-to-end",
		p3.recalled && p3.backOnBench && p3.hasClause && p3.boughtBack && p3.returnedBench && p3.prOk && p3.lifted && p3.fulfilled, JSON.stringify(p3));

	// 9. UI cards render on Squad, Club, and matchday overlay
	const ui = await page.evaluate(() => {
		window.__ff.renderLeague();
		return {
			bteamCard: !!document.querySelector(".lg-bteam"),
			intlCard: !!document.querySelector(".lg-intlduty"),
			phase3Card: !!document.querySelector(".lg-phase3"),
			youthPick: !!document.getElementById("youthPick"),
			youthPhil: !!document.getElementById("youthPhil"),
			ovAssist: !!document.getElementById("ovAssist")
		};
	});
	check("Manager Plus UI elements render on Squad, Club, and matchday overlay",
		ui.bteamCard && ui.intlCard && ui.phase3Card && ui.youthPick && ui.youthPhil && ui.ovAssist, JSON.stringify(ui));

	check("no console errors", errs.length === 0, errs.join(" | "));
} finally {
	await browser.close();
	server.close();
}
process.exit(done() ? 1 : 0);
