// The texts people read.

import { notesPlugin } from "./plugin.ts";

export const messages = notesPlugin.messages({
	en: {
		notes: "Notes",
		addNote: "Add note",
		quoteNote: "Quote in a note",
		copy: "Copy",
		write: "Write a note",
		noteText: "Note text",
		reference: "Reference",
		paste: "Paste text",
		remove: "Delete",
		removed: "Note deleted",
		undo: "Undo",
		search: "Search notes",
		previous: "Previous note",
		next: "Next note",
		empty: "No notes yet. Two-finger click in the chat to add one.",
		noMatch: "No notes match.",
		notShown: "That part of the chat is no longer shown.",
		notSaved: "Couldn't save the note. Your last change isn't stored.",
		loadFailed: "Couldn't load your notes.",
	},
});
