// The swatches: small notes that a press takes off, and a last one that opens the mixer for another colour.

import { Button } from "@earendil-works/elanor-react";
import { AddIcon, CloseSmallIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useState } from "react";
import { COLOR_NAMES, withColor } from "../colors.ts";
import { SWATCHES_MAX } from "../contract.ts";
import { messages } from "../messages.ts";
import { MiniNote } from "../mini-note.tsx";
import { Swatches } from "../preferences.ts";
import { ColorMixer } from "./color-mixer.tsx";
import { Section } from "./section.tsx";
import styles from "./settings.module.css";

export function ColorsSection() {
	const { t } = useMessages(messages);
	const [colors, setColors] = usePreference(Swatches);
	const saving = useAction();
	const [mixing, setMixing] = useState(false);
	const save = (next: readonly string[]) => void saving.overlap((ctx) => setColors([...next], ctx));
	const usual = colors.length === COLOR_NAMES.length && colors.every((color, at) => color === COLOR_NAMES[at]);
	return (
		<Section
			action={
				!usual && (
					<Button
						className={styles.small}
						density="compact"
						hierarchy="tertiary"
						onClick={() => save(COLOR_NAMES)}
					>
						{t("resetColors")}
					</Button>
				)
			}
			error={saving.error === undefined ? undefined : t("lookNotSaved")}
			hint={t("colorsHint")}
			title={t("colors")}
		>
			<ul className={styles.swatches}>
				{colors.map((color) => (
					<li key={color}>
						<button
							aria-label={t("removeColor", color)}
							className={styles.swatch}
							disabled={colors.length === 1}
							onClick={() => save(colors.filter((other) => other !== color))}
							title={t("removeColor", color)}
							type="button"
						>
							<MiniNote color={color} plain size={34} />
							<span className={styles.remove}>
								<CloseSmallIcon />
							</span>
						</button>
					</li>
				))}
				{colors.length < SWATCHES_MAX && (
					<li>
						<button
							aria-expanded={mixing}
							aria-label={t("newColor")}
							className={styles.addSwatch}
							onClick={() => setMixing(!mixing)}
							title={t("newColor")}
							type="button"
						>
							<AddIcon />
						</button>
					</li>
				)}
			</ul>
			{mixing && colors.length < SWATCHES_MAX && (
				<ColorMixer
					isTaken={(color) => withColor(colors, color) === colors}
					onAdd={(color) => {
						save(withColor(colors, color));
						setMixing(false);
					}}
					onCancel={() => setMixing(false)}
				/>
			)}
		</Section>
	);
}
