// The pages of the pane's list.

/** Notes on a page. */
export const PAGE = 20;

/** The page `wanted` (from 0) of `count` notes, or the last one where there are fewer; `to` is the first left out. */
export function pageOf(wanted: number, count: number) {
	const pages = Math.max(1, Math.ceil(count / PAGE));
	const page = Math.min(Math.max(0, wanted), pages - 1);
	return { page, pages, from: page * PAGE, to: Math.min(count, (page + 1) * PAGE) };
}
