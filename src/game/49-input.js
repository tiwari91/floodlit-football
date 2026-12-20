	/* ---------- input ---------- */
	const GAME_KEYS = new Set([ "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyA", "KeyS", "KeyD", "KeyW", "KeyQ", "KeyE", "KeyG", "KeyT", "KeyX", "Digit1", "Digit2", "Digit3", "Digit4", "Tab" ]);

	window.addEventListener("keydown", e => {
		if (e.target instanceof HTMLSelectElement) {
			// A drop-down you just used (tactics, formation) keeps the focus; during play the keys are the
			// match's, not the menu's, or your player would stop answering the arrows.
			if (!((state === "play" || state === "goal") && GAME_KEYS.has(e.code))) { return; }
			e.target.blur();
		}
		if (!$("howto").hidden) {
			if (e.code === "Escape" || e.code === "KeyH" || e.key === "?") { e.preventDefault(); closeHowto(); }
			return;
		}
		if (e.code === "KeyH" || e.key === "?") { if (!e.repeat) { openHowto(); } return; }
		if (odr) { e.preventDefault(); if (!e.repeat) { endOdr(); } return; }   // any key ends a replay
		if (state === "play" && !$("bcLineups").hidden) { hideLineups(); }   // you're playing: the line-ups make way
		if (e.code === "KeyR" && state === "play" && !e.repeat) { e.preventDefault(); startOdr(); return; }
		if (e.code === "KeyP" || e.code === "Escape") {
			if (state === "play") { pause(); } else if (state === "paused") { startPlay(); }
			return;
		}
		if ((state === "play" || state === "goal") && GAME_KEYS.has(e.code)) { e.preventDefault(); }
		else if (!overlay.hidden && /^(Space|Arrow)/.test(e.code) && !(e.target && e.target.closest && e.target.closest("input, select, textarea, button, a, [role=tab], [role=menu]"))) { e.preventDefault(); }   // a match card is up (kick-off, half time, full time, paused): the page never scrolls the pitch out of view
		if (e.repeat) { return; }
		if (e.code === "KeyC") { setCam(nextCam(), true); toast(CAM_NAME[camMode], "#f2b52e"); return; }
		if (e.code === "KeyZ") { setCamZoom(nextCamZoom(), true); toast(`Camera distance: ${CAM_ZOOM_NAME[camZoom]}`, "#f2b52e"); return; }
		if (e.code === "KeyF") { setBig(!(document.body && document.body.classList.contains("big"))); return; }
		padOn = false;
		keys.add(e.code);
		// Quick tactical presets (1: Park the Bus, 2: Counter, 3: High Press, 4: All-Out Attack).
		if ((state === "play" || state === "goal") && /^Digit[1-4]$/.test(e.code)) {
			const idx = Number(e.code.slice(5)) - 1;
			const presets = [
				{ name: "Park the Bus", m: -1, pr: "low", ln: "deep", st: "counter" },
				{ name: "Balanced Counter", m: 0, pr: "mid", ln: "normal", st: "counter" },
				{ name: "High Press", m: 1, pr: "high", ln: "high", st: "possession" },
				{ name: "All-Out Attack", m: 2, pr: "high", ln: "high", st: "direct" }
			];
			const q = presets[idx];
			press[0] = q.pr; line[0] = q.ln; style[0] = q.st;
			setMentality(0, q.m, false);
			toast(`Tactic: ${q.name}`, "#f2b52e");
		}
		if ((state === "play" || state === "goal") && e.code === "KeyT") { setMentality(0, mentality[0] >= 2 ? -1 : mentality[0] + 1); }
		if (state === "goal" && GAME_KEYS.has(e.code)) { skipCelebration(); }
		if (state === "play" && freeze > 0 && QUEUE_KEYS[e.code] && setPieceWait()) {   // taken when the wait ends
			if (!keeperGoalKick(true) || GK_KEYS.has(e.code)) { queued = { code: e.code, sp: setPiece }; }
			return;
		}
		if (GK_KEYS.has(e.code) && keeperGoalKick(false)) { gkGoalKickAs(setPiece.taker, e.code === "KeyQ"); return; }   // your keeper over the goal kick: short or long now
		if (state !== "play" || freeze > 0) { return; }
		if (e.code === "KeyS" || e.code === "Space") { passPress("pass"); }
		if (e.code === "KeyD") { humanShootPress(); }
		if (e.code === "KeyA") { pressHeld = true; tackleDown(); }
		if (e.code === "KeyX" && !e.repeat) { humanSlide(true); }   // a slide tackle on its own key
		if (e.code === "KeyW") { passPress("through"); }
		if (e.code === "KeyQ") { passPress("long"); }
		if (e.code === "Tab" && ball.owner !== human()) { switchToNearest(true); }   // switch player: cycles to the next best placed
	});

	// A press over your set piece during the pause before you may take it (37, setPieceWait) is kept, the last one
	// only, and taken the moment the wait ends: as a tap if you let go meanwhile, held if you still hold the key.
	// The walk to the ball before a throw-in or goal kick counts as part of the wait. At your goal kick (your keeper's)
	// only S and Q count: short or long.
	const QUEUE_KEYS = { KeyS: "S", Space: "Space", KeyD: "D", KeyW: "W", KeyQ: "Q" }, GK_KEYS = new Set([ "KeyS", "Space", "KeyQ" ]);
	let queued = null;
	const bufferedPress = () => (queued ? QUEUE_KEYS[queued.code] : null);   // the key kept (the hints show it)
	function bufferedTick () {   // (each step, after the update: 47)
		if (!queued) { return; }
		if (state !== "play" || setPiece !== queued.sp || !setPiece || !myRestart()) { queued = null; return; }
		if (freeze > 0) { return; }
		const { code } = queued;
		queued = null;
		if (ball.owner !== setPiece.taker) { return; }
		if (keeperGoalKick(false)) { gkGoalKickAs(setPiece.taker, code === "KeyQ"); return; }
		if (code === "KeyS" || code === "Space") { passPress("pass"); if (!keys.has(code)) { passRelease("pass"); } }
		if (code === "KeyW") { passPress("through"); if (!keys.has(code)) { passRelease("through"); } }
		if (code === "KeyQ") { passPress("long"); if (!keys.has(code)) { passRelease("long"); } }
		if (code === "KeyD") { humanShootPress(); if (!keys.has(code)) { humanShootRelease(); } }
	}

	window.addEventListener("keyup", e => {
		keys.delete(e.code);
		if (e.code === "KeyD") { humanShootRelease(); }
		if (e.code === "KeyS" || e.code === "Space") { passRelease("pass"); }
		if (e.code === "KeyW") { passRelease("through"); }
		if (e.code === "KeyQ") { passRelease("long"); }
		if (e.code === "KeyA" && pressHeld) { pressHeld = false; tackleUp(); }
	});

	window.addEventListener("blur", () => { keys.clear(); charging = false; passCharge = null; padSprint = false; pressHeld = false; touchPress = false; tackleDownAt = -1; });

	// Touch joystick
	const stick = $("stick"), knob = $("knob");
	let stickId = null;
	function stickMove (e) {
		const r = stick.getBoundingClientRect();
		let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
		const max = r.width / 2 - 14, d = Math.hypot(dx, dy);
		if (d > max) { dx = dx / d * max; dy = dy / d * max; }
		knob.style.transform = `translate(${dx}px, ${dy}px)`;
		stickVec.x = dx / max; stickVec.y = dy / max;
	}
	stick.addEventListener("pointerdown", e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e); });
	stick.addEventListener("pointermove", e => { if (e.pointerId === stickId) { stickMove(e); } });
	const stickEnd = e => {
		if (e.pointerId !== stickId) { return; }
		stickId = null; stickVec.x = stickVec.y = 0; knob.style.transform = "";
	};
	stick.addEventListener("pointerup", stickEnd);
	stick.addEventListener("pointercancel", stickEnd);

	// Tackle: a tap slides (or shoulders) when you let go; holding it is the press assist.
	padTackle.addEventListener("pointerdown", e => { e.preventDefault(); skipCelebration(); touchPress = true; if (state === "play" && freeze <= 0) { tackleDown(); } });
	padTackle.addEventListener("pointerup", () => { if (touchPress) { touchPress = false; tackleUp(); } });
	for (const ev of [ "pointercancel", "pointerleave" ]) { padTackle.addEventListener(ev, () => { touchPress = false; tackleDownAt = -1; }); }
	for (const [ id, kind ] of [ [ "padPass", "pass" ], [ "padLong", "long" ], [ "padThrough", "through" ] ]) {
		const b = $(id);
		b.addEventListener("pointerdown", e => { e.preventDefault(); skipCelebration(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } if (state === "play" && freeze <= 0) { passPress(kind); } });
		b.addEventListener("pointerup", () => passRelease(kind));
		b.addEventListener("pointercancel", () => { passCharge = null; });
	}
	$("bcLineups").addEventListener("pointerdown", e => { e.stopPropagation(); hideLineups(); });
	$("padReplay").addEventListener("pointerdown", e => { e.preventDefault(); if (odr) { endOdr(); } else { startOdr(); } });
	$("padTactic").addEventListener("pointerdown", e => { e.preventDefault(); if (state === "play" || state === "goal") { setMentality(0, mentality[0] >= 2 ? -1 : mentality[0] + 1); } });
	$("padShoot").addEventListener("pointerdown", e => { e.preventDefault(); skipCelebration(); humanShootPress(); });
	$("pitchwrap").addEventListener("pointerdown", e => { if (odr && !(e.target.closest && e.target.closest("#padReplay"))) { endOdr(); } skipCelebration(); });
	$("padShoot").addEventListener("pointerup", () => humanShootRelease());
	$("padShoot").addEventListener("pointercancel", () => { charging = false; });
	$("padSprint").addEventListener("pointerdown", e => { e.preventDefault(); padSprint = true; });
	for (const ev of [ "pointerup", "pointercancel", "pointerleave" ]) {
		$("padSprint").addEventListener(ev, () => { padSprint = false; });
	}

	ovButton.addEventListener("click", startPlay);
	$("autoPick").addEventListener("click", e => { e.currentTarget.blur(); if (league && league.club) { autoPick(); } });
	if ($("youthPick")) { $("youthPick").addEventListener("click", e => { e.currentTarget.blur(); if (typeof pickYouthXI === "function") { pickYouthXI(21); } }); }
	if ($("youthPhil")) { $("youthPhil").addEventListener("click", e => { e.currentTarget.blur(); if (league && league.club && typeof setYouthPhilosophy === "function") { setYouthPhilosophy(!league.club.youthOnly); } }); }
	$("clubsDiv").addEventListener("click", e => { e.currentTarget.blur(); clubsView = "div"; openClub = null; renderClubs(); });
	$("clubsBelow").addEventListener("click", e => { e.currentTarget.blur(); clubsView = "below"; openClub = null; renderClubs(); });
	$("autoRot").addEventListener("click", e => {
		e.currentTarget.blur();
		if (!league || !league.club) { return; }
		league.club.autoRotate = !league.club.autoRotate;
		store.set("ff-autorot", league.club.autoRotate ? "1" : "0");
		if (league.club.autoRotate && tiredStarters().length) { rotateTired(true); }   // rotate the tired ones now too
		toast(league.club.autoRotate ? "Auto-rotate on: tired starters are rested after every match" : "Auto-rotate off", "#f2b52e");
		afterClubChange();
	});
	$("ovSim").addEventListener("click", e => { e.currentTarget.blur(); simulateMine(); });
	if ($("ovAssist")) { $("ovAssist").addEventListener("click", e => { e.currentTarget.blur(); if (typeof letAssistantManage === "function") { letAssistantManage(); } }); }
	$("ovSubs").addEventListener("click", () => openSubs());
	if ($("shoutSel")) {
		$("shoutSel").addEventListener("change", e => {
			const v = e.currentTarget.value;
			e.currentTarget.value = "";
			e.currentTarget.blur();
			if (v && typeof touchlineShout === "function") { touchlineShout(v); }
		});
	}
	$("ovSeason").addEventListener("click", e => { e.currentTarget.blur(); simulateSeason(); });
	$("ovSeasonAll").addEventListener("click", e => { e.currentTarget.blur(); simulateSeason(true); });
	$("subsBtn").addEventListener("click", e => { e.currentTarget.blur(); openSubs(); });
	// One click: field the fittest, strongest team from the whole squad.
	$("ovFix").addEventListener("click", e => {
		e.currentTarget.blur();
		if (!league || !league.club || !(state === "intro" || state === "full")) { return; }
		const rested = rotateTired();
		toast(rested.length ? `Rested ${rested.join(", ")}` : "No fresher players on the bench", "#f2b52e");
		if (!tiredStarters().length) { e.currentTarget.hidden = true; }
	});
	// Simulating the rest or abandoning a match under way can't be undone, so mid-match each takes a second press
	// within a few seconds (like New season). The button says so, and so does the live region for a screen reader.
	const CONFIRM_MS = 4000;
	const confirmAt = {};
	function matchLive () { return state === "play" || state === "paused" || state === "goal" || state === "half"; }
	function confirmArmed (b) { return performance.now() - (confirmAt[b.id] || -1e9) < CONFIRM_MS; }
	function disarmConfirm (b) {
		if (!b.classList.contains("armed")) { return; }
		confirmAt[b.id] = 0;
		b.classList.remove("armed");
		b.textContent = b.dataset.label || b.textContent;
		if (typeof renderSimBtn === "function") { renderSimBtn(); }
	}
	// True: go ahead now. False: this press only armed the button (no match on: always true).
	function confirmPress (b, text) {
		if (!matchLive()) { disarmConfirm(b); return true; }
		if (confirmArmed(b)) { disarmConfirm(b); return true; }
		confirmAt[b.id] = performance.now();
		if (!b.classList.contains("armed")) { b.dataset.label = b.textContent; }
		b.classList.add("armed");
		b.textContent = text;
		$("announce").textContent = `${text}.`;
		setTimeout(() => { if (!confirmArmed(b)) { disarmConfirm(b); } }, CONFIRM_MS + 50);
		return false;
	}
	// The bar's Simulate button: the whole match before kick-off, the rest of it once it's on.
	$("simBtn").addEventListener("click", e => {
		const b = e.currentTarget;
		if (!confirmPress(b, "Click again to simulate")) { return; }   // (keeps the focus, so Enter again confirms)
		b.blur();
		if (state === "play") { state = "paused"; charging = false; }
		simulateMine();
	});
	// Left the computer to it? After a few seconds with no key, click or touch, a button on the pitch
	// itself offers to simulate the rest: the bar's Simulate button sits below the fold in full screen.
	const SIM_CHIP_IDLE_MS = 8000;
	let lastHumanInput = performance.now();
	for (const t of [ "keydown", "pointerdown", "touchstart" ]) { window.addEventListener(t, () => { lastHumanInput = performance.now(); }, { passive: true, capture: true }); }
	function renderSimChip (now = performance.now()) {
		const chip = $("simChip");
		// Only when the bar's own Simulate button is out of sight (full screen, or scrolled away): never two of them on screen.
		const sb = $("simBtn"), sr = sb.getBoundingClientRect(), barSeen = !sb.hidden && sr.height > 0 && sr.top >= 0 && sr.bottom <= innerHeight;
		const show = state === "play" && mode !== "tutorial" && mode !== "corners" && $("bcLineups").hidden && !barSeen && now - lastHumanInput > SIM_CHIP_IDLE_MS;
		if (chip.hidden === show) { chip.hidden = !show; }
		// Pause only means something once the match is under way: before kick-off and at half or full time it is greyed out.
		const canPause = state === "play" || state === "paused" || state === "goal";
		if (pauseBtn.disabled === canPause) { pauseBtn.disabled = !canPause; }
		return show;
	}
	setInterval(renderSimChip, 500);
	// Keyboard play hides the mouse pointer over the pitch; moving the mouse brings it back.
	let mouseAt = null;
	window.addEventListener("keydown", e => { if (!e.metaKey && !e.ctrlKey && !e.altKey && !document.body.classList.contains("kbplay")) { document.body.classList.add("kbplay"); } }, { passive: true, capture: true });
	window.addEventListener("mousemove", e => {
		const far = !mouseAt || Math.abs(e.screenX - mouseAt[0]) + Math.abs(e.screenY - mouseAt[1]) > 4;
		mouseAt = [ e.screenX, e.screenY ];
		if (far && document.body.classList.contains("kbplay")) { document.body.classList.remove("kbplay"); }
	}, { passive: true });
	$("simChip").addEventListener("click", e => {
		e.currentTarget.blur(); e.currentTarget.hidden = true;
		if (state === "play") { state = "paused"; charging = false; }
		simulateMine();
	});
	pauseBtn.addEventListener("click", () => {
		if (state === "play") { pause(); } else if (state === "paused") { startPlay(); }
	});
	// Country only: the bar's "New match" is the one next-step button, on every tab (never a club match).
	function renderCountryBtn () {
		const on = mode === "league" && typeof intlNoClub === "function" && intlNoClub() && league;
		const live = state === "play" || state === "paused" || state === "half";
		const label = !on ? "New match" : live ? "Restart match" : seasonDone() && !(typeof intlSummerBlocked === "function" && intlSummerBlocked()) ? `Start season ${league.season + 1}` : "Next international";
		if (restartBtn.classList.contains("armed")) { restartBtn.dataset.label = label; return; }   // asking for the second press
		if (restartBtn.textContent !== label) { restartBtn.textContent = label; }
		restartBtn.classList.toggle("primary", !!on && !live);
	}
	restartBtn.addEventListener("click", () => {
		if (!confirmPress(restartBtn, "Click again to abandon")) { return; }
		if (mode === "league" && typeof intlNoClub === "function" && intlNoClub() && league && seasonDone() && (typeof intlSummerSettle !== "function" || intlSummerSettle())) { newSeason(league.fmt); renderLeague(); renderShapes(); }
		clearLive();
		state = "intro";
		banner.hidden = true;
		newMatch();
		showIntro();
	});
	$("modeLeague").addEventListener("click", e => { e.currentTarget.blur(); if (mode !== "league") { setMode("league"); } });
	$("modeFriendly").addEventListener("click", e => { e.currentTarget.blur(); if (mode !== "friendly") { setMode("friendly"); } });
	$("modeTutorial").addEventListener("click", e => { e.currentTarget.blur(); setMode("tutorial"); });
	$("modeCorners").addEventListener("click", e => { e.currentTarget.blur(); setMode("corners"); });
	for (const [ id, key ] of [ [ "trFocus", "focus" ], [ "trLoad", "load" ] ]) {
		$(id).addEventListener("change", () => { if (!league || !league.club) { return; } ensureCoaching(league.club, league); league.club.training[key] = $(id).value; saveLeague(); renderCoaching(); });
	}
	$("coachSkip").addEventListener("click", e => { e.currentTarget.blur(); if (tut) { nextTutStep(); } });
	$("coachExit").addEventListener("click", e => { e.currentTarget.blur(); setMode("friendly"); });
	// Starting over wipes the season, so it takes a second press.
	let newArm = 0;
	$("lgNew").addEventListener("click", e => {
		const b = e.currentTarget;
		b.blur();
		if (Date.now() - newArm > 3000) {
			newArm = Date.now();
			b.textContent = "Press again to start over";
			setTimeout(() => { if (Date.now() - newArm >= 3000) { b.textContent = "New season"; } }, 3100);
			return;
		}
		newArm = 0;
		b.textContent = "New season";
		newSeason(fmtSel.value);
		state = "intro";
		banner.hidden = true;
		newMatch();
		showIntro();
		renderLeague();
	});
	// Back up the season to a file, and bring it back in any browser or on any device.
	let downloadsCap = null;
	if (window.claude && typeof window.claude.use === "function") { window.claude.use("downloads").then(d => { downloadsCap = d; }, () => {}); }
	function exportLeague () {
		if (!league) { toast("No season to export yet", "#f2b52e"); return; }
		const data = JSON.stringify({ app: "floodlit-football", v: 1, exported: new Date().toISOString(), league });
		const name = `floodlit-football-season-${league.season}-matchday-${league.round + 1}.json`;
		if (downloadsCap) {
			downloadsCap.save({ filename: name, data }).then(() => toast("Season exported", "#7fd49b"), e => { if (!e || e.code !== "declined") { toast("Couldn't export here", "#e2594a"); } });
			return;
		}
		try {
			const url = URL.createObjectURL(new Blob([ data ], { type: "application/json" }));
			const a = document.createElement("a");
			a.href = url; a.download = name;
			document.body.append(a); a.click(); a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 2000);
			toast("Season exported", "#7fd49b");
		} catch (e) { toast("Couldn't export here", "#e2594a"); }
	}
	// Importing replaces the season you have, so it takes a second press, like New season.
	let pendingImport = null, importArm = 0;
	const resetImport = () => { pendingImport = null; $("lgImport").textContent = "Import league"; };
	function readImport (file) {
		const r = new FileReader();
		r.onload = () => {
			let v = null;
			try { v = JSON.parse(String(r.result)); } catch (e) { v = null; }
			const lg = v && v.league ? v.league : v;
			if (!validLeague(lg)) { toast("That file isn't a Floodlit Football season", "#e2594a"); return; }
			pendingImport = lg;
			importArm = Date.now();
			$("lgImport").textContent = `Press again to load season ${lg.season}, matchday ${lg.round + 1}`;
			setTimeout(() => { if (pendingImport === lg && Date.now() - importArm >= 6000) { resetImport(); } }, 6100);
		};
		r.onerror = () => toast("Couldn't read that file", "#e2594a");
		r.readAsText(file);
	}
	function applyImport () {
		league = ensureClub(pendingImport);
		resetImport();
		clearLive();
		saveLeague();
		state = "intro";
		banner.hidden = true;
		newMatch();
		showIntro();
		renderLeague();
		toast("Season imported", "#7fd49b");
	}
	$("lgExport").addEventListener("click", e => { e.currentTarget.blur(); exportLeague(); });
	$("lgImport").addEventListener("click", e => {
		e.currentTarget.blur();
		if (pendingImport && Date.now() - importArm < 6000) { applyImport(); return; }
		$("lgFile").value = "";
		$("lgFile").click();
	});
	$("lgFile").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; if (f) { readImport(f); } });
	function setBig (on) {
		if (document.body && document.body.classList) { document.body.classList.toggle("big", on); }
		store.set("ff-big", on ? "1" : "0");
		$("bigBtn").textContent = on ? "Big pitch on" : "Big pitch off";
		$("bigBtn").setAttribute("aria-pressed", String(on));
		$("menuToggle").textContent = on ? "Show menu" : "Hide menu";
		$("menuToggle").setAttribute("aria-pressed", String(on));
		lastHud = "";
		resize();
		if (on) { $("pitchwrap").scrollIntoView?.({ block: "start", behavior: reduceMotion ? "auto" : "smooth" }); }
		else if (state === "play") { pause(); }   // the menu pushes half the pitch out of view: the match waits while you use it
	}
	$("bigBtn").addEventListener("click", e => { setBig(!(document.body && document.body.classList.contains("big"))); e.currentTarget.blur(); });
	// Phones: the settings, league table and help sit behind More, closed until asked for.
	function setMore (on) {
		document.body.classList.toggle("more", on);
		store.set("ff-more", on ? "1" : "0");
		$("moreBtn").textContent = on ? "Less" : "More…";
		$("moreBtn").setAttribute("aria-expanded", String(on));
	}
	$("moreBtn").addEventListener("click", e => { setMore(!document.body.classList.contains("more")); e.currentTarget.blur(); });
	setMore(store.get("ff-more") === "1");
	$("menuToggle").addEventListener("click", e => { setBig(!(document.body && document.body.classList.contains("big"))); e.currentTarget.blur(); });
	// Big pitch is the default; the menu comes back with the button on the pitch (or F).
	setBig(store.get("ff-big") !== "0");
	// Leave the tab or the window and the match waits for you.
	document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") { pause(); } });
	window.addEventListener("blur", () => { if (state === "play" && document.hasFocus && !document.hasFocus()) { pause(); } });
	$("camSel").addEventListener("change", e => { setCam(e.currentTarget.value, true); e.currentTarget.blur(); toast(CAM_NAME[camMode], "#f2b52e"); });
	// The Camera button on the pitch: a small menu of the three cameras, each with a line on what it is for.
	const camMenu = $("camMenu"), camToggle = $("camToggle");
	function closeCamMenu (focusBack) {
		if (camMenu.hidden) { return; }
		camMenu.hidden = true; camToggle.setAttribute("aria-expanded", "false");
		if (focusBack && state !== "play") { camToggle.focus(); } else { camToggle.blur(); canvas.focus?.(); }   // in play the keys go back to the game, never left on the button
	}
	camToggle.addEventListener("click", () => {
		if (!camMenu.hidden) { closeCamMenu(false); return; }
		camMenu.hidden = false; camToggle.setAttribute("aria-expanded", "true");
		(camMenu.querySelector("[aria-checked=true]") || camMenu.querySelector("[data-cam]")).focus();
	});
	$("camZoomSel").addEventListener("change", e => { setCamZoom(e.currentTarget.value, true); e.currentTarget.blur(); toast(`Camera distance: ${CAM_ZOOM_NAME[camZoom]}`, "#f2b52e"); });
	camMenu.addEventListener("click", e => {
		const z = e.target.closest("[data-zoom]");
		if (z) { setCamZoom(z.dataset.zoom, true); toast(`Camera distance: ${CAM_ZOOM_NAME[camZoom]}`, "#f2b52e"); return; }   // (the menu stays open: try the three)
		const b = e.target.closest("[data-cam]");
		if (!b || b.disabled) { return; }
		setCam(b.dataset.cam, true); toast(CAM_NAME[camMode], "#f2b52e"); closeCamMenu(false);
	});
	camMenu.addEventListener("keydown", e => {
		const items = [ ...camMenu.querySelectorAll("[data-cam]:not(:disabled)") ], i = items.indexOf(document.activeElement);
		if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeCamMenu(true); }
		else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus(); }
		else if (e.key !== "Enter" && e.key !== " " && e.key !== "Tab") { e.stopPropagation(); }   // the game's keys stay out of the menu
	});
	document.addEventListener("pointerdown", e => { if (!camMenu.hidden && !camMenu.contains(e.target) && e.target !== camToggle) { closeCamMenu(false); } });
	setCam(camMode);
	setCamZoom(camZoom);
	$("offsideBtn").addEventListener("click", e => {
		offsideRule = !offsideRule;
		offside = { team: -1, set: new Set() };
		e.currentTarget.textContent = offsideRule ? "Offside on" : "Offside off";
		e.currentTarget.setAttribute("aria-pressed", String(offsideRule));
		e.currentTarget.blur();
		store.set("ff-offside", offsideRule ? "1" : "0");
		if (state === "play" || state === "goal") { toast(offsideRule ? "Offside on" : "Offside off", "#f2b52e"); }
	});
	$("mapBtn").addEventListener("click", e => {
		minimapOn = !minimapOn;
		e.currentTarget.textContent = minimapOn ? "Minimap on" : "Minimap off";
		e.currentTarget.setAttribute("aria-pressed", String(minimapOn));
		e.currentTarget.blur();
		store.set("ff-map", minimapOn ? "1" : "0");
	});
	$("hintsBtn").addEventListener("click", e => {
		hintsOn = !hintsOn;
		e.currentTarget.textContent = hintsOn ? "Hints on" : "Hints off";
		e.currentTarget.setAttribute("aria-pressed", String(hintsOn));
		e.currentTarget.blur();
		store.set("ff-hints", hintsOn ? "1" : "0");
	});
	$("contrastBtn").addEventListener("click", e => {
		highContrast = !highContrast;
		e.currentTarget.textContent = highContrast ? "Kit contrast on" : "Kit contrast off";
		e.currentTarget.setAttribute("aria-pressed", String(highContrast));
		e.currentTarget.blur();
		store.set("ff-contrast", highContrast ? "1" : "0");
		setOpponent(opp, leftIsYou);   // re-dress the other side for this match
		if (state === "play" || state === "goal" || state === "paused") { toast(highContrast ? "Kit contrast on" : "Kit contrast off", "#f2b52e"); }
	});

	// Graphics: Low, Medium or High. The stadium and crowd are rebuilt at the new level on the next
	// frame; a change of antialiasing needs a new WebGL context, so the 3D view starts afresh on a new
	// canvas. Saved only once chosen, like the camera.
	const gfxSel = $("gfx");
	// Auto (the default until you pick a level): starts at this machine's level and drops one step when
	// frames run long in play (a smoothed 22 ms and up, under about 45 a second, for three seconds), then
	// tries its way back after half a minute of smooth frames; a step back up that has to be undone
	// doubles the wait. Never below Medium on a computer (Low means a new WebGL context, a hitch).
	const gfxAuto = { on: false, top: "high", ms: 16.7, slow: 0, good: 0, wait: 30, lastUp: -1e9 };
	const gfxLabel = () => (gfxAuto.on ? `Auto (${GFX_NAME[gfxLevel]})` : GFX_NAME[gfxLevel]);
	function gfxAutoTick (dt, now) {
		if (!gfxAuto.on || state !== "play" || !view3D() || document.hidden || dt > 80) { return; }
		gfxAuto.ms += (dt - gfxAuto.ms) * 0.05;
		const order = [ "low", "medium", "high" ], i = order.indexOf(gfxLevel), floor = coarse ? 0 : 1;
		if (i < 0) { return; }   // Light is only ever chosen, never stepped into
		if (gfxAuto.ms > 22) { gfxAuto.slow += dt / 1000; gfxAuto.good = 0; } else { gfxAuto.slow = 0; }
		if (gfxAuto.ms < 18) { gfxAuto.good += dt / 1000; }
		lightAskTick(gfxAuto.ms > 22 || (DYN3.has && DYN3.ms > DYN3.budget && dynFloored3D()), dt);
		// Dynamic resolution goes first: a level is dropped only once it is down to its floor, and raised only
		// once it is back at full scale (each level change rebuilds the ground).
		if (gfxAuto.slow > 3 && i > floor && dynFloored3D()) {
			if (now - gfxAuto.lastUp < 15000) { gfxAuto.wait = Math.min(600, gfxAuto.wait * 2); }   // that step up was too much
			setGfx(order[i - 1]); gfxAuto.slow = 0; gfxAuto.good = 0; gfxAuto.ms = 16.7;
		} else if (gfxAuto.good > gfxAuto.wait && order.indexOf(gfxAuto.top) > i && DYN3.s >= 1) {
			setGfx(order[i + 1]); gfxAuto.good = 0; gfxAuto.lastUp = now; gfxAuto.ms = 16.7;
		}
	}
	// Auto never steps into Light, but after a long slow stretch (about 90 s of slow frames in play, still slow
	// at its lowest step) it offers it, once a session; two "Not now"s and it never asks again.
	const lightAsk = { el: $("lightAsk"), t: 0, asked: false, no: Number(store.get("ff-light-no") || 0) };
	const LIGHT_ASK_AFTER = 90;
	function lightAskTick (slow, dt) {
		if (lightAsk.asked || lightAsk.no >= 2 || !lightAsk.el || gfxLevel === "light") { return; }
		lightAsk.t = Math.max(0, lightAsk.t + (slow ? dt : -dt * 0.5) / 1000);
		if (lightAsk.t >= LIGHT_ASK_AFTER) { showLightAsk(); }
	}
	function showLightAsk () {
		if (!lightAsk.el) { return; }
		lightAsk.asked = true; lightAsk.el.hidden = false;
	}
	if (lightAsk.el) {
		$("lightAskYes").addEventListener("click", e => { e.currentTarget.blur(); lightAsk.el.hidden = true; setGfx("light", true); toast("Graphics: Light", "#f2b52e"); });
		$("lightAskNo").addEventListener("click", e => { e.currentTarget.blur(); lightAsk.el.hidden = true; lightAsk.no++; store.set("ff-light-no", String(lightAsk.no)); });
	}
	function setGfx (level, chosen = false) {
		if (level === "auto") {
			gfxAuto.on = true; gfxAuto.top = defaultGfx(); gfxAuto.slow = gfxAuto.good = 0;
			if (chosen) { store.set("ff-gfx", "auto"); }
			setGfx(gfxAuto.top);
			if (gfxSel) { gfxSel.value = "auto"; }
			return;
		}
		if (!GFX3[level]) { return; }
		if (chosen) { gfxAuto.on = false; }
		const was = gfxLevel;
		gfxLevel = level;
		if (gfxSel) { gfxSel.value = gfxAuto.on ? "auto" : level; }
		if (chosen) { store.set("ff-gfx", level); }
		if (GFX3[was] && (GFX3[was].hud || 2) !== (gfx3().hud || 2) && canvas) { resize(); }   // the HUD canvas's sharpness follows the level (Light draws it softer)
		if (level === was || !G3.renderer) { return; }
		if (G3.aa !== gfx3().aa && canvas3d) {
			try { G3.renderer.dispose(); if (G3.renderer.forceContextLoss) { G3.renderer.forceContextLoss(); } } catch (e) { /* gone already */ }
			const fresh = canvas3d.cloneNode(false);
			canvas3d.replaceWith(fresh); canvas3d = fresh; watchCanvas3D(fresh);
			G3.renderer = null; G3.scene = null; G3.stadium = null; G3.stadiumKey = ""; G3.mats.clear(); G3.fig = null; G3.crowd = null; G3.nets = null; G3.w = 0; G3.shot = ""; G3.lost = false;
			crowdMat3 = null;
			show3D(view3D());
		} else {
			resize3D();
		}
	}
	if (gfxSel) {
		gfxSel.value = gfxAuto.on ? "auto" : gfxLevel;
		gfxSel.addEventListener("change", () => {
			setGfx(gfxSel.value, true);
			if (state === "play" || state === "goal" || state === "paused") { toast(`Graphics: ${gfxLabel()}`, "#f2b52e"); }
			gfxSel.blur();
		});
	}

