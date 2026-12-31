// The notes over one transcript: where they stick, how they are dragged, written and blown about. It draws outside
// React because every note moves on each frame; `notes-here.tsx` gives it the saved notes and saves what it says.

import { COLOR_NAMES, COLORS, ink, paper } from "./colors.ts";
import { NOTES_MAX, type Note, QUOTE_MAX, TEXT_MAX } from "./contract.ts";
import { icon } from "./icons.ts";
import styles from "./notes.module.css";
import { el, Paper, SIZE } from "./paper.ts";
import { pilesOf } from "./piles.ts";
import type { TextLook } from "./preferences.ts";
import { textStyle } from "./text-style.ts";
import { idFrom, quoteFinder, SCALES } from "./words.ts";

export type Words = Record<
	| "addNote"
	| "quoteNote"
	| "copy"
	| "write"
	| "noteText"
	| "reference"
	| "paste"
	| "remove"
	| "removed"
	| "undo"
	| "notShown"
	| "full",
	string
> & { readonly pile: (count: number) => string };

export type BoardHost = {
	readonly words: Words;
	readonly conversation: string;
	readonly save: (note: Note) => void;
	readonly remove: (key: string) => void;
	readonly reference: (note: Note) => void;
	readonly paste: (text: string) => void;
	/** The composer the notes can be dropped on. */
	readonly composer: () => Element | null;
	/** Notes put away are wanted again: one is gone to or added. */
	readonly reveal: () => void;
	/** The note stepped to or opened, for the pane's list. */
	readonly current: (key: string | undefined) => void;
};

type Shown = {
	note: Note;
	readonly paper: Paper;
	/** Where it is and where it belongs, from the layer's origin. */
	x: number;
	y: number;
	vx: number;
	vy: number;
	homeX: number;
	homeY: number;
	placed: boolean;
	held: boolean;
	/** Wind of its own: being dragged, dropped or stepped to. */
	gust: number;
	tilt: number;
	/** Pulled out of the edge it is tucked into where the chat leaves no room. */
	out: boolean;
	hover: boolean;
	/** Its turn in the order notes were made and brought to the front. */
	raised: number;
	/** The front one of its pile, or alone. */
	front: boolean;
	/** In the page: near what shows. The others are only remembered. */
	near: boolean;
	/** Changed since it was drawn. */
	stale: boolean;
	readonly count: HTMLElement;
};

const GAP = 8;
const TAB = 14;
/** Scroll speed, in px per ms, that gives full wind; slower than the least gives none (an answer streaming in). */
const FULL_WIND = 3.2;
const LEAST_WIND = 0.12;
const PAGES_BACK = 40;
/** How far above and below the view notes are in the page already, so none appears late in a quick scroll. */
const MARGIN = 240;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const still = matchMedia("(prefers-reduced-motion: reduce)");

export class Board {
	readonly #scroller: HTMLElement;
	readonly #content: HTMLElement;
	readonly #host: BoardHost;
	readonly #layer = el("div", styles.layer);
	readonly #tools = el("div", styles.tools);
	readonly #menu = el("div", styles.menu);
	readonly #toast = el("div", styles.toast);
	readonly #shown = new Map<string, Shown>();
	/** Those in the page; only they are moved. */
	readonly #near = new Set<Shown>();
	readonly #off = new AbortController();
	readonly #resized: ResizeObserver;
	readonly #changed: MutationObserver;
	readonly #ranges = new Map<Range, string>();
	#open: Shown | undefined;
	#current: Shown | undefined;
	#colors: readonly string[] = COLOR_NAMES;
	#color = "Lemon";
	#scale = 1;
	#hidden = false;
	#seq = 0;
	#wind = 0;
	#frame = 0;
	#last = 0;
	#scrolledAt = 0;
	#scrollTop = 0;
	#marking: ReturnType<typeof setTimeout> | undefined;
	#toasting: ReturnType<typeof setTimeout> | undefined;

