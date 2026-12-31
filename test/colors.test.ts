// The colours: their own values, words that read on them, and adding one.
import assert from "node:assert/strict";
import { it } from "node:test";
import { COLOR_NAMES, hexOf, ink, paper, SHADES, shadeOf, withColor } from "../colors.ts";

it("knows named and own colours, and falls back to the first", () => {
	assert.equal(paper("Blue"), "#8dcbff");
	assert.equal(paper("#20405a"), "#20405a");
	for (const odd of ["Gone", "constructor", "#fff", "red;"]) assert.equal(paper(odd), "#fdf3a4");
});

it("writes dark on light paper and light on dark", () => {
	for (const name of COLOR_NAMES) assert.equal(ink(name), "#1b1b1d");
	assert.equal(ink("#20405a"), "#ffffff");
});

it("adds a colour once, by its name where it has one", () => {
	assert.deepEqual(withColor(["Blue"], "#20405A"), ["Blue", "#20405a"]);
	const blue = ["Blue"];
	assert.equal(withColor(blue, "#8dcbff"), blue);
	assert.deepEqual(withColor(blue, "#fdf3a4"), ["Blue", "Lemon"]);
	assert.equal(withColor(blue, "nonsense"), blue);
});

it("mixes shades of a hue, and reads a typed code", () => {
	assert.equal(shadeOf(0, 4), "#d03535");
	for (let hue = 0; hue < 360; hue++)
		for (const at of SHADES.keys()) assert.equal(hexOf(shadeOf(hue, at)), shadeOf(hue, at));
	assert.equal(hexOf(" 20405A "), "#20405a");
	assert.equal(hexOf("#fff"), undefined);
});
