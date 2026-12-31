// The notes on a real page beside a real session's chat. Each case has its own server, so the file takes a minute.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { NOTES_MAX, type Note, Notes } from "../contract.ts";
import { agentText } from "../worker.ts";
import { type Chat, type Mouse, mouseOf, openChat } from "./chat.ts";

const SHOTS = process.env.NOTES_SHOTS;
let chat: Chat;
let mouse: Mouse;
afterEach(async () => {
	const { errors } = chat.page.browser;
	const seen = [...errors];
	await chat.page.close(context);
	assert.deepEqual(seen, [], "the page's errors");
});

const start = async (...how: Parameters<typeof openChat>) => {
	chat = await openChat(...how);
	mouse = mouseOf(chat);
};
const ask = <T>(expression: string) => chat.page.browser.evaluate<T>(expression);
const until = (expression: string) => chat.page.browser.wait(expression);
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const shot = async (name: string) => SHOTS !== undefined && chat.page.browser.screenshot(`${SHOTS}/${name}.png`);

type Box = { x: number; y: number; width: number; height: number };
const boxOf = (selector: string) =>
	ask<Box>(
		`(() => { const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x, y, width, height }; })()`,
	);
const NOTE = "[data-note]";
const labels = () => ask<string[]>(`[...document.querySelectorAll("${NOTE}")].map((note) => note.ariaLabel)`);
const saved = () => until(`document.querySelector("[data-note]:not([data-open])")?.textContent.includes("~")`);

/** The point in the chat's view at the given parts of its width and height. */
async function at(across: number, down: number): Promise<[number, number]> {
	const box = await boxOf("[data-transcript-scroller]");
	return [box.x + box.width * across, box.y + box.height * down];
}

async function write(words: string, across = 0.7, down = 0.2) {
	const scrolled = `document.querySelector("[data-transcript-scroller]").scrollTop`;
	const before = await ask<number>(scrolled);
	await mouse.click(...(await at(across, down)), "right");
	await until(`document.querySelector("[data-add-note]")?.checkVisibility()`);
	await chat.page.browser.click("[data-add-note]");
	await until(`document.activeElement?.tagName === "TEXTAREA"`);
	await mouse.type(words);
	await mouse.key("Enter");
	await saved();
	await pause(500);
	assert.equal(await ask<number>(scrolled), before, "the chat stays where it was");
}

it("adds a note by a two-finger click, and keeps it over a reload", async () => {
	await start();
	assert.equal(await ask(`document.querySelector("[data-composer]").textContent.includes("Add note")`), false);
	await write("Batch job: who owns it?");
	const before = await boxOf(NOTE);
	await chat.page.open(chat.path);
	await until(`document.querySelector("${NOTE}")?.checkVisibility()`);
	await pause(400);
	assert.deepEqual(await labels(), ["Batch job: who owns it?"]);
	assert.ok(Math.abs((await boxOf(NOTE)).y - before.y) < 3, "at the same message");
});

it("drops a note left empty", async () => {
	await start();
	await mouse.click(...(await at(0.7, 0.2)), "right");
	await chat.page.browser.click("[data-add-note]");
	await until(`document.activeElement?.tagName === "TEXTAREA"`);
	await mouse.key("Escape");
	assert.deepEqual(await labels(), []);
});

it("quotes the selected text and marks it in the chat", async () => {
	await start();
	const spot = await ask<[number, number]>(`(() => {
		const walk = document.createTreeWalker(document.querySelector("[data-transcript-scroller]"), NodeFilter.SHOW_TEXT);
		while (walk.nextNode()) if (walk.currentNode.data.includes("retry topic after")) break;
		const range = document.createRange();
		const from = walk.currentNode.data.indexOf("retry topic");
		range.setStart(walk.currentNode, from);
		range.setEnd(walk.currentNode, from + 32);
		getSelection().removeAllRanges();
		getSelection().addRange(range);
		const { x, y, width, height } = range.getBoundingClientRect();
		return [x + width / 2, y + height / 2];
	})()`);
	await mouse.click(...spot, "right");
	await until(`document.querySelector("[data-add-note]")?.textContent === "Quote in a note"`);
	await shot("quote-menu");
	await chat.page.browser.click("[data-add-note]");
	await until(`document.activeElement?.tagName === "TEXTAREA"`);
	await mouse.type("Same key on retry");
	await mouse.key("Enter");
	await saved();
	await until(
		`[...CSS.highlights].some(([, ranges]) => [...ranges].some((range) => range.toString().startsWith("retry topic after three")))`,
	);
	await pause(500);
	await shot("quoted");
});