	constructor(scroller: HTMLElement, host: BoardHost) {
		this.#scroller = scroller;
		this.#content = scroller.firstElementChild as HTMLElement;
		this.#host = host;
		this.#layer.dataset.notesLayer = "";
		this.#layer.append(this.#tools, this.#menu, this.#toast);
		this.#tools.popover = "manual";
		this.#toast.popover = "manual";
		this.#toast.setAttribute("role", "status");
		this.#menu.popover = "auto";
		scroller.append(this.#layer);
		this.#scrollTop = scroller.scrollTop;
		const on = { signal: this.#off.signal };
		scroller.addEventListener("scroll", () => this.#onScroll(), { ...on, passive: true });
		// A right click selects the word under it on macOS: only what was selected before it counts as a quote.
		let selected = "";
		const remember = () => {
			selected = getSelection()?.toString() ?? "";
		};
		scroller.addEventListener("pointerdown", remember, { ...on, capture: true });
		scroller.addEventListener("contextmenu", (event) => this.#onMenu(event, selected), on);
		document.addEventListener("pointerdown", (event) => this.#onPressElsewhere(event), { ...on, capture: true });
		this.#resized = new ResizeObserver(() => this.#layout());
		this.#resized.observe(scroller);
		this.#resized.observe(this.#content);
		this.#changed = new MutationObserver(() => {
			this.#layout();
			this.#markSoon();
		});
		this.#changed.observe(this.#content, { childList: true, subtree: true });
		this.#drawTools();
	}

	get attached(): boolean {
		return this.#scroller.isConnected && this.#content.isConnected;
	}

	close(): void {
		if (this.#open !== undefined) this.#finish();
		this.#off.abort();
		this.#resized.disconnect();
		this.#changed.disconnect();
		cancelAnimationFrame(this.#frame);
		clearTimeout(this.#marking);
		clearTimeout(this.#toasting);
		this.#unmark();
		this.#layer.remove();
	}

	/** The saved notes as they are now. A note being written or held keeps what the person has in hand. */
	sync(notes: readonly Note[]): void {
		const kept = new Set(notes.map((note) => note.key));
		for (const [key, shown] of this.#shown)
			if (!kept.has(key) && shown !== this.#open && !shown.held) this.#take(shown);
		for (const note of notes) {
			const shown = this.#shown.get(note.key);
			if (shown === undefined) this.#show(note);
			else if (shown !== this.#open && !shown.held && !sameNote(shown.note, note)) {
				shown.note = note;
				this.#draw(shown);
			}
		}
		this.#layout();
		this.#markSoon();
	}

	/** How the person set their notes: the swatches offered, the font as CSS has it, and its size and place. */
	look(colors: readonly string[], font: string, text: TextLook): void {
		for (const [name, value] of Object.entries(textStyle(font, text))) this.#layer.style.setProperty(name, value);
		if (this.#scale !== SCALES[text.size]) {
			this.#scale = SCALES[text.size];
			for (const shown of this.#shown.values()) this.#draw(shown);
		}
		this.#colors = colors.length === 0 ? COLOR_NAMES : colors;
		if (!this.#colors.includes(this.#color)) this.#color = this.#colors[0]!;
		this.#drawTools();
	}

	/** Puts all notes away with their marks in the text, or shows them again. */
	hide(hidden: boolean): void {
		if (hidden === this.#hidden) return;
		if (hidden && this.#open !== undefined) this.#finish();
		if (hidden) this.#choose(undefined);
		this.#hidden = hidden;
		this.#cull();
		this.#markSoon();
	}

	#reveal(): void {
		if (!this.#hidden) return;
		this.hide(false);
		this.#host.reveal();
	}

	/** Starts a note in the middle of what shows (the command). */
	add(): void {
		const box = this.#scroller.getBoundingClientRect();
		const words = this.#quoted(getSelection()?.toString() ?? "");
		this.#make(this.#color, box.top + box.height / 3, "right", words);
	}

	/** Scrolls to a note and lets it flutter, loading earlier messages until its own is there. */
	async go(key: string): Promise<void> {
		const shown = this.#shown.get(key);
		if (shown === undefined) return;
		this.#reveal();
		if (this.#open !== undefined) this.#finish();
		this.#choose(shown);
		for (let page = 0; this.#row(shown.note.anchor) === undefined; page++) {
			const edge = this.#content.querySelector("[data-transcript-edge='more'], [data-transcript-load-earlier]");
			if (edge === null || page >= PAGES_BACK) return this.#say(this.#host.words.notShown);
			this.#scroller.scrollTop = 0;
			if (edge instanceof HTMLButtonElement) edge.click();
			await new Promise((done) => setTimeout(done, 250));
			if (this.#off.signal.aborted || this.#current !== shown) return;
		}
		this.#layout();
		const view = this.#scroller.getBoundingClientRect();
		const top = this.#layer.getBoundingClientRect().top + shown.homeY - view.top;
		this.#scroller.scrollBy({ top: top - (view.height - SIZE) / 2, behavior: still.matches ? "auto" : "smooth" });
		shown.gust = 1;
		this.#wake();
		setTimeout(() => {
			shown.gust = Math.max(shown.gust, 0.8);
			this.#wake();
		}, 380);
	}

	// ── Notes ──────────────────────────────────────────────────────────────────────────────────────────────────────

	#show(note: Note): Shown {
		const shown: Shown = {
			note,
			paper: new Paper(++this.#seq),
			x: 0,
			y: 0,
			vx: 0,
			vy: 0,
			homeX: 0,
			homeY: 0,
			placed: false,
			held: false,
			gust: 0,
			tilt: 0,
			out: false,
			hover: false,
			raised: this.#seq,
			front: true,
			near: false,
			stale: true,
			count: el("span", styles.count),
		};
		const { root } = shown.paper;
		shown.count.setAttribute("aria-hidden", "true");
		// Not a press on the note, which would open or drag it.
		shown.count.addEventListener("pointerdown", (event) => event.stopPropagation());
		shown.count.addEventListener("click", () => this.#flip(shown));
		root.append(shown.count);
		root.dataset.note = note.key;
		root.addEventListener("pointerdown", (event) => this.#grab(event, shown));
		root.addEventListener("pointerenter", (event) => event.pointerType === "mouse" && this.#hover(shown, true));
		root.addEventListener("pointerleave", () => this.#hover(shown, false));
		root.addEventListener("focus", () => this.#hover(shown, root.matches(":focus-visible")));
		root.addEventListener("blur", () => this.#hover(shown, false));
		root.addEventListener("keydown", (event) => {
			if (event.target !== root || (event.key !== "Enter" && event.key !== " ")) return;
			event.preventDefault();
			event.stopPropagation();
			this.#write(shown);
		});
		this.#shown.set(note.key, shown);
		return shown;
	}

	#draw(shown: Shown): void {
		shown.stale = !shown.near;
		if (shown.stale) return;
		const { note, paper: sheet } = shown;
		sheet.draw(note, paper(note.color), ink(note.color), this.#scale);
	}

	/** Puts the front note of a pile to its back. */
	#flip(front: Shown): void {
		const { side } = front.note;
		const pile = pilesOf(this.#piled()).find(([first]) => first.shown === front);
		if (pile === undefined || pile.length < 2) return;
		front.raised = pile.at(-1)!.raised - 1;
		front.out = false;
		const next = pile[1]!.shown;
		next.hover = side === next.note.side && front.hover;
		front.hover = false;
		this.#arrange();
		if (next.hover) this.#aim(next);
	}

	/** What piles are made of: every note in its place. One being written or held is on its own. */
	#piled() {
		const { left, right, width } = this.#room();
		const spare = { left: left - SIZE - 2 * GAP, right: width - right - SIZE - 2 * GAP };
		return [...this.#shown.values()]
			.filter((shown) => shown.placed && !shown.held && shown !== this.#open)
			.map((shown) => ({
				shown,
				side: shown.note.side,
				across: Math.max(0, spare[shown.note.side]) * shown.note.inset,
				down: shown.homeY,
				raised: shown.raised,
			}));
	}

	/** Finds the piles again, and what of them belongs in the page. */
	#arrange(): void {
		for (const shown of this.#shown.values()) shown.front = true;
		for (const [first, ...under] of pilesOf(this.#piled())) {
			const { root } = first.shown.paper;
			for (const { shown } of under) shown.front = false;
			if (under.length === 0) delete root.dataset.pile;
			else {
				root.dataset.pile = String(under.length + 1);
				first.shown.count.textContent = String(under.length + 1);
				first.shown.count.title = this.#host.words.pile(under.length + 1);
			}
		}
		this.#cull();
	}

	/** Keeps only the notes near the view in the page. Runs within a scroll's event, before that frame is drawn. */
	#cull(): void {
		const origin = this.#layer.getBoundingClientRect().top;
		const top = this.#scroller.getBoundingClientRect().top - origin - MARGIN;
		const bottom = top + this.#scroller.clientHeight + 2 * MARGIN;
		for (const shown of this.#shown.values()) {
			const { root } = shown.paper;
			const inView = shown.placed && shown.homeY + SIZE > top && shown.homeY < bottom;
			const wanted =
				shown === this.#open || shown.held || (!this.#hidden && inView && (shown.front || shown === this.#current));
			if (wanted) {
				root.style.setProperty("--raised", String(shown.raised));
				root.dataset.side = shown.note.side;
			}
			if (wanted === shown.near) continue;
			shown.near = wanted;
			if (wanted) {
				this.#near.add(shown);
				if (shown.stale) this.#draw(shown);
				shown.paper.step(performance.now() / 1000, 0.001, 0, 0, false, false);
				this.#put(shown);
				this.#layer.append(root);
			} else {
				this.#near.delete(shown);
				root.remove();
				shown.hover = false;
				[shown.x, shown.y, shown.vx, shown.vy] = [shown.homeX, shown.homeY, 0, 0];
			}
		}
	}

	#take(shown: Shown): void {
		this.#shown.delete(shown.note.key);
		this.#near.delete(shown);
		shown.paper.root.remove();
		if (this.#open === shown) {
			this.#open = undefined;
			this.#tools.hidePopover();
		}
		if (this.#current === shown) this.#choose(undefined);
		this.#arrange();
	}

	#hover(shown: Shown, hover: boolean): void {
		shown.hover = hover;
		this.#aim(shown);
	}

	#choose(shown: Shown | undefined): void {
		const before = this.#current;
		this.#current = shown;
		if (before !== undefined && before !== shown) {
			before.out = false;
			this.#aim(before);
		}
		if (shown !== undefined) {
			shown.out = true;
			shown.raised = ++this.#seq;
			this.#aim(shown);
		}
		if (before !== shown) this.#arrange();
		this.#host.current(shown?.note.key);
	}

	/** Makes a note at height `clientY`, in the hand to write; the emptier side where the wanted spot is taken. */
	#make(color: string, clientY: number, wanted: "left" | "right", quote: string, anchor?: HTMLElement): void {
		if (this.#open !== undefined) this.#finish();
		if (this.#shown.size >= NOTES_MAX) {
			this.#say(this.#host.words.full);
			return;
		}
		this.#reveal();
		this.#color = color;
		const top = clientY - this.#layer.getBoundingClientRect().top - 14;
		const free = (side: string, y: number) =>
			![...this.#shown.values()].some(
				(other) => other.placed && other.note.side === side && Math.abs(other.homeY - y) < SIZE + GAP,
			);
		const other = wanted === "left" ? "right" : "left";
		let [side, y]: ["left" | "right", number] = [wanted, top];
		search: for (let step = 0; step < 8; step++)
			for (const candidate of [wanted, other] as const)
				if (free(candidate, top + step * 60)) {
					[side, y] = [candidate, top + step * 60];
					break search;
				}
		const note: Note = {
			key: crypto.randomUUID(),
			id: "",
			text: "",
			quote,
			color,
			side,
			inset: 0.3,
			conversation: this.#host.conversation,
			...this.#stick(y, anchor),
		};
		const shown = this.#show(note);
		this.#layout();
		shown.y -= 26;
		shown.gust = 0.7;
		this.#write(shown);
		this.#markSoon();
	}

	// ── Where notes stick ──────────────────────────────────────────────────────────────────────────────────────────

	#row(anchor: string): HTMLElement | undefined {
		if (anchor === "") return this.#content;
		return this.#content.querySelector<HTMLElement>(`[data-scroll-anchor="${CSS.escape(anchor)}"]`) ?? undefined;
	}

	/** The stored message a note at `y` belongs to: only those keep their name, so never a run or a live answer. */
	#stick(y: number, wanted?: HTMLElement): { anchor: string; offset: number } {
		const origin = this.#layer.getBoundingClientRect().top;
		let found: HTMLElement | undefined;
		for (const row of this.#content.querySelectorAll<HTMLElement>("[data-scroll-anchor^='entry:']")) {
			if (found !== undefined && row.getBoundingClientRect().top - origin > y + 20) break;
			found = row;
			if (row === wanted) break;
		}
		const at = (found ?? this.#content).getBoundingClientRect().top - origin;
		return { anchor: found?.dataset.scrollAnchor ?? "", offset: Math.round(y - at) };
	}

	/** Finds every note's place again; what moved with the chat moves at once, without a spring. */
	#layout(): void {
		const origin = this.#layer.getBoundingClientRect();
		const { height } = this.#content.getBoundingClientRect();
		const top = this.#content.getBoundingClientRect().top - origin.top;
		const lowest = top + Math.max(height, this.#scroller.clientHeight) - SIZE - GAP;
		const room = this.#room();
		// Many notes stick to one row: each is looked up once.
		const rows = new Map<string, number | undefined>();
		for (const shown of this.#shown.values()) {
			const { anchor } = shown.note;
			if (!rows.has(anchor)) {
				const box = this.#row(anchor)?.getBoundingClientRect();
				rows.set(anchor, box === undefined ? undefined : box.top - origin.top);
			}
			const row = rows.get(anchor);
			if (row === undefined) {
				shown.placed = false;
				continue;
			}
			const y = clamp(row + shown.note.offset, top + GAP, Math.max(top + GAP, lowest));
			const x = this.#sideX(shown, room);
			if (!shown.placed) {
				[shown.x, shown.y] = [x, y];
				shown.placed = true;
			} else if (!shown.held) {
				shown.x += x - shown.homeX;
				shown.y += y - shown.homeY;
			}
			[shown.homeX, shown.homeY] = [x, y];
		}
		this.#arrange();
		this.#wake();
	}

	/** The space beside the conversation's text on each side, from the layer's origin. */
	#room(): { left: number; right: number; width: number } {
		const origin = this.#layer.getBoundingClientRect().left;
		const box = this.#content.getBoundingClientRect();
		const style = getComputedStyle(this.#content);
		return {
			left: box.left + Number.parseFloat(style.paddingLeft) - origin,
			right: box.right - Number.parseFloat(style.paddingRight) - origin,
			width: this.#scroller.clientWidth,
		};
	}

	#sideX(shown: Shown, { left, right, width } = this.#room()): number {
		const out = shown.out || shown.hover || shown === this.#open;
		if (shown.note.side === "left") {
			const spare = left - SIZE - 2 * GAP;
			if (spare >= 0) return GAP + spare * shown.note.inset;
			return out ? GAP : Math.max(TAB, left - GAP) - SIZE;
		}
		const spare = width - right - SIZE - 2 * GAP;
		if (spare >= 0) return right + GAP + spare * shown.note.inset;
		return out ? width - SIZE - GAP : Math.min(width - TAB, right + GAP);
	}

	/** Its side's place anew, reached with a spring (pulled out, tucked in, dropped). */
	#aim(shown: Shown): void {
		shown.homeX = this.#sideX(shown);
		this.#wake();
	}

	// ── Motion ─────────────────────────────────────────────────────────────────────────────────────────────────────

	#onScroll(): void {
		const now = performance.now();
		const moved = Math.abs(this.#scroller.scrollTop - this.#scrollTop);
		const speed = moved / Math.max(8, now - this.#scrolledAt);
		// The first event after a rest measures the rest, not the speed.
		if (now - this.#scrolledAt < 200 && speed > LEAST_WIND)
			this.#wind = Math.max(this.#wind, Math.min(1, speed / FULL_WIND));
		this.#scrolledAt = now;
		this.#scrollTop = this.#scroller.scrollTop;
		if (this.#menu.matches(":popover-open")) this.#menu.hidePopover();
		if (this.#shown.size === 0) return;
		this.#cull();
		this.#wake();
	}

	#wake(): void {
		if (this.#frame !== 0) return;
		this.#last = performance.now();
		this.#frame = requestAnimationFrame((now) => this.#step(now));
	}

	#step(now: number): void {
		const dt = clamp((now - this.#last) / 1000, 0.001, 0.032);
		this.#last = now;
		this.#wind *= Math.exp(-dt / 0.32);
		let moving = this.#wind > 0.004;
		const held = [...this.#near].some((shown) => shown.held);
		const origin = held ? this.#layer.getBoundingClientRect() : undefined;
		let n = 0;
		for (const shown of this.#near) {
			n++;
			if (!shown.placed && !shown.held) continue;
			shown.gust *= Math.exp(-dt / 0.28);
			shown.tilt *= Math.exp(-dt / 0.12);
			if (shown.held) moving = true;
			else if (this.#spring(shown, dt)) moving = true;
			const flat = shown === this.#open;
			const blown = Math.max(this.#wind * (0.8 + 0.2 * Math.sin(n * 5)), shown.gust, shown.held ? 0.16 : 0);
			const wind = still.matches || flat ? 0 : Math.min(1, blown);
			if (shown.paper.step(now / 1000, dt, wind, shown.tilt, flat, shown.held) || Math.abs(shown.tilt) > 0.05)
				moving = true;
			this.#put(shown, origin);
		}
		if (this.#open !== undefined) this.#placeTools(this.#open);
		this.#frame = moving ? requestAnimationFrame((next) => this.#step(next)) : 0;
	}

	/** Draws a note where it is. Held, it is in the browser's top layer, over the composer too, and counts from the window. */
	#put(shown: Shown, origin?: DOMRect): void {
		const x = shown.x + (shown.held && origin !== undefined ? origin.left : 0);
		const y = shown.y + (shown.held && origin !== undefined ? origin.top : 0);
		const { style } = shown.paper.root;
		style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)${shown.held ? " scale(1.04)" : ""}`;
	}

	#spring(shown: Shown, dt: number): boolean {
		const { homeX, homeY } = shown;
		if (still.matches) [shown.x, shown.y] = [homeX, homeY];
		else {
			shown.vx += ((homeX - shown.x) * 210 - shown.vx * 25) * dt;
			shown.vy += ((homeY - shown.y) * 210 - shown.vy * 25) * dt;
			shown.x += shown.vx * dt;
			shown.y += shown.vy * dt;
		}
		const left =
			Math.abs(homeX - shown.x) + Math.abs(homeY - shown.y) + (Math.abs(shown.vx) + Math.abs(shown.vy)) * 0.02;
		if (left > 0.3) return true;
		[shown.x, shown.y, shown.vx, shown.vy] = [homeX, homeY, 0, 0];
		return false;
	}

	#grab(event: PointerEvent, shown: Shown): void {
		if (event.button !== 0 || event.ctrlKey || !event.isPrimary) return;
		if ((event.target as Element).closest("textarea") !== null) return;
		event.preventDefault();
		const origin = () => this.#layer.getBoundingClientRect();
		const { root } = shown.paper;
		const start = { x: event.clientX, y: event.clientY };
		const grip = { x: start.x - origin().left - shown.x, y: start.y - origin().top - shown.y };
		let last = { ...start, t: performance.now() };
		const done = new AbortController();
		const on = { signal: AbortSignal.any([done.signal, this.#off.signal]) };
		const follow = () => {
			if (!shown.held) return;
			shown.x = last.x - origin().left - grip.x;
			shown.y = last.y - origin().top - grip.y;
			this.#wake();
		};
		const overComposer = () => {
			const box = this.#host.composer()?.getBoundingClientRect();
			return box !== undefined && last.x > box.left && last.x < box.right && last.y > box.top && last.y < box.bottom;
		};
		const lightComposer = (lit: boolean) => {
			const composer = this.#host.composer();
			if (composer instanceof HTMLElement)
				composer.style.outline = lit ? "2px solid var(--semantic-color-focus-ring)" : "";
		};
		addEventListener(
			"pointermove",
			(move) => {
				if (move.pointerId !== event.pointerId) return;
				if (!shown.held) {
					if (Math.hypot(move.clientX - start.x, move.clientY - start.y) < 5) return;
					if (this.#open !== undefined) this.#finish();
					// Finishing removes a note left empty.
					if (!this.#shown.has(shown.note.key)) return done.abort();
					shown.held = true;
					// The rest of its pile stays, with a front of its own.
					this.#arrange();
					root.popover = "manual";
					root.showPopover();
				}
				const now = performance.now();
				const speed = Math.hypot(move.clientX - last.x, move.clientY - last.y) / Math.max(8, now - last.t);
				shown.gust = Math.max(shown.gust, Math.min(0.8, speed / 2.6));
				shown.tilt = clamp(shown.tilt + (move.clientX - last.x) * 0.22, -13, 13);
				last = { x: move.clientX, y: move.clientY, t: now };
				follow();
				lightComposer(overComposer());
			},
			on,
		);
		this.#scroller.addEventListener("scroll", follow, on);
		const end = (ended: PointerEvent) => {
			if (ended.pointerId !== event.pointerId) return;
			done.abort();
			if (!shown.held) {
				if (ended.type === "pointerup" && shown !== this.#open) this.#write(shown);
				return;
			}
			lightComposer(false);
			shown.held = false;
			root.hidePopover();
			root.popover = null;
			shown.vx = 0;
			shown.vy = 0;
			if (ended.type === "pointerup") {
				if (overComposer()) this.#host.reference(shown.note);
				else this.#drop(shown);
			}
			this.#arrange();
			this.#wake();
		};
		addEventListener("pointerup", end, on);
		addEventListener("pointercancel", end, on);
	}

	/** Sticks a dropped note to its nearer side, where it was let go. */
	#drop(shown: Shown): void {
		const { left, right, width } = this.#room();
		const side = shown.x + SIZE / 2 < width / 2 ? "left" : "right";
		const spare = side === "left" ? left - SIZE - 2 * GAP : width - right - SIZE - 2 * GAP;
		const from = side === "left" ? GAP : right + GAP;
		const inset = spare > 0 ? clamp((shown.x - from) / spare, 0, 1) : shown.note.inset;
		const { x, y } = shown;
		shown.note = { ...shown.note, side, inset, ...this.#stick(y) };
		this.#layout();
		// `#layout` moved it along with its place; it springs there from the hand instead.
		[shown.x, shown.y] = [x, y];
		shown.gust = Math.max(shown.gust, 0.45);
		this.#host.save(shown.note);
	}

	// ── Writing ────────────────────────────────────────────────────────────────────────────────────────────────────

	#write(shown: Shown): void {
		if (this.#open === shown) return;
		if (this.#open !== undefined) this.#finish();
		this.#open = shown;
		this.#choose(shown);
		this.#arrange();
		const { root } = shown.paper;
		root.dataset.open = "";
		const words = el("textarea", styles.field);
		words.value = shown.note.text;
		words.maxLength = TEXT_MAX;
		words.placeholder = this.#host.words.write;
		words.setAttribute("aria-label", this.#host.words.noteText);
		words.addEventListener("input", () => {
			shown.note = { ...shown.note, text: words.value };
		});
		words.addEventListener("keydown", (event) => {
			// The page's own keys (send, focus the composer) are not for this field.
			event.stopPropagation();
			if (event.isComposing) return;
			if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
				event.preventDefault();
				this.#finish();
				// Not to the note: focused, it would stay pulled out over the text.
				this.#scroller.focus({ preventScroll: true });
			}
		});
		const editor = el("div", styles.editor);
		if (shown.note.quote !== "") editor.append(el("div", styles.quote, shown.note.quote));
		editor.append(words);
		root.append(editor);
		this.#press(shown.note.color);
		// In place before it has the caret: typing scrolls the chat to wherever the field is.
		this.#put(shown);
		this.#tools.showPopover();
		this.#placeTools(shown);
		if (shown.note.text === "" || matchMedia("(pointer: fine)").matches) words.focus({ preventScroll: true });
		this.#wake();
	}

	/** Ends the writing: names and saves the note, or drops one left empty. */
	#finish(): void {
		const shown = this.#open;
		if (shown === undefined) return;
		this.#open = undefined;
		shown.out = false;
		this.#tools.hidePopover();
		delete shown.paper.root.dataset.open;
		shown.paper.root.querySelector(`.${styles.editor}`)?.remove();
		const text = shown.note.text.trim();
		if (text === "" && shown.note.quote === "") {
			const saved = shown.note.id !== "";
			this.#take(shown);
			if (saved) this.#host.remove(shown.note.key);
			return;
		}
		const taken = new Set([...this.#shown.values()].map(({ note }) => note.id));
		const id = shown.note.id === "" ? idFrom(text || shown.note.quote, taken) : shown.note.id;
		shown.note = { ...shown.note, text, id };
		shown.gust = 0.3;
		this.#draw(shown);
		this.#aim(shown);
		this.#arrange();
		this.#host.save(shown.note);
	}

	#delete(shown: Shown): void {
		const { note } = shown;
		this.#take(shown);
		this.#markSoon();
		if (note.id === "") return;
		this.#host.remove(note.key);
		this.#say(this.#host.words.removed, () => {
			this.#show(note);
			this.#layout();
			this.#markSoon();
			this.#host.save(note);
		});
	}

	#onPressElsewhere(event: PointerEvent): void {
		const at = event.target as Node;
		if (this.#open !== undefined) {
			if (!this.#open.paper.root.contains(at) && !this.#tools.contains(at)) this.#finish();
		} else if (this.#current !== undefined && !this.#layer.contains(at) && this.#scroller.contains(at))
			this.#choose(undefined);
	}

	#swatches(pick: (color: string) => void): HTMLElement {
		const row = el("div", styles.swatches);
		for (const color of this.#colors) {
			const swatch = el("button", styles.swatch);
			swatch.type = "button";
			swatch.dataset.color = color;
			swatch.title = color;
			swatch.setAttribute("aria-label", color);
			swatch.style.setProperty("--paper", paper(color));
			swatch.addEventListener("click", () => pick(color));
			row.append(swatch);
		}
		return row;
	}

	#press(color: string): void {
		for (const swatch of this.#tools.querySelectorAll<HTMLElement>("[data-color]"))
			swatch.setAttribute("aria-pressed", String(swatch.dataset.color === color));
	}

	#drawTools(): void {
		const { words } = this.#host;
		const act = (shape: Parameters<typeof icon>[0], label: string, run: (shown: Shown) => void) => {
			const button = el("button", styles.tool);
			button.append(icon(shape));
			button.title = label;
			button.setAttribute("aria-label", label);
			button.dataset.tool = shape;
			button.type = "button";
			button.addEventListener("click", () => this.#open !== undefined && run(this.#open));
			return button;
		};
		// Only a note with words has something to give the chat.
		const give = (send: (note: Note) => void) => (shown: Shown) => {
			this.#finish();
			if (this.#shown.has(shown.note.key)) send(shown.note);
		};
		const acts = el("div", styles.acts);
		acts.append(
			act(
				"mention",
				words.reference,
				give((note) => this.#host.reference(note)),
			),
			act(
				"paste",
				words.paste,
				give((note) => this.#host.paste([note.quote && `> ${note.quote}\n\n`, note.text].join(""))),
			),
			act("remove", words.remove, (shown) => this.#delete(shown)),
		);
		const swatches = this.#swatches((color) => {
			const shown = this.#open;
			if (shown === undefined) return;
			this.#color = color;
			shown.note = { ...shown.note, color };
			this.#draw(shown);
			this.#press(color);
			this.#markSoon();
		});
		this.#tools.replaceChildren(swatches, acts);
		if (this.#open !== undefined) this.#press(this.#open.note.color);
	}

	#placeTools(shown: Shown): void {
		const origin = this.#layer.getBoundingClientRect();
		const view = this.#scroller.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = this.#tools;
		const top = origin.top + shown.y;
		const below = top + SIZE + GAP;
		const y = below + height > view.bottom ? top - height - GAP : below;
		const x = clamp(origin.left + shown.x + (SIZE - width) / 2, view.left + 4, view.right - width - 4);
		this.#tools.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
		this.#tools.style.visibility = top + SIZE < view.top || top > view.bottom ? "hidden" : "visible";
	}

	// ── The two-finger click ───────────────────────────────────────────────────────────────────────────────────────

	#quoted(words: string): string {
		return words.replace(/\s+/g, " ").trim().slice(0, QUOTE_MAX);
	}

	#onMenu(event: MouseEvent, selectedBefore: string): void {
		// Shift gives the browser's own menu; so do links, pictures and fields, whose menu people need.
		if (
			event.shiftKey ||
			(event.target as Element).closest("a[href], img, input, textarea, [contenteditable='true']") !== null
		)
			return;
		event.preventDefault();
		const over = (event.target as Element).closest<HTMLElement>("[data-note]");
		if (over !== null) {
			const shown = this.#shown.get(over.dataset.note!);
			if (shown !== undefined) this.#write(shown);
			return;
		}
		if (this.#open !== undefined) this.#finish();
		const selection = getSelection();
		if (selectedBefore === "") selection?.removeAllRanges();
		const quote = this.#quoted(selectedBefore);
		const from = quote === "" || !selection?.rangeCount ? undefined : selection.getRangeAt(0);
		const row = from?.startContainer.parentElement?.closest<HTMLElement>("[data-scroll-anchor]") ?? undefined;
		const y = from === undefined ? event.clientY : from.getBoundingClientRect().top;
		const view = this.#scroller.getBoundingClientRect();
		const side = event.clientX < view.left + view.width / 2 ? "left" : "right";
		const make = (color: string) => {
			this.#menu.hidePopover();
			this.#make(color, y, side, quote, row);
			selection?.removeAllRanges();
		};
		const { words } = this.#host;
		const add = el("button", styles.act, quote === "" ? words.addNote : words.quoteNote);
		add.type = "button";
		add.dataset.addNote = "";
		add.addEventListener("click", () => make(this.#color));
		const parts: HTMLElement[] = [add, this.#swatches(make)];
		if (selectedBefore !== "") {
			const copy = el("button", styles.act, words.copy);
			copy.type = "button";
			copy.addEventListener("click", () => {
				this.#menu.hidePopover();
				navigator.clipboard.writeText(selectedBefore).catch(() => undefined);
			});
			parts.push(copy);
		}
		this.#menu.replaceChildren(...parts);
		this.#menu.showPopover();
		const { offsetWidth: width, offsetHeight: height } = this.#menu;
		const x = clamp(event.clientX, 4, innerWidth - width - 4);
		this.#menu.style.transform = `translate(${x}px, ${clamp(event.clientY, 4, innerHeight - height - 4)}px)`;
	}

	#say(text: string, undo?: () => void): void {
		clearTimeout(this.#toasting);
		const hide = () => this.#toast.hidePopover();
		this.#toast.replaceChildren(el("span", undefined, text));
		if (undo !== undefined) {
			const button = el("button", styles.act, this.#host.words.undo);
			button.type = "button";
			button.addEventListener("click", () => {
				hide();
				undo();
			});
			this.#toast.append(button);
		}
		this.#toast.showPopover();
		const view = this.#scroller.getBoundingClientRect();
		const x = view.left + (view.width - this.#toast.offsetWidth) / 2;
		this.#toast.style.transform = `translate(${x}px, ${view.bottom - this.#toast.offsetHeight - 12}px)`;
		this.#toasting = setTimeout(hide, 6000);
	}

	// ── The quoted text, marked in the chat ────────────────────────────────────────────────────────────────────────

	#markSoon(): void {
		clearTimeout(this.#marking);
		this.#marking = setTimeout(() => this.#mark(), 200);
	}

	#unmark(): void {
		for (const [range, name] of this.#ranges) CSS.highlights?.get(name)?.delete(range);
		this.#ranges.clear();
	}

	/** Marks with the browser's highlights, which draw over the transcript without changing its elements. */
	#mark(): void {
		this.#unmark();
		if (CSS.highlights === undefined || this.#hidden) return;
		// Quotes of one row are looked for in one reading of it.
		const read = new Map<string, { readonly nodes: Text[]; readonly find: ReturnType<typeof quoteFinder> }>();
		const textOf = (anchor: string) => {
			const known = read.get(anchor);
			if (known !== undefined) return known;
			const nodes: Text[] = [];
			// A selection may run on into the rows below.
			let row: Element | null | undefined = this.#row(anchor);
			for (let i = 0; i < 6 && row != null; i++, row = row === this.#content ? null : row.nextElementSibling) {
				const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
				while (walker.nextNode()) nodes.push(walker.currentNode as Text);
			}
			const made = { nodes, find: quoteFinder(nodes.map((node) => node.data)) };
			read.set(anchor, made);
			return made;
		};
		for (const { note } of this.#shown.values()) {
			if (note.quote === "") continue;
			const { nodes, find } = textOf(note.anchor);
			const found = find(note.quote);
			if (found === undefined) continue;
			const range = document.createRange();
			range.setStart(nodes[found.from[0]]!, found.from[1]);
			range.setEnd(nodes[found.to[0]]!, found.to[1]);
			const name = markOf(note.color);
			let highlight = CSS.highlights.get(name);
			if (highlight === undefined) {
				highlight = new Highlight();
				CSS.highlights.set(name, highlight);
			}
			highlight.add(range);
			this.#ranges.set(range, name);
		}
	}
}

function sameNote(a: Note, b: Note): boolean {
	return (Object.keys(a) as (keyof Note)[]).every((field) => a[field] === b[field]);
}

const marked = new Set<string>();

/**
 * The browser highlight of quotes on `color`. An own colour's rule goes in a sheet made by script: the page's policy
 * refuses a `<style>`, not these.
 */
function markOf(color: string): string {
	if (paper(color) !== color) return `isagi-notes-${Object.hasOwn(COLORS, color) ? color : "Lemon"}`;
	const name = `isagi-notes-${color.slice(1)}`;
	if (!marked.has(name)) {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`::highlight(${name}) { background-color: ${color}; color: ${ink(color)}; }`);
		document.adoptedStyleSheets.push(sheet);
		marked.add(name);
	}
	return name;
}
