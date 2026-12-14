	/* ---------- the commentator's voice ----------
	   Optional, using the browser's own speech (speechSynthesis). Only the key moments are spoken:
	   goals, big chances, saves, cards and flare-ups, half-time and full-time, and the odd short
	   build-up line. Never more than one line waiting; a line that has gone stale is dropped; big
	   moments come out with multi-beat pitch/pace energy; grave moments drop into a serious baritone;
	   the voice drops back under the crowd's roar. Off in the test mode and wherever speech or an
	   English voice is missing, without a word. */
	const VOICE_TEST = /[?&]test\b/.test(location.search);
	const SPOKEN = { near: 1, over: 0, save: 1, tackle: 0.3, woodwork: 1, bar: 1, lateWin: 2, lateEq: 2, hattrick: 2, rocket: 0.4, equaliser: 2, ahead: 2, comeback: 2, own: 2, red: 1, red2: 1, flare: 1, attack: 0.6, offside: 0.7 };
	const BIG = { lateWin: 1, lateEq: 1, hattrick: 1, equaliser: 1, ahead: 1, comeback: 1, own: 1, red: 1, red2: 1, goal: 1 };
	const speech = () => (!VOICE_TEST && typeof window.speechSynthesis !== "undefined" && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null);
	let voicePick = null, voiceWaiting = 0, voiceLastState = "", voiceGap = 0;
	const VOICE_NOVELTY = /compact|whisper|bells|bubbles|zarvox|trinoids|bad news|good news|organ|jester|superstar|wobble|cellos|albert|fred|junior|ralph|boing|bahh|deranged|hysterical|pipe|trinoid/i;
	const VOICE_MALE = /daniel|arthur|oliver|malcolm|google uk english male|microsoft ryan|microsoft george|ryan|george|gordon|lee|jamie|aaron|alex|tom|nathan|edward|martin|guy|davis|andrew|brian|christopher|eric|reed|rocko|eddy|grandpa|\bmale\b/i;
	const VOICE_FEMALE = /serena|kate|martha|stephanie|samantha|karen|moira|tessa|fiona|victoria|libby|sonia|maisie|hazel|susan|zira|aria|jenny|ava|allison|nicky|sara|shelley|sandy|flo|grandma|\bfemale\b/i;
	const VOICE_GRAVE = { red: 1, red2: 1, flare: 1, own: 1, boo: 1, booRed: 1, ironic: 1, leaving: 1 };
	// The best male English broadcast voice: British male first, then any English male; fuller voices
	// over compact/novelty ones. null when there's no English voice at all.
	function pickVoice () {
		const s = speech();
		if (!s) { return null; }
		let list = [];
		try { list = s.getVoices() || []; } catch (e) { list = []; }
		const en = list.filter(v => v && /^en[-_]/i.test(v.lang || ""));
		if (!en.length) { return null; }
		const score = v => (/^en[-_]GB/i.test(v.lang) ? 100 : /^en[-_](IE|AU|NZ|ZA)/i.test(v.lang) ? 70 : 50)
			+ (VOICE_MALE.test(v.name) ? 65 : 0)
			+ (VOICE_FEMALE.test(v.name) ? -55 : 0)
			+ (VOICE_NOVELTY.test(v.name) ? -120 : 0)
			+ (/premium|enhanced|natural|neural|google uk/i.test(v.name) ? 30 : 0)
			+ (v.localService ? 5 : 0);
		return en.sort((a, b) => score(b) - score(a))[0];
	}
	// The co-commentator's voice: a distinct second speaker (preferring a natural British/English voice
	// different from the lead for rich booth contrast); falls back to the lead pitched differently.
	let voicePick2 = null;
	function pickVoice2 (lead) {
		const s = speech();
		if (!s || !lead) { return lead; }
		let list = [];
		try { list = s.getVoices() || []; } catch (e) { list = []; }
		const en = list.filter(v => v && v !== lead && v.name !== lead.name && /^en[-_]/i.test(v.lang || "") && !VOICE_NOVELTY.test(v.name));
		if (!en.length) { return lead; }
		const score = v => (/^en[-_]GB/i.test(v.lang) ? 35 : /^en[-_](IE|AU)/i.test(v.lang) ? 25 : 12)
			+ (VOICE_FEMALE.test(v.name) ? 35 : VOICE_MALE.test(v.name) ? 22 : 0)
			+ (/premium|enhanced|natural|neural|google uk/i.test(v.name) ? 20 : 0);
		return en.sort((a, b) => score(b) - score(a))[0];
	}
	const phoneLike = () => (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches) || innerWidth < 700;
	// Phones default to off unless a good British voice is there; the choice, once made, is kept.
	function voiceDefault () {
		const v = pickVoice();
		if (!v) { return false; }
		return !phoneLike() || (/^en[-_]GB/i.test(v.lang) && !/compact/i.test(v.name));
	}
	let voiceOn = false;
	const voiceAvailable = () => !!speech() && !!pickVoice();
	function setVoice (on, save = true, preview = false) {
		voiceOn = !!on && voiceAvailable();
		if (save) { store.set("ff-voice", on ? "1" : "0"); }
		const b = $("voiceBtn");
		if (b) {
			b.textContent = voiceOn ? "Commentary voice on" : "Commentary voice off";
			b.setAttribute("aria-pressed", String(voiceOn));
			b.title = voicePick ? `Live match commentary (${voicePick.name})` : "A commentator's voice for the big moments (uses your browser's speech)";
		}
		if (!voiceOn) { const s = speech(); if (s) { try { s.cancel(); } catch (e) { /* nothing to stop */ } } voiceWaiting = 0; }
		else if (preview) { voiceGap = 0; speakLine("Live from the commentary box! We're ready for kick-off!", "welcome", 0, true); }
	}
	function initVoice () {
		const s = speech();
		const apply = () => { voicePick = pickVoice(); voicePick2 = pickVoice2(voicePick); const saved = store.get("ff-voice"); setVoice(saved === "1" ? true : saved === "0" ? false : voiceDefault(), false); };
		if (s && !$("voiceBtn") && $("musicBtn")) {
			const b = document.createElement("button");
			b.id = "voiceBtn"; b.type = "button"; b.title = "A commentator's voice for the big moments (uses your browser's speech)";
			b.addEventListener("click", () => setVoice(!voiceOn, true, true));
			$("musicBtn").after(b);
		}
		apply();
		if (s) { try { s.addEventListener("voiceschanged", apply); } catch (e) { /* older browsers: the first list is all there is */ } }
	}
	// Split high-emotion calls into 2-3 dramatic beats ("GOAL!" / "H. Kane!" / "What a strike!") so each beat
	// gets its own pitch contour and pacing instead of one flat monotone sentence.
	function voiceChunks (text, dynamic) {
		const clean = text.replace(/!+/g, "!").trim();
		if (!dynamic || clean.length < 18) { return [ clean ]; }
		const parts = clean.split(/(?<=[!?.])\s+/).map(p => p.trim()).filter(Boolean);
		if (parts.length <= 1) { return [ clean ]; }
		return parts.length <= 3 ? parts : [ parts[0], parts[1], parts.slice(2).join(" ") ];
	}
	// Say one line, by the lead (who 0) or the co-commentator (1). Big moments push out whatever was
	// being said; anything else waits its turn, and only if nothing is waiting already. A line that
	// hasn't started within three seconds is dropped. The co-commentator only speaks into a gap after
	// the lead, never over him. Excitement, match tension, and phrase beats shape pitch and pace dynamically.
	function speakLine (text, kind, who = 0, force = false) {
		const s = speech();
		if (!voiceOn || !s || !text || bulkSim || (typeof replayOn === "function" && replayOn())) { return false; }
		const big = !!BIG[kind] && who === 0, odds = SPOKEN[kind] === undefined ? (kind === "half" || kind === "full" ? 1 : 0) : SPOKEN[kind];
		if (!force && !big && Math.random() >= (who === 1 ? Math.min(1, odds + 0.3) : odds)) { return false; }
		if (!voicePick) { voicePick = pickVoice(); voicePick2 = pickVoice2(voicePick); }
		const v = who === 1 ? voicePick2 || voicePick : voicePick;
		if (!v) { return false; }
		try {
			if ((big || force) && (s.speaking || s.pending)) { s.cancel(); voiceWaiting = 0; }
			else if (voiceWaiting >= 1 || (!big && who === 0 && performance.now() < voiceGap) || (who === 1 && (s.pending || performance.now() < voiceGap - 1800))) { return false; }
			const baseEx = typeof EXCITE !== "undefined" ? (EXCITE[kind] || 0.35) : (big ? 1 : 0.35);
			const late = typeof minuteNow === "function" && minuteNow() >= 78 ? 0.14 : 0;
			const close = Array.isArray(score) && Math.abs(score[0] - score[1]) <= 1 ? 0.08 : 0;
			const roar = typeof crowdMood !== "undefined" ? clamp(crowdMood.excite || 0, 0, 1) : 0;
			const ex = clamp(baseEx + late + close + roar * 0.12, 0.2, 1.25);
			const grave = !!VOICE_GRAVE[kind], same = who === 1 && v === voicePick;
			// If the browser only had a female voice for the lead, drop the base pitch slightly toward a warmer baritone.
			const basePitch = who === 0 ? (VOICE_FEMALE.test(v.name) ? 0.84 : 0.94) : (same ? 0.78 : 1.0);
			const chunks = voiceChunks(text, who === 0 && (big || ex >= 0.65));
			const jitter = (Math.random() - 0.5) * 0.05;
			const queued = performance.now();
			voiceWaiting += chunks.length;
			chunks.forEach((part, idx) => {
				const u = new SpeechSynthesisUtterance(part);
				u.voice = v; u.lang = v.lang;
				const exclam = /!$/.test(part), first = idx === 0, last = idx === chunks.length - 1;
				// Dynamic emotional prosody:
				// - Big outbursts surge on beat 1 ("GOAL!"), resonate with weight on beat 2, and roll out warmly.
				// - Grave moments (red cards, flare-ups, own goals) drop into a tense, punchy baritone.
				// - Calm moments (welcome, half-time) sit in a warm, authoritative broadcast cadence.
				let p = basePitch + jitter, r = who === 0 ? 1.0 : 0.97;
				if (grave) {
					p += (first && exclam ? 0.04 : -0.08) * ex;
					r += (first ? 0.08 : 0.02) * ex;
				} else if (who === 0) {
					const surge = first && exclam ? 0.28 : first ? 0.16 : last ? 0.08 : 0.18;
					p += surge * ex;
					r += (first && exclam ? 0.24 : first ? 0.14 : last ? 0.12 : 0.06) * ex;
				} else {
					p += (exclam ? 0.22 : 0.12) * ex;
					r += (exclam ? 0.12 : 0.06) * ex;
				}
				u.pitch = clamp(p, 0.65, 1.48);
				u.rate = clamp(r, 0.86, 1.32);
				u.volume = clamp((big || exclam ? 1 : 0.94) - roar * 0.22, 0.55, 1);
				u.onstart = () => { voiceWaiting = Math.max(0, voiceWaiting - 1); if (performance.now() - queued > 3200) { try { s.cancel(); } catch (e) { /* gone */ } } };
				if (last) { u.onend = u.onerror = () => { voiceGap = performance.now() + 2300; if (voiceWaiting > 0 && !s.pending) { voiceWaiting = 0; } }; }
				else { u.onerror = () => { voiceWaiting = Math.max(0, voiceWaiting - 1); }; }
				s.speak(u);
			});
			return true;
		} catch (e) { voiceOn = false; return false; }
	}
	// Each frame (from the commentary tick): the whistle at half-time and full-time gets a line (the goals
	// are called by the commentary tick, goalShout).
	function voiceTick () {
		if (!voiceOn) { return; }
		if (state !== voiceLastState) {
			const sc = Array.isArray(score) ? `${score[0]}, ${score[1]}` : "";
			if (state === "half") { speakLine(`That's half-time. ${sc}.`, "half"); }
			if (state === "full") { speakLine(score[0] === score[1] ? `It's all over, and it ends all square. ${sc}.` : `It's all over! ${sc}.`, "full"); }
			voiceLastState = state;
		}
	}
