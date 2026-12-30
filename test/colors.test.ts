// The colours: their own values, words that read on them, and adding one.
import assert from "node:assert/strict";
import { it } from "node:test";
import { COLOR_NAMES, ink, paper, withColor } from "../colors.ts";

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
