// How the person's notes look, on every page of theirs: the swatches offered, and the font they are written in.

import { arr, str } from "@earendil-works/pi-roam/v1";
import { COLOR_NAMES } from "./colors.ts";
import { notesPlugin } from "./plugin.ts";

export const Swatches = notesPlugin.preference<string[]>("swatches", {
	version: 1,
	schema: arr(str({ max: 20 })),
	default: [...COLOR_NAMES],
});

/** `hand` (the plugin's), `page` (Pi Roam's own font), or the id of a font the person added. */
export const FontChoice = notesPlugin.preference<string>("font", {
	version: 1,
	schema: str({ max: 64 }),
	default: "hand",
});
