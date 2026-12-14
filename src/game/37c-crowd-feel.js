	/* ---------- the crowd and the players ----------
	   Both ends watch every man, theirs and the other side's. A running mark for each (feelRating: goals and
	   tackles up, passes given away, misses, a mistake that led to a goal and cards down) says who is having a
	   bad game: when he next gets the ball, or goes off, his own end boos him and the other end jeers (an
	   ironic cheer as he goes off), never more than every few seconds and at most a few times a match. A
	   man having a great game gets his name sung. Late in a heavy defeat the losing side's fans start for the
	   exits: seats empty in the 3D stands (43) and that end goes quiet. Effects on the players are small:
	   booing costs your man a point or two of morale (more for the young and the low, less for the old and the
	   captain), a loud home crowd lifts the home side a little, and fans leaving early costs a point after the
	   match. The back page (18k) carries it. */
	const FEEL = { BOO_GAP: 60 * 40, ANY_GAP: 60 * 12, MAX_BOOS: 3, POOR: 5.7, GREAT: 7.9, NAME_GAP: 60 * 30, MORALE_CAP: 4 };
	let feel = null;
	function resetFeel () {
		feel = { by: new Map(), lastBoo: -1e9, lastName: -1e9, leave: [ 0, 0 ], log: [], boos: [ 0, 0 ], loud: [ 0, 0 ], lastErr: [ null, null ], chant: [ null, null ], beat: [ 0, 0 ], lvl: [ 0, 0 ], nameNow: "" };
	}
	resetFeel();
	const feelEnd = t => (t === homeSide ? 0 : 1);   // the end that follows team t: 0 the home end (and the main stand), 1 the away end
	const feelKeyOf = p => `${p.team}|${p.team === 0 ? keyOf(p) : p.name}`;   // (the visitors' men by name: a sub takes over the figure)
	function feelOf (p, key = null) {
		const k = key ? `${p.team}|${key}` : feelKeyOf(p);
		let r = feel.by.get(k);
		if (!r) { r = { k, team: p.team, name: p.name || "", mis: 0, miss: 0, big: 0, err: 0, red: 0, yel: 0, goals: 0, tack: 0, boos: 0, lastBoo: -1e9, named: 0, morale: 0 }; feel.by.set(k, r); }
		if (!key && p.name) { r.name = p.name; }
		return r;
	}
	// His match so far, out of 10, as the stands see it.
	function feelRating (r) {
		const s = score ? score[r.team] - score[1 - r.team] : 0;
		return 6.6 + 1.1 * r.goals + 0.12 * Math.min(8, r.tack) - 0.25 * Math.max(0, r.mis - 1) - 0.3 * r.miss - 0.6 * r.big - 1.2 * r.err - 1.6 * r.red - 0.4 * r.yel + clamp(s * 0.12, -0.4, 0.4);
	}
	const feelPoor = r => !!r && (r.red > 0 || r.err > 0 || feelRating(r) < FEEL.POOR);
	const feelLive = () => !!feel && !bulkSim && !tut && !shoot && mode !== "tutorial";
	// Something he did: mis (a pass the other side won), miss (a clear miss), big (one from close range),
	// err (a mistake that led to a goal, or an own goal), red, yel, goal, tackle.
	function feelNote (p, kind) {
		if (!feelLive() || !p || !(p.team === 0 || p.team === 1)) { return; }
		const r = feelOf(p);
		if (kind in r) { r[kind]++; }
		if (kind === "goals") { r.nameDue = frame; }
		if (kind === "red") { feelBoo(p, "red"); }
	}
	// He has the ball: a man having a bad game hears it from the stands.
	function feelTouch (p) {
		if (!feelLive() || state !== "play" || !p || !p.name) { return; }
		const r = feel.by.get(feelKeyOf(p));
		if (feelPoor(r)) { feelBoo(p, "touch"); }
	}
	// Lost the ball in his own half: if the other side scores from it in the next ten seconds, that was his mistake.
	function feelLost (p, t) { if (feelLive() && p && p.team === t && rel(t, p.x) < FW * 0.4) { feel.lastErr[t] = { p, at: frame }; } }
	function feelGoal (scorer, by) {
		if (!feelLive()) { return; }
		const c = 1 - scorer, e = feel.lastErr[c];
		if (by && by.team === c) { feelNote(by, "err"); }   // an own goal
		else if (e && frame - e.at < 600 && players.includes(e.p)) { feelNote(e.p, "err"); }
		if (by && by.team === scorer && by.name) { feelNote(by, "goals"); }
		feel.lastErr = [ null, null ];
	}
	// The boo: his own end boos, the other end whistles and jeers. why: touch, red, sub.
	function feelBoo (p, why) {
		const r = feelOf(p), end = feelEnd(p.team);
		if (r.boos >= FEEL.MAX_BOOS + (why === "touch" ? 0 : 1) || frame - r.lastBoo < (why === "touch" ? FEEL.BOO_GAP : 60 * 4) || frame - feel.lastBoo < (why === "touch" ? FEEL.ANY_GAP : why === "red" ? 0 : 60 * 3)) { return false; }
		r.boos++; r.lastBoo = frame; feel.lastBoo = frame; feel.boos[end]++;
		const nm = p.name || (p.team === 0 ? "Your man" : `Their No. ${p.num}`);
		feel.log = [ ...feel.log, { kind: why === "sub" ? "ironic" : "boo", why, team: p.team, end, name: nm, at: frame, rating: Math.round(feelRating(r) * 10) / 10 } ].slice(-20);
		fanBoo(end, why === "red" ? 1.2 : 0.9);
		if (why === "sub") { ironicCheer(1 - end, 1); } else { fanJeer(1 - end, why === "red" ? 1.2 : 0.8); }
		// The stands: his own end sinks, arms folded and heads shaking; the other end is up for a moment.
		const m = crowdMood, own = end === 0 ? "home" : "away", oth = end === 0 ? "away" : "home";
		m[own] = Math.min(m[own], -0.45); m[oth] = Math.max(m[oth], 0.35);
		if (!commentary(why === "sub" ? "ironic" : why === "red" ? "booRed" : "boo", { n: shortName(p) }, p.team)) { /* a line is already up: the burst says it */ }
		// (said on the scoreboard's mood line, not as words floating over the pitch where they cover the names)
		if (why !== "red") { feel.call = { text: `${why === "sub" ? "Ironic cheers" : "Boos"} for ${shortName(p)}`, team: p.team, until: frame + 60 * 4 }; }
		feelMorale(p, r);
		swing(p.team, -0.015);   // it rattles the side a little
		return true;
	}
	// Your man, booed: a point or two off his morale. Young or already low: more; thirty and over, or the captain: less.
	function feelMorale (p, r) {
		if (p.team !== 0 || !leagueMatch || leagueMatch.intl || !league || !league.club) { return 0; }
		const sq = matchSquad(), pl = sq ? findPl([ ...sq.squad, ...sq.bench ], keyOf(p)) : null;
		if (!pl || !Number.isFinite(pl.morale)) { return 0; }
		const d = feelMoraleHit(pl, typeof clubCaptain === "function" && clubCaptain(league.club) === pl);
		const take = Math.min(d, FEEL.MORALE_CAP - r.morale);
		if (take <= 0) { return 0; }
		r.morale += take; pl.morale = clamp(pl.morale - take, 5, 100);
		return take;
	}
	function feelMoraleHit (pl, captain) {
		let k = 2;
		if ((pl.age || 25) <= 21) { k *= 1.5; } else if ((pl.age || 25) >= 30) { k *= 0.6; }
		if ((pl.morale ?? 70) < 45) { k *= 1.3; }
		if (captain) { k *= 0.5; }
		return clamp(Math.round(k), 1, 3);
	}
	// Coming off: a man having a bad game goes to boos and ironic cheers instead of applause. True if so.
	function feelSubOff (p, key) {
		if (!feelLive()) { return false; }
		const r = feel.by.get(`${p.team}|${key}`);
		if (!feelPoor(r)) { return false; }
		const was = p.name; p.name = r.name || was;
		const done = feelBoo(p, "sub");
		p.name = was;
		return done;
	}
	const feelPoorKey = (t, key) => !!feel && feelPoor(feel.by.get(`${t}|${key}`));

	// The match ticks on: the scorers' and stars' names sung, and the fans of a side well beaten going home.
	function feelTick () {
		if (!feelLive() || state !== "play") { return; }
		if (freeze <= 0 && crowdHush <= 0 && frame - feel.lastName > FEEL.NAME_GAP) {
			// A name to sing: a goal not yet sung (from a few seconds after the restart), or a great game.
			let best = null;
			for (const r of feel.by.values()) {
				if (r.named >= 3 || !players.some(q => q.team === r.team && q.name === r.name)) { continue; }
				const due = (r.goals > r.named && frame - (r.nameDue || 0) > 60 * 4) || (r.named === 0 && feelRating(r) >= FEEL.GREAT);
				if (due && (!best || feelRating(r) > feelRating(best))) { best = r; }
			}
			if (best) { feelNameChant(best); }
		}
		if (frame % 30 === 0) {
			const min = minuteNow();
			for (const end of [ 0, 1 ]) {
				const t = end === 0 ? homeSide : 1 - homeSide, tgt = leaveTarget(end, score[1 - t] - score[t], min, feel.boos[end]);
				if (tgt > feel.leave[end]) {
					const was = feel.leave[end];
					feel.leave[end] += (tgt - feel.leave[end]) * 0.08;
					if (was < 0.04 && feel.leave[end] >= 0.04) {
						const who = end === 0 ? (homeSide === 0 ? "Your fans" : `${opp.short}'s fans`) : homeSide === 0 ? `The ${opp.short} fans` : "Your travelling fans";
						feel.log = [ ...feel.log, { kind: "leave", end, team: t, at: frame, min } ].slice(-20);
						if (!commentary("leaving", { n: end === 0 ? "home" : "away" }, t)) { toast(`${who} head for the exits`, t === 0 ? "#de4f5a" : "#f2b52e"); }
					}
				}
			}
		}
	}
	// How many of an end have gone, 0 to about a half: three down from the 75th minute, four from the 70th, five
	// from the 65th, more the worse it gets. The home end goes sooner if it has been booing its own; the
	// travelling fans have come a long way and mostly stay.
	function leaveTarget (end, down, min, booed = 0) {
		if (down < 3) { return 0; }
		const start = 75 - 5 * Math.min(2, down - 3);
		if (min < start) { return 0; }
		let f = (0.14 + 0.08 * Math.min(3, down - 3)) * clamp((min - start + 3) / 12, 0.25, 1.3);
		f *= end === 0 ? 1 + 0.2 * Math.min(3, booed) : 0.55;
		return clamp(f, 0, 0.55);
	}
	const fansIn = end => 1 - 0.85 * (feel ? feel.leave[end] : 0);   // how much of an end is still there, for its sound
	function feelNameChant (r) {
		const away = feelEnd(r.team) === 1;
		r.named++; feel.lastName = frame;
		feel.nameNow = String(r.name).split(" ").pop();
		feel.log = [ ...feel.log, { kind: "name", team: r.team, end: away ? 1 : 0, name: r.name, at: frame } ].slice(-20);
		chant(0.9 + 0.2 * Math.min(2, r.goals), away, "name");
		const p = players.find(q => q.team === r.team && q.name === r.name);
		if (!commentary("namechant", { n: feel.nameNow }, r.team)) { toast(`♪ ${away ? "The away end" : "The home end"} sings ${feel.nameNow}'s name`, r.team === 0 ? "#7fd49b" : "#f2b52e"); }
		if (p && r.team === 0 && leagueMatch && !leagueMatch.intl) {   // it lifts him a little
			const sq = matchSquad(), pl = sq ? findPl([ ...sq.squad, ...sq.bench ], keyOf(p)) : null;
			if (pl && Number.isFinite(pl.morale) && !r.lifted) { r.lifted = true; pl.morale = clamp(pl.morale + 1, 5, 100); }
		}
	}
	// A chant from an end, for the 3D fans: what they do and the beat they do it on (43).
	const CHANT_LEN = { clap: 7, call: 6.5, swell: 5.5, song: 11, party: 6.5, name: 7 };
	function feelChant3D (end, kind, loud, tempo = 1) {
		if (!feel) { return; }
		const beat = { clap: 0.42 / tempo, call: 0.6 / tempo, swell: 2.4, song: 0.5 / tempo, party: 0.54 / tempo, name: 0.6 / tempo }[kind] || 0.5;
		feel.chant[end] = { kind, until: performance.now() + (CHANT_LEN[kind] || 6) * 1000, beat, lvl: clamp(0.55 + 0.35 * loud, 0.5, 1) };
		if (!bulkSim && loud >= 0.85) { feel.loud[end]++; }   // (a loud one: the side on top, or roared on)
		if (end === 0 && loud >= 0.9 && state === "play" && !tut && !shoot) { swing(homeSide, 0.012 * fansIn(0)); }   // a loud home end lifts its side
	}
	const CHANT_POSE = { clap: 0, song: 1, call: 2, name: 2, swell: 3, party: 4 };
	// Each frame: the ends' chant levels eased in and out, their beats running on (the same for every fan in an end,
	// so they move together), and how many have left.
	function feelStands3D (k) {
		if (!feel) { return [ 0, 0, 0, 0 ]; }
		const now = performance.now(), out = [ 0, 0, 0, 0 ];
		for (const end of [ 0, 1 ]) {
			// In open play only a singing section joins in (a low level: 43 takes the share of the end from it); the whole
			// end goes with it for a goal, the party after one, or a moment that has them up (a save, a big tackle).
			const c = feel.chant[end];
			const md = typeof crowdMood === "object" && crowdMood ? Math.max(0, end === 0 ? crowdMood.home : crowdMood.away) : 0;
			const big = c && c.kind === "party" ? 1 : clamp(md * 1.6, 0, 1);
			const on = c && now < c.until && (state === "play" || state === "goal" || state === "half") ? c.lvl * fansIn(end) * (0.4 + 0.6 * big) : 0;
			feel.lvl[end] += (on - feel.lvl[end]) * Math.min(1, k * (on > feel.lvl[end] ? 3 : 1.2));
			if (c) { feel.beat[end] = (feel.beat[end] + k * Math.PI * 2 / c.beat) % (Math.PI * 64); }
			out[end] = feel.lvl[end]; out[end + 2] = c ? CHANT_POSE[c.kind] ?? 0 : 0;
		}
		return out;
	}
	// After the match (18e): fans leaving costs the side a point of morale (two if half the end went), a
	// loud home crowd all match gives one; the lines for the back page.
	function feelAfterMatch (played) {
		if (!feel || feel.done || !league || !league.club || (leagueMatch && leagueMatch.intl)) { return []; }
		feel.done = true;   // (once a match: a result simulated without a match set up after it finds nothing here)
		const c = league.club, all = [ ...c.squad, ...c.bench ].filter(pl => pl && playedIn(played, pl)), lines = [], mine = feelEnd(0), home = homeSide === 0;
		const left = feel.leave[mine];
		if (left >= 0.08) {
			const d = left >= 0.3 ? 2 : 1;
			for (const pl of all) { pl.morale = clamp(pl.morale - d, 5, 100); }
			lines.push(`${left >= 0.3 ? "Thousands" : "Hundreds"} of ${home ? "home" : "travelling"} fans left before the end.`);
		} else if (home && feel.loud[0] >= 4 && score[0] >= score[1]) {
			for (const pl of all) { pl.morale = clamp(pl.morale + 1, 5, 100); }
			lines.push("The home crowd sang all match, and the players fed off it.");
		}
		const booed = [ ...feel.by.values() ].filter(r => r.team === 0 && r.boos > 0).sort((a, b) => b.boos - a.boos);
		if (booed.length) { lines.push(`${booed.map(r => r.name).slice(0, 2).join(" and ")} ${booed.length > 1 ? "were" : "was"} booed by ${home ? "the home" : "your own"} fans.`); }
		const sung = [ ...feel.by.values() ].filter(r => r.team === 0 && r.named > 0).sort((a, b) => b.named - a.named)[0];
		if (sung) { lines.push(`The fans sang ${sung.name}'s name.`); }
		feel.report = { lines, left, booed: booed.map(r => r.name), at: league.round };
		return lines;
	}
	const feelPaper = () => (feel && feel.report && league && feel.report.at === league.round ? feel.report : null);

	// The sounds. An end's boo: low voices, long, from where that end stands (home left, away right).
	const endPan = end => (end === 0 ? -0.3 : 0.5);
	function fanBoo (end, g) {
		if (!soundOn || !audio || bulkSim) { return; }
		const at = audio.currentTime + 0.05, pan = endPan(end), k = g * fansIn(end) * (end ? 0.75 : 1);
		for (let i = 0; i < 2; i++) { voices(at + i * 0.4, 5, 150 - i * 8, 122, 1.6, 0.015 * k, 520, pan + (i - 0.5) * 0.2); }
		noiseBurst("brown", at, 1.8, 0.05 * k, "lowpass", 420, 260, 0.7, pan);
	}
	// The other end: whistles and a mocking "whey" that rises.
	function fanJeer (end, g) {
		if (!soundOn || !audio || bulkSim) { return; }
		const at = audio.currentTime + 0.25, pan = endPan(end), k = g * fansIn(end) * (end ? 0.75 : 1);
		voices(at, 5, 210, 330, 0.9, 0.011 * k, 1100, pan);
		for (let i = 0; i < 5; i++) {
			const o = audio.createOscillator(), wg = audio.createGain(), s0 = at + Math.random() * 0.8, f = 2300 + Math.random() * 900;
			o.type = "sine"; o.frequency.setValueAtTime(f, s0); o.frequency.linearRampToValueAtTime(f * 1.15, s0 + 0.3); o.frequency.linearRampToValueAtTime(f * 0.95, s0 + 0.7);
			wg.gain.setValueAtTime(0.0001, s0); wg.gain.linearRampToValueAtTime(0.006 * k, s0 + 0.05); wg.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.8);
			o.connect(wg); connectPan(wg, pan + (Math.random() - 0.5) * 0.3); o.start(s0); o.stop(s0 + 0.85);
		}
	}
	// "Wheyyy": a big sarcastic cheer and slow, mocking claps.
	function ironicCheer (end, g) {
		if (!soundOn || !audio || bulkSim) { return; }
		const at = audio.currentTime + 0.3, pan = endPan(end), k = g * fansIn(end) * (end ? 0.8 : 1);
		voices(at, 6, 230, 380, 1.5, 0.014 * k, 1150, pan);
		noiseBurst("pink", at, 1.6, 0.06 * k, "bandpass", 700, 1200, 0.6, pan);
		for (let i = 0; i < 6; i++) { noiseBurst("white", at + 1.2 + i * 0.6, 0.08, 0.05 * k, "bandpass", 1700, 1600, 0.9, pan); }
	}
	// A man's name: a few voices call it (one note a syllable), the whole end answers "hey!", four times over.
	function nameChant (t, g, pan, tempo, shift, fans, away) {
		const nm = (feel && feel.nameNow) || "", syl = clamp((nm.toLowerCase().match(/[aeiouy]+/g) || [ 1, 1 ]).length, 2, 4);
		const beat = 0.3 / tempo, root = (away ? 57 : 55) + shift;
		const call = { root, notes: [ 7, 7, 4, 0 ].slice(4 - syl), rhythm: [ 1, 1, 1, 2 ].slice(4 - syl), beat, wave: "sawtooth" };
		let at = t;
		for (let k = 0; k < 4; k++) {
			at += sing(at, call, 0, syl, fans.n, g * (1 + k * 0.08), pan) + 0.1;
			for (let c = 0; c < 3; c++) { noiseBurst("white", at + c * beat, 0.08, g * 1.6, "bandpass", 1800, 1600, 0.9, pan); }
			hey(at + 2 * beat, g * 1.2, pan, fans, 240);
			at += 3 * beat + 0.3;
		}
	}
