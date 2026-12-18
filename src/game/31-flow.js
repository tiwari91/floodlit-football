	/* ---------- flow ---------- */
	function newMatch () {
		if (watchFix && watchFix.done) { endWatch(); }   // a watched match is over: your club again (18l)
		if (typeof intlBegin === "function") { intlBegin(null); }   // your own club's identity back, if an international had it
		if (mode === "league" && typeof intlOnlyAdvance === "function") { intlOnlyAdvance(); }   // no club: the club's matchdays are played for you, up to the next international (18j)
		leagueMatch = mode === "league" && !watchFix ? currentFixture() : null;
		if (watchFix) { watchLend(true); }   // watching: the home side in your seat (18l)
		if (leagueMatch && leagueMatch.intl && typeof intlBegin === "function") { intlBegin(leagueMatch); }   // your national side, in its kit (18j)
		applyFormat(mode === "league" && league ? league.fmt : fmtSel.value);
		track(`match-start-${mode}`, `${mode} ${FMT.label}`);
		// An international's opponent is a copy: the guest seat can change hands (the next country) before the full-time card goes (18j).
		setOpponent(watchFix ? TEAMS[watchFix.a] : leagueMatch ? (leagueMatch.intl ? { ...TEAMS[leagueMatch.opp] } : TEAMS[leagueMatch.opp]) : FRIENDLY, !leagueMatch || leagueMatch.home);
		homeSide = !leagueMatch || leagueMatch.home ? 0 : 1;
		cond = watchFix && league ? makeConditions(TEAMS[watchFix.h].surface, league.weather[league.round], league.wind[league.round], league.ko[league.round])
			: leagueMatch
			? makeConditions((leagueMatch.home ? YOU : TEAMS[leagueMatch.opp]).surface, league.weather[leagueMatch.round], league.wind[leagueMatch.round], league.ko[leagueMatch.round])
			: makeConditions(groundSel.value, weatherSel.value, null, weatherSel.value === "hot" ? "day" : "night");   // the heat is an afternoon game
		// Home advantage: the visitors play a little below their rating.
		// Home advantage: the visitors play a little below their rating.
		oppStrength = watchFix ? getStr(watchFix.a) + 0.3 : leagueMatch ? getStr(leagueMatch.opp) + (leagueMatch.home ? -0.3 : 0.3) : { easy: 2, normal: 3, hard: 4.5 }[diffSel.value] || 3;
		// The corner shootout is played against a side nearer your own level.
		const oppStr = watchFix ? getStr(watchFix.a) + 0.3 : leagueMatch ? getStr(leagueMatch.opp) + (leagueMatch.home ? -0.3 : 0.3) : (mode === "corners" ? { easy: 1.5, normal: 2.2, hard: 3.4 } : { easy: 2, normal: 3, hard: 4.5 })[diffSel.value] || 3;
		diff = strengthCfg(oppStr);
		applyLevel();
		subNo = [ 0, 0 ]; stall = 0; addedDone = [ false, false ];
		planOthers(leagueMatch && !leagueMatch.intl ? leagueMatch : null);   // the ticker follows league matchdays
		oppSquad = cpuSquad(watchFix ? watchFix.a : leagueMatch ? leagueMatch.opp : 99, oppStr);
		if (intlSide && intlSide.opp) { oppSquad = intlSide.opp; }   // the other country's picked eleven
		youSquad = leagueMatch ? null : cpuSquad(99, friendlyYouStr());
		$("fmtName").textContent = FMT.label;
		score = [ 0, 0 ];
		stats = { passes: 0, completed: 0, shots: 0, tackles: 0, aiTackles: 0, corners: 0, fouls: 0, cards: 0 };
		oppStats = { passes: 0, completed: 0, shots: 0, tackles: 0, corners: 0, fouls: 0, cards: 0 }; oppPending = false;
		matchInjuries = []; matchInjInfo = {};
		matchCards = []; dismissed = [];
		if (typeof stopTunnelWalk === "function") { stopTunnelWalk(); }
		if (typeof resetRedWalkers === "function") { resetRedWalkers(); }
		matchLog = []; matchGoals = []; matchGoalsOpp = [];
		liftAt = -99999; subsLeft = SUBS_MAX; cpuSubs = SUBS_MAX; subQueue = []; subWinAt = []; subNudge = [ null, null ]; subLog = []; cameOn = []; wentOff = []; subPick = {}; genericBench = null; subWin = [ 0, 0 ]; matchSta = {};
		updateSubsBtn();
		possFrames = [ 0, 0 ];
		tally = newTally(); cornerAt = [ -9999, -9999 ];
		resetFeel(); resetCrowd4();   // the stands start the match with no one on their back (37c)
		momentum = leagueMatch ? (homeSide === 0 ? 0.12 : -0.12) : 0;   // the home crowd gives the home side a start
		passStreak = [ 0, 0 ]; bestStreak = [ 0, 0 ]; heavyTouches = [ 0, 0 ];
		mentality = [ 0, 0 ];
		surge = null;
		teamShape = [ shapeKeyOf(fmtKey), shapeKeyOf(fmtKey) ];
		readInstructions();
		// The computer has its own way of playing, never a copy of yours: a league club keeps its
		// identity (changing it only if it would match you exactly); a friendly opponent is drawn at random.
		if (leagueMatch) {
			[ style[1], press[1] ] = cpuInstructions(leagueMatch.opp, getStr(leagueMatch.opp));
			if (style[1] === style[0] && press[1] === press[0]) {
				const alts = Object.keys(STYLES).filter(k => k !== style[0]);
				style[1] = alts[leagueMatch.opp % alts.length];
			}
		} else {
			// Half the time a friendly opponent lines up as you do; otherwise any style and any press, as a
			// league club may play, but never both the same as yours. (Always dodging you gave it a set-up
			// that beat your default about 55-45 between equal sides.)
			const ss = Object.keys(STYLES), ps = Object.keys(PRESSES);
			if (Math.random() < 0.5) { style[1] = style[0]; press[1] = press[0]; } else {
				style[1] = ss[Math.floor(Math.random() * ss.length)];
				press[1] = ps[Math.floor(Math.random() * ps.length)];
				if (style[1] === style[0] && press[1] === press[0]) { const alts = ss.filter(k => k !== style[0]); style[1] = alts[Math.floor(Math.random() * alts.length)]; }
			}
		}
		// The computer's line follows its press, and each club has its own way of tackling.
		// (A side that likes a low block starts in a mid block; it drops deep only when the game calls for it.)
		if (press[1] === "low") { press[1] = "mid"; }
		line[1] = press[1] === "high" ? "high" : "normal";
		cpuTacBase = null;
		tackling[1] = leagueMatch ? [ "normal", "hard", "careful", "normal" ][leagueMatch.opp % 4] : [ "careful", "normal", "hard" ][Math.floor(Math.random() * 3)];
		moodZone = 0;
		matchLen = Number(lenSel.value);
		timeLeft = matchLen;
		makePlayers();
		applySquad();
		reshape(1, cpuShapeKey());   // and its own formation
		buildCrowd();
		kickoff(0);
		freeze = 0;
		goFlash = 0;
		halfDone = false;
		if (typeof touchlineReset3 === "function") { touchlineReset3(); }   // the warm-up group and the men taken off, as at a new match (45a)
		renderModeBadge();
		renderHud();
		updateNextNote();
	}

	// Settings changed mid-match wait for the next one; say so.
	function updateNextNote () {
		const live = state !== "intro" && state !== "full";
		const seasonFmt = false;
		nextNote.textContent = seasonFmt ? "Teams applies from the next season" : "Applies from the next match";
		const condChanged = (mode === "friendly" && cond && (weatherSel.value !== cond.weatherKey || groundSel.value !== cond.surfaceKey)) ||
			(FMT.shape && shapeOf(fmtKey) !== FMT.shape);
		nextNote.hidden = !(seasonFmt || (live && (fmtSel.value !== fmtKey || Number(lenSel.value) !== matchLen || condChanged)));
	}

