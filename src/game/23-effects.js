	/* ---------- effects ---------- */
	// (life: how long it is up, in frames, 40 by default; lift: how high over the spot its word stands, 1 by default)
	function burst (x, y, label, life = 40, lift = 1) {
		fx.push({ x, y, t: 0, life, lift, label, color: "#f2b52e" });
	}

	function splash (x, y) {
		fx.push({ x, y, t: 0, life: 26, label: null, color: "rgba(205, 225, 255, 0.8)" });
	}

	// Match-wide messages at the top: one at a time, each up for about a second and a half. One that comes
	// while another has been up for less than about half a second waits its turn (only the latest waits).
	const TOAST_LIFE = 80, TOAST_MIN = 32;
	let toastNext = null;
	function toast (label, color) {
		const cur = fx.find(f => f.toast);
		if (cur && cur.t < TOAST_MIN && cur.label !== label) { toastNext = { label, color }; return; }
		toastNext = null;
		fx = fx.filter(f => !f.toast);
		fx.push({ x: FW / 2, y: 90, t: 0, life: TOAST_LIFE, label, color, toast: true });
	}
	// Each tick: a waiting message goes up once the one showing has had its turn.
	function toastTick () {
		if (!toastNext) { return; }
		const cur = fx.find(f => f.toast);
		if (!cur || cur.t >= TOAST_MIN) { const n = toastNext; toastNext = null; toast(n.label, n.color); }
	}
	function toastClear () { toastNext = null; fx = fx.filter(f => !f.toast); }

	// White pulse that follows a player, so your eye finds who you now control: a ring that closes in on him from
	// wide (36, 43), and his ring under him swells for a moment (switchPulse). His name is on his plate meanwhile.
	let switchFlash = { p: null, at: -1000 };
	function flashPlayer (p) {
		fx = fx.filter(f => !f.sw);   // one at a time: a quick second switch moves it on
		fx.push({ p, x: p.x, y: p.y, t: 0, life: SWITCH_FLASH, label: null, color: "#ffffff", sw: true });
		switchFlash = { p, at: frame };
	}
	// 0 to 1: how far through the swell of the ring under the man you were just given (0: none).
	function switchPulse (p) {
		if (reduceMotion || switchFlash.p !== p) { return 0; }
		const k = (frame - switchFlash.at) / 24;
		return k >= 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
	}

