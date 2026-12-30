// The fonts notes can be written in, and loading one the person added. Its bytes go to the page's fonts directly: the
// page's policy refuses fonts by any address but the server's own.

import type { Context } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useState } from "react";
import { Fonts } from "./contract.ts";
import { FontChoice } from "./preferences.ts";

export const HAND = '"Isagi Notes Hand", cursive';
export const PAGE_FONT = "var(--semantic-font-family-ui, sans-serif)";
const READ = ["fonts"] as const;

const familyOf = (id: string) => `Isagi Notes ${id}`;
/** Base64 both ways, by hand: `Uint8Array.fromBase64` is too new for some browsers people have. */
export function base64Of(bytes: ArrayBuffer): string {
	const all = new Uint8Array(bytes);
	let text = "";
	// Spread in parts: a call takes only so many arguments.
	for (let at = 0; at < all.length; at += 8192) text += String.fromCharCode(...all.subarray(at, at + 8192));
	return btoa(text);
}

function bytesOf(data: string): ArrayBuffer {
	return Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0)).buffer;
}

const loading = new Map<string, Promise<void>>();

/** Puts `bytes` among the page's fonts as `id`'s; rejects when they are no font the browser reads. */
export async function addFace(id: string, bytes: ArrayBuffer): Promise<void> {
	document.fonts.add(await new FontFace(familyOf(id), bytes).load());
}

/** The font `choice` names, as CSS has it: the plugin's until an added one is loaded, or where it is gone. */
export function useFontFamily(choice: string): string {
	const added = choice !== "hand" && choice !== "page";
	const hold = useHeld(Fonts, added ? {} : undefined, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const known = held?.data.fonts.some(({ id }) => id === choice) ?? false;
	const read = useAction(held);
	const [loaded, setLoaded] = useState<string>();
	const { overlap } = read;
	useEffect(() => {
		if (!known || held === undefined) return;
		let shown = true;
		const load = async (ctx: Context) => {
			let face = loading.get(choice);
			if (face === undefined) {
				face = held.plain.data({ id: choice }, ctx).then((data) => addFace(choice, bytesOf(data)));
				loading.set(choice, face);
				// Tried again the next time it is wanted.
				face.catch(() => loading.delete(choice));
			}
			await face;
			if (shown) setLoaded(choice);
		};
		void overlap(load);
		return () => {
			shown = false;
		};
	}, [known, choice, held, overlap]);
	if (choice === "page") return PAGE_FONT;
	return known && loaded === choice ? `"${familyOf(choice)}", ${HAND}` : HAND;
}

/** The font the person's notes are written in. */
export function useNotesFont(): string {
	const [choice] = usePreference(FontChoice);
	return useFontFamily(choice);
}
