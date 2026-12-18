	/* ---------- the assistant's word on your team before kick-off ----------
	   With the assistant on, the matchday card carries his warnings about the side you picked: a man out of
	   position (and who on the bench could play there), a man out of form or unhappy (the fans get on the back of
	   a man having a bad night: 37c), the captain you named left out, a bench with no keeper or too many, and a
	   starter who is injured or banned. Tired starters already have their own line on the card (17). Only words:
	   nothing here stops the kick-off. */
	const WARN = { FORM: 6, MORALE: 35, MAX_GK: 2, SHOW: 3 };
	const WARN_WHERE = { gk: "in goal", def: "in defence", mid: "in midfield", fwd: "up front" };
	// The warnings, most serious first. xi: [ { pl, role } ] (role: the position of his place in the shape);
	// bench: everyone else who could come on; capt: the id of the captain you named (c.capt), or "".
	function teamWarnings (xi, bench, capt) {
		const out = [], men = xi.map(s => s.pl), ready = bench.filter(pl => pl && !(pl.inj > 0) && !(pl.ban > 0));
		for (const pl of men) {
			if (pl.inj > 0) { out.push(`${pl.name} is injured. Leave him out until he is fit.`); } else if (pl.ban > 0) { out.push(`${pl.name} is banned for this match. Pick someone else.`); }
		}
		const named = capt ? [ ...men, ...bench ].find(pl => pl && keyOf(pl) === capt) : null;
		if (named && !men.includes(named)) { out.push(`Your captain, ${named.name}, is not in the starting eleven. Someone else will wear the armband.`); }
		for (const { pl, role } of xi) {
			if (!role || role === pl.pos) { continue; }
			const alt = ready.filter(b => b.pos === role).sort((a, b) => ovrOf(b) - ovrOf(a))[0];
			out.push(`${pl.name} is a ${POS_WHO[pl.pos]}, but you have him ${WARN_WHERE[role]}.${alt ? ` ${alt.name} on the bench is a ${POS_WHO[role]}: he would do better there.` : ""}`);
		}
		for (const pl of men) {
			const avg = formAvg(pl), cold = avg !== null && pl.form.length >= 2 && avg < WARN.FORM, sad = Number.isFinite(pl.morale) && pl.morale < WARN.MORALE;
			if (cold || sad) { out.push(`${pl.name} is ${cold && sad ? "out of form and unhappy" : cold ? "out of form" : "unhappy"}. If he starts badly, the fans will get on his back.`); }
		}
		const gks = ready.filter(pl => pl.pos === "gk").length;
		if (!gks) { out.push("There is no goalkeeper on the bench. If ours gets hurt, an outfield player goes in goal."); } else if (gks > WARN.MAX_GK) { out.push(`There are ${gks} goalkeepers on the bench. One is enough: put outfield players there instead.`); }
		return out;
	}
	// Your side for the next match, as the warnings read it.
	function matchdayTeam (c) {
		const slots = slotsFor(league.fmt), start = new Set(slots);
		return {
			xi: slots.map(i => ({ pl: c.squad[i], role: roleOfSlot(league.fmt, i) })).filter(s => s.pl),
			bench: [ ...c.squad.filter((pl, i) => pl && !start.has(i)), ...c.bench ]
		};
	}
	// On the matchday card (17), above its other lines; again whenever you change the side while the card is up.
	function renderTeamWarnings () {
		const old = $("teamWarn");
		if (old) { old.remove(); }
		if (assistMode === "off" || state !== "intro" || !leagueMatch || leagueMatch.intl || !league || !league.club) { return []; }
		if (watchFix) { return []; }
		const c = league.club, { xi, bench } = matchdayTeam(c), list = teamWarnings(xi, bench, c.capt || "");
		if (!list.length) { return []; }
		const box = el("span", "ln team-warn");
		box.id = "teamWarn";
		box.append(el("b", "", "Assistant:"));
		for (const w of list.slice(0, WARN.SHOW)) { box.append(el("span", "tw", `⚠ ${w}`)); }
		if (list.length > WARN.SHOW) { box.append(el("span", "tw", `And ${list.length - WARN.SHOW} more: check the line-up in the Squad tab.`)); }
		ovText.prepend(box);   // at the top of the card, where it is read before the kick-off
		return list;
	}
	queueMicrotask(() => { if (window.__ff) { Object.assign(window.__ff, { teamWarnings, renderTeamWarnings, matchdayTeam }); } });
