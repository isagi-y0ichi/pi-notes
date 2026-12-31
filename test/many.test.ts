// Many notes: the pages of the list, and what makes a pile.
import assert from "node:assert/strict";
import { it } from "node:test";
import { pageOf } from "../pages.ts";
import { PILE, pilesOf } from "../piles.ts";

it("turns pages of the list, and stays on one there is", () => {
	assert.deepEqual(pageOf(0, 45), { page: 0, pages: 3, from: 0, to: 20 });
	assert.deepEqual(pageOf(2, 45), { page: 2, pages: 3, from: 40, to: 45 });
	assert.deepEqual(pageOf(2, 40), { page: 1, pages: 2, from: 20, to: 40 });
	assert.deepEqual(pageOf(3, 0), { page: 0, pages: 1, from: 0, to: 0 });
});

it("piles notes on one spot, the last raised in front", () => {
	const at = (raised: number, down: number, side: "left" | "right" = "left", across = 0) => ({
		raised,
		down,
		side,
		across,
	});
	const piles = pilesOf([
		at(1, 0),
		at(3, PILE - 1),
		at(2, 20),
		at(4, PILE),
		at(5, 10, "right"),
		at(6, 10, "left", PILE),
	]);
	assert.deepEqual(piles.map((pile) => pile.map(({ raised }) => raised)).sort(), [[3, 2, 1], [4], [5], [6]]);
});
