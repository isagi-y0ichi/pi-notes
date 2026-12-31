// Notes on one spot as a pile: only the front one is drawn, with how many there are.

export type Placed = {
	readonly side: "left" | "right";
	/** Across its side and down the chat, in px. */
	readonly across: number;
	readonly down: number;
	/** The higher, the further to the front. */
	readonly raised: number;
};

/** Nearer than this two notes cover more than half of each other. */
export const PILE = 76;

/** `notes` in piles, each with its front note first. A pile reaches `PILE` from its top note, however many follow. */
export function pilesOf<N extends Placed>(notes: readonly N[]): readonly (readonly [N, ...N[]])[] {
	const piles: [N, ...N[]][] = [];
	// The piles a note may still belong to: those that reach down to it.
	let open: { readonly top: N; readonly pile: [N, ...N[]] }[] = [];
	for (const note of [...notes].sort((a, b) => a.down - b.down)) {
		open = open.filter(({ top }) => note.down - top.down < PILE);
		const found = open.find(({ top }) => top.side === note.side && Math.abs(top.across - note.across) < PILE);
		if (found !== undefined) found.pile.push(note);
		else {
			const pile: [N, ...N[]] = [note];
			piles.push(pile);
			open.push({ top: note, pile });
		}
	}
	for (const pile of piles) pile.sort((a, b) => b.raised - a.raised);
	return piles;
}