it("sticks to the side it is dropped at, and flutters only while the chat moves", async () => {
	await start();
	await write("Pool first");
	const from = await boxOf(NOTE);
	const [x, y] = await at(0.12, 0.5);
	await mouse.drag([from.x + 20, from.y + 60], [x, y], async () => {
		await pause(60);
		await shot("held");
	});
	// Until it has settled from the drop: the calm to compare with.
	await pause(2500);
	const view = await boxOf("[data-transcript-scroller]");
	assert.ok((await boxOf(NOTE)).x < view.x + view.width / 4, "at the left");
	const bend = `(() => { const strips = document.querySelectorAll("${NOTE} [style*='rotateX']"); return Number(/rotateX\\(([\\d.-]+)/.exec(strips[strips.length - 1].style.transform)[1]); })()`;
	const rest = await ask<number>(bend);
	const most = ask<number>(
		`new Promise((done) => { let most = 0; const t = performance.now(); const look = () => { most = Math.max(most, ${bend}); performance.now() - t > 1500 ? done(most) : requestAnimationFrame(look); }; look(); })`,
	);
	const middle = await at(0.5, 0.5);
	for (let i = 0; i < 8; i++) {
		await mouse.wheel(...middle, -60);
		await pause(16);
	}
	await shot("flutter");
	const blown = await most;
	assert.ok(blown > rest + 3, `lifted: ${blown} over ${rest}`);
	await pause(2500);
	const after = await ask<number>(bend);
	assert.ok(Math.abs(after - rest) < 0.5, `calm again: ${after}, was ${rest}`);
});

it("goes into the message when dropped on the composer, and the agent reads its words", async () => {
	await start();
	await write("Batch job: who owns it?");
	const from = await boxOf(NOTE);
	const to = await boxOf("[data-composer]");
	await mouse.drag([from.x + 20, from.y + 60], [to.x + to.width / 2, to.y + 20]);
	await until(`document.querySelector("[data-composer]").textContent.includes("~batch-job")`);
	await mouse.type("find out");
	await pause(200);
	await shot("chip");
	await mouse.key("Enter");
	await until(
		`[...document.querySelectorAll("[data-row-key]")].some((row) => row.textContent.includes("~batch-job"))`,
	);
	// The stored input tells how long each block the agent read was, not its words.
	const read = agentText({ key: "", id: "batch-job", text: "Batch job: who owns it?", quote: "", color: "" });
	assert.ok(await chat.sent(`"label":"batch-job","at":0,"end":10,"outcome":"expanded"`), "expanded for the agent");
	assert.ok(await chat.sent(`"chars":${read.length}`), "the note's words are in it");
	await pause(300);
	await shot("sent");
});

it("completes a note's id after ~", async () => {
	await start();
	await write("Alert at 15 min parked");
	const box = await boxOf("[data-composer]");
	await mouse.click(box.x + 40, box.y + 20);
	await mouse.type("~al");
	await until(`document.querySelector("[data-suggestions]")?.textContent.includes("alert-15")`);
	await shot("suggest");
	await mouse.key("Enter");
	await until(`document.querySelector("[data-composer]").textContent.includes("~alert-15")`);
});

