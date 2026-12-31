// A note drawn small, wherever one is named or its colour offered: its glue, a few lines, and a folded corner.

import type { CSSProperties } from "react";
import { ink, paper } from "./colors.ts";
import styles from "./mini-note.module.css";

const TILTS = [-5, 4, -3, 6, -6, 3];

export function MiniNote(props: {
	readonly color: string;
	readonly size: number;
	/** Gives each note a slant of its own, the same every time; none lies straight. */
	readonly seed?: string;
	/** Without lines. */
	readonly plain?: boolean;
}) {
	const { color, size, seed, plain = false } = props;
	const tilt = seed === undefined ? 0 : TILTS[[...seed].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TILTS.length];
	const style = { "--paper": paper(color), "--ink": ink(color), "--size": `${size}px`, "--tilt": `${tilt}deg` };
	return (
		<span
			aria-hidden="true"
			className={styles.mini}
			data-mini-note=""
			data-plain={plain ? "" : undefined}
			style={style as CSSProperties}
		/>
	);
}
