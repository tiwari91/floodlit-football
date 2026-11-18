	/* ---------- DOM ---------- */
	const canvas = document.getElementById("pitch");
	let ctx = canvas.getContext("2d");   // swapped for an offscreen one while painting the TV camera's pitch
	const $ = id => document.getElementById(id);
	// A modal panel switches the rest of the page off (inert) while it is open, so Tab, clicks and
	// screen readers stay inside it; closing it gives everything back.
	const modalOff = new Map();
	function modalOpen (panel) {
		if (modalOff.has(panel)) { return; }
		const off = [];
		for (const n of document.body.children) {
			if (n !== panel && !n.inert && !/^(SCRIPT|LINK|STYLE)$/.test(n.tagName)) { n.inert = true; off.push(n); }
		}
		modalOff.set(panel, off);
	}
	function modalClose (panel) {
		for (const n of modalOff.get(panel) || []) { n.inert = false; }
		modalOff.delete(panel);
	}
	const overlay = $("overlay"), ovTitle = $("ovTitle"), ovText = $("ovText"), ovButton = $("ovButton");
	const banner = $("banner");
	const scoreHomeEl = $("scoreHome"), scoreAwayEl = $("scoreAway"), clockEl = $("clock");
	const weatherSel = $("weather"), groundSel = $("ground"), shapeSel = $("shape"), styleSel = $("style"), pressSel = $("press"), autoSwitchSel = $("autoswitch");
	const levelSel = $("level"), diffSel = $("difficulty"), lenSel = $("length"), fmtSel = $("format"), nextNote = $("nextNote");
	const pauseBtn = $("pauseBtn"), restartBtn = $("restartBtn"), soundBtn = $("soundBtn");
	const padTackle = $("padTackle"), ovStats = $("ovStats");