it("steps through the notes from the pane", async () => {
	await start(DESKTOP, "dark");
	await write("Second", 0.7, 0.6);
	await write("First", 0.3, 0.1);
	await chat.page.open(chat.path.replace("?", "/-/~side/isagi.notes.pane?"));
	await until(`document.querySelector("[aria-label='Next note']") !== null`);
	await pause(400);
	await chat.page.browser.click("[aria-label='Next note']");
	await until(`document.querySelector("[aria-current='true']")?.textContent.includes("First")`);
	await chat.page.browser.click("[aria-label='Next note']");
	await until(`document.querySelector("[aria-current='true']")?.textContent.includes("Second")`);
	const middles = await ask<number[]>(
		`["input[type=search]", ...["Previous note", "Next note"].map((name) => "[aria-label='" + name + "'] svg"), "[aria-label='Hide notes'] svg", "[aria-label='Next note'] + button + button svg"].map((name) => { const { y, height } = document.querySelector(name).getBoundingClientRect(); return y + height / 2; })`,
	);
	for (const middle of middles) assert.ok(Math.abs(middle - middles[0]!) < 0.6, `the bar lines up: ${middles}`);
	await pause(900);
	await shot("pane");
	// As narrow as a pane can be dragged: nothing sticks out, and the search stays long enough to type in.
	for (const width of [150, 190, 260]) {
		const [over, search] = await ask<number[]>(`(() => {
			const pane = document.querySelector("[aria-label='Next note']").parentElement.parentElement.parentElement;
			pane.style.width = "${width}px";
			const edge = pane.getBoundingClientRect().right;
			const most = Math.max(...[...pane.querySelectorAll("*")].map((part) => part.getBoundingClientRect().right));
			return [most - edge, pane.querySelector("input").getBoundingClientRect().width];
		})()`);
		assert.ok(over! <= 0 && search! >= 100, `at ${width}: ${over} over, search ${search}`);
		await shot(`pane-${width}`);
	}
});

it("tucks notes into the edge on a phone", async () => {
	await start(PHONE);
	await write("Park the account");
	await mouse.move(20, 400);
	await pause(600);
	await shot("phone");
	const note = await boxOf(NOTE);
	assert.ok(note.x > 390 - 60, `only its edge shows: ${note.x}`);
});

const SETTINGS = "?app=pi.coding.app&modal=pi.chrome.me/notes";
const pressText = (words: string) =>
	ask(
		`[...document.querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(words)}).click()`,
	);

