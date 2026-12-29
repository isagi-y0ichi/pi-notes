// For the tests: a real page of a real server on a session whose chat is long enough to scroll, and a mouse.

import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";

const SOURCE = fileURLToPath(new URL("../", import.meta.url));

/** The plugin as an install has it: without its dev dependencies, whose own Pi Roam a real server would not take. */
export async function installed(): Promise<string> {
	const root = join(await mkdtemp(join(tmpdir(), "pi-notes-plugin-")), "pi-notes");
	await cp(SOURCE, root, { recursive: true, filter: (from) => !/node_modules|\/\.git$|\/test$/.test(from) });
	return root;
}

const ANSWERS = [
	"Start by separating two causes: more messages arriving, or each message taking longer.\n\nCompare the produce rate with the consume rate over the same window. If the produce rate is flat while lag grows, the consumer slowed down.",
	"Then the consumer is the problem. A drop that sharp usually means a downstream call got slow, because the poll loop waits for it.\n\nCheck the p99 of the ledger write between 6:45 and 7:15pm.",
	"That fits. The batch job and the consumer compete for the same connections, so each write queues.\n\nMove the batch job off the primary, or give the consumer its own connection pool. The pool is quicker to ship, but it only limits the damage.",
	"Send a message to a retry topic after three attempts, then to a dead letter topic. Keep the original key so that ordering per account survives the detour.",
	"Keep a small table of parked account IDs. The consumer checks it before processing.\n\nRelease the account only after its oldest parked message succeeds.",
];
const ASKED = [
	"Our settlement consumer falls behind every evening. Where do I start?",
	"Produce rate is flat. Consume rate drops by half around 7pm.",
	"Ledger p99 goes from 12ms to 180ms at 7pm. There's a batch job on the same database.",
	"What happens to messages that fail during that window?",
	"Ordering per account matters. Let's park the account.",
];

export type Chat = {
	readonly page: OpenedPage;
	readonly session: SessionId;
	readonly path: string /** Whether the stored conversation comes to hold `text`, as JSON. */;
	readonly sent: (text: string) => Promise<boolean>;
};

export async function openChat(viewport: Viewport = DESKTOP, colorScheme: "light" | "dark" = "light"): Promise<Chat> {
	const page = await openPage(
		{
			plugins: [await installed(), TEST_MODEL_PROVIDER],
			as: owner,
			viewport,
			colorScheme,
			ownServer: "its session's worker",
		},
		context,
	);
	const { server, as } = page;
	const folder = ids.folder(await mkdtemp(join(tmpdir(), "pi-notes-")));
	const by = { kind: "person", person: as.person } as const;
	const { home, pi } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);
		const { workspace } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Payments", input: { folder }, by },
			ctx,
		);
		return { home: workspace, pi };
	}, context);
	const provider = await testModelProvider(server, { workspace: home, by: as, script: ANSWERS }, context);
	const session = await server.host.root(async (ctx) => {
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const things = await ctx.get(Things, {});
		const { workspace } = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Consumer lag", input: { model }, by },
			ctx,
		);
		return sessionOf(workspace);
	}, context);
	const talk = async <T>(fn: (feed: Feed, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		(await server.client(as, context)).root(async (ctx) => {
			const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
			const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
			const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
			const main = (await until(agent.main!, (key) => key !== null, within("the conversation", ctx)))!;
			return fn(await ctx.get(AgentConversation, { session, conversation: main }), ctx);
		}, context);
	const newest = async (feed: Feed, ctx: Ctx<PiRoamPrincipal>) =>
		(await withTicks(feed, "read")!.entries({ limit: 50, order: "descending" }, ctx)).items as { kind: string }[];
	await talk(async (feed, ctx) => {
		for (const [n, asked] of ASKED.entries()) {
			await withTicks(feed, "send")!.submit({ parts: [asked], whenBusy: "followUp", requestId: uuidv7() }, ctx);
			await tried(async () => (await newest(feed, ctx)).filter(({ kind }) => kind === "pi.assistant").length > n);
		}
	});
	const sent = async (text: string) =>
		talk((feed, ctx) => tried(async () => JSON.stringify(await newest(feed, ctx)).includes(text)));
	const path = `/w/${pi}/${home}/${session}?app=pi.coding.app`;
	await page.open(path);
	await page.browser.wait(`document.querySelectorAll("[data-scroll-anchor^='entry:']").length >= 8`);
	await page.browser.wait(`document.querySelector("[data-notes-layer]") !== null`);
	return { page, session, path, sent };
}

type Feed = Reference<typeof AgentConversation>;

/** Asks `is` until it holds, for ten seconds at most. */
async function tried(is: () => Promise<boolean>): Promise<boolean> {
	for (let tries = 0; tries < 200; tries++) {
		if (await is()) return true;
		await new Promise((done) => setTimeout(done, 50));
	}
	return false;
}

export type Mouse = {
	readonly move: (x: number, y: number) => Promise<void>;
	readonly click: (x: number, y: number, button?: "left" | "right") => Promise<void>;
	readonly drag: (
		from: readonly [number, number],
		to: readonly [number, number],
		held?: () => Promise<void>,
	) => Promise<void>;
	readonly wheel: (x: number, y: number, by: number) => Promise<void>;
	readonly type: (text: string) => Promise<void>;
	readonly key: (key: string) => Promise<void>;
};

export function mouseOf({ page }: Chat): Mouse {
	const send = (type: string, x: number, y: number, more: object = {}) =>
		page.browser.call("Input.dispatchMouseEvent", { type, x, y, ...more });
	return {
		move: async (x, y) => void (await send("mouseMoved", x, y)),
		click: async (x, y, button = "left") => {
			await send("mouseMoved", x, y);
			await send("mousePressed", x, y, { button, clickCount: 1 });
			await send("mouseReleased", x, y, { button, clickCount: 1 });
		},
		drag: async ([x1, y1], [x2, y2], held) => {
			await send("mouseMoved", x1, y1);
			await send("mousePressed", x1, y1, { button: "left", clickCount: 1 });
			for (let i = 1; i <= 10; i++)
				await send("mouseMoved", x1 + ((x2 - x1) * i) / 10, y1 + ((y2 - y1) * i) / 10, {
					button: "left",
					buttons: 1,
				});
			await held?.();
			await send("mouseReleased", x2, y2, { button: "left", clickCount: 1 });
		},
		wheel: async (x, y, by) => void (await send("mouseWheel", x, y, { deltaX: 0, deltaY: by })),
		type: async (text) => void (await page.browser.call("Input.insertText", { text })),
		key: async (key) => {
			const press = { key, code: key, windowsVirtualKeyCode: key === "Enter" ? 13 : 27 };
			await page.browser.call("Input.dispatchKeyEvent", {
				type: "keyDown",
				...press,
				...(key === "Enter" && { text: "\r" }),
			});
			await page.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...press });
		},
	};
}
