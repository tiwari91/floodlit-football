	/* ---------- substitutions ---------- */
	// Who can come on: squad players not starting in this format and the bench, less
	// anyone injured, banned, already on or already taken off.
	function subPool () {
		const c = matchSquad();
		const onNow = new Set(team(0).map(keyOf));
		let pool;
		if (c) {
			const start = new Set(slotsFor(fmtKey));
			pool = [ ...c.squad.filter((pl, i) => !start.has(i)), ...c.bench ];
		} else {
			genericBench = genericBench || (taken => BENCH_POS.map(pos => genPlayer(pos, youSquad ? cpuOvr(friendlyYouStr()) - 2 : 64, null, Math.random, undefined, taken)))(new Set());   // a friendly bench as good as theirs
			pool = genericBench;
		}
		return pool.filter(pl => !onNow.has(keyOf(pl)) && !wentOff.includes(keyOf(pl)) && !subQueue.some(q => q.on === pl) && !(pl.inj > 0) && !(pl.ban > 0));
	}

	/* The walk-off: play stops (the clock with it, as for the stretcher). The man going off walks to the
	   nearest point of the touchline while the crowd applauds him, louder for a good game; at the line the
	   new man takes over and jogs out to the spot, and the commentator says who's on. The figure is the
	   same player object, so the side is never a man short and nothing in the simulation changes. */
	let subWalks = [];
	const SUB_HAND = 18;   // frames at the line while one hands over to the other
	// (key: your man's keyOf, theirs his name)
	function subPerf (t, key) {
		const goals = (t === 0 ? matchGoals : matchGoalsOpp).filter(g => g === key).length, st = (t === 0 && tally && tally.byName && tally.byName[key]) || {};
		const cards = t === 0 ? matchCards.filter(c => (c.id || c.name) === key).reduce((a, c) => a + (c.kind === "y" ? 1 : 3), 0) : 0;
		return clamp(0.35 + 0.32 * goals + 0.04 * Math.min(8, st.tackle || 0) + 0.04 * Math.min(4, st.air || 0) - 0.2 * cards, 0.1, 1);
	}
	// The swap at the line: the man coming off and the one coming on slap hands, unless he was taken off early (before
	// the hour) or is low (morale under 45): then he walks straight past. (Drawing only: see subSwap3D, 45a.)
	const SWAP_EARLY = 60, SWAP_LOW = 45;
	const swapFive = (min, morale) => min >= SWAP_EARLY && morale >= SWAP_LOW;
	// His morale and temper, for the drawing (and, for yours, the dressing room): yours from the squad, theirs an
	// even 70 (the computer's men have no morale) and a temper from his name, as anyone's is.
	function offMind (t, key, name) {
		const sq = t === 0 && typeof matchSquad === "function" ? matchSquad() : null, pl = sq ? findPl([ ...sq.squad, ...sq.bench ], key) : null;
		return { pl, morale: pl && Number.isFinite(pl.morale) ? pl.morale : 70, temper: temperOf(pl || { name }) };
	}
	// How he takes it: happy when he played well (subPerf 0.6 or more) or it is a late change (from the 75th minute);
	// otherwise unhappy if it is early (before the hour), he is low, or he is a hot-head (temper 75 or more, 18e).
	// A happy man shakes the manager's hand and sits on the bench with his jacket on; an unhappy one shakes his head,
	// kicks a water bottle and sits apart (45a). For yours, an unhappy early change also costs a little morale (makeSub).
	const OFF_LATE = 75;
	function offMood (min, perf, morale, temper) {
		if (perf >= 0.6 || min >= OFF_LATE) { return "happy"; }
		return min < SWAP_EARLY || morale < SWAP_LOW || temper >= 75 ? "unhappy" : "happy";
	}
	// Your man taken off early and not happy about it: a little morale lost, sized as the crowd's boos are (37c:
	// more for the young and the low, less for the old and the captain). Not under autopilot: it was not your call.
	function offMoraleHit (key, outName, perf) {
		if (autoPilot || bulkSim) { return 0; }
		const { pl, morale, temper } = offMind(0, key, outName), min = minuteNow();
		if (!pl || min >= SWAP_EARLY || offMood(min, perf, morale, temper) !== "unhappy") { return 0; }
		const capt = !!(league && league.club && league.club.capt && league.club.capt === key), k = feelMoraleHit(pl, capt);
		pl.morale = clamp(pl.morale - k, 5, 100);
		return k;
	}
	// offSeed: the hidden key (04a) of the man going off; the new man's is on p already.
	function startSubWalk (p, offName, onName, offKey = offName, offNum = p.num, offSeed) {
		if (bulkSim || mode === "tutorial" || shoot || !players.includes(p)) { return false; }
		if (freeze > 0 && freezeKind !== "sub") { return false; }   // another stoppage is on: the change is made in place
		// Off to his own bench, on the near touchline by the dugout, where the new man is waiting to come on.
		const bx = typeof benchSimX === "function" ? benchSimX(p.team) : p.x, edge = { x: clamp(bx + subWalks.length * 18, 30, FW - 30), y: FH + 12 };
		const perf = subPerf(p.team, offKey);
		const far = Math.hypot(edge.x - p.x, edge.y - p.y);
		// A walk off (about 0.7 of a jog) and a jog back on, each a few seconds at most.
		const a = Math.round(Math.max(clamp(far / (BASE_SPD * 0.8), 45, 330), far / 3.2)), c = Math.round(Math.max(clamp(far / (BASE_SPD * 1.15), 40, 240), far / 3.2));   // (the bench can be across the pitch: a brisk walk, never a dash)
		subWalks.push({ p, off: offName, on: onName, offSeed, onSeed: p.seedName, key: offKey, num: offNum, at: { x: p.x, y: p.y }, edge, n: 0, perf, far, a, c, end: a + SUB_HAND + c });
		p.name = offName; p.seedName = offSeed;   // he walks off under his own name; the new man's comes on at the line
		freeze = 1; freezeKind = "sub"; charging = false;
		if (!feelSubOff(p, offKey) && typeof applause === "function") { applause(perf, p.team); }   // a bad game: boos and ironic cheers instead (37c)
		if (typeof crowdOvation === "function") { crowdOvation(p, offKey); }   // a hero: on top, a standing ovation (37d)
		return true;
	}
	function stepSubWalk () {
		const go = (q, x, y, spd) => {
			const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy);
			if (d <= spd) { q.x = x; q.y = y; q.vx = q.vy = 0; return; }
			q.vx = dx / d * spd; q.vy = dy / d * spd; q.x += q.vx; q.y += q.vy;
			q.dir = turnToward(q.dir, Math.atan2(dy, dx), 0.25);
		};
		for (const w of subWalks) {
			const p = w.p, { a, c, far } = w;
			w.n++;
			if (!players.includes(p)) { w.n = w.end; continue; }
			if (w.n <= a) { go(p, w.edge.x, w.edge.y, Math.max(BASE_SPD * 0.4, far / a)); }
			else if (w.n <= a + SUB_HAND) {
				p.vx = p.vy = 0;
				if (w.n === a + 1) {
					if (typeof subSwap3D === "function") { subSwap3D(w); }   // the man going off, drawn on from here (45a)
					p.name = w.on; p.seedName = w.onSeed;
					const lt = $("lowerThird");
					if (lt && !lt.hidden) { lt.hidden = true; }   // the board and caption have had their moment
					if (typeof commentary === "function") { commentary("sub", { n: w.on, m: w.off }, p.team, true); }
				}
			} else { go(p, w.at.x, w.at.y, Math.max(BASE_SPD * 0.95, far / c)); }
		}
		for (const q of players) { if (!subWalks.some(w => w.p === q)) { q.vx *= 0.8; q.vy *= 0.8; } }
		const done = subWalks.filter(w => w.n >= w.end);
		for (const w of done) { if (players.includes(w.p)) { w.p.x = w.at.x; w.p.y = w.at.y; w.p.vx = w.p.vy = 0; w.p.name = w.on; w.p.seedName = w.onSeed; } }
		subWalks = subWalks.filter(w => w.n < w.end);
		if (!subWalks.length) { freeze = 0; }
	}
	// The ball is out of play: a restart is waiting (throw-in, goal kick, corner, free kick, penalty, kick-off)
	// or play is stopped. Changes are made only then, as in a real match: the board goes up at the next stoppage.
	const ballDead = () => !!(deadBall || setPiece || restartWalk || freeze > 0 || goalTimer > 0);
	let subQueue = [];
	// A change by one side makes the other look at its bench: at the next stoppage (the ball in play in between) that
	// side's next window comes forward a little and a man a little less tired will do (benchCall). The computer
	// answers yours; under autopilot yours answers the computer's, so the bench calls stay the same both ways.
	let subNudge = [ null, null ];
	function nudgeBench (t) {
		subNudge[t] = { at: frame, live: false };
		if (t === 1 && typeof rivalTalk3 === "function") { rivalTalk3(1); }   // their manager has a word with his assistant (45a)
	}
	let subWinAt = [];   // the frame each side last used one of its windows   // your changes asked for while the ball was in play: made at the next stoppage
	const subsFree = () => subsLeft - subQueue.length;
	function askSub (off, on) {
		if (!off || !on || subsFree() <= 0 || subQueue.some(s => s.off === off || s.on === on)) { return; }
		if ((state !== "play" && state !== "paused") || ballDead()) { makeSub(off, on); return; }
		subQueue.push({ off, on });
		toast(`Change ready: ${on.name} on for ${off.name || "your man"} at the next stoppage`, "#f2b52e");
		updateSubsBtn();
	}
	function flushSubs () {
		const q = subQueue;
		subQueue = [];
		for (const s of q) { if (players.includes(s.off) && subPool().includes(s.on)) { makeSub(s.off, s.on); } }
		if (q.length) { updateSubsBtn(); }
	}
	function makeSub (p, pl, quiet = false, extra = false) {   // extra: a concussion substitute, not one of the five (10-injuries)
		if ((subsLeft <= 0 && !extra) || !players.includes(p) || p.team !== 0) { return; }
		const outKey = keyOf(p);
		wentOff.push(outKey);
		cameOn.push(keyOf(pl));
		subLog.push([ p.idx, keyOf(pl) ]);
		const out = p.name, outSeed = p.seedName, hurt = p.injured, outNum = p.num;
		logEvent(0, "sub", `${pl.name} on for ${out}`);
		if (!quiet && typeof fansAtSub === "function") { fansAtSub(out, outKey); }
		if (!quiet && typeof crowdAtSub === "function") { crowdAtSub(out, outKey, pl, hurt); }   // your fans on your change (37d)
		if (!quiet && !hurt && !extra && offMoraleHit(outKey, out, subPerf(0, outKey)) > 0) { toast(`${out} isn't happy to come off so early`, "#f2b52e"); }
		p.name = pl.name; p.seedName = pl.seedName; p.pid = pl.id || null;
		// His own shirt, not the one of the man going off: the number he has (an edit, or from his old club) if nobody
		// on the pitch wears it, else the first free one from 12, as a substitute's numbers run.
		{ const worn = new Set(players.filter(q => q.team === 0 && q !== p).map(q => q.num)); let n = Number.isInteger(pl.shirt) && !worn.has(pl.shirt) ? pl.shirt : 12; while (worn.has(n)) { n++; } p.num = n; }
		p.attr = effective(pl, p.role);
		p.injured = false; p.yellow = 0; p.sqi = null;
		p.sta = clamp(fitOf(pl) / 100, 0.5, 1); p.nudged = false; p.endure = endureOf(pl);
		if (typeof ensureTraitP === "function") { ensureTraitP(p, pl); }
		if (!extra) { subsLeft--; if (!quiet) { nudgeBench(1); } }
		if (!quiet) {
			burst(p.x, p.y, "Sub on");
			caption(extra ? "Concussion substitute" : "Substitution", "sub", pl.name, `On for ${out} · ${minuteNow()}'`, 0);
			subBoard(0, p);
			if (typeof subCalled === "function") { subCalled(0, { pos: pl.pos || p.role, diff: score[0] - score[1], min: minuteNow() }); }   // one warming up runs back to the manager for his instructions (45a)
			$("announce").textContent = `Substitution: ${pl.name} on for ${out}.`;
			if (!hurt) { startSubWalk(p, out, pl.name, outKey, outNum, outSeed); }
		}
		updateSubsBtn();
		saveLive();
	}

	// The computer's bench: three windows in the second half. Tired or limping men make way for a
	// fresh man in the same position. Your side gets the same
	// bench calls while the computer plays it for you (autopilot), so neither side has fresher legs.
	function cpuSubCheck () {
		if (tut || shoot || mode === "tutorial" || state !== "play") { return; }
		if (!ballDead()) { for (const n of subNudge) { if (n) { n.live = true; } } return; }   // play has gone on since the other side's change
		flushSubs();
		benchCall(1);
		if (autoPilot) { benchCall(0); }
	}
	function benchCall (t) {
		const left = t === 1 ? cpuSubs : subsLeft;
		if (left <= 0) { return; }
		const f = 1 - timeLeft / Math.max(1, matchLen), wins = [ 0.58, 0.7, 0.8 ], w = subWin[t];
		const nudge = subNudge[t] && subNudge[t].live ? subNudge[t] : null;
		if (nudge) { subNudge[t] = null; }   // one look, at this stoppage
		const soon = nudge && f >= 0.5 ? 0.12 : 0;   // answering the other side's change: the window comes forward (second half only)
		if (w >= wins.length || f < wins[w] - soon) { return; }
		if (frame - (subWinAt[t] ?? -1e9) < 600) { return; }   // one window a stoppage: the next waits a while
		const lim = [ 0.74, 0.68, 0.64 ][w] + (soon ? 0.06 : 0);
		const cands = outfield(t).filter(p => ball.owner !== p && !(setPiece && setPiece.taker === p) && !(deadBall && deadBall.taker === p) && !(restartWalk && restartWalk.p === p) && (p.injured || staOf(p) < lim)).sort((a, b) => (b.injured ? 1 : 0) - (a.injured ? 1 : 0) || staOf(a) - staOf(b));
		if (f < wins[w] && !cands.length) { return; }   // brought forward but nobody needs it: the window keeps
		subWin[t] = w + 1;
		subWinAt[t] = frame;
		// Like for like: a tired defender makes way for a defender (an extra forward for a side behind only propped up the weaker side).
		for (const p of cands.slice(0, Math.min(left, w + 1 === 3 ? 1 : 2))) {
			if (t === 1) { cpuSub(p, p.role, p.injured ? "injured" : "tired"); continue; }
			const pool = subPool(), pl = pool.filter(q => q.pos === p.role)[0] || pool.filter(q => q.pos !== "gk")[0];
			if (pl) { makeSub(p, pl); }
		}
	}
	function cpuSub (p, kind, why, extra = false) {
		const was = p.name, wasSeed = p.seedName, np = genPlayer(kind, cpuOvr(clamp(Math.round(oppStrength), 1, 5)) - 2, null, Math.random, undefined, oppSurnames());
		p.name = np.name; p.seedName = np.seedName; p.pid = np.id; p.attr = ratingsOf(np);
		p.sta = 1; p.injured = false; p.yellow = 0; p.nudged = false;
		if (typeof ensureTraitP === "function") { ensureTraitP(p, np); }
		if (!extra) { cpuSubs--; nudgeBench(0); }
		logEvent(1, "sub", `${np.name} on for ${was || "a tired man"}`);
		caption("Substitution", "sub", np.name, `${opp.short} · off: ${was || "?"} (${why})`, 1);
		subBoard(1, p);
		if (typeof subCalled === "function") { subCalled(1, { pos: kind, diff: score[1] - score[0], min: minuteNow() }); }
		if (why !== "injured" && why !== "concussion" && was) { startSubWalk(p, was, np.name, was, p.num, wasSeed); }
	}
	// When one of yours is running on empty (or limping), say so once and point at the pause card.
	function tiredNudge () {
		if (tut || shoot || mode === "tutorial" || subsLeft <= 0 || state !== "play" || autoPilot) { return; }
		for (const q of players) {
			if (q.role !== "gk" && !q.injured && staOf(q) < 0.4 && Math.random() < 0.0012) { noteInjury(q, rollInjury(false)); burst(q.x, q.y, "Pulled up"); if (q.team === 0) { toast(`${q.name || `No. ${q.num}`} has pulled up: sub him from Pause`, "#de4f5a"); } updateSubsBtn(); }
		}
		const p = team(0).find(q => q.role !== "gk" && !q.nudged && staOf(q) < TIRED_STA - 0.05);
		if (p) { p.nudged = true; toast(`${p.name || `No. ${p.num}`} is tiring: sub from Pause`, "#f2b52e"); updateSubsBtn(); }
	}

	function updateSubsBtn () {
		const b = $("subsBtn");
		if (!b) { return; }
		b.hidden = mode === "tutorial";
		b.textContent = `Subs (${subsFree()})`;
		b.classList.toggle("alert", subsFree() > 0 && players.some(p => p.team === 0 && (p.injured || (p.role !== "gk" && staOf(p) < TIRED_STA))));
	}

	const ovCard = () => (ovTitle.closest ? ovTitle.closest(".card") : null);
	function openSubs () {
		if (tut || mode === "tutorial") { return; }
		if (state === "play") { pause(); }
		if (state !== "paused" && state !== "half") { return; }
		subPick = {};
		ovCard()?.classList.toggle("wide", true);
		$("subPanel").hidden = false;
		$("ovSubs").hidden = true;
		renderSubs();
	}

	function closeSubs () {
		$("subPanel").hidden = true;
		ovCard()?.classList.toggle("wide", false);
		$("ovSubs").hidden = false;
		ovButton.focus?.();
	}

	function renderSubs () {
		const box = $("subPanel");
		box.replaceChildren();
		box.append(el("h3", "", `Substitutions · ${subsFree()} of ${SUBS_MAX} left`));
		const cols = el("div", "subcols"), offCol = el("div", "subcol"), onCol = el("div", "subcol");
		offCol.append(el("h4", "", "Take off"));
		const mine = team(0).slice().sort((a, b) => ({ gk: 0, def: 1, mid: 2, fwd: 3 }[a.role] - { gk: 0, def: 1, mid: 2, fwd: 3 }[b.role]));
		for (const p of mine) {
			const b = el("button");
			b.type = "button";
			b.setAttribute("aria-pressed", String(subPick.off === p));
			const tired = p.role !== "gk" && staOf(p) < TIRED_STA;
			const left = el("span", p.injured ? "hurt" : tired ? "tired" : "", `${p.injured ? "✚ " : tired ? "▽ " : ""}${p.name || "Player"}`);
			b.append(left, el("small", "", `${POS_LABEL[p.role] || ""}${p.trait ? ` · ${traitName(p.trait)}` : ""} · ${Math.round(staOf(p) * 100)}% legs${p.yellow ? " · booked" : ""}${p.injured ? " · injured" : tired ? " · tired" : ""}`));
			subInfo(b, p);   // legs bar, rating so far, card (45d)
			b.addEventListener("click", () => { subPick.off = subPick.off === p ? null : p; renderSubs(); });
			offCol.append(b);
		}
		onCol.append(el("h4", "", "Bring on"));
		const pool = subPool();
		for (const pl of pool) {
			const b = el("button");
			b.type = "button";
			b.setAttribute("aria-pressed", String(subPick.on === pl));
			b.append(el("span", "", pl.name), el("small", "", `${POS_LABEL[pl.pos]} · ${ovrNow(pl)}${traitOf(pl) ? ` · ${traitName(traitOf(pl))}` : ""} · ${fitOf(pl)}%`));
			b.addEventListener("click", () => { subPick.on = subPick.on === pl ? null : pl; renderSubs(); });
			onCol.append(b);
		}
		if (!pool.length) { onCol.append(el("p", "sub-note", "Nobody left to bring on.")); }
		cols.append(offCol, onCol);
		box.append(cols);
		const waiting = subQueue.map(q => `${q.on.name} on for ${q.off.name || "your man"}`).join(", ");
		const note = waiting && !(subPick.off && subPick.on) ? `Waiting for the next stoppage: ${waiting}.`
			: subsFree() <= 0 ? "No changes left this match."
			: subPick.off && subPick.on ? `${subPick.on.name} on for ${subPick.off.name}.`
			: "Pick a player to take off and one to bring on.";
		box.append(el("p", "sub-note", note));
		const acts = el("div", "sub-actions"), go = el("button", "primary", "Make the change"), done = el("button", "", "Done");
		go.type = done.type = "button";
		go.disabled = !(subPick.off && subPick.on && subsFree() > 0);
		go.addEventListener("click", () => { askSub(subPick.off, subPick.on); subPick = {}; renderSubs(); });
		done.addEventListener("click", closeSubs);
		acts.append(go, done);
		box.append(acts);
	}

	// sub: a smaller second line under the note that says why (kept on screen a little longer to be read).
	let noteTok = 0;
	function showFoulNote (text, forTeam, sub) {
		banner.textContent = text;
		if (sub) { const sm = document.createElement("small"); sm.className = "banner-sub"; sm.textContent = sub; banner.appendChild(sm); }
		banner.className = "banner note " + (forTeam === 0 ? "home" : "away");
		banner.hidden = false;
		const tok = ++noteTok;
		setTimeout(() => { if (tok === noteTok) { banner.hidden = true; } }, sub ? 3200 : 2200);
	}

	// 9.15 m, to scale: about 148 px on the full-size pitch, less on the small ones.
	const fkDist = () => FW * 0.087;
	function awardFreeKick (t, vic, opt = {}) {
		const taker = opt.taker || (vic.injured ? outfield(t).filter(q => q !== vic).reduce((a, b) => (dist(a, vic) < dist(b, vic) ? a : b)) : vic);
		const spot = opt.spot || { x: clamp(vic.x, 20, FW - 20), y: clamp(vic.y, 20, FH - 20) };
		taker.x = spot.x; taker.y = spot.y;
		taker.dir = Math.atan2(FH / 2 - spot.y, attackX(t) - spot.x);
		const R = fkDist();
		// In range of goal, the defenders build a wall 9.15 m out, on the line to goal.
		const gx = attackX(t), gd = Math.hypot(gx - spot.x, FH / 2 - spot.y);
		let wall = null;
		if (gd < FW * 0.36 && gd > R + 20) {
			const ux = (gx - spot.x) / gd, uy = (FH / 2 - spot.y) / gd, n = N === 11 ? 4 : 2;
			const men = outfield(1 - t).sort((a, b) => dist(a, spot) - dist(b, spot)).slice(0, n);
			wall = men.map((q, i) => {
				const off = (i - (n - 1) / 2) * 17;
				return { p: q, x: clamp(spot.x + ux * R - uy * off, 12, FW - 12), y: clamp(spot.y + uy * R + ux * off, 12, FH - 12) };
			});
			for (const w of wall) { w.p.x = w.x; w.p.y = w.y; w.p.vx = w.p.vy = 0; w.p.dir = Math.atan2(-uy, -ux); }
		}
		// In range, a teammate stands beside the ball for the lay-off (S): square, for a shot.
		let layoff = null;
		if (wall) {
			const ux = (gx - spot.x) / gd, uy = (FH / 2 - spot.y) / gd, side = spot.y < FH / 2 ? 1 : -1;
			const mate = outfield(t).filter(q => q !== taker && !(wall.some(w => w.p === q))).sort((a, b) => dist(a, spot) - dist(b, spot))[0];
			if (mate) {
				layoff = { p: mate, x: clamp(spot.x - uy * side * 46 - ux * 8, 14, FW - 14), y: clamp(spot.y + ux * side * 46 - uy * 8, 14, FH - 14) };
				mate.x = layoff.x; mate.y = layoff.y; mate.vx = mate.vy = 0; mate.dir = Math.atan2(FH / 2 - mate.y, gx - mate.x);
			}
		}
		for (const q of players) {
			if (q.team === t || (wall && wall.some(w => w.p === q))) { continue; }
			const d = dist(q, taker);
			if (d < R) { q.x = clamp(taker.x + (q.x - taker.x) / (d || 1) * R, 12, FW - 12); q.y = clamp(taker.y + (q.y - taker.y) / (d || 1) * R, 12, FH - 12); }
		}
		setPieceStart(taker, 55);
		setPiece = { kind: "free", team: t, taker, wall, spot: { ...spot }, indirect: !!opt.indirect, layoff };
		deadBall = { kind: "free", taker, indirect: !!opt.indirect };
		tally.fks[t]++;
		if (!opt.quiet) { restartBanner(opt.indirect ? "Indirect free kick" : "Free kick", t); }
		if (typeof refSignal === "function") { refSignal(opt.indirect ? "ifk" : "fk", { n: 70, x: attackX(t), y: spot.y }); }   // the whistle and the point (42b)
	}

	function awardPenalty (t, vic) {
		const gx = attackX(t), inward = gx === FW ? -1 : 1;
		// The best finisher on the pitch takes it.
		const taker = outfield(t).filter(q => !q.injured || (q === vic && !(q.injInfo && q.injInfo.serious))).reduce((a, b) => (A(a, "sho") >= A(b, "sho") ? a : b));
		taker.x = gx + inward * FMT.spot; taker.y = FH / 2;
		taker.dir = inward === -1 ? 0 : Math.PI;
		const gk = team(1 - t).find(q => q.role === "gk");
		if (gk) { gk.x = gx + inward * 8; gk.y = FH / 2; gk.vx = gk.vy = 0; }
		// Everyone else outside the area and behind the ball.
		const edge = FMT.box + 70;
		for (const q of players) {
			if (q === taker || q === gk) { continue; }
			if (Math.abs(q.x - gx) < edge) { q.x = gx + inward * (edge + 10 + Math.random() * 40); }
		}
		setPieceStart(taker, 70);
		setPiece = { kind: "pen", team: t, taker };
		deadBall = { kind: "pen", taker };
		tally.pens[t]++;
		restartBanner("Penalty", t);
		if (typeof refSignal === "function") { refSignal("pen", { n: 90, x: taker.x, y: taker.y }); }   // straight to the spot (42b)
		if (t === 1) { ooh(); }
	}

	// A free kick lifted over the wall: it has to clear heads at 9.15 m and dip under the bar.
	// Up or down picks the corner (the far post if you don't); better finishers get it right more often.
	function liftShot (p) {
		setPiece = null;
		const goalX = attackX(p.team), gx = goalX + (goalX === FW ? 20 : -20), sho = A(p, "sho");
		const lean = p.team === 0 && Math.abs(stickVec.y) > 0.2 ? Math.sign(stickVec.y) : ball.y < FH / 2 ? 1 : -1;
		const miss = Math.max(0, 72 - sho) * 0.8 + 30;
		const ty = FH / 2 + lean * FMT.goal * 0.27 + (Math.random() * 2 - 1) * miss * GH;
		const D = Math.hypot(goalX - ball.x, ty - ball.y);
		const vh = clamp(D / 30, 8.5, 15);
		const T = Math.log(Math.max(0.05, 1 - D * (1 - AIR_DRAG) / vh)) / Math.log(AIR_DRAG);
		// Height as it reaches the goal: under the bar (55) most of the time, over it now and then.
		const zGoal = clamp(38 + gauss() * (13 + Math.max(0, 70 - sho) * 0.3), 6, 90);
		kick(p, gx, ty, vh); p.kickLoft = true;
		ball.shot = true;
		// Topspin makes it dip: it rises steeply over the wall and drops faster than gravity alone.
		const dip = GRAV * (0.3 + clamp((sho - 55) / 100, 0, 0.35));
		ball.dipG = dip;
		ball.vz = (zGoal + 0.5 * (GRAV + dip) * T * T) / T;
		// And it curls: out past the end of the wall on the side of the corner it's aimed at, then back in.
		{
			const sp = Math.hypot(ball.vx, ball.vy) || 1, nx = -ball.vy / sp, ny = ball.vx / sp;
			const side = Math.sign((gx - goalX) * nx + (ty - FH / 2) * ny) || (Math.random() < 0.5 ? 1 : -1);
			setCurl(Math.max(4, Math.round(T)), side * clamp(D * 0.07, 12, 42) * (0.75 + sho / 260));
		}
		tally.shots[p.team]++;
		ball.lift = true;   // slower than a driven shot: the keeper has longer to get across
		// On target, the keeper gets across more often than not; into the corner, less so.
		const gk = team(1 - p.team).find(q => q.role === "gk"), off = Math.abs(ty - FH / 2) / (FMT.goal / 2);
		if (gk && off < 1 && zGoal < 56) { ball.pen = { gk, saved: Math.random() < clamp(0.84 - off * 0.28 - (sho - 65) * 0.006, 0.45, 0.9) }; }
		if (p.team === 0) { stats.shots++; burst(p.x, p.y, "Over the wall"); } else { oppStats.shots++; ooh(); }
	}
	function gauss () { let u = 0, v = 0; while (!u) { u = Math.random(); } while (!v) { v = Math.random(); } return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

	// Taking a penalty: side-foot or blast it where you are leaning.
	function takePenalty (p) {
		setPiece = null;
		// You pick a side with up/down (or by where you're facing); no preference picks one for you.
		const pick = () => (Math.random() < 0.2 ? 0 : Math.random() < 0.5 ? -1 : 1);
		const lean = p.team === 0 ? (Math.abs(stickVec.y) > 0.2 ? Math.sign(stickVec.y) : Math.sin(p.dir) > 0.1 ? 1 : Math.sin(p.dir) < -0.1 ? -1 : pick()) : pick();
		// Now and then one is dragged wide of the post or blazed over (less often by a good finisher).
		const miss = Math.random() < clamp(0.08 - (A(p, "sho") - 65) * 0.002, 0.03, 0.12);
		const aim = miss && lean ? FH / 2 + lean * (FMT.goal / 2 + (8 + Math.random() * 18) * GH) : FH / 2 + lean * FMT.goal * (0.3 + Math.random() * 0.12) + (Math.random() * 2 - 1) * 8;
		shootAt(p, 0.8 + Math.random() * 0.2, aim);
		if (miss && !lean) { ball.vz = 6.5 + Math.random() * 2; }
		// The keeper guesses: right way and it's usually saved, wrong way and it's in; down the middle beats a dive.
		const gk = team(1 - p.team).find(q => q.role === "gk");
		if (gk) {
			let guess = Math.random() < 0.3 ? 0 : Math.random() < 0.5 ? -1 : 1;
			// Their penalty: you choose which way your keeper goes with up or down (held as it's struck).
			if (p.team === 1 && !autoPilot) { const inp = humanInput(); if (Math.abs(inp.y) > 0.3) { guess = Math.sign(inp.y); } }
			const saved = !miss && guess === lean ? Math.random() < (lean === 0 ? 0.75 : 0.55) : false;
			ball.pen = { gk, saved };
			if (guess !== 0) { gk.dive = DIVE_T; gk.diveSide = guess * Math.cos(gk.dir) > 0 ? -1 : 1; gk.diveCd = 70; gk.diveHit = 0; gk.diveL = -gk.diveSide * 40; gk.diveH = 8; gk.diveX = gk.x + Math.cos(gk.dir) * 4; gk.diveY = gk.y + guess * 40; gk.diveK = 1; }
		}
		if (p.team === 0) { burst(p.x, p.y, "Penalty"); } else { ooh(); }   // shootAt has counted the shot
	}

	function awardThrow (t, spotX, top) {
		if (shoot) { shootEnd("Out of play"); return; }
		const spot = { x: clamp(spotX, 20, FW - 20), y: top ? 12 : FH - 12 };
		const taker = outfield(t).reduce((a, b) => (dist(a, spot) < dist(b, spot) ? a : b));
		// Opponents give the thrower room.
		const movers = [];
		for (const q of players) {
			if (q.team === t) { continue; }
			const d = dist(q, spot);
			if (d < 60) { movers.push({ q, x: clamp(spot.x + (q.x - spot.x) / (d || 1) * 60, 12, FW - 12), y: clamp(spot.y + (q.y - spot.y) / (d || 1) * 60, 12, FH - 12) }); }
		}
		setPieceStart(taker, 40);
		setPiece = { kind: "throw", team: t, taker };
		deadBall = { kind: "throw", taker };
		walkToSpot(taker, spot, movers, top ? Math.PI / 2 : -Math.PI / 2, 40);   // facing infield
		restartBanner("Throw-in", t);
	}

	// A throw: short to feet, or long, from the touchline. It's a lob, so it can't be too long.
	function throwIn (p, target, long) {
		const reach = (long ? 330 : 190) * Math.sqrt(S);
		let tx = target ? target.x + target.vx * 8 : p.x, ty = target ? target.y + target.vy * 8 : FH / 2;
		const d = Math.hypot(tx - p.x, ty - p.y);
		if (d > reach) { tx = p.x + (tx - p.x) / d * reach; ty = p.y + (ty - p.y) / d * reach; }
		loftTo(p, tx, ty);
		p.throwA = THROW_T;
		setPiece = null;
	}

	// A keeper plays it out: rolled or thrown to a free man near him, or kicked long (30a, gkPlan).
	function gkDistribute (p) {
		const pl = p.gkPlan && frame - p.gkPlan.at < 600 ? p.gkPlan : gkPlan(p, false);
		p.holdFor = 0; p.gkPlan = null;
		if (setPiece && setPiece.taker === p) { setPiece = null; }
		gkRelease(p, pl);
	}

	// The man a free kick's S (or W) goes to when p stands over it with a team-mate set beside him to lay it off:
	// that team-mate, and the pass ring shows him (45d passHint). null: no lay-off man, the usual pass.
	function fkLayoff (p) {
		const sp = setPiece;
		return sp && sp.kind === "free" && sp.taker === p && sp.layoff && players.includes(sp.layoff.p) ? sp.layoff.p : null;
	}
	// Taking whatever set piece you are standing over.
	function takeSetPiece (p, long, via) {
		if (setPiece.kind === "pen") { takePenalty(p); return; }
		if (setPiece.kind === "free") {
			// A free kick is open play from a dead ball: S plays it short, Q goes long, D shoots.
			const lay = fkLayoff(p);
			setPiece = null;
			if (long) { humanLong(); return; }
			const m = lay || passTarget(p);
			if (m) { startPass(p, m, false); } else { kick(p, attackX(p.team), FH / 2, 12); }
			return;
		}
		if (setPiece.kind === "goalkick") {
			// A goal kick: long upfield, or short to the teammate in the ring.
			setPiece = null;
			if (long) { const m = strikerTarget(p); if (m) { const [ lx, ly ] = leadPoint(p, m); loftTo(p, lx, ly); handOff(m, 170); return; } gkDistribute(p); return; }
			const m = passTarget(p);
			if (m) { startPass(p, m, false); } else { gkDistribute(p); }
			return;
		}
		// Corners: S whips an in-swinger at the near post, Q floats an out-swinger to the far post,
		// W drops one on the penalty spot.
		if (setPiece.kind === "corner") { cornerCross(p, null, long ? "far" : via === "through" ? "spot" : "near", long ? "out" : "in"); return; }
		const m = passTarget(p);
		throwIn(p, m, long);
		if (m) { handOff(m, 160); }
	}

	// The zones a corner is aimed at, for the goal at gx (inward points into the pitch, sy is the
	// side the corner is taken from: -1 the top touchline, 1 the bottom).
	function cornerSpots (gx, inward, sy) {
		const b = FMT.box, g = FMT.goal / 2;
		return {
			near: [ gx + inward * b * 0.27, FH / 2 + sy * (g - 8) ],
			far: [ gx + inward * b * 0.33, FH / 2 - sy * (g + 6) ],
			spot: [ gx + inward * FMT.spot, FH / 2 + sy * 8 ],
			six: [ gx + inward * b * 0.42, FH / 2 - sy * 10 ]
		};
	}
	// Taking a corner: a lofted cross into the box. kind: "near" (whipped at the near post), "far"
	// (floated to the back post) or "spot" (the penalty spot); swing: "in" bends towards goal,
	// "out" away from it. Worse passers miss their zone by more.
	function cornerCross (p, target, kind, swing) {
		const leftEnd = p.x < FW / 2, inward = leftEnd ? 1 : -1, gx = leftEnd ? 0 : FW, sy = p.y < FH / 2 ? -1 : 1;
		const Z = cornerSpots(gx, inward, sy);
		kind = Z[kind] ? kind : "spot";
		let [ tx, ty ] = Z[kind];
		const acc = (8 + Math.max(0, 78 - A(p, "pas")) * 0.7) * GH;
		tx += (Math.random() * 2 - 1) * acc; ty += (Math.random() * 2 - 1) * acc;
		swing = swing === "in" || swing === "out" ? swing : Math.random() < 0.6 ? "in" : "out";
		// The bow: an in-swinger bends out over the pitch and curls back towards goal, an out-swinger the other way.
		const dx = tx - ball.x, dy = ty - ball.y, L = Math.hypot(dx, dy) || 1, leftIsPitch = Math.sign(-dy / L) === inward ? 1 : -1;
		// An out-swinger bows towards the goal line: never so far that it goes out of play in the air.
		const room = Math.max(0, inward * ((ball.x + tx) / 2 - gx) - 14);
		const bow = swing === "in" ? leftIsPitch * (kind === "near" ? 22 : 30) * GH : -leftIsPitch * Math.min((kind === "near" ? 16 : 26) * GH, room);
		loftTo(p, tx, ty, bow, kind === "near" ? 0.7 : kind === "far" ? 0.8 : 0.85);
		ball.swing = swing;
		setPiece = null;
		cornerAt[p.team] = frame;
		if (cornerPlan) { cornerPlan.delivered = true; cornerPlan.at = frame; cornerPlan.kind = kind; }
		if (p.team === 0) { burst(Z[kind][0], Z[kind][1], `${swing === "in" ? "In-swinger" : "Out-swinger"}, ${kind === "near" ? "near post" : kind === "far" ? "far post" : "the spot"}`, 24, 1.35); }   // (over where it is going: over the taker it covered his name. Brief and high: the box is full of heads)
		// Control goes to the runner who is attacking that zone.
		if (p.team === 0 && cornerPlan) {
			const runners = [ ...cornerPlan.role ].filter(([ q, r ]) => r.kind === "run").map(([ q ]) => q);
			const m = runners.sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty))[0];
			if (m) { handOff(m, 160); }
		}
	}
	// A short corner: rolled to the man by the flag, and the move goes on from there.
	function cornerShort (p, m) {
		passTo(p, m); aiHandOff(p, m, 100);
		setPiece = null; cornerPlan = null;
		cornerAt[p.team] = frame;
		tally.shortCorners = (tally.shortCorners || 0) + 1;
	}
	// A corner in progress: who runs where, who marks whom, until the ball is won or dies.
	let cornerPlan = null;
	function stepCornerPlan () {
		const cp = cornerPlan;
		if (!cp) { return; }
		const sinceKick = frame - cp.at;
		if (state !== "play" || (!cp.delivered && (!setPiece || setPiece.kind !== "corner")) ||
			(cp.delivered && (ball.owner || sinceKick > 200 || (ball.z <= 0 && ball.vz <= 0 && sinceKick > 20)))) { cornerPlan = null; return; }
		if (!cp.delivered) { return; }
		// Whoever can get to the drop first on each side attacks it.
		const land = { x: ball.landX, y: ball.landY };
		let ba = null, bd = null, da = Infinity, dd = Infinity;
		for (const [ q, r ] of cp.role) {
			if (!players.includes(q)) { continue; }
			const d = dist(q, land);
			if ((r.kind === "run" || r.kind === "edge") && d < da) { da = d; ba = q; }
			if ((r.kind === "mark" || r.kind === "zone") && d < dd) { dd = d; bd = q; }
		}
		cp.attacker = ba; cp.defender = bd;
	}
	function cornerTarget (p) {
		const cp = cornerPlan, r = cp && cp.role.get(p);
		if (!r) { return null; }
		const flying = cp.delivered && !ball.owner;
		if (flying && (cp.attacker === p || cp.defender === p)) { return [ ball.landX - (cp.defender === p ? cp.inward * 8 : 0), ball.landY ]; }
		const jit = a => Math.sin(frame * 0.045 + (r.ph || 0)) * a;   // the jostling: never quite still
		if (r.kind === "run") {
			if (!cp.delivered && !cp.running) { return [ r.start[0] + jit(5), r.start[1] + jit(7) ]; }
			// The run bends: out and round first (to lose the marker), then in to the zone.
			const [ sx, sy ] = r.start, [ ax, ay ] = r.aim, L = Math.hypot(ax - sx, ay - sy) || 1;
			if (Math.hypot(ax - p.x, ay - p.y) > 0.55 * L) {
				const c = 22 * GH * (r.curl || 1);
				return [ (sx + ax) / 2 - (ay - sy) / L * c, (sy + ay) / 2 + (ax - sx) / L * c ];
			}
			return r.aim;
		}
		if (r.kind === "mark") {
			const q = r.man, dx = cp.gx - q.x, dy = FH / 2 - q.y, d = Math.hypot(dx, dy) || 1;
			return [ q.x + dx / d * 15, q.y + dy / d * 15 ];
		}
		return r.spot;
	}

	// Two men racing for the same loose ball, side by side: they lean into each other. The stronger (his strength and
	// a bit of luck) knocks the other off his line for a moment; the one losing the race may grab his shirt instead,
	// which holds the other back and is sometimes given as a foul (commitFoul, 29). Each pair once in a while (duelCd).
	// p.barge / p.tug: frames left of the shoulder-in / the shirt pull, with p.duelWith the other man, drawn in 41.
	const BARGE_FOUL = 0.04, TUG_FOUL = 0.2;
	function raceDuel () {
		if (ball.owner || (ball.z || 0) > 20 || setPiece || shoot || tut) { return false; }
		for (const a of outfield(0)) {
			if (a.duelCd > 0 || isDown(a) || a.slideAI > 0) { continue; }
			for (const b of outfield(1)) {
				if (b.duelCd > 0 || isDown(b) || b.slideAI > 0) { continue; }
				const d = dist(a, b), da = dist(a, ball), db = dist(b, ball);
				if (d > 28 || da > 170 || db > 170 || da < 20 || db < 20) { continue; }
				const va = Math.hypot(a.vx, a.vy), vb = Math.hypot(b.vx, b.vy);
				if (va < 1.2 || vb < 1.2 || (a.vx * b.vx + a.vy * b.vy) / (va * vb) < 0.6) { continue; }   // running the same way
				const toA = (a.vx * (ball.x - a.x) + a.vy * (ball.y - a.y)) / (va * da), toB = (b.vx * (ball.x - b.x) + b.vy * (ball.y - b.y)) / (vb * db);
				if (toA < 0.6 || toB < 0.6) { continue; }   // both going for it
				a.duelCd = b.duelCd = 70;
				const [ ahead, behind ] = da < db ? [ a, b ] : [ b, a ], gap = Math.abs(da - db);
				// Losing the race by a stride or more: a tug of the shirt (never by the man you are steering).
				if (gap > 10 && !steered(behind) && Math.random() < 0.2 * (1 + 0.5 * edge(1 - behind.team)) * TACKLE_FX[tackling[behind.team]].foul) {
					behind.tug = 18; behind.duelWith = ahead; ahead.held = 18;
					tally.tugs = (tally.tugs || 0) + 1;
					if (Math.random() < TUG_FOUL * (inOwnBox(behind) ? 0.5 : 1)) { commitFoul(behind, ahead, false, { yellow: 0.12, hurt: 0 }); return true; }
					continue;
				}
				// Level: shoulder to shoulder. The stronger man nudges the other off his line.
				const sa = phyD(a) + (Math.random() - 0.5) * 0.9, sb = phyD(b) + (Math.random() - 0.5) * 0.9, [ w, l ] = sa >= sb ? [ a, b ] : [ b, a ];
				w.barge = l.barge = 24; w.duelWith = l; l.duelWith = w;
				const nx = (l.x - w.x) / (d || 1), ny = (l.y - w.y) / (d || 1), k = 0.6 + 0.4 * clamp(Math.abs(sa - sb), 0, 1);
				l.vx = l.vx * 0.8 + nx * k; l.vy = l.vy * 0.8 + ny * k;
				tally.barges = (tally.barges || 0) + 1;
				if (Math.random() < BARGE_FOUL * TACKLE_FX[tackling[w.team]].foul && !steered(w)) { commitFoul(w, l, false, { yellow: 0.05, hurt: 0 }); return true; }
			}
		}
		return false;
	}
	function contest () {
		if (state !== "play") { return; }
		if (raceDuel()) { return; }
		// In the tutorial the other side never takes the ball off you (their keeper still saves).
		if (tut && ball.owner && ball.owner.team === 0) { return; }
		const speed = Math.hypot(ball.vx, ball.vy);
		if (!ball.owner && ball.pen && ball.pen.saved && Math.abs(ball.x - ball.pen.gk.x) < 30) {
			// He guessed right: full stretch, and he holds it.
			const gk = ball.pen.gk;
			gk.y = ball.y; gk.x = ball.x;
			ball.pen = null;
			tally.saves[gk.team]++;
			ooh();
			crowdReact("save", gk.team);
			// Half the time he can only push it back out, and the rebound is anyone's (more so on a wet ball).
			if (Math.random() < 0.42 + 0.5 * (1 - cond.handling)) { spill(gk, "Parried"); return; }
			burst(gk.x, gk.y, "Saved");
			gainBall(gk);
			return;
		}
		if (!ball.owner) {
			if (aerial()) { return; }
			// A cross struck into the man closing the crosser down comes off him, up and usually behind for a corner.
			if (ball.cross && !ball.cross.hit && ball.z < 24 && frame - (ball.kickedAt || -99) < 8) {
				const q = players.find(m => m.team !== lastTouch && m.role !== "gk" && !isDown(m) && dist(m, ball) < 30);
				if (q) { ball.cross.hit = true; if (Math.random() < CROSS_BLOCK) { blockCross(q); return; } }
			}
			let taker = null, td = Infinity;
			for (const p of players) {
				if (p.kickCd > 0) { continue; }
				const d = dist(p, ball);
				const isGk = p.role === "gk" && rel(p.team, p.x) < 160 * GH;
				const aimed = receiver || ball.intended, isReceiver = p === aimed;
				// Cutting out a pass takes a defender really in the lane.
				const cutIn = aimed && p.team !== aimed.team && speed > 3.5 ? -3 : 0;
				const reach = isGk ? (shotAt(p) ? 36 : 27) * clamp(1 + (A(p, "def") - 79) * GK_K, 0.97, 1.03) * (p.team === 1 ? lv.gk : 1) : isReceiver ? 26 : 19 + cutIn + clamp((A(p, "def") - 68) * 0.4, -6, 8);   // a diving keeper stretches (a good one only so far: past that the ball would jump to his gloves)
				if (d > reach || d >= td) { continue; }
				// A ball just struck is past the man closing the kicker down before he can react:
				// pressing you forces a pass, it doesn't win it off your boot.
				if (!isGk && p.team !== lastTouch && speed < 11 && frame - (ball.kickedAt || -99) < 7) { continue; }
				// A shot off the grass (22a): the keeper can get a hand to anything under the bar, and a defender
				// in its way blocks it up to head height (he does not bring it down: see the block below).
				const body = ball.shot && !ball.lift && speed > 11;
				if (ball.z > (isGk ? (ball.shot && !ball.lift ? 57 : 45) : body && p.team !== lastTouch ? 34 : (isReceiver || ball.meetChest) && ball.vz < 0 && !ball.shot && ball.lastBy && ball.lastBy.team === p.team ? 34 : 16)) { continue; }   // over their head (the man it's meant for can chest a dropping ball down)
				// The intended receiver always controls a firm pass.
				if (speed > 11 && !isReceiver) {
					// Your keeper holds most of what he reaches; theirs is set by the opponent level.
					let save = keeperSave(p, ball.lastBy && ball.lastBy.team !== p.team ? ball.lastBy : null) * (1 - 0.35 * edge(1 - p.team)) * cond.handling;   // wet balls slip
					// One save attempt per shot: beaten once, the keeper stays beaten for that shot.
					if (isGk) {
						if (ball.lift) { save = Math.min(0.9, save * 1.9); }
						if (ball.headed) { save = Math.min(0.9, save * 1.5); }   // (1.35 before the runs into the box made more headers: 30a)
						if (body && ball.z > 30) { save *= 1 - SHOT_HIGH * clamp((ball.z - 30) / 25, 0, 1); }   // under the bar is the hardest to reach
						if (ball.pen && ball.pen.gk === p) { if (!ball.pen.saved) { continue; } }
						else if (ball.beaten === p) { continue; }
						// A keeper who has seen it all the way from distance is set for it: the shot he gets to from
						// thirty yards is rarely the one that beats him; a strike from close in is all reflexes.
						const seen = ball.pen ? 0 : clamp((frame - (ball.kickedAt ?? frame) - SEEN_0) / SEEN_T, 0, 1);
						if (!(ball.pen && ball.pen.gk === p) && Math.random() > 1 - Math.max(0, 1 - save * SAVE_K) * (1 - SEEN_K * seen)) { ball.beaten = p; continue; }
					}
					else {
						// Outfielders don't catch a hard ball; defenders may get in the way of it.
						// (a man set and square to it, in the line of the shot, gets more of himself in the way than one
						// running across it or turned away)
						const facing = Math.cos(Math.atan2(-ball.vy, -ball.vx) - (p.dir || 0)), set = Math.hypot(p.vx, p.vy) < 1.4 && facing > 0.5;
						if (p.team !== lastTouch && Math.random() < SHOT_BLOCK * defMul(p) * (set ? 1.35 : 1)) { blockShot(p); return; }
						continue;
					}
				}
				taker = p; td = d;
			}
			if (taker && taker.role === "gk") { saveMark(taker); }   // (27: the ball is shown on into his gloves)
			if (taker && taker.role === "gk" && speed > 11) {
				if (ball.shot && ball.lastBy && ball.lastBy.team !== taker.team) { tally.saves[taker.team]++; }
				ooh(); ev3d("save", taker.team); crowdReact("save", taker.team); benchReact("near", { team: taker.team });
				if (ball.lastBy && ball.lastBy.team !== taker.team) { moment("save", ball.lastBy, { keeper: taker, shooter: ball.lastBy }); }
				// Not every save sticks: a hard shot or a wet ball can be spilled back into play.
				if (Math.random() < 0.1 + (speed > 14 ? 0.06 : 0) + 0.7 * (1 - cond.handling)) { spill(taker, cond.wet ? "Spilled" : "Parried"); return; }
				// A real keeper turns a good share of the shots he gets to round the post or over the bar rather than
				// holding them: a firm one, one at full stretch, or one under the bar (they used to stick almost every time).
				if (ball.shot && Math.random() > 1 - TIP_BEHIND * (speed > 14 ? 1.3 : 1) * (Math.abs(ball.y - taker.y) > 14 || ball.z > 30 ? 1.4 : 0.7)) { spill(taker, "Tipped round", true); return; }   // (the top of the draw: the spill above takes the bottom)
			}
			// A man on the grass mid-slide does not stop a loose ball at his feet: it comes off his boot.
			if (taker && taker.role !== "gk" && (taker.slideAI > 0 || taker.lunge > 0)) { knockOn(taker, ball.vx, ball.vy); return; }
			// A man stretching to cut out the other side's pass does not always kill it: a firm one comes off his leg
			// and runs loose at an angle, out of play now and then (every cut-out used to stick to his boot).
			if (taker && taker.role !== "gk" && taker.team !== lastTouch && taker !== (receiver || ball.intended) && ball.z < 16 && speed > 3 && !steered(taker) && Math.random() < CUT_OFF_LEG * clamp((speed - 3) / 5, 0.3, 1)) { offLeg(taker, speed); return; }
			if (taker) { gainBall(taker); }
			return;
		}
		const o = ball.owner;
		if (inHands(o)) { return; }   // ball in the keeper's hands: nobody can take it
		// Your player gets a moment to take a touch before the computer can nick it,
		// and only one challenger gets a go each step, so two men closing you down
		// don't double the odds.
		const settling = steered(o) && frame - (o.gotAt || 0) < 22;
		if (duelFoul(o)) { return; }
		for (const q of players) {
			if (q.team === o.team || q.kickCd > 0 || q.role === "gk" && rel(q.team, q.x) > 160 * GH) { continue; }
			const isHuman = steered(q);
			const sliding = (isHuman && q.lunge > 0) || q.slideAI > 0;
			// Measure to the ball as well as the carrier: separation keeps bodies 30
			// apart, so a carrier standing still could otherwise never be tackled.
			const lead = dist(o, ball) < 18 && Math.hypot(o.vx, o.vy) > 0.6 ? { x: o.x + (ball.x - o.x) * 18 / Math.max(1, dist(o, ball)), y: o.y + (ball.y - o.y) * 18 / Math.max(1, dist(o, ball)) } : ball;   // (the dribbled ball is kept close to his boot now; a tackler reaches as far as he did when it ran 18 ahead)
			const near = Math.min(dist(q, o), dist(q, lead) + 6);
			if (near > (sliding ? 28 : 23)) { continue; }
			// Staying tight to the carrier wins the ball back over time; a slide wins it fast.
			const yours = isHuman && handsOff < HANDS_OFF;   // left alone, he tackles as the computer would
			let chance = (yours ? (pressOn() ? 0.045 : 0.035) : 0.024 * shieldMul(o)) * mood(q.team, 0.4) * defMul(q) * (yours ? 1 : TACKLE_FX[tackling[q.team]].win) * (0.8 + 0.2 * staOf(q)) * (wobble(q.team) ? 0.82 : 1);
			if (tr(q, "winner")) { chance *= 1.4; }
			if (tr(o, "target") && !sliding) { chance *= 0.7; }
			if (dist(o, ball) > 27) { chance *= 1.5; }   // a heavy touch: the ball is a step from his feet
			chance *= holdMul(o, q);   // his dribbling and strength against the tackler's
			if (sliding) { chance = 0.3 * defMul(q) * (tr(q, "winner") ? 1.2 : 1) * clamp(1 - 0.2 * phyD(o) + 0.1 * phyD(q), 0.75, 1.25); }   // a strong man rides a slide
			if (settling) { chance *= sliding ? 0.5 : 0.15; }
			// The computer's standing tackle is a moment he picks, not a toll for being near him: every so often (sooner
			// at a heavy touch, seldom while you are still taking the ball) the leg goes in. Frame for frame it wins the
			// ball as often as before, but a miss puts his weight on the wrong foot and the carrier is past him.
			let tried = false;
			if (!yours && !sliding && q.role !== "gk") {
				// He times it: the leg goes in when the ball is knocked on, away from the man's foot (touchPh: 0 just after
				// a touch, the ball at its furthest), seldom when it is back under his boot, and wins it more often then.
				const away = Math.hypot(o.vx, o.vy) > 0.6 ? clamp(1 - (o.touchPh ?? 1) / 0.5, 0, 1) : 0.3, base = TACKLE_TRY * (dist(o, ball) > 27 ? 1.5 : 1) * (settling ? 0.3 : 1);
				const go = base * (0.6 + 1.6 * away);   // (on average as many tries, and wins, as before: only the moment changes)
				if (Math.random() < go) { tried = true; chance = clamp(chance / base * (0.8 + 0.5 * away), 0.05, 0.9); } else { chance = 0; }
			}
			const won = Math.random() < chance;
			if (tried && !won) {
				const a = Math.atan2(ball.y - q.y, ball.x - q.x);
				q.pokeA = POKE_N3; q.missT = TACKLE_MISS; q.kickCd = TACKLE_MISS + 14; q.dir = a;
				q.vx = q.vx * 0.4 + Math.cos(a) * 1.3; q.vy = q.vy * 0.4 + Math.sin(a) * 1.3;   // the step in after it
				// A leg that goes in and misses the ball often catches the man: most fouls in a real match are
				// standing challenges that arrive late, more so from behind, from a tired or rattled tackler, or with
				// the tackling set to Hard. In his own box a defender holds back (a penalty is a big price).
				const moving = Math.hypot(o.vx, o.vy) > 0.5;
				const behind = moving && Math.cos(Math.atan2(o.y - q.y, o.x - q.x) - Math.atan2(o.vy, o.vx)) > 0.55;
				const late = MISS_FOUL * (behind ? 1.8 : 1) * (1.5 - 0.5 * staOf(q)) * (1 + 0.5 * edge(1 - q.team)) * TACKLE_FX[tackling[q.team]].foul * (inOwnBox(q) ? 0.35 : 1);
				if (Math.random() < late) { commitFoul(q, o, behind && Math.random() < 0.5); return; }
			}
			// A slide that arrives and misses the ball takes the man instead, from behind most of all.
			if (!won && sliding && !q.slideHit) {
				q.slideHit = true;
				const moving = Math.hypot(o.vx, o.vy) > 0.5;
				const behind = moving && Math.cos(Math.atan2(o.y - q.y, o.x - q.x) - Math.atan2(o.vy, o.vx)) > 0.55;
				if (Math.random() < Math.min(0.9, (behind ? 0.6 : isHuman ? 0.14 : 0.18) * (1 + 0.5 * edge(1 - q.team)) * (isHuman ? 1 : Math.sqrt(TACKLE_FX[tackling[q.team]].foul)))) { commitFoul(q, o, behind); return; }
			}
			// A tense defender stands in and sometimes clatters the man instead.
			if (!won && !sliding && !isHuman && Math.random() < (0.0025 * edge(1 - q.team) + (tackling[q.team] === "hard" ? 0.0009 : 0)) * TACKLE_FX[tackling[q.team]].foul) { commitFoul(q, o, false); return; }
			if (!won) { break; }   // one challenger a step, whoever has it
			{
				o.kickCd = 40;
				if (!sliding) { q.pokeA = POKE_N3; }   // the leg goes in for it (drawn, see poke3 in pose3D)
				gainBall(q);
				// A slide wins it from the grass: the boot knocks it on a few yards and he takes it once he is
				// back up. (He used to keep it at his feet and dribble on while still sitting down.)
				if (sliding && ball.owner === q) { knockOn(q, o.vx, o.vy); }
				tallyBy(q, "tackle"); feelNote(q, "tack");
				swing(q.team, 0.08);
				if (isHuman) { burst(q.x, q.y, "Won it"); sfx("tackle"); stats.tackles++; } else if (q.team === 1) { oppStats.tackles++; } else { stats.aiTackles = (stats.aiTackles || 0) + 1; }
				crowdReact("tackle", q.team);
				if (sliding || rel(q.team, q.x) < FW / 3) { moment("tackle", q); }   // a slide, or last-ditch in his own third
				break;
			}
		}
	}

	// Fouls in the run of play. The computer's defenders jockey and seldom dive in, so standing tackles alone gave
	// about one foul in five matches; in a real match most fouls come from the duels around the ball: a man
	// leaning on a striker's back as the ball reaches him, and the defender a carrier has just gone past, who does
	// not let him go (a tug of the shirt, an arm across him, a clip of the heels: often a booking when it stops an
	// attack). Each chance is taken once per carry and defender; likelier the nearer his own goal the danger is,
	// from a tired or rattled man and with the tackling set to Hard, and seldom in his own box.
	const BACK_FOUL = 0.26, BEATEN_FOUL = 0.45;
	function duelFoul (o) {
		if (shoot || tut || o.role === "gk" || setPiece || frame - (o.gotAt || 0) < 1) { return false; }
		const fresh = frame - o.gotAt <= 2, key = o.gotAt * 64 + o.idx + o.team * 32;
		const atGoal = Math.hypot(o.vx, o.vy) > 1.2 && Math.cos(Math.atan2(FH / 2 - o.y, attackX(o.team) - o.x) - Math.atan2(o.vy, o.vx)) > 0.3;
		if (!fresh && !atGoal) { return false; }
		for (const q of players) {
			if (q.team === o.team || q.role === "gk" || steered(q) || isDown(q) || q.beatKey === key) { continue; }
			const d = dist(q, o), past = rel(q.team, q.x) - rel(q.team, o.x);   // past > 0: the carrier is nearer q's goal than q is
			const kind = fresh && d < 30 ? "back" : atGoal && d < 36 && past > 6 ? "beaten" : null;
			if (!kind) { continue; }
			q.beatKey = key;
			const danger = clamp(1.4 - rel(q.team, o.x) / (FW * 0.5), 0.4, 1.4);
			const chance = (kind === "back" ? BACK_FOUL : BEATEN_FOUL * danger) * (1.5 - 0.5 * staOf(q)) * (1 + 0.5 * edge(1 - q.team)) * TACKLE_FX[tackling[q.team]].foul * (inOwnBox(q) ? 0.3 : 1);
			const r = Math.random();
			if (r < chance) { commitFoul(q, o, false, { yellow: kind === "beaten" ? 0.45 * danger : 0.1, hurt: 0.02 }); return true; }
			// Leant on in the box and nothing given: a close one, and the attackers want a penalty (42b; the same draw).
			if (r < chance * 3 && inOwnBox(q) && typeof appeal === "function") { appeal(o.team, "box", { x: o.x, y: o.y }); }
		}
		return false;
	}

	// A keeper sees a shot coming (contest): from SEEN_0 frames after the strike he is getting set, and by SEEN_T more
	// the chance of the ball beating him once he reaches it is down by SEEN_K.
	const SEEN_0 = 10, SEEN_T = 20, SEEN_K = 0.7, SAVE_K = 1.75;   // SAVE_K: how surely a keeper who gets to a shot keeps it out (1.2 let in two in five of the shots on target; a real keeper saves about seven in ten)
	const TACKLE_TRY = 0.03, TACKLE_MISS = 16, MISS_FOUL = 0.1;   // the computer's standing tackle: how often the leg goes in (a frame, in reach), and the frames a miss costs him
	// A header at goal: better finishers place it; everyone else just gets it on target, maybe.
	function header (p) {
		const gx = attackX(p.team) + (p.team === 0 ? 20 : -20), sho = A(p, "sho"), z0 = Math.max(6, ball.z);
		// Headers are softer than shots and less accurate: aimed for the side the keeper isn't on,
		// down towards the line, and a poor header of the ball sends it wide or over.
		const gk = team(1 - p.team).find(q => q.role === "gk"), g = finGap(p), err = clamp(0.72 - g * (g < 0 ? 0.05 : HEAD_K), 0.45, 1.6);
		const side = gk ? (gk.y < FH / 2 ? 1 : -1) * (Math.random() < 0.8 ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1);
		const aimY = FH / 2 + side * FMT.goal * 0.3 + gauss() * FMT.goal * 0.26 * err;
		// Its pace is his neck and his leap, plus what the cross brings and his own run onto it: glanced on
		// along the ball's line it keeps much of the cross's pace, turned across or back it keeps none.
		const hp = headPower(p, Math.atan2(aimY - ball.y, gx - ball.x)), down = z0 > 22 && Math.random() < HEAD_DOWN;
		const sp = clamp(7.7 + sho * 0.035 + 1.9 * hp.glance + 0.9 * hp.run + 0.3 * phyD(p) + Math.random() * 0.8, 8, 13.6) * (down ? 1.08 : 1);
		kick(p, gx, aimY, sp, "header");
		const T = Math.max(3, Math.hypot(gx - ball.x, aimY - ball.y) / sp);
		ball.z = z0;
		if (down) {
			// Headed down, as he is taught: into the turf a few yards short of the line, coming up off it.
			const Tb = Math.max(2, Math.round(T * (0.5 + 0.3 * Math.random())));
			ball.vz = (-z0 + 0.5 * GRAV * Tb * (Tb - 1)) / Tb;
		} else {
			const zt = clamp(18 + gauss() * 26 * err, 1, 95);
			ball.vz = (zt - z0 + 0.5 * GRAV * T * T) / T;
		}
		p.headK = down ? "down" : "goal";
		ball.headed = true;
		ball.shot = true;
		p.jump = JUMP;
		predictLanding();
		tally.shots[p.team]++; tally.heads[p.team]++;
		if (p.team === 0) { stats.shots++; burst(p.x, p.y, "Header"); } else { oppStats.shots++; }
		crowdReact("chance", p.team);
	}
	// A defensive header: away from goal, high and far.
	function clearance (p, contested = false) {
		const away = p.team === 0 ? 1 : -1, z0 = Math.max(6, ball.z);
		// How far it goes: a big man attacking a driven ball sends it back a long way; one with a forward
		// climbing on his back gets less on it.
		const hp = headPower(p, away > 0 ? 0 : Math.PI), far = clamp(1 + 0.08 * phyD(p) + 0.025 * (hp.vin - 7) + 0.1 * hp.run - (contested ? 0.12 : 0), 0.78, 1.22);
		// High and wide: away from goal and out towards the flank the ball came from, never back across the six-yard box.
		const wide = Math.sign(p.y - FH / 2) || (Math.random() < 0.5 ? 1 : -1);
		// With a man on his back, or the ball whipped across him from the byline, it can come off the side of his
		// head and go behind: real defenders concede a good share of a match's corners that way.
		if (Math.random() < (contested ? 0.3 : 0.12)) {
			kick(p, p.x - away * (120 + Math.random() * 80), FH / 2 + wide * (FMT.goal / 2 + (40 + Math.random() * 120) * GH), 5 + Math.random() * 3, "header");   // wide of the post, never back into his own goal
		}
		else { kick(p, p.x + away * (190 + Math.random() * 120) * Math.sqrt(S), clamp(p.y + wide * (110 + Math.random() * 170), 40, FH - 40), (10 + Math.random() * 3) * far, "header"); }
		ball.z = z0;
		ball.vz = (4.6 + Math.random() * 1.8) * (0.6 + 0.4 * far);
		ball.headed = true;
		p.headK = "clear";
		p.jump = JUMP;
		predictLanding();
		tally.clears[p.team]++;
		if (p.team === 0) { burst(p.x, p.y, "Cleared"); }
		crowdReact("clear", p.team);
	}

	// A headed pass, or a flick-on: nodded down to a teammate ahead of him.
	function headPass (p) {
		if (flickOn(p)) { return; }
		let best = null, bs = -Infinity;
		for (const m of outfield(p.team)) {
			const d = dist(p, m);
			if (m === p || d < 50 || d > 330) { continue; }
			// Your player heads it where he's facing; the computer picks the man furthest on.
			const s = p.team === 0 && players.indexOf(p) === ctrl
				? Math.cos(Math.atan2(m.y - p.y, m.x - p.x) - p.dir) * 2 - d / 600
				: (rel(p.team, m.x) - rel(p.team, p.x)) / 200 - d / 700 + clamp(openness(m) / 160, 0, 0.6);
			if (s > bs) { bs = s; best = m; }
		}
		if (!best) { clearance(p); return; }
		const d = dist(p, best), err = 14 + (100 - A(p, "pas")) * 0.35;
		const z0 = Math.max(6, ball.z);
		kick(p, best.x + best.vx * 8 + (Math.random() * 2 - 1) * err, best.y + best.vy * 8 + (Math.random() * 2 - 1) * err, clamp(d / 40 + 2.2, 4, 9.5), "header");
		ball.z = z0;
		ball.vz = 1.2;
		predictLanding();
		ball.headed = true;
		p.jump = JUMP;
		p.headK = "pass";
		if (p.team === 0) { handOff(best, 90); burst(p.x, p.y, "Headed on"); }
	}
	// What a header can borrow, heading it toward angle `to`: vin, the ball's pace as it reaches him;
	// glance, how much of that carries on (1 straight on along its line, 0 across it or back the way it
	// came); run, how hard he is moving onto it in that direction (0..1).
	function headPower (p, to) {
		const vin = Math.hypot(ball.vx, ball.vy), ain = Math.atan2(ball.vy, ball.vx);
		return { vin, glance: vin > 1 ? Math.max(0, Math.cos(to - ain)) * clamp(vin / 10, 0, 1) : 0, run: clamp((p.vx * Math.cos(to) + p.vy * Math.sin(to)) / BASE_SPD, 0, 1) };
	}
	// A flick-on. A long ball from his own side coming over him, and a team-mate running beyond him close
	// to its line: he does not bring it down or nod it square, he gets the top of his head to it and
	// helps it on its way, a little off its line toward the runner, most of its pace still on it. Your own
	// man only flicks it the way he is facing. dry: only say who it would be for.
	function flickOn (p, dry = false) {
		const vin = Math.hypot(ball.vx, ball.vy);
		if (vin < 4.5 || !ball.lastBy || ball.lastBy.team !== p.team || ball.lastBy === p) { return null; }
		const ain = Math.atan2(ball.vy, ball.vx), up = p.team === 0 ? 0 : Math.PI;
		if (Math.cos(ain - up) < 0.45) { return null; }   // only a ball travelling upfield
		if (p.team === 0 && players.indexOf(p) === ctrl && !autoPilot && Math.cos(p.dir - ain) < 0.3) { return null; }
		const line = offsideOn() ? offsideLine(p.team) : Infinity;
		let run = null, rs = Infinity, ro = 0;
		for (const m of outfield(p.team)) {
			const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
			if (m === p || d < 45 || d > 300 * Math.sqrt(S) || isOffside(m, line)) { continue; }
			const off = Math.atan2(Math.sin(Math.atan2(dy, dx) - ain), Math.cos(Math.atan2(dy, dx) - ain));
			if (Math.abs(off) > 0.6) { continue; }
			const s = Math.abs(off) * 200 - Math.min(openness(m), 120);
			if (s < rs) { rs = s; run = m; ro = off; }
		}
		if (!run || dry) { return run; }
		const a = ain + clamp(ro, -0.45, 0.45), z0 = Math.max(6, ball.z);
		kick(p, ball.x + Math.cos(a) * 300, ball.y + Math.sin(a) * 300, clamp(vin * 0.78, 4.5, 11), "header");
		ball.z = z0;
		ball.vz = 0.8 + Math.random() * 1.2;
		predictLanding();
		ball.headed = true;
		p.jump = JUMP;
		p.headK = "flick";
		tally.flicks = (tally.flicks || 0) + 1;
		ball.intended = run;
		if (p.team === 0) { handOff(run, 90); burst(p.x, p.y, "Flicked on"); }
		return run;
	}

	// A ball dropping at head height: the nearest two go up for it, one from each side if
	// they are both close; the better placed (and the better in the air) wins it. The
	// keeper claims it in his own area instead (see contest).
	const JUMP = 22, HEAD_DOWN = 0.6, AIR_FOUL = 0.1;   // HEAD_DOWN: how many headers at goal (met above the shoulder) are headed down into the turf; AIR_FOUL: how often the man beaten in the air climbs all over the one who won it (0.04 gave too few fouls)
	let headIntent = null;   // what you asked your player to do with a ball coming down to him
	const jumpAmt = p => p.jump > 0 ? Math.sin(Math.PI * (1 - p.jump / JUMP)) : 0;
	// A keeper coming for a cross in his area: catch it, punch it clear, or flap at it and miss.
	// Bodies around him make it harder, and so does a wet ball.
	function keeperClaim () {
		if (ball.z > 64 || ball.z < 4 || ball.vz > 1 || ball.shot) { return false; }
		for (const gk of players) {
			if (gk.role !== "gk" || gk.kickCd > 0 || gk.team === lastTouch || dist(gk, ball) > 32) { continue; }
			if (dist(gk, ball) > 14 && Math.hypot(ball.x + ball.vx - gk.x, ball.y + ball.vy - gk.y) < dist(gk, ball)) { continue; }   // still coming to him: he meets it at its nearest (30a draws the hands to it)
			if (rel(gk.team, gk.x) > FMT.box + 20 || Math.abs(gk.y - FH / 2) > FMT.goal / 2 + FMT.box) { continue; }
			const r = Math.random(), odds = claimOdds(gk), catchP = odds.hold;   // (30a)
			gk.jump = JUMP;
			if (r < catchP) {
				noteClaim(gk, "catch");
				tally.claims[gk.team]++;
				gainBall(gk);
				burst(gk.x, gk.y, "Claimed");
				crowdReact("save", gk.team);
				return true;
			}
			if (r < odds.punch) {
				punchClear(gk);   // high and away, out to the side (30a)
				tally.punches[gk.team]++;
				burst(gk.x, gk.y, "Punched");
				crowdReact("clear", gk.team);
				return true;
			}
			gk.kickCd = 24; noteClaim(gk, "flap");   // he flapped at it and missed: it's anyone's
			crowdReact("chance", 1 - gk.team);
			return false;
		}
		return false;
	}
	const AIR_SET = 4;   // (see set in aerial)
	function aerial () {
		if (!ball.owner && keeperClaim()) { return true; }
		if (!(ball.z > 8 && ball.z < 50 && ball.vz < 0) || frame - (ball.kickedAt || -99) < 6) { return false; }
		if (ball.shot && !ball.lift && !ball.headed && Math.hypot(ball.vx, ball.vy) > 9) { return false; }   // nobody rises to head a struck shot (22a): it is blocked, saved or in
		let a = null, b = null, da = Infinity, db = Infinity;
		for (const p of players) {
			if (p.kickCd > 0 || p.jump > 0) { continue; }
			const d = dist(p, ball);
			if (p.role === "gk" && rel(p.team, p.x) < FW * 0.5) { if (d < 30 && rel(p.team, p.x) < FMT.box + 20 && p.team !== lastTouch) { return false; } continue; }   // (a keeper up for a corner at the other end goes up for it like the others)
			if (d > 26) { continue; }
			if (d < da) { b = a; db = da; a = p; da = d; } else if (d < db) { b = p; db = d; }
		}
		if (!a) { if (ball.z < 30 && ball.landT < 3) { tally.air.none++; } return false; }
		// Attacking a ball is easier than defending it: the runner knows where he's going.
		// A defender in his own box who is goal-side of the ball (between it and his goal, facing it) has the better of
		// it: he attacks it coming onto him, the runner has to turn his neck (crosses: 30a, crossMen).
		const set = p => p.team !== lastTouch && !shoot && inOwnBox(p) && rel(p.team, p.x) < rel(p.team, ball.x) - 3 ? AIR_SET : 0;
		const air = (p, d) => (24 - d) * 0.5 + (Math.max(A(p, "def"), A(p, "sho")) - 65) * 0.08 + phyD(p) * 2 + Math.random() * 6 + (p.team === lastTouch ? (shoot ? 3.5 : 1.5) : 0) + (tr(p, "target") ? 5 : 0) + set(p);
		let w = a, l = b && b.team !== a.team && db < 28 ? b : null;
		if (l && air(l, db) > air(a, da)) { w = l; l = a; }
		const isYou = w.team === 0 && players.indexOf(w) === ctrl;
		const asked = isYou && headIntent && frame - headIntent.at < 45 ? headIntent.kind : null;
		let act = asked;
		if (!act) {
			const r = Math.random();
			const facing = Math.cos(Math.atan2(FH / 2 - w.y, attackX(w.team) - w.x) - w.dir) > -0.2;
			if (w.team === lastTouch && inAttackBox(w) && rel(w.team, w.x) > FW - FMT.box * 0.95) { act = r < (facing ? 0.5 : 0.28) * (shoot ? 1.3 : 1) ? "goal" : r < 0.75 ? "pass" : null; }
			else if (w.team === lastTouch && inAttackBox(w)) { act = r < 0.18 ? "goal" : r < 0.5 ? "pass" : null; }
			else if (w.team !== lastTouch && inOwnBox(w)) { act = r < (shoot ? 0.6 : 0.82) * defMul(w) ? "clear" : r < 0.92 ? "pass" : null; }
			else { act = r < (w.team !== lastTouch ? 0.35 : 0.12) ? "pass" : null; }
			// A long ball over him with a runner beyond: a target man flicks it on more often than not.
			if (!act && w.team === lastTouch && !inAttackBox(w) && flickOn(w, true) && Math.random() < (tr(w, "target") ? 0.6 : 0.35)) { act = "pass"; }
		}
		if (!act) { tally.air.noAct++; return false; }
		if (w.team === lastTouch) { tally.air.attWin++; } else { tally.air.defWin++; }
		tallyBy(w, "air");
		headIntent = null;
		// Nobody heads a ball in a crowded box unchallenged: the nearest of the other side goes up with him too, even
		// when the second-nearest man was a team-mate (who wins it is settled as before; this one only contests it).
		if (!l && !asked) {
			let c = null, dc = inAttackBox(w) ? 40 : 32;   // (in the box a defender attacks it from a little further)
			for (const q of players) { if (q.team !== w.team && q.role !== "gk" && !(q.kickCd > 0) && !(q.jump > 0) && !(q.fall > 0) && dist(q, w) < dc) { c = q; dc = dist(q, w); } }
			if (c) { c.jump = JUMP; c.kickCd = 26; c.dir = Math.atan2(ball.y - c.y, ball.x - c.x); }
		}
		if (l) {
			l.jump = JUMP; l.kickCd = 26;   // beaten in the air, he comes down a step behind
			// Now and then the man who lost it climbs all over the one who won it.
			if (Math.random() < AIR_FOUL) { w.jump = JUMP; commitFoul(l, w, false); return true; }
		}
		// A man who was offside when the ball was played and now heads it, or goes up to challenge for it, is
		// penalised: he has become involved (a header used to go straight through, never flagged).
		const offAt = q => q && offsideOn() && offside.team === q.team && offside.set.has(q);
		if (offAt(w)) { callOffside(w); return true; }
		if (offAt(l) && db < 24) { callOffside(l); return true; }
		if (act === "goal") { header(w); } else if (act === "clear") { clearance(w, !!l); } else { headPass(w); }
		return true;
	}

	// A block: the ball comes off the defender at an angle, and it's their touch
	// (so if it goes over their own goal line, it's a corner).
	// A keeper's save that doesn't stick: pushed away from goal, live for whoever gets there first.
	function spill (gk, label, behind = false) {
		slowMotion(45);   // a parry: the moment in slow motion
		// Pushed away from goal and out to the side it was going, round the post if he can: rarely back into the middle.
		const out = gk.team === 0 ? 1 : -1, side = Math.sign(ball.y - FH / 2 + ball.vy * 3) || (Math.random() < 0.5 ? 1 : -1), a = side * (Math.random() < 0.15 ? Math.random() * 0.5 : 0.6 + Math.random() * 0.7), sp = 3.2 + Math.random() * 2.8;
		ball.owner = null;
		ball.vx = Math.cos(a) * sp * out; ball.vy = Math.sin(a) * sp;
		if (behind) {
			// Tipped round the post: on past him, over his own line wide of the post, for a corner.
			const lx = gk.team === 0 ? -6 : FW + 6, ly = FH / 2 + side * (FMT.goal / 2 + (25 + Math.random() * 50) * GH), d = Math.hypot(lx - ball.x, ly - ball.y) || 1, v = 3.6 + Math.random() * 1.6;
			ball.vx = (lx - ball.x) / d * v; ball.vy = (ly - ball.y) / d * v;
		}
		ball.z = 0; ball.vz = Math.random() < 0.5 ? 2 + Math.random() * 2 : 0;
		ball.dipG = 0; ball.dipR = 0; ball.airK = 0; ball.curlT = 0;
		ball.lastBy = gk; ball.kickedAt = frame; ball.shot = false; ball.indirect = null; ball.pen = null; ball.beaten = gk;
		lastTouch = gk.team;
		offside = { team: -1, set: new Set() };
		gk.kickCd = 35;
		tally.spills[gk.team]++;
		burst(gk.x, gk.y, label);
		sfx("kick");
	}

	function blockShot (p) {
		if (rel(p.team, p.x) < 40 * GH && Math.abs(p.y - FH / 2) < FMT.goal * 0.7) { slowMotion(45); }   // cleared off the line
		tally.blocks[p.team]++;
		if (Math.random() < BLOCK_ON) {
			// Off his shin and on, wide of where it was going: as often as not behind for a corner.
			const a = Math.atan2(ball.vy, ball.vx) + (Math.random() < 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.7), sp = Math.hypot(ball.vx, ball.vy) * (0.5 + Math.random() * 0.3);   // (0.35-0.6 before: it rarely ran as far as the goal line, and corners were under one a match)
			ball.vx = Math.cos(a) * sp; ball.vy = Math.sin(a) * sp;
		}
		else {
			ball.vx = -ball.vx * (0.2 + Math.random() * 0.25);
			ball.vy = ball.vy * 0.4 + (Math.random() * 2 - 1) * 3.5;
		}
		ball.z = 0; ball.vz = Math.random() < 0.4 ? 2.5 : 0;
		ball.dipG = 0; ball.dipR = 0; ball.airK = 0; ball.curlT = 0;
		lastTouch = p.team;
		offside = { team: -1, set: new Set() };
		ball.indirect = null; ball.from = null;
		p.kickCd = 12;
		sfx("kick");
		if (p.team === 0) { burst(p.x, p.y, "Blocked"); } else { ooh(); }
	}

	// The first touch, from how the ball arrives and who he is. Pure, so the tests can ask it. c: z (ball
	// height), spd (its pace), pas (his passing), seed (his build), play (a playmaker), back (his back to
	// goal), space (room behind him), human (your man: never turned for you), wet. A dropping ball is
	// taken on the chest or the thigh; along the ground a poor touch (worse at pace and in the wet) now and
	// then runs away from him; with his back to goal and room behind, a computer player turns with it;
	// otherwise (and always for your side, which you steer) a gentler pass is stopped under the sole by the neat footballers, the rest cushioned with
	// the inside of the foot.
	function recvKind (c, rnd = Math.random) {
		if (c.z >= 26) { return "chest"; }
		if (c.z >= 11) { return "thigh"; }
		const heavy = clamp((74 - c.pas) / 90, 0, 0.18) + (c.spd > 9 ? 0.04 : 0) + (c.wet ? 0.03 : 0) - (c.play ? 0.05 : 0);
		if (rnd() < heavy) { return "heavy"; }
		if (c.back && c.space && !c.human) { return "turn"; }
		return c.spd < 7 && (c.seed < 0.4 || c.play) ? "sole" : "inside";
	}
	// The ball off a sliding man's boot: on a few yards along his slide (with a little of the pace it had), and
	// he cannot touch it again until he is back up.
	// SHOT_BLOCK: a defender in the way of a shot gets something on it, a frame at a time (0.17 before defenders jockeyed,
	// then 0.12; that blocked one shot in eight where a real league blocks one in four).
	const SHOT_BLOCK = 0.36, BLOCK_ON = 0.5, TIP_BEHIND = 0.5, CUT_OFF_LEG = 0.4, CROSS_BLOCK = 0.6;   // a blocked shot that deflects on; a save turned behind; a cut-out off the leg; a cross into the man closing
	function offLeg (q, speed) {
		const a = Math.atan2(ball.vy, ball.vx) + (Math.random() < 0.5 ? 1 : -1) * (0.4 + Math.random() * 0.9), sp = speed * (0.45 + Math.random() * 0.3);
		ball.owner = null; ball.vx = Math.cos(a) * sp; ball.vy = Math.sin(a) * sp; ball.vz = Math.random() < 0.3 ? 2 : 0;
		ball.lastBy = q; ball.kickedAt = frame; ball.intended = null; receiver = null; ball.indirect = null; ball.from = null;
		lastTouch = q.team;   // (a deflection does not reset offside)
		q.kickCd = 10;
		sfx("kick");
	}
	function blockCross (q) {
		const back = q.team === 0 ? -1 : 1;   // toward his own goal line
		ball.vx = back * (3.5 + Math.random() * 3.5); ball.vy = ball.vy * 0.3 + (Math.random() * 2 - 1) * 1.5;
		ball.z = Math.max(ball.z, 6); ball.vz = 2.5 + Math.random() * 2.5;
		ball.dipG = 0; ball.dipR = 0; ball.airK = 0; ball.curlT = 0; ball.cross = null; ball.intended = null; receiver = null;
		lastTouch = q.team; q.kickCd = 12;
		predictLanding();
		if (q.team === 0) { burst(q.x, q.y, "Blocked"); }
		sfx("kick");
	}
	function knockOn (q, vx, vy) {
		const a = q.dir || 0;
		ball.owner = null; ball.lastBy = q; ball.kickedAt = frame; ball.z = 0; ball.vz = 0;
		ball.vx = Math.cos(a) * 3.4 + vx * 0.2; ball.vy = Math.sin(a) * 3.4 + vy * 0.2;
		q.kickCd = (q.lunge > 0 ? q.lunge : q.slideAI || 0) + 14;
	}
	function gainBall (p) {
		// A pass the other side has won (cut out, or picked up after it ran astray): frustration (37a).
		const meantFor = receiver || ball.intended, passer = ball.lastBy;
		if (meantFor && passer && passer !== meantFor && passer.team === meantFor.team && p.team !== passer.team && !ball.shot) { passFrustration(passer, meantFor); feelNote(passer, "mis"); feelLost(passer, passer.team); }
		ball.intended = null;
		const lostBy = p.team !== possTeam ? possTeam : -1;
		// First touch by a teammate who was offside when the ball was played (or a tight one either way).
		if (offside.team === p.team && offside.margin && offside.margin.has(p) && !bulkSim && !shoot && !tut && state === "play" && (offside.set.has(p) || p.team === 0 || p.role === "fwd") && Math.random() < 0.5) {
			const mg = offside.margin.get(p), off = offside.set.has(p);
			offside.margin.delete(p);
			startReview(p, off, mg);
			if (off) { return; }
			offside.set.delete(p);
		}
		if (offside.team === p.team && offside.set.has(p)) { callOffside(p); return; }
		p.gotFrom = ball.lastBy && ball.lastBy !== p ? ball.lastBy : null;   // the man he got it from (the assist, if he scores)
		lastTouch = p.team;
		offside = { team: -1, set: new Set() };
		// How it reached him, for his receiving pose: a pass along the ground (1) or in the air (2).
		p.recv = ball.lastBy && ball.lastBy !== p && ball.lastBy.team === p.team ? ((ball.z || 0) > 22 ? 2 : 1) : 0;
		// And how he takes it: chest, thigh, the sole, the inside of the foot, a turn, or a heavy touch.
		p.recvK = null; p.heavyT = 0; p.turnT = 0;
		if (p.recv) {
			const toGoal = Math.atan2(FH / 2 - p.y, attackX(p.team) - p.x), off = Math.atan2(Math.sin(toGoal - (p.dir || 0)), Math.cos(toGoal - (p.dir || 0)));
			const bx = p.x + Math.cos(toGoal) * 45, by = p.y + Math.sin(toGoal) * 45;
			const space = !players.some(q => q.team !== p.team && Math.hypot(q.x - bx, q.y - by) < 55);
			p.recvK = recvKind({ z: ball.z || 0, spd: Math.hypot(ball.vx, ball.vy), pas: A(p, "pas") + driD(p) * 12, seed: build(p).seed, play: tr(p, "playmaker"), back: Math.abs(off) > 2.1, space, human: p.team === 0, wet: cond.wet > 0 });
			p.recvZ = ball.z || 0;
			if (p.recvK === "turn") { p.turnTo = toGoal; p.turnT = 16; }
			if (p.recvK === "heavy") { p.heavyT = 18; if (p.team === 0 && !bulkSim) { burst(p.x, p.y, "Heavy touch"); } }
		}
		ball.owner = p;
		ball.headed = false;
		ball.indirect = null;
		if (p.role !== "gk") { p.vx *= 0.85; p.vy *= 0.85; }   // the first touch takes a little pace off
		p.hold = 0;
		p.gotAt = frame; p.gotX = p.x;
		if (lostBy >= 0 && lastCarrier && lastCarrier.team === lostBy && players.includes(lastCarrier) && !(feel && feel.lastErr[lostBy] && feel.lastErr[lostBy].at === frame)) { feelLost(lastCarrier, lostBy); }   // (lost it in his own half: 37c)
		if (lostBy >= 0 && lastCarrier && lastCarrier.team === lostBy && lastCarrier.gotX !== undefined) { tally.carry[lostBy].push(Math.round(rel(lostBy, lastCarrier.x) - rel(lostBy, lastCarrier.gotX))); }
		lastCarrier = p;
		p.think = 4;
		// A change of possession is a new situation, so drop any manual-switch hold.
		if (p.team !== possTeam) {
			manualLock = 0;
			if (possTeam >= 0 && p.role !== "gk") { wonAt[p.team] = frame; }
			if (p.team === 1) { possLostAt = frame; switchCd = 0; autoHold = 0; turnoverPending = true; steerSwitchDone = false; }
			possTeam = p.team;
		}
		if (pendingPass) { if (p.team === 0) { stats.completed++; } pendingPass = false; }
		if (oppPending) { if (p.team === 1) { oppStats.completed++; } oppPending = false; }
		const by = ball.lastBy, fromMate = by && by !== p && by.team === p.team && frame - (ball.kickedAt ?? -999) < 300;
		if (fromMate) { completedPass(p.team); } else if (by && by.team !== p.team) { breakStreak(by.team, p.team); }
		if (lostBy === 1 - p.team && passStreak[lostBy]) { breakStreak(lostBy, p.team); }   // a loose ball or tackle ends the run too
		if (p.team === 0 && p.role === "gk") {
			// Your keeper plays himself: a catch stops him dead, he looks up and distributes,
			// and you stay on an outfielder (the one he finds, once it's on its way).
			p.vx = 0; p.vy = 0; p.hold = 0; p.holdFor = 0;
			if (human() === p) { const m = bestDefender(null); if (m) { ctrl = players.indexOf(m); } }
		} else if (p.team === 0) {
			const idx = players.indexOf(p), was = ctrl;
			if (idx >= 0) { ctrl = idx; }
			if (queuedPass && frame - queuedPass.at <= 24 && p.role !== "gk" && !setPiece && state === "play") {
				const qk = queuedPass.kind; queuedPass = null;
				const m = qk === "through" ? throughTarget(p) : passTarget(p);
				if (m && m !== p) { startPass(p, m, qk === "through"); return; }
			}
			queuedPass = null;
			if (idx >= 0 && idx !== was && p !== receiver) { flashPlayer(p); }   // (it read ctrl after setting it: never flashed)
			ctrl = idx;
			p.hold = 0;
		}
		receiver = null;
		if (p.team !== 0 || players.indexOf(p) !== ctrl) { charging = false; }
		feelTouch(p);   // a man having a bad game hears it when he gets the ball (37c)
		// Nerves: a tense side's first touch sometimes gets away from it.
		if (fromMate && p.role !== "gk" && !setPiece && Math.random() < (p.team === 0 && players.indexOf(p) === ctrl ? 0.1 : 0.16) * Math.min(1, edge(1 - p.team) + 0.35 * wobble(p.team))) {
			const a = Math.hypot(p.vx, p.vy) > 0.4 ? Math.atan2(p.vy, p.vx) : p.dir;
			const sp = 2.4 + Math.random() * 1.4, off = (Math.random() * 2 - 1) * 0.7;
			ball.owner = null;
			ball.vx = Math.cos(a + off) * sp; ball.vy = Math.sin(a + off) * sp;
			ball.lastBy = p; ball.kickedAt = frame; lastTouch = p.team;
			p.kickCd = 14;
			heavyTouches[p.team]++;
		}
	}

