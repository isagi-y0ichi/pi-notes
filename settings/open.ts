// The settings' name in the address, and going to them.

import { MeModalRoute, meRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";

export const SETTINGS_SECTION = "notes";

export function openSettings(): void {
	openModalRoute(MeModalRoute, meRoute.format({ kind: "section", name: SETTINGS_SECTION }));
}
