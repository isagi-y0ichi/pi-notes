// The swatches. A stored colour this version doesn't know shows as the first.

export const COLORS = {
	Lemon: "#fdf3a4",
	Amber: "#fbd968",
	Orange: "#ffc67a",
	Coral: "#ffb3a7",
	Pink: "#ffc0ee",
	Lilac: "#d8bcff",
	Blue: "#8dcbff",
	Green: "#92e3ab",
} as const;

export type Color = keyof typeof COLORS;
export const COLOR_NAMES = Object.keys(COLORS) as Color[];

export function paper(color: string): string {
	return Object.hasOwn(COLORS, color) ? COLORS[color as Color] : COLORS.Lemon;
}
