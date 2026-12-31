// Whether the notes show beside the chat.

import { Switch } from "@earendil-works/elanor-react";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { messages } from "../messages.ts";
import { Hidden } from "../preferences.ts";
import { Row, Section } from "./section.tsx";

export function ShowSection() {
	const { t } = useMessages(messages);
	const [hidden, setHidden] = usePreference(Hidden);
	const saving = useAction();
	return (
		<Section
			error={saving.error === undefined ? undefined : t("lookNotSaved")}
			hint={t("chatHint")}
			title={t("chat")}
		>
			<Row label={t("showNotes")}>
				<Switch.Root
					aria-label={t("showNotes")}
					checked={!hidden}
					onCheckedChange={(shown) => void saving.overlap((ctx) => setHidden(!shown, ctx))}
				>
					<Switch.Thumb />
				</Switch.Root>
			</Row>
		</Section>
	);
}
