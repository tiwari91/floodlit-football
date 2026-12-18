	/* ---------- Owner investment and the spending rules (PSR) ---------- */
	// Each summer the owner offers money on top of the club's own. Taking it lets you spend beyond your
	// income, but the league's spending rules (as the Premier League's profit and sustainability rules)
	// allow losses of at most £105m over three seasons. A season's loss is what the club spent beyond what
	// it earned: the change in the budget, not counting the owner's money. Go over and the league takes
	// points off you at the start of the next season (the Premier League took ten from Everton and four
	// from Forest). The ledger lives on the club, so it follows you through seasons and saves.
	const PSR_LIMIT = 105 / MONEY_SCALE;          // £105m over three seasons, in the game's unit (04)
	const ownerOfferFor = () => round1(1.5 + 0.35 * yourStr());   // about £40m to £65m shown
	function psrLedger (c) {
		if (!c.psr || !Array.isArray(c.psr.seasons)) { c.psr = { start: c.budget, owner: 0, seasons: [] }; }
		return c.psr;
	}
	// This season so far: spent beyond what was earned, owner money left out (negative is a loss).
	const psrThisSeason = c => { const L = psrLedger(c); return round1(c.budget - L.start - L.owner); };
	const psrThreeYear = c => round1(psrLedger(c).seasons.slice(-2).reduce((t, v) => t + v, 0) + psrThisSeason(c));

	// At the end of a season (newSeason, before any budget change for finishing low): close the season's
	// line, keep the last three, and say how many points come off if the three together lost too much.
	function psrClose (c) {
		const L = psrLedger(c);
		L.seasons = [ ...L.seasons, psrThisSeason(c) ].slice(-3);
		const loss = -L.seasons.reduce((t, v) => t + v, 0);
		if (loss <= PSR_LIMIT + 1e-9) { return 0; }
		// Four points for a small breach, up to ten for one twice the limit.
		const pts = clamp(Math.round(4 + 6 * (loss - PSR_LIMIT) / PSR_LIMIT), 4, 10);
		L.seasons = [];   // the breach is punished once; the count starts again
		return pts;
	}
	// At the start of a season: a fresh line and this summer's offer from the owner.
	function psrOpen (c) {
		const L = psrLedger(c);
		L.start = c.budget; L.owner = 0;
		league.ownerOffer = ownerOfferFor();
		ownerSetTarget();   // and his target for the season
	}
	function ownerTake () {
		const c = league.club, amt = league.ownerOffer || 0;
		if (!amt) { return; }
		psrLedger(c).owner = round1(psrLedger(c).owner + amt);
		c.budget = round1(c.budget + amt);
		league.ownerOffer = 0;
		const T = ownerTarget(), i = T ? OWNER_TARGETS.indexOf(T.key) : -1;
		if (T && !T.raised && i > 0) { T.key = OWNER_TARGETS[i - 1]; T.raised = true; }   // his money in: a step higher
		lastDeal = `The owner put in ${money(amt)}.${T ? ` He now expects ${TARGET_TXT[T.key]}.` : ""} Remember the spending rules: losses over three seasons are capped at ${money(PSR_LIMIT)}.`;
		saveLeague(); renderClub();
	}
	function ownerDecline () { league.ownerOffer = 0; lastDeal = "You turned down the owner's money this summer."; saveLeague(); renderClub(); }

	// His stake this season: the owner's money you took this summer (the ledger's owner line, in the game's unit), and k, 0
	// to 1, how much it weighs on him (full at £50m).
	function ownerStake () {
		const c = league && league.club, L = c && c.psr, amt = L && Number.isFinite(L.owner) ? Math.max(0, L.owner) : 0;
		return { amt, k: clamp(amt / 2.5, 0, 1) };
	}
	// The box under the transfer window's note: the owner's offer (summer only) and where you stand.
	function renderOwnerBox (c, open) {
		let box = $("ownerBox");
		if (!box) { box = el("div", "owner-box"); box.id = "ownerBox"; $("winNote").after(box); }
		box.replaceChildren();
		const three = psrThreeYear(c), loss = Math.max(0, -three);
		const line = el("p", "win-note");
		line.textContent = `Spending rules: ${loss > 0 ? `losses of ${money(loss)}` : "no losses"} over this season and the last two, of the ${money(PSR_LIMIT)} allowed.`
			+ (loss > PSR_LIMIT ? " Over the limit: unless the club earns it back before the season ends, the league takes points off you next season." : loss > PSR_LIMIT * 0.75 ? " Close to the limit." : "");
		box.append(line);
		{ const t = ownerTargetLine(); if (t) { box.append(el("p", "win-note owner-target", t)); } }
		if (open && league.round === 0 && league.ownerOffer > 0 && !seasonDone()) {
			const T = ownerTarget(), up = T && !T.raised && OWNER_TARGETS.indexOf(T.key) > 0 ? OWNER_TARGETS[OWNER_TARGETS.indexOf(T.key) - 1] : "";
			const p = el("p", "win-note", `The owner offers ${money(league.ownerOffer)} for signings this summer.${up ? ` Take it and he will expect ${TARGET_TXT[up]}.` : ""}`);
			const take = el("button", "", `Take ${money(league.ownerOffer)}`); take.type = "button"; take.addEventListener("click", ownerTake);
			const no = el("button", "", "No thanks"); no.type = "button"; no.addEventListener("click", ownerDecline);
			const row = el("div", "owner-acts"); row.append(take, no);
			box.append(p, row);
		}
	}

	/* ---------- the owner's word after a match ----------
	   Beside the board's own warnings (18k: under 25 a warning, under 20 the chairman's vote of confidence), the
	   owner speaks for himself. After a bad run (three defeats and no win in four) he wants to see you: a problem in
	   the League panel with three answers, each moving the board's mood. After a big win (by three, or over a side a
	   star or more stronger) he sends his thanks, and the board warm to you a little. The more of his money went in
	   this summer (45c's ownerStake), the harder he takes a bad run. At most one word every third match, and none in
	   a simulated run of matches: he speaks after the games he sees. Results under autopilot are your club's
	   results, so they count as any other. */
	const OWNER_GAP = 3;
	function ownerAfterMatch (d, res, gf, ga, derby = false) {
		if (bulkSim || !league || !league.club || (typeof watching === "function" && watching())) { return null; }
		const rnd = league.round, { amt, k } = ownerStake(), mood = v => { d.board = clamp(Math.round(d.board + v), 0, 100); };
		// A promise made in his office: the next result keeps it or breaks it.
		if (d.ownerPromise && res !== "D") {
			d.ownerPromise = false;
			if (res === "L") { mood(-6); dramaLog("You promised the owner results, and lost the next game. He has not forgotten."); }
			else { mood(2); dramaLog("You promised the owner results, and won the next game. He noticed."); }
		}
		ownerHalfway(d, k, mood);
		if (Number.isFinite(d.ownerAt) && d.ownerAt <= rnd && rnd - d.ownerAt < OWNER_GAP) { return null; }
		const last = d.form.slice(-4), lost = last.filter(x => x === "L").length;
		if (res === "L" && last.length >= 4 && lost >= 3 && !last.includes("W")) {
			const text = amt > 0
				? `The owner wants to see you. He put ${money(amt)} into the club this summer, and he has watched ${lost} defeats in your last ${last.length} games.`
				: `The owner wants to see you. That's ${lost} defeats in your last ${last.length} games, and he wants to hear what you will do about it.`;
			const x = addIssue("owner", { name: "The owner" }, text, { stake: k });
			if (x) { d.ownerAt = rnd; mood(-(2 + 3 * k)); }
			return x;
		}
		const lm = leagueMatch || {}, giant = Number.isInteger(lm.opp) && getStr(lm.opp) >= yourStr() + 1;
		if (res === "W" && (gf - ga >= 3 || giant)) {
			d.ownerAt = rnd; mood(2 + 2 * k);
			const why = gf - ga >= 3 ? `the ${gf}-${ga}` : `beating ${TEAMS[lm.opp] ? TEAMS[lm.opp].name : "them"}`;
			dramaLog(`The owner sends his thanks for ${why}${amt > 0 ? `. Money well spent, he says` : ""}.`);
		}
		return null;
	}
	// What you tell him (18k's resolvePressure hands the choice here; mood moves a pressure mood).
	function ownerResolve (issue, choice, mood) {
		const k = Number.isFinite(issue.stake) ? issue.stake : 0, d = ensureDrama(league);
		if (choice === "promise") { mood("board", 6); d.ownerPromise = true; return "You promised the owner results. He'll judge you on the next game."; }
		if (choice === "time") { mood("board", -2); mood("room", 2); return "You asked the owner for time. He gave it, coldly."; }
		if (k >= 0.3) { mood("board", -5); return "You said the squad needs work. The owner reminded you he paid for it this summer."; }
		mood("board", 1); mood("room", -3); return "You told the owner the squad needs work. He agreed, but the players heard about it.";
	}

	/* ---------- the owner's target ----------
	   Each summer (psrOpen) he sets a target for the league, sized to where the squad's strength ranks among the
	   division's clubs: the favourites must win it, then a top four, a top six, the top half, or simply stay up.
	   Taking his money raises it a step. At the halfway point of the league season (the first match he sees from
	   there: none in a simulated run) he looks at the table once; well below the target (four places or more under
	   it, or in the bottom three when the target is to stay up) he sends a warning, and the board cool, the more so
	   the more he put in. The target is shown in the Overview's next-match card and in the transfer window. */
	const OWNER_TARGETS = [ "win", "top4", "top6", "half", "stay" ];
	const TARGET_TXT = { win: "the league title", top4: "a top-four finish", top6: "a top-six finish", half: "a top-half finish", stay: "safety from relegation" };
	const targetPos = (key, n) => ({ win: 1, top4: 4, top6: 6, half: Math.floor(n / 2), stay: n - 3 }[key] || n);
	function ownerSetTarget (lg = league) {
		if (!lg || !lg.club || !Array.isArray(lg.members)) { return null; }
		const n = lg.members.length, me = getStr(0), rank = lg.members.filter(id => id !== 0 && getStr(id) > me + 1e-9).length + 1;
		const key = OWNER_TARGETS.find(k => rank <= targetPos(k, n)) || "stay";
		return (lg.ownerTarget = { season: lg.season, key, raised: false, checked: false });
	}
	// This season's target (set now for a save from before targets).
	function ownerTarget (lg = league) {
		if (!lg || !lg.club || (lg.intl && lg.intl.only)) { return null; }
		const T = lg.ownerTarget;
		return T && T.season === lg.season && TARGET_TXT[T.key] ? T : ownerSetTarget(lg);
	}
	function ownerTargetLine () {
		const T = ownerTarget();
		if (!T || seasonDone()) { return ""; }
		const pos = standings().findIndex(r => r.id === 0) + 1, want = targetPos(T.key, league.members.length);
		return `The owner's target this season: ${TARGET_TXT[T.key]}. You are ${ordinal(pos)}${league.round === 0 ? "" : pos <= want ? ", on course" : `, ${pos - want} place${pos - want === 1 ? "" : "s"} short`}.`;
	}
	function ownerHalfway (d, k, mood) {
		const T = ownerTarget();
		if (!T || T.checked || league.round < league.fixtures.length / 2) { return; }
		T.checked = true;
		const pos = standings().findIndex(r => r.id === 0) + 1, n = league.members.length, want = targetPos(T.key, n);
		if (T.key === "stay" ? pos <= want : pos < want + 4) { return; }
		mood(-(4 + 3 * k));
		const text = `The owner has sent a warning: he wants ${TARGET_TXT[T.key]}, and at the halfway point you are ${ordinal(pos)}.`;
		dramaLog(text);
		league.news = `${league.news || ""} ${text}`.trim();
	}
