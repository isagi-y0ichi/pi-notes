// The plugin's commands in ⌘K.

import { type Command, DescriptionIcon, VisibilityOffIcon } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { notesPlugin } from "./plugin.ts";

export const AddNote: Command = {
	id: notesPlugin.id("add"),
	title: messages.message("addNote"),
	icon: DescriptionIcon,
};

export const HideNotes: Command = {
	id: notesPlugin.id("hide"),
	title: messages.message("hideOrShow"),
	icon: VisibilityOffIcon,
};
