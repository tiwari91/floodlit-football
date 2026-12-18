	/* ---------- young prospects ----------
	   The assistant's list of young players on the market who are growing right now: 21 or under, ranked
	   by room to grow, how fast they have improved, age and price. Players your chief scout found at other
	   B-teams (18s) are on it too. A man you have not scouted shows the usual range for his rating and a
	   wider one for his potential; the list never shows more than your scouts know. Nothing here throws
	   the game's dice: the same player reads the same every time, and matches are not touched. */
	const PROSPECT_AGE = 21, PROSPECT_SHOW = 6;
	// How much he has improved in the last year. Another club's player carries no history, so it is read
	// from his age and his room to grow, the same for him every time (from his name, not the dice).
	function yearGain (pl) {
		if (!pl || (pl.age || 99) > 23) { return 0; }
		const room = Math.max(0, (pl.pot || 0) - ovrOf(pl)), f = 0.1 + (hashStr(String(pl.name) + "grew") % 100) / 400;
		return Math.round(room * f * (pl.age <= 19 ? 1.2 : 1));
	}
	// January is half a season: what he has done so far this season. In the summer: all of last season.
	const recentGain = pl => (league && league.round === JANUARY ? { n: Math.round(yearGain(pl) / 2), when: "this season" } : { n: yearGain(pl), when: "last season" });
	const gainText = g => (g.n > 0 ? `+${g.n} ${g.when}` : `no change ${g.when}`);
	// His potential as your scouts see it: null once scouted (or read exactly), else a range twice as wide
	// as the one for his rating, always holding the truth, never above 99.
	function potRange (pl) {
		const rr = ratingRange(pl);
		if (!rr) { return null; }
		const w = (rr[1] - rr[0]) * 2, p = Math.round(pl.pot || ovrOf(pl)), off = (hashStr(String(pl.name) + "pot") % (w + 1)) - Math.floor(w / 2);
		const lo = Math.max(rr[0], Math.min(p - Math.floor(w / 2) + off, 99 - w));
		return [ lo, Math.min(99, lo + w) ];
	}
	const midOf = r => Math.round((r[0] + r[1]) / 2);
	// The list, best first. Each entry: i (his place on the market) or find (his place in the B-team
	// finds), what we know of his rating and potential, his recent gain and price, and the reason line.
	function prospectList (c = league && league.club) {
		if (!c) { return []; }
		const out = [], money0 = Math.max(0.5, c.budget);
		const add = (pl, x) => {
			const rr = x.known ? null : ratingRange(pl), pr = x.known ? null : potRange(pl);
			const ovr = rr ? midOf(rr) : ovrOf(pl), pot = pr ? midOf(pr) : Math.round(pl.pot || ovrOf(pl)), room = Math.max(0, pot - ovr), g = recentGain(pl);
			if (room < 3) { return; }
			const score = room + yearGain(pl) * 1.5 + (PROSPECT_AGE - pl.age) - Math.min(8, (x.ask / money0) * 4);
			const why = `Room to grow: about +${room}${rr ? " by the estimate" : ""}; ${g.n > 0 ? `improved ${g.n} point${g.n === 1 ? "" : "s"} ${g.when}` : `no change ${g.when}`}.`;
			out.push({ ...x, pl, rr, pr, ovr, pot, room, gain: g, fast: yearGain(pl) >= 4, score, why });
		};
		c.market.forEach((pl, i) => {
			if (!pl || (pl.age || 99) > PROSPECT_AGE || !permitOk(pl) || pl.bids < 0) { return; }
			add(pl, { i, ask: askOf(pl), from: pl.from || (MARKETS[pl.region] ? MARKETS[pl.region].label : "abroad") });
		});
		(Array.isArray(c.bFinds) ? c.bFinds : []).forEach((f, k) => {
			if (f && f.pl && (f.pl.age || 99) <= PROSPECT_AGE) { add(f.pl, { find: k, known: true, ask: f.fee, from: f.from }); }
		});
		return out.sort((a, b) => b.score - a.score || a.ask - b.ask).slice(0, PROSPECT_SHOW);
	}
	// Spend the window's scouting reports on the prospects not yet seen, best first.
	function scoutProspects () {
		const c = league && league.club;
		if (!c) { return 0; }
		let n = 0;
		for (const x of prospectList(c).filter(x => x.rr)) { if (!(c.scoutLeft > 0)) { break; } c.market[x.i].scouted = true; c.scoutLeft--; n++; }
		lastDeal = n ? `Scouted ${n} of the prospects.` : c.scoutLeft > 0 ? "The prospects are already scouted." : "No scouting reports left this window.";
		afterClubChange();
		return n;
	}
	// The buttons above the Prospects view.
	function prospectActions (c) {
		const sc = el("button", "", "Scout the prospects"); sc.type = "button"; sc.title = "Spend this window's reports on the prospects not yet seen, best first";
		sc.disabled = !(c.scoutLeft > 0) || !prospectList(c).some(x => x.rr); sc.addEventListener("click", () => scoutProspects());
		return [ sc ];
	}
	// The Prospects view in the Transfers tab: one row a player, in the market list's own layout.
	function renderProspects (mk, c) {
		const list = prospectList(c), sqFull = c.bench.length >= BENCH_MAX;
		for (const x of list) {
			const pl = x.pl, li = el("li");
			li.append(el("span", "pos", POS_LABEL[pl.pos]), el("span", "who", `${pl.name} · ${pl.age} · ${pl.nat}${pl.trait ? ` · ${traitName(pl.trait)}` : ""}`));
			const btns = el("span", "bids");
			const b = el("button", "", Number.isInteger(x.find) ? `Sign for ${money(x.ask)}` : `Bid ${money(x.ask)}`); b.type = "button";
			if (Number.isInteger(x.find)) {
				b.title = "He joins your B-team"; b.disabled = c.budget + 1e-9 < x.ask || ensureBTeam(c).length >= BTEAM_MAX;
				b.addEventListener("click", () => signBTeamFind(x.find));
			} else {
				b.disabled = sqFull || c.budget + 1e-9 < x.ask || c.budget < 0;
				b.addEventListener("click", () => bidFor(x.i, false));
			}
			btns.append(b);
			if (x.rr) { const sc = el("button", "", "Scout"); sc.type = "button"; sc.disabled = !(c.scoutLeft > 0); sc.addEventListener("click", () => scoutPlayer(x.i)); btns.append(sc); }
			li.append(btns);
			li.append(el("span", "ratings", `${x.rr ? `OVR about ${x.rr[0]}–${x.rr[1]}` : `OVR ${ovrOf(pl)}`} · potential ${x.pr ? `? (about ${x.pr[0]}–${x.pr[1]})` : Math.round(pl.pot)} · ${gainText(x.gain)} · asking ${money(x.ask)}`));
			li.append(el("span", "swap", Number.isInteger(x.find) ? `${x.from} · found by your chief scout · joins your B-team` : `${x.from}${MARKETS[pl.region] && pl.region !== "home" ? `, ${MARKETS[pl.region].label}` : ""}${x.rr ? " · not scouted" : ""}`));
			li.append(el("span", "swap gain", x.why));
			mk.append(li);
		}
		if (!list.length) { const li = el("li"); li.append(el("span", "swap", "No young players with room to grow on the market this window. Find players at other B-teams (Club tab), or wait for the next window.")); mk.append(li); }
	}
