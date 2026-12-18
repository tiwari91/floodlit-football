	/* ---------- the crowd at its moments ----------
	   What the stands do at the match's moments, on top of the crowd bed (37) and the crowd and the players (37c):
	   a big "ooooh" round the ground for a near miss; a swell that rises as the home side carries the ball into the
	   final third and on into the box; whistles at the referee for a decision against the home side (a card, a
	   penalty to the visitors, an offside flag, a goal taken away by VAR); and "You don't know what you're doing"
	   from your own fans when you take off a favourite, or a man having a good game, while level or behind. Further
	   down: cheers, boos and standing ovations for changes; the away fans' block and its songs; a big match (derby,
	   final, title decider); and the gate, how full and loud the ground is.
	   All of it is sound, the mood line under the score and the 3D fans: nothing here touches the match. Its own
	   random numbers (c4rnd) are used for its sounds, so the game's own sequence, which the match draws on, is the
	   same with all this on or off (the crowd test checks it: the same seed gives the same score). */
	const C4 = { OOH_GAP: 60 * 5, BUILD_GAP: 60 * 10, REF_GAP: 60 * 9, SUB_GAP: 60 * 8 };
	let c4 = null, crowd4Off = false;   // crowd4Off: a test switch (the same match with all of this left out)
	function resetCrowd4 () {
		c4 = { log: [], oohAt: -1e9, buildAt: -1e9, buildStage: 0, build: 0, refAt: -1e9, seenLog: 0, seenOff: [ 0, 0 ], subAt: -1e9, angry: 0, verdict: null, ovation: null, big: undefined, tifoForce: null, score: null, due: [], awayHush: -1e9, gate: null };
		if (typeof tally === "object" && tally && tally.offsides) { c4.seenOff = tally.offsides.slice(); }
	}
	resetCrowd4();
	// Its own random numbers (mulberry32), and its sounds made with them: the shared sound helpers (voices, sing,
	// noiseBurst) draw on Math.random, which the match draws on too.
	let c4seed = 0x2545f491;
	const c4rnd = () => { c4seed = (c4seed + 0x6D2B79F5) >>> 0; let t = c4seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
	// The noise buffers (37, noise) are made once each with Math.random and kept: one made here first would leave the
	// game's own first use of it (and the numbers it draws) out. So the ones made here are kept apart, lent to the
	// shared cache only while these sounds are made.
	const C4BUFS = {};
	function c4quiet (fn) {
		const r = Math.random, lent = [];
		for (const k in C4BUFS) { if (!bufs[k]) { bufs[k] = C4BUFS[k]; lent.push(k); } }
		const had = new Set(Object.keys(bufs));
		Math.random = c4rnd;
		try { return fn(); } finally {
			Math.random = r;
			for (const k of Object.keys(bufs)) { if (!had.has(k)) { C4BUFS[k] = bufs[k]; delete bufs[k]; } }
			for (const k of lent) { if (bufs[k] === C4BUFS[k]) { delete bufs[k]; } }
		}
	}
	const c4Live = () => !!c4 && !crowd4Off && !bulkSim && !tut && !shoot && mode !== "tutorial";
	const c4Sound = () => soundOn && !!audio && !bulkSim;
	const c4Note = (kind, o = {}) => { c4.log = [ ...c4.log, { kind, at: frame, min: minuteNow(), ...o } ].slice(-30); };
	// A line on the mood strip under the score for a few seconds (the strip 37c's boos use): the crowd, in words.
	// team: whose side it is about (0 yours: the strip's own colour; 1 theirs).
	function c4Say (text, team, secs = 4) { if (feel) { feel.call = { text, team, until: frame + 60 * secs }; } }
	const c4Loud = () => (typeof crowdGateLoud === "function" ? crowdGateLoud() : 1);   // how full the ground is (C5)

	// The ooooh: the whole ground draws breath as it goes wide or over, rising and falling away; loudest from the end
	// of the side that nearly scored. kind "near" from the crowd's reactions (37).
	function crowdMoment (kind, t) {
		if (!c4Live() || !(t === 0 || t === 1)) { return; }
		if (kind === "near" && frame - c4.oohAt > C4.OOH_GAP) {
			c4.oohAt = frame; c4Note("ooh", { team: t, snd: c4Sound() });
			crowdMood.ooh = 1; crowdMood.excite = Math.min(1, crowdMood.excite + 0.3);
			if (c4Sound()) { c4quiet(() => bigOoh(t === homeSide)); }
		}
	}
	function bigOoh (home) {
		const at = audio.currentTime + 0.04, pan = home ? -0.25 : 0.4, k = c4Loud() * (home ? 1 : 0.7);
		voices(at, 7, 180, 285, 1.1, 0.022 * k, 760, pan);           // "ooo..." up
		voices(at + 0.95, 7, 285, 195, 1.4, 0.019 * k, 700, pan);    // "...ooh" and away
		voices(at + 0.1, 5, 120, 160, 2.1, 0.012 * k, 520, -pan);    // the rest of the ground, lower
		noiseBurst("brown", at, 2.4, 0.09 * k, "bandpass", 280, 620, 1.1, pan);
		noiseBurst("pink", at + 0.2, 1.8, 0.035 * k, "bandpass", 500, 900, 1.2, pan);
	}
	// The build-up: the home side with the ball in the final third (stage 1), then in or by the box (stage 2): a swell
	// from the stands, louder in the box; the 3D fans come up on their seats with it (build, eased, for 43).
	function buildStage4 () {
		const o = ball && ball.owner;
		if (!o || o.team !== homeSide || state !== "play" || freeze > 0) { return 0; }
		const inBox = Math.abs(ball.x - attackX(o.team)) < FMT.box + 30 && Math.abs(ball.y - FH / 2) < FH * 0.32;
		return inBox ? 2 : rel(o.team, ball.x) > FW * 0.67 ? 1 : 0;
	}
	function buildSwell (stage) {
		const at = audio.currentTime + 0.03, pan = -0.25, k = c4Loud() * (stage === 2 ? 1.35 : 0.85);
		voices(at, 6, 200, stage === 2 ? 360 : 300, stage === 2 ? 1.5 : 2.2, 0.014 * k, 950, pan);
		noiseBurst("pink", at, stage === 2 ? 1.8 : 2.4, 0.05 * k, "bandpass", 520, stage === 2 ? 1500 : 1100, 0.6, pan);
	}
	// A decision against the home side: shrill whistles from all round the ground, and boos from the home end.
	function refWhistles (why) {
		const at = audio.currentTime + 0.05, k = c4Loud() * (why === "pen" || why === "var" || why === "red" ? 1.3 : 1);
		for (let i = 0; i < 14; i++) {
			const o = audio.createOscillator(), wg = audio.createGain(), s0 = at + Math.random() * 1.6, f = 2100 + Math.random() * 1300, len = 0.5 + Math.random() * 0.6;
			o.type = "sine"; o.frequency.setValueAtTime(f, s0); o.frequency.linearRampToValueAtTime(f * (1.08 + Math.random() * 0.1), s0 + len * 0.4); o.frequency.linearRampToValueAtTime(f * 0.94, s0 + len);
			wg.gain.setValueAtTime(0.0001, s0); wg.gain.linearRampToValueAtTime(0.007 * k, s0 + 0.05); wg.gain.exponentialRampToValueAtTime(0.0001, s0 + len);
			o.connect(wg); connectPan(wg, (Math.random() - 0.5) * 1.2); o.start(s0); o.stop(s0 + len + 0.05);
		}
		voices(at + 0.2, 6, 150, 126, 1.7, 0.016 * k, 520, -0.25);
		noiseBurst("brown", at + 0.2, 1.8, 0.05 * k, "lowpass", 420, 260, 0.7, -0.25);
	}
	const REF_WORDS = { card: "Whistles at the referee for that card", red: "The home fans can't believe it: whistles all round", pen: "Whistles and boos as the penalty is given", offside: "Whistles at the flag", var: "Fury in the stands: VAR takes the goal away" };
	// Each simulation step: the build-up, and the referee's decisions read off the match log and the offside count.
	function crowd4Tick () {
		if (!c4) { return; }
		if (matchLog.length < c4.seenLog) { c4.seenLog = 0; }
		const off = tally && tally.offsides, homeOff = off ? off[homeSide] : 0;
		if (!c4Live() || !score) { c4.seenLog = matchLog.length; if (off) { c4.seenOff[0] = off[0]; c4.seenOff[1] = off[1]; } return; }
		crowd4Goals();
		const st = buildStage4();
		if (st === 0) { c4.buildStage = 0; } else if (st > c4.buildStage) {
			const fresh = c4.buildStage === 0;
			c4.buildStage = st;
			if (!fresh || frame - c4.buildAt > C4.BUILD_GAP) { c4.buildAt = frame; c4Note("build", { stage: st, snd: c4Sound() && crowdHush <= 0 }); if (c4Sound() && crowdHush <= 0) { c4quiet(() => buildSwell(st)); } }
		}
		c4.build += ((c4.buildStage ? 0.35 + 0.25 * c4.buildStage : 0) - c4.build) * (c4.buildStage ? 0.03 : 0.015);
		if (c4.angry > 0) { c4.angry--; }
		// The referee: what went against the home side since the last step.
		let why = null;
		for (let i = c4.seenLog; i < matchLog.length; i++) {
			const e = matchLog[i];
			if ((e.kind === "yellow" || e.kind === "red") && e.team === homeSide) { why = e.kind === "red" ? "red" : why || "card"; }
			else if (e.kind === "pen" && e.team === 1 - homeSide) { why = "pen"; }
			else if (e.kind === "var" && e.team === homeSide) { why = "var"; }
		}
		c4.seenLog = matchLog.length;
		if (off) {
			if (homeOff > c4.seenOff[homeSide]) { why = why || "offside"; }
			c4.seenOff[0] = off[0]; c4.seenOff[1] = off[1];   // (copied in place: this runs every step)
		}
		if (why && frame - c4.refAt > C4.REF_GAP) {
			c4.refAt = frame; c4.angry = 60 * 3; c4Note("ref", { why, snd: c4Sound() });
			c4Say(REF_WORDS[why], homeSide, 4);
			crowdMood.excite = Math.min(1, crowdMood.excite + 0.4);
			if (c4Sound()) { c4quiet(() => refWhistles(why)); }
		}
	}
	// For the 3D stands (43): how far up they come for the moment, 0 to 1 (an attack building, anger at the referee).
	const crowd4Excite = () => (c4 && !crowd4Off ? Math.max(c4.build, c4.angry > 0 ? 0.7 : 0, c4.ovation && c4.ovation.home && frame < c4.ovation.until ? 0.85 : 0) : 0);

	// Your change, as your own fans see it. A crowd favourite: the captain, a lad from the academy (in the first team,
	// or with five games this season), the club's top scorer this season (four or more), or a man whose name they sang today. Taking off a favourite,
	// or a man having a good game (scored, or rated 7.2 or more by the stands), while level or behind and before the
	// last few minutes: "You don't know what you're doing" from your end.
	function crowdFav (key) {
		const pl = typeof clubPlayer === "function" ? clubPlayer(key) : null;
		if (!pl || !league || !league.club || (leagueMatch && leagueMatch.intl)) { return null; }
		const c = league.club, all = [ ...c.squad, ...c.bench ];
		if (typeof clubCaptain === "function" && clubCaptain(c) === pl) { return "captain"; }
		const r = feel && feel.by.get(`0|${key}`);
		if (r && r.named > 0) { return "sung"; }
		if (pl.academy && ((pl.apps || 0) >= 5 || (typeof roleOf === "function" && /key|first/.test(roleOf(pl, c))))) { return "academy"; }
		const top = all.reduce((a, b) => ((b.goals || 0) > (a ? a.goals || 0 : -1) ? b : a), null);
		if (top === pl && (pl.goals || 0) >= 4) { return "scorer"; }
		return null;
	}
	function crowdGoodGame (t, key) {
		const r = feel && feel.by.get(`${t}|${key}`);
		return !!r && !feelPoor(r) && (r.goals > 0 || feelRating(r) >= 7.2);
	}
	// "You don't know what you're doing": a few voices start it, the whole end takes it up, twice over.
	const DKWYD = { notes: [ 7, 7, 7, 9, 7, 5, 4, 2, 0 ], rhythm: [ 1, 1, 1, 1, 1, 1, 1, 1, 2 ] };
	function dkwydChant (end) {
		const at = audio.currentTime + 0.4, pan = endPan(end), g = 0.034 * c4Loud() * (end ? 0.8 : 1) * fansIn(end);
		const tune = { root: 57 + (end ? 2 : 0), notes: DKWYD.notes, rhythm: DKWYD.rhythm, beat: 0.24, wave: "sawtooth" };
		let t = at;
		t += sing(t, tune, 0, tune.notes.length, 3, g * 0.7, pan) + 0.25;
		t += sing(t, tune, 0, tune.notes.length, 7, g, pan) + 0.2;
		for (let c = 0; c < 4; c++) { clap1(t + c * 0.3, g * 1.4, pan); }
	}
	// The sounds of a change. A cheer for a favourite coming on: a rising shout from your end and a ripple of claps.
	function favCheer (end) {
		const at = audio.currentTime + 0.1, pan = endPan(end), k = c4Loud() * fansIn(end) * (end ? 0.8 : 1);
		voices(at, 6, 240, 330, 1.4, 0.018 * k, 1100, pan);
		noiseBurst("pink", at, 1.8, 0.07 * k, "bandpass", 700, 1250, 0.6, pan);
		for (let c = 0; c < 26; c++) { clap1(at + 0.3 + Math.random() * 2.2, 0.05 * k, pan + (Math.random() - 0.5) * 0.6); }
	}
	// Boos for the decision: long and low from your end, a few whistles.
	function subBoos (end) {
		const at = audio.currentTime + 0.05, pan = endPan(end), k = c4Loud() * fansIn(end) * (end ? 0.8 : 1);
		for (let i = 0; i < 2; i++) { voices(at + i * 0.5, 6, 148 - i * 6, 122, 1.7, 0.016 * k, 520, pan + (i - 0.5) * 0.2); }
		noiseBurst("brown", at, 2, 0.05 * k, "lowpass", 420, 260, 0.7, pan);
	}
	// The whole ground on its feet for a hero going off: claps over five seconds or more, cheers through them.
	function ovationSound (end, home) {
		const at = audio.currentTime + 0.3, pan = endPan(end), k = c4Loud() * (home ? 1 : 0.7);
		for (let c = 0; c < 140; c++) { const u = Math.random(); clap1(at + u * 5.5, 0.055 * k * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.1))), (home ? 0 : pan) + (Math.random() - 0.5) * 1.4); }
		voices(at + 0.2, 6, 250, 310, 2.4, 0.016 * k, 1050, pan);
		voices(at + 2.4, 5, 290, 250, 2.2, 0.012 * k, 950, -pan);
		noiseBurst("pink", at, 5, 0.06 * k, "bandpass", 650, 900, 0.5, pan);
	}
	// Called for each of your changes (30, makeSub), with the man going off and the man coming on (a squad player).
	// The man going off: a favourite (not on a bad night: 37c's boos have him) taken off while level or behind, or a
	// man having a good game while level or behind, before the last five minutes: "You don't know what you're doing"
	// (C1); a favourite taken off unless you are two up or it is the last five minutes: boos first. The man coming on:
	// a favourite gets a cheer. Returns what the crowd did.
	function crowdAtSub (outName, outKey, inPl, hurt) {
		if (!c4Live() || hurt || !score) { return null; }
		return c4quiet(() => {
			const end = feelEnd(0), diff = score[0] - score[1], min = minuteNow(), d = league && league.drama;
			const r = feel && feel.by.get(`0|${outKey}`), fav = r && feelPoor(r) ? null : crowdFav(outKey), good = crowdGoodGame(0, outKey);
			const inKey = inPl ? keyOf(inPl) : null, favOn = inKey ? crowdFav(inKey) : null;
			let did = null;
			if (fav && diff < 2 && min < 85) {
				did = "boo"; c4Note("subBoo", { name: outName, why: fav, end, snd: c4Sound() });
				c4.verdict = { key: outKey, at: frame };
				c4Say(`Boos as ${shortName({ name: outName })} goes off`, 0, 4);
				// (18k's boos from an unhappy crowd for a key man may already be playing: then no second boo)
				if (c4Sound() && !(d && Number.isFinite(d.fans) && d.fans < 55)) { subBoos(end); }
			}
			if ((fav || good) && diff <= 0 && min < 85 && frame - c4.subAt > C4.SUB_GAP) {
				c4.subAt = frame; c4Note("dkwyd", { name: outName, why: fav || "good", end, snd: c4Sound() });
				c4.verdict = { key: outKey, at: frame };
				c4Say("♪ \"You don't know what you're doing\"", 0, 5);
				if (c4Sound()) { dkwydChant(end); }
				did = "dkwyd";
			}
			if (favOn) {
				c4Note("favOn", { name: inPl.name, why: favOn, end, snd: c4Sound() });
				if (!did) { c4Say(`Cheers as ${shortName(inPl)} comes on`, 1, 4); }
				const m = crowdMood, side = end === 0 ? "home" : "away"; m[side] = Math.max(m[side], 0.55);
				if (c4Sound()) { favCheer(end); }
				did = did || "cheer";
			}
			return did;
		});
	}
	// A hero going off (scored, or rated 7.6 or more by the stands), either side: a standing ovation. For the home
	// side's man the whole ground stands and claps (43); for the visitors' man his own end does, and the rest clap.
	// Called as he starts the walk off (30, startSubWalk), after the usual applause.
	function crowdOvation (p, key) {
		if (!c4Live() || !p || !(p.team === 0 || p.team === 1)) { return false; }
		const r = feel && feel.by.get(`${p.team}|${key}`);
		if (!r || feelPoor(r) || !(r.goals > 0 || feelRating(r) >= 7.6)) { return false; }
		return c4quiet(() => {
			const end = feelEnd(p.team), home = p.team === homeSide, boo = c4.verdict && c4.verdict.key === key && frame - c4.verdict.at < 60 * 3;
			c4.ovation = { end, home, until: frame + 60 * 6 };
			c4Note("ovation", { name: p.name, team: p.team, end, snd: c4Sound() });
			c4Say(boo ? `Applause for ${shortName(p)}, boos for the change` : `Standing ovation for ${shortName(p)}`, p.team === 0 ? 1 : 0, 5);
			if (typeof feelChant3D === "function") { feelChant3D(end, "clap", 0.8, 0.9); }   // his end claps him off on one beat (not loud enough to count as a roar, 37c)
			const m = crowdMood, side = end === 0 ? "home" : "away"; m[side] = Math.max(m[side], 0.7);
			if (c4Sound()) { ovationSound(end, home); }
			return true;
		});
	}

	// A big match, as the stands see it: a derby, a final (a continental or international final), or a title decider
	// (a league game in the last five rounds between two of the top three, both within three points of the top).
	// For the tifo (43b) and how full and loud the ground is (C5). Worked out once a match; bigMatchTest (a test hook)
	// can set it.
	let bigMatchOverride;
	function bigMatch () {
		if (bigMatchOverride !== undefined) { return bigMatchOverride; }
		if (c4 && c4.big !== undefined) { return c4.big; }
		let big = null;
		const lm = mode === "league" ? leagueMatch : null;
		if (lm && league) {
			if (lm.label && /\bFinal\b/.test(lm.label)) { big = "final"; }
			else if (!lm.intl && derbyOf(0, lm.opp)) { big = "derby"; }
			else if (!lm.cont && !lm.intl && Array.isArray(league.fixtures) && league.fixtures.length - league.round <= 5 && typeof standings === "function") {
				const rows = standings(), at = id => rows.findIndex(r => r.id === id), me = at(0), them = at(lm.opp), top = rows[0] ? rows[0].pts : 0;
				if (me >= 0 && them >= 0 && me < 3 && them < 3 && top - rows[me].pts <= 3 && top - rows[them].pts <= 3) { big = "title"; }
			}
		}
		if (c4) { c4.big = big; }
		return big;
	}
	const BIG_WORDS = { derby: "Derby day", final: "Cup final", title: "Title decider" };
	// What the 3D stands are built for (40 rebuilds the stadium when it changes): the size of the match, how full.
	const crowdBuildKey = () => `${bigMatch() || ""}${crowdGate().share.toFixed(2)}`;

	/* The away end: a small, loud block of the visitors' fans in their colours, in the corner of the end behind the
	   right-hand goal (43b, awayBlockPlan; the whole end for a final on a neutral ground). Their goal: they go wild and
	   sing while the rest of the ground is silent (the home end's hush is 27's). A home goal: they sit down and go
	   quiet (their songs a fifth as loud for a while), and the home end sings "You're not singing any more" at them. */
	function c4chant (loud, away, kind) {   // a chant from 37, its sound from these random numbers; 37's own record of what was sung kept as it was
		const lc = lastChant.slice(), cl = chantLog;
		try { c4quiet(() => chant(loud, away, kind)); } finally { lastChant[0] = lc[0]; lastChant[1] = lc[1]; chantLog = cl; }
	}
	const NSAM = { notes: [ 4, 4, 7, 7, 9, 7, 4 ], rhythm: [ 1, 1, 1, 1, 1, 1, 3 ] };
	function notSinging (end) {
		const at = audio.currentTime + 0.1, pan = endPan(end), g = 0.034 * c4Loud() * fansIn(end) * (end ? 0.8 : 1);
		const tune = { root: 59, notes: NSAM.notes, rhythm: NSAM.rhythm, beat: 0.26, wave: "sawtooth" };
		let t = at;
		for (let k = 0; k < 2; k++) { t += sing(t, tune, 0, tune.notes.length, k ? 7 : 4, g * (k ? 1 : 0.75), pan) + 0.3; }
	}
	function crowd4Goals () {
		if (!c4.score) { c4.score = score.slice(); }
		for (const t of [ 0, 1 ]) {
			if (score[t] < c4.score[t]) { c4.score[t] = score[t]; }   // (a goal taken away)
			if (score[t] > c4.score[t]) {
				c4.score[t] = score[t];
				if (t === homeSide) {
					c4.awayHush = frame + 60 * 45; c4Note("awayQuiet");
					if (feel) { feel.chant[1] = null; }
					c4.due.push({ n: 60 * 7, kind: "notSinging" });
				} else {
					c4Note("awayParty");
					c4.due.push({ n: 80, kind: "awayParty" });
				}
			}
		}
		if (!c4.due.length) { return; }
		let ready = false;
		for (const d of c4.due) { d.n--; if (d.n <= 0) { ready = true; } }
		if (!ready) { return; }
		const now = c4.due.filter(d => d.n <= 0);
		c4.due = c4.due.filter(d => d.n > 0);
		for (const d of now) {
			if (d.kind === "awayParty") {
				c4Say("Only the away end is singing", 1 - homeSide, 5); c4Note("awaySing", { snd: c4Sound() });
				if (c4Sound()) { c4chant(1.15, true, "party"); } else if (typeof feelChant3D === "function") { feelChant3D(1, "party", 0.84); }
			} else if (d.kind === "notSinging" && (state === "play" || state === "goal")) {
				c4Say("♪ \"You're not singing any more\"", homeSide, 5); c4Note("notSinging", { snd: c4Sound() });
				if (c4Sound()) { c4quiet(() => notSinging(0)); }
				if (typeof feelChant3D === "function") { feelChant3D(0, "call", 0.8); }   // the home end points and sings (not loud enough to count as a roar)
			}
		}
	}
	// A chant's loudness from an end (37, chant): the away end hushed after a home goal; the size of the crowd (C5).
	const crowdChantGain = end => (c4 && !crowd4Off && end === 1 && frame < c4.awayHush ? 0.2 : 1) * c4Loud();
	// The away fans held down in 3D while hushed (43).
	const crowd4AwayDown = () => !!c4 && !crowd4Off && frame < c4.awayHush;

	/* How many come: the share of the ground filled, from the home club's size (36, the ground's own fill), the
	   visitors (a big club brings more), the competition (a friendly draws far fewer; a continental night, a knockout
	   round more; an international) and the stakes (late in the season, a side near the top or the bottom draws more;
	   a mid-table game with nothing on it, fewer). A big match (a derby, a final, a title decider) is a sell-out.
	   The ground holds about 12,000 (a small club's), 30,000 or 55,000 (a big club's). The 3D stands are filled to the
	   share (43), and the crowd's noise and songs are as loud as it is full (37, 37d). Nothing in the match itself
	   changes: home advantage stays as it was. gateTest (a test hook) sets the share. */
	const GATE_CAP = { small: 12000, mid: 30000, big: 55000 };
	let gateOverride;
	function crowdGate () {
		if (c4 && c4.gate && gateOverride === undefined) { return c4.gate; }
		const lm = mode === "league" ? leagueMatch : null, host = lm && typeof hostOf === "function" ? hostOf(lm) : YOU;
		const vis = lm ? (lm.home || lm.neutral ? TEAMS[lm.opp] : YOU) || {} : opp || {};
		const base = clamp(0.42 + ((host && host.str) || 3) * 0.11, 0.45, 1), size = ((host && host.str) || 3) <= 1.6 ? "small" : ((host && host.str) || 3) < 3.9 ? "mid" : "big";
		const big = bigMatch();
		let share = base + 0.05 * (((vis && vis.str) || 3) - 3), why = "";
		if (!lm) { share *= 0.6; why = "friendly"; }
		else if (lm.cont) { share += /Group/.test(lm.label || "") ? 0.08 : 0.15; }
		else if (lm.intl) { share += lm.intl.fr ? -0.1 : 0.1; }
		else if (league && Array.isArray(league.fixtures) && league.fixtures.length - league.round <= 6 && typeof standings === "function") {
			const rows = standings(), n = rows.length, at = id => rows.findIndex(r => r.id === id), me = at(0), them = at(lm.opp), near = i => i >= 0 && (i < 3 || i >= n - 3);
			if (near(me) || near(them)) { share += 0.08; why = "stakes"; } else if (me > 5 && them > 5) { share -= 0.08; why = "nothing on it"; }
		}
		if (big) { share = 1; why = big; }
		if (gateOverride !== undefined) { share = gateOverride; }
		share = clamp(share, 0.3, 1);
		const h = [ ...String((host && (host.ground || host.name)) || "ground") ].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483647, 13);
		const cap = Math.round(GATE_CAP[size] * (0.85 + 0.3 * ((h % 1000) / 1000)) / 100) * 100;
		const g = { share, cap, n: Math.round(share * cap / 10) * 10, full: share >= 0.98, size, why, big };
		if (c4 && gateOverride === undefined) { c4.gate = g; }
		return g;
	}
	// The 3D stands' fill (43) and how loud the crowd is for its size: a full ground at full voice, a third-full one
	// at about two thirds of it.
	const crowdGateFill = () => crowdGate().share;
	function crowdGateLoud () { const s = crowdGate().share; return 0.5 + 0.5 * s; }
	// For the line-ups card (45): the crowd.
	const crowdGateLine = () => { const g = crowdGate(); return g.full ? `Sell-out · ${g.n.toLocaleString("en-GB")}` : `Attendance ${g.n.toLocaleString("en-GB")}`; };
