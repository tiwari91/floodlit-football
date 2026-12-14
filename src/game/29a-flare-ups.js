	/* ---------- flare-ups ----------
	   After a bad foul, a hot-head on the fouled side can go looking for the man who did it. They
	   square up and push, a couple from each side pile in, teammates pull them apart and the referee
	   steps in: a yellow for both, or a red for violent conduct when two hot-heads go at it. Rare:
	   at most one a match, and most matches have none. p.flare counts the frames down for the
	   figures (face off and push in 3D, a red ring in 2D); p.flareGather draws teammates in. */
	let flareLog = null;   // the match log of the last flare-up: one a match
	const FLARE_T = 170;
	const FLARE_BASE = 0.38;   // per bad foul at average tempers: measured over 300 autopilot matches to give about one match in seven
	// In the test mode they only happen when a check asks (forced, or flaresLive set), so no other check is upset by one.
	let flaresLive = !/[?&]test\b/.test(location.search);
	const flareStats = { fouls: 0, tackles: 0, chances: 0, flares: 0 };   // counted for the rate check in the tests
	// The chance a bad foul boils over, from the two tempers (the man fouled's hot-headed teammate and the fouler).
	// w: how bad it was (a bad foul 1, any other foul 0.5, a crunching tackle that won the ball 0.25).
	const flareChance = (mateT, offT, w = 1) => FLARE_BASE * w * (mateT + offT) / 110;
	const flareWeight = (behind, card, tackle) => (behind || card ? 1 : tackle ? 0.25 : 0.5);
	function flareUp (off, vic, behind, card, o = {}) {
		if (!off || !vic || bulkSim || tut || (typeof shoot !== "undefined" && shoot) || !players.includes(off)) { return null; }
		if (!o.force) { if (o.tackle) { flareStats.tackles++; } else { flareStats.fouls++; } }
		if (!o.force && flareLog === matchLog) { return null; }
		const rnd = o.rnd || Math.random;
		// The fouled side's nearest hot-head: the victim himself if he's on his feet, else the closest of the rest.
		const mates = team(vic.team).filter(p => p !== off && p.role !== "gk" && players.includes(p)).sort((a, b) => dist(a, off) - dist(b, off)).slice(0, 3);
		const mate = mates.slice().sort((a, b) => temperOf(b) - temperOf(a))[0];
		if (!mate) { return null; }
		if (!o.force) { flareStats.chances++; }
		if (!o.force && !flaresLive) { return null; }
		const derbyK = typeof isDerby === "function" && isDerby() ? 1.8 : 1;   // a derby boils over more easily
		if (!o.force && rnd() > derbyK * flareChance(temperOf(mate), temperOf(off), flareWeight(behind, card, o.tackle))) { return null; }
		if (!o.force) { flareStats.flares++; }
		flareLog = matchLog;
		const pair = [ mate, off ];
		for (const [ a, b ] of [ pair, pair.slice().reverse() ]) { a.flare = FLARE_T; a.flareWith = b; a.flareGather = null; }
		const mid = { x: (mate.x + off.x) / 2, y: (mate.y + off.y) / 2 };
		for (const t of [ 0, 1 ]) {
			team(t).filter(p => !pair.includes(p) && p.role !== "gk").sort((a, b) => dist(a, mid) - dist(b, mid)).slice(0, 2).forEach(p => { p.flareGather = mid; p.flare = FLARE_T; p.flareWith = null; });
		}
		// The referee: both booked, or a red for the one who threw the push when both have tempers.
		const bothHot = temperOf(mate) >= 75 && temperOf(off) >= 75, violent = bothHot && rnd() < 0.35;
		const booked = [], sent = [];
		const book = p => {
			const mark = kind => { if (p.team === 0 && p.name && leagueMatch) { matchCards.push({ id: keyOf(p), name: p.name, kind }); } };
			if (p.role === "gk") { return; }
			if (violent && p === mate && team(p.team).length - 1 >= (N === 11 ? 7 : 3)) { sent.push(p); mark("r"); logEvent(p.team, "red", `${p.name || "Player"} (violent conduct)`); return; }
			if (p === off && card) { return; }   // already booked for the foul
			p.yellow = (p.yellow || 0) + 1;
			if (p.yellow >= 2 && team(p.team).length - 1 >= (N === 11 ? 7 : 3)) { sent.push(p); mark("r2"); logEvent(p.team, "red", `${p.name || "Player"} (second yellow)`); return; }
			booked.push(p); mark("y"); logEvent(p.team, "yellow", `${p.name || "Player"}`);
		};
		if (!o.noCards) { book(mate); book(off); }
		const nm = p => p.name || (p.team === 0 ? "your man" : `their No. ${p.num}`);
		const line = sent.length
			? `${nm(mate)} shoves ${nm(off)} and the referee shows him red for violent conduct.`
			: `${nm(mate)} and ${nm(off)} go head to head. Teammates pull them apart and the referee books ${booked.length === 2 ? "both of them" : booked.length ? nm(booked[0]) : "nobody, this time"}.`;
		if (typeof commWait !== "undefined") { commWait = { kind: "flare", n: nm(mate), m: nm(off), team: mate.team, until: performance.now() + 14000 }; }
		if (typeof caption === "function") { setTimeout(() => { if (state === "play" || state === "paused") { caption(sent.length ? "Red card" : "Flare-up", sent.length ? "red" : "yellow", `${nm(mate)} and ${nm(off)}`, sent.length ? "Violent conduct" : "Pushing and shoving", mate.team); } }, 1800); }
		$("announce").textContent = line;
		for (const p of sent) { if (players.includes(p)) { sendOff(p, p.yellow >= 2 ? "r2" : "red"); feelNote(p, "red"); } }
		if (!sent.length && booked.length && typeof startCardShow === "function") { startCardShow(booked[0], "yellow"); }
		return { mate, off, booked, sent, line };
	}
	// A crunching tackle that wins the ball clean can still start one: the man on the floor doesn't think it was clean.
	function flareTackle (p) {
		if (!p || state !== "play" || !players.includes(p)) { return null; }
		const vic = team(1 - p.team).filter(q => q.role !== "gk").sort((a, b) => dist(a, p) - dist(b, p))[0];
		return vic && dist(vic, p) < 60 ? flareUp(p, vic, false, "", { tackle: true }) : null;
	}
	// In a flare-up the flare-up walks him, not the match: the match leaves him alone (27). The man on the ball
	// and the one you control play on, and so does a man a loose pass is meant for: the match runs him onto it (27),
	// and walking him to the flare-up as well moved him twice in a frame, his feet twice as fast as his legs.
	function inFlare (p) { return p.flare > 0 && p.role !== "gk" && ball.owner !== p && !(p.team === 0 && players.indexOf(p) === ctrl) && !((p === receiver || p === ball.intended) && !ball.owner); }
	// Each frame: the two face off and lean in; the others drift toward them. Called from the commentary tick.
	// The step is also his speed, so his legs walk at the pace he really moves.
	function flareTick () {
		for (const p of players) {
			if (!(p.flare > 0)) { continue; }
			p.flare--;
			const w = p.flareWith, g = p.flareGather, mine = inFlare(p);
			let mx = 0, my = 0, a = null;
			if (w && players.includes(w)) {
				const d = dist(p, w), k = Math.min(1.2, (d - 16) / 2);
				a = Math.atan2(w.y - p.y, w.x - p.x);
				if (d > 16) { mx = Math.cos(a) * k; my = Math.sin(a) * k; }
			} else if (g) {
				const d = Math.hypot(g.x - p.x, g.y - p.y);
				a = Math.atan2(g.y - p.y, g.x - p.x);
				if (d > 34) { mx = Math.cos(a) * 0.9; my = Math.sin(a) * 0.9; }
			}
			// He stops at a shoulder's width from anyone (the players keep 26 apart): walking on into a man who
			// pushes him back is running on the spot.
			const nx = p.x + mx, ny = p.y + my;
			if (players.some(q => q !== p && Math.hypot(q.x - nx, q.y - ny) < 27 && Math.hypot(q.x - nx, q.y - ny) < dist(q, p))) { mx = my = 0; }
			if (mine && a !== null && !isDown(p)) { p.dir = a; p.x += mx; p.y += my; p.vx = mx; p.vy = my; }   // on the grass, he gets up first
			if (p.flare <= 0) { p.flareWith = null; p.flareGather = null; }
		}
	}
