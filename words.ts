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

type Found = { readonly from: readonly [number, number]; readonly to: readonly [number, number] };

/**
 * A finder of quotes in `parts` read on: where one starts and ends, each a part's index and a place in it. White space
 * doesn't count. The parts are read once, for any number of quotes.
 */
export function quoteFinder(parts: readonly string[]): (quote: string) => Found | undefined {
	let joined = "";
	const places: [number, number][] = [];
	parts.forEach((part, index) => {
		for (let at = 0; at < part.length; at++) {
			if (/\s/.test(part[at]!)) continue;
			joined += part[at];
			places.push([index, at]);
		}
	});
	return (quote) => {
		const wanted = quote.replace(/\s+/g, "");
		const start = wanted === "" ? -1 : joined.indexOf(wanted);
		if (start < 0) return undefined;
		const [endPart, endAt] = places[start + wanted.length - 1]!;
		return { from: places[start]!, to: [endPart, endAt + 1] };
	};
}

export const SCALES = { small: 0.8, medium: 1, large: 1.25, huge: 1.5 } as const;

/** The size in px for `length` letters: long notes are written smaller, so that they fit the paper at any scale. */
export function sizeFor(length: number, scale: number): number {
	// Letters that fit go down with the square of their size.
	const room = 1 / scale ** 2;
	if (length <= 32 * room) return 19 * scale;
	if (length <= 90 * room) return 16 * scale;
	return length <= 130 * room ? 13 * scale : Math.min(13, 13 * scale);
}
