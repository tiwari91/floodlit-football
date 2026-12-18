	/* ---------- fouls, free kicks, penalties ---------- */
	// A foul by `off` on `vic`: a free kick where it happened, or a penalty in the box.
	// From behind it's likely a yellow card and sometimes an injury.
	function commitFoul (off, vic, behind, how = {}) {   // how: { yellow, hurt } odds for a foul of another kind (a tug, a push)
		if (state !== "play" || setPiece || tut || inHands(vic)) { return; }
		if (shoot) { if (shoot.live) { sfx("whistle"); shootEnd(off.team === shoot.att ? "Foul by the attacker" : "Foul in the box: no goal, retaken next round"); } return; }
		const t = vic.team, at = { x: vic.x, y: vic.y };   // (at: where it happened, for the men who crowd the referee)
		crowdReact("foul", off.team);
		if (typeof refAdvantage === "function" && refAdvantage(off, vic, behind, how)) { return; }   // the referee plays on (42b)
		// Cards, as the laws have them: reckless (mostly from behind) is a yellow, a second
		// yellow is a red, and a really bad one from behind is a straight red.
		// (Keepers are booked but not sent off here: there is no sub to put in goal.)
		let card = "", red = false, warned = false;
		const mark = kind => { if (off.team === 0 && off.name && leagueMatch) { matchCards.push({ id: keyOf(off), name: off.name, kind }); } };
		if (behind && off.role !== "gk" && Math.random() < 0.08) { red = true; card = "Straight red card"; mark("r"); }
		else {
			// One draw for the card, as always; the referee may give a close one a word instead the first time (42b).
			const yo = how.yellow ?? (behind ? 0.5 : 0.1), r = Math.random(), wd = typeof refWord === "function" ? refWord(off, r, yo) : r < yo ? "book" : "";
			if (wd === "book") {
				off.yellow = (off.yellow || 0) + 1;
				if (off.yellow >= 2 && off.role !== "gk") { red = true; card = "Second yellow, red card"; mark("r2"); }
				else { card = "Yellow card"; mark("y"); }
			} else if (wd === "warn") { warned = true; }
		}
		// A side can't be reduced below the minimum the laws allow (seven in the full game).
		if (red && team(off.team).length - 1 < (N === 11 ? 7 : 3)) { red = false; card = "Yellow card, last warning"; matchCards = matchCards.filter(c => !((c.id || c.name) === keyOf(off) && c.kind !== "y")); }
		let hurt = false, serious = false;
		const rough = { hard: 1.6, normal: 1, careful: 0.6 }[tackling[off.team]] || 1;
		if (!vic.injured && Math.random() < (how.hurt ?? (behind ? 0.2 : 0.05)) * rough) {
			hurt = true;
			serious = Math.random() < (behind ? 0.42 : 0.22) * (rough > 1 ? 1.25 : 1) && !tut && !shoot;
			noteInjury(vic, rollInjury(serious));
		}
		burst(off.x, off.y, card ? card.split(":")[0] : warned ? "Last warning" : "Foul");
		benchReact("foul", { fouled: t, offender: off.team, card: !!card, red });   // the touchline cam: the fouled side's manager lets the referee know
		if (!how.back) { vic.fall = FALL_T; vic.vx = vic.vy = 0; }   // (brought back after advantage: he is on his feet)
		ev3d("foul");
		{ const s = off.team === 0 ? stats : oppStats; s.fouls = (s.fouls || 0) + 1; if (card) { s.cards = (s.cards || 0) + 1; tally[red ? "reds" : "yellows"][off.team]++; } }
		sfx("foul");
		const inBox = !how.spot && inAttackBox(vic) && Math.abs(vic.x - attackX(t)) < FMT.box + 20;
		const who = off.name ? ` by ${off.name}` : "";
		let hurtText = hurt ? (serious ? `${vic.name || "He"} is badly hurt (${vic.injInfo.type}).` : `${vic.name || "He"} is hurt and limping (${vic.injInfo.type}).${t === 0 && subsLeft > 0 ? " Press Subs to bring someone on." : ""}`) : "";
		if (hurt && !serious && t === 1 && cpuSubs > 0) {
			const was = vic.name, np = genPlayer(vic.role, cpuOvr(clamp(Math.round(oppStrength), 1, 5)) - 3, null, Math.random, undefined, oppSurnames());
			vic.name = np.name; vic.seedName = np.seedName; vic.pid = np.id; vic.attr = ratingsOf(np); vic.injured = false; vic.yellow = 0;
			cpuSubs--;
			hurtText = `${was || "Their man"} is hurt: ${opp.short} bring on ${np.name}.`;
			setTimeout(() => { caption("Substitution", "sub", np.name, `${opp.short} · off: ${was || "injured"}`, 1); subBoard(1, vic); }, 2600);
			logEvent(1, "sub", `${np.name} on for ${was || "the injured man"}`);
		}
		const extra = [ card ? `${card}${who}.` : `Foul${who}.`, warned ? `A last warning for ${off.name || "him"}.` : "", red ? `${off.team === 0 ? "You're" : `${opp.short} are`} down to ${team(off.team).length - 1} men.` : "", hurtText ].filter(Boolean).join(" ");
		if (card) { logEvent(off.team, red ? "red" : "yellow", `${off.name || "Player"}${red ? ` (${card.toLowerCase()})` : ""}`); }
		if (card) { caption(red ? (card.startsWith("Second") ? "Second yellow" : "Red card") : "Yellow card", red ? "red" : "yellow", off.name || (off.team === 0 ? "You" : opp.short), `${off.team === 0 ? "You" : opp.short} · ${minuteNow()}'`, off.team); }
		if (inBox) { logEvent(t, "pen", `Penalty won by ${vic.name || "Player"}`); }
		// A soft one (obstruction rather than a kick) is an indirect free kick.
		if (inBox) { awardPenalty(t, vic); } else { awardFreeKick(t, vic, { indirect: !card && !behind && Math.random() < 0.15, spot: how.spot }); }
		if (red) { sendOff(off, card.startsWith("Second") ? "r2" : "red"); feelNote(off, "red"); } else if (card) { startCardShow(off, "yellow"); feelNote(off, "yel"); } else if (warned) { refWarnShow(off); }
		if (serious && players.includes(vic)) {
			// The kick waits for the stretcher.
			const sp = setPiece, w = freeze;
			startStretcher(vic, () => { if (sp && players.includes(sp.taker)) { freeze = Math.max(freeze, Math.min(w, 45)); } });
		}
		$("announce").textContent = `${inBox ? "Penalty" : "Free kick"} to ${t === 0 ? "you" : opp.name}. ${extra}`;
		if (card || hurt) { showFoulNote(extra, t); }
		const crowded = !serious && (inBox || red) && typeof refCrowd === "function" && refCrowd(off, red ? { x: off.x, y: off.y } : at);   // they surround the referee (42b)
		if (typeof flareUp === "function" && !serious && !crowded) { flareUp(off, vic, behind, card); }   // sometimes it boils over
		updateSubsBtn();
	}

	// Animated card confrontation & sent-off walk-off to the tunnel.
	// The player is removed from `players` immediately so match rules/AI stay exact, while `redWalkers`
	// keeps rendering and animating him as the referee shows the card and he trudges off down the tunnel.
	let redWalkers = [], cardShow = null;
	function startCardShow (p, kind = "yellow") {
		if (!p || bulkSim) { return; }
		const red = kind === "red" || kind === "r2";
		cardShow = { p, kind, red, t: 0, dur: red ? 110 : 70 };
	}
	function resetRedWalkers () { redWalkers = []; cardShow = null; }
	function stepRedWalkers () {
		if (cardShow) {
			cardShow.t++;
			if (cardShow.t >= cardShow.dur) { cardShow = null; }
		}
		if (!redWalkers.length) { return; }
		const txBase = typeof TUNNEL_X === "number" ? TUNNEL_X : FW / 2;
		const tyBase = typeof TUNNEL_Y === "number" ? TUNNEL_Y : FH + 48;
		const keep = [];
		for (const w of redWalkers) {
			const p = w.p;
			w.t++;
			if (p.headHands > 0) { p.headHands--; }
			if (p.moan > 0) { p.moan--; }
			if (w.t < 95) {
				// Phase 1: stunned / protesting as the referee shows the red card.
				p.vx *= 0.78; p.vy *= 0.78;
				p.sulk = Math.min(0.65, (p.sulk || 0) + 0.04);
				if (typeof officials3 !== "undefined" && officials3[0]) {
					const ref = officials3[0];
					p.dir = turnToward(p.dir, Math.atan2(ref.y - p.y, ref.x - p.x), 0.16);
				}
				if (w.t === 35 && p.headHands <= 0) { p.headHands = 70; }
			} else {
				// Phase 2: long lonely trudge down the tunnel with head dropped.
				p.sulk = Math.min(1, (p.sulk || 0) + 0.05);
				if (p.headHands <= 0 && w.t % 110 === 0) { p.headHands = 65; }
				const atGate = Math.abs(p.x - txBase) < 16 && p.y > FH - 10;
				const tx = txBase + (atGate ? 0 : clamp(p.x - txBase, -10, 10));
				const ty = atGate ? tyBase : FH - 4;
				const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
				const spd = BASE_SPD * 0.28;
				p.vx += (dx / d * spd - p.vx) * 0.14;
				p.vy += (dy / d * spd - p.vy) * 0.14;
				p.x += p.vx; p.y += p.vy;
				if (Math.hypot(p.vx, p.vy) > 0.15) { p.dir = turnToward(p.dir, Math.atan2(p.vy, p.vx), 0.14); }
			}
			const v = Math.hypot(p.vx || 0, p.vy || 0);
			p.runAmt = (p.runAmt || 0) + (Math.min(1, v / BASE_SPD) - (p.runAmt || 0)) * 0.15;
			p.stride = (p.stride || 0) + Math.PI * 2 * (0.95 + 0.5 * v) / 60 * clamp(v / 0.4, 0, 1);
			p.idlePh = (p.idlePh || 0) + 0.028;
			if (!(p.y >= FH + 34 && Math.abs(p.x - txBase) < 34) && w.t < 700) { keep.push(w); }
		}
		redWalkers = keep;
	}

	// Off he goes: out of the match, and his side plays on a man short.
	function sendOff (p, kind = "red") {
		const i = players.indexOf(p);
		if (i < 0) { return; }
		const cur = players[ctrl];
		if (ball.owner === p) { ball.owner = null; }
		if (receiver === p) { receiver = null; }
		players.splice(i, 1);
		lastPass = { from: null, to: null };
		dismissed.push([ p.team, p.idx ]);
		ctrl = players.indexOf(cur);
		if (ctrl < 0) {   // it was the man you had: take the nearest teammate to the ball
			const mates = outfield(0);
			ctrl = players.indexOf(ball ? mates.reduce((a, b) => (dist(a, ball) < dist(b, ball) ? a : b)) : mates[0]);
		}
		if (!bulkSim) {
			p.vx = 0; p.vy = 0; p.sulk = 0.4; p.moan = 70; p.headHands = 85; p.celebA = 0; p.celebK = 0; p.kneel = 0; p.fall = 0; p.tunnelGone = false;
			redWalkers.push({ p, t: 0, kind });
			startCardShow(p, kind);
			// Nearby teammates react in disbelief.
			for (const q of team(p.team).filter(q => q.role !== "gk").sort((a, b) => dist(a, p) - dist(b, p)).slice(0, 2)) { q.moan = 60; }
			if (p.team === homeSide) { groan(); } else { roar(0.65); }
		}
		burst(p.x, p.y, "Sent off");
	}

