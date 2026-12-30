// A note in a message: found by typing `~`, drawn as a chip in the note's colour; a press goes to the note.

import { Mention } from "@earendil-works/elanor-react";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import type { ChipProps, SourceProps } from "@earendil-works/pi-roam/v1/web/mentions";
import { useEffect } from "react";
import { ink, paper } from "./colors.ts";
import { type NoteSubject, Notes, subjectOf } from "./contract.ts";
import styles from "./notes.module.css";
import { inChatOrder } from "./pane.tsx";

const READ = ["notes"] as const;
const MOST = 20;

export function NoteSource({ query, where, base, purpose, report }: SourceProps<NoteSubject>) {
	const wanted = base && purpose === "insert" && where.session !== undefined;
	const hold = useHeld(Notes, wanted ? { session: where.session! } : undefined, READ);
	const notes = hold.kind === "ready" ? hold.held.data.notes : undefined;
	useEffect(() => {
		if (!wanted || hold.kind === "failed") return report({ query, items: [], done: true });
		if (notes === undefined) return report({ query, items: [], done: false });
		const items = inChatOrder(notes)
			.map((note) => ({
				key: note.key,
				subject: subjectOf(note),
				label: note.id,
				hint: note.text || note.quote,
				score: Math.max(rankLabel(query, note.id), rankLabel(query, note.text)),
			}))
			.filter(({ score }) => query === "" || score > 0)
			.sort((a, b) => b.score - a.score)
			.slice(0, MOST);
		report({ query, items, done: true });
	}, [query, wanted, notes, hold.kind, report]);
	return null;
}

export function NoteChip({ subject, label, WithTooltip }: ChipProps<NoteSubject>) {
	return (
		<WithTooltip
			render={
				<Mention className={styles.chip} style={{ background: paper(subject.color), color: ink(subject.color) }} />
			}
			tooltip={subject.text || subject.quote}
		>
			~{label}
		</WithTooltip>
	);
}
