// What the agent reads of a note someone put in a message: its words and the text it is about.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import { NoteMention, type NoteSubject } from "./contract.ts";

export default defineFacet((_host, self) => {
	mentionExpander(self, NoteMention, {
		ids: ({ id }) => [["note", `~${id}`]],
		available: () => ({ kind: "readable" }),
		expand: async (note) => ({
			kind: "expanded",
			attributes: [],
			content: [{ type: "text", text: agentText(note) }],
		}),
	});
});

export function agentText({ text, quote }: NoteSubject): string {
	const lines = text === "" ? [] : [`The person's sticky note: ${text}`];
	if (quote !== "") lines.push(`It is stuck to this text of the conversation: "${quote}"`);
	return lines.join("\n");
}
