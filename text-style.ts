// The person's font, size and alignment as the CSS properties a note's words are drawn with.

import type { TextLook } from "./preferences.ts";
import { SCALES } from "./words.ts";

const PLACES = { top: "start", middle: "center", bottom: "end" } as const;

export function textStyle(font: string, { size, across, down }: TextLook) {
	return {
		"--notes-font": font,
		"--notes-scale": String(SCALES[size]),
		"--notes-across": across,
		"--notes-down": PLACES[down],
	};
}