it("offers the colours and writes in the font set in the settings", async () => {
	await start();
	await chat.page.open(chat.path.replace("?app=pi.coding.app", SETTINGS));
	await until(
		`document.querySelector("[aria-label='New colour']") !== null && document.querySelector("[data-font=page]") !== null`,
	);
	await pause(500);
	await chat.page.browser.click("[aria-label='New colour']");
	await until(`document.querySelector("[aria-label='Colour code']") !== null`);
	await ask(`(() => {
		const input = document.querySelector("[aria-label='Colour code']");
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "#20405a");
		input.dispatchEvent(new Event("input", { bubbles: true }));
	})()`);
	await pause(100);
	await shot("mixer");
	await pressText("Add colour");
	await until(`document.querySelector("[aria-label='Remove #20405a']") !== null`);
	await chat.page.browser.click("[aria-label='Remove Lemon']");
	await until(`document.querySelector("[aria-label='Remove Lemon']") === null`);

	const give = (name: string, base64: string) =>
		ask(`(() => {
			const files = new DataTransfer();
			files.items.add(new File([Uint8Array.from(atob(${JSON.stringify(base64)}), (c) => c.charCodeAt(0))], ${JSON.stringify(name)}));
			const input = document.querySelector("input[type=file][accept*=woff2]");
			input.files = files.files;
			input.dispatchEvent(new Event("change", { bubbles: true }));
		})()`);
	await give("words.ttf", "bm90IGEgZm9udA==");
	await until(`document.body.textContent.includes("isn't a font")`);
	// Any font does: the file is the plugin's own under another name.
	const font = await readFile(new URL("../fonts/shantell-sans.woff2", import.meta.url));
	await give("My hand.woff2", font.toString("base64"));
	await until(
		`[...document.querySelectorAll("[data-font][aria-pressed=true]")].some((row) => row.textContent.includes("My hand"))`,
	);
	await pause(300);
	await shot("settings");

	await chat.page.open(chat.path);
	await until(
		`document.querySelector("[data-notes-layer]")?.style.getPropertyValue("--notes-font").includes("Isagi Notes ") && !document.querySelector("[data-notes-layer]").style.getPropertyValue("--notes-font").startsWith('"Isagi Notes Hand"')`,
	);
	await mouse.click(...(await at(0.7, 0.2)), "right");
	await until(`document.querySelector("[data-add-note]")?.checkVisibility()`);
	assert.equal(await ask(`document.querySelector("[data-color=Lemon]")`), null);
	await ask(
		`[...document.querySelectorAll("[data-color='#20405a']")].find((swatch) => swatch.checkVisibility()).click()`,
	);
	await until(`document.activeElement?.tagName === "TEXTAREA"`);
	await mouse.type("On my own paper");
	await mouse.key("Enter");
	await saved();
	await pause(500);
	const look = await ask<string[]>(
		`(() => { const { style } = document.querySelector("${NOTE}"); return ["--paper", "--ink"].map((name) => style.getPropertyValue(name)); })()`,
	);
	assert.deepEqual(look, ["#20405a", "#ffffff"]);
	const family = `getComputedStyle(document.querySelector("${NOTE} [data-strip] > :last-child")).fontFamily`;
	assert.match(await ask<string>(family), /^"?Isagi Notes [0-9a-f]{8}-/, "written in the added font");
	await shot("own-look");
});

it("writes in the size and place set in the settings", async () => {
	await start();
	await write("Batch job");
	await chat.page.open(chat.path.replace("?app=pi.coding.app", SETTINGS));
	await until(`document.querySelector("[data-choice=huge]") !== null`);
	await pause(500);
	const sample = `getComputedStyle(document.querySelector("[data-sample] > :last-child"))`;
	for (const choice of ["huge", "right", "bottom"]) {
		await chat.page.browser.click(`[data-choice=${choice}]`);
		await until(`document.querySelector("[data-choice=${choice}]").ariaPressed === "true"`);
	}
	await until(`${sample}.textAlign === "right"`);
	await ask(`document.querySelector("[data-sample]").scrollIntoView({ block: "end" })`);
	await pause(300);
	await shot("text-settings");

	await chat.page.open(chat.path);
	const page = `document.querySelector("${NOTE} [data-strip] > :last-child")`;
	await until(`${page} !== null && getComputedStyle(${page}).textAlign === "right"`);
	const { fontSize, justifyContent } = await ask<Record<string, string>>(
		`(({ fontSize, justifyContent }) => ({ fontSize, justifyContent }))(getComputedStyle(${page}))`,
	);
	assert.deepEqual([fontSize, justifyContent], ["28.5px", "end"]);
	await pause(300);
	await shot("text-note");
	const box = await boxOf(NOTE);
	await mouse.click(box.x + 80, box.y + 80);
	await until(`document.activeElement?.tagName === "TEXTAREA"`);
	await pause(400);
	await shot("text-writing");
	assert.deepEqual(await ask(`[...document.querySelectorAll("[data-tool]")].map((tool) => tool.ariaLabel)`), [
		"Reference in the message",
		"Paste its text into the message",
		"Delete note",
	]);
});

it("puts all notes away, and shows them again when one is gone to", async () => {
	await start(DESKTOP, "dark");
	await write("Batch job");
	await chat.page.open(chat.path.replace("?", "/-/~side/isagi.notes.pane?"));
	const visible = `document.querySelector("${NOTE}")?.checkVisibility() === true`;
	await until(visible);
	await pause(400);
	await chat.page.browser.click("[aria-label='Hide notes']");
	await until(`!(${visible})`);
	await shot("hidden");
	await chat.page.open(chat.path.replace("?", "/-/~side/isagi.notes.pane?"));
	await until(`document.querySelector("[aria-label='Show notes']") !== null`);
	await until(`!(${visible})`);
	await pause(400);
	await chat.page.browser.click("li > [aria-current]");
	await until(visible);
	await until(`document.querySelector("[aria-label='Hide notes']") !== null`);
});

/** Saves `count` notes along the chat, `each` px apart on either side. */
async function fill(count: number, each: number) {
	const { server, as } = chat.page;
	const conversation = await ask<string>(`document.querySelector("[data-transcript]").dataset.transcript`);
	const anchor = await ask<string>(`document.querySelector("[data-scroll-anchor^='entry:']").dataset.scrollAnchor`);
	await (await server.client(as, context)).root(async (ctx) => {
		const notes = await ctx.get(Notes, { session: chat.session });
		for (let i = 0; i < count; i++) {
			const side = i % 2 === 0 ? "right" : "left";
			const place = { side, inset: 0.3, conversation, anchor, offset: Math.floor(i / 2) * each } as const;
			const note: Note = { key: `k${i}`, id: `note-${i}`, text: `Note ${i}`, quote: "", color: "Lemon", ...place };
			await notes.put(note, ctx);
		}
	}, context);
}

it("keeps only what shows in the page, and says when there is no room for more", async () => {
	await start(DESKTOP, "dark");
	await fill(NOTES_MAX, 14);
	await chat.page.open(chat.path.replace("?", "/-/~side/isagi.notes.pane?"));
	const rows = `[...document.querySelectorAll("li > [aria-current]")]`;
	await until(`${rows}.length > 0 && document.querySelector("${NOTE}") !== null`);
	await pause(500);
	const drawn = await ask<number[]>(`[${rows}.length, document.querySelectorAll("${NOTE}").length]`);
	assert.ok(drawn[0] === 20 && drawn[1]! < 60, `rows and notes in the page: ${drawn}`);
	const pages = `document.querySelector("[aria-label='Pages of notes']")`;
	assert.match(await ask<string>(`${pages}.textContent`), /1–20 of 200.*Page 1 of 10/);
	await chat.page.browser.click("[aria-label='Next page']");
	await until(`${pages}.textContent.includes("21–40 of 200")`);
	await shot("many");
	await chat.page.browser.click("[aria-label='Previous page']");
	await until(`${pages}.textContent.includes("Page 1 of 10")`);
	// Stepping goes on over the end of a page, and back.
	await chat.page.browser.click("[aria-label='Previous note']");
	await until(`${pages}.textContent.includes("Page 10 of 10")`);
	assert.equal(await ask(`document.querySelector("[aria-label='Next page']").disabled`), true);
	await chat.page.browser.click("[aria-label='Next note']");
	await until(`${pages}.textContent.includes("Page 1 of 10")`);
	await ask(`${rows}.at(-1).focus()`);
	await ask(`${rows}.at(-1).click()`);
	await until(`${rows}.at(-1).ariaCurrent === "true"`);
	await ask(
		`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))`,
	);
	await until(`${pages}.textContent.includes("Page 2 of 10") && document.activeElement === ${rows}[0]`);
	await chat.page.browser.click("[aria-label='Search notes']");
	await mouse.type("note-57");
	await until(`${rows}.length === 1`);
	await ask(`${rows}[0].click()`);
	await until(`[...document.querySelectorAll("${NOTE}")].some((note) => note.ariaLabel === "Note 57")`);
	// A scroll, as the one to the note, closes the menu.
	await pause(1200);
	await mouse.click(...(await at(0.5, 0.5)), "right");
	await until(`document.querySelector("[data-add-note]")?.checkVisibility()`);
	await chat.page.browser.click("[data-add-note]");
	await until(`document.querySelector("[data-notes-layer]").textContent.includes("This session has 200 notes")`);
	await shot("full");
});

it("piles notes on one spot, and turns to the next at a press of the count", async () => {
	await start();
	await fill(6, 10);
	await until(`document.querySelectorAll("${NOTE}").length === 2`);
	const front = `document.querySelector("${NOTE}[data-side=right]")`;
	await until(`${front}.dataset.pile === "3"`);
	await ask(`document.querySelector("[data-transcript-scroller]").scrollTo(0, 0)`);
	await pause(700);
	await shot("pile");
	const seen: string[] = [];
	for (let i = 0; i < 4; i++) {
		seen.push(await ask<string>(`${front}.ariaLabel`));
		await ask(`${front}.querySelector("[title*='notes here']").click()`);
		await pause(150);
	}
	assert.deepEqual(seen, ["Note 4", "Note 2", "Note 0", "Note 4"]);
	assert.equal(await ask(`document.querySelectorAll("${NOTE}").length`), 2);
});
