// What the settings are laid out with: a titled section around a card, and the card's rows.

import type { ReactNode } from "react";
import styles from "./settings.module.css";

export function Section(props: {
	readonly title: string;
	readonly hint: string;
	/** Beside the title: what acts on the whole section. */
	readonly action?: ReactNode;
	readonly error?: string | undefined;
	readonly children: ReactNode;
}) {
	const { title, hint, action, error, children } = props;
	return (
		<section className={styles.section}>
			<header className={styles.header}>
				<div>
					<h3 className={styles.title}>{title}</h3>
					<p className={styles.hint}>{hint}</p>
				</div>
				{action}
			</header>
			<div className={styles.card}>{children}</div>
			{error !== undefined && (
				<p className={styles.error} role="alert">
					{error}
				</p>
			)}
		</section>
	);
}

/** A choice of the card: its name, and its control beside it, or below it when `wide`. */
export function Row(props: { readonly label: string; readonly wide?: boolean; readonly children: ReactNode }) {
	const { label, wide = false, children } = props;
	return (
		<div className={styles.row} data-wide={wide ? "" : undefined}>
			<span className={styles.label}>{label}</span>
			{children}
		</div>
	);
}
