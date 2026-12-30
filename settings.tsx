// The Notes section of the person's own settings: the swatches and the font, each with what the person adds.

import { Button, Text } from "@earendil-works/elanor-react";
import { RowHeading, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute, meRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useRef, useState } from "react";
import { COLOR_NAMES, ink, paper, withColor } from "./colors.ts";
import { FONT_BYTES_MAX, FONTS_MAX, Fonts, SWATCHES_MAX } from "./contract.ts";
import { addFace, base64Of, useFontFamily } from "./fonts.ts";
import { messages } from "./messages.ts";
import styles from "./notes.module.css";
import { FontChoice, Swatches } from "./preferences.ts";

export const SETTINGS_SECTION = "notes";

export function openSettings(): void {
	openModalRoute(MeModalRoute, meRoute.format({ kind: "section", name: SETTINGS_SECTION }));
}

export function NotesSettings() {
	return (
		<div className={styles.settings}>
			<ColorSettings />
			<FontSettings />
		</div>
	);
}

function ColorSettings() {
	const { t } = useMessages(messages);
	const [colors, setColors] = usePreference(Swatches);
	const saving = useAction();
	const [picked, setPicked] = useState("#c5e86c");
	const save = (next: readonly string[]) => void saving.overlap((ctx) => setColors([...next], ctx));
	const added = withColor(colors, picked);
	const usual = colors.length === COLOR_NAMES.length && colors.every((color, at) => color === COLOR_NAMES[at]);
	return (
		<section>
			<RowHeading>{t("colors")}</RowHeading>
			<ul className={styles.colorList}>
				{colors.map((color) => (
					<li key={color}>
						<button
							aria-label={t("removeColor", color)}
							className={styles.colorCard}
							disabled={colors.length === 1}
							onClick={() => save(colors.filter((other) => other !== color))}
							style={{ background: paper(color), color: ink(color) }}
							title={t("removeColor", color)}
							type="button"
						>
							×
						</button>
					</li>
				))}
			</ul>
			<div className={styles.settingsRow}>
				<input
					aria-label={t("newColor")}
					className={styles.colorInput}
					onChange={(event) => setPicked(event.currentTarget.value)}
					type="color"
					value={picked}
				/>
				<Button
					hierarchy="secondary"
					disabled={added === colors || colors.length >= SWATCHES_MAX}
					onClick={() => save(added)}
				>
					{t("addColor")}
				</Button>
				{!usual && (
					<Button onClick={() => save(COLOR_NAMES)} hierarchy="tertiary">
						{t("resetColors")}
					</Button>
				)}
			</div>
			<p className={styles.hint}>{t("colorsHint")}</p>
			{saving.error !== undefined && <Text role="alert">{t("lookNotSaved")}</Text>}
		</section>
	);
}

const READ = ["fonts"] as const;

function FontSettings() {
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
		<section>
			<RowHeading>{t("font")}</RowHeading>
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
			<div className={styles.settingsRow}>
				<Button
					hierarchy="secondary"
					disabled={held === undefined || fonts.length >= FONTS_MAX}
					onClick={() => file.current?.click()}
				>
					{t("addFont")}
				</Button>
			</div>
			<p className={styles.hint}>{t("fontHint")}</p>
			{refused !== undefined && <Text role="alert">{t(refused)}</Text>}
			{hold.kind === "failed" && <Text role="alert">{t("fontsFailed")}</Text>}
			{saving.error !== undefined && <Text role="alert">{t("lookNotSaved")}</Text>}
		</section>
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
			</button>
			{onRemove !== undefined && (
				<button
					aria-label={t("removeFont", name)}
					className={styles.act}
					onClick={() => onRemove(id)}
					title={t("removeFont", name)}
					type="button"
				>
					×
				</button>
			)}
		</li>
	);
}
