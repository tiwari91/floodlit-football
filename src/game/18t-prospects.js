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
	// His potential as your scouts see it: null once scouted (or read exactly), else a range half as wide again
	// as the one for his rating, always holding the truth, never above 99.
	function potRange (pl) {
		const rr = ratingRange(pl);
		if (!rr) { return null; }
		const w = Math.round((rr[1] - rr[0]) * 1.5), p = Math.round(pl.pot || ovrOf(pl)), off = (hashStr(String(pl.name) + "pot") % (w + 1)) - Math.floor(w / 2);
		const lo = Math.max(rr[0], Math.min(p - Math.floor(w / 2) + off, 99 - w));
		return [ lo, Math.min(99, lo + w) ];
	}
	const midOf = r => Math.round((r[0] + r[1]) / 2);
	// The list, best first. Each entry: i (his place on the market) or find (his place in the B-team
	// finds), what we know of his rating and potential, his recent gain and price, and the reason line.
	// What we know of one young player (market: i; B-team find: find, known), or null if he is too old.
	function prospectEntry (c, pl, x) {
		if (!pl || (pl.age || 99) > PROSPECT_AGE) { return null; }
		const rr = x.known ? null : ratingRange(pl), pr = x.known ? null : potRange(pl);
		const ovr = rr ? midOf(rr) : ovrOf(pl), pot = pr ? midOf(pr) : Math.round(pl.pot || ovrOf(pl)), room = Math.max(0, pot - ovr), g = recentGain(pl);
		const score = room + yearGain(pl) * 1.5 + (PROSPECT_AGE - pl.age) - Math.min(8, (x.ask / Math.max(0.5, c.budget)) * 4);
		const why = `Room to grow: about +${room}${rr ? " by the estimate" : ""}; ${g.n > 0 ? `improved ${g.n} point${g.n === 1 ? "" : "s"} ${g.when}` : `no change ${g.when}`}.`;
		return { ...x, pl, rr, pr, ovr, pot, room, gain: g, fast: yearGain(pl) >= 4, score, why };
	}
	const marketFrom = pl => pl.from || (MARKETS[pl.region] ? MARKETS[pl.region].label : "abroad");
	function prospectList (c = league && league.club) {
		if (!c) { return []; }
		const out = [], add = (pl, x) => { const e = prospectEntry(c, pl, x); if (e && e.room >= 3) { out.push(e); } };
		c.market.forEach((pl, i) => {
			if (!pl || !permitOk(pl) || pl.bids < 0) { return; }
			add(pl, { i, ask: askOf(pl), from: marketFrom(pl) });
		});
		(Array.isArray(c.bFinds) ? c.bFinds : []).forEach((f, k) => { if (f && f.pl) { add(f.pl, { find: k, known: true, ask: f.fee, from: f.from }); } });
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

	/* --- the assistant's tip: once a window, the best young player he can see that you can afford and fit in --- */
	// January is one window; the end of a season and the start of the next are one summer window.
	const tipWindow = () => (league.round === JANUARY ? `${league.season}-jan` : league.round === 0 ? `${league.season}-summer` : `${league.season + 1}-summer`);
	const tipRoom = (c, x) => (Number.isInteger(x.find) ? ensureBTeam(c).length < BTEAM_MAX : c.bench.length < BENCH_MAX);
	// The tip for this window, chosen the first time the window is looked at and kept for it. With no money
	// for any of them, or no room in the squad, there is no tip (looked at again if that changes).
	function prospectTip (c = league && league.club) {
		if (!c || !windowOpen()) { return null; }
		const key = tipWindow(), t = league.prospectTip;
		if (t && t.key === key && !t.none) { return t; }
		const pick = c.budget >= 0 ? prospectList(c).find(x => x.ask <= c.budget + 1e-9 && tipRoom(c, x)) : null;
		if (!pick) { league.prospectTip = { key, none: true }; return null; }
		league.prospectTip = { key, id: pick.pl.id, name: pick.pl.name, find: Number.isInteger(pick.find) };
		const c0 = c.log || [];
		c.log = [ ...c0, `Assistant's tip: ${pick.pl.name} (${pick.pl.age}, ${POS_LABEL[pick.pl.pos]}) at ${pick.from}` ].slice(-10);
		if (!bulkSim) { toast("Your assistant has a young player for you: see Transfers", "#f2b52e"); }
		return league.prospectTip;
	}
	// The tipped player as he stands now (his place on the market may have moved), or null once he has gone.
	function tipEntry (c, t) {
		if (!t || t.none) { return null; }
		if (t.find) {
			const k = (c.bFinds || []).findIndex(f => f && f.pl && (f.pl.id === t.id || (!t.id && f.pl.name === t.name)));
			return k >= 0 ? prospectEntry(c, c.bFinds[k].pl, { find: k, known: true, ask: c.bFinds[k].fee, from: c.bFinds[k].from }) : null;
		}
		const i = c.market.findIndex(pl => pl && (pl.id === t.id || (!t.id && pl.name === t.name)));
		return i >= 0 ? prospectEntry(c, c.market[i], { i, ask: askOf(c.market[i]), from: marketFrom(c.market[i]) }) : null;
	}
	// The words, in the assistant's own voice: what he is, how good, how fast he is coming on, what he could
	// become, the price. A Youth Developer is keener; a Deal-Maker thinks the price can come down (18s).
	function tipText (c, x) {
		const pl = x.pl, style = typeof clubAssistStyle === "function" ? clubAssistStyle(c) : null;
		const a = pl.age === 18 || pl.age === 11 || pl.age === 8 ? "an" : "a";
		const rated = x.rr ? `rated about ${x.rr[0]}–${x.rr[1]}` : `rated ${ovrOf(pl)}`;
		const pace = x.fast ? "but improving fast" : x.gain.n > 0 ? "and still improving" : "with room to grow";
		const reach = x.pr ? `I think he could reach ${x.pr[0]}–${x.pr[1]}, but we haven't seen him properly: scout him first.` : `He could reach about ${Math.round(pl.pot)}.`;
		const price = Number.isInteger(x.find) ? `He'd cost ${money(x.ask)}, for the B-team.` : `Asking price ${money(x.ask)}.`;
		const extra = style === "youth" ? " I'd build the side around a lad like him." : style === "dealer" && !Number.isInteger(x.find) ? ` I think ${x.from} would take ${money(round1(x.ask * 0.8))}.` : "";
		return `There is ${a} ${pl.age}-year-old ${POS_WHO[pl.pos] || "player"} at ${x.from}, ${rated} ${pace}. ${reach} ${price}${extra}`;
	}
	// The box above the market tabs: the tip and what you can do about it.
	function renderProspectTip (c, open) {
		let box = $("prospectTip");
		if (!box) { box = el("div", "prospect-tip"); box.id = "prospectTip"; $("mkTabs").before(box); }
		box.replaceChildren();
		const t = open ? prospectTip(c) : null, x = t && !t.dismissed ? tipEntry(c, t) : null;
		box.hidden = !x;
		if (!x) { return; }
		const st = c.staff && c.staff.assistant;
		box.append(el("b", "", st ? `Tip from your assistant, ${st.name}` : "Tip from your assistant"), el("p", "", tipText(c, x)));
		const ask = el("div", "assist-ask");
		const btn = (text, fn, off = false, title = "") => { const b = el("button", "", text); b.type = "button"; b.disabled = off; if (title) { b.title = title; } b.addEventListener("click", fn); ask.append(b); return b; };
		if (x.rr) { btn("Scout him first", () => scoutPlayer(x.i), !(c.scoutLeft > 0), c.scoutLeft > 0 ? "Spends one of this window's scouting reports" : "No scouting reports left this window"); }
		btn("See all the prospects", () => { mkTab = "prospects"; renderClub(); });
		btn("Not now", () => { t.dismissed = true; saveLeague(); renderClub(); });
		box.append(ask);
	}
