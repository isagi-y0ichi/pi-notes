// The notes of a session as a list beside the chat: search them, step through them, press one to go to it.

import { Text } from "@earendil-works/elanor-react";
import { SettingsIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type KeyboardEvent, useState, useSyncExternalStore } from "react";
import { stateOf, subscribe } from "./boards.ts";
import { paper } from "./colors.ts";
import { type Note, Notes } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./notes.module.css";
import { openSettings } from "./settings.tsx";

const READ = ["notes"] as const;

/** The order of the chat: by message, then by height. */
export function inChatOrder(notes: readonly Note[]): readonly Note[] {
	const place = ({ anchor }: Note) => (anchor === "" ? 0 : Number(anchor.slice("entry:".length)));
	return [...notes].sort((a, b) => place(a) - place(b) || a.offset - b.offset);
}

export function NotesPaneView({ session, conversation }: SidePartProps<undefined>) {
	const { t } = useMessages(messages);
	const hold = useHeld(Notes, { session }, READ);
	const { board, current } = useSyncExternalStore(subscribe, () => stateOf(session));
	const [query, setQuery] = useState("");
	const all = hold.kind === "ready" ? hold.held.data.notes : [];
	const wanted = query.trim().toLowerCase();
	const notes = inChatOrder(all.filter((note) => note.conversation === String(conversation))).filter((note) =>
		`~${note.id} ${note.text} ${note.quote}`.toLowerCase().includes(wanted),
	);
	const hop = (by: 1 | -1) => {
		if (notes.length === 0) return;
		const at = notes.findIndex((note) => note.key === current);
		const next = at < 0 ? (by > 0 ? 0 : notes.length - 1) : (at + by + notes.length) % notes.length;
		void board?.go(notes[next]!.key);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
		event.preventDefault();
		hop(event.key === "ArrowDown" ? 1 : -1);
	};
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys step the list from any control in it
		<div className={styles.pane} onKeyDown={onKeyDown}>
			<div className={styles.bar}>
				<input
					aria-label={t("search")}
					className={styles.search}
					onChange={(event) => setQuery(event.currentTarget.value)}
					placeholder={t("search")}
					type="search"
					value={query}
				/>
				<button aria-label={t("previous")} className={styles.act} onClick={() => hop(-1)} type="button">
					↑
				</button>
				<button aria-label={t("next")} className={styles.act} onClick={() => hop(1)} type="button">
					↓
				</button>
				<button
					aria-label={t("settings")}
					className={styles.act}
					onClick={openSettings}
					title={t("settings")}
					type="button"
				>
					<SettingsIcon />
				</button>
			</div>
			{hold.kind === "failed" && <Text role="alert">{t("loadFailed")}</Text>}
			{hold.kind === "ready" && notes.length === 0 && (
				<p className={styles.none}>{t(wanted === "" ? "empty" : "noMatch")}</p>
			)}
			<ul className={styles.list}>
				{notes.map((note) => (
					<li key={note.key}>
						<button
							aria-current={note.key === current}
							className={styles.row}
							onClick={() => void board?.go(note.key)}
							type="button"
						>
							<span className={styles.dot} style={{ background: paper(note.color) }} />
							<span className={styles.rowWords}>
								<span className={styles.rowText}>{note.text || note.quote}</span>
								<span className={styles.rowId}>~{note.id}</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
