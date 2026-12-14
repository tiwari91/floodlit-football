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
		return ASSIST_STYLE_KEYS[hashStr(st.name || "asst") % ASSIST_STYLE_KEYS.length];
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
				name: `${FIRST[Math.floor(Math.random() * FIRST.length)]} ${SURNAMES[Math.floor(Math.random() * SURNAMES.length)]}`,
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
		const pl = genPlayer(pos, base, null, Math.random, { nat: localNat() });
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
		if (bt.length >= BTEAM_MAX) { lastDeal = `Your B-team is full (${BTEAM_MAX}/${BTEAM_MAX}). Promote or release someone first.`; afterClubChange(); return false; }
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
			lastDeal = `First-team bench is full (${c.bench.length}/${cap}): sell or release someone before promoting ${pl.name}.`;
			afterClubChange();
			return false;
		}
		bt.splice(i, 1);
		delete pl.bCallup;
		c.bench.push(pl);
		lastDeal = `Promoted ${pl.name} (${POS_LABEL[pl.pos]}, ${pl.age}, OVR ${ovrOf(pl)}) permanently from the B-team.`;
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
					if (pl) { out.push({ pl, nat: s.nat, nation: s.ident.name, decision: duty[keyOf(pl)] || "release" }); }
				}
			}
		}
		return out;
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
				pl.fit = clamp(fitOf(pl) + 4, 40, 100);
				const drop = Math.round((competitive ? 12 : 5) * (manMgr ? 0.55 : 1));
				pl.morale = clamp((pl.morale || 70) - drop, 5, 100);
				// Competitive refusal without a fatigue/medical excuse risks a 1-match FIFA club ban.
				const medicalExcuse = fitOf(pl) < 72 || manMgr;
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
		// 1. B-Team / U21 Card
		const bt = c.bTeam;
		const bCard = el("div", "lg-bteam");
		const bh = el("div", "acad-hdr");
		bh.append(el("h4", "", `B-Team / U21 (${bt.length}/${BTEAM_MAX})`));
		const bActs = el("span", "acad-bulk");
		const scOwn = el("button", "", "Scout B-Team"); scOwn.type = "button";
		scOwn.addEventListener("click", () => scoutBTeam("own"));
		const scRiv = el("button", "", "Scout rival B-teams"); scRiv.type = "button";
		scRiv.addEventListener("click", () => scoutBTeam("rival"));
		const yxi = el("button", "primary", "Pick Youth XI"); yxi.type = "button";
		yxi.addEventListener("click", () => pickYouthXI(21));
		bActs.append(scOwn, scRiv, yxi);
		bh.append(bActs);
		bCard.append(bh);
		const rec = c.bRec || { w: 0, d: 0, l: 0, last: "" };
		const ys = c.youthStats || { apps: 0, goals: 0, debuts: 0 };
		bCard.append(el("p", "detail", `Reserve record: ${rec.w}W ${rec.d}D ${rec.l}L${rec.last ? ` · Last: ${rec.last}` : ""}. Senior U21 appearances: ${ys.apps}${ys.debuts ? ` (${ys.debuts} B-team call-up${ys.debuts === 1 ? "" : "s"})` : ""}.`));
		if (Array.isArray(c.bFinds) && c.bFinds.length) {
			const finds = el("ul", "academy b-finds");
			c.bFinds.forEach((f, idx) => {
				const li = el("li");
				li.append(el("span", "pos", POS_LABEL[f.pl.pos]), el("span", "who", `${f.pl.name}, ${f.pl.age} (${f.from}) · OVR ${ovrOf(f.pl)} · POT ${Math.round(f.pl.pot)}`));
				const sb = el("button", "primary", `Sign to B-Team · ${money(f.fee)}`); sb.type = "button";
				sb.disabled = c.budget + 1e-9 < f.fee || bt.length >= BTEAM_MAX;
				sb.addEventListener("click", () => signBTeamFind(idx));
				li.append(sb);
				finds.append(li);
			});
			bCard.append(el("span", "eyebrow", "Scouted from rival B-teams"), finds);
		}
		const bul = el("ul", "academy");
		for (const pl of bt) {
			const li = el("li");
			const avgR = pl.bApps ? (pl.bRsum / pl.bApps).toFixed(1) : "–";
			const info = el("span", "who");
			info.append(
				el("b", "", `${pl.name}, ${pl.age}`),
				el("span", "acad-meta", ` · OVR ${ovrOf(pl)} · POT ${pl.bScouted ? Math.round(pl.pot) : "?"} · ${pl.bApps || 0} apps, ${pl.bGoals || 0}G, avg ${avgR}`)
			);
			li.append(el("span", "pos", POS_LABEL[pl.pos]), info);
			const cu = el("button", "", "Call up (1 match)"); cu.type = "button";
			cu.title = "Temporarily add to the first-team bench for the next match (returns to B-team after)";
			cu.addEventListener("click", () => callUpBTeam(pl.id));
			const pr = el("button", "", "Promote"); pr.type = "button";
			pr.addEventListener("click", () => promoteBTeam(pl.id));
			const acts = el("span", "acts"); acts.append(cu, pr);
			li.append(acts);
			bul.append(li);
		}
		bCard.append(bul);
		host.append(bCard);

		// 2. International Duty Card
		const calls = clubIntlCallups(league);
		const iCard = el("div", "lg-intlduty");
		const nextBrk = typeof INTL_BREAKS !== "undefined" ? INTL_BREAKS.find(r => r >= league.round) : null;
		iCard.append(
			el("h4", "", `International Duty (${calls.length} called up)`),
			el("p", "detail", nextBrk !== undefined && nextBrk !== null
				? `Next international break after matchday ${nextBrk}. Release players, request a 45-min cap, or withdraw them to stay fresh (refusing competitive qualifiers risks morale drop & FIFA 1-match ban).`
				: "Manage international duty release rules for your squad's internationals.")
		);
		if (!calls.length) {
			iCard.append(el("p", "detail", "None of your current squad are projected for international call-ups."));
		} else {
			const iul = el("ul", "academy intl-duty-list");
			for (const { pl, nation, decision } of calls) {
				const li = el("li");
				li.append(
					el("span", "pos", pl.nat),
					el("span", "who", `${pl.name} (${nation}) · OVR ${ovrOf(pl)} · Fit ${fitOf(pl)}%`)
				);
				const acts = el("span", "acts");
				for (const [ val, lbl ] of [ [ "release", "Release" ], [ "cap45", "45m cap" ], [ "refuse", "Refuse" ] ]) {
					const b = el("button", decision === val ? "primary" : "", lbl);
					b.type = "button";
					b.setAttribute("aria-pressed", String(decision === val));
					b.addEventListener("click", () => setIntlDuty(pl.id, val));
					acts.append(b);
				}
				li.append(acts);
				iul.append(li);
			}
			iCard.append(iul);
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
				clubIntlCallups, setIntlDuty, isIntlRefused, applyClubIntlDuty, renderManagerPlus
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
		const card = el("div", "lg-phase3");
		card.append(el("h4", "", "Loans, Clauses & Promises"));
		// Loaned-out players with Recall button
		if (loans.length) {
			card.append(el("span", "eyebrow", `Out on loan (${loans.length})`));
			const lul = el("ul", "academy");
			for (const L of loans) {
				const li = el("li");
				const clubName = TEAMS[L.to] ? TEAMS[L.to].name : "loan club";
				li.append(el("span", "pos", POS_LABEL[L.pl.pos]), el("span", "who", `${L.pl.name}, ${L.pl.age} at ${clubName} · OVR ${ovrOf(L.pl)}`));
				const rb = el("button", "", "Recall"); rb.type = "button";
				rb.addEventListener("click", () => recallLoan(L.pl.id));
				li.append(rb);
				lul.append(li);
			}
			card.append(lul);
		}
		// Active sell-on & buy-back clauses
		if (clauses.length) {
			card.append(el("span", "eyebrow", `Transfer clauses (${clauses.length})`));
			const cul = el("ul", "academy");
			for (const cl of clauses) {
				const li = el("li");
				const desc = cl.kind === "sellon" ? "20% sell-on clause active" : `Buy-back option: ${money(cl.buyback)}`;
				li.append(el("span", "pos", POS_LABEL[cl.pl.pos]), el("span", "who", `${cl.pl.name} · OVR ${ovrOf(cl.pl)} · ${desc}`));
				if (cl.kind === "buyback") {
					const bb = el("button", "primary", `Buy back · ${money(cl.buyback)}`); bb.type = "button";
					bb.disabled = c.budget + 1e-9 < cl.buyback;
					bb.addEventListener("click", () => exerciseBuyBack(cl.id));
					li.append(bb);
				}
				cul.append(li);
			}
			card.append(cul);
		}
		// Quick Sell with Clause for young bench players (age <= 24)
		const youngBench = c.bench.filter(p => p && p.age <= 24 && !p.loan && !p.bCallup).slice(0, 3);
		if (youngBench.length) {
			card.append(el("span", "eyebrow", "Young squad deals & promises"));
			const yul = el("ul", "academy");
			for (const pl of youngBench) {
				const li = el("li");
				li.append(el("span", "pos", POS_LABEL[pl.pos]), el("span", "who", `${pl.name}, ${pl.age} · OVR ${ovrOf(pl)} · Morale ${pl.morale}`));
				const acts = el("span", "acts");
				const pBtn = el("button", "", "Promise 2/4 starts"); pBtn.type = "button";
				pBtn.addEventListener("click", () => makePromise(pl.id, "starts"));
				const sBtn = el("button", "", "Sell + 20% sell-on"); sBtn.type = "button";
				sBtn.addEventListener("click", () => sellWithClause(pl.id, "sellon"));
				const bBtn = el("button", "", "Sell + buy-back"); bBtn.type = "button";
				bBtn.addEventListener("click", () => sellWithClause(pl.id, "buyback"));
				acts.append(pBtn, sBtn, bBtn);
				li.append(acts);
				yul.append(li);
			}
			card.append(yul);
		}
		// Active promises
		if (promises.length) {
			card.append(el("span", "eyebrow", `Active promises (${promises.length})`));
			const pul = el("ul", "academy");
			for (const pr of promises) {
				const li = el("li");
				li.append(el("span", "who", `${pr.name}: ${PROMISES[pr.kind].label} (${pr.done}/${pr.need} done, ${pr.left} match${pr.left === 1 ? "" : "es"} left)`));
				pul.append(li);
			}
			card.append(pul);
		}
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
