// A note's colours: the named ones the plugin comes with, and any other as `#rrggbb`, which a note keeps itself, so it
// stays as it is when its colour is taken off the swatches.

export const COLORS: Readonly<Record<string, string>> = {
	Lemon: "#fdf3a4",
	Amber: "#fbd968",
	Orange: "#ffc67a",
	Coral: "#ffb3a7",
	Pink: "#ffc0ee",
	Lilac: "#d8bcff",
	Blue: "#8dcbff",
	Green: "#92e3ab",
};

export const COLOR_NAMES: readonly string[] = Object.keys(COLORS);
const OWN = /^#[0-9a-f]{6}$/;

/** The colour as CSS has it; one this version doesn't know shows as the first. */
export function paper(color: string): string {
	if (Object.hasOwn(COLORS, color)) return COLORS[color]!;
	return OWN.test(color) ? color : COLORS.Lemon!;
}

/** Dark or light words, whichever reads better on `color` (WCAG's relative luminance). */
export function ink(color: string): string {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const part = Number.parseInt(paper(color).slice(at, at + 2), 16) / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.19 ? "#1b1b1d" : "#ffffff";
}

/** `colors` with `value` (`#rrggbb` in any case) at the end; as they were when it is there already, under any name. */
export function withColor(colors: readonly string[], value: string): readonly string[] {
	const wanted = value.toLowerCase();
	if (!OWN.test(wanted) || colors.some((color) => paper(color) === wanted)) return colors;
	return [...colors, COLOR_NAMES.find((name) => COLORS[name] === wanted) ?? wanted];
}
