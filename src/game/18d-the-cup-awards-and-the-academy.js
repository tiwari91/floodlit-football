	/* ---------- the cup, the season's awards and the academy ----------
	   The cup: a knockout among the twenty clubs of the division, drawn at random each round, its ties
	   played on cup nights between league matchdays. Level after ninety minutes it goes to extra time,
	   then penalties, five each and sudden death. The final is the last cup night. Your ties are played
	   out from the two sides' strength, like the other games of a matchday.
	   The awards: at the end of the season, your club's player of the season, top scorer and young
	   player, and the division's manager of the season.
	   The academy: each summer two or three youngsters come through, with room to grow. Move one up to
	   the first-team squad or let him go; the rest grow a little each season until you decide. They never
	   join the B-team (18s): both groups go straight to the first team. */
	const CUP_NIGHTS = [ 5, 11, 19, 27, 34 ];   // played after these league matchdays
	const CUP_ROUNDS = [ "First round", "Round of 16", "Quarter-finals", "Semi-finals", "Final" ];
	const CUP_PRIZE = { win: 0.1, final: 0.5, winner: 1 };
	const cupName = () => "League Cup";
	function newCup (lg) {
		return { v: 1, season: lg.season, alive: lg.members.slice(), rounds: [], out: null, winner: null, skip: 0 };
	}
	// An old save, or one from before the cup: a cup for this season if its first night is still to
	// come, otherwise none until next season.
	function ensureCup (lg) {
		if (!lg || !Array.isArray(lg.members)) { return null; }
		const c = lg.cup;
		const ok = c && c.v === 1 && c.season === lg.season && Array.isArray(c.alive) && Array.isArray(c.rounds);
		if (!ok) { lg.cup = lg.round <= CUP_NIGHTS[0] ? newCup(lg) : { v: 1, season: lg.season, alive: [], rounds: [], out: null, winner: null, none: true }; }
		return lg.cup;
	}
	// Penalties: five each, then sudden death; the better side scores a touch more often.
	function cupPens (sh, sa, rnd = Math.random) {
		const p = s => clamp(0.74 + 0.02 * s, 0.6, 0.9);
		let h = 0, a = 0;
		for (let k = 0; k < 5; k++) {
			if (rnd() < p(sh - sa)) { h++; }
			if (h > a + (5 - k)) { break; }
			if (rnd() < p(sa - sh)) { a++; }
			if (a > h + (4 - k) || h > a + (4 - k)) { break; }
		}
		for (let k = 0; h === a && k < 30; k++) { const x = rnd() < p(sh - sa), y = rnd() < p(sa - sh); h += x; a += y; }
		if (h === a) { h++; }
		return [ h, a ];
	}
	// One tie: ninety minutes, then thirty more, then penalties.
	function cupTie (h, a, rnd = Math.random) {
		const [ , , hg, ag ] = simMatch(h, a);
		const t = { h, a, hg, ag, et: false, pens: null };
		if (hg === ag) {
			t.et = true;
			const d = getStr(h) - getStr(a);
			t.hg += poisson(clamp(0.38 + 0.08 * d, 0.1, 0.8)); t.ag += poisson(clamp(0.32 - 0.08 * d, 0.1, 0.8));
			if (t.hg === t.ag) { t.pens = cupPens(getStr(h), getStr(a), rnd); }
		}
		t.win = t.pens ? (t.pens[0] > t.pens[1] ? h : a) : t.hg > t.ag ? h : a;
		return t;
	}
	const tieLine = t => `${TEAMS[t.h].name} ${t.hg}–${t.ag} ${TEAMS[t.a].name}${t.pens ? ` (after extra time, ${t.pens[0]}–${t.pens[1]} on penalties)` : t.et ? " (after extra time)" : ""}`;
	const youInTie = t => t.h === 0 || t.a === 0;
	// The draw for a round: the first round thins twenty to sixteen; after that everyone left plays.
	function cupDraw (alive, k) {
		const pool = shuffle(alive.slice()), playing = k === 0 ? pool.slice(0, Math.max(0, (pool.length - 16) * 2)) : pool, ties = [];
		for (let i = 0; i + 1 < playing.length; i += 2) { ties.push([ playing[i], playing[i + 1] ]); }
		return { ties, byes: pool.filter(id => !playing.includes(id)) };
	}
	// A cup night: called after every league matchday; plays a round when one is due.
	function cupNight () {
		const lg = league, cup = ensureCup(lg);
		if (!cup || cup.none || cup.winner !== null) { return null; }
		const k = CUP_NIGHTS.indexOf(lg.round);
		if (k < 0 || k < cup.skip || cup.rounds.some(r => r.k === k)) { return null; }
		const { ties, byes } = cupDraw(cup.alive, k);
		const played = ties.map(([ h, a ]) => cupTie(h, a));
		cup.alive = [ ...byes, ...played.map(t => t.win) ];
		cup.rounds.push({ k, name: CUP_ROUNDS[k], ties: played, byes });
		const mine = played.find(youInTie);
		let note = "";
		if (mine) {
			if (typeof keepCupRecord === "function") { keepCupRecord(mine, `${cupName()}, ${CUP_ROUNDS[k].toLowerCase()}`); }   // the match record (18v)
			const won = mine.win === 0, opp = mine.h === 0 ? mine.a : mine.h;
			const prize = won ? (k === CUP_ROUNDS.length - 1 ? CUP_PRIZE.winner : CUP_PRIZE.win) : k === CUP_ROUNDS.length - 1 ? CUP_PRIZE.final : 0;
			if (prize) { lg.club.budget = round1(lg.club.budget + prize); }
			if (!won) { cup.out = { k, by: opp }; }
			note = `${cupName()}, ${CUP_ROUNDS[k].toLowerCase()}: ${tieLine(mine)}. ${won ? (k === CUP_ROUNDS.length - 1 ? "You've won the cup!" : "You're through.") : k === CUP_ROUNDS.length - 1 ? "Beaten in the final." : "You're out."}${prize ? ` ${money(prize)} in prize money.` : ""}`;
			toast(won ? `Cup: through to the next round` : `Cup: knocked out by ${TEAMS[opp].name}`, won ? "#7fd49b" : "#de4f5a");
		} else if (byes.includes(0)) { note = `${cupName()}: a bye in the ${CUP_ROUNDS[k].toLowerCase()}.`; }
		if (k === CUP_ROUNDS.length - 1) { cup.winner = cup.alive[0]; if (cup.winner === 0 && typeof queueTrophy === "function") { queueTrophy("League Cup"); } if (!mine) { note = `${cupName()} final: ${tieLine(played[0])}.`; } }
		if (note) { lg.news = `${lg.news || ""} ${note}`.trim(); lastDeal = note; }
		return played;
	}
	// Your next cup night, for the panel.
	function cupNext () {
		const lg = league, cup = ensureCup(lg);
		if (!cup || cup.none) { return "No cup this season: it starts again next season."; }
		if (cup.winner !== null) { return cup.winner === 0 ? "You won the cup!" : `${TEAMS[cup.winner].name} won the cup${cup.out ? `; you went out in the ${CUP_ROUNDS[cup.out.k].toLowerCase()}` : ""}.`; }
		if (cup.out) { return `Out in the ${CUP_ROUNDS[cup.out.k].toLowerCase()}, beaten by ${TEAMS[cup.out.by].name}.`; }
		const k = CUP_NIGHTS.findIndex((r, i) => i >= cup.skip && !cup.rounds.some(x => x.k === i));
		return k < 0 ? "" : `Next: the ${CUP_ROUNDS[k].toLowerCase()}, drawn after matchday ${CUP_NIGHTS[k]}.`;
	}

	/* The awards. */
	const seasonAvgOf = pl => (pl.rn > 0 ? pl.rsum / pl.rn : null);
	function seasonAwards () {
		const lg = league, c = lg.club, all = [ ...c.squad, ...c.bench ], minApps = Math.max(3, Math.round(lg.round * 0.3));
		const rated = all.filter(pl => (pl.apps || 0) >= minApps && seasonAvgOf(pl) !== null).sort((a, b) => seasonAvgOf(b) - seasonAvgOf(a));
		const scorers = all.filter(pl => (pl.goals || 0) > 0).sort((a, b) => b.goals - a.goals || (b.apps || 0) - (a.apps || 0));
		const young = rated.filter(pl => pl.age <= 21).sort((a, b) => (a === rated[0]) - (b === rated[0]));   // someone else if there is one
		const rows = standings(), pos = rows.findIndex(r => r.id === 0) + 1;
		// Manager of the season: the one whose side finished furthest above its standing at the start.
		const byStr = lg.members.slice().sort((a, b) => getStr(b) - getStr(a)), over = rows.map((r, i) => ({ id: r.id, gain: byStr.indexOf(r.id) - i, i })).sort((a, b) => b.gain - a.gain || a.i - b.i);
		const mgr = rows[0].id === 0 || (over[0].id === 0) ? 0 : over[0].gain >= 3 ? over[0].id : rows[0].id;
		const line = (pl, what) => (pl ? { name: pl.name, pos: POS_LABEL[pl.pos], what } : null);
		lg.awards = {
			season: lg.season,
			player: line(rated[0], rated[0] ? `average rating ${seasonAvgOf(rated[0]).toFixed(2)} in ${rated[0].apps} games` : ""),
			scorer: line(scorers[0], scorers[0] ? `${scorers[0].goals} goal${scorers[0].goals === 1 ? "" : "s"}` : ""),
			young: line(young[0], young[0] ? `${young[0].age}, average rating ${seasonAvgOf(young[0]).toFixed(2)}` : ""),
			manager: { id: mgr, name: mgr === 0 ? "You" : `the ${TEAMS[mgr].name} manager`, what: mgr === rows[0].id ? `champions with ${rows[0].pts} points` : `${ordinal(rows.findIndex(r => r.id === mgr) + 1)}, well above where they were expected to finish` },
			finish: pos,
			...(typeof raceWinners === "function" ? raceWinners(lg) : {}),   // the Golden Boot and Glove (18p)
			cup: lg.cup && lg.cup.winner !== null && lg.cup.winner !== undefined ? lg.cup.winner : null
		};
		const a = lg.awards, bits = [ a.player && `player of the season ${a.player.name}`, a.scorer && `top scorer ${a.scorer.name} (${a.scorer.what})`, a.young && `young player ${a.young.name}`, `manager of the season: ${a.manager.name}` ].filter(Boolean);
		lg.news = `${lg.news || ""} Season awards: ${bits.join(", ")}.`.trim();
		return a;
	}

	/* The academy. */
	function academyProspect () {
		const pos = [ "gk", "def", "def", "mid", "mid", "fwd" ][Math.floor(Math.random() * 6)];
		const coach = typeof staffLvl === "function" && league ? staffLvl(league.club, "youth") || 0 : 0;
		const pl = genPlayer(pos, 46 + Math.floor(Math.random() * 10), null, Math.random, { nat: localNat() }, clubSurnames());
		pl.age = 16 + Math.floor(Math.random() * 2); pl.pot = Math.min(92, 64 + Math.floor(Math.random() * 20) + coach * 2); pl.contract = 3; pl.role = "prospect";
		pl.morale = 75;
		return ensurePlayer(pl);
	}
	const ACADEMY_MAX = 8;
	const YOUTH_FOCUSES = [ "balanced", "pac", "sho", "pas", "def" ];
	const YOUTH_FOCUS_LABEL = { balanced: "Balanced", pac: "Pace", sho: "Shooting", pas: "Passing", def: "Defence" };
	function ensureAcademy (c) {
		if (!Array.isArray(c.academy)) { c.academy = []; }
		c.academy = c.academy.filter(pl => pl && typeof pl === "object" && pl.name).map(ensurePlayer).slice(0, ACADEMY_MAX);
		return c.academy;
	}
	// Each summer: the youngsters already there grow toward their potential (weighted by any training focus),
	// two or three new ones come through, and anyone past 19 still in the academy moves on.
	function youthIntake (c) {
		const acad = ensureAcademy(c), left = [];
		for (const pl of acad) {
			pl.age++;
			const g = Math.max(0, Math.round(((pl.pot || 60) - ovrOf(pl)) * (0.18 + Math.random() * 0.12)));
			for (const k of [ "pac", "sho", "pas", "def" ]) {
				const bonus = pl.yFocus && pl.yFocus === k ? 2 : 0;
				pl[k] = clamp(pl[k] + g + bonus + Math.floor(Math.random() * 2), 1, 99);
			}
		}
		c.academy = acad.filter(pl => { if (pl.age > 19) { left.push(pl.name); return false; } return true; });
		const n = 2 + (Math.random() < 0.4 ? 1 : 0), fresh = [];
		for (let k = 0; k < n && c.academy.length < ACADEMY_MAX; k++) { const pl = academyProspect(); c.academy.push(pl); fresh.push(`${pl.name} (${POS_LABEL[pl.pos]}, ${pl.age})`); }
		if (league) { league.news = `${league.news || ""}${fresh.length ? ` Through from the academy: ${fresh.join(", ")}.` : ""}${left.length ? ` Left the academy: ${left.join(", ")}.` : ""}`.trim(); }
		return fresh;
	}
	// The bench man who makes way when the squad is full: the weakest in the youngster's position, else
	// the weakest outfield man (the backup keeper stays unless a keeper is coming up).
	function promoteSwapFor (pl, bench = league.club.bench) {
		const same = bench.filter(q => q.pos === pl.pos);
		const pool = same.length ? same : bench.filter(q => q.pos !== "gk" || pl.pos === "gk");
		return pool.length ? pool.reduce((a, q) => (ovrOf(q) < ovrOf(a) ? q : a)) : null;
	}
	const releaseCost = pl => Math.round(wageOf(pl) * pl.contract * 0.5 * 1000) / 1000;
	const squadCap = () => (typeof BENCH_MAX === "number" ? BENCH_MAX : BENCH);   // the same limit as signings
	let promoteAsk = null;   // the youngster (his id) whose swap is waiting for a yes
	let bulkAsk = false;   // "Move all to first team" is waiting for a yes because someone would be released
	// (These take the youngster's id, or the player himself.)
	function promoteYouth (who, swap = false) {
		const c = league.club, acad = ensureAcademy(c), i = acad.indexOf(findPl(acad, who));
		if (i < 0) { return false; }
		const name = acad[i].name;
		acad[i].academy = true;   // brought up at the club: homegrown (18n)
		let out = null;
		if (c.bench.length >= squadCap()) {
			out = promoteSwapFor(acad[i]);
			if (!swap || !out) { promoteAsk = out ? acad[i].id : null; bulkAsk = false; if (!out) { lastDeal = `The first-team squad is full: release or sell someone before you move ${name} up.`; } afterClubChange(); return false; }
			const pay = releaseCost(out);
			c.bench.splice(c.bench.indexOf(out), 1);
			c.budget = Math.round((c.budget - pay) * 1000) / 1000;
			out = `${out.name} (contract paid off, ${money(pay)})`;
		}
		promoteAsk = null;
		const [ pl ] = acad.splice(i, 1);
		c.bench.push(pl);
		lastDeal = `${pl.name} moved up from the academy to the first-team squad${out ? `, in place of ${out}` : ""}.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return true;
	}
	function releaseYouth (who) {
		const c = league.club, acad = ensureAcademy(c), i = acad.indexOf(findPl(acad, who));
		if (i < 0) { return false; }
		const [ { name } ] = acad.splice(i, 1);
		lastDeal = `${name} released from the academy.`;
		afterClubChange();
		return true;
	}
	// What "Move all to first team" would do: who moves up, and which bench men would be released to make
	// room (the weakest in each youngster's position, never a youngster who has just moved up).
	// (ensureAcademy makes a fresh list each call, so a caller that changes the list passes it in.)
	function planAllYouth (acad = ensureAcademy(league.club)) {
		const c = league.club, bench = c.bench.slice(), moved = [], out = [];
		for (const pl of acad) {
			if (bench.length >= squadCap()) {
				const o = promoteSwapFor(pl, bench.filter(q => !moved.includes(q)));
				if (!o) { continue; }
				bench.splice(bench.indexOf(o), 1);
				out.push(o);
			}
			bench.push(pl);
			moved.push(pl);
		}
		return { moved, out, fit: Math.max(0, Math.min(acad.length, squadCap() - c.bench.length)) };
	}
	// Move academy youngsters to the first-team squad in one go. Without swap, only those who fit;
	// with swap = true, every one, releasing the bench men planAllYouth names.
	function promoteAllYouth (swap = false) {
		const c = league.club, acad = ensureAcademy(c);
		bulkAsk = false; promoteAsk = null;
		if (!acad.length) { return 0; }
		const plan = planAllYouth(acad);
		const moved = swap ? plan.moved : acad.slice(0, plan.fit);
		for (const o of swap ? plan.out : []) {
			c.bench.splice(c.bench.indexOf(o), 1);
			c.budget = Math.round((c.budget - releaseCost(o)) * 1000) / 1000;
		}
		for (const pl of moved) { pl.academy = true; acad.splice(acad.indexOf(pl), 1); c.bench.push(pl); }
		if (!moved.length) {
			lastDeal = `The first-team squad is full (${c.bench.length} of ${squadCap()} on the bench): sell or release someone first.`;
			afterClubChange();
			return 0;
		}
		const released = swap ? plan.out.map(o => o.name) : [];
		lastDeal = `Moved ${moved.length} academy player${moved.length === 1 ? "" : "s"} to the first team (${moved.map(p => p.name).join(", ")})${released.length ? `, releasing ${released.join(", ")}` : ""}.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return moved.length;
	}
	// The button: straight away when everyone fits, otherwise ask first (the panel shows who would leave).
	function askAllYouth () {
		const acad = ensureAcademy(league.club), plan = planAllYouth(acad);
		if (plan.fit >= acad.length) { return promoteAllYouth(false); }
		bulkAsk = true; promoteAsk = null;
		afterClubChange();
		return 0;
	}
	// Actively scout a new 16–17yo youngster into the academy whenever there is room.
	function scoutYouth () {
		const c = league.club, acad = ensureAcademy(c);
		if (acad.length >= ACADEMY_MAX) {
			lastDeal = `The academy is full (${acad.length} of ${ACADEMY_MAX}). Move a youngster to the first team or release one first.`;
			afterClubChange();
			return null;
		}
		const pl = academyProspect();
		acad.push(pl);
		lastDeal = `Scouted ${pl.name} (${POS_LABEL[pl.pos]}, ${pl.age}, OVR ${ovrOf(pl)}, pot ${Math.round(pl.pot)}) into the academy.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return pl;
	}
	function setYouthFocus (who, focus) {
		const c = league.club, acad = ensureAcademy(c), pl = findPl(acad, who);
		if (!pl || !YOUTH_FOCUSES.includes(focus)) { return false; }
		pl.yFocus = focus;
		afterClubChange();
		return true;
	}
	// Mentor / extra training session for an academy youngster (once per matchday round).
	function trainYouth (who) {
		const c = league.club, acad = ensureAcademy(c), pl = findPl(acad, who);
		if (!pl) { return false; }
		const rd = league ? `${league.season}:${league.round}` : "0:0";
		if (pl.yTrained === rd) {
			lastDeal = `${pl.name} has already completed an extra session this round.`;
			afterClubChange();
			return false;
		}
		pl.yTrained = rd;
		const focus = pl.yFocus && pl.yFocus !== "balanced" ? pl.yFocus : [ "pac", "sho", "pas", "def" ][Math.floor(Math.random() * 4)];
		const room = Math.max(1, Math.round(((pl.pot || 68) - ovrOf(pl)) / 10));
		const gain = Math.min(2, room);
		pl[focus] = clamp((pl[focus] || 50) + gain, 1, 99);
		pl.morale = clamp((pl.morale || 75) + 4, 0, 100);
		lastDeal = `Mentored ${pl.name}: ${YOUTH_FOCUS_LABEL[focus] || focus.toUpperCase()} +${gain} (OVR ${ovrOf(pl)}).`;
		afterClubChange();
		return true;
	}

	/* The panel: a card for the cup, the awards when the season is over, and the academy. */
	function renderExtras () {
		const side = document.querySelector("#league .lg-side");
		if (!side || !league) { return; }
		let box = $("lgExtras");
		if (!box) { box = el("div", "lg-extras"); box.id = "lgExtras"; side.append(box); }
		box.replaceChildren();
		const acHome = $("lgAcademy");   // the manager hub's Club tab holds the academy; the cups stay here
		if (acHome) { acHome.replaceChildren(); }
		const cup = ensureCup(league);
		const cupBox = el("div", "lg-cup");
		cupBox.append(el("h4", "", cupName()), el("p", "detail", cupNext()));
		const last = cup && cup.rounds[cup.rounds.length - 1];
		if (last) {
			const ul = el("ul", "cup-ties");
			const ties = last.ties.slice().sort((a, b) => youInTie(b) - youInTie(a));
			for (const t of ties) { ul.append(el("li", youInTie(t) ? "mine" : "", tieLine(t))); }
			cupBox.append(el("span", "eyebrow", last.name), ul);
		}
		box.append(cupBox);
		if (typeof renderChallenge === "function") { renderChallenge(box); }   // the Challenge Cup (18m)
		if (typeof renderRace === "function") { renderRace(box); }   // the awards race (18p)
		if (typeof renderCont === "function") { renderCont(box); }   // the continental cup (18f)
		if (typeof renderIntl === "function") { renderIntl(box); }   // the international breaks (18j)
		if (typeof renderNations === "function") { renderNations(box); }   // national squads (18j)
		if (typeof renderIntlSquad === "function") { renderIntlSquad(); }   // and your national squad, on the Squad tab
		if (typeof renderIntlOnly === "function") { renderIntlOnly(); }   // no club: the club tabs say so
		const aw = league.awards;
		if (aw && aw.season === league.season) {
			const a = el("div", "lg-awards");
			a.append(el("h4", "", `Season ${aw.season} awards`));
			const ul = el("ul", "awards");
			const row = (title, x) => { if (!x) { return; } const li = el("li"); li.append(el("b", "", title), el("span", "", ` ${x.name}${x.pos ? ` (${x.pos})` : ""}, ${x.what}`)); ul.append(li); };
			row("Player of the season", aw.player); row("Top scorer", aw.scorer); row("Young player", aw.young); row("Manager of the season", aw.manager);
			if (aw.boot) { row("Golden Boot", { name: aw.boot.name, what: `${aw.boot.club === "You" ? "yours" : aw.boot.club}, ${aw.boot.goals} goals` }); }
			if (aw.glove) { row("Golden Glove", { name: aw.glove.name, what: `${aw.glove.club === "You" ? "yours" : aw.glove.club}, ${aw.glove.cs} clean sheets` }); }
			if (aw.cup !== null && aw.cup !== undefined) { const li = el("li"); li.append(el("b", "", "Cup winners"), el("span", "", ` ${aw.cup === 0 ? "You" : TEAMS[aw.cup].name}`)); ul.append(li); }
			a.append(ul);
			box.append(a);
		}
		const acad = ensureAcademy(league.club), c = league.club, cap = squadCap();
		// How young players move up: both groups go straight to the first team (the academy never feeds the B-team).
		const ladder = el("div", "youth-ladder");
		ladder.append(el("h4", "", "How young players move up"));
		const step = (from, note) => { const r = el("p", "yl-row"); r.append(el("b", "", from), el("span", "yl-arrow", "\u2192"), el("b", "", "First team"), el("span", "yl-note", note)); return r; };
		ladder.append(
			step("Academy (16\u201319)", "your own youngsters; at 20 they leave the academy"),
			step("B-Team (Under-21s)", "for good, or for one match at a time")
		);
		const ac = el("div", "lg-academy");
		const hdr = el("div", "acad-hdr");
		hdr.append(el("h4", "", "Academy"), el("span", "acad-count", `${acad.length} of ${ACADEMY_MAX} places`));
		const bulk = el("span", "acad-bulk");
		const scBtn = el("button", "", "Scout a youngster"); scBtn.type = "button"; scBtn.disabled = acad.length >= ACADEMY_MAX;
		scBtn.title = acad.length >= ACADEMY_MAX ? "The academy is full" : "Bring in a new prospect aged 16 or 17";
		scBtn.addEventListener("click", () => scoutYouth());
		bulk.append(scBtn);
		if (acad.length) {
			const paBtn = el("button", "", `Move all to first team (${acad.length})`); paBtn.type = "button"; paBtn.id = "acadAll";
			paBtn.title = "Every academy player joins the first-team squad. If some would not fit, you are asked first.";
			paBtn.addEventListener("click", () => askAllYouth());
			bulk.append(paBtn);
		}
		hdr.append(bulk);
		ac.append(hdr, el("p", "acad-help", "Train your youngsters each round, then move the best ones up to the first-team squad."));
		if (bulkAsk && acad.length) {
			const plan = planAllYouth(acad), ask = el("div", "ask acad-bulk-ask");
			const pay = plan.out.reduce((t, o) => t + releaseCost(o), 0);
			const room = `Only ${plan.fit} of ${acad.length} fit in the first-team squad (${c.bench.length} of ${cap} on the bench).`;
			ask.append(el("span", "", plan.out.length
				? `${room} To move ${plan.moved.length === acad.length ? "all of them" : `${plan.moved.length}`} up, these players would be released and their contracts paid off (${money(pay)}): ${plan.out.map(o => `${o.name} (${POS_LABEL[o.pos]}, OVR ${ovrOf(o)})`).join(", ")}.`
				: room));
			if (plan.out.length) { const yes = el("button", "primary", `Move ${plan.moved.length}, release ${plan.out.length}`); yes.type = "button"; yes.addEventListener("click", () => promoteAllYouth(true)); ask.append(yes); }
			if (plan.fit) { const some = el("button", "", `Move only ${plan.fit}`); some.type = "button"; some.addEventListener("click", () => promoteAllYouth(false)); ask.append(some); }
			const no = el("button", "", "Cancel"); no.type = "button"; no.addEventListener("click", () => { bulkAsk = false; afterClubChange(); });
			ask.append(no);
			ac.append(ask);
		}
		if (!acad.length) { ac.append(el("p", "detail", "No youngsters in the academy right now. Scout one above, or wait for the summer intake.")); }
		const ul = el("ul", "academy");
		const rd = league ? `${league.season}:${league.round}` : "0:0";
		for (const pl of acad) {
			const li = el("li");
			const info = el("span", "who");
			info.append(
				el("b", "", `${pl.name}, ${pl.age}`),
				el("span", "acad-meta", `OVR ${ovrOf(pl)} \u00b7 Potential ${Math.round(pl.pot)} \u00b7 PAC ${pl.pac} SHO ${pl.sho} PAS ${pl.pas} DEF ${pl.def}`)
			);
			li.append(el("span", "pos", POS_LABEL[pl.pos]), info);
			const train = el("span", "acad-train");
			const focL = el("label", "acad-focus-l", "Training");
			const foc = el("select", "acad-focus");
			foc.setAttribute("aria-label", `Training focus for ${pl.name}`);
			foc.title = "What his extra training works on";
			for (const fk of YOUTH_FOCUSES) {
				const opt = document.createElement("option");
				opt.value = fk; opt.textContent = YOUTH_FOCUS_LABEL[fk];
				if ((pl.yFocus || "balanced") === fk) { opt.selected = true; }
				foc.append(opt);
			}
			foc.addEventListener("change", () => setYouthFocus(pl.id, foc.value));
			focL.append(foc);
			const trBtn = el("button", "", pl.yTrained === rd ? "Trained" : "Train"); trBtn.type = "button"; trBtn.disabled = pl.yTrained === rd;
			trBtn.title = pl.yTrained === rd ? "Already trained this round" : "One extra session this round on his training focus";
			trBtn.addEventListener("click", () => trainYouth(pl.id));
			train.append(focL, trBtn);
			const full = c.bench.length >= cap, out = full ? promoteSwapFor(pl) : null;
			const pr = el("button", "acad-up", "To first team"); pr.type = "button"; pr.disabled = full && !out;
			pr.title = !full ? "He joins the first-team squad" : out ? `The first-team squad is full: ${out.name} would be released to make room` : "The first-team squad is full";
			pr.addEventListener("click", () => promoteYouth(pl.id));
			const rl = el("button", "", "Release"); rl.type = "button"; rl.title = "He leaves the club"; rl.addEventListener("click", () => releaseYouth(pl.id));
			const acts = el("span", "acts"); acts.append(train, pr, rl);
			li.append(acts);
			if (promoteAsk === pl.id && out) {
				const ask = el("div", "ask");
				ask.append(el("span", "", `The first-team squad is full (${c.bench.length} of ${cap} on the bench). Move ${pl.name} up in place of ${out.name} (${POS_LABEL[out.pos]}, OVR ${ovrOf(out)}, ${out.age})? ${out.name}'s contract is paid off: ${money(releaseCost(out))}.`));
				const yes = el("button", "primary", `Yes, release ${out.name}`); yes.type = "button"; yes.addEventListener("click", () => promoteYouth(pl.id, true));
				const no = el("button", "", "Cancel"); no.type = "button"; no.addEventListener("click", () => { promoteAsk = null; afterClubChange(); });
				ask.append(yes, no);
				li.append(ask);
			}
			ul.append(li);
		}
		ac.append(ul);
		if (acHome) { acHome.append(ladder); }
		(acHome || box).append(ac);
		if (typeof renderManagerPlus === "function") { renderManagerPlus(); }
		if (typeof renderMatchRecord === "function") { renderMatchRecord(); }   // the match record (18v)
	}
