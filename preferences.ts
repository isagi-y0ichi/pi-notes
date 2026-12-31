// How the person's notes look, on every page of theirs: the swatches offered, the font they are written in, and how
// large and where on the paper.

import { arr, bool, obj, oneOf, type Static, str } from "@earendil-works/pi-roam/v1";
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

export const SIZES = ["small", "medium", "large", "huge"] as const;
export const ACROSS = ["left", "center", "right"] as const;
export const DOWN = ["top", "middle", "bottom"] as const;

const TextLook = obj({ size: oneOf(...SIZES), across: oneOf(...ACROSS), down: oneOf(...DOWN) });
export type TextLook = Static<typeof TextLook>;
export const PLAIN_TEXT: TextLook = { size: "medium", across: "center", down: "middle" };

/** How large a note's words are and where they stand on it. */
export const TextChoice = notesPlugin.preference<TextLook>("text", {
	version: 1,
	schema: TextLook,
	default: PLAIN_TEXT,
});

/** All notes put away: they stay in the pane, and come back when one is gone to or added. */
export const Hidden = notesPlugin.preference<boolean>("hidden", { version: 1, schema: bool(), default: false });
