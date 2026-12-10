	/* ---------- effects ---------- */
	function burst (x, y, label) {
		fx.push({ x, y, t: 0, label, color: "#f2b52e" });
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

	// White pulse that follows a player, so your eye finds who you now control.
	function flashPlayer (p) {
		fx.push({ p, x: p.x, y: p.y, t: 0, label: null, color: "#ffffff" });
	}

