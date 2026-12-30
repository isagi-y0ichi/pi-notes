// A note, the person's notes in a session, and a note as a mention in a message.

import {
	arr,
	type JsonValue,
	method,
	num,
	obj,
	oneOf,
	PersonId,
	Server,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { notesPlugin } from "./plugin.ts";

export const TEXT_MAX = 400;
export const QUOTE_MAX = 600;
/** Notes one person may keep in one session. */
export const NOTES_MAX = 200;

const Key = str({ max: 64 });
const Id = str({ max: 40 });

export const Note = obj({
	/** The note's own name, never shown. */
	key: Key,
	/** What people type after `~`; never changes once given, so references keep working. */
	id: Id,
	text: str({ max: TEXT_MAX }),
	/** The chat text it is about; empty for none. */
	quote: str({ max: QUOTE_MAX }),
	color: str({ max: 20 }),
	side: oneOf("left", "right"),
	/** Where in the free space of its side it sits, 0 to 1. */
	inset: num(),
	conversation: str({ max: 200 }),
	/** The transcript row it sticks to, and how far below that row's top; no row: the chat's start. */
	anchor: str({ max: 200 }),
	offset: num(),
});

export type Note = Static<typeof Note>;

/** The signed-in person's notes in a session. Nobody else reads them, the agent included. */
export const Notes = notesPlugin.remote("mine", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { notes: arr(Note) },
	methods: { put: method(Note), remove: method(obj({ key: Key })) },
});

/** Swatches offered at most: two rows of the menu. */
export const SWATCHES_MAX = 16;
export const FONTS_MAX = 10;
export const FONT_BYTES_MAX = 1024 * 1024;

export const FontId = str({ max: 64 });
export const FontName = str({ max: 80 });
/** A font file in base64, a third longer than its bytes. */
export const FontData = str({ max: Math.ceil(FONT_BYTES_MAX / 3) * 4 });

/** The fonts the signed-in person added. Their files are read one by one, only when used. */
export const Fonts = notesPlugin.remote("my-fonts", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { fonts: arr(obj({ id: FontId, name: FontName })) },
	methods: {
		add: method(obj({ id: FontId, name: FontName, data: FontData })),
		remove: method(obj({ id: FontId })),
		data: method(obj({ id: FontId }), str()),
	},
});

const Subject = obj({
	key: Key,
	id: Id,
	text: str({ max: TEXT_MAX }),
	quote: str({ max: QUOTE_MAX }),
	color: str({ max: 20 }),
});
export type NoteSubject = Static<typeof Subject>;

/** A note in a message. It carries the note's words as they were then, so the agent needs no access to the notes. */
export const NoteMention = defineMentionType<NoteSubject & JsonValue>(notesPlugin.id("note"), Subject);

export const subjectOf = ({ key, id, text, quote, color }: Note): NoteSubject => ({ key, id, text, quote, color });
