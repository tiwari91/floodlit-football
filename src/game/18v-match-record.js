	/* ---------- the match record: every match you play, kept on your club after full time ---------- */
	// A small entry per match on league.club.mrec (it moves with your club from season to season). Old saves have
	// no list: they start empty. Only the last MREC_MAX matches are kept, so the save stays small.
	const MREC_MAX = 80;
	const mrecOf = lg => (lg && lg.club && Array.isArray(lg.club.mrec) ? lg.club.mrec.filter(r => r && Array.isArray(r.g)) : []);

	// One match as a compact entry. m: { season, round, label, opp, home, score: [ us, them ], poss, us, them, sim, scorers }
	// where us/them are the stats objects of the match (or null when the match was simulated from the start).
	function recordOf (m) {
		const row = s => [ s.shots || 0, s.completed || 0, s.passes || 0, (s.tackles || 0) + (s.aiTackles || 0), s.fouls || 0, s.cards || 0 ];
		const r = { s: m.season, r: m.round, c: m.label || `Matchday ${m.round + 1}`, o: m.opp, h: m.home ? 1 : 0, g: [ m.score[0], m.score[1] ] };
		if (m.us && m.them && Number.isFinite(m.poss)) { r.p = Math.round(m.poss); r.st = [ row(m.us), row(m.them) ]; }
		if (m.sim) { r.sim = 1; }
		if (m.scorers && m.scorers.length) { r.sc = m.scorers.slice(0, 8); }
		return r;
	}
	// Add an entry to a list, keeping only the newest max.
	function pushRecord (list, r, max = MREC_MAX) {
		list.push(r);
		if (list.length > max) { list.splice(0, list.length - max); }
		return list;
	}
	// r.x: a cup tie level after extra time and settled on penalties (W or L).
	const resOf = r => (r.x || (r.g[0] > r.g[1] ? "W" : r.g[0] < r.g[1] ? "L" : "D"));

	// The numbers for the club page. Results count every match; the averages only matches played to the end
	// (a simulated match has no full stats).
	function recordSummary (list) {
		const all = Array.isArray(list) ? list : [];
		const out = { n: all.length, w: 0, d: 0, l: 0, gf: 0, ga: 0, played: 0, form: all.slice(-10).map(resOf) };
		for (const r of all) { const x = resOf(r); out[x === "W" ? "w" : x === "D" ? "d" : "l"]++; out.gf += r.g[0]; out.ga += r.g[1]; }
		const full = all.filter(r => r.st && !r.sim);
		out.played = full.length;
		if (!full.length) { return out; }
		const sum = f => full.reduce((t, r) => t + f(r), 0), per = f => Math.round(10 * sum(f) / full.length) / 10;
		const acc = k => { const att = sum(r => r.st[k][2]); return att ? Math.round(100 * sum(r => r.st[k][1]) / att) : null; };
		Object.assign(out, {
			poss: Math.round(sum(r => r.p) / full.length),
			passAcc: acc(0), oppPassAcc: acc(1),
			shotsFor: per(r => r.st[0][0]), shotsAgainst: per(r => r.st[1][0]),
			tacklesFor: per(r => r.st[0][3]), tacklesAgainst: per(r => r.st[1][3]),
			foulsFor: per(r => r.st[0][4]), foulsAgainst: per(r => r.st[1][4])
		});
		return out;
	}
	// One or two plain lines from the averages. The only comparison is with your own opponents in the same matches,
	// so it is a fair one; with fewer than three full matches nothing is said.
	function recordNotes (s) {
		if (!s || s.played < 3) { return []; }
		const notes = [];
		// A real gap only: a ratio well away from even, and at least a tackle or two shots a game apart.
		const gap = (a, b, min) => (Math.abs(a - b) < min ? 0 : a < 0.75 * b ? -1 : a > 1.33 * b ? 1 : 0);
		const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;
		const t = gap(s.tacklesFor, s.tacklesAgainst, 1), sh = gap(s.shotsFor, s.shotsAgainst, 2);
		if (t < 0) { notes.push(`You win few tackles: ${s.tacklesFor} a game, your opponents win ${s.tacklesAgainst}.`); }
		else if (t > 0) { notes.push(`You win the ball back well: ${n(s.tacklesFor, "tackle", "tackles")} a game, your opponents ${s.tacklesAgainst}.`); }
		if (sh < 0) { notes.push(`You are outshot: ${n(s.shotsFor, "shot", "shots")} a game, against ${s.shotsAgainst}.`); }
		else if (sh > 0) { notes.push(`You make the chances: ${n(s.shotsFor, "shot", "shots")} a game, against ${s.shotsAgainst}.`); }
		if (s.poss <= 42) { notes.push(`You see little of the ball: ${s.poss}% possession on average.`); }
		else if (s.poss >= 58) { notes.push(`You keep the ball: ${s.poss}% possession on average.`); }
		return notes.slice(0, 2);
	}

	// At full time (35, endMatch, before the result is saved): keep this match. Club matches only: league, continental.
	function keepMatchRecord (lm, h, a) {
		if (!league || !league.club || !lm || lm.intl || league.round !== lm.round) { return null; }
		const tot = possFrames[0] + possFrames[1];
		const pool = [ ...league.club.squad, ...league.club.bench ];
		const names = matchGoals.map(k => { const p = findPl(pool, k); return p ? p.name : ""; }).filter(Boolean);
		const scorers = [ ...new Set(names) ].map(n => { const c = names.filter(x => x === n).length; return c > 1 ? `${n} ${c}` : n; });
		const r = recordOf({ season: league.season, round: lm.round, label: lm.label, opp: TEAMS[lm.opp] ? TEAMS[lm.opp].name : "?", home: lm.home, score: [ h, a ],
			poss: tot ? 100 * possFrames[0] / tot : NaN, us: tot ? stats : null, them: tot ? oppStats : null, sim: simulated, scorers });
		if (!Array.isArray(league.club.mrec)) { league.club.mrec = []; }
		pushRecord(league.club.mrec, r);
		return r;
	}

	// A cup tie of yours, played off screen between matchdays (the cups: 18d, 18m): the score only.
	// t: { h, a, hg, ag, pens, win } as the cups keep it; label: the cup and the round.
	function keepCupRecord (t, label) {
		if (!league || !league.club || !t || (t.h !== 0 && t.a !== 0)) { return null; }
		const home = t.h === 0, us = home ? t.hg : t.ag, them = home ? t.ag : t.hg;
		const r = recordOf({ season: league.season, round: league.round, label, opp: TEAMS[home ? t.a : t.h].name, home, score: [ us, them ], sim: true });
		r.cup = 1;
		if (us === them && t.pens) { r.x = t.win === 0 ? "W" : "L"; }
		if (!Array.isArray(league.club.mrec)) { league.club.mrec = []; }
		pushRecord(league.club.mrec, r);
		return r;
	}

	// The Club tab's card.
	function renderMatchRecord () {
		const host = $("clubRecord");
		if (!host) { return; }
		host.replaceChildren();
		const list = mrecOf(league), s = recordSummary(list);
		const hd = el("div", "sq-head"); hd.append(el("h4", "", "Match record"), el("span", "lg-meta", list.length ? `Last ${list.length} match${list.length === 1 ? "" : "es"}` : ""));
		host.append(hd);
		if (!list.length) { host.append(el("p", "win-note mrec-empty", "No matches recorded yet. Your matches are recorded from now on.")); return; }
		const season = league.season, now = list.filter(r => r.s === season), ns = recordSummary(now.length ? now : list);
		const box = el("div", "mp-stats");
		const stat = (l, v) => { const d = el("div", "mp-stat"); d.append(el("span", "mp-stat-l", l), el("span", "mp-stat-v", v)); box.append(d); };
		stat(now.length ? `Season ${season}` : "Record", `${ns.w}W ${ns.d}D ${ns.l}L`);
		stat("Goals", `${ns.gf}–${ns.ga}`);
		if (ns.played) {
			stat("Possession", `${ns.poss}%`);
			if (ns.passAcc !== null) { stat("Pass accuracy", `${ns.passAcc}%`); }
			stat("Shots a game", `${ns.shotsFor} v ${ns.shotsAgainst}`);
			stat("Tackles won a game", `${ns.tacklesFor} v ${ns.tacklesAgainst}`);
		}
		host.append(box);
		host.append(el("p", "win-note mrec-help", ns.played ? `Averages from the ${ns.played} match${ns.played === 1 ? "" : "es"} you played to the end${now.length ? " this season" : ""}; "v" is your opponents.` : "Simulated matches only so far: play one to the end for averages."));
		for (const n of recordNotes(ns)) { host.append(el("p", "win-note mrec-note", n)); }
		const fw = el("div", "mrec-form"), fs = el("span", "form");
		for (const f of s.form) { fs.append(el("i", f, f)); }
		fw.append(el("span", "eyebrow", "Form"), fs);
		host.append(fw);
		const wrap = el("div", "lg-tablewrap"), tb = el("table", "lg-table mrec-table");
		const head = el("tr");
		for (const t of [ "Opponent", "Score", "Poss", "Shots", "Tackles" ]) { head.append(el("th", t === "Opponent" ? "club" : "", t)); }
		const thead = el("thead"); thead.append(head);
		const body = el("tbody");
		for (const r of list.slice(-10).reverse()) {
			const tr = el("tr", `mrec-${resOf(r)}`);
			const who = el("td", "club");
			who.append(el("span", "", `${r.o} (${r.h ? "H" : "A"})${r.cup ? ` · ${r.c}` : ""}`));
			who.title = `Season ${r.s} · ${r.c}${r.sc ? ` · Scorers: ${r.sc.join(", ")}` : ""}${r.sim ? " · Simulated" : ""}`;
			tr.append(who, el("td", "", `${resOf(r)} ${r.g[0]}–${r.g[1]}${r.x ? " (pens)" : ""}`),
				el("td", "", r.st ? `${r.p}%` : "–"), el("td", "", r.st ? `${r.st[0][0]}–${r.st[1][0]}` : "–"), el("td", "", r.st ? `${r.st[0][3]}–${r.st[1][3]}` : "–"));
			body.append(tr);
		}
		tb.append(thead, body); wrap.append(tb); host.append(wrap);
	}
