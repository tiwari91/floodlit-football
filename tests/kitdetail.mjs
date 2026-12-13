// Run: node tests/kitdetail.mjs   Close up, the kit has its small details: a band round the hem of each leg
// of the shorts, a sole on each boot that stands out from it, and a flash on the outside of the boot. Before
// this, the shorts and the boots were one flat colour each (the old separate sole part is not drawn on the
// loaded body), so a white boot on a white sock read as a bare foot.
import { launch, serve, tally } from "./_env.mjs";
const server = serve(8857), browser = await launch();
process.on("exit", () => server.stop());
const { check, done } = tally();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { try { localStorage.setItem("ff-cam2", "3d"); localStorage.setItem("ff-mode", "friendly"); localStorage.setItem("ff-coach-done", "1"); } catch (e) { /* none */ } });
const page = await ctx.newPage(), errs = [];
page.on("pageerror", e => errs.push("pageerror: " + e.message));
await page.goto(server.url + "?test", { timeout: 90000 }); await page.waitForSelector("#ovButton"); await page.click("#ovButton");
await page.waitForFunction(() => window.__ff && window.__ff.state === "play" && window.__ff.G3.bodyRaw && window.__ff.G3.fig.rigs.some(r => r.body && r.body.visible), null, { timeout: 90000 });
await page.waitForTimeout(500);
const r = await page.evaluate(() => {
	const G3 = window.__ff.G3, { reg, pos } = G3.bodyRaw, rig = G3.fig.rigs.find(q => q.body && q.body.visible);
	const col = rig.body.geometry.attributes.color.array, key = v => `${col[v * 3].toFixed(3)},${col[v * 3 + 1].toFixed(3)},${col[v * 3 + 2].toFixed(3)}`;
	const tally = (region, test) => { const m = {}; let n = 0, side = 0; for (let v = 0; v < reg.length; v++) { if (reg[v] !== region) { continue; } n++; const k = key(v); m[k] = (m[k] || 0) + 1; } return { n, m }; };
	const shorts = tally(2), boots = tally(4);
	// the main colour is the commonest; where do the others sit?
	const main = t => Object.entries(t.m).sort((a, b) => b[1] - a[1])[0][0];
	const ms = main(shorts), mb = main(boots); let sOut = 0, sIn = 0, bLow = 0, bLowOdd = 0, bSide = 0;
	for (let v = 0; v < reg.length; v++) {
		const z = Math.abs(pos[v * 3 + 2]), y = pos[v * 3 + 1];
		if (reg[v] === 2 && key(v) !== ms) { if (y < 11) { sOut++; } else { sIn++; } }
		if (reg[v] === 4 && y < -0.05) { bLow++; if (key(v) !== mb) { bLowOdd++; } }
		if (reg[v] === 4 && y > 0.2 && key(v) !== mb) { bSide++; }
	}
	// the band round the hem of the shorts is drawn per pixel: its colour (and the shorts') ride in the kit's joint
	const e = rig.bodyPrm.matrixWorld.elements, un = k => { const hi = Math.floor(e[k] / 4096); return [ ((e[k] - hi * 4096) / 4095) ** 2, (hi / 4095) ** 2 ]; };
	const pk = [ un(3), un(7), un(15) ], band = pk.map(q => q[0]), sh = pk.map(q => q[1]), mainRgb = ms.split(",").map(Number);
	const bandDiff = Math.hypot(band[0] - sh[0], band[1] - sh[1], band[2] - sh[2]), shortsOff = Math.hypot(sh[0] - mainRgb[0], sh[1] - mainRgb[1], sh[2] - mainRgb[2]);
	const ky = rig.body.geometry.attributes.aKit.array; let kyBad = 0; for (let v = 0; v < reg.length; v++) { if ((reg[v] === 2 && ky[v * 4 + 1] > 0.5) || (reg[v] === 1 && ky[v * 4 + 1] < 0.5)) { kyBad++; } }
	const un8 = k => { const p = e[k], b = Math.floor(p / 65536), g = Math.floor((p - b * 65536) / 256); return [ p - b * 65536 - g * 256, g, b ].map(q => (q / 255) ** 2); };
	const off = (c, keyStr) => { const m = keyStr.split(",").map(Number); return +Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2]).toFixed(4); };
	const socks = tally(3), bootOff = off(un8(6), mb), sockOff = off(un8(5), main(socks));
	return { bootOff, sockOff, bandDiff: +bandDiff.toFixed(3), shortsOff: +shortsOff.toFixed(4), kyBad, sN: shorts.n, sOut, sIn, bN: boots.n, bLow, bLowOdd, bSide, sKinds: Object.keys(shorts.m).length, bKinds: Object.keys(boots.m).length };
});
check("the shorts carry a band in another colour (drawn per pixel, its colour sent with the kit)", r.bandDiff > 0.08, JSON.stringify(r));
check("the shorts' own points are all one colour (no smear of the band across them)", r.sIn === 0 && r.sOut === 0, JSON.stringify(r));
check("the shorts' colour sent for the clean hem lines is the colour they are painted", r.shortsOff < 0.01 && r.kyBad === 0, JSON.stringify(r));
check("the boot's own points are all one colour (its sole and stripes are drawn per pixel)", r.bKinds === 1 && r.bSide === 0, JSON.stringify(r));
check("the boots' and socks' colours sent for those lines are the colours they are painted", r.bootOff < 0.02 && r.sockOff < 0.02, JSON.stringify(r));
check("no page errors", errs.length === 0, errs.join(" | "));
await browser.close(); process.exit(done() ? 1 : 0);
