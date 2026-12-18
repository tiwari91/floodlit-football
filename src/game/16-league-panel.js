	/* ---------- league panel ---------- */
	function el (tag, cls, text) {
		const e = document.createElement(tag);
		if (cls) { e.className = cls; }
		if (text !== undefined) { e.textContent = text; }
		return e;
	}

	function dotFor (t) {
		// The club's own kit: the shirt with a wedge of its second colour.
		const d = el("span", "dot");
		d.style.background = t.color2 && t.color2 !== t.color ? `linear-gradient(135deg, ${t.color} 0 58%, ${t.color2} 58% 100%)` : t.color;
		d.dataset.kit = t.color;
		return d;
	}

	// The panels always show your club as your club: while an international lends your seat to your country
	// (18j), the table, results and club cards are drawn with your club's own name and colours.
	function renderLeague () {
		const lent = typeof intlYou !== "undefined" && intlYou ? intlYou : null;
		if (!lent) { renderLeague0(); return; }
		const keep = {};
		for (const k of INTL_YOU_KEYS) { keep[k] = YOU[k]; if (lent[k] === undefined) { delete YOU[k]; } else { YOU[k] = lent[k]; } }
		try { renderLeague0(); } finally { for (const k of INTL_YOU_KEYS) { if (keep[k] === undefined) { delete YOU[k]; } else { YOU[k] = keep[k]; } } }
	}
	function renderLeague0 () {
		const sec = $("league");
		sec.hidden = mode !== "league";
		if (!league || sec.hidden) { return; }
		const R = league.fixtures.length, done = seasonDone(), rows = standings();
		const myPos = rows.findIndex(r => r.id === 0) + 1, me = rows[myPos - 1];
		$("lgMeta").textContent = `Season ${league.season} · ${league.fmt}-a-side · ${done ? "Complete" : `Matchday ${league.round + 1} of ${R}`}`;

		const next = $("lgNext");
		next.replaceChildren();
		const summerFix = done ? currentFixture() : null;   // the summer finals, with your country in them (18j)
		if (done && !summerFix) {
			const champ = TEAMS[rows[0].id];
			next.append(el("span", "eyebrow", `Season ${league.season} champions`));
			const name = el("div", "opp"); name.append(dotFor(champ), el("span", "", champ.name)); next.append(name);
			if (league.intl && league.intl.only) { next.append(el("span", "detail", `You were not managing a club. ${league.intl.nat ? intlNext(league) : ""} Start a new season from the pitch.`)); } else next.append(el("span", "detail", rows[0].id === 0
				? `That's you, with ${me.pts} point${me.pts === 1 ? "" : "s"}. Start a new season from the pitch.`
				: `You finished ${ordinal(myPos)} with ${me.pts} point${me.pts === 1 ? "" : "s"}. Start a new season from the pitch.`));
			if (typeof intlSummerCard === "function") { intlSummerCard(next, "sum"); }   // the finals are on: follow or simulate (18j)
		} else {
			const f = summerFix || currentFixture(), o = TEAMS[f.opp];
			next.append(el("span", "eyebrow", `Next · ${f.label || `Matchday ${f.round + 1}`} · ${f.neutral ? "Neutral ground" : f.home ? "Home" : "Away"}${derbyOf(0, f.opp) ? " · Derby" : ""}`));
			const name = el("div", "opp"); name.append(dotFor(o), el("span", "", o.name)); next.append(name);
			const det = el("span", "detail"), only = !!(league.intl && league.intl.only);
			det.append(el("span", "stars", stars(getStr(f.opp))), document.createTextNode(only ? ` rating. ${intlNext(league)}` : ` rating. You are ${ordinal(myPos)} on ${me.pts} point${me.pts === 1 ? "" : "s"}.`));
			next.append(det);
			if (!only) {
			const host = f.home ? YOU : o;
			const wn = league.wind[f.round];
			const cc = typeof ensureCont === "function" ? ensureCont(league) : null, path = cc && cc.none ? ccPath(league) : "";
			if (path && !(league.club.contQual && league.club.contQual.season === league.season + 1)) { next.append(el("span", "detail", path)); }
			{ const ot = typeof ownerTargetLine === "function" ? ownerTargetLine() : ""; if (ot) { next.append(el("span", "detail owner-target", ot)); } }   // the owner's target (18l)
			next.append(el("span", "detail", `${host.ground} · ${SURFACES[host.surface].label} · ${league.ko[f.round] === "day" ? "Afternoon" : "Night"} kick-off, ${koLabel(league.ko[f.round])} · Forecast: ${WEATHER[league.weather[f.round]].label.toLowerCase()}, ${wn.s >= 6 ? `${windWord(wn.s)} of ${wn.s} km/h` : "still air"}`));
			const tired = tiredStarters();
			if (tired.length) { next.append(el("span", "detail tiredwarn", `⚠ ${tiredText(tired)}`)); }
			if (!f.intl && typeof watchList === "function") { watchList(next, f.round); }   // watch another fixture live (18l)
			}
		}

		const list = $("lgRound");
		list.replaceChildren();
		const lastIdx = league.round - 1, last = league.results[lastIdx];
		$("lgRoundTitle").textContent = last ? `Matchday ${lastIdx + 1} results` : "Results";
		if (!last) {
			const li = el("li"); li.append(el("p", "none", "No games played yet.")); list.append(li);
		}
		for (const [ h, a, hg, ag ] of last || []) {
			const li = el("li", h === 0 || a === 0 ? "mine" : "");
			li.append(el("span", "h", TEAMS[h].short === "You" ? "You" : TEAMS[h].name), el("span", "sc", `${hg}–${ag}`), el("span", "", TEAMS[a].short === "You" ? "You" : TEAMS[a].name));
			list.append(li);
		}

		const body = $("lgBody");
		body.replaceChildren();
		rows.forEach((r, i) => {
			const t = TEAMS[r.id], tr = el("tr", r.id === 0 ? "me" : "");
			const club = el("td", "club"), cn = el("span", "cn");
			cn.append(dotFor(t), el("span", "", t.name));
			club.append(cn);
			const form = el("td", "wide"), fs = el("span", "form");
			for (const f of r.form.slice(-5)) { fs.append(el("i", f, f)); }
			form.append(fs);
			const gd = r.gf - r.ga;
			// Zones: top four Champions Cup, fifth Continental Cup, bottom three relegated.
			const zone = i < 4 ? "z-cl" : i === 4 ? "z-el" : i >= rows.length - 3 ? "z-rel" : "";
			tr.append(Object.assign(el("td", zone, String(i + 1)), zone === "z-cl" ? { title: "Qualifies for the Continental Champions Cup" } : {}), club, el("td", "", String(r.p)), el("td", "", String(r.w)), el("td", "", String(r.d)),
				el("td", "", String(r.l)), el("td", "wide", String(r.gf)), el("td", "wide", String(r.ga)),
				el("td", "", (gd > 0 ? "+" : "") + gd), el("td", "pts", String(r.pts)), form);
			body.append(tr);
		});
		renderUpcoming();
		renderForecast();
		renderClub();
		renderClubs();
		renderShapes();
		if (typeof renderExtras === "function") { renderExtras(); }
		if (typeof renderDrama === "function") { renderDrama(); }
	}

	let clubsView = "div", openClub = null;
	function renderClubs () {
		const grid = $("clubGrid");
		grid.replaceChildren();
		$("clubsDiv").setAttribute("aria-pressed", String(clubsView === "div"));
		if ($("lgDivName")) { $("lgDivName").textContent = divisionName(); $("lgDivName").title = `${styleLine(leagueNat())} · league level ${styleOf(leagueNat()).lvl} of 5`; }
		$("clubsBelow").setAttribute("aria-pressed", String(clubsView === "below"));
		const rows = standings(), posOf = new Map(rows.map((r, i) => [ r.id, i + 1 ]));
		const ids = clubsView === "div"
			? rows.map(r => r.id).filter(id => id !== 0)
			: TEAMS.map((t, i) => i).filter(i => i !== 0 && !league.members.includes(i)).sort((a, b) => getStr(b) - getStr(a));
		$("clubsNote").textContent = `${clubsView === "div" ? "In table order. Tap a club to see its squad." : "The clubs below, strongest first: three of them come up at the end of each season."} League ${styleLine(leagueNat()).toLowerCase()}.`;
		for (const id of ids) {
			const t = TEAMS[id], str = getStr(id), [ st, pr ] = cpuInstructions(id, str), sq = cpuSquad(id, str);
			const fw = sq.filter(q => q.pos === "fwd").sort((a, b) => b.sho - a.sho)[0], df = sq.filter(q => q.pos === "def").sort((a, b) => b.def - a.def)[0];
			const card = el("div", "club-card");
			card.tabIndex = 0;
			card.setAttribute("role", "button");
			card.setAttribute("aria-expanded", String(openClub === id));
			const name = el("div", "cc-name");
			name.append(dotFor(t), el("span", "", t.name));
			if (clubsView === "div") { name.append(el("span", "cc-pos", ordinal(posOf.get(id)))); }
			card.append(name);
			const l1 = el("div", "cc-line"); l1.append(el("span", "stars", stars(Math.round(str))), document.createTextNode(` · ${t.ground} (${SURFACES[t.surface].label.toLowerCase()})`)); card.append(l1);
			if (t.manager) { card.append(el("div", "cc-line", `Manager ${t.manager}${NATIONS[t.managerNat] ? ` (${NATIONS[t.managerNat][0]})` : ""}`)); }   // from an option file (18g, 18h)
			card.append(el("div", "cc-line", `Plays ${STYLES[st].toLowerCase()} football, ${PRESSES[pr].toLowerCase()}`));
			if (clubNat(id) !== leagueNat()) { card.append(el("div", "cc-line", `${styleLine(clubNat(id))} (${NATIONS[clubNat(id)][0]})`)); }   // a guest from abroad plays its own country's game
			card.append(el("div", "cc-line", `Danger man ${fw.name} (SHO ${fw.sho}) · Rock ${df.name} (DEF ${df.def})`));
			if (openClub === id) {
				const ol = el("ol");
				sq.forEach(q => { const li = el("li"), tk = traitOf(q); li.append(el("span", "pos", POS_LABEL[q.pos]), el("span", "", q.name + (tk ? ` · ${traitName(tk)}` : "")), el("span", "", String(ovrOf(q)))); ol.append(li); });
				card.append(ol);
			}
			const toggle = () => { openClub = openClub === id ? null : id; renderClubs(); };
			card.addEventListener("click", toggle);
			card.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
			grid.append(card);
		}
	}

	function renderUpcoming () {
		// Your home and away records so far.
		const rec = { h: [ 0, 0, 0 ], a: [ 0, 0, 0 ] };
		for (const round of league.results) {
			for (const [ h, a, hg, ag ] of round) {
				if (h !== 0 && a !== 0) { continue; }
				const r = h === 0 ? rec.h : rec.a, mine = h === 0 ? hg : ag, theirs = h === 0 ? ag : hg;
				r[mine > theirs ? 0 : mine === theirs ? 1 : 2]++;
			}
		}
		$("lgRecord").textContent = `Upcoming · Home W${rec.h[0]} D${rec.h[1]} L${rec.h[2]} · Away W${rec.a[0]} D${rec.a[1]} L${rec.a[2]}`;
		const ol = $("lgUpcoming");
		ol.replaceChildren();
		for (let r = league.round; r < Math.min(league.fixtures.length, league.round + 5); r++) {
			const pair = league.fixtures[r].find(([ a, b ]) => a === 0 || b === 0), home = pair[0] === 0, o = TEAMS[home ? pair[1] : pair[0]];
			const li = el("li", r === league.round ? "now" : ""), gr = (home ? YOU : o).ground || "";
			const who = el("span", "who", o.name + (derbyOf(0, home ? pair[1] : pair[0]) ? " (derby)" : ""));
			if (gr) { who.append(el("small", "venue", gr)); li.title = `${home ? "Home" : "Away"} at ${gr}`; }
			li.append(el("b", "", String(r + 1)), el("span", home ? "ha h" : "ha a", home ? "H" : "A"), dotFor(o), who, el("span", "stars", stars(Math.round(getStr(home ? pair[1] : pair[0])))));
			ol.append(li);
		}
	}

	function renderForecast () {
		const ol = $("lgForecast");
		ol.replaceChildren();
		// The next ten matchdays.
		league.weather.forEach((w, r) => {
			if (r < league.round || r >= league.round + 10) { return; }
			const li = el("li", `fc-${w}${r === league.round ? " now" : ""}${r < league.round ? " past" : ""}${inWet(climateOf(league.ident && league.ident.country), r, league.fixtures.length) ? " wet-season" : ""}`);
			const wn = league.wind[r], ko = league.ko[r];
			li.append(el("b", "", String(r + 1)), el("span", "", w === "clear" ? "Dry" : w === "rain" ? "Rain" : w === "snow" ? "Snow" : w === "hot" ? "Hot" : "Heavy"), el("span", "fc-ko", `${ko === "day" ? "☀" : "☾"}${wn.s >= 20 ? "≈" : ""}`));
			li.title = `Matchday ${r + 1}: ${WEATHER[w].label}, wind ${wn.s} km/h, ${ko === "day" ? "afternoon" : "night"} kick-off`;
			ol.append(li);
		});
	}

	// The player card: a six-axis radar (pace, shooting, passing, dribbling, defending and physical) with his
	// form, morale, traits, age, nation and contract.
	function playerCard (pl, e) {
		const NS = "http://www.w3.org/2000/svg", mk = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) { n.setAttribute(k, a[k]); } return n; };
		const axes = [ [ "PAC", e.pac ], [ "SHO", e.sho ], [ "PAS", e.pas ], [ "DRI", Number.isFinite(e.dri) ? e.dri : driOf(pl) ], [ "DEF", e.def ], [ "PHY", Number.isFinite(e.phy) ? e.phy : phyOf(pl) ] ];
		const cx = 100, cy = 80, R = 50, pt = (k, r) => { const a = -Math.PI / 2 + k * Math.PI * 2 / axes.length; return [ cx + Math.cos(a) * r, cy + Math.sin(a) * r ]; };
		const svg = mk("svg", { viewBox: "0 0 200 150", role: "img", "aria-label": `${pl.name}: ${axes.map(([ k, v ]) => `${k} ${v}`).join(", ")}` });
		for (const f of [ 0.25, 0.5, 0.75, 1 ]) { svg.append(mk("polygon", { class: "rd-grid", points: axes.map((x, k) => pt(k, R * f).map(v => v.toFixed(1)).join(",")).join(" ") })); }
		axes.forEach((x, k) => { const [ x2, y2 ] = pt(k, R); svg.append(mk("line", { class: "rd-grid", x1: cx, y1: cy, x2: x2.toFixed(1), y2: y2.toFixed(1) })); });
		svg.append(mk("polygon", { class: "rd-shape", points: axes.map(([ , v ], k) => pt(k, R * clamp(v, 0, 99) / 99).map(q => q.toFixed(1)).join(",")).join(" ") }));
		axes.forEach(([ k, v ], i) => {
			const [ lx, ly ] = pt(i, R + 12), anchor = Math.abs(lx - cx) < 4 ? "middle" : lx > cx ? "start" : "end";
			const t = mk("text", { class: "rd-lbl", x: lx.toFixed(1), y: (ly + (i === 0 ? -2 : 3)).toFixed(1), "text-anchor": anchor });
			t.textContent = k + " ";
			const tv = mk("tspan", { class: "rd-val" }); tv.textContent = String(v); t.append(tv);
			svg.append(t);
		});
		const card = el("div", "pl-card"), info = el("div", "pc-info"), name = el("div", "pc-name");
		const fa = formAvg(pl), fb = formBonus(pl);
		if (fa !== null) { const fm = el("span", "formarrow " + (fb > 0 ? "up" : fb < 0 ? "down" : "flat"), fb > 0 ? "▲" : fb < 0 ? "▼" : "▶"); fm.title = `Form ${fa.toFixed(1)}`; name.append(fm); }
		name.append(document.createTextNode(`${pl.name} · ${POS_LABEL[pl.pos]}`));
		const m = pl.morale, face = m >= 75 ? "😄" : m >= 55 ? "🙂" : m >= 40 ? "😐" : "🙁";
		const mood = el("div"); mood.append(el("span", "pc-face", face), document.createTextNode(`Morale ${m}${fa !== null ? ` · form ${fa.toFixed(1)}` : ""}`));
		const badges = el("div", "pc-badges");
		for (const k of [ pl.trait ].filter(Boolean)) { const tg = el("span", "trait", traitName(k)); tg.title = TRAITS[k][1]; badges.append(tg); }
		if (!badges.childElementCount) { badges.append(el("span", "", "No special trait")); }
		info.append(name, mood, badges, el("div", "", `${pl.age} years old · ${NATIONS[pl.nat][0]}`), el("div", "", `Contract: ${pl.contract} season${pl.contract === 1 ? "" : "s"} left`));
		card.append(svg, info);
		return card;
	}

	// The Any club search: name, position, minimum rating, club and maximum price; Search applies them.
	function searchForm () {
		const mk = (label, node) => { const l = el("label", "mk-f", label + " "); l.append(node); return l; };
		const name = el("input"); name.type = "search"; name.placeholder = "Any name"; name.value = mkQ.name; name.setAttribute("aria-label", "Player name"); name.id = "mkqName";
		const pos = el("select"); pos.id = "mkqPos"; for (const [ v, t ] of [ [ "", "Any" ], ...Object.entries(POS_LABEL) ]) { const o = el("option", "", t); o.value = v; pos.append(o); } pos.value = mkQ.pos;
		const min = el("input"); min.type = "number"; min.min = "0"; min.max = "99"; min.value = mkQ.min || ""; min.placeholder = "0"; min.id = "mkqMin";
		const club = el("select"); club.id = "mkqClub";
		{
			const o = el("option", "", "Every club"); o.value = ""; club.append(o);
			const ids = TEAMS.map((t, i) => i).filter(i => i !== 0 && TEAMS[i]).sort((a, b) => TEAMS[a].name.localeCompare(TEAMS[b].name));
			for (const [ label, list ] of [ [ "This division", ids.filter(i => league.members.includes(i)) ], [ "The division below", ids.filter(i => !league.members.includes(i)) ] ]) {
				if (!list.length) { continue; }
				const g = el("optgroup"); g.label = label;
				for (const id of list) { const x = el("option", "", TEAMS[id].name); x.value = String(id); g.append(x); }
				club.append(g);
			}
			if (typeof abroadOptions === "function") { abroadOptions(club); }   // every league abroad (18q)
		}
		club.value = String(mkQ.club);
		const max = el("input"); max.type = "number"; max.min = "0"; max.step = "1"; max.value = mkQ.max || ""; max.placeholder = "No limit"; max.id = "mkqMax";
		const go = el("button", "", "Search"); go.type = "button"; go.id = "mkqGo";
		const apply = () => { mkQ.name = name.value; mkQ.pos = pos.value; mkQ.min = Number(min.value) || 0; mkQ.club = club.value; mkQ.max = Number(max.value) || 0; renderClub(); };
		go.addEventListener("click", apply);
		for (const x of [ name, min, max ]) { x.addEventListener("keydown", e => { if (e.key === "Enter") { apply(); } }); }
		for (const x of [ pos, club ]) { x.addEventListener("change", apply); }
		return [ mk("Name", name), mk("Position", pos), mk("Min rating", min), mk("Club", club), mk("Max price (£m)", max), go ];
	}
	function renderClub () {
		const c = league.club;
		const open = windowOpen(), five = league.fmt !== "11", used = slotsFor(league.fmt), capt = clubCaptain(c);
		const sq = $("sqBody");
		sq.replaceChildren();
		let sum = 0, n = 0;
		const row = (pl, list, i) => {
			const slotPos = list === "squad" ? roleOfSlot(league.fmt, i) : null;
			const onPitch = list === "squad" && used.includes(i);
			const e = effective(pl), o = ovrNow(pl);
			if (onPitch) { sum += matchOvr(pl, slotPos); n++; }
			const sel = picked && picked.list === list && picked.i === i;
			const tr = el("tr", [ onPitch ? "" : "bench", sel ? "sel" : "" ].join(" ").trim());
			const nameTd = el("td", "club"), btn = el("button", "pick", pl.name);
			btn.type = "button";
			btn.setAttribute("aria-pressed", String(!!sel));
			btn.addEventListener("click", () => pickPlayer(list, i));
			nameTd.append(btn);
			if (slotPos && slotPos !== pl.pos) { nameTd.append(el("span", "oop", `as ${POS_LABEL[slotPos]}`)); }
			if (pl.inj > 0) { nameTd.append(el("span", "inj", `✚ ${injLabel(pl)}out ${pl.inj} game${pl.inj === 1 ? "" : "s"}`)); }
			else if (fitOf(pl) < TIRED) { nameTd.append(el("span", "oop", "▽ tired")); }
			if (pl.ban > 0) { nameTd.append(el("span", "inj", `suspended · ${pl.ban} game${pl.ban === 1 ? "" : "s"}`)); }
			else if (pl.ycount > 0) { nameTd.append(el("span", "oop", `${pl.ycount} yellow${pl.ycount === 1 ? "" : "s"}`)); }
			if (onPitch && pl === capt) { const cb = el("span", "capt", "C"); const sa = seasonAvg(pl); cb.title = chosenCaptain(c, [ pl ]) ? "Captain: your choice" : `Captain: the best season in the side${sa !== null ? ` (average rating ${sa.toFixed(1)} over ${seasonRat(pl)[1]} game${seasonRat(pl)[1] === 1 ? "" : "s"})` : " so far"}`; cb.setAttribute("aria-label", cb.title); nameTd.append(cb); }
			if (pl.goals > 0) { nameTd.append(el("span", "gls", `${pl.goals} goal${pl.goals === 1 ? "" : "s"}`)); }
			ensurePlayer(pl);
			if (pl.trait) { const tg = el("span", "trait", traitName(pl.trait)); tg.title = TRAITS[pl.trait][1]; nameTd.append(tg); }
			if (pl.listed || pl.wantsOut || pl.leaving) { const tg = el("span", "trait wants-out", pl.listed ? "Listed" : "Wants out"); tg.title = pl.listed ? "On the transfer list: clubs will bid" : pl.leaving ? `Won't renew: ${pl.leaving}` : "Has asked to leave"; nameTd.append(tg); }
			{
				const fa = formAvg(pl), fb = formBonus(pl);
				if (fa !== null) {
					const fm = el("span", "formarrow " + (fb > 0 ? "up" : fb < 0 ? "down" : "flat"), fb > 0 ? "▲" : fb < 0 ? "▼" : "▶");
					fm.title = `Form: ${pl.form.join(", ")} (average ${fa.toFixed(1)})${fb ? `, ${fb > 0 ? "+" : ""}${fb} to his ratings` : ""}`;
					fm.setAttribute("aria-label", fm.title);
					nameTd.prepend(fm);
				}
			}
			nameTd.append(el("span", "meta", `${pl.age} · ${pl.nat}`));
			if (pl.morale < 45) { nameTd.append(el("span", "inj", "unhappy")); }
			if (pl.adapt > 0) { nameTd.append(el("span", "oop", "settling in")); }
			if (pl.contract <= 1) { nameTd.append(el("span", "oop", "last year")); }
			const more = el("button", "more", openPl === pl.id ? "▴" : "⋯");
			more.type = "button"; more.title = "Contract, role and morale"; more.setAttribute("aria-expanded", String(openPl === pl.id));
			more.addEventListener("click", ev => { ev.stopPropagation(); openPl = openPl === pl.id ? null : pl.id; renderClub(); });
			nameTd.append(more);
			const pc = el("td", "club"); pc.append(el("span", "pos", POS_LABEL[pl.pos]));
			const fitTd = el("td"), bar = el("span", "fitbar"), fill = el("i"), fv = fitOf(pl);
			fill.style.width = fv + "%";
			fill.className = fv >= 80 ? "ok" : fv >= 60 ? "mid" : "low";
			bar.append(fill);
			bar.title = `Fitness ${fv}`;
			fitTd.append(bar);
			const ovrTd = el("td", "ovr", String(o));
			if (pl.devDelta > 0) {
				const dev = el("span", "formarrow up", "▲");
				dev.title = `Improved in training (+${pl.devDelta} attribute${pl.devDelta === 1 ? "" : "s"} this season)`;
				ovrTd.append(" ", dev);
			}
			tr.append(el("td", "", list === "squad" ? String(FORMATS["11"].nums[i]) : "–"), nameTd, pc, fitTd,
				el("td", "wide", String(e.pac)), el("td", "wide", String(e.sho)), el("td", "wide", String(e.pas)), el("td", "wide", String(e.dri)), el("td", "wide", String(e.def)), el("td", "wide", String(e.phy)), ovrTd);
			sq.append(tr);
			if (openPl === pl.id) {
				const dr = el("tr", "detail"), td = el("td");
				td.colSpan = 9;
				const role = roleOf(pl, c), box = el("div", "pl-detail");
				box.append(playerCard(pl, e));
				box.append(el("span", "", `${NATIONS[pl.nat][0]}, ${pl.age} · potential ${Math.round(pl.pot)} · value ${money(valueOf(pl))} · ${wageWeek(wageOf(pl))} · ${pl.contract} season${pl.contract === 1 ? "" : "s"} left · morale ${pl.morale}${pl.adapt > 0 ? ` · settling in (${Math.ceil(pl.adapt)} more games)` : ""}`));
				const rs = el("select"); rs.setAttribute("aria-label", `Squad role for ${pl.name}`);
				for (const [ k, v ] of [ [ "", `Role: ${ROLES[role]} (auto)` ], ...Object.entries(ROLES).map(([ k2, v2 ]) => [ k2, `Role: ${v2}` ]) ]) { const o2 = el("option", "", v); o2.value = k; rs.append(o2); }
				rs.value = pl.role || "";
				rs.addEventListener("change", () => setRole(pl.id, rs.value));
				box.append(rs);
				const rn = el("button", "", `New contract (${money(round1(valueOf(pl) * 0.15))})`); rn.type = "button";
				rn.disabled = pl.contract >= 4; rn.addEventListener("click", () => renewPlayer(pl.id)); box.append(rn);
				if (list === "bench") { const rl = el("button", "", `Release (pay-off ${money(Math.round(wageOf(pl) * pl.contract * 0.5 * 1000) / 1000)})`); rl.type = "button"; rl.addEventListener("click", () => releasePlayer(pl.id)); box.append(rl); }
				if (typeof sellButton === "function") { const sb = sellButton(pl); if (sb) { box.append(sb); } }
				if (typeof loanOutButton === "function") { const lb = loanOutButton(pl); if (lb) { box.append(lb); } }   // 18o
				if (pl.loan) { box.append(el("span", "", `On loan from ${pl.loan.from} this season.`)); }
				td.append(box); dr.append(td); sq.append(dr);
			}
		};
		const group = t => { const tr = el("tr", "grp"), td = el("td", "", t); td.colSpan = 9; tr.append(td); sq.append(tr); };
		group(five ? `Starting ${league.fmt === "6" ? "six" : "five"}, ${shapeOf(league.fmt).label} (greyed players sit out)` : `Starting eleven, ${shapeOf(league.fmt).label}`);
		c.squad.forEach((pl, i) => row(pl, "squad", i));
		group(`Bench (${c.bench.length} of ${BENCH_MAX})`);
		c.bench.forEach((pl, i) => row(pl, "bench", i));
		const ar = $("autoRot"), on = !!c.autoRotate;
		ar.textContent = on ? "Auto-rotate on" : "Auto-rotate off";
		ar.setAttribute("aria-pressed", String(on));
		const tiredN = tiredStarters().length;
		renderLineup();
		$("sqMeta").textContent = picked ? "Now tap who to swap with" : `Match strength ${Math.round(sum / Math.max(1, n))}${tiredN ? ` · ⚠ ${tiredN} starter${tiredN === 1 ? "" : "s"} tired` : ""}`;

		$("winBudget").textContent = money(c.budget);
		$("winBudget").title = `Wage bill ${money(squadWages(c))} a season${c.week ? `; last matchday wages ${money(c.week.wages)}, TV ${money(c.week.tv || 0)}, gate ${money(c.week.gate)}` : ""}${c.tvSeason ? `; TV money this season ${money(c.tvSeason)}` : ""}`;
		$("winTitle").textContent = open ? "Transfer window: open" : "Transfer window: closed";
		if (typeof renderAssistNote === "function") { renderAssistNote(); }
		const notes = [];
		if (lastDeal) { notes.push(lastDeal); }
		if (open) {
			notes.push(seasonDone() ? "Sign players and upgrade the club before next season."
				: league.round === JANUARY ? "January window: open until matchday 20 kicks off." : "Open until your first match of the season.");
			if (league.news && league.round === 0) { notes.push(league.news); }
		} else {
			notes.push(league.round < JANUARY ? "It opens again in January, before matchday 20." : "It opens again when the season ends. TV money comes in every matchday, more when you are on TV, and a merit payment at the end depends on where you finish.");
		}
		notes.push(`Wage bill ${money(squadWages(c))} a season. TV money ${money(TV_EQUAL / SEASON_ROUNDS)} a matchday (${money(TV_FACILITY)} more when you are on TV); home gates about ${money((0.05 + 0.015 * yourStr()) * GATE_SHARE)} each.`);
		if (c.budget < 0) { notes.push("You're in the red: the board has frozen signings until the budget is back above zero."); }
		if (typeof hgLine === "function") { notes.push(hgLine(c)); }
		if (typeof loanLine === "function" && loanLine(c)) { notes.push(loanLine(c)); }
		$("winNote").textContent = notes.join(" ");
		if (typeof renderOwnerBox === "function") { renderOwnerBox(c, open); }
		if (typeof renderProspectTip === "function") { renderProspectTip(c, open); }   // the assistant's young player (18t)

		const mk = $("winMarket");
		mk.replaceChildren();
		mk.hidden = !open;
		const tabs = $("mkTabs");
		tabs.replaceChildren();
		tabs.hidden = !open;
		for (const [ key, m ] of [ [ "foryou", { label: "For you" } ], [ "prospects", { label: "Prospects" } ], [ "all", { label: "All" } ], ...Object.entries(MARKETS), [ "search", { label: "Any player, any club" } ] ]) {
			const b = el("button", key === "search" ? "mk-any" : "", m.label); b.type = "button"; b.setAttribute("aria-pressed", String(mkTab === key));
			b.addEventListener("click", () => { mkTab = key; renderClub(); });
			tabs.append(b);
		}
		$("mkScout").textContent = open ? `${needsLine(c)} Scouting: ${c.scoutLeft || 0} report${c.scoutLeft === 1 ? "" : "s"} left this window${staffLvl(c, "scout") ? "" : " (hire a chief scout for more, and sharper estimates)"}` : "";
		// For you: the shortlist, best gain first, with one-click buying and scouting above it.
		const acts = $("mkActions");
		acts.replaceChildren();
		acts.hidden = !open;
		const shortlist = mkTab === "foryou" ? assistShortlist(c) : null;
		if (open && mkTab === "prospects") { acts.append(...prospectActions(c)); }
		else if (open) {
			const buy = el("button", "", "Sign the best for me"); buy.type = "button"; buy.title = "The assistant signs up to two known step-ups at the asking price, keeping money for wages";
			buy.disabled = c.budget < 0; buy.addEventListener("click", () => assistBuy());
			const sc = el("button", "", "Scout the shortlist"); sc.type = "button"; sc.title = "Spend this window's reports on the shortlist, best first";
			sc.disabled = !(c.scoutLeft > 0) || !assistShortlist(c).some(x => x.est); sc.addEventListener("click", () => scoutShortlist());
			acts.append(buy, sc);
			const recentSigned = lastSignedId ? c.bench.find(p => p && p.id === lastSignedId) : null;
			if (recentSigned) {
				const xiBtn = el("button", "", `Put ${recentSigned.name} in Starting XI`); xiBtn.type = "button";
				xiBtn.title = "Swap your new signing straight into the weakest starting slot at his position";
				xiBtn.addEventListener("click", () => promoteSignedToXI(recentSigned.id));
				acts.append(xiBtn);
			}
		}
		const starterDeltaLine = pl => {
			const slots = slotsFor(league.fmt).filter(sl => POS_OF_SLOT[sl] === pl.pos && c.squad[sl]);
			if (!slots.length) { return ""; }
			const st = c.squad[slots.reduce((a, b) => (ovrNow(c.squad[b]) < ovrNow(c.squad[a]) ? b : a))];
			const fmtD = (lbl, v) => `${lbl} ${v >= 0 ? "+" : ""}${v}`;
			return `vs ${st.name} (${ovrOf(st)}): ${fmtD("PAC", pl.pac - st.pac)} · ${fmtD("SHO", pl.sho - st.sho)} · ${fmtD("PAS", pl.pas - st.pas)} · ${fmtD("DEF", pl.def - st.def)}`;
		};
		const sqFull = c.bench.length >= BENCH_MAX, sqFullMsg = `Squad full (${POS_OF_SLOT.length + BENCH_MAX}/${POS_OF_SLOT.length + BENCH_MAX}): sell or release a player first`;
		if (open && mkTab === "search") {
			acts.append(...searchForm());
			const res = searchAnyClub(mkQ), canBuy = open && c.budget >= 0 && !sqFull;
			res.slice(0, SEARCH_SHOW).forEach(r => {
				const pl = r.pl, held = r.held, ok = !held || held.bids === undefined || held.bids >= 0, li = el("li");
				li.append(el("span", "pos", POS_LABEL[pl.pos]), el("span", "who", `${pl.name} · ${pl.age} · ${pl.nat}`));
				const btns = el("span", "bids"), low = round1(r.ask * 0.8);
				const b = el("button", "", `Bid ${money(r.ask)}`); b.type = "button"; b.disabled = !canBuy || !ok || c.budget + 1e-9 < r.ask;
				b.addEventListener("click", () => bidAnyClub(r, false));
				const b2 = el("button", "", `Offer ${money(low)}`); b2.type = "button"; b2.disabled = !canBuy || !ok || c.budget + 1e-9 < low; b2.title = "A cheeky bid: they may accept, or turn it down and raise the price";
				b2.addEventListener("click", () => bidAnyClub(r, true));
				btns.append(b, b2); li.append(btns);
				li.append(el("span", "ratings", `OVR ${ovrOf(pl)} · PAC ${pl.pac} SHO ${pl.sho} PAS ${pl.pas} DEF ${pl.def}`));
				li.append(el("span", "swap", `${r.abroad ? r.abroad.name : TEAMS[r.id].name}${ok ? "" : " · talks broken off"}`));
				if (r.abroad) { li.append(el("span", "swap", `Abroad: ${NATIONS[r.abroad.nat] ? NATIONS[r.abroad.nat][0] : r.abroad.nat}${NATIONS[r.abroad.nat] && MARKETS[NATIONS[r.abroad.nat][1]] && MARKETS[NATIONS[r.abroad.nat][1]].permit ? ` · work permit needed (${PERMIT_OVR}+)` : ""}`)); }
				else if (!league.members.includes(r.id)) { li.append(el("span", "swap", "Plays in the division below")); }
				li.append(el("span", "swap", sqFull ? sqFullMsg : "Joins your bench"));
				const dLine = starterDeltaLine(pl); if (dLine) { li.append(el("span", "swap", dLine)); }
				mk.append(li);
			});
			const li = el("li"); li.append(el("span", "swap", res.length ? `${res.length} player${res.length === 1 ? "" : "s"} found${res.length > SEARCH_SHOW ? `: showing the best ${SEARCH_SHOW}, narrow the search to see the rest` : ""}.` : "Nobody matches: loosen the filters.")); mk.append(li);
		}
		if (open && mkTab === "prospects") { renderProspects(mk, c); }
		const entries = mkTab === "search" || mkTab === "prospects" ? [] : shortlist ? shortlist.map(x => [ c.market[x.i], x.i, x ]) : c.market.map((pl, i) => [ pl, i, null ]).filter(([ pl ]) => mkTab === "all" || (pl.region || "home") === mkTab);
		entries.forEach(([ pl, i, pick ]) => {
			ensurePlayer(pl);
			const ask = askOf(pl), rr = ratingRange(pl), ok = permitOk(pl), talks = pl.bids >= 0 || pl.bids === undefined;
			const li = el("li");
			li.append(el("span", "pos", POS_LABEL[pl.pos]), el("span", "who", `${pl.name} · ${pl.age} · ${pl.nat}${typeof isHomegrown === "function" && isHomegrown(pl) ? " · HG" : ""}${pl.trait ? ` · ${traitName(pl.trait)}` : ""}`));
			const btns = el("span", "bids");
			const b = el("button", "", `Bid ${money(ask)}`);
			b.type = "button"; b.disabled = sqFull || !ok || !talks || c.budget + 1e-9 < ask || c.budget < 0;
			b.addEventListener("click", () => bidFor(i, false));
			const b2 = el("button", "", `Offer ${money(round1(ask * 0.8))}`);
			b2.type = "button"; b2.disabled = sqFull || !ok || !talks || c.budget + 1e-9 < round1(ask * 0.8) || c.budget < 0; b2.title = "A cheeky bid: they may accept, or turn it down and raise the price";
			b2.addEventListener("click", () => bidFor(i, true));
			btns.append(b, b2);
			if (typeof loanInButton === "function") { btns.append(loanInButton(pl, i)); }   // 18o
			if (!pl.scouted && rr) { const b3 = el("button", "", "Scout"); b3.type = "button"; b3.disabled = !(c.scoutLeft > 0); b3.addEventListener("click", () => scoutPlayer(i)); btns.append(b3); }
			li.append(btns);
			li.append(el("span", "ratings", rr ? `OVR about ${rr[0]}–${rr[1]} · not scouted` : `OVR ${ovrOf(pl)} · PAC ${pl.pac} SHO ${pl.sho} PAS ${pl.pas} DRI ${driOf(pl)} DEF ${pl.def} PHY ${phyOf(pl)} · potential ${Math.round(pl.pot)}`));
			const m = MARKETS[pl.region];
			li.append(el("span", "swap", `${pl.from ? `${pl.from}, ` : ""}${m ? m.label : "Home"}${m && m.permit ? (ok ? " · work permit: yes" : ` · work permit: refused (needs ${PERMIT_OVR}+)`) : ""}${styleOf(pl.nat) ? ` · ${styleLine(pl.nat).toLowerCase()}` : ""}${m && m.adapt ? ` · settles in about ${Math.max(0, Math.ceil(m.adapt - staffLvl(c, "scout") * 0.5))} games` : ""}${!talks ? " · talks broken off" : ""}`));
			li.append(el("span", "swap", sqFull ? sqFullMsg : "Joins your bench"));
			if (!rr) { const dLine = starterDeltaLine(pl); if (dLine) { li.append(el("span", "swap", dLine)); } }
			if (pick) { li.append(el("span", "swap gain", `+${pick.gain} on ${pick.weak.name} (${pick.weakOvr})${pick.est ? " by the estimate: scout him to be sure" : ""}`)); }
			mk.append(li);
		});
		if (open && mkTab !== "search" && mkTab !== "prospects" && !entries.length) { const li = el("li"); li.append(el("span", "swap", shortlist ? "Nobody on the list would improve the eleven right now: try the other tabs, or wait for the next window." : "Nobody left on the list this window.")); mk.append(li); }

		renderCoaching();
		renderBids();
		const ups = $("winUpgrades");
		ups.replaceChildren();
		for (const u of UPGRADES) {
			const lv = c.upgrades[u.key] || 0, li = el("li");
			const pips = el("span", "pips");
			for (let k = 0; k < 3; k++) { pips.append(el("i", k < lv ? "on" : "")); }
			li.append(pips, el("span", "who", u.name));
			const b = el("button", "", lv >= 3 ? "Maxed" : `Build ${money(u.costs[lv])}`);
			b.type = "button";
			b.disabled = !open || lv >= 3 || c.budget + 1e-9 < u.costs[lv];
			b.addEventListener("click", () => buyUpgrade(u.key));
			li.append(b, el("span", "eff", `${u.effect}, per level`));
			ups.append(li);
		}
		// Custom club kit designer: live Home & Away shirt colours and Home pattern.
		{
			const li = el("li", "kit-designer");
			li.append(el("span", "who", "Club kits (Home & Away)"));
			const box = el("span", "bids");
			const mkCol = (lbl, val, fn) => {
				const w = el("label", "kit-pick", `${lbl} `);
				const inp = document.createElement("input"); inp.type = "color"; inp.value = val; inp.setAttribute("aria-label", `${lbl} kit colour`);
				inp.addEventListener("change", () => fn(inp.value));
				w.append(inp); return w;
			};
			const applyKit = (c1, c2, pat) => {
				YOU.color = c1; YOU.color2 = c2; YOU.pattern = pat;
				if (typeof rememberIdentity === "function") { rememberIdentity(league); }
				if (opp) { setOpponent(opp, homeSide === 0); }
				lastDeal = "Club kits updated for Home & Away matches.";
				afterClubChange();
			};
			const cur1 = YOU.color || "#f2b52e", cur2 = YOU.color2 || "#1f2a36", curPat = YOU.pattern || "plain";
			const pSel = el("select"); pSel.setAttribute("aria-label", "Home kit pattern");
			for (const [ v, t ] of [ [ "plain", "Plain" ], [ "stripes", "Stripes" ], [ "hoops", "Hoops" ], [ "sash", "Sash" ], [ "halves", "Halves" ] ]) {
				const o = el("option", "", t); o.value = v; pSel.append(o);
			}
			pSel.value = curPat;
			pSel.addEventListener("change", () => applyKit(cur1, cur2, pSel.value));
			box.append(mkCol("Home", cur1, v => applyKit(v, cur2, curPat)), mkCol("Away", cur2, v => applyKit(cur1, v, curPat)), pSel);
			li.append(box, el("span", "eff", "Applies immediately on the pitch, table, and scoreboard"));
			ups.append(li);
		}
	}

	// TV money, as in the Premier League the biggest income: an equal share paid every matchday and a
	// facility fee when your match is picked for TV (a derby, two strong sides, or every fourth round),
	// with a merit payment by final position at the end of the season (14-league). Gates are 60% of what
	// they were, and the rest of that money is in the equal share, so a season earns what it did before.
	const TV_EQUAL = 1.0, TV_FACILITY = 0.05, GATE_SHARE = 0.6;   // with ~15 TV picks a season: the same season income as before (2.8 units)
	const tvPick = (round, opp) => derbyOf(0, opp) || (getStr(opp) >= 4 && yourStr() >= 3) || round % 4 === 3;
	// The week after a league match: morale follows results and minutes, new signings settle in,
	// wages go out, the TV money comes in and, after a home game, the gate money.
	function weeklyClub (lm, gf, ga) {
		const c = league.club, played = new Set([ ...team(0).map(keyOf), ...wentOff ]);
		const res = gf > ga ? 3 : gf < ga ? -3 : 0;
		for (const pl of [ ...c.squad, ...c.bench ]) {
			ensurePlayer(pl);
			const on = playedIn(played, pl), role = roleOf(pl, c), k = keyOf(pl);
			let d = res + (on ? 1.5 : { key: -4, first: -2, rotation: -0.5, prospect: 0 }[role]);
			if (on && matchGoals.includes(k)) { d += 2 * matchGoals.filter(n => n === k).length; }
			if (pl.contract <= 1 && role === "key") { d -= 1; }
			pl.morale = clamp(Math.round(pl.morale + d + (65 - pl.morale) * 0.04), 5, 100);
			if (Number.isFinite(lastRatings[k])) { pl.form = [ ...(Array.isArray(pl.form) ? pl.form : []), lastRatings[k] ].slice(-5); pl.rsum = (pl.rsum || 0) + lastRatings[k]; pl.rn = (pl.rn || 0) + 1; }   // the season's ratings, for the armband
			if (pl.adapt > 0) { pl.adapt = Math.max(0, pl.adapt - (on ? 1 : 0.5)); }
		}
		const wages = squadWages(c) / SEASON_ROUNDS, gate = lm.home ? (0.05 + 0.015 * yourStr()) * GATE_SHARE : 0;
		const tv = TV_EQUAL / SEASON_ROUNDS + (tvPick(lm.round, lm.opp) ? TV_FACILITY : 0);
		c.budget = Math.round((c.budget - wages + gate + tv) * 1000) / 1000;
		const r3 = v => Math.round(v * 1000) / 1000;
		c.week = { wages: r3(wages), gate: r3(gate), tv: r3(tv) };
		c.tvSeason = r3((c.tvSeason || 0) + tv);
		if (typeof weeklyCoaching === "function") { weeklyCoaching(lm, played); }
		if (typeof afterMatchManagerPlus === "function") { afterMatchManagerPlus(lm, played); }
		if (typeof dramaAfterMatch === "function") { dramaAfterMatch(played, gf, ga); }
	}
	// A youngster from the academy, for when a position would otherwise be empty.
	function youthPlayer (pos) {
		const pl = genPlayer(pos, 50 + Math.floor(Math.random() * 6), null, Math.random, { nat: localNat() }, clubSurnames());
		pl.age = 17 + Math.floor(Math.random() * 2); pl.pot = 66 + Math.floor(Math.random() * 18); pl.contract = 3; pl.role = "prospect"; pl.academy = true;
		return pl;
	}
	// Eleven starters and a bench of at most seven, a keeper among them: fill any gap from the academy.
	function refillSquad (c, pick = true) {
		const pool = [ ...c.squad, ...c.bench ].filter(Boolean);
		if (!pool.some(p => p.pos === "gk")) { pool.push(youthPlayer("gk")); }
		const want = POS_OF_SLOT.length + 5;   // eleven and at least five on the bench
		while (pool.length < want) { const pos = [ "def", "mid", "fwd", "def", "mid" ][pool.length % 5]; pool.push(youthPlayer(pos)); }
		c.squad = pool.slice(0, POS_OF_SLOT.length); c.bench = pool.slice(POS_OF_SLOT.length, POS_OF_SLOT.length + BENCH_MAX);
		if (pick) { autoPick(false, true); }   // not while a save is still being loaded
	}
	// Careers end. Outfield players may hang up their boots from 34 and all have by 38; keepers last
	// two years longer. One-year deals only from 33 (keepers 35), and none in a player's last season.
	const KEEPER_EXTRA = 2;
	const retireFrom = pl => 34 + (pl.pos === "gk" ? KEEPER_EXTRA : 0);
	const retireBy = pl => 38 + (pl.pos === "gk" ? KEEPER_EXTRA : 0);
	const oneYearOnly = pl => pl.age >= 33 + (pl.pos === "gk" ? KEEPER_EXTRA : 0);
	const lastSeason = pl => pl.age >= retireBy(pl) - 1;
	function retireChance (pl) { return pl.age >= retireBy(pl) ? 1 : pl.age < retireFrom(pl) ? 0 : (pl.age - retireFrom(pl) + 1) * 0.25; }
	// Who retires now: everyone past the last age, and (in the summer) some of those approaching it.
	// Returns the names with their ages; the academy fills any gap.
	function retireVeterans (c, summer, pick = true) {
		const out = [];
		for (const pl of [ ...c.squad, ...c.bench ]) {
			ensurePlayer(pl);
			if (pl.age >= retireBy(pl) || (summer && Math.random() < retireChance(pl))) { out.push(pl); }
		}
		if (!out.length) { return []; }
		c.squad = c.squad.filter(p => !out.includes(p)); c.bench = c.bench.filter(p => !out.includes(p));
		refillSquad(c, pick);
		return out.map(p => `${p.name} (${p.age})`);
	}
	// A new season: everyone is a year older and a year closer to the end of his contract; the
	// veterans may retire; whoever's contract has run out leaves on a free.
	function rolloverClub (c) {
		const gone = [], kept = [];
		for (const pl of [ ...c.squad, ...c.bench ]) { ensurePlayer(pl); pl.age++; }
		c.retired = retireVeterans(c, true);
		for (const pl of [ ...c.squad, ...c.bench ]) {
			pl.contract--;
			if (pl.contract > 0) { continue; }
			// Out of contract: a happy player under 34 signs on for two more at a little more money; the rest go.
			// The assistant may have decided to let him go on a free (pl.letGo).
			if (pl.morale >= 50 && pl.age < 34 && !pl.leaving && !(pl.letGo && typeof assistDoes === "function" && assistMode !== "off" && assistDoes("contracts"))) { pl.contract = oneYearOnly(pl) ? 1 : 2; pl.wage = Math.round(wageOf(pl) * 1.1 * 1000) / 1000; kept.push(pl); } else { gone.push(pl); }
		}
		if (gone.length) { c.squad = c.squad.filter(p => !gone.includes(p)); c.bench = c.bench.filter(p => !gone.includes(p)); }
		if (gone.length || c.bench.length < 5) { refillSquad(c); }
		c.resigned = kept.map(pl => pl.name); c.resignedIds = kept.map(pl => pl.id);
		return Object.assign(gone.map(pl => pl.name), { ids: gone.map(pl => pl.id) });   // the names, for the news (and their ids)
	}
	// The deal itself: a signing-on fee, a rise, two more seasons (five at most). Shared by the Renew
	// button and the assistant; says why when he won't or the club can't.
	// terms (from the assistant): { years, rise, fee } in place of the standard offer.
	function renewDeal (pl, c, terms = null) {
		const fee = terms ? terms.fee : round1(valueOf(pl) * 0.15);
		if (lastSeason(pl)) { return { ok: false, why: `${pl.name} (${pl.age}) is retiring at the end of the season; there's no new deal to offer.` }; }
		if (pl.morale < 40) { return { ok: false, why: `${pl.name} won't talk about a new contract while he's unhappy (morale ${pl.morale}).` }; }
		const no = typeof renewRefusal === "function" ? renewRefusal(pl, c, terms) : null;
		if (no) { return { ok: false, why: no.why, refusal: true }; }
		if (c.budget + 1e-9 < fee) { return { ok: false, why: `A new deal for ${pl.name} needs a ${money(fee)} signing-on fee.` }; }
		c.budget = round1(c.budget - fee);
		pl.wage = Math.round(wageOf(pl) * (terms ? terms.rise : roleOf(pl, c) === "key" ? 1.2 : 1.1) * 1000) / 1000;
		pl.contract = terms ? Math.min(5, pl.contract + (oneYearOnly(pl) ? 1 : terms.years)) : oneYearOnly(pl) ? Math.min(2, pl.contract + 1) : Math.min(5, pl.contract + 2);   // veterans: one more season at a time
		pl.letGo = false;
		pl.morale = clamp(pl.morale + 8, 0, 100);
		return { ok: true, fee, why: `${pl.name} signs a new contract to ${pl.contract} seasons (${money(fee)} signing-on, ${wageWeek(pl.wage)}).` };
	}
	// (These take the player's id, or the player himself: never his name, which another man may share.)
	function renewPlayer (who) {
		const c = league.club, pl = findPl([ ...c.squad, ...c.bench ], who);
		if (!pl) { return; }
		lastDeal = renewDeal(pl, c).why;
		afterClubChange();
	}
	function releasePlayer (who) {
		const c = league.club, i = c.bench.indexOf(findPl(c.bench, who));
		if (i < 0) { return; }
		const pl = c.bench[i], pay = Math.round(wageOf(pl) * pl.contract * 0.5 * 1000) / 1000;
		c.bench.splice(i, 1);
		c.budget = Math.round((c.budget - pay) * 1000) / 1000;
		openPl = null;
		lastDeal = `${pl.name} released; his contract was paid off for ${money(pay)}.`;
		afterClubChange();
	}
	function setRole (who, role) {
		const pl = findPl([ ...league.club.squad, ...league.club.bench ], who);
		if (!pl) { return; }
		pl.role = ROLES[role] ? role : "";
		saveLeague(); renderClub();
	}
	let openPl = null;   // whose details are open in the squad table (his id)

