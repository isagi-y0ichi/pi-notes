// A note as the person's choices make it, drawn with the notes' own styles.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { CSSProperties } from "react";
import { COLOR_NAMES, ink, paper } from "../colors.ts";
import { useNotesFont } from "../fonts.ts";
import { messages } from "../messages.ts";
import note from "../notes.module.css";
import { Swatches, type TextLook } from "../preferences.ts";
import { textStyle } from "../text-style.ts";
import { idFrom, SCALES, sizeFor } from "../words.ts";
import styles from "./settings.module.css";

export function SampleNote({ look }: { readonly look: TextLook }) {
	const { t } = useMessages(messages);
	const [colors] = usePreference(Swatches);
	const font = useNotesFont();
	const color = colors[0] ?? COLOR_NAMES[0]!;
	const words = t("fontSample");
	return (
		<div aria-hidden="true" className={styles.stage}>
			<div
				className={styles.sample}
				data-sample=""
				style={{ ...textStyle(font, look), background: paper(color), color: ink(color) } as CSSProperties}
			>
				<div className={note.glue}>~{idFrom(words, new Set())}</div>
				<div className={note.body} style={{ fontSize: sizeFor(words.length, SCALES[look.size]) }}>
					<div className={note.words}>{words}</div>
				</div>
			</div>
		</div>
	);
}
