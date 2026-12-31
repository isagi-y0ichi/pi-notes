// A note's id and the search for its quote.
import assert from "node:assert/strict";
import { it } from "node:test";
import { idFrom, quoteFinder, SCALES, sizeFor } from "../words.ts";

it("names a note by its first two telling words", () => {
	assert.equal(idFrom("Ask who owns the batch job", new Set()), "who-owns");
	assert.equal(idFrom("Batch job: who owns it?", new Set()), "batch-job");
	assert.equal(idFrom("it is", new Set()), "it-is");
	assert.equal(idFrom("?!", new Set()), "note");
	assert.equal(idFrom("ಖಾತೆ ನಿಲ್ಲಿಸಿ", new Set()).length > 0, true);
});

it("never gives an id twice", () => {
	assert.equal(idFrom("Batch job", new Set(["batch-job", "batch-job-2"])), "batch-job-3");
});

it("finds a quote across elements and line breaks", () => {
	const parts = ["Compare the ", "produce", " rate.", "Then look."];
	const find = quoteFinder(parts);
	assert.deepEqual(find("produce rate.\n\nThen"), { from: [1, 0], to: [3, 4] });
	assert.equal(find("consume"), undefined);
	assert.equal(find("  "), undefined);
});

it("writes long notes smaller, and never larger than fits", () => {
	assert.deepEqual(
		[32, 33, 90, 91, 400].map((length) => sizeFor(length, 1)),
		[19, 16, 16, 13, 13],
	);
	for (const scale of Object.values(SCALES))
		for (let length = 1; length < 400; length++) assert.ok(sizeFor(length + 1, scale) <= sizeFor(length, scale));
	assert.equal(sizeFor(400, SCALES.huge), 13);
});
