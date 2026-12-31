// Mixing a colour in the page: a hue, its shades from pastel to deep, or a code. The system's own picker opens
// wherever it likes, over the dialog's edge.

import { Button } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { hexOf, SHADES, shadeOf } from "../colors.ts";
import { messages } from "../messages.ts";
import { MiniNote } from "../mini-note.tsx";
import styles from "./settings.module.css";

const FIRST = { hue: 80, shade: 2 };

export function ColorMixer(props: {
	readonly isTaken: (color: string) => boolean;
	readonly onAdd: (color: string) => void;
	readonly onCancel: () => void;
}) {
	const { isTaken, onAdd, onCancel } = props;
	const { t } = useMessages(messages);
	const [{ hue, shade }, setMix] = useState(FIRST);
	const [code, setCode] = useState(shadeOf(FIRST.hue, FIRST.shade));
	const color = hexOf(code);
	const mix = (next: typeof FIRST) => {
		setMix(next);
		setCode(shadeOf(next.hue, next.shade));
	};
	return (
		<div className={styles.mixer}>
			<MiniNote color={color ?? shadeOf(hue, shade)} size={72} />
			<div className={styles.mix}>
				<input
					aria-label={t("hue")}
					className={styles.hue}
					max={359}
					min={0}
					onChange={(event) => mix({ hue: event.currentTarget.valueAsNumber, shade })}
					type="range"
					value={hue}
				/>
				<div className={styles.shades}>
					{SHADES.map(([, lightness], at) => {
						const value = shadeOf(hue, at);
						return (
							<button
								aria-label={t("shade", value)}
								aria-pressed={value === color}
								className={styles.shade}
								key={lightness}
								onClick={() => mix({ hue, shade: at })}
								style={{ background: value }}
								type="button"
							/>
						);
					})}
				</div>
				<div className={styles.mixerActs}>
					<input
						aria-invalid={color === undefined}
						aria-label={t("colorCode")}
						className={styles.code}
						maxLength={7}
						onChange={(event) => setCode(event.currentTarget.value)}
						spellCheck={false}
						value={code}
					/>
					<Button className={styles.small} hierarchy="tertiary" onClick={onCancel}>
						{t("cancel")}
					</Button>
					<Button
						className={styles.small}
						disabled={color === undefined || isTaken(color)}
						hierarchy="secondary"
						onClick={() => color !== undefined && onAdd(color)}
					>
						{t("addColor")}
					</Button>
				</div>
			</div>
		</div>
	);
}
