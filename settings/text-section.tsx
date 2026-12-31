// A note's words: their font, size and place, with a note above that shows them as chosen.

import { SegmentedControl } from "@earendil-works/elanor-react";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { messages } from "../messages.ts";
import { ACROSS, DOWN, SIZES, TextChoice, type TextLook } from "../preferences.ts";
import { FontPicker } from "./font-picker.tsx";
import { SampleNote } from "./sample-note.tsx";
import { Row, Section } from "./section.tsx";
import styles from "./settings.module.css";

const CHOICES = [
	["size", SIZES],
	["across", ACROSS],
	["down", DOWN],
] as const;

export function TextSection() {
	const { t } = useMessages(messages);
	const [look, setLook] = usePreference(TextChoice);
	const saving = useAction();
	return (
		<Section
			error={saving.error === undefined ? undefined : t("lookNotSaved")}
			hint={t("textHint")}
			title={t("text")}
		>
			<SampleNote look={look} />
			<Row label={t("font")} wide>
				<FontPicker />
			</Row>
			{CHOICES.map(([part, values]) => (
				<Row key={part} label={t(part)}>
					<SegmentedControl.Root
						aria-label={t(part)}
						className={styles.choice}
						density="compact"
						onValueChange={([next]) => {
							// Pressing the chosen one again clears it: it stays.
							if (next !== undefined)
								void saving.overlap((ctx) => setLook({ ...look, [part]: next } as TextLook, ctx));
						}}
						value={[look[part] as string]}
					>
						{values.map((value) => (
							<SegmentedControl.Item data-choice={value} key={value} value={value}>
								{t(value)}
							</SegmentedControl.Item>
						))}
					</SegmentedControl.Root>
				</Row>
			))}
		</Section>
	);
}
