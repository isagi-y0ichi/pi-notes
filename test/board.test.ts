// The notes on a real page beside a real session's chat. Each case has its own server, so the file takes a minute.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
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
	await pause(900);
	await shot("pane");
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
		`document.querySelector("input[type=color]") !== null && document.querySelector("[data-font=page]") !== null`,
	);
	await pause(500);
	await ask(`(() => {
		const input = document.querySelector("input[type=color]");
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "#20405a");
		input.dispatchEvent(new Event("input", { bubbles: true }));
	})()`);
	await pause(100);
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
	await shot("own-look");
});
