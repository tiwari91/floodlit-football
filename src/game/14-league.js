	/* ---------- league ---------- */
	function roundRobin (ids) {
		const a = ids.slice(), n = a.length, rounds = [];
		for (let r = 0; r < n - 1; r++) {
			const pairs = [];
			for (let i = 0; i < n / 2; i++) {
				const x = a[i], y = a[n - 1 - i];
				pairs.push((r + i) % 2 ? [ y, x ] : [ x, y ]);   // alternate home and away
			}
			rounds.push(pairs);
			a.splice(1, 0, a.pop());
		}
		return rounds;
	}

	function shuffle (a) {
		for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ a[i], a[j] ] = [ a[j], a[i] ]; }
		return a;
	}

	function newSeason (fmt, carryClub) {
		const prev = league;
		// Three clubs go down and three come up. If you finish in the bottom three
		// the board keeps you up, but halves the budget.
		let members, promoted = [], relegated = [], youDown = false;
		if (prev && Array.isArray(prev.members) && prev.members.length === DIVISION) {
			const rows = standings();
			youDown = rows.slice(-3).some(r => r.id === 0);
			relegated = rows.filter(r => r.id !== 0).slice(-3).map(r => r.id);
			promoted = shuffle(TEAMS.map((t, i) => i).filter(i => i !== 0 && !prev.members.includes(i))).slice(0, 3);
			members = prev.members.filter(i => !relegated.includes(i)).concat(promoted);
		} else {
			members = [ 0, ...CLUBS.slice(0, DIVISION - 1).map((c, i) => i + 1) ];
		}
		const others = shuffle(members.filter(i => i !== 0));
		const first = roundRobin([ 0, ...others ]);
		const fixtures = first.concat(first.map(r => r.map(([ h, a ]) => [ a, h ])));   // then the return games
		const oldStr = prev && prev.clubStr ? prev.clubStr : TEAMS.map(t => t.str);
		// Between seasons some rivals strengthen and some fade.
		const clubStr = prev ? oldStr.map((v, i) => (i === 0 ? v : clamp(v + (Math.random() < 0.22 ? 1 : Math.random() < 0.28 ? -1 : 0), 1, 5))) : oldStr.slice();
		const up = [], down = [];
		clubStr.forEach((v, i) => {
			if (!members.includes(i)) { return; }
			if (v > oldStr[i]) { up.push(TEAMS[i].name); } else if (v < oldStr[i]) { down.push(TEAMS[i].name); }
		});
		const club = prev && prev.club ? prev.club : carryClub ? sanitizeClub(carryClub) : newClub();
		// Auto-rotate carries on from season to season (and from your last choice for a new club).
		if (club.autoRotate === undefined) { club.autoRotate = store.get("ff-autorot") === "1"; }
		const psrPts = prev && typeof psrClose === "function" ? psrClose(club) : 0;   // the spending rules (18l)
		if (youDown) { club.budget = round1(club.budget * 0.5); }
		if (prev) { for (const pl of [ ...club.squad, ...club.bench ]) { pl.fit = 100; pl.goals = 0; pl.apps = 0; pl.ycount = 0; pl.rsum = 0; pl.rn = 0; } }   // a summer's rest, and a clean sheet of stats
		let gone = [];
		league = {
			v: 1,
			natNames: 1,   // every name made this season fits the man's country (04a; 0: an old save's first season)
			season: prev ? prev.season + 1 : 1,
			fmt: FORMATS[fmt] ? fmt : "11",
			level: prev && LEVELS[prev.level] ? prev.level : LEVELS[levelSel.value] ? levelSel.value : "normal",
			round: 0,
			members,
			fixtures,
			results: [],
			updated: 0,
			club,
			clubStr,
			ident: prev && prev.ident ? prev.ident : undefined,
			paid: false,
			weather: genForecast(fixtures.length, prev && prev.ident && prev.ident.country),
			wind: genWind(fixtures.length, prev && prev.ident && prev.ident.country),
			ko: genKickoff(fixtures.length, prev && prev.ident && prev.ident.country),
			news: [
				youDown ? "You finished in the relegation zone. The board kept you up but halved the budget." : "",
				psrPts ? `The league has taken ${psrPts} points off you for breaking the spending rules: losses over three seasons went past ${money(PSR_LIMIT)}.` : "",
				promoted.length ? `Promoted: ${promoted.map(i => TEAMS[i].name).join(", ")}.` : "",
				relegated.length ? `Relegated: ${relegated.map(i => TEAMS[i].name).join(", ")}.` : "",
				up.length ? `Stronger this season: ${up.join(", ")}.` : "",
				down.length ? `Weaker: ${down.join(", ")}.` : ""
			].filter(Boolean).join(" ")
		};
		league.cpuIn = {};
		if (psrPts) { league.deduct = psrPts; }
		if (typeof psrOpen === "function") { psrOpen(club); }
		if (typeof seasonEdits === "function") { seasonEdits(prev); }   // option-file edits carry on (18g)
		windowEvents("Summer");
		if (prev) {
			sanitizeClub(club);
			if (typeof assistRun === "function") { assistRun("summer"); }   // new deals before contracts run out
			if (typeof keyContracts === "function") { keyContracts(club); }   // the starters, even with the assistant off
			gone = rolloverClub(club);
			league.assistReport = null;   // the deals are settled now; the assistant's note says how
			if (league.assistShort) {   // the unpaid deals are settled by the summer: kept on standard terms, or gone
				const sh = league.assistShort, names = sh.names || [], byId = Array.isArray(sh.ids) && sh.ids.length === names.length;   // (a save from before ids: by name)
				const kept = names.filter((n, k) => (byId ? (club.resignedIds || []).includes(sh.ids[k]) : (club.resigned || []).includes(n))), lost = names.filter((n, k) => (byId ? (gone.ids || []).includes(sh.ids[k]) : gone.includes(n)));
				league.assistShort = null;
				league.assistNote = `${league.assistNote || "Assistant (summer):"}${kept.length ? ` The club kept ${kept.join(", ")} on standard terms anyway.` : ""}${lost.length ? ` Out of contract and gone: ${lost.join(", ")}.` : ""}`;
			}
			if (typeof seasonCoaching === "function") { seasonCoaching(club); }
			if (typeof loansSummer === "function") { const ln = loansSummer(club); if (ln) { league.news = `${league.news} ${ln}`.trim(); } }   // 18o
			if (typeof youthIntake === "function") { youthIntake(club); }   // the academy's new intake, and the others grow
			if (club.retired && club.retired.length) { league.news = `${league.news} Retired: ${club.retired.join(", ")}.`.trim(); }
			if (gone.length) { league.news = `${league.news} Out of contract and gone: ${gone.join(", ")}. Academy players fill the gaps.`.trim(); }
			if (club.resigned && club.resigned.length) { league.news = `${league.news} Signed new deals: ${club.resigned.join(", ")}.`.trim(); }
		}
		if (typeof intlNewSeason === "function") { intlNewSeason(prev); }   // the national job carries on; a new draw (18j)
		if (typeof contSeed === "function") { contSeed(league); }   // "Start in the Continental Champions Cup" (18f)
		saveLeague();
	}

	function validLeague (o) {
		return !!o && o.v === 1 && FORMATS[o.fmt] && Array.isArray(o.fixtures) && o.fixtures.length === SEASON_ROUNDS &&
			Array.isArray(o.members) && o.members.length === DIVISION &&
			Array.isArray(o.results) && Number.isInteger(o.round) && o.round >= 0 && o.round <= o.fixtures.length;
	}

	const seasonDone = () => !!league && league.round >= league.fixtures.length;

	function currentFixture () {
		if (league && seasonDone()) { return typeof intlFixture === "function" ? intlFixture() : null; }   // the summer finals, if your country plays (18j)
		if (!league) { return null; }
		if (typeof contFixture === "function") { const cf = contFixture(); if (cf) { return cf; } }   // a continental night comes first (18g)
		if (typeof intlFixture === "function") { const nf = intlFixture(); if (nf) { return nf; } }   // then an international break (18j)
		const pair = league.fixtures[league.round].find(([ a, b ]) => a === 0 || b === 0);
		return { round: league.round, home: pair[0] === 0, opp: pair[0] === 0 ? pair[1] : pair[0] };
	}

	// Where a fixture is played: the home side's ground (an option file's own name, or the game's).
	const hostOf = f => (f && !f.home && TEAMS[f.opp] ? TEAMS[f.opp] : YOU);
	const matchGround = () => (hostOf(leagueMatch).ground || YOU.ground || "");

	function poisson (l) {
		const L = Math.exp(-l);
		let k = 0, p = 1;
		do { k++; p *= Math.random(); } while (p > L);
		return k - 1;
	}

	// Computer-v-computer games, from the two ratings plus a little home advantage.
	function simMatch (h, a) {
		const d = getStr(h) - getStr(a);
		// Who controls the ball on the day: the better side usually does, and the side
		// that dominates possession makes a few more chances than the ratings alone give.
		const ctl = clamp(0.06 * d + (Math.random() * 2 - 1) * 0.15, -0.25, 0.25);
		return [ h, a, poisson(clamp((1.4 + 0.32 * d) * (1 + ctl), 0.3, 3.2)), poisson(clamp((1.1 - 0.32 * d) * (1 - ctl), 0.25, 3)) ];
	}

	function standings () {
		const byId = new Map(league.members.map(id => [ id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] } ]));
		const rows = [ ...byId.values() ];
		for (const round of league.results) {
			for (const [ h, a, hg, ag ] of round) {
				const H = byId.get(h), A = byId.get(a);
				if (!H || !A) { continue; }
				H.p++; A.p++;
				H.gf += hg; H.ga += ag; A.gf += ag; A.ga += hg;
				if (hg > ag) { H.w++; A.l++; H.pts += 3; H.form.push("W"); A.form.push("L"); }
				else if (hg < ag) { A.w++; H.l++; A.pts += 3; A.form.push("W"); H.form.push("L"); }
				else { H.d++; A.d++; H.pts++; A.pts++; H.form.push("D"); A.form.push("D"); }
			}
		}
		const me = byId.get(0);
		if (me && league.deduct) { me.pts -= league.deduct; me.ded = league.deduct; }   // the spending rules (18l)
		return rows.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf ||
			TEAMS[x.id].name.localeCompare(TEAMS[y.id].name));
	}

	// The other clubs' players get a match rating every matchday, on the same lines as yours (the result,
	// a little either way, a goal against you counted), and keep their last five: their form, which picks
	// their captain. A new season brings new squads, so the record starts again.
	function rateCpuRound (round, lm) {
		if (!league.cpuForm || league.cpuForm.season !== league.season) { league.cpuForm = { season: league.season, clubs: {} }; }
		const sl = slotsFor(league.fmt);
		for (const [ h, a, hg, ag ] of round) {
			for (const [ id, gf, ga ] of [ [ h, hg, ag ], [ a, ag, hg ] ]) {
				if (id === 0 || !TEAMS[id]) { continue; }
				const sq = cpuSquad(id, getStr(id)), xi = sl.map(i => sq[i]).filter(Boolean), avg = xi.reduce((t, pl) => t + ovrOf(pl), 0) / Math.max(1, xi.length);
				const rec = league.cpuForm.clubs[id] || (league.cpuForm.clubs[id] = {});
				const scorers = id === lm.opp ? matchGoalsOpp.reduce((m, n) => ((m[n] = (m[n] || 0) + 1), m), {}) : typeof cpuScorers === "function" ? cpuScorers(xi, gf) : {};
				if (typeof raceClub === "function") { raceClub(id, xi, scorers, ga); }   // the Golden Boot and Glove (18p)
				for (const pl of xi) {
					const goals = scorers[pl.name] || 0;
					let r = 6.6 + (gf > ga ? 0.6 : gf < ga ? -0.6 : 0) + (Math.random() * 2 - 1) * 0.45 + 0.03 * (ovrOf(pl) - avg) + 1.1 * goals;
					if ((pl.pos === "gk" || pl.pos === "def") && ga === 0) { r += 0.6; }
					rec[pl.name] = [ ...(rec[pl.name] || []), Math.round(clamp(r, 3.5, 9.8) * 10) / 10 ].slice(-5);
				}
			}
		}
	}
	// The ban for a card (kind "y", "r2" or "r"), with the player's yellows so far this season and the matchday (from 1).
	const banFor = (kind, n, md) => (kind === "r" ? 3 : kind === "r2" ? 1 : kind !== "y" ? 0 : n === 5 && md <= 19 ? 1 : n === 10 && md <= 32 ? 2 : n === 15 ? 3 : 0);
	// Record your result and play out the rest of the matchday.
	function recordLeagueResult (lm, h, a) {
		if (!league || (league.round !== lm.round && !(lm.intl && lm.intl.summer))) { return; }   // a summer final stands in the last matchday's round (18j)
		// An international (18j): its own competition. No league round, no wages, and no club injuries, bans or stats.
		if (lm.intl && typeof recordIntlResult === "function") {
			recordIntlResult(lm, h, a);
			matchCards = []; matchInjuries = []; matchInjInfo = {};
			saveLeague();
			renderLeague();
			return;
		}
		if (lm.cont && typeof recordContResult === "function") { recordContResult(lm, h, a); updateFitness(); } else {   // a continental tie: its own table, not the league's
		const mine = lm.home ? [ 0, lm.opp, h, a ] : [ lm.opp, 0, a, h ];
		const others = tickPlan && tickPlan.round === lm.round ? tickPlan.res.map(r => r.slice()) : league.fixtures[lm.round].filter(([ x, y ]) => x !== 0 && y !== 0).map(([ x, y ]) => simMatch(x, y));
		league.results[lm.round] = [ mine, ...others ];
		rateCpuRound(league.results[lm.round], lm);
		league.round = lm.round + 1;
		updateFitness();
		weeklyClub(lm, h, a);
		if (typeof raceAfterRound === "function") { raceAfterRound(lm, lm.home ? h : a, lm.home ? a : h); }   // Team of the Week, Player of the Month (18p)
		if (!windowOpen()) { league.bidsIn = []; }
		if (league.round === JANUARY) { league.club.market = genMarket(); league.club.scoutLeft = 2 + staffLvl(league.club, "scout"); if (typeof windowEvents === "function") { windowEvents("January"); } if (typeof agentApproaches === "function") { agentApproaches("January"); } }
		if (typeof assistRun === "function") { assistRun(league.round === JANUARY ? "January window" : "this week"); }
		if (typeof cupNight === "function") { cupNight(); }   // a cup night between matchdays
		if (typeof challengeNight === "function") { challengeNight(); }   // and the Challenge Cup's (18m)
		if (typeof contNight === "function") { contNight(); }   // and a continental one
		if (typeof intlNight === "function") { intlNight(); }   // and an international break (18j)
		if (typeof contractAlerts === "function" && (league.round === JANUARY || league.round === league.fixtures.length - 10 || league.round === league.fixtures.length - 2)) { contractAlerts(); }
		}
		// Knocks from this match: out for one to three games, and off the team sheet.
		// (The match keeps your men by keyOf, their ids: two of one name are two men.)
		const byKey = k => findPl([ ...league.club.squad, ...league.club.bench ], k);
		for (const n of matchGoals) { const pl = byKey(n); if (pl) { pl.goals = (pl.goals || 0) + 1; } }
		for (const n of new Set([ ...team(0).map(keyOf), ...wentOff ])) { const pl = byKey(n); if (pl) { pl.apps = (pl.apps || 0) + 1; } }
		for (const n of matchInjuries) {
			const pl = byKey(n), info = matchInjInfo[n] || rollInjury(Math.random() < 0.3);
			if (pl) { pl.inj = Math.max(pl.inj || 0, info.games); pl.injType = info.type; pl.wasStarter = true; }
		}
		matchInjInfo = {};
		// Suspensions, as in the Premier League: a straight red is three games, a second yellow one. Yellows
		// count all season: the fifth by matchday 19 is a one-game ban, the tenth by matchday 32 two, the
		// fifteenth three (a fifth or tenth after its deadline costs nothing).
		league.banned = [];
		for (const c of matchCards) {
			const pl = byKey(c.id || c.name);
			if (!pl) { continue; }
			if (c.kind === "y") { pl.ycount = (pl.ycount || 0) + 1; }
			const n = pl.ycount || 0, ban = banFor(c.kind, n, lm.round + 1);
			if (ban) { pl.ban = Math.max(pl.ban || 0, ban); pl.wasStarter = true; league.banned.push(`${pl.name} (${ban} game${ban === 1 ? "" : "s"}, ${c.kind === "y" ? `${n} yellow cards` : c.kind === "r2" ? "two yellows" : "straight red"})`); }
		}
		matchCards = [];
		league.injured = matchInjuries.map(byKey).filter(Boolean).map(pl => `${pl.name} (${pl.injType ? pl.injType + ", " : ""}${pl.inj} game${pl.inj === 1 ? "" : "s"})`);
		matchInjuries = [];
		// Hurt starters come off the team sheet; ones back from a knock go straight back on it.
		if (injuredStarters().length || league.recovered.length) { autoPick(!!league.club.autoRotate, true); }
		// Auto-rotate: rest tired starters straight away, ready for the next match.
		league.rotated = league.club.autoRotate ? rotateTired(true) : null;
		if (seasonDone() && !league.paid) {
			// The merit payment by final position and points (the flat part comes as TV money each matchday: 16), and a fresh transfer list.
			const rows = standings(), pos = rows.findIndex(r => r.id === 0) + 1;
			league.prize = round1((DIVISION - pos) * 0.2 + rows[pos - 1].pts * 0.02);
			league.club.tvSeason = 0;
			league.club.budget = round1(league.club.budget + league.prize);
			league.club.market = genMarket();
			league.club.scoutLeft = 2 + staffLvl(league.club, "scout");
			league.paid = true;
			if (typeof seasonAwards === "function") { seasonAwards(); }
			if (typeof contQualify === "function") { contQualify(); }
			if (typeof offerJobs === "function") { offerJobs(pos); }
		}
		saveLeague();
		renderLeague();
	}

