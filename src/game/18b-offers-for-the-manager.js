	/* ---------- offers for the manager ----------
	   You are the manager, not the club. When a season ends, clubs who liked your work come calling:
	   finish high and the bigger clubs in the division want you; finish mid-table, a club at your
	   level; finish low and only the division below will have you. Take a job and you inherit that
	   club's squad, ground and colours with a budget to match its size, and your old club carries on
	   under its own name without you. Offers lapse when the next season kicks off. */
	// Club identities (yours and any club you swapped with) travel with the league save, so a job move
	// survives a reload and the next season; everything else about a club is rebuilt from its id.
	const IDENT_KEYS = [ "name", "short", "color", "color2", "text", "ink", "ground", "surface" ];
	const identOf = t => Object.fromEntries(IDENT_KEYS.map(k => [ k, t[k] ]));
	const DEFAULT_IDENT = TEAMS.map(identOf);
	// Your first club's short name is "You". Leave it for another job and it plays on as a computer side,
	// so it needs a name of its own on the scoreboard, or the match reads "You 0-0 You".
	const ownShort = t => { if (t && t !== YOU && t.short === "You") { t.short = String(t.name || "Home").split(" ")[0]; } };
	function rememberIdentity (lg) {
		if (!lg) { return; }
		if (typeof intlRestoreYou === "function") { intlRestoreYou(); }   // never bake a national kit into your club (18j)
		const edits = typeof stripClubEdits === "function" && stripClubEdits();   // record the clubs without option-file edits (18g)
		const clubs = {};
		TEAMS.forEach((t, i) => { if (i !== 0 && JSON.stringify(identOf(t)) !== JSON.stringify(DEFAULT_IDENT[i])) { clubs[i] = identOf(t); } });
		// (never the identity lent to a watched match, 18l)
		lg.ident = { you: watchFix ? identOf({ ...YOU, ...watchFix.you }) : identOf(YOU), clubs, country: lg.ident && lg.ident.country ? lg.ident.country : undefined };
		if (edits) { reapplyClubEdits(lg); }
	}
	function applyIdentity (lg) {
		TEAMS.forEach((t, i) => Object.assign(t, DEFAULT_IDENT[i]));
		if (lg && lg.ident && typeof lg.ident === "object") {
			if (lg.ident.you) { Object.assign(YOU, lg.ident.you); }
			for (const [ i, id ] of Object.entries(lg.ident.clubs || {})) { if (TEAMS[i] && Number(i) !== 0) { Object.assign(TEAMS[i], id); ownShort(TEAMS[i]); } }
		}
		if (typeof applyEditsOnLoad === "function") { applyEditsOnLoad(lg); }   // option-file edits on top (18g)
	}
	// Your reputation as a manager (0-100), from your record: each season's finish against what your squad
	// was expected to do (a weak side finishing high counts for more), titles, and how recent it is. It sets
	// how big a club will take you (repStr: the strongest club, in stars, that will talk to you).
	function managerRep (lg = league) {
		const h = (lg && lg.career && lg.career.history) || [];
		if (!h.length) { return 30; }
		let sum = 0, wsum = 0, titles = 0;
		h.slice(-6).forEach((x, i, arr) => {
			const n = x.n || 20, str = Number.isFinite(x.str) ? x.str : 3, rank = (n - x.pos) / Math.max(1, n - 1);   // 1 = top, 0 = bottom
			const exp = clamp((str - 1) / 4, 0, 1), over = rank - exp;   // above or below what the squad promised
			const s = clamp(25 + rank * 45 + over * 40 + (x.pos === 1 ? 15 : 0), 0, 100), w = 1 + i / arr.length * 1.5;   // recent seasons count most
			sum += s * w; wsum += w;
			if (x.pos === 1) { titles++; }
		});
		return Math.round(clamp(sum / wsum + Math.min(15, titles * 5) + Math.min(6, h.length), 0, 100));
	}
	const repStr = (lg = league) => clamp(1.2 + managerRep(lg) / 22, 1.2, 5);
	const repWord = r => (r >= 85 ? "World class" : r >= 70 ? "Elite" : r >= 55 ? "Highly rated" : r >= 40 ? "Respected" : r >= 25 ? "Promising" : "Unproven");
	// Clubs at home that will talk to you: as big as your reputation allows (a little above it now and then),
	// the biggest first, never a step down unless you ask.
	function repPool (lg, me) {
		const top = repStr(lg) + 0.3;
		return TEAMS.map((t, i) => i).filter(i => i !== 0 && getStr(i) <= top && getStr(i) >= Math.min(me, top) - 0.6).sort((a, b) => getStr(b) - getStr(a));
	}
	function offerJobs (pos) {
		const lg = league;
		if (!lg || !lg.club || !Array.isArray(lg.members)) { return []; }
		if (!Number.isInteger(pos)) { pos = standings().findIndex(r => r.id === 0) + 1; }
		const me = yourStr(), n = lg.members.length;
		const inDiv = lg.members.filter(id => id !== 0), below = TEAMS.map((t, i) => i).filter(i => i !== 0 && !lg.members.includes(i));
		// This season goes on your record first, so it counts towards your reputation.
		lg.career = { ...(lg.career || { clubs: [ YOU.name ] }), history: [ ...((lg.career && lg.career.history) || []), { season: lg.season, club: YOU.name, pos, n, str: round1(me) } ] };
		// Offers by reputation: the biggest clubs that will talk to you (two or three for a good record).
		const rp = repPool(lg, me), rep = managerRep(lg);
		let pool = rp.length ? shuffle(rp.slice(0, 5)) : pos <= n - 3 ? inDiv.filter(id => Math.abs(getStr(id) - me) <= 1) : below;
		if (rp.length && rep >= 70 && !pool.slice(0, 3).includes(rp[0])) { pool = [ rp[0], ...pool ]; }   // an elite record: the biggest club that will have you always calls
		lg.jobOffers = pool.slice(0, rep >= 55 ? 3 : rep >= 35 ? 2 : 1).map(id => ({ id, kind: "home", str: getStr(id), budget: round1(1 + getStr(id) * 0.9), below: !lg.members.includes(id), season: lg.season }));
		// A good season draws a club from abroad too.
		if (pos <= Math.max(6, Math.floor(n / 3)) || rep >= 60) { lg.jobOffers.push(abroadOffer(pos)); }
		// Sacked (the board had lost patience, 18k): only weaker clubs will have you, and you must take one.
		if (typeof sackCheck === "function" && sackCheck(lg)) {
			const weak = below.length ? below : inDiv.filter(id => getStr(id) <= me).sort((a, b) => getStr(a) - getStr(b));
			lg.jobOffers = shuffle(weak.length ? weak : inDiv).slice(0, 2).map(id => ({ id, kind: "home", str: getStr(id), budget: round1(1 + getStr(id) * 0.9), below: !lg.members.includes(id), season: lg.season }));
		}
		// What you agreed with your agent in January comes first.
		if (lg.agreed) { lg.jobOffers.unshift({ ...lg.agreed, agreed: true }); lg.agreed = null; }
		if (typeof intlOffers === "function") { intlOffers(pos); }   // and perhaps a country (18j)
		honourAgreed();
		return (league && league.jobOffers) || [];
	}
	// A move you agreed in January goes through on its own when the season ends: no second click.
	// Also run at load, for a save that stopped with an agreed offer still waiting in the list.
	function honourAgreed () {
		const o = league && (league.jobOffers || []).find(x => x.agreed);
		if (!o) { return false; }
		const name = o.name || TEAMS[o.id].name;
		if (!takeOffer(offerKey(o))) { return false; }
		lastDeal = `As agreed in January, you have moved to ${name}. ${lastDeal}`;
		return true;
	}
	// A club abroad: its region, country and name from the markets, its stature from how you did.
	function abroadOffer (pos) {
		const regions = Object.keys(MARKETS).filter(r => r !== "home"), region = regions[Math.floor(Math.random() * regions.length)], m = MARKETS[region];
		const name = m.clubs[Math.floor(Math.random() * m.clubs.length)], nats = natsOf(region);
		const nat = MARKET_CLUB_NAT[name] || nats[Math.floor(Math.random() * nats.length)];   // the club's own country, so the league fits it
		const str = clamp(Math.round(Math.min(repStr() + 0.3, pos <= 4 ? 3 + Math.random() * 2 : 2 + Math.random() * 2)), 1, 5);   // no bigger than your reputation
		return { abroad: region, kind: "abroad", nat, name, str, budget: round1((1 + str * 0.9) * m.mult * 1.3), season: league.season };
	}
	const offerKey = o => (o.abroad ? `abroad:${o.name}` : `club:${o.id}`);
	// What a club you join already has: facilities sized to its standing, never below what you built
	// at the old club, and your own coaching staff and training plan come with you.
	function inheritSetup (c, from, str) {
		const base = clamp(Math.round(str) - 2, 0, 3);
		for (const u of UPGRADES) { c.upgrades[u.key] = Math.max(base, (from && from.upgrades && from.upgrades[u.key]) || 0); }
		c.staff = {};
		for (const [ job, st ] of Object.entries((from && from.staff) || {})) { c.staff[job] = st ? { ...st } : null; }
		if (from && from.training) { c.training = { ...from.training }; }
		if (from && Number.isFinite(from.drill)) { c.drill = from.drill; }
		return c;
	}
	// Your agent's pick among the offers: the strongest squad first, then the most to spend, with a
	// nod to a new country; a drop to the division below counts against.
	function bestOffer (offers) {
		if (!offers || offers.length < 2) { return null; }
		const score = o => o.str * 2 + o.budget * 0.5 + (o.abroad ? 1 : 0) - (o.below ? 3 : 0);
		const best = offers.reduce((a, o) => (score(o) > score(a) ? o : a));
		const maxStr = Math.max(...offers.map(o => o.str)), maxBud = Math.max(...offers.map(o => o.budget)), why = [];
		if (best.str === maxStr) { why.push("the strongest squad"); }
		if (best.budget === maxBud) { why.push("the most to spend"); }
		if (best.abroad) { why.push("a new country on your record"); }
		if (!why.length) { why.push("the best balance of squad and money"); }
		return { key: offerKey(best), why: why.join(", ") };
	}
	// Your agent sounds clubs out at the January window: approaches you can agree to now and join when
	// the season ends. One from home, sized to where you stand; a good position draws one from abroad.
	function agentApproaches (when) {
		const lg = league;
		if (!lg || !lg.club || !Array.isArray(lg.members)) { return []; }
		const rows = standings(), pos = rows.length && rows.some(r => r.p > 0) ? rows.findIndex(r => r.id === 0) + 1 : Math.ceil(lg.members.length / 2);
		const me = yourStr(), n = lg.members.length;
		const inDiv = lg.members.filter(id => id !== 0), below = TEAMS.map((t, i) => i).filter(i => i !== 0 && !lg.members.includes(i));
		const rp = repPool(lg, me), pool = rp.length ? rp.slice(0, 4) : pos <= Math.floor(n / 2) ? inDiv.filter(id => Math.abs(getStr(id) - me) <= 1) : [ ...below.slice(0, 3), ...inDiv.filter(id => getStr(id) < me) ];   // by your reputation
		const offers = shuffle(pool).slice(0, 1).map(id => ({ id, kind: "home", str: getStr(id), budget: round1(1 + getStr(id) * 0.9), below: !lg.members.includes(id), season: lg.season }));
		if (pos <= Math.max(6, Math.floor(n / 3)) || Math.random() < 0.3) { offers.push(abroadOffer(pos)); }
		lg.agent = { when, pos, offers };
		return offers;
	}
	function agreeApproach (key) {
		const lg = league, o = lg && lg.agent && (lg.agent.offers || []).find(x => offerKey(x) === key);
		if (!o) { return false; }
		lg.agreed = o;
		lg.agent.offers = [];
		lastDeal = `Agreed: you join ${o.name || TEAMS[o.id].name} when the season ends.`;
		afterClubChange();
		return true;
	}
	function declineApproach (key) {
		const lg = league;
		if (!lg || !lg.agent) { return; }
		lg.agent.offers = (lg.agent.offers || []).filter(x => offerKey(x) !== key);
		afterClubChange();
	}
	// A move abroad: a new identity in a new country, a fresh squad from that region, a new league,
	// your career carried over.
	function moveAbroad (offer) {
		if (typeof stripClubEdits === "function") { stripClubEdits(); }   // the plain identities move; edits go back on after (18g)
		const lg = league, m = MARKETS[offer.abroad], from = YOU.name, fmt = lg.fmt, country = NATIONS[offer.nat] ? NATIONS[offer.nat][0] : m.label;
		const career = { ...(lg.career || { history: [] }), clubs: [ ...((lg.career && lg.career.clubs) || [ from ]), `${offer.name} (${country})` ] };
		const palette = [ [ "#c8102e", "#ffffff" ], [ "#1d4fa0", "#ffffff" ], [ "#f2b52e", "#1f2a36" ], [ "#155e3a", "#ffffff" ], [ "#8fc3e6", "#1f2a36" ], [ "#5b2a86", "#ffffff" ], [ "#e0662f", "#1f2a36" ] ];
		const [ color, color2 ] = palette[hashStr(offer.name) % palette.length];
		Object.assign(YOU, { name: offer.name, short: offer.name.split(" ")[0], color, color2, ground: `${offer.name} Stadium`, surface: offer.abroad === "europe" ? "grass" : "turf" });
		const nats = natsOf(offer.abroad), base = cpuOvr(offer.str), c = inheritSetup(newClub(), lg.club, offer.str);
		const lgNat = NAT_STYLE[offer.nat] ? offer.nat : HOME_NAT;   // the new league's game (05a); its country is set only below
		const taken = new Set(), pick = (pos, i) => { const pl = genPlayer(pos, base + ((i * 7) % 5) - 2, null, Math.random, { lg: lgNat, nat: i % 3 ? offer.nat : nats[(i * 3 + 1) % nats.length] }, taken); pl.contract = 2 + (i % 2); return pl; };   // mostly locals
		c.squad = POS_OF_SLOT.map((pos, i) => pick(pos, i)); c.bench = BENCH_POS.map((pos, i) => pick(pos, i + POS_OF_SLOT.length));
		c.budget = offer.budget; c.autoRotate = lg.club.autoRotate; c.scoutLeft = 2;
		c.log = [ `You moved abroad: ${offer.name}, ${country}, from ${from} (budget ${money(offer.budget)})` ];
		applyForeignLeague(offer.nat);   // the other clubs become that country's
		const intl = lg.intl;   // your international record travels (18j)
		league = null;
		newSeason(fmt, c);
		if (intl && league.intl && Array.isArray(intl.record)) { league.intl.record = intl.record.slice(-30); }
		league.career = career;
		rememberIdentity(league);
		league.ident.country = FOREIGN[offer.nat] ? offer.nat : undefined;
		forecastLeague(league);   // that country's weather
		league.news = `${league.news || ""} A new country: you are the manager of ${YOU.name} in ${country}.`.trim();
		lastDeal = `You are the new manager of ${YOU.name} in ${country}: a fresh league, ${money(offer.budget)} to spend.`;
		saveLeague();
		state = "intro"; banner.hidden = true; newMatch(); showIntro(); renderLeague();
		return true;
	}
	function takeOffer (key) {
		const o = (league && league.jobOffers || []).find(x => offerKey(x) === key);
		if (!o) { return false; }
		// A club job while you manage a country: you can't do both, so one confirm, and the national job ends (18j).
		// A move agreed in January has already been chosen: it ends the national job.
		if (league.intl && league.intl.nat) {
			if (!o.agreed && typeof intlAsk === "function") { return intlAsk(key); }
			if (typeof intlEndJob === "function") { intlEndJob(league, "club"); }
		}
		const ok = o.abroad ? moveAbroad(o) : takeJob(o.id);
		if (ok && typeof freshStart === "function") { freshStart(league); }   // a new club: the fans, the board and the dressing room start again (18k)
		return ok;
	}
	function declineJob (id) {
		if (!league) { return; }
		league.jobOffers = (league.jobOffers || []).filter(o => o.id !== id);
		lastDeal = `You turned ${TEAMS[id].name} down.`;
		afterClubChange();
	}
	function takeJob (id) {
		const lg = league, offer = lg && (lg.jobOffers || []).find(o => o.id === id);
		if (!offer) { return false; }
		if (typeof stripClubEdits === "function") { stripClubEdits(); }   // swap the plain identities; edits go back on after (18g)
		const to = TEAMS[id], from = { ...YOU }, oldStr = yourStr(), theirs = cpuSquad(id, offer.str);   // their eleven, found by their own name (a league file's players, 18h)
		// The two clubs trade identities: you wear theirs now; your old side keeps its name and your old squad's strength.
		for (const k of [ "name", "short", "color", "color2", "ground", "surface" ]) { YOU[k] = to[k]; to[k] = from[k]; } ownShort(to);
		lg.clubStr[id] = oldStr;
		rememberIdentity(lg);
		const c = inheritSetup(newClub(), lg.club, offer.str), base = cpuOvr(offer.str);
		c.squad = theirs;
		const taken = new Set(theirs.map(p => surnameOf(p.name)));
		c.bench = BENCH_POS.map((pos, i) => genPlayer(pos, base - 5 + (i % 3), null, Math.random, undefined, taken));
		c.budget = offer.budget; c.autoRotate = lg.club.autoRotate; c.market = genMarket(); c.scoutLeft = 2;
		c.log = [ `You took the ${YOU.name} job, from ${from.name} (budget ${money(offer.budget)})` ];
		if (typeof ensureCoaching === "function") { ensureCoaching(c, lg); }
		lg.club = c;
		if (lg.intl) { lg.intl.only = false; }   // back in club mode (18j)
		if (lg.cpuIn) { delete lg.cpuIn[id]; }
		lg.bidsIn = []; lg.jobOffers = [];
		lg.career = { ...(lg.career || {}), clubs: [ ...((lg.career && lg.career.clubs) || [ from.name ]), YOU.name ] };
		lg.news = `${lg.news || ""} You are the new manager of ${YOU.name}.`.trim();
		lastDeal = `You are the new manager of ${YOU.name}: a squad of ${POS_OF_SLOT.length + c.bench.length}, ${money(offer.budget)} to spend.`;
		autoPick(false, true);
		afterClubChange();
		return true;
	}
	const careerLine = () => {
		const h = league && league.career && league.career.history;
		if (!h || !h.length) { return ""; }
		const best = h.reduce((b, x) => (x.pos < b.pos ? x : b));
		return `Reputation: ${managerRep()}/100 (${repWord(managerRep())}): clubs up to ${"★".repeat(Math.max(1, Math.round(repStr())))} will talk to you. Career: ${h.length} season${h.length === 1 ? "" : "s"}, best finish ${best.pos}${[ "st", "nd", "rd" ][best.pos - 1] || "th"} with ${best.club}, clubs: ${(league.career.clubs || [ YOU.name ]).join(", ")}.`;
	};
	const offerWho = o => (o.abroad
		? `${o.name} (${NATIONS[o.nat] ? NATIONS[o.nat][0] : MARKETS[o.abroad].label}) want you as manager: a new country, strength ${"★".repeat(Math.round(o.str))}, ${money(o.budget)} to spend`
		: `${TEAMS[o.id].name} want you as manager: ${o.below ? "the division below" : "this division"}, strength ${"★".repeat(Math.round(o.str))}, ${money(o.budget)} to spend`);
	function renderOffers () {
		const ul = $("jobOffers"), title = $("jobsTitle"), al = $("agentOffers"), at = $("agentTitle");
		if (!ul || !title) { return; }
		ul.replaceChildren();
		const offers = league ? (league.jobOffers || []) : [], best = bestOffer(offers);
		title.hidden = !offers.length;
		title.textContent = league && league.sacked === league.season ? "Sacked: clubs who will have you" : "Job offers";
		const intlN = typeof renderIntlOffers === "function" ? renderIntlOffers(ul) : 0;   // a country's offer, or the FA's question (18j)
		if (intlN) { title.hidden = false; }
		for (const o of offers) {
			const li = el("li"), key = offerKey(o), isBest = best && best.key === key;
			li.append(el("span", "pos", o.agreed ? "AGREED" : isBest ? "BEST MOVE" : "JOB"), el("span", "who", offerWho(o) + (o.agreed ? " (agreed in January)" : "")));
			const btns = el("span", "bids");
			const a = el("button", "", o.abroad ? "Move abroad" : "Take the job"); a.type = "button"; a.addEventListener("click", () => takeOffer(key));
			if (league.sacked === league.season) { btns.append(a); li.append(btns); li.append(el("span", "ratings", "You were sacked: take one of these jobs before next season.")); ul.append(li); continue; }
			const r = el("button", "", "Decline"); r.type = "button"; r.addEventListener("click", () => (o.abroad ? (league.jobOffers = league.jobOffers.filter(x => offerKey(x) !== key), afterClubChange()) : declineJob(o.id)));
			btns.append(a, r); li.append(btns);
			const carry = "Your coaching staff, training plan and facilities come with you.";
			li.append(el("span", "ratings", (isBest ? `Your agent's pick: ${best.why}. ` : "") + (o.abroad ? `You would leave ${YOU.name} for a fresh squad and a new league abroad; your career record comes with you. ${carry}` : `You would leave ${YOU.name} and inherit their squad, ground and colours. ${carry}`)));
			ul.append(li);
		}
		if (al && at) {
			al.replaceChildren();
			const ag = league && league.agent && !seasonDone() ? (league.agent.offers || []) : [];
			const agreed = league && league.agreed;
			at.hidden = !ag.length && !agreed;
			if (agreed) { const li = el("li"); li.append(el("span", "pos", "AGREED"), el("span", "who", `${agreed.name || TEAMS[agreed.id].name}: you join when the season ends.`)); al.append(li); }
			for (const o of ag) {
				const li = el("li"), key = offerKey(o);
				li.append(el("span", "pos", o.abroad ? "ABROAD" : "HOME"), el("span", "who", offerWho(o)));
				const btns = el("span", "bids");
				const a = el("button", "", "Agree: join at season's end"); a.type = "button"; a.addEventListener("click", () => agreeApproach(key));
				const r = el("button", "", "Not interested"); r.type = "button"; r.addEventListener("click", () => declineApproach(key));
				btns.append(a, r); li.append(btns);
				li.append(el("span", "ratings", `Sounded out by your agent at the ${league.agent.when} window, with you ${league.agent.pos}${[ "st", "nd", "rd" ][league.agent.pos - 1] || "th"} at the time.`));
				al.append(li);
			}
		}
		const cl = $("careerLine");
		if (cl) { cl.textContent = careerLine() || `Reputation: ${managerRep()}/100 (${repWord(managerRep())}): clubs up to ${"★".repeat(Math.max(1, Math.round(repStr())))} will talk to you.`; renderApply(cl); }
	}
	// Manage another club: between seasons (or before the first match), apply to any club your reputation
	// reaches; the job is yours at once, as if they had offered it.
	function applyFor (id) {
		const lg = league;
		if (!lg || !TEAMS[id] || id === 0 || !(lg.round === 0 || seasonDone()) || (lg.intl && lg.intl.only)) { return false; }
		if (getStr(id) > repStr(lg) + 0.3) { toast(`${TEAMS[id].name} want a manager with a bigger reputation`, "#f2b52e"); return false; }
		lg.jobOffers = [ ...(lg.jobOffers || []).filter(o => o.id !== id), { id, kind: "home", str: getStr(id), budget: round1(1 + getStr(id) * 0.9), below: !lg.members.includes(id), season: lg.season } ];
		const ok = takeOffer(offerKey({ id }));
		if (ok && typeof freshStart === "function") { freshStart(lg); }
		return ok;
	}
	function renderApply (after) {
		let box = $("applyBox");
		const lg = league, open = lg && lg.club && (lg.round === 0 || seasonDone()) && !(lg.intl && lg.intl.only) && !(lg.sacked === lg.season);
		if (!open) { if (box) { box.remove(); } return; }
		if (!box) { box = el("details", "apply-box"); box.id = "applyBox"; after.after(box); }
		box.replaceChildren(el("summary", "", "Manage another club"));
		const top = repStr(lg) + 0.3, ul = el("ul", "apply-list");
		const ids = TEAMS.map((t, i) => i).filter(i => i !== 0).sort((a, b) => getStr(b) - getStr(a));
		for (const id of ids) {
			const t = TEAMS[id], ok = getStr(id) <= top, li = el("li", ok ? "" : "locked");
			const who = el("span", "who"); who.append(dotFor(t), document.createTextNode(` ${t.name} · ${"★".repeat(Math.max(1, Math.round(getStr(id))))}${lg.members.includes(id) ? "" : " · division below"}`));
			const b = el("button", "", ok ? "Take over" : "Too big for now"); b.type = "button"; b.disabled = !ok;
			b.addEventListener("click", () => applyFor(id));
			li.append(who, b); ul.append(li);
		}
		box.append(el("p", "win-note", `Your reputation (${managerRep()}/100) reaches clubs up to ${"★".repeat(Math.max(1, Math.round(repStr())))}. Win more, and finish above what your squad was expected to, to reach the biggest.`), ul);
	}

	// Choose your club: on a brand-new career (first visit, or after the saved data is cleared) a full-screen
	// picker lists every club in the game before the first matchday. One click and the career starts there,
	// with no reputation needed (it is a new career, not a move); "Keep Floodlit FC" keeps the default club.
	// It shows once: the choice clears the ff-pick-due key that a fresh start sets. Automated test runs skip it
	// unless the URL asks for it with &pick (Floodlit Champions has its own picker, so it never shows there).
	// Keys pressed while it is open stop at the box, so the game (49-input, on window) never sees them.
	const PICK_KEY = "ff-pick-due";
	function firstPickWanted () {
		if (typeof champOn === "function" && champOn()) { return false; }
		if (/[?&]test\b/.test(location.search) && !/[?&]pick\b/.test(location.search)) { return false; }
		return store.get(PICK_KEY) === "1" && mode === "league" && !!league && league.season === 1 && league.round === 0 && !(league.career && (league.career.history || []).length);
	}
	function pickFirstClub (id) {
		const lg = league;
		if (!lg || !TEAMS[id] || id === 0) { return false; }
		lg.jobOffers = [ { id, kind: "home", str: getStr(id), budget: round1(1 + getStr(id) * 0.9), below: !lg.members.includes(id), season: lg.season } ];
		if (!takeOffer(offerKey({ id }))) { return false; }
		// A first club, not a move: no old club in the record.
		lg.career = { ...(lg.career || {}), clubs: [ YOU.name ] };
		lg.club.log = [ `You took charge of ${YOU.name} (budget ${money(lg.club.budget)})` ];
		lg.news = String(lg.news || "").replace(`You are the new manager of ${YOU.name}.`, "").trim();
		lastDeal = `Welcome to ${YOU.name}: ${money(lg.club.budget)} to spend while the window is open.`;
		saveLeague();
		state = "intro"; banner.hidden = true; newMatch(); showIntro(); renderLeague();   // the matchday card in your new colours
		return true;
	}
	function closeFirstPick () {
		store.del(PICK_KEY);
		const box = $("firstPick");
		if (box) { modalClose(box); box.remove(); }
	}
	function openFirstPick () {
		if (!firstPickWanted() || $("firstPick")) { return; }
		const box = el("div", "fp-wrap"); box.id = "firstPick";
		box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "fpTitle");
		const card = el("div", "fp-card"), head = el("div", "fp-head"), words = el("div");
		const title = el("h2", "", "Choose your club"); title.id = "fpTitle";
		words.append(el("p", "fp-kicker", "A new career"), title, el("p", "fp-lede", "Any club, any size: no reputation needed for your first job. You can move on later from the Club tab."));
		const keep = el("button", "fp-keep", `Keep ${YOU.name}`); keep.type = "button"; keep.id = "fpKeep";
		keep.addEventListener("click", () => { closeFirstPick(); saveLeague(); });
		head.append(words, keep);
		card.append(head);
		const group = (label, note, ids) => {
			if (!ids.length) { return; }
			const sec = el("section", "fp-group"), h = el("h3", "");
			h.append(document.createTextNode(label), el("span", "fp-note", note));
			const grid = el("div", "fp-grid");
			for (const id of ids) {
				const t = TEAMS[id], b = el("button", "fp-club"); b.type = "button"; b.dataset.id = String(id);
				const kit = dotFor(t); kit.classList.add("fp-kit");
				const txt = el("span", "fp-txt");
				txt.append(el("span", "fp-name", t.name), el("span", "fp-stars", stars(getStr(id))), el("span", "fp-ground", `${t.ground}${SURFACES[t.surface] ? ` · ${SURFACES[t.surface].label.toLowerCase()}` : ""}`));
				b.append(kit, txt);
				b.setAttribute("aria-label", `${t.name}, ${Math.round(getStr(id))} stars, ${t.ground}`);
				b.addEventListener("click", () => { if (pickFirstClub(id)) { closeFirstPick(); } });
				grid.append(b);
			}
			sec.append(h, grid); card.append(sec);
		};
		const byStr = (a, b) => getStr(b) - getStr(a) || TEAMS[a].name.localeCompare(TEAMS[b].name);
		const all = TEAMS.map((t, i) => i).filter(i => i !== 0);
		group("In the division", "Strongest first", all.filter(i => league.members.includes(i)).sort(byStr));
		group("From the division below", "Take one and you bring it up with you", all.filter(i => !league.members.includes(i)).sort(byStr));
		box.append(card);
		// Keys stay in the picker, so Space or Enter never kicks off the match behind it.
		box.tabIndex = -1;
		box.addEventListener("keydown", e => { e.stopPropagation(); if (e.target === box && [ "Space", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End" ].includes(e.code)) { e.preventDefault(); } });
		document.body.append(box);
		modalOpen(box);
		box.focus({ preventScroll: true });
	}
