// Pure text helpers: a note's id from its words, and finding a quote whatever its line breaks.

const SKIPPED = new Set(
	"a an the is are was were be to of in on at for and or but it its this that with we i you my our do does not if so as by from then before after ask check make".split(
		" ",
	),
);

/** An id of the first two telling words, unlike every one in `taken`. */
export function idFrom(words: string, taken: ReadonlySet<string>): string {
	const all = words.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? ["note"];
	const telling = all.filter((word) => !SKIPPED.has(word));
	const base =
		(telling.length > 0 ? telling : all)
			.slice(0, 2)
			.map((word) => word.slice(0, 14))
			.join("-") || "note";
	let id = base;
	for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
	return id;
}

/** Where `quote` starts and ends in `parts` read on: a part's index and a place in it. White space doesn't count. */
export function findQuote(
	parts: readonly string[],
	quote: string,
): { readonly from: readonly [number, number]; readonly to: readonly [number, number] } | undefined {
	const wanted = quote.replace(/\s+/g, "");
	if (wanted === "") return undefined;
	let joined = "";
	const places: [number, number][] = [];
	parts.forEach((part, index) => {
		for (let at = 0; at < part.length; at++) {
			if (/\s/.test(part[at]!)) continue;
			joined += part[at];
			places.push([index, at]);
		}
	});
	const start = joined.indexOf(wanted);
	if (start < 0) return undefined;
	const [endPart, endAt] = places[start + wanted.length - 1]!;
	return { from: places[start]!, to: [endPart, endAt + 1] };
}
