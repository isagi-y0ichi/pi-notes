// One note as a sheet of paper: strips hinged one below the other, glued along the top, bent by the wind.

import styles from "./notes.module.css";
import { sizeFor } from "./words.ts";

export const SIZE = 160;
const STRIPS = [25, 27, 27, 27, 27, 27];

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
	const made = document.createElement(tag);
	if (className !== undefined) made.className = className;
	if (text !== undefined) made.textContent = text;
	return made;
}

export type Face = { readonly id: string; readonly text: string; readonly quote: string; readonly color: string };

export class Paper {
	readonly root = el("div", styles.note);
	/** Turned as a whole: a note's own slant, and its swing in the hand. */
	readonly #sheet = el("div", styles.sheet);
	readonly #shadow = el("div", styles.shadow);
	readonly #strips: HTMLElement[] = [];
	readonly #slices: HTMLElement[] = [];
	readonly #pages: HTMLElement[] = [];
	readonly #phase: number;
	readonly #slant: number;
	/** How far the wind lifts it now, 0 to about 1, and how fast that changes. */
	#lift = 0;
	#speed = 0;

	constructor(seed: number) {
		this.#phase = seed * 1.7;
		this.#slant = (((seed * 37) % 7) - 3) * 0.7;
		this.root.tabIndex = 0;
		this.root.setAttribute("role", "button");
		this.root.append(this.#shadow, this.#sheet);
		let parent = this.#sheet;
		let top = 0;
		STRIPS.forEach((height, i) => {
			const strip = el("div", styles.strip);
			strip.style.top = `${i === 0 ? 0 : STRIPS[i - 1]}px`;
			strip.style.height = `${height}px`;
			const slice = el("div", styles.slice);
			const page = el("div", styles.page);
			page.style.top = `${-top}px`;
			slice.append(page);
			strip.append(slice);
			parent.append(strip);
			this.#strips.push(strip);
			this.#slices.push(slice);
			this.#pages.push(page);
			parent = strip;
			top += height;
		});
	}

	draw(face: Face, color: string, words: string, scale: number): void {
		this.root.style.setProperty("--ink", words);
		this.root.style.setProperty("--paper", color);
		this.root.setAttribute("aria-label", face.text || face.quote);
		this.#pages.forEach((page, i) => {
			page.replaceChildren(...drawFace(face, scale));
			// The strips repeat one face: a screen reader reads the note's label.
			page.setAttribute("aria-hidden", "true");
			page.dataset.strip = String(i);
		});
	}

	/** Moves on by `dt` seconds in `wind` (0 to 1); answers whether it still moves. */
	step(t: number, dt: number, wind: number, tilt: number, flat: boolean, held: boolean): boolean {
		this.#speed += ((wind - this.#lift) * 120 - this.#speed * 11) * dt;
		this.#lift += this.#speed * dt;
		const lift = Math.max(0, this.#lift);
		let bent = 0;
		for (let i = 1; i < STRIPS.length; i++) {
			const rest = flat ? 0 : i > 3 ? 1.6 : 0.4;
			const wave = 9 * Math.sin(t * (11 + 9 * lift) - i * 0.95 + this.#phase) * (0.35 + i * 0.16);
			// Never through the page behind it.
			const angle = Math.max(-bent, rest + lift * (2 + 2.4 * i + wave));
			bent += angle;
			this.#strips[i]!.style.transform = `rotateX(${angle.toFixed(2)}deg)`;
			const shade = Math.sin((Math.min(90, bent) * Math.PI) / 180) * 0.17;
			this.#slices[i]!.style.setProperty("--shade", shade.toFixed(3));
		}
		const slant = flat ? 0 : this.#slant;
		this.#sheet.style.transform = `rotateZ(${(slant + tilt + lift * 1.6 * Math.sin(t * 7 + this.#phase)).toFixed(2)}deg)`;
		this.#shadow.style.transform = `translateY(${(lift * 13 + (held ? 9 : 0)).toFixed(1)}px) rotate(${slant}deg)`;
		this.#shadow.style.opacity = (0.23 - lift * 0.09).toFixed(3);
		return Math.abs(wind - this.#lift) + Math.abs(this.#speed) * 0.1 > 0.002;
	}
}

function drawFace({ id, text, quote }: Omit<Face, "color">, scale: number): HTMLElement[] {
	const length = text.length + (quote === "" ? 0 : 34);
	const body = el("div", styles.body);
	body.style.fontSize = `${sizeFor(length, scale)}px`;
	if (quote !== "") body.append(el("div", styles.quote, quote));
	body.append(el("div", styles.words, text));
	return [el("div", styles.glue, id === "" ? "" : `~${id}`), body];
}
