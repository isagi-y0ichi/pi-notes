// Puts the person's notes beside the chat a composer writes to. A composer part, since that is where a plugin gets the
// chat it is in and a way to insert into the message; it draws nothing in the composer.

import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import { useAction, useCommand, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useRef, useState } from "react";
import { Board, type BoardHost } from "./board.ts";
import { setState } from "./boards.ts";
import { AddNote, HideNotes } from "./commands.ts";
import { NOTES_MAX, type Note, NoteMention, Notes, subjectOf } from "./contract.ts";
import { useNotesFont } from "./fonts.ts";
import { messages } from "./messages.ts";
import styles from "./notes.module.css";
import { Hidden, Swatches, TextChoice } from "./preferences.ts";

export function NotesHere(props: ComposerButtonProps) {
	const { session, conversation } = props.where;
	// A new session's screen has no chat yet.
	if (session === undefined || conversation === undefined) return null;
	return (
		<SessionNotes key={`${session} ${conversation}`} {...props} where={{ ...props.where, session, conversation }} />
	);
}

type Here = MentionWhere & Required<Pick<MentionWhere, "session" | "conversation">>;
const READ = ["notes"] as const;

function SessionNotes({ where, insert, focus }: ComposerButtonProps & { readonly where: NonNullable<Here> }) {
	const session = where.session!;
	const conversation = String(where.conversation);
	const { t } = useMessages(messages);
	const mark = useRef<HTMLSpanElement>(null);
	const hold = useHeld(Notes, { session }, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const saving = useAction(held);
	const [board, setBoard] = useState<Board>();
	const notes = held?.data.notes;

	const [hidden, setHidden] = usePreference(Hidden);
	const looking = useAction();
	const hide = (next: boolean) => void looking.overlap((ctx) => setHidden(next, ctx));
	const latest = useRef({ insert, focus, held, saving, hide });
	latest.current = { insert, focus, held, saving, hide };

	useEffect(() => {
		const words = {
			addNote: t("addNote"),
			quoteNote: t("quoteNote"),
			copy: t("copy"),
			write: t("write"),
			noteText: t("noteText"),
			reference: t("reference"),
			paste: t("paste"),
			remove: t("remove"),
			removed: t("removed"),
			undo: t("undo"),
			notShown: t("notShown"),
			full: t("full", NOTES_MAX),
			pile: (count: number) => t("pile", count),
		};
		const put = (value: Parameters<typeof insert>[0]) => {
			latest.current.insert(value);
			latest.current.focus();
		};
		const host: BoardHost = {
			words,
			conversation,
			save: (note) => void latest.current.saving.overlap(async (ctx) => latest.current.held!.plain.put(note, ctx)),
			remove: (key) =>
				void latest.current.saving.overlap(async (ctx) => latest.current.held!.plain.remove({ key }, ctx)),
			reference: (note) => put([chipOf(note), " "]),
			paste: (text) => put(text),
			composer: () => mark.current?.closest("[data-composer]") ?? null,
			reveal: () => latest.current.hide(false),
			current: (key) => setState(session, { current: key }),
		};
		let shown: Board | undefined;
		// The transcript is drawn beside the composer, before or after it, and anew when the chat loads again.
		const look = () => {
			if (shown?.attached) return;
			shown?.close();
			const scroller = scrollerNear(mark.current, conversation);
			shown = scroller === undefined ? undefined : new Board(scroller, host);
			setState(session, { board: shown, current: undefined });
			setBoard(shown);
		};
		look();
		const drawn = new MutationObserver(look);
		drawn.observe(document.body, { childList: true, subtree: true });
		return () => {
			drawn.disconnect();
			shown?.close();
			setState(session, { board: undefined });
		};
	}, [session, conversation, t]);

	const [colors] = usePreference(Swatches);
	const font = useNotesFont();
	const [text] = usePreference(TextChoice);
	useEffect(() => board?.look(colors, font, text), [board, colors, font, text]);
	useEffect(() => board?.hide(hidden), [board, hidden]);

	useEffect(() => {
		if (board !== undefined && notes !== undefined)
			board.sync(notes.filter((note) => note.conversation === conversation));
	}, [board, notes, conversation]);

	useCommand(AddNote, board === undefined || held === undefined ? undefined : () => board.add());
	useCommand(HideNotes, () => hide(!hidden));

	const wrong = hold.kind === "failed" ? t("loadFailed") : saving.error === undefined ? undefined : t("notSaved");
	return (
		<span ref={mark} className={styles.here}>
			{wrong !== undefined && <span role="alert">{wrong}</span>}
		</span>
	);
}

/** The transcript of `conversation` in the nearest frame around the composer. */
function scrollerNear(from: Element | null, conversation: string): HTMLElement | undefined {
	const wanted = `[data-transcript="${CSS.escape(conversation)}"] [data-transcript-scroller]`;
	for (let at = from?.parentElement; at != null; at = at.parentElement) {
		const found = at.querySelector<HTMLElement>(wanted);
		if (found?.firstElementChild) return found;
	}
	return undefined;
}

export function chipOf(note: Note) {
	return {
		kind: "mention" as const,
		id: crypto.randomUUID(),
		label: note.id,
		type: NoteMention.name,
		subject: subjectOf(note),
	};
}
