// A note's id and the search for its quote.
import assert from "node:assert/strict";
import { it } from "node:test";
import { findQuote, idFrom } from "../words.ts";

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
	assert.deepEqual(findQuote(parts, "produce rate.\n\nThen"), { from: [1, 0], to: [3, 4] });
	assert.equal(findQuote(parts, "consume"), undefined);
	assert.equal(findQuote(parts, "  "), undefined);
});
