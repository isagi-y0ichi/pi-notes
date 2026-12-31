// The notes of a session as a list beside the chat: search them, step through them, press one to go to it.

import { Text } from "@earendil-works/elanor-react";
import {
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	SettingsIcon,
	useAction,
	useHeld,
	useMessages,
	VisibilityIcon,
	VisibilityOffIcon,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, type KeyboardEvent, useState, useSyncExternalStore } from "react";
import { stateOf, subscribe } from "./boards.ts";
import { type Note, Notes } from "./contract.ts";
import { messages } from "./messages.ts";
import { NoteList } from "./note-list.tsx";
import styles from "./notes.module.css";
import { Hidden } from "./preferences.ts";
import { openSettings } from "./settings/open.ts";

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
			<PaneBar onHop={hop} onQuery={setQuery} query={query} />
			{hold.kind === "failed" && <Text role="alert">{t("loadFailed")}</Text>}
			{hold.kind === "ready" && notes.length === 0 && (
				<p className={styles.none}>{t(wanted === "" ? "empty" : "noMatch")}</p>
			)}
			<NoteList key={wanted} current={current} notes={notes} onPick={(key) => void board?.go(key)} />
		</div>
	);
}

/** The pane's head: the search, stepping, putting all notes away, and the settings. */
function PaneBar(props: {
	readonly query: string;
	readonly onQuery: (query: string) => void;
	readonly onHop: (by: 1 | -1) => void;
}) {
	const { query, onQuery, onHop } = props;
	const { t } = useMessages(messages);
	const [hidden, setHidden] = usePreference(Hidden);
	const saving = useAction();
	return (
		<div className={styles.bar}>
			<input
				aria-label={t("search")}
				className={styles.search}
				onChange={(event) => onQuery(event.currentTarget.value)}
				placeholder={t("search")}
				type="search"
				value={query}
			/>
			<div className={styles.barActs}>
				<BarButton Icon={ArrowUpwardIcon} label={t("previous")} onPress={() => onHop(-1)} />
				<BarButton Icon={ArrowDownwardIcon} label={t("next")} onPress={() => onHop(1)} />
				<BarButton
					Icon={hidden ? VisibilityOffIcon : VisibilityIcon}
					label={t(hidden ? "showNotes" : "hideNotes")}
					onPress={() => void saving.overlap((ctx) => setHidden(!hidden, ctx))}
				/>
				<BarButton Icon={SettingsIcon} label={t("settings")} onPress={openSettings} />
			</div>
		</div>
	);
}

function BarButton(props: { readonly Icon: ComponentType; readonly label: string; readonly onPress: () => void }) {
	const { Icon, label, onPress } = props;
	return (
		<button aria-label={label} className={styles.barAct} onClick={onPress} title={label} type="button">
			<Icon />
		</button>
	);
}
