	/* ---------- the assistant's word at half time ----------
	   With the assistant on, the half-time card carries up to two tips from him, read off the first-half numbers
	   the card shows (tackles, passing, shots, possession, the score) and his tired men: the most pressing first.
	   Only words: the choices stay with you, on the card's own buttons. */
	const TIPS = { TACKLES: 1, PASS_PCT: 0.75, PASS_GAP: 0.12, MIN_PASSES: 5, SHOTS_GAP: 3, POSS: 40, MAX: 2 };
	// s: { tackles, oppTackles, passes, completed, oppPasses, oppCompleted, shots, oppShots, poss (your %), goals, oppGoals }
	// ctx: { tackleKey, passKey (the labels the game shows for them), tired: [ names of your men out on their feet ] }
	function coachTips (s, ctx = {}) {
		const tk = ctx.tackleKey || "A", pk = ctx.passKey || "S", tips = [];
		const acc = s.passes ? s.completed / s.passes : null, theirs = s.oppPasses ? s.oppCompleted / s.oppPasses : null;
		if (s.tackles <= TIPS.TACKLES && s.tackles < s.oppTackles) { tips.push(`We've won ${s.tackles} tackle${s.tackles === 1 ? "" : "s"}. Close their man down sooner (hold ${tk}) instead of waiting.`); }
		if (s.passes >= TIPS.MIN_PASSES && (acc < TIPS.PASS_PCT || (theirs !== null && theirs - acc >= TIPS.PASS_GAP))) { tips.push(`We keep giving the ball away (${Math.round(100 * acc)}% of our passes found a man). Play the simple pass (${pk}) to the nearest man.`); }
		if (s.oppShots >= s.shots + TIPS.SHOTS_GAP || s.poss <= TIPS.POSS) { tips.push("They're getting too much of the ball near our goal. Try a Deep line, or set the Tactic to Defensive, and stay tight."); }
		if (s.goals < s.oppGoals) { tips.push("We're behind. Set the Tactic to Attacking and get more men forward."); }
		if (ctx.tired && ctx.tired.length) { tips.push(`${ctx.tired[0]} is out on his feet. Bring on fresh legs (Substitutions).`); }
		if (s.goals > s.oppGoals) { tips.push("We're ahead. Keep the ball, keep a Normal line, and give them nothing."); }
		return tips.length ? tips.slice(0, TIPS.MAX) : [ "Good half. Keep doing the same." ];
	}
	// The first half's numbers, yours against theirs (the same as the card's stats: 35 matchStats).
	function halfNumbers () {
		const tot = possFrames[0] + possFrames[1], [ h, a ] = score;
		return {
			tackles: stats.tackles + (stats.aiTackles || 0), oppTackles: oppStats.tackles, passes: stats.passes, completed: stats.completed,
			oppPasses: oppStats.passes, oppCompleted: oppStats.completed, shots: stats.shots, oppShots: oppStats.shots,
			poss: tot ? Math.round(100 * possFrames[0] / tot) : 50, goals: h, oppGoals: a
		};
	}
	// On the half-time card, under its words (only in a match you play, with the assistant on).
	function renderCoachTips () {
		const old = $("htTips");
		if (old) { old.remove(); }
		if (assistMode === "off" || state !== "half" || tut || watchFix || mode === "tutorial" || mode === "corners") { return []; }
		const K = HOWTO[howScheme] || HOWTO.keys;
		const tired = team(0).filter(p => p.name && p.role !== "gk" && staOf(p) < TIRED_STA).sort((p, q) => staOf(p) - staOf(q)).map(p => p.name);
		const tips = coachTips(halfNumbers(), { tackleKey: K.tackle, passKey: K.pass, tired });
		const box = el("span", "coach-tips");
		box.id = "htTips";
		box.append(el("b", "", "Assistant:"));
		for (const t of tips) { box.append(el("span", "tip", t)); }
		ovText.append(box);
		return tips;
	}
	queueMicrotask(() => { if (window.__ff) { Object.assign(window.__ff, { coachTips, renderCoachTips, halfNumbers }); } });
