// The fonts notes can be written in: the plugin's, Pi Roam's, and those the person adds.

import { Button } from "@earendil-works/elanor-react";
import { CheckIcon, CloseSmallIcon, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useRef, useState } from "react";
import { FONT_BYTES_MAX, FONTS_MAX, Fonts } from "../contract.ts";
import { addFace, base64Of, useFontFamily } from "../fonts.ts";
import { messages } from "../messages.ts";
import { FontChoice } from "../preferences.ts";
import styles from "./settings.module.css";

const READ = ["fonts"] as const;

export function FontPicker() {
	const { t } = useMessages(messages);
	const [choice, setChoice] = usePreference(FontChoice);
	const hold = useHeld(Fonts, {}, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const fonts = held?.data.fonts ?? [];
	const saving = useAction(held);
	const file = useRef<HTMLInputElement>(null);
	const [refused, setRefused] = useState<"fontTooBig" | "notFont">();
	const shown = choice === "page" || fonts.some(({ id }) => id === choice) ? choice : "hand";
	const pick = (id: string) => void saving.overlap((ctx) => setChoice(id, ctx));

	const add = async (chosen: File) => {
		setRefused(undefined);
		if (chosen.size > FONT_BYTES_MAX) return setRefused("fontTooBig");
		const bytes = await chosen.arrayBuffer();
		const id = crypto.randomUUID();
		try {
			await addFace(id, bytes);
		} catch {
			return setRefused("notFont");
		}
		const name = chosen.name.replace(/\.[^.]*$/, "").slice(0, 80) || t("font");
		void saving.overlap(async (ctx) => {
			await held!.plain.add({ id, name, data: base64Of(bytes) }, ctx);
			await setChoice(id, ctx);
		});
	};
	const remove = (id: string) =>
		void saving.overlap(async (ctx) => {
			if (id === choice) await setChoice("hand", ctx);
			await held!.plain.remove({ id }, ctx);
		});

	return (
		<div className={styles.fonts}>
			<ul className={styles.fontList}>
				<FontRow chosen={shown === "hand"} id="hand" name="Shantell Sans" onPick={pick} />
				<FontRow chosen={shown === "page"} id="page" name={t("pageFont")} onPick={pick} />
				{fonts.map(({ id, name }) => (
					<FontRow chosen={shown === id} id={id} key={id} name={name} onPick={pick} onRemove={remove} />
				))}
			</ul>
			<input
				accept=".woff2,.woff,.ttf,.otf"
				aria-label={t("addFont")}
				hidden
				onChange={(event) => {
					const chosen = event.currentTarget.files?.[0];
					// The same file can be chosen again after a refusal.
					event.currentTarget.value = "";
					if (chosen !== undefined) void add(chosen);
				}}
				ref={file}
				type="file"
			/>
			<div className={styles.addFont}>
				<Button
					className={styles.small}
					hierarchy="secondary"
					disabled={held === undefined || fonts.length >= FONTS_MAX}
					onClick={() => file.current?.click()}
				>
					{t("addFont")}
				</Button>
				<span className={styles.hint}>{t("fontHint")}</span>
			</div>
			{refused !== undefined && (
				<p className={styles.error} role="alert">
					{t(refused)}
				</p>
			)}
			{hold.kind === "failed" && (
				<p className={styles.error} role="alert">
					{t("fontsFailed")}
				</p>
			)}
			{saving.error !== undefined && (
				<p className={styles.error} role="alert">
					{t("lookNotSaved")}
				</p>
			)}
		</div>
	);
}

/** A font, its name and a few words in it. */
function FontRow(props: {
	readonly id: string;
	readonly name: string;
	readonly chosen: boolean;
	readonly onPick: (id: string) => void;
	readonly onRemove?: (id: string) => void;
}) {
	const { id, name, chosen, onPick, onRemove } = props;
	const { t } = useMessages(messages);
	const family = useFontFamily(id);
	return (
		<li className={styles.fontRow}>
			<button
				aria-pressed={chosen}
				className={styles.fontPick}
				data-font={id}
				onClick={() => onPick(id)}
				type="button"
			>
				<span className={styles.fontSample} style={{ fontFamily: family }}>
					{t("fontSample")}
				</span>
				<span className={styles.fontName}>{name}</span>
				<span className={styles.fontCheck}>{chosen && <CheckIcon />}</span>
			</button>
			{onRemove !== undefined && (
				<button
					aria-label={t("removeFont", name)}
					className={styles.fontRemove}
					onClick={() => onRemove(id)}
					title={t("removeFont", name)}
					type="button"
				>
					<CloseSmallIcon />
				</button>
			)}
		</li>
	);
}
