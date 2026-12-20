	/* ---------- manager upgrades: B-team / U21, assistant archetypes, youth XI, international duty ----------
	   Self-contained manager depth layer that hooks into coaching (17), academy (18d), national teams (18j),
	   and the league loop (14). Every state field lives on league.club so saves survive refresh cleanly. */

	/* --- 1. Assistant Manager Archetypes --- */
	const ASSIST_STYLES = {
		youth: { label: "Youth Developer", desc: "+25% U21 & B-team growth, youth matchday focus" },
		tactician: { label: "Tactician", desc: "+20% tactical familiarity, sharper opposition prep" },
		man: { label: "Man-Manager", desc: "calms dressing-room unrest & international-duty friction" },
		dealer: { label: "Deal-Maker", desc: "+10% cheeky-bid odds & tighter wage renewals" }
	};
	const ASSIST_STYLE_KEYS = Object.keys(ASSIST_STYLES);
	function assistStyleOf (st) {
		if (!st) { return null; }
		if (st.style && ASSIST_STYLES[st.style]) { return st.style; }
		return ASSIST_STYLE_KEYS[hashStr(st.seedName || st.name || "asst") % ASSIST_STYLE_KEYS.length];
	}
	function clubAssistStyle (c = league && league.club) {
		const st = c && c.staff && c.staff.assistant;
		return st ? assistStyleOf(st) : null;
	}
	function refreshAssistPool () {
		if (!league) { return; }
		const keep = (league.staffPool || []).filter(cd => cd.job !== "assistant");
		const fresh = [];
		for (const style of ASSIST_STYLE_KEYS) {
			const lvl = clamp(2 + Math.floor(Math.random() * 4), 1, 5);
			const nat = Object.keys(NATIONS)[Math.floor(Math.random() * Object.keys(NATIONS).length)];
			fresh.push({
				job: "assistant", lvl, nat, style,
				...(k => ({ name: manName(nat, k, null, true), seedName: k }))(`${FIRST[Math.floor(Math.random() * FIRST.length)]} ${SURNAMES[Math.floor(Math.random() * SURNAMES.length)]}`),
				wage: Math.round((0.02 + lvl * 0.025) * 1000) / 1000
			});
		}
		league.staffPool = [ ...fresh, ...keep ];
		lastDeal = "Refreshed the assistant manager shortlist with new archetypes.";
		afterClubChange();
	}
	function letAssistantManage () {
		if (mode !== "league" || !league || !league.club || state !== "intro") { return false; }
		const st = league.club.staff && league.club.staff.assistant;
		if (!st) { lastDeal = "Hire an assistant manager on the Club tab first."; afterClubChange(); return false; }
		const style = assistStyleOf(st);
		if (style === "youth") { pickYouthXI(22, true); }
		const prevOpp = oppStrength;
		if (style === "tactician") { oppStrength = Math.max(1, oppStrength - 0.12 * st.lvl); }
		simulateMine();
		oppStrength = prevOpp;
		const note = `${st.name} (${ASSIST_STYLES[style].label}) managed the match (${score[0]}–${score[1]}).`;
		league.club.log = [ ...(league.club.log || []), note ].slice(-10);
		lastDeal = note;
		saveLeague();
		return true;
	}

	/* --- 2. B-Team / U21 Reserve Squad, Fixtures, Scouting & 1-Match Call-Ups --- */
	const BTEAM_MAX = 10;
	function makeBTeamPlayer (fromRival = false) {
		const pos = [ "gk", "def", "def", "mid", "mid", "fwd" ][Math.floor(Math.random() * 6)];
		const base = fromRival ? 54 + Math.floor(Math.random() * 11) : 50 + Math.floor(Math.random() * 10);
		const pl = genPlayer(pos, base, null, Math.random, { nat: localNat() }, clubSurnames());
		pl.age = 17 + Math.floor(Math.random() * 4);
		pl.pot = Math.min(93, Math.max(ovrOf(pl) + 6, 68 + Math.floor(Math.random() * 20)));
		pl.contract = 3;
		pl.role = "prospect";
		pl.academy = !fromRival;
		pl.morale = 76;
		pl.bApps = 0; pl.bGoals = 0; pl.bRsum = 0; pl.bScouted = !fromRival;
		return ensurePlayer(pl);
	}
	function ensureBTeam (c) {
		if (!c) { return []; }
		if (!Array.isArray(c.bTeam)) {
			c.bTeam = Array.from({ length: 6 }, () => makeBTeamPlayer(false));
		}
		c.bTeam = c.bTeam.filter(pl => pl && typeof pl === "object" && pl.name).map(ensurePlayer).slice(0, BTEAM_MAX);
		if (!c.bRec || typeof c.bRec !== "object") { c.bRec = { w: 0, d: 0, l: 0, last: "" }; }
		if (!Array.isArray(c.bFinds)) { c.bFinds = []; }
		if (!c.youthStats || typeof c.youthStats !== "object") { c.youthStats = { apps: 0, goals: 0, debuts: 0 }; }
		return c.bTeam;
	}
	function simBTeamWeek (lm) {
		const c = league && league.club;
		if (!c) { return null; }
		const bt = ensureBTeam(c);
		if (!bt.length) { return null; }
		const oppId = lm && Number.isInteger(lm.opp) && TEAMS[lm.opp] ? lm.opp : 1;
		const avg = bt.reduce((t, p) => t + ovrOf(p), 0) / bt.length;
		const diff = (avg - 58) * 0.08 + (clubAssistStyle(c) === "youth" ? 0.25 : 0);
		const gf = poisson(clamp(1.35 + diff, 0.3, 3.4)), ga = poisson(clamp(1.25 - diff, 0.2, 3.2));
		if (gf > ga) { c.bRec.w++; } else if (gf < ga) { c.bRec.l++; } else { c.bRec.d++; }
		c.bRec.last = `B-Team ${gf}–${ga} ${TEAMS[oppId].name} U21`;
		const youthBoost = clubAssistStyle(c) === "youth" ? 1.35 : 1;
		const scorers = [];
		for (let g = 0; g < gf; g++) {
			const pool = bt.filter(p => p.pos !== "gk");
			const sc = pool.length ? pool[Math.floor(Math.random() * pool.length)] : bt[0];
			sc.bGoals = (sc.bGoals || 0) + 1;
			scorers.push(sc.name.split(" ").slice(-1)[0]);
		}
		for (const pl of bt) {
			pl.bApps = (pl.bApps || 0) + 1;
			const rt = clamp(6.0 + (gf > ga ? 0.6 : gf < ga ? -0.3 : 0.2) + (Math.random() * 1.8 - 0.5), 5.2, 9.2);
			pl.bRsum = round1((pl.bRsum || 0) + rt);
			// Reserve minutes steadily push young players toward potential.
			const room = Math.max(0, (pl.pot || 70) - ovrOf(pl));
			if (room > 0 && Math.random() < 0.22 * youthBoost) {
				const k = pl.pos === "gk" ? "def" : [ "pac", "sho", "pas", "def" ][Math.floor(Math.random() * 4)];
				pl[k] = clamp((pl[k] || 50) + 1, 1, 99);
			}
		}
		if (scorers.length) { c.bRec.last += ` (${scorers.join(", ")})`; }
		return c.bRec.last;
	}
	function scoutBTeam (source = "own") {
		const c = league && league.club;
		if (!c) { return null; }
		const bt = ensureBTeam(c);
		if (source === "own") {
			if (!bt.length) { lastDeal = "No B-team players to scout yet."; afterClubChange(); return null; }
			const pick = bt.slice().sort((a, b) => (b.pot || 0) - (a.pot || 0))[0];
			pick.bScouted = true;
			pick.morale = clamp((pick.morale || 75) + 6, 0, 100);
			lastDeal = `B-Team report: ${pick.name} (${POS_LABEL[pick.pos]}, ${pick.age}) stands out — OVR ${ovrOf(pick)}, POT ${Math.round(pick.pot)}.`;
			afterClubChange();
			return pick;
		}
		// Rival B-teams: Chief Scout finds a cheap U21 prospect you can sign directly to your B-team.
		const rivalIds = (league.members || []).filter(id => id !== 0 && TEAMS[id]);
		const fromId = rivalIds.length ? rivalIds[Math.floor(Math.random() * rivalIds.length)] : 1;
		const gem = makeBTeamPlayer(true);
		const scoutBonus = staffLvl(c, "scout") * 2;
		gem.pot = Math.min(94, gem.pot + scoutBonus);
		const fee = round1(Math.max(0.05, valueOf(gem) * 0.45));
		const entry = { pl: gem, from: `${TEAMS[fromId].name} U21`, fee };
		c.bFinds = [ entry, ...(c.bFinds || []) ].slice(0, 4);
		lastDeal = `Chief scout spotted ${gem.name} (${POS_LABEL[gem.pos]}, ${gem.age}, OVR ${ovrOf(gem)}, POT ${Math.round(gem.pot)}) at ${entry.from} for ${money(fee)}.`;
		afterClubChange();
		return entry;
	}
	function signBTeamFind (idx) {
		const c = league && league.club;
		if (!c || !Array.isArray(c.bFinds) || !c.bFinds[idx]) { return false; }
		const bt = ensureBTeam(c);
		if (bt.length >= BTEAM_MAX) { lastDeal = `Your B-team is full (${BTEAM_MAX} of ${BTEAM_MAX}). Move someone to the first team or release him first.`; afterClubChange(); return false; }
		const item = c.bFinds[idx];
		if (c.budget + 1e-9 < item.fee) { lastDeal = `Need ${money(item.fee)} to sign ${item.pl.name} from ${item.from}.`; afterClubChange(); return false; }
		c.budget = round1(c.budget - item.fee);
		item.pl.bScouted = true;
		bt.push(item.pl);
		c.bFinds.splice(idx, 1);
		lastDeal = `Signed ${item.pl.name} from ${item.from} into your B-team for ${money(item.fee)}.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return true;
	}
	// Temporary 1-match call-up from B-team onto the first-team bench (no senior player cut; returns after the match).
	function callUpBTeam (who, quiet = false) {
		const c = league && league.club;
		if (!c) { return false; }
		const bt = ensureBTeam(c), pl = findPl(bt, who), i = bt.indexOf(pl);
		if (i < 0) { return false; }
		bt.splice(i, 1);
		pl.bCallup = true;
		c.bench.push(pl);
		lastDeal = `Called up ${pl.name} (${POS_LABEL[pl.pos]}, ${pl.age}) from the B-team for the next match.`;
		if (!quiet) { afterClubChange(); }
		return true;
	}
	function returnBTeamCallups () {
		const c = league && league.club;
		if (!c) { return 0; }
		const bt = ensureBTeam(c);
		let n = 0;
		const keepSquad = [], back = [];
		for (const pl of c.squad) {
			if (pl && pl.bCallup) { delete pl.bCallup; back.push(pl); n++; }
			else { keepSquad.push(pl); }
		}
		c.bench = c.bench.filter(pl => {
			if (pl && pl.bCallup) { delete pl.bCallup; back.push(pl); n++; return false; }
			return true;
		});
		if (back.length) {
			for (const pl of back) {
				if (bt.length < BTEAM_MAX) { bt.push(pl); } else { c.bench.push(pl); }
			}
			// If a temporary call-up started in the XI, backfill his slot from the bench so XI stays 11.
			while (keepSquad.length < POS_OF_SLOT.length && c.bench.length) { keepSquad.push(c.bench.shift()); }
			c.squad = keepSquad;
		}
		return n;
	}
	function promoteBTeam (who) {
		const c = league && league.club;
		if (!c) { return false; }
		const bt = ensureBTeam(c), pl = findPl(bt, who), i = bt.indexOf(pl);
		if (i < 0) { return false; }
		const cap = typeof BENCH_MAX === "number" ? BENCH_MAX : BENCH;
		if (c.bench.length >= cap) {
			lastDeal = `The first-team squad is full (${c.bench.length} of ${cap} on the bench): sell or release someone before you move ${pl.name} up.`;
			afterClubChange();
			return false;
		}
		bt.splice(i, 1);
		delete pl.bCallup;
		c.bench.push(pl);
		lastDeal = `${pl.name} (${POS_LABEL[pl.pos]}, ${pl.age}, OVR ${ovrOf(pl)}) moved up from the B-team to the first team for good.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return true;
	}

	/* --- 3. Youth-Only XI & "Play the Kids" Philosophy --- */
	function pickYouthXI (maxAge = 21, quiet = false) {
		const c = league && league.club;
		if (!c) { return null; }
		const bt = ensureBTeam(c);
		// Pull in B-team youngsters as 1-match call-ups if senior squad has fewer than 11 young players.
		const seniorYoung = [ ...c.squad, ...c.bench ].filter(p => p && p.age <= maxAge && !(p.inj > 0 || p.ban > 0)).length;
		let pulled = 0;
		if (seniorYoung < POS_OF_SLOT.length && bt.length) {
			const need = POS_OF_SLOT.length - seniorYoung;
			const take = bt.slice().sort((a, b) => ovrOf(b) - ovrOf(a)).slice(0, need);
			for (const pl of take) { if (callUpBTeam(pl.id, true)) { pulled++; } }
		}
		const pool = [ ...c.squad, ...c.bench ];
		const order = league.fmt !== "11"
			? [ ...slotsFor(league.fmt), ...POS_OF_SLOT.map((_, i) => i).filter(i => !slotsFor(league.fmt).includes(i)) ]
			: [ 0, 9, 10, 2, 3, 6, 7, 1, 4, 5, 8 ];
		const xi = [];
		for (const slot of order) {
			let bi = 0;
			const role = roleOfSlot(league.fmt, slot);
			const score = pl => {
				const youngBonus = pl.age <= maxAge ? 120 - pl.age * 2 : -pl.age * 3;
				const posBonus = pl.pos === role ? 30 : 0;
				const avail = pl.inj > 0 || pl.ban > 0 ? -300 : 0;
				return youngBonus + posBonus + matchOvr(pl, role) * 0.6 + avail;
			};
			pool.forEach((pl, k) => { if (score(pl) > score(pool[bi])) { bi = k; } });
			xi[slot] = pool.splice(bi, 1)[0];
		}
		c.squad = xi;
		c.bench = pool;
		picked = null;
		const starters = slotsFor(league.fmt).map(i => c.squad[i]).filter(Boolean);
		const avgAge = round1(starters.reduce((t, p) => t + (p.age || 22), 0) / Math.max(1, starters.length));
		const u21 = starters.filter(p => p.age <= maxAge).length;
		lastDeal = `Picked Youth XI — average age ${avgAge} (${u21} U${maxAge}${pulled ? `, ${pulled} B-team call-up${pulled === 1 ? "" : "s"}` : ""}).`;
		if (!quiet) { afterClubChange(); }
		return { avgAge, u21, pulled };
	}
	function setYouthPhilosophy (on) {
		const c = league && league.club;
		if (!c) { return false; }
		c.youthOnly = !!on;
		lastDeal = c.youthOnly
			? "Play the Kids ON: U21s earn +60% XP from senior minutes and youth stats are tracked."
			: "Play the Kids philosophy turned off.";
		afterClubChange();
		return c.youthOnly;
	}

	/* --- 4. International Duty Decisions (Release / 45-min Cap / Refuse) --- */
	function ensureIntlDuty (c) {
		if (!c) { return {}; }
		if (!c.intlDuty || typeof c.intlDuty !== "object") { c.intlDuty = {}; }
		return c.intlDuty;
	}
	function clubIntlCallups (lg = league) {
		if (!lg || !lg.club || typeof nationSquads !== "function") { return []; }
		const duty = ensureIntlDuty(lg.club);
		// Temporarily bypass refusals so the manager can see everyone eligible for call-up.
		const prev = { ...duty };
		for (const k of Object.keys(duty)) { if (duty[k] === "refuse") { delete duty[k]; } }
		intlCache = null;
		const squads = nationSquads(lg);
		Object.assign(duty, prev);
		intlCache = null;
		const out = [];
		const myIds = new Set([ ...lg.club.squad, ...lg.club.bench ].map(keyOf));
		for (const s of squads) {
			for (const e of [ ...s.xi, ...s.bench ]) {
				if (e && e.own && myIds.has(keyOf(e.pl))) {
					const pl = findPl([ ...lg.club.squad, ...lg.club.bench ], keyOf(e.pl));
					if (pl && !out.some(o => o.pl === pl)) { out.push({ pl, nat: s.nat, nation: s.ident.name, decision: duty[keyOf(pl)] || "release" }); }
				}
			}
		}
		// By country, then the best player first, so a country's men sit together and the list reads down.
		return out.sort((a, b) => a.nation.localeCompare(b.nation) || ovrOf(b.pl) - ovrOf(a.pl));
	}
	// The same choice for several men at once, with one note and one redraw.
	function setIntlDutyAll (keys, decision) {
		const c = league && league.club;
		if (!c || ![ "release", "cap45", "refuse" ].includes(decision)) { return 0; }
		const duty = ensureIntlDuty(c), all = [ ...c.squad, ...c.bench ];
		let n = 0;
		for (const k of keys) { const pl = findPl(all, k); if (pl) { duty[keyOf(pl)] = decision; n++; } }
		if (typeof intlCache !== "undefined") { intlCache = null; }
		lastDeal = `${n} player${n === 1 ? "" : "s"} ${{ release: "released for international duty", cap45: "released with a 45-minute cap request", refuse: "withdrawn from international duty" }[decision]}.`;
		afterClubChange();
		return n;
	}
	function setIntlDuty (who, decision) {
		const c = league && league.club;
		if (!c || ![ "release", "cap45", "refuse" ].includes(decision)) { return false; }
		const pl = findPl([ ...c.squad, ...c.bench ], who);
		if (!pl) { return false; }
		const duty = ensureIntlDuty(c);
		duty[keyOf(pl)] = decision;
		if (typeof intlCache !== "undefined") { intlCache = null; }
		const label = { release: "released for international duty", cap45: "released with a 45-minute cap request", refuse: "withdrawn from international duty" }[decision];
		lastDeal = `${pl.name} (${natName(pl.nat)}) ${label}.`;
		afterClubChange();
		return true;
	}
	function isIntlRefused (pl, lg = league) {
		const c = lg && lg.club;
		return !!(c && c.intlDuty && c.intlDuty[keyOf(pl)] === "refuse");
	}
	// Called when an international break resolves: applies fitness, morale, and FIFA club-ban risk.
	function applyClubIntlDuty (lg = league) {
		const c = lg && lg.club;
		if (!c) { return []; }
		const C = typeof intlComp === "function" ? intlComp(lg) : null;
		const competitive = !!(C && !C.none && (C.kind === "q" || C.kind === "t"));
		const manMgr = clubAssistStyle(c) === "man";
		const calls = clubIntlCallups(lg), notes = [];
		for (const { pl, nation, decision } of calls) {
			if (pl.inj > 0) { continue; }
			if (decision === "refuse") {
				// Competitive refusal without a fatigue/medical excuse risks a 1-match FIFA club ban. The excuse is
				// judged on how tired he was when he was called, before the rest he gets by staying.
				const medicalExcuse = fitOf(pl) < 72 || manMgr;
				pl.fit = clamp(fitOf(pl) + 4, 40, 100);
				const drop = Math.round((competitive ? 12 : 5) * (manMgr ? 0.55 : 1));
				pl.morale = clamp((pl.morale || 70) - drop, 5, 100);
				if (competitive && !medicalExcuse && Math.random() < 0.25) {
					pl.ban = Math.max(pl.ban || 0, 1);
					notes.push(`${pl.name} withdrawn from ${nation}: fresh, but FIFA issued a 1-match club ban.`);
				} else {
					notes.push(`${pl.name} withdrawn from ${nation}: stays fresh (morale −${drop}).`);
				}
			} else if (decision === "cap45") {
				pl.fit = clamp(fitOf(pl) - 3, 40, 100);
				pl.morale = clamp((pl.morale || 70) + 1, 5, 100);
				notes.push(`${pl.name} played 45 mins for ${nation}.`);
			} else {
				pl.fit = clamp(fitOf(pl) - 8, 40, 100);
				pl.morale = clamp((pl.morale || 70) + 3, 5, 100);
				if (Math.random() < 0.06) { pl.inj = Math.max(pl.inj || 0, 1); pl.injType = "international knock"; notes.push(`${pl.name} picked up a knock with ${nation}.`); }
			}
		}
		if (notes.length) {
			lg.news = `${lg.news || ""} International duty: ${notes.slice(0, 3).join(" ")}`.trim();
			c.log = [ ...(c.log || []), ...notes.slice(0, 2) ].slice(-10);
		}
		return notes;
	}

	/* --- Post-match hook for Phase 1 --- */
	function afterMatchManagerPlus (lm, played) {
		const c = league && league.club;
		if (!c) { return; }
		ensureBTeam(c);
		// Track youth minutes/appearances from senior matches.
		for (const pl of [ ...c.squad, ...c.bench ]) {
			if (pl && pl.age <= 21 && playedIn(played, pl)) {
				c.youthStats.apps++;
				if (pl.bCallup) { c.youthStats.debuts++; }
			}
		}
		returnBTeamCallups();
		simBTeamWeek(lm);
		if (typeof tickPromises === "function") { tickPromises(played); }
		if (typeof settleSellOnClauses === "function") { settleSellOnClauses(); }
	}

	/* --- Render B-Team & International Duty Cards on the Club Tab --- */
	// One row of a Manager Plus list: a badge, the name, a line of facts, an optional note, then the buttons.
	function mpRow (badge, name, meta, buttons, note = "") {
		const li = el("li");
		const who = el("span", "mp-who");
		who.append(el("b", "", name), el("span", "mp-meta", meta));
		if (note) { who.append(el("span", "mp-note", note)); }
		const acts = el("span", "mp-row-acts"); acts.append(...buttons);
		li.append(el("span", "pos", badge), who, acts);
		return li;
	}
	function mpStat (label, value) { const d = el("div", "mp-stat"); d.append(el("span", "mp-stat-l", label), el("span", "mp-stat-v", value)); return d; }
	function renderManagerPlus () {
		const c = league && league.club;
		if (!c) { return; }
		ensureBTeam(c);
		// Sync Squad tab youth buttons
		const yp = $("youthPhil");
		if (yp) {
			yp.setAttribute("aria-pressed", String(!!c.youthOnly));
			yp.textContent = c.youthOnly ? "Play the kids: on" : "Play the kids: off";
		}
		const host = $("lgAcademy");
		if (!host) { return; }
		// 1. B-Team / U21 Card: what it is, how it is doing, your players, then the players your scout found.
		const bt = c.bTeam;
		const bCard = el("div", "lg-bteam mp-card");
		const bh = el("div", "mp-hdr");
		bh.append(el("h4", "", "B-Team (Under-21s)"), el("span", "mp-count", `${bt.length} of ${BTEAM_MAX} places`));
		bCard.append(bh, el("p", "mp-help", "Young players you sign or scout. They play a reserve match every week. Call one up for the next match only (he comes back after it), or move him to the first team for good."));
		const rec = c.bRec || { w: 0, d: 0, l: 0, last: "" };
		const ys = c.youthStats || { apps: 0, goals: 0, debuts: 0 };
		const stats = el("div", "mp-stats");
		stats.append(mpStat("Record", `${rec.w}W ${rec.d}D ${rec.l}L`));
		if (rec.last) { stats.append(mpStat("Last match", rec.last.replace(/^B-Team (\S+) /, "$1 v "))); }
		stats.append(mpStat("First-team games by U21s", `${ys.apps}${ys.debuts ? ` (${ys.debuts} from the B-team)` : ""}`));
		bCard.append(stats);
		const bActs = el("div", "mp-acts");
		const scRiv = el("button", "", "Find players at other B-teams"); scRiv.type = "button";
		scRiv.title = "Your chief scout looks at rival reserve sides for a young player you can sign";
		scRiv.addEventListener("click", () => scoutBTeam("rival"));
		const scOwn = el("button", "", "Scout report on my B-team"); scOwn.type = "button";
		scOwn.title = "Your scout names the best prospect in your B-team and shows his potential";
		scOwn.addEventListener("click", () => scoutBTeam("own"));
		const yxi = el("button", "", "Play a youth XI next match"); yxi.type = "button";
		yxi.title = "Picks your first-team line-up from players aged 21 or under, calling up B-team players if needed";
		yxi.addEventListener("click", () => pickYouthXI(21));
		bActs.append(scRiv, scOwn, yxi);
		bCard.append(bActs);
		bCard.append(el("span", "eyebrow", "Your B-team players"));
		if (!bt.length) { bCard.append(el("p", "mp-help", "No players yet. Find players at other B-teams to sign some.")); }
		const bul = el("ul", "mp-list");
		for (const pl of bt) {
			const avgR = pl.bApps ? (pl.bRsum / pl.bApps).toFixed(1) : "–";
			const cu = el("button", "", "Call up for next match"); cu.type = "button";
			cu.title = "He joins the first-team bench for the next match, then goes back to the B-team";
			cu.addEventListener("click", () => callUpBTeam(pl.id));
			const pr = el("button", "", "To first team"); pr.type = "button";
			pr.title = "He joins the first-team squad for good";
			pr.addEventListener("click", () => promoteBTeam(pl.id));
			bul.append(mpRow(POS_LABEL[pl.pos], `${pl.name}, ${pl.age}`, `OVR ${ovrOf(pl)} · Potential ${pl.bScouted ? Math.round(pl.pot) : "?"} · ${pl.bApps || 0} games, ${pl.bGoals || 0} goals, rating ${avgR}`, [ cu, pr ], pl.age > 21 ? "Over 21: ready for the first team" : ""));
		}
		bCard.append(bul);
		if (Array.isArray(c.bFinds) && c.bFinds.length) {
			bCard.append(el("span", "eyebrow", "Players your scout found"));
			const finds = el("ul", "mp-list b-finds");
			c.bFinds.forEach((f, idx) => {
				const sb = el("button", "", `Sign for ${money(f.fee)}`); sb.type = "button";
				sb.disabled = c.budget + 1e-9 < f.fee || bt.length >= BTEAM_MAX;
				sb.title = bt.length >= BTEAM_MAX ? "Your B-team is full: move a player up or release one first" : c.budget + 1e-9 < f.fee ? "Not enough money" : "Sign him into your B-team";
				sb.addEventListener("click", () => signBTeamFind(idx));
				finds.append(mpRow(POS_LABEL[f.pl.pos], `${f.pl.name}, ${f.pl.age}`, `${f.from} · OVR ${ovrOf(f.pl)} · Potential ${Math.round(f.pl.pot)}`, [ sb ]));
			});
			bCard.append(finds);
		}
		host.append(bCard);

		// 2. International Duty Card: one choice per player, with the choices explained once.
		const calls = clubIntlCallups(league);
		const iCard = el("div", "lg-intlduty mp-card");
		const nextBrk = typeof INTL_BREAKS !== "undefined" ? INTL_BREAKS.find(r => r >= league.round) : null;
		const ih = el("div", "mp-hdr");
		ih.append(el("h4", "", "International duty"), el("span", "mp-count", `${calls.length} called up`));
		iCard.append(ih);
		if (nextBrk !== undefined && nextBrk !== null) { iCard.append(el("p", "mp-help", `Next international break: after matchday ${nextBrk}.`)); }
		if (!calls.length) {
			iCard.append(el("p", "mp-help", "None of your players are expected to be called up."));
		} else {
			const key = el("dl", "mp-key");
			for (const [ t, d ] of [ [ "Let him go", "He plays for his country. He comes back a little tired." ], [ "Half game", "You ask his country to play him for 45 minutes at most." ], [ "Keep him", "He stays and rests, but his morale drops. In a qualifier, the club can get a 1-match ban." ] ]) { key.append(el("dt", "", t), el("dd", "", d)); }
			iCard.append(key);
			const counts = { release: 0, cap45: 0, refuse: 0 };
			const fitCalls = calls.filter(cl => !(cl.pl.inj > 0));
			// One click for the whole list: most managers treat a break the same way for everyone.
			if (fitCalls.length > 1) {
				const all = el("div", "intl-duty-all");
				all.append(el("span", "mp-meta", "Everyone:"));
				for (const [ val, lbl ] of [ [ "release", "Let all go" ], [ "cap45", "Half game for all" ], [ "refuse", "Keep all" ] ]) {
					const on = fitCalls.every(cl => cl.decision === val), b = el("button", on ? "on" : "", lbl); b.type = "button"; b.setAttribute("aria-pressed", String(on));
					b.addEventListener("click", () => setIntlDutyAll(fitCalls.map(cl => keyOf(cl.pl)), val));
					all.append(b);
				}
				iCard.append(all);
			}
			const iul = el("ul", "mp-list intl-duty-list");
			for (const { pl, nation, decision } of calls) {
				// An injured man does not travel (applyClubIntlDuty skips him), so there is no choice to make.
				if (pl.inj > 0) {
					iul.append(mpRow(pl.nat, pl.name, `${nation} · ${POS_LABEL[pl.pos] || pl.pos} · OVR ${ovrOf(pl)}`, [], `Injured: stays with the club (${pl.inj} more game${pl.inj === 1 ? "" : "s"})`));
					continue;
				}
				counts[decision] = (counts[decision] || 0) + 1;
				const seg = el("span", "mp-seg");
				for (const [ val, lbl ] of [ [ "release", "Let him go" ], [ "cap45", "Half game" ], [ "refuse", "Keep him" ] ]) {
					const b = el("button", decision === val ? "on" : "", lbl);
					b.type = "button";
					b.setAttribute("aria-pressed", String(decision === val));
					b.addEventListener("click", () => setIntlDuty(keyOf(pl), val));
					seg.append(b);
				}
				iul.append(mpRow(pl.nat, pl.name, `${nation} · ${POS_LABEL[pl.pos] || pl.pos} · OVR ${ovrOf(pl)} · Fitness ${fitOf(pl)}%`, [ seg ]));
			}
			if (calls.length > 6) {
				const det = el("details", "mp-more");
				const hurt = calls.length - fitCalls.length;
				det.append(el("summary", "", `Show all ${calls.length} players (${counts.release} going, ${counts.cap45} half game, ${counts.refuse} kept${hurt ? `, ${hurt} injured` : ""})`), iul);
				iCard.append(det);
			} else {
				iCard.append(iul);
			}
		}
		host.append(iCard);
		if (typeof renderPhase3Cards === "function") { renderPhase3Cards(host); }
	}

	queueMicrotask(() => {
		if (window.__ff) {
			Object.assign(window.__ff, {
				hireStaff, ASSIST_STYLES, assistStyleOf, clubAssistStyle, refreshAssistPool, letAssistantManage,
				ensureBTeam, simBTeamWeek, scoutBTeam, signBTeamFind, callUpBTeam, returnBTeamCallups, promoteBTeam,
				pickYouthXI, setYouthPhilosophy,
				clubIntlCallups, setIntlDuty, setIntlDutyAll, isIntlRefused, applyClubIntlDuty, renderManagerPlus
			});
		}
	});

	/* ---------- Phase 2: Half-Time Team Talks, Live Touchline Shouts, Pre-Match Scout Report & Medical Red-Zone ---------- */
	const HT_TALKS = {
		demand: { label: "Demand more", desc: "Strong lift when trailing or level" },
		enjoy: { label: "No pressure, enjoy it", desc: "Lifts young players & calms nerves" },
		focus: { label: "Don't get complacent", desc: "Keeps a winning side sharp" },
		passion: { label: "Show passion", desc: "Fires up the dressing room (+stamina)" }
	};
	let htTalkDone = false;
	function giveHalfTimeTalk (kind) {
		if (state !== "half" || htTalkDone || !HT_TALKS[kind]) { return null; }
		htTalkDone = true;
		const lead = score[0] - score[1];
		const c = league && league.club;
		const manBonus = clubAssistStyle(c) === "man" ? 1.3 : 1;
		let delta = 0, msg = "";
		if (kind === "demand") {
			delta = lead <= 0 ? 0.22 * manBonus : -0.05;
			msg = lead <= 0 ? "The squad fires up — determined to turn this around." : "A few raised eyebrows — you're already ahead.";
		} else if (kind === "enjoy") {
			const kids = c ? c.squad.slice(0, 11).filter(p => p && p.age <= 21) : [];
			for (const p of kids) { p.morale = clamp((p.morale || 70) + 4, 5, 100); }
			delta = (0.14 + Math.min(0.12, kids.length * 0.02)) * manBonus;
			msg = kids.length ? `The youngsters relax and smile (${kids.length} U21s lifted).` : "Nerves settle across the dressing room.";
		} else if (kind === "focus") {
			delta = lead > 0 ? 0.2 * manBonus : 0.08;
			msg = lead > 0 ? "Heads nod — nobody is switching off after the break." : "Calm focus heading back out.";
		} else {
			for (const p of players) { if (p.team === 0) { p.sta = Math.min(1, staOf(p) + 0.04); } }
			delta = 0.16 * manBonus;
			msg = "Big roar in the dressing room — legs feel lighter for the second half.";
		}
		if (typeof swing === "function") { swing(0, delta); }
		const out = $("htTalkNote");
		if (out) { out.textContent = msg; }
		document.querySelectorAll("#htTalkBar button").forEach(b => { b.disabled = true; });
		toast(`Half-time talk: ${HT_TALKS[kind].label}`, "#7fd49b");
		return { kind, delta: round1(delta), msg };
	}
	function renderHalfTimeTalk () {
		htTalkDone = false;
		const host = $("ovQuick");
		if (!host || state !== "half" || tut) { return; }
		const old = $("htTalkWrap");
		if (old) { old.remove(); }
		const wrap = el("div", "ht-talk");
		wrap.id = "htTalkWrap";
		wrap.append(el("span", "eyebrow", "Half-time team talk"));
		const bar = el("div", "ht-talk-bar");
		bar.id = "htTalkBar";
		for (const [ k, info ] of Object.entries(HT_TALKS)) {
			const b = el("button", "", info.label);
			b.type = "button";
			b.title = info.desc;
			b.addEventListener("click", () => giveHalfTimeTalk(k));
			bar.append(b);
		}
		const note = el("p", "detail", "Pick one message before the second half.");
		note.id = "htTalkNote";
		wrap.append(bar, note);
		host.append(wrap);
		host.hidden = false;
	}

	/* --- Live Touchline Shouts (15s cooldown during live play) --- */
	const SHOUTS = {
		encourage: { label: "Encourage", swing: 0.12, msg: "Touchline shout: Encourage! The team responds." },
		demand: { label: "Demand more", swing: 0.16, msg: "Touchline shout: Demand more! Tempo picks up." },
		calm: { label: "Calm down", swing: 0.14, msg: "Touchline shout: Calm down! Composure returns." },
		push: { label: "Push up", swing: 0.13, msg: "Touchline shout: Push up! Pressing higher." }
	};
	let lastShoutAt = -99999;
	function touchlineShout (kind = "encourage") {
		if (state !== "play" || tut || !SHOUTS[kind]) { return null; }
		if (frame - lastShoutAt < 60 * 15) {
			const left = Math.ceil((60 * 15 - (frame - lastShoutAt)) / 60);
			toast(`Touchline shout cooling down (${left}s)`, "#f2b52e");
			return null;
		}
		lastShoutAt = frame;
		const sh = SHOUTS[kind];
		const c = league && league.club;
		const boost = clubAssistStyle(c) === "man" ? 1.25 : 1;
		let amt = sh.swing * boost;
		if (kind === "calm" && typeof momentum === "number" && momentum < 0) { amt += Math.min(0.18, -momentum * 0.45); }
		if (typeof swing === "function") { swing(0, amt); }
		toast(sh.msg, "#7fd49b");
		return { kind, amt: round1(amt) };
	}

	/* --- Pre-Match Opposition Scout Report --- */
	function preMatchScoutReport () {
		const c = league && league.club;
		if (!c || !oppSquad || !oppSquad.length) { return ""; }
		const scLvl = staffLvl(c, "scout");
		const tacBonus = clubAssistStyle(c) === "tactician" ? 1 : 0;
		const depth = scLvl + tacBonus;
		const weakDef = oppSquad.filter(q => q.pos === "def").sort((a, b) => ovrOf(a) - ovrOf(b))[0];
		const fastFwd = oppSquad.filter(q => q.pos === "fwd" || q.pos === "mid").sort((a, b) => (b.pac || 0) - (a.pac || 0))[0];
		const counter = press[1] === "high"
			? "They press high — Counter or Direct balls in behind will hurt them."
			: press[1] === "low"
				? "They sit deep — Possession and patient width will unlock them."
				: style[1] === "direct"
					? "Direct side — keep a compact line and win second balls."
					: "Balanced shape — win midfield duels to control tempo.";
		const bits = [ counter ];
		if (depth >= 1 && weakDef) { bits.push(`Target ${weakDef.name} (DEF ${weakDef.def}) at the back.`); }
		if (depth >= 2 && fastFwd) { bits.push(`Watch ${fastFwd.name}'s pace (${fastFwd.pac}) on transitions.`); }
		return `Scout report: ${bits.join(" ")}`;
	}

	/* --- Medical Red-Zone Warnings --- */
	function medicalRedZone (c = league && league.club) {
		if (!c || !league) { return []; }
		const fitCoach = staffLvl(c, "fitness");
		const threshold = fitCoach >= 3 ? 68 : 62;
		return slotsFor(league.fmt)
			.map(i => c.squad[i])
			.filter(pl => pl && !(pl.inj > 0 || pl.ban > 0) && fitOf(pl) < threshold);
	}
	function medicalRedZoneNote (c = league && league.club) {
		const red = medicalRedZone(c);
		if (!red.length) { return ""; }
		return `Medical red zone (high injury risk — rest or sub by 60'): ${red.slice(0, 4).map(p => `${p.name} ${fitOf(p)}%`).join(", ")}${red.length > 4 ? ` +${red.length - 4} more` : ""}.`;
	}

	queueMicrotask(() => {
		if (window.__ff) {
			Object.assign(window.__ff, {
				HT_TALKS, giveHalfTimeTalk, renderHalfTimeTalk,
				SHOUTS, touchlineShout, resetShoutCooldown: () => { lastShoutAt = -99999; },
				preMatchScoutReport, medicalRedZone, medicalRedZoneNote
			});
		}
	});

	/* ---------- Phase 3: Loan Recalls, Sell-On & Buy-Back Clauses, and Player Promises ---------- */

	/* --- 1. Mid-Season Loan Recall --- */
	function recallLoan (who) {
		const c = league && league.club;
		if (!c || typeof loanedOut !== "function") { return false; }
		const list = loanedOut(c);
		const idx = list.findIndex(L => L && L.pl && (L.pl === who || L.pl.id === who || L.pl.name === who));
		if (idx < 0) { return false; }
		const cap = typeof BENCH_MAX === "number" ? BENCH_MAX : BENCH;
		if (c.bench.length >= cap) {
			lastDeal = `First-team bench is full (${c.bench.length}/${cap}): free a slot before recalling ${list[idx].pl.name}.`;
			afterClubChange();
			return false;
		}
		const [ item ] = list.splice(idx, 1);
		item.pl.fit = clamp(fitOf(item.pl) + 6, 40, 100);
		c.bench.push(item.pl);
		const from = TEAMS[item.to] ? TEAMS[item.to].name : "his loan club";
		lastDeal = `Recalled ${item.pl.name} early from ${from} onto the first-team bench.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return true;
	}

	/* --- 2. Sell-On (20%) & Buy-Back Clauses --- */
	function ensureClauses (c) {
		if (!c) { return []; }
		if (!Array.isArray(c.clauses)) { c.clauses = []; }
		return c.clauses;
	}
	function sellWithClause (who, clauseType = "sellon") {
		const c = league && league.club;
		if (!c || ![ "sellon", "buyback" ].includes(clauseType)) { return null; }
		const all = [ ...c.squad, ...c.bench ];
		const pl = findPl(all, who);
		if (!pl) { return null; }
		if (all.length <= (typeof LOAN_MIN_SQUAD === "number" ? LOAN_MIN_SQUAD : 14)) {
			lastDeal = "Keep at least 14 players in your squad before selling.";
			afterClubChange();
			return null;
		}
		// Discount upfront fee slightly (10%) in exchange for a 20% sell-on or a fixed buy-back option.
		const baseVal = valueOf(pl);
		const fee = round1(Math.max(0.05, baseVal * 0.9));
		const buybackPrice = round1(Math.max(fee + 0.1, baseVal * 1.45));
		c.squad = c.squad.filter(p => p !== pl);
		c.bench = c.bench.filter(p => p !== pl);
		refillSquad(c);
		c.budget = round1(c.budget + fee);
		const cl = {
			id: keyOf(pl),
			pl: { ...pl },
			kind: clauseType,
			pct: clauseType === "sellon" ? 0.2 : 0,
			buyback: clauseType === "buyback" ? buybackPrice : 0,
			soldSeason: league.season,
			soldRound: league.round,
			paid: false
		};
		ensureClauses(c).push(cl);
		const desc = clauseType === "sellon" ? "20% sell-on clause" : `buy-back at ${money(buybackPrice)}`;
		lastDeal = `Sold ${pl.name} for ${money(fee)} with a ${desc}.`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return cl;
	}
	function exerciseBuyBack (id) {
		const c = league && league.club;
		if (!c) { return false; }
		const clauses = ensureClauses(c);
		const idx = clauses.findIndex(x => x.id === id && x.kind === "buyback");
		if (idx < 0) { return false; }
		const cl = clauses[idx];
		const cap = typeof BENCH_MAX === "number" ? BENCH_MAX : BENCH;
		if (c.bench.length >= cap) { lastDeal = `Bench is full (${c.bench.length}/${cap}): free a slot before buying back ${cl.pl.name}.`; afterClubChange(); return false; }
		if (c.budget + 1e-9 < cl.buyback) { lastDeal = `Need ${money(cl.buyback)} to trigger ${cl.pl.name}'s buy-back clause.`; afterClubChange(); return false; }
		c.budget = round1(c.budget - cl.buyback);
		const pl = ensurePlayer({ ...cl.pl, morale: 82 });
		// Player improved slightly while away.
		if (pl.age <= 24 && (pl.pot || 0) > ovrOf(pl)) {
			const k = pl.pos === "gk" ? "def" : [ "pac", "sho", "pas", "def" ][Math.floor(Math.random() * 4)];
			pl[k] = clamp((pl[k] || 50) + 1, 1, 99);
		}
		c.bench.push(pl);
		clauses.splice(idx, 1);
		lastDeal = `Triggered buy-back clause: ${pl.name} returns for ${money(cl.buyback)}!`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return true;
	}
	function settleSellOnClauses () {
		const c = league && league.club;
		if (!c) { return 0; }
		const clauses = ensureClauses(c);
		let paidTotal = 0;
		for (const cl of clauses) {
			if (cl.kind !== "sellon" || cl.paid) { continue; }
			// Small weekly chance after a few rounds that his new club sells him on for a profit.
			const ageGap = (league.season - cl.soldSeason) * 38 + (league.round - cl.soldRound);
			if (ageGap >= 4 && Math.random() < 0.06) {
				const onward = round1(Math.max(0.2, valueOf(cl.pl) * (1.2 + Math.random() * 0.5)));
				const cut = round1(onward * cl.pct);
				c.budget = round1(c.budget + cut);
				cl.paid = true;
				paidTotal = round1(paidTotal + cut);
				const note = `Sell-on windfall: ${cl.pl.name} moved on for ${money(onward)} — your 20% clause pays ${money(cut)}!`;
				league.news = `${league.news || ""} ${note}`.trim();
				c.log = [ ...(c.log || []), note ].slice(-10);
			}
		}
		c.clauses = clauses.filter(cl => !cl.paid);
		return paidTotal;
	}

	/* --- 3. Player Promises --- */
	const PROMISES = {
		starts: { label: "Start 2 of next 4", need: 2, games: 4 },
		loan: { label: "Loan move soon", need: 1, games: 6 }
	};
	function ensurePromises (c) {
		if (!c) { return []; }
		if (!Array.isArray(c.promises)) { c.promises = []; }
		return c.promises;
	}
	function makePromise (who, kind = "starts") {
		const c = league && league.club;
		if (!c || !PROMISES[kind]) { return null; }
		const pl = findPl([ ...c.squad, ...c.bench ], who);
		if (!pl) { return null; }
		const list = ensurePromises(c);
		const existing = list.find(p => p.id === keyOf(pl));
		if (existing) { lastDeal = `You already have an active promise to ${pl.name} (${PROMISES[existing.kind].label}).`; afterClubChange(); return existing; }
		const spec = PROMISES[kind];
		const pr = { id: keyOf(pl), name: pl.name, kind, done: 0, need: spec.need, left: spec.games };
		list.push(pr);
		pl.morale = clamp((pl.morale || 70) + 8, 5, 100);
		lastDeal = `Promised ${pl.name}: "${spec.label}" (morale +8).`;
		c.log = [ ...(c.log || []), lastDeal ].slice(-10);
		afterClubChange();
		return pr;
	}
	function tickPromises (played) {
		const c = league && league.club;
		if (!c) { return []; }
		const list = ensurePromises(c), notes = [];
		const keep = [];
		for (const pr of list) {
			const pl = findPl([ ...c.squad, ...c.bench ], pr.id);
			const outOnLoan = typeof loanedOut === "function" && loanedOut(c).some(L => L.pl && keyOf(L.pl) === pr.id);
			if (pr.kind === "loan" && outOnLoan) {
				notes.push(`Promise kept: ${pr.name} got his loan move.`);
				continue;
			}
			if (!pl) { continue; }
			if (pr.kind === "starts" && playedIn(played, pl)) { pr.done++; }
			pr.left--;
			if (pr.done >= pr.need) {
				pl.morale = clamp((pl.morale || 70) + 6, 5, 100);
				notes.push(`Promise kept: ${pl.name} started ${pr.done} games (morale +6).`);
			} else if (pr.left <= 0) {
				const drop = clubAssistStyle(c) === "man" ? 8 : 14;
				pl.morale = clamp((pl.morale || 70) - drop, 5, 100);
				notes.push(`Promise broken: ${pl.name} is frustrated (morale −${drop}).`);
			} else {
				keep.push(pr);
			}
		}
		c.promises = keep;
		if (notes.length) {
			league.news = `${league.news || ""} ${notes.join(" ")}`.trim();
			c.log = [ ...(c.log || []), ...notes ].slice(-10);
		}
		return notes;
	}

	/* --- Render Phase 3 Card (Loans, Clauses & Promises) on Club Tab --- */
	function renderPhase3Cards (host) {
		const c = league && league.club;
		if (!c || !host) { return; }
		const loans = typeof loanedOut === "function" ? loanedOut(c) : [];
		const clauses = ensureClauses(c);
		const promises = ensurePromises(c);
		const card = el("div", "lg-phase3 mp-card");
		const hd = el("div", "mp-hdr"); hd.append(el("h4", "", "Loans, promises and sales")); card.append(hd);
		// Loaned-out players, each with a Recall button
		if (loans.length) {
			card.append(el("span", "eyebrow", `Out on loan (${loans.length})`));
			const lul = el("ul", "mp-list");
			for (const L of loans) {
				const clubName = TEAMS[L.to] ? TEAMS[L.to].name : "his loan club";
				const rb = el("button", "", "Bring him back"); rb.type = "button";
				rb.title = "End the loan now: he joins your first-team bench";
				rb.addEventListener("click", () => recallLoan(L.pl.id));
				lul.append(mpRow(POS_LABEL[L.pl.pos], `${L.pl.name}, ${L.pl.age}`, `On loan at ${clubName} · OVR ${ovrOf(L.pl)}`, [ rb ]));
			}
			card.append(lul);
		}
		// Sell-on and buy-back clauses still running
		if (clauses.length) {
			card.append(el("span", "eyebrow", `Players sold with a clause (${clauses.length})`));
			const cul = el("ul", "mp-list");
			for (const cl of clauses) {
				const desc = cl.kind === "sellon" ? "You get 20% when his new club sells him" : `You can buy him back for ${money(cl.buyback)}`;
				const btns = [];
				if (cl.kind === "buyback") {
					const bb = el("button", "", `Buy back for ${money(cl.buyback)}`); bb.type = "button";
					bb.disabled = c.budget + 1e-9 < cl.buyback;
					bb.addEventListener("click", () => exerciseBuyBack(cl.id));
					btns.push(bb);
				}
				cul.append(mpRow(POS_LABEL[cl.pl.pos], cl.pl.name, `OVR ${ovrOf(cl.pl)} · ${desc}`, btns));
			}
			card.append(cul);
		}
		// Young bench players: a promise of games, or a sale that keeps a stake in him
		const youngBench = c.bench.filter(p => p && p.age <= 24 && !p.loan && !p.bCallup).slice(0, 3);
		if (youngBench.length) {
			card.append(el("span", "eyebrow", "Young players on your bench"));
			card.append(el("p", "mp-help", "Promise one of them games to lift his morale, or sell him for 10% less now and keep a stake in him."));
			const yul = el("ul", "mp-list");
			for (const pl of youngBench) {
				const fee = round1(Math.max(0.05, valueOf(pl) * 0.9)), back = round1(Math.max(fee + 0.1, valueOf(pl) * 1.45));
				const promised = promises.some(x => x.id === keyOf(pl));
				const pBtn = el("button", "", promised ? "Promised" : "Promise games"); pBtn.type = "button";
				pBtn.disabled = promised;
				pBtn.title = "Promise him 2 starts in the next 4 matches: morale +8 now, a bigger drop if you break it";
				pBtn.addEventListener("click", () => makePromise(pl.id, "starts"));
				const sBtn = el("button", "", `Sell for ${money(fee)} + 20% later`); sBtn.type = "button";
				sBtn.title = "Sell now; when his new club sells him on, you get 20% of that fee";
				sBtn.addEventListener("click", () => sellWithClause(pl.id, "sellon"));
				const bBtn = el("button", "", `Sell for ${money(fee)}, buy back ${money(back)}`); bBtn.type = "button";
				bBtn.title = `Sell now, with the right to buy him back later for ${money(back)}`;
				bBtn.addEventListener("click", () => sellWithClause(pl.id, "buyback"));
				yul.append(mpRow(POS_LABEL[pl.pos], `${pl.name}, ${pl.age}`, `OVR ${ovrOf(pl)} · Morale ${pl.morale}`, [ pBtn, sBtn, bBtn ]));
			}
			card.append(yul);
		}
		// Promises still running
		if (promises.length) {
			card.append(el("span", "eyebrow", `Promises you made (${promises.length})`));
			const pul = el("ul", "mp-list");
			for (const pr of promises) {
				const li = el("li");
				li.append(el("span", "mp-who", `${pr.name}: ${PROMISES[pr.kind].label} (${pr.done} of ${pr.need} done, ${pr.left} match${pr.left === 1 ? "" : "es"} left)`));
				pul.append(li);
			}
			card.append(pul);
		}
		if (card.children.length === 1) { card.append(el("p", "mp-help", "No loans, promises or clauses right now.")); }
		host.append(card);
	}

	queueMicrotask(() => {
		if (window.__ff) {
			Object.assign(window.__ff, {
				recallLoan, ensureClauses, sellWithClause, exerciseBuyBack, settleSellOnClauses,
				PROMISES, makePromise, tickPromises
			});
		}
	});
