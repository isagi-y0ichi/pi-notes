// The notes on the page: beside the chat, in a pane of the session, and as `~` mentions in the composer.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { command, DescriptionIcon } from "@earendil-works/pi-roam/v1/web";
import { mentionType } from "@earendil-works/pi-roam/v1/web/mentions";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { stateOf } from "./boards.ts";
import { AddNote, HideNotes } from "./commands.ts";
import { NoteMention } from "./contract.ts";
import { NotesPane } from "./contract.web.ts";
import { NoteChip, NoteSource } from "./mention.tsx";
import { messages } from "./messages.ts";
import { NotesHere } from "./notes-here.tsx";
import { NotesPaneView } from "./pane.tsx";
import { notesPlugin } from "./plugin.ts";
import { NotesSettings } from "./settings/notes-settings.tsx";
import { SETTINGS_SECTION } from "./settings/open.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, AddNote);
	command(self, HideNotes);
	preferenceSection(self, {
		name: SETTINGS_SECTION,
		title: messages.message("notes"),
		icon: DescriptionIcon,
		component: NotesSettings,
	});
	composerPart(self, { slot: "controls", part: notesPlugin.id("here"), component: NotesHere });
	composerPart(self, {
		slot: "suggestions",
		part: notesPlugin.id("tilde"),
		trigger: { character: "~" },
		completes: { kind: "mentions", types: [NoteMention.name] },
	});
	mentionType(self, NoteMention, {
		title: messages.message("notes"),
		icon: DescriptionIcon,
		source: NoteSource,
		chip: NoteChip,
		open: ({ key }, _label, { session }) =>
			session === undefined ? undefined : { kind: "side", show: () => void stateOf(session).board?.go(key) },
	});
	self.contribute(SessionParts, [
		sidePart({ token: NotesPane, title: messages.message("notes"), icon: DescriptionIcon, component: NotesPaneView }),
	]);
});
