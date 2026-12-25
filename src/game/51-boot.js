	/* ---------- boot ---------- */
	function start (saved) {
		const d = store.get("ff-diff"), l = store.get("ff-len"), s = store.get("ff-sound"), f = store.get("ff-fmt");
		if (f && FORMATS[f]) { fmtSel.value = f; }
		for (const fk of Object.keys(SHAPES)) { const v = store.get("ff-shape-" + fk); if (v && (SHAPES[fk][v] || v === "auto")) { shapePref[fk] = v; } }
		if (d && DIFF[d]) { diffSel.value = d; diff = DIFF[d]; }
		const sw = store.get("ff-weather"), sg = store.get("ff-ground"), ss = store.get("ff-style"), spr = store.get("ff-press");
		if (ss && STYLES[ss]) { styleSel.value = ss; }
		if (spr && PRESSES[spr]) { pressSel.value = spr; }
		{ const ln = store.get("ff-line"), tk = store.get("ff-tackling"); if (ln && LINES[ln]) { $("line").value = ln; } if (tk && TACKLING[tk]) { $("tackling").value = tk; } }
		const asw = store.get("ff-autoswitch");
		if (asw && AUTO_SWITCH[asw]) { autoSwitchSel.value = asw; autoSwitchMode = asw; }
		if (sw && WEATHER[sw]) { weatherSel.value = sw; }
		if (sg && SURFACES[sg]) { groundSel.value = sg; }
		if (l && [ ...lenSel.options ].some(o => o.value === l)) { lenSel.value = l; }
		if (s === "0") { soundOn = false; soundBtn.textContent = "Sound off"; soundBtn.setAttribute("aria-pressed", "false"); }
		if (store.get("ff-offside") === "0") { offsideRule = false; $("offsideBtn").textContent = "Offside off"; $("offsideBtn").setAttribute("aria-pressed", "false"); }
		minimapOn = store.get("ff-map") !== "0";   // the radar is on unless turned off $("mapBtn").textContent = minimapOn ? "Minimap on" : "Minimap off"; $("mapBtn").setAttribute("aria-pressed", String(minimapOn));
		if (store.get("ff-hints") === "0") { hintsOn = false; $("hintsBtn").textContent = "Hints off"; $("hintsBtn").setAttribute("aria-pressed", "false"); }
		if (typeof initMusicSettings === "function") { initMusicSettings(); }   // music volume and which track plays next
		if (typeof initVoice === "function") { initVoice(); }   // the commentator's voice: off in the test mode
		if (store.get("ff-music") === "0") { musicOn = false; $("musicBtn").textContent = "Music off"; $("musicBtn").setAttribute("aria-pressed", "false"); }
		{ const g = store.get("ff-gfx"); if (g && GFX3[g]) { setGfx(g); } else { setGfx("auto"); } }   // Auto until a level is picked
		if (store.get("ff-contrast") === "1") { highContrast = true; $("contrastBtn").textContent = "Kit contrast on"; $("contrastBtn").setAttribute("aria-pressed", "true"); }

		try {
			const saved = JSON.parse(store.get("ff-league") || "null");
			if (validLeague(saved)) { league = ensureClub(saved); }
			// A save from the old eight-club league: bring your squad into the new division.
			else if (saved && saved.club) { league = null; newSeason(saved.fmt || fmtSel.value, saved.club); }
		} catch (e) { league = null; }
		mode = store.get("ff-mode") === "friendly" ? "friendly" : "league";
		applyLevel();
		$("modeLeague").setAttribute("aria-pressed", String(mode === "league"));
		$("modeFriendly").setAttribute("aria-pressed", String(mode === "friendly"));
		diffSel.disabled = weatherSel.disabled = groundSel.disabled = mode === "league";
		if (mode === "league" && !league) { store.set("ff-pick-due", "1"); newSeason(fmtSel.value); }   // a brand-new career: choose your club first (18b)
		if (league && typeof honourAgreed === "function") { honourAgreed(); }

		newMatch();
		showIntro();
		renderLeague();
		freeze = 0;
		if (saved && Array.isArray(saved.score) && typeof saved.timeLeft === "number" && saved.timeLeft > 0) {
			score = saved.score.slice(0, 2).map(Number);
			if (saved.matchLen > 0) { matchLen = saved.matchLen; }
			timeLeft = Math.min(saved.timeLeft, matchLen);
			freeze = KICKOFF_FREEZE;
			state = "paused";
			showOverlay("Paused", "Your match is where you left it.", "Resume");
			pauseBtn.textContent = "Resume";
		} else {
			restoreLive();
		}
		resize();
		renderHud();
		requestAnimationFrame(t => { last = t; loop(t); });
		renderModeBadge();
		renderShapes();
		connectLeagueStore();
		if (typeof openFirstPick === "function") { openFirstPick(); }   // a new career: choose your club (18b)
	}

	// Test hook (only with ?test in the URL): lets a headless harness step the sim and read it.
	if (/[?&]test\b/.test(location.search)) {
		window.__ff = {
			get state () { return state; }, set state (v) { state = v; }, set goalTimer (v) { goalTimer = v; }, set hold (v) { testHold = !!v; }, get frame () { return frame; }, get ctrl () { return ctrl; }, get players () { return players; }, get style () { return style; }, attackX, awardFreeKick, roomAhead, layOffTarget,
			get ball () { return ball; }, get score () { return score; }, get possFrames () { return possFrames; }, get possTeam () { return possTeam; },
			get goalTimer () { return goalTimer; }, get timeLeft () { return timeLeft; }, set timeLeft (v) { timeLeft = v; }, get freeze () { return freeze; }, get FW () { return FW; }, get FH () { return FH; }, get GOAL_T () { return GOAL_T; }, get GOAL_B () { return GOAL_B; }, woodworkHit, celebPlan, faceCell: faceCell3D, headInfo () { return { ear: EAR3, fade: FACE_FADE3, pale: FACE_PALE3, centre: HEAD_C3, styles: HAIR_STYLES3 }; }, recvKind, gainBallTest (p) { gainBall(p); }, get matchLen () { return matchLen; },
			get manualLock () { return manualLock; }, get receiver () { return receiver; }, get cond () { return cond; }, get celeb () { return typeof celeb === "undefined" ? null : celeb; },
			get autoSwitchMode () { return autoSwitchMode; }, set autoSwitchMode (v) { autoSwitchMode = v; autoSwitchSel.value = v; },
			get assistMode () { return assistMode; }, setAssist, assistRun, get lastDeal () { return lastDeal; }, valueOf, ovrNow, windowOpen,
			offerJobs, takeJob, yourStr, managerRep, repStr, applyFor, startWatch, endWatch, matchSquad, declineJob, get YOU () { return YOU; }, get TEAMS () { return TEAMS; },
			agentApproaches, agreeApproach, honourAgreed, renderSimChip, moveAbroad, takeOffer, assistShortlist, assistBuy, scoutShortlist, bestOffer, inheritSetup, keyContracts, contractAlerts, roleOf, slotsFor, renderAssistNote, assistRenewAnyway, retireVeterans, renewDeal, benchReact, get tlc () { return tlc; }, set tlcLast (v) { tlcLast = v; }, divisionName, applyForeignLeague, commitFoul, board, halfTime, toast, staffReact, get staff3 () { return staff3; }, get setPiece () { return setPiece; }, simulateMineTest () { simulateMine(); }, ensureClub, validLeague: typeof validLeague === "function" ? validLeague : null, get mode () { return mode; }, finishTutorialTest () { if (!tut) { return false; } tut.step = TUT.length - 1; nextTutStep(); return true; },
			get autoHold () { return autoHold; }, set autoHold (v) { autoHold = v; },
			get charging () { return charging; }, get passCharge () { return passCharge; }, get meterRect () { return meterRect; }, get drawMs () { return drawMs; }, get drawn () { return drawn; }, frameDue, get scale () { return scale; }, get kits () { return KITS; }, get stats () { return stats; }, get oppStats () { return oppStats; }, get steerAt () { return steerAt; }, set steerAt (v) { steerAt = v; }, set possTeam (v) { possTeam = v; },
			set steerSwitchDone (v) { steerSwitchDone = !!v; },
			get lastSwitchKind () { return lastSwitchKind; }, get line () { return line; }, get tackling () { return tackling; }, setLine (t, v) { line[t] = v; }, setTackling (t, v) { tackling[t] = v; }, set lastSwitchKind (v) { lastSwitchKind = v; }, get setPiece () { return setPiece; },
			get G3 () { return G3; }, get matchLog () { return matchLog; }, get league () { return league; }, driOf, phyOf, ovrOf, holdMul, phyD, driD, ratingsOf, genPlayer, ensurePlayer, simSeasonTest () { simulateSeason(); }, simSeasonAllTest () { simulateSeason(true); }, balanceTest () { const sl = slotsFor(league.fmt), avg = a => a.reduce((t, v) => t + v, 0) / a.length; const you = avg(sl.map(i => ovrOf(league.club.squad[i]))); const all = [], per = league.members.filter(id => id !== 0).map(id => { const sq = cpuSquad(id, getStr(id)); all.push(...sq.map(ovrOf)); return avg(sl.map(i => ovrOf(sq[i]))); }); all.sort((a, b) => b - a); return { season: league.season, you, lg: avg(per), max: all[0], top5: all.slice(0, 5).join("/") }; }, nextSeasonTest () { if (seasonDone()) { newSeason(league.fmt); newMatch(); renderLeague(); } }, renderLeagueTest () { renderLeague(); }, get crowdHush () { return crowdHush; }, get crowdHeat () { return crowdHeat; }, renderLineupTest () { renderLineup(); }, crowdReactTest (k, t) { crowdReactImpl(k, t); }, get shoot () { return shoot; }, cornerTest (att, top = true) { if (state !== "play") { return; } freeze = 0; awardCorner(att, att === 1, top); }, get cornerPlan () { return cornerPlan; },
			fkTest (t, x, y, indirect = false) { if (state !== "play") { return; } freeze = 0; const v = outfield(t).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; v.x = x; v.y = y; awardFreeKick(t, v, { indirect }); },
			penTest (t) { if (state !== "play") { return; } freeze = 0; awardPenalty(t, outfield(t)[0]); },
			throwTest (t, x, top) { if (state !== "play") { return; } freeze = 0; awardThrow(t, x, top); },
			goalKickTest (def) { if (state !== "play") { return; } freeze = 0; awardGoalKick(def, def === 0); },
			liftTest () { const p = ball.owner; if (p) { liftShot(p); } },
			offsideTest (d, t = 1) {
				if (state !== "play") { return; }
				freeze = 0; setPiece = null;
				const c = outfield(t).find(p => p.role === "mid"), f = outfield(t).find(p => p.role === "fwd");
				c.x = t === 1 ? FW * 0.62 : FW * 0.38; c.y = FH / 2; c.vx = c.vy = 0; c.kickCd = 0; ball.owner = c; syncOwnedBall();
				for (const q of outfield(1 - t)) { q.vx = q.vy = 0; }
				const line = offsideLine(t);
				f.x = t === 0 ? line + d : FW - (line + d); f.y = clamp(FH / 2 + 90, 20, FH - 20); f.vx = f.vy = 0;
				for (const q of outfield(1 - t)) { if (Math.hypot(q.x - f.x, q.y - f.y) < 60 || Math.hypot(q.x - c.x, q.y - c.y) < 60) { q.y = clamp(q.y + (q.y < FH / 2 ? -140 : 140), 20, FH - 20); } }
				passTo(c, f);
				return f;
			},
			get restartWalk () { return restartWalk; }, get review () { return review; }, get cpuSubs () { return cpuSubs; }, get surge () { return surge; }, get pressI () { return press; }, get styleI () { return style; }, get cpuTacBase () { return cpuTacBase; }, saveLive, teamShapeInfo, formBonus, get lastRatings () { return lastRatings; }, get stretcher () { return stretcher; }, injureTest (t, serious) { const v = outfield(t).find(p => !p.injured); const o = outfield(1 - t)[0]; if (v && o) { tackling[1 - t] = "hard"; const r = Math.random; Math.random = () => 0.01; try { commitFoul(o, v, true); } finally { Math.random = r; } } return v; }, staOf, get offside () { return offside; }, get deadBall () { return deadBall; }, get tally () { return tally; }, get freezeKind () { return freezeKind; }, fkDist () { return fkDist(); }, simExtra () { return { tally, poss: possFrames.slice() }; }, get setPieceKind () { return setPiece ? setPiece.kind : null; }, get gfxLevel () { return gfxLevel; }, get gfxAuto () { return gfxAuto; }, gfxAutoTick, setGfx, get dynScale () { return DYN3.s; }, get dyn () { return DYN3; }, dynSet (v) { DYN3.s = v; DYN3.at = performance.now(); resize3D(); }, dynTick3D, get lightAsk () { return lightAsk; }, lightAskTest () { showLightAsk(); }, lightAskTick, get musicBar () { return music ? music.bar : -1; }, get audioState () { return audio ? audio.state : "none"; }, get replayOn () { return replayOn(); }, get replay () { return replay; }, get recFrames () { return rec.n; }, REPLAY_AT, REPLAY_FR, GOAL_CELEB, get lastCaption () { return lastCaption; }, get lastCommentary () { return lastCommentary; }, get lastColour () { return lastColour; }, moment, commReset () { commAt = -1e9; commRecent = []; },
			// Pose one player on a spare figure, n frames in a row, right now (no simulation step in between).
			// The same as he is drawn in a match, one picture a simulation step: his facing eased, the lean from how he
			// speeds up, brakes and turns, his boots held where they land (poseFigure3D). Call once after each step.
			saveFlight, shotStray,
			moveProbe (p) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], fd = frameDt; r.mir = 1; r.probe = true; animLag = 0; animBase = 4e6 + frame; frameDt = 16.7; try { poseFigure3D(PROBE3, r, p, x => x, d => d, 1, null); } finally { animBase = null; frameDt = fd; } build(p); const [ ht, br ] = bodyType3(p); r.root.scale.set(ht * br, ht, ht * br); r.root.updateMatrixWorld(true); return r; },
			staffProbe (kind, o = {}) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], m = { x: FW / 2, y: FH + 13, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: o.run || 0, idlePh: o.ph || 0, role: "staff", team: 0, celebA: o.celebA || 0, kneel: o.kneel || 0 }; r.mir = 1; resetRig3D(r); pose3D(r, m, m.x, m.y, 0, 0, 0); if (kind === "bench") { benchPose3D(r, o.st || 0, o.ph || 0, 0, 0, o.mood || ""); } else { staffGesture3D(r, kind === "sprint" ? "" : kind, o.ph || 0, kind === "sprint", o.kneel || 0, o.arm || 0); } r.root.updateMatrixWorld(true); return r; },
			poseProbe (p, n = 30, ballNear = 0) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1]; r.mir = 1; r.probe = true; animLag = 0; for (let k = 0; k < n; k++) { animBase = 3e6 + (probeTick++); resetRig3D(r); pose3D(r, p, p.x, p.y, p.dir, 0, ballNear, 0, 0); } animBase = null; if (p.team >= 0) { /* sized as drawFigures3D draws him: the gait's step length counts on it */ build(p); const [ ht, br ] = bodyType3(p); r.root.scale.set(ht * br, ht, ht * br); } r.root.updateMatrixWorld(true); return r; }, caption, get camMode () { return camMode; }, get view3D () { return view3D(); }, setCam, startAdded, radarRect () { const r = canvas.getBoundingClientRect(), k = r.width / SW, w = RADAR_W, h = FH * w / FW, x0 = (SW - w) / 2, y0 = SH - h - 12 - tickerUp(); return { left: r.left + (x0 - 6) * k, top: r.top + (y0 - 6) * k, right: r.left + (x0 + w + 6) * k, bottom: r.top + (y0 + h + 6) * k, shown: radarShown() }; }, get crowdMood () { return crowdMood; }, get frameDt () { return frameDt; }, get crowdBed () { return crowd; }, get soundOn () { return soundOn; },
			human, switchScore, outfield, dist, get cond () { return cond; }, clubSong, isDerby, celebrateTrophy, get fireworks () { return fireworks; }, goalSongTest (id) { const s = goalSong(id); playGoalSong(id); return s; }, chantTest (away) { ensureAudio(); chant(1, !!away); }, stepBallTest () { stepBall(); }, climateTest (n, nat) { return { weather: genForecast(n, nat), wind: genWind(n, nat), ko: genKickoff(n, nat) }; }, rematchTest () { clearLive(); state = "intro"; newMatch(); showIntro(); renderLeague(); },
			get officials () { return officials3; }, get flagCall () { return flagCall; }, refKit, deltaE,
			proj (x, y, z) { return G3.cam ? proj3D(x, y, z) : null; }, get viewScale () { return scale; },
			groundTest (o) { if (gstyle) { Object.assign(gstyle, o); } },
			countryTest (nat) { countryOverride = nat || null; },   // the next ground is dressed as this country's
			olaTest () { crowdMood.olaT = 15; crowdMood.olaLast = performance.now(); },
			raiseFlagTest (kind) { raiseFlag(ball.x, kind === "offside" ? "off" : "out"); flagCall.t = 600; },
			kickoffTest (t = 0) { state = "play"; frame = 1000; kickoff(t); freeze = 0; },
			step (n = 1) { for (let i = 0; i < n; i++) { snapshotPrev(); update(); } },
			// Open play with nothing pending: any free kick, restart walk, review or pass in flight left over from
			// an earlier check (a slide that fouled after it was measured) is dropped, and nobody is mid-tackle or squaring up.
			get subsLeft () { return subsLeft; }, subTest (p) { const pl = subPool()[0]; if (!pl) { return false; } (typeof askSub === "function" ? askSub : makeSub)(p, pl); return true; }, calm () { setPiece = null; deadBall = null; restartWalk = null; review = null; cornerPlan = null; stretcher = null; receiver = null; freeze = 0; for (const p of players) { p.lunge = 0; p.lungeCd = 0; p.fall = 0; p.kickCd = 0; p.vx = p.vy = 0; p.flare = 0; p.flareWith = null; p.flareGather = null; } },
			fmtClock,
			key (code, on) { if (on) { keys.add(code); } else { keys.delete(code); } },
			press (code) { window.dispatchEvent(new KeyboardEvent("keydown", { code })); },
			release (code) { window.dispatchEvent(new KeyboardEvent("keyup", { code })); },
			set autoPilot (v) { autoPilot = !!v; }, set dribbleTest (v) { dribbleTest = !!v; }, get autoPilot () { return autoPilot; },
			set timeLeft (v) { timeLeft = v; }, set frameDt (v) { frameDt = v; }, set freeze (v) { freeze = v; }, set ctrl (v) { ctrl = v; }, set manualLock (v) { manualLock = v; }, set switchCd (v) { switchCd = v; },
			forceGoal (t) {
				if (state !== "play" || !ball) { return; }
				const o = outfield(t), sc = o[o.length - 1], gk = team(1 - t).find(p => p.role === "gk");
				if (gk) { gk.y = FH / 2 + 90; gk.vx = gk.vy = 0; }   // the keeper is out of it
				ball.lastBy = sc; ball.owner = null; ball.headed = false; ball.x = t === 0 ? FW - 14 : 14; ball.y = FH / 2 - 40; ball.z = 0; ball.vx = t === 0 ? 12 : -12; ball.vy = 0;
				sc.x = ball.x - (t === 0 ? 40 : -40); sc.y = ball.y + 10; freeze = 0;
			}
		};
	}

	// More test hooks, kept apart from the big list above.
	// A side's formation, and putting it into another one (the team-defending drills measure each shape); and the
	// squad moves the namesakes check makes (each takes the player's id).
	if (window.__ff) { Object.assign(window.__ff, { loanOut, releasePlayer, renewPlayer, shapeKeys: () => Object.keys(SHAPES[fmtKey] || {}), shapeOfTeam: t => teamShape[t], reshapeTest: (t, key) => { reshape(t, key); return teamShape[t] === key; } }); }
	if (window.__ff) { Object.assign(window.__ff, { banFor, renewWorth, renewPlan, assistContracts, unrestReasons, finalYearReview, windowEvents, renderLeague, reportText, rolloverClub, showContract, goalCall, COMM, cupNight, cupTie, cupPens, ensureCup, seasonAwards, youthIntake, promoteYouth, promoteAllYouth, planAllYouth, askAllYouth, scoutYouth, trainYouth, setYouthFocus, releaseYouth, renderExtras, startTunnelWalk, stopTunnelWalk, tunnelWalkActive, get tunnelWalk () { return tunnelWalk; }, get redWalkers () { return redWalkers; }, get cardShow () { return cardShow; }, sendOff, startCardShow, CUP_NIGHTS, ensureDrama, dramaAfterMatch, resolveIssue, pressureAfterMatch, fansAtFullTime, renewRefusal, signRefusal, sellRefusal, renderDrama, temperOf, signPlayer, sellPlayer, rejectBid, weeklyClub, flareUp, flareTick, flareStats, flareChance, set flaresLive (v) { flaresLive = !!v; }, halfTimeRow, resolveHalfTime, musicState () { return { tracks: TRACKS.map(x => x.name), vol: musicVol, level: musicLevel(), sel: !!$("musicVol"), next: trackNext, playing: music ? music.track : null }; }, setMusicVol, grooveBarTest (k) { ensureAudio(); const was = music; music = { g: audio.createGain() }; try { grooveBar(audio.currentTime + 0.05, 9, TRACKS[k]); return true; } finally { music.g.disconnect(); music = was; } }, voiceState () { return { on: voiceOn, available: voiceAvailable(), button: !!$("voiceBtn"), spoke: speakLine("Test line", "goal") }; }, commitFoulTest (r) { if (state !== "play") { return null; } freeze = 0; const off = outfield(1)[0], vic = outfield(0).sort((a, b) => dist(a, off) - dist(b, off))[0]; return flareUp(off, vic, true, "", { force: true, rnd: () => r }); } }); }
	// Offside, the two commentators and the chants.
	if (window.__ff) { Object.assign(window.__ff, { skillTest (p, q, kind) { return !!skillMove(p, q, { x: attackX(p.team), y: FH / 2 }, kind); }, shotTest (p, pow, kind) { ball.owner = p; ball.x = p.x + (attackX(p.team) === FW ? 8 : -8); ball.y = p.y; ball.z = 0; ball.vx = ball.vy = ball.vz = 0; if (kind === "chip") { chipShot(p); } else { shootAt(p, pow, FH / 2 + (window.__shotAimOff || 20), kind ? { kind } : {}); } }, kickTest (p, x, y, sp, restart, keep) { if (restart) { deadBall = { kind: restart, taker: p }; } if (!keep) { ball.owner = null; } kick(p, x, y, sp); }, aerialTest (t) { lastTouch = t; return aerial(); }, chantLogTest () { return chantLog.slice(); }, CALLERS, COLOUR, GOAL_SHOUT, goalShout }); }
	if (window.__ff) { Object.assign(window.__ff, { shotKind, shotFlight, shootAt, header, headPass, clearance, flickOn, headPower, GRAV, finQ }); }   // the strike and the header (22a)
	if (window.__ff) { Object.assign(window.__ff, { subBoard3D }); }   // the fourth official's board, raised (45a)
	// Substitutions and the bench in 3D (45a): the warm-up group, the man called back, the stretches on a spare figure.
	if (window.__ff) {
		Object.assign(window.__ff, { rivalTalk3, benchCall, nudgeBench, benchMood3, offMood, offBottleAt3, matchSquad, swapFive,
			offProbe (o, sit = false) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], q = { x: FW / 2, y: FH + 14, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: 0, idlePh: 0, role: "staff", team: 0, ...o }; r.mir = 1; resetRig3D(r); pose3D(r, q, q.x, q.y, 0, 0, 0); if (sit) { benchPose3D(r, 0, 0, 0, 0); } offPose3D(r, q, sit, true); r.root.updateMatrixWorld(true); return r; }, swapPose3D, offTick3, cpuSub, subLine, SUB_LINES, subCalled, warmTick3, warmCall, warmLeft3, warmSpan3, touchlineReset3, WARM_TALK3,
			warmProbe (kind, ph = 0) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], m = { x: FW / 2, y: FH + 14, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: 0, idlePh: ph, role: "staff", team: 0 }; r.mir = 1; resetRig3D(r); pose3D(r, m, m.x, m.y, 0, 0, 0); if (kind >= 0) { warmStretch3D(r, kind, ph); } r.root.updateMatrixWorld(true); return r; } });
		Object.defineProperties(window.__ff, { warm3: { get: () => warm3 }, offs3: { get: () => offs3 }, subNudge: { get: () => subNudge }, bottles3: { get: () => bottles3 }, halfDone: { get: () => halfDone, set: v => { halfDone = !!v; } }, subsLeft: { get: () => subsLeft, set: v => { subsLeft = v; }, configurable: true } });
	}
	// The owner in the directors' box (45c): his reactions, the cut to him, his pose on a spare figure.
	if (window.__ff) {
		Object.assign(window.__ff, { owner3, ownerFx, ownerGoal, ownerCutDue, ownerCut, ownerTick, ownerLive, ownerReset, OWNER_LINES, ownerStake, ownerLine, ownerAfterMatch, ownerResolve, psrOpen, ownerTake, ownerSetTarget, ownerTarget, ownerTargetLine, OWNER_TARGETS, standings,
			ownerRig: () => ownerRig3, ownerSeat: () => G3.ownerSeat,
			ownerProbe (st, k, big = false) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], q = { x: FW / 2, y: FH + 40, vx: 0, vy: 0, dir: -Math.PI / 2, stride: 0, runAmt: 0, idlePh: 0.3, role: "staff", team: -1 }; r.mir = 1; resetRig3D(r); pose3D(r, q, q.x, q.y, q.dir, 0, 0); ownerPose3D(r, st, k, 0.3, big); r.root.updateMatrixWorld(true); return r; } });
		Object.defineProperty(window.__ff, "tlcNow", { get: () => tlc });
		Object.defineProperty(window.__ff, "bulkSimTest", { get: () => bulkSim, set: v => { bulkSim = !!v; } });
	}
	if (window.__ff) { Object.assign(window.__ff, { loftTo, crossMen, crossLive, crossAim, gkCrossCall, claimOdds, punchClear, gkPlan, gkCarry, gkRelease, gkDistribute, spill, keeperClaim, ballFlight, cornerSpots, aiOwnerAct, gkTarget, crossPace, get lastTouch () { return lastTouch; }, set lastTouch (v) { lastTouch = v; } }); }   // crosses and the keeper (30a)
	if (window.__ff) { Object.assign(window.__ff, { trophyCeremony, ceremonySeek, ceremonyInfo, ceremonyPlan, ceremonySpots, ceremonyCam, endCeremony, queueTrophy, trophyDue, lastCeremony: () => lastCeremony }); }
	if (window.__ff) { Object.assign(window.__ff, { setOpponent, yourKit, matchGround, welcomeCall, openMatchCentre, closeMatchCentre, formOf, makeSub, subPool, startSubWalk, applause, subPerf, youStrTest (v) { YOU.str = v; }, logGoalTest (t, n) { const p = t === 0 ? team(0).find(q => q.name === n) : null; (t === 0 ? matchGoals : matchGoalsOpp).push(p ? keyOf(p) : n); } }); Object.defineProperties(window.__ff, { subWalks: { get: () => subWalks }, lastApplause: { get: () => lastApplause } }); }
	if (window.__ff) { Object.assign(window.__ff, { ensureCont, contNight, contFixture, contSimAll, contQualify, contNext, contSeed, setCcStart, ccPath, ccGroups, ccTable, ccAgg, ccWinner, renderCont, CC_NIGHTS, currentFixture, simulateMine, restoreGuest, saveLeague, renderLeague }); }

	// The hint bar's controls right now (the hint check).
	if (window.__ff) { Object.assign(window.__ff, { hintItems }); }
	if (window.__ff) { Object.assign(window.__ff, { openFirstPick, pickFirstClub, firstPickWanted, searchAnyClub }); }
	if (window.__ff) { Object.assign(window.__ff, { clubCaptain, chosenCaptain, pickCaptain, renderLineup, endsSwapped: () => endsSwapped(), get homeSide () { return homeSide; }, keyOf, feelOf, feelNote, feelTouch, feelRating, feelPoor, feelSubOff, feelTick, feelAfterMatch, feelMoraleHit, leaveTarget, resetFeel, feelChant3D, FEEL, crowdU: () => CROWD_U, capt3D: () => (G3 && G3.fig && G3.fig.capt ? G3.fig.capt.map(p => p && p.name) : null) }); Object.defineProperty(window.__ff, "feel", { get: () => feel, configurable: true }); }   // the captain (07, 17, 42)

	// The crowd at its moments (37d): the ooooh, the build-up, whistles at the referee, your changes; a switch to leave it all out.
	if (window.__ff) {
		Object.assign(window.__ff, { crowdMoment, crowd4Tick, resetCrowd4, crowdAtSub, crowdOvation, crowdFav, crowdGoodGame, crowd4Excite, logEvent, C4, REF_WORDS, buildStadium3D, BAN3, BAN3_U, crowdChantGain, crowd4AwayDown, crowdGate, crowdGateLoud, crowdGateLine, showLineups });
		Object.defineProperties(window.__ff, { c4: { get: () => c4 }, crowd4Off: { get: () => crowd4Off, set: v => { crowd4Off = !!v; } }, bigMatchTest: { get: () => bigMatch(), set: v => { bigMatchOverride = v; if (c4) { c4.big = undefined; c4.gate = null; } } }, tifoTest: { get: () => G3.bigTifo, set: v => { if (c4) { c4.tifoForce = v; } } }, gateTest: { get: () => crowdGate(), set: v => { gateOverride = v; if (c4) { c4.gate = null; } } }, soundTest: { get: () => soundOn, set: v => { soundOn = !!v; } } });
	}
	// The referee (42b): advantage and the late booking, and his signals on a spare figure (role "ref", facing +x).
	if (window.__ff) {
		Object.assign(window.__ff, { refSignal, refBook, refArms3D, refTick, appeal, appealStats, refCrowd, refCrowdAt, addedBoard3D, startAdded,
			refProbe (kind, u = 0.5) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], m = { x: FW / 2, y: FH / 2, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: 0, idlePh: 0, role: "ref", team: -1 }; r.mir = 1; resetRig3D(r); pose3D(r, m, m.x, m.y, 0, 0, 0); refArms3D(r, kind, u); r.root.updateMatrixWorld(true); return r; } });
		Object.defineProperties(window.__ff, { refLive: { get: () => refLive, set: v => { refLive = !!v; } }, refStats: { get: () => refStats }, advNow: { get: () => advNow, set: v => { advNow = v; } }, refSig: { get: () => refSigOn() }, refSigNext: { get: () => refSigNext }, refCrowdNow: { get: () => refCrowdNow, set: v => { refCrowdNow = v; } }, freezeKind: { get: () => freezeKind }, stall: { get: () => stall, set: v => { stall = v; } }, addedReact: { get: () => addedReact }, add3: { get: () => add3 } });
	}

	// Your man (45d): his marker, the pass hint, his warnings, the subs screen, action notes; a switch to leave it all out.
	if (window.__ff) { Object.assign(window.__ff, { ux6, drawTest: () => draw(1), un, actionNote, passTest: (p, m) => startPass(p, m, false), NOTE, notesOn: () => notesOn, ratingNow, openSubs, closeSubs, passPick, passHint, passTarget, throughTarget, strikerTarget, crossMan }); Object.defineProperty(window.__ff, "uxOff", { get: () => uxOff, set: v => { uxOff = !!v; } }); }
	// Player-experience checks (tests/playux.mjs): the hint bar's last layout, the radar's fade, the close camera's ease,
	// the marks over a man's head, and the press kept over a set piece.
	if (window.__ff) { Object.assign(window.__ff, { scoreMode, slotTarget, gkShortMan, gkGoalKickAs, awardCorner }); }   // playing to the score (25), your goal kick (30a)
	if (window.__ff) { Object.assign(window.__ff, { hintsBoxNow: () => hintsBox, radarNow: () => ({ fade: radarFade, under: radarUnder }), proj3D, headTop3, overHead3, coneY3, fkLayoff, bufferedPress, FOL3, hintKeyFont: HINT_KEY_FONT }); }
	// Young prospects (18t): the assistant's list.
	if (window.__ff) { Object.assign(window.__ff, { prospectList, potRange, yearGain, scoutProspects, prospectTip, tipText, tipEntry, signProspect, prospectPremium, assistBuyProspect, recentGain, ratingRange, genMarket, setMkTab (k) { mkTab = k; renderClub(); } }); }
	// The match record (18v): one entry per match, the summary and the Club tab card.
	if (window.__ff) { Object.assign(window.__ff, { recordOf, pushRecord, recordSummary, recordNotes, keepMatchRecord, keepCupRecord, renderMatchRecord, MREC_MAX }); }
	// Names that fit the country (04a): the lists, the pick, the hidden key and an old save's renaming.
	if (window.__ff) { Object.assign(window.__ff, { NAME_NAT, nameBook, manName, nameByNat, fitsNat, surnameOf, seedOf, clubSurnames, fitNamesOnLoad, natNamesNow, ensureClub, staffCands: () => league.staffPool }); }

	// Players on the pitch (45e): a miss, a goal, the end; time-wasting and diving (plLive); a switch to leave the drawing out.
	if (window.__ff) {
		Object.assign(window.__ff, { pl5, missReact, plPose3D, CLAP3, celebByMan, CELEB_W, wasteTick, wasteReset, WASTE, diveCheck, theatrical, fullTimePlan,
			plProbe (o = {}) { const F3 = G3.fig; if (!F3) { return null; } const r = F3.rigs[F3.rigs.length - 1], m = Object.assign({ x: FW / 2, y: FH / 2, vx: 0, vy: 0, dir: 0, stride: 0, runAmt: 0, idlePh: 0, role: "mid", team: 0 }, o); r.mir = 1; resetRig3D(r); pose3D(r, m, m.x, m.y, 0, 0, 0); plPose3D(r, m); r.root.updateMatrixWorld(true); return r; },
			plProbeOn (p) { const F3 = G3.fig; if (!F3 || !p) { return null; } const r = F3.rigs[F3.rigs.length - 1]; r.mir = 1; resetRig3D(r); pose3D(r, p, p.x, p.y, p.dir || 0, 0, 0); plPose3D(r, p); r.root.updateMatrixWorld(true); return r; } });
		Object.defineProperties(window.__ff, { plOff: { get: () => plOff, set: v => { plOff = !!v; } }, plLive: { get: () => plLive, set: v => { plLive = !!v; } }, celebNow: { get: () => celeb }, ftWalk: { get: () => tunnelWalk } });
	}

	const hot = window.claude && window.claude.hot;
	if (hot && typeof hot.snapshot === "function") {
		hot.snapshot(() => (state === "play" || state === "paused" || state === "goal"
			? { score: score.slice(), timeLeft, matchLen }
			: {}));
	}
	if (hot && typeof hot.ready === "function") { hot.ready(start); } else { start((hot && hot.data) || {}); }
