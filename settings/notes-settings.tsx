// The Notes section of the person's own settings: whether notes show, their colours, and their words.

import { ColorsSection } from "./colors-section.tsx";
import styles from "./settings.module.css";
import { ShowSection } from "./show-section.tsx";
import { TextSection } from "./text-section.tsx";

export function NotesSettings() {
	return (
		<div className={styles.settings}>
			<ShowSection />
			<ColorsSection />
			<TextSection />
		</div>
	);
}
