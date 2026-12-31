// The pane's list, a page at a time, so it stays quick however many notes there are.

import { ChevronLeftIcon, ChevronRightIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef, useState } from "react";
import type { Note } from "./contract.ts";
import { messages } from "./messages.ts";
import { MiniNote } from "./mini-note.tsx";
import styles from "./notes.module.css";
import { PAGE, pageOf } from "./pages.ts";

export function NoteList(props: {
	readonly notes: readonly Note[];
	readonly current: string | undefined;
	readonly onPick: (key: string) => void;
}) {
	const { notes, current, onPick } = props;
	const at = notes.findIndex(({ key }) => key === current);
	const [wanted, setWanted] = useState(0);
	const { page, pages, from, to } = pageOf(wanted, notes.length);
	const list = useRef<HTMLUListElement>(null);
	const focused = useRef(false);

	// Stepped to: its page, whichever is open.
	useLayoutEffect(() => {
		if (at >= 0) setWanted(Math.floor(at / PAGE));
	}, [at]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: every page starts at its top
	useLayoutEffect(() => {
		list.current?.scrollTo(0, 0);
	}, [page]);
	// In view, and with the focus when a row had it, so the arrow keys go on.
	// biome-ignore lint/correctness/useExhaustiveDependencies: again once its page is there
	useLayoutEffect(() => {
		const row = list.current?.querySelector<HTMLElement>("[aria-current='true']");
		row?.scrollIntoView({ block: "nearest" });
		if (focused.current) row?.focus({ preventScroll: true });
	}, [current, page]);

	return (
		<>
			<ul
				className={styles.list}
				onBlur={(event) => {
					// A row of the page left gives its focus to nothing: that is no leaving of the list.
					if (event.relatedTarget !== null) focused.current = event.currentTarget.contains(event.relatedTarget);
				}}
				onFocus={() => {
					focused.current = true;
				}}
				ref={list}
			>
				{notes.slice(from, to).map((note, i) => (
					<li aria-posinset={from + i + 1} aria-setsize={notes.length} key={note.key}>
						<NoteRow current={note.key === current} note={note} onPick={() => onPick(note.key)} />
					</li>
				))}
			</ul>
			{pages > 1 && (
				<PageBar count={notes.length} from={from} onPage={setWanted} page={page} pages={pages} to={to} />
			)}
		</>
	);
}

function PageBar(props: {
	readonly page: number;
	readonly pages: number;
	readonly from: number;
	readonly to: number;
	readonly count: number;
	readonly onPage: (page: number) => void;
}) {
	const { page, pages, from, to, count, onPage } = props;
	const { t } = useMessages(messages);
	const turn = (label: string, to: number, Icon: typeof ChevronLeftIcon) => (
		<button
			aria-label={label}
			className={styles.barAct}
			disabled={to < 0 || to >= pages}
			onClick={() => onPage(to)}
			title={label}
			type="button"
		>
			<Icon />
		</button>
	);
	return (
		<nav aria-label={t("pages")} className={styles.pages}>
			<span className={styles.pagesCount}>{t("shownOf", from + 1, to, count)}</span>
			<span className={styles.pagesTurn}>
				{turn(t("previousPage"), page - 1, ChevronLeftIcon)}
				<span aria-live="polite">{t("pageOf", page + 1, pages)}</span>
				{turn(t("nextPage"), page + 1, ChevronRightIcon)}
			</span>
		</nav>
	);
}

function NoteRow(props: { readonly note: Note; readonly current: boolean; readonly onPick: () => void }) {
	const { note, current, onPick } = props;
	return (
		<button aria-current={current} className={styles.row} onClick={onPick} type="button">
			<MiniNote color={note.color} seed={note.key} size={30} />
			<span className={styles.rowWords}>
				<span className={styles.rowText}>{note.text || note.quote}</span>
				<span className={styles.rowId}>~{note.id}</span>
			</span>
		</button>
	);
}
